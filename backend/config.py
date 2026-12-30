"""Application settings loaded from environment variables and `.env`."""

from __future__ import annotations

import os
from dataclasses import dataclass
from urllib.parse import quote_plus

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    maq_llm_base_url: str
    maq_llm_api_key: str
    maq_llm_model: str
    database_url: str
    chat_db_path: str
    cors_origins: list[str]
    supabase_url: str
    supabase_service_role_key: str
    supabase_storage_bucket: str
    local_invoice_dir: str
    azure_openai_endpoint: str = ""
    azure_openai_api_key: str = ""
    azure_openai_model: str = ""
    azure_openai_embedding_model: str = ""
    azure_ai_project_endpoint: str = ""

    @property
    def llm_base_url(self) -> str:
        return self.azure_openai_endpoint or self.maq_llm_base_url

    @property
    def llm_api_key(self) -> str:
        return self.azure_openai_api_key or self.maq_llm_api_key

    @property
    def llm_model(self) -> str:
        return self.azure_openai_model or self.maq_llm_model

    @property
    def uses_postgres(self) -> bool:
        return self.database_url.startswith(("postgres://", "postgresql://"))

    @property
    def uses_supabase_storage(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key)


def _build_database_url() -> str:
    explicit = os.getenv("DATABASE_URL", "").strip()
    if explicit:
        return explicit

    host = os.getenv("SUPABASE_HOST", "").strip()
    password = os.getenv("SUPABASE_PASSWORD", "").strip()
    if host and password:
        port = os.getenv("SUPABASE_PORT", "5432").strip() or "5432"
        db = os.getenv("SUPABASE_DB", "postgres").strip() or "postgres"
        user = os.getenv("SUPABASE_USER", "postgres").strip() or "postgres"
        return f"postgresql://{quote_plus(user)}:{quote_plus(password)}@{host}:{port}/{db}?sslmode=require"
    return ""


def _derive_supabase_url() -> str:
    explicit = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    if explicit:
        return explicit
    host = os.getenv("SUPABASE_HOST", "").strip()
    if host.startswith("db.") and host.endswith(".supabase.co"):
        ref = host[len("db.") : -len(".supabase.co")]
        return f"https://{ref}.supabase.co"
    return ""


def get_settings() -> Settings:
    raw_origins = os.getenv("CORS_ORIGINS", "*")
    origins = [o.strip() for o in raw_origins.split(",") if o.strip()] or ["*"]
    return Settings(
        maq_llm_base_url=os.getenv("MAQ_LLM_BASE_URL", "https://llm.maqsoftware.net/v1").strip(),
        maq_llm_api_key=os.getenv("MAQ_LLM_API_KEY", "").strip(),
        maq_llm_model=os.getenv("MAQ_LLM_MODEL", "qwen-3.8-27b").strip(),
        database_url=_build_database_url(),
        chat_db_path=os.getenv("CHAT_DB_PATH", "medprocure_chat.db").strip(),
        cors_origins=origins,
        supabase_url=_derive_supabase_url(),
        supabase_service_role_key=os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip(),
        supabase_storage_bucket=os.getenv("SUPABASE_STORAGE_BUCKET", "invoices").strip() or "invoices",
        local_invoice_dir=os.getenv("LOCAL_INVOICE_DIR", "uploaded_invoices").strip() or "uploaded_invoices",
        azure_openai_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT", "").strip().rstrip("/"),
        azure_openai_api_key=os.getenv("AZURE_OPENAI_API_KEY", "").strip(),
        azure_openai_model=os.getenv("AZURE_OPENAI_MODEL", "").strip(),
        azure_openai_embedding_model=os.getenv("AZURE_OPENAI_EMBEDDING_MODEL", "").strip(),
        azure_ai_project_endpoint=os.getenv("AZURE_AI_PROJECT_ENDPOINT", "").strip(),
    )
