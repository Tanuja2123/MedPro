"""Persistence for user-scoped purchased products & GST invoice metadata (`public.purchases`)."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

import psycopg
from psycopg.rows import dict_row


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


_EXTRA_PG_COLUMNS = (
    ("sold_by", "text NOT NULL DEFAULT ''"),
    ("supplier_gstin", "text NOT NULL DEFAULT ''"),
    ("supplier_pan", "text NOT NULL DEFAULT ''"),
    ("tax_rate_pct", "double precision NOT NULL DEFAULT 0"),
    ("tax_type", "text NOT NULL DEFAULT ''"),
    ("tax_amount_inr", "double precision NOT NULL DEFAULT 0"),
    ("order_number", "text NOT NULL DEFAULT ''"),
    ("payment_mode", "text NOT NULL DEFAULT ''"),
    ("payment_txn_id", "text NOT NULL DEFAULT ''"),
    ("place_of_supply", "text NOT NULL DEFAULT ''"),
    ("file_path", "text NOT NULL DEFAULT ''"),
    ("file_name", "text NOT NULL DEFAULT ''"),
)

_EXTRA_SQLITE_COLUMNS = (
    ("sold_by", "TEXT NOT NULL DEFAULT ''"),
    ("supplier_gstin", "TEXT NOT NULL DEFAULT ''"),
    ("supplier_pan", "TEXT NOT NULL DEFAULT ''"),
    ("tax_rate_pct", "REAL NOT NULL DEFAULT 0"),
    ("tax_type", "TEXT NOT NULL DEFAULT ''"),
    ("tax_amount_inr", "REAL NOT NULL DEFAULT 0"),
    ("order_number", "TEXT NOT NULL DEFAULT ''"),
    ("payment_mode", "TEXT NOT NULL DEFAULT ''"),
    ("payment_txn_id", "TEXT NOT NULL DEFAULT ''"),
    ("place_of_supply", "TEXT NOT NULL DEFAULT ''"),
    ("file_path", "TEXT NOT NULL DEFAULT ''"),
    ("file_name", "TEXT NOT NULL DEFAULT ''"),
)


def _format_row(row: dict[str, Any]) -> dict[str, Any]:
    row["has_pdf"] = bool(row.get("file_path"))
    return row


_INITIALIZED_STORES: set[tuple[str, str]] = set()


class PurchaseStore:
    """CRUD store for user-scoped hospital purchases and uploaded invoice line items."""

    def __init__(self, *, database_url: str = "", sqlite_path: str = "medprocure_chat.db") -> None:
        self.database_url = database_url.strip()
        self.sqlite_path = sqlite_path
        self.is_postgres = self.database_url.startswith(("postgres://", "postgresql://"))
        cache_key = (self.database_url if self.is_postgres else "", self.sqlite_path)
        if cache_key not in _INITIALIZED_STORES:
            if self.is_postgres:
                self._init_postgres()
            else:
                self._init_sqlite()
            _INITIALIZED_STORES.add(cache_key)

    def _pg_conn(self) -> psycopg.Connection[dict[str, Any]]:
        return psycopg.connect(self.database_url, row_factory=dict_row)

    def _init_postgres(self) -> None:
        with self._pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS public.purchases (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_email text NOT NULL,
                    product_name text NOT NULL,
                    supplier text NOT NULL DEFAULT '',
                    quantity double precision NOT NULL DEFAULT 1,
                    unit_price_inr double precision NOT NULL DEFAULT 0,
                    total_inr double precision NOT NULL DEFAULT 0,
                    invoice_number text NOT NULL DEFAULT '',
                    purchase_date text NOT NULL DEFAULT '',
                    product_url text NOT NULL DEFAULT '',
                    source_type text NOT NULL DEFAULT 'invoice',
                    created_at timestamptz NOT NULL DEFAULT now()
                )
                """
            )
            cur.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'purchases'
                """
            )
            existing_cols = {r["column_name"] for r in cur.fetchall()}
            for col_name, col_def in _EXTRA_PG_COLUMNS:
                if col_name not in existing_cols:
                    cur.execute(f"ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS {col_name} {col_def}")
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_purchases_user_email ON public.purchases (user_email, created_at DESC)"
            )
            conn.commit()

    def _init_sqlite(self) -> None:
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS purchases (
                    id TEXT PRIMARY KEY,
                    user_email TEXT NOT NULL,
                    product_name TEXT NOT NULL,
                    supplier TEXT NOT NULL DEFAULT '',
                    quantity REAL NOT NULL DEFAULT 1,
                    unit_price_inr REAL NOT NULL DEFAULT 0,
                    total_inr REAL NOT NULL DEFAULT 0,
                    invoice_number TEXT NOT NULL DEFAULT '',
                    purchase_date TEXT NOT NULL DEFAULT '',
                    product_url TEXT NOT NULL DEFAULT '',
                    source_type TEXT NOT NULL DEFAULT 'invoice',
                    created_at TEXT NOT NULL
                )
                """
            )
            existing = {r[1] for r in conn.execute("PRAGMA table_info(purchases)").fetchall()}
            for col_name, col_def in _EXTRA_SQLITE_COLUMNS:
                if col_name not in existing:
                    conn.execute(f"ALTER TABLE purchases ADD COLUMN {col_name} {col_def}")
            conn.commit()

    def add_purchase(
        self,
        *,
        user_email: str,
        product_name: str,
        supplier: str = "",
        sold_by: str = "",
        supplier_gstin: str = "",
        supplier_pan: str = "",
        quantity: float = 1.0,
        unit_price_inr: float = 0.0,
        tax_rate_pct: float = 0.0,
        tax_type: str = "",
        tax_amount_inr: float = 0.0,
        total_inr: float = 0.0,
        invoice_number: str = "",
        order_number: str = "",
        purchase_date: str = "",
        payment_mode: str = "",
        payment_txn_id: str = "",
        place_of_supply: str = "",
        file_path: str = "",
        file_name: str = "",
        product_url: str = "",
        source_type: str = "invoice",
    ) -> dict[str, Any]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.purchases (
                        user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                        quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                        total_inr, invoice_number, order_number, purchase_date, payment_mode,
                        payment_txn_id, place_of_supply, file_path, file_name, product_url, source_type
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id::text, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                              quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                              total_inr, invoice_number, order_number, purchase_date, payment_mode,
                              payment_txn_id, place_of_supply, file_path, file_name, product_url,
                              source_type, created_at::text
                    """,
                    (
                        user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                        quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                        total_inr, invoice_number, order_number, purchase_date, payment_mode,
                        payment_txn_id, place_of_supply, file_path, file_name, product_url, source_type,
                    ),
                )
                row = dict(cur.fetchone())
                conn.commit()
                return _format_row(row)

        pid = str(uuid.uuid4())
        now = _utc_now_iso()
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                """
                INSERT INTO purchases (
                    id, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                    quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                    total_inr, invoice_number, order_number, purchase_date, payment_mode,
                    payment_txn_id, place_of_supply, file_path, file_name, product_url,
                    source_type, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pid, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                    quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                    total_inr, invoice_number, order_number, purchase_date, payment_mode,
                    payment_txn_id, place_of_supply, file_path, file_name, product_url,
                    source_type, now,
                ),
            )
            conn.commit()
        return _format_row(
            {
                "id": pid,
                "user_email": user_email,
                "product_name": product_name,
                "supplier": supplier,
                "sold_by": sold_by,
                "supplier_gstin": supplier_gstin,
                "supplier_pan": supplier_pan,
                "quantity": quantity,
                "unit_price_inr": unit_price_inr,
                "tax_rate_pct": tax_rate_pct,
                "tax_type": tax_type,
                "tax_amount_inr": tax_amount_inr,
                "total_inr": total_inr,
                "invoice_number": invoice_number,
                "order_number": order_number,
                "purchase_date": purchase_date,
                "payment_mode": payment_mode,
                "payment_txn_id": payment_txn_id,
                "place_of_supply": place_of_supply,
                "file_path": file_path,
                "file_name": file_name,
                "product_url": product_url,
                "source_type": source_type,
                "created_at": now,
            }
        )

    def get_purchase(self, purchase_id: str, *, user_email: str) -> dict[str, Any] | None:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                           quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                           total_inr, invoice_number, order_number, purchase_date, payment_mode,
                           payment_txn_id, place_of_supply, file_path, file_name, product_url,
                           source_type, created_at::text
                    FROM public.purchases
                    WHERE id = %s::uuid AND user_email = %s
                    """,
                    (purchase_id, user_email),
                )
                row = cur.fetchone()
                return _format_row(dict(row)) if row else None

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                """
                SELECT id, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                       quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                       total_inr, invoice_number, order_number, purchase_date, payment_mode,
                       payment_txn_id, place_of_supply, file_path, file_name, product_url,
                       source_type, created_at
                FROM purchases
                WHERE id = ? AND user_email = ?
                """,
                (purchase_id, user_email),
            ).fetchone()
            return _format_row(dict(row)) if row else None

    def list_purchases(self, *, user_email: str, limit: int = 100) -> list[dict[str, Any]]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                           quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                           total_inr, invoice_number, order_number, purchase_date, payment_mode,
                           payment_txn_id, place_of_supply, file_path, file_name, product_url,
                           source_type, created_at::text
                    FROM public.purchases
                    WHERE user_email = %s AND source_type != 'draft_order'
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (user_email, limit),
                )
                return [_format_row(dict(r)) for r in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT id, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                       quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                       total_inr, invoice_number, order_number, purchase_date, payment_mode,
                       payment_txn_id, place_of_supply, file_path, file_name, product_url,
                       source_type, created_at
                FROM purchases
                WHERE user_email = ? AND source_type != 'draft_order'
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (user_email, limit),
            ).fetchall()
            return [_format_row(dict(r)) for r in rows]

    def list_draft_orders(self, *, user_email: str, limit: int = 200) -> list[dict[str, Any]]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                           quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                           total_inr, invoice_number, order_number, purchase_date, payment_mode,
                           payment_txn_id, place_of_supply, file_path, file_name, product_url,
                           source_type, created_at::text
                    FROM public.purchases
                    WHERE user_email = %s AND source_type = 'draft_order'
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (user_email, limit),
                )
                return [_format_row(dict(r)) for r in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT id, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                       quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                       total_inr, invoice_number, order_number, purchase_date, payment_mode,
                       payment_txn_id, place_of_supply, file_path, file_name, product_url,
                       source_type, created_at
                FROM purchases
                WHERE user_email = ? AND source_type = 'draft_order'
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (user_email, limit),
            ).fetchall()
            return [_format_row(dict(r)) for r in rows]

    def upsert_draft_order(
        self,
        *,
        user_email: str,
        product_name: str,
        supplier: str = "",
        unit_price_inr: float = 0.0,
        total_inr: float = 0.0,
        purchase_date: str = "",
        product_url: str = "",
    ) -> dict[str, Any]:
        clean_url = (product_url or "").strip()
        clean_name = (product_name or "").strip()
        clean_supplier = (supplier or "").strip()
        effective_date = (purchase_date or "").strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        effective_total = total_inr if total_inr > 0 else unit_price_inr

        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                if clean_url:
                    cur.execute(
                        """
                        UPDATE public.purchases
                        SET product_name = %s,
                            supplier = %s,
                            unit_price_inr = %s,
                            total_inr = %s,
                            purchase_date = %s,
                            created_at = now()
                        WHERE user_email = %s AND source_type = 'draft_order' AND product_url = %s
                        RETURNING id::text, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                                  quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                                  total_inr, invoice_number, order_number, purchase_date, payment_mode,
                                  payment_txn_id, place_of_supply, file_path, file_name, product_url,
                                  source_type, created_at::text
                        """,
                        (clean_name, clean_supplier, unit_price_inr, effective_total, effective_date, user_email, clean_url),
                    )
                else:
                    cur.execute(
                        """
                        UPDATE public.purchases
                        SET unit_price_inr = %s,
                            total_inr = %s,
                            purchase_date = %s,
                            created_at = now()
                        WHERE user_email = %s AND source_type = 'draft_order'
                          AND product_name = %s AND supplier = %s
                        RETURNING id::text, user_email, product_name, supplier, sold_by, supplier_gstin, supplier_pan,
                                  quantity, unit_price_inr, tax_rate_pct, tax_type, tax_amount_inr,
                                  total_inr, invoice_number, order_number, purchase_date, payment_mode,
                                  payment_txn_id, place_of_supply, file_path, file_name, product_url,
                                  source_type, created_at::text
                        """,
                        (unit_price_inr, effective_total, effective_date, user_email, clean_name, clean_supplier),
                    )
                updated = cur.fetchone()
                if updated:
                    conn.commit()
                    return _format_row(dict(updated))

        else:
            now = _utc_now_iso()
            with sqlite3.connect(self.sqlite_path) as conn:
                conn.row_factory = sqlite3.Row
                if clean_url:
                    existing = conn.execute(
                        """
                        SELECT id FROM purchases
                        WHERE user_email = ? AND source_type = 'draft_order' AND product_url = ?
                        LIMIT 1
                        """,
                        (user_email, clean_url),
                    ).fetchone()
                else:
                    existing = conn.execute(
                        """
                        SELECT id FROM purchases
                        WHERE user_email = ? AND source_type = 'draft_order'
                          AND product_name = ? AND supplier = ?
                        LIMIT 1
                        """,
                        (user_email, clean_name, clean_supplier),
                    ).fetchone()
                if existing:
                    conn.execute(
                        """
                        UPDATE purchases
                        SET product_name = ?,
                            supplier = ?,
                            unit_price_inr = ?,
                            total_inr = ?,
                            purchase_date = ?,
                            created_at = ?
                        WHERE id = ? AND user_email = ?
                        """,
                        (clean_name, clean_supplier, unit_price_inr, effective_total, effective_date, now, existing["id"], user_email),
                    )
                    conn.commit()
                    row = self.get_purchase(existing["id"], user_email=user_email)
                    if row:
                        return row

        return self.add_purchase(
            user_email=user_email,
            product_name=clean_name,
            supplier=clean_supplier,
            sold_by=clean_supplier,
            quantity=1.0,
            unit_price_inr=unit_price_inr,
            total_inr=effective_total,
            purchase_date=effective_date,
            product_url=clean_url,
            source_type="draft_order",
        )

    def delete_purchase(self, purchase_id: str, *, user_email: str) -> bool:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM public.purchases WHERE id = %s::uuid AND user_email = %s",
                    (purchase_id, user_email),
                )
                deleted = cur.rowcount > 0
                conn.commit()
                return deleted

        with sqlite3.connect(self.sqlite_path) as conn:
            cur = conn.execute(
                "DELETE FROM purchases WHERE id = ? AND user_email = ?",
                (purchase_id, user_email),
            )
            conn.commit()
            return cur.rowcount > 0
