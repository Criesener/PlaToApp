/*
  Warnings:

  - You are about to drop the column `is_critical` on the `locations` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "location_exception_intervals" ADD COLUMN     "is_critical" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "location_operating_intervals" ADD COLUMN     "is_critical" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "locations" DROP COLUMN "is_critical";
