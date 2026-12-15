import json
import sqlite3
import uuid
from typing import Any, Callable, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, Field, field_validator


class WorkerProfilePayload(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    bio: str = Field(default="", max_length=2000)
    city: str = Field(default="", max_length=100)
    state: str = Field(default="", max_length=100)
    country: str = Field(default="Nigeria", max_length=100)
    availability: str = Field(default="Flexible", max_length=120)
    education: str = Field(default="", max_length=240)
    preferred_modes: list[Literal["remote", "on_site", "hybrid"]] = Field(default_factory=lambda: ["remote"])
    skills: list[str] = Field(default_factory=list, max_length=30)
    interests: str = Field(default="", max_length=500)
    visibility: Literal["public", "private"] = "public"


class ClientProfilePayload(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    organization_name: str = Field(default="", max_length=160)
    client_type: Literal["individual", "business", "startup", "organisation"] = "business"
    description: str = Field(default="", max_length=2000)
    city: str = Field(default="", max_length=100)
    state: str = Field(default="", max_length=100)
    country: str = Field(default="Nigeria", max_length=100)
    contact_preference: str = Field(default="In-platform notifications", max_length=160)


class GigCreatePayload(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=8000)
    category: str = Field(min_length=1, max_length=80)
    required_skills: list[str] = Field(default_factory=list, max_length=20)
    work_mode: Literal["remote", "on_site", "hybrid"] = "remote"
    budget_type: Literal["fixed", "hourly"] = "fixed"
    budget_amount: int = Field(ge=0, le=50_000_000)
    currency: Literal["NGN", "USD"] = "NGN"
    deadline: str = Field(default="", max_length=80)
    deliverables: str = Field(default="", max_length=4000)
    completion_method: Literal["file", "link", "report", "evidence", "confirmation"] = "file"
    public_location: str = Field(default="", max_length=200)
    private_address: str = Field(default="", max_length=500)
    location_instructions: str = Field(default="", max_length=1000)
    hybrid_remote_notes: str = Field(default="", max_length=1000)
    attachments: list[str] = Field(default_factory=list, max_length=10)
    submit_for_review: bool = False
    auto_approve: bool = False


class GigCancelPayload(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class ApplicationCreatePayload(BaseModel):
    message: str = Field(min_length=5, max_length=2000)
    sample_url: str = Field(default="", max_length=500)
    proposed_timeframe: str = Field(default="", max_length=120)

    @field_validator("sample_url")
    @classmethod
    def validate_sample_url(cls, value: str) -> str:
        trimmed = value.strip()
        if trimmed and not (trimmed.startswith("https://") or trimmed.startswith("http://")):
            raise ValueError("Sample link must start with http:// or https://")
        return trimmed


class ApplicationDecisionPayload(BaseModel):
    decision: Literal["accept", "decline"]


class SubmissionCreatePayload(BaseModel):
    submission_type: Literal["file", "link", "report", "evidence", "confirmation"] = "link"
    summary_note: str = Field(min_length=3, max_length=3000)
    external_url: str = Field(default="", max_length=500)
    report_text: str = Field(default="", max_length=10000)
    evidence_items: list[str] = Field(default_factory=list, max_length=10)


class RevisionRequestPayload(BaseModel):
    reason: str = Field(min_length=5, max_length=1500)


class ReviewCreatePayload(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1500)


class PortfolioCreatePayload(BaseModel):
    gig_id: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=2000)
    work_url: str = Field(default="", max_length=500)
    is_public: bool = True


class ReportCreatePayload(BaseModel):
    target_type: Literal["gig", "profile", "engagement"] = "gig"
    target_id: str = Field(min_length=1, max_length=120)
    reason: str = Field(min_length=2, max_length=160)
    details: str = Field(default="", max_length=2000)


class ModerationDecisionPayload(BaseModel):
    action: Literal["approve", "reject", "pause", "remove"]
    reason: str = Field(default="", max_length=500)


class ReportResolvePayload(BaseModel):
    status: Literal["Investigating", "Resolved", "Dismissed"]
    resolution_note: str = Field(min_length=3, max_length=1000)


SEED_SKILLS = [
    ("skill-html-css", "HTML & CSS", "Design & Development"),
    ("skill-react", "React & TypeScript", "Design & Development"),
    ("skill-ui-ux", "UI / Product Design", "Design & Development"),
    ("skill-graphic", "Graphic Design", "Creative"),
    ("skill-writing", "Content Writing", "Marketing & Content"),
    ("skill-social", "Social Media Management", "Marketing & Content"),
    ("skill-excel", "Data Entry & Spreadsheets", "Operations & Data"),
    ("skill-accounting", "Bookkeeping & Financial Reports", "Finance & Admin"),
    ("skill-events", "Event Coordination & Check-in", "Events & Fieldwork"),
    ("skill-audit", "Inventory & Field Audit", "Operations & Data"),
    ("skill-photo", "Event & Product Photography", "Creative"),
    ("skill-support", "Customer Support", "Operations & Data"),
]


def _json_loads_list(raw: Any) -> list:
    if isinstance(raw, list):
        return raw
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except (TypeError, json.JSONDecodeError):
        return []


def _dedupe_strings(values: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in values:
        val = item.strip()
        key = val.lower()
        if val and key not in seen:
            seen.add(key)
            cleaned.append(val)
    return cleaned


def _record_audit(
    db,
    actor_id: str,
    action: str,
    target_type: str,
    target_id: str,
    previous_status: str = "",
    new_status: str = "",
    note: str = "",
) -> None:
    db.execute(
        """INSERT INTO audit_logs
           (id, actor_id, action, target_type, target_id, previous_status, new_status, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            f"aud-{uuid.uuid4().hex[:12]}",
            actor_id,
            action,
            target_type,
            target_id,
            previous_status,
            new_status,
            note,
        ),
    )


def _notify(
    db,
    user_id: str,
    event_type: str,
    title: str,
    message: str,
    link: str = "",
) -> None:
    if not user_id:
        return
    db.execute(
        """INSERT INTO notifications (id, user_id, event_type, title, message, link, is_read)
           VALUES (?, ?, ?, ?, ?, ?, 0)""",
        (f"notif-{uuid.uuid4().hex[:12]}", user_id, event_type, title, message, link),
    )


def _validate_gig_ready_for_publish(payload: GigCreatePayload) -> None:
    missing = []
    if not payload.title.strip():
        missing.append("title")
    if not payload.description.strip():
        missing.append("description")
    if not payload.category.strip():
        missing.append("category")
    if payload.budget_amount <= 0:
        missing.append("budget amount")
    if not payload.deadline.strip():
        missing.append("deadline")
    if not payload.deliverables.strip():
        missing.append("deliverables")
    if payload.work_mode in {"on_site", "hybrid"} and not payload.public_location.strip():
        missing.append("public location (required for on-site and hybrid gigs)")
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Cannot submit gig for review; missing required fields: {', '.join(missing)}",
        )


def _serialize_gig(row: Any, include_private_location: bool = False) -> dict:
    item = dict(row)
    item["required_skills"] = _json_loads_list(item.get("required_skills"))
    item["attachments"] = _json_loads_list(item.get("attachments"))
    if not include_private_location:
        item.pop("private_address", None)
        item.pop("location_instructions", None)
    return item


def init_marketplace_schema(db) -> None:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS worker_profiles (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'Nigeria',
        availability TEXT NOT NULL DEFAULT 'Flexible',
        education TEXT NOT NULL DEFAULT '',
        preferred_modes TEXT NOT NULL DEFAULT '["remote"]',
        skills TEXT NOT NULL DEFAULT '[]',
        interests TEXT NOT NULL DEFAULT '',
        visibility TEXT NOT NULL DEFAULT 'public',
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS client_profiles (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL DEFAULT '',
        organization_name TEXT NOT NULL DEFAULT '',
        client_type TEXT NOT NULL DEFAULT 'business',
        description TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'Nigeria',
        contact_preference TEXT NOT NULL DEFAULT 'In-platform notifications',
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS skills_catalogue (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        category TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS gigs (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        client_name TEXT NOT NULL DEFAULT 'Skillora Client',
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        required_skills TEXT NOT NULL DEFAULT '[]',
        work_mode TEXT NOT NULL CHECK (work_mode IN ('remote', 'on_site', 'hybrid')),
        budget_type TEXT NOT NULL CHECK (budget_type IN ('fixed', 'hourly')),
        budget_amount INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'NGN',
        deadline TEXT NOT NULL DEFAULT '',
        deliverables TEXT NOT NULL DEFAULT '',
        completion_method TEXT NOT NULL DEFAULT 'file',
        public_location TEXT NOT NULL DEFAULT '',
        private_address TEXT NOT NULL DEFAULT '',
        location_instructions TEXT NOT NULL DEFAULT '',
        hybrid_remote_notes TEXT NOT NULL DEFAULT '',
        attachments TEXT NOT NULL DEFAULT '[]',
        max_workers INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'Draft',
        moderation_reason TEXT NOT NULL DEFAULT '',
        cancellation_reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gig_applications (
        id TEXT PRIMARY KEY,
        gig_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        worker_name TEXT NOT NULL DEFAULT 'Skillora Worker',
        message TEXT NOT NULL,
        sample_url TEXT NOT NULL DEFAULT '',
        proposed_timeframe TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Pending',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (gig_id, worker_id)
    );

    CREATE TABLE IF NOT EXISTS engagements (
        id TEXT PRIMARY KEY,
        gig_id TEXT NOT NULL,
        client_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        application_id TEXT NOT NULL,
        agreed_scope TEXT NOT NULL DEFAULT '',
        agreed_budget INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'NGN',
        deadline TEXT NOT NULL DEFAULT '',
        deliverables TEXT NOT NULL DEFAULT '',
        completion_method TEXT NOT NULL DEFAULT 'file',
        status TEXT NOT NULL DEFAULT 'In Progress',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gig_submissions (
        id TEXT PRIMARY KEY,
        engagement_id TEXT NOT NULL,
        gig_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        submission_type TEXT NOT NULL DEFAULT 'link',
        summary_note TEXT NOT NULL,
        external_url TEXT NOT NULL DEFAULT '',
        report_text TEXT NOT NULL DEFAULT '',
        evidence_items TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'Submitted',
        revision_reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gig_reviews (
        id TEXT PRIMARY KEY,
        engagement_id TEXT NOT NULL,
        gig_id TEXT NOT NULL,
        reviewer_id TEXT NOT NULL,
        reviewee_id TEXT NOT NULL,
        reviewer_role TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (engagement_id, reviewer_id)
    );

    CREATE TABLE IF NOT EXISTS portfolio_items (
        id TEXT PRIMARY KEY,
        worker_id TEXT NOT NULL,
        gig_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        work_url TEXT NOT NULL DEFAULT '',
        is_public INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        link TEXT NOT NULL DEFAULT '',
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        reporter_id TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Open',
        resolution_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (reporter_id, target_type, target_id)
    );

    CREATE TABLE IF NOT EXISTS payment_records (
        id TEXT PRIMARY KEY,
        engagement_id TEXT NOT NULL,
        gig_id TEXT NOT NULL,
        client_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        amount INTEGER NOT NULL DEFAULT 0,
        platform_fee INTEGER NOT NULL DEFAULT 0,
        worker_earnings INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'NGN',
        status TEXT NOT NULL DEFAULT 'Pending',
        reference TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        previous_status TEXT NOT NULL DEFAULT '',
        new_status TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    """)

    if db.execute("SELECT COUNT(*) AS count FROM skills_catalogue").fetchone()["count"] == 0:
        db.executemany(
            "INSERT INTO skills_catalogue (id, name, category, is_active) VALUES (?, ?, ?, 1)",
            SEED_SKILLS,
        )

    if db.execute("SELECT COUNT(*) AS count FROM gigs").fetchone()["count"] == 0:
        db.executemany(
            """INSERT INTO gigs
               (id, client_id, client_name, title, description, category, required_skills,
                work_mode, budget_type, budget_amount, currency, deadline, deliverables,
                completion_method, public_location, private_address, location_instructions,
                hybrid_remote_notes, attachments, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (
                    "gig-seed-1",
                    "seed_client_1",
                    "Kolawole Studios",
                    "Design a 3-page small business website",
                    "Build a clean responsive 3-page website (Home, About, Contact) for a Lagos bakery startup using accessible semantic markup.",
                    "Design & Development",
                    json.dumps(["HTML & CSS", "React & TypeScript", "UI / Product Design"]),
                    "remote",
                    "fixed",
                    25000,
                    "NGN",
                    "5 days",
                    "Working 3-page responsive site, source repository link, and brief handover note.",
                    "link",
                    "Remote (Nigeria-first)",
                    "",
                    "",
                    "",
                    "[]",
                    "Open",
                ),
                (
                    "gig-seed-2",
                    "seed_client_2",
                    "VerveHub Events",
                    "Event attendee check-in & registration desk support",
                    "Support guest registration, badge distribution, and attendance tally at a 1-day startup founder meetup.",
                    "Events & Fieldwork",
                    json.dumps(["Event Coordination & Check-in", "Customer Support"]),
                    "on_site",
                    "fixed",
                    18000,
                    "NGN",
                    "This Saturday (6 hours)",
                    "Signed check-in sheet, final headcount summary, and 2 arrival photos.",
                    "evidence",
                    "Victoria Island, Lagos, Nigeria",
                    "Plot 14 Adeola Odeku Street, 3rd Floor Civic Hall",
                    "Arrive 30 minutes early and ask for Tunde at reception.",
                    "",
                    "[]",
                    "Open",
                ),
                (
                    "gig-seed-3",
                    "seed_client_3",
                    "SabiRetail Logistics",
                    "Retail shelf stock check & concise summary report",
                    "Visit two partner pharmacy outlets to verify shelf availability for 12 SKUs, then compile a clear spreadsheet/text summary remotely.",
                    "Operations & Data",
                    json.dumps(["Inventory & Field Audit", "Data Entry & Spreadsheets"]),
                    "hybrid",
                    "fixed",
                    22000,
                    "NGN",
                    "3 days",
                    "On-site shelf photos plus written SKU stock summary submitted online.",
                    "report",
                    "Wuse II, Abuja, Nigeria",
                    "Aminu Kano Crescent, Outlets 4B & 19",
                    "Store managers are expecting verification between 10am and 3pm.",
                    "Compile and upload the final SKU report remotely within 24 hours of the store visits.",
                    "[]",
                    "Open",
                ),
            ],
        )


def build_marketplace_router(
    get_db: Callable,
    authenticate_request: Callable,
    optional_authenticate_request: Callable,
    require_role: Callable,
    is_production: bool,
) -> APIRouter:
    router = APIRouter()

    @router.get("/api/skills")
    def list_skills():
        with get_db() as db:
            rows = db.execute(
                "SELECT id, name, category FROM skills_catalogue WHERE is_active = 1 ORDER BY category, name"
            ).fetchall()
        return [dict(r) for r in rows]

    @router.get("/api/gigs")
    def list_open_gigs(
        q: str = Query(default="", max_length=120),
        category: str = Query(default="", max_length=80),
        work_mode: str = Query(default="", max_length=20),
        location: str = Query(default="", max_length=100),
        min_budget: Optional[int] = Query(default=None, ge=0),
        max_budget: Optional[int] = Query(default=None, ge=0),
        sort: Literal["newest", "budget_desc", "deadline_asc"] = "newest",
    ):
        with get_db() as db:
            rows = db.execute(
                """SELECT id, client_id, client_name, title, description, category,
                          required_skills, work_mode, budget_type, budget_amount, currency,
                          deadline, deliverables, completion_method, public_location,
                          hybrid_remote_notes, attachments, max_workers, status, created_at
                   FROM gigs WHERE status = 'Open'"""
            ).fetchall()

        gigs = [_serialize_gig(r, include_private_location=False) for r in rows]
        keyword = q.strip().lower()
        cat_filter = category.strip().lower()
        loc_filter = location.strip().lower()

        filtered = []
        for g in gigs:
            if keyword:
                haystack = " ".join([
                    g["title"],
                    g["description"],
                    g["category"],
                    " ".join(g["required_skills"]),
                    g["public_location"],
                ]).lower()
                if keyword not in haystack:
                    continue
            if cat_filter and cat_filter != "all" and g["category"].lower() != cat_filter:
                continue
            if work_mode and work_mode != "all" and g["work_mode"] != work_mode:
                continue
            if loc_filter and loc_filter not in g["public_location"].lower():
                continue
            if min_budget is not None and g["budget_amount"] < min_budget:
                continue
            if max_budget is not None and g["budget_amount"] > max_budget:
                continue
            filtered.append(g)

        if sort == "budget_desc":
            filtered.sort(key=lambda x: x["budget_amount"], reverse=True)
        elif sort == "deadline_asc":
            filtered.sort(key=lambda x: x["deadline"] or "zzz")
        else:
            filtered.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return filtered

    @router.get("/api/gigs/{gig_id}")
    def get_gig_detail(
        gig_id: str,
        current_user: Optional[dict] = Depends(optional_authenticate_request),
    ):
        with get_db() as db:
            row = db.execute("SELECT * FROM gigs WHERE id = ?", (gig_id,)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            user_id = current_user["sub"] if current_user else None
            is_owner = user_id == row["client_id"]
            is_selected_worker = False
            is_admin = False
            if user_id:
                eng = db.execute(
                    "SELECT id FROM engagements WHERE gig_id = ? AND worker_id = ?",
                    (gig_id, user_id),
                ).fetchone()
                is_selected_worker = eng is not None
                role_row = db.execute(
                    "SELECT role FROM account_roles WHERE user_id = ?",
                    (user_id,),
                ).fetchone()
                is_admin = bool(role_row and role_row["role"] == "admin")
            if row["status"] != "Open" and not (is_owner or is_selected_worker or is_admin):
                raise HTTPException(status_code=403, detail="Gig is not publicly accessible")
            return _serialize_gig(
                row,
                include_private_location=(is_owner or is_selected_worker or is_admin),
            )

    @router.get("/api/worker/profile")
    def get_worker_profile(current_user: dict = Depends(require_role("candidate"))):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT * FROM worker_profiles WHERE user_id = ?", (user_id,)).fetchone()
            completed = db.execute(
                "SELECT COUNT(*) AS count FROM engagements WHERE worker_id = ? AND status = 'Completed'",
                (user_id,),
            ).fetchone()["count"]
            rating_row = db.execute(
                "SELECT AVG(rating) AS avg_rating, COUNT(*) AS review_count FROM gig_reviews WHERE reviewee_id = ?",
                (user_id,),
            ).fetchone()
            reviews = db.execute(
                """SELECT r.id, r.rating, r.comment, r.created_at, g.title AS gig_title
                   FROM gig_reviews r
                   JOIN gigs g ON g.id = r.gig_id
                   WHERE r.reviewee_id = ?
                   ORDER BY r.created_at DESC""",
                (user_id,),
            ).fetchall()
        profile = dict(row) if row else {
            "user_id": user_id,
            "display_name": "",
            "bio": "",
            "city": "",
            "state": "",
            "country": "Nigeria",
            "availability": "Flexible",
            "education": "",
            "preferred_modes": ["remote"],
            "skills": [],
            "interests": "",
            "visibility": "public",
        }
        profile["preferred_modes"] = _json_loads_list(profile.get("preferred_modes"))
        profile["skills"] = _json_loads_list(profile.get("skills"))
        profile["completed_count"] = completed
        profile["avg_rating"] = round(float(rating_row["avg_rating"]), 2) if rating_row and rating_row["avg_rating"] else None
        profile["review_count"] = rating_row["review_count"] if rating_row else 0
        profile["reviews"] = [dict(r) for r in reviews]
        return profile

    @router.put("/api/worker/profile")
    def update_worker_profile(
        payload: WorkerProfilePayload,
        current_user: dict = Depends(require_role("candidate")),
    ):
        user_id = current_user["sub"]
        skills = _dedupe_strings(payload.skills)
        modes = _dedupe_strings(list(payload.preferred_modes)) or ["remote"]
        with get_db() as db:
            db.execute(
                """INSERT INTO worker_profiles
                   (user_id, display_name, bio, city, state, country, availability,
                    education, preferred_modes, skills, interests, visibility, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                   ON CONFLICT(user_id) DO UPDATE SET
                       display_name = excluded.display_name,
                       bio = excluded.bio,
                       city = excluded.city,
                       state = excluded.state,
                       country = excluded.country,
                       availability = excluded.availability,
                       education = excluded.education,
                       preferred_modes = excluded.preferred_modes,
                       skills = excluded.skills,
                       interests = excluded.interests,
                       visibility = excluded.visibility,
                       updated_at = CURRENT_TIMESTAMP""",
                (
                    user_id,
                    payload.display_name.strip(),
                    payload.bio.strip(),
                    payload.city.strip(),
                    payload.state.strip(),
                    payload.country.strip() or "Nigeria",
                    payload.availability.strip(),
                    payload.education.strip(),
                    json.dumps(modes),
                    json.dumps(skills),
                    payload.interests.strip(),
                    payload.visibility,
                ),
            )
        return {"success": True, "message": "Worker profile updated"}

    @router.get("/api/worker/portfolio")
    def get_worker_portfolio(current_user: dict = Depends(require_role("candidate"))):
        with get_db() as db:
            rows = db.execute(
                """SELECT p.*, g.title AS gig_title, g.work_mode, g.category
                   FROM portfolio_items p
                   JOIN gigs g ON g.id = p.gig_id
                   WHERE p.worker_id = ?
                   ORDER BY p.created_at DESC""",
                (current_user["sub"],),
            ).fetchall()
        return [
            {**dict(r), "is_public": bool(r["is_public"])}
            for r in rows
        ]

    @router.post("/api/worker/portfolio", status_code=201)
    def add_portfolio_item(
        payload: PortfolioCreatePayload,
        current_user: dict = Depends(require_role("candidate")),
    ):
        user_id = current_user["sub"]
        with get_db() as db:
            eng = db.execute(
                "SELECT id FROM engagements WHERE gig_id = ? AND worker_id = ? AND status = 'Completed'",
                (payload.gig_id, user_id),
            ).fetchone()
            if eng is None:
                raise HTTPException(
                    status_code=403,
                    detail="Only completed gigs assigned to you can be added to your portfolio",
                )
            item_id = f"port-{uuid.uuid4().hex[:12]}"
            db.execute(
                """INSERT INTO portfolio_items
                   (id, worker_id, gig_id, title, description, work_url, is_public)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    item_id,
                    user_id,
                    payload.gig_id,
                    payload.title.strip(),
                    payload.description.strip(),
                    payload.work_url.strip(),
                    int(payload.is_public),
                ),
            )
        return {"success": True, "id": item_id}

    @router.get("/api/client/profile")
    def get_client_profile(current_user: dict = Depends(require_role("employer"))):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT * FROM client_profiles WHERE user_id = ?", (user_id,)).fetchone()
        if row:
            return dict(row)
        return {
            "user_id": user_id,
            "display_name": "",
            "organization_name": "",
            "client_type": "business",
            "description": "",
            "city": "",
            "state": "",
            "country": "Nigeria",
            "contact_preference": "In-platform notifications",
        }

    @router.put("/api/client/profile")
    def update_client_profile(
        payload: ClientProfilePayload,
        current_user: dict = Depends(require_role("employer")),
    ):
        user_id = current_user["sub"]
        with get_db() as db:
            db.execute(
                """INSERT INTO client_profiles
                   (user_id, display_name, organization_name, client_type, description,
                    city, state, country, contact_preference, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                   ON CONFLICT(user_id) DO UPDATE SET
                       display_name = excluded.display_name,
                       organization_name = excluded.organization_name,
                       client_type = excluded.client_type,
                       description = excluded.description,
                       city = excluded.city,
                       state = excluded.state,
                       country = excluded.country,
                       contact_preference = excluded.contact_preference,
                       updated_at = CURRENT_TIMESTAMP""",
                (
                    user_id,
                    payload.display_name.strip(),
                    payload.organization_name.strip(),
                    payload.client_type,
                    payload.description.strip(),
                    payload.city.strip(),
                    payload.state.strip(),
                    payload.country.strip() or "Nigeria",
                    payload.contact_preference.strip(),
                ),
            )
        return {"success": True, "message": "Client profile updated"}

    @router.get("/api/client/gigs")
    def list_client_gigs(current_user: dict = Depends(require_role("employer"))):
        user_id = current_user["sub"]
        with get_db() as db:
            rows = db.execute(
                "SELECT * FROM gigs WHERE client_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()
            counts = db.execute(
                """SELECT gig_id, COUNT(*) AS app_count
                   FROM gig_applications
                   WHERE gig_id IN (SELECT id FROM gigs WHERE client_id = ?)
                     AND status != 'Withdrawn'
                   GROUP BY gig_id""",
                (user_id,),
            ).fetchall()
        count_map = {r["gig_id"]: r["app_count"] for r in counts}
        result = []
        for row in rows:
            serialized = _serialize_gig(row, include_private_location=True)
            serialized["application_count"] = count_map.get(row["id"], 0)
            result.append(serialized)
        return result

    @router.post("/api/gigs", status_code=201)
    def create_gig(
        payload: GigCreatePayload,
        current_user: dict = Depends(require_role("employer")),
    ):
        user_id = current_user["sub"]
        status = "Draft"
        if payload.submit_for_review:
            _validate_gig_ready_for_publish(payload)
            if payload.auto_approve and not is_production:
                status = "Open"
            else:
                status = "Pending Review"

        gig_id = f"gig-{uuid.uuid4().hex[:10]}"
        skills = _dedupe_strings(payload.required_skills)
        with get_db() as db:
            client_row = db.execute(
                "SELECT organization_name, display_name FROM client_profiles WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            client_name = (
                (client_row["organization_name"] or client_row["display_name"])
                if client_row
                else ""
            ) or "Skillora Client"
            db.execute(
                """INSERT INTO gigs
                   (id, client_id, client_name, title, description, category, required_skills,
                    work_mode, budget_type, budget_amount, currency, deadline, deliverables,
                    completion_method, public_location, private_address, location_instructions,
                    hybrid_remote_notes, attachments, status)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    gig_id,
                    user_id,
                    client_name,
                    payload.title.strip(),
                    payload.description.strip(),
                    payload.category.strip(),
                    json.dumps(skills),
                    payload.work_mode,
                    payload.budget_type,
                    payload.budget_amount,
                    payload.currency,
                    payload.deadline.strip(),
                    payload.deliverables.strip(),
                    payload.completion_method,
                    payload.public_location.strip() if payload.work_mode != "remote" else (payload.public_location.strip() or "Remote"),
                    payload.private_address.strip(),
                    payload.location_instructions.strip(),
                    payload.hybrid_remote_notes.strip(),
                    json.dumps(payload.attachments),
                    status,
                ),
            )
            _record_audit(db, user_id, "gig_created", "gig", gig_id, "", status, payload.title.strip())
            created = db.execute("SELECT * FROM gigs WHERE id = ?", (gig_id,)).fetchone()
        return _serialize_gig(created, include_private_location=True)

    @router.put("/api/gigs/{gig_id}")
    def update_gig(
        gig_id: str,
        payload: GigCreatePayload,
        current_user: dict = Depends(require_role("employer")),
    ):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT * FROM gigs WHERE id = ? AND client_id = ?", (gig_id, user_id)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            if row["status"] not in {"Draft", "Pending Review", "Open", "Rejected"}:
                raise HTTPException(status_code=409, detail="Cannot edit a gig after a worker has been selected")

            new_status = row["status"]
            if payload.submit_for_review:
                _validate_gig_ready_for_publish(payload)
                new_status = "Open" if (payload.auto_approve and not is_production) else "Pending Review"

            skills = _dedupe_strings(payload.required_skills)
            db.execute(
                """UPDATE gigs SET
                       title = ?, description = ?, category = ?, required_skills = ?,
                       work_mode = ?, budget_type = ?, budget_amount = ?, currency = ?,
                       deadline = ?, deliverables = ?, completion_method = ?,
                       public_location = ?, private_address = ?, location_instructions = ?,
                       hybrid_remote_notes = ?, attachments = ?, status = ?,
                       updated_at = CURRENT_TIMESTAMP
                   WHERE id = ? AND client_id = ?""",
                (
                    payload.title.strip(),
                    payload.description.strip(),
                    payload.category.strip(),
                    json.dumps(skills),
                    payload.work_mode,
                    payload.budget_type,
                    payload.budget_amount,
                    payload.currency,
                    payload.deadline.strip(),
                    payload.deliverables.strip(),
                    payload.completion_method,
                    payload.public_location.strip(),
                    payload.private_address.strip(),
                    payload.location_instructions.strip(),
                    payload.hybrid_remote_notes.strip(),
                    json.dumps(payload.attachments),
                    new_status,
                    gig_id,
                    user_id,
                ),
            )
            _record_audit(db, user_id, "gig_updated", "gig", gig_id, row["status"], new_status)
            updated = db.execute("SELECT * FROM gigs WHERE id = ?", (gig_id,)).fetchone()
        return _serialize_gig(updated, include_private_location=True)

    @router.post("/api/gigs/{gig_id}/submit-review")
    def submit_gig_for_review(
        gig_id: str,
        auto_approve: bool = Query(default=False),
        current_user: dict = Depends(require_role("employer")),
    ):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT * FROM gigs WHERE id = ? AND client_id = ?", (gig_id, user_id)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            if row["status"] not in {"Draft", "Rejected"}:
                raise HTTPException(status_code=409, detail="Only Draft or Rejected gigs can be submitted for review")
            _validate_gig_ready_for_publish(
                GigCreatePayload(
                    title=row["title"],
                    description=row["description"],
                    category=row["category"],
                    required_skills=_json_loads_list(row["required_skills"]),
                    work_mode=row["work_mode"],
                    budget_type=row["budget_type"],
                    budget_amount=row["budget_amount"],
                    currency=row["currency"],
                    deadline=row["deadline"],
                    deliverables=row["deliverables"],
                    completion_method=row["completion_method"],
                    public_location=row["public_location"],
                )
            )
            target_status = "Open" if (auto_approve and not is_production) else "Pending Review"
            db.execute(
                "UPDATE gigs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (target_status, gig_id),
            )
            _record_audit(db, user_id, "gig_submitted_review", "gig", gig_id, row["status"], target_status)
        return {"success": True, "status": target_status}

    @router.post("/api/gigs/{gig_id}/pause")
    def pause_gig(gig_id: str, current_user: dict = Depends(require_role("employer"))):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT status, title FROM gigs WHERE id = ? AND client_id = ?", (gig_id, user_id)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            if row["status"] != "Open":
                raise HTTPException(status_code=409, detail="Only Open gigs can be paused")
            db.execute("UPDATE gigs SET status = 'Paused', updated_at = CURRENT_TIMESTAMP WHERE id = ?", (gig_id,))
            apps = db.execute("SELECT worker_id FROM gig_applications WHERE gig_id = ? AND status = 'Pending'", (gig_id,)).fetchall()
            for app_row in apps:
                _notify(db, app_row["worker_id"], "gig_paused", "Gig paused", f"'{row['title']}' has been temporarily paused by the client.", "/worker")
            _record_audit(db, user_id, "gig_paused", "gig", gig_id, "Open", "Paused")
        return {"success": True, "status": "Paused"}

    @router.post("/api/gigs/{gig_id}/resume")
    def resume_gig(gig_id: str, current_user: dict = Depends(require_role("employer"))):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT status FROM gigs WHERE id = ? AND client_id = ?", (gig_id, user_id)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            if row["status"] != "Paused":
                raise HTTPException(status_code=409, detail="Only Paused gigs can be resumed")
            db.execute("UPDATE gigs SET status = 'Open', updated_at = CURRENT_TIMESTAMP WHERE id = ?", (gig_id,))
            _record_audit(db, user_id, "gig_resumed", "gig", gig_id, "Paused", "Open")
        return {"success": True, "status": "Open"}

    @router.post("/api/gigs/{gig_id}/cancel")
    def cancel_gig(
        gig_id: str,
        payload: GigCancelPayload,
        current_user: dict = Depends(require_role("employer")),
    ):
        user_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT status, title FROM gigs WHERE id = ? AND client_id = ?", (gig_id, user_id)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            if row["status"] == "Completed":
                raise HTTPException(status_code=409, detail="Completed gigs cannot be cancelled")
            db.execute(
                "UPDATE gigs SET status = 'Cancelled', cancellation_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (payload.reason.strip(), gig_id),
            )
            apps = db.execute("SELECT worker_id FROM gig_applications WHERE gig_id = ?", (gig_id,)).fetchall()
            for app_row in apps:
                _notify(db, app_row["worker_id"], "gig_cancelled", "Gig cancelled", f"'{row['title']}' was cancelled: {payload.reason.strip()}", "/worker")
            _record_audit(db, user_id, "gig_cancelled", "gig", gig_id, row["status"], "Cancelled", payload.reason.strip())
        return {"success": True, "status": "Cancelled"}

    @router.post("/api/gigs/{gig_id}/apply", status_code=201)
    def apply_for_gig(
        gig_id: str,
        payload: ApplicationCreatePayload,
        current_user: dict = Depends(require_role("candidate")),
    ):
        worker_id = current_user["sub"]
        with get_db() as db:
            gig = db.execute("SELECT id, client_id, title, status FROM gigs WHERE id = ?", (gig_id,)).fetchone()
            if gig is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            if gig["status"] != "Open":
                raise HTTPException(status_code=409, detail="Applications are only accepted for Open gigs")
            if gig["client_id"] == worker_id:
                raise HTTPException(status_code=403, detail="You cannot apply to your own gig")
            profile = db.execute("SELECT display_name FROM worker_profiles WHERE user_id = ?", (worker_id,)).fetchone()
            worker_name = (profile["display_name"] if profile and profile["display_name"] else "") or "Skillora Talent"
            app_id = f"app-{uuid.uuid4().hex[:12]}"
            try:
                db.execute(
                    """INSERT INTO gig_applications
                       (id, gig_id, worker_id, worker_name, message, sample_url, proposed_timeframe, status)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')""",
                    (
                        app_id,
                        gig_id,
                        worker_id,
                        worker_name,
                        payload.message.strip(),
                        payload.sample_url.strip(),
                        payload.proposed_timeframe.strip(),
                    ),
                )
            except (sqlite3.IntegrityError, UniqueViolation) as exc:
                raise HTTPException(status_code=409, detail="You have already applied for this gig") from exc
            _notify(
                db,
                gig["client_id"],
                "application_received",
                "New gig application",
                f"{worker_name} applied for '{gig['title']}'.",
                "/employer",
            )
        return {"success": True, "application_id": app_id, "status": "Pending"}

    @router.get("/api/worker/applications")
    def list_worker_applications(current_user: dict = Depends(require_role("candidate"))):
        with get_db() as db:
            rows = db.execute(
                """SELECT a.*, g.title AS gig_title, g.work_mode, g.budget_amount,
                          g.currency, g.deadline, g.status AS gig_status, g.public_location
                   FROM gig_applications a
                   JOIN gigs g ON g.id = a.gig_id
                   WHERE a.worker_id = ?
                   ORDER BY a.created_at DESC""",
                (current_user["sub"],),
            ).fetchall()
        return [dict(r) for r in rows]

    @router.post("/api/worker/applications/{app_id}/withdraw")
    def withdraw_application(
        app_id: str,
        current_user: dict = Depends(require_role("candidate")),
    ):
        with get_db() as db:
            row = db.execute(
                "SELECT id, status FROM gig_applications WHERE id = ? AND worker_id = ?",
                (app_id, current_user["sub"]),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Application not found")
            if row["status"] != "Pending":
                raise HTTPException(status_code=409, detail="Only Pending applications can be withdrawn")
            db.execute(
                "UPDATE gig_applications SET status = 'Withdrawn', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (app_id,),
            )
        return {"success": True, "status": "Withdrawn"}

    @router.get("/api/client/gigs/{gig_id}/applications")
    def list_gig_applications(
        gig_id: str,
        current_user: dict = Depends(require_role("employer")),
    ):
        with get_db() as db:
            gig = db.execute(
                "SELECT id FROM gigs WHERE id = ? AND client_id = ?",
                (gig_id, current_user["sub"]),
            ).fetchone()
            if gig is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            rows = db.execute(
                """SELECT a.*, wp.bio AS worker_bio, wp.skills AS worker_skills,
                          wp.city AS worker_city, wp.country AS worker_country
                   FROM gig_applications a
                   LEFT JOIN worker_profiles wp ON wp.user_id = a.worker_id
                   WHERE a.gig_id = ? AND a.status != 'Withdrawn'
                   ORDER BY a.created_at DESC""",
                (gig_id,),
            ).fetchall()
            results = []
            for row in rows:
                item = dict(row)
                item["worker_skills"] = _json_loads_list(item.get("worker_skills"))
                completed = db.execute(
                    "SELECT COUNT(*) AS c FROM engagements WHERE worker_id = ? AND status = 'Completed'",
                    (row["worker_id"],),
                ).fetchone()["c"]
                rating = db.execute(
                    "SELECT AVG(rating) AS avg_rating FROM gig_reviews WHERE reviewee_id = ?",
                    (row["worker_id"],),
                ).fetchone()["avg_rating"]
                item["worker_completed_gigs"] = completed
                item["worker_avg_rating"] = round(float(rating), 2) if rating else None
                results.append(item)
        return results

    @router.post("/api/client/applications/{app_id}/decide")
    def decide_application(
        app_id: str,
        payload: ApplicationDecisionPayload,
        current_user: dict = Depends(require_role("employer")),
    ):
        client_id = current_user["sub"]
        with get_db() as db:
            app_row = db.execute(
                """SELECT a.*, g.client_id, g.title, g.description, g.budget_amount,
                          g.currency, g.deadline, g.deliverables, g.completion_method, g.status AS gig_status
                   FROM gig_applications a
                   JOIN gigs g ON g.id = a.gig_id
                   WHERE a.id = ?""",
                (app_id,),
            ).fetchone()
            if app_row is None or app_row["client_id"] != client_id:
                raise HTTPException(status_code=404, detail="Application not found")
            if app_row["status"] != "Pending":
                raise HTTPException(status_code=409, detail="Application has already been processed")

            if payload.decision == "decline":
                db.execute(
                    "UPDATE gig_applications SET status = 'Declined', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    (app_id,),
                )
                _notify(
                    db,
                    app_row["worker_id"],
                    "application_declined",
                    "Application update",
                    f"Your application for '{app_row['title']}' was not selected.",
                    "/worker",
                )
                return {"success": True, "status": "Declined"}

            if app_row["gig_status"] != "Open":
                raise HTTPException(status_code=409, detail="This gig is no longer Open for worker selection")

            existing_eng = db.execute(
                "SELECT id FROM engagements WHERE gig_id = ? AND status != 'Cancelled'",
                (app_row["gig_id"],),
            ).fetchone()
            if existing_eng is not None:
                raise HTTPException(status_code=409, detail="A worker has already been selected for this gig")

            eng_id = f"eng-{uuid.uuid4().hex[:12]}"
            db.execute(
                "UPDATE gig_applications SET status = 'Accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (app_id,),
            )
            db.execute(
                "UPDATE gig_applications SET status = 'Declined', updated_at = CURRENT_TIMESTAMP WHERE gig_id = ? AND id != ? AND status = 'Pending'",
                (app_row["gig_id"], app_id),
            )
            db.execute(
                """INSERT INTO engagements
                   (id, gig_id, client_id, worker_id, application_id, agreed_scope,
                    agreed_budget, currency, deadline, deliverables, completion_method, status)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress')""",
                (
                    eng_id,
                    app_row["gig_id"],
                    client_id,
                    app_row["worker_id"],
                    app_id,
                    app_row["description"],
                    app_row["budget_amount"],
                    app_row["currency"],
                    app_row["deadline"],
                    app_row["deliverables"],
                    app_row["completion_method"],
                ),
            )
            db.execute(
                "UPDATE gigs SET status = 'In Progress', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (app_row["gig_id"],),
            )
            _notify(
                db,
                app_row["worker_id"],
                "worker_selected",
                "You were selected!",
                f"You have been selected for '{app_row['title']}'. Check your active engagements for full scope and instructions.",
                "/worker",
            )
            _record_audit(db, client_id, "worker_selected", "gig", app_row["gig_id"], "Open", "In Progress", app_row["worker_id"])
        return {"success": True, "status": "Accepted", "engagement_id": eng_id}

    def _hydrate_engagements(db, rows, viewer_id: str) -> list[dict]:
        hydrated = []
        for row in rows:
            item = dict(row)
            subs = db.execute(
                "SELECT * FROM gig_submissions WHERE engagement_id = ? ORDER BY created_at DESC",
                (row["id"],),
            ).fetchall()
            reviews = db.execute(
                "SELECT * FROM gig_reviews WHERE engagement_id = ?",
                (row["id"],),
            ).fetchall()
            pay = db.execute(
                "SELECT * FROM payment_records WHERE engagement_id = ?",
                (row["id"],),
            ).fetchone()
            item["submissions"] = [
                {**dict(s), "evidence_items": _json_loads_list(s["evidence_items"])}
                for s in subs
            ]
            item["reviews"] = [dict(rv) for rv in reviews]
            item["has_reviewed"] = any(rv["reviewer_id"] == viewer_id for rv in reviews)
            item["payment_record"] = dict(pay) if pay else None
            hydrated.append(item)
        return hydrated

    @router.get("/api/worker/engagements")
    def list_worker_engagements(current_user: dict = Depends(require_role("candidate"))):
        worker_id = current_user["sub"]
        with get_db() as db:
            rows = db.execute(
                """SELECT e.*, g.title AS gig_title, g.work_mode, g.category, g.client_name,
                          g.public_location, g.private_address, g.location_instructions,
                          g.hybrid_remote_notes
                   FROM engagements e
                   JOIN gigs g ON g.id = e.gig_id
                   WHERE e.worker_id = ?
                   ORDER BY e.updated_at DESC""",
                (worker_id,),
            ).fetchall()
            return _hydrate_engagements(db, rows, worker_id)

    @router.get("/api/client/engagements")
    def list_client_engagements(current_user: dict = Depends(require_role("employer"))):
        client_id = current_user["sub"]
        with get_db() as db:
            rows = db.execute(
                """SELECT e.*, g.title AS gig_title, g.work_mode, g.category, g.public_location,
                          wp.display_name AS worker_name
                   FROM engagements e
                   JOIN gigs g ON g.id = e.gig_id
                   LEFT JOIN worker_profiles wp ON wp.user_id = e.worker_id
                   WHERE e.client_id = ?
                   ORDER BY e.updated_at DESC""",
                (client_id,),
            ).fetchall()
            return _hydrate_engagements(db, rows, client_id)

    @router.post("/api/engagements/{engagement_id}/submit", status_code=201)
    def submit_engagement_work(
        engagement_id: str,
        payload: SubmissionCreatePayload,
        current_user: dict = Depends(require_role("candidate")),
    ):
        worker_id = current_user["sub"]
        with get_db() as db:
            eng = db.execute(
                """SELECT e.*, g.title AS gig_title
                   FROM engagements e JOIN gigs g ON g.id = e.gig_id
                   WHERE e.id = ? AND e.worker_id = ?""",
                (engagement_id, worker_id),
            ).fetchone()
            if eng is None:
                raise HTTPException(status_code=404, detail="Engagement not found")
            if eng["status"] not in {"In Progress", "Revision Requested"}:
                raise HTTPException(status_code=409, detail="Work cannot be submitted in current engagement state")

            sub_id = f"sub-{uuid.uuid4().hex[:12]}"
            db.execute(
                """INSERT INTO gig_submissions
                   (id, engagement_id, gig_id, worker_id, submission_type, summary_note,
                    external_url, report_text, evidence_items, status)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')""",
                (
                    sub_id,
                    engagement_id,
                    eng["gig_id"],
                    worker_id,
                    payload.submission_type,
                    payload.summary_note.strip(),
                    payload.external_url.strip(),
                    payload.report_text.strip(),
                    json.dumps(payload.evidence_items),
                ),
            )
            db.execute(
                "UPDATE engagements SET status = 'Submitted', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (engagement_id,),
            )
            db.execute(
                "UPDATE gigs SET status = 'Submitted', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (eng["gig_id"],),
            )
            _notify(
                db,
                eng["client_id"],
                "work_submitted",
                "Work submitted for review",
                f"Deliverables for '{eng['gig_title']}' are ready for your review.",
                "/employer",
            )
        return {"success": True, "submission_id": sub_id, "status": "Submitted"}

    @router.post("/api/engagements/{engagement_id}/request-revision")
    def request_revision(
        engagement_id: str,
        payload: RevisionRequestPayload,
        current_user: dict = Depends(require_role("employer")),
    ):
        client_id = current_user["sub"]
        with get_db() as db:
            eng = db.execute(
                """SELECT e.*, g.title AS gig_title
                   FROM engagements e JOIN gigs g ON g.id = e.gig_id
                   WHERE e.id = ? AND e.client_id = ?""",
                (engagement_id, client_id),
            ).fetchone()
            if eng is None:
                raise HTTPException(status_code=404, detail="Engagement not found")
            if eng["status"] != "Submitted":
                raise HTTPException(status_code=409, detail="Revisions can only be requested on submitted work")

            latest_sub = db.execute(
                "SELECT id FROM gig_submissions WHERE engagement_id = ? ORDER BY created_at DESC LIMIT 1",
                (engagement_id,),
            ).fetchone()
            if latest_sub:
                db.execute(
                    "UPDATE gig_submissions SET status = 'Revision Requested', revision_reason = ? WHERE id = ?",
                    (payload.reason.strip(), latest_sub["id"]),
                )
            db.execute(
                "UPDATE engagements SET status = 'Revision Requested', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (engagement_id,),
            )
            db.execute(
                "UPDATE gigs SET status = 'Revision Requested', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (eng["gig_id"],),
            )
            _notify(
                db,
                eng["worker_id"],
                "revision_requested",
                "Revision requested",
                f"Revision requested on '{eng['gig_title']}': {payload.reason.strip()}",
                "/worker",
            )
        return {"success": True, "status": "Revision Requested"}

    @router.post("/api/engagements/{engagement_id}/confirm-completion")
    def confirm_completion(
        engagement_id: str,
        current_user: dict = Depends(require_role("employer")),
    ):
        client_id = current_user["sub"]
        with get_db() as db:
            eng = db.execute(
                """SELECT e.*, g.title AS gig_title
                   FROM engagements e JOIN gigs g ON g.id = e.gig_id
                   WHERE e.id = ? AND e.client_id = ?""",
                (engagement_id, client_id),
            ).fetchone()
            if eng is None:
                raise HTTPException(status_code=404, detail="Engagement not found")
            if eng["status"] == "Completed":
                return {"success": True, "status": "Completed"}

            sub = db.execute(
                "SELECT id FROM gig_submissions WHERE engagement_id = ? ORDER BY created_at DESC LIMIT 1",
                (engagement_id,),
            ).fetchone()
            if sub is None and eng["completion_method"] != "confirmation":
                raise HTTPException(
                    status_code=409,
                    detail="Cannot confirm completion before the worker submits evidence",
                )
            if sub:
                db.execute(
                    "UPDATE gig_submissions SET status = 'Approved' WHERE id = ?",
                    (sub["id"],),
                )
            db.execute(
                "UPDATE engagements SET status = 'Completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (engagement_id,),
            )
            db.execute(
                "UPDATE gigs SET status = 'Completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (eng["gig_id"],),
            )

            existing_pay = db.execute(
                "SELECT id FROM payment_records WHERE engagement_id = ?",
                (engagement_id,),
            ).fetchone()
            if existing_pay is None:
                amount = int(eng["agreed_budget"] or 0)
                fee = int(round(amount * 0.1))
                db.execute(
                    """INSERT INTO payment_records
                       (id, engagement_id, gig_id, client_id, worker_id, amount,
                        platform_fee, worker_earnings, currency, status, reference)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)""",
                    (
                        f"pay-{uuid.uuid4().hex[:12]}",
                        engagement_id,
                        eng["gig_id"],
                        client_id,
                        eng["worker_id"],
                        amount,
                        fee,
                        max(0, amount - fee),
                        eng["currency"],
                        f"manual-{engagement_id}",
                    ),
                )
            _notify(
                db,
                eng["worker_id"],
                "gig_completed",
                "Gig marked Completed",
                f"'{eng['gig_title']}' was confirmed complete! You can now leave a review and add it to your portfolio.",
                "/worker",
            )
            _record_audit(db, client_id, "gig_completed", "gig", eng["gig_id"], eng["status"], "Completed")
        return {"success": True, "status": "Completed"}

    @router.post("/api/engagements/{engagement_id}/reviews", status_code=201)
    def create_review(
        engagement_id: str,
        payload: ReviewCreatePayload,
        current_user: dict = Depends(authenticate_request),
    ):
        user_id = current_user["sub"]
        with get_db() as db:
            eng = db.execute("SELECT * FROM engagements WHERE id = ?", (engagement_id,)).fetchone()
            if eng is None:
                raise HTTPException(status_code=404, detail="Engagement not found")
            if eng["status"] != "Completed":
                raise HTTPException(status_code=409, detail="Reviews can only be submitted after completion")
            if user_id == eng["client_id"]:
                reviewer_role = "client"
                reviewee_id = eng["worker_id"]
            elif user_id == eng["worker_id"]:
                reviewer_role = "worker"
                reviewee_id = eng["client_id"]
            else:
                raise HTTPException(status_code=403, detail="Only participants can review this engagement")

            if reviewee_id == user_id:
                raise HTTPException(status_code=403, detail="You cannot review yourself")

            review_id = f"rev-{uuid.uuid4().hex[:12]}"
            try:
                db.execute(
                    """INSERT INTO gig_reviews
                       (id, engagement_id, gig_id, reviewer_id, reviewee_id, reviewer_role, rating, comment)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        review_id,
                        engagement_id,
                        eng["gig_id"],
                        user_id,
                        reviewee_id,
                        reviewer_role,
                        payload.rating,
                        payload.comment.strip(),
                    ),
                )
            except (sqlite3.IntegrityError, UniqueViolation) as exc:
                raise HTTPException(status_code=409, detail="You have already reviewed this engagement") from exc
        return {"success": True, "review_id": review_id}

    @router.get("/api/notifications")
    def get_notifications(current_user: dict = Depends(authenticate_request)):
        with get_db() as db:
            rows = db.execute(
                "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40",
                (current_user["sub"],),
            ).fetchall()
        return [{**dict(r), "is_read": bool(r["is_read"])} for r in rows]

    @router.post("/api/notifications/{notif_id}/read")
    def mark_notification_read(
        notif_id: str,
        current_user: dict = Depends(authenticate_request),
    ):
        with get_db() as db:
            db.execute(
                "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
                (notif_id, current_user["sub"]),
            )
        return {"success": True}

    @router.post("/api/notifications/read-all")
    def mark_all_notifications_read(current_user: dict = Depends(authenticate_request)):
        with get_db() as db:
            db.execute(
                "UPDATE notifications SET is_read = 1 WHERE user_id = ?",
                (current_user["sub"],),
            )
        return {"success": True}

    @router.post("/api/reports", status_code=201)
    def create_report(
        payload: ReportCreatePayload,
        current_user: dict = Depends(authenticate_request),
    ):
        report_id = f"rep-{uuid.uuid4().hex[:12]}"
        with get_db() as db:
            try:
                db.execute(
                    """INSERT INTO reports
                       (id, reporter_id, target_type, target_id, reason, details, status)
                       VALUES (?, ?, ?, ?, ?, ?, 'Open')""",
                    (
                        report_id,
                        current_user["sub"],
                        payload.target_type,
                        payload.target_id,
                        payload.reason.strip(),
                        payload.details.strip(),
                    ),
                )
            except (sqlite3.IntegrityError, UniqueViolation) as exc:
                raise HTTPException(status_code=409, detail="You have already reported this item") from exc
        return {"success": True, "report_id": report_id}

    @router.get("/api/admin/overview")
    def admin_overview(current_user: dict = Depends(require_role("admin"))):
        with get_db() as db:
            metrics = {
                "total_users": db.execute("SELECT COUNT(*) AS c FROM account_roles").fetchone()["c"],
                "active_workers": db.execute("SELECT COUNT(*) AS c FROM account_roles WHERE role = 'candidate'").fetchone()["c"],
                "active_clients": db.execute("SELECT COUNT(*) AS c FROM account_roles WHERE role = 'employer'").fetchone()["c"],
                "pending_gigs": db.execute("SELECT COUNT(*) AS c FROM gigs WHERE status = 'Pending Review'").fetchone()["c"],
                "open_gigs": db.execute("SELECT COUNT(*) AS c FROM gigs WHERE status = 'Open'").fetchone()["c"],
                "active_engagements": db.execute("SELECT COUNT(*) AS c FROM engagements WHERE status IN ('In Progress', 'Submitted', 'Revision Requested')").fetchone()["c"],
                "completed_gigs": db.execute("SELECT COUNT(*) AS c FROM gigs WHERE status = 'Completed'").fetchone()["c"],
                "open_reports": db.execute("SELECT COUNT(*) AS c FROM reports WHERE status IN ('Open', 'Investigating')").fetchone()["c"],
            }
            queue = db.execute(
                "SELECT * FROM gigs WHERE status = 'Pending Review' ORDER BY created_at ASC"
            ).fetchall()
            all_gigs = db.execute(
                "SELECT * FROM gigs ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
            reports = db.execute(
                "SELECT * FROM reports ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
            payments = db.execute(
                "SELECT * FROM payment_records ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
            audit_logs = db.execute(
                "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
        return {
            "metrics": metrics,
            "moderation_queue": [_serialize_gig(r, include_private_location=True) for r in queue],
            "gigs": [_serialize_gig(r, include_private_location=True) for r in all_gigs],
            "reports": [dict(r) for r in reports],
            "payments": [dict(r) for r in payments],
            "audit_logs": [dict(r) for r in audit_logs],
        }

    @router.post("/api/admin/gigs/{gig_id}/moderate")
    def moderate_gig(
        gig_id: str,
        payload: ModerationDecisionPayload,
        current_user: dict = Depends(require_role("admin")),
    ):
        admin_id = current_user["sub"]
        status_map = {
            "approve": "Open",
            "reject": "Rejected",
            "pause": "Paused",
            "remove": "Cancelled",
        }
        new_status = status_map[payload.action]
        if payload.action in {"reject", "remove"} and not payload.reason.strip():
            raise HTTPException(status_code=422, detail="A moderation reason is required")

        with get_db() as db:
            row = db.execute("SELECT id, client_id, title, status FROM gigs WHERE id = ?", (gig_id,)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Gig not found")
            db.execute(
                "UPDATE gigs SET status = ?, moderation_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (new_status, payload.reason.strip(), gig_id),
            )
            _notify(
                db,
                row["client_id"],
                f"gig_{payload.action}",
                f"Gig {new_status}",
                f"Your gig '{row['title']}' is now {new_status}." + (f" Reason: {payload.reason.strip()}" if payload.reason.strip() else ""),
                "/employer",
            )
            _record_audit(db, admin_id, f"moderate_{payload.action}", "gig", gig_id, row["status"], new_status, payload.reason.strip())
        return {"success": True, "status": new_status}

    @router.post("/api/admin/reports/{report_id}/resolve")
    def resolve_report(
        report_id: str,
        payload: ReportResolvePayload,
        current_user: dict = Depends(require_role("admin")),
    ):
        admin_id = current_user["sub"]
        with get_db() as db:
            row = db.execute("SELECT id, reporter_id, status FROM reports WHERE id = ?", (report_id,)).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Report not found")
            db.execute(
                "UPDATE reports SET status = ?, resolution_note = ? WHERE id = ?",
                (payload.status, payload.resolution_note.strip(), report_id),
            )
            _notify(
                db,
                row["reporter_id"],
                "report_updated",
                "Report status updated",
                f"Your report status is now {payload.status}: {payload.resolution_note.strip()}",
                "/",
            )
            _record_audit(db, admin_id, "resolve_report", "report", report_id, row["status"], payload.status, payload.resolution_note.strip())
        return {"success": True, "status": payload.status}

    return router
