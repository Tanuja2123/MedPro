"""Topic & model matching for finding past hospital purchases similar to a product."""

from __future__ import annotations

import re
from typing import Any

_TOPIC_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\b(?:bp\s*(?:monitor|machine)|blood\s*pressure)\b", re.I), "bp_machine"),
    (re.compile(r"\bpulse\s*oximeter\b", re.I), "pulse_oximeter"),
    (re.compile(r"\bglucometer\b", re.I), "glucometer"),
    (re.compile(r"\bthermometer\b", re.I), "thermometer"),
    (re.compile(r"\bstethoscope\b", re.I), "stethoscope"),
    (re.compile(r"\becg\b", re.I), "ecg_machine"),
    (re.compile(r"\bpatient\s*monitor\b", re.I), "patient_monitor"),
    (re.compile(r"\bslit\s*lamp\b", re.I), "slit_lamp"),
    (re.compile(r"\btrial\s*lens\b", re.I), "trial_lens"),
    (re.compile(r"\bnebulizer\b", re.I), "nebulizer"),
    (re.compile(r"\bventilator\b", re.I), "ventilator"),
    (re.compile(r"\bwheelchair\b", re.I), "wheelchair"),
    (re.compile(r"\bhospital\s*bed|icu\s*bed\b", re.I), "hospital_bed"),
    (re.compile(r"\bsurgical\s*gloves\b", re.I), "surgical_gloves"),
    (re.compile(r"\bsyringe\b", re.I), "syringe"),
    (re.compile(r"\btest\s*strips?\b", re.I), "test_strips"),
    (re.compile(r"\bdefibrillator\b", re.I), "defibrillator"),
    (re.compile(r"\binfusion\s*set\b", re.I), "infusion_set"),
)

_STOP_WORDS = {
    "a", "an", "and", "as", "at", "buy", "by", "for", "from", "in",
    "india", "is", "of", "on", "online", "or", "price", "the", "to", "with",
}

_GENERIC_TOKENS = {
    "digital", "automatic", "manual", "portable", "clinical", "medical",
    "hospital", "device", "equipment", "machine", "monitor", "pack", "set",
    "kit", "unit", "black", "white", "grey", "gray", "blue", "accurate",
    "instant", "quick", "smart", "pro", "model",
}


def _tokenize(text: str) -> list[str]:
    return [
        tok
        for tok in re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).split()
        if len(tok) > 1 and tok not in _STOP_WORDS
    ]


def _model_tokens(text: str) -> set[str]:
    return {tok for tok in _tokenize(text) if any(c.isdigit() for c in tok) and len(tok) >= 3}


def _extract_topic(text: str) -> str | None:
    for pattern, topic in _TOPIC_PATTERNS:
        if pattern.search(text or ""):
            return topic
    return None


def find_similar_purchases(
    product_name: str,
    purchases: list[dict[str, Any]],
    *,
    limit: int = 6,
) -> list[dict[str, Any]]:
    """Return past purchases matching `product_name` by model, medical topic, or specific tokens."""
    target_name = (product_name or "").strip()
    if not target_name or not purchases:
        return []

    target_tokens = set(_tokenize(target_name))
    target_models = _model_tokens(target_name)
    target_topic = _extract_topic(target_name)

    scored: list[tuple[int, dict[str, Any]]] = []
    for row in purchases:
        cand_name = str(row.get("product_name") or "").strip()
        if not cand_name:
            continue
        cand_tokens = set(_tokenize(cand_name))
        cand_models = _model_tokens(cand_name)
        cand_topic = _extract_topic(cand_name)

        topic_match = bool(target_topic and cand_topic == target_topic)
        shares_model = bool(target_models and (target_models & cand_models))
        specific_shared = len(
            [t for t in (target_tokens & cand_tokens) if t not in _GENERIC_TOKENS]
        )

        is_match = (
            (topic_match or shares_model)
            if target_topic
            else (shares_model or specific_shared >= 1)
        )
        if not is_match:
            continue

        score = (20 if shares_model else 0) + (10 if topic_match else 0) + specific_shared * 3
        scored.append((score, row))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [row for _, row in scored[:limit]]
