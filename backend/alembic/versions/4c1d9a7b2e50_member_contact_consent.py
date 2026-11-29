"""member contact consent timestamp

Revision ID: 4c1d9a7b2e50
Revises: 1eb660d53a2e
Create Date: 2026-11-29 16:10:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "4c1d9a7b2e50"
down_revision: Union[str, None] = "1eb660d53a2e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "group_members",
        sa.Column("contact_consent_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("group_members", "contact_consent_at")
