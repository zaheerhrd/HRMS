import { and, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  leaveApplications,
  leaveApplicationDays,
  leaveTypes,
  leaveEntitlements,
  leaveTransactions,
  leaveApprovalHistory,
  dailyAttendance,
} from '../../db/schema.ts';
import { releasePendingLeaveHold } from './leaveBalanceService.ts';

export interface OverlapDetail {
  date: string;
  applicationId: string;
  applicationNumber: string;
  leaveType: string;
  status: string;
  conflictReason: string;
}

export interface LeaveOverlapCheckResult {
  hasOverlap: boolean;
  overlapDetails: OverlapDetail[];
  errorMessage?: string;
}

/**
 * Robust, exhaustive validation to ensure an employee CANNOT have multiple active leave applications
 * on the same date or overlapping date ranges.
 *
 * An application is considered active if status NOT IN ('REJECTED', 'CANCELLED', 'WITHDRAWN').
 */
export async function validateLeaveOverlap(params: {
  employeeId: string;
  fromDate: string;
  toDate: string;
  isHalfDay?: boolean;
  halfDayType?: string; // 'NONE' | 'FIRST_HALF' | 'SECOND_HALF'
  excludeApplicationId?: string;
}): Promise<LeaveOverlapCheckResult> {
  const {
    employeeId,
    fromDate,
    toDate,
    isHalfDay = false,
    halfDayType = 'NONE',
    excludeApplicationId,
  } = params;

  if (!employeeId || !fromDate || !toDate) {
    return { hasOverlap: false, overlapDetails: [] };
  }

  // Active statuses that block overlapping leaves
  const activeStatuses = [
    'PENDING_APPROVAL',
    'APPROVED',
    'SUBMITTED',
    'PENDING',
    'IN_REVIEW',
    'PARTIALLY_APPROVED',
  ];

  // 1. Direct mathematical interval overlap check on `leave_applications` table
  // Two intervals [fromDate, toDate] and [existing.fromDate, existing.toDate] overlap if:
  // existing.fromDate <= toDate AND existing.toDate >= fromDate
  const existingApps = await db
    .select({
      id: leaveApplications.id,
      applicationNumber: leaveApplications.applicationNumber,
      fromDate: leaveApplications.fromDate,
      toDate: leaveApplications.toDate,
      status: leaveApplications.status,
      isHalfDay: leaveApplications.isHalfDay,
      halfDayType: leaveApplications.halfDayType,
      workingDaysDeducted: leaveApplications.workingDaysDeducted,
      leaveTypeId: leaveApplications.leaveTypeId,
      leaveName: leaveTypes.leaveName,
      leaveCode: leaveTypes.leaveCode,
    })
    .from(leaveApplications)
    .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
    .where(
      and(
        eq(leaveApplications.employeeId, employeeId),
        inArray(leaveApplications.status, activeStatuses),
        lte(leaveApplications.fromDate, toDate),
        gte(leaveApplications.toDate, fromDate),
        excludeApplicationId ? ne(leaveApplications.id, excludeApplicationId) : sql`TRUE`
      )
    );

  const overlapDetails: OverlapDetail[] = [];

  for (const app of existingApps) {
    // Check if both applications are single-day half days on the EXACT same date with complementary halves
    const isSingleDayNew = fromDate === toDate;
    const isSingleDayExisting = app.fromDate === app.toDate;
    const isSameDate = fromDate === app.fromDate;

    if (
      isSingleDayNew &&
      isSingleDayExisting &&
      isSameDate &&
      isHalfDay &&
      app.isHalfDay &&
      halfDayType &&
      app.halfDayType &&
      halfDayType !== 'NONE' &&
      app.halfDayType !== 'NONE'
    ) {
      // If one is FIRST_HALF and other is SECOND_HALF, they do NOT conflict (morning + afternoon)
      if (
        (halfDayType === 'FIRST_HALF' && app.halfDayType === 'SECOND_HALF') ||
        (halfDayType === 'SECOND_HALF' && app.halfDayType === 'FIRST_HALF')
      ) {
        continue; // complementary half days allowed on same date
      }
    }

    // Otherwise, this is a full overlap conflict!
    const conflictDateDisplay =
      app.fromDate === app.toDate ? app.fromDate : `${app.fromDate} to ${app.toDate}`;

    overlapDetails.push({
      date: conflictDateDisplay,
      applicationId: app.id,
      applicationNumber: app.applicationNumber,
      leaveType: app.leaveName || app.leaveCode || 'Leave',
      status: app.status === 'PENDING_APPROVAL' ? 'Pending Approval' : app.status,
      conflictReason:
        app.fromDate === app.toDate && fromDate === toDate
          ? `Leave already submitted on ${fromDate} under ${app.applicationNumber} (${app.leaveName || 'Leave'})`
          : `Date range [${fromDate} — ${toDate}] overlaps with existing leave [${app.fromDate} — ${app.toDate}] under ${app.applicationNumber}`,
    });
  }

  // 2. Also check `leave_application_days` as a secondary safety net for any itemized dates
  const existingDays = await db
    .select({
      id: leaveApplicationDays.id,
      applicationId: leaveApplicationDays.applicationId,
      leaveDate: leaveApplicationDays.leaveDate,
      dayType: leaveApplicationDays.dayType,
      applicationNumber: leaveApplications.applicationNumber,
      status: leaveApplications.status,
      leaveName: leaveTypes.leaveName,
    })
    .from(leaveApplicationDays)
    .innerJoin(leaveApplications, eq(leaveApplicationDays.applicationId, leaveApplications.id))
    .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
    .where(
      and(
        eq(leaveApplications.employeeId, employeeId),
        inArray(leaveApplications.status, activeStatuses),
        gte(leaveApplicationDays.leaveDate, fromDate),
        lte(leaveApplicationDays.leaveDate, toDate),
        excludeApplicationId ? ne(leaveApplications.id, excludeApplicationId) : sql`TRUE`
      )
    );

  for (const day of existingDays) {
    const alreadyListed = overlapDetails.some(
      (o) => o.applicationId === day.applicationId
    );
    if (!alreadyListed) {
      overlapDetails.push({
        date: String(day.leaveDate),
        applicationId: day.applicationId,
        applicationNumber: day.applicationNumber,
        leaveType: day.leaveName || 'Leave',
        status: day.status === 'PENDING_APPROVAL' ? 'Pending Approval' : day.status,
        conflictReason: `Leave day on ${day.leaveDate} already booked under ${day.applicationNumber}`,
      });
    }
  }

  const hasOverlap = overlapDetails.length > 0;
  let errorMessage: string | undefined;

  if (hasOverlap) {
    const first = overlapDetails[0];
    errorMessage = `Leave Conflict: Employee already has an active leave application (${first.applicationNumber} - ${first.leaveType}, Status: ${first.status}) covering date ${first.date}. Multiple leaves on the same date are not allowed.`;
  }

  return {
    hasOverlap,
    overlapDetails,
    errorMessage,
  };
}

/**
 * Finds all active duplicate leave applications in the system (where an employee has more than 1
 * non-cancelled leave application covering the same date).
 */
export async function findDuplicateLeaveApplications(companyId?: string) {
  // Query all active leave applications
  const activeStatuses = [
    'PENDING_APPROVAL',
    'APPROVED',
    'SUBMITTED',
    'PENDING',
    'IN_REVIEW',
    'PARTIALLY_APPROVED',
  ];

  let query = db
    .select({
      id: leaveApplications.id,
      applicationNumber: leaveApplications.applicationNumber,
      employeeId: leaveApplications.employeeId,
      leaveTypeId: leaveApplications.leaveTypeId,
      leaveYearId: leaveApplications.leaveYearId,
      fromDate: leaveApplications.fromDate,
      toDate: leaveApplications.toDate,
      workingDaysDeducted: leaveApplications.workingDaysDeducted,
      status: leaveApplications.status,
      isHalfDay: leaveApplications.isHalfDay,
      halfDayType: leaveApplications.halfDayType,
      createdAt: leaveApplications.createdAt,
      leaveName: leaveTypes.leaveName,
      leaveCode: leaveTypes.leaveCode,
    })
    .from(leaveApplications)
    .leftJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
    .where(inArray(leaveApplications.status, activeStatuses))
    .orderBy(leaveApplications.createdAt);

  const apps = await query;

  // Group by employee and find date collisions
  const duplicates: Array<{
    primaryApplication: any;
    duplicateApplication: any;
    overlappingDates: string;
  }> = [];

  for (let i = 0; i < apps.length; i++) {
    for (let j = i + 1; j < apps.length; j++) {
      const a = apps[i];
      const b = apps[j];

      if (a.employeeId === b.employeeId) {
        // Check date overlap
        if (a.fromDate <= b.toDate && a.toDate >= b.fromDate) {
          // Check if complementary half days
          if (
            a.fromDate === a.toDate &&
            b.fromDate === b.toDate &&
            a.isHalfDay &&
            b.isHalfDay &&
            ((a.halfDayType === 'FIRST_HALF' && b.halfDayType === 'SECOND_HALF') ||
              (a.halfDayType === 'SECOND_HALF' && b.halfDayType === 'FIRST_HALF'))
          ) {
            continue; // allowed complementary half days
          }

          duplicates.push({
            primaryApplication: a,
            duplicateApplication: b,
            overlappingDates: `${Math.max(new Date(a.fromDate).getTime(), new Date(b.fromDate).getTime()) === new Date(a.fromDate).getTime() ? a.fromDate : b.fromDate}`,
          });
        }
      }
    }
  }

  return duplicates;
}

/**
 * Automatically cleans up duplicate leave applications:
 * Keeps the earlier application and marks duplicate applications as 'WITHDRAWN' / 'CANCELLED',
 * adjusting pending balance deductions in leave_entitlements accordingly.
 */
export async function cleanupDuplicateLeaveApplications(userId?: string) {
  const duplicates = await findDuplicateLeaveApplications();
  const resolved = [];

  for (const dup of duplicates) {
    const dupApp = dup.duplicateApplication;
    const workingDays = Number(dupApp.workingDaysDeducted || 0);
    const wasApproved = dupApp.status === 'APPROVED' || dupApp.status === 'PARTIALLY_APPROVED';

    const claimed = await db.transaction(async (tx) => {
      const [updatedApp] = await tx
        .update(leaveApplications)
        .set({
          status: 'WITHDRAWN',
          cancellationStatus: 'APPROVED',
          cancellationReason: `Automatically withdrawn: Duplicate application on same date as ${dup.primaryApplication.applicationNumber}`,
          cancellationDate: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(leaveApplications.id, dupApp.id), eq(leaveApplications.status, dupApp.status)))
        .returning();

      if (!updatedApp) return null;

      if (dupApp.leaveYearId && dupApp.employeeId && dupApp.leaveTypeId) {
        if (wasApproved) {
          const [ent] = await tx
            .select()
            .from(leaveEntitlements)
            .where(
              and(
                eq(leaveEntitlements.employeeId, dupApp.employeeId),
                eq(leaveEntitlements.leaveTypeId, dupApp.leaveTypeId),
                eq(leaveEntitlements.leaveYearId, dupApp.leaveYearId)
              )
            );

          if (ent) {
            const balanceBefore = Number(ent.closingBalance || 0);
            const balanceAfter = balanceBefore + workingDays;

            await tx
              .update(leaveEntitlements)
              .set({
                consumed: sql`GREATEST(0, ${leaveEntitlements.consumed} - ${workingDays})`,
                closingBalance: sql`${leaveEntitlements.closingBalance} + ${workingDays}`,
                updatedAt: new Date(),
              })
              .where(eq(leaveEntitlements.id, ent.id));

            await tx.insert(leaveTransactions).values({
              employeeId: dupApp.employeeId,
              leaveTypeId: dupApp.leaveTypeId,
              leaveYearId: dupApp.leaveYearId,
              transactionType: 'REVERSAL',
              quantity: workingDays.toFixed(2),
              balanceBefore: balanceBefore.toFixed(2),
              balanceAfter: balanceAfter.toFixed(2),
              referenceType: 'LEAVE_APPLICATION',
              referenceId: dupApp.id,
              remarks: `Duplicate approved application ${dupApp.applicationNumber} withdrawn (${dup.primaryApplication.applicationNumber} retained)`,
              createdBy: userId || null,
            });
          }

          const appDays = await tx
            .select()
            .from(leaveApplicationDays)
            .where(
              and(
                eq(leaveApplicationDays.applicationId, dupApp.id),
                eq(leaveApplicationDays.isCounted, true)
              )
            );

          for (const d of appDays) {
            await tx
              .update(dailyAttendance)
              .set({
                isLeave: false,
                isHalfDay: false,
                leaveTypeCode: null,
                remarks: `Duplicate leave withdrawn (${dupApp.applicationNumber})`,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(dailyAttendance.employeeId, dupApp.employeeId),
                  eq(dailyAttendance.attendanceDate, d.leaveDate),
                  eq(dailyAttendance.isLeave, true)
                )
              );
          }
        } else {
          await releasePendingLeaveHold(tx, {
            employeeId: dupApp.employeeId,
            leaveTypeId: dupApp.leaveTypeId,
            leaveYearId: dupApp.leaveYearId,
            workingDays,
          });
        }
      }

      await tx.insert(leaveApprovalHistory).values({
        applicationId: dupApp.id,
        approverId: userId || null,
        approverUserId: userId || null,
        levelOrder: 1,
        levelName: 'System / HR Administrator',
        action: 'WITHDRAWN',
        comments: `Withdrawn to resolve duplicate leave on date ${dup.overlappingDates} (Primary: ${dup.primaryApplication.applicationNumber})`,
        previousStatus: dupApp.status,
        newStatus: 'WITHDRAWN',
      });

      return updatedApp;
    });

    if (claimed) {
      resolved.push({
        withdrawnApplicationId: dupApp.id,
        withdrawnApplicationNumber: dupApp.applicationNumber,
        primaryApplicationNumber: dup.primaryApplication.applicationNumber,
        employeeId: dupApp.employeeId,
        overlappingDates: dup.overlappingDates,
      });
    }
  }

  return resolved;
}
