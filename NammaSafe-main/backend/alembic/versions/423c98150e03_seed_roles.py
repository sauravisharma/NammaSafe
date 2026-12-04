"""Install the application role catalog."""

import sqlalchemy as sa
from alembic import op

revision = "423c98150e03"
down_revision = "38f00d8d5d2a"
branch_labels = None
depends_on = None


def upgrade():
    table = sa.table("roles", sa.column("name", sa.String(20)))
    op.bulk_insert(table, [{"name": role} for role in ("citizen", "reviewer", "officer", "administrator")])


def downgrade():
    table = sa.table("roles", sa.column("name", sa.String(20)))
    op.execute(table.delete().where(table.c.name.in_(["citizen", "reviewer", "officer", "administrator"])))

