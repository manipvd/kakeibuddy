-- CreateTable
CREATE TABLE "kakeibo_months" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "income_minor" BIGINT NOT NULL,
    "fixed_expenses_minor" BIGINT NOT NULL,
    "savings_goal_minor" BIGINT NOT NULL,
    "reflection_notes" TEXT,
    "is_setup_complete" BOOLEAN NOT NULL DEFAULT true,
    "is_reflection_complete" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kakeibo_months_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kakeibo_months_workspace_id_idx" ON "kakeibo_months"("workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "kakeibo_months_workspace_id_month_key" ON "kakeibo_months"("workspace_id", "month");
