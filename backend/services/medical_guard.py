"""Guardrail ensuring /api/explore/search only serves hospital and medical procurement queries."""

from __future__ import annotations

import re
from typing import Any

from backend.config import Settings
from backend.services.llm_client import chat_completion_with_fallback, get_llm_targets

NON_MEDICAL_ERROR_MESSAGE = (
    "Only hospital and medical procurement products can be searched here "
    "(e.g., BP monitor, glucometer, surgical gloves, hospital bed)."
)

# Clear hospital, clinical, diagnostic, surgical, and medical brand/model indicators.
_MEDICAL_TERMS = (
    "bp monitor",
    "blood pressure",
    "sphygmomanometer",
    "glucometer",
    "glucose",
    "test strip",
    "test strips",
    "oximeter",
    "pulse oximeter",
    "spo2",
    "thermometer",
    "nebulizer",
    "nebuliser",
    "stethoscope",
    "ecg",
    "ekg",
    "eeg",
    "emg",
    "ultrasound",
    "sonography",
    "x-ray",
    "xray",
    "mri",
    "ct scan",
    "defibrillator",
    "aed",
    "ventilator",
    "suction machine",
    "suction pump",
    "suction tube",
    "autoclave",
    "sterilizer",
    "steriliser",
    "centrifuge",
    "microscope",
    "otoscope",
    "ophthalmoscope",
    "slit lamp",
    "fundus",
    "tonometer",
    "perimeter",
    "spirometer",
    "doppler",
    "infusion pump",
    "syringe pump",
    "patient monitor",
    "multipara",
    "oxygen concentrator",
    "oxygen cylinder",
    "flowmeter",
    "cpap",
    "bipap",
    "dialysis",
    "laparoscop",
    "endoscop",
    "cautery",
    "diathermy",
    "anesthesia",
    "anaesthesia",
    "incubator",
    "phototherapy",
    "syringe",
    "hypodermic",
    "needle",
    "cannula",
    "iv set",
    "iv stand",
    "infusion",
    "catheter",
    "foley",
    "scalpel",
    "forceps",
    "hemostat",
    "retractor",
    "speculum",
    "suture",
    "gauze",
    "bandage",
    "dressing",
    "swab",
    "surgical",
    "surgeon",
    "n95",
    "ppe",
    "sanitizer",
    "disinfectant",
    "antiseptic",
    "betadine",
    "vacutainer",
    "lancet",
    "urine bag",
    "tracheostomy",
    "endotracheal",
    "stent",
    "implant",
    "orthopedic",
    "orthopaedic",
    "splint",
    "cervical collar",
    "crutch",
    "wheelchair",
    "stretcher",
    "hospital bed",
    "icu bed",
    "fowler bed",
    "examination table",
    "ot table",
    "operating table",
    "crash cart",
    "bedside screen",
    "overbed table",
    "foot step stool",
    "commode chair",
    "bedpan",
    "medical",
    "hospital",
    "clinical",
    "diagnostic",
    "pathology",
    "laboratory",
    "first aid",
    "cardiac",
    "ophthalmology",
    "ophthalmic",
    "dental",
    "gynecology",
    "pediatric",
    "icu",
    "nicu",
    "pharmacy",
    "pharma",
    "reagent",
    "hearing aid",
    "nebulization",
    "inhaler",
    "hba1c",
    "hematology",
    "biochemistry",
    "analyzer",
    "analyser",
    # Major medical device brands in India
    "omron",
    "morepen",
    "accu-chek",
    "accu chek",
    "accuchek",
    "onetouch",
    "one touch",
    "rossmax",
    "beurer",
    "contec",
    "mindray",
    "drager",
    "nihon kohden",
    "schiller",
    "microlife",
    "romsons",
    "polymed",
    "littmann",
    "welch allyn",
    "topcon",
    "matronix",
    "appasamy",
    "medikabazaar",
    "bpl medical",
)

# Obvious non-medical consumer categories to block fast.
_NON_MEDICAL_TERMS = (
    "s24",
    "s23",
    "s25",
    "galaxy s",
    "galaxy z",
    "galaxy a",
    "galaxy m",
    "iphone",
    "ipad",
    "macbook",
    "airpods",
    "oneplus",
    "redmi",
    "xiaomi",
    "realme",
    "oppo",
    "vivo",
    "iqoo",
    "poco",
    "pixel phone",
    "smartphone",
    "mobile phone",
    "cell phone",
    "laptop",
    "gaming pc",
    "graphics card",
    "rtx",
    "playstation",
    "ps5",
    "xbox",
    "nintendo",
    "earbuds",
    "headphones",
    "smartwatch",
    "smart watch",
    "television",
    "smart tv",
    "oled tv",
    "refrigerator",
    "washing machine",
    "microwave oven",
    "air conditioner",
    "split ac",
    "dishwasher",
    "vacuum cleaner",
    "sneakers",
    "running shoes",
    "jeans",
    "t-shirt",
    "saree",
    "kurta",
    "lehenga",
    "handbag",
    "lipstick",
    "perfume",
    "shampoo",
    "pizza",
    "burger",
    "biryani",
    "chocolate",
    "coffee beans",
    "bicycle",
    "motorcycle",
    "scooter",
    "car tyre",
    "gaming chair",
    "cricket bat",
    "football",
    "badminton",
    "novel",
    "movie ticket",
    "flight ticket",
    "hotel booking",
    "gold ring",
    "diamond",
)


def _contains_term(text_lower: str, term: str) -> bool:
    if " " in term or "-" in term:
        return term in text_lower
    return re.search(rf"\b{re.escape(term)}\b", text_lower) is not None


def _fast_classify(text: str) -> bool | None:
    """Return True if clearly medical, False if clearly non-medical, None if ambiguous."""
    lower = (text or "").strip().lower()
    if not lower:
        return False

    has_medical = any(_contains_term(lower, term) for term in _MEDICAL_TERMS)
    has_non_medical = any(_contains_term(lower, term) for term in _NON_MEDICAL_TERMS)

    if has_medical and not has_non_medical:
        return True
    if has_non_medical and not has_medical:
        return False
    if has_medical and has_non_medical:
        # e.g. "Samsung Galaxy S24" -> False; "BPL medical ECG" -> True
        return False
    return None


async def is_medical_query(query: str, settings: Settings) -> bool:
    """Validate whether a search query is for a hospital or medical procurement product."""
    fast = _fast_classify(query)
    if fast is not None:
        return fast

    if not get_llm_targets(settings):
        # Without an LLM available to disambiguate unknown terms, require medical context.
        return False

    try:
        completion = await chat_completion_with_fallback(
            settings=settings,
            task_name="medical_guard",
            temperature=0,
            max_tokens=10,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You classify search queries for a hospital medical procurement portal. "
                        "Reply ONLY with MEDICAL or NON_MEDICAL. "
                        "MEDICAL = medical devices, diagnostic instruments, surgical tools, hospital furniture, "
                        "medical consumables, lab equipment, pharmacy/clinical supplies. "
                        "NON_MEDICAL = consumer electronics (phones, laptops, TVs), fashion, food, vehicles, general retail."
                    ),
                },
                {"role": "user", "content": query.strip()},
            ],
        )
        verdict = (completion.choices[0].message.content or "").strip().upper()
        return verdict.startswith("MEDICAL")
    except Exception:
        return False


def filter_medical_items(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Drop any returned item whose title/subtitle clearly belongs to a non-medical product."""
    kept: list[dict[str, Any]] = []
    for item in items:
        combined = f"{item.get('name', '')} {item.get('subtitle', '')}".strip()
        if _fast_classify(combined) is False:
            continue
        kept.append(item)
    return kept
