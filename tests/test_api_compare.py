"""API integration tests for /api/compare, /api/comparisons, and /api/favourites (user-scoped)."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.routers.comparisons import get_comparison_store
from backend.routers.favourites import get_favourite_store
from backend.services.comparison_store import ComparisonStore
from backend.services.favourite_store import FavouriteStore

ALICE = {"X-User-Email": "alice@hospital.org"}
BOB = {"X-User-Email": "bob@hospital.org"}


def _build_client(tmp_path):
    app = create_app()
    cmp_store = ComparisonStore(sqlite_path=str(tmp_path / "api_cmp.db"))
    fav_store = FavouriteStore(sqlite_path=str(tmp_path / "api_cmp.db"))
    app.dependency_overrides[get_comparison_store] = lambda: cmp_store
    app.dependency_overrides[get_favourite_store] = lambda: fav_store
    return TestClient(app)


def test_compare_requires_at_least_two_items(tmp_path):
    client = _build_client(tmp_path)
    resp = client.post("/api/compare", headers=ALICE, json={"items": [{"name": "Single Item", "price_inr": 1000}]})
    assert resp.status_code == 422


def test_compare_isolated_per_user(tmp_path):
    client = _build_client(tmp_path)
    mocked_ai = {
        "title": "Slit Lamp Comparison",
        "matrix": [{"attribute": "Price (INR)", "values": ["₹53,760", "₹1,11,831"]}],
        "winner_name": "Matronix SL-20 C3",
        "recommendation": "Matronix SL-20 C3 saves ₹58,071 per unit.",
        "potential_savings": "Save up to ₹58,071 / unit",
    }

    with patch("backend.routers.comparisons.run_comparison_agent", new=AsyncMock(return_value=mocked_ai)):
        resp = client.post(
            "/api/compare",
            headers=ALICE,
            json={
                "items": [
                    {"name": "Matronix SL-20 C3", "supplier": "Matronix India", "price_inr": 53760},
                    {"name": "Labomed SLX 40", "supplier": "Medikabazaar", "price_inr": 111831},
                ]
            },
        )

    assert resp.status_code == 200
    cid = resp.json()["id"]

    assert len(client.get("/api/comparisons", headers=ALICE).json()) == 1
    assert client.get("/api/comparisons", headers=BOB).json() == []
    assert client.delete(f"/api/comparisons/{cid}", headers=BOB).status_code == 404
    assert client.delete(f"/api/comparisons/{cid}", headers=ALICE).status_code == 200


def test_favourites_isolated_per_user(tmp_path):
    client = _build_client(tmp_path)
    key = "Matronix SL-20 C3::Matronix India"
    r = client.post(
        "/api/favourites",
        headers=ALICE,
        json={"product_key": key, "product": {"name": "Matronix SL-20 C3", "supplier": "Matronix India", "price_inr": 53760}},
    )
    assert r.status_code == 200
    assert len(client.get("/api/favourites", headers=ALICE).json()) == 1
    assert client.get("/api/favourites", headers=BOB).json() == []

    assert client.delete(f"/api/favourites?product_key={key}", headers=BOB).status_code == 404
    assert client.delete(f"/api/favourites?product_key={key}", headers=ALICE).status_code == 200
    assert client.get("/api/favourites", headers=ALICE).json() == []
