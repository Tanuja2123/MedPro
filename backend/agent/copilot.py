"""MedProcure Copilot built with Microsoft Agent Framework (`Agent` + `OpenAIChatCompletionClient`)."""

from __future__ import annotations

import json
import re
from typing import Any

from backend.agent.tools import read_product_page, search_healthcare_products
from backend.config import Settings
from backend.schemas import ProductCard
from backend.services.llm_client import run_agent_with_fallback

SYSTEM_INSTRUCTIONS = """
You are MedProcure Copilot, a Healthcare Procurement Intelligence assistant for hospitals in India.

When a user asks about medical instruments, consumables, suppliers, pricing, or comparisons:
1. Always call `search_healthcare_products` first with a clean product query (do NOT add `site:` filters unless the user explicitly asks for one specific website; the tool automatically searches across B2B medical portals, e-commerce, and online pharmacies).
2. Optionally call `read_product_page` only if deeper specs or seller details are needed (skip if blocked/rate-limited).
3. Write a concise 2-4 sentence executive summary and recommendation in clean markdown (highlight Best Value, Best Convenience/Premium pick, and key GST/MOQ caveats). Do NOT include a full markdown table when returning `cards`, since the UI renders the product cards directly below your summary. Only state prices, ratings, and specs returned by your tools.
4. At the VERY END of your response, append a machine-readable block (3-4 top cards, prioritizing diverse sources across Amazon.in, Flipkart, Apollo Pharmacy, Tata 1mg, Moglix, ExportersIndia, Medikabazaar, and IndiaMART when available) wrapped in exact tags so the UI can render product cards (use `null` for missing `mrp_inr`/`discount_pct`/`rating`/`reviews`, and `""` for missing `tag`):

<<<CARDS_JSON>>>
{
  "cards": [
    {
      "name": "Product Name",
      "subtitle": "Key specs summary",
      "supplier": "Supplier Name",
      "price_inr": 53760,
      "mrp_inr": 68000,
      "discount_pct": 21,
      "rating": 4.3,
      "reviews": 209,
      "eta": "Ships in 3-5 days",
      "url": "https://...",
      "tag": "Best Value"
    }
  ],
  "sources": ["Medikabazaar", "IndiaMART"],
  "followups": ["Compare warranty terms", "Check bulk pricing for 5+ units"]
}
<<<END_CARDS_JSON>>>
""".strip()

_CARDS_PATTERN = re.compile(r"<<<CARDS_JSON>>>\s*(.*?)\s*<<<END_CARDS_JSON>>>", re.DOTALL)


def _parse_structured_output(raw_text: str) -> tuple[str, list[ProductCard], list[str], list[str]]:
    match = _CARDS_PATTERN.search(raw_text)
    if not match:
        return raw_text.strip(), [], [], []

    clean_reply = _CARDS_PATTERN.sub("", raw_text).strip()
    try:
        payload = json.loads(match.group(1))
    except json.JSONDecodeError:
        return clean_reply, [], [], []

    cards: list[ProductCard] = []
    for raw_card in payload.get("cards", []):
        try:
            cards.append(ProductCard(**raw_card))
        except Exception:
            continue
    sources = [str(s) for s in payload.get("sources", []) if s]
    followups = [str(f) for f in payload.get("followups", []) if f]
    return clean_reply, cards, sources, followups


def _format_prompt_with_history(message: str, history: list[dict[str, Any]]) -> str:
    if not history:
        return message
    recent = history[-6:]
    lines = ["Previous conversation context:"]
    for item in recent:
        role = "User" if item.get("role") == "user" else "Assistant"
        lines.append(f"{role}: {str(item.get('content', ''))[:500]}")
    lines.append(f"\nCurrent user request:\n{message}")
    return "\n".join(lines)


async def run_copilot_turn(
    message: str,
    history: list[dict[str, Any]],
    settings: Settings,
) -> dict[str, Any]:
    """Execute one conversational turn with Microsoft Agent Framework."""
    prompt = _format_prompt_with_history(message, history)
    response = await run_agent_with_fallback(
        settings=settings,
        task_name="copilot_turn",
        agent_name="MedProcureCopilot",
        instructions=SYSTEM_INSTRUCTIONS,
        prompt=prompt,
        tools=[search_healthcare_products, read_product_page],
    )
    reply, cards, sources, followups = _parse_structured_output(response.text or "")
    return {
        "reply": reply,
        "cards": [c.model_dump() for c in cards],
        "sources": sources,
        "followups": followups,
    }
