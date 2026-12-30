"""Add Phase 3 intelligence tables and requirements column.

Revision ID: 003
Revises: 002
Create Date: 2026-09-12
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "003"
down_revision: str | None = "002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Add requirements_json column to jobs
    op.add_column(
        "jobs",
        sa.Column("requirements_json", sa.Text(), nullable=True),
    )

    # 2. Create match_scores table
    op.create_table(
        "match_scores",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("job_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("skill_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("experience_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("education_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("project_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("keyword_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("overall_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("eligibility_status", sa.String(length=50), nullable=False, server_default="NEEDS_REVIEW"),
        sa.Column("details_json", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["job_id"], ["jobs.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_match_scores_id", "match_scores", ["id"])
    op.create_index("ix_match_scores_job_id", "match_scores", ["job_id"])
    op.create_index("ix_match_scores_user_id", "match_scores", ["user_id"])

    # 3. Create embedding_cache table
    op.create_table(
        "embedding_cache",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("text_hash", sa.String(length=64), nullable=False),
        sa.Column("model_name", sa.String(length=100), nullable=False),
        sa.Column("embedding_json", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_embedding_cache_id", "embedding_cache", ["id"])
    op.create_index("ix_embedding_cache_text_hash", "embedding_cache", ["text_hash"])


def downgrade() -> None:
    op.drop_table("embedding_cache")
    op.drop_table("match_scores")
    op.drop_column("jobs", "requirements_json")
