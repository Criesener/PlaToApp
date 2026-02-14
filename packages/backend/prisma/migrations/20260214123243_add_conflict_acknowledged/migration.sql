-- AlterTable
ALTER TABLE "schedule_slots" ADD COLUMN     "conflict_acknowledged" BOOLEAN NOT NULL DEFAULT false;
