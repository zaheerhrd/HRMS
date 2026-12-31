export type SuggestionStatus =
  | 'SUBMITTED'
  | 'ACKNOWLEDGED'
  | 'UNDER_REVIEW'
  | 'EVALUATION'
  | 'APPROVED'
  | 'REJECTED'
  | 'ON_HOLD'
  | 'IN_PROGRESS'
  | 'IMPLEMENTED'
  | 'CLOSED';

export type SuggestionCategory =
  | 'PRODUCTION_IMPROVEMENT'
  | 'COST_REDUCTION'
  | 'QUALITY_IMPROVEMENT'
  | 'WORKPLACE_SAFETY'
  | 'EMPLOYEE_WELFARE'
  | 'PROCESS_IMPROVEMENT'
  | 'ENERGY_CONSERVATION'
  | 'WASTE_REDUCTION'
  | 'CUSTOMER_SATISFACTION'
  | 'TECHNOLOGY_AUTOMATION'
  | 'HR_POLICIES_PROCEDURES'
  | 'GENERAL_SUGGESTIONS'
  | 'OTHER';

export type SuggestionPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type SuggestionFeasibility =
  | 'FEASIBLE'
  | 'FEASIBLE_WITH_MODIFICATIONS'
  | 'NOT_FEASIBLE'
  | 'FURTHER_INFO_REQUIRED';

export type SuggestionImplementationStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'DELAYED';

export type SuggestionRewardType =
  | 'CERTIFICATE'
  | 'CASH_BONUS'
  | 'GIFT'
  | 'RECOGNITION_AWARD'
  | 'OTHER';

export interface SuggestionAttachment {
  name: string;
  url: string;
  fileType?: string;
  fileSize?: number;
}

export interface SuggestionEvaluationItem {
  id: string;
  suggestionId: string;
  evaluatorUserId?: string | null;
  evaluatorName?: string | null;
  feasibility: SuggestionFeasibility;
  estimatedImplementationCost?: number | null;
  expectedCostSavings?: number | null;
  expectedProductivityImprovement?: string | null;
  expectedQualityImprovement?: string | null;
  safetyWelfareImpact?: string | null;
  implementationComplexity?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  evaluationComments: string;
  finalRecommendation: 'APPROVE' | 'REJECT' | 'HOLD' | 'MODIFY';
  evaluatedAt: string;
}

export interface SuggestionStatusHistoryItem {
  id: string;
  suggestionId: string;
  action: string;
  previousStatus?: string | null;
  newStatus: string;
  changedByUserId?: string | null;
  changedByName?: string | null;
  notes?: string | null;
  changedAt: string;
}

export interface SuggestionCommunicationItem {
  id: string;
  suggestionId: string;
  senderType: 'HR' | 'EMPLOYEE';
  senderUserId?: string | null;
  senderName?: string | null;
  isInternalNote: boolean;
  messageText: string;
  createdAt: string;
}

export interface SuggestionRewardItem {
  id: string;
  suggestionId: string;
  rewardType: SuggestionRewardType;
  rewardAmount?: number | null;
  recognitionDate: string;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface SuggestionItem {
  id: string;
  refNumber: string;
  trackingToken?: string | null; // Only returned to author on creation or during anonymous lookup
  companyId?: string | null;
  companyName?: string;
  employeeId?: string | null; // NULL if anonymous
  employeeName?: string | null; // NULL if anonymous
  employeeCode?: string | null; // NULL if anonymous
  departmentName?: string | null;
  isAnonymous: boolean;
  title: string;
  category: SuggestionCategory;
  description: string;
  problemIdentified?: string | null;
  proposedSolution?: string | null;
  expectedBenefits?: string | null;
  targetDepartmentId?: string | null;
  targetDepartmentName?: string | null;
  priority: SuggestionPriority;
  status: SuggestionStatus;
  assignedToDepartmentId?: string | null;
  assignedToDepartmentName?: string | null;
  assignedToUserId?: string | null;
  assignedToUserName?: string | null;
  targetImplementationDate?: string | null;
  actualImplementationDate?: string | null;
  implementationStatus?: SuggestionImplementationStatus | null;
  implementationNotes?: string | null;
  attachments?: SuggestionAttachment[] | null;
  evaluation?: SuggestionEvaluationItem | null;
  history?: SuggestionStatusHistoryItem[];
  communications?: SuggestionCommunicationItem[];
  reward?: SuggestionRewardItem | null;
  createdAt: string;
  updatedAt: string;
}

export interface SuggestionStats {
  totalSuggestions: number;
  newCount: number;
  underReviewCount: number;
  evaluationCount: number;
  approvedCount: number;
  inProgressCount: number;
  implementedCount: number;
  rejectedCount: number;
  onHoldCount: number;
  closedCount: number;
  anonymousCount: number;
  identifiedCount: number;
  implementationRate: number;
  totalEstimatedSavings: number;
}

export interface CreateSuggestionInput {
  companyId?: string | null;
  title: string;
  category: SuggestionCategory;
  description: string;
  problemIdentified?: string | null;
  proposedSolution?: string | null;
  expectedBenefits?: string | null;
  targetDepartmentId?: string | null;
  isAnonymous?: boolean;
  attachments?: SuggestionAttachment[];
}

export interface EvaluateSuggestionInput {
  feasibility: SuggestionFeasibility;
  estimatedImplementationCost?: number | null;
  expectedCostSavings?: number | null;
  expectedProductivityImprovement?: string | null;
  expectedQualityImprovement?: string | null;
  safetyWelfareImpact?: string | null;
  implementationComplexity?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  evaluationComments: string;
  finalRecommendation: 'APPROVE' | 'REJECT' | 'HOLD' | 'MODIFY';
}

export interface UpdateImplementationInput {
  targetImplementationDate?: string | null;
  actualImplementationDate?: string | null;
  implementationStatus: SuggestionImplementationStatus;
  implementationNotes?: string | null;
  responsibleDepartmentId?: string | null;
  implementationOwnerId?: string | null;
}

export interface CommunicateSuggestionInput {
  messageText: string;
  isInternalNote?: boolean;
}

export interface RewardSuggestionInput {
  rewardType: SuggestionRewardType;
  rewardAmount?: number | null;
  recognitionDate?: string | null;
  remarks?: string | null;
}
