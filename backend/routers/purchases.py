"""Purchases & Invoice Upload API (`GET /api/purchases`, `POST /api/purchases/upload-invoice`, `GET /api/purchases/{id}/pdf`)."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile

from backend.config import Settings, get_settings
from backend.deps import get_current_user_email
from backend.schemas import InvoiceUploadResponse, PurchaseCreate, PurchaseOut
from backend.services.invoice_parser import (
    NoSelectableTextError,
    extract_pdf_text,
    parse_invoice_from_pdf_images,
    parse_invoice_with_llm,
)
from backend.services.invoice_storage import InvoiceStorage
from backend.services.purchase_matcher import find_similar_purchases
from backend.services.purchase_store import PurchaseStore

router = APIRouter(prefix="/api", tags=["purchases"])


def get_purchase_store(settings: Settings = Depends(get_settings)) -> PurchaseStore:
    return PurchaseStore(database_url=settings.database_url, sqlite_path=settings.chat_db_path)


def get_invoice_storage(settings: Settings = Depends(get_settings)) -> InvoiceStorage:
    return InvoiceStorage(settings)


@router.get("/purchases", response_model=list[PurchaseOut])
def list_purchases(
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
) -> list[PurchaseOut]:
    return [PurchaseOut(**row) for row in store.list_purchases(user_email=user_email)]


@router.get("/purchases/drafts", response_model=list[PurchaseOut])
def list_draft_orders(
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
) -> list[PurchaseOut]:
    return [PurchaseOut(**row) for row in store.list_draft_orders(user_email=user_email)]


@router.post("/purchases/drafts", response_model=PurchaseOut)
def save_draft_order(
    req: PurchaseCreate,
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
) -> PurchaseOut:
    total = req.total_inr if req.total_inr > 0 else req.unit_price_inr
    saved = store.upsert_draft_order(
        user_email=user_email,
        product_name=req.product_name,
        supplier=req.supplier,
        unit_price_inr=req.unit_price_inr,
        total_inr=total,
        purchase_date=req.purchase_date,
        product_url=req.product_url,
    )
    return PurchaseOut(**saved)


@router.get("/purchases/similar", response_model=list[PurchaseOut])
def list_similar_purchases(
    product_name: str = Query(..., min_length=1, max_length=300),
    limit: int = Query(default=6, ge=1, le=20),
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
) -> list[PurchaseOut]:
    all_rows = store.list_purchases(user_email=user_email, limit=500)
    matched = find_similar_purchases(product_name, all_rows, limit=limit)
    return [PurchaseOut(**row) for row in matched]


@router.post("/purchases", response_model=PurchaseOut)
def create_purchase(
    req: PurchaseCreate,
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
) -> PurchaseOut:
    total = req.total_inr if req.total_inr > 0 else round(req.unit_price_inr * req.quantity + req.tax_amount_inr, 2)
    saved = store.add_purchase(
        user_email=user_email,
        product_name=req.product_name,
        supplier=req.supplier,
        sold_by=req.sold_by or req.supplier,
        supplier_gstin=req.supplier_gstin,
        supplier_pan=req.supplier_pan,
        quantity=req.quantity,
        unit_price_inr=req.unit_price_inr,
        tax_rate_pct=req.tax_rate_pct,
        tax_type=req.tax_type,
        tax_amount_inr=req.tax_amount_inr,
        total_inr=total,
        invoice_number=req.invoice_number,
        order_number=req.order_number,
        purchase_date=req.purchase_date,
        payment_mode=req.payment_mode,
        payment_txn_id=req.payment_txn_id,
        place_of_supply=req.place_of_supply,
        product_url=req.product_url,
        source_type=req.source_type,
    )
    return PurchaseOut(**saved)


@router.post("/purchases/upload-invoice", response_model=InvoiceUploadResponse)
async def upload_invoice(
    file: UploadFile = File(...),
    user_email: str = Depends(get_current_user_email),
    settings: Settings = Depends(get_settings),
    store: PurchaseStore = Depends(get_purchase_store),
    storage: InvoiceStorage = Depends(get_invoice_storage),
) -> InvoiceUploadResponse:
    orig_name = Path(file.filename or "invoice.pdf").name
    if not orig_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF invoice files are supported.")

    file_bytes = await file.read()
    try:
        try:
            raw_text = extract_pdf_text(file_bytes)
            extracted = await parse_invoice_with_llm(raw_text, settings)
        except NoSelectableTextError:
            extracted = await parse_invoice_from_pdf_images(file_bytes, settings)
        storage_ref = await storage.upload_pdf(
            user_email=user_email,
            filename=orig_name,
            file_bytes=file_bytes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    saved_items: list[PurchaseOut] = []
    grand_total = 0.0
    for item in extracted["items"]:
        grand_total += item["total_inr"]
        saved = store.add_purchase(
            user_email=user_email,
            product_name=item["product_name"],
            supplier=extracted["supplier"],
            sold_by=item.get("sold_by") or extracted.get("sold_by") or extracted["supplier"],
            supplier_gstin=item.get("supplier_gstin") or extracted.get("supplier_gstin", ""),
            supplier_pan=item.get("supplier_pan") or extracted.get("supplier_pan", ""),
            quantity=item["quantity"],
            unit_price_inr=item["unit_price_inr"],
            tax_rate_pct=item.get("tax_rate_pct", 0.0),
            tax_type=item.get("tax_type", ""),
            tax_amount_inr=item.get("tax_amount_inr", 0.0),
            total_inr=item["total_inr"],
            invoice_number=item.get("invoice_number") or extracted["invoice_number"],
            order_number=extracted.get("order_number", ""),
            purchase_date=extracted["purchase_date"],
            payment_mode=extracted.get("payment_mode", ""),
            payment_txn_id=extracted.get("payment_txn_id", ""),
            place_of_supply=extracted.get("place_of_supply", ""),
            file_path=storage_ref,
            file_name=orig_name,
            source_type="invoice",
        )
        saved_items.append(PurchaseOut(**saved))

    return InvoiceUploadResponse(
        invoice_number=extracted["invoice_number"],
        order_number=extracted.get("order_number", ""),
        supplier=extracted["supplier"],
        sold_by=extracted.get("sold_by", ""),
        supplier_gstin=extracted.get("supplier_gstin", ""),
        purchase_date=extracted["purchase_date"],
        payment_mode=extracted.get("payment_mode", ""),
        total_inr=round(grand_total, 2),
        items=saved_items,
    )


@router.get("/purchases/{purchase_id}/pdf")
async def view_purchase_pdf(
    purchase_id: str,
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
    storage: InvoiceStorage = Depends(get_invoice_storage),
) -> Response:
    purchase = store.get_purchase(purchase_id, user_email=user_email)
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")
    try:
        pdf_bytes = await storage.download_pdf(purchase.get("file_path", ""))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    safe_name = Path(purchase.get("file_name") or "invoice.pdf").name
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{safe_name}"'},
    )


@router.delete("/purchases/{purchase_id}")
def delete_purchase(
    purchase_id: str,
    user_email: str = Depends(get_current_user_email),
    store: PurchaseStore = Depends(get_purchase_store),
) -> dict[str, bool]:
    if not store.delete_purchase(purchase_id, user_email=user_email):
        raise HTTPException(status_code=404, detail="Purchase not found")
    return {"deleted": True}
