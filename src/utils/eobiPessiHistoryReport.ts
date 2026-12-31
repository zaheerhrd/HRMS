/**
 * Pure filtering, aggregation, and export shaping helpers for the
 * EOBI & PESSI Contribution History Report (HR-EPH-01).
 */

export type ContributionTypeFilter = 'ALL' | 'EOBI' | 'PESSI';

export interface HistoryRowInput {
  employeeDbId: string;
  employeeCode: string;
  employeeName: string;
  fatherName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  cnic?: string | null;
  eobiNumber?: string | null;
  periodId: string;
  periodName: string;
  salaryMonth: string; // YYYY-MM
  periodStartDate?: string | null;
  periodEndDate?: string | null;
  eobiEmployee: number;
  eobiEmployer: number;
  pessiEmployee: number;
  pessiEmployer: number;
  source?: 'FINALIZED' | 'DRAFT';
}

export interface HistoryDetailRow {
  srNo: number;
  rowKey: string;
  employeeDbId: string;
  empId: string;
  employeeName: string;
  fatherName: string;
  departmentName: string;
  cnic: string;
  eobiNo: string;
  periodId: string;
  periodName: string;
  salaryMonth: string;
  monthLabel: string;
  eobiEmployee: number;
  eobiEmployer: number;
  eobiTotal: number;
  pessiEmployee: number;
  pessiEmployer: number;
  pessiTotal: number;
  grandTotal: number;
  source: 'FINALIZED' | 'DRAFT';
}

export interface HistoryEmployeeSummaryRow {
  srNo: number;
  employeeDbId: string;
  empId: string;
  employeeName: string;
  fatherName: string;
  departmentName: string;
  cnic: string;
  eobiNo: string;
  monthsCount: number;
  eobiEmployee: number;
  eobiEmployer: number;
  eobiTotal: number;
  pessiEmployee: number;
  pessiEmployer: number;
  pessiTotal: number;
  grandTotal: number;
}

export interface HistoryTotals {
  employeeCount: number;
  periodCount: number;
  recordCount: number;
  totalEobiEmployee: number;
  totalEobiEmployer: number;
  totalEobi: number;
  totalPessiEmployee: number;
  totalPessiEmployer: number;
  totalPessi: number;
  grandTotal: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function roundRupees(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

/**
 * Format YYYY-MM as a compact readable month label (e.g. "2026-11" -> "Nov 2026").
 */
export function formatShortMonth(salaryMonth: string | null | undefined): string {
  const m = String(salaryMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return String(salaryMonth || '—');
  const year = m[1];
  const idx = Number(m[2]) - 1;
  return `${SHORT_MONTHS[idx] || m[2]} ${year}`;
}

/**
 * Format an ISO date (YYYY-MM-DD) for the report subtitle (e.g. "2026-07-01" -> "01 Jul 2026").
 */
export function formatDisplayDate(isoDate: string | null | undefined): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDate || '');
  const idx = Number(m[2]) - 1;
  return `${m[3]} ${SHORT_MONTHS[idx] || m[2]} ${m[1]}`;
}

/**
 * Check whether a payroll period (by YYYY-MM month) overlaps a [fromDate, toDate] filter.
 * Compares YYYY-MM month bounds inclusively so any date inside a month includes that month's payroll.
 */
export function isMonthWithinDateRange(
  salaryMonth: string | null | undefined,
  fromDate?: string | null,
  toDate?: string | null
): boolean {
  const monthMatch = String(salaryMonth || '').match(/^(\d{4})-(\d{2})/);
  if (!monthMatch) return false;
  const monthKey = `${monthMatch[1]}-${monthMatch[2]}`;

  const fromMatch = String(fromDate || '').match(/^(\d{4})-(\d{2})/);
  if (fromMatch) {
    const fromKey = `${fromMatch[1]}-${fromMatch[2]}`;
    if (monthKey < fromKey) return false;
  }

  const toMatch = String(toDate || '').match(/^(\d{4})-(\d{2})/);
  if (toMatch) {
    const toKey = `${toMatch[1]}-${toMatch[2]}`;
    if (monthKey > toKey) return false;
  }

  return true;
}

/**
 * Default fiscal year range (July 1 of current fiscal year through today).
 */
export function getDefaultFiscalRange(todayIso?: string): { fromDate: string; toDate: string } {
  const today = todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
    ? todayIso
    : new Date().toLocaleDateString('en-CA');
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const fyStartYear = month >= 7 ? year : year - 1;
  return {
    fromDate: `${fyStartYear}-07-01`,
    toDate: today,
  };
}

/**
 * Build detail ledger rows, per-employee summary rows, and grand totals for the selected range.
 */
export function buildEobiPessiHistory(
  inputs: HistoryRowInput[],
  options?: {
    contributionType?: ContributionTypeFilter;
    onlyWithContributions?: boolean;
  }
): {
  detailRows: HistoryDetailRow[];
  summaryRows: HistoryEmployeeSummaryRow[];
  totals: HistoryTotals;
} {
  const contributionType: ContributionTypeFilter = options?.contributionType || 'ALL';
  const onlyWithContributions = options?.onlyWithContributions !== false;

  const filtered = inputs.filter((item) => {
    const eobiEmp = roundRupees(Number(item.eobiEmployee || 0));
    const eobiEmpr = roundRupees(Number(item.eobiEmployer || 0));
    const pessiEmp = roundRupees(Number(item.pessiEmployee || 0));
    const pessiEmpr = roundRupees(Number(item.pessiEmployer || 0));

    if (!onlyWithContributions) return true;
    if (contributionType === 'EOBI') return eobiEmp + eobiEmpr > 0;
    if (contributionType === 'PESSI') return pessiEmp + pessiEmpr > 0;
    return eobiEmp + eobiEmpr + pessiEmp + pessiEmpr > 0;
  });

  // Sort by Employee Code (natural numeric), then Salary Month ascending
  const sorted = [...filtered].sort((a, b) => {
    const codeCmp = String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    if (codeCmp !== 0) return codeCmp;
    return String(a.salaryMonth || '').localeCompare(String(b.salaryMonth || ''));
  });

  let totalEobiEmployee = 0;
  let totalEobiEmployer = 0;
  let totalPessiEmployee = 0;
  let totalPessiEmployer = 0;
  const distinctPeriods = new Set<string>();
  const summaryMap = new Map<string, Omit<HistoryEmployeeSummaryRow, 'srNo'> & { _months: Set<string> }>();

  const detailRows: HistoryDetailRow[] = sorted.map((item, idx) => {
    const rawEobiEmp = contributionType === 'PESSI' ? 0 : roundRupees(Number(item.eobiEmployee || 0));
    const rawEobiEmpr = contributionType === 'PESSI' ? 0 : roundRupees(Number(item.eobiEmployer || 0));
    const rawPessiEmp = contributionType === 'EOBI' ? 0 : roundRupees(Number(item.pessiEmployee || 0));
    const rawPessiEmpr = contributionType === 'EOBI' ? 0 : roundRupees(Number(item.pessiEmployer || 0));

    const eobiTotal = rawEobiEmp + rawEobiEmpr;
    const pessiTotal = rawPessiEmp + rawPessiEmpr;
    const grandTotal = eobiTotal + pessiTotal;

    totalEobiEmployee += rawEobiEmp;
    totalEobiEmployer += rawEobiEmpr;
    totalPessiEmployee += rawPessiEmp;
    totalPessiEmployer += rawPessiEmpr;
    distinctPeriods.add(item.salaryMonth);

    const existing = summaryMap.get(item.employeeDbId);
    if (existing) {
      existing._months.add(item.salaryMonth);
      existing.monthsCount = existing._months.size;
      existing.eobiEmployee += rawEobiEmp;
      existing.eobiEmployer += rawEobiEmpr;
      existing.eobiTotal += eobiTotal;
      existing.pessiEmployee += rawPessiEmp;
      existing.pessiEmployer += rawPessiEmpr;
      existing.pessiTotal += pessiTotal;
      existing.grandTotal += grandTotal;
      const nextEobiNo = String(item.eobiNumber || '').trim();
      const nextCnic = String(item.cnic || '').trim();
      if (!existing.eobiNo && nextEobiNo) existing.eobiNo = nextEobiNo;
      if (!existing.cnic && nextCnic) existing.cnic = nextCnic;
    } else {
      const mSet = new Set<string>([item.salaryMonth]);
      summaryMap.set(item.employeeDbId, {
        employeeDbId: item.employeeDbId,
        empId: String(item.employeeCode || '').trim(),
        employeeName: String(item.employeeName || '').trim(),
        fatherName: String(item.fatherName || '').trim(),
        departmentName: String(item.departmentName || '').trim() || '—',
        cnic: String(item.cnic || '').trim(),
        eobiNo: String(item.eobiNumber || '').trim(),
        monthsCount: mSet.size,
        eobiEmployee: rawEobiEmp,
        eobiEmployer: rawEobiEmpr,
        eobiTotal,
        pessiEmployee: rawPessiEmp,
        pessiEmployer: rawPessiEmpr,
        pessiTotal,
        grandTotal,
        _months: mSet,
      });
    }

    return {
      srNo: idx + 1,
      rowKey: `${item.employeeDbId}-${item.periodId}-${item.source || 'FINALIZED'}`,
      employeeDbId: item.employeeDbId,
      empId: String(item.employeeCode || '').trim(),
      employeeName: String(item.employeeName || '').trim(),
      fatherName: String(item.fatherName || '').trim(),
      departmentName: String(item.departmentName || '').trim() || '—',
      cnic: String(item.cnic || '').trim(),
      eobiNo: String(item.eobiNumber || '').trim(),
      periodId: item.periodId,
      periodName: item.periodName || item.salaryMonth,
      salaryMonth: item.salaryMonth,
      monthLabel: formatShortMonth(item.salaryMonth),
      eobiEmployee: rawEobiEmp,
      eobiEmployer: rawEobiEmpr,
      eobiTotal,
      pessiEmployee: rawPessiEmp,
      pessiEmployer: rawPessiEmpr,
      pessiTotal,
      grandTotal,
      source: item.source || 'FINALIZED',
    };
  });

  const summaryRows: HistoryEmployeeSummaryRow[] = Array.from(summaryMap.values())
    .sort((a, b) =>
      String(a.empId || '').localeCompare(String(b.empId || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
    )
    .map(({ _months: _ignored, ...rest }, idx) => ({
      srNo: idx + 1,
      ...rest,
    }));

  const totalEobi = totalEobiEmployee + totalEobiEmployer;
  const totalPessi = totalPessiEmployee + totalPessiEmployer;

  return {
    detailRows,
    summaryRows,
    totals: {
      employeeCount: summaryRows.length,
      periodCount: distinctPeriods.size,
      recordCount: detailRows.length,
      totalEobiEmployee,
      totalEobiEmployer,
      totalEobi,
      totalPessiEmployee,
      totalPessiEmployer,
      totalPessi,
      grandTotal: totalEobi + totalPessi,
    },
  };
}

/**
 * Build dynamic headers & rows for SheetJS Excel export of Detailed History.
 */
export function buildHistoryDetailExcelMatrix(
  companyName: string,
  subtitle: string,
  rows: HistoryDetailRow[],
  totals: HistoryTotals,
  contributionType: ContributionTypeFilter = 'ALL'
): (string | number)[][] {
  const showEobi = contributionType !== 'PESSI';
  const showPessi = contributionType !== 'EOBI';

  const headers: (string | number)[] = [
    'Sr. No.',
    'Month',
    'Emp. ID',
    'Employee Name',
    "Father's Name",
    'Department',
    'CNIC',
    ...(showEobi ? ['EOBI No.', 'EOBI (Emp)', 'EOBI (Empr)', 'EOBI Total'] : []),
    ...(showPessi ? ['PESSI (Emp)', 'PESSI (Empr)', 'PESSI Total'] : []),
    'Grand Total',
    'Status',
  ];

  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.monthLabel,
    r.empId,
    r.employeeName,
    r.fatherName,
    r.departmentName,
    r.cnic,
    ...(showEobi ? [r.eobiNo, r.eobiEmployee, r.eobiEmployer, r.eobiTotal] : []),
    ...(showPessi ? [r.pessiEmployee, r.pessiEmployer, r.pessiTotal] : []),
    r.grandTotal,
    r.source === 'DRAFT' ? 'DRAFT' : 'FINALIZED',
  ]);

  const totalRow: (string | number)[] = [
    '',
    '',
    '',
    `Total (${totals.recordCount} Records / ${totals.employeeCount} Employees)`,
    '',
    '',
    '',
    ...(showEobi ? ['', totals.totalEobiEmployee, totals.totalEobiEmployer, totals.totalEobi] : []),
    ...(showPessi ? [totals.totalPessiEmployee, totals.totalPessiEmployer, totals.totalPessi] : []),
    totals.grandTotal,
    '',
  ];

  return [[companyName.toUpperCase()], [subtitle], headers, ...dataRows, totalRow];
}

/**
 * Build dynamic headers & rows for SheetJS Excel export of Employee Summary.
 */
export function buildHistorySummaryExcelMatrix(
  companyName: string,
  subtitle: string,
  rows: HistoryEmployeeSummaryRow[],
  totals: HistoryTotals,
  contributionType: ContributionTypeFilter = 'ALL'
): (string | number)[][] {
  const showEobi = contributionType !== 'PESSI';
  const showPessi = contributionType !== 'EOBI';

  const headers: (string | number)[] = [
    'Sr. No.',
    'Emp. ID',
    'Employee Name',
    "Father's Name",
    'Department',
    'CNIC',
    ...(showEobi ? ['EOBI No.'] : []),
    'Months',
    ...(showEobi ? ['EOBI (Emp)', 'EOBI (Empr)', 'EOBI Total'] : []),
    ...(showPessi ? ['PESSI (Emp)', 'PESSI (Empr)', 'PESSI Total'] : []),
    'Grand Total',
  ];

  const dataRows: (string | number)[][] = rows.map((r) => [
    r.srNo,
    r.empId,
    r.employeeName,
    r.fatherName,
    r.departmentName,
    r.cnic,
    ...(showEobi ? [r.eobiNo] : []),
    r.monthsCount,
    ...(showEobi ? [r.eobiEmployee, r.eobiEmployer, r.eobiTotal] : []),
    ...(showPessi ? [r.pessiEmployee, r.pessiEmployer, r.pessiTotal] : []),
    r.grandTotal,
  ]);

  const totalRow: (string | number)[] = [
    '',
    '',
    `Total (${totals.employeeCount} Employees)`,
    '',
    '',
    '',
    ...(showEobi ? [''] : []),
    totals.periodCount,
    ...(showEobi ? [totals.totalEobiEmployee, totals.totalEobiEmployer, totals.totalEobi] : []),
    ...(showPessi ? [totals.totalPessiEmployee, totals.totalPessiEmployer, totals.totalPessi] : []),
    totals.grandTotal,
  ];

  return [[companyName.toUpperCase()], [subtitle], headers, ...dataRows, totalRow];
}
