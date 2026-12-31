export type TrainingSubView =
  | 'dashboard'
  | 'programs'
  | 'quizzes'
  | 'providers'
  | 'trainers'
  | 'sessions'
  | 'calendar'
  | 'enrollment'
  | 'attendance'
  | 'costs'
  | 'evaluations'
  | 'certifications'
  | 'needs'
  | 'requests'
  | 'skills'
  | 'idp'
  | 'reports'
  | 'settings';

export interface TrainingDashboardStats {
  programsCount: number;
  sessionsCount: number;
  upcomingSessionsCount: number;
  trainedEmployeesCount: number;
  totalTrainingHours: number;
  totalTrainingCost: number;
  pendingRequestsCount: number;
  openNeedsCount: number;
  activeCertificationsCount: number;
  expiringCertificationsCount: number;
  activeIdpsCount: number;
}

export interface TrainingProgram {
  id: string;
  companyId: string;
  programCode: string;
  programName: string;
  category: 'TECHNICAL' | 'SOFT_SKILLS' | 'COMPLIANCE' | 'LEADERSHIP' | 'ORIENTATION' | 'HEALTH_SAFETY' | 'SALES' | 'OTHER';
  trainingType: 'INTERNAL' | 'EXTERNAL' | 'HYBRID' | 'ONLINE' | 'E_LEARNING';
  deliveryMethod: 'CLASSROOM' | 'VIRTUAL' | 'WORKSHOP' | 'ON_THE_JOB' | 'SELF_PACED';
  durationHours: string;
  description?: string;
  objectives?: string;
  learningOutcomes?: string;
  targetAudience?: string;
  applicableGradeId?: string;
  applicableDepartmentId?: string;
  applicableCategoryId?: string;
  competencyId?: string;
  isCertificationApplicable: boolean;
  validityMonths: number;
  isActive: boolean;
  status: string;
  remarks?: string;
  createdAt: string;
  departmentName?: string;
  competencyName?: string;
}

export interface TrainingProvider {
  id: string;
  companyId: string;
  providerCode: string;
  providerName: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
  city?: string;
  country?: string;
  contractReference?: string;
  rating: string;
  status: 'ACTIVE' | 'INACTIVE' | 'BLACKLISTED';
  specializations?: string;
  remarks?: string;
  createdAt: string;
}

export interface TrainingTrainer {
  id: string;
  companyId: string;
  trainerType: 'INTERNAL' | 'EXTERNAL';
  employeeId?: string;
  providerId?: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  specializationArea?: string;
  bio?: string;
  hourlyRate?: string;
  averageRating: string;
  status: 'ACTIVE' | 'INACTIVE';
  remarks?: string;
  employeeCode?: string;
  employeeDesignation?: string;
  providerName?: string;
  createdAt: string;
}

export interface TrainingSession {
  id: string;
  companyId: string;
  batchNumber: string;
  sessionTitle: string;
  programId: string;
  trainerId?: string;
  providerId?: string;
  locationId?: string;
  venueName?: string;
  deliveryMode: 'CLASSROOM' | 'VIRTUAL' | 'HYBRID';
  virtualMeetingUrl?: string;
  startDate: string;
  endDate: string;
  dailyStartTime?: string;
  dailyEndTime?: string;
  totalDurationHours: string;
  maxCapacity: number;
  enrolledCount: number;
  status: 'SCHEDULED' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'POSTPONED';
  budgetAllocated: string;
  actualCost: string;
  passingScorePercentage: string;
  notes?: string;
  createdAt: string;
  programCode?: string;
  programName?: string;
  category?: string;
  trainerName?: string;
  locationName?: string;
  participantsCount?: number;
}

export interface TrainingParticipant {
  id: string;
  sessionId: string;
  employeeId: string;
  nominationType: 'MANAGER' | 'SELF' | 'HR' | 'MANDATORY' | 'PIP';
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  approvedAt?: string;
  completionStatus: 'ENROLLED' | 'ATTENDING' | 'COMPLETED' | 'FAILED' | 'DROPPED';
  preTestScore?: string;
  postTestScore?: string;
  attendancePercentage: string;
  certificateIssued: boolean;
  remarks?: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  designationName?: string;
}

export interface TrainingAttendanceRecord {
  id: string;
  sessionId: string;
  employeeId: string;
  attendanceDate: string;
  isPresent: boolean;
  hoursAttended: string;
  remarks?: string;
  employeeCode?: string;
  employeeName?: string;
}

export interface TrainingCostRecord {
  id: string;
  sessionId: string;
  costCategory: 'VENUE' | 'TRAINER_FEE' | 'MATERIALS' | 'CATERING' | 'TRAVEL' | 'CERTIFICATION_FEE' | 'MISCELLANEOUS';
  description: string;
  amount: string;
  currency: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  isPaid: boolean;
  notes?: string;
}

export interface TrainingEvaluationRecord {
  id: string;
  sessionId: string;
  employeeId: string;
  evaluationLevel: 'LEVEL_1_REACTION' | 'LEVEL_2_LEARNING' | 'LEVEL_3_BEHAVIOR';
  trainerRating: number;
  contentRating: number;
  facilitiesRating: number;
  overallRating: number;
  keyLearnings?: string;
  applicabilityToWork?: string;
  recommendToColleagues: boolean;
  feedbackComments?: string;
  submittedAt: string;
  employeeName?: string;
}

export interface TrainingCertificationRecord {
  id: string;
  companyId: string;
  certificateNumber: string;
  employeeId: string;
  programId: string;
  sessionId?: string;
  certificateName: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate?: string;
  scorePercentage?: string;
  grade?: string;
  status: 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'REVOKED';
  documentUrl?: string;
  remarks?: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  programName?: string;
}

export interface TrainingNeedRecord {
  id: string;
  companyId: string;
  employeeId: string;
  source: 'PERFORMANCE_APPRAISAL' | 'PIP' | 'PROBATION_REVIEW' | 'MANAGER_REQUEST' | 'EMPLOYEE_REQUEST' | 'SKILL_GAP';
  competencyId?: string;
  skillArea: string;
  justification: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  recommendedProgramId?: string;
  targetTimeline?: string;
  status: 'IDENTIFIED' | 'ASSIGNED' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  competencyName?: string;
  programName?: string;
}

export interface TrainingRequestRecord {
  id: string;
  companyId: string;
  requestNumber: string;
  employeeId: string;
  needId?: string;
  programId?: string;
  externalCourseTitle?: string;
  providerName?: string;
  estimatedCost: string;
  reason: string;
  urgency: 'NORMAL' | 'HIGH' | 'CRITICAL';
  approvalStatus: 'DRAFT' | 'SUBMITTED' | 'MANAGER_APPROVED' | 'HR_APPROVED' | 'REJECTED' | 'CANCELLED';
  managerEmployeeId?: string;
  managerComments?: string;
  hrComments?: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  programName?: string;
  createdAt: string;
}

export interface SkillMasterRecord {
  id: string;
  companyId: string;
  skillCode: string;
  skillName: string;
  category: 'TECHNICAL' | 'FUNCTIONAL' | 'BEHAVIORAL' | 'LEADERSHIP';
  description?: string;
  standardProficiencyRequired: number;
  isActive: boolean;
}

export interface EmployeeSkillAssessmentRecord {
  id: string;
  employeeId: string;
  skillId: string;
  currentProficiency: number;
  requiredProficiency: number;
  proficiencyGap: number;
  lastAssessedDate: string;
  evidenceReference?: string;
  developmentAction?: string;
  skillCode?: string;
  skillName?: string;
  category?: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
}

export interface IndividualDevelopmentPlanRecord {
  id: string;
  companyId: string;
  employeeId: string;
  planTitle: string;
  developmentObjective: string;
  competencyId?: string;
  targetDate: string;
  reviewDate?: string;
  mentorEmployeeId?: string;
  progressPercentage: string;
  status: 'DRAFT' | 'APPROVED' | 'ACTIVE' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  notes?: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string;
  mentorName?: string;
  competencyName?: string;
  activitiesCount?: number;
  activities?: IdpActivityRecord[];
}

export interface IdpActivityRecord {
  id: string;
  idpId: string;
  activityType: 'TRAINING' | 'COACHING' | 'MENTORING' | 'JOB_ROTATION' | 'PROJECT' | 'SELF_STUDY';
  title: string;
  description?: string;
  programId?: string;
  targetDate?: string;
  progressPercentage: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  outcome?: string;
  programName?: string;
}

export interface TrainingSettingRecord {
  id: string;
  companyId: string;
  passingScorePercentage: string;
  annualTrainingHoursTarget: number;
  certExpiryWarningDays: number;
  allowSelfNomination: boolean;
  requireManagerApproval: boolean;
  defaultEvaluationScale: string;
  updatedAt: string;
}
