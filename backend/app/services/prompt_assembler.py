"""
Deterministic Prompt Assembler (Zero LLM Cost) + Optional AI Script Polish.

Keeps assembled voice prompts concise (~180-320 words) so live-call TTFT stays
fast, phone-call rules stay consistent, and SMB clients never have to leave V3
to copy/paste prompts from external LLMs.
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import HTTPException

from app.providers.base import LLMProvider
from app.providers.llm import get_llm_provider
from app.schemas.prompt_schema import (
    AssembledPromptResponse,
    AssemblePromptRequest,
    GeneratePromptRequest,
)
from app.services.template_registry import get_template

logger = logging.getLogger(__name__)

_TONE_INSTRUCTIONS = {
    "warm": "Use a warm, friendly, conversational tone.",
    "professional": "Use a calm, polite, professional tone.",
    "concise": "Be crisp, direct, and respectful of the caller's time.",
}

_LANGUAGE_RULES = {
    "en": "Speak in natural, plain English using short spoken sentences.",
    "hi": (
        "Speak in natural everyday Hindi using Devanagari script so TTS pronounces it clearly. "
        "Avoid stiff formal translations."
    ),
    "ar": "Speak in clear, polite, natural Arabic using short spoken sentences.",
}


class PromptAssembler:
    """Assembles concise, live-call-ready prompts deterministically (no LLM cost)."""

    def assemble(self, req: AssemblePromptRequest) -> AssembledPromptResponse:
        match = get_template(req.industry_id, req.template_id)
        if not match:
            raise HTTPException(
                status_code=404,
                detail=f"Unknown industry/template: {req.industry_id}/{req.template_id}",
            )
        industry, template = match

        company = req.company_name.strip() or "{{company_name}}"
        identity = f"You are {req.agent_name.strip()}, " if req.agent_name.strip() else "You are "
        sections: list[str] = [
            f"{identity}an AI voice assistant calling on behalf of {company}.",
        ]

        # 1. Global V3 voice rules (always enforced, vertical-agnostic)
        sections.append(
            "Rules:\n"
            "- Clearly disclose that you are an AI assistant at the start.\n"
            "- Reply in 1-2 short spoken sentences per turn. No markdown, asterisks, or lists.\n"
            "- If the caller asks not to be called again, apologize briefly and end the call."
        )

        # 2. Language, gender, and tone
        lang_rule = _LANGUAGE_RULES.get(req.language, _LANGUAGE_RULES["en"])
        tone_rule = _TONE_INSTRUCTIONS.get(req.tone, _TONE_INSTRUCTIONS["warm"])
        style_lines = [f"- {lang_rule}", f"- {tone_rule}"]
        if req.language == "hi":
            if req.voice_gender == "female":
                style_lines.append(
                    "- Female voice: always use feminine Hindi verbs (e.g. बोल रही हूँ, कर रही हूँ, बताती हूँ)."
                )
            else:
                style_lines.append(
                    "- Male voice: always use masculine Hindi verbs (e.g. बोल रहा हूँ, कर रहा हूँ, बताता हूँ)."
                )
        sections.append("Style:\n" + "\n".join(style_lines))

        # 3. Industry guidance & template job
        sections.append(f"Domain ({industry.name}): {industry.guidance}")
        sections.append(f"Task ({template.name}): {template.instructions}")

        # 4. Customer goal
        if req.goal.strip():
            sections.append(f"Campaign Goal: {req.goal.strip()}")

        # 5. Structured FAQs / verified business facts
        clean_faqs = [f for f in req.faqs if f.question.strip() and f.answer.strip()]
        if clean_faqs:
            faq_lines = [f"- Q: {f.question.strip()} | A: {f.answer.strip()}" for f in clean_faqs]
            sections.append("Verified Business Facts (only state what is listed here):\n" + "\n".join(faq_lines))

        # 6. Fields to collect
        fields = [c.strip() for c in req.collect_fields if c.strip()] or list(template.default_collect_fields)
        if fields:
            sections.append("Details to Confirm/Collect: " + ", ".join(fields) + ".")

        # 7. Fallback rule
        fallback = (req.fallback_rule or "").strip() or template.default_fallback
        sections.append(f"If Unsure: {fallback}")

        prompt = "\n\n".join(sections)
        opening_line = self._build_opening_line(req.language, req.voice_gender, company)
        return AssembledPromptResponse(
            system_prompt=prompt,
            opening_line=opening_line,
            word_count=len(prompt.split()),
        )

    @staticmethod
    def _build_opening_line(language: str, voice_gender: str, company: str) -> str:
        if language == "hi":
            verb = "रही" if voice_gender == "female" else "रहा"
            return (
                f"नमस्ते {{{{name}}}}, मैं {company} की तरफ से एक एआई असिस्टेंट बोल {verb} हूँ। "
                "क्या अभी बात करने का सही समय है?"
            )
        if language == "ar":
            return f"مرحباً {{{{name}}}}، أنا مساعد ذكاء اصطناعي أتصل بك من {company}. هل هذا وقت مناسب للحديث؟"
        return f"Hi {{{{name}}}}, I'm an AI assistant calling from {company}. Is this a good time to talk?"

    async def generate_with_ai(
        self,
        req: GeneratePromptRequest,
        llm_provider: Optional[LLMProvider] = None,
    ) -> AssembledPromptResponse:
        """One-time optional LLM polish for rough client notes (not called per live turn)."""
        company = req.company_name.strip() or "{{company_name}}"
        gender_note = ""
        if req.language == "hi":
            gender_note = (
                " Use feminine Hindi first-person verbs (बोल रही हूँ / कर रही हूँ) and Devanagari script."
                if req.voice_gender == "female"
                else " Use masculine Hindi first-person verbs (बोल रहा हूँ / कर रहा हूँ) and Devanagari script."
            )

        meta_prompt = (
            "Write a concise outbound AI phone-call system prompt (150-240 words max) based on the notes below.\n"
            f"Company: {company}\n"
            f"Language code: {req.language}.{gender_note}\n"
            f"Tone: {req.tone}.\n"
            "Requirements:\n"
            "- Disclose it is an AI assistant at the start.\n"
            "- Keep replies 1-2 short spoken sentences per turn, plain text only (no markdown/bullets).\n"
            "- Never invent facts, prices, or policies not in the notes.\n"
            "- If unsure, offer a human callback.\n"
            "- Respect do-not-call requests immediately.\n"
            "- Return ONLY the system prompt text.\n\n"
            f"Notes:\n{req.notes.strip()}"
        )

        provider = llm_provider or get_llm_provider()
        try:
            generated = (await provider.complete(meta_prompt)).strip()
        except Exception as e:
            logger.error(f"Prompt generation failed: {e}")
            raise HTTPException(status_code=502, detail="Could not generate prompt right now. Please try the guided builder.")

        if not generated:
            raise HTTPException(status_code=502, detail="Empty response from prompt generator.")

        opening_line = self._build_opening_line(req.language, req.voice_gender, company)
        return AssembledPromptResponse(
            system_prompt=generated,
            opening_line=opening_line,
            word_count=len(generated.split()),
        )
