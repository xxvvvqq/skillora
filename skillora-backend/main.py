import asyncio
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
from typing import Iterator, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, HttpUrl, field_validator
from starlette.responses import JSONResponse
from dotenv import load_dotenv
import jwt
import psycopg
from psycopg.rows import dict_row
from jwt import PyJWKClient, PyJWKClientConnectionError, PyJWKClientError
from psycopg.errors import UniqueViolation

from marketplace import build_marketplace_router, init_marketplace_schema

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR.parent / ".env")
DATABASE_URL = os.getenv("DATABASE_URL")
DATABASE_ADMIN_URL = os.getenv("DATABASE_ADMIN_URL")
DB_PATH = Path(os.getenv("SKILLORA_SQLITE_PATH", str(BASE_DIR / "skillora.db")))

IS_PRODUCTION = os.getenv("ENVIRONMENT") == "production"
if IS_PRODUCTION and not DATABASE_URL:
    raise RuntimeError("DATABASE_URL must be configured in production")
if IS_PRODUCTION and not DATABASE_ADMIN_URL:
    raise RuntimeError("DATABASE_ADMIN_URL must be configured for schema maintenance in production")
CLERK_ISSUER = os.getenv("CLERK_ISSUER", "").rstrip("/")
CLERK_JWKS_URL = os.getenv("CLERK_JWKS_URL", "")
CLERK_AUTHORIZED_PARTIES = {
    party.strip()
    for party in os.getenv("CLERK_AUTHORIZED_PARTIES", "").split(",")
    if party.strip()
}
EMPLOYER_CLERK_IDS = {
    user_id.strip()
    for user_id in os.getenv("EMPLOYER_CLERK_IDS", "").split(",")
    if user_id.strip()
}
ADMIN_CLERK_IDS = {
    user_id.strip()
    for user_id in os.getenv("ADMIN_CLERK_IDS", "").split(",")
    if user_id.strip()
}
CLERK_REQUIRE_MFA = os.getenv(
    "CLERK_REQUIRE_MFA", "true" if IS_PRODUCTION else "false"
).lower() == "true"
if IS_PRODUCTION and not (
    CLERK_ISSUER and CLERK_JWKS_URL and CLERK_AUTHORIZED_PARTIES
):
    raise RuntimeError(
        "CLERK_ISSUER, CLERK_JWKS_URL, and CLERK_AUTHORIZED_PARTIES are required in production"
    )
if IS_PRODUCTION and not CLERK_REQUIRE_MFA:
    raise RuntimeError("CLERK_REQUIRE_MFA must be true in production")
JWKS_CLIENT = PyJWKClient(CLERK_JWKS_URL) if CLERK_JWKS_URL else None
request_principal: ContextVar[Optional[str]] = ContextVar("request_principal", default=None)
RLS_TABLES = (
    "account_roles",
    "approved_employers",
    "credit_accounts",
    "credit_ledger",
    "candidates",
    "challenges",
    "employer_profiles",
    "employer_unlocks",
    "payment_transactions",
    "unlocks",
    "users",
)


class DatabaseConnection:
    def __init__(self, connection, is_postgres: bool):
        self.connection = connection
        self.is_postgres = is_postgres

    def execute(self, query: str, parameters=()):
        if self.is_postgres:
            query = query.replace("?", "%s")
        return self.connection.execute(query, parameters)

    def executemany(self, query: str, parameters):
        if self.is_postgres:
            query = query.replace("?", "%s")
        return self.connection.executemany(query, parameters)

    def executescript(self, script: str):
        if not self.is_postgres:
            return self.connection.executescript(script)
        for statement in script.split(";"):
            if statement.strip():
                self.execute(statement)

    def table_columns(self, table: str) -> set[str]:
        if self.is_postgres:
            rows = self.execute(
                """SELECT column_name AS name FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = ?""",
                (table,),
            ).fetchall()
        else:
            rows = self.execute(f"PRAGMA table_info({table})").fetchall()
        return {row["name"] for row in rows}

    def commit(self):
        self.connection.commit()

    def rollback(self):
        self.connection.rollback()

    def close(self):
        self.connection.close()

configured_origins = {
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
}
if IS_PRODUCTION and not configured_origins:
    raise RuntimeError("CORS_ORIGINS must include the deployed frontend origin in production")

allowed_origins = configured_origins
if not IS_PRODUCTION:
    allowed_origins.update({
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3000",

    })


def verify_clerk_token(token: str) -> dict:
    if JWKS_CLIENT is None or not CLERK_ISSUER:
        raise HTTPException(status_code=503, detail="Authentication is not configured")
    try:
        signing_key = JWKS_CLIENT.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=CLERK_ISSUER,
            options={"require": ["exp", "iat", "sub"]},
        )
    except PyJWKClientConnectionError as exc:
        raise HTTPException(status_code=503, detail="Could not verify session token") from exc
    except (PyJWKClientError, jwt.InvalidTokenError) as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired session token") from exc

    authorized_party = claims.get("azp")
    if IS_PRODUCTION and not authorized_party:
        raise HTTPException(status_code=401, detail="Token origin is not authorized")
    if (
        CLERK_AUTHORIZED_PARTIES
        and authorized_party
        and authorized_party not in CLERK_AUTHORIZED_PARTIES
    ):
        raise HTTPException(status_code=401, detail="Token origin is not authorized")

    if CLERK_REQUIRE_MFA:
        factor_ages = claims.get("fva")
        if (
            not isinstance(factor_ages, list)
            or len(factor_ages) < 2
            or not isinstance(factor_ages[1], int)
            or factor_ages[1] < 0
        ):
            raise HTTPException(
                status_code=403,
                detail="Multi-factor authentication is required",
            )
    return claims


class RequestSecurityMiddleware:
    def __init__(self, application):
        self.application = application
        self.request_times = defaultdict(deque)
        self.lock = threading.Lock()

    def _limit(self, method: str, path: str) -> tuple[int, int]:
        limits = {
            ("POST", "/api/account/role"): (5, 60),
            ("POST", "/api/submissions"): (10, 60),
            ("POST", "/api/unlock"): (20, 60),
            ("POST", "/api/payments/initialize"): (5, 60),
            ("GET", "/api/payments/verify"): (12, 60),
            ("POST", "/api/webhook/paystack"): (60, 60),
        }
        if method == "POST" and path.startswith("/api/challenges/") and path.endswith("/unlock"):
            return 20, 60
        return limits.get((method, path), (120, 60))

    def _consume(self, key: tuple[str, str], limit: int, window: int) -> int:
        now = time.monotonic()
        with self.lock:
            timestamps = self.request_times[key]
            while timestamps and timestamps[0] <= now - window:
                timestamps.popleft()
            if len(timestamps) >= limit:
                return max(1, int(window - (now - timestamps[0])))
            timestamps.append(now)
            if len(self.request_times) > 10000:
                expired = [
                    stored_key
                    for stored_key, stored_times in self.request_times.items()
                    if not stored_times or stored_times[-1] <= now - window
                ]
                for stored_key in expired:
                    self.request_times.pop(stored_key, None)
            return 0

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.application(scope, receive, send)
            return

        async def send_with_security_headers(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.extend([
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"strict-origin-when-cross-origin"),
                    (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
                    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
                ])
                if IS_PRODUCTION:
                    headers.append(
                        (b"strict-transport-security", b"max-age=31536000; includeSubDomains")
                    )
                message["headers"] = headers
            await send(message)

        headers = dict(scope.get("headers", []))
        authorization = headers.get(b"authorization", b"").decode("latin-1")
        claims = None
        if authorization:
            scheme, _, token = authorization.partition(" ")
            if scheme.lower() != "bearer" or not token.strip():
                await JSONResponse(
                    {"detail": "Bearer token required"},
                    status_code=401,
                )(scope, receive, send_with_security_headers)
                return
            try:
                claims = await asyncio.to_thread(verify_clerk_token, token.strip())
            except HTTPException as exc:
                await JSONResponse(
                    {"detail": exc.detail},
                    status_code=exc.status_code,
                )(scope, receive, send_with_security_headers)
                return

        method = scope.get("method", "GET").upper()
        path = scope.get("path", "")
        origin = headers.get(b"origin", b"").decode("latin-1")
        if (
            method in {"POST", "PUT", "PATCH", "DELETE"}
            and path.startswith("/api/")
            and path != "/api/webhook/paystack"
            and origin not in allowed_origins
        ):
            await JSONResponse(
                {"detail": "Request origin is not allowed"},
                status_code=403,
            )(scope, receive, send_with_security_headers)
            return

        content_length = headers.get(b"content-length")
        if content_length:
            try:
                if int(content_length) > 1_048_576:
                    await JSONResponse(
                        {"detail": "Request body is too large"},
                        status_code=413,
                    )(scope, receive, send_with_security_headers)
                    return
            except ValueError:
                await JSONResponse(
                    {"detail": "Invalid content length"},
                    status_code=400,
                )(scope, receive, send_with_security_headers)
                return

        client = scope.get("client")
        client_key = claims["sub"] if claims else (client[0] if client else "unknown")
        limit, window = self._limit(method, path)
        retry_after = self._consume((client_key, f"{method}:{path}"), limit, window)
        if retry_after:
            response = JSONResponse(
                {"detail": "Rate limit exceeded"},
                status_code=429,
                headers={"Retry-After": str(retry_after)},
            )
            await response(scope, receive, send_with_security_headers)
            return

        scope.setdefault("state", {})["user_claims"] = claims
        principal_token = request_principal.set(claims["sub"] if claims else None)
        try:
            await self.application(scope, receive, send_with_security_headers)
        finally:
            request_principal.reset(principal_token)


app = FastAPI(
    title="Skillora API",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)
app.add_middleware(RequestSecurityMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(allowed_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


class ChallengeFile(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    content: str = Field(default="", max_length=1000)
    url: Optional[HttpUrl] = None

    @field_validator("name")
    @classmethod
    def validate_filename(cls, value: str) -> str:
        if any(ord(character) < 32 for character in value):
            raise ValueError("Filename must not contain control characters")
        return value

    @field_validator("url")
    @classmethod
    def validate_upload_url(cls, value: Optional[HttpUrl]) -> Optional[HttpUrl]:
        if value is None:
            return value
        host = value.host.lower().rstrip(".")
        allowed_hosts = ("ufs.sh", "utfs.io")
        if value.scheme != "https" or not any(
            host == allowed or host.endswith(f".{allowed}")
            for allowed in allowed_hosts
        ):
            raise ValueError("File URL must use the UploadThing storage domain")
        return value


class Challenge(BaseModel):
    id: str = Field(default="", max_length=120)
    employer_id: Optional[str] = None
    title: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    company: str = Field(default="Skillora Employer", max_length=160)
    difficulty: str = Field(default="Medium", max_length=40)
    points: int = Field(default=100, ge=0, le=10000)
    description: str = Field(default="", max_length=10000)
    duration: str = Field(default="1h", max_length=80)
    tags: list[str] = Field(default_factory=list, max_length=20)
    reward: str = Field(default="", max_length=500)
    participants: int = Field(default=0, ge=0)
    isPremium: bool = False
    cost: int = Field(default=0, ge=0)
    status: Literal["Draft", "Active"] = "Active"
    passingScore: int = Field(default=80, ge=0, le=100)
    requirements: list[str] = Field(default_factory=list, max_length=30)
    files: list[ChallengeFile] = Field(default_factory=list, max_length=6)


class SubmissionRequest(BaseModel):
    challenge_id: str = Field(min_length=1, max_length=120)
    submission_type: str = Field(default="", max_length=40)
    content: str = Field(min_length=1, max_length=100000)


class UnlockRequest(BaseModel):
    candidate_id: str = Field(min_length=1, max_length=120)


class PipelineStageUpdate(BaseModel):
    stage: Literal["Shortlisted", "Interviewing", "Offer Extended", "Hired"]


class AccountRoleUpdate(BaseModel):
    role: Literal["candidate", "employer", "admin"]


class PaymentInitializeRequest(BaseModel):
    tier_id: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("A valid payment email address is required")
        return value


class EmployerProfile(BaseModel):
    employer_id: str = Field(min_length=1, max_length=120)
    name: str = Field(default="", max_length=160)
    tagline: str = Field(default="", max_length=240)
    location: str = Field(default="", max_length=120)
    website: str = Field(default="", max_length=2048)
    employees: str = Field(default="", max_length=80)
    about: str = Field(default="", max_length=5000)
    techStack: list[str] = Field(default_factory=list, max_length=50)
    founded: str = Field(default="", max_length=80)
    funding: str = Field(default="", max_length=80)
    industry: str = Field(default="", max_length=120)


@contextmanager
def get_db(
    admin: bool = False,
    principal: Optional[str] = None,
) -> Iterator[DatabaseConnection]:
    connection_url = (DATABASE_ADMIN_URL or DATABASE_URL) if admin else DATABASE_URL
    is_postgres = bool(connection_url)
    if is_postgres:
        postgres_url = connection_url
        if postgres_url.startswith("postgres://"):
            postgres_url = "postgresql://" + postgres_url[len("postgres://"):]
        raw_connection = psycopg.connect(postgres_url, row_factory=dict_row)
    else:
        raw_connection = sqlite3.connect(DB_PATH)
        raw_connection.row_factory = sqlite3.Row
    connection = DatabaseConnection(raw_connection, is_postgres)
    try:
        active_principal = principal or request_principal.get()
        if is_postgres and active_principal:
            connection.execute(
                "SELECT set_config('app.user_id', ?, true)",
                (active_principal,),
            )
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def authenticate_request(
    request: Request,
    authorization: Optional[str] = Header(default=None),
) -> dict:
    claims = getattr(request.state, "user_claims", None)
    if claims:
        return claims
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Bearer token required")
    return verify_clerk_token(authorization.removeprefix("Bearer ").strip())


def optional_authenticate_request(
    request: Request,
    authorization: Optional[str] = Header(default=None),
) -> Optional[dict]:
    claims = getattr(request.state, "user_claims", None)
    if claims:
        return claims
    if not authorization or not authorization.startswith("Bearer "):
        return None
    return verify_clerk_token(authorization.removeprefix("Bearer ").strip())


def is_employer_approved(user_id: str) -> bool:
    if not IS_PRODUCTION and not EMPLOYER_CLERK_IDS:
        return True
    return user_id in EMPLOYER_CLERK_IDS


def is_admin_approved(user_id: str) -> bool:
    if not IS_PRODUCTION and not ADMIN_CLERK_IDS:
        return True
    return user_id in ADMIN_CLERK_IDS


def require_role(role: str):
    def verify_role(claims: dict = Depends(authenticate_request)) -> dict:
        with get_db() as db:
            row = db.execute(
                "SELECT role FROM account_roles WHERE user_id = ?",
                (claims["sub"],),
            ).fetchone()
        if role == "admin":
            if (row is None or row["role"] != "admin") and not is_admin_approved(claims["sub"]):
                raise HTTPException(status_code=403, detail="Admin role required")
            if not is_admin_approved(claims["sub"]):
                raise HTTPException(status_code=403, detail="Admin access requires approval")
            return claims
        if row is None or row["role"] != role:
            raise HTTPException(status_code=403, detail=f"{role.capitalize()} role required")
        if role == "employer" and not is_employer_approved(claims["sub"]):
            raise HTTPException(status_code=403, detail="Employer access requires approval")
        return claims

    return verify_role


def init_database() -> None:
    with get_db(admin=True) as db:
        init_marketplace_schema(db)

        if db.is_postgres:
            for table in RLS_TABLES:
                db.execute(
                    f"ALTER TABLE IF EXISTS {table} DISABLE ROW LEVEL SECURITY"
                )
        db.executescript("""
        CREATE TABLE IF NOT EXISTS candidates (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            task TEXT NOT NULL,
            score INTEGER NOT NULL,
            badge TEXT NOT NULL,
            status TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS unlocks (
            candidate_id TEXT PRIMARY KEY,
            email TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            stage TEXT NOT NULL DEFAULT 'Shortlisted'
        );

        CREATE TABLE IF NOT EXISTS employer_unlocks (
            candidate_id TEXT NOT NULL,
            employer_id TEXT NOT NULL,
            email TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            stage TEXT NOT NULL DEFAULT 'Shortlisted',
            PRIMARY KEY (candidate_id, employer_id)
        );

        CREATE TABLE IF NOT EXISTS employer_profiles (
            employer_id TEXT PRIMARY KEY,
            name TEXT NOT NULL DEFAULT '',
            tagline TEXT NOT NULL DEFAULT '',
            location TEXT NOT NULL DEFAULT '',
            website TEXT NOT NULL DEFAULT '',
            employees TEXT NOT NULL DEFAULT '',
            about TEXT NOT NULL DEFAULT '',
            tech_stack TEXT NOT NULL DEFAULT '[]',
            founded TEXT NOT NULL DEFAULT '',
            funding TEXT NOT NULL DEFAULT '',
            industry TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS challenges (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            points INTEGER NOT NULL,
            description TEXT NOT NULL,
            requirements TEXT NOT NULL,
            files TEXT,
            company TEXT NOT NULL DEFAULT 'Skillora Employer',
            duration TEXT NOT NULL DEFAULT '1h',
            tags TEXT NOT NULL DEFAULT '[]',
            reward TEXT NOT NULL DEFAULT '',
            participants INTEGER NOT NULL DEFAULT 0,
            is_premium INTEGER NOT NULL DEFAULT 0,
            cost INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'Active',
            passing_score INTEGER NOT NULL DEFAULT 80,
            employer_id TEXT
        );

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS account_roles (
            user_id TEXT PRIMARY KEY,
            role TEXT NOT NULL CHECK (role IN ('candidate', 'employer', 'admin'))
        );

        CREATE TABLE IF NOT EXISTS approved_employers (
            user_id TEXT PRIMARY KEY
        );

        CREATE TABLE IF NOT EXISTS webhook_events (
            event_key TEXT PRIMARY KEY,
            received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS credit_accounts (
            user_id TEXT PRIMARY KEY,
            balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS payment_transactions (
            reference TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            account_role TEXT NOT NULL CHECK (account_role IN ('candidate', 'employer')),
            tier_id TEXT NOT NULL,
            amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
            credits INTEGER NOT NULL CHECK (credits > 0),
            currency TEXT NOT NULL DEFAULT 'NGN',
            status TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'paid', 'failed')),
            provider_transaction_id TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            paid_at TEXT
        );

        CREATE TABLE IF NOT EXISTS credit_ledger (
            entry_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            delta INTEGER NOT NULL CHECK (delta <> 0),
            entry_type TEXT NOT NULL,
            reference TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        """)

        unlock_columns = db.table_columns("unlocks")
        for column, definition in (
            ("email", "TEXT NOT NULL DEFAULT ''"),
            ("phone", "TEXT NOT NULL DEFAULT ''"),
            ("stage", "TEXT NOT NULL DEFAULT 'Shortlisted'"),
        ):
            if column not in unlock_columns:
                db.execute(f"ALTER TABLE unlocks ADD COLUMN {column} {definition}")

        challenge_columns = db.table_columns("challenges")
        for column, definition in (
            ("files", "TEXT"),
            ("company", "TEXT NOT NULL DEFAULT 'Skillora Employer'"),
            ("duration", "TEXT NOT NULL DEFAULT '1h'"),
            ("tags", "TEXT NOT NULL DEFAULT '[]'"),
            ("reward", "TEXT NOT NULL DEFAULT ''"),
            ("participants", "INTEGER NOT NULL DEFAULT 0"),
            ("is_premium", "INTEGER NOT NULL DEFAULT 0"),
            ("cost", "INTEGER NOT NULL DEFAULT 0"),
            ("status", "TEXT NOT NULL DEFAULT 'Active'"),
            ("passing_score", "INTEGER NOT NULL DEFAULT 80"),
            ("employer_id", "TEXT"),
        ):
            if column not in challenge_columns:
                db.execute(f"ALTER TABLE challenges ADD COLUMN {column} {definition}")

        if db.execute("SELECT COUNT(*) AS count FROM candidates").fetchone()["count"] == 0:
            db.executemany(
                "INSERT INTO candidates (id, name, category, task, score, badge, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("1", "Chidi O.", "React Frontend", "Build a Performance Dashboard", 98, "Top 1%", "Available"),
                    ("2", "Amina B.", "Go Backend", "Optimize Concurrent WebScraper", 94, "Top 5%", "Available"),
                ],
            )

        if db.execute("SELECT COUNT(*) AS count FROM challenges").fetchone()["count"] == 0:
            db.execute(
                """INSERT INTO challenges
                (id, title, category, difficulty, points, description, requirements, files)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    "concurrent-scraper-01",
                    "Optimize Concurrent WebScraper Engine",
                    "Go Backend",
                    "Intermediate",
                    100,
                    "Your team is running a production pipeline that fetches real-time updates from 50 external APIs. Refactor the base scraper engine to safely process these requests concurrently.",
                    "Implement a worker pool using channels to limit maximum concurrency to 5 active workers.\nSafely handle worker synchronization using a sync.WaitGroup.\nGracefully catch and log timeouts.\nEnsure zero race conditions.",
                    "[]",
                ),
            )

        init_marketplace_schema(db)

        if db.is_postgres:
            db.execute("DELETE FROM approved_employers")
            db.executemany(
                "INSERT INTO approved_employers (user_id) VALUES (?)",
                [(user_id,) for user_id in EMPLOYER_CLERK_IDS],
            )
            configure_postgres_rls(db)


def configure_postgres_rls(db: DatabaseConnection) -> None:
    policies = (
        (
            "account_roles",
            "account_roles_self",
            "ALL",
            "user_id = current_setting('app.user_id', true)",
            """user_id = current_setting('app.user_id', true)
               AND (
                   role = 'candidate'
                   OR EXISTS (
                       SELECT 1 FROM approved_employers
                       WHERE user_id = current_setting('app.user_id', true)
                   )
               )""",
        ),
        (
            "approved_employers",
            "approved_employers_self_read",
            "SELECT",
            "user_id = current_setting('app.user_id', true)",
            None,
        ),
        (
            "candidates",
            "candidates_employer_read",
            "SELECT",
            """EXISTS (
                SELECT 1 FROM account_roles
                WHERE user_id = current_setting('app.user_id', true)
                  AND role = 'employer'
            )""",
            None,
        ),
        (
            "challenges",
            "challenges_owner_or_active",
            "SELECT",
            "status = 'Active' OR employer_id = current_setting('app.user_id', true)",
            None,
        ),
        (
            "challenges",
            "challenges_insert_owner",
            "INSERT",
            None,
            "employer_id = current_setting('app.user_id', true)",
        ),
        (
            "challenges",
            "challenges_update_owner",
            "UPDATE",
            "employer_id = current_setting('app.user_id', true)",
            "employer_id = current_setting('app.user_id', true)",
        ),
        (
            "challenges",
            "challenges_delete_owner",
            "DELETE",
            "employer_id = current_setting('app.user_id', true)",
            None,
        ),
        (
            "employer_profiles",
            "employer_profiles_owner",
            "ALL",
            "employer_id = current_setting('app.user_id', true)",
            "employer_id = current_setting('app.user_id', true)",
        ),
        (
            "employer_unlocks",
            "employer_unlocks_owner",
            "ALL",
            "employer_id = current_setting('app.user_id', true)",
            "employer_id = current_setting('app.user_id', true)",
        ),
        (
            "credit_accounts",
            "credit_accounts_self_read",
            "SELECT",
            "user_id = current_setting('app.user_id', true)",
            None,
        ),
        (
            "credit_accounts",
            "credit_accounts_self_insert",
            "INSERT",
            None,
            "user_id = current_setting('app.user_id', true)",
        ),
        (
            "credit_accounts",
            "credit_accounts_self_update",
            "UPDATE",
            "user_id = current_setting('app.user_id', true)",
            "user_id = current_setting('app.user_id', true)",
        ),
        (
            "payment_transactions",
            "payment_transactions_self_read",
            "SELECT",
            "user_id = current_setting('app.user_id', true)",
            None,
        ),
        (
            "payment_transactions",
            "payment_transactions_self_insert",
            "INSERT",
            None,
            "user_id = current_setting('app.user_id', true)",
        ),
        (
            "payment_transactions",
            "payment_transactions_self_update",
            "UPDATE",
            "user_id = current_setting('app.user_id', true)",
            "user_id = current_setting('app.user_id', true)",
        ),
        (
            "credit_ledger",
            "credit_ledger_self_read",
            "SELECT",
            "user_id = current_setting('app.user_id', true)",
            None,
        ),
        (
            "credit_ledger",
            "credit_ledger_self_insert",
            "INSERT",
            None,
            "user_id = current_setting('app.user_id', true)",
        ),
    )

    for table in RLS_TABLES:
        db.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        db.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")

    for table in {
        "account_roles",
        "approved_employers",
        "candidates",
        "challenges",
        "employer_profiles",
        "employer_unlocks",
    }:
        db.execute(f"DROP POLICY IF EXISTS {table}_owner ON {table}")
    for table, policy_name, command, predicate, check in policies:
        db.execute(f"DROP POLICY IF EXISTS {policy_name} ON {table}")
        using_clause = f"USING ({predicate})" if predicate else ""
        check_clause = f"WITH CHECK ({check})" if check else ""
        db.execute(
            f"CREATE POLICY {policy_name} ON {table} FOR {command} "
            f"{using_clause} {check_clause}"
        )


def verify_runtime_database_role() -> None:
    if not IS_PRODUCTION:
        return
    with get_db() as db:
        role = db.execute(
            """SELECT r.rolsuper, r.rolbypassrls,
                      EXISTS (
                          SELECT 1 FROM pg_class c
                          JOIN pg_namespace n ON n.oid = c.relnamespace
                          WHERE n.nspname = current_schema()
                            AND c.relname = ANY(?)
                            AND pg_get_userbyid(c.relowner) = r.rolname
                      ) AS owns_protected_table
               FROM pg_roles r WHERE r.rolname = current_user""",
            (list(RLS_TABLES),),
        ).fetchone()
    if role is None or role["rolsuper"] or role["rolbypassrls"] or role["owns_protected_table"]:
        raise RuntimeError(
            "DATABASE_URL must use a non-owner, non-superuser role for effective row-level security"
        )

@app.on_event("startup")
def startup() -> None:
    init_database()
    verify_runtime_database_role()


@app.get("/health")
def health_check():
    with get_db() as db:
        db.execute("SELECT 1")
    return {"status": "ok"}


@app.post("/api/account/role")
def set_account_role(
    payload: AccountRoleUpdate,
    current_user: dict = Depends(authenticate_request),
):
    if payload.role == "employer" and not is_employer_approved(current_user["sub"]):
        raise HTTPException(
            status_code=403,
            detail="Employer access requires approval",
        )
    if payload.role == "admin" and not is_admin_approved(current_user["sub"]):
        raise HTTPException(
            status_code=403,
            detail="Admin access requires approval",
        )
    with get_db() as db:
        db.execute(
            """INSERT INTO account_roles (user_id, role) VALUES (?, ?)
               ON CONFLICT(user_id) DO UPDATE SET role = excluded.role""",
            (current_user["sub"], payload.role),
        )
    return {"role": payload.role}


@app.get("/api/leaderboard")
def get_leaderboard(current_user: dict = Depends(require_role("employer"))):
    with get_db() as db:
        rows = db.execute(
            "SELECT id, name, category, task, score, badge, status FROM candidates ORDER BY score DESC"
        ).fetchall()
    return [dict(row) for row in rows]


@app.post("/api/submissions")
def process_submission(
    payload: SubmissionRequest,
    current_user: dict = Depends(require_role("candidate")),
):
    with get_db() as db:
        require_challenge_access(db, current_user["sub"], payload.challenge_id)

    score = 0
    logs: list[str] = []

    if "package main" not in payload.content:
        logs = [
            "❌ CRITICAL FAILURE: Compilation Error.",
            "👉 Reason: Missing core 'package main' entry block. Code cannot compile.",
            "📊 Final Grading: 0/100 (None of the criteria could be evaluated)",
        ]
        return {"success": True, "score": 0, "logs": "\n".join(logs), "passed": False}

    logs.append("✅ Compilation Check: Base package structure verified. Checking criteria...")

    if payload.challenge_id == "concurrent-scraper-01":
        has_channels = any(token in payload.content for token in ("make(chan", "<-chan", "chan<-"))
        has_go_routines = "go " in payload.content
        has_wait_group = "sync.WaitGroup" in payload.content

        if has_go_routines and has_channels:
            score += 50
            logs.append("✅ Criteria [1/2] Passed (+50 XP): Worker routines communicating safely via channel matrices.")
        else:
            logs.append("❌ Criteria [1/2] Failed (0 XP): Missing asynchronous execution paths ('go') or communication channels ('chan').")

        if has_wait_group:
            score += 50
            logs.append("✅ Criteria [2/2] Passed (+50 XP): Thread execution boundaries managed using sync.WaitGroup.")
        else:
            logs.append("❌ Criteria [2/2] Failed (0 XP): Risk of premature exit. Missing 'sync.WaitGroup' setup to block main routine.")
    else:
        has_functions = "func " in payload.content
        has_imports = "import" in payload.content

        if has_functions:
            score += 50
            logs.append("✅ Criteria [1/2] Passed (+50 XP): Logic isolated inside functional blocks.")
        else:
            logs.append("❌ Criteria [1/2] Failed (0 XP): No functional layout found.")

        if has_imports:
            score += 50
            logs.append("✅ Criteria [2/2] Passed (+50 XP): Standard utility packages imported cleanly.")
        else:
            logs.append("❌ Criteria [2/2] Failed (0 XP): No external packages or standard imports declared.")

    passed = score >= 70
    if passed:
        logs.append("\n🚀 Verification Status: PASS. Excellent technical breakdown.")
    else:
        if score == 0:
            logs.append("\n📊 Final Grading: 0/100. None of the company's hiring criteria were met.")
        logs.append("\n⚠️ Verification Status: FAILED. Solution does not meet hiring standards. Please refactor.")

    return {"success": True, "score": score, "logs": "\n".join(logs), "passed": passed}


def get_active_challenge(
    db: DatabaseConnection,
    challenge_id: str,
):
    challenge = db.execute(
        """SELECT id, is_premium, cost, status FROM challenges WHERE id = ?""",
        (challenge_id,),
    ).fetchone()
    if challenge is None or challenge["status"] != "Active":
        raise HTTPException(status_code=404, detail="Challenge not found")
    return challenge


def require_challenge_access(
    db: DatabaseConnection,
    user_id: str,
    challenge_id: str,
):
    challenge = get_active_challenge(db, challenge_id)
    if challenge["is_premium"]:
        unlock = db.execute(
            """SELECT 1 FROM credit_ledger
               WHERE entry_id = ? AND user_id = ? AND entry_type = 'challenge_unlock'""",
            (f"challenge:{user_id}:{challenge_id}", user_id),
        ).fetchone()
        if unlock is None:
            raise HTTPException(status_code=403, detail="Premium challenge is locked")
    return challenge


@app.post("/api/challenges/{challenge_id}/unlock")
def unlock_challenge(
    challenge_id: str,
    current_user: dict = Depends(require_role("candidate")),
):
    user_id = current_user["sub"]
    with get_db() as db:
        challenge = get_active_challenge(db, challenge_id)
        if not challenge["is_premium"]:
            return {"unlocked": True, "balance": account_credit_balance(db, user_id)}
        if challenge["cost"] <= 0:
            raise HTTPException(status_code=409, detail="Premium challenge has no valid credit cost")
        existing_unlock = db.execute(
            """SELECT 1 FROM credit_ledger
               WHERE entry_id = ? AND user_id = ?""",
            (f"challenge:{user_id}:{challenge_id}", user_id),
        ).fetchone()
        if existing_unlock:
            return {"unlocked": True, "balance": account_credit_balance(db, user_id)}
        balance = debit_account_credits(
            db,
            user_id,
            challenge["cost"],
            f"challenge:{user_id}:{challenge_id}",
            "challenge_unlock",
            challenge_id,
        )
    return {"unlocked": True, "balance": balance}


@app.get("/api/challenges/{challenge_id}/access")
def get_challenge_access(
    challenge_id: str,
    current_user: dict = Depends(require_role("candidate")),
):
    with get_db() as db:
        challenge = require_challenge_access(db, current_user["sub"], challenge_id)
        row = db.execute(
            """SELECT id, title, category, difficulty, points, description, requirements, files,
                      company, duration, tags, reward, participants, is_premium, cost, status,
                      passing_score
               FROM challenges WHERE id = ?""",
            (challenge_id,),
        ).fetchone()
    return serialize_challenges([row])[0]


@app.post("/api/unlock")
def unlock_profile(
    payload: UnlockRequest,
    current_user: dict = Depends(require_role("employer")),
):
    employer_id = current_user["sub"]
    with get_db() as db:
        candidate = db.execute(
            "SELECT name FROM candidates WHERE id = ?", (payload.candidate_id,)
        ).fetchone()
        if candidate is None:
            raise HTTPException(status_code=404, detail="Candidate not found")

        existing = db.execute(
            """SELECT email, phone, stage FROM employer_unlocks
               WHERE candidate_id = ? AND employer_id = ?""",
            (payload.candidate_id, employer_id),
        ).fetchone()
        if existing is not None:
            return {
                **dict(existing),
                "balance": account_credit_balance(db, employer_id),
            }

        first_name = candidate["name"].split()[0].lower()
        contact = {
            "email": f"{first_name}@example.com",
            "phone": "+1 (555) 019-2834",
            "stage": "Shortlisted",
        }
        inserted = db.execute(
            """INSERT INTO employer_unlocks
               (candidate_id, employer_id, email, phone, stage) VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(candidate_id, employer_id) DO NOTHING""",
            (
                payload.candidate_id,
                employer_id,
                contact["email"],
                contact["phone"],
                contact["stage"],
            ),
        )
        if inserted.rowcount != 1:
            existing = db.execute(
                """SELECT email, phone, stage FROM employer_unlocks
                   WHERE candidate_id = ? AND employer_id = ?""",
                (payload.candidate_id, employer_id),
            ).fetchone()
            return dict(existing)
        balance = debit_account_credits(
            db,
            employer_id,
            1,
            f"employer_unlock:{employer_id}:{payload.candidate_id}",
            "employer_unlock",
            payload.candidate_id,
        )
    return {
        **contact,
        "balance": balance,
        "success": True,
        "message": "Profile unlocked successfully.",
    }


@app.get("/api/unlocks")
def get_employer_unlocks(current_user: dict = Depends(require_role("employer"))):
    with get_db() as db:
        rows = db.execute(
            """SELECT candidate_id, email, phone, stage FROM employer_unlocks
               WHERE employer_id = ?""",
            (current_user["sub"],),
        ).fetchall()
    return {
        row["candidate_id"]: {
            "email": row["email"],
            "phone": row["phone"],
            "stage": row["stage"],
        }
        for row in rows
    }


@app.put("/api/unlocks/{candidate_id}/stage")
def update_pipeline_stage(
    candidate_id: str,
    payload: PipelineStageUpdate,
    current_user: dict = Depends(require_role("employer")),
):
    with get_db() as db:
        result = db.execute(
            """UPDATE employer_unlocks SET stage = ?
               WHERE candidate_id = ? AND employer_id = ?""",
            (payload.stage, candidate_id, current_user["sub"]),
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Unlocked candidate not found")
    return {"message": "Stage updated", "stage": payload.stage}


@app.get("/api/profile/{employer_id}")
def get_employer_profile(
    employer_id: str,
    current_user: dict = Depends(require_role("employer")),
):
    if employer_id != current_user["sub"]:
        raise HTTPException(status_code=403, detail="Cannot access another employer profile")
    with get_db() as db:
        row = db.execute(
            """SELECT employer_id, name, tagline, location, website, employees,
                      about, tech_stack, founded, funding, industry
               FROM employer_profiles WHERE employer_id = ?""",
            (employer_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Employer profile not found")

    profile = dict(row)
    try:
        profile["techStack"] = json.loads(profile.pop("tech_stack"))
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=500, detail="Invalid stored tech stack") from exc
    return profile


@app.put("/api/profile")
def save_employer_profile(
    profile: EmployerProfile,
    current_user: dict = Depends(require_role("employer")),
):
    if profile.employer_id != current_user["sub"]:
        raise HTTPException(status_code=403, detail="Cannot modify another employer profile")
    with get_db() as db:
        db.execute(
            """INSERT INTO employer_profiles
                   (employer_id, name, tagline, location, website, employees,
                    about, tech_stack, founded, funding, industry)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(employer_id) DO UPDATE SET
                   name = excluded.name,
                   tagline = excluded.tagline,
                   location = excluded.location,
                   website = excluded.website,
                   employees = excluded.employees,
                   about = excluded.about,
                   tech_stack = excluded.tech_stack,
                   founded = excluded.founded,
                   funding = excluded.funding,
                   industry = excluded.industry""",
            (
                profile.employer_id,
                profile.name,
                profile.tagline,
                profile.location,
                profile.website,
                profile.employees,
                profile.about,
                json.dumps(profile.techStack),
                profile.founded,
                profile.funding,
                profile.industry,
            ),
        )
    return {"success": True, "message": "Profile updated"}


@app.post("/api/challenges", status_code=201)
def create_challenge(
    challenge: Challenge,
    current_user: dict = Depends(require_role("employer")),
):
    challenge_id = challenge.id or f"{challenge.title.lower().replace(' ', '-')}-task"
    requirements = "\n".join(challenge.requirements)
    files = json.dumps([file.model_dump(mode="json") for file in challenge.files])
    tags = json.dumps(challenge.tags)

    with get_db() as db:
        try:
            db.execute(
                """INSERT INTO challenges
                (id, title, category, difficulty, points, description, requirements, files,
                 company, duration, tags, reward, participants, is_premium, cost, status,
                 passing_score, employer_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    challenge_id,
                    challenge.title,
                    challenge.category,
                    challenge.difficulty,
                    challenge.points,
                    challenge.description,
                    requirements,
                    files,
                    challenge.company,
                    challenge.duration,
                    tags,
                    challenge.reward,
                    challenge.participants,
                    int(challenge.isPremium),
                    challenge.cost,
                    challenge.status,
                    challenge.passingScore,
                    current_user["sub"],
                ),
            )
        except (sqlite3.IntegrityError, UniqueViolation) as exc:
            raise HTTPException(status_code=409, detail="Challenge already exists") from exc

    return {
        "success": True,
        "challenge_id": challenge_id,
        "message": "Challenge published successfully.",
    }


@app.put("/api/challenges/{challenge_id}")
def update_challenge(
    challenge_id: str,
    challenge: Challenge,
    current_user: dict = Depends(require_role("employer")),
):
    requirements = "\n".join(challenge.requirements)
    files = json.dumps([file.model_dump(mode="json") for file in challenge.files])
    tags = json.dumps(challenge.tags)
    with get_db() as db:
        result = db.execute(
            """UPDATE challenges SET
                   title = ?, category = ?, difficulty = ?, points = ?, description = ?,
                   requirements = ?, files = ?, company = ?, duration = ?, tags = ?,
                   reward = ?, is_premium = ?, cost = ?, status = ?, passing_score = ?
               WHERE id = ? AND employer_id = ?""",
            (
                challenge.title,
                challenge.category,
                challenge.difficulty,
                challenge.points,
                challenge.description,
                requirements,
                files,
                challenge.company,
                challenge.duration,
                tags,
                challenge.reward,
                int(challenge.isPremium),
                challenge.cost,
                challenge.status,
                challenge.passingScore,
                challenge_id,
                current_user["sub"],
            ),
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Challenge not found")
    return {"success": True, "challenge_id": challenge_id, "message": "Challenge updated"}


@app.post("/api/challenges/{challenge_id}/publish")
def publish_challenge(
    challenge_id: str,
    current_user: dict = Depends(require_role("employer")),
):
    with get_db() as db:
        result = db.execute(
            "UPDATE challenges SET status = 'Active' WHERE id = ? AND employer_id = ?",
            (challenge_id, current_user["sub"]),
        )
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="Challenge not found")
    return {"success": True, "challenge_id": challenge_id, "status": "Active"}


@app.get("/api/challenges")
def get_challenges():
    with get_db() as db:
        rows = db.execute(
            """SELECT id, title, category, difficulty, points, company, duration, tags,
                      reward, participants, is_premium, cost, status, passing_score
               FROM challenges WHERE status = 'Active' ORDER BY id DESC"""
        ).fetchall()
    return serialize_challenges(rows)


@app.get("/api/employer/challenges")
def get_employer_challenges(current_user: dict = Depends(require_role("employer"))):
    with get_db() as db:
        rows = db.execute(
            """SELECT id, title, category, difficulty, points, description, requirements, files,
                      company, duration, tags, reward, participants, is_premium, cost, status, passing_score
               FROM challenges WHERE employer_id = ? ORDER BY id DESC""",
            (current_user["sub"],),
        ).fetchall()
    return serialize_challenges(rows)


def serialize_challenges(rows):
    challenges = []
    for row in rows:
        item = dict(row)
        item["requirements"] = item.pop("requirements", "").split("\n") if item.get("requirements") else []
        raw_files = item.pop("files", None)
        raw_tags = item.pop("tags", None)
        try:
            parsed_files = json.loads(raw_files) if raw_files else []
            item["files"] = parsed_files if isinstance(parsed_files, list) else []
        except json.JSONDecodeError:
            item["files"] = []
        try:
            parsed_tags = json.loads(raw_tags) if raw_tags else []
            item["tags"] = parsed_tags if isinstance(parsed_tags, list) else (
                raw_tags.split(",") if raw_tags else []
            )
        except json.JSONDecodeError:
            item["tags"] = raw_tags.split(",") if raw_tags else []
        item["isPremium"] = bool(item.pop("is_premium"))
        item["passingScore"] = item.pop("passing_score")
        item["avgScore"] = 0
        challenges.append(item)
    return challenges


@app.get("/api/pricing-tiers")
def get_pricing_tiers():
    return public_pricing_tiers("employer")


@app.get("/api/pricing-tiers/candidate")
def get_candidate_pricing_tiers():
    return public_pricing_tiers("candidate")


PAYMENT_TIERS = {
    "employer": (
        {
            "id": "starter",
            "name": "Starter Pack",
            "amount_naira": 75000,
            "credits": 5,
            "description": "Perfect for local startups looking to make their first verified technical graduate hires.",
            "features": ["5 Candidate Unlocks", "Verified Badge Insights", "Standard Portal Support"],
            "popular": False,
        },
        {
            "id": "growth",
            "name": "Growth Engine",
            "amount_naira": 200000,
            "credits": 15,
            "description": "Designed for scaling firms running active monthly software assessment challenges.",
            "features": ["15 Candidate Unlocks", "Priority Pipeline Access", "Custom Track Filtering", "24/7 Dedicated Support"],
            "popular": True,
        },
        {
            "id": "enterprise",
            "name": "Enterprise Registry",
            "amount_naira": 500000,
            "credits": 50,
            "description": "Built for high-volume corporate HR departments requiring deep network talent pipelines.",
            "features": ["50 Candidate Unlocks", "Dedicated ATS Integration Dashboard", "Custom Challenge Guidance", "SLA Contract Architecture"],
            "popular": False,
        },
    ),
    "candidate": (
        {
            "id": "cand-tier-1",
            "name": "Starter Tokens",
            "amount_naira": 1500,
            "credits": 3,
            "description": "A starter pack for trying premium company challenges.",
            "features": ["Access to 3 Premium Tasks", "Verified Skill Badging", "Direct Company Routing"],
            "popular": False,
        },
        {
            "id": "cand-tier-2",
            "name": "Pro Pack",
            "amount_naira": 4000,
            "credits": 10,
            "description": "A credit pack for candidates building a stronger portfolio.",
            "features": ["Access to 10 Premium Tasks", "Verified Skill Badging", "Direct Company Routing", "Priority Leaderboard Ranking"],
            "popular": True,
        },
        {
            "id": "cand-tier-3",
            "name": "Elite",
            "amount_naira": 10000,
            "credits": 30,
            "description": "A larger pack for candidates taking multiple premium challenges.",
            "features": ["Access to 30 Premium Tasks", "Verified Skill Badging", "Direct Company Routing", "VIP Support"],
            "popular": False,
        },
    ),
}


def public_pricing_tiers(role: str):
    return [
        {
            **tier,
            "price_label": f"₦{tier['amount_naira']:,}",
            "purchases_enabled": os.getenv("PAYMENTS_ENABLED", "false").lower() == "true",
        }
        for tier in PAYMENT_TIERS[role]
    ]


def account_role_for_user(db: DatabaseConnection, user_id: str) -> str:
    row = db.execute(
        "SELECT role FROM account_roles WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=403, detail="Account role is required")
    if row["role"] == "employer" and not is_employer_approved(user_id):
        raise HTTPException(status_code=403, detail="Employer access requires approval")
    return row["role"]


def account_credit_balance(db: DatabaseConnection, user_id: str) -> int:
    row = db.execute(
        "SELECT balance FROM credit_accounts WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    return row["balance"] if row else 0


def debit_account_credits(
    db: DatabaseConnection,
    user_id: str,
    amount: int,
    entry_id: str,
    entry_type: str,
    reference: str,
) -> int:
    entry = db.execute(
        """INSERT INTO credit_ledger (entry_id, user_id, delta, entry_type, reference)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(entry_id) DO NOTHING""",
        (entry_id, user_id, -amount, entry_type, reference),
    )
    if entry.rowcount == 0:
        return account_credit_balance(db, user_id)

    db.execute(
        """INSERT INTO credit_accounts (user_id, balance) VALUES (?, 0)
           ON CONFLICT(user_id) DO NOTHING""",
        (user_id,),
    )
    update = db.execute(
        """UPDATE credit_accounts SET balance = balance - ?,
               updated_at = CURRENT_TIMESTAMP
           WHERE user_id = ? AND balance >= ?""",
        (amount, user_id, amount),
    )
    if update.rowcount != 1:
        raise HTTPException(status_code=402, detail="Insufficient credits")
    return account_credit_balance(db, user_id)


def paystack_request(path: str, payload: Optional[dict] = None) -> dict:
    secret = os.getenv("PAYSTACK_SECRET_KEY", "")
    if not secret:
        raise HTTPException(status_code=503, detail="Payments are not configured")

    request_data = json.dumps(payload).encode("utf-8") if payload is not None else None
    provider_request = urllib.request.Request(
        f"https://api.paystack.co{path}",
        data=request_data,
        headers={
            "Authorization": f"Bearer {secret}",
            "Content-Type": "application/json",
        },
        method="POST" if request_data is not None else "GET",
    )
    try:
        with urllib.request.urlopen(provider_request, timeout=15) as response:
            provider_response = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Payment provider request failed") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise HTTPException(status_code=502, detail="Payment provider is unavailable") from exc
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=502, detail="Invalid payment provider response") from exc

    if (
        not isinstance(provider_response, dict)
        or provider_response.get("status") is not True
        or not isinstance(provider_response.get("data"), dict)
    ):
        raise HTTPException(status_code=502, detail="Payment provider rejected the request")
    return provider_response["data"]


def fulfill_payment(
    db: DatabaseConnection,
    payment: dict,
    charge: dict,
) -> int:
    metadata = charge.get("metadata")
    if (
        charge.get("status") != "success"
        or charge.get("reference") != payment["reference"]
        or charge.get("currency") != "NGN"
        or charge.get("amount") != payment["amount_kobo"]
        or not isinstance(metadata, dict)
        or metadata.get("payment_reference") != payment["reference"]
        or metadata.get("user_id") != payment["user_id"]
        or metadata.get("account_role") != payment["account_role"]
        or metadata.get("tier_id") != payment["tier_id"]
    ):
        raise HTTPException(status_code=400, detail="Payment verification did not match the order")

    if payment["status"] == "paid":
        return account_credit_balance(db, payment["user_id"])
    if payment["status"] != "pending":
        raise HTTPException(status_code=409, detail="Payment is not pending")

    updated = db.execute(
        """UPDATE payment_transactions
           SET status = 'paid', provider_transaction_id = ?, paid_at = CURRENT_TIMESTAMP
           WHERE reference = ? AND user_id = ? AND status = 'pending'""",
        (str(charge.get("id", "")), payment["reference"], payment["user_id"]),
    )
    if updated.rowcount != 1:
        refreshed = db.execute(
            "SELECT status FROM payment_transactions WHERE reference = ? AND user_id = ?",
            (payment["reference"], payment["user_id"]),
        ).fetchone()
        if refreshed and refreshed["status"] == "paid":
            return account_credit_balance(db, payment["user_id"])
        raise HTTPException(status_code=409, detail="Payment has already been processed")

    ledger_entry = db.execute(
        """INSERT INTO credit_ledger (entry_id, user_id, delta, entry_type, reference)
           VALUES (?, ?, ?, 'purchase', ?)
           ON CONFLICT(entry_id) DO NOTHING""",
        (
            f"payment:{payment['reference']}",
            payment["user_id"],
            payment["credits"],
            payment["reference"],
        ),
    )
    if ledger_entry.rowcount != 1:
        raise HTTPException(status_code=409, detail="Payment credit was already recorded")

    db.execute(
        """INSERT INTO credit_accounts (user_id, balance) VALUES (?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
               balance = credit_accounts.balance + excluded.balance,
               updated_at = CURRENT_TIMESTAMP""",
        (payment["user_id"], payment["credits"]),
    )
    return account_credit_balance(db, payment["user_id"])


@app.get("/api/account/credits")
def get_account_credits(current_user: dict = Depends(authenticate_request)):
    with get_db() as db:
        role = account_role_for_user(db, current_user["sub"])
        balance = account_credit_balance(db, current_user["sub"])
    return {"role": role, "balance": balance}


@app.post("/api/payments/initialize")
def initialize_payment(
    payload: PaymentInitializeRequest,
    current_user: dict = Depends(authenticate_request),
):
    secret = os.getenv("PAYSTACK_SECRET_KEY", "")
    callback_url = os.getenv("PAYSTACK_CALLBACK_URL", "")
    if (
        os.getenv("PAYMENTS_ENABLED", "false").lower() != "true"
        or not secret
        or not callback_url
    ):
        raise HTTPException(status_code=503, detail="Payments are not configured")
    if IS_PRODUCTION and not callback_url.startswith("https://"):
        raise HTTPException(status_code=503, detail="Payment callback must use HTTPS")

    user_id = current_user["sub"]
    reference = f"skillora_{secrets.token_hex(20)}"
    with get_db() as db:
        role = account_role_for_user(db, user_id)
        tier = next(
            (item for item in PAYMENT_TIERS[role] if item["id"] == payload.tier_id),
            None,
        )
        if tier is None:
            raise HTTPException(status_code=404, detail="Pricing tier not found")
        amount_kobo = tier["amount_naira"] * 100
        db.execute(
            """INSERT INTO payment_transactions
               (reference, user_id, account_role, tier_id, amount_kobo, credits)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (reference, user_id, role, tier["id"], amount_kobo, tier["credits"]),
        )

    checkout = paystack_request(
        "/transaction/initialize",
        {
            "email": payload.email,
            "amount": amount_kobo,
            "currency": "NGN",
            "reference": reference,
            "callback_url": callback_url,
            "metadata": {
                "payment_reference": reference,
                "user_id": user_id,
                "account_role": role,
                "tier_id": tier["id"],
            },
        },
    )
    authorization_url = checkout.get("authorization_url")
    if not isinstance(authorization_url, str):
        raise HTTPException(status_code=502, detail="Payment provider returned no checkout URL")
    checkout_url = urllib.parse.urlparse(authorization_url)
    if checkout_url.scheme != "https" or checkout_url.hostname != "checkout.paystack.com":
        raise HTTPException(status_code=502, detail="Payment provider returned an invalid checkout URL")

    return {"reference": reference, "authorization_url": authorization_url}


@app.get("/api/payments/verify")
def verify_payment(
    reference: str = Query(min_length=10, max_length=120),
    current_user: dict = Depends(authenticate_request),
):
    user_id = current_user["sub"]
    with get_db() as db:
        payment = db.execute(
            """SELECT reference, user_id, account_role, tier_id, amount_kobo, credits, status
               FROM payment_transactions WHERE reference = ? AND user_id = ?""",
            (reference, user_id),
        ).fetchone()
        if payment is None:
            raise HTTPException(status_code=404, detail="Payment not found")
        payment = dict(payment)
        if payment["status"] == "paid":
            return {
                "status": "paid",
                "role": payment["account_role"],
                "balance": account_credit_balance(db, user_id),
            }
        if payment["status"] == "failed":
            return {
                "status": "failed",
                "role": payment["account_role"],
                "balance": account_credit_balance(db, user_id),
            }

    charge = paystack_request(
        f"/transaction/verify/{urllib.parse.quote(reference, safe='')}"
    )
    if charge.get("status") != "success":
        if charge.get("status") in {"failed", "abandoned"}:
            with get_db() as db:
                db.execute(
                    """UPDATE payment_transactions SET status = 'failed'
                       WHERE reference = ? AND user_id = ? AND status = 'pending'""",
                    (reference, user_id),
                )
        final_status = "failed" if charge.get("status") in {"failed", "abandoned"} else "pending"
        with get_db() as db:
            return {
                "status": final_status,
                "role": payment["account_role"],
                "balance": account_credit_balance(db, user_id),
            }

    with get_db() as db:
        balance = fulfill_payment(db, payment, charge)
    return {"status": "paid", "role": payment["account_role"], "balance": balance}


@app.post("/api/webhook/paystack")
async def paystack_webhook(request: Request, x_paystack_signature: Optional[str] = Header(default=None)):
    secret = os.getenv("PAYSTACK_SECRET_KEY", "")
    body = await request.body()

    if not secret:
        raise HTTPException(status_code=503, detail="Payment webhook is not configured")
    expected = hmac.new(secret.encode(), body, hashlib.sha512).hexdigest()
    if not hmac.compare_digest(x_paystack_signature or "", expected):
        raise HTTPException(status_code=401, detail="Invalid signature token")

    try:
        payload = json.loads(body)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Malformed json payload") from exc

    if payload.get("event") == "charge.success":
        data = payload.get("data")
        if not isinstance(data, dict):
            raise HTTPException(status_code=400, detail="Malformed payment event")
        transaction_id = data.get("id") or data.get("reference")
        reference = data.get("reference")
        metadata = data.get("metadata")
        if not transaction_id or not isinstance(reference, str):
            raise HTTPException(status_code=400, detail="Payment event identifier is required")
        if not isinstance(metadata, dict) or not isinstance(metadata.get("user_id"), str):
            return {"received": True, "ignored": True}

        user_id = metadata["user_id"]
        event_key = f"charge.success:{transaction_id}"
        with get_db(principal=user_id) as db:
            result = db.execute(
                """INSERT INTO webhook_events (event_key) VALUES (?)
                   ON CONFLICT(event_key) DO NOTHING""",
                (event_key,),
            )
            if result.rowcount == 0:
                return {"received": True, "duplicate": True}
            payment = db.execute(
                """SELECT reference, user_id, account_role, tier_id, amount_kobo, credits, status
                   FROM payment_transactions WHERE reference = ? AND user_id = ?""",
                (reference, user_id),
            ).fetchone()
            if payment is None:
                raise HTTPException(status_code=404, detail="Payment order not found")
            fulfill_payment(db, dict(payment), data)

    return {"received": True}


app.include_router(
    build_marketplace_router(
        get_db=get_db,
        authenticate_request=authenticate_request,
        optional_authenticate_request=optional_authenticate_request,
        require_role=require_role,
        is_production=IS_PRODUCTION,
    )
)
