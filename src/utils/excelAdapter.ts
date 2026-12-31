import ExcelJS from 'exceljs';

export interface CellAddress {
  c: number;
  r: number;
}

export interface Range {
  s: CellAddress;
  e: CellAddress;
}

export interface ColInfo {
  wch?: number;
  wpx?: number;
  width?: number;
  hidden?: boolean;
}

export interface RowInfo {
  hpt?: number;
  hpx?: number;
  hidden?: boolean;
}

export interface CellObject {
  v?: any;
  t?: 'b' | 'n' | 'e' | 's' | 'd' | 'z';
  f?: string;
  z?: string | number;
  w?: string;
  s?: any;
}

export interface WorkSheet {
  [address: string]: any;
  '!ref'?: string;
  '!cols'?: ColInfo[];
  '!rows'?: RowInfo[];
  '!merges'?: Range[];
}

export interface WorkBook {
  SheetNames: string[];
  Sheets: Record<string, WorkSheet>;
  Workbook?: {
    WBProps?: {
      date1904?: boolean;
    };
  };
}

export interface Sheet2JSONOpts {
  header?: 1 | 'A' | string[];
  range?: number | string | Range;
  defval?: any;
  raw?: boolean;
  dateNF?: string;
  blankrows?: boolean;
}

export interface Aoa2SheetOpts {
  dateNF?: string;
  cellDates?: boolean;
}

export interface Json2SheetOpts extends Aoa2SheetOpts {
  header?: string[];
  skipHeader?: boolean;
}

export interface ReadWorkbookOpts {
  type?: 'array' | 'buffer' | 'binary' | 'string';
  raw?: boolean;
  cellNF?: boolean;
  cellDates?: boolean;
  isCsv?: boolean;
}

export function encodeCol(col: number): string {
  let s = '';
  let c = col;
  while (c >= 0) {
    s = String.fromCharCode((c % 26) + 65) + s;
    c = Math.floor(c / 26) - 1;
  }
  return s;
}

export function decodeCol(colStr: string): number {
  const clean = colStr.toUpperCase().replace(/[^A-Z]/g, '');
  let c = 0;
  for (let i = 0; i < clean.length; i++) {
    c = c * 26 + (clean.charCodeAt(i) - 64);
  }
  return c - 1;
}

export function encodeCell(addr: CellAddress): string {
  return `${encodeCol(addr.c)}${addr.r + 1}`;
}

export function decodeCell(addr: string): CellAddress {
  const match = String(addr).trim().match(/^\$?([A-Za-z]+)\$?(\d+)$/);
  if (!match) return { c: 0, r: 0 };
  return {
    c: decodeCol(match[1]),
    r: Math.max(0, parseInt(match[2], 10) - 1),
  };
}

export function encodeRange(range: Range): string {
  return `${encodeCell(range.s)}:${encodeCell(range.e)}`;
}

export function decodeRange(ref: string): Range {
  if (!ref) return { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
  const parts = String(ref).split(':');
  const s = decodeCell(parts[0]);
  const e = parts.length > 1 ? decodeCell(parts[1]) : { ...s };
  return { s, e };
}

export function isDateFormat(fmt: unknown): boolean {
  if (fmt == null) return false;
  const raw = String(fmt).trim();
  if (!raw || raw === '@' || raw.toLowerCase() === 'general') return false;
  // Remove quoted literals, escaped chars, and bracketed locale/color tokens
  const stripped = raw
    .replace(/"[^"]*"/g, '')
    .replace(/\\./g, '')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase();
  if (!stripped) return false;
  return /[ymdhsa]/.test(stripped) && !/^[0#.,%\s+-]+$/.test(stripped);
}

export function isTimeOnlyFormat(fmt: unknown): boolean {
  if (fmt == null) return false;
  const raw = String(fmt).trim();
  if (!raw || raw === '@' || raw.toLowerCase() === 'general') return false;
  const stripped = raw
    .replace(/"[^"]*"/g, '')
    .replace(/\\./g, '')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase();
  if (!stripped) return false;
  const hasDateToken = /[yd]/.test(stripped);
  const hasTimeToken = /[hs]|:m|m:/.test(stripped);
  return hasTimeToken && !hasDateToken;
}

function hasTimeFormatToken(fmt: unknown): boolean {
  if (fmt == null) return false;
  const raw = String(fmt).trim();
  if (!raw || raw === '@' || raw.toLowerCase() === 'general') return false;
  const stripped = raw
    .replace(/"[^"]*"/g, '')
    .replace(/\\./g, '')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase();
  return /[hs]|:m|m:/.test(stripped);
}

function formatDateWithPattern(date: Date, pattern?: string, cellNumFmt?: unknown): string {
  const yyyy = String(date.getUTCFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const HH = String(date.getUTCHours()).padStart(2, '0');
  const MM = String(date.getUTCMinutes()).padStart(2, '0');
  const SS = String(date.getUTCSeconds()).padStart(2, '0');

  if (!pattern) {
    if (isTimeOnlyFormat(cellNumFmt) && date.getUTCFullYear() < 1920) return `${HH}:${MM}`;
    const hasNonZeroTime = HH !== '00' || MM !== '00' || SS !== '00';
    if (date.getUTCFullYear() < 1920 && !isDateFormat(cellNumFmt)) return `${HH}:${MM}`;
    if (date.getUTCFullYear() < 1920 && hasNonZeroTime && hasTimeFormatToken(cellNumFmt)) return `${HH}:${MM}`;
    return `${dd}-${mm}-${yyyy}`;
  }

  return pattern
    .replace(/yyyy/gi, yyyy)
    .replace(/yy/gi, yy)
    .replace(/dd/gi, dd)
    .replace(/mm/g, mm)
    .replace(/MM/g, mm)
    .replace(/HH/g, HH)
    .replace(/hh/g, HH)
    .replace(/ss/gi, SS)
    .replace(/:mm/gi, `:${MM}`);
}

function inferCellObject(value: unknown, dateNF?: string): CellObject | null {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return { t: 's', v: '' };
    return {
      t: 'd',
      v: value,
      z: dateNF || 'yyyy-mm-dd',
      w: formatDateWithPattern(value, dateNF),
    };
  }
  if (typeof value === 'boolean') {
    return { t: 'b', v: value, w: value ? 'TRUE' : 'FALSE' };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { t: 's', v: '' };
    return { t: 'n', v: value, w: String(value) };
  }
  const str = String(value);
  return { t: 's', v: str, w: str };
}

export function sanitizeSheetName(name: string, existing: string[] = []): string {
  const cleaned = String(name || 'Sheet1')
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31) || 'Sheet1';
  if (!existing.includes(cleaned)) return cleaned;
  let i = 2;
  while (i < 1000) {
    const suffix = ` (${i})`;
    const candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    if (!existing.includes(candidate)) return candidate;
    i++;
  }
  return cleaned;
}

export function bookNew(): WorkBook {
  return {
    SheetNames: [],
    Sheets: {},
    Workbook: { WBProps: { date1904: false } },
  };
}

export function bookAppendSheet(wb: WorkBook, ws: WorkSheet, name?: string): string {
  const sheetName = sanitizeSheetName(name || `Sheet${wb.SheetNames.length + 1}`, wb.SheetNames);
  wb.SheetNames.push(sheetName);
  wb.Sheets[sheetName] = ws;
  return sheetName;
}

export function aoaToSheet(data: unknown[][], opts?: Aoa2SheetOpts): WorkSheet {
  const ws: WorkSheet = {};
  let maxR = -1;
  let maxC = -1;

  const rows = Array.isArray(data) ? data : [];
  for (let r = 0; r < rows.length; r++) {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    for (let c = 0; c < row.length; c++) {
      const cell = inferCellObject(row[c], opts?.dateNF);
      if (!cell) continue;
      ws[encodeCell({ r, c })] = cell;
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;
    }
  }

  if (maxR >= 0 && maxC >= 0) {
    ws['!ref'] = encodeRange({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
  }
  return ws;
}

export function jsonToSheet(data: Record<string, any>[], opts?: Json2SheetOpts): WorkSheet {
  const rows = Array.isArray(data) ? data : [];
  const headers: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(opts?.header)) {
    for (const h of opts.header) {
      if (!seen.has(h)) {
        seen.add(h);
        headers.push(h);
      }
    }
  }
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }

  const aoa: unknown[][] = [];
  if (!opts?.skipHeader && headers.length > 0) {
    aoa.push(headers);
  }
  for (const row of rows) {
    aoa.push(headers.map((h) => (row && typeof row === 'object' ? row[h] : '')));
  }
  return aoaToSheet(aoa, opts);
}

function getFormattedCellValue(cell: CellObject | undefined, opts?: Sheet2JSONOpts): any {
  if (!cell || cell.v === undefined || cell.v === null) {
    return opts?.defval !== undefined ? opts.defval : '';
  }
  if (opts?.raw) {
    return cell.v;
  }
  if (cell.t === 'd' && cell.v instanceof Date) {
    return formatDateWithPattern(cell.v, opts?.dateNF, cell.z);
  }
  if (cell.w !== undefined && cell.w !== null) {
    return String(cell.w);
  }
  return String(cell.v);
}

export function sheetToJson<T = any>(ws: WorkSheet | undefined, opts?: Sheet2JSONOpts): T[] {
  if (!ws || !ws['!ref']) return [];
  const range = decodeRange(ws['!ref']);
  const defval = opts?.defval;

  if (opts?.header === 1) {
    const out: any[][] = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row: any[] = [];
      let hasValue = false;
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = ws[encodeCell({ r, c })] as CellObject | undefined;
        const val = cell ? getFormattedCellValue(cell, opts) : defval;
        if (cell && cell.v !== undefined && cell.v !== null && cell.v !== '') hasValue = true;
        row.push(val);
      }
      if (hasValue || opts?.blankrows) out.push(row);
    }
    return out as T[];
  }

  let headers: string[] = [];
  let dataStartRow = range.s.r + 1;

  if (Array.isArray(opts?.header)) {
    headers = opts.header;
    dataStartRow = range.s.r;
  } else if (opts?.header === 'A') {
    for (let c = range.s.c; c <= range.e.c; c++) {
      headers.push(encodeCol(c));
    }
    dataStartRow = range.s.r;
  } else {
    const counts = new Map<string, number>();
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[encodeCell({ r: range.s.r, c })] as CellObject | undefined;
      const rawKey =
        cell && cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== ''
          ? String(cell.w ?? cell.v).trim()
          : `__EMPTY${c === range.s.c ? '' : `_${c}`}`;
      const count = counts.get(rawKey) || 0;
      counts.set(rawKey, count + 1);
      headers.push(count === 0 ? rawKey : `${rawKey}_${count}`);
    }
  }

  const out: Record<string, any>[] = [];
  for (let r = dataStartRow; r <= range.e.r; r++) {
    const obj: Record<string, any> = {};
    let hasValue = false;
    for (let i = 0; i < headers.length; i++) {
      const c = range.s.c + i;
      const cell = ws[encodeCell({ r, c })] as CellObject | undefined;
      if (cell && cell.v !== undefined && cell.v !== null && String(cell.v) !== '') {
        hasValue = true;
        obj[headers[i]] = getFormattedCellValue(cell, opts);
      } else if (defval !== undefined) {
        obj[headers[i]] = defval;
      }
    }
    if (hasValue || opts?.blankrows) {
      out.push(obj);
    }
  }
  return out as T[];
}

function escapeCsvCell(value: unknown, fs: string): string {
  const s = value === undefined || value === null ? '' : String(value);
  if (s.includes('"') || s.includes('\n') || s.includes('\r') || s.includes(fs)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function sheetToCsv(ws: WorkSheet | undefined, opts?: { FS?: string; RS?: string }): string {
  if (!ws || !ws['!ref']) return '';
  const fs = opts?.FS || ',';
  const rs = opts?.RS || '\n';
  const range = decodeRange(ws['!ref']);
  const lines: string[] = [];

  for (let r = range.s.r; r <= range.e.r; r++) {
    const cols: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[encodeCell({ r, c })] as CellObject | undefined;
      const val =
        cell === undefined || cell.v === undefined || cell.v === null
          ? ''
          : cell.t === 'd' && cell.v instanceof Date
          ? formatDateWithPattern(cell.v, undefined, cell.z)
          : cell.w !== undefined
          ? cell.w
          : cell.v;
      cols.push(escapeCsvCell(val, fs));
    }
    lines.push(cols.join(fs));
  }
  return lines.join(rs);
}

/**
 * Pure RFC-4180 CSV parser that preserves literal strings (e.g. DD-MM-YYYY dates & leading zeros).
 */
export function parseCsvToAoa(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function buildExcelJSWorkbook(wb: WorkBook): ExcelJS.Workbook {
  const ejWb = new ExcelJS.Workbook();
  ejWb.creator = 'ZIHRMS';
  ejWb.created = new Date();

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const ejWs = ejWb.addWorksheet(sanitizeSheetName(sheetName));

    if (Array.isArray(ws['!cols'])) {
      ws['!cols'].forEach((col, idx) => {
        if (!col) return;
        const ejCol = ejWs.getColumn(idx + 1);
        if (typeof col.wch === 'number') {
          ejCol.width = Math.max(4, col.wch + 1);
        } else if (typeof col.width === 'number') {
          ejCol.width = Math.max(4, col.width);
        } else if (typeof col.wpx === 'number') {
          ejCol.width = Math.max(4, col.wpx / 7);
        }
        if (col.hidden) ejCol.hidden = true;
      });
    }

    if (Array.isArray(ws['!rows'])) {
      ws['!rows'].forEach((row, idx) => {
        if (!row) return;
        const ejRow = ejWs.getRow(idx + 1);
        if (typeof row.hpt === 'number') ejRow.height = row.hpt;
        else if (typeof row.hpx === 'number') ejRow.height = row.hpx * 0.75;
        if (row.hidden) ejRow.hidden = true;
      });
    }

    for (const key of Object.keys(ws)) {
      if (key.startsWith('!')) continue;
      const cell = ws[key] as CellObject | undefined;
      if (!cell || typeof cell !== 'object') continue;
      const ejCell = ejWs.getCell(key);

      if (cell.f) {
        ejCell.value = { formula: cell.f, result: cell.v };
      } else if (cell.t === 'd' && cell.v instanceof Date) {
        ejCell.value = cell.v;
      } else if (cell.t === 'n' && typeof cell.v === 'number') {
        ejCell.value = cell.v;
      } else if (cell.t === 'b' && typeof cell.v === 'boolean') {
        ejCell.value = cell.v;
      } else if (cell.v !== undefined && cell.v !== null) {
        ejCell.value = cell.v;
      }

      if (typeof cell.z === 'string' && cell.z.trim()) {
        ejCell.numFmt = cell.z;
      }
    }

    if (Array.isArray(ws['!merges'])) {
      for (const merge of ws['!merges']) {
        if (!merge?.s || !merge?.e) continue;
        try {
          ejWs.mergeCells(merge.s.r + 1, merge.s.c + 1, merge.e.r + 1, merge.e.c + 1);
        } catch {
          // Safely ignore overlapping duplicate merges
        }
      }
    }
  }

  return ejWb;
}

export async function writeWorkbookBuffer(wb: WorkBook): Promise<Buffer> {
  const ejWb = buildExcelJSWorkbook(wb);
  const raw = await ejWb.xlsx.writeBuffer();
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer);
}

export const writeBuffer = writeWorkbookBuffer;

export function writeFile(wb: WorkBook, filename: string): Promise<void> {
  const ejWb = buildExcelJSWorkbook(wb);
  return ejWb.xlsx.writeBuffer().then((buffer) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    const blob = new Blob([buffer as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function unwrapExcelJSValue(val: any, numFmt?: unknown): { cell: CellObject | null } {
  if (val === undefined || val === null) return { cell: null };
  if (val instanceof Date) {
    return { cell: { t: 'd', v: val, w: formatDateWithPattern(val, undefined, numFmt) } };
  }
  if (typeof val === 'number') {
    return { cell: { t: 'n', v: val, w: String(val) } };
  }
  if (typeof val === 'boolean') {
    return { cell: { t: 'b', v: val, w: val ? 'TRUE' : 'FALSE' } };
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      const text = val.richText.map((part: any) => part?.text || '').join('');
      return { cell: { t: 's', v: text, w: text } };
    }
    if ('result' in val && val.result !== undefined) {
      return unwrapExcelJSValue(val.result, numFmt);
    }
    if ('text' in val && val.text !== undefined) {
      const text = String(val.text);
      return { cell: { t: 's', v: text, w: text } };
    }
    if ('hyperlink' in val && val.hyperlink !== undefined) {
      const text = String(val.text ?? val.hyperlink);
      return { cell: { t: 's', v: text, w: text } };
    }
    if ('error' in val) {
      return { cell: { t: 'e', v: String(val.error), w: String(val.error) } };
    }
  }
  const str = String(val);
  return { cell: { t: 's', v: str, w: str } };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function normalizeRescuedDateValue(raw: string, isExplicitDateType: boolean): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // ISO 8601 date or datetime: 2026-08-01 or 2026-08-01T00:00:00.000Z
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    if (y < 1920 && isoMatch[4] && isoMatch[5]) {
      return `${isoMatch[4].padStart(2, '0')}:${isoMatch[5]}`;
    }
    return `${d}-${m}-${isoMatch[1]}`;
  }

  // DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yyyy = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${dd}-${mm}-${yyyy}`;
  }

  // DD-Mon-YYYY (e.g. 01-Aug-2026)
  if (/^\d{1,2}[-/. ][a-zA-Z]{3,9}[-/. ]\d{2,4}$/.test(trimmed)) {
    return trimmed;
  }

  if (isExplicitDateType) {
    return trimmed;
  }
  return null;
}

async function inflateZipEntry(bytes: Uint8Array, method: number): Promise<string | null> {
  try {
    if (method === 0) {
      return new TextDecoder('utf-8').decode(bytes);
    }
    if (method === 8 && typeof DecompressionStream !== 'undefined') {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(copy);
          controller.close();
        },
      }).pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }
  } catch {
    // Ignore unreadable zip entry
  }
  return null;
}

/**
 * Inspects the raw .xlsx XML entries without modifying the archive to rescue:
 * 1) OOXML ISO date cells (t="d"), which ExcelJS 4.4 otherwise passes to parseFloat().
 * 2) Non-numeric date text stored inside <v> without t="s"/t="str" (e.g. <v>01-08-2026</v>),
 *    which ExcelJS otherwise parses as 1 (1899-12-31) -> "00:00".
 */
async function rescueXlsxRawDateCells(
  input: ArrayBuffer | Uint8Array
): Promise<Map<string, Map<string, string>>> {
  const result = new Map<string, Map<string, string>>();
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.byteLength < 22) return result;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    // Locate End of Central Directory (EOCD)
    const minPos = Math.max(0, bytes.byteLength - 65557);
    let eocdPos = -1;
    for (let i = bytes.byteLength - 22; i >= minPos; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) return result;

    const totalEntries = view.getUint16(eocdPos + 10, true);
    const cdOffset = view.getUint32(eocdPos + 16, true);
    const textDecoder = new TextDecoder('utf-8');

    const entries = new Map<string, { method: number; compSize: number; localOffset: number }>();
    let pos = cdOffset;
    for (let i = 0; i < totalEntries && pos + 46 <= bytes.byteLength; i++) {
      if (view.getUint32(pos, true) !== 0x02014b50) break;
      const method = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const localOffset = view.getUint32(pos + 42, true);
      const name = textDecoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      if (
        name === 'xl/workbook.xml' ||
        name === 'xl/_rels/workbook.xml.rels' ||
        /^xl\/worksheets\/[^/]+\.xml$/i.test(name)
      ) {
        entries.set(name, { method, compSize, localOffset });
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }

    const readEntryText = async (name: string): Promise<string | null> => {
      const meta = entries.get(name);
      if (!meta || meta.localOffset + 30 > bytes.byteLength) return null;
      if (view.getUint32(meta.localOffset, true) !== 0x04034b50) return null;
      const lNameLen = view.getUint16(meta.localOffset + 26, true);
      const lExtraLen = view.getUint16(meta.localOffset + 28, true);
      const start = meta.localOffset + 30 + lNameLen + lExtraLen;
      const end = start + meta.compSize;
      if (end > bytes.byteLength) return null;
      return inflateZipEntry(bytes.subarray(start, end), meta.method);
    };

    const normalizeZipPath = (rawTarget: string): string => {
      const cleaned = rawTarget.replace(/\\/g, '/').replace(/^\/+/, '');
      const joined = cleaned.startsWith('xl/') ? cleaned : `xl/${cleaned}`;
      const parts: string[] = [];
      for (const seg of joined.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') {
          parts.pop();
        } else {
          parts.push(seg);
        }
      }
      return parts.join('/');
    };

    const getAttr = (attrs: string, name: string): string | null => {
      const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
      const m = attrs.match(re);
      return m ? (m[1] ?? m[2] ?? '') : null;
    };

    // Build mapping from worksheet XML path (lowercased) -> sheet name
    const pathToName = new Map<string, string>();
    const findEntryByLower = (targetLower: string): string | undefined => {
      for (const k of entries.keys()) {
        if (k.toLowerCase() === targetLower) return k;
      }
      return undefined;
    };
    const wbKey = findEntryByLower('xl/workbook.xml');
    const relsKey = findEntryByLower('xl/_rels/workbook.xml.rels');
    const wbXml = wbKey ? await readEntryText(wbKey) : null;
    const relsXml = relsKey ? await readEntryText(relsKey) : null;
    if (wbXml && relsXml) {
      const ridToTarget = new Map<string, string>();
      const relRegex = /<(?:[a-zA-Z0-9_]+:)?Relationship\b([^>]*)>/gi;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const attrs = relMatch[1];
        const idVal = getAttr(attrs, 'Id');
        const targetVal = getAttr(attrs, 'Target');
        if (idVal && targetVal) {
          ridToTarget.set(idVal, normalizeZipPath(targetVal).toLowerCase());
        }
      }

      const sheetRegex = /<(?:[a-zA-Z0-9_]+:)?sheet\b([^>]*)>/gi;
      let sheetMatch: RegExpExecArray | null;
      while ((sheetMatch = sheetRegex.exec(wbXml)) !== null) {
        const attrs = sheetMatch[1];
        const nameVal = getAttr(attrs, 'name');
        const ridVal = getAttr(attrs, 'r:id') || getAttr(attrs, 'id');
        if (nameVal && ridVal) {
          const target = ridToTarget.get(ridVal);
          if (target) {
            pathToName.set(target, decodeXmlEntities(nameVal));
          }
        }
      }
    }

    const numericRe = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
    // Matches both self-closing (<c r="A1" s="1"/>) and paired (<c r="A1">...</c>) cells,
    // including optional XML namespace prefixes (<x:c ...>), so an empty styled cell can never
    // swallow the following cell's attributes or <v> value.
    const cellRe = /<(?:[a-zA-Z0-9_]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?c>)/g;
    const vRe = /<(?:[a-zA-Z0-9_]+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?v>/i;

    for (const entryName of entries.keys()) {
      if (!/^xl\/worksheets\/[^/]+\.xml$/i.test(entryName)) continue;
      const xml = await readEntryText(entryName);
      if (!xml) continue;
      const cellMap = new Map<string, string>();

      let cellMatch: RegExpExecArray | null;
      cellRe.lastIndex = 0;
      while ((cellMatch = cellRe.exec(xml)) !== null) {
        const attrs = cellMatch[1];
        const inner = cellMatch[2];
        if (!inner) continue; // Self-closing empty cell
        const rVal = getAttr(attrs, 'r');
        if (!rVal || !/^[A-Za-z]+\d+$/.test(rVal)) continue;
        const addr = rVal.toUpperCase();
        const cellType = getAttr(attrs, 't') || '';

        // Skip normal string / boolean / error / inlineStr cells
        if (cellType === 's' || cellType === 'str' || cellType === 'inlineStr' || cellType === 'b' || cellType === 'e') {
          continue;
        }

        const vM = inner.match(vRe);
        if (!vM) continue;
        const rawV = decodeXmlEntities(vM[1]).trim();
        if (!rawV) continue;

        const isExplicitDate = cellType === 'd';
        if (isExplicitDate || !numericRe.test(rawV)) {
          const normalized = normalizeRescuedDateValue(rawV, isExplicitDate);
          if (normalized) {
            cellMap.set(addr, normalized);
          }
        }
      }

      const key = pathToName.get(entryName.toLowerCase()) || entryName.toLowerCase();
      if (cellMap.size > 0) {
        result.set(key, cellMap);
      }
    }
  } catch {
    // Best-effort rescue only; never fail workbook loading
  }
  return result;
}

export async function readWorkbook(
  input: ArrayBuffer | Uint8Array | Buffer | string,
  opts?: ReadWorkbookOpts
): Promise<WorkBook> {
  if (opts?.isCsv) {
    const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    const csvText =
      typeof input === 'string'
        ? input
        : decoder
        ? decoder.decode(input instanceof ArrayBuffer ? new Uint8Array(input) : input)
        : Buffer.from(input as Uint8Array).toString('utf8');
    const aoa = parseCsvToAoa(csvText);
    const wb = bookNew();
    bookAppendSheet(wb, aoaToSheet(aoa), 'Sheet1');
    return wb;
  }

  const ejWb = new ExcelJS.Workbook();
  let loadData: ArrayBuffer | Uint8Array;
  if (typeof input === 'string') {
    const bytes = new Uint8Array(input.length);
    for (let i = 0; i < input.length; i++) bytes[i] = input.charCodeAt(i) & 0xff;
    loadData = bytes;
  } else if (input instanceof ArrayBuffer) {
    loadData = input;
  } else {
    loadData = input;
  }

  const rescuedDates = await rescueXlsxRawDateCells(loadData);
  await ejWb.xlsx.load(loadData as any);

  const wb = bookNew();
  wb.Workbook = { WBProps: { date1904: Boolean((ejWb.properties as any)?.date1904) } };

  let sheetIdx = 0;
  ejWb.eachSheet((ejWs) => {
    sheetIdx++;
    const ws: WorkSheet = {};
    let maxR = -1;
    let maxC = -1;
    const sheetRescued =
      rescuedDates.get(ejWs.name) || rescuedDates.get(`xl/worksheets/sheet${sheetIdx}.xml`);
    const appliedRescued = new Set<string>();

    ejWs.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const r = rowNumber - 1;
      row.eachCell({ includeEmpty: false }, (ejCell, colNumber) => {
        const c = colNumber - 1;
        const addr = encodeCell({ r, c });
        const rescuedVal = sheetRescued?.get(addr);
        if (rescuedVal !== undefined) {
          appliedRescued.add(addr);
          ws[addr] = { t: 's', v: rescuedVal, w: rescuedVal, z: ejCell.numFmt };
          if (r > maxR) maxR = r;
          if (c > maxC) maxC = c;
          return;
        }

        const { cell } = unwrapExcelJSValue(ejCell.value, ejCell.numFmt);
        if (!cell) return;
        if (ejCell.numFmt) {
          cell.z = ejCell.numFmt;
          if (cell.t === 'd' && cell.v instanceof Date) {
            cell.w = formatDateWithPattern(cell.v, undefined, ejCell.numFmt);
          } else if (cell.t === 'n' && typeof ejCell.text === 'string' && ejCell.text !== '' && !isDateFormat(ejCell.numFmt)) {
            // Preserve formatted number string while keeping numeric value
            cell.w = ejCell.text;
          }
        }
        ws[addr] = cell;
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
      });
    });

    if (sheetRescued) {
      for (const [addr, rescuedVal] of sheetRescued.entries()) {
        if (appliedRescued.has(addr)) continue;
        ws[addr] = { t: 's', v: rescuedVal, w: rescuedVal };
        const decoded = decodeCell(addr);
        if (decoded.r > maxR) maxR = decoded.r;
        if (decoded.c > maxC) maxC = decoded.c;
      }
    }

    if (maxR >= 0 && maxC >= 0) {
      ws['!ref'] = encodeRange({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    }
    bookAppendSheet(wb, ws, ejWs.name);
  });

  return wb;
}

export const utils = {
  book_new: bookNew,
  book_append_sheet: bookAppendSheet,
  aoa_to_sheet: aoaToSheet,
  json_to_sheet: jsonToSheet,
  sheet_to_json: sheetToJson,
  sheet_to_csv: sheetToCsv,
  encode_cell: encodeCell,
  decode_cell: decodeCell,
  encode_col: encodeCol,
  decode_col: decodeCol,
  encode_range: encodeRange,
  decode_range: decodeRange,
};

export const SSF = {
  is_date: isDateFormat,
};

const XLSX = {
  utils,
  SSF,
  isTimeOnlyFormat,
  writeFile,
  writeBuffer: writeWorkbookBuffer,
  readWorkbook,
};

export default XLSX;
