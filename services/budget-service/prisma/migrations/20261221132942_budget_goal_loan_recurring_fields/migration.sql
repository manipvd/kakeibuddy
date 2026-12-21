-- CreateEnum
CREATE TYPE "loan_type" AS ENUM ('home_loan', 'car_loan', 'personal_loan', 'education_loan', 'business_loan', 'other');

-- AlterEnum
ALTER TYPE "recurring_type" ADD VALUE 'transfer';

-- AlterTable
ALTER TABLE "budgets" ADD COLUMN     "alert_threshold_pct" INTEGER,
ADD COLUMN     "color" TEXT NOT NULL DEFAULT '#0f766e',
ADD COLUMN     "name" TEXT;

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "notes" TEXT,
ALTER COLUMN "color" SET DEFAULT '#0f766e';

-- AlterTable
ALTER TABLE "loans" ADD COLUMN     "default_paid_from_account_id" TEXT,
ADD COLUMN     "lender_name" TEXT,
ADD COLUMN     "loan_type" "loan_type",
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "recurring_rules" ADD COLUMN     "autopay" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "transfer_account_id" TEXT,
ADD COLUMN     "weekdays_only" BOOLEAN NOT NULL DEFAULT false;
