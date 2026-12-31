import { formatStatusLabel } from '../utils/uiLabels.ts';
import type { DraftPrecheckScopeOptions } from '../utils/payrollCalculationScope.ts';

export type PayrollSubView =
  | 'dashboard'
  | 'structures'
  | 'components'
  | 'salaries'
  | 'fuelAllowance'
  | 'revisions'
  | 'increments'
  | 'arrears'
  | 'overtime'
  | 'attendanceDeductions'
  | 'lwp'
  | 'loans'
  | 'bonuses'
  | 'incentives'
  | 'commissions'
  | 'tax'
  | 'eobi'
  | 'pessi'
  | 'periods'
  | 'draftPayroll'
  | 'processing'
  | 'review'
  | 'approval'
  | 'final'
  | 'slips'
  | 'bank'
  | 'cashDisbursement'
  | 'adjustments'
  | 'reports'
  | 'accounting'
  | 'settings';

export interface SalaryComponent {
  id: string;
  companyId: string;
  componentCode: string;
  componentName: string;
  componentType: 'EARNING' | 'DEDUCTION' | 'EMPLOYER_CONTRIBUTION' | 'REIMBURSEMENT';
  calculationMethod: 'FIXED' | 'PERCENTAGE' | 'FORMULA';
  percentageBasedOn?: string;
  defaultAmount?: string;
  defaultPercentage?: string;
  formulaRule?: string;
  isTaxable: boolean;
  isRecurring?: boolean;
  inGrossSalary: boolean;
  inNetSalary: boolean;
  inOtBase: boolean;
  inEobiBase: boolean;
  inPessiBase: boolean;
  isProratable: boolean;
  hasEmployerContribution?: boolean;
  employerContributionMethod?: 'PERCENTAGE' | 'FIXED' | 'FORMULA';
  employerContributionRate?: string;
  employerContributionAmount?: string;
  employerContributionBasedOn?: string;
  statutoryWageCeiling?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  status: string;
  remarks?: string;
}

export interface SalaryStructure {
  id: string;
  companyId?: string | null;
  structureCode: string;
  structureName: string;
  description?: string;
  gradeId?: string;
  gradeName?: string;
  status: string;
  components?: Array<{
    link: {
      id: string;
      calculationType: string;
      defaultValue: string;
      isMandatory: boolean;
      sortOrder: number;
    };
    component: SalaryComponent;
  }>;
}

export interface EmployeeCompensationRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  companyId: string;
  departmentName?: string;
  designationTitle?: string;
  salaryStructureId?: string;
  structureName?: string;
  basicSalary: string;
  grossSalary: string;
  currency: string;
  paymentFrequency: string;
  paymentMethod?: string;
  cashSalaryAllocation?: string;
  taxExemptCashAllocation?: string;
  isTaxExemptionApproved?: boolean;
  taxExemptionApprovalRef?: string;
  taxExemptionLegalBasis?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  isCurrent: boolean;
  isOvertimeEligible?: boolean;
  status: string;
  remarks?: string;
  components?: Array<{
    link: {
      id: string;
      amount: string;
      isProratable?: boolean | null;
      isActive: boolean;
    };
    component: SalaryComponent;
  }>;
}

export interface SalaryRevision {
  id: string;
  revisionNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  companyId: string;
  departmentName?: string;
  designationTitle?: string;
  previousBasic: string;
  newBasic: string;
  previousGross: string;
  newGross: string;
  previousCashAllocation?: string;
  newCashAllocation?: string;
  previousTaxExemptCash?: string;
  newTaxExemptCash?: string;
  isTaxExemptionApproved?: boolean;
  taxExemptionApprovalRef?: string;
  taxExemptionLegalBasis?: string;
  effectiveDate: string;
  revisionType: string;
  reason: string;
  status: string;
  remarks?: string;
  supportingDocumentUrl?: string;
  approvalDate?: string;
}

export interface IncrementRecord {
  id: string;
  incrementNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  companyId: string;
  departmentName?: string;
  designationTitle?: string;
  currentSalary: string;
  incrementAmount: string;
  incrementPercentage: string;
  revisedSalary: string;
  effectiveDate: string;
  reason: string;
  status: string;
  remarks?: string;
}

export interface PayrollArrear {
  id: string;
  arrearNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  companyId: string;
  departmentName?: string;
  arrearType: string;
  fromDate: string;
  toDate: string;
  previousAmount: string;
  revisedAmount: string;
  difference: string;
  arrearAmount: string;
  reason: string;
  status: string;
  remarks?: string;
}

export interface PayrollBonus {
  id: string;
  bonusCode: string;
  bonusName: string;
  bonusType: string;
  employeeCode: string;
  employeeName: string;
  calculationBasis: string;
  percentage?: string;
  amount: string;
  effectivePeriod?: string;
  reason?: string;
  status: string;
  remarks?: string;
}

export interface PayrollIncentive {
  id: string;
  incentiveNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  incentiveScheme: string;
  targetValue: string;
  achievementValue: string;
  incentiveAmount: string;
  status: string;
  remarks?: string;
}

export interface PayrollCommission {
  id: string;
  commissionNumber: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  commissionType: string;
  calculationBasis: string;
  salesReference?: string;
  commissionRate?: string;
  commissionAmount: string;
  period?: string;
  status: string;
  remarks?: string;
}

export type PeriodOperationalStatus = 'UPCOMING' | 'OPEN' | 'CLOSED';

export interface PayrollPeriod {
  id: string;
  companyId: string;
  fiscalYearId?: string | null;
  sequenceNumber?: number;
  periodCode?: string;
  periodName: string;
  salaryMonth: string;
  startDate: string;
  endDate: string;
  cutoffDate?: string;
  operationalStatus?: PeriodOperationalStatus;
  status: string;
  attendanceStatus?: string;
  isLocked?: boolean;
  lockedAt?: string | null;
  totalEmployees: number;
  grossPayroll: string;
  totalDeductions: string;
  netPayroll: string;
  processingDate?: string;
  approvedDate?: string;
  finalizedDate?: string;
  paidDate?: string;
  closedDate?: string;
  reopenedDate?: string;
  reopenReason?: string;
  remarks?: string;
}

export interface PayrollEmployeeResult {
  id: string;
  payrollPeriodId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationTitle: string;
  totalDays: number;
  workingDays: number;
  workedDays: string;
  paidLeaves: string;
  lwpDays: string;
  absentDays: string;
  basicSalary: string;
  allowancesTotal: string;
  hraAllowance?: string;
  medicalAllowance?: string;
  conveyanceAllowance?: string;
  utilityAllowance?: string;
  specialAllowance?: string;
  otherAllowances?: string;
  fuelAllowance?: string;
  grossSalary: string;
  allowancesBreakdown?: Array<{
    code: string;
    name: string;
    amount: number;
    explanation?: string;
  }>;
  overtimeNormalHours: string;
  overtimeRestHours: string;
  overtimeHolidayHours: string;
  overtimeAmount: string;
  bonusAmount: string;
  incentiveAmount: string;
  commissionAmount: string;
  arrearsAmount: string;
  otherEarnings: string;
  totalEarnings: string;
  attendanceDeduction: string;
  lwpDeduction: string;
  loanDeduction: string;
  taxDeduction: string;
  eobiDeduction: string;
  pessiDeduction: string;
  otherDeductions: string;
  totalDeductions: string;
  netSalary: string;
  taxableIncomeBeforeExemption?: string;
  approvedTaxExemptAmount?: string;
  finalTaxableIncome?: string;
  cashSalaryAllocation?: string;
  cashSalaryPayable?: string;
  bankTransferPayable?: string;
  paymentMethod?: string;
  totalSalaryPaid?: string;
  paymentReconciliationStatus?: string;
  cashPaymentStatus?: string;
  bankPaymentStatus?: string;
  taxExemptionAudit?: string;
  eobiEmployerAmount: string;
  pessiEmployerAmount: string;
  totalEmployerCost: string;
  calculationStatus: string;
  finalizedStatus: string;
  paymentStatus: string;
  isNegativeSalary: boolean;
  exceptionFlags?: string;
  calculatedAt: string;
  remarks?: string;
  components?: PayrollComponentResult[];
}

export interface PayrollComponentResult {
  id: string;
  componentCode: string;
  componentName: string;
  componentType: 'EARNING' | 'DEDUCTION' | 'EMPLOYER_CONTRIBUTION';
  calculationBasis?: string;
  quantity: string;
  rate: string;
  amount: string;
  sourceModule: string;
  calculationExplanation?: string;
}

export interface SalarySlip {
  id: string;
  slipNumber: string;
  payrollPeriodId: string;
  periodName: string;
  salaryMonth: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationTitle: string;
  issueDate: string;
  grossEarnings: string;
  totalDeductions: string;
  netSalary: string;
  taxableIncome?: string;
  taxExemptAmount?: string;
  cashPayment?: string;
  bankTransferPayment?: string;
  totalSalaryPaid?: string;
  paymentMethod?: string;
  isPublished: boolean;
  publishedAt?: string;
}

export interface CashDisbursementBatch {
  id: string;
  batchNumber: string;
  companyId: string;
  payrollPeriodId: string;
  periodName?: string;
  salaryMonth?: string;
  cashierName?: string;
  disbursementLocation?: string;
  totalEmployees: number;
  totalCashAmount: string;
  status: string;
  generatedAt?: string;
  disbursedAt?: string;
  remarks?: string;
}

export interface CashDisbursementItem {
  id: string;
  batchId: string;
  employeeId: string;
  payrollEmployeeResultId?: string;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  netSalary: string;
  cashAllocatedAmount: string;
  bankTransferAmount: string;
  paymentReference?: string;
  recipientSignatureAcknowledged: boolean;
  recipientCnic?: string;
  status: string;
  disbursedAt?: string;
  remarks?: string;
}

export interface BankSalaryBatch {
  id: string;
  batchNumber: string;
  companyId: string;
  payrollPeriodId: string;
  periodName: string;
  salaryMonth: string;
  bankName: string;
  companyAccountNumber?: string;
  totalEmployees: number;
  totalNetAmount: string;
  status: string;
  formatType: string;
  generatedAt?: string;
  disbursedAt?: string;
}

export interface PayrollAdjustment {
  id: string;
  adjustmentNumber: string;
  employeeId: string;
  payrollPeriodId?: string;
  employeeCode: string;
  employeeName: string;
  periodName: string;
  componentId?: string | null;
  componentName?: string | null;
  componentCode?: string | null;
  adjustmentType: 'EARNING' | 'DEDUCTION';
  amount: string;
  reason: string;
  status: string;
}

export interface PayrollSettingsData {
  id: string;
  companyId: string;
  lwpDeductionFormula: 'CALENDAR_DAYS' | 'FIXED_30_DAYS' | 'WORKING_DAYS';
  missingAttendancePolicy?: 'ASSUME_PRESENT_WITH_WARNING' | 'ZERO_PAY_ON_MISSING_ATTENDANCE';
  overtimeNormalMultiplier: string;
  overtimeRestDayMultiplier: string;
  overtimeHolidayMultiplier: string;
  overtimeBaseComponent: 'BASIC_ONLY' | 'GROSS_SALARY';
  lateDeductionGraceCount: number;
  lateDeductionFractionOfDay: string;
  currencySymbol: string;
  currencyCode: string;
  enableEobi: boolean;
  enablePessi: boolean;
  enableIncomeTax: boolean;
  exemptCashSalaryFromIncomeTax?: boolean;
}

export interface FuelAllowanceSettingsData {
  id: string;
  companyId: string;
  defaultFuelType: string;
  roundingRule: 'NEAREST_WHOLE_RUPEE' | 'TWO_DECIMALS' | 'CEIL' | 'FLOOR';
  prorationBasis: string;
  includeApprovedLeaveInPayableDays: boolean;
  includeWeeklyOffsInPayableDays: boolean;
  includeHolidaysInPayableDays: boolean;
  autoIncludeInPayroll: boolean;
  requireApprovalForRate: boolean;
  requireApprovalForAllocation: boolean;
  remarks?: string;
}

export interface EmployeeFuelAllocation {
  id: string;
  companyId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationTitle?: string;
  fuelType: string;
  allocatedLitres: string;
  effectiveFrom: string;
  effectiveTo?: string;
  isCurrent: boolean;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  remarks?: string;
  createdAt: string;
}

export interface MonthlyFuelRate {
  id: string;
  companyId: string;
  payrollPeriodId?: string;
  periodName?: string;
  salaryMonth: string;
  fuelType: string;
  ratePerLitre: string;
  effectiveDate: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'ARCHIVED';
  remarks?: string;
  createdAt: string;
}

export interface FuelCalculationRecord {
  id: string;
  companyId: string;
  payrollPeriodId: string;
  periodName?: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationTitle?: string;
  fuelAllocationId?: string;
  fuelRateId?: string;
  salaryMonth: string;
  fuelType: string;
  allocatedLitres: string;
  ratePerLitre: string;
  fullMonthlyAllowance: string;
  calendarDays: number;
  eligiblePayableDays: string;
  absentDaysDeducted: string;
  unroundedPayableAllowance: string;
  finalPayableAllowance: string;
  adjustmentAmount: string;
  adjustmentRemarks?: string;
  calculationStatus: 'CALCULATED' | 'FLAGGED_FOR_REVIEW' | 'VERIFIED' | 'FINALIZED';
  flagReason?: string;
  isIncludedInPayroll: boolean;
  calculatedAt: string;
  remarks?: string;
}

export type DraftBatchStatus =
  | 'DRAFT_CALCULATING'
  | 'DRAFT_READY'
  | 'DRAFT_WITH_EXCEPTIONS'
  | 'DRAFT_DISCARDED'
  | 'POSTED';

export interface DraftPayrollBatch {
  id: string;
  companyId: string;
  payrollPeriodId: string;
  periodName?: string;
  salaryMonth?: string;
  fiscalYearId?: string;
  fiscalYearCode?: string;
  batchNumber: string;
  calculationVersion: number;
  status: DraftBatchStatus;
  isCurrent: boolean;
  isStale: boolean;
  staleReason?: string | null;
  inputSnapshotHash?: string | null;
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
  exceptionsSummary?: any;
  verificationNotes?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt: string;
  completedAt?: string | null;
  discardedBy?: string | null;
  discardedByName?: string | null;
  discardedAt?: string | null;
  discardReason?: string | null;
  postedBy?: string | null;
  postedByName?: string | null;
  postedAt?: string | null;
  updatedAt: string;
  scopeMetadata?: {
    scopeMode?: string;
    scopeLabel?: string;
    isPartialBatch?: boolean;
    eligibleCount?: number;
    lastRecalculatedCount?: number;
  } | null;
}

export interface DraftPayrollEmployeeResult {
  id: string;
  draftBatchId: string;
  payrollPeriodId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationTitle?: string;
  paymentMethod?: string;
  companyId: string;
  departmentId?: string | null;
  designationId?: string | null;
  totalDays: number;
  workingDays: number;
  workedDays: string;
  paidLeaves: string;
  lwpDays: string;
  absentDays: string;
  basicSalary: string;
  allowancesTotal: string;
  hraAllowance?: string;
  medicalAllowance?: string;
  conveyanceAllowance?: string;
  utilityAllowance?: string;
  specialAllowance?: string;
  otherAllowances?: string;
  grossSalary: string;
  fuelAllowance: string;
  allowancesBreakdown?: Array<{
    code: string;
    name: string;
    amount: number;
    explanation?: string;
  }>;
  overtimeNormalHours: string;
  overtimeRestHours: string;
  overtimeHolidayHours: string;
  overtimeAmount: string;
  bonusAmount: string;
  incentiveAmount: string;
  commissionAmount: string;
  arrearsAmount: string;
  otherEarnings: string;
  totalEarnings: string;
  attendanceDeduction: string;
  lwpDeduction: string;
  loanDeduction: string;
  taxDeduction: string;
  eobiDeduction: string;
  pessiDeduction: string;
  otherDeductions: string;
  totalDeductions: string;
  netSalary: string;
  cashSalaryAllocation: string;
  cashSalaryPayable: string;
  bankTransferPayable: string;
  taxableIncomeBeforeExemption: string;
  approvedTaxExemptAmount: string;
  finalTaxableIncome: string;
  eobiEmployerAmount: string;
  pessiEmployerAmount: string;
  totalEmployerCost: string;
  isNegativeSalary: boolean;
  exceptionFlags?: string | null;
  warningFlags?: string | null;
  calculationStatus: string;
  calculatedAt: string;
  previousGrossSalary?: string | null;
  previousNetSalary?: string | null;
  grossVariancePercent?: number | null;
  netVariancePercent?: number | null;
  anomalies?: string[];
  components?: DraftPayrollComponentResult[];
}

export interface DraftPayrollComponentResult {
  id: string;
  draftEmployeeResultId: string;
  draftBatchId: string;
  employeeId: string;
  componentId?: string | null;
  componentCode: string;
  componentName: string;
  componentType: 'EARNING' | 'DEDUCTION' | 'EMPLOYER_CONTRIBUTION';
  calculationBasis?: string | null;
  quantity: string;
  rate: string;
  amount: string;
  sourceModule: string;
  sourceRecordId?: string | null;
  calculationExplanation?: string | null;
  createdAt: string;
}

export type PayrollExclusionType = 'LONG_ABSENCE' | 'UNPAID_LEAVE' | 'SALARY_HOLD';

export interface PayrollPeriodExclusion {
  id: string;
  companyId: string;
  payrollPeriodId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string | null;
  designationTitle?: string | null;
  exclusionType: PayrollExclusionType | string;
  reason: string;
  deferLoans: boolean;
  status: 'ACTIVE' | 'RELEASED' | string;
  excludedBy?: string | null;
  excludedByName?: string | null;
  excludedAt: string;
  releasedBy?: string | null;
  releasedAt?: string | null;
}

export interface DraftPrecheckResult {
  period: {
    id: string;
    periodName: string;
    salaryMonth: string;
    startDate: string;
    endDate: string;
    status: string;
    attendanceStatus: string;
    isLocked: boolean;
  };
  fiscalYear?: {
    id: string;
    fiscalYearCode: string;
    fiscalYearName: string;
    status: string;
  } | null;
  employeeCount: number;
  heldEmployeesCount?: number;
  heldEmployees?: PayrollPeriodExclusion[];
  attendanceReadyCount: number;
  attendanceMissingCount: number;
  structuresConfiguredCount: number;
  structuresMissingCount: number;
  fuelAllocatedCount: number;
  fuelRateConfigured: boolean;
  activeFuelRate?: string | null;
  activeLoansCount: number;
  activeSuspensionsCount: number;
  taxRulesConfigured: boolean;
  eobiConfigured: boolean;
  pessiConfigured: boolean;
  criticalBlockers: string[];
  warnings: string[];
  canProceedWithCalculation: boolean;
  hasActiveDraft?: boolean;
  activeDraftBatchNumber?: string | null;
  activeDraftEmployeeCount?: number;
  scopeOptions?: DraftPrecheckScopeOptions;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function sortPayrollPeriodsChronologically(periods: PayrollPeriod[]): PayrollPeriod[] {
  return [...periods].sort((a, b) => (a.salaryMonth || '').localeCompare(b.salaryMonth || ''));
}

export function formatPayrollPeriodLabel(period: PayrollPeriod): string {
  const ym = period.salaryMonth || '';
  const match = ym.match(/^(\d{4})-(\d{2})$/);
  let monthLabel = period.periodName || ym;
  if (match) {
    const year = match[1];
    const mIdx = parseInt(match[2], 10) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      monthLabel = `${MONTH_NAMES[mIdx]} ${year}`;
    }
  }
  return period.status ? `${monthLabel} — ${formatStatusLabel(period.status)}` : monthLabel;
}

export function selectDefaultPayrollPeriod(
  periods: PayrollPeriod[],
  preferredId?: string
): PayrollPeriod | undefined {
  if (!periods || periods.length === 0) return undefined;
  if (preferredId) {
    const matched = periods.find((p) => p.id === preferredId);
    if (matched) return matched;
  }

  // 1. Prioritize currently operational active OPEN period (e.g. Month currently in progress or review)
  const operationalOpen = periods.find((p) => p.operationalStatus === 'OPEN');
  if (operationalOpen) return operationalOpen;

  // 2. Next, check for the earliest unclosed period
  const firstUnclosed = periods.find((p) => p.status !== 'CLOSED');
  if (firstUnclosed) return firstUnclosed;

  const nonFinalized = periods.find(
    (p) => p.status !== 'FINALIZED' && p.status !== 'CLOSED'
  );
  if (nonFinalized) return nonFinalized;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const upToNow = [...periods]
    .filter((p) => (p.salaryMonth || '') <= currentMonth)
    .sort((a, b) => (b.salaryMonth || '').localeCompare(a.salaryMonth || ''));
  if (upToNow.length > 0) return upToNow[0];

  return periods[0];
}
