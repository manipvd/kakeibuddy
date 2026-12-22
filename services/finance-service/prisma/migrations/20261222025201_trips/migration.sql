-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "trip_assignment" TEXT,
ADD COLUMN     "trip_id" TEXT;

-- CreateTable
CREATE TABLE "trips" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "budget_minor" BIGINT,
    "currency" TEXT,
    "color" TEXT NOT NULL DEFAULT '#0f766e',
    "notes" TEXT,
    "people" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trips_workspace_id_start_date_end_date_idx" ON "trips"("workspace_id", "start_date", "end_date");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
