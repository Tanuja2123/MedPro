"""Persistence for cached Explore category product shelves (`public.explore_catalog`)."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any

import psycopg
from psycopg.rows import dict_row


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _is_stale(fetched_at_raw: str, ttl_hours: int) -> bool:
    if not fetched_at_raw:
        return True
    try:
        dt = datetime.fromisoformat(str(fetched_at_raw).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return (_utc_now() - dt) > timedelta(hours=ttl_hours)
    except ValueError:
        return True


class ExploreStore:
    """Stores and retrieves TTL-cached Agent Reach category shelves."""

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
                CREATE TABLE IF NOT EXISTS public.explore_catalog (
                    category text PRIMARY KEY,
                    products_json jsonb NOT NULL DEFAULT '[]'::jsonb,
                    fetched_at timestamptz NOT NULL DEFAULT now()
                )
                """
            )
            conn.commit()

    def _init_sqlite(self) -> None:
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS explore_catalog (
                    category TEXT PRIMARY KEY,
                    products_json TEXT NOT NULL DEFAULT '[]',
                    fetched_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def get_all_categories(self, *, ttl_hours: int = 24) -> dict[str, dict[str, Any]]:
        rows: list[dict[str, Any]]
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    "SELECT category, products_json, fetched_at::text AS fetched_at FROM public.explore_catalog"
                )
                rows = [dict(r) for r in cur.fetchall()]
        else:
            with sqlite3.connect(self.sqlite_path) as conn:
                conn.row_factory = sqlite3.Row
                rows = [
                    dict(r)
                    for r in conn.execute(
                        "SELECT category, products_json, fetched_at FROM explore_catalog"
                    ).fetchall()
                ]

        out: dict[str, dict[str, Any]] = {}
        for row in rows:
            raw_products = row.get("products_json")
            products = (
                raw_products
                if isinstance(raw_products, list)
                else json.loads(raw_products or "[]")
            )
            fetched_at = str(row.get("fetched_at") or "")
            out[row["category"]] = {
                "products": products,
                "fetched_at": fetched_at,
                "stale": _is_stale(fetched_at, ttl_hours) or len(products) == 0,
            }
        return out

    def upsert_category(self, category: str, products: list[dict[str, Any]]) -> dict[str, Any]:
        now_iso = _utc_now().isoformat()
        payload = json.dumps(products, ensure_ascii=False)
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.explore_catalog (category, products_json, fetched_at)
                    VALUES (%s, %s::jsonb, %s::timestamptz)
                    ON CONFLICT (category)
                    DO UPDATE SET products_json = EXCLUDED.products_json, fetched_at = EXCLUDED.fetched_at
                    """,
                    (category, payload, now_iso),
                )
                conn.commit()
        else:
            with sqlite3.connect(self.sqlite_path) as conn:
                conn.execute(
                    """
                    INSERT INTO explore_catalog (category, products_json, fetched_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(category)
                    DO UPDATE SET products_json = excluded.products_json, fetched_at = excluded.fetched_at
                    """,
                    (category, payload, now_iso),
                )
                conn.commit()
        return {"products": products, "fetched_at": now_iso, "stale": False}
