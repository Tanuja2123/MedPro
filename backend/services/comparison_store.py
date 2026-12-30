"""Persistence for user-scoped saved product comparisons (`public.saved_comparisons`)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

import psycopg
from psycopg.rows import dict_row


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ComparisonStore:
    """CRUD store for user-scoped structured product comparisons."""

    def __init__(self, *, database_url: str = "", sqlite_path: str = "medprocure_chat.db") -> None:
        self.database_url = database_url.strip()
        self.sqlite_path = sqlite_path
        self.is_postgres = self.database_url.startswith(("postgres://", "postgresql://"))
        if self.is_postgres:
            self._init_postgres()
        else:
            self._init_sqlite()

    def _pg_conn(self) -> psycopg.Connection[dict[str, Any]]:
        return psycopg.connect(self.database_url, row_factory=dict_row)

    def _init_postgres(self) -> None:
        with self._pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS public.saved_comparisons (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_email text NOT NULL DEFAULT '',
                    title text NOT NULL,
                    items jsonb NOT NULL DEFAULT '[]'::jsonb,
                    matrix jsonb NOT NULL DEFAULT '[]'::jsonb,
                    winner_name text NOT NULL DEFAULT '',
                    recommendation text NOT NULL DEFAULT '',
                    potential_savings text NOT NULL DEFAULT '',
                    created_at timestamptz NOT NULL DEFAULT now()
                )
                """
            )
            cur.execute("ALTER TABLE public.saved_comparisons ADD COLUMN IF NOT EXISTS user_email text NOT NULL DEFAULT ''")
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_saved_comparisons_user_email ON public.saved_comparisons (user_email, created_at DESC)"
            )
            conn.commit()

    def _init_sqlite(self) -> None:
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS saved_comparisons (
                    id TEXT PRIMARY KEY,
                    user_email TEXT NOT NULL DEFAULT '',
                    title TEXT NOT NULL,
                    items TEXT NOT NULL DEFAULT '[]',
                    matrix TEXT NOT NULL DEFAULT '[]',
                    winner_name TEXT NOT NULL DEFAULT '',
                    recommendation TEXT NOT NULL DEFAULT '',
                    potential_savings TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            cols = [r[1] for r in conn.execute("PRAGMA table_info(saved_comparisons)").fetchall()]
            if "user_email" not in cols:
                conn.execute("ALTER TABLE saved_comparisons ADD COLUMN user_email TEXT NOT NULL DEFAULT ''")
            conn.commit()

    def save_comparison(
        self,
        *,
        user_email: str,
        title: str,
        items: list[dict[str, Any]],
        matrix: list[dict[str, Any]],
        winner_name: str,
        recommendation: str,
        potential_savings: str = "",
    ) -> dict[str, Any]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.saved_comparisons
                        (user_email, title, items, matrix, winner_name, recommendation, potential_savings)
                    VALUES (%s, %s, %s::jsonb, %s::jsonb, %s, %s, %s)
                    RETURNING id::text, title, items, matrix, winner_name, recommendation, potential_savings, created_at::text
                    """,
                    (
                        user_email,
                        title,
                        json.dumps(items),
                        json.dumps(matrix),
                        winner_name,
                        recommendation,
                        potential_savings,
                    ),
                )
                row = dict(cur.fetchone())
                conn.commit()
                return row

        cid = str(uuid.uuid4())
        now = _utc_now_iso()
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                INSERT INTO saved_comparisons
                    (id, user_email, title, items, matrix, winner_name, recommendation, potential_savings, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    user_email,
                    title,
                    json.dumps(items),
                    json.dumps(matrix),
                    winner_name,
                    recommendation,
                    potential_savings,
                    now,
                ),
            )
            conn.commit()
        return {
            "id": cid,
            "title": title,
            "items": items,
            "matrix": matrix,
            "winner_name": winner_name,
            "recommendation": recommendation,
            "potential_savings": potential_savings,
            "created_at": now,
        }

    def list_comparisons(self, *, user_email: str, limit: int = 25) -> list[dict[str, Any]]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, title, items, matrix, winner_name, recommendation, potential_savings, created_at::text
                    FROM public.saved_comparisons
                    WHERE user_email = %s
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (user_email, limit),
                )
                return [dict(r) for r in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT id, title, items, matrix, winner_name, recommendation, potential_savings, created_at
                FROM saved_comparisons
                WHERE user_email = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (user_email, limit),
            ).fetchall()
            result = []
            for r in rows:
                d = dict(r)
                d["items"] = json.loads(d["items"])
                d["matrix"] = json.loads(d["matrix"])
                result.append(d)
            return result

    def delete_comparison(self, comparison_id: str, *, user_email: str) -> bool:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM public.saved_comparisons WHERE id = %s::uuid AND user_email = %s",
                    (comparison_id, user_email),
                )
                deleted = cur.rowcount > 0
                conn.commit()
                return deleted

        with sqlite3.connect(self.sqlite_path) as conn:
            cur = conn.execute(
                "DELETE FROM saved_comparisons WHERE id = ? AND user_email = ?",
                (comparison_id, user_email),
            )
            conn.commit()
            return cur.rowcount > 0
