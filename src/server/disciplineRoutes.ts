import { Router, type Request, type Response, type NextFunction } from 'express';
import { db } from '../db/index.ts';
import {
  disciplineMisconductCategories,
  disciplineCases,
  disciplineInitialReviews,
  disciplineShowCauseNotices,
  disciplineResponses,
  disciplineInvestigations,
  disciplineInvestigationInterviews,
  disciplineHearings,
  disciplineDecisions,
  disciplineWarnings,
  disciplinePenalties,
  disciplineSuspensions,
  disciplineAppeals,
  disciplineCaseHistory,
  disciplineSettings,
  employees,
  companies,
  departments,
  locations,
  sections,
  designations,
  jobPositions,
  users,
  employeeAssignments,
  notifications,
  erCases,
} from '../db/schema.ts';
import { eq, and, desc, sql, inArray, or, ilike, isNull, asc } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';

export const disciplineRouter = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanUuid = (val: any): string | null =>
  typeof val === 'string' && UUID_REGEX.test(val.trim()) ? val.trim() : null;

async function safeAudit(
  req: AuthRequest,
  action: string,
  tableName: string,
  recordId: string,
  companyId?: string | null,
  previousState?: any,
  newState?: any,
  description?: string
) {
  try {
    await logAudit({
      userId: req.dbUser?.id,
      action: action as any,
      module: 'COMPLIANCE' as any, // compliance/discipline module
      tableName,
      recordId,
      previousState,
      newState: newState || (description ? { description } : undefined),
      ipAddress: (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  } catch (err) {
    console.warn('Discipline audit log error:', err);
  }
}

// Sequence generators
async function generateCaseNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineCases);
  const count = (countRes[0]?.count || 0) + 1;
  return `DSC-${year}-${String(count).padStart(4, '0')}`;
}

async function generateNoticeNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineShowCauseNotices);
  const count = (countRes[0]?.count || 0) + 1;
  return `SCN-${year}-${String(count).padStart(4, '0')}`;
}

async function generateResponseNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineResponses);
  const count = (countRes[0]?.count || 0) + 1;
  return `RSP-${year}-${String(count).padStart(4, '0')}`;
}

async function generateInvestigationNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineInvestigations);
  const count = (countRes[0]?.count || 0) + 1;
  return `DINV-${year}-${String(count).padStart(4, '0')}`;
}

async function generateHearingNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineHearings);
  const count = (countRes[0]?.count || 0) + 1;
  return `HRG-${year}-${String(count).padStart(4, '0')}`;
}

async function generateDecisionNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineDecisions);
  const count = (countRes[0]?.count || 0) + 1;
  return `DCD-${year}-${String(count).padStart(4, '0')}`;
}

async function generateWarningNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineWarnings);
  const count = (countRes[0]?.count || 0) + 1;
  return `WRN-${year}-${String(count).padStart(4, '0')}`;
}

async function generatePenaltyNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplinePenalties);
  const count = (countRes[0]?.count || 0) + 1;
  return `PEN-${year}-${String(count).padStart(4, '0')}`;
}

async function generateSuspensionNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineSuspensions);
  const count = (countRes[0]?.count || 0) + 1;
  return `SUS-${year}-${String(count).padStart(4, '0')}`;
}

async function generateAppealNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineAppeals);
  const count = (countRes[0]?.count || 0) + 1;
  return `APL-${year}-${String(count).padStart(4, '0')}`;
}

// Helper: Log Case History Event
async function recordCaseHistory(params: {
  caseId: string;
  action: string;
  title: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  details?: string | null;
  confidentialityLevel?: 'NORMAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'RESTRICTED';
  actionByUserId?: string | null;
}) {
  try {
    await db.insert(disciplineCaseHistory).values({
      caseId: params.caseId,
      action: params.action,
      title: params.title,
      previousStatus: params.previousStatus || null,
      newStatus: params.newStatus || null,
      details: params.details || null,
      confidentialityLevel: params.confidentialityLevel || 'CONFIDENTIAL',
      actionByUserId: cleanUuid(params.actionByUserId),
    });
  } catch (err) {
    console.warn('Failed to record discipline case history:', err);
  }
}

// ==========================================
// 1. MISCONDUCT / VIOLATION CATEGORIES
// ==========================================

disciplineRouter.get('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, severity, status } = req.query;
    const conditions = [];

    if (companyId) {
      const cId = cleanUuid(companyId);
      if (cId) {
        conditions.push(or(eq(disciplineMisconductCategories.companyId, cId), isNull(disciplineMisconductCategories.companyId)));
      }
    }
    if (severity) {
      conditions.push(eq(disciplineMisconductCategories.severity, String(severity) as any));
    }
    if (status) {
      conditions.push(eq(disciplineMisconductCategories.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineMisconductCategories.id,
        companyId: disciplineMisconductCategories.companyId,
        categoryCode: disciplineMisconductCategories.categoryCode,
        categoryName: disciplineMisconductCategories.categoryName,
        severity: disciplineMisconductCategories.severity,
        description: disciplineMisconductCategories.description,
        defaultSlaDays: disciplineMisconductCategories.defaultSlaDays,
        showCauseRequiredDefault: disciplineMisconductCategories.showCauseRequiredDefault,
        investigationRequiredDefault: disciplineMisconductCategories.investigationRequiredDefault,
        confidentialityDefault: disciplineMisconductCategories.confidentialityDefault,
        status: disciplineMisconductCategories.status,
        createdAt: disciplineMisconductCategories.createdAt,
        updatedAt: disciplineMisconductCategories.updatedAt,
        companyName: companies.companyName,
      })
      .from(disciplineMisconductCategories)
      .leftJoin(companies, eq(disciplineMisconductCategories.companyId, companies.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(disciplineMisconductCategories.categoryName));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching misconduct categories:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      categoryCode,
      categoryName,
      severity = 'MODERATE',
      description,
      defaultSlaDays = 14,
      showCauseRequiredDefault = true,
      investigationRequiredDefault = false,
      confidentialityDefault = 'CONFIDENTIAL',
      status = 'ACTIVE',
    } = req.body;

    if (!categoryCode || !categoryName) {
      return res.status(400).json({ success: false, error: 'Category code and name are required' });
    }

    const inserted = await db
      .insert(disciplineMisconductCategories)
      .values({
        companyId: cleanUuid(companyId),
        categoryCode: categoryCode.trim().toUpperCase(),
        categoryName: categoryName.trim(),
        severity: severity as any,
        description,
        defaultSlaDays: Number(defaultSlaDays) || 14,
        showCauseRequiredDefault: Boolean(showCauseRequiredDefault),
        investigationRequiredDefault: Boolean(investigationRequiredDefault),
        confidentialityDefault: confidentialityDefault as any,
        status: status as any,
      })
      .returning();

    await safeAudit(req, 'CREATE', 'discipline_misconduct_categories', inserted[0].id, companyId, null, inserted[0], `Created category ${categoryName}`);
    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error creating misconduct category:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/categories/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const catId = cleanUuid(id);
    if (!catId) return res.status(400).json({ success: false, error: 'Invalid category ID' });

    const existing = await db.select().from(disciplineMisconductCategories).where(eq(disciplineMisconductCategories.id, catId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Category not found' });

    const {
      categoryCode,
      categoryName,
      severity,
      description,
      defaultSlaDays,
      showCauseRequiredDefault,
      investigationRequiredDefault,
      confidentialityDefault,
      status,
    } = req.body;

    const updated = await db
      .update(disciplineMisconductCategories)
      .set({
        categoryCode: categoryCode ? categoryCode.trim().toUpperCase() : existing[0].categoryCode,
        categoryName: categoryName ? categoryName.trim() : existing[0].categoryName,
        severity: severity !== undefined ? severity : existing[0].severity,
        description: description !== undefined ? description : existing[0].description,
        defaultSlaDays: defaultSlaDays !== undefined ? Number(defaultSlaDays) : existing[0].defaultSlaDays,
        showCauseRequiredDefault: showCauseRequiredDefault !== undefined ? Boolean(showCauseRequiredDefault) : existing[0].showCauseRequiredDefault,
        investigationRequiredDefault: investigationRequiredDefault !== undefined ? Boolean(investigationRequiredDefault) : existing[0].investigationRequiredDefault,
        confidentialityDefault: confidentialityDefault !== undefined ? confidentialityDefault : existing[0].confidentialityDefault,
        status: status !== undefined ? status : existing[0].status,
        updatedAt: new Date(),
      })
      .where(eq(disciplineMisconductCategories.id, catId))
      .returning();

    await safeAudit(req, 'UPDATE', 'discipline_misconduct_categories', catId, existing[0].companyId, existing[0], updated[0]);
    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error updating misconduct category:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. DISCIPLINARY CASES (CENTRAL DOSSIER)
// ==========================================

disciplineRouter.get('/cases', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, employeeId, status, stage, priority, confidentiality, search } = req.query;
    const conditions = [];

    if (companyId) {
      const cId = cleanUuid(companyId);
      if (cId) conditions.push(eq(disciplineCases.companyId, cId));
    }
    if (employeeId) {
      const eId = cleanUuid(employeeId);
      if (eId) conditions.push(eq(disciplineCases.employeeId, eId));
    }
    if (status) {
      conditions.push(eq(disciplineCases.status, String(status) as any));
    }
    if (stage) {
      conditions.push(eq(disciplineCases.currentStage, String(stage) as any));
    }
    if (priority) {
      conditions.push(eq(disciplineCases.priority, String(priority) as any));
    }
    if (confidentiality) {
      conditions.push(eq(disciplineCases.confidentialityLevel, String(confidentiality) as any));
    }
    if (search) {
      const term = `%${String(search).trim()}%`;
      conditions.push(
        or(
          ilike(disciplineCases.caseNumber, term),
          ilike(disciplineCases.allegedViolation, term),
          ilike(disciplineCases.description, term),
          ilike(employees.firstName, term),
          ilike(employees.lastName, term),
          ilike(employees.employeeId, term)
        )
      );
    }

    const rows = await db
      .select({
        id: disciplineCases.id,
        caseNumber: disciplineCases.caseNumber,
        companyId: disciplineCases.companyId,
        employeeId: disciplineCases.employeeId,
        assignmentSnapshotId: disciplineCases.assignmentSnapshotId,
        sourceType: disciplineCases.sourceType,
        sourceRecordId: disciplineCases.sourceRecordId,
        sourceNotes: disciplineCases.sourceNotes,
        categoryId: disciplineCases.categoryId,
        allegedViolation: disciplineCases.allegedViolation,
        incidentDate: disciplineCases.incidentDate,
        reportedDate: disciplineCases.reportedDate,
        incidentLocation: disciplineCases.incidentLocation,
        description: disciplineCases.description,
        priority: disciplineCases.priority,
        confidentialityLevel: disciplineCases.confidentialityLevel,
        assignedHrUserId: disciplineCases.assignedHrUserId,
        assignedInvestigatorUserId: disciplineCases.assignedInvestigatorUserId,
        status: disciplineCases.status,
        currentStage: disciplineCases.currentStage,
        finalDecision: disciplineCases.finalDecision,
        closureDate: disciplineCases.closureDate,
        closureReason: disciplineCases.closureReason,
        createdAt: disciplineCases.createdAt,
        updatedAt: disciplineCases.updatedAt,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        companyName: companies.companyName,
        categoryName: disciplineMisconductCategories.categoryName,
        categoryCode: disciplineMisconductCategories.categoryCode,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        assignedHrName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineCases)
      .leftJoin(employees, eq(disciplineCases.employeeId, employees.id))
      .leftJoin(companies, eq(disciplineCases.companyId, companies.id))
      .leftJoin(disciplineMisconductCategories, eq(disciplineCases.categoryId, disciplineMisconductCategories.id))
      .leftJoin(departments, eq(disciplineCases.departmentId, departments.id))
      .leftJoin(designations, eq(disciplineCases.designationId, designations.id))
      .leftJoin(users, eq(disciplineCases.assignedHrUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineCases.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching disciplinary cases:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.get('/cases/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const caseRes = await db
      .select({
        id: disciplineCases.id,
        caseNumber: disciplineCases.caseNumber,
        companyId: disciplineCases.companyId,
        employeeId: disciplineCases.employeeId,
        assignmentSnapshotId: disciplineCases.assignmentSnapshotId,
        sourceType: disciplineCases.sourceType,
        sourceRecordId: disciplineCases.sourceRecordId,
        sourceNotes: disciplineCases.sourceNotes,
        categoryId: disciplineCases.categoryId,
        allegedViolation: disciplineCases.allegedViolation,
        incidentDate: disciplineCases.incidentDate,
        reportedDate: disciplineCases.reportedDate,
        incidentLocation: disciplineCases.incidentLocation,
        description: disciplineCases.description,
        reportedByUserId: disciplineCases.reportedByUserId,
        reportedByEmployeeId: disciplineCases.reportedByEmployeeId,
        reportedByName: disciplineCases.reportedByName,
        locationId: disciplineCases.locationId,
        departmentId: disciplineCases.departmentId,
        sectionId: disciplineCases.sectionId,
        designationId: disciplineCases.designationId,
        positionId: disciplineCases.positionId,
        reportingManagerId: disciplineCases.reportingManagerId,
        witnessesJson: disciplineCases.witnessesJson,
        initialEvidence: disciplineCases.initialEvidence,
        supportingDocumentsJson: disciplineCases.supportingDocumentsJson,
        priority: disciplineCases.priority,
        confidentialityLevel: disciplineCases.confidentialityLevel,
        assignedHrUserId: disciplineCases.assignedHrUserId,
        assignedInvestigatorUserId: disciplineCases.assignedInvestigatorUserId,
        status: disciplineCases.status,
        currentStage: disciplineCases.currentStage,
        finalDecision: disciplineCases.finalDecision,
        closureDate: disciplineCases.closureDate,
        closureReason: disciplineCases.closureReason,
        closedByUserId: disciplineCases.closedByUserId,
        createdAt: disciplineCases.createdAt,
        updatedAt: disciplineCases.updatedAt,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        companyName: companies.companyName,
        categoryName: disciplineMisconductCategories.categoryName,
        categoryCode: disciplineMisconductCategories.categoryCode,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        assignedHrName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineCases)
      .leftJoin(employees, eq(disciplineCases.employeeId, employees.id))
      .leftJoin(companies, eq(disciplineCases.companyId, companies.id))
      .leftJoin(disciplineMisconductCategories, eq(disciplineCases.categoryId, disciplineMisconductCategories.id))
      .leftJoin(departments, eq(disciplineCases.departmentId, departments.id))
      .leftJoin(designations, eq(disciplineCases.designationId, designations.id))
      .leftJoin(users, eq(disciplineCases.assignedHrUserId, users.id))
      .where(eq(disciplineCases.id, caseId))
      .limit(1);

    if (!caseRes.length) return res.status(404).json({ success: false, error: 'Disciplinary case not found' });

    // Fetch related records in parallel
    const [
      reviews,
      notices,
      responses,
      investigations,
      hearings,
      decisions,
      warnings,
      penalties,
      suspensions,
      appeals,
      history,
    ] = await Promise.all([
      db.select().from(disciplineInitialReviews).where(eq(disciplineInitialReviews.caseId, caseId)).orderBy(desc(disciplineInitialReviews.createdAt)),
      db.select().from(disciplineShowCauseNotices).where(eq(disciplineShowCauseNotices.caseId, caseId)).orderBy(desc(disciplineShowCauseNotices.createdAt)),
      db.select().from(disciplineResponses).where(eq(disciplineResponses.caseId, caseId)).orderBy(desc(disciplineResponses.createdAt)),
      db.select().from(disciplineInvestigations).where(eq(disciplineInvestigations.caseId, caseId)).orderBy(desc(disciplineInvestigations.createdAt)),
      db.select().from(disciplineHearings).where(eq(disciplineHearings.caseId, caseId)).orderBy(desc(disciplineHearings.createdAt)),
      db.select().from(disciplineDecisions).where(eq(disciplineDecisions.caseId, caseId)).orderBy(desc(disciplineDecisions.createdAt)),
      db.select().from(disciplineWarnings).where(eq(disciplineWarnings.caseId, caseId)).orderBy(desc(disciplineWarnings.createdAt)),
      db.select().from(disciplinePenalties).where(eq(disciplinePenalties.caseId, caseId)).orderBy(desc(disciplinePenalties.createdAt)),
      db.select().from(disciplineSuspensions).where(eq(disciplineSuspensions.caseId, caseId)).orderBy(desc(disciplineSuspensions.createdAt)),
      db.select().from(disciplineAppeals).where(eq(disciplineAppeals.caseId, caseId)).orderBy(desc(disciplineAppeals.createdAt)),
      db.select().from(disciplineCaseHistory).where(eq(disciplineCaseHistory.caseId, caseId)).orderBy(desc(disciplineCaseHistory.createdAt)),
    ]);

    res.json({
      success: true,
      data: {
        ...caseRes[0],
        reviews,
        notices,
        responses,
        investigations,
        hearings,
        decisions,
        warnings,
        penalties,
        suspensions,
        appeals,
        history,
      },
    });
  } catch (err: any) {
    console.error('Error fetching case details:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/cases', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      employeeId,
      sourceType = 'MANAGEMENT',
      sourceRecordId,
      sourceNotes,
      categoryId,
      allegedViolation,
      incidentDate,
      reportedDate = new Date().toISOString().split('T')[0],
      incidentLocation,
      description,
      reportedByName,
      witnessesJson,
      initialEvidence,
      supportingDocumentsJson,
      priority = 'MEDIUM',
      confidentialityLevel = 'CONFIDENTIAL',
      assignedHrUserId,
      assignedInvestigatorUserId,
    } = req.body;

    const cId = cleanUuid(companyId);
    const eId = cleanUuid(employeeId);
    if (!cId || !eId) {
      return res.status(400).json({ success: false, error: 'Valid Company and Employee are required' });
    }
    if (!allegedViolation || !description || !incidentDate) {
      return res.status(400).json({ success: false, error: 'Alleged violation, description and incident date are required' });
    }

    // Auto-capture organizational assignment snapshot from employee
    const empAssignment = await db
      .select()
      .from(employeeAssignments)
      .where(and(eq(employeeAssignments.employeeId, eId), eq(employeeAssignments.isCurrent, true)))
      .limit(1);

    const snapshot = empAssignment[0] || null;
    const caseNumber = await generateCaseNumber();

    const inserted = await db
      .insert(disciplineCases)
      .values({
        caseNumber,
        companyId: cId,
        employeeId: eId,
        assignmentSnapshotId: snapshot?.id || null,
        sourceType: sourceType as any,
        sourceRecordId: sourceRecordId || null,
        sourceNotes: sourceNotes || null,
        categoryId: cleanUuid(categoryId),
        allegedViolation: allegedViolation.trim(),
        incidentDate,
        reportedDate,
        incidentLocation: incidentLocation || null,
        description: description.trim(),
        reportedByUserId: req.dbUser?.id || null,
        reportedByName: reportedByName || (req.dbUser ? `${req.dbUser.firstName} ${req.dbUser.lastName}` : null),
        locationId: snapshot?.locationId || null,
        departmentId: snapshot?.departmentId || null,
        sectionId: snapshot?.sectionId || null,
        designationId: snapshot?.designationId || null,
        positionId: snapshot?.positionId || null,
        reportingManagerId: snapshot?.reportingToEmployeeId || null,
        witnessesJson: witnessesJson ? (typeof witnessesJson === 'string' ? witnessesJson : JSON.stringify(witnessesJson)) : null,
        initialEvidence: initialEvidence || null,
        supportingDocumentsJson: supportingDocumentsJson ? (typeof supportingDocumentsJson === 'string' ? supportingDocumentsJson : JSON.stringify(supportingDocumentsJson)) : null,
        priority: priority as any,
        confidentialityLevel: confidentialityLevel as any,
        assignedHrUserId: cleanUuid(assignedHrUserId) || req.dbUser?.id || null,
        assignedInvestigatorUserId: cleanUuid(assignedInvestigatorUserId) || null,
        status: 'REPORTED',
        currentStage: 'CASE_INITIATION',
      })
      .returning();

    const newCase = inserted[0];

    // Audit and case history
    await recordCaseHistory({
      caseId: newCase.id,
      action: 'CASE_INITIATED',
      title: `Disciplinary case ${caseNumber} initiated`,
      newStatus: 'REPORTED',
      details: `Allegation: ${allegedViolation}. Source: ${sourceType}. Priority: ${priority}`,
      confidentialityLevel: confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'CREATE', 'discipline_cases', newCase.id, cId, null, newCase, `Initiated disciplinary case ${caseNumber}`);

    res.status(201).json({ success: true, data: newCase });
  } catch (err: any) {
    console.error('Error initiating disciplinary case:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/cases/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const existing = await db.select().from(disciplineCases).where(eq(disciplineCases.id, caseId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const current = existing[0];
    const {
      categoryId,
      allegedViolation,
      incidentDate,
      incidentLocation,
      description,
      priority,
      confidentialityLevel,
      assignedHrUserId,
      assignedInvestigatorUserId,
      currentStage,
      status,
    } = req.body;

    const updated = await db
      .update(disciplineCases)
      .set({
        categoryId: categoryId !== undefined ? cleanUuid(categoryId) : current.categoryId,
        allegedViolation: allegedViolation ? allegedViolation.trim() : current.allegedViolation,
        incidentDate: incidentDate || current.incidentDate,
        incidentLocation: incidentLocation !== undefined ? incidentLocation : current.incidentLocation,
        description: description ? description.trim() : current.description,
        priority: priority !== undefined ? priority : current.priority,
        confidentialityLevel: confidentialityLevel !== undefined ? confidentialityLevel : current.confidentialityLevel,
        assignedHrUserId: assignedHrUserId !== undefined ? cleanUuid(assignedHrUserId) : current.assignedHrUserId,
        assignedInvestigatorUserId: assignedInvestigatorUserId !== undefined ? cleanUuid(assignedInvestigatorUserId) : current.assignedInvestigatorUserId,
        currentStage: currentStage !== undefined ? currentStage : current.currentStage,
        status: status !== undefined ? status : current.status,
        updatedAt: new Date(),
      })
      .where(eq(disciplineCases.id, caseId))
      .returning();

    if (current.currentStage !== updated[0].currentStage || current.status !== updated[0].status) {
      await recordCaseHistory({
        caseId,
        action: 'STATUS_OR_STAGE_CHANGED',
        title: `Stage updated to ${updated[0].currentStage} (${updated[0].status})`,
        previousStatus: current.status,
        newStatus: updated[0].status,
        details: `Stage transitioned from ${current.currentStage} to ${updated[0].currentStage}`,
        confidentialityLevel: updated[0].confidentialityLevel as any,
        actionByUserId: req.dbUser?.id,
      });
    }

    await safeAudit(req, 'UPDATE', 'discipline_cases', caseId, current.companyId, current, updated[0]);
    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error updating disciplinary case:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Initial Case Review
disciplineRouter.post('/cases/:id/review', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const existing = await db.select().from(disciplineCases).where(eq(disciplineCases.id, caseId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const {
      reviewDate = new Date().toISOString().split('T')[0],
      primaFacieMerit,
      recommendedPathway,
      reasoning,
      initialSeverityAssessment = 'MODERATE',
      recommendedAction,
    } = req.body;

    if (primaFacieMerit === undefined || !recommendedPathway || !reasoning) {
      return res.status(400).json({ success: false, error: 'Merit assessment, recommended pathway and reasoning are required' });
    }

    const review = await db
      .insert(disciplineInitialReviews)
      .values({
        caseId,
        reviewDate,
        reviewerUserId: req.dbUser?.id || existing[0].assignedHrUserId || req.dbUser?.id,
        primaFacieMerit: Boolean(primaFacieMerit),
        recommendedPathway: recommendedPathway as any,
        reasoning: reasoning.trim(),
        initialSeverityAssessment: initialSeverityAssessment as any,
        recommendedAction: recommendedAction || null,
        approvedByUserId: req.dbUser?.id || null,
      } as any)
      .returning();

    // Map pathway to next stage
    let nextStage: any = 'INITIAL_REVIEW';
    let nextStatus: any = 'UNDER_REVIEW';

    if (!primaFacieMerit) {
      nextStage = 'CLOSED';
      nextStatus = 'CLOSED';
      await db.update(disciplineCases).set({
        currentStage: nextStage,
        status: nextStatus,
        closureDate: reviewDate,
        closureReason: `Dismissed at Initial Review: ${reasoning}`,
        closedByUserId: req.dbUser?.id,
        updatedAt: new Date(),
      }).where(eq(disciplineCases.id, caseId));
    } else if (recommendedPathway === 'SHOW_CAUSE_DIRECT') {
      nextStage = 'SHOW_CAUSE';
      nextStatus = 'SHOW_CAUSE_PENDING';
      await db.update(disciplineCases).set({ currentStage: nextStage, status: nextStatus, updatedAt: new Date() }).where(eq(disciplineCases.id, caseId));
    } else if (recommendedPathway === 'FORMAL_INVESTIGATION') {
      nextStage = 'INVESTIGATION';
      nextStatus = 'INVESTIGATION';
      await db.update(disciplineCases).set({ currentStage: nextStage, status: nextStatus, updatedAt: new Date() }).where(eq(disciplineCases.id, caseId));
    } else {
      await db.update(disciplineCases).set({ currentStage: 'INITIAL_REVIEW', status: 'UNDER_REVIEW', updatedAt: new Date() }).where(eq(disciplineCases.id, caseId));
    }

    await recordCaseHistory({
      caseId,
      action: 'INITIAL_REVIEW_RECORDED',
      title: `Initial Review: Prima Facie Merit = ${primaFacieMerit ? 'ESTABLISHED' : 'NOT FOUND'}`,
      previousStatus: existing[0].status,
      newStatus: nextStatus,
      details: `Recommended Pathway: ${recommendedPathway}. Reasoning: ${reasoning}`,
      confidentialityLevel: existing[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: review[0] });
  } catch (err: any) {
    console.error('Error recording initial review:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Close Case
disciplineRouter.post('/cases/:id/close', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const caseId = cleanUuid(id);
    if (!caseId) return res.status(400).json({ success: false, error: 'Invalid case ID' });

    const existing = await db.select().from(disciplineCases).where(eq(disciplineCases.id, caseId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const { closureReason, finalDecision } = req.body;
    if (!closureReason) {
      return res.status(400).json({ success: false, error: 'Closure reason is required' });
    }

    const updated = await db
      .update(disciplineCases)
      .set({
        status: 'CLOSED',
        currentStage: 'CLOSED',
        finalDecision: finalDecision || existing[0].finalDecision || 'CASE_CLOSED_NO_ACTION',
        closureDate: new Date().toISOString().split('T')[0],
        closureReason: closureReason.trim(),
        closedByUserId: req.dbUser?.id || null,
        updatedAt: new Date(),
      })
      .where(eq(disciplineCases.id, caseId))
      .returning();

    await recordCaseHistory({
      caseId,
      action: 'CASE_CLOSED',
      title: `Case closed with decision: ${updated[0].finalDecision}`,
      previousStatus: existing[0].status,
      newStatus: 'CLOSED',
      details: closureReason,
      confidentialityLevel: existing[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'UPDATE', 'discipline_cases', caseId, existing[0].companyId, existing[0], updated[0], `Closed disciplinary case: ${closureReason}`);
    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error closing disciplinary case:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. SHOW CAUSE NOTICES
// ==========================================

disciplineRouter.get('/notices', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, employeeId, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineShowCauseNotices.caseId, cId));
    }
    if (employeeId) {
      const eId = cleanUuid(employeeId);
      if (eId) conditions.push(eq(disciplineShowCauseNotices.employeeId, eId));
    }
    if (status) {
      conditions.push(eq(disciplineShowCauseNotices.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineShowCauseNotices.id,
        noticeNumber: disciplineShowCauseNotices.noticeNumber,
        caseId: disciplineShowCauseNotices.caseId,
        employeeId: disciplineShowCauseNotices.employeeId,
        noticeDate: disciplineShowCauseNotices.noticeDate,
        responseDueDate: disciplineShowCauseNotices.responseDueDate,
        subject: disciplineShowCauseNotices.subject,
        allegations: disciplineShowCauseNotices.allegations,
        factsReliedUpon: disciplineShowCauseNotices.factsReliedUpon,
        relevantPolicyReference: disciplineShowCauseNotices.relevantPolicyReference,
        requiredResponseNotes: disciplineShowCauseNotices.requiredResponseNotes,
        issuedByUserId: disciplineShowCauseNotices.issuedByUserId,
        approvedByUserId: disciplineShowCauseNotices.approvedByUserId,
        deliveryMethod: disciplineShowCauseNotices.deliveryMethod,
        deliveryDate: disciplineShowCauseNotices.deliveryDate,
        deliveredBy: disciplineShowCauseNotices.deliveredBy,
        acknowledgementDate: disciplineShowCauseNotices.acknowledgementDate,
        acknowledgedByEmployee: disciplineShowCauseNotices.acknowledgedByEmployee,
        status: disciplineShowCauseNotices.status,
        createdAt: disciplineShowCauseNotices.createdAt,
        updatedAt: disciplineShowCauseNotices.updatedAt,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        caseNumber: disciplineCases.caseNumber,
        issuedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineShowCauseNotices)
      .leftJoin(employees, eq(disciplineShowCauseNotices.employeeId, employees.id))
      .leftJoin(disciplineCases, eq(disciplineShowCauseNotices.caseId, disciplineCases.id))
      .leftJoin(users, eq(disciplineShowCauseNotices.issuedByUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineShowCauseNotices.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching show cause notices:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/notices', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      noticeDate = new Date().toISOString().split('T')[0],
      responseDueDays = 7,
      allegationsSummary,
      detailedParticulars,
      requiredResponseNotes,
      deliveryMethod = 'IN_HAND',
      deliveredBy,
      supportingDocumentsJson,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!allegationsSummary || !detailedParticulars) {
      return res.status(400).json({ success: false, error: 'Allegations summary and detailed particulars are required' });
    }

    const noticeNumber = await generateNoticeNumber();
    const d = new Date(noticeDate);
    d.setDate(d.getDate() + Number(responseDueDays));
    const responseDeadline = d.toISOString().split('T')[0];

    const inserted = await db
      .insert(disciplineShowCauseNotices)
      .values({
        noticeNumber,
        caseId: cId,
        employeeId: caseRec[0].employeeId,
        noticeDate,
        responseDueDate: responseDeadline,
        subject: req.body.subject || allegationsSummary.trim(),
        allegations: allegationsSummary.trim(),
        factsReliedUpon: detailedParticulars.trim(),
        requiredResponseNotes: requiredResponseNotes || null,
        issuedByUserId: req.dbUser?.id || caseRec[0].assignedHrUserId || req.dbUser?.id,
        deliveryMethod: deliveryMethod as any,
        deliveredBy: deliveredBy || null,
        supportingDocumentsJson: supportingDocumentsJson ? JSON.stringify(supportingDocumentsJson) : null,
        status: 'ISSUED',
      } as any)
      .returning();

    // Update case stage & status
    await db.update(disciplineCases).set({
      currentStage: 'SHOW_CAUSE',
      status: 'SHOW_CAUSE_PENDING',
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, cId));

    await recordCaseHistory({
      caseId: cId,
      action: 'SHOW_CAUSE_NOTICE_ISSUED',
      title: `Show Cause Notice ${noticeNumber} issued`,
      previousStatus: caseRec[0].status,
      newStatus: 'SHOW_CAUSE_PENDING',
      details: `Response deadline: ${responseDeadline} (${responseDueDays} days). Allegations: ${allegationsSummary}`,
      confidentialityLevel: caseRec[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'CREATE', 'discipline_show_cause_notices', inserted[0].id, caseRec[0].companyId, null, inserted[0]);
    return res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error creating show cause notice:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
});

disciplineRouter.put('/notices/:id/acknowledge', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const nId = cleanUuid(id);
    if (!nId) return res.status(400).json({ success: false, error: 'Invalid notice ID' });

    const existing = await db.select().from(disciplineShowCauseNotices).where(eq(disciplineShowCauseNotices.id, nId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Notice not found' });

    const { acknowledgementDate = new Date().toISOString().split('T')[0], deliveryDate, deliveredBy } = req.body;

    const updated = await db
      .update(disciplineShowCauseNotices)
      .set({
        acknowledgedByEmployee: true,
        acknowledgementDate,
        deliveryDate: deliveryDate || existing[0].deliveryDate || acknowledgementDate,
        deliveredBy: deliveredBy || existing[0].deliveredBy,
        status: 'ACKNOWLEDGED',
        updatedAt: new Date(),
      })
      .where(eq(disciplineShowCauseNotices.id, nId))
      .returning();

    await recordCaseHistory({
      caseId: existing[0].caseId,
      action: 'NOTICE_ACKNOWLEDGED',
      title: `Notice ${existing[0].noticeNumber} acknowledged by employee`,
      details: `Acknowledged on ${acknowledgementDate}`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error acknowledging notice:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. EMPLOYEE RESPONSES
// ==========================================

disciplineRouter.get('/responses', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, noticeId, employeeId } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineResponses.caseId, cId));
    }
    if (noticeId) {
      const nId = cleanUuid(noticeId);
      if (nId) conditions.push(eq(disciplineResponses.noticeId, nId));
    }
    if (employeeId) {
      const eId = cleanUuid(employeeId);
      if (eId) conditions.push(eq(disciplineResponses.employeeId, eId));
    }

    const rows = await db
      .select({
        id: disciplineResponses.id,
        responseNumber: disciplineResponses.responseNumber,
        caseId: disciplineResponses.caseId,
        noticeId: disciplineResponses.noticeId,
        employeeId: disciplineResponses.employeeId,
        responseDate: disciplineResponses.responseDate,
        responseText: disciplineResponses.responseText,
        supportingDocumentsJson: disciplineResponses.supportingDocumentsJson,
        submittedBy: disciplineResponses.submittedBy,
        acknowledgementDate: disciplineResponses.acknowledgementDate,
        reviewedByUserId: disciplineResponses.reviewedByUserId,
        reviewDate: disciplineResponses.reviewDate,
        reviewComments: disciplineResponses.reviewComments,
        status: disciplineResponses.status,
        createdAt: disciplineResponses.createdAt,
        updatedAt: disciplineResponses.updatedAt,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        caseNumber: disciplineCases.caseNumber,
        noticeNumber: disciplineShowCauseNotices.noticeNumber,
        reviewedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineResponses)
      .leftJoin(employees, eq(disciplineResponses.employeeId, employees.id))
      .leftJoin(disciplineCases, eq(disciplineResponses.caseId, disciplineCases.id))
      .leftJoin(disciplineShowCauseNotices, eq(disciplineResponses.noticeId, disciplineShowCauseNotices.id))
      .leftJoin(users, eq(disciplineResponses.reviewedByUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineResponses.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching responses:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/responses', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      noticeId,
      responseDate = new Date().toISOString().split('T')[0],
      responseText,
      supportingDocumentsJson,
      submittedBy = 'EMPLOYEE',
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!responseText) {
      return res.status(400).json({ success: false, error: 'Response text is required' });
    }

    const responseNumber = await generateResponseNumber();

    const inserted = await db
      .insert(disciplineResponses)
      .values({
        responseNumber,
        caseId: cId,
        noticeId: cleanUuid(noticeId),
        employeeId: caseRec[0].employeeId,
        responseDate,
        responseText: responseText.trim(),
        supportingDocumentsJson: supportingDocumentsJson ? JSON.stringify(supportingDocumentsJson) : null,
        submittedBy: submittedBy as any,
        status: 'SUBMITTED',
      })
      .returning();

    // If linked to notice, update notice status
    if (noticeId) {
      const nId = cleanUuid(noticeId);
      if (nId) {
        await db.update(disciplineShowCauseNotices).set({
          status: 'RESPONSE_RECEIVED',
          updatedAt: new Date(),
        }).where(eq(disciplineShowCauseNotices.id, nId));
      }
    }

    // Update case status
    await db.update(disciplineCases).set({
      status: 'RESPONSE_PENDING',
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, cId));

    await recordCaseHistory({
      caseId: cId,
      action: 'EMPLOYEE_RESPONSE_RECORDED',
      title: `Response ${responseNumber} received from employee`,
      details: `Submitted by ${submittedBy} on ${responseDate}`,
      confidentialityLevel: caseRec[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error submitting response:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/responses/:id/review', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rId = cleanUuid(id);
    if (!rId) return res.status(400).json({ success: false, error: 'Invalid response ID' });

    const existing = await db.select().from(disciplineResponses).where(eq(disciplineResponses.id, rId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Response not found' });

    const {
      reviewComments,
      status = 'UNDER_REVIEW', // UNDER_REVIEW, ACCEPTED, REJECTED, PARTIALLY_ACCEPTED
      reviewDate = new Date().toISOString().split('T')[0],
    } = req.body;

    const updated = await db
      .update(disciplineResponses)
      .set({
        reviewedByUserId: req.dbUser?.id || null,
        reviewDate,
        reviewComments: reviewComments || null,
        status: status as any,
        updatedAt: new Date(),
      })
      .where(eq(disciplineResponses.id, rId))
      .returning();

    await recordCaseHistory({
      caseId: existing[0].caseId,
      action: 'RESPONSE_REVIEWED',
      title: `Response ${existing[0].responseNumber} reviewed: ${status}`,
      details: reviewComments || undefined,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error reviewing response:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 5. INVESTIGATIONS & INTERVIEWS
// ==========================================

disciplineRouter.get('/investigations', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineInvestigations.caseId, cId));
    }
    if (status) {
      conditions.push(eq(disciplineInvestigations.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineInvestigations.id,
        investigationNumber: disciplineInvestigations.investigationNumber,
        caseId: disciplineInvestigations.caseId,
        investigatorUserId: disciplineInvestigations.investigatorUserId,
        coInvestigatorUserId: disciplineInvestigations.coInvestigatorUserId,
        startDate: disciplineInvestigations.startDate,
        expectedCompletionDate: disciplineInvestigations.expectedCompletionDate,
        completionDate: disciplineInvestigations.completionDate,
        allegations: disciplineInvestigations.allegations,
        issuesToDetermine: disciplineInvestigations.issuesToDetermine,
        evidenceSummary: disciplineInvestigations.evidenceSummary,
        witnessesSummary: disciplineInvestigations.witnessesSummary,
        findings: disciplineInvestigations.findings,
        recommendations: disciplineInvestigations.recommendations,
        recommendedDecision: disciplineInvestigations.recommendedDecision,
        reportDocumentUrl: disciplineInvestigations.reportDocumentUrl,
        status: disciplineInvestigations.status,
        createdAt: disciplineInvestigations.createdAt,
        updatedAt: disciplineInvestigations.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        investigatorName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineInvestigations)
      .leftJoin(disciplineCases, eq(disciplineInvestigations.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplineCases.employeeId, employees.id))
      .leftJoin(users, eq(disciplineInvestigations.investigatorUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineInvestigations.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching investigations:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/investigations', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      investigatorUserId,
      coInvestigatorUserId,
      startDate = new Date().toISOString().split('T')[0],
      expectedCompletionDate,
      allegations,
      issuesToDetermine,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const invUser = cleanUuid(investigatorUserId) || req.dbUser?.id;
    if (!invUser) return res.status(400).json({ success: false, error: 'Investigator user ID is required' });

    const investigationNumber = await generateInvestigationNumber();

    const inserted = await db
      .insert(disciplineInvestigations)
      .values({
        investigationNumber,
        caseId: cId,
        investigatorUserId: invUser,
        coInvestigatorUserId: cleanUuid(coInvestigatorUserId),
        startDate,
        expectedCompletionDate: expectedCompletionDate || null,
        allegations: allegations ? allegations.trim() : caseRec[0].allegedViolation,
        issuesToDetermine: issuesToDetermine || null,
        status: 'ASSIGNED',
      } as any)
      .returning();

    // Update case stage & investigator
    await db.update(disciplineCases).set({
      currentStage: 'INVESTIGATION',
      status: 'INVESTIGATION',
      assignedInvestigatorUserId: invUser,
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, cId));

    await recordCaseHistory({
      caseId: cId,
      action: 'INVESTIGATION_LAUNCHED',
      title: `Formal investigation ${investigationNumber} launched`,
      previousStatus: caseRec[0].status,
      newStatus: 'INVESTIGATION',
      details: `Assigned to investigator. Allegations: ${allegations || caseRec[0].allegedViolation}`,
      confidentialityLevel: caseRec[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error creating investigation:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/investigations/:id/interviews', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const invId = cleanUuid(id);
    if (!invId) return res.status(400).json({ success: false, error: 'Invalid investigation ID' });

    const invRec = await db.select().from(disciplineInvestigations).where(eq(disciplineInvestigations.id, invId)).limit(1);
    if (!invRec.length) return res.status(404).json({ success: false, error: 'Investigation not found' });

    const {
      interviewDate = new Date().toISOString().split('T')[0],
      interviewTime,
      location,
      intervieweeType = 'EMPLOYEE',
      intervieweeEmployeeId,
      intervieweeName,
      statementNotes,
      supportingDocumentsJson,
      confidentialityLevel = 'CONFIDENTIAL',
    } = req.body;

    if (!intervieweeName || !statementNotes) {
      return res.status(400).json({ success: false, error: 'Interviewee name and statement notes are required' });
    }

    const inserted = await db
      .insert(disciplineInvestigationInterviews)
      .values({
        investigationId: invId,
        interviewDate,
        interviewTime: interviewTime || null,
        location: location || null,
        intervieweeType: intervieweeType as any,
        intervieweeEmployeeId: cleanUuid(intervieweeEmployeeId),
        intervieweeName: intervieweeName.trim(),
        interviewerUserId: req.dbUser?.id || invRec[0].investigatorUserId,
        statementNotes: statementNotes.trim(),
        supportingDocumentsJson: supportingDocumentsJson ? JSON.stringify(supportingDocumentsJson) : null,
        confidentialityLevel: confidentialityLevel as any,
      })
      .returning();

    await recordCaseHistory({
      caseId: invRec[0].caseId,
      action: 'INVESTIGATION_INTERVIEW',
      title: `Interview conducted with ${intervieweeName} (${intervieweeType})`,
      details: `Notes recorded on ${interviewDate}`,
      confidentialityLevel: confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error recording interview:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/investigations/:id/findings', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const invId = cleanUuid(id);
    if (!invId) return res.status(400).json({ success: false, error: 'Invalid investigation ID' });

    const invRec = await db.select().from(disciplineInvestigations).where(eq(disciplineInvestigations.id, invId)).limit(1);
    if (!invRec.length) return res.status(404).json({ success: false, error: 'Investigation not found' });

    const {
      findings,
      recommendations,
      recommendedDecision,
      evidenceSummary,
      witnessesSummary,
      reportDocumentUrl,
      completionDate = new Date().toISOString().split('T')[0],
      status = 'COMPLETED',
    } = req.body;

    if (!findings || !recommendations) {
      return res.status(400).json({ success: false, error: 'Findings and recommendations are required' });
    }

    const updated = await db
      .update(disciplineInvestigations)
      .set({
        findings: findings.trim(),
        recommendations: recommendations.trim(),
        recommendedDecision: recommendedDecision || null,
        evidenceSummary: evidenceSummary || null,
        witnessesSummary: witnessesSummary || null,
        reportDocumentUrl: reportDocumentUrl || null,
        completionDate,
        status: status as any,
        updatedAt: new Date(),
      })
      .where(eq(disciplineInvestigations.id, invId))
      .returning();

    await recordCaseHistory({
      caseId: invRec[0].caseId,
      action: 'INVESTIGATION_CONCLUDED',
      title: `Investigation ${invRec[0].investigationNumber} completed`,
      details: `Recommended Decision: ${recommendedDecision || 'None specified'}. Findings submitted.`,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error updating investigation findings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 6. FORMAL HEARINGS
// ==========================================

disciplineRouter.get('/hearings', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineHearings.caseId, cId));
    }
    if (status) {
      conditions.push(eq(disciplineHearings.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineHearings.id,
        hearingNumber: disciplineHearings.hearingNumber,
        caseId: disciplineHearings.caseId,
        noticeId: disciplineHearings.noticeId,
        hearingDate: disciplineHearings.hearingDate,
        hearingTime: disciplineHearings.hearingTime,
        location: disciplineHearings.location,
        employeeId: disciplineHearings.employeeId,
        hrRepresentativeUserId: disciplineHearings.hrRepresentativeUserId,
        managementRepresentativeUserId: disciplineHearings.managementRepresentativeUserId,
        investigatorUserId: disciplineHearings.investigatorUserId,
        panelMembersJson: disciplineHearings.panelMembersJson,
        agenda: disciplineHearings.agenda,
        allegationsDiscussed: disciplineHearings.allegationsDiscussed,
        employeeExplanation: disciplineHearings.employeeExplanation,
        evidenceConsidered: disciplineHearings.evidenceConsidered,
        questionsAndAnswers: disciplineHearings.questionsAndAnswers,
        proceedingsNotes: disciplineHearings.proceedingsNotes,
        outcomeSummary: disciplineHearings.outcomeSummary,
        nextActionRecommended: disciplineHearings.nextActionRecommended,
        status: disciplineHearings.status,
        createdAt: disciplineHearings.createdAt,
        updatedAt: disciplineHearings.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        hrRepresentativeName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineHearings)
      .leftJoin(disciplineCases, eq(disciplineHearings.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplineHearings.employeeId, employees.id))
      .leftJoin(users, eq(disciplineHearings.hrRepresentativeUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineHearings.hearingDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching hearings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/hearings', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      noticeId,
      hearingDate,
      hearingTime = '10:00 AM',
      location = 'HR Conference Room',
      agenda,
      panelMembersJson,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!hearingDate || !agenda) {
      return res.status(400).json({ success: false, error: 'Hearing date and agenda are required' });
    }

    const hearingNumber = await generateHearingNumber();

    const inserted = await db
      .insert(disciplineHearings)
      .values({
        hearingNumber,
        caseId: cId,
        noticeId: cleanUuid(noticeId),
        hearingDate,
        hearingTime,
        location,
        employeeId: caseRec[0].employeeId,
        hrRepresentativeUserId: req.dbUser?.id || caseRec[0].assignedHrUserId || req.dbUser?.id,
        panelMembersJson: panelMembersJson ? JSON.stringify(panelMembersJson) : null,
        agenda: agenda.trim(),
        status: 'SCHEDULED',
      } as any)
      .returning();

    // Advance case stage
    await db.update(disciplineCases).set({
      currentStage: 'HEARING',
      status: 'HEARING_PENDING',
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, cId));

    await recordCaseHistory({
      caseId: cId,
      action: 'HEARING_SCHEDULED',
      title: `Formal hearing ${hearingNumber} scheduled for ${hearingDate} at ${hearingTime}`,
      previousStatus: caseRec[0].status,
      newStatus: 'HEARING_PENDING',
      details: `Location: ${location}. Agenda: ${agenda}`,
      confidentialityLevel: caseRec[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error scheduling hearing:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/hearings/:id/proceedings', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const hId = cleanUuid(id);
    if (!hId) return res.status(400).json({ success: false, error: 'Invalid hearing ID' });

    const existing = await db.select().from(disciplineHearings).where(eq(disciplineHearings.id, hId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Hearing not found' });

    const {
      proceedingsNotes,
      allegationsDiscussed,
      employeeExplanation,
      evidenceConsidered,
      questionsAndAnswers,
      outcomeSummary,
      nextActionRecommended,
      status = 'COMPLETED',
    } = req.body;

    const updated = await db
      .update(disciplineHearings)
      .set({
        proceedingsNotes: proceedingsNotes || existing[0].proceedingsNotes,
        allegationsDiscussed: allegationsDiscussed || existing[0].allegationsDiscussed,
        employeeExplanation: employeeExplanation || existing[0].employeeExplanation,
        evidenceConsidered: evidenceConsidered || existing[0].evidenceConsidered,
        questionsAndAnswers: questionsAndAnswers || existing[0].questionsAndAnswers,
        outcomeSummary: outcomeSummary || existing[0].outcomeSummary,
        nextActionRecommended: nextActionRecommended || existing[0].nextActionRecommended,
        status: status as any,
        updatedAt: new Date(),
      })
      .where(eq(disciplineHearings.id, hId))
      .returning();

    await recordCaseHistory({
      caseId: existing[0].caseId,
      action: 'HEARING_PROCEEDINGS_RECORDED',
      title: `Hearing ${existing[0].hearingNumber} proceedings recorded`,
      details: outcomeSummary || 'Hearing concluded',
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error recording hearing proceedings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 7. FORMAL DISCIPLINARY DECISIONS
// ==========================================

disciplineRouter.get('/decisions', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, decisionType } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineDecisions.caseId, cId));
    }
    if (decisionType) {
      conditions.push(eq(disciplineDecisions.decisionType, String(decisionType) as any));
    }

    const rows = await db
      .select({
        id: disciplineDecisions.id,
        decisionNumber: disciplineDecisions.decisionNumber,
        caseId: disciplineDecisions.caseId,
        decisionDate: disciplineDecisions.decisionDate,
        decisionMakerUserId: disciplineDecisions.decisionMakerUserId,
        allegationsEstablished: disciplineDecisions.allegationsEstablished,
        findings: disciplineDecisions.findings,
        evidenceConsidered: disciplineDecisions.evidenceConsidered,
        employeeResponseConsidered: disciplineDecisions.employeeResponseConsidered,
        investigationOutcomeConsidered: disciplineDecisions.investigationOutcomeConsidered,
        decisionType: disciplineDecisions.decisionType,
        reasoning: disciplineDecisions.reasoning,
        prescribedAction: disciplineDecisions.prescribedAction,
        effectiveDate: disciplineDecisions.effectiveDate,
        durationMonths: disciplineDecisions.durationMonths,
        appealAllowed: disciplineDecisions.appealAllowed,
        appealDeadlineDate: disciplineDecisions.appealDeadlineDate,
        appealProcessInstructions: disciplineDecisions.appealProcessInstructions,
        supportingDocumentUrl: disciplineDecisions.supportingDocumentUrl,
        status: disciplineDecisions.status,
        createdAt: disciplineDecisions.createdAt,
        updatedAt: disciplineDecisions.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        decisionMakerName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineDecisions)
      .leftJoin(disciplineCases, eq(disciplineDecisions.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplineCases.employeeId, employees.id))
      .leftJoin(users, eq(disciplineDecisions.decisionMakerUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineDecisions.decisionDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching decisions:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/decisions', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      decisionDate = new Date().toISOString().split('T')[0],
      allegationsEstablished,
      findings,
      evidenceConsidered,
      employeeResponseConsidered,
      investigationOutcomeConsidered,
      decisionType,
      reasoning,
      prescribedAction,
      effectiveDate = new Date().toISOString().split('T')[0],
      durationMonths,
      appealAllowed = true,
      appealDeadlineDays = 15,
      appealProcessInstructions,
      supportingDocumentUrl,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!allegationsEstablished || !findings || !decisionType || !reasoning) {
      return res.status(400).json({
        success: false,
        error: 'Allegations established, findings, decision type, and reasoning are required',
      });
    }

    const decisionNumber = await generateDecisionNumber();

    let appealDeadlineDate = null;
    if (appealAllowed) {
      const d = new Date(decisionDate);
      d.setDate(d.getDate() + Number(appealDeadlineDays || 15));
      appealDeadlineDate = d.toISOString().split('T')[0];
    }

    const inserted = await db
      .insert(disciplineDecisions)
      .values({
        decisionNumber,
        caseId: cId,
        decisionDate,
        decisionMakerUserId: req.dbUser?.id || caseRec[0].assignedHrUserId || req.dbUser?.id,
        allegationsEstablished: allegationsEstablished.trim(),
        findings: findings.trim(),
        evidenceConsidered: evidenceConsidered || null,
        employeeResponseConsidered: employeeResponseConsidered || null,
        investigationOutcomeConsidered: investigationOutcomeConsidered || null,
        decisionType: decisionType as any,
        reasoning: reasoning.trim(),
        prescribedAction: prescribedAction || null,
        effectiveDate,
        durationMonths: durationMonths ? Number(durationMonths) : null,
        appealAllowed: Boolean(appealAllowed),
        appealDeadlineDate,
        appealProcessInstructions: appealProcessInstructions || 'Appeals may be submitted within 15 calendar days to the Appellate Authority / Head of HR.',
        supportingDocumentUrl: supportingDocumentUrl || null,
        status: 'ISSUED',
      } as any)
      .returning();

    // Determine new case stage based on decision type
    let nextStage: any = 'DECISION';
    if (decisionType === 'WARNING' || decisionType === 'FINAL_WARNING') {
      nextStage = 'WARNING_ISSUED';
    } else if (decisionType === 'PENALTY' || decisionType === 'SUSPENSION' || decisionType === 'RECOVERY') {
      nextStage = 'PENALTY_ENFORCED';
    } else if (decisionType === 'CASE_CLOSED_NO_ACTION' || decisionType === 'NO_VIOLATION_ESTABLISHED') {
      nextStage = 'CLOSED';
    }

    await db.update(disciplineCases).set({
      currentStage: nextStage,
      status: nextStage === 'CLOSED' ? 'CLOSED' : 'DECISION_ISSUED',
      finalDecision: decisionType as any,
      closureDate: nextStage === 'CLOSED' ? decisionDate : null,
      closureReason: nextStage === 'CLOSED' ? `Closed upon decision: ${decisionType}` : null,
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, cId));

    await recordCaseHistory({
      caseId: cId,
      action: 'DECISION_ISSUED',
      title: `Formal Disciplinary Decision ${decisionNumber}: ${decisionType}`,
      previousStatus: caseRec[0].status,
      newStatus: nextStage === 'CLOSED' ? 'CLOSED' : 'DECISION_ISSUED',
      details: `Findings: ${findings}. Prescribed Action: ${prescribedAction || 'N/A'}. Appeal Deadline: ${appealDeadlineDate || 'None'}`,
      confidentialityLevel: caseRec[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    await safeAudit(req, 'CREATE', 'discipline_decisions', inserted[0].id, caseRec[0].companyId, null, inserted[0]);
    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error recording decision:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 8. WARNINGS REGISTER
// ==========================================

disciplineRouter.get('/warnings', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, employeeId, warningType, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineWarnings.caseId, cId));
    }
    if (employeeId) {
      const eId = cleanUuid(employeeId);
      if (eId) conditions.push(eq(disciplineWarnings.employeeId, eId));
    }
    if (warningType) {
      conditions.push(eq(disciplineWarnings.warningType, String(warningType) as any));
    }
    if (status) {
      conditions.push(eq(disciplineWarnings.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineWarnings.id,
        warningNumber: disciplineWarnings.warningNumber,
        caseId: disciplineWarnings.caseId,
        decisionId: disciplineWarnings.decisionId,
        employeeId: disciplineWarnings.employeeId,
        warningType: disciplineWarnings.warningType,
        warningDate: disciplineWarnings.warningDate,
        effectiveDate: disciplineWarnings.effectiveDate,
        validityMonths: disciplineWarnings.validityMonths,
        expiryDate: disciplineWarnings.expiryDate,
        reason: disciplineWarnings.reason,
        issuedByUserId: disciplineWarnings.issuedByUserId,
        approvedByUserId: disciplineWarnings.approvedByUserId,
        documentUrl: disciplineWarnings.documentUrl,
        employeeAcknowledged: disciplineWarnings.employeeAcknowledged,
        acknowledgementDate: disciplineWarnings.acknowledgementDate,
        employeeComments: disciplineWarnings.employeeComments,
        status: disciplineWarnings.status,
        createdAt: disciplineWarnings.createdAt,
        updatedAt: disciplineWarnings.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        issuedByName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineWarnings)
      .leftJoin(disciplineCases, eq(disciplineWarnings.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplineWarnings.employeeId, employees.id))
      .leftJoin(users, eq(disciplineWarnings.issuedByUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineWarnings.warningDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching warnings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/warnings', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      decisionId,
      employeeId,
      warningType = 'WRITTEN_WARNING',
      warningDate = new Date().toISOString().split('T')[0],
      effectiveDate = new Date().toISOString().split('T')[0],
      validityMonths = 6,
      reason,
      documentUrl,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    const eId = cleanUuid(employeeId) || caseRec[0].employeeId;
    if (!reason) {
      return res.status(400).json({ success: false, error: 'Reason for warning is required' });
    }

    const warningNumber = await generateWarningNumber();

    const d = new Date(effectiveDate);
    d.setMonth(d.getMonth() + Number(validityMonths));
    const expiryDate = d.toISOString().split('T')[0];

    const inserted = await db
      .insert(disciplineWarnings)
      .values({
        warningNumber,
        caseId: cId,
        decisionId: cleanUuid(decisionId),
        employeeId: eId,
        warningType: warningType as any,
        warningDate,
        effectiveDate,
        validityMonths: Number(validityMonths) || 6,
        expiryDate,
        reason: reason.trim(),
        issuedByUserId: req.dbUser?.id || caseRec[0].assignedHrUserId || req.dbUser?.id,
        documentUrl: documentUrl || null,
        status: 'ACTIVE',
      } as any)
      .returning();

    await recordCaseHistory({
      caseId: cId,
      action: 'WARNING_ISSUED',
      title: `${warningType} issued (Ref: ${warningNumber})`,
      details: `Valid for ${validityMonths} months until ${expiryDate}. Reason: ${reason}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error creating warning:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/warnings/:id/acknowledge', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const wId = cleanUuid(id);
    if (!wId) return res.status(400).json({ success: false, error: 'Invalid warning ID' });

    const existing = await db.select().from(disciplineWarnings).where(eq(disciplineWarnings.id, wId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Warning not found' });

    const { employeeComments, acknowledgementDate = new Date().toISOString().split('T')[0] } = req.body;

    const updated = await db
      .update(disciplineWarnings)
      .set({
        employeeAcknowledged: true,
        acknowledgementDate,
        employeeComments: employeeComments || null,
        updatedAt: new Date(),
      })
      .where(eq(disciplineWarnings.id, wId))
      .returning();

    await recordCaseHistory({
      caseId: existing[0].caseId,
      action: 'WARNING_ACKNOWLEDGED',
      title: `Warning ${existing[0].warningNumber} acknowledged by employee`,
      details: employeeComments || undefined,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error acknowledging warning:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 9. PENALTIES & CORRECTIVE ACTIONS
// ==========================================

disciplineRouter.get('/penalties', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, employeeId, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplinePenalties.caseId, cId));
    }
    if (employeeId) {
      const eId = cleanUuid(employeeId);
      if (eId) conditions.push(eq(disciplinePenalties.employeeId, eId));
    }
    if (status) {
      conditions.push(eq(disciplinePenalties.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplinePenalties.id,
        penaltyNumber: disciplinePenalties.penaltyNumber,
        caseId: disciplinePenalties.caseId,
        decisionId: disciplinePenalties.decisionId,
        employeeId: disciplinePenalties.employeeId,
        actionType: disciplinePenalties.actionType,
        actionTitle: disciplinePenalties.actionTitle,
        description: disciplinePenalties.description,
        effectiveDate: disciplinePenalties.effectiveDate,
        targetCompletionDate: disciplinePenalties.targetCompletionDate,
        completionDate: disciplinePenalties.completionDate,
        approvedByUserId: disciplinePenalties.approvedByUserId,
        completionEvidenceNotes: disciplinePenalties.completionEvidenceNotes,
        isPayrollRecovery: disciplinePenalties.isPayrollRecovery,
        payrollRecoveryAmount: disciplinePenalties.payrollRecoveryAmount,
        payrollRecoveryPeriod: disciplinePenalties.payrollRecoveryPeriod,
        payrollAdjustmentId: disciplinePenalties.payrollAdjustmentId,
        payrollProcessed: disciplinePenalties.payrollProcessed,
        status: disciplinePenalties.status,
        createdAt: disciplinePenalties.createdAt,
        updatedAt: disciplinePenalties.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
      })
      .from(disciplinePenalties)
      .leftJoin(disciplineCases, eq(disciplinePenalties.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplinePenalties.employeeId, employees.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplinePenalties.createdAt));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching penalties:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/penalties', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      decisionId,
      actionType = 'CORRECTIVE_ACTION_PLAN',
      actionTitle,
      description,
      effectiveDate = new Date().toISOString().split('T')[0],
      targetCompletionDate,
      isPayrollRecovery = false,
      payrollRecoveryAmount,
      payrollRecoveryPeriod,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!actionTitle || !description) {
      return res.status(400).json({ success: false, error: 'Action title and description are required' });
    }

    const penaltyNumber = await generatePenaltyNumber();

    const inserted = await db
      .insert(disciplinePenalties)
      .values({
        penaltyNumber,
        caseId: cId,
        decisionId: cleanUuid(decisionId),
        employeeId: caseRec[0].employeeId,
        actionType: actionType as any,
        actionTitle: actionTitle.trim(),
        description: description.trim(),
        effectiveDate,
        targetCompletionDate: targetCompletionDate || null,
        approvedByUserId: req.dbUser?.id || null,
        isPayrollRecovery: Boolean(isPayrollRecovery),
        payrollRecoveryAmount: payrollRecoveryAmount ? String(payrollRecoveryAmount) : null,
        payrollRecoveryPeriod: payrollRecoveryPeriod || null,
        payrollProcessed: false,
        status: 'PENDING',
      })
      .returning();

    await recordCaseHistory({
      caseId: cId,
      action: 'PENALTY_OR_ACTION_REGISTERED',
      title: `${actionTitle} (${actionType}) registered`,
      details: isPayrollRecovery
        ? `Includes payroll recovery of ${payrollRecoveryAmount} for period ${payrollRecoveryPeriod || 'current'}`
        : description,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error creating penalty/action:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/penalties/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const pId = cleanUuid(id);
    if (!pId) return res.status(400).json({ success: false, error: 'Invalid penalty ID' });

    const existing = await db.select().from(disciplinePenalties).where(eq(disciplinePenalties.id, pId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Penalty record not found' });

    const { status, completionEvidenceNotes, completionDate = new Date().toISOString().split('T')[0] } = req.body;

    const updated = await db
      .update(disciplinePenalties)
      .set({
        status: status || existing[0].status,
        completionEvidenceNotes: completionEvidenceNotes !== undefined ? completionEvidenceNotes : existing[0].completionEvidenceNotes,
        completionDate: status === 'COMPLETED' ? completionDate : existing[0].completionDate,
        updatedAt: new Date(),
      })
      .where(eq(disciplinePenalties.id, pId))
      .returning();

    await recordCaseHistory({
      caseId: existing[0].caseId,
      action: 'PENALTY_STATUS_UPDATED',
      title: `Corrective action ${existing[0].actionTitle} status: ${status}`,
      details: completionEvidenceNotes || undefined,
      actionByUserId: req.dbUser?.id,
    });

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error updating penalty status:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 10. SUSPENSIONS
// ==========================================

disciplineRouter.get('/suspensions', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, employeeId, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineSuspensions.caseId, cId));
    }
    if (employeeId) {
      const eId = cleanUuid(employeeId);
      if (eId) conditions.push(eq(disciplineSuspensions.employeeId, eId));
    }
    if (status) {
      conditions.push(eq(disciplineSuspensions.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineSuspensions.id,
        suspensionNumber: disciplineSuspensions.suspensionNumber,
        caseId: disciplineSuspensions.caseId,
        employeeId: disciplineSuspensions.employeeId,
        startDate: disciplineSuspensions.startDate,
        endDate: disciplineSuspensions.endDate,
        suspensionType: disciplineSuspensions.suspensionType,
        isPaid: disciplineSuspensions.isPaid,
        paidPercentage: disciplineSuspensions.paidPercentage,
        reason: disciplineSuspensions.reason,
        terms: disciplineSuspensions.terms,
        returnToDutyDate: disciplineSuspensions.returnToDutyDate,
        returnToDutyConfirmed: disciplineSuspensions.returnToDutyConfirmed,
        status: disciplineSuspensions.status,
        createdAt: disciplineSuspensions.createdAt,
        updatedAt: disciplineSuspensions.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
      })
      .from(disciplineSuspensions)
      .leftJoin(disciplineCases, eq(disciplineSuspensions.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplineSuspensions.employeeId, employees.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineSuspensions.startDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching suspensions:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/suspensions', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      startDate,
      endDate,
      suspensionType = 'INVESTIGATIVE',
      isPaid = true,
      paidPercentage = 100,
      reason,
      terms,
    } = req.body;

    const cId = cleanUuid(caseId);
    if (!cId) return res.status(400).json({ success: false, error: 'Valid case ID is required' });

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!startDate || !endDate || !reason) {
      return res.status(400).json({ success: false, error: 'Start date, end date, and reason are required' });
    }

    const suspensionNumber = await generateSuspensionNumber();

    const inserted = await db
      .insert(disciplineSuspensions)
      .values({
        suspensionNumber,
        caseId: cId,
        employeeId: caseRec[0].employeeId,
        startDate,
        endDate,
        suspensionType: suspensionType as any,
        isPaid: Boolean(isPaid),
        paidPercentage: String(paidPercentage),
        reason: reason.trim(),
        terms: terms || null,
        approvedByUserId: req.dbUser?.id || null,
        status: 'ACTIVE',
      })
      .returning();

    await recordCaseHistory({
      caseId: cId,
      action: 'SUSPENSION_ORDERED',
      title: `${suspensionType} suspension (${suspensionNumber}) from ${startDate} to ${endDate}`,
      details: `${isPaid ? `Paid (${paidPercentage}%)` : 'Unpaid'}. Reason: ${reason}`,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error issuing suspension:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 11. APPEALS
// ==========================================

disciplineRouter.get('/appeals', async (req: AuthRequest, res: Response) => {
  try {
    const { caseId, status } = req.query;
    const conditions = [];

    if (caseId) {
      const cId = cleanUuid(caseId);
      if (cId) conditions.push(eq(disciplineAppeals.caseId, cId));
    }
    if (status) {
      conditions.push(eq(disciplineAppeals.status, String(status) as any));
    }

    const rows = await db
      .select({
        id: disciplineAppeals.id,
        appealNumber: disciplineAppeals.appealNumber,
        caseId: disciplineAppeals.caseId,
        decisionId: disciplineAppeals.decisionId,
        employeeId: disciplineAppeals.employeeId,
        appealDate: disciplineAppeals.appealDate,
        grounds: disciplineAppeals.grounds,
        supportingDocumentsJson: disciplineAppeals.supportingDocumentsJson,
        reviewerUserId: disciplineAppeals.reviewerUserId,
        reviewDate: disciplineAppeals.reviewDate,
        appealOutcome: disciplineAppeals.appealOutcome,
        decisionReason: disciplineAppeals.decisionReason,
        modifiedActionDetails: disciplineAppeals.modifiedActionDetails,
        status: disciplineAppeals.status,
        createdAt: disciplineAppeals.createdAt,
        updatedAt: disciplineAppeals.updatedAt,
        caseNumber: disciplineCases.caseNumber,
        employeeName: sql<string>`CONCAT(${employees.firstName}, ' ', ${employees.lastName})`,
        employeeCode: employees.employeeId,
        reviewerName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
      })
      .from(disciplineAppeals)
      .leftJoin(disciplineCases, eq(disciplineAppeals.caseId, disciplineCases.id))
      .leftJoin(employees, eq(disciplineAppeals.employeeId, employees.id))
      .leftJoin(users, eq(disciplineAppeals.reviewerUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(disciplineAppeals.appealDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    console.error('Error fetching appeals:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.post('/appeals', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      decisionId,
      appealDate = new Date().toISOString().split('T')[0],
      grounds,
      supportingDocumentsJson,
    } = req.body;

    const cId = cleanUuid(caseId);
    const dId = cleanUuid(decisionId);
    if (!cId || !dId) {
      return res.status(400).json({ success: false, error: 'Valid case ID and decision ID are required' });
    }

    const caseRec = await db.select().from(disciplineCases).where(eq(disciplineCases.id, cId)).limit(1);
    if (!caseRec.length) return res.status(404).json({ success: false, error: 'Case not found' });

    if (!grounds) {
      return res.status(400).json({ success: false, error: 'Grounds for appeal are required' });
    }

    const appealNumber = await generateAppealNumber();

    const inserted = await db
      .insert(disciplineAppeals)
      .values({
        appealNumber,
        caseId: cId,
        decisionId: dId,
        employeeId: caseRec[0].employeeId,
        appealDate,
        grounds: grounds.trim(),
        supportingDocumentsJson: supportingDocumentsJson ? JSON.stringify(supportingDocumentsJson) : null,
        status: 'SUBMITTED',
      } as any)
      .returning();

    // Advance case stage
    await db.update(disciplineCases).set({
      currentStage: 'APPEAL',
      status: 'APPEAL_PENDING',
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, cId));

    await recordCaseHistory({
      caseId: cId,
      action: 'APPEAL_LODGED',
      title: `Appeal ${appealNumber} lodged by employee`,
      previousStatus: caseRec[0].status,
      newStatus: 'APPEAL_PENDING',
      details: `Grounds: ${grounds}`,
      confidentialityLevel: caseRec[0].confidentialityLevel as any,
      actionByUserId: req.dbUser?.id,
    });

    res.status(201).json({ success: true, data: inserted[0] });
  } catch (err: any) {
    console.error('Error lodging appeal:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

disciplineRouter.put('/appeals/:id/outcome', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const aId = cleanUuid(id);
    if (!aId) return res.status(400).json({ success: false, error: 'Invalid appeal ID' });

    const existing = await db.select().from(disciplineAppeals).where(eq(disciplineAppeals.id, aId)).limit(1);
    if (!existing.length) return res.status(404).json({ success: false, error: 'Appeal not found' });

    const {
      appealOutcome, // UPHOLD, MODIFY, REVERSE, REMAND_FOR_REVIEW
      decisionReason,
      modifiedActionDetails,
      reviewDate = new Date().toISOString().split('T')[0],
      status = 'CLOSED',
    } = req.body;

    if (!appealOutcome || !decisionReason) {
      return res.status(400).json({ success: false, error: 'Appeal outcome and decision reasoning are required' });
    }

    const updated = await db
      .update(disciplineAppeals)
      .set({
        appealOutcome: appealOutcome as any,
        decisionReason: decisionReason.trim(),
        modifiedActionDetails: modifiedActionDetails || null,
        reviewerUserId: req.dbUser?.id || null,
        reviewDate,
        status: status as any,
        updatedAt: new Date(),
      })
      .where(eq(disciplineAppeals.id, aId))
      .returning();

    // If reverse or modify, record in case history
    await recordCaseHistory({
      caseId: existing[0].caseId,
      action: 'APPEAL_DETERMINED',
      title: `Appeal ${existing[0].appealNumber} outcome: ${appealOutcome}`,
      details: `Reason: ${decisionReason}. Modified Actions: ${modifiedActionDetails || 'None'}`,
      actionByUserId: req.dbUser?.id,
    });

    // If appeal upholds or modifies, we close the case
    await db.update(disciplineCases).set({
      currentStage: 'CLOSED',
      status: 'CLOSED',
      closureDate: reviewDate,
      closureReason: `Appeal concluded: ${appealOutcome} - ${decisionReason}`,
      closedByUserId: req.dbUser?.id,
      updatedAt: new Date(),
    }).where(eq(disciplineCases.id, existing[0].caseId));

    res.json({ success: true, data: updated[0] });
  } catch (err: any) {
    console.error('Error recording appeal outcome:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 12. EMPLOYEE 360 DISCIPLINARY HISTORY
// ==========================================

disciplineRouter.get('/employee-history/:employeeId', async (req: AuthRequest, res: Response) => {
  try {
    const { employeeId } = req.params;
    const eId = cleanUuid(employeeId);
    if (!eId) return res.status(400).json({ success: false, error: 'Invalid employee ID' });

    const [
      casesList,
      warningsList,
      noticesList,
      decisionsList,
      suspensionsList,
      appealsList,
    ] = await Promise.all([
      db
        .select({
          id: disciplineCases.id,
          caseNumber: disciplineCases.caseNumber,
          allegedViolation: disciplineCases.allegedViolation,
          incidentDate: disciplineCases.incidentDate,
          priority: disciplineCases.priority,
          currentStage: disciplineCases.currentStage,
          status: disciplineCases.status,
          finalDecision: disciplineCases.finalDecision,
          categoryName: disciplineMisconductCategories.categoryName,
          createdAt: disciplineCases.createdAt,
        })
        .from(disciplineCases)
        .leftJoin(disciplineMisconductCategories, eq(disciplineCases.categoryId, disciplineMisconductCategories.id))
        .where(eq(disciplineCases.employeeId, eId))
        .orderBy(desc(disciplineCases.createdAt)),

      db
        .select({
          id: disciplineWarnings.id,
          warningNumber: disciplineWarnings.warningNumber,
          warningType: disciplineWarnings.warningType,
          warningDate: disciplineWarnings.warningDate,
          effectiveDate: disciplineWarnings.effectiveDate,
          expiryDate: disciplineWarnings.expiryDate,
          reason: disciplineWarnings.reason,
          status: disciplineWarnings.status,
          caseNumber: disciplineCases.caseNumber,
        })
        .from(disciplineWarnings)
        .leftJoin(disciplineCases, eq(disciplineWarnings.caseId, disciplineCases.id))
        .where(eq(disciplineWarnings.employeeId, eId))
        .orderBy(desc(disciplineWarnings.warningDate)),

      db
        .select({
          id: disciplineShowCauseNotices.id,
          noticeNumber: disciplineShowCauseNotices.noticeNumber,
          noticeDate: disciplineShowCauseNotices.noticeDate,
          responseDeadline: disciplineShowCauseNotices.responseDueDate,
          allegationsSummary: disciplineShowCauseNotices.allegations,
          status: disciplineShowCauseNotices.status,
          caseNumber: disciplineCases.caseNumber,
        })
        .from(disciplineShowCauseNotices)
        .leftJoin(disciplineCases, eq(disciplineShowCauseNotices.caseId, disciplineCases.id))
        .where(eq(disciplineShowCauseNotices.employeeId, eId))
        .orderBy(desc(disciplineShowCauseNotices.noticeDate)),

      db
        .select({
          id: disciplineDecisions.id,
          decisionNumber: disciplineDecisions.decisionNumber,
          decisionDate: disciplineDecisions.decisionDate,
          decisionType: disciplineDecisions.decisionType,
          findings: disciplineDecisions.findings,
          prescribedAction: disciplineDecisions.prescribedAction,
          status: disciplineDecisions.status,
          caseNumber: disciplineCases.caseNumber,
        })
        .from(disciplineDecisions)
        .leftJoin(disciplineCases, eq(disciplineDecisions.caseId, disciplineCases.id))
        .where(eq(disciplineCases.employeeId, eId))
        .orderBy(desc(disciplineDecisions.decisionDate)),

      db
        .select({
          id: disciplineSuspensions.id,
          suspensionNumber: disciplineSuspensions.suspensionNumber,
          startDate: disciplineSuspensions.startDate,
          endDate: disciplineSuspensions.endDate,
          suspensionType: disciplineSuspensions.suspensionType,
          isPaid: disciplineSuspensions.isPaid,
          paidPercentage: disciplineSuspensions.paidPercentage,
          reason: disciplineSuspensions.reason,
          status: disciplineSuspensions.status,
          caseNumber: disciplineCases.caseNumber,
        })
        .from(disciplineSuspensions)
        .leftJoin(disciplineCases, eq(disciplineSuspensions.caseId, disciplineCases.id))
        .where(eq(disciplineSuspensions.employeeId, eId))
        .orderBy(desc(disciplineSuspensions.startDate)),

      db
        .select({
          id: disciplineAppeals.id,
          appealNumber: disciplineAppeals.appealNumber,
          appealDate: disciplineAppeals.appealDate,
          grounds: disciplineAppeals.grounds,
          appealOutcome: disciplineAppeals.appealOutcome,
          status: disciplineAppeals.status,
          caseNumber: disciplineCases.caseNumber,
        })
        .from(disciplineAppeals)
        .leftJoin(disciplineCases, eq(disciplineAppeals.caseId, disciplineCases.id))
        .where(eq(disciplineAppeals.employeeId, eId))
        .orderBy(desc(disciplineAppeals.appealDate)),
    ]);

    res.json({
      success: true,
      data: {
        cases: casesList,
        warnings: warningsList,
        notices: noticesList,
        decisions: decisionsList,
        suspensions: suspensionsList,
        appeals: appealsList,
      },
    });
  } catch (err: any) {
    console.error('Error fetching employee disciplinary history:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 13. DASHBOARD STATS
// ==========================================

disciplineRouter.get('/dashboard-stats', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;
    const cond = companyId ? eq(disciplineCases.companyId, cleanUuid(companyId) as string) : undefined;

    const [cases, warnings, appeals] = await Promise.all([
      db.select({
        id: disciplineCases.id,
        status: disciplineCases.status,
        currentStage: disciplineCases.currentStage,
        priority: disciplineCases.priority,
        severity: disciplineMisconductCategories.severity,
      })
      .from(disciplineCases)
      .leftJoin(disciplineMisconductCategories, eq(disciplineCases.categoryId, disciplineMisconductCategories.id))
      .where(cond),

      db.select({
        id: disciplineWarnings.id,
        status: disciplineWarnings.status,
      }).from(disciplineWarnings),

      db.select({
        id: disciplineAppeals.id,
        status: disciplineAppeals.status,
      }).from(disciplineAppeals),
    ]);

    const stats = {
      totalCases: cases.length,
      activeCases: cases.filter(c => c.status !== 'CLOSED' && c.status !== 'WITHDRAWN' && c.status !== 'CANCELLED').length,
      pendingReviews: cases.filter(c => c.currentStage === 'CASE_INITIATION' || c.status === 'REPORTED').length,
      pendingShowCause: cases.filter(c => c.currentStage === 'SHOW_CAUSE' || c.status === 'SHOW_CAUSE_PENDING').length,
      pendingInvestigations: cases.filter(c => c.currentStage === 'INVESTIGATION' || c.status === 'INVESTIGATION').length,
      pendingHearings: cases.filter(c => c.currentStage === 'HEARING' || c.status === 'HEARING_PENDING').length,
      pendingDecisions: cases.filter(c => c.currentStage === 'DECISION' || c.status === 'DECISION_PENDING').length,
      activeWarnings: warnings.filter(w => w.status === 'ACTIVE').length,
      activeAppeals: appeals.filter(a => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW').length,
      closedThisQuarter: cases.filter(c => c.status === 'CLOSED').length,
      byPriority: {
        CRITICAL: cases.filter(c => c.priority === 'CRITICAL').length,
        HIGH: cases.filter(c => c.priority === 'HIGH').length,
        MEDIUM: cases.filter(c => c.priority === 'MEDIUM').length,
        LOW: cases.filter(c => c.priority === 'LOW').length,
      },
      byStage: {
        CASE_INITIATION: cases.filter(c => c.currentStage === 'CASE_INITIATION').length,
        INITIAL_REVIEW: cases.filter(c => c.currentStage === 'INITIAL_REVIEW').length,
        INVESTIGATION: cases.filter(c => c.currentStage === 'INVESTIGATION').length,
        SHOW_CAUSE: cases.filter(c => c.currentStage === 'SHOW_CAUSE').length,
        HEARING: cases.filter(c => c.currentStage === 'HEARING').length,
        DECISION: cases.filter(c => c.currentStage === 'DECISION').length,
        WARNING_ISSUED: cases.filter(c => c.currentStage === 'WARNING_ISSUED').length,
        PENALTY_ENFORCED: cases.filter(c => c.currentStage === 'PENALTY_ENFORCED').length,
        APPEAL: cases.filter(c => c.currentStage === 'APPEAL').length,
        CLOSED: cases.filter(c => c.currentStage === 'CLOSED').length,
      },
      bySeverity: {
        GROSS_MISCONDUCT: cases.filter(c => c.severity === 'GROSS_MISCONDUCT').length,
        MAJOR: cases.filter(c => c.severity === 'MAJOR').length,
        MODERATE: cases.filter(c => c.severity === 'MODERATE').length,
        MINOR: cases.filter(c => c.severity === 'MINOR').length,
      },
    };

    res.json({ success: true, data: stats });
  } catch (err: any) {
    console.error('Error fetching dashboard stats:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 14. SEED RICH DEMO DISCIPLINARY DATA
// ==========================================

disciplineRouter.post('/seed-demo', async (_req, res: Response) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    // Check if any cases already exist
    const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(disciplineCases);
    if ((countRes[0]?.count || 0) > 0) {
      return res.json({ success: true, message: 'Disciplinary cases already exist in database' });
    }

    // Get active company, active employees and users
    const empRows = await db
      .select({
        id: employees.id,
        firstName: employees.firstName,
        lastName: employees.lastName,
        employeeId: employees.employeeId,
      })
      .from(employees)
      .limit(6);

    if (empRows.length < 2) {
      return res.status(400).json({ success: false, error: 'Need at least 2 employees to seed demo cases' });
    }

    const companyRow = await db.select({ id: companies.id }).from(companies).limit(1);
    const compId = companyRow[0]?.id;
    if (!compId) {
      return res.status(400).json({ success: false, error: 'No company found' });
    }

    const userRow = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).limit(1);
    const uId = userRow[0]?.id;

    const cats = await db.select().from(disciplineMisconductCategories);
    const catMap = new Map(cats.map(c => [c.categoryCode, c.id]));

    // 1. Case 1: Insubordination & Refusal to Comply -> Stage: SHOW_CAUSE
    const case1Id = (
      await db.insert(disciplineCases).values({
        caseNumber: 'DSC-2026-0001',
        companyId: compId,
        employeeId: empRows[0].id,
        sourceType: 'SUPERVISOR',
        categoryId: catMap.get('MISC-COND-INSUB') || null,
        allegedViolation: 'Willful Refusal to Carry Out Shift Overtime Orders and Department Mandate',
        incidentDate: '2026-10-18',
        reportedDate: '2026-10-19',
        incidentLocation: 'Production Line 2 - Main Plant',
        description: 'Employee blatantly refused supervisor instruction to attend scheduled high-priority client batch run, using inappropriate language in front of line workers.',
        priority: 'HIGH',
        confidentialityLevel: 'CONFIDENTIAL',
        assignedHrUserId: uId,
        status: 'SHOW_CAUSE_PENDING',
        currentStage: 'SHOW_CAUSE',
      }).returning()
    )[0].id;

    // Issue Show Cause Notice for Case 1
    const scn1Id = (
      await db.insert(disciplineShowCauseNotices).values({
        noticeNumber: 'SCN-2026-0001',
        caseId: case1Id,
        employeeId: empRows[0].id,
        noticeDate: '2026-10-20',
        responseDueDate: '2026-10-27',
        subject: 'Show Cause: Refusal of lawful supervisory instruction',
        allegations: 'Refusal of lawful supervisory instruction and disruptive behavior on production floor',
        factsReliedUpon: 'On 18-Oct-2026 at approximately 16:30 hours, when instructed by Shift Incharge to supervise emergency packaging run, you refused and walked out.',
        requiredResponseNotes: 'Please submit your written response directly through the HRMS portal or in hand to HR Department within 7 days.',
        issuedByUserId: uId!,
        deliveryMethod: 'PORTAL',
        acknowledgedByEmployee: true,
        acknowledgementDate: '2026-10-21',
        status: 'ACKNOWLEDGED',
      } as any).returning()
    )[0].id;

    // Record Employee Response for Case 1
    await db.insert(disciplineResponses).values({
      responseNumber: 'RSP-2026-0001',
      caseId: case1Id,
      noticeId: scn1Id,
      employeeId: empRows[0].id,
      responseDate: '2026-10-24',
      responseText: 'I apologize for the misunderstanding. I had already completed my scheduled 9 hours of duty and had informed morning supervisor regarding my urgent family medical appointment. I did not mean disrespect to the shift incharge.',
      submittedBy: 'EMPLOYEE',
      status: 'UNDER_REVIEW',
    });

    // 2. Case 2: Workplace Altercation -> Stage: INVESTIGATION
    const case2Id = (
      await db.insert(disciplineCases).values({
        caseNumber: 'DSC-2026-0002',
        companyId: compId,
        employeeId: empRows[1].id,
        sourceType: 'SECURITY',
        categoryId: catMap.get('MISC-COND-VIOL') || null,
        allegedViolation: 'Physical Altercation and Verbal Threat in Staff Cafeteria',
        incidentDate: '2026-10-22',
        reportedDate: '2026-10-22',
        incidentLocation: 'Central Cafeteria Block B',
        description: 'Security incident report received regarding heated confrontation between logistics driver and warehouse handler resulting in scuffle and broken furniture.',
        priority: 'CRITICAL',
        confidentialityLevel: 'HIGHLY_CONFIDENTIAL',
        assignedHrUserId: uId,
        assignedInvestigatorUserId: uId,
        status: 'INVESTIGATION',
        currentStage: 'INVESTIGATION',
      }).returning()
    )[0].id;

    const inv2Id = (
      await db.insert(disciplineInvestigations).values({
        investigationNumber: 'DINV-2026-0001',
        caseId: case2Id,
        investigatorUserId: uId!,
        startDate: '2026-10-23',
        expectedCompletionDate: '2026-11-05',
        allegations: 'Physical altercation in cafeteria resulting in breach of peace and company property damage',
        issuesToDetermine: '1. Who initiated the physical confrontation? 2. Was there self-defense? 3. Extent of damage and safety risk.',
        evidenceSummary: 'CCTV footage recovered from Cafeteria Camera #3. Security logbook verified.',
        witnessesSummary: 'Two cafeteria staff members and one warehouse supervisor interviewed.',
        status: 'IN_PROGRESS',
      }).returning()
    )[0].id;

    // Add an interview
    await db.insert(disciplineInvestigationInterviews).values({
      investigationId: inv2Id,
      interviewDate: '2026-10-24',
      interviewTime: '11:30 AM',
      location: 'HR Inquiry Room 1',
      intervieweeType: 'EMPLOYEE',
      intervieweeEmployeeId: empRows[1].id,
      intervieweeName: `${empRows[1].firstName} ${empRows[1].lastName}`,
      interviewerUserId: uId!,
      statementNotes: 'Employee stated that coworker provoked him by using unparliamentary language regarding his family. Acknowledged he lost temper and pushed the coworker.',
      confidentialityLevel: 'HIGHLY_CONFIDENTIAL',
    });

    // 3. Case 3: Attendance Violation & Habitual Tardiness -> Stage: WARNING_ISSUED
    const emp3 = empRows[2] || empRows[0];
    const case3Id = (
      await db.insert(disciplineCases).values({
        caseNumber: 'DSC-2026-0003',
        companyId: compId,
        employeeId: emp3.id,
        sourceType: 'ATTENDANCE',
        categoryId: catMap.get('MISC-ATTN-LATE') || null,
        allegedViolation: 'Chronic Tardiness Exceeding 12 Occurrences in 30 Days',
        incidentDate: '2026-10-10',
        reportedDate: '2026-10-11',
        incidentLocation: 'Head Office - Accounts Dept',
        description: 'Biometric time ledger shows 14 instances of late arrival exceeding 45 minutes in September and October 2026 despite verbal warnings from Line Manager.',
        priority: 'MEDIUM',
        confidentialityLevel: 'NORMAL',
        assignedHrUserId: uId,
        status: 'DECISION_ISSUED',
        currentStage: 'WARNING_ISSUED',
        finalDecision: 'WARNING',
      }).returning()
    )[0].id;

    const dec3Id = (
      await db.insert(disciplineDecisions).values({
        decisionNumber: 'DCD-2026-0001',
        caseId: case3Id,
        decisionDate: '2026-10-25',
        decisionMakerUserId: uId!,
        allegationsEstablished: 'Repeated non-compliance with scheduled working hours established through biometric logs',
        findings: 'Employee admitted tardiness due to commute delays. Previous informal counselling did not yield expected punctuality improvement.',
        decisionType: 'WARNING',
        reasoning: 'Under company attendance policy clause 4.2, exceeding 3 late days monthly warrants progressive formal disciplinary action.',
        prescribedAction: 'Issuance of Formal Written Warning with 6 months observation validity.',
        effectiveDate: '2026-10-25',
        durationMonths: 6,
        appealAllowed: true,
        appealDeadlineDate: '2026-11-09',
        status: 'ISSUED',
      }).returning()
    )[0].id;

    await db.insert(disciplineWarnings).values({
      warningNumber: 'WRN-2026-0001',
      caseId: case3Id,
      decisionId: dec3Id,
      employeeId: emp3.id,
      warningType: 'WRITTEN_WARNING',
      warningDate: '2026-10-25',
      effectiveDate: '2026-10-25',
      validityMonths: 6,
      expiryDate: '2027-04-25',
      reason: 'Habitual late arrival exceeding company punctuality policy thresholds',
      issuedByUserId: uId!,
      employeeAcknowledged: true,
      acknowledgementDate: '2026-10-26',
      status: 'ACTIVE',
    });

    // 4. Case 4: Property Damage & Negligence -> Stage: PENALTY_ENFORCED (Recovery)
    const emp4 = empRows[3] || empRows[1];
    const case4Id = (
      await db.insert(disciplineCases).values({
        caseNumber: 'DSC-2026-0004',
        companyId: compId,
        employeeId: emp4.id,
        sourceType: 'SAFETY',
        categoryId: catMap.get('MISC-PROP-DMG') || null,
        allegedViolation: 'Negligent Forklift Operation Resulting in Warehouse Rack Damage',
        incidentDate: '2026-10-05',
        reportedDate: '2026-10-06',
        incidentLocation: 'Warehouse Bay 4',
        description: 'Employee operated forklift at unsafe speed, clipping upright shelf column and damaging three pallets of packaging stock.',
        priority: 'HIGH',
        confidentialityLevel: 'CONFIDENTIAL',
        assignedHrUserId: uId,
        status: 'DECISION_ISSUED',
        currentStage: 'PENALTY_ENFORCED',
        finalDecision: 'PENALTY',
      }).returning()
    )[0].id;

    const dec4Id = (
      await db.insert(disciplineDecisions).values({
        decisionNumber: 'DCD-2026-0002',
        caseId: case4Id,
        decisionDate: '2026-10-15',
        decisionMakerUserId: uId!,
        allegationsEstablished: 'Gross negligence in operating heavy machinery without maintaining prescribed speed limit',
        findings: 'Equipment assessment confirmed speed limiter was bypassed. Forklift operator certification expired 2 months ago.',
        decisionType: 'PENALTY',
        reasoning: 'Direct safety violation causing financial loss of PKR 45,000 in damaged materials.',
        prescribedAction: 'Corrective action training + nominal restitution recovery of PKR 15,000 over 3 payroll cycles.',
        effectiveDate: '2026-10-15',
        durationMonths: 3,
        appealAllowed: true,
        status: 'ISSUED',
      }).returning()
    )[0].id;

    await db.insert(disciplinePenalties).values({
      penaltyNumber: 'PEN-2026-0001',
      caseId: case4Id,
      decisionId: dec4Id,
      employeeId: emp4.id,
      actionType: 'RECOVERY',
      actionTitle: 'Restitution Recovery for Forklift Rack Damage',
      description: 'Deduction of PKR 5,000 per month for 3 consecutive payroll months towards partial material cost recovery.',
      effectiveDate: '2026-10-15',
      targetCompletionDate: '2027-01-15',
      isPayrollRecovery: true,
      payrollRecoveryAmount: '15000.00',
      payrollRecoveryPeriod: 'NOV-2026, DEC-2026, JAN-2027',
      status: 'APPROVED',
    });

    // 5. Case 5: Breach of Confidentiality -> Stage: APPEAL
    const emp5 = empRows[4] || empRows[0];
    const case5Id = (
      await db.insert(disciplineCases).values({
        caseNumber: 'DSC-2026-0005',
        companyId: compId,
        employeeId: emp5.id,
        sourceType: 'MANAGEMENT',
        categoryId: catMap.get('MISC-INT-BREACH') || null,
        allegedViolation: 'Unauthorized Transmission of Client Rate Cards to External Email',
        incidentDate: '2026-09-28',
        reportedDate: '2026-09-29',
        incidentLocation: 'Corporate Commercial Wing',
        description: 'DLP alert detected export of internal rate matrix and client commercial contracts to external personal webmail address.',
        priority: 'CRITICAL',
        confidentialityLevel: 'RESTRICTED',
        assignedHrUserId: uId,
        status: 'APPEAL_PENDING',
        currentStage: 'APPEAL',
        finalDecision: 'FINAL_WARNING',
      }).returning()
    )[0].id;

    const dec5Id = (
      await db.insert(disciplineDecisions).values({
        decisionNumber: 'DCD-2026-0003',
        caseId: case5Id,
        decisionDate: '2026-10-12',
        decisionMakerUserId: uId!,
        allegationsEstablished: 'Security policy violation regarding transmission of confidential commercial files to personal email',
        findings: 'Employee admitted sending files home to complete proposal during weekend without malicious intent to share with competitors.',
        decisionType: 'FINAL_WARNING',
        reasoning: 'Breach of strict NDAs and cybersecurity policy warrants Final Written Warning.',
        prescribedAction: 'Final Written Warning with 12 months validity.',
        effectiveDate: '2026-10-12',
        durationMonths: 12,
        appealAllowed: true,
        appealDeadlineDate: '2026-10-27',
        status: 'ISSUED',
      }).returning()
    )[0].id;

    await db.insert(disciplineAppeals).values({
      appealNumber: 'APL-2026-0001',
      caseId: case5Id,
      decisionId: dec5Id,
      employeeId: emp5.id,
      appealDate: '2026-10-20',
      grounds: 'Employee appeals that the Final Written Warning is disproportionately severe given 6 years of spotless service and express proof that files were never forwarded to any third party.',
      status: 'UNDER_REVIEW',
    });

    res.json({
      success: true,
      message: 'Successfully seeded 5 realistic Phase 14 Disciplinary cases across diverse stages and workflows',
    });
  } catch (err: any) {
    console.error('Error seeding demo disciplinary data:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});
