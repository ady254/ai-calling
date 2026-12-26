"""Unit tests for the industry-aware PromptAssembler and TemplateRegistry."""
import pytest
from fastapi import HTTPException

from app.providers.llm import MockLLMProvider
from app.schemas.prompt_schema import (
    AssemblePromptRequest,
    FAQItem,
    GeneratePromptRequest,
)
from app.services.prompt_assembler import PromptAssembler
from app.services.template_registry import get_template, list_industries


def test_registry_has_industries_and_templates():
    industries = list_industries()
    assert len(industries) >= 6
    ids = {i.id for i in industries}
    assert "healthcare" in ids
    assert "real_estate" in ids
    assert get_template("real_estate", "lead_qualification") is not None
    assert get_template("nonexistent", "foo") is None


def test_assemble_english_concise_and_safe():
    req = AssemblePromptRequest(
        industry_id="real_estate",
        template_id="lead_qualification",
        company_name="Acme Estates",
        agent_name="Asha",
        goal="Qualify incoming leads for 2BHK options.",
        language="en",
        voice_gender="female",
        tone="warm",
        faqs=[FAQItem(question="Office hours?", answer="Mon-Sat 10 AM to 6 PM")],
        collect_fields=["budget", "preferred location"],
    )
    res = PromptAssembler().assemble(req)
    assert "Acme Estates" in res.system_prompt
    assert "Asha" in res.system_prompt
    assert "Office hours?" in res.system_prompt
    assert "budget, preferred location" in res.system_prompt
    assert "AI assistant" in res.opening_line
    assert res.word_count < 320


def test_assemble_hindi_female_and_male_gender():
    female = PromptAssembler().assemble(
        AssemblePromptRequest(
            industry_id="general",
            template_id="general_followup",
            company_name="Test Corp",
            language="hi",
            voice_gender="female",
        )
    )
    assert "बोल रही हूँ" in female.opening_line
    assert "Devanagari" in female.system_prompt
    assert "बोल रही हूँ" in female.system_prompt

    male = PromptAssembler().assemble(
        AssemblePromptRequest(
            industry_id="general",
            template_id="general_followup",
            company_name="Test Corp",
            language="hi",
            voice_gender="male",
        )
    )
    assert "बोल रहा हूँ" in male.opening_line
    assert "बोल रहा हूँ" in male.system_prompt


def test_assemble_unknown_template_raises_404():
    with pytest.raises(HTTPException) as exc:
        PromptAssembler().assemble(
            AssemblePromptRequest(
                industry_id="unknown",
                template_id="missing",
            )
        )
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_generate_with_ai_uses_provider():
    mock_llm = MockLLMProvider(response="You are an AI assistant calling for Test Corp. Keep replies short.")
    req = GeneratePromptRequest(
        notes="Follow up on submitted enquiry and ask for callback time.",
        company_name="Test Corp",
        language="en",
        voice_gender="female",
        tone="concise",
    )
    res = await PromptAssembler().generate_with_ai(req, llm_provider=mock_llm)
    assert "Test Corp" in res.system_prompt
    assert res.word_count > 0
    assert "AI assistant" in res.opening_line
