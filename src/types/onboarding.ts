export type OnboardingStatus =
  | 'INITIATED'
  | 'PRE_JOINING'
  | 'JOINING_PENDING'
  | 'JOINED'
  | 'DOCUMENT_VERIFICATION'
  | 'REGISTRATION_PENDING'
  | 'ALLOCATION_PENDING'
  | 'TASKS_IN_PROGRESS'
  | 'PROBATION_SETUP'
  | 'COMPLETED'
  | 'ON_HOLD'
  | 'CANCELLED';

export type JoiningStatus = 'PENDING' | 'JOINED' | 'NO_SHOW' | 'DELAYED' | 'CANCELLED';

export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'WAIVED' | 'NOT_APPLICABLE' | 'OVERDUE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type DocumentVerificationStatus =
  | 'REQUIRED'
  | 'SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED'
  | 'NOT_APPLICABLE'
  | 'WAIVED';

export type IdCardStatus =
  | 'PENDING'
  | 'ISSUED'
  | 'ACTIVE'
  | 'LOST'
  | 'DAMAGED'
  | 'REPLACED'
  | 'RETURNED'
  | 'CANCELLED';

export type AssetRequestStatus = 'REQUESTED' | 'APPROVED' | 'ALLOCATED' | 'ISSUED' | 'REJECTED' | 'RETURNED';
export type AccessRequestStatus = 'REQUESTED' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED' | 'NOT_REQUIRED';
export type OrientationStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'RESCHEDULED' | 'MISSED';
export type ProbationStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'CONFIRMATION_DUE'
  | 'EXTENDED'
  | 'CONFIRMED'
  | 'NOT_CONFIRMED'
  | 'CLOSED';

export interface OnboardingRecord {
  id: string;
  onboardingNumber: string;
  candidateId: string;
  applicationId: string;
  offerId?: string | null;
  requisitionId?: string | null;
  vacancyId?: string | null;
  employeeId?: string | null;
  companyId: string;
  locationId: string;
  departmentId: string;
  sectionId?: string | null;
  positionId: string;
  designationId: string;
  gradeId?: string | null;
  employmentTypeId?: string | null;
  employeeCategoryId?: string | null;
  reportingManagerEmployeeId?: string | null;
  shiftId?: string | null;
  expectedJoiningDate: string;
  actualJoiningDate?: string | null;
  onboardingStartDate: string;
  onboardingCompletionDate?: string | null;
  status: OnboardingStatus;
  joiningStatus: JoiningStatus;
  remarks?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt: string;
  updatedAt: string;

  // Joined metadata
  candidate?: {
    candidateNumber: string;
    fullName: string;
    email: string;
    mobile: string;
    identityNumber?: string;
    city?: string;
  };
  employee?: {
    employeeId: string;
    fullName: string;
    officialEmail?: string;
  };
  offer?: {
    offerNumber: string;
    baseSalary: string;
    grossSalary: string;
    offerStatus: string;
  };
  company?: { companyName: string; companyCode: string };
  location?: { locationName: string };
  department?: { departmentName: string };
  section?: { sectionName: string };
  position?: { positionTitle: string; positionCode: string };
  designation?: { designationName: string };
  grade?: { gradeName: string; gradeCode?: string };
  employmentType?: { typeName: string };
  shift?: { shiftName: string; startTime: string; endTime: string; graceMinutesIn?: number };
  reportingManager?: { employeeId: string; fullName: string };
  tasksCount?: {
    total: number;
    completed: number;
    pending: number;
    mandatoryPending: number;
  };
}

export interface OnboardingChecklistConfig {
  id: string;
  companyId?: string | null;
  itemCode: string;
  itemName: string;
  category: string;
  description?: string | null;
  responsibleDepartment: string;
  isMandatory: boolean;
  defaultDueDays: number;
  sortOrder: number;
  status: string;
  createdAt: string;
}

export interface OnboardingTask {
  id: string;
  onboardingId: string;
  taskType: string;
  taskName: string;
  description?: string | null;
  responsibleDepartment: string;
  responsibleUserId?: string | null;
  dueDate?: string | null;
  completedDate?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  isMandatory: boolean;
  isWaived: boolean;
  waiverReason?: string | null;
  waivedByUserId?: string | null;
  waivedAt?: string | null;
  completedByUserId?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;

  responsibleUser?: { firstName: string; lastName: string; email: string };
  waivedByUser?: { firstName: string; lastName: string };
  completedByUser?: { firstName: string; lastName: string };
}

export interface OnboardingDocumentVerification {
  id: string;
  onboardingId: string;
  candidateId?: string | null;
  employeeId?: string | null;
  documentType: string;
  documentTitle: string;
  documentReference?: string | null;
  fileUrl?: string | null;
  submittedDate?: string | null;
  status: DocumentVerificationStatus;
  isMandatory: boolean;
  verifiedByUserId?: string | null;
  verificationDate?: string | null;
  rejectionReason?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;

  verifiedByUser?: { firstName: string; lastName: string };
}

export interface EmployeeIdCard {
  id: string;
  onboardingId?: string | null;
  employeeId: string;
  cardNumber: string;
  cardType: string;
  issueDate: string;
  issuedByUserId?: string | null;
  cardStatus: IdCardStatus;
  replacementDate?: string | null;
  replacementReason?: string | null;
  returnDate?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;

  employee?: { employeeId: string; fullName: string };
}

export interface OnboardingAssetRequest {
  id: string;
  onboardingId: string;
  employeeId?: string | null;
  assetCategory: string;
  itemName: string;
  specifications?: string | null;
  serialNumber?: string | null;
  assetTag?: string | null;
  status: AssetRequestStatus;
  requestedDate: string;
  issuedDate?: string | null;
  issuedByUserId?: string | null;
  acknowledgedByEmployee: boolean;
  acknowledgementDate?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingUniformPpe {
  id: string;
  onboardingId: string;
  employeeId?: string | null;
  itemType: string;
  itemName: string;
  sizeSpec?: string | null;
  quantity: number;
  issueDate?: string | null;
  issuedByUserId?: string | null;
  acknowledgedByEmployee: boolean;
  status: string;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingAccessRequest {
  id: string;
  onboardingId: string;
  employeeId?: string | null;
  accessType: string;
  systemName: string;
  accountIdentifier?: string | null;
  requestedDate: string;
  requestedByUserId?: string | null;
  responsibleUserId?: string | null;
  status: AccessRequestStatus;
  completedDate?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeOrientation {
  id: string;
  onboardingId: string;
  employeeId?: string | null;
  orientationDate: string;
  locationVenue?: string | null;
  trainerName?: string | null;
  topicsCovered?: string | null;
  employeeAttended: boolean;
  employeeAcknowledged: boolean;
  acknowledgementDate?: string | null;
  status: OrientationStatus;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeePolicyAcknowledgement {
  id: string;
  onboardingId?: string | null;
  employeeId: string;
  policyId: string;
  policyCode: string;
  policyName: string;
  policyVersion: string;
  acknowledgementDate?: string | null;
  acknowledgementMethod: string;
  status: string;
  notes?: string | null;
  createdAt: string;
}

export interface EmployeeProbationRecord {
  id: string;
  onboardingId?: string | null;
  employeeId: string;
  probationRequired: boolean;
  probationStartDate: string;
  probationPeriodMonths: number;
  probationEndDate: string;
  confirmationDueDate: string;
  reportingManagerEmployeeId?: string | null;
  status: ProbationStatus;
  reviewNotes?: string | null;
  evaluationDate?: string | null;
  evaluatedByUserId?: string | null;
  extendedUntilDate?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;

  employee?: { employeeId: string; fullName: string };
  reportingManager?: { employeeId: string; fullName: string };
}

export interface OnboardingStatusHistory {
  id: string;
  onboardingId: string;
  previousStatus?: string | null;
  newStatus: string;
  changeReason: string;
  changedByUserId?: string | null;
  createdAt: string;

  changedByUser?: { firstName: string; lastName: string };
}

export interface OnboardingStats {
  totalOnboardings: number;
  activeOnboardings: number;
  pendingJoinings: number;
  joinedToday: number;
  pendingRegistration: number;
  pendingDocuments: number;
  pendingTasks: number;
  overdueTasks: number;
  pendingIdCards: number;
  pendingAssets: number;
  pendingUniformPpe: number;
  pendingAccess: number;
  employeesInProbation: number;
  completedOnboardings: number;
  avgCompletionRate: number;
}
