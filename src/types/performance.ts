export type PerformanceSubView =
  | 'dashboard'
  | 'cycles'
  | 'kpiLibrary'
  | 'employeeKras'
  | 'goals'
  | 'competencies'
  | 'templates'
  | 'reviews'
  | 'matrix'
  | 'pip'
  | 'increments'
  | 'reports'
  | 'settings';

export interface PerformanceCycle {
  id: string;
  companyId: string;
  cycleCode: string;
  cycleName: string;
  cycleType: 'ANNUAL' | 'HALF_YEARLY' | 'QUARTERLY' | 'MONTHLY' | 'PROBATIONARY' | 'PROJECT';
  locationId?: string | null;
  departmentId?: string | null;
  employeeCategoryId?: string | null;
  gradeId?: string | null;
  startDate: string;
  endDate: string;
  goalSettingStart?: string | null;
  goalSettingEnd?: string | null;
  selfAppraisalStart?: string | null;
  selfAppraisalEnd?: string | null;
  supervisorAppraisalStart?: string | null;
  supervisorAppraisalEnd?: string | null;
  hodReviewStart?: string | null;
  hodReviewEnd?: string | null;
  finalReviewDate?: string | null;
  status: 'DRAFT' | 'OPEN' | 'GOAL_SETTING' | 'SELF_ASSESSMENT' | 'SUPERVISOR_ASSESSMENT' | 'HOD_REVIEW' | 'CALIBRATION' | 'FINAL_REVIEW' | 'CLOSED' | 'CANCELLED';
  description?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface KpiKraLibraryItem {
  id: string;
  companyId: string;
  code: string;
  kraCategory: string;
  kpiName: string;
  description?: string | null;
  measurementMethod: 'NUMERIC' | 'PERCENTAGE' | 'AMOUNT' | 'QUANTITY' | 'RATIO' | 'RATING' | 'BOOLEAN';
  unitOfMeasurement?: string | null;
  formulaRule?: string | null;
  baseline: string | number;
  targetType?: string | null;
  direction: 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER' | 'RANGE';
  dataSource?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  positionId?: string | null;
  gradeId?: string | null;
  employeeCategoryId?: string | null;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  createdAt?: string;
}

export interface EmployeePerformanceKra {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  performanceCycleId: string;
  cycleName?: string;
  kpiId: string;
  kraCategory?: string | null;
  kpiName?: string | null;
  weightage: string | number;
  target: string | number;
  unit?: string | null;
  baseline?: string | number;
  actualAchievement: string | number;
  achievementPercentage: string | number;
  dueDate?: string | null;
  dataSource?: string | null;
  employeeRemarks?: string | null;
  managerRemarks?: string | null;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'SUBMITTED' | 'EVALUATED';
}

export interface PerformanceGoal {
  id: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  performanceCycleId: string;
  cycleName?: string;
  goalCategory: string;
  goalTitle: string;
  objective?: string | null;
  targetMetric?: string | null;
  weight: string | number;
  startDate?: string | null;
  dueDate?: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'NOT_ACHIEVED' | 'CANCELLED';
  achievementPercentage: string | number;
  evidenceUrl?: string | null;
  employeeComments?: string | null;
  managerComments?: string | null;
}

export interface CompetencyItem {
  id: string;
  companyId: string;
  competencyCode: string;
  competencyName: string;
  category: 'CORE' | 'LEADERSHIP' | 'FUNCTIONAL' | 'BEHAVIORAL';
  description?: string | null;
  applicableGradeId?: string | null;
  applicableCategoryId?: string | null;
  isActive: boolean;
}

export interface RatingScale {
  id: string;
  companyId: string;
  scaleCode: string;
  scaleName: string;
  scaleType: '5_POINT' | '4_POINT' | 'PERCENTAGE_BANDS';
  description?: string | null;
  isActive: boolean;
  bands?: RatingScaleBand[];
}

export interface RatingScaleBand {
  id: string;
  ratingScaleId: string;
  ratingLevel: string | number;
  ratingLabel: string;
  minScore: string | number;
  maxScore: string | number;
  description?: string | null;
  colorCode?: string | null;
  sortOrder?: number;
}

export interface PerformanceTemplate {
  id: string;
  companyId: string;
  templateCode: string;
  templateName: string;
  description?: string | null;
  gradeId?: string | null;
  employeeCategoryId?: string | null;
  departmentId?: string | null;
  ratingScaleId?: string | null;
  kraWeight: string | number;
  goalsWeight: string | number;
  competenciesWeight: string | number;
  attendanceWeight: string | number;
  isActive: boolean;
  sections?: PerformanceTemplateSection[];
}

export interface PerformanceTemplateSection {
  id: string;
  templateId: string;
  sectionKey: string;
  sectionTitle: string;
  weight: string | number;
  sortOrder: number;
  description?: string | null;
}

export interface PerformanceReview {
  id: string;
  companyId: string;
  performanceCycleId: string;
  cycleName?: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  templateId?: string | null;
  supervisorEmployeeId?: string | null;
  supervisorName?: string | null;
  hodEmployeeId?: string | null;
  hodName?: string | null;
  selfScore?: string | number | null;
  selfSubmittedAt?: string | null;
  supervisorScore?: string | number | null;
  supervisorSubmittedAt?: string | null;
  hodScore?: string | number | null;
  hodReviewedAt?: string | null;
  calculatedFinalScore: string | number;
  calibratedFinalScore?: string | number | null;
  finalRating?: string | null;
  potentialRating?: 'LOW' | 'MEDIUM' | 'HIGH';
  strengths?: string | null;
  areasForImprovement?: string | null;
  developmentNeeds?: string | null;
  employeeComments?: string | null;
  supervisorComments?: string | null;
  hodComments?: string | null;
  finalReviewerComments?: string | null;
  status: 'DRAFT' | 'SELF_APPRAISAL' | 'SUPERVISOR_REVIEW' | 'HOD_REVIEW' | 'CALIBRATION' | 'APPROVED' | 'FINALIZED' | 'REOPENED';
  finalizedAt?: string | null;
  items?: PerformanceReviewItem[];
}

export interface PerformanceReviewItem {
  id: string;
  reviewId: string;
  itemType: 'KRA' | 'GOAL' | 'COMPETENCY' | 'ATTENDANCE';
  referenceId?: string | null;
  title: string;
  weight: string | number;
  targetValue?: string | null;
  actualValue?: string | null;
  selfRating?: string | number | null;
  supervisorRating?: string | number | null;
  hodRating?: string | number | null;
  weightedScore: string | number;
  comments?: string | null;
}

export interface PerformanceCalibration {
  id: string;
  companyId: string;
  performanceCycleId: string;
  reviewId: string;
  employeeId: string;
  employeeName?: string;
  originalScore: string | number;
  originalRating: string;
  calibratedScore: string | number;
  calibratedRating: string;
  calibrationReason: string;
  calibratedBy: string;
  calibratedAt: string;
}

export interface PerformanceImprovementPlan {
  id: string;
  pipNumber: string;
  companyId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  performanceCycleId?: string | null;
  reason: string;
  performanceIssue: string;
  expectedStandard: string;
  improvementObjective: string;
  actionPlan: string;
  supportRequired?: string | null;
  durationWeeks: number;
  startDate: string;
  reviewDate: string;
  supervisorEmployeeId?: string | null;
  supervisorName?: string | null;
  hrResponsibleUserId?: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'UNDER_REVIEW' | 'EXTENDED' | 'SUCCESSFULLY_COMPLETED' | 'UNSUCCESSFUL' | 'CLOSED' | 'CANCELLED';
  outcome?: string | null;
  employeeComments?: string | null;
  managerComments?: string | null;
  milestones?: PipMilestone[];
}

export interface PipMilestone {
  id: string;
  pipId: string;
  milestoneTitle: string;
  dueDate: string;
  expectedOutcome?: string | null;
  actualOutcome?: string | null;
  status: 'PENDING' | 'ACHIEVED' | 'MISSED' | 'IN_PROGRESS';
  reviewRemarks?: string | null;
}

export interface PerformanceIncrementRecommendation {
  id: string;
  recommendationNumber: string;
  companyId: string;
  performanceCycleId: string;
  cycleName?: string;
  reviewId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
  currentSalary: string | number;
  currentGradeId?: string | null;
  currentDesignationId?: string | null;
  finalScore: string | number;
  finalRating: string;
  recommendedIncrementPct: string | number;
  recommendedIncrementAmount: string | number;
  recommendedEffectiveDate: string;
  reason: string;
  managerRecommendation?: string | null;
  hodRecommendation?: string | null;
  hrReviewRemarks?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HANDED_OFF_TO_PAYROLL';
  approvedBy?: string | null;
  approvedAt?: string | null;
  payrollRevisionId?: string | null;
}

export interface PerformancePromotionRecommendation {
  id: string;
  recommendationNumber: string;
  companyId: string;
  performanceCycleId: string;
  cycleName?: string;
  reviewId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  currentPositionId?: string | null;
  currentDesignationId?: string | null;
  currentDesignationName?: string | null;
  currentGradeId?: string | null;
  currentGradeName?: string | null;
  proposedPositionId?: string | null;
  proposedDesignationId?: string | null;
  proposedDesignationName?: string | null;
  proposedGradeId?: string | null;
  proposedGradeName?: string | null;
  finalScore: string | number;
  finalRating: string;
  recommendationReason: string;
  managerRecommendation?: string | null;
  hodRecommendation?: string | null;
  hrReviewRemarks?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HANDED_OFF_TO_MOVEMENT';
  effectiveDate: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

export interface PerformanceSettings {
  id: string;
  companyId: string;
  defaultCycleType: string;
  allowSelfAppraisal: boolean;
  requireHodReview: boolean;
  allowGoalCascading: boolean;
  defaultRatingScaleId?: string | null;
  enforce100PercentWeight: boolean;
  minPassingScore: string | number;
  pipTriggerScore: string | number;
}

export interface PerformanceIncrementSlab {
  id: string;
  companyId: string;
  slabName: string;
  minScore: string | number;
  maxScore: string | number;
  incrementPercentage: string | number;
  ratingLabel: string;
  allowPromotion: boolean;
  description?: string | null;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}
