"""API and PDF extraction tests for /api/purchases, invoice upload, and PDF viewing."""

from unittest.mock import AsyncMock, patch

import pymupdf
from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app
from backend.routers.purchases import get_invoice_storage, get_purchase_store
from backend.services.invoice_parser import extract_pdf_text, render_pdf_pages_b64
from backend.services.invoice_storage import InvoiceStorage
from backend.services.purchase_store import PurchaseStore

ALICE = {"X-User-Email": "alice@hospital.org"}
BOB = {"X-User-Email": "bob@hospital.org"}


def _make_sample_invoice_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _build_client(tmp_path):
    app = create_app()
    store = PurchaseStore(sqlite_path=str(tmp_path / "purchases.db"))
    test_settings = Settings(
        maq_llm_base_url="https://example.com/v1",
        maq_llm_api_key="test-key",
        maq_llm_model="qwen-3.8-27b",
        database_url="",
        chat_db_path=str(tmp_path / "purchases.db"),
        cors_origins=["*"],
        supabase_url="",
        supabase_service_role_key="",
        supabase_storage_bucket="invoices",
        local_invoice_dir=str(tmp_path / "invoices"),
    )
    storage = InvoiceStorage(test_settings)
    app.dependency_overrides[get_purchase_store] = lambda: store
    app.dependency_overrides[get_invoice_storage] = lambda: storage
    return TestClient(app)


def test_extract_pdf_text_normalizes_rupee_and_br():
    pdf_bytes = _make_sample_invoice_pdf(
        "TAX INVOICE TEST-INV-372045678\n"
        "Omron Blood Pressure Monitor<br/>(Model: HEM-7120) \u25a02,542.37 18% IGST \u25a0457.63 \u25a03,000.00"
    )
    text = extract_pdf_text(pdf_bytes)
    assert "TEST-INV-372045678" in text
    assert "<br/>" not in text
    assert "₹2,542.37" in text


def test_upload_invoice_and_view_pdf_isolated_per_user(tmp_path):
    client = _build_client(tmp_path)
    pdf_bytes = _make_sample_invoice_pdf("Invoice TEST-INV-372045678 Omron HEM-7120 3000")
    mocked_parsed = {
        "invoice_number": "TEST-INV-372045678",
        "order_number": "TEST-171-7085400",
        "supplier": "Amazon",
        "sold_by": "Medical Equipment Test Store",
        "supplier_gstin": "29TEST00000T1Z0",
        "supplier_pan": "TESTX1234X",
        "purchase_date": "24.11.2026",
        "payment_mode": "UPI (TEST)",
        "payment_txn_id": "TEST-UPI-1F3A7D8E9C2B4E5F",
        "place_of_supply": "Uttar Pradesh",
        "items": [
            {
                "product_name": "Omron Blood Pressure Monitor (Model: HEM-7120)",
                "quantity": 1,
                "unit_price_inr": 2542.37,
                "tax_rate_pct": 18.0,
                "tax_type": "IGST",
                "tax_amount_inr": 457.63,
                "total_inr": 3000.0,
            }
        ],
    }

    with patch(
        "backend.routers.purchases.parse_invoice_with_llm",
        new=AsyncMock(return_value=mocked_parsed),
    ):
        resp = client.post(
            "/api/purchases/upload-invoice",
            headers=ALICE,
            files={"file": ("sample_bill.pdf", pdf_bytes, "application/pdf")},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["invoice_number"] == "TEST-INV-372045678"
    assert body["supplier"] == "Amazon"
    assert body["sold_by"] == "Medical Equipment Test Store"
    assert body["items"][0]["sold_by"] == "Medical Equipment Test Store"
    assert body["items"][0]["has_pdf"] is True
    assert body["items"][0]["tax_amount_inr"] == 457.63
    pid = body["items"][0]["id"]

    # Alice can view her uploaded PDF; Bob gets 404
    pdf_resp = client.get(f"/api/purchases/{pid}/pdf", headers=ALICE)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert client.get(f"/api/purchases/{pid}/pdf", headers=BOB).status_code == 404


def _make_image_only_pdf(text: str) -> bytes:
    """Create a PDF containing only a rasterized image (zero selectable text layer)."""
    src = pymupdf.open()
    src_page = src.new_page()
    src_page.insert_text((72, 72), text)
    png_bytes = src_page.get_pixmap(dpi=100).tobytes("png")
    src.close()

    img_doc = pymupdf.open()
    img_page = img_doc.new_page()
    img_page.insert_image(img_page.rect, stream=png_bytes)
    pdf_bytes = img_doc.tobytes()
    img_doc.close()
    return pdf_bytes


def test_upload_scanned_image_only_pdf_uses_vision_fallback(tmp_path):
    client = _build_client(tmp_path)
    pdf_bytes = _make_image_only_pdf("TAX INVOICE SCANNED-001 Stethoscope 1200")

    pages_b64 = render_pdf_pages_b64(pdf_bytes)
    assert len(pages_b64) == 1

    mocked_parsed = {
        "invoice_number": "SCANNED-001",
        "order_number": "ORD-SCAN-1",
        "supplier": "Scanned Medical Supplies",
        "supplier_gstin": "29ABCDE1234F1Z5",
        "supplier_pan": "ABCDE1234F",
        "purchase_date": "02.12.2026",
        "payment_mode": "UPI",
        "payment_txn_id": "TXN-SCAN-1",
        "place_of_supply": "Karnataka",
        "items": [
            {
                "product_name": "Littmann Classic III Stethoscope",
                "quantity": 1,
                "unit_price_inr": 1016.95,
                "tax_rate_pct": 18.0,
                "tax_type": "IGST",
                "tax_amount_inr": 183.05,
                "total_inr": 1200.0,
            }
        ],
    }

    vision_mock = AsyncMock(return_value=mocked_parsed)
    with patch("backend.routers.purchases.parse_invoice_from_pdf_images", new=vision_mock):
        resp = client.post(
            "/api/purchases/upload-invoice",
            headers=ALICE,
            files={"file": ("scanned_bill.pdf", pdf_bytes, "application/pdf")},
        )

    assert resp.status_code == 200
    vision_mock.assert_awaited_once()
    body = resp.json()
    assert body["invoice_number"] == "SCANNED-001"
    assert body["items"][0]["product_name"] == "Littmann Classic III Stethoscope"
    assert body["items"][0]["has_pdf"] is True


def test_get_similar_purchases_matches_topic_and_isolates_user(tmp_path):
    client = _build_client(tmp_path)
    client.post(
        "/api/purchases",
        headers=ALICE,
        json={
            "product_name": "Omron Blood Pressure Monitor (Model: HEM-7120)",
            "supplier": "Amazon",
            "total_inr": 1849.0,
        },
    )
    client.post(
        "/api/purchases",
        headers=ALICE,
        json={
            "product_name": "BELLAVITA CEO Perfume",
            "supplier": "Amazon",
            "total_inr": 183.33,
        },
    )
    client.post(
        "/api/purchases",
        headers=BOB,
        json={
            "product_name": "Omron HEM 7120 BP Monitor",
            "supplier": "Amazon",
            "total_inr": 1799.0,
        },
    )

    resp = client.get(
        "/api/purchases/similar",
        params={"product_name": "Omron HEM 7120 Fully Automatic Digital Blood Pressure Monitor"},
        headers=ALICE,
    )
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) == 1
    assert items[0]["product_name"] == "Omron Blood Pressure Monitor (Model: HEM-7120)"
    assert items[0]["user_email"] == "alice@hospital.org"
