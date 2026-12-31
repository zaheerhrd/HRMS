import { db } from '../../db/index.js';
import { sql } from 'drizzle-orm';
import { performanceCycles, companies, users } from '../../db/schema.js';

async function migrate() {
  console.log('🔄 Running database schema migration for performance_cycles, benefit_policies, and training_sessions...');

  // 1. Performance cycles: drop column "150" and ensure cycle_name is NOT NULL
  await db.execute(sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'performance_cycles' AND column_name = '150'
      ) THEN
        ALTER TABLE performance_cycles DROP COLUMN "150";
        RAISE NOTICE 'Dropped phantom column "150" from performance_cycles';
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'performance_cycles' AND column_name = 'cycle_name'
      ) THEN
        ALTER TABLE performance_cycles ADD COLUMN cycle_name VARCHAR(150);
        RAISE NOTICE 'Added column cycle_name to performance_cycles';
      END IF;

      ALTER TABLE performance_cycles ALTER COLUMN cycle_name SET NOT NULL;
    END $$;
  `);
  console.log('✅ performance_cycles schema updated.');

  // 2. Benefit policies: rename column "200" to policy_name
  await db.execute(sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'benefit_policies' AND column_name = '200'
      ) THEN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'benefit_policies' AND column_name = 'policy_name'
        ) THEN
          ALTER TABLE benefit_policies RENAME COLUMN "200" TO policy_name;
          RAISE NOTICE 'Renamed column "200" to policy_name in benefit_policies';
        ELSE
          ALTER TABLE benefit_policies DROP COLUMN "200";
          RAISE NOTICE 'Dropped duplicate column "200" from benefit_policies';
        END IF;
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'benefit_policies' AND column_name = 'policy_name'
      ) THEN
        ALTER TABLE benefit_policies ALTER COLUMN policy_name SET NOT NULL;
      END IF;
    END $$;
  `);
  console.log('✅ benefit_policies schema updated.');

  // 3. Training sessions: rename column "150" to organizer
  await db.execute(sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'training_sessions' AND column_name = '150'
      ) THEN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = 'public' AND table_name = 'training_sessions' AND column_name = 'organizer'
        ) THEN
          ALTER TABLE training_sessions RENAME COLUMN "150" TO organizer;
          RAISE NOTICE 'Renamed column "150" to organizer in training_sessions';
        ELSE
          ALTER TABLE training_sessions DROP COLUMN "150";
          RAISE NOTICE 'Dropped duplicate column "150" from training_sessions';
        END IF;
      END IF;
    END $$;
  `);
  console.log('✅ training_sessions schema updated.');

  // 4. Test creating a performance cycle to verify the exact query that failed for the user
  console.log('Testing creation of a performance cycle with Drizzle...');
  const [comp] = await db.select().from(companies).limit(1);
  const [adminUser] = await db.select().from(users).limit(1);

  if (comp) {
    const testCycleCode = 'CYC-' + Date.now();
    const [inserted] = await db
      .insert(performanceCycles)
      .values({
        companyId: comp.id,
        cycleCode: testCycleCode,
        cycleName: 'Annual Appraisal Cycle ' + new Date().getFullYear(),
        cycleType: 'ANNUAL',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        goalSettingStart: '2026-01-15',
        goalSettingEnd: '2026-02-15',
        selfAppraisalStart: '2026-11-01',
        selfAppraisalEnd: '2026-11-28',
        supervisorAppraisalStart: '2026-11-29',
        supervisorAppraisalEnd: '2026-12-10',
        status: 'OPEN',
        description: 'Organizational performance review cycle test',
        createdBy: adminUser?.id || null,
      })
      .returning();

    console.log('🎉 Successfully created performance cycle:', {
      id: inserted.id,
      cycleCode: inserted.cycleCode,
      cycleName: inserted.cycleName,
      status: inserted.status,
    });
  } else {
    console.log('No company found to run insert test.');
  }

  process.exit(0);
}

migrate().catch(err => {
  console.error('Migration error:', err);
  process.exit(1);
});
