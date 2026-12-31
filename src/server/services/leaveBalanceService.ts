import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  employees,
  locations,
  leaveApplicationDays,
  leaveApplications,
  leaveEntitlements,
  leaveTransactions,
  dailyAttendance,
} from '../../db/schema.ts';
import {
  computeReconciledEntitlementState,
  roundLeaveDays,
} from '../../utils/leaveBalanceCalculations.ts';

const PENDING_LEAVE_STATUSES = [
  'PENDING_APPROVAL',
  'SUBMITTED',
  'PENDING',
  'IN_REVIEW',
  'PARTIALLY_APPROVED',
];

export interface ReconcileEntitlementCorrection {
  entitlementId: string;
  employeeId: string;
  leaveTypeId: string;
  leaveYearId: string;
  previousConsumed: number;
  correctedConsumed: number;
  previousPending: number;
  correctedPending: number;
  previousClosing: number;
  correctedClosing: number;
  normalizedDuplicateAccrual: boolean;
}

export interface ReconcileLeaveEntitlementsResult {
  checkedCount: number;
  reconciledCount: number;
  corrections: ReconcileEntitlementCorrection[];
}

function makeBucketKey(employeeId: string, leaveTypeId: string, leaveYearId: string): string {
  return `${employeeId}::${leaveTypeId}::${leaveYearId}`;
}

/**
 * Reconciles `leave_entitlements` rows against authoritative `leave_applications`
 * (APPROVED -> consumed, PENDING_APPROVAL/SUBMITTED -> pendingApproval) and
 * standalone manual `LEAVE_USED` ledger entries, recomputing `closingBalance`.
 */
export async function reconcileLeaveEntitlements(options: {
  companyId?: string;
  employeeId?: string;
  leaveYearId?: string;
  actorUserId?: string | null;
} = {}): Promise<ReconcileLeaveEntitlementsResult> {
  const { companyId, employeeId, leaveYearId, actorUserId = null } = options;

  const entConditions: any[] = [];
  if (companyId) entConditions.push(eq(employees.companyId, companyId));
  if (employeeId) entConditions.push(eq(leaveEntitlements.employeeId, employeeId));
  if (leaveYearId) entConditions.push(eq(leaveEntitlements.leaveYearId, leaveYearId));

  let entQuery = db
    .select({
      entitlement: leaveEntitlements,
    })
    .from(leaveEntitlements)
    .innerJoin(employees, eq(leaveEntitlements.employeeId, employees.id));

  if (entConditions.length > 0) {
    entQuery = entQuery.where(and(...entConditions)) as any;
  }

  const entRows = await entQuery;
  if (entRows.length === 0) {
    return { checkedCount: 0, reconciledCount: 0, corrections: [] };
  }

  const targetEmpIds = Array.from(new Set(entRows.map((r: any) => r.entitlement.employeeId)));
  const targetYearIds = Array.from(new Set(entRows.map((r: any) => r.entitlement.leaveYearId)));

  // 1. Fetch active approved and pending leave applications for matching employees & leave years
  const activeStatuses = ['APPROVED', ...PENDING_LEAVE_STATUSES];
  const appRows = await db
    .select({
      employeeId: leaveApplications.employeeId,
      leaveTypeId: leaveApplications.leaveTypeId,
      leaveYearId: leaveApplications.leaveYearId,
      status: leaveApplications.status,
      workingDaysDeducted: leaveApplications.workingDaysDeducted,
    })
    .from(leaveApplications)
    .where(
      and(
        inArray(leaveApplications.employeeId, targetEmpIds),
        inArray(leaveApplications.leaveYearId, targetYearIds),
        inArray(leaveApplications.status, activeStatuses)
      )
    );

  const approvedMap = new Map<string, number>();
  const pendingMap = new Map<string, number>();

  for (const app of appRows) {
    const key = makeBucketKey(app.employeeId, app.leaveTypeId, app.leaveYearId);
    const days = roundLeaveDays(app.workingDaysDeducted);
    if (app.status === 'APPROVED') {
      approvedMap.set(key, roundLeaveDays((approvedMap.get(key) || 0) + days));
    } else {
      pendingMap.set(key, roundLeaveDays((pendingMap.get(key) || 0) + days));
    }
  }

  // 2. Fetch standalone LEAVE_USED transactions (not tied to leave_applications) & ACCRUAL transactions
  const txRows = await db
    .select({
      employeeId: leaveTransactions.employeeId,
      leaveTypeId: leaveTransactions.leaveTypeId,
      leaveYearId: leaveTransactions.leaveYearId,
      transactionType: leaveTransactions.transactionType,
      referenceType: leaveTransactions.referenceType,
      quantity: leaveTransactions.quantity,
    })
    .from(leaveTransactions)
    .where(
      and(
        inArray(leaveTransactions.employeeId, targetEmpIds),
        inArray(leaveTransactions.leaveYearId, targetYearIds),
        inArray(leaveTransactions.transactionType, ['LEAVE_USED', 'ACCRUAL'])
      )
    );

  const standaloneUsedMap = new Map<string, number>();
  const accrualTxMap = new Map<string, number>();

  for (const tx of txRows) {
    const key = makeBucketKey(tx.employeeId, tx.leaveTypeId, tx.leaveYearId);
    if (tx.transactionType === 'ACCRUAL') {
      accrualTxMap.set(
        key,
        roundLeaveDays((accrualTxMap.get(key) || 0) + Math.abs(roundLeaveDays(tx.quantity)))
      );
    } else if (
      tx.transactionType === 'LEAVE_USED' &&
      tx.referenceType !== 'LEAVE_APPLICATION'
    ) {
      standaloneUsedMap.set(
        key,
        roundLeaveDays((standaloneUsedMap.get(key) || 0) + Math.abs(roundLeaveDays(tx.quantity)))
      );
    }
  }

  const corrections: ReconcileEntitlementCorrection[] = [];

  for (const row of entRows) {
    const ent = row.entitlement;
    const key = makeBucketKey(ent.employeeId, ent.leaveTypeId, ent.leaveYearId);

    const previousConsumed = roundLeaveDays(ent.consumed);
    const previousPending = roundLeaveDays(ent.pendingApproval);
    const previousClosing = roundLeaveDays(ent.closingBalance);

    const reconciled = computeReconciledEntitlementState({
      entitledDays: ent.entitledDays,
      openingBalance: ent.openingBalance,
      carriedForward: ent.carriedForward,
      accrued: ent.accrued,
      adjustment: ent.adjustment,
      consumed: ent.consumed,
      pendingApproval: ent.pendingApproval,
      encashed: ent.encashed,
      expired: ent.expired,
      closingBalance: ent.closingBalance,
      approvedApplicationsTotal: approvedMap.get(key) || 0,
      pendingApplicationsTotal: pendingMap.get(key) || 0,
      standaloneLeaveUsedTotal: standaloneUsedMap.get(key) || 0,
      accrualLedgerTotal: accrualTxMap.get(key) || 0,
    });

    if (!reconciled.needsUpdate) continue;

    await db.transaction(async (tx) => {
      await tx
        .update(leaveEntitlements)
        .set({
          accrued: reconciled.accrued.toFixed(2),
          consumed: reconciled.consumed.toFixed(2),
          pendingApproval: reconciled.pendingApproval.toFixed(2),
          closingBalance: reconciled.closingBalance.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(leaveEntitlements.id, ent.id));

      const closingDelta = roundLeaveDays(reconciled.closingBalance - previousClosing);
      if (Math.abs(closingDelta) > 0.001) {
        await tx.insert(leaveTransactions).values({
          employeeId: ent.employeeId,
          leaveTypeId: ent.leaveTypeId,
          leaveYearId: ent.leaveYearId,
          transactionType: 'CORRECTION',
          quantity: closingDelta.toFixed(2),
          balanceBefore: previousClosing.toFixed(2),
          balanceAfter: reconciled.closingBalance.toFixed(2),
          referenceType: 'BALANCE_RECONCILIATION',
          referenceId: ent.id,
          remarks: `Auto-reconciled consumed (${previousConsumed} -> ${reconciled.consumed}) and available balance (${previousClosing} -> ${reconciled.closingBalance}) from approved leave records`,
          createdBy: actorUserId,
        });
      }
    });

    corrections.push({
      entitlementId: ent.id,
      employeeId: ent.employeeId,
      leaveTypeId: ent.leaveTypeId,
      leaveYearId: ent.leaveYearId,
      previousConsumed,
      correctedConsumed: reconciled.consumed,
      previousPending,
      correctedPending: reconciled.pendingApproval,
      previousClosing,
      correctedClosing: reconciled.closingBalance,
      normalizedDuplicateAccrual: reconciled.normalizedDuplicateAccrual,
    });
  }

  return {
    checkedCount: entRows.length,
    reconciledCount: corrections.length,
    corrections,
  };
}

/**
 * Releases `pendingApproval` hold cleanly inside a transaction (used by ESS / Request Tracker / MSS reject).
 */
export async function releasePendingLeaveHold(
  tx: any,
  params: {
    employeeId: string;
    leaveTypeId: string;
    leaveYearId: string;
    workingDays: number;
  }
) {
  const days = roundLeaveDays(params.workingDays);
  if (days <= 0) return;

  await tx
    .update(leaveEntitlements)
    .set({
      pendingApproval: sql`GREATEST(0, ${leaveEntitlements.pendingApproval} - ${days})`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(leaveEntitlements.employeeId, params.employeeId),
        eq(leaveEntitlements.leaveTypeId, params.leaveTypeId),
        eq(leaveEntitlements.leaveYearId, params.leaveYearId)
      )
    );
}

/**
 * Syncs entitlement balances, ledger entry, and daily attendance when a pending leave is approved inside a transaction.
 */
export async function applyApprovedLeaveEffectsInTx(
  tx: any,
  params: {
    app: any;
    leaveType: any;
    employee: any;
    actorUserId: string | null;
    isDirectApproval?: boolean;
    onStep?: (step: string) => void;
  }
) {
  const { app, leaveType, employee, actorUserId, isDirectApproval = false, onStep } = params;
  const workingDays = roundLeaveDays(app.workingDaysDeducted);
  const safeLeaveCode = String(leaveType?.leaveCode || 'LEAVE').slice(0, 30);

  const [ent] = await tx
    .select()
    .from(leaveEntitlements)
    .where(
      and(
        eq(leaveEntitlements.employeeId, app.employeeId),
        eq(leaveEntitlements.leaveTypeId, app.leaveTypeId),
        eq(leaveEntitlements.leaveYearId, app.leaveYearId)
      )
    );

  const balanceBefore = ent ? roundLeaveDays(ent.closingBalance) : 0;
  const balanceAfter = roundLeaveDays(balanceBefore - workingDays);
  const txRemarks = `Approved leave application ${app.applicationNumber}`;
  onStep?.(`insert leave_transactions (txType=LEAVE_USED[10], refType=LEAVE_APPLICATION[17], remarksLen=${txRemarks.length})`);

  await tx.insert(leaveTransactions).values({
    employeeId: app.employeeId,
    leaveTypeId: app.leaveTypeId,
    leaveYearId: app.leaveYearId,
    transactionType: 'LEAVE_USED',
    quantity: (-workingDays).toFixed(2),
    balanceBefore: balanceBefore.toFixed(2),
    balanceAfter: balanceAfter.toFixed(2),
    referenceType: 'LEAVE_APPLICATION',
    referenceId: app.id,
    remarks: txRemarks,
    createdBy: actorUserId,
  });

  if (ent) {
    onStep?.('update leave_entitlements');
    const updatePayload: Record<string, any> = {
      consumed: sql`${leaveEntitlements.consumed} + ${workingDays}`,
      closingBalance: sql`${leaveEntitlements.closingBalance} - ${workingDays}`,
      updatedAt: new Date(),
    };
    if (!isDirectApproval) {
      updatePayload.pendingApproval = sql`GREATEST(0, ${leaveEntitlements.pendingApproval} - ${workingDays})`;
    }
    await tx
      .update(leaveEntitlements)
      .set(updatePayload)
      .where(eq(leaveEntitlements.id, ent.id));
  }

  const applicationDays = await tx
    .select()
    .from(leaveApplicationDays)
    .where(and(eq(leaveApplicationDays.applicationId, app.id), eq(leaveApplicationDays.isCounted, true)));

  let fallbackLocationId: string | null = employee?.locationId || null;
  let fallbackLocationLookedUp = Boolean(fallbackLocationId);

  for (const d of applicationDays) {
    const isHalf = d.dayType.includes('HALF_DAY');
    const attStatus = isHalf ? 'HALF_DAY' : 'ON_LEAVE';
    const attRemarks = `Approved leave ${app.applicationNumber}`;

    const [existingAtt] = await tx
      .select()
      .from(dailyAttendance)
      .where(
        and(
          eq(dailyAttendance.employeeId, app.employeeId),
          eq(dailyAttendance.attendanceDate, d.leaveDate)
        )
      );

    if (existingAtt) {
      if (isDirectApproval && existingAtt.isLocked) {
        continue;
      }
      onStep?.(`update daily_attendance (status=${attStatus}[${attStatus.length}], leaveCode=${safeLeaveCode}[${safeLeaveCode.length}], remarksLen=${attRemarks.length})`);
      await tx
        .update(dailyAttendance)
        .set({
          attendanceStatus: attStatus,
          isLeave: true,
          isHalfDay: isHalf,
          leaveTypeCode: safeLeaveCode,
          absentHours: '0.00',
          shortHours: '0.00',
          remarks: attRemarks,
          updatedAt: new Date(),
        })
        .where(eq(dailyAttendance.id, existingAtt.id));
    } else if (employee && employee.companyId) {
      if (!fallbackLocationLookedUp) {
        fallbackLocationLookedUp = true;
        try {
          const [compLoc] = await tx
            .select({ id: locations.id })
            .from(locations)
            .where(eq(locations.companyId, employee.companyId))
            .limit(1);
          fallbackLocationId = compLoc?.id || null;
          if (!fallbackLocationId) {
            const [anyLoc] = await tx
              .select({ id: locations.id })
              .from(locations)
              .limit(1);
            fallbackLocationId = anyLoc?.id || null;
          }
        } catch {
          fallbackLocationId = null;
        }
      }

      if (!fallbackLocationId) {
        continue;
      }

      onStep?.(`insert daily_attendance (status=${attStatus}[${attStatus.length}], source=AUTO[4], leaveCode=${safeLeaveCode}[${safeLeaveCode.length}], remarksLen=${attRemarks.length})`);
      await tx.insert(dailyAttendance).values({
        employeeId: app.employeeId,
        companyId: employee.companyId,
        locationId: fallbackLocationId,
        departmentId: employee.departmentId || null,
        attendanceDate: d.leaveDate,
        attendanceStatus: attStatus,
        attendanceSource: 'AUTO',
        isLeave: true,
        isHalfDay: isHalf,
        leaveTypeCode: safeLeaveCode,
        remarks: attRemarks,
      });
    }
  }
}
