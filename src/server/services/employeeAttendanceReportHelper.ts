export interface EmployeeAttendanceSettingsLike {
  attendanceMachineId?: string | null;
  webInAllowed?: boolean | null;
  webOutAllowed?: boolean | null;
  mobileInAllowed?: boolean | null;
  mobileOutAllowed?: boolean | null;
}

export interface FormattedEmployeePunchColumns {
  attendanceMachineId: string;
  webInAllowed: 'Allowed' | 'Blocked';
  webOutAllowed: 'Allowed' | 'Blocked';
  mobileInAllowed: 'Allowed' | 'Restricted';
}

export const EMPLOYEE_ATTENDANCE_REPORT_COLUMN_KEYS = [
  'webInAllowed',
  'webOutAllowed',
  'mobileInAllowed',
  'attendanceMachineId',
] as const;

export const EMPLOYEE_ATTENDANCE_REPORT_COLUMN_ALIASES: Record<string, string> = {
  webInAllowed: 'Web Check-In Allowed',
  webOutAllowed: 'Web Check-Out Allowed',
  mobileInAllowed: 'Mobile GPS Punch Allowed',
  attendanceMachineId: 'Biometric Machine ID',
};

/**
 * Formats employee attendance & punch authorization settings for analytics datasets & tabular reports.
 * Matches schema defaults when no dedicated `employee_attendance_settings` row exists:
 * - webInAllowed defaults to true ('Allowed')
 * - webOutAllowed defaults to true ('Allowed')
 * - mobileInAllowed defaults to false ('Restricted')
 * - attendanceMachineId defaults to 'N/A'
 */
export function formatEmployeeAttendancePunchColumns(
  settings?: EmployeeAttendanceSettingsLike | null
): FormattedEmployeePunchColumns {
  const machineId =
    settings?.attendanceMachineId !== undefined &&
    settings?.attendanceMachineId !== null &&
    String(settings.attendanceMachineId).trim() !== ''
      ? String(settings.attendanceMachineId).trim()
      : 'N/A';

  const webIn = settings?.webInAllowed === false ? 'Blocked' : 'Allowed';
  const webOut = settings?.webOutAllowed === false ? 'Blocked' : 'Allowed';
  const mobileAllowed = settings?.mobileInAllowed === true ? 'Allowed' : 'Restricted';

  return {
    attendanceMachineId: machineId,
    webInAllowed: webIn,
    webOutAllowed: webOut,
    mobileInAllowed: mobileAllowed,
  };
}

export function isEmployeeDetailReportTarget(reportName?: string | null, dataset?: string | null): boolean {
  if ((dataset || '').toLowerCase() !== 'employees') return false;
  const name = (reportName || '').toLowerCase();
  return name.includes('employee detail') || name.includes('employee dossier');
}

/**
 * Idempotently appends any missing attendance & punch rule columns (Web In, Web Out,
 * Mobile GPS, Biometric Machine ID) to existing Employee Detail / Dossier saved report definitions.
 */
export function appendEmployeeAttendanceReportColumns(report: {
  selectedColumns?: string[] | null;
  columnOrder?: string[] | null;
  columnAliases?: Record<string, string> | null;
}): {
  changed: boolean;
  selectedColumns: string[];
  columnOrder: string[];
  columnAliases: Record<string, string>;
} {
  const existingSelected = Array.isArray(report.selectedColumns) ? [...report.selectedColumns] : [];
  const existingOrder = Array.isArray(report.columnOrder) ? [...report.columnOrder] : [];
  const existingAliases = report.columnAliases ? { ...report.columnAliases } : {};

  const missingSelected = EMPLOYEE_ATTENDANCE_REPORT_COLUMN_KEYS.filter(
    (key) => !existingSelected.includes(key)
  );
  const missingOrder =
    existingOrder.length > 0
      ? EMPLOYEE_ATTENDANCE_REPORT_COLUMN_KEYS.filter((key) => !existingOrder.includes(key))
      : [];

  if (missingSelected.length === 0 && missingOrder.length === 0) {
    return {
      changed: false,
      selectedColumns: existingSelected,
      columnOrder: existingOrder,
      columnAliases: existingAliases,
    };
  }

  const nextSelected = [...existingSelected, ...missingSelected];
  const nextOrder =
    existingOrder.length > 0
      ? [...existingOrder, ...missingOrder]
      : [...nextSelected];

  const nextAliases: Record<string, string> = { ...existingAliases };
  for (const key of EMPLOYEE_ATTENDANCE_REPORT_COLUMN_KEYS) {
    if (!nextAliases[key]) {
      nextAliases[key] = EMPLOYEE_ATTENDANCE_REPORT_COLUMN_ALIASES[key];
    }
  }

  return {
    changed: true,
    selectedColumns: nextSelected,
    columnOrder: nextOrder,
    columnAliases: nextAliases,
  };
}
