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
  const cpiKey = 'zk_sec_' + crypto.randomBytes(24).toString('hex');
  const gpiKey = 'zk_sec_' + crypto.randomBytes(24).toString('hex');
  const nexKey = 'zk_sec_' + crypto.randomBytes(24).toString('hex');

  const cpiComp = await pool.query("SELECT id FROM companies WHERE company_code = 'CPI'");
  const gpiComp = await pool.query("SELECT id FROM companies WHERE company_code = 'GPI'");
  const nexComp = await pool.query("SELECT id FROM companies WHERE company_code = 'NEX'");

  await pool.query("UPDATE site_connectors SET api_key = $1, updated_at = NOW() WHERE company_id = $2", [cpiKey, cpiComp.rows[0].id]);
  await pool.query("UPDATE site_connectors SET api_key = $1, updated_at = NOW() WHERE company_id = $2", [gpiKey, gpiComp.rows[0].id]);
  await pool.query("UPDATE site_connectors SET api_key = $1, updated_at = NOW() WHERE company_id = $2", [nexKey, nexComp.rows[0].id]);

  const connectors = await pool.query(`
    SELECT sc.id, c.company_code, c.company_name, sc.api_key 
    FROM site_connectors sc 
    JOIN companies c ON sc.company_id = c.id
    ORDER BY c.company_code
  `);

  console.log('SUCCESS: Updated connectors in DB:');
  console.log(JSON.stringify(connectors.rows, null, 2));

  // Write updated keys to a JSON file so we can update client configs easily
  const fs = require('fs');
  fs.writeFileSync('./scripts/rotated_keys.json', JSON.stringify({
    CPI: cpiKey,
    GPI: gpiKey,
    NEX: nexKey
  }, null, 2));

  pool.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
