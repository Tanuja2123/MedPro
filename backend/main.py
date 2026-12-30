"""FastAPI application entry point for MedProcure Copilot."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_settings
from backend.routers.chat import router as chat_router
from backend.routers.comparisons import router as comparisons_router
from backend.routers.explore import router as explore_router
from backend.routers.favourites import router as favourites_router
from backend.routers.purchases import router as purchases_router


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="MedProcure Copilot API",
        version="0.2.0",
        description="Healthcare Procurement Intelligence backend powered by Microsoft Agent Framework & Azure Web Search.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["system"])
    def health() -> dict[str, str]:
        return {
            "status": "ok",
            "storage": "supabase_postgres" if settings.uses_postgres else "sqlite_local",
            "model": settings.llm_model,
            "fallback_model": settings.maq_llm_model,
        }

    app.include_router(chat_router)
    app.include_router(comparisons_router)
    app.include_router(explore_router)
    app.include_router(favourites_router)
    app.include_router(purchases_router)
    return app


app = create_app()
