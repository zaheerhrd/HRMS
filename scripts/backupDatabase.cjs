const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();

const PG_DUMP_PATH = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe';
const BACKUP_DIR = path.resolve(__dirname, '../backups');

function generateBackup() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }

  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'zaheerhr';
  const dbName = process.env.DB_NAME || 'HRMS';

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const dumpFileName = `hrms_backup_${timestamp}.dump`;
  const dumpFilePath = path.join(BACKUP_DIR, dumpFileName);

  console.log(`[Backup] Starting genuine PostgreSQL backup of database "${dbName}"...`);
  console.log(`[Backup] Output file: ${dumpFilePath}`);

  const env = {
    ...process.env,
    PGPASSWORD: password,
  };

  // Custom compressed format (-F c) preserves all blobs, schemas, constraints, and tables
  const cmd = `"${PG_DUMP_PATH}" -h ${host} -p ${port} -U ${user} -F c -b -v -f "${dumpFilePath}" "${dbName}"`;
  execSync(cmd, { env, stdio: 'inherit' });

  const stats = fs.statSync(dumpFilePath);
  console.log(`[Backup] Completed successfully. Size: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`);

  // Generate SHA-256 Checksum for integrity validation
  const fileBuffer = fs.readFileSync(dumpFilePath);
  const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const checksumFilePath = `${dumpFilePath}.sha256`;
  fs.writeFileSync(checksumFilePath, hash);
  console.log(`[Backup] SHA-256 Checksum: ${hash}`);

  // Backup rotation: keep 7 most recent backups
  const existingDumps = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('hrms_backup_') && f.endsWith('.dump'))
    .sort()
    .reverse();

  if (existingDumps.length > 7) {
    const toRemove = existingDumps.slice(7);
    for (const f of toRemove) {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, f));
        const cPath = path.join(BACKUP_DIR, `${f}.sha256`);
        if (fs.existsSync(cPath)) fs.unlinkSync(cPath);
        console.log(`[Backup Rotation] Pruned old backup: ${f}`);
      } catch (_) {}
    }
  }

  return { dumpFilePath, checksumFilePath, sizeBytes: stats.size, hash };
}

if (require.main === module) {
  try {
    generateBackup();
  } catch (err) {
    console.error('[Backup Failed]:', err);
    process.exit(1);
  }
}

module.exports = { generateBackup };
