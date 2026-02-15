-- AlterTable
ALTER TABLE "recurring_meetings" ADD COLUMN     "anchor_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "recurrence_weeks" INTEGER NOT NULL DEFAULT 1;
