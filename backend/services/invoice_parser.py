"""Invoice & order-confirmation PDF parser using PyMuPDF + Microsoft Agent Framework (`qwen-3.8-27b`)."""

from __future__ import annotations

import base64
import json
import re
from typing import Any

import pymupdf
from openai import APITimeoutError

from backend.config import Settings
from backend.services.llm_client import chat_completion_with_fallback


class NoSelectableTextError(ValueError):
    """Raised when a PDF contains no embedded selectable text layer (e.g. scanned/image-only PDF)."""

INVOICE_INSTRUCTIONS = """
You are a healthcare procurement GST invoice parser for Indian hospitals.
Extract structured purchase line items and tax/order metadata from the provided invoice text.

Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "invoice_number": "string or empty",
  "order_number": "string or empty",
  "supplier": "Platform/marketplace name (e.g. Amazon, Flipkart, Medikabazaar, Apollo Pharmacy, Tata 1mg) or direct distributor name if not on a marketplace",
  "sold_by": "Legal seller / Sold By name on the invoice (e.g. R K WorldInfocom Pvt Ltd); if direct seller with no marketplace, same as supplier",
  "supplier_gstin": "GSTIN string or empty",
  "supplier_pan": "PAN string or empty",
  "purchase_date": "Invoice date string",
  "payment_mode": "e.g. UPI, Card, NEFT, COD",
  "payment_txn_id": "Transaction ID or empty",
  "place_of_supply": "State / place of supply or empty",
  "items": [
    {
      "product_name": "Clean product name and model without HTML tags",
      "sold_by": "Optional per-item Sold By if PDF has multiple sellers on different pages",
      "invoice_number": "Optional per-item invoice number if PDF has multiple invoices",
      "supplier_gstin": "Optional per-item GSTIN",
      "supplier_pan": "Optional per-item PAN",
      "quantity": 1,
      "unit_price_inr": 2542.37,
      "tax_rate_pct": 18,
      "tax_type": "IGST or CGST+SGST or GST",
      "tax_amount_inr": 457.63,
      "total_inr": 3000.00
    }
  ]
}
Rules:
- Convert all amounts to plain numbers in INR (note: '■' in PDF text represents '₹').
- Strip any HTML tags such as <br/> from product names.
- Exclude summary/total rows from `items`.
- `unit_price_inr` should be the pre-tax unit price when available; `total_inr` is the line-item total including tax.
""".strip()

_JSON_BLOCK = re.compile(r"\{.*\}", re.DOTALL)
_HTML_BR_RE = re.compile(r"<br\s*/?>", re.IGNORECASE)
_RUPEE_GLYPH_RE = re.compile(r"[\u25a0\ufffd\u00b7](?=\s*\d)")


def extract_pdf_text(file_bytes: bytes) -> str:
    """Extract and normalize selectable text from a PDF using PyMuPDF."""
    if not file_bytes:
        raise ValueError("Uploaded file is empty.")
    try:
        doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError(f"Could not read PDF file: {exc}") from exc

    pages_text: list[str] = []
    with doc:
        for idx, page in enumerate(doc, start=1):
            txt = (page.get_text("text") or "").strip()
            if txt:
                # Normalize missing Rupee glyph (■ / · / ) and inline <br/> tags
                txt = _RUPEE_GLYPH_RE.sub("₹", txt)
                txt = _HTML_BR_RE.sub(" ", txt)
                pages_text.append(f"--- Page {idx} ---\n{txt}")

    combined = "\n\n".join(pages_text).strip()
    if not combined:
        raise NoSelectableTextError("No selectable text found in PDF. Please upload a digital invoice PDF.")
    return combined[:12000]


def render_pdf_pages_b64(file_bytes: bytes, max_pages: int = 3, dpi: int = 200) -> list[str]:
    """Render up to `max_pages` PDF pages as base64-encoded PNG strings for vision LLM parsing."""
    if not file_bytes:
        raise ValueError("Uploaded file is empty.")
    try:
        doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError(f"Could not read PDF file: {exc}") from exc

    images_b64: list[str] = []
    with doc:
        for idx, page in enumerate(doc):
            if idx >= max_pages:
                break
            png_bytes = page.get_pixmap(dpi=dpi).tobytes("png")
            images_b64.append(base64.b64encode(png_bytes).decode("ascii"))

    if not images_b64:
        raise ValueError("Uploaded PDF contains no pages.")
    return images_b64


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        return max(0.0, float(val))
    except (TypeError, ValueError):
        return default


def _parse_and_normalize_invoice_json(raw_out: str) -> dict[str, Any]:
    """Parse and normalize the structured JSON returned by the invoice extraction model."""
    match = _JSON_BLOCK.search((raw_out or "").strip())
    if not match:
        raise ValueError("Could not parse structured invoice data from the uploaded PDF.")

    parsed = json.loads(match.group(0))
    top_supplier = str(parsed.get("supplier") or "").strip()
    top_sold_by = str(parsed.get("sold_by") or "").strip()
    if not top_sold_by and top_supplier:
        top_sold_by = top_supplier
    if not top_supplier and top_sold_by:
        top_supplier = top_sold_by

    raw_items = parsed.get("items") or []
    clean_items: list[dict[str, Any]] = []
    for item in raw_items:
        name = _HTML_BR_RE.sub(" ", str(item.get("product_name") or "")).strip()
        if not name:
            continue
        qty = max(1.0, _safe_float(item.get("quantity"), 1.0))
        tax_amt = _safe_float(item.get("tax_amount_inr"), 0.0)
        tax_rate = _safe_float(item.get("tax_rate_pct"), 0.0)
        total = _safe_float(item.get("total_inr"), 0.0)
        unit = _safe_float(item.get("unit_price_inr"), (total - tax_amt) / qty if total else 0.0)
        if total == 0.0 and unit > 0.0:
            total = round(unit * qty + tax_amt, 2)
        clean_items.append(
            {
                "product_name": name,
                "sold_by": str(item.get("sold_by") or "").strip() or top_sold_by,
                "invoice_number": str(item.get("invoice_number") or "").strip(),
                "supplier_gstin": str(item.get("supplier_gstin") or "").strip(),
                "supplier_pan": str(item.get("supplier_pan") or "").strip(),
                "quantity": qty,
                "unit_price_inr": round(unit, 2),
                "tax_rate_pct": round(tax_rate, 2),
                "tax_type": str(item.get("tax_type") or "").strip(),
                "tax_amount_inr": round(tax_amt, 2),
                "total_inr": round(total, 2),
            }
        )

    if not clean_items:
        raise ValueError("No purchasable product line items were detected in this invoice.")

    return {
        "invoice_number": str(parsed.get("invoice_number") or "").strip(),
        "order_number": str(parsed.get("order_number") or "").strip(),
        "supplier": top_supplier,
        "sold_by": top_sold_by,
        "supplier_gstin": str(parsed.get("supplier_gstin") or "").strip(),
        "supplier_pan": str(parsed.get("supplier_pan") or "").strip(),
        "purchase_date": str(parsed.get("purchase_date") or "").strip(),
        "payment_mode": str(parsed.get("payment_mode") or "").strip(),
        "payment_txn_id": str(parsed.get("payment_txn_id") or "").strip(),
        "place_of_supply": str(parsed.get("place_of_supply") or "").strip(),
        "items": clean_items,
    }


async def _call_invoice_llm(
    user_content: str | list[dict[str, Any]],
    settings: Settings,
) -> dict[str, Any]:
    """Call Azure LLM first (falling back to SLM) for structured JSON invoice extraction."""
    try:
        completion = await chat_completion_with_fallback(
            settings=settings,
            task_name="invoice_parser",
            temperature=0,
            max_tokens=1600,
            timeout=45.0,
            messages=[
                {"role": "system", "content": INVOICE_INSTRUCTIONS},
                {"role": "user", "content": user_content},
            ],
        )
    except APITimeoutError as exc:
        raise RuntimeError("Invoice AI parser timed out. Please try again.") from exc
    except Exception as exc:
        raise RuntimeError(f"Invoice AI parser failed: {exc}") from exc

    raw_out = (completion.choices[0].message.content or "") if completion.choices else ""
    return _parse_and_normalize_invoice_json(raw_out)


async def parse_invoice_with_llm(raw_text: str, settings: Settings) -> dict[str, Any]:
    """Extract structured line items from digital invoice text via `qwen-3.8-27b`."""
    return await _call_invoice_llm(
        f"Extract line items and GST/order details from this invoice:\n\n{raw_text}",
        settings,
    )


async def parse_invoice_from_pdf_images(file_bytes: bytes, settings: Settings) -> dict[str, Any]:
    """Fallback for scanned/image-only PDFs: render pages via PyMuPDF and extract via `qwen-3.8-27b` vision."""
    pages_b64 = render_pdf_pages_b64(file_bytes)
    image_parts = [
        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}}
        for b64 in pages_b64
    ]
    return await _call_invoice_llm(
        [
            {
                "type": "text",
                "text": "Extract line items and GST/order details from this invoice image:",
            },
            *image_parts,
        ],
        settings,
    )
