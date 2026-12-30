"""Unit tests for Azure Web Search tool wrappers in backend/agent/tools.py."""

import asyncio
import json
from unittest.mock import AsyncMock, patch

from backend.agent.tools import read_product_page, search_healthcare_products


def test_search_healthcare_products_uses_azure_web_search():
    mock_res = {
        "backend": "azure-web-search",
        "count": 2,
        "items": [
            {
                "name": "Omron HEM-7120 BP Monitor",
                "supplier": "Amazon.in",
                "price_inr": 1799.0,
                "mrp_inr": 2345.0,
                "discount_pct": 23,
                "rating": 4.4,
                "reviews": 1200,
                "url": "https://www.amazon.in/dp/1",
            },
            {
                "name": "Dr. Morepen BP14",
                "supplier": "Medikabazaar",
                "price_inr": 831.0,
                "url": "https://www.medikabazaar.com/bp14",
            },
        ],
    }
    with patch(
        "backend.agent.tools.search_products_with_azure_web_search",
        new=AsyncMock(return_value=mock_res),
    ) as mock_fn:
        raw = asyncio.run(search_healthcare_products.func(query="BP machine price India"))

    data = json.loads(raw)
    mock_fn.assert_awaited_once()
    assert data["backend"] == "azure-web-search"
    assert data["count"] == 2
    assert data["items"][0]["rating"] == 4.4
    assert data["items"][0]["discount_pct"] == 23


def test_read_product_page_uses_azure_web_search():
    mock_page = {
        "url": "https://www.amazon.in/dp/1",
        "backend": "azure-web-search",
        "text": "Omron HEM-7120 ₹1,799 MRP ₹2,345 4.4/5",
    }
    with patch(
        "backend.agent.tools.read_url_with_azure_web_search",
        new=AsyncMock(return_value=mock_page),
    ) as mock_fn:
        raw = asyncio.run(read_product_page.func(url="https://www.amazon.in/dp/1"))

    data = json.loads(raw)
    mock_fn.assert_awaited_once()
    assert data["backend"] == "azure-web-search"
    assert "Omron HEM-7120" in data["text"]
