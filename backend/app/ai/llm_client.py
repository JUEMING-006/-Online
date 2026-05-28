"""LLM client for AI inference."""

from typing import Optional, Dict, Any, AsyncIterator, List
import os
from openai import AsyncOpenAI

from ..config import get_settings


class LLMClient:
    """Client for LLM API calls."""

    def __init__(self):
        settings = get_settings()
        self.api_key = settings.LLM_API_KEY or os.getenv("OPENAI_API_KEY", "")
        self.base_url = settings.LLM_BASE_URL
        self.model = settings.LLM_MODEL

        if self._is_valid_key(self.api_key):
            self.client = AsyncOpenAI(
                api_key=self.api_key,
                base_url=self.base_url
            )
        else:
            self.client = None

    @staticmethod
    def _is_valid_key(key: str) -> bool:
        """Check whether the configured API key is a real one (not a placeholder)."""
        if not key:
            return False
        lowered = key.lower()
        if lowered.startswith("sk-placeholder") or lowered.startswith("sk-your"):
            return False
        return True

    async def generate(
        self,
        prompt: Optional[str] = None,
        system_prompt: Optional[str] = None,
        messages: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7,
        max_tokens: int = 2000,
        **kwargs
    ) -> str:
        """Generate text from LLM.

        Args:
            prompt: User prompt (used when messages is not provided)
            system_prompt: Optional system prompt (used when messages is not provided)
            messages: Full chat messages array. When provided, takes precedence
                over prompt/system_prompt and is sent to the LLM as-is.
            temperature: Sampling temperature
            max_tokens: Max tokens to generate
            **kwargs: Additional parameters

        Returns:
            Generated text
        """
        final_messages = self._build_messages(prompt, system_prompt, messages)

        if not self.client:
            mock_input = final_messages[-1]["content"] if final_messages else (prompt or "")
            return self._mock_generate(mock_input)

        response = await self.client.chat.completions.create(
            model=self.model,
            messages=final_messages,
            temperature=temperature,
            max_tokens=max_tokens,
            **kwargs
        )

        return response.choices[0].message.content

    async def generate_stream(
        self,
        prompt: Optional[str] = None,
        system_prompt: Optional[str] = None,
        messages: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7,
        max_tokens: int = 2000,
        **kwargs
    ) -> AsyncIterator[str]:
        """Generate streaming text from LLM.

        Args:
            prompt: User prompt (used when messages is not provided)
            system_prompt: Optional system prompt (used when messages is not provided)
            messages: Full chat messages array, e.g.
                [{"role": "system/user/assistant", "content": "..."}].
                When provided, takes precedence over prompt/system_prompt.
            temperature: Sampling temperature
            max_tokens: Max tokens to generate
            **kwargs: Additional parameters

        Yields:
            Text chunks
        """
        final_messages = self._build_messages(prompt, system_prompt, messages)

        if not self.client:
            # Mock streaming for development
            mock_input = final_messages[-1]["content"] if final_messages else (prompt or "")
            async for chunk in self._mock_stream(mock_input):
                yield chunk
            return

        stream = await self.client.chat.completions.create(
            model=self.model,
            messages=final_messages,
            temperature=temperature,
            max_tokens=max_tokens,
            stream=True,
            **kwargs
        )

        async for chunk in stream:
            if chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    @staticmethod
    def _build_messages(
        prompt: Optional[str],
        system_prompt: Optional[str],
        messages: Optional[List[Dict[str, str]]],
    ) -> List[Dict[str, str]]:
        """Normalize inputs to a chat messages array.

        - If `messages` is provided, return it (filtered to valid roles & non-empty).
        - Otherwise, build [system?, user] from `system_prompt` and `prompt`.
        """
        if messages:
            cleaned: List[Dict[str, str]] = []
            for m in messages:
                if not isinstance(m, dict):
                    continue
                role = m.get("role")
                content = m.get("content")
                if role in ("system", "user", "assistant") and content:
                    cleaned.append({"role": role, "content": str(content)})
            if cleaned:
                return cleaned

        built: List[Dict[str, str]] = []
        if system_prompt:
            built.append({"role": "system", "content": system_prompt})
        built.append({"role": "user", "content": prompt or ""})
        return built

    def _mock_generate(self, prompt: str) -> str:
        """Mock generation for development without API key.

        明确提示用户 API Key 未配置，不伪装为真实推演。
        仍输出 --ATTRIBUTES-- 分隔符以保证后端解析不出错。
        """
        return (
            "⚠️ [未配置 API Key]\n"
            "请在 backend/.env 中填入真实的千问 LLM_API_KEY 以启用 AI 推演。\n"
            "当前为占位回复，未能基于你的具体输入进行情境化分析。\n\n"
            "---ATTRIBUTES---\n"
            '{"academic": 0, "social": 0, "energy": 0, "wealth": 0, "deviation": 0, "emotion": 0}'
        )

    async def _mock_stream(self, prompt: str) -> AsyncIterator[str]:
        """Mock streaming for development.

        明确提示 API Key 未配置，不伪装为真实推演输出。
        """
        import asyncio

        lines = [
            "⚠️ [未配置 API Key]\n\n",
            "请在 backend/.env 中填入真实的千问 LLM_API_KEY 以启用 AI 推演。\n",
            "当前为占位回复，未能基于你的具体输入进行情境化分析。\n\n",
            "---ATTRIBUTES---\n",
            '{"academic": 0, "social": 0, "energy": 0, "wealth": 0, "deviation": 0, "emotion": 0}',
        ]

        for line in lines:
            yield line
            await asyncio.sleep(0.05)

    async def evaluate_confidence(
        self,
        narrative: str,
        context: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Evaluate confidence of narrative generation.

        Args:
            narrative: Generated narrative text
            context: Additional context

        Returns:
            Confidence evaluation result
        """
        # Simple heuristic-based confidence evaluation
        # In production, this could call the LLM to evaluate

        uncertainty_markers = ["可能", "大概", "也许", "推测", "不确定", "或许"]
        low_confidence_phrases = ["推测", "[待验证]", "不确定是否"]

        uncertain_count = sum(1 for marker in uncertainty_markers if marker in narrative)
        low_confidence_count = sum(1 for phrase in low_confidence_phrases if phrase in narrative)

        total_sentences = len(narrative.split("。"))
        uncertainty_ratio = uncertain_count / max(total_sentences, 1)

        if uncertainty_ratio > 0.3 or low_confidence_count > 0:
            confidence = "low"
        elif uncertainty_ratio > 0.1:
            confidence = "medium"
        else:
            confidence = "high"

        return {
            "confidence_level": confidence,
            "uncertainty_ratio": uncertainty_ratio,
            "marked_uncertain": [narrative] if confidence == "low" else []
        }