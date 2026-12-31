export type SurveyStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED';

export type SurveyCategory =
  | 'EMPLOYEE_SATISFACTION'
  | 'WORKPLACE_ENVIRONMENT'
  | 'MANAGEMENT_FEEDBACK'
  | 'SUPERVISOR_HOD_FEEDBACK'
  | 'HR_SERVICES_FEEDBACK'
  | 'EMPLOYEE_ENGAGEMENT'
  | 'HEALTH_SAFETY'
  | 'TRAINING_NEEDS'
  | 'POLICY_FEEDBACK'
  | 'WELFARE_FACILITIES'
  | 'GENERAL_FEEDBACK'
  | 'OTHER';

export type SurveyTargetType = 'ALL' | 'MANAGEMENT' | 'CUSTOM';

export type SurveyQuestionType =
  | 'SINGLE_CHOICE'
  | 'MULTIPLE_CHOICE'
  | 'RATING_SCALE'
  | 'YES_NO'
  | 'AGREEMENT_SCALE'
  | 'TEXT_RESPONSE'
  | 'SHORT_ANSWER';

export type SurveyRecipientStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export interface SurveyQuestionOptionInput {
  id?: string;
  optionText: string;
  displayOrder?: number;
}

export interface SurveyQuestionConfig {
  minRating?: number;
  maxRating?: number;
  minLabel?: string;
  maxLabel?: string;
}

export interface SurveyQuestionInput {
  id?: string;
  questionText: string;
  questionType: SurveyQuestionType;
  description?: string;
  isRequired?: boolean;
  displayOrder?: number;
  config?: SurveyQuestionConfig;
  options?: (string | SurveyQuestionOptionInput)[];
}

export interface SurveyQuestionItem {
  id: string;
  surveyId: string;
  questionText: string;
  questionType: SurveyQuestionType;
  description?: string | null;
  isRequired: boolean;
  displayOrder: number;
  config?: SurveyQuestionConfig | null;
  options?: {
    id: string;
    questionId: string;
    surveyId: string;
    optionText: string;
    displayOrder: number;
  }[];
}

export interface SurveyItem {
  id: string;
  companyId?: string | null;
  companyName?: string;
  title: string;
  description: string;
  category: SurveyCategory;
  instructions?: string | null;
  status: SurveyStatus;
  startDate: string;
  closingDate: string;
  isAnonymous: boolean;
  allowMultipleSubmissions: boolean;
  allowEditingBeforeClosing: boolean;
  showResultsToParticipants: boolean;
  isMandatory: boolean;
  estimatedMinutes?: number | null;
  targetType: SurveyTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployeeIds?: string[] | null;
  totalEligibleCount: number;
  totalResponsesCount: number;
  participationPercentage?: number;
  questionsCount?: number;
  questions?: SurveyQuestionItem[];
  // Recipient status for the authenticated user
  recipientStatus?: SurveyRecipientStatus;
  startedAt?: string | null;
  completedAt?: string | null;
  draftAnswers?: Record<string, any> | null;
  createdBy?: string | null;
  publishedAt?: string | null;
  closedAt?: string | null;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SurveyStats {
  totalSurveys: number;
  draftCount: number;
  scheduledCount: number;
  activeCount: number;
  closedCount: number;
  archivedCount: number;
  totalEligibleParticipants: number;
  totalResponsesReceived: number;
  overallParticipationRate: number;
}

export interface SurveyQuestionAnalytics {
  questionId: string;
  questionText: string;
  questionType: SurveyQuestionType;
  isRequired: boolean;
  totalAnswers: number;
  // For Choice, Yes/No, Agreement Scale
  optionsBreakdown?: {
    optionId?: string;
    optionText: string;
    count: number;
    percentage: number;
  }[];
  // For Rating Scale
  averageRating?: number;
  minRating?: number;
  maxRating?: number;
  ratingDistribution?: {
    rating: number;
    count: number;
    percentage: number;
  }[];
  // For Text & Short Answer
  textResponses?: {
    text: string;
    submittedAt: string;
    employeeName?: string | null; // null if anonymous
    employeeCode?: string | null; // null if anonymous
    departmentName?: string | null; // null if anonymous
  }[];
}

export interface SurveyAnalyticsResponse {
  survey: SurveyItem;
  totalEligible: number;
  totalResponses: number;
  participationPercentage: number;
  questionsAnalytics: SurveyQuestionAnalytics[];
}

export interface SurveySubmissionAnswer {
  questionId: string;
  selectedOptionIds?: string[];
  numericRating?: number;
  textAnswer?: string;
}

export interface SubmitSurveyInput {
  answers: SurveySubmissionAnswer[];
}
