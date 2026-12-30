"""Explore Catalog API (`GET /api/explore`, `POST /api/explore/search`)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from backend.agent.price_summary_agent import run_price_summary_agent
from backend.config import Settings, get_settings
from backend.deps import get_current_user_email
from backend.schemas import (
    ExploreCatalogResponse,
    ExploreSearchRequest,
    ExploreSearchResponse,
    PriceSummaryRequest,
    PriceSummaryResponse,
    ProductCard,
    StaticCatalogResponse,
)
from backend.services.explore_catalog import (
    fetch_and_normalize_query,
    get_explore_catalog,
)
from backend.services.explore_store import ExploreStore
from backend.services.medical_guard import NON_MEDICAL_ERROR_MESSAGE, is_medical_query
from backend.services.static_catalog_store import StaticCatalogStore

router = APIRouter(prefix="/api", tags=["explore"])


def get_explore_store(settings: Settings = Depends(get_settings)) -> ExploreStore:
    return ExploreStore(database_url=settings.database_url, sqlite_path=settings.chat_db_path)


def get_static_catalog_store(settings: Settings = Depends(get_settings)) -> StaticCatalogStore:
    return StaticCatalogStore(database_url=settings.database_url, sqlite_path=settings.chat_db_path)


@router.get("/explore", response_model=ExploreCatalogResponse)
async def list_explore_catalog(
    refresh: bool = Query(default=False),
    category: str | None = Query(default=None),
    _user_email: str = Depends(get_current_user_email),
    settings: Settings = Depends(get_settings),
    store: ExploreStore = Depends(get_explore_store),
) -> ExploreCatalogResponse:
    shelves = await get_explore_catalog(
        store=store,
        settings=settings,
        refresh=refresh,
        category=category,
    )
    return ExploreCatalogResponse(categories=shelves)


@router.post("/explore/search", response_model=ExploreSearchResponse)
async def search_explore_live(
    req: ExploreSearchRequest,
    _user_email: str = Depends(get_current_user_email),
    settings: Settings = Depends(get_settings),
) -> ExploreSearchResponse:
    query = req.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Search query cannot be empty.")
    if not await is_medical_query(query, settings):
        raise HTTPException(status_code=400, detail=NON_MEDICAL_ERROR_MESSAGE)
    items = await fetch_and_normalize_query(query, query, settings)
    return ExploreSearchResponse(query=query, items=items)


@router.get("/explore/static", response_model=StaticCatalogResponse)
def list_static_catalog(
    _user_email: str = Depends(get_current_user_email),
    store: StaticCatalogStore = Depends(get_static_catalog_store),
) -> StaticCatalogResponse:
    rows = store.list_products(limit=20)
    items = [ProductCard(**row) for row in rows]
    return StaticCatalogResponse(items=items, count=len(items))


@router.post("/explore/price-summary", response_model=PriceSummaryResponse)
async def generate_price_summary(
    req: PriceSummaryRequest,
    _user_email: str = Depends(get_current_user_email),
    settings: Settings = Depends(get_settings),
) -> PriceSummaryResponse:
    return await run_price_summary_agent(
        selected_product=req.selected_product,
        similar_options=req.similar_options,
        settings=settings,
    )
