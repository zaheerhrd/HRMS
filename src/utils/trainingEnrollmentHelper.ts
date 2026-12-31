export interface EnrollmentFormState {
  sessionId: string;
  employeeId: string;
  nominationType: string;
  remarks: string;
}

export interface EnrollmentPayload {
  sessionId: string;
  employeeId: string;
  nominationType: string;
  nominationSource: string;
  remarks: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function buildEnrollmentPayload(form: EnrollmentFormState): EnrollmentPayload {
  const sessionId = String(form.sessionId || '').trim();
  const employeeId = String(form.employeeId || '').trim();
  const nominationType = String(form.nominationType || 'MANAGER').trim() || 'MANAGER';
  const remarks = String(form.remarks || '').trim();

  return {
    sessionId,
    employeeId,
    nominationType,
    nominationSource: nominationType,
    remarks,
  };
}

export function validateEnrollmentInput(
  payload: Pick<EnrollmentPayload, 'sessionId' | 'employeeId'>
): string | null {
  if (!String(payload.sessionId || '').trim()) {
    return 'Please select a Target Batch.';
  }
  if (!String(payload.employeeId || '').trim()) {
    return 'Please select an Employee to enroll.';
  }
  return null;
}

export function normalizeParticipantRecord<T extends Record<string, any>>(raw: T): T & {
  employeeName: string;
  employeeFullName: string;
  nominationType: string;
  nominationSource: string;
} {
  const resolvedName = String(raw.employeeName || raw.employeeFullName || '').trim();
  const resolvedNomination = String(raw.nominationType || raw.nominationSource || 'HR_NOMINATION').trim();
  return {
    ...raw,
    employeeName: resolvedName,
    employeeFullName: resolvedName,
    nominationType: resolvedNomination,
    nominationSource: resolvedNomination,
  };
}

export function isDuplicateParticipantError(err: any): boolean {
  const code = err?.code || err?.cause?.code;
  const constraint = String(err?.constraint || err?.cause?.constraint || '');
  const message = String(err?.message || err?.cause?.message || '');
  return (
    code === '23505' ||
    constraint.includes('uq_session_employee_participant') ||
    message.includes('uq_session_employee_participant')
  );
}
