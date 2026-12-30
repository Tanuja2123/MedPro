"""Conversation persistence for `chat_sessions` and `chat_messages`, scoped by `user_email`.

Uses Supabase PostgreSQL (`psycopg`) when `database_url` is configured,
and falls back to local SQLite (`sqlite3`) for zero-config local tests/dev.
"""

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


class ChatStore:
    """Unified persistence for user-scoped chat sessions and messages."""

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
            cur.execute("ALTER TABLE public.chat_sessions ADD COLUMN IF NOT EXISTS user_email text NOT NULL DEFAULT ''")
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_email ON public.chat_sessions (user_email, updated_at DESC)"
            )
            conn.commit()

    def _init_sqlite(self) -> None:
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chat_sessions (
                    id TEXT PRIMARY KEY,
                    user_email TEXT NOT NULL DEFAULT '',
                    title TEXT NOT NULL DEFAULT 'New chat',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            cols = [r[1] for r in conn.execute("PRAGMA table_info(chat_sessions)").fetchall()]
            if "user_email" not in cols:
                conn.execute("ALTER TABLE chat_sessions ADD COLUMN user_email TEXT NOT NULL DEFAULT ''")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chat_messages (
                    id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
                    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                    content TEXT NOT NULL,
                    cards TEXT NOT NULL DEFAULT '[]',
                    sources TEXT NOT NULL DEFAULT '[]',
                    followups TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def create_session(self, title: str = "New chat", *, user_email: str) -> dict[str, Any]:
        clean_title = (title or "New chat").strip()[:80]
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.chat_sessions (user_email, title)
                    VALUES (%s, %s)
                    RETURNING id::text, title, created_at::text, updated_at::text
                    """,
                    (user_email, clean_title),
                )
                row = cur.fetchone()
                conn.commit()
                return dict(row)

        sid = str(uuid.uuid4())
        now = _utc_now_iso()
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute(
                "INSERT INTO chat_sessions (id, user_email, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (sid, user_email, clean_title, now, now),
            )
            conn.commit()
        return {"id": sid, "title": clean_title, "created_at": now, "updated_at": now}

    def get_session(self, session_id: str, *, user_email: str) -> dict[str, Any] | None:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, title, created_at::text, updated_at::text
                    FROM public.chat_sessions
                    WHERE id = %s::uuid AND user_email = %s
                    """,
                    (session_id, user_email),
                )
                row = cur.fetchone()
                return dict(row) if row else None

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT id, title, created_at, updated_at FROM chat_sessions WHERE id = ? AND user_email = ?",
                (session_id, user_email),
            ).fetchone()
            return dict(row) if row else None

    def list_sessions(self, *, user_email: str, limit: int = 25) -> list[dict[str, Any]]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, title, created_at::text, updated_at::text
                    FROM public.chat_sessions
                    WHERE user_email = %s
                    ORDER BY updated_at DESC
                    LIMIT %s
                    """,
                    (user_email, limit),
                )
                return [dict(r) for r in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT id, title, created_at, updated_at FROM chat_sessions WHERE user_email = ? ORDER BY updated_at DESC LIMIT ?",
                (user_email, limit),
            ).fetchall()
            return [dict(r) for r in rows]

    def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        cards: list[dict[str, Any]] | None = None,
        sources: list[str] | None = None,
        followups: list[str] | None = None,
    ) -> dict[str, Any]:
        cards_val = cards or []
        sources_val = sources or []
        followups_val = followups or []

        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.chat_messages (session_id, role, content, cards, sources, followups)
                    VALUES (%s::uuid, %s, %s, %s::jsonb, %s::jsonb, %s::jsonb)
                    RETURNING id::text, session_id::text, role, content, cards, sources, followups, created_at::text
                    """,
                    (
                        session_id,
                        role,
                        content,
                        json.dumps(cards_val),
                        json.dumps(sources_val),
                        json.dumps(followups_val),
                    ),
                )
                row = dict(cur.fetchone())
                cur.execute("UPDATE public.chat_sessions SET updated_at = now() WHERE id = %s::uuid", (session_id,))
                conn.commit()
                return row

        mid = str(uuid.uuid4())
        now = _utc_now_iso()
        with sqlite3.connect(self.sqlite_path) as conn:
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(
                """
                INSERT INTO chat_messages (id, session_id, role, content, cards, sources, followups, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    mid,
                    session_id,
                    role,
                    content,
                    json.dumps(cards_val),
                    json.dumps(sources_val),
                    json.dumps(followups_val),
                    now,
                ),
            )
            conn.execute("UPDATE chat_sessions SET updated_at = ? WHERE id = ?", (now, session_id))
            conn.commit()
        return {
            "id": mid,
            "session_id": session_id,
            "role": role,
            "content": content,
            "cards": cards_val,
            "sources": sources_val,
            "followups": followups_val,
            "created_at": now,
        }

    def get_messages(self, session_id: str, limit: int = 50) -> list[dict[str, Any]]:
        if self.is_postgres:
            with self._pg_conn() as conn, conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text, session_id::text, role, content, cards, sources, followups, created_at::text
                    FROM public.chat_messages
                    WHERE session_id = %s::uuid
                    ORDER BY created_at ASC
                    LIMIT %s
                    """,
                    (session_id, limit),
                )
                return [dict(r) for r in cur.fetchall()]

        with sqlite3.connect(self.sqlite_path) as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT id, session_id, role, content, cards, sources, followups, created_at
                FROM chat_messages
                WHERE session_id = ?
                ORDER BY created_at ASC
                LIMIT ?
                """,
                (session_id, limit),
            ).fetchall()
            result = []
            for r in rows:
                d = dict(r)
                d["cards"] = json.loads(d["cards"])
                d["sources"] = json.loads(d["sources"])
                d["followups"] = json.loads(d["followups"])
                result.append(d)
            return result
