"""Invoice PDF storage service (Supabase Storage with local disk fallback)."""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from urllib.parse import quote

import httpx

from backend.config import Settings

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _safe_object_key(user_email: str, filename: str) -> str:
    clean_user = _SAFE_NAME_RE.sub("_", user_email.strip().lower())
    clean_file = _SAFE_NAME_RE.sub("_", Path(filename or "invoice.pdf").name)
    return f"{clean_user}/{uuid.uuid4().hex}_{clean_file}"


class InvoiceStorage:
    """Uploads and retrieves invoice PDFs in Supabase Storage (or local folder fallback)."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _headers(self) -> dict[str, str]:
        key = self.settings.supabase_service_role_key
        if key.startswith("sb_secret_"):
            return {"apikey": key}
        return {
            "Authorization": f"Bearer {key}",
            "apikey": key,
        }

    async def _ensure_bucket(self, client: httpx.AsyncClient) -> None:
        bucket = self.settings.supabase_storage_bucket
        url = f"{self.settings.supabase_url}/storage/v1/bucket/{bucket}"
        resp = await client.get(url, headers=self._headers())
        if resp.status_code == 200:
            return
        await client.post(
            f"{self.settings.supabase_url}/storage/v1/bucket",
            headers={**self._headers(), "Content-Type": "application/json"},
            json={"id": bucket, "name": bucket, "public": False},
        )

    async def upload_pdf(self, *, user_email: str, filename: str, file_bytes: bytes) -> str:
        """Store PDF and return its storage key (`supabase://...` or `local://...`)."""
        obj_key = _safe_object_key(user_email, filename)

        if self.settings.uses_supabase_storage:
            bucket = self.settings.supabase_storage_bucket
            encoded_key = quote(obj_key, safe="/")
            upload_url = f"{self.settings.supabase_url}/storage/v1/object/{bucket}/{encoded_key}"
            async with httpx.AsyncClient(timeout=30.0) as client:
                await self._ensure_bucket(client)
                resp = await client.post(
                    upload_url,
                    headers={
                        **self._headers(),
                        "Content-Type": "application/pdf",
                        "x-upsert": "true",
                    },
                    content=file_bytes,
                )
                if resp.status_code in (200, 201):
                    return f"supabase://{bucket}/{obj_key}"
                raise RuntimeError(f"Supabase Storage upload failed ({resp.status_code}): {resp.text}")

        local_root = Path(self.settings.local_invoice_dir)
        dest = local_root / obj_key
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(file_bytes)
        return f"local://{obj_key}"

    async def download_pdf(self, storage_ref: str) -> bytes:
        """Retrieve PDF bytes from Supabase Storage or local disk."""
        if not storage_ref:
            raise FileNotFoundError("No PDF file is attached to this purchase.")

        if storage_ref.startswith("supabase://"):
            if not self.settings.uses_supabase_storage:
                raise RuntimeError("Supabase Storage credentials are not configured to read this PDF.")
            rest = storage_ref[len("supabase://") :]
            bucket, _, obj_key = rest.partition("/")
            encoded_key = quote(obj_key, safe="/")
            url = f"{self.settings.supabase_url}/storage/v1/object/{bucket}/{encoded_key}"
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.get(url, headers=self._headers())
                if resp.status_code != 200:
                    raise FileNotFoundError(f"Could not fetch PDF from Supabase Storage ({resp.status_code}).")
                return resp.content

        if storage_ref.startswith("local://"):
            obj_key = storage_ref[len("local://") :]
            path = Path(self.settings.local_invoice_dir) / obj_key
            if not path.exists():
                raise FileNotFoundError("Invoice PDF file not found on disk.")
            return path.read_bytes()

        raise FileNotFoundError("Unsupported invoice PDF reference.")
