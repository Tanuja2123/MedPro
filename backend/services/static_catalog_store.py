"""Persistence for read-only curated Explore products (`public.explore_static_products`).

Uses Supabase PostgreSQL (`psycopg`) when `database_url` is configured,
and falls back to local SQLite (`sqlite3`) for zero-config tests/dev.
"""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any

import psycopg
from psycopg.rows import dict_row


def _to_float_or_none(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _to_int_or_none(val: Any) -> int | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        return None


def _row_to_product(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": str(row.get("name") or ""),
        "subtitle": str(row.get("subtitle") or ""),
        "supplier": str(row.get("supplier") or ""),
        "price_inr": _to_float_or_none(row.get("price_inr")),
        "mrp_inr": _to_float_or_none(row.get("mrp_inr")),
        "discount_pct": _to_int_or_none(row.get("discount_pct")),
        "rating": _to_float_or_none(row.get("rating")),
        "reviews": _to_int_or_none(row.get("reviews")),
        "eta": str(row.get("eta") or ""),
        "url": str(row.get("url") or ""),
        "tag": str(row.get("tag") or ""),
    }


class StaticCatalogStore:
    """Stores and retrieves up to 20 curated static products from Supabase or SQLite."""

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
                CREATE TABLE IF NOT EXISTS public.explore_static_products (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    name text NOT NULL,
                    subtitle text NOT NULL DEFAULT '',
                    supplier text NOT NULL DEFAULT '',
                    price_inr numeric,
                    mrp_inr numeric,
                    discount_pct integer,
                    rating numeric(3, 2),
                    reviews integer,
                    eta text NOT NULL DEFAULT '',
                    url text NOT NULL UNIQUE,
                    tag text NOT NULL DEFAULT '',
                    sort_order integer NOT NULL DEFAULT 0,
                    created_at timestamptz NOT NULL DEFAULT now()
                )
                """
            )
            conn.commit()

    def _init_sqlite(self) -> None:
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS explore_static_products (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    subtitle TEXT NOT NULL DEFAULT '',
                    supplier TEXT NOT NULL DEFAULT '',
                    price_inr REAL,
                    mrp_inr REAL,
                    discount_pct INTEGER,
                    rating REAL,
                    reviews INTEGER,
                    eta TEXT NOT NULL DEFAULT '',
                    url TEXT NOT NULL UNIQUE,
                    tag TEXT NOT NULL DEFAULT '',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                )
                """
            )
            conn.commit()

    def list_products(self, *, limit: int = 20) -> list[dict[str, Any]]:
        """Return stored static products ordered by sort_order, capped at `limit`."""
        cols = (
            "name, subtitle, supplier, price_inr, mrp_inr, discount_pct, "
            "rating, reviews, eta, url, tag"
        )
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT {cols}
                    FROM public.explore_static_products
                    ORDER BY sort_order ASC, created_at ASC
                    LIMIT %s
                    """,
                    (limit,),
                )
                return [_row_to_product(dict(row)) for row in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                f"""
                SELECT {cols}
                FROM explore_static_products
                ORDER BY sort_order ASC, created_at ASC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [_row_to_product(dict(row)) for row in rows]

    def replace_all(self, products: list[dict[str, Any]], *, limit: int = 20) -> int:
        """Replace all stored static products (used by the one-time seed script)."""
        capped = products[:limit]
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute("DELETE FROM public.explore_static_products")
                for idx, item in enumerate(capped, start=1):
                    p = _row_to_product(item)
                    cur.execute(
                        """
                        INSERT INTO public.explore_static_products (
                            name, subtitle, supplier, price_inr, mrp_inr,
                            discount_pct, rating, reviews, eta, url, tag, sort_order
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (url) DO UPDATE SET
                            name = EXCLUDED.name,
                            subtitle = EXCLUDED.subtitle,
                            supplier = EXCLUDED.supplier,
                            price_inr = EXCLUDED.price_inr,
                            mrp_inr = EXCLUDED.mrp_inr,
                            discount_pct = EXCLUDED.discount_pct,
                            rating = EXCLUDED.rating,
                            reviews = EXCLUDED.reviews,
                            eta = EXCLUDED.eta,
                            tag = EXCLUDED.tag,
                            sort_order = EXCLUDED.sort_order
                        """,
                        (
                            p["name"],
                            p["subtitle"],
                            p["supplier"],
                            p["price_inr"],
                            p["mrp_inr"],
                            p["discount_pct"],
                            p["rating"],
                            p["reviews"],
                            p["eta"],
                            p["url"],
                            p["tag"],
                            idx,
                        ),
                    )
                conn.commit()
                return len(capped)

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute("DELETE FROM explore_static_products")
            for idx, item in enumerate(capped, start=1):
                p = _row_to_product(item)
                conn.execute(
                    """
                    INSERT INTO explore_static_products (
                        id, name, subtitle, supplier, price_inr, mrp_inr,
                        discount_pct, rating, reviews, eta, url, tag, sort_order
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(url) DO UPDATE SET
                        name = excluded.name,
                        subtitle = excluded.subtitle,
                        supplier = excluded.supplier,
                        price_inr = excluded.price_inr,
                        mrp_inr = excluded.mrp_inr,
                        discount_pct = excluded.discount_pct,
                        rating = excluded.rating,
                        reviews = excluded.reviews,
                        eta = excluded.eta,
                        tag = excluded.tag,
                        sort_order = excluded.sort_order
                    """,
                    (
                        str(uuid.uuid4()),
                        p["name"],
                        p["subtitle"],
                        p["supplier"],
                        p["price_inr"],
                        p["mrp_inr"],
                        p["discount_pct"],
                        p["rating"],
                        p["reviews"],
                        p["eta"],
                        p["url"],
                        p["tag"],
                        idx,
                    ),
                )
            conn.commit()
        return len(capped)
