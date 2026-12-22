"""
Campaign calls service (SOLID: Single Responsibility + Dependency Injection).

Encapsulates tenant-scoped retrieval of a campaign's settings, summary metrics,
and call logs (including transcript and recording availability) so campaign
details and call logs live together with zero fabricated fields.
"""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.call_log import CallLog
from app.models.campaign import Campaign
from app.models.contact import Contact
from app.repositories import CampaignRepository


class CampaignCallRecord(BaseModel):
    id: UUID
    contact_id: Optional[UUID] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    status: str
    outcome: Optional[str] = None
    summary: Optional[str] = None
    follow_up: Optional[str] = None
    transcript: Optional[str] = None
    duration: int = 0
    has_recording: bool = False
    recording_endpoint: Optional[str] = None
    created_at: Optional[datetime] = None


class CampaignCallsSummary(BaseModel):
    total_contacts: int
    called: int
    completed: int
    failed: int
    pending: int
    avg_duration_seconds: Optional[float] = None


class CampaignSettingsOut(BaseModel):
    id: UUID
    name: str
    objective: Optional[str] = None
    description: Optional[str] = None
    language: str
    status: str
    ai_prompt: Optional[str] = None
    ai_voice: Optional[str] = None
    max_retries: int
    scheduled_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class CampaignCallsResponse(BaseModel):
    campaign: CampaignSettingsOut
    summary: CampaignCallsSummary
    calls: List[CampaignCallRecord]


class CampaignCallsService:
    """Tenant-scoped query service for a campaign and its call logs."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db
        self._campaigns = CampaignRepository(db)

    async def get_campaign_calls(
        self,
        campaign_id: UUID,
        business_id: UUID,
    ) -> CampaignCallsResponse:
        campaign = (
            await self._db.execute(
                select(Campaign).where(
                    Campaign.id == campaign_id,
                    Campaign.business_id == business_id,
                )
            )
        ).scalar_one_or_none()
        if not campaign:
            raise HTTPException(status_code=404, detail="Campaign not found")

        status_counts = await self._campaigns.get_contact_status_counts(campaign_id)
        total_contacts = sum(status_counts.values())
        pending_contacts = status_counts.get("pending", 0)

        rows = (
            await self._db.execute(
                select(CallLog, Contact)
                .outerjoin(
                    Contact,
                    and_(
                        Contact.id == CallLog.contact_id,
                        Contact.business_id == business_id,
                    ),
                )
                .where(
                    CallLog.campaign_id == campaign_id,
                    CallLog.business_id == business_id,
                )
                .order_by(CallLog.created_at.desc())
            )
        ).all()

        calls: List[CampaignCallRecord] = []
        completed_count = 0
        failed_count = 0
        durations: List[int] = []

        for log, contact in rows:
            dur = int(log.duration or 0)
            if log.status == "completed":
                completed_count += 1
            elif log.status == "failed":
                failed_count += 1
            if dur > 0:
                durations.append(dur)

            has_rec = bool(log.recording_url)
            calls.append(
                CampaignCallRecord(
                    id=log.id,
                    contact_id=log.contact_id,
                    contact_name=contact.name if contact else None,
                    contact_phone=contact.phone_number if contact else None,
                    status=log.status,
                    outcome=log.outcome,
                    summary=log.summary,
                    follow_up=log.follow_up,
                    transcript=log.transcript,
                    duration=dur,
                    has_recording=has_rec,
                    recording_endpoint=f"/call/logs/{log.id}/recording" if has_rec else None,
                    created_at=log.created_at,
                )
            )

        avg_duration = (sum(durations) / len(durations)) if durations else None
        status_val = campaign.status.value if hasattr(campaign.status, "value") else str(campaign.status)

        return CampaignCallsResponse(
            campaign=CampaignSettingsOut(
                id=campaign.id,
                name=campaign.name,
                objective=campaign.objective,
                description=campaign.description,
                language=campaign.language or "en",
                status=status_val,
                ai_prompt=campaign.ai_prompt,
                ai_voice=campaign.ai_voice,
                max_retries=campaign.max_retries if campaign.max_retries is not None else 0,
                scheduled_at=campaign.scheduled_at,
                created_at=campaign.created_at,
                updated_at=campaign.updated_at,
            ),
            summary=CampaignCallsSummary(
                total_contacts=total_contacts,
                called=len(calls),
                completed=completed_count,
                failed=failed_count,
                pending=pending_contacts,
                avg_duration_seconds=avg_duration,
            ),
            calls=calls,
        )
