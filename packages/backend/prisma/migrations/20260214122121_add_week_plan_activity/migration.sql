-- CreateTable
CREATE TABLE "week_plan_activities" (
    "id" TEXT NOT NULL,
    "week_plan_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "user_id" TEXT,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "week_plan_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "week_plan_activities_week_plan_id_created_at_idx" ON "week_plan_activities"("week_plan_id", "created_at");

-- AddForeignKey
ALTER TABLE "week_plan_activities" ADD CONSTRAINT "week_plan_activities_week_plan_id_fkey" FOREIGN KEY ("week_plan_id") REFERENCES "week_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "week_plan_activities" ADD CONSTRAINT "week_plan_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
