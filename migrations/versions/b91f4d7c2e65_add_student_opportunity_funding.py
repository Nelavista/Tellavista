"""Add funding fields, closing time and the closed-record flag to student_opportunities

Revision ID: b91f4d7c2e65
Revises: c5e8b2f17a40
Create Date: 2026-12-15

Purely additive: nullable columns (plus one boolean with a server default) on
student_opportunities. Existing rows keep working unchanged and simply have no funding
details until an admin or the seed script adds them.
"""
from alembic import op
import sqlalchemy as sa

revision = 'b91f4d7c2e65'
down_revision = 'c5e8b2f17a40'
branch_labels = None
depends_on = None

COLUMNS = ['funding_type', 'funding_amount_min', 'funding_amount_max', 'funding_currency',
           'funding_note', 'deadline_time', 'keep_when_closed']


def upgrade():
    with op.batch_alter_table('student_opportunities') as batch:
        batch.add_column(sa.Column('funding_type', sa.String(length=30), nullable=True))
        batch.add_column(sa.Column('funding_amount_min', sa.BigInteger(), nullable=True))
        batch.add_column(sa.Column('funding_amount_max', sa.BigInteger(), nullable=True))
        batch.add_column(sa.Column('funding_currency', sa.String(length=3), nullable=True))
        batch.add_column(sa.Column('funding_note', sa.String(length=200), nullable=True))
        batch.add_column(sa.Column('deadline_time', sa.String(length=5), nullable=True))
        batch.add_column(sa.Column('keep_when_closed', sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    with op.batch_alter_table('student_opportunities') as batch:
        for name in reversed(COLUMNS):
            batch.drop_column(name)
