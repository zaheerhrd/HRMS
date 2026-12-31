const crypto = require('crypto');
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
  const user = (await pool.query("SELECT id FROM users WHERE email = 'zaheer.hrd@gmail.com'")).rows[0];
  const token = crypto.randomBytes(32).toString('hex');
  const exp = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await pool.query(
    "INSERT INTO user_sessions (id, user_id, session_token, status, expires_at) VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', $3)",
    [user.id, tokenHash, exp]
  );

  const res = await fetch('http://localhost:3000/api/mss/reports?type=ATTENDANCE&startDate=2026-10-15&endDate=2026-11-14', {
    headers: {
      'Authorization': 'Bearer ' + token,
      'Cookie': 'hrms_session=' + token
    }
  });

  console.log('Report HTTP Status:', res.status);
  const data = await res.json();
  console.log('Report Body:', data);
  const records = data.records || [];
  console.log('Records returned:', records.length);
  if (records.length > 0) {
    console.log('Fields in row 1:', Object.keys(records[0]));
    console.log('Does row 1 have raw id?:', 'id' in records[0]);
    console.log('Row 1 sample:', records[0]);
  }
  pool.end();
}

main().catch(console.error);
