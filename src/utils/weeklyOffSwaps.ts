export type WeeklyOffSwapReasonType =
  | 'POWER_CUT'
  | 'MATERIAL_SHORTAGE'
  | 'URGENT_ORDER'
  | 'MAINTENANCE'
  | 'OTHER';

export interface WeeklyOffSwapReasonMeta {
  value: WeeklyOffSwapReasonType;
  label: string;
}

export const WEEKLY_OFF_SWAP_REASONS: WeeklyOffSwapReasonMeta[] = [
  { value: 'POWER_CUT', label: 'Power Cut / Load Shedding' },
  { value: 'MATERIAL_SHORTAGE', label: 'Material Shortage' },
  { value: 'URGENT_ORDER', label: 'Urgent Production / Order' },
  { value: 'MAINTENANCE', label: 'Machine Maintenance' },
  { value: 'OTHER', label: 'Other Operational Reason' },
];

export function getSwapReasonLabel(reasonType: string | null | undefined): string {
  const match = WEEKLY_OFF_SWAP_REASONS.find((r) => r.value === reasonType);
  return match ? match.label : reasonType || 'Other';
}

export function isValidIsoDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === trimmed;
}

export function validateSwapDatePair(
  originalOffDate: string,
  substituteOffDate: string
): { valid: boolean; error?: string } {
  if (!isValidIsoDateString(originalOffDate)) {
    return { valid: false, error: 'Original Weekly Off Date must be a valid YYYY-MM-DD date.' };
  }
  if (!isValidIsoDateString(substituteOffDate)) {
    return { valid: false, error: 'Substitute Off Date must be a valid YYYY-MM-DD date.' };
  }
  if (originalOffDate === substituteOffDate) {
    return { valid: false, error: 'Original Off Date and Substitute Off Date must be different dates.' };
  }
  return { valid: true };
}

export function formatSwapDayName(dateStr: string): string {
  if (!isValidIsoDateString(dateStr)) return dateStr || '';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dt = new Date(`${dateStr}T00:00:00Z`);
  return days[dt.getUTCDay()];
}

export interface SwapPreviewEmployeeItem {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string;
  shiftName: string;
  isOriginalScheduledOff: boolean;
  isSubstituteScheduledOff: boolean;
  hasConflict: boolean;
  conflictLevel: 'NONE' | 'WARNING' | 'BLOCKING';
  conflicts: string[];
  recommendedSelected: boolean;
}

export function classifySwapConflicts(input: {
  originalOffDate: string;
  substituteOffDate: string;
  isOriginalScheduledOff: boolean;
  isSubstituteScheduledOff: boolean;
  hasLeaveOnOriginal: boolean;
  hasLeaveOnSubstitute: boolean;
  hasHolidayOnOriginal: boolean;
  hasHolidayOnSubstitute: boolean;
  hasExistingSwapOnOriginal: boolean;
  hasExistingSwapOnSubstitute: boolean;
  isOriginalLocked: boolean;
  isSubstituteLocked: boolean;
}): {
  hasConflict: boolean;
  conflictLevel: 'NONE' | 'WARNING' | 'BLOCKING';
  conflicts: string[];
  recommendedSelected: boolean;
} {
  const conflicts: string[] = [];
  let blocking = false;
  let warning = false;

  if (input.isOriginalLocked) {
    conflicts.push(`Period closed/locked on ${input.originalOffDate}`);
    blocking = true;
  }
  if (input.isSubstituteLocked) {
    conflicts.push(`Period closed/locked on ${input.substituteOffDate}`);
    blocking = true;
  }
  if (input.hasExistingSwapOnOriginal) {
    conflicts.push(`Already has an active swap on ${input.originalOffDate}`);
    blocking = true;
  }
  if (input.hasExistingSwapOnSubstitute) {
    conflicts.push(`Already has an active swap on ${input.substituteOffDate}`);
    blocking = true;
  }
  if (input.hasHolidayOnOriginal) {
    conflicts.push(`Gazetted holiday on ${input.originalOffDate}`);
    warning = true;
  }
  if (input.hasHolidayOnSubstitute) {
    conflicts.push(`Gazetted holiday on ${input.substituteOffDate}`);
    warning = true;
  }
  if (input.hasLeaveOnOriginal) {
    conflicts.push(`Approved leave on ${input.originalOffDate}`);
    warning = true;
  }
  if (input.hasLeaveOnSubstitute) {
    conflicts.push(`Approved leave on ${input.substituteOffDate}`);
    warning = true;
  }
  if (!input.isOriginalScheduledOff) {
    conflicts.push(`${formatSwapDayName(input.originalOffDate)} is not currently scheduled as Weekly Off`);
    warning = true;
  }
  if (input.isSubstituteScheduledOff) {
    conflicts.push(`${formatSwapDayName(input.substituteOffDate)} is already a scheduled Weekly Off`);
    warning = true;
  }

  const conflictLevel: 'NONE' | 'WARNING' | 'BLOCKING' = blocking
    ? 'BLOCKING'
    : warning
    ? 'WARNING'
    : 'NONE';

  return {
    hasConflict: conflicts.length > 0,
    conflictLevel,
    conflicts,
    recommendedSelected: !blocking && input.isOriginalScheduledOff && !input.hasHolidayOnSubstitute && !input.hasLeaveOnOriginal && !input.hasLeaveOnSubstitute && !input.isSubstituteScheduledOff,
  };
}

export interface SwapExportRow {
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  originalOffDate: string;
  substituteOffDate: string;
  shiftName?: string | null;
  reasonType: string;
  reason?: string | null;
  status: string;
  createdByName?: string | null;
  createdAt?: string | null;
  batchId: string;
}

export function buildSwapExportRecords(rows: SwapExportRow[]): Array<Record<string, string>> {
  return rows.map((r, idx) => ({
    'Sr #': String(idx + 1),
    'Emp ID': r.employeeCode || '',
    'Employee Name': r.employeeName || '',
    Department: r.departmentName || 'Unassigned',
    'Original Off (Worked)': `${r.originalOffDate} (${formatSwapDayName(r.originalOffDate)})`,
    'Substitute Off (Rest)': `${r.substituteOffDate} (${formatSwapDayName(r.substituteOffDate)})`,
    'Shift Override': r.shiftName || 'Regular Roster Shift',
    Reason: getSwapReasonLabel(r.reasonType),
    Remarks: r.reason || '',
    Status: r.status,
    'Applied By': r.createdByName || '',
    'Applied At': r.createdAt ? String(r.createdAt).slice(0, 19).replace('T', ' ') : '',
    'Batch Ref': r.batchId ? r.batchId.slice(0, 8) : '',
  }));
}

export function computeSwapSummaryStats(
  rows: Array<{ employeeId: string; status: string; originalOffDate: string; batchId: string }>,
  currentYearMonth: string
): {
  activeSwaps: number;
  activeEmployees: number;
  thisMonthSwaps: number;
  cancelledSwaps: number;
  activeBatches: number;
} {
  const activeRows = rows.filter((r) => r.status === 'ACTIVE');
  const cancelledRows = rows.filter((r) => r.status === 'CANCELLED');
  const activeEmployees = new Set(activeRows.map((r) => r.employeeId)).size;
  const activeBatches = new Set(activeRows.map((r) => r.batchId)).size;
  const thisMonthSwaps = activeRows.filter((r) =>
    String(r.originalOffDate || '').startsWith(currentYearMonth)
  ).length;

  return {
    activeSwaps: activeRows.length,
    activeEmployees,
    thisMonthSwaps,
    cancelledSwaps: cancelledRows.length,
    activeBatches,
  };
}
