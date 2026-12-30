"""Unit tests for Azure-first LLM with SLM fallback and console model logging."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from backend.config import Settings
from backend.services.llm_client import chat_completion_with_fallback, run_agent_with_fallback


def _make_settings() -> Settings:
    return Settings(
        maq_llm_base_url="https://slm.example.com/v1",
        maq_llm_api_key="slm-key",
        maq_llm_model="qwen-3.8-27b",
        database_url="",
        chat_db_path=":memory:",
        cors_origins=["*"],
        supabase_url="",
        supabase_service_role_key="",
        supabase_storage_bucket="invoices",
        local_invoice_dir="uploaded_invoices",
        azure_openai_endpoint="https://azure.example.com/openai/v1",
        azure_openai_api_key="azure-key",
        azure_openai_model="gpt-5.1",
    )


def test_chat_completion_uses_azure_first_and_logs(capsys):
    settings = _make_settings()
    mock_resp = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="OK"))])
    mock_create = AsyncMock(return_value=mock_resp)
    mock_client = MagicMock()
    mock_client.chat.completions.create = mock_create

    with patch("backend.services.llm_client.AsyncOpenAI", return_value=mock_client) as cls_mock:
        res = asyncio.run(
            chat_completion_with_fallback(
                settings=settings,
                task_name="unit_test_chat",
                messages=[{"role": "user", "content": "hi"}],
                max_tokens=16,
            )
        )

    assert res is mock_resp
    assert cls_mock.call_args.kwargs["base_url"] == "https://azure.example.com/openai/v1"
    assert mock_create.await_args.kwargs["model"] == "gpt-5.1"
    out = capsys.readouterr().out
    assert "Azure LLM (gpt-5.1)" in out
    assert "used Azure LLM (gpt-5.1)" in out


def test_chat_completion_falls_back_to_slm_when_azure_fails(capsys):
    settings = _make_settings()
    slm_resp = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="SLM OK"))])
    mock_create = AsyncMock(side_effect=[RuntimeError("Azure 429"), slm_resp])
    mock_client = MagicMock()
    mock_client.chat.completions.create = mock_create

    with patch("backend.services.llm_client.AsyncOpenAI", return_value=mock_client):
        res = asyncio.run(
            chat_completion_with_fallback(
                settings=settings,
                task_name="unit_test_fallback",
                messages=[{"role": "user", "content": "hi"}],
                max_tokens=16,
            )
        )

    assert res is slm_resp
    assert mock_create.await_count == 2
    assert mock_create.await_args_list[0].kwargs["model"] == "gpt-5.1"
    assert mock_create.await_args_list[1].kwargs["model"] == "qwen-3.8-27b"
    out = capsys.readouterr().out
    assert "Azure LLM (gpt-5.1) failed" in out
    assert "used SLM Fallback (qwen-3.8-27b)" in out


def test_run_agent_falls_back_to_slm_when_azure_fails(capsys):
    settings = _make_settings()
    ok_resp = SimpleNamespace(text="agent ok")

    mock_agent_azure = MagicMock()
    mock_agent_azure.run = AsyncMock(side_effect=RuntimeError("Azure timeout"))
    mock_agent_slm = MagicMock()
    mock_agent_slm.run = AsyncMock(return_value=ok_resp)

    with (
        patch("backend.services.llm_client.OpenAIChatCompletionClient") as client_cls,
        patch("backend.services.llm_client.Agent", side_effect=[mock_agent_azure, mock_agent_slm]),
    ):
        res = asyncio.run(
            run_agent_with_fallback(
                settings=settings,
                task_name="unit_test_agent",
                agent_name="TestAgent",
                instructions="sys",
                prompt="hello",
            )
        )

    assert res is ok_resp
    assert client_cls.call_args_list[0].kwargs["model"] == "gpt-5.1"
    assert client_cls.call_args_list[1].kwargs["model"] == "qwen-3.8-27b"
    out = capsys.readouterr().out
    assert "used SLM Fallback (qwen-3.8-27b)" in out
