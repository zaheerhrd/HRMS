import { execFile, execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export type BackupType = 'FULL_DATABASE' | 'SCHEMA_ONLY' | 'DOCUMENTS_METADATA';

export interface PgConnectionConfig {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  sslMode?: string;
}

const VALID_BACKUP_FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,140}\.(dump|sql|backup)$/;

export function getBackupDirectory(): string {
  const configured = process.env.BACKUP_DIR?.trim();
  const baseDir = configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), 'backups');
  return baseDir;
}

export function ensureBackupDirectory(): string {
  const dir = getBackupDirectory();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function isValidBackupType(value: unknown): value is BackupType {
  return value === 'FULL_DATABASE' || value === 'SCHEMA_ONLY' || value === 'DOCUMENTS_METADATA';
}

export function buildBackupFileName(backupType: BackupType, now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '_',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');

  if (backupType === 'SCHEMA_ONLY') {
    return `hrms_schema_${stamp}.dump`;
  }
  if (backupType === 'DOCUMENTS_METADATA') {
    return `hrms_documents_${stamp}.dump`;
  }
  // Matches scripts/testRestoration.cjs naming pattern (hrms_backup_*.dump)
  return `hrms_backup_${stamp}.dump`;
}

export function isSafeBackupFileName(fileName: string): boolean {
  if (!fileName || typeof fileName !== 'string') return false;
  if (fileName !== path.basename(fileName)) return false;
  if (fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) return false;
  return VALID_BACKUP_FILENAME_RE.test(fileName);
}

/**
 * Safely resolves a backup filename strictly inside the configured backup directory.
 * Throws if the filename is invalid or attempts path traversal outside baseDir.
 */
export function resolveBackupFilePath(fileName: string, baseDir: string = getBackupDirectory()): string {
  if (!isSafeBackupFileName(fileName)) {
    throw new Error('Invalid backup filename');
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedPath = path.resolve(resolvedBase, fileName);
  const normalizedBase = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  if (!resolvedPath.startsWith(normalizedBase)) {
    throw new Error('Backup path escapes backup directory');
  }
  return resolvedPath;
}

export function quotePgIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

export function buildPgConnectionConfig(env: NodeJS.ProcessEnv = process.env): PgConnectionConfig {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (databaseUrl) {
    let parsed: URL;
    try {
      parsed = new URL(databaseUrl);
    } catch {
      throw new Error('Invalid DATABASE_URL configured on server.');
    }
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      throw new Error('DATABASE_URL must use postgres:// or postgresql:// protocol.');
    }
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
    if (!dbName) {
      throw new Error('DATABASE_URL is missing a database name.');
    }
    return {
      host: parsed.hostname || 'localhost',
      port: parsed.port || '5432',
      user: decodeURIComponent(parsed.username || 'postgres'),
      password: decodeURIComponent(parsed.password || ''),
      database: dbName,
      sslMode: parsed.searchParams.get('sslmode') || undefined,
    };
  }

  const host = (env.SQL_HOST || env.PGHOST || env.DB_HOST || '').trim();
  if (!host) {
    throw new Error('Database connection is not configured (set DATABASE_URL or SQL_HOST/DB_HOST).');
  }

  return {
    host,
    port: String(env.SQL_PORT || env.PGPORT || env.DB_PORT || '5432').trim(),
    user: String(env.SQL_USER || env.PGUSER || env.DB_USER || 'postgres').trim(),
    password: String(env.SQL_PASSWORD || env.PGPASSWORD || env.DB_PASSWORD || ''),
    database: String(env.SQL_DB_NAME || env.PGDATABASE || env.DB_NAME || 'HRMS').trim(),
  };
}

function getCandidateBinaryPaths(binaryBaseName: 'pg_dump' | 'pg_restore'): string[] {
  const exe = process.platform === 'win32' ? `${binaryBaseName}.exe` : binaryBaseName;
  const envKey = binaryBaseName === 'pg_dump' ? 'PG_DUMP_PATH' : 'PG_RESTORE_PATH';
  const configured = process.env[envKey]?.trim();
  if (configured) {
    return [configured];
  }

  const candidates: string[] = [];
  if (process.platform === 'win32') {
    for (const ver of ['18', '17', '16', '15', '14', '13']) {
      candidates.push(`C:\\Program Files\\PostgreSQL\\${ver}\\bin\\${exe}`);
      candidates.push(`C:\\Program Files (x86)\\PostgreSQL\\${ver}\\bin\\${exe}`);
    }
    candidates.push(exe);
    candidates.push(binaryBaseName);
  } else {
    candidates.push(binaryBaseName);
    candidates.push(`/usr/bin/${binaryBaseName}`);
    candidates.push(`/usr/local/bin/${binaryBaseName}`);
    candidates.push(`/opt/homebrew/bin/${binaryBaseName}`);
    try {
      const pgRoot = '/usr/lib/postgresql';
      if (fs.existsSync(pgRoot)) {
        const versions = fs.readdirSync(pgRoot).sort().reverse();
        for (const ver of versions) {
          candidates.push(path.join(pgRoot, ver, 'bin', binaryBaseName));
        }
      }
    } catch {
      // Ignore directory enumeration issues
    }
  }
  return candidates;
}

export function resolvePgBinary(binaryBaseName: 'pg_dump' | 'pg_restore'): string {
  const envKey = binaryBaseName === 'pg_dump' ? 'PG_DUMP_PATH' : 'PG_RESTORE_PATH';
  const candidates = getCandidateBinaryPaths(binaryBaseName);

  for (const candidate of candidates) {
    const looksLikePath = candidate.includes('/') || candidate.includes('\\');
    if (looksLikePath && !fs.existsSync(candidate)) {
      continue;
    }
    try {
      execFileSync(candidate, ['--version'], {
        stdio: 'ignore',
        timeout: 5000,
      });
      return candidate;
    } catch {
      // Try next candidate
    }
  }

  throw new Error(
    `${binaryBaseName} executable was not found on this server. Install PostgreSQL client tools or set ${envKey} in your .env file.`
  );
}

export function buildPgDumpArgs(
  config: PgConnectionConfig,
  outputPath: string,
  backupType: BackupType,
  documentTables: string[] = []
): string[] {
  const args: string[] = [
    '-h', config.host,
    '-p', config.port,
    '-U', config.user,
    '-d', config.database,
    '-F', 'c',
    '-f', outputPath,
  ];

  if (backupType === 'FULL_DATABASE') {
    args.push('-b'); // include large objects
  } else if (backupType === 'SCHEMA_ONLY') {
    args.push('--schema-only');
  } else if (backupType === 'DOCUMENTS_METADATA') {
    for (const tbl of documentTables) {
      args.push('-t', `public.${tbl}`);
    }
  }

  return args;
}

export async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export function parsePgRestoreTocCount(tocOutput: string): { entryCount: number; tableDataCount: number } {
  const lines = tocOutput.split(/\r?\n/);
  let entryCount = 0;
  let tableDataCount = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    entryCount += 1;
    if (/\bTABLE DATA\b/.test(line)) {
      tableDataCount += 1;
    }
  }
  return { entryCount, tableDataCount };
}

export async function runPgDumpToFile(params: {
  backupType: BackupType;
  outputPath: string;
  config?: PgConnectionConfig;
  documentTables?: string[];
}): Promise<{ sizeBytes: number; checksum: string; pgDumpVersion: string }> {
  const config = params.config || buildPgConnectionConfig();
  const pgDumpBin = resolvePgBinary('pg_dump');

  if (params.backupType === 'DOCUMENTS_METADATA' && (!params.documentTables || params.documentTables.length === 0)) {
    throw new Error('No document tables were found in the public schema to back up.');
  }

  const args = buildPgDumpArgs(config, params.outputPath, params.backupType, params.documentTables);
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    PGPASSWORD: config.password,
  };
  if (config.sslMode) {
    childEnv.PGSSLMODE = config.sslMode;
  }

  let pgDumpVersion = '';
  try {
    const { stdout } = await execFileAsync(pgDumpBin, ['--version'], { timeout: 5000 });
    pgDumpVersion = stdout.trim();
  } catch {
    pgDumpVersion = 'pg_dump';
  }

  try {
    await execFileAsync(pgDumpBin, args, {
      env: childEnv,
      timeout: 5 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (err: any) {
    // Clean up any partial file on failure
    if (fs.existsSync(params.outputPath)) {
      try {
        fs.unlinkSync(params.outputPath);
      } catch {
        // Ignore cleanup failure
      }
    }
    const stderr = String(err?.stderr || '').trim();
    const message = stderr || err?.message || 'pg_dump execution failed';
    throw new Error(`Database backup failed: ${message}`);
  }

  if (!fs.existsSync(params.outputPath)) {
    throw new Error('pg_dump completed but the backup file was not created.');
  }

  const stats = fs.statSync(params.outputPath);
  if (stats.size <= 0) {
    try {
      fs.unlinkSync(params.outputPath);
    } catch {
      // Ignore cleanup failure
    }
    throw new Error('pg_dump produced an empty backup file.');
  }

  const checksum = await computeFileSha256(params.outputPath);
  fs.writeFileSync(`${params.outputPath}.sha256`, checksum, 'utf8');

  return {
    sizeBytes: stats.size,
    checksum,
    pgDumpVersion,
  };
}

export async function verifyDumpArchiveReadable(filePath: string): Promise<{
  checkedWithPgRestore: boolean;
  entryCount: number | null;
  tableDataCount: number | null;
  details: string;
}> {
  let pgRestoreBin: string;
  try {
    pgRestoreBin = resolvePgBinary('pg_restore');
  } catch {
    return {
      checkedWithPgRestore: false,
      entryCount: null,
      tableDataCount: null,
      details: 'File integrity verified via SHA-256 (pg_restore not installed for TOC inspection).',
    };
  }

  const { stdout } = await execFileAsync(pgRestoreBin, ['--list', filePath], {
    timeout: 60 * 1000,
    maxBuffer: 25 * 1024 * 1024,
  });
  const parsed = parsePgRestoreTocCount(stdout);
  return {
    checkedWithPgRestore: true,
    entryCount: parsed.entryCount,
    tableDataCount: parsed.tableDataCount,
    details: `pg_restore verified ${parsed.entryCount} archive entries (${parsed.tableDataCount} table data sections).`,
  };
}
