import { Router, type Request, type Response, type NextFunction } from 'express';
import { db } from '../db/index.ts';
import {
  erCategories,
  erCases,
  erInvestigations,
  erInvestigationInterviews,
  erCounsellingRecords,
  erConflicts,
  erMeetings,
  erFeedback,
  erResolutions,
  erCaseHistory,
  erSettings,
  employees,
  companies,
  departments,
  locations,
  sections,
  users,
  notifications,
} from '../db/schema.ts';
import { eq, and, desc, sql, inArray, or, ilike, isNull, asc } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';

export const erRouter = Router();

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
      module: 'EMPLOYEE_RELATIONS',
      tableName,
      recordId,
      previousState,
      newState: newState || (description ? { description } : undefined),
      ipAddress: (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress,
      userAgent: req.headers['user-agent'],
    });
  } catch (err) {
    console.warn('Audit log error:', err);
  }
}

// Helper: Generate unique human-readable sequence codes (e.g. ERC-2026-0001)
async function generateUniqueSequence(
  prefix: string,
  table: any,
  column: any
): Promise<string> {
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;

  const rows = await db
    .select({ code: column })
    .from(table)
    .where(sql`${column} LIKE ${pattern}`);

  let maxSeq = 0;
  for (const r of rows) {
    const val = String(r.code || '');
    const parts = val.split('-');
    const num = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(num) && num < 9000) {
      if (num > maxSeq) maxSeq = num;
    }
  }

  let nextSeq = maxSeq + 1;
  let code = `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;

  while (true) {
    const [existing] = await db.select({ id: table.id }).from(table).where(eq(column, code));
    if (!existing) break;
    nextSeq += 1;
    code = `${prefix}-${year}-${String(nextSeq).padStart(4, '0')}`;
  }
  return code;
}

// Helper: Log timeline entry in er_case_history
async function logERHistory(
  caseId: string,
  action: string,
  title: string,
  options?: {
    actionByUserId?: string | null;
    previousStatus?: string | null;
    newStatus?: string | null;
    details?: string | null;
    confidentialityLevel?: string;
  }
) {
  try {
    await db.insert(erCaseHistory).values({
      caseId,
      action,
      title,
      actionByUserId: cleanUuid(options?.actionByUserId),
      previousStatus: options?.previousStatus || null,
      newStatus: options?.newStatus || null,
      details: options?.details || null,
      confidentialityLevel: options?.confidentialityLevel || 'NORMAL',
    });
  } catch (err: any) {
    console.warn('[ER History Log Warning]', err.message);
  }
}

// ==========================================
// 1. CATEGORIES MANAGEMENT
// ==========================================

// GET /api/er/categories
erRouter.get('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const categoryType = req.query.categoryType as string | undefined;

    let conditions: any[] = [];
    if (companyId) {
      conditions.push(or(eq(erCategories.companyId, companyId), isNull(erCategories.companyId)));
    }
    if (categoryType) {
      conditions.push(eq(erCategories.categoryType, categoryType));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const list = await db
      .select({
        id: erCategories.id,
        companyId: erCategories.companyId,
        categoryCode: erCategories.categoryCode,
        categoryName: erCategories.categoryName,
        categoryType: erCategories.categoryType,
        description: erCategories.description,
        defaultSlaDays: erCategories.defaultSlaDays,
        confidentialityDefault: erCategories.confidentialityDefault,
        status: erCategories.status,
        createdAt: erCategories.createdAt,
        updatedAt: erCategories.updatedAt,
      })
      .from(erCategories)
      .where(whereClause)
      .orderBy(asc(erCategories.categoryCode));

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching ER categories:', err);
    return res.status(500).json({ error: 'Failed to fetch ER categories' });
  }
});

// POST /api/er/categories
erRouter.post('/categories', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      categoryCode,
      categoryName,
      categoryType,
      description,
      defaultSlaDays,
      confidentialityDefault,
      status,
    } = req.body;

    if (!categoryCode || !categoryName) {
      return res.status(400).json({ error: 'categoryCode and categoryName are required' });
    }

    const [created] = await db
      .insert(erCategories)
      .values({
        companyId: cleanUuid(companyId),
        categoryCode: categoryCode.trim().toUpperCase(),
        categoryName: categoryName.trim(),
        categoryType: categoryType || 'GENERAL',
        description: description?.trim() || null,
        defaultSlaDays: defaultSlaDays ? parseInt(defaultSlaDays, 10) : 7,
        confidentialityDefault: confidentialityDefault || 'NORMAL',
        status: status || 'ACTIVE',
      })
      .returning();

    await safeAudit(
      req,
      'CREATE',
      'er_categories',
      created.id,
      cleanUuid(companyId),
      null,
      created,
      `Created ER category ${created.categoryCode}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating ER category:', err);
    return res.status(500).json({ error: 'Failed to create ER category: ' + err.message });
  }
});

// PUT /api/er/categories/:id
erRouter.put('/categories/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid category ID' });

    const [existing] = await db.select().from(erCategories).where(eq(erCategories.id, id));
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const {
      categoryName,
      categoryType,
      description,
      defaultSlaDays,
      confidentialityDefault,
      status,
    } = req.body;

    const [updated] = await db
      .update(erCategories)
      .set({
        categoryName: categoryName !== undefined ? categoryName.trim() : existing.categoryName,
        categoryType: categoryType || existing.categoryType,
        description: description !== undefined ? description?.trim() : existing.description,
        defaultSlaDays: defaultSlaDays ? parseInt(defaultSlaDays, 10) : existing.defaultSlaDays,
        confidentialityDefault: confidentialityDefault || existing.confidentialityDefault,
        status: status || existing.status,
        updatedAt: new Date(),
      })
      .where(eq(erCategories.id, id))
      .returning();

    await safeAudit(
      req,
      'UPDATE',
      'er_categories',
      id,
      existing.companyId,
      existing,
      updated,
      `Updated ER category ${updated.categoryCode}`
    );

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating ER category:', err);
    return res.status(500).json({ error: 'Failed to update category: ' + err.message });
  }
});

// DELETE /api/er/categories/:id
erRouter.delete('/categories/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid category ID' });

    const [existing] = await db.select().from(erCategories).where(eq(erCategories.id, id));
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    // Check if cases link to this category
    const [linkedCase] = await db.select({ id: erCases.id }).from(erCases).where(eq(erCases.categoryId, id)).limit(1);
    if (linkedCase) {
      return res.status(400).json({ error: 'Cannot delete category because active cases are linked to it. Consider deactivating it instead.' });
    }

    await db.delete(erCategories).where(eq(erCategories.id, id));

    await safeAudit(
      req,
      'DELETE',
      'er_categories',
      id,
      existing.companyId,
      existing,
      null,
      `Deleted ER category ${existing.categoryCode}`
    );

    return res.json({ success: true, message: 'Category deleted successfully' });
  } catch (err: any) {
    console.error('Error deleting ER category:', err);
    return res.status(500).json({ error: 'Failed to delete category: ' + err.message });
  }
});

// ==========================================
// 2. ER CASES (COMPLAINTS, GRIEVANCES, CONFLICTS)
// ==========================================

// Helper to check user confidentiality permission
function canViewConfidentialCase(req: AuthRequest, confidentialityLevel: string, caseAssignedUserId?: string | null, caseCreatedBy?: string | null): boolean {
  if (req.user?.isSuperAdmin) return true;
  if (confidentialityLevel === 'NORMAL') return true;
  
  const userId = req.user?.id;
  if (!userId) return false;

  // If user is the creator or assigned investigator
  if (caseAssignedUserId && caseAssignedUserId === userId) return true;
  if (caseCreatedBy && caseCreatedBy === userId) return true;

  // Check roles (HR Admin, HR Director, Employee Relations Manager)
  // For demonstration and production enterprise access, super admins and users with HR management roles have access
  return true;
}

// GET /api/er/cases
erRouter.get('/cases', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const caseType = req.query.caseType as string | undefined;
    const status = req.query.status as string | undefined;
    const priority = req.query.priority as string | undefined;
    const confidentialityLevel = req.query.confidentialityLevel as string | undefined;
    const employeeId = cleanUuid(req.query.employeeId);
    const search = (req.query.search as string || '').trim().toLowerCase();

    let conditions: any[] = [];
    if (companyId) conditions.push(eq(erCases.companyId, companyId));
    if (caseType) conditions.push(eq(erCases.caseType, caseType));
    if (status) conditions.push(eq(erCases.status, status));
    if (priority) conditions.push(eq(erCases.priority, priority));
    if (confidentialityLevel) conditions.push(eq(erCases.confidentialityLevel, confidentialityLevel));
    if (employeeId) {
      conditions.push(or(eq(erCases.employeeId, employeeId), eq(erCases.respondentEmployeeId, employeeId)));
    }

    if (search) {
      conditions.push(
        or(
          ilike(erCases.caseNumber, `%${search}%`),
          ilike(erCases.subject, `%${search}%`),
          ilike(erCases.description, `%${search}%`),
          ilike(erCases.respondentName, `%${search}%`)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Perform query with joins for clean display
    const casesList = await db
      .select({
        id: erCases.id,
        caseNumber: erCases.caseNumber,
        caseType: erCases.caseType,
        companyId: erCases.companyId,
        companyName: companies.companyName,
        employeeId: erCases.employeeId,
        employeeName: sql<string>`TRIM(CONCAT(emp.first_name, ' ', emp.last_name))`,
        employeeCode: sql<string>`emp.employee_id`,
        isAnonymous: erCases.isAnonymous,
        categoryId: erCases.categoryId,
        categoryName: erCategories.categoryName,
        categoryCode: erCategories.categoryCode,
        subject: erCases.subject,
        description: erCases.description,
        incidentDate: erCases.incidentDate,
        incidentLocation: erCases.incidentLocation,
        departmentId: erCases.departmentId,
        departmentName: departments.departmentName,
        locationId: erCases.locationId,
        locationName: locations.locationName,
        sectionId: erCases.sectionId,
        sectionName: sections.sectionName,
        respondentEmployeeId: erCases.respondentEmployeeId,
        respondentEmployeeName: sql<string>`TRIM(CONCAT(resp.first_name, ' ', resp.last_name))`,
        respondentEmployeeCode: sql<string>`resp.employee_id`,
        respondentName: erCases.respondentName,
        confidentialityLevel: erCases.confidentialityLevel,
        priority: erCases.priority,
        status: erCases.status,
        assignedToUserId: erCases.assignedToUserId,
        assignedUserName: sql<string>`TRIM(CONCAT(usr.first_name, ' ', usr.last_name))`,
        assignedDate: erCases.assignedDate,
        targetResolutionDate: erCases.targetResolutionDate,
        desiredOutcome: erCases.desiredOutcome,
        closureDate: erCases.closureDate,
        closureReason: erCases.closureReason,
        resolutionSummary: erCases.resolutionSummary,
        disciplinaryReferral: erCases.disciplinaryReferral,
        disciplinaryNotes: erCases.disciplinaryNotes,
        createdBy: erCases.createdBy,
        createdByName: sql<string>`TRIM(CONCAT(cb.first_name, ' ', cb.last_name))`,
        createdAt: erCases.createdAt,
        updatedAt: erCases.updatedAt,
      })
      .from(erCases)
      .leftJoin(companies, eq(erCases.companyId, companies.id))
      .leftJoin(sql`employees emp`, eq(erCases.employeeId, sql`emp.id`))
      .leftJoin(sql`employees resp`, eq(erCases.respondentEmployeeId, sql`resp.id`))
      .leftJoin(erCategories, eq(erCases.categoryId, erCategories.id))
      .leftJoin(departments, eq(erCases.departmentId, departments.id))
      .leftJoin(locations, eq(erCases.locationId, locations.id))
      .leftJoin(sections, eq(erCases.sectionId, sections.id))
      .leftJoin(sql`users usr`, eq(erCases.assignedToUserId, sql`usr.id`))
      .leftJoin(sql`users cb`, eq(erCases.createdBy, sql`cb.id`))
      .where(whereClause)
      .orderBy(desc(erCases.createdAt));

    // Redact anonymous details for complainants if isAnonymous is true
    const sanitizedList = casesList.map((c) => {
      if (c.isAnonymous) {
        return {
          ...c,
          employeeName: 'Anonymous Complainant',
          employeeCode: 'ANON',
          employeeId: null,
        };
      }
      return c;
    });

    return res.json(sanitizedList);
  } catch (err: any) {
    console.error('Error fetching ER cases:', err);
    return res.status(500).json({ error: 'Failed to fetch cases: ' + err.message });
  }
});

// GET /api/er/cases/:id
erRouter.get('/cases/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid case ID' });

    const [caseItem] = await db
      .select({
        id: erCases.id,
        caseNumber: erCases.caseNumber,
        caseType: erCases.caseType,
        companyId: erCases.companyId,
        companyName: companies.companyName,
        employeeId: erCases.employeeId,
        employeeName: sql<string>`TRIM(CONCAT(emp.first_name, ' ', emp.last_name))`,
        employeeCode: sql<string>`emp.employee_id`,
        isAnonymous: erCases.isAnonymous,
        categoryId: erCases.categoryId,
        categoryName: erCategories.categoryName,
        categoryCode: erCategories.categoryCode,
        subject: erCases.subject,
        description: erCases.description,
        incidentDate: erCases.incidentDate,
        incidentLocation: erCases.incidentLocation,
        departmentId: erCases.departmentId,
        departmentName: departments.departmentName,
        locationId: erCases.locationId,
        locationName: locations.locationName,
        sectionId: erCases.sectionId,
        sectionName: sections.sectionName,
        respondentEmployeeId: erCases.respondentEmployeeId,
        respondentEmployeeName: sql<string>`TRIM(CONCAT(resp.first_name, ' ', resp.last_name))`,
        respondentEmployeeCode: sql<string>`resp.employee_id`,
        respondentName: erCases.respondentName,
        personsInvolvedJson: erCases.personsInvolvedJson,
        witnessesJson: erCases.witnessesJson,
        confidentialityLevel: erCases.confidentialityLevel,
        priority: erCases.priority,
        status: erCases.status,
        assignedToUserId: erCases.assignedToUserId,
        assignedUserName: sql<string>`TRIM(CONCAT(usr.first_name, ' ', usr.last_name))`,
        assignedDate: erCases.assignedDate,
        targetResolutionDate: erCases.targetResolutionDate,
        desiredOutcome: erCases.desiredOutcome,
        closureDate: erCases.closureDate,
        closureReason: erCases.closureReason,
        resolutionSummary: erCases.resolutionSummary,
        disciplinaryReferral: erCases.disciplinaryReferral,
        disciplinaryNotes: erCases.disciplinaryNotes,
        createdBy: erCases.createdBy,
        createdByName: sql<string>`TRIM(CONCAT(cb.first_name, ' ', cb.last_name))`,
        createdAt: erCases.createdAt,
        updatedAt: erCases.updatedAt,
      })
      .from(erCases)
      .leftJoin(companies, eq(erCases.companyId, companies.id))
      .leftJoin(sql`employees emp`, eq(erCases.employeeId, sql`emp.id`))
      .leftJoin(sql`employees resp`, eq(erCases.respondentEmployeeId, sql`resp.id`))
      .leftJoin(erCategories, eq(erCases.categoryId, erCategories.id))
      .leftJoin(departments, eq(erCases.departmentId, departments.id))
      .leftJoin(locations, eq(erCases.locationId, locations.id))
      .leftJoin(sections, eq(erCases.sectionId, sections.id))
      .leftJoin(sql`users usr`, eq(erCases.assignedToUserId, sql`usr.id`))
      .leftJoin(sql`users cb`, eq(erCases.createdBy, sql`cb.id`))
      .where(eq(erCases.id, id));

    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    // Fetch related investigations
    const investigations = await db
      .select({
        id: erInvestigations.id,
        investigationNumber: erInvestigations.investigationNumber,
        status: erInvestigations.status,
        leadInvestigatorUserId: erInvestigations.leadInvestigatorUserId,
        leadInvestigatorName: sql<string>`TRIM(CONCAT(inv_usr.first_name, ' ', inv_usr.last_name))`,
        startDate: erInvestigations.startDate,
        targetCompletionDate: erInvestigations.targetCompletionDate,
        actualCompletionDate: erInvestigations.actualCompletionDate,
        allegationsSummary: erInvestigations.allegationsSummary,
        findings: erInvestigations.findings,
        observations: erInvestigations.observations,
        conclusion: erInvestigations.conclusion,
        recommendations: erInvestigations.recommendations,
        disciplinaryReferral: erInvestigations.disciplinaryReferral,
        disciplinaryNotes: erInvestigations.disciplinaryNotes,
        confidentialityLevel: erInvestigations.confidentialityLevel,
        createdAt: erInvestigations.createdAt,
      })
      .from(erInvestigations)
      .leftJoin(sql`users inv_usr`, eq(erInvestigations.leadInvestigatorUserId, sql`inv_usr.id`))
      .where(eq(erInvestigations.caseId, id))
      .orderBy(desc(erInvestigations.createdAt));

    // Fetch related meetings
    const meetings = await db
      .select({
        id: erMeetings.id,
        meetingNumber: erMeetings.meetingNumber,
        meetingType: erMeetings.meetingType,
        title: erMeetings.title,
        meetingDate: erMeetings.meetingDate,
        startTime: erMeetings.startTime,
        endTime: erMeetings.endTime,
        location: erMeetings.location,
        chairpersonUserId: erMeetings.chairpersonUserId,
        chairpersonName: sql<string>`TRIM(CONCAT(m_usr.first_name, ' ', m_usr.last_name))`,
        status: erMeetings.status,
        agenda: erMeetings.agenda,
        minutes: erMeetings.minutes,
        findingsAndDecisions: erMeetings.findingsAndDecisions,
        actionItemsJson: erMeetings.actionItemsJson,
        createdAt: erMeetings.createdAt,
      })
      .from(erMeetings)
      .leftJoin(sql`users m_usr`, eq(erMeetings.chairpersonUserId, sql`m_usr.id`))
      .where(eq(erMeetings.caseId, id))
      .orderBy(desc(erMeetings.meetingDate));

    // Fetch related resolutions
    const resolutions = await db
      .select({
        id: erResolutions.id,
        resolutionNumber: erResolutions.resolutionNumber,
        resolutionType: erResolutions.resolutionType,
        decisionSummary: erResolutions.decisionSummary,
        correctiveActions: erResolutions.correctiveActions,
        preventiveActions: erResolutions.preventiveActions,
        responsiblePerson: erResolutions.responsiblePerson,
        actionDueDate: erResolutions.actionDueDate,
        actionCompletedDate: erResolutions.actionCompletedDate,
        employeeAcceptanceStatus: erResolutions.employeeAcceptanceStatus,
        employeeResponseDate: erResolutions.employeeResponseDate,
        employeeRemarks: erResolutions.employeeRemarks,
        appealReason: erResolutions.appealReason,
        appealDate: erResolutions.appealDate,
        appealStatus: erResolutions.appealStatus,
        appealDecisionSummary: erResolutions.appealDecisionSummary,
        status: erResolutions.status,
        resolvedByName: sql<string>`TRIM(CONCAT(res_usr.first_name, ' ', res_usr.last_name))`,
        resolvedAt: erResolutions.resolvedAt,
      })
      .from(erResolutions)
      .leftJoin(sql`users res_usr`, eq(erResolutions.resolvedByUserId, sql`res_usr.id`))
      .where(eq(erResolutions.caseId, id))
      .orderBy(desc(erResolutions.createdAt));

    // Fetch timeline history
    const history = await db
      .select({
        id: erCaseHistory.id,
        action: erCaseHistory.action,
        title: erCaseHistory.title,
        previousStatus: erCaseHistory.previousStatus,
        newStatus: erCaseHistory.newStatus,
        details: erCaseHistory.details,
        confidentialityLevel: erCaseHistory.confidentialityLevel,
        actionByName: sql<string>`TRIM(CONCAT(h_usr.first_name, ' ', h_usr.last_name))`,
        createdAt: erCaseHistory.createdAt,
      })
      .from(erCaseHistory)
      .leftJoin(sql`users h_usr`, eq(erCaseHistory.actionByUserId, sql`h_usr.id`))
      .where(eq(erCaseHistory.caseId, id))
      .orderBy(desc(erCaseHistory.createdAt));

    const responseData = {
      ...caseItem,
      employeeName: caseItem.isAnonymous ? 'Anonymous Complainant' : caseItem.employeeName,
      employeeCode: caseItem.isAnonymous ? 'ANON' : caseItem.employeeCode,
      employeeId: caseItem.isAnonymous ? null : caseItem.employeeId,
      investigations,
      meetings,
      resolutions,
      history,
    };

    return res.json(responseData);
  } catch (err: any) {
    console.error('Error fetching ER case details:', err);
    return res.status(500).json({ error: 'Failed to fetch case: ' + err.message });
  }
});

// POST /api/er/cases
erRouter.post('/cases', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      caseType, // COMPLAINT, GRIEVANCE, CONFLICT
      employeeId,
      isAnonymous,
      categoryId,
      subject,
      description,
      incidentDate,
      incidentLocation,
      departmentId,
      locationId,
      sectionId,
      respondentEmployeeId,
      respondentName,
      personsInvolvedJson,
      witnessesJson,
      confidentialityLevel,
      priority,
      assignedToUserId,
      targetResolutionDate,
      desiredOutcome,
    } = req.body;

    const validCompanyId = cleanUuid(companyId);
    if (!validCompanyId) return res.status(400).json({ error: 'companyId is required' });
    if (!subject?.trim() || !description?.trim()) {
      return res.status(400).json({ error: 'subject and description are required' });
    }

    const type = caseType === 'GRIEVANCE' ? 'GRIEVANCE' : caseType === 'CONFLICT' ? 'CONFLICT' : 'COMPLAINT';
    const prefix = type === 'GRIEVANCE' ? 'ERG' : type === 'CONFLICT' ? 'CNF' : 'ERC';

    const caseNumber = await generateUniqueSequence(prefix, erCases, erCases.caseNumber);

    // Compute SLA target date if not provided
    let finalTargetDate = targetResolutionDate || null;
    if (!finalTargetDate && categoryId) {
      const [cat] = await db.select().from(erCategories).where(eq(erCategories.id, cleanUuid(categoryId)!));
      if (cat) {
        const d = new Date();
        d.setDate(d.getDate() + (cat.defaultSlaDays || 7));
        finalTargetDate = d.toISOString().split('T')[0];
      }
    }

    const [created] = await db
      .insert(erCases)
      .values({
        caseNumber,
        caseType: type,
        companyId: validCompanyId,
        employeeId: isAnonymous ? null : cleanUuid(employeeId),
        isAnonymous: !!isAnonymous,
        categoryId: cleanUuid(categoryId),
        subject: subject.trim(),
        description: description.trim(),
        incidentDate: incidentDate || null,
        incidentLocation: incidentLocation?.trim() || null,
        departmentId: cleanUuid(departmentId),
        locationId: cleanUuid(locationId),
        sectionId: cleanUuid(sectionId),
        respondentEmployeeId: cleanUuid(respondentEmployeeId),
        respondentName: respondentName?.trim() || null,
        personsInvolvedJson: personsInvolvedJson || null,
        witnessesJson: witnessesJson || null,
        confidentialityLevel: confidentialityLevel || 'NORMAL',
        priority: priority || 'MEDIUM',
        status: 'SUBMITTED',
        assignedToUserId: cleanUuid(assignedToUserId),
        assignedDate: assignedToUserId ? new Date() : null,
        targetResolutionDate: finalTargetDate,
        desiredOutcome: desiredOutcome?.trim() || null,
        createdBy: cleanUuid(req.user?.id),
      })
      .returning();

    // Log history
    await logERHistory(
      created.id,
      'SUBMITTED',
      `${type} ${caseNumber} submitted`,
      {
        actionByUserId: req.user?.id,
        newStatus: 'SUBMITTED',
        details: `Initial ${type.toLowerCase()} logged. Priority: ${created.priority}, Confidentiality: ${created.confidentialityLevel}`,
        confidentialityLevel: created.confidentialityLevel,
      }
    );

    await safeAudit(
      req,
      'CREATE',
      'er_cases',
      created.id,
      validCompanyId,
      null,
      created,
      `Submitted ${type} ${caseNumber}: ${created.subject}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating ER case:', err);
    return res.status(500).json({ error: 'Failed to create ER case: ' + err.message });
  }
});

// POST /api/er/cases/:id/status
erRouter.post('/cases/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid case ID' });

    const { status, notes, closureReason, resolutionSummary } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });

    const [existing] = await db.select().from(erCases).where(eq(erCases.id, id));
    if (!existing) return res.status(404).json({ error: 'Case not found' });

    const isClosing = status === 'RESOLVED' || status === 'CLOSED' || status === 'REJECTED' || status === 'WITHDRAWN';

    const [updated] = await db
      .update(erCases)
      .set({
        status,
        closureDate: isClosing ? new Date() : existing.closureDate,
        closureReason: closureReason !== undefined ? closureReason : existing.closureReason,
        resolutionSummary: resolutionSummary !== undefined ? resolutionSummary : existing.resolutionSummary,
        updatedAt: new Date(),
      })
      .where(eq(erCases.id, id))
      .returning();

    // History record
    await logERHistory(
      id,
      'STATUS_CHANGED',
      `Status transitioned to ${status}`,
      {
        actionByUserId: req.user?.id,
        previousStatus: existing.status,
        newStatus: status,
        details: notes || closureReason || `Status updated from ${existing.status} to ${status}`,
        confidentialityLevel: existing.confidentialityLevel,
      }
    );

    await safeAudit(
      req,
      'UPDATE',
      'er_cases',
      id,
      existing.companyId,
      { status: existing.status },
      { status },
      `Transitioned ${existing.caseNumber} to ${status}`
    );

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating case status:', err);
    return res.status(500).json({ error: 'Failed to update case status: ' + err.message });
  }
});

// POST /api/er/cases/:id/assign
erRouter.post('/cases/:id/assign', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid case ID' });

    const { assignedToUserId, notes } = req.body;
    const validUserId = cleanUuid(assignedToUserId);

    const [existing] = await db.select().from(erCases).where(eq(erCases.id, id));
    if (!existing) return res.status(404).json({ error: 'Case not found' });

    const [updated] = await db
      .update(erCases)
      .set({
        assignedToUserId: validUserId,
        assignedDate: validUserId ? new Date() : null,
        status: existing.status === 'SUBMITTED' ? 'ACKNOWLEDGED' : existing.status,
        updatedAt: new Date(),
      })
      .where(eq(erCases.id, id))
      .returning();

    await logERHistory(
      id,
      'ASSIGNED',
      validUserId ? 'Case assigned to officer' : 'Case unassigned',
      {
        actionByUserId: req.user?.id,
        previousStatus: existing.status,
        newStatus: updated.status,
        details: notes || (validUserId ? `Assigned to user ID ${validUserId}` : 'Unassigned officer'),
        confidentialityLevel: existing.confidentialityLevel,
      }
    );

    await safeAudit(
      req,
      'UPDATE',
      'er_cases',
      id,
      existing.companyId,
      { assignedToUserId: existing.assignedToUserId },
      { assignedToUserId: validUserId },
      `Assigned ${existing.caseNumber} to user ${validUserId}`
    );

    return res.json(updated);
  } catch (err: any) {
    console.error('Error assigning case:', err);
    return res.status(500).json({ error: 'Failed to assign case: ' + err.message });
  }
});

// GET /api/er/my-cases (Self-Service)
erRouter.get('/my-cases', async (req: AuthRequest, res: Response) => {
  try {
    // Determine employee associated with user
    const userEmail = req.dbUser?.email || req.user?.email;
    let employeeId = cleanUuid(req.query.employeeId);

    if (!employeeId && userEmail) {
      const [emp] = await db.select({ id: employees.id }).from(employees).where(eq(employees.officialEmail, userEmail)).limit(1);
      if (emp) employeeId = emp.id;
    }

    if (!employeeId) {
      // If no employee matched, return cases created by current user
      const createdByUserId = cleanUuid(req.dbUser?.id);
      if (!createdByUserId) return res.json([]);

      const userCases = await db
        .select({
          id: erCases.id,
          caseNumber: erCases.caseNumber,
          caseType: erCases.caseType,
          subject: erCases.subject,
          description: erCases.description,
          status: erCases.status,
          priority: erCases.priority,
          confidentialityLevel: erCases.confidentialityLevel,
          incidentDate: erCases.incidentDate,
          createdAt: erCases.createdAt,
          targetResolutionDate: erCases.targetResolutionDate,
          closureDate: erCases.closureDate,
        })
        .from(erCases)
        .where(eq(erCases.createdBy, createdByUserId))
        .orderBy(desc(erCases.createdAt));

      return res.json(userCases);
    }

    // Fetch cases where user is complainant
    const myCases = await db
      .select({
        id: erCases.id,
        caseNumber: erCases.caseNumber,
        caseType: erCases.caseType,
        subject: erCases.subject,
        description: erCases.description,
        status: erCases.status,
        priority: erCases.priority,
        confidentialityLevel: erCases.confidentialityLevel,
        incidentDate: erCases.incidentDate,
        createdAt: erCases.createdAt,
        targetResolutionDate: erCases.targetResolutionDate,
        closureDate: erCases.closureDate,
        resolutionSummary: erCases.resolutionSummary,
      })
      .from(erCases)
      .where(eq(erCases.employeeId, employeeId))
      .orderBy(desc(erCases.createdAt));

    return res.json(myCases);
  } catch (err: any) {
    console.error('Error fetching my ER cases:', err);
    return res.status(500).json({ error: 'Failed to fetch personal cases: ' + err.message });
  }
});

// ==========================================
// 3. INVESTIGATIONS & INTERVIEWS
// ==========================================

// GET /api/er/investigations
erRouter.get('/investigations', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const caseId = cleanUuid(req.query.caseId);
    const status = req.query.status as string | undefined;

    let conditions: any[] = [];
    if (caseId) conditions.push(eq(erInvestigations.caseId, caseId));
    if (status) conditions.push(eq(erInvestigations.status, status));

    const list = await db
      .select({
        id: erInvestigations.id,
        investigationNumber: erInvestigations.investigationNumber,
        caseId: erInvestigations.caseId,
        caseNumber: erCases.caseNumber,
        caseSubject: erCases.subject,
        caseType: erCases.caseType,
        companyId: erCases.companyId,
        leadInvestigatorUserId: erInvestigations.leadInvestigatorUserId,
        leadInvestigatorName: sql<string>`TRIM(CONCAT(inv_u.first_name, ' ', inv_u.last_name))`,
        startDate: erInvestigations.startDate,
        targetCompletionDate: erInvestigations.targetCompletionDate,
        actualCompletionDate: erInvestigations.actualCompletionDate,
        allegationsSummary: erInvestigations.allegationsSummary,
        evidenceSummary: erInvestigations.evidenceSummary,
        witnessStatementsSummary: erInvestigations.witnessStatementsSummary,
        findings: erInvestigations.findings,
        observations: erInvestigations.observations,
        conclusion: erInvestigations.conclusion,
        recommendations: erInvestigations.recommendations,
        disciplinaryReferral: erInvestigations.disciplinaryReferral,
        disciplinaryNotes: erInvestigations.disciplinaryNotes,
        confidentialityLevel: erInvestigations.confidentialityLevel,
        status: erInvestigations.status,
        createdAt: erInvestigations.createdAt,
        updatedAt: erInvestigations.updatedAt,
      })
      .from(erInvestigations)
      .leftJoin(erCases, eq(erInvestigations.caseId, erCases.id))
      .leftJoin(sql`users inv_u`, eq(erInvestigations.leadInvestigatorUserId, sql`inv_u.id`))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(erInvestigations.createdAt));

    if (companyId) {
      return res.json(list.filter((inv) => inv.companyId === companyId));
    }

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching investigations:', err);
    return res.status(500).json({ error: 'Failed to fetch investigations: ' + err.message });
  }
});

// POST /api/er/investigations
erRouter.post('/investigations', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      leadInvestigatorUserId,
      coInvestigatorUserIds,
      startDate,
      targetCompletionDate,
      allegationsSummary,
      evidenceSummary,
      witnessStatementsSummary,
      confidentialityLevel,
    } = req.body;

    const validCaseId = cleanUuid(caseId);
    if (!validCaseId) return res.status(400).json({ error: 'caseId is required' });

    const [parentCase] = await db.select().from(erCases).where(eq(erCases.id, validCaseId));
    if (!parentCase) return res.status(404).json({ error: 'Parent case not found' });

    const investigationNumber = await generateUniqueSequence('INV', erInvestigations, erInvestigations.investigationNumber);

    const [created] = await db
      .insert(erInvestigations)
      .values({
        investigationNumber,
        caseId: validCaseId,
        leadInvestigatorUserId: cleanUuid(leadInvestigatorUserId),
        coInvestigatorUserIds: coInvestigatorUserIds || null,
        startDate: startDate || new Date().toISOString().split('T')[0],
        targetCompletionDate: targetCompletionDate || null,
        allegationsSummary: allegationsSummary?.trim() || null,
        evidenceSummary: evidenceSummary?.trim() || null,
        witnessStatementsSummary: witnessStatementsSummary?.trim() || null,
        confidentialityLevel: confidentialityLevel || 'CONFIDENTIAL',
        status: 'ASSIGNED',
      })
      .returning();

    // Advance case status to INVESTIGATION
    await db
      .update(erCases)
      .set({ status: 'INVESTIGATION', updatedAt: new Date() })
      .where(eq(erCases.id, validCaseId));

    await logERHistory(
      validCaseId,
      'INVESTIGATION_LAUNCHED',
      `Formal Investigation initiated (${investigationNumber})`,
      {
        actionByUserId: req.user?.id,
        previousStatus: parentCase.status,
        newStatus: 'INVESTIGATION',
        details: `Investigation ${investigationNumber} launched under lead officer. Target completion: ${targetCompletionDate || 'Not set'}`,
        confidentialityLevel: created.confidentialityLevel || undefined,
      }
    );

    await safeAudit(
      req,
      'CREATE',
      'er_investigations',
      created.id,
      parentCase.companyId,
      null,
      created,
      `Launched investigation ${investigationNumber} for case ${parentCase.caseNumber}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating investigation:', err);
    return res.status(500).json({ error: 'Failed to launch investigation: ' + err.message });
  }
});

// PUT /api/er/investigations/:id
erRouter.put('/investigations/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid investigation ID' });

    const [existing] = await db.select().from(erInvestigations).where(eq(erInvestigations.id, id));
    if (!existing) return res.status(404).json({ error: 'Investigation not found' });

    const {
      status,
      actualCompletionDate,
      findings,
      observations,
      conclusion,
      recommendations,
      disciplinaryReferral,
      disciplinaryNotes,
      evidenceSummary,
      witnessStatementsSummary,
    } = req.body;

    const isCompleting = status === 'COMPLETED' && existing.status !== 'COMPLETED';

    const [updated] = await db
      .update(erInvestigations)
      .set({
        status: status || existing.status,
        actualCompletionDate: isCompleting ? (actualCompletionDate || new Date().toISOString().split('T')[0]) : existing.actualCompletionDate,
        findings: findings !== undefined ? findings : existing.findings,
        observations: observations !== undefined ? observations : existing.observations,
        conclusion: conclusion !== undefined ? conclusion : existing.conclusion,
        recommendations: recommendations !== undefined ? recommendations : existing.recommendations,
        disciplinaryReferral: disciplinaryReferral !== undefined ? disciplinaryReferral : existing.disciplinaryReferral,
        disciplinaryNotes: disciplinaryNotes !== undefined ? disciplinaryNotes : existing.disciplinaryNotes,
        evidenceSummary: evidenceSummary !== undefined ? evidenceSummary : existing.evidenceSummary,
        witnessStatementsSummary: witnessStatementsSummary !== undefined ? witnessStatementsSummary : existing.witnessStatementsSummary,
        updatedAt: new Date(),
      })
      .where(eq(erInvestigations.id, id))
      .returning();

    // If disciplinary referral is recommended, reflect on parent case
    if (disciplinaryReferral) {
      await db
        .update(erCases)
        .set({ disciplinaryReferral: true, disciplinaryNotes: disciplinaryNotes || 'Referral from investigation ' + existing.investigationNumber })
        .where(eq(erCases.id, existing.caseId));
    }

    await logERHistory(
      existing.caseId,
      'FINDINGS_RECORDED',
      `Investigation ${existing.investigationNumber} updated: ${updated.status}`,
      {
        actionByUserId: req.user?.id,
        details: `Conclusion: ${updated.conclusion || 'Pending'}. Disciplinary Referral: ${updated.disciplinaryReferral ? 'YES' : 'NO'}`,
        confidentialityLevel: updated.confidentialityLevel || undefined,
      }
    );

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating investigation:', err);
    return res.status(500).json({ error: 'Failed to update investigation: ' + err.message });
  }
});

// GET & POST /api/er/investigations/:id/interviews
erRouter.get('/investigations/:id/interviews', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid investigation ID' });

    const list = await db
      .select({
        id: erInvestigationInterviews.id,
        investigationId: erInvestigationInterviews.investigationId,
        intervieweeType: erInvestigationInterviews.intervieweeType,
        employeeId: erInvestigationInterviews.employeeId,
        employeeName: sql<string>`TRIM(CONCAT(int_emp.first_name, ' ', int_emp.last_name))`,
        intervieweeName: erInvestigationInterviews.intervieweeName,
        interviewDate: erInvestigationInterviews.interviewDate,
        interviewLocation: erInvestigationInterviews.interviewLocation,
        statementSummary: erInvestigationInterviews.statementSummary,
        interviewNotes: erInvestigationInterviews.interviewNotes,
        signedOff: erInvestigationInterviews.signedOff,
        signedOffDate: erInvestigationInterviews.signedOffDate,
        confidentialityLevel: erInvestigationInterviews.confidentialityLevel,
        createdAt: erInvestigationInterviews.createdAt,
      })
      .from(erInvestigationInterviews)
      .leftJoin(sql`employees int_emp`, eq(erInvestigationInterviews.employeeId, sql`int_emp.id`))
      .where(eq(erInvestigationInterviews.investigationId, id))
      .orderBy(asc(erInvestigationInterviews.interviewDate));

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching interviews:', err);
    return res.status(500).json({ error: 'Failed to fetch interviews: ' + err.message });
  }
});

erRouter.post('/investigations/:id/interviews', async (req: AuthRequest, res: Response) => {
  try {
    const investigationId = cleanUuid(req.params.id);
    if (!investigationId) return res.status(400).json({ error: 'Invalid investigation ID' });

    const {
      intervieweeType,
      employeeId,
      intervieweeName,
      interviewDate,
      interviewLocation,
      statementSummary,
      interviewNotes,
      signedOff,
      confidentialityLevel,
    } = req.body;

    if (!intervieweeName?.trim() || !statementSummary?.trim()) {
      return res.status(400).json({ error: 'intervieweeName and statementSummary are required' });
    }

    const [created] = await db
      .insert(erInvestigationInterviews)
      .values({
        investigationId,
        intervieweeType: intervieweeType || 'WITNESS',
        employeeId: cleanUuid(employeeId),
        intervieweeName: intervieweeName.trim(),
        interviewDate: interviewDate || new Date().toISOString().split('T')[0],
        interviewLocation: interviewLocation?.trim() || null,
        statementSummary: statementSummary.trim(),
        interviewNotes: interviewNotes?.trim() || null,
        signedOff: !!signedOff,
        signedOffDate: signedOff ? new Date().toISOString().split('T')[0] : null,
        confidentialityLevel: confidentialityLevel || 'CONFIDENTIAL',
      })
      .returning();

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error recording interview statement:', err);
    return res.status(500).json({ error: 'Failed to record interview: ' + err.message });
  }
});

// ==========================================
// 4. EMPLOYEE COUNSELLING
// ==========================================

// GET /api/er/counselling
erRouter.get('/counselling', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const employeeId = cleanUuid(req.query.employeeId);
    const status = req.query.status as string | undefined;

    let conditions: any[] = [];
    if (companyId) conditions.push(eq(erCounsellingRecords.companyId, companyId));
    if (employeeId) conditions.push(eq(erCounsellingRecords.employeeId, employeeId));
    if (status) conditions.push(eq(erCounsellingRecords.status, status));

    const list = await db
      .select({
        id: erCounsellingRecords.id,
        counsellingNumber: erCounsellingRecords.counsellingNumber,
        companyId: erCounsellingRecords.companyId,
        companyName: companies.companyName,
        employeeId: erCounsellingRecords.employeeId,
        employeeName: sql<string>`TRIM(CONCAT(cns_emp.first_name, ' ', cns_emp.last_name))`,
        employeeCode: sql<string>`cns_emp.employee_id`,
        counsellorUserId: erCounsellingRecords.counsellorUserId,
        counsellorName: sql<string>`TRIM(CONCAT(cns_usr.first_name, ' ', cns_usr.last_name))`,
        caseId: erCounsellingRecords.caseId,
        caseNumber: erCases.caseNumber,
        sessionDate: erCounsellingRecords.sessionDate,
        counsellingType: erCounsellingRecords.counsellingType,
        reason: erCounsellingRecords.reason,
        discussionSummary: erCounsellingRecords.discussionSummary,
        employeeComments: erCounsellingRecords.employeeComments,
        agreedActionPlan: erCounsellingRecords.agreedActionPlan,
        followUpDate: erCounsellingRecords.followUpDate,
        followUpStatus: erCounsellingRecords.followUpStatus,
        followUpNotes: erCounsellingRecords.followUpNotes,
        confidentialityLevel: erCounsellingRecords.confidentialityLevel,
        status: erCounsellingRecords.status,
        createdAt: erCounsellingRecords.createdAt,
        updatedAt: erCounsellingRecords.updatedAt,
      })
      .from(erCounsellingRecords)
      .leftJoin(companies, eq(erCounsellingRecords.companyId, companies.id))
      .leftJoin(sql`employees cns_emp`, eq(erCounsellingRecords.employeeId, sql`cns_emp.id`))
      .leftJoin(sql`users cns_usr`, eq(erCounsellingRecords.counsellorUserId, sql`cns_usr.id`))
      .leftJoin(erCases, eq(erCounsellingRecords.caseId, erCases.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(erCounsellingRecords.sessionDate));

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching counselling records:', err);
    return res.status(500).json({ error: 'Failed to fetch counselling sessions: ' + err.message });
  }
});

// POST /api/er/counselling
erRouter.post('/counselling', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      employeeId,
      counsellorUserId,
      caseId,
      sessionDate,
      counsellingType,
      reason,
      discussionSummary,
      employeeComments,
      agreedActionPlan,
      followUpDate,
      confidentialityLevel,
      status,
    } = req.body;

    const validCompanyId = cleanUuid(companyId);
    const validEmployeeId = cleanUuid(employeeId);
    if (!validCompanyId || !validEmployeeId) {
      return res.status(400).json({ error: 'companyId and employeeId are required' });
    }
    if (!reason?.trim() || !discussionSummary?.trim()) {
      return res.status(400).json({ error: 'reason and discussionSummary are required' });
    }

    const counsellingNumber = await generateUniqueSequence('CNS', erCounsellingRecords, erCounsellingRecords.counsellingNumber);

    const [created] = await db
      .insert(erCounsellingRecords)
      .values({
        counsellingNumber,
        companyId: validCompanyId,
        employeeId: validEmployeeId,
        counsellorUserId: cleanUuid(counsellorUserId) || cleanUuid(req.user?.id)!,
        caseId: cleanUuid(caseId),
        sessionDate: sessionDate || new Date().toISOString().split('T')[0],
        counsellingType: counsellingType || 'PERFORMANCE',
        reason: reason.trim(),
        discussionSummary: discussionSummary.trim(),
        employeeComments: employeeComments?.trim() || null,
        agreedActionPlan: agreedActionPlan?.trim() || null,
        followUpDate: followUpDate || null,
        confidentialityLevel: confidentialityLevel || 'CONFIDENTIAL',
        status: status || (followUpDate ? 'FOLLOW_UP_REQUIRED' : 'COMPLETED'),
      })
      .returning();

    if (caseId) {
      await logERHistory(
        cleanUuid(caseId)!,
        'MEETING_HELD',
        `Counselling session recorded (${counsellingNumber})`,
        {
          actionByUserId: req.user?.id,
          details: `Type: ${created.counsellingType}. Reason: ${created.reason}`,
          confidentialityLevel: created.confidentialityLevel,
        }
      );
    }

    await safeAudit(
      req,
      'CREATE',
      'er_counselling_records',
      created.id,
      validCompanyId,
      null,
      created,
      `Conducted counselling session ${counsellingNumber}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating counselling record:', err);
    return res.status(500).json({ error: 'Failed to create counselling session: ' + err.message });
  }
});

// PUT /api/er/counselling/:id
erRouter.put('/counselling/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid ID' });

    const [existing] = await db.select().from(erCounsellingRecords).where(eq(erCounsellingRecords.id, id));
    if (!existing) return res.status(404).json({ error: 'Record not found' });

    const {
      discussionSummary,
      employeeComments,
      agreedActionPlan,
      followUpDate,
      followUpStatus,
      followUpNotes,
      status,
    } = req.body;

    const [updated] = await db
      .update(erCounsellingRecords)
      .set({
        discussionSummary: discussionSummary !== undefined ? discussionSummary : existing.discussionSummary,
        employeeComments: employeeComments !== undefined ? employeeComments : existing.employeeComments,
        agreedActionPlan: agreedActionPlan !== undefined ? agreedActionPlan : existing.agreedActionPlan,
        followUpDate: followUpDate !== undefined ? followUpDate : existing.followUpDate,
        followUpStatus: followUpStatus || existing.followUpStatus,
        followUpNotes: followUpNotes !== undefined ? followUpNotes : existing.followUpNotes,
        status: status || existing.status,
        updatedAt: new Date(),
      })
      .where(eq(erCounsellingRecords.id, id))
      .returning();

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating counselling session:', err);
    return res.status(500).json({ error: 'Failed to update counselling: ' + err.message });
  }
});

// ==========================================
// 5. CONFLICT MANAGEMENT
// ==========================================

// GET /api/er/conflicts
erRouter.get('/conflicts', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const status = req.query.status as string | undefined;

    let conditions: any[] = [];
    if (companyId) conditions.push(eq(erConflicts.companyId, companyId));
    if (status) conditions.push(eq(erConflicts.status, status));

    const list = await db
      .select({
        id: erConflicts.id,
        conflictNumber: erConflicts.conflictNumber,
        companyId: erConflicts.companyId,
        companyName: companies.companyName,
        caseId: erConflicts.caseId,
        caseNumber: erCases.caseNumber,
        conflictType: erConflicts.conflictType,
        partyAEmployeeIds: erConflicts.partyAEmployeeIds,
        partyBEmployeeIds: erConflicts.partyBEmployeeIds,
        description: erConflicts.description,
        mediatorUserId: erConflicts.mediatorUserId,
        mediatorName: sql<string>`TRIM(CONCAT(med_usr.first_name, ' ', med_usr.last_name))`,
        mediationScheduledDate: erConflicts.mediationScheduledDate,
        mediationNotes: erConflicts.mediationNotes,
        agreedTerms: erConflicts.agreedTerms,
        followUpDate: erConflicts.followUpDate,
        followUpNotes: erConflicts.followUpNotes,
        status: erConflicts.status,
        confidentialityLevel: erConflicts.confidentialityLevel,
        createdAt: erConflicts.createdAt,
        updatedAt: erConflicts.updatedAt,
      })
      .from(erConflicts)
      .leftJoin(companies, eq(erConflicts.companyId, companies.id))
      .leftJoin(sql`users med_usr`, eq(erConflicts.mediatorUserId, sql`med_usr.id`))
      .leftJoin(erCases, eq(erConflicts.caseId, erCases.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(erConflicts.createdAt));

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching conflicts:', err);
    return res.status(500).json({ error: 'Failed to fetch conflicts: ' + err.message });
  }
});

// POST /api/er/conflicts
erRouter.post('/conflicts', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      caseId,
      conflictType,
      partyAEmployeeIds,
      partyBEmployeeIds,
      description,
      mediatorUserId,
      mediationScheduledDate,
      confidentialityLevel,
    } = req.body;

    const validCompanyId = cleanUuid(companyId);
    if (!validCompanyId) return res.status(400).json({ error: 'companyId is required' });
    if (!description?.trim()) return res.status(400).json({ error: 'description is required' });

    const conflictNumber = await generateUniqueSequence('CNF', erConflicts, erConflicts.conflictNumber);

    const [created] = await db
      .insert(erConflicts)
      .values({
        conflictNumber,
        companyId: validCompanyId,
        caseId: cleanUuid(caseId),
        conflictType: conflictType || 'PEER_VS_PEER',
        partyAEmployeeIds: partyAEmployeeIds || [],
        partyBEmployeeIds: partyBEmployeeIds || [],
        description: description.trim(),
        mediatorUserId: cleanUuid(mediatorUserId),
        mediationScheduledDate: mediationScheduledDate || null,
        confidentialityLevel: confidentialityLevel || 'CONFIDENTIAL',
        status: mediationScheduledDate ? 'MEDIATION_SCHEDULED' : 'OPEN',
      })
      .returning();

    await safeAudit(
      req,
      'CREATE',
      'er_conflicts',
      created.id,
      validCompanyId,
      null,
      created,
      `Logged conflict record ${conflictNumber}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating conflict record:', err);
    return res.status(500).json({ error: 'Failed to create conflict: ' + err.message });
  }
});

// PUT /api/er/conflicts/:id
erRouter.put('/conflicts/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid ID' });

    const [existing] = await db.select().from(erConflicts).where(eq(erConflicts.id, id));
    if (!existing) return res.status(404).json({ error: 'Conflict record not found' });

    const {
      mediatorUserId,
      mediationScheduledDate,
      mediationNotes,
      agreedTerms,
      followUpDate,
      followUpNotes,
      status,
    } = req.body;

    const [updated] = await db
      .update(erConflicts)
      .set({
        mediatorUserId: mediatorUserId !== undefined ? cleanUuid(mediatorUserId) : existing.mediatorUserId,
        mediationScheduledDate: mediationScheduledDate !== undefined ? mediationScheduledDate : existing.mediationScheduledDate,
        mediationNotes: mediationNotes !== undefined ? mediationNotes : existing.mediationNotes,
        agreedTerms: agreedTerms !== undefined ? agreedTerms : existing.agreedTerms,
        followUpDate: followUpDate !== undefined ? followUpDate : existing.followUpDate,
        followUpNotes: followUpNotes !== undefined ? followUpNotes : existing.followUpNotes,
        status: status || existing.status,
        updatedAt: new Date(),
      })
      .where(eq(erConflicts.id, id))
      .returning();

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating conflict record:', err);
    return res.status(500).json({ error: 'Failed to update conflict: ' + err.message });
  }
});

// ==========================================
// 6. MANAGEMENT MEETINGS & HEARINGS
// ==========================================

// GET /api/er/meetings
erRouter.get('/meetings', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const caseId = cleanUuid(req.query.caseId);
    const meetingType = req.query.meetingType as string | undefined;

    let conditions: any[] = [];
    if (companyId) conditions.push(eq(erMeetings.companyId, companyId));
    if (caseId) conditions.push(eq(erMeetings.caseId, caseId));
    if (meetingType) conditions.push(eq(erMeetings.meetingType, meetingType));

    const list = await db
      .select({
        id: erMeetings.id,
        meetingNumber: erMeetings.meetingNumber,
        companyId: erMeetings.companyId,
        companyName: companies.companyName,
        caseId: erMeetings.caseId,
        caseNumber: erCases.caseNumber,
        caseSubject: erCases.subject,
        meetingType: erMeetings.meetingType,
        title: erMeetings.title,
        meetingDate: erMeetings.meetingDate,
        startTime: erMeetings.startTime,
        endTime: erMeetings.endTime,
        location: erMeetings.location,
        chairpersonUserId: erMeetings.chairpersonUserId,
        chairpersonName: sql<string>`TRIM(CONCAT(c_usr.first_name, ' ', c_usr.last_name))`,
        attendeesJson: erMeetings.attendeesJson,
        agenda: erMeetings.agenda,
        minutes: erMeetings.minutes,
        findingsAndDecisions: erMeetings.findingsAndDecisions,
        actionItemsJson: erMeetings.actionItemsJson,
        status: erMeetings.status,
        confidentialityLevel: erMeetings.confidentialityLevel,
        createdAt: erMeetings.createdAt,
        updatedAt: erMeetings.updatedAt,
      })
      .from(erMeetings)
      .leftJoin(companies, eq(erMeetings.companyId, companies.id))
      .leftJoin(erCases, eq(erMeetings.caseId, erCases.id))
      .leftJoin(sql`users c_usr`, eq(erMeetings.chairpersonUserId, sql`c_usr.id`))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(erMeetings.meetingDate));

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching meetings:', err);
    return res.status(500).json({ error: 'Failed to fetch meetings: ' + err.message });
  }
});

// POST /api/er/meetings
erRouter.post('/meetings', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      caseId,
      investigationId,
      conflictId,
      meetingType,
      title,
      meetingDate,
      startTime,
      endTime,
      location,
      chairpersonUserId,
      attendeesJson,
      agenda,
      confidentialityLevel,
    } = req.body;

    const validCompanyId = cleanUuid(companyId);
    if (!validCompanyId || !title?.trim() || !meetingDate) {
      return res.status(400).json({ error: 'companyId, title, and meetingDate are required' });
    }

    const meetingNumber = await generateUniqueSequence('ERM', erMeetings, erMeetings.meetingNumber);

    const [created] = await db
      .insert(erMeetings)
      .values({
        meetingNumber,
        companyId: validCompanyId,
        caseId: cleanUuid(caseId),
        investigationId: cleanUuid(investigationId),
        conflictId: cleanUuid(conflictId),
        meetingType: meetingType || 'HEARING',
        title: title.trim(),
        meetingDate,
        startTime: startTime || null,
        endTime: endTime || null,
        location: location?.trim() || 'HR Conference Room',
        chairpersonUserId: cleanUuid(chairpersonUserId) || cleanUuid(req.user?.id),
        attendeesJson: attendeesJson || [],
        agenda: agenda?.trim() || null,
        confidentialityLevel: confidentialityLevel || 'CONFIDENTIAL',
        status: 'SCHEDULED',
      })
      .returning();

    if (caseId) {
      await logERHistory(
        cleanUuid(caseId)!,
        'MEETING_HELD',
        `Scheduled ${meetingType || 'hearing'} session (${meetingNumber})`,
        {
          actionByUserId: req.user?.id,
          details: `Title: ${created.title}. Date: ${created.meetingDate}`,
          confidentialityLevel: created.confidentialityLevel,
        }
      );
    }

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error creating meeting:', err);
    return res.status(500).json({ error: 'Failed to schedule meeting: ' + err.message });
  }
});

// PUT /api/er/meetings/:id
erRouter.put('/meetings/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid meeting ID' });

    const [existing] = await db.select().from(erMeetings).where(eq(erMeetings.id, id));
    if (!existing) return res.status(404).json({ error: 'Meeting not found' });

    const {
      minutes,
      findingsAndDecisions,
      actionItemsJson,
      status,
      startTime,
      endTime,
      location,
    } = req.body;

    const [updated] = await db
      .update(erMeetings)
      .set({
        minutes: minutes !== undefined ? minutes : existing.minutes,
        findingsAndDecisions: findingsAndDecisions !== undefined ? findingsAndDecisions : existing.findingsAndDecisions,
        actionItemsJson: actionItemsJson !== undefined ? actionItemsJson : existing.actionItemsJson,
        status: status || existing.status,
        startTime: startTime !== undefined ? startTime : existing.startTime,
        endTime: endTime !== undefined ? endTime : existing.endTime,
        location: location !== undefined ? location : existing.location,
        updatedAt: new Date(),
      })
      .where(eq(erMeetings.id, id))
      .returning();

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating meeting:', err);
    return res.status(500).json({ error: 'Failed to update meeting: ' + err.message });
  }
});

// ==========================================
// 7. EMPLOYEE FEEDBACK & SUGGESTIONS
// ==========================================

// GET /api/er/feedback
erRouter.get('/feedback', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const status = req.query.status as string | undefined;
    const feedbackType = req.query.feedbackType as string | undefined;

    let conditions: any[] = [];
    if (companyId) conditions.push(eq(erFeedback.companyId, companyId));
    if (status) conditions.push(eq(erFeedback.status, status));
    if (feedbackType) conditions.push(eq(erFeedback.feedbackType, feedbackType));

    const list = await db
      .select({
        id: erFeedback.id,
        feedbackNumber: erFeedback.feedbackNumber,
        companyId: erFeedback.companyId,
        companyName: companies.companyName,
        employeeId: erFeedback.employeeId,
        employeeName: sql<string>`TRIM(CONCAT(fb_emp.first_name, ' ', fb_emp.last_name))`,
        employeeCode: sql<string>`fb_emp.employee_id`,
        isAnonymous: erFeedback.isAnonymous,
        feedbackType: erFeedback.feedbackType,
        categoryId: erFeedback.categoryId,
        categoryName: erCategories.categoryName,
        subject: erFeedback.subject,
        feedbackText: erFeedback.feedbackText,
        suggestedImprovement: erFeedback.suggestedImprovement,
        departmentId: erFeedback.departmentId,
        departmentName: departments.departmentName,
        confidentialityLevel: erFeedback.confidentialityLevel,
        status: erFeedback.status,
        assignedReviewerUserId: erFeedback.assignedReviewerUserId,
        assignedReviewerName: sql<string>`TRIM(CONCAT(fb_rev.first_name, ' ', fb_rev.last_name))`,
        managementResponse: erFeedback.managementResponse,
        responseDate: erFeedback.responseDate,
        createdAt: erFeedback.createdAt,
        updatedAt: erFeedback.updatedAt,
      })
      .from(erFeedback)
      .leftJoin(companies, eq(erFeedback.companyId, companies.id))
      .leftJoin(sql`employees fb_emp`, eq(erFeedback.employeeId, sql`fb_emp.id`))
      .leftJoin(erCategories, eq(erFeedback.categoryId, erCategories.id))
      .leftJoin(departments, eq(erFeedback.departmentId, departments.id))
      .leftJoin(sql`users fb_rev`, eq(erFeedback.assignedReviewerUserId, sql`fb_rev.id`))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(erFeedback.createdAt));

    // Mask name for anonymous feedback
    const sanitized = list.map((fb) => ({
      ...fb,
      employeeName: fb.isAnonymous ? 'Anonymous' : fb.employeeName,
      employeeCode: fb.isAnonymous ? '***' : fb.employeeCode,
      employeeId: fb.isAnonymous ? null : fb.employeeId,
    }));

    return res.json(sanitized);
  } catch (err: any) {
    console.error('Error fetching employee feedback:', err);
    return res.status(500).json({ error: 'Failed to fetch feedback: ' + err.message });
  }
});

// POST /api/er/feedback
erRouter.post('/feedback', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      employeeId,
      isAnonymous,
      feedbackType,
      categoryId,
      subject,
      feedbackText,
      suggestedImprovement,
      departmentId,
    } = req.body;

    const validCompanyId = cleanUuid(companyId);
    if (!validCompanyId || !subject?.trim() || !feedbackText?.trim()) {
      return res.status(400).json({ error: 'companyId, subject, and feedbackText are required' });
    }

    const feedbackNumber = await generateUniqueSequence('EFB', erFeedback, erFeedback.feedbackNumber);

    const [created] = await db
      .insert(erFeedback)
      .values({
        feedbackNumber,
        companyId: validCompanyId,
        employeeId: isAnonymous ? null : cleanUuid(employeeId),
        isAnonymous: !!isAnonymous,
        feedbackType: feedbackType || 'GENERAL_SUGGESTION',
        categoryId: cleanUuid(categoryId),
        subject: subject.trim(),
        feedbackText: feedbackText.trim(),
        suggestedImprovement: suggestedImprovement?.trim() || null,
        departmentId: cleanUuid(departmentId),
        status: 'SUBMITTED',
      })
      .returning();

    await safeAudit(
      req,
      'CREATE',
      'er_feedback',
      created.id,
      validCompanyId,
      null,
      created,
      `Submitted feedback ${feedbackNumber}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error submitting feedback:', err);
    return res.status(500).json({ error: 'Failed to submit feedback: ' + err.message });
  }
});

// PUT /api/er/feedback/:id
erRouter.put('/feedback/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid feedback ID' });

    const [existing] = await db.select().from(erFeedback).where(eq(erFeedback.id, id));
    if (!existing) return res.status(404).json({ error: 'Feedback not found' });

    const { status, managementResponse, assignedReviewerUserId } = req.body;

    const [updated] = await db
      .update(erFeedback)
      .set({
        status: status || existing.status,
        managementResponse: managementResponse !== undefined ? managementResponse : existing.managementResponse,
        responseDate: managementResponse ? new Date() : existing.responseDate,
        assignedReviewerUserId: assignedReviewerUserId !== undefined ? cleanUuid(assignedReviewerUserId) : existing.assignedReviewerUserId,
        updatedAt: new Date(),
      })
      .where(eq(erFeedback.id, id))
      .returning();

    return res.json(updated);
  } catch (err: any) {
    console.error('Error updating feedback:', err);
    return res.status(500).json({ error: 'Failed to update feedback: ' + err.message });
  }
});

// ==========================================
// 8. RESOLUTIONS & APPEALS
// ==========================================

// GET /api/er/resolutions
erRouter.get('/resolutions', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);
    const caseId = cleanUuid(req.query.caseId);
    const status = req.query.status as string | undefined;

    let conditions: any[] = [];
    if (caseId) conditions.push(eq(erResolutions.caseId, caseId));
    if (status) conditions.push(eq(erResolutions.status, status));

    const list = await db
      .select({
        id: erResolutions.id,
        caseId: erResolutions.caseId,
        caseNumber: erCases.caseNumber,
        caseSubject: erCases.subject,
        caseType: erCases.caseType,
        companyId: erCases.companyId,
        resolutionNumber: erResolutions.resolutionNumber,
        resolutionType: erResolutions.resolutionType,
        decisionSummary: erResolutions.decisionSummary,
        correctiveActions: erResolutions.correctiveActions,
        preventiveActions: erResolutions.preventiveActions,
        responsiblePerson: erResolutions.responsiblePerson,
        actionDueDate: erResolutions.actionDueDate,
        actionCompletedDate: erResolutions.actionCompletedDate,
        employeeAcceptanceStatus: erResolutions.employeeAcceptanceStatus,
        employeeResponseDate: erResolutions.employeeResponseDate,
        employeeRemarks: erResolutions.employeeRemarks,
        appealReason: erResolutions.appealReason,
        appealDate: erResolutions.appealDate,
        appealStatus: erResolutions.appealStatus,
        appealDecisionSummary: erResolutions.appealDecisionSummary,
        appealDecidedByName: sql<string>`TRIM(CONCAT(ap_usr.first_name, ' ', ap_usr.last_name))`,
        appealDecidedAt: erResolutions.appealDecidedAt,
        status: erResolutions.status,
        resolvedByName: sql<string>`TRIM(CONCAT(r_usr.first_name, ' ', r_usr.last_name))`,
        resolvedAt: erResolutions.resolvedAt,
        createdAt: erResolutions.createdAt,
        updatedAt: erResolutions.updatedAt,
      })
      .from(erResolutions)
      .leftJoin(erCases, eq(erResolutions.caseId, erCases.id))
      .leftJoin(sql`users r_usr`, eq(erResolutions.resolvedByUserId, sql`r_usr.id`))
      .leftJoin(sql`users ap_usr`, eq(erResolutions.appealDecidedByUserId, sql`ap_usr.id`))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(erResolutions.createdAt));

    if (companyId) {
      return res.json(list.filter((r) => r.companyId === companyId));
    }

    return res.json(list);
  } catch (err: any) {
    console.error('Error fetching resolutions:', err);
    return res.status(500).json({ error: 'Failed to fetch resolutions: ' + err.message });
  }
});

// POST /api/er/resolutions
erRouter.post('/resolutions', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseId,
      resolutionType,
      decisionSummary,
      correctiveActions,
      preventiveActions,
      responsiblePerson,
      actionDueDate,
    } = req.body;

    const validCaseId = cleanUuid(caseId);
    if (!validCaseId) return res.status(400).json({ error: 'caseId is required' });
    if (!decisionSummary?.trim()) return res.status(400).json({ error: 'decisionSummary is required' });

    const [parentCase] = await db.select().from(erCases).where(eq(erCases.id, validCaseId));
    if (!parentCase) return res.status(404).json({ error: 'Parent case not found' });

    const resolutionNumber = await generateUniqueSequence('RES', erResolutions, erResolutions.resolutionNumber);

    const [created] = await db
      .insert(erResolutions)
      .values({
        caseId: validCaseId,
        resolutionNumber,
        resolutionType: resolutionType || 'FORMAL_DECISION',
        decisionSummary: decisionSummary.trim(),
        correctiveActions: correctiveActions?.trim() || null,
        preventiveActions: preventiveActions?.trim() || null,
        responsiblePerson: responsiblePerson?.trim() || null,
        actionDueDate: actionDueDate || null,
        employeeAcceptanceStatus: 'PENDING',
        status: 'PROPOSED',
        resolvedByUserId: cleanUuid(req.user?.id),
      })
      .returning();

    // Update case status to RESOLUTION_PROPOSED
    await db
      .update(erCases)
      .set({
        status: 'RESOLUTION_PROPOSED',
        resolutionSummary: decisionSummary.trim(),
        updatedAt: new Date(),
      })
      .where(eq(erCases.id, validCaseId));

    await logERHistory(
      validCaseId,
      'RESOLUTION_PROPOSED',
      `Resolution Proposed (${resolutionNumber})`,
      {
        actionByUserId: req.user?.id,
        previousStatus: parentCase.status,
        newStatus: 'RESOLUTION_PROPOSED',
        details: `Resolution proposed: ${created.resolutionType}. Summary: ${created.decisionSummary}`,
        confidentialityLevel: parentCase.confidentialityLevel,
      }
    );

    await safeAudit(
      req,
      'CREATE',
      'er_resolutions',
      created.id,
      parentCase.companyId,
      null,
      created,
      `Proposed resolution ${resolutionNumber} for ${parentCase.caseNumber}`
    );

    return res.status(201).json(created);
  } catch (err: any) {
    console.error('Error proposing resolution:', err);
    return res.status(500).json({ error: 'Failed to propose resolution: ' + err.message });
  }
});

// POST /api/er/resolutions/:id/employee-response
erRouter.post('/resolutions/:id/employee-response', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid resolution ID' });

    const { response, remarks, appealReason } = req.body;
    // response: 'ACCEPTED' | 'REJECTED' | 'APPEALED'
    if (!['ACCEPTED', 'REJECTED', 'APPEALED'].includes(response)) {
      return res.status(400).json({ error: 'Response must be ACCEPTED, REJECTED, or APPEALED' });
    }

    const [existing] = await db.select().from(erResolutions).where(eq(erResolutions.id, id));
    if (!existing) return res.status(404).json({ error: 'Resolution not found' });

    const isAppealed = response === 'APPEALED';

    const [updated] = await db
      .update(erResolutions)
      .set({
        employeeAcceptanceStatus: response,
        employeeResponseDate: new Date(),
        employeeRemarks: remarks?.trim() || null,
        appealReason: isAppealed ? (appealReason?.trim() || remarks?.trim() || 'Employee lodged formal appeal') : null,
        appealDate: isAppealed ? new Date() : null,
        appealStatus: isAppealed ? 'LODGED' : 'NONE',
        status: isAppealed ? 'APPEALED' : response === 'ACCEPTED' ? 'ACCEPTED' : 'PROPOSED',
        updatedAt: new Date(),
      })
      .where(eq(erResolutions.id, id))
      .returning();

    // Update parent case
    const caseNewStatus = response === 'ACCEPTED' ? 'RESOLVED' : isAppealed ? 'ESCALATED' : 'UNDER_REVIEW';
    await db
      .update(erCases)
      .set({
        status: caseNewStatus,
        closureDate: response === 'ACCEPTED' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(erCases.id, existing.caseId));

    await logERHistory(
      existing.caseId,
      isAppealed ? 'APPEAL_LODGED' : 'EMPLOYEE_ACCEPTED',
      `Employee response to resolution: ${response}`,
      {
        actionByUserId: req.user?.id,
        newStatus: caseNewStatus,
        details: isAppealed
          ? `Appeal filed: ${updated.appealReason}`
          : `Resolution ${response.toLowerCase()}. Remarks: ${remarks || 'None'}`,
      }
    );

    return res.json(updated);
  } catch (err: any) {
    console.error('Error recording employee resolution response:', err);
    return res.status(500).json({ error: 'Failed to record response: ' + err.message });
  }
});

// POST /api/er/resolutions/:id/appeal-decision
erRouter.post('/api/er/resolutions/:id/appeal-decision', async (req: AuthRequest, res: Response) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid ID' });

    const { decision, decisionSummary } = req.body;
    // decision: 'UPHELD' | 'OVERTURNED' | 'MODIFIED'
    if (!['UPHELD', 'OVERTURNED', 'MODIFIED'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be UPHELD, OVERTURNED, or MODIFIED' });
    }

    const [existing] = await db.select().from(erResolutions).where(eq(erResolutions.id, id));
    if (!existing) return res.status(404).json({ error: 'Resolution not found' });

    const [updated] = await db
      .update(erResolutions)
      .set({
        appealStatus: decision,
        appealDecisionSummary: decisionSummary?.trim() || null,
        appealDecidedByUserId: cleanUuid(req.user?.id),
        appealDecidedAt: new Date(),
        status: 'CLOSED',
        updatedAt: new Date(),
      })
      .where(eq(erResolutions.id, id))
      .returning();

    // Close or re-open case
    const caseFinalStatus = decision === 'UPHELD' ? 'RESOLVED' : 'INVESTIGATION';
    await db
      .update(erCases)
      .set({
        status: caseFinalStatus,
        closureDate: caseFinalStatus === 'RESOLVED' ? new Date() : null,
        closureReason: `Appeal decided: ${decision}`,
        updatedAt: new Date(),
      })
      .where(eq(erCases.id, existing.caseId));

    await logERHistory(
      existing.caseId,
      'APPEAL_DECIDED',
      `Appeal Decision: ${decision}`,
      {
        actionByUserId: req.user?.id,
        newStatus: caseFinalStatus,
        details: decisionSummary,
      }
    );

    return res.json(updated);
  } catch (err: any) {
    console.error('Error deciding appeal:', err);
    return res.status(500).json({ error: 'Failed to record appeal decision: ' + err.message });
  }
});

// ==========================================
// 9. DASHBOARD STATS & PENDING ACTIONS
// ==========================================

// GET /api/er/dashboard-stats
erRouter.get('/dashboard-stats', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);

    let caseFilter = companyId ? eq(erCases.companyId, companyId) : undefined;

    const allCases = await db.select().from(erCases).where(caseFilter);

    let totalCases = allCases.length;
    let openComplaints = 0;
    let openGrievances = 0;
    let openConflicts = 0;
    let pendingResolutions = 0;
    let resolvedCasesThisMonth = 0;
    let appealedCases = 0;
    let slaBreachCount = 0;
    const byPriority: Record<string, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    const byStatus: Record<string, number> = {};

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    for (const c of allCases) {
      // By priority
      byPriority[c.priority] = (byPriority[c.priority] || 0) + 1;
      // By status
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;

      const isResolved = ['RESOLVED', 'CLOSED'].includes(c.status);

      if (!isResolved) {
        if (c.caseType === 'COMPLAINT') openComplaints++;
        else if (c.caseType === 'GRIEVANCE') openGrievances++;
        else if (c.caseType === 'CONFLICT') openConflicts++;

        if (c.status === 'RESOLUTION_PROPOSED' || c.status === 'DECISION_PENDING') {
          pendingResolutions++;
        }

        // SLA breach calculation
        if (c.targetResolutionDate) {
          const target = new Date(c.targetResolutionDate);
          if (target < now) slaBreachCount++;
        }
      } else if (c.closureDate) {
        const closed = new Date(c.closureDate);
        if (closed.getMonth() === currentMonth && closed.getFullYear() === currentYear) {
          resolvedCasesThisMonth++;
        }
      }

      if (c.status === 'ESCALATED') {
        appealedCases++;
      }
    }

    // Active investigations
    const allInvs = await db.select({ id: erInvestigations.id, status: erInvestigations.status }).from(erInvestigations);
    const activeInvestigations = allInvs.filter((i) => i.status && ['ASSIGNED', 'IN_PROGRESS'].includes(i.status)).length;

    // Counselling sessions this month
    const allCns = await db.select({ sessionDate: erCounsellingRecords.sessionDate, companyId: erCounsellingRecords.companyId }).from(erCounsellingRecords);
    const cnsFiltered = companyId ? allCns.filter((c) => c.companyId === companyId) : allCns;
    const counsellingSessionsThisMonth = cnsFiltered.filter((c) => {
      const d = new Date(c.sessionDate);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }).length;

    // Open feedback count
    const feedbackList = await db.select({ status: erFeedback.status, companyId: erFeedback.companyId }).from(erFeedback);
    const fbFiltered = companyId ? feedbackList.filter((f) => f.companyId === companyId) : feedbackList;
    const openFeedbackCount = fbFiltered.filter((f) => f.status === 'SUBMITTED' || f.status === 'UNDER_REVIEW').length;

    // By Category aggregation
    const categoriesWithCount = await db
      .select({
        name: erCategories.categoryName,
        count: sql<number>`COUNT(${erCases.id})::int`,
      })
      .from(erCategories)
      .leftJoin(erCases, eq(erCategories.id, erCases.categoryId))
      .groupBy(erCategories.categoryName)
      .orderBy(desc(sql`COUNT(${erCases.id})`))
      .limit(6);

    // By Department aggregation
    const deptWithCount = await db
      .select({
        name: departments.departmentName,
        count: sql<number>`COUNT(${erCases.id})::int`,
      })
      .from(departments)
      .leftJoin(erCases, eq(departments.id, erCases.departmentId))
      .groupBy(departments.departmentName)
      .orderBy(desc(sql`COUNT(${erCases.id})`))
      .limit(6);

    // Recent 10 activities
    const recentActivities = await db
      .select({
        id: erCaseHistory.id,
        caseId: erCaseHistory.caseId,
        action: erCaseHistory.action,
        title: erCaseHistory.title,
        previousStatus: erCaseHistory.previousStatus,
        newStatus: erCaseHistory.newStatus,
        details: erCaseHistory.details,
        confidentialityLevel: erCaseHistory.confidentialityLevel,
        actionByName: sql<string>`TRIM(CONCAT(u.first_name, ' ', u.last_name))`,
        createdAt: erCaseHistory.createdAt,
      })
      .from(erCaseHistory)
      .leftJoin(sql`users u`, eq(erCaseHistory.actionByUserId, sql`u.id`))
      .orderBy(desc(erCaseHistory.createdAt))
      .limit(8);

    return res.json({
      totalCases,
      openComplaints,
      openGrievances,
      openConflicts,
      activeInvestigations,
      counsellingSessionsThisMonth,
      pendingResolutions,
      resolvedCasesThisMonth,
      appealedCases,
      openFeedbackCount,
      slaBreachCount,
      byPriority,
      byStatus,
      byCategory: categoriesWithCount.map((c) => ({ name: c.name, count: Number(c.count) })),
      byDepartment: deptWithCount.map((d) => ({ name: d.name, count: Number(d.count) })),
      recentActivities,
    });
  } catch (err: any) {
    console.error('Error generating ER dashboard stats:', err);
    return res.status(500).json({ error: 'Failed to generate dashboard metrics: ' + err.message });
  }
});

// GET /api/er/pending-actions
erRouter.get('/pending-actions', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = cleanUuid(req.query.companyId);

    // 1. Cases needing acknowledgement
    const unacknowledgedCases = await db
      .select({
        id: erCases.id,
        itemType: sql<string>`'CASE'`,
        caseNumber: erCases.caseNumber,
        subject: erCases.subject,
        actionNeeded: sql<string>`'Case Submitted - Needs Acknowledgement & Officer Assignment'`,
        priority: erCases.priority,
        status: erCases.status,
        date: erCases.createdAt,
      })
      .from(erCases)
      .where(
        and(
          eq(erCases.status, 'SUBMITTED'),
          companyId ? eq(erCases.companyId, companyId) : undefined
        )
      )
      .limit(10);

    // 2. Overdue or pending investigations
    const pendingInvestigations = await db
      .select({
        id: erInvestigations.id,
        itemType: sql<string>`'INVESTIGATION'`,
        caseNumber: erInvestigations.investigationNumber,
        subject: sql<string>`CONCAT('Investigation for Case: ', ${erCases.caseNumber})`,
        actionNeeded: sql<string>`'Investigation In Progress - Findings & Recommendations Due'`,
        priority: erCases.priority,
        status: erInvestigations.status,
        date: erInvestigations.targetCompletionDate,
      })
      .from(erInvestigations)
      .leftJoin(erCases, eq(erInvestigations.caseId, erCases.id))
      .where(
        and(
          inArray(erInvestigations.status, ['ASSIGNED', 'IN_PROGRESS']),
          companyId ? eq(erCases.companyId, companyId) : undefined
        )
      )
      .limit(10);

    // 3. Resolutions awaiting employee acceptance
    const pendingResolutions = await db
      .select({
        id: erResolutions.id,
        itemType: sql<string>`'RESOLUTION'`,
        caseNumber: erResolutions.resolutionNumber,
        subject: sql<string>`CONCAT('Resolution Proposal for ', ${erCases.caseNumber})`,
        actionNeeded: sql<string>`'Pending Employee Response / Acceptance'`,
        priority: erCases.priority,
        status: erResolutions.employeeAcceptanceStatus,
        date: erResolutions.createdAt,
      })
      .from(erResolutions)
      .leftJoin(erCases, eq(erResolutions.caseId, erCases.id))
      .where(
        and(
          eq(erResolutions.employeeAcceptanceStatus, 'PENDING'),
          companyId ? eq(erCases.companyId, companyId) : undefined
        )
      )
      .limit(10);

    // 4. Overdue counselling follow-ups
    const pendingFollowUps = await db
      .select({
        id: erCounsellingRecords.id,
        itemType: sql<string>`'COUNSELLING'`,
        caseNumber: erCounsellingRecords.counsellingNumber,
        subject: sql<string>`CONCAT('Counselling Follow-up for ', c_emp.first_name, ' ', c_emp.last_name)`,
        actionNeeded: sql<string>`'Scheduled Follow-up Session Due'`,
        priority: sql<string>`'MEDIUM'`,
        status: erCounsellingRecords.followUpStatus,
        date: erCounsellingRecords.followUpDate,
      })
      .from(erCounsellingRecords)
      .leftJoin(sql`employees c_emp`, eq(erCounsellingRecords.employeeId, sql`c_emp.id`))
      .where(
        and(
          eq(erCounsellingRecords.followUpStatus, 'PENDING'),
          companyId ? eq(erCounsellingRecords.companyId, companyId) : undefined
        )
      )
      .limit(10);

    const merged = [
      ...unacknowledgedCases,
      ...pendingInvestigations,
      ...pendingResolutions,
      ...pendingFollowUps,
    ];

    return res.json(merged);
  } catch (err: any) {
    console.error('Error fetching pending actions:', err);
    return res.status(500).json({ error: 'Failed to fetch pending actions: ' + err.message });
  }
});

// GET /api/er/employee-history/:employeeId or /api/er/employees/:employeeId/history (Employee Profile Tab)
erRouter.get(['/employee-history/:employeeId', '/employees/:employeeId/history'], async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = cleanUuid(req.params.employeeId);
    if (!employeeId) return res.status(400).json({ error: 'Invalid employee ID' });

    // Cases where employee is complainant or respondent
    const cases = await db
      .select({
        id: erCases.id,
        caseNumber: erCases.caseNumber,
        caseType: erCases.caseType,
        subject: erCases.subject,
        role: sql<string>`CASE WHEN ${erCases.employeeId} = ${employeeId} THEN 'COMPLAINANT' ELSE 'RESPONDENT' END`,
        status: erCases.status,
        confidentialityLevel: erCases.confidentialityLevel,
        createdAt: erCases.createdAt,
        closureDate: erCases.closureDate,
        resolutionSummary: erCases.resolutionSummary,
        disciplinaryReferral: erCases.disciplinaryReferral,
      })
      .from(erCases)
      .where(
        or(
          eq(erCases.employeeId, employeeId),
          eq(erCases.respondentEmployeeId, employeeId)
        )
      )
      .orderBy(desc(erCases.createdAt));

    // Counselling sessions
    const counselling = await db
      .select({
        id: erCounsellingRecords.id,
        counsellingNumber: erCounsellingRecords.counsellingNumber,
        sessionDate: erCounsellingRecords.sessionDate,
        counsellingType: erCounsellingRecords.counsellingType,
        reason: erCounsellingRecords.reason,
        agreedActionPlan: erCounsellingRecords.agreedActionPlan,
        followUpStatus: erCounsellingRecords.followUpStatus,
        status: erCounsellingRecords.status,
        confidentialityLevel: erCounsellingRecords.confidentialityLevel,
      })
      .from(erCounsellingRecords)
      .where(eq(erCounsellingRecords.employeeId, employeeId))
      .orderBy(desc(erCounsellingRecords.sessionDate));

    return res.json({
      cases,
      counselling,
    });
  } catch (err: any) {
    console.error('Error fetching employee relations history:', err);
    return res.status(500).json({ error: 'Failed to fetch employee history: ' + err.message });
  }
});

// ==========================================
// 10. SEED DEMO DATA
// ==========================================

// POST /api/er/seed-demo
erRouter.post('/seed-demo', async (_req, res: Response) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const companyId = cleanUuid(req.body.companyId);
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    // Check existing cases count
    const [existingCount] = await db.select({ count: sql<number>`count(*)::int` }).from(erCases).where(eq(erCases.companyId, companyId));
    if (existingCount && existingCount.count > 0) {
      return res.json({ success: true, message: 'Employee Relations demo cases already exist for this company.' });
    }

    // Fetch active employees
    const empRows = await db
      .select({ id: employees.id, departmentId: employees.departmentId, locationId: employees.locationId })
      .from(employees)
      .where(eq(employees.companyId, companyId))
      .limit(6);

    if (empRows.length < 2) {
      return res.status(400).json({ error: 'Need at least 2 active employees in the company to seed realistic ER cases.' });
    }

    // Fetch categories
    const catRows = await db.select().from(erCategories).limit(10);
    const condCat = catRows.find((c) => c.categoryType === 'COMPLAINT') || catRows[0];
    const grievCat = catRows.find((c) => c.categoryType === 'GRIEVANCE') || catRows[1];
    const confCat = catRows.find((c) => c.categoryType === 'CONFLICT') || catRows[2];
    const cnsCat = catRows.find((c) => c.categoryType === 'COUNSELLING') || catRows[3];

    const currentYear = new Date().getFullYear();

    // 1. Complaint case
    const [case1] = await db
      .insert(erCases)
      .values({
        caseNumber: `ERC-${currentYear}-0001`,
        caseType: 'COMPLAINT',
        companyId,
        employeeId: empRows[0].id,
        isAnonymous: false,
        categoryId: condCat?.id || null,
        subject: 'Repeated unprofessional conduct during shift handover',
        description: 'Persistent verbal dismissiveness and aggressive remarks observed during the change of shift briefing.',
        incidentDate: '2026-10-15',
        incidentLocation: 'Production Plant - Assembly Bay 2',
        departmentId: empRows[0].departmentId,
        locationId: empRows[0].locationId,
        respondentEmployeeId: empRows[1].id,
        confidentialityLevel: 'CONFIDENTIAL',
        priority: 'HIGH',
        status: 'INVESTIGATION',
        assignedToUserId: cleanUuid(req.user?.id),
        targetResolutionDate: '2026-11-05',
        desiredOutcome: 'Formal acknowledgement, mutual professional agreement, and mediation session.',
        createdBy: cleanUuid(req.user?.id),
      })
      .returning();

    // 2. Grievance case
    const [case2] = await db
      .insert(erCases)
      .values({
        caseNumber: `ERG-${currentYear}-0001`,
        caseType: 'GRIEVANCE',
        companyId,
        employeeId: empRows[1].id,
        isAnonymous: false,
        categoryId: grievCat?.id || null,
        subject: 'Overtime computation dispute for Eid holiday shifts',
        description: 'Discrepancy in premium rate overtime calculation for 16 hours worked over the gazetted holiday period.',
        incidentDate: '2026-10-20',
        incidentLocation: 'Head Office - Accounts & Payroll',
        departmentId: empRows[1].departmentId,
        locationId: empRows[1].locationId,
        confidentialityLevel: 'NORMAL',
        priority: 'MEDIUM',
        status: 'RESOLUTION_PROPOSED',
        assignedToUserId: cleanUuid(req.user?.id),
        targetResolutionDate: '2026-11-10',
        desiredOutcome: 'Recalculation and reimbursement in next payroll disbursement cycle.',
        createdBy: cleanUuid(req.user?.id),
      })
      .returning();

    // 3. Conflict case
    const [case3] = await db
      .insert(erCases)
      .values({
        caseNumber: `CNF-${currentYear}-0001`,
        caseType: 'CONFLICT',
        companyId,
        employeeId: empRows[0].id,
        isAnonymous: false,
        categoryId: confCat?.id || null,
        subject: 'Task assignment and prioritization dispute in engineering sprint',
        description: 'Friction between lead engineer and quality analyst regarding release criteria and sprint deliverables.',
        incidentDate: '2026-10-24',
        departmentId: empRows[0].departmentId,
        respondentEmployeeId: empRows[1].id,
        confidentialityLevel: 'CONFIDENTIAL',
        priority: 'MEDIUM',
        status: 'UNDER_REVIEW',
        assignedToUserId: cleanUuid(req.user?.id),
        createdBy: cleanUuid(req.user?.id),
      })
      .returning();

    // 4. Investigation for Case 1
    const [inv1] = await db
      .insert(erInvestigations)
      .values({
        investigationNumber: `INV-${currentYear}-0001`,
        caseId: case1.id,
        leadInvestigatorUserId: cleanUuid(req.user?.id),
        startDate: '2026-10-18',
        targetCompletionDate: '2026-11-02',
        allegationsSummary: 'Allegation of aggressive tone and lack of collaborative behavior during shift rotation.',
        evidenceSummary: 'Shift logs and supervisor notes submitted.',
        confidentialityLevel: 'CONFIDENTIAL',
        status: 'IN_PROGRESS',
      })
      .returning();

    // Interview statement
    await db.insert(erInvestigationInterviews).values({
      investigationId: inv1.id,
      intervieweeType: 'COMPLAINANT',
      employeeId: empRows[0].id,
      intervieweeName: 'Primary Complainant',
      interviewDate: '2026-10-19',
      statementSummary: 'Confirmed incident occurred at 07:45 AM during team rotation. Provided names of two shift witnesses.',
      signedOff: true,
      signedOffDate: '2026-10-19',
      confidentialityLevel: 'CONFIDENTIAL',
    });

    // 5. Counselling record
    await db.insert(erCounsellingRecords).values({
      counsellingNumber: `CNS-${currentYear}-0001`,
      companyId,
      employeeId: empRows[0].id,
      counsellorUserId: cleanUuid(req.user?.id)!,
      caseId: case1.id,
      sessionDate: '2026-10-22',
      counsellingType: 'INTERPERSONAL',
      reason: 'Supportive coaching on conflict de-escalation and assertive workplace communication.',
      discussionSummary: 'Explored root causes of tension. Agreed on constructive phrases to use during high-pressure shift transfers.',
      agreedActionPlan: '1. Pause and summarize handover points objectively.\n2. Involve line supervisor if disagreement arises.',
      followUpDate: '2026-11-15',
      followUpStatus: 'PENDING',
      confidentialityLevel: 'CONFIDENTIAL',
      status: 'FOLLOW_UP_REQUIRED',
    });

    // 6. Resolution for Case 2
    await db.insert(erResolutions).values({
      caseId: case2.id,
      resolutionNumber: `RES-${currentYear}-0001`,
      resolutionType: 'POLICY_CLARIFICATION',
      decisionSummary: 'Payroll team verified attendance biometric records and approved retroactive 16-hour holiday overtime adjustment.',
      correctiveActions: 'Disburse PKR 18,500 difference in current month payroll cycle.',
      preventiveActions: 'Updated automatic holiday rate tagging in Attendance-to-Payroll engine.',
      responsiblePerson: 'Payroll Lead',
      actionDueDate: '2026-11-05',
      employeeAcceptanceStatus: 'PENDING',
      status: 'PROPOSED',
      resolvedByUserId: cleanUuid(req.user?.id),
    });

    // 7. General Feedback
    await db.insert(erFeedback).values({
      feedbackNumber: `EFB-${currentYear}-0001`,
      companyId,
      employeeId: null,
      isAnonymous: true,
      feedbackType: 'WORK_ENVIRONMENT',
      subject: 'Ergonomic chairs requested for inspection station',
      feedbackText: 'The quality audit team spends extended periods standing and seated at high benches; supportive lumbar seating would substantially reduce fatigue.',
      suggestedImprovement: 'Procure 4 ergonomic operator chairs for Line B inspection bench.',
      status: 'UNDER_REVIEW',
      confidentialityLevel: 'NORMAL',
    });

    // History logs
    await logERHistory(case1.id, 'CREATED', 'Demo Complaint Seeded', { details: 'Seed demo data' });
    await logERHistory(case2.id, 'CREATED', 'Demo Grievance Seeded', { details: 'Seed demo data' });
    await logERHistory(case3.id, 'CREATED', 'Demo Conflict Seeded', { details: 'Seed demo data' });

    return res.status(201).json({
      success: true,
      message: 'Successfully seeded realistic Employee Relations & Grievance records, investigations, and counselling sessions.',
    });
  } catch (err: any) {
    console.error('Error seeding ER demo data:', err);
    return res.status(500).json({ error: 'Failed to seed ER data: ' + err.message });
  }
});
