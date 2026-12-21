-- CreateEnum
CREATE TYPE "budget_scope" AS ENUM ('overall', 'pillar', 'category');

-- CreateEnum
CREATE TYPE "kakeibo_pillar" AS ENUM ('needs', 'wants', 'cultural', 'unexpected');

-- CreateEnum
CREATE TYPE "goal_status" AS ENUM ('active', 'reached', 'archived');

-- CreateEnum
CREATE TYPE "recurrence_frequency" AS ENUM ('daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly');

-- CreateEnum
CREATE TYPE "recurring_type" AS ENUM ('expense', 'income');

-- CreateTable
CREATE TABLE "budgets" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "scope" "budget_scope" NOT NULL,
    "scope_key" TEXT NOT NULL,
    "category_id" TEXT,
    "kakeibo_pillar" "kakeibo_pillar",
    "limit_minor" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goals" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target_minor" BIGINT NOT NULL,
    "saved_minor" BIGINT NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "target_date" DATE,
    "linked_account_id" TEXT,
    "status" "goal_status" NOT NULL DEFAULT 'active',
    "color" TEXT NOT NULL DEFAULT '#0ea5e9',
    "icon" TEXT NOT NULL DEFAULT 'target',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurring_rules" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "category_id" TEXT,
    "type" "recurring_type" NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "payee" TEXT,
    "notes" TEXT,
    "frequency" "recurrence_frequency" NOT NULL,
    "next_run_on" DATE NOT NULL,
    "ends_on" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recurring_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "budgets_workspace_id_month_idx" ON "budgets"("workspace_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_workspace_id_month_scope_key_key" ON "budgets"("workspace_id", "month", "scope_key");

-- CreateIndex
CREATE INDEX "goals_workspace_id_status_idx" ON "goals"("workspace_id", "status");

-- CreateIndex
CREATE INDEX "recurring_rules_workspace_id_is_active_next_run_on_idx" ON "recurring_rules"("workspace_id", "is_active", "next_run_on");
