"""Shared LLM/Agent execution helpers: Azure OpenAI primary with SLM fallback & console logging."""

from __future__ import annotations

import logging
from typing import Any

from agent_framework import Agent
from agent_framework.openai import OpenAIChatCompletionClient
from openai import AsyncOpenAI

from backend.config import Settings

logger = logging.getLogger(__name__)


def get_llm_targets(settings: Settings) -> list[tuple[str, str, str, str]]:
    """Return ordered `(tier_label, base_url, api_key, model)` targets: Azure LLM first, then SLM."""
    targets: list[tuple[str, str, str, str]] = []
    if settings.azure_openai_api_key and settings.azure_openai_endpoint and settings.azure_openai_model:
        targets.append(
            (
                "Azure LLM",
                settings.azure_openai_endpoint,
                settings.azure_openai_api_key,
                settings.azure_openai_model,
            )
        )
    if settings.maq_llm_api_key and settings.maq_llm_base_url and settings.maq_llm_model:
        targets.append(
            (
                "SLM Fallback",
                settings.maq_llm_base_url,
                settings.maq_llm_api_key,
                settings.maq_llm_model,
            )
        )
    return targets


def _log_model_event(message: str, *, warning: bool = False) -> None:
    """Print model selection/fallback to console and emit standard logger output."""
    print(message, flush=True)
    if warning:
        logger.warning(message)
    else:
        logger.info(message)


async def run_agent_with_fallback(
    *,
    settings: Settings,
    task_name: str,
    agent_name: str,
    instructions: str,
    prompt: str,
    tools: list[Any] | None = None,
) -> Any:
    """Run an Agent Framework turn trying Azure LLM first, then falling back to SLM."""
    targets = get_llm_targets(settings)
    if not targets:
        raise RuntimeError("AZURE_OPENAI_API_KEY / SLM API key is not configured in environment/.env.")

    last_exc: Exception | None = None
    for idx, (tier, base_url, api_key, model) in enumerate(targets):
        _log_model_event(f"[LLM] {task_name} -> trying {tier} ({model})")
        try:
            client = OpenAIChatCompletionClient(
                model=model,
                base_url=base_url,
                api_key=api_key,
            )
            agent = Agent(
                client=client,
                name=agent_name,
                instructions=instructions,
                tools=tools or [],
            )
            response = await agent.run(prompt)
            _log_model_event(f"[LLM] {task_name} -> used {tier} ({model})")
            return response
        except Exception as exc:
            last_exc = exc
            has_next = idx + 1 < len(targets)
            _log_model_event(
                f"[LLM] {task_name} -> {tier} ({model}) failed ({exc})"
                + ("; falling back to next model." if has_next else "."),
                warning=True,
            )

    assert last_exc is not None
    raise last_exc


async def chat_completion_with_fallback(
    *,
    settings: Settings,
    task_name: str,
    messages: list[dict[str, Any]],
    temperature: float = 0,
    max_tokens: int | None = None,
    timeout: float = 45.0,
) -> Any:
    """Run `chat.completions.create` trying Azure LLM first, then falling back to SLM."""
    targets = get_llm_targets(settings)
    if not targets:
        raise RuntimeError("AZURE_OPENAI_API_KEY / SLM API key is not configured in environment/.env.")

    last_exc: Exception | None = None
    for idx, (tier, base_url, api_key, model) in enumerate(targets):
        _log_model_event(f"[LLM] {task_name} -> trying {tier} ({model})")
        try:
            client = AsyncOpenAI(
                base_url=base_url,
                api_key=api_key,
                timeout=timeout,
            )
            kwargs: dict[str, Any] = {
                "model": model,
                "temperature": temperature,
                "messages": messages,
            }
            if max_tokens is not None:
                if "qwen" in model.lower():
                    kwargs["max_tokens"] = max_tokens
                else:
                    kwargs["max_completion_tokens"] = max_tokens
            if "qwen" in model.lower():
                kwargs["extra_body"] = {"chat_template_kwargs": {"enable_thinking": False}}

            completion = await client.chat.completions.create(**kwargs)
            _log_model_event(f"[LLM] {task_name} -> used {tier} ({model})")
            return completion
        except Exception as exc:
            last_exc = exc
            has_next = idx + 1 < len(targets)
            _log_model_event(
                f"[LLM] {task_name} -> {tier} ({model}) failed ({exc})"
                + ("; falling back to next model." if has_next else "."),
                warning=True,
            )

    assert last_exc is not None
    raise last_exc
