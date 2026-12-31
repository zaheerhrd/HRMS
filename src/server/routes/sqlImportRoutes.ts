import { Router, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import readline from 'readline';
import { createPool, db } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';
import { type AuthRequest } from '../../middleware/auth.ts';

export const sqlImportRouter = Router();

const MAX_UPLOAD_BYTES = 300 * 1024 * 1024; // 300 MB
const RECOMMENDED_CHUNK_BYTES = 1024 * 1024; // 1 MB raw (base64 ~1.33 MB)
const BATCH_SIZE = 50;
const MAX_FK_PASSES = 6;
const MAX_ERROR_SAMPLES = 100;
const JOB_TTL_MS = 30 * 60 * 1000; // 30 minutes

type JobStatus = 'UPLOADING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';

interface ErrorSample {
  table: string;
  code: string;
  message: string;
}

interface SqlImportJob {
  id: string;
  userId: string;
  fileName: string;
  fileSize: number;
  skipDuplicates: boolean;
  isGzip: boolean;
  tempFilePath: string;
  nextChunkIndex: number;
  bytesReceived: number;
  status: JobStatus;
  phase: string;
  totalStatements: number;
  processedStatements: number;
  insertedRows: number;
  skippedDuplicates: number;
  skippedStatements: number;
  deferredCount: number;
  errorCount: number;
  currentPass: number;
  maxPasses: number;
  currentTable: string;
  errorsSample: ErrorSample[];
  skippedTables: Set<string>;
  skippedColumns: Set<string>;
  cancelRequested: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  message: string;
  createdAt: number;
}

const jobs = new Map<string, SqlImportJob>();

// Periodic cleanup of expired jobs and temp files
setInterval(() => {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (job.status !== 'PROCESSING' && now - job.createdAt > JOB_TTL_MS) {
      safeUnlink(job.tempFilePath);
      jobs.delete(id);
    }
  }
}, 5 * 60 * 1000);

function safeUnlink(filePath: string) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function escapeIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function extractTableNameFromInsert(stmt: string): string {
  const m = stmt.match(/^\s*INSERT\s+INTO\s+(?:(?:"[^"]+"|[a-zA-Z0-9_]+)\.)?(?:"([^"]+)"|([a-zA-Z0-9_]+))/i);
  return (m?.[1] || m?.[2] || 'unknown').toLowerCase();
}

function isAllowedDataStatement(stmt: string): 'INSERT' | 'SETVAL' | 'SKIP' {
  const trimmed = stmt.trim();
  if (!trimmed) return 'SKIP';
  if (/^INSERT\s+INTO\s+/i.test(trimmed)) {
    return 'INSERT';
  }
  if (/^SELECT\s+(?:pg_catalog\.)?setval\s*\(/i.test(trimmed)) {
    return 'SETVAL';
  }
  return 'SKIP';
}

function addErrorSample(job: SqlImportJob, table: string, code: string, message: string) {
  if (job.errorsSample.length >= MAX_ERROR_SAMPLES) return;
  const cleanMsg = String(message || 'Unknown error').slice(0, 220);
  job.errorsSample.push({ table, code: code || 'ERR', message: cleanMsg });
}

function unescapeCopyValue(raw: string): string | null {
  if (raw === '\\N') return null;
  if (!raw.includes('\\')) return raw;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      switch (next) {
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'v': out += '\v'; break;
        case '\\': out += '\\'; break;
        default: out += next; break;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

interface ColumnMeta {
  dataType: string;
  nullable: boolean;
  colDefault: string | null;
}

const NON_TEXT_PG_TYPES = new Set([
  'date',
  'timestamp without time zone',
  'timestamp with time zone',
  'time without time zone',
  'time with time zone',
  'integer',
  'bigint',
  'smallint',
  'numeric',
  'decimal',
  'real',
  'double precision',
  'boolean',
  'uuid',
  'json',
  'jsonb',
]);

function normalizeCopyField(val: string | null, meta: ColumnMeta | undefined, nowIso: string): string | null {
  if (!meta) return val;
  if (val === '' && NON_TEXT_PG_TYPES.has(meta.dataType)) {
    val = null;
  }
  if (val !== null && (meta.dataType === 'integer' || meta.dataType === 'smallint' || meta.dataType === 'bigint')) {
    const trimmed = val.trim();
    if (/^-?\d+\.\d+$/.test(trimmed)) {
      val = String(Math.round(parseFloat(trimmed)));
    }
  }
  if (val === null && !meta.nullable) {
    if (meta.dataType.startsWith('timestamp')) return nowIso;
    if (meta.colDefault) {
      const d = meta.colDefault.trim();
      if (d === 'false' || d === 'true') return d;
      const strM = d.match(/^'([^']*)'(?:::[\w\s]+)?$/);
      if (strM) return strM[1];
      if (/^-?\d+(\.\d+)?$/.test(d)) return d;
    }
    if (meta.dataType === 'boolean') return 'false';
  }
  return val;
}

function buildInsertFromCopy(
  tableIdent: string,
  columns: string[],
  rows: (string | null)[][],
  skipDuplicates: boolean = false
): { sql: string; params: (string | null)[] } {
  const colList = columns.map(escapeIdent).join(', ');
  const params: (string | null)[] = [];
  const rowPlaceholders: string[] = [];
  let p = 1;
  for (const row of rows) {
    const ph: string[] = [];
    for (let c = 0; c < columns.length; c++) {
      ph.push(`$${p++}`);
      params.push(row[c] ?? null);
    }
    rowPlaceholders.push(`(${ph.join(', ')})`);
  }
  const conflictClause = skipDuplicates ? ' ON CONFLICT DO NOTHING' : '';
  return {
    sql: `INSERT INTO ${tableIdent} (${colList}) VALUES ${rowPlaceholders.join(', ')}${conflictClause}`,
    params,
  };
}

function parseCopyHeader(line: string): { schema: string; table: string; columns: string[] } | null {
  const m = line.match(
    /^COPY\s+(?:(?:"([^"]+)"|([a-zA-Z0-9_]+))\.)?(?:"([^"]+)"|([a-zA-Z0-9_]+))\s*\(([^)]+)\)\s+FROM\s+stdin\s*;?\s*$/i
  );
  if (!m) return null;
  const schema = (m[1] || m[2] || 'public').toLowerCase();
  const table = (m[3] || m[4] || '').toLowerCase();
  const rawCols = m[5];
  const columns = rawCols
    .split(',')
    .map((c) => c.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"'))
    .filter(Boolean);
  if (!table || columns.length === 0) return null;
  return { schema, table, columns };
}

function parseGzipMagic(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(2);
    const bytesRead = fs.readSync(fd, buf, 0, 2, 0);
    fs.closeSync(fd);
    return bytesRead === 2 && buf[0] === 0x1f && buf[1] === 0x8b;
  } catch {
    return false;
  }
}

function detectBinaryDumpFormat(buf: Buffer): string | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === 'PGDMP') {
    return 'PostgreSQL custom binary archive (PGDMP). Please re-export using Format: Plain (plain-text .sql) or --data-only --column-inserts.';
  }
  if (buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b) {
    return 'ZIP archive detected. Please extract and upload the plain-text .sql file (or gzip-compressed .sql.gz).';
  }
  return null;
}

function detectBinaryDumpInFile(filePath: string): string | null {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 2) return null;
    if (buf[0] === 0x1f && buf[1] === 0x8b) return null; // Valid gzip
    return detectBinaryDumpFormat(buf.subarray(0, bytesRead));
  } catch {
    return null;
  }
}

/**
 * Checks whether a single SQL statement has finished (outside quotes, comments, and dollar quotes).
 */
class StatementAccumulator {
  private buffer = '';
  private inSingleQuote = false;
  private inDoubleQuote = false;
  private inBlockComment = false;
  private dollarTag: string | null = null;
  private escapeStringNext = false;
  private prevCharWasE = false;
  private inEQuote = false;

  feedLine(line: string): string[] {
    const completed: string[] = [];
    let i = 0;
    const len = line.length;

    // Skip psql meta-commands at start of a new statement
    if (!this.buffer.trim() && line.trimStart().startsWith('\\')) {
      return completed;
    }

    while (i < len) {
      const ch = line[i];
      const next = i + 1 < len ? line[i + 1] : '';

      if (this.inBlockComment) {
        this.buffer += ch;
        if (ch === '*' && next === '/') {
          this.buffer += next;
          this.inBlockComment = false;
          i += 2;
          continue;
        }
        i++;
        continue;
      }

      if (this.dollarTag !== null) {
        if (ch === '$' && line.startsWith(this.dollarTag, i)) {
          this.buffer += this.dollarTag;
          i += this.dollarTag.length;
          this.dollarTag = null;
          continue;
        }
        this.buffer += ch;
        i++;
        continue;
      }

      if (this.inSingleQuote) {
        this.buffer += ch;
        if (this.inEQuote) {
          if (this.escapeStringNext) {
            this.escapeStringNext = false;
            i++;
            continue;
          }
          if (ch === '\\') {
            this.escapeStringNext = true;
            i++;
            continue;
          }
        }
        if (ch === "'") {
          if (next === "'") {
            this.buffer += next;
            i += 2;
            continue;
          }
          this.inSingleQuote = false;
          this.inEQuote = false;
        }
        i++;
        continue;
      }

      if (this.inDoubleQuote) {
        this.buffer += ch;
        if (ch === '"') {
          if (next === '"') {
            this.buffer += next;
            i += 2;
            continue;
          }
          this.inDoubleQuote = false;
        }
        i++;
        continue;
      }

      // Line comment outside quotes
      if (ch === '-' && next === '-') {
        break;
      }

      // Block comment start
      if (ch === '/' && next === '*') {
        this.inBlockComment = true;
        this.buffer += '/*';
        i += 2;
        continue;
      }

      // Dollar-quote start ($tag$ or $$)
      if (ch === '$') {
        const tagMatch = line.slice(i).match(/^\$([a-zA-Z_][a-zA-Z0-9_]*)?\$/);
        if (tagMatch) {
          this.dollarTag = tagMatch[0];
          this.buffer += this.dollarTag;
          i += this.dollarTag.length;
          continue;
        }
      }

      if (ch === "'") {
        this.inSingleQuote = true;
        this.inEQuote = this.prevCharWasE;
        this.escapeStringNext = false;
        this.buffer += ch;
        i++;
        continue;
      }

      if (ch === '"') {
        this.inDoubleQuote = true;
        this.buffer += ch;
        i++;
        continue;
      }

      if (ch === ';') {
        const stmt = this.buffer.trim();
        this.buffer = '';
        this.prevCharWasE = false;
        if (stmt) completed.push(stmt);
        i++;
        continue;
      }

      this.prevCharWasE =
        (ch === 'E' || ch === 'e') &&
        (i === 0 || /[\s,(=(]/.test(line[i - 1]));
      this.buffer += ch;
      i++;
    }

    if (this.buffer.length > 0) {
      this.buffer += '\n';
    }

    return completed;
  }

  flush(): string | null {
    const rest = this.buffer.trim();
    this.buffer = '';
    return rest || null;
  }
}

interface DeferredItem {
  table: string;
  sql: string;
  params?: (string | null)[];
}

async function runBatchItems(
  client: any,
  items: DeferredItem[],
  job: SqlImportJob,
  nextDeferred: DeferredItem[],
  isFinalPass: boolean
) {
  if (items.length === 0) return;

  // Fast path: run batch inside one transaction
  try {
    await client.query('BEGIN');
    let insertedTotal = 0;
    for (const item of items) {
      const res = item.params
        ? await client.query(item.sql, item.params)
        : await client.query(item.sql);
      const count = typeof res?.rowCount === 'number' ? res.rowCount : 1;
      insertedTotal += count;
    }
    await client.query('COMMIT');
    job.insertedRows += insertedTotal;
    if (job.skipDuplicates && insertedTotal < items.length) {
      job.skippedDuplicates += items.length - insertedTotal;
    }
    job.processedStatements += items.length;
    return;
  } catch {
    await client.query('ROLLBACK').catch(() => {});
  }

  // Fallback: execute each statement individually to isolate duplicates / FK ordering
  for (const item of items) {
    if (job.cancelRequested) return;
    try {
      const res = item.params
        ? await client.query(item.sql, item.params)
        : await client.query(item.sql);
      const count = typeof res?.rowCount === 'number' ? res.rowCount : 1;
      job.insertedRows += count;
      if (job.skipDuplicates && count === 0) {
        job.skippedDuplicates += 1;
      }
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === '23505' && job.skipDuplicates) {
        job.skippedDuplicates += 1;
      } else if (code === '23503' && !isFinalPass) {
        nextDeferred.push(item);
      } else if (code === '42P01') {
        job.skippedTables.add(item.table);
        job.skippedStatements += 1;
      } else {
        job.errorCount += 1;
        addErrorSample(job, item.table, code, err?.message || 'Insert failed');
      }
    }
    job.processedStatements += 1;
  }
}

async function executeImportJob(job: SqlImportJob) {
  job.status = 'PROCESSING';
  job.phase = 'Validating uploaded SQL file...';
  job.startedAt = Date.now();
  job.message = 'Starting import into Cloud SQL...';

  const binaryErr = detectBinaryDumpInFile(job.tempFilePath);
  if (binaryErr) {
    job.status = 'FAILED';
    job.phase = 'Unsupported File Format';
    job.finishedAt = Date.now();
    job.message = binaryErr;
    addErrorSample(job, 'file', 'PGDMP', binaryErr);
    safeUnlink(job.tempFilePath);
    return;
  }

  const pool = createPool();
  const client = await pool.connect();
  const onClientError = (err: any) => {
    console.warn('[SQL Import] Database client error:', err?.message || err);
  };
  client.on('error', onClientError);

  try {
    // Load valid public tables and their exact columns/metadata so legacy columns are stripped and values normalized
    const colRes = await client.query(`
      SELECT table_name, column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public';
    `);
    const tableColumns = new Map<string, Map<string, ColumnMeta>>();
    for (const r of colRes.rows) {
      const t = String(r.table_name).toLowerCase();
      const c = String(r.column_name).toLowerCase();
      let colMap = tableColumns.get(t);
      if (!colMap) {
        colMap = new Map<string, ColumnMeta>();
        tableColumns.set(t, colMap);
      }
      colMap.set(c, {
        dataType: String(r.data_type || '').toLowerCase(),
        nullable: r.is_nullable === 'YES',
        colDefault: r.column_default ? String(r.column_default) : null,
      });
    }
    const validTables = new Set<string>(tableColumns.keys());
    const importNowIso = new Date().toISOString();

    job.isGzip = job.fileName.toLowerCase().endsWith('.gz') || parseGzipMagic(job.tempFilePath);

    const fileStream = fs.createReadStream(job.tempFilePath);
    const inputStream = job.isGzip ? fileStream.pipe(zlib.createGunzip()) : fileStream;

    const rl = readline.createInterface({
      input: inputStream,
      crlfDelay: Infinity,
    });

    const acc = new StatementAccumulator();
    let activeCopy: {
      schema: string;
      table: string;
      tableIdent: string;
      expectedRawCols: number;
      columns: string[];
      columnMetas: ColumnMeta[];
      keepIndices: number[];
      maxBatchRows: number;
    } | null = null;
    let copyBatch: (string | null)[][] = [];
    let pendingBatch: DeferredItem[] = [];
    let deferredItems: DeferredItem[] = [];
    const setvalStatements: string[] = [];

    const flushCopyBatch = async () => {
      if (!activeCopy || copyBatch.length === 0 || activeCopy.columns.length === 0) {
        copyBatch = [];
        return;
      }
      const rowsToRun = copyBatch;
      copyBatch = [];
      const table = activeCopy.table;
      job.currentTable = table;
      job.totalStatements += rowsToRun.length;

      // Fast multi-row bulk insert with ON CONFLICT DO NOTHING when skipDuplicates is enabled
      try {
        const bulk = buildInsertFromCopy(activeCopy.tableIdent, activeCopy.columns, rowsToRun, job.skipDuplicates);
        const res = await client.query(bulk.sql, bulk.params);
        const inserted = typeof res?.rowCount === 'number' ? res.rowCount : rowsToRun.length;
        job.insertedRows += inserted;
        if (job.skipDuplicates && inserted < rowsToRun.length) {
          job.skippedDuplicates += rowsToRun.length - inserted;
        }
        job.processedStatements += rowsToRun.length;
        return;
      } catch {
        // Fallback to per-row isolation (handles FK 23503 deferrals cleanly)
      }

      const items: DeferredItem[] = rowsToRun.map((row) => {
        const built = buildInsertFromCopy(activeCopy!.tableIdent, activeCopy!.columns, [row], job.skipDuplicates);
        return { table, sql: built.sql, params: built.params };
      });
      await runBatchItems(client, items, job, deferredItems, false);
    };

    const flushPendingBatch = async () => {
      if (pendingBatch.length === 0) return;
      const batch = pendingBatch;
      pendingBatch = [];
      await runBatchItems(client, batch, job, deferredItems, false);
    };

    job.phase = 'Importing table data (pass 1)...';
    job.currentPass = 1;
    let linesRead = 0;

    for await (const line of rl) {
      if (job.cancelRequested) break;
      linesRead++;
      if (linesRead % 250 === 0) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }

      // Handle COPY ... FROM stdin; data block
      if (activeCopy) {
        if (line === '\\.') {
          await flushCopyBatch();
          activeCopy = null;
          continue;
        }
        if (activeCopy.columns.length === 0) {
          job.skippedStatements += 1;
          continue;
        }
        const rawFields = line.split('\t');
        if (rawFields.length === activeCopy.expectedRawCols) {
          const keptValues = activeCopy.keepIndices.map((idx, pos) =>
            normalizeCopyField(unescapeCopyValue(rawFields[idx]), activeCopy!.columnMetas[pos], importNowIso)
          );
          copyBatch.push(keptValues);
          if (copyBatch.length >= activeCopy.maxBatchRows) {
            await flushCopyBatch();
          }
        } else {
          job.skippedStatements += 1;
        }
        continue;
      }

      // Check if line starts a COPY ... FROM stdin; block
      if (/^COPY\s+/i.test(line.trimStart()) && /FROM\s+stdin\s*;?\s*$/i.test(line)) {
        await flushPendingBatch();
        const parsed = parseCopyHeader(line.trim());
        const existingCols = parsed && parsed.schema === 'public' ? tableColumns.get(parsed.table) : undefined;
        if (parsed && existingCols) {
          const keptCols: string[] = [];
          const keptMetas: ColumnMeta[] = [];
          const keepIndices: number[] = [];
          parsed.columns.forEach((col, idx) => {
            const lowerCol = col.toLowerCase();
            const meta = existingCols.get(lowerCol);
            if (meta) {
              keptCols.push(col);
              keptMetas.push(meta);
              keepIndices.push(idx);
            } else {
              job.skippedColumns.add(`${parsed.table}.${lowerCol}`);
            }
          });
          const maxBatchRows = keptCols.length > 0
            ? Math.max(1, Math.min(200, Math.floor(50000 / keptCols.length)))
            : 1;
          activeCopy = {
            schema: parsed.schema,
            table: parsed.table,
            tableIdent: `${escapeIdent(parsed.schema)}.${escapeIdent(parsed.table)}`,
            expectedRawCols: parsed.columns.length,
            columns: keptCols,
            columnMetas: keptMetas,
            keepIndices,
            maxBatchRows,
          };
          job.currentTable = parsed.table;
        } else if (parsed) {
          job.skippedTables.add(parsed.table);
          // Skip lines until \.
          activeCopy = {
            schema: parsed.schema,
            table: parsed.table,
            tableIdent: '',
            expectedRawCols: parsed.columns.length,
            columns: [],
            columnMetas: [],
            keepIndices: [],
            maxBatchRows: 1,
          };
        }
        continue;
      }

      const statements = acc.feedLine(line);
      for (const stmt of statements) {
        if (job.cancelRequested) break;
        const kind = isAllowedDataStatement(stmt);
        if (kind === 'INSERT') {
          const table = extractTableNameFromInsert(stmt);
          if (!validTables.has(table)) {
            job.skippedTables.add(table);
            job.skippedStatements += 1;
            continue;
          }
          job.currentTable = table;
          job.totalStatements += 1;
          pendingBatch.push({ table, sql: stmt });
          if (pendingBatch.length >= BATCH_SIZE) {
            await flushPendingBatch();
          }
        } else if (kind === 'SETVAL') {
          setvalStatements.push(stmt);
        } else {
          job.skippedStatements += 1;
        }
      }
    }

    if (!job.cancelRequested) {
      await flushCopyBatch();
      await flushPendingBatch();

      const trailing = acc.flush();
      if (trailing && isAllowedDataStatement(trailing) === 'INSERT') {
        const table = extractTableNameFromInsert(trailing);
        if (validTables.has(table)) {
          job.totalStatements += 1;
          await runBatchItems(client, [{ table, sql: trailing }], job, deferredItems, false);
        }
      }
    }

    // Multi-pass retry for rows that failed due to foreign-key insertion order (23503)
    let pass = 2;
    while (!job.cancelRequested && deferredItems.length > 0 && pass <= MAX_FK_PASSES) {
      const previousCount = deferredItems.length;
      const toRetry = deferredItems;
      deferredItems = [];
      job.currentPass = pass;
      job.deferredCount = previousCount;
      job.phase = `Resolving foreign-key order (pass ${pass}/${MAX_FK_PASSES}, ${previousCount} rows)...`;

      const isFinalPass = pass === MAX_FK_PASSES;
      for (let i = 0; i < toRetry.length; i += BATCH_SIZE) {
        if (job.cancelRequested) break;
        const chunk = toRetry.slice(i, i + BATCH_SIZE);
        job.currentTable = chunk[0]?.table || job.currentTable;
        await runBatchItems(client, chunk, job, deferredItems, isFinalPass);
      }

      // If no progress was made in this pass, stop early and record remaining errors
      if (deferredItems.length === previousCount) {
        for (const item of deferredItems) {
          job.errorCount += 1;
          addErrorSample(job, item.table, '23503', 'Parent foreign-key record missing in dump');
        }
        deferredItems = [];
        break;
      }
      pass++;
    }
    job.deferredCount = deferredItems.length;

    // Sync sequences (setval) at the end
    if (!job.cancelRequested && setvalStatements.length > 0) {
      job.phase = 'Updating sequence counters...';
      for (const sv of setvalStatements) {
        try {
          await client.query(sv);
        } catch {
          // Ignore missing sequences or non-matching counters
        }
      }
    }

    job.finishedAt = Date.now();

    if (job.cancelRequested) {
      job.status = 'CANCELLED';
      job.phase = 'Cancelled';
      job.message = 'Import cancelled by administrator.';
    } else {
      job.status = 'COMPLETED';
      job.phase = 'Completed';
      job.message = `Imported ${job.insertedRows.toLocaleString()} row(s)` +
        (job.skippedDuplicates > 0 ? `, skipped ${job.skippedDuplicates.toLocaleString()} duplicate(s)` : '') +
        (job.errorCount > 0 ? `, ${job.errorCount.toLocaleString()} error(s)` : '') + '.';
    }

    await db.insert(auditLogs).values({
      userId: job.userId,
      action: job.status === 'COMPLETED' ? 'SQL_DUMP_IMPORT_COMPLETED' : 'SQL_DUMP_IMPORT_CANCELLED',
      module: 'Security & Authentication',
      tableName: 'database',
      recordId: job.id,
      ipAddress: '127.0.0.1',
      userAgent: `SqlImport/${job.fileName.slice(0, 80)}`,
    }).catch(() => {});
  } catch (err: any) {
    job.status = 'FAILED';
    job.phase = 'Failed';
    job.finishedAt = Date.now();
    job.message = err?.message || 'Unexpected error during SQL dump import.';
    addErrorSample(job, 'import', String(err?.code || 'FATAL'), job.message);
  } finally {
    client.off?.('error', onClientError);
    client.release();
    safeUnlink(job.tempFilePath);
  }
}

function serializeJob(job: SqlImportJob) {
  const elapsedMs = job.startedAt
    ? (job.finishedAt || Date.now()) - job.startedAt
    : 0;
  return {
    id: job.id,
    fileName: job.fileName,
    fileSize: job.fileSize,
    bytesReceived: job.bytesReceived,
    status: job.status,
    phase: job.phase,
    totalStatements: job.totalStatements,
    processedStatements: job.processedStatements,
    insertedRows: job.insertedRows,
    skippedDuplicates: job.skippedDuplicates,
    skippedStatements: job.skippedStatements,
    deferredCount: job.deferredCount,
    errorCount: job.errorCount,
    currentPass: job.currentPass,
    maxPasses: job.maxPasses,
    currentTable: job.currentTable,
    errorsSample: job.errorsSample,
    skippedTables: Array.from(job.skippedTables).slice(0, 50),
    skippedColumns: Array.from(job.skippedColumns).slice(0, 100),
    durationMs: elapsedMs,
    message: job.message,
  };
}

// Strict Super Admin guard for all SQL import routes
sqlImportRouter.use((req: AuthRequest, res: Response, next) => {
  if (!req.dbUser?.isSuperAdmin) {
    res.status(403).json({ error: 'Forbidden: Only Super Administrators can access SQL database import.' });
    return;
  }
  next();
});

// Get latest job for current Super Admin
sqlImportRouter.get('/active', (req: AuthRequest, res: Response) => {
  const userId = req.dbUser!.id;
  let latest: SqlImportJob | null = null;
  for (const job of jobs.values()) {
    if (job.userId === userId && (!latest || job.createdAt > latest.createdAt)) {
      latest = job;
    }
  }
  res.json({ job: latest ? serializeJob(latest) : null });
});

// Initialize chunked SQL dump upload
sqlImportRouter.post('/init', (req: AuthRequest, res: Response) => {
  const { fileName, fileSize, skipDuplicates = true } = req.body || {};

  if (!fileName || typeof fileName !== 'string') {
    res.status(400).json({ error: 'fileName is required.' });
    return;
  }

  const lower = fileName.toLowerCase();
  if (!lower.endsWith('.sql') && !lower.endsWith('.sql.gz') && !lower.endsWith('.gz') && !lower.endsWith('.txt')) {
    res.status(400).json({ error: 'Only .sql, .sql.gz, or plain-SQL .txt files are supported.' });
    return;
  }

  const numericSize = Number(fileSize) || 0;
  if (numericSize <= 0 || numericSize > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: `File size must be between 1 byte and ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.` });
    return;
  }

  const id = crypto.randomUUID();
  const tempFilePath = path.join(os.tmpdir(), `hrms_sql_import_${id}.sql`);
  fs.writeFileSync(tempFilePath, Buffer.alloc(0));

  const job: SqlImportJob = {
    id,
    userId: req.dbUser!.id,
    fileName: path.basename(fileName),
    fileSize: numericSize,
    skipDuplicates: Boolean(skipDuplicates),
    isGzip: lower.endsWith('.gz'),
    tempFilePath,
    nextChunkIndex: 0,
    bytesReceived: 0,
    status: 'UPLOADING',
    phase: 'Uploading file...',
    totalStatements: 0,
    processedStatements: 0,
    insertedRows: 0,
    skippedDuplicates: 0,
    skippedStatements: 0,
    deferredCount: 0,
    errorCount: 0,
    currentPass: 0,
    maxPasses: MAX_FK_PASSES,
    currentTable: '',
    errorsSample: [],
    skippedTables: new Set<string>(),
    skippedColumns: new Set<string>(),
    cancelRequested: false,
    startedAt: null,
    finishedAt: null,
    message: 'Ready to receive file chunks.',
    createdAt: Date.now(),
  };

  jobs.set(id, job);
  res.json({ jobId: id, chunkSize: RECOMMENDED_CHUNK_BYTES, job: serializeJob(job) });
});

// Upload a chunk (base64 encoded)
sqlImportRouter.post('/:jobId/chunk', (req: AuthRequest, res: Response) => {
  const job = jobs.get(req.params.jobId);
  if (!job || job.userId !== req.dbUser!.id) {
    res.status(404).json({ error: 'Import job not found.' });
    return;
  }
  if (job.status !== 'UPLOADING') {
    res.status(400).json({ error: `Cannot upload chunks when job status is ${job.status}.` });
    return;
  }

  const { chunkIndex, contentBase64 } = req.body || {};
  if (typeof chunkIndex !== 'number' || typeof contentBase64 !== 'string') {
    res.status(400).json({ error: 'chunkIndex and contentBase64 are required.' });
    return;
  }
  if (chunkIndex !== job.nextChunkIndex) {
    res.status(409).json({ error: `Expected chunkIndex ${job.nextChunkIndex}, received ${chunkIndex}.` });
    return;
  }

  const buf = Buffer.from(contentBase64, 'base64');
  if (chunkIndex === 0) {
    const binaryErr = detectBinaryDumpFormat(buf);
    if (binaryErr) {
      safeUnlink(job.tempFilePath);
      job.status = 'FAILED';
      job.phase = 'Unsupported File Format';
      job.message = binaryErr;
      res.status(400).json({ error: binaryErr });
      return;
    }
  }
  if (job.bytesReceived + buf.length > MAX_UPLOAD_BYTES) {
    safeUnlink(job.tempFilePath);
    job.status = 'FAILED';
    job.message = 'Upload exceeded maximum allowed size.';
    res.status(413).json({ error: job.message });
    return;
  }

  fs.appendFileSync(job.tempFilePath, buf);
  job.bytesReceived += buf.length;
  job.nextChunkIndex += 1;

  res.json({
    ok: true,
    nextChunkIndex: job.nextChunkIndex,
    bytesReceived: job.bytesReceived,
  });
});

// Start executing the uploaded SQL dump
sqlImportRouter.post('/:jobId/start', async (req: AuthRequest, res: Response) => {
  const job = jobs.get(req.params.jobId);
  if (!job || job.userId !== req.dbUser!.id) {
    res.status(404).json({ error: 'Import job not found.' });
    return;
  }
  if (job.status !== 'UPLOADING') {
    res.status(400).json({ error: `Job is already ${job.status}.` });
    return;
  }
  if (job.bytesReceived <= 0) {
    res.status(400).json({ error: 'No file data was uploaded.' });
    return;
  }

  // Start async import so request returns immediately
  void executeImportJob(job);

  await db.insert(auditLogs).values({
    userId: job.userId,
    action: 'SQL_DUMP_IMPORT_STARTED',
    module: 'Security & Authentication',
    tableName: 'database',
    recordId: job.id,
    ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1',
    userAgent: (req.headers['user-agent'] || 'SqlImport').slice(0, 200),
  }).catch(() => {});

  res.json({ ok: true, job: serializeJob(job) });
});

// Poll live progress
sqlImportRouter.get('/:jobId/status', (req: AuthRequest, res: Response) => {
  const job = jobs.get(req.params.jobId);
  if (!job || job.userId !== req.dbUser!.id) {
    res.status(404).json({ error: 'Import job not found.' });
    return;
  }
  res.json({ job: serializeJob(job) });
});

// Cancel an ongoing upload or import
sqlImportRouter.post('/:jobId/cancel', (req: AuthRequest, res: Response) => {
  const job = jobs.get(req.params.jobId);
  if (!job || job.userId !== req.dbUser!.id) {
    res.status(404).json({ error: 'Import job not found.' });
    return;
  }
  job.cancelRequested = true;
  if (job.status === 'UPLOADING') {
    safeUnlink(job.tempFilePath);
    job.status = 'CANCELLED';
    job.phase = 'Cancelled';
    job.message = 'Upload cancelled.';
  }
  res.json({ ok: true, job: serializeJob(job) });
});
