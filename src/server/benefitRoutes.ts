import { Router } from 'express';
import { and, desc, eq, sql, inArray, gte, lte, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../db/index.ts';
import {
  companies,
  employees,
  departments,
  designations,
  grades,
  users,
  benefitCategories,
  benefitPolicies,
  employeeBenefitEligibilities,
  employeeBenefitEnrolments,
  insurancePolicies,
  employeeInsuranceEnrolments,
  insuranceDependants,
  insuranceNominees,
  providentFundPolicies,
  providentFundEnrolments,
  providentFundLedgers,
  providentFundWithdrawalRequests,
  gratuityPolicies,
  gratuityCalculations,
  incentiveSchemes,
  employeeIncentiveResults,
  benefitClaims,
  travelClaims,
  employeeBenefitHistory,
  fuelAllowanceSettings,
  fuelRates,
  fuelAllocations,
  fuelCalculations,
  payrollBonuses,
  payrollIncentives,
  payrollPeriods,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';

const approverUser = alias(users, 'approver_user');
const verifierUser = alias(users, 'verifier_user');

export const benefitRouter = Router();

// ==========================================
// 1. DASHBOARD & STATS
// ==========================================
benefitRouter.get('/dashboard-stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const baseCompanyFilter = companyId ? eq(benefitPolicies.companyId, companyId) : undefined;

    // Policies & Enrolments count
    const [policyCountRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(benefitPolicies)
      .where(baseCompanyFilter);

    const [enrolmentCountRes] = await db
      .select({ count: sql<number>`count(distinct ${employeeBenefitEnrolments.employeeId})::int` })
      .from(employeeBenefitEnrolments);

    // Pending claims
    const pendingClaims = await db
      .select({
        id: benefitClaims.id,
        claimReference: benefitClaims.claimReference,
        categoryCode: benefitClaims.categoryCode,
        claimedAmount: benefitClaims.claimedAmount,
        claimDate: benefitClaims.claimDate,
        employeeId: benefitClaims.employeeId,
      })
      .from(benefitClaims)
      .where(or(eq(benefitClaims.status, 'SUBMITTED'), eq(benefitClaims.status, 'VERIFIED')));

    const totalPendingClaimsAmount = pendingClaims.reduce(
      (sum, c) => sum + Number(c.claimedAmount || 0),
      0
    );

    // Provident Fund liability (sum of all current balances)
    const [pfBalanceRes] = await db
      .select({
        totalPf: sql<string>`coalesce(sum(${providentFundEnrolments.totalPfBalance}), 0)`,
      })
      .from(providentFundEnrolments);

    // Gratuity accrued liability
    const [gratuityLiabilityRes] = await db
      .select({
        totalGratuity: sql<string>`coalesce(sum(${gratuityCalculations.estimatedGratuityAmount}), 0)`,
      })
      .from(gratuityCalculations)
      .where(
        or(
          eq(gratuityCalculations.status, 'ACCRUED_LIABILITY'),
          eq(gratuityCalculations.status, 'APPROVED_ENTITLEMENT')
        )
      );

    // Insurance covered employee count
    const [insuranceCoveredRes] = await db
      .select({ count: sql<number>`count(distinct ${employeeInsuranceEnrolments.employeeId})::int` })
      .from(employeeInsuranceEnrolments)
      .where(eq(employeeInsuranceEnrolments.coverageStatus, 'ACTIVE'));

    // Category distribution & counts
    const categories = await db
      .select()
      .from(benefitCategories)
      .orderBy(benefitCategories.displayOrder);

    const allPolicies = await db.select().from(benefitPolicies);
    const allEnrolments = await db.select().from(employeeBenefitEnrolments);

    const categorySummary = categories.map((cat) => {
      const catPolicies = allPolicies.filter((p) => p.categoryCode === cat.categoryCode);
      const catPolicyIds = new Set(catPolicies.map((p) => p.id));
      const catEnrolments = allEnrolments.filter((e) => catPolicyIds.has(e.policyId));
      const monthlyCost = catEnrolments.reduce(
        (sum, e) => sum + Number(e.employerContribution || 0) + Number(e.optedAmount || 0),
        0
      );

      return {
        categoryCode: cat.categoryCode,
        categoryName: cat.categoryName,
        policyCount: catPolicies.length,
        enrolmentCount: catEnrolments.length,
        monthlyCost: Math.round(monthlyCost),
      };
    });

    const totalActiveMonthlyCost = categorySummary.reduce((sum, c) => sum + c.monthlyCost, 0);

    // Recent claims with employee details
    const recentClaimsRaw = await db
      .select({
        claim: benefitClaims,
        emp: employees,
        dept: departments,
      })
      .from(benefitClaims)
      .innerJoin(employees, eq(benefitClaims.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .orderBy(desc(benefitClaims.claimDate))
      .limit(6);

    const recentClaims = recentClaimsRaw.map(({ claim, emp, dept }) => ({
      ...claim,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      claimedAmount: Number(claim.claimedAmount),
      approvedAmount: Number(claim.approvedAmount || 0),
      rejectedAmount: Number(claim.rejectedAmount || 0),
    }));

    // Urgent pending approvals
    const urgentApprovals = pendingClaims.slice(0, 5).map((c) => ({
      id: c.id,
      type: 'CLAIM' as const,
      title: `${c.categoryCode} Claim: ${c.claimReference}`,
      employeeName: 'CPI Staff Member',
      amount: Number(c.claimedAmount),
      date: c.claimDate,
    }));

    return res.json({
      totalActivePolicies: policyCountRes?.count || 0,
      totalEnrolledEmployees: enrolmentCountRes?.count || 0,
      totalActiveBenefitsMonthlyCost: totalActiveMonthlyCost,
      pendingClaimsCount: pendingClaims.length,
      pendingClaimsAmount: Math.round(totalPendingClaimsAmount),
      totalProvidentFundLiability: Number(pfBalanceRes?.totalPf || 0),
      totalGratuityAccruedLiability: Number(gratuityLiabilityRes?.totalGratuity || 0),
      insuranceCoveredCount: insuranceCoveredRes?.count || 0,
      categorySummary,
      recentClaims,
      urgentApprovals,
    });
  } catch (error: any) {
    console.error('Error in benefits dashboard-stats:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 2. BENEFIT CATEGORIES MASTER
// ==========================================
benefitRouter.get('/categories', async (_req, res) => {
  try {
    const list = await db
      .select()
      .from(benefitCategories)
      .orderBy(benefitCategories.displayOrder);

    // Attach policy count
    const policies = await db.select({ categoryCode: benefitPolicies.categoryCode }).from(benefitPolicies);
    const countMap: Record<string, number> = {};
    for (const p of policies) {
      countMap[p.categoryCode] = (countMap[p.categoryCode] || 0) + 1;
    }

    const result = list.map((c) => ({
      ...c,
      policyCount: countMap[c.categoryCode] || 0,
    }));

    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.post('/categories', async (req: AuthRequest, res) => {
  try {
    const { categoryCode, categoryName, description, taxTreatment, payrollIntegrationType, salaryComponentCode } = req.body;
    if (!categoryCode || !categoryName) {
      return res.status(400).json({ error: 'categoryCode and categoryName are required.' });
    }

    const [category] = await db
      .insert(benefitCategories)
      .values({
        categoryCode: categoryCode.toUpperCase(),
        categoryName,
        description,
        taxTreatment: taxTreatment || 'TAXABLE',
        payrollIntegrationType: payrollIntegrationType || 'EARNING',
        salaryComponentCode,
        isActive: true,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'BENEFITS',
      tableName: 'benefit_categories',
      recordId: category.id,
      newState: category,
    });

    return res.status(201).json(category);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 3. BENEFIT POLICIES
// ==========================================
benefitRouter.get('/policies', async (req: AuthRequest, res) => {
  try {
    const { categoryCode, status } = req.query as Record<string, string>;
    const conditions: any[] = [];
    if (categoryCode) conditions.push(eq(benefitPolicies.categoryCode, categoryCode));
    if (status) conditions.push(eq(benefitPolicies.status, status));

    const policies = conditions.length > 0
      ? await db.select().from(benefitPolicies).where(and(...conditions)).orderBy(benefitPolicies.policyCode)
      : await db.select().from(benefitPolicies).orderBy(benefitPolicies.policyCode);

    // Enrolment counts
    const enrolments = await db.select({ policyId: employeeBenefitEnrolments.policyId }).from(employeeBenefitEnrolments);
    const enrolmentCountMap: Record<string, number> = {};
    for (const e of enrolments) {
      enrolmentCountMap[e.policyId] = (enrolmentCountMap[e.policyId] || 0) + 1;
    }

    const results = policies.map((p) => ({
      ...p,
      monetaryValue: Number(p.monetaryValue || 0),
      percentage: Number(p.percentage || 0),
      annualLimit: Number(p.annualLimit || 0),
      employerContributionRate: Number(p.employerContributionRate || 0),
      employeeContributionRate: Number(p.employeeContributionRate || 0),
      employerContributionFixed: Number(p.employerContributionFixed || 0),
      employeeContributionFixed: Number(p.employeeContributionFixed || 0),
      enrolledCount: enrolmentCountMap[p.id] || 0,
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.post('/policies', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.policyCode || !body.policyName || !body.categoryCode) {
      return res.status(400).json({ error: 'policyCode, policyName, and categoryCode are required.' });
    }

    const [policy] = await db
      .insert(benefitPolicies)
      .values({
        policyCode: body.policyCode.trim().toUpperCase(),
        policyName: body.policyName.trim(),
        categoryCode: body.categoryCode,
        categoryId: body.categoryId || null,
        description: body.description || null,
        eligibilityCriteria: body.eligibilityCriteria || null,
        eligibleGrades: body.eligibleGrades || 'ALL',
        eligibleDepartments: body.eligibleDepartments || 'ALL',
        eligibleEmployeeCategories: body.eligibleEmployeeCategories || 'ALL',
        eligibleEmploymentTypes: body.eligibleEmploymentTypes || 'ALL',
        minServiceMonths: body.minServiceMonths ?? 0,
        requiresConfirmation: !!body.requiresConfirmation,
        calculationMethod: body.calculationMethod || 'FIXED_AMOUNT',
        monetaryValue: String(body.monetaryValue || 0),
        percentage: String(body.percentage || 0),
        annualLimit: String(body.annualLimit || 0),
        employerContributionRate: String(body.employerContributionRate || 0),
        employeeContributionRate: String(body.employeeContributionRate || 0),
        employerContributionFixed: String(body.employerContributionFixed || 0),
        employeeContributionFixed: String(body.employeeContributionFixed || 0),
        paymentFrequency: body.paymentFrequency || 'MONTHLY',
        taxTreatment: body.taxTreatment || 'TAXABLE',
        taxExemptionLimit: String(body.taxExemptionLimit || 0),
        effectiveStartDate: body.effectiveStartDate || new Date().toISOString().split('T')[0],
        effectiveEndDate: body.effectiveEndDate || null,
        requiresApproval: body.requiresApproval !== false,
        supportingDocsRequired: body.supportingDocsRequired || null,
        status: body.status || 'ACTIVE',
        remarks: body.remarks || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'BENEFITS',
      tableName: 'benefit_policies',
      recordId: policy.id,
      newState: policy,
    });

    return res.status(201).json(policy);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 4. BENEFIT ELIGIBILITY (REASSESSMENT & LIST)
// ==========================================
benefitRouter.get('/eligibility', async (req: AuthRequest, res) => {
  try {
    const { employeeId, categoryCode } = req.query as Record<string, string>;

    const emps = await db
      .select({
        emp: employees,
        dept: departments,
        desig: designations,
        grd: grades,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .where(employeeId ? eq(employees.id, employeeId) : undefined);

    const policies = await db.select().from(benefitPolicies).where(eq(benefitPolicies.status, 'ACTIVE'));
    const enrolments = await db.select().from(employeeBenefitEnrolments).where(eq(employeeBenefitEnrolments.status, 'ACTIVE'));

    const eligibilityList: any[] = [];

    const now = new Date();

    for (const { emp, dept, desig, grd } of emps) {
      // Calculate tenure in months
      const joinDate = new Date(emp.joiningDate);
      const tenureMonths = Math.max(
        0,
        Math.floor((now.getTime() - joinDate.getTime()) / (1000 * 60 * 60 * 24 * 30.4375))
      );
      const isConfirmed = emp.confirmationStatus === 'CONFIRMED';
      const gradeCode = grd?.gradeCode || 'GENERAL';
      const deptName = dept?.departmentName || 'GENERAL';

      for (const pol of policies) {
        if (categoryCode && pol.categoryCode !== categoryCode) continue;

        let eligible = true;
        let reasons: string[] = [];

        // Check service months
        if (pol.minServiceMonths > 0 && tenureMonths < pol.minServiceMonths) {
          eligible = false;
          reasons.push(`Requires ${pol.minServiceMonths} mos service (Current: ${tenureMonths} mos)`);
        }

        // Check confirmation
        if (pol.requiresConfirmation && !isConfirmed) {
          eligible = false;
          reasons.push('Requires confirmed employment status');
        }

        // Check grades
        if (pol.eligibleGrades && pol.eligibleGrades !== 'ALL') {
          const allowedGrades = pol.eligibleGrades.split(',').map((g) => g.trim().toUpperCase());
          if (!allowedGrades.includes(gradeCode.toUpperCase())) {
            eligible = false;
            reasons.push(`Grade ${gradeCode} not eligible`);
          }
        }

        // Check departments
        if (pol.eligibleDepartments && pol.eligibleDepartments !== 'ALL') {
          const allowedDepts = pol.eligibleDepartments.split(',').map((d) => d.trim().toLowerCase());
          if (!allowedDepts.includes(deptName.toLowerCase())) {
            eligible = false;
            reasons.push(`Department ${deptName} not covered`);
          }
        }

        // Check active enrolment
        const isEnrolled = enrolments.some((en) => en.employeeId === emp.id && en.policyId === pol.id);

        let calculatedEntitlement = Number(pol.monetaryValue || 0);
        if (pol.calculationMethod === 'PERCENTAGE_OF_BASIC') {
          // Assume nominal 50k base if not loaded
          calculatedEntitlement = (50000 * Number(pol.percentage || 0)) / 100;
        }

        eligibilityList.push({
          id: `${emp.id}-${pol.id}`,
          employeeId: emp.id,
          employeeCode: emp.employeeId,
          employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
          departmentName: deptName,
          designationName: desig?.designationName || '—',
          gradeName: gradeCode,
          policyId: pol.id,
          policyCode: pol.policyCode,
          policyName: pol.policyName,
          categoryCode: pol.categoryCode,
          calculationMethod: pol.calculationMethod,
          isEligible: eligible,
          eligibilityReason: eligible ? 'Eligible based on service, grade & department criteria' : reasons.join('; '),
          calculatedEntitlement,
          isEnrolled,
          paymentFrequency: pol.paymentFrequency,
          taxTreatment: pol.taxTreatment,
        });
      }
    }

    return res.json(eligibilityList);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 5. EMPLOYEE BENEFIT ENROLMENTS
// ==========================================
benefitRouter.get('/enrolments', async (req: AuthRequest, res) => {
  try {
    const { categoryCode, employeeId } = req.query as Record<string, string>;

    const rows = await db
      .select({
        enrolment: employeeBenefitEnrolments,
        emp: employees,
        dept: departments,
        desig: designations,
        policy: benefitPolicies,
      })
      .from(employeeBenefitEnrolments)
      .innerJoin(employees, eq(employeeBenefitEnrolments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .innerJoin(benefitPolicies, eq(employeeBenefitEnrolments.policyId, benefitPolicies.id))
      .orderBy(desc(employeeBenefitEnrolments.enrolmentDate));

    let filtered = rows;
    if (categoryCode) {
      filtered = filtered.filter((r) => r.policy.categoryCode === categoryCode);
    }
    if (employeeId) {
      filtered = filtered.filter((r) => r.enrolment.employeeId === employeeId);
    }

    const results = filtered.map(({ enrolment, emp, dept, desig, policy }) => ({
      ...enrolment,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      designationName: desig?.designationName || '—',
      policyName: policy.policyName,
      policyCode: policy.policyCode,
      categoryCode: policy.categoryCode,
      optedAmount: Number(enrolment.optedAmount || 0),
      employeeContribution: Number(enrolment.employeeContribution || 0),
      employerContribution: Number(enrolment.employerContribution || 0),
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.post('/enrolments', async (req: AuthRequest, res) => {
  try {
    const { employeeId, policyId, optedAmount, employeeContribution, employerContribution, dependantCount, remarks } = req.body;
    if (!employeeId || !policyId) {
      return res.status(400).json({ error: 'employeeId and policyId are required.' });
    }

    const seqRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(employeeBenefitEnrolments);
    const seq = (seqRes[0]?.count || 0) + 1;
    const enrolmentNumber = `ENR-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const [created] = await db
      .insert(employeeBenefitEnrolments)
      .values({
        employeeId,
        policyId,
        enrolmentNumber,
        enrolmentDate: new Date().toISOString().split('T')[0],
        coverageStartDate: new Date().toISOString().split('T')[0],
        optedAmount: String(optedAmount || 0),
        employeeContribution: String(employeeContribution || 0),
        employerContribution: String(employerContribution || 0),
        dependantCount: Number(dependantCount || 0),
        status: 'ACTIVE',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        remarks,
      })
      .returning();

    // Log history
    await db.insert(employeeBenefitHistory).values({
      employeeId,
      benefitName: 'Benefit Enrolment',
      categoryCode: 'ENROLMENT',
      eventType: 'ENROLMENT',
      eventDate: new Date().toISOString().split('T')[0],
      amount: String(optedAmount || 0),
      notes: `Enrolled under ${enrolmentNumber}`,
      referenceCode: enrolmentNumber,
      actionByUserId: req.dbUser?.id || null,
    });

    return res.status(201).json(created);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. INSURANCE POLICIES & ENROLMENTS
// ==========================================
benefitRouter.get('/insurance/policies', async (_req, res) => {
  try {
    const list = await db.select().from(insurancePolicies).orderBy(desc(insurancePolicies.startDate));
    const enrolments = await db.select().from(employeeInsuranceEnrolments);

    const countMap: Record<string, number> = {};
    for (const e of enrolments) {
      countMap[e.insurancePolicyId] = (countMap[e.insurancePolicyId] || 0) + 1;
    }

    const results = list.map((p) => ({
      ...p,
      totalCoverageAmount: Number(p.totalCoverageAmount || 0),
      coveragePerEmployee: Number(p.coveragePerEmployee || 0),
      annualPremiumPerEmployee: Number(p.annualPremiumPerEmployee || 0),
      employerContributionPercent: Number(p.employerContributionPercent || 100),
      employeeContributionPercent: Number(p.employeeContributionPercent || 0),
      enrolledCount: countMap[p.id] || 0,
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.post('/insurance/policies', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.policyNumber || !body.insuranceProvider || !body.policyName) {
      return res.status(400).json({ error: 'policyNumber, insuranceProvider, and policyName are required.' });
    }

    const [created] = await db
      .insert(insurancePolicies)
      .values({
        policyNumber: body.policyNumber,
        insuranceProvider: body.insuranceProvider,
        insuranceType: body.insuranceType || 'GROUP_HEALTH',
        policyName: body.policyName,
        startDate: body.startDate || new Date().toISOString().split('T')[0],
        endDate: body.endDate || '2027-06-30',
        totalCoverageAmount: String(body.totalCoverageAmount || 50000000),
        coveragePerEmployee: String(body.coveragePerEmployee || 500000),
        annualPremiumPerEmployee: String(body.annualPremiumPerEmployee || 18500),
        employerContributionPercent: String(body.employerContributionPercent ?? 100),
        employeeContributionPercent: String(body.employeeContributionPercent ?? 0),
        exclusions: body.exclusions || 'Pre-existing congenital defects without prior disclosure',
        renewalDate: body.renewalDate || '2027-06-15',
        contactPerson: body.contactPerson,
        contactPhone: body.contactPhone,
        contactEmail: body.contactEmail,
        status: 'ACTIVE',
      })
      .returning();

    return res.status(201).json(created);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/insurance/enrolments', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.query as Record<string, string>;
    const rows = await db
      .select({
        enrol: employeeInsuranceEnrolments,
        emp: employees,
        dept: departments,
        pol: insurancePolicies,
      })
      .from(employeeInsuranceEnrolments)
      .innerJoin(employees, eq(employeeInsuranceEnrolments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .innerJoin(insurancePolicies, eq(employeeInsuranceEnrolments.insurancePolicyId, insurancePolicies.id))
      .where(employeeId ? eq(employeeInsuranceEnrolments.employeeId, employeeId) : undefined)
      .orderBy(desc(employeeInsuranceEnrolments.enrolmentDate));

    const allDeps = await db.select().from(insuranceDependants);
    const depMap = new Map<string, typeof allDeps>();
    for (const d of allDeps) {
      if (!depMap.has(d.enrolmentId)) depMap.set(d.enrolmentId, []);
      depMap.get(d.enrolmentId)!.push(d);
    }

    const results = rows.map(({ enrol, emp, dept, pol }) => ({
      ...enrol,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      policyName: pol.policyName,
      policyNumber: pol.policyNumber,
      insuranceProvider: pol.insuranceProvider,
      insuranceType: pol.insuranceType,
      sumInsured: Number(enrol.sumInsured),
      premiumEmployeeShare: Number(enrol.premiumEmployeeShare || 0),
      premiumEmployerShare: Number(enrol.premiumEmployerShare || 0),
      dependants: depMap.get(enrol.id) || [],
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Nominees (Life insurance / PF)
benefitRouter.get('/insurance/nominees', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.query as Record<string, string>;
    const list = await db
      .select({
        nom: insuranceNominees,
        emp: employees,
      })
      .from(insuranceNominees)
      .innerJoin(employees, eq(insuranceNominees.employeeId, employees.id))
      .where(employeeId ? eq(insuranceNominees.employeeId, employeeId) : undefined)
      .orderBy(insuranceNominees.nomineeName);

    const result = list.map(({ nom, emp }) => ({
      ...nom,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      sharePercentage: Number(nom.sharePercentage),
    }));

    return res.json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.post('/insurance/nominees', async (req: AuthRequest, res) => {
  try {
    const { employeeId, nomineeName, relationship, cnicNumber, sharePercentage, policyType, contactNumber, address } = req.body;
    if (!employeeId || !nomineeName || !cnicNumber) {
      return res.status(400).json({ error: 'employeeId, nomineeName, and cnicNumber are required.' });
    }

    const [nominee] = await db
      .insert(insuranceNominees)
      .values({
        employeeId,
        nomineeName,
        relationship: relationship || 'SPOUSE',
        cnicNumber,
        sharePercentage: String(sharePercentage || 100),
        policyType: policyType || 'LIFE_INSURANCE',
        contactNumber,
        address,
        isVerified: true,
        verifiedBy: req.dbUser?.id || null,
        status: 'ACTIVE',
      })
      .returning();

    return res.status(201).json(nominee);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 7. PROVIDENT FUND (POLICY, ENROLMENTS, LEDGERS, WITHDRAWALS)
// ==========================================
benefitRouter.get('/provident-fund/policies', async (_req, res) => {
  try {
    const list = await db.select().from(providentFundPolicies);
    return res.json(list);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/provident-fund/enrolments', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.query as Record<string, string>;
    const rows = await db
      .select({
        pf: providentFundEnrolments,
        emp: employees,
        dept: departments,
        desig: designations,
        pol: providentFundPolicies,
      })
      .from(providentFundEnrolments)
      .innerJoin(employees, eq(providentFundEnrolments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(providentFundPolicies, eq(providentFundEnrolments.pfPolicyId, providentFundPolicies.id))
      .where(employeeId ? eq(providentFundEnrolments.employeeId, employeeId) : undefined)
      .orderBy(providentFundEnrolments.pfAccountNumber);

    const results = rows.map(({ pf, emp, dept, desig }) => ({
      ...pf,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      designationName: desig?.designationName || '—',
      currentEmployeeBalance: Number(pf.currentEmployeeBalance),
      currentEmployerBalance: Number(pf.currentEmployerBalance),
      currentInterestBalance: Number(pf.currentInterestBalance),
      totalPfBalance: Number(pf.totalPfBalance),
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/provident-fund/ledger', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.query as Record<string, string>;
    const rows = await db
      .select({
        ledger: providentFundLedgers,
        emp: employees,
      })
      .from(providentFundLedgers)
      .innerJoin(employees, eq(providentFundLedgers.employeeId, employees.id))
      .where(employeeId ? eq(providentFundLedgers.employeeId, employeeId) : undefined)
      .orderBy(desc(providentFundLedgers.transactionDate));

    const results = rows.map(({ ledger, emp }) => ({
      ...ledger,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      employeeContribution: Number(ledger.employeeContribution),
      employerContribution: Number(ledger.employerContribution),
      interestAmount: Number(ledger.interestAmount),
      withdrawalAmount: Number(ledger.withdrawalAmount),
      balanceAfterTransaction: Number(ledger.balanceAfterTransaction),
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/provident-fund/withdrawals', async (_req, res) => {
  try {
    const rows = await db
      .select({
        req: providentFundWithdrawalRequests,
        emp: employees,
        dept: departments,
        approver: approverUser,
      })
      .from(providentFundWithdrawalRequests)
      .innerJoin(employees, eq(providentFundWithdrawalRequests.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(approverUser, eq(providentFundWithdrawalRequests.approvedBy, approverUser.id))
      .orderBy(desc(providentFundWithdrawalRequests.createdAt));

    const results = rows.map(({ req, emp, dept, approver }) => ({
      ...req,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      approvedByName: approver ? `${approver.firstName} ${approver.lastName}`.trim() : null,
      requestedAmount: Number(req.requestedAmount),
      approvedAmount: Number(req.approvedAmount || 0),
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 8. GRATUITY MANAGEMENT & CALCULATION ENGINE
// ==========================================
benefitRouter.get('/gratuity/policies', async (_req, res) => {
  try {
    const list = await db.select().from(gratuityPolicies);
    return res.json(list);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/gratuity/calculations', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.query as Record<string, string>;
    const rows = await db
      .select({
        calc: gratuityCalculations,
        emp: employees,
        dept: departments,
        desig: designations,
        pol: gratuityPolicies,
      })
      .from(gratuityCalculations)
      .innerJoin(employees, eq(gratuityCalculations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(gratuityPolicies, eq(gratuityCalculations.policyId, gratuityPolicies.id))
      .where(employeeId ? eq(gratuityCalculations.employeeId, employeeId) : undefined)
      .orderBy(desc(gratuityCalculations.calculationDate));

    const results = rows.map(({ calc, emp, dept, desig, pol }) => ({
      ...calc,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      designationName: desig?.designationName || '—',
      policyName: pol?.policyName || 'Standard Standing Orders Gratuity',
      completedYears: Number(calc.completedYears),
      lastDrawnBasicSalary: Number(calc.lastDrawnBasicSalary),
      dailyWageRate: Number(calc.dailyWageRate),
      estimatedGratuityAmount: Number(calc.estimatedGratuityAmount),
      approvedGratuityAmount: calc.approvedGratuityAmount ? Number(calc.approvedGratuityAmount) : null,
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Dynamic Gratuity Calculation Preview (Using actual employee service & last basic)
benefitRouter.post('/gratuity/calculate-preview', async (req: AuthRequest, res) => {
  try {
    const { employeeId, calculationDate, overrideBasicSalary } = req.body;
    if (!employeeId) {
      return res.status(400).json({ error: 'employeeId is required.' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });

    const calcDate = calculationDate ? new Date(calculationDate) : new Date();
    const joinDate = new Date(emp.joiningDate);
    const diffTime = calcDate.getTime() - joinDate.getTime();
    const diffDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    const completedYearsRaw = diffDays / 365.25;
    const completedYears = Math.round(completedYearsRaw * 100) / 100;

    // Minimum 1 year required by Standing Orders
    const isEligible = completedYears >= 1.0;

    // Wage basis (default 65,000 if not specified)
    const basicSalary = Number(overrideBasicSalary || 65000);
    // Standing Orders Act formula: (Basic Salary / 30) * 30 days * Completed Years = Basic Salary * Completed Years
    const dailyWageRate = Math.round((basicSalary / 30) * 100) / 100;
    const estimatedGratuityAmount = isEligible
      ? Math.round(basicSalary * completedYears)
      : 0;

    return res.json({
      employeeId: emp.id,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      joiningDate: emp.joiningDate,
      calculationDate: calcDate.toISOString().split('T')[0],
      completedDays: diffDays,
      completedYears,
      isEligible,
      eligibilityNote: isEligible
        ? `Eligible (>1.0 yr statutory service: ${completedYears} years)`
        : `Not eligible (<1.0 yr service completed: ${completedYears} years)`,
      lastDrawnBasicSalary: basicSalary,
      dailyWageRate,
      formula: `(${basicSalary} Last Drawn Basic × ${completedYears} Completed Service Years)`,
      estimatedGratuityAmount,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Save Gratuity Calculation (Liability Estimate or Separation Settlement)
benefitRouter.post('/gratuity/calculations', async (req: AuthRequest, res) => {
  try {
    const { employeeId, calculationType, basicSalary, status, remarks } = req.body;
    if (!employeeId) return res.status(400).json({ error: 'employeeId is required.' });

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });

    const now = new Date();
    const joinDate = new Date(emp.joiningDate);
    const diffYears = Math.max(0, Math.round(((now.getTime() - joinDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25)) * 100) / 100);
    const wage = Number(basicSalary || 65000);
    const estimatedAmount = Math.round(wage * diffYears);

    const [record] = await db
      .insert(gratuityCalculations)
      .values({
        employeeId,
        calculationType: calculationType || 'PERIODIC_LIABILITY_ESTIMATE',
        joiningDate: emp.joiningDate,
        calculationDate: now.toISOString().split('T')[0],
        completedYears: String(diffYears),
        lastDrawnBasicSalary: String(wage),
        dailyWageRate: String(Math.round((wage / 30) * 100) / 100),
        formulaApplied: `${wage} Basic × ${diffYears} Years (Standing Orders Act 1968)`,
        estimatedGratuityAmount: String(estimatedAmount),
        approvedGratuityAmount: status === 'APPROVED_ENTITLEMENT' ? String(estimatedAmount) : null,
        status: status || 'ACCRUED_LIABILITY',
        approvedBy: req.dbUser?.id || null,
        remarks,
      })
      .returning();

    return res.status(201).json(record);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 9. BONUSES & INCENTIVE SCHEMES
// ==========================================
benefitRouter.get('/bonuses', async (_req, res) => {
  try {
    const list = await db
      .select({
        bonus: payrollBonuses,
        emp: employees,
        dept: departments,
      })
      .from(payrollBonuses)
      .leftJoin(employees, eq(payrollBonuses.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .orderBy(desc(payrollBonuses.createdAt));

    const results = list.map(({ bonus, emp, dept }) => ({
      ...bonus,
      employeeName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : 'Company-Wide',
      employeeCode: emp?.employeeId || 'ALL',
      departmentName: dept?.departmentName || '—',
      amount: Number(bonus.amount),
      percentage: Number(bonus.percentage || 0),
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/incentives/schemes', async (_req, res) => {
  try {
    const list = await db.select().from(incentiveSchemes).orderBy(incentiveSchemes.schemeCode);
    const results = list.map((s) => ({
      ...s,
      targetValue: Number(s.targetValue),
      thresholdPercent: Number(s.thresholdPercent),
      ratePerUnitAboveTarget: Number(s.ratePerUnitAboveTarget || 0),
      fixedBonusAtTarget: Number(s.fixedBonusAtTarget || 0),
      maxIncentiveCap: Number(s.maxIncentiveCap || 0),
    }));
    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.get('/incentives/results', async (_req, res) => {
  try {
    const rows = await db
      .select({
        res: employeeIncentiveResults,
        scheme: incentiveSchemes,
        emp: employees,
        dept: departments,
        approver: approverUser,
      })
      .from(employeeIncentiveResults)
      .innerJoin(incentiveSchemes, eq(employeeIncentiveResults.schemeId, incentiveSchemes.id))
      .innerJoin(employees, eq(employeeIncentiveResults.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(approverUser, eq(employeeIncentiveResults.approvedBy, approverUser.id))
      .orderBy(desc(employeeIncentiveResults.periodMonth));

    const results = rows.map(({ res: r, scheme, emp, dept, approver }) => ({
      ...r,
      schemeName: scheme.schemeName,
      schemeType: scheme.schemeType,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      approvedByName: approver ? `${approver.firstName} ${approver.lastName}`.trim() : null,
      targetValue: Number(r.targetValue || 0),
      actualValue: Number(r.actualValue || 0),
      achievementPercent: Number(r.achievementPercent || 0),
      calculatedIncentive: Number(r.calculatedIncentive),
      approvedIncentive: Number(r.approvedIncentive),
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 10. FUEL ALLOWANCE INTEGRATION
// ==========================================
benefitRouter.get('/fuel/overview', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string | undefined;

    // Current fuel rates
    const rates = await db
      .select()
      .from(fuelRates)
      .where(companyId ? eq(fuelRates.companyId, companyId) : undefined)
      .orderBy(desc(fuelRates.effectiveDate))
      .limit(10);

    // Active allocations
    const allocConditions: any[] = [eq(fuelAllocations.status, 'ACTIVE')];
    if (companyId) allocConditions.push(eq(fuelAllocations.companyId, companyId));

    const allocations = await db
      .select({
        alloc: fuelAllocations,
        emp: employees,
        dept: departments,
      })
      .from(fuelAllocations)
      .innerJoin(employees, eq(fuelAllocations.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(and(...allocConditions))
      .orderBy(desc(fuelAllocations.allocatedLitres));

    // Recent fuel calculations from payroll
    const calculations = await db
      .select({
        calc: fuelCalculations,
        emp: employees,
      })
      .from(fuelCalculations)
      .innerJoin(employees, eq(fuelCalculations.employeeId, employees.id))
      .where(companyId ? eq(fuelCalculations.companyId, companyId) : undefined)
      .orderBy(desc(fuelCalculations.createdAt))
      .limit(20);

    const mappedRates = rates.map((r) => ({
      ...r,
      ratePerLitre: Number(r.ratePerLitre || 0),
      isActive: r.status === 'APPROVED' || r.status === 'ACTIVE',
    }));

    const mappedAllocations = allocations.map(({ alloc, emp, dept }) => {
      const quota = Number(alloc.allocatedLitres || 0);
      return {
        ...alloc,
        employeeName: emp.fullName || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
        employeeCode: emp.employeeId,
        departmentName: dept?.departmentName || '—',
        allocatedLitres: quota,
        monthlyLitreQuota: quota,
        vehicleType: alloc.remarks ? alloc.remarks : 'Company Vehicle',
        registrationNumber: alloc.effectiveFrom ? `Eff. ${alloc.effectiveFrom}` : 'Active Quota',
      };
    });

    const mappedCalculations = calculations.map(({ calc, emp }) => {
      const payable = Number(calc.finalPayableAllowance || 0);
      return {
        ...calc,
        employeeName: emp.fullName || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
        employeeCode: emp.employeeId,
        payrollMonth: calc.salaryMonth,
        allocatedLitres: Number(calc.allocatedLitres || 0),
        ratePerLitre: Number(calc.ratePerLitre || 0),
        fuelRatePerLitre: Number(calc.ratePerLitre || 0),
        payableDays: Number(calc.eligiblePayableDays || 0),
        totalDaysInMonth: Number(calc.calendarDays || 30),
        fullMonthlyAllowance: Number(calc.fullMonthlyAllowance || 0),
        finalPayableAllowance: payable,
        payableFuelAllowance: payable,
        calculatedAllowance: payable,
        status: calc.calculationStatus || 'CALCULATED',
      };
    });

    return res.json({
      rates: mappedRates,
      currentRates: mappedRates,
      allocations: mappedAllocations,
      activeAllocations: mappedAllocations,
      recentCalculations: mappedCalculations,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 11. BENEFIT CLAIMS & REIMBURSEMENTS
// ==========================================
benefitRouter.get('/claims', async (req: AuthRequest, res) => {
  try {
    const { categoryCode, status, employeeId } = req.query as Record<string, string>;
    const conditions: any[] = [];
    if (categoryCode) conditions.push(eq(benefitClaims.categoryCode, categoryCode));
    if (status) conditions.push(eq(benefitClaims.status, status));
    if (employeeId) conditions.push(eq(benefitClaims.employeeId, employeeId));

    const rows = await db
      .select({
        claim: benefitClaims,
        emp: employees,
        dept: departments,
        desig: designations,
        policy: benefitPolicies,
        verifier: verifierUser,
        approver: approverUser,
      })
      .from(benefitClaims)
      .innerJoin(employees, eq(benefitClaims.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(benefitPolicies, eq(benefitClaims.policyId, benefitPolicies.id))
      .leftJoin(verifierUser, eq(benefitClaims.verifiedBy, verifierUser.id))
      .leftJoin(approverUser, eq(benefitClaims.approvedBy, approverUser.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(benefitClaims.claimDate));

    // Attach travel details if travel claim
    const travelList = await db.select().from(travelClaims);
    const travelMap = new Map<string, typeof travelList[0]>();
    for (const t of travelList) {
      travelMap.set(t.claimId, t);
    }

    const results = rows.map(({ claim, emp, dept, desig, policy, verifier, approver }) => {
      const travel = travelMap.get(claim.id);
      return {
        ...claim,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeId,
        departmentName: dept?.departmentName || '—',
        designationName: desig?.designationName || '—',
        policyName: policy?.policyName || 'General Reimbursement Policy',
        claimedAmount: Number(claim.claimedAmount),
        approvedAmount: Number(claim.approvedAmount || 0),
        rejectedAmount: Number(claim.rejectedAmount || 0),
        verifiedByName: verifier ? `${verifier.firstName} ${verifier.lastName}`.trim() : null,
        approvedByName: approver ? `${approver.firstName} ${approver.lastName}`.trim() : null,
        travelDetails: travel
          ? {
              ...travel,
              distanceKm: travel.distanceKm ? Number(travel.distanceKm) : null,
              hotelExpenses: Number(travel.hotelExpenses || 0),
              dailyAllowanceDiem: Number(travel.dailyAllowanceDiem || 0),
              conveyanceExpenses: Number(travel.conveyanceExpenses || 0),
              mealExpenses: Number(travel.mealExpenses || 0),
            }
          : null,
      };
    });

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

benefitRouter.post('/claims', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      categoryCode,
      policyId,
      claimedAmount,
      expenseDate,
      expenseDescription,
      patientOrBeneficiaryName,
      receiptNumbers,
      paymentMethod,
      travelDetails,
    } = req.body;

    if (!employeeId || !claimedAmount || !expenseDescription) {
      return res.status(400).json({ error: 'employeeId, claimedAmount, and expenseDescription are required.' });
    }

    const seqRes = await db.select({ count: sql<number>`count(*)::int` }).from(benefitClaims);
    const seq = (seqRes[0]?.count || 0) + 1;
    const claimReference = `CLM-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const [claim] = await db
      .insert(benefitClaims)
      .values({
        employeeId,
        claimReference,
        categoryCode: categoryCode || 'MEDICAL',
        policyId: policyId || null,
        claimDate: new Date().toISOString().split('T')[0],
        claimedAmount: String(claimedAmount),
        approvedAmount: '0.00',
        rejectedAmount: '0.00',
        patientOrBeneficiaryName,
        expenseDate: expenseDate || new Date().toISOString().split('T')[0],
        expenseDescription,
        receiptNumbers,
        paymentMethod: paymentMethod || 'PAYROLL_REIMBURSEMENT',
        status: 'SUBMITTED',
      })
      .returning();

    // If travel details provided, save to travel_claims
    if (travelDetails && (categoryCode === 'TRAVEL_ALLOWANCE' || categoryCode === 'TRAVEL')) {
      await db.insert(travelClaims).values({
        claimId: claim.id,
        employeeId,
        travelPurpose: travelDetails.travelPurpose || expenseDescription,
        travelType: travelDetails.travelType || 'LOCAL_CONVEYANCE',
        originCity: travelDetails.originCity || 'Lahore',
        destinationCity: travelDetails.destinationCity || 'Sheikhupura Plant',
        departureDate: travelDetails.departureDate || expenseDate,
        returnDate: travelDetails.returnDate || null,
        distanceKm: travelDetails.distanceKm ? String(travelDetails.distanceKm) : null,
        modeOfTransport: travelDetails.modeOfTransport || 'COMPANY_VEHICLE',
        hotelExpenses: String(travelDetails.hotelExpenses || 0),
        dailyAllowanceDiem: String(travelDetails.dailyAllowanceDiem || 0),
        conveyanceExpenses: String(travelDetails.conveyanceExpenses || 0),
        mealExpenses: String(travelDetails.mealExpenses || 0),
      });
    }

    return res.status(201).json(claim);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Claim Triage (Verify, Approve, Reject, Push to Payroll)
benefitRouter.post('/claims/:id/triage', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { action, approvedAmount, rejectionReason, remarks, paymentMethod } = req.body;

    const [existing] = await db.select().from(benefitClaims).where(eq(benefitClaims.id, id));
    if (!existing) return res.status(404).json({ error: 'Claim not found.' });

    let newStatus = existing.status;
    let verifiedBy = existing.verifiedBy;
    let verifiedAt = existing.verifiedAt;
    let approvedBy = existing.approvedBy;
    let approvedAt = existing.approvedAt;
    let finalApprovedAmount = existing.approvedAmount;
    let rejectedAmount = existing.rejectedAmount;

    const now = new Date();

    if (action === 'VERIFY') {
      newStatus = 'VERIFIED';
      verifiedBy = req.dbUser?.id || null;
      verifiedAt = now;
    } else if (action === 'APPROVE') {
      newStatus = 'APPROVED';
      approvedBy = req.dbUser?.id || null;
      approvedAt = now;
      finalApprovedAmount = String(approvedAmount || existing.claimedAmount);
      rejectedAmount = String(Math.max(0, Number(existing.claimedAmount) - Number(finalApprovedAmount)));
    } else if (action === 'REJECT') {
      newStatus = 'REJECTED';
      approvedBy = req.dbUser?.id || null;
      approvedAt = now;
      finalApprovedAmount = '0.00';
      rejectedAmount = String(existing.claimedAmount);
    } else if (action === 'POST_TO_PAYROLL') {
      newStatus = 'PAYROLL_POSTED';
    }

    const [updated] = await db
      .update(benefitClaims)
      .set({
        status: newStatus,
        approvedAmount: finalApprovedAmount,
        rejectedAmount,
        verifiedBy,
        verifiedAt,
        approvedBy,
        approvedAt,
        paymentMethod: paymentMethod || existing.paymentMethod,
        remarks: remarks || rejectionReason || existing.remarks,
        updatedAt: now,
      })
      .where(eq(benefitClaims.id, id))
      .returning();

    // Log history
    await db.insert(employeeBenefitHistory).values({
      employeeId: existing.employeeId,
      benefitName: `${existing.categoryCode} Claim`,
      categoryCode: existing.categoryCode,
      eventType: `CLAIM_${action}`,
      eventDate: now.toISOString().split('T')[0],
      amount: finalApprovedAmount,
      notes: `Claim ${existing.claimReference} status changed to ${newStatus}. ${remarks || ''}`,
      referenceCode: existing.claimReference,
      actionByUserId: req.dbUser?.id || null,
    });

    return res.json(updated);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 12. EMPLOYEE BENEFIT HISTORY TIMELINE
// ==========================================
benefitRouter.get('/history', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.query as Record<string, string>;

    const rows = await db
      .select({
        hist: employeeBenefitHistory,
        emp: employees,
        usr: users,
      })
      .from(employeeBenefitHistory)
      .innerJoin(employees, eq(employeeBenefitHistory.employeeId, employees.id))
      .leftJoin(users, eq(employeeBenefitHistory.actionByUserId, users.id))
      .where(employeeId ? eq(employeeBenefitHistory.employeeId, employeeId) : undefined)
      .orderBy(desc(employeeBenefitHistory.eventDate), desc(employeeBenefitHistory.createdAt));

    const results = rows.map(({ hist, emp, usr }) => ({
      ...hist,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      actionByUserName: usr ? `${usr.firstName} ${usr.lastName}`.trim() : null,
      amount: hist.amount ? Number(hist.amount) : null,
    }));

    return res.json(results);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 13. SEED REALISTIC CPI DEMO BENEFIT RECORDS
// ==========================================
benefitRouter.post('/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    // 1. Seed Benefit Categories if none exist
    const existingCats = await db.select().from(benefitCategories);
    if (existingCats.length === 0) {
      const defaultCategories = [
        {
          categoryCode: 'MEDICAL',
          categoryName: '1. Medical & Health Benefits',
          description: 'Outpatient consultations, diagnostics, prescription medicines, emergency & surgery reimbursements',
          taxTreatment: 'PARTIALLY_TAXABLE',
          payrollIntegrationType: 'REIMBURSEMENT',
          salaryComponentCode: 'MED_REIMB',
          displayOrder: 1,
        },
        {
          categoryCode: 'HEALTH_INSURANCE',
          categoryName: '2. Group Health & Hospitalization Insurance',
          description: 'Company-sponsored health insurance policy covering indoor patient (IPD), room rent, surgeries & critical care',
          taxTreatment: 'EXEMPT',
          payrollIntegrationType: 'NON_MONETARY',
          salaryComponentCode: null,
          displayOrder: 2,
        },
        {
          categoryCode: 'LIFE_INSURANCE',
          categoryName: '3. Group Term Life Insurance',
          description: 'Life coverage and accidental death/disability insurance with nominee allocations',
          taxTreatment: 'EXEMPT',
          payrollIntegrationType: 'NON_MONETARY',
          salaryComponentCode: null,
          displayOrder: 3,
        },
        {
          categoryCode: 'PROVIDENT_FUND',
          categoryName: '4. Recognized Provident Fund (RPF)',
          description: 'Retirement fund scheme with monthly matching employee (8.33%) and employer (8.33%) contributions',
          taxTreatment: 'PARTIALLY_TAXABLE',
          payrollIntegrationType: 'STATUTORY',
          salaryComponentCode: 'PF_EMP',
          displayOrder: 4,
        },
        {
          categoryCode: 'GRATUITY',
          categoryName: '5. Statutory Gratuity Scheme',
          description: 'End of service defined benefit (30 days basic pay per year of service under Standing Orders 1968)',
          taxTreatment: 'PARTIALLY_TAXABLE',
          payrollIntegrationType: 'OFF_CYCLE',
          salaryComponentCode: 'GRATUITY_PAY',
          displayOrder: 5,
        },
        {
          categoryCode: 'BONUS',
          categoryName: '6. Bonus Management (Annual, Eid & Performance)',
          description: 'Company-declared profit bonuses, festival Eid bonuses, and annual performance rewards',
          taxTreatment: 'TAXABLE',
          payrollIntegrationType: 'EARNING',
          salaryComponentCode: 'BONUS',
          displayOrder: 6,
        },
        {
          categoryCode: 'INCENTIVE',
          categoryName: '7. Performance & Production Incentives',
          description: 'Manufacturing yield, injection moulding machine output, quality metrics, and sales collection incentives',
          taxTreatment: 'TAXABLE',
          payrollIntegrationType: 'EARNING',
          salaryComponentCode: 'INCENTIVE',
          displayOrder: 7,
        },
        {
          categoryCode: 'FUEL_ALLOWANCE',
          categoryName: '8. Fuel Allowance Management',
          description: 'Authorized vehicle litres × monthly rate × eligible payable days ÷ calendar days proration',
          taxTreatment: 'PARTIALLY_TAXABLE',
          payrollIntegrationType: 'EARNING',
          salaryComponentCode: 'FUEL_ALW',
          displayOrder: 8,
        },
        {
          categoryCode: 'MOBILE_ALLOWANCE',
          categoryName: '9. Official Mobile Allowance',
          description: 'Fixed monthly cellular allowance and executive device reimbursement based on grade/department',
          taxTreatment: 'TAXABLE',
          payrollIntegrationType: 'EARNING',
          salaryComponentCode: 'MOB_ALW',
          displayOrder: 9,
        },
        {
          categoryCode: 'TRAVEL_ALLOWANCE',
          categoryName: '10. Travel & Conveyance Benefits',
          description: 'Daily allowance per diem, inter-plant conveyance (Sheikhupura-Lahore), and domestic outstation business trips',
          taxTreatment: 'EXEMPT',
          payrollIntegrationType: 'REIMBURSEMENT',
          salaryComponentCode: 'TRV_ALW',
          displayOrder: 10,
        },
        {
          categoryCode: 'WELFARE_OTHER',
          categoryName: '11. Other Employee Welfare Benefits',
          description: 'Education support, marriage aid, emergency employee relief, meal subsidies, and accommodation',
          taxTreatment: 'EXEMPT',
          payrollIntegrationType: 'REIMBURSEMENT',
          salaryComponentCode: 'WELFARE_AID',
          displayOrder: 11,
        },
      ];

      for (const cat of defaultCategories) {
        await db.insert(benefitCategories).values({
          ...cat,
          isActive: true,
          isTaxableDefault: cat.taxTreatment === 'TAXABLE',
        });
      }
    }

    // 2. Fetch employee records for demo links
    const emps = await db.select().from(employees).limit(10);
    if (emps.length === 0) {
      return res.json({ message: 'Categories seeded, but no employees found to link demo benefits.' });
    }

    // 3. Seed Benefit Policies
    const existingPols = await db.select().from(benefitPolicies);
    if (existingPols.length === 0) {
      const demoPolicies = [
        {
          policyCode: 'POL-MED-OPD-01',
          policyName: 'Executive & Staff OPD Medical Cover',
          categoryCode: 'MEDICAL',
          calculationMethod: 'REIMBURSEMENT_CAP',
          annualLimit: '120000.00',
          monetaryValue: '10000.00',
          eligibleGrades: 'M1,M2,M3,OFFICER,EXEC',
          minServiceMonths: 3,
          requiresConfirmation: true,
          paymentFrequency: 'PER_CLAIM',
          taxTreatment: 'PARTIALLY_TAXABLE',
          effectiveStartDate: '2026-01-01',
          status: 'ACTIVE',
        },
        {
          policyCode: 'POL-INS-HEALTH-01',
          policyName: 'EFU Group Hospitalization & Surgical Cover',
          categoryCode: 'HEALTH_INSURANCE',
          calculationMethod: 'NON_MONETARY',
          annualLimit: '750000.00',
          employerContributionRate: '100.00',
          eligibleGrades: 'ALL',
          minServiceMonths: 1,
          requiresConfirmation: false,
          paymentFrequency: 'ANNUAL',
          taxTreatment: 'EXEMPT',
          effectiveStartDate: '2026-01-01',
          status: 'ACTIVE',
        },
        {
          policyCode: 'POL-PF-REG-2026',
          policyName: 'Continental Plastics Recognized Provident Fund',
          categoryCode: 'PROVIDENT_FUND',
          calculationMethod: 'PERCENTAGE_OF_BASIC',
          percentage: '8.33',
          employerContributionRate: '8.33',
          employeeContributionRate: '8.33',
          eligibleGrades: 'ALL',
          minServiceMonths: 6,
          requiresConfirmation: true,
          paymentFrequency: 'MONTHLY',
          taxTreatment: 'PARTIALLY_TAXABLE',
          effectiveStartDate: '2026-01-01',
          status: 'ACTIVE',
        },
        {
          policyCode: 'POL-GRAT-STD-1968',
          policyName: 'Standing Orders Act Statutory Gratuity Scheme',
          categoryCode: 'GRATUITY',
          calculationMethod: 'FORMULA',
          monetaryValue: '0.00',
          eligibleGrades: 'ALL',
          minServiceMonths: 12,
          requiresConfirmation: false,
          paymentFrequency: 'UPON_SEPARATION',
          taxTreatment: 'PARTIALLY_TAXABLE',
          effectiveStartDate: '2026-01-01',
          status: 'ACTIVE',
        },
        {
          policyCode: 'POL-MOB-MGR-01',
          policyName: 'Plant & Operations Mobile Allowance',
          categoryCode: 'MOBILE_ALLOWANCE',
          calculationMethod: 'FIXED_AMOUNT',
          monetaryValue: '3500.00',
          annualLimit: '42000.00',
          eligibleGrades: 'M1,M2,M3,OFFICER',
          minServiceMonths: 0,
          requiresConfirmation: false,
          paymentFrequency: 'MONTHLY',
          taxTreatment: 'TAXABLE',
          effectiveStartDate: '2026-01-01',
          status: 'ACTIVE',
        },
        {
          policyCode: 'POL-TRV-PERDIEM-01',
          policyName: 'Domestic Business Travel & Per Diem Policy',
          categoryCode: 'TRAVEL_ALLOWANCE',
          calculationMethod: 'REIMBURSEMENT_CAP',
          monetaryValue: '4500.00',
          eligibleGrades: 'ALL',
          minServiceMonths: 0,
          paymentFrequency: 'PER_CLAIM',
          taxTreatment: 'EXEMPT',
          effectiveStartDate: '2026-01-01',
          status: 'ACTIVE',
        },
      ];

      for (const pol of demoPolicies) {
        await db.insert(benefitPolicies).values({
          ...pol,
          eligibleDepartments: 'ALL',
          eligibleEmployeeCategories: 'ALL',
          eligibleEmploymentTypes: 'ALL',
          requiresApproval: true,
        });
      }
    }

    // 4. Seed Insurance Policy
    const existingInsurances = await db.select().from(insurancePolicies);
    let defaultInsId = existingInsurances[0]?.id;
    if (existingInsurances.length === 0) {
      const [ins] = await db
        .insert(insurancePolicies)
        .values({
          policyNumber: 'EFU-GRP-2026-7881',
          insuranceProvider: 'EFU Life Assurance Ltd.',
          insuranceType: 'GROUP_HEALTH',
          policyName: 'Comprehensive Executive & Plant Worker Health Care',
          startDate: '2026-01-01',
          endDate: '2026-12-31',
          totalCoverageAmount: '120000000.00',
          coveragePerEmployee: '600000.00',
          annualPremiumPerEmployee: '22500.00',
          employerContributionPercent: '100.00',
          employeeContributionPercent: '0.00',
          exclusions: 'Self-inflicted injuries, aesthetic cosmetic surgery without doctor prescription',
          renewalDate: '2026-12-15',
          contactPerson: 'Mr. Salman Qureshi (Corporate Accounts Manager)',
          contactPhone: '+92 42 3578 9911',
          contactEmail: 'corporate@efulife.com',
          status: 'ACTIVE',
        })
        .returning();
      defaultInsId = ins.id;
    }

    // 5. Seed Provident Fund Policy
    const existingPfPols = await db.select().from(providentFundPolicies);
    let defaultPfPolId = existingPfPols[0]?.id;
    if (existingPfPols.length === 0) {
      const [pfPol] = await db
        .insert(providentFundPolicies)
        .values({
          schemeName: 'Continental Plastic Industries Employees Contributory PF Trust',
          schemeCode: 'CPI-PF-TRUST',
          registrationNumber: 'FBR-PF-REG-9811/LHR',
          employeeContributionRate: '8.33',
          employerContributionRate: '8.33',
          salaryBasis: 'BASIC_SALARY',
          minServiceMonthsForEmployerShare: 12,
          annualInterestRate: '11.25',
          allowLoanAgainstPf: true,
          maxLoanPercentOfEmployeeBalance: '80.00',
          effectiveDate: '2024-01-01',
          status: 'ACTIVE',
        })
        .returning();
      defaultPfPolId = pfPol.id;
    }

    // 6. Seed PF Enrolment & Ledgers for first 3 employees
    for (let i = 0; i < Math.min(3, emps.length); i++) {
      const emp = emps[i];
      const existingEnr = await db
        .select()
        .from(providentFundEnrolments)
        .where(eq(providentFundEnrolments.employeeId, emp.id));

      if (existingEnr.length === 0) {
        const empBal = 145000 + i * 28000;
        const compBal = 145000 + i * 28000;
        const intBal = 24000 + i * 4500;
        const total = empBal + compBal + intBal;

        const [enr] = await db
          .insert(providentFundEnrolments)
          .values({
            employeeId: emp.id,
            pfPolicyId: defaultPfPolId,
            pfAccountNumber: `PF-2026-${String(i + 1).padStart(4, '0')}`,
            enrolmentDate: '2024-07-01',
            currentEmployeeBalance: String(empBal),
            currentEmployerBalance: String(compBal),
            currentInterestBalance: String(intBal),
            totalPfBalance: String(total),
            status: 'ACTIVE',
          })
          .returning();

        // Add ledger record
        await db.insert(providentFundLedgers).values({
          enrolmentId: enr.id,
          employeeId: emp.id,
          transactionDate: '2026-10-31',
          transactionType: 'MONTHLY_CONTRIBUTION',
          salaryMonth: '2026-10',
          employeeContribution: '6664.00',
          employerContribution: '6664.00',
          interestAmount: '0.00',
          withdrawalAmount: '0.00',
          balanceAfterTransaction: String(total),
          remarks: 'October 2026 Payroll Matching Contribution (8.33% Basic)',
          referenceNumber: `PR-OCT26-PF-${emp.employeeId}`,
        });
      }
    }

    // 7. Seed Gratuity Calculations for first 4 employees
    const existingGratuity = await db.select().from(gratuityCalculations);
    if (existingGratuity.length === 0) {
      for (let i = 0; i < Math.min(4, emps.length); i++) {
        const emp = emps[i];
        const basic = 65000 + i * 15000;
        const years = 2.5 + i * 1.2;
        const estAmount = Math.round(basic * years);

        await db.insert(gratuityCalculations).values({
          employeeId: emp.id,
          calculationType: 'PERIODIC_LIABILITY_ESTIMATE',
          joiningDate: emp.joiningDate,
          calculationDate: '2026-11-01',
          completedYears: String(years),
          lastDrawnBasicSalary: String(basic),
          dailyWageRate: String(Math.round((basic / 30) * 100) / 100),
          formulaApplied: `${basic} PKR Basic × ${years} Completed Years (Standing Orders Act 1968)`,
          estimatedGratuityAmount: String(estAmount),
          approvedGratuityAmount: null,
          status: 'ACCRUED_LIABILITY',
          remarks: 'Fiscal Year 2026 Periodic Defined Benefit Liability Provision',
        });
      }
    }

    // 8. Seed Sample Claims
    const existingClaims = await db.select().from(benefitClaims);
    if (existingClaims.length === 0 && emps.length >= 2) {
      await db.insert(benefitClaims).values({
        employeeId: emps[0].id,
        claimReference: 'CLM-2026-0001',
        categoryCode: 'MEDICAL',
        claimDate: '2026-10-24',
        claimedAmount: '14500.00',
        approvedAmount: '14500.00',
        rejectedAmount: '0.00',
        patientOrBeneficiaryName: `${emps[0].firstName} (Self)`,
        expenseDate: '2026-10-22',
        expenseDescription: 'Seasonal influenza consultation, chest X-Ray and prescribed antibiotics from Chughtai Lab',
        receiptNumbers: 'REC-CHUG-88291, REC-PHARM-1102',
        paymentMethod: 'PAYROLL_REIMBURSEMENT',
        status: 'APPROVED',
        remarks: 'Original receipts verified and approved as per Executive OPD Policy',
      });

      await db.insert(benefitClaims).values({
        employeeId: emps[1].id,
        claimReference: 'CLM-2026-0002',
        categoryCode: 'TRAVEL_ALLOWANCE',
        claimDate: '2026-11-01',
        claimedAmount: '8200.00',
        approvedAmount: '0.00',
        rejectedAmount: '0.00',
        patientOrBeneficiaryName: `${emps[1].firstName}`,
        expenseDate: '2026-10-30',
        expenseDescription: 'Raw material quality audit trip to Sundar Industrial Estate polymer suppliers',
        receiptNumbers: 'FUEL-SLIP-7718, TOLL-8829',
        paymentMethod: 'PAYROLL_REIMBURSEMENT',
        status: 'SUBMITTED',
        remarks: 'Pending departmental manager verification',
      });
    }

    return res.json({ message: 'Phase 20 HR Finance & Benefits demo records successfully seeded.' });
  } catch (error: any) {
    console.error('Error seeding demo benefits:', error);
    return res.status(500).json({ error: error.message });
  }
});
