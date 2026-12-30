"""User-scoped Favourites API (`GET /api/favourites`, `POST /api/favourites`, `DELETE /api/favourites`)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from backend.config import Settings, get_settings
from backend.deps import get_current_user_email
from backend.schemas import FavouriteCreate, FavouriteOut
from backend.services.favourite_store import FavouriteStore

router = APIRouter(prefix="/api", tags=["favourites"])


def get_favourite_store(settings: Settings = Depends(get_settings)) -> FavouriteStore:
    return FavouriteStore(database_url=settings.database_url, sqlite_path=settings.chat_db_path)


@router.get("/favourites", response_model=list[FavouriteOut])
def list_favourites(
    user_email: str = Depends(get_current_user_email),
    store: FavouriteStore = Depends(get_favourite_store),
) -> list[FavouriteOut]:
    return [FavouriteOut(**row) for row in store.list_favourites(user_email=user_email)]


@router.post("/favourites", response_model=FavouriteOut)
def add_favourite(
    req: FavouriteCreate,
    user_email: str = Depends(get_current_user_email),
    store: FavouriteStore = Depends(get_favourite_store),
) -> FavouriteOut:
    saved = store.add_favourite(
        user_email=user_email,
        product_key=req.product_key,
        product=req.product.model_dump(),
    )
    return FavouriteOut(**saved)


@router.delete("/favourites")
def remove_favourite(
    product_key: str = Query(..., min_length=1),
    user_email: str = Depends(get_current_user_email),
    store: FavouriteStore = Depends(get_favourite_store),
) -> dict[str, bool]:
    if not store.remove_favourite(user_email=user_email, product_key=product_key):
        raise HTTPException(status_code=404, detail="Favourite not found")
    return {"deleted": True}
