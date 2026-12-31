export type FiscalMonthKey =
  | 'jul'
  | 'aug'
  | 'sep'
  | 'oct'
  | 'nov'
  | 'dec'
  | 'jan'
  | 'feb'
  | 'mar'
  | 'apr'
  | 'may'
  | 'jun';

export interface FiscalMonthSlot {
  key: FiscalMonthKey;
  label: string;
  monthNum: number;
  yearOffset: 0 | 1;
}

export const FISCAL_MONTH_SLOTS: FiscalMonthSlot[] = [
  { key: 'jul', label: 'July', monthNum: 7, yearOffset: 0 },
  { key: 'aug', label: 'Aug', monthNum: 8, yearOffset: 0 },
  { key: 'sep', label: 'Sep', monthNum: 9, yearOffset: 0 },
  { key: 'oct', label: 'Oct', monthNum: 10, yearOffset: 0 },
  { key: 'nov', label: 'Nov', monthNum: 11, yearOffset: 0 },
  { key: 'dec', label: 'Dec', monthNum: 12, yearOffset: 0 },
  { key: 'jan', label: 'Jan', monthNum: 1, yearOffset: 1 },
  { key: 'feb', label: 'Feb', monthNum: 2, yearOffset: 1 },
  { key: 'mar', label: 'March', monthNum: 3, yearOffset: 1 },
  { key: 'apr', label: 'April', monthNum: 4, yearOffset: 1 },
  { key: 'may', label: 'May', monthNum: 5, yearOffset: 1 },
  { key: 'jun', label: 'June', monthNum: 6, yearOffset: 1 },
];

export interface YearlyTaxEmployeeInput {
  id: string;
  employeeCode: string;
  fullName: string;
  station: string;
  stationId?: string | null;
  department: string;
  departmentId?: string | null;
  group: string;
  groupId?: string | null;
  designation: string;
  status?: string;
}

export interface YearlyTaxPeriodInput {
  id: string;
  salaryMonth: string; // 'YYYY-MM'
  fiscalYearId?: string | null;
  status?: string;
}

export interface YearlyTaxResultInput {
  payrollPeriodId: string;
  employeeId: string;
  taxDeduction: string | number | null | undefined;
}

export type MonthlyTaxBuckets = Record<FiscalMonthKey, number>;

export interface YearlyTaxReportRow {
  serialNumber: number;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  station: string;
  department: string;
  group: string;
  designation: string;
  months: MonthlyTaxBuckets;
  totalTax: number;
  hasDraftValues: boolean;
}

export interface YearlyTaxReportOutput {
  fiscalStartYear: number;
  fiscalEndYear: number;
  fiscalLabel: string;
  rows: YearlyTaxReportRow[];
  grandTotals: MonthlyTaxBuckets;
  grandTotalTax: number;
  finalizedPeriodsUsed: number;
  draftPeriodsUsed: number;
}

export function createEmptyMonthlyBuckets(): MonthlyTaxBuckets {
  return {
    jul: 0,
    aug: 0,
    sep: 0,
    oct: 0,
    nov: 0,
    dec: 0,
    jan: 0,
    feb: 0,
    mar: 0,
    apr: 0,
    may: 0,
    jun: 0,
  };
}

export function getFiscalYearStartYearForMonth(salaryMonth: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec((salaryMonth || '').trim());
  if (!match) {
    const now = new Date();
    const m = now.getMonth() + 1;
    return m >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  }
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  return month >= 7 ? year : year - 1;
}

export function buildFiscalYearMonthMap(startYear: number): Map<string, FiscalMonthKey> {
  const map = new Map<string, FiscalMonthKey>();
  for (const slot of FISCAL_MONTH_SLOTS) {
    const y = startYear + slot.yearOffset;
    const mm = String(slot.monthNum).padStart(2, '0');
    map.set(`${y}-${mm}`, slot.key);
  }
  return map;
}

function toAmount(val: string | number | null | undefined): number {
  const parsed = Number(val ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100) / 100;
}

export function aggregateYearlyTaxRows(params: {
  employees: YearlyTaxEmployeeInput[];
  periods: YearlyTaxPeriodInput[];
  finalizedResults: YearlyTaxResultInput[];
  draftResults?: YearlyTaxResultInput[];
  fiscalStartYear: number;
  fiscalYearId?: string | null;
  includeDraft?: boolean;
  onlyTaxable?: boolean;
  stationFilter?: string;
  departmentFilter?: string;
  groupFilter?: string;
  searchQuery?: string;
}): YearlyTaxReportOutput {
  const {
    employees,
    periods,
    finalizedResults,
    draftResults = [],
    fiscalStartYear,
    fiscalYearId,
    includeDraft = false,
    onlyTaxable = false,
    stationFilter,
    departmentFilter,
    groupFilter,
    searchQuery,
  } = params;

  const monthMap = buildFiscalYearMonthMap(fiscalStartYear);

  // Determine periods falling in the selected fiscal year
  const periodMonthById = new Map<string, FiscalMonthKey>();
  for (const p of periods) {
    const monthKey = monthMap.get((p.salaryMonth || '').trim());
    if (monthKey) {
      periodMonthById.set(p.id, monthKey);
    } else if (fiscalYearId && p.fiscalYearId === fiscalYearId) {
      // Fallback by month number if fiscalYearId matches explicitly
      const mMatch = /-(\d{2})$/.exec((p.salaryMonth || '').trim());
      if (mMatch) {
        const mNum = parseInt(mMatch[1], 10);
        const slot = FISCAL_MONTH_SLOTS.find((s) => s.monthNum === mNum);
        if (slot) periodMonthById.set(p.id, slot.key);
      }
    }
  }

  // Index finalized results by employeeId -> periodId -> tax
  const finalizedByEmp = new Map<string, Map<string, number>>();
  const finalizedPeriodsWithRows = new Set<string>();
  for (const r of finalizedResults) {
    if (!periodMonthById.has(r.payrollPeriodId)) continue;
    finalizedPeriodsWithRows.add(r.payrollPeriodId);
    if (!finalizedByEmp.has(r.employeeId)) finalizedByEmp.set(r.employeeId, new Map());
    finalizedByEmp.get(r.employeeId)!.set(r.payrollPeriodId, toAmount(r.taxDeduction));
  }

  // Index draft results by employeeId -> periodId -> tax
  const draftByEmp = new Map<string, Map<string, number>>();
  const draftPeriodsUsedSet = new Set<string>();
  if (includeDraft) {
    for (const r of draftResults) {
      if (!periodMonthById.has(r.payrollPeriodId)) continue;
      if (!draftByEmp.has(r.employeeId)) draftByEmp.set(r.employeeId, new Map());
      draftByEmp.get(r.employeeId)!.set(r.payrollPeriodId, toAmount(r.taxDeduction));
    }
  }

  const normalizedSearch = (searchQuery || '').trim().toLowerCase();
  const normalizedStation = stationFilter && stationFilter !== 'ALL' ? stationFilter.trim().toLowerCase() : null;
  const normalizedDept = departmentFilter && departmentFilter !== 'ALL' ? departmentFilter.trim().toLowerCase() : null;
  const normalizedGroup = groupFilter && groupFilter !== 'ALL' ? groupFilter.trim().toLowerCase() : null;

  const filteredEmployees = employees.filter((emp) => {
    if (normalizedStation) {
      const matchId = (emp.stationId || '').toLowerCase() === normalizedStation;
      const matchName = (emp.station || '').toLowerCase() === normalizedStation;
      if (!matchId && !matchName) return false;
    }
    if (normalizedDept) {
      const matchId = (emp.departmentId || '').toLowerCase() === normalizedDept;
      const matchName = (emp.department || '').toLowerCase() === normalizedDept;
      if (!matchId && !matchName) return false;
    }
    if (normalizedGroup) {
      const matchId = (emp.groupId || '').toLowerCase() === normalizedGroup;
      const matchName = (emp.group || '').toLowerCase() === normalizedGroup;
      if (!matchId && !matchName) return false;
    }
    if (normalizedSearch) {
      const matchesCode = (emp.employeeCode || '').toLowerCase().includes(normalizedSearch);
      const matchesName = (emp.fullName || '').toLowerCase().includes(normalizedSearch);
      const matchesDesig = (emp.designation || '').toLowerCase().includes(normalizedSearch);
      const matchesDept = (emp.department || '').toLowerCase().includes(normalizedSearch);
      if (!matchesCode && !matchesName && !matchesDesig && !matchesDept) return false;
    }
    return true;
  });

  // Sort deterministically by employeeCode
  const sortedEmployees = [...filteredEmployees].sort((a, b) =>
    (a.employeeCode || '').localeCompare(b.employeeCode || '', undefined, { numeric: true, sensitivity: 'base' })
  );

  const rows: YearlyTaxReportRow[] = [];
  const grandTotals = createEmptyMonthlyBuckets();
  let grandTotalTax = 0;

  for (const emp of sortedEmployees) {
    const months = createEmptyMonthlyBuckets();
    let hasDraftValues = false;
    const empFinalMap = finalizedByEmp.get(emp.id);
    const empDraftMap = draftByEmp.get(emp.id);

    for (const [periodId, monthKey] of periodMonthById.entries()) {
      if (empFinalMap && empFinalMap.has(periodId)) {
        months[monthKey] = Math.round((months[monthKey] + (empFinalMap.get(periodId) || 0)) * 100) / 100;
      } else if (includeDraft && empDraftMap && empDraftMap.has(periodId)) {
        const draftAmt = empDraftMap.get(periodId) || 0;
        months[monthKey] = Math.round((months[monthKey] + draftAmt) * 100) / 100;
        hasDraftValues = true;
        draftPeriodsUsedSet.add(periodId);
      }
    }

    let totalTax = 0;
    for (const slot of FISCAL_MONTH_SLOTS) {
      totalTax = Math.round((totalTax + months[slot.key]) * 100) / 100;
    }

    if (onlyTaxable && totalTax <= 0) {
      continue;
    }

    rows.push({
      serialNumber: rows.length + 1,
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      station: emp.station || '—',
      department: emp.department || '—',
      group: emp.group || '—',
      designation: emp.designation || '—',
      months,
      totalTax,
      hasDraftValues,
    });

    for (const slot of FISCAL_MONTH_SLOTS) {
      grandTotals[slot.key] = Math.round((grandTotals[slot.key] + months[slot.key]) * 100) / 100;
    }
    grandTotalTax = Math.round((grandTotalTax + totalTax) * 100) / 100;
  }

  return {
    fiscalStartYear,
    fiscalEndYear: fiscalStartYear + 1,
    fiscalLabel: `FY ${fiscalStartYear}-${fiscalStartYear + 1}`,
    rows,
    grandTotals,
    grandTotalTax,
    finalizedPeriodsUsed: finalizedPeriodsWithRows.size,
    draftPeriodsUsed: draftPeriodsUsedSet.size,
  };
}
