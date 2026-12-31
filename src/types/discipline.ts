export type MisconductSeverity = 'MINOR' | 'MODERATE' | 'MAJOR' | 'GROSS_MISCONDUCT';

export type DisciplinaryCaseSource = 
  | 'EMPLOYEE_RELATIONS' 
  | 'MANAGEMENT' 
  | 'SUPERVISOR' 
  | 'ATTENDANCE' 
  | 'SECURITY' 
  | 'QUALITY' 
  | 'SAFETY' 
  | 'AUDIT' 
  | 'OTHER';

export type DisciplinaryCaseStage = 
  | 'CASE_INITIATION' 
  | 'INITIAL_REVIEW' 
  | 'INVESTIGATION' 
  | 'SHOW_CAUSE' 
  | 'HEARING' 
  | 'DECISION' 
  | 'WARNING_ISSUED' 
  | 'PENALTY_ENFORCED' 
  | 'APPEAL' 
  | 'CLOSED';

export type DisciplinaryCaseStatus = 
  | 'DRAFT' 
  | 'REPORTED' 
  | 'UNDER_REVIEW' 
  | 'INVESTIGATION' 
  | 'SHOW_CAUSE_PENDING' 
  | 'RESPONSE_PENDING' 
  | 'HEARING_PENDING' 
  | 'DECISION_PENDING' 
  | 'DECISION_ISSUED' 
  | 'APPEAL_PENDING' 
  | 'RESOLUTION_PENDING' 
  | 'CLOSED' 
  | 'WITHDRAWN' 
  | 'CANCELLED';

export type DisciplinaryDecisionType = 
  | 'NO_VIOLATION_ESTABLISHED' 
  | 'CASE_CLOSED_NO_ACTION' 
  | 'COUNSELLING' 
  | 'WARNING' 
  | 'FINAL_WARNING' 
  | 'PENALTY' 
  | 'SUSPENSION' 
  | 'RECOVERY' 
  | 'OTHER_APPROVED_ACTION' 
  | 'TERMINATION_RECOMMENDATION' 
  | 'REFER_TO_MANAGEMENT';

export type WarningType = 
  | 'VERBAL_WARNING' 
  | 'WRITTEN_WARNING' 
  | 'FINAL_WRITTEN_WARNING' 
  | 'LETTER_OF_REPRIMAND';

export type PenaltyActionType = 
  | 'COUNSELLING' 
  | 'WRITTEN_WARNING' 
  | 'FINAL_WARNING' 
  | 'TRAINING' 
  | 'CORRECTIVE_ACTION_PLAN' 
  | 'SUSPENSION' 
  | 'RECOVERY' 
  | 'OTHER';

export type ConfidentialityTier = 'NORMAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'RESTRICTED';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface DisciplineMisconductCategory {
  id: string;
  companyId?: string | null;
  categoryCode: string;
  categoryName: string;
  severity: MisconductSeverity;
  description?: string | null;
  defaultSlaDays: number;
  showCauseRequiredDefault: boolean;
  investigationRequiredDefault: boolean;
  confidentialityDefault: ConfidentialityTier;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
  companyName?: string;
}

export interface DisciplineCase {
  id: string;
  caseNumber: string;
  companyId: string;
  employeeId: string;
  assignmentSnapshotId?: string | null;
  sourceType: DisciplinaryCaseSource;
  sourceRecordId?: string | null;
  sourceNotes?: string | null;
  categoryId?: string | null;
  allegedViolation: string;
  incidentDate: string;
  reportedDate: string;
  incidentLocation?: string | null;
  description: string;
  reportedByUserId?: string | null;
  reportedByEmployeeId?: string | null;
  reportedByName?: string | null;
  locationId?: string | null;
  departmentId?: string | null;
  sectionId?: string | null;
  designationId?: string | null;
  positionId?: string | null;
  reportingManagerId?: string | null;
  witnessesJson?: string | null;
  initialEvidence?: string | null;
  supportingDocumentsJson?: string | null;
  priority: PriorityLevel;
  confidentialityLevel: ConfidentialityTier;
  assignedHrUserId?: string | null;
  assignedInvestigatorUserId?: string | null;
  status: DisciplinaryCaseStatus;
  currentStage: DisciplinaryCaseStage;
  finalDecision?: DisciplinaryDecisionType | null;
  closureDate?: string | null;
  closureReason?: string | null;
  closedByUserId?: string | null;
  createdAt?: string;
  updatedAt?: string;

  // Joined fields
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  designationName?: string;
  companyName?: string;
  categoryName?: string;
  categoryCode?: string;
  assignedHrName?: string;
  assignedInvestigatorName?: string;
}

export interface DisciplineInitialReview {
  id: string;
  caseId: string;
  reviewDate: string;
  reviewerUserId: string;
  primaFacieMerit: boolean;
  recommendedPathway: 'DISMISS' | 'INFORMAL_COUNSELLING' | 'FORMAL_INVESTIGATION' | 'SHOW_CAUSE_DIRECT' | 'REFER_TO_ER';
  reasoning: string;
  initialSeverityAssessment: MisconductSeverity;
  recommendedAction?: string | null;
  approvedByUserId?: string | null;
  createdAt?: string;
}

export interface DisciplineShowCauseNotice {
  id: string;
  noticeNumber: string;
  caseId: string;
  employeeId: string;
  noticeDate: string;
  responseDueDays: number;
  responseDeadline: string;
  allegationsSummary: string;
  detailedParticulars: string;
  requiredResponseNotes?: string | null;
  issuedByUserId: string;
  approvedByUserId?: string | null;
  deliveryMethod: 'IN_HAND' | 'REGISTERED_POST' | 'COURIER' | 'EMAIL' | 'PORTAL';
  deliveryDate?: string | null;
  deliveredBy?: string | null;
  acknowledgementDate?: string | null;
  acknowledgedByEmployee: boolean;
  supportingDocumentsJson?: string | null;
  templateId?: string | null;
  status: 'DRAFT' | 'APPROVAL_PENDING' | 'APPROVED' | 'ISSUED' | 'ACKNOWLEDGED' | 'RESPONSE_PENDING' | 'RESPONSE_RECEIVED' | 'EXPIRED' | 'WITHDRAWN' | 'CANCELLED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  employeeName?: string;
  employeeCode?: string;
  caseNumber?: string;
  issuedByName?: string;
}

export interface DisciplineResponse {
  id: string;
  responseNumber: string;
  caseId: string;
  noticeId?: string | null;
  employeeId: string;
  responseDate: string;
  responseText: string;
  supportingDocumentsJson?: string | null;
  submittedBy: 'EMPLOYEE' | 'REPRESENTATIVE' | 'HR_ASSISTED';
  acknowledgementDate?: string | null;
  reviewedByUserId?: string | null;
  reviewDate?: string | null;
  reviewComments?: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'RECEIVED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'PARTIALLY_ACCEPTED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  employeeName?: string;
  employeeCode?: string;
  noticeNumber?: string;
  caseNumber?: string;
  reviewedByName?: string;
}

export interface DisciplineInvestigation {
  id: string;
  investigationNumber: string;
  caseId: string;
  investigatorUserId: string;
  coInvestigatorUserId?: string | null;
  startDate: string;
  expectedCompletionDate?: string | null;
  completionDate?: string | null;
  allegations: string;
  issuesToDetermine?: string | null;
  evidenceSummary?: string | null;
  witnessesSummary?: string | null;
  findings?: string | null;
  recommendations?: string | null;
  recommendedDecision?: string | null;
  reportDocumentUrl?: string | null;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
  investigatorName?: string;
  interviewCount?: number;
}

export interface DisciplineInvestigationInterview {
  id: string;
  investigationId: string;
  interviewDate: string;
  interviewTime?: string | null;
  location?: string | null;
  intervieweeType: 'EMPLOYEE' | 'EXTERNAL_WITNESS' | 'SUPERVISOR' | 'SECURITY_OFFICER' | 'OTHER';
  intervieweeEmployeeId?: string | null;
  intervieweeName: string;
  interviewerUserId: string;
  statementNotes: string;
  supportingDocumentsJson?: string | null;
  acknowledgedByInterviewee: boolean;
  acknowledgementDate?: string | null;
  followUpRequired: boolean;
  followUpNotes?: string | null;
  confidentialityLevel: ConfidentialityTier;
  createdAt?: string;

  // Joined
  interviewerName?: string;
}

export interface DisciplineHearing {
  id: string;
  hearingNumber: string;
  caseId: string;
  noticeId?: string | null;
  hearingDate: string;
  hearingTime: string;
  location: string;
  employeeId: string;
  hrRepresentativeUserId: string;
  managementRepresentativeUserId?: string | null;
  investigatorUserId?: string | null;
  panelMembersJson?: string | null;
  agenda: string;
  allegationsDiscussed?: string | null;
  employeeExplanation?: string | null;
  evidenceConsidered?: string | null;
  questionsAndAnswers?: string | null;
  proceedingsNotes?: string | null;
  supportingDocumentsJson?: string | null;
  outcomeSummary?: string | null;
  nextActionRecommended?: string | null;
  status: 'SCHEDULED' | 'HELD' | 'ADJOURNED' | 'CANCELLED' | 'COMPLETED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
  hrRepresentativeName?: string;
}

export interface DisciplineDecision {
  id: string;
  decisionNumber: string;
  caseId: string;
  decisionDate: string;
  decisionMakerUserId: string;
  allegationsEstablished: string;
  findings: string;
  evidenceConsidered?: string | null;
  employeeResponseConsidered?: string | null;
  investigationOutcomeConsidered?: string | null;
  decisionType: DisciplinaryDecisionType;
  reasoning: string;
  prescribedAction?: string | null;
  effectiveDate: string;
  durationMonths?: number | null;
  appealAllowed: boolean;
  appealDeadlineDate?: string | null;
  appealProcessInstructions?: string | null;
  supportingDocumentUrl?: string | null;
  status: 'DRAFT' | 'APPROVAL_PENDING' | 'APPROVED' | 'ISSUED' | 'COMMUNICATED' | 'SUPERSEDED_BY_APPEAL';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
  decisionMakerName?: string;
}

export interface DisciplineWarning {
  id: string;
  warningNumber: string;
  caseId: string;
  decisionId?: string | null;
  employeeId: string;
  warningType: WarningType;
  warningDate: string;
  effectiveDate: string;
  validityMonths: number;
  expiryDate?: string | null;
  reason: string;
  issuedByUserId: string;
  approvedByUserId?: string | null;
  documentUrl?: string | null;
  employeeAcknowledged: boolean;
  acknowledgementDate?: string | null;
  employeeComments?: string | null;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED_ON_APPEAL' | 'SUPERSEDED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
  issuedByName?: string;
}

export interface DisciplinePenalty {
  id: string;
  penaltyNumber: string;
  caseId: string;
  decisionId?: string | null;
  employeeId: string;
  actionType: PenaltyActionType;
  actionTitle: string;
  description: string;
  effectiveDate: string;
  targetCompletionDate?: string | null;
  completionDate?: string | null;
  approvedByUserId?: string | null;
  completionEvidenceNotes?: string | null;
  isPayrollRecovery: boolean;
  payrollRecoveryAmount?: string | number | null;
  payrollRecoveryPeriod?: string | null;
  payrollAdjustmentId?: string | null;
  payrollProcessed: boolean;
  status: 'PENDING' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'REVOKED_ON_APPEAL' | 'CANCELLED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
}

export interface DisciplineSuspension {
  id: string;
  suspensionNumber: string;
  caseId: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  suspensionType: 'INVESTIGATIVE' | 'DISCIPLINARY' | 'PRECAUTIONARY';
  isPaid: boolean;
  paidPercentage?: string | number | null;
  reason: string;
  approvedByUserId?: string | null;
  terms?: string | null;
  returnToDutyDate?: string | null;
  returnToDutyConfirmed: boolean;
  supportingDocumentUrl?: string | null;
  status: 'PENDING_APPROVAL' | 'ACTIVE' | 'COMPLETED' | 'LIFTED' | 'REVOKED';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
}

export interface DisciplineAppeal {
  id: string;
  appealNumber: string;
  caseId: string;
  decisionId: string;
  employeeId: string;
  appealDate: string;
  grounds: string;
  supportingDocumentsJson?: string | null;
  reviewerUserId?: string | null;
  reviewDate?: string | null;
  appealOutcome?: 'UPHOLD' | 'MODIFY' | 'REVERSE' | 'REMAND_FOR_REVIEW' | null;
  decisionReason?: string | null;
  modifiedActionDetails?: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'PARTIALLY_ACCEPTED' | 'REJECTED' | 'CLOSED' | 'WITHDRAWN';
  createdAt?: string;
  updatedAt?: string;

  // Joined
  caseNumber?: string;
  employeeName?: string;
  employeeCode?: string;
  reviewerName?: string;
}

export interface DisciplineCaseHistory {
  id: string;
  caseId: string;
  action: string;
  title: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  details?: string | null;
  confidentialityLevel: ConfidentialityTier;
  actionByUserId?: string | null;
  createdAt?: string;
  actionByName?: string;
}

export interface DisciplineSettings {
  id: string;
  companyId: string;
  defaultResponseWindowDays: number;
  defaultInvestigationWindowDays: number;
  defaultAppealWindowDays: number;
  warningValidityDefaultMonths: number;
  finalWarningValidityDefaultMonths: number;
  requireApprovalForSCN: boolean;
  requireApprovalForDecision: boolean;
  confidentialityDefault: ConfidentialityTier;
  updatedAt?: string;
  updatedByUserId?: string | null;
}

export interface DisciplineDashboardStats {
  totalCases: number;
  activeCases: number;
  pendingReviews: number;
  pendingShowCause: number;
  pendingInvestigations: number;
  pendingHearings: number;
  pendingDecisions: number;
  activeWarnings: number;
  activeAppeals: number;
  closedThisQuarter: number;
  byPriority: Record<string, number>;
  byStage: Record<string, number>;
  bySeverity: Record<string, number>;
}
