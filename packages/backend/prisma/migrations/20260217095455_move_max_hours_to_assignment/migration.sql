-- AlterTable: Add max_deployable_hours to employee_location_assignments
ALTER TABLE "employee_location_assignments" ADD COLUMN "max_deployable_hours" DECIMAL(4,1);

-- Data migration: copy existing employee max_deployable_hours to all their assignments
UPDATE "employee_location_assignments"
SET "max_deployable_hours" = e."max_deployable_hours"
FROM "employees" e
WHERE "employee_location_assignments"."employee_id" = e."id"
  AND e."max_deployable_hours" IS NOT NULL;

-- AlterTable: Remove max_deployable_hours from employees
ALTER TABLE "employees" DROP COLUMN "max_deployable_hours";
