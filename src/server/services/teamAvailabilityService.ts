import * as XLSX from '../../utils/excelAdapter.ts';
import { db } from '../../db/index.ts';
import {
  employees,
  departments,
  sections,
  locations,
  designations,
  shifts,
  shiftRosters,
  employeeWeeklyOffRules,
  holidays,
  dailyAttendance,
  leaveApplications,
  leaveTypes,
  teamAvailabilitySettings,
} from '../../db/schema.ts';
import { eq, inArray, and, gte, lte, or, sql } from 'drizzle-orm';
import {
  type AvailabilityStatus,
  type EmployeeAvailabilityDay,
  type TeamMemberAvailabilityRow,
  type DailyCoverageSummary,
  type TeamAvailabilitySummary,
  type StaffingThresholdSettings,
  type TeamAvailabilityQueryFilters,
  type TeamAvailabilityResponse,
} from '../../types/teamAvailability.ts';

function parseWeeklyOffDays(raw: string | null | undefined): string[] {
  if (!raw) return ['Sunday'];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim());
  } catch {
    if (raw.includes(',')) return raw.split(',').map((s) => s.trim());
    return [raw.trim()];
  }
  return ['Sunday'];
}

function getDayName(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

function generateDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(startDate);
  const end = new Date(endDate);
  const curr = new Date(start);

  while (curr <= end) {
    dates.push(curr.toISOString().slice(0, 10));
    curr.setUTCDate(curr.getUTCDate() + 1);
  }
  return dates;
}

export class TeamAvailabilityService {
  /**
   * Retrieves or creates default staffing threshold settings for a manager
   */
  public static async getStaffingThresholdSettings(
    managerEmployeeId: string,
    departmentId?: string | null,
  ): Promise<StaffingThresholdSettings> {
    const [existing] = await db
      .select()
      .from(teamAvailabilitySettings)
      .where(eq(teamAvailabilitySettings.managerEmployeeId, managerEmployeeId))
      .limit(1);

    if (existing) {
      return {
        id: existing.id,
        managerId: existing.managerEmployeeId,
        departmentId: existing.departmentId,
        minimumStaffCount: existing.minStaffingThreshold,
        minimumStaffPercentage: parseFloat(existing.minStaffingPercentage) || 70,
        alertThreshold: existing.minStaffingThreshold,
        isEnabled: existing.alertEnabled,
      };
    }

    // Default configuration: 5 staff members or 70% threshold
    return {
      managerId: managerEmployeeId,
      departmentId: departmentId || null,
      minimumStaffCount: 5,
      minimumStaffPercentage: 70,
      alertThreshold: 5,
      isEnabled: true,
    };
  }

  /**
   * Updates or inserts staffing threshold settings for a manager
   */
  public static async updateStaffingThresholdSettings(
    managerEmployeeId: string,
    data: {
      departmentId?: string | null;
      minimumStaffCount?: number;
      minimumStaffPercentage?: number;
      alertEnabled?: boolean;
    },
  ): Promise<StaffingThresholdSettings> {
    const [existing] = await db
      .select()
      .from(teamAvailabilitySettings)
      .where(eq(teamAvailabilitySettings.managerEmployeeId, managerEmployeeId))
      .limit(1);

    const minCount =
      data.minimumStaffCount !== undefined ? Math.max(0, data.minimumStaffCount) : 5;
    const minPct =
      data.minimumStaffPercentage !== undefined
        ? Math.min(100, Math.max(0, data.minimumStaffPercentage)).toFixed(2)
        : '70.00';
    const alertOn = data.alertEnabled !== undefined ? data.alertEnabled : true;

    if (existing) {
      const [updated] = await db
        .update(teamAvailabilitySettings)
        .set({
          departmentId: data.departmentId !== undefined ? data.departmentId : existing.departmentId,
          minStaffingThreshold: minCount,
          minStaffingPercentage: minPct,
          alertEnabled: alertOn,
          updatedAt: new Date(),
        })
        .where(eq(teamAvailabilitySettings.id, existing.id))
        .returning();

      return {
        id: updated.id,
        managerId: updated.managerEmployeeId,
        departmentId: updated.departmentId,
        minimumStaffCount: updated.minStaffingThreshold,
        minimumStaffPercentage: parseFloat(updated.minStaffingPercentage) || 70,
        alertThreshold: updated.minStaffingThreshold,
        isEnabled: updated.alertEnabled,
      };
    }

    const [inserted] = await db
      .insert(teamAvailabilitySettings)
      .values({
        managerEmployeeId,
        departmentId: data.departmentId || null,
        minStaffingThreshold: minCount,
        minStaffingPercentage: minPct,
        alertEnabled: alertOn,
      })
      .returning();

    return {
      id: inserted.id,
      managerId: inserted.managerEmployeeId,
      departmentId: inserted.departmentId,
      minimumStaffCount: inserted.minStaffingThreshold,
      minimumStaffPercentage: parseFloat(inserted.minStaffingPercentage) || 70,
      alertThreshold: inserted.minStaffingThreshold,
      isEnabled: inserted.alertEnabled,
    };
  }

  /**
   * Builds the comprehensive team availability matrix for the specified manager scope and date filters.
   */
  public static async getTeamAvailability(
    managerEmployeeId: string,
    teamEmployeeIds: string[],
    filters: TeamAvailabilityQueryFilters,
  ): Promise<TeamAvailabilityResponse> {
    const today = new Date().toISOString().slice(0, 10);

    // Default to current month window if not provided
    let startDate = filters.startDate;
    let endDate = filters.endDate;
    if (!startDate || !endDate) {
      const now = new Date();
      const y = now.getUTCFullYear();
      const m = now.getUTCMonth();
      startDate = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      endDate = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
    }

    const dates = generateDateRange(startDate, endDate);

    // If manager has zero authorized team members
    if (!teamEmployeeIds || teamEmployeeIds.length === 0) {
      const threshold = await this.getStaffingThresholdSettings(managerEmployeeId);
      return {
        range: { startDate, endDate },
        today,
        dates,
        members: [],
        dailySummaries: {},
        overallSummary: {
          date: today,
          totalTeamMembers: 0,
          presentCount: 0,
          absentCount: 0,
          onApprovedLeaveCount: 0,
          leavePendingCount: 0,
          weeklyOffCount: 0,
          publicHolidayCount: 0,
          attendanceNotRecordedCount: 0,
          shiftAssignedCount: 0,
          officialDutyCount: 0,
          availableStaffCount: 0,
          minimumRequiredStaff: threshold.minimumStaffCount,
          isUnderstaffed: false,
          understaffedBy: 0,
          coveragePercentage: 100,
        },
        thresholdSettings: threshold,
      };
    }

    // 1. Fetch team members with profile & master details
    const empConditions = [inArray(employees.id, teamEmployeeIds), eq(employees.status, 'ACTIVE')];

    if (filters.departmentId) empConditions.push(eq(employees.departmentId, filters.departmentId));
    if (filters.sectionId) empConditions.push(eq(employees.sectionId, filters.sectionId));
    if (filters.locationId) empConditions.push(eq(employees.locationId, filters.locationId));
    if (filters.shiftId) empConditions.push(eq(employees.shiftId, filters.shiftId));
    if (filters.employeeId) empConditions.push(eq(employees.id, filters.employeeId));

    const teamList = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        sectionId: employees.sectionId,
        sectionName: sections.sectionName,
        locationId: employees.locationId,
        locationName: locations.locationName,
        designationId: employees.designationId,
        designationName: designations.designationName,
        shiftId: employees.shiftId,
        shiftName: shifts.shiftName,
        shiftCode: shifts.shiftCode,
        startTime: shifts.startTime,
        endTime: shifts.endTime,
        weeklyOffDays: shifts.weeklyOffDays,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(sections, eq(employees.sectionId, sections.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .where(and(...empConditions))
      .orderBy(employees.fullName);

    const targetEmpIds = teamList.map((t) => t.id);

    // If filtered set is empty
    const threshold = await this.getStaffingThresholdSettings(
      managerEmployeeId,
      teamList[0]?.departmentId || null,
    );

    if (targetEmpIds.length === 0) {
      return {
        range: { startDate, endDate },
        today,
        dates,
        members: [],
        dailySummaries: {},
        overallSummary: {
          date: today,
          totalTeamMembers: 0,
          presentCount: 0,
          absentCount: 0,
          onApprovedLeaveCount: 0,
          leavePendingCount: 0,
          weeklyOffCount: 0,
          publicHolidayCount: 0,
          attendanceNotRecordedCount: 0,
          shiftAssignedCount: 0,
          officialDutyCount: 0,
          availableStaffCount: 0,
          minimumRequiredStaff: threshold.minimumStaffCount,
          isUnderstaffed: false,
          understaffedBy: 0,
          coveragePercentage: 100,
        },
        thresholdSettings: threshold,
      };
    }

    // 2. Query Public Holidays in Range
    const holidayRecords = await db
      .select({
        holidayDate: sql<string>`${holidays.holidayDate}::text`,
        holidayName: holidays.holidayName,
        holidayType: holidays.holidayType,
      })
      .from(holidays)
      .where(and(gte(holidays.holidayDate, startDate), lte(holidays.holidayDate, endDate)));

    const holidayMap = new Map<string, { holidayName: string; holidayType: string }>();
    holidayRecords.forEach((h) => {
      holidayMap.set(h.holidayDate, { holidayName: h.holidayName, holidayType: h.holidayType });
    });

    // 3. Query Shift Rosters in Range
    const rosterRecords = await db
      .select({
        id: shiftRosters.id,
        employeeId: shiftRosters.employeeId,
        rosterDate: sql<string>`${shiftRosters.rosterDate}::text`,
        startDate: sql<string>`${shiftRosters.startDate}::text`,
        endDate: sql<string>`${shiftRosters.endDate}::text`,
        shiftId: shiftRosters.shiftId,
        shiftName: shifts.shiftName,
        shiftCode: shifts.shiftCode,
        startTime: shifts.startTime,
        endTime: shifts.endTime,
        isWeeklyOff: shiftRosters.isWeeklyOff,
        isHoliday: shiftRosters.isHoliday,
        weeklyOffDays: shiftRosters.weeklyOffDays,
      })
      .from(shiftRosters)
      .leftJoin(shifts, eq(shiftRosters.shiftId, shifts.id))
      .where(
        and(
          inArray(shiftRosters.employeeId, targetEmpIds),
          eq(shiftRosters.status, 'APPROVED'),
          or(
            and(gte(shiftRosters.rosterDate, startDate), lte(shiftRosters.rosterDate, endDate)),
            and(lte(shiftRosters.startDate, endDate), gte(shiftRosters.endDate, startDate)),
          ),
        ),
      );

    // Map rosters by employeeId -> date -> roster
    const empRostersMap = new Map<string, Map<string, any>>();
    for (const r of rosterRecords) {
      if (!empRostersMap.has(r.employeeId)) {
        empRostersMap.set(r.employeeId, new Map());
      }
      const map = empRostersMap.get(r.employeeId)!;

      if (r.rosterDate) {
        map.set(r.rosterDate, r);
      } else if (r.startDate && r.endDate) {
        // Expand date range
        const rDates = generateDateRange(
          r.startDate < startDate ? startDate : r.startDate,
          r.endDate > endDate ? endDate : r.endDate,
        );
        for (const rd of rDates) {
          map.set(rd, r);
        }
      }
    }

    // 4. Query Employee Specific Weekly Off Rules
    const weeklyOffRuleRecords = await db
      .select({
        employeeId: employeeWeeklyOffRules.employeeId,
        weeklyOffDays: employeeWeeklyOffRules.weeklyOffDays,
        effectiveFrom: sql<string>`${employeeWeeklyOffRules.effectiveFrom}::text`,
        effectiveTo: sql<string>`${employeeWeeklyOffRules.effectiveTo}::text`,
      })
      .from(employeeWeeklyOffRules)
      .where(
        and(
          inArray(employeeWeeklyOffRules.employeeId, targetEmpIds),
          eq(employeeWeeklyOffRules.status, 'ACTIVE'),
        ),
      );

    const empWeeklyOffMap = new Map<string, any[]>();
    weeklyOffRuleRecords.forEach((w) => {
      if (!empWeeklyOffMap.has(w.employeeId)) empWeeklyOffMap.set(w.employeeId, []);
      empWeeklyOffMap.get(w.employeeId)!.push(w);
    });

    // 5. Query Daily Attendance (Layer 3 Source of Truth)
    const attendanceRecords = await db
      .select({
        employeeId: dailyAttendance.employeeId,
        attendanceDate: sql<string>`${dailyAttendance.attendanceDate}::text`,
        punchIn: dailyAttendance.punchIn,
        punchOut: dailyAttendance.punchOut,
        firstPunchIn: dailyAttendance.firstPunchIn,
        lastPunchOut: dailyAttendance.lastPunchOut,
        actualIn: dailyAttendance.actualIn,
        actualOut: dailyAttendance.actualOut,
        workedHours: dailyAttendance.workedHours,
        attendanceStatus: dailyAttendance.attendanceStatus,
        isLeave: dailyAttendance.isLeave,
        leaveTypeCode: dailyAttendance.leaveTypeCode,
        isHalfDay: dailyAttendance.isHalfDay,
        regularizationStatus: dailyAttendance.regularizationStatus,
        regularizationReason: dailyAttendance.regularizationReason,
      })
      .from(dailyAttendance)
      .where(
        and(
          inArray(dailyAttendance.employeeId, targetEmpIds),
          gte(dailyAttendance.attendanceDate, startDate),
          lte(dailyAttendance.attendanceDate, endDate),
        ),
      );

    const attendanceMap = new Map<string, any>();
    attendanceRecords.forEach((a) => {
      attendanceMap.set(`${a.employeeId}_${a.attendanceDate}`, a);
    });

    // 6. Query Leave Applications
    const leaveRecords = await db
      .select({
        id: leaveApplications.id,
        employeeId: leaveApplications.employeeId,
        fromDate: sql<string>`${leaveApplications.fromDate}::text`,
        toDate: sql<string>`${leaveApplications.toDate}::text`,
        status: leaveApplications.status,
        isHalfDay: leaveApplications.isHalfDay,
        totalCalendarDays: leaveApplications.totalCalendarDays,
        leaveTypeName: leaveTypes.leaveName,
        leaveTypeCode: leaveTypes.leaveCode,
      })
      .from(leaveApplications)
      .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(
        and(
          inArray(leaveApplications.employeeId, targetEmpIds),
          sql`${leaveApplications.status} NOT IN ('REJECTED', 'CANCELLED', 'DRAFT')`,
          lte(leaveApplications.fromDate, endDate),
          gte(leaveApplications.toDate, startDate),
        ),
      );

    const empLeavesMap = new Map<string, any[]>();
    leaveRecords.forEach((l) => {
      if (!empLeavesMap.has(l.employeeId)) empLeavesMap.set(l.employeeId, []);
      empLeavesMap.get(l.employeeId)!.push(l);
    });

    // 7. Matrix Computation
    const memberRows: TeamMemberAvailabilityRow[] = [];
    const dailySummaries: Record<string, DailyCoverageSummary> = {};

    // Initialize daily summaries
    for (const d of dates) {
      dailySummaries[d] = {
        date: d,
        totalTeamMembers: teamList.length,
        presentCount: 0,
        absentCount: 0,
        onApprovedLeaveCount: 0,
        leavePendingCount: 0,
        weeklyOffCount: 0,
        publicHolidayCount: 0,
        attendanceNotRecordedCount: 0,
        shiftAssignedCount: 0,
        officialDutyCount: 0,
        availableStaffCount: 0,
        isUnderstaffed: false,
        understaffedBy: 0,
        coveragePercentage: 0,
      };
    }

    for (const emp of teamList) {
      const daysMap: Record<string, EmployeeAvailabilityDay> = {};

      for (const d of dates) {
        const isFuture = d > today;
        const isToday = d === today;
        const isPast = d < today;
        const dayOfWeek = getDayName(d);

        // Check Holiday
        const holiday = holidayMap.get(d);

        // Check Weekly Off
        let isWeeklyOff = false;
        let weeklyOffDayName = dayOfWeek;

        // A. Shift roster override
        const roster = empRostersMap.get(emp.id)?.get(d);
        if (roster) {
          if (roster.isWeeklyOff) isWeeklyOff = true;
          if (roster.weeklyOffDays) {
            const rosterOffDays = parseWeeklyOffDays(roster.weeklyOffDays);
            if (rosterOffDays.includes(dayOfWeek)) isWeeklyOff = true;
          }
        } else {
          // B. Employee weekly off rule
          const rules = empWeeklyOffMap.get(emp.id) || [];
          const activeRule = rules.find((r) => {
            if (r.effectiveFrom && r.effectiveFrom > d) return false;
            if (r.effectiveTo && r.effectiveTo < d) return false;
            return true;
          });

          if (activeRule && activeRule.weeklyOffDays) {
            const ruleOffDays = parseWeeklyOffDays(activeRule.weeklyOffDays);
            if (ruleOffDays.includes(dayOfWeek)) isWeeklyOff = true;
          } else {
            // C. Shift default weekly off
            const shiftOffDays = parseWeeklyOffDays(emp.weeklyOffDays);
            if (shiftOffDays.includes(dayOfWeek)) isWeeklyOff = true;
          }
        }

        // Check Leaves covering date d
        const empLeaves = empLeavesMap.get(emp.id) || [];
        const matchedLeave = empLeaves.find((l) => l.fromDate <= d && l.toDate >= d);

        // Check Attendance record
        const att = attendanceMap.get(`${emp.id}_${d}`);

        // State Machine Decision
        let status: AvailabilityStatus = 'NOT_SCHEDULED';
        let statusLabel = 'Not Scheduled';
        let inTime: string | null = null;
        let outTime: string | null = null;
        let totalHours: number | null = null;
        let isHalfDay = false;
        let isOfficialDuty = false;
        let leaveType: string | null = null;
        let leaveStatus: string | null = null;
        let leaveDays: number | null = null;

        // Shift information to display
        const shiftId = roster?.shiftId || emp.shiftId;
        const shiftName = roster?.shiftName || emp.shiftName;
        const shiftCode = roster?.shiftCode || emp.shiftCode;
        const startTime = roster?.startTime || emp.startTime;
        const endTime = roster?.endTime || emp.endTime;

        if (matchedLeave) {
          leaveType = matchedLeave.leaveTypeName || 'Leave';
          leaveDays = matchedLeave.totalCalendarDays;
          isHalfDay = matchedLeave.isHalfDay;

          if (matchedLeave.status === 'APPROVED') {
            status = 'ON_LEAVE_APPROVED';
            statusLabel = `On Leave – Approved (${leaveType})`;
            leaveStatus = 'APPROVED';
          } else {
            status = 'LEAVE_PENDING';
            statusLabel = `Leave Pending (${leaveType})`;
            leaveStatus = 'PENDING';
          }
        } else if (att) {
          // Process Layer 3 Attendance record
          inTime = att.actualIn || att.punchIn || att.firstPunchIn || null;
          outTime = att.actualOut || att.punchOut || att.lastPunchOut || null;
          totalHours = att.workedHours ? parseFloat(att.workedHours) : null;
          isHalfDay = att.isHalfDay;

          const attStatus = (att.attendanceStatus || '').toUpperCase();

          if (attStatus === 'EXCUSED' || att.regularizationReason === 'OFFICIAL_DUTY') {
            status = 'OFFICIAL_DUTY';
            statusLabel = 'On Official Duty';
            isOfficialDuty = true;
          } else if (attStatus === 'ON_LEAVE' || att.isLeave) {
            status = 'ON_LEAVE_APPROVED';
            statusLabel = `On Leave (${att.leaveTypeCode || 'Approved'})`;
            leaveStatus = 'APPROVED';
          } else if (attStatus === 'WEEKLY_OFF') {
            status = 'WEEKLY_OFF';
            statusLabel = 'Weekly Off';
          } else if (attStatus === 'HOLIDAY') {
            status = 'PUBLIC_HOLIDAY';
            statusLabel = `Holiday (${holiday?.holidayName || 'Public'})`;
          } else if (attStatus === 'ABSENT') {
            status = 'ABSENT';
            statusLabel = 'Absent';
          } else if (att.isHalfDay || attStatus === 'HALF_DAY') {
            status = 'HALF_DAY';
            statusLabel = 'Half Day';
          } else if (
            ['PRESENT', 'LATE', 'OFF_DAY_WORKED', 'HOLIDAY_WORKED'].includes(attStatus) ||
            inTime
          ) {
            status = 'PRESENT';
            statusLabel = attStatus === 'LATE' ? 'Present (Late)' : 'Present';
          } else if (isPast) {
            status = 'NOT_RECORDED';
            statusLabel = 'Attendance Not Recorded';
          } else if (isToday) {
            status = shiftName ? 'SHIFT_ASSIGNED' : 'NOT_SCHEDULED';
            statusLabel = shiftName ? `Shift: ${shiftName}` : 'Not Scheduled';
          }
        } else if (holiday) {
          status = 'PUBLIC_HOLIDAY';
          statusLabel = `Holiday: ${holiday.holidayName}`;
        } else if (isWeeklyOff) {
          status = 'WEEKLY_OFF';
          statusLabel = 'Weekly Off';
        } else if (isFuture) {
          if (shiftName) {
            status = 'SHIFT_ASSIGNED';
            statusLabel = `Shift: ${shiftName} (${startTime || ''}-${endTime || ''})`;
          } else {
            status = 'NOT_SCHEDULED';
            statusLabel = 'Not Scheduled';
          }
        } else if (isToday) {
          if (shiftName) {
            status = 'SHIFT_ASSIGNED';
            statusLabel = `Shift: ${shiftName}`;
          } else {
            status = 'NOT_SCHEDULED';
            statusLabel = 'Not Scheduled';
          }
        } else {
          // Past date with no attendance, no holiday, no weekly off, no leave
          if (shiftName) {
            status = 'NOT_RECORDED';
            statusLabel = 'Attendance Not Recorded';
          } else {
            status = 'NOT_SCHEDULED';
            statusLabel = 'Not Scheduled';
          }
        }

        const dayItem: EmployeeAvailabilityDay = {
          date: d,
          employeeId: emp.id,
          employeeCode: emp.employeeId,
          employeeName: emp.fullName,
          designationName: emp.designationName,
          departmentName: emp.departmentName,
          sectionName: emp.sectionName,
          locationName: emp.locationName,
          shiftId,
          shiftName,
          shiftCode,
          startTime,
          endTime,
          status,
          statusLabel,
          isFuture,
          isToday,
          isPast,
          isHalfDay,
          inTime,
          outTime,
          totalWorkHours: totalHours,
          leaveType,
          leaveStatus,
          leaveDays,
          holidayName: holiday?.holidayName || null,
          weeklyOffDay: isWeeklyOff ? weeklyOffDayName : null,
          isOfficialDuty,
        };

        daysMap[d] = dayItem;

        // Aggregate daily summary
        const summary = dailySummaries[d];
        if (status === 'PRESENT') summary.presentCount++;
        else if (status === 'ABSENT') summary.absentCount++;
        else if (status === 'ON_LEAVE_APPROVED') summary.onApprovedLeaveCount++;
        else if (status === 'LEAVE_PENDING') summary.leavePendingCount++;
        else if (status === 'WEEKLY_OFF') summary.weeklyOffCount++;
        else if (status === 'PUBLIC_HOLIDAY') summary.publicHolidayCount++;
        else if (status === 'NOT_RECORDED') summary.attendanceNotRecordedCount++;
        else if (status === 'SHIFT_ASSIGNED') summary.shiftAssignedCount++;
        else if (status === 'HALF_DAY') {
          summary.presentCount += 0.5;
        } else if (status === 'OFFICIAL_DUTY') {
          summary.officialDutyCount++;
        }
      }

      // Filter by status if filter requested
      if (filters.status) {
        const matchesStatus = Object.values(daysMap).some((day) => day.status === filters.status);
        if (!matchesStatus) continue;
      }

      memberRows.push({
        employeeId: emp.id,
        employeeCode: emp.employeeId,
        employeeName: emp.fullName,
        designationName: emp.designationName,
        departmentName: emp.departmentName,
        sectionName: emp.sectionName,
        locationName: emp.locationName,
        defaultShiftName: emp.shiftName,
        days: daysMap,
      });
    }

    // Calculate understaffing and coverage for each day
    const minRequired = threshold.minimumStaffCount || 1;
    for (const d of dates) {
      const ds = dailySummaries[d];
      // Available staff on this day
      ds.availableStaffCount = Math.floor(
        ds.presentCount + ds.shiftAssignedCount + ds.officialDutyCount,
      );

      ds.coveragePercentage =
        ds.totalTeamMembers > 0
          ? Math.min(100, Math.round((ds.availableStaffCount / ds.totalTeamMembers) * 100))
          : 100;

      if (threshold.isEnabled) {
        // Staffing coverage threshold evaluation
        const percentageRequired = Math.ceil(
          (threshold.minimumStaffPercentage / 100) * ds.totalTeamMembers,
        );
        const effectiveRequired = Math.max(minRequired, percentageRequired);

        if (ds.availableStaffCount < effectiveRequired) {
          ds.isUnderstaffed = true;
          ds.understaffedBy = effectiveRequired - ds.availableStaffCount;
        } else {
          ds.isUnderstaffed = false;
          ds.understaffedBy = 0;
        }
      }
    }

    // Overall summary for today or target date
    const targetDateSummary = dailySummaries[today] || Object.values(dailySummaries)[0] || {
      date: today,
      totalTeamMembers: teamList.length,
      presentCount: 0,
      absentCount: 0,
      onApprovedLeaveCount: 0,
      leavePendingCount: 0,
      weeklyOffCount: 0,
      publicHolidayCount: 0,
      attendanceNotRecordedCount: 0,
      shiftAssignedCount: 0,
      officialDutyCount: 0,
      availableStaffCount: 0,
      isUnderstaffed: false,
      understaffedBy: 0,
      coveragePercentage: 100,
    };

    const overallSummary: TeamAvailabilitySummary = {
      date: targetDateSummary.date,
      totalTeamMembers: targetDateSummary.totalTeamMembers,
      presentCount: Math.round(targetDateSummary.presentCount),
      absentCount: targetDateSummary.absentCount,
      onApprovedLeaveCount: targetDateSummary.onApprovedLeaveCount,
      leavePendingCount: targetDateSummary.leavePendingCount,
      weeklyOffCount: targetDateSummary.weeklyOffCount,
      publicHolidayCount: targetDateSummary.publicHolidayCount,
      attendanceNotRecordedCount: targetDateSummary.attendanceNotRecordedCount,
      shiftAssignedCount: targetDateSummary.shiftAssignedCount,
      officialDutyCount: targetDateSummary.officialDutyCount,
      availableStaffCount: targetDateSummary.availableStaffCount,
      minimumRequiredStaff: minRequired,
      isUnderstaffed: targetDateSummary.isUnderstaffed,
      understaffedBy: targetDateSummary.understaffedBy,
      coveragePercentage: targetDateSummary.coveragePercentage,
    };

    return {
      range: { startDate, endDate },
      today,
      dates,
      members: memberRows,
      dailySummaries,
      overallSummary,
      thresholdSettings: threshold,
    };
  }

  /**
   * Generates formatted Excel (.xlsx) workbook for Team Availability Calendar matrix.
   */
  public static async exportTeamAvailabilityToExcel(
    managerEmployeeId: string,
    teamEmployeeIds: string[],
    filters: TeamAvailabilityQueryFilters,
  ): Promise<Buffer> {
    const data = await this.getTeamAvailability(managerEmployeeId, teamEmployeeIds, filters);

    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData: any[][] = [
      ['ENTERPRISE HRMS - TEAM AVAILABILITY & COVERAGE REPORT'],
      ['Generated On', new Date().toLocaleString()],
      ['Date Range', `${data.range.startDate} to ${data.range.endDate}`],
      ['Total Team Members', data.members.length],
      ['Minimum Required Staff Threshold', data.thresholdSettings.minimumStaffCount],
      ['Minimum Staffing Required %', `${data.thresholdSettings.minimumStaffPercentage}%`],
      ['Threshold Alert Enabled', data.thresholdSettings.isEnabled ? 'YES' : 'NO'],
      [],
      ['DAILY STAFFING & COVERAGE SUMMARY'],
      [
        'Date',
        'Day',
        'Total Team',
        'Present',
        'Absent',
        'On Leave (Approved)',
        'Leave Pending',
        'Weekly Off',
        'Holiday',
        'Shift Assigned',
        'Available Staff',
        'Coverage %',
        'Status',
      ],
    ];

    for (const d of data.dates) {
      const s = data.dailySummaries[d];
      if (!s) continue;
      summaryData.push([
        d,
        getDayName(d),
        s.totalTeamMembers,
        s.presentCount,
        s.absentCount,
        s.onApprovedLeaveCount,
        s.leavePendingCount,
        s.weeklyOffCount,
        s.publicHolidayCount,
        s.shiftAssignedCount,
        s.availableStaffCount,
        `${s.coveragePercentage}%`,
        s.isUnderstaffed ? `UNDERSTAFFED (-${s.understaffedBy})` : 'ADEQUATE',
      ]);
    }

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Coverage Summary');

    // Sheet 2: Employee Availability Matrix
    const headerRow = [
      'Emp Code',
      'Employee Name',
      'Designation',
      'Department',
      'Section',
      'Shift',
      ...data.dates.map((d) => `${d} (${getDayName(d).slice(0, 3)})`),
    ];

    const matrixData: any[][] = [headerRow];

    for (const m of data.members) {
      const row = [
        m.employeeCode,
        m.employeeName,
        m.designationName || '-',
        m.departmentName || '-',
        m.sectionName || '-',
        m.defaultShiftName || '-',
        ...data.dates.map((d) => {
          const day = m.days[d];
          if (!day) return '-';
          if (day.status === 'ON_LEAVE_APPROVED') return `Leave: ${day.leaveType || 'Approved'}`;
          if (day.status === 'LEAVE_PENDING') return `Pending: ${day.leaveType || 'Pending'}`;
          if (day.status === 'PUBLIC_HOLIDAY') return `Holiday: ${day.holidayName || 'Public'}`;
          if (day.status === 'WEEKLY_OFF') return 'Weekly Off';
          if (day.status === 'PRESENT')
            return `Present ${day.inTime ? `(${day.inTime}-${day.outTime || ''})` : ''}`;
          if (day.status === 'ABSENT') return 'Absent';
          if (day.status === 'HALF_DAY') return 'Half Day';
          if (day.status === 'OFFICIAL_DUTY') return 'Official Duty';
          if (day.status === 'SHIFT_ASSIGNED') return `Shift: ${day.shiftName || 'Assigned'}`;
          if (day.status === 'NOT_RECORDED') return 'Not Recorded';
          return 'Not Scheduled';
        }),
      ];
      matrixData.push(row);
    }

    const wsMatrix = XLSX.utils.aoa_to_sheet(matrixData);
    XLSX.utils.book_append_sheet(wb, wsMatrix, 'Availability Matrix');

    return await XLSX.writeBuffer(wb);
  }
}
