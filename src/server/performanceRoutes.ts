import { Router } from 'express';
import { db } from '../db/index.ts';
import {
  performanceCycles,
  kpiKraLibrary,
  employeePerformanceKras,
  performanceGoals,
  competencyLibrary,
  ratingScales,
  ratingScaleBands,
  performanceTemplates,
  performanceTemplateSections,
  performanceReviews,
  performanceReviewItems,
  performanceCalibrations,
  performanceImprovementPlans,
  pipMilestones,
  performanceIncrementRecommendations,
  performancePromotionRecommendations,
  performanceSettings,
  performanceIncrementSlabs,
  employees,
  companies,
  departments,
  jobPositions,
  designations,
  grades,
  salaryRevisions,
  employeeMovementRequests,
  employeeCompensation,
  users,
} from '../db/schema.ts';
import { eq, and, desc, asc, sql, inArray, or, ilike } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';

export const performanceRouter = Router();

// ==========================================
// 1. DASHBOARD & STATS
// ==========================================
performanceRouter.get('/dashboard/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cycleCompCondition = companyId ? eq(performanceCycles.companyId, companyId) : undefined;
    const reviewCompCondition = companyId ? eq(performanceReviews.companyId, companyId) : undefined;

    const [cyclesCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(performanceCycles)
      .where(cycleCompCondition);

    const [reviewsCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(performanceReviews)
      .where(reviewCompCondition);

    const [completedReviews] = await db
      .select({ count: sql<number>`count(*)` })
      .from(performanceReviews)
      .where(
        reviewCompCondition
          ? and(reviewCompCondition, inArray(performanceReviews.status, ['APPROVED', 'FINALIZED']))
          : inArray(performanceReviews.status, ['APPROVED', 'FINALIZED'])
      );

    const [avgScoreResult] = await db
      .select({ avg: sql<string>`coalesce(avg(${performanceReviews.calculatedFinalScore}), 0)` })
      .from(performanceReviews)
      .where(reviewCompCondition);

    const [pipCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(performanceImprovementPlans)
      .where(companyId ? eq(performanceImprovementPlans.companyId, companyId) : undefined);

    const [incrementsCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(performanceIncrementRecommendations)
      .where(companyId ? eq(performanceIncrementRecommendations.companyId, companyId) : undefined);

    // Distribution breakdown
    const distribution = await db
      .select({
        finalRating: performanceReviews.finalRating,
        count: sql<number>`count(*)`,
      })
      .from(performanceReviews)
      .where(reviewCompCondition)
      .groupBy(performanceReviews.finalRating);

    // Active cycles
    const recentCycles = await db
      .select()
      .from(performanceCycles)
      .where(cycleCompCondition)
      .orderBy(desc(performanceCycles.createdAt))
      .limit(5);

    res.json({
      totalCycles: Number(cyclesCount?.count || 0),
      totalReviews: Number(reviewsCount?.count || 0),
      completedReviews: Number(completedReviews?.count || 0),
      averageScore: Number(Number(avgScoreResult?.avg || 0).toFixed(1)),
      activePips: Number(pipCount?.count || 0),
      incrementRecommendations: Number(incrementsCount?.count || 0),
      distribution: distribution.map(d => ({
        rating: d.finalRating || 'Unrated',
        count: Number(d.count),
      })),
      recentCycles,
    });
  } catch (error: any) {
    console.error('Error fetching performance stats:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch performance stats' });
  }
});

// ==========================================
// 2. PERFORMANCE CYCLES
// ==========================================
performanceRouter.get('/cycles', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(performanceCycles.companyId, companyId) : undefined;

    const data = await db
      .select({
        id: performanceCycles.id,
        companyId: performanceCycles.companyId,
        cycleCode: performanceCycles.cycleCode,
        cycleName: performanceCycles.cycleName,
        cycleType: performanceCycles.cycleType,
        startDate: performanceCycles.startDate,
        endDate: performanceCycles.endDate,
        goalSettingStart: performanceCycles.goalSettingStart,
        goalSettingEnd: performanceCycles.goalSettingEnd,
        selfAppraisalStart: performanceCycles.selfAppraisalStart,
        selfAppraisalEnd: performanceCycles.selfAppraisalEnd,
        supervisorAppraisalStart: performanceCycles.supervisorAppraisalStart,
        supervisorAppraisalEnd: performanceCycles.supervisorAppraisalEnd,
        hodReviewStart: performanceCycles.hodReviewStart,
        hodReviewEnd: performanceCycles.hodReviewEnd,
        finalReviewDate: performanceCycles.finalReviewDate,
        status: performanceCycles.status,
        description: performanceCycles.description,
        createdAt: performanceCycles.createdAt,
      })
      .from(performanceCycles)
      .where(condition)
      .orderBy(desc(performanceCycles.startDate));

    res.json(data);
  } catch (error: any) {
    console.error('Error fetching performance cycles:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/cycles', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      cycleCode,
      cycleName,
      cycleType = 'ANNUAL',
      locationId,
      departmentId,
      employeeCategoryId,
      gradeId,
      startDate,
      endDate,
      goalSettingStart,
      goalSettingEnd,
      selfAppraisalStart,
      selfAppraisalEnd,
      supervisorAppraisalStart,
      supervisorAppraisalEnd,
      hodReviewStart,
      hodReviewEnd,
      finalReviewDate,
      status = 'DRAFT',
      description,
    } = req.body;

    if (!companyId || !cycleCode || !cycleName || !startDate || !endDate) {
      return res.status(400).json({ error: 'Company, Cycle Code, Cycle Name, Start Date and End Date are required' });
    }

    const [inserted] = await db
      .insert(performanceCycles)
      .values({
        companyId,
        cycleCode,
        cycleName,
        cycleType,
        locationId: locationId || null,
        departmentId: departmentId || null,
        employeeCategoryId: employeeCategoryId || null,
        gradeId: gradeId || null,
        startDate,
        endDate,
        goalSettingStart: goalSettingStart || null,
        goalSettingEnd: goalSettingEnd || null,
        selfAppraisalStart: selfAppraisalStart || null,
        selfAppraisalEnd: selfAppraisalEnd || null,
        supervisorAppraisalStart: supervisorAppraisalStart || null,
        supervisorAppraisalEnd: supervisorAppraisalEnd || null,
        hodReviewStart: hodReviewStart || null,
        hodReviewEnd: hodReviewEnd || null,
        finalReviewDate: finalReviewDate || null,
        status,
        description: description || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_cycles',
      recordId: inserted.id,
      newState: { cycleCode, cycleName },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating performance cycle:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/cycles/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(performanceCycles)
      .set(updateData)
      .where(eq(performanceCycles.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_cycles',
      recordId: id,
      newState: updateData,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating cycle:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.delete('/cycles/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(performanceCycles).where(eq(performanceCycles.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'PERFORMANCE',
      tableName: 'performance_cycles',
      recordId: id,
    });
    res.json({ message: 'Performance cycle deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting cycle:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 3. KPI / KRA MASTER LIBRARY
// ==========================================
performanceRouter.get('/kpi-library', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(kpiKraLibrary.companyId, companyId) : undefined;

    const items = await db
      .select({
        id: kpiKraLibrary.id,
        companyId: kpiKraLibrary.companyId,
        code: kpiKraLibrary.code,
        kraCategory: kpiKraLibrary.kraCategory,
        kpiName: kpiKraLibrary.kpiName,
        description: kpiKraLibrary.description,
        measurementMethod: kpiKraLibrary.measurementMethod,
        unitOfMeasurement: kpiKraLibrary.unitOfMeasurement,
        formulaRule: kpiKraLibrary.formulaRule,
        baseline: kpiKraLibrary.baseline,
        targetType: kpiKraLibrary.targetType,
        direction: kpiKraLibrary.direction,
        dataSource: kpiKraLibrary.dataSource,
        departmentId: kpiKraLibrary.departmentId,
        departmentName: departments.departmentName,
        isActive: kpiKraLibrary.isActive,
        effectiveFrom: kpiKraLibrary.effectiveFrom,
        effectiveTo: kpiKraLibrary.effectiveTo,
      })
      .from(kpiKraLibrary)
      .leftJoin(departments, eq(kpiKraLibrary.departmentId, departments.id))
      .where(condition)
      .orderBy(kpiKraLibrary.code);

    res.json(items);
  } catch (error: any) {
    console.error('Error fetching KPI library:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/kpi-library', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      code,
      kraCategory,
      kpiName,
      description,
      measurementMethod = 'PERCENTAGE',
      unitOfMeasurement = '%',
      formulaRule,
      baseline = '0.00',
      direction = 'HIGHER_IS_BETTER',
      dataSource = 'MANUAL_ENTRY',
      departmentId,
      isActive = true,
    } = req.body;

    if (!companyId || !code || !kraCategory || !kpiName) {
      return res.status(400).json({ error: 'Company, Code, KRA Category, and KPI Name are required' });
    }

    const [inserted] = await db
      .insert(kpiKraLibrary)
      .values({
        companyId,
        code,
        kraCategory,
        kpiName,
        description: description || null,
        measurementMethod,
        unitOfMeasurement,
        formulaRule: formulaRule || null,
        baseline: String(baseline),
        direction,
        dataSource,
        departmentId: departmentId || null,
        isActive: Boolean(isActive),
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'kpi_kra_library',
      recordId: inserted.id,
      newState: { code, kpiName },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating KPI:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/kpi-library/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(kpiKraLibrary)
      .set(updateData)
      .where(eq(kpiKraLibrary.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'kpi_kra_library',
      recordId: id,
      newState: updateData,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating KPI:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.delete('/kpi-library/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(kpiKraLibrary).where(eq(kpiKraLibrary.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'PERFORMANCE',
      tableName: 'kpi_kra_library',
      recordId: id,
    });
    res.json({ message: 'KPI library item deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting KPI:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 4. EMPLOYEE PERFORMANCE KRAs
// ==========================================
performanceRouter.get('/employee-kras', async (req: AuthRequest, res) => {
  try {
    const cycleId = req.query.cycleId as string;
    const employeeId = req.query.employeeId as string;

    const conditions = [];
    if (cycleId) conditions.push(eq(employeePerformanceKras.performanceCycleId, cycleId));
    if (employeeId) conditions.push(eq(employeePerformanceKras.employeeId, employeeId));

    const finalCondition = conditions.length > 0 ? and(...conditions) : undefined;

    const kras = await db
      .select({
        id: employeePerformanceKras.id,
        employeeId: employeePerformanceKras.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        performanceCycleId: employeePerformanceKras.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        kpiId: employeePerformanceKras.kpiId,
        kraCategory: employeePerformanceKras.kraCategory,
        kpiName: employeePerformanceKras.kpiName,
        weightage: employeePerformanceKras.weightage,
        target: employeePerformanceKras.target,
        unit: employeePerformanceKras.unit,
        baseline: employeePerformanceKras.baseline,
        actualAchievement: employeePerformanceKras.actualAchievement,
        achievementPercentage: employeePerformanceKras.achievementPercentage,
        dueDate: employeePerformanceKras.dueDate,
        dataSource: employeePerformanceKras.dataSource,
        employeeRemarks: employeePerformanceKras.employeeRemarks,
        managerRemarks: employeePerformanceKras.managerRemarks,
        status: employeePerformanceKras.status,
      })
      .from(employeePerformanceKras)
      .innerJoin(employees, eq(employeePerformanceKras.employeeId, employees.id))
      .leftJoin(performanceCycles, eq(employeePerformanceKras.performanceCycleId, performanceCycles.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(finalCondition)
      .orderBy(employees.employeeId, employeePerformanceKras.kraCategory);

    res.json(kras);
  } catch (error: any) {
    console.error('Error fetching employee KRAs:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/employee-kras', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      performanceCycleId,
      kpiId,
      kraCategory,
      kpiName,
      weightage = '20.00',
      target = '100.00',
      unit = '%',
      baseline = '0.00',
      actualAchievement = '0.00',
      achievementPercentage = '0.00',
      dueDate,
      employeeRemarks,
      managerRemarks,
      status = 'ASSIGNED',
    } = req.body;

    if (!employeeId || !performanceCycleId || !kpiId) {
      return res.status(400).json({ error: 'Employee, Cycle, and KPI ID are required' });
    }

    const [inserted] = await db
      .insert(employeePerformanceKras)
      .values({
        employeeId,
        performanceCycleId,
        kpiId,
        kraCategory: kraCategory || 'General',
        kpiName: kpiName || 'Target KRA',
        weightage: String(weightage),
        target: String(target),
        unit,
        baseline: String(baseline),
        actualAchievement: String(actualAchievement),
        achievementPercentage: String(achievementPercentage),
        dueDate: dueDate || null,
        employeeRemarks: employeeRemarks || null,
        managerRemarks: managerRemarks || null,
        status,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'employee_performance_kras',
      recordId: inserted.id,
      newState: { employeeId, kpiId },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error assigning employee KRA:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/employee-kras/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    if (updateData.target && updateData.actualAchievement && Number(updateData.target) > 0) {
      const pct = (Number(updateData.actualAchievement) / Number(updateData.target)) * 100;
      updateData.achievementPercentage = String(Number(pct.toFixed(2)));
    }

    const [updated] = await db
      .update(employeePerformanceKras)
      .set(updateData)
      .where(eq(employeePerformanceKras.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'employee_performance_kras',
      recordId: id,
      newState: updateData,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating employee KRA:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.delete('/employee-kras/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(employeePerformanceKras).where(eq(employeePerformanceKras.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'PERFORMANCE',
      tableName: 'employee_performance_kras',
      recordId: id,
    });
    res.json({ message: 'Employee KRA deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting employee KRA:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 5. PERFORMANCE GOALS & OKRs
// ==========================================
performanceRouter.get('/goals', async (req: AuthRequest, res) => {
  try {
    const cycleId = req.query.cycleId as string;
    const employeeId = req.query.employeeId as string;

    const conditions = [];
    if (cycleId) conditions.push(eq(performanceGoals.performanceCycleId, cycleId));
    if (employeeId) conditions.push(eq(performanceGoals.employeeId, employeeId));

    const finalCondition = conditions.length > 0 ? and(...conditions) : undefined;

    const goals = await db
      .select({
        id: performanceGoals.id,
        employeeId: performanceGoals.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        departmentName: departments.departmentName,
        performanceCycleId: performanceGoals.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        goalCategory: performanceGoals.goalCategory,
        goalTitle: performanceGoals.goalTitle,
        objective: performanceGoals.objective,
        targetMetric: performanceGoals.targetMetric,
        weight: performanceGoals.weight,
        startDate: performanceGoals.startDate,
        dueDate: performanceGoals.dueDate,
        priority: performanceGoals.priority,
        status: performanceGoals.status,
        achievementPercentage: performanceGoals.achievementPercentage,
        evidenceUrl: performanceGoals.evidenceUrl,
        employeeComments: performanceGoals.employeeComments,
        managerComments: performanceGoals.managerComments,
      })
      .from(performanceGoals)
      .innerJoin(employees, eq(performanceGoals.employeeId, employees.id))
      .leftJoin(performanceCycles, eq(performanceGoals.performanceCycleId, performanceCycles.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(finalCondition)
      .orderBy(desc(performanceGoals.priority), performanceGoals.dueDate);

    res.json(goals);
  } catch (error: any) {
    console.error('Error fetching goals:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/goals', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      performanceCycleId,
      goalCategory,
      goalTitle,
      objective,
      targetMetric,
      weight = '20.00',
      startDate,
      dueDate,
      priority = 'MEDIUM',
      status = 'DRAFT',
      achievementPercentage = '0.00',
      evidenceUrl,
      employeeComments,
      managerComments,
    } = req.body;

    if (!employeeId || !performanceCycleId || !goalCategory || !goalTitle) {
      return res.status(400).json({ error: 'Employee, Cycle, Category, and Title are required' });
    }

    const [inserted] = await db
      .insert(performanceGoals)
      .values({
        employeeId,
        performanceCycleId,
        goalCategory,
        goalTitle,
        objective: objective || null,
        targetMetric: targetMetric || null,
        weight: String(weight),
        startDate: startDate || null,
        dueDate: dueDate || null,
        priority,
        status,
        achievementPercentage: String(achievementPercentage),
        evidenceUrl: evidenceUrl || null,
        employeeComments: employeeComments || null,
        managerComments: managerComments || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_goals',
      recordId: inserted.id,
      newState: { employeeId, goalTitle },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating goal:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/goals/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(performanceGoals)
      .set(updateData)
      .where(eq(performanceGoals.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_goals',
      recordId: id,
      newState: updateData,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating goal:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.delete('/goals/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(performanceGoals).where(eq(performanceGoals.id, id));
    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'PERFORMANCE',
      tableName: 'performance_goals',
      recordId: id,
    });
    res.json({ message: 'Performance goal deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting goal:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. COMPETENCY LIBRARY & RATING SCALES
// ==========================================
performanceRouter.get('/competencies', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(competencyLibrary.companyId, companyId) : undefined;

    const data = await db
      .select()
      .from(competencyLibrary)
      .where(condition)
      .orderBy(competencyLibrary.category, competencyLibrary.competencyName);

    res.json(data);
  } catch (error: any) {
    console.error('Error fetching competencies:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/competencies', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      competencyCode,
      competencyName,
      category = 'CORE',
      description,
      applicableGradeId,
      applicableCategoryId,
      isActive = true,
    } = req.body;

    if (!companyId || !competencyCode || !competencyName) {
      return res.status(400).json({ error: 'Company, Code, and Name are required' });
    }

    const [inserted] = await db
      .insert(competencyLibrary)
      .values({
        companyId,
        competencyCode,
        competencyName,
        category,
        description: description || null,
        applicableGradeId: applicableGradeId || null,
        applicableCategoryId: applicableCategoryId || null,
        isActive: Boolean(isActive),
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'competency_library',
      recordId: inserted.id,
      newState: { competencyCode, competencyName },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating competency:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.get('/rating-scales', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(ratingScales.companyId, companyId) : undefined;

    const scales = await db
      .select()
      .from(ratingScales)
      .where(condition)
      .orderBy(ratingScales.scaleCode);

    const scaleIds = scales.map(s => s.id);
    let bands: any[] = [];
    if (scaleIds.length > 0) {
      bands = await db
        .select()
        .from(ratingScaleBands)
        .where(inArray(ratingScaleBands.ratingScaleId, scaleIds))
        .orderBy(ratingScaleBands.ratingScaleId, ratingScaleBands.sortOrder);
    }

    const result = scales.map(s => ({
      ...s,
      bands: bands.filter(b => b.ratingScaleId === s.id),
    }));

    res.json(result);
  } catch (error: any) {
    console.error('Error fetching rating scales:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/rating-scales', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      scaleCode,
      scaleName,
      scaleType = '5_POINT',
      description,
      bands = [],
    } = req.body;

    if (!companyId || !scaleCode || !scaleName) {
      return res.status(400).json({ error: 'Company, Code, and Name are required' });
    }

    const [scale] = await db
      .insert(ratingScales)
      .values({
        companyId,
        scaleCode,
        scaleName,
        scaleType,
        description: description || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    if (Array.isArray(bands) && bands.length > 0) {
      await db.insert(ratingScaleBands).values(
        bands.map((b: any, idx: number) => ({
          ratingScaleId: scale.id,
          ratingLevel: String(b.ratingLevel || idx + 1),
          ratingLabel: b.ratingLabel,
          minScore: String(b.minScore),
          maxScore: String(b.maxScore),
          description: b.description || null,
          colorCode: b.colorCode || '#10B981',
          sortOrder: b.sortOrder || idx + 1,
        }))
      );
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'rating_scales',
      recordId: scale.id,
      newState: { scaleCode, scaleName },
    });

    res.status(201).json(scale);
  } catch (error: any) {
    console.error('Error creating rating scale:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 7. PERFORMANCE TEMPLATES
// ==========================================
performanceRouter.get('/templates', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(performanceTemplates.companyId, companyId) : undefined;

    const templates = await db
      .select()
      .from(performanceTemplates)
      .where(condition)
      .orderBy(performanceTemplates.templateCode);

    const templateIds = templates.map(t => t.id);
    let sections: any[] = [];
    if (templateIds.length > 0) {
      sections = await db
        .select()
        .from(performanceTemplateSections)
        .where(inArray(performanceTemplateSections.templateId, templateIds))
        .orderBy(performanceTemplateSections.templateId, performanceTemplateSections.sortOrder);
    }

    const result = templates.map(t => ({
      ...t,
      sections: sections.filter(s => s.templateId === t.id),
    }));

    res.json(result);
  } catch (error: any) {
    console.error('Error fetching templates:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/templates', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      templateCode,
      templateName,
      description,
      gradeId,
      departmentId,
      ratingScaleId,
      kraWeight = '50.00',
      goalsWeight = '25.00',
      competenciesWeight = '25.00',
      attendanceWeight = '0.00',
      sections = [],
    } = req.body;

    if (!companyId || !templateCode || !templateName) {
      return res.status(400).json({ error: 'Company, Code, and Template Name are required' });
    }

    const [tpl] = await db
      .insert(performanceTemplates)
      .values({
        companyId,
        templateCode,
        templateName,
        description: description || null,
        gradeId: gradeId || null,
        departmentId: departmentId || null,
        ratingScaleId: ratingScaleId || null,
        kraWeight: String(kraWeight),
        goalsWeight: String(goalsWeight),
        competenciesWeight: String(competenciesWeight),
        attendanceWeight: String(attendanceWeight),
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    if (Array.isArray(sections) && sections.length > 0) {
      await db.insert(performanceTemplateSections).values(
        sections.map((s: any, idx: number) => ({
          templateId: tpl.id,
          sectionKey: s.sectionKey || `SECTION_${idx + 1}`,
          sectionTitle: s.sectionTitle,
          weight: String(s.weight || 25),
          sortOrder: s.sortOrder || idx + 1,
          description: s.description || null,
        }))
      );
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_templates',
      recordId: tpl.id,
      newState: { templateCode, templateName },
    });

    res.status(201).json(tpl);
  } catch (error: any) {
    console.error('Error creating template:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/templates/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      templateCode,
      templateName,
      description,
      gradeId,
      departmentId,
      ratingScaleId,
      kraWeight,
      goalsWeight,
      competenciesWeight,
      attendanceWeight,
      isActive,
      sections,
    } = req.body;

    const [existing] = await db
      .select()
      .from(performanceTemplates)
      .where(eq(performanceTemplates.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const [updated] = await db
      .update(performanceTemplates)
      .set({
        templateCode: templateCode || existing.templateCode,
        templateName: templateName || existing.templateName,
        description: description !== undefined ? description : existing.description,
        gradeId: gradeId !== undefined ? gradeId : existing.gradeId,
        departmentId: departmentId !== undefined ? departmentId : existing.departmentId,
        ratingScaleId: ratingScaleId !== undefined ? ratingScaleId : existing.ratingScaleId,
        kraWeight: kraWeight !== undefined ? String(kraWeight) : existing.kraWeight,
        goalsWeight: goalsWeight !== undefined ? String(goalsWeight) : existing.goalsWeight,
        competenciesWeight: competenciesWeight !== undefined ? String(competenciesWeight) : existing.competenciesWeight,
        attendanceWeight: attendanceWeight !== undefined ? String(attendanceWeight) : existing.attendanceWeight,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(performanceTemplates.id, id))
      .returning();

    if (Array.isArray(sections) && sections.length > 0) {
      await db.delete(performanceTemplateSections).where(eq(performanceTemplateSections.templateId, id));
      await db.insert(performanceTemplateSections).values(
        sections.map((s: any, idx: number) => ({
          templateId: id,
          sectionKey: s.sectionKey || `SECTION_${idx + 1}`,
          sectionTitle: s.sectionTitle,
          weight: String(s.weight || 25),
          sortOrder: s.sortOrder || idx + 1,
          description: s.description || null,
        }))
      );
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_templates',
      recordId: id,
      newState: { templateCode, templateName },
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating template:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.delete('/templates/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(performanceTemplateSections).where(eq(performanceTemplateSections.templateId, id));
    await db.delete(performanceTemplates).where(eq(performanceTemplates.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'PERFORMANCE',
      tableName: 'performance_templates',
      recordId: id,
    });

    res.json({ message: 'Template deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting template:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 8. PERFORMANCE REVIEWS & EVALUATIONS
// ==========================================
performanceRouter.get('/reviews', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const cycleId = req.query.cycleId as string;
    const employeeId = req.query.employeeId as string;

    const conditions = [];
    if (companyId) conditions.push(eq(performanceReviews.companyId, companyId));
    if (cycleId) conditions.push(eq(performanceReviews.performanceCycleId, cycleId));
    if (employeeId) conditions.push(eq(performanceReviews.employeeId, employeeId));

    const finalCondition = conditions.length > 0 ? and(...conditions) : undefined;

    const reviews = await db
      .select({
        id: performanceReviews.id,
        companyId: performanceReviews.companyId,
        performanceCycleId: performanceReviews.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        employeeId: performanceReviews.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        templateId: performanceReviews.templateId,
        supervisorEmployeeId: performanceReviews.supervisorEmployeeId,
        selfScore: performanceReviews.selfScore,
        selfSubmittedAt: performanceReviews.selfSubmittedAt,
        supervisorScore: performanceReviews.supervisorScore,
        supervisorSubmittedAt: performanceReviews.supervisorSubmittedAt,
        hodScore: performanceReviews.hodScore,
        hodReviewedAt: performanceReviews.hodReviewedAt,
        calculatedFinalScore: performanceReviews.calculatedFinalScore,
        calibratedFinalScore: performanceReviews.calibratedFinalScore,
        finalRating: performanceReviews.finalRating,
        strengths: performanceReviews.strengths,
        areasForImprovement: performanceReviews.areasForImprovement,
        developmentNeeds: performanceReviews.developmentNeeds,
        employeeComments: performanceReviews.employeeComments,
        supervisorComments: performanceReviews.supervisorComments,
        hodComments: performanceReviews.hodComments,
        status: performanceReviews.status,
        finalizedAt: performanceReviews.finalizedAt,
      })
      .from(performanceReviews)
      .innerJoin(employees, eq(performanceReviews.employeeId, employees.id))
      .leftJoin(performanceCycles, eq(performanceReviews.performanceCycleId, performanceCycles.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(finalCondition)
      .orderBy(desc(performanceReviews.calculatedFinalScore));

    res.json(reviews);
  } catch (error: any) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/reviews', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      performanceCycleId,
      employeeId,
      templateId,
      supervisorEmployeeId,
      hodEmployeeId,
      status = 'SELF_APPRAISAL',
    } = req.body;

    if (!companyId || !performanceCycleId || !employeeId) {
      return res.status(400).json({ error: 'Company, Cycle, and Employee are required' });
    }

    const [inserted] = await db
      .insert(performanceReviews)
      .values({
        companyId,
        performanceCycleId,
        employeeId,
        templateId: templateId || null,
        supervisorEmployeeId: supervisorEmployeeId || null,
        hodEmployeeId: hodEmployeeId || null,
        status,
        calculatedFinalScore: '0.00',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_reviews',
      recordId: inserted.id,
      newState: { employeeId, performanceCycleId },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating review:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/reviews/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    if (updateData.calculatedFinalScore !== undefined) {
      const score = Number(updateData.calculatedFinalScore);
      let rating = 'Meets Expectations';
      if (score >= 90) rating = 'Outstanding';
      else if (score >= 80) rating = 'Exceeds Expectations';
      else if (score >= 65) rating = 'Meets Expectations';
      else if (score >= 50) rating = 'Needs Improvement';
      else rating = 'Unsatisfactory';
      updateData.finalRating = rating;
    }

    const [updated] = await db
      .update(performanceReviews)
      .set(updateData)
      .where(eq(performanceReviews.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_reviews',
      recordId: id,
      newState: updateData,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating review:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get itemized review scorecard items (or auto-pull from assigned employee KRAs)
performanceRouter.get('/reviews/:id/items', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const [review] = await db
      .select()
      .from(performanceReviews)
      .where(eq(performanceReviews.id, id));

    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    let items = await db
      .select()
      .from(performanceReviewItems)
      .where(eq(performanceReviewItems.reviewId, id));

    // If no review items saved yet, pull from employeePerformanceKras
    if (items.length === 0) {
      const kras = await db
        .select()
        .from(employeePerformanceKras)
        .where(
          and(
            eq(employeePerformanceKras.employeeId, review.employeeId),
            eq(employeePerformanceKras.performanceCycleId, review.performanceCycleId)
          )
        );

      items = kras.map((k) => {
        const target = Number(k.target || 0);
        const actual = Number(k.actualAchievement || 0);
        const achPct = target > 0 ? (actual / target) * 100 : 0;
        const weight = Number(k.weightage || 0);
        const weightedScore = (achPct * weight) / 100;

        return {
          id: k.id,
          reviewId: id,
          itemType: 'KRA',
          referenceId: k.id,
          title: k.kpiName,
          weight: String(weight.toFixed(2)),
          targetValue: String(target.toFixed(2)),
          actualValue: String(actual.toFixed(2)),
          selfRating: String(achPct.toFixed(2)),
          supervisorRating: String(achPct.toFixed(2)),
          hodRating: String(achPct.toFixed(2)),
          weightedScore: String(weightedScore.toFixed(2)),
          comments: k.managerRemarks || k.employeeRemarks || null,
          unit: k.unit || '%',
          kraCategory: k.kraCategory || 'General',
        };
      }) as any;
    }

    res.json(items);
  } catch (error: any) {
    console.error('Error fetching review items:', error);
    res.status(500).json({ error: error.message });
  }
});

// Stage advancement routes
performanceRouter.post('/reviews/:id/advance-stage', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { nextStatus, score, comments, fieldType, items } = req.body;

    let computedFinalScore = Number(score || 0);

    // If itemized KRA scorecard items were evaluated, process them and calculate exact weighted score
    if (Array.isArray(items) && items.length > 0) {
      let totalWeighted = 0;

      for (const item of items) {
        const target = Number(item.targetValue || 0);
        const actual = Number(item.actualValue || 0);
        const weight = Number(item.weight || 0);
        const achPct = target > 0 ? Math.min(120, (actual / target) * 100) : 0;
        const weightedScore = (achPct * weight) / 100;
        totalWeighted += weightedScore;

        // Check if item exists in review items
        const existingItems = await db
          .select()
          .from(performanceReviewItems)
          .where(
            and(
              eq(performanceReviewItems.reviewId, id),
              item.referenceId ? eq(performanceReviewItems.referenceId, item.referenceId) : undefined
            )
          );

        if (existingItems.length > 0) {
          await db
            .update(performanceReviewItems)
            .set({
              actualValue: String(actual.toFixed(2)),
              weightedScore: String(weightedScore.toFixed(2)),
              supervisorRating: fieldType === 'supervisor' ? String(achPct.toFixed(2)) : existingItems[0].supervisorRating,
              selfRating: fieldType === 'self' ? String(achPct.toFixed(2)) : existingItems[0].selfRating,
              hodRating: fieldType === 'hod' ? String(achPct.toFixed(2)) : existingItems[0].hodRating,
              comments: item.comments || null,
            })
            .where(eq(performanceReviewItems.id, existingItems[0].id));
        } else {
          await db.insert(performanceReviewItems).values({
            reviewId: id,
            itemType: item.itemType || 'KRA',
            referenceId: item.referenceId || null,
            title: item.title || 'KRA',
            weight: String(weight.toFixed(2)),
            targetValue: String(target.toFixed(2)),
            actualValue: String(actual.toFixed(2)),
            selfRating: fieldType === 'self' ? String(achPct.toFixed(2)) : null,
            supervisorRating: fieldType === 'supervisor' ? String(achPct.toFixed(2)) : null,
            hodRating: fieldType === 'hod' ? String(achPct.toFixed(2)) : null,
            weightedScore: String(weightedScore.toFixed(2)),
            comments: item.comments || null,
          });
        }

        // Synchronize actual achievement and achievement percentage to employeePerformanceKras
        if (item.referenceId) {
          await db
            .update(employeePerformanceKras)
            .set({
              actualAchievement: String(actual.toFixed(2)),
              achievementPercentage: String(achPct.toFixed(2)),
              status: 'EVALUATED',
              updatedAt: new Date(),
            })
            .where(eq(employeePerformanceKras.id, item.referenceId));
        }
      }

      computedFinalScore = Number(totalWeighted.toFixed(2));
    }

    const [currentReview] = await db
      .select()
      .from(performanceReviews)
      .where(eq(performanceReviews.id, id));

    if (!currentReview) {
      return res.status(404).json({ error: 'Review not found' });
    }

    const effectiveStatus = (nextStatus && nextStatus !== 'CURRENT') ? nextStatus : currentReview.status;
    const updateObj: any = { status: effectiveStatus, updatedAt: new Date() };

    if (fieldType === 'self') {
      updateObj.selfScore = String(computedFinalScore.toFixed(2));
      updateObj.employeeComments = comments;
      updateObj.selfSubmittedAt = new Date();
    } else if (fieldType === 'supervisor') {
      updateObj.supervisorScore = String(computedFinalScore.toFixed(2));
      updateObj.supervisorComments = comments;
      updateObj.supervisorSubmittedAt = new Date();
      updateObj.calculatedFinalScore = String(computedFinalScore.toFixed(2));
      updateObj.calibratedFinalScore = String(computedFinalScore.toFixed(2));
    } else if (fieldType === 'hod') {
      updateObj.hodScore = String(computedFinalScore.toFixed(2));
      updateObj.hodComments = comments;
      updateObj.hodReviewedAt = new Date();
      updateObj.calculatedFinalScore = String(computedFinalScore.toFixed(2));
      updateObj.calibratedFinalScore = String(computedFinalScore.toFixed(2));
    } else if (fieldType === 'finalize') {
      updateObj.finalizedAt = new Date();
      updateObj.finalizedBy = req.dbUser?.id || null;
    }

    if (updateObj.calculatedFinalScore !== undefined) {
      const num = Number(updateObj.calculatedFinalScore);
      if (num >= 90) updateObj.finalRating = 'Outstanding';
      else if (num >= 80) updateObj.finalRating = 'Exceeds Expectations';
      else if (num >= 65) updateObj.finalRating = 'Meets Expectations';
      else if (num >= 50) updateObj.finalRating = 'Needs Improvement';
      else updateObj.finalRating = 'Unsatisfactory';
    }

    const [updated] = await db
      .update(performanceReviews)
      .set(updateObj)
      .where(eq(performanceReviews.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_reviews',
      recordId: id,
      newState: { effectiveStatus, computedFinalScore },
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error advancing review stage:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/reviews/:id/reopen', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const targetStatus = req.body.targetStatus || 'SUPERVISOR_REVIEW';

    const [updated] = await db
      .update(performanceReviews)
      .set({
        status: targetStatus,
        finalizedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(performanceReviews.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_reviews',
      recordId: id,
      newState: { status: targetStatus, action: 'REOPEN' },
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error reopening review:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 9. 9-BOX TALENT MATRIX & CALIBRATION
// ==========================================
performanceRouter.get('/calibrations', async (req: AuthRequest, res) => {
  try {
    const cycleId = req.query.cycleId as string;
    const condition = cycleId ? eq(performanceCalibrations.performanceCycleId, cycleId) : undefined;

    const data = await db
      .select({
        id: performanceCalibrations.id,
        performanceCycleId: performanceCalibrations.performanceCycleId,
        reviewId: performanceCalibrations.reviewId,
        employeeId: performanceCalibrations.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        originalScore: performanceCalibrations.originalScore,
        originalRating: performanceCalibrations.originalRating,
        calibratedScore: performanceCalibrations.calibratedScore,
        calibratedRating: performanceCalibrations.calibratedRating,
        calibrationReason: performanceCalibrations.calibrationReason,
        calibratedAt: performanceCalibrations.calibratedAt,
      })
      .from(performanceCalibrations)
      .innerJoin(employees, eq(performanceCalibrations.employeeId, employees.id))
      .where(condition)
      .orderBy(desc(performanceCalibrations.calibratedAt));

    res.json(data);
  } catch (error: any) {
    console.error('Error fetching calibrations:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/calibrations', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      performanceCycleId,
      reviewId,
      employeeId,
      originalScore,
      originalRating,
      calibratedScore,
      calibratedRating,
      calibrationReason,
    } = req.body;

    if (!companyId || !performanceCycleId || !reviewId || !calibratedScore || !calibratedRating) {
      return res.status(400).json({ error: 'Missing required calibration parameters' });
    }

    const [inserted] = await db
      .insert(performanceCalibrations)
      .values({
        companyId,
        performanceCycleId,
        reviewId,
        employeeId,
        originalScore: String(originalScore),
        originalRating,
        calibratedScore: String(calibratedScore),
        calibratedRating,
        calibrationReason: calibrationReason || 'Bell curve forced normalization',
        calibratedBy: req.dbUser?.id || null as any,
      })
      .returning();

    // Also update review record
    await db
      .update(performanceReviews)
      .set({
        calibratedFinalScore: String(calibratedScore),
        finalRating: calibratedRating,
        status: 'CALIBRATION',
        updatedAt: new Date(),
      })
      .where(eq(performanceReviews.id, reviewId));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_calibrations',
      recordId: inserted.id,
      newState: { reviewId, calibratedScore },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error saving calibration:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 10. PERFORMANCE IMPROVEMENT PLANS (PIP)
// ==========================================
performanceRouter.get('/pip', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(performanceImprovementPlans.companyId, companyId) : undefined;

    const plans = await db
      .select({
        id: performanceImprovementPlans.id,
        pipNumber: performanceImprovementPlans.pipNumber,
        companyId: performanceImprovementPlans.companyId,
        employeeId: performanceImprovementPlans.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        departmentName: departments.departmentName,
        performanceCycleId: performanceImprovementPlans.performanceCycleId,
        reason: performanceImprovementPlans.reason,
        performanceIssue: performanceImprovementPlans.performanceIssue,
        expectedStandard: performanceImprovementPlans.expectedStandard,
        improvementObjective: performanceImprovementPlans.improvementObjective,
        actionPlan: performanceImprovementPlans.actionPlan,
        supportRequired: performanceImprovementPlans.supportRequired,
        durationWeeks: performanceImprovementPlans.durationWeeks,
        startDate: performanceImprovementPlans.startDate,
        reviewDate: performanceImprovementPlans.reviewDate,
        supervisorEmployeeId: performanceImprovementPlans.supervisorEmployeeId,
        status: performanceImprovementPlans.status,
        outcome: performanceImprovementPlans.outcome,
        employeeComments: performanceImprovementPlans.employeeComments,
        managerComments: performanceImprovementPlans.managerComments,
      })
      .from(performanceImprovementPlans)
      .innerJoin(employees, eq(performanceImprovementPlans.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(condition)
      .orderBy(desc(performanceImprovementPlans.startDate));

    // Get milestones
    const planIds = plans.map(p => p.id);
    let milestones: any[] = [];
    if (planIds.length > 0) {
      milestones = await db
        .select()
        .from(pipMilestones)
        .where(inArray(pipMilestones.pipId, planIds))
        .orderBy(pipMilestones.dueDate);
    }

    // Get latest appraisal reviews for employees in PIP to provide appraisal score context
    const empIds = plans.map(p => p.employeeId);
    let reviewsList: any[] = [];
    if (empIds.length > 0) {
      reviewsList = await db
        .select({
          employeeId: performanceReviews.employeeId,
          calculatedFinalScore: performanceReviews.calculatedFinalScore,
          calibratedFinalScore: performanceReviews.calibratedFinalScore,
          status: performanceReviews.status,
        })
        .from(performanceReviews)
        .where(
          and(
            companyId ? eq(performanceReviews.companyId, companyId) : undefined,
            inArray(performanceReviews.employeeId, empIds)
          )
        );
    }

    const reviewMap = new Map<string, any>();
    reviewsList.forEach(r => {
      if (!reviewMap.has(r.employeeId)) {
        reviewMap.set(r.employeeId, r);
      }
    });

    const result = plans.map(p => {
      const rev = reviewMap.get(p.employeeId);
      return {
        ...p,
        milestones: milestones.filter(m => m.pipId === p.id),
        appraisalScore: rev ? (rev.calibratedFinalScore || rev.calculatedFinalScore) : null,
      };
    });

    res.json(result);
  } catch (error: any) {
    console.error('Error fetching PIPs:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/performance/pip/candidates - Auto-identifies low performers from 9-Box / Appraisal scoring (< 50%)
performanceRouter.get('/pip/candidates', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    // Query reviews with score < 50 and > 0
    const lowReviews = await db
      .select({
        reviewId: performanceReviews.id,
        employeeId: performanceReviews.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        departmentName: departments.departmentName,
        calculatedFinalScore: performanceReviews.calculatedFinalScore,
        calibratedFinalScore: performanceReviews.calibratedFinalScore,
        performanceCycleId: performanceReviews.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        reviewStatus: performanceReviews.status,
      })
      .from(performanceReviews)
      .innerJoin(employees, eq(performanceReviews.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(performanceCycles, eq(performanceReviews.performanceCycleId, performanceCycles.id))
      .where(
        and(
          eq(performanceReviews.companyId, companyId),
          sql`COALESCE(${performanceReviews.calibratedFinalScore}, ${performanceReviews.calculatedFinalScore}) < 50`,
          sql`COALESCE(${performanceReviews.calibratedFinalScore}, ${performanceReviews.calculatedFinalScore}) > 0`
        )
      );

    // Get active PIPs for this company
    const activePips = await db
      .select({
        id: performanceImprovementPlans.id,
        employeeId: performanceImprovementPlans.employeeId,
        pipNumber: performanceImprovementPlans.pipNumber,
        status: performanceImprovementPlans.status,
      })
      .from(performanceImprovementPlans)
      .where(
        and(
          eq(performanceImprovementPlans.companyId, companyId),
          eq(performanceImprovementPlans.status, 'ACTIVE')
        )
      );

    const activePipMap = new Map<string, any>();
    activePips.forEach(p => activePipMap.set(p.employeeId, p));

    const candidates = lowReviews.map(r => {
      const activePip = activePipMap.get(r.employeeId);
      return {
        ...r,
        hasActivePip: Boolean(activePip),
        activePipNumber: activePip?.pipNumber || null,
        activePipId: activePip?.id || null,
      };
    });

    res.json(candidates);
  } catch (error: any) {
    console.error('Error fetching PIP candidates:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/performance/pip/auto-sync - Automatically creates structured PIPs for all un-enrolled Talent Risk employees
performanceRouter.post('/pip/auto-sync', async (req: AuthRequest, res) => {
  try {
    const { companyId, durationWeeks = 8 } = req.body;
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    // Find low reviews without an active PIP
    const lowReviews = await db
      .select({
        reviewId: performanceReviews.id,
        employeeId: performanceReviews.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        calculatedFinalScore: performanceReviews.calculatedFinalScore,
        performanceCycleId: performanceReviews.performanceCycleId,
      })
      .from(performanceReviews)
      .innerJoin(employees, eq(performanceReviews.employeeId, employees.id))
      .where(
        and(
          eq(performanceReviews.companyId, companyId),
          sql`COALESCE(${performanceReviews.calibratedFinalScore}, ${performanceReviews.calculatedFinalScore}) < 50`,
          sql`COALESCE(${performanceReviews.calibratedFinalScore}, ${performanceReviews.calculatedFinalScore}) > 0`
        )
      );

    const existingPips = await db
      .select({ employeeId: performanceImprovementPlans.employeeId })
      .from(performanceImprovementPlans)
      .where(
        and(
          eq(performanceImprovementPlans.companyId, companyId),
          eq(performanceImprovementPlans.status, 'ACTIVE')
        )
      );

    const existingEmployeeIds = new Set(existingPips.map(p => p.employeeId));
    const toCreate = lowReviews.filter(r => !existingEmployeeIds.has(r.employeeId));

    const createdPlans = [];
    const startDate = new Date().toISOString().split('T')[0];
    const reviewDate = new Date(Date.now() + durationWeeks * 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    for (const item of toCreate) {
      const pipNumber = `PIP-${Date.now().toString().slice(-6)}`;
      const score = item.calculatedFinalScore || '0';
      const [inserted] = await db
        .insert(performanceImprovementPlans)
        .values({
          pipNumber,
          companyId,
          employeeId: item.employeeId,
          performanceCycleId: item.performanceCycleId || null,
          reason: `Appraisal score deficit (${score}%) flagged in 9-Box Talent Risk grid`,
          performanceIssue: `Overall appraisal rating fell below minimum 50% benchmark (${score}%)`,
          expectedStandard: 'Attain minimum 70% passing threshold in KPI deliverables & attendance discipline',
          improvementObjective: 'Structured recovery of role velocity, core competencies, and defect elimination',
          actionPlan: 'Bi-weekly supervisor alignment meetings, paired coaching, and milestone verification',
          supportRequired: 'Supervisor mentoring and on-the-job training assistance',
          durationWeeks: Number(durationWeeks),
          startDate,
          reviewDate,
          status: 'ACTIVE',
          createdBy: req.dbUser?.id || null,
        })
        .returning();

      await db.insert(pipMilestones).values([
        {
          pipId: inserted.id,
          milestoneTitle: 'Week 2 Core Alignment & Action Plan Briefing',
          dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          expectedOutcome: 'Understanding of defect areas and commitment to weekly targets',
          status: 'PENDING',
        },
        {
          pipId: inserted.id,
          milestoneTitle: 'Week 4 Mid-Term Velocity & Quality Audit',
          dueDate: new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          expectedOutcome: 'Measurable reduction in defects and meeting sprint benchmarks',
          status: 'PENDING',
        },
        {
          pipId: inserted.id,
          milestoneTitle: `Week ${durationWeeks} Final PIP Evaluation & Formal Review`,
          dueDate: reviewDate,
          expectedOutcome: 'Final comprehensive evaluation against expected standards',
          status: 'PENDING',
        },
      ]);

      createdPlans.push(inserted);
    }

    res.json({
      message: `Successfully synchronized ${createdPlans.length} low-performing employee(s) into PIP`,
      createdCount: createdPlans.length,
      plans: createdPlans,
    });
  } catch (error: any) {
    console.error('Error auto-syncing PIPs:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/pip', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      performanceCycleId,
      reason,
      performanceIssue,
      expectedStandard,
      improvementObjective,
      actionPlan,
      supportRequired,
      durationWeeks = 8,
      startDate,
      reviewDate,
      supervisorEmployeeId,
      milestones = [],
    } = req.body;

    if (!companyId || !employeeId || !reason || !actionPlan || !startDate || !reviewDate) {
      return res.status(400).json({ error: 'Company, Employee, Reason, Action Plan, and Dates are required' });
    }

    const pipNumber = `PIP-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(performanceImprovementPlans)
      .values({
        pipNumber,
        companyId,
        employeeId,
        performanceCycleId: performanceCycleId || null,
        reason,
        performanceIssue: performanceIssue || reason,
        expectedStandard: expectedStandard || 'Standard benchmarks',
        improvementObjective: improvementObjective || 'Performance recovery',
        actionPlan,
        supportRequired: supportRequired || null,
        durationWeeks: Number(durationWeeks),
        startDate,
        reviewDate,
        supervisorEmployeeId: supervisorEmployeeId || null,
        status: 'ACTIVE',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    if (Array.isArray(milestones) && milestones.length > 0) {
      await db.insert(pipMilestones).values(
        milestones.map((m: any) => ({
          pipId: inserted.id,
          milestoneTitle: m.milestoneTitle,
          dueDate: m.dueDate,
          expectedOutcome: m.expectedOutcome || null,
          status: 'PENDING',
        }))
      );
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_improvement_plans',
      recordId: inserted.id,
      newState: { pipNumber, employeeId },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating PIP:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 10.5. MERIT INCREMENT POLICY SLABS MATRIX
// ==========================================
performanceRouter.get('/increment-slabs', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    let slabs = await db
      .select()
      .from(performanceIncrementSlabs)
      .where(eq(performanceIncrementSlabs.companyId, companyId))
      .orderBy(asc(performanceIncrementSlabs.minScore));

    // Auto-seed default slabs if none exist
    if (slabs.length === 0) {
      await db.insert(performanceIncrementSlabs).values([
        {
          companyId,
          slabName: 'Below Benchmark / Unsatisfactory (PIP)',
          minScore: '0.00',
          maxScore: '50.00',
          incrementPercentage: '0.00',
          ratingLabel: 'Needs Improvement',
          allowPromotion: false,
          description: 'Score up to 50% - No merit increment; performance improvement plan triggered.',
          sortOrder: 1,
        },
        {
          companyId,
          slabName: 'Meets Expectations Tier',
          minScore: '51.00',
          maxScore: '65.00',
          incrementPercentage: '10.00',
          ratingLabel: 'Meets Expectations',
          allowPromotion: false,
          description: 'Score 51% to 65% - 10% standard merit increment.',
          sortOrder: 2,
        },
        {
          companyId,
          slabName: 'Exceeds Expectations Tier',
          minScore: '66.00',
          maxScore: '75.00',
          incrementPercentage: '15.00',
          ratingLabel: 'Exceeds Expectations',
          allowPromotion: false,
          description: 'Score 66% to 75% - 15% merit increment for strong operational results.',
          sortOrder: 3,
        },
        {
          companyId,
          slabName: 'Outstanding / High Performer Tier',
          minScore: '75.01',
          maxScore: '100.00',
          incrementPercentage: '20.00',
          ratingLabel: 'Outstanding',
          allowPromotion: true,
          description: 'Score above 75% - 20% merit increment & fast-track promotion consideration.',
          sortOrder: 4,
        },
      ]);

      slabs = await db
        .select()
        .from(performanceIncrementSlabs)
        .where(eq(performanceIncrementSlabs.companyId, companyId))
        .orderBy(asc(performanceIncrementSlabs.minScore));
    }

    res.json(slabs);
  } catch (error: any) {
    console.error('Error fetching increment slabs:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/increment-slabs', async (req: AuthRequest, res) => {
  try {
    const { companyId, slabName, minScore, maxScore, incrementPercentage, ratingLabel, allowPromotion, description, sortOrder } = req.body;
    if (!companyId || !slabName || minScore === undefined || maxScore === undefined || incrementPercentage === undefined) {
      return res.status(400).json({ error: 'Missing required slab fields' });
    }

    const [slab] = await db.insert(performanceIncrementSlabs).values({
      companyId,
      slabName,
      minScore: String(Number(minScore).toFixed(2)),
      maxScore: String(Number(maxScore).toFixed(2)),
      incrementPercentage: String(Number(incrementPercentage).toFixed(2)),
      ratingLabel: ratingLabel || 'Meets Expectations',
      allowPromotion: Boolean(allowPromotion),
      description: description || null,
      sortOrder: sortOrder || 1,
    }).returning();

    res.status(201).json(slab);
  } catch (error: any) {
    console.error('Error creating increment slab:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/increment-slabs/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { slabName, minScore, maxScore, incrementPercentage, ratingLabel, allowPromotion, description, sortOrder } = req.body;

    const [updated] = await db.update(performanceIncrementSlabs).set({
      slabName,
      minScore: minScore !== undefined ? String(Number(minScore).toFixed(2)) : undefined,
      maxScore: maxScore !== undefined ? String(Number(maxScore).toFixed(2)) : undefined,
      incrementPercentage: incrementPercentage !== undefined ? String(Number(incrementPercentage).toFixed(2)) : undefined,
      ratingLabel: ratingLabel || undefined,
      allowPromotion: allowPromotion !== undefined ? Boolean(allowPromotion) : undefined,
      description: description !== undefined ? description : undefined,
      sortOrder: sortOrder !== undefined ? sortOrder : undefined,
      updatedAt: new Date(),
    }).where(eq(performanceIncrementSlabs.id, id)).returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating increment slab:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.delete('/increment-slabs/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    await db.delete(performanceIncrementSlabs).where(eq(performanceIncrementSlabs.id, id));
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting increment slab:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 11. MERIT SALARY INCREMENTS & PROMOTION PIPELINE (CROSS-MODULE BRIDGE)
// ==========================================
performanceRouter.get('/increments', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(performanceIncrementRecommendations.companyId, companyId) : undefined;

    const data = await db
      .select({
        id: performanceIncrementRecommendations.id,
        recommendationNumber: performanceIncrementRecommendations.recommendationNumber,
        companyId: performanceIncrementRecommendations.companyId,
        performanceCycleId: performanceIncrementRecommendations.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        reviewId: performanceIncrementRecommendations.reviewId,
        employeeId: performanceIncrementRecommendations.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        departmentName: departments.departmentName,
        designationName: designations.designationName,
        currentSalary: performanceIncrementRecommendations.currentSalary,
        finalScore: performanceIncrementRecommendations.finalScore,
        finalRating: performanceIncrementRecommendations.finalRating,
        recommendedIncrementPct: performanceIncrementRecommendations.recommendedIncrementPct,
        recommendedIncrementAmount: performanceIncrementRecommendations.recommendedIncrementAmount,
        recommendedEffectiveDate: performanceIncrementRecommendations.recommendedEffectiveDate,
        reason: performanceIncrementRecommendations.reason,
        status: performanceIncrementRecommendations.status,
        payrollRevisionId: performanceIncrementRecommendations.payrollRevisionId,
      })
      .from(performanceIncrementRecommendations)
      .innerJoin(employees, eq(performanceIncrementRecommendations.employeeId, employees.id))
      .leftJoin(performanceCycles, eq(performanceIncrementRecommendations.performanceCycleId, performanceCycles.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(condition)
      .orderBy(desc(performanceIncrementRecommendations.recommendedEffectiveDate));

    res.json(data);
  } catch (error: any) {
    console.error('Error fetching increment recommendations:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/increments', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      performanceCycleId,
      reviewId,
      employeeId,
      currentSalary,
      finalScore,
      finalRating,
      recommendedIncrementPct,
      recommendedEffectiveDate,
      reason,
      managerRecommendation,
    } = req.body;

    if (!companyId || !performanceCycleId || !employeeId || !currentSalary || !recommendedIncrementPct) {
      return res.status(400).json({ error: 'Missing required increment parameters' });
    }

    const curSal = Number(currentSalary);
    const incPct = Number(recommendedIncrementPct);
    const incAmt = (curSal * incPct) / 100;
    const recommendationNumber = `REC-INC-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(performanceIncrementRecommendations)
      .values({
        recommendationNumber,
        companyId,
        performanceCycleId,
        reviewId: reviewId || null,
        employeeId,
        currentSalary: String(curSal),
        finalScore: String(finalScore || 85),
        finalRating: finalRating || 'Exceeds Expectations',
        recommendedIncrementPct: String(incPct),
        recommendedIncrementAmount: String(incAmt.toFixed(2)),
        recommendedEffectiveDate: recommendedEffectiveDate || new Date().toISOString().split('T')[0],
        reason: reason || 'Merit Annual Appraisal Increment',
        managerRecommendation: managerRecommendation || null,
        status: 'PENDING',
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_increment_recommendations',
      recordId: inserted.id,
      newState: { recommendationNumber, incAmt },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating increment recommendation:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/increments/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      recommendedIncrementPct,
      recommendedIncrementAmount,
      recommendedEffectiveDate,
      reason,
      finalRating,
      currentSalary,
    } = req.body;

    const [existing] = await db
      .select()
      .from(performanceIncrementRecommendations)
      .where(eq(performanceIncrementRecommendations.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Recommendation not found' });
    }

    const curSal = currentSalary !== undefined ? Number(currentSalary) : Number(existing.currentSalary);
    let incPct = recommendedIncrementPct !== undefined ? Number(recommendedIncrementPct) : Number(existing.recommendedIncrementPct);
    let incAmt = recommendedIncrementAmount !== undefined ? Number(recommendedIncrementAmount) : (curSal * incPct) / 100;

    const [updated] = await db
      .update(performanceIncrementRecommendations)
      .set({
        recommendedIncrementPct: String(incPct.toFixed(2)),
        recommendedIncrementAmount: String(incAmt.toFixed(2)),
        recommendedEffectiveDate: recommendedEffectiveDate || existing.recommendedEffectiveDate,
        reason: reason !== undefined ? reason : existing.reason,
        finalRating: finalRating || existing.finalRating,
        updatedAt: new Date(),
      })
      .where(eq(performanceIncrementRecommendations.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating increment recommendation:', error);
    res.status(500).json({ error: error.message });
  }
});

// HANDOFF PIPELINE TO PHASE 7 (PAYROLL: SALARY REVISIONS)
performanceRouter.post('/increments/:id/hand-off-payroll', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [rec] = await db
      .select()
      .from(performanceIncrementRecommendations)
      .where(eq(performanceIncrementRecommendations.id, id));

    if (!rec) {
      return res.status(404).json({ error: 'Recommendation not found' });
    }

    const newGross = Number(rec.currentSalary) + Number(rec.recommendedIncrementAmount);
    const revNum = `REV-APP-${Date.now().toString().slice(-6)}`;
    const prevBasic = (Number(rec.currentSalary) * 0.6).toFixed(2);
    const newBasic = (newGross * 0.6).toFixed(2);

    // Create record in Phase 7 salaryRevisions table
    const [revision] = await db
      .insert(salaryRevisions)
      .values({
        revisionNumber: revNum,
        employeeId: rec.employeeId,
        companyId: rec.companyId,
        previousBasic: String(prevBasic),
        newBasic: String(newBasic),
        previousGross: String(rec.currentSalary),
        newGross: String(newGross.toFixed(2)),
        revisionType: 'ANNUAL',
        effectiveDate: rec.recommendedEffectiveDate,
        reason: `Performance Appraisal (${rec.finalRating} - Score: ${rec.finalScore}%) [Auto Hand-off from Phase 8]`,
        status: 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvalDate: new Date(),
      })
      .returning();

    // Mark recommendation as handed off
    const [updatedRec] = await db
      .update(performanceIncrementRecommendations)
      .set({
        status: 'HANDED_OFF_TO_PAYROLL',
        payrollRevisionId: revision.id,
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(performanceIncrementRecommendations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_increment_recommendations',
      recordId: id,
      newState: { revisionId: revision.id, status: 'HANDED_OFF_TO_PAYROLL' },
    });

    res.json({
      success: true,
      message: 'Successfully generated and approved Phase 7 Salary Revision from Appraisal Recommendation!',
      revision,
      recommendation: updatedRec,
    });
  } catch (error: any) {
    console.error('Error handing off to payroll:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 12. PROMOTION RECOMMENDATIONS (CROSS-MODULE BRIDGE TO PHASE 5/10)
// ==========================================
performanceRouter.get('/promotions', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const condition = companyId ? eq(performancePromotionRecommendations.companyId, companyId) : undefined;

    const data = await db
      .select({
        id: performancePromotionRecommendations.id,
        recommendationNumber: performancePromotionRecommendations.recommendationNumber,
        companyId: performancePromotionRecommendations.companyId,
        performanceCycleId: performancePromotionRecommendations.performanceCycleId,
        cycleName: performanceCycles.cycleName,
        employeeId: performancePromotionRecommendations.employeeId,
        employeeCode: employees.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        currentDesignationId: performancePromotionRecommendations.currentDesignationId,
        currentDesignationName: designations.designationName,
        proposedDesignationId: performancePromotionRecommendations.proposedDesignationId,
        finalScore: performancePromotionRecommendations.finalScore,
        finalRating: performancePromotionRecommendations.finalRating,
        recommendationReason: performancePromotionRecommendations.recommendationReason,
        status: performancePromotionRecommendations.status,
        effectiveDate: performancePromotionRecommendations.effectiveDate,
      })
      .from(performancePromotionRecommendations)
      .innerJoin(employees, eq(performancePromotionRecommendations.employeeId, employees.id))
      .leftJoin(performanceCycles, eq(performancePromotionRecommendations.performanceCycleId, performanceCycles.id))
      .leftJoin(designations, eq(performancePromotionRecommendations.currentDesignationId, designations.id))
      .where(condition)
      .orderBy(desc(performancePromotionRecommendations.effectiveDate));

    res.json(data);
  } catch (error: any) {
    console.error('Error fetching promotion recommendations:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.post('/promotions', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      performanceCycleId,
      reviewId,
      employeeId,
      currentDesignationId,
      proposedDesignationId,
      proposedGradeId,
      finalScore,
      finalRating,
      recommendationReason,
      effectiveDate,
    } = req.body;

    if (!companyId || !performanceCycleId || !employeeId || !recommendationReason) {
      return res.status(400).json({ error: 'Missing required promotion parameters' });
    }

    const recommendationNumber = `REC-PROM-${Date.now().toString().slice(-6)}`;

    const [inserted] = await db
      .insert(performancePromotionRecommendations)
      .values({
        recommendationNumber,
        companyId,
        performanceCycleId,
        reviewId: reviewId || null,
        employeeId,
        currentDesignationId: currentDesignationId || null,
        proposedDesignationId: proposedDesignationId || null,
        proposedGradeId: proposedGradeId || null,
        finalScore: String(finalScore || 92),
        finalRating: finalRating || 'Outstanding',
        recommendationReason,
        status: 'PENDING',
        effectiveDate: effectiveDate || new Date().toISOString().split('T')[0],
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERFORMANCE',
      tableName: 'performance_promotion_recommendations',
      recordId: inserted.id,
      newState: { recommendationNumber },
    });

    res.status(201).json(inserted);
  } catch (error: any) {
    console.error('Error creating promotion recommendation:', error);
    res.status(500).json({ error: error.message });
  }
});

// HANDOFF PIPELINE TO EMPLOYEE MOVEMENT (PROMOTIONS)
performanceRouter.post('/promotions/:id/hand-off-movement', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const [rec] = await db
      .select()
      .from(performancePromotionRecommendations)
      .where(eq(performancePromotionRecommendations.id, id));

    if (!rec) {
      return res.status(404).json({ error: 'Recommendation not found' });
    }

    const reqNumber = `MOV-PROM-${Date.now().toString().slice(-6)}`;

    // Create record in employeeMovementRequests
    const [movement] = await db
      .insert(employeeMovementRequests)
      .values({
        companyId: rec.companyId,
        requestNumber: reqNumber,
        employeeId: rec.employeeId,
        movementType: 'PROMOTION',
        reason: `Performance Appraisal Promotion: ${rec.finalRating} (${rec.finalScore}%) - ${rec.recommendationReason}`,
        effectiveDate: rec.effectiveDate,
        proposedDesignationId: rec.proposedDesignationId || null,
        proposedGradeId: rec.proposedGradeId || null,
        status: 'APPROVED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    const [updatedRec] = await db
      .update(performancePromotionRecommendations)
      .set({
        status: 'HANDED_OFF_TO_MOVEMENT',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(performancePromotionRecommendations.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_promotion_recommendations',
      recordId: id,
      newState: { movementId: movement.id, status: 'HANDED_OFF_TO_MOVEMENT' },
    });

    res.json({
      success: true,
      message: 'Successfully transferred Performance Promotion into Employee Movement & Career Pipeline!',
      movement,
      recommendation: updatedRec,
    });
  } catch (error: any) {
    console.error('Error handing off to movement:', error);
    res.status(500).json({ error: error.message });
  }
});

// AUTO-GENERATE MERIT INCREMENT & PROMOTION RECOMMENDATIONS FROM COMPLETED APPRAISALS
performanceRouter.post('/recommendations/auto-generate', async (req: AuthRequest, res) => {
  try {
    const { companyId } = req.body;
    if (!companyId) return res.status(400).json({ error: 'companyId is required' });

    // Fetch all reviews that have been evaluated (CALIBRATION, APPROVED, FINALIZED, HOD_REVIEW)
    const eligibleReviews = await db
      .select({
        review: performanceReviews,
        emp: employees,
        comp: employeeCompensation,
      })
      .from(performanceReviews)
      .innerJoin(employees, eq(performanceReviews.employeeId, employees.id))
      .leftJoin(employeeCompensation, eq(employees.id, employeeCompensation.employeeId))
      .where(
        and(
          eq(performanceReviews.companyId, companyId),
          inArray(performanceReviews.status, ['CALIBRATION', 'APPROVED', 'FINALIZED', 'HOD_REVIEW'])
        )
      );

    // Fetch active increment policy slabs for the company
    let companySlabs = await db
      .select()
      .from(performanceIncrementSlabs)
      .where(eq(performanceIncrementSlabs.companyId, companyId))
      .orderBy(asc(performanceIncrementSlabs.minScore));

    let generatedIncrements = 0;
    let generatedPromotions = 0;

    for (const item of eligibleReviews) {
      const rev = item.review;
      const score = Number(rev.calibratedFinalScore || rev.calculatedFinalScore || rev.supervisorScore || 0);

      // Match against company increment policy slabs
      const matchingSlab = companySlabs.find(
        (s) => score >= Number(s.minScore) && score <= Number(s.maxScore)
      );

      const incPct = matchingSlab
        ? Number(matchingSlab.incrementPercentage)
        : (score >= 75 ? 20 : score >= 66 ? 15 : score >= 51 ? 10 : 0);

      const rating = matchingSlab?.ratingLabel || rev.finalRating || (score >= 75 ? 'Outstanding' : score >= 66 ? 'Exceeds Expectations' : score >= 51 ? 'Meets Expectations' : 'Needs Improvement');

      const shouldPromote = matchingSlab ? matchingSlab.allowPromotion : (score >= 75 || rating === 'Outstanding');

      if (incPct > 0) {
        // 1. Check if increment recommendation already exists for this review/employee
        const [existingInc] = await db
          .select()
          .from(performanceIncrementRecommendations)
          .where(
            and(
              eq(performanceIncrementRecommendations.employeeId, rev.employeeId),
              eq(performanceIncrementRecommendations.performanceCycleId, rev.performanceCycleId)
            )
          );

        if (!existingInc) {
          const currentSalary = Number(item.comp?.grossSalary || 120000);
          const incAmt = (currentSalary * incPct) / 100;
          const recNumber = `REC-INC-${Date.now().toString().slice(-5)}-${generatedIncrements + 1}`;

          await db.insert(performanceIncrementRecommendations).values({
            recommendationNumber: recNumber,
            companyId,
            performanceCycleId: rev.performanceCycleId,
            reviewId: rev.id,
            employeeId: rev.employeeId,
            currentSalary: String(currentSalary.toFixed(2)),
            finalScore: String(score.toFixed(1)),
            finalRating: rating,
            recommendedIncrementPct: String(incPct.toFixed(2)),
            recommendedIncrementAmount: String(incAmt.toFixed(2)),
            recommendedEffectiveDate: `${new Date().getFullYear() + 1}-01-01`,
            reason: `Merit increment recommended based on ${rating} appraisal score (${score.toFixed(1)}% - ${matchingSlab ? matchingSlab.slabName : 'Policy Slab'}).`,
            status: 'PENDING',
            createdBy: req.dbUser?.id || null,
          });
          generatedIncrements++;
        }

        // 2. If slab permits promotion or score >= 75 / Outstanding, also propose promotion recommendation
        if (shouldPromote) {
          const [existingProm] = await db
            .select()
            .from(performancePromotionRecommendations)
            .where(
              and(
                eq(performancePromotionRecommendations.employeeId, rev.employeeId),
                eq(performancePromotionRecommendations.performanceCycleId, rev.performanceCycleId)
              )
            );

          if (!existingProm) {
            const recNumber = `REC-PROM-${Date.now().toString().slice(-5)}-${generatedPromotions + 1}`;
            await db.insert(performancePromotionRecommendations).values({
              recommendationNumber: recNumber,
              companyId,
              performanceCycleId: rev.performanceCycleId,
              reviewId: rev.id,
              employeeId: rev.employeeId,
              currentDesignationId: item.emp.designationId || null,
              finalScore: String(score.toFixed(1)),
              finalRating: rating,
              recommendationReason: `Merit promotion recommended due to exemplary performance (${rating} rating, score ${score.toFixed(1)}%).`,
              status: 'PENDING',
              effectiveDate: `${new Date().getFullYear() + 1}-01-01`,
              createdBy: req.dbUser?.id || null,
            });
            generatedPromotions++;
          }
        }
      }
    }

    res.json({
      success: true,
      message: `Generated ${generatedIncrements} increment recommendations and ${generatedPromotions} promotion recommendations from completed appraisals!`,
      generatedIncrements,
      generatedPromotions,
    });
  } catch (error: any) {
    console.error('Error auto-generating recommendations:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 13. PERFORMANCE SETTINGS
// ==========================================
performanceRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.json(null);

    const [settings] = await db
      .select()
      .from(performanceSettings)
      .where(eq(performanceSettings.companyId, companyId))
      .limit(1);

    res.json(settings || null);
  } catch (error: any) {
    console.error('Error fetching performance settings:', error);
    res.status(500).json({ error: error.message });
  }
});

performanceRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      defaultCycleType = 'ANNUAL',
      allowSelfAppraisal = true,
      requireHodReview = true,
      allowGoalCascading = true,
      enforce100PercentWeight = true,
      minPassingScore = '60.00',
      pipTriggerScore = '50.00',
    } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required' });
    }

    const [existing] = await db
      .select()
      .from(performanceSettings)
      .where(eq(performanceSettings.companyId, companyId))
      .limit(1);

    let result;
    if (existing) {
      [result] = await db
        .update(performanceSettings)
        .set({
          defaultCycleType,
          allowSelfAppraisal: Boolean(allowSelfAppraisal),
          requireHodReview: Boolean(requireHodReview),
          allowGoalCascading: Boolean(allowGoalCascading),
          enforce100PercentWeight: Boolean(enforce100PercentWeight),
          minPassingScore: String(minPassingScore),
          pipTriggerScore: String(pipTriggerScore),
          updatedAt: new Date(),
        })
        .where(eq(performanceSettings.id, existing.id))
        .returning();
    } else {
      [result] = await db
        .insert(performanceSettings)
        .values({
          companyId,
          defaultCycleType,
          allowSelfAppraisal: Boolean(allowSelfAppraisal),
          requireHodReview: Boolean(requireHodReview),
          allowGoalCascading: Boolean(allowGoalCascading),
          enforce100PercentWeight: Boolean(enforce100PercentWeight),
          minPassingScore: String(minPassingScore),
          pipTriggerScore: String(pipTriggerScore),
        })
        .returning();
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'PERFORMANCE',
      tableName: 'performance_settings',
      recordId: result.id,
      newState: { companyId },
    });

    res.json(result);
  } catch (error: any) {
    console.error('Error saving performance settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 14. SEED SAMPLE DATA FOR PHASE 8
// ==========================================
performanceRouter.post('/seed', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const { companyId } = req.body;
    if (!companyId) {
      return res.status(400).json({ error: 'Company ID is required for seeding' });
    }

    // 1. Check if cycles exist
    const existingCycles = await db
      .select()
      .from(performanceCycles)
      .where(eq(performanceCycles.companyId, companyId));

    let cycleId = existingCycles[0]?.id;

    if (!cycleId) {
      const [newCycle] = await db
        .insert(performanceCycles)
        .values({
          companyId,
          cycleCode: `CYC-${new Date().getFullYear()}`,
          cycleName: `Annual Corporate Appraisal ${new Date().getFullYear()}`,
          cycleType: 'ANNUAL',
          startDate: `${new Date().getFullYear()}-01-01`,
          endDate: `${new Date().getFullYear()}-12-31`,
          goalSettingStart: `${new Date().getFullYear()}-01-10`,
          goalSettingEnd: `${new Date().getFullYear()}-01-31`,
          selfAppraisalStart: `${new Date().getFullYear()}-11-01`,
          selfAppraisalEnd: `${new Date().getFullYear()}-11-20`,
          supervisorAppraisalStart: `${new Date().getFullYear()}-11-21`,
          supervisorAppraisalEnd: `${new Date().getFullYear()}-12-10`,
          status: 'OPEN',
          description: 'Company-wide annual performance evaluation cycle incorporating KRAs, OKRs, and 9-box calibration.',
        })
        .returning();
      cycleId = newCycle.id;
    }

    // 2. Seed Rating Scale
    const existingScales = await db
      .select()
      .from(ratingScales)
      .where(eq(ratingScales.companyId, companyId));

    let scaleId = existingScales[0]?.id;
    if (!scaleId) {
      const [newScale] = await db
        .insert(ratingScales)
        .values({
          companyId,
          scaleCode: 'SCALE-5P',
          scaleName: 'Standard 5-Point Corporate Rating Scale',
          scaleType: '5_POINT',
          description: 'Standard grading scale for executive and staff performance evaluations.',
        })
        .returning();
      scaleId = newScale.id;

      await db.insert(ratingScaleBands).values([
        {
          ratingScaleId: scaleId,
          ratingLevel: '5.00',
          ratingLabel: 'Outstanding',
          minScore: '90.00',
          maxScore: '100.00',
          description: 'Consistently surpasses all targets and exemplifies leadership behaviors.',
          colorCode: '#10B981',
          sortOrder: 1,
        },
        {
          ratingScaleId: scaleId,
          ratingLevel: '4.00',
          ratingLabel: 'Exceeds Expectations',
          minScore: '80.00',
          maxScore: '89.99',
          description: 'Regularly exceeds target goals and delivers high quality outputs.',
          colorCode: '#3B82F6',
          sortOrder: 2,
        },
        {
          ratingScaleId: scaleId,
          ratingLevel: '3.00',
          ratingLabel: 'Meets Expectations',
          minScore: '65.00',
          maxScore: '79.99',
          description: 'Successfully achieves core job responsibilities and targets.',
          colorCode: '#6366F1',
          sortOrder: 3,
        },
        {
          ratingScaleId: scaleId,
          ratingLevel: '2.00',
          ratingLabel: 'Needs Improvement',
          minScore: '50.00',
          maxScore: '64.99',
          description: 'Inconsistently meets standards; coaching and developmental guidance required.',
          colorCode: '#F59E0B',
          sortOrder: 4,
        },
        {
          ratingScaleId: scaleId,
          ratingLevel: '1.00',
          ratingLabel: 'Unsatisfactory',
          minScore: '0.00',
          maxScore: '49.99',
          description: 'Fails to meet minimum requirements; mandatory PIP candidate.',
          colorCode: '#EF4444',
          sortOrder: 5,
        },
      ]);
    }

    // 3. Seed KPI Library items
    const existingKpis = await db
      .select()
      .from(kpiKraLibrary)
      .where(eq(kpiKraLibrary.companyId, companyId));

    if (existingKpis.length === 0) {
      await db.insert(kpiKraLibrary).values([
        {
          companyId,
          code: 'KPI-ENG-01',
          kraCategory: 'Productivity & Engineering',
          kpiName: 'Sprint Delivery Velocity & On-Time Release',
          measurementMethod: 'PERCENTAGE',
          unitOfMeasurement: '%',
          baseline: '80.00',
          direction: 'HIGHER_IS_BETTER',
          description: 'Percentage of scheduled sprint tickets delivered on-time without regression.',
        },
        {
          companyId,
          code: 'KPI-QA-01',
          kraCategory: 'Quality Assurance',
          kpiName: 'Production Defect Leakage Rate',
          measurementMethod: 'PERCENTAGE',
          unitOfMeasurement: '%',
          baseline: '5.00',
          direction: 'LOWER_IS_BETTER',
          description: 'Percentage of defects escaping to production vs total test cycle issues.',
        },
        {
          companyId,
          code: 'KPI-HR-01',
          kraCategory: 'Talent & People',
          kpiName: 'Time to Fill Critical Vacancies',
          measurementMethod: 'NUMERIC',
          unitOfMeasurement: 'Days',
          baseline: '30.00',
          direction: 'LOWER_IS_BETTER',
          description: 'Average calendar days required to hire approved requisitions.',
        },
        {
          companyId,
          code: 'KPI-FIN-01',
          kraCategory: 'Financial Compliance',
          kpiName: 'Payroll Reconciliation Accuracy',
          measurementMethod: 'PERCENTAGE',
          unitOfMeasurement: '%',
          baseline: '99.50',
          direction: 'HIGHER_IS_BETTER',
          description: 'Zero variance in month-end salary disbursements and statutory filings.',
        },
      ]);
    }

    // 4. Seed Competency Library
    const existingComps = await db
      .select()
      .from(competencyLibrary)
      .where(eq(competencyLibrary.companyId, companyId));

    if (existingComps.length === 0) {
      await db.insert(competencyLibrary).values([
        {
          companyId,
          competencyCode: 'COMP-LEAD-01',
          competencyName: 'Strategic Thinking & Vision',
          category: 'LEADERSHIP',
          description: 'Ability to foresee trends, anticipate challenges, and align team focus with corporate goals.',
        },
        {
          companyId,
          competencyCode: 'COMP-CORE-01',
          competencyName: 'Collaboration & Team Synergy',
          category: 'CORE',
          description: 'Works effectively across multi-disciplinary teams and shares knowledge freely.',
        },
        {
          companyId,
          competencyCode: 'COMP-FUNC-01',
          competencyName: 'Technical & Domain Excellence',
          category: 'FUNCTIONAL',
          description: 'Demonstrates deep mastery of technical craft, system architecture, and industry standards.',
        },
        {
          companyId,
          competencyCode: 'COMP-BEH-01',
          competencyName: 'Accountability & Ownership',
          category: 'BEHAVIORAL',
          description: 'Takes proactive responsibility for end-to-end deliverables and post-launch outcomes.',
        },
      ]);
    }

    // 5. Seed sample employee reviews if employees exist
    const companyEmployees = await db
      .select()
      .from(employees)
      .where(eq(employees.companyId, companyId))
      .limit(6);

    for (let i = 0; i < companyEmployees.length; i++) {
      const emp = companyEmployees[i];
      const existingReview = await db
        .select()
        .from(performanceReviews)
        .where(
          and(
            eq(performanceReviews.employeeId, emp.id),
            eq(performanceReviews.performanceCycleId, cycleId)
          )
        )
        .limit(1);

      if (existingReview.length === 0) {
        const scores = [94.5, 87.0, 78.5, 82.0, 68.0, 52.0];
        const score = scores[i % scores.length];
        let rating = 'Meets Expectations';
        if (score >= 90) rating = 'Outstanding';
        else if (score >= 80) rating = 'Exceeds Expectations';
        else if (score >= 65) rating = 'Meets Expectations';
        else if (score >= 50) rating = 'Needs Improvement';
        else rating = 'Unsatisfactory';

        await db.insert(performanceReviews).values({
          companyId,
          performanceCycleId: cycleId,
          employeeId: emp.id,
          selfScore: String((score - 2).toFixed(1)),
          supervisorScore: String(score.toFixed(1)),
          calculatedFinalScore: String(score.toFixed(1)),
          finalRating: rating,
          strengths: 'Strong analytical skills, reliable delivery track record, and great team player.',
          areasForImprovement: 'Enhance presentation skills and cross-departmental documentation.',
          status: i === 0 ? 'FINALIZED' : i === 1 ? 'APPROVED' : 'SUPERVISOR_REVIEW',
          finalizedAt: i === 0 ? new Date() : null,
        });

        if (score >= 85) {
          const recNumber = `REC-INC-${Date.now().toString().slice(-5)}-${i}`;
          await db.insert(performanceIncrementRecommendations).values({
            recommendationNumber: recNumber,
            companyId,
            performanceCycleId: cycleId,
            employeeId: emp.id,
            currentSalary: '85000.00',
            finalScore: String(score.toFixed(1)),
            finalRating: rating,
            recommendedIncrementPct: '12.50',
            recommendedIncrementAmount: '10625.00',
            recommendedEffectiveDate: `${new Date().getFullYear() + 1}-01-01`,
            reason: `Merit increment based on ${rating} appraisal score (${score.toFixed(1)}%).`,
            status: 'PENDING',
          });
        }

        if (score < 60) {
          const pipNumber = `PIP-${Date.now().toString().slice(-5)}-${i}`;
          await db.insert(performanceImprovementPlans).values({
            pipNumber,
            companyId,
            employeeId: emp.id,
            performanceCycleId: cycleId,
            reason: 'Performance score below minimum passing benchmark (60%).',
            performanceIssue: 'Deficit in meeting sprint velocity and defect targets.',
            expectedStandard: 'Minimum 80% on-time milestone completion.',
            improvementObjective: 'Structured recovery of velocity with mentor check-ins.',
            actionPlan: 'Weekly milestone pairing with Lead Architect.',
            durationWeeks: 8,
            startDate: new Date().toISOString().split('T')[0],
            reviewDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            status: 'ACTIVE',
          });
        }
      }
    }

    res.json({ success: true, message: 'Phase 8 sample performance data seeded successfully!' });
  } catch (error: any) {
    console.error('Error seeding performance data:', error);
    res.status(500).json({ error: error.message });
  }
});
