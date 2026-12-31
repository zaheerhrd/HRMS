const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'HRMS',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'zaheerhr'
});

async function main() {
  console.log('1. Creating composite index on (employee_id, punch_time)...');
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_attendance_punches_emp_punchtime 
    ON attendance_punches (employee_id, punch_time);
  `);
  console.log('Index created successfully.');

  console.log('2. Creating deduplication trigger function...');
  await pool.query(`
    CREATE OR REPLACE FUNCTION fn_dedup_attendance_punches()
    RETURNS TRIGGER AS $$
    BEGIN
      -- Deduplicate: If another punch for the same employee exists within +/- 60 seconds, drop it
      IF EXISTS (
        SELECT 1 FROM attendance_punches
        WHERE employee_id = NEW.employee_id
          AND punch_time >= NEW.punch_time - INTERVAL '60 seconds'
          AND punch_time <= NEW.punch_time + INTERVAL '60 seconds'
          AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      ) THEN
        RETURN NULL; -- Discard duplicate at DB engine level
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  console.log('3. Attaching trigger to attendance_punches table...');
  await pool.query(`
    DROP TRIGGER IF EXISTS trg_dedup_attendance_punches ON attendance_punches;
    CREATE TRIGGER trg_dedup_attendance_punches
    BEFORE INSERT ON attendance_punches
    FOR EACH ROW
    EXECUTE FUNCTION fn_dedup_attendance_punches();
  `);
  console.log('Deduplication trigger attached successfully.');

  const triggers = await pool.query(`
    SELECT trigger_name, event_manipulation, event_object_table 
    FROM information_schema.triggers 
    WHERE event_object_table = 'attendance_punches';
  `);
  console.log('Verified Triggers on attendance_punches:', triggers.rows);

  pool.end();
}

main().catch(err => {
  console.error('Migration error:', err);
  process.exit(1);
});
