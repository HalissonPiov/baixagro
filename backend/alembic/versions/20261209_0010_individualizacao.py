"""Separar um animal do lote (individualização).

Novo tipo de movimentação `individualizacao` e `movimentacao_estoque.custo_transferido`, o
custo que o animal leva do lote para o novo registro individual.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-09 10:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0010"
down_revision: str | Sequence[str] | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TIPOS_ANTES = "tipo IN ('entrada', 'baixa_morte', 'baixa_descarte')"
TIPOS_DEPOIS = "tipo IN ('entrada', 'baixa_morte', 'baixa_descarte', 'individualizacao')"


def upgrade() -> None:
    op.drop_constraint("ck_movimentacao_tipo", "movimentacao_estoque", type_="check")
    op.create_check_constraint("ck_movimentacao_tipo", "movimentacao_estoque", TIPOS_DEPOIS)
    op.add_column(
        "movimentacao_estoque",
        sa.Column(
            "custo_transferido", sa.Numeric(12, 2), server_default=sa.text("0"), nullable=False
        ),
    )
    op.create_check_constraint(
        "ck_movimentacao_custo_transferido", "movimentacao_estoque", "custo_transferido >= 0"
    )
    op.create_check_constraint(
        "ck_movimentacao_transferido_so_individualizacao",
        "movimentacao_estoque",
        "tipo = 'individualizacao' OR custo_transferido = 0",
    )


def downgrade() -> None:
    op.execute("DELETE FROM movimentacao_estoque WHERE tipo = 'individualizacao'")
    op.drop_constraint(
        "ck_movimentacao_transferido_so_individualizacao", "movimentacao_estoque", type_="check"
    )
    op.drop_constraint("ck_movimentacao_custo_transferido", "movimentacao_estoque", type_="check")
    op.drop_column("movimentacao_estoque", "custo_transferido")
    op.drop_constraint("ck_movimentacao_tipo", "movimentacao_estoque", type_="check")
    op.create_check_constraint("ck_movimentacao_tipo", "movimentacao_estoque", TIPOS_ANTES)
