"""Azure OpenAI Responses API (`web_search_preview`) client for live Indian healthcare procurement."""

from __future__ import annotations

import json
import re
from typing import Any
from urllib.parse import urlparse

from openai import AsyncOpenAI

from backend.config import Settings

_SEARCH_INSTRUCTIONS = """
You are a healthcare procurement web search engine for hospitals in India.
Use web search to find real, currently listed purchasable medical products/instruments in India across:
- B2B medical portals: medikabazaar.com, indiamart.com, moglix.com, exportersindia.com
- E-commerce: amazon.in, flipkart.com
- Online pharmacies: apollopharmacy.in, 1mg.com

Return ONLY a valid JSON array (no markdown fences) of up to 8 distinct products matching the query.
Each item MUST follow this exact schema:
{
  "name": "Exact product name and model",
  "subtitle": "Concise clinical/pack summary (e.g. Fully automatic, IntelliSense, 30-memory, 3-yr warranty)",
  "supplier": "Clean seller/platform name (Amazon.in, Flipkart, Medikabazaar, IndiaMART, Moglix, Apollo Pharmacy, Tata 1mg, ExportersIndia)",
  "tag": "Short badge (Best Value, Top Rated, B2B Medical, Fast Delivery, Premium Pick) or empty string",
  "price_inr": 1499,
  "mrp_inr": 2345,
  "discount_pct": 36,
  "rating": 4.5,
  "reviews": 17,
  "eta": "Delivery estimate (e.g. Free delivery, Ships in 3-5 days) or empty string",
  "url": "Direct product page URL from web search",
  "specs": ["Key spec 1", "Key spec 2"]
}

Rules:
- STRICTLY restrict results to hospital, clinical, surgical, diagnostic, laboratory, or medical procurement products. If the query is for a non-medical consumer item (such as smartphones, laptops, fashion, food, or home appliances), return [].
- Only use real URLs returned by web search; never invent URLs.
- Prioritize actual product pages with INR price, MRP, discount, rating, review count, and delivery ETA when available.
- Use null for numeric fields (`price_inr`, `mrp_inr`, `discount_pct`, `rating`, `reviews`) if unavailable.
""".strip()

_JSON_ARRAY_RE = re.compile(r"\[.*\]", re.DOTALL)


def _domain_to_supplier(url: str) -> str:
    try:
        host = urlparse(url).netloc.lower().removeprefix("www.")
    except ValueError:
        return "Verified Supplier"
    mapping = {
        "medikabazaar.com": "Medikabazaar",
        "indiamart.com": "IndiaMART",
        "moglix.com": "Moglix",
        "exportersindia.com": "ExportersIndia",
        "amazon.in": "Amazon.in",
        "flipkart.com": "Flipkart",
        "apollopharmacy.in": "Apollo Pharmacy",
        "1mg.com": "Tata 1mg",
    }
    for domain, label in mapping.items():
        if domain in host:
            return label
    return host or "Verified Supplier"


def _safe_float(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
        return round(num, 2) if num > 0 else None
    except (TypeError, ValueError):
        return None


def _safe_rating(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
        return round(num, 1) if 0 < num <= 5.0 else None
    except (TypeError, ValueError):
        return None


def _safe_int(val: Any) -> int | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        num = int(float(val))
        return num if num >= 0 else None
    except (TypeError, ValueError):
        return None


def _compute_discount_pct(
    price_inr: float | None,
    mrp_inr: float | None,
    raw_discount: Any = None,
) -> int | None:
    if price_inr and mrp_inr and mrp_inr > price_inr:
        pct = round(((mrp_inr - price_inr) / mrp_inr) * 100)
        if 0 < pct < 100:
            return pct
    parsed = _safe_int(raw_discount)
    return parsed if parsed is not None and 0 < parsed < 100 else None


async def search_products_with_azure_web_search(
    query: str,
    settings: Settings,
    *,
    max_results: int = 8,
) -> dict[str, Any]:
    """Search Indian medical portals via Azure OpenAI Responses API `web_search_preview`."""
    if not settings.llm_api_key:
        raise RuntimeError("AZURE_OPENAI_API_KEY is not configured in environment/.env.")

    print(f"[LLM] azure_web_search -> using Azure LLM ({settings.llm_model})", flush=True)
    client = AsyncOpenAI(
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        timeout=60.0,
    )
    response = await client.responses.create(
        model=settings.llm_model,
        instructions=_SEARCH_INSTRUCTIONS,
        input=(
            f"Search across Indian B2B medical portals, e-commerce, and online pharmacies for: {query}\n"
            f"Return up to {max_results} verified purchasable products with INR price, MRP, discount_pct, rating, reviews, eta, and exact URL."
        ),
        tools=[{"type": "web_search_preview", "search_context_size": "medium"}],
    )

    raw_text = (response.output_text or "").strip()
    match = _JSON_ARRAY_RE.search(raw_text)
    if not match:
        return {"backend": "azure-web-search", "count": 0, "items": [], "raw_text": raw_text[:1500]}

    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError:
        return {"backend": "azure-web-search", "count": 0, "items": [], "raw_text": raw_text[:1500]}

    if not isinstance(parsed, list):
        return {"backend": "azure-web-search", "count": 0, "items": []}

    clean_items: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    for entry in parsed[:max_results]:
        if not isinstance(entry, dict):
            continue
        name = str(entry.get("name") or "").strip()
        url = str(entry.get("url") or "").strip()
        if not name or not url or url in seen_urls:
            continue
        seen_urls.add(url)
        price_inr = _safe_float(entry.get("price_inr"))
        mrp_inr = _safe_float(entry.get("mrp_inr"))
        clean_items.append(
            {
                "name": name,
                "subtitle": str(entry.get("subtitle") or "").strip(),
                "supplier": str(entry.get("supplier") or "").strip() or _domain_to_supplier(url),
                "tag": str(entry.get("tag") or "").strip(),
                "price_inr": price_inr,
                "mrp_inr": mrp_inr,
                "discount_pct": _compute_discount_pct(price_inr, mrp_inr, entry.get("discount_pct")),
                "rating": _safe_rating(entry.get("rating")),
                "reviews": _safe_int(entry.get("reviews")),
                "eta": str(entry.get("eta") or "").strip(),
                "url": url,
                "specs": [str(s).strip() for s in (entry.get("specs") or []) if str(s).strip()][:3],
            }
        )

    return {
        "backend": "azure-web-search",
        "count": len(clean_items),
        "items": clean_items,
    }


async def read_url_with_azure_web_search(url: str, settings: Settings) -> dict[str, Any]:
    """Inspect a specific supplier product URL via Azure OpenAI Responses API `web_search_preview`."""
    if not settings.llm_api_key:
        return {"url": url, "error": "AZURE_OPENAI_API_KEY is not configured."}

    print(f"[LLM] azure_read_url -> using Azure LLM ({settings.llm_model})", flush=True)
    client = AsyncOpenAI(
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        timeout=45.0,
    )
    try:
        response = await client.responses.create(
            model=settings.llm_model,
            input=(
                f"Check this exact product page using web search and extract its product name, "
                f"current price in INR, MRP, discount percentage, star rating, review count, "
                f"delivery ETA, seller name, and key clinical specifications: {url}"
            ),
            tools=[{"type": "web_search_preview", "search_context_size": "medium"}],
        )
        return {
            "url": url,
            "backend": "azure-web-search",
            "text": (response.output_text or "")[:3000],
        }
    except Exception as exc:
        return {"url": url, "error": str(exc)}
