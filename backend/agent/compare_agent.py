"""Structured product comparison agent built with Microsoft Agent Framework."""

from __future__ import annotations

import json
import re
from typing import Any

from backend.agent.tools import read_product_page
from backend.config import Settings
from backend.schemas import ProductCard
from backend.services.llm_client import run_agent_with_fallback

COMPARE_INSTRUCTIONS = """
You are MedProcure Comparison Copilot for hospital procurement teams in India.
You will receive 2 to 4 medical products (JSON). Compare them across aligned attributes:
- Unit Price (INR)
- Supplier & Delivery
- Rating & Reviews
- Key Clinical Specs
- Best Use Case / Caveat

Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "title": "Short comparison title (e.g. 3-Step Slit Lamp Comparison)",
  "matrix": [
    {"attribute": "Unit Price (INR)", "values": ["₹53,760", "₹1,11,831"]},
    {"attribute": "Supplier", "values": ["Matronix India Corp", "Medikabazaar B2B"]}
  ],
  "winner_name": "Exact name of recommended product",
  "recommendation": "2-3 sentence hospital procurement recommendation explaining why it wins and when to pick the runner-up.",
  "potential_savings": "e.g. Save up to ₹58,071 / unit"
}
Every row in `matrix` MUST have `values` with the exact same length and order as the input products list.
""".strip()

_JSON_BLOCK = re.compile(r"\{.*\}", re.DOTALL)


def _fallback_matrix(items: list[ProductCard], title: str | None) -> dict[str, Any]:
    prices = [p.price_inr for p in items if p.price_inr is not None]
    min_item = min(items, key=lambda p: p.price_inr if p.price_inr is not None else float("inf"))
    savings = ""
    if len(prices) >= 2:
        diff = max(prices) - min(prices)
        if diff > 0:
            savings = f"Save up to ₹{diff:,.0f} / unit"

    return {
        "title": title or f"{items[0].name[:36]} Comparison",
        "matrix": [
            {"attribute": "Price (INR)", "values": [f"₹{p.price_inr:,.0f}" if p.price_inr is not None else "N/A" for p in items]},
            {"attribute": "Supplier", "values": [p.supplier or "—" for p in items]},
            {"attribute": "Rating", "values": [f"{p.rating}★ ({p.reviews or 0})" if p.rating else "Not rated" for p in items]},
            {"attribute": "Key Specs", "values": [p.subtitle or "—" for p in items]},
            {"attribute": "Delivery / ETA", "values": [p.eta or "—" for p in items]},
        ],
        "winner_name": min_item.name,
        "recommendation": f"{min_item.name} offers the lowest listed price among the compared options. Confirm GST and warranty terms with {min_item.supplier or 'the supplier'} before issuing a PO.",
        "potential_savings": savings,
    }


async def run_comparison_agent(
    items: list[ProductCard],
    title: str | None,
    settings: Settings,
) -> dict[str, Any]:
    """Generate a structured comparison matrix and AI recommendation."""
    items_json = json.dumps([item.model_dump() for item in items], ensure_ascii=False, indent=2)
    prompt = f"Compare these {len(items)} medical products for a hospital:\n{items_json}"
    response = await run_agent_with_fallback(
        settings=settings,
        task_name="comparison_matrix",
        agent_name="MedProcureCompareAgent",
        instructions=COMPARE_INSTRUCTIONS,
        prompt=prompt,
        tools=[read_product_page],
    )

    raw = (response.text or "").strip()
    match = _JSON_BLOCK.search(raw)
    if not match:
        return _fallback_matrix(items, title)

    try:
        parsed = json.loads(match.group(0))
        matrix = parsed.get("matrix", [])
        if not matrix or any(len(r.get("values", [])) != len(items) for r in matrix):
            return _fallback_matrix(items, title)
        return {
            "title": title or parsed.get("title") or f"{items[0].name[:36]} Comparison",
            "matrix": matrix,
            "winner_name": parsed.get("winner_name") or items[0].name,
            "recommendation": parsed.get("recommendation") or "",
            "potential_savings": parsed.get("potential_savings") or "",
        }
    except Exception:
        return _fallback_matrix(items, title)
