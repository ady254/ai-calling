"""Unit tests for CampaignCallsService (tenant-scoped campaign calls + settings)."""
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from app.models.call_log import CallLog
from app.models.campaign import Campaign, CampaignStatus
from app.models.contact import Contact
from app.services.campaign_calls_service import CampaignCallsService


@pytest.mark.asyncio
async def test_get_campaign_calls_not_found():
    db = AsyncMock()
    res = MagicMock()
    res.scalar_one_or_none.return_value = None
    db.execute.return_value = res

    with pytest.raises(HTTPException) as exc:
        await CampaignCallsService(db).get_campaign_calls(uuid.uuid4(), uuid.uuid4())
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_get_campaign_calls_returns_real_records():
    db = AsyncMock()
    campaign_id = uuid.uuid4()
    business_id = uuid.uuid4()
    contact_id = uuid.uuid4()
    log_id = uuid.uuid4()

    campaign = Campaign(
        id=campaign_id,
        business_id=business_id,
        name="Payment reminders",
        objective="Payment",
        language="hi",
        status=CampaignStatus.ACTIVE,
        ai_prompt="Namaste {{name}}",
        ai_voice="voice_123",
        max_retries=2,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )
    contact = Contact(
        id=contact_id,
        business_id=business_id,
        name="Sharma Traders",
        phone_number="+919876543210",
    )
    call_log = CallLog(
        id=log_id,
        campaign_id=campaign_id,
        business_id=business_id,
        contact_id=contact_id,
        status="completed",
        outcome="confirmed",
        summary="Customer agreed to pay.",
        follow_up="Check on Dec 10",
        transcript="Agent: Hello\nUser: Yes",
        duration=168,
        recording_url="https://api.twilio.com/rec/1",
        created_at=datetime.now(timezone.utc),
    )

    r_campaign = MagicMock()
    r_campaign.scalar_one_or_none.return_value = campaign
    r_calls = MagicMock()
    r_calls.all.return_value = [(call_log, contact)]
    db.execute.side_effect = [r_campaign, r_calls]

    with patch(
        "app.services.campaign_calls_service.CampaignRepository.get_contact_status_counts",
        new_callable=AsyncMock,
        return_value={"completed": 1, "pending": 2},
    ):
        result = await CampaignCallsService(db).get_campaign_calls(campaign_id, business_id)

    assert result.campaign.name == "Payment reminders"
    assert result.campaign.objective == "Payment"
    assert result.summary.total_contacts == 3
    assert result.summary.called == 1
    assert result.summary.completed == 1
    assert result.summary.pending == 2
    assert result.summary.avg_duration_seconds == 168.0
    assert len(result.calls) == 1
    assert result.calls[0].contact_name == "Sharma Traders"
    assert result.calls[0].has_recording is True
    assert result.calls[0].recording_endpoint == f"/call/logs/{log_id}/recording"
