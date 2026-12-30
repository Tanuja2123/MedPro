"""API integration tests for MedProcure Copilot chat endpoints (user-scoped)."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.routers.chat import get_chat_store
from backend.services.chat_store import ChatStore

ALICE = {"X-User-Email": "alice@hospital.org"}
BOB = {"X-User-Email": "bob@hospital.org"}


def _build_test_client(tmp_path):
    app = create_app()
    test_store = ChatStore(sqlite_path=str(tmp_path / "api_chat.db"))
    app.dependency_overrides[get_chat_store] = lambda: test_store
    return TestClient(app)


def test_health_endpoint(tmp_path):
    client = _build_test_client(tmp_path)
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_chat_requires_user_email_header(tmp_path):
    client = _build_test_client(tmp_path)
    assert client.get("/api/chats").status_code == 401
    assert client.post("/api/chat", json={"message": "hello"}).status_code == 401


def test_chat_flow_is_isolated_per_user(tmp_path):
    client = _build_test_client(tmp_path)
    mocked_copilot = {
        "reply": "Matronix SL-20 C3 offers the best value at ₹53,760.",
        "cards": [{"name": "Matronix SL-20 C3", "supplier": "Matronix India Corp", "price_inr": 53760}],
        "sources": ["IndiaMART"],
        "followups": ["Compare with Labomed SLX 40"],
    }

    with patch("backend.routers.chat.run_copilot_turn", new=AsyncMock(return_value=mocked_copilot)):
        resp = client.post("/api/chat", headers=ALICE, json={"message": "Find 3-step Slit Lamps"})

    assert resp.status_code == 200
    sid = resp.json()["session_id"]

    assert len(client.get("/api/chats", headers=ALICE).json()) == 1
    assert client.get("/api/chats", headers=BOB).json() == []
    assert client.get(f"/api/chats/{sid}", headers=BOB).status_code == 404
    assert client.get(f"/api/chats/{sid}", headers=ALICE).status_code == 200
