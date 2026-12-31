import { Router } from 'express';
import { db } from '../db/index.ts';
import { isEmployeeProfileLocked } from '../utils/employeeProfileLock.ts';
import {
  leaveYears,
  leaveTypes,
  leavePolicies,
  leaveEntitlements,
  leaveTransactions,
  leaveAccruals,
  leaveApplications,
  leaveApplicationDays,
  leaveApprovalHistory,
  leaveAdjustments,
  leaveEncashments,
  employees,
  companies,
  locations,
  departments,
  designations,
  sections,
  holidays,
  weeklyOffRules,
  workCalendars,
  dailyAttendance,
  attendancePunches,
  users,
  approvalWorkflows,
  approvalLevels,
  systemSettings,
} from '../db/schema.ts';
import { eq, ne, and, desc, asc, sql, inArray, isNull, gte, lte, or } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import {
  validateLeaveOverlap,
  findDuplicateLeaveApplications,
  cleanupDuplicateLeaveApplications,
} from './services/leaveOverlapService.ts';
import {
  reconcileLeaveEntitlements,
  applyApprovedLeaveEffectsInTx,
  releasePendingLeaveHold,
} from './services/leaveBalanceService.ts';
import { computeEntitlementSummary } from '../utils/leaveBalanceCalculations.ts';
import { resolveEmployeeWeeklyOff, processEmployeeDailyAttendance } from './attendanceEngine.ts';
import { sanitizeDate, sanitizeString, sanitizeUuid } from './utils/sanitize.ts';
import {
  buildDepartmentLeaveSummaryReport,
  buildEmployeeLeaveHistoryReport,
  buildLeaveBalanceReport,
  buildLeaveTypeSummaryReport,
  buildMonthlyLeaveSummaryReport,
  normalizeDepartmentName,
  resolveLeaveReportEmployee,
  type LeaveApplicationDayInput,
} from '../utils/leaveReports.ts';
import {
  buildLeaveCalendarMatrix,
  detectConsecutiveLeaveStreaks,
  getMonthDays,
} from '../utils/operationsReports.ts';

// Mutual Exclusion: If attendance is marked, leave cannot be marked
export async function checkAttendanceConflict(
  employeeId: string,
  fromDate: string,
  toDate: string,
  isHalfDay: boolean = false
): Promise<{ hasConflict: boolean; conflictDates: string[]; message?: string }> {
  try {
    const records = await db
      .select()
      .from(dailyAttendance)
      .where(
        and(
          eq(dailyAttendance.employeeId, employeeId),
          gte(dailyAttendance.attendanceDate, fromDate),
          lte(dailyAttendance.attendanceDate, toDate)
        )
      );

    const punches = await db
      .select()
      .from(attendancePunches)
      .where(
        and(
          eq(attendancePunches.employeeId, employeeId),
          gte(attendancePunches.punchDate, fromDate),
          lte(attendancePunches.punchDate, toDate)
        )
      );

    const punchDates = new Set<string>(
      punches
        .map((p) => p.punchDate)
        .filter((d): d is string => typeof d === 'string' && d.length > 0)
    );
    const conflictDates: string[] = [];

    for (const rec of records) {
      const dStr = rec.attendanceDate;
      const hasPunches = punchDates.has(dStr);
      const hasActualIn = Boolean(rec.actualIn);
      const hasWorkedHours = Number(rec.workedHours || 0) > 0 || (rec.actualWorkMinutes || 0) > 0;
      const isMarkedPresent = ['PRESENT', 'LATE', 'HALF_DAY', 'OFF_DAY_WORKED', 'HOLIDAY_WORKED'].includes(
        rec.attendanceStatus
      );

      if (isHalfDay) {
        if (rec.attendanceStatus === 'ON_LEAVE' && rec.isLeave && !rec.isHalfDay) {
          conflictDates.push(`${dStr} (Full-day leave already marked)`);
        } else if (
          (rec.attendanceStatus === 'PRESENT' || rec.attendanceStatus === 'LATE') &&
          Number(rec.workedHours || 0) >= 6
        ) {
          conflictDates.push(`${dStr} (Full-day attendance marked: ${rec.workedHours} hrs)`);
        }
      } else {
        // Full day leave cannot be marked if attendance is already marked
        if (isMarkedPresent || hasActualIn || hasWorkedHours || hasPunches) {
          const statusLabel = rec.attendanceStatus ? `Status: ${rec.attendanceStatus}` : (hasPunches ? 'Punches recorded' : 'Attendance marked');
          conflictDates.push(`${dStr} (${statusLabel})`);
        }
      }
    }

    if (!isHalfDay) {
      const existingRecDates = new Set(records.map((r) => r.attendanceDate));
      for (const pDate of punchDates) {
        if (!existingRecDates.has(pDate) && !conflictDates.some((c) => c.startsWith(pDate))) {
          conflictDates.push(`${pDate} (Punches recorded)`);
        }
      }
    }

    if (conflictDates.length > 0) {
      return {
        hasConflict: true,
        conflictDates,
        message: `Cannot mark leave: Attendance is already marked on ${conflictDates.join(', ')}. As per standard HR rules, leave and attendance are mutually exclusive. Attendance must be regularized or cleared before marking leave.`,
      };
    }
  } catch (err) {
    console.warn('Error checking attendance conflict for leave:', err);
  }

  return { hasConflict: false, conflictDates: [] };
}

export type LeaveCycleType = 'CALENDAR_YEAR' | 'FISCAL_YEAR';

export const LEAVE_CYCLE_SETTING_KEY = 'LEAVE_YEAR_CYCLE';

export function normalizeLeaveCycleType(value?: string | null): LeaveCycleType {
  const upper = String(value || '').trim().toUpperCase();
  if (upper === 'FISCAL_YEAR' || upper === 'FISCAL' || upper === 'JUL_JUN' || upper === 'JULY_JUNE') {
    return 'FISCAL_YEAR';
  }
  return 'CALENDAR_YEAR';
}

export function computeLeaveYearBounds(cycleType: LeaveCycleType, referenceDate: Date = new Date()) {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;

  if (cycleType === 'FISCAL_YEAR') {
    const startYear = month >= 7 ? year : year - 1;
    const endYear = startYear + 1;
    return {
      cycleType: 'FISCAL_YEAR' as LeaveCycleType,
      yearCode: `FY-${startYear}-${String(endYear).slice(-2)}`,
      yearName: `Fiscal Year ${startYear}–${endYear} (Jul – Jun)`,
      startDate: `${startYear}-07-01`,
      endDate: `${endYear}-06-30`,
    };
  }

  return {
    cycleType: 'CALENDAR_YEAR' as LeaveCycleType,
    yearCode: `LY-${year}`,
    yearName: `Calendar Year ${year} (Jan – Dec)`,
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
  };
}

export function inferCycleTypeFromDates(startDate?: string | null): LeaveCycleType {
  if (!startDate) return 'CALENDAR_YEAR';
  const parts = String(startDate).split('-');
  if (parts.length >= 2 && Number(parts[1]) === 7) {
    return 'FISCAL_YEAR';
  }
  return 'CALENDAR_YEAR';
}

export function calculateRemainingMonthsInLeaveYear(
  joiningDateStr: string | null | undefined,
  startDateStr: string,
  endDateStr: string
): { totalMonths: number; remainingMonths: number } {
  const [sY, sM] = startDateStr.split('-').map(Number);
  const [eY, eM] = endDateStr.split('-').map(Number);
  const totalMonths = Math.max(1, (eY - sY) * 12 + (eM - sM) + 1);

  if (!joiningDateStr) {
    return { totalMonths, remainingMonths: totalMonths };
  }

  const cleanJoin = String(joiningDateStr).split('T')[0];
  if (cleanJoin <= startDateStr) {
    return { totalMonths, remainingMonths: totalMonths };
  }
  if (cleanJoin > endDateStr) {
    return { totalMonths, remainingMonths: 0 };
  }

  const [jY, jM] = cleanJoin.split('-').map(Number);
  const remaining = Math.min(totalMonths, Math.max(1, (eY - jY) * 12 + (eM - jM) + 1));
  return { totalMonths, remainingMonths: remaining };
}

export async function getCompanyLeaveCycle(companyId: string): Promise<LeaveCycleType> {
  if (!companyId) return 'CALENDAR_YEAR';
  const [setting] = await db
    .select()
    .from(systemSettings)
    .where(and(eq(systemSettings.companyId, companyId), eq(systemSettings.settingKey, LEAVE_CYCLE_SETTING_KEY)))
    .limit(1);

  if (setting?.settingValue) {
    return normalizeLeaveCycleType(setting.settingValue);
  }

  // Fallback: inspect active current open leave year if configured
  const [currentYear] = await db
    .select()
    .from(leaveYears)
    .where(and(eq(leaveYears.companyId, companyId), eq(leaveYears.status, 'OPEN')))
    .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
    .limit(1);

  if (currentYear) {
    return inferCycleTypeFromDates(currentYear.startDate);
  }

  return 'CALENDAR_YEAR';
}

export async function setCompanyLeaveCycle(
  companyId: string,
  cycleType: LeaveCycleType,
  userId?: string | null
): Promise<LeaveCycleType> {
  const normalized = normalizeLeaveCycleType(cycleType);
  const [existing] = await db
    .select()
    .from(systemSettings)
    .where(and(eq(systemSettings.companyId, companyId), eq(systemSettings.settingKey, LEAVE_CYCLE_SETTING_KEY)))
    .limit(1);

  if (existing) {
    await db
      .update(systemSettings)
      .set({
        settingValue: normalized,
        settingCategory: 'LEAVE',
        description: 'Company annual leave quota cycle (CALENDAR_YEAR = Jan-Dec, FISCAL_YEAR = Jul-Jun)',
        updatedAt: new Date(),
        updatedBy: userId || null,
      })
      .where(eq(systemSettings.id, existing.id));
  } else {
    await db.insert(systemSettings).values({
      companyId,
      settingCategory: 'LEAVE',
      settingKey: LEAVE_CYCLE_SETTING_KEY,
      settingValue: normalized,
      dataType: 'STRING',
      description: 'Company annual leave quota cycle (CALENDAR_YEAR = Jan-Dec, FISCAL_YEAR = Jul-Jun)',
      updatedBy: userId || null,
    });
  }

  return normalized;
}

export async function ensureLeaveYearForCycle(
  companyId: string,
  cycleType: LeaveCycleType,
  userId?: string | null,
  makeCurrent: boolean = true
) {
  const bounds = computeLeaveYearBounds(cycleType);

  const [existing] = await db
    .select()
    .from(leaveYears)
    .where(
      and(
        eq(leaveYears.companyId, companyId),
        or(
          eq(leaveYears.yearCode, bounds.yearCode),
          and(eq(leaveYears.startDate, bounds.startDate), eq(leaveYears.endDate, bounds.endDate))
        )
      )
    )
    .limit(1);

  if (existing) {
    if (makeCurrent && existing.status === 'OPEN' && !existing.isCurrent) {
      await db.update(leaveYears).set({ isCurrent: false }).where(eq(leaveYears.companyId, companyId));
      const [updated] = await db
        .update(leaveYears)
        .set({ isCurrent: true, updatedAt: new Date() })
        .where(eq(leaveYears.id, existing.id))
        .returning();
      return updated;
    }
    return existing;
  }

  if (makeCurrent) {
    await db.update(leaveYears).set({ isCurrent: false }).where(eq(leaveYears.companyId, companyId));
  }

  const [created] = await db
    .insert(leaveYears)
    .values({
      companyId,
      yearCode: bounds.yearCode,
      yearName: bounds.yearName,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      status: 'OPEN',
      isCurrent: makeCurrent,
      createdBy: userId || null,
    })
    .returning();

  return created;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseScopeCompanyId(rawCompanyId: unknown): { isValid: boolean; companyId: string | null } {
  if (rawCompanyId === undefined || rawCompanyId === null) {
    return { isValid: true, companyId: null };
  }
  const trimmed = String(rawCompanyId).trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL' || trimmed.toLowerCase() === 'null') {
    return { isValid: true, companyId: null };
  }
  if (!UUID_PATTERN.test(trimmed)) {
    return { isValid: false, companyId: null };
  }
  return { isValid: true, companyId: trimmed };
}

export const leaveRouter = Router();

// ==========================================
// 1. DASHBOARD & STATS
// ==========================================
leaveRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const departmentId = req.query.departmentId as string;
    const today = new Date().toISOString().split('T')[0];

    // Find active leave year
    let yearQuery = db.select().from(leaveYears).where(eq(leaveYears.status, 'OPEN'));
    if (companyId) {
      yearQuery = db.select().from(leaveYears).where(and(eq(leaveYears.companyId, companyId), eq(leaveYears.status, 'OPEN')));
    }
    const [activeYear] = await yearQuery.orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate)).limit(1);

    // Total employees
    let empCondition = eq(employees.status, 'ACTIVE');
    if (companyId) {
      empCondition = and(empCondition, eq(employees.companyId, companyId)) as any;
    }
    if (departmentId) {
      empCondition = and(empCondition, eq(employees.departmentId, departmentId)) as any;
    }
    const [empCount] = await db.select({ count: sql<number>`count(*)` }).from(employees).where(empCondition);

    // Today's approved leaves
    const onLeaveQuery = await db
      .select({ count: sql<number>`count(distinct ${leaveApplications.employeeId})` })
      .from(leaveApplications)
      .innerJoin(leaveApplicationDays, eq(leaveApplications.id, leaveApplicationDays.applicationId))
      .where(
        and(
          eq(leaveApplications.status, 'APPROVED'),
          eq(leaveApplicationDays.leaveDate, today),
          eq(leaveApplicationDays.isCounted, true)
        )
      );

    // Pending approvals
    const [pendingApps] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(eq(leaveApplications.status, 'PENDING_APPROVAL'));

    // Approved this month
    const currentMonthPrefix = today.substring(0, 7);
    const [approvedMonth] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(
        and(
          eq(leaveApplications.status, 'APPROVED'),
          sql`to_char(${leaveApplications.fromDate}, 'YYYY-MM') = ${currentMonthPrefix}`
        )
      );

    // Rejected this month
    const [rejectedMonth] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(
        and(
          eq(leaveApplications.status, 'REJECTED'),
          sql`to_char(${leaveApplications.createdAt}, 'YYYY-MM') = ${currentMonthPrefix}`
        )
      );

    // Pending cancellations
    const [pendingCancels] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(eq(leaveApplications.cancellationStatus, 'REQUESTED'));

    // Upcoming approved leaves in next 14 days
    const next14Days = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
    const [upcomingLeaves] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(
        and(
          eq(leaveApplications.status, 'APPROVED'),
          gte(leaveApplications.fromDate, today),
          lte(leaveApplications.fromDate, next14Days)
        )
      );

    // Low balances (< 2 days in closing balance of Annual/Casual)
    const [lowBalance] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.status, 'ACTIVE'),
          sql`CAST(${leaveEntitlements.closingBalance} AS NUMERIC) <= 2.0`
        )
      );

    // Pending encashments
    const [pendingEncashments] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveEncashments)
      .where(eq(leaveEncashments.status, 'PENDING'));

    // Pending adjustments
    const [pendingAdjustments] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveAdjustments)
      .where(eq(leaveAdjustments.status, 'PENDING'));

    const leaveCycleType = companyId ? await getCompanyLeaveCycle(companyId) : 'CALENDAR_YEAR';

    res.json({
      totalEmployees: Number(empCount?.count || 0),
      onLeaveToday: Number(onLeaveQuery[0]?.count || 0),
      pendingApprovals: Number(pendingApps?.count || 0),
      approvedThisMonth: Number(approvedMonth?.count || 0),
      rejectedThisMonth: Number(rejectedMonth?.count || 0),
      pendingCancellations: Number(pendingCancels?.count || 0),
      upcomingLeavesCount: Number(upcomingLeaves?.count || 0),
      lowBalanceCount: Number(lowBalance?.count || 0),
      pendingEncashments: Number(pendingEncashments?.count || 0),
      pendingAdjustments: Number(pendingAdjustments?.count || 0),
      leaveCycleType,
      activeLeaveYear: activeYear || null,
    });
  } catch (error: any) {
    console.error('Error fetching leave stats:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave stats' });
  }
});

// ==========================================
// 1B. LEAVE CYCLE & COMPANY SETTINGS
// ==========================================
leaveRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) {
      return res.json({
        leaveCycleType: 'CALENDAR_YEAR',
        recommendedYear: computeLeaveYearBounds('CALENDAR_YEAR'),
        activeYear: null,
      });
    }

    const leaveCycleType = await getCompanyLeaveCycle(companyId);
    const [activeYear] = await db
      .select()
      .from(leaveYears)
      .where(and(eq(leaveYears.companyId, companyId), eq(leaveYears.status, 'OPEN')))
      .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
      .limit(1);

    res.json({
      companyId,
      leaveCycleType,
      recommendedYear: computeLeaveYearBounds(leaveCycleType),
      activeYear: activeYear || null,
    });
  } catch (error: any) {
    console.error('Error fetching leave settings:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave settings' });
  }
});

leaveRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const { companyId, leaveCycleType, applyToActiveYear, applyToAllCompanies } = req.body;
    if (!companyId && !applyToAllCompanies) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const validUserId = req.dbUser?.id || null;
    const normalized = normalizeLeaveCycleType(leaveCycleType);

    if (applyToAllCompanies) {
      const allActiveCompanies = await db
        .select({ id: companies.id, companyName: companies.companyName })
        .from(companies)
        .where(eq(companies.status, 'ACTIVE'));

      const syncedCompanies: string[] = [];
      for (const comp of allActiveCompanies) {
        await setCompanyLeaveCycle(comp.id, normalized, validUserId);
        if (applyToActiveYear) {
          await ensureLeaveYearForCycle(comp.id, normalized, validUserId, true);
        }
        syncedCompanies.push(comp.companyName);
      }

      const activeYear = companyId
        ? await db
            .select()
            .from(leaveYears)
            .where(and(eq(leaveYears.companyId, companyId), eq(leaveYears.status, 'OPEN')))
            .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
            .limit(1)
            .then((r) => r[0] || null)
        : null;

      await logAudit({
        userId: req.dbUser?.id,
        action: 'UPDATE',
        module: 'Leave',
        tableName: 'system_settings',
        recordId: 'ALL_COMPANIES',
        newState: {
          leaveCycleType: normalized,
          applyToActiveYear: Boolean(applyToActiveYear),
          applyToAllCompanies: true,
          companyCount: syncedCompanies.length,
        },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      return res.json({
        success: true,
        companyId: companyId || null,
        appliedToAllCompanies: true,
        companyCount: syncedCompanies.length,
        leaveCycleType: normalized,
        recommendedYear: computeLeaveYearBounds(normalized),
        activeYear,
        message: `Applied ${normalized === 'FISCAL_YEAR' ? 'Fiscal Year (Jul – Jun)' : 'Calendar Year (Jan – Dec)'} leave quota basis${applyToActiveYear ? ' and active leave year' : ''} across all ${syncedCompanies.length} active company(ies).`,
      });
    }

    await setCompanyLeaveCycle(companyId, normalized, validUserId);

    let activeYear = null;
    if (applyToActiveYear) {
      activeYear = await ensureLeaveYearForCycle(companyId, normalized, validUserId, true);
    } else {
      const [found] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);
      activeYear = found || null;
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'system_settings',
      recordId: companyId,
      newState: { leaveCycleType: normalized, applyToActiveYear: Boolean(applyToActiveYear) },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      companyId,
      leaveCycleType: normalized,
      recommendedYear: computeLeaveYearBounds(normalized),
      activeYear,
      message:
        normalized === 'FISCAL_YEAR'
          ? 'Company leave quota basis set to Fiscal Year (July – June).'
          : 'Company leave quota basis set to Calendar Year (January – December).',
    });
  } catch (error: any) {
    console.error('Error saving leave settings:', error);
    res.status(500).json({ error: error.message || 'Failed to save leave settings' });
  }
});

// Cross-company Leave Standards stats & one-click Global Sharing
leaveRouter.get('/standards/stats', async (_req: AuthRequest, res) => {
  try {
    const [ltStats] = await db
      .select({
        total: sql<number>`count(*)`,
        shared: sql<number>`count(*) filter (where ${leaveTypes.companyId} is null)`,
      })
      .from(leaveTypes);

    const [lpStats] = await db
      .select({
        total: sql<number>`count(*)`,
        shared: sql<number>`count(*) filter (where ${leavePolicies.companyId} is null)`,
      })
      .from(leavePolicies);

    const activeComps = await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.status, 'ACTIVE'));

    const openYears = await db
      .select({ companyId: leaveYears.companyId })
      .from(leaveYears)
      .where(eq(leaveYears.status, 'OPEN'));
    const companiesWithYear = new Set(openYears.map((y) => y.companyId));

    res.json({
      leaveTypes: {
        total: Number(ltStats?.total || 0),
        shared: Number(ltStats?.shared || 0),
      },
      leavePolicies: {
        total: Number(lpStats?.total || 0),
        shared: Number(lpStats?.shared || 0),
      },
      companiesCount: activeComps.length,
      companiesWithOpenLeaveYear: activeComps.filter((c) => companiesWithYear.has(c.id)).length,
    });
  } catch (error: any) {
    console.error('Error fetching leave standards stats:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave standards stats' });
  }
});

leaveRouter.post('/standards/share-all', async (req: AuthRequest, res) => {
  try {
    const scope = parseScopeCompanyId(req.body?.sourceCompanyId ?? req.body?.companyId);
    if (!scope.isValid) {
      return res.status(400).json({ error: 'Valid source company UUID required' });
    }
    const sourceCompanyId = scope.companyId;
    const now = new Date();

    const result = await db.transaction(async (tx) => {
      // 1. Convert / merge company-bound Leave Types into Global Shared Standards (companyId = null)
      const allTypes = await tx
        .select()
        .from(leaveTypes)
        .orderBy(asc(leaveTypes.createdAt));

      const sharedTypeByCode = new Map<string, typeof allTypes[number]>();
      for (const t of allTypes) {
        if (t.companyId === null) {
          sharedTypeByCode.set(t.leaveCode.trim().toUpperCase(), t);
        }
      }

      let typesConverted = 0;
      let typesMerged = 0;
      const typesToProcess = allTypes.filter((t) =>
        sourceCompanyId ? t.companyId === sourceCompanyId : t.companyId !== null
      );

      for (const t of typesToProcess) {
        const codeKey = t.leaveCode.trim().toUpperCase();
        const existingShared = sharedTypeByCode.get(codeKey);
        if (!existingShared) {
          const [updated] = await tx
            .update(leaveTypes)
            .set({ companyId: null, leaveCode: codeKey, updatedAt: now })
            .where(eq(leaveTypes.id, t.id))
            .returning();
          if (updated) sharedTypeByCode.set(codeKey, updated);
          typesConverted++;
        } else if (existingShared.id !== t.id) {
          // Remap any downstream references safely before removing duplicate company-bound leave type
          await tx
            .update(leavePolicies)
            .set({ leaveTypeId: existingShared.id, updatedAt: now })
            .where(eq(leavePolicies.leaveTypeId, t.id));
          await tx
            .update(leaveTransactions)
            .set({ leaveTypeId: existingShared.id })
            .where(eq(leaveTransactions.leaveTypeId, t.id));
          await tx
            .update(leaveApplications)
            .set({ leaveTypeId: existingShared.id, updatedAt: now })
            .where(eq(leaveApplications.leaveTypeId, t.id));
          await tx
            .update(leaveAdjustments)
            .set({ leaveTypeId: existingShared.id })
            .where(eq(leaveAdjustments.leaveTypeId, t.id));
          await tx
            .update(leaveEncashments)
            .set({ leaveTypeId: existingShared.id })
            .where(eq(leaveEncashments.leaveTypeId, t.id));

          // Deduplicate leaveEntitlements by (employeeId, leaveYearId) before remapping leaveTypeId
          const oldEnts = await tx
            .select()
            .from(leaveEntitlements)
            .where(eq(leaveEntitlements.leaveTypeId, t.id));
          for (const oe of oldEnts) {
            const [targetEnt] = await tx
              .select({ id: leaveEntitlements.id })
              .from(leaveEntitlements)
              .where(
                and(
                  eq(leaveEntitlements.employeeId, oe.employeeId),
                  eq(leaveEntitlements.leaveTypeId, existingShared.id),
                  eq(leaveEntitlements.leaveYearId, oe.leaveYearId)
                )
              )
              .limit(1);
            if (!targetEnt) {
              await tx
                .update(leaveEntitlements)
                .set({ leaveTypeId: existingShared.id, updatedAt: now })
                .where(eq(leaveEntitlements.id, oe.id));
            } else {
              await tx.delete(leaveEntitlements).where(eq(leaveEntitlements.id, oe.id));
            }
          }

          await tx.delete(leaveTypes).where(eq(leaveTypes.id, t.id));
          typesMerged++;
        }
      }

      // 2. Convert / merge company-bound Leave Policies into Global Shared Standards (companyId = null)
      const allPolicies = await tx
        .select()
        .from(leavePolicies)
        .orderBy(asc(leavePolicies.createdAt));

      const sharedPolicyByCode = new Map<string, typeof allPolicies[number]>();
      for (const p of allPolicies) {
        if (p.companyId === null) {
          sharedPolicyByCode.set(p.policyCode.trim().toUpperCase(), p);
        }
      }

      let policiesConverted = 0;
      let policiesMerged = 0;
      const policiesToProcess = allPolicies.filter((p) =>
        sourceCompanyId ? p.companyId === sourceCompanyId : p.companyId !== null
      );

      for (const p of policiesToProcess) {
        const codeKey = p.policyCode.trim().toUpperCase();
        const existingShared = sharedPolicyByCode.get(codeKey);
        if (!existingShared) {
          // Ensure referenced leaveType is also shared so every company can use the shared policy
          const [lt] = await tx
            .select()
            .from(leaveTypes)
            .where(eq(leaveTypes.id, p.leaveTypeId))
            .limit(1);
          if (lt && lt.companyId !== null) {
            const ltCodeKey = lt.leaveCode.trim().toUpperCase();
            const matchedSharedLt = sharedTypeByCode.get(ltCodeKey);
            if (!matchedSharedLt) {
              const [promotedLt] = await tx
                .update(leaveTypes)
                .set({ companyId: null, leaveCode: ltCodeKey, updatedAt: now })
                .where(eq(leaveTypes.id, lt.id))
                .returning();
              if (promotedLt) {
                sharedTypeByCode.set(ltCodeKey, promotedLt);
                typesConverted++;
              }
            }
          }

          const [updated] = await tx
            .update(leavePolicies)
            .set({ companyId: null, locationId: null, departmentId: null, policyCode: codeKey, updatedAt: now })
            .where(eq(leavePolicies.id, p.id))
            .returning();
          if (updated) sharedPolicyByCode.set(codeKey, updated);
          policiesConverted++;
        } else if (existingShared.id !== p.id) {
          await tx
            .update(leaveEntitlements)
            .set({ leavePolicyId: existingShared.id, updatedAt: now })
            .where(eq(leaveEntitlements.leavePolicyId, p.id));
          await tx
            .update(leaveApplications)
            .set({ leavePolicyId: existingShared.id, updatedAt: now })
            .where(eq(leaveApplications.leavePolicyId, p.id));
          await tx.delete(leavePolicies).where(eq(leavePolicies.id, p.id));
          policiesMerged++;
        }
      }

      return { typesConverted, typesMerged, policiesConverted, policiesMerged };
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_policies',
      recordId: sourceCompanyId || 'ALL_COMPANIES',
      newState: result,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      ...result,
      message: `Shared Leave Standards active across all companies (${result.typesConverted} leave type(s) and ${result.policiesConverted} leave policy(ies) converted to Global Shared Standards).`,
    });
  } catch (error: any) {
    console.error('Error sharing leave standards:', error);
    res.status(500).json({ error: error.message || 'Failed to share leave standards across companies' });
  }
});

// ==========================================
// 2. LEAVE YEARS
// ==========================================
leaveRouter.get('/years', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select().from(leaveYears);
    if (companyId) {
      query = db.select().from(leaveYears).where(eq(leaveYears.companyId, companyId)) as any;
    }
    const years = await query.orderBy(desc(leaveYears.startDate));
    const leaveCycleType = companyId ? await getCompanyLeaveCycle(companyId) : 'CALENDAR_YEAR';
    res.json({ years, leaveCycleType });
  } catch (error: any) {
    console.error('Error fetching leave years:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave years' });
  }
});

leaveRouter.post('/years', async (req: AuthRequest, res) => {
  try {
    const { companyId, yearCode, yearName, startDate, endDate, isCurrent, leaveCycleType, updateCompanySetting, applyToAllCompanies } = req.body;
    const derivedBounds = leaveCycleType ? computeLeaveYearBounds(normalizeLeaveCycleType(leaveCycleType)) : null;
    const finalCode = (yearCode || derivedBounds?.yearCode || '').trim().toUpperCase();
    const finalName = (yearName || derivedBounds?.yearName || '').trim();
    const finalStart = startDate || derivedBounds?.startDate;
    const finalEnd = endDate || derivedBounds?.endDate;

    if ((!companyId && !applyToAllCompanies) || !finalCode || !finalName || !finalStart || !finalEnd) {
      return res.status(400).json({ error: 'Company, year code, year name, start date and end date are required' });
    }

    if (applyToAllCompanies) {
      const allActiveCompanies = await db
        .select({ id: companies.id, companyName: companies.companyName })
        .from(companies)
        .where(eq(companies.status, 'ACTIVE'));

      const syncedYears: any[] = [];
      let primaryYear: any = null;
      for (const comp of allActiveCompanies) {
        if (updateCompanySetting && leaveCycleType) {
          await setCompanyLeaveCycle(comp.id, leaveCycleType, req.dbUser?.id || null);
        }
        if (isCurrent) {
          await db.update(leaveYears).set({ isCurrent: false }).where(eq(leaveYears.companyId, comp.id));
        }

        const [existingYear] = await db
          .select()
          .from(leaveYears)
          .where(and(eq(leaveYears.companyId, comp.id), eq(leaveYears.yearCode, finalCode)))
          .limit(1);

        let yrRow: any;
        if (existingYear) {
          const [upd] = await db
            .update(leaveYears)
            .set({
              yearName: finalName,
              startDate: finalStart,
              endDate: finalEnd,
              isCurrent: isCurrent !== undefined ? Boolean(isCurrent) : existingYear.isCurrent,
              updatedAt: new Date(),
            })
            .where(eq(leaveYears.id, existingYear.id))
            .returning();
          yrRow = upd;
        } else {
          const [ins] = await db
            .insert(leaveYears)
            .values({
              companyId: comp.id,
              yearCode: finalCode,
              yearName: finalName,
              startDate: finalStart,
              endDate: finalEnd,
              status: 'OPEN',
              isCurrent: Boolean(isCurrent),
              createdBy: req.dbUser?.id || null,
            })
            .returning();
          yrRow = ins;
        }
        syncedYears.push(yrRow);
        if (comp.id === companyId) primaryYear = yrRow;
      }

      await logAudit({
        userId: req.dbUser?.id,
        action: 'CREATE',
        module: 'Leave',
        tableName: 'leave_years',
        recordId: 'ALL_COMPANIES',
        newState: { yearCode: finalCode, count: syncedYears.length },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      return res.status(201).json({
        year: primaryYear || syncedYears[0],
        syncedCount: syncedYears.length,
        message: `Leave year ${finalCode} applied across ${syncedYears.length} company(ies).`,
      });
    }

    if (updateCompanySetting && leaveCycleType) {
      await setCompanyLeaveCycle(companyId, leaveCycleType, req.dbUser?.id || null);
    }

    if (isCurrent) {
      await db.update(leaveYears).set({ isCurrent: false }).where(eq(leaveYears.companyId, companyId));
    }

    const [newYear] = await db
      .insert(leaveYears)
      .values({
        companyId,
        yearCode: finalCode,
        yearName: finalName,
        startDate: finalStart,
        endDate: finalEnd,
        status: 'OPEN',
        isCurrent: Boolean(isCurrent),
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_years',
      recordId: newYear.id,
      newState: newYear,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ year: newYear });
  } catch (error: any) {
    console.error('Error creating leave year:', error);
    res.status(500).json({ error: error.message || 'Failed to create leave year' });
  }
});

// Year-End Closing Engine
leaveRouter.post('/years/:id/close', async (req: AuthRequest, res) => {
  try {
    const yearId = req.params.id;
    const { closingRemarks, targetNewYearId } = req.body;

    const [year] = await db.select().from(leaveYears).where(eq(leaveYears.id, yearId));
    if (!year) {
      return res.status(404).json({ error: 'Leave year not found' });
    }
    if (year.status === 'CLOSED') {
      return res.status(400).json({ error: 'Leave year is already closed' });
    }

    // Fetch all active entitlements in this year
    const entitlements = await db
      .select({
        entitlement: leaveEntitlements,
        leaveType: leaveTypes,
        policy: leavePolicies,
      })
      .from(leaveEntitlements)
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .leftJoin(leavePolicies, eq(leaveEntitlements.leavePolicyId, leavePolicies.id))
      .where(eq(leaveEntitlements.leaveYearId, yearId));

    let processedCount = 0;
    let carriedForwardCount = 0;
    let expiredCount = 0;

    for (const item of entitlements) {
      const ent = item.entitlement;
      const lt = item.leaveType;
      const pol = item.policy;
      const closing = Number(ent.closingBalance || 0);

      if (closing > 0) {
        let carryForwardDays = 0;
        let expiredDays = 0;

        // Determine carry forward limit
        const allowCarryForward = pol ? pol.carryForwardRule !== 'NONE' : lt.carryForwardAllowed;
        const maxCF = pol ? Number(pol.maxCarryForwardDays || 0) : Number(lt.maximumCarryForward || 0);

        if (allowCarryForward) {
          carryForwardDays = maxCF > 0 ? Math.min(closing, maxCF) : closing;
          expiredDays = Math.max(0, closing - carryForwardDays);
        } else {
          expiredDays = closing;
        }

        // 1. If expired days > 0, write EXPIRY transaction
        if (expiredDays > 0) {
          await db.insert(leaveTransactions).values({
            employeeId: ent.employeeId,
            leaveTypeId: ent.leaveTypeId,
            leaveYearId: yearId,
            transactionType: 'EXPIRY',
            quantity: String((-expiredDays).toFixed(2)),
            balanceBefore: String(closing.toFixed(2)),
            balanceAfter: String((closing - expiredDays).toFixed(2)),
            referenceType: 'YEAR_END_CLOSE',
            referenceId: yearId,
            remarks: `Year-end lapse for ${year.yearCode}`,
            createdBy: req.dbUser?.id || null,
          });

          await db
            .update(leaveEntitlements)
            .set({
              expired: sql`${leaveEntitlements.expired} + ${expiredDays}`,
              closingBalance: sql`${leaveEntitlements.closingBalance} - ${expiredDays}`,
              updatedAt: new Date(),
            })
            .where(eq(leaveEntitlements.id, ent.id));

          expiredCount++;
        }

        // 2. If target new year provided, carry forward into new year
        if (targetNewYearId && carryForwardDays > 0) {
          // Check or create entitlement in target year
          const [targetEnt] = await db
            .select()
            .from(leaveEntitlements)
            .where(
              and(
                eq(leaveEntitlements.employeeId, ent.employeeId),
                eq(leaveEntitlements.leaveTypeId, ent.leaveTypeId),
                eq(leaveEntitlements.leaveYearId, targetNewYearId)
              )
            );

          if (targetEnt) {
            await db
              .update(leaveEntitlements)
              .set({
                carriedForward: sql`${leaveEntitlements.carriedForward} + ${carryForwardDays}`,
                closingBalance: sql`${leaveEntitlements.closingBalance} + ${carryForwardDays}`,
                updatedAt: new Date(),
              })
              .where(eq(leaveEntitlements.id, targetEnt.id));
          } else {
            await db.insert(leaveEntitlements).values({
              employeeId: ent.employeeId,
              leaveTypeId: ent.leaveTypeId,
              leavePolicyId: ent.leavePolicyId,
              leaveYearId: targetNewYearId,
              entitledDays: '0.00',
              openingBalance: '0.00',
              carriedForward: carryForwardDays.toFixed(2),
              closingBalance: carryForwardDays.toFixed(2),
            });
          }

          // Write CARRY_FORWARD transaction in target year
          await db.insert(leaveTransactions).values({
            employeeId: ent.employeeId,
            leaveTypeId: ent.leaveTypeId,
            leaveYearId: targetNewYearId,
            transactionType: 'CARRY_FORWARD',
            quantity: String(carryForwardDays.toFixed(2)),
            balanceBefore: '0.00',
            balanceAfter: String(carryForwardDays.toFixed(2)),
            referenceType: 'YEAR_END_CLOSE',
            referenceId: yearId,
            remarks: `Brought forward from ${year.yearCode}`,
            createdBy: req.dbUser?.id || null,
          });

          carriedForwardCount++;
        }
      }

      // Mark entitlement as closed
      await db
        .update(leaveEntitlements)
        .set({ status: 'CLOSED', updatedAt: new Date() })
        .where(eq(leaveEntitlements.id, ent.id));

      processedCount++;
    }

    // Close the year
    const [closedYear] = await db
      .update(leaveYears)
      .set({
        status: 'CLOSED',
        closedAt: new Date(),
        closedBy: req.dbUser?.id || null,
        closingRemarks: closingRemarks || 'Year successfully closed and balances reconciled.',
        updatedAt: new Date(),
      })
      .where(eq(leaveYears.id, yearId))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_years',
      recordId: yearId,
      newState: { status: 'CLOSED', processedCount, carriedForwardCount, expiredCount },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: `Leave year ${year.yearCode} successfully closed. Processed ${processedCount} entitlements (${carriedForwardCount} carried forward, ${expiredCount} expired).`,
      year: closedYear,
    });
  } catch (error: any) {
    console.error('Error closing leave year:', error);
    res.status(500).json({ error: error.message || 'Failed to close leave year' });
  }
});

// ==========================================
// 3. LEAVE TYPES (Supports Company-Specific & Global Shared companyId = NULL)
// ==========================================
leaveRouter.get('/types', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db
      .select({
        type: leaveTypes,
        companyName: companies.companyName,
      })
      .from(leaveTypes)
      .leftJoin(companies, eq(leaveTypes.companyId, companies.id));

    if (companyId) {
      query = query.where(or(eq(leaveTypes.companyId, companyId), isNull(leaveTypes.companyId))) as any;
    }
    const rows = await query.orderBy(leaveTypes.leaveCode);
    const types = rows.map((r: any) => ({
      ...r.type,
      companyName: r.companyName || null,
    }));
    res.json({ leaveTypes: types });
  } catch (error: any) {
    console.error('Error fetching leave types:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave types' });
  }
});

leaveRouter.post('/types', async (req: AuthRequest, res) => {
  try {
    const rawCompanyId = req.body.companyId !== undefined ? req.body.companyId : req.body.company_id;
    const scope = parseScopeCompanyId(rawCompanyId);
    if (!scope.isValid) {
      return res.status(400).json({ error: 'Valid company UUID or All Companies scope required' });
    }

    const leaveCode = req.body.leaveCode || req.body.leave_code || req.body.code || req.body.type_code || req.body.typeCode;
    const leaveName = req.body.leaveName || req.body.leave_name || req.body.name || req.body.type_name || req.body.typeName;
    const {
      description,
      paidOrUnpaid,
      unitType,
      annualQuota,
      halfDayAllowed,
      hourlyLeaveAllowed,
      attachmentRequired,
      medicalDocumentRequired,
      approvalRequired,
      encashable,
      carryForwardAllowed,
      maximumCarryForward,
      minimumNoticeDays,
      maximumDaysPerApplication,
      applicableGender,
      applicableEmployeeCategoryId,
      applicableEmploymentTypeId,
      applicableLocationId,
      allowNegativeBalance,
      negativeBalanceLimit,
      colorCode,
      active,
    } = req.body;

    if (!leaveCode?.trim() || !leaveName?.trim()) {
      return res.status(400).json({ error: 'Leave code and leave name are required' });
    }

    // 1. Resolve and verify company ID against PostgreSQL database (null = All Companies / Shared Standard)
    let targetCompanyId: string | null = scope.companyId;
    if (targetCompanyId) {
      const [comp] = await db
        .select({ id: companies.id, name: companies.companyName })
        .from(companies)
        .where(eq(companies.id, targetCompanyId));

      if (!comp) {
        return res.status(400).json({
          error: 'Selected company does not exist in the database.',
        });
      }
    }

    const cleanCode = leaveCode.trim().toUpperCase();

    // 2. Check for duplicate leave code within the same scope (either shared OR specific company)
    const [existingCode] = await db
      .select({ id: leaveTypes.id, leaveName: leaveTypes.leaveName })
      .from(leaveTypes)
      .where(
        and(
          targetCompanyId ? eq(leaveTypes.companyId, targetCompanyId) : isNull(leaveTypes.companyId),
          eq(leaveTypes.leaveCode, cleanCode)
        )
      );

    if (existingCode) {
      return res.status(409).json({
        error: `Leave Code "${cleanCode}" is already in use by "${existingCode.leaveName}" in this scope. Please choose a distinct code.`,
      });
    }

    // 3. Verify user ID exists before referencing in createdBy
    let creatorId: string | null = null;
    if (req.dbUser?.id) {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, req.dbUser.id));
      if (u) creatorId = u.id;
    }

    // 4. Safely clean optional UUID fields
    const safeEmpCatId = applicableEmployeeCategoryId && String(applicableEmployeeCategoryId).trim() !== ''
      ? applicableEmployeeCategoryId
      : null;
    const safeEmpTypeId = applicableEmploymentTypeId && String(applicableEmploymentTypeId).trim() !== ''
      ? applicableEmploymentTypeId
      : null;
    const safeLocationId = applicableLocationId && String(applicableLocationId).trim() !== ''
      ? applicableLocationId
      : null;

    const [newType] = await db
      .insert(leaveTypes)
      .values({
        companyId: targetCompanyId,
        leaveCode: cleanCode,
        leaveName: leaveName.trim(),
        description: description?.trim() || null,
        paidOrUnpaid: paidOrUnpaid || 'PAID',
        unitType: unitType || 'DAYS',
        annualQuota: String(annualQuota ?? '0.00'),
        halfDayAllowed: halfDayAllowed !== false,
        hourlyLeaveAllowed: Boolean(hourlyLeaveAllowed),
        attachmentRequired: Boolean(attachmentRequired),
        medicalDocumentRequired: Boolean(medicalDocumentRequired),
        approvalRequired: approvalRequired !== false,
        encashable: Boolean(encashable),
        carryForwardAllowed: Boolean(carryForwardAllowed),
        maximumCarryForward: String(maximumCarryForward ?? '0.00'),
        minimumNoticeDays: Number(minimumNoticeDays || 0),
        maximumDaysPerApplication: String(maximumDaysPerApplication ?? '30.00'),
        applicableGender: applicableGender || 'ALL',
        applicableEmployeeCategoryId: safeEmpCatId,
        applicableEmploymentTypeId: safeEmpTypeId,
        applicableLocationId: safeLocationId,
        allowNegativeBalance: Boolean(allowNegativeBalance),
        negativeBalanceLimit: String(negativeBalanceLimit ?? '0.00'),
        colorCode: colorCode || '#3B82F6',
        active: active !== false,
        createdBy: creatorId,
      })
      .returning();

    await logAudit({
      userId: creatorId || undefined,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_types',
      recordId: newType.id,
      newState: newType,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ leaveType: newType });
  } catch (error: any) {
    console.error('Error creating leave type:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A leave type with this code already exists in this scope.' });
    }
    if (error.code === '23503') {
      return res.status(400).json({ error: 'Referenced company, location, or employee category does not exist.' });
    }
    res.status(500).json({ error: error.message || 'Failed to create leave type' });
  }
});

leaveRouter.patch('/types/:id', async (req: AuthRequest, res) => {
  try {
    const typeId = req.params.id;
    const [current] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, typeId));
    if (!current) {
      return res.status(404).json({ error: 'Leave type not found' });
    }

    const updateData: any = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    let nextCompanyId: string | null = current.companyId;
    if (req.body.companyId !== undefined) {
      const scope = parseScopeCompanyId(req.body.companyId);
      if (!scope.isValid) {
        return res.status(400).json({ error: 'Valid company UUID or All Companies scope required' });
      }
      nextCompanyId = scope.companyId;
      updateData.companyId = nextCompanyId;
    } else {
      delete updateData.companyId;
    }

    const nextCode = updateData.leaveCode
      ? String(updateData.leaveCode).trim().toUpperCase()
      : current.leaveCode.trim().toUpperCase();
    if (updateData.leaveCode) {
      updateData.leaveCode = nextCode;
    }

    const [conflict] = await db
      .select({ id: leaveTypes.id })
      .from(leaveTypes)
      .where(
        and(
          nextCompanyId ? eq(leaveTypes.companyId, nextCompanyId) : isNull(leaveTypes.companyId),
          eq(leaveTypes.leaveCode, nextCode),
          ne(leaveTypes.id, typeId)
        )
      );
    if (conflict) {
      return res.status(409).json({
        error: `Leave code "${nextCode}" is already in use by another leave type in that scope.`,
      });
    }

    if (updateData.leaveName) updateData.leaveName = String(updateData.leaveName).trim();
    if (updateData.description !== undefined) {
      updateData.description = updateData.description ? String(updateData.description).trim() : null;
    }
    if (updateData.annualQuota !== undefined) updateData.annualQuota = String(updateData.annualQuota);
    if (updateData.maximumCarryForward !== undefined) updateData.maximumCarryForward = String(updateData.maximumCarryForward);
    if (updateData.applicableEmployeeCategoryId !== undefined) {
      updateData.applicableEmployeeCategoryId = updateData.applicableEmployeeCategoryId && String(updateData.applicableEmployeeCategoryId).trim() !== ''
        ? updateData.applicableEmployeeCategoryId
        : null;
    }
    if (updateData.applicableEmploymentTypeId !== undefined) {
      updateData.applicableEmploymentTypeId = updateData.applicableEmploymentTypeId && String(updateData.applicableEmploymentTypeId).trim() !== ''
        ? updateData.applicableEmploymentTypeId
        : null;
    }
    if (updateData.applicableLocationId !== undefined) {
      updateData.applicableLocationId = updateData.applicableLocationId && String(updateData.applicableLocationId).trim() !== ''
        ? updateData.applicableLocationId
        : null;
    }

    const [updated] = await db.update(leaveTypes).set(updateData).where(eq(leaveTypes.id, typeId)).returning();
    if (!updated) {
      return res.status(404).json({ error: 'Leave type not found' });
    }

    res.json({ leaveType: updated });
  } catch (error: any) {
    console.error('Error updating leave type:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A leave type with this code already exists in this scope.' });
    }
    res.status(500).json({ error: error.message || 'Failed to update leave type' });
  }
});

leaveRouter.delete('/types/:id', async (req: AuthRequest, res) => {
  try {
    const typeId = req.params.id;
    // Check if type is in use by active policies
    const [policy] = await db
      .select({ id: leavePolicies.id })
      .from(leavePolicies)
      .where(eq(leavePolicies.leaveTypeId, typeId))
      .limit(1);

    if (policy) {
      return res.status(400).json({
        error: 'Cannot delete leave type because it is linked to active leave policies. Deactivate it instead.',
      });
    }

    const [app] = await db
      .select({ id: leaveApplications.id })
      .from(leaveApplications)
      .where(eq(leaveApplications.leaveTypeId, typeId))
      .limit(1);

    if (app) {
      return res.status(400).json({
        error: 'Cannot delete leave type with existing employee leave applications. Deactivate it instead.',
      });
    }

    const [deleted] = await db.delete(leaveTypes).where(eq(leaveTypes.id, typeId)).returning();
    if (!deleted) {
      return res.status(404).json({ error: 'Leave type not found' });
    }

    await logAudit({
      userId: req.dbUser?.id || undefined,
      action: 'DELETE',
      module: 'Leave',
      tableName: 'leave_types',
      recordId: typeId,
      previousState: deleted,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Leave type deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting leave type:', error);
    res.status(500).json({ error: error.message || 'Failed to delete leave type' });
  }
});


// ==========================================
// 4. LEAVE POLICIES (Supports Company-Specific & Global Shared companyId = NULL)
// ==========================================
leaveRouter.get('/policies', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db
      .select({
        policy: leavePolicies,
        leaveType: leaveTypes,
        companyName: companies.companyName,
      })
      .from(leavePolicies)
      .innerJoin(leaveTypes, eq(leavePolicies.leaveTypeId, leaveTypes.id))
      .leftJoin(companies, eq(leavePolicies.companyId, companies.id));

    if (companyId) {
      query = query.where(or(eq(leavePolicies.companyId, companyId), isNull(leavePolicies.companyId))) as any;
    }

    const rows = await query.orderBy(leavePolicies.policyName);
    const policies = rows.map((r: any) => ({
      ...r.policy,
      companyName: r.companyName || null,
      leaveType: r.leaveType,
    }));

    res.json({ policies });
  } catch (error: any) {
    console.error('Error fetching leave policies:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave policies' });
  }
});

async function promoteLeaveTypeToSharedIfSafe(leaveTypeId: string) {
  const [lt] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, leaveTypeId)).limit(1);
  if (!lt || lt.companyId === null) return;

  const cleanCode = lt.leaveCode.trim().toUpperCase();
  const [sharedConflict] = await db
    .select({ id: leaveTypes.id })
    .from(leaveTypes)
    .where(and(isNull(leaveTypes.companyId), eq(leaveTypes.leaveCode, cleanCode), ne(leaveTypes.id, lt.id)))
    .limit(1);

  if (!sharedConflict) {
    await db
      .update(leaveTypes)
      .set({ companyId: null, leaveCode: cleanCode, updatedAt: new Date() })
      .where(eq(leaveTypes.id, lt.id));
  }
}

leaveRouter.post('/policies', async (req: AuthRequest, res) => {
  try {
    const {
      companyId: rawCompanyId,
      leaveTypeId,
      policyCode,
      policyName,
      locationId,
      employeeCategoryId,
      employmentTypeId,
      departmentId,
      genderApplicability,
      minServiceMonths,
      entitlementAmount,
      entitlementFrequency,
      accrualFrequency,
      accrualStartRule,
      accrualMethod,
      carryForwardRule,
      maxCarryForwardDays,
      encashmentRule,
      minBalanceForEncashment,
      maxEncashmentDays,
      maximumBalance,
      minimumNoticeDays,
      documentationRequirement,
      documentationMinDays,
      sandwichRuleEnabled,
      sandwichRuleScope,
      sandwichCountingMode,
      active,
      remarks,
    } = req.body;

    const validSandwichScopes = new Set(['BOTH', 'WEEKLY_OFF_ONLY', 'HOLIDAY_ONLY']);
    const validSandwichModes = new Set(['BETWEEN_LEAVE_DAYS', 'ALL_IN_RANGE']);
    const normalizedSandwichScope = validSandwichScopes.has(String(sandwichRuleScope || '').toUpperCase())
      ? String(sandwichRuleScope).toUpperCase()
      : 'BOTH';
    const normalizedSandwichMode = validSandwichModes.has(String(sandwichCountingMode || '').toUpperCase())
      ? String(sandwichCountingMode).toUpperCase()
      : 'BETWEEN_LEAVE_DAYS';

    const scope = parseScopeCompanyId(rawCompanyId);
    if (!scope.isValid) {
      return res.status(400).json({ error: 'Valid company UUID or All Companies scope required' });
    }
    const targetCompanyId = scope.companyId;

    if (!leaveTypeId || !policyCode || !policyName || entitlementAmount === undefined) {
      return res.status(400).json({ error: 'Leave type, policy code, policy name, and entitlement amount are required' });
    }

    const cleanPolicyCode = policyCode.trim().toUpperCase();
    const [existingPolicy] = await db
      .select({ id: leavePolicies.id })
      .from(leavePolicies)
      .where(
        and(
          targetCompanyId ? eq(leavePolicies.companyId, targetCompanyId) : isNull(leavePolicies.companyId),
          eq(leavePolicies.policyCode, cleanPolicyCode)
        )
      )
      .limit(1);

    if (existingPolicy) {
      return res.status(409).json({
        error: `Policy code "${cleanPolicyCode}" already exists in this scope.`,
      });
    }

    if (targetCompanyId === null) {
      await promoteLeaveTypeToSharedIfSafe(leaveTypeId);
    }

    const [newPolicy] = await db
      .insert(leavePolicies)
      .values({
        companyId: targetCompanyId,
        leaveTypeId,
        policyCode: cleanPolicyCode,
        policyName: policyName.trim(),
        locationId: targetCompanyId ? (locationId || null) : null,
        employeeCategoryId: employeeCategoryId || null,
        employmentTypeId: employmentTypeId || null,
        departmentId: targetCompanyId ? (departmentId || null) : null,
        genderApplicability: genderApplicability || 'ALL',
        minServiceMonths: Number(minServiceMonths || 0),
        entitlementAmount: String(entitlementAmount),
        entitlementFrequency: entitlementFrequency || 'ANNUAL',
        accrualFrequency: accrualFrequency || 'MONTHLY',
        accrualStartRule: accrualStartRule || 'IMMEDIATE',
        accrualMethod: accrualMethod || 'EQUAL_MONTHLY',
        carryForwardRule: carryForwardRule || 'NONE',
        maxCarryForwardDays: String(maxCarryForwardDays ?? '0.00'),
        encashmentRule: encashmentRule || 'NOT_ALLOWED',
        minBalanceForEncashment: String(minBalanceForEncashment ?? '0.00'),
        maxEncashmentDays: String(maxEncashmentDays ?? '0.00'),
        maximumBalance: String(maximumBalance ?? '60.00'),
        minimumNoticeDays: Number(minimumNoticeDays || 0),
        documentationRequirement: documentationRequirement || 'NONE',
        documentationMinDays: Number(documentationMinDays || 3),
        sandwichRuleEnabled: Boolean(sandwichRuleEnabled),
        sandwichRuleScope: normalizedSandwichScope,
        sandwichCountingMode: normalizedSandwichMode,
        active: active !== false,
        remarks: remarks || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_policies',
      recordId: newPolicy.id,
      newState: newPolicy,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ policy: newPolicy });
  } catch (error: any) {
    console.error('Error creating leave policy:', error);
    res.status(500).json({ error: error.message || 'Failed to create leave policy' });
  }
});

leaveRouter.put('/policies/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      companyId: rawCompanyId,
      leaveTypeId,
      policyCode,
      policyName,
      locationId,
      employeeCategoryId,
      employmentTypeId,
      departmentId,
      genderApplicability,
      minServiceMonths,
      entitlementAmount,
      entitlementFrequency,
      accrualFrequency,
      accrualStartRule,
      accrualMethod,
      carryForwardRule,
      maxCarryForwardDays,
      encashmentRule,
      minBalanceForEncashment,
      maxEncashmentDays,
      maximumBalance,
      minimumNoticeDays,
      documentationRequirement,
      documentationMinDays,
      sandwichRuleEnabled,
      sandwichRuleScope,
      sandwichCountingMode,
      active,
      remarks,
    } = req.body;

    const [existing] = await db
      .select()
      .from(leavePolicies)
      .where(eq(leavePolicies.id, id))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Leave policy not found' });
    }

    const updateData: any = {
      updatedAt: new Date(),
    };

    let nextCompanyId = existing.companyId;
    if (rawCompanyId !== undefined) {
      const scope = parseScopeCompanyId(rawCompanyId);
      if (!scope.isValid) {
        return res.status(400).json({ error: 'Valid company UUID or All Companies scope required' });
      }
      nextCompanyId = scope.companyId;
      updateData.companyId = nextCompanyId;
      if (nextCompanyId === null) {
        updateData.locationId = null;
        updateData.departmentId = null;
      }
    }

    const nextCode = policyCode !== undefined ? policyCode.trim().toUpperCase() : existing.policyCode.trim().toUpperCase();
    if (policyCode !== undefined) updateData.policyCode = nextCode;

    const [conflict] = await db
      .select({ id: leavePolicies.id })
      .from(leavePolicies)
      .where(
        and(
          nextCompanyId ? eq(leavePolicies.companyId, nextCompanyId) : isNull(leavePolicies.companyId),
          eq(leavePolicies.policyCode, nextCode),
          ne(leavePolicies.id, id)
        )
      )
      .limit(1);
    if (conflict) {
      return res.status(409).json({
        error: `Policy code "${nextCode}" is already used by another policy in that scope.`,
      });
    }

    const effectiveLeaveTypeId = leaveTypeId !== undefined ? leaveTypeId : existing.leaveTypeId;
    if (nextCompanyId === null) {
      await promoteLeaveTypeToSharedIfSafe(effectiveLeaveTypeId);
    }

    if (leaveTypeId !== undefined) updateData.leaveTypeId = leaveTypeId;
    if (policyName !== undefined) updateData.policyName = policyName.trim();
    if (locationId !== undefined && nextCompanyId !== null) updateData.locationId = locationId || null;
    if (employeeCategoryId !== undefined) updateData.employeeCategoryId = employeeCategoryId || null;
    if (employmentTypeId !== undefined) updateData.employmentTypeId = employmentTypeId || null;
    if (departmentId !== undefined && nextCompanyId !== null) updateData.departmentId = departmentId || null;
    if (genderApplicability !== undefined) updateData.genderApplicability = genderApplicability;
    if (minServiceMonths !== undefined) updateData.minServiceMonths = Number(minServiceMonths);
    if (entitlementAmount !== undefined) updateData.entitlementAmount = String(entitlementAmount);
    if (entitlementFrequency !== undefined) updateData.entitlementFrequency = entitlementFrequency;
    if (accrualFrequency !== undefined) updateData.accrualFrequency = accrualFrequency;
    if (accrualStartRule !== undefined) updateData.accrualStartRule = accrualStartRule;
    if (accrualMethod !== undefined) updateData.accrualMethod = accrualMethod;
    if (carryForwardRule !== undefined) updateData.carryForwardRule = carryForwardRule;
    if (maxCarryForwardDays !== undefined) updateData.maxCarryForwardDays = String(maxCarryForwardDays);
    if (encashmentRule !== undefined) updateData.encashmentRule = encashmentRule;
    if (minBalanceForEncashment !== undefined) updateData.minBalanceForEncashment = String(minBalanceForEncashment);
    if (maxEncashmentDays !== undefined) updateData.maxEncashmentDays = String(maxEncashmentDays);
    if (maximumBalance !== undefined) updateData.maximumBalance = String(maximumBalance);
    if (minimumNoticeDays !== undefined) updateData.minimumNoticeDays = Number(minimumNoticeDays);
    if (documentationRequirement !== undefined) updateData.documentationRequirement = documentationRequirement;
    if (documentationMinDays !== undefined) updateData.documentationMinDays = Number(documentationMinDays);
    if (sandwichRuleEnabled !== undefined) updateData.sandwichRuleEnabled = Boolean(sandwichRuleEnabled);
    if (sandwichRuleScope !== undefined) {
      const s = String(sandwichRuleScope).toUpperCase();
      if (['BOTH', 'WEEKLY_OFF_ONLY', 'HOLIDAY_ONLY'].includes(s)) {
        updateData.sandwichRuleScope = s;
      }
    }
    if (sandwichCountingMode !== undefined) {
      const m = String(sandwichCountingMode).toUpperCase();
      if (['BETWEEN_LEAVE_DAYS', 'ALL_IN_RANGE'].includes(m)) {
        updateData.sandwichCountingMode = m;
      }
    }
    if (active !== undefined) updateData.active = Boolean(active);
    if (remarks !== undefined) updateData.remarks = remarks || null;

    const [updatedPolicy] = await db
      .update(leavePolicies)
      .set(updateData)
      .where(eq(leavePolicies.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_policies',
      recordId: updatedPolicy.id,
      oldState: existing,
      newState: updatedPolicy,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ policy: updatedPolicy });
  } catch (error: any) {
    console.error('Error updating leave policy:', error);
    res.status(500).json({ error: error.message || 'Failed to update leave policy' });
  }
});

leaveRouter.delete('/policies/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db
      .select()
      .from(leavePolicies)
      .where(eq(leavePolicies.id, id))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Leave policy not found' });
    }

    const linkedEntitlements = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveEntitlements)
      .where(eq(leaveEntitlements.leavePolicyId, id));

    if (Number(linkedEntitlements[0]?.count || 0) > 0) {
      const [deactivated] = await db
        .update(leavePolicies)
        .set({ active: false, updatedAt: new Date() })
        .where(eq(leavePolicies.id, id))
        .returning();

      return res.json({ message: 'Policy is assigned to employees. Deactivated successfully.', policy: deactivated });
    }

    await db.delete(leavePolicies).where(eq(leavePolicies.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Leave',
      tableName: 'leave_policies',
      recordId: id,
      oldState: existing,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Leave policy deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting leave policy:', error);
    res.status(500).json({ error: error.message || 'Failed to delete leave policy' });
  }
});

// ==========================================
// 5. LEAVE ENTITLEMENTS & BALANCES
// ==========================================
leaveRouter.get('/entitlements', async (req: AuthRequest, res) => {
  try {
    const { companyId, leaveYearId, employeeId, departmentId, includeInactive } = req.query as Record<string, string>;
    const showInactive = String(includeInactive || '').toLowerCase() === 'true';

    if (companyId || employeeId || leaveYearId) {
      await reconcileLeaveEntitlements({
        companyId: companyId || undefined,
        employeeId: employeeId || undefined,
        leaveYearId: leaveYearId || undefined,
        actorUserId: req.dbUser?.id || null,
      });
    }

    let baseQuery = db
      .select({
        entitlement: leaveEntitlements,
        employee: employees,
        leaveType: leaveTypes,
        leaveYear: leaveYears,
        department: departments,
      })
      .from(leaveEntitlements)
      .innerJoin(employees, eq(leaveEntitlements.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .innerJoin(leaveYears, eq(leaveEntitlements.leaveYearId, leaveYears.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id));

    const conditions = [];
    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (leaveYearId) conditions.push(eq(leaveEntitlements.leaveYearId, leaveYearId));
    if (employeeId) conditions.push(eq(leaveEntitlements.employeeId, employeeId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));

    if (conditions.length > 0) {
      baseQuery = baseQuery.where(and(...conditions)) as any;
    }

    const rows = await baseQuery.orderBy(employees.fullName, leaveTypes.leaveCode);

    const visibleRows =
      employeeId || showInactive
        ? rows
        : rows.filter((r: any) => !isEmployeeProfileLocked(r.employee));

    const entitlements = visibleRows.map((r: any) => {
      const summary = computeEntitlementSummary(r.entitlement);
      return {
        ...r.entitlement,
        employeeName: r.employee.fullName,
        employeeCode: r.employee.employeeId,
        employeeStatus: r.employee.status,
        employmentStatus: r.employee.employmentStatus,
        departmentName: r.department?.departmentName || '—',
        leaveTypeName: r.leaveType.leaveName,
        leaveTypeCode: r.leaveType.leaveCode,
        leaveYearCode: r.leaveYear.yearCode,
        leaveYearName: r.leaveYear.yearName,
        leaveYearStartDate: r.leaveYear.startDate,
        leaveYearEndDate: r.leaveYear.endDate,
        colorCode: r.leaveType.colorCode,
        totalQuota: summary.totalQuota,
        percentageUsed: summary.percentageUsed,
        availableBalance: summary.availableBalance,
        availableAfterPending: summary.availableAfterPending,
      };
    });

    const leaveCycleType = companyId ? await getCompanyLeaveCycle(companyId) : 'CALENDAR_YEAR';

    res.json({ entitlements, leaveCycleType });
  } catch (error: any) {
    console.error('Error fetching leave entitlements:', error);
    res.status(500).json({ error: error.message || 'Failed to load leave entitlements' });
  }
});

// Explicit reconciliation endpoint for HR Administrators to audit & heal all leave entitlements
leaveRouter.post('/entitlements/reconcile', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, leaveYearId } = req.body || {};
    const result = await reconcileLeaveEntitlements({
      companyId: companyId || undefined,
      employeeId: employeeId || undefined,
      leaveYearId: leaveYearId || undefined,
      actorUserId: req.dbUser?.id || null,
    });

    res.json({
      success: true,
      ...result,
      message:
        result.reconciledCount > 0
          ? `Reconciled ${result.reconciledCount} entitlement balance record(s) from approved leave records.`
          : `All ${result.checkedCount} entitlement balance record(s) are already in sync.`,
    });
  } catch (error: any) {
    console.error('Error reconciling leave entitlements:', error);
    res.status(500).json({ error: error.message || 'Failed to reconcile leave entitlements' });
  }
});

// Dedicated Allow / Allocate Leaves endpoint supporting Fiscal Year (July-June) vs Calendar Year (Jan-Dec)
leaveRouter.post('/entitlements/allocate', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      leaveCycleType,
      leaveYearId,
      employeeId,
      employeeIds,
      applyToAllEmployees,
      allocations,
      leaveTypeId,
      entitledDays,
      prorateByJoiningDate,
      saveCycleAsCompanyDefault = true,
      remarks,
    } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const normalizedCycle: LeaveCycleType = leaveCycleType
      ? normalizeLeaveCycleType(leaveCycleType)
      : await getCompanyLeaveCycle(companyId);

    let validUserId: string | null = null;
    if (req.dbUser?.id) {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, req.dbUser.id)).limit(1);
      if (u) validUserId = u.id;
    }

    if (saveCycleAsCompanyDefault !== false) {
      await setCompanyLeaveCycle(companyId, normalizedCycle, validUserId);
    }

    // Resolve or create the Leave Year matching the chosen Fiscal or Calendar cycle
    let targetYear = null;
    if (leaveYearId) {
      const [foundYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.id, leaveYearId), eq(leaveYears.companyId, companyId)))
        .limit(1);
      if (foundYear && inferCycleTypeFromDates(foundYear.startDate) === normalizedCycle && foundYear.status === 'OPEN') {
        targetYear = foundYear;
      }
    }
    if (!targetYear) {
      targetYear = await ensureLeaveYearForCycle(companyId, normalizedCycle, validUserId, true);
    }

    // Build allocation items
    const rawItems: Array<{ leaveTypeId: string; entitledDays: number }> = Array.isArray(allocations) && allocations.length > 0
      ? allocations
          .filter((a: any) => a && a.leaveTypeId && Number(a.entitledDays) >= 0)
          .map((a: any) => ({
            leaveTypeId: String(a.leaveTypeId),
            entitledDays: Number(a.entitledDays),
          }))
      : leaveTypeId && entitledDays !== undefined
      ? [{ leaveTypeId: String(leaveTypeId), entitledDays: Number(entitledDays) }]
      : [];

    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'At least one leave type and quota days must be selected.' });
    }

    // Resolve target employees
    let targetEmployees: any[] = [];
    if (applyToAllEmployees) {
      const companyEmps = await db
        .select()
        .from(employees)
        .where(eq(employees.companyId, companyId));
      targetEmployees = companyEmps.filter((e) => !isEmployeeProfileLocked(e));
    } else {
      const ids: string[] = Array.isArray(employeeIds) && employeeIds.length > 0
        ? employeeIds
        : employeeId
        ? [String(employeeId)]
        : [];
      if (ids.length === 0) {
        return res.status(400).json({ error: 'Select an employee or choose All Active Employees.' });
      }
      const matched = await db
        .select()
        .from(employees)
        .where(and(eq(employees.companyId, companyId), inArray(employees.id, ids)));
      const lockedTargets = matched.filter((e) => isEmployeeProfileLocked(e));
      if (lockedTargets.length > 0) {
        return res.status(403).json({
          code: 'EMPLOYEE_INACTIVE',
          error: 'Cannot allocate leave entitlements for inactive/separated employees.',
        });
      }
      targetEmployees = matched;
    }

    if (targetEmployees.length === 0) {
      return res.status(404).json({ error: 'No matching active employees found for this company.' });
    }

    // Fetch leave type metadata for gender applicability checks
    const ltIds = rawItems.map((i) => i.leaveTypeId);
    const ltRows = await db.select().from(leaveTypes).where(inArray(leaveTypes.id, ltIds));
    const ltMap = new Map(ltRows.map((l) => [l.id, l]));

    let createdCount = 0;
    let updatedCount = 0;

    for (const emp of targetEmployees) {
      for (const item of rawItems) {
        const lt = ltMap.get(item.leaveTypeId);
        if (!lt) continue;

        if (lt.applicableGender && lt.applicableGender !== 'ALL' && emp.gender) {
          if (lt.applicableGender.toUpperCase() !== emp.gender.toUpperCase()) continue;
        }

        let targetQuota = Number(item.entitledDays || 0);
        if (prorateByJoiningDate && emp.joiningDate && targetQuota > 0) {
          const { totalMonths, remainingMonths } = calculateRemainingMonthsInLeaveYear(
            emp.joiningDate,
            targetYear.startDate,
            targetYear.endDate
          );
          targetQuota = Number(((targetQuota / totalMonths) * remainingMonths).toFixed(2));
        }

        const [existing] = await db
          .select()
          .from(leaveEntitlements)
          .where(
            and(
              eq(leaveEntitlements.employeeId, emp.id),
              eq(leaveEntitlements.leaveTypeId, lt.id),
              eq(leaveEntitlements.leaveYearId, targetYear.id)
            )
          );

        const cycleDesc =
          normalizedCycle === 'FISCAL_YEAR'
            ? `Fiscal Year (${targetYear.startDate} to ${targetYear.endDate})`
            : `Calendar Year (${targetYear.startDate} to ${targetYear.endDate})`;

        if (!existing) {
          await db.insert(leaveEntitlements).values({
            employeeId: emp.id,
            leaveTypeId: lt.id,
            leaveYearId: targetYear.id,
            entitledDays: targetQuota.toFixed(2),
            openingBalance: targetQuota.toFixed(2),
            carriedForward: '0.00',
            accrued: '0.00',
            adjustment: '0.00',
            consumed: '0.00',
            pendingApproval: '0.00',
            encashed: '0.00',
            expired: '0.00',
            closingBalance: targetQuota.toFixed(2),
            effectiveFrom: targetYear.startDate,
            effectiveTo: targetYear.endDate,
            status: 'ACTIVE',
          });

          await db.insert(leaveTransactions).values({
            employeeId: emp.id,
            leaveTypeId: lt.id,
            leaveYearId: targetYear.id,
            transactionType: 'OPENING',
            quantity: targetQuota.toFixed(2),
            balanceBefore: '0.00',
            balanceAfter: targetQuota.toFixed(2),
            referenceType: 'MANUAL_OVERRIDE',
            remarks: remarks || `Leave quota allocated for ${targetYear.yearCode} — ${cycleDesc}`,
            createdBy: validUserId,
          });
          createdCount++;
        } else {
          const oldEntitled = Number(existing.entitledDays || 0);
          const oldClosing = Number(existing.closingBalance || 0);
          const delta = Number((targetQuota - oldEntitled).toFixed(2));
          const newOpening = Math.max(0, Number((Number(existing.openingBalance || 0) + delta).toFixed(2)));
          const newClosing = Number(
            (
              newOpening +
              Number(existing.carriedForward || 0) +
              Number(existing.accrued || 0) +
              Number(existing.adjustment || 0) -
              Number(existing.consumed || 0) -
              Number(existing.encashed || 0) -
              Number(existing.expired || 0)
            ).toFixed(2)
          );

          await db
            .update(leaveEntitlements)
            .set({
              entitledDays: targetQuota.toFixed(2),
              openingBalance: newOpening.toFixed(2),
              closingBalance: newClosing.toFixed(2),
              effectiveFrom: targetYear.startDate,
              effectiveTo: targetYear.endDate,
              updatedAt: new Date(),
            })
            .where(eq(leaveEntitlements.id, existing.id));

          if (delta !== 0) {
            await db.insert(leaveTransactions).values({
              employeeId: emp.id,
              leaveTypeId: lt.id,
              leaveYearId: targetYear.id,
              transactionType: delta > 0 ? 'ADJUSTMENT_CREDIT' : 'ADJUSTMENT_DEBIT',
              quantity: delta.toFixed(2),
              balanceBefore: oldClosing.toFixed(2),
              balanceAfter: newClosing.toFixed(2),
              referenceType: 'MANUAL_OVERRIDE',
              remarks: remarks || `Leave quota updated for ${targetYear.yearCode} — ${cycleDesc}`,
              createdBy: validUserId,
            });
          }
          updatedCount++;
        }
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_entitlements',
      recordId: targetYear.id,
      newState: {
        leaveCycleType: normalizedCycle,
        leaveYearCode: targetYear.yearCode,
        employeeCount: targetEmployees.length,
        createdCount,
        updatedCount,
      },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      leaveCycleType: normalizedCycle,
      leaveYear: targetYear,
      createdCount,
      updatedCount,
      employeeCount: targetEmployees.length,
      message: `Allocated leave quotas for ${targetEmployees.length} employee(s) under ${targetYear.yearCode} (${targetYear.startDate} to ${targetYear.endDate}): ${createdCount} created, ${updatedCount} updated.`,
    });
  } catch (error: any) {
    console.error('Error allocating leave entitlements:', error);
    res.status(500).json({ error: error.message || 'Failed to allocate leave entitlements' });
  }
});

// Single employee balances breakdown
leaveRouter.get('/balances/employee/:employeeId', async (req: AuthRequest, res) => {
  try {
    const employeeId = req.params.employeeId;
    const leaveYearId = req.query.leaveYearId as string;

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Determine target year
    let targetYearRecord: any = null;
    if (leaveYearId) {
      const [foundYear] = await db.select().from(leaveYears).where(eq(leaveYears.id, leaveYearId)).limit(1);
      targetYearRecord = foundYear || null;
    } else {
      const [currYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, emp.companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);
      targetYearRecord = currYear || null;
    }

    const leaveCycleType = await getCompanyLeaveCycle(emp.companyId);

    if (!targetYearRecord) {
      return res.json({ employee: emp, leaveYear: null, leaveCycleType, balances: [] });
    }

    const targetYearId = targetYearRecord.id;

    // Auto-reconcile employee entitlement counters from authoritative leave applications
    await reconcileLeaveEntitlements({
      employeeId,
      leaveYearId: targetYearId,
      actorUserId: req.dbUser?.id || null,
    });

    const rows = await db
      .select({
        entitlement: leaveEntitlements,
        leaveType: leaveTypes,
      })
      .from(leaveEntitlements)
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .where(
        and(
          eq(leaveEntitlements.employeeId, employeeId),
          eq(leaveEntitlements.leaveYearId, targetYearId)
        )
      )
      .orderBy(leaveTypes.leaveCode);

    const balances = rows.map((r: any) => {
      const summary = computeEntitlementSummary(r.entitlement);
      return {
        ...r.entitlement,
        leaveTypeName: r.leaveType.leaveName,
        leaveTypeCode: r.leaveType.leaveCode,
        unitType: r.leaveType.unitType,
        colorCode: r.leaveType.colorCode,
        paidOrUnpaid: r.leaveType.paidOrUnpaid,
        halfDayAllowed: r.leaveType.halfDayAllowed,
        hourlyLeaveAllowed: r.leaveType.hourlyLeaveAllowed,
        attachmentRequired: r.leaveType.attachmentRequired,
        medicalDocumentRequired: r.leaveType.medicalDocumentRequired,
        totalQuota: summary.totalQuota,
        percentageUsed: summary.percentageUsed,
        availableBalance: summary.availableBalance,
        availableAfterPending: summary.availableAfterPending,
      };
    });

    res.json({
      employee: emp,
      leaveYearId: targetYearId,
      leaveYear: targetYearRecord,
      leaveCycleType,
      balances,
    });
  } catch (error: any) {
    console.error('Error fetching employee leave balances:', error);
    res.status(500).json({ error: error.message || 'Failed to load employee balances' });
  }
});

// ==========================================
// 6. ACCRUAL ENGINE (Batch Accruals)
// ==========================================
leaveRouter.post('/accruals/run', async (req: AuthRequest, res) => {
  try {
    const { companyId, leaveYearId, periodMonth, periodYear, runType } = req.body;

    if (!companyId || !leaveYearId || !periodMonth || !periodYear) {
      return res.status(400).json({ error: 'Company ID, leave year, period month, and period year are required' });
    }

    // Securely resolve audit user ID to ensure foreign key integrity
    let validUserId: string | null = null;
    if (req.dbUser?.id) {
      const [userExists] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, req.dbUser.id))
        .limit(1);
      if (userExists) {
        validUserId = userExists.id;
      }
    }

    const batchNumber = `ACC-${periodYear}-${String(periodMonth).padStart(2, '0')}-${Date.now().toString().slice(-4)}`;

    // Get all active employees in company
    const activeEmployees = await db
      .select()
      .from(employees)
      .where(and(eq(employees.companyId, companyId), eq(employees.status, 'ACTIVE')));

    if (activeEmployees.length === 0) {
      return res.status(400).json({
        error: 'No active employees found for the selected company to run accruals.',
      });
    }

    // Get company-specific and shared active leave policies (company-specific prioritized first)
    const rawPolicies = await db
      .select({
        policy: leavePolicies,
        leaveType: leaveTypes,
      })
      .from(leavePolicies)
      .innerJoin(leaveTypes, eq(leavePolicies.leaveTypeId, leaveTypes.id))
      .where(
        and(
          or(eq(leavePolicies.companyId, companyId), isNull(leavePolicies.companyId)),
          eq(leavePolicies.active, true)
        )
      );

    const policies = [...rawPolicies].sort((a, b) => {
      const aSpec = a.policy.companyId === companyId ? 0 : 1;
      const bSpec = b.policy.companyId === companyId ? 0 : 1;
      return aSpec - bSpec;
    });

    if (policies.length === 0) {
      return res.status(400).json({
        error: 'No active leave policies configured (company-specific or global shared).',
      });
    }

    const [targetYear] = await db
      .select()
      .from(leaveYears)
      .where(eq(leaveYears.id, leaveYearId))
      .limit(1);

    const yearStartDate = targetYear?.startDate || `${periodYear}-01-01`;
    const yearEndDate = targetYear?.endDate || `${periodYear}-12-31`;
    const yearStartMonth = Number(yearStartDate.split('-')[1] || 1);

    let totalAccruedDays = 0;
    let employeeAccruedCount = 0;

    for (const emp of activeEmployees) {
      let empHasAccrual = false;
      const processedLeaveTypeIds = new Set<string>();

      for (const item of policies) {
        const pol = item.policy;
        const lt = item.leaveType;

        if (processedLeaveTypeIds.has(lt.id)) continue;

        // Eligibility checks
        if (pol.genderApplicability && pol.genderApplicability !== 'ALL' && emp.gender) {
          if (pol.genderApplicability.toUpperCase() !== emp.gender.toUpperCase()) continue;
        }
        if (pol.locationId && emp.locationId !== pol.locationId) continue;
        if (pol.departmentId && emp.departmentId !== pol.departmentId) continue;
        if (pol.employeeCategoryId && emp.employeeCategoryId !== pol.employeeCategoryId) continue;
        if (pol.employmentTypeId && emp.employmentTypeId !== pol.employmentTypeId) continue;

        processedLeaveTypeIds.add(lt.id);

        // Accrual quantity calculation based on runType & Fiscal/Calendar Leave Year bounds
        const annualEntitlement = Number(pol.entitlementAmount || lt.annualQuota || 0);
        let monthlyAccrual = 0;

        if (runType === 'ANNUAL') {
          // Annual full quota allocation
          monthlyAccrual = annualEntitlement;
        } else if (runType === 'PRORATED' && emp.joiningDate) {
          // Proration based on joining date against actual Fiscal (Jul-Jun) or Calendar (Jan-Dec) leave year
          const { totalMonths, remainingMonths } = calculateRemainingMonthsInLeaveYear(
            emp.joiningDate,
            yearStartDate,
            yearEndDate
          );
          if (remainingMonths > 0) {
            monthlyAccrual = Number(((annualEntitlement / totalMonths) * remainingMonths).toFixed(2));
          }
        } else {
          // Default monthly pro-rata (1/12th) or front-load at start month of leave year (Jan for Calendar, Jul for Fiscal)
          if (pol.accrualFrequency === 'MONTHLY' || pol.accrualMethod === 'EQUAL_MONTHLY') {
            monthlyAccrual = Number((annualEntitlement / 12).toFixed(2));
          } else if (pol.accrualFrequency === 'ANNUAL_FRONT_LOAD' && Number(periodMonth) === yearStartMonth) {
            monthlyAccrual = annualEntitlement;
          }
        }

        if (monthlyAccrual <= 0) continue;

        // Check or create entitlement
        let [ent] = await db
          .select()
          .from(leaveEntitlements)
          .where(
            and(
              eq(leaveEntitlements.employeeId, emp.id),
              eq(leaveEntitlements.leaveTypeId, lt.id),
              eq(leaveEntitlements.leaveYearId, leaveYearId)
            )
          );

        const currentClosing = ent ? Number(ent.closingBalance || 0) : 0;
        const maxBalance = Number(pol.maximumBalance || 60);

        // Cap check
        const actualAccrual = Math.min(monthlyAccrual, Math.max(0, maxBalance - currentClosing));
        if (actualAccrual <= 0) continue;

        if (ent) {
          await db
            .update(leaveEntitlements)
            .set({
              accrued: sql`${leaveEntitlements.accrued} + ${actualAccrual}`,
              closingBalance: sql`${leaveEntitlements.closingBalance} + ${actualAccrual}`,
              updatedAt: new Date(),
            })
            .where(eq(leaveEntitlements.id, ent.id));
        } else {
          const [created] = await db
            .insert(leaveEntitlements)
            .values({
              employeeId: emp.id,
              leaveTypeId: lt.id,
              leavePolicyId: pol.id,
              leaveYearId,
              entitledDays: String(annualEntitlement),
              openingBalance: '0.00',
              carriedForward: '0.00',
              accrued: String(actualAccrual),
              closingBalance: String(actualAccrual),
            })
            .returning();
          ent = created;
        }

        // Write immutable ledger entry
        await db.insert(leaveTransactions).values({
          employeeId: emp.id,
          leaveTypeId: lt.id,
          leaveYearId,
          transactionType: 'ACCRUAL',
          quantity: String(actualAccrual.toFixed(2)),
          balanceBefore: String(currentClosing.toFixed(2)),
          balanceAfter: String((currentClosing + actualAccrual).toFixed(2)),
          referenceType: 'ACCRUAL_BATCH',
          remarks: `Monthly accrual for ${periodYear}-${String(periodMonth).padStart(2, '0')}`,
          createdBy: validUserId,
        });

        totalAccruedDays += actualAccrual;
        empHasAccrual = true;
      }

      if (empHasAccrual) {
        employeeAccruedCount++;
      }
    }

    // Save batch record
    const [batch] = await db
      .insert(leaveAccruals)
      .values({
        companyId,
        leaveYearId,
        batchNumber,
        periodMonth: Number(periodMonth),
        periodYear: Number(periodYear),
        totalEmployees: employeeAccruedCount,
        totalAccruedDays: String(totalAccruedDays.toFixed(2)),
        runType: runType || 'MONTHLY',
        status: 'COMPLETED',
        remarks: `Accrual batch executed by ${req.dbUser?.email || 'admin'}`,
        processedBy: validUserId,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_accruals',
      recordId: batch.id,
      newState: batch,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      batch,
      message: `Accrual completed: ${totalAccruedDays.toFixed(2)} days credited across ${employeeAccruedCount} employees.`,
    });
  } catch (error: any) {
    console.error('Error running accruals:', error);
    res.status(500).json({ error: error.message || 'Failed to execute accrual' });
  }
});

leaveRouter.get('/accruals/history', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select().from(leaveAccruals);
    if (companyId) {
      query = db.select().from(leaveAccruals).where(eq(leaveAccruals.companyId, companyId)) as any;
    }
    const history = await query.orderBy(desc(leaveAccruals.createdAt)).limit(50);
    res.json({ history });
  } catch (error: any) {
    console.error('Error fetching accrual history:', error);
    res.status(500).json({ error: error.message || 'Failed to load accrual history' });
  }
});

// ==========================================
// 7. LEAVE APPLICATIONS & CALCULATION ENGINE
// ==========================================

export async function resolveEmployeeLeavePolicy(
  emp: any,
  leaveTypeId: string,
  preferredPolicyId?: string | null
) {
  const candidates = await db
    .select()
    .from(leavePolicies)
    .where(
      and(
        eq(leavePolicies.leaveTypeId, leaveTypeId),
        eq(leavePolicies.active, true),
        or(eq(leavePolicies.companyId, emp.companyId), isNull(leavePolicies.companyId))
      )
    );

  if (candidates.length === 0) return null;

  const eligible = candidates.filter((pol) => {
    if (pol.genderApplicability && pol.genderApplicability !== 'ALL' && emp.gender) {
      if (pol.genderApplicability.toUpperCase() !== String(emp.gender).toUpperCase()) return false;
    }
    if (pol.locationId && emp.locationId !== pol.locationId) return false;
    if (pol.departmentId && emp.departmentId !== pol.departmentId) return false;
    if (pol.employeeCategoryId && emp.employeeCategoryId !== pol.employeeCategoryId) return false;
    if (pol.employmentTypeId && emp.employmentTypeId !== pol.employmentTypeId) return false;
    return true;
  });

  const pool = eligible.length > 0 ? eligible : candidates;

  const scorePolicy = (pol: any): number => {
    let score = 0;
    if (pol.companyId && pol.companyId === emp.companyId) score += 100;
    if (preferredPolicyId && pol.id === preferredPolicyId) score += 50;
    if (pol.locationId && pol.locationId === emp.locationId) score += 20;
    if (pol.departmentId && pol.departmentId === emp.departmentId) score += 15;
    if (pol.employeeCategoryId && pol.employeeCategoryId === emp.employeeCategoryId) score += 10;
    if (pol.employmentTypeId && pol.employmentTypeId === emp.employmentTypeId) score += 10;
    if (pol.genderApplicability && pol.genderApplicability !== 'ALL') score += 5;
    return score;
  };

  return [...pool].sort((a, b) => {
    const diff = scorePolicy(b) - scorePolicy(a);
    if (diff !== 0) return diff;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  })[0];
}

function addUtcDays(dateStr: string, deltaDays: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().split('T')[0];
}

export async function calculateEmployeeLeaveDays(params: {
  emp: any;
  leaveTypeId: string;
  leaveYearId?: string | null;
  fromDate: string;
  toDate: string;
  isHalfDay?: boolean;
  halfDayType?: string | null;
  isHourly?: boolean;
  hours?: string | number | null;
  preferredPolicyId?: string | null;
}) {
  const {
    emp,
    leaveTypeId,
    leaveYearId,
    fromDate,
    toDate,
    isHalfDay = false,
    halfDayType = 'NONE',
    isHourly = false,
    hours = 0,
    preferredPolicyId = null,
  } = params;

  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
    throw new Error('Start date cannot be after end date');
  }

  // Load holidays from ALL active matching calendars (company + shared, location + all-locations)
  const matchingCalendars = await db
    .select()
    .from(workCalendars)
    .where(
      and(
        or(eq(workCalendars.companyId, emp.companyId), isNull(workCalendars.companyId)),
        emp.locationId
          ? or(eq(workCalendars.locationId, emp.locationId), isNull(workCalendars.locationId))
          : sql`TRUE`,
        eq(workCalendars.status, 'ACTIVE')
      )
    )
    .orderBy(sql`${workCalendars.companyId} DESC NULLS LAST`, desc(workCalendars.createdAt));

  const calendarIds = matchingCalendars.map((c) => c.id);
  const holidayMap = new Map<string, string>();

  if (calendarIds.length > 0) {
    const calOrder = new Map<string, number>();
    matchingCalendars.forEach((c, idx) => calOrder.set(c.id, idx));

    const holidayRows = await db
      .select()
      .from(holidays)
      .where(inArray(holidays.calendarId, calendarIds));

    // Higher-priority calendars (company-specific / latest) overwrite lower-priority duplicates
    const sortedHolidays = [...holidayRows].sort(
      (a, b) => (calOrder.get(b.calendarId) ?? 999) - (calOrder.get(a.calendarId) ?? 999)
    );
    for (const h of sortedHolidays) {
      if (h.holidayDate) {
        holidayMap.set(String(h.holidayDate).slice(0, 10), h.holidayName);
      }
    }
  }

  let offDayNumbers = [0]; // Sunday default
  if (matchingCalendars[0]) {
    const weeklyOffs = await db
      .select()
      .from(weeklyOffRules)
      .where(eq(weeklyOffRules.calendarId, matchingCalendars[0].id));
    if (weeklyOffs.length > 0) {
      offDayNumbers = weeklyOffs.map((w) => w.dayOfWeek);
    }
  }

  const checkDayOffStatus = async (dateStr: string): Promise<{ isHoliday: boolean; holidayName?: string; isWeeklyOff: boolean }> => {
    const holidayName = holidayMap.get(dateStr);
    if (holidayName) {
      return { isHoliday: true, holidayName, isWeeklyOff: false };
    }
    const dt = new Date(`${dateStr}T00:00:00Z`);
    let isWeeklyOff = offDayNumbers.includes(dt.getUTCDay());
    if (emp?.id) {
      try {
        const wOffRes = await resolveEmployeeWeeklyOff(emp.id, dateStr, emp.shiftId, emp.companyId);
        isWeeklyOff = wOffRes.isWeeklyOff;
      } catch {}
    }
    return { isHoliday: false, isWeeklyOff };
  };

  // Resolve active entitlement (if any) to pick linked policyId, then resolve active leave policy
  let effectivePolicyId = preferredPolicyId;
  if (!effectivePolicyId) {
    const entConds = [
      eq(leaveEntitlements.employeeId, emp.id),
      eq(leaveEntitlements.leaveTypeId, leaveTypeId),
      eq(leaveEntitlements.status, 'ACTIVE'),
    ];
    if (leaveYearId) {
      entConds.push(eq(leaveEntitlements.leaveYearId, leaveYearId));
    }
    const [entForPol] = await db
      .select({ leavePolicyId: leaveEntitlements.leavePolicyId })
      .from(leaveEntitlements)
      .where(and(...entConds))
      .limit(1);
    effectivePolicyId = entForPol?.leavePolicyId || null;
  }

  const appliedPolicy = await resolveEmployeeLeavePolicy(emp, leaveTypeId, effectivePolicyId);

  const days: Array<{
    leaveDate: string;
    dayType: string;
    leaveUnits: number;
    hours: string | number;
    isCounted: boolean;
    holidayOrOffReason: string | null;
  }> = [];

  const cur = new Date(start);
  const useHalfDay = Boolean(isHalfDay || (halfDayType && halfDayType !== 'NONE'));

  while (cur <= end) {
    const dateStr = cur.toISOString().split('T')[0];
    const offStatus = await checkDayOffStatus(dateStr);

    let dayType = 'FULL_DAY';
    let leaveUnits = 1.0;
    let isCounted = true;
    let holidayOrOffReason: string | null = null;

    if (offStatus.isHoliday) {
      dayType = 'HOLIDAY';
      leaveUnits = 0.0;
      isCounted = false;
      holidayOrOffReason = offStatus.holidayName || 'Public Holiday';
    } else if (offStatus.isWeeklyOff) {
      dayType = 'WEEKLY_OFF';
      leaveUnits = 0.0;
      isCounted = false;
      holidayOrOffReason = 'Weekly Off';
    } else if (useHalfDay && halfDayType && halfDayType !== 'NONE') {
      dayType = halfDayType === 'FIRST_HALF' ? 'HALF_DAY_FIRST' : 'HALF_DAY_SECOND';
      leaveUnits = 0.5;
      isCounted = true;
    } else if (isHourly && hours) {
      dayType = 'HOURLY';
      leaveUnits = Number(hours) / 8.0;
      isCounted = true;
    }

    days.push({
      leaveDate: dateStr,
      dayType,
      leaveUnits,
      hours: isHourly && hours ? hours : 0,
      isCounted,
      holidayOrOffReason,
    });

    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  // Apply Sandwich Rule if enabled on the resolved Leave Policy
  if (appliedPolicy?.sandwichRuleEnabled && days.length > 0) {
    const scope = (appliedPolicy.sandwichRuleScope || 'BOTH').toUpperCase();
    const mode = (appliedPolicy.sandwichCountingMode || 'BETWEEN_LEAVE_DAYS').toUpperCase();

    const matchesScope = (dt: string) => {
      if (scope === 'WEEKLY_OFF_ONLY') return dt === 'WEEKLY_OFF';
      if (scope === 'HOLIDAY_ONLY') return dt === 'HOLIDAY';
      return dt === 'HOLIDAY' || dt === 'WEEKLY_OFF';
    };

    const markSandwiched = (d: (typeof days)[number]) => {
      const origType = d.dayType;
      d.dayType = origType === 'HOLIDAY' ? 'SANDWICH_HOLIDAY' : 'SANDWICH_WEEKLY_OFF';
      d.leaveUnits = 1.0;
      d.isCounted = true;
      const baseLabel = d.holidayOrOffReason || (origType === 'HOLIDAY' ? 'Public Holiday' : 'Weekly Off');
      d.holidayOrOffReason = `${baseLabel} (Sandwich Rule)`;
    };

    if (mode === 'ALL_IN_RANGE') {
      for (const d of days) {
        if (matchesScope(d.dayType)) {
          markSandwiched(d);
        }
      }
    } else {
      // BETWEEN_LEAVE_DAYS:
      // Contiguous HOLIDAY / WEEKLY_OFF blocks that have a counted leave day both before and after
      // (either inside this request OR bridged across adjacent active leave applications).
      let hasAdjacentLeaveBefore = false;
      let hasAdjacentLeaveAfter = false;

      const startsWithOff = days[0].dayType === 'HOLIDAY' || days[0].dayType === 'WEEKLY_OFF';
      const endsWithOff = days[days.length - 1].dayType === 'HOLIDAY' || days[days.length - 1].dayType === 'WEEKLY_OFF';

      if (startsWithOff || endsWithOff) {
        const windowStart = addUtcDays(fromDate, -14);
        const windowEnd = addUtcDays(toDate, 14);
        const activeAppStatuses = ['APPROVED', 'PENDING_APPROVAL', 'SUBMITTED', 'PENDING', 'IN_REVIEW', 'PARTIALLY_APPROVED'];

        const nearbyDays = await db
          .select({
            leaveDate: leaveApplicationDays.leaveDate,
            isCounted: leaveApplicationDays.isCounted,
          })
          .from(leaveApplicationDays)
          .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
          .where(
            and(
              eq(leaveApplications.employeeId, emp.id),
              inArray(leaveApplications.status, activeAppStatuses),
              eq(leaveApplicationDays.isCounted, true),
              gte(leaveApplicationDays.leaveDate, windowStart),
              lte(leaveApplicationDays.leaveDate, windowEnd)
            )
          );

        const activeLeaveDateSet = new Set(nearbyDays.map((r) => String(r.leaveDate).slice(0, 10)));

        if (startsWithOff) {
          for (let step = 1; step <= 14; step++) {
            const probe = addUtcDays(fromDate, -step);
            if (activeLeaveDateSet.has(probe)) {
              hasAdjacentLeaveBefore = true;
              break;
            }
            const probeOff = await checkDayOffStatus(probe);
            if (!probeOff.isHoliday && !probeOff.isWeeklyOff) {
              break;
            }
          }
        }

        if (endsWithOff) {
          for (let step = 1; step <= 14; step++) {
            const probe = addUtcDays(toDate, step);
            if (activeLeaveDateSet.has(probe)) {
              hasAdjacentLeaveAfter = true;
              break;
            }
            const probeOff = await checkDayOffStatus(probe);
            if (!probeOff.isHoliday && !probeOff.isWeeklyOff) {
              break;
            }
          }
        }
      }

      // Walk contiguous off-day runs inside `days`
      let i = 0;
      while (i < days.length) {
        const isOff = days[i].dayType === 'HOLIDAY' || days[i].dayType === 'WEEKLY_OFF';
        if (!isOff) {
          i++;
          continue;
        }
        const blockStart = i;
        while (i < days.length && (days[i].dayType === 'HOLIDAY' || days[i].dayType === 'WEEKLY_OFF')) {
          i++;
        }
        const blockEnd = i - 1;

        const hasBefore =
          (blockStart > 0 && days.slice(0, blockStart).some((x) => x.isCounted)) ||
          (blockStart === 0 && hasAdjacentLeaveBefore);
        const hasAfter =
          (blockEnd < days.length - 1 && days.slice(blockEnd + 1).some((x) => x.isCounted)) ||
          (blockEnd === days.length - 1 && hasAdjacentLeaveAfter);

        if (hasBefore && hasAfter) {
          for (let k = blockStart; k <= blockEnd; k++) {
            if (matchesScope(days[k].dayType)) {
              markSandwiched(days[k]);
            }
          }
        }
      }
    }
  }

  const totalWorkingDays = Number(
    days.reduce((sum, d) => sum + (d.isCounted ? Number(d.leaveUnits || 0) : 0), 0).toFixed(2)
  );
  const sandwichDaysCount = days.filter(
    (d) => d.dayType === 'SANDWICH_HOLIDAY' || d.dayType === 'SANDWICH_WEEKLY_OFF'
  ).length;

  return {
    days,
    totalCalendarDays: days.length,
    totalWorkingDays,
    sandwichDaysCount,
    appliedPolicy,
  };
}

// Pre-submission day itemization & validation
leaveRouter.post('/applications/calculate-days', async (req: AuthRequest, res) => {
  try {
    const rawEmp = req.body.employeeId || req.body.employee_id || req.body.employeeNumber || req.body.employee_number;
    const rawType = req.body.leaveTypeId || req.body.leave_type_id || req.body.type_id || req.body.leaveCode || req.body.leave_code;
    const fromDate = req.body.fromDate || req.body.from_date || req.body.startDate || req.body.start_date;
    const toDate = req.body.toDate || req.body.to_date || req.body.endDate || req.body.end_date;
    const halfDayType = req.body.halfDayType || req.body.half_day_type || 'NONE';
    const isHourly = Boolean(req.body.isHourly ?? req.body.is_hourly);
    const hours = req.body.hours || req.body.requestedHours || req.body.requested_hours;

    if (!rawEmp || !rawType || !fromDate || !toDate) {
      return res.status(400).json({ error: 'Employee ID, leave type, from date, and to date are required' });
    }

    const isUuid = (s?: string | null): boolean =>
      typeof s === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s.trim());

    // Resolve employee by UUID or employee code (e.g. EMP-001)
    let emp = null;
    if (isUuid(rawEmp)) {
      const [found] = await db.select().from(employees).where(eq(employees.id, rawEmp));
      emp = found;
    } else {
      const [found] = await db.select().from(employees).where(eq(employees.employeeId, String(rawEmp).trim()));
      emp = found;
    }
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    if (isEmployeeProfileLocked(emp)) {
      return res.status(403).json({
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot apply leave for an inactive/separated employee.',
      });
    }
    const employeeId = emp.id;

    // Resolve leave type by UUID or code (prefer company-specific over shared global standard)
    let lt = null;
    if (isUuid(rawType)) {
      const [found] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, rawType));
      lt = found;
    } else {
      const matchingTypes = await db
        .select()
        .from(leaveTypes)
        .where(
          and(
            or(eq(leaveTypes.companyId, emp.companyId), isNull(leaveTypes.companyId)),
            eq(leaveTypes.leaveCode, String(rawType).trim().toUpperCase())
          )
        );
      lt = matchingTypes.sort((a, b) => (a.companyId ? 0 : 1) - (b.companyId ? 0 : 1))[0] || null;
    }
    if (!lt) return res.status(404).json({ error: 'Leave type not found' });
    const leaveTypeId = lt.id;

    const start = new Date(`${fromDate}T00:00:00Z`);
    const end = new Date(`${toDate}T00:00:00Z`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
      return res.status(400).json({ error: 'Start date cannot be after end date' });
    }

    const calcBreakdown = await calculateEmployeeLeaveDays({
      emp,
      leaveTypeId,
      fromDate,
      toDate,
      isHalfDay: Boolean(halfDayType && halfDayType !== 'NONE'),
      halfDayType,
      isHourly,
      hours,
    });
    const { days, totalWorkingDays, sandwichDaysCount, appliedPolicy } = calcBreakdown;

    // Exhaustive Overlap validation across full date range and individual days
    const overlapResult = await validateLeaveOverlap({
      employeeId,
      fromDate,
      toDate,
      isHalfDay: Boolean(halfDayType && halfDayType !== 'NONE'),
      halfDayType: halfDayType || 'NONE',
    });

    const hasOverlap = overlapResult.hasOverlap;
    const overlapDetails = overlapResult.overlapDetails;
    const overlapErrorMessage = overlapResult.errorMessage;

    // Balance check scoped to active leave year
    let calcTargetYearId = req.body.leaveYearId || req.body.leave_year_id || null;
    if (!calcTargetYearId) {
      const [currYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, emp.companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);
      calcTargetYearId = currYear?.id || null;
    }

    if (calcTargetYearId) {
      await reconcileLeaveEntitlements({
        employeeId,
        leaveYearId: calcTargetYearId,
        actorUserId: req.dbUser?.id || null,
      });
    }

    const entConditions = [
      eq(leaveEntitlements.employeeId, employeeId),
      eq(leaveEntitlements.leaveTypeId, leaveTypeId),
      eq(leaveEntitlements.status, 'ACTIVE'),
    ];
    if (calcTargetYearId) {
      entConditions.push(eq(leaveEntitlements.leaveYearId, calcTargetYearId));
    }

    const [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(and(...entConditions));

    const closingBalance = ent ? Number(ent.closingBalance || 0) : 0;
    const pendingApproval = ent ? Number(ent.pendingApproval || 0) : 0;
    const availableBalance = closingBalance;
    const availableAfterPending = Math.max(0, closingBalance - pendingApproval);

    const isBalanceSufficient =
      lt.paidOrUnpaid === 'UNPAID' ||
      lt.allowNegativeBalance ||
      availableBalance >= totalWorkingDays;

    // Check Attendance Conflict: If attendance is marked, leave cannot be marked
    const attConflict = await checkAttendanceConflict(
      employeeId,
      fromDate,
      toDate,
      Boolean(halfDayType && halfDayType !== 'NONE')
    );

    res.json({
      totalCalendarDays: days.length,
      workingDaysDeducted: totalWorkingDays,
      sandwichDaysCount,
      appliedPolicy: appliedPolicy
        ? {
            id: appliedPolicy.id,
            policyCode: appliedPolicy.policyCode,
            policyName: appliedPolicy.policyName,
            sandwichRuleEnabled: Boolean(appliedPolicy.sandwichRuleEnabled),
            sandwichRuleScope: appliedPolicy.sandwichRuleScope || 'BOTH',
            sandwichCountingMode: appliedPolicy.sandwichCountingMode || 'BETWEEN_LEAVE_DAYS',
          }
        : null,
      days,
      hasOverlap,
      overlapDetails,
      overlapErrorMessage,
      hasAttendanceConflict: attConflict.hasConflict,
      attendanceConflictDates: attConflict.conflictDates,
      attendanceConflictMessage: attConflict.message,
      availableBalance,
      availableAfterPending,
      isBalanceSufficient,
      allowNegativeBalance: lt.allowNegativeBalance,
      paidOrUnpaid: lt.paidOrUnpaid,
    });
  } catch (error: any) {
    console.error('Error calculating leave days:', error);
    res.status(500).json({ error: error.message || 'Failed to calculate leave days' });
  }
});

// Submit Leave Application
leaveRouter.post('/applications', async (req: AuthRequest, res) => {
  try {
    const rawEmp = req.body.employeeId || req.body.employee_id || req.body.employeeNumber || req.body.employee_number;
    const rawType = req.body.leaveTypeId || req.body.leave_type_id || req.body.type_id || req.body.leaveCode || req.body.leave_code;
    const leaveYearId = req.body.leaveYearId || req.body.leave_year_id || req.body.yearId || req.body.year_id;
    const fromDate = req.body.fromDate || req.body.from_date || req.body.startDate || req.body.start_date;
    const toDate = req.body.toDate || req.body.to_date || req.body.endDate || req.body.end_date;
    const isHalfDay = Boolean(req.body.isHalfDay ?? req.body.is_half_day);
    const halfDayType = req.body.halfDayType || req.body.half_day_type || 'NONE';
    const isHourly = Boolean(req.body.isHourly ?? req.body.is_hourly);
    const startTime = req.body.startTime || req.body.start_time;
    const endTime = req.body.endTime || req.body.end_time;
    const requestedHours = req.body.requestedHours || req.body.requested_hours;
    const reason = req.body.reason || req.body.remarks || req.body.description;
    const contactDuringLeave = req.body.contactDuringLeave || req.body.contact_during_leave;
    const addressDuringLeave = req.body.addressDuringLeave || req.body.address_during_leave;
    const supportingDocumentUrl = req.body.supportingDocumentUrl || req.body.supporting_document_url;
    const supportingDocumentName = req.body.supportingDocumentName || req.body.supporting_document_name;

    if (!rawEmp || !rawType || !fromDate || !toDate || !reason?.trim()) {
      return res.status(400).json({ error: 'Employee, leave type, from date, to date, and reason are required' });
    }

    const isUuid = (s?: string | null): boolean =>
      typeof s === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s.trim());

    // Resolve employee by UUID or employee code (e.g. EMP-001)
    let emp = null;
    if (isUuid(rawEmp)) {
      const [found] = await db.select().from(employees).where(eq(employees.id, rawEmp));
      emp = found;
    } else {
      const [found] = await db.select().from(employees).where(eq(employees.employeeId, String(rawEmp).trim()));
      emp = found;
    }
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    if (isEmployeeProfileLocked(emp)) {
      return res.status(403).json({
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot submit a leave application for an inactive/separated employee.',
      });
    }
    const employeeId = emp.id;

    // Resolve leave type by UUID or code (prefer company-specific over shared global standard)
    let lt = null;
    if (isUuid(rawType)) {
      const [found] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, rawType));
      lt = found;
    } else {
      const matchingTypes = await db
        .select()
        .from(leaveTypes)
        .where(
          and(
            or(eq(leaveTypes.companyId, emp.companyId), isNull(leaveTypes.companyId)),
            eq(leaveTypes.leaveCode, String(rawType).trim().toUpperCase())
          )
        );
      lt = matchingTypes.sort((a, b) => (a.companyId ? 0 : 1) - (b.companyId ? 0 : 1))[0] || null;
    }
    if (!lt) return res.status(404).json({ error: 'Leave type not found' });
    const leaveTypeId = lt.id;

    // Determine target leave year
    let targetYearId = leaveYearId;
    if (!targetYearId) {
      const [currYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, emp.companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);
      targetYearId = currYear?.id;
    }

    if (!targetYearId) {
      return res.status(400).json({ error: 'No active leave year found. Please configure a leave year first.' });
    }

    // Calculate dates & check overlaps & check balance
    const start = new Date(`${fromDate}T00:00:00Z`);
    const end = new Date(`${toDate}T00:00:00Z`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
      return res.status(400).json({ error: 'Start date cannot be after end date' });
    }

    const calcBreakdown = await calculateEmployeeLeaveDays({
      emp,
      leaveTypeId,
      leaveYearId: targetYearId,
      fromDate,
      toDate,
      isHalfDay: Boolean(isHalfDay),
      halfDayType,
      isHourly: Boolean(isHourly),
      hours: requestedHours,
    });
    const daysToInsert = calcBreakdown.days;
    const workingDaysDeducted = calcBreakdown.totalWorkingDays;
    const appliedPolicyId = calcBreakdown.appliedPolicy?.id || null;

    // Exhaustive Overlap validation check across date intervals and days
    const overlapResult = await validateLeaveOverlap({
      employeeId,
      fromDate,
      toDate,
      isHalfDay: Boolean(isHalfDay),
      halfDayType: halfDayType || 'NONE',
    });

    if (overlapResult.hasOverlap) {
      return res.status(400).json({
        error:
          overlapResult.errorMessage ||
          'Overlap detected: Employee already has an active or pending leave on one or more selected dates.',
        overlapDetails: overlapResult.overlapDetails,
      });
    }

    // Mutual Exclusion: If attendance is marked, leave cannot be marked
    const effectiveIsHalfDay = Boolean(isHalfDay || (halfDayType && halfDayType !== 'NONE'));
    const attConflict = await checkAttendanceConflict(
      employeeId,
      fromDate,
      toDate,
      effectiveIsHalfDay
    );

    if (attConflict.hasConflict) {
      return res.status(400).json({
        error:
          attConflict.message ||
          'Cannot submit leave application: Attendance is already marked on one or more selected dates.',
        conflictDates: attConflict.conflictDates,
      });
    }

    // Balance check
    const [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, employeeId),
          eq(leaveEntitlements.leaveTypeId, leaveTypeId),
          eq(leaveEntitlements.leaveYearId, targetYearId)
        )
      );

    const closingBalance = ent ? Number(ent.closingBalance || 0) : 0;
    if (lt.paidOrUnpaid !== 'UNPAID' && !lt.allowNegativeBalance && closingBalance < workingDaysDeducted) {
      return res.status(400).json({
        error: `Insufficient leave balance! Available: ${closingBalance} days, requested: ${workingDaysDeducted} days.`,
      });
    }

    // Generate Application Number: LA-YYYY-XXXX
    const appNumber = `LA-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const actorUserId = req.dbUser?.id || null;

    // Atomically create application, day breakdown, pending balance hold, and submission history
    const application = await db.transaction(async (tx) => {
      const [createdApp] = await tx
        .insert(leaveApplications)
        .values({
          applicationNumber: appNumber,
          employeeId,
          leaveTypeId,
          leaveYearId: targetYearId,
          leavePolicyId: appliedPolicyId,
          fromDate,
          toDate,
          totalCalendarDays: daysToInsert.length,
          workingDaysDeducted: String(workingDaysDeducted.toFixed(2)),
          requestedHours: requestedHours ? String(requestedHours) : '0.00',
          isHalfDay: effectiveIsHalfDay,
          halfDayType: effectiveIsHalfDay ? (halfDayType || 'FIRST_HALF') : 'NONE',
          isHourly: Boolean(isHourly),
          startTime: startTime || null,
          endTime: endTime || null,
          reason: reason.trim(),
          contactDuringLeave: contactDuringLeave || null,
          addressDuringLeave: addressDuringLeave || null,
          supportingDocumentUrl: supportingDocumentUrl || null,
          supportingDocumentName: supportingDocumentName || null,
          status: 'PENDING_APPROVAL',
          approvalStatus: 'PENDING',
          currentLevelOrder: 1,
          totalApprovalLevels: 1,
        })
        .returning();

      for (const day of daysToInsert) {
        await tx.insert(leaveApplicationDays).values({
          applicationId: createdApp.id,
          leaveDate: day.leaveDate,
          dayType: day.dayType,
          leaveUnits: String(day.leaveUnits),
          hours: String(day.hours || '0.00'),
          isCounted: day.isCounted,
          holidayOrOffReason: day.holidayOrOffReason,
        });
      }

      if (ent) {
        await tx
          .update(leaveEntitlements)
          .set({
            pendingApproval: sql`${leaveEntitlements.pendingApproval} + ${workingDaysDeducted}`,
            updatedAt: new Date(),
          })
          .where(eq(leaveEntitlements.id, ent.id));
      }

      await tx.insert(leaveApprovalHistory).values({
        applicationId: createdApp.id,
        approverId: actorUserId,
        approverUserId: actorUserId,
        levelOrder: 1,
        levelName: 'Line Manager Endorsement',
        action: 'SUBMITTED',
        comments: 'Application submitted by employee',
        previousStatus: 'DRAFT',
        newStatus: 'PENDING_APPROVAL',
        actionDate: new Date(),
      });

      return createdApp;
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_applications',
      recordId: application.id,
      newState: application,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      success: true,
      message: `Leave application ${application.applicationNumber} submitted successfully.`,
      application,
    });
  } catch (error: any) {
    console.error('Error submitting leave application:', error);
    res.status(500).json({ error: error.message || 'Failed to submit leave application' });
  }
});

// Detect duplicates across company
leaveRouter.get('/applications/duplicates', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;
    const duplicates = await findDuplicateLeaveApplications(companyId);
    res.json({ duplicates, count: duplicates.length });
  } catch (err: any) {
    console.error('Error finding duplicate applications:', err);
    res.status(500).json({ error: err.message });
  }
});

// Auto-cleanup / withdraw duplicates
leaveRouter.post('/applications/cleanup-duplicates', async (req: AuthRequest, res) => {
  try {
    const resolved = await cleanupDuplicateLeaveApplications(req.dbUser?.id);
    res.json({
      success: true,
      message: `Resolved ${resolved.length} duplicate leave application(s).`,
      resolved,
    });
  } catch (err: any) {
    console.error('Error resolving duplicate applications:', err);
    res.status(500).json({ error: err.message });
  }
});

// List Applications with filter support
leaveRouter.get('/applications', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, status, leaveTypeId, leaveYearId, limit } = req.query as Record<string, string>;

    let query = db
      .select({
        application: leaveApplications,
        employee: employees,
        leaveType: leaveTypes,
        leaveYear: leaveYears,
        department: departments,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .innerJoin(leaveYears, eq(leaveApplications.leaveYearId, leaveYears.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id));

    const conditions = [];
    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (employeeId) conditions.push(eq(leaveApplications.employeeId, employeeId));
    if (status) conditions.push(eq(leaveApplications.status, status));
    if (leaveTypeId) conditions.push(eq(leaveApplications.leaveTypeId, leaveTypeId));
    if (leaveYearId) conditions.push(eq(leaveApplications.leaveYearId, leaveYearId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(leaveApplications.createdAt)).limit(Number(limit || 100));

    const applications = rows.map((r: any) => ({
      ...r.application,
      employeeName: r.employee.fullName,
      employeeCode: r.employee.employeeId,
      departmentName: r.department?.departmentName || '—',
      leaveTypeName: r.leaveType.leaveName,
      leaveTypeCode: r.leaveType.leaveCode,
      colorCode: r.leaveType.colorCode,
    }));

    res.json({ applications });
  } catch (error: any) {
    console.error('Error fetching leave applications:', error);
    res.status(500).json({ error: error.message || 'Failed to load applications' });
  }
});

// Get Single Application with full days & history
leaveRouter.get('/applications/:id', async (req: AuthRequest, res) => {
  try {
    const appId = req.params.id;

    const [appRow] = await db
      .select({
        application: leaveApplications,
        employee: employees,
        leaveType: leaveTypes,
        leaveYear: leaveYears,
        department: departments,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .innerJoin(leaveYears, eq(leaveApplications.leaveYearId, leaveYears.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(eq(leaveApplications.id, appId));

    if (!appRow) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const days = await db
      .select()
      .from(leaveApplicationDays)
      .where(eq(leaveApplicationDays.applicationId, appId))
      .orderBy(leaveApplicationDays.leaveDate);

    const history = await db
      .select({
        history: leaveApprovalHistory,
        approver: users,
      })
      .from(leaveApprovalHistory)
      .leftJoin(users, or(eq(leaveApprovalHistory.approverId, users.id), eq(leaveApprovalHistory.approverUserId, users.id)))
      .where(eq(leaveApprovalHistory.applicationId, appId))
      .orderBy(sql`COALESCE(${leaveApprovalHistory.actionDate}, ${appRow.application.submittedAt})`);

    const fullApp = {
      ...appRow.application,
      employeeName: appRow.employee.fullName,
      employeeCode: appRow.employee.employeeId,
      departmentName: appRow.department?.departmentName || '—',
      leaveTypeName: appRow.leaveType.leaveName,
      leaveTypeCode: appRow.leaveType.leaveCode,
      colorCode: appRow.leaveType.colorCode,
      days,
      history: history.map((h: any) => ({
        ...h.history,
        actionDate: h.history.actionDate || h.history.actionAt || appRow.application.submittedAt || null,
        approverName: h.approver ? `${h.approver.firstName} ${h.approver.lastName}` : 'System',
      })),
    };

    res.json({ application: fullApp });
  } catch (error: any) {
    console.error('Error fetching application details:', error);
    res.status(500).json({ error: error.message || 'Failed to load application' });
  }
});

// ==========================================
// 8. APPROVAL & CANCELLATION ENGINE
// ==========================================

// Approve Leave Application
leaveRouter.post('/approvals/:id/approve', async (req: AuthRequest, res) => {
  try {
    const appId = req.params.id;
    const { comments } = req.body;

    const [app] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, appId));
    if (!app) return res.status(404).json({ error: 'Leave application not found' });

    if (app.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ error: `Application cannot be approved in '${app.status}' status` });
    }

    const [lt] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, app.leaveTypeId));
    const [emp] = await db.select().from(employees).where(eq(employees.id, app.employeeId));

    // Fetch entitlement
    const [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, app.employeeId),
          eq(leaveEntitlements.leaveTypeId, app.leaveTypeId),
          eq(leaveEntitlements.leaveYearId, app.leaveYearId)
        )
      );

    const workingDays = Number(app.workingDaysDeducted);
    const balanceBefore = ent ? Number(ent.closingBalance || 0) : 0;

    // Strict balance check unless unpaid or allow negative balance
    if (lt && lt.paidOrUnpaid !== 'UNPAID' && !lt.allowNegativeBalance && balanceBefore < workingDays) {
      return res.status(400).json({
        error: `Cannot approve: Insufficient balance at approval time! Available: ${balanceBefore}, Required: ${workingDays}`,
      });
    }

    // Mutual Exclusion: If attendance is marked, leave cannot be approved
    const attConflict = await checkAttendanceConflict(
      app.employeeId,
      app.fromDate,
      app.toDate,
      Boolean(app.isHalfDay)
    );
    if (attConflict.hasConflict) {
      return res.status(400).json({
        error: `Cannot approve leave: Attendance is already marked on ${attConflict.conflictDates.join(', ')}. As per standard HR rules, leave and attendance are mutually exclusive. Attendance must be cleared or regularized before approving leave.`,
        conflictDates: attConflict.conflictDates,
      });
    }

    const actorUserId = req.dbUser?.id || null;
    const approvedApp = await db.transaction(async (tx) => {
      // Atomic status guard prevents double-approval & duplicate deduction on concurrent requests
      const [claimed] = await tx
        .update(leaveApplications)
        .set({
          status: 'APPROVED',
          approvalStatus: 'APPROVED',
          approvedBy: actorUserId,
          approvedAt: new Date(),
          approvalRemarks: comments || 'Approved',
          updatedAt: new Date(),
        })
        .where(and(eq(leaveApplications.id, appId), eq(leaveApplications.status, 'PENDING_APPROVAL')))
        .returning();

      if (!claimed) {
        return null;
      }

      await applyApprovedLeaveEffectsInTx(tx, {
        app: claimed,
        leaveType: lt,
        employee: emp,
        actorUserId,
      });

      await tx.insert(leaveApprovalHistory).values({
        applicationId: claimed.id,
        approverId: actorUserId,
        approverUserId: actorUserId,
        levelOrder: claimed.currentLevelOrder || 1,
        levelName: 'Department Head / Authorized Approver',
        action: 'APPROVED',
        comments: comments || 'Leave application approved',
        previousStatus: 'PENDING_APPROVAL',
        newStatus: 'APPROVED',
        actionDate: new Date(),
      });

      return claimed;
    });

    if (!approvedApp) {
      return res.status(409).json({
        error: 'Leave application was already processed by another request.',
      });
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_applications',
      recordId: app.id,
      newState: { status: 'APPROVED', approvedBy: req.dbUser?.id, comments },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: `Leave application ${app.applicationNumber} approved successfully.`,
      application: approvedApp,
    });
  } catch (error: any) {
    console.error('Error approving leave:', error);
    res.status(500).json({ error: error.message || 'Failed to approve leave application' });
  }
});

// Reject Leave Application
leaveRouter.post('/approvals/:id/reject', async (req: AuthRequest, res) => {
  try {
    const appId = req.params.id;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({ error: 'Rejection reason is required' });
    }

    const [app] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, appId));
    if (!app) return res.status(404).json({ error: 'Leave application not found' });

    if (app.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ error: `Application cannot be rejected in '${app.status}' status` });
    }

    const workingDays = Number(app.workingDaysDeducted);
    const actorUserId = req.dbUser?.id || null;

    const rejectedApp = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(leaveApplications)
        .set({
          status: 'REJECTED',
          approvalStatus: 'REJECTED',
          rejectedBy: actorUserId,
          rejectedAt: new Date(),
          rejectionReason: reason.trim(),
          updatedAt: new Date(),
        })
        .where(and(eq(leaveApplications.id, appId), eq(leaveApplications.status, 'PENDING_APPROVAL')))
        .returning();

      if (!claimed) return null;

      await releasePendingLeaveHold(tx, {
        employeeId: claimed.employeeId,
        leaveTypeId: claimed.leaveTypeId,
        leaveYearId: claimed.leaveYearId,
        workingDays,
      });

      await tx.insert(leaveApprovalHistory).values({
        applicationId: claimed.id,
        approverId: actorUserId,
        approverUserId: actorUserId,
        levelOrder: claimed.currentLevelOrder || 1,
        levelName: 'Approving Authority',
        action: 'REJECTED',
        comments: reason.trim(),
        previousStatus: 'PENDING_APPROVAL',
        newStatus: 'REJECTED',
        actionDate: new Date(),
      });

      return claimed;
    });

    if (!rejectedApp) {
      return res.status(409).json({
        error: 'Leave application was already processed by another request.',
      });
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_applications',
      recordId: app.id,
      newState: { status: 'REJECTED', reason },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: `Leave application ${app.applicationNumber} rejected.`,
      application: rejectedApp,
    });
  } catch (error: any) {
    console.error('Error rejecting leave application:', error);
    res.status(500).json({ error: error.message || 'Failed to reject leave application' });
  }
});

// Request Cancellation of Leave Application
leaveRouter.patch('/applications/:id/cancel', async (req: AuthRequest, res) => {
  try {
    const appId = req.params.id;
    const { reason } = req.body;

    const [app] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, appId));
    if (!app) return res.status(404).json({ error: 'Leave application not found' });

    const actorUserId = req.dbUser?.id || null;

    if (app.status === 'PENDING_APPROVAL') {
      const workingDays = Number(app.workingDaysDeducted);

      const updated = await db.transaction(async (tx) => {
        const [claimed] = await tx
          .update(leaveApplications)
          .set({
            status: 'WITHDRAWN',
            cancellationStatus: 'APPROVED',
            cancellationReason: reason || 'Withdrawn by applicant',
            cancellationDate: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(leaveApplications.id, appId), eq(leaveApplications.status, 'PENDING_APPROVAL')))
          .returning();

        if (!claimed) return null;

        await releasePendingLeaveHold(tx, {
          employeeId: claimed.employeeId,
          leaveTypeId: claimed.leaveTypeId,
          leaveYearId: claimed.leaveYearId,
          workingDays,
        });

        await tx.insert(leaveApprovalHistory).values({
          applicationId: claimed.id,
          approverId: actorUserId,
          approverUserId: actorUserId,
          levelOrder: 1,
          levelName: 'Employee',
          action: 'WITHDRAWN',
          comments: reason || 'Withdrawn before approval',
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'WITHDRAWN',
          actionDate: new Date(),
        });

        return claimed;
      });

      if (!updated) {
        return res.status(409).json({ error: 'Leave application status changed while cancelling.' });
      }

      return res.json({
        success: true,
        message: 'Leave application withdrawn successfully.',
        application: updated,
      });
    }

    if (app.status === 'APPROVED') {
      const updated = await db.transaction(async (tx) => {
        const [claimed] = await tx
          .update(leaveApplications)
          .set({
            cancellationStatus: 'REQUESTED',
            cancellationReason: reason || 'Cancellation requested by user',
            cancellationDate: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(leaveApplications.id, appId), eq(leaveApplications.status, 'APPROVED')))
          .returning();

        if (!claimed) return null;

        await tx.insert(leaveApprovalHistory).values({
          applicationId: claimed.id,
          approverId: actorUserId,
          approverUserId: actorUserId,
          levelOrder: 1,
          levelName: 'Applicant',
          action: 'CANCELLED',
          comments: reason || 'Cancellation approval requested',
          previousStatus: 'APPROVED',
          newStatus: 'CANCELLATION_REQUESTED',
          actionDate: new Date(),
        });

        return claimed;
      });

      if (!updated) {
        return res.status(409).json({ error: 'Leave application status changed while requesting cancellation.' });
      }

      return res.json({
        success: true,
        message: 'Cancellation request submitted for HR/manager approval.',
        application: updated,
      });
    }

    res.status(400).json({ error: `Cannot cancel application in '${app.status}' status` });
  } catch (error: any) {
    console.error('Error cancelling leave:', error);
    res.status(500).json({ error: error.message || 'Failed to cancel leave' });
  }
});

// Approve Leave Cancellation (Reversal of balance & attendance)
leaveRouter.post('/approvals/:id/cancellation-approve', async (req: AuthRequest, res) => {
  try {
    const appId = req.params.id;
    const { comments } = req.body;

    const [app] = await db.select().from(leaveApplications).where(eq(leaveApplications.id, appId));
    if (!app) return res.status(404).json({ error: 'Leave application not found' });

    if (app.cancellationStatus !== 'REQUESTED') {
      return res.status(400).json({ error: 'No cancellation request is pending for this application' });
    }

    const workingDays = Number(app.workingDaysDeducted);
    const actorUserId = req.dbUser?.id || null;

    const txResult = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(leaveApplications)
        .set({
          status: 'CANCELLED',
          cancellationStatus: 'APPROVED',
          cancellationApprovedBy: actorUserId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(leaveApplications.id, appId),
            eq(leaveApplications.cancellationStatus, 'REQUESTED')
          )
        )
        .returning();

      if (!claimed) return null;

      const [ent] = await tx
        .select()
        .from(leaveEntitlements)
        .where(
          and(
            eq(leaveEntitlements.employeeId, claimed.employeeId),
            eq(leaveEntitlements.leaveTypeId, claimed.leaveTypeId),
            eq(leaveEntitlements.leaveYearId, claimed.leaveYearId)
          )
        );

      const balanceBefore = ent ? Number(ent.closingBalance || 0) : 0;
      const balanceAfter = balanceBefore + workingDays;

      await tx.insert(leaveTransactions).values({
        employeeId: claimed.employeeId,
        leaveTypeId: claimed.leaveTypeId,
        leaveYearId: claimed.leaveYearId,
        transactionType: 'REVERSAL',
        quantity: String(workingDays.toFixed(2)),
        balanceBefore: String(balanceBefore.toFixed(2)),
        balanceAfter: String(balanceAfter.toFixed(2)),
        referenceType: 'LEAVE_APPLICATION',
        referenceId: claimed.id,
        remarks: `Cancellation reversal for application ${claimed.applicationNumber}`,
        createdBy: actorUserId,
      });

      if (ent) {
        await tx
          .update(leaveEntitlements)
          .set({
            consumed: sql`GREATEST(0, ${leaveEntitlements.consumed} - ${workingDays})`,
            closingBalance: sql`${leaveEntitlements.closingBalance} + ${workingDays}`,
            updatedAt: new Date(),
          })
          .where(eq(leaveEntitlements.id, ent.id));
      }

      await tx.insert(leaveApprovalHistory).values({
        applicationId: claimed.id,
        approverId: actorUserId,
        approverUserId: actorUserId,
        levelOrder: 1,
        levelName: 'HR Admin / Manager',
        action: 'CANCELLATION_APPROVED',
        comments: comments || 'Leave cancellation confirmed, balance restored.',
        previousStatus: 'APPROVED',
        newStatus: 'CANCELLED',
        actionDate: new Date(),
      });

      const applicationDays = await tx
        .select()
        .from(leaveApplicationDays)
        .where(and(eq(leaveApplicationDays.applicationId, claimed.id), eq(leaveApplicationDays.isCounted, true)));

      for (const d of applicationDays) {
        await tx
          .update(dailyAttendance)
          .set({
            isLeave: false,
            isHalfDay: false,
            leaveTypeCode: null,
            remarks: `Leave cancelled (${claimed.applicationNumber})`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(dailyAttendance.employeeId, claimed.employeeId),
              eq(dailyAttendance.attendanceDate, d.leaveDate),
              eq(dailyAttendance.isLeave, true)
            )
          );
      }

      return { claimed, applicationDays };
    });

    if (!txResult) {
      return res.status(409).json({ error: 'Cancellation request was already processed.' });
    }

    const { claimed: updated, applicationDays } = txResult;

    for (const d of applicationDays) {
      // Re-evaluate authoritative attendance for this date (shift, punches, rest days, or absence)
      try {
        await processEmployeeDailyAttendance(app.employeeId, d.leaveDate, req.dbUser?.id);
      } catch (procErr) {
        console.warn(`Could not recalculate attendance for ${d.leaveDate}:`, procErr);
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_applications',
      recordId: app.id,
      newState: { status: 'CANCELLED', comments },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: `Leave application ${app.applicationNumber} cancelled. ${workingDays} days restored to balance.`,
      application: updated,
    });
  } catch (error: any) {
    console.error('Error approving leave cancellation:', error);
    res.status(500).json({ error: error.message || 'Failed to approve cancellation' });
  }
});

// ==========================================
// 9. LEAVE ADJUSTMENTS
// ==========================================
leaveRouter.get('/adjustments', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId } = req.query as Record<string, string>;

    let query = db
      .select({
        adjustment: leaveAdjustments,
        employee: employees,
        leaveType: leaveTypes,
        user: users,
      })
      .from(leaveAdjustments)
      .innerJoin(employees, eq(leaveAdjustments.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveAdjustments.leaveTypeId, leaveTypes.id))
      .leftJoin(users, eq(leaveAdjustments.adjustedBy, users.id));

    const conditions = [];
    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (employeeId) conditions.push(eq(leaveAdjustments.employeeId, employeeId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(leaveAdjustments.createdAt)).limit(100);

    const adjustments = rows.map((r: any) => ({
      ...r.adjustment,
      employeeName: r.employee.fullName,
      employeeCode: r.employee.employeeId,
      leaveTypeName: r.leaveType.leaveName,
      adjustedByName: r.user ? `${r.user.firstName} ${r.user.lastName}` : 'System',
    }));

    res.json({ adjustments });
  } catch (error: any) {
    console.error('Error fetching leave adjustments:', error);
    res.status(500).json({ error: error.message || 'Failed to load adjustments' });
  }
});

leaveRouter.post('/adjustments', async (req: AuthRequest, res) => {
  try {
    const { employeeId, leaveTypeId, leaveYearId, adjustmentType, quantity, reason, supportingDocumentUrl } = req.body;

    if (!employeeId || !leaveTypeId || !adjustmentType || !quantity || !reason) {
      return res.status(400).json({ error: 'Employee, leave type, adjustment type (CREDIT/DEBIT), quantity, and reason are required' });
    }

    const qty = Number(quantity);
    if (qty <= 0) {
      return res.status(400).json({ error: 'Quantity must be greater than zero' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    if (isEmployeeProfileLocked(emp)) {
      return res.status(403).json({
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot create a leave adjustment for an inactive/separated employee.',
      });
    }

    let targetYearId = leaveYearId;
    if (!targetYearId) {
      const [currYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, emp.companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);
      targetYearId = currYear?.id;
    }

    if (!targetYearId) {
      return res.status(400).json({ error: 'No active leave year found' });
    }

    // Get current entitlement
    let [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, employeeId),
          eq(leaveEntitlements.leaveTypeId, leaveTypeId),
          eq(leaveEntitlements.leaveYearId, targetYearId)
        )
      );

    const currentClosing = ent ? Number(ent.closingBalance || 0) : 0;
    const signedQty = adjustmentType === 'CREDIT' ? qty : -qty;

    if (adjustmentType === 'DEBIT' && currentClosing < qty) {
      return res.status(400).json({
        error: `Cannot debit: Current closing balance (${currentClosing}) is less than debit quantity (${qty})`,
      });
    }

    const balanceAfter = currentClosing + signedQty;
    const adjNumber = `ADJ-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;

    // 1. Create Adjustment record
    const [adjustment] = await db
      .insert(leaveAdjustments)
      .values({
        adjustmentNumber: adjNumber,
        employeeId,
        leaveTypeId,
        leaveYearId: targetYearId,
        adjustmentType,
        quantity: String(qty.toFixed(2)),
        reason: reason.trim(),
        supportingDocumentUrl: supportingDocumentUrl || null,
        status: 'APPROVED',
        adjustedBy: req.dbUser?.id || null,
      })
      .returning();

    // 2. Insert ledger transaction
    await db.insert(leaveTransactions).values({
      employeeId,
      leaveTypeId,
      leaveYearId: targetYearId,
      transactionType: adjustmentType === 'CREDIT' ? 'ADJUSTMENT_CREDIT' : 'ADJUSTMENT_DEBIT',
      quantity: String(signedQty.toFixed(2)),
      balanceBefore: String(currentClosing.toFixed(2)),
      balanceAfter: String(balanceAfter.toFixed(2)),
      referenceType: 'LEAVE_ADJUSTMENT',
      referenceId: adjustment.id,
      remarks: reason.trim(),
      createdBy: req.dbUser?.id || null,
    });

    // 3. Update Entitlement
    if (ent) {
      await db
        .update(leaveEntitlements)
        .set({
          adjustment: sql`${leaveEntitlements.adjustment} + ${signedQty}`,
          closingBalance: sql`${leaveEntitlements.closingBalance} + ${signedQty}`,
          updatedAt: new Date(),
        })
        .where(eq(leaveEntitlements.id, ent.id));
    } else {
      await db.insert(leaveEntitlements).values({
        employeeId,
        leaveTypeId,
        leaveYearId: targetYearId,
        entitledDays: '0.00',
        openingBalance: '0.00',
        carriedForward: '0.00',
        adjustment: String(signedQty),
        closingBalance: String(balanceAfter),
      });
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_adjustments',
      recordId: adjustment.id,
      newState: adjustment,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      success: true,
      message: `Adjustment ${adjustment.adjustmentNumber} recorded: ${adjustmentType} of ${qty} days.`,
      adjustment,
    });
  } catch (error: any) {
    console.error('Error creating leave adjustment:', error);
    res.status(500).json({ error: error.message || 'Failed to create adjustment' });
  }
});

// ==========================================
// 10. LEAVE ENCASHMENTS
// ==========================================
leaveRouter.get('/encashments', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId } = req.query as Record<string, string>;

    let query = db
      .select({
        encashment: leaveEncashments,
        employee: employees,
        leaveType: leaveTypes,
        user: users,
      })
      .from(leaveEncashments)
      .innerJoin(employees, eq(leaveEncashments.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveEncashments.leaveTypeId, leaveTypes.id))
      .leftJoin(users, eq(leaveEncashments.approvedBy, users.id));

    const conditions = [];
    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (employeeId) conditions.push(eq(leaveEncashments.employeeId, employeeId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(leaveEncashments.createdAt)).limit(100);

    const encashments = rows.map((r: any) => ({
      ...r.encashment,
      employeeName: r.employee.fullName,
      employeeCode: r.employee.employeeId,
      leaveTypeName: r.leaveType.leaveName,
      approvedByName: r.user ? `${r.user.firstName} ${r.user.lastName}` : null,
    }));

    res.json({ encashments });
  } catch (error: any) {
    console.error('Error fetching leave encashments:', error);
    res.status(500).json({ error: error.message || 'Failed to load encashments' });
  }
});

leaveRouter.post('/encashments', async (req: AuthRequest, res) => {
  try {
    const { employeeId, leaveTypeId, leaveYearId, requestedDays, remarks } = req.body;

    if (!employeeId || !leaveTypeId || !requestedDays) {
      return res.status(400).json({ error: 'Employee, leave type, and requested days are required' });
    }

    const days = Number(requestedDays);
    if (days <= 0) {
      return res.status(400).json({ error: 'Requested days must be greater than zero' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) return res.status(404).json({ error: 'Employee not found' });
    if (isEmployeeProfileLocked(emp)) {
      return res.status(403).json({
        code: 'EMPLOYEE_INACTIVE',
        error: 'Cannot submit a leave encashment request for an inactive/separated employee.',
      });
    }

    const [lt] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, leaveTypeId));
    if (!lt) return res.status(404).json({ error: 'Leave type not found' });

    if (!lt.encashable) {
      return res.status(400).json({ error: `Leave type ${lt.leaveName} is not configured as encashable` });
    }

    let targetYearId = leaveYearId;
    if (!targetYearId) {
      const [currYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, emp.companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);
      targetYearId = currYear?.id;
    }

    if (!targetYearId) {
      return res.status(400).json({ error: 'No active leave year found' });
    }

    // Check balance
    const [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, employeeId),
          eq(leaveEntitlements.leaveTypeId, leaveTypeId),
          eq(leaveEntitlements.leaveYearId, targetYearId)
        )
      );

    const currentClosing = ent ? Number(ent.closingBalance || 0) : 0;
    if (currentClosing < days) {
      return res.status(400).json({
        error: `Insufficient balance: Current available is ${currentClosing} days, requested ${days} days for encashment.`,
      });
    }

    const encNumber = `ENC-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;

    const [encashment] = await db
      .insert(leaveEncashments)
      .values({
        encashmentNumber: encNumber,
        employeeId,
        leaveTypeId,
        leaveYearId: targetYearId,
        requestedDays: String(days.toFixed(2)),
        encashmentDate: new Date().toISOString().split('T')[0],
        status: 'PENDING',
        remarks: remarks || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Leave',
      tableName: 'leave_encashments',
      recordId: encashment.id,
      newState: encashment,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      success: true,
      message: `Encashment request ${encashment.encashmentNumber} submitted for approval.`,
      encashment,
    });
  } catch (error: any) {
    console.error('Error submitting encashment:', error);
    res.status(500).json({ error: error.message || 'Failed to submit encashment' });
  }
});

leaveRouter.post('/encashments/:id/approve', async (req: AuthRequest, res) => {
  try {
    const encId = req.params.id;
    const { approvedDays, remarks } = req.body;

    const [enc] = await db.select().from(leaveEncashments).where(eq(leaveEncashments.id, encId));
    if (!enc) return res.status(404).json({ error: 'Encashment record not found' });

    if (enc.status !== 'PENDING') {
      return res.status(400).json({ error: `Encashment cannot be approved in '${enc.status}' status` });
    }

    const daysToApprove = Number(approvedDays || enc.requestedDays);

    // Entitlement balance
    const [ent] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, enc.employeeId),
          eq(leaveEntitlements.leaveTypeId, enc.leaveTypeId),
          eq(leaveEntitlements.leaveYearId, enc.leaveYearId)
        )
      );

    const balanceBefore = ent ? Number(ent.closingBalance || 0) : 0;
    if (balanceBefore < daysToApprove) {
      return res.status(400).json({
        error: `Insufficient balance: Current available balance (${balanceBefore}) is less than approved encashment days (${daysToApprove})`,
      });
    }

    const balanceAfter = balanceBefore - daysToApprove;

    // 1. Update Encashment
    const [approvedEnc] = await db
      .update(leaveEncashments)
      .set({
        status: 'APPROVED',
        approvedDays: String(daysToApprove.toFixed(2)),
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        remarks: remarks || enc.remarks,
        updatedAt: new Date(),
      })
      .where(eq(leaveEncashments.id, encId))
      .returning();

    // 2. Insert ENCASHMENT ledger transaction
    await db.insert(leaveTransactions).values({
      employeeId: enc.employeeId,
      leaveTypeId: enc.leaveTypeId,
      leaveYearId: enc.leaveYearId,
      transactionType: 'ENCASHMENT',
      quantity: String((-daysToApprove).toFixed(2)),
      balanceBefore: String(balanceBefore.toFixed(2)),
      balanceAfter: String(balanceAfter.toFixed(2)),
      referenceType: 'LEAVE_ENCASHMENT',
      referenceId: enc.id,
      remarks: `Approved leave encashment ${enc.encashmentNumber} (${daysToApprove} days)`,
      createdBy: req.dbUser?.id || null,
    });

    // 3. Update Entitlement: increase encashed, decrease closingBalance
    if (ent) {
      await db
        .update(leaveEntitlements)
        .set({
          encashed: sql`${leaveEntitlements.encashed} + ${daysToApprove}`,
          closingBalance: sql`${leaveEntitlements.closingBalance} - ${daysToApprove}`,
          updatedAt: new Date(),
        })
        .where(eq(leaveEntitlements.id, ent.id));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Leave',
      tableName: 'leave_encashments',
      recordId: enc.id,
      newState: approvedEnc,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: `Encashment ${enc.encashmentNumber} approved for ${daysToApprove} days. Balance deducted in ledger.`,
      encashment: approvedEnc,
    });
  } catch (error: any) {
    console.error('Error approving encashment:', error);
    res.status(500).json({ error: error.message || 'Failed to approve encashment' });
  }
});

// Mark Encashment as Processed for Payroll
leaveRouter.post('/encashments/:id/process', async (req: AuthRequest, res) => {
  try {
    const encId = req.params.id;
    const { payrollPeriodId, remarks } = req.body;

    const [enc] = await db.select().from(leaveEncashments).where(eq(leaveEncashments.id, encId));
    if (!enc) return res.status(404).json({ error: 'Encashment record not found' });

    if (enc.status !== 'APPROVED') {
      return res.status(400).json({ error: 'Only approved encashments can be processed for payroll' });
    }

    const [updated] = await db
      .update(leaveEncashments)
      .set({
        status: 'PROCESSED',
        payrollPeriodId: payrollPeriodId || null,
        remarks: remarks || enc.remarks,
        updatedAt: new Date(),
      })
      .where(eq(leaveEncashments.id, encId))
      .returning();

    res.json({
      success: true,
      message: `Encashment ${enc.encashmentNumber} marked as PROCESSED for payroll.`,
      encashment: updated,
    });
  } catch (error: any) {
    console.error('Error processing encashment for payroll:', error);
    res.status(500).json({ error: error.message || 'Failed to process encashment' });
  }
});

// ==========================================
// 11. LEAVE CALENDAR
// ==========================================
leaveRouter.get('/calendar', async (req: AuthRequest, res) => {
  try {
    const { companyId, departmentId, locationId, leaveTypeId, startDate, endDate } = req.query as Record<string, string>;

    const start = startDate || new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];
    const end = endDate || new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0];

    // 1. Fetch approved and pending leaves with day itemizations
    const leaveConditions = [
      gte(leaveApplicationDays.leaveDate, start),
      lte(leaveApplicationDays.leaveDate, end),
      eq(leaveApplicationDays.isCounted, true),
      inArray(leaveApplications.status, ['APPROVED', 'PENDING_APPROVAL']),
    ];
    if (companyId) leaveConditions.push(eq(employees.companyId, companyId));
    if (departmentId) leaveConditions.push(eq(employees.departmentId, departmentId));
    if (locationId) leaveConditions.push(eq(employees.locationId, locationId));
    if (leaveTypeId) leaveConditions.push(eq(leaveApplications.leaveTypeId, leaveTypeId));

    const leaveRows = await db
      .select({
        day: leaveApplicationDays,
        application: leaveApplications,
        employee: employees,
        leaveType: leaveTypes,
        department: departments,
      })
      .from(leaveApplicationDays)
      .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...leaveConditions));

    // 2. Fetch company holidays in this range
    const holidayConditions = [
      gte(holidays.holidayDate, start),
      lte(holidays.holidayDate, end),
    ];
    if (companyId) {
      holidayConditions.push(eq(workCalendars.companyId, companyId));
    }

    const holidayRows = await db
      .select({
        holiday: holidays,
        calendar: workCalendars,
      })
      .from(holidays)
      .innerJoin(workCalendars, eq(holidays.calendarId, workCalendars.id))
      .where(and(...holidayConditions));

    const calendarLeaves = leaveRows.map((r: any) => ({
      id: r.day.id,
      applicationId: r.application.id,
      applicationNumber: r.application.applicationNumber,
      date: r.day.leaveDate,
      employeeId: r.employee.id,
      employeeName: r.employee.fullName,
      employeeCode: r.employee.employeeId,
      departmentName: r.department?.departmentName || '—',
      leaveTypeName: r.leaveType.leaveName,
      leaveTypeCode: r.leaveType.leaveCode,
      colorCode: r.leaveType.colorCode,
      dayType: r.day.dayType,
      leaveUnits: r.day.leaveUnits,
      status: r.application.status,
    }));

    const calendarHolidays = holidayRows.map((h: any) => ({
      id: h.holiday.id,
      holidayName: h.holiday.holidayName,
      holidayType: h.holiday.holidayType,
      date: h.holiday.holidayDate,
      calendarName: h.calendar.calendarName,
    }));

    res.json({
      startDate: start,
      endDate: end,
      leaves: calendarLeaves,
      holidays: calendarHolidays,
    });
  } catch (error: any) {
    console.error('Error fetching leave calendar:', error);
    res.status(500).json({ error: error.message || 'Failed to load calendar' });
  }
});

// ==========================================
// 12. LEAVE REPORTS & LEDGER
// ==========================================
leaveRouter.get('/reports/ledger', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, leaveTypeId, leaveYearId, transactionType, startDate, endDate, limit } = req.query as Record<
      string,
      string
    >;

    let query = db
      .select({
        transaction: leaveTransactions,
        employee: employees,
        leaveType: leaveTypes,
        leaveYear: leaveYears,
        user: users,
      })
      .from(leaveTransactions)
      .innerJoin(employees, eq(leaveTransactions.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveTransactions.leaveTypeId, leaveTypes.id))
      .innerJoin(leaveYears, eq(leaveTransactions.leaveYearId, leaveYears.id))
      .leftJoin(users, eq(leaveTransactions.createdBy, users.id));

    const conditions = [];
    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (employeeId) conditions.push(eq(leaveTransactions.employeeId, employeeId));
    if (leaveTypeId) conditions.push(eq(leaveTransactions.leaveTypeId, leaveTypeId));
    if (leaveYearId) conditions.push(eq(leaveTransactions.leaveYearId, leaveYearId));
    if (transactionType) conditions.push(eq(leaveTransactions.transactionType, transactionType));
    if (startDate) conditions.push(gte(leaveTransactions.transactionDate, new Date(startDate)));
    if (endDate) conditions.push(lte(leaveTransactions.transactionDate, new Date(endDate)));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(desc(leaveTransactions.transactionDate)).limit(Number(limit || 200));

    const ledger = rows.map((r: any) => ({
      ...r.transaction,
      employeeName: r.employee.fullName,
      employeeCode: r.employee.employeeId,
      leaveTypeName: r.leaveType.leaveName,
      leaveTypeCode: r.leaveType.leaveCode,
      createdByName: r.user ? `${r.user.firstName} ${r.user.lastName}` : 'System',
    }));

    res.json({ ledger });
  } catch (error: any) {
    console.error('Error fetching leave ledger:', error);
    res.status(500).json({ error: error.message || 'Failed to load ledger' });
  }
});

// Leave utilization & LWP reports
leaveRouter.get('/reports/utilization', async (req: AuthRequest, res) => {
  try {
    const { companyId, leaveYearId, departmentId } = req.query as Record<string, string>;

    let query = db
      .select({
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        leaveTypeId: leaveTypes.id,
        leaveTypeName: leaveTypes.leaveName,
        leaveTypeCode: leaveTypes.leaveCode,
        totalEntitled: sql<number>`SUM(CAST(${leaveEntitlements.entitledDays} AS NUMERIC))`,
        totalAccrued: sql<number>`SUM(CAST(${leaveEntitlements.accrued} AS NUMERIC))`,
        totalConsumed: sql<number>`SUM(CAST(${leaveEntitlements.consumed} AS NUMERIC))`,
        totalEncashed: sql<number>`SUM(CAST(${leaveEntitlements.encashed} AS NUMERIC))`,
        totalClosing: sql<number>`SUM(CAST(${leaveEntitlements.closingBalance} AS NUMERIC))`,
      })
      .from(leaveEntitlements)
      .innerJoin(employees, eq(leaveEntitlements.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id));

    const conditions = [];
    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (leaveYearId) conditions.push(eq(leaveEntitlements.leaveYearId, leaveYearId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.groupBy(
      employees.departmentId,
      departments.departmentName,
      leaveTypes.id,
      leaveTypes.leaveName,
      leaveTypes.leaveCode
    );

    res.json({ utilization: rows });
  } catch (error: any) {
    console.error('Error fetching leave utilization report:', error);
    res.status(500).json({ error: error.message || 'Failed to load utilization report' });
  }
});

// Leave Without Pay (LWP) report
leaveRouter.get('/reports/lwp', async (req: AuthRequest, res) => {
  try {
    const { companyId, startDate, endDate } = req.query as Record<string, string>;

    const lwpConditions = [
      eq(leaveTypes.paidOrUnpaid, 'UNPAID'),
      eq(leaveApplications.status, 'APPROVED'),
    ];
    if (companyId) lwpConditions.push(eq(employees.companyId, companyId));
    if (startDate) lwpConditions.push(gte(leaveApplications.fromDate, startDate));
    if (endDate) lwpConditions.push(lte(leaveApplications.toDate, endDate));

    const rows = await db
      .select({
        application: leaveApplications,
        employee: employees,
        department: departments,
        leaveType: leaveTypes,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...lwpConditions))
      .orderBy(desc(leaveApplications.fromDate));

    const lwpRecords = rows.map((r: any) => ({
      applicationId: r.application.id,
      applicationNumber: r.application.applicationNumber,
      employeeId: r.employee.id,
      employeeName: r.employee.fullName,
      employeeCode: r.employee.employeeId,
      departmentName: r.department?.departmentName || '—',
      fromDate: r.application.fromDate,
      toDate: r.application.toDate,
      unpaidDays: r.application.workingDaysDeducted,
      reason: r.application.reason,
      approvedAt: r.application.approvedAt,
    }));

    res.json({ lwpRecords });
  } catch (error: any) {
    console.error('Error fetching LWP report:', error);
    res.status(500).json({ error: error.message || 'Failed to load LWP report' });
  }
});

// ==========================================
// 13. SEED DEFAULT LEAVE CONFIGURATION
// ==========================================
leaveRouter.post('/seed-defaults', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const companyId = req.body.companyId;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const cycleType = req.body.leaveCycleType
      ? await setCompanyLeaveCycle(companyId, req.body.leaveCycleType, req.dbUser?.id || null)
      : await getCompanyLeaveCycle(companyId);

    // 1. Create or get Active Leave Year matching Fiscal (July-June) or Calendar (Jan-Dec) cycle
    const year = await ensureLeaveYearForCycle(companyId, cycleType, req.dbUser?.id || null, true);

    // 2. Seed standard leave types
    const defaultTypes = [
      {
        leaveCode: 'AL',
        leaveName: 'Annual Leave',
        description: 'Earned statutory paid annual vacation leave with carry-forward & encashment support.',
        paidOrUnpaid: 'PAID',
        annualQuota: '14.00',
        carryForwardAllowed: true,
        maximumCarryForward: '14.00',
        encashable: true,
        halfDayAllowed: true,
        colorCode: '#2563EB',
      },
      {
        leaveCode: 'CL',
        leaveName: 'Casual Leave',
        description: 'Short-duration leave for urgent personal errands or unannounced contingencies.',
        paidOrUnpaid: 'PAID',
        annualQuota: '10.00',
        carryForwardAllowed: false,
        encashable: false,
        halfDayAllowed: true,
        colorCode: '#059669',
      },
      {
        leaveCode: 'SL',
        leaveName: 'Sick Leave',
        description: 'Medical and health recuperation leave. Doctor certificate required for > 2 days.',
        paidOrUnpaid: 'PAID',
        annualQuota: '8.00',
        medicalDocumentRequired: true,
        carryForwardAllowed: false,
        encashable: false,
        halfDayAllowed: true,
        colorCode: '#DC2626',
      },
      {
        leaveCode: 'ML',
        leaveName: 'Maternity Leave',
        description: 'Statutory 90-day fully paid maternity benefit for female staff.',
        paidOrUnpaid: 'PAID',
        annualQuota: '90.00',
        applicableGender: 'FEMALE',
        attachmentRequired: true,
        medicalDocumentRequired: true,
        carryForwardAllowed: false,
        encashable: false,
        halfDayAllowed: false,
        colorCode: '#DB2777',
      },
      {
        leaveCode: 'PL',
        leaveName: 'Paternity Leave',
        description: 'Paid parental leave on the birth of a newborn child for male staff.',
        paidOrUnpaid: 'PAID',
        annualQuota: '10.00',
        applicableGender: 'MALE',
        attachmentRequired: true,
        carryForwardAllowed: false,
        encashable: false,
        halfDayAllowed: false,
        colorCode: '#4F46E5',
      },
      {
        leaveCode: 'LWP',
        leaveName: 'Leave Without Pay',
        description: 'Approved unpaid absence. Duly communicated to Payroll for salary adjustment.',
        paidOrUnpaid: 'UNPAID',
        annualQuota: '0.00',
        allowNegativeBalance: true,
        carryForwardAllowed: false,
        encashable: false,
        halfDayAllowed: true,
        colorCode: '#4B5563',
      },
      {
        leaveCode: 'HL',
        leaveName: 'Hajj / Pilgrimage Leave',
        description: 'Special religious observance leave granted once in entire employment tenure.',
        paidOrUnpaid: 'PAID',
        annualQuota: '40.00',
        attachmentRequired: true,
        carryForwardAllowed: false,
        encashable: false,
        halfDayAllowed: false,
        colorCode: '#D97706',
      },
    ];

    const seededTypes: any[] = [];
    for (const dt of defaultTypes) {
      let [existing] = await db
        .select()
        .from(leaveTypes)
        .where(and(eq(leaveTypes.companyId, companyId), eq(leaveTypes.leaveCode, dt.leaveCode)));

      if (!existing) {
        const [created] = await db
          .insert(leaveTypes)
          .values({
            companyId,
            leaveCode: dt.leaveCode,
            leaveName: dt.leaveName,
            description: dt.description,
            paidOrUnpaid: dt.paidOrUnpaid as any,
            unitType: 'DAYS',
            annualQuota: dt.annualQuota,
            carryForwardAllowed: dt.carryForwardAllowed,
            maximumCarryForward: (dt as any).maximumCarryForward || '0.00',
            encashable: dt.encashable,
            halfDayAllowed: dt.halfDayAllowed,
            medicalDocumentRequired: Boolean((dt as any).medicalDocumentRequired),
            attachmentRequired: Boolean((dt as any).attachmentRequired),
            applicableGender: (dt as any).applicableGender || 'ALL',
            colorCode: dt.colorCode,
            allowNegativeBalance: Boolean((dt as any).allowNegativeBalance),
            createdBy: req.dbUser?.id || null,
          })
          .returning();
        existing = created;
      }
      seededTypes.push(existing);
    }

    // 3. Seed default policies for AL, CL, SL
    for (const lt of seededTypes) {
      let [existingPol] = await db
        .select()
        .from(leavePolicies)
        .where(and(eq(leavePolicies.companyId, companyId), eq(leavePolicies.leaveTypeId, lt.id)));

      if (!existingPol) {
        await db.insert(leavePolicies).values({
          companyId,
          leaveTypeId: lt.id,
          policyCode: `POL-${lt.leaveCode}-STD`,
          policyName: `Standard ${lt.leaveName} Policy`,
          entitlementAmount: String(lt.annualQuota),
          entitlementFrequency: 'ANNUAL',
          accrualFrequency: lt.leaveCode === 'AL' ? 'MONTHLY' : 'ANNUAL_FRONT_LOAD',
          accrualStartRule: 'IMMEDIATE',
          accrualMethod: lt.leaveCode === 'AL' ? 'EQUAL_MONTHLY' : 'FRONT_LOADED',
          carryForwardRule: lt.carryForwardAllowed ? 'CAPPED_DAYS' : 'NONE',
          maxCarryForwardDays: String(lt.maximumCarryForward || '0.00'),
          encashmentRule: lt.encashable ? 'AT_YEAR_END' : 'NOT_ALLOWED',
          minBalanceForEncashment: lt.encashable ? '7.00' : '0.00',
          maxEncashmentDays: lt.encashable ? '7.00' : '0.00',
          maximumBalance: lt.leaveCode === 'AL' ? '28.00' : '20.00',
          minimumNoticeDays: lt.leaveCode === 'AL' ? 3 : 0,
          documentationRequirement: lt.medicalDocumentRequired ? 'BEYOND_X_DAYS' : 'NONE',
          documentationMinDays: 2,
          createdBy: req.dbUser?.id || null,
        });
      }
    }

    // 4. Initialize sample employee entitlements and opening balances
    const activeEmployees = await db
      .select()
      .from(employees)
      .where(and(eq(employees.companyId, companyId), eq(employees.status, 'ACTIVE')));

    let initializedCount = 0;
    for (const emp of activeEmployees) {
      for (const lt of seededTypes) {
        if (lt.leaveCode === 'LWP' || lt.leaveCode === 'HL') continue;
        if (lt.applicableGender && lt.applicableGender !== 'ALL' && emp.gender) {
          if (lt.applicableGender.toUpperCase() !== emp.gender.toUpperCase()) continue;
        }

        const [existingEnt] = await db
          .select()
          .from(leaveEntitlements)
          .where(
            and(
              eq(leaveEntitlements.employeeId, emp.id),
              eq(leaveEntitlements.leaveTypeId, lt.id),
              eq(leaveEntitlements.leaveYearId, year.id)
            )
          );

        if (!existingEnt) {
          const quota = Number(lt.annualQuota);
          // Allocate sample opening balance
          const opening = lt.leaveCode === 'AL' ? 5.0 : lt.leaveCode === 'CL' ? 3.0 : 4.0;
          const accrued = lt.leaveCode === 'AL' ? 8.0 : quota; // e.g. mid-year accrued
          const closing = opening + accrued;

          const [newEnt] = await db
            .insert(leaveEntitlements)
            .values({
              employeeId: emp.id,
              leaveTypeId: lt.id,
              leaveYearId: year.id,
              entitledDays: String(quota.toFixed(2)),
              openingBalance: String(opening.toFixed(2)),
              carriedForward: '0.00',
              accrued: String(accrued.toFixed(2)),
              closingBalance: String(closing.toFixed(2)),
            })
            .returning();

          // Write OPENING transaction
          await db.insert(leaveTransactions).values({
            employeeId: emp.id,
            leaveTypeId: lt.id,
            leaveYearId: year.id,
            transactionType: 'OPENING',
            quantity: String(opening.toFixed(2)),
            balanceBefore: '0.00',
            balanceAfter: String(opening.toFixed(2)),
            referenceType: 'MANUAL_OVERRIDE',
            remarks: `Initial opening balance for ${year.yearCode}`,
            createdBy: req.dbUser?.id || null,
          });

          // Write initial ACCRUAL transaction
          await db.insert(leaveTransactions).values({
            employeeId: emp.id,
            leaveTypeId: lt.id,
            leaveYearId: year.id,
            transactionType: 'ACCRUAL',
            quantity: String(accrued.toFixed(2)),
            balanceBefore: String(opening.toFixed(2)),
            balanceAfter: String(closing.toFixed(2)),
            referenceType: 'ACCRUAL_BATCH',
            remarks: `Year-to-date accrual for ${year.yearCode}`,
            createdBy: req.dbUser?.id || null,
          });

          initializedCount++;
        }
      }
    }

    res.json({
      success: true,
      message: `Default Leave setup initialized: Leave Year ${year.yearCode}, 7 standard leave types, policies, and ${initializedCount} employee entitlements seeded.`,
    });
  } catch (error: any) {
    console.error('Error seeding leave defaults:', error);
    res.status(500).json({ error: error.message || 'Failed to seed defaults' });
  }
});

// ==========================================
// LEAVE REPORTS SUITE (HR-LVH-01 .. HR-LBR-01)
// ==========================================
function getLeaveReportScopeCompanyId(req: AuthRequest): string | undefined {
  return req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
    ? req.user.companyId
    : undefined;
}

function getDefaultYearRange(yearParam?: unknown): { year: number; fromDate: string; toDate: string } {
  const now = new Date();
  const parsedYear = parseInt(String(yearParam || ''), 10);
  const year = Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
    ? parsedYear
    : now.getUTCFullYear();
  return { year, fromDate: `${year}-01-01`, toDate: `${year}-12-31` };
}

async function fetchLeaveReportFilterOptions(userScopeCompanyId?: string, targetCompId?: string) {
  const effectiveCompId = userScopeCompanyId || targetCompId || undefined;
  const [companyRows, deptRows, typeRows, yearRows] = await Promise.all([
    db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName)),
    db
      .select({ id: departments.id, departmentName: departments.departmentName })
      .from(departments)
      .where(effectiveCompId ? or(eq(departments.companyId, effectiveCompId), isNull(departments.companyId)) : sql`TRUE`)
      .orderBy(asc(departments.departmentName)),
    db
      .select({
        id: leaveTypes.id,
        leaveCode: leaveTypes.leaveCode,
        leaveName: leaveTypes.leaveName,
        paidOrUnpaid: leaveTypes.paidOrUnpaid,
        annualQuota: leaveTypes.annualQuota,
        colorCode: leaveTypes.colorCode,
      })
      .from(leaveTypes)
      .where(
        and(
          eq(leaveTypes.active, true),
          effectiveCompId ? or(isNull(leaveTypes.companyId), eq(leaveTypes.companyId, effectiveCompId)) : sql`TRUE`
        )
      )
      .orderBy(asc(leaveTypes.leaveCode)),
    db
      .select({
        id: leaveYears.id,
        yearCode: leaveYears.yearCode,
        yearName: leaveYears.yearName,
        startDate: leaveYears.startDate,
        endDate: leaveYears.endDate,
        isCurrent: leaveYears.isCurrent,
        companyId: leaveYears.companyId,
      })
      .from(leaveYears)
      .where(effectiveCompId ? eq(leaveYears.companyId, effectiveCompId) : sql`TRUE`)
      .orderBy(desc(leaveYears.startDate)),
  ]);
  return { companies: companyRows, departments: deptRows, leaveTypes: typeRows, leaveYears: yearRows };
}

async function queryLeaveApplicationsForReports(params: {
  targetCompId?: string;
  departmentId?: string | null;
  leaveTypeId?: string | null;
  statusFilter?: string | null;
  fromDate: string;
  toDate: string;
  employeeUuid?: string | null;
  search?: string;
}) {
  const conds: any[] = [
    lte(leaveApplications.fromDate, params.toDate),
    gte(leaveApplications.toDate, params.fromDate),
  ];
  if (params.targetCompId) conds.push(eq(employees.companyId, params.targetCompId));
  if (params.departmentId) conds.push(eq(employees.departmentId, params.departmentId));
  if (params.leaveTypeId) conds.push(eq(leaveApplications.leaveTypeId, params.leaveTypeId));
  if (params.employeeUuid) conds.push(eq(leaveApplications.employeeId, params.employeeUuid));
  if (params.statusFilter && params.statusFilter !== 'ALL') {
    conds.push(eq(leaveApplications.status, params.statusFilter));
  }

  const rows = await db
    .select({
      id: leaveApplications.id,
      applicationNumber: leaveApplications.applicationNumber,
      employeeId: leaveApplications.employeeId,
      employeeCode: employees.employeeId,
      employeeName: employees.fullName,
      companyId: employees.companyId,
      companyName: companies.companyName,
      departmentId: employees.departmentId,
      departmentName: departments.departmentName,
      designationName: designations.designationName,
      locationName: locations.locationName,
      leaveTypeId: leaveApplications.leaveTypeId,
      leaveTypeCode: leaveTypes.leaveCode,
      leaveTypeName: leaveTypes.leaveName,
      paidOrUnpaid: leaveTypes.paidOrUnpaid,
      leaveYearId: leaveApplications.leaveYearId,
      fromDate: leaveApplications.fromDate,
      toDate: leaveApplications.toDate,
      totalCalendarDays: leaveApplications.totalCalendarDays,
      workingDaysDeducted: leaveApplications.workingDaysDeducted,
      isHalfDay: leaveApplications.isHalfDay,
      halfDayType: leaveApplications.halfDayType,
      isHourly: leaveApplications.isHourly,
      requestedHours: leaveApplications.requestedHours,
      reason: leaveApplications.reason,
      status: leaveApplications.status,
      approvedAt: leaveApplications.approvedAt,
      approvalRemarks: leaveApplications.approvalRemarks,
      rejectionReason: leaveApplications.rejectionReason,
      submittedAt: leaveApplications.submittedAt,
    })
    .from(leaveApplications)
    .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
    .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
    .leftJoin(companies, eq(employees.companyId, companies.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(locations, eq(employees.locationId, locations.id))
    .where(and(...conds))
    .orderBy(desc(leaveApplications.fromDate), asc(employees.employeeId));

  const q = (params.search || '').trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (r) =>
      String(r.employeeCode || '').toLowerCase().includes(q) ||
      String(r.employeeName || '').toLowerCase().includes(q) ||
      String(r.applicationNumber || '').toLowerCase().includes(q) ||
      String(r.departmentName || '').toLowerCase().includes(q) ||
      String(r.leaveTypeName || '').toLowerCase().includes(q) ||
      String(r.leaveTypeCode || '').toLowerCase().includes(q)
  );
}

// 1. Employee-wise Leave History (HR-LVH-01)
leaveRouter.get('/reports/employee-history', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultYearRange(req.query.year);
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const leaveTypeId = sanitizeUuid(req.query.leaveTypeId);
    const statusFilter = (sanitizeString(req.query.status) || 'ALL').toUpperCase().slice(0, 30);
    const search = (sanitizeString(req.query.search) || '').slice(0, 100);
    const rawEmpSelector = (
      sanitizeString(req.query.employeeId) ||
      sanitizeString(req.query.employee) ||
      ''
    ).slice(0, 80);

    const [filters, empOptions] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          departmentName: departments.departmentName,
        })
        .from(employees)
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            departmentId ? eq(employees.departmentId, departmentId) : sql`TRUE`
          )
        )
        .orderBy(asc(employees.employeeId)),
    ]);

    let resolvedEmployeeUuid: string | null = null;
    let selectedEmployee: { id: string; employeeId: string; fullName: string; departmentName: string } | null = null;
    if (rawEmpSelector) {
      const resolved = resolveLeaveReportEmployee(empOptions, rawEmpSelector);
      if (resolved.notFound) {
        return res.status(404).json({
          error: `Selected employee (${rawEmpSelector}) was not found within your company scope.`,
        });
      }
      if (resolved.employee) {
        resolvedEmployeeUuid = resolved.employee.id;
        selectedEmployee = {
          id: resolved.employee.id,
          employeeId: resolved.employee.employeeId,
          fullName: resolved.employee.fullName,
          departmentName: normalizeDepartmentName(resolved.employee.departmentName),
        };
      }
    }

    const apps = await queryLeaveApplicationsForReports({
      targetCompId,
      departmentId,
      leaveTypeId,
      statusFilter,
      fromDate,
      toDate,
      employeeUuid: resolvedEmployeeUuid,
      search,
    });

    const report = buildEmployeeLeaveHistoryReport(apps);
    const companyName =
      filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities';

    res.json({
      meta: {
        formCode: 'HR-LVH-01',
        title: 'Employee-wise Leave History',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName,
        status: statusFilter,
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      employees: empOptions.map((e) => ({
        id: e.id,
        employeeId: e.employeeId,
        fullName: e.fullName,
        departmentName: normalizeDepartmentName(e.departmentName),
      })),
      selectedEmployee,
      ...report,
    });
  } catch (error: any) {
    console.error('[Employee Leave History Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Employee-wise Leave History.' });
  }
});

// 2. Monthly Leave Summary (HR-MLV-01)
leaveRouter.get('/reports/monthly-summary', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultYearRange(req.query.year);
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const leaveTypeId = sanitizeUuid(req.query.leaveTypeId);
    const statusFilter = (sanitizeString(req.query.status) || 'ALL').toUpperCase().slice(0, 30);

    const [filters, apps] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      queryLeaveApplicationsForReports({
        targetCompId,
        departmentId,
        leaveTypeId,
        statusFilter,
        fromDate,
        toDate,
      }),
    ]);

    const appIds = apps.map((a) => a.id);
    const daysByAppId = new Map<string, LeaveApplicationDayInput[]>();
    if (appIds.length > 0) {
      const dayRows = await db
        .select({
          applicationId: leaveApplicationDays.applicationId,
          leaveDate: leaveApplicationDays.leaveDate,
          leaveUnits: leaveApplicationDays.leaveUnits,
          isCounted: leaveApplicationDays.isCounted,
        })
        .from(leaveApplicationDays)
        .where(inArray(leaveApplicationDays.applicationId, appIds));
      for (const d of dayRows) {
        const list = daysByAppId.get(d.applicationId) || [];
        list.push(d);
        daysByAppId.set(d.applicationId, list);
      }
    }

    const report = buildMonthlyLeaveSummaryReport(apps, daysByAppId, fromDate, toDate);
    const companyName =
      filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities';

    res.json({
      meta: {
        formCode: 'HR-MLV-01',
        title: 'Monthly Leave Summary',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName,
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      ...report,
    });
  } catch (error: any) {
    console.error('[Monthly Leave Summary Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Monthly Leave Summary.' });
  }
});

// 3. Department-wise Leave Summary (HR-DLV-01)
leaveRouter.get('/reports/department-summary', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultYearRange(req.query.year);
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const leaveTypeId = sanitizeUuid(req.query.leaveTypeId);

    const [filters, apps, empHeadcounts] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      queryLeaveApplicationsForReports({
        targetCompId,
        departmentId,
        leaveTypeId,
        fromDate,
        toDate,
      }),
      db
        .select({
          departmentName: departments.departmentName,
          cnt: sql<number>`count(*)::int`,
        })
        .from(employees)
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .where(
          and(
            eq(employees.status, 'ACTIVE'),
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            departmentId ? eq(employees.departmentId, departmentId) : sql`TRUE`
          )
        )
        .groupBy(departments.departmentName),
    ]);

    const headcountMap = new Map<string, number>();
    for (const row of empHeadcounts) {
      const key = normalizeDepartmentName(row.departmentName);
      headcountMap.set(key, (headcountMap.get(key) || 0) + Number(row.cnt || 0));
    }

    const report = buildDepartmentLeaveSummaryReport(apps, headcountMap);
    const companyName =
      filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities';

    res.json({
      meta: {
        formCode: 'HR-DLV-01',
        title: 'Department-wise Leave Summary',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName,
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      ...report,
    });
  } catch (error: any) {
    console.error('[Department Leave Summary Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Department-wise Leave Summary.' });
  }
});

// 4. Leave Type-wise Summary (HR-TLV-01)
leaveRouter.get('/reports/type-summary', async (req: AuthRequest, res) => {
  try {
    const def = getDefaultYearRange(req.query.year);
    const fromDate = sanitizeDate(req.query.fromDate) || def.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || def.toDate;
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const paidFilter = (sanitizeString(req.query.paidOrUnpaid) || 'ALL').toUpperCase().slice(0, 12);

    const [filters, apps] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      queryLeaveApplicationsForReports({
        targetCompId,
        departmentId,
        fromDate,
        toDate,
      }),
    ]);

    const filteredTypes =
      paidFilter === 'PAID' || paidFilter === 'UNPAID'
        ? filters.leaveTypes.filter((t) => String(t.paidOrUnpaid || 'PAID').toUpperCase() === paidFilter)
        : filters.leaveTypes;
    const filteredApps =
      paidFilter === 'PAID' || paidFilter === 'UNPAID'
        ? apps.filter((a) => String(a.paidOrUnpaid || 'PAID').toUpperCase() === paidFilter)
        : apps;

    const report = buildLeaveTypeSummaryReport(filteredApps, filteredTypes);
    const companyName =
      filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities';

    res.json({
      meta: {
        formCode: 'HR-TLV-01',
        title: 'Leave Type-wise Summary',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName,
        paidOrUnpaid: paidFilter,
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      ...report,
    });
  } catch (error: any) {
    console.error('[Leave Type Summary Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Leave Type-wise Summary.' });
  }
});

// 5. Leave Balance Report (HR-LBR-01)
leaveRouter.get('/reports/balance', async (req: AuthRequest, res) => {
  try {
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const leaveTypeId = sanitizeUuid(req.query.leaveTypeId);
    const leaveYearId = sanitizeUuid(req.query.leaveYearId);
    const employmentStatus = (sanitizeString(req.query.employmentStatus) || 'ACTIVE_ONLY')
      .toUpperCase()
      .slice(0, 20);
    const onlyWithActivity = String(req.query.onlyWithActivity || 'false').toLowerCase() === 'true';
    const search = (sanitizeString(req.query.search) || '').slice(0, 100);

    const filters = await fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId);

    const conds: any[] = [];
    if (targetCompId) conds.push(eq(employees.companyId, targetCompId));
    if (departmentId) conds.push(eq(employees.departmentId, departmentId));
    if (leaveTypeId) conds.push(eq(leaveEntitlements.leaveTypeId, leaveTypeId));
    if (leaveYearId) {
      conds.push(eq(leaveEntitlements.leaveYearId, leaveYearId));
    } else if (filters.leaveYears.length > 0) {
      const currentYears = filters.leaveYears.filter((y) => y.isCurrent);
      const selectedYearIds =
        currentYears.length > 0 ? currentYears.map((y) => y.id) : [filters.leaveYears[0].id];
      conds.push(inArray(leaveEntitlements.leaveYearId, selectedYearIds));
    }
    if (employmentStatus === 'ACTIVE_ONLY') {
      conds.push(eq(employees.status, 'ACTIVE'));
    }

    const entRows = await db
      .select({
        id: leaveEntitlements.id,
        employeeId: leaveEntitlements.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        companyId: employees.companyId,
        companyName: companies.companyName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        locationName: locations.locationName,
        leaveYearId: leaveEntitlements.leaveYearId,
        leaveYearCode: leaveYears.yearCode,
        leaveYearName: leaveYears.yearName,
        leaveTypeId: leaveEntitlements.leaveTypeId,
        leaveTypeCode: leaveTypes.leaveCode,
        leaveTypeName: leaveTypes.leaveName,
        paidOrUnpaid: leaveTypes.paidOrUnpaid,
        entitledDays: leaveEntitlements.entitledDays,
        openingBalance: leaveEntitlements.openingBalance,
        carriedForward: leaveEntitlements.carriedForward,
        accrued: leaveEntitlements.accrued,
        adjustment: leaveEntitlements.adjustment,
        consumed: leaveEntitlements.consumed,
        pendingApproval: leaveEntitlements.pendingApproval,
        encashed: leaveEntitlements.encashed,
        expired: leaveEntitlements.expired,
        closingBalance: leaveEntitlements.closingBalance,
        status: leaveEntitlements.status,
      })
      .from(leaveEntitlements)
      .innerJoin(employees, eq(leaveEntitlements.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .innerJoin(leaveYears, eq(leaveEntitlements.leaveYearId, leaveYears.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .where(conds.length > 0 ? and(...conds) : sql`TRUE`)
      .orderBy(asc(employees.employeeId), asc(leaveTypes.leaveCode));

    const q = search.trim().toLowerCase();
    const filteredEnts = q
      ? entRows.filter(
          (r) =>
            String(r.employeeCode || '').toLowerCase().includes(q) ||
            String(r.employeeName || '').toLowerCase().includes(q) ||
            String(r.departmentName || '').toLowerCase().includes(q) ||
            String(r.leaveTypeCode || '').toLowerCase().includes(q) ||
            String(r.leaveTypeName || '').toLowerCase().includes(q)
        )
      : entRows;

    const report = buildLeaveBalanceReport(filteredEnts, { onlyWithActivity });
    const companyName =
      filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities';

    const effectiveYearLabel = leaveYearId
      ? filters.leaveYears.find((y) => y.id === leaveYearId)?.yearCode || 'Selected Year'
      : filters.leaveYears.find((y) => y.isCurrent)?.yearCode || filters.leaveYears[0]?.yearCode || 'All Years';

    res.json({
      meta: {
        formCode: 'HR-LBR-01',
        title: 'Leave Balance Report',
        leaveYearId: leaveYearId || null,
        leaveYearLabel: effectiveYearLabel,
        companyId: targetCompId || null,
        companyName,
        employmentStatus,
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      ...report,
    });
  } catch (error: any) {
    console.error('[Leave Balance Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Leave Balance Report.' });
  }
});

// ==========================================
// HALF-DAY LEAVE REPORT (HR-HDL-01)
// ==========================================
leaveRouter.get('/reports/half-day', async (req: AuthRequest, res) => {
  try {
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const leaveTypeId = sanitizeUuid(req.query.leaveTypeId);
    const halfDayType = (sanitizeString(req.query.halfDayType, 'ALL') || 'ALL').toUpperCase();
    const statusParam = (sanitizeString(req.query.status, 'ALL') || 'ALL').toUpperCase();
    const currentYear = new Date().getUTCFullYear();
    const fromDate = sanitizeDate(req.query.fromDate) || `${currentYear}-01-01`;
    const toDate = sanitizeDate(req.query.toDate) || `${currentYear}-12-31`;
    const search = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const [filters, allDepts] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      db.select({ id: departments.id, departmentName: departments.departmentName }).from(departments),
    ]);
    const deptMap = new Map(allDepts.map((d) => [String(d.id).trim().toLowerCase(), d.departmentName]));

    const conds: any[] = [
      eq(leaveApplications.isHalfDay, true),
      lte(leaveApplications.fromDate, toDate),
      gte(leaveApplications.toDate, fromDate),
    ];
    if (targetCompId) conds.push(eq(employees.companyId, targetCompId));
    if (departmentId) conds.push(eq(employees.departmentId, departmentId));
    if (leaveTypeId) conds.push(eq(leaveApplications.leaveTypeId, leaveTypeId));
    if (halfDayType !== 'ALL') conds.push(eq(leaveApplications.halfDayType, halfDayType));
    if (statusParam !== 'ALL') conds.push(eq(leaveApplications.status, statusParam));

    const appRows = await db
      .select({
        id: leaveApplications.id,
        applicationNumber: leaveApplications.applicationNumber,
        employeeId: leaveApplications.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentId: employees.departmentId,
        leaveTypeCode: leaveTypes.leaveCode,
        leaveTypeName: leaveTypes.leaveName,
        paidOrUnpaid: leaveTypes.paidOrUnpaid,
        leaveDate: leaveApplications.fromDate,
        halfDayType: leaveApplications.halfDayType,
        deductedDays: leaveApplications.workingDaysDeducted,
        status: leaveApplications.status,
        reason: leaveApplications.reason,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(and(...conds))
      .orderBy(desc(leaveApplications.fromDate), asc(employees.employeeId));

    const rawRows = appRows.map((r) => ({
      id: r.id,
      applicationNumber: r.applicationNumber || '—',
      employeeId: r.employeeId,
      employeeCode: r.employeeCode || '—',
      employeeName: r.employeeName || '—',
      departmentName: (r.departmentId && deptMap.get(String(r.departmentId).trim().toLowerCase())) || 'Unassigned',
      leaveDate: String(r.leaveDate || '').slice(0, 10),
      halfDayType: r.halfDayType || 'HALF_DAY',
      leaveTypeCode: r.leaveTypeCode || '',
      leaveTypeName: r.leaveTypeName || '—',
      paidOrUnpaid: r.paidOrUnpaid || 'PAID',
      deductedDays: Number(r.deductedDays ?? 0.5),
      status: r.status || 'PENDING_APPROVAL',
      reason: r.reason || '',
    }));

    const filtered = search
      ? rawRows.filter(
          (r) =>
            r.applicationNumber.toLowerCase().includes(search) ||
            r.employeeCode.toLowerCase().includes(search) ||
            r.employeeName.toLowerCase().includes(search) ||
            r.departmentName.toLowerCase().includes(search) ||
            r.leaveTypeName.toLowerCase().includes(search)
        )
      : rawRows;

    const rows = filtered.map((r, idx) => ({ ...r, srNo: idx + 1 }));
    const summary = {
      totalRecords: rows.length,
      uniqueEmployees: new Set(rows.map((r) => r.employeeId)).size,
      firstHalfCount: rows.filter((r) => String(r.halfDayType).toUpperCase().includes('FIRST')).length,
      secondHalfCount: rows.filter((r) => String(r.halfDayType).toUpperCase().includes('SECOND')).length,
      approvedCount: rows.filter((r) => String(r.status).toUpperCase() === 'APPROVED').length,
      totalDays: Number(rows.reduce((s, r) => s + Number(r.deductedDays || 0), 0).toFixed(2)),
    };

    res.json({
      meta: {
        formCode: 'HR-HDL-01',
        title: 'Half-Day Leave Report',
        fromDate,
        toDate,
        companyId: targetCompId || null,
        companyName: filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      rows,
      summary,
    });
  } catch (error: any) {
    console.error('[Half-Day Leave Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Half-Day Leave Report.' });
  }
});

// ==========================================
// CONSECUTIVE LEAVE REPORT (HR-CLR-01)
// ==========================================
leaveRouter.get('/reports/consecutive', async (req: AuthRequest, res) => {
  try {
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const minDays = Math.max(2, Math.min(60, Number(req.query.minDays || 3) || 3));
    const bridgeWeekends = String(req.query.bridgeWeekends ?? 'true').toLowerCase() !== 'false';
    const statusParam = (sanitizeString(req.query.status, 'APPROVED') || 'APPROVED').toUpperCase();
    const currentYear = new Date().getUTCFullYear();
    const fromDate = sanitizeDate(req.query.fromDate) || `${currentYear}-01-01`;
    const toDate = sanitizeDate(req.query.toDate) || `${currentYear}-12-31`;
    const search = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const [filters, allDepts] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      db.select({ id: departments.id, departmentName: departments.departmentName }).from(departments),
    ]);
    const deptMap = new Map(allDepts.map((d) => [String(d.id).trim().toLowerCase(), d.departmentName]));

    const conds: any[] = [
      lte(leaveApplications.fromDate, toDate),
      gte(leaveApplications.toDate, fromDate),
      ne(leaveApplications.status, 'REJECTED'),
      ne(leaveApplications.status, 'CANCELLED'),
    ];
    if (targetCompId) conds.push(eq(employees.companyId, targetCompId));
    if (departmentId) conds.push(eq(employees.departmentId, departmentId));
    if (statusParam !== 'ALL') conds.push(eq(leaveApplications.status, statusParam));

    const appRows = await db
      .select({
        id: leaveApplications.id,
        applicationNumber: leaveApplications.applicationNumber,
        employeeId: leaveApplications.employeeId,
        employeeCode: employees.employeeId,
        employeeName: employees.fullName,
        departmentId: employees.departmentId,
        leaveTypeCode: leaveTypes.leaveCode,
        leaveTypeName: leaveTypes.leaveName,
        fromDate: leaveApplications.fromDate,
        toDate: leaveApplications.toDate,
        deductedDays: leaveApplications.workingDaysDeducted,
        calendarDays: leaveApplications.totalCalendarDays,
        status: leaveApplications.status,
        reason: leaveApplications.reason,
      })
      .from(leaveApplications)
      .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(and(...conds))
      .orderBy(asc(employees.employeeId), asc(leaveApplications.fromDate));

    const streaks = detectConsecutiveLeaveStreaks(
      appRows.map((a) => ({
        id: a.id,
        applicationNumber: a.applicationNumber || '',
        employeeId: a.employeeId,
        employeeCode: a.employeeCode || '—',
        employeeName: a.employeeName || '—',
        departmentName: (a.departmentId && deptMap.get(String(a.departmentId).trim().toLowerCase())) || 'Unassigned',
        leaveTypeCode: a.leaveTypeCode || '',
        leaveTypeName: a.leaveTypeName || '—',
        fromDate: String(a.fromDate || '').slice(0, 10),
        toDate: String(a.toDate || '').slice(0, 10),
        deductedDays: Number(a.deductedDays || 0),
        calendarDays: Number(a.calendarDays || 0),
        status: a.status || 'APPROVED',
        reason: a.reason || '',
      })),
      { minDays, bridgeWeekends }
    );

    const filtered = search
      ? streaks.filter(
          (r) =>
            r.employeeCode.toLowerCase().includes(search) ||
            r.employeeName.toLowerCase().includes(search) ||
            r.departmentName.toLowerCase().includes(search) ||
            r.leaveTypesLabel.toLowerCase().includes(search) ||
            r.applicationNumbers.toLowerCase().includes(search)
        )
      : streaks;

    const rows = filtered.map((r, idx) => ({ ...r, srNo: idx + 1 }));
    const summary = {
      totalStreaks: rows.length,
      uniqueEmployees: new Set(rows.map((r) => r.employeeId)).size,
      extendedCount: rows.filter((r) => r.riskLevel === 'EXTENDED').length,
      criticalCount: rows.filter((r) => r.riskLevel === 'CRITICAL').length,
      maxSpanDays: rows.reduce((m, r) => Math.max(m, r.calendarSpanDays), 0),
      totalDeductedDays: Number(rows.reduce((s, r) => s + r.totalDeductedDays, 0).toFixed(2)),
    };

    res.json({
      meta: {
        formCode: 'HR-CLR-01',
        title: 'Consecutive Leave Report',
        fromDate,
        toDate,
        minDays,
        bridgeWeekends,
        companyId: targetCompId || null,
        companyName: filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      rows,
      summary,
    });
  } catch (error: any) {
    console.error('[Consecutive Leave Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Consecutive Leave Report.' });
  }
});

// ==========================================
// MONTHLY LEAVE CALENDAR REPORT (HR-LCR-01)
// ==========================================
leaveRouter.get('/reports/calendar', async (req: AuthRequest, res) => {
  try {
    const userScopeCompanyId = getLeaveReportScopeCompanyId(req);
    const requestedCompanyId = sanitizeUuid(req.query.companyId);
    const targetCompId = userScopeCompanyId || requestedCompanyId || undefined;
    const departmentId = sanitizeUuid(req.query.departmentId);
    const rawMonth = sanitizeString(req.query.month, '') || '';
    const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : new Date().toISOString().slice(0, 7);
    const onlyOnLeave = String(req.query.onlyOnLeave ?? 'false').toLowerCase() === 'true';
    const search = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const days = getMonthDays(month);
    const monthStart = days[0]?.isoDate || `${month}-01`;
    const monthEnd = days[days.length - 1]?.isoDate || `${month}-31`;

    const empConds: any[] = [eq(employees.status, 'ACTIVE')];
    if (targetCompId) empConds.push(eq(employees.companyId, targetCompId));
    if (departmentId) empConds.push(eq(employees.departmentId, departmentId));

    const [filters, allDepts, empRows, appRows, holidayRows] = await Promise.all([
      fetchLeaveReportFilterOptions(userScopeCompanyId, targetCompId),
      db.select({ id: departments.id, departmentName: departments.departmentName }).from(departments),
      db
        .select({
          id: employees.id,
          employeeCode: employees.employeeId,
          fullName: employees.fullName,
          departmentId: employees.departmentId,
        })
        .from(employees)
        .where(and(...empConds))
        .orderBy(asc(employees.employeeId)),
      db
        .select({
          employeeId: leaveApplications.employeeId,
          leaveTypeCode: leaveTypes.leaveCode,
          leaveTypeName: leaveTypes.leaveName,
          fromDate: leaveApplications.fromDate,
          toDate: leaveApplications.toDate,
          isHalfDay: leaveApplications.isHalfDay,
          halfDayType: leaveApplications.halfDayType,
          status: leaveApplications.status,
        })
        .from(leaveApplications)
        .innerJoin(employees, eq(leaveApplications.employeeId, employees.id))
        .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            departmentId ? eq(employees.departmentId, departmentId) : sql`TRUE`,
            lte(leaveApplications.fromDate, monthEnd),
            gte(leaveApplications.toDate, monthStart),
            ne(leaveApplications.status, 'REJECTED'),
            ne(leaveApplications.status, 'CANCELLED')
          )
        ),
      db
        .select({
          holidayDate: holidays.holidayDate,
          holidayName: holidays.holidayName,
        })
        .from(holidays)
        .innerJoin(workCalendars, eq(holidays.calendarId, workCalendars.id))
        .where(
          and(
            targetCompId ? eq(workCalendars.companyId, targetCompId) : sql`TRUE`,
            gte(holidays.holidayDate, monthStart),
            lte(holidays.holidayDate, monthEnd)
          )
        ),
    ]);

    const deptMap = new Map(allDepts.map((d) => [String(d.id).trim().toLowerCase(), d.departmentName]));

    const matrix = buildLeaveCalendarMatrix({
      month,
      employees: empRows.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode || '—',
        employeeName: e.fullName || '—',
        departmentName: (e.departmentId && deptMap.get(String(e.departmentId).trim().toLowerCase())) || 'Unassigned',
      })),
      applications: appRows.map((a) => ({
        employeeId: a.employeeId,
        leaveTypeCode: a.leaveTypeCode || '',
        leaveTypeName: a.leaveTypeName || 'LV',
        fromDate: String(a.fromDate || '').slice(0, 10),
        toDate: String(a.toDate || '').slice(0, 10),
        isHalfDay: Boolean(a.isHalfDay),
        halfDayType: a.halfDayType,
        status: a.status || 'APPROVED',
      })),
      holidays: holidayRows.map((h) => ({
        holidayDate: String(h.holidayDate || '').slice(0, 10),
        holidayName: h.holidayName || 'Holiday',
      })),
    });

    let rows = matrix.rows;
    if (onlyOnLeave) rows = rows.filter((r) => r.totalLeaveDays > 0);
    if (search) {
      rows = rows.filter(
        (r) =>
          r.employeeCode.toLowerCase().includes(search) ||
          r.employeeName.toLowerCase().includes(search) ||
          r.departmentName.toLowerCase().includes(search)
      );
    }
    rows = rows.map((r, idx) => ({ ...r, srNo: idx + 1 }));

    const peakDailyAbsence = Object.values(matrix.dailyTotals).reduce((m, v) => Math.max(m, v), 0);
    const totalLeaveDays = Number(rows.reduce((s, r) => s + r.totalLeaveDays, 0).toFixed(1));
    const summary = {
      totalEmployees: rows.length,
      employeesWithLeave: rows.filter((r) => r.totalLeaveDays > 0).length,
      totalLeaveDays,
      peakDailyAbsence,
      holidayCount: new Set(holidayRows.map((h) => String(h.holidayDate).slice(0, 10))).size,
    };

    res.json({
      meta: {
        formCode: 'HR-LCR-01',
        title: 'Monthly Leave Calendar',
        month,
        companyId: targetCompId || null,
        companyName: filters.companies.find((c) => c.id === targetCompId)?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      ...filters,
      days: matrix.days,
      rows,
      dailyTotals: matrix.dailyTotals,
      summary,
    });
  } catch (error: any) {
    console.error('[Leave Calendar Report Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to generate Monthly Leave Calendar.' });
  }
});

