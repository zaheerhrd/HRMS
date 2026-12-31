import type { TrainingProgram } from '../types/training.ts';

export interface TrainingSessionFormState {
  batchNumber: string;
  sessionTitle: string;
  programId: string;
  trainerId: string;
  deliveryMode: string;
  venueName: string;
  virtualMeetingUrl: string;
  startDate: string;
  endDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  totalDurationHours: string;
  maxCapacity: number;
  budgetAllocated: string;
  passingScorePercentage: string;
  notes: string;
}

export interface TrainingSessionPayload extends TrainingSessionFormState {
  companyId: string;
  sessionCode: string;
  sessionType: string;
  startTime: string;
  endTime: string;
  venue: string;
  capacity: number;
  budgetedCost: string;
  remarks: string;
}

export function buildTrainingSessionPayload(
  form: TrainingSessionFormState,
  activeCompanyId: string,
  programs: ReadonlyArray<Pick<TrainingProgram, 'id' | 'companyId'>>
): TrainingSessionPayload {
  const programId = String(form.programId || '').trim();
  const matchedProgram = programs.find((p) => p.id === programId);
  const companyId = String(activeCompanyId || matchedProgram?.companyId || '').trim();
  const sessionCode = String(form.batchNumber || '').trim().toUpperCase();
  const deliveryMode = String(form.deliveryMode || 'CLASSROOM').trim() || 'CLASSROOM';
  const resolvedVenue =
    deliveryMode === 'VIRTUAL'
      ? String(form.virtualMeetingUrl || form.venueName || '').trim()
      : String(form.venueName || '').trim();
  const startTime = String(form.dailyStartTime || '09:00').trim().slice(0, 10) || '09:00';
  const endTime = String(form.dailyEndTime || '17:00').trim().slice(0, 10) || '17:00';
  const parsedCapacity = Number(form.maxCapacity);
  const capacity = Number.isFinite(parsedCapacity) && parsedCapacity >= 1 ? Math.floor(parsedCapacity) : 25;

  return {
    ...form,
    batchNumber: sessionCode,
    programId,
    trainerId: String(form.trainerId || '').trim(),
    sessionTitle: String(form.sessionTitle || '').trim(),
    startDate: String(form.startDate || '').trim(),
    endDate: String(form.endDate || '').trim(),
    deliveryMode,
    companyId,
    sessionCode,
    sessionType: deliveryMode,
    startTime,
    endTime,
    venue: resolvedVenue,
    capacity,
    budgetedCost: String(form.budgetAllocated || '0').trim(),
    remarks: String(form.notes || '').trim(),
  };
}

export function validateTrainingSessionInput(
  payload: Pick<TrainingSessionPayload, 'companyId' | 'programId' | 'sessionCode' | 'sessionTitle' | 'startDate' | 'endDate'>
): string | null {
  if (!payload.companyId) {
    return 'Company could not be determined for this batch. Please select a company or program.';
  }
  if (!payload.programId) {
    return 'Please select a Program Curriculum.';
  }
  if (!payload.sessionCode) {
    return 'Batch Number / Session Code is required.';
  }
  if (!payload.sessionTitle) {
    return 'Session / Cohort Title is required.';
  }
  if (!payload.startDate || !payload.endDate) {
    return 'Start Date and End Date are required.';
  }
  if (payload.endDate < payload.startDate) {
    return 'End Date cannot be earlier than Start Date.';
  }
  return null;
}
