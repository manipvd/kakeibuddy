-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "logo_data_url" TEXT,
ADD COLUMN     "smtp_from_email" TEXT,
ADD COLUMN     "smtp_from_name" TEXT,
ADD COLUMN     "smtp_host" TEXT,
ADD COLUMN     "smtp_password" TEXT,
ADD COLUMN     "smtp_port" INTEGER,
ADD COLUMN     "smtp_secure" BOOLEAN,
ADD COLUMN     "smtp_username" TEXT;
