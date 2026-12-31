export type QuizQuestionType =
  | 'MULTIPLE_CHOICE_SINGLE'
  | 'MULTIPLE_CHOICE_MULTIPLE'
  | 'TRUE_FALSE'
  | 'YES_NO'
  | 'SHORT_ANSWER'
  | 'DESCRIPTIVE'
  | 'RATING_SCALE';

export type QuizDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type QuizStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';

export type QuizTargetType =
  | 'ALL'
  | 'COMPANIES'
  | 'LOCATIONS'
  | 'DEPARTMENTS'
  | 'SECTIONS'
  | 'DESIGNATIONS'
  | 'EMPLOYEES'
  | 'ENROLLED_TRAINING';

export type QuizShowResultsMode =
  | 'IMMEDIATELY'
  | 'AFTER_EVALUATION'
  | 'AFTER_CLOSING'
  | 'MANUAL';

export type QuizScoringMethod = 'HIGHEST_SCORE' | 'LATEST_SCORE';

export type QuizAssignmentStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED';

export type QuizAttemptEvaluationStatus =
  | 'AUTO_EVALUATED'
  | 'EVALUATION_PENDING'
  | 'FULLY_EVALUATED';

export type QuizAttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT' | 'CANCELLED';

export type EmployeeQuizCardStatus =
  | 'UPCOMING'
  | 'AVAILABLE'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'EVALUATION_PENDING'
  | 'PASSED'
  | 'FAILED'
  | 'EXPIRED';

export interface QuestionOption {
  id: string;
  optionText: string;
  isCorrect?: boolean;
}

export interface QuestionBankItem {
  id: string;
  companyId: string;
  category: string;
  topic?: string | null;
  difficultyLevel: QuizDifficulty;
  questionType: QuizQuestionType;
  questionText: string;
  instructions?: string | null;
  answerOptionsJson?: QuestionOption[] | null;
  correctAnswersJson?: string[] | null;
  defaultMarks: number;
  allowPartialMarks: boolean;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface QuizQuestionItem {
  id: string;
  quizId: string;
  questionBankId?: string | null;
  questionType: QuizQuestionType;
  questionText: string;
  instructions?: string | null;
  answerOptionsJson?: QuestionOption[] | null;
  correctAnswersJson?: string[] | null; // Omitted in candidate payloads!
  marks: number;
  allowPartialMarks: boolean;
  displayOrder: number;
  isMandatory: boolean;
  explanation?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
}

export interface QuizItem {
  id: string;
  companyId: string;
  programId?: string | null;
  programCode?: string | null;
  programName?: string | null;
  sessionId?: string | null;
  sessionTitle?: string | null;
  sessionCode?: string | null;
  quizCode: string;
  title: string;
  description?: string | null;
  topic?: string | null;
  instructions?: string | null;
  totalMarks: number;
  passingPercentage: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  startDate: string;
  closingDate: string;
  targetType: QuizTargetType;
  targetCompanies?: string[] | null;
  targetLocations?: string[] | null;
  targetDepartments?: string[] | null;
  targetSections?: string[] | null;
  targetDesignations?: string[] | null;
  targetEmployees?: string[] | null;
  isMandatory: boolean;
  randomizeQuestions: boolean;
  allowReviewAnswers: boolean;
  showResultsMode: QuizShowResultsMode;
  scoringMethod: QuizScoringMethod;
  retakeWaitingHours: number;
  status: QuizStatus;
  questionsCount?: number;
  assignedCount?: number;
  completedCount?: number;
  passedCount?: number;
  failedCount?: number;
  evaluationPendingCount?: number;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuizAttemptAnswerItem {
  id: string;
  attemptId: string;
  questionId: string;
  questionType: QuizQuestionType;
  questionTextSnapshot?: string | null;
  employeeAnswerJson?: any;
  isCorrect?: boolean | null;
  marksAwarded: number;
  maxMarks: number;
  evaluatorFeedback?: string | null;
  evaluatedBy?: string | null;
  evaluatedAt?: string | null;
}

export interface QuizAttemptItem {
  id: string;
  quizId: string;
  quizTitle?: string;
  quizCode?: string;
  assignmentId?: string | null;
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  departmentName?: string | null;
  attemptNumber: number;
  startedAt: string;
  submittedAt?: string | null;
  durationSeconds: number;
  totalScoreObtained: number;
  maxPossibleScore: number;
  percentageObtained: number;
  isPassed: boolean;
  evaluationStatus: QuizAttemptEvaluationStatus;
  evaluatorUserId?: string | null;
  evaluatorName?: string | null;
  evaluatorRemarks?: string | null;
  evaluatedAt?: string | null;
  status: QuizAttemptStatus;
  answers?: QuizAttemptAnswerItem[];
}

export interface EmployeeQuizCard {
  quizId: string;
  quizCode: string;
  title: string;
  description?: string | null;
  topic?: string | null;
  programName?: string | null;
  sessionTitle?: string | null;
  timeLimitMinutes: number;
  maxAttempts: number;
  attemptsUsed: number;
  bestScore?: number | null;
  latestScore?: number | null;
  isPassed?: boolean | null;
  startDate: string;
  closingDate: string;
  isMandatory: boolean;
  cardStatus: EmployeeQuizCardStatus;
  canStart: boolean;
  canRetake: boolean;
  activeAttemptId?: string | null;
  latestAttemptId?: string | null;
}

export interface QuizDashboardStats {
  totalQuizzes: number;
  publishedQuizzes: number;
  scheduledQuizzes: number;
  activeQuizzes: number;
  closedQuizzes: number;
  totalAssignedEmployees: number;
  completedAttempts: number;
  pendingAttempts: number;
  passedEmployees: number;
  failedEmployees: number;
  evaluationPending: number;
}
