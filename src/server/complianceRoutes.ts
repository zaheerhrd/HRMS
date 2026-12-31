import { Router, type Response } from 'express';
import { db } from '../db/index.ts';
import {
  complianceJurisdictions,
  complianceEstablishments,
  complianceLegalRegister,
  complianceApplicabilityRules,
  compliancePaymentReferences,
  complianceGovernmentNotices,
  complianceLabourInspections,
  complianceCorrectiveActions,
  complianceLegalCases,
  complianceCalendarEvents,
  complianceSettings,
  companies,
  locations,
  departments,
  designations,
  employmentTypes,
  employees,
  employeeCompensation,
  salaryComponents,
  payrollPeriods,
  employeeEobi,
  employeePessi,
  eobiEmployeeMonthlyContributions,
  eobiEmployerMonthlyContributions,
  pessiEmployeeMonthlyContributions,
  pessiEmployerMonthlyContributions,
  dailyAttendance,
  attendanceOvertimeRecords,
  leaveTransactions,
  leavePolicies,
  employeeDocuments,
  users,
} from '../db/schema.ts';
import { eq, desc, and, sql, or, lte, gte } from 'drizzle-orm';
import type { AuthRequest } from '../middleware/auth.ts';
import { computeMissingOrgEstablishments } from './complianceEstablishmentSyncHelper.ts';

export const complianceRouter = Router();

async function ensureOrgEstablishmentsSynced(targetCompanyId?: string) {
  try {
    const [compRows, locRows, estRows] = await Promise.all([
      targetCompanyId
        ? db.select().from(companies).where(eq(companies.id, targetCompanyId))
        : db.select().from(companies),
      targetCompanyId
        ? db.select().from(locations).where(eq(locations.companyId, targetCompanyId))
        : db.select().from(locations),
      targetCompanyId
        ? db.select().from(complianceEstablishments).where(eq(complianceEstablishments.companyId, targetCompanyId))
        : db.select().from(complianceEstablishments),
    ]);

    const { toInsert, backfills } = computeMissingOrgEstablishments({
      companies: compRows.map((c) => ({
        id: c.id,
        companyCode: c.companyCode,
        companyName: c.companyName,
        legalName: c.legalName,
        ntn: c.ntn,
        strn: c.strn,
        province: c.province,
        city: c.city,
        status: c.status,
      })),
      locations: locRows.map((l) => ({
        id: l.id,
        companyId: l.companyId,
        locationCode: l.locationCode,
        locationName: l.locationName,
        locationType: l.locationType,
        city: l.city,
        province: l.province,
        status: l.status,
      })),
      existingEstablishments: estRows.map((e) => ({
        id: e.id,
        companyId: e.companyId,
        locationId: e.locationId,
        establishmentCode: e.establishmentCode,
        establishmentName: e.establishmentName,
        fbrNtn: e.fbrNtn,
        fbrStrn: e.fbrStrn,
      })),
    });

    for (const bf of backfills) {
      await db
        .update(complianceEstablishments)
        .set({
          locationId: bf.locationId,
          fbrNtn: bf.fbrNtn,
          fbrStrn: bf.fbrStrn,
          updatedAt: new Date(),
        })
        .where(eq(complianceEstablishments.id, bf.id));
    }

    if (toInsert.length > 0) {
      await db.insert(complianceEstablishments).values(toInsert).onConflictDoNothing();
    }
  } catch (syncErr) {
    console.error('[Compliance] Auto-sync org establishments warning:', syncErr);
  }
}

// ==========================================
// 1. DASHBOARD & OVERVIEW STATS
// ==========================================
complianceRouter.get('/dashboard-stats', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.query.companyId ? String(req.query.companyId) : undefined;
    await ensureOrgEstablishmentsSynced(companyId);

    const companyFilter = companyId ? eq(complianceEstablishments.companyId, companyId) : undefined;
    const companyFilterDirect = companyId ? eq(complianceGovernmentNotices.companyId, companyId) : undefined;
    const paymentFilter = companyId ? eq(compliancePaymentReferences.companyId, companyId) : undefined;
    const inspectionFilter = companyId ? eq(complianceLabourInspections.companyId, companyId) : undefined;
    const capaFilter = companyId ? eq(complianceCorrectiveActions.companyId, companyId) : undefined;
    const caseFilter = companyId ? eq(complianceLegalCases.companyId, companyId) : undefined;
    const calFilter = companyId ? eq(complianceCalendarEvents.companyId, companyId) : undefined;
    const empFilter = companyId ? eq(employees.companyId, companyId) : undefined;

    // Run parallel counts
    const [
      jurisdictionsCount,
      establishments,
      legalLaws,
      activeRules,
      payments,
      notices,
      inspections,
      correctiveActions,
      legalCases,
      calendarEvents,
      allEmployees,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(complianceJurisdictions),
      db.select().from(complianceEstablishments).where(companyFilter),
      db.select().from(complianceLegalRegister),
      db.select().from(complianceApplicabilityRules),
      db.select().from(compliancePaymentReferences).where(paymentFilter),
      db.select().from(complianceGovernmentNotices).where(companyFilterDirect),
      db.select().from(complianceLabourInspections).where(inspectionFilter),
      db.select().from(complianceCorrectiveActions).where(capaFilter),
      db.select().from(complianceLegalCases).where(caseFilter),
      db.select().from(complianceCalendarEvents).where(calFilter),
      db.select({
        id: employees.id,
        fullName: employees.fullName,
        employeeId: employees.employeeId,
        dateOfBirth: employees.dateOfBirth,
        companyId: employees.companyId,
        employmentTypeId: employees.employmentTypeId,
        status: employees.status,
      }).from(employees).where(empFilter),
    ]);

    const totalJurisdictions = Number(jurisdictionsCount[0]?.count || 0);
    const totalEstablishments = establishments.length;
    const totalLaws = legalLaws.length;
    const totalApplicableRules = activeRules.length;

    // Notices summary
    const pendingNotices = notices.filter(n => n.status !== 'RESOLVED' && n.status !== 'CLOSED').length;
    
    // Inspections & CAPA
    const openInspections = inspections.filter(i => i.status !== 'CLEARED' && i.status !== 'CLOSED').length;
    const pendingCapas = correctiveActions.filter(c => c.status !== 'RESOLVED' && c.status !== 'VERIFIED').length;
    const overdueCapas = correctiveActions.filter(c => c.status === 'OVERDUE' || (c.status === 'OPEN' && c.targetDate && new Date(c.targetDate) < new Date())).length;

    // Legal cases
    const openLegalCases = legalCases.filter(c => c.currentStatus !== 'DECIDED' && c.currentStatus !== 'SETTLED' && c.currentStatus !== 'CLOSED').length;
    const totalFinancialExposure = legalCases.reduce((sum, c) => sum + Number(c.financialExposure || 0), 0);

    // Calendar
    const overdueObligations = calendarEvents.filter(e => e.status === 'OVERDUE' || (e.status === 'UPCOMING' && new Date(e.dueDate) < new Date())).length;
    const upcomingDeadlines = calendarEvents.filter(e => e.status === 'UPCOMING' || e.status === 'DUE_SOON').length;

    // Payments / Challans
    const reconciledPayments = payments.filter(p => p.reconciliationStatus === 'RECONCILED').length;
    const unreconciledPayments = payments.filter(p => p.reconciliationStatus !== 'RECONCILED').length;
    const totalStatutoryDeposits = payments.reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);

    // Child Labour & Minimum Age Quick Audit
    const today = new Date();
    let underAgeEmployeesCount = 0;
    let adolescentEmployeesCount = 0;

    for (const emp of allEmployees) {
      if (emp.dateOfBirth) {
        const dob = new Date(emp.dateOfBirth);
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
          age--;
        }
        if (age < 15) underAgeEmployeesCount++;
        else if (age < 18) adolescentEmployeesCount++;
      }
    }

    // Overall Compliance Score (normalized 0-100)
    let score = 100;
    if (overdueObligations > 0) score -= Math.min(25, overdueObligations * 5);
    if (pendingNotices > 0) score -= Math.min(20, pendingNotices * 5);
    if (overdueCapas > 0) score -= Math.min(20, overdueCapas * 5);
    if (underAgeEmployeesCount > 0) score -= 30;
    if (unreconciledPayments > 0) score -= Math.min(15, unreconciledPayments * 3);
    score = Math.max(20, score);

    res.json({
      success: true,
      data: {
        complianceScore: score,
        riskLevel: score >= 85 ? 'LOW' : score >= 65 ? 'MEDIUM' : score >= 40 ? 'HIGH' : 'CRITICAL',
        totalEstablishments,
        totalJurisdictions,
        totalLaws,
        totalApplicableRules,
        pendingNotices,
        openInspections,
        pendingCapas,
        overdueCapas,
        openLegalCases,
        totalFinancialExposure,
        overdueObligations,
        upcomingDeadlines,
        reconciledPayments,
        unreconciledPayments,
        totalStatutoryDeposits,
        underAgeEmployeesCount,
        adolescentEmployeesCount,
        categoryCounts: {
          EOBI: legalLaws.filter(l => l.category === 'EOBI').length,
          SOCIAL_SECURITY: legalLaws.filter(l => l.category === 'SOCIAL_SECURITY').length,
          INCOME_TAX: legalLaws.filter(l => l.category === 'INCOME_TAX').length,
          PROFESSIONAL_TAX: legalLaws.filter(l => l.category === 'PROFESSIONAL_TAX').length,
          LABOUR_LAWS: legalLaws.filter(l => l.category === 'LABOUR_LAWS' || l.category === 'FACTORY_RULES').length,
          MINIMUM_WAGE: legalLaws.filter(l => l.category === 'MINIMUM_WAGE').length,
          WORKING_HOURS_OVERTIME: legalLaws.filter(l => l.category === 'WORKING_HOURS_OVERTIME').length,
        },
      },
    });
  } catch (err: any) {
    console.error('Error in /compliance/dashboard-stats:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. JURISDICTIONS
// ==========================================
complianceRouter.get('/jurisdictions', async (req: AuthRequest, res: Response) => {
  try {
    const list = await db.select().from(complianceJurisdictions).orderBy(complianceJurisdictions.name);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/jurisdictions', async (req: AuthRequest, res: Response) => {
  try {
    const { code, name, country, description, isActive } = req.body;
    const [created] = await db.insert(complianceJurisdictions).values({
      code: code.toUpperCase().trim(),
      name,
      country: country || 'Pakistan',
      description,
      isActive: isActive !== undefined ? isActive : true,
    }).returning();
    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. ESTABLISHMENTS
// ==========================================
complianceRouter.get('/establishments', async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.query.companyId ? String(req.query.companyId) : undefined;
    await ensureOrgEstablishmentsSynced(companyId);

    const query = db
      .select({
        id: complianceEstablishments.id,
        establishmentCode: complianceEstablishments.establishmentCode,
        establishmentName: complianceEstablishments.establishmentName,
        establishmentType: complianceEstablishments.establishmentType,
        jurisdictionCode: complianceEstablishments.jurisdictionCode,
        businessActivity: complianceEstablishments.businessActivity,
        factoryRegistrationNo: complianceEstablishments.factoryRegistrationNo,
        labourDeptRegNo: complianceEstablishments.labourDeptRegNo,
        eobiRegNo: complianceEstablishments.eobiRegNo,
        socialSecurityRegNo: complianceEstablishments.socialSecurityRegNo,
        socialSecurityInstitution: complianceEstablishments.socialSecurityInstitution,
        professionalTaxRegNo: complianceEstablishments.professionalTaxRegNo,
        fbrNtn: complianceEstablishments.fbrNtn,
        fbrStrn: complianceEstablishments.fbrStrn,
        standingOrdersApplicable: complianceEstablishments.standingOrdersApplicable,
        factoryActApplicable: complianceEstablishments.factoryActApplicable,
        shopsActApplicable: complianceEstablishments.shopsActApplicable,
        status: complianceEstablishments.status,
        companyId: complianceEstablishments.companyId,
        companyName: companies.companyName,
        locationId: complianceEstablishments.locationId,
        locationName: locations.locationName,
      })
      .from(complianceEstablishments)
      .leftJoin(companies, eq(complianceEstablishments.companyId, companies.id))
      .leftJoin(locations, eq(complianceEstablishments.locationId, locations.id))
      .where(companyId ? eq(complianceEstablishments.companyId, companyId) : undefined)
      .orderBy(companies.companyName, complianceEstablishments.establishmentName);

    const rows = await query;
    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/establishments', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      locationId,
      establishmentCode,
      establishmentName,
      establishmentType,
      jurisdictionCode,
      businessActivity,
      factoryRegistrationNo,
      labourDeptRegNo,
      eobiRegNo,
      socialSecurityRegNo,
      socialSecurityInstitution,
      professionalTaxRegNo,
      fbrNtn,
      fbrStrn,
      standingOrdersApplicable,
      factoryActApplicable,
      shopsActApplicable,
      notes,
    } = req.body;

    const [companyRow] = companyId
      ? await db.select({ ntn: companies.ntn, strn: companies.strn }).from(companies).where(eq(companies.id, companyId)).limit(1)
      : [null];

    const [created] = await db.insert(complianceEstablishments).values({
      companyId,
      locationId: locationId || null,
      establishmentCode,
      establishmentName,
      establishmentType,
      jurisdictionCode,
      businessActivity,
      factoryRegistrationNo,
      labourDeptRegNo,
      eobiRegNo,
      socialSecurityRegNo,
      socialSecurityInstitution: socialSecurityInstitution || 'PESSI',
      professionalTaxRegNo,
      fbrNtn: fbrNtn || companyRow?.ntn || null,
      fbrStrn: fbrStrn || companyRow?.strn || null,
      standingOrdersApplicable: standingOrdersApplicable !== false,
      factoryActApplicable: factoryActApplicable !== false,
      shopsActApplicable: shopsActApplicable === true,
      notes,
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.put('/establishments/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      companyId,
      locationId,
      establishmentCode,
      establishmentName,
      establishmentType,
      jurisdictionCode,
      businessActivity,
      factoryRegistrationNo,
      labourDeptRegNo,
      eobiRegNo,
      socialSecurityRegNo,
      socialSecurityInstitution,
      professionalTaxRegNo,
      fbrNtn,
      fbrStrn,
      standingOrdersApplicable,
      factoryActApplicable,
      shopsActApplicable,
      status,
      notes,
    } = req.body;

    const [updated] = await db
      .update(complianceEstablishments)
      .set({
        ...(companyId ? { companyId } : {}),
        locationId: locationId || null,
        establishmentCode,
        establishmentName,
        establishmentType,
        jurisdictionCode,
        businessActivity,
        factoryRegistrationNo,
        labourDeptRegNo,
        eobiRegNo,
        socialSecurityRegNo,
        socialSecurityInstitution: socialSecurityInstitution || 'PESSI',
        professionalTaxRegNo,
        fbrNtn: fbrNtn || null,
        fbrStrn: fbrStrn || null,
        standingOrdersApplicable: standingOrdersApplicable !== false,
        factoryActApplicable: factoryActApplicable !== false,
        shopsActApplicable: shopsActApplicable === true,
        ...(status ? { status } : {}),
        notes,
        updatedAt: new Date(),
      })
      .where(eq(complianceEstablishments.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Establishment not found' });
    }

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. LEGAL & REGULATORY REGISTER
// ==========================================
complianceRouter.get('/legal-register', async (req: AuthRequest, res: Response) => {
  try {
    const { category, jurisdiction } = req.query;
    let query = db.select().from(complianceLegalRegister);

    const conditions = [];
    if (category && category !== 'ALL') conditions.push(eq(complianceLegalRegister.category, category as string));
    if (jurisdiction && jurisdiction !== 'ALL') conditions.push(eq(complianceLegalRegister.jurisdictionCode, jurisdiction as string));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rows = await query.orderBy(complianceLegalRegister.category, complianceLegalRegister.lawActName);
    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/legal-register', async (req: AuthRequest, res: Response) => {
  try {
    const {
      lawActName,
      rulesRegulations,
      category,
      issuingAuthority,
      jurisdictionCode,
      relevantSectionRule,
      gazetteReference,
      publicationDate,
      effectiveDate,
      complianceRequirement,
      responsibleDepartment,
      complianceFrequency,
      verificationStatus,
    } = req.body;

    const [created] = await db.insert(complianceLegalRegister).values({
      lawActName,
      rulesRegulations,
      category,
      issuingAuthority,
      jurisdictionCode,
      relevantSectionRule,
      gazetteReference,
      publicationDate: publicationDate || null,
      effectiveDate,
      complianceRequirement,
      responsibleDepartment: responsibleDepartment || 'HR & Legal',
      complianceFrequency: complianceFrequency || 'MONTHLY',
      verificationStatus: verificationStatus || 'VERIFIED',
      reviewedByUserId: req.dbUser?.id || null,
      lastReviewedDate: new Date().toISOString().split('T')[0],
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 5. APPLICABILITY MATRIX & RULES
// ==========================================
complianceRouter.get('/applicability-rules', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;
    const query = db
      .select({
        id: complianceApplicabilityRules.id,
        ruleName: complianceApplicabilityRules.ruleName,
        legalRegisterId: complianceApplicabilityRules.legalRegisterId,
        lawActName: complianceLegalRegister.lawActName,
        category: complianceLegalRegister.category,
        companyId: complianceApplicabilityRules.companyId,
        companyName: companies.companyName,
        establishmentType: complianceApplicabilityRules.establishmentType,
        jurisdictionCode: complianceApplicabilityRules.jurisdictionCode,
        employeeCategory: complianceApplicabilityRules.employeeCategory,
        complianceTest: complianceApplicabilityRules.complianceTest,
        thresholdValue: complianceApplicabilityRules.thresholdValue,
        thresholdUnit: complianceApplicabilityRules.thresholdUnit,
        effectiveFrom: complianceApplicabilityRules.effectiveFrom,
        effectiveTo: complianceApplicabilityRules.effectiveTo,
        severity: complianceApplicabilityRules.severity,
        isExempted: complianceApplicabilityRules.isExempted,
        isActive: complianceApplicabilityRules.isActive,
      })
      .from(complianceApplicabilityRules)
      .leftJoin(complianceLegalRegister, eq(complianceApplicabilityRules.legalRegisterId, complianceLegalRegister.id))
      .leftJoin(companies, eq(complianceApplicabilityRules.companyId, companies.id))
      .orderBy(complianceApplicabilityRules.ruleName);

    if (companyId) {
      query.where(eq(complianceApplicabilityRules.companyId, companyId as string));
    }

    const rows = await query;
    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/applicability-rules', async (req: AuthRequest, res: Response) => {
  try {
    const {
      ruleName,
      legalRegisterId,
      companyId,
      establishmentType,
      jurisdictionCode,
      employeeCategory,
      complianceTest,
      thresholdValue,
      thresholdUnit,
      effectiveFrom,
      severity,
      isExempted,
      exemptionReason,
    } = req.body;

    const [created] = await db.insert(complianceApplicabilityRules).values({
      ruleName,
      legalRegisterId: legalRegisterId || null,
      companyId: companyId || null,
      establishmentType: establishmentType || 'ALL',
      jurisdictionCode: jurisdictionCode || 'ALL',
      employeeCategory: employeeCategory || 'ALL',
      complianceTest,
      thresholdValue: thresholdValue ? String(thresholdValue) : null,
      thresholdUnit,
      effectiveFrom,
      severity: severity || 'HIGH',
      isExempted: isExempted === true,
      exemptionReason,
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 6. EOBI STATUTORY COMPLIANCE & RECONCILIATION
// ==========================================
complianceRouter.get('/eobi', async (req: AuthRequest, res: Response) => {
  try {
    const rawCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : '';
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const requestedCompanyId = uuidRegex.test(rawCompanyId) ? rawCompanyId : undefined;
    const scopedCompanyId =
      req.dbUser && !req.dbUser.isSuperAdmin && req.dbUser.companyId
        ? req.dbUser.companyId
        : requestedCompanyId;

    const whereConditions: any[] = [
      or(eq(employees.status, 'ACTIVE'), eq(employees.status, 'Active')),
    ];
    if (scopedCompanyId) {
      whereConditions.push(eq(employees.companyId, scopedCompanyId));
    }

    // Get employees with EOBI registration
    const rawEmpList = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designation: designations.designationName,
        companyId: employees.companyId,
        companyName: companies.companyName,
        eobiNumber: employeeEobi.eobiRegistrationNumber,
        eobiStatus: employeeEobi.eobiStatus,
        eobiRegistrationDate: employeeEobi.registrationDate,
      })
      .from(employees)
      .leftJoin(employeeEobi, eq(employees.id, employeeEobi.employeeId))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(and(...whereConditions));

    // Deduplicate if an employee has multiple employee_eobi rows (prefer non-blank numbers)
    const empById = new Map<string, (typeof rawEmpList)[number]>();
    for (const row of rawEmpList) {
      const existing = empById.get(row.id);
      if (!existing) {
        empById.set(row.id, row);
        continue;
      }
      const existingNum = String(existing.eobiNumber || '').trim();
      const rowNum = String(row.eobiNumber || '').trim();
      if (!existingNum && rowNum) {
        empById.set(row.id, row);
      }
    }

    const empList = Array.from(empById.values()).sort((a, b) =>
      String(a.employeeCode || '').localeCompare(String(b.employeeCode || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
    );

    // Get latest EOBI monthly contributions from Payroll
    const monthlyContributions = await db
      .select()
      .from(eobiEmployerMonthlyContributions)
      .orderBy(desc(eobiEmployerMonthlyContributions.year), desc(eobiEmployerMonthlyContributions.month))
      .limit(100);

    // Get EOBI Challans / Payment receipts
    const payments = await db
      .select()
      .from(compliancePaymentReferences)
      .where(eq(compliancePaymentReferences.statutoryCategory, 'EOBI'))
      .orderBy(desc(compliancePaymentReferences.paymentDate));

    // Establishments with EOBI
    const establishments = await db
      .select()
      .from(complianceEstablishments)
      .where(sql`eobi_reg_no IS NOT NULL AND eobi_reg_no != ''`);

    res.json({
      success: true,
      data: {
        employees: empList,
        registeredCount: empList.filter((e) => String(e.eobiNumber || '').trim()).length,
        unregisteredCount: empList.filter((e) => !String(e.eobiNumber || '').trim()).length,
        monthlyContributions,
        payments,
        establishments,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 7. SOCIAL SECURITY (PESSI / KPESSI / ICT)
// ==========================================
complianceRouter.get('/social-security', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;

    const empQuery = db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designation: designations.designationName,
        companyId: employees.companyId,
        companyName: companies.companyName,
        pessiNumber: employeePessi.pessiRegistrationNumber,
      })
      .from(employees)
      .leftJoin(employeePessi, eq(employees.id, employeePessi.employeeId))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(or(eq(employees.status, 'ACTIVE'), eq(employees.status, 'Active')));

    const empList = await empQuery;

    const monthlyContributions = await db
      .select()
      .from(pessiEmployerMonthlyContributions)
      .orderBy(desc(pessiEmployerMonthlyContributions.year), desc(pessiEmployerMonthlyContributions.month))
      .limit(100);

    const payments = await db
      .select()
      .from(compliancePaymentReferences)
      .where(eq(compliancePaymentReferences.statutoryCategory, 'SOCIAL_SECURITY'))
      .orderBy(desc(compliancePaymentReferences.paymentDate));

    const establishments = await db
      .select()
      .from(complianceEstablishments)
      .where(sql`social_security_reg_no IS NOT NULL AND social_security_reg_no != ''`);

    res.json({
      success: true,
      data: {
        employees: empList,
        registeredCount: empList.filter(e => e.pessiNumber).length,
        unregisteredCount: empList.filter(e => !e.pessiNumber).length,
        monthlyContributions,
        payments,
        establishments,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 8. INCOME TAX WITHHOLDING & CPR COMPLIANCE
// ==========================================
complianceRouter.get('/income-tax', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;

    // Pull finalized payroll tax deductions
    const batchList = await db
      .select({
        id: payrollPeriods.id,
        batchNumber: payrollPeriods.periodCode,
        payrollPeriodMonth: payrollPeriods.salaryMonth,
        status: payrollPeriods.status,
        companyId: payrollPeriods.companyId,
        companyName: companies.companyName,
      })
      .from(payrollPeriods)
      .leftJoin(companies, eq(payrollPeriods.companyId, companies.id))
      .orderBy(desc(payrollPeriods.salaryMonth))
      .limit(24);

    // Pull tax CPR / Challan payment records
    const payments = await db
      .select()
      .from(compliancePaymentReferences)
      .where(eq(compliancePaymentReferences.statutoryCategory, 'INCOME_TAX'))
      .orderBy(desc(compliancePaymentReferences.paymentDate));

    res.json({
      success: true,
      data: {
        payrollBatches: batchList,
        taxChallans: payments,
        annualStatementDue: 'Annual Statement of Salary Tax u/s 165 due by 31st August / prescribed FBR date',
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 9. PROFESSIONAL TAX COMPLIANCE
// ==========================================
complianceRouter.get('/professional-tax', async (req: AuthRequest, res: Response) => {
  try {
    const payments = await db
      .select()
      .from(compliancePaymentReferences)
      .where(eq(compliancePaymentReferences.statutoryCategory, 'PROFESSIONAL_TAX'))
      .orderBy(desc(compliancePaymentReferences.paymentDate));

    const establishments = await db
      .select()
      .from(complianceEstablishments)
      .where(sql`professional_tax_reg_no IS NOT NULL AND professional_tax_reg_no != ''`);

    res.json({
      success: true,
      data: {
        payments,
        establishments,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 10. MINIMUM WAGE COMPLIANCE AUDIT
// ==========================================
complianceRouter.get('/minimum-wage', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;

    // Default statutory thresholds in Pakistan (Punjab PKR 37,000 / KP PKR 36,000 / ICT PKR 37,000)
    const punjabThreshold = 37000;
    const kpThreshold = 36000;
    const defaultThreshold = 37000;

    const empList = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designation: designations.designationName,
        employmentType: employmentTypes.typeName,
        companyId: employees.companyId,
        companyName: companies.companyName,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(employmentTypes, eq(employees.employmentTypeId, employmentTypes.id))
      .where(or(eq(employees.status, 'ACTIVE'), eq(employees.status, 'Active')));

    // Pull employee compensation
    const salaries = await db.select().from(employeeCompensation);
    const salaryMap = new Map<string, number>();
    salaries.forEach(s => {
      salaryMap.set(s.employeeId, Number(s.grossSalary || s.basicSalary || 0));
    });

    const evaluated = empList.map(e => {
      const actualWage = salaryMap.get(e.id) || 0;
      const applicableThreshold = defaultThreshold;
      const variance = actualWage - applicableThreshold;
      const isCompliant = actualWage >= applicableThreshold;

      return {
        ...e,
        actualWage,
        applicableThreshold,
        variance,
        status: actualWage === 0 ? 'NO_SALARY_STRUCTURE' : isCompliant ? 'COMPLIANT' : 'BELOW_MINIMUM_WAGE',
        governingLaw: 'Punjab Minimum Wages Act, 2019 / Minimum Wages Board Notification 2024 (PKR 37,000/mo)',
      };
    });

    const compliantCount = evaluated.filter(e => e.status === 'COMPLIANT').length;
    const belowCount = evaluated.filter(e => e.status === 'BELOW_MINIMUM_WAGE').length;
    const missingCount = evaluated.filter(e => e.status === 'NO_SALARY_STRUCTURE').length;

    res.json({
      success: true,
      data: {
        totalEvaluated: evaluated.length,
        compliantCount,
        belowCount,
        missingCount,
        records: evaluated,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 11. WORKING HOURS & OVERTIME COMPLIANCE
// ==========================================
complianceRouter.get('/working-hours-overtime', async (req: AuthRequest, res: Response) => {
  try {
    // Audit recent attendance summaries
    const recentSummaries = await db
      .select({
        id: dailyAttendance.id,
        employeeId: dailyAttendance.employeeId,
        date: dailyAttendance.attendanceDate,
        totalHours: dailyAttendance.workedHours,
        overtimeHours: dailyAttendance.overtimeHours,
        status: dailyAttendance.attendanceStatus,
      })
      .from(dailyAttendance)
      .orderBy(desc(dailyAttendance.attendanceDate))
      .limit(200);

    // Overtime records
    const otRequests = await db
      .select()
      .from(attendanceOvertimeRecords)
      .orderBy(desc(attendanceOvertimeRecords.overtimeDate))
      .limit(100);

    const statutoryMaxDailyHours = 9;
    const statutoryMaxWeeklyHours = 48;
    const statutoryOtMultiplier = 2.0;

    let excessDailyHoursCount = 0;
    recentSummaries.forEach(s => {
      if (Number(s.totalHours || 0) > statutoryMaxDailyHours + 4) {
        excessDailyHoursCount++;
      }
    });

    res.json({
      success: true,
      data: {
        statutoryMaxDailyHours,
        statutoryMaxWeeklyHours,
        statutoryOtMultiplier,
        excessDailyHoursCount,
        totalAuditedRecords: recentSummaries.length,
        overtimeRequestsAudited: otRequests.length,
        sampleExceptions: recentSummaries.filter(s => Number(s.totalHours || 0) > statutoryMaxDailyHours),
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 12. CHILD LABOUR & MINIMUM EMPLOYMENT AGE AUDIT
// ==========================================
complianceRouter.get('/child-labour', async (req: AuthRequest, res: Response) => {
  try {
    const empList = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designation: designations.designationName,
        dateOfBirth: employees.dateOfBirth,
        joiningDate: employees.joiningDate,
        companyName: companies.companyName,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(or(eq(employees.status, 'ACTIVE'), eq(employees.status, 'Active')));

    const today = new Date();
    const evaluated = empList.map(e => {
      if (!e.dateOfBirth) {
        return {
          ...e,
          age: null,
          category: 'UNVERIFIED_DOB',
          riskLevel: 'HIGH',
          remarks: 'Date of Birth is missing in Employee Master. Immediate Form-B / CNIC verification required.',
        };
      }

      const dob = new Date(e.dateOfBirth);
      let age = today.getFullYear() - dob.getFullYear();
      const m = today.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
      }

      if (age < 15) {
        return {
          ...e,
          age,
          category: 'PROHIBITED_CHILD_LABOUR',
          riskLevel: 'CRITICAL',
          remarks: 'Age below 15 years. Strict violation under Punjab Restriction on Employment of Children Act, 2016.',
        };
      } else if (age < 18) {
        return {
          ...e,
          age,
          category: 'ADOLESCENT_WORKER',
          riskLevel: 'MEDIUM',
          remarks: 'Adolescent worker (15-17 yrs). Restricted: No plastic injection moulding, hazardous machinery, or night shifts.',
        };
      } else {
        return {
          ...e,
          age,
          category: 'ADULT_WORKER_COMPLIANT',
          riskLevel: 'LOW',
          remarks: 'Legally compliant adult workforce.',
        };
      }
    });

    const prohibitedCount = evaluated.filter(e => e.category === 'PROHIBITED_CHILD_LABOUR').length;
    const adolescentCount = evaluated.filter(e => e.category === 'ADOLESCENT_WORKER').length;
    const unverifiedCount = evaluated.filter(e => e.category === 'UNVERIFIED_DOB').length;
    const adultCount = evaluated.filter(e => e.category === 'ADULT_WORKER_COMPLIANT').length;

    res.json({
      success: true,
      data: {
        totalAudited: evaluated.length,
        prohibitedCount,
        adolescentCount,
        unverifiedCount,
        adultCount,
        records: evaluated,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 13. EMPLOYMENT CONTRACTS AUDIT
// ==========================================
complianceRouter.get('/contracts', async (req: AuthRequest, res: Response) => {
  try {
    const empList = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeId,
        fullName: employees.fullName,
        departmentName: departments.departmentName,
        designation: designations.designationName,
        employmentType: employmentTypes.typeName,
        joiningDate: employees.joiningDate,
        status: employees.status,
        companyName: companies.companyName,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(employmentTypes, eq(employees.employmentTypeId, employmentTypes.id))
      .where(or(eq(employees.status, 'ACTIVE'), eq(employees.status, 'Active')));

    // Employee uploaded documents
    const docs = await db.select().from(employeeDocuments);
    const contractDocMap = new Set<string>();
    docs.forEach(d => {
      const cat = (d.documentType || d.documentTitle || '').toUpperCase();
      if (cat.includes('CONTRACT') || cat.includes('APPOINTMENT') || cat.includes('OFFER')) {
        contractDocMap.add(d.employeeId);
      }
    });

    const evaluated = empList.map(e => {
      const hasContractDoc = contractDocMap.has(e.id);
      return {
        ...e,
        contractDocumentAttached: hasContractDoc,
        complianceStatus: hasContractDoc ? 'COMPLIANT' : 'MISSING_CONTRACT_DOCUMENT',
        standingOrderRequirement: 'Mandatory written appointment order under Standing Order 2-A.',
      };
    });

    res.json({
      success: true,
      data: {
        totalEmployees: evaluated.length,
        compliantContracts: evaluated.filter(e => e.contractDocumentAttached).length,
        missingContracts: evaluated.filter(e => !e.contractDocumentAttached).length,
        records: evaluated,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 14. GOVERNMENT NOTICES
// ==========================================
complianceRouter.get('/notices', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;
    const query = db
      .select({
        id: complianceGovernmentNotices.id,
        noticeReferenceNo: complianceGovernmentNotices.noticeReferenceNo,
        issuingAuthority: complianceGovernmentNotices.issuingAuthority,
        noticeType: complianceGovernmentNotices.noticeType,
        dateIssued: complianceGovernmentNotices.dateIssued,
        dateReceived: complianceGovernmentNotices.dateReceived,
        responseDueDate: complianceGovernmentNotices.responseDueDate,
        subject: complianceGovernmentNotices.subject,
        relevantLaw: complianceGovernmentNotices.relevantLaw,
        noticeDescription: complianceGovernmentNotices.noticeDescription,
        status: complianceGovernmentNotices.status,
        responseDetails: complianceGovernmentNotices.responseDetails,
        responseSubmissionDate: complianceGovernmentNotices.responseSubmissionDate,
        submissionReference: complianceGovernmentNotices.submissionReference,
        companyId: complianceGovernmentNotices.companyId,
        companyName: companies.companyName,
        establishmentId: complianceGovernmentNotices.establishmentId,
        establishmentName: complianceEstablishments.establishmentName,
      })
      .from(complianceGovernmentNotices)
      .leftJoin(companies, eq(complianceGovernmentNotices.companyId, companies.id))
      .leftJoin(complianceEstablishments, eq(complianceGovernmentNotices.establishmentId, complianceEstablishments.id))
      .orderBy(desc(complianceGovernmentNotices.dateReceived));

    if (companyId) {
      query.where(eq(complianceGovernmentNotices.companyId, companyId as string));
    }

    const rows = await query;
    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/notices', async (req: AuthRequest, res: Response) => {
  try {
    const {
      noticeReferenceNo,
      issuingAuthority,
      companyId,
      establishmentId,
      noticeType,
      dateIssued,
      dateReceived,
      responseDueDate,
      subject,
      relevantLaw,
      noticeDescription,
      responsibleDepartment,
    } = req.body;

    const [created] = await db.insert(complianceGovernmentNotices).values({
      noticeReferenceNo,
      issuingAuthority,
      companyId,
      establishmentId: establishmentId || null,
      noticeType,
      dateIssued: dateIssued || null,
      dateReceived,
      responseDueDate,
      subject,
      relevantLaw,
      noticeDescription,
      responsibleDepartment: responsibleDepartment || 'Legal & Compliance',
      assignedUserId: req.dbUser?.id || null,
      status: 'RECEIVED',
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.put('/notices/:id/respond', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { responseDetails, submissionReference, responseSubmissionDate, status } = req.body;

    const [updated] = await db.update(complianceGovernmentNotices)
      .set({
        responseDetails,
        submissionReference,
        responseSubmissionDate: responseSubmissionDate || new Date().toISOString().split('T')[0],
        status: status || 'RESPONSE_SUBMITTED',
        updatedAt: new Date(),
      })
      .where(eq(complianceGovernmentNotices.id, id))
      .returning();

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 15. LABOUR INSPECTIONS
// ==========================================
complianceRouter.get('/inspections', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: complianceLabourInspections.id,
        inspectionReference: complianceLabourInspections.inspectionReference,
        inspectingAuthority: complianceLabourInspections.inspectingAuthority,
        inspectorName: complianceLabourInspections.inspectorName,
        inspectorDesignation: complianceLabourInspections.inspectorDesignation,
        inspectionDate: complianceLabourInspections.inspectionDate,
        inspectionType: complianceLabourInspections.inspectionType,
        areasInspected: complianceLabourInspections.areasInspected,
        observations: complianceLabourInspections.observations,
        nonComplianceFindings: complianceLabourInspections.nonComplianceFindings,
        targetCompletionDate: complianceLabourInspections.targetCompletionDate,
        status: complianceLabourInspections.status,
        companyName: companies.companyName,
        establishmentName: complianceEstablishments.establishmentName,
      })
      .from(complianceLabourInspections)
      .leftJoin(companies, eq(complianceLabourInspections.companyId, companies.id))
      .leftJoin(complianceEstablishments, eq(complianceLabourInspections.establishmentId, complianceEstablishments.id))
      .orderBy(desc(complianceLabourInspections.inspectionDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/inspections', async (req: AuthRequest, res: Response) => {
  try {
    const {
      inspectionReference,
      inspectingAuthority,
      inspectorName,
      inspectorDesignation,
      inspectionDate,
      companyId,
      establishmentId,
      inspectionType,
      areasInspected,
      observations,
      nonComplianceFindings,
      targetCompletionDate,
    } = req.body;

    const [created] = await db.insert(complianceLabourInspections).values({
      inspectionReference,
      inspectingAuthority,
      inspectorName,
      inspectorDesignation,
      inspectionDate,
      companyId,
      establishmentId: establishmentId || null,
      inspectionType,
      areasInspected,
      observations,
      nonComplianceFindings,
      targetCompletionDate: targetCompletionDate || null,
      status: 'FINDINGS_ISSUED',
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 16. CORRECTIVE ACTIONS (CAPA)
// ==========================================
complianceRouter.get('/corrective-actions', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: complianceCorrectiveActions.id,
        findingDescription: complianceCorrectiveActions.findingDescription,
        riskSeverity: complianceCorrectiveActions.riskSeverity,
        requiredAction: complianceCorrectiveActions.requiredAction,
        targetDate: complianceCorrectiveActions.targetDate,
        completionDate: complianceCorrectiveActions.completionDate,
        status: complianceCorrectiveActions.status,
        evidenceOfCorrection: complianceCorrectiveActions.evidenceOfCorrection,
        companyName: companies.companyName,
      })
      .from(complianceCorrectiveActions)
      .leftJoin(companies, eq(complianceCorrectiveActions.companyId, companies.id))
      .orderBy(complianceCorrectiveActions.targetDate);

    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/corrective-actions', async (req: AuthRequest, res: Response) => {
  try {
    const {
      inspectionId,
      noticeId,
      companyId,
      findingDescription,
      riskSeverity,
      requiredAction,
      targetDate,
    } = req.body;

    const [created] = await db.insert(complianceCorrectiveActions).values({
      inspectionId: inspectionId || null,
      noticeId: noticeId || null,
      companyId,
      findingDescription,
      riskSeverity: riskSeverity || 'MEDIUM',
      requiredAction,
      targetDate,
      status: 'OPEN',
      assignedUserId: req.dbUser?.id || null,
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.put('/corrective-actions/:id/close', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { evidenceOfCorrection } = req.body;

    const [updated] = await db.update(complianceCorrectiveActions)
      .set({
        evidenceOfCorrection,
        status: 'RESOLVED',
        completionDate: new Date().toISOString().split('T')[0],
        verifiedByUserId: req.dbUser?.id || null,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(complianceCorrectiveActions.id, id))
      .returning();

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 17. LEGAL CASE RECORDS
// ==========================================
complianceRouter.get('/legal-cases', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: complianceLegalCases.id,
        caseReference: complianceLegalCases.caseReference,
        caseTitle: complianceLegalCases.caseTitle,
        caseType: complianceLegalCases.caseType,
        courtAuthority: complianceLegalCases.courtAuthority,
        jurisdiction: complianceLegalCases.jurisdiction,
        legalCounsel: complianceLegalCases.legalCounsel,
        filingDate: complianceLegalCases.filingDate,
        caseSubject: complianceLegalCases.caseSubject,
        financialExposure: complianceLegalCases.financialExposure,
        currentStatus: complianceLegalCases.currentStatus,
        nextHearingDate: complianceLegalCases.nextHearingDate,
        ordersJudgmentsSummary: complianceLegalCases.ordersJudgmentsSummary,
        requiredActions: complianceLegalCases.requiredActions,
        companyName: companies.companyName,
        employeeName: employees.fullName,
      })
      .from(complianceLegalCases)
      .leftJoin(companies, eq(complianceLegalCases.companyId, companies.id))
      .leftJoin(employees, eq(complianceLegalCases.employeeId, employees.id))
      .orderBy(complianceLegalCases.nextHearingDate);

    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/legal-cases', async (req: AuthRequest, res: Response) => {
  try {
    const {
      caseReference,
      caseTitle,
      caseType,
      companyId,
      employeeId,
      courtAuthority,
      jurisdiction,
      legalCounsel,
      filingDate,
      caseSubject,
      financialExposure,
      nextHearingDate,
      requiredActions,
    } = req.body;

    const [created] = await db.insert(complianceLegalCases).values({
      caseReference,
      caseTitle,
      caseType,
      companyId,
      employeeId: employeeId || null,
      courtAuthority,
      jurisdiction,
      legalCounsel,
      filingDate,
      caseSubject,
      financialExposure: financialExposure ? String(financialExposure) : '0.00',
      nextHearingDate: nextHearingDate || null,
      requiredActions,
      currentStatus: 'HEARING_SCHEDULED',
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 18. COMPLIANCE CALENDAR & DEADLINES
// ==========================================
complianceRouter.get('/calendar', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: complianceCalendarEvents.id,
        obligationTitle: complianceCalendarEvents.obligationTitle,
        statutoryCategory: complianceCalendarEvents.statutoryCategory,
        applicableLaw: complianceCalendarEvents.applicableLaw,
        frequency: complianceCalendarEvents.frequency,
        periodIdentifier: complianceCalendarEvents.periodIdentifier,
        dueDate: complianceCalendarEvents.dueDate,
        responsibleDepartment: complianceCalendarEvents.responsibleDepartment,
        status: complianceCalendarEvents.status,
        submissionReference: complianceCalendarEvents.submissionReference,
        paymentReference: complianceCalendarEvents.paymentReference,
        amount: complianceCalendarEvents.amount,
        completionDate: complianceCalendarEvents.completionDate,
        companyName: companies.companyName,
      })
      .from(complianceCalendarEvents)
      .leftJoin(companies, eq(complianceCalendarEvents.companyId, companies.id))
      .orderBy(complianceCalendarEvents.dueDate);

    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/calendar', async (req: AuthRequest, res: Response) => {
  try {
    const {
      obligationTitle,
      statutoryCategory,
      applicableLaw,
      companyId,
      establishmentId,
      frequency,
      periodIdentifier,
      dueDate,
      responsibleDepartment,
      amount,
    } = req.body;

    const [created] = await db.insert(complianceCalendarEvents).values({
      obligationTitle,
      statutoryCategory,
      applicableLaw,
      companyId,
      establishmentId: establishmentId || null,
      frequency: frequency || 'MONTHLY',
      periodIdentifier,
      dueDate,
      responsibleDepartment: responsibleDepartment || 'HR & Payroll',
      amount: amount ? String(amount) : null,
      status: 'UPCOMING',
      assignedUserId: req.dbUser?.id || null,
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.put('/calendar/:id/complete', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { submissionReference, paymentReference } = req.body;

    const [updated] = await db.update(complianceCalendarEvents)
      .set({
        submissionReference,
        paymentReference,
        status: 'COMPLETED',
        completionDate: new Date().toISOString().split('T')[0],
        updatedAt: new Date(),
      })
      .where(eq(complianceCalendarEvents.id, id))
      .returning();

    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 19. PAYMENT REFERENCES / CHALLANS
// ==========================================
complianceRouter.get('/payments', async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: compliancePaymentReferences.id,
        statutoryCategory: compliancePaymentReferences.statutoryCategory,
        fiscalYear: compliancePaymentReferences.fiscalYear,
        periodMonth: compliancePaymentReferences.periodMonth,
        bankName: compliancePaymentReferences.bankName,
        challanNumber: compliancePaymentReferences.challanNumber,
        cprOrRefNumber: compliancePaymentReferences.cprOrRefNumber,
        paymentDate: compliancePaymentReferences.paymentDate,
        dueDate: compliancePaymentReferences.dueDate,
        calculatedLiability: compliancePaymentReferences.calculatedLiability,
        amountPaid: compliancePaymentReferences.amountPaid,
        varianceAmount: compliancePaymentReferences.varianceAmount,
        reconciliationStatus: compliancePaymentReferences.reconciliationStatus,
        companyName: companies.companyName,
        establishmentName: complianceEstablishments.establishmentName,
      })
      .from(compliancePaymentReferences)
      .leftJoin(companies, eq(compliancePaymentReferences.companyId, companies.id))
      .leftJoin(complianceEstablishments, eq(compliancePaymentReferences.establishmentId, complianceEstablishments.id))
      .orderBy(desc(compliancePaymentReferences.paymentDate));

    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/payments', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      establishmentId,
      statutoryCategory,
      fiscalYear,
      periodMonth,
      bankName,
      challanNumber,
      cprOrRefNumber,
      paymentDate,
      dueDate,
      calculatedLiability,
      amountPaid,
      notes,
    } = req.body;

    const calc = Number(calculatedLiability || 0);
    const paid = Number(amountPaid || 0);
    const variance = paid - calc;
    const reconciliationStatus = Math.abs(variance) < 1 ? 'RECONCILED' : 'VARIANCE_DETECTED';

    const [created] = await db.insert(compliancePaymentReferences).values({
      companyId,
      establishmentId: establishmentId || null,
      statutoryCategory,
      fiscalYear,
      periodMonth,
      bankName,
      challanNumber,
      cprOrRefNumber,
      paymentDate,
      dueDate: dueDate || null,
      calculatedLiability: String(calc),
      amountPaid: String(paid),
      varianceAmount: String(variance),
      reconciliationStatus,
      verifiedByUserId: req.dbUser?.id || null,
      verifiedAt: new Date(),
      notes,
    }).returning();

    res.json({ success: true, data: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 20. SETTINGS
// ==========================================
complianceRouter.get('/settings', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.query;
    let s = null;
    if (companyId) {
      const rows = await db.select().from(complianceSettings).where(eq(complianceSettings.companyId, companyId as string));
      s = rows[0] || null;
    }
    if (!s) {
      const rows = await db.select().from(complianceSettings).limit(1);
      s = rows[0] || null;
    }
    res.json({ success: true, data: s });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

complianceRouter.post('/settings', async (req: AuthRequest, res: Response) => {
  try {
    const {
      companyId,
      defaultMinimumWagePunjab,
      defaultMinimumWageKp,
      defaultMinimumWageIct,
      maxDailyWorkingHoursFactory,
      maxWeeklyWorkingHoursFactory,
      minimumEmploymentAge,
      hazardousWorkMinimumAge,
      overtimeMultiplierStandard,
    } = req.body;

    const [saved] = await db.insert(complianceSettings).values({
      companyId: companyId || null,
      defaultMinimumWagePunjab: String(defaultMinimumWagePunjab || 37000),
      defaultMinimumWageKp: String(defaultMinimumWageKp || 36000),
      defaultMinimumWageIct: String(defaultMinimumWageIct || 37000),
      maxDailyWorkingHoursFactory: maxDailyWorkingHoursFactory || 9,
      maxWeeklyWorkingHoursFactory: maxWeeklyWorkingHoursFactory || 48,
      minimumEmploymentAge: minimumEmploymentAge || 14,
      hazardousWorkMinimumAge: hazardousWorkMinimumAge || 18,
      overtimeMultiplierStandard: String(overtimeMultiplierStandard || 2.0),
    }).returning();

    res.json({ success: true, data: saved });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 21. SEED COMPREHENSIVE DEMO DATA
// ==========================================
complianceRouter.post('/seed-demo', async (_req, res: Response) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    // 1. Get first company and location
    const [comp] = await db.select().from(companies).limit(1);
    const [loc] = await db.select().from(locations).limit(1);

    if (!comp) {
      return res.status(400).json({ success: false, error: 'No company available to seed compliance demo.' });
    }

    const companyId = comp.id;
    const locationId = loc?.id || null;

    // 2. Seed Establishments
    await db.insert(complianceEstablishments).values([
      {
        companyId,
        locationId,
        establishmentCode: 'CPI-FAC-01',
        establishmentName: 'Continental Plastic Industries — Sheikhupura Manufacturing Plant',
        establishmentType: 'MANUFACTURING_PLANT',
        jurisdictionCode: 'PUNJAB',
        businessActivity: 'Rigid plastic injection moulding, PVC fittings & industrial polymers',
        factoryRegistrationNo: 'LHR-FAC-2018-0941',
        labourDeptRegNo: 'LBR-SKP-4402',
        eobiRegNo: 'EOBI-LHR-883920',
        socialSecurityRegNo: 'PESSI-SKP-99120',
        socialSecurityInstitution: 'PESSI',
        professionalTaxRegNo: 'PT-SKP-2026-001',
        fbrNtn: '2847192-4',
        fbrStrn: '32-77-8761-001-19',
        standingOrdersApplicable: true,
        factoryActApplicable: true,
        shopsActApplicable: false,
        status: 'ACTIVE',
        notes: 'Main 24/7 manufacturing facility with heavy injection moulding machines.',
      },
      {
        companyId,
        locationId,
        establishmentCode: 'CPI-HQ-01',
        establishmentName: 'Continental Plastic Industries — Lahore Corporate Head Office',
        establishmentType: 'OFFICE',
        jurisdictionCode: 'PUNJAB',
        businessActivity: 'Executive administration, corporate finance, export sales & procurement',
        factoryRegistrationNo: null,
        labourDeptRegNo: 'LBR-LHR-COMM-1102',
        eobiRegNo: 'EOBI-LHR-883920',
        socialSecurityRegNo: 'PESSI-LHR-44192',
        socialSecurityInstitution: 'PESSI',
        professionalTaxRegNo: 'PT-LHR-2026-004',
        fbrNtn: '2847192-4',
        standingOrdersApplicable: true,
        factoryActApplicable: false,
        shopsActApplicable: true,
        status: 'ACTIVE',
        notes: 'Commercial office covering administrative and tech staff.',
      },
      {
        companyId,
        locationId,
        establishmentCode: 'CPI-FAC-02',
        establishmentName: 'Continental Plastic Industries — Hattar Polymer Plant',
        establishmentType: 'MANUFACTURING_PLANT',
        jurisdictionCode: 'KHYBER_PAKHTUNKHWA',
        businessActivity: 'Polymer compounding, extrusion & industrial packaging',
        factoryRegistrationNo: 'KP-HAT-2021-031',
        labourDeptRegNo: 'LBR-HRP-7712',
        eobiRegNo: 'EOBI-LHR-883920',
        socialSecurityRegNo: 'KPESSI-HAT-55102',
        socialSecurityInstitution: 'KPK_ESSI',
        professionalTaxRegNo: 'PT-KP-2026-081',
        fbrNtn: '2847192-4',
        standingOrdersApplicable: true,
        factoryActApplicable: true,
        shopsActApplicable: false,
        status: 'ACTIVE',
        notes: 'KP provincial jurisdiction unit with KP ESSI social security coverage.',
      },
    ]).onConflictDoNothing();

    // 3. Seed Payment References (Challans)
    await db.insert(compliancePaymentReferences).values([
      {
        companyId,
        statutoryCategory: 'EOBI',
        fiscalYear: 'FY 2026-27',
        periodMonth: 'October 2026',
        bankName: 'National Bank of Pakistan (NBP)',
        challanNumber: 'EOBI-CH-2026-10-9941',
        cprOrRefNumber: 'CPR-EOBI-9982410',
        paymentDate: '2026-11-12',
        dueDate: '2026-11-15',
        calculatedLiability: '185000.00',
        amountPaid: '185000.00',
        varianceAmount: '0.00',
        reconciliationStatus: 'RECONCILED',
        notes: 'Verified against October 2026 payroll contribution ledger.',
      },
      {
        companyId,
        statutoryCategory: 'SOCIAL_SECURITY',
        fiscalYear: 'FY 2026-27',
        periodMonth: 'October 2026',
        bankName: 'Bank of Punjab (BOP)',
        challanNumber: 'PESSI-CH-2026-10-4412',
        cprOrRefNumber: 'BOP-PESSI-773194',
        paymentDate: '2026-11-14',
        dueDate: '2026-11-15',
        calculatedLiability: '222000.00',
        amountPaid: '222000.00',
        varianceAmount: '0.00',
        reconciliationStatus: 'RECONCILED',
        notes: 'Punjab PESSI 6% monthly employer contribution.',
      },
      {
        companyId,
        statutoryCategory: 'INCOME_TAX',
        fiscalYear: 'FY 2026-27',
        periodMonth: 'October 2026',
        bankName: 'State Bank of Pakistan (SBP) / NBP',
        challanNumber: 'FBR-IT-CH-884129',
        cprOrRefNumber: 'IT-2026-CPR-9921448',
        paymentDate: '2026-11-10',
        dueDate: '2026-11-15',
        calculatedLiability: '345000.00',
        amountPaid: '345000.00',
        varianceAmount: '0.00',
        reconciliationStatus: 'RECONCILED',
        notes: 'Salary withholding tax u/s 149 for October 2026.',
      },
      {
        companyId,
        statutoryCategory: 'PROFESSIONAL_TAX',
        fiscalYear: 'FY 2026-27',
        periodMonth: 'Annual 2026',
        bankName: 'National Bank of Pakistan (NBP)',
        challanNumber: 'PT-32A-2026-0041',
        cprOrRefNumber: 'NBP-PT-664192',
        paymentDate: '2026-08-28',
        dueDate: '2026-08-31',
        calculatedLiability: '100000.00',
        amountPaid: '100000.00',
        varianceAmount: '0.00',
        reconciliationStatus: 'RECONCILED',
        notes: 'Punjab Excise & Taxation establishment annual assessment.',
      },
    ]);

    // 4. Seed Government Notices
    await db.insert(complianceGovernmentNotices).values([
      {
        noticeReferenceNo: 'EOBI/LHR/ZONE-III/2026/8941',
        issuingAuthority: 'Employees Old-Age Benefits Institution (Federal)',
        companyId,
        noticeType: 'INFORMATION_REQUEST',
        dateIssued: '2026-10-18',
        dateReceived: '2026-10-22',
        responseDueDate: '2026-11-10',
        subject: 'Submission of Form PI-02 for newly enrolled contractual staff',
        relevantLaw: 'EOBI Act, 1976 Section 9 & 12',
        noticeDescription: 'Requesting verified list of newly onboarded shopfloor operators and contractual technicians for allocation of individual EOBI insurance registration cards.',
        responsibleDepartment: 'Payroll & HR Compliance',
        status: 'RESPONSE_SUBMITTED',
        responseDetails: 'Form PI-02 drafted with 14 verified operator CNICs and submitted along with October payment challan proof.',
        responseSubmissionDate: '2026-10-30',
        submissionReference: 'CPI/HR/EOBI/2026-104',
      },
      {
        noticeReferenceNo: 'DGLW/SKP/INSP/2026/112',
        issuingAuthority: 'Directorate General Labour Welfare (Punjab)',
        companyId,
        noticeType: 'INSPECTION_CALL',
        dateIssued: '2026-10-25',
        dateReceived: '2026-10-28',
        responseDueDate: '2026-11-15',
        subject: 'Verification of Form G (Overtime Register) & Minimum Wage Proof',
        relevantLaw: 'The Factories Act 1934 & Punjab Minimum Wages Act 2019',
        noticeDescription: 'Call for production of statutory registers: Form G Overtime record, Form H Adult Worker Register, and bank credit advice for minimum wage payments.',
        responsibleDepartment: 'HR & Plant Admin',
        status: 'UNDER_REVIEW',
        responseDetails: 'Assembling verified digital muster rolls and payment advice slips for inspection officer visit on Nov 14th.',
      },
    ]);

    // 5. Seed Labour Inspection & Corrective Action
    const [inspection] = await db.insert(complianceLabourInspections).values({
      inspectionReference: 'INSP-LBR-2026-SKP-09',
      inspectingAuthority: 'Labour & Human Resource Department (Punjab)',
      inspectorName: 'Muhammad Tariq Chaudhry',
      inspectorDesignation: 'Senior Labour Officer / Inspector of Factories',
      inspectionDate: '2026-10-15',
      companyId,
      inspectionType: 'FACTORY_SAFETY',
      areasInspected: 'Injection moulding shopfloor, polymer granulator area, chemical store, employee rest room',
      observations: 'Plant operations generally orderly; machinery guarding present on main presses.',
      nonComplianceFindings: 'Adequate PPE (safety goggles & heat-resistant gloves) not worn by 3 auxiliary operators near hopper; first-aid box inventory replenishment required in Shift B.',
      targetCompletionDate: '2026-11-05',
      status: 'ACTION_PLAN_SUBMITTED',
    }).returning();

    if (inspection) {
      await db.insert(complianceCorrectiveActions).values({
        inspectionId: inspection.id,
        companyId,
        findingDescription: 'Auxiliary operators in hopper zone lacking specialized heat-resistant gloves and eye protection.',
        riskSeverity: 'MEDIUM',
        requiredAction: 'Issue certified heat-resistant PPE, conduct mandatory tool-box safety briefing, and log acknowledgement in Plant HSE Register.',
        targetDate: '2026-11-02',
        status: 'RESOLVED',
        evidenceOfCorrection: 'Full set of CE-certified heat-resistant gloves issued on Oct 18; daily supervisor sign-off logged.',
        completionDate: '2026-10-20',
      });
    }

    // 6. Seed Legal Case Record
    await db.insert(complianceLegalCases).values({
      caseReference: 'LC-LHR-2026-Case-441',
      caseTitle: 'Ghulam Rasool vs. Continental Plastic Industries (Pvt.) Ltd.',
      caseType: 'LABOUR_COURT',
      companyId,
      courtAuthority: 'Punjab Labour Court No. II, Lahore',
      jurisdiction: 'PUNJAB',
      legalCounsel: 'Advocate Malik Asad Ullah (High Court)',
      filingDate: '2026-06-14',
      caseSubject: 'Claim for alleged difference in statutory overtime computation and severance gratuity benefits upon resignation.',
      financialExposure: '145000.00',
      currentStatus: 'EVIDENCE_STAGE',
      nextHearingDate: '2026-11-24',
      ordersJudgmentsSummary: 'Company submitted audited digital attendance logs and verified bank credit statements showing 200% overtime calculation. Court ordered claimant evidence.',
      requiredActions: 'Legal counsel to cross-examine claimant witness on next date (24-Nov-2026). Attend with certified muster roll Form B.',
    });

    // 7. Seed Calendar Events
    await db.insert(complianceCalendarEvents).values([
      {
        obligationTitle: 'Monthly EOBI Deposit & Submission',
        statutoryCategory: 'EOBI',
        applicableLaw: 'EOBI Act, 1976 Section 9',
        companyId,
        frequency: 'MONTHLY',
        periodIdentifier: 'November 2026',
        dueDate: '2026-12-15',
        responsibleDepartment: 'Payroll & HR',
        status: 'UPCOMING',
        amount: '185000.00',
      },
      {
        obligationTitle: 'Monthly PESSI / Social Security Contribution',
        statutoryCategory: 'SOCIAL_SECURITY',
        applicableLaw: 'Provincial Employees Social Security Ordinance, 1965',
        companyId,
        frequency: 'MONTHLY',
        periodIdentifier: 'November 2026',
        dueDate: '2026-12-15',
        responsibleDepartment: 'Payroll & HR',
        status: 'UPCOMING',
        amount: '222000.00',
      },
      {
        obligationTitle: 'Salary Withholding Tax Deposit (FBR e-Challan)',
        statutoryCategory: 'INCOME_TAX',
        applicableLaw: 'Income Tax Ordinance, 2001 Section 149',
        companyId,
        frequency: 'MONTHLY',
        periodIdentifier: 'November 2026',
        dueDate: '2026-12-15',
        responsibleDepartment: 'Finance & Payroll',
        status: 'UPCOMING',
        amount: '345000.00',
      },
      {
        obligationTitle: 'Quarterly Safety Committee Review & Inspection Register Audit',
        statutoryCategory: 'LABOUR_INSPECTION',
        applicableLaw: 'The Factories Act 1934 Section 33-Q',
        companyId,
        frequency: 'QUARTERLY',
        periodIdentifier: 'Q4 2026',
        dueDate: '2026-12-20',
        responsibleDepartment: 'Plant Admin & Legal',
        status: 'UPCOMING',
      },
    ]);

    res.json({
      success: true,
      message: 'Successfully seeded Phase 16 Statutory & Legal Compliance establishments, legal rules, challans, notices, inspections, legal cases, and calendar deadlines.',
    });
  } catch (err: any) {
    console.error('Error in /compliance/seed-demo:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});
