"""drop ai_insights column from contacts

Revision ID: 0007_drop_contact_ai_insights
Revises: 0006_add_agent_prompt_fields
Create Date: 2026-12-07

Removes the unused JSONB ai_insights column (which stored mock sentiment /
buying_intent / conversation_probability fields) from contacts.
"""
from typing import Sequence, Union
from alembic import op


revision: str = '0007_drop_contact_ai_insights'
down_revision: Union[str, Sequence[str], None] = '0006_add_agent_prompt_fields'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE contacts DROP COLUMN IF EXISTS ai_insights;"
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ai_insights JSONB NOT NULL DEFAULT '{}'::jsonb;"
    )
