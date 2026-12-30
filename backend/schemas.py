"""Pydantic contracts for the MedProcure Copilot Chatbot and Comparison APIs."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ProductCard(BaseModel):
    name: str
    subtitle: str = ""
    supplier: str = ""
    price_inr: float | None = None
    mrp_inr: float | None = None
    discount_pct: int | None = None
    rating: float | None = None
    reviews: int | None = None
    eta: str = ""
    url: str = ""
    tag: str = ""


class ChatRequest(BaseModel):
    session_id: str | None = Field(default=None, description="Existing chat session UUID, or null to start a new chat.")
    message: str = Field(..., min_length=1, max_length=4000)


class ChatResponse(BaseModel):
    session_id: str
    title: str
    reply: str
    cards: list[ProductCard] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
    followups: list[str] = Field(default_factory=list)


class ChatSessionSummary(BaseModel):
    id: str
    title: str
    created_at: str
    updated_at: str


class ChatMessageOut(BaseModel):
    id: str
    session_id: str
    role: str
    content: str
    cards: list[ProductCard] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
    followups: list[str] = Field(default_factory=list)
    created_at: str


class ChatSessionDetail(BaseModel):
    session: ChatSessionSummary
    messages: list[ChatMessageOut]


class CompareRequest(BaseModel):
    title: str | None = Field(default=None, max_length=120)
    items: list[ProductCard] = Field(..., min_length=2, max_length=4)


class ComparisonRow(BaseModel):
    attribute: str
    values: list[str]


class ComparisonResult(BaseModel):
    id: str
    title: str
    items: list[ProductCard]
    matrix: list[ComparisonRow]
    winner_name: str
    recommendation: str
    potential_savings: str = ""
    created_at: str


class FavouriteCreate(BaseModel):
    product_key: str = Field(..., min_length=1, max_length=300)
    product: ProductCard


class FavouriteOut(BaseModel):
    id: str
    user_email: str
    product_key: str
    product: ProductCard
    created_at: str


class PurchaseCreate(BaseModel):
    product_name: str = Field(..., min_length=1, max_length=300)
    supplier: str = ""
    sold_by: str = ""
    supplier_gstin: str = ""
    supplier_pan: str = ""
    quantity: float = Field(default=1.0, gt=0)
    unit_price_inr: float = Field(default=0.0, ge=0)
    tax_rate_pct: float = Field(default=0.0, ge=0)
    tax_type: str = ""
    tax_amount_inr: float = Field(default=0.0, ge=0)
    total_inr: float = Field(default=0.0, ge=0)
    invoice_number: str = ""
    order_number: str = ""
    purchase_date: str = ""
    payment_mode: str = ""
    payment_txn_id: str = ""
    place_of_supply: str = ""
    product_url: str = ""
    source_type: str = "manual"


class PurchaseOut(BaseModel):
    id: str
    user_email: str
    product_name: str
    supplier: str
    sold_by: str = ""
    supplier_gstin: str = ""
    supplier_pan: str = ""
    quantity: float
    unit_price_inr: float
    tax_rate_pct: float = 0.0
    tax_type: str = ""
    tax_amount_inr: float = 0.0
    total_inr: float
    invoice_number: str
    order_number: str = ""
    purchase_date: str
    payment_mode: str = ""
    payment_txn_id: str = ""
    place_of_supply: str = ""
    file_name: str = ""
    has_pdf: bool = False
    product_url: str
    source_type: str
    created_at: str


class InvoiceUploadResponse(BaseModel):
    invoice_number: str
    order_number: str = ""
    supplier: str
    sold_by: str = ""
    supplier_gstin: str = ""
    purchase_date: str
    payment_mode: str = ""
    total_inr: float
    items: list[PurchaseOut]


class ExploreCategoryShelf(BaseModel):
    category: str
    products: list[dict[str, Any]]
    fetched_at: str = ""


class ExploreCatalogResponse(BaseModel):
    categories: list[ExploreCategoryShelf]


class ExploreSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=200)


class ExploreSearchResponse(BaseModel):
    query: str
    items: list[dict[str, Any]]


class StaticCatalogResponse(BaseModel):
    items: list[ProductCard] = Field(default_factory=list)
    count: int = 0


class PriceSummaryRequest(BaseModel):
    selected_product: ProductCard
    similar_options: list[ProductCard] = Field(default_factory=list)


class PriceSummaryResponse(BaseModel):
    recommended_product_name: str
    recommended_store: str = ""
    recommended_price_inr: float | None = None
    recommended_url: str = ""
    is_selected_product: bool = True
    headline: str
    reasons: list[str] = Field(default_factory=list)
