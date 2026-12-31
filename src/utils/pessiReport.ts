import { getDaysInSalaryMonth } from './eobiReport.ts';

export { getDaysInSalaryMonth };

/**
 * Pure formatting and shaping utilities for the Monthly PESSI Report (HR-PES-01).
 * Column headings match the official online PESSI portal upload sheet verbatim
 * (including exact spelling such as "Employement_Type" and spacing in
 * "Employee_Salary (Daily/ Monthly)").
 */
export const PESSI_PORTAL_HEADERS = [
  'Sr_No',
  'Emp. ID',
  'Employee_Full_Name',
  'Father_Name',
  'CNIC_No',
  'Designation',
  'Employement_Type',
  'Skill_Level',
  'Employee_Salary (Daily/ Monthly)',
  'Working_Days',
  'Salary_to_Pay_Contribution',
  'Is_Employee_Separated',
  'Mobile_No',
  'Employee_Gender',
] as const;

export interface MonthlyPessiRowInput {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  fatherName: string;
  cnic?: string | null;
  designation?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  workingDays: number;
  pessiContribution: number;
  mobileNo?: string | null;
  gender?: string | null;
  source?: 'FINALIZED' | 'DRAFT';
}

export interface MonthlyPessiReportRow {
  srNo: number;
  employeeDbId: string;
  empId: string;
  employeeFullName: string;
  fatherName: string;
  cnicNo: string;
  designation: string;
  employmentType: 'PT';
  skillLevel: string;
  employeeSalaryContribution: number;
  workingDays: number;
  salaryToPayContribution: number;
  isEmployeeSeparated: 'N';
  mobileNo: string;
  employeeGender: string;
  departmentId: string | null;
  departmentName: string;
  source: 'FINALIZED' | 'DRAFT';
}

export interface MonthlyPessiTotals {
  employeeCount: number;
  totalEmployeeSalaryContribution: number;
  totalSalaryToPayContribution: number;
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

function roundRupees(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

/**
 * Strip hyphens and non-digit formatting from CNIC for the PESSI portal upload sheet.
 * e.g. "35202-3432965-9" -> "3520234329659"
 */
export function stripCnicDashes(value: string | null | undefined): string {
  if (!value) return '';
  return String(value).replace(/[-\s]/g, '').trim();
}

/**
 * Derive PESSI Skill_Level code directly from the rounded Employee PESSI Contribution:
 * - 420 -> "SK"
 * - 400 -> "SS"
 */
export function resolvePessiSkillLevel(pessiContribution: number): string {
  const rounded = roundRupees(Number(pessiContribution || 0));
  if (rounded === 420) return 'SK';
  if (rounded === 400) return 'SS';
  return '';
}

/**
 * Map employee gender text to the portal single-letter code ("M" / "F").
 */
export function formatPessiGender(gender: string | null | undefined): string {
  const normalized = String(gender || '').trim().toUpperCase();
  if (!normalized) return '';
  if (normalized.startsWith('M')) return 'M';
  if (normalized.startsWith('F')) return 'F';
  return normalized.slice(0, 1);
}

/**
 * Format display subtitle for screen & print letterhead:
 * e.g. "2026-11" -> "Monthly PESSI Return for the month of November - 2026"
 */
export function formatPessiReturnTitle(salaryMonth: string | null | undefined): string {
  const m = String(salaryMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return 'Monthly PESSI Return';
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const monthLabel = MONTH_NAMES[monthIdx] || m[2];
  return `Monthly PESSI Return for the month of ${monthLabel} - ${year}`;
}

/**
 * Build indexed PESSI report rows and totals sorted naturally by employee code.
 */
export function buildMonthlyPessiRows(
  inputs: MonthlyPessiRowInput[],
  options?: { onlyWithPessiContribution?: boolean }
): { rows: MonthlyPessiReportRow[]; totals: MonthlyPessiTotals } {
  const filtered = options?.onlyWithPessiContribution
    ? inputs.filter((item) => roundRupees(Number(item.pessiContribution || 0)) > 0)
    : inputs;

  const sorted = [...filtered].sort((a, b) =>
    String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );

  let totalEmployeeSalaryContribution = 0;
  let totalSalaryToPayContribution = 0;

  const rows: MonthlyPessiReportRow[] = sorted.map((item, idx) => {
    const contribution = roundRupees(Number(item.pessiContribution || 0));
    totalEmployeeSalaryContribution += contribution;
    totalSalaryToPayContribution += contribution;

    return {
      srNo: idx + 1,
      employeeDbId: item.employeeDbId,
      empId: String(item.employeeCode || '').trim(),
      employeeFullName: String(item.employeeName || '').trim(),
      fatherName: String(item.fatherName || '').trim(),
      cnicNo: stripCnicDashes(item.cnic),
      designation: String(item.designation || '').trim(),
      employmentType: 'PT',
      skillLevel: resolvePessiSkillLevel(contribution),
      employeeSalaryContribution: contribution,
      workingDays: Math.max(0, Math.round(Number(item.workingDays || 0))),
      salaryToPayContribution: contribution,
      isEmployeeSeparated: 'N',
      mobileNo: String(item.mobileNo || '').trim(),
      employeeGender: formatPessiGender(item.gender),
      departmentId: item.departmentId || null,
      departmentName: String(item.departmentName || '').trim() || '—',
      source: item.source || 'FINALIZED',
    };
  });

  return {
    rows,
    totals: {
      employeeCount: rows.length,
      totalEmployeeSalaryContribution,
      totalSalaryToPayContribution,
    },
  };
}

/**
 * Build portal-ready 2D matrix for SheetJS (xlsx) export.
 * Row 1 starts directly with the exact 14 PESSI portal column headings (no merged
 * letterhead rows or footer rows) so the exported file uploads directly to the portal.
 */
export function buildPessiExcelMatrix(
  rows: MonthlyPessiReportRow[]
): (string | number)[][] {
  const headerRow: (string | number)[] = [...PESSI_PORTAL_HEADERS];
  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.empId,
    r.employeeFullName,
    r.fatherName,
    r.cnicNo,
    r.designation,
    r.employmentType,
    r.skillLevel,
    r.employeeSalaryContribution,
    r.workingDays,
    r.salaryToPayContribution,
    r.isEmployeeSeparated,
    r.mobileNo,
    r.employeeGender,
  ]);

  return [headerRow, ...dataRows];
}
