export interface EvaluationFormState {
  sessionId: string;
  employeeId: string;
  evaluationLevel: string;
  trainerRating: number;
  contentRating: number;
  facilitiesRating: number;
  overallRating: number;
  keyLearnings: string;
  applicabilityToWork: string;
  recommendToColleagues: boolean;
  feedbackComments: string;
}

export interface EvaluationPayload {
  sessionId: string;
  employeeId: string;
  evaluationLevel: string;
  trainerRating: number;
  contentRating: number;
  facilitiesRating: number;
  overallRating: number;
  keyLearnings: string;
  applicabilityToWork: string;
  recommendToColleagues: boolean;
  feedbackComments: string;
}

const APPLICABILITY_MARKER = '\n[Work Applicability]: ';

function clampRating(value: unknown, fallback = 5): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(5, Math.max(1, Math.round(num * 10) / 10));
}

export function buildEvaluationPayload(form: EvaluationFormState): EvaluationPayload {
  return {
    sessionId: String(form.sessionId || '').trim(),
    employeeId: String(form.employeeId || '').trim(),
    evaluationLevel: String(form.evaluationLevel || 'LEVEL_1_REACTION').trim() || 'LEVEL_1_REACTION',
    trainerRating: clampRating(form.trainerRating, 5),
    contentRating: clampRating(form.contentRating, 5),
    facilitiesRating: clampRating(form.facilitiesRating, 5),
    overallRating: clampRating(form.overallRating, 5),
    keyLearnings: String(form.keyLearnings || '').trim(),
    applicabilityToWork: String(form.applicabilityToWork || '').trim(),
    recommendToColleagues: Boolean(form.recommendToColleagues),
    feedbackComments: String(form.feedbackComments || '').trim(),
  };
}

export function validateEvaluationInput(
  payload: Pick<
    EvaluationPayload,
    'sessionId' | 'employeeId' | 'trainerRating' | 'contentRating' | 'facilitiesRating' | 'overallRating'
  >
): string | null {
  if (!String(payload.sessionId || '').trim()) {
    return 'Please select a Cohort Batch.';
  }
  if (!String(payload.employeeId || '').trim()) {
    return 'Please select an Employee Participant.';
  }
  const ratings = [
    { label: 'Trainer', val: payload.trainerRating },
    { label: 'Content', val: payload.contentRating },
    { label: 'Facility', val: payload.facilitiesRating },
    { label: 'Overall', val: payload.overallRating },
  ];
  for (const r of ratings) {
    const n = Number(r.val);
    if (!Number.isFinite(n) || n < 1 || n > 5) {
      return `${r.label} rating must be between 1 and 5.`;
    }
  }
  return null;
}

export function encodeKeyTakeaways(keyLearnings: string, applicabilityToWork: string): string | null {
  const learnings = String(keyLearnings || '').trim();
  const applicability = String(applicabilityToWork || '').trim();
  if (!learnings && !applicability) return null;
  if (learnings && applicability) return `${learnings}${APPLICABILITY_MARKER}${applicability}`;
  if (applicability) return `${APPLICABILITY_MARKER.trimStart()}${applicability}`;
  return learnings;
}

export function decodeKeyTakeaways(rawTakeaways: unknown): {
  keyLearnings: string;
  applicabilityToWork: string;
} {
  const text = String(rawTakeaways || '');
  if (!text) return { keyLearnings: '', applicabilityToWork: '' };

  const markerIdx = text.indexOf(APPLICABILITY_MARKER);
  if (markerIdx >= 0) {
    return {
      keyLearnings: text.slice(0, markerIdx).trim(),
      applicabilityToWork: text.slice(markerIdx + APPLICABILITY_MARKER.length).trim(),
    };
  }
  const prefixOnly = '[Work Applicability]: ';
  if (text.startsWith(prefixOnly)) {
    return {
      keyLearnings: '',
      applicabilityToWork: text.slice(prefixOnly.length).trim(),
    };
  }
  return { keyLearnings: text.trim(), applicabilityToWork: '' };
}

export function normalizeEvaluationRecord<T extends Record<string, any>>(raw: T) {
  const decoded = decodeKeyTakeaways(raw.keyTakeaways);
  const keyLearnings = String(raw.keyLearnings ?? decoded.keyLearnings ?? '').trim();
  const applicabilityToWork = String(raw.applicabilityToWork ?? decoded.applicabilityToWork ?? '').trim();

  const trainerRating = Number(raw.trainerRating ?? 0) || 0;
  const contentRating = Number(raw.contentRating ?? 0) || 0;
  const facilitiesRating = Number(raw.facilitiesRating ?? raw.logisticsRating ?? 0) || 0;
  const overallRating = Number(raw.overallRating ?? raw.overallSatisfaction ?? 0) || 0;
  const recScore = Number(raw.recommendationScore ?? 5);
  const recommendToColleagues =
    raw.recommendToColleagues !== undefined
      ? Boolean(raw.recommendToColleagues)
      : Number.isFinite(recScore)
        ? recScore >= 3
        : true;

  return {
    ...raw,
    evaluationLevel: String(raw.evaluationLevel || raw.evaluatorType || 'LEVEL_1_REACTION'),
    trainerRating,
    contentRating,
    facilitiesRating,
    overallRating,
    keyLearnings,
    applicabilityToWork,
    recommendToColleagues,
    feedbackComments: String(raw.feedbackComments ?? raw.comments ?? '').trim(),
    submittedAt: String(raw.submittedAt || raw.createdAt || raw.feedbackDate || ''),
    employeeName: String(raw.employeeName || raw.employeeFullName || '').trim(),
  };
}

export function computeAverageOverallScore(
  evaluations: ReadonlyArray<{ overallRating?: number | string | null }>
): string {
  if (!Array.isArray(evaluations) || evaluations.length === 0) return '0.0';
  let sum = 0;
  let count = 0;
  for (const ev of evaluations) {
    const val = Number(ev?.overallRating);
    if (Number.isFinite(val) && val > 0) {
      sum += val;
      count += 1;
    }
  }
  if (count === 0) return '0.0';
  return (sum / count).toFixed(1);
}

export function isDuplicateEvaluationError(err: any): boolean {
  const code = err?.code || err?.cause?.code;
  const constraint = String(err?.constraint || err?.cause?.constraint || '');
  const message = String(err?.message || err?.cause?.message || '');
  return (
    code === '23505' ||
    constraint.includes('uq_session_emp_eval_type') ||
    message.includes('uq_session_emp_eval_type')
  );
}

export function buildEvaluationsQueryUrl(sessionId?: string | null, companyId?: string | null): string {
  const params = new URLSearchParams();
  const sId = String(sessionId || '').trim();
  const cId = String(companyId || '').trim();
  if (sId) params.set('sessionId', sId);
  if (cId) params.set('companyId', cId);
  const qs = params.toString();
  return qs ? `/api/training/evaluations?${qs}` : '/api/training/evaluations';
}

export function parseStrictRating(value: unknown, fallback: number, label: string): { value: string; error?: string } {
  const raw = value === undefined || value === null || value === '' ? fallback : Number(value);
  if (!Number.isFinite(raw) || raw < 1 || raw > 5) {
    return { value: fallback.toFixed(1), error: `${label} rating must be between 1 and 5.` };
  }
  return { value: (Math.round(raw * 10) / 10).toFixed(1) };
}

