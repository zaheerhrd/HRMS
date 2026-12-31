export type LeaveUnitType = 'DAYS' | 'HOURS' | 'HALF_DAY';
export type PaidOrUnpaid = 'PAID' | 'UNPAID';
export type HalfDayType = 'NONE' | 'FIRST_HALF' | 'SECOND_HALF';
export type LeaveCycleType = 'CALENDAR_YEAR' | 'FISCAL_YEAR';
export type LeaveApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'WITHDRAWN';

export type TransactionType =
  | 'OPENING'
  | 'ACCRUAL'
  | 'CARRY_FORWARD'
  | 'LEAVE_USED'
  | 'ADJUSTMENT_CREDIT'
  | 'ADJUSTMENT_DEBIT'
  | 'ENCASHMENT'
  | 'EXPIRY'
  | 'REVERSAL'
  | 'CORRECTION';

export interface LeaveYear {
  id: string;
  companyId: string;
  locationId?: string | null;
  yearCode: string;
  yearName: string;
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'CLOSED' | 'PROCESSING';
  isCurrent: boolean;
  closedAt?: string | null;
  closedBy?: string | null;
  closingRemarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveType {
  id: string;
  companyId: string | null;
  companyName?: string | null;
  leaveCode: string;
  leaveName: string;
  description?: string | null;
  paidOrUnpaid: PaidOrUnpaid;
  unitType: LeaveUnitType;
  annualQuota: string | number;
  halfDayAllowed: boolean;
  hourlyLeaveAllowed: boolean;
  attachmentRequired: boolean;
  medicalDocumentRequired: boolean;
  approvalRequired: boolean;
  encashable: boolean;
  carryForwardAllowed: boolean;
  maximumCarryForward: string | number;
  minimumNoticeDays: number;
  maximumDaysPerApplication: string | number;
  applicableGender: 'ALL' | 'MALE' | 'FEMALE' | 'OTHER';
  applicableEmployeeCategoryId?: string | null;
  applicableEmploymentTypeId?: string | null;
  applicableLocationId?: string | null;
  allowNegativeBalance: boolean;
  negativeBalanceLimit: string | number;
  colorCode: string;
  active: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeavePolicy {
  id: string;
  companyId: string | null;
  companyName?: string | null;
  leaveTypeId: string;
  policyCode: string;
  policyName: string;
  locationId?: string | null;
  employeeCategoryId?: string | null;
  employmentTypeId?: string | null;
  departmentId?: string | null;
  genderApplicability: string;
  minServiceMonths: number;
  entitlementAmount: string | number;
  entitlementFrequency: 'ANNUAL' | 'MONTHLY' | 'QUARTERLY' | 'ONCE_IN_SERVICE';
  accrualFrequency: 'ANNUAL_FRONT_LOAD' | 'MONTHLY' | 'DAILY' | 'PRORATED_JOINING';
  accrualStartRule: 'IMMEDIATE' | 'AFTER_PROBATION' | 'AFTER_CONFIRMATION' | 'SERVICE_COMPLETION';
  accrualMethod: 'EQUAL_MONTHLY' | 'FRONT_LOADED' | 'TENURE_TIERED';
  carryForwardRule: 'NONE' | 'CAPPED_DAYS' | 'PERCENTAGE' | 'UNLIMITED';
  maxCarryForwardDays: string | number;
  encashmentRule: 'NOT_ALLOWED' | 'AT_YEAR_END' | 'ON_SEPARATION' | 'ANYTIME_MIN_BALANCE';
  minBalanceForEncashment: string | number;
  maxEncashmentDays: string | number;
  maximumBalance: string | number;
  minimumNoticeDays: number;
  documentationRequirement: 'NONE' | 'BEYOND_X_DAYS' | 'MANDATORY';
  documentationMinDays: number;
  approvalWorkflowId?: string | null;
  sandwichRuleEnabled?: boolean;
  sandwichRuleScope?: 'BOTH' | 'WEEKLY_OFF_ONLY' | 'HOLIDAY_ONLY';
  sandwichCountingMode?: 'BETWEEN_LEAVE_DAYS' | 'ALL_IN_RANGE';
  active: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  remarks?: string | null;
  leaveType?: LeaveType;
}

export interface LeaveEntitlement {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leavePolicyId?: string | null;
  leaveYearId: string;
  entitledDays: string | number;
  openingBalance: string | number;
  carriedForward: string | number;
  accrued: string | number;
  adjustment: string | number;
  consumed: string | number;
  pendingApproval: string | number;
  encashed: string | number;
  expired: string | number;
  closingBalance: string | number;
  status: 'ACTIVE' | 'LOCKED' | 'CLOSED';
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  // Computed / joined fields
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  leaveTypeName?: string;
  leaveTypeCode?: string;
  leaveYearCode?: string;
  leaveYearName?: string;
  leaveYearStartDate?: string;
  leaveYearEndDate?: string;
  colorCode?: string;
  availableBalance?: number;
  availableAfterPending?: number;
}

export interface LeaveTransaction {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveYearId: string;
  transactionDate: string;
  transactionType: TransactionType;
  quantity: string | number;
  balanceBefore?: string | number | null;
  balanceAfter?: string | number | null;
  referenceType?: string | null;
  referenceId?: string | null;
  remarks?: string | null;
  createdBy?: string | null;
  createdAt: string;
  // Joined
  employeeName?: string;
  employeeCode?: string;
  leaveTypeName?: string;
  leaveTypeCode?: string;
  createdByName?: string;
}

export interface LeaveApplicationDay {
  id: string;
  applicationId: string;
  leaveDate: string;
  dayType:
    | 'FULL_DAY'
    | 'HALF_DAY_FIRST'
    | 'HALF_DAY_SECOND'
    | 'HOURLY'
    | 'HOLIDAY'
    | 'WEEKLY_OFF'
    | 'SANDWICH_HOLIDAY'
    | 'SANDWICH_WEEKLY_OFF'
    | 'NON_WORKING';
  leaveUnits: string | number;
  hours?: string | number;
  isCounted: boolean;
  holidayOrOffReason?: string | null;
}

export interface LeaveApplication {
  id: string;
  applicationNumber: string;
  employeeId: string;
  leaveTypeId: string;
  leaveYearId: string;
  leavePolicyId?: string | null;
  fromDate: string;
  toDate: string;
  totalCalendarDays: number;
  workingDaysDeducted: string | number;
  requestedHours?: string | number;
  isHalfDay: boolean;
  halfDayType: HalfDayType;
  isHourly: boolean;
  startTime?: string | null;
  endTime?: string | null;
  reason: string;
  contactDuringLeave?: string | null;
  addressDuringLeave?: string | null;
  supportingDocumentUrl?: string | null;
  supportingDocumentName?: string | null;
  status: LeaveApplicationStatus;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  currentLevelOrder: number;
  totalApprovalLevels: number;
  cancellationStatus: 'NONE' | 'REQUESTED' | 'APPROVED' | 'REJECTED';
  cancellationReason?: string | null;
  cancellationDate?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalRemarks?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  submittedAt: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  leaveTypeName?: string;
  leaveTypeCode?: string;
  colorCode?: string;
  days?: LeaveApplicationDay[];
  history?: LeaveApprovalHistoryItem[];
}

export interface LeaveApprovalHistoryItem {
  id: string;
  applicationId: string;
  approverId?: string | null;
  levelOrder: number;
  levelName: string;
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'CANCELLATION_APPROVED' | 'WITHDRAWN';
  comments?: string | null;
  previousStatus?: string | null;
  newStatus?: string | null;
  actionDate: string;
  approverName?: string;
}

export interface LeaveAdjustment {
  id: string;
  adjustmentNumber: string;
  employeeId: string;
  leaveTypeId: string;
  leaveYearId: string;
  adjustmentType: 'CREDIT' | 'DEBIT';
  quantity: string | number;
  reason: string;
  supportingDocumentUrl?: string | null;
  status: 'APPROVED' | 'PENDING' | 'REJECTED';
  adjustedBy?: string | null;
  createdAt: string;
  employeeName?: string;
  employeeCode?: string;
  leaveTypeName?: string;
  adjustedByName?: string;
}

export interface LeaveEncashment {
  id: string;
  encashmentNumber: string;
  employeeId: string;
  leaveTypeId: string;
  leaveYearId: string;
  requestedDays: string | number;
  approvedDays: string | number;
  encashmentDate: string;
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'PROCESSED' | 'CANCELLED';
  payrollPeriodId?: string | null;
  remarks?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  employeeName?: string;
  employeeCode?: string;
  leaveTypeName?: string;
  approvedByName?: string;
}

export interface LeaveStats {
  totalEmployees: number;
  onLeaveToday: number;
  pendingApprovals: number;
  approvedThisMonth: number;
  rejectedThisMonth: number;
  pendingCancellations: number;
  upcomingLeavesCount: number;
  lowBalanceCount: number;
  pendingEncashments: number;
  pendingAdjustments: number;
  leaveCycleType?: LeaveCycleType;
  activeLeaveYear?: {
    id: string;
    yearCode: string;
    yearName: string;
    startDate: string;
    endDate: string;
    status: string;
  } | null;
}
