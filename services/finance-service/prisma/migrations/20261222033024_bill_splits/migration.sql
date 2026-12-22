-- CreateTable
CREATE TABLE "bill_splits" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "people" TEXT NOT NULL,
    "assignments" TEXT NOT NULL DEFAULT '[]',
    "shares" TEXT NOT NULL DEFAULT '[]',
    "excluded_item_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bill_splits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bill_splits_transaction_id_key" ON "bill_splits"("transaction_id");

-- CreateIndex
CREATE INDEX "bill_splits_workspace_id_idx" ON "bill_splits"("workspace_id");

-- AddForeignKey
ALTER TABLE "bill_splits" ADD CONSTRAINT "bill_splits_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
