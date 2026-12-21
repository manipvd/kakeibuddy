-- CreateTable
CREATE TABLE "loans" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "principal_minor" BIGINT NOT NULL,
    "interest_rate_bps" INTEGER NOT NULL,
    "term_months" INTEGER NOT NULL,
    "emi_minor" BIGINT NOT NULL,
    "start_date" DATE NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loan_schedule_entries" (
    "id" TEXT NOT NULL,
    "loan_id" TEXT NOT NULL,
    "installment_no" INTEGER NOT NULL,
    "due_on" DATE NOT NULL,
    "principal_minor" BIGINT NOT NULL,
    "interest_minor" BIGINT NOT NULL,
    "total_minor" BIGINT NOT NULL,
    "paid_at" TIMESTAMP(3),

    CONSTRAINT "loan_schedule_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "loans_workspace_id_idx" ON "loans"("workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "loans_workspace_id_account_id_key" ON "loans"("workspace_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "loan_schedule_entries_loan_id_installment_no_key" ON "loan_schedule_entries"("loan_id", "installment_no");

-- AddForeignKey
ALTER TABLE "loan_schedule_entries" ADD CONSTRAINT "loan_schedule_entries_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
