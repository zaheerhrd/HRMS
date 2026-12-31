import type {
  QuestionAnswerOptionsConfig,
  RecruitmentComparisonConfig,
  RecruitmentQuestionType,
} from '../types/recruitment.ts';

export const QUESTION_TYPE_LABELS: Record<RecruitmentQuestionType, string> = {
  MCQ_SINGLE: 'Multiple Choice – Single Answer',
  MCQ_MULTIPLE: 'Multiple Choice – Multiple Answers',
  TRUE_FALSE: 'True / False',
  YES_NO: 'Yes / No',
  SHORT_ANSWER: 'Short Answer',
  DESCRIPTIVE: 'Descriptive Answer',
  NUMERICAL: 'Numerical Answer',
  RATING_SCALE: 'Rating / Scale',
  FILE_UPLOAD: 'File / Document Upload',
  CODING_TECHNICAL: 'Coding / Technical Response',
  CASE_STUDY: 'Case Study',
  IMAGE_BASED: 'Image-based Question',
};

export interface AutoGradeInput {
  questionType: RecruitmentQuestionType;
  maxMarks: number;
  allowPartialMarks?: boolean;
  answerOptionsJson?: QuestionAnswerOptionsConfig | null;
  correctAnswerJson?: any;
  candidateAnswerJson?: any;
  uploadedFileUrl?: string | null;
}

export interface AutoGradeResult {
  isAnswered: boolean;
  requiresManualGrading: boolean;
  isCorrect: boolean | null;
  autoMarksAwarded: number | null;
  finalMarksAwarded: number;
  evaluationStatus: 'PENDING' | 'AUTO_GRADED';
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeToken(val: any): string {
  if (val === null || val === undefined) return '';
  return String(val).trim().toLowerCase();
}

function normalizeStringArray(val: any): string[] {
  if (Array.isArray(val)) {
    return Array.from(new Set(val.map((v) => normalizeToken(v)).filter(Boolean)));
  }
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return Array.from(new Set(parsed.map((v) => normalizeToken(v)).filter(Boolean)));
      }
    } catch {
      return Array.from(
        new Set(
          val
            .split(',')
            .map((v) => normalizeToken(v))
            .filter(Boolean)
        )
      );
    }
  }
  return [];
}

function extractScalarAnswer(val: any): any {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    if ('value' in val) return val.value;
    if ('answer' in val) return val.answer;
    if ('selected' in val) return val.selected;
    if ('optionId' in val) return val.optionId;
    if ('text' in val) return val.text;
  }
  return val;
}

export function isCandidateAnswerProvided(
  questionType: RecruitmentQuestionType,
  candidateAnswerJson: any,
  uploadedFileUrl?: string | null
): boolean {
  if (questionType === 'FILE_UPLOAD') {
    if (uploadedFileUrl && String(uploadedFileUrl).trim().length > 0) return true;
    const scalar = extractScalarAnswer(candidateAnswerJson);
    return typeof scalar === 'string' && scalar.trim().length > 0;
  }
  if (questionType === 'MCQ_MULTIPLE') {
    const raw =
      candidateAnswerJson && typeof candidateAnswerJson === 'object' && !Array.isArray(candidateAnswerJson)
        ? candidateAnswerJson.selected ?? candidateAnswerJson.values ?? candidateAnswerJson.value
        : candidateAnswerJson;
    return normalizeStringArray(raw).length > 0;
  }
  const scalar = extractScalarAnswer(candidateAnswerJson);
  if (scalar === null || scalar === undefined) return false;
  if (typeof scalar === 'boolean' || typeof scalar === 'number') {
    return !Number.isNaN(scalar);
  }
  if (typeof scalar === 'string') return scalar.trim().length > 0;
  if (Array.isArray(scalar)) return scalar.length > 0;
  if (typeof scalar === 'object') return Object.keys(scalar).length > 0;
  return false;
}

export function hasObjectiveAnswerKey(
  questionType: RecruitmentQuestionType,
  answerOptionsJson?: QuestionAnswerOptionsConfig | null,
  correctAnswerJson?: any
): boolean {
  if (
    questionType === 'SHORT_ANSWER' ||
    questionType === 'DESCRIPTIVE' ||
    questionType === 'FILE_UPLOAD' ||
    questionType === 'CODING_TECHNICAL' ||
    questionType === 'CASE_STUDY'
  ) {
    return false;
  }

  if (questionType === 'MCQ_SINGLE' || questionType === 'TRUE_FALSE' || questionType === 'YES_NO') {
    return normalizeToken(extractScalarAnswer(correctAnswerJson)).length > 0;
  }

  if (questionType === 'MCQ_MULTIPLE') {
    const raw =
      correctAnswerJson && typeof correctAnswerJson === 'object' && !Array.isArray(correctAnswerJson)
        ? correctAnswerJson.selected ?? correctAnswerJson.values ?? correctAnswerJson.value
        : correctAnswerJson;
    return normalizeStringArray(raw).length > 0;
  }

  if (questionType === 'NUMERICAL') {
    const raw = extractScalarAnswer(correctAnswerJson);
    return raw !== null && raw !== undefined && raw !== '' && !Number.isNaN(Number(raw));
  }

  if (questionType === 'RATING_SCALE') {
    if (correctAnswerJson === null || correctAnswerJson === undefined || correctAnswerJson === '') {
      return false;
    }
    if (typeof correctAnswerJson === 'object' && ('min' in correctAnswerJson || 'max' in correctAnswerJson)) {
      return true;
    }
    return !Number.isNaN(Number(extractScalarAnswer(correctAnswerJson)));
  }

  if (questionType === 'IMAGE_BASED') {
    const hasOptions = Array.isArray(answerOptionsJson?.options) && answerOptionsJson!.options!.length > 0;
    const scalar = extractScalarAnswer(correctAnswerJson);
    const hasArray = Array.isArray(scalar) && scalar.length > 0;
    const hasScalar = normalizeToken(scalar).length > 0;
    return hasOptions && (hasArray || hasScalar);
  }

  return false;
}

export function autoGradeAnswer(input: AutoGradeInput): AutoGradeResult {
  const maxMarks = Math.max(0, Number(input.maxMarks || 0));
  const isAnswered = isCandidateAnswerProvided(
    input.questionType,
    input.candidateAnswerJson,
    input.uploadedFileUrl
  );

  const isAuto = hasObjectiveAnswerKey(
    input.questionType,
    input.answerOptionsJson,
    input.correctAnswerJson
  );

  if (!isAuto) {
    return {
      isAnswered,
      requiresManualGrading: true,
      isCorrect: null,
      autoMarksAwarded: null,
      finalMarksAwarded: 0,
      evaluationStatus: 'PENDING',
    };
  }

  if (!isAnswered) {
    return {
      isAnswered: false,
      requiresManualGrading: false,
      isCorrect: false,
      autoMarksAwarded: 0,
      finalMarksAwarded: 0,
      evaluationStatus: 'AUTO_GRADED',
    };
  }

  // Handle MCQ_SINGLE, TRUE_FALSE, YES_NO, or single-select IMAGE_BASED
  if (
    input.questionType === 'MCQ_SINGLE' ||
    input.questionType === 'TRUE_FALSE' ||
    input.questionType === 'YES_NO' ||
    (input.questionType === 'IMAGE_BASED' && !Array.isArray(extractScalarAnswer(input.correctAnswerJson)))
  ) {
    const expected = normalizeToken(extractScalarAnswer(input.correctAnswerJson));
    const given = normalizeToken(extractScalarAnswer(input.candidateAnswerJson));
    const correct = expected.length > 0 && given === expected;
    const marks = correct ? round2(maxMarks) : 0;
    return {
      isAnswered: true,
      requiresManualGrading: false,
      isCorrect: correct,
      autoMarksAwarded: marks,
      finalMarksAwarded: marks,
      evaluationStatus: 'AUTO_GRADED',
    };
  }

  // Handle MCQ_MULTIPLE or multi-select IMAGE_BASED
  if (input.questionType === 'MCQ_MULTIPLE' || input.questionType === 'IMAGE_BASED') {
    const rawExpected =
      input.correctAnswerJson &&
      typeof input.correctAnswerJson === 'object' &&
      !Array.isArray(input.correctAnswerJson)
        ? input.correctAnswerJson.selected ?? input.correctAnswerJson.values ?? input.correctAnswerJson.value
        : input.correctAnswerJson;
    const rawGiven =
      input.candidateAnswerJson &&
      typeof input.candidateAnswerJson === 'object' &&
      !Array.isArray(input.candidateAnswerJson)
        ? input.candidateAnswerJson.selected ?? input.candidateAnswerJson.values ?? input.candidateAnswerJson.value
        : input.candidateAnswerJson;

    const expectedSet = new Set(normalizeStringArray(rawExpected));
    const givenSet = new Set(normalizeStringArray(rawGiven));

    const exactMatch =
      expectedSet.size > 0 &&
      expectedSet.size === givenSet.size &&
      Array.from(expectedSet).every((item) => givenSet.has(item));

    if (exactMatch) {
      const marks = round2(maxMarks);
      return {
        isAnswered: true,
        requiresManualGrading: false,
        isCorrect: true,
        autoMarksAwarded: marks,
        finalMarksAwarded: marks,
        evaluationStatus: 'AUTO_GRADED',
      };
    }

    if (input.allowPartialMarks && expectedSet.size > 0) {
      let correctSelected = 0;
      let wrongSelected = 0;
      givenSet.forEach((item) => {
        if (expectedSet.has(item)) correctSelected += 1;
        else wrongSelected += 1;
      });
      const ratio = Math.max(0, (correctSelected - wrongSelected) / expectedSet.size);
      const marks = round2(Math.min(maxMarks, ratio * maxMarks));
      return {
        isAnswered: true,
        requiresManualGrading: false,
        isCorrect: false,
        autoMarksAwarded: marks,
        finalMarksAwarded: marks,
        evaluationStatus: 'AUTO_GRADED',
      };
    }

    return {
      isAnswered: true,
      requiresManualGrading: false,
      isCorrect: false,
      autoMarksAwarded: 0,
      finalMarksAwarded: 0,
      evaluationStatus: 'AUTO_GRADED',
    };
  }

  // Handle NUMERICAL
  if (input.questionType === 'NUMERICAL') {
    const expected = Number(extractScalarAnswer(input.correctAnswerJson));
    const given = Number(extractScalarAnswer(input.candidateAnswerJson));
    const tolerance = Math.max(0, Number(input.answerOptionsJson?.numericalTolerance ?? 0));
    const correct = !Number.isNaN(expected) && !Number.isNaN(given) && Math.abs(given - expected) <= tolerance;
    const marks = correct ? round2(maxMarks) : 0;
    return {
      isAnswered: true,
      requiresManualGrading: false,
      isCorrect: correct,
      autoMarksAwarded: marks,
      finalMarksAwarded: marks,
      evaluationStatus: 'AUTO_GRADED',
    };
  }

  // Handle RATING_SCALE with key or range
  if (input.questionType === 'RATING_SCALE') {
    const given = Number(extractScalarAnswer(input.candidateAnswerJson));
    if (Number.isNaN(given)) {
      return {
        isAnswered: true,
        requiresManualGrading: false,
        isCorrect: false,
        autoMarksAwarded: 0,
        finalMarksAwarded: 0,
        evaluationStatus: 'AUTO_GRADED',
      };
    }
    let correct = false;
    if (typeof input.correctAnswerJson === 'object' && input.correctAnswerJson !== null && ('min' in input.correctAnswerJson || 'max' in input.correctAnswerJson)) {
      const min = input.correctAnswerJson.min !== undefined ? Number(input.correctAnswerJson.min) : -Infinity;
      const max = input.correctAnswerJson.max !== undefined ? Number(input.correctAnswerJson.max) : Infinity;
      correct = given >= min && given <= max;
    } else {
      const expected = Number(extractScalarAnswer(input.correctAnswerJson));
      correct = !Number.isNaN(expected) && given === expected;
    }
    const marks = correct ? round2(maxMarks) : 0;
    return {
      isAnswered: true,
      requiresManualGrading: false,
      isCorrect: correct,
      autoMarksAwarded: marks,
      finalMarksAwarded: marks,
      evaluationStatus: 'AUTO_GRADED',
    };
  }

  return {
    isAnswered,
    requiresManualGrading: true,
    isCorrect: null,
    autoMarksAwarded: null,
    finalMarksAwarded: 0,
    evaluationStatus: 'PENDING',
  };
}

export interface AttemptAnswerSummaryInput {
  maxMarks: number;
  requiresManualGrading: boolean;
  evaluationStatus: 'PENDING' | 'AUTO_GRADED' | 'MANUALLY_GRADED';
  autoMarksAwarded?: number | null;
  manualMarksAwarded?: number | null;
  finalMarksAwarded?: number | null;
}

export interface AttemptScoreSummary {
  totalMaxMarks: number;
  autoScoredMarks: number;
  manualScoredMarks: number;
  obtainedMarks: number;
  percentage: number;
  hasPendingManualGrading: boolean;
  evaluationStatus: 'AUTO_EVALUATED' | 'PENDING_EVALUATION' | 'EVALUATED';
  resultStatus: 'PENDING_EVALUATION' | 'PASSED' | 'FAILED';
}

/**
 * Computes attempt totals and status.
 * Critically guarantees that when subjective answers remain ungraded, resultStatus stays
 * PENDING_EVALUATION (never marked FAILED prematurely).
 */
export function summarizeAttemptScores(
  answers: AttemptAnswerSummaryInput[],
  passingPercentage: number
): AttemptScoreSummary {
  let totalMaxMarks = 0;
  let autoScoredMarks = 0;
  let manualScoredMarks = 0;
  let hasManualQuestions = false;
  let hasPendingManualGrading = false;

  for (const ans of answers) {
    const maxM = Math.max(0, Number(ans.maxMarks || 0));
    totalMaxMarks += maxM;

    if (ans.requiresManualGrading) {
      hasManualQuestions = true;
      if (ans.evaluationStatus === 'PENDING') {
        hasPendingManualGrading = true;
      } else {
        const manualVal = Math.min(maxM, Math.max(0, Number(ans.manualMarksAwarded ?? ans.finalMarksAwarded ?? 0)));
        manualScoredMarks += manualVal;
      }
    } else {
      const autoVal = Math.min(maxM, Math.max(0, Number(ans.autoMarksAwarded ?? ans.finalMarksAwarded ?? 0)));
      autoScoredMarks += autoVal;
    }
  }

  totalMaxMarks = round2(totalMaxMarks);
  autoScoredMarks = round2(autoScoredMarks);
  manualScoredMarks = round2(manualScoredMarks);
  const obtainedMarks = round2(autoScoredMarks + manualScoredMarks);
  const percentage = totalMaxMarks > 0 ? round2((obtainedMarks / totalMaxMarks) * 100) : 0;

  if (hasPendingManualGrading) {
    return {
      totalMaxMarks,
      autoScoredMarks,
      manualScoredMarks,
      obtainedMarks,
      percentage,
      hasPendingManualGrading: true,
      evaluationStatus: 'PENDING_EVALUATION',
      resultStatus: 'PENDING_EVALUATION',
    };
  }

  const passed = percentage >= Number(passingPercentage || 0);
  return {
    totalMaxMarks,
    autoScoredMarks,
    manualScoredMarks,
    obtainedMarks,
    percentage,
    hasPendingManualGrading: false,
    evaluationStatus: hasManualQuestions ? 'EVALUATED' : 'AUTO_EVALUATED',
    resultStatus: passed ? 'PASSED' : 'FAILED',
  };
}

export interface AssignmentAccessCheckInput {
  linkRevoked: boolean;
  assignmentStatus: string;
  availableFrom?: Date | string | null;
  submissionDeadline?: Date | string | null;
  maxAttempts: number;
  attemptsUsed: number;
  hasInProgressAttempt?: boolean;
  now?: Date;
}

export function validateAssignmentPortalAccess(input: AssignmentAccessCheckInput): {
  allowedToView: boolean;
  allowedToStart: boolean;
  reason?: string;
  code?: 'REVOKED' | 'CANCELLED' | 'NOT_YET_OPEN' | 'EXPIRED' | 'MAX_ATTEMPTS_REACHED' | 'OK';
} {
  const now = input.now || new Date();

  if (input.linkRevoked) {
    return {
      allowedToView: false,
      allowedToStart: false,
      reason: 'This assessment link has been revoked by HR.',
      code: 'REVOKED',
    };
  }

  if (input.assignmentStatus === 'CANCELLED') {
    return {
      allowedToView: false,
      allowedToStart: false,
      reason: 'This assessment assignment has been cancelled.',
      code: 'CANCELLED',
    };
  }

  if (input.availableFrom) {
    const openAt = new Date(input.availableFrom);
    if (!Number.isNaN(openAt.getTime()) && now < openAt) {
      return {
        allowedToView: true,
        allowedToStart: false,
        reason: `This assessment opens on ${openAt.toISOString()}.`,
        code: 'NOT_YET_OPEN',
      };
    }
  }

  if (input.submissionDeadline && !input.hasInProgressAttempt) {
    const deadline = new Date(input.submissionDeadline);
    if (!Number.isNaN(deadline.getTime()) && now > deadline) {
      return {
        allowedToView: true,
        allowedToStart: false,
        reason: 'The submission deadline for this assessment has passed.',
        code: 'EXPIRED',
      };
    }
  }

  if (
    !input.hasInProgressAttempt &&
    Number(input.attemptsUsed || 0) >= Math.max(1, Number(input.maxAttempts || 1))
  ) {
    return {
      allowedToView: true,
      allowedToStart: false,
      reason: 'Maximum allowed attempts have already been completed.',
      code: 'MAX_ATTEMPTS_REACHED',
    };
  }

  return { allowedToView: true, allowedToStart: true, code: 'OK' };
}

/**
 * Strips all sensitive answer keys and evaluator-only fields before sending questions/answers
 * to any candidate-facing API response.
 */
export function sanitizeQuestionForCandidate<T extends Record<string, any>>(
  q: T,
  options?: { includeEvaluationOutcome?: boolean }
): Omit<T, 'correctAnswerJson' | 'correctAnswerSnapshotJson' | 'evaluatorRemarks' | 'evaluatedByUserId'> {
  const clone: Record<string, any> = { ...q };
  delete clone.correctAnswerJson;
  delete clone.correctAnswerSnapshotJson;
  delete clone.evaluatorRemarks;
  delete clone.evaluatedByUserId;

  if (!options?.includeEvaluationOutcome) {
    delete clone.isCorrect;
    delete clone.autoMarksAwarded;
    delete clone.manualMarksAwarded;
    delete clone.finalMarksAwarded;
  }

  return clone as any;
}

export type ComparisonCategoryBucket =
  | 'TECHNICAL'
  | 'APTITUDE'
  | 'CODING_PRACTICAL'
  | 'CASE_STUDY'
  | 'OTHER';

export function classifyAssessmentCategory(categoryName: string): ComparisonCategoryBucket {
  const norm = (categoryName || '').toLowerCase();
  if (norm.includes('aptitude') || norm.includes('psychometric') || norm.includes('general')) {
    return 'APTITUDE';
  }
  if (norm.includes('coding') || norm.includes('practical')) {
    return 'CODING_PRACTICAL';
  }
  if (norm.includes('case study') || norm.includes('situational')) {
    return 'CASE_STUDY';
  }
  if (norm.includes('technical') || norm.includes('job knowledge') || norm.includes('department')) {
    return 'TECHNICAL';
  }
  return 'OTHER';
}

export interface ComparisonAssessmentEntry {
  assessmentType: string;
  percentage: number | string;
  result: string;
}

export interface WeightedComparisonSummary {
  technicalScore: number | null;
  aptitudeScore: number | null;
  codingPracticalScore: number | null;
  caseStudyScore: number | null;
  otherAssessmentScore: number | null;
  interviewPercentage: number | null;
  weightedOverallScore: number | null;
  overallStatus: 'PASS' | 'FAIL' | 'PENDING_EVALUATION' | 'PENDING';
}

export function computeWeightedCandidateComparison(params: {
  assessments: ComparisonAssessmentEntry[];
  interviewAvgOutOf5: number | null;
  config?: Partial<RecruitmentComparisonConfig> | null;
  overallPassingThreshold?: number;
}): WeightedComparisonSummary {
  const cfg = {
    technicalWeight: Number(params.config?.technicalWeight ?? 30),
    aptitudeWeight: Number(params.config?.aptitudeWeight ?? 15),
    codingPracticalWeight: Number(params.config?.codingPracticalWeight ?? 15),
    caseStudyWeight: Number(params.config?.caseStudyWeight ?? 15),
    interviewWeight: Number(params.config?.interviewWeight ?? 25),
    otherAssessmentWeight: Number(params.config?.otherAssessmentWeight ?? 0),
  };

  const buckets: Record<ComparisonCategoryBucket, number[]> = {
    TECHNICAL: [],
    APTITUDE: [],
    CODING_PRACTICAL: [],
    CASE_STUDY: [],
    OTHER: [],
  };

  let hasPendingEval = false;
  let hasFailedAssessment = false;

  for (const ass of params.assessments) {
    if (ass.result === 'PENDING_EVALUATION') {
      hasPendingEval = true;
      continue;
    }
    if (ass.result === 'FAIL' || ass.result === 'FAILED') {
      hasFailedAssessment = true;
    }
    const pct = Number(ass.percentage);
    if (!Number.isNaN(pct)) {
      buckets[classifyAssessmentCategory(ass.assessmentType)].push(pct);
    }
  }

  const avg = (arr: number[]): number | null =>
    arr.length > 0 ? round2(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

  const technicalScore = avg(buckets.TECHNICAL);
  const aptitudeScore = avg(buckets.APTITUDE);
  const codingPracticalScore = avg(buckets.CODING_PRACTICAL);
  const caseStudyScore = avg(buckets.CASE_STUDY);
  const otherAssessmentScore = avg(buckets.OTHER);
  const interviewPercentage =
    params.interviewAvgOutOf5 !== null && !Number.isNaN(Number(params.interviewAvgOutOf5))
      ? round2((Number(params.interviewAvgOutOf5) / 5) * 100)
      : null;

  const weightedPairs: Array<{ score: number | null; weight: number }> = [
    { score: technicalScore, weight: cfg.technicalWeight },
    { score: aptitudeScore, weight: cfg.aptitudeWeight },
    { score: codingPracticalScore, weight: cfg.codingPracticalWeight },
    { score: caseStudyScore, weight: cfg.caseStudyWeight },
    { score: otherAssessmentScore, weight: cfg.otherAssessmentWeight },
    { score: interviewPercentage, weight: cfg.interviewWeight },
  ];

  let activeWeightSum = 0;
  let weightedSum = 0;
  for (const p of weightedPairs) {
    if (p.score !== null && p.weight > 0) {
      weightedSum += p.score * p.weight;
      activeWeightSum += p.weight;
    }
  }

  const weightedOverallScore = activeWeightSum > 0 ? round2(weightedSum / activeWeightSum) : null;
  const threshold = Number(params.overallPassingThreshold ?? 60);

  let overallStatus: WeightedComparisonSummary['overallStatus'] = 'PENDING';
  if (hasPendingEval) {
    overallStatus = 'PENDING_EVALUATION';
  } else if (weightedOverallScore !== null) {
    overallStatus = !hasFailedAssessment && weightedOverallScore >= threshold ? 'PASS' : 'FAIL';
  }

  return {
    technicalScore,
    aptitudeScore,
    codingPracticalScore,
    caseStudyScore,
    otherAssessmentScore,
    interviewPercentage,
    weightedOverallScore,
    overallStatus,
  };
}
