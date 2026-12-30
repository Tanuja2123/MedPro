"""Live Azure Web Search + LLM normalization service for the Explore medical instrument catalog."""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any
from urllib.parse import urlparse

logger = logging.getLogger(__name__)

from backend.config import Settings
from backend.services.azure_web_search import (
    _compute_discount_pct,
    search_products_with_azure_web_search,
)
from backend.services.explore_store import ExploreStore
from backend.services.llm_client import chat_completion_with_fallback, get_llm_targets
from backend.services.medical_guard import filter_medical_items

EXPLORE_CATEGORIES: tuple[tuple[str, str], ...] = (
    (
        "Diagnostic Instruments",
        "glucometer digital blood pressure monitor thermometer pulse oximeter stethoscope heart rate monitor India price",
    ),
    (
        "Medical Consumables",
        "glucometer test strips disposable syringe surgical drapes suction tubes medical consumables India price",
    ),
    (
        "Hospital Furniture",
        "medical table ICU hospital bed medical chair bedside screen hospital mattress stretcher foot step stool India price",
    ),
    (
        "Surgical Instruments",
        "surgical scissors surgical forceps handheld retractors skin staplers instrument trolley India price",
    ),
)

_CATEGORY_QUERY_MAP: dict[str, str] = dict(EXPLORE_CATEGORIES)

_NORMALIZE_PROMPT = """
You normalize raw Indian healthcare search results into clean structured product cards for hospital procurement.
Return ONLY a valid JSON array (no markdown fences) of up to 8 distinct purchasable medical products/instruments.

Each item MUST follow this schema:
{
  "name": "Concise product name and model",
  "subtitle": "Short clinical/pack summary (e.g. Fully automatic, IntelliSense, 30-memory, 3-yr warranty)",
  "supplier": "Clean seller/platform name (e.g. Medikabazaar, Amazon.in, IndiaMART, Moglix, Apollo Pharmacy, Tata 1mg, Flipkart)",
  "tag": "Short badge (e.g. Best Value, Top Rated, B2B Medical, Fast Delivery) or empty string",
  "price_inr": 4500,
  "mrp_inr": 5200,
  "discount_pct": 13,
  "rating": 4.5,
  "reviews": 17,
  "eta": "Ships in 5-6 days or empty string",
  "url": "Exact product URL from the search results",
  "specs": ["Key spec 1", "Key spec 2"]
}

Rules:
- Preserve exact `url` values from the input; never invent URLs.
- Exclude blog posts, news articles, or non-purchasable pages.
- Set `price_inr`, `mrp_inr`, `discount_pct`, `rating`, or `reviews` to null if not visible in the snippet; never invent numbers.
- Keep `specs` to 2-3 short strings.
""".strip()

_JSON_ARRAY_RE = re.compile(r"\[.*\]", re.DOTALL)
_PRICE_INR_RE = re.compile(r"(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]+)?)", re.IGNORECASE)
_RATING_RE = re.compile(
    r"(?:rated\s+([1-5](?:\.[0-9])?)\b|\b([1-5](?:\.[0-9])?)\s*(?:/\s*5|★|stars?|rating|\(\s*[0-9,]+\s*(?:reviews?|ratings?)))",
    re.IGNORECASE,
)
_REVIEWS_RE = re.compile(r"\b([0-9][0-9,]*)\s*(?:reviews?|ratings?)\b", re.IGNORECASE)
_DISCOUNT_RE = re.compile(r"\b(\d{1,2})\s*%\s*off\b", re.IGNORECASE)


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


def _safe_price(val: Any) -> float | None:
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


def _fallback_normalize(raw_items: list[dict[str, Any]], category: str) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    for item in raw_items[:6]:
        url = str(item.get("url") or "").strip()
        title = str(item.get("title") or "").strip()
        snippet = str(item.get("snippet") or item.get("text") or "").strip()
        if not title or not url:
            continue
        combined = f"{title} {snippet}"
        match = _PRICE_INR_RE.search(combined)
        price = None
        if match:
            try:
                price = float(match.group(1).replace(",", ""))
            except ValueError:
                price = None
        rating_match = _RATING_RE.search(combined)
        rating = (
            _safe_rating(rating_match.group(1) or rating_match.group(2))
            if rating_match
            else None
        )
        rev_match = _REVIEWS_RE.search(combined)
        reviews = (
            _safe_int(rev_match.group(1).replace(",", "")) if rev_match else None
        )
        disc_match = _DISCOUNT_RE.search(combined)
        discount_pct = _safe_int(disc_match.group(1)) if disc_match else None
        clean_sub = re.sub(r"[#*`]+", " ", snippet)
        clean_sub = re.sub(r"\s+", " ", clean_sub).strip()
        normalized.append(
            {
                "name": title[:110],
                "subtitle": clean_sub[:140] if clean_sub else category,
                "supplier": _domain_to_supplier(url),
                "tag": category,
                "price_inr": price,
                "mrp_inr": None,
                "discount_pct": discount_pct,
                "rating": rating,
                "reviews": reviews,
                "eta": "",
                "url": url,
                "specs": [category],
            }
        )
    return normalized


async def _normalize_with_llm(
    raw_items: list[dict[str, Any]],
    category_or_query: str,
    settings: Settings,
) -> list[dict[str, Any]]:
    if not raw_items:
        return []
    if not get_llm_targets(settings):
        return _fallback_normalize(raw_items, category_or_query)

    compact_input = [
        {
            "title": item.get("title", ""),
            "url": item.get("url", ""),
            "snippet": str(item.get("page_text") or item.get("snippet") or item.get("text") or "")[:700],
            "source_bucket": item.get("source_bucket", ""),
        }
        for item in raw_items[:6]
    ]

    try:
        completion = await chat_completion_with_fallback(
            settings=settings,
            task_name="explore_normalize",
            temperature=0,
            max_tokens=2200,
            timeout=75.0,
            messages=[
                {"role": "system", "content": _NORMALIZE_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"Category / Query: {category_or_query}\n\n"
                        f"Raw results:\n{json.dumps(compact_input, ensure_ascii=False)}"
                    ),
                },
            ],
        )
        raw_out = (completion.choices[0].message.content or "") if completion.choices else ""
        match = _JSON_ARRAY_RE.search(raw_out.strip())
        if not match:
            return _fallback_normalize(raw_items, category_or_query)
        parsed = json.loads(match.group(0))
        if not isinstance(parsed, list):
            return _fallback_normalize(raw_items, category_or_query)

        clean: list[dict[str, Any]] = []
        for entry in parsed[:8]:
            if not isinstance(entry, dict):
                continue
            name = str(entry.get("name") or "").strip()
            url = str(entry.get("url") or "").strip()
            if not name or not url:
                continue
            price_inr = _safe_price(entry.get("price_inr"))
            mrp_inr = _safe_price(entry.get("mrp_inr"))
            clean.append(
                {
                    "name": name,
                    "subtitle": str(entry.get("subtitle") or "").strip(),
                    "supplier": str(entry.get("supplier") or "").strip() or _domain_to_supplier(url),
                    "tag": str(entry.get("tag") or "").strip(),
                    "price_inr": price_inr,
                    "mrp_inr": mrp_inr,
                    "discount_pct": _compute_discount_pct(
                        price_inr, mrp_inr, entry.get("discount_pct")
                    ),
                    "rating": _safe_rating(entry.get("rating")),
                    "reviews": _safe_int(entry.get("reviews")),
                    "eta": str(entry.get("eta") or "").strip(),
                    "url": url,
                    "specs": [str(s).strip() for s in (entry.get("specs") or []) if str(s).strip()][:3],
                }
            )
        return clean or _fallback_normalize(raw_items, category_or_query)
    except Exception as exc:
        logger.warning("Explore LLM normalization fell back to regex: %s", exc)
        return _fallback_normalize(raw_items, category_or_query)


def _enrich_search_query(query: str) -> str:
    clean = query.strip()
    lower = clean.lower()
    if "site:" in lower or "price" in lower or "india" in lower:
        return clean
    return f"{clean} price India"


async def fetch_and_normalize_query(
    query: str,
    label: str,
    settings: Settings,
) -> list[dict[str, Any]]:
    """Run live Azure OpenAI Web Search (`web_search_preview`) and return normalized ProductCard items."""
    enriched_query = _enrich_search_query(query)
    payload = await search_products_with_azure_web_search(
        query=enriched_query,
        settings=settings,
        max_results=8,
    )
    items = payload.get("items") or []
    if items:
        return filter_medical_items(items)
    return []


async def get_explore_catalog(
    *,
    store: ExploreStore,
    settings: Settings,
    refresh: bool = False,
    category: str | None = None,
    ttl_hours: int = 24,
) -> list[dict[str, Any]]:
    """Return all (or one) category shelves, auto-populating missing/stale categories via Agent Reach."""
    target_names = (
        [category]
        if category and category in _CATEGORY_QUERY_MAP
        else [name for name, _ in EXPLORE_CATEGORIES]
    )

    cached = store.get_all_categories(ttl_hours=ttl_hours)
    to_fetch = [
        name
        for name in target_names
        if refresh or name not in cached or cached[name]["stale"]
    ]

    if to_fetch:
        results = await asyncio.gather(
            *(
                fetch_and_normalize_query(_CATEGORY_QUERY_MAP[name], name, settings)
                for name in to_fetch
            ),
            return_exceptions=True,
        )
        for name, res in zip(to_fetch, results):
            if isinstance(res, BaseException) or not isinstance(res, list):
                continue
            if res:
                cached[name] = store.upsert_category(name, res)

    shelves: list[dict[str, Any]] = []
    for name in target_names:
        entry = cached.get(name) or {"products": [], "fetched_at": "", "stale": True}
        shelves.append(
            {
                "category": name,
                "products": entry["products"],
                "fetched_at": entry["fetched_at"],
            }
        )
    return shelves
