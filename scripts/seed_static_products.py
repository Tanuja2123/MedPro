"""One-time scraper/seeder for 20 verified medical products in `explore_static_products`.

Run from the repository root:
    python -m scripts.seed_static_products
    python -m scripts.seed_static_products --from-db
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import psycopg
from openai import AsyncOpenAI
from psycopg.rows import dict_row

# Allow running both `python -m scripts.seed_static_products` and `python scripts/seed_static_products.py`
_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from backend.agent.tools import search_healthcare_products
from backend.config import Settings, get_settings
from backend.schemas import ProductCard
from backend.services.azure_web_search import read_url_with_azure_web_search
from backend.services.explore_catalog import _domain_to_supplier
from backend.services.static_catalog_store import StaticCatalogStore

TARGET_COUNT = 20

SEED_QUERIES: tuple[str, ...] = (
    "ophthalmic slit lamp price India",
    "trial lens set refraction box price India",
    "digital blood pressure monitor price India",
    "fingertip pulse oximeter price India",
    "portable ECG machine 12 channel price India",
    "multipara patient monitor price India",
    "littmann stethoscope price India",
    "hospital ICU bed price India",
    "nebulizer machine medical price India",
    "surgical gloves IV infusion set price India",
)

_EXTRACT_PROMPT = """
You extract one verified purchasable medical product listing from an Indian supplier webpage or search snippet.
Return ONLY a single valid JSON object (no markdown fences) matching this exact schema:
{
  "name": "Product Name",
  "subtitle": "Concise key specs, warranty, or pack details",
  "supplier": "Seller / Platform (e.g. ECP (Flipkart), Medikabazaar, IndiaMART, Moglix, Amazon.in, Apollo Pharmacy, Tata 1mg)",
  "price_inr": 4922,
  "mrp_inr": 9999,
  "discount_pct": 50,
  "rating": 4.1,
  "reviews": 89,
  "eta": "Delivery / dispatch summary or empty string",
  "url": "Exact input URL",
  "tag": "Short badge (e.g. Best Value, Best Convenience, B2B Medical, Top Rated) or empty string"
}

Rules:
- If the page is NOT a specific purchasable product (e.g. a blog, news article, or directory without a product), or has no reliable INR price, return {"skip": true}.
- Never invent a URL, price, MRP, rating, or review count; use null when unavailable.
- Preserve the exact input `url`.
""".strip()

_JSON_OBJ_RE = re.compile(r"\{.*\}", re.DOTALL)


def _is_valid_http_url(url: str) -> bool:
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in {"http", "https"} and bool(parsed.netloc)
    except ValueError:
        return False


def _validate_product(raw: dict[str, Any], expected_url: str) -> ProductCard | None:
    if raw.get("skip"):
        return None
    name = str(raw.get("name") or "").strip()
    url = str(raw.get("url") or expected_url).strip()
    if not name or not _is_valid_http_url(url):
        return None

    price = raw.get("price_inr")
    if price is None or isinstance(price, bool):
        return None
    try:
        price_val = float(price)
    except (TypeError, ValueError):
        return None
    if price_val <= 0:
        return None

    supplier = str(raw.get("supplier") or "").strip() or _domain_to_supplier(url)

    mrp_val = None
    if raw.get("mrp_inr") is not None and not isinstance(raw.get("mrp_inr"), bool):
        try:
            cand = float(raw["mrp_inr"])
            if cand > 0:
                mrp_val = cand
        except (TypeError, ValueError):
            mrp_val = None

    discount_val = None
    if raw.get("discount_pct") is not None and not isinstance(raw.get("discount_pct"), bool):
        try:
            cand_disc = int(raw["discount_pct"])
            if 0 < cand_disc < 100:
                discount_val = cand_disc
        except (TypeError, ValueError):
            discount_val = None

    rating_val = None
    if raw.get("rating") is not None and not isinstance(raw.get("rating"), bool):
        try:
            cand_rating = float(raw["rating"])
            if 0 < cand_rating <= 5:
                rating_val = round(cand_rating, 2)
        except (TypeError, ValueError):
            rating_val = None

    reviews_val = None
    if raw.get("reviews") is not None and not isinstance(raw.get("reviews"), bool):
        try:
            cand_reviews = int(raw["reviews"])
            if cand_reviews >= 0:
                reviews_val = cand_reviews
        except (TypeError, ValueError):
            reviews_val = None

    return ProductCard(
        name=name[:160],
        subtitle=str(raw.get("subtitle") or "").strip()[:240],
        supplier=supplier[:120],
        price_inr=round(price_val, 2),
        mrp_inr=round(mrp_val, 2) if mrp_val is not None else None,
        discount_pct=discount_val,
        rating=rating_val,
        reviews=reviews_val,
        eta=str(raw.get("eta") or "").strip()[:120],
        url=url,
        tag=str(raw.get("tag") or "").strip()[:40],
    )


async def _extract_product(
    candidate: dict[str, Any],
    client: AsyncOpenAI,
    settings: Settings,
) -> ProductCard | None:
    url = str(candidate.get("url") or "").strip()
    if not _is_valid_http_url(url):
        return None

    page = await read_url_with_azure_web_search(url=url, settings=settings)
    page_text = str(page.get("text") or "").strip()
    context_text = page_text[:2800] if page_text else str(candidate.get("snippet") or "")[:1500]
    if not context_text:
        return None

    try:
        completion = await client.chat.completions.create(
            model=settings.maq_llm_model,
            temperature=0,
            max_tokens=500,
            extra_body={"chat_template_kwargs": {"enable_thinking": False}},
            messages=[
                {"role": "system", "content": _EXTRACT_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"Title: {candidate.get('title', '')}\n"
                        f"URL: {url}\n\n"
                        f"Page / Snippet Content:\n{context_text}"
                    ),
                },
            ],
        )
        raw_out = (completion.choices[0].message.content or "") if completion.choices else ""
        match = _JSON_OBJ_RE.search(raw_out.strip())
        if not match:
            return None
        parsed = json.loads(match.group(0))
        if not isinstance(parsed, dict):
            return None
        return _validate_product(parsed, expected_url=url)
    except Exception:
        return None


def _select_verified_from_dicts(
    raw_items: list[dict[str, Any]],
    *,
    limit: int = TARGET_COUNT,
    existing_urls: set[str] | None = None,
    existing_names: set[str] | None = None,
) -> list[dict[str, Any]]:
    """Validate and deduplicate candidate product dicts, preferring richer records."""
    seen_urls = set(existing_urls or set())
    seen_names = set(existing_names or set())

    def _richness(item: dict[str, Any]) -> tuple[int, int, int, int]:
        return (
            1 if item.get("rating") is not None else 0,
            1 if item.get("mrp_inr") is not None else 0,
            1 if str(item.get("eta") or "").strip() else 0,
            1 if str(item.get("tag") or "").strip() else 0,
        )

    ranked = sorted(raw_items, key=_richness, reverse=True)
    selected: list[dict[str, Any]] = []
    for raw in ranked:
        if not isinstance(raw, dict):
            continue
        url = str(raw.get("url") or "").strip()
        card = _validate_product(raw, expected_url=url)
        if not card:
            continue
        norm_name = card.name.lower()
        if card.url in seen_urls or norm_name in seen_names:
            continue
        seen_urls.add(card.url)
        seen_names.add(norm_name)
        selected.append(card.model_dump())
        if len(selected) >= limit:
            break
    return selected


def load_existing_supabase_products(
    settings: Settings,
    *,
    limit: int = TARGET_COUNT,
) -> list[dict[str, Any]]:
    """Load already-scraped ProductCard rows from `chat_messages` and `explore_catalog`."""
    if not settings.uses_postgres:
        return []

    raw_items: list[dict[str, Any]] = []
    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT cards
            FROM public.chat_messages
            WHERE jsonb_array_length(cards) > 0
            ORDER BY created_at DESC
            """
        )
        for row in cur.fetchall():
            for card in row.get("cards") or []:
                if isinstance(card, dict):
                    raw_items.append(card)

        cur.execute("SELECT products_json FROM public.explore_catalog")
        for row in cur.fetchall():
            for item in row.get("products_json") or []:
                if isinstance(item, dict):
                    raw_items.append(item)

    return _select_verified_from_dicts(raw_items, limit=limit)


async def scrape_static_products(
    settings: Settings,
    target_count: int = TARGET_COUNT,
) -> list[dict[str, Any]]:
    """Collect `target_count` verified live medical products across Indian suppliers."""
    if not settings.maq_llm_api_key:
        raise RuntimeError("MAQ_LLM_API_KEY must be configured in .env before seeding.")

    seen_urls: set[str] = set()
    candidates: list[dict[str, Any]] = []

    for query in SEED_QUERIES:
        try:
            raw_json = await search_healthcare_products(query)
        except Exception as exc:
            msg = str(exc)
            print(f"[seed] Live search skipped for {query!r}: {msg}")
            if "RATE_LIMITED" in msg:
                break
            continue

        payload = json.loads(raw_json)
        for item in payload.get("items", []):
            url = str(item.get("url") or "").strip()
            if not url or url in seen_urls or not _is_valid_http_url(url):
                continue
            seen_urls.add(url)
            candidates.append(item)

    verified: list[dict[str, Any]] = []
    seen_names: set[str] = set()
    verified_urls: set[str] = set()

    if candidates:
        client = AsyncOpenAI(
            base_url=settings.maq_llm_base_url,
            api_key=settings.maq_llm_api_key,
            timeout=35.0,
        )
        batch_size = 5
        for idx in range(0, len(candidates), batch_size):
            if len(verified) >= target_count:
                break
            batch = candidates[idx : idx + batch_size]
            results = await asyncio.gather(
                *(_extract_product(cand, client, settings) for cand in batch),
                return_exceptions=True,
            )
            for res in results:
                if isinstance(res, ProductCard):
                    norm_name = res.name.lower()
                    if res.url in verified_urls or norm_name in seen_names:
                        continue
                    verified_urls.add(res.url)
                    seen_names.add(norm_name)
                    verified.append(res.model_dump())
                    if len(verified) >= target_count:
                        break

    if len(verified) < target_count:
        needed = target_count - len(verified)
        fallback = load_existing_supabase_products(settings, limit=target_count * 2)
        extra = _select_verified_from_dicts(
            fallback,
            limit=needed,
            existing_urls=verified_urls,
            existing_names=seen_names,
        )
        if extra:
            print(f"[seed] Filled {len(extra)} product(s) from previously scraped Supabase data.")
            verified.extend(extra)

    return verified[:target_count]


async def main() -> None:
    parser = argparse.ArgumentParser(description="Seed 20 static Explore products into Supabase.")
    parser.add_argument(
        "--from-db",
        action="store_true",
        help="Seed directly from previously scraped products in Supabase without calling Azure Web Search.",
    )
    args = parser.parse_args()

    settings = get_settings()
    if args.from_db:
        products = load_existing_supabase_products(settings, limit=TARGET_COUNT)
    else:
        products = await scrape_static_products(settings, target_count=TARGET_COUNT)

    if not products:
        raise RuntimeError("No verified products found; aborting without modifying database.")

    store = StaticCatalogStore(
        database_url=settings.database_url,
        sqlite_path=settings.chat_db_path,
    )
    saved = store.replace_all(products, limit=TARGET_COUNT)
    target = "Supabase Postgres" if store.is_postgres else f"SQLite ({settings.chat_db_path})"
    print(f"Seeded {saved} verified products into {target} (explore_static_products).")


if __name__ == "__main__":
    asyncio.run(main())
