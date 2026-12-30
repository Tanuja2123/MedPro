"""Unit tests for ChatStore (SQLite fallback mode, user-scoped)."""

from backend.services.chat_store import ChatStore


def test_create_session_and_messages_scoped_by_user(tmp_path):
    store = ChatStore(sqlite_path=str(tmp_path / "test_chat.db"))
    alice_session = store.create_session("Slit Lamp OPD", user_email="alice@hospital.org")
    bob_session = store.create_session("BP Monitors", user_email="bob@hospital.org")

    store.add_message(alice_session["id"], "user", "Find 3-step Slit Lamps")
    store.add_message(
        alice_session["id"],
        "assistant",
        "Here are top options.",
        cards=[{"name": "Matronix SL-20 C3", "price_inr": 53760}],
        sources=["https://www.indiamart.com"],
        followups=["Check 2-year warranty models"],
    )

    alice_sessions = store.list_sessions(user_email="alice@hospital.org")
    assert len(alice_sessions) == 1
    assert alice_sessions[0]["id"] == alice_session["id"]

    # Bob cannot see Alice's session
    assert store.get_session(alice_session["id"], user_email="bob@hospital.org") is None
    assert len(store.list_sessions(user_email="bob@hospital.org")) == 1
    assert store.list_sessions(user_email="bob@hospital.org")[0]["id"] == bob_session["id"]

    messages = store.get_messages(alice_session["id"])
    assert len(messages) == 2
    assert messages[1]["cards"][0]["name"] == "Matronix SL-20 C3"
