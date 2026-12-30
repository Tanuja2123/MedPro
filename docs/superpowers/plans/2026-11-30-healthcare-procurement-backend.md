# Healthcare Procurement Intelligence — Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-ready FastAPI + Microsoft Agent Framework backend that powers all 7 Healthcare Procurement Intelligence capabilities and serves the 6 UI views (`New Chat`, `Explore`, `Comparisons`, `Suppliers & Market`, `Favourites`, `Purchases`).

**Architecture:** FastAPI exposes REST endpoints for chat, catalog, comparisons, suppliers/market trends, favourites, and purchase/spend optimization backed by SQLAlchemy (SQLite locally, PostgreSQL-ready via `DATABASE_URL`). A Microsoft Agent Framework `Agent` (`OpenAIChatCompletionClient` + `@tool` functions) orchestrates live Azure Web Search/read, database catalog lookups, price benchmarking, and cost-optimization audits.

**Tech Stack:** Python 3.13 (`.venv`), FastAPI `0.162+`, Uvicorn, SQLAlchemy `2.1+`, Pydantic `2.x`, Microsoft Agent Framework (`agent-framework==1.26.0`, `agent-framework-openai==1.18.2`), Azure OpenAI Web Search (`web_search_preview`), `pytest` + `httpx`.

**Reference Prototype & Mockup:**
- Prototype agent: `scripts/procurement_agent.py`
- UI contract: `Mockup/index.html`

## Global Constraints
- All LLM credentials (`MAQ_LLM_BASE_URL`, `MAQ_LLM_API_KEY`, `MAQ_LLM_MODEL`) MUST be read from environment variables (never hardcoded in committed source).
- Azure Web Search calls MUST handle rate-limits, timeouts, and blocked responses gracefully without crashing the agent loop.
- Every currency calculation uses INR (`float`/`Decimal` rounded to 2 decimals) and stores benchmark/MRP prices to compute verified savings.
- All endpoints return clean JSON matching the cards/tables in `Mockup/index.html`.

## Review Focus
- Blocked supplier page reads (e.g., Amazon.in / IndiaMART) — `read_product_page` must return a structured error dict so the LLM falls back to search snippets.
- Duplicate saves (`Favourites`, `Suppliers`, `Comparisons`) — endpoints must be idempotent (no duplicate rows on repeated clicks).
- Benchmark math when only 1 offer exists — variance/median must not divide by zero.
- Missing `MAQ_LLM_API_KEY` at startup — `/health` still responds `200`, while `/api/chat` returns a clear `503` configuration error.

---

## File Structure

```text
backend/
├── __init__.py
├── config.py                     # Env settings (Azure LLM, SLM fallback, DB)
├── db.py                         # SQLAlchemy engine, SessionLocal, Base
├── models.py                     # ORM tables for all 6 UI views + price history
├── schemas.py                    # Pydantic request/response schemas
├── seed.py                       # Initial hospital catalog & sample POs
├── main.py                       # FastAPI app, CORS, router mounting, /health
├── services/
│   ├── __init__.py
│   ├── azure_web_search.py       # Async Azure OpenAI Web Search client
│   ├── llm_client.py             # Azure LLM primary + SLM fallback client
│   └── benchmark_service.py      # Median/spread math & overpriced PO audit
├── agent/
│   ├── __init__.py
│   ├── tools.py                  # @tool functions (search, read, benchmark, audit)
│   └── copilot.py                # Microsoft Agent Framework Agent runner
└── routers/
    ├── __init__.py
    ├── chat.py                   # POST /api/chat, GET /api/chats
    ├── catalog.py                # GET /api/products, POST /api/products/ingest
    ├── comparisons.py            # GET/POST/DELETE /api/comparisons
    ├── suppliers.py              # GET/POST/DELETE /api/suppliers, /api/market/trends
    ├── favourites.py             # GET/POST/DELETE /api/favourites
    └── purchases.py              # GET/POST /api/purchases, /api/purchases/audit
tests/
├── conftest.py
├── test_benchmark_service.py
├── test_api_workspace.py
└── test_api_chat.py
```

---

### Task 1: Project Config, Database & ORM Models

**Files:**
- Create: `backend/__init__.py`, `backend/config.py`, `backend/db.py`, `backend/models.py`, `backend/schemas.py`
- Test: `tests/conftest.py`, `tests/test_models.py`

- [ ] **Step 1: Install `pytest` in `.venv` if missing**
  Run: `uv pip install --python .venv\Scripts\python.exe pytest`
- [ ] **Step 2: Write `backend/config.py` and `backend/db.py`**
  - `Settings` class reading `DATABASE_URL` (default `sqlite:///./medprocure.db`), `MAQ_LLM_BASE_URL`, `MAQ_LLM_API_KEY`, `MAQ_LLM_MODEL` (`qwen-3.8-27b`).
  - SQLAlchemy `engine`, `SessionLocal`, `Base`, and `get_db()` dependency.
- [ ] **Step 3: Write `backend/models.py` & `backend/schemas.py`**
  - Tables: `Product`, `Supplier`, `ProductOffer`, `ChatSession`, `ChatMessage`, `SavedComparison`, `Favourite`, `PurchaseOrder`, `PriceHistory`.
- [ ] **Step 4: Write and run `tests/test_models.py`**
  - Verify tables create cleanly in an in-memory SQLite DB and basic CRUD works.
  - Run: `.venv\Scripts\python.exe -m pytest tests/test_models.py -v`

---

### Task 2: Azure Web Search & LLM Fallback Service (Live Internet & Product Intelligence)

**Files:**
- Create: `backend/services/__init__.py`, `backend/services/azure_web_search.py`, `backend/services/llm_client.py`

**Interfaces:**
- Produces: `search_products_with_azure_web_search(query, settings)`, `read_url_with_azure_web_search(url, settings)`, `run_agent_with_fallback(...)`, `chat_completion_with_fallback(...)`

- [x] **Step 1:** Implement `backend/services/azure_web_search.py` using Azure OpenAI Responses API `web_search_preview`.
- [x] **Step 2:** Implement `backend/services/llm_client.py` trying Azure LLM first with automatic SLM fallback and console logging.

---

### Task 3: Price Benchmarking & Cost Optimization Engine

**Files:**
- Create: `backend/services/benchmark_service.py`
- Test: `tests/test_benchmark_service.py`

**Interfaces:**
- Produces:
  - `compute_price_benchmark(prices: list[float]) -> dict` (`min`, `max`, `median`, `spread_pct`)
  - `classify_offer(price: float, median: float) -> dict` (`variance_pct`, `label`: `"Best Value" | "Market Avg" | "Overpriced"`)
  - `audit_purchase_orders(orders: list[PurchaseOrder], db: Session) -> list[dict]`

- [ ] **Step 1: Write failing tests in `tests/test_benchmark_service.py`**
  - Test multi-supplier spread, single-offer edge case (no zero division), and overpriced PO detection.
- [ ] **Step 2: Run test to verify it fails**
  Run: `.venv\Scripts\python.exe -m pytest tests/test_benchmark_service.py -v`
- [ ] **Step 3: Implement `backend/services/benchmark_service.py`**
- [ ] **Step 4: Run tests to verify pass**
  Run: `.venv\Scripts\python.exe -m pytest tests/test_benchmark_service.py -v`

---

### Task 4: Workspace REST APIs (`Explore`, `Comparisons`, `Suppliers & Market`, `Favourites`, `Purchases`)

**Files:**
- Create: `backend/seed.py`, `backend/main.py`, `backend/routers/__init__.py`, `backend/routers/catalog.py`, `backend/routers/comparisons.py`, `backend/routers/suppliers.py`, `backend/routers/favourites.py`, `backend/routers/purchases.py`
- Test: `tests/test_api_workspace.py`

**Endpoints:**
- `GET /health`
- `GET /api/products` (filter by `category`, `q`, `sort`) + `POST /api/products/ingest`
- `GET /api/comparisons`, `POST /api/comparisons`, `DELETE /api/comparisons/{id}`
- `GET /api/suppliers`, `POST /api/suppliers`, `DELETE /api/suppliers/{id}`, `GET /api/market/trends`
- `GET /api/favourites`, `POST /api/favourites`, `DELETE /api/favourites/{product_id}` (idempotent)
- `GET /api/purchases`, `POST /api/purchases` (auto-computes `saved_amount` vs benchmark/MRP), `GET /api/purchases/audit`

- [ ] **Step 1: Write failing API integration tests in `tests/test_api_workspace.py`** using FastAPI `TestClient`.
- [ ] **Step 2: Run tests to verify they fail.**
- [ ] **Step 3: Implement `seed.py`, routers, and `main.py`.**
- [ ] **Step 4: Run `pytest tests/test_api_workspace.py -v` to verify all endpoints pass.**

---

### Task 5: Microsoft Agent Framework Copilot (`New Chat` API + Tools)

**Files:**
- Create: `backend/agent/__init__.py`, `backend/agent/tools.py`, `backend/agent/copilot.py`, `backend/routers/chat.py`
- Modify: `backend/main.py` (mount `chat.router`)
- Test: `tests/test_api_chat.py`

**Interfaces:**
- Tools in `backend/agent/tools.py`:
  - `search_healthcare_products(query)` → live Azure Web Search
  - `read_product_page(url)` → live Azure Web Search page read
  - `query_hospital_catalog(keyword, category)` → local DB search + price benchmark
  - `audit_hospital_spend()` → flags overpriced POs and recurring savings
- Endpoints in `backend/routers/chat.py`:
  - `POST /api/chat` (`{ "session_id": ..., "message": "..." }`) → persists user & assistant messages, returns `{ "session_id", "reply", "cards", "sources" }`
  - `GET /api/chats`, `GET /api/chats/{session_id}`

- [ ] **Step 1: Write `tests/test_api_chat.py`** (mocking `Agent.run` for fast CI tests + optional live smoke test marker).
- [ ] **Step 2: Implement `backend/agent/tools.py`, `backend/agent/copilot.py`, and `backend/routers/chat.py`.**
- [ ] **Step 3: Run full test suite:**
  Run: `.venv\Scripts\python.exe -m pytest tests/ -v`
- [ ] **Step 4: Live server smoke test:**
  Start `uvicorn backend.main:app` and verify `/health`, `/api/products`, and a live `POST /api/chat` query.
