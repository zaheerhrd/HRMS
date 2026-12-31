import { Router } from 'express';
import { and, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  approvalLevels,
  approvalWorkflows,
  auditLogs,
  companies,
  costCentres,
  bankMasters,
  religionMasters,
  nationalityMasters,
  provinceMasters,
  cityMasters,
  employeeAddresses,
  employeeBankAccounts,
  departments,
  designations,
  documentTemplates,
  employeeCategories,
  employees,
  employmentTypes,
  grades,
  holidays,
  hrPolicies,
  jobPositions,
  locations,
  permissions,
  reportingHierarchies,
  rolePermissions,
  roles,
  salaryStructures,
  sections,
  shifts,
  employeeWeeklyOffRules,
  systemSettings,
  userRoles,
  users,
  weeklyOffRules,
  workCalendars,
} from '../db/schema.ts';
import { logAudit } from '../middleware/audit.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import {
  resolveEmployeeWeeklyOff,
  parseWeeklyOffDays,
  processEmployeeDailyAttendance,
} from './attendanceEngine.ts';
import { employeeRouter } from './employeeRoutes.ts';
import { recruitmentRouter } from './recruitmentRoutes.ts';
import { onboardingRouter } from './onboardingRoutes.ts';
import { attendanceRouter } from './attendanceRoutes.ts';
import {
  leaveRouter,
  LEAVE_CYCLE_SETTING_KEY,
  normalizeLeaveCycleType,
  setCompanyLeaveCycle,
} from './leaveRoutes.ts';
import { payrollRouter } from './payrollRoutes.ts';
import { performanceRouter } from './performanceRoutes.ts';
import { trainingRouter } from './trainingRoutes.ts';
import { movementRouter } from './movementRoutes.ts';
import { assetRouter } from './assetRoutes.ts';
import { loanRouter } from './loanRoutes.ts';
import { bulkImportRouter } from './bulkImport/routes.ts';
import { fiscalYearRouter } from './fiscalYearRoutes.ts';
import { deviceIntegrationRouter } from './deviceIntegrationRoutes.ts';
import { erRouter } from './erRoutes.ts';
import { disciplineRouter } from './disciplineRoutes.ts';
import { separationRouter } from './separationRoutes.ts';
import { complianceRouter } from './complianceRoutes.ts';
import { safetyRouter } from './safetyRoutes.ts';
import { documentRouter } from './documentRoutes.ts';
import { benefitRouter } from './benefitRoutes.ts';
import { analyticsRouter } from './analyticsRoutes.ts';
import { essRouter } from './essRoutes.ts';
import { mssRouter } from './mssRoutes.ts';
import { notificationRouter } from './notificationRoutes.ts';
import { adminSecurityRouter } from './adminSecurityRoutes.ts';
import { sqlImportRouter } from './routes/sqlImportRoutes.ts';
import { attachmentRouter } from './attachmentRoutes.ts';
import { accountingIntegrationRouter } from './accountingIntegrationRoutes.ts';
import { hrLettersRouter } from './hrLettersRoutes.ts';
import { getGranularPermissionCatalog, setRolePermissionsByCodesOrIds } from './services/rbacCatalogService.ts';
import { sanitizeUuid, sanitizeString, sanitizeDate, sanitizeNumber, isValidUuid, sanitizeCompanyId } from './utils/sanitize.ts';
import { previewApprovalHierarchy, getCentralPendingApprovals, executeUniversalApprovalAction } from './workflowEngine.ts';

export const apiRouter = Router();

// Mount Central HRMS Administration & Security Management routes
apiRouter.use(adminSecurityRouter);
apiRouter.use('/admin/sql-import', sqlImportRouter);



// Mount Employee Master / Personnel routes
apiRouter.use(employeeRouter);
apiRouter.use('/personnel', employeeRouter);

// Mount Recruitment & Hiring routes (Phase 3)
apiRouter.use('/recruitment', recruitmentRouter);

// Mount Employee Onboarding & Joining routes (Phase 4)
apiRouter.use('/onboarding', onboardingRouter);

// Mount Attendance & Time Management routes (Phase 5)
apiRouter.use('/attendance', attendanceRouter);
apiRouter.use('/attendance', deviceIntegrationRouter);

// Mount Leave Management routes (Phase 6)
apiRouter.use('/leave', leaveRouter);

// Mount Payroll & Compensation routes (Phase 7)
apiRouter.use('/payroll', payrollRouter);

// Mount Performance Management & Appraisal routes (Phase 8)
apiRouter.use('/performance', performanceRouter);

// Mount Training & Development routes (Phase 9)
apiRouter.use('/training', trainingRouter);

// Mount Employee Movement & Career routes (Phase 10)
apiRouter.use('/movement', movementRouter);

// Mount Employee Assets & Company Property routes (Phase 11)
apiRouter.use('/assets', assetRouter);

// Mount Employee Loans, Advances & Recoveries routes (Phase 12)
apiRouter.use('/loans', loanRouter);

// Mount Employee Relations & Grievances routes (Phase 13)
apiRouter.use('/er', erRouter);

// Mount Discipline & Disciplinary Management routes (Phase 14)
apiRouter.use('/discipline', disciplineRouter);

// Mount Employee Lifecycle & Separation routes (Phase 15)
apiRouter.use('/separation', separationRouter);

// Mount Statutory & Legal Compliance Management routes (Phase 16)
apiRouter.use('/compliance', complianceRouter);

// Mount Health, Safety & Welfare Management routes (Phase 17)
apiRouter.use('/safety', safetyRouter);

// Mount Employee Documents & Digital Records Management routes (Phase 19)
apiRouter.use('/documents', documentRouter);

// Mount HR Finance & Benefits Administration routes (Phase 20)
apiRouter.use('/benefits', benefitRouter);

// Mount HR Reporting & Analytics routes (Phase 21)
apiRouter.use('/analytics', analyticsRouter);

// Mount Official HR Certificates & Letters routes (HR-LTR-01 .. HR-LTR-10)
apiRouter.use('/hr-letters', hrLettersRouter);

// Mount Centralized Bulk Data Import routes (Phase 13)
apiRouter.use('/bulk-import', bulkImportRouter);

// Mount Centralized Fiscal Year & Period Management routes
apiRouter.use('/fiscal-years', fiscalYearRouter);

// Mount Employee Self-Service (ESS) Portal routes (Phase 18)
apiRouter.use('/ess', essRouter);

// Mount Manager / HOD Self-Service (MSS) Portal routes
apiRouter.use('/mss', mssRouter);

// Mount Centralized Notifications & Communication routes (Phase 1)
apiRouter.use(notificationRouter);

// Mount Centralized Document & File Attachments routes
apiRouter.use('/attachments', attachmentRouter);

// Mount Financial Accounting, General Ledger & ERP Integration routes (Phase 22)
apiRouter.use('/accounting', accountingIntegrationRouter);


// ==========================================
// CURRENT USER / AUTH PROFILE
// ==========================================
apiRouter.get('/auth/me', async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.json({ user: null });
    }

    // Get user roles
    const assignedRoles = await db
      .select({
        roleId: roles.id,
        roleCode: roles.roleCode,
        roleName: roles.roleName,
        isSuperAdmin: users.isSuperAdmin,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .innerJoin(users, eq(userRoles.userId, users.id))
      .where(eq(userRoles.userId, req.dbUser.id));

    res.json({
      user: req.dbUser,
      roles: assignedRoles,
    });
  } catch (error: any) {
    console.error('Error fetching auth user:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch user' });
  }
});

// ==========================================
// DASHBOARD STATS
// ==========================================
apiRouter.get('/dashboard/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    const companyCount = await db.select({ count: sql<number>`count(*)` }).from(companies);
    
    let locQuery = db.select({ count: sql<number>`count(*)` }).from(locations);
    let deptQuery = db.select({ count: sql<number>`count(*)` }).from(departments);
    let posQuery = db.select({ count: sql<number>`count(*)` }).from(jobPositions);
    let gradeQuery = db.select({ count: sql<number>`count(*)` }).from(grades);
    let shiftQuery = db.select({ count: sql<number>`count(*)` }).from(shifts);
    let policyQuery = db.select({ count: sql<number>`count(*)` }).from(hrPolicies);
    let templateQuery = db.select({ count: sql<number>`count(*)` }).from(documentTemplates);
    let workflowQuery = db.select({ count: sql<number>`count(*)` }).from(approvalWorkflows);
    let empQuery = db.select({ count: sql<number>`count(*)` }).from(employees);

    if (companyId) {
      locQuery = locQuery.where(or(eq(locations.companyId, companyId), isNull(locations.companyId))) as any;
      deptQuery = deptQuery.where(or(eq(departments.companyId, companyId), isNull(departments.companyId))) as any;
      posQuery = posQuery.where(or(eq(jobPositions.companyId, companyId), isNull(jobPositions.companyId))) as any;
      gradeQuery = gradeQuery.where(or(eq(grades.companyId, companyId), isNull(grades.companyId))) as any;
      shiftQuery = shiftQuery.where(or(eq(shifts.companyId, companyId), isNull(shifts.companyId))) as any;
      policyQuery = policyQuery.where(or(eq(hrPolicies.companyId, companyId), isNull(hrPolicies.companyId))) as any;
      templateQuery = templateQuery.where(or(eq(documentTemplates.companyId, companyId), isNull(documentTemplates.companyId))) as any;
      workflowQuery = workflowQuery.where(or(eq(approvalWorkflows.companyId, companyId), isNull(approvalWorkflows.companyId))) as any;
      empQuery = empQuery.where(eq(employees.companyId, companyId)) as any;
    }

    const [locs] = await locQuery;
    const [depts] = await deptQuery;
    const [positions] = await posQuery;
    const [gradList] = await gradeQuery;
    const [shiftList] = await shiftQuery;
    const [polList] = await policyQuery;
    const [tempList] = await templateQuery;
    const [wfList] = await workflowQuery;
    const [empCount] = await empQuery;
    const [totalAudit] = await db.select({ count: sql<number>`count(*)` }).from(auditLogs);

    res.json({
      companies: Number(companyCount[0]?.count || 0),
      employees: Number(empCount?.count || 0),
      locations: Number(locs?.count || 0),
      departments: Number(depts?.count || 0),
      positions: Number(positions?.count || 0),
      grades: Number(gradList?.count || 0),
      shifts: Number(shiftList?.count || 0),
      policies: Number(polList?.count || 0),
      templates: Number(tempList?.count || 0),
      workflows: Number(wfList?.count || 0),
      auditLogs: Number(totalAudit?.count || 0),
    });
  } catch (error: any) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({ error: error.message || 'Failed to load stats' });
  }
});

// Helper to sanitize incoming payload strings, ensuring empty strings are converted to null for UUID/date/optional fields
function cleanEmpty<T>(val: T): T | null {
  if (val === '' || val === undefined) return null;
  return val;
}

function cleanCompanyId(val: any, existingVal?: string | null): string | null {
  const sanitized = sanitizeCompanyId(val, existingVal);
  return sanitized.value;
}

function cleanNullable<T = string | null>(val: any, existingVal?: T): any {
  if (val === undefined) return existingVal !== undefined ? existingVal : null;
  if (val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined' || trimmed === 'ALL' || trimmed === 'COMMON') return null;
    return trimmed;
  }
  return val;
}


// ==========================================
// 2. COMPANIES
// ==========================================
apiRouter.get('/companies', async (req: AuthRequest, res) => {
  try {
    const search = req.query.search as string;
    const status = req.query.status as string;

    let query = db.select().from(companies);
    const conditions = [];

    // Enforce multi-tenant scoping: if user is not SUPER_ADMIN/SYS_ADMIN or GLOBAL scope, restrict to authorized companies
    const isSuperAdmin = req.dbUser?.isSuperAdmin || (req.effectiveAccess?.roles || []).some(
      (r: any) => r.roleCode === 'SUPER_ADMIN' || r.roleCode === 'SYS_ADMIN'
    ) || req.dbUser?.dataScope === 'ALL';

    if (!isSuperAdmin) {
      const allowedIds: string[] = (req.effectiveAccess?.dataScopes?.authorizedCompanies || []).map((c: any) => c.id);
      const userCompanyId = req.dbUser?.companyId || req.effectiveAccess?.user?.companyId;
      if (userCompanyId && !allowedIds.includes(userCompanyId)) {
        allowedIds.push(userCompanyId);
      }
      if (allowedIds.length > 0) {
        conditions.push(inArray(companies.id, allowedIds));
      }
    }

    if (search) {
      conditions.push(
        or(
          ilike(companies.companyName, `%${search}%`),
          ilike(companies.companyCode, `%${search}%`),
          ilike(companies.legalName, `%${search}%`),
          ilike(companies.city, `%${search}%`)
        )
      );
    }
    if (status) {
      conditions.push(eq(companies.status, status));
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(companies.companyName);
    const cycleSettings = await db
      .select({ companyId: systemSettings.companyId, settingValue: systemSettings.settingValue })
      .from(systemSettings)
      .where(eq(systemSettings.settingKey, LEAVE_CYCLE_SETTING_KEY));
    const cycleMap = new Map(
      cycleSettings
        .filter((s) => s.companyId)
        .map((s) => [s.companyId as string, normalizeLeaveCycleType(s.settingValue)])
    );

    res.json(
      list.map((c) => ({
        ...c,
        leaveCycleType: cycleMap.get(c.id) || 'CALENDAR_YEAR',
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch companies' });
  }
});

apiRouter.post('/companies', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.companyCode || !body.companyName || !body.legalName || !body.address || !body.city || !body.province) {
      return res.status(400).json({ error: 'Required fields missing: companyCode, companyName, legalName, address, city, province' });
    }

    // Check unique code
    const existing = await db.select().from(companies).where(eq(companies.companyCode, body.companyCode.toUpperCase()));
    if (existing.length > 0) {
      return res.status(400).json({ error: `Company code "${body.companyCode}" is already in use` });
    }

    const [newComp] = await db.insert(companies)
      .values({
        companyCode: body.companyCode.toUpperCase().trim(),
        companyName: body.companyName.trim(),
        legalName: body.legalName.trim(),
        registrationNumber: cleanNullable(body.registrationNumber),
        ntn: cleanNullable(body.ntn),
        strn: cleanNullable(body.strn),
        address: body.address.trim(),
        city: body.city.trim(),
        province: body.province.trim(),
        country: body.country?.trim() || 'Pakistan',
        phone: cleanNullable(body.phone),
        email: cleanNullable(body.email),
        status: body.status || 'ACTIVE',
        effectiveFrom: cleanNullable(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: cleanNullable(body.effectiveTo),
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    let leaveCycleType: 'CALENDAR_YEAR' | 'FISCAL_YEAR' = 'CALENDAR_YEAR';
    if (body.leaveCycleType) {
      leaveCycleType = await setCompanyLeaveCycle(newComp.id, body.leaveCycleType, req.dbUser?.id || null);
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'companies',
      recordId: newComp.id,
      newState: { ...newComp, leaveCycleType },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ ...newComp, leaveCycleType });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create company' });
  }
});

apiRouter.put('/companies/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(companies).where(eq(companies.id, id));
    if (!existing) {
      return res.status(404).json({ error: 'Company not found' });
    }

    const [updated] = await db.update(companies)
      .set({
        companyName: body.companyName?.trim() || existing.companyName,
        legalName: body.legalName?.trim() || existing.legalName,
        registrationNumber: cleanNullable(body.registrationNumber, existing.registrationNumber),
        ntn: cleanNullable(body.ntn, existing.ntn),
        strn: cleanNullable(body.strn, existing.strn),
        address: body.address?.trim() || existing.address,
        city: body.city?.trim() || existing.city,
        province: body.province?.trim() || existing.province,
        country: body.country?.trim() || existing.country,
        phone: cleanNullable(body.phone, existing.phone),
        email: cleanNullable(body.email, existing.email),
        status: body.status || existing.status,
        effectiveFrom: cleanNullable(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: cleanNullable(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(companies.id, id))
      .returning();

    let leaveCycleType = body.leaveCycleType ? normalizeLeaveCycleType(body.leaveCycleType) : undefined;
    if (body.leaveCycleType) {
      leaveCycleType = await setCompanyLeaveCycle(id, body.leaveCycleType, req.dbUser?.id || null);
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'companies',
      recordId: id,
      previousState: existing,
      newState: { ...updated, leaveCycleType },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ ...updated, ...(leaveCycleType ? { leaveCycleType } : {}) });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update company' });
  }
});

apiRouter.patch('/companies/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['ACTIVE', 'INACTIVE'].includes(status)) {
      return res.status(400).json({ error: 'Status must be ACTIVE or INACTIVE' });
    }

    const [existing] = await db.select().from(companies).where(eq(companies.id, id));
    if (!existing) {
      return res.status(404).json({ error: 'Company not found' });
    }

    const [updated] = await db.update(companies)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(companies.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'companies',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change company status' });
  }
});

// ==========================================
// 3. LOCATIONS / PLANTS
// ==========================================
apiRouter.get('/locations', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const search = req.query.search as string;
    const status = req.query.status as string;

    let query = db.select({
      id: locations.id,
      companyId: locations.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationCode: locations.locationCode,
      locationName: locations.locationName,
      locationType: locations.locationType,
      address: locations.address,
      city: locations.city,
      province: locations.province,
      country: locations.country,
      phone: locations.phone,
      email: locations.email,
      status: locations.status,
      effectiveFrom: locations.effectiveFrom,
      effectiveTo: locations.effectiveTo,
    })
    .from(locations)
    .leftJoin(companies, eq(locations.companyId, companies.id));

    const conditions = [];
    if (companyId) conditions.push(or(eq(locations.companyId, companyId), isNull(locations.companyId)));
    if (status) conditions.push(eq(locations.status, status));
    if (search) {
      conditions.push(
        or(
          ilike(locations.locationName, `%${search}%`),
          ilike(locations.locationCode, `%${search}%`),
          ilike(locations.city, `%${search}%`),
          ilike(locations.locationType, `%${search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(locations.locationName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch locations' });
  }
});

apiRouter.post('/locations', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.locationCode || !body.locationName || !body.locationType || !body.address || !body.city || !body.province) {
      return res.status(400).json({ error: 'Required fields missing: locationCode, locationName, locationType, address, city, province' });
    }

    const sanitizedCompany = sanitizeCompanyId(body.companyId);
    if (!sanitizedCompany.isValid) {
      return res.status(400).json({ error: 'Valid company UUID required' });
    }
    const targetCompanyId = sanitizedCompany.value;

    // Check unique code within company or shared
    const existing = await db.select().from(locations).where(
      and(
        targetCompanyId ? eq(locations.companyId, targetCompanyId) : isNull(locations.companyId),
        eq(locations.locationCode, body.locationCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Location code "${body.locationCode}" already exists` });
    }

    const [newLoc] = await db.insert(locations)
      .values({
        companyId: targetCompanyId,
        locationCode: body.locationCode.toUpperCase().trim(),
        locationName: body.locationName.trim(),
        locationType: body.locationType,
        address: body.address.trim(),
        city: body.city.trim(),
        province: body.province.trim(),
        country: body.country?.trim() || 'Pakistan',
        phone: sanitizeString(body.phone),
        email: sanitizeString(body.email),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id) || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'locations',
      recordId: newLoc.id,
      newState: newLoc,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newLoc);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create location' });
  }
});

apiRouter.put('/locations/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    if (!isValidUuid(id)) {
      return res.status(400).json({ error: 'Valid location UUID required' });
    }

    const [existing] = await db.select().from(locations).where(eq(locations.id, id));
    if (!existing) return res.status(404).json({ error: 'Location not found' });

    let nextCompanyId: string | null = existing.companyId;
    if (body.companyId !== undefined) {
      const sanitizedCompany = sanitizeCompanyId(body.companyId, existing.companyId);
      if (!sanitizedCompany.isValid) {
        return res.status(400).json({ error: 'Valid company UUID required' });
      }
      nextCompanyId = sanitizedCompany.value;
    }

    const nextLocationCode = typeof body.locationCode === 'string' && body.locationCode.trim()
      ? body.locationCode.toUpperCase().trim()
      : existing.locationCode;

    // Check unique constraint if companyId or code changes
    if (nextCompanyId !== existing.companyId || nextLocationCode !== existing.locationCode) {
      const duplicates = await db.select({ id: locations.id }).from(locations).where(
        and(
          ne(locations.id, id),
          nextCompanyId ? eq(locations.companyId, nextCompanyId) : isNull(locations.companyId),
          eq(locations.locationCode, nextLocationCode)
        )
      );
      if (duplicates.length > 0) {
        return res.status(400).json({ error: `Location code "${nextLocationCode}" already exists for this scope` });
      }
    }

    // Safeguard update payload so undefined is NEVER passed into Drizzle .set()
    const updatePayload = {
      companyId: nextCompanyId,
      locationCode: nextLocationCode,
      locationName: typeof body.locationName === 'string' && body.locationName.trim() ? body.locationName.trim() : existing.locationName,
      locationType: typeof body.locationType === 'string' && body.locationType.trim() ? body.locationType.trim() : existing.locationType,
      address: typeof body.address === 'string' && body.address.trim() ? body.address.trim() : existing.address,
      city: typeof body.city === 'string' && body.city.trim() ? body.city.trim() : existing.city,
      province: typeof body.province === 'string' && body.province.trim() ? body.province.trim() : existing.province,
      country: typeof body.country === 'string' && body.country.trim() ? body.country.trim() : (existing.country || 'Pakistan'),
      phone: sanitizeString(body.phone, existing.phone),
      email: sanitizeString(body.email, existing.email),
      status: typeof body.status === 'string' && body.status.trim() ? body.status.trim() : existing.status,
      effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
      effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
      updatedAt: new Date(),
      updatedBy: sanitizeUuid(req.dbUser?.id) || null,
    };

    const [updated] = await db.update(locations)
      .set(updatePayload)
      .where(eq(locations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'locations',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update location' });
  }
});

apiRouter.patch('/locations/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!isValidUuid(id)) {
      return res.status(400).json({ error: 'Valid location UUID required' });
    }

    const [existing] = await db.select().from(locations).where(eq(locations.id, id));
    if (!existing) return res.status(404).json({ error: 'Location not found' });

    const newStatus = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const updatedByVal = sanitizeUuid(req.dbUser?.id) || null;

    const [updated] = await db.update(locations)
      .set({
        status: newStatus,
        updatedAt: new Date(),
        updatedBy: updatedByVal,
      })
      .where(eq(locations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: newStatus === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'locations',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change location status' });
  }
});

// ==========================================
// 4. DEPARTMENTS
// ==========================================
apiRouter.get('/departments', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const search = req.query.search as string;
    const status = req.query.status as string;

    const conditions = [];
    if (companyId) {
      conditions.push(or(eq(departments.companyId, companyId), isNull(departments.companyId)));
    }
    if (status) conditions.push(eq(departments.status, status));
    if (search) {
      conditions.push(
        or(
          ilike(departments.departmentName, `%${search}%`),
          ilike(departments.departmentCode, `%${search}%`)
        )
      );
    }

    let query = db.select({
      id: departments.id,
      companyId: departments.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationId: departments.locationId,
      locationName: locations.locationName,
      departmentCode: departments.departmentCode,
      departmentName: departments.departmentName,
      parentDepartmentId: departments.parentDepartmentId,
      departmentHeadEmployeeId: departments.departmentHeadEmployeeId,
      departmentHeadName: employees.fullName,
      departmentHeadCode: employees.employeeId,
      costCenterId: departments.costCenterId,
      status: departments.status,
      isCommon: sql<boolean>`CASE WHEN ${departments.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: departments.effectiveFrom,
      effectiveTo: departments.effectiveTo,
    })
    .from(departments)
    .leftJoin(companies, eq(departments.companyId, companies.id))
    .leftJoin(locations, eq(departments.locationId, locations.id))
    .leftJoin(employees, eq(departments.departmentHeadEmployeeId, employees.id));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(departments.departmentName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch departments' });
  }
});

apiRouter.post('/departments', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.departmentCode || !body.departmentName) {
      return res.status(400).json({ error: 'Required fields missing: departmentCode, departmentName' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);

    // Check unique code within company or global pool
    const existing = await db.select().from(departments).where(
      and(
        targetCompanyId ? eq(departments.companyId, targetCompanyId) : isNull(departments.companyId),
        eq(departments.departmentCode, body.departmentCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Department code "${body.departmentCode}" already exists in this scope` });
    }

    const [newDept] = await db.insert(departments)
      .values({
        companyId: targetCompanyId,
        locationId: sanitizeUuid(body.locationId),
        departmentCode: body.departmentCode.toUpperCase().trim(),
        departmentName: body.departmentName.trim(),
        parentDepartmentId: sanitizeUuid(body.parentDepartmentId),
        departmentHeadEmployeeId: sanitizeUuid(body.departmentHeadEmployeeId),
        costCenterId: sanitizeUuid(body.costCenterId),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'departments',
      recordId: newDept.id,
      newState: newDept,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newDept);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create department' });
  }
});

apiRouter.put('/departments/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(departments).where(eq(departments.id, id));
    if (!existing) return res.status(404).json({ error: 'Department not found' });

    // Prevent cycle in hierarchy
    if (body.parentDepartmentId === id) {
      return res.status(400).json({ error: 'A department cannot be its own parent' });
    }

    const nextCompanyId = sanitizeUuid(body.companyId, existing.companyId);

    const [updated] = await db.update(departments)
      .set({
        companyId: nextCompanyId,
        locationId: sanitizeUuid(body.locationId, existing.locationId),
        departmentName: body.departmentName?.trim() || existing.departmentName,
        parentDepartmentId: body.parentDepartmentId !== undefined ? sanitizeUuid(body.parentDepartmentId) : existing.parentDepartmentId,
        departmentHeadEmployeeId: body.departmentHeadEmployeeId !== undefined ? sanitizeUuid(body.departmentHeadEmployeeId) : existing.departmentHeadEmployeeId,
        costCenterId: sanitizeUuid(body.costCenterId, existing.costCenterId),
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(departments.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'departments',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update department' });
  }
});

apiRouter.patch('/departments/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(departments).where(eq(departments.id, id));
    if (!existing) return res.status(404).json({ error: 'Department not found' });

    const [updated] = await db.update(departments)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(departments.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'departments',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update department status' });
  }
});

// ==========================================
// 5. SECTIONS / SUB-DEPARTMENTS
// ==========================================
apiRouter.get('/sections', async (req, res) => {
  try {
    const departmentId = req.query.departmentId as string;
    const companyId = req.query.companyId as string;
    const search = req.query.search as string;

    let query = db.select({
      id: sections.id,
      departmentId: sections.departmentId,
      departmentName: departments.departmentName,
      departmentCode: departments.departmentCode,
      companyId: sql<string | null>`COALESCE(${sections.companyId}, ${departments.companyId})`,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationId: sections.locationId,
      locationName: locations.locationName,
      sectionCode: sections.sectionCode,
      sectionName: sections.sectionName,
      sectionHeadEmployeeId: sections.sectionHeadEmployeeId,
      status: sections.status,
      effectiveFrom: sections.effectiveFrom,
      effectiveTo: sections.effectiveTo,
    })
    .from(sections)
    .innerJoin(departments, eq(sections.departmentId, departments.id))
    .leftJoin(companies, eq(departments.companyId, companies.id))
    .leftJoin(locations, eq(sections.locationId, locations.id));

    const conditions = [];
    if (departmentId) conditions.push(eq(sections.departmentId, departmentId));
    if (companyId) {
      conditions.push(
        or(
          eq(departments.companyId, companyId),
          isNull(departments.companyId),
          eq(sections.companyId, companyId),
          isNull(sections.companyId)
        )
      );
    }
    if (search) {
      conditions.push(
        or(
          ilike(sections.sectionName, `%${search}%`),
          ilike(sections.sectionCode, `%${search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(sections.sectionName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch sections' });
  }
});

apiRouter.post('/sections', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.departmentId || !body.sectionCode || !body.sectionName) {
      return res.status(400).json({ error: 'Required fields missing: departmentId, sectionCode, sectionName' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);
    const targetDeptId = sanitizeUuid(body.departmentId);
    if (!targetDeptId) {
      return res.status(400).json({ error: 'Valid departmentId is required' });
    }

    // Check unique code within department
    const existing = await db.select().from(sections).where(
      and(
        eq(sections.departmentId, targetDeptId),
        eq(sections.sectionCode, body.sectionCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Section code "${body.sectionCode}" already exists for this department` });
    }

    const [newSec] = await db.insert(sections)
      .values({
        companyId: targetCompanyId,
        departmentId: targetDeptId,
        locationId: sanitizeUuid(body.locationId),
        sectionCode: body.sectionCode.toUpperCase().trim(),
        sectionName: body.sectionName.trim(),
        sectionHeadEmployeeId: sanitizeUuid(body.sectionHeadEmployeeId),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'sections',
      recordId: newSec.id,
      newState: newSec,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newSec);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create section' });
  }
});

apiRouter.put('/sections/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(sections).where(eq(sections.id, id));
    if (!existing) return res.status(404).json({ error: 'Section not found' });

    const [updated] = await db.update(sections)
      .set({
        companyId: sanitizeUuid(body.companyId, existing.companyId),
        locationId: sanitizeUuid(body.locationId, existing.locationId),
        sectionName: body.sectionName?.trim() || existing.sectionName,
        sectionHeadEmployeeId: sanitizeUuid(body.sectionHeadEmployeeId, existing.sectionHeadEmployeeId),
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(sections.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'sections',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update section' });
  }
});

apiRouter.patch('/sections/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(sections).where(eq(sections.id, id));
    if (!existing) return res.status(404).json({ error: 'Section not found' });

    const [updated] = await db.update(sections)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(sections.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'sections',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change section status' });
  }
});

// ==========================================
// 6. DESIGNATIONS
// ==========================================
apiRouter.get('/designations', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const search = req.query.search as string;
    const status = req.query.status as string;

    let query = db.select({
      id: designations.id,
      companyId: designations.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      designationCode: designations.designationCode,
      designationName: designations.designationName,
      description: designations.description,
      status: designations.status,
      isCommon: sql<boolean>`CASE WHEN ${designations.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: designations.effectiveFrom,
      effectiveTo: designations.effectiveTo,
    })
    .from(designations)
    .leftJoin(companies, eq(designations.companyId, companies.id));

    const conditions = [];
    if (companyId) conditions.push(or(eq(designations.companyId, companyId), isNull(designations.companyId)));
    if (status) conditions.push(eq(designations.status, status));
    if (search) {
      conditions.push(
        or(
          ilike(designations.designationName, `%${search}%`),
          ilike(designations.designationCode, `%${search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(designations.designationName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch designations' });
  }
});

apiRouter.post('/designations', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.designationCode || !body.designationName) {
      return res.status(400).json({ error: 'Required fields missing: designationCode, designationName' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);

    const existing = await db.select().from(designations).where(
      and(
        targetCompanyId ? eq(designations.companyId, targetCompanyId) : isNull(designations.companyId),
        eq(designations.designationCode, body.designationCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Designation code "${body.designationCode}" already exists in this scope` });
    }

    const [newDes] = await db.insert(designations)
      .values({
        companyId: targetCompanyId,
        designationCode: body.designationCode.toUpperCase().trim(),
        designationName: body.designationName.trim(),
        description: sanitizeString(body.description),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'designations',
      recordId: newDes.id,
      newState: newDes,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newDes);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create designation' });
  }
});

apiRouter.put('/designations/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(designations).where(eq(designations.id, id));
    if (!existing) return res.status(404).json({ error: 'Designation not found' });

    const nextCompanyId = sanitizeUuid(body.companyId, existing.companyId);

    const [updated] = await db.update(designations)
      .set({
        companyId: nextCompanyId,
        designationName: body.designationName?.trim() || existing.designationName,
        description: sanitizeString(body.description, existing.description),
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(designations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'designations',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update designation' });
  }
});

apiRouter.patch('/designations/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(designations).where(eq(designations.id, id));
    if (!existing) return res.status(404).json({ error: 'Designation not found' });

    const [updated] = await db.update(designations)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(designations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'designations',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change designation status' });
  }
});

// ==========================================
// 7B. BANK MASTER (Controlled Corporate Disbursement Channels)
// ==========================================
apiRouter.get('/banks', async (req, res) => {
  try {
    const search = req.query.search as string;
    const includeInactive = req.query.includeInactive === 'true' || req.query.status === 'ALL';
    const status = req.query.status as string;

    const conditions = [];
    if (!includeInactive && status !== 'ALL') {
      if (status === 'INACTIVE') {
        conditions.push(eq(bankMasters.isActive, false));
      } else {
        conditions.push(eq(bankMasters.isActive, true));
      }
    }
    if (search) {
      conditions.push(
        or(
          ilike(bankMasters.bankName, `%${search}%`),
          ilike(bankMasters.bankCode, `%${search}%`),
          ilike(bankMasters.shortName, `%${search}%`)
        )
      );
    }

    let query = db
      .select({
        id: bankMasters.id,
        bankName: bankMasters.bankName,
        bankCode: bankMasters.bankCode,
        shortName: bankMasters.shortName,
        clearingCode: bankMasters.clearingCode,
        swiftCode: bankMasters.swiftCode,
        isActive: bankMasters.isActive,
        isPrimarySalaryBank: bankMasters.isPrimarySalaryBank,
        remarks: bankMasters.remarks,
        createdAt: bankMasters.createdAt,
        updatedAt: bankMasters.updatedAt,
      })
      .from(bankMasters);

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(bankMasters.bankName);

    // Fetch employee counts linked to each bankName
    const employeeBankCounts = await db
      .select({
        bankName: employeeBankAccounts.bankName,
        count: sql<number>`count(*)`,
      })
      .from(employeeBankAccounts)
      .groupBy(employeeBankAccounts.bankName);

    const countsMap = new Map<string, number>();
    for (const row of employeeBankCounts) {
      if (row.bankName) {
        countsMap.set(row.bankName.toLowerCase().trim(), Number(row.count || 0));
      }
    }

    const enriched = list.map((b) => {
      const matchCount = countsMap.get(b.bankName.toLowerCase().trim()) || 0;
      return {
        ...b,
        employeeCount: matchCount,
      };
    });

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch banks' });
  }
});

apiRouter.post('/banks', async (req: AuthRequest, res) => {
  try {
    const { bankName, bankCode, shortName, clearingCode, swiftCode, isActive, isPrimarySalaryBank, remarks } = req.body;

    if (!bankName?.trim()) {
      return res.status(400).json({ error: 'Bank Name is required' });
    }
    if (!bankCode?.trim()) {
      return res.status(400).json({ error: 'Bank Code / Abbreviation is required' });
    }

    const trimmedName = bankName.trim();
    const trimmedCode = bankCode.trim().toUpperCase();

    // Check case-insensitive uniqueness
    const [existing] = await db
      .select()
      .from(bankMasters)
      .where(or(ilike(bankMasters.bankName, trimmedName), eq(bankMasters.bankCode, trimmedCode)))
      .limit(1);

    if (existing) {
      return res.status(400).json({
        error: `A bank with name "${existing.bankName}" or code "${existing.bankCode}" already exists in the Bank Master.`
      });
    }

    // If marked as primary salary bank, reset other banks
    if (isPrimarySalaryBank) {
      await db.update(bankMasters).set({ isPrimarySalaryBank: false });
    }

    const [newBank] = await db
      .insert(bankMasters)
      .values({
        bankName: trimmedName,
        bankCode: trimmedCode,
        shortName: shortName?.trim() || null,
        clearingCode: clearingCode?.trim() || null,
        swiftCode: swiftCode?.trim() || null,
        isActive: isActive !== false,
        isPrimarySalaryBank: Boolean(isPrimarySalaryBank),
        remarks: remarks?.trim() || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'bank_masters',
      recordId: newBank.id,
      newState: newBank,
    });

    res.status(201).json(newBank);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create bank' });
  }
});

apiRouter.put('/banks/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { bankName, bankCode, shortName, clearingCode, swiftCode, isActive, isPrimarySalaryBank, remarks } = req.body;

    const [existing] = await db.select().from(bankMasters).where(eq(bankMasters.id, id)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Bank record not found' });
    }

    const trimmedName = bankName ? bankName.trim() : existing.bankName;
    const trimmedCode = bankCode ? bankCode.trim().toUpperCase() : existing.bankCode;

    // Check duplicate name on other banks
    if (trimmedName.toLowerCase() !== existing.bankName.toLowerCase()) {
      const [duplicate] = await db
        .select()
        .from(bankMasters)
        .where(and(ne(bankMasters.id, id), ilike(bankMasters.bankName, trimmedName)))
        .limit(1);
      if (duplicate) {
        return res.status(400).json({ error: `Bank name "${trimmedName}" is already registered.` });
      }
    }

    if (isPrimarySalaryBank) {
      await db.update(bankMasters).set({ isPrimarySalaryBank: false });
    }

    const [updated] = await db
      .update(bankMasters)
      .set({
        bankName: trimmedName,
        bankCode: trimmedCode,
        shortName: shortName !== undefined ? (shortName?.trim() || null) : existing.shortName,
        clearingCode: clearingCode !== undefined ? (clearingCode?.trim() || null) : existing.clearingCode,
        swiftCode: swiftCode !== undefined ? (swiftCode?.trim() || null) : existing.swiftCode,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        isPrimarySalaryBank: isPrimarySalaryBank !== undefined ? Boolean(isPrimarySalaryBank) : existing.isPrimarySalaryBank,
        remarks: remarks !== undefined ? (remarks?.trim() || null) : existing.remarks,
        updatedAt: new Date(),
      })
      .where(eq(bankMasters.id, id))
      .returning();

    // If bankName changed, optionally cascade-update employee_bank_accounts with previous name
    if (existing.bankName !== trimmedName) {
      await db
        .update(employeeBankAccounts)
        .set({ bankName: trimmedName })
        .where(eq(employeeBankAccounts.bankName, existing.bankName));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'bank_masters',
      recordId: updated.id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update bank' });
  }
});

apiRouter.delete('/banks/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(bankMasters).where(eq(bankMasters.id, id)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Bank record not found' });
    }

    // Check if any employees are linked to this bank
    const [linked] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employeeBankAccounts)
      .where(eq(employeeBankAccounts.bankName, existing.bankName));

    if (Number(linked?.count || 0) > 0) {
      // Soft-deactivate instead of hard-deleting
      await db.update(bankMasters).set({ isActive: false, updatedAt: new Date() }).where(eq(bankMasters.id, id));
      return res.json({
        message: `Bank "${existing.bankName}" is linked to ${linked.count} employee account(s). It has been deactivated to preserve payroll audit history.`,
        deactivated: true,
      });
    }

    await db.delete(bankMasters).where(eq(bankMasters.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Organization',
      tableName: 'bank_masters',
      recordId: id,
      previousState: existing,
    });

    res.json({ message: `Bank "${existing.bankName}" deleted successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete bank' });
  }
});

// ==========================================
// 7C. DEMOGRAPHICS & GEOGRAPHY MASTERS (Religion, Nationality, Province, City)
// ==========================================

// --- COMBINED LOOKUP (Single Call for Forms) ---
apiRouter.get('/demographics/lookups', async (req, res) => {
  try {
    const [religions, nationalities, provinces, cities] = await Promise.all([
      db.select().from(religionMasters).where(eq(religionMasters.isActive, true)).orderBy(religionMasters.displayOrder, religionMasters.name),
      db.select().from(nationalityMasters).where(eq(nationalityMasters.isActive, true)).orderBy(nationalityMasters.displayOrder, nationalityMasters.name),
      db.select().from(provinceMasters).where(eq(provinceMasters.isActive, true)).orderBy(provinceMasters.displayOrder, provinceMasters.name),
      db.select().from(cityMasters).where(eq(cityMasters.isActive, true)).orderBy(cityMasters.displayOrder, cityMasters.name),
    ]);
    res.json({ religions, nationalities, provinces, cities });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch demographics lookups' });
  }
});

// --- RELIGIONS ---
apiRouter.get('/religions', async (req, res) => {
  try {
    const search = req.query.search as string;
    const includeInactive = req.query.includeInactive === 'true' || req.query.status === 'ALL';
    const status = req.query.status as string;

    const conditions = [];
    if (!includeInactive && status !== 'ALL') {
      if (status === 'INACTIVE') {
        conditions.push(eq(religionMasters.isActive, false));
      } else {
        conditions.push(eq(religionMasters.isActive, true));
      }
    }
    if (search) {
      conditions.push(or(ilike(religionMasters.name, `%${search}%`), ilike(religionMasters.code, `%${search}%`)));
    }

    let query = db.select().from(religionMasters);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    const list = await query.orderBy(religionMasters.displayOrder, religionMasters.name);

    // Count employees by religion
    const counts = await db
      .select({ religion: employees.religion, count: sql<number>`count(*)` })
      .from(employees)
      .groupBy(employees.religion);
    const countMap = new Map<string, number>();
    for (const r of counts) {
      if (r.religion) countMap.set(r.religion.toLowerCase().trim(), Number(r.count || 0));
    }

    res.json(list.map(r => ({
      ...r,
      employeeCount: countMap.get(r.name.toLowerCase().trim()) || 0,
    })));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch religions' });
  }
});

apiRouter.post('/religions', async (req, res) => {
  try {
    const { name, code, isActive, isDefault, displayOrder, remarks } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Religion name is required' });
    const trimmed = name.trim();

    const [existing] = await db.select().from(religionMasters).where(ilike(religionMasters.name, trimmed)).limit(1);
    if (existing) return res.status(409).json({ error: `Religion "${trimmed}" already exists.` });

    if (isDefault) {
      await db.update(religionMasters).set({ isDefault: false });
    }

    const [created] = await db.insert(religionMasters).values({
      name: trimmed,
      code: code ? code.trim().toUpperCase() : null,
      isActive: isActive !== undefined ? !!isActive : true,
      isDefault: !!isDefault,
      displayOrder: Number(displayOrder || 0),
      remarks: remarks || null,
    }).returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Demographics',
      tableName: 'religion_masters',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create religion' });
  }
});

apiRouter.put('/religions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, isActive, isDefault, displayOrder, remarks } = req.body;
    const [existing] = await db.select().from(religionMasters).where(eq(religionMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Religion record not found' });

    const trimmed = name ? name.trim() : existing.name;
    if (trimmed.toLowerCase() !== existing.name.toLowerCase()) {
      const [duplicate] = await db.select().from(religionMasters).where(and(ne(religionMasters.id, id), ilike(religionMasters.name, trimmed))).limit(1);
      if (duplicate) return res.status(409).json({ error: `Religion "${trimmed}" already exists.` });
    }

    if (isDefault) {
      await db.update(religionMasters).set({ isDefault: false });
    }

    const [updated] = await db.update(religionMasters).set({
      name: trimmed,
      code: code !== undefined ? (code ? code.trim().toUpperCase() : null) : existing.code,
      isActive: isActive !== undefined ? !!isActive : existing.isActive,
      isDefault: isDefault !== undefined ? !!isDefault : existing.isDefault,
      displayOrder: displayOrder !== undefined ? Number(displayOrder) : existing.displayOrder,
      remarks: remarks !== undefined ? remarks : existing.remarks,
      updatedAt: new Date(),
    }).where(eq(religionMasters.id, id)).returning();

    // Cascade name rename to employees if changed
    if (trimmed !== existing.name) {
      await db.update(employees).set({ religion: trimmed }).where(eq(employees.religion, existing.name));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Demographics',
      tableName: 'religion_masters',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update religion' });
  }
});

apiRouter.delete('/religions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(religionMasters).where(eq(religionMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Religion record not found' });

    const [linked] = await db.select({ count: sql<number>`count(*)` }).from(employees).where(eq(employees.religion, existing.name));
    if (Number(linked?.count || 0) > 0) {
      await db.update(religionMasters).set({ isActive: false, updatedAt: new Date() }).where(eq(religionMasters.id, id));
      return res.json({
        message: `Religion "${existing.name}" is assigned to ${linked.count} employee(s). It has been deactivated to preserve integrity.`,
        deactivated: true,
      });
    }

    await db.delete(religionMasters).where(eq(religionMasters.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Demographics',
      tableName: 'religion_masters',
      recordId: id,
      previousState: existing,
    });
    res.json({ message: `Religion "${existing.name}" deleted successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete religion' });
  }
});

// --- NATIONALITIES ---
apiRouter.get('/nationalities', async (req, res) => {
  try {
    const search = req.query.search as string;
    const includeInactive = req.query.includeInactive === 'true' || req.query.status === 'ALL';
    const status = req.query.status as string;

    const conditions = [];
    if (!includeInactive && status !== 'ALL') {
      if (status === 'INACTIVE') {
        conditions.push(eq(nationalityMasters.isActive, false));
      } else {
        conditions.push(eq(nationalityMasters.isActive, true));
      }
    }
    if (search) {
      conditions.push(or(ilike(nationalityMasters.name, `%${search}%`), ilike(nationalityMasters.code, `%${search}%`), ilike(nationalityMasters.country, `%${search}%`)));
    }

    let query = db.select().from(nationalityMasters);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    const list = await query.orderBy(nationalityMasters.displayOrder, nationalityMasters.name);

    const counts = await db
      .select({ nationality: employees.nationality, count: sql<number>`count(*)` })
      .from(employees)
      .groupBy(employees.nationality);
    const countMap = new Map<string, number>();
    for (const r of counts) {
      if (r.nationality) countMap.set(r.nationality.toLowerCase().trim(), Number(r.count || 0));
    }

    res.json(list.map(n => ({
      ...n,
      employeeCount: countMap.get(n.name.toLowerCase().trim()) || 0,
    })));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch nationalities' });
  }
});

apiRouter.post('/nationalities', async (req, res) => {
  try {
    const { name, code, country, isActive, isDefault, displayOrder, remarks } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Nationality name is required' });
    const trimmed = name.trim();

    const [existing] = await db.select().from(nationalityMasters).where(ilike(nationalityMasters.name, trimmed)).limit(1);
    if (existing) return res.status(409).json({ error: `Nationality "${trimmed}" already exists.` });

    if (isDefault) {
      await db.update(nationalityMasters).set({ isDefault: false });
    }

    const [created] = await db.insert(nationalityMasters).values({
      name: trimmed,
      code: code ? code.trim().toUpperCase() : null,
      country: country ? country.trim() : 'Pakistan',
      isActive: isActive !== undefined ? !!isActive : true,
      isDefault: !!isDefault,
      displayOrder: Number(displayOrder || 0),
      remarks: remarks || null,
    }).returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Demographics',
      tableName: 'nationality_masters',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create nationality' });
  }
});

apiRouter.put('/nationalities/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, country, isActive, isDefault, displayOrder, remarks } = req.body;
    const [existing] = await db.select().from(nationalityMasters).where(eq(nationalityMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Nationality record not found' });

    const trimmed = name ? name.trim() : existing.name;
    if (trimmed.toLowerCase() !== existing.name.toLowerCase()) {
      const [duplicate] = await db.select().from(nationalityMasters).where(and(ne(nationalityMasters.id, id), ilike(nationalityMasters.name, trimmed))).limit(1);
      if (duplicate) return res.status(409).json({ error: `Nationality "${trimmed}" already exists.` });
    }

    if (isDefault) {
      await db.update(nationalityMasters).set({ isDefault: false });
    }

    const [updated] = await db.update(nationalityMasters).set({
      name: trimmed,
      code: code !== undefined ? (code ? code.trim().toUpperCase() : null) : existing.code,
      country: country !== undefined ? (country ? country.trim() : 'Pakistan') : existing.country,
      isActive: isActive !== undefined ? !!isActive : existing.isActive,
      isDefault: isDefault !== undefined ? !!isDefault : existing.isDefault,
      displayOrder: displayOrder !== undefined ? Number(displayOrder) : existing.displayOrder,
      remarks: remarks !== undefined ? remarks : existing.remarks,
      updatedAt: new Date(),
    }).where(eq(nationalityMasters.id, id)).returning();

    if (trimmed !== existing.name) {
      await db.update(employees).set({ nationality: trimmed }).where(eq(employees.nationality, existing.name));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Demographics',
      tableName: 'nationality_masters',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update nationality' });
  }
});

apiRouter.delete('/nationalities/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(nationalityMasters).where(eq(nationalityMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Nationality record not found' });

    const [linked] = await db.select({ count: sql<number>`count(*)` }).from(employees).where(eq(employees.nationality, existing.name));
    if (Number(linked?.count || 0) > 0) {
      await db.update(nationalityMasters).set({ isActive: false, updatedAt: new Date() }).where(eq(nationalityMasters.id, id));
      return res.json({
        message: `Nationality "${existing.name}" is assigned to ${linked.count} employee(s). It has been deactivated to preserve integrity.`,
        deactivated: true,
      });
    }

    await db.delete(nationalityMasters).where(eq(nationalityMasters.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Demographics',
      tableName: 'nationality_masters',
      recordId: id,
      previousState: existing,
    });
    res.json({ message: `Nationality "${existing.name}" deleted successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete nationality' });
  }
});

// --- PROVINCES ---
apiRouter.get('/provinces', async (req, res) => {
  try {
    const search = req.query.search as string;
    const includeInactive = req.query.includeInactive === 'true' || req.query.status === 'ALL';
    const status = req.query.status as string;

    const conditions = [];
    if (!includeInactive && status !== 'ALL') {
      if (status === 'INACTIVE') {
        conditions.push(eq(provinceMasters.isActive, false));
      } else {
        conditions.push(eq(provinceMasters.isActive, true));
      }
    }
    if (search) {
      conditions.push(or(ilike(provinceMasters.name, `%${search}%`), ilike(provinceMasters.code, `%${search}%`)));
    }

    let query = db.select().from(provinceMasters);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    const list = await query.orderBy(provinceMasters.displayOrder, provinceMasters.name);

    // City counts
    const cityCounts = await db
      .select({ provinceName: cityMasters.provinceName, count: sql<number>`count(*)` })
      .from(cityMasters)
      .groupBy(cityMasters.provinceName);
    const cityCountMap = new Map<string, number>();
    for (const c of cityCounts) {
      if (c.provinceName) cityCountMap.set(c.provinceName.toLowerCase().trim(), Number(c.count || 0));
    }

    // Address counts
    const addrCounts = await db
      .select({ province: employeeAddresses.province, count: sql<number>`count(*)` })
      .from(employeeAddresses)
      .groupBy(employeeAddresses.province);
    const addrCountMap = new Map<string, number>();
    for (const a of addrCounts) {
      if (a.province) addrCountMap.set(a.province.toLowerCase().trim(), Number(a.count || 0));
    }

    res.json(list.map(p => ({
      ...p,
      cityCount: cityCountMap.get(p.name.toLowerCase().trim()) || 0,
      employeeCount: addrCountMap.get(p.name.toLowerCase().trim()) || 0,
    })));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch provinces' });
  }
});

apiRouter.post('/provinces', async (req, res) => {
  try {
    const { name, code, country, isActive, isDefault, displayOrder, remarks } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Province name is required' });
    const trimmed = name.trim();

    const [existing] = await db.select().from(provinceMasters).where(ilike(provinceMasters.name, trimmed)).limit(1);
    if (existing) return res.status(409).json({ error: `Province "${trimmed}" already exists.` });

    if (isDefault) {
      await db.update(provinceMasters).set({ isDefault: false });
    }

    const [created] = await db.insert(provinceMasters).values({
      name: trimmed,
      code: code ? code.trim().toUpperCase() : null,
      country: country ? country.trim() : 'Pakistan',
      isActive: isActive !== undefined ? !!isActive : true,
      isDefault: !!isDefault,
      displayOrder: Number(displayOrder || 0),
      remarks: remarks || null,
    }).returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Demographics',
      tableName: 'province_masters',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create province' });
  }
});

apiRouter.put('/provinces/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, country, isActive, isDefault, displayOrder, remarks } = req.body;
    const [existing] = await db.select().from(provinceMasters).where(eq(provinceMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Province record not found' });

    const trimmed = name ? name.trim() : existing.name;
    if (trimmed.toLowerCase() !== existing.name.toLowerCase()) {
      const [duplicate] = await db.select().from(provinceMasters).where(and(ne(provinceMasters.id, id), ilike(provinceMasters.name, trimmed))).limit(1);
      if (duplicate) return res.status(409).json({ error: `Province "${trimmed}" already exists.` });
    }

    if (isDefault) {
      await db.update(provinceMasters).set({ isDefault: false });
    }

    const [updated] = await db.update(provinceMasters).set({
      name: trimmed,
      code: code !== undefined ? (code ? code.trim().toUpperCase() : null) : existing.code,
      country: country !== undefined ? (country ? country.trim() : 'Pakistan') : existing.country,
      isActive: isActive !== undefined ? !!isActive : existing.isActive,
      isDefault: isDefault !== undefined ? !!isDefault : existing.isDefault,
      displayOrder: displayOrder !== undefined ? Number(displayOrder) : existing.displayOrder,
      remarks: remarks !== undefined ? remarks : existing.remarks,
      updatedAt: new Date(),
    }).where(eq(provinceMasters.id, id)).returning();

    if (trimmed !== existing.name) {
      await db.update(cityMasters).set({ provinceName: trimmed }).where(eq(cityMasters.provinceId, id));
      await db.update(employeeAddresses).set({ province: trimmed }).where(eq(employeeAddresses.province, existing.name));
      await db.update(companies).set({ province: trimmed }).where(ilike(companies.province, existing.name));
      await db.update(locations).set({ province: trimmed }).where(ilike(locations.province, existing.name));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Demographics',
      tableName: 'province_masters',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update province' });
  }
});

apiRouter.delete('/provinces/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(provinceMasters).where(eq(provinceMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Province record not found' });

    const [linkedCities] = await db.select({ count: sql<number>`count(*)` }).from(cityMasters).where(eq(cityMasters.provinceId, id));
    const [linkedAddrs] = await db.select({ count: sql<number>`count(*)` }).from(employeeAddresses).where(eq(employeeAddresses.province, existing.name));
    const [linkedCompanies] = await db.select({ count: sql<number>`count(*)` }).from(companies).where(ilike(companies.province, existing.name));
    const [linkedLocations] = await db.select({ count: sql<number>`count(*)` }).from(locations).where(ilike(locations.province, existing.name));

    const totalUsage =
      Number(linkedCities?.count || 0) +
      Number(linkedAddrs?.count || 0) +
      Number(linkedCompanies?.count || 0) +
      Number(linkedLocations?.count || 0);
    if (totalUsage > 0) {
      await db.update(provinceMasters).set({ isActive: false, updatedAt: new Date() }).where(eq(provinceMasters.id, id));
      return res.json({
        message: `Province "${existing.name}" is linked to ${linkedCities.count} city/cities, ${linkedCompanies.count} company/companies, ${linkedLocations.count} location(s), and ${linkedAddrs.count} employee address(es). It has been deactivated to preserve integrity.`,
        deactivated: true,
      });
    }

    await db.delete(provinceMasters).where(eq(provinceMasters.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Demographics',
      tableName: 'province_masters',
      recordId: id,
      previousState: existing,
    });
    res.json({ message: `Province "${existing.name}" deleted successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete province' });
  }
});

// --- CITIES ---
apiRouter.get('/cities', async (req, res) => {
  try {
    const search = req.query.search as string;
    const provinceId = req.query.provinceId as string;
    const provinceName = req.query.provinceName as string;
    const includeInactive = req.query.includeInactive === 'true' || req.query.status === 'ALL';
    const status = req.query.status as string;

    const conditions = [];
    if (!includeInactive && status !== 'ALL') {
      if (status === 'INACTIVE') {
        conditions.push(eq(cityMasters.isActive, false));
      } else {
        conditions.push(eq(cityMasters.isActive, true));
      }
    }
    if (provinceId) {
      conditions.push(eq(cityMasters.provinceId, provinceId));
    }
    if (provinceName) {
      conditions.push(ilike(cityMasters.provinceName, provinceName));
    }
    if (search) {
      conditions.push(
        or(
          ilike(cityMasters.name, `%${search}%`),
          ilike(cityMasters.code, `%${search}%`),
          ilike(cityMasters.provinceName, `%${search}%`)
        )
      );
    }

    let query = db.select().from(cityMasters);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    const list = await query.orderBy(cityMasters.displayOrder, cityMasters.name);

    // Address count
    const addrCounts = await db
      .select({ city: employeeAddresses.city, count: sql<number>`count(*)` })
      .from(employeeAddresses)
      .groupBy(employeeAddresses.city);
    const addrCountMap = new Map<string, number>();
    for (const a of addrCounts) {
      if (a.city) addrCountMap.set(a.city.toLowerCase().trim(), Number(a.count || 0));
    }

    res.json(list.map(c => ({
      ...c,
      employeeCount: addrCountMap.get(c.name.toLowerCase().trim()) || 0,
    })));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch cities' });
  }
});

apiRouter.post('/cities', async (req, res) => {
  try {
    const { name, code, provinceId, provinceName, country, isActive, isDefault, displayOrder, remarks } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'City name is required' });
    const trimmed = name.trim();

    // Check province
    let resolvedProvId = provinceId || null;
    let resolvedProvName = provinceName ? provinceName.trim() : null;
    if (resolvedProvId && !resolvedProvName) {
      const [prov] = await db.select().from(provinceMasters).where(eq(provinceMasters.id, resolvedProvId)).limit(1);
      if (prov) resolvedProvName = prov.name;
    } else if (resolvedProvName && !resolvedProvId) {
      const [prov] = await db.select().from(provinceMasters).where(ilike(provinceMasters.name, resolvedProvName)).limit(1);
      if (prov) resolvedProvId = prov.id;
    }

    // Check duplicate in same province
    const [existing] = await db
      .select()
      .from(cityMasters)
      .where(
        and(
          ilike(cityMasters.name, trimmed),
          resolvedProvName ? ilike(cityMasters.provinceName, resolvedProvName) : sql`1=1`
        )
      )
      .limit(1);

    if (existing) {
      return res.status(409).json({ error: `City "${trimmed}" already exists in ${resolvedProvName || 'catalog'}.` });
    }

    if (isDefault) {
      await db.update(cityMasters).set({ isDefault: false });
    }

    const [created] = await db.insert(cityMasters).values({
      name: trimmed,
      code: code ? code.trim().toUpperCase() : null,
      provinceId: resolvedProvId,
      provinceName: resolvedProvName,
      country: country ? country.trim() : 'Pakistan',
      isActive: isActive !== undefined ? !!isActive : true,
      isDefault: !!isDefault,
      displayOrder: Number(displayOrder || 0),
      remarks: remarks || null,
    }).returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Demographics',
      tableName: 'city_masters',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create city' });
  }
});

apiRouter.put('/cities/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, provinceId, provinceName, country, isActive, isDefault, displayOrder, remarks } = req.body;
    const [existing] = await db.select().from(cityMasters).where(eq(cityMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'City record not found' });

    const trimmed = name ? name.trim() : existing.name;

    let resolvedProvId = provinceId !== undefined ? provinceId : existing.provinceId;
    let resolvedProvName = provinceName !== undefined ? (provinceName ? provinceName.trim() : null) : existing.provinceName;
    if (resolvedProvId && (!resolvedProvName || provinceId !== existing.provinceId)) {
      const [prov] = await db.select().from(provinceMasters).where(eq(provinceMasters.id, resolvedProvId)).limit(1);
      if (prov) resolvedProvName = prov.name;
    }

    if (trimmed.toLowerCase() !== existing.name.toLowerCase() || resolvedProvName !== existing.provinceName) {
      const [duplicate] = await db
        .select()
        .from(cityMasters)
        .where(
          and(
            ne(cityMasters.id, id),
            ilike(cityMasters.name, trimmed),
            resolvedProvName ? ilike(cityMasters.provinceName, resolvedProvName) : sql`1=1`
          )
        )
        .limit(1);
      if (duplicate) return res.status(409).json({ error: `City "${trimmed}" already exists in ${resolvedProvName || 'catalog'}.` });
    }

    if (isDefault) {
      await db.update(cityMasters).set({ isDefault: false });
    }

    const [updated] = await db.update(cityMasters).set({
      name: trimmed,
      code: code !== undefined ? (code ? code.trim().toUpperCase() : null) : existing.code,
      provinceId: resolvedProvId,
      provinceName: resolvedProvName,
      country: country !== undefined ? (country ? country.trim() : 'Pakistan') : existing.country,
      isActive: isActive !== undefined ? !!isActive : existing.isActive,
      isDefault: isDefault !== undefined ? !!isDefault : existing.isDefault,
      displayOrder: displayOrder !== undefined ? Number(displayOrder) : existing.displayOrder,
      remarks: remarks !== undefined ? remarks : existing.remarks,
      updatedAt: new Date(),
    }).where(eq(cityMasters.id, id)).returning();

    if (trimmed !== existing.name) {
      await db.update(employeeAddresses).set({ city: trimmed }).where(eq(employeeAddresses.city, existing.name));
      await db.update(companies).set({ city: trimmed }).where(ilike(companies.city, existing.name));
      await db.update(locations).set({ city: trimmed }).where(ilike(locations.city, existing.name));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Demographics',
      tableName: 'city_masters',
      recordId: id,
      previousState: existing,
      newState: updated,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update city' });
  }
});

apiRouter.delete('/cities/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(cityMasters).where(eq(cityMasters.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'City record not found' });

    const [linked] = await db.select({ count: sql<number>`count(*)` }).from(employeeAddresses).where(eq(employeeAddresses.city, existing.name));
    const [linkedCompanies] = await db.select({ count: sql<number>`count(*)` }).from(companies).where(ilike(companies.city, existing.name));
    const [linkedLocations] = await db.select({ count: sql<number>`count(*)` }).from(locations).where(ilike(locations.city, existing.name));

    const totalUsage =
      Number(linked?.count || 0) +
      Number(linkedCompanies?.count || 0) +
      Number(linkedLocations?.count || 0);
    if (totalUsage > 0) {
      await db.update(cityMasters).set({ isActive: false, updatedAt: new Date() }).where(eq(cityMasters.id, id));
      return res.json({
        message: `City "${existing.name}" is linked to ${linkedCompanies.count} company/companies, ${linkedLocations.count} location(s), and ${linked.count} employee address(es). It has been deactivated to preserve integrity.`,
        deactivated: true,
      });
    }

    await db.delete(cityMasters).where(eq(cityMasters.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Demographics',
      tableName: 'city_masters',
      recordId: id,
      previousState: existing,
    });
    res.json({ message: `City "${existing.name}" deleted successfully.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete city' });
  }
});

// ==========================================
// 8. GRADES / LEVELS
// ==========================================
apiRouter.get('/grades', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const search = req.query.search as string;

    let query = db.select({
      id: grades.id,
      companyId: grades.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      gradeCode: grades.gradeCode,
      gradeName: grades.gradeName,
      level: grades.level,
      minimumSalary: grades.minimumSalary,
      maximumSalary: grades.maximumSalary,
      status: grades.status,
      isCommon: sql<boolean>`CASE WHEN ${grades.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: grades.effectiveFrom,
      effectiveTo: grades.effectiveTo,
    })
    .from(grades)
    .leftJoin(companies, eq(grades.companyId, companies.id));

    const conditions = [];
    if (companyId) {
      conditions.push(or(eq(grades.companyId, companyId), isNull(grades.companyId)));
    }
    if (search) {
      conditions.push(
        or(
          ilike(grades.gradeName, `%${search}%`),
          ilike(grades.gradeCode, `%${search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(grades.level);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch grades' });
  }
});

apiRouter.post('/grades', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.gradeCode || !body.gradeName || body.level === undefined) {
      return res.status(400).json({ error: 'Required fields missing: gradeCode, gradeName, level' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);

    const minSal = Number(body.minimumSalary || 0);
    const maxSal = Number(body.maximumSalary || 0);
    if (maxSal < minSal) {
      return res.status(400).json({ error: 'Maximum salary must be greater than or equal to minimum salary' });
    }

    const existing = await db.select().from(grades).where(
      and(
        targetCompanyId ? eq(grades.companyId, targetCompanyId) : isNull(grades.companyId),
        eq(grades.gradeCode, body.gradeCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Grade code "${body.gradeCode}" already exists in this scope` });
    }

    const [newG] = await db.insert(grades)
      .values({
        companyId: targetCompanyId,
        gradeCode: body.gradeCode.toUpperCase().trim(),
        gradeName: body.gradeName.trim(),
        level: Number(body.level),
        minimumSalary: minSal.toFixed(2),
        maximumSalary: maxSal.toFixed(2),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'grades',
      recordId: newG.id,
      newState: newG,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newG);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create grade' });
  }
});

apiRouter.put('/grades/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(grades).where(eq(grades.id, id));
    if (!existing) return res.status(404).json({ error: 'Grade not found' });

    const minSal = body.minimumSalary !== undefined ? Number(body.minimumSalary) : Number(existing.minimumSalary);
    const maxSal = body.maximumSalary !== undefined ? Number(body.maximumSalary) : Number(existing.maximumSalary);
    if (maxSal < minSal) {
      return res.status(400).json({ error: 'Maximum salary must be greater than or equal to minimum salary' });
    }

    const [updated] = await db.update(grades)
      .set({
        companyId: sanitizeUuid(body.companyId, existing.companyId),
        gradeName: body.gradeName?.trim() || existing.gradeName,
        level: body.level !== undefined ? Number(body.level) : existing.level,
        minimumSalary: minSal.toFixed(2),
        maximumSalary: maxSal.toFixed(2),
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(grades.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'grades',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update grade' });
  }
});

apiRouter.patch('/grades/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(grades).where(eq(grades.id, id));
    if (!existing) return res.status(404).json({ error: 'Grade not found' });

    const [updated] = await db.update(grades)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(grades.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'grades',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change grade status' });
  }
});

// ==========================================
// 7. JOB POSITIONS (Headcount Seats)
// ==========================================
apiRouter.get('/positions', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const departmentId = req.query.departmentId as string;
    const status = req.query.status as string;
    const search = req.query.search as string;

    let query = db.select({
      id: jobPositions.id,
      companyId: jobPositions.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationId: jobPositions.locationId,
      locationName: locations.locationName,
      departmentId: jobPositions.departmentId,
      departmentName: departments.departmentName,
      sectionId: jobPositions.sectionId,
      sectionName: sections.sectionName,
      designationId: jobPositions.designationId,
      designationName: designations.designationName,
      gradeId: jobPositions.gradeId,
      gradeName: grades.gradeName,
      positionCode: jobPositions.positionCode,
      positionTitle: jobPositions.positionTitle,
      reportingPositionId: jobPositions.reportingPositionId,
      approvedHeadcount: jobPositions.approvedHeadcount,
      status: jobPositions.status,
      isCommon: sql<boolean>`CASE WHEN ${jobPositions.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: jobPositions.effectiveFrom,
      effectiveTo: jobPositions.effectiveTo,
    })
    .from(jobPositions)
    .leftJoin(companies, eq(jobPositions.companyId, companies.id))
    .leftJoin(locations, eq(jobPositions.locationId, locations.id))
    .innerJoin(departments, eq(jobPositions.departmentId, departments.id))
    .leftJoin(sections, eq(jobPositions.sectionId, sections.id))
    .innerJoin(designations, eq(jobPositions.designationId, designations.id))
    .leftJoin(grades, eq(jobPositions.gradeId, grades.id));

    const conditions = [];
    if (companyId) {
      conditions.push(or(eq(jobPositions.companyId, companyId), isNull(jobPositions.companyId)));
    }
    if (departmentId) conditions.push(eq(jobPositions.departmentId, departmentId));
    if (status) conditions.push(eq(jobPositions.status, status));
    if (search) {
      conditions.push(
        or(
          ilike(jobPositions.positionTitle, `%${search}%`),
          ilike(jobPositions.positionCode, `%${search}%`),
          ilike(designations.designationName, `%${search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(jobPositions.positionCode);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch positions' });
  }
});

apiRouter.post('/positions', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.departmentId || !body.designationId || !body.positionCode || !body.positionTitle) {
      return res.status(400).json({ error: 'Required fields missing: departmentId, designationId, positionCode, positionTitle' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);
    const targetDeptId = sanitizeUuid(body.departmentId);
    const targetDesigId = sanitizeUuid(body.designationId);

    if (!targetDeptId || !targetDesigId) {
      return res.status(400).json({ error: 'Valid departmentId and designationId are required' });
    }

    const existing = await db.select().from(jobPositions).where(
      and(
        targetCompanyId ? eq(jobPositions.companyId, targetCompanyId) : isNull(jobPositions.companyId),
        eq(jobPositions.positionCode, body.positionCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Position code "${body.positionCode}" already exists in this scope` });
    }

    const [newP] = await db.insert(jobPositions)
      .values({
        companyId: targetCompanyId,
        locationId: sanitizeUuid(body.locationId),
        departmentId: targetDeptId,
        sectionId: sanitizeUuid(body.sectionId),
        designationId: targetDesigId,
        gradeId: sanitizeUuid(body.gradeId),
        positionCode: body.positionCode.toUpperCase().trim(),
        positionTitle: body.positionTitle.trim(),
        reportingPositionId: sanitizeUuid(body.reportingPositionId),
        approvedHeadcount: Number(body.approvedHeadcount || 1),
        status: body.status || 'Vacant',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'job_positions',
      recordId: newP.id,
      newState: newP,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newP);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create job position' });
  }
});

apiRouter.put('/positions/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(jobPositions).where(eq(jobPositions.id, id));
    if (!existing) return res.status(404).json({ error: 'Job position not found' });

    if (body.reportingPositionId === id) {
      return res.status(400).json({ error: 'A position cannot report to itself' });
    }

    const [updated] = await db.update(jobPositions)
      .set({
        companyId: sanitizeUuid(body.companyId, existing.companyId),
        locationId: sanitizeUuid(body.locationId, existing.locationId),
        departmentId: sanitizeUuid(body.departmentId, existing.departmentId) || existing.departmentId,
        sectionId: sanitizeUuid(body.sectionId, existing.sectionId),
        designationId: sanitizeUuid(body.designationId, existing.designationId) || existing.designationId,
        gradeId: sanitizeUuid(body.gradeId, existing.gradeId),
        positionTitle: body.positionTitle?.trim() || existing.positionTitle,
        reportingPositionId: sanitizeUuid(body.reportingPositionId, existing.reportingPositionId),
        approvedHeadcount: body.approvedHeadcount !== undefined ? Number(body.approvedHeadcount) : existing.approvedHeadcount,
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(jobPositions.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'job_positions',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update job position' });
  }
});

apiRouter.patch('/positions/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Vacant', 'Filled', 'Frozen', 'Abolished'].includes(status)) {
      return res.status(400).json({ error: 'Position status must be Vacant, Filled, Frozen, or Abolished' });
    }

    const [existing] = await db.select().from(jobPositions).where(eq(jobPositions.id, id));
    if (!existing) return res.status(404).json({ error: 'Position not found' });

    const [updated] = await db.update(jobPositions)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(jobPositions.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'Abolished' ? 'DEACTIVATE' : 'UPDATE',
      module: 'Organization',
      tableName: 'job_positions',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change position status' });
  }
});

// ==========================================
// 9. REPORTING HIERARCHY
// ==========================================
apiRouter.get('/reporting-hierarchies', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select({
      id: reportingHierarchies.id,
      companyId: reportingHierarchies.companyId,
      companyName: companies.companyName,
      employeeId: reportingHierarchies.employeeId,
      reportsToEmployeeId: reportingHierarchies.reportsToEmployeeId,
      reportingType: reportingHierarchies.reportingType,
      effectiveFrom: reportingHierarchies.effectiveFrom,
      effectiveTo: reportingHierarchies.effectiveTo,
      status: reportingHierarchies.status,
    })
    .from(reportingHierarchies)
    .innerJoin(companies, eq(reportingHierarchies.companyId, companies.id));

    if (companyId) {
      query = query.where(eq(reportingHierarchies.companyId, companyId)) as any;
    }

    const list = await query.orderBy(reportingHierarchies.createdAt);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch reporting hierarchies' });
  }
});

apiRouter.post('/reporting-hierarchies', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.companyId || !body.employeeId || !body.reportsToEmployeeId) {
      return res.status(400).json({ error: 'Required fields: companyId, employeeId, reportsToEmployeeId' });
    }

    if (body.employeeId === body.reportsToEmployeeId) {
      return res.status(400).json({ error: 'Employee cannot report to themselves' });
    }

    const [newR] = await db.insert(reportingHierarchies)
      .values({
        companyId: body.companyId,
        employeeId: body.employeeId,
        reportsToEmployeeId: body.reportsToEmployeeId,
        reportingType: body.reportingType || 'Direct',
        effectiveFrom: body.effectiveFrom || new Date().toISOString().split('T')[0],
        effectiveTo: body.effectiveTo || null,
        status: body.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'reporting_hierarchies',
      recordId: newR.id,
      newState: newR,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newR);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create reporting relationship' });
  }
});

// ==========================================
// 10. COST CENTRES
// ==========================================
apiRouter.get('/cost-centres', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const search = req.query.search as string;

    let query = db.select({
      id: costCentres.id,
      companyId: costCentres.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationId: costCentres.locationId,
      locationName: locations.locationName,
      departmentId: costCentres.departmentId,
      departmentName: departments.departmentName,
      costCentreCode: costCentres.costCentreCode,
      costCentreName: costCentres.costCentreName,
      parentCostCentreId: costCentres.parentCostCentreId,
      description: costCentres.description,
      status: costCentres.status,
      isCommon: sql<boolean>`CASE WHEN ${costCentres.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: costCentres.effectiveFrom,
      effectiveTo: costCentres.effectiveTo,
    })
    .from(costCentres)
    .leftJoin(companies, eq(costCentres.companyId, companies.id))
    .leftJoin(locations, eq(costCentres.locationId, locations.id))
    .leftJoin(departments, eq(costCentres.departmentId, departments.id));

    const conditions = [];
    if (companyId) {
      conditions.push(or(eq(costCentres.companyId, companyId), isNull(costCentres.companyId)));
    }
    if (search) {
      conditions.push(
        or(
          ilike(costCentres.costCentreName, `%${search}%`),
          ilike(costCentres.costCentreCode, `%${search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(costCentres.costCentreCode);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch cost centres' });
  }
});

apiRouter.post('/cost-centres', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.costCentreCode || !body.costCentreName) {
      return res.status(400).json({ error: 'Required fields: costCentreCode, costCentreName' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);

    const existing = await db.select().from(costCentres).where(
      and(
        targetCompanyId ? eq(costCentres.companyId, targetCompanyId) : isNull(costCentres.companyId),
        eq(costCentres.costCentreCode, body.costCentreCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Cost Centre code "${body.costCentreCode}" already exists in this scope` });
    }

    const [newC] = await db.insert(costCentres)
      .values({
        companyId: targetCompanyId,
        locationId: sanitizeUuid(body.locationId),
        departmentId: sanitizeUuid(body.departmentId),
        costCentreCode: body.costCentreCode.toUpperCase().trim(),
        costCentreName: body.costCentreName.trim(),
        parentCostCentreId: sanitizeUuid(body.parentCostCentreId),
        description: sanitizeString(body.description),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'cost_centres',
      recordId: newC.id,
      newState: newC,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newC);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create cost centre' });
  }
});

apiRouter.put('/cost-centres/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(costCentres).where(eq(costCentres.id, id));
    if (!existing) return res.status(404).json({ error: 'Cost centre not found' });

    const [updated] = await db.update(costCentres)
      .set({
        companyId: sanitizeUuid(body.companyId, existing.companyId),
        locationId: sanitizeUuid(body.locationId, existing.locationId),
        departmentId: sanitizeUuid(body.departmentId, existing.departmentId),
        costCentreName: body.costCentreName?.trim() || existing.costCentreName,
        parentCostCentreId: sanitizeUuid(body.parentCostCentreId, existing.parentCostCentreId),
        description: sanitizeString(body.description, existing.description),
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(costCentres.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'cost_centres',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update cost centre' });
  }
});

apiRouter.patch('/cost-centres/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(costCentres).where(eq(costCentres.id, id));
    if (!existing) return res.status(404).json({ error: 'Cost centre not found' });

    const [updated] = await db.update(costCentres)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(costCentres.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'cost_centres',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update cost centre status' });
  }
});

// ==========================================
// 11. EMPLOYEE CATEGORIES
// ==========================================
apiRouter.get(['/employee-categories', '/categories'], async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select({
      id: employeeCategories.id,
      companyId: employeeCategories.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      categoryCode: employeeCategories.categoryCode,
      categoryName: employeeCategories.categoryName,
      description: employeeCategories.description,
      status: employeeCategories.status,
      isCommon: sql<boolean>`CASE WHEN ${employeeCategories.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: employeeCategories.effectiveFrom,
      effectiveTo: employeeCategories.effectiveTo,
    })
    .from(employeeCategories)
    .leftJoin(companies, eq(employeeCategories.companyId, companies.id));

    if (companyId) {
      query = query.where(or(eq(employeeCategories.companyId, companyId), isNull(employeeCategories.companyId))) as any;
    }

    const list = await query.orderBy(employeeCategories.categoryName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch categories' });
  }
});

apiRouter.post('/employee-categories', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.categoryCode || !body.categoryName) {
      return res.status(400).json({ error: 'Required: categoryCode, categoryName' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);

    const existing = await db.select().from(employeeCategories).where(
      and(
        targetCompanyId ? eq(employeeCategories.companyId, targetCompanyId) : isNull(employeeCategories.companyId),
        eq(employeeCategories.categoryCode, body.categoryCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Category code "${body.categoryCode}" already exists in this scope` });
    }

    const [newCat] = await db.insert(employeeCategories)
      .values({
        companyId: targetCompanyId,
        categoryCode: body.categoryCode.toUpperCase().trim(),
        categoryName: body.categoryName.trim(),
        description: sanitizeString(body.description),
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'employee_categories',
      recordId: newCat.id,
      newState: newCat,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newCat);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create employee category' });
  }
});

apiRouter.put('/employee-categories/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(employeeCategories).where(eq(employeeCategories.id, id));
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const [updated] = await db.update(employeeCategories)
      .set({
        companyId: sanitizeUuid(body.companyId, existing.companyId),
        categoryName: body.categoryName?.trim() || existing.categoryName,
        description: sanitizeString(body.description, existing.description),
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(employeeCategories.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'employee_categories',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update employee category' });
  }
});

apiRouter.patch('/employee-categories/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(employeeCategories).where(eq(employeeCategories.id, id));
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const [updated] = await db.update(employeeCategories)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(employeeCategories.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'employee_categories',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to change category status' });
  }
});

// ==========================================
// 12. SHIFTS
// ==========================================
const VALID_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function normalizeWeeklyOffDaysInput(input: any): string[] {
  const parsed = parseWeeklyOffDays(input);
  const matched = parsed
    .map(d => VALID_WEEKDAYS.find(w => w.toLowerCase() === d.toLowerCase()))
    .filter((w): w is string => Boolean(w));
  return Array.from(new Set(matched));
}

apiRouter.get('/shifts', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select({
      id: shifts.id,
      companyId: shifts.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationId: shifts.locationId,
      locationName: locations.locationName,
      shiftCode: shifts.shiftCode,
      shiftName: shifts.shiftName,
      startTime: shifts.startTime,
      endTime: shifts.endTime,
      breakMinutes: shifts.breakMinutes,
      workingMinutes: shifts.workingMinutes,
      graceMinutes: shifts.graceMinutes,
      isOvernight: shifts.isOvernight,
      lateRule: shifts.lateRule,
      earlyDepartureRule: shifts.earlyDepartureRule,
      overtimeRule: shifts.overtimeRule,
      weeklyOffDays: shifts.weeklyOffDays,
      isVariableWeeklyOff: shifts.isVariableWeeklyOff,
      status: shifts.status,
      isCommon: sql<boolean>`CASE WHEN ${shifts.companyId} IS NULL THEN TRUE ELSE FALSE END`,
      effectiveFrom: shifts.effectiveFrom,
      effectiveTo: shifts.effectiveTo,
    })
    .from(shifts)
    .leftJoin(companies, eq(shifts.companyId, companies.id))
    .leftJoin(locations, eq(shifts.locationId, locations.id));

    if (companyId) {
      query = query.where(or(eq(shifts.companyId, companyId), isNull(shifts.companyId))) as any;
    }

    const list = await query.orderBy(shifts.shiftCode);

    // Get count of actively assigned employees per shift
    const empCounts = await db
      .select({
        shiftId: employees.shiftId,
        count: sql<number>`count(*)`,
      })
      .from(employees)
      .where(and(eq(employees.status, 'ACTIVE'), sql`${employees.shiftId} IS NOT NULL`))
      .groupBy(employees.shiftId);

    const empCountMap = new Map(empCounts.map(e => [e.shiftId, Number(e.count)]));

    const enrichedList = list.map(s => {
      const parsedDays = parseWeeklyOffDays(s.weeklyOffDays);
      return {
        ...s,
        weeklyOffDaysList: parsedDays.length > 0 ? parsedDays : ['Sunday'],
        assignedEmployeeCount: empCountMap.get(s.id) || 0,
      };
    });

    res.json(enrichedList);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch shifts' });
  }
});

// Shift Change Impact Analysis: Warn user about impact on assigned employees
apiRouter.get('/shifts/:id/impact', async (req, res) => {
  try {
    const { id } = req.params;
    const [shift] = await db.select().from(shifts).where(eq(shifts.id, id));
    if (!shift) return res.status(404).json({ error: 'Shift not found' });

    const assignedEmployees = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(eq(employees.shiftId, id), eq(employees.status, 'ACTIVE')));

    const parsedDays = parseWeeklyOffDays(shift.weeklyOffDays);

    res.json({
      shiftId: id,
      shiftCode: shift.shiftCode,
      shiftName: shift.shiftName,
      weeklyOffDays: parsedDays,
      isVariableWeeklyOff: shift.isVariableWeeklyOff,
      assignedEmployeeCount: assignedEmployees.length,
      assignedEmployees,
      hasImpact: assignedEmployees.length > 0,
      warningMessage: assignedEmployees.length > 0
        ? `Warning: Modifying shift "${shift.shiftName}" will affect ${assignedEmployees.length} active employee(s). Changes to weekly off days will change scheduled rest days and attendance processing effective from the specified date.`
        : null,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to evaluate shift impact' });
  }
});

apiRouter.post('/shifts', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.shiftCode || !body.shiftName || !body.startTime || !body.endTime) {
      return res.status(400).json({ error: 'Required fields: shiftCode, shiftName, startTime, endTime' });
    }

    const targetCompanyId = sanitizeUuid(body.companyId);

    const existing = await db.select().from(shifts).where(
      and(
        targetCompanyId ? eq(shifts.companyId, targetCompanyId) : isNull(shifts.companyId),
        eq(shifts.shiftCode, body.shiftCode.toUpperCase().trim())
      )
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Shift code "${body.shiftCode}" already exists in this scope` });
    }

    const isVariableWeeklyOff = Boolean(body.isVariableWeeklyOff);
    let weeklyOffDaysJson = '["Sunday"]';

    if (!isVariableWeeklyOff) {
      const selectedDays = normalizeWeeklyOffDaysInput(body.weeklyOffDays);
      if (selectedDays.length === 0) {
        return res.status(400).json({
          error: 'Please select at least one weekly off day (Monday-Sunday) for fixed shifts, or enable "Variable Weekly Off".',
        });
      }
      weeklyOffDaysJson = JSON.stringify(selectedDays);
    } else {
      const selectedDays = normalizeWeeklyOffDaysInput(body.weeklyOffDays);
      weeklyOffDaysJson = JSON.stringify(selectedDays); // may be empty or guidance days
    }

    const [newShift] = await db.insert(shifts)
      .values({
        companyId: targetCompanyId,
        locationId: sanitizeUuid(body.locationId),
        shiftCode: body.shiftCode.toUpperCase().trim(),
        shiftName: body.shiftName.trim(),
        startTime: body.startTime,
        endTime: body.endTime,
        breakMinutes: Number(body.breakMinutes || 60),
        workingMinutes: Number(body.workingMinutes || 480),
        graceMinutes: Number(body.graceMinutes || 15),
        isOvernight: Boolean(body.isOvernight),
        lateRule: body.lateRule || '{"threshold_minutes": 15, "deduction_type": "None"}',
        earlyDepartureRule: body.earlyDepartureRule || '{"threshold_minutes": 15, "deduction_type": "None"}',
        overtimeRule: body.overtimeRule || '{"min_minutes": 60, "rate_multiplier": 1.5}',
        weeklyOffDays: weeklyOffDaysJson,
        isVariableWeeklyOff,
        status: body.status || 'ACTIVE',
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'shifts',
      recordId: newShift.id,
      newState: newShift,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    if (Array.isArray(body.assignedEmployeeIds) && body.assignedEmployeeIds.length > 0) {
      await db.update(employees)
        .set({ shiftId: newShift.id, updatedAt: new Date() })
        .where(inArray(employees.id, body.assignedEmployeeIds));
    }

    res.status(201).json({
      ...newShift,
      weeklyOffDaysList: parseWeeklyOffDays(newShift.weeklyOffDays),
      assignedEmployeeCount: Array.isArray(body.assignedEmployeeIds) ? body.assignedEmployeeIds.length : 0,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create shift' });
  }
});

apiRouter.put('/shifts/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(shifts).where(eq(shifts.id, id));
    if (!existing) return res.status(404).json({ error: 'Shift not found' });

    let isVariableWeeklyOff = existing.isVariableWeeklyOff;
    if (body.isVariableWeeklyOff !== undefined) {
      isVariableWeeklyOff = Boolean(body.isVariableWeeklyOff);
    }

    let weeklyOffDaysJson = existing.weeklyOffDays;
    if (body.weeklyOffDays !== undefined) {
      if (!isVariableWeeklyOff) {
        const selectedDays = normalizeWeeklyOffDaysInput(body.weeklyOffDays);
        if (selectedDays.length === 0) {
          return res.status(400).json({
            error: 'Please select at least one weekly off day (Monday-Sunday) for fixed shifts, or enable "Variable Weekly Off".',
          });
        }
        weeklyOffDaysJson = JSON.stringify(selectedDays);
      } else {
        const selectedDays = normalizeWeeklyOffDaysInput(body.weeklyOffDays);
        weeklyOffDaysJson = JSON.stringify(selectedDays);
      }
    }

    // Check how many employees are assigned to this shift for audit impact warning
    const [assignedCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employees)
      .where(and(eq(employees.shiftId, id), eq(employees.status, 'ACTIVE')));
    const empCount = Number(assignedCount?.count || 0);

    const [updated] = await db.update(shifts)
      .set({
        companyId: sanitizeUuid(body.companyId, existing.companyId),
        locationId: sanitizeUuid(body.locationId, existing.locationId),
        shiftName: body.shiftName?.trim() || existing.shiftName,
        startTime: body.startTime || existing.startTime,
        endTime: body.endTime || existing.endTime,
        breakMinutes: body.breakMinutes !== undefined ? Number(body.breakMinutes) : existing.breakMinutes,
        workingMinutes: body.workingMinutes !== undefined ? Number(body.workingMinutes) : existing.workingMinutes,
        graceMinutes: body.graceMinutes !== undefined ? Number(body.graceMinutes) : existing.graceMinutes,
        isOvernight: body.isOvernight !== undefined ? Boolean(body.isOvernight) : existing.isOvernight,
        lateRule: body.lateRule || existing.lateRule,
        earlyDepartureRule: body.earlyDepartureRule || existing.earlyDepartureRule,
        overtimeRule: body.overtimeRule || existing.overtimeRule,
        weeklyOffDays: weeklyOffDaysJson,
        isVariableWeeklyOff,
        status: body.status || existing.status,
        effectiveFrom: sanitizeDate(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: sanitizeDate(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: sanitizeUuid(req.dbUser?.id),
      })
      .where(eq(shifts.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'shifts',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    if (Array.isArray(body.assignedEmployeeIds) && body.assignedEmployeeIds.length > 0) {
      await db.update(employees)
        .set({ shiftId: id, updatedAt: new Date() })
        .where(inArray(employees.id, body.assignedEmployeeIds));
    }

    const [updatedCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employees)
      .where(and(eq(employees.shiftId, id), eq(employees.status, 'ACTIVE')));
    const finalEmpCount = Number(updatedCount?.count || empCount);

    const warning = (finalEmpCount > 0 && body.warnAcknowledged !== true)
      ? `Shift schedule updated successfully. Notice: ${finalEmpCount} active employee(s) are assigned to this shift. Changes to weekly off days take effect from ${updated.effectiveFrom}.`
      : null;

    res.json({
      ...updated,
      weeklyOffDaysList: parseWeeklyOffDays(updated.weeklyOffDays),
      assignedEmployeeCount: finalEmpCount,
      warning,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update shift' });
  }
});

apiRouter.patch('/shifts/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const [existing] = await db.select().from(shifts).where(eq(shifts.id, id));
    if (!existing) return res.status(404).json({ error: 'Shift not found' });

    const [updated] = await db.update(shifts)
      .set({ status, updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(shifts.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: status === 'ACTIVE' ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'Organization',
      tableName: 'shifts',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update shift status' });
  }
});

// ==========================================
// 12A. STANDARDS SHARING ACROSS COMPANIES
// ==========================================
apiRouter.get('/standards/stats', async (req, res) => {
  try {
    const [deptStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${departments.companyId} is null)`,
    }).from(departments);

    const [desigStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${designations.companyId} is null)`,
    }).from(designations);

    const [gradeStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${grades.companyId} is null)`,
    }).from(grades);

    const [posStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${jobPositions.companyId} is null)`,
    }).from(jobPositions);

    const [costStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${costCentres.companyId} is null)`,
    }).from(costCentres);

    const [catStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${employeeCategories.companyId} is null)`,
    }).from(employeeCategories);

    const [empTypeStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${employmentTypes.companyId} is null)`,
    }).from(employmentTypes);

    const [shiftStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${shifts.companyId} is null)`,
    }).from(shifts);

    const [locStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${locations.companyId} is null)`,
    }).from(locations);

    const [secStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${sections.companyId} is null)`,
    }).from(sections);

    const [calStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${workCalendars.companyId} is null)`,
    }).from(workCalendars);

    const [salStats] = await db.select({
      total: sql<number>`count(*)`,
      shared: sql<number>`count(*) filter (where ${salaryStructures.companyId} is null)`,
    }).from(salaryStructures);

    res.json({
      departments: { total: Number(deptStats?.total || 0), shared: Number(deptStats?.shared || 0) },
      designations: { total: Number(desigStats?.total || 0), shared: Number(desigStats?.shared || 0) },
      grades: { total: Number(gradeStats?.total || 0), shared: Number(gradeStats?.shared || 0) },
      jobPositions: { total: Number(posStats?.total || 0), shared: Number(posStats?.shared || 0) },
      costCentres: { total: Number(costStats?.total || 0), shared: Number(costStats?.shared || 0) },
      employeeCategories: { total: Number(catStats?.total || 0), shared: Number(catStats?.shared || 0) },
      employmentTypes: { total: Number(empTypeStats?.total || 0), shared: Number(empTypeStats?.shared || 0) },
      shifts: { total: Number(shiftStats?.total || 0), shared: Number(shiftStats?.shared || 0) },
      locations: { total: Number(locStats?.total || 0), shared: Number(locStats?.shared || 0) },
      sections: { total: Number(secStats?.total || 0), shared: Number(secStats?.shared || 0) },
      workCalendars: { total: Number(calStats?.total || 0), shared: Number(calStats?.shared || 0) },
      salaryStructures: { total: Number(salStats?.total || 0), shared: Number(salStats?.shared || 0) },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch standards stats' });
  }
});

const handleShareStandards = async (req: AuthRequest, res: any) => {
  try {
    const rawCompanyId = req.body?.sourceCompanyId ?? req.body?.companyId;
    const sanitized = sanitizeCompanyId(rawCompanyId);

    // If sourceCompanyId was provided as a non-empty string that is not a valid UUID
    if (rawCompanyId !== undefined && rawCompanyId !== null && rawCompanyId !== '' && rawCompanyId !== 'all' && rawCompanyId !== 'null' && !sanitized.isValid) {
      return res.status(400).json({ error: 'Valid company UUID required' });
    }

    const sourceCompanyId = sanitized.value;
    const now = new Date();
    const updatedByVal = sanitizeUuid(req.dbUser?.id) || null;

    let deptUpdated = 0;
    let desigUpdated = 0;
    let gradeUpdated = 0;
    let posUpdated = 0;
    let costUpdated = 0;
    let catUpdated = 0;
    let empTypeUpdated = 0;
    let shiftUpdated = 0;
    let locUpdated = 0;
    let secUpdated = 0;
    let calUpdated = 0;
    let salUpdated = 0;

    // Ensure legacy live schemas allow NULL company_id / location_id on all shared-standard tables
    await db.execute(sql`
      DO $$
      DECLARE
        t text;
      BEGIN
        FOR t IN SELECT unnest(ARRAY[
          'locations',
          'departments',
          'sections',
          'designations',
          'grades',
          'job_positions',
          'cost_centres',
          'employee_categories',
          'employment_types',
          'shifts',
          'work_calendars',
          'salary_structures'
        ]) LOOP
          IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = t AND column_name = 'company_id' AND is_nullable = 'NO'
          ) THEN
            EXECUTE format('ALTER TABLE %I ALTER COLUMN company_id DROP NOT NULL;', t);
          END IF;
        END LOOP;

        FOR t IN SELECT unnest(ARRAY[
          'job_positions',
          'cost_centres',
          'shifts',
          'sections',
          'work_calendars'
        ]) LOOP
          IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = t AND column_name = 'location_id' AND is_nullable = 'NO'
          ) THEN
            EXECUTE format('ALTER TABLE %I ALTER COLUMN location_id DROP NOT NULL;', t);
          END IF;
        END LOOP;
      END $$;
    `);

    if (sourceCompanyId) {
      // 1. Departments
      const d = await db.update(departments).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(departments.companyId, sourceCompanyId)).returning();
      deptUpdated = d.length;

      // 2. Designations
      const des = await db.update(designations).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(designations.companyId, sourceCompanyId)).returning();
      desigUpdated = des.length;

      // 3. Grades
      const g = await db.update(grades).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(grades.companyId, sourceCompanyId)).returning();
      gradeUpdated = g.length;

      // 4. Job Positions
      const p = await db.update(jobPositions).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(jobPositions.companyId, sourceCompanyId)).returning();
      posUpdated = p.length;

      // 5. Cost Centres
      const c = await db.update(costCentres).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(costCentres.companyId, sourceCompanyId)).returning();
      costUpdated = c.length;

      // 6. Categories
      const cat = await db.update(employeeCategories).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(employeeCategories.companyId, sourceCompanyId)).returning();
      catUpdated = cat.length;

      // 6B. Employment Types (collision-safe; table has no updatedAt/updatedBy)
      const existingSharedEt = await db.select({ typeCode: employmentTypes.typeCode }).from(employmentTypes).where(isNull(employmentTypes.companyId));
      const sharedEtCodes = new Set(existingSharedEt.map((e) => e.typeCode.toUpperCase().trim()));
      const companyEts = await db.select().from(employmentTypes).where(eq(employmentTypes.companyId, sourceCompanyId));
      const etIdsToShare = companyEts.filter((e) => !sharedEtCodes.has(e.typeCode.toUpperCase().trim())).map((e) => e.id);
      if (etIdsToShare.length > 0) {
        const etRows = await db.update(employmentTypes).set({ companyId: null }).where(inArray(employmentTypes.id, etIdsToShare)).returning();
        empTypeUpdated = etRows.length;
      }

      // 7. Shifts
      const s = await db.update(shifts).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(shifts.companyId, sourceCompanyId)).returning();
      shiftUpdated = s.length;

      // 8. Locations (Block 3) - Avoid collisions with existing shared locations
      const existingSharedLocs = await db.select({ locationCode: locations.locationCode }).from(locations).where(isNull(locations.companyId));
      const sharedCodeSet = new Set(existingSharedLocs.map(l => l.locationCode.toUpperCase().trim()));

      const companyLocs = await db.select().from(locations).where(eq(locations.companyId, sourceCompanyId));
      const locsToShare = companyLocs.filter(l => !sharedCodeSet.has(l.locationCode.toUpperCase().trim()));

      if (locsToShare.length > 0) {
        const idsToUpdate = locsToShare.map(l => l.id);
        const l = await db.update(locations)
          .set({ companyId: null, updatedAt: now, updatedBy: updatedByVal })
          .where(inArray(locations.id, idsToUpdate))
          .returning();
        locUpdated = l.length;
      }

      // 9. Sections
      const sec = await db.update(sections).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(sections.companyId, sourceCompanyId)).returning();
      secUpdated = sec.length;

      // 10. Calendars
      const cal = await db.update(workCalendars).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(eq(workCalendars.companyId, sourceCompanyId)).returning();
      calUpdated = cal.length;

      // 11. Salary Structures (table has no updated_by column)
      const sal = await db.update(salaryStructures).set({ companyId: null, updatedAt: now }).where(eq(salaryStructures.companyId, sourceCompanyId)).returning();
      salUpdated = sal.length;
    } else {
      // Share all company-bound standards
      // 1. Departments
      const d = await db.update(departments).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${departments.companyId} IS NOT NULL`).returning();
      deptUpdated = d.length;

      // 2. Designations
      const des = await db.update(designations).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${designations.companyId} IS NOT NULL`).returning();
      desigUpdated = des.length;

      // 3. Grades
      const g = await db.update(grades).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${grades.companyId} IS NOT NULL`).returning();
      gradeUpdated = g.length;

      // 4. Job Positions
      const p = await db.update(jobPositions).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${jobPositions.companyId} IS NOT NULL OR ${jobPositions.locationId} IS NOT NULL`).returning();
      posUpdated = p.length;

      // 5. Cost Centres
      const c = await db.update(costCentres).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${costCentres.companyId} IS NOT NULL OR ${costCentres.locationId} IS NOT NULL`).returning();
      costUpdated = c.length;

      // 6. Categories
      const cat = await db.update(employeeCategories).set({ companyId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${employeeCategories.companyId} IS NOT NULL`).returning();
      catUpdated = cat.length;

      // 6B. Employment Types (collision-safe; table has no updatedAt/updatedBy)
      const companyBoundEts = await db.select().from(employmentTypes).where(sql`${employmentTypes.companyId} IS NOT NULL`);
      if (companyBoundEts.length > 0) {
        const existingSharedEt = await db.select({ typeCode: employmentTypes.typeCode }).from(employmentTypes).where(isNull(employmentTypes.companyId));
        const sharedEtCodes = new Set(existingSharedEt.map((e) => e.typeCode.toUpperCase().trim()));
        const seenEtCodes = new Set<string>();
        const etIdsToShare: string[] = [];
        for (const et of companyBoundEts) {
          const code = et.typeCode.toUpperCase().trim();
          if (!sharedEtCodes.has(code) && !seenEtCodes.has(code)) {
            seenEtCodes.add(code);
            etIdsToShare.push(et.id);
          }
        }
        if (etIdsToShare.length > 0) {
          const etRows = await db.update(employmentTypes).set({ companyId: null }).where(inArray(employmentTypes.id, etIdsToShare)).returning();
          empTypeUpdated = etRows.length;
        }
      }

      // 7. Shifts
      const s = await db.update(shifts).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${shifts.companyId} IS NOT NULL OR ${shifts.locationId} IS NOT NULL`).returning();
      shiftUpdated = s.length;

      // 8. Locations (Block 4) - Avoid duplicate code collisions
      const companyBoundLocs = await db.select().from(locations).where(sql`${locations.companyId} IS NOT NULL`);
      if (companyBoundLocs.length > 0) {
        const existingShared = await db.select({ locationCode: locations.locationCode }).from(locations).where(isNull(locations.companyId));
        const sharedCodes = new Set(existingShared.map(l => l.locationCode.toUpperCase().trim()));

        const seenCodes = new Set<string>();
        const idsToUpdate: string[] = [];

        for (const loc of companyBoundLocs) {
          const code = loc.locationCode.toUpperCase().trim();
          if (!sharedCodes.has(code) && !seenCodes.has(code)) {
            seenCodes.add(code);
            idsToUpdate.push(loc.id);
          }
        }

        if (idsToUpdate.length > 0) {
          const l = await db.update(locations)
            .set({ companyId: null, updatedAt: now, updatedBy: updatedByVal })
            .where(inArray(locations.id, idsToUpdate))
            .returning();
          locUpdated = l.length;
        }
      }

      // 9. Sections
      const sec = await db.update(sections).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${sections.companyId} IS NOT NULL OR ${sections.locationId} IS NOT NULL`).returning();
      secUpdated = sec.length;

      // 10. Calendars
      const cal = await db.update(workCalendars).set({ companyId: null, locationId: null, updatedAt: now, updatedBy: updatedByVal }).where(sql`${workCalendars.companyId} IS NOT NULL OR ${workCalendars.locationId} IS NOT NULL`).returning();
      calUpdated = cal.length;

      // 11. Salary Structures (table has no updated_by column)
      const sal = await db.update(salaryStructures).set({ companyId: null, updatedAt: now }).where(sql`${salaryStructures.companyId} IS NOT NULL`).returning();
      salUpdated = sal.length;
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'standards',
      recordId: sourceCompanyId || 'ALL_STANDARDS',
      newState: { deptUpdated, desigUpdated, gradeUpdated, posUpdated, costUpdated, catUpdated, empTypeUpdated, shiftUpdated, locUpdated, secUpdated, calUpdated, salUpdated },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      message: 'All selected standards (Branches, Sections, Calendars/Holidays, Salary Structures, Departments, Designations, Grades, Positions, Cost Centres, Categories, Employment Types, Shifts) have been converted to Global / Shared Standards for all companies.',
      updated: {
        departments: deptUpdated,
        designations: desigUpdated,
        grades: gradeUpdated,
        jobPositions: posUpdated,
        costCentres: costUpdated,
        employeeCategories: catUpdated,
        employmentTypes: empTypeUpdated,
        shifts: shiftUpdated,
        locations: locUpdated,
        sections: secUpdated,
        workCalendars: calUpdated,
        salaryStructures: salUpdated,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to share standards' });
  }
};

apiRouter.post('/standards/share-all', handleShareStandards);
apiRouter.post('/system/share-standards', handleShareStandards);

// ==========================================
// 12B. EMPLOYEE-SPECIFIC WEEKLY OFF RULES
// ==========================================
apiRouter.get('/employee-weekly-off-rules', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, status, date } = req.query;

    const conditions: any[] = [];
    if (companyId) conditions.push(eq(employeeWeeklyOffRules.companyId, companyId as string));
    if (employeeId) conditions.push(eq(employeeWeeklyOffRules.employeeId, employeeId as string));
    if (status && status !== 'ALL') {
      conditions.push(eq(employeeWeeklyOffRules.status, status as string));
    }
    if (date) {
      const d = date as string;
      conditions.push(lte(employeeWeeklyOffRules.effectiveFrom, d));
      conditions.push(
        or(
          sql`${employeeWeeklyOffRules.effectiveTo} IS NULL`,
          gte(employeeWeeklyOffRules.effectiveTo, d)
        )
      );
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
        shiftCode: shifts.shiftCode,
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

// Trace and Resolve effective weekly off for employee on specific date
apiRouter.get('/employee-weekly-off-rules/resolve', async (req: AuthRequest, res) => {
  try {
    const { employeeId, date } = req.query;
    if (!employeeId || !date) {
      return res.status(400).json({ error: 'employeeId and date are required' });
    }

    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId as string));

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const resolution = await resolveEmployeeWeeklyOff(
      emp.id,
      date as string,
      emp.shiftId,
      emp.companyId
    );

    res.json({
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeId,
      date,
      assignedShiftId: emp.shiftId,
      ...resolution,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to resolve employee weekly off' });
  }
});

apiRouter.post('/employee-weekly-off-rules', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.companyId || !body.employeeId || !body.effectiveFrom) {
      return res.status(400).json({ error: 'companyId, employeeId, and effectiveFrom are required' });
    }

    const isRotating = Boolean(body.isRotating);
    let weeklyOffDaysJson = '["Sunday"]';

    if (!isRotating) {
      const selectedDays = normalizeWeeklyOffDaysInput(body.weeklyOffDays);
      if (selectedDays.length === 0) {
        return res.status(400).json({
          error: 'Please select at least one weekly off day (Monday-Sunday) or enable "Rotating Off".',
        });
      }
      weeklyOffDaysJson = JSON.stringify(selectedDays);
    } else {
      weeklyOffDaysJson = JSON.stringify([]);
    }

    const effectiveFrom = body.effectiveFrom;
    const effectiveTo = body.effectiveTo || null;

    if (effectiveTo && effectiveTo < effectiveFrom) {
      return res.status(400).json({ error: 'effectiveTo date must be on or after effectiveFrom date' });
    }

    // Check for conflicting overlapping active rule for same employee
    const existingRules = await db
      .select()
      .from(employeeWeeklyOffRules)
      .where(
        and(
          eq(employeeWeeklyOffRules.employeeId, body.employeeId),
          eq(employeeWeeklyOffRules.status, 'ACTIVE')
        )
      );

    const conflictingRule = existingRules.find(r => {
      const rStart = r.effectiveFrom;
      const rEnd = r.effectiveTo || '9999-12-31';
      const newStart = effectiveFrom;
      const newEnd = effectiveTo || '9999-12-31';
      return newStart <= rEnd && newEnd >= rStart;
    });

    if (conflictingRule) {
      if (body.resolveConflict !== true) {
        return res.status(409).json({
          error: `An active weekly off rule already exists starting from ${conflictingRule.effectiveFrom}. Set resolveConflict=true to auto-adjust and supersede the previous schedule.`,
          conflictingRuleId: conflictingRule.id,
          conflictingFrom: conflictingRule.effectiveFrom,
          conflictingTo: conflictingRule.effectiveTo,
        });
      } else {
        // Auto-close previous rule to day before new effectiveFrom to maintain accurate history!
        const prevEnd = new Date(effectiveFrom);
        prevEnd.setDate(prevEnd.getDate() - 1);
        const prevEndDateStr = prevEnd.toISOString().split('T')[0];

        if (prevEndDateStr < conflictingRule.effectiveFrom) {
          // If new start is before or same as previous start, supersede it
          await db
            .update(employeeWeeklyOffRules)
            .set({ status: 'INACTIVE', remarks: `${conflictingRule.remarks || ''} (Superseded by new rule)` })
            .where(eq(employeeWeeklyOffRules.id, conflictingRule.id));
        } else {
          await db
            .update(employeeWeeklyOffRules)
            .set({ effectiveTo: prevEndDateStr, updatedAt: sql`NOW()`, updatedBy: req.dbUser?.id || null })
            .where(eq(employeeWeeklyOffRules.id, conflictingRule.id));
        }
      }
    }

    const [newRule] = await db
      .insert(employeeWeeklyOffRules)
      .values({
        companyId: body.companyId,
        employeeId: body.employeeId,
        weeklyOffDays: weeklyOffDaysJson,
        isRotating,
        effectiveFrom,
        effectiveTo,
        remarks: body.remarks?.trim() || null,
        status: body.status || 'ACTIVE',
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

    // Optionally reprocess attendance for current date if effective
    const today = new Date().toISOString().split('T')[0];
    if (effectiveFrom <= today && (!effectiveTo || effectiveTo >= today)) {
      try {
        await processEmployeeDailyAttendance(body.employeeId, today, req.dbUser?.id);
      } catch (procErr) {
        console.warn('Notice reprocessing daily attendance on weekly off rule create:', procErr);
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

apiRouter.put('/employee-weekly-off-rules/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(employeeWeeklyOffRules).where(eq(employeeWeeklyOffRules.id, id));
    if (!existing) return res.status(404).json({ error: 'Employee weekly off rule not found' });

    let weeklyOffDaysJson = existing.weeklyOffDays;
    let isRotating = existing.isRotating;

    if (body.isRotating !== undefined) {
      isRotating = Boolean(body.isRotating);
    }

    if (body.weeklyOffDays !== undefined) {
      if (!isRotating) {
        const selectedDays = normalizeWeeklyOffDaysInput(body.weeklyOffDays);
        if (selectedDays.length === 0) {
          return res.status(400).json({ error: 'Please select at least one weekly off day (Monday-Sunday).' });
        }
        weeklyOffDaysJson = JSON.stringify(selectedDays);
      } else {
        weeklyOffDaysJson = JSON.stringify([]);
      }
    }

    const effectiveFrom = body.effectiveFrom || existing.effectiveFrom;
    const effectiveTo = body.effectiveTo !== undefined ? (body.effectiveTo || null) : existing.effectiveTo;

    if (effectiveTo && effectiveTo < effectiveFrom) {
      return res.status(400).json({ error: 'effectiveTo date must be on or after effectiveFrom date' });
    }

    const [updated] = await db
      .update(employeeWeeklyOffRules)
      .set({
        weeklyOffDays: weeklyOffDaysJson,
        isRotating,
        effectiveFrom,
        effectiveTo,
        remarks: body.remarks !== undefined ? body.remarks : existing.remarks,
        status: body.status || existing.status,
        updatedAt: sql`NOW()`,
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

    res.json({
      ...updated,
      weeklyOffDaysList: parseWeeklyOffDays(updated.weeklyOffDays),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update employee weekly off rule' });
  }
});

apiRouter.delete('/employee-weekly-off-rules/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(employeeWeeklyOffRules).where(eq(employeeWeeklyOffRules.id, id));
    if (!existing) return res.status(404).json({ error: 'Rule not found' });

    const [updated] = await db
      .update(employeeWeeklyOffRules)
      .set({ status: 'INACTIVE', updatedAt: sql`NOW()`, updatedBy: req.dbUser?.id || null })
      .where(eq(employeeWeeklyOffRules.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DEACTIVATE',
      module: 'Attendance',
      tableName: 'employee_weekly_off_rules',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Employee weekly off rule deactivated', rule: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to deactivate rule' });
  }
});

// ==========================================
// 13. HR POLICIES
// ==========================================
apiRouter.get('/policies', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const category = req.query.category as string;

    let query = db.select({
      id: hrPolicies.id,
      companyId: hrPolicies.companyId,
      companyName: companies.companyName,
      policyCode: hrPolicies.policyCode,
      policyName: hrPolicies.policyName,
      policyCategory: hrPolicies.policyCategory,
      description: hrPolicies.description,
      version: hrPolicies.version,
      documentReference: hrPolicies.documentReference,
      status: hrPolicies.status,
      effectiveFrom: hrPolicies.effectiveFrom,
      effectiveTo: hrPolicies.effectiveTo,
    })
    .from(hrPolicies)
    .innerJoin(companies, eq(hrPolicies.companyId, companies.id));

    const conditions = [];
    if (companyId) conditions.push(eq(hrPolicies.companyId, companyId));
    if (category) conditions.push(eq(hrPolicies.policyCategory, category));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(hrPolicies.policyName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch policies' });
  }
});

apiRouter.post('/policies', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.companyId || !body.policyCode || !body.policyName || !body.policyCategory || !body.description) {
      return res.status(400).json({ error: 'Required fields: companyId, policyCode, policyName, policyCategory, description' });
    }

    const version = body.version || '1.0';

    const [newPol] = await db.insert(hrPolicies)
      .values({
        companyId: body.companyId,
        policyCode: body.policyCode.toUpperCase().trim(),
        policyName: body.policyName.trim(),
        policyCategory: body.policyCategory,
        description: body.description,
        version,
        documentReference: body.documentReference || null,
        status: body.status || 'ACTIVE',
        effectiveFrom: body.effectiveFrom || new Date().toISOString().split('T')[0],
        effectiveTo: body.effectiveTo || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'hr_policies',
      recordId: newPol.id,
      newState: newPol,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newPol);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create policy' });
  }
});

apiRouter.put('/policies/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(hrPolicies).where(eq(hrPolicies.id, id));
    if (!existing) return res.status(404).json({ error: 'Policy not found' });

    const [updated] = await db.update(hrPolicies)
      .set({
        policyName: body.policyName?.trim() || existing.policyName,
        policyCategory: body.policyCategory || existing.policyCategory,
        description: cleanNullable(body.description, existing.description),
        documentReference: cleanNullable(body.documentReference, existing.documentReference),
        version: body.version || existing.version,
        status: body.status || existing.status,
        effectiveFrom: cleanNullable(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: cleanNullable(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(hrPolicies.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'hr_policies',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update policy' });
  }
});

// ==========================================
// 14. DOCUMENT TEMPLATES
// ==========================================
apiRouter.get('/document-templates', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select({
      id: documentTemplates.id,
      companyId: documentTemplates.companyId,
      companyName: companies.companyName,
      templateCode: documentTemplates.templateCode,
      templateName: documentTemplates.templateName,
      documentType: documentTemplates.documentType,
      templateContent: documentTemplates.templateContent,
      version: documentTemplates.version,
      status: documentTemplates.status,
      effectiveFrom: documentTemplates.effectiveFrom,
      effectiveTo: documentTemplates.effectiveTo,
    })
    .from(documentTemplates)
    .innerJoin(companies, eq(documentTemplates.companyId, companies.id));

    if (companyId) {
      query = query.where(eq(documentTemplates.companyId, companyId)) as any;
    }

    const list = await query.orderBy(documentTemplates.templateName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch templates' });
  }
});

apiRouter.post('/document-templates', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.companyId || !body.templateCode || !body.templateName || !body.documentType || !body.templateContent) {
      return res.status(400).json({ error: 'Required: companyId, templateCode, templateName, documentType, templateContent' });
    }

    const [newTemp] = await db.insert(documentTemplates)
      .values({
        companyId: body.companyId,
        templateCode: body.templateCode.toUpperCase().trim(),
        templateName: body.templateName.trim(),
        documentType: body.documentType,
        templateContent: body.templateContent,
        version: body.version || '1.0',
        status: body.status || 'ACTIVE',
        effectiveFrom: body.effectiveFrom || new Date().toISOString().split('T')[0],
        effectiveTo: body.effectiveTo || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'document_templates',
      recordId: newTemp.id,
      newState: newTemp,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newTemp);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create template' });
  }
});

apiRouter.put('/document-templates/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(documentTemplates).where(eq(documentTemplates.id, id));
    if (!existing) return res.status(404).json({ error: 'Template not found' });

    const [updated] = await db.update(documentTemplates)
      .set({
        templateName: body.templateName?.trim() || existing.templateName,
        documentType: body.documentType || existing.documentType,
        templateContent: cleanNullable(body.templateContent, existing.templateContent),
        version: body.version || existing.version,
        status: body.status || existing.status,
        effectiveFrom: cleanNullable(body.effectiveFrom, existing.effectiveFrom) || existing.effectiveFrom,
        effectiveTo: cleanNullable(body.effectiveTo, existing.effectiveTo),
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(documentTemplates.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'document_templates',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update template' });
  }
});

// ==========================================
// 15. HR CALENDAR & HOLIDAYS
// ==========================================
apiRouter.get('/calendars', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    let query = db.select({
      id: workCalendars.id,
      companyId: workCalendars.companyId,
      companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
      locationId: workCalendars.locationId,
      locationName: locations.locationName,
      calendarCode: workCalendars.calendarCode,
      calendarName: workCalendars.calendarName,
      calendarYear: workCalendars.calendarYear,
      status: workCalendars.status,
      effectiveFrom: workCalendars.effectiveFrom,
      effectiveTo: workCalendars.effectiveTo,
    })
    .from(workCalendars)
    .leftJoin(companies, eq(workCalendars.companyId, companies.id))
    .leftJoin(locations, eq(workCalendars.locationId, locations.id));

    if (companyId) {
      query = query.where(or(eq(workCalendars.companyId, companyId), isNull(workCalendars.companyId))) as any;
    }

    const list = await query.orderBy(workCalendars.calendarYear);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch calendars' });
  }
});

apiRouter.post('/calendars', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.calendarCode || !body.calendarName || !body.calendarYear || !body.effectiveFrom || !body.effectiveTo) {
      return res.status(400).json({ error: 'Required: calendarCode, calendarName, calendarYear, effectiveFrom, effectiveTo' });
    }

    const [newCal] = await db.insert(workCalendars)
      .values({
        companyId: sanitizeUuid(body.companyId),
        locationId: sanitizeUuid(body.locationId),
        calendarCode: body.calendarCode.toUpperCase().trim(),
        calendarName: body.calendarName.trim(),
        calendarYear: Number(body.calendarYear),
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo) || new Date().toISOString().split('T')[0],
        status: body.status || 'ACTIVE',
        createdBy: sanitizeUuid(req.dbUser?.id),
      })
      .returning();

    // Default Sunday weekly off
    await db.insert(weeklyOffRules).values({
      calendarId: newCal.id,
      dayOfWeek: 0, // Sunday
      isHalfDay: false,
      weekNumbers: '[1,2,3,4,5]',
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'work_calendars',
      recordId: newCal.id,
      newState: newCal,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newCal);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create work calendar' });
  }
});

apiRouter.get('/calendars/:id/holidays', async (req, res) => {
  try {
    const { id } = req.params;
    const list = await db.select().from(holidays).where(eq(holidays.calendarId, id)).orderBy(holidays.holidayDate);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch holidays' });
  }
});

apiRouter.post('/calendars/:id/holidays', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.holidayName || !body.holidayType || !body.holidayDate) {
      return res.status(400).json({ error: 'Required: holidayName, holidayType, holidayDate' });
    }

    const [newH] = await db.insert(holidays)
      .values({
        calendarId: id,
        holidayName: body.holidayName.trim(),
        holidayType: body.holidayType,
        holidayDate: body.holidayDate,
        isOptional: Boolean(body.isOptional),
        description: body.description || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'holidays',
      recordId: newH.id,
      newState: newH,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newH);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to add holiday' });
  }
});

apiRouter.delete('/holidays/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(holidays).where(eq(holidays.id, id));
    if (!existing) return res.status(404).json({ error: 'Holiday not found' });

    await db.delete(holidays).where(eq(holidays.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Organization',
      tableName: 'holidays',
      recordId: id,
      previousState: existing,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete holiday' });
  }
});

// ==========================================
// 16. APPROVAL HIERARCHY
// ==========================================
apiRouter.get('/approval-workflows', async (req, res) => {
  try {
    const companyId = req.query.companyId as string;
    const requestType = req.query.requestType as string;
    const module = req.query.module as string;

    let query = db.select({
      id: approvalWorkflows.id,
      companyId: approvalWorkflows.companyId,
      companyName: companies.companyName,
      locationId: approvalWorkflows.locationId,
      locationName: locations.locationName,
      departmentId: approvalWorkflows.departmentId,
      departmentName: departments.departmentName,
      employeeCategoryId: approvalWorkflows.employeeCategoryId,
      employeeCategoryName: employeeCategories.categoryName,
      gradeId: approvalWorkflows.gradeId,
      gradeName: grades.gradeName,
      requestType: approvalWorkflows.requestType,
      module: approvalWorkflows.module,
      subRequestType: approvalWorkflows.subRequestType,
      minAmount: approvalWorkflows.minAmount,
      maxAmount: approvalWorkflows.maxAmount,
      isDefault: approvalWorkflows.isDefault,
      priority: approvalWorkflows.priority,
      version: approvalWorkflows.version,
      workflowName: approvalWorkflows.workflowName,
      description: approvalWorkflows.description,
      status: approvalWorkflows.status,
      createdAt: approvalWorkflows.createdAt,
      updatedAt: approvalWorkflows.updatedAt,
    })
    .from(approvalWorkflows)
    .innerJoin(companies, eq(approvalWorkflows.companyId, companies.id))
    .leftJoin(locations, eq(approvalWorkflows.locationId, locations.id))
    .leftJoin(departments, eq(approvalWorkflows.departmentId, departments.id))
    .leftJoin(employeeCategories, eq(approvalWorkflows.employeeCategoryId, employeeCategories.id))
    .leftJoin(grades, eq(approvalWorkflows.gradeId, grades.id));

    const conditions = [];
    if (companyId) conditions.push(eq(approvalWorkflows.companyId, companyId));
    if (requestType) conditions.push(eq(approvalWorkflows.requestType, requestType));
    if (module) conditions.push(eq(approvalWorkflows.module, module));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const workflows = await query.orderBy(desc(approvalWorkflows.priority), approvalWorkflows.workflowName);

    // Fetch levels for all returned workflows
    const workflowIds = workflows.map(w => w.id);
    let levels: any[] = [];
    if (workflowIds.length > 0) {
      levels = await db.select({
        id: approvalLevels.id,
        workflowId: approvalLevels.workflowId,
        levelOrder: approvalLevels.levelOrder,
        levelName: approvalLevels.levelName,
        approverType: approvalLevels.approverType,
        positionId: approvalLevels.positionId,
        positionTitle: jobPositions.positionTitle,
        roleId: approvalLevels.roleId,
        roleName: roles.roleName,
        userId: approvalLevels.userId,
        userName: sql<string>`concat(${users.firstName}, ' ', coalesce(${users.lastName}, ''))`,
        slaHours: approvalLevels.slaHours,
        autoEscalate: approvalLevels.autoEscalate,
        approvalMode: approvalLevels.approvalMode,
        completionRule: approvalLevels.completionRule,
        escalateToType: approvalLevels.escalateToType,
        escalateToUserId: approvalLevels.escalateToUserId,
        escalateToRoleId: approvalLevels.escalateToRoleId,
        escalateAfterHours: approvalLevels.escalateAfterHours,
        reminderHours: approvalLevels.reminderHours,
        canReturnForCorrection: approvalLevels.canReturnForCorrection,
        canReassign: approvalLevels.canReassign,
        preventSelfApproval: approvalLevels.preventSelfApproval,
      })
      .from(approvalLevels)
      .leftJoin(jobPositions, eq(approvalLevels.positionId, jobPositions.id))
      .leftJoin(roles, eq(approvalLevels.roleId, roles.id))
      .leftJoin(users, eq(approvalLevels.userId, users.id))
      .where(sql`${approvalLevels.workflowId} IN ${workflowIds}`)
      .orderBy(approvalLevels.levelOrder);
    }

    const fullWorkflows = workflows.map(w => ({
      ...w,
      levels: levels.filter(l => l.workflowId === w.id),
    }));

    res.json(fullWorkflows);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch workflows' });
  }
});

apiRouter.post('/approval-workflows', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.companyId || !body.requestType || !body.workflowName) {
      return res.status(400).json({ error: 'Required: companyId, requestType, workflowName' });
    }

    const [newWf] = await db.insert(approvalWorkflows)
      .values({
        companyId: body.companyId,
        locationId: sanitizeUuid(body.locationId),
        departmentId: sanitizeUuid(body.departmentId),
        employeeCategoryId: sanitizeUuid(body.employeeCategoryId),
        gradeId: sanitizeUuid(body.gradeId),
        requestType: body.requestType,
        module: sanitizeString(body.module) || body.requestType.toUpperCase(),
        subRequestType: sanitizeString(body.subRequestType) || body.requestType,
        minAmount: body.minAmount !== undefined && body.minAmount !== null && body.minAmount !== '' ? String(body.minAmount) : null,
        maxAmount: body.maxAmount !== undefined && body.maxAmount !== null && body.maxAmount !== '' ? String(body.maxAmount) : null,
        isDefault: Boolean(body.isDefault),
        priority: Number(body.priority || 100),
        version: Number(body.version || 1),
        workflowName: body.workflowName.trim(),
        description: sanitizeString(body.description),
        status: body.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    // Insert levels if provided
    if (Array.isArray(body.levels) && body.levels.length > 0) {
      for (let i = 0; i < body.levels.length; i++) {
        const lvl = body.levels[i];
        await db.insert(approvalLevels).values({
          workflowId: newWf.id,
          levelOrder: lvl.levelOrder || i + 1,
          levelName: lvl.levelName || `Level ${i + 1}`,
          approverType: lvl.approverType || 'Direct Supervisor',
          positionId: sanitizeUuid(lvl.positionId),
          roleId: sanitizeUuid(lvl.roleId),
          userId: sanitizeUuid(lvl.userId),
          slaHours: Number(lvl.slaHours || 48),
          autoEscalate: Boolean(lvl.autoEscalate),
          approvalMode: lvl.approvalMode || 'SEQUENTIAL',
          completionRule: lvl.completionRule || 'ALL',
          escalateToType: sanitizeString(lvl.escalateToType),
          escalateToUserId: sanitizeUuid(lvl.escalateToUserId),
          escalateToRoleId: sanitizeUuid(lvl.escalateToRoleId),
          escalateAfterHours: lvl.escalateAfterHours ? Number(lvl.escalateAfterHours) : 24,
          reminderHours: lvl.reminderHours ? Number(lvl.reminderHours) : 12,
          canReturnForCorrection: lvl.canReturnForCorrection !== false,
          canReassign: lvl.canReassign !== false,
          preventSelfApproval: lvl.preventSelfApproval !== false,
        });
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'approval_workflows',
      recordId: newWf.id,
      newState: newWf,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newWf);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create approval workflow' });
  }
});

apiRouter.put('/approval-workflows/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(approvalWorkflows).where(eq(approvalWorkflows.id, id));
    if (!existing) return res.status(404).json({ error: 'Approval workflow not found' });

    const [updated] = await db.update(approvalWorkflows)
      .set({
        workflowName: body.workflowName?.trim() || existing.workflowName,
        requestType: body.requestType || existing.requestType,
        module: sanitizeString(body.module) || existing.module,
        subRequestType: sanitizeString(body.subRequestType) || existing.subRequestType,
        locationId: body.locationId !== undefined ? sanitizeUuid(body.locationId) : existing.locationId,
        departmentId: body.departmentId !== undefined ? sanitizeUuid(body.departmentId) : existing.departmentId,
        employeeCategoryId: body.employeeCategoryId !== undefined ? sanitizeUuid(body.employeeCategoryId) : existing.employeeCategoryId,
        gradeId: body.gradeId !== undefined ? sanitizeUuid(body.gradeId) : existing.gradeId,
        minAmount: body.minAmount !== undefined && body.minAmount !== null && body.minAmount !== '' ? String(body.minAmount) : null,
        maxAmount: body.maxAmount !== undefined && body.maxAmount !== null && body.maxAmount !== '' ? String(body.maxAmount) : null,
        isDefault: body.isDefault !== undefined ? Boolean(body.isDefault) : existing.isDefault,
        priority: body.priority !== undefined ? Number(body.priority) : existing.priority,
        version: (existing.version || 1) + 1,
        description: body.description !== undefined ? sanitizeString(body.description) : existing.description,
        status: body.status || existing.status,
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(approvalWorkflows.id, id))
      .returning();

    // If levels provided, sync them
    if (Array.isArray(body.levels)) {
      await db.delete(approvalLevels).where(eq(approvalLevels.workflowId, id));
      for (let i = 0; i < body.levels.length; i++) {
        const lvl = body.levels[i];
        await db.insert(approvalLevels).values({
          workflowId: id,
          levelOrder: i + 1,
          levelName: lvl.levelName || `Level ${i + 1}`,
          approverType: lvl.approverType || 'Direct Supervisor',
          positionId: sanitizeUuid(lvl.positionId),
          roleId: sanitizeUuid(lvl.roleId),
          userId: sanitizeUuid(lvl.userId),
          slaHours: Number(lvl.slaHours || 48),
          autoEscalate: Boolean(lvl.autoEscalate),
          approvalMode: lvl.approvalMode || 'SEQUENTIAL',
          completionRule: lvl.completionRule || 'ALL',
          escalateToType: sanitizeString(lvl.escalateToType),
          escalateToUserId: sanitizeUuid(lvl.escalateToUserId),
          escalateToRoleId: sanitizeUuid(lvl.escalateToRoleId),
          escalateAfterHours: lvl.escalateAfterHours ? Number(lvl.escalateAfterHours) : 24,
          reminderHours: lvl.reminderHours ? Number(lvl.reminderHours) : 12,
          canReturnForCorrection: lvl.canReturnForCorrection !== false,
          canReassign: lvl.canReassign !== false,
          preventSelfApproval: lvl.preventSelfApproval !== false,
        });
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Organization',
      tableName: 'approval_workflows',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update workflow' });
  }
});

apiRouter.delete('/approval-workflows/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [existing] = await db.select().from(approvalWorkflows).where(eq(approvalWorkflows.id, id));
    if (!existing) return res.status(404).json({ error: 'Approval workflow not found' });

    // Toggle status to INACTIVE to preserve audit history and pending transactions
    const [updated] = await db
      .update(approvalWorkflows)
      .set({ status: 'INACTIVE', updatedAt: new Date(), updatedBy: req.dbUser?.id || null })
      .where(eq(approvalWorkflows.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'Organization',
      tableName: 'approval_workflows',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ message: 'Approval workflow deactivated successfully', workflow: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to deactivate workflow' });
  }
});

// Route Simulation & Route Preview endpoint
apiRouter.post('/approval-workflows/preview-route', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, requestType, amount } = req.body;
    if (!companyId || !requestType) {
      return res.status(400).json({ error: 'Required: companyId, requestType' });
    }

    const preview = await previewApprovalHierarchy({
      companyId,
      employeeId,
      requestType,
      amount: amount ? Number(amount) : undefined,
    });

    res.json(preview);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to simulate approval route' });
  }
});

// Central Pending Approvals Queue
apiRouter.get('/approvals/central-queue', async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser?.id) return res.status(401).json({ error: 'Unauthorized' });

    const roleNames = [
      (req.dbUser as any).roleName,
      ...(req.effectiveAccess?.roles || []).map((r) => `${r.roleCode || ''} ${r.roleName || ''}`),
    ]
      .filter(Boolean)
      .join(',');

    const rawCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : '';
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const companyId = uuidRegex.test(rawCompanyId) ? rawCompanyId : undefined;

    const items = await getCentralPendingApprovals({
      userId: req.dbUser.id,
      companyId,
      roleName: roleNames,
      isSuperAdmin: Boolean(req.dbUser.isSuperAdmin),
      scopeType: req.query.scope as any,
    });

    res.json(items);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch central pending approvals' });
  }
});

// Universal Approval Action Dispatcher
apiRouter.post('/approvals/action', async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser?.id) return res.status(401).json({ error: 'Unauthorized' });

    const { module, requestId, action, remarks, reassignToUserId } = req.body;
    if (!module || !requestId || !action) {
      return res.status(400).json({ error: 'Required: module, requestId, action' });
    }

    const roleNames = [
      (req.dbUser as any).roleName,
      ...(req.effectiveAccess?.roles || []).map((r) => `${r.roleCode || ''} ${r.roleName || ''}`),
    ]
      .filter(Boolean)
      .join(',');

    const result = await executeUniversalApprovalAction({
      module,
      requestId,
      action,
      remarks,
      reassignToUserId,
      actorUserId: req.dbUser.id,
      roleName: roleNames,
      isSuperAdmin: Boolean(req.dbUser.isSuperAdmin),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to process approval action' });
  }
});

// ==========================================
// 17. ROLES & PERMISSIONS
// ==========================================
function hasSecurityPermission(
  req: AuthRequest,
  allowedPerms: string[],
  allowedRoles: string[] = []
): boolean {
  if (req.dbUser?.isSuperAdmin) return true;
  const roleCodes = req.effectiveAccess?.roles?.map((r) => r.roleCode.toUpperCase()) || [];
  if (roleCodes.includes('SUPER_ADMIN')) return true;
  if (allowedRoles.some((rc) => roleCodes.includes(rc.toUpperCase()))) return true;
  const permCodes = req.effectiveAccess?.effectivePermissions?.map((p) => p.permissionCode) || [];
  return allowedPerms.some((pc) => permCodes.includes(pc));
}

apiRouter.get('/roles', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(
        req,
        ['admin:roles:manage', 'admin:permissions:manage', 'admin:users:manage', 'admin:masters:manage', 'security:role:manage'],
        ['SYS_ADMIN']
      )
    ) {
      return res.status(403).json({ error: 'Access denied. Insufficient privileges to view roles.' });
    }
    const list = await db.select().from(roles).orderBy(roles.roleName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch roles' });
  }
});

apiRouter.post('/roles', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(req, ['admin:roles:manage', 'admin:permissions:manage', 'security:role:manage'])
    ) {
      return res.status(403).json({ error: 'Access denied. Role management permission required.' });
    }
    const body = req.body;
    if (!body.roleCode || !body.roleName) {
      return res.status(400).json({ error: 'Required: roleCode, roleName' });
    }

    const [newRole] = await db.insert(roles)
      .values({
        roleCode: body.roleCode.toUpperCase().trim(),
        roleName: body.roleName.trim(),
        description: body.description || null,
        isSystemRole: false,
        status: body.status || 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Security',
      tableName: 'roles',
      recordId: newRole.id,
      newState: newRole,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newRole);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create role' });
  }
});

apiRouter.get('/permissions', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(
        req,
        ['admin:roles:manage', 'admin:permissions:manage', 'admin:users:manage', 'security:role:manage'],
        ['SYS_ADMIN']
      )
    ) {
      return res.status(403).json({ error: 'Access denied. Insufficient privileges to view permissions.' });
    }
    const list = await db.select().from(permissions).orderBy(permissions.module, permissions.permissionName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch permissions' });
  }
});

apiRouter.get('/permissions/matrix-catalog', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(
        req,
        ['admin:roles:manage', 'admin:permissions:manage', 'admin:users:manage', 'security:role:manage'],
        ['SYS_ADMIN', 'HR_ADMIN', 'HR_MANAGER']
      )
    ) {
      return res.status(403).json({ error: 'Access denied. Insufficient privileges to view permissions catalog.' });
    }
    const catalog = await getGranularPermissionCatalog();
    res.json(catalog);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch permission matrix catalog' });
  }
});

apiRouter.get('/roles/:id/permissions', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(
        req,
        ['admin:roles:manage', 'admin:permissions:manage', 'admin:users:manage', 'security:role:manage'],
        ['SYS_ADMIN']
      )
    ) {
      return res.status(403).json({ error: 'Access denied. Insufficient privileges to view role permissions.' });
    }
    const { id } = req.params;
    const assigned = await db.select({
      id: permissions.id,
      module: permissions.module,
      permissionCode: permissions.permissionCode,
      permissionName: permissions.permissionName,
    })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, id));

    res.json(assigned);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch role permissions' });
  }
});

apiRouter.post('/roles/:id/permissions', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(req, ['admin:roles:manage', 'admin:permissions:manage', 'security:role:manage'])
    ) {
      return res.status(403).json({ error: 'Access denied. Role permission assignment privileges required.' });
    }
    const { id } = req.params;
    const { permissionIds, permissionCodes } = req.body;
    const targetItems = permissionIds || permissionCodes;

    if (!Array.isArray(targetItems)) {
      return res.status(400).json({ error: 'permissionIds or permissionCodes array is required' });
    }

    const appliedCount = await setRolePermissionsByCodesOrIds(id, targetItems);

    await logAudit({
      userId: req.dbUser?.id,
      action: 'PERMISSION_CHANGE',
      module: 'Security',
      tableName: 'role_permissions',
      recordId: id,
      newState: { roleId: id, totalAssigned: appliedCount },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, count: appliedCount });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update role permissions' });
  }
});

apiRouter.get('/users', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(
        req,
        ['admin:users:manage', 'USER_ACCOUNT_VIEW', 'admin:users:view', 'security:user:manage', 'admin:masters:manage'],
        ['SYS_ADMIN']
      )
    ) {
      return res.status(403).json({ error: 'Access denied. Administrative user directory privileges required.' });
    }
    const list = await db.select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      phone: users.phone,
      status: users.status,
      isSuperAdmin: users.isSuperAdmin,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(users.firstName);

    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch users' });
  }
});

// ==========================================
// 18. AUDIT LOGS
// ==========================================
apiRouter.get('/audit-logs', async (req: AuthRequest, res) => {
  try {
    if (
      !hasSecurityPermission(
        req,
        ['security:audit:view', 'admin:users:manage', 'admin:roles:manage'],
        ['SYS_ADMIN', 'AUDITOR']
      )
    ) {
      return res.status(403).json({ error: 'Access denied. Audit log inspection requires administrative or auditor privileges.' });
    }
    const limit = Math.min(Number(req.query.limit || 50), 100);
    const offset = Number(req.query.offset || 0);
    const moduleFilter = req.query.module as string;
    const actionFilter = req.query.action as string;

    let query = db.select({
      id: auditLogs.id,
      userId: auditLogs.userId,
      userEmail: users.email,
      userFirstName: users.firstName,
      userLastName: users.lastName,
      action: auditLogs.action,
      module: auditLogs.module,
      tableName: auditLogs.tableName,
      recordId: auditLogs.recordId,
      previousState: auditLogs.previousState,
      newState: auditLogs.newState,
      ipAddress: auditLogs.ipAddress,
      performedAt: auditLogs.performedAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id));

    const conditions = [];
    if (moduleFilter) conditions.push(eq(auditLogs.module, moduleFilter));
    if (actionFilter) conditions.push(eq(auditLogs.action, actionFilter));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const list = await query.orderBy(desc(auditLogs.performedAt)).limit(limit).offset(offset);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch audit logs' });
  }
});

// ==========================================
// DEMO SEEDING ENDPOINT (Clearly marked demo data)
// ==========================================
apiRouter.post('/system/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const existingComp = await db.select().from(companies).limit(1);
    if (existingComp.length > 0) {
      return res.status(400).json({ message: 'Database already has records. Seeding skipped to protect existing data.' });
    }

    // 1. Create Demo Holding Company
    const [demoCompany] = await db.insert(companies).values({
      companyCode: 'INDUS-CORP',
      companyName: 'Indus Industries Limited [DEMO]',
      legalName: 'Indus Industries Limited Public Listed Co.',
      registrationNumber: 'CUIN-00987123',
      ntn: '4392817-4',
      strn: '3277876123456',
      address: 'Plot 42, Block 6, PECHS Industrial Area',
      city: 'Karachi',
      province: 'Sindh',
      country: 'Pakistan',
      phone: '+92 21 34567890',
      email: 'info@indus-industries.demo',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // 2. Locations
    const [ho] = await db.insert(locations).values({
      companyId: demoCompany.id,
      locationCode: 'HO-KHI',
      locationName: 'Karachi Head Office [DEMO]',
      locationType: 'Head Office',
      address: 'Tower A, PECHS Commercial Zone',
      city: 'Karachi',
      province: 'Sindh',
      country: 'Pakistan',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    const [plant] = await db.insert(locations).values({
      companyId: demoCompany.id,
      locationCode: 'PLT-PORT-QASIM',
      locationName: 'Port Qasim Manufacturing Complex [DEMO]',
      locationType: 'Plant',
      address: 'Sector 5, Eastern Industrial Zone, Port Qasim',
      city: 'Karachi',
      province: 'Sindh',
      country: 'Pakistan',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // 3. Departments
    const [hrDept] = await db.insert(departments).values({
      companyId: demoCompany.id,
      locationId: ho.id,
      departmentCode: 'HR',
      departmentName: 'Human Resources & Talent Management [DEMO]',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    const [prodDept] = await db.insert(departments).values({
      companyId: demoCompany.id,
      locationId: plant.id,
      departmentCode: 'PROD',
      departmentName: 'Production & Plant Operations [DEMO]',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // Sub-department
    const [recruitmentDept] = await db.insert(departments).values({
      companyId: demoCompany.id,
      locationId: ho.id,
      departmentCode: 'HR-REC',
      departmentName: 'Talent Acquisition & Onboarding [DEMO]',
      parentDepartmentId: hrDept.id,
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // 4. Sections
    await db.insert(sections).values([
      {
        departmentId: hrDept.id,
        locationId: ho.id,
        sectionCode: 'HR-OPS',
        sectionName: 'HR Operations & Services [DEMO]',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      },
      {
        departmentId: prodDept.id,
        locationId: plant.id,
        sectionCode: 'PROD-ASSY',
        sectionName: 'Line Assembly 1 [DEMO]',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      }
    ]);

    // 5. Designations
    const [desHRM] = await db.insert(designations).values({
      companyId: demoCompany.id,
      designationCode: 'DES-HR-MGR',
      designationName: 'Human Resource Manager [DEMO]',
      description: 'Oversees organizational development, payroll and employee relations.',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    const [desEng] = await db.insert(designations).values({
      companyId: demoCompany.id,
      designationCode: 'DES-SR-ENG',
      designationName: 'Senior Production Engineer [DEMO]',
      description: 'Supervises plant production floor and machinery maintenance.',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // 6. Grades
    const [gradeM2] = await db.insert(grades).values({
      companyId: demoCompany.id,
      gradeCode: 'GR-M2',
      gradeName: 'Management Band 2 (Mid-Senior) [DEMO]',
      level: 6,
      minimumSalary: '180000.00',
      maximumSalary: '320000.00',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    const [gradeE1] = await db.insert(grades).values({
      companyId: demoCompany.id,
      gradeCode: 'GR-E1',
      gradeName: 'Executive / Technical Band 1 [DEMO]',
      level: 4,
      minimumSalary: '95000.00',
      maximumSalary: '175000.00',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // 7. Positions
    await db.insert(jobPositions).values([
      {
        companyId: demoCompany.id,
        locationId: ho.id,
        departmentId: hrDept.id,
        designationId: desHRM.id,
        gradeId: gradeM2.id,
        positionCode: 'POS-HRM-001',
        positionTitle: 'Head of People Operations [DEMO]',
        approvedHeadcount: 1,
        status: 'Vacant',
        createdBy: req.dbUser?.id || null,
      },
      {
        companyId: demoCompany.id,
        locationId: plant.id,
        departmentId: prodDept.id,
        designationId: desEng.id,
        gradeId: gradeE1.id,
        positionCode: 'POS-ENG-002',
        positionTitle: 'Lead Process Engineer [DEMO]',
        approvedHeadcount: 3,
        status: 'Vacant',
        createdBy: req.dbUser?.id || null,
      }
    ]);

    // 8. Cost Centres
    await db.insert(costCentres).values([
      {
        companyId: demoCompany.id,
        locationId: ho.id,
        departmentId: hrDept.id,
        costCentreCode: 'CC-001',
        costCentreName: 'General Administrative & Corporate Services [DEMO]',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      },
      {
        companyId: demoCompany.id,
        locationId: plant.id,
        departmentId: prodDept.id,
        costCentreCode: 'CC-002',
        costCentreName: 'Direct Plant Manufacturing Costs [DEMO]',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      }
    ]);

    // 9. Employee Categories
    await db.insert(employeeCategories).values([
      {
        companyId: demoCompany.id,
        categoryCode: 'CAT-EXEC',
        categoryName: 'Corporate Executive [DEMO]',
        description: 'Salaried monthly payroll staff subject to corporate benefits.',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      },
      {
        companyId: demoCompany.id,
        categoryCode: 'CAT-WRK',
        categoryName: 'Manufacturing Technical Worker [DEMO]',
        description: 'Industrial plant technicians covered under statutory overtime rules.',
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      }
    ]);

    // 10. Shifts (Day and Overnight Shift)
    await db.insert(shifts).values([
      {
        companyId: demoCompany.id,
        locationId: ho.id,
        shiftCode: 'SH-GEN',
        shiftName: 'General Corporate Shift (09:00 - 18:00) [DEMO]',
        startTime: '09:00',
        endTime: '18:00',
        breakMinutes: 60,
        workingMinutes: 480,
        graceMinutes: 15,
        isOvernight: false,
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      },
      {
        companyId: demoCompany.id,
        locationId: plant.id,
        shiftCode: 'SH-NIGHT',
        shiftName: 'Plant Night Shift (22:00 - 06:30 Overnight) [DEMO]',
        startTime: '22:00',
        endTime: '06:30',
        breakMinutes: 45,
        workingMinutes: 465,
        graceMinutes: 10,
        isOvernight: true,
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      }
    ]);

    // 11. HR Policies
    await db.insert(hrPolicies).values({
      companyId: demoCompany.id,
      policyCode: 'POL-ATT-01',
      policyName: 'Workplace Attendance and Punctuality Standard [DEMO]',
      policyCategory: 'Attendance',
      description: 'Covers core business hours, automated biometric check-in grace limits, and penalty deductions for recurrent tardiness.',
      version: '1.0',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    });

    // 12. Document Template
    await db.insert(documentTemplates).values({
      companyId: demoCompany.id,
      templateCode: 'TMP-OFFER-01',
      templateName: 'Standard Executive Offer Letter [DEMO]',
      documentType: 'Offer Letter',
      templateContent: `<div style="font-family: Arial, sans-serif; padding: 24px;">
  <h2>LETTER OF EMPLOYMENT OFFER</h2>
  <p>Dear <strong>{{employee_name}}</strong>,</p>
  <p>We are delighted to extend this formal offer of employment for the position of <strong>{{designation}}</strong> in the <strong>{{department}}</strong> department at <strong>{{company_name}}</strong>.</p>
  <p><strong>Joining Date:</strong> {{joining_date}}<br>
  <strong>Salary Compensation:</strong> PKR {{salary}} per month</p>
  <p>We look forward to welcoming you to the organization.</p>
</div>`,
      version: '1.0',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    });

    // 13. Work Calendar & Holidays
    const [cal] = await db.insert(workCalendars).values({
      companyId: demoCompany.id,
      locationId: ho.id,
      calendarCode: 'CAL-2026',
      calendarName: 'Corporate Work Calendar 2026 [DEMO]',
      calendarYear: 2026,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    await db.insert(holidays).values([
      {
        calendarId: cal.id,
        holidayName: 'Pakistan Day [DEMO]',
        holidayType: 'Public',
        holidayDate: '2026-03-23',
        isOptional: false,
        createdBy: req.dbUser?.id || null,
      },
      {
        calendarId: cal.id,
        holidayName: 'Labor Day [DEMO]',
        holidayType: 'Public',
        holidayDate: '2026-05-01',
        isOptional: false,
        createdBy: req.dbUser?.id || null,
      },
      {
        calendarId: cal.id,
        holidayName: 'Independence Day [DEMO]',
        holidayType: 'Public',
        holidayDate: '2026-08-14',
        isOptional: false,
        createdBy: req.dbUser?.id || null,
      }
    ]);

    // 14. Approval Workflows
    const [wf] = await db.insert(approvalWorkflows).values({
      companyId: demoCompany.id,
      requestType: 'Leave',
      workflowName: 'Standard Multi-Tier Leave Approval [DEMO]',
      description: 'Routes leave requests to Direct Supervisor, then escalates to Department Head.',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    await db.insert(approvalLevels).values([
      {
        workflowId: wf.id,
        levelOrder: 1,
        levelName: 'Direct Line Manager',
        approverType: 'Direct Supervisor',
        slaHours: 24,
        autoEscalate: true,
      },
      {
        workflowId: wf.id,
        levelOrder: 2,
        levelName: 'Department Head Endorsement',
        approverType: 'Department Head',
        slaHours: 48,
        autoEscalate: false,
      }
    ]);

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Organization',
      tableName: 'companies',
      recordId: demoCompany.id,
      newState: { seeded: true, demoCompanyId: demoCompany.id },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Demo organization initialized successfully!' });
  } catch (error: any) {
    console.error('Error seeding demo organization:', error);
    res.status(500).json({ error: error.message || 'Failed to seed demo data' });
  }
});
