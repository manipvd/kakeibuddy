-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "account_type" ADD VALUE 'real_estate';
ALTER TYPE "account_type" ADD VALUE 'provident_fund';
ALTER TYPE "account_type" ADD VALUE 'bnpl';
ALTER TYPE "account_type" ADD VALUE 'foreign_currency';
ALTER TYPE "account_type" ADD VALUE 'joint';

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "account_number" TEXT,
ADD COLUMN     "is_joint" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "maturity_date" DATE,
ADD COLUMN     "monthly_contribution_minor" BIGINT,
ADD COLUMN     "payment_due_day" INTEGER,
ADD COLUMN     "total_loan_amount_minor" BIGINT;

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "goal_id" TEXT,
ADD COLUMN     "labels" TEXT[] DEFAULT ARRAY[]::TEXT[];
