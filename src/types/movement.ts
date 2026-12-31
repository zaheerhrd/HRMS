export type MovementSubView =
  | 'dashboard'
  | 'requests'
  | 'transfers'
  | 'promotions'
  | 'demotions'
  | 'position-changes'
  | 'designation-changes'
  | 'grade-changes'
  | 'reporting-manager-changes'
  | 'temporary-assignments'
  | 'salary-revisions'
  | 'career-history'
  | 'succession-planning'
  | 'approvals'
  | 'reports'
  | 'settings';

export type MovementType =
  | 'DEPARTMENT_TRANSFER'
  | 'PLANT_TRANSFER'
  | 'SECTION_TRANSFER'
  | 'POSITION_CHANGE'
  | 'DESIGNATION_CHANGE'
  | 'GRADE_CHANGE'
  | 'PROMOTION'
  | 'DEMOTION'
  | 'REPORTING_MANAGER_CHANGE'
  | 'SALARY_REVISION'
  | 'TEMPORARY_ASSIGNMENT'
  | 'LATERAL_TRANSFER'
  | 'OTHER';

export type MovementStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'IMPLEMENTED';

export type ReadinessLevel =
  | 'READY_NOW'
  | 'READY_1_YEAR'
  | 'READY_2_YEARS'
  | 'DEVELOPMENT_REQUIRED'
  | 'LONG_TERM';

export type CriticalityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface EmployeeMovementRequest {
  id: string;
  companyId: string;
  requestNumber: string;
  employeeId: string;
  movementType: MovementType;

  // Employee details joined
  employeeName?: string;
  employeeCode?: string;
  employeeAvatar?: string;
  officialEmail?: string;

  // Current Assignment
  currentCompanyId?: string | null;
  currentCompanyName?: string;
  currentLocationId?: string | null;
  currentLocationName?: string;
  currentDepartmentId?: string | null;
  currentDepartmentName?: string;
  currentSectionId?: string | null;
  currentSectionName?: string;
  currentPositionId?: string | null;
  currentPositionTitle?: string;
  currentDesignationId?: string | null;
  currentDesignationName?: string;
  currentGradeId?: string | null;
  currentGradeName?: string;
  currentCostCentreId?: string | null;
  currentCostCentreName?: string;
  currentShiftId?: string | null;
  currentShiftName?: string;
  currentReportingToEmployeeId?: string | null;
  currentReportingManagerName?: string;
  currentBasicSalary?: string | number | null;
  currentGrossSalary?: string | number | null;

  // Proposed Assignment
  proposedCompanyId?: string | null;
  proposedCompanyName?: string;
  proposedLocationId?: string | null;
  proposedLocationName?: string;
  proposedDepartmentId?: string | null;
  proposedDepartmentName?: string;
  proposedSectionId?: string | null;
  proposedSectionName?: string;
  proposedPositionId?: string | null;
  proposedPositionTitle?: string;
  proposedDesignationId?: string | null;
  proposedDesignationName?: string;
  proposedGradeId?: string | null;
  proposedGradeName?: string;
  proposedCostCentreId?: string | null;
  proposedCostCentreName?: string;
  proposedShiftId?: string | null;
  proposedShiftName?: string;
  proposedReportingToEmployeeId?: string | null;
  proposedReportingManagerName?: string;
  proposedBasicSalary?: string | number | null;
  proposedGrossSalary?: string | number | null;
  proposedSalaryStructureId?: string | null;

  // Temporary Assignment
  isTemporary: boolean;
  temporaryStartDate?: string | null;
  temporaryEndDate?: string | null;
  temporaryPurpose?: string | null;

  // Details
  effectiveDate: string;
  reason: string;
  justification?: string | null;
  supportingDocumentUrl?: string | null;
  documentReference?: string | null;

  // Performance & Compensation Linkages
  performanceScore?: string | number | null;
  performanceRating?: string | null;
  performanceReviewId?: string | null;
  promotionRecommendationId?: string | null;
  salaryRevisionId?: string | null;

  // Stakeholder Remarks
  employeeRemarks?: string | null;
  managerRemarks?: string | null;
  hodRemarks?: string | null;
  hrRemarks?: string | null;

  // Workflow & Status
  status: MovementStatus;
  currentApproverLevel: number;
  approvedBy?: string | null;
  approverName?: string | null;
  approvedAt?: string | null;
  approvalComments?: string | null;
  implementedAt?: string | null;
  implementedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
}

export interface MovementApproval {
  id: string;
  movementRequestId: string;
  levelOrder: number;
  levelName: string;
  approverId?: string | null;
  approverName?: string | null;
  approverRole: string;
  action: 'PENDING' | 'APPROVED' | 'REJECTED' | 'RETURNED' | 'SKIPPED';
  comments?: string | null;
  actionDate?: string | null;
  createdAt: string;
}

export interface SuccessionCriticalPosition {
  id: string;
  companyId: string;
  positionId: string;
  positionTitle?: string;
  positionCode?: string;
  locationId?: string | null;
  locationName?: string;
  departmentId?: string | null;
  departmentName?: string;
  currentHolderName?: string;
  currentHolderId?: string;
  criticalityLevel: CriticalityLevel;
  businessImpact: 'SEVERE' | 'HIGH' | 'MODERATE' | 'LOW';
  vacancyRisk: 'HIGH' | 'MEDIUM' | 'LOW';
  replacementDifficulty: 'HARD_TO_FILL' | 'DIFFICULT' | 'MODERATE' | 'EASY';
  requiredExperienceYears?: number | null;
  keyCompetencies?: string | null;
  impactDescription?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'REVIEW_DUE';
  reviewDate?: string | null;
  successorCount?: number;
  readyNowCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SuccessionCandidate {
  id: string;
  criticalPositionId: string;
  criticalPositionTitle?: string;
  candidateEmployeeId: string;
  candidateName?: string;
  candidateCode?: string;
  candidateDepartment?: string;
  candidateDesignation?: string;
  candidateGrade?: string;
  candidateAvatar?: string;
  readinessLevel: ReadinessLevel;
  readinessTargetDate?: string | null;
  strengths?: string | null;
  competencyGaps?: string | null;
  developmentPlan?: string | null;
  idpId?: string | null;
  idpTitle?: string | null;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  emergencySuccessor: boolean;
  status: 'ACTIVE' | 'NOMINATED' | 'PROMOTED' | 'TRANSFERRED' | 'WITHDRAWN';
  hrRemarks?: string | null;
  assessedBy?: string | null;
  assessedByName?: string | null;
  assessedAt?: string | null;
  createdAt: string;
}

export interface CareerHistoryItem {
  id: string;
  date: string;
  effectiveTo?: string | null;
  type: string;
  title: string;
  fromValue: string;
  toValue: string;
  reason: string;
  status: string;
  isCurrent?: boolean;
  isTemporary?: boolean;
  notes?: string | null;
  approvedBy?: string | null;
  referenceId?: string | null;
}

export interface MovementDashboardStats {
  pendingRequests: number;
  transfersThisMonth: number;
  promotionsThisMonth: number;
  demotionsCount: number;
  positionChangesCount: number;
  gradeChangesCount: number;
  managerChangesCount: number;
  activeTemporaryAssignments: number;
  pendingApprovalsCount: number;
  upcomingEffectiveMovements: number;
  criticalPositionsCount: number;
  totalSuccessorsCount: number;
  readyNowSuccessorsCount: number;
  successionBenchStrengthPct: number;
}

export interface MovementSettingsConfig {
  id?: string;
  companyId: string;
  requireHodApproval: boolean;
  requireHrApproval: boolean;
  requireManagementApprovalForPromotions: boolean;
  allowSelfRequest: boolean;
  maxTemporaryAssignmentMonths: number;
  autoExpireTemporaryAssignments: boolean;
  defaultHandoverDays: number;
  notificationEmails?: string | null;
}
