# Product Comparison Feature Plan (Option B)

**Goal:** Enable users to click `Add to Compare` on any product card, manage selections in a Floating Compare Bar, and trigger `POST /api/compare` to generate and persist a structured spec/price comparison matrix + AI recommendation in Supabase PostgreSQL.

## Tasks
1. **Schema & `ComparisonStore` (`backend/schemas.py`, `backend/services/comparison_store.py`):**
   - `CompareRequest` (enforces `min_length=2, max_length=4`), `ComparisonRow`, `ComparisonResult`.
   - `ComparisonStore` supporting Supabase PostgreSQL (`public.saved_comparisons`) and SQLite fallback, auto-creating the table on init.
2. **AI Comparison Agent (`backend/agent/compare_agent.py`):**
   - Uses Microsoft Agent Framework (`Agent` + `OpenAIChatCompletionClient`) to align attributes (Price, Supplier, Rating, Key Specs, Warranty/Delivery) into a structured JSON matrix + winner recommendation.
3. **Comparison API Router (`backend/routers/comparisons.py`, `backend/main.py`):**
   - `POST /api/compare`, `GET /api/comparisons`, `DELETE /api/comparisons/{id}`.
4. **Floating Compare Bar UI (`Mockup/index.html`):**
   - `+ Compare` button on cards, floating bottom tray with `Compare Now (N)`, live call to `POST /api/compare` (with standalone fallback if backend is offline), and aligned matrix view in **Comparisons**.
5. **Testing & Graph Update (`tests/test_comparison_store.py`, `tests/test_api_compare.py`):**
   - Verify store CRUD, `< 2` item validation, `POST /api/compare`, `GET /api/comparisons`, `DELETE /api/comparisons/{id}`, and `graphify update .`.
