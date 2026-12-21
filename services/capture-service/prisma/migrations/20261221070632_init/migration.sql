-- CreateEnum
CREATE TYPE "capture_job_kind" AS ENUM ('sms', 'receipt_text', 'receipt_image');

-- CreateEnum
CREATE TYPE "capture_job_status" AS ENUM ('pending', 'confirmed', 'failed');

-- CreateTable
CREATE TABLE "capture_jobs" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "kind" "capture_job_kind" NOT NULL,
    "status" "capture_job_status" NOT NULL DEFAULT 'pending',
    "source_text" TEXT NOT NULL,
    "drafts_json" TEXT NOT NULL,
    "transaction_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),

    CONSTRAINT "capture_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "capture_jobs_workspace_id_created_at_idx" ON "capture_jobs"("workspace_id", "created_at");
