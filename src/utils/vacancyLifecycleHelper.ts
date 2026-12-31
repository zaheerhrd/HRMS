export const IN_PROCESS_APPLICATION_STAGES = [
  'NEW',
  'SCREENING',
  'SHORTLISTED',
  'TEST',
  'INTERVIEW',
  'SELECTION',
  'OFFER',
  'PRE_EMPLOYMENT',
  'JOINING',
] as const;

export const VALID_VACANCY_STATUSES = ['OPEN', 'ON_HOLD', 'CLOSED', 'CANCELLED'] as const;
export type ValidVacancyStatus = (typeof VALID_VACANCY_STATUSES)[number];

export function isValidVacancyStatus(status: unknown): status is ValidVacancyStatus {
  return VALID_VACANCY_STATUSES.includes(String(status || '').toUpperCase() as ValidVacancyStatus);
}

export function shouldAutoCloseVacancy(params: {
  currentStatus: string;
  approvedHeadcount: number;
  joinedCount: number;
}): boolean {
  const status = String(params.currentStatus || '').toUpperCase();
  const approved = Math.max(0, Number(params.approvedHeadcount || 0));
  const joined = Math.max(0, Number(params.joinedCount || 0));

  if (status !== 'OPEN' && status !== 'ON_HOLD') {
    return false;
  }
  return approved > 0 && joined >= approved;
}

export function computeVacancyHeadcountSummary(params: {
  approvedHeadcount: number;
  joinedCount: number;
  activeAssignedCount: number;
  candidatesInProcessCount: number;
  status: string;
}) {
  const approvedHeadcount = Math.max(1, Number(params.approvedHeadcount || 1));
  const joinedCount = Math.max(0, Number(params.joinedCount || 0));
  const activeAssignedCount = Math.max(0, Number(params.activeAssignedCount || 0));
  const candidatesInProcess = Math.max(0, Number(params.candidatesInProcessCount || 0));

  const currentFilledHeadcount = Math.max(joinedCount, activeAssignedCount);
  const availableVacancies = Math.max(0, approvedHeadcount - currentFilledHeadcount);
  const isFilled = joinedCount >= approvedHeadcount || availableVacancies === 0;
  const effectiveStatus = shouldAutoCloseVacancy({
    currentStatus: params.status,
    approvedHeadcount,
    joinedCount,
  })
    ? 'CLOSED'
    : String(params.status || 'OPEN').toUpperCase();

  return {
    approvedHeadcount,
    joinedCount,
    currentFilledHeadcount,
    availableVacancies,
    candidatesInProcess,
    isFilled,
    status: effectiveStatus,
  };
}

export function canApplyToVacancy(params: {
  status: string;
  approvedHeadcount: number;
  joinedCount: number;
}): { allowed: boolean; error?: string } {
  const status = String(params.status || '').toUpperCase();
  const approved = Math.max(0, Number(params.approvedHeadcount || 0));
  const joined = Math.max(0, Number(params.joinedCount || 0));

  if (status === 'CLOSED') {
    return { allowed: false, error: 'This vacancy is already closed and no longer accepting applications.' };
  }
  if (status === 'CANCELLED') {
    return { allowed: false, error: 'This vacancy has been cancelled and cannot accept applications.' };
  }
  if (status === 'ON_HOLD') {
    return { allowed: false, error: 'This vacancy is currently on hold.' };
  }
  if (approved > 0 && joined >= approved) {
    return { allowed: false, error: 'All approved headcount for this vacancy has already been filled.' };
  }
  return { allowed: true };
}

export function canConvertToVacancy(params: {
  status: string;
  approvedHeadcount: number;
  joinedCount: number;
}): { allowed: boolean; error?: string } {
  const status = String(params.status || '').toUpperCase();
  const approved = Math.max(1, Number(params.approvedHeadcount || 1));
  const joined = Math.max(0, Number(params.joinedCount || 0));

  if (status === 'CANCELLED') {
    return { allowed: false, error: 'Cannot onboard candidate because the associated vacancy was cancelled.' };
  }
  if (joined >= approved) {
    return {
      allowed: false,
      error: `All approved headcount (${approved}) for this vacancy has already been filled.`,
    };
  }
  return { allowed: true };
}

export function shouldAutoCloseRequisition(params: {
  requisitionStatus: string;
  linkedVacancies: ReadonlyArray<{ status: string }>;
}): boolean {
  if (String(params.requisitionStatus || '').toUpperCase() !== 'APPROVED') {
    return false;
  }
  if (!Array.isArray(params.linkedVacancies) || params.linkedVacancies.length === 0) {
    return false;
  }
  return params.linkedVacancies.every((v) => {
    const st = String(v.status || '').toUpperCase();
    return st === 'CLOSED' || st === 'CANCELLED';
  });
}
