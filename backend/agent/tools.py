"""Microsoft Agent Framework `@tool` functions backed by Azure OpenAI Web Search (`web_search_preview`)."""

from __future__ import annotations

import json
from typing import Annotated

from agent_framework import tool
from pydantic import Field

from backend.config import get_settings
from backend.services.azure_web_search import (
    read_url_with_azure_web_search,
    search_products_with_azure_web_search,
)


@tool
async def search_healthcare_products(
    query: Annotated[
        str,
        Field(
            description=(
                "Clean product search query in India without site: filters (unless user asked for a specific site), "
                "e.g. 'digital blood pressure monitor price India' or 'pulse oximeter'."
            )
        ),
    ],
) -> str:
    """Search across Indian B2B medical portals, e-commerce, and online pharmacies using Azure Web Search."""
    settings = get_settings()
    result = await search_products_with_azure_web_search(
        query=query.strip(),
        settings=settings,
        max_results=8,
    )
    return json.dumps(result, ensure_ascii=False)


@tool
async def read_product_page(
    url: Annotated[str, Field(description="Full URL of a supplier or product webpage to read in detail.")],
) -> str:
    """Inspect a specific supplier/product webpage using Azure Web Search."""
    settings = get_settings()
    result = await read_url_with_azure_web_search(url=url, settings=settings)
    return json.dumps(result, ensure_ascii=False)
