export type AvailabilityStatus =
  | 'PRESENT'
  | 'ABSENT'
  | 'ON_LEAVE_APPROVED'
  | 'LEAVE_PENDING'
  | 'WEEKLY_OFF'
  | 'PUBLIC_HOLIDAY'
  | 'SHIFT_ASSIGNED'
  | 'NOT_SCHEDULED'
  | 'NOT_RECORDED'
  | 'HALF_DAY'
  | 'OFFICIAL_DUTY';

export interface EmployeeAvailabilityDay {
  date: string; // YYYY-MM-DD
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designationName?: string | null;
  departmentName?: string | null;
  sectionName?: string | null;
  locationName?: string | null;
  shiftId?: string | null;
  shiftName?: string | null;
  shiftCode?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status: AvailabilityStatus;
  statusLabel: string;
  isFuture: boolean;
  isToday: boolean;
  isPast: boolean;
  isHalfDay: boolean;
  inTime?: string | null;
  outTime?: string | null;
  totalWorkHours?: number | null;
  leaveType?: string | null;
  leaveStatus?: string | null;
  leaveDays?: number | null;
  holidayName?: string | null;
  weeklyOffDay?: string | null;
  isOfficialDuty: boolean;
}

export interface TeamMemberAvailabilityRow {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designationName?: string | null;
  departmentName?: string | null;
  sectionName?: string | null;
  locationName?: string | null;
  defaultShiftName?: string | null;
  days: Record<string, EmployeeAvailabilityDay>; // keyed by YYYY-MM-DD
}

export interface DailyCoverageSummary {
  date: string;
  totalTeamMembers: number;
  presentCount: number;
  absentCount: number;
  onApprovedLeaveCount: number;
  leavePendingCount: number;
  weeklyOffCount: number;
  publicHolidayCount: number;
  attendanceNotRecordedCount: number;
  shiftAssignedCount: number;
  officialDutyCount: number;
  availableStaffCount: number;
  isUnderstaffed: boolean;
  understaffedBy: number;
  coveragePercentage: number;
}

export interface TeamAvailabilitySummary {
  date: string;
  totalTeamMembers: number;
  presentCount: number;
  absentCount: number;
  onApprovedLeaveCount: number;
  leavePendingCount: number;
  weeklyOffCount: number;
  publicHolidayCount: number;
  attendanceNotRecordedCount: number;
  shiftAssignedCount: number;
  officialDutyCount: number;
  availableStaffCount: number;
  minimumRequiredStaff: number;
  isUnderstaffed: boolean;
  understaffedBy: number;
  coveragePercentage: number;
}

export interface StaffingThresholdSettings {
  id?: string;
  managerId: string;
  departmentId?: string | null;
  minimumStaffCount: number;
  minimumStaffPercentage: number;
  alertThreshold: number;
  isEnabled: boolean;
}

export interface TeamAvailabilityQueryFilters {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  departmentId?: string;
  sectionId?: string;
  locationId?: string;
  shiftId?: string;
  employeeId?: string;
  status?: AvailabilityStatus;
  viewMode?: 'monthly' | 'weekly' | 'daily' | 'list';
}

export interface TeamAvailabilityResponse {
  range: {
    startDate: string;
    endDate: string;
  };
  today: string;
  dates: string[];
  members: TeamMemberAvailabilityRow[];
  dailySummaries: Record<string, DailyCoverageSummary>;
  overallSummary: TeamAvailabilitySummary;
  thresholdSettings: StaffingThresholdSettings;
}
