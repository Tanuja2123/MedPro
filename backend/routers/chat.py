"""Chat API endpoints powering the M365 Copilot `New Chat` experience (scoped by `user_email`)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.agent.copilot import run_copilot_turn
from backend.config import Settings, get_settings
from backend.deps import get_current_user_email
from backend.schemas import ChatMessageOut, ChatRequest, ChatResponse, ChatSessionDetail, ChatSessionSummary
from backend.services.chat_store import ChatStore

router = APIRouter(prefix="/api", tags=["chat"])


def get_chat_store(settings: Settings = Depends(get_settings)) -> ChatStore:
    return ChatStore(database_url=settings.database_url, sqlite_path=settings.chat_db_path)


@router.get("/chats", response_model=list[ChatSessionSummary])
def list_chats(
    user_email: str = Depends(get_current_user_email),
    store: ChatStore = Depends(get_chat_store),
) -> list[ChatSessionSummary]:
    return [ChatSessionSummary(**row) for row in store.list_sessions(user_email=user_email)]


@router.get("/chats/{session_id}", response_model=ChatSessionDetail)
def get_chat_detail(
    session_id: str,
    user_email: str = Depends(get_current_user_email),
    store: ChatStore = Depends(get_chat_store),
) -> ChatSessionDetail:
    session = store.get_session(session_id, user_email=user_email)
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    messages = [ChatMessageOut(**m) for m in store.get_messages(session_id)]
    return ChatSessionDetail(session=ChatSessionSummary(**session), messages=messages)


@router.post("/chat", response_model=ChatResponse)
async def post_chat(
    req: ChatRequest,
    user_email: str = Depends(get_current_user_email),
    settings: Settings = Depends(get_settings),
    store: ChatStore = Depends(get_chat_store),
) -> ChatResponse:
    if req.session_id:
        session = store.get_session(req.session_id, user_email=user_email)
        if not session:
            raise HTTPException(status_code=404, detail="Chat session not found")
        history = store.get_messages(req.session_id)
    else:
        title = req.message.strip()[:56]
        session = store.create_session(title=title, user_email=user_email)
        history = []

    store.add_message(session["id"], "user", req.message)

    try:
        result = await run_copilot_turn(message=req.message, history=history, settings=settings)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    store.add_message(
        session["id"],
        "assistant",
        result["reply"],
        cards=result["cards"],
        sources=result["sources"],
        followups=result["followups"],
    )

    return ChatResponse(
        session_id=session["id"],
        title=session["title"],
        reply=result["reply"],
        cards=result["cards"],
        sources=result["sources"],
        followups=result["followups"],
    )
