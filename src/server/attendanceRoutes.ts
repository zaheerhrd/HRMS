import { randomUUID } from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendanceAdjustments,
  attendanceDevices,
  attendanceLocations,
  attendanceOvertimeRecords,
  attendancePeriods,
  attendanceProcessingBatches,
  attendancePunches,
  attendanceRegularizations,
  companies,
  dailyAttendance,
  departments,
  designations,
  deviceSyncLogs,
  employeeAttendanceSettings,
  employeeWeeklyOffRules,
  employees,
  employeeAssignments,
  holidays,
  locations,
  payrollPeriods,
  sections,
  separationCases,
  shiftRosters,
  shifts,
  users,
  workCalendars,
  leaveApplications,
  leaveApplicationDays,
  leaveTypes,
  weeklyOffSwaps,
} from '../db/schema.ts';
import { logAudit } from '../middleware/audit.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import {
  processEmployeeDailyAttendance,
  runBatchAttendanceProcessing,
  timeStringToMinutes,
  minutesToTimeString,
  resolveEmployeeWeeklyOff,
  resolveEmployeeLastWorkingDate,
  parseWeeklyOffDays,
  evaluateShiftWeeklyOff,
  extractSaturdayPattern,
} from './attendanceEngine.ts';
import {
  classifySwapConflicts,
  computeSwapSummaryStats,
  getSwapReasonLabel,
  isValidIsoDateString,
  validateSwapDatePair,
} from '../utils/weeklyOffSwaps.ts';
import { isAttendanceDateLocked } from './services/integratedPeriodClosingService.ts';
import { sanitizeDate, sanitizeString, sanitizeUuid } from './utils/sanitize.ts';
import {
  buildEmployeeAttendanceStatement,
  resolveStatementEmployee,
} from '../utils/employeeAttendanceStatementReport.ts';
import {
  type AttendanceExceptionType,
  buildAttendanceExceptionReport,
} from '../utils/attendanceExceptionReport.ts';
import {
  detectShiftChanges,
  type ShiftObservation,
} from '../utils/operationsReports.ts';

export const attendanceRouter = Router();

// ==========================================
// 1. ATTENDANCE DASHBOARD STATS
// ==========================================
attendanceRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];

    const whereConditions = [eq(dailyAttendance.attendanceDate, dateStr)];
    if (companyId) {
      whereConditions.push(eq(dailyAttendance.companyId, companyId));
    }

    const records = await db
      .select()
      .from(dailyAttendance)
      .where(and(...whereConditions));

    // Get total active employees
    const empWhere = [eq(employees.status, 'ACTIVE')];
    if (companyId) empWhere.push(eq(employees.companyId, companyId));
    const [empCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employees)
      .where(and(...empWhere));

    const totalActiveEmployees = Number(empCount?.count || 0);
    const presentToday = records.filter(r => ['PRESENT', 'LATE', 'HALF_DAY'].includes(r.attendanceStatus)).length;
    const lateToday = records.filter(r => r.isLate).length;
    const absentToday = records.filter(r => r.attendanceStatus === 'ABSENT').length;
    const onLeaveToday = records.filter(r => r.attendanceStatus === 'ON_LEAVE').length;
    const missingPunchesToday = records.filter(r => r.attendanceStatus === 'MISSING_PUNCH').length;
    const earlyDeparturesToday = records.filter(r => r.earlyDepartureMinutes > 0).length;
    const halfDayToday = records.filter(r => r.isHalfDay).length;
    const overtimeToday = records.filter(r => r.isOvertime).length;
    const weeklyOffToday = records.filter(r => r.attendanceStatus === 'WEEKLY_OFF').length;
    const offDayWorkedToday = records.filter(r => r.attendanceStatus === 'OFF_DAY_WORKED').length;
    const holidayWorkedToday = records.filter(r => r.attendanceStatus === 'HOLIDAY_WORKED').length;

    // Pending regularizations
    const regWhere = [eq(attendanceRegularizations.status, 'SUBMITTED')];
    if (companyId) regWhere.push(eq(attendanceRegularizations.companyId, companyId));
    const [pendingRegs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendanceRegularizations)
      .where(and(...regWhere));

    // Pending overtimes
    const otWhere = [eq(attendanceOvertimeRecords.status, 'CALCULATED')];
    if (companyId) otWhere.push(eq(attendanceOvertimeRecords.companyId, companyId));
    const [pendingOts] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendanceOvertimeRecords)
      .where(and(...otWhere));

    // Active biometric devices
    const [deviceStats] = await db
      .select({
        total: sql<number>`count(*)`,
        active: sql<number>`count(*) filter (where status = 'ACTIVE')`,
      })
      .from(attendanceDevices);

    res.json({
      date: dateStr,
      totalActiveEmployees,
      presentToday,
      lateToday,
      absentToday,
      onLeaveToday,
      missingPunchesToday,
      earlyDeparturesToday,
      halfDayToday,
      overtimeToday,
      weeklyOffToday,
      offDayWorkedToday,
      holidayWorkedToday,
      pendingRegularizations: Number(pendingRegs?.count || 0),
      pendingOvertimeApprovals: Number(pendingOts?.count || 0),
      devicesTotal: Number(deviceStats?.total || 0),
      devicesActive: Number(deviceStats?.active || 0),
    });
  } catch (error: any) {
    console.error('Error fetching attendance stats:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch attendance stats' });
  }
});

// ==========================================
// 2. DAILY ATTENDANCE LEDGER (Layer 3)
// ==========================================
attendanceRouter.get('/daily', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      locationId,
      departmentId,
      shiftId,
      date,
      dateFrom,
      dateTo,
      status,
      employeeId,
      weeklyOffSource,
      weeklyOffDay,
      search,
    } = req.query;

    const conditions: any[] = [];

    if (companyId) conditions.push(eq(dailyAttendance.companyId, companyId as string));
    if (locationId) conditions.push(eq(dailyAttendance.locationId, locationId as string));
    if (departmentId) conditions.push(eq(dailyAttendance.departmentId, departmentId as string));
    if (shiftId) conditions.push(eq(dailyAttendance.shiftId, shiftId as string));
    if (employeeId) conditions.push(eq(dailyAttendance.employeeId, employeeId as string));
    if (weeklyOffSource && weeklyOffSource !== 'ALL') {
      conditions.push(eq(dailyAttendance.weeklyOffSource, weeklyOffSource as string));
    }
    if (status && status !== 'ALL') {
      conditions.push(eq(dailyAttendance.attendanceStatus, status as string));
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      conditions.push(
        or(
          ilike(employees.fullName, q),
          ilike(employees.employeeId, q)
        )
      );
    }

    if (date) {
      conditions.push(eq(dailyAttendance.attendanceDate, date as string));
    } else if (dateFrom && dateTo) {
      conditions.push(gte(dailyAttendance.attendanceDate, dateFrom as string));
      conditions.push(lte(dailyAttendance.attendanceDate, dateTo as string));
    } else {
      // Default: today
      const today = new Date().toISOString().split('T')[0];
      conditions.push(eq(dailyAttendance.attendanceDate, today));
    }

    const records = await db
      .select({
        id: dailyAttendance.id,
        employeeId: dailyAttendance.employeeId,
        attendanceDate: dailyAttendance.attendanceDate,
        firstPunchIn: dailyAttendance.firstPunchIn,
        lastPunchOut: dailyAttendance.lastPunchOut,
        shiftId: dailyAttendance.shiftId,
        scheduledIn: dailyAttendance.scheduledIn,
        scheduledOut: dailyAttendance.scheduledOut,
        actualIn: dailyAttendance.actualIn,
        actualOut: dailyAttendance.actualOut,
        actualWorkMinutes: dailyAttendance.actualWorkMinutes,
        breakMinutes: dailyAttendance.breakMinutes,
        lateMinutes: dailyAttendance.lateMinutes,
        earlyDepartureMinutes: dailyAttendance.earlyDepartureMinutes,
        overtimeMinutes: dailyAttendance.overtimeMinutes,
        scheduledHours: dailyAttendance.scheduledHours,
        workedHours: dailyAttendance.workedHours,
        normalHours: dailyAttendance.normalHours,
        overtimeHours: dailyAttendance.overtimeHours,
        shortHours: dailyAttendance.shortHours,
        absentHours: dailyAttendance.absentHours,
        attendanceStatus: dailyAttendance.attendanceStatus,
        attendanceSource: dailyAttendance.attendanceSource,
        weeklyOffSource: dailyAttendance.weeklyOffSource,
        isLate: dailyAttendance.isLate,
        isHalfDay: dailyAttendance.isHalfDay,
        isLeave: dailyAttendance.isLeave,
        leaveTypeCode: dailyAttendance.leaveTypeCode,
        isOvertime: dailyAttendance.isOvertime,
        isRegularized: dailyAttendance.isRegularized,
        regularizationStatus: dailyAttendance.regularizationStatus,
        regularizationReason: dailyAttendance.regularizationReason,
        approvalStatus: dailyAttendance.approvalStatus,
        remarks: dailyAttendance.remarks,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        designationId: employees.designationId,
        designationName: designations.designationName,
        departmentName: departments.departmentName,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        locationName: locations.locationName,
        shiftName: shifts.shiftName,
        shiftCode: shifts.shiftCode,
        weeklyOffDays: shifts.weeklyOffDays,
      })
      .from(dailyAttendance)
      .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
      .leftJoin(departments, eq(dailyAttendance.departmentId, departments.id))
      .leftJoin(shifts, eq(dailyAttendance.shiftId, shifts.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(dailyAttendance.companyId, companies.id))
      .leftJoin(locations, eq(dailyAttendance.locationId, locations.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(dailyAttendance.attendanceDate), employees.employeeId);

    // Dynamic Enrichment & Resolution for Employee Roster & Weekly Offs
    let result = records as any[];

    if (employeeId && (dateFrom && dateTo)) {
      // Fetch employee master record for metadata
      const [empMaster] = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          companyId: employees.companyId,
          departmentId: employees.departmentId,
          designationId: employees.designationId,
          shiftId: employees.shiftId,
          joiningDate: employees.joiningDate,
          lastWorkingDate: employees.lastWorkingDate,
          departmentName: departments.departmentName,
        })
        .from(employees)
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(or(eq(employees.id, employeeId as string), eq(employees.employeeId, employeeId as string)));

      if (empMaster) {
        const targetEmpId = empMaster.id;
        const fromStr = dateFrom as string;
        const toStr = dateTo as string;
        const empJoinDateStr = empMaster.joiningDate ? String(empMaster.joiningDate).substring(0, 10) : null;
        const empExitDateStr = await resolveEmployeeLastWorkingDate(targetEmpId, empMaster.lastWorkingDate);

        // Fetch all active rosters covering this period
        const activeRosters = await db
          .select({
            id: shiftRosters.id,
            startDate: sql<string>`COALESCE(${shiftRosters.startDate}, ${shiftRosters.rosterDate})`,
            endDate: sql<string>`COALESCE(${shiftRosters.endDate}, ${shiftRosters.startDate}, ${shiftRosters.rosterDate})`,
            rosterDate: shiftRosters.rosterDate,
            shiftId: shiftRosters.shiftId,
            isWeeklyOff: shiftRosters.isWeeklyOff,
            weeklyOffDays: shiftRosters.weeklyOffDays,
            status: shiftRosters.status,
          })
          .from(shiftRosters)
          .where(
            and(
              eq(shiftRosters.employeeId, targetEmpId),
              ne(shiftRosters.status, 'CANCELLED'),
              or(
                and(
                  sql`${shiftRosters.startDate} <= ${toStr}`,
                  or(
                    sql`${shiftRosters.endDate} >= ${fromStr}`,
                    isNull(shiftRosters.endDate)
                  )
                ),
                and(
                  gte(shiftRosters.rosterDate, fromStr),
                  lte(shiftRosters.rosterDate, toStr)
                )
              )
            )
          )
          .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt));

        // Fetch all shifts for reference
        const allShiftsList = await db.select().from(shifts);
        const shiftMap = new Map<string, any>(allShiftsList.map((s) => [s.id, s]));
        const defaultShift = allShiftsList.find((s) => s.id === empMaster.shiftId) || allShiftsList[0];

        // Map existing records by YYYY-MM-DD
        const recordByDate = new Map<string, any>();
        for (const rec of result) {
          if (rec.attendanceDate) {
            const dKey = String(rec.attendanceDate).split('T')[0];
            recordByDate.set(dKey, rec);
          }
        }

        // Loop through all dates in range [fromStr, toStr]
        const [yFrom, mFrom, dFrom] = fromStr.split('-').map(Number);
        const [yTo, mTo, dTo] = toStr.split('-').map(Number);
        const startUtc = Date.UTC(yFrom, mFrom - 1, dFrom);
        const endUtc = Date.UTC(yTo, mTo - 1, dTo);

        let curUtc = startUtc;
        let dayCounter = 0;
        const resolvedList: any[] = [];

        while (curUtc <= endUtc && dayCounter < 366) {
          const curDateObj = new Date(curUtc);
          const curDateStr = curDateObj.toISOString().split('T')[0];

          // 1. Identify active roster for this date
          const activeRoster = activeRosters.find(
            (r) =>
              (r.startDate && r.startDate <= curDateStr && (!r.endDate || r.endDate >= curDateStr)) ||
              r.rosterDate === curDateStr
          );

          // Effective shift ID
          const effectiveShiftId = activeRoster?.shiftId || empMaster.shiftId || defaultShift?.id || null;
          const shiftObj = effectiveShiftId ? shiftMap.get(effectiveShiftId) : defaultShift;
          const effectiveShiftName = shiftObj?.shiftName || 'General Corporate Shift';
          const effectiveShiftCode = shiftObj?.shiftCode || 'SH-GEN';
          const effectiveWeeklyOffDays = shiftObj?.weeklyOffDays || '["Sunday"]';

          // 2. Resolve Weekly Off Status
          const weeklyOffRes = await resolveEmployeeWeeklyOff(
            targetEmpId,
            curDateStr,
            effectiveShiftId,
            empMaster.companyId
          );

          const existingRec = recordByDate.get(curDateStr);
          const isPriorToJoining = Boolean(empJoinDateStr && curDateStr < empJoinDateStr);
          const isAfterLastWorkingDay = Boolean(empExitDateStr && curDateStr > empExitDateStr);

          if (existingRec) {
            // Update existing record with the currently active shift from roster
            existingRec.shiftName = effectiveShiftName;
            existingRec.shiftCode = effectiveShiftCode;
            existingRec.weeklyOffDays = effectiveWeeklyOffDays;
            if (effectiveShiftId && (!existingRec.shiftId || existingRec.shiftId !== effectiveShiftId)) {
              existingRec.shiftId = effectiveShiftId;
            }

            const hasWorked =
              existingRec.actualIn !== null ||
              existingRec.firstPunchIn !== null ||
              Number(existingRec.workedHours || 0) > 0 ||
              Number(existingRec.actualWorkMinutes || 0) > 0;

            const isManualOverride = existingRec.attendanceSource === 'MANUAL';

            if ((isPriorToJoining || isAfterLastWorkingDay) && !hasWorked && !isManualOverride) {
              const notScheduledMsg = isPriorToJoining
                ? 'Prior to employee formal joining date'
                : `After employee last working day (${empExitDateStr})`;
              const needsDbSync = existingRec.attendanceStatus !== 'NOT_SCHEDULED';

              existingRec.isWeeklyOff = false;
              existingRec.weeklyOffSource = 'NONE';
              existingRec.attendanceStatus = 'NOT_SCHEDULED';
              existingRec.workedHours = '0.00';
              existingRec.absentHours = '0.00';
              existingRec.shortHours = '0.00';
              existingRec.remarks = notScheduledMsg;

              if (needsDbSync && existingRec.id && !String(existingRec.id).startsWith('synthetic')) {
                db.update(dailyAttendance)
                  .set({
                    attendanceStatus: 'NOT_SCHEDULED',
                    weeklyOffSource: 'NONE',
                    workedHours: '0.00',
                    absentHours: '0.00',
                    shortHours: '0.00',
                    remarks: notScheduledMsg,
                    updatedAt: new Date(),
                  })
                  .where(eq(dailyAttendance.id, existingRec.id))
                  .catch((e) => console.error('Error auto-syncing post-exit NOT_SCHEDULED in db:', e));
              }
            } else if (isManualOverride) {
              // Respect explicit manual HR status overrides (e.g. marking a holiday/Sunday ABSENT or NOT_SCHEDULED)
              existingRec.isWeeklyOff = existingRec.attendanceStatus === 'WEEKLY_OFF';
            } else if (weeklyOffRes.isWeeklyOff) {
              // If it's resolved as weekly off (only within active employment span)
              existingRec.isWeeklyOff = true;
              existingRec.weeklyOffSource = weeklyOffRes.weeklyOffSource;
              if (hasWorked) {
                existingRec.attendanceStatus = 'OFF_DAY_WORKED';
                existingRec.isOvertime = true;
              } else if (
                !existingRec.attendanceStatus ||
                existingRec.attendanceStatus === 'ABSENT' ||
                existingRec.attendanceStatus === 'NOT_SCHEDULED'
              ) {
                existingRec.attendanceStatus = 'WEEKLY_OFF';
                existingRec.workedHours = '0.00';
                existingRec.absentHours = '0.00';
                existingRec.remarks = weeklyOffRes.explanation || 'Scheduled Rest Day';

                // Persist corrected weekly off to database if it was previously marked ABSENT with no punch
                if (existingRec.id && !String(existingRec.id).startsWith('synthetic')) {
                  db.update(dailyAttendance)
                    .set({
                      attendanceStatus: 'WEEKLY_OFF',
                      weeklyOffSource: weeklyOffRes.weeklyOffSource,
                      workedHours: '0.00',
                      absentHours: '0.00',
                      remarks: weeklyOffRes.explanation || 'Scheduled Rest Day',
                      updatedAt: new Date(),
                    })
                    .where(eq(dailyAttendance.id, existingRec.id))
                    .catch((e) => console.error('Error auto-syncing weekly off in db:', e));
                }
              }
            } else {
              // Not a weekly off: Check if record was erroneously stamped WEEKLY_OFF previously
              if (!hasWorked && existingRec.attendanceStatus === 'WEEKLY_OFF' && existingRec.attendanceSource === 'AUTO') {
                const todayStr = new Date().toISOString().split('T')[0];
                const newStatus = curDateStr < todayStr ? 'ABSENT' : 'SCHEDULED';
                existingRec.isWeeklyOff = false;
                existingRec.attendanceStatus = newStatus;
                existingRec.absentHours = newStatus === 'ABSENT' ? String(((shiftObj?.workingMinutes || 480) / 60).toFixed(2)) : '0.00';

                if (existingRec.id && !String(existingRec.id).startsWith('synthetic')) {
                  db.update(dailyAttendance)
                    .set({
                      attendanceStatus: newStatus,
                      absentHours: existingRec.absentHours,
                      updatedAt: new Date(),
                    })
                    .where(eq(dailyAttendance.id, existingRec.id))
                    .catch((e) => console.error('Error auto-correcting non-weekly off in db:', e));
                }
              }
            }
            resolvedList.push(existingRec);
          } else {
            // No record in dailyAttendance yet: Generate resolved entry
            let status = 'SCHEDULED';
            let syntheticRemarks: string | null = null;
            if (isPriorToJoining) {
              status = 'NOT_SCHEDULED';
              syntheticRemarks = 'Prior to employee formal joining date';
            } else if (isAfterLastWorkingDay) {
              status = 'NOT_SCHEDULED';
              syntheticRemarks = `After employee last working day (${empExitDateStr})`;
            } else if (weeklyOffRes.isWeeklyOff) {
              status = 'WEEKLY_OFF';
              syntheticRemarks = weeklyOffRes.explanation || 'Scheduled Rest Day';
            } else {
              const todayStr = new Date().toISOString().split('T')[0];
              if (curDateStr < todayStr) {
                status = 'ABSENT';
              } else {
                status = 'SCHEDULED';
              }
            }

            const syntheticRecord = {
              id: `synthetic-${targetEmpId}-${curDateStr}`,
              employeeId: targetEmpId,
              attendanceDate: curDateStr,
              shiftId: effectiveShiftId,
              scheduledIn: shiftObj?.startTime || '09:00',
              scheduledOut: shiftObj?.endTime || '18:00',
              actualIn: null,
              actualOut: null,
              actualWorkMinutes: 0,
              breakMinutes: shiftObj?.breakMinutes || 60,
              lateMinutes: 0,
              earlyDepartureMinutes: 0,
              overtimeMinutes: 0,
              scheduledHours: String(((shiftObj?.workingMinutes || 480) / 60).toFixed(2)),
              workedHours: '0.00',
              normalHours: '0.00',
              overtimeHours: '0.00',
              shortHours: '0.00',
              absentHours: status === 'ABSENT' ? String(((shiftObj?.workingMinutes || 480) / 60).toFixed(2)) : '0.00',
              attendanceStatus: status,
              attendanceSource: 'AUTO',
              weeklyOffSource: status === 'NOT_SCHEDULED' ? 'NONE' : weeklyOffRes.weeklyOffSource,
              isLate: false,
              isHalfDay: false,
              isOvertime: false,
              isRegularized: false,
              regularizationStatus: 'NONE',
              regularizationReason: null,
              approvalStatus: 'APPROVED',
              remarks: syntheticRemarks,
              employeeName: empMaster.fullName,
              employeeCode: empMaster.employeeId,
              designationId: empMaster.designationId,
              departmentName: empMaster.departmentName,
              shiftName: effectiveShiftName,
              shiftCode: effectiveShiftCode,
              weeklyOffDays: weeklyOffRes.configuredDays?.length > 0 ? JSON.stringify(weeklyOffRes.configuredDays) : effectiveWeeklyOffDays,
            };

            resolvedList.push(syntheticRecord);
          }

          curUtc += 86400000;
          dayCounter++;
        }

        result = resolvedList;
      }
    } else {
      // Enrich any existing records with shift metadata and verify weekly off status
      const allShiftsList = await db.select().from(shifts);
      const shiftMap = new Map<string, any>(allShiftsList.map((s) => [s.id, s]));
      for (const rec of result) {
        const s = rec.shiftId ? shiftMap.get(rec.shiftId) : null;
        if (s) {
          if (!rec.shiftName) {
            rec.shiftName = s.shiftName;
            rec.shiftCode = s.shiftCode;
            rec.weeklyOffDays = s.weeklyOffDays;
          }

          // Check if auto record on a Saturday needs alternate Saturday adjustment (skip NOT_SCHEDULED)
          if (
            rec.attendanceDate &&
            rec.attendanceStatus !== 'NOT_SCHEDULED' &&
            rec.attendanceSource === 'AUTO' &&
            rec.actualIn === null &&
            Number(rec.workedHours || 0) === 0
          ) {
            const dateStr = String(rec.attendanceDate).split('T')[0];
            const dObj = new Date(dateStr + 'T00:00:00Z');
            if (dObj.getUTCDay() === 6) {
              const satPattern = extractSaturdayPattern(s);
              if (satPattern !== 'NONE') {
                const shiftEval = evaluateShiftWeeklyOff(s, dateStr, 'Saturday');
                if (shiftEval.isWeeklyOff && rec.attendanceStatus !== 'WEEKLY_OFF') {
                  rec.attendanceStatus = 'WEEKLY_OFF';
                  rec.isWeeklyOff = true;
                  rec.absentHours = '0.00';
                  rec.remarks = shiftEval.explanationReason;
                  if (rec.id && !String(rec.id).startsWith('synthetic')) {
                    db.update(dailyAttendance)
                      .set({ attendanceStatus: 'WEEKLY_OFF', absentHours: '0.00', remarks: shiftEval.explanationReason, updatedAt: new Date() })
                      .where(eq(dailyAttendance.id, rec.id))
                      .catch(() => {});
                  }
                } else if (!shiftEval.isWeeklyOff && rec.attendanceStatus === 'WEEKLY_OFF') {
                  rec.attendanceStatus = 'ABSENT';
                  rec.isWeeklyOff = false;
                  rec.absentHours = String(((s.workingMinutes || 480) / 60).toFixed(2));
                  if (rec.id && !String(rec.id).startsWith('synthetic')) {
                    db.update(dailyAttendance)
                      .set({ attendanceStatus: 'ABSENT', absentHours: rec.absentHours, updatedAt: new Date() })
                      .where(eq(dailyAttendance.id, rec.id))
                      .catch(() => {});
                  }
                }
              }
            }
          }
        }
      }
    }

    // Enrich ON_LEAVE / isLeave records with actual Leave Type Name (e.g., Sick Leave, Annual Leave, Casual Leave)
    const leaveRecords = result.filter(
      (r) => r.attendanceStatus === 'ON_LEAVE' || Boolean(r.isLeave)
    );
    if (leaveRecords.length > 0) {
      const leaveEmpIds = Array.from(new Set(leaveRecords.map((r) => r.employeeId).filter(Boolean)));
      const leaveDates = Array.from(
        new Set(leaveRecords.map((r) => String(r.attendanceDate).split('T')[0]).filter(Boolean))
      );

      const leaveMap = new Map<string, { leaveName: string; leaveCode: string }>();
      if (leaveEmpIds.length > 0 && leaveDates.length > 0) {
        const matchedLeaves = await db
          .select({
            employeeId: leaveApplications.employeeId,
            leaveDate: leaveApplicationDays.leaveDate,
            leaveName: leaveTypes.leaveName,
            leaveCode: leaveTypes.leaveCode,
          })
          .from(leaveApplicationDays)
          .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
          .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
          .where(
            and(
              inArray(leaveApplications.employeeId, leaveEmpIds),
              inArray(leaveApplicationDays.leaveDate, leaveDates),
              eq(leaveApplications.status, 'APPROVED')
            )
          );

        for (const row of matchedLeaves) {
          const dKey = String(row.leaveDate).split('T')[0];
          leaveMap.set(`${row.employeeId}_${dKey}`, {
            leaveName: row.leaveName,
            leaveCode: row.leaveCode,
          });
        }
      }

      // Fallback map by leaveCode -> leaveName in case leaveTypeCode is stored directly on daily_attendance
      const allLeaveTypes = await db.select().from(leaveTypes);
      const codeToNameMap = new Map<string, string>();
      for (const lt of allLeaveTypes) {
        if (lt.leaveCode && !codeToNameMap.has(lt.leaveCode.toUpperCase())) {
          codeToNameMap.set(lt.leaveCode.toUpperCase(), lt.leaveName);
        }
      }

      for (const rec of leaveRecords) {
        const dKey = String(rec.attendanceDate).split('T')[0];
        const matched = leaveMap.get(`${rec.employeeId}_${dKey}`);
        if (matched) {
          rec.leaveTypeName = matched.leaveName;
          rec.leaveTypeCode = matched.leaveCode;
        } else if (rec.leaveTypeCode && codeToNameMap.has(String(rec.leaveTypeCode).toUpperCase())) {
          rec.leaveTypeName = codeToNameMap.get(String(rec.leaveTypeCode).toUpperCase()) || null;
        }
      }
    }

    // Sort descending by attendanceDate, then employeeCode
    result.sort((a, b) => {
      const cmp = String(b.attendanceDate).localeCompare(String(a.attendanceDate));
      if (cmp !== 0) return cmp;
      return String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''));
    });

    // Filter by weekly off weekday name (e.g. Sunday, Tuesday, Friday, etc.)
    if (weeklyOffDay && weeklyOffDay !== 'ALL') {
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      result = result.filter((r) => {
        const dObj = new Date(r.attendanceDate + 'T00:00:00Z');
        const name = dayNames[dObj.getUTCDay()];
        return name.toLowerCase() === (weeklyOffDay as string).toLowerCase();
      });
    }

    // Filter by search if provided
    if (search) {
      const q = (search as string).toLowerCase();
      result = result.filter(
        (r) =>
          r.employeeName?.toLowerCase().includes(q) ||
          r.employeeCode?.toLowerCase().includes(q) ||
          r.departmentName?.toLowerCase().includes(q) ||
          r.shiftName?.toLowerCase().includes(q)
      );
    }

    res.json(result);
  } catch (error: any) {
    console.error('Error fetching daily attendance:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch attendance records' });
  }
});

// Process/Recalculate an Employee Date Attendance
attendanceRouter.post('/daily/process', async (req: AuthRequest, res) => {
  try {
    const { employeeId, attendanceDate } = req.body;
    if (!employeeId || !attendanceDate) {
      return res.status(400).json({ error: 'Missing employeeId or attendanceDate' });
    }

    const [emp] = await db
      .select({ companyId: employees.companyId })
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (emp) {
      const lockCheck = await isAttendanceDateLocked(emp.companyId, attendanceDate);
      if (lockCheck.isLocked) {
        return res.status(400).json({
          error: `Cannot process attendance: Attendance for ${attendanceDate} is locked because payroll month (${lockCheck.periodName || 'CLOSED'}) is CLOSED.`,
        });
      }
    }

    const result = await processEmployeeDailyAttendance(
      employeeId,
      attendanceDate,
      req.dbUser?.id
    );

    res.json(result);
  } catch (error: any) {
    console.error('Error calculating attendance:', error);
    res.status(500).json({ error: error.message || 'Failed to process attendance' });
  }
});

// Recalculate Attendance for Date Range (e.g. Entire Month)
attendanceRouter.post('/daily/recalculate-range', async (req: AuthRequest, res) => {
  try {
    const { employeeId, dateFrom, dateTo } = req.body;
    if (!employeeId || !dateFrom || !dateTo) {
      return res.status(400).json({ error: 'Missing employeeId, dateFrom, or dateTo' });
    }

    const [emp] = await db
      .select({ companyId: employees.companyId })
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const [yFrom, mFrom, dFrom] = dateFrom.split('-').map(Number);
    const [yTo, mTo, dTo] = dateTo.split('-').map(Number);
    const startUtc = Date.UTC(yFrom, mFrom - 1, dFrom);
    const endUtc = Date.UTC(yTo, mTo - 1, dTo);

    let curUtc = startUtc;
    let count = 0;
    while (curUtc <= endUtc && count < 366) {
      const curDateStr = new Date(curUtc).toISOString().split('T')[0];
      const lockCheck = await isAttendanceDateLocked(emp.companyId, curDateStr);
      if (!lockCheck.isLocked) {
        await processEmployeeDailyAttendance(employeeId, curDateStr, req.dbUser?.id);
      }
      curUtc += 86400000;
      count++;
    }

    res.json({ success: true, processedDays: count, message: `Successfully recalculated ${count} days of attendance.` });
  } catch (error: any) {
    console.error('Error recalculating attendance range:', error);
    res.status(500).json({ error: error.message || 'Failed to recalculate attendance' });
  }
});

// Manual HR Attendance Status Override (e.g., mark a Weekly Off / Holiday / Scheduled day as ABSENT or NOT_SCHEDULED)
const ALLOWED_MANUAL_STATUSES = ['ABSENT', 'NOT_SCHEDULED', 'PRESENT', 'HALF_DAY', 'WEEKLY_OFF', 'HOLIDAY'] as const;

attendanceRouter.patch(['/daily/manual-status', '/daily-attendance/manual-status'], async (req: AuthRequest, res) => {
  try {
    const { employeeId, attendanceDate, attendanceStatus, reason } = req.body || {};

    if (!employeeId || !attendanceDate || !attendanceStatus) {
      return res.status(400).json({ error: 'employeeId, attendanceDate, and attendanceStatus are required.' });
    }

    const normalizedDate = String(attendanceDate).substring(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
      return res.status(400).json({ error: 'attendanceDate must be in YYYY-MM-DD format.' });
    }

    const normalizedStatus = String(attendanceStatus).trim().toUpperCase();
    if (!ALLOWED_MANUAL_STATUSES.includes(normalizedStatus as any)) {
      return res.status(400).json({
        error: `Invalid attendanceStatus "${attendanceStatus}". Allowed values: ${ALLOWED_MANUAL_STATUSES.join(', ')}.`,
      });
    }

    const [emp] = await db
      .select({
        id: employees.id,
        companyId: employees.companyId,
        locationId: employees.locationId,
        departmentId: employees.departmentId,
        sectionId: employees.sectionId,
        shiftId: employees.shiftId,
        fullName: employees.fullName,
        employeeId: employees.employeeId,
      })
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const lockCheck = await isAttendanceDateLocked(emp.companyId, normalizedDate);
    if (lockCheck.isLocked) {
      return res.status(400).json({
        error: `Cannot update attendance: Attendance for ${normalizedDate} is locked because payroll month (${lockCheck.periodName || 'CLOSED'}) is CLOSED.`,
      });
    }

    if (normalizedStatus === 'PRESENT' || normalizedStatus === 'HALF_DAY') {
      const [existingApprovedLeave] = await db
        .select({ app: leaveApplications })
        .from(leaveApplicationDays)
        .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
        .where(
          and(
            eq(leaveApplications.employeeId, employeeId),
            eq(leaveApplicationDays.leaveDate, normalizedDate),
            eq(leaveApplications.status, 'APPROVED')
          )
        )
        .limit(1);

      if (existingApprovedLeave && !existingApprovedLeave.app.isHalfDay) {
        return res.status(400).json({
          error: `Cannot mark ${normalizedStatus}: Employee has an approved full-day leave on ${normalizedDate}. Cancel the leave first.`,
        });
      }
    }

    const [existing] = await db
      .select()
      .from(dailyAttendance)
      .where(
        and(
          eq(dailyAttendance.employeeId, employeeId),
          eq(dailyAttendance.attendanceDate, normalizedDate)
        )
      )
      .limit(1);

    // Resolve shift metadata for defaults when creating a fresh ledger row
    let effectiveShiftId = existing?.shiftId || emp.shiftId || null;
    if (!effectiveShiftId) {
      const [activeRoster] = await db
        .select({ shiftId: shiftRosters.shiftId })
        .from(shiftRosters)
        .where(
          and(
            eq(shiftRosters.employeeId, employeeId),
            ne(shiftRosters.status, 'CANCELLED'),
            or(
              and(
                sql`${shiftRosters.startDate} <= ${normalizedDate}`,
                or(sql`${shiftRosters.endDate} >= ${normalizedDate}`, isNull(shiftRosters.endDate))
              ),
              eq(shiftRosters.rosterDate, normalizedDate)
            )
          )
        )
        .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt))
        .limit(1);
      effectiveShiftId = activeRoster?.shiftId || null;
    }

    let shiftObj: any = null;
    if (effectiveShiftId) {
      const [s] = await db.select().from(shifts).where(eq(shifts.id, effectiveShiftId)).limit(1);
      shiftObj = s || null;
    }

    const scheduledIn = existing?.scheduledIn || shiftObj?.startTime || '09:00';
    const scheduledOut = existing?.scheduledOut || shiftObj?.endTime || '18:00';
    const workingMinutes = shiftObj?.workingMinutes ?? 480;
    const scheduledHours = existing?.scheduledHours || (workingMinutes / 60).toFixed(2);
    const scheduledNum = Number(scheduledHours) || 8;
    const manualRemark = String(reason || '').trim() || `Manual HR override to ${normalizedStatus}`;

    let actualIn: string | null = existing?.actualIn || null;
    let actualOut: string | null = existing?.actualOut || null;
    let actualWorkMinutes = existing?.actualWorkMinutes || 0;
    let workedHours = existing?.workedHours || '0.00';
    let normalHours = existing?.normalHours || '0.00';
    let overtimeHours = '0.00';
    let shortHours = '0.00';
    let absentHours = '0.00';
    let lateMinutes = 0;
    let earlyDepartureMinutes = 0;
    let overtimeMinutes = 0;
    let isLate = false;
    let isHalfDay = false;
    let isOvertime = false;
    let weeklyOffSource: string = 'NONE';

    if (normalizedStatus === 'ABSENT') {
      actualIn = null;
      actualOut = null;
      actualWorkMinutes = 0;
      workedHours = '0.00';
      normalHours = '0.00';
      absentHours = scheduledNum.toFixed(2);
    } else if (normalizedStatus === 'NOT_SCHEDULED' || normalizedStatus === 'HOLIDAY' || normalizedStatus === 'WEEKLY_OFF') {
      actualIn = null;
      actualOut = null;
      actualWorkMinutes = 0;
      workedHours = '0.00';
      normalHours = '0.00';
      absentHours = '0.00';
      weeklyOffSource = normalizedStatus === 'WEEKLY_OFF' ? 'MANUAL' : 'NONE';
    } else if (normalizedStatus === 'PRESENT') {
      actualIn = existing?.actualIn || scheduledIn;
      actualOut = existing?.actualOut || scheduledOut;
      const hasWorked = existing && Number(existing.workedHours || 0) > 0;
      workedHours = hasWorked ? existing.workedHours! : scheduledNum.toFixed(2);
      normalHours = workedHours;
      actualWorkMinutes = hasWorked ? (existing.actualWorkMinutes || Math.round(Number(workedHours) * 60)) : workingMinutes;
      absentHours = '0.00';
    } else if (normalizedStatus === 'HALF_DAY') {
      isHalfDay = true;
      actualIn = existing?.actualIn || scheduledIn;
      actualOut = existing?.actualOut || scheduledOut;
      const halfHours = (scheduledNum / 2).toFixed(2);
      const hasWorked = existing && Number(existing.workedHours || 0) > 0;
      workedHours = hasWorked ? existing.workedHours! : halfHours;
      normalHours = workedHours;
      actualWorkMinutes = hasWorked ? (existing.actualWorkMinutes || Math.round(Number(workedHours) * 60)) : Math.round(workingMinutes / 2);
      absentHours = halfHours;
    }

    let updatedRecord: any;
    const previousState = existing
      ? {
          attendanceStatus: existing.attendanceStatus,
          attendanceSource: existing.attendanceSource,
          workedHours: existing.workedHours,
          absentHours: existing.absentHours,
          remarks: existing.remarks,
        }
      : { attendanceStatus: 'SYNTHETIC_OR_NONE' };

    if (existing) {
      const [row] = await db
        .update(dailyAttendance)
        .set({
          shiftId: effectiveShiftId,
          scheduledIn,
          scheduledOut,
          actualIn,
          actualOut,
          actualWorkMinutes,
          lateMinutes,
          earlyDepartureMinutes,
          overtimeMinutes,
          scheduledHours: scheduledNum.toFixed(2),
          workedHours,
          normalHours,
          overtimeHours,
          shortHours,
          absentHours,
          attendanceStatus: normalizedStatus,
          attendanceSource: 'MANUAL',
          weeklyOffSource,
          isLeave: false,
          isLate,
          isHalfDay,
          isOvertime,
          remarks: manualRemark,
          processedBy: req.dbUser?.id || null,
          processedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(dailyAttendance.id, existing.id))
        .returning();
      updatedRecord = row;
    } else {
      const [row] = await db
        .insert(dailyAttendance)
        .values({
          employeeId: emp.id,
          companyId: emp.companyId,
          locationId: emp.locationId,
          departmentId: emp.departmentId,
          sectionId: emp.sectionId,
          shiftId: effectiveShiftId,
          attendanceDate: normalizedDate,
          scheduledIn,
          scheduledOut,
          actualIn,
          actualOut,
          actualWorkMinutes,
          breakMinutes: shiftObj?.breakMinutes ?? 60,
          lateMinutes,
          earlyDepartureMinutes,
          overtimeMinutes,
          scheduledHours: scheduledNum.toFixed(2),
          workedHours,
          normalHours,
          overtimeHours,
          shortHours,
          absentHours,
          attendanceStatus: normalizedStatus,
          attendanceSource: 'MANUAL',
          weeklyOffSource,
          isLeave: false,
          isLate,
          isHalfDay,
          isOvertime,
          isRegularized: false,
          regularizationStatus: 'NONE',
          approvalStatus: 'APPROVED',
          remarks: manualRemark,
          processedBy: req.dbUser?.id || null,
          processedAt: new Date(),
        })
        .returning();
      updatedRecord = row;
    }

    await db.insert(attendanceAdjustments).values({
      dailyAttendanceId: updatedRecord.id,
      originalIn: existing?.actualIn || null,
      originalOut: existing?.actualOut || null,
      originalStatus: existing?.attendanceStatus || null,
      adjustedIn: actualIn,
      adjustedOut: actualOut,
      adjustedStatus: normalizedStatus,
      adjustmentReason: manualRemark,
      adjustedBy: req.dbUser?.id || null,
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'ATTENDANCE',
      tableName: 'daily_attendance',
      recordId: updatedRecord.id,
      previousState,
      newState: {
        employeeId: emp.id,
        employeeCode: emp.employeeId,
        attendanceDate: normalizedDate,
        attendanceStatus: normalizedStatus,
        attendanceSource: 'MANUAL',
        remarks: manualRemark,
      },
    });

    res.json({
      success: true,
      record: updatedRecord,
      message: `Attendance for ${emp.fullName} on ${normalizedDate} marked as ${normalizedStatus}.`,
    });
  } catch (error: any) {
    console.error('Error applying manual attendance status override:', error);
    res.status(500).json({ error: error.message || 'Failed to update attendance status' });
  }
});

// ==========================================
// 2.1 MONTHLY ATTENDANCE MUSTER ROLL (FORM: HR-ATT-02)
// ==========================================
attendanceRouter.get('/monthly-muster', async (req: AuthRequest, res) => {
  try {
    const { month, companyId, departmentId, shiftId, search } = req.query;

    // 1. Determine year and month
    let targetYear: number;
    let targetMonth: number; // 1-12

    if (month && typeof month === 'string' && month.includes('-')) {
      const parts = month.split('-');
      targetYear = parseInt(parts[0], 10);
      targetMonth = parseInt(parts[1], 10);
    } else {
      const now = new Date();
      targetYear = now.getFullYear();
      targetMonth = now.getMonth() + 1;
    }

    if (isNaN(targetYear) || isNaN(targetMonth) || targetMonth < 1 || targetMonth > 12) {
      return res.status(400).json({ error: 'Invalid month parameter. Format must be YYYY-MM.' });
    }

    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    const startDateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
    const endDateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const monthName = monthNames[targetMonth - 1];

    const daysMetadata: { dayNumber: number; dateStr: string; dayOfWeek: string; isWeekend: boolean }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(targetYear, targetMonth - 1, d);
      const dayOfWeek = dayNames[dt.getDay()];
      const isWeekend = dt.getDay() === 0; // Sunday
      const dateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      daysMetadata.push({ dayNumber: d, dateStr, dayOfWeek, isWeekend });
    }

    // 2. Query Employees
    const empConditions: any[] = [ne(employees.employmentStatus, 'TERMINATED')];
    if (companyId) empConditions.push(eq(employees.companyId, companyId as string));
    if (departmentId) empConditions.push(eq(employees.departmentId, departmentId as string));
    if (shiftId) empConditions.push(eq(employees.shiftId, shiftId as string));
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      empConditions.push(
        or(
          ilike(employees.fullName, q),
          ilike(employees.employeeId, q)
        )
      );
    }

    const employeeRows = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        joiningDate: employees.joiningDate,
        lastWorkingDate: employees.lastWorkingDate,
        designationName: designations.designationName,
        departmentName: departments.departmentName,
        companyName: companies.companyName,
        companyCode: companies.companyCode,
        shiftName: shifts.shiftName,
        shiftCode: shifts.shiftCode,
        weeklyOffDays: shifts.weeklyOffDays,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .where(and(...empConditions))
      .orderBy(departments.departmentName, employees.employeeId)
      .limit(600);

    const empIdList = employeeRows.map((e) => e.id);

    // Load active/approved separation LWD fallbacks for employees missing employees.lastWorkingDate
    const sepLwdMap = new Map<string, string>();
    if (empIdList.length > 0) {
      const sepRows = await db
        .select({
          employeeId: separationCases.employeeId,
          actualLastWorkingDate: separationCases.actualLastWorkingDate,
          approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
          proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
        })
        .from(separationCases)
        .where(
          and(
            inArray(separationCases.employeeId, empIdList),
            inArray(separationCases.status, [
              'APPROVED',
              'NOTICE_PERIOD',
              'CLEARANCE_PENDING',
              'SETTLEMENT_PENDING',
              'COMPLETED',
            ])
          )
        )
        .orderBy(desc(separationCases.createdAt), desc(separationCases.caseNumber));

      for (const s of sepRows) {
        if (!sepLwdMap.has(s.employeeId)) {
          const lwd = s.actualLastWorkingDate || s.approvedLastWorkingDate || s.proposedLastWorkingDate;
          if (lwd) sepLwdMap.set(s.employeeId, String(lwd).substring(0, 10));
        }
      }
    }

    // 3. Query Daily Attendance records for this month
    const attRecords = empIdList.length > 0
      ? await db
          .select({
            id: dailyAttendance.id,
            employeeId: dailyAttendance.employeeId,
            attendanceDate: dailyAttendance.attendanceDate,
            attendanceStatus: dailyAttendance.attendanceStatus,
            firstPunchIn: dailyAttendance.firstPunchIn,
            lastPunchOut: dailyAttendance.lastPunchOut,
            scheduledIn: dailyAttendance.scheduledIn,
            scheduledOut: dailyAttendance.scheduledOut,
            actualIn: dailyAttendance.actualIn,
            actualOut: dailyAttendance.actualOut,
            actualWorkMinutes: dailyAttendance.actualWorkMinutes,
            workedHours: dailyAttendance.workedHours,
            lateMinutes: dailyAttendance.lateMinutes,
            earlyDepartureMinutes: dailyAttendance.earlyDepartureMinutes,
            overtimeMinutes: dailyAttendance.overtimeMinutes,
            overtimeHours: dailyAttendance.overtimeHours,
            isLate: dailyAttendance.isLate,
            isHalfDay: dailyAttendance.isHalfDay,
            isLeave: dailyAttendance.isLeave,
            leaveTypeCode: dailyAttendance.leaveTypeCode,
            isOvertime: dailyAttendance.isOvertime,
            attendanceSource: dailyAttendance.attendanceSource,
            weeklyOffSource: dailyAttendance.weeklyOffSource,
          })
          .from(dailyAttendance)
          .where(
            and(
              gte(dailyAttendance.attendanceDate, startDateStr),
              lte(dailyAttendance.attendanceDate, endDateStr)
            )
          )
      : [];

    // 4. Group attendance by employeeId -> dayNumber
    const attMap = new Map<string, Map<number, any>>();
    for (const rec of attRecords) {
      if (!attMap.has(rec.employeeId)) {
        attMap.set(rec.employeeId, new Map<number, any>());
      }
      const dNum = parseInt(String(rec.attendanceDate).split('-')[2], 10);
      if (!isNaN(dNum)) {
        attMap.get(rec.employeeId)!.set(dNum, rec);
      }
    }

    // Helper to determine status short code
    const getStatusCode = (status: string, isLate?: boolean, rec?: any): string => {
      const st = (status || '').toUpperCase();
      if (st === 'NOT_SCHEDULED') return 'NS';
      if (st === 'PRESENT') return isLate ? 'L' : 'P';
      if (st === 'LATE') return 'L';
      if (st === 'ABSENT') return 'A';
      if (st === 'HALF_DAY') return rec?.isLeave ? 'HD-L' : 'HD';
      if (st.includes('LEAVE')) return 'LV';
      if (st === 'WEEKLY_OFF' || st === 'REST_DAY') return 'WO';
      if (st === 'HOLIDAY') return 'H';
      if (st === 'OFF_DAY_WORKED' || st === 'HOLIDAY_WORKED') return 'WOP';
      if (st === 'MISSING_PUNCH' || st === 'INCOMPLETE') return 'M';
      return 'P';
    };

    // 5. Build Muster Roll rows
    const musterRollRows = employeeRows.map((emp) => {
      const empAttMap = attMap.get(emp.id) || new Map<number, any>();
      const days: Record<number, any> = {};
      const joinDateStr = emp.joiningDate ? String(emp.joiningDate).substring(0, 10) : null;
      const exitDateStr = emp.lastWorkingDate
        ? String(emp.lastWorkingDate).substring(0, 10)
        : sepLwdMap.get(emp.id) || null;

      let presentDays = 0;
      let lateDays = 0;
      let absentDays = 0;
      let leaveDays = 0;
      let halfDays = 0;
      let unpaidHalfDays = 0;
      let weeklyOffDays = 0;
      let holidayDays = 0;
      let notScheduledDays = 0;
      let totalWorkMins = 0;
      let totalOtMins = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const meta = daysMetadata[d - 1];
        const curDateStr = meta?.dateStr || '';
        const rec = empAttMap.get(d);
        const isBeforeJoin = Boolean(joinDateStr && curDateStr && curDateStr < joinDateStr);
        const isAfterExit = Boolean(exitDateStr && curDateStr && curDateStr > exitDateStr);
        const hasWorked = Boolean(
          rec &&
            (rec.actualIn !== null ||
              rec.firstPunchIn !== null ||
              Number(rec.workedHours || 0) > 0 ||
              Number(rec.actualWorkMinutes || 0) > 0)
        );

        if ((isBeforeJoin || isAfterExit) && !hasWorked && rec?.attendanceSource !== 'MANUAL') {
          notScheduledDays++;
          days[d] = {
            status: 'NOT_SCHEDULED',
            code: 'NS',
            inTime: null,
            outTime: null,
            workedHours: 0,
            lateMinutes: 0,
            otHours: 0,
          };
          continue;
        }

        if (rec) {
          const st = (rec.attendanceStatus || 'PRESENT').toUpperCase();
          const code = getStatusCode(st, rec.isLate || (rec.lateMinutes && rec.lateMinutes > 0), rec);

          if (code === 'NS') notScheduledDays++;
          if (code === 'P' || code === 'L' || code === 'WOP') presentDays++;
          if (code === 'L' || rec.isLate) lateDays++;
          if (code === 'A') absentDays++;
          if (code === 'LV') leaveDays++;
          if (code === 'HD' || code === 'HD-L') {
            halfDays++;
            presentDays += 0.5;
            if (rec.isLeave) {
              leaveDays += 0.5;
            } else {
              unpaidHalfDays++;
            }
          }
          if (code === 'WO') weeklyOffDays++;
          if (code === 'H') holidayDays++;

          totalWorkMins += (rec.actualWorkMinutes || (Number(rec.workedHours || 0) * 60));
          totalOtMins += (rec.overtimeMinutes || (Number(rec.overtimeHours || 0) * 60));

          days[d] = {
            status: st,
            code,
            isLeave: Boolean(rec.isLeave),
            leaveTypeCode: rec.leaveTypeCode || null,
            inTime: rec.firstPunchIn || rec.actualIn || rec.scheduledIn || null,
            outTime: rec.lastPunchOut || rec.actualOut || rec.scheduledOut || null,
            workedHours: rec.workedHours || ((rec.actualWorkMinutes || 0) / 60).toFixed(1),
            lateMinutes: rec.lateMinutes || 0,
            otHours: rec.overtimeHours || ((rec.overtimeMinutes || 0) / 60).toFixed(1),
          };
        } else {
          // Default unrecorded days within active employment span (Sundays = WO, weekdays = A)
          const isSun = meta?.isWeekend;
          const code = isSun ? 'WO' : 'A';
          if (isSun) weeklyOffDays++;
          else absentDays++;

          days[d] = {
            status: isSun ? 'WEEKLY_OFF' : 'ABSENT',
            code,
            inTime: null,
            outTime: null,
            workedHours: 0,
            lateMinutes: 0,
            otHours: 0,
          };
        }
      }

      const effectiveAbsentDays = Number((absentDays + unpaidHalfDays * 0.5).toFixed(1));
      // Net Payable Days = (Days in Month) - (Not Scheduled Pre/Post-LWD) - (Absents) - (Uncovered HalfDay * 0.5)
      const payableDays = Math.max(0, Number((daysInMonth - notScheduledDays - effectiveAbsentDays).toFixed(1)));
      const scheduledWorkingDays = Math.max(0, daysInMonth - notScheduledDays - weeklyOffDays - holidayDays);
      const totalWorkedHours = Number((totalWorkMins / 60).toFixed(1));
      const totalOvertimeHours = Number((totalOtMins / 60).toFixed(1));

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.employeeName,
        designationName: emp.designationName || 'Staff Member',
        departmentName: emp.departmentName || 'General',
        companyName: emp.companyName || emp.companyCode || 'CPI',
        shiftName: emp.shiftName || 'General Shift',
        days,
        summary: {
          totalDays: daysInMonth,
          scheduledWorkingDays,
          presentDays: Number(presentDays.toFixed(1)),
          lateDays,
          absentDays: effectiveAbsentDays,
          leaveDays: Number(leaveDays.toFixed(1)),
          halfDays,
          weeklyOffDays,
          holidayDays,
          totalWorkedHours,
          totalOvertimeHours,
          payableDays,
        },
      };
    });

    // 6. Aggregate Monthly Statistics
    const totalHeadcount = musterRollRows.length;
    const totalPresentManDays = musterRollRows.reduce((acc, r) => acc + r.summary.presentDays, 0);
    const totalAbsentManDays = musterRollRows.reduce((acc, r) => acc + r.summary.absentDays, 0);
    const totalLeaveManDays = musterRollRows.reduce((acc, r) => acc + r.summary.leaveDays, 0);
    const totalLateOccurrences = musterRollRows.reduce((acc, r) => acc + r.summary.lateDays, 0);
    const totalOvertimeHours = Number(musterRollRows.reduce((acc, r) => acc + r.summary.totalOvertimeHours, 0).toFixed(1));
    const totalScheduledManDays = musterRollRows.reduce((acc, r) => acc + r.summary.scheduledWorkingDays, 0);

    const averageAttendanceRate = totalScheduledManDays > 0
      ? Number(((totalPresentManDays / totalScheduledManDays) * 100).toFixed(1))
      : 0;

    res.json({
      year: targetYear,
      month: targetMonth,
      monthName,
      monthString: `${targetYear}-${String(targetMonth).padStart(2, '0')}`,
      totalDays: daysInMonth,
      daysMetadata,
      employees: musterRollRows,
      stats: {
        totalHeadcount,
        totalScheduledManDays,
        totalPresentManDays,
        totalAbsentManDays,
        totalLeaveManDays,
        totalLateOccurrences,
        totalOvertimeHours,
        averageAttendanceRate,
      },
    });
  } catch (error: any) {
    console.error('Error generating monthly muster roll:', error);
    res.status(500).json({ error: error.message || 'Failed to generate monthly muster roll' });
  }
});

// ==========================================
// 3. RAW ATTENDANCE PUNCHES (Layer 1)
// ==========================================
attendanceRouter.get('/punches', async (req: AuthRequest, res) => {
  try {
    const { employeeId, date, dateFrom, dateTo, source, punchType } = req.query;

    const conditions: any[] = [];
    if (employeeId) conditions.push(eq(attendancePunches.employeeId, employeeId as string));
    if (source && source !== 'ALL') {
      conditions.push(eq(attendancePunches.punchSource, source as string));
    }
    if (punchType && punchType !== 'ALL') {
      conditions.push(eq(attendancePunches.punchType, punchType as string));
    }

    if (date) {
      conditions.push(eq(attendancePunches.punchDate, date as string));
    } else if (dateFrom && dateTo) {
      conditions.push(gte(attendancePunches.punchDate, dateFrom as string));
      conditions.push(lte(attendancePunches.punchDate, dateTo as string));
    }

    const punches = await db
      .select({
        id: attendancePunches.id,
        employeeId: attendancePunches.employeeId,
        punchTime: attendancePunches.punchTime,
        punchDate: attendancePunches.punchDate,
        punchType: attendancePunches.punchType,
        punchSource: attendancePunches.punchSource,
        latitude: attendancePunches.latitude,
        longitude: attendancePunches.longitude,
        locationAccuracy: attendancePunches.locationAccuracy,
        isManual: attendancePunches.isManual,
        manualEntryReason: attendancePunches.manualEntryReason,
        deviceCode: attendanceDevices.deviceCode,
        deviceName: attendanceDevices.deviceName,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
      })
      .from(attendancePunches)
      .innerJoin(employees, eq(attendancePunches.employeeId, employees.id))
      .leftJoin(attendanceDevices, eq(attendancePunches.deviceId, attendanceDevices.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(attendancePunches.punchTime))
      .limit(200);

    res.json(punches);
  } catch (error: any) {
    console.error('Error fetching punches:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch punches' });
  }
});

// Record a Raw Punch (Manual, Biometric Sync, or Web)
attendanceRouter.post('/punches', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      punchTime,
      punchType = 'CHECK_IN',
      punchSource = 'MANUAL',
      deviceId,
      latitude,
      longitude,
      manualEntryReason,
    } = req.body;

    if (!employeeId) {
      return res.status(400).json({ error: 'Missing employeeId' });
    }

    if (punchSource === 'WEB') {
      const [attSettings] = await db
        .select()
        .from(employeeAttendanceSettings)
        .where(eq(employeeAttendanceSettings.employeeId, employeeId));

      if (attSettings) {
        if ((punchType === 'CHECK_IN' || punchType === 'IN') && attSettings.webInAllowed === false) {
          return res.status(403).json({
            error: 'Web CHECK-IN attendance is not permitted for your profile. Please contact HR.',
          });
        }
        if ((punchType === 'CHECK_OUT' || punchType === 'OUT') && attSettings.webOutAllowed === false) {
          return res.status(403).json({
            error: 'Web CHECK-OUT attendance is not permitted for your profile. Please contact HR.',
          });
        }
      }
    }

    const pTime = punchTime ? new Date(punchTime) : new Date();
    const pDate = pTime.toISOString().split('T')[0];

    const [emp] = await db
      .select({ companyId: employees.companyId })
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (emp) {
      const lockCheck = await isAttendanceDateLocked(emp.companyId, pDate);
      if (lockCheck.isLocked) {
        return res.status(400).json({
          error: `Attendance for date ${pDate} is locked because the payroll month (${lockCheck.periodName || 'CLOSED'}) is CLOSED.`,
        });
      }
    }

    // Mutual Exclusion: If employee is on approved full-day leave, attendance punch cannot be recorded
    const [existingApprovedLeave] = await db
      .select({ app: leaveApplications })
      .from(leaveApplicationDays)
      .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
      .where(
        and(
          eq(leaveApplications.employeeId, employeeId),
          eq(leaveApplicationDays.leaveDate, pDate),
          eq(leaveApplications.status, 'APPROVED')
        )
      )
      .limit(1);

    if (existingApprovedLeave && !existingApprovedLeave.app.isHalfDay) {
      return res.status(400).json({
        error: `Cannot mark attendance: Employee is on approved leave on ${pDate}. As per standard HR rules, leave and attendance are mutually exclusive.`,
      });
    }

    const [punch] = await db
      .insert(attendancePunches)
      .values({
        companyId: emp?.companyId || null,
        employeeId,
        deviceId: deviceId || null,
        punchTime: pTime,
        punchDate: pDate,
        punchType,
        punchSource,
        latitude: latitude ? String(latitude) : null,
        longitude: longitude ? String(longitude) : null,
        isManual: punchSource === 'MANUAL',
        manualEntryReason: manualEntryReason || null,
        verifiedBy: req.dbUser?.id || null,
      })
      .returning();

    // Trigger instant daily recalculation for this employee and date
    await processEmployeeDailyAttendance(employeeId, pDate, req.dbUser?.id);

    res.status(201).json(punch);
  } catch (error: any) {
    console.error('Error recording raw punch:', error);
    res.status(500).json({ error: error.message || 'Failed to record punch' });
  }
});

// ==========================================
// 4. MOBILE / GPS ATTENDANCE API
// ==========================================
attendanceRouter.post('/mobile/punch', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      latitude,
      longitude,
      accuracy,
      punchType = 'CHECK_IN',
      deviceInfo,
    } = req.body;

    if (!employeeId) {
      return res.status(400).json({ error: 'Missing employeeId' });
    }

    // Verify employee attendance permissions
    const [attSettings] = await db
      .select()
      .from(employeeAttendanceSettings)
      .where(eq(employeeAttendanceSettings.employeeId, employeeId));

    if (attSettings) {
      if ((punchType === 'CHECK_IN' || punchType === 'IN') && attSettings.mobileInAllowed === false) {
        return res.status(403).json({
          error: 'Mobile CHECK-IN attendance is not allowed for your profile. Please contact HR or use an authorized terminal.',
        });
      }
      if ((punchType === 'CHECK_OUT' || punchType === 'OUT') && attSettings.mobileOutAllowed === false) {
        return res.status(403).json({
          error: 'Mobile CHECK-OUT attendance is not allowed for your profile. Please contact HR or use an authorized terminal.',
        });
      }
    }

    // Always use authoritative server time
    const serverTimestamp = new Date();
    const punchDate = serverTimestamp.toISOString().split('T')[0];

    const [empForMobile] = await db
      .select({ companyId: employees.companyId })
      .from(employees)
      .where(eq(employees.id, employeeId));

    if (empForMobile) {
      const lockCheck = await isAttendanceDateLocked(empForMobile.companyId, punchDate);
      if (lockCheck.isLocked) {
        return res.status(400).json({
          error: `Mobile attendance for date ${punchDate} is locked because the payroll month (${lockCheck.periodName || 'CLOSED'}) is CLOSED.`,
        });
      }
    }

    // Mutual Exclusion: If employee is on approved full-day leave, mobile punch cannot be recorded
    const [existingApprovedMobileLeave] = await db
      .select({ app: leaveApplications })
      .from(leaveApplicationDays)
      .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
      .where(
        and(
          eq(leaveApplications.employeeId, employeeId),
          eq(leaveApplicationDays.leaveDate, punchDate),
          eq(leaveApplications.status, 'APPROVED')
        )
      )
      .limit(1);

    if (existingApprovedMobileLeave && !existingApprovedMobileLeave.app.isHalfDay) {
      return res.status(400).json({
        error: `Cannot mark attendance: Employee is on approved leave on ${punchDate}. As per standard HR rules, leave and attendance are mutually exclusive.`,
      });
    }

    // Check geofence if coordinates are provided
    let isWithinGeofence = true;
    let locationMatchName = 'Mobile GPS';

    if (latitude && longitude) {
      const locationsList = await db.select().from(attendanceLocations).where(eq(attendanceLocations.isActive, true));
      if (locationsList.length > 0) {
        // Simple Euclidean / Haversine distance check
        let nearestDist = Infinity;
        for (const loc of locationsList) {
          const dLat = (Number(loc.latitude) - Number(latitude)) * 111000;
          const dLon = (Number(loc.longitude) - Number(longitude)) * 111000 * Math.cos((Number(latitude) * Math.PI) / 180);
          const dist = Math.sqrt(dLat * dLat + dLon * dLon);
          if (dist <= loc.radiusMeters) {
            isWithinGeofence = true;
            locationMatchName = loc.locationName;
            break;
          }
          if (dist < nearestDist) nearestDist = dist;
        }
      }
    }

    const [punch] = await db
      .insert(attendancePunches)
      .values({
        companyId: empForMobile?.companyId || null,
        employeeId,
        punchTime: serverTimestamp,
        punchDate,
        punchType,
        punchSource: 'MOBILE',
        latitude: latitude ? String(latitude) : null,
        longitude: longitude ? String(longitude) : null,
        locationAccuracy: accuracy ? String(accuracy) : null,
        rawReference: JSON.stringify({
          deviceInfo,
          geofenceVerified: isWithinGeofence,
          locationMatch: locationMatchName,
        }),
      })
      .returning();

    // Trigger instant calculation
    const calcResult = await processEmployeeDailyAttendance(employeeId, punchDate, req.dbUser?.id);

    res.status(201).json({
      message: 'Mobile punch recorded successfully',
      punch,
      calculation: calcResult,
      serverTime: serverTimestamp.toISOString(),
      location: locationMatchName,
    });
  } catch (error: any) {
    console.error('Error recording mobile punch:', error);
    res.status(500).json({ error: error.message || 'Failed to record mobile punch' });
  }
});

// Geofenced Locations CRUD
attendanceRouter.get('/locations', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const list = await db
      .select()
      .from(attendanceLocations)
      .where(companyId ? eq(attendanceLocations.companyId, companyId) : undefined);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.post('/locations', async (req: AuthRequest, res) => {
  try {
    const { companyId, locationName, latitude, longitude, radiusMeters = 200 } = req.body;
    if (!companyId || !locationName || !latitude || !longitude) {
      return res.status(400).json({ error: 'Missing required location parameters' });
    }

    const [loc] = await db
      .insert(attendanceLocations)
      .values({
        companyId,
        locationName,
        latitude: String(latitude),
        longitude: String(longitude),
        radiusMeters: Number(radiusMeters) || 200,
        isActive: true,
      })
      .returning();

    res.status(201).json(loc);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 5. BIOMETRIC DEVICES
// ==========================================
attendanceRouter.get('/devices', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const devicesList = await db
      .select()
      .from(attendanceDevices)
      .where(companyId ? eq(attendanceDevices.companyId, companyId) : undefined);
    res.json(devicesList);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.post('/devices', async (req: AuthRequest, res) => {
  try {
    const { companyId, locationId, deviceCode, deviceName, deviceIp, port, deviceType } = req.body;
    if (!companyId || !locationId || !deviceCode || !deviceName) {
      return res.status(400).json({ error: 'Missing device parameters' });
    }

    const [device] = await db
      .insert(attendanceDevices)
      .values({
        companyId,
        locationId,
        deviceCode,
        deviceName,
        deviceIp,
        port: port ? Number(port) : 4370,
        deviceType: deviceType || 'Biometric/Fingerprint',
        status: 'ACTIVE',
        lastSyncAt: new Date(),
      })
      .returning();

    res.status(201).json(device);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Device Sync / Polling Simulation
attendanceRouter.post('/devices/:id/sync', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [device] = await db.select().from(attendanceDevices).where(eq(attendanceDevices.id, id));
    if (!device) {
      return res.status(404).json({ error: 'Device not found' });
    }

    // Update last sync time
    await db
      .update(attendanceDevices)
      .set({ lastSyncAt: sql`NOW()`, status: 'ACTIVE' })
      .where(eq(attendanceDevices.id, id));

    res.json({
      message: `Biometric device ${device.deviceCode} (${device.deviceName}) synchronized successfully.`,
      syncedPunchesCount: 0,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. SHIFT ROSTERS
// ==========================================
// Helper function to detect overlapping shift assignments for an employee
async function checkEmployeeRosterOverlap(
  employeeId: string,
  startDate: string,
  endDate: string,
  excludeRosterId?: string
) {
  const existingRosters = await db
    .select({
      id: shiftRosters.id,
      startDate: shiftRosters.startDate,
      endDate: shiftRosters.endDate,
      rosterDate: shiftRosters.rosterDate,
      shiftId: shiftRosters.shiftId,
      status: shiftRosters.status,
      shiftName: shifts.shiftName,
      shiftCode: shifts.shiftCode,
    })
    .from(shiftRosters)
    .leftJoin(shifts, eq(shiftRosters.shiftId, shifts.id))
    .where(
      and(
        eq(shiftRosters.employeeId, employeeId),
        ne(shiftRosters.status, 'CANCELLED'),
        excludeRosterId ? ne(shiftRosters.id, excludeRosterId) : sql`TRUE`
      )
    );

  for (const ex of existingRosters) {
    const exStart = ex.startDate || ex.rosterDate;
    const exEnd = ex.endDate || ex.rosterDate;
    if (exStart) {
      const isOverlapping = exEnd
        ? exStart <= endDate && exEnd >= startDate
        : exStart <= endDate;

      if (isOverlapping) {
        const conflictStart = startDate > exStart ? startDate : exStart;
        const conflictEnd = exEnd && endDate < exEnd ? endDate : exEnd || endDate;
        return {
          hasOverlap: true,
          conflictingRoster: ex,
          conflictStart,
          conflictEnd,
          message: `Already assigned to "${ex.shiftName || ex.shiftCode || 'Shift'}" from ${exStart} through ${exEnd}. Conflicting dates: ${conflictStart} to ${conflictEnd}.`,
        };
      }
    }
  }

  return { hasOverlap: false };
}

// 6. SHIFT ROSTERS & SCHEDULES (Date Range Effective-Dated)
attendanceRouter.get('/rosters', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, shiftId, departmentId, locationId, dateFrom, dateTo, status } = req.query;
    const conditions: any[] = [];

    if (companyId) conditions.push(eq(shiftRosters.companyId, companyId as string));
    if (employeeId) conditions.push(eq(shiftRosters.employeeId, employeeId as string));
    if (shiftId) conditions.push(eq(shiftRosters.shiftId, shiftId as string));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId as string));
    if (locationId) conditions.push(eq(employees.locationId, locationId as string));
    if (status && status !== 'ALL') {
      conditions.push(eq(shiftRosters.status, status as string));
    } else {
      conditions.push(ne(shiftRosters.status, 'CANCELLED'));
    }

    if (dateFrom && dateTo) {
      // Overlaps with [dateFrom, dateTo]
      conditions.push(
        or(
          and(
            sql`COALESCE(${shiftRosters.startDate}, ${shiftRosters.rosterDate}) <= ${dateTo as string}`,
            sql`COALESCE(${shiftRosters.endDate}, ${shiftRosters.startDate}, ${shiftRosters.rosterDate}) >= ${dateFrom as string}`
          ),
          and(
            gte(shiftRosters.rosterDate, dateFrom as string),
            lte(shiftRosters.rosterDate, dateTo as string)
          )
        )
      );
    }

    const rosters = await db
      .select({
        id: shiftRosters.id,
        companyId: shiftRosters.companyId,
        employeeId: shiftRosters.employeeId,
        startDate: sql<string>`COALESCE(${shiftRosters.startDate}, ${shiftRosters.rosterDate})`,
        endDate: sql<string>`COALESCE(${shiftRosters.endDate}, ${shiftRosters.startDate}, ${shiftRosters.rosterDate})`,
        rosterDate: shiftRosters.rosterDate,
        shiftId: shiftRosters.shiftId,
        isWeeklyOff: shiftRosters.isWeeklyOff,
        isHoliday: shiftRosters.isHoliday,
        weeklyOffDays: shiftRosters.weeklyOffDays,
        status: shiftRosters.status,
        remarks: shiftRosters.remarks,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        locationName: locations.locationName,
        shiftName: shifts.shiftName,
        shiftCode: shifts.shiftCode,
        startTime: shifts.startTime,
        endTime: shifts.endTime,
        isOvernight: shifts.isOvernight,
        shiftWeeklyOffDays: shifts.weeklyOffDays,
        createdAt: shiftRosters.createdAt,
        updatedAt: shiftRosters.updatedAt,
      })
      .from(shiftRosters)
      .innerJoin(employees, eq(shiftRosters.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(shifts, eq(shiftRosters.shiftId, shifts.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(
        desc(sql`COALESCE(${shiftRosters.startDate}, ${shiftRosters.rosterDate})`),
        employees.employeeId
      );

    const enrichedRosters = rosters.map((r) => {
      let effectiveOffDays: string[] = [];
      let offSource: 'CUSTOM' | 'SHIFT_DEFAULT' | 'ALL_OFF' | 'NONE' = 'NONE';

      if (r.isWeeklyOff) {
        offSource = 'ALL_OFF';
      } else if (r.weeklyOffDays) {
        effectiveOffDays = parseWeeklyOffDays(r.weeklyOffDays);
        offSource = 'CUSTOM';
      } else if (r.shiftWeeklyOffDays) {
        effectiveOffDays = parseWeeklyOffDays(r.shiftWeeklyOffDays);
        offSource = 'SHIFT_DEFAULT';
      }

      return {
        ...r,
        effectiveWeeklyOffDays: effectiveOffDays,
        weeklyOffSource: offSource,
        weeklyOffDaysDisplay: r.isWeeklyOff
          ? 'Continuous Rest / Off'
          : effectiveOffDays.length > 0
          ? effectiveOffDays.join(', ')
          : 'None',
      };
    });

    res.json(enrichedRosters);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get currently applicable shift for a selected employee on a specific date
attendanceRouter.get('/rosters/current', async (req: AuthRequest, res) => {
  try {
    const employeeId = req.query.employeeId as string;
    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];

    if (!employeeId) {
      return res.status(400).json({ error: 'employeeId is required' });
    }

    const [emp] = await db
      .select({
        id: employees.id,
        fullName: employees.fullName,
        employeeCode: employees.employeeId,
        companyId: employees.companyId,
        shiftId: employees.shiftId,
        departmentName: departments.departmentName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(employees.id, employeeId));

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // 1. Check if effective shift roster applies on this date
    const [roster] = await db
      .select({
        id: shiftRosters.id,
        startDate: sql<string>`COALESCE(${shiftRosters.startDate}, ${shiftRosters.rosterDate})`,
        endDate: sql<string>`COALESCE(${shiftRosters.endDate}, ${shiftRosters.startDate}, ${shiftRosters.rosterDate})`,
        shiftId: shiftRosters.shiftId,
        isWeeklyOff: shiftRosters.isWeeklyOff,
        isHoliday: shiftRosters.isHoliday,
        weeklyOffDays: shiftRosters.weeklyOffDays,
        status: shiftRosters.status,
        remarks: shiftRosters.remarks,
        shiftName: shifts.shiftName,
        shiftCode: shifts.shiftCode,
        startTime: shifts.startTime,
        endTime: shifts.endTime,
        isOvernight: shifts.isOvernight,
      })
      .from(shiftRosters)
      .leftJoin(shifts, eq(shiftRosters.shiftId, shifts.id))
      .where(
        and(
          eq(shiftRosters.employeeId, employeeId),
          ne(shiftRosters.status, 'CANCELLED'),
          or(
            and(
              sql`${shiftRosters.startDate} <= ${dateStr}`,
              or(
                sql`${shiftRosters.endDate} >= ${dateStr}`,
                isNull(shiftRosters.endDate)
              )
            ),
            eq(shiftRosters.rosterDate, dateStr)
          )
        )
      )
      .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt));

    const weeklyOffResolution = await resolveEmployeeWeeklyOff(
      employeeId,
      dateStr,
      roster?.shiftId || emp.shiftId,
      emp.companyId
    );

    if (roster) {
      return res.json({
        employeeId,
        employeeName: emp.fullName,
        employeeCode: emp.employeeCode,
        date: dateStr,
        source: 'ROSTER',
        sourceDescription: `Effective-dated Shift Roster (${roster.startDate} → ${roster.endDate})`,
        rosterId: roster.id,
        startDate: roster.startDate,
        endDate: roster.endDate,
        shiftId: roster.shiftId,
        shiftName: roster.shiftName || 'Weekly Off / Rest',
        shiftCode: roster.shiftCode || 'REST',
        startTime: roster.startTime || '—',
        endTime: roster.endTime || '—',
        isOvernight: Boolean(roster.isOvernight),
        isWeeklyOff: weeklyOffResolution.isWeeklyOff,
        weeklyOffSource: weeklyOffResolution.weeklyOffSource,
        weeklyOffExplanation: weeklyOffResolution.explanation,
        status: roster.status,
        remarks: roster.remarks,
      });
    }

    // 2. Fallback to employee's default shift
    let defaultShift: any = null;
    if (emp.shiftId) {
      const [s] = await db.select().from(shifts).where(eq(shifts.id, emp.shiftId));
      defaultShift = s;
    }

    return res.json({
      employeeId,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      date: dateStr,
      source: 'EMPLOYEE_DEFAULT',
      sourceDescription: defaultShift ? `Employee Default Master Shift (${defaultShift.shiftName})` : 'No Shift Configured',
      rosterId: null,
      startDate: null,
      endDate: null,
      shiftId: defaultShift?.id || null,
      shiftName: defaultShift?.shiftName || 'Standard Day Shift',
      shiftCode: defaultShift?.shiftCode || 'GEN-01',
      startTime: defaultShift?.startTime || '09:00',
      endTime: defaultShift?.endTime || '18:00',
      isOvernight: Boolean(defaultShift?.isOvernight),
      isWeeklyOff: weeklyOffResolution.isWeeklyOff,
      weeklyOffSource: weeklyOffResolution.weeklyOffSource,
      weeklyOffExplanation: weeklyOffResolution.explanation,
      status: 'ACTIVE',
      remarks: 'Default shift assignment applies outside explicit roster windows',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Assign Shift Roster for Date Range (Single or Multi Employee)
attendanceRouter.post('/rosters', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      employeeIds: rawEmpIds,
      startDate: rawStart,
      endDate: rawEnd,
      dateFrom,
      dateTo,
      shiftId,
      isWeeklyOff,
      weeklyOffDays,
      isHoliday,
      remarks,
      status = 'APPROVED',
    } = req.body;

    const startDate = String(rawStart || dateFrom || '').trim();
    const endDate = String(rawEnd || dateTo || rawStart || dateFrom || '').trim();

    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });
    if (!startDate) return res.status(400).json({ error: 'Start Date is required' });
    if (!endDate) return res.status(400).json({ error: 'End Date is required' });

    if (isNaN(new Date(startDate).getTime())) {
      return res.status(400).json({ error: `Invalid Start Date "${startDate}".` });
    }
    if (isNaN(new Date(endDate).getTime())) {
      return res.status(400).json({ error: `Invalid End Date "${endDate}".` });
    }
    if (startDate > endDate) {
      return res.status(400).json({
        error: `End Date (${endDate}) cannot precede Start Date (${startDate}).`,
      });
    }

    const employeeIds: string[] = rawEmpIds && Array.isArray(rawEmpIds)
      ? rawEmpIds
      : employeeId
      ? [employeeId]
      : [];

    if (employeeIds.length === 0) {
      return res.status(400).json({ error: 'At least one employee must be selected' });
    }

    if (!isWeeklyOff && !shiftId) {
      return res.status(400).json({ error: 'Target Shift must be selected for working rosters' });
    }

    // Format weekly off days JSON if provided
    let weeklyOffDaysJson: string | null = null;
    if (weeklyOffDays) {
      if (Array.isArray(weeklyOffDays)) {
        weeklyOffDaysJson = JSON.stringify(weeklyOffDays);
      } else if (typeof weeklyOffDays === 'string') {
        const days = weeklyOffDays.split(',').map((x) => x.trim()).filter(Boolean);
        weeklyOffDaysJson = JSON.stringify(days);
      }
    }

    // Overlap validation for all selected employees
    const overlapConflicts: Array<{
      employeeId: string;
      employeeCode?: string;
      employeeName?: string;
      message: string;
    }> = [];

    for (const empId of employeeIds) {
      const overlapCheck = await checkEmployeeRosterOverlap(empId, startDate, endDate);
      if (overlapCheck.hasOverlap) {
        const [emp] = await db
          .select({ fullName: employees.fullName, code: employees.employeeId })
          .from(employees)
          .where(eq(employees.id, empId));

        overlapConflicts.push({
          employeeId: empId,
          employeeCode: emp?.code,
          employeeName: emp?.fullName,
          message: overlapCheck.message || 'Overlapping shift assignment detected',
        });
      }
    }

    const { upsert = true } = req.body;

    if (overlapConflicts.length > 0) {
      if (!upsert) {
        return res.status(409).json({
          error: 'OVERLAPPING_SHIFT_ASSIGNMENT',
          message: `Overlapping shift assignment detected for ${overlapConflicts.length} employee(s). Set upsert to true to overwrite.`,
          conflicts: overlapConflicts,
        });
      }

      // Cancel previous overlapping active records to allow seamless shift update
      for (const empId of employeeIds) {
        await db
          .update(shiftRosters)
          .set({ status: 'CANCELLED', updatedAt: new Date() })
          .where(
            and(
              eq(shiftRosters.employeeId, empId),
              ne(shiftRosters.status, 'CANCELLED'),
              or(
                and(
                  sql`${shiftRosters.startDate} <= ${endDate}`,
                  sql`${shiftRosters.endDate} >= ${startDate}`
                ),
                eq(shiftRosters.rosterDate, startDate)
              )
            )
          );
      }
    }

    // Insert effective-dated roster record for each employee
    const createdRecords = [];
    for (const empId of employeeIds) {
      const [newRoster] = await db
        .insert(shiftRosters)
        .values({
          companyId,
          employeeId: empId,
          startDate,
          endDate,
          rosterDate: startDate,
          shiftId: isWeeklyOff ? null : (shiftId || null),
          isWeeklyOff: Boolean(isWeeklyOff),
          isHoliday: Boolean(isHoliday),
          weeklyOffDays: weeklyOffDaysJson,
          status: status || 'APPROVED',
          remarks: remarks || null,
          createdBy: req.dbUser?.id || null,
          approvedBy: req.dbUser?.id || null,
        })
        .returning();

      createdRecords.push(newRoster);

      // Audit log
      await logAudit({
        userId: req.dbUser?.id,
        action: 'ASSIGN',
        module: 'ATTENDANCE',
        tableName: 'shift_rosters',
        recordId: newRoster.id,
        newState: {
          employeeId: empId,
          startDate,
          endDate,
          shiftId: isWeeklyOff ? null : shiftId,
          isWeeklyOff,
        },
      });

      // Update Employee Master and Current Assignment with the assigned shift
      if (!isWeeklyOff && shiftId) {
        await db
          .update(employees)
          .set({ shiftId, updatedAt: new Date() })
          .where(eq(employees.id, empId));

        await db
          .update(employeeAssignments)
          .set({ shiftId })
          .where(and(eq(employeeAssignments.employeeId, empId), eq(employeeAssignments.isCurrent, true)));

        await db
          .update(dailyAttendance)
          .set({ shiftId, updatedAt: new Date() })
          .where(
            and(
              eq(dailyAttendance.employeeId, empId),
              gte(dailyAttendance.attendanceDate, startDate),
              lte(dailyAttendance.attendanceDate, endDate)
            )
          );
      }

      // Recalculate daily attendance for all dates within the assigned roster range
      try {
        const [yFrom, mFrom, dFrom] = startDate.split('-').map(Number);
        const [yTo, mTo, dTo] = endDate.split('-').map(Number);
        const startUtc = Date.UTC(yFrom, mFrom - 1, dFrom);
        const endUtc = Date.UTC(yTo, mTo - 1, dTo);
        let curUtc = startUtc;
        let daysCount = 0;
        while (curUtc <= endUtc && daysCount < 366) {
          const dStr = new Date(curUtc).toISOString().split('T')[0];
          await processEmployeeDailyAttendance(empId, dStr, req.dbUser?.id);
          curUtc += 86400000;
          daysCount++;
        }
      } catch (recalcErr) {
        console.warn(`Error recalculating attendance for ${empId}:`, recalcErr);
      }
    }

    res.status(201).json({
      message: `Shift roster assigned for ${employeeIds.length} employee(s) from ${startDate} to ${endDate}.`,
      count: createdRecords.length,
      records: createdRecords,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update Existing Shift Roster Assignment
attendanceRouter.put('/rosters/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      startDate: rawStart,
      endDate: rawEnd,
      shiftId,
      isWeeklyOff,
      weeklyOffDays,
      isHoliday,
      remarks,
      status,
    } = req.body;

    const [existing] = await db
      .select()
      .from(shiftRosters)
      .where(eq(shiftRosters.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Shift roster record not found' });
    }

    const startDate = rawStart ? String(rawStart).trim() : (existing.startDate || existing.rosterDate);
    const endDate = rawEnd ? String(rawEnd).trim() : (existing.endDate || existing.startDate || existing.rosterDate);

    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Start Date and End Date are required' });
    }
    if (startDate > endDate) {
      return res.status(400).json({
        error: `End Date (${endDate}) cannot precede Start Date (${startDate}).`,
      });
    }

    // Overlap Check excluding current record
    const overlapCheck = await checkEmployeeRosterOverlap(
      existing.employeeId,
      startDate,
      endDate,
      id
    );

    if (overlapCheck.hasOverlap) {
      return res.status(409).json({
        error: 'OVERLAPPING_SHIFT_ASSIGNMENT',
        message: `Updated date range conflicts with existing assignment: ${overlapCheck.message}`,
      });
    }

    let weeklyOffDaysJson = existing.weeklyOffDays;
    if (weeklyOffDays !== undefined) {
      if (Array.isArray(weeklyOffDays)) {
        weeklyOffDaysJson = JSON.stringify(weeklyOffDays);
      } else if (typeof weeklyOffDays === 'string') {
        const days = weeklyOffDays.split(',').map((x) => x.trim()).filter(Boolean);
        weeklyOffDaysJson = JSON.stringify(days);
      } else {
        weeklyOffDaysJson = null;
      }
    }

    const [updated] = await db
      .update(shiftRosters)
      .set({
        startDate,
        endDate,
        rosterDate: startDate,
        shiftId: isWeeklyOff ? null : (shiftId !== undefined ? shiftId : existing.shiftId),
        isWeeklyOff: isWeeklyOff !== undefined ? Boolean(isWeeklyOff) : existing.isWeeklyOff,
        isHoliday: isHoliday !== undefined ? Boolean(isHoliday) : existing.isHoliday,
        weeklyOffDays: weeklyOffDaysJson,
        remarks: remarks !== undefined ? remarks : existing.remarks,
        status: status || existing.status,
        updatedAt: new Date(),
      })
      .where(eq(shiftRosters.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'ATTENDANCE',
      tableName: 'shift_rosters',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    // Update Employee Master and Current Assignment if active working shift
    if (!updated.isWeeklyOff && updated.shiftId) {
      await db
        .update(employees)
        .set({ shiftId: updated.shiftId, updatedAt: new Date() })
        .where(eq(employees.id, existing.employeeId));

      await db
        .update(employeeAssignments)
        .set({ shiftId: updated.shiftId })
        .where(and(eq(employeeAssignments.employeeId, existing.employeeId), eq(employeeAssignments.isCurrent, true)));

      await db
        .update(dailyAttendance)
        .set({ shiftId: updated.shiftId, updatedAt: new Date() })
        .where(
          and(
            eq(dailyAttendance.employeeId, existing.employeeId),
            gte(dailyAttendance.attendanceDate, startDate),
            lte(dailyAttendance.attendanceDate, endDate)
          )
        );
    }

    // Recalculate daily attendance against updated shift schedule for all dates in range
    try {
      const [yFrom, mFrom, dFrom] = startDate.split('-').map(Number);
      const [yTo, mTo, dTo] = endDate.split('-').map(Number);
      const startUtc = Date.UTC(yFrom, mFrom - 1, dFrom);
      const endUtc = Date.UTC(yTo, mTo - 1, dTo);
      let curUtc = startUtc;
      let daysCount = 0;
      while (curUtc <= endUtc && daysCount < 366) {
        const dStr = new Date(curUtc).toISOString().split('T')[0];
        await processEmployeeDailyAttendance(existing.employeeId, dStr, req.dbUser?.id);
        curUtc += 86400000;
        daysCount++;
      }
    } catch (recalcErr) {
      console.warn(`Error recalculating attendance for ${existing.employeeId}:`, recalcErr);
    }

    res.json({
      message: 'Shift roster assignment updated successfully',
      record: updated,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Cancel or Remove Shift Roster Assignment
attendanceRouter.delete('/rosters/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db
      .select()
      .from(shiftRosters)
      .where(eq(shiftRosters.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Shift roster record not found' });
    }

    await db
      .update(shiftRosters)
      .set({
        status: 'CANCELLED',
        updatedAt: new Date(),
      })
      .where(eq(shiftRosters.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DEACTIVATE',
      module: 'ATTENDANCE',
      tableName: 'shift_rosters',
      recordId: id,
      previousState: existing,
    });

    // Re-evaluate affected dates using default assignment
    const todayStr = new Date().toISOString().split('T')[0];
    const rStart = existing.startDate || existing.rosterDate;
    const rEnd = existing.endDate || existing.startDate || existing.rosterDate;
    if (rStart && rStart <= todayStr) {
      const calcEnd = rEnd && rEnd < todayStr ? rEnd : todayStr;
      const curDate = new Date(rStart);
      const limitDate = new Date(calcEnd);
      let daysCount = 0;
      while (curDate <= limitDate && daysCount < 31) {
        const dStr = curDate.toISOString().split('T')[0];
        await processEmployeeDailyAttendance(existing.employeeId, dStr, req.dbUser?.id);
        curDate.setDate(curDate.getDate() + 1);
        daysCount++;
      }
    }

    res.json({ message: 'Shift roster assignment cancelled successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6B. EMPLOYEE-SPECIFIC WEEKLY OFF RULES & RESOLUTION
// ==========================================

// Precedence resolution inspector endpoint for HR/Roster/Attendance views
attendanceRouter.get('/weekly-off-resolution', async (req: AuthRequest, res) => {
  try {
    const employeeId = req.query.employeeId as string;
    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];

    if (!employeeId) {
      return res.status(400).json({ error: 'employeeId is required' });
    }

    const [emp] = await db
      .select({
        id: employees.id,
        fullName: employees.fullName,
        employeeCode: employees.employeeId,
        companyId: employees.companyId,
        shiftId: employees.shiftId,
        departmentName: departments.departmentName,
        shiftName: shifts.shiftName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .where(eq(employees.id, employeeId));

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const resolution = await resolveEmployeeWeeklyOff(
      employeeId,
      dateStr,
      emp.shiftId,
      emp.companyId
    );

    res.json({
      employeeId,
      attendanceDate: dateStr,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      departmentName: emp.departmentName,
      shiftName: emp.shiftName,
      ...resolution,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to resolve weekly off' });
  }
});

// List employee-specific weekly off rules
attendanceRouter.get('/employee-weekly-offs', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, status } = req.query;
    const conditions: any[] = [];

    if (companyId) conditions.push(eq(employeeWeeklyOffRules.companyId, companyId as string));
    if (employeeId) conditions.push(eq(employeeWeeklyOffRules.employeeId, employeeId as string));
    if (status && status !== 'ALL') {
      conditions.push(eq(employeeWeeklyOffRules.status, status as string));
    }

    const rules = await db
      .select({
        id: employeeWeeklyOffRules.id,
        companyId: employeeWeeklyOffRules.companyId,
        employeeId: employeeWeeklyOffRules.employeeId,
        weeklyOffDays: employeeWeeklyOffRules.weeklyOffDays,
        isRotating: employeeWeeklyOffRules.isRotating,
        effectiveFrom: employeeWeeklyOffRules.effectiveFrom,
        effectiveTo: employeeWeeklyOffRules.effectiveTo,
        remarks: employeeWeeklyOffRules.remarks,
        status: employeeWeeklyOffRules.status,
        createdAt: employeeWeeklyOffRules.createdAt,
        updatedAt: employeeWeeklyOffRules.updatedAt,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        shiftName: shifts.shiftName,
      })
      .from(employeeWeeklyOffRules)
      .innerJoin(employees, eq(employeeWeeklyOffRules.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(employeeWeeklyOffRules.effectiveFrom), desc(employeeWeeklyOffRules.createdAt));

    const enriched = rules.map(r => ({
      ...r,
      weeklyOffDaysList: parseWeeklyOffDays(r.weeklyOffDays),
    }));

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch employee weekly off rules' });
  }
});

// Create employee-specific weekly off rule
attendanceRouter.post('/employee-weekly-offs', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    const { companyId, employeeId, isRotating, effectiveFrom, effectiveTo, remarks } = body;

    if (!employeeId || !effectiveFrom) {
      return res.status(400).json({ error: 'employeeId and effectiveFrom are required' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const targetCompanyId = companyId || emp.companyId;
    const isRotatingBool = Boolean(isRotating);
    let weeklyOffDaysJson = '["Sunday"]';

    if (!isRotatingBool) {
      const selectedDays = parseWeeklyOffDays(body.weeklyOffDays);
      if (selectedDays.length === 0) {
        return res.status(400).json({
          error: 'Please select at least one weekly off day (Monday-Sunday) or specify rotating schedule.',
        });
      }
      weeklyOffDaysJson = JSON.stringify(selectedDays);
    } else {
      const selectedDays = parseWeeklyOffDays(body.weeklyOffDays);
      weeklyOffDaysJson = selectedDays.length > 0 ? JSON.stringify(selectedDays) : '[]';
    }

    // Historical Integrity & Conflict Resolution:
    // If there is an existing active rule for this employee that starts before or on effectiveFrom,
    // auto-close it the day before effectiveFrom so historical attendance remains immutable!
    const existingActiveRules = await db
      .select()
      .from(employeeWeeklyOffRules)
      .where(
        and(
          eq(employeeWeeklyOffRules.employeeId, employeeId),
          eq(employeeWeeklyOffRules.status, 'ACTIVE')
        )
      );

    for (const rule of existingActiveRules) {
      if (rule.effectiveFrom < effectiveFrom) {
        if (!rule.effectiveTo || rule.effectiveTo >= effectiveFrom) {
          // Close previous rule the day prior to new effective date
          const prevDate = new Date(new Date(effectiveFrom + 'T00:00:00Z').getTime() - 86400000)
            .toISOString()
            .split('T')[0];
          await db
            .update(employeeWeeklyOffRules)
            .set({ effectiveTo: prevDate, updatedAt: new Date() })
            .where(eq(employeeWeeklyOffRules.id, rule.id));
        }
      } else if (rule.effectiveFrom === effectiveFrom) {
        // Same effective date: mark older rule as inactive to prevent conflict
        await db
          .update(employeeWeeklyOffRules)
          .set({ status: 'INACTIVE', updatedAt: new Date() })
          .where(eq(employeeWeeklyOffRules.id, rule.id));
      }
    }

    const [newRule] = await db
      .insert(employeeWeeklyOffRules)
      .values({
        companyId: targetCompanyId,
        employeeId,
        weeklyOffDays: weeklyOffDaysJson,
        isRotating: isRotatingBool,
        effectiveFrom,
        effectiveTo: effectiveTo || null,
        remarks: remarks || null,
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Attendance',
      tableName: 'employee_weekly_off_rules',
      recordId: newRule.id,
      newState: newRule,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Re-evaluate affected attendance records for this employee from effectiveFrom onward (up to today or effectiveTo)
    const todayStr = new Date().toISOString().split('T')[0];
    const recalculateTo = effectiveTo && effectiveTo < todayStr ? effectiveTo : todayStr;
    if (effectiveFrom <= recalculateTo) {
      const recordsToRecalc = await db
        .select({ attendanceDate: dailyAttendance.attendanceDate })
        .from(dailyAttendance)
        .where(
          and(
            eq(dailyAttendance.employeeId, employeeId),
            gte(dailyAttendance.attendanceDate, effectiveFrom),
            lte(dailyAttendance.attendanceDate, recalculateTo)
          )
        );

      for (const rec of recordsToRecalc) {
        await processEmployeeDailyAttendance(employeeId, rec.attendanceDate, req.dbUser?.id);
      }
    }

    res.status(201).json({
      ...newRule,
      weeklyOffDaysList: parseWeeklyOffDays(newRule.weeklyOffDays),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create employee weekly off rule' });
  }
});

// Update employee-specific weekly off rule
attendanceRouter.put('/employee-weekly-offs/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db
      .select()
      .from(employeeWeeklyOffRules)
      .where(eq(employeeWeeklyOffRules.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Weekly off rule not found' });
    }

    const isRotating = body.isRotating !== undefined ? Boolean(body.isRotating) : existing.isRotating;
    let weeklyOffDaysJson = existing.weeklyOffDays;

    if (body.weeklyOffDays !== undefined) {
      const parsed = parseWeeklyOffDays(body.weeklyOffDays);
      if (!isRotating && parsed.length === 0) {
        return res.status(400).json({
          error: 'Please select at least one weekly off day (Monday-Sunday) or specify rotating schedule.',
        });
      }
      weeklyOffDaysJson = JSON.stringify(parsed);
    }

    const [updated] = await db
      .update(employeeWeeklyOffRules)
      .set({
        weeklyOffDays: weeklyOffDaysJson,
        isRotating,
        effectiveFrom: body.effectiveFrom || existing.effectiveFrom,
        effectiveTo: body.effectiveTo !== undefined ? body.effectiveTo : existing.effectiveTo,
        remarks: body.remarks !== undefined ? body.remarks : existing.remarks,
        status: body.status || existing.status,
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(employeeWeeklyOffRules.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Attendance',
      tableName: 'employee_weekly_off_rules',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Re-evaluate affected attendance records
    const todayStr = new Date().toISOString().split('T')[0];
    const fromDate = updated.effectiveFrom;
    const toDate = updated.effectiveTo && updated.effectiveTo < todayStr ? updated.effectiveTo : todayStr;
    if (fromDate <= toDate) {
      const recordsToRecalc = await db
        .select({ attendanceDate: dailyAttendance.attendanceDate })
        .from(dailyAttendance)
        .where(
          and(
            eq(dailyAttendance.employeeId, existing.employeeId),
            gte(dailyAttendance.attendanceDate, fromDate),
            lte(dailyAttendance.attendanceDate, toDate)
          )
        );

      for (const rec of recordsToRecalc) {
        await processEmployeeDailyAttendance(existing.employeeId, rec.attendanceDate, req.dbUser?.id);
      }
    }

    res.json({
      ...updated,
      weeklyOffDaysList: parseWeeklyOffDays(updated.weeklyOffDays),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update employee weekly off rule' });
  }
});

// Delete employee-specific weekly off rule
attendanceRouter.delete('/employee-weekly-offs/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [existing] = await db
      .select()
      .from(employeeWeeklyOffRules)
      .where(eq(employeeWeeklyOffRules.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Weekly off rule not found' });
    }

    await db.delete(employeeWeeklyOffRules).where(eq(employeeWeeklyOffRules.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Attendance',
      tableName: 'employee_weekly_off_rules',
      recordId: id,
      previousState: existing,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Employee weekly off rule deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete employee weekly off rule' });
  }
});

// ==========================================
// 7. ATTENDANCE REGULARIZATION & APPROVAL
// ==========================================
attendanceRouter.get('/regularizations', async (req: AuthRequest, res) => {
  try {
    const { companyId, status, employeeId } = req.query;
    const conditions: any[] = [];
    if (companyId) conditions.push(eq(attendanceRegularizations.companyId, companyId as string));
    if (employeeId) conditions.push(eq(attendanceRegularizations.employeeId, employeeId as string));
    if (status && status !== 'ALL') {
      conditions.push(eq(attendanceRegularizations.status, status as string));
    }

    const list = await db
      .select({
        id: attendanceRegularizations.id,
        employeeId: attendanceRegularizations.employeeId,
        attendanceDate: attendanceRegularizations.attendanceDate,
        regularizationType: attendanceRegularizations.regularizationType,
        requestedIn: attendanceRegularizations.requestedIn,
        requestedOut: attendanceRegularizations.requestedOut,
        reason: attendanceRegularizations.reason,
        status: attendanceRegularizations.status,
        requestedAt: attendanceRegularizations.requestedAt,
        approvedAt: attendanceRegularizations.approvedAt,
        approvalRemarks: attendanceRegularizations.approvalRemarks,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
      })
      .from(attendanceRegularizations)
      .innerJoin(employees, eq(attendanceRegularizations.employeeId, employees.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(attendanceRegularizations.requestedAt));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.post('/regularizations', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      attendanceDate,
      regularizationType,
      requestedIn,
      requestedOut,
      reason,
      supportingDocumentUrl,
    } = req.body;

    if (!employeeId || !attendanceDate || !reason || !regularizationType) {
      return res.status(400).json({ error: 'Missing required regularization details' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const lockCheck = await isAttendanceDateLocked(companyId || emp.companyId, attendanceDate);
    if (lockCheck.isLocked) {
      return res.status(400).json({
        error: `Cannot submit regularization: Attendance for ${attendanceDate} is locked because payroll month (${lockCheck.periodName || 'CLOSED'}) is CLOSED.`,
      });
    }

    // Mutual Exclusion: Cannot regularize attendance if employee is on approved full-day leave
    const [existingApprovedRegLeave] = await db
      .select({ app: leaveApplications })
      .from(leaveApplicationDays)
      .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
      .where(
        and(
          eq(leaveApplications.employeeId, employeeId),
          eq(leaveApplicationDays.leaveDate, attendanceDate),
          eq(leaveApplications.status, 'APPROVED')
        )
      )
      .limit(1);

    if (existingApprovedRegLeave && !existingApprovedRegLeave.app.isHalfDay) {
      return res.status(400).json({
        error: `Cannot regularize attendance: Employee has an approved leave marked on ${attendanceDate}. As per standard HR rules, leave and attendance are mutually exclusive. Leave must be cancelled first if attendance is to be regularized.`,
      });
    }

    // Prevent duplicate pending regularizations for the same employee & date
    const [existingPendingReg] = await db
      .select({ id: attendanceRegularizations.id, status: attendanceRegularizations.status })
      .from(attendanceRegularizations)
      .where(
        and(
          eq(attendanceRegularizations.employeeId, employeeId),
          eq(attendanceRegularizations.attendanceDate, attendanceDate),
          inArray(attendanceRegularizations.status, ['SUBMITTED', 'PENDING'])
        )
      )
      .limit(1);

    if (existingPendingReg) {
      return res.status(409).json({
        error: `A regularization request for ${emp.fullName} on ${attendanceDate} is already pending approval in the Approval Queue.`,
      });
    }

    // Link to existing daily attendance record if present
    const [daily] = await db
      .select()
      .from(dailyAttendance)
      .where(
        and(
          eq(dailyAttendance.employeeId, employeeId),
          eq(dailyAttendance.attendanceDate, attendanceDate)
        )
      );

    const [reg] = await db
      .insert(attendanceRegularizations)
      .values({
        companyId: companyId || emp.companyId,
        employeeId,
        attendanceDate,
        dailyAttendanceId: daily?.id || null,
        regularizationType,
        requestedIn: requestedIn || null,
        requestedOut: requestedOut || null,
        reason,
        supportingDocumentUrl: supportingDocumentUrl || null,
        status: 'SUBMITTED',
        requestedBy: req.dbUser?.id || null,
      })
      .returning();

    res.status(201).json(reg);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Approve or Reject Regularization (Immutable Layer 3 Adjustment)
attendanceRouter.patch('/regularizations/:id/approve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status, approvalRemarks } = req.body; // APPROVED or REJECTED

    const [reg] = await db.select().from(attendanceRegularizations).where(eq(attendanceRegularizations.id, id));
    if (!reg) return res.status(404).json({ error: 'Regularization request not found' });

    if (status === 'APPROVED') {
      const lockCheck = await isAttendanceDateLocked(reg.companyId, reg.attendanceDate);
      if (lockCheck.isLocked) {
        return res.status(400).json({
          error: `Cannot approve regularization: Attendance for ${reg.attendanceDate} is locked because payroll month (${lockCheck.periodName || 'CLOSED'}) is CLOSED.`,
        });
      }

      // Mutual Exclusion: Cannot approve regularization if employee has an approved full-day leave
      const [existingApprovedRegLeave] = await db
        .select({ app: leaveApplications })
        .from(leaveApplicationDays)
        .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
        .where(
          and(
            eq(leaveApplications.employeeId, reg.employeeId),
            eq(leaveApplicationDays.leaveDate, reg.attendanceDate),
            eq(leaveApplications.status, 'APPROVED')
          )
        )
        .limit(1);

      if (existingApprovedRegLeave && !existingApprovedRegLeave.app.isHalfDay) {
        return res.status(400).json({
          error: `Cannot approve regularization: Employee has an approved leave marked on ${reg.attendanceDate}. As per standard HR rules, leave and attendance are mutually exclusive. Leave must be cancelled first if attendance is to be regularized.`,
        });
      }
    }

    // Update Regularization status
    await db
      .update(attendanceRegularizations)
      .set({
        status: status || 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: sql`NOW()`,
        approvalRemarks: approvalRemarks || null,
        updatedAt: sql`NOW()`,
      })
      .where(eq(attendanceRegularizations.id, id));

    if (status === 'APPROVED') {
      // 1. Fetch current daily attendance before adjustment
      const [daily] = await db
        .select()
        .from(dailyAttendance)
        .where(
          and(
            eq(dailyAttendance.employeeId, reg.employeeId),
            eq(dailyAttendance.attendanceDate, reg.attendanceDate)
          )
        );

      // 2. Insert into immutable adjustments audit log
      if (daily) {
        await db.insert(attendanceAdjustments).values({
          dailyAttendanceId: daily.id,
          regularizationId: reg.id,
          originalIn: daily.actualIn,
          originalOut: daily.actualOut,
          originalStatus: daily.attendanceStatus,
          adjustedIn: reg.requestedIn || daily.actualIn,
          adjustedOut: reg.requestedOut || daily.actualOut,
          adjustedStatus: 'PRESENT',
          adjustmentReason: reg.reason,
          adjustedBy: req.dbUser?.id || null,
        });
      }

      // 3. Recalculate authoritative daily result (takes approved regularization into account)
      await processEmployeeDailyAttendance(reg.employeeId, reg.attendanceDate, req.dbUser?.id);
    }

    res.json({ message: `Regularization request ${status}` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 8. OVERTIME RECORDS & APPROVAL
// ==========================================
attendanceRouter.get('/overtime', async (req: AuthRequest, res) => {
  try {
    const { companyId, status, dateFrom, dateTo } = req.query;
    const conditions: any[] = [];
    if (companyId) conditions.push(eq(attendanceOvertimeRecords.companyId, companyId as string));
    if (status && status !== 'ALL') {
      conditions.push(eq(attendanceOvertimeRecords.status, status as string));
    }
    if (dateFrom && dateTo) {
      conditions.push(gte(attendanceOvertimeRecords.overtimeDate, dateFrom as string));
      conditions.push(lte(attendanceOvertimeRecords.overtimeDate, dateTo as string));
    }

    const list = await db
      .select({
        id: attendanceOvertimeRecords.id,
        employeeId: attendanceOvertimeRecords.employeeId,
        overtimeDate: attendanceOvertimeRecords.overtimeDate,
        overtimeType: attendanceOvertimeRecords.overtimeType,
        eligibleHours: attendanceOvertimeRecords.eligibleHours,
        requestedHours: attendanceOvertimeRecords.requestedHours,
        approvedHours: attendanceOvertimeRecords.approvedHours,
        status: attendanceOvertimeRecords.status,
        approvalRemarks: attendanceOvertimeRecords.approvalRemarks,
        employeeName: employees.fullName,
        employeeCode: employees.employeeId,
      })
      .from(attendanceOvertimeRecords)
      .innerJoin(employees, eq(attendanceOvertimeRecords.employeeId, employees.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(attendanceOvertimeRecords.overtimeDate));

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.patch('/overtime/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status, approvedHours, approvalRemarks } = req.body;

    const [otRecord] = await db
      .select()
      .from(attendanceOvertimeRecords)
      .where(eq(attendanceOvertimeRecords.id, id))
      .limit(1);

    if (!otRecord) {
      return res.status(404).json({ error: 'Overtime record not found' });
    }

    const lockCheck = await isAttendanceDateLocked(otRecord.companyId, otRecord.overtimeDate);
    if (lockCheck.isLocked) {
      return res.status(403).json({
        error: `Attendance Period Locked: Payroll & Attendance for ${lockCheck.periodName || otRecord.overtimeDate} have been closed and locked.`,
      });
    }

    await db
      .update(attendanceOvertimeRecords)
      .set({
        status: status || 'APPROVED',
        approvedHours: approvedHours ? String(approvedHours) : undefined,
        approvedBy: req.dbUser?.id || null,
        approvalRemarks: approvalRemarks || null,
        updatedAt: sql`NOW()`,
      })
      .where(eq(attendanceOvertimeRecords.id, id));

    res.json({ message: 'Overtime record updated successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 9. BATCH ATTENDANCE PROCESSING
// ==========================================
attendanceRouter.get('/batches', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const list = await db
      .select()
      .from(attendanceProcessingBatches)
      .where(companyId ? eq(attendanceProcessingBatches.companyId, companyId) : undefined)
      .orderBy(desc(attendanceProcessingBatches.processedAt))
      .limit(50);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.post('/batch-process', async (req: AuthRequest, res) => {
  try {
    const { companyId, dateFrom, dateTo, locationId, departmentId } = req.body;
    if (!companyId || !dateFrom || !dateTo) {
      return res.status(400).json({ error: 'Missing companyId, dateFrom, or dateTo' });
    }

    const result = await runBatchAttendanceProcessing({
      companyId,
      dateFrom,
      dateTo,
      locationId,
      departmentId,
      processedByUserId: req.dbUser?.id,
    });

    res.json({
      message: 'Attendance batch calculation completed successfully.',
      ...result,
    });
  } catch (error: any) {
    console.error('Error running batch processing:', error);
    res.status(500).json({ error: error.message || 'Batch processing failed' });
  }
});

// ==========================================
// 10. ATTENDANCE CLOSING PERIODS
// ==========================================
export async function ensureAttendancePeriodsForCompany(targetCompanyId: string) {
  try {
    const [comp] = await db.select().from(companies).where(eq(companies.id, targetCompanyId));
    if (!comp) return;

    const existingPayrollPeriods = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.companyId, targetCompanyId));

    if (existingPayrollPeriods.length > 0) {
      for (const pp of existingPayrollPeriods) {
        const isClosed =
          pp.operationalStatus === 'CLOSED' || pp.status === 'CLOSED' || pp.isLocked === true;
        const cleanCompCode = (comp.companyCode || 'COMP').replace(/^CMP_/, '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 15);
        await db
          .insert(attendancePeriods)
          .values({
            companyId: targetCompanyId,
            periodName: `${pp.periodName} Attendance`,
            periodCode: `ATT-${cleanCompCode}-${pp.salaryMonth}`.slice(0, 50),
            startDate: pp.startDate,
            endDate: pp.endDate,
            status: isClosed ? 'CLOSED' : 'OPEN',
          })
          .onConflictDoNothing();
      }
      return;
    }

    const cleanCompCode = (comp.companyCode || 'COMP').replace(/^CMP_/, '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 15);

    const standardMonths = [
      { month: '2026-07', name: 'July 2026', start: '2026-07-01', end: '2026-07-31' },
      { month: '2026-08', name: 'August 2026', start: '2026-08-01', end: '2026-08-31' },
      { month: '2026-09', name: 'September 2026', start: '2026-09-01', end: '2026-09-30' },
      { month: '2026-10', name: 'October 2026', start: '2026-10-01', end: '2026-10-31' },
      { month: '2026-11', name: 'November 2026', start: '2026-11-01', end: '2026-11-30' },
    ];

    for (const m of standardMonths) {
      await db
        .insert(attendancePeriods)
        .values({
          companyId: targetCompanyId,
          periodName: `Attendance Period ${m.name}`,
          periodCode: `ATT-${cleanCompCode}-${m.month}`.slice(0, 50),
          startDate: m.start,
          endDate: m.end,
          status: 'OPEN',
        })
        .onConflictDoNothing();
    }
  } catch (err) {
    console.error('Error auto-generating attendance periods:', err);
  }
}

attendanceRouter.get('/periods', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    let list = await db
      .select()
      .from(attendancePeriods)
      .where(companyId ? eq(attendancePeriods.companyId, companyId) : undefined)
      .orderBy(desc(attendancePeriods.startDate));

    if (companyId && list.length === 0) {
      await ensureAttendancePeriodsForCompany(companyId);
      list = await db
        .select()
        .from(attendancePeriods)
        .where(eq(attendancePeriods.companyId, companyId))
        .orderBy(desc(attendancePeriods.startDate));
    }

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.post('/periods', async (req: AuthRequest, res) => {
  try {
    const { companyId, periodName, periodCode, startDate, endDate } = req.body;
    if (!companyId || !periodName || !periodCode || !startDate || !endDate) {
      return res.status(400).json({ error: 'Missing required period parameters' });
    }

    const [period] = await db
      .insert(attendancePeriods)
      .values({
        companyId,
        periodName,
        periodCode,
        startDate,
        endDate,
        status: 'OPEN',
      })
      .returning();

    res.status(201).json(period);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

attendanceRouter.patch('/periods/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body; // OPEN, REVIEW, CLOSED, REOPENED

    const updateData: any = {
      status,
      remarks,
      updatedAt: sql`NOW()`,
    };
    if (status === 'CLOSED') {
      updateData.closedBy = req.dbUser?.id || null;
      updateData.closedAt = sql`NOW()`;
    }

    const [attPeriod] = await db.select().from(attendancePeriods).where(eq(attendancePeriods.id, id));
    await db.update(attendancePeriods).set(updateData).where(eq(attendancePeriods.id, id));

    if (attPeriod) {
      await db
        .update(payrollPeriods)
        .set({
          attendanceStatus: status === 'CLOSED' ? 'CLOSED' : status === 'REVIEW' ? 'IN_REVIEW' : 'OPEN',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(payrollPeriods.companyId, attPeriod.companyId),
            eq(payrollPeriods.startDate, attPeriod.startDate),
            eq(payrollPeriods.endDate, attPeriod.endDate)
          )
        );
    }

    res.json({ message: `Attendance period marked as ${status}` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 15. EMPLOYEE-WISE ATTENDANCE STATEMENT (HR-EAS-01)
// ==========================================
function getDefaultMonthRange() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const from = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);
  return { fromDate: from, toDate: to };
}

attendanceRouter.get('/reports/employee-statement', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultMonthRange();
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const requestedEmployeeSelector =
      sanitizeString(req.query.employeeId) ||
      sanitizeString(req.query.employeeCode) ||
      sanitizeString(req.query.employee) ||
      '';
    const boundedEmployeeSelector = requestedEmployeeSelector.slice(0, 80);

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;

    const employeeList = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        companyId: employees.companyId,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
        shiftName: shifts.shiftName,
        joiningDate: employees.joiningDate,
        employmentStatus: employees.employmentStatus,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .where(
        and(
          targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
          eq(employees.status, 'ACTIVE')
        )
      )
      .orderBy(asc(employees.employeeId));

    const { employee: selectedEmployee, notFound: employeeNotFound } = resolveStatementEmployee(
      employeeList,
      boundedEmployeeSelector
    );

    if (employeeNotFound) {
      return res.status(404).json({
        error: `Selected employee (${boundedEmployeeSelector}) was not found in the active employee list for your company scope.`,
      });
    }

    if (!selectedEmployee) {
      return res.json({
        meta: {
          formCode: 'HR-EAS-01',
          title: 'Employee-wise Attendance Statement',
          fromDate,
          toDate,
          companyId: targetCompId || null,
          companyName:
            allCompanies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
          generatedAt: new Date().toISOString(),
        },
        companies: allCompanies,
        employees: [],
        employee: null,
        rows: [],
        summary: {
          totalDays: 0,
          presentDays: 0,
          absentDays: 0,
          lateDays: 0,
          earlyOutDays: 0,
          leaveDays: 0,
          holidayOffDays: 0,
          halfDays: 0,
          missingPunchDays: 0,
          totalWorkedHours: 0,
          totalLateMinutes: 0,
          totalEarlyMinutes: 0,
          totalOvertimeMinutes: 0,
        },
      });
    }

    const attRows = await db
      .select({
        attendanceDate: dailyAttendance.attendanceDate,
        shiftCode: shifts.shiftCode,
        shiftName: shifts.shiftName,
        scheduledIn: dailyAttendance.scheduledIn,
        scheduledOut: dailyAttendance.scheduledOut,
        actualIn: dailyAttendance.actualIn,
        actualOut: dailyAttendance.actualOut,
        firstPunchIn: dailyAttendance.firstPunchIn,
        lastPunchOut: dailyAttendance.lastPunchOut,
        punchIn: dailyAttendance.punchIn,
        punchOut: dailyAttendance.punchOut,
        attendanceStatus: dailyAttendance.attendanceStatus,
        workedHours: dailyAttendance.workedHours,
        actualWorkMinutes: dailyAttendance.actualWorkMinutes,
        lateMinutes: dailyAttendance.lateMinutes,
        earlyDepartureMinutes: dailyAttendance.earlyDepartureMinutes,
        overtimeMinutes: dailyAttendance.overtimeMinutes,
        isLate: dailyAttendance.isLate,
        isLeave: dailyAttendance.isLeave,
        leaveTypeCode: dailyAttendance.leaveTypeCode,
        remarks: dailyAttendance.remarks,
      })
      .from(dailyAttendance)
      .leftJoin(shifts, eq(dailyAttendance.shiftId, shifts.id))
      .where(
        and(
          eq(dailyAttendance.employeeId, selectedEmployee.id),
          gte(dailyAttendance.attendanceDate, fromDate),
          lte(dailyAttendance.attendanceDate, toDate)
        )
      )
      .orderBy(asc(dailyAttendance.attendanceDate));

    const { rows, summary } = buildEmployeeAttendanceStatement(attRows);

    res.json({
      meta: {
        formCode: 'HR-EAS-01',
        title: 'Employee-wise Attendance Statement',
        fromDate,
        toDate,
        companyId: selectedEmployee.companyId || targetCompId || null,
        companyName: selectedEmployee.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      employees: employeeList.map((e) => ({
        id: e.id,
        employeeId: e.employeeId,
        fullName: e.fullName,
        departmentName: e.departmentName || '',
      })),
      employee: selectedEmployee,
      rows,
      summary,
    });
  } catch (error: any) {
    console.error('[Employee Attendance Statement Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Employee-wise Attendance Statement.' });
  }
});

// ==========================================
// 16. ATTENDANCE EXCEPTIONS REPORT (LATE / EARLY / MISSING PUNCH)
// ==========================================
attendanceRouter.get('/reports/exceptions', async (req: AuthRequest, res) => {
  try {
    const rawType = (sanitizeString(req.query.type, 'LATE') || 'LATE').toUpperCase();
    const reportType: AttendanceExceptionType =
      rawType === 'EARLY' || rawType === 'MISSING_PUNCH' ? rawType : 'LATE';

    const def = getDefaultMonthRange();
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const requestedDeptId = sanitizeUuid(req.query.departmentId);
    const requestedShiftId = sanitizeUuid(req.query.shiftId);
    const minMinutes = Math.max(0, Number(req.query.minMinutes || 0) || 0);
    const missingTypeFilter = (sanitizeString(req.query.missingType, 'ALL') || 'ALL').toUpperCase();
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;

    const [deptRows, shiftRows, rawRows] = await Promise.all([
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: shifts.id, shiftName: shifts.shiftName, shiftCode: shifts.shiftCode })
        .from(shifts)
        .where(targetCompId ? eq(shifts.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(shifts.shiftName)),
      db
        .select({
          id: dailyAttendance.id,
          attendanceDate: dailyAttendance.attendanceDate,
          employeeDbId: employees.id,
          employeeCode: employees.employeeId,
          fullName: employees.fullName,
          companyName: companies.companyName,
          departmentName: departments.departmentName,
          designationName: designations.designationName,
          locationName: locations.locationName,
          shiftName: shifts.shiftName,
          scheduledIn: dailyAttendance.scheduledIn,
          scheduledOut: dailyAttendance.scheduledOut,
          actualIn: dailyAttendance.actualIn,
          actualOut: dailyAttendance.actualOut,
          firstPunchIn: dailyAttendance.firstPunchIn,
          lastPunchOut: dailyAttendance.lastPunchOut,
          punchIn: dailyAttendance.punchIn,
          punchOut: dailyAttendance.punchOut,
          lateMinutes: dailyAttendance.lateMinutes,
          earlyDepartureMinutes: dailyAttendance.earlyDepartureMinutes,
          attendanceStatus: dailyAttendance.attendanceStatus,
          isLate: dailyAttendance.isLate,
          remarks: dailyAttendance.remarks,
        })
        .from(dailyAttendance)
        .innerJoin(employees, eq(dailyAttendance.employeeId, employees.id))
        .leftJoin(companies, eq(dailyAttendance.companyId, companies.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(dailyAttendance.locationId, locations.id))
        .leftJoin(shifts, eq(dailyAttendance.shiftId, shifts.id))
        .where(
          and(
            gte(dailyAttendance.attendanceDate, fromDate),
            lte(dailyAttendance.attendanceDate, toDate),
            targetCompId ? eq(dailyAttendance.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(employees.departmentId, requestedDeptId) : sql`TRUE`,
            requestedShiftId ? eq(dailyAttendance.shiftId, requestedShiftId) : sql`TRUE`
          )
        )
        .orderBy(desc(dailyAttendance.attendanceDate), asc(employees.employeeId)),
    ]);

    const filteredBySearch = rawRows.filter((r) => {
      if (!searchParam) return true;
      return (
        String(r.employeeCode || '').toLowerCase().includes(searchParam) ||
        String(r.fullName || '').toLowerCase().includes(searchParam) ||
        String(r.departmentName || '').toLowerCase().includes(searchParam) ||
        String(r.designationName || '').toLowerCase().includes(searchParam) ||
        String(r.shiftName || '').toLowerCase().includes(searchParam)
      );
    });

    const { rows, employeeSummaries, totals } = buildAttendanceExceptionReport(
      filteredBySearch,
      reportType,
      { minMinutes, missingTypeFilter }
    );

    const formCode =
      reportType === 'LATE' ? 'HR-LAT-01' : reportType === 'EARLY' ? 'HR-ERL-01' : 'HR-MSP-01';
    const title =
      reportType === 'LATE'
        ? 'Late Coming Report'
        : reportType === 'EARLY'
        ? 'Early Leaving Report'
        : 'Missing Punch Report';

    res.json({
      meta: {
        formCode,
        title,
        type: reportType,
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName:
          allCompanies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        minMinutes,
        missingType: missingTypeFilter,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: deptRows,
      shifts: shiftRows,
      rows,
      employeeSummaries,
      totals,
    });
  } catch (error: any) {
    console.error('[Attendance Exception Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Attendance Exception Report.' });
  }
});

// ==========================================
// 17. ATTENDANCE MACHINE SYNCHRONIZATION REPORT (HR-MSY-01)
// ==========================================
attendanceRouter.get('/reports/machine-sync', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultMonthRange();
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const deviceId = sanitizeUuid(req.query.deviceId);
    const statusParam = (sanitizeString(req.query.status, 'ALL') || 'ALL').toUpperCase();
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;

    const fromTs = new Date(`${fromDate}T00:00:00.000Z`);
    const toTs = new Date(`${toDate}T23:59:59.999Z`);

    const [allCompanies, devicesRows, locsRows] = await Promise.all([
      db
        .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
        .from(companies)
        .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
        .orderBy(asc(companies.companyName)),
      db
        .select({
          id: attendanceDevices.id,
          companyId: attendanceDevices.companyId,
          locationId: attendanceDevices.locationId,
          deviceCode: attendanceDevices.deviceCode,
          deviceName: attendanceDevices.deviceName,
          deviceIp: attendanceDevices.deviceIp,
          status: attendanceDevices.status,
          isActive: attendanceDevices.isActive,
          lastSyncAt: attendanceDevices.lastSyncAt,
          healthStatus: attendanceDevices.healthStatus,
        })
        .from(attendanceDevices)
        .where(targetCompId ? eq(attendanceDevices.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(attendanceDevices.deviceName)),
      db.select({ id: locations.id, locationName: locations.locationName }).from(locations),
    ]);

    const deviceMap = new Map(devicesRows.map((d) => [String(d.id).toLowerCase(), d]));
    const locMap = new Map(locsRows.map((l) => [String(l.id).toLowerCase(), l.locationName]));

    const conds: any[] = [gte(deviceSyncLogs.startTime, fromTs), lte(deviceSyncLogs.startTime, toTs)];
    if (targetCompId) conds.push(eq(deviceSyncLogs.companyId, targetCompId));
    if (deviceId) conds.push(eq(deviceSyncLogs.deviceId, deviceId));
    if (statusParam !== 'ALL') conds.push(eq(deviceSyncLogs.status, statusParam));

    const logs = await db
      .select()
      .from(deviceSyncLogs)
      .where(and(...conds))
      .orderBy(desc(deviceSyncLogs.startTime));

    const rowsRaw = logs.map((log, idx) => {
      const dev = log.deviceId ? deviceMap.get(String(log.deviceId).toLowerCase()) : undefined;
      const locName = dev?.locationId ? locMap.get(String(dev.locationId).toLowerCase()) || '—' : '—';
      const durationSec =
        log.startTime && log.endTime
          ? Math.max(0, Math.round((new Date(log.endTime).getTime() - new Date(log.startTime).getTime()) / 1000))
          : 0;
      return {
        srNo: idx + 1,
        id: log.id,
        deviceId: log.deviceId,
        deviceCode: dev?.deviceCode || '—',
        deviceName: dev?.deviceName || 'Deleted / Unknown Device',
        deviceIp: dev?.deviceIp || '—',
        locationName: locName,
        syncType: log.syncType,
        startTime: log.startTime ? new Date(log.startTime).toISOString() : '',
        endTime: log.endTime ? new Date(log.endTime).toISOString() : '',
        durationSec,
        recordsFetched: Number(log.recordsFetched || 0),
        recordsInserted: Number(log.recordsInserted || 0),
        duplicatesSkipped: Number(log.duplicatesSkipped || 0),
        unmatchedCount: Number(log.unmatchedCount || 0),
        status: log.status || 'UNKNOWN',
        errorMessage: log.errorMessage || '',
      };
    });

    const filteredRows = searchParam
      ? rowsRaw.filter(
          (r) =>
            r.deviceCode.toLowerCase().includes(searchParam) ||
            r.deviceName.toLowerCase().includes(searchParam) ||
            r.deviceIp.toLowerCase().includes(searchParam) ||
            r.locationName.toLowerCase().includes(searchParam) ||
            r.syncType.toLowerCase().includes(searchParam) ||
            r.errorMessage.toLowerCase().includes(searchParam)
        )
      : rowsRaw;

    const rows = filteredRows.map((r, idx) => ({ ...r, srNo: idx + 1 }));

    const summary = {
      totalDevices: devicesRows.length,
      activeDevices: devicesRows.filter((d) => d.isActive !== false && d.status !== 'INACTIVE').length,
      totalSyncRuns: rows.length,
      successRuns: rows.filter((r) => String(r.status).toUpperCase() === 'SUCCESS').length,
      partialRuns: rows.filter((r) => String(r.status).toUpperCase() === 'PARTIAL').length,
      failedRuns: rows.filter((r) => String(r.status).toUpperCase() === 'FAILED').length,
      totalFetched: rows.reduce((s, r) => s + r.recordsFetched, 0),
      totalInserted: rows.reduce((s, r) => s + r.recordsInserted, 0),
      totalDuplicates: rows.reduce((s, r) => s + r.duplicatesSkipped, 0),
      totalUnmatched: rows.reduce((s, r) => s + r.unmatchedCount, 0),
    };

    res.json({
      meta: {
        formCode: 'HR-MSY-01',
        title: 'Attendance Machine Synchronization Report',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName: allCompanies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      devices: devicesRows,
      rows,
      summary,
    });
  } catch (error: any) {
    console.error('[Machine Sync Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Attendance Machine Synchronization Report.' });
  }
});

// ==========================================
// 18. SHIFT CHANGE HISTORY REPORT (HR-SCH-01)
// ==========================================
attendanceRouter.get('/reports/shift-change-history', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultMonthRange();
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const departmentId = sanitizeUuid(req.query.departmentId);
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;

    const [allCompanies, allDepts, scopedDepts, shiftsRows, empRows, rosterRows, dailyRows] = await Promise.all([
      db
        .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
        .from(companies)
        .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
        .orderBy(asc(companies.companyName)),
      db.select({ id: departments.id, departmentName: departments.departmentName }).from(departments),
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({
          id: shifts.id,
          shiftCode: shifts.shiftCode,
          shiftName: shifts.shiftName,
          startTime: shifts.startTime,
          endTime: shifts.endTime,
        })
        .from(shifts),
      db
        .select({
          id: employees.id,
          employeeCode: employees.employeeId,
          fullName: employees.fullName,
          departmentId: employees.departmentId,
        })
        .from(employees)
        .where(targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`),
      db
        .select()
        .from(shiftRosters)
        .where(
          and(
            targetCompId ? eq(shiftRosters.companyId, targetCompId) : sql`TRUE`,
            sql`COALESCE(${shiftRosters.startDate}, ${shiftRosters.rosterDate}) <= ${toDate}`,
            sql`COALESCE(${shiftRosters.endDate}, ${shiftRosters.rosterDate}) >= ${fromDate}`
          )
        ),
      db
        .select({
          employeeId: dailyAttendance.employeeId,
          attendanceDate: dailyAttendance.attendanceDate,
          shiftId: dailyAttendance.shiftId,
          scheduledIn: dailyAttendance.scheduledIn,
          scheduledOut: dailyAttendance.scheduledOut,
          attendanceStatus: dailyAttendance.attendanceStatus,
        })
        .from(dailyAttendance)
        .where(
          and(
            targetCompId ? eq(dailyAttendance.companyId, targetCompId) : sql`TRUE`,
            gte(dailyAttendance.attendanceDate, fromDate),
            lte(dailyAttendance.attendanceDate, toDate)
          )
        ),
    ]);

    const deptMap = new Map(allDepts.map((d) => [String(d.id).trim().toLowerCase(), d.departmentName]));
    const shiftMap = new Map(shiftsRows.map((s) => [String(s.id).trim().toLowerCase(), s]));
    const empMap = new Map(empRows.map((e) => [String(e.id).trim().toLowerCase(), e]));

    const observations: ShiftObservation[] = [];

    for (const r of rosterRows) {
      const emp = empMap.get(String(r.employeeId).trim().toLowerCase());
      if (!emp) continue;
      if (departmentId && String(emp.departmentId || '').toLowerCase() !== departmentId.toLowerCase()) continue;
      const sh = r.shiftId ? shiftMap.get(String(r.shiftId).trim().toLowerCase()) : undefined;
      const effDate = String(r.startDate || r.rosterDate || '').slice(0, 10);
      if (!effDate) continue;
      observations.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode || '—',
        employeeName: emp.fullName || '—',
        departmentName: (emp.departmentId && deptMap.get(String(emp.departmentId).trim().toLowerCase())) || 'Unassigned',
        shiftId: r.shiftId,
        shiftName: sh?.shiftName || (r.isWeeklyOff ? 'Weekly Off' : r.isHoliday ? 'Holiday' : 'Assigned Shift'),
        shiftCode: sh?.shiftCode || '',
        shiftTiming: sh?.startTime && sh?.endTime ? `${sh.startTime} - ${sh.endTime}` : '—',
        effectiveDate: effDate,
        endDate: r.endDate ? String(r.endDate).slice(0, 10) : effDate,
        source: 'ROSTER',
        status: r.status || 'APPROVED',
        remarks: r.remarks || '',
      });
    }

    for (const d of dailyRows) {
      if (!d.shiftId) continue;
      const emp = empMap.get(String(d.employeeId).trim().toLowerCase());
      if (!emp) continue;
      if (departmentId && String(emp.departmentId || '').toLowerCase() !== departmentId.toLowerCase()) continue;
      const sh = shiftMap.get(String(d.shiftId).trim().toLowerCase());
      const effDate = String(d.attendanceDate || '').slice(0, 10);
      if (!effDate) continue;
      observations.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode || '—',
        employeeName: emp.fullName || '—',
        departmentName: (emp.departmentId && deptMap.get(String(emp.departmentId).trim().toLowerCase())) || 'Unassigned',
        shiftId: d.shiftId,
        shiftName: sh?.shiftName || 'Shift',
        shiftCode: sh?.shiftCode || '',
        shiftTiming:
          d.scheduledIn && d.scheduledOut
            ? `${d.scheduledIn} - ${d.scheduledOut}`
            : sh?.startTime && sh?.endTime
            ? `${sh.startTime} - ${sh.endTime}`
            : '—',
        effectiveDate: effDate,
        source: 'DAILY_ATTENDANCE',
        status: 'APPLIED',
        remarks: d.attendanceStatus || '',
      });
    }

    const detected = detectShiftChanges(observations);
    const filtered = searchParam
      ? detected.filter(
          (r) =>
            r.employeeCode.toLowerCase().includes(searchParam) ||
            r.employeeName.toLowerCase().includes(searchParam) ||
            r.departmentName.toLowerCase().includes(searchParam) ||
            r.previousShift.toLowerCase().includes(searchParam) ||
            r.newShift.toLowerCase().includes(searchParam)
        )
      : detected;
    const rows = filtered.map((r, idx) => ({ ...r, srNo: idx + 1 }));

    const uniqueEmployees = new Set(rows.map((r) => r.employeeId)).size;
    const summary = {
      totalChanges: rows.length,
      uniqueEmployees,
      rosterChanges: rows.filter((r) => r.source.toLowerCase().includes('roster')).length,
      attendanceObservedChanges: rows.filter((r) => r.source.toLowerCase().includes('attendance')).length,
    };

    res.json({
      meta: {
        formCode: 'HR-SCH-01',
        title: 'Shift Change History',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName: allCompanies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: scopedDepts,
      rows,
      summary,
    });
  } catch (error: any) {
    console.error('[Shift Change History Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Shift Change History report.' });
  }
});

// ==========================================
// 19. SHIFT ASSIGNMENT REGISTER (HR-SAR-01)
// ==========================================
attendanceRouter.get('/reports/shift-assignment-register', async (req: AuthRequest, res) => {
  try {
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const departmentId = sanitizeUuid(req.query.departmentId);
    const shiftId = sanitizeUuid(req.query.shiftId);
    const employmentStatus = (sanitizeString(req.query.employmentStatus, 'ACTIVE_ONLY') || 'ACTIVE_ONLY').toUpperCase();
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;

    const empConds: any[] = [];
    if (targetCompId) empConds.push(eq(employees.companyId, targetCompId));
    if (departmentId) empConds.push(eq(employees.departmentId, departmentId));
    if (shiftId) empConds.push(eq(employees.shiftId, shiftId));
    if (employmentStatus === 'ACTIVE_ONLY') {
      empConds.push(eq(employees.status, 'ACTIVE'));
    } else if (employmentStatus !== 'ALL') {
      empConds.push(eq(employees.employmentStatus, employmentStatus));
    }

    const [allCompanies, allDepts, scopedDepts, desigRows, locRows, shiftsRows, empRows, attSettings] =
      await Promise.all([
        db
          .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
          .from(companies)
          .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
          .orderBy(asc(companies.companyName)),
        db.select({ id: departments.id, departmentName: departments.departmentName }).from(departments),
        db
          .select({ id: departments.id, departmentName: departments.departmentName })
          .from(departments)
          .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
          .orderBy(asc(departments.departmentName)),
        db.select({ id: designations.id, designationName: designations.designationName }).from(designations),
        db.select({ id: locations.id, locationName: locations.locationName }).from(locations),
        db
          .select({
            id: shifts.id,
            shiftCode: shifts.shiftCode,
            shiftName: shifts.shiftName,
            startTime: shifts.startTime,
            endTime: shifts.endTime,
            graceMinutes: shifts.graceMinutes,
            workingMinutes: shifts.workingMinutes,
            isOvernight: shifts.isOvernight,
            weeklyOffDays: shifts.weeklyOffDays,
          })
          .from(shifts)
          .where(targetCompId ? eq(shifts.companyId, targetCompId) : sql`TRUE`)
          .orderBy(asc(shifts.shiftName)),
        db
          .select({
            id: employees.id,
            employeeCode: employees.employeeId,
            fullName: employees.fullName,
            departmentId: employees.departmentId,
            designationId: employees.designationId,
            locationId: employees.locationId,
            shiftId: employees.shiftId,
            employmentStatus: employees.employmentStatus,
            status: employees.status,
          })
          .from(employees)
          .where(empConds.length > 0 ? and(...empConds) : sql`TRUE`)
          .orderBy(asc(employees.employeeId)),
        db.select().from(employeeAttendanceSettings),
      ]);

    const deptMap = new Map(allDepts.map((d) => [String(d.id).trim().toLowerCase(), d.departmentName]));
    const desigMap = new Map(desigRows.map((d) => [String(d.id).trim().toLowerCase(), d.designationName]));
    const locMap = new Map(locRows.map((l) => [String(l.id).trim().toLowerCase(), l.locationName]));
    const shiftMap = new Map(shiftsRows.map((s) => [String(s.id).trim().toLowerCase(), s]));
    const settingMap = new Map(attSettings.map((s) => [String(s.employeeId).trim().toLowerCase(), s]));

    const rowsRaw = empRows.map((emp, idx) => {
      const sh = emp.shiftId ? shiftMap.get(String(emp.shiftId).trim().toLowerCase()) : undefined;
      const att = settingMap.get(String(emp.id).trim().toLowerCase());
      let offLabel = 'Sunday';
      if (sh?.weeklyOffDays) {
        const parsed = parseWeeklyOffDays(sh.weeklyOffDays);
        if (parsed.length > 0) offLabel = parsed.join(', ');
      }
      return {
        srNo: idx + 1,
        employeeId: emp.id,
        employeeCode: emp.employeeCode || '—',
        employeeName: emp.fullName || '—',
        departmentName: (emp.departmentId && deptMap.get(String(emp.departmentId).trim().toLowerCase())) || 'Unassigned',
        designationName: (emp.designationId && desigMap.get(String(emp.designationId).trim().toLowerCase())) || '—',
        locationName: (emp.locationId && locMap.get(String(emp.locationId).trim().toLowerCase())) || '—',
        shiftId: sh?.id || null,
        shiftCode: sh?.shiftCode || '—',
        shiftName: sh?.shiftName || 'Unassigned',
        timing: sh?.startTime && sh?.endTime ? `${sh.startTime} - ${sh.endTime}` : '—',
        workingHours:
          sh?.workingMinutes != null ? Number((Number(sh.workingMinutes) / 60).toFixed(2)) : 0,
        graceMinutes: sh?.graceMinutes ?? 0,
        isOvernight: Boolean(sh?.isOvernight),
        weeklyOffDays: offLabel,
        biometricId: att?.attendanceMachineId || '—',
        overtimeEligible: att?.isOvertimeEligible ? 'Yes' : 'No',
        employmentStatus: emp.employmentStatus || emp.status || 'ACTIVE',
      };
    });

    const filtered = searchParam
      ? rowsRaw.filter(
          (r) =>
            r.employeeCode.toLowerCase().includes(searchParam) ||
            r.employeeName.toLowerCase().includes(searchParam) ||
            r.departmentName.toLowerCase().includes(searchParam) ||
            r.shiftName.toLowerCase().includes(searchParam) ||
            r.biometricId.toLowerCase().includes(searchParam)
        )
      : rowsRaw;

    const rows = filtered.map((r, idx) => ({ ...r, srNo: idx + 1 }));
    const assignedCount = rows.filter((r) => Boolean(r.shiftId)).length;
    const summary = {
      totalEmployees: rows.length,
      assignedCount,
      unassignedCount: rows.length - assignedCount,
      overnightCount: rows.filter((r) => r.isOvernight).length,
      uniqueShifts: new Set(rows.map((r) => r.shiftId).filter(Boolean)).size,
    };

    res.json({
      meta: {
        formCode: 'HR-SAR-01',
        title: 'Shift Assignment Register',
        companyId: targetCompId || null,
        companyName: allCompanies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        employmentStatus,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: scopedDepts,
      shifts: shiftsRows,
      rows,
      summary,
    });
  } catch (error: any) {
    console.error('[Shift Assignment Register Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Shift Assignment Register.' });
  }
});

// ==========================================
// WEEKLY OFF SWAPS (PAIRED REST-DAY SUBSTITUTIONS — IMMEDIATE HR APPLY)
// ==========================================

let weeklyOffSwapsTableEnsured = false;

async function ensureWeeklyOffSwapsTable(): Promise<void> {
  if (weeklyOffSwapsTableEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS weekly_off_swaps (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        batch_id uuid NOT NULL,
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        original_off_date date NOT NULL,
        substitute_off_date date NOT NULL,
        shift_id uuid REFERENCES shifts(id) ON DELETE SET NULL,
        reason_type varchar(40) NOT NULL DEFAULT 'OTHER',
        reason text,
        status varchar(20) NOT NULL DEFAULT 'ACTIVE',
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        updated_at timestamp with time zone NOT NULL DEFAULT now(),
        created_by uuid REFERENCES users(id),
        cancelled_at timestamp with time zone,
        cancelled_by uuid REFERENCES users(id),
        cancel_reason text
      );
      CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_emp_orig ON weekly_off_swaps(employee_id, original_off_date);
      CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_emp_sub ON weekly_off_swaps(employee_id, substitute_off_date);
      CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_batch ON weekly_off_swaps(batch_id);
      CREATE INDEX IF NOT EXISTS idx_weekly_off_swaps_company_status ON weekly_off_swaps(company_id, status);
    `);
    weeklyOffSwapsTableEnsured = true;
  } catch (err) {
    console.warn('[Weekly Off Swaps] Table auto-create skipped or deferred:', err);
  }
}

async function resolveScopedEmployeesForSwap(params: {
  companyId: string;
  scopeType: string;
  departmentId?: string;
  shiftId?: string;
  locationId?: string;
  employeeIds?: string[];
  originalOffDate: string;
}) {
  const empConditions: any[] = [
    eq(employees.companyId, params.companyId),
    or(
      eq(employees.status, 'ACTIVE'),
      inArray(employees.employmentStatus, ['ACTIVE', 'PROBATION', 'CONFIRMED', 'NOTICE_PERIOD'])
    ),
  ];

  if (params.scopeType === 'DEPARTMENT' && params.departmentId) {
    empConditions.push(eq(employees.departmentId, params.departmentId));
  } else if (params.scopeType === 'LOCATION' && params.locationId) {
    empConditions.push(eq(employees.locationId, params.locationId));
  } else if (params.scopeType === 'EMPLOYEES' && Array.isArray(params.employeeIds) && params.employeeIds.length > 0) {
    empConditions.push(inArray(employees.id, params.employeeIds));
  }

  const candidateRows = await db
    .select({
      id: employees.id,
      employeeCode: employees.employeeId,
      fullName: employees.fullName,
      departmentId: employees.departmentId,
      locationId: employees.locationId,
      shiftId: employees.shiftId,
      departmentName: departments.departmentName,
    })
    .from(employees)
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .where(and(...empConditions))
    .orderBy(asc(employees.employeeId));

  // Resolve effective shift on originalOffDate from active roster or employee master shift
  const allShifts = await db.select().from(shifts);
  const shiftMap = new Map(allShifts.map((s) => [s.id, s]));

  if (candidateRows.length === 0) return [];

  const empIds = candidateRows.map((e) => e.id);
  const rosterRows = await db
    .select({
      employeeId: shiftRosters.employeeId,
      shiftId: shiftRosters.shiftId,
      startDate: shiftRosters.startDate,
      createdAt: shiftRosters.createdAt,
    })
    .from(shiftRosters)
    .where(
      and(
        inArray(shiftRosters.employeeId, empIds),
        ne(shiftRosters.status, 'CANCELLED'),
        or(
          and(
            sql`${shiftRosters.startDate} <= ${params.originalOffDate}`,
            or(sql`${shiftRosters.endDate} >= ${params.originalOffDate}`, isNull(shiftRosters.endDate))
          ),
          eq(shiftRosters.rosterDate, params.originalOffDate)
        )
      )
    )
    .orderBy(desc(shiftRosters.startDate), desc(shiftRosters.createdAt));

  const effectiveShiftByEmp = new Map<string, string | null>();
  for (const r of rosterRows) {
    if (!effectiveShiftByEmp.has(r.employeeId) && r.shiftId) {
      effectiveShiftByEmp.set(r.employeeId, r.shiftId);
    }
  }

  let mapped = candidateRows.map((e) => {
    const effShiftId = effectiveShiftByEmp.get(e.id) || e.shiftId || null;
    const shiftObj = effShiftId ? shiftMap.get(effShiftId) : null;
    return {
      ...e,
      effectiveShiftId: effShiftId,
      shiftName: shiftObj?.shiftName || 'Unassigned Shift',
    };
  });

  if (params.scopeType === 'SHIFT' && params.shiftId) {
    mapped = mapped.filter((e) => e.effectiveShiftId === params.shiftId);
  }

  return mapped;
}

attendanceRouter.get('/weekly-off-swaps', async (req: AuthRequest, res) => {
  try {
    await ensureWeeklyOffSwapsTable();

    const { companyId, departmentId, reasonType, status, fromDate, toDate, search } = req.query;
    const conditions: any[] = [];
    if (companyId && companyId !== 'ALL') {
      conditions.push(eq(weeklyOffSwaps.companyId, String(companyId)));
    }
    if (reasonType && reasonType !== 'ALL') {
      conditions.push(eq(weeklyOffSwaps.reasonType, String(reasonType)));
    }
    if (status && status !== 'ALL') {
      conditions.push(eq(weeklyOffSwaps.status, String(status)));
    }
    if (fromDate && isValidIsoDateString(String(fromDate))) {
      conditions.push(
        or(
          gte(weeklyOffSwaps.originalOffDate, String(fromDate)),
          gte(weeklyOffSwaps.substituteOffDate, String(fromDate))
        )
      );
    }
    if (toDate && isValidIsoDateString(String(toDate))) {
      conditions.push(
        or(
          lte(weeklyOffSwaps.originalOffDate, String(toDate)),
          lte(weeklyOffSwaps.substituteOffDate, String(toDate))
        )
      );
    }

    const rawRows = await db
      .select({
        id: weeklyOffSwaps.id,
        batchId: weeklyOffSwaps.batchId,
        companyId: weeklyOffSwaps.companyId,
        employeeId: weeklyOffSwaps.employeeId,
        originalOffDate: weeklyOffSwaps.originalOffDate,
        substituteOffDate: weeklyOffSwaps.substituteOffDate,
        shiftId: weeklyOffSwaps.shiftId,
        reasonType: weeklyOffSwaps.reasonType,
        reason: weeklyOffSwaps.reason,
        status: weeklyOffSwaps.status,
        createdAt: weeklyOffSwaps.createdAt,
        createdBy: weeklyOffSwaps.createdBy,
        cancelledAt: weeklyOffSwaps.cancelledAt,
        cancelReason: weeklyOffSwaps.cancelReason,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        shiftName: shifts.shiftName,
        createdByFirstName: users.firstName,
        createdByLastName: users.lastName,
        createdByEmail: users.email,
      })
      .from(weeklyOffSwaps)
      .leftJoin(employees, eq(weeklyOffSwaps.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(shifts, eq(weeklyOffSwaps.shiftId, shifts.id))
      .leftJoin(users, eq(weeklyOffSwaps.createdBy, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(weeklyOffSwaps.createdAt), asc(employees.employeeId));

    let rows = rawRows.map((r) => ({
      id: r.id,
      batchId: r.batchId,
      companyId: r.companyId,
      employeeId: r.employeeId,
      employeeCode: r.employeeCode || '',
      employeeName: r.employeeName || 'Unknown',
      departmentId: r.departmentId || null,
      departmentName: r.departmentName || 'Unassigned',
      originalOffDate: String(r.originalOffDate).slice(0, 10),
      substituteOffDate: String(r.substituteOffDate).slice(0, 10),
      shiftId: r.shiftId || null,
      shiftName: r.shiftName || null,
      reasonType: r.reasonType,
      reasonLabel: getSwapReasonLabel(r.reasonType),
      reason: r.reason || null,
      status: r.status,
      createdAt: r.createdAt,
      cancelledAt: r.cancelledAt,
      cancelReason: r.cancelReason || null,
      createdByName:
        [r.createdByFirstName, r.createdByLastName].filter(Boolean).join(' ').trim() ||
        r.createdByEmail ||
        'System',
    }));

    if (departmentId && departmentId !== 'ALL') {
      rows = rows.filter((r) => r.departmentId === String(departmentId));
    }

    if (search && String(search).trim()) {
      const q = String(search).toLowerCase().trim();
      rows = rows.filter(
        (r) =>
          r.employeeCode.toLowerCase().includes(q) ||
          r.employeeName.toLowerCase().includes(q) ||
          r.departmentName.toLowerCase().includes(q) ||
          r.reasonLabel.toLowerCase().includes(q) ||
          (r.reason || '').toLowerCase().includes(q) ||
          r.batchId.toLowerCase().includes(q)
      );
    }

    const batchCounts = new Map<string, number>();
    for (const r of rows) {
      if (r.status === 'ACTIVE') {
        batchCounts.set(r.batchId, (batchCounts.get(r.batchId) || 0) + 1);
      }
    }

    const enriched = rows.map((r) => ({
      ...r,
      activeBatchCount: batchCounts.get(r.batchId) || 0,
    }));

    const currentYearMonth = new Date().toISOString().slice(0, 7);
    const summary = computeSwapSummaryStats(enriched, currentYearMonth);

    res.json({ rows: enriched, summary });
  } catch (error: any) {
    console.error('[Weekly Off Swaps List Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to load weekly off swaps.' });
  }
});

attendanceRouter.post('/weekly-off-swaps/preview', async (req: AuthRequest, res) => {
  try {
    await ensureWeeklyOffSwapsTable();

    const {
      companyId,
      scopeType = 'ALL',
      departmentId,
      shiftId,
      locationId,
      employeeIds,
      originalOffDate,
      substituteOffDate,
    } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: 'Company is required.' });
    }
    const pairCheck = validateSwapDatePair(String(originalOffDate || ''), String(substituteOffDate || ''));
    if (!pairCheck.valid) {
      return res.status(400).json({ error: pairCheck.error });
    }

    const candidates = await resolveScopedEmployeesForSwap({
      companyId: String(companyId),
      scopeType: String(scopeType),
      departmentId: departmentId ? String(departmentId) : undefined,
      shiftId: shiftId ? String(shiftId) : undefined,
      locationId: locationId ? String(locationId) : undefined,
      employeeIds: Array.isArray(employeeIds) ? employeeIds.map(String) : undefined,
      originalOffDate: String(originalOffDate),
    });

    if (candidates.length === 0) {
      return res.json({
        employees: [],
        summary: { total: 0, ready: 0, warnings: 0, blocking: 0 },
      });
    }

    const empIds = candidates.map((c) => c.id);

    // Load locked periods covering either date
    const closedPeriods = await db
      .select({ startDate: attendancePeriods.startDate, endDate: attendancePeriods.endDate })
      .from(attendancePeriods)
      .where(
        and(
          eq(attendancePeriods.companyId, String(companyId)),
          inArray(attendancePeriods.status, ['CLOSED', 'LOCKED', 'PROCESSED_FOR_PAYROLL'])
        )
      );
    const isOrigLocked = closedPeriods.some(
      (p) => String(p.startDate).slice(0, 10) <= originalOffDate && String(p.endDate).slice(0, 10) >= originalOffDate
    );
    const isSubLocked = closedPeriods.some(
      (p) => String(p.startDate).slice(0, 10) <= substituteOffDate && String(p.endDate).slice(0, 10) >= substituteOffDate
    );

    // Load holidays on either date
    const holidayRows = await db
      .select({ holidayDate: holidays.holidayDate })
      .from(holidays)
      .leftJoin(workCalendars, eq(holidays.calendarId, workCalendars.id))
      .where(
        and(
          inArray(holidays.holidayDate, [originalOffDate, substituteOffDate]),
          or(
            eq(workCalendars.companyId, String(companyId)),
            isNull(workCalendars.companyId),
            isNull(holidays.calendarId)
          )
        )
      );
    const holidaySet = new Set(holidayRows.map((h) => String(h.holidayDate).slice(0, 10)));

    // Load approved leaves on either date
    const leaveRows = await db
      .select({
        employeeId: leaveApplications.employeeId,
        leaveDate: leaveApplicationDays.leaveDate,
      })
      .from(leaveApplicationDays)
      .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
      .where(
        and(
          inArray(leaveApplications.employeeId, empIds),
          inArray(leaveApplicationDays.leaveDate, [originalOffDate, substituteOffDate]),
          eq(leaveApplications.status, 'APPROVED')
        )
      );
    const leaveSet = new Set(
      leaveRows.map((l) => `${l.employeeId}_${String(l.leaveDate).slice(0, 10)}`)
    );

    // Load existing ACTIVE swaps touching either date
    const swapRows = await db
      .select({
        employeeId: weeklyOffSwaps.employeeId,
        originalOffDate: weeklyOffSwaps.originalOffDate,
        substituteOffDate: weeklyOffSwaps.substituteOffDate,
      })
      .from(weeklyOffSwaps)
      .where(
        and(
          inArray(weeklyOffSwaps.employeeId, empIds),
          eq(weeklyOffSwaps.status, 'ACTIVE'),
          or(
            eq(weeklyOffSwaps.originalOffDate, originalOffDate),
            eq(weeklyOffSwaps.substituteOffDate, originalOffDate),
            eq(weeklyOffSwaps.originalOffDate, substituteOffDate),
            eq(weeklyOffSwaps.substituteOffDate, substituteOffDate)
          )
        )
      );
    const existingSwapSet = new Set<string>();
    for (const s of swapRows) {
      existingSwapSet.add(`${s.employeeId}_${String(s.originalOffDate).slice(0, 10)}`);
      existingSwapSet.add(`${s.employeeId}_${String(s.substituteOffDate).slice(0, 10)}`);
    }

    const previewItems = [];
    for (const emp of candidates) {
      const [origRes, subRes] = await Promise.all([
        resolveEmployeeWeeklyOff(emp.id, originalOffDate, emp.effectiveShiftId, String(companyId)),
        resolveEmployeeWeeklyOff(emp.id, substituteOffDate, emp.effectiveShiftId, String(companyId)),
      ]);

      const check = classifySwapConflicts({
        originalOffDate,
        substituteOffDate,
        isOriginalScheduledOff: origRes.isWeeklyOff,
        isSubstituteScheduledOff: subRes.isWeeklyOff,
        hasLeaveOnOriginal: leaveSet.has(`${emp.id}_${originalOffDate}`),
        hasLeaveOnSubstitute: leaveSet.has(`${emp.id}_${substituteOffDate}`),
        hasHolidayOnOriginal: holidaySet.has(originalOffDate),
        hasHolidayOnSubstitute: holidaySet.has(substituteOffDate),
        hasExistingSwapOnOriginal: existingSwapSet.has(`${emp.id}_${originalOffDate}`),
        hasExistingSwapOnSubstitute: existingSwapSet.has(`${emp.id}_${substituteOffDate}`),
        isOriginalLocked: isOrigLocked,
        isSubstituteLocked: isSubLocked,
      });

      previewItems.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        departmentName: emp.departmentName || 'Unassigned',
        shiftName: emp.shiftName,
        isOriginalScheduledOff: origRes.isWeeklyOff,
        isSubstituteScheduledOff: subRes.isWeeklyOff,
        ...check,
      });
    }

    const ready = previewItems.filter((p) => p.recommendedSelected).length;
    const warnings = previewItems.filter((p) => p.conflictLevel === 'WARNING').length;
    const blocking = previewItems.filter((p) => p.conflictLevel === 'BLOCKING').length;

    res.json({
      employees: previewItems,
      summary: { total: previewItems.length, ready, warnings, blocking },
    });
  } catch (error: any) {
    console.error('[Weekly Off Swaps Preview Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to preview weekly off swap.' });
  }
});

attendanceRouter.post('/weekly-off-swaps', async (req: AuthRequest, res) => {
  try {
    await ensureWeeklyOffSwapsTable();

    const {
      companyId,
      employeeIds,
      originalOffDate,
      substituteOffDate,
      shiftId,
      reasonType = 'OTHER',
      reason,
    } = req.body;

    if (!companyId) return res.status(400).json({ error: 'Company is required.' });
    const pairCheck = validateSwapDatePair(String(originalOffDate || ''), String(substituteOffDate || ''));
    if (!pairCheck.valid) return res.status(400).json({ error: pairCheck.error });

    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one employee to apply the swap.' });
    }

    const uniqueEmpIds = Array.from(new Set(employeeIds.map(String).filter(Boolean)));

    // Reject if period is locked on either date
    const closedPeriods = await db
      .select({ startDate: attendancePeriods.startDate, endDate: attendancePeriods.endDate })
      .from(attendancePeriods)
      .where(
        and(
          eq(attendancePeriods.companyId, String(companyId)),
          inArray(attendancePeriods.status, ['CLOSED', 'LOCKED', 'PROCESSED_FOR_PAYROLL'])
        )
      );
    const isLocked = closedPeriods.some(
      (p) =>
        (String(p.startDate).slice(0, 10) <= originalOffDate && String(p.endDate).slice(0, 10) >= originalOffDate) ||
        (String(p.startDate).slice(0, 10) <= substituteOffDate && String(p.endDate).slice(0, 10) >= substituteOffDate)
    );
    if (isLocked) {
      return res.status(409).json({
        error: 'One or both selected dates fall inside a closed or locked attendance period.',
      });
    }

    // Skip employees who already have an ACTIVE swap touching either date
    const existingSwaps = await db
      .select({ employeeId: weeklyOffSwaps.employeeId })
      .from(weeklyOffSwaps)
      .where(
        and(
          inArray(weeklyOffSwaps.employeeId, uniqueEmpIds),
          eq(weeklyOffSwaps.status, 'ACTIVE'),
          or(
            eq(weeklyOffSwaps.originalOffDate, originalOffDate),
            eq(weeklyOffSwaps.substituteOffDate, originalOffDate),
            eq(weeklyOffSwaps.originalOffDate, substituteOffDate),
            eq(weeklyOffSwaps.substituteOffDate, substituteOffDate)
          )
        )
      );
    const conflictedEmpIds = new Set(existingSwaps.map((s) => s.employeeId));
    const eligibleEmpIds = uniqueEmpIds.filter((id) => !conflictedEmpIds.has(id));

    if (eligibleEmpIds.length === 0) {
      return res.status(409).json({
        error: 'All selected employees already have an active weekly off swap on one of those dates.',
      });
    }

    const batchId = randomUUID();
    const userId = req.dbUser?.id || null;
    const valuesToInsert = eligibleEmpIds.map((empId) => ({
      batchId,
      companyId: String(companyId),
      employeeId: empId,
      originalOffDate: String(originalOffDate),
      substituteOffDate: String(substituteOffDate),
      shiftId: shiftId ? String(shiftId) : null,
      reasonType: String(reasonType || 'OTHER').toUpperCase(),
      reason: reason ? String(reason).trim() : null,
      status: 'ACTIVE',
      createdBy: userId,
    }));

    const inserted = await db.insert(weeklyOffSwaps).values(valuesToInsert).returning();

    // Recalculate both affected dates immediately for each employee
    let recalculated = 0;
    for (const empId of eligibleEmpIds) {
      try {
        await processEmployeeDailyAttendance(empId, String(originalOffDate), userId || undefined);
        await processEmployeeDailyAttendance(empId, String(substituteOffDate), userId || undefined);
        recalculated += 1;
      } catch (recalcErr) {
        console.warn(`[Weekly Off Swap] Recalc skipped for ${empId}:`, recalcErr);
      }
    }

    await logAudit({
      userId: userId || undefined,
      action: 'CREATE',
      module: 'ATTENDANCE',
      tableName: 'weekly_off_swaps',
      recordId: batchId,
      newState: {
        batchId,
        companyId,
        originalOffDate,
        substituteOffDate,
        shiftId: shiftId || null,
        reasonType,
        reason: reason || null,
        appliedCount: inserted.length,
        skippedCount: conflictedEmpIds.size,
      },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      success: true,
      batchId,
      appliedCount: inserted.length,
      skippedCount: conflictedEmpIds.size,
      recalculatedCount: recalculated,
      message: `Applied weekly off swap immediately for ${inserted.length} employee(s)${
        conflictedEmpIds.size > 0 ? ` (${conflictedEmpIds.size} skipped due to existing active swap)` : ''
      }.`,
    });
  } catch (error: any) {
    console.error('[Weekly Off Swaps Create Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to apply weekly off swap.' });
  }
});

attendanceRouter.post('/weekly-off-swaps/:id/cancel', async (req: AuthRequest, res) => {
  try {
    await ensureWeeklyOffSwapsTable();
    const { id } = req.params;
    const cancelReason = req.body?.cancelReason ? String(req.body.cancelReason).trim() : null;
    const userId = req.dbUser?.id || null;

    const [existing] = await db
      .select()
      .from(weeklyOffSwaps)
      .where(eq(weeklyOffSwaps.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Weekly off swap record not found.' });
    }
    if (existing.status === 'CANCELLED') {
      return res.status(409).json({ error: 'This weekly off swap is already cancelled.' });
    }

    const [updated] = await db
      .update(weeklyOffSwaps)
      .set({
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelledBy: userId,
        cancelReason: cancelReason || 'Cancelled by HR/Admin',
        updatedAt: new Date(),
      })
      .where(eq(weeklyOffSwaps.id, id))
      .returning();

    try {
      await processEmployeeDailyAttendance(existing.employeeId, String(existing.originalOffDate).slice(0, 10), userId || undefined);
      await processEmployeeDailyAttendance(existing.employeeId, String(existing.substituteOffDate).slice(0, 10), userId || undefined);
    } catch (recalcErr) {
      console.warn('[Weekly Off Swap Cancel] Recalc warning:', recalcErr);
    }

    await logAudit({
      userId: userId || undefined,
      action: 'CANCEL',
      module: 'ATTENDANCE',
      tableName: 'weekly_off_swaps',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, record: updated, message: 'Swap cancelled and both dates restored.' });
  } catch (error: any) {
    console.error('[Weekly Off Swap Cancel Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to cancel weekly off swap.' });
  }
});

attendanceRouter.post('/weekly-off-swaps/batch/:batchId/cancel', async (req: AuthRequest, res) => {
  try {
    await ensureWeeklyOffSwapsTable();
    const { batchId } = req.params;
    const cancelReason = req.body?.cancelReason ? String(req.body.cancelReason).trim() : null;
    const userId = req.dbUser?.id || null;

    const activeRows = await db
      .select()
      .from(weeklyOffSwaps)
      .where(and(eq(weeklyOffSwaps.batchId, batchId), eq(weeklyOffSwaps.status, 'ACTIVE')));

    if (activeRows.length === 0) {
      return res.status(404).json({ error: 'No active swaps found for this batch.' });
    }

    await db
      .update(weeklyOffSwaps)
      .set({
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelledBy: userId,
        cancelReason: cancelReason || 'Batch cancelled by HR/Admin',
        updatedAt: new Date(),
      })
      .where(and(eq(weeklyOffSwaps.batchId, batchId), eq(weeklyOffSwaps.status, 'ACTIVE')));

    let recalculated = 0;
    for (const row of activeRows) {
      try {
        await processEmployeeDailyAttendance(row.employeeId, String(row.originalOffDate).slice(0, 10), userId || undefined);
        await processEmployeeDailyAttendance(row.employeeId, String(row.substituteOffDate).slice(0, 10), userId || undefined);
        recalculated += 1;
      } catch (recalcErr) {
        console.warn(`[Weekly Off Swap Batch Cancel] Recalc warning for ${row.employeeId}:`, recalcErr);
      }
    }

    await logAudit({
      userId: userId || undefined,
      action: 'CANCEL',
      module: 'ATTENDANCE',
      tableName: 'weekly_off_swaps',
      recordId: batchId,
      newState: { batchId, cancelledCount: activeRows.length, cancelReason: cancelReason || 'Batch cancelled by HR/Admin' },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      cancelledCount: activeRows.length,
      recalculatedCount: recalculated,
      message: `Cancelled ${activeRows.length} swap(s) in batch and restored original weekly offs.`,
    });
  } catch (error: any) {
    console.error('[Weekly Off Swap Batch Cancel Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to cancel swap batch.' });
  }
});
