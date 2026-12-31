import { Router, type Response } from 'express';
import { and, desc, eq, ilike, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  departments,
  designations,
  disciplineCases,
  employees,
  employeeCompensation,
  employeeLoans,
  employeeStatusHistory,
  resignationRequests,
  separationCaseHistory,
  separationCases,
  separationCertificates,
  separationClearanceDepartments,
  separationClearanceTasks,
  separationEarlyReleases,
  separationExitInterviews,
  separationFinalSettlements,
  separationNoticeCalculations,
  separationSettings,
  users,
} from '../db/schema.ts';
import { getFinalSeparatedEmploymentStatus } from '../utils/employeeProfileLock.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import {
  consolidateClearanceTasksByDepartment,
  formatChecklistSummary,
  parseChecklistJson,
} from '../utils/clearanceConsolidation.ts';
import {
  buildSettlementDraftFromRecord,
  normalizeSettlementCalculations,
} from '../utils/settlementCalculation.ts';
import {
  cleanupPostExitUnpunchedAttendance,
  generateCaseNumber,
  generateCertificateNumber,
  generateEarlyReleaseNumber,
  generateResignationNumber,
  generateSettlementNumber,
  syncMissingResignationRequests,
} from './services/separationSync.ts';
import {
  formatStatusLabel,
  formatHistoryText,
  getStageIndex,
  isSettlementEditable,
  isSettlementPaid,
  isTerminalCaseStatus,
  sortHistoryTrailNewestFirst,
  validateCaseClosure,
  validateStageTransition,
} from '../utils/uiLabels.ts';

export const separationRouter = Router();

// ==========================================
// HELPERS
// ==========================================

const cleanUuid = (val: any): string | null => {
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim();
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(trimmed) ? trimmed : null;
};

const getTargetSeparatedEmploymentStatus = (_separationType?: string | null): string => {
  return getFinalSeparatedEmploymentStatus();
};

const syncEmployeeLifecycleFromSeparation = async (params: {
  employeeId: string;
  newEmploymentStatus: string;
  accountStatus: 'ACTIVE' | 'INACTIVE';
  lastWorkingDate?: string | null;
  changeReason: string;
  effectiveDate?: string;
  remarks?: string | null;
  userId?: string | null;
}) => {
  try {
    const [emp] = await db
      .select({
        id: employees.id,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        lastWorkingDate: employees.lastWorkingDate,
      })
      .from(employees)
      .where(eq(employees.id, params.employeeId))
      .limit(1);

    if (!emp) return;

    const finalLwd = params.lastWorkingDate || emp.lastWorkingDate || null;
    await db
      .update(employees)
      .set({
        employmentStatus: params.newEmploymentStatus,
        status: params.accountStatus,
        ...(finalLwd ? { lastWorkingDate: finalLwd } : {}),
        updatedAt: new Date(),
        ...(params.userId ? { updatedBy: params.userId } : {}),
      })
      .where(eq(employees.id, params.employeeId));

    if (emp.employmentStatus !== params.newEmploymentStatus || emp.status !== params.accountStatus) {
      await db.insert(employeeStatusHistory).values({
        employeeId: params.employeeId,
        previousStatus: emp.employmentStatus,
        newStatus: params.newEmploymentStatus,
        changeReason: params.changeReason,
        effectiveDate: params.effectiveDate || finalLwd || new Date().toISOString().split('T')[0],
        remarks: params.remarks || null,
        createdBy: params.userId || null,
      });
    }
  } catch (err) {
    console.warn('[Separation -> Employee Sync Warning]:', err);
  }
};

const safeAudit = async (
  req: AuthRequest,
  action: string,
  tableName: string,
  recordId: string,
  companyId?: string | null,
  oldState?: any,
  newState?: any,
  details?: string
) => {
  try {
    await logAudit({
      userId: req.dbUser?.id,
      action: action as any,
      module: 'Separation',
      tableName,
      recordId,
      previousState: oldState ? (typeof oldState === 'string' ? { raw: oldState } : oldState) : undefined,
      newState: newState ? (typeof newState === 'string' ? { raw: newState } : newState) : (details ? { note: details } : undefined),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  } catch (err) {
    console.warn('[Audit Warning]:', err);
  }
};

const recordCaseHistory = async (params: {
  caseId: string;
  action: string;
  title: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  details?: string | null;
  actionByUserId?: string | null;
}) => {
  try {
    await db.insert(separationCaseHistory).values({
      caseId: params.caseId,
      action: params.action,
      title: formatHistoryText(params.title),
      previousStatus: params.previousStatus || null,
      newStatus: params.newStatus || null,
      details: params.details ? formatHistoryText(params.details) : null,
      actionByUserId: params.actionByUserId || null,
      createdAt: new Date(),
    });
  } catch (err) {
    console.warn('[Case History Warning]:', err);
  }
};

// ==========================================
// 1. DASHBOARD STATS
// ==========================================

separationRouter.get('/dashboard-stats', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;
    const cleanedCompanyId = cleanUuid(companyId);
    const cond = cleanedCompanyId ? eq(separationCases.companyId, cleanedCompanyId) : undefined;
    const rsgCond = cleanedCompanyId ? eq(resignationRequests.companyId, cleanedCompanyId) : undefined;

    await syncMissingResignationRequests(cleanedCompanyId);

    const [cases, resignations, earlyReleases, clearancesRaw, settlements] = await Promise.all([
      db
        .select({
          id: separationCases.id,
          separationType: separationCases.separationType,
          status: separationCases.status,
          currentStage: separationCases.currentStage,
          proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
          approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
        })
        .from(separationCases)
        .where(cond),

      db.select({ id: resignationRequests.id, status: resignationRequests.status }).from(resignationRequests).where(rsgCond),
      db.select({ id: separationEarlyReleases.id, status: separationEarlyReleases.status }).from(separationEarlyReleases),
      db.select({
        id: separationClearanceTasks.id,
        caseId: separationClearanceTasks.caseId,
        status: separationClearanceTasks.status,
        departmentCode: separationClearanceTasks.departmentCode,
      }).from(separationClearanceTasks),
      db.select({ id: separationFinalSettlements.id, status: separationFinalSettlements.status }).from(separationFinalSettlements),
    ]);

    const clearances = consolidateClearanceTasksByDepartment(clearancesRaw);

    const todayStr = new Date().toISOString().split('T')[0];

    const stats = {
      totalCases: cases.length,
      activeCases: cases.filter(c => c.status !== 'COMPLETED' && c.status !== 'REJECTED' && c.status !== 'WITHDRAWN' && c.status !== 'CANCELLED').length,
      pendingResignations: resignations.filter(r => r.status === 'SUBMITTED' || r.status === 'PENDING_MANAGER_APPROVAL' || r.status === 'PENDING_HR_APPROVAL').length,
      approvedResignations: resignations.filter(r => r.status === 'APPROVED').length,
      servingNoticePeriod: cases.filter(c => c.status === 'NOTICE_PERIOD' || c.currentStage === 'NOTICE_PERIOD').length,
      upcomingLastWorkingDates: cases.filter(c => {
        const lwd = c.approvedLastWorkingDate || c.proposedLastWorkingDate;
        return lwd && lwd >= todayStr;
      }).length,
      pendingEarlyReleases: earlyReleases.filter(e => e.status === 'REQUESTED').length,
      terminationCases: cases.filter(c => c.separationType === 'TERMINATION').length,
      dismissalCases: cases.filter(c => c.separationType === 'DISMISSAL').length,
      upcomingRetirements: cases.filter(c => c.separationType === 'RETIREMENT').length,
      contractExpirySoon: cases.filter(c => c.separationType === 'CONTRACT_EXPIRY').length,
      positionAbolitionCases: cases.filter(c => c.separationType === 'POSITION_ABOLITION').length,
      pendingExitInterviews: cases.filter(c => c.currentStage === 'EXIT_INTERVIEW' || c.status === 'CLEARANCE_PENDING').length,
      pendingClearances: clearances.filter(cl => cl.status === 'PENDING' || cl.status === 'IN_PROGRESS' || cl.status === 'ISSUE_REPORTED').length,
      pendingAssetReturns: clearances.filter(cl => cl.departmentCode === 'COMPANY_ASSETS' && cl.status !== 'CLEARED').length,
      pendingFinalSettlements: settlements.filter(s => s.status === 'DRAFT' || s.status === 'VERIFIED_BY_HR').length,
      settlementsAwaitingApproval: settlements.filter(s => s.status === 'APPROVAL_PENDING').length,
      settlementsAwaitingPayment: settlements.filter(s => s.status === 'APPROVED').length,
      completedSeparations: cases.filter(c => c.status === 'COMPLETED' || c.currentStage === 'CLOSED').length,
      byType: {
        RESIGNATION: cases.filter(c => c.separationType === 'RESIGNATION').length,
        TERMINATION: cases.filter(c => c.separationType === 'TERMINATION').length,
        DISMISSAL: cases.filter(c => c.separationType === 'DISMISSAL').length,
        RETIREMENT: cases.filter(c => c.separationType === 'RETIREMENT').length,
        CONTRACT_EXPIRY: cases.filter(c => c.separationType === 'CONTRACT_EXPIRY').length,
        POSITION_ABOLITION: cases.filter(c => c.separationType === 'POSITION_ABOLITION').length,
      },
      byStage: {
        INITIATION: cases.filter(c => c.currentStage === 'INITIATION').length,
        APPROVAL: cases.filter(c => c.currentStage === 'APPROVAL').length,
        NOTICE_PERIOD: cases.filter(c => c.currentStage === 'NOTICE_PERIOD').length,
        EXIT_INTERVIEW: cases.filter(c => c.currentStage === 'EXIT_INTERVIEW').length,
        CLEARANCE: cases.filter(c => c.currentStage === 'CLEARANCE').length,
        FINAL_SETTLEMENT: cases.filter(c => c.currentStage === 'FINAL_SETTLEMENT').length,
        SETTLEMENT_PAID: cases.filter(c => c.currentStage === 'SETTLEMENT_PAID').length,
        CERTIFICATE_ISSUED: cases.filter(c => c.currentStage === 'CERTIFICATE_ISSUED').length,
        CLOSED: cases.filter(c => c.currentStage === 'CLOSED').length,
      },
    };

    res.json({ success: true, data: stats });
  } catch (err: any) {
    console.error('Error fetching separation dashboard stats:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. SEPARATION CASES CRUD & DOSSIER
// ==========================================

separationRouter.get('/cases', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, status, stage, separationType, search } = req.query as Record<string, string>;
    const conditions: any[] = [];

    const cleanedCompanyId = cleanUuid(companyId);
    await syncMissingResignationRequests(cleanedCompanyId);
    if (cleanedCompanyId) conditions.push(eq(separationCases.companyId, cleanedCompanyId));
    if (status && status !== 'ALL') conditions.push(eq(separationCases.status, status));
    if (stage && stage !== 'ALL') conditions.push(eq(separationCases.currentStage, stage));
    if (separationType && separationType !== 'ALL') conditions.push(eq(separationCases.separationType, separationType));

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(separationCases.caseNumber, term),
          ilike(employees.fullName, term),
          ilike(employees.employeeId, term),
          ilike(departments.departmentName, term)
        )
      );
    }

    const rows = await db
      .select({
        id: separationCases.id,
        caseNumber: separationCases.caseNumber,
        companyId: separationCases.companyId,
        employeeId: separationCases.employeeId,
        separationType: separationCases.separationType,
        status: separationCases.status,
        currentStage: separationCases.currentStage,
        initiationDate: separationCases.initiationDate,
        submissionDate: separationCases.submissionDate,
        proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
        approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
        actualLastWorkingDate: separationCases.actualLastWorkingDate,
        contractualNoticeDays: separationCases.contractualNoticeDays,
        noticePeriodServedDays: separationCases.noticePeriodServedDays,
        noticePeriodShortfallDays: separationCases.noticePeriodShortfallDays,
        noticePeriodWaiverDays: separationCases.noticePeriodWaiverDays,
        noticePeriodTreatment: separationCases.noticePeriodTreatment,
        reasonCategory: separationCases.reasonCategory,
        reasonDetails: separationCases.reasonDetails,
        handoverNotes: separationCases.handoverNotes,
        disciplinaryCaseId: separationCases.disciplinaryCaseId,
        initiatedByUserId: separationCases.initiatedByUserId,
        approvedByUserId: separationCases.approvedByUserId,
        approvalDate: separationCases.approvalDate,
        approvalRemarks: separationCases.approvalRemarks,
        rejectionReason: separationCases.rejectionReason,
        closedAt: separationCases.closedAt,
        closedByUserId: separationCases.closedByUserId,
        confidentialRemarks: separationCases.confidentialRemarks,
        createdAt: separationCases.createdAt,
        updatedAt: separationCases.updatedAt,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        initiatedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(separationCases)
      .leftJoin(employees, eq(separationCases.employeeId, employees.id))
      .leftJoin(companies, eq(separationCases.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(users, eq(separationCases.initiatedByUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(separationCases.createdAt), desc(separationCases.caseNumber));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching separation cases:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.get('/cases/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const [caseRec] = await db
      .select({
        id: separationCases.id,
        caseNumber: separationCases.caseNumber,
        companyId: separationCases.companyId,
        employeeId: separationCases.employeeId,
        separationType: separationCases.separationType,
        status: separationCases.status,
        currentStage: separationCases.currentStage,
        initiationDate: separationCases.initiationDate,
        submissionDate: separationCases.submissionDate,
        proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
        approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
        actualLastWorkingDate: separationCases.actualLastWorkingDate,
        contractualNoticeDays: separationCases.contractualNoticeDays,
        noticePeriodServedDays: separationCases.noticePeriodServedDays,
        noticePeriodShortfallDays: separationCases.noticePeriodShortfallDays,
        noticePeriodWaiverDays: separationCases.noticePeriodWaiverDays,
        noticePeriodTreatment: separationCases.noticePeriodTreatment,
        reasonCategory: separationCases.reasonCategory,
        reasonDetails: separationCases.reasonDetails,
        handoverNotes: separationCases.handoverNotes,
        disciplinaryCaseId: separationCases.disciplinaryCaseId,
        initiatedByUserId: separationCases.initiatedByUserId,
        approvedByUserId: separationCases.approvedByUserId,
        approvalDate: separationCases.approvalDate,
        approvalRemarks: separationCases.approvalRemarks,
        rejectionReason: separationCases.rejectionReason,
        closedAt: separationCases.closedAt,
        closedByUserId: separationCases.closedByUserId,
        supportingDocumentsJson: separationCases.supportingDocumentsJson,
        confidentialRemarks: separationCases.confidentialRemarks,
        createdAt: separationCases.createdAt,
        updatedAt: separationCases.updatedAt,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        joiningDate: employees.joiningDate,
        companyName: companies.companyName,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        disciplinaryCaseNumber: disciplineCases.caseNumber,
      })
      .from(separationCases)
      .leftJoin(employees, eq(separationCases.employeeId, employees.id))
      .leftJoin(companies, eq(separationCases.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(disciplineCases, eq(separationCases.disciplinaryCaseId, disciplineCases.id))
      .where(eq(separationCases.id, caseId))
      .limit(1);

    if (!caseRec) {
      return res.status(404).json({ success: false, error: 'Separation case not found' });
    }

    // Load related items
    const [resignations, earlyReleases, exitInterviews, rawClearanceTasks, settlements, certificates, history] =
      await Promise.all([
        db.select().from(resignationRequests).where(eq(resignationRequests.caseId, caseId)),
        db.select().from(separationEarlyReleases).where(eq(separationEarlyReleases.caseId, caseId)),
        db.select().from(separationExitInterviews).where(eq(separationExitInterviews.caseId, caseId)),
        db.select().from(separationClearanceTasks).where(eq(separationClearanceTasks.caseId, caseId)).orderBy(separationClearanceTasks.createdAt),
        db.select().from(separationFinalSettlements).where(eq(separationFinalSettlements.caseId, caseId)),
        db.select().from(separationCertificates).where(eq(separationCertificates.caseId, caseId)),
        db.select().from(separationCaseHistory).where(eq(separationCaseHistory.caseId, caseId)).orderBy(desc(separationCaseHistory.createdAt)),
      ]);

    const clearanceTasks = consolidateClearanceTasksByDepartment(rawClearanceTasks);
    const sortedHistory = sortHistoryTrailNewestFirst(history);

    res.json({
      success: true,
      data: {
        ...caseRec,
        resignations,
        earlyReleases,
        exitInterviews,
        clearanceTasks,
        settlements,
        certificates,
        history: sortedHistory,
      },
    });
  } catch (err: any) {
    console.error('Error fetching separation case dossier:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/cases', async (req: AuthRequest, res: Response) => {
  try {
    const {
      employeeId,
      companyId,
      separationType,
      initiationDate = new Date().toISOString().split('T')[0],
      proposedLastWorkingDate,
      contractualNoticeDays = 30,
      reasonCategory,
      reasonDetails,
      handoverNotes,
      disciplinaryCaseId,
      confidentialRemarks,
    } = req.body;

    const empId = cleanUuid(employeeId);
    if (!empId) return res.status(400).json({ success: false, error: 'Valid employee ID is required' });

    const emp = await db.select().from(employees).where(eq(employees.id, empId)).limit(1);
    if (!emp.length) return res.status(404).json({ success: false, error: 'Employee not found' });

    const compId = cleanUuid(companyId) || emp[0].companyId;
    const normalizedType = separationType || 'RESIGNATION';
    const isResignation = normalizedType === 'RESIGNATION';

    // Prevent duplicate active separation cases or active resignations for the same employee
    const existingActiveCase = await db
      .select({
        id: separationCases.id,
        caseNumber: separationCases.caseNumber,
        separationType: separationCases.separationType,
        status: separationCases.status,
      })
      .from(separationCases)
      .where(
        and(
          eq(separationCases.employeeId, empId),
          notInArray(separationCases.status, ['REJECTED', 'WITHDRAWN', 'CANCELLED', 'COMPLETED'])
        )
      )
      .limit(1);

    if (existingActiveCase.length > 0) {
      return res.status(409).json({
        success: false,
        error: `Employee already has an active separation case (${existingActiveCase[0].caseNumber} — ${existingActiveCase[0].status.replace(/_/g, ' ')}). Withdraw or resolve it before initiating another.`,
      });
    }

    if (isResignation) {
      const existingActiveRsg = await db
        .select({
          id: resignationRequests.id,
          resignationNumber: resignationRequests.resignationNumber,
          status: resignationRequests.status,
        })
        .from(resignationRequests)
        .where(
          and(
            eq(resignationRequests.employeeId, empId),
            inArray(resignationRequests.status, [
              'SUBMITTED',
              'PENDING_MANAGER_APPROVAL',
              'PENDING_HR_APPROVAL',
              'APPROVED',
              'WITHDRAWAL_REQUESTED',
            ])
          )
        )
        .limit(1);

      if (existingActiveRsg.length > 0) {
        return res.status(409).json({
          success: false,
          error: `Employee already has an active resignation (${existingActiveRsg[0].resignationNumber} — ${existingActiveRsg[0].status.replace(/_/g, ' ')}).`,
        });
      }
    }

    const caseNumber = await generateCaseNumber();
    const now = new Date();

    // Calculate default proposed LWD if not provided
    let defaultLwd = proposedLastWorkingDate;
    if (!defaultLwd) {
      const d = new Date(initiationDate);
      d.setDate(d.getDate() + Number(contractualNoticeDays || 30));
      defaultLwd = d.toISOString().split('T')[0];
    }

    const inserted = await db
      .insert(separationCases)
      .values({
        caseNumber,
        companyId: compId,
        employeeId: empId,
        separationType: normalizedType,
        status: isResignation ? 'SUBMITTED' : 'UNDER_REVIEW',
        currentStage: isResignation ? 'APPROVAL' : 'INITIATION',
        initiationDate,
        submissionDate: initiationDate,
        proposedLastWorkingDate: defaultLwd,
        contractualNoticeDays: Number(contractualNoticeDays) || 30,
        reasonCategory: reasonCategory || 'PERSONAL',
        reasonDetails: reasonDetails ? reasonDetails.trim() : null,
        handoverNotes: handoverNotes || null,
        disciplinaryCaseId: cleanUuid(disciplinaryCaseId),
        initiatedByUserId: req.dbUser?.id || null,
        confidentialRemarks: confidentialRemarks || null,
        createdAt: now,
        updatedAt: now,
      } as any)
      .returning();

    const newCase = inserted[0];
    let createdResignation: any = null;

    // Automatically register a resignation_requests record so RESIGNATION cases appear in Resignations & Approval queues
    if (isResignation) {
      const rsgNumber = await generateResignationNumber();
      const [newRsg] = await db
        .insert(resignationRequests)
        .values({
          resignationNumber: rsgNumber,
          caseId: newCase.id,
          employeeId: empId,
          companyId: compId,
          submissionDate: initiationDate,
          proposedLastWorkingDate: defaultLwd,
          noticePeriodDays: Number(contractualNoticeDays) || 30,
          reasonCategory: reasonCategory || 'PERSONAL',
          reasonDetails: (reasonDetails && reasonDetails.trim()) || reasonCategory || 'Employee Resignation',
          handoverPlan: handoverNotes || null,
          status: 'SUBMITTED',
          createdAt: now,
          updatedAt: now,
        } as any)
        .returning();
      createdResignation = newRsg;
    }

    // Automatically move active employee into NOTICE_PERIOD once resignation/separation case is initiated
    await syncEmployeeLifecycleFromSeparation({
      employeeId: empId,
      newEmploymentStatus: 'NOTICE_PERIOD',
      accountStatus: 'ACTIVE',
      lastWorkingDate: defaultLwd,
      changeReason: `Separation case ${caseNumber} initiated (${normalizedType})`,
      effectiveDate: initiationDate,
      remarks: reasonDetails ? reasonDetails.trim() : `Proposed LWD: ${defaultLwd}`,
      userId: req.dbUser?.id || null,
    });

    // Audit and history
    const typeLabel = formatStatusLabel(normalizedType);
    const reasonLabel = formatStatusLabel(reasonCategory || 'Standard');
    await recordCaseHistory({
      caseId: newCase.id,
      action: 'SEPARATION_INITIATED',
      title: `Separation Case ${caseNumber} initiated (${typeLabel})`,
      newStatus: newCase.status,
      details: `Type: ${typeLabel}. Proposed LWD: ${defaultLwd}. Reason: ${reasonLabel}`,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'CREATE', 'separation_cases', newCase.id, compId, null, newCase);

    res.status(201).json({ success: true, data: newCase, resignation: createdResignation });
  } catch (err: any) {
    console.error('Error initiating separation case:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Advance stage (strict sequential workflow, no duplicates or backward jumps)
separationRouter.post('/cases/:id/stage', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const existing = await db.select().from(separationCases).where(eq(separationCases.id, caseId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const { nextStage, status, notes } = req.body;
    if (!nextStage) return res.status(400).json({ success: false, error: 'Next stage is required' });

    const [rsgs, rawClearances, settlements, certs, interviews] = await Promise.all([
      db.select({ status: resignationRequests.status }).from(resignationRequests).where(eq(resignationRequests.caseId, caseId)),
      db.select().from(separationClearanceTasks).where(eq(separationClearanceTasks.caseId, caseId)),
      db.select({ status: separationFinalSettlements.status }).from(separationFinalSettlements).where(eq(separationFinalSettlements.caseId, caseId)).limit(1),
      db.select({ id: separationCertificates.id }).from(separationCertificates).where(eq(separationCertificates.caseId, caseId)),
      db.select({ id: separationExitInterviews.id }).from(separationExitInterviews).where(eq(separationExitInterviews.caseId, caseId)),
    ]);

    const consolidatedClearances = consolidateClearanceTasksByDepartment(rawClearances);
    const clearedCount = consolidatedClearances.filter((t) => t.status === 'CLEARED' || t.status === 'WAIVED').length;

    const validation = validateStageTransition({
      currentStage: existing[0].currentStage,
      caseStatus: existing[0].status,
      nextStage,
      hasResignation: rsgs.length > 0,
      resignationStatus: rsgs[0]?.status || null,
      exitInterviewCount: interviews.length,
      clearanceCount: consolidatedClearances.length,
      clearedCount,
      settlementStatus: settlements[0]?.status || null,
      certificateCount: certs.length,
    });

    if (!validation.allowed) {
      return res.status(409).json({ success: false, error: validation.error });
    }

    const nextStageLabel = formatStatusLabel(nextStage);
    const typeLabel = formatStatusLabel(existing[0].separationType);
    const nextCaseStatus =
      status ||
      (nextStage === 'NOTICE_PERIOD'
        ? 'NOTICE_PERIOD'
        : nextStage === 'CLEARANCE'
        ? 'CLEARANCE_PENDING'
        : nextStage === 'FINAL_SETTLEMENT'
        ? 'SETTLEMENT_PENDING'
        : nextStage === 'CLOSED'
        ? 'COMPLETED'
        : existing[0].status);

    const updated = await db
      .update(separationCases)
      .set({
        currentStage: nextStage,
        status: nextCaseStatus,
        updatedAt: new Date(),
      })
      .where(eq(separationCases.id, caseId))
      .returning();

    // Sync employee profile status when stage changes
    if (nextStage === 'NOTICE_PERIOD') {
      await syncEmployeeLifecycleFromSeparation({
        employeeId: existing[0].employeeId,
        newEmploymentStatus: 'NOTICE_PERIOD',
        accountStatus: 'ACTIVE',
        lastWorkingDate: existing[0].approvedLastWorkingDate || existing[0].proposedLastWorkingDate,
        changeReason: `Separation case ${existing[0].caseNumber} moved to Notice Period`,
        remarks: notes || null,
        userId: req.dbUser?.id || null,
      });
    } else if (nextStage === 'SETTLEMENT_PAID' || nextStage === 'CLOSED') {
      const targetStatus = getTargetSeparatedEmploymentStatus(existing[0].separationType);
      const finalLwd =
        existing[0].actualLastWorkingDate ||
        existing[0].approvedLastWorkingDate ||
        existing[0].proposedLastWorkingDate ||
        new Date().toISOString().split('T')[0];
      await syncEmployeeLifecycleFromSeparation({
        employeeId: existing[0].employeeId,
        newEmploymentStatus: targetStatus,
        accountStatus: 'INACTIVE',
        lastWorkingDate: finalLwd,
        changeReason: `Separation case ${existing[0].caseNumber} reached ${nextStageLabel} (Method: ${typeLabel})`,
        effectiveDate: finalLwd,
        remarks: notes || `Separation method: ${typeLabel}`,
        userId: req.dbUser?.id || null,
      });
      await cleanupPostExitUnpunchedAttendance(existing[0].employeeId, finalLwd);
    }

    await recordCaseHistory({
      caseId,
      action: 'STAGE_ADVANCED',
      title: `Advanced stage to ${nextStageLabel}`,
      previousStatus: existing[0].status,
      newStatus: updated[0].status,
      details: notes ? formatHistoryText(notes) : `Moved to ${nextStageLabel}`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error advancing separation stage:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Finalize and Close Separation Case (Crucial: Updates employee master status without deleting records)
separationRouter.post('/cases/:id/close', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const existing = await db.select().from(separationCases).where(eq(separationCases.id, caseId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const [rawClearances, settlements] = await Promise.all([
      db.select().from(separationClearanceTasks).where(eq(separationClearanceTasks.caseId, caseId)),
      db.select({ status: separationFinalSettlements.status }).from(separationFinalSettlements).where(eq(separationFinalSettlements.caseId, caseId)).limit(1),
    ]);

    const consolidatedClearances = consolidateClearanceTasksByDepartment(rawClearances);
    const clearedCount = consolidatedClearances.filter((t) => t.status === 'CLEARED' || t.status === 'WAIVED').length;

    const closureCheck = validateCaseClosure({
      currentStage: existing[0].currentStage,
      caseStatus: existing[0].status,
      clearanceCount: consolidatedClearances.length,
      clearedCount,
      settlementStatus: settlements[0]?.status || null,
    });

    if (!closureCheck.allowed) {
      return res.status(409).json({ success: false, error: closureCheck.error });
    }

    const { actualLastWorkingDate, closureNotes } = req.body;
    const finalLwd = actualLastWorkingDate || existing[0].approvedLastWorkingDate || existing[0].proposedLastWorkingDate || new Date().toISOString().split('T')[0];

    // All finalized/settled separations set actual employment status to INACTIVE.
    // The separation method (RESIGNATION, TERMINATION, etc.) remains recorded in separation_cases.
    const targetEmploymentStatus = getTargetSeparatedEmploymentStatus(existing[0].separationType);
    const statusLabel = formatStatusLabel(targetEmploymentStatus);
    const typeLabel = formatStatusLabel(existing[0].separationType);

    // 1. Update separation case
    const updatedCase = await db
      .update(separationCases)
      .set({
        status: 'COMPLETED',
        currentStage: 'CLOSED',
        actualLastWorkingDate: finalLwd,
        closedAt: new Date(),
        closedByUserId: req.dbUser?.id || null,
        confidentialRemarks: closureNotes || existing[0].confidentialRemarks,
        updatedAt: new Date(),
      })
      .where(eq(separationCases.id, caseId))
      .returning();

    // 2. Update employee master record (NEVER DELETE, set employmentStatus & status to INACTIVE, and log lifecycle history)
    await syncEmployeeLifecycleFromSeparation({
      employeeId: existing[0].employeeId,
      newEmploymentStatus: targetEmploymentStatus,
      accountStatus: 'INACTIVE',
      lastWorkingDate: finalLwd,
      changeReason: `Separation case ${existing[0].caseNumber} closed (Method: ${typeLabel})`,
      effectiveDate: finalLwd,
      remarks: closureNotes || `Final separation completed (Method: ${typeLabel}) and archived.`,
      userId: req.dbUser?.id || null,
    });

    await cleanupPostExitUnpunchedAttendance(existing[0].employeeId, finalLwd);

    await recordCaseHistory({
      caseId,
      action: 'SEPARATION_COMPLETED',
      title: `Separation closed. Employment status set to ${statusLabel} (Method: ${typeLabel})`,
      previousStatus: existing[0].status,
      newStatus: 'COMPLETED',
      details: `Actual Last Working Date: ${finalLwd}. Separation Method: ${typeLabel}. Note: Historical master and ledger records preserved.`,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'UPDATE', 'separation_cases', caseId, existing[0].companyId, existing[0], updatedCase[0], `Separation case closed for employee ${existing[0].employeeId}`);

    res.json({ success: true, data: updatedCase[0], message: `Separation completed. Employee marked ${statusLabel} (method: ${typeLabel}).` });
  } catch (err: any) {
    console.error('Error closing separation case:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. RESIGNATION MANAGEMENT
// ==========================================

separationRouter.get('/resignations', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, status } = req.query as Record<string, string>;
    const cleanedCompanyId = cleanUuid(companyId);

    // Ensure any RESIGNATION separation cases missing a resignation_requests row are backfilled
    await syncMissingResignationRequests(cleanedCompanyId);

    const conditions: any[] = [];
    if (cleanedCompanyId) conditions.push(eq(resignationRequests.companyId, cleanedCompanyId));
    if (status && status !== 'ALL') conditions.push(eq(resignationRequests.status, status as any));

    const rows = await db
      .select({
        id: resignationRequests.id,
        resignationNumber: resignationRequests.resignationNumber,
        caseId: resignationRequests.caseId,
        caseNumber: separationCases.caseNumber,
        caseStatus: separationCases.status,
        caseCurrentStage: separationCases.currentStage,
        employeeId: resignationRequests.employeeId,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        companyId: resignationRequests.companyId,
        companyName: companies.companyName,
        submissionDate: resignationRequests.submissionDate,
        proposedLastWorkingDate: resignationRequests.proposedLastWorkingDate,
        approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
        noticePeriodDays: resignationRequests.noticePeriodDays,
        reasonCategory: resignationRequests.reasonCategory,
        reasonDetails: resignationRequests.reasonDetails,
        handoverPlan: resignationRequests.handoverPlan,
        status: resignationRequests.status,
        managerDecision: resignationRequests.managerDecision,
        managerDecisionDate: resignationRequests.managerDecisionDate,
        managerRemarks: resignationRequests.managerRemarks,
        hrDecision: resignationRequests.hrDecision,
        hrDecisionDate: resignationRequests.hrDecisionDate,
        hrRemarks: resignationRequests.hrRemarks,
        isWithdrawalRequested: resignationRequests.isWithdrawalRequested,
        withdrawalReason: resignationRequests.withdrawalReason,
        createdAt: resignationRequests.createdAt,
      })
      .from(resignationRequests)
      .leftJoin(separationCases, eq(resignationRequests.caseId, separationCases.id))
      .leftJoin(employees, eq(resignationRequests.employeeId, employees.id))
      .leftJoin(companies, eq(resignationRequests.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(resignationRequests.createdAt), desc(resignationRequests.resignationNumber));

    const caseIds = Array.from(new Set(rows.map((r) => r.caseId).filter(Boolean)));
    const settlementByCase = new Map<string, string>();
    if (caseIds.length > 0) {
      const settlementRows = await db
        .select({
          caseId: separationFinalSettlements.caseId,
          status: separationFinalSettlements.status,
        })
        .from(separationFinalSettlements)
        .where(inArray(separationFinalSettlements.caseId, caseIds));
      for (const s of settlementRows) {
        const prev = settlementByCase.get(s.caseId);
        if (!prev || isSettlementPaid(s.status)) {
          settlementByCase.set(s.caseId, s.status);
        }
      }
    }

    const enrichedRows = rows.map((r) => ({
      ...r,
      settlementStatus: settlementByCase.get(r.caseId) || null,
    }));

    res.json({ success: true, data: enrichedRows });
  } catch (err: any) {
    console.error('Error fetching resignation requests:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/resignations', async (req: AuthRequest, res: Response) => {
  try {
    const {
      employeeId,
      submissionDate = new Date().toISOString().split('T')[0],
      proposedLastWorkingDate,
      noticePeriodDays = 30,
      reasonCategory,
      reasonDetails,
      handoverPlan,
      supportingDocUrl,
    } = req.body;

    const empId = cleanUuid(employeeId);
    if (!empId) return res.status(400).json({ success: false, error: 'Valid employee ID is required' });

    const emp = await db.select().from(employees).where(eq(employees.id, empId)).limit(1);
    if (!emp.length) return res.status(404).json({ success: false, error: 'Employee not found' });

    // Prevent duplicate active resignations or active separation cases for the same employee
    const existingActiveRsg = await db
      .select({
        id: resignationRequests.id,
        resignationNumber: resignationRequests.resignationNumber,
        status: resignationRequests.status,
      })
      .from(resignationRequests)
      .where(
        and(
          eq(resignationRequests.employeeId, empId),
          inArray(resignationRequests.status, [
            'SUBMITTED',
            'PENDING_MANAGER_APPROVAL',
            'PENDING_HR_APPROVAL',
            'APPROVED',
            'WITHDRAWAL_REQUESTED',
          ])
        )
      )
      .limit(1);

    if (existingActiveRsg.length > 0) {
      return res.status(409).json({
        success: false,
        error: `Employee already has an active resignation (${existingActiveRsg[0].resignationNumber} — ${existingActiveRsg[0].status.replace(/_/g, ' ')}). Withdraw or complete it before submitting another.`,
      });
    }

    const existingActiveCase = await db
      .select({
        id: separationCases.id,
        caseNumber: separationCases.caseNumber,
        status: separationCases.status,
      })
      .from(separationCases)
      .where(
        and(
          eq(separationCases.employeeId, empId),
          notInArray(separationCases.status, ['REJECTED', 'WITHDRAWN', 'CANCELLED', 'COMPLETED'])
        )
      )
      .limit(1);

    if (existingActiveCase.length > 0) {
      return res.status(409).json({
        success: false,
        error: `Employee already has an active separation case (${existingActiveCase[0].caseNumber} — ${existingActiveCase[0].status.replace(/_/g, ' ')}).`,
      });
    }

    const noticeDaysNum = Number(noticePeriodDays) || 30;
    let finalProposedLwd = proposedLastWorkingDate;
    if (!finalProposedLwd) {
      const d = new Date(submissionDate);
      d.setDate(d.getDate() + noticeDaysNum);
      finalProposedLwd = d.toISOString().split('T')[0];
    }
    const safeReasonDetails = (reasonDetails && String(reasonDetails).trim()) || reasonCategory || 'Employee Resignation';
    const now = new Date();

    // 1. Create or link separation case
    const caseNumber = await generateCaseNumber();
    const [newCase] = await db
      .insert(separationCases)
      .values({
        caseNumber,
        companyId: emp[0].companyId,
        employeeId: empId,
        separationType: 'RESIGNATION',
        status: 'SUBMITTED',
        currentStage: 'APPROVAL',
        initiationDate: submissionDate,
        submissionDate,
        proposedLastWorkingDate: finalProposedLwd,
        contractualNoticeDays: noticeDaysNum,
        reasonCategory: reasonCategory || 'PERSONAL',
        reasonDetails: safeReasonDetails,
        handoverNotes: handoverPlan || null,
        initiatedByUserId: req.dbUser?.id || null,
        createdAt: now,
        updatedAt: now,
      } as any)
      .returning();

    // 2. Create resignation request
    const rsgNumber = await generateResignationNumber();
    const [newRsg] = await db
      .insert(resignationRequests)
      .values({
        resignationNumber: rsgNumber,
        caseId: newCase.id,
        employeeId: empId,
        companyId: emp[0].companyId,
        submissionDate,
        proposedLastWorkingDate: finalProposedLwd,
        noticePeriodDays: noticeDaysNum,
        reasonCategory: reasonCategory || 'PERSONAL',
        reasonDetails: safeReasonDetails,
        handoverPlan: handoverPlan || null,
        supportingDocUrl: supportingDocUrl || null,
        status: 'SUBMITTED',
        createdAt: now,
        updatedAt: now,
      } as any)
      .returning();

    await recordCaseHistory({
      caseId: newCase.id,
      action: 'RESIGNATION_SUBMITTED',
      title: `Resignation ${rsgNumber} submitted`,
      newStatus: 'SUBMITTED',
      details: `Proposed LWD: ${finalProposedLwd}. Reason: ${formatStatusLabel(reasonCategory || 'PERSONAL')}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: { resignation: newRsg, case: newCase } });
  } catch (err: any) {
    console.error('Error submitting resignation:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/resignations/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rsgId = cleanUuid(id);
    if (!rsgId) return res.status(400).json({ success: false, error: 'Invalid resignation ID' });

    const rsg = await db.select().from(resignationRequests).where(eq(resignationRequests.id, rsgId)).limit(1);
    if (!rsg.length) return res.status(404).json({ success: false, error: 'Resignation not found' });

    const { approvedLwd, remarks, role = 'HR' } = req.body || {};
    if (['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(rsg[0].status)) {
      return res.status(409).json({
        success: false,
        error: `This resignation is already ${formatStatusLabel(rsg[0].status).toLowerCase()} and cannot be approved again.`,
      });
    }
    if (role === 'MANAGER' && rsg[0].managerDecision === 'APPROVED') {
      return res.status(409).json({
        success: false,
        error: 'Manager approval has already been recorded for this resignation.',
      });
    }
    const finalLwd = (approvedLwd && String(approvedLwd).trim()) || rsg[0].proposedLastWorkingDate;
    const todayStr = new Date().toISOString().split('T')[0];

    // Update resignation request
    const updatePayload: any = {
      updatedAt: new Date(),
    };

    if (role === 'MANAGER') {
      updatePayload.managerDecision = 'APPROVED';
      updatePayload.managerDecisionDate = todayStr;
      updatePayload.managerRemarks = remarks || 'Approved by Reporting Manager';
      updatePayload.managerProposedLwd = finalLwd;
      updatePayload.status = 'PENDING_HR_APPROVAL';
    } else {
      updatePayload.hrDecision = 'APPROVED';
      updatePayload.hrDecisionDate = todayStr;
      updatePayload.hrRemarks = remarks || 'Approved by HR';
      updatePayload.status = 'APPROVED';
    }

    const [updatedRsg] = await db
      .update(resignationRequests)
      .set(updatePayload)
      .where(eq(resignationRequests.id, rsgId))
      .returning();

    if (role === 'MANAGER') {
      await db
        .update(separationCases)
        .set({
          status: 'APPROVAL_PENDING',
          currentStage: 'APPROVAL',
          approvedLastWorkingDate: finalLwd,
          updatedAt: new Date(),
        })
        .where(eq(separationCases.id, rsg[0].caseId));
    }

    // If fully approved by HR, update case to NOTICE_PERIOD and set approvedLastWorkingDate
    if (updatePayload.status === 'APPROVED') {
      await db
        .update(separationCases)
        .set({
          status: 'NOTICE_PERIOD',
          currentStage: 'NOTICE_PERIOD',
          approvedLastWorkingDate: finalLwd,
          approvedByUserId: req.dbUser?.id || null,
          approvalDate: todayStr,
          approvalRemarks: remarks || 'Resignation approved and notice period active.',
          updatedAt: new Date(),
        })
        .where(eq(separationCases.id, rsg[0].caseId));

      // Also set employee employmentStatus to NOTICE_PERIOD and sync lastWorkingDate
      await syncEmployeeLifecycleFromSeparation({
        employeeId: rsg[0].employeeId,
        newEmploymentStatus: 'NOTICE_PERIOD',
        accountStatus: 'ACTIVE',
        lastWorkingDate: finalLwd,
        changeReason: `Resignation approved by HR`,
        effectiveDate: todayStr,
        remarks: remarks || `Approved LWD: ${finalLwd}`,
        userId: req.dbUser?.id || null,
      });

      await cleanupPostExitUnpunchedAttendance(rsg[0].employeeId, finalLwd);
    }

    await recordCaseHistory({
      caseId: rsg[0].caseId,
      action: 'RESIGNATION_APPROVED',
      title: `Resignation approved by ${role}`,
      newStatus: updatePayload.status,
      details: `Approved LWD: ${finalLwd}. Remarks: ${remarks || 'None'}`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updatedRsg });
  } catch (err: any) {
    console.error('Error approving resignation:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/resignations/:id/reject', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rsgId = cleanUuid(id);
    if (!rsgId) return res.status(400).json({ success: false, error: 'Invalid resignation ID' });

    const rsg = await db.select().from(resignationRequests).where(eq(resignationRequests.id, rsgId)).limit(1);
    if (!rsg.length) return res.status(404).json({ success: false, error: 'Resignation not found' });

    if (['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(rsg[0].status)) {
      return res.status(409).json({
        success: false,
        error: `This resignation is already ${formatStatusLabel(rsg[0].status).toLowerCase()} and cannot be rejected.`,
      });
    }

    const { remarks, role = 'HR' } = req.body || {};
    const todayStr = new Date().toISOString().split('T')[0];

    const updatePayload: any = {
      status: 'REJECTED',
      updatedAt: new Date(),
    };

    if (role === 'MANAGER') {
      updatePayload.managerDecision = 'REJECTED';
      updatePayload.managerDecisionDate = todayStr;
      updatePayload.managerRemarks = remarks || 'Resignation rejected by Reporting Manager';
    } else {
      updatePayload.hrDecision = 'REJECTED';
      updatePayload.hrDecisionDate = todayStr;
      updatePayload.hrRemarks = remarks || 'Resignation rejected by HR';
    }

    const [updatedRsg] = await db
      .update(resignationRequests)
      .set(updatePayload)
      .where(eq(resignationRequests.id, rsgId))
      .returning();

    await db
      .update(separationCases)
      .set({
        status: 'REJECTED',
        rejectionReason: remarks || 'Resignation request rejected',
        updatedAt: new Date(),
      })
      .where(eq(separationCases.id, rsg[0].caseId));

    await recordCaseHistory({
      caseId: rsg[0].caseId,
      action: 'RESIGNATION_REJECTED',
      title: `Resignation rejected by ${role}`,
      newStatus: 'REJECTED',
      details: remarks || 'Rejected by management/HR',
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updatedRsg });
  } catch (err: any) {
    console.error('Error rejecting resignation:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/resignations/:id/withdraw', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rsgId = cleanUuid(id);
    if (!rsgId) return res.status(400).json({ success: false, error: 'Invalid resignation ID' });

    const rsg = await db.select().from(resignationRequests).where(eq(resignationRequests.id, rsgId)).limit(1);
    if (!rsg.length) return res.status(404).json({ success: false, error: 'Resignation not found' });

    if (rsg[0].status === 'WITHDRAWN' || rsg[0].status === 'REJECTED') {
      return res.status(400).json({
        success: false,
        error: `Resignation is already ${rsg[0].status.toLowerCase()}.`,
      });
    }

    const [linkedCase, linkedSettlements] = await Promise.all([
      db
        .select({
          id: separationCases.id,
          status: separationCases.status,
          currentStage: separationCases.currentStage,
        })
        .from(separationCases)
        .where(eq(separationCases.id, rsg[0].caseId))
        .limit(1),
      db
        .select({ status: separationFinalSettlements.status })
        .from(separationFinalSettlements)
        .where(eq(separationFinalSettlements.caseId, rsg[0].caseId)),
    ]);

    if (linkedCase.length && isTerminalCaseStatus(linkedCase[0].status, linkedCase[0].currentStage)) {
      return res.status(409).json({
        success: false,
        error: 'Cannot withdraw a resignation whose separation case is already closed.',
      });
    }
    if (linkedSettlements.some((s) => isSettlementPaid(s.status))) {
      return res.status(409).json({
        success: false,
        error: 'Cannot withdraw a resignation after final settlement payment has been processed.',
      });
    }

    const { remarks } = req.body || {};
    const reasonText = (remarks && String(remarks).trim()) || 'Withdrawn by HR / Management';
    const now = new Date();

    const [updatedRsg] = await db
      .update(resignationRequests)
      .set({
        status: 'WITHDRAWN',
        isWithdrawalRequested: true,
        withdrawalReason: reasonText,
        withdrawnAt: now,
        updatedAt: now,
      })
      .where(eq(resignationRequests.id, rsgId))
      .returning();

    await db
      .update(separationCases)
      .set({
        status: 'WITHDRAWN',
        updatedAt: now,
      })
      .where(eq(separationCases.id, rsg[0].caseId));

    // If employee had NOTICE_PERIOD status from this case and has no other active case, restore ACTIVE
    const otherActiveCases = await db
      .select({ id: separationCases.id })
      .from(separationCases)
      .where(
        and(
          eq(separationCases.employeeId, rsg[0].employeeId),
          notInArray(separationCases.status, ['REJECTED', 'WITHDRAWN', 'CANCELLED', 'COMPLETED'])
        )
      )
      .limit(1);

    if (otherActiveCases.length === 0) {
      await db
        .update(employees)
        .set({
          employmentStatus: 'ACTIVE',
          lastWorkingDate: null,
          updatedAt: now,
        })
        .where(and(eq(employees.id, rsg[0].employeeId), eq(employees.status, 'ACTIVE')));
    }

    await recordCaseHistory({
      caseId: rsg[0].caseId,
      action: 'RESIGNATION_WITHDRAWN',
      title: `Resignation ${rsg[0].resignationNumber} withdrawn`,
      previousStatus: rsg[0].status,
      newStatus: 'WITHDRAWN',
      details: reasonText,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'UPDATE', 'resignation_requests', rsgId, rsg[0].companyId, rsg[0], updatedRsg, reasonText);

    res.json({ success: true, data: updatedRsg });
  } catch (err: any) {
    console.error('Error withdrawing resignation:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.patch('/resignations/:id/lwd', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rsgId = cleanUuid(id);
    if (!rsgId) return res.status(400).json({ success: false, error: 'Invalid resignation ID' });

    const rsg = await db.select().from(resignationRequests).where(eq(resignationRequests.id, rsgId)).limit(1);
    if (!rsg.length) return res.status(404).json({ success: false, error: 'Resignation not found' });

    if (rsg[0].status === 'WITHDRAWN' || rsg[0].status === 'REJECTED') {
      return res.status(400).json({
        success: false,
        error: `Cannot update Last Working Date on a ${rsg[0].status.toLowerCase()} resignation.`,
      });
    }

    const { newLwd, remarks } = req.body || {};
    const cleanedLwd = typeof newLwd === 'string' ? newLwd.trim().substring(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanedLwd)) {
      return res.status(400).json({ success: false, error: 'Valid Last Working Date (YYYY-MM-DD) is required.' });
    }

    const [linkedCase, linkedSettlements] = await Promise.all([
      db
        .select({
          id: separationCases.id,
          status: separationCases.status,
          currentStage: separationCases.currentStage,
          approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
        })
        .from(separationCases)
        .where(eq(separationCases.id, rsg[0].caseId))
        .limit(1),
      db
        .select({ status: separationFinalSettlements.status })
        .from(separationFinalSettlements)
        .where(eq(separationFinalSettlements.caseId, rsg[0].caseId)),
    ]);

    if (linkedCase.length && isTerminalCaseStatus(linkedCase[0].status, linkedCase[0].currentStage)) {
      return res.status(409).json({
        success: false,
        error: 'Cannot change Last Working Date on a closed separation case.',
      });
    }
    if (linkedSettlements.some((s) => isSettlementPaid(s.status))) {
      return res.status(409).json({
        success: false,
        error: 'Cannot change Last Working Date after final settlement payment has been processed.',
      });
    }

    const now = new Date();
    const [updatedRsg] = await db
      .update(resignationRequests)
      .set({
        proposedLastWorkingDate: cleanedLwd,
        updatedAt: now,
      })
      .where(eq(resignationRequests.id, rsgId))
      .returning();

    const isApproved =
      rsg[0].status === 'APPROVED' ||
      (linkedCase.length > 0 &&
        ['APPROVED', 'NOTICE_PERIOD', 'CLEARANCE_PENDING', 'SETTLEMENT_PENDING'].includes(linkedCase[0].status));

    await db
      .update(separationCases)
      .set({
        proposedLastWorkingDate: cleanedLwd,
        ...(isApproved ? { approvedLastWorkingDate: cleanedLwd } : {}),
        updatedAt: now,
      })
      .where(eq(separationCases.id, rsg[0].caseId));

    if (isApproved) {
      await db
        .update(employees)
        .set({ lastWorkingDate: cleanedLwd, updatedAt: now })
        .where(eq(employees.id, rsg[0].employeeId));

      await cleanupPostExitUnpunchedAttendance(rsg[0].employeeId, cleanedLwd);
    }

    const prevLwd = linkedCase[0]?.approvedLastWorkingDate || rsg[0].proposedLastWorkingDate;
    await recordCaseHistory({
      caseId: rsg[0].caseId,
      action: 'LWD_UPDATED',
      title: `Last Working Date updated from ${prevLwd} to ${cleanedLwd}`,
      previousStatus: rsg[0].status,
      newStatus: rsg[0].status,
      details: (remarks && String(remarks).trim()) || `LWD corrected to ${cleanedLwd}`,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'UPDATE', 'resignation_requests', rsgId, rsg[0].companyId, rsg[0], updatedRsg, `Updated LWD to ${cleanedLwd}`);

    res.json({ success: true, data: updatedRsg });
  } catch (err: any) {
    console.error('Error updating resignation LWD:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. EARLY RELEASE MANAGEMENT
// ==========================================

separationRouter.get('/early-releases', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: separationEarlyReleases.id,
        requestNumber: separationEarlyReleases.requestNumber,
        caseId: separationEarlyReleases.caseId,
        caseNumber: separationCases.caseNumber,
        employeeId: separationEarlyReleases.employeeId,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        requestDate: separationEarlyReleases.requestDate,
        originalApprovedLwd: separationEarlyReleases.originalApprovedLwd,
        requestedEarlyReleaseDate: separationEarlyReleases.requestedEarlyReleaseDate,
        approvedEarlyReleaseDate: separationEarlyReleases.approvedEarlyReleaseDate,
        noticeShortfallDays: separationEarlyReleases.noticeShortfallDays,
        proposedTreatment: separationEarlyReleases.proposedTreatment,
        reason: separationEarlyReleases.reason,
        financialImpactEstimated: separationEarlyReleases.financialImpactEstimated,
        status: separationEarlyReleases.status,
        approvalDate: separationEarlyReleases.approvalDate,
        remarks: separationEarlyReleases.remarks,
        approverName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        createdAt: separationEarlyReleases.createdAt,
      })
      .from(separationEarlyReleases)
      .leftJoin(separationCases, eq(separationEarlyReleases.caseId, separationCases.id))
      .leftJoin(employees, eq(separationEarlyReleases.employeeId, employees.id))
      .leftJoin(users, eq(separationEarlyReleases.approverUserId, users.id))
      .orderBy(desc(separationEarlyReleases.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching early releases:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/early-releases', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      requestedEarlyReleaseDate,
      reason,
      proposedTreatment = 'WAIVED_NO_RECOVERY',
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(separationCases).where(eq(separationCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const origLwdStr = caseRec[0].approvedLastWorkingDate || caseRec[0].proposedLastWorkingDate || requestedEarlyReleaseDate;
    const origLwd = new Date(origLwdStr);
    const earlyLwd = new Date(requestedEarlyReleaseDate);
    const diffTime = origLwd.getTime() - earlyLwd.getTime();
    const shortfallDays = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

    const requestNumber = await generateEarlyReleaseNumber();

    const [created] = await db
      .insert(separationEarlyReleases)
      .values({
        requestNumber,
        caseId: cId,
        employeeId: caseRec[0].employeeId,
        requestDate: new Date().toISOString().split('T')[0],
        originalApprovedLwd: origLwdStr,
        requestedEarlyReleaseDate,
        noticeShortfallDays: shortfallDays,
        proposedTreatment,
        reason: reason.trim(),
        financialImpactEstimated: '0.00',
        status: 'REQUESTED',
      } as any)
      .returning();

    await recordCaseHistory({
      caseId: cId,
      action: 'EARLY_RELEASE_REQUESTED',
      title: `Early release requested for ${requestedEarlyReleaseDate}`,
      details: `Shortfall: ${shortfallDays} days. Proposed Treatment: ${proposedTreatment}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    console.error('Error requesting early release:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/early-releases/:id/decision', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rId = cleanUuid(id);
    if (!rId) return res.status(400).json({ success: false, error: 'Invalid early release ID' });

    const reqRec = await db.select().from(separationEarlyReleases).where(eq(separationEarlyReleases.id, rId)).limit(1);
    if (!reqRec.length) return res.status(404).json({ success: false, error: 'Request not found' });

    if (reqRec[0].status === 'APPROVED' || reqRec[0].status === 'REJECTED') {
      return res.status(409).json({
        success: false,
        error: `Early release request is already ${formatStatusLabel(reqRec[0].status).toLowerCase()}.`,
      });
    }

    const { decision, approvedDate, remarks } = req.body;
    const isApproved = decision === 'APPROVED';

    const [updated] = await db
      .update(separationEarlyReleases)
      .set({
        status: isApproved ? 'APPROVED' : 'REJECTED',
        approvedEarlyReleaseDate: isApproved ? (approvedDate || reqRec[0].requestedEarlyReleaseDate) : null,
        approverUserId: req.dbUser?.id || null,
        approvalDate: new Date().toISOString().split('T')[0],
        remarks: remarks || null,
        updatedAt: new Date(),
      })
      .where(eq(separationEarlyReleases.id, rId))
      .returning();

    // If approved, update separationCase approvedLastWorkingDate & notice period treatment
    if (isApproved) {
      const finalApprovedLwd = approvedDate || reqRec[0].requestedEarlyReleaseDate;
      await db
        .update(separationCases)
        .set({
          approvedLastWorkingDate: finalApprovedLwd,
          noticePeriodShortfallDays: reqRec[0].noticeShortfallDays,
          noticePeriodTreatment: 'EARLY_RELEASE_APPROVED',
          updatedAt: new Date(),
        })
        .where(eq(separationCases.id, reqRec[0].caseId));
    }

    await recordCaseHistory({
      caseId: reqRec[0].caseId,
      action: `EARLY_RELEASE_${decision}`,
      title: `Early release request ${decision}`,
      details: remarks || `Decision recorded by HR`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error('Error deciding early release:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 5. EXIT INTERVIEWS
// ==========================================

separationRouter.get('/exit-interviews', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: separationExitInterviews.id,
        caseId: separationExitInterviews.caseId,
        caseNumber: separationCases.caseNumber,
        employeeId: separationExitInterviews.employeeId,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        interviewDate: separationExitInterviews.interviewDate,
        interviewerUserId: separationExitInterviews.interviewerUserId,
        interviewerName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        isDeclined: separationExitInterviews.isDeclined,
        declineReason: separationExitInterviews.declineReason,
        primaryLeavingReason: separationExitInterviews.primaryLeavingReason,
        newEmployer: separationExitInterviews.newEmployer,
        ratingJobSatisfaction: separationExitInterviews.ratingJobSatisfaction,
        ratingManagementSupport: separationExitInterviews.ratingManagementSupport,
        ratingCompensation: separationExitInterviews.ratingCompensation,
        ratingWorkLifeBalance: separationExitInterviews.ratingWorkLifeBalance,
        ratingCulture: separationExitInterviews.ratingCulture,
        ratingCareerGrowth: separationExitInterviews.ratingCareerGrowth,
        feedbackManagement: separationExitInterviews.feedbackManagement,
        feedbackSuggestions: separationExitInterviews.feedbackSuggestions,
        wouldRecommendCompany: separationExitInterviews.wouldRecommendCompany,
        status: separationExitInterviews.status,
        createdAt: separationExitInterviews.createdAt,
      })
      .from(separationExitInterviews)
      .leftJoin(separationCases, eq(separationExitInterviews.caseId, separationCases.id))
      .leftJoin(employees, eq(separationExitInterviews.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(users, eq(separationExitInterviews.interviewerUserId, users.id))
      .orderBy(desc(separationExitInterviews.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching exit interviews:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/exit-interviews', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      interviewDate = new Date().toISOString().split('T')[0],
      interviewerUserId,
      primaryLeavingReason,
      newEmployer,
      newSalaryHikePct,
      ratingJobSatisfaction = 3,
      ratingManagementSupport = 3,
      ratingCompensation = 3,
      ratingWorkLifeBalance = 3,
      ratingCulture = 3,
      ratingCareerGrowth = 3,
      feedbackManagement,
      feedbackTeam,
      feedbackWorkingConditions,
      feedbackSuggestions,
      wouldRecommendCompany = true,
      wouldRejoin = true,
      status = 'COMPLETED',
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(separationCases).where(eq(separationCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (isTerminalCaseStatus(caseRec[0].status, caseRec[0].currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot record an exit interview on a closed separation case.' });
    }

    const existingInterview = await db
      .select({ id: separationExitInterviews.id })
      .from(separationExitInterviews)
      .where(eq(separationExitInterviews.caseId, cId))
      .limit(1);

    if (existingInterview.length > 0) {
      return res.status(409).json({ success: false, error: 'An exit interview has already been recorded for this separation case.' });
    }

    const [created] = await db
      .insert(separationExitInterviews)
      .values({
        caseId: cId,
        employeeId: caseRec[0].employeeId,
        interviewDate,
        interviewerUserId: cleanUuid(interviewerUserId) || req.dbUser?.id || null,
        primaryLeavingReason,
        newEmployer: newEmployer || null,
        newSalaryHikePct: newSalaryHikePct ? String(newSalaryHikePct) : null,
        ratingJobSatisfaction: Number(ratingJobSatisfaction) || 3,
        ratingManagementSupport: Number(ratingManagementSupport) || 3,
        ratingCompensation: Number(ratingCompensation) || 3,
        ratingWorkLifeBalance: Number(ratingWorkLifeBalance) || 3,
        ratingCulture: Number(ratingCulture) || 3,
        ratingCareerGrowth: Number(ratingCareerGrowth) || 3,
        feedbackManagement: feedbackManagement || null,
        feedbackTeam: feedbackTeam || null,
        feedbackWorkingConditions: feedbackWorkingConditions || null,
        feedbackSuggestions: feedbackSuggestions || null,
        wouldRecommendCompany: Boolean(wouldRecommendCompany),
        wouldRejoin: Boolean(wouldRejoin),
        status,
      } as any)
      .returning();

    // Advance case stage to CLEARANCE only if earlier in sequence
    if (getStageIndex(caseRec[0].currentStage) < getStageIndex('CLEARANCE')) {
      await db.update(separationCases).set({
        currentStage: 'CLEARANCE',
        status: 'CLEARANCE_PENDING',
        updatedAt: new Date(),
      }).where(eq(separationCases.id, cId));
    }

    await recordCaseHistory({
      caseId: cId,
      action: 'EXIT_INTERVIEW_COMPLETED',
      title: 'Exit interview recorded',
      details: `Leaving reason: ${primaryLeavingReason || 'General'}. Rating avg: ${Math.round((Number(ratingJobSatisfaction) + Number(ratingCulture)) / 2)}/5`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    console.error('Error saving exit interview:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/exit-interviews/:id/decline', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const interviewId = cleanUuid(id);
    if (!interviewId) return res.status(400).json({ success: false, error: 'Invalid ID' });

    const { declineReason } = req.body;

    const [updated] = await db
      .update(separationExitInterviews)
      .set({
        isDeclined: true,
        declineReason: declineReason || 'Employee opted out of formal exit interview',
        status: 'DECLINED',
        updatedAt: new Date(),
      })
      .where(eq(separationExitInterviews.id, interviewId))
      .returning();

    res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error('Error declining exit interview:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 6. CLEARANCE MANAGEMENT
// ==========================================

separationRouter.get('/clearance-departments', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(separationClearanceDepartments)
      .where(eq(separationClearanceDepartments.isActive, true))
      .orderBy(separationClearanceDepartments.displayOrder);
    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching clearance departments:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.get('/clearance-tasks', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, departmentCode, status } = req.query as Record<string, string>;
    const conditions: any[] = [];

    if (caseId) conditions.push(eq(separationClearanceTasks.caseId, cleanUuid(caseId) as string));
    if (departmentCode && departmentCode !== 'ALL') conditions.push(eq(separationClearanceTasks.departmentCode, departmentCode));
    if (status && status !== 'ALL') conditions.push(eq(separationClearanceTasks.status, status as any));

    const rows = await db
      .select({
        id: separationClearanceTasks.id,
        caseId: separationClearanceTasks.caseId,
        caseNumber: separationCases.caseNumber,
        employeeId: separationClearanceTasks.employeeId,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        departmentCode: separationClearanceTasks.departmentCode,
        departmentName: separationClearanceTasks.departmentName,
        taskDescription: separationClearanceTasks.taskDescription,
        isMandatory: separationClearanceTasks.isMandatory,
        status: separationClearanceTasks.status,
        clearedAt: separationClearanceTasks.clearedAt,
        issuesReported: separationClearanceTasks.issuesReported,
        recoveryAmountAssessed: separationClearanceTasks.recoveryAmountAssessed,
        remarks: separationClearanceTasks.remarks,
        clearedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        createdAt: separationClearanceTasks.createdAt,
      })
      .from(separationClearanceTasks)
      .leftJoin(separationCases, eq(separationClearanceTasks.caseId, separationCases.id))
      .leftJoin(employees, eq(separationClearanceTasks.employeeId, employees.id))
      .leftJoin(users, eq(separationClearanceTasks.clearedByUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(separationClearanceTasks.departmentCode, separationClearanceTasks.createdAt);

    res.json({ success: true, data: consolidateClearanceTasksByDepartment(rows) });
  } catch (err: any) {
    console.error('Error fetching clearance tasks:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Auto-generate clearance checklist for a case (one consolidated clearance task per department)
separationRouter.post('/cases/:id/generate-clearance', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const caseRec = await db.select().from(separationCases).where(eq(separationCases.id, caseId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (isTerminalCaseStatus(caseRec[0].status, caseRec[0].currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot generate clearance tasks for a closed separation case.' });
    }

    // Check if clearance tasks already exist — block duplicate generation
    const existingTasks = await db.select().from(separationClearanceTasks).where(eq(separationClearanceTasks.caseId, caseId));
    if (existingTasks.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'Departmental clearance checklist has already been generated for this case.',
        data: consolidateClearanceTasksByDepartment(existingTasks),
      });
    }

    // Get active departments ordered and deduplicated by departmentCode
    const rawDepts = await db
      .select()
      .from(separationClearanceDepartments)
      .where(eq(separationClearanceDepartments.isActive, true))
      .orderBy(separationClearanceDepartments.displayOrder);

    const seenDeptCodes = new Set<string>();
    const depts = rawDepts.filter((d) => {
      if (seenDeptCodes.has(d.departmentCode)) return false;
      seenDeptCodes.add(d.departmentCode);
      return true;
    });

    const createdTasks: any[] = [];

    for (const d of depts) {
      const checklistItems = parseChecklistJson(d.standardChecklistJson);
      const summary = formatChecklistSummary(
        checklistItems.length > 0
          ? checklistItems
          : ['Standard departmental clearance verification']
      );

      const [task] = await db
        .insert(separationClearanceTasks)
        .values({
          caseId,
          employeeId: caseRec[0].employeeId,
          departmentCode: d.departmentCode,
          departmentName: d.departmentName,
          taskDescription: summary,
          isMandatory: true,
          status: 'PENDING',
        } as any)
        .returning();
      createdTasks.push(task);
    }

    if (getStageIndex(caseRec[0].currentStage) < getStageIndex('CLEARANCE')) {
      await db.update(separationCases).set({
        status: 'CLEARANCE_PENDING',
        currentStage: 'CLEARANCE',
        updatedAt: new Date(),
      }).where(eq(separationCases.id, caseId));
    }

    await recordCaseHistory({
      caseId,
      action: 'CLEARANCE_INITIATED',
      title: `Generated ${createdTasks.length} departmental clearances across ${depts.length} departments`,
      details: 'Departmental clearance checklist active',
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({
      success: true,
      data: consolidateClearanceTasksByDepartment(createdTasks),
      message: `Generated ${createdTasks.length} departmental clearances`,
    });
  } catch (err: any) {
    console.error('Error generating clearance checklist:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/clearance-tasks/:id/update', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const taskId = cleanUuid(id);
    if (!taskId) return res.status(400).json({ success: false, error: 'Invalid task ID' });

    const taskRec = await db.select().from(separationClearanceTasks).where(eq(separationClearanceTasks.id, taskId)).limit(1);
    if (!taskRec.length) return res.status(404).json({ success: false, error: 'Task not found' });

    const [linkedCase] = await db
      .select({ status: separationCases.status, currentStage: separationCases.currentStage })
      .from(separationCases)
      .where(eq(separationCases.id, taskRec[0].caseId))
      .limit(1);

    if (linkedCase && isTerminalCaseStatus(linkedCase.status, linkedCase.currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot modify clearance tasks on a closed separation case.' });
    }

    const { status, remarks, issuesReported, recoveryAmountAssessed, syncDepartmentTasks = true } = req.body;
    if (status && taskRec[0].status === 'CLEARED' && status === 'CLEARED') {
      return res.status(409).json({ success: false, error: `${taskRec[0].departmentName} clearance is already cleared.` });
    }
    const targetCondition =
      syncDepartmentTasks !== false
        ? and(
            eq(separationClearanceTasks.caseId, taskRec[0].caseId),
            eq(separationClearanceTasks.departmentCode, taskRec[0].departmentCode)
          )
        : eq(separationClearanceTasks.id, taskId);

    const updatedRows = await db
      .update(separationClearanceTasks)
      .set({
        status: status || taskRec[0].status,
        remarks: remarks !== undefined ? remarks : taskRec[0].remarks,
        issuesReported: issuesReported !== undefined ? issuesReported : taskRec[0].issuesReported,
        recoveryAmountAssessed: recoveryAmountAssessed !== undefined ? String(recoveryAmountAssessed) : taskRec[0].recoveryAmountAssessed,
        clearedAt: status === 'CLEARED' ? new Date() : taskRec[0].clearedAt,
        clearedByUserId: status === 'CLEARED' ? (req.dbUser?.id || null) : taskRec[0].clearedByUserId,
        updatedAt: new Date(),
      })
      .where(targetCondition)
      .returning();

    const updated = updatedRows.find((r) => r.id === taskId) || updatedRows[0];
    res.json({ success: true, data: updated, updatedCount: updatedRows.length });
  } catch (err: any) {
    console.error('Error updating clearance task:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 7. FINAL SETTLEMENT
// ==========================================

separationRouter.get('/settlements', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, status } = req.query as Record<string, string>;
    const conditions: any[] = [];
    if (companyId) conditions.push(eq(separationFinalSettlements.companyId, cleanUuid(companyId) as string));
    if (status && status !== 'ALL') conditions.push(eq(separationFinalSettlements.status, status as any));

    const rows = await db
      .select({
        id: separationFinalSettlements.id,
        settlementNumber: separationFinalSettlements.settlementNumber,
        caseId: separationFinalSettlements.caseId,
        caseNumber: separationCases.caseNumber,
        caseStatus: separationCases.status,
        caseCurrentStage: separationCases.currentStage,
        employeeId: separationFinalSettlements.employeeId,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        companyName: companies.companyName,
        settlementDate: separationFinalSettlements.settlementDate,
        lastWorkingDate: separationFinalSettlements.lastWorkingDate,
        payableDays: separationFinalSettlements.payableDays,
        grossSalaryRate: separationFinalSettlements.grossSalaryRate,
        salaryPayableAmount: separationFinalSettlements.salaryPayableAmount,
        leaveEncashmentAmount: separationFinalSettlements.leaveEncashmentAmount,
        totalPayablesAmount: separationFinalSettlements.totalPayablesAmount,
        outstandingLoanDeduction: separationFinalSettlements.outstandingLoanDeduction,
        assetDamageRecovery: separationFinalSettlements.assetDamageRecovery,
        totalDeductionsAmount: separationFinalSettlements.totalDeductionsAmount,
        netSettlementAmount: separationFinalSettlements.netSettlementAmount,
        status: separationFinalSettlements.status,
        paymentDate: separationFinalSettlements.paymentDate,
        paymentMode: separationFinalSettlements.paymentMode,
        paymentReference: separationFinalSettlements.paymentReference,
        createdAt: separationFinalSettlements.createdAt,
      })
      .from(separationFinalSettlements)
      .leftJoin(separationCases, eq(separationFinalSettlements.caseId, separationCases.id))
      .leftJoin(employees, eq(separationFinalSettlements.employeeId, employees.id))
      .leftJoin(companies, eq(separationFinalSettlements.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(separationFinalSettlements.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching final settlements:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Helper to compute live or saved final settlement draft for a separation case
async function computeSettlementDraftForCase(caseId: string, reqUserId?: string | null) {
  const caseRec = await db.select().from(separationCases).where(eq(separationCases.id, caseId)).limit(1);
  if (!caseRec.length) return { error: 'Case not found', statusCode: 404 as const };

  const empId = caseRec[0].employeeId;
  const [emp] = await db.select().from(employees).where(eq(employees.id, empId)).limit(1);
  if (!emp) return { error: 'Employee not found', statusCode: 404 as const };

  const existingSettlement = await db
    .select()
    .from(separationFinalSettlements)
    .where(eq(separationFinalSettlements.caseId, caseId))
    .limit(1);

  const lwd =
    caseRec[0].actualLastWorkingDate ||
    caseRec[0].approvedLastWorkingDate ||
    caseRec[0].proposedLastWorkingDate ||
    new Date().toISOString().split('T')[0];
  const settlementDate = new Date().toISOString().split('T')[0];

  // Query live employee compensation record if available
  const [comp] = await db
    .select({
      basicSalary: employeeCompensation.basicSalary,
      grossSalary: employeeCompensation.grossSalary,
    })
    .from(employeeCompensation)
    .where(and(eq(employeeCompensation.employeeId, empId), eq(employeeCompensation.isCurrent, true)))
    .limit(1);

  const monthlyGross = Number(comp?.grossSalary || 85000);
  const monthlyBasic = Number(comp?.basicSalary || monthlyGross * 0.6);
  const perDayRate = monthlyGross / 30;

  const lwdDate = new Date(lwd);
  const dayOfMonth = Number.isNaN(lwdDate.getTime()) ? 15 : lwdDate.getDate();
  const payableDays = Math.min(30, Math.max(1, dayOfMonth));
  const salaryPayable = perDayRate * payableDays;

  const leaveDays = 8.5;
  const leaveEncashmentAmount = (monthlyGross / 30) * leaveDays;
  const overtimeAmount = 0.0;
  const bonusGratuityAmount = caseRec[0].separationType === 'RETIREMENT' ? monthlyGross * 2 : 0.0;
  const noticePayableAmount = 0.0;
  const totalPayables =
    salaryPayable + leaveEncashmentAmount + overtimeAmount + bonusGratuityAmount + noticePayableAmount;

  const empLoans = await db
    .select({
      id: employeeLoans.id,
      outstandingBalance: employeeLoans.outstandingBalance,
    })
    .from(employeeLoans)
    .where(and(eq(employeeLoans.employeeId, empId), sql`${employeeLoans.outstandingBalance} > 0`));

  let outstandingLoanTotal = 0;
  for (const l of empLoans) {
    outstandingLoanTotal += Number(l.outstandingBalance || 0);
  }

  const assetTasks = await db
    .select({ recoveryAmountAssessed: separationClearanceTasks.recoveryAmountAssessed })
    .from(separationClearanceTasks)
    .where(eq(separationClearanceTasks.caseId, caseId));

  let assetDamageTotal = 0;
  for (const at of assetTasks) {
    assetDamageTotal += Number(at.recoveryAmountAssessed || 0);
  }

  const noticeShortfallDays = caseRec[0].noticePeriodShortfallDays || 0;
  const noticeShortfallRecovery =
    caseRec[0].noticePeriodTreatment === 'SALARY_IN_LIEU' ? perDayRate * noticeShortfallDays : 0.0;

  const taxDeduction = totalPayables > 50000 ? totalPayables * 0.05 : 0.0;
  const salaryAdvanceDeduction = 0.0;
  const unpaidAbsenceDeduction = 0.0;

  const normalized = normalizeSettlementCalculations({
    basicSalary: monthlyBasic,
    grossSalary: monthlyGross,
    payableDays,
    salaryPayableAmount: salaryPayable,
    leaveEncashmentDays: leaveDays,
    leaveEncashmentAmount,
    overtimeAmount,
    bonusGratuityAmount,
    noticePayableAmount,
    outstandingLoanDeduction: outstandingLoanTotal,
    salaryAdvanceDeduction,
    noticeShortfallRecovery,
    assetDamageRecovery: assetDamageTotal,
    unpaidAbsenceDeduction,
    taxDeduction,
    status: 'DRAFT',
  });

  const settlementNumber =
    existingSettlement[0]?.settlementNumber || (await generateSettlementNumber());

  const valuesPayload: any = {
    settlementNumber,
    caseId,
    employeeId: empId,
    companyId: emp.companyId || caseRec[0].companyId,
    settlementDate,
    lastWorkingDate: lwd,
    payableDays: normalized.payableDays,
    basicSalaryRate: normalized.basicSalary.toFixed(2),
    grossSalaryRate: normalized.grossSalary.toFixed(2),
    salaryPayableAmount: normalized.salaryPayableAmount.toFixed(2),
    leaveEncashmentDays: normalized.leaveEncashmentDays.toFixed(2),
    leaveEncashmentRate: normalized.leaveEncashmentRate.toFixed(2),
    leaveEncashmentAmount: normalized.leaveEncashmentAmount.toFixed(2),
    overtimeHours: '0.00',
    overtimeAmount: normalized.overtimeAmount.toFixed(2),
    bonusGratuityAmount: normalized.bonusGratuityAmount.toFixed(2),
    noticePayableAmount: normalized.noticePayableAmount.toFixed(2),
    totalPayablesAmount: normalized.totalPayablesAmount.toFixed(2),
    outstandingLoanDeduction: normalized.outstandingLoanDeduction.toFixed(2),
    salaryAdvanceDeduction: normalized.salaryAdvanceDeduction.toFixed(2),
    noticeShortfallRecovery: normalized.noticeShortfallRecovery.toFixed(2),
    assetDamageRecovery: normalized.assetDamageRecovery.toFixed(2),
    unpaidAbsenceDeduction: normalized.unpaidAbsenceDeduction.toFixed(2),
    taxDeduction: normalized.taxDeduction.toFixed(2),
    totalDeductionsAmount: normalized.totalDeductionsAmount.toFixed(2),
    netSettlementAmount: normalized.netSettlementAmount.toFixed(2),
    status: 'DRAFT',
    verifiedByUserId: reqUserId || null,
    verifiedAt: new Date(),
  };

  const draft = buildSettlementDraftFromRecord(existingSettlement[0] || valuesPayload);

  return {
    caseRec: caseRec[0],
    emp,
    existingSettlement,
    valuesPayload,
    draft,
    normalized,
  };
}

// Draft settlement preview for CalculateSettlementModal (GET)
separationRouter.get('/cases/:id/calculate-settlement', async (req: AuthRequest, res: Response) => {
  try {
    const caseId = cleanUuid(req.params.id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const computed = await computeSettlementDraftForCase(caseId, req.dbUser?.id);
    if ('error' in computed) {
      return res.status(computed.statusCode ?? 404).json({ success: false, error: computed.error });
    }

    res.json({
      success: true,
      draft: computed.draft,
      existingSettlement: computed.existingSettlement[0] || null,
    });
  } catch (err: any) {
    console.error('Error loading final settlement draft:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Draft settlement calculation & save engine (POST)
separationRouter.post('/cases/:id/calculate-settlement', async (req: AuthRequest, res: Response) => {
  try {
    const caseId = cleanUuid(req.params.id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const computed = await computeSettlementDraftForCase(caseId, req.dbUser?.id);
    if ('error' in computed) {
      return res.status(computed.statusCode ?? 404).json({ success: false, error: computed.error });
    }

    const { caseRec, existingSettlement, valuesPayload } = computed;
    if (isTerminalCaseStatus(caseRec.status, caseRec.currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot calculate final settlement on a closed separation case.' });
    }
    if (existingSettlement.length > 0 && !isSettlementEditable(existingSettlement[0].status)) {
      return res.status(409).json({
        success: false,
        error: `Final settlement ${existingSettlement[0].settlementNumber} is already ${formatStatusLabel(existingSettlement[0].status)} and cannot be recalculated.`,
      });
    }
    let settlementRecord: any;
    if (existingSettlement.length > 0) {
      const [updated] = await db
        .update(separationFinalSettlements)
        .set({ ...valuesPayload, updatedAt: new Date() })
        .where(eq(separationFinalSettlements.id, existingSettlement[0].id))
        .returning();
      settlementRecord = updated;
    } else {
      const [inserted] = await db.insert(separationFinalSettlements).values(valuesPayload).returning();
      settlementRecord = inserted;
    }

    await db.update(separationCases).set({
      status: 'SETTLEMENT_PENDING',
      currentStage: 'FINAL_SETTLEMENT',
      updatedAt: new Date(),
    }).where(eq(separationCases.id, caseId));

    await recordCaseHistory({
      caseId,
      action: 'SETTLEMENT_CALCULATED',
      title: `Draft final settlement ${valuesPayload.settlementNumber} generated`,
      details: `Payables: Rs. ${valuesPayload.totalPayablesAmount} | Deductions: Rs. ${valuesPayload.totalDeductionsAmount} | Net: Rs. ${valuesPayload.netSettlementAmount}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: settlementRecord });
  } catch (err: any) {
    console.error('Error calculating final settlement:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Save or Verify Final Settlement from Final Settlement Engine modal
separationRouter.post('/settlements', async (req: AuthRequest, res: Response) => {
  try {
    const caseId = cleanUuid(req.body?.caseId);
    if (!caseId) return res.status(400).json({ success: false, error: 'Valid caseId is required' });

    const caseRec = await db.select().from(separationCases).where(eq(separationCases.id, caseId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Separation case not found' });

    if (isTerminalCaseStatus(caseRec[0].status, caseRec[0].currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot modify final settlement on a closed separation case.' });
    }

    const employeeId = cleanUuid(req.body?.employeeId) || caseRec[0].employeeId;
    const companyId = cleanUuid(req.body?.companyId) || caseRec[0].companyId;

    const existingSettlement = await db
      .select()
      .from(separationFinalSettlements)
      .where(eq(separationFinalSettlements.caseId, caseId))
      .limit(1);

    if (existingSettlement.length > 0 && !isSettlementEditable(existingSettlement[0].status)) {
      return res.status(409).json({
        success: false,
        error: `Final settlement ${existingSettlement[0].settlementNumber} is already ${formatStatusLabel(existingSettlement[0].status)}. Duplicate verification or submission is not allowed.`,
      });
    }

    const normalized = normalizeSettlementCalculations(req.body || {});
    if (normalized.status === 'VERIFIED_BY_HR') {
      const rawClearances = await db
        .select()
        .from(separationClearanceTasks)
        .where(eq(separationClearanceTasks.caseId, caseId));
      const consolidated = consolidateClearanceTasksByDepartment(rawClearances);
      const clearedCount = consolidated.filter((t) => t.status === 'CLEARED' || t.status === 'WAIVED').length;
      if (consolidated.length === 0 || clearedCount < consolidated.length) {
        return res.status(409).json({
          success: false,
          error: `All departmental clearances must be completed before verifying final settlement (${clearedCount}/${consolidated.length} cleared).`,
        });
      }
    }
    const lwd =
      caseRec[0].actualLastWorkingDate ||
      caseRec[0].approvedLastWorkingDate ||
      caseRec[0].proposedLastWorkingDate ||
      new Date().toISOString().split('T')[0];
    const settlementDate = new Date().toISOString().split('T')[0];
    const settlementNumber =
      existingSettlement[0]?.settlementNumber || (await generateSettlementNumber());

    const remarksText = typeof req.body?.remarks === 'string' && req.body.remarks.trim()
      ? req.body.remarks.trim()
      : null;

    const valuesPayload: any = {
      settlementNumber,
      caseId,
      employeeId,
      companyId,
      settlementDate,
      lastWorkingDate: existingSettlement[0]?.lastWorkingDate || lwd,
      payableDays: normalized.payableDays || existingSettlement[0]?.payableDays || 30,
      basicSalaryRate: normalized.basicSalary.toFixed(2),
      grossSalaryRate: normalized.grossSalary.toFixed(2),
      salaryPayableAmount: normalized.salaryPayableAmount.toFixed(2),
      leaveEncashmentDays: normalized.leaveEncashmentDays.toFixed(2),
      leaveEncashmentRate: normalized.leaveEncashmentRate.toFixed(2),
      leaveEncashmentAmount: normalized.leaveEncashmentAmount.toFixed(2),
      overtimeHours: existingSettlement[0]?.overtimeHours || '0.00',
      overtimeAmount: normalized.overtimeAmount.toFixed(2),
      bonusGratuityAmount: normalized.bonusGratuityAmount.toFixed(2),
      noticePayableAmount: normalized.noticePayableAmount.toFixed(2),
      totalPayablesAmount: normalized.totalPayablesAmount.toFixed(2),
      outstandingLoanDeduction: normalized.outstandingLoanDeduction.toFixed(2),
      salaryAdvanceDeduction: normalized.salaryAdvanceDeduction.toFixed(2),
      noticeShortfallRecovery: normalized.noticeShortfallRecovery.toFixed(2),
      assetDamageRecovery: normalized.assetDamageRecovery.toFixed(2),
      unpaidAbsenceDeduction: normalized.unpaidAbsenceDeduction.toFixed(2),
      taxDeduction: normalized.taxDeduction.toFixed(2),
      totalDeductionsAmount: normalized.totalDeductionsAmount.toFixed(2),
      netSettlementAmount: normalized.netSettlementAmount.toFixed(2),
      status: normalized.status,
      verifiedByUserId: normalized.status === 'VERIFIED_BY_HR' ? (req.dbUser?.id || null) : existingSettlement[0]?.verifiedByUserId || null,
      verifiedAt: normalized.status === 'VERIFIED_BY_HR' ? new Date() : existingSettlement[0]?.verifiedAt || null,
      paymentNotes: remarksText ?? existingSettlement[0]?.paymentNotes ?? null,
    };

    let settlementRecord: any;
    if (existingSettlement.length > 0) {
      const [updated] = await db
        .update(separationFinalSettlements)
        .set({ ...valuesPayload, updatedAt: new Date() })
        .where(eq(separationFinalSettlements.id, existingSettlement[0].id))
        .returning();
      settlementRecord = updated;
    } else {
      const [inserted] = await db
        .insert(separationFinalSettlements)
        .values(valuesPayload)
        .returning();
      settlementRecord = inserted;
    }

    await db.update(separationCases).set({
      status: 'SETTLEMENT_PENDING',
      currentStage: 'FINAL_SETTLEMENT',
      updatedAt: new Date(),
    }).where(eq(separationCases.id, caseId));

    await recordCaseHistory({
      caseId,
      action: normalized.status === 'VERIFIED_BY_HR' ? 'SETTLEMENT_VERIFIED' : 'SETTLEMENT_CALCULATED',
      title:
        normalized.status === 'VERIFIED_BY_HR'
          ? `Final settlement ${settlementNumber} verified & submitted for approval`
          : `Draft final settlement ${settlementNumber} saved`,
      details: `Payables: Rs. ${valuesPayload.totalPayablesAmount} | Deductions: Rs. ${valuesPayload.totalDeductionsAmount} | Net: Rs. ${valuesPayload.netSettlementAmount}${remarksText ? ` | Remarks: ${remarksText}` : ''}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: settlementRecord });
  } catch (err: any) {
    console.error('Error saving final settlement:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/settlements/:id/approve', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const sId = cleanUuid(id);
    if (!sId) return res.status(400).json({ success: false, error: 'Invalid settlement ID' });

    const existingRows = await db
      .select()
      .from(separationFinalSettlements)
      .where(eq(separationFinalSettlements.id, sId))
      .limit(1);

    if (!existingRows.length) return res.status(404).json({ success: false, error: 'Final settlement not found' });
    const current = existingRows[0];

    const [linkedCase] = await db
      .select({ status: separationCases.status, currentStage: separationCases.currentStage })
      .from(separationCases)
      .where(eq(separationCases.id, current.caseId))
      .limit(1);

    if (linkedCase && isTerminalCaseStatus(linkedCase.status, linkedCase.currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot approve a settlement on a closed separation case.' });
    }
    if (isSettlementPaid(current.status)) {
      return res.status(409).json({ success: false, error: `Settlement ${current.settlementNumber} has already been paid.` });
    }
    if (current.status === 'APPROVED') {
      return res.status(409).json({ success: false, error: `Settlement ${current.settlementNumber} is already approved.` });
    }
    if (!['VERIFIED_BY_HR', 'APPROVAL_PENDING'].includes(String(current.status || '').toUpperCase())) {
      return res.status(409).json({
        success: false,
        error: `Settlement ${current.settlementNumber} must be verified and submitted by HR before approval (current status: ${formatStatusLabel(current.status)}).`,
      });
    }

    const [updated] = await db
      .update(separationFinalSettlements)
      .set({
        status: 'APPROVED',
        approvedByUserId: req.dbUser?.id || null,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(separationFinalSettlements.id, sId))
      .returning();

    const remarksText = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';
    await recordCaseHistory({
      caseId: updated.caseId,
      action: 'SETTLEMENT_APPROVED',
      title: `Final Settlement ${updated.settlementNumber} approved for payment`,
      details: remarksText
        ? `Net amount: Rs. ${updated.netSettlementAmount} | Remarks: ${remarksText}`
        : `Net amount: Rs. ${updated.netSettlementAmount}`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error('Error approving final settlement:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/settlements/:id/record-payment', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const sId = cleanUuid(id);
    if (!sId) return res.status(400).json({ success: false, error: 'Invalid settlement ID' });

    const existingRows = await db
      .select()
      .from(separationFinalSettlements)
      .where(eq(separationFinalSettlements.id, sId))
      .limit(1);

    if (!existingRows.length) return res.status(404).json({ success: false, error: 'Final settlement not found' });
    const current = existingRows[0];

    const [caseBefore] = await db
      .select({ status: separationCases.status, currentStage: separationCases.currentStage })
      .from(separationCases)
      .where(eq(separationCases.id, current.caseId))
      .limit(1);

    if (caseBefore && isTerminalCaseStatus(caseBefore.status, caseBefore.currentStage)) {
      return res.status(409).json({ success: false, error: 'Cannot record payment on a closed separation case.' });
    }
    if (isSettlementPaid(current.status)) {
      return res.status(409).json({ success: false, error: `Payment for settlement ${current.settlementNumber} has already been processed.` });
    }
    if (String(current.status || '').toUpperCase() !== 'APPROVED') {
      return res.status(409).json({
        success: false,
        error: `Settlement ${current.settlementNumber} must be approved before recording payment (current status: ${formatStatusLabel(current.status)}).`,
      });
    }

    const {
      paymentDate = new Date().toISOString().split('T')[0],
      paymentMode = 'ONLINE_TRANSFER',
      paymentReference,
      disbursementBankName,
      bankName,
      paymentNotes,
      notes,
    } = req.body;

    const normalizedBank = disbursementBankName || bankName || null;
    const normalizedNotes = paymentNotes || notes || null;
    const paymentModeLabel = formatStatusLabel(paymentMode);

    const [updated] = await db
      .update(separationFinalSettlements)
      .set({
        status: 'PAYMENT_PROCESSED',
        paymentDate,
        paymentMode,
        paymentReference: paymentReference || null,
        disbursementBankName: normalizedBank,
        paymentNotes: normalizedNotes,
        paidByUserId: req.dbUser?.id || null,
        updatedAt: new Date(),
      })
      .where(eq(separationFinalSettlements.id, sId))
      .returning();

    // Advance stage to SETTLEMENT_PAID
    const [linkedCase] = await db
      .update(separationCases)
      .set({
        currentStage: 'SETTLEMENT_PAID',
        updatedAt: new Date(),
      })
      .where(eq(separationCases.id, updated.caseId))
      .returning();

    // Immediately deactivate employee profile once final settlement payment is disbursed
    if (linkedCase) {
      const targetEmploymentStatus = getTargetSeparatedEmploymentStatus(linkedCase.separationType);
      const typeLabel = formatStatusLabel(linkedCase.separationType);
      const finalLwd =
        linkedCase.actualLastWorkingDate ||
        linkedCase.approvedLastWorkingDate ||
        linkedCase.proposedLastWorkingDate ||
        paymentDate;
      await syncEmployeeLifecycleFromSeparation({
        employeeId: linkedCase.employeeId,
        newEmploymentStatus: targetEmploymentStatus,
        accountStatus: 'INACTIVE',
        lastWorkingDate: finalLwd,
        changeReason: `Final settlement ${updated.settlementNumber || ''} paid (${paymentModeLabel}) — Method: ${typeLabel}`,
        effectiveDate: finalLwd,
        remarks: `Settlement disbursed on ${paymentDate}. Ref: ${paymentReference || 'N/A'}. Separation method: ${typeLabel}.`,
        userId: req.dbUser?.id || null,
      });
      await cleanupPostExitUnpunchedAttendance(linkedCase.employeeId, finalLwd);
    }

    await recordCaseHistory({
      caseId: updated.caseId,
      action: 'SETTLEMENT_PAID',
      title: `Settlement payment processed (${paymentModeLabel})`,
      details: `Ref: ${paymentReference || 'N/A'}. Date: ${paymentDate}. Amount: Rs. ${updated.netSettlementAmount}`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated, message: 'Final settlement payment recorded and employee profile marked Inactive.' });
  } catch (err: any) {
    console.error('Error recording settlement payment:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 8. EXPERIENCE / SERVICE CERTIFICATES
// ==========================================

separationRouter.get('/certificates', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query as Record<string, string>;
    const cond = companyId ? eq(separationCertificates.companyId, cleanUuid(companyId) as string) : undefined;

    const rows = await db
      .select({
        id: separationCertificates.id,
        certificateNumber: separationCertificates.certificateNumber,
        caseId: separationCertificates.caseId,
        caseNumber: separationCases.caseNumber,
        employeeId: separationCertificates.employeeId,
        employeeName: sql<string>`COALESCE(NULLIF(TRIM(${separationCertificates.employeeName}), ''), NULLIF(TRIM(${employees.fullName}), ''), TRIM(CONCAT(${employees.firstName}, ' ', ${employees.lastName})))`,
        employeeCode: employees.employeeId,
        companyId: separationCertificates.companyId,
        companyName: companies.companyName,
        certificateType: separationCertificates.certificateType,
        issueDate: separationCertificates.issueDate,
        designation: sql<string>`COALESCE(NULLIF(TRIM(${separationCertificates.designation}), ''), ${designations.designationName})`,
        department: sql<string>`COALESCE(NULLIF(TRIM(${separationCertificates.department}), ''), ${departments.departmentName})`,
        dateOfJoining: sql<string | null>`COALESCE(${separationCertificates.dateOfJoining}, ${employees.joiningDate})`,
        dateOfLeaving: sql<string | null>`COALESCE(${separationCertificates.dateOfLeaving}, ${separationCases.actualLastWorkingDate}, ${separationCases.approvedLastWorkingDate}, ${separationCases.proposedLastWorkingDate}, ${employees.lastWorkingDate})`,
        conductStatement: separationCertificates.conductStatement,
        signatoryName: separationCertificates.signatoryName,
        signatoryTitle: separationCertificates.signatoryTitle,
        certificateBody: separationCertificates.certificateBody,
        status: separationCertificates.status,
        issuedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        createdAt: separationCertificates.createdAt,
      })
      .from(separationCertificates)
      .leftJoin(separationCases, eq(separationCertificates.caseId, separationCases.id))
      .leftJoin(employees, eq(separationCertificates.employeeId, employees.id))
      .leftJoin(companies, eq(separationCertificates.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(users, eq(separationCertificates.issuedByUserId, users.id))
      .where(cond)
      .orderBy(desc(separationCertificates.createdAt));

    const enriched = rows.map((r) => ({
      ...r,
      designationHeld: r.designation,
      departmentName: r.department,
      verifiedJoiningDate: r.dateOfJoining,
      verifiedLastWorkingDate: r.dateOfLeaving,
      authorizedSignatoryName: r.signatoryName,
      authorizedSignatoryDesignation: r.signatoryTitle,
    }));

    res.json({ success: true, data: enriched });
  } catch (err: any) {
    console.error('Error fetching certificates:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.post('/certificates', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      certificateType = 'EXPERIENCE_CERTIFICATE',
      issueDate = new Date().toISOString().split('T')[0],
      signatoryName: rawSignatoryName,
      authorizedSignatoryName,
      signatoryTitle: rawSignatoryTitle,
      authorizedSignatoryDesignation,
      conductStatement,
      customBody,
    } = req.body;
    const signatoryName = rawSignatoryName || authorizedSignatoryName || 'Head of Human Resources';
    const signatoryTitle = rawSignatoryTitle || authorizedSignatoryDesignation || 'General Manager - People & Culture';

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const [caseRec] = await db
      .select({
        id: separationCases.id,
        companyId: separationCases.companyId,
        employeeId: separationCases.employeeId,
        currentStage: separationCases.currentStage,
        status: separationCases.status,
        approvedLwd: separationCases.approvedLastWorkingDate,
        proposedLwd: separationCases.proposedLastWorkingDate,
        actualLwd: separationCases.actualLastWorkingDate,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        joiningDate: employees.joiningDate,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        companyName: companies.companyName,
      })
      .from(separationCases)
      .leftJoin(employees, eq(separationCases.employeeId, employees.id))
      .leftJoin(companies, eq(separationCases.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(eq(separationCases.id, cId))
      .limit(1);

    if (!caseRec) return res.status(404).json({ success: false, error: 'Case not found' });

    // Prevent issuing duplicate certificate of the exact same type for the same case
    const existingCert = await db
      .select({ id: separationCertificates.id, certificateNumber: separationCertificates.certificateNumber })
      .from(separationCertificates)
      .where(
        and(
          eq(separationCertificates.caseId, cId),
          eq(separationCertificates.certificateType, certificateType)
        )
      )
      .limit(1);

    if (existingCert.length > 0) {
      return res.status(409).json({
        success: false,
        error: `A ${formatStatusLabel(certificateType)} (${existingCert[0].certificateNumber}) has already been issued for this case.`,
      });
    }

    const certificateNumber = await generateCertificateNumber();
    const leavingDate = caseRec.actualLwd || caseRec.approvedLwd || caseRec.proposedLwd || issueDate;
    const conduct = conductStatement || 'During their tenure with us, their conduct and work performance were found satisfactory.';

    const defaultBody = customBody || `This is to certify that ${caseRec.employeeName} (Employee ID: ${caseRec.employeeCode}) was employed with ${caseRec.companyName || 'our organization'} as ${caseRec.designationName || 'Officer'} in the ${caseRec.departmentName || 'Operations'} Department from ${caseRec.joiningDate} to ${leavingDate}. ${conduct} We wish them every success in their future endeavors.`;

    const [created] = await db
      .insert(separationCertificates)
      .values({
        certificateNumber,
        caseId: cId,
        employeeId: caseRec.employeeId,
        companyId: caseRec.companyId,
        certificateType,
        issueDate,
        employeeName: caseRec.employeeName,
        designation: caseRec.designationName || 'Employee',
        department: caseRec.departmentName || 'General',
        dateOfJoining: caseRec.joiningDate,
        dateOfLeaving: leavingDate,
        conductStatement: conduct,
        signatoryName,
        signatoryTitle,
        certificateBody: defaultBody,
        status: 'ISSUED',
        issuedByUserId: req.dbUser?.id || null,
      } as any)
      .returning();

    // Advance stage to CERTIFICATE_ISSUED only if not already at or past it (never roll CLOSED backward)
    if (getStageIndex(caseRec.currentStage) < getStageIndex('CERTIFICATE_ISSUED')) {
      await db.update(separationCases).set({
        currentStage: 'CERTIFICATE_ISSUED',
        updatedAt: new Date(),
      }).where(eq(separationCases.id, cId));
    }

    await recordCaseHistory({
      caseId: cId,
      action: 'CERTIFICATE_ISSUED',
      title: `${formatStatusLabel(certificateType)} ${certificateNumber} issued`,
      details: `Issued to ${caseRec.employeeName} on ${issueDate}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    console.error('Error generating certificate:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 9. EMPLOYEE EXIT HISTORY (FOR EMPLOYEE PROFILE)
// ==========================================

separationRouter.get('/employee-history/:employeeId', async (req: AuthRequest, res: Response) => {
  try {
    const { employeeId } = req.params;
    const empId = cleanUuid(employeeId);
    if (!empId) return res.status(400).json({ success: false, error: 'Invalid employee ID' });

    const [casesList, settlementsList, certificatesList] = await Promise.all([
      db
        .select({
          id: separationCases.id,
          caseNumber: separationCases.caseNumber,
          separationType: separationCases.separationType,
          status: separationCases.status,
          currentStage: separationCases.currentStage,
          initiationDate: separationCases.initiationDate,
          approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
          actualLastWorkingDate: separationCases.actualLastWorkingDate,
          reasonCategory: separationCases.reasonCategory,
          createdAt: separationCases.createdAt,
        })
        .from(separationCases)
        .where(eq(separationCases.employeeId, empId))
        .orderBy(desc(separationCases.createdAt)),

      db
        .select({
          id: separationFinalSettlements.id,
          settlementNumber: separationFinalSettlements.settlementNumber,
          settlementDate: separationFinalSettlements.settlementDate,
          netSettlementAmount: separationFinalSettlements.netSettlementAmount,
          status: separationFinalSettlements.status,
          paymentDate: separationFinalSettlements.paymentDate,
          paymentMode: separationFinalSettlements.paymentMode,
        })
        .from(separationFinalSettlements)
        .where(eq(separationFinalSettlements.employeeId, empId))
        .orderBy(desc(separationFinalSettlements.settlementDate)),

      db
        .select({
          id: separationCertificates.id,
          certificateNumber: separationCertificates.certificateNumber,
          certificateType: separationCertificates.certificateType,
          issueDate: separationCertificates.issueDate,
          signatoryTitle: separationCertificates.signatoryTitle,
          status: separationCertificates.status,
        })
        .from(separationCertificates)
        .where(eq(separationCertificates.employeeId, empId))
        .orderBy(desc(separationCertificates.issueDate)),
    ]);

    res.json({
      success: true,
      data: {
        cases: casesList,
        settlements: settlementsList,
        certificates: certificatesList,
      },
    });
  } catch (err: any) {
    console.error('Error fetching employee separation history:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 10. SEPARATION SETTINGS
// ==========================================

separationRouter.get('/settings', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;
    let query = db.select().from(separationSettings);
    if (companyId) {
      query = query.where(eq(separationSettings.companyId, cleanUuid(companyId) as string)) as any;
    }
    const [settings] = await query.limit(1);

    const defaultSettings = {
      defaultNoticeDaysPermanent: 30,
      defaultNoticeDaysProbation: 14,
      defaultNoticeDaysContract: 30,
      defaultNoticeDaysExecutive: 60,
      salaryBasisForNoticeInLieu: 'GROSS_SALARY',
      leaveEncashmentFormula: 'GROSS_SALARY_DIV_30',
      retirementAgeMale: 60,
      retirementAgeFemale: 60,
      requireClearanceBeforeSettlement: true,
      requireExitInterview: true,
    };

    res.json({ success: true, data: settings || defaultSettings });
  } catch (err: any) {
    console.error('Error fetching separation settings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

separationRouter.put('/settings', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, ...fields } = req.body;
    const cId = cleanUuid(companyId);

    const existing = await db
      .select()
      .from(separationSettings)
      .where(cId ? eq(separationSettings.companyId, cId) : isNull(separationSettings.companyId))
      .limit(1);

    let result: any;
    if (existing.length > 0) {
      const [updated] = await db
        .update(separationSettings)
        .set({
          ...fields,
          updatedByUserId: req.dbUser?.id || null,
          updatedAt: new Date(),
        })
        .where(eq(separationSettings.id, existing[0].id))
        .returning();
      result = updated;
    } else {
      const [inserted] = await db
        .insert(separationSettings)
        .values({
          companyId: cId || null,
          ...fields,
          updatedByUserId: req.dbUser?.id || null,
        } as any)
        .returning();
      result = inserted;
    }

    res.json({ success: true, data: result });
  } catch (err: any) {
    console.error('Error updating separation settings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 11. SEED RICH DEMO SEPARATION DATA
// ==========================================

separationRouter.post('/seed-demo', async (_req, res: Response) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    // Check if cases exist
    const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(separationCases);
    if ((countRes[0]?.count || 0) > 0) {
      return res.json({ success: true, message: 'Separation cases already exist in database' });
    }

    // Get active employees & companies
    const empRows = await db
      .select({
        id: employees.id,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeId: employees.employeeId,
        companyId: employees.companyId,
      })
      .from(employees)
      .limit(6);

    if (empRows.length < 2) {
      return res.status(400).json({ success: false, error: 'Need at least 2 employees to seed separation cases' });
    }

    const companyRow = await db.select({ id: companies.id }).from(companies).limit(1);
    const compId = companyRow[0]?.id || empRows[0].companyId;

    const userRow = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).limit(1);
    const uId = userRow[0]?.id;

    // 1. Resignation serving notice period (Case 1)
    const [case1] = await db
      .insert(separationCases)
      .values({
        caseNumber: 'SEP-2026-0001',
        companyId: compId,
        employeeId: empRows[0].id,
        separationType: 'RESIGNATION',
        status: 'NOTICE_PERIOD',
        currentStage: 'NOTICE_PERIOD',
        initiationDate: '2026-10-10',
        submissionDate: '2026-10-10',
        proposedLastWorkingDate: '2026-11-10',
        approvedLastWorkingDate: '2026-11-10',
        contractualNoticeDays: 30,
        noticePeriodServedDays: 22,
        noticePeriodShortfallDays: 0,
        noticePeriodTreatment: 'FULL_SERVED',
        reasonCategory: 'BETTER_OPPORTUNITY',
        reasonDetails: 'Secured higher managerial responsibility in industrial automation sector.',
        handoverNotes: 'Knowledge transfer session completed with deputy lead. Project files shared on cloud drive.',
        initiatedByUserId: uId,
        approvedByUserId: uId,
        approvalDate: '2026-10-12',
        approvalRemarks: 'Resignation accepted with appreciation for past contributions.',
      } as any)
      .returning();

    await db.insert(resignationRequests).values({
      resignationNumber: 'RSG-2026-0001',
      caseId: case1.id,
      employeeId: empRows[0].id,
      companyId: compId,
      submissionDate: '2026-10-10',
      proposedLastWorkingDate: '2026-11-10',
      noticePeriodDays: 30,
      reasonCategory: 'BETTER_OPPORTUNITY',
      reasonDetails: 'Accepted senior lead engineering offer.',
      handoverPlan: 'Detailed documentation prepared.',
      status: 'APPROVED',
      hrDecision: 'APPROVED',
      hrDecisionDate: '2026-10-12',
      hrRemarks: 'Approved by HR Director.',
    } as any);

    // 2. Early Release Case with Waiver (Case 2)
    const [case2] = await db
      .insert(separationCases)
      .values({
        caseNumber: 'SEP-2026-0002',
        companyId: compId,
        employeeId: empRows[1].id,
        separationType: 'RESIGNATION',
        status: 'CLEARANCE_PENDING',
        currentStage: 'CLEARANCE',
        initiationDate: '2026-10-05',
        submissionDate: '2026-10-05',
        proposedLastWorkingDate: '2026-11-05',
        approvedLastWorkingDate: '2026-10-25',
        contractualNoticeDays: 30,
        noticePeriodServedDays: 20,
        noticePeriodShortfallDays: 10,
        noticePeriodWaiverDays: 10,
        noticePeriodTreatment: 'EARLY_RELEASE_APPROVED',
        reasonCategory: 'HIGHER_EDUCATION',
        reasonDetails: 'Admitted to Masters in Polymer Technology starting immediately abroad.',
        initiatedByUserId: uId,
        approvedByUserId: uId,
        approvalDate: '2026-10-08',
      } as any)
      .returning();

    await db.insert(separationEarlyReleases).values({
      requestNumber: 'ERL-2026-0001',
      caseId: case2.id,
      employeeId: empRows[1].id,
      requestDate: '2026-10-07',
      originalApprovedLwd: '2026-11-05',
      requestedEarlyReleaseDate: '2026-10-25',
      approvedEarlyReleaseDate: '2026-10-25',
      noticeShortfallDays: 10,
      proposedTreatment: 'WAIVED_NO_RECOVERY',
      reason: 'Urgent university orientation and visa schedule.',
      status: 'APPROVED',
      approverUserId: uId,
      approvalDate: '2026-10-08',
      remarks: 'Management granted 10 days notice waiver without financial deduction as goodwill.',
    } as any);

    await db.insert(separationExitInterviews).values({
      caseId: case2.id,
      employeeId: empRows[1].id,
      interviewDate: '2026-10-24',
      interviewerUserId: uId,
      primaryLeavingReason: 'Higher Education Abroad',
      ratingJobSatisfaction: 5,
      ratingManagementSupport: 5,
      ratingCompensation: 4,
      ratingWorkLifeBalance: 4,
      ratingCulture: 5,
      ratingCareerGrowth: 4,
      feedbackManagement: 'Supportive team and visionary management throughout.',
      feedbackSuggestions: 'Encourage cross-departmental project rotations.',
      wouldRecommendCompany: true,
      wouldRejoin: true,
      status: 'COMPLETED',
    } as any);

    // Seed clearance tasks for Case 2
    const depts = await db.select().from(separationClearanceDepartments).limit(6);
    for (const d of depts) {
      await db.insert(separationClearanceTasks).values({
        caseId: case2.id,
        employeeId: empRows[1].id,
        departmentCode: d.departmentCode,
        departmentName: d.departmentName,
        taskDescription: `Complete ${d.departmentName} separation checklist & equipment surrender`,
        isMandatory: true,
        status: d.departmentCode === 'IT' || d.departmentCode === 'HR' ? 'CLEARED' : 'PENDING',
        clearedAt: d.departmentCode === 'IT' ? new Date() : null,
        clearedByUserId: d.departmentCode === 'IT' ? uId : null,
      } as any);
    }

    // 3. Completed Case with Final Settlement & Certificate (Case 3)
    if (empRows.length > 2) {
      const [case3] = await db
        .insert(separationCases)
        .values({
          caseNumber: 'SEP-2026-0003',
          companyId: compId,
          employeeId: empRows[2].id,
          separationType: 'RESIGNATION',
          status: 'COMPLETED',
          currentStage: 'CLOSED',
          initiationDate: '2026-09-01',
          submissionDate: '2026-09-01',
          proposedLastWorkingDate: '2026-09-30',
          approvedLastWorkingDate: '2026-09-30',
          actualLastWorkingDate: '2026-09-30',
          contractualNoticeDays: 30,
          noticePeriodServedDays: 30,
          noticePeriodTreatment: 'FULL_SERVED',
          reasonCategory: 'RELOCATION',
          reasonDetails: 'Family relocation to Islamabad.',
          closedAt: new Date('2026-10-05'),
          closedByUserId: uId,
        } as any)
        .returning();

      await db.insert(separationFinalSettlements).values({
        settlementNumber: 'SET-2026-0001',
        caseId: case3.id,
        employeeId: empRows[2].id,
        companyId: compId,
        settlementDate: '2026-10-02',
        lastWorkingDate: '2026-09-30',
        payableDays: 30,
        basicSalaryRate: '55000.00',
        grossSalaryRate: '95000.00',
        salaryPayableAmount: '95000.00',
        leaveEncashmentDays: '12.00',
        leaveEncashmentRate: '3166.67',
        leaveEncashmentAmount: '38000.00',
        overtimeHours: '0.00',
        overtimeAmount: '0.00',
        bonusGratuityAmount: '0.00',
        noticePayableAmount: '0.00',
        totalPayablesAmount: '133000.00',
        outstandingLoanDeduction: '20000.00',
        salaryAdvanceDeduction: '0.00',
        noticeShortfallRecovery: '0.00',
        assetDamageRecovery: '0.00',
        unpaidAbsenceDeduction: '0.00',
        taxDeduction: '6650.00',
        totalDeductionsAmount: '26650.00',
        netSettlementAmount: '106350.00',
        status: 'PAYMENT_PROCESSED',
        verifiedByUserId: uId,
        approvedByUserId: uId,
        paymentDate: '2026-10-05',
        paymentMode: 'ONLINE_TRANSFER',
        paymentReference: 'FT-HBL-20261005-9921',
        disbursementBankName: 'Habib Bank Limited (HBL)',
      } as any);

      await db.insert(separationCertificates).values({
        certificateNumber: 'CERT-2026-0001',
        caseId: case3.id,
        employeeId: empRows[2].id,
        companyId: compId,
        certificateType: 'EXPERIENCE_CERTIFICATE',
        issueDate: '2026-10-05',
        employeeName: `${empRows[2].firstName} ${empRows[2].lastName}`,
        designation: 'Senior Process Engineer',
        department: 'Operations & Manufacturing',
        dateOfJoining: '2021-08-16',
        dateOfLeaving: '2026-09-30',
        conductStatement: 'During their tenure, their conduct, dedication, and integrity were exemplary.',
        signatoryName: 'Zaheer Abbas',
        signatoryTitle: 'Head of Human Resources & Corporate Services',
        certificateBody: `This is to certify that ${empRows[2].firstName} ${empRows[2].lastName} (Employee ID: ${empRows[2].employeeId}) was employed with us as Senior Process Engineer from 16-Aug-2021 to 30-Sep-2026. We wish them success in their future endeavors.`,
        status: 'ISSUED',
        issuedByUserId: uId,
      } as any);
    }

    res.json({ success: true, message: 'Successfully seeded Phase 15 Separation cases, clearances, and settlements' });
  } catch (err: any) {
    console.error('Error seeding demo separation cases:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});
