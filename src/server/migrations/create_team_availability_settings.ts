import { db } from '../../db/index.ts';
import { sql } from 'drizzle-orm';

async function migrate() {
  console.log('🚀 Running migration: create_team_availability_settings...');

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "team_availability_settings" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "manager_employee_id" uuid NOT NULL REFERENCES "employees"("id") ON DELETE CASCADE,
      "department_id" uuid REFERENCES "departments"("id") ON DELETE SET NULL,
      "min_staffing_threshold" integer NOT NULL DEFAULT 5,
      "min_staffing_percentage" numeric(5, 2) NOT NULL DEFAULT '70.00',
      "alert_enabled" boolean NOT NULL DEFAULT true,
      "created_at" timestamp with time zone NOT NULL DEFAULT now(),
      "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
      CONSTRAINT "uq_mgr_team_avail_settings" UNIQUE ("manager_employee_id")
    );

    CREATE INDEX IF NOT EXISTS "idx_team_avail_settings_mgr" ON "team_availability_settings" ("manager_employee_id");
    CREATE INDEX IF NOT EXISTS "idx_team_avail_settings_dept" ON "team_availability_settings" ("department_id");
  `);

  console.log('✅ team_availability_settings table created successfully.');
  process.exit(0);
}

migrate().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
