export type AttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'HOLIDAY'
  | 'WEEKLY_OFF'
  | 'OFF_DAY_WORKED'
  | 'HOLIDAY_WORKED'
  | 'INCOMPLETE'
  | 'MISSING_PUNCH'
  | 'SHORT_HOURS'
  | 'REST_DAY'
  | 'EXCUSED'
  | 'NOT_SCHEDULED';

export type PunchType = 'CHECK_IN' | 'CHECK_OUT' | 'IN' | 'OUT' | 'UNKNOWN';
export type PunchSource = 'BIOMETRIC' | 'DEVICE' | 'MOBILE' | 'WEB' | 'MANUAL' | 'LEGACY_IMPORT' | 'AUTO';

export interface DailyAttendanceRecord {
  id: string;
  employeeId: string;
  attendanceDate: string;
  firstPunchIn?: string | null;
  lastPunchOut?: string | null;
  scheduledIn: string | null;
  scheduledOut: string | null;
  actualIn: string | null;
  actualOut: string | null;
  actualWorkMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  scheduledHours: string;
  workedHours: string;
  normalHours: string;
  overtimeHours: string;
  shortHours: string;
  attendanceStatus: AttendanceStatus;
  attendanceSource: PunchSource;
  weeklyOffSource?: 'ROSTER' | 'EMPLOYEE_RULE' | 'SHIFT_DEFAULT' | 'CALENDAR' | 'NONE' | null;
  shiftId?: string | null;
  isLate: boolean;
  isHalfDay: boolean;
  isLeave?: boolean;
  leaveTypeCode?: string | null;
  leaveTypeName?: string | null;
  isOvertime: boolean;
  isRegularized: boolean;
  regularizationStatus?: string;
  regularizationReason?: string | null;
  approvalStatus?: string;
  remarks?: string | null;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  shiftName?: string;
  shiftCode?: string;
  weeklyOffDays?: string[];
}

export interface AttendancePunch {
  id: string;
  employeeId: string;
  punchTime: string;
  punchDate: string;
  punchType: string;
  punchSource: string;
  latitude?: string | null;
  longitude?: string | null;
  locationAccuracy?: string | null;
  isManual: boolean;
  manualEntryReason?: string | null;
  deviceCode?: string | null;
  deviceName?: string | null;
  employeeName?: string;
  employeeCode?: string;
}

export interface ShiftRosterRecord {
  id: string;
  employeeId: string;
  rosterDate?: string | null;
  startDate: string;
  endDate: string;
  shiftId?: string | null;
  isWeeklyOff: boolean;
  isHoliday: boolean;
  weeklyOffDays?: string | null;
  status: string;
  remarks?: string | null;
  employeeName?: string;
  employeeCode?: string;
  departmentName?: string;
  locationName?: string;
  shiftName?: string;
  shiftCode?: string;
  startTime?: string;
  endTime?: string;
  isOvernight?: boolean;
}

export interface AttendanceRegularizationRecord {
  id: string;
  employeeId: string;
  attendanceDate: string;
  regularizationType: string;
  requestedIn?: string | null;
  requestedOut?: string | null;
  reason: string;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'DRAFT' | 'CANCELLED';
  requestedAt: string;
  approvedAt?: string | null;
  approvalRemarks?: string | null;
  employeeName?: string;
  employeeCode?: string;
}

export interface AttendanceOvertimeRecord {
  id: string;
  employeeId: string;
  overtimeDate: string;
  overtimeType: string;
  eligibleHours: string;
  requestedHours: string;
  approvedHours: string;
  status: 'CALCULATED' | 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'PROCESSED';
  approvalRemarks?: string | null;
  employeeName?: string;
  employeeCode?: string;
}

export interface AttendanceDevice {
  id: string;
  companyId: string;
  locationId: string;
  deviceCode: string;
  deviceName: string;
  deviceIp?: string | null;
  port: number;
  deviceType: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ERROR' | 'OFFLINE';
  lastSyncAt?: string | null;
}

export interface AttendanceLocation {
  id: string;
  companyId: string;
  locationName: string;
  latitude: string;
  longitude: string;
  radiusMeters: number;
  isActive: boolean;
}

export interface AttendancePeriod {
  id: string;
  companyId: string;
  periodName: string;
  periodCode: string;
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'PROCESSING' | 'REVIEW' | 'CLOSED' | 'REOPENED';
  closedAt?: string | null;
  remarks?: string | null;
}

export interface AttendanceProcessingBatch {
  id: string;
  batchNumber: string;
  dateFrom: string;
  dateTo: string;
  employeesProcessed: number;
  totalPresent: number;
  totalAbsent: number;
  totalLate: number;
  totalOvertimeHours: string;
  status: string;
  processedAt: string;
}

export interface AttendanceStats {
  date: string;
  totalActiveEmployees: number;
  presentToday: number;
  lateToday: number;
  absentToday: number;
  onLeaveToday: number;
  missingPunchesToday: number;
  earlyDeparturesToday: number;
  halfDayToday: number;
  overtimeToday: number;
  offDayWorkedToday: number;
  holidayWorkedToday: number;
  pendingRegularizations: number;
  pendingOvertimeApprovals: number;
  devicesTotal: number;
  devicesActive: number;
}

export type BiometricModel = 'CL2010A' | 'CL4000A' | 'MB460/ID' | 'GENERIC_ZK';
export type DeviceConnectionType = 'DIRECT_TCP' | 'SITE_CONNECTOR' | 'ADMS_PUSH' | 'V2011_SYNC';

export interface AttendanceDevice {
  id: string;
  companyId: string;
  locationId: string;
  deviceCode: string;
  deviceName: string;
  deviceIp?: string | null;
  port: number;
  deviceType: string;
  model: BiometricModel;
  serialNumber?: string | null;
  commPassword?: string | null;
  connectionType: DeviceConnectionType;
  transport?: 'DIRECT_TCP' | 'CONNECTOR_ASSIGNED' | 'CLOUD_ADMS' | string | null;
  isActive?: boolean;
  siteConnectorId?: string | null;
  syncIntervalMinutes: number;
  firmwareVersion?: string | null;
  deviceLocationNote?: string | null;
  healthStatus: 'HEALTHY' | 'WARNING' | 'ERROR' | 'OFFLINE';
  lastErrorMessage?: string | null;
  lastSuccessSyncAt?: string | null;
  totalPunchesSynced: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ERROR' | 'OFFLINE';
  lastSyncAt?: string | null;
  createdAt: string;
  locationName?: string;
  connectorName?: string;
}

export interface SiteConnector {
  id: string;
  companyId: string;
  locationId?: string | null;
  connectorCode: string;
  connectorName: string;
  apiKey: string;
  hostName?: string | null;
  ipAddress?: string | null;
  osInfo?: string | null;
  version: string;
  status: 'ONLINE' | 'OFFLINE' | 'DEGRADED' | 'STANDBY';
  lastHeartbeatAt?: string | null;
  syncIntervalMinutes: number;
  bufferCount: number;
  configJson?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  locationName?: string;
  assignedDevicesCount?: number;
}

export interface DeviceSyncLog {
  id: string;
  companyId: string;
  deviceId?: string | null;
  connectorId?: string | null;
  syncType: 'AUTO_SCHEDULE' | 'MANUAL_POLL' | 'CONNECTOR_PUSH' | 'ADMS_PUSH' | 'V2011_SYNC' | 'SIMULATION';
  startTime: string;
  endTime?: string | null;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  recordsFetched: number;
  recordsInserted: number;
  duplicatesSkipped: number;
  unmatchedCount: number;
  errorMessage?: string | null;
  detailsJson?: string | null;
  createdAt: string;
  deviceName?: string;
  connectorName?: string;
}

export interface DeviceUnmatchedPunch {
  id: string;
  companyId: string;
  deviceId?: string | null;
  rawEmployeeRef: string;
  punchTime: string;
  punchType: string;
  punchSource: string;
  status: 'PENDING' | 'RESOLVED' | 'IGNORED';
  resolvedEmployeeId?: string | null;
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  createdAt: string;
  deviceName?: string;
  employeeName?: string;
  employeeCode?: string;
}

export interface RawBiometricPunchPayload {
  enrollNumber: string; // Employee ID or PIN in machine
  punchTime: string | Date; // ISO string or YYYY-MM-DD HH:mm:ss
  verifyMode?: number; // 1=Finger, 2=PIN, 15=Face, 4=Card
  inOutMode?: number; // 0=CheckIn, 1=CheckOut, 2=BreakOut, 3=BreakIn, 4=OT-In, 5=OT-Out
  workCode?: number;
  deviceSerialNumber?: string;
  deviceIp?: string;
}

export interface SyncBatchResult {
  batchId: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  recordsReceived: number;
  recordsInserted: number;
  duplicatesSkipped: number;
  unmatchedCount: number;
  affectedEmployeesCount: number;
  errors?: string[];
}
