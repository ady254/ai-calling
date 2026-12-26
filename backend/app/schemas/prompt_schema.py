"""Pydantic schemas for the industry-aware Prompt Assembler and AI script generator."""
from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class FAQItem(BaseModel):
    question: str = Field(..., min_length=1, max_length=200)
    answer: str = Field(..., min_length=1, max_length=400)


class AssemblePromptRequest(BaseModel):
    industry_id: str = Field(..., min_length=1, max_length=64)
    template_id: str = Field(..., min_length=1, max_length=64)
    company_name: str = Field(default="", max_length=160)
    agent_name: str = Field(default="", max_length=80)
    goal: str = Field(default="", max_length=400)
    language: Literal["en", "hi", "ar"] = "en"
    voice_gender: Literal["female", "male"] = "female"
    tone: Literal["warm", "professional", "concise"] = "warm"
    faqs: List[FAQItem] = Field(default_factory=list, max_length=10)
    collect_fields: List[str] = Field(default_factory=list, max_length=10)
    fallback_rule: Optional[str] = Field(default=None, max_length=300)


class AssembledPromptResponse(BaseModel):
    system_prompt: str
    opening_line: str
    word_count: int


class GeneratePromptRequest(BaseModel):
    notes: str = Field(..., min_length=5, max_length=1500)
    company_name: str = Field(default="", max_length=160)
    language: Literal["en", "hi", "ar"] = "en"
    voice_gender: Literal["female", "male"] = "female"
    tone: Literal["warm", "professional", "concise"] = "warm"


class TemplateOut(BaseModel):
    id: str
    name: str
    summary: str
    default_collect_fields: List[str]
    default_fallback: str


class IndustryOut(BaseModel):
    id: str
    name: str
    description: str
    templates: List[TemplateOut]
