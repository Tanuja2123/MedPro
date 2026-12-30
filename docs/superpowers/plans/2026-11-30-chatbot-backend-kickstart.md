# MedProcure Copilot — Chatbot Backend Kickstart Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a lean, working FastAPI + Microsoft Agent Framework backend solely for the **New Chat** M365 Copilot experience (chat turns, recent chat history, live Azure Web Search/read, and structured product cards for the UI).

**Architecture:** FastAPI serves `POST /api/chat`, `GET /api/chats`, and `GET /api/chats/{session_id}` backed by lightweight SQLite conversation storage. Each chat turn invokes a Microsoft Agent Framework `Agent` (`OpenAIChatCompletionClient` + `@tool` wrappers around Azure Web Search) and returns both natural-language prose and structured product cards/sources matching `Mockup/index.html`.

**Tech Stack:** Python 3.13 (`.venv`), FastAPI `0.162+`, Uvicorn, Pydantic `2.x`, SQLite (`sqlite3`), Microsoft Agent Framework (`agent-framework==1.26.0`, `agent-framework-openai==1.18.2`), Azure OpenAI Web Search (`web_search_preview`), `pytest` + `httpx`.

**Reference Prototype & UI:**
- Prototype: `scripts/procurement_agent.py`
- UI Contract: `Mockup/index.html` (`New Chat` view)

## Global Constraints
- LLM settings (`MAQ_LLM_BASE_URL`, `MAQ_LLM_API_KEY`, `MAQ_LLM_MODEL`) come from environment variables (with `.env` support).
- Azure Web Search rate-limits or blocked page reads (e.g., `503` on Amazon.in / IndiaMART) must return a structured error dict so the agent falls back to search snippets without failing the request.
- Keep scope strictly to the **Chatbot experience** (`New Chat` + `Chats` history); defer Explore, Comparisons, Suppliers, Favourites, and Purchases APIs to Phase 2.

---

## File Structure

```text
backend/
├── __init__.py
├── config.py                     # Env settings (LLM, DB path, CORS origins)
├── schemas.py                    # ChatRequest, ChatResponse, ProductCard, ChatSession
├── main.py                       # FastAPI app, CORS, /health, chat router
├── services/
│   ├── __init__.py
│   ├── azure_web_search.py       # Async Azure OpenAI Web Search & page read
│   ├── llm_client.py             # Azure LLM primary + SLM fallback client
│   └── chat_store.py             # SQLite persistence for chat sessions & messages
├── agent/
│   ├── __init__.py
│   ├── tools.py                  # @tool functions wrapping Azure Web Search
│   └── copilot.py                # Microsoft Agent Framework Agent + card extraction
└── routers/
    ├── __init__.py
    └── chat.py                   # POST /api/chat, GET /api/chats, GET /api/chats/{id}
tests/
├── test_chat_store.py
└── test_api_chat.py
```

---

### Task 1: App Config, Pydantic Schemas & SQLite Chat Store

**Files:**
- Create: `backend/__init__.py`, `backend/config.py`, `backend/schemas.py`, `backend/services/__init__.py`, `backend/services/chat_store.py`
- Test: `tests/test_chat_store.py`

**Interfaces:**
- Produces:
  - `Settings` (`maq_llm_base_url`, `maq_llm_api_key`, `maq_llm_model`, `chat_db_path`)
  - `ChatRequest(session_id: str | None, message: str)`
  - `ProductCard(name, subtitle, supplier, price, mrp, discount_pct, rating, reviews, eta, url, tag)`
  - `ChatResponse(session_id: str, title: str, reply: str, cards: list[ProductCard], sources: list[str], followups: list[str])`
  - `ChatStore`: `create_session(title) -> str`, `add_message(session_id, role, content, cards, sources)`, `list_sessions() -> list[dict]`, `get_messages(session_id) -> list[dict]`

- [ ] **Step 1:** Install `pytest` in `.venv` (`uv pip install --python .venv\Scripts\python.exe pytest`).
- [ ] **Step 2:** Write `tests/test_chat_store.py` testing session creation, message persistence, and listing recent chats.
- [ ] **Step 3:** Implement `backend/config.py`, `backend/schemas.py`, and `backend/services/chat_store.py`.
- [ ] **Step 4:** Run `.venv\Scripts\python.exe -m pytest tests/test_chat_store.py -v` and confirm pass.

---

### Task 2: Azure Web Search & LLM Fallback Service

**Files:**
- Create: `backend/services/azure_web_search.py`, `backend/services/llm_client.py`

**Interfaces:**
- Produces: `search_products_with_azure_web_search(query, settings)`, `read_url_with_azure_web_search(url, settings)`, `run_agent_with_fallback(...)`, `chat_completion_with_fallback(...)`

- [x] Implement `backend/services/azure_web_search.py` using Azure OpenAI Responses API `web_search_preview`.
- [x] Implement `backend/services/llm_client.py` trying Azure LLM first with automatic SLM fallback and console logging.

---

### Task 3: Microsoft Agent Framework Copilot (`tools.py` + `copilot.py`)

**Files:**
- Create: `backend/agent/__init__.py`, `backend/agent/tools.py`, `backend/agent/copilot.py`

**Interfaces:**
- Consumes: `search_web_products`, `read_web_page`
- Produces: `run_copilot_turn(message: str, history: list[dict]) -> ChatResponse`

- [ ] **Step 1:** Implement `@tool` functions in `backend/agent/tools.py` (`search_healthcare_products`, `read_product_page`).
- [ ] **Step 2:** Implement `backend/agent/copilot.py` using `OpenAIChatCompletionClient` + `Agent` (`MedProcureCopilot`), passing recent conversation context and returning structured `reply`, `cards`, `sources`, and `followups`.

---

### Task 4: FastAPI Server & Chat Endpoints (`POST /api/chat`, `GET /api/chats`)

**Files:**
- Create: `backend/routers/__init__.py`, `backend/routers/chat.py`, `backend/main.py`
- Test: `tests/test_api_chat.py`

**Endpoints:**
- `GET /health` → `{"status": "ok"}`
- `POST /api/chat` → accepts `ChatRequest`, creates/reuses `session_id`, calls `run_copilot_turn`, saves messages to `ChatStore`, returns `ChatResponse`
- `GET /api/chats` → returns recent chat sessions for the left rail
- `GET /api/chats/{session_id}` → returns full message history for a thread

- [ ] **Step 1:** Write `tests/test_api_chat.py` using FastAPI `TestClient` (with mocked `run_copilot_turn` for fast tests).
- [ ] **Step 2:** Implement `backend/routers/chat.py` and `backend/main.py` (with CORS enabled so `Mockup/index.html` can call it directly).
- [ ] **Step 3:** Run full test suite: `.venv\Scripts\python.exe -m pytest tests/ -v`.
- [ ] **Step 4:** Start `uvicorn backend.main:app` and verify `/health` + a live `POST /api/chat` hospital query end-to-end.
