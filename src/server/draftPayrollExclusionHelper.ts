export const PAYROLL_EXCLUSION_TYPES = [
  'LONG_ABSENCE',
  'UNPAID_LEAVE',
  'SALARY_HOLD',
] as const;

export type PayrollExclusionType = (typeof PAYROLL_EXCLUSION_TYPES)[number];

export const PAYROLL_EXCLUSION_TYPE_LABELS: Record<PayrollExclusionType, string> = {
  LONG_ABSENCE: 'Long Absence (Unpaid)',
  UNPAID_LEAVE: 'Approved Unpaid Leave (LWP)',
  SALARY_HOLD: 'Salary Hold — Pending HR',
};

export interface ExclusionPayloadInput {
  exclusionType?: unknown;
  reason?: unknown;
  deferLoans?: unknown;
}

export interface ValidatedExclusionPayload {
  exclusionType: PayrollExclusionType;
  reason: string;
  deferLoans: boolean;
}

export function validateExclusionPayload(
  input: ExclusionPayloadInput
): { ok: true; value: ValidatedExclusionPayload } | { ok: false; error: string } {
  const rawType =
    input.exclusionType === undefined || input.exclusionType === null || input.exclusionType === ''
      ? 'LONG_ABSENCE'
      : String(input.exclusionType).trim().toUpperCase();

  if (!PAYROLL_EXCLUSION_TYPES.includes(rawType as PayrollExclusionType)) {
    return {
      ok: false,
      error: `Invalid exclusionType. Allowed values: ${PAYROLL_EXCLUSION_TYPES.join(', ')}`,
    };
  }

  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < 3) {
    return {
      ok: false,
      error: 'Please enter a valid hold/exclusion reason (at least 3 characters).',
    };
  }
  if (reason.length > 500) {
    return {
      ok: false,
      error: 'Hold/exclusion reason must not exceed 500 characters.',
    };
  }

  const deferLoans = Boolean(input.deferLoans);

  return {
    ok: true,
    value: {
      exclusionType: rawType as PayrollExclusionType,
      reason,
      deferLoans,
    },
  };
}

export interface MinimalExclusionRecord {
  employeeId: string;
  status: string;
}

export function filterExcludedEmployees<T extends { id: string }>(
  employeesList: T[],
  exclusions: MinimalExclusionRecord[]
): { included: T[]; excludedIds: Set<string> } {
  const excludedIds = new Set(
    exclusions
      .filter((ex) => String(ex.status || '').toUpperCase() === 'ACTIVE')
      .map((ex) => ex.employeeId)
  );

  return {
    included: employeesList.filter((emp) => !excludedIds.has(emp.id)),
    excludedIds,
  };
}

export interface DraftEmployeeResultLike {
  employeeId: string;
  employeeCode?: string | null;
  totalEarnings?: string | number | null;
  allowancesTotal?: string | number | null;
  totalDeductions?: string | number | null;
  taxDeduction?: string | number | null;
  fuelAllowance?: string | number | null;
  loanDeduction?: string | number | null;
  eobiDeduction?: string | number | null;
  eobiEmployerAmount?: string | number | null;
  pessiEmployerAmount?: string | number | null;
  netSalary?: string | number | null;
  cashSalaryPayable?: string | number | null;
  bankTransferPayable?: string | number | null;
  isNegativeSalary?: boolean | null;
  exceptionFlags?: string | null;
  warningFlags?: string | null;
  calculationStatus?: string | null;
}

export interface RecomputedDraftBatchTotals {
  status: 'DRAFT_READY' | 'DRAFT_WITH_EXCEPTIONS';
  totalEmployees: number;
  totalGrossSalary: string;
  totalAllowances: string;
  totalDeductions: string;
  totalIncomeTax: string;
  totalFuelAllowance: string;
  totalLoanDeductions: string;
  totalEobiEmployee: string;
  totalEobiEmployer: string;
  totalPessiEmployer: string;
  totalNetSalary: string;
  totalCashPayable: string;
  totalBankPayable: string;
  exceptionsCount: number;
  exceptionsSummary: string;
}

function splitFlags(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function recomputeDraftBatchTotals(
  remainingResults: DraftEmployeeResultLike[],
  employeeCodeById?: Map<string, string>
): RecomputedDraftBatchTotals {
  let totalGross = 0;
  let totalAllowances = 0;
  let totalDeductions = 0;
  let totalIncomeTax = 0;
  let totalFuel = 0;
  let totalLoans = 0;
  let totalEobiEmp = 0;
  let totalEobiEmpr = 0;
  let totalPessiEmpr = 0;
  let totalNet = 0;
  let totalCash = 0;
  let totalBank = 0;
  let exceptionsCount = 0;
  const exceptionsSummary: Record<string, string[]> = {};

  for (const row of remainingResults) {
    totalGross += Number(row.totalEarnings || 0);
    totalAllowances += Number(row.allowancesTotal || 0);
    totalDeductions += Number(row.totalDeductions || 0);
    totalIncomeTax += Number(row.taxDeduction || 0);
    totalFuel += Number(row.fuelAllowance || 0);
    totalLoans += Number(row.loanDeduction || 0);
    totalEobiEmp += Number(row.eobiDeduction || 0);
    totalEobiEmpr += Number(row.eobiEmployerAmount || 0);
    totalPessiEmpr += Number(row.pessiEmployerAmount || 0);
    totalNet += Number(row.netSalary || 0);
    totalCash += Number(row.cashSalaryPayable || 0);
    totalBank += Number(row.bankTransferPayable || 0);

    const flags = [...splitFlags(row.exceptionFlags), ...splitFlags(row.warningFlags)];
    const isError = row.calculationStatus === 'ERROR';
    const isNeg = Number(row.netSalary || 0) < 0 || Boolean(row.isNegativeSalary);
    if (isNeg && !flags.includes('NEGATIVE_NET_SALARY')) {
      flags.push('NEGATIVE_NET_SALARY');
    }

    if (isError || flags.length > 0) {
      exceptionsCount++;
      const key = row.employeeCode || employeeCodeById?.get(row.employeeId) || row.employeeId;
      exceptionsSummary[key] = flags.length > 0 ? flags : ['CALCULATION_FAILURE'];
    }
  }

  return {
    status: exceptionsCount > 0 ? 'DRAFT_WITH_EXCEPTIONS' : 'DRAFT_READY',
    totalEmployees: remainingResults.length,
    totalGrossSalary: totalGross.toFixed(2),
    totalAllowances: totalAllowances.toFixed(2),
    totalDeductions: totalDeductions.toFixed(2),
    totalIncomeTax: totalIncomeTax.toFixed(2),
    totalFuelAllowance: totalFuel.toFixed(2),
    totalLoanDeductions: totalLoans.toFixed(2),
    totalEobiEmployee: totalEobiEmp.toFixed(2),
    totalEobiEmployer: totalEobiEmpr.toFixed(2),
    totalPessiEmployer: totalPessiEmpr.toFixed(2),
    totalNetSalary: totalNet.toFixed(2),
    totalCashPayable: totalCash.toFixed(2),
    totalBankPayable: totalBank.toFixed(2),
    exceptionsCount,
    exceptionsSummary: JSON.stringify(exceptionsSummary),
  };
}

export function checkPeriodAndBatchEditable(
  period: { status?: string | null; operationalStatus?: string | null; isLocked?: boolean | null },
  batch?: { status?: string | null } | null
): { ok: true } | { ok: false; error: string } {
  if (
    period.status === 'FINALIZED' ||
    period.status === 'PAID' ||
    period.status === 'CLOSED' ||
    period.operationalStatus === 'CLOSED'
  ) {
    return {
      ok: false,
      error: `Cannot modify payroll exclusions: Period is in locked status '${period.status}'.`,
    };
  }
  if (period.isLocked) {
    return {
      ok: false,
      error: 'Cannot modify payroll exclusions: Payroll period is locked.',
    };
  }
  if (batch && batch.status === 'POSTED') {
    return {
      ok: false,
      error: 'Cannot modify exclusions on an already POSTED draft batch. Reject period back to Draft first.',
    };
  }
  return { ok: true };
}
