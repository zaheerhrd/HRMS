export type SeparationType =
  | 'RESIGNATION'
  | 'TERMINATION'
  | 'DISMISSAL'
  | 'RETIREMENT'
  | 'CONTRACT_EXPIRY'
  | 'POSITION_ABOLITION';

export type SeparationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'NOTICE_PERIOD'
  | 'CLEARANCE_PENDING'
  | 'SETTLEMENT_PENDING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'CANCELLED';

export type SeparationStage =
  | 'INITIATION'
  | 'APPROVAL'
  | 'NOTICE_PERIOD'
  | 'EXIT_INTERVIEW'
  | 'CLEARANCE'
  | 'FINAL_SETTLEMENT'
  | 'SETTLEMENT_PAID'
  | 'CERTIFICATE_ISSUED'
  | 'CLOSED';

export type NoticePeriodTreatment =
  | 'FULL_SERVED'
  | 'PARTIAL_SERVED'
  | 'WAIVED'
  | 'SALARY_IN_LIEU'
  | 'EARLY_RELEASE_APPROVED';

export interface SeparationCase {
  id: string;
  caseNumber: string;
  companyId: string;
  companyName?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  separationType: SeparationType;
  status: SeparationStatus;
  currentStage: SeparationStage;
  initiationDate: string;
  submissionDate?: string | null;
  proposedLastWorkingDate?: string | null;
  approvedLastWorkingDate?: string | null;
  actualLastWorkingDate?: string | null;
  contractualNoticeDays: number;
  noticePeriodServedDays: number;
  noticePeriodShortfallDays: number;
  noticePeriodWaiverDays: number;
  noticePeriodTreatment: NoticePeriodTreatment;
  reasonCategory?: string | null;
  reasonDetails?: string | null;
  handoverNotes?: string | null;
  disciplinaryCaseId?: string | null;
  disciplinaryCaseNumber?: string | null;
  initiatedByUserId?: string | null;
  initiatedByName?: string | null;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  approvalDate?: string | null;
  approvalRemarks?: string | null;
  rejectionReason?: string | null;
  closedAt?: string | null;
  closedByUserId?: string | null;
  closedByName?: string | null;
  supportingDocumentsJson?: string | null;
  confidentialRemarks?: string | null;
  createdAt: string;
  updatedAt: string;
  // Summary aggregations
  clearanceCompletedTasks?: number;
  clearanceTotalTasks?: number;
  finalSettlementNet?: string | null;
  finalSettlementStatus?: string | null;
  earlyReleaseRequested?: boolean;
  salaryInLieuApplicable?: boolean;
}

export interface ResignationRequest {
  id: string;
  resignationNumber: string;
  requestNumber?: string;
  caseId: string;
  caseNumber?: string;
  caseStatus?: string | null;
  caseCurrentStage?: string | null;
  settlementStatus?: string | null;
  approvedLastWorkingDate?: string | null;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  companyId: string;
  companyName?: string;
  submissionDate: string;
  proposedLastWorkingDate: string;
  requestedLastWorkingDate?: string;
  noticePeriodDays: number;
  noticeDays?: number;
  reasonCategory: string;
  reasonDetails: string;
  handoverPlan?: string | null;
  supportingDocUrl?: string | null;
  status: 'SUBMITTED' | 'PENDING_MANAGER_APPROVAL' | 'PENDING_HR_APPROVAL' | 'APPROVED' | 'REJECTED' | 'WITHDRAWAL_REQUESTED' | 'WITHDRAWN';
  managerDecision?: 'APPROVED' | 'REJECTED' | 'NEGOTIATE_LWD' | null;
  managerDecisionDate?: string | null;
  managerRemarks?: string | null;
  managerProposedLwd?: string | null;
  hrDecision?: 'APPROVED' | 'REJECTED' | null;
  hrDecisionDate?: string | null;
  hrRemarks?: string | null;
  isWithdrawalRequested: boolean;
  withdrawalReason?: string | null;
  withdrawnAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeparationEarlyRelease {
  id: string;
  requestNumber: string;
  caseId: string;
  caseNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  requestDate: string;
  originalApprovedLwd: string;
  requestedEarlyReleaseDate: string;
  approvedEarlyReleaseDate?: string | null;
  noticeShortfallDays: number;
  proposedTreatment: 'WAIVED_NO_RECOVERY' | 'SALARY_IN_LIEU_RECOVERY' | 'DEDUCT_FROM_LEAVE' | 'OTHER';
  reason: string;
  financialImpactEstimated: string;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  approverUserId?: string | null;
  approverName?: string | null;
  approvalDate?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeparationNoticeCalculation {
  id: string;
  caseId: string;
  caseNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  calculationDate: string;
  noticeDirection: 'EMPLOYEE_OWES_COMPANY' | 'COMPANY_PAYS_EMPLOYEE' | 'WAIVED';
  contractualDays: number;
  servedDays: number;
  unservedDays: number;
  waivedDays: number;
  salaryBasis: 'GROSS_SALARY' | 'BASIC_SALARY' | 'CUSTOM';
  monthlySalaryAmount: string;
  perDayRate: string;
  totalCalculatedAmount: string;
  finalPayableOrRecoverableAmount: string;
  isWaiverApproved: boolean;
  waiverApprovedByUserId?: string | null;
  waiverApprovedByName?: string | null;
  waiverReason?: string | null;
  status: 'DRAFT' | 'APPROVED' | 'INCLUDED_IN_SETTLEMENT' | 'DISCARDED';
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeparationExitInterview {
  id: string;
  caseId: string;
  caseNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  interviewDate?: string | null;
  interviewerUserId?: string | null;
  interviewerName?: string | null;
  isDeclined: boolean;
  declineReason?: string | null;
  primaryLeavingReason?: string | null;
  newEmployer?: string | null;
  newSalaryHikePct?: string | null;
  ratingJobSatisfaction: number;
  ratingManagementSupport: number;
  ratingCompensation: number;
  ratingWorkLifeBalance: number;
  ratingCulture: number;
  ratingCareerGrowth: number;
  feedbackManagement?: string | null;
  feedbackTeam?: string | null;
  feedbackWorkingConditions?: string | null;
  feedbackSuggestions?: string | null;
  wouldRecommendCompany: boolean;
  wouldRejoin: boolean;
  status: 'SCHEDULED' | 'COMPLETED' | 'DECLINED' | 'SKIPPED';
  confidentiality: 'HR_ONLY' | 'MANAGEMENT_SUMMARY';
  createdAt: string;
  updatedAt: string;
}

export interface SeparationClearanceDepartment {
  id: string;
  companyId?: string | null;
  departmentCode: string;
  departmentName: string;
  defaultAssigneeRole?: string | null;
  standardChecklistJson?: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface SeparationClearanceTask {
  id: string;
  caseId: string;
  caseNumber?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentCode: string;
  departmentName: string;
  taskDescription: string;
  assignedUserId?: string | null;
  assignedName?: string | null;
  isMandatory: boolean;
  checklistSummary?: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'CLEARED' | 'NOT_APPLICABLE' | 'ISSUE_REPORTED' | 'REQUIRES_REVIEW' | 'REJECTED' | 'WAIVED';
  clearedByUserId?: string | null;
  clearedByName?: string | null;
  clearedAt?: string | null;
  issuesReported?: string | null;
  recoveryAmountAssessed: string;
  supportingDocUrl?: string | null;
  remarks?: string | null;
  siblingTaskIds?: string[];
  taskCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SeparationFinalSettlement {
  id: string;
  settlementNumber: string;
  caseId: string;
  caseNumber?: string;
  caseStatus?: string | null;
  caseCurrentStage?: string | null;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  companyId: string;
  companyName?: string;
  settlementDate: string;
  lastWorkingDate: string;
  payableDays: number;
  basicSalaryRate: string;
  grossSalaryRate: string;
  // Payables
  salaryPayableAmount: string;
  leaveEncashmentDays: string;
  leaveEncashmentRate: string;
  leaveEncashmentAmount: string;
  overtimeHours: string;
  overtimeAmount: string;
  bonusGratuityAmount: string;
  noticePayableAmount: string;
  otherPayablesJson?: string | null;
  totalPayablesAmount: string;
  totalPayables?: number | string;
  // Recoveries / Deductions
  outstandingLoanDeduction: string;
  salaryAdvanceDeduction: string;
  noticeShortfallRecovery: string;
  assetDamageRecovery: string;
  unpaidAbsenceDeduction: string;
  taxDeduction: string;
  otherDeductionsJson?: string | null;
  totalDeductionsAmount: string;
  totalDeductions?: number | string;
  // Net
  netSettlementAmount: string;
  netPayable?: number | string;
  status: 'DRAFT' | 'VERIFIED_BY_HR' | 'APPROVAL_PENDING' | 'APPROVED' | 'PAYMENT_PROCESSED' | 'PAID' | 'DISCARDED';
  verifiedByUserId?: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  paymentDate?: string | null;
  paymentMode?: 'ONLINE_TRANSFER' | 'CHEQUE' | 'CASH' | null;
  paymentReference?: string | null;
  disbursementBankName?: string | null;
  paymentNotes?: string | null;
  paidByUserId?: string | null;
  paidByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeparationCertificate {
  id: string;
  certificateNumber: string;
  caseId: string;
  caseNumber?: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  companyId: string;
  companyName?: string;
  certificateType: 'EXPERIENCE_CERTIFICATE' | 'SERVICE_CERTIFICATE' | 'RELIEVING_LETTER';
  issueDate: string;
  designation: string;
  designationHeld?: string;
  department: string;
  departmentName?: string;
  dateOfJoining: string;
  verifiedJoiningDate?: string;
  dateOfLeaving: string;
  verifiedLastWorkingDate?: string;
  conductStatement: string;
  signatoryName: string;
  authorizedSignatoryName?: string;
  signatoryTitle: string;
  authorizedSignatoryDesignation?: string;
  certificateBody: string;
  status: 'DRAFT' | 'ISSUED' | 'REVOKED';
  issuedByUserId?: string | null;
  issuedByName?: string | null;
  documentUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeparationCaseHistory {
  id: string;
  caseId: string;
  action: string;
  title: string;
  notes?: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  details?: string | null;
  actionByUserId?: string | null;
  actionByName?: string | null;
  createdAt: string;
}

export interface SeparationSettings {
  id: string;
  companyId?: string | null;
  defaultNoticeDaysPermanent: number;
  defaultNoticeDaysProbation: number;
  defaultNoticeDaysContract: number;
  defaultNoticeDaysExecutive: number;
  salaryBasisForNoticeInLieu: 'GROSS_SALARY' | 'BASIC_SALARY';
  leaveEncashmentFormula: 'BASIC_SALARY_DIV_30' | 'GROSS_SALARY_DIV_30';
  retirementAgeMale: number;
  retirementAgeFemale: number;
  requireClearanceBeforeSettlement: boolean;
  requireExitInterview: boolean;
  updatedByUserId?: string | null;
  updatedAt?: string | null;
}

export interface SeparationDashboardStats {
  totalCases: number;
  activeCases: number;
  pendingResignations: number;
  approvedResignations: number;
  servingNoticePeriod: number;
  upcomingLastWorkingDates: number;
  pendingEarlyReleases: number;
  terminationCases: number;
  dismissalCases: number;
  upcomingRetirements: number;
  contractExpirySoon: number;
  positionAbolitionCases: number;
  pendingExitInterviews: number;
  pendingClearances: number;
  pendingAssetReturns: number;
  pendingFinalSettlements: number;
  settlementsAwaitingApproval: number;
  settlementsAwaitingPayment: number;
  completedSeparations: number;
  byType: {
    RESIGNATION: number;
    TERMINATION: number;
    DISMISSAL: number;
    RETIREMENT: number;
    CONTRACT_EXPIRY: number;
    POSITION_ABOLITION: number;
  };
  byStage: {
    INITIATION: number;
    APPROVAL: number;
    NOTICE_PERIOD: number;
    EXIT_INTERVIEW: number;
    CLEARANCE: number;
    FINAL_SETTLEMENT: number;
    SETTLEMENT_PAID: number;
    CERTIFICATE_ISSUED: number;
    CLOSED: number;
  };
}
