import os
import sqlite3

from main import DB_PATH, RLS_TABLES, configure_postgres_rls, get_db, init_database


TABLE_COLUMNS = {
    "candidates": ("id", "name", "category", "task", "score", "badge", "status"),
    "challenges": (
        "id", "title", "category", "difficulty", "points", "description",
        "requirements", "files", "company", "duration", "tags", "reward",
        "participants", "is_premium", "cost", "status", "passing_score",
        "employer_id",
    ),
    "employer_profiles": (
        "employer_id", "name", "tagline", "location", "website", "employees",
        "about", "tech_stack", "founded", "funding", "industry",
    ),
}


def migrate() -> None:
    if not os.getenv("DATABASE_ADMIN_URL"):
        raise RuntimeError("Set DATABASE_ADMIN_URL to the hosted PostgreSQL admin connection string.")
    if not DB_PATH.exists():
        raise FileNotFoundError(f"Local SQLite database not found: {DB_PATH}")

    init_database()
    source = sqlite3.connect(DB_PATH)
    source.row_factory = sqlite3.Row
    try:
        with get_db(admin=True) as target:
            for table in RLS_TABLES:
                target.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
            for table, columns in TABLE_COLUMNS.items():
                column_list = ", ".join(columns)
                placeholders = ", ".join("?" for _ in columns)
                query = (
                    f"INSERT INTO {table} ({column_list}) VALUES ({placeholders}) "
                    "ON CONFLICT DO NOTHING"
                )
                source_columns = {
                    row["name"] for row in source.execute(f"PRAGMA table_info({table})")
                }
                selected_columns = [column for column in columns if column in source_columns]
                selected_list = ", ".join(selected_columns)
                rows = source.execute(f"SELECT {selected_list} FROM {table}").fetchall()
                records = [
                    tuple(row[column] if column in source_columns else None for column in columns)
                    for row in rows
                ]
                target.executemany(query, records)
                print(f"Migrated {len(records)} rows from {table}.")
            configure_postgres_rls(target)
    finally:
        source.close()


if __name__ == "__main__":
    migrate()
