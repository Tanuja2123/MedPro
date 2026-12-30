"""Comparison API endpoints (`POST /api/compare`, `GET /api/comparisons`, `DELETE /api/comparisons/{id}`)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.agent.compare_agent import run_comparison_agent
from backend.config import Settings, get_settings
from backend.deps import get_current_user_email
from backend.schemas import CompareRequest, ComparisonResult
from backend.services.comparison_store import ComparisonStore

router = APIRouter(prefix="/api", tags=["comparisons"])


def get_comparison_store(settings: Settings = Depends(get_settings)) -> ComparisonStore:
    return ComparisonStore(database_url=settings.database_url, sqlite_path=settings.chat_db_path)


@router.get("/comparisons", response_model=list[ComparisonResult])
def list_comparisons(
    user_email: str = Depends(get_current_user_email),
    store: ComparisonStore = Depends(get_comparison_store),
) -> list[ComparisonResult]:
    return [ComparisonResult(**row) for row in store.list_comparisons(user_email=user_email)]


@router.post("/compare", response_model=ComparisonResult)
async def compare_products(
    req: CompareRequest,
    user_email: str = Depends(get_current_user_email),
    settings: Settings = Depends(get_settings),
    store: ComparisonStore = Depends(get_comparison_store),
) -> ComparisonResult:
    try:
        ai_result = await run_comparison_agent(items=req.items, title=req.title, settings=settings)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    saved = store.save_comparison(
        user_email=user_email,
        title=ai_result["title"],
        items=[item.model_dump() for item in req.items],
        matrix=ai_result["matrix"],
        winner_name=ai_result["winner_name"],
        recommendation=ai_result["recommendation"],
        potential_savings=ai_result["potential_savings"],
    )
    return ComparisonResult(**saved)


@router.delete("/comparisons/{comparison_id}")
def delete_comparison(
    comparison_id: str,
    user_email: str = Depends(get_current_user_email),
    store: ComparisonStore = Depends(get_comparison_store),
) -> dict[str, bool]:
    if not store.delete_comparison(comparison_id, user_email=user_email):
        raise HTTPException(status_code=404, detail="Comparison not found")
    return {"deleted": True}
