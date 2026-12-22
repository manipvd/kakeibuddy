-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "transaction_type" ADD VALUE 'refund';
ALTER TYPE "transaction_type" ADD VALUE 'savings';
ALTER TYPE "transaction_type" ADD VALUE 'investment';

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "exclude_from_stats" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "expense_items" JSONB,
ADD COLUMN     "is_reviewed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "receipt_images" JSONB;
