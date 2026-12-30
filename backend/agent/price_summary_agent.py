"""AI-assisted buy recommendation agent for Price Compare."""

from __future__ import annotations

import json
import re
from typing import Any

from backend.config import Settings
from backend.schemas import PriceSummaryResponse, ProductCard
from backend.services.llm_client import run_agent_with_fallback

PRICE_SUMMARY_INSTRUCTIONS = """
You are MedProcure Price Intelligence Copilot for hospital procurement teams in India.
You will receive a `selected_product` and a list of `similar_options` (live results from `/api/explore/search` shown in the right-hand Similar options panel).

Evaluate the selected product against ALL similar options on:
1. Unit price (INR) and percentage/rupee savings
2. Rating & review count (reliability)
3. Delivery ETA / availability
4. Discount / value-for-money

Pick the single best option to buy (either the selected product or a better-value similar option) and explain WHY clearly.

Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "recommended_product_name": "Exact name of the chosen product",
  "recommended_store": "Store / supplier name",
  "recommended_price_inr": 1715,
  "recommended_url": "Exact URL of the chosen product or empty string",
  "is_selected_product": false,
  "headline": "Short headline (e.g. 'Switch to Omron HEM 7120 on Amazon at ₹1,715' or 'Buy this listing on Amazon at ₹1,849')",
  "reasons": [
    "Reason 1 citing exact price/savings vs. alternatives",
    "Reason 2 citing rating/reviews or product fit",
    "Reason 3 citing delivery ETA or discount"
  ]
}
Keep `reasons` to 2 or 3 concise, factual bullet points grounded strictly in the provided data.
""".strip()

_JSON_BLOCK = re.compile(r"\{.*\}", re.DOTALL)


def _format_inr(amount: float | None) -> str:
    if amount is None or amount <= 0:
        return "Check price"
    return f"₹{amount:,.0f}"


def _score_candidate(
    candidate: ProductCard,
    min_price: float | None,
    max_price: float | None,
) -> float:
    score = 0.0
    if candidate.price_inr is not None and candidate.price_inr > 0:
        if min_price and max_price and max_price > min_price:
            price_norm = (max_price - candidate.price_inr) / (max_price - min_price)
            score += price_norm * 55.0
        else:
            score += 40.0
    else:
        score -= 20.0

    if candidate.rating is not None and candidate.rating > 0:
        score += (candidate.rating / 5.0) * 25.0
    if candidate.reviews is not None and candidate.reviews > 0:
        score += min(candidate.reviews, 5000) / 5000.0 * 10.0

    eta_lower = (candidate.eta or "").lower()
    if "free" in eta_lower or "1" in eta_lower or "2" in eta_lower or "same" in eta_lower:
        score += 6.0
    elif candidate.eta:
        score += 3.0

    if candidate.discount_pct and candidate.discount_pct > 0:
        score += min(candidate.discount_pct, 50) / 50.0 * 4.0

    return score


def _fallback_price_summary(
    selected_product: ProductCard,
    similar_options: list[ProductCard],
) -> PriceSummaryResponse:
    candidates = [selected_product, *similar_options]
    priced = [c for c in candidates if c.price_inr is not None and c.price_inr > 0]
    min_price = min((c.price_inr for c in priced), default=None)
    max_price = max((c.price_inr for c in priced), default=None)

    best = max(candidates, key=lambda c: _score_candidate(c, min_price, max_price))
    is_selected = (
        best.name == selected_product.name
        and (best.supplier or "") == (selected_product.supplier or "")
        and best.price_inr == selected_product.price_inr
    )

    store = best.supplier or "the listed store"
    price_str = _format_inr(best.price_inr)
    headline = (
        f"Buy this listing on {store} at {price_str}"
        if is_selected
        else f"Best value: {best.name} on {store} at {price_str}"
    )

    reasons: list[str] = []
    if best.price_inr is not None and best.price_inr > 0:
        if (
            not is_selected
            and selected_product.price_inr is not None
            and selected_product.price_inr > best.price_inr
        ):
            diff = selected_product.price_inr - best.price_inr
            pct = round((diff / selected_product.price_inr) * 100)
            reasons.append(
                f"Saves {_format_inr(diff)} ({pct}% cheaper) compared to the selected listing ({_format_inr(selected_product.price_inr)})."
            )
        elif max_price is not None and max_price > best.price_inr and len(priced) > 1:
            diff = max_price - best.price_inr
            reasons.append(
                f"Offers the strongest price at {price_str}, saving up to {_format_inr(diff)} vs. higher-priced similar options."
            )
        else:
            reasons.append(
                f"Competitively priced at {price_str} across {len(priced) or 1} evaluated store option(s)."
            )
    else:
        reasons.append(f"Available directly on {store}; verify live quote before issuing a PO.")

    if best.rating is not None and best.rating > 0:
        review_note = f" from {best.reviews:,} ratings" if best.reviews else ""
        reasons.append(f"Strong buyer confidence with a {best.rating:.1f}★ rating{review_note}.")
    elif best.subtitle:
        reasons.append(f"Key specification match: {best.subtitle}.")

    if best.eta:
        reasons.append(f"Delivery: {best.eta}.")
    elif best.discount_pct and best.discount_pct > 0:
        reasons.append(f"Includes {best.discount_pct}% listed discount.")

    return PriceSummaryResponse(
        recommended_product_name=best.name,
        recommended_store=best.supplier,
        recommended_price_inr=best.price_inr,
        recommended_url=best.url,
        is_selected_product=is_selected,
        headline=headline,
        reasons=reasons[:3],
    )


async def run_price_summary_agent(
    selected_product: ProductCard,
    similar_options: list[ProductCard],
    settings: Settings,
) -> PriceSummaryResponse:
    """Generate a final buy recommendation considering live similar options."""
    if not settings.llm_api_key:
        return _fallback_price_summary(selected_product, similar_options)

    try:
        payload = {
            "selected_product": selected_product.model_dump(),
            "similar_options": [opt.model_dump() for opt in similar_options],
        }
        prompt = (
            "Analyze the selected product and all similar options from /api/explore/search, "
            "and recommend which product to buy with clear reasons:\n"
            f"{json.dumps(payload, ensure_ascii=False, indent=2)}"
        )
        response = await run_agent_with_fallback(
            settings=settings,
            task_name="price_summary",
            agent_name="MedProcurePriceSummaryAgent",
            instructions=PRICE_SUMMARY_INSTRUCTIONS,
            prompt=prompt,
        )
        raw = (response.text or "").strip()
        match = _JSON_BLOCK.search(raw)
        if not match:
            return _fallback_price_summary(selected_product, similar_options)

        parsed: dict[str, Any] = json.loads(match.group(0))
        reasons = [str(r).strip() for r in (parsed.get("reasons") or []) if str(r).strip()]
        headline = str(parsed.get("headline") or "").strip()
        rec_name = str(parsed.get("recommended_product_name") or "").strip()
        if not headline or not rec_name or not reasons:
            return _fallback_price_summary(selected_product, similar_options)

        price_val = parsed.get("recommended_price_inr")
        parsed_price = float(price_val) if isinstance(price_val, (int, float)) else None

        return PriceSummaryResponse(
            recommended_product_name=rec_name,
            recommended_store=str(parsed.get("recommended_store") or "").strip(),
            recommended_price_inr=parsed_price,
            recommended_url=str(parsed.get("recommended_url") or "").strip(),
            is_selected_product=bool(parsed.get("is_selected_product", False)),
            headline=headline,
            reasons=reasons[:3],
        )
    except Exception:
        return _fallback_price_summary(selected_product, similar_options)
