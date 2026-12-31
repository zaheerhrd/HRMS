import type { CandidateApplication, InterviewMode, InterviewType } from '../types/recruitment.ts';

export interface ScheduleInterviewFormState {
  applicationId: string;
  roundNumber: number;
  interviewType: InterviewType;
  interviewMode: InterviewMode;
  scheduledDate: string;
  scheduledTime: string;
  locationVenue: string;
  meetingLink: string;
  panelEmployeeIds: string[];
  remarks: string;
}

export interface ScheduleInterviewPanelMemberPayload {
  employeeId: string;
  roleInInterview: string;
  sequence: number;
}

export interface ScheduleInterviewPayload {
  applicationId: string;
  candidateId?: string;
  vacancyId?: string;
  roundNumber: number;
  interviewType: InterviewType;
  interviewMode: InterviewMode;
  scheduledDate: string;
  scheduledTime: string;
  locationVenue: string;
  meetingLink: string;
  panelEmployeeIds: string[];
  panelMemberIds: string[];
  panelMembers: ScheduleInterviewPanelMemberPayload[];
  remarks: string;
}

export function buildScheduleInterviewPayload(
  form: ScheduleInterviewFormState,
  applications: ReadonlyArray<Pick<CandidateApplication, 'id' | 'candidateId' | 'vacancyId'>>
): ScheduleInterviewPayload {
  const applicationId = String(form.applicationId || '').trim();
  const selectedApp = applications.find((a) => a.id === applicationId);
  const panelEmployeeIds = Array.isArray(form.panelEmployeeIds)
    ? form.panelEmployeeIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];

  const parsedRound = Number(form.roundNumber);
  const roundNumber = Number.isFinite(parsedRound) && parsedRound >= 1 ? Math.floor(parsedRound) : 1;

  return {
    applicationId,
    candidateId: selectedApp?.candidateId ? String(selectedApp.candidateId).trim() : undefined,
    vacancyId: selectedApp?.vacancyId ? String(selectedApp.vacancyId).trim() : undefined,
    roundNumber,
    interviewType: form.interviewType || 'Technical Interview',
    interviewMode: form.interviewMode || 'In-Person',
    scheduledDate: String(form.scheduledDate || '').trim(),
    scheduledTime: String(form.scheduledTime || '').trim(),
    locationVenue: String(form.locationVenue || '').trim(),
    meetingLink: String(form.meetingLink || '').trim(),
    panelEmployeeIds,
    panelMemberIds: panelEmployeeIds,
    panelMembers: panelEmployeeIds.map((empId, idx) => ({
      employeeId: empId,
      roleInInterview: idx === 0 ? 'Lead Interviewer' : 'Panelist',
      sequence: idx + 1,
    })),
    remarks: String(form.remarks || '').trim(),
  };
}

export function validateScheduleInterviewInput(
  payload: Pick<ScheduleInterviewPayload, 'applicationId' | 'scheduledDate' | 'scheduledTime'>
): string | null {
  if (!payload.applicationId) {
    return 'Please select a candidate application.';
  }
  if (!payload.scheduledDate) {
    return 'Please select a scheduled interview date.';
  }
  if (!payload.scheduledTime) {
    return 'Please select a scheduled interview time.';
  }
  return null;
}
