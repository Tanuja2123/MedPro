"""Persistence for user-scoped product favourites (`public.favourites`)."""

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


class FavouriteStore:
    """CRUD store for per-user favourite products."""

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
                CREATE TABLE IF NOT EXISTS public.favourites (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_email text NOT NULL,
                    product_key text NOT NULL,
                    product jsonb NOT NULL DEFAULT '{}'::jsonb,
                    created_at timestamptz NOT NULL DEFAULT now(),
                    UNIQUE (user_email, product_key)
                )
                """
            )
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_favourites_user_email ON public.favourites (user_email, created_at DESC)"
            )
            conn.commit()

    def _init_sqlite(self) -> None:
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS favourites (
                    id TEXT PRIMARY KEY,
                    user_email TEXT NOT NULL,
                    product_key TEXT NOT NULL,
                    product TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    UNIQUE (user_email, product_key)
                )
                """
            )
            conn.commit()

    def add_favourite(self, *, user_email: str, product_key: str, product: dict[str, Any]) -> dict[str, Any]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.favourites (user_email, product_key, product)
                    VALUES (%s, %s, %s::jsonb)
                    ON CONFLICT (user_email, product_key)
                    DO UPDATE SET product = EXCLUDED.product
                    RETURNING id::text, user_email, product_key, product, created_at::text
                    """,
                    (user_email, product_key, json.dumps(product)),
                )
                row = dict(cur.fetchone())
                conn.commit()
                return row

        fid = str(uuid.uuid4())
        now = _utc_now_iso()
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                INSERT INTO favourites (id, user_email, product_key, product, created_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(user_email, product_key)
                DO UPDATE SET product = excluded.product
                """,
                (fid, user_email, product_key, json.dumps(product), now),
            )
            conn.commit()
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT id, user_email, product_key, product, created_at FROM favourites WHERE user_email = ? AND product_key = ?",
                (user_email, product_key),
            ).fetchone()
            d = dict(row)
            d["product"] = json.loads(d["product"])
            return d

    def list_favourites(self, *, user_email: str) -> list[dict[str, Any]]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, user_email, product_key, product, created_at::text
                    FROM public.favourites
                    WHERE user_email = %s
                    ORDER BY created_at DESC
                    """,
                    (user_email,),
                )
                return [dict(r) for r in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT id, user_email, product_key, product, created_at
                FROM favourites
                WHERE user_email = ?
                ORDER BY created_at DESC
                """,
                (user_email,),
            ).fetchall()
            result = []
            for r in rows:
                d = dict(r)
                d["product"] = json.loads(d["product"])
                result.append(d)
            return result

    def remove_favourite(self, *, user_email: str, product_key: str) -> bool:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM public.favourites WHERE user_email = %s AND product_key = %s",
                    (user_email, product_key),
                )
                deleted = cur.rowcount > 0
                conn.commit()
                return deleted

        with sqlite3.connect(self.sqlite_path) as conn:
            cur = conn.execute(
                "DELETE FROM favourites WHERE user_email = ? AND product_key = ?",
                (user_email, product_key),
            )
            conn.commit()
            return cur.rowcount > 0
