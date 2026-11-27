
"""add authenticated generic substitution consent requests

Revision ID: c2f7a91d6e40
Revises: b6d1a8c4e902
Create Date: 2026-11-26
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c2f7a91d6e40"
down_revision: Union[str, Sequence[str], None] = "b6d1a8c4e902"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "generic_substitution_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("prescription_id", sa.Integer(), nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=False),
        sa.Column("pharmacist_id", sa.Integer(), nullable=False),
        sa.Column("original_medicine_id", sa.Integer(), nullable=False),
        sa.Column("proposed_medicine_id", sa.Integer(), nullable=False),
        sa.Column(
            "status",
            sa.String(length=20),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'declined')",
            name="ck_generic_substitution_requests_status",
        ),
        sa.CheckConstraint(
            "original_medicine_id != proposed_medicine_id",
            name="ck_generic_substitution_requests_different_medicines",
        ),
        sa.ForeignKeyConstraint(
            ["prescription_id"], ["prescriptions.id"]
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"], ["users.id"]
        ),
        sa.ForeignKeyConstraint(
            ["pharmacist_id"], ["users.id"]
        ),
        sa.ForeignKeyConstraint(
            ["original_medicine_id"], ["medicines.id"]
        ),
        sa.ForeignKeyConstraint(
            ["proposed_medicine_id"], ["medicines.id"]
        ),
    )

    op.create_index(
        "ix_generic_substitution_requests_customer_status",
        "generic_substitution_requests",
        ["customer_id", "status"],
    )

    op.create_index(
        "ix_generic_substitution_requests_prescription_status",
        "generic_substitution_requests",
        ["prescription_id", "status"],
    )

    # Link an approved prescription item to the exact customer consent
    # request that authorized its generic substitution.
    op.add_column(
        "prescription_items",
        sa.Column(
            "substitution_request_id",
            sa.Integer(),
            nullable=True,
        ),
    )

    op.create_foreign_key(
        "fk_prescription_items_substitution_request",
        "prescription_items",
        "generic_substitution_requests",
        ["substitution_request_id"],
        ["id"],
    )

    op.create_unique_constraint(
        "uq_prescription_items_substitution_request",
        "prescription_items",
        ["substitution_request_id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_prescription_items_substitution_request",
        "prescription_items",
        type_="unique",
    )

    op.drop_constraint(
        "fk_prescription_items_substitution_request",
        "prescription_items",
        type_="foreignkey",
    )

    op.drop_column(
        "prescription_items",
        "substitution_request_id",
    )

    op.drop_index(
        "ix_generic_substitution_requests_prescription_status",
        table_name="generic_substitution_requests",
    )

    op.drop_index(
        "ix_generic_substitution_requests_customer_status",
        table_name="generic_substitution_requests",
    )

    op.drop_table("generic_substitution_requests")
