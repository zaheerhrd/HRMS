const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'HRMS',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'zaheerhr'
});

async function test() {
  const emp = (await pool.query('SELECT id, company_id FROM employees LIMIT 1')).rows[0];
  const now = new Date('2026-11-15T08:00:00Z');
  const nowPlus30s = new Date('2026-11-15T08:00:30Z');

  // Clean test punches if any
  await pool.query('DELETE FROM attendance_punches WHERE employee_id = $1 AND punch_time >= $2 AND punch_time <= $3', [emp.id, '2026-11-15T07:59:00Z', '2026-11-15T08:02:00Z']);

  const r1 = await pool.query('INSERT INTO attendance_punches (id, company_id, employee_id, punch_time, punch_date, punch_type, punch_source) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6) RETURNING id',
    [emp.company_id, emp.id, now, '2026-11-15', 'CHECK_IN', 'TEST']);
  console.log('Insert 1 (t=0s):', r1.rowCount > 0 ? 'SUCCESS' : 'SKIPPED');

  const r2 = await pool.query('INSERT INTO attendance_punches (id, company_id, employee_id, punch_time, punch_date, punch_type, punch_source) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6) RETURNING id',
    [emp.company_id, emp.id, nowPlus30s, '2026-11-15', 'CHECK_IN', 'TEST']);
  console.log('Insert 2 (t=30s duplicate window):', r2.rowCount > 0 ? 'FAILED (Was inserted)' : 'SUCCESS (Silently suppressed by DB trigger)');

  // Clean test punch
  await pool.query('DELETE FROM attendance_punches WHERE employee_id = $1 AND punch_time >= $2 AND punch_time <= $3', [emp.id, '2026-11-15T07:59:00Z', '2026-11-15T08:02:00Z']);
  pool.end();
}

test().catch(console.error);
