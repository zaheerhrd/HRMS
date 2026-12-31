/**
 * Pure formatting and shaping utilities for the Monthly EOBI Report (HR-EOB-01).
 * Column headings match the official online EOBI portal upload sheet exactly.
 */

export const EOBI_PORTAL_HEADERS = [
  'Sr. No.',
  'Emp. ID',
  'NAME',
  "FATHER'S NAME",
  'EOBI NO.',
  'CNIC',
  'NIC',
  'DATE OF BIRTH',
  'DATE OF JOINING',
  'DOE',
  'NO. OF DAYS WORKED',
  "Employer's Contribution",
  "Employee's Contribution",
  'Total',
] as const;

export interface MonthlyEobiRowInput {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  fatherName: string;
  eobiNumber?: string | null;
  cnic?: string | null;
  oldNic?: string | null;
  dateOfBirth?: string | null;
  dateOfJoining?: string | null;
  dateOfExit?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  daysWorked: number;
  employerContribution: number;
  employeeContribution: number;
  source?: 'FINALIZED' | 'DRAFT';
}

export interface MonthlyEobiReportRow {
  srNo: number;
  employeeDbId: string;
  empId: string;
  name: string;
  fatherName: string;
  eobiNo: string;
  cnic: string;
  nic: string;
  dateOfBirth: string;
  dateOfJoining: string;
  doe: string;
  departmentId: string | null;
  departmentName: string;
  daysWorked: number;
  employerContribution: number;
  employeeContribution: number;
  total: number;
  source: 'FINALIZED' | 'DRAFT';
}

export interface MonthlyEobiTotals {
  employeeCount: number;
  totalEmployerContribution: number;
  totalEmployeeContribution: number;
  grandTotal: number;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Format an ISO/date string (YYYY-MM-DD or timestamp) as DD-MM-YY
 * matching the official EOBI upload template (e.g. "1989-03-02" -> "02-03-89").
 */
export function formatEobiDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1].slice(-2)}`;
    }
    const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{2}|\d{4})$/);
    if (dmyMatch) {
      const yy = dmyMatch[3].length === 4 ? dmyMatch[3].slice(-2) : dmyMatch[3];
      return `${dmyMatch[1]}-${dmyMatch[2]}-${yy}`;
    }
  }
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return '';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yy = String(dt.getFullYear()).slice(-2);
  return `${dd}-${mm}-${yy}`;
}

/**
 * Return calendar days in a YYYY-MM salary month (e.g. "2026-11" -> 30).
 */
export function getDaysInSalaryMonth(salaryMonth: string | null | undefined): number {
  const m = String(salaryMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return 30;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return 30;
  return new Date(year, month, 0).getDate();
}

/**
 * Format sheet title subtitle matching the EOBI return template:
 * e.g. "2026-11" -> "Monthly EOBI Return for the month of November - 2026"
 */
export function formatEobiReturnTitle(salaryMonth: string | null | undefined): string {
  const m = String(salaryMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return 'Monthly EOBI Return';
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const monthLabel = MONTH_NAMES[monthIdx] || m[2];
  return `Monthly EOBI Return for the month of ${monthLabel} - ${year}`;
}

/**
 * Round a numeric contribution value to whole rupees (matching payroll rounding).
 */
function roundContribution(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

/**
 * Record shape loaded from `employee_eobi` for mapping registration numbers to employees.
 */
export interface EobiRegistrationRecord {
  employeeId: string | null | undefined;
  eobiRegistrationNumber: string | null | undefined;
  eobiStatus?: string | null;
  effectiveFrom?: string | Date | null;
  effectiveTo?: string | Date | null;
  registrationDate?: string | Date | null;
  createdAt?: string | Date | null;
}

/**
 * Normalize a UUID or employee identifier for reliable Map lookups across DB/casing differences.
 */
export function normalizeEmployeeLookupKey(value: string | null | undefined): string {
  return String(value || '').trim().toLowerCase();
}

function toIsoDateKey(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function toTimestampMs(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const dt = value instanceof Date ? value : new Date(value);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function eobiStatusRank(status: string | null | undefined): number {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'registered' || s === 'active') return 3;
  if (!s) return 2;
  if (s === 'pending') return 1;
  return 0; // exempt, inactive, etc.
}

/**
 * Build a normalized Map<lowercaseEmployeeUuid, trimmedEobiRegistrationNumber> from `employee_eobi` rows.
 * Skips empty/whitespace numbers so a blank duplicate row can never shadow a valid EOBI registration number.
 * Prefers non-expired active/registered rows, then latest effectiveFrom, registrationDate, and createdAt.
 */
export function buildEobiRegistrationMap(
  records: EobiRegistrationRecord[],
  asOfDateIso?: string
): Map<string, string> {
  const todayIso =
    asOfDateIso && /^\d{4}-\d{2}-\d{2}$/.test(asOfDateIso)
      ? asOfDateIso
      : new Date().toISOString().slice(0, 10);

  const grouped = new Map<string, { num: string; expiredRank: number; statusRank: number; effFrom: string; regDate: string; createdMs: number }>();

  for (const rec of records) {
    const key = normalizeEmployeeLookupKey(rec.employeeId);
    const num = String(rec.eobiRegistrationNumber || '').trim();
    if (!key || !num) continue;

    const effTo = toIsoDateKey(rec.effectiveTo);
    const expiredRank = !effTo || effTo >= todayIso ? 1 : 0;
    const statusRank = eobiStatusRank(rec.eobiStatus);
    const effFrom = toIsoDateKey(rec.effectiveFrom);
    const regDate = toIsoDateKey(rec.registrationDate);
    const createdMs = toTimestampMs(rec.createdAt);

    const prev = grouped.get(key);
    if (!prev) {
      grouped.set(key, { num, expiredRank, statusRank, effFrom, regDate, createdMs });
      continue;
    }

    const isBetter =
      expiredRank !== prev.expiredRank
        ? expiredRank > prev.expiredRank
        : statusRank !== prev.statusRank
        ? statusRank > prev.statusRank
        : effFrom !== prev.effFrom
        ? effFrom > prev.effFrom
        : regDate !== prev.regDate
        ? regDate > prev.regDate
        : createdMs > prev.createdMs;

    if (isBetter) {
      grouped.set(key, { num, expiredRank, statusRank, effFrom, regDate, createdMs });
    }
  }

  const out = new Map<string, string>();
  for (const [key, entry] of grouped.entries()) {
    out.set(key, entry.num);
  }
  return out;
}

/**
 * Build indexed EOBI report rows and grand totals sorted cleanly by employee code.
 */
export function buildMonthlyEobiRows(
  inputs: MonthlyEobiRowInput[],
  options?: { onlyWithEobiContribution?: boolean }
): { rows: MonthlyEobiReportRow[]; totals: MonthlyEobiTotals } {
  const filtered = options?.onlyWithEobiContribution
    ? inputs.filter(
        (item) =>
          roundContribution(item.employerContribution) > 0 ||
          roundContribution(item.employeeContribution) > 0
      )
    : inputs;

  const sorted = [...filtered].sort((a, b) =>
    String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );

  let totalEmployerContribution = 0;
  let totalEmployeeContribution = 0;

  const rows: MonthlyEobiReportRow[] = sorted.map((item, idx) => {
    const employerContribution = roundContribution(Number(item.employerContribution || 0));
    const employeeContribution = roundContribution(Number(item.employeeContribution || 0));
    const total = employerContribution + employeeContribution;
    totalEmployerContribution += employerContribution;
    totalEmployeeContribution += employeeContribution;

    return {
      srNo: idx + 1,
      employeeDbId: item.employeeDbId,
      empId: String(item.employeeCode || '').trim(),
      name: String(item.employeeName || '').trim(),
      fatherName: String(item.fatherName || '').trim(),
      eobiNo: String(item.eobiNumber || '').trim(),
      cnic: String(item.cnic || '').trim(),
      nic: String(item.oldNic || '').trim(),
      dateOfBirth: formatEobiDate(item.dateOfBirth),
      dateOfJoining: formatEobiDate(item.dateOfJoining),
      doe: formatEobiDate(item.dateOfExit),
      departmentId: item.departmentId || null,
      departmentName: String(item.departmentName || '').trim() || '—',
      daysWorked: Math.max(0, Math.round(Number(item.daysWorked || 0))),
      employerContribution,
      employeeContribution,
      total,
      source: item.source || 'FINALIZED',
    };
  });

  return {
    rows,
    totals: {
      employeeCount: rows.length,
      totalEmployerContribution,
      totalEmployeeContribution,
      grandTotal: totalEmployerContribution + totalEmployeeContribution,
    },
  };
}

/**
 * Convert report rows into a 2D array ready for SheetJS (xlsx) upload sheet generation
 * matching the exact letterhead and 14 column headings of the EOBI return template.
 */
export function buildEobiExcelMatrix(
  companyName: string,
  salaryMonth: string,
  rows: MonthlyEobiReportRow[]
): (string | number)[][] {
  const titleRow: (string | number)[] = [String(companyName || '').toUpperCase()];
  const subtitleRow: (string | number)[] = [formatEobiReturnTitle(salaryMonth)];
  const headerRow: (string | number)[] = [...EOBI_PORTAL_HEADERS];
  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.empId,
    r.name,
    r.fatherName,
    r.eobiNo,
    r.cnic,
    r.nic,
    r.dateOfBirth,
    r.dateOfJoining,
    r.doe,
    r.daysWorked,
    r.employerContribution,
    r.employeeContribution,
    r.total,
  ]);

  return [titleRow, subtitleRow, headerRow, ...dataRows];
}
