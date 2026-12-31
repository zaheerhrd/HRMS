// Phase 3: Recruitment & Hiring Types

export type RequisitionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'CLOSED';

export type VacancyStatus = 'OPEN' | 'ON_HOLD' | 'CLOSED' | 'CANCELLED';

export type CandidateStatus =
  | 'AVAILABLE'
  | 'IN_PROCESS'
  | 'SHORTLISTED'
  | 'SELECTED'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED'
  | 'BLACKLISTED';

export type ApplicationStage =
  | 'NEW'
  | 'SCREENING'
  | 'SHORTLISTED'
  | 'TEST'
  | 'INTERVIEW'
  | 'SELECTION'
  | 'OFFER'
  | 'PRE_EMPLOYMENT'
  | 'JOINING'
  | 'JOINED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type ApplicationStatus =
  | 'NEW'
  | 'IN_REVIEW'
  | 'SCREENED'
  | 'SHORTLISTED'
  | 'TEST_SCHEDULED'
  | 'INTERVIEW_SCHEDULED'
  | 'RECOMMENDED'
  | 'OFFER_PENDING'
  | 'OFFER_ISSUED'
  | 'OFFER_ACCEPTED'
  | 'OFFER_REJECTED'
  | 'CHECKLIST_PENDING'
  | 'READY_TO_JOIN'
  | 'JOINED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'ON_HOLD';

export type InterviewType =
  | 'HR Interview'
  | 'Technical Interview'
  | 'Department Interview'
  | 'Management Interview'
  | 'Final Interview';

export type InterviewMode = 'In-Person' | 'Video Call' | 'Phone';

export type InterviewStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'RESCHEDULED'
  | 'NO_SHOW';

export type ScreeningResult = 'PASS' | 'FAIL' | 'HOLD';

export type AssessmentResult = 'PASS' | 'FAIL' | 'HOLD';

export type OfferStatus =
  | 'DRAFT'
  | 'APPROVAL_PENDING'
  | 'APPROVED'
  | 'ISSUED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'WITHDRAWN';

export type VerificationStatus =
  | 'PENDING'
  | 'VERIFIED'
  | 'REJECTED'
  | 'NOT_REQUIRED'
  | 'OVERRIDDEN';

export interface CandidateSource {
  id: string;
  sourceCode: string;
  sourceName: string;
  sourceType: string;
  description?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface RecruitmentAgency {
  id: string;
  companyId?: string | null;
  agencyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address?: string | null;
  commissionTerms?: string | null;
  agreementReference?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface JobDescription {
  id: string;
  companyId: string;
  companyName?: string;
  companyCode?: string;
  positionId?: string | null;
  positionTitle?: string;
  designationId: string;
  designationName?: string;
  departmentId: string;
  departmentName?: string;
  jdCode: string;
  jobTitle: string;
  jobPurpose: string;
  keyResponsibilities: string;
  keyPerformanceIndicators?: string | null;
  requiredQualification: string;
  requiredExperience: string;
  requiredSkills: string;
  behavioralCompetencies?: string | null;
  workingConditions?: string | null;
  version: string;
  isCurrent: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface ManpowerRequisition {
  id: string;
  requisitionNumber: string;
  companyId: string;
  companyName?: string;
  locationId: string;
  locationName?: string;
  departmentId: string;
  departmentName?: string;
  sectionId?: string | null;
  sectionName?: string;
  positionId: string;
  positionTitle?: string;
  designationId: string;
  designationName?: string;
  gradeId?: string | null;
  gradeName?: string;
  employmentTypeId?: string | null;
  employmentTypeName?: string;
  employeeCategoryId?: string | null;
  employeeCategoryName?: string;
  requisitionType: 'New Position' | 'Replacement';
  replacementForEmployeeId?: string | null;
  replacementEmployeeName?: string;
  requiredHeadcount: number;
  targetJoiningDate: string;
  minSalary?: string | number | null;
  maxSalary?: string | number | null;
  justificationReason: string;
  requiredQualification?: string | null;
  requiredExperience?: string | null;
  requiredSkills?: string | null;
  requestedByUserId: string;
  requestedByName?: string;
  requestDate: string;
  status: RequisitionStatus;
  workflowId?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequisitionApproval {
  id: string;
  requisitionId: string;
  levelOrder: number;
  levelName: string;
  approverUserId: string;
  approverName?: string;
  action: 'APPROVED' | 'REJECTED' | 'RETURNED' | 'DELEGATED';
  comments?: string | null;
  actionDate: string;
}

export interface Vacancy {
  id: string;
  vacancyCode: string;
  requisitionId?: string | null;
  requisitionNumber?: string;
  companyId: string;
  companyName?: string;
  locationId: string;
  locationName?: string;
  departmentId: string;
  departmentName?: string;
  sectionId?: string | null;
  sectionName?: string;
  positionId: string;
  positionTitle?: string;
  designationId: string;
  designationName?: string;
  gradeId?: string | null;
  gradeName?: string;
  jdId?: string | null;
  vacancyTitle: string;
  approvedHeadcount: number;
  currentFilledHeadcount?: number;
  joinedCount?: number;
  availableVacancies?: number;
  candidatesInProcess?: number;
  isFilled?: boolean;
  publishedDate: string;
  targetClosureDate?: string | null;
  recruiterUserId?: string | null;
  recruiterName?: string;
  postingChannels?: string | null;
  status: VacancyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Candidate {
  id: string;
  candidateNumber: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  fullName: string;
  fatherName?: string | null;
  identityNumber?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  mobile: string;
  email: string;
  city?: string | null;
  province?: string | null;
  country?: string | null;
  currentEmployer?: string | null;
  currentDesignation?: string | null;
  currentSalary?: string | number | null;
  expectedSalary?: string | number | null;
  noticePeriodDays?: number | null;
  totalExperienceYears?: string | number | null;
  relevantExperienceYears?: string | number | null;
  highestQualification?: string | null;
  primarySkills?: string | null;
  sourceId?: string | null;
  sourceName?: string;
  candidateStatus: CandidateStatus;
  convertedEmployeeId?: string | null;
  convertedEmployeeCode?: string;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateApplication {
  id: string;
  applicationNumber: string;
  candidateId: string;
  candidateName?: string;
  candidateEmail?: string;
  candidateMobile?: string;
  currentEmployer?: string;
  totalExperienceYears?: string | number;
  expectedSalary?: string | number;
  vacancyId: string;
  vacancyTitle?: string;
  positionTitle?: string;
  departmentName?: string;
  locationName?: string;
  applicationDate: string;
  sourceId?: string | null;
  sourceName?: string;
  agencyId?: string | null;
  agencyName?: string;
  recruiterUserId?: string | null;
  recruiterName?: string;
  currentStage: ApplicationStage;
  applicationStatus: ApplicationStatus;
  rejectionReason?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateResume {
  id: string;
  candidateId: string;
  applicationId?: string | null;
  fileName: string;
  fileUrl: string;
  fileType?: string | null;
  fileSizeBytes?: number | null;
  version?: string | null;
  isCurrent: boolean;
  uploadedAt: string;
}

export interface CandidateScreening {
  id: string;
  applicationId: string;
  screenedByUserId: string;
  screenedByName?: string;
  screeningDate: string;
  qualificationMatch: boolean;
  experienceMatch: boolean;
  skillsMatch: boolean;
  salaryFit: boolean;
  noticePeriodAcceptable: boolean;
  screeningResult: ScreeningResult;
  recommendation: 'PROCEED_TO_TEST' | 'PROCEED_TO_INTERVIEW' | 'SHORTLIST' | 'REJECT';
  comments?: string | null;
  createdAt: string;
}

export interface CandidateInterview {
  id: string;
  applicationId: string;
  candidateId: string;
  candidateName?: string;
  vacancyId: string;
  vacancyTitle?: string;
  roundNumber: number;
  interviewType: InterviewType;
  interviewMode: InterviewMode;
  scheduledDate: string;
  scheduledTime: string;
  locationVenue?: string | null;
  meetingLink?: string | null;
  interviewStatus: InterviewStatus;
  overallResult?: string | null;
  remarks?: string | null;
  panelMembers?: InterviewPanelMember[];
  evaluations?: InterviewEvaluation[];
  createdAt: string;
  updatedAt: string;
}

export interface InterviewPanelMember {
  id: string;
  interviewId: string;
  employeeId?: string | null;
  employeeName?: string;
  employeeDesignation?: string;
  externalInterviewerName?: string | null;
  roleInInterview: string;
  sequence?: number | null;
}

export interface InterviewEvaluation {
  id: string;
  interviewId: string;
  evaluatorEmployeeId?: string | null;
  evaluatorEmployeeName?: string;
  evaluatorUserId?: string | null;
  evaluatorUserName?: string;
  technicalRating?: number | null;
  jobKnowledgeRating?: number | null;
  communicationRating?: number | null;
  problemSolvingRating?: number | null;
  leadershipRating?: number | null;
  culturalFitRating?: number | null;
  averageScore?: string | number | null;
  recommendation: 'SELECT' | 'REJECT' | 'HOLD' | 'FURTHER_INTERVIEW';
  strengths?: string | null;
  weaknesses?: string | null;
  detailedComments?: string | null;
  evaluationDate: string;
  createdAt: string;
}

export interface CandidateAssessment {
  id: string;
  applicationId: string;
  candidateId: string;
  candidateName?: string;
  assessmentName: string;
  assessmentType: string;
  conductedDate: string;
  maxMarks: number | string;
  obtainedMarks: number | string;
  passingPercentage: number | string;
  percentage: number | string;
  result: AssessmentResult | 'PENDING_EVALUATION';
  evaluatorUserId?: string | null;
  evaluatorName?: string;
  documentUrl?: string | null;
  remarks?: string | null;
  sourceType?: 'CANDIDATE_QUESTIONNAIRE' | 'INTERVIEWER_ASSESSMENT' | 'PRACTICAL_TEST' | 'INTERVIEW_EVALUATION' | string;
  attemptId?: string | null;
  createdAt: string;
}

export type RecruitmentQuestionType =
  | 'MCQ_SINGLE'
  | 'MCQ_MULTIPLE'
  | 'TRUE_FALSE'
  | 'YES_NO'
  | 'SHORT_ANSWER'
  | 'DESCRIPTIVE'
  | 'NUMERICAL'
  | 'RATING_SCALE'
  | 'FILE_UPLOAD'
  | 'CODING_TECHNICAL'
  | 'CASE_STUDY'
  | 'IMAGE_BASED';

export type QuestionDifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';
export type QuestionnaireStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';
export type AssignmentStatus =
  | 'ASSIGNED'
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'PENDING_EVALUATION'
  | 'EVALUATED'
  | 'PASSED'
  | 'FAILED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface RecruitmentAssessmentCategory {
  id: string;
  companyId?: string | null;
  categoryCode: string;
  categoryName: string;
  description?: string | null;
  isSystemDefault: boolean;
  isActive: boolean;
  createdAt?: string;
}

export interface QuestionOptionItem {
  id: string;
  label?: string;
  text: string;
}

export interface QuestionAnswerOptionsConfig {
  options?: QuestionOptionItem[];
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  numericalTolerance?: number;
  numericalUnit?: string;
  acceptedFileExtensions?: string[];
  codeLanguage?: string;
  starterCode?: string;
  casePromptTitle?: string;
}

export interface RecruitmentQuestionBankItem {
  id: string;
  companyId?: string | null;
  categoryId?: string | null;
  categoryName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  jobFunction?: string | null;
  difficultyLevel: QuestionDifficultyLevel;
  questionType: RecruitmentQuestionType;
  questionText: string;
  instructions?: string | null;
  answerOptionsJson?: QuestionAnswerOptionsConfig | null;
  correctAnswerJson?: any;
  defaultMarks: number;
  allowPartialMarks: boolean;
  isMandatoryDefault: boolean;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RecruitmentQuestionnaireQuestion {
  id: string;
  questionnaireId: string;
  questionBankId?: string | null;
  displayOrder: number;
  isMandatory: boolean;
  marks: number;
  allowPartialMarks: boolean;
  questionType: RecruitmentQuestionType;
  questionText: string;
  instructions?: string | null;
  answerOptionsJson?: QuestionAnswerOptionsConfig | null;
  correctAnswerJson?: any;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
}

export interface RecruitmentQuestionnaire {
  id: string;
  questionnaireCode: string;
  title: string;
  categoryId?: string | null;
  categoryName: string;
  companyId: string;
  companyName?: string;
  departmentId?: string | null;
  departmentName?: string;
  positionId?: string | null;
  positionTitle?: string;
  designationId?: string | null;
  designationName?: string;
  vacancyId?: string | null;
  vacancyTitle?: string;
  instructions?: string | null;
  totalQuestions: number;
  totalMarks: number;
  passingPercentage: number;
  estimatedDurationMinutes: number;
  actualTimeLimitMinutes?: number | null;
  enforceTimeLimit: boolean;
  availableFrom?: string | null;
  submissionDeadline?: string | null;
  maxAttempts: number;
  allowSaveResume: boolean;
  allowReviewBeforeSubmit: boolean;
  showResultsToCandidate: boolean;
  randomizeQuestions: boolean;
  status: QuestionnaireStatus;
  questions?: RecruitmentQuestionnaireQuestion[];
  assignmentCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CandidateTestAssignment {
  id: string;
  assignmentNumber: string;
  questionnaireId: string;
  questionnaireTitle?: string;
  questionnaireCode?: string;
  categoryName?: string;
  passingPercentage?: number;
  estimatedDurationMinutes?: number;
  actualTimeLimitMinutes?: number | null;
  enforceTimeLimit?: boolean;
  applicationId: string;
  applicationNumber?: string;
  candidateId: string;
  candidateNumber?: string;
  candidateName?: string;
  candidateEmail?: string;
  candidateMobile?: string;
  vacancyId: string;
  vacancyCode?: string;
  vacancyTitle?: string;
  positionTitle?: string;
  departmentName?: string;
  locationName?: string;
  companyId: string;
  companyName?: string;
  accessToken?: string;
  linkRevoked: boolean;
  assignedDate: string;
  availableFrom?: string | null;
  submissionDeadline?: string | null;
  maxAttempts: number;
  attemptsUsed: number;
  assignmentStatus: AssignmentStatus;
  assignedByUserId?: string | null;
  assignedByName?: string | null;
  resultsPublishedToCandidate: boolean;
  notes?: string | null;
  latestAttemptId?: string | null;
  latestResultStatus?: string | null;
  latestPercentage?: number | string | null;
}

export interface CandidateTestAnswer {
  id: string;
  attemptId: string;
  questionnaireQuestionId?: string | null;
  questionBankId?: string | null;
  displayOrder: number;
  questionType: RecruitmentQuestionType;
  questionTextSnapshot: string;
  instructionsSnapshot?: string | null;
  answerOptionsSnapshotJson?: QuestionAnswerOptionsConfig | null;
  correctAnswerSnapshotJson?: any;
  isMandatorySnapshot: boolean;
  maxMarks: number;
  allowPartialMarks: boolean;
  attachmentUrlSnapshot?: string | null;
  attachmentNameSnapshot?: string | null;
  candidateAnswerJson?: any;
  uploadedFileUrl?: string | null;
  uploadedFileName?: string | null;
  isAnswered: boolean;
  requiresManualGrading: boolean;
  isCorrect?: boolean | null;
  autoMarksAwarded?: number | null;
  manualMarksAwarded?: number | null;
  finalMarksAwarded: number;
  evaluationStatus: 'PENDING' | 'AUTO_GRADED' | 'MANUALLY_GRADED';
  evaluatorRemarks?: string | null;
  evaluatedAt?: string | null;
}

export interface CandidateTestAttempt {
  id: string;
  submissionRef: string;
  assignmentId: string;
  questionnaireId: string;
  questionnaireTitle?: string;
  categoryName?: string;
  applicationId: string;
  applicationNumber?: string;
  candidateId: string;
  candidateNumber?: string;
  candidateName?: string;
  candidateEmail?: string;
  vacancyId?: string;
  vacancyTitle?: string;
  positionTitle?: string;
  departmentName?: string;
  attemptNumber: number;
  startedAt: string;
  expiresAt?: string | null;
  submittedAt?: string | null;
  autoSubmitted: boolean;
  durationSeconds: number;
  totalMaxMarks: number;
  autoScoredMarks: number;
  manualScoredMarks: number;
  obtainedMarks: number;
  percentage: number;
  passingPercentage: number;
  evaluationStatus: 'IN_PROGRESS' | 'AUTO_EVALUATED' | 'PENDING_EVALUATION' | 'EVALUATED';
  resultStatus: 'IN_PROGRESS' | 'PENDING_EVALUATION' | 'PASSED' | 'FAILED' | 'EXPIRED';
  evaluatorRemarks?: string | null;
  evaluatedAt?: string | null;
  candidateAssessmentId?: string | null;
  answers?: CandidateTestAnswer[];
}

export interface RecruitmentComparisonConfig {
  vacancyId: string;
  technicalWeight: number;
  aptitudeWeight: number;
  codingPracticalWeight: number;
  caseStudyWeight: number;
  interviewWeight: number;
  otherAssessmentWeight: number;
}

export interface CandidateSelection {
  id: string;
  applicationId: string;
  candidateId: string;
  candidateName?: string;
  vacancyId: string;
  vacancyTitle?: string;
  recommendedDesignationId: string;
  recommendedDesignationName?: string;
  recommendedGradeId: string;
  recommendedGradeName?: string;
  proposedSalary: number | string;
  employmentTypeId?: string | null;
  employmentTypeName?: string;
  employeeCategoryId?: string | null;
  employeeCategoryName?: string;
  proposedJoiningDate: string;
  reportingManagerEmployeeId?: string | null;
  reportingManagerName?: string;
  costCentreId?: string | null;
  costCentreName?: string;
  selectionStatus: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  selectionRemarks?: string | null;
  approvedByUserId?: string | null;
  approvedByName?: string;
  approvalDate?: string | null;
  createdAt: string;
}

export interface CandidateOffer {
  id: string;
  offerNumber: string;
  applicationId: string;
  candidateId: string;
  candidateName?: string;
  positionId: string;
  positionTitle?: string;
  designationId: string;
  designationName?: string;
  gradeId: string;
  gradeName?: string;
  templateId?: string | null;
  baseSalary: number | string;
  allowancesBreakdown?: any;
  grossSalary: number | string;
  benefitsSummary?: string | null;
  offerDate: string;
  joiningDate: string;
  expiryDate: string;
  offerStatus: OfferStatus;
  generatedOfferLetterText?: string | null;
  candidateSignedDocumentUrl?: string | null;
  acceptanceRejectionDate?: string | null;
  acceptanceNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PreEmploymentChecklist {
  id: string;
  applicationId: string;
  candidateId: string;
  candidateName?: string;
  checkType: string;
  itemName: string;
  isMandatory: boolean;
  isSubmitted: boolean;
  documentReferenceUrl?: string | null;
  verificationStatus: VerificationStatus;
  verifiedByUserId?: string | null;
  verifiedByName?: string;
  verifiedDate?: string | null;
  overrideReason?: string | null;
  overrideByUserId?: string | null;
  overrideByName?: string;
  remarks?: string | null;
  createdAt: string;
}

export interface EmployeeReferral {
  id: string;
  referringEmployeeId: string;
  referringEmployeeName?: string;
  referringEmployeeIdCode?: string;
  candidateId: string;
  candidateName?: string;
  vacancyId?: string | null;
  vacancyTitle?: string;
  applicationId?: string | null;
  referralDate: string;
  relationship?: string | null;
  referralBonusEligible: boolean;
  referralStatus: 'SUBMITTED' | 'ACKNOWLEDGED' | 'CANDIDATE_HIRED' | 'REWARD_PAID' | 'REJECTED';
  remarks?: string | null;
  createdAt: string;
}

export interface RecruitmentDashboardStats {
  openRequisitions: number;
  openVacancies: number;
  totalCandidates: number;
  activeApplications: number;
  screeningPending: number;
  interviewsScheduled: number;
  testsPending: number;
  selectionPending: number;
  offersIssued: number;
  offersAccepted: number;
  preEmploymentPending: number;
  readyToJoin: number;
  hiredCount: number;
  pipelineStages: { stage: string; count: number }[];
}
