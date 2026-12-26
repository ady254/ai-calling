from pydantic import BaseModel, Field
from uuid import UUID
from typing import Optional
from datetime import datetime

from app.models.campaign import CampaignStatus


class CampaignCreate(BaseModel):
    business_id: Optional[UUID] = None
    agent_id: Optional[UUID] = None
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    objective: Optional[str] = None
    language: str = "en"
    ai_prompt: Optional[str] = None
    ai_voice: str = "qtqlHrXyBpEXHx2JBPgx"
    max_retries: int = 2
    scheduled_at: Optional[datetime] = None
    contact_ids: Optional[list[UUID]] = None  # Attach contacts on creation


class CampaignUpdate(BaseModel):
    agent_id: Optional[UUID] = None
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    objective: Optional[str] = None
    language: Optional[str] = None
    # Typed against the enum so an invalid value is rejected here with a
    # clean 422 instead of reaching the DB and failing with an unhandled
    # asyncpg.InvalidTextRepresentationError -> 500.
    status: Optional[CampaignStatus] = None
    ai_prompt: Optional[str] = None
    ai_voice: Optional[str] = None
    max_retries: Optional[int] = None
    scheduled_at: Optional[datetime] = None


class CampaignContactAdd(BaseModel):
    contact_ids: list[UUID]


class CampaignOut(BaseModel):
    id: UUID
    business_id: UUID
    agent_id: Optional[UUID] = None
    name: str
    description: Optional[str] = None
    objective: Optional[str] = None
    language: str
    status: str
    ai_prompt: Optional[str] = None
    ai_voice: str
    max_retries: int
    scheduled_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    contact_count: int = 0
    calls_count: int = 0
    avg_duration_seconds: Optional[float] = None
    last_run_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CampaignContactOut(BaseModel):
    id: UUID
    contact_id: UUID
    contact_name: str
    contact_phone: str
    contact_email: Optional[str] = None
    call_status: str
    called_at: Optional[datetime] = None

    class Config:
        from_attributes = True