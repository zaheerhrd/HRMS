export type ERCaseType = 'COMPLAINT' | 'GRIEVANCE' | 'CONFLICT';

export type ERConfidentialityLevel = 'NORMAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'RESTRICTED';

export type ERPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ERCaseStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'ACKNOWLEDGED'
  | 'UNDER_REVIEW'
  | 'INVESTIGATION'
  | 'HEARING'
  | 'DECISION_PENDING'
  | 'RESOLUTION_PROPOSED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'ESCALATED';

export type ERCategoryType =
  | 'COMPLAINT'
  | 'GRIEVANCE'
  | 'CONFLICT'
  | 'FEEDBACK'
  | 'COUNSELLING'
  | 'GENERAL';

export interface ERCategory {
  id: string;
  companyId?: string | null;
  companyName?: string;
  categoryCode: string;
  categoryName: string;
  categoryType: ERCategoryType;
  description?: string;
  defaultSlaDays: number;
  confidentialityDefault: ERConfidentialityLevel;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface ERCase {
  id: string;
  caseNumber: string;
  caseType: ERCaseType;
  companyId: string;
  companyName?: string;
  employeeId?: string | null;
  employeeName?: string;
  employeeCode?: string;
  isAnonymous: boolean;
  categoryId?: string | null;
  categoryName?: string;
  categoryCode?: string;
  subject: string;
  description: string;
  incidentDate?: string | null;
  incidentLocation?: string | null;
  departmentId?: string | null;
  departmentName?: string;
  locationId?: string | null;
  locationName?: string;
  sectionId?: string | null;
  sectionName?: string;
  respondentEmployeeId?: string | null;
  respondentEmployeeName?: string;
  respondentEmployeeCode?: string;
  respondentName?: string | null;
  personsInvolvedJson?: any;
  witnessesJson?: any;
  confidentialityLevel: ERConfidentialityLevel;
  priority: ERPriority;
  status: ERCaseStatus;
  assignedToUserId?: string | null;
  assignedUserName?: string;
  assignedDate?: string | null;
  targetResolutionDate?: string | null;
  desiredOutcome?: string | null;
  closureDate?: string | null;
  closureReason?: string | null;
  resolutionSummary?: string | null;
  disciplinaryReferral: boolean;
  disciplinaryNotes?: string | null;
  createdBy?: string | null;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export type ERInvestigationStatus = 'ASSIGNED' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';

export type ERInvestigationConclusion =
  | 'SUBSTANTIATED'
  | 'PARTIALLY_SUBSTANTIATED'
  | 'UNSUBSTANTIATED'
  | 'INCONCLUSIVE';

export interface ERInvestigation {
  id: string;
  investigationNumber: string;
  caseId: string;
  caseNumber?: string;
  caseSubject?: string;
  leadInvestigatorUserId?: string | null;
  leadInvestigatorName?: string;
  coInvestigatorUserIds?: string[];
  startDate?: string | null;
  targetCompletionDate?: string | null;
  actualCompletionDate?: string | null;
  allegationsSummary?: string | null;
  evidenceSummary?: string | null;
  witnessStatementsSummary?: string | null;
  findings?: string | null;
  observations?: string | null;
  conclusion?: ERInvestigationConclusion | null;
  recommendations?: string | null;
  disciplinaryReferral: boolean;
  disciplinaryNotes?: string | null;
  confidentialityLevel: ERConfidentialityLevel;
  status: ERInvestigationStatus;
  createdAt: string;
  updatedAt: string;
}

export type ERIntervieweeType =
  | 'COMPLAINANT'
  | 'RESPONDENT'
  | 'WITNESS'
  | 'SUBJECT_MATTER_EXPERT'
  | 'OTHER';

export interface ERInvestigationInterview {
  id: string;
  investigationId: string;
  intervieweeType: ERIntervieweeType;
  employeeId?: string | null;
  employeeName?: string;
  intervieweeName: string;
  interviewDate: string;
  interviewLocation?: string | null;
  statementSummary: string;
  interviewNotes?: string | null;
  signedOff: boolean;
  signedOffDate?: string | null;
  confidentialityLevel: ERConfidentialityLevel;
  createdAt: string;
}

export type ERCounsellingType =
  | 'PERFORMANCE'
  | 'CONDUCT'
  | 'ATTENDANCE'
  | 'WORKPLACE_ADJUSTMENT'
  | 'INTERPERSONAL'
  | 'STRESS_WELLBEING'
  | 'OTHER';

export type ERCounsellingStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'FOLLOW_UP_REQUIRED'
  | 'CLOSED';

export interface ERCounsellingRecord {
  id: string;
  counsellingNumber: string;
  companyId: string;
  companyName?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  counsellorUserId: string;
  counsellorName?: string;
  caseId?: string | null;
  caseNumber?: string;
  sessionDate: string;
  counsellingType: ERCounsellingType;
  reason: string;
  discussionSummary: string;
  employeeComments?: string | null;
  agreedActionPlan?: string | null;
  followUpDate?: string | null;
  followUpStatus: 'PENDING' | 'SATISFACTORY' | 'UNSATISFACTORY' | 'ESCALATED';
  followUpNotes?: string | null;
  confidentialityLevel: ERConfidentialityLevel;
  status: ERCounsellingStatus;
  createdAt: string;
  updatedAt: string;
}

export type ERConflictType =
  | 'PEER_VS_PEER'
  | 'EMP_VS_SUPERVISOR'
  | 'TEAM_CONFLICT'
  | 'INTER_DEPARTMENTAL'
  | 'COMMUNICATION'
  | 'ROLE_CLARITY'
  | 'OTHER';

export type ERConflictStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'MEDIATION_SCHEDULED'
  | 'MEDIATED'
  | 'RESOLVED'
  | 'ESCALATED'
  | 'CLOSED';

export interface ERConflict {
  id: string;
  conflictNumber: string;
  companyId: string;
  companyName?: string;
  caseId?: string | null;
  caseNumber?: string;
  conflictType: ERConflictType;
  partyAEmployeeIds: any[];
  partyBEmployeeIds: any[];
  description: string;
  mediatorUserId?: string | null;
  mediatorName?: string;
  mediationScheduledDate?: string | null;
  mediationNotes?: string | null;
  agreedTerms?: string | null;
  followUpDate?: string | null;
  followUpNotes?: string | null;
  status: ERConflictStatus;
  confidentialityLevel: ERConfidentialityLevel;
  createdAt: string;
  updatedAt: string;
}

export type ERMeetingType =
  | 'HEARING'
  | 'GRIEVANCE_REVIEW'
  | 'MEDIATION'
  | 'COUNSELLING_REVIEW'
  | 'MANAGEMENT_PANEL'
  | 'INVESTIGATION_INQUIRY'
  | 'FOLLOW_UP';

export type ERMeetingStatus = 'SCHEDULED' | 'CONDUCTED' | 'CANCELLED' | 'POSTPONED';

export interface ERMeeting {
  id: string;
  meetingNumber: string;
  companyId: string;
  companyName?: string;
  caseId?: string | null;
  caseNumber?: string;
  investigationId?: string | null;
  conflictId?: string | null;
  meetingType: ERMeetingType;
  title: string;
  meetingDate: string;
  startTime?: string | null;
  endTime?: string | null;
  location?: string | null;
  chairpersonUserId?: string | null;
  chairpersonName?: string;
  attendeesJson?: any[];
  agenda?: string | null;
  minutes?: string | null;
  findingsAndDecisions?: string | null;
  actionItemsJson?: any[];
  status: ERMeetingStatus;
  confidentialityLevel: ERConfidentialityLevel;
  createdAt: string;
  updatedAt: string;
}

export type ERFeedbackType =
  | 'GENERAL_SUGGESTION'
  | 'POLICY_FEEDBACK'
  | 'MANAGEMENT_PRACTICE'
  | 'WORK_ENVIRONMENT'
  | 'CULTURE'
  | 'OTHER';

export type ERFeedbackStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'CONSIDERED' | 'ACTIONED' | 'CLOSED';

export interface ERFeedback {
  id: string;
  feedbackNumber: string;
  companyId: string;
  companyName?: string;
  employeeId?: string | null;
  employeeName?: string;
  employeeCode?: string;
  isAnonymous: boolean;
  feedbackType: ERFeedbackType;
  categoryId?: string | null;
  categoryName?: string;
  subject: string;
  feedbackText: string;
  suggestedImprovement?: string | null;
  departmentId?: string | null;
  departmentName?: string;
  confidentialityLevel: ERConfidentialityLevel;
  status: ERFeedbackStatus;
  assignedReviewerUserId?: string | null;
  assignedReviewerName?: string;
  managementResponse?: string | null;
  responseDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ERResolutionType =
  | 'INFORMAL_SETTLEMENT'
  | 'FORMAL_DECISION'
  | 'POLICY_CLARIFICATION'
  | 'WORKPLACE_ADJUSTMENT'
  | 'APOLOGY'
  | 'MEDIATION_ACCORD'
  | 'COUNSELLING_DIRECTIVE'
  | 'DISCIPLINARY_REFERRAL'
  | 'NO_SUBSTANTIATION'
  | 'OTHER';

export interface ERResolution {
  id: string;
  caseId: string;
  caseNumber?: string;
  caseSubject?: string;
  caseType?: ERCaseType;
  resolutionNumber: string;
  resolutionType: ERResolutionType;
  decisionSummary: string;
  correctiveActions?: string | null;
  preventiveActions?: string | null;
  responsiblePerson?: string | null;
  actionDueDate?: string | null;
  actionCompletedDate?: string | null;
  employeeAcceptanceStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'APPEALED';
  employeeResponseDate?: string | null;
  employeeRemarks?: string | null;
  appealReason?: string | null;
  appealDate?: string | null;
  appealStatus: 'NONE' | 'LODGED' | 'UNDER_REVIEW' | 'UPHELD' | 'OVERTURNED' | 'MODIFIED';
  appealDecisionSummary?: string | null;
  appealDecidedByUserId?: string | null;
  appealDecidedByName?: string;
  appealDecidedAt?: string | null;
  status: 'PROPOSED' | 'ACCEPTED' | 'IMPLEMENTED' | 'APPEALED' | 'CLOSED';
  resolvedByUserId?: string | null;
  resolvedByName?: string;
  resolvedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ERCaseHistory {
  id: string;
  caseId: string;
  action: string;
  actionByUserId?: string | null;
  actionByName?: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  title: string;
  details?: string | null;
  confidentialityLevel: ERConfidentialityLevel;
  createdAt: string;
}

export interface ERDashboardStats {
  totalCases: number;
  openComplaints: number;
  openGrievances: number;
  openConflicts: number;
  activeInvestigations: number;
  counsellingSessionsThisMonth: number;
  pendingResolutions: number;
  resolvedCasesThisMonth: number;
  appealedCases: number;
  openFeedbackCount: number;
  slaBreachCount: number;
  byPriority: Record<string, number>;
  byStatus: Record<string, number>;
  byCategory: { name: string; count: number }[];
  byDepartment: { name: string; count: number }[];
  recentActivities: ERCaseHistory[];
}

export type ERSubView =
  | 'dashboard'
  | 'complaints'
  | 'grievances'
  | 'my-cases'
  | 'pending-actions'
  | 'investigations'
  | 'counselling'
  | 'conflicts'
  | 'meetings'
  | 'feedback'
  | 'resolutions'
  | 'history'
  | 'reports'
  | 'settings';
