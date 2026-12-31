import React, { useState, useEffect, useRef } from 'react';
import {
  Database,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ShieldAlert,
  Copy,
  Check,
  FileText,
  StopCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

interface ErrorSample {
  table: string;
  code: string;
  message: string;
}

interface SqlImportJobStatus {
  id: string;
  fileName: string;
  fileSize: number;
  bytesReceived: number;
  status: 'UPLOADING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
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
  skippedTables: string[];
  skippedColumns?: string[];
  durationMs: number;
  message: string;
}

const CHUNK_SIZE = 1024 * 1024; // 1 MB chunks
const DUMP_COMMAND =
  'pg_dump --data-only --column-inserts --no-owner --no-privileges -U postgres -d HRMS -f hrms_data.sql';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const step = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export const SqlDumpImportPanel: React.FC = () => {
  const { authFetch, currentUser } = useAuth();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [job, setJob] = useState<SqlImportJobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cancelUploadRef = useRef(false);

  // Restore latest active job if page is refreshed
  useEffect(() => {
    if (!currentUser?.isSuperAdmin) return;
    authFetch('/api/admin/sql-import/active')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.job) setJob(data.job);
      })
      .catch(() => {});
  }, [currentUser?.isSuperAdmin]);

  // Poll status while processing
  useEffect(() => {
    if (!job || job.status !== 'PROCESSING') return;
    const timer = setInterval(async () => {
      try {
        const res = await authFetch(`/api/admin/sql-import/${job.id}/status`);
        if (res.ok) {
          const data = await res.json();
          if (data?.job) setJob(data.job);
        }
      } catch {
        // Ignore transient poll error
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [job?.id, job?.status]);

  if (!currentUser?.isSuperAdmin) {
    return null;
  }

  const handleCopyCommand = () => {
    navigator.clipboard?.writeText(DUMP_COMMAND).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0] || null;
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.sql') && !lower.endsWith('.sql.gz') && !lower.endsWith('.gz') && !lower.endsWith('.txt')) {
      setError('Please select a plain-text .sql or .sql.gz file.');
      return;
    }
    if (file.size > 300 * 1024 * 1024) {
      setError('Maximum supported file size is 300 MB.');
      return;
    }
    try {
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const ascii = String.fromCharCode(...head.slice(0, 5));
      if (ascii === 'PGDMP') {
        setError(
          'This file is a PostgreSQL custom binary archive (PGDMP), not a plain-text SQL file. Please re-export in pgAdmin with Format: Plain (and Data Only checked), or run the pg_dump command above.'
        );
        setSelectedFile(null);
        return;
      }
      if (head[0] === 0x50 && head[1] === 0x4b) {
        setError('ZIP archives are not supported. Please extract and select the plain-text .sql file (or .sql.gz).');
        setSelectedFile(null);
        return;
      }
    } catch {
      // Fall back to server-side validation
    }
    setSelectedFile(file);
  };

  const handleStartUpload = async () => {
    if (!selectedFile) return;
    setError(null);
    setUploading(true);
    setUploadPercent(0);
    cancelUploadRef.current = false;

    let jobId = '';
    try {
      const initRes = await authFetch('/api/admin/sql-import/init', {
        method: 'POST',
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          skipDuplicates,
        }),
      });
      const initData = await initRes.json();
      if (!initRes.ok) {
        throw new Error(initData?.error || 'Failed to initialize upload.');
      }

      jobId = initData.jobId;
      const chunkSize: number = initData.chunkSize || CHUNK_SIZE;
      setJob(initData.job);

      const totalChunks = Math.ceil(selectedFile.size / chunkSize);
      for (let i = 0; i < totalChunks; i++) {
        if (cancelUploadRef.current) {
          await authFetch(`/api/admin/sql-import/${jobId}/cancel`, { method: 'POST' });
          setUploading(false);
          return;
        }
        const start = i * chunkSize;
        const end = Math.min(selectedFile.size, start + chunkSize);
        const slice = selectedFile.slice(start, end);
        const buffer = await slice.arrayBuffer();
        const contentBase64 = arrayBufferToBase64(buffer);

        const chunkRes = await authFetch(`/api/admin/sql-import/${jobId}/chunk`, {
          method: 'POST',
          body: JSON.stringify({ chunkIndex: i, contentBase64 }),
        });
        if (!chunkRes.ok) {
          const errData = await chunkRes.json().catch(() => ({}));
          throw new Error(errData?.error || `Chunk ${i + 1} upload failed.`);
        }
        setUploadPercent(Math.round(((i + 1) / totalChunks) * 100));
      }

      const startRes = await authFetch(`/api/admin/sql-import/${jobId}/start`, {
        method: 'POST',
      });
      const startData = await startRes.json();
      if (!startRes.ok) {
        throw new Error(startData?.error || 'Failed to start SQL import.');
      }
      setJob(startData.job);
    } catch (err: any) {
      setError(err?.message || 'SQL upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCancel = async () => {
    cancelUploadRef.current = true;
    if (job && (job.status === 'UPLOADING' || job.status === 'PROCESSING')) {
      try {
        const res = await authFetch(`/api/admin/sql-import/${job.id}/cancel`, { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          if (data?.job) setJob(data.job);
        }
      } catch {
        // Ignore
      }
    }
  };

  const isBusy = uploading || job?.status === 'PROCESSING';

  return (
    <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs overflow-hidden">
      <div className="px-6 py-4 bg-gradient-to-r from-indigo-50 to-slate-50 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              SQL Database Dump Import
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">
                Super Admin Only
              </span>
            </h3>
            <p className="text-xs text-slate-600">
              Upload a local PostgreSQL data-only dump (<code className="font-mono">.sql</code> or <code className="font-mono">.sql.gz</code>) directly into Cloud SQL in safe 1 MB chunks.
            </p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {/* Step 1: pg_dump command */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">Step 1: Export data-only SQL from your local PostgreSQL</span>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy command'}
            </button>
          </div>
          <pre className="text-[11px] font-mono bg-slate-900 text-emerald-300 rounded-lg p-3 overflow-x-auto select-all">
            {DUMP_COMMAND}
          </pre>
          <p className="text-[11px] text-slate-500">
            In <strong>pgAdmin</strong>, right-click your database → <strong>Backup...</strong> → choose <strong>Format: Plain</strong> (NOT Custom) and enable <strong>Data only</strong>. Supports both <code className="font-mono">--column-inserts</code> and standard <code className="font-mono">COPY ... FROM stdin</code> plain SQL dumps.
          </p>
        </div>

        {/* Step 2: File picker */}
        <div className="space-y-3">
          <label className="block text-xs font-bold text-slate-800">Step 2: Select your exported SQL file (up to 300 MB)</label>
          <div
            onClick={() => !isBusy && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              isBusy
                ? 'border-slate-200 bg-slate-50 opacity-70 cursor-not-allowed'
                : 'border-indigo-200 hover:border-indigo-400 bg-indigo-50/30 cursor-pointer'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".sql,.gz,.txt"
              onChange={handleFileChange}
              disabled={isBusy}
              className="hidden"
            />
            {selectedFile ? (
              <div className="flex flex-col items-center gap-1.5">
                <FileText className="w-7 h-7 text-indigo-600" />
                <p className="text-sm font-bold text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{formatBytes(selectedFile.size)} ready to upload</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <UploadCloud className="w-7 h-7 text-indigo-500" />
                <p className="text-sm font-semibold text-slate-800">Click to choose hrms_data.sql or hrms_data.sql.gz</p>
                <p className="text-xs text-slate-500">Uploaded directly to the server in 1 MB chunks</p>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              disabled={isBusy}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              Skip duplicate records safely (recommended — preserves existing seeded roles, permissions, and your Super Admin account)
            </span>
          </label>

          <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Keep this tab open during upload. Once upload finishes (100%), the server imports rows in the background and handles foreign-key order automatically.
            </span>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleStartUpload}
            disabled={!selectedFile || isBusy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
            {uploading
              ? `Uploading (${uploadPercent}%)...`
              : job?.status === 'PROCESSING'
                ? 'Importing into Cloud SQL...'
                : 'Upload & Import into Cloud SQL'}
          </button>

          {isBusy && (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
            >
              <StopCircle className="w-4 h-4" />
              Cancel
            </button>
          )}
        </div>

        {/* Upload progress bar */}
        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-700">
              <span>Uploading chunks to server...</span>
              <span>{uploadPercent}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-200"
                style={{ width: `${uploadPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Import status / summary card */}
        {job && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              job.status === 'COMPLETED'
                ? 'bg-emerald-50/60 border-emerald-200'
                : job.status === 'FAILED'
                  ? 'bg-rose-50/60 border-rose-200'
                  : job.status === 'CANCELLED'
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-indigo-50/50 border-indigo-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {job.status === 'COMPLETED' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {job.status === 'FAILED' && <XCircle className="w-4 h-4 text-rose-600" />}
                {job.status === 'PROCESSING' && <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />}
                {job.status === 'CANCELLED' && <AlertTriangle className="w-4 h-4 text-slate-500" />}
                <span className="text-xs font-bold text-slate-900">
                  {job.phase} — {job.fileName}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-slate-600">
                {job.durationMs > 0 ? formatDuration(job.durationMs) : formatBytes(job.bytesReceived)}
                {job.currentTable && job.status === 'PROCESSING' ? ` · ${job.currentTable}` : ''}
              </span>
            </div>

            <p className="text-xs text-slate-700">{job.message}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="text-base font-bold text-emerald-700">{job.insertedRows.toLocaleString()}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Inserted</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="text-base font-bold text-amber-700">{job.skippedDuplicates.toLocaleString()}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Duplicates Skipped</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="text-base font-bold text-slate-700">{job.skippedStatements.toLocaleString()}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Non-Data Skipped</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="text-base font-bold text-rose-700">{job.errorCount.toLocaleString()}</div>
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Errors</div>
              </div>
            </div>

            {job.skippedTables.length > 0 && (
              <div className="text-[11px] text-slate-600">
                <span className="font-semibold">Skipped tables not in target schema:</span>{' '}
                <code className="font-mono">{job.skippedTables.join(', ')}</code>
              </div>
            )}

            {job.skippedColumns && job.skippedColumns.length > 0 && (
              <div className="text-[11px] text-slate-600">
                <span className="font-semibold">Auto-skipped legacy columns ({job.skippedColumns.length}):</span>{' '}
                <code className="font-mono">{job.skippedColumns.join(', ')}</code>
              </div>
            )}

            {job.errorsSample.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer font-semibold text-rose-700">
                  View error details (showing {job.errorsSample.length} of {job.errorCount})
                </summary>
                <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-rose-200 bg-white divide-y divide-rose-100">
                  {job.errorsSample.map((err, idx) => (
                    <div key={idx} className="px-3 py-2 text-[11px] font-mono text-slate-700">
                      <span className="font-bold text-rose-700">[{err.table} / {err.code}]</span> {err.message}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
