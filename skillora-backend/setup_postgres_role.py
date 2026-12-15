import os

import psycopg
from psycopg import sql


ROLE_NAME = "skillora_app"


def setup_runtime_role() -> None:
    admin_url = os.getenv("DATABASE_ADMIN_URL")
    password = os.getenv("SKILLORA_APP_DB_PASSWORD")
    if not admin_url:
        raise RuntimeError("Set DATABASE_ADMIN_URL to the database owner connection string.")
    if not password or len(password) < 32:
        raise RuntimeError("SKILLORA_APP_DB_PASSWORD must be at least 32 characters.")

    with psycopg.connect(admin_url, autocommit=True) as connection:
        role_exists = connection.execute(
            "SELECT 1 FROM pg_roles WHERE rolname = %s",
            (ROLE_NAME,),
        ).fetchone()
        role = sql.Identifier(ROLE_NAME)
        password_literal = sql.Literal(password)
        if role_exists:
            connection.execute(
                sql.SQL(
                    "ALTER ROLE {} WITH LOGIN PASSWORD {} NOSUPERUSER NOCREATEDB "
                    "NOCREATEROLE NOINHERIT NOBYPASSRLS"
                ).format(role, password_literal)
            )
        else:
            connection.execute(
                sql.SQL(
                    "CREATE ROLE {} WITH LOGIN PASSWORD {} NOSUPERUSER NOCREATEDB "
                    "NOCREATEROLE NOINHERIT NOBYPASSRLS"
                ).format(role, password_literal)
            )

        database_name = connection.execute("SELECT current_database()").fetchone()[0]
        connection.execute(
            sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
                sql.Identifier(database_name),
                role,
            )
        )
        connection.execute(
            sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(role)
        )
        connection.execute(
            sql.SQL(
                "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {}"
            ).format(role)
        )
        connection.execute(
            sql.SQL(
                "ALTER DEFAULT PRIVILEGES IN SCHEMA public "
                "GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {}"
            ).format(role)
        )
        connection.execute(
            sql.SQL("ALTER ROLE {} SET row_security = on").format(role)
        )

    print("The least-privilege Skillora runtime role is ready.")


if __name__ == "__main__":
    setup_runtime_role()
