"""funding, closing time and kept closed records on Discover

Revision ID: 20261223_1000
Revises: 20261215_1300
Create Date: 2026-12-23

Ports V1 PR #44 (V1 migration `b91f4d7c2e65`). Expand-only; every new column is
nullable or has a default, so rows written before it read as "no funding stated,
open through the whole deadline day, not kept when closed".

* `funding_type` — a key from `catalog.FUNDING_TYPES`. Its class (no equity and no
  repayment / takes equity / must be repaid) is derived, never stored, so a listing
  cannot contradict itself.
* `funding_amount_min`, `funding_amount_max` — whole units of `funding_currency`:
  what ONE applicant can receive, not the pool. BigInteger: naira amounts pass 2^31.
* `funding_currency` — ISO 4217 code (NGN, USD, EUR, GBP).
* `funding_note` — e.g. "N55m pool shared by 5 ventures".
* `deadline_time` — "HH:MM" in WAT; empty means open through the whole deadline day.
* `keep_when_closed` — a major programme listed for reference after it closed.
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261223_1000"
down_revision: str | None = "20261215_1300"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("student_opportunities", sa.Column("funding_type", sa.String(length=30), nullable=True))
    op.add_column("student_opportunities", sa.Column("funding_amount_min", sa.BigInteger(), nullable=True))
    op.add_column("student_opportunities", sa.Column("funding_amount_max", sa.BigInteger(), nullable=True))
    op.add_column("student_opportunities", sa.Column("funding_currency", sa.String(length=3), nullable=True))
    op.add_column("student_opportunities", sa.Column("funding_note", sa.String(length=200), nullable=True))
    op.add_column("student_opportunities", sa.Column("deadline_time", sa.String(length=5), nullable=True))
    op.add_column(
        "student_opportunities",
        sa.Column("keep_when_closed", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    for column in (
        "keep_when_closed",
        "deadline_time",
        "funding_note",
        "funding_currency",
        "funding_amount_max",
        "funding_amount_min",
        "funding_type",
    ):
        op.drop_column("student_opportunities", column)
