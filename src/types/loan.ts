export type LoanSubView =
  | 'dashboard'
  | 'types'
  | 'policies'
  | 'applications'
  | 'approvals'
  | 'approved'
  | 'disbursement'
  | 'schedules'
  | 'deductions'
  | 'advances'
  | 'recoveries'
  | 'adjustments'
  | 'balances'
  | 'openingBalances'
  | 'settlement'
  | 'history'
  | 'reports'
  | 'settings';

export type InterestMethod = 'NO_INTEREST' | 'FLAT' | 'REDUCING_BALANCE';

export type LoanApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'DISBURSEMENT_PENDING'
  | 'DISBURSED';

export type EmployeeLoanStatus =
  | 'APPROVED'
  | 'DISBURSEMENT_PENDING'
  | 'ACTIVE'
  | 'SETTLED'
  | 'CLOSED'
  | 'DEFAULTED'
  | 'SUSPENDED';

export type ScheduleStatus =
  | 'SCHEDULED'
  | 'DUE'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERDUE'
  | 'WAIVED'
  | 'REVERSED'
  | 'CANCELLED';

export type AdvanceStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'DISBURSED'
  | 'RECOVERED'
  | 'PARTIALLY_RECOVERED'
  | 'REJECTED'
  | 'CANCELLED';

export interface LoanType {
  id: string;
  companyId: string;
  typeCode: string;
  typeName: string;
  description?: string | null;
  applicableCategories?: string[] | null;
  applicableGrades?: string[] | null;
  minServiceMonths: number;
  maxAmount?: string | number | null;
  maxSalaryMultiple: string | number;
  maxTenureMonths: number;
  minInstallmentAmount: string | number;
  interestApplicable: boolean;
  interestMethod: InterestMethod;
  interestRate: string | number;
  processingFeePct: string | number;
  processingFeeFlat: string | number;
  requiresGuarantor: boolean;
  requiresDocuments: boolean;
  approvalWorkflow: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  remarks?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface LoanPolicy {
  id: string;
  companyId: string;
  policyCode: string;
  policyName: string;
  description?: string | null;
  maxActiveLoansPerEmployee: number;
  minServiceMonths: number;
  maxDtiRatioPct: string | number;
  coolingPeriodMonths: number;
  allowEarlySettlement: boolean;
  earlySettlementRebatePct: string | number;
  requireClearanceOnSeparation: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isDefault: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt?: string | null;
}

export interface EligibilityCheckResult {
  eligible: boolean;
  calculatedMaxAllowedAmount: number;
  estimatedMonthlyInstallment: number;
  regularInstallmentAmount?: number;
  finalInstallmentAmount?: number;
  tenureMonths?: number;
  schedulePreview?: {
    installmentNumber: number;
    amount: number;
    isLast: boolean;
  }[];
  conditions: {
    ruleName: string;
    passed: boolean;
    message: string;
  }[];
}

export interface EligibilityResult {
  eligible: boolean;
  employeeId: string;
  employeeName: string;
  grossSalary: number;
  serviceMonths: number;
  activeLoansCount: number;
  currentTotalOutstanding: number;
  maxEligibleAmount: number;
  maxAllowedInstallment: number;
  rulesChecked: {
    ruleName: string;
    passed: boolean;
    detail: string;
  }[];
  failureReasons: string[];
}

export interface LoanApplication {
  id: string;
  companyId: string;
  applicationNumber: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  loanTypeId: string;
  loanTypeName?: string;
  typeName?: string;
  policyId?: string | null;
  requestedAmount: string | number;
  requestedTenureMonths: number;
  requestedInstallments?: number | null;
  preferredInstallmentAmount?: string | number | null;
  purpose: string;
  applicationDate: string;
  requiredDate?: string | null;
  currentGrossSalary?: string | number | null;
  currentNetSalary?: string | number | null;
  eligibilityCheckResult?: any | null;
  guarantorEmployeeId?: string | null;
  guarantorName?: string | null;
  guarantorConsentStatus: string;
  supportingDocuments?: any[] | null;
  remarks?: string | null;
  status: LoanApplicationStatus;
  currentApproverLevel: number;
  submittedAt: string;
  createdAt: string;
  updatedAt: string;
  approvals?: LoanApproval[];
}

export interface LoanDisbursement {
  id: string;
  companyId: string;
  disbursementNumber: string;
  loanId: string;
  loanNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  disbursementAmount: string | number;
  disbursementDate: string;
  paymentMethod: string;
  bankName?: string | null;
  accountNumber?: string | null;
  referenceNumber?: string | null;
  status: string;
  remarks?: string | null;
  createdAt: string;
}

export interface LoanApproval {
  id: string;
  applicationId: string;
  levelOrder: number;
  levelName: string;
  approverRole: string;
  approverUserId?: string | null;
  approverName?: string | null;
  action: 'PENDING' | 'APPROVED' | 'REJECTED' | 'RETURNED';
  comments?: string | null;
  actionDate?: string | null;
  createdAt: string;
}

export interface EmployeeLoan {
  id: string;
  companyId: string;
  loanNumber: string;
  applicationId?: string | null;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  loanTypeId: string;
  loanTypeName?: string;
  typeName?: string;
  approvedAmount: string | number;
  disbursedAmount: string | number;
  interestMethod: InterestMethod;
  interestRate: string | number;
  processingFee: string | number;
  totalPrincipal: string | number;
  totalInterest: string | number;
  totalCharges: string | number;
  totalPayable: string | number;
  totalRecovered: string | number;
  totalWaived: string | number;
  remainingPrincipal: string | number;
  remainingInterest: string | number;
  remainingCharges: string | number;
  outstandingBalance: string | number;
  tenureMonths: number;
  installmentAmount: string | number;
  totalInstallments: number;
  paidInstallments: number;
  remainingInstallments: number;
  disbursementDate?: string | null;
  disbursementMethod?: string | null;
  disbursementReference?: string | null;
  deductionStartMonth?: string | null;
  nextInstallmentDueDate?: string | null;
  nextInstallmentAmount?: string | number | null;
  overdueAmount: string | number;
  overdueInstallmentsCount: number;
  guarantorEmployeeId?: string | null;
  guarantorName?: string | null;
  guarantorRemarks?: string | null;
  settlementStatus?: string | null;
  settlementDate?: string | null;
  settlementAmount?: string | number | null;
  loanStatus: EmployeeLoanStatus;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  schedules?: LoanRepaymentSchedule[];
}

export interface LoanRepaymentSchedule {
  id: string;
  companyId?: string | null;
  loanId: string;
  loanNumber?: string;
  employeeName?: string;
  employeeCode?: string;
  installmentNumber: number;
  dueDate: string;
  dueMonth: string;
  principalAmount: string | number;
  interestAmount: string | number;
  chargesAmount: string | number;
  totalInstallmentAmount: string | number;
  totalInstallment?: string | number;
  paidPrincipal: string | number;
  paidInterest: string | number;
  paidCharges: string | number;
  totalPaidAmount: string | number;
  paidAmount?: string | number;
  outstandingAmount: string | number;
  status: ScheduleStatus;
  paymentDate?: string | null;
  payrollPeriodId?: string | null;
  payrollDeductionReference?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryAdvance {
  id: string;
  companyId: string;
  advanceNumber: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  requestedAmount: string | number;
  eligibleAmount?: string | number | null;
  approvedAmount?: string | number | null;
  disbursedAmount: string | number;
  applicationDate: string;
  disbursementDate?: string | null;
  recoveryMonth: string;
  salaryPeriodMonth?: string;
  recoveryMethod: 'NEXT_PAYROLL_FULL' | 'INSTALLMENTS' | 'MANUAL';
  installmentsCount: number;
  recoveredAmount: string | number;
  balanceAmount: string | number;
  reason: string;
  status: AdvanceStatus;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  payrollPeriodId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LoanRecovery {
  id: string;
  companyId: string;
  recoveryNumber: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  loanId?: string | null;
  loanNumber?: string | null;
  scheduleId?: string | null;
  salaryAdvanceId?: string | null;
  advanceNumber?: string | null;
  recoveryType: string;
  recoveryDate: string;
  payrollPeriodId?: string | null;
  payrollPeriodCode?: string | null;
  principalRecovered: string | number;
  interestRecovered: string | number;
  chargesRecovered: string | number;
  totalRecoveredAmount: string | number;
  recoveredAmount?: string | number;
  paymentReference?: string | null;
  remarks?: string | null;
  status: 'PENDING' | 'POSTED' | 'REVERSED';
  processedBy?: string | null;
  createdAt: string;
}

export interface LoanAdjustment {
  id: string;
  companyId: string;
  adjustmentNumber: string;
  loanId: string;
  loanNumber?: string;
  employeeName?: string;
  adjustmentType: string;
  amount: string | number;
  previousBalance: string | number;
  newBalance: string | number;
  reason: string;
  requestedBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  status: string;
  supportingDocumentUrl?: string | null;
  createdAt: string;
}

export interface LoanSettlement {
  id: string;
  companyId: string;
  settlementNumber: string;
  loanId: string;
  loanNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  settlementType: string;
  settlementDate: string;
  unpaidPrincipal: string | number;
  unpaidInterest: string | number;
  unpaidCharges: string | number;
  waiverDiscountAmount: string | number;
  rebateAmount?: string | number;
  waiverAmount?: string | number;
  netSettlementAmount: string | number;
  settlementAmount?: string | number;
  amountPaid: string | number;
  paymentMethod: string;
  paymentReference?: string | null;
  status: string;
  approvedBy?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface LoanSettings {
  id: string;
  companyId: string;
  loanNumberPrefix: string;
  advanceNumberPrefix: string;
  autoDeductInPayroll: boolean;
  allowEarlySettlement: boolean;
  notifyOnInstallmentDue: boolean;
  notifyDaysBeforeDue: number;
  blockSalaryProcessingIfDispute: boolean;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface OutstandingBalanceItem {
  loanId: string;
  loanNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  departmentName?: string;
  typeName: string;
  totalPrincipal: string | number;
  remainingPrincipal: string | number;
  outstandingBalance: string | number;
  remainingInstallments: number;
  totalInstallments: number;
  nextInstallmentAmount: string | number;
  overdueAmount: string | number;
}

export interface LoanApprovalPendingItem {
  approvalId: string;
  applicationId: string;
  applicationNumber: string;
  employeeName: string;
  employeeCode: string;
  departmentName?: string;
  typeName: string;
  requestedAmount: string | number;
  requestedTenureMonths: number;
  applicationDate: string;
  levelOrder: number;
  levelName: string;
  approverRole: string;
  supportingDocuments?: any;
}

export interface PayrollDeductionItem {
  scheduleId: string;
  loanId: string;
  loanNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  departmentName?: string;
  installmentNumber: number;
  dueDate: string;
  principalDeduction: string | number;
  interestDeduction: string | number;
  totalDeduction: string | number;
  deductionStatus: string;
}

export interface LoanDashboardStats {
  totalActiveLoans: number;
  totalOutstandingAmount: number;
  totalDisbursedAmount: number;
  totalRecoveredAmount: number;
  pendingApplicationsCount: number;
  pendingApprovalsCount: number;
  pendingDisbursementsCount: number;
  upcomingInstallmentsCount: number;
  upcomingInstallmentTotal: number;
  overdueInstallmentsCount: number;
  overdueAmount: number;
  activeSalaryAdvancesCount: number;
  advancesOutstandingAmount: number;
  settlementsThisMonth: number;
  byLoanType: {
    typeId: string;
    typeName: string;
    count: number;
    outstanding: number;
  }[];
  byDepartment: {
    departmentId: string;
    departmentName: string;
    count: number;
    outstanding: number;
  }[];
}

export interface LoanFiscalYearOpeningBalance {
  id: string;
  companyId: string;
  loanId: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  loanNumber?: string;
  loanTypeName?: string;
  fiscalYearId: string;
  fiscalYearCode?: string;
  fiscalYearName?: string;
  previousFiscalYearId?: string | null;
  previousFiscalYearCode?: string | null;
  originalLoanAmount: string | number;
  originalLoanDate?: string | null;
  originalDisbursementReference?: string | null;
  totalRecoveredPrior: string | number;
  openingOutstandingBalance: string | number;
  openingBalanceDate: string;
  monthlyInstallment: string | number;
  remainingInstallments: number;
  currentFyRecovered: string | number;
  closingOutstandingBalance: string | number;
  entryType: 'GO_LIVE_MIGRATION' | 'YEAR_END_CARRY_FORWARD' | 'HISTORICAL_REGISTRATION' | 'MANUAL_OPENING';
  carryForwardStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'CARRIED_FORWARD' | 'SETTLED';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  isVerified: boolean;
  discrepancyNote?: string | null;
  remarks?: string | null;
  supportingDocumentUrl?: string | null;
  enteredBy?: string | null;
  enteredByName?: string | null;
  enteredAt?: string | null;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface LoanLedgerEntry {
  id: string;
  transactionDate: string;
  eventType: 'ORIGINAL_DISBURSEMENT' | 'HISTORICAL_RECOVERY' | 'FY_OPENING_BALANCE' | 'PAYROLL_RECOVERY' | 'DIRECT_RECOVERY' | 'ADJUSTMENT' | 'SETTLEMENT';
  eventDescription: string;
  fiscalYearCode?: string;
  payrollPeriodCode?: string;
  referenceNumber?: string;
  debit: number; // increases loan balance (e.g. initial disbursement)
  credit: number; // decreases loan balance (e.g. recovery, waiver)
  runningOutstandingBalance: number;
  recordedBy?: string;
  remarks?: string;
}

export interface LoanLedgerSummary {
  loanId: string;
  loanNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  departmentName?: string;
  loanTypeName: string;
  originalLoanAmount: number;
  originalDisbursementDate?: string;
  historicalRecoveriesBeforeGoLive: number;
  fiscalYearOpeningBalance: number;
  openingFiscalYearCode?: string;
  currentFiscalYearRecoveries: number;
  totalLifetimeRecovered: number;
  currentOutstandingBalance: number;
  monthlyInstallment: number;
  remainingInstallments: number;
  loanStatus: string;
  ledgerEntries: LoanLedgerEntry[];
}

export type LoanAdjustmentRequestType =
  | 'INSTALLMENT_REVISION'
  | 'TEMPORARY_SUSPENSION'
  | 'ADDITIONAL_PAYMENT'
  | 'FULL_SETTLEMENT';

export type LoanAdjustmentStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CLARIFICATION_REQUESTED';

export interface LoanAdjustmentRequest {
  id: string;
  companyId: string;
  requestNumber: string;
  loanId: string;
  loanNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  requestType: LoanAdjustmentRequestType;
  initiatedBy: 'EMPLOYEE' | 'HR_FINANCE';
  requestedBy?: string | null;
  requestedByName?: string | null;
  reason: string;
  effectiveMonth?: string | null;
  effectiveDate?: string | null;
  currentInstallment?: number | null;
  proposedInstallment?: number | null;
  currentTenureMonths?: number | null;
  revisedTenureMonths?: number | null;
  suspensionStartMonth?: string | null;
  suspensionEndMonth?: string | null;
  suspensionMonths?: number | null;
  paymentAmount?: number | null;
  paymentMethod?: 'CASH' | 'BANK_TRANSFER' | 'ONLINE' | 'CHEQUE' | null;
  paymentReference?: string | null;
  supportingDocumentUrl?: string | null;
  currentOutstandingBalance?: number | null;
  newOutstandingBalance?: number | null;
  status: LoanAdjustmentStatus;
  approvalAction?: string | null;
  approvedBy?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  approverRemarks?: string | null;
  rejectionReason?: string | null;
  appliedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

