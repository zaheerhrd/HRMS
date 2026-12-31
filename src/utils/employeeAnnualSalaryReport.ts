/**
 * Pure calculation & formatting helpers for the Employee Annual Salary Report (HR-ANS-01).
 *
 * Keeps fiscal month generation, Gross/Net matrix aggregation, rounding, sorting,
 * and Excel export sheet layout decoupled from Express routes and React components.
 */

export type SalaryBasis = 'GROSS' | 'NET';

export interface AnnualSalaryInputRecord {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  designationId: string | null;
  designationName: string;
  departmentId: string | null;
  departmentName: string;
  salaryMonth: string; // 'YYYY-MM'
  grossSalary: number;
  netSalary: number;
  source: 'FINALIZED' | 'DRAFT';
}

export interface AnnualSalaryMonthColumn {
  salaryMonth: string; // 'YYYY-MM'
  label: string;       // 'Apr-2025'
}

export interface AnnualSalaryEmployeeRow {
  employeeDbId: string;
  employeeId: string;
  employeeName: string;
  designationId: string | null;
  designation: string;
  departmentId: string | null;
  departmentName: string;
  amountsByMonth: Record<string, number>;
  total: number;
}

export interface AnnualSalaryMatrixResult {
  months: AnnualSalaryMonthColumn[];
  rows: AnnualSalaryEmployeeRow[];
  monthTotals: Record<string, number>;
  grandTotal: number;
  totalEmployees: number;
}

export interface AnnualSalaryBuildOptions {
  salaryBasis: SalaryBasis;
  allFiscalMonths: string[];
  showEmptyMonths?: boolean;
  search?: string;
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export function normalizeSalaryBasis(raw: unknown): SalaryBasis {
  return String(raw || '').trim().toUpperCase() === 'GROSS' ? 'GROSS' : 'NET';
}

export function getSalaryBasisLabel(basis: SalaryBasis): string {
  return basis === 'GROSS' ? 'Gross Salary' : 'Net Salary';
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatSalaryAmount(amount: number | null | undefined): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatSalaryMonthHeader(salaryMonth: string): string {
  const match = String(salaryMonth || '').trim().match(/^(\d{4})-(\d{2})/);
  if (!match) return String(salaryMonth || '');
  const year = match[1];
  const monthNum = parseInt(match[2], 10);
  if (monthNum < 1 || monthNum > 12) return `${match[1]}-${match[2]}`;
  return `${SHORT_MONTHS[monthNum - 1]}-${year}`;
}

export function formatFiscalYearGroupLabel(
  startDate?: string | null,
  endDate?: string | null,
  fallbackName?: string | null
): string {
  const sMatch = String(startDate || '').match(/^(\d{4})/);
  const eMatch = String(endDate || '').match(/^(\d{4})/);
  if (sMatch && eMatch) {
    return `Fiscal Year ${sMatch[1]} - ${eMatch[1]}`;
  }
  const fMatch = String(fallbackName || '').match(/(\d{4})\D+(\d{4})/);
  if (fMatch) {
    return `Fiscal Year ${fMatch[1]} - ${fMatch[2]}`;
  }
  if (fallbackName && fallbackName.trim()) {
    return fallbackName.trim();
  }
  return 'Fiscal Year';
}

export function generateFiscalMonthList(startDate: string, endDate: string): string[] {
  const sMatch = String(startDate || '').match(/^(\d{4})-(\d{2})/);
  const eMatch = String(endDate || '').match(/^(\d{4})-(\d{2})/);
  if (!sMatch || !eMatch) return [];

  let y = parseInt(sMatch[1], 10);
  let m = parseInt(sMatch[2], 10);
  const endY = parseInt(eMatch[1], 10);
  const endM = parseInt(eMatch[2], 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(endY) || !Number.isFinite(endM)) {
    return [];
  }

  const out: string[] = [];
  let guard = 0;
  while ((y < endY || (y === endY && m <= endM)) && guard < 24) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return out;
}

export function naturalCompareEmployeeCode(a: string, b: string): number {
  return String(a || '').localeCompare(String(b || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

/**
 * Aggregates finalized/draft payroll rows into an employee × month salary matrix.
 * Finalized records take precedence over draft records for the same employee + month.
 */
export function buildEmployeeAnnualSalaryMatrix(
  inputs: AnnualSalaryInputRecord[],
  options: AnnualSalaryBuildOptions
): AnnualSalaryMatrixResult {
  const basis = normalizeSalaryBasis(options.salaryBasis);
  const showEmptyMonths = Boolean(options.showEmptyMonths);
  const searchTerm = String(options.search || '').trim().toLowerCase();

  const fiscalMonthSet = new Set(options.allFiscalMonths.map((m) => m.slice(0, 7)));

  // Deduplicate by employeeDbId + salaryMonth with FINALIZED beating DRAFT
  const deduped = new Map<string, AnnualSalaryInputRecord>();
  for (const rec of inputs) {
    const ym = String(rec.salaryMonth || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    if (fiscalMonthSet.size > 0 && !fiscalMonthSet.has(ym)) continue;

    const key = `${rec.employeeDbId}__${ym}`;
    const existing = deduped.get(key);
    if (!existing || (existing.source === 'DRAFT' && rec.source === 'FINALIZED')) {
      deduped.set(key, { ...rec, salaryMonth: ym });
    }
  }

  // Group by employee
  const empMap = new Map<string, AnnualSalaryEmployeeRow>();
  const monthsWithData = new Set<string>();

  for (const rec of deduped.values()) {
    if (searchTerm) {
      const hay = `${rec.employeeCode} ${rec.employeeName} ${rec.designationName} ${rec.departmentName}`.toLowerCase();
      if (!hay.includes(searchTerm)) continue;
    }

    const amount = roundMoney(basis === 'GROSS' ? rec.grossSalary : rec.netSalary);
    monthsWithData.add(rec.salaryMonth);

    let row = empMap.get(rec.employeeDbId);
    if (!row) {
      row = {
        employeeDbId: rec.employeeDbId,
        employeeId: rec.employeeCode || '',
        employeeName: rec.employeeName || '',
        designationId: rec.designationId || null,
        designation: rec.designationName || '—',
        departmentId: rec.departmentId || null,
        departmentName: rec.departmentName || '—',
        amountsByMonth: {},
        total: 0,
      };
      empMap.set(rec.employeeDbId, row);
    }

    row.amountsByMonth[rec.salaryMonth] = amount;
  }

  // Resolve ordered month columns
  const baseMonths =
    options.allFiscalMonths.length > 0
      ? options.allFiscalMonths
      : Array.from(monthsWithData).sort();

  const selectedMonths = showEmptyMonths
    ? baseMonths
    : baseMonths.filter((m) => monthsWithData.has(m));

  const months: AnnualSalaryMonthColumn[] = selectedMonths.map((ym) => ({
    salaryMonth: ym,
    label: formatSalaryMonthHeader(ym),
  }));

  // Compute row totals and column totals using rounded cents
  const monthTotalCents: Record<string, number> = {};
  for (const col of months) {
    monthTotalCents[col.salaryMonth] = 0;
  }

  const rows: AnnualSalaryEmployeeRow[] = [];
  let grandTotalCents = 0;

  for (const row of empMap.values()) {
    let rowCents = 0;
    const normalizedMap: Record<string, number> = {};
    for (const col of months) {
      const val = roundMoney(row.amountsByMonth[col.salaryMonth] ?? 0);
      normalizedMap[col.salaryMonth] = val;
      const cents = Math.round(val * 100);
      rowCents += cents;
      monthTotalCents[col.salaryMonth] = (monthTotalCents[col.salaryMonth] || 0) + cents;
    }
    row.amountsByMonth = normalizedMap;
    row.total = rowCents / 100;
    grandTotalCents += rowCents;
    rows.push(row);
  }

  rows.sort((a, b) => naturalCompareEmployeeCode(a.employeeId, b.employeeId));

  const monthTotals: Record<string, number> = {};
  for (const col of months) {
    monthTotals[col.salaryMonth] = (monthTotalCents[col.salaryMonth] || 0) / 100;
  }

  return {
    months,
    rows,
    monthTotals,
    grandTotal: grandTotalCents / 100,
    totalEmployees: rows.length,
  };
}

export interface AnnualSalaryExcelSheetSpec {
  matrix: (string | number)[][];
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>;
  headerRowCount: number;
  totalCols: number;
}

/**
 * Builds the 2D array and merge coordinates matching the Employee Annual Salary screenshot:
 * - Row 0: Company Name (merged across all columns)
 * - Row 1: Report Title & Salary Basis (merged across all columns)
 * - Row 2: Employee ID | Employee Name | Designation (rowSpan=2) | Fiscal Year YYYY - YYYY (colSpan=months+1)
 * - Row 3: (merged)    | (merged)      | (merged)              | Apr-2025 | May-2025 | ... | Total
 * - Row 4+: Data rows
 * - Final row: Grand Total
 */
export function buildAnnualSalaryExcelMatrix(params: {
  companyName: string;
  fiscalYearLabel: string;
  salaryBasis: SalaryBasis;
  months: AnnualSalaryMonthColumn[];
  rows: AnnualSalaryEmployeeRow[];
  monthTotals: Record<string, number>;
  grandTotal: number;
}): AnnualSalaryExcelSheetSpec {
  const {
    companyName,
    fiscalYearLabel,
    salaryBasis,
    months,
    rows,
    monthTotals,
    grandTotal,
  } = params;

  const totalCols = 3 + months.length + 1;
  const lastColIdx = totalCols - 1;
  const basisLabel = getSalaryBasisLabel(salaryBasis);

  const matrix: (string | number)[][] = [];

  // Row 0: Company Name
  const row0: (string | number)[] = Array(totalCols).fill('');
  row0[0] = (companyName || 'ENTERPRISE HRMS').toUpperCase();
  matrix.push(row0);

  // Row 1: Subtitle with Salary Basis
  const row1: (string | number)[] = Array(totalCols).fill('');
  row1[0] = `Employee Annual Salary Report — ${basisLabel} (${fiscalYearLabel})`;
  matrix.push(row1);

  // Row 2: Top grouped header row
  const row2: (string | number)[] = Array(totalCols).fill('');
  row2[0] = 'Employee ID';
  row2[1] = 'Employee Name';
  row2[2] = 'Designation';
  row2[3] = fiscalYearLabel;
  matrix.push(row2);

  // Row 3: Month columns + Total
  const row3: (string | number)[] = ['', '', ''];
  for (const col of months) {
    row3.push(col.label);
  }
  row3.push('Total');
  matrix.push(row3);

  // Data rows
  for (const r of rows) {
    const line: (string | number)[] = [r.employeeId, r.employeeName, r.designation];
    for (const col of months) {
      line.push(roundMoney(r.amountsByMonth[col.salaryMonth] ?? 0));
    }
    line.push(roundMoney(r.total));
    matrix.push(line);
  }

  // Grand total row
  const footer: (string | number)[] = [`Total (${rows.length} Employees)`, '', ''];
  for (const col of months) {
    footer.push(roundMoney(monthTotals[col.salaryMonth] ?? 0));
  }
  footer.push(roundMoney(grandTotal));
  matrix.push(footer);

  const merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
    { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
    { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
    { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
    { s: { r: 2, c: 3 }, e: { r: 2, c: lastColIdx } },
    { s: { r: matrix.length - 1, c: 0 }, e: { r: matrix.length - 1, c: 2 } },
  ];

  return {
    matrix,
    merges,
    headerRowCount: 4,
    totalCols,
  };
}
