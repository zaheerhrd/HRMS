export interface SettlementDraftValues {
  basicSalary: number;
  grossSalary: number;
  payableDays: number;
  salaryPayableUpToLwd: number;
  leaveEncashmentDays: number;
  leaveEncashmentAmount: number;
  overtimePayable: number;
  gratuityAmount: number;
  noticePayableByCompany: number;
  loanOutstandingBalance: number;
  salaryAdvanceBalance: number;
  noticeShortfallRecovery: number;
  assetDamageRecovery: number;
  unpaidAbsenceDeduction: number;
  taxDeductions: number;
  totalPayables: number;
  totalDeductions: number;
  netPayable: number;
  remarks?: string;
}

export interface SettlementInputBody {
  basicSalary?: number | string | null;
  grossSalary?: number | string | null;
  payableDays?: number | string | null;
  salaryPayableUpToLwd?: number | string | null;
  salaryPayableAmount?: number | string | null;
  leaveEncashmentDays?: number | string | null;
  leaveEncashmentAmount?: number | string | null;
  overtimePayable?: number | string | null;
  overtimeAmount?: number | string | null;
  gratuityAmount?: number | string | null;
  bonusGratuityAmount?: number | string | null;
  noticePayableByCompany?: number | string | null;
  noticePayableAmount?: number | string | null;
  loanOutstandingBalance?: number | string | null;
  outstandingLoanDeduction?: number | string | null;
  salaryAdvanceBalance?: number | string | null;
  salaryAdvanceDeduction?: number | string | null;
  noticeShortfallRecovery?: number | string | null;
  assetDamageRecovery?: number | string | null;
  unpaidAbsenceDeduction?: number | string | null;
  taxDeductions?: number | string | null;
  taxDeduction?: number | string | null;
  status?: string | null;
  remarks?: string | null;
}

const VALID_SETTLEMENT_STATUSES = new Set([
  'DRAFT',
  'VERIFIED_BY_HR',
  'APPROVAL_PENDING',
  'APPROVED',
  'PAYMENT_PROCESSED',
  'DISCARDED',
]);

export function toMoneyNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.round(parsed * 100) / 100;
}

export function normalizeSettlementCalculations(input: SettlementInputBody): {
  basicSalary: number;
  grossSalary: number;
  payableDays: number;
  salaryPayableAmount: number;
  leaveEncashmentDays: number;
  leaveEncashmentRate: number;
  leaveEncashmentAmount: number;
  overtimeAmount: number;
  bonusGratuityAmount: number;
  noticePayableAmount: number;
  totalPayablesAmount: number;
  outstandingLoanDeduction: number;
  salaryAdvanceDeduction: number;
  noticeShortfallRecovery: number;
  assetDamageRecovery: number;
  unpaidAbsenceDeduction: number;
  taxDeduction: number;
  totalDeductionsAmount: number;
  netSettlementAmount: number;
  status: string;
} {
  const grossSalary = Math.max(0, toMoneyNumber(input.grossSalary));
  const basicSalary = Math.max(0, toMoneyNumber(input.basicSalary, grossSalary * 0.6));
  const payableDays = Math.max(0, Math.min(31, Math.round(toMoneyNumber(input.payableDays, 0))));

  const salaryPayableAmount = Math.max(
    0,
    toMoneyNumber(input.salaryPayableUpToLwd ?? input.salaryPayableAmount)
  );
  const leaveEncashmentDays = Math.max(0, toMoneyNumber(input.leaveEncashmentDays));
  const leaveEncashmentAmount = Math.max(0, toMoneyNumber(input.leaveEncashmentAmount));
  const leaveEncashmentRate =
    leaveEncashmentDays > 0
      ? Math.round((leaveEncashmentAmount / leaveEncashmentDays) * 100) / 100
      : grossSalary > 0
      ? Math.round((grossSalary / 30) * 100) / 100
      : 0;

  const overtimeAmount = Math.max(
    0,
    toMoneyNumber(input.overtimePayable ?? input.overtimeAmount)
  );
  const bonusGratuityAmount = Math.max(
    0,
    toMoneyNumber(input.gratuityAmount ?? input.bonusGratuityAmount)
  );
  const noticePayableAmount = Math.max(
    0,
    toMoneyNumber(input.noticePayableByCompany ?? input.noticePayableAmount)
  );

  const outstandingLoanDeduction = Math.max(
    0,
    toMoneyNumber(input.loanOutstandingBalance ?? input.outstandingLoanDeduction)
  );
  const salaryAdvanceDeduction = Math.max(
    0,
    toMoneyNumber(input.salaryAdvanceBalance ?? input.salaryAdvanceDeduction)
  );
  const noticeShortfallRecovery = Math.max(0, toMoneyNumber(input.noticeShortfallRecovery));
  const assetDamageRecovery = Math.max(0, toMoneyNumber(input.assetDamageRecovery));
  const unpaidAbsenceDeduction = Math.max(0, toMoneyNumber(input.unpaidAbsenceDeduction));
  const taxDeduction = Math.max(0, toMoneyNumber(input.taxDeductions ?? input.taxDeduction));

  const totalPayablesAmount =
    Math.round(
      (salaryPayableAmount +
        leaveEncashmentAmount +
        overtimeAmount +
        bonusGratuityAmount +
        noticePayableAmount) *
        100
    ) / 100;

  const totalDeductionsAmount =
    Math.round(
      (outstandingLoanDeduction +
        salaryAdvanceDeduction +
        noticeShortfallRecovery +
        assetDamageRecovery +
        unpaidAbsenceDeduction +
        taxDeduction) *
        100
    ) / 100;

  const netSettlementAmount =
    Math.round((totalPayablesAmount - totalDeductionsAmount) * 100) / 100;

  const requestedStatus = String(input.status || 'DRAFT').toUpperCase();
  const status = VALID_SETTLEMENT_STATUSES.has(requestedStatus) ? requestedStatus : 'DRAFT';

  return {
    basicSalary,
    grossSalary,
    payableDays,
    salaryPayableAmount,
    leaveEncashmentDays,
    leaveEncashmentRate,
    leaveEncashmentAmount,
    overtimeAmount,
    bonusGratuityAmount,
    noticePayableAmount,
    totalPayablesAmount,
    outstandingLoanDeduction,
    salaryAdvanceDeduction,
    noticeShortfallRecovery,
    assetDamageRecovery,
    unpaidAbsenceDeduction,
    taxDeduction,
    totalDeductionsAmount,
    netSettlementAmount,
    status,
  };
}

export function buildSettlementDraftFromRecord(record: Record<string, any>): SettlementDraftValues {
  const normalized = normalizeSettlementCalculations({
    basicSalary: record.basicSalaryRate ?? record.basicSalary,
    grossSalary: record.grossSalaryRate ?? record.grossSalary,
    payableDays: record.payableDays,
    salaryPayableAmount: record.salaryPayableAmount ?? record.salaryPayableUpToLwd,
    leaveEncashmentDays: record.leaveEncashmentDays,
    leaveEncashmentAmount: record.leaveEncashmentAmount,
    overtimeAmount: record.overtimeAmount ?? record.overtimePayable,
    bonusGratuityAmount: record.bonusGratuityAmount ?? record.gratuityAmount,
    noticePayableAmount: record.noticePayableAmount ?? record.noticePayableByCompany,
    outstandingLoanDeduction: record.outstandingLoanDeduction ?? record.loanOutstandingBalance,
    salaryAdvanceDeduction: record.salaryAdvanceDeduction ?? record.salaryAdvanceBalance,
    noticeShortfallRecovery: record.noticeShortfallRecovery,
    assetDamageRecovery: record.assetDamageRecovery,
    unpaidAbsenceDeduction: record.unpaidAbsenceDeduction,
    taxDeduction: record.taxDeduction ?? record.taxDeductions,
    status: record.status,
  });

  return {
    basicSalary: normalized.basicSalary,
    grossSalary: normalized.grossSalary,
    payableDays: normalized.payableDays,
    salaryPayableUpToLwd: normalized.salaryPayableAmount,
    leaveEncashmentDays: normalized.leaveEncashmentDays,
    leaveEncashmentAmount: normalized.leaveEncashmentAmount,
    overtimePayable: normalized.overtimeAmount,
    gratuityAmount: normalized.bonusGratuityAmount,
    noticePayableByCompany: normalized.noticePayableAmount,
    loanOutstandingBalance: normalized.outstandingLoanDeduction,
    salaryAdvanceBalance: normalized.salaryAdvanceDeduction,
    noticeShortfallRecovery: normalized.noticeShortfallRecovery,
    assetDamageRecovery: normalized.assetDamageRecovery,
    unpaidAbsenceDeduction: normalized.unpaidAbsenceDeduction,
    taxDeductions: normalized.taxDeduction,
    totalPayables: normalized.totalPayablesAmount,
    totalDeductions: normalized.totalDeductionsAmount,
    netPayable: normalized.netSettlementAmount,
    remarks: typeof record.remarks === 'string' ? record.remarks : undefined,
  };
}
