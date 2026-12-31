import 'dotenv/config';
import { db } from '../../db/index.ts';
import { sql } from 'drizzle-orm';

async function migrate() {
  console.log('🔄 Upgrading reporting_saved_reports table...');

  await db.execute(sql`
    ALTER TABLE reporting_saved_reports
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS column_aliases JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS column_order JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS date_range_config JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS summary_calculations JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS sharing_scope VARCHAR(30) DEFAULT 'PRIVATE',
    ADD COLUMN IF NOT EXISTS shared_roles JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS run_count INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT now();

    ALTER TABLE reporting_saved_reports
    ALTER COLUMN created_at SET DEFAULT now(),
    ALTER COLUMN updated_at SET DEFAULT now();
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_reporting_saved_reports_company ON reporting_saved_reports(company_id);
    CREATE INDEX IF NOT EXISTS idx_reporting_saved_reports_created_by ON reporting_saved_reports(created_by);
    CREATE INDEX IF NOT EXISTS idx_reporting_saved_reports_category ON reporting_saved_reports(category);
    CREATE INDEX IF NOT EXISTS idx_reporting_saved_reports_dataset ON reporting_saved_reports(dataset);
  `);

  console.log('✅ reporting_saved_reports table upgraded successfully.');
  process.exit(0);
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
