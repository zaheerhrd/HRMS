export interface AttendanceRateInput {
  presentCount: number;
  absentCount: number;
  lateCount: number;
  halfDayCount: number;
}

export interface AttendanceRateOutput {
  scheduledWorkingDays: number;
  attendanceRate: number;
  unplannedAbsenceRate: number;
  lateRate: number;
}

export function calculateAttendanceAndAbsenceRates(input: AttendanceRateInput): AttendanceRateOutput {
  const present = Math.max(0, Number(input.presentCount || 0));
  const absent = Math.max(0, Number(input.absentCount || 0));
  const late = Math.max(0, Number(input.lateCount || 0));
  const halfDay = Math.max(0, Number(input.halfDayCount || 0));

  const scheduledWorkingDays = present + absent + late + halfDay;
  if (scheduledWorkingDays <= 0) {
    return {
      scheduledWorkingDays: 0,
      attendanceRate: 0,
      unplannedAbsenceRate: 0,
      lateRate: 0,
    };
  }

  return {
    scheduledWorkingDays,
    attendanceRate: Number((((present + late) / scheduledWorkingDays) * 100).toFixed(1)),
    unplannedAbsenceRate: Number(((absent / scheduledWorkingDays) * 100).toFixed(1)),
    lateRate: Number(((late / scheduledWorkingDays) * 100).toFixed(1)),
  };
}

export interface DepartmentAttendanceItem {
  departmentId?: string;
  departmentName: string;
  scheduled: number;
  present: number;
  absent: number;
  late: number;
  halfDay?: number;
  missingPunches?: number;
  attendanceRate: number;
  unplannedAbsenceRate: number;
}

export interface RepeatedAbsenteeItem {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string;
  absentDays: number;
  consecutiveDays: number;
  unapprovedDays: number;
}

export interface AbsenteeismOverviewSummary {
  toleranceThreshold: number;
  exceedsTolerance: boolean;
  hotspotDepartments: Array<DepartmentAttendanceItem & { exceedsTolerance: boolean }>;
  hotspotCount: number;
  maxConsecutiveStreak: number;
  totalUnapprovedDays: number;
}

export function buildAbsenteeismOverview(params: {
  unplannedAbsenceRate: number;
  departmentBreakdown: DepartmentAttendanceItem[];
  repeatedAbsenteeism: RepeatedAbsenteeItem[];
  toleranceThreshold?: number;
}): AbsenteeismOverviewSummary {
  const toleranceThreshold = params.toleranceThreshold ?? 3.5;
  const hotspotDepartments = [...(params.departmentBreakdown || [])]
    .sort((a, b) => b.unplannedAbsenceRate - a.unplannedAbsenceRate || b.absent - a.absent)
    .map((dept) => ({
      ...dept,
      exceedsTolerance: dept.unplannedAbsenceRate > toleranceThreshold,
    }));

  const hotspotCount = hotspotDepartments.filter((d) => d.exceedsTolerance).length;
  const maxConsecutiveStreak = (params.repeatedAbsenteeism || []).reduce(
    (max, item) => Math.max(max, Number(item.consecutiveDays || 0)),
    0
  );
  const totalUnapprovedDays = (params.repeatedAbsenteeism || []).reduce(
    (sum, item) => sum + Number(item.unapprovedDays || 0),
    0
  );

  return {
    toleranceThreshold,
    exceedsTolerance: Number(params.unplannedAbsenceRate || 0) > toleranceThreshold,
    hotspotDepartments,
    hotspotCount,
    maxConsecutiveStreak,
    totalUnapprovedDays,
  };
}
