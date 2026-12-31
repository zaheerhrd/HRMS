import { parseDateToDb } from './dateUtils.ts';

export interface AttendanceRowState {
  isPresent: boolean;
  hours: string;
  remarks: string;
}

export interface BulkAttendanceRecordInput {
  employeeId: string;
  isPresent?: boolean;
  attendanceStatus?: string;
  hoursAttended?: string | number;
  attendancePercentage?: string | number;
  remarks?: string | null;
}

export interface BulkAttendancePayload {
  sessionId: string;
  attendanceDate: string;
  records: Array<{
    employeeId: string;
    isPresent: boolean;
    attendanceStatus: 'PRESENT' | 'PARTIAL' | 'ABSENT';
    hoursAttended: string;
    remarks: string;
  }>;
}

export function buildBulkAttendancePayload(params: {
  sessionId: string;
  attendanceDate: string;
  recordsMap: Record<string, AttendanceRowState>;
  expectedSessionHours?: number;
}): BulkAttendancePayload {
  const expected = params.expectedSessionHours && params.expectedSessionHours > 0 ? params.expectedSessionHours : 8;
  const sessionId = String(params.sessionId || '').trim();
  const attendanceDate = parseDateToDb(params.attendanceDate);

  const records = Object.entries(params.recordsMap || {}).map(([employeeId, row]) => {
    const isPresent = Boolean(row?.isPresent);
    const parsedHours = Number.parseFloat(String(row?.hours ?? '0'));
    const safeHours = isPresent ? (Number.isFinite(parsedHours) && parsedHours >= 0 ? parsedHours : expected) : 0;
    const resolved = resolveAttendanceStatusAndPct({
      isPresent,
      hoursAttended: safeHours,
      expectedSessionHours: expected,
    });

    return {
      employeeId: String(employeeId).trim(),
      isPresent,
      attendanceStatus: resolved.attendanceStatus,
      hoursAttended: resolved.hoursAttended,
      remarks: String(row?.remarks || '').trim(),
    };
  });

  return {
    sessionId,
    attendanceDate,
    records,
  };
}

export function validateBulkAttendanceInput(payload: Pick<BulkAttendancePayload, 'sessionId' | 'attendanceDate' | 'records'>): string | null {
  if (!String(payload.sessionId || '').trim()) {
    return 'Please select a cohort batch.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.attendanceDate || '').trim())) {
    return 'Please select a valid session attendance date.';
  }
  if (!Array.isArray(payload.records) || payload.records.length === 0) {
    return 'No participant attendance records to save.';
  }
  return null;
}

export function resolveAttendanceStatusAndPct(input: {
  isPresent?: boolean;
  attendanceStatus?: string;
  hoursAttended?: string | number;
  attendancePercentage?: string | number;
  expectedSessionHours?: number;
}): {
  attendanceStatus: 'PRESENT' | 'PARTIAL' | 'ABSENT';
  participantAttendanceStatus: 'ATTENDED' | 'PARTIALLY_ATTENDED' | 'ABSENT';
  attendancePercentage: string;
  hoursAttended: string;
} {
  const expected = input.expectedSessionHours && input.expectedSessionHours > 0 ? input.expectedSessionHours : 8;
  const rawStatus = String(input.attendanceStatus || '').trim().toUpperCase();
  const explicitlyAbsent = input.isPresent === false || rawStatus === 'ABSENT';

  if (explicitlyAbsent) {
    return {
      attendanceStatus: 'ABSENT',
      participantAttendanceStatus: 'ABSENT',
      attendancePercentage: '0.00',
      hoursAttended: '0.00',
    };
  }

  let hours = Number.parseFloat(String(input.hoursAttended ?? ''));
  let pct = Number.parseFloat(String(input.attendancePercentage ?? ''));

  if (!Number.isFinite(hours) || hours < 0) {
    if (Number.isFinite(pct) && pct >= 0) {
      hours = (Math.min(100, pct) / 100) * expected;
    } else {
      hours = expected;
    }
  }

  if (!Number.isFinite(pct) || pct < 0) {
    pct = expected > 0 ? Math.min(100, (hours / expected) * 100) : 100;
  }
  pct = Math.min(100, Math.max(0, Math.round(pct * 100) / 100));

  const isPartial = rawStatus === 'PARTIAL' || (hours > 0 && hours < expected && pct < 100);
  if (hours === 0 && pct === 0) {
    return {
      attendanceStatus: 'ABSENT',
      participantAttendanceStatus: 'ABSENT',
      attendancePercentage: '0.00',
      hoursAttended: '0.00',
    };
  }

  return {
    attendanceStatus: isPartial ? 'PARTIAL' : 'PRESENT',
    participantAttendanceStatus: isPartial ? 'PARTIALLY_ATTENDED' : 'ATTENDED',
    attendancePercentage: pct.toFixed(2),
    hoursAttended: hours.toFixed(2),
  };
}

export function mapAttendanceRecordForUi(
  record: {
    attendanceStatus?: string | null;
    attendancePercentage?: string | number | null;
    hoursAttended?: string | number | null;
    isPresent?: boolean | null;
    remarks?: string | null;
  } | null | undefined,
  expectedSessionHours = 8
): AttendanceRowState {
  const expected = expectedSessionHours > 0 ? expectedSessionHours : 8;
  if (!record) {
    return {
      isPresent: true,
      hours: expected.toFixed(2),
      remarks: '',
    };
  }

  const status = String(record.attendanceStatus || '').trim().toUpperCase();
  const isPresent =
    record.isPresent !== undefined && record.isPresent !== null
      ? Boolean(record.isPresent)
      : status !== 'ABSENT' && status !== 'CANCELLED';

  if (!isPresent) {
    return {
      isPresent: false,
      hours: '0.00',
      remarks: String(record.remarks || ''),
    };
  }

  const directHours = Number.parseFloat(String(record.hoursAttended ?? ''));
  if (Number.isFinite(directHours) && directHours > 0) {
    return {
      isPresent: true,
      hours: directHours.toFixed(2),
      remarks: String(record.remarks || ''),
    };
  }

  const pct = Number.parseFloat(String(record.attendancePercentage ?? '100'));
  const derivedHours = Number.isFinite(pct) && pct > 0 ? (pct / 100) * expected : expected;
  return {
    isPresent: true,
    hours: derivedHours.toFixed(2),
    remarks: String(record.remarks || ''),
  };
}
