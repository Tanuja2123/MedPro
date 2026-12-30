"""FastAPI dependencies for user identity scoping."""

from __future__ import annotations

from fastapi import Header, HTTPException


def get_current_user_email(
    x_user_email: str | None = Header(default=None, alias="X-User-Email"),
) -> str:
    """Extract and normalize the signed-in MSAL user's email from `X-User-Email`."""
    email = (x_user_email or "").strip().lower()
    if not email or "@" not in email:
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid X-User-Email header for signed-in user.",
        )
    return email
