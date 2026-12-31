import { and, asc, eq, gt, ilike, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  dailyAttendance,
  resignationRequests,
  separationCases,
  separationCertificates,
  separationEarlyReleases,
  separationFinalSettlements,
} from '../../db/schema.ts';

let syncInFlight: Promise<void> | null = null;

/**
 * Generates the next unique sequential code (e.g. SEP-2026-0001, RSG-2026-0001)
 * by inspecting the highest existing suffix for the current year rather than
 * relying solely on created_at (which may be NULL in legacy/auto-synced tables).
 */
export async function generateNextSequenceNumber(
  table: any,
  column: any,
  prefix: string
): Promise<string> {
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;

  try {
    const existingRows = await db
      .select({ val: column })
      .from(table)
      .where(ilike(column, pattern));

    let maxSeq = 0;
    const suffixRegex = new RegExp(`^${prefix}-${year}-(\\d+)$`, 'i');
    for (const row of existingRows) {
      const val = String(row?.val || '').trim();
      const match = val.match(suffixRegex);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }

    const totalRes = await db.select({ count: sql<number>`count(*)::int` }).from(table);
    const totalCount = totalRes[0]?.count || 0;
    const nextSeq = Math.max(maxSeq, totalCount > 0 && maxSeq === 0 ? 0 : maxSeq) + 1;

    return `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;
  } catch {
    return `${prefix}-${year}-${String(Date.now() % 10000).padStart(4, '0')}`;
  }
}

export const generateCaseNumber = () =>
  generateNextSequenceNumber(separationCases, separationCases.caseNumber, 'SEP');

export const generateResignationNumber = () =>
  generateNextSequenceNumber(resignationRequests, resignationRequests.resignationNumber, 'RSG');

export const generateEarlyReleaseNumber = () =>
  generateNextSequenceNumber(separationEarlyReleases, separationEarlyReleases.requestNumber, 'ERL');

export const generateSettlementNumber = () =>
  generateNextSequenceNumber(separationFinalSettlements, separationFinalSettlements.settlementNumber, 'SET');

export const generateCertificateNumber = () =>
  generateNextSequenceNumber(separationCertificates, separationCertificates.certificateNumber, 'CERT');

const STATUS_PRIORITY: Record<string, number> = {
  APPROVED: 5,
  REJECTED: 4,
  WITHDRAWN: 3,
  PENDING_HR_APPROVAL: 2,
  PENDING_MANAGER_APPROVAL: 1,
  SUBMITTED: 0,
};

/**
 * Serialized (mutex-protected) synchronization helper:
 * 1. Deduplicates any duplicate resignation_requests rows pointing to the same caseId.
 * 2. Backfills missing resignation_requests rows for orphaned RESIGNATION separationCases.
 * 3. Repairs colliding RSG-YYYY-0001 / SEP-YYYY-0001 reference numbers if legacy created_at was NULL.
 */
export async function syncMissingResignationRequests(companyId?: string | null): Promise<void> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    try {
      // Step 1: Deduplicate resignation_requests sharing the same caseId
      const allRsgRows = await db
        .select({
          id: resignationRequests.id,
          caseId: resignationRequests.caseId,
          resignationNumber: resignationRequests.resignationNumber,
          status: resignationRequests.status,
          createdAt: resignationRequests.createdAt,
        })
        .from(resignationRequests)
        .where(companyId ? eq(resignationRequests.companyId, companyId) : undefined)
        .orderBy(asc(resignationRequests.createdAt), asc(resignationRequests.id));

      const byCaseId = new Map<string, typeof allRsgRows>();
      for (const r of allRsgRows) {
        const list = byCaseId.get(r.caseId) || [];
        list.push(r);
        byCaseId.set(r.caseId, list);
      }

      const duplicateRsgIdsToDelete: string[] = [];
      const keptRsgRows: typeof allRsgRows = [];

      for (const [, list] of byCaseId.entries()) {
        if (list.length <= 1) {
          keptRsgRows.push(list[0]);
          continue;
        }
        // Keep the highest-progress / earliest row
        const sorted = [...list].sort((a, b) => {
          const prioDiff = (STATUS_PRIORITY[b.status] ?? 0) - (STATUS_PRIORITY[a.status] ?? 0);
          if (prioDiff !== 0) return prioDiff;
          return a.id.localeCompare(b.id);
        });
        keptRsgRows.push(sorted[0]);
        for (let i = 1; i < sorted.length; i++) {
          duplicateRsgIdsToDelete.push(sorted[i].id);
        }
      }

      if (duplicateRsgIdsToDelete.length > 0) {
        await db
          .delete(resignationRequests)
          .where(inArray(resignationRequests.id, duplicateRsgIdsToDelete));
      }

      // Step 2: Backfill orphaned RESIGNATION separation cases missing a resignation_requests row
      const conds: any[] = [
        eq(separationCases.separationType, 'RESIGNATION'),
        isNull(resignationRequests.id),
      ];
      if (companyId) {
        conds.push(eq(separationCases.companyId, companyId));
      }

      const orphanedCases = await db
        .select({
          id: separationCases.id,
          companyId: separationCases.companyId,
          employeeId: separationCases.employeeId,
          status: separationCases.status,
          currentStage: separationCases.currentStage,
          initiationDate: separationCases.initiationDate,
          submissionDate: separationCases.submissionDate,
          proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
          approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
          contractualNoticeDays: separationCases.contractualNoticeDays,
          reasonCategory: separationCases.reasonCategory,
          reasonDetails: separationCases.reasonDetails,
          handoverNotes: separationCases.handoverNotes,
          approvalDate: separationCases.approvalDate,
          approvalRemarks: separationCases.approvalRemarks,
          rejectionReason: separationCases.rejectionReason,
        })
        .from(separationCases)
        .leftJoin(resignationRequests, eq(resignationRequests.caseId, separationCases.id))
        .where(and(...conds));

      if (orphanedCases.length > 0) {
        const year = new Date().getFullYear();
        let nextSeq = 1;
        const rsgNumRegex = new RegExp(`^RSG-${year}-(\\d+)$`, 'i');
        for (const r of keptRsgRows) {
          const m = String(r.resignationNumber || '').match(rsgNumRegex);
          if (m) {
            const n = parseInt(m[1], 10);
            if (!Number.isNaN(n) && n >= nextSeq) nextSeq = n + 1;
          }
        }

        const existingCaseSet = new Set(keptRsgRows.map((r) => r.caseId));
        const now = new Date();

        for (const c of orphanedCases) {
          if (existingCaseSet.has(c.id)) continue;
          existingCaseSet.add(c.id);

          let rsgStatus = 'SUBMITTED';
          let hrDecision: string | null = null;
          let hrDecisionDate: string | null = null;
          let hrRemarks: string | null = null;

          if (['NOTICE_PERIOD', 'CLEARANCE_PENDING', 'SETTLEMENT_PENDING', 'COMPLETED', 'APPROVED'].includes(c.status)) {
            rsgStatus = 'APPROVED';
            hrDecision = 'APPROVED';
            hrDecisionDate = c.approvalDate || null;
            hrRemarks = c.approvalRemarks || null;
          } else if (c.status === 'REJECTED') {
            rsgStatus = 'REJECTED';
            hrDecision = 'REJECTED';
            hrRemarks = c.rejectionReason || null;
          } else if (c.status === 'WITHDRAWN' || c.status === 'CANCELLED') {
            rsgStatus = 'WITHDRAWN';
          }

          const fallbackDate =
            c.proposedLastWorkingDate ||
            c.approvedLastWorkingDate ||
            c.submissionDate ||
            c.initiationDate ||
            now.toISOString().split('T')[0];

          const rsgNumber = `RSG-${year}-${String(nextSeq++).padStart(4, '0')}`;
          await db.insert(resignationRequests).values({
            resignationNumber: rsgNumber,
            caseId: c.id,
            employeeId: c.employeeId,
            companyId: c.companyId,
            submissionDate: c.submissionDate || c.initiationDate || now.toISOString().split('T')[0],
            proposedLastWorkingDate: fallbackDate,
            noticePeriodDays: Number(c.contractualNoticeDays ?? 30),
            reasonCategory: c.reasonCategory || 'PERSONAL',
            reasonDetails: (c.reasonDetails && c.reasonDetails.trim()) || c.reasonCategory || 'Employee Resignation',
            handoverPlan: c.handoverNotes || null,
            status: rsgStatus,
            hrDecision,
            hrDecisionDate,
            hrRemarks,
            createdAt: now,
            updatedAt: now,
          } as any);

          if (c.currentStage === 'INITIATION' && rsgStatus === 'SUBMITTED') {
            await db
              .update(separationCases)
              .set({ currentStage: 'APPROVAL', updatedAt: now })
              .where(eq(separationCases.id, c.id));
          }
        }
      }

      // Step 3: Repair colliding caseNumber / resignationNumber sequences if any exist
      const year = new Date().getFullYear();
      const allCases = await db
        .select({
          id: separationCases.id,
          caseNumber: separationCases.caseNumber,
        })
        .from(separationCases)
        .orderBy(asc(separationCases.createdAt), asc(separationCases.id));

      const usedCaseNums = new Set<string>();
      const caseNumRegex = new RegExp(`^SEP-${year}-(\\d+)$`, 'i');
      let maxCaseSeq = 0;
      for (const c of allCases) {
        const m = String(c.caseNumber || '').match(caseNumRegex);
        if (m) {
          const n = parseInt(m[1], 10);
          if (!Number.isNaN(n) && n > maxCaseSeq) maxCaseSeq = n;
        }
      }
      for (const c of allCases) {
        if (!usedCaseNums.has(c.caseNumber)) {
          usedCaseNums.add(c.caseNumber);
        } else {
          maxCaseSeq += 1;
          const fixedNum = `SEP-${year}-${String(maxCaseSeq).padStart(4, '0')}`;
          usedCaseNums.add(fixedNum);
          await db
            .update(separationCases)
            .set({ caseNumber: fixedNum })
            .where(eq(separationCases.id, c.id));
        }
      }

      const freshRsgs = await db
        .select({
          id: resignationRequests.id,
          resignationNumber: resignationRequests.resignationNumber,
        })
        .from(resignationRequests)
        .orderBy(asc(resignationRequests.createdAt), asc(resignationRequests.id));

      const usedRsgNums = new Set<string>();
      const rsgNumRegex2 = new RegExp(`^RSG-${year}-(\\d+)$`, 'i');
      let maxRsgSeq = 0;
      for (const r of freshRsgs) {
        const m = String(r.resignationNumber || '').match(rsgNumRegex2);
        if (m) {
          const n = parseInt(m[1], 10);
          if (!Number.isNaN(n) && n > maxRsgSeq) maxRsgSeq = n;
        }
      }
      for (const r of freshRsgs) {
        if (!usedRsgNums.has(r.resignationNumber)) {
          usedRsgNums.add(r.resignationNumber);
        } else {
          maxRsgSeq += 1;
          const fixedNum = `RSG-${year}-${String(maxRsgSeq).padStart(4, '0')}`;
          usedRsgNums.add(fixedNum);
          await db
            .update(resignationRequests)
            .set({ resignationNumber: fixedNum })
            .where(eq(resignationRequests.id, r.id));
        }
      }
    } catch (err) {
      console.warn('[Resignation Sync Warning]:', err);
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

/**
 * Marks any unpunched daily_attendance records strictly after an employee's Last Working Day
 * as NOT_SCHEDULED so post-exit weekly offs, holidays, and absent placeholders are never paid or counted.
 */
export async function cleanupPostExitUnpunchedAttendance(
  employeeId: string,
  lastWorkingDateStr: string
): Promise<void> {
  try {
    if (!employeeId || !lastWorkingDateStr) return;
    const cutoff = String(lastWorkingDateStr).substring(0, 10);
    await db
      .update(dailyAttendance)
      .set({
        attendanceStatus: 'NOT_SCHEDULED',
        weeklyOffSource: 'NONE',
        absentHours: '0.00',
        shortHours: '0.00',
        remarks: `After employee last working day (${cutoff})`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(dailyAttendance.employeeId, employeeId),
          gt(dailyAttendance.attendanceDate, cutoff),
          isNull(dailyAttendance.actualIn),
          isNull(dailyAttendance.firstPunchIn),
          sql`COALESCE(${dailyAttendance.workedHours}, 0) = 0`,
          sql`COALESCE(${dailyAttendance.actualWorkMinutes}, 0) = 0`
        )
      );
  } catch (err) {
    console.warn('[Post-Exit Attendance Cleanup Warning]:', err);
  }
}
