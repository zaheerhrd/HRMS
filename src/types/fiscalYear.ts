export type FiscalYearStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'CLOSING'
  | 'CLOSED'
  | 'REOPENED';

export type PeriodOperationalStatus = 'UPCOMING' | 'OPEN' | 'CLOSED';

export type MonthlyPeriodStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'INPUT_REVIEW'
  | 'PROCESSING'
  | 'CALCULATED'
  | 'REVIEW'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'FINALIZED'
  | 'PAID'
  | 'CLOSED'
  | 'REOPENED';

export type AttendancePeriodStatus = 'OPEN' | 'IN_REVIEW' | 'CLOSED';

export interface FiscalYear {
  id: string;
  companyId: string;
  companyName?: string;
  fiscalYearCode: string;
  fiscalYearName: string;
  startDate: string; // 'YYYY-MM-DD'
  endDate: string; // 'YYYY-MM-DD'
  numberOfPeriods: number;
  status: FiscalYearStatus;
  isCurrent: boolean;
  openedAt?: string;
  openedBy?: string;
  openedByName?: string;
  closedAt?: string | null;
  closedBy?: string | null;
  closedByName?: string | null;
  reopenedAt?: string | null;
  reopenedBy?: string | null;
  reopenedByName?: string | null;
  closingNotes?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
  // Computed counters
  totalPeriods?: number;
  closedPeriods?: number;
  openPeriods?: number;
  grossPayrollYtd?: string;
  netPayrollYtd?: string;
  taxDeductionsYtd?: string;
  eobiTotalYtd?: string;
  pessiTotalYtd?: string;
}

export interface MonthlyPeriod {
  id: string;
  companyId: string;
  fiscalYearId?: string | null;
  fiscalYearCode?: string | null;
  fiscalYearName?: string | null;
  periodCode?: string | null;
  sequenceNumber: number; // 1 to 12
  periodName: string;
  salaryMonth: string; // 'YYYY-MM'
  startDate: string;
  endDate: string;
  cutoffDate?: string | null;
  operationalStatus?: PeriodOperationalStatus;
  status: MonthlyPeriodStatus;
  attendanceStatus: AttendancePeriodStatus;
  isLocked: boolean;
  lockedAt?: string | null;
  lockedBy?: string | null;
  lockedByName?: string | null;
  totalEmployees: number;
  grossPayroll: string;
  totalDeductions: string;
  netPayroll: string;
  processingDate?: string | null;
  approvedDate?: string | null;
  finalizedDate?: string | null;
  paidDate?: string | null;
  closedDate?: string | null;
  reopenedDate?: string | null;
  reopenReason?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface YearEndChecklistItem {
  id: string;
  sequence: number;
  title: string;
  description: string;
  module: 'PERIODS' | 'ATTENDANCE' | 'PAYROLL' | 'STATUTORY' | 'LOANS' | 'AUDIT';
  status: 'COMPLETE' | 'PENDING' | 'WARNING';
  metric?: string;
  details?: string;
  isRequired: boolean;
}

export interface YearEndValidationReport {
  fiscalYearId: string;
  fiscalYearCode: string;
  fiscalYearName: string;
  companyId: string;
  allPassed: boolean;
  totalChecks: number;
  completedChecks: number;
  pendingChecks: number;
  items: YearEndChecklistItem[];
  generatedAt: string;
}

export interface FiscalYearReopenRequest {
  id: string;
  companyId: string;
  fiscalYearId: string;
  fiscalYearCode?: string;
  fiscalYearName?: string;
  payrollPeriodId?: string | null;
  periodName?: string | null;
  targetType: 'FISCAL_YEAR' | 'MONTHLY_PERIOD';
  reason: string;
  affectedModule: 'PAYROLL' | 'ATTENDANCE' | 'STATUTORY' | 'ALL';
  requestedBy: string;
  requestedByName?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED';
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  actionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PeriodClosingPreflight {
  periodId: string;
  periodName: string;
  sequenceNumber: number;
  salaryMonth: string;
  status: string;
  attendanceStatus: string;
  isLocked: boolean;
  canClose: boolean;
  sequentialEligible: boolean;
  sequentialError?: string | null;
  previousPeriod?: {
    sequenceNumber: number;
    periodName: string;
    status: string;
    isClosed: boolean;
  } | null;
  attendanceCheck: {
    status: string;
    isClosed: boolean;
    totalPunchDays?: number;
    description: string;
  };
  payrollCheck: {
    status: string;
    isCalculated: boolean;
    isApproved: boolean;
    totalEmployees: number;
    grossPayroll: string;
    netPayroll: string;
    description: string;
  };
  statutoryCheck: {
    eobiConfigured: boolean;
    pessiConfigured: boolean;
    taxDeductionsTotal: string;
    description: string;
  };
  paymentCheck?: {
    isFinalized: boolean;
    isPaid: boolean;
    paidEmployees: number;
    unpaidEmployees: number;
    description: string;
  };
  operationalStatus?: PeriodOperationalStatus;
  targetOperationalStatus?: PeriodOperationalStatus;
  attendanceRecordsCount?: number;
  nextPeriodToOpen?: {
    id: string;
    sequenceNumber: number;
    periodName: string;
    salaryMonth: string;
  } | null;
  isLastPeriodOfYear?: boolean;
  blockers: string[];
  warnings: string[];
}
