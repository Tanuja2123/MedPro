"""API and caching tests for /api/explore and /api/explore/search."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.routers.explore import get_explore_store, get_static_catalog_store
from backend.services.explore_catalog import _compute_discount_pct, _fallback_normalize
from backend.services.explore_store import ExploreStore
from backend.services.static_catalog_store import StaticCatalogStore
from scripts.seed_static_products import _select_verified_from_dicts, _validate_product

ALICE = {"X-User-Email": "alice@hospital.org"}


def _build_client(tmp_path):
    app = create_app()
    store = ExploreStore(sqlite_path=str(tmp_path / "explore.db"))
    static_store = StaticCatalogStore(sqlite_path=str(tmp_path / "explore.db"))
    app.dependency_overrides[get_explore_store] = lambda: store
    app.dependency_overrides[get_static_catalog_store] = lambda: static_store
    return TestClient(app), store, static_store


def test_explore_auto_populates_and_serves_cached_catalog(tmp_path):
    client, _store, _static_store = _build_client(tmp_path)

    async def fake_fetch(query: str, label: str, settings):
        return [
            {
                "name": f"{label} Sample Instrument",
                "subtitle": "Hospital grade",
                "supplier": "Medikabazaar",
                "tag": label,
                "price_inr": 12500.0,
                "mrp_inr": 15000.0,
                "url": f"https://www.medikabazaar.com/{label.lower().replace(' ', '-')}",
                "specs": [label],
            }
        ]

    fetch_mock = AsyncMock(side_effect=fake_fetch)
    with patch("backend.services.explore_catalog.fetch_and_normalize_query", new=fetch_mock):
        # Single category fetch should only fetch that 1 category
        resp_single = client.get("/api/explore?category=Diagnostic%20Instruments", headers=ALICE)
        assert resp_single.status_code == 200
        single_cats = resp_single.json()["categories"]
        assert len(single_cats) == 1
        assert single_cats[0]["category"] == "Diagnostic Instruments"
        assert fetch_mock.await_count == 1

        # Full catalog call fetches only the remaining 3 uncached categories
        resp1 = client.get("/api/explore", headers=ALICE)
        assert resp1.status_code == 200
        cats1 = resp1.json()["categories"]
        assert len(cats1) == 4
        assert cats1[0]["category"] == "Diagnostic Instruments"
        assert cats1[0]["products"][0]["name"] == "Diagnostic Instruments Sample Instrument"
        assert fetch_mock.await_count == 4

        # Subsequent call hits SQLite cache with zero extra Agent Reach calls
        resp2 = client.get("/api/explore", headers=ALICE)
        assert resp2.status_code == 200
        assert fetch_mock.await_count == 4

        # Explicit refresh=true triggers fresh fetch for all 4 categories
        resp3 = client.get("/api/explore?refresh=true", headers=ALICE)
        assert resp3.status_code == 200
        assert fetch_mock.await_count == 8


def test_explore_live_search_returns_items(tmp_path):
    client, _store, _static_store = _build_client(tmp_path)
    sample = [
        {
            "name": "BPL Cardiart 6108T ECG",
            "subtitle": "3-Channel ECG Machine",
            "supplier": "Medikabazaar",
            "tag": "Cardiac",
            "price_inr": 24999.0,
            "mrp_inr": 30000.0,
            "url": "https://www.medikabazaar.com/bpl-ecg",
            "specs": ["3-Channel", "Portable"],
        }
    ]
    with patch(
        "backend.routers.explore.fetch_and_normalize_query",
        new=AsyncMock(return_value=sample),
    ):
        resp = client.post(
            "/api/explore/search",
            headers=ALICE,
            json={"query": "3 channel ECG machine"},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["query"] == "3 channel ECG machine"
    assert len(body["items"]) == 1
    assert body["items"][0]["name"] == "BPL Cardiart 6108T ECG"


def test_explore_normalizer_computes_discount_and_rating():
    assert _compute_discount_pct(1100.0, 1450.0, None) == 24
    assert _compute_discount_pct(1499.0, 2345.0, None) == 36
    assert _compute_discount_pct(899.0, None, 15) == 15

    items = _fallback_normalize(
        [
            {
                "title": "Control D BP Monitor",
                "url": "https://www.flipkart.com/control-d-bp",
                "snippet": "₹899 4.3 stars 25% off free delivery",
            }
        ],
        "Diagnostic Instruments",
    )
    assert len(items) == 1
    assert items[0]["price_inr"] == 899.0
    assert items[0]["rating"] == 4.3
    assert items[0]["discount_pct"] == 25


def test_explore_static_catalog_returns_stored_products_without_scraping(tmp_path):
    client, _store, static_store = _build_client(tmp_path)
    sample_products = [
        {
            "name": f"Medical Instrument {i}",
            "subtitle": "Hospital grade specs",
            "supplier": "ECP (Flipkart)" if i % 2 == 0 else "Medikabazaar",
            "price_inr": 4000 + i * 100,
            "mrp_inr": 8000 + i * 100,
            "discount_pct": 50,
            "rating": 4.2,
            "reviews": 25 + i,
            "eta": "Free delivery",
            "url": f"https://example.com/product-{i}",
            "tag": "Best Value" if i == 1 else "",
        }
        for i in range(1, 25)  # 24 supplied -> capped at 20
    ]
    saved = static_store.replace_all(sample_products)
    assert saved == 20

    search_mock = AsyncMock()
    with patch("backend.agent.tools.search_healthcare_products", new=search_mock):
        resp = client.get("/api/explore/static", headers=ALICE)

    assert resp.status_code == 200
    body = resp.json()
    assert body["count"] == 20
    assert len(body["items"]) == 20
    assert body["items"][0]["name"] == "Medical Instrument 1"
    assert body["items"][0]["rating"] == 4.2
    assert body["items"][0]["discount_pct"] == 50
    assert search_mock.await_count == 0


def test_seed_validate_product_filters_invalid_and_keeps_valid():
    assert _validate_product({"skip": True}, "https://example.com/p") is None
    assert _validate_product({"name": "Slit Lamp", "price_inr": None}, "https://example.com/p") is None
    assert _validate_product({"name": "Slit Lamp", "price_inr": 0}, "https://example.com/p") is None
    assert _validate_product({"name": "Slit Lamp", "price_inr": 4500}, "ftp://bad-url") is None

    valid = _validate_product(
        {
            "name": "ECP Trial Lens Set",
            "subtitle": "225 lenses",
            "supplier": "ECP (Flipkart)",
            "price_inr": 4922,
            "mrp_inr": 9999,
            "discount_pct": 50,
            "rating": 4.1,
            "reviews": 89,
            "eta": "Free delivery",
            "tag": "Best Convenience",
        },
        expected_url="https://www.flipkart.com/ecp-trial-lens-set",
    )
    assert valid is not None
    assert valid.url == "https://www.flipkart.com/ecp-trial-lens-set"
    assert valid.price_inr == 4922.0


def test_seed_select_verified_from_dicts_dedupes_and_prefers_rich_items():
    items = [
        {
            "name": "Pulse Oximeter Basic",
            "subtitle": "Finger clip",
            "supplier": "IndiaMART",
            "price_inr": 800,
            "url": "https://www.indiamart.com/proddetail/oximeter-1.html",
        },
        {
            "name": "Pulse Oximeter Rich",
            "subtitle": "OLED display",
            "supplier": "Amazon.in",
            "price_inr": 1200,
            "mrp_inr": 1999,
            "discount_pct": 40,
            "rating": 4.4,
            "reviews": 150,
            "eta": "Free delivery",
            "url": "https://www.amazon.in/dp/B00OXIMETER",
            "tag": "Top Rated",
        },
        {
            "name": "Duplicate URL Item",
            "supplier": "Amazon.in",
            "price_inr": 1300,
            "url": "https://www.amazon.in/dp/B00OXIMETER",
        },
    ]
    selected = _select_verified_from_dicts(items, limit=2)
    assert len(selected) == 2
    assert selected[0]["name"] == "Pulse Oximeter Rich"
    assert selected[1]["name"] == "Pulse Oximeter Basic"
