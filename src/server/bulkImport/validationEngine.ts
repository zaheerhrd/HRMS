import { and, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  companies,
  locations,
  departments,
  sections,
  designations,
  grades,
  shifts,
  shiftRosters,
  employees,
  leaveTypes,
  leaveYears,
  leaveEntitlements,
  dailyAttendance,
  costCentres,
  employeeCategories,
  salaryStructures,
  attendancePunches,
  employeeCompensation,
} from '../../db/schema.ts';
import type {
  BulkImportType,
  ImportMode,
  ValidationRowResult,
  ValidationSummary,
  ValidationResponse,
  ColumnMappingItem,
  RowErrorItem,
  RowWarningItem,
  RowDiffItem,
} from '../../types/bulkImport.ts';
import { BULK_IMPORT_TEMPLATES } from './templateDefinitions.ts';
import { validateLeaveOverlap } from '../services/leaveOverlapService.ts';
import { sanitizeUuid } from '../utils/sanitize.ts';

export type NormalizedLeaveStatus = 'APPROVED' | 'PENDING_APPROVAL';
export type NormalizedHalfDayType = 'NONE' | 'FIRST_HALF' | 'SECOND_HALF';

export interface NormalizedHalfDayInput {
  isHalfDay: boolean;
  halfDayType: NormalizedHalfDayType;
  error?: string;
}

export interface LeaveRangeEntry {
  rowNumber: number;
  employeeCode: string;
  leaveTypeCode: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  isHalfDay: boolean;
  halfDayType: NormalizedHalfDayType;
}

export interface LeaveRowValidationIssue {
  field: string;
  message: string;
  code: string;
}

export interface LeaveApplicationRowInput {
  employeeCode?: string;
  leaveTypeCode?: string;
  fromDate?: string;
  toDate?: string;
  rawIsHalfDay?: unknown;
  rawHalfDayType?: unknown;
  rawStatus?: unknown;
}

export interface LeaveApplicationRowCheckResult {
  valid: boolean;
  fromDate: string;
  toDate: string;
  calendarDays: number;
  isHalfDay: boolean;
  halfDayType: NormalizedHalfDayType;
  status: NormalizedLeaveStatus;
  errors: LeaveRowValidationIssue[];
}

export interface LeaveYearRecord {
  id: string;
  name: string;
  yearCode?: string | null;
  companyId?: string | null;
  status?: string | null;
  isCurrent?: boolean | null;
  startDate: string;
  endDate: string;
}

export interface LeaveTypeRecord {
  id: string;
  code: string;
  name?: string | null;
  companyId?: string | null;
}

const LEAVE_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isLeaveIsoDateString(value: string): boolean {
  if (!LEAVE_ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function diffLeaveCalendarDaysInclusive(fromDate: string, toDate: string): number {
  const start = new Date(`${fromDate}T00:00:00Z`).getTime();
  const end = new Date(`${toDate}T00:00:00Z`).getTime();
  return Math.floor((end - start) / 86400000) + 1;
}

export function normalizeLeaveApplicationStatus(raw: unknown): {
  status: NormalizedLeaveStatus;
  error?: string;
} {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { status: 'APPROVED' };
  }
  const token = String(raw).toUpperCase().trim().replace(/[\s-]+/g, '_');
  if (token === 'APPROVED' || token === 'APPROVE') {
    return { status: 'APPROVED' };
  }
  if (token === 'PENDING_APPROVAL' || token === 'PENDING' || token === 'SUBMITTED') {
    return { status: 'PENDING_APPROVAL' };
  }
  return {
    status: 'APPROVED',
    error: `Invalid leave status "${String(raw).trim()}". Allowed values: APPROVED or PENDING_APPROVAL.`,
  };
}

export function normalizeHalfDayInput(
  rawIsHalfDay: unknown,
  rawHalfDayType: unknown
): NormalizedHalfDayInput {
  const boolRaw = String(rawIsHalfDay ?? '').trim().toLowerCase();
  const typeRaw = String(rawHalfDayType ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  const isTrueToken = ['true', '1', 'yes', 'y', 'half', 'half_day'].includes(boolRaw);
  const isFalseToken = ['', 'false', '0', 'no', 'n', 'full', 'none'].includes(boolRaw);

  if (boolRaw !== '' && !isTrueToken && !isFalseToken) {
    return {
      isHalfDay: false,
      halfDayType: 'NONE',
      error: `Invalid Is Half Day value "${String(rawIsHalfDay).trim()}". Use YES/NO or TRUE/FALSE.`,
    };
  }

  let halfDayType: NormalizedHalfDayType = 'NONE';
  if (typeRaw === '' || typeRaw === 'NONE' || typeRaw === 'FULL' || typeRaw === 'FULL_DAY') {
    halfDayType = 'NONE';
  } else if (
    typeRaw === 'FIRST_HALF' ||
    typeRaw === 'FIRST' ||
    typeRaw === '1ST_HALF' ||
    typeRaw === 'AM' ||
    typeRaw === 'MORNING'
  ) {
    halfDayType = 'FIRST_HALF';
  } else if (
    typeRaw === 'SECOND_HALF' ||
    typeRaw === 'SECOND' ||
    typeRaw === '2ND_HALF' ||
    typeRaw === 'PM' ||
    typeRaw === 'AFTERNOON'
  ) {
    halfDayType = 'SECOND_HALF';
  } else {
    return {
      isHalfDay: false,
      halfDayType: 'NONE',
      error: `Invalid Half Day Type "${String(rawHalfDayType).trim()}". Allowed values: NONE, FIRST_HALF, SECOND_HALF.`,
    };
  }

  const isHalfDay = isTrueToken || halfDayType !== 'NONE';
  if (isHalfDay && halfDayType === 'NONE') {
    halfDayType = 'FIRST_HALF';
  }

  return { isHalfDay, halfDayType };
}

export function checkDateRangeOverlap(
  a: Pick<LeaveRangeEntry, 'fromDate' | 'toDate' | 'isHalfDay' | 'halfDayType'>,
  b: Pick<LeaveRangeEntry, 'fromDate' | 'toDate' | 'isHalfDay' | 'halfDayType'>
): boolean {
  if (!a.fromDate || !a.toDate || !b.fromDate || !b.toDate) return false;
  if (a.fromDate > b.toDate || a.toDate < b.fromDate) return false;

  const sameSingleDay =
    a.fromDate === a.toDate &&
    b.fromDate === b.toDate &&
    a.fromDate === b.fromDate;

  if (sameSingleDay && a.isHalfDay && b.isHalfDay) {
    if (
      a.halfDayType !== 'NONE' &&
      b.halfDayType !== 'NONE' &&
      a.halfDayType !== b.halfDayType
    ) {
      return false;
    }
  }

  return true;
}

export function validateLeaveApplicationRow(
  input: LeaveApplicationRowInput
): LeaveApplicationRowCheckResult {
  const errors: LeaveRowValidationIssue[] = [];
  const fromDate = String(input.fromDate || '').trim();
  const rawToDate = String(input.toDate || '').trim();
  const toDate = rawToDate || fromDate;

  const statusResult = normalizeLeaveApplicationStatus(input.rawStatus);
  if (statusResult.error) {
    errors.push({
      field: 'status',
      message: statusResult.error,
      code: 'INVALID_LEAVE_STATUS',
    });
  }

  const halfDayResult = normalizeHalfDayInput(input.rawIsHalfDay, input.rawHalfDayType);
  if (halfDayResult.error) {
    errors.push({
      field: halfDayResult.error.includes('Half Day Type') ? 'half_day_type' : 'is_half_day',
      message: halfDayResult.error,
      code: 'INVALID_HALF_DAY',
    });
  }

  const validFrom = isLeaveIsoDateString(fromDate);
  const validTo = isLeaveIsoDateString(toDate);

  if (!validFrom) {
    errors.push({
      field: 'from_date',
      message: `From Date "${fromDate || '(empty)'}" is not a valid calendar date.`,
      code: 'INVALID_DATE',
    });
  }
  if (!validTo) {
    errors.push({
      field: 'to_date',
      message: `To Date "${toDate || '(empty)'}" is not a valid calendar date.`,
      code: 'INVALID_DATE',
    });
  }

  let calendarDays = 0;
  if (validFrom && validTo) {
    if (fromDate > toDate) {
      errors.push({
        field: 'to_date',
        message: `To Date (${toDate}) cannot be earlier than From Date (${fromDate}).`,
        code: 'INVALID_DATE_RANGE',
      });
    } else {
      calendarDays = diffLeaveCalendarDaysInclusive(fromDate, toDate);
      if (calendarDays > 366) {
        errors.push({
          field: 'to_date',
          message: `Leave span (${calendarDays} days) exceeds the maximum single application limit of 366 days.`,
          code: 'DATE_RANGE_TOO_LONG',
        });
      }
      if (halfDayResult.isHalfDay && fromDate !== toDate) {
        errors.push({
          field: 'half_day_type',
          message: `Half-day leave is only allowed on a single date (From Date ${fromDate} must equal To Date ${toDate}).`,
          code: 'HALF_DAY_MULTI_DAY',
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    fromDate,
    toDate,
    calendarDays,
    isHalfDay: halfDayResult.isHalfDay,
    halfDayType: halfDayResult.halfDayType,
    status: statusResult.status,
    errors,
  };
}

function rankLeaveYearCandidate(
  y: LeaveYearRecord,
  preferredYearIds?: Set<string> | null
): number {
  let score = 0;
  if (preferredYearIds?.has(y.id)) score += 100;
  if (String(y.status || '').toUpperCase() === 'OPEN') score += 20;
  if (y.isCurrent) score += 10;
  return score;
}

function pickBestLeaveYear<T extends LeaveYearRecord>(
  candidates: T[],
  preferredYearIds?: Set<string> | null
): T | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  return [...candidates].sort((a, b) => {
    const scoreDiff =
      rankLeaveYearCandidate(b, preferredYearIds) - rankLeaveYearCandidate(a, preferredYearIds);
    if (scoreDiff !== 0) return scoreDiff;
    return String(b.startDate || '').localeCompare(String(a.startDate || ''));
  })[0];
}

export function resolveLeaveYearForDate<T extends LeaveYearRecord>(
  leaveYearsList: T[],
  fromDate: string,
  explicitYearInput?: unknown,
  companyId?: string | null,
  preferredYearIds?: Set<string> | null
): T | null {
  if (!Array.isArray(leaveYearsList) || leaveYearsList.length === 0) return null;

  const companyFiltered = companyId
    ? leaveYearsList.filter((y) => y.companyId === companyId)
    : [];
  const pool = companyFiltered.length > 0 ? companyFiltered : leaveYearsList;

  const explicit = String(explicitYearInput ?? '').trim();
  if (explicit) {
    const explicitUpper = explicit.toUpperCase();
    const exactMatches = pool.filter(
      (y) =>
        String(y.yearCode || '').toUpperCase().trim() === explicitUpper ||
        String(y.name || '').toUpperCase().trim() === explicitUpper
    );
    if (exactMatches.length > 0) {
      return pickBestLeaveYear(exactMatches, preferredYearIds);
    }

    const partialMatches = pool.filter(
      (y) =>
        String(y.yearCode || '').toUpperCase().includes(explicitUpper) ||
        String(y.name || '').toUpperCase().includes(explicitUpper)
    );
    if (partialMatches.length > 0) {
      return pickBestLeaveYear(partialMatches, preferredYearIds);
    }
  }

  if (fromDate && isLeaveIsoDateString(fromDate)) {
    const rangeMatches = pool.filter((y) => {
      const s = String(y.startDate || '').slice(0, 10);
      const e = String(y.endDate || '').slice(0, 10);
      return Boolean(s && e && fromDate >= s && fromDate <= e);
    });
    if (rangeMatches.length > 0) {
      return pickBestLeaveYear(rangeMatches, preferredYearIds);
    }

    const yearPrefix = fromDate.slice(0, 4);
    const prefixMatches = pool.filter(
      (y) =>
        String(y.yearCode || '').includes(yearPrefix) ||
        String(y.name || '').includes(yearPrefix)
    );
    if (prefixMatches.length > 0) {
      return pickBestLeaveYear(prefixMatches, preferredYearIds);
    }
  }

  return null;
}

export function resolveLeaveTypeForCompany<T extends LeaveTypeRecord>(
  leaveTypesList: T[],
  rawCodeOrName: unknown,
  companyId?: string | null,
  preferredLeaveTypeIds?: Set<string> | null
): T | null {
  const token = String(rawCodeOrName ?? '').toUpperCase().trim();
  if (!token || !Array.isArray(leaveTypesList) || leaveTypesList.length === 0) return null;

  const matches = leaveTypesList.filter(
    (lt) =>
      String(lt.code || '').toUpperCase().trim() === token ||
      String(lt.name || '').toUpperCase().trim() === token
  );
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  const score = (lt: T): number => {
    let s = 0;
    if (preferredLeaveTypeIds?.has(lt.id)) s += 100;
    if (companyId && lt.companyId === companyId) s += 20;
    else if (!lt.companyId) s += 10;
    return s;
  };

  return [...matches].sort((a, b) => score(b) - score(a))[0];
}

export function buildLeaveBatchUniqueKey(params: {
  employeeCode: string;
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
  halfDayType: NormalizedHalfDayType;
}): string {
  const emp = String(params.employeeCode || '').toUpperCase().trim();
  const suffix = params.isHalfDay ? params.halfDayType : 'FULL';
  return `LA_${emp}_${params.fromDate}_${params.toDate}_${suffix}`;
}

export function buildBulkLeaveApplicationNumber(batchNumber: string, rowNumber: number): string {
  const digits = String(batchNumber || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const compactBatch = digits.replace(/^BATCH/, '').slice(-10) || '0000000000';
  const rowPart = String(rowNumber).padStart(4, '0').slice(-4);
  const rand = Math.floor(Math.random() * 46656)
    .toString(36)
    .padStart(3, '0')
    .toUpperCase();
  return `LV-${compactBatch}-${rowPart}-${rand}`.slice(0, 24);
}

// Normalizes company name or legal entity string for resilient fuzzy matching
export function normalizeCompanyToken(str: string): string {
  return String(str || '')
    .toUpperCase()
    .replace(/^\d+[\s.)-]+/, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^A-Z0-9]/g, ' ')
    .replace(/\b(LIMITED|LIMIT|LTD|PVT|PRIVATE|SMC|CORP|CORPORATION|INC|INDUSTRIES|INDUSTRY)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Helper to validate date format (supports DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY, YYYY-MM-DD, Excel serials, ISO, etc.)
export function isValidDate(dateStr: any): boolean {
  if (dateStr === null || dateStr === undefined || dateStr === '') return false;
  if (dateStr instanceof Date) return !isNaN(dateStr.getTime());
  const clean = String(dateStr).trim();
  if (!clean) return false;

  // Excel serial number (e.g. 25000 to 75000)
  if (/^\d{5}$/.test(clean)) {
    const num = parseInt(clean, 10);
    return num >= 25000 && num <= 75000;
  }

  // DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(clean)) return true;

  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(clean)) return true;

  // DD-Mon-YYYY (e.g. 15-Jan-2026)
  if (/^\d{1,2}[-/. ][a-zA-Z]{3,9}[-/. ]\d{2,4}/.test(clean)) return true;

  const d = new Date(clean);
  return !isNaN(d.getTime());
}

// Normalizes flexible date strings (prioritizing Pakistan standard DD-MM-YYYY) to YYYY-MM-DD WITHOUT timezone drift
export function normalizeDateStr(dateStr: any): string {
  if (dateStr === null || dateStr === undefined || dateStr === '') return '';
  if (dateStr instanceof Date) {
    const y = dateStr.getFullYear();
    const m = String(dateStr.getMonth() + 1).padStart(2, '0');
    const d = String(dateStr.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const clean = String(dateStr).trim();
  if (!clean) return '';

  // 0. Excel serial number (e.g. 45840 -> 2025-07-01)
  if (/^\d{5}$/.test(clean)) {
    const serial = parseInt(clean, 10);
    if (serial >= 25000 && serial <= 75000) {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      const parsedDate = new Date(excelEpoch.getTime() + serial * 86400000);
      const y = parsedDate.getUTCFullYear();
      const m = String(parsedDate.getUTCMonth() + 1).padStart(2, '0');
      const d = String(parsedDate.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  // 1. Matches DD-MM-YYYY, DD/MM/YYYY or DD.MM.YYYY (Standard in Pakistan)
  const dmyMatch = clean.match(/^(\d{1,2})[-/.\s](\d{1,2})[-/.\s](\d{2,4})/);
  if (dmyMatch) {
    let part1 = parseInt(dmyMatch[1], 10);
    let part2 = parseInt(dmyMatch[2], 10);
    let year = dmyMatch[3];
    if (year.length === 2) {
      year = `20${year}`;
    }
    let day = String(part1).padStart(2, '0');
    let month = String(part2).padStart(2, '0');
    if (part1 <= 12 && part2 > 12) {
      // MM/DD/YYYY format detected
      month = String(part1).padStart(2, '0');
      day = String(part2).padStart(2, '0');
    }
    return `${year}-${month}-${day}`;
  }

  // 2. Matches YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD with optional time part
  const ymdMatch = clean.match(/^(\d{4})[-/.\s](\d{1,2})[-/.\s](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // 3. Matches DD-Mon-YYYY, e.g. 01-Jul-2026, 31-Dec-2026, 1-Aug-2026
  const monMap: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  const dMonYMatch = clean.match(/^(\d{1,2})[-/.\s]([a-zA-Z]{3,9})[-/.\s](\d{2,4})/);
  if (dMonYMatch) {
    const day = dMonYMatch[1].padStart(2, '0');
    const monKey = dMonYMatch[2].toLowerCase().slice(0, 3);
    let year = dMonYMatch[3];
    if (year.length === 2) year = `20${year}`;
    const month = monMap[monKey];
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  // 4. Fallback: Parse with Date, extracting local components
  const d = new Date(clean);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  return clean;
}

// Normalizes any time string, ISO 8601 UTC timestamp, or full datetime string to standard 24-hour HH:mm
export function normalizeTimeStr(timeStr: any): string {
  if (timeStr === null || timeStr === undefined) return '';
  const clean = String(timeStr).trim();
  if (!clean) return '';

  // 1. ISO 8601 with "T" (e.g. "2026-07-03T03:33:00.000Z", "2026-07-03T03:33:00", "2026-07-03T03:33")
  if (clean.includes('T')) {
    const afterT = clean.split('T')[1];
    const matchT = afterT.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\s*(am|pm)?/i);
    if (matchT) {
      let hours = parseInt(matchT[1], 10);
      const minutes = matchT[2];
      const meridiem = matchT[4] ? matchT[4].toLowerCase() : null;
      if (meridiem === 'pm' && hours < 12) hours += 12;
      else if (meridiem === 'am' && hours === 12) hours = 0;
      if (hours >= 0 && hours <= 23 && parseInt(minutes, 10) >= 0 && parseInt(minutes, 10) <= 59) {
        return `${String(hours).padStart(2, '0')}:${minutes}`;
      }
    }
  }

  // 2. Full date-time with space (e.g. "2026-07-03 03:33:00", "03/07/2026 03:33 PM")
  const matchDateTime = clean.match(/(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(am|pm)?/i);
  if (matchDateTime) {
    let hours = parseInt(matchDateTime[1], 10);
    const minutes = matchDateTime[2];
    const meridiem = matchDateTime[4] ? matchDateTime[4].toLowerCase() : null;
    if (meridiem === 'pm' && hours < 12) hours += 12;
    else if (meridiem === 'am' && hours === 12) hours = 0;
    if (hours >= 0 && hours <= 23 && parseInt(minutes, 10) >= 0 && parseInt(minutes, 10) <= 59) {
      return `${String(hours).padStart(2, '0')}:${minutes}`;
    }
  }

  // 3. 12-hour AM/PM time (e.g. "03:33 PM", "3:33am", "12:15 pm")
  const match12 = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*(am|pm)$/i);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = match12[2];
    const meridiem = match12[3].toLowerCase();
    if (meridiem === 'pm' && hours < 12) hours += 12;
    else if (meridiem === 'am' && hours === 12) hours = 0;
    if (hours >= 0 && hours <= 23 && parseInt(minutes, 10) >= 0 && parseInt(minutes, 10) <= 59) {
      return `${String(hours).padStart(2, '0')}:${minutes}`;
    }
  }

  // 4. Standard 24-hour time (e.g. "03:33", "3:33", "18:00", "18:00:00")
  const match24 = clean.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
  if (match24) {
    const hours = parseInt(match24[1], 10);
    const minutes = match24[2];
    if (hours >= 0 && hours <= 23 && parseInt(minutes, 10) >= 0 && parseInt(minutes, 10) <= 59) {
      return `${String(hours).padStart(2, '0')}:${minutes}`;
    }
  }

  // 5. Excel numeric day fraction (e.g. 0.1479166667)
  const num = Number(clean);
  if (!isNaN(num) && num >= 0 && num < 1 && clean !== '0' && clean !== '') {
    const totalMins = Math.round(num * 24 * 60);
    const h = Math.floor(totalMins / 60) % 24;
    const m = totalMins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // 6. Generic regex extraction for any embedded time pattern "HH:MM"
  const embedded = clean.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?/i);
  if (embedded) {
    let hours = parseInt(embedded[1], 10);
    const minutes = embedded[2];
    const meridiem = embedded[4] ? embedded[4].toLowerCase() : null;
    if (meridiem === 'pm' && hours < 12) hours += 12;
    else if (meridiem === 'am' && hours === 12) hours = 0;
    if (hours >= 0 && hours <= 23 && parseInt(minutes, 10) >= 0 && parseInt(minutes, 10) <= 59) {
      return `${String(hours).padStart(2, '0')}:${minutes}`;
    }
  }

  return '';
}

// Helper to validate time: accepts 24-hr (HH:mm, HH:mm:ss), 12-hr (HH:mm am/pm), or ISO 8601 timestamps
export function isValidTime(timeStr: string): boolean {
  if (!timeStr) return false;
  const normalized = normalizeTimeStr(timeStr);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(normalized);
}

/**
 * Defensively converts any Date, string, or unknown value to an ISO 8601 string.
 * Never invokes .toISOString() without first confirming value is a valid Date instance.
 */
export function safeToIsoString(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return !isNaN(value.getTime()) ? value.toISOString() : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // If it's already an ISO string or valid date string, construct a Date safely
    const parsed = new Date(trimmed);
    return !isNaN(parsed.getTime()) ? parsed.toISOString() : trimmed;
  }
  return null;
}

/**
 * Formats any time or date value strictly as a pure "HH:mm:ss" string for PostgreSQL time/varchar columns.
 */
export const formatTime = (val: any): string | null => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
      return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
    }
  }
  const d = val instanceof Date ? val : new Date(val);
  return isNaN(d.getTime()) ? null : d.toTimeString().split(' ')[0];
};

export function extractTimeString(value: unknown): string | null {
  return formatTime(value);
}

/**
 * Safely converts an input into a valid JavaScript Date object suitable for Drizzle ORM
 * timestamp with time zone columns (e.g. punchTime, firstPunchIn, lastPunchOut).
 * Returns null if the value is missing or invalid.
 */
export function safeToTimestampDate(value: unknown, fallbackDateStr?: string | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return !isNaN(value.getTime()) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // If it is already a full ISO string or timestamp with space
    if (trimmed.includes('T') || (trimmed.includes('-') && trimmed.includes(':'))) {
      const dt = new Date(trimmed);
      if (!isNaN(dt.getTime())) return dt;
    }
    // If it is just a time e.g. "08:30" or "08:30:00" and fallbackDateStr is provided
    if (fallbackDateStr) {
      const time = extractTimeString(trimmed) || trimmed;
      const dt = new Date(`${fallbackDateStr}T${time}`);
      if (!isNaN(dt.getTime())) return dt;
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

/**
 * Ensures any time representation (string, Date, ISO timestamp) is strictly converted
 * into a database-safe TIME string formatted as "HH:mm:ss" (or null if absent/invalid).
 * NEVER returns a JavaScript Date object, preventing driver serialization issues.
 */
export function toTimeString(val: unknown): string | null {
  return extractTimeString(val);
}



// Helper to validate CNIC
function isValidCNIC(cnicStr: string): boolean {
  const clean = cnicStr.replace(/\D/g, '');
  return clean.length === 13;
}

// Helper to validate Pakistani IBAN format (24 characters, starting with PK)
function isValidPakistaniIBAN(ibanStr: string): boolean {
  const clean = ibanStr.replace(/[\s-]/g, '').toUpperCase();
  return /^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(clean);
}

/**
 * Robust flexible shift matcher: handles codes, names, demo suffixes like [DEMO] and (09:00 - 18:00),
 * substrings, and token overlap (e.g. 'General Shift' matches 'General Corporate Shift').
 */
export function findShiftFlexible(raw: string, allShiftsList: any[] = []): any | null {
  if (!raw) return null;
  const rawNorm = String(raw).trim().toUpperCase();
  const rawClean = rawNorm.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();

  // 1. Exact code or exact name match
  for (const s of allShiftsList) {
    const sCode = String(s.code || s.shiftCode || '').trim().toUpperCase();
    const sName = String(s.name || s.shiftName || '').trim().toUpperCase();
    if (sCode && sCode === rawNorm) return s;
    if (sName && sName === rawNorm) return s;
  }

  // 2. Clean name match (without [DEMO] and time windows)
  for (const s of allShiftsList) {
    const sName = String(s.name || s.shiftName || '').trim().toUpperCase();
    const sClean = sName.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
    if (sClean && (sClean === rawClean || sClean === rawNorm)) return s;
  }

  // 3. Substring match
  for (const s of allShiftsList) {
    const sCode = String(s.code || s.shiftCode || '').trim().toUpperCase();
    const sName = String(s.name || s.shiftName || '').trim().toUpperCase();
    const sClean = sName.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
    if (sClean && (sClean.includes(rawClean) || rawClean.includes(sClean))) return s;
    if (sName && (sName.includes(rawNorm) || rawNorm.includes(sName))) return s;
    if (sCode && (sCode.includes(rawNorm) || rawNorm.includes(sCode))) return s;
  }

  // 4. Token overlap (e.g. 'General Shift' matches 'General Corporate Shift')
  const rawWords = rawClean.split(/\s+/).filter((w) => w.length > 1);
  if (rawWords.length >= 2) {
    for (const s of allShiftsList) {
      const sName = String(s.name || s.shiftName || '').trim().toUpperCase();
      const sClean = sName.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
      const sWords = sClean.split(/\s+/).filter((w) => w.length > 1);
      const matchCount = rawWords.filter((w) => sWords.includes(w)).length;
      if (matchCount === rawWords.length || matchCount >= 2) return s;
    }
  }

  return null;
}

export async function validateImportPayload(params: {
  importType: BulkImportType;
  importMode: ImportMode;
  companyId?: string | null;
  columnMappings: ColumnMappingItem[];
  rawRows: Record<string, any>[];
  fileName: string;
  fileSize?: number;
  lookupOptions?: {
    companies?: any[];
    locations?: any[];
    departments?: any[];
    designations?: any[];
    grades?: any[];
    shifts?: any[];
    employees?: any[];
    leaveTypes?: any[];
    leaveYears?: any[];
    costCentres?: any[];
    employeeCategories?: any[];
    salaryStructures?: any[];
  };
}): Promise<ValidationResponse> {
  const { importType, importMode, companyId, columnMappings, rawRows, fileName, fileSize, lookupOptions } = params;
  const template = BULK_IMPORT_TEMPLATES[importType];
  if (!template) {
    throw new Error(`Unsupported import type: ${importType}`);
  }

  // 1. Build mapping dictionary: { uploadedColumnKey -> templateFieldKey }
  const mappingDict: Record<string, string> = {};
  for (const m of columnMappings) {
    if (m.matched && m.hrmsField) {
      mappingDict[m.uploadedColumn.trim().toLowerCase()] = m.hrmsField;
    }
  }

  // Check required fields in template
  const mappedTemplateKeys = new Set(Object.values(mappingDict));
  const missingRequiredFields = template.columns
    .filter((col) => col.required && !mappedTemplateKeys.has(col.key))
    .map((col) => col.name);

  // 2. Pre-fetch reference caches (use provided lookupOptions or selectively fetch safely)
  let allCompanies = lookupOptions?.companies;
  let allLocations = lookupOptions?.locations;
  let allDepartments = lookupOptions?.departments;
  let allDesignations = lookupOptions?.designations;
  let allGrades = lookupOptions?.grades;
  let allShifts = lookupOptions?.shifts;
  let allEmployees = lookupOptions?.employees;
  let allLeaveTypes = lookupOptions?.leaveTypes;
  let allLeaveYears = lookupOptions?.leaveYears;
  let allCostCentres = lookupOptions?.costCentres;
  let allCategories = lookupOptions?.employeeCategories;
  let allStructures = lookupOptions?.salaryStructures;

  const norm = String(importType || '').trim().toLowerCase();
  const isDesignations = norm === 'designations' || norm === 'designation';
  const isEmployees = norm === 'employees' || norm === 'employee' || norm.includes('employee');
  const isLeaveRelated = norm.includes('leave');
  const isPayrollCompensation =
    norm.includes('salar') ||
    norm.includes('payroll') ||
    norm.includes('compensation') ||
    norm.includes('structure') ||
    norm.includes('fuel');
  const isLoans = norm.includes('loan');
  const isDepartment = norm.includes('department') || norm.includes('section');
  const isGrade = norm.includes('grade');
  const isShift = norm.includes('shift');
  const isAttendance = norm.includes('attendance') || norm.includes('punch') || norm.includes('roster');
  const isCostCentre = norm.includes('cost_centre') || norm.includes('cost_center');

  if (allCompanies === undefined) {
    try {
      allCompanies = await db
        .select({
          id: companies.id,
          code: companies.companyCode,
          name: companies.companyName,
          legalName: companies.legalName,
        })
        .from(companies);
    } catch {
      allCompanies = [];
    }
  }

  if (!isDesignations) {
    if (allLocations === undefined && (isEmployees || norm.includes('location'))) {
      try {
        allLocations = await db
          .select({ id: locations.id, code: locations.locationCode, name: locations.locationName, companyId: locations.companyId })
          .from(locations);
      } catch {
        allLocations = [];
      }
    }

    if (allDepartments === undefined && (isEmployees || isDepartment)) {
      try {
        allDepartments = await db
          .select({ id: departments.id, code: departments.departmentCode, name: departments.departmentName, companyId: departments.companyId })
          .from(departments);
      } catch {
        allDepartments = [];
      }
    }

    if (allDesignations === undefined && (isEmployees || isDesignations)) {
      try {
        allDesignations = await db
          .select({ id: designations.id, code: designations.designationCode, name: designations.designationName, companyId: designations.companyId })
          .from(designations);
      } catch {
        allDesignations = [];
      }
    }

    if (allGrades === undefined && (isEmployees || isGrade)) {
      try {
        allGrades = await db
          .select({ id: grades.id, code: grades.gradeCode, name: grades.gradeName, companyId: grades.companyId })
          .from(grades);
      } catch {
        allGrades = [];
      }
    }

    if (allShifts === undefined && (isEmployees || isShift || isAttendance)) {
      try {
        allShifts = await db
          .select({ id: shifts.id, code: shifts.shiftCode, name: shifts.shiftName, companyId: shifts.companyId })
          .from(shifts);
      } catch {
        allShifts = [];
      }
    }

    if (allEmployees === undefined && (isEmployees || isAttendance || isLeaveRelated || isPayrollCompensation || isLoans)) {
      try {
        allEmployees = await db
          .select({
            id: employees.id,
            employeeId: employees.employeeId,
            fullName: employees.fullName,
            status: employees.status,
            companyId: employees.companyId,
          })
          .from(employees);
      } catch {
        allEmployees = [];
      }
    }

    if (allLeaveTypes === undefined && isLeaveRelated) {
      try {
        allLeaveTypes = await db
          .select({ id: leaveTypes.id, code: leaveTypes.leaveCode, name: leaveTypes.leaveName, companyId: leaveTypes.companyId })
          .from(leaveTypes);
      } catch {
        allLeaveTypes = [];
      }
    }

    if (allLeaveYears === undefined && isLeaveRelated) {
      try {
        allLeaveYears = await db
          .select({
            id: leaveYears.id,
            name: leaveYears.yearName,
            yearCode: leaveYears.yearCode,
            companyId: leaveYears.companyId,
            status: leaveYears.status,
            isCurrent: leaveYears.isCurrent,
            startDate: leaveYears.startDate,
            endDate: leaveYears.endDate,
          })
          .from(leaveYears);
      } catch {
        allLeaveYears = [];
      }
    }

    if (allCostCentres === undefined && (isEmployees || isCostCentre)) {
      try {
        allCostCentres = await db
          .select({ id: costCentres.id, code: costCentres.costCentreCode, name: costCentres.costCentreName, companyId: costCentres.companyId })
          .from(costCentres);
      } catch {
        allCostCentres = [];
      }
    }

    if (allCategories === undefined && isEmployees) {
      try {
        allCategories = await db
          .select({ id: employeeCategories.id, code: employeeCategories.categoryCode, name: employeeCategories.categoryName })
          .from(employeeCategories);
      } catch {
        allCategories = [];
      }
    }

    if (allStructures === undefined && isPayrollCompensation) {
      try {
        allStructures = await db
          .select({ id: salaryStructures.id, code: salaryStructures.structureCode, name: salaryStructures.structureName, companyId: salaryStructures.companyId })
          .from(salaryStructures);
      } catch {
        allStructures = [];
      }
    }
  }

  // Ensure arrays
  allCompanies = allCompanies || [];
  allLocations = allLocations || [];
  allDepartments = allDepartments || [];
  allDesignations = allDesignations || [];
  allGrades = allGrades || [];
  allShifts = allShifts || [];
  allEmployees = allEmployees || [];
  allLeaveTypes = allLeaveTypes || [];
  allLeaveYears = allLeaveYears || [];
  allCostCentres = allCostCentres || [];
  allCategories = allCategories || [];
  allStructures = allStructures || [];

  // Resilient Company Lookups (supporting Code, Name, Legal Name, Token, & Fuzzy Matching)
  const findCompany = (rawVal: any) => {
    if (!rawVal) return null;
    const str = String(rawVal).trim();
    if (!str) return null;
    const upper = str.toUpperCase();
    const token = normalizeCompanyToken(str);

    // 1. Exact ID
    const byId = allCompanies.find((c: any) => c.id === str);
    if (byId) return byId;

    // 2. Exact Code
    const byCode = allCompanies.find((c: any) => c.code && String(c.code).toUpperCase().trim() === upper);
    if (byCode) return byCode;

    // 3. Exact Name or LegalName
    const byName = allCompanies.find(
      (c: any) =>
        (c.name && String(c.name).toUpperCase().trim() === upper) ||
        (c.legalName && String(c.legalName).toUpperCase().trim() === upper)
    );
    if (byName) return byName;

    // 4. Token match
    const byToken = allCompanies.find((c: any) => {
      const cCodeTok = normalizeCompanyToken(c.code);
      const cNameTok = normalizeCompanyToken(c.name);
      const cLegTok = normalizeCompanyToken(c.legalName);
      return (
        token === cCodeTok ||
        token === cNameTok ||
        token === cLegTok ||
        (token.length >= 3 && (cNameTok.includes(token) || token.includes(cNameTok)))
      );
    });
    if (byToken) return byToken;

    // 5. Keyword heuristic for group entities
    if (upper.includes('NEXTIC') || upper.includes('NEXTTIC') || upper.startsWith('NEX')) {
      return allCompanies.find((c: any) => String(c.code).toUpperCase() === 'NEX');
    }
    if (upper.includes('GIFTO') || upper.startsWith('GPI')) {
      return allCompanies.find((c: any) => String(c.code).toUpperCase() === 'GPI');
    }
    if (upper.includes('CONTINENTAL') || upper.startsWith('CPI')) {
      return allCompanies.find((c: any) => String(c.code).toUpperCase() === 'CPI');
    }

    return null;
  };

  const companyByCode = new Map<string, any>();
  const companyByName = new Map<string, any>();
  allCompanies.forEach((c: any) => {
    if (c.code) companyByCode.set(String(c.code).toUpperCase().trim(), c);
    if (c.name) companyByName.set(String(c.name).toUpperCase().trim(), c);
    if (c.legalName) companyByName.set(String(c.legalName).toUpperCase().trim(), c);
  });

  const locationByCode = new Map<string, any>();
  const locationByName = new Map<string, any>();
  allLocations.forEach((l: any) => {
    if (l.code) locationByCode.set(String(l.code).toUpperCase().trim(), l);
    if (l.name) locationByName.set(String(l.name).toUpperCase().trim(), l);
  });

  const departmentByCode = new Map<string, any>();
  const departmentByName = new Map<string, any>();
  allDepartments.forEach((d: any) => {
    if (d.code) departmentByCode.set(String(d.code).toUpperCase().trim(), d);
    if (d.name) departmentByName.set(String(d.name).toUpperCase().trim(), d);
  });

  const designationByCode = new Map<string, any>();
  const designationByName = new Map<string, any>();
  allDesignations.forEach((d: any) => {
    if (d.code) designationByCode.set(String(d.code).toUpperCase().trim(), d);
    if (d.name) designationByName.set(String(d.name).toUpperCase().trim(), d);
  });

  const gradeByCode = new Map<string, any>();
  const gradeByName = new Map<string, any>();
  allGrades.forEach((g: any) => {
    if (g.code) gradeByCode.set(String(g.code).toUpperCase().trim(), g);
    if (g.name) gradeByName.set(String(g.name).toUpperCase().trim(), g);
  });

  const shiftByCode = new Map<string, any>();
  const shiftByName = new Map<string, any>();
  allShifts.forEach((s: any) => {
    if (s.code) shiftByCode.set(String(s.code).toUpperCase().trim(), s);
    if (s.name) shiftByName.set(String(s.name).toUpperCase().trim(), s);
  });

  const employeeByCode = new Map(allEmployees.map((e: any) => [String(e.employeeId).toUpperCase().trim(), e]));

  // Pre-index employees uploaded inside this same batch so reporting managers defined in any row order validate cleanly
  const batchEmployeesList: Array<{ employeeId: string; fullName: string }> = [];
  const batchEmployeeByCode = new Map<string, { employeeId: string; fullName: string }>();
  if (importType === 'EMPLOYEE_MASTER') {
    for (const r of rawRows) {
      const temp: Record<string, any> = {};
      for (const [rawKey, rawVal] of Object.entries(r)) {
        const cleanRawKey = rawKey.trim().toLowerCase();
        const tf =
          mappingDict[cleanRawKey] ||
          (template.columns.some((c) => c.key.toLowerCase() === cleanRawKey)
            ? template.columns.find((c) => c.key.toLowerCase() === cleanRawKey)?.key
            : undefined);
        if (tf) temp[tf] = typeof rawVal === 'string' ? rawVal.trim() : rawVal;
      }
      const code = String(temp.employee_id || '').toUpperCase().trim();
      if (!code) continue;
      const fName =
        String(temp.full_name || '').trim() ||
        `${String(temp.first_name || '').trim()} ${String(temp.last_name || '').trim()}`.trim() ||
        code;
      const entry = { employeeId: code, fullName: fName };
      batchEmployeesList.push(entry);
      batchEmployeeByCode.set(code, entry);
    }
  }

  const leaveTypeByCode = new Map<string, any>();
  const leaveTypeByName = new Map<string, any>();
  allLeaveTypes.forEach((lt: any) => {
    if (lt.code) leaveTypeByCode.set(String(lt.code).toUpperCase().trim(), lt);
    if (lt.name) leaveTypeByName.set(String(lt.name).toUpperCase().trim(), lt);
  });

  const costCentreByCode = new Map<string, any>();
  const costCentreByName = new Map<string, any>();
  allCostCentres.forEach((cc: any) => {
    if (cc.code) costCentreByCode.set(String(cc.code).toUpperCase().trim(), cc);
    if (cc.name) costCentreByName.set(String(cc.name).toUpperCase().trim(), cc);
  });

  const categoryByCode = new Map<string, any>();
  const categoryByName = new Map<string, any>();
  allCategories.forEach((cat: any) => {
    if (cat.code) categoryByCode.set(String(cat.code).toUpperCase().trim(), cat);
    if (cat.name) categoryByName.set(String(cat.name).toUpperCase().trim(), cat);
  });

  const structureByCode = new Map<string, any>();
  const structureByName = new Map<string, any>();
  allStructures.forEach((st: any) => {
    if (st.code) structureByCode.set(String(st.code).toUpperCase().trim(), st);
    if (st.name) structureByName.set(String(st.name).toUpperCase().trim(), st);
  });

  const findStructureForCompany = (rawVal: string, targetCompId?: string | null) => {
    const key = String(rawVal || '').toUpperCase().trim();
    if (!key) return { match: null, crossCompanyMatch: null };
    const matchesKey = (st: any) =>
      String(st.code || '').toUpperCase().trim() === key ||
      String(st.name || '').toUpperCase().trim() === key;

    const candidates = allStructures.filter(matchesKey);
    if (candidates.length === 0) return { match: null, crossCompanyMatch: null };

    if (targetCompId) {
      const exactComp = candidates.find((st: any) => st.companyId === targetCompId);
      if (exactComp) return { match: exactComp, crossCompanyMatch: null };
    }
    const shared = candidates.find((st: any) => !st.companyId);
    if (shared) return { match: shared, crossCompanyMatch: null };

    // If there is only one structure by this name across the group, allow it gracefully
    if (candidates.length === 1) {
      return { match: candidates[0], crossCompanyMatch: null };
    }

    return { match: null, crossCompanyMatch: candidates[0] };
  };

  // 3. Process each row
  const rowResults: ValidationRowResult[] = [];
  const inMemorySeenKeys = new Set<string>();
  const batchRosterRangesByEmp = new Map<string, Array<{ rowNumber: number; startDate: string; endDate: string; shift: string }>>();
  const batchLeaveRangesByEmp = new Map<string, LeaveRangeEntry[]>();
  const batchPendingBalanceUsed = new Map<string, number>();
  const entitlementByEmpLtYear = new Map<string, number>();
  const entitledYearIdsByEmp = new Map<string, Set<string>>();
  const entitledLeaveTypeIdsByEmpYear = new Map<string, Set<string>>();
  const lockedAttendanceDatesByEmp = new Map<string, Set<string>>();
  let existingRostersList: any[] = [];
  if (importType === 'SHIFT_ROSTERS') {
    try {
      existingRostersList = await db
        .select({
          id: shiftRosters.id,
          employeeId: shiftRosters.employeeId,
          startDate: shiftRosters.startDate,
          endDate: shiftRosters.endDate,
          rosterDate: shiftRosters.rosterDate,
          shiftId: shiftRosters.shiftId,
          shiftName: shifts.shiftName,
          shiftCode: shifts.shiftCode,
          status: shiftRosters.status,
        })
        .from(shiftRosters)
        .leftJoin(shifts, eq(shiftRosters.shiftId, shifts.id))
        .where(ne(shiftRosters.status, 'CANCELLED'));
    } catch {
      existingRostersList = [];
    }
  }
  if (importType === 'LEAVE_APPLICATIONS') {
    try {
      const ents = await db
        .select({
          employeeId: leaveEntitlements.employeeId,
          leaveTypeId: leaveEntitlements.leaveTypeId,
          leaveYearId: leaveEntitlements.leaveYearId,
          closingBalance: leaveEntitlements.closingBalance,
          pendingApproval: leaveEntitlements.pendingApproval,
        })
        .from(leaveEntitlements);
      for (const e of ents) {
        const available = Number(e.closingBalance || 0) - Number(e.pendingApproval || 0);
        entitlementByEmpLtYear.set(`${e.employeeId}_${e.leaveTypeId}_${e.leaveYearId}`, available);

        const empYears = entitledYearIdsByEmp.get(e.employeeId) || new Set<string>();
        empYears.add(e.leaveYearId);
        entitledYearIdsByEmp.set(e.employeeId, empYears);

        const empYearKey = `${e.employeeId}_${e.leaveYearId}`;
        const empYearTypes = entitledLeaveTypeIdsByEmpYear.get(empYearKey) || new Set<string>();
        empYearTypes.add(e.leaveTypeId);
        entitledLeaveTypeIdsByEmpYear.set(empYearKey, empYearTypes);
      }
    } catch {
      // Optional balance check skips gracefully if unavailable
    }
    try {
      const lockedRows = await db
        .select({
          employeeId: dailyAttendance.employeeId,
          attendanceDate: dailyAttendance.attendanceDate,
        })
        .from(dailyAttendance)
        .where(eq(dailyAttendance.isLocked, true));
      for (const lr of lockedRows) {
        const set = lockedAttendanceDatesByEmp.get(lr.employeeId) || new Set<string>();
        set.add(String(lr.attendanceDate).slice(0, 10));
        lockedAttendanceDatesByEmp.set(lr.employeeId, set);
      }
    } catch {
      // Optional lock check skips gracefully if unavailable
    }
  }

  let newCount = 0;
  let existingCount = 0;
  let duplicateCount = 0;
  let errorRowCount = 0;
  let warningRowCount = 0;

  for (let idx = 0; idx < rawRows.length; idx++) {
    const rawRow = rawRows[idx];
    const rowValues = Object.values(rawRow).map((v) => String(v || '').trim());
    // Skip instruction and secondary header rows
    if (rowValues.some((v) => v.startsWith('[') && v.includes(']'))) continue;
    if (rowValues.some((v) => v.includes('(*)'))) continue;
    if (rowValues.every((v) => v === '')) continue;

    const rowNumber = idx + 1;
    const errors: RowErrorItem[] = [];
    const warnings: RowWarningItem[] = [];
    const differences: RowDiffItem[] = [];
    const mappedData: Record<string, any> = {};

    // Remap raw row fields based on column mapping (with fallback to direct key match)
    for (const [rawKey, rawVal] of Object.entries(rawRow)) {
      const cleanRawKey = rawKey.trim().toLowerCase();
      const targetField =
        mappingDict[cleanRawKey] ||
        (template.columns.some((c) => c.key.toLowerCase() === cleanRawKey)
          ? template.columns.find((c) => c.key.toLowerCase() === cleanRawKey)?.key
          : undefined);

      if (targetField) {
        mappedData[targetField] = typeof rawVal === 'string' ? rawVal.trim() : rawVal;
      }
    }

    // Default missing fields
    for (const col of template.columns) {
      if (mappedData[col.key] === undefined || mappedData[col.key] === null) {
        mappedData[col.key] = '';
      }
    }

    // Validate each column definition
    for (const col of template.columns) {
      const val = mappedData[col.key];
      const strVal = String(val ?? '').trim();

      // Required check
      if (col.required && (!strVal || strVal === '')) {
        errors.push({
          field: col.key,
          message: `Mandatory field "${col.name}" is missing or empty.`,
          code: 'REQUIRED_FIELD_MISSING',
        });
        continue;
      }

      // If empty and not required, skip further type checks
      if (!strVal) continue;

      // Type checks
      if (col.type === 'number') {
        const num = Number(strVal);
        if (isNaN(num)) {
          errors.push({
            field: col.key,
            message: `Field "${col.name}" must be a valid number (got "${strVal}").`,
            code: 'INVALID_NUMBER',
          });
        }
      } else if (col.type === 'decimal') {
        const num = parseFloat(strVal);
        if (isNaN(num)) {
          errors.push({
            field: col.key,
            message: `Field "${col.name}" must be a valid decimal amount (got "${strVal}").`,
            code: 'INVALID_DECIMAL',
          });
        }
      } else if (col.type === 'date') {
        if (!isValidDate(strVal)) {
          errors.push({
            field: col.key,
            message: `Field "${col.name}" must be a valid date in DD-MM-YYYY or DD/MM/YYYY format (got "${strVal}").`,
            code: 'INVALID_DATE_FORMAT',
          });
        } else {
          mappedData[col.key] = normalizeDateStr(strVal);
        }
      } else if (col.type === 'time') {
        if (!isValidTime(strVal)) {
          errors.push({
            field: col.key,
            message: `Field "${col.name}" must be valid time e.g. 09:00, 18:00, or 09:00 AM / 06:00 PM (got "${strVal}").`,
            code: 'INVALID_TIME_FORMAT',
          });
        } else {
          mappedData[col.key] = normalizeTimeStr(strVal);
        }
      } else if (col.type === 'boolean') {
        const lower = strVal.toLowerCase();
        const validTrues = ['true', '1', 'yes', 'y', 'allowed'];
        const validFalses = ['false', '0', 'no', 'n', 'not allowed', 'disallowed'];
        if (!validTrues.includes(lower) && !validFalses.includes(lower)) {
          errors.push({
            field: col.key,
            message: `Field "${col.name}" must be Yes/No, Allowed/Not Allowed, or True/False (got "${strVal}").`,
            code: 'INVALID_BOOLEAN',
          });
        } else {
          mappedData[col.key] = validTrues.includes(lower);
        }
      }

      // Allowed values / Enum check
      if (col.allowedValues && col.allowedValues.length > 0) {
        const matchedAllowed = col.allowedValues.find(
          (av) => av.toLowerCase() === strVal.toLowerCase()
        );
        if (!matchedAllowed) {
          errors.push({
            field: col.key,
            message: `Value "${strVal}" is not permitted for "${col.name}". Allowed values: ${col.allowedValues.join(', ')}.`,
            code: 'INVALID_ENUM_VALUE',
          });
        } else {
          mappedData[col.key] = matchedAllowed;
        }
      }

      // CNIC validation
      if (col.key === 'cnic' && strVal) {
        if (!isValidCNIC(strVal)) {
          warnings.push({
            field: col.key,
            message: `CNIC "${strVal}" does not have 13 digits standard format.`,
          });
        }
      }
    }

    // Reference integrity & Master Data lookups (Resolving either Name or Code)
    if (mappedData.company_code) {
      const c = findCompany(mappedData.company_code);
      if (!c) {
        errors.push({
          field: 'company_code',
          message: `Company "${mappedData.company_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        // Store canonical code and resolved ID
        mappedData.company_code = c.code;
        mappedData.company_id = c.id;
      }
    }

    if (mappedData.location_code) {
      const rawL = String(mappedData.location_code).toUpperCase().trim();
      const l = locationByCode.get(rawL) || locationByName.get(rawL);
      if (!l) {
        errors.push({
          field: 'location_code',
          message: `Location/Branch "${mappedData.location_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.location_code = l.code;
      }
    }

    if (mappedData.department_code && importType !== 'DEPARTMENTS') {
      const rawD = String(mappedData.department_code).toUpperCase().trim();
      const d = departmentByCode.get(rawD) || departmentByName.get(rawD);
      if (!d) {
        errors.push({
          field: 'department_code',
          message: `Department "${mappedData.department_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.department_code = d.code;
      }
    }

    if (mappedData.designation_code && importType !== 'DESIGNATIONS') {
      const rawDes = String(mappedData.designation_code).toUpperCase().trim();
      const des = designationByCode.get(rawDes) || designationByName.get(rawDes);
      if (!des) {
        errors.push({
          field: 'designation_code',
          message: `Designation "${mappedData.designation_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.designation_code = des.code;
      }
    }

    if (mappedData.grade_code && importType !== 'GRADES') {
      const rawG = String(mappedData.grade_code).toUpperCase().trim();
      const g = gradeByCode.get(rawG) || gradeByName.get(rawG);
      if (!g) {
        errors.push({
          field: 'grade_code',
          message: `Grade "${mappedData.grade_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.grade_code = g.code;
      }
    }

    const rawShiftField = mappedData.shift || mappedData.shift_code;
    if (rawShiftField && importType !== 'SHIFTS') {
      const rawS = String(rawShiftField).toUpperCase().trim();
      const s = shiftByCode.get(rawS) || shiftByName.get(rawS);
      if (!s) {
        errors.push({
          field: mappedData.shift ? 'shift' : 'shift_code',
          message: `Shift "${rawShiftField}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.shift = s.name;
        mappedData.shift_code = s.code;
        mappedData.shift_id = s.id;
      }
    }

    if (mappedData.leave_type_code && importType !== 'LEAVE_TYPES' && importType !== 'LEAVE_APPLICATIONS') {
      const rawLt = String(mappedData.leave_type_code).toUpperCase().trim();
      const lt = leaveTypeByCode.get(rawLt) || leaveTypeByName.get(rawLt);
      if (!lt) {
        errors.push({
          field: 'leave_type_code',
          message: `Leave type "${mappedData.leave_type_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.leave_type_code = lt.code;
      }
    }

    if (mappedData.cost_centre_code && importType !== 'COST_CENTRES') {
      const rawCc = String(mappedData.cost_centre_code).toUpperCase().trim();
      const cc = costCentreByCode.get(rawCc) || costCentreByName.get(rawCc);
      if (!cc) {
        errors.push({
          field: 'cost_centre_code',
          message: `Cost centre "${mappedData.cost_centre_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else {
        mappedData.cost_centre_code = cc.code;
      }
    }

    // ----------------------------------------------------
    // SPECIAL MODULE VALIDATIONS: EMPLOYEE MASTER
    // ----------------------------------------------------
    if (importType === 'EMPLOYEE_MASTER') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();

      // 1. Reporting Manager Validation (checks existing DB + employees created/updated in this same batch)
      const rawMgrInput = mappedData.reporting_manager_emp_id || mappedData.reporting_to_employee_id;
      if (rawMgrInput) {
        const mgrRaw = String(rawMgrInput).trim();
        let mgrCode = mgrRaw.toUpperCase();

        // Support formats like "Ahmed Khan (EMP-0001)" or "EMP-0001 - Ahmed Khan"
        const parenMatch = mgrRaw.match(/\(([A-Za-z]{1,6}-?\d+[A-Za-z0-9-]*)\)/);
        const prefixMatch = mgrRaw.match(/^([A-Za-z]{1,6}-\d+[A-Za-z0-9-]*)\s*[-–—|]/);
        if (parenMatch) mgrCode = parenMatch[1].toUpperCase().trim();
        else if (prefixMatch) mgrCode = prefixMatch[1].toUpperCase().trim();

        const combinedByCode = new Map<string, { employeeId: string; fullName: string }>();
        allEmployees.forEach((e: any) => {
          const code = String(e.employeeId || '').toUpperCase().trim();
          if (code) combinedByCode.set(code, { employeeId: code, fullName: e.fullName || '' });
        });
        batchEmployeesList.forEach((b) => {
          combinedByCode.set(b.employeeId, b);
        });
        const combinedList = Array.from(combinedByCode.values());

        if (mgrCode === empCode) {
          errors.push({
            field: 'reporting_manager_emp_id',
            message: `Employee "${empCode}" cannot be their own reporting manager.`,
            code: 'SELF_REPORTING_NOT_ALLOWED',
          });
        } else if (combinedByCode.has(mgrCode)) {
          mappedData.reporting_manager_emp_id = mgrCode;
        } else {
          // Try flexible unprefixed / numeric match (e.g. "10098" -> "C-10098") if unique
          const mgrStripped = mgrCode.replace(/^[A-Z]+-?/i, '');
          const flexMatches = mgrStripped
            ? combinedList.filter((e) => e.employeeId.replace(/^[A-Z]+-?/i, '') === mgrStripped)
            : [];

          if (flexMatches.length === 1) {
            if (flexMatches[0].employeeId === empCode) {
              errors.push({
                field: 'reporting_manager_emp_id',
                message: `Employee "${empCode}" cannot be their own reporting manager.`,
                code: 'SELF_REPORTING_NOT_ALLOWED',
              });
            } else {
              mappedData.reporting_manager_emp_id = flexMatches[0].employeeId;
            }
          } else {
            // Check if user provided manager's full name instead of ID
            const nameMatches = combinedList.filter(
              (e) => e.fullName && e.fullName.trim().toLowerCase() === mgrRaw.toLowerCase()
            );

            if (nameMatches.length === 1) {
              if (nameMatches[0].employeeId === empCode) {
                errors.push({
                  field: 'reporting_manager_emp_id',
                  message: `Employee "${empCode}" cannot be their own reporting manager.`,
                  code: 'SELF_REPORTING_NOT_ALLOWED',
                });
              } else {
                mappedData.reporting_manager_emp_id = nameMatches[0].employeeId;
              }
            } else if (nameMatches.length > 1) {
              errors.push({
                field: 'reporting_manager_emp_id',
                message: `Ambiguous manager name "${mgrRaw}". Multiple employees match this name (${nameMatches.map((m) => m.employeeId).join(', ')}). Please provide unique Employee ID.`,
                code: 'AMBIGUOUS_MANAGER_NAME',
              });
            } else {
              errors.push({
                field: 'reporting_manager_emp_id',
                message: `Reporting manager "${mgrRaw}" not found in Employee Master or this upload batch. Please provide a valid Employee ID or Full Name.`,
                code: 'MANAGER_NOT_FOUND',
              });
            }
          }
        }
      }

      // 2. Salary Payment Method & Banking Validation
      const rawPayMethod = String(mappedData.salary_payment_method || '').trim();
      let canonicalPayMethod = 'ONLINE_TRANSFER';

      if (/cash/i.test(rawPayMethod)) {
        canonicalPayMethod = 'CASH';
      } else if (/cheque|check/i.test(rawPayMethod)) {
        canonicalPayMethod = 'CROSS_CHEQUE';
      } else if (rawPayMethod) {
        canonicalPayMethod = 'ONLINE_TRANSFER';
      } else if (!mappedData.bank_name && !mappedData.iban && !mappedData.account_number) {
        // Default to CASH if no banking details provided, otherwise ONLINE_TRANSFER
        canonicalPayMethod = 'CASH';
      }
      mappedData.salary_payment_method = canonicalPayMethod;

      // Conditional banking validations (non-blocking warnings so account_number-only or pending bank rows still import cleanly)
      if (canonicalPayMethod === 'ONLINE_TRANSFER') {
        const hasBankName = Boolean(String(mappedData.bank_name || '').trim());
        const hasAccNum = Boolean(String(mappedData.account_number || '').trim());
        const hasIban = Boolean(String(mappedData.iban || '').trim());

        if (!hasBankName && !hasAccNum && !hasIban) {
          warnings.push({
            field: 'bank_name',
            message: 'Online Transfer is selected without bank details. Add Bank Name / Account Number or IBAN before running payroll.',
          });
        } else {
          if (!hasBankName) {
            warnings.push({
              field: 'bank_name',
              message: 'Bank Name was blank; account will be recorded with Commercial Bank fallback.',
            });
          }
          if (!hasIban) {
            warnings.push({
              field: 'iban',
              message: 'IBAN is missing; bank record will be saved using Account Number.',
            });
          } else {
            const cleanIban = String(mappedData.iban).replace(/[\s-]/g, '').toUpperCase();
            if (!isValidPakistaniIBAN(cleanIban)) {
              warnings.push({
                field: 'iban',
                message: `IBAN "${mappedData.iban}" does not match standard 24-character Pakistani IBAN format (e.g. PK36HABB0000001234567890).`,
              });
            }
            mappedData.iban = cleanIban;
          }
        }
      }

      // 3. CNIC Expiry Date Validation
      if (mappedData.cnic_expiry) {
        const expiryDate = new Date(mappedData.cnic_expiry);
        if (!isNaN(expiryDate.getTime())) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          if (expiryDate < today) {
            warnings.push({
              field: 'cnic_expiry',
              message: `CNIC Expiry Date "${mappedData.cnic_expiry}" has already passed.`,
            });
          }
        }
      }

      // 4. Confirmation Status & Date alignment
      if (mappedData.confirmation_status === 'CONFIRMED' && !mappedData.confirmation_date) {
        warnings.push({
          field: 'confirmation_date',
          message: 'Confirmation Date is recommended when Confirmation Status is CONFIRMED.',
        });
      }
    }

    // ----------------------------------------------------
    // SPECIAL MODULE VALIDATIONS: EMPLOYEE SALARIES
    // ----------------------------------------------------
    if (importType === 'EMPLOYEE_SALARIES') {
      if (!mappedData.effective_from) {
        mappedData.effective_from = '2026-07-01';
      }
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      if (empCode && !employeeByCode.has(empCode)) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in Employee Master.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      }

      const gross = Number(mappedData.gross_salary || 0);
      if (!mappedData.gross_salary || isNaN(gross) || gross <= 0) {
        errors.push({
          field: 'gross_salary',
          message: 'Gross Salary (Monthly) is mandatory and must be greater than zero.',
          code: 'INVALID_GROSS_SALARY',
        });
      }

      const basic = Number(mappedData.basic_salary || 0);
      if (basic > 0 && gross > 0 && basic > gross) {
        errors.push({
          field: 'basic_salary',
          message: `Basic salary (Rs. ${basic.toLocaleString()}) cannot exceed Gross salary (Rs. ${gross.toLocaleString()}).`,
          code: 'BASIC_EXCEEDS_GROSS',
        });
      }

      if (mappedData.cash_salary_allocation !== undefined && mappedData.cash_salary_allocation !== null && mappedData.cash_salary_allocation !== '') {
        const cashAlloc = Number(mappedData.cash_salary_allocation);
        if (isNaN(cashAlloc) || cashAlloc < 0) {
          errors.push({
            field: 'cash_salary_allocation',
            message: 'Cash Salary Allocation must be a valid non-negative number.',
            code: 'INVALID_CASH_ALLOCATION',
          });
        } else if (cashAlloc > gross) {
          errors.push({
            field: 'cash_salary_allocation',
            message: `Cash Salary Allocation (Rs. ${cashAlloc.toLocaleString()}) cannot exceed Gross Salary (Rs. ${gross.toLocaleString()}).`,
            code: 'CASH_ALLOCATION_EXCEEDS_GROSS',
          });
        }
      }

      if (mappedData.tax_exempt_cash_allocation !== undefined && mappedData.tax_exempt_cash_allocation !== null && mappedData.tax_exempt_cash_allocation !== '') {
        const taxExempt = Number(mappedData.tax_exempt_cash_allocation);
        if (isNaN(taxExempt) || taxExempt < 0) {
          errors.push({
            field: 'tax_exempt_cash_allocation',
            message: 'Tax-Exempt Cash Amount must be a valid non-negative number.',
            code: 'INVALID_TAX_EXEMPT_CASH',
          });
        } else if (taxExempt > 0 && !mappedData.approval_reference) {
          warnings.push({
            field: 'tax_exempt_cash_allocation',
            message: 'Tax-Exempt Cash Amount specified without formal Approval Reference. Exemption will NOT be automatically approved upon import and will require separate authorized sign-off.',
          });
        }
      }

      const rawStructCode = String(mappedData.structure_code || '').trim();
      if (rawStructCode) {
        const empRecord = empCode ? employeeByCode.get(empCode) : null;
        const targetCompId = empRecord?.companyId || mappedData.company_id || (companyId ? sanitizeUuid(companyId) : null);
        const { match, crossCompanyMatch } = findStructureForCompany(rawStructCode, targetCompId);
        if (!match) {
          if (crossCompanyMatch) {
            errors.push({
              field: 'structure_code',
              message: `Salary Structure "${rawStructCode}" belongs to a different company and is not shared with this employee's company.`,
              code: 'STRUCTURE_COMPANY_MISMATCH',
            });
          } else {
            errors.push({
              field: 'structure_code',
              message: `Salary Structure "${rawStructCode}" not found in Salary Structures master.`,
              code: 'STRUCTURE_NOT_FOUND',
            });
          }
        }
      }
    }

    // Determine uniqueness key for in-file duplicate detection & existing DB record check
    let uniqueKey = '';
    let isExistingRecord = false;
    let existingRecordId = '';

    if (importType === 'EMPLOYEE_MASTER' || importType === 'EMPLOYEE_ASSIGNMENTS' || importType === 'EMPLOYEE_SALARIES') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      uniqueKey = `EMP_${empCode}`;
      if (empCode && employeeByCode.has(empCode)) {
        isExistingRecord = true;
        existingRecordId = employeeByCode.get(empCode)!.id;
      }
    } else if (importType === 'ATTENDANCE_PUNCHES') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const pDate = String(mappedData.punch_date || '').trim();
      const pTime = String(mappedData.punch_time || '').trim();
      const pType = String(mappedData.punch_type || '').toUpperCase().trim();
      uniqueKey = `PUNCH_${empCode}_${pDate}_${pTime}_${pType}`;
      if (empCode && !employeeByCode.has(empCode)) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in Employee Master.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      }
    } else if (importType === 'SHIFTS') {
      const sCode = String(mappedData.shift_code || '').toUpperCase().trim();
      uniqueKey = `SHIFT_${sCode}`;
      if (sCode && shiftByCode.has(sCode)) {
        isExistingRecord = true;
        existingRecordId = shiftByCode.get(sCode)!.id;
      }
    } else if (importType === 'SHIFT_ROSTERS') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const rawShift = String(mappedData.shift || mappedData.shift_code || '').trim();
      const rawStart = String(mappedData.start_date || mappedData.roster_date || '').trim();
      const rawEnd = String(mappedData.end_date || mappedData.start_date || mappedData.roster_date || '').trim();

      const startDate = normalizeDateStr(rawStart);
      const endDate = normalizeDateStr(rawEnd);

      // Validate Employee
      const emp = employeeByCode.get(empCode);
      if (!empCode) {
        errors.push({
          field: 'employee_id',
          message: 'Employee ID is required.',
          code: 'REQUIRED_FIELD_MISSING',
        });
      } else if (!emp) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in Employee Master.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      } else if (emp.status && emp.status !== 'ACTIVE') {
        warnings.push({
          field: 'employee_id',
          message: `Employee "${empCode}" (${emp.fullName}) status is "${emp.status}". Inactive employees cannot receive active shift assignments.`,
          code: 'INELIGIBLE_EMPLOYEE',
        });
      }

      // Validate Shift
      let matchedShift: any = null;
      if (!rawShift) {
        errors.push({
          field: 'shift',
          message: 'Shift is required (Shift Name or Code from Shift Master).',
          code: 'REQUIRED_FIELD_MISSING',
        });
      } else {
        const cleanRaw = rawShift.toUpperCase().replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
        matchedShift = shiftByName.get(rawShift.toUpperCase()) || shiftByCode.get(rawShift.toUpperCase());

        if (!matchedShift) {
          // Flexible / partial match
          for (const [name, s] of shiftByName.entries()) {
            const cleanName = name.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
            if (cleanName === cleanRaw || name.includes(rawShift.toUpperCase()) || rawShift.toUpperCase().includes(cleanName)) {
              matchedShift = s;
              break;
            }
          }
        }

        if (!matchedShift) {
          errors.push({
            field: 'shift',
            message: `Shift "${rawShift}" does not exist in Shift Master.`,
            code: 'REFERENCE_NOT_FOUND',
          });
        } else {
          mappedData.shift = matchedShift.name || matchedShift.shiftName;
          mappedData.shift_code = matchedShift.code || matchedShift.shiftCode;
          mappedData.shift_id = matchedShift.id;
        }
      }

      // Validate Weekly Off column if provided
      if (mappedData.weekly_off) {
        const rawWOff = String(mappedData.weekly_off).trim();
        if (rawWOff.toLowerCase() !== 'true' && rawWOff.toLowerCase() !== 'false' && rawWOff.toLowerCase() !== 'yes' && rawWOff.toLowerCase() !== 'no') {
          const days = rawWOff.split(',').map((x) => {
            const s = x.trim().toLowerCase();
            if (s.startsWith('sun') || s === '0') return 'Sunday';
            if (s.startsWith('mon') || s === '1') return 'Monday';
            if (s.startsWith('tue') || s === '2') return 'Tuesday';
            if (s.startsWith('wed') || s === '3') return 'Wednesday';
            if (s.startsWith('thu') || s === '4') return 'Thursday';
            if (s.startsWith('fri') || s === '5') return 'Friday';
            if (s.startsWith('sat') || s === '6') return 'Saturday';
            return x.trim();
          }).filter(Boolean);
          mappedData.weekly_off = days.join(', ');
        }
      }

      // Validate Start Date
      if (!rawStart) {
        errors.push({
          field: 'start_date',
          message: 'Start Date is required.',
          code: 'REQUIRED_FIELD_MISSING',
        });
      } else if (!startDate || isNaN(new Date(startDate).getTime())) {
        errors.push({
          field: 'start_date',
          message: `Start Date "${rawStart}" is not a valid date. Expected format: YYYY-MM-DD or DD-Mon-YYYY (e.g. 01-Jul-2026).`,
          code: 'INVALID_DATE',
        });
      } else {
        mappedData.start_date = startDate;
      }

      // Validate End Date (fallback to start_date if daily/single-date roster is uploaded)
      const effectiveRawEnd = rawEnd || rawStart;
      const effectiveEndDate = endDate || startDate;

      if (!effectiveRawEnd) {
        errors.push({
          field: 'end_date',
          message: 'End Date is required.',
          code: 'REQUIRED_FIELD_MISSING',
        });
      } else if (!effectiveEndDate || isNaN(new Date(effectiveEndDate).getTime())) {
        errors.push({
          field: 'end_date',
          message: `End Date "${effectiveRawEnd}" is not a valid date. Expected format: YYYY-MM-DD or DD-Mon-YYYY (e.g. 31-Dec-2026).`,
          code: 'INVALID_DATE',
        });
      } else {
        mappedData.end_date = effectiveEndDate;
      }

      // Sequence check: End Date cannot precede Start Date
      if (startDate && endDate && startDate > endDate) {
        errors.push({
          field: 'end_date',
          message: `End Date (${endDate}) cannot precede Start Date (${startDate}).`,
          code: 'DATE_RANGE_INVALID',
        });
      }

      // Overlap Detection & Upsert Recognition
      if (startDate && endDate && startDate <= endDate && emp) {
        // 1. Intra-batch check (overlapping rows in the same upload file for the same employee)
        const previousRanges = batchRosterRangesByEmp.get(empCode) || [];
        for (const prev of previousRanges) {
          if (prev.startDate <= endDate && prev.endDate >= startDate) {
            errors.push({
              field: 'start_date',
              message: `Overlapping shift assignment in file: Conflicts with Row ${prev.rowNumber} (${prev.startDate} to ${prev.endDate}, Shift: "${prev.shift}").`,
              code: 'OVERLAPPING_SHIFT_ASSIGNMENT',
            });
            break;
          }
        }

        // 2. Database check (overlapping active assignments in shift_rosters)
        const empExisting = existingRostersList.filter((r) => r.employeeId === emp.id);
        for (const ex of empExisting) {
          const exStart = ex.startDate || ex.rosterDate;
          const exEnd = ex.endDate || ex.rosterDate;
          if (exStart && (exEnd ? (exStart <= endDate && exEnd >= startDate) : (exStart <= endDate))) {
            const shiftTitle = ex.shiftName || ex.shiftCode || 'Assigned Shift';
            isExistingRecord = true;
            existingRecordId = ex.id;
            warnings.push({
              field: 'shift',
              message: `Updating existing assignment: Employee ${empCode} was assigned to "${shiftTitle}" (${exStart} to ${exEnd}). Roster will be updated to "${matchedShift?.name || rawShift}" for ${startDate} to ${endDate}.`,
              code: 'OVERLAPPING_SHIFT_UPDATE',
            });
            break;
          }
        }

        // Record range for intra-batch detection
        previousRanges.push({
          rowNumber,
          startDate,
          endDate,
          shift: matchedShift?.name || rawShift,
        });
        batchRosterRangesByEmp.set(empCode, previousRanges);
      }

      uniqueKey = `ROSTER_${empCode}_${startDate}_${endDate}`;
    } else if (importType === 'LEAVE_OPENING_BALANCES' || importType === 'LEAVE_TRANSACTIONS') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const ltCode = String(mappedData.leave_type_code || '').toUpperCase().trim();
      const year = String(mappedData.leave_year || '').trim();
      uniqueKey = `LEAVE_${empCode}_${ltCode}_${year}`;
      if (empCode && !employeeByCode.has(empCode)) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in Employee Master.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      }
    } else if (importType === 'LEAVE_APPLICATIONS') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const ltCode = String(mappedData.leave_type_code || '').toUpperCase().trim();
      const empRec = empCode ? employeeByCode.get(empCode) : undefined;
      const empCompId = empRec?.companyId || (companyId ? sanitizeUuid(companyId) : null);

      if (empCode && !empRec) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in Employee Master.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      }

      const normFrom = normalizeDateStr(mappedData.from_date);
      const normTo = mappedData.to_date ? normalizeDateStr(mappedData.to_date) : normFrom;
      const rowCheck = validateLeaveApplicationRow({
        employeeCode: empCode,
        leaveTypeCode: ltCode,
        fromDate: normFrom,
        toDate: normTo,
        rawIsHalfDay: mappedData.is_half_day,
        rawHalfDayType: mappedData.half_day_type,
        rawStatus: mappedData.status,
      });

      for (const issue of rowCheck.errors) {
        errors.push({
          field: issue.field,
          message: issue.message,
          code: issue.code,
        });
      }

      mappedData.from_date = rowCheck.fromDate;
      mappedData.to_date = rowCheck.toDate;
      mappedData.is_half_day = rowCheck.isHalfDay ? 'YES' : 'NO';
      mappedData.half_day_type = rowCheck.halfDayType;
      mappedData.status = rowCheck.status;
      uniqueKey = buildLeaveBatchUniqueKey({
        employeeCode: empCode,
        fromDate: rowCheck.fromDate,
        toDate: rowCheck.toDate,
        isHalfDay: rowCheck.isHalfDay,
        halfDayType: rowCheck.halfDayType,
      });

      // Company-scoped & entitlement-aware Leave Year resolution (matches Employee Leave Balances Matrix)
      const empEntitledYearIds = empRec ? entitledYearIdsByEmp.get(empRec.id) : null;
      const resolvedYear = resolveLeaveYearForDate(
        allLeaveYears,
        rowCheck.fromDate,
        mappedData.leave_year,
        empCompId,
        empEntitledYearIds
      );
      if (rowCheck.valid && !resolvedYear) {
        errors.push({
          field: 'leave_year',
          message: `No active Leave Year found covering "${rowCheck.fromDate}". Configure Leave Years before uploading.`,
          code: 'LEAVE_YEAR_NOT_FOUND',
        });
      } else if (resolvedYear) {
        mappedData.leave_year = resolvedYear.yearCode || resolvedYear.name;
      }

      // Company-scoped & entitlement-aware Leave Type resolution (prevents cross-company CL/AL/SL collision)
      const empEntitledLtIds =
        empRec && resolvedYear
          ? entitledLeaveTypeIdsByEmpYear.get(`${empRec.id}_${resolvedYear.id}`)
          : null;
      const ltRec = ltCode
        ? resolveLeaveTypeForCompany(allLeaveTypes, ltCode, empCompId, empEntitledLtIds)
        : null;
      if (ltCode && !ltRec) {
        errors.push({
          field: 'leave_type_code',
          message: `Leave type "${mappedData.leave_type_code}" does not exist in master records.`,
          code: 'REFERENCE_NOT_FOUND',
        });
      } else if (ltRec) {
        mappedData.leave_type_code = ltRec.code;
      }

      // Intra-batch overlap detection
      if (empCode && rowCheck.valid) {
        const currentEntry: LeaveRangeEntry = {
          rowNumber,
          employeeCode: empCode,
          leaveTypeCode: ltRec?.code || ltCode,
          fromDate: rowCheck.fromDate,
          toDate: rowCheck.toDate,
          isHalfDay: rowCheck.isHalfDay,
          halfDayType: rowCheck.halfDayType,
        };
        const prevEntries = batchLeaveRangesByEmp.get(empCode) || [];
        const batchConflict = prevEntries.find((prev) => checkDateRangeOverlap(prev, currentEntry));
        if (batchConflict) {
          errors.push({
            field: 'from_date',
            message: `Overlaps with Row #${batchConflict.rowNumber} in this file (${batchConflict.leaveTypeCode}: ${batchConflict.fromDate} to ${batchConflict.toDate}).`,
            code: 'INTRA_BATCH_LEAVE_OVERLAP',
          });
        } else {
          prevEntries.push(currentEntry);
          batchLeaveRangesByEmp.set(empCode, prevEntries);
        }
      }

      // Database overlap detection (against active leave_applications)
      if (empRec && rowCheck.valid) {
        try {
          const overlapResult = await validateLeaveOverlap({
            employeeId: empRec.id,
            fromDate: rowCheck.fromDate,
            toDate: rowCheck.toDate,
            isHalfDay: rowCheck.isHalfDay,
            halfDayType: rowCheck.halfDayType,
          });
          if (overlapResult.hasOverlap) {
            isExistingRecord = true;
            const firstConflict = overlapResult.overlapDetails[0];
            existingRecordId = firstConflict?.applicationId || null;
            errors.push({
              field: 'from_date',
              message:
                overlapResult.errorMessage ||
                `Overlaps with existing leave application ${firstConflict?.applicationNumber || ''} (${firstConflict?.date || ''}).`,
              code: 'LEAVE_OVERLAP_CONFLICT',
            });
          }
        } catch {
          // Graceful fallback if DB overlap check cannot run
        }
      }

      // Balance & locked attendance warnings (do not block unpaid/LWP or HR overrides)
      if (empRec && ltRec && resolvedYear && rowCheck.valid) {
        const estDays = rowCheck.isHalfDay ? 0.5 : rowCheck.calendarDays;
        const balKey = `${empRec.id}_${ltRec.id}_${resolvedYear.id}`;
        if (!entitlementByEmpLtYear.has(balKey)) {
          const yearLabel = resolvedYear.yearCode
            ? `${resolvedYear.name} [${resolvedYear.yearCode}]`
            : resolvedYear.name;
          warnings.push({
            field: 'leave_type_code',
            message: `No leave entitlement found for ${empCode} / ${ltRec.code} (${yearLabel}). Leave will still be recorded; balance deduction will apply once entitled.`,
          });
        } else {
          const available = entitlementByEmpLtYear.get(balKey)! - (batchPendingBalanceUsed.get(balKey) || 0);
          if (estDays > available) {
            warnings.push({
              field: 'from_date',
              message: `Available balance is ${available.toFixed(2)} day(s), less than requested span (${estDays.toFixed(2)} calendar day(s)). Final working days exclude holidays/weekly offs.`,
            });
          }
          batchPendingBalanceUsed.set(balKey, (batchPendingBalanceUsed.get(balKey) || 0) + estDays);
        }

        const lockedDates = lockedAttendanceDatesByEmp.get(empRec.id);
        if (lockedDates && lockedDates.size > 0) {
          let hasLockedOverlap = false;
          for (const ld of lockedDates) {
            if (ld >= rowCheck.fromDate && ld <= rowCheck.toDate) {
              hasLockedOverlap = true;
              break;
            }
          }
          if (hasLockedOverlap) {
            warnings.push({
              field: 'from_date',
              message: `Date range overlaps locked/finalized attendance dates. Attendance will not overwrite locked days automatically.`,
            });
          }
        }
      }
    } else if (importType === 'DEPARTMENTS') {
      const comp = String(mappedData.company_code || '').toUpperCase().trim();
      const dCode = String(mappedData.department_code || '').toUpperCase().trim();
      uniqueKey = `DEPT_${comp}_${dCode}`;
      const matchedComp = findCompany(comp);
      const targetCompId = matchedComp?.id || (companyId ? sanitizeUuid(companyId) : null);
      const deptMatch = allDepartments.find((d: any) =>
        String(d.code).toUpperCase().trim() === dCode &&
        (targetCompId ? (d.companyId === targetCompId || !d.companyId) : true)
      );
      if (dCode && deptMatch) {
        isExistingRecord = true;
        existingRecordId = deptMatch.id;
      }
    } else if (importType === 'DESIGNATIONS') {
      const comp = String(mappedData.company_code || '').toUpperCase().trim();
      const dCode = String(mappedData.designation_code || '').toUpperCase().trim();
      uniqueKey = `DES_${comp}_${dCode}`;
      const matchedComp = findCompany(comp);
      const targetCompId = matchedComp?.id || (companyId ? sanitizeUuid(companyId) : null);
      const desMatch = allDesignations.find((d: any) =>
        String(d.code).toUpperCase().trim() === dCode &&
        (targetCompId ? (d.companyId === targetCompId || !d.companyId) : true)
      );
      if (dCode && desMatch) {
        isExistingRecord = true;
        existingRecordId = desMatch.id;
      }
    } else if (importType === 'GRADES') {
      const gCode = String(mappedData.grade_code || '').toUpperCase().trim();
      uniqueKey = `GRADE_${gCode}`;
      if (gCode && gradeByCode.has(gCode)) {
        isExistingRecord = true;
        existingRecordId = gradeByCode.get(gCode)!.id;
      }
    } else if (importType === 'ATTENDANCE_TRANSACTIONS' || importType === 'HISTORICAL_ATTENDANCE') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const aDate = String(mappedData.attendance_date || '').trim();
      uniqueKey = `ATT_${empCode}_${aDate}`;
      if (empCode && !employeeByCode.has(empCode)) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in Employee Master.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      }

      if (importType === 'ATTENDANCE_TRANSACTIONS' && mappedData.out_date && aDate) {
        const outDate = String(mappedData.out_date).trim();
        if (outDate < aDate) {
          errors.push({
            field: 'out_date',
            message: `Check-Out Date (${outDate}) cannot be earlier than Check-In Date (${aDate}).`,
            code: 'INVALID_DATE_RANGE',
          });
        }
      }
    } else if (importType === 'SECTIONS') {
      const dCode = String(mappedData.department_code || '').toUpperCase().trim();
      const sCode = String(mappedData.section_code || '').toUpperCase().trim();
      uniqueKey = `SEC_${dCode}_${sCode}`;
      if (dCode && !departmentByCode.has(dCode)) {
        errors.push({
          field: 'department_code',
          message: `Parent Department "${dCode}" does not exist in master records.`,
          code: 'DEPARTMENT_NOT_FOUND',
        });
      }
    } else if (importType === 'POSITIONS') {
      const comp = String(mappedData.company_code || '').toUpperCase().trim();
      const pCode = String(mappedData.position_code || '').toUpperCase().trim();
      uniqueKey = `POS_${comp}_${pCode}`;
      const dCode = String(mappedData.department_code || '').toUpperCase().trim();
      const desCode = String(mappedData.designation_code || '').toUpperCase().trim();
      if (dCode && !departmentByCode.has(dCode)) {
        errors.push({
          field: 'department_code',
          message: `Department "${dCode}" does not exist in master records.`,
          code: 'DEPARTMENT_NOT_FOUND',
        });
      }
      if (desCode && !designationByCode.has(desCode)) {
        errors.push({
          field: 'designation_code',
          message: `Designation "${desCode}" does not exist in master records.`,
          code: 'DESIGNATION_NOT_FOUND',
        });
      }
    } else if (importType === 'LEAVE_TYPES') {
      const ltCode = String(mappedData.type_code || mappedData.leave_type_code || '').toUpperCase().trim();
      uniqueKey = `LT_${ltCode}`;
    } else if (importType === 'COST_CENTRES') {
      const comp = String(mappedData.company_code || '').toUpperCase().trim();
      const ccCode = String(mappedData.cost_centre_code || '').toUpperCase().trim();
      uniqueKey = `CC_${comp}_${ccCode}`;
    } else if (importType === 'EMPLOYEE_CATEGORIES') {
      const comp = String(mappedData.company_code || '').toUpperCase().trim();
      const cCode = String(mappedData.category_code || '').toUpperCase().trim();
      uniqueKey = `CAT_${comp}_${cCode}`;
    } else if (importType === 'SALARY_STRUCTURES') {
      const comp = String(mappedData.company_code || '').toUpperCase().trim();
      const sCode = String(mappedData.structure_code || '').toUpperCase().trim();
      uniqueKey = `SAL_STR_${comp}_${sCode}`;
    } else if (importType === 'LOAN_OPENING_BALANCES') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const targetFy = String(mappedData.new_fiscal_year || '').toUpperCase().trim();
      const existingLoanRef = String(mappedData.existing_loan_id || '').toUpperCase().trim();
      uniqueKey = `LOB_${empCode}_${existingLoanRef || 'HIST'}_${targetFy}`;

      if (empCode && !employeeByCode.has(empCode)) {
        errors.push({
          field: 'employee_id',
          message: `Employee "${empCode}" does not exist in master records.`,
          code: 'EMPLOYEE_NOT_FOUND',
        });
      }

      const origAmt = parseFloat(String(mappedData.original_loan_amount || '0'));
      const prevRec = parseFloat(String(mappedData.previous_recovery_amount || '0'));
      const openBal = parseFloat(String(mappedData.opening_outstanding_balance || '0'));

      if (origAmt <= 0) {
        errors.push({
          field: 'original_loan_amount',
          message: 'Original Loan Amount must be greater than zero.',
          code: 'INVALID_AMOUNT',
        });
      }

      if (prevRec < 0) {
        errors.push({
          field: 'previous_recovery_amount',
          message: 'Previous Recovery Amount cannot be negative.',
          code: 'INVALID_AMOUNT',
        });
      }

      if (openBal < 0) {
        errors.push({
          field: 'opening_outstanding_balance',
          message: 'Opening Outstanding Balance cannot be negative.',
          code: 'INVALID_AMOUNT',
        });
      }

      // Requirement 4 & 11: Validate Opening Outstanding Balance = Original Loan Amount - Total Recoveries Before Opening
      const expectedBalance = Math.round((origAmt - prevRec) * 100) / 100;
      const actualBalance = Math.round(openBal * 100) / 100;
      if (Math.abs(expectedBalance - actualBalance) > 0.01) {
        errors.push({
          field: 'opening_outstanding_balance',
          message: `Mathematical inconsistency: Original Loan Amount (${origAmt.toLocaleString()}) minus Previous Recoveries (${prevRec.toLocaleString()}) equals ${expectedBalance.toLocaleString()}, but entered Opening Outstanding Balance is ${actualBalance.toLocaleString()}.`,
          code: 'CALCULATION_MISMATCH',
        });
      }

      if (openBal > origAmt) {
        errors.push({
          field: 'opening_outstanding_balance',
          message: `Opening Outstanding Balance (${openBal}) cannot exceed the Original Loan Amount (${origAmt}).`,
          code: 'EXCEEDS_ORIGINAL_AMOUNT',
        });
      }
    } else if (importType === 'FUEL_ALLOCATIONS') {
      const empCode = String(mappedData.employee_id || '').toUpperCase().trim();
      const effFrom = String(mappedData.effective_from || '').trim();
      uniqueKey = `FUEL_${empCode}_${effFrom}`;

      let resolvedEmp = employeeByCode.get(empCode);
      if (!resolvedEmp && empCode) {
        const clean = empCode.toUpperCase().trim();
        const digits = (clean.match(/\d+/) || [''])[0];
        const digitsNoZero = digits.replace(/^0+/, '');
        for (const [code, emp] of employeeByCode.entries()) {
          const strippedCode = code.replace(/^[A-Z]+-?/i, '');
          const cleanStripped = clean.replace(/^[A-Z]+-?/i, '');
          if (cleanStripped && cleanStripped === strippedCode) {
            resolvedEmp = emp;
            break;
          }
          if (digits && code.includes(digits)) {
            const codeDigits = (code.match(/\d+/) || [''])[0];
            if (codeDigits === digits || (digitsNoZero && codeDigits.replace(/^0+/, '') === digitsNoZero)) {
              resolvedEmp = emp;
              break;
            }
          }
        }
      }

      if (resolvedEmp) {
        mappedData.employee_id = resolvedEmp.employeeId;
      } else if (empCode) {
        // Non-blocking notice: employee will be auto-provisioned to Employee Master upon execution
        warnings.push({
          field: 'employee_id',
          message: `Employee "${empCode}" is not yet registered in Employee Master. A new active employee profile will be auto-provisioned for the selected company upon import.`,
          code: 'EMPLOYEE_AUTO_PROVISION',
        });
      }

      const litres = parseFloat(String(mappedData.allocated_litres || '0'));
      if (isNaN(litres) || litres <= 0) {
        errors.push({
          field: 'allocated_litres',
          message: 'Allocated litres must be greater than zero.',
          code: 'INVALID_AMOUNT',
        });
      }

      if (effFrom && !isValidDate(effFrom)) {
        errors.push({
          field: 'effective_from',
          message: 'A valid effective from date (YYYY-MM-DD) is required.',
          code: 'INVALID_DATE',
        });
      }
    }

    // In-file duplicate check
    let isFileDuplicate = false;
    if (uniqueKey) {
      if (inMemorySeenKeys.has(uniqueKey)) {
        isFileDuplicate = true;
        duplicateCount++;
        errors.push({
          field: 'key',
          message: `Duplicate row detected inside the upload file for key "${uniqueKey}".`,
          code: 'DUPLICATE_IN_FILE',
        });
      } else {
        inMemorySeenKeys.add(uniqueKey);
      }
    }

    // Mode-specific handling
    let rowStatus: 'NEW' | 'EXISTING' | 'DUPLICATE' | 'INVALID' = 'NEW';

    if (errors.length > 0) {
      rowStatus = 'INVALID';
      errorRowCount++;
    } else if (isFileDuplicate) {
      rowStatus = 'DUPLICATE';
    } else if (isExistingRecord) {
      rowStatus = 'EXISTING';
      existingCount++;

      if (importMode === 'INSERT_ONLY') {
        warnings.push({
          field: 'status',
          message: 'Record exists in database and will be SKIPPED because import mode is "INSERT_ONLY".',
        });
      } else if (importMode === 'UPSERT' || importMode === 'UPDATE_ONLY') {
        differences.push({
          field: 'record',
          oldValue: 'Existing DB Record',
          newValue: 'Will be Updated',
        });
      }
    } else {
      rowStatus = 'NEW';
      newCount++;

      if (importMode === 'UPDATE_ONLY') {
        errors.push({
          field: 'status',
          message: 'Record does not exist in database and import mode is set to "UPDATE_ONLY".',
          code: 'UPDATE_ONLY_VIOLATION',
        });
        rowStatus = 'INVALID';
        errorRowCount++;
      }
    }

    if (warnings.length > 0) {
      warningRowCount++;
    }

    rowResults.push({
      rowNumber,
      data: mappedData,
      status: rowStatus,
      errors,
      warnings,
      differences,
      targetId: existingRecordId || undefined,
    });
  }

  const validRows = rawRows.length - errorRowCount;
  const rejectedRows = errorRowCount;

  const summary: ValidationSummary = {
    totalRows: rawRows.length,
    validRows: Math.max(0, validRows),
    errorRows: errorRowCount,
    warningRows: warningRowCount,
    newRecords: newCount,
    existingRecords: existingCount,
    duplicateRows: duplicateCount,
    rejectedRows,
  };

  const unmappedColumns = Object.keys(rawRows[0] || {}).filter(
    (k) => !mappingDict[k.trim().toLowerCase()]
  );

  return {
    importType,
    templateVersion: template.templateVersion,
    fileName,
    fileSize,
    importMode,
    columnMappings,
    summary,
    rows: rowResults,
    unmappedColumns,
    missingRequiredFields,
    isValid: errorRowCount === 0 && missingRequiredFields.length === 0,
  };
}
