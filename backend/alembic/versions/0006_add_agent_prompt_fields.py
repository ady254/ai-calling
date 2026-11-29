"""add prompt_template_version and outcome_schema to agents

Revision ID: 0006_add_agent_prompt_fields
Revises: 0005_add_agent_prompt_template
Create Date: 2026-11-29

Adds the two columns that back per-client prompt versioning and custom
outcome schemas. prompt_template was added in 0005; this migration adds
the two sibling columns that the Agent model now declares.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = '0006_add_agent_prompt_fields'
down_revision: Union[str, Sequence[str], None] = '0005_add_agent_prompt_template'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # outcome_schema — nullable TEXT, no default needed
    op.execute(
        "ALTER TABLE agents ADD COLUMN IF NOT EXISTS outcome_schema TEXT;"
    )
    # prompt_template_version — NOT NULL INTEGER, default 1.
    # Existing rows must get the default before the NOT NULL constraint lands.
    op.execute(
        "ALTER TABLE agents ADD COLUMN IF NOT EXISTS prompt_template_version INTEGER;"
    )
    op.execute(
        "UPDATE agents SET prompt_template_version = 1 WHERE prompt_template_version IS NULL;"
    )
    op.execute(
        "ALTER TABLE agents ALTER COLUMN prompt_template_version SET NOT NULL;"
    )
    op.execute(
        "ALTER TABLE agents ALTER COLUMN prompt_template_version SET DEFAULT 1;"
    )


def downgrade() -> None:
    op.drop_column('agents', 'outcome_schema')
    op.drop_column('agents', 'prompt_template_version')
