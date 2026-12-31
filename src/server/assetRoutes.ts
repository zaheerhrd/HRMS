import { Router } from 'express';
import { db } from '../db/index.ts';
import {
  assetCategories,
  assets,
  assetAssignments,
  assetTransfers,
  assetReturns,
  assetDamageLossReports,
  assetRepairs,
  assetClearanceRequests,
  assetSettings,
  employees,
  companies,
  locations,
  departments,
  jobPositions,
  users,
  payrollAdjustments,
  payrollPeriods,
} from '../db/schema.ts';
import { eq, and, desc, sql, inArray, or, ilike, isNull } from 'drizzle-orm';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';

export const assetRouter = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ==========================================
// 1. DASHBOARD & STATS
// ==========================================
assetRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assets.companyId, companyId) : undefined;

    const [totalCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assets)
      .where(compCondition);

    const [availableCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assets)
      .where(compCondition ? and(compCondition, eq(assets.status, 'AVAILABLE')) : eq(assets.status, 'AVAILABLE'));

    const [assignedCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assets)
      .where(compCondition ? and(compCondition, eq(assets.status, 'ASSIGNED')) : eq(assets.status, 'ASSIGNED'));

    const [inRepairCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assets)
      .where(compCondition ? and(compCondition, eq(assets.status, 'IN_REPAIR')) : eq(assets.status, 'IN_REPAIR'));

    const [damagedCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assets)
      .where(compCondition ? and(compCondition, eq(assets.status, 'DAMAGED')) : eq(assets.status, 'DAMAGED'));

    const [lostCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assets)
      .where(compCondition ? and(compCondition, eq(assets.status, 'LOST')) : eq(assets.status, 'LOST'));

    const [valResult] = await db
      .select({ sum: sql<string>`coalesce(sum(${assets.purchaseCost}), 0)` })
      .from(assets)
      .where(compCondition);

    const [pendingClearances] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetClearanceRequests)
      .where(companyId ? and(eq(assetClearanceRequests.companyId, companyId), eq(assetClearanceRequests.status, 'PENDING')) : eq(assetClearanceRequests.status, 'PENDING'));

    const [pendingIncidents] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetDamageLossReports)
      .where(companyId ? and(eq(assetDamageLossReports.companyId, companyId), eq(assetDamageLossReports.status, 'REPORTED')) : eq(assetDamageLossReports.status, 'REPORTED'));

    // By category
    const byCat = await db
      .select({
        categoryName: assetCategories.categoryName,
        count: sql<number>`count(${assets.id})`,
        value: sql<string>`coalesce(sum(${assets.purchaseCost}), 0)`,
      })
      .from(assets)
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .where(compCondition)
      .groupBy(assetCategories.categoryName);

    // By status
    const byStat = await db
      .select({
        status: assets.status,
        count: sql<number>`count(*)`,
      })
      .from(assets)
      .where(compCondition)
      .groupBy(assets.status);

    // Recent 5 assignments
    const recent = await db
      .select({
        id: assetAssignments.id,
        assignmentNumber: assetAssignments.assignmentNumber,
        assetId: assetAssignments.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        deviceType: assets.deviceType,
        employeeId: assetAssignments.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        assignedDate: assetAssignments.assignedDate,
        conditionAtIssue: assetAssignments.conditionAtIssue,
        status: assetAssignments.status,
      })
      .from(assetAssignments)
      .innerJoin(assets, eq(assetAssignments.assetId, assets.id))
      .innerJoin(employees, eq(assetAssignments.employeeId, employees.id))
      .leftJoin(departments, eq(assetAssignments.departmentId, departments.id))
      .where(companyId ? eq(assetAssignments.companyId, companyId) : undefined)
      .orderBy(desc(assetAssignments.createdAt))
      .limit(5);

    res.json({
      totalAssets: Number(totalCount?.count || 0),
      availableAssets: Number(availableCount?.count || 0),
      assignedAssets: Number(assignedCount?.count || 0),
      inRepairAssets: Number(inRepairCount?.count || 0),
      damagedAssets: Number(damagedCount?.count || 0),
      lostAssets: Number(lostCount?.count || 0),
      returnedThisMonth: 0,
      pendingReturns: 0,
      pendingClearanceCases: Number(pendingClearances?.count || 0),
      pendingDamageLossCases: Number(pendingIncidents?.count || 0),
      totalAssetValue: Number(valResult?.sum || 0),
      byCategory: byCat.map((c) => ({ category: c.categoryName, count: Number(c.count), value: Number(c.value) })),
      byStatus: byStat.map((s) => ({ status: s.status, count: Number(s.count) })),
      byLocation: [],
      recentAssignments: recent,
    });
  } catch (error: any) {
    console.error('Error fetching asset stats:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 2. ASSET CATEGORIES
// ==========================================
assetRouter.get('/categories', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assetCategories.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: assetCategories.id,
        companyId: assetCategories.companyId,
        categoryCode: assetCategories.categoryCode,
        categoryName: assetCategories.categoryName,
        description: assetCategories.description,
        parentCategoryId: assetCategories.parentCategoryId,
        assetType: assetCategories.assetType,
        requiresSerialNumber: assetCategories.requiresSerialNumber,
        requiresRegistrationNumber: assetCategories.requiresRegistrationNumber,
        requiresEmployeeAssignment: assetCategories.requiresEmployeeAssignment,
        requiresReturn: assetCategories.requiresReturn,
        requiresClearance: assetCategories.requiresClearance,
        depreciationApplicable: assetCategories.depreciationApplicable,
        maintenanceApplicable: assetCategories.maintenanceApplicable,
        isActive: assetCategories.isActive,
        createdAt: assetCategories.createdAt,
        updatedAt: assetCategories.updatedAt,
      })
      .from(assetCategories)
      .where(compCondition)
      .orderBy(assetCategories.categoryName);

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/categories', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.categoryCode || !data.categoryName) {
      return res.status(400).json({ error: 'Company ID, Category Code, and Category Name are required' });
    }

    const [created] = await db
      .insert(assetCategories)
      .values({
        ...data,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'ASSETS',
      tableName: 'asset_categories',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating category:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.put('/categories/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(assetCategories)
      .set(updateData)
      .where(eq(assetCategories.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating category:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 3. ASSET MASTER (REGISTER)
// ==========================================
assetRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const categoryId = req.query.categoryId as string;
    const deviceType = req.query.deviceType as string;
    const status = req.query.status as string;
    const condition = req.query.condition as string;
    const custodianId = req.query.custodianId as string;
    const search = req.query.search as string;

    const conditions = [];
    if (companyId) conditions.push(eq(assets.companyId, companyId));
    if (categoryId) conditions.push(eq(assets.categoryId, categoryId));
    if (deviceType) conditions.push(eq(assets.deviceType, deviceType));
    if (status) conditions.push(eq(assets.status, status));
    if (condition) conditions.push(eq(assets.condition, condition));
    if (custodianId) conditions.push(eq(assets.currentCustodianEmployeeId, custodianId));
    if (search) {
      conditions.push(
        or(
          ilike(assets.assetCode, `%${search}%`),
          ilike(assets.assetName, `%${search}%`),
          ilike(assets.serialNumber, `%${search}%`),
          ilike(assets.identificationNumber, `%${search}%`),
          ilike(assets.model, `%${search}%`)
        )
      );
    }

    const finalCondition = conditions.length > 0 ? and(...conditions) : undefined;

    const list = await db
      .select({
        id: assets.id,
        companyId: assets.companyId,
        assetCode: assets.assetCode,
        categoryId: assets.categoryId,
        categoryName: assetCategories.categoryName,
        categoryCode: assetCategories.categoryCode,
        assetName: assets.assetName,
        description: assets.description,
        manufacturer: assets.manufacturer,
        brand: assets.brand,
        model: assets.model,
        serialNumber: assets.serialNumber,
        identificationNumber: assets.identificationNumber,
        deviceType: assets.deviceType,
        specifications: assets.specifications,
        purchaseDate: assets.purchaseDate,
        purchaseCost: assets.purchaseCost,
        supplierVendor: assets.supplierVendor,
        invoiceReference: assets.invoiceReference,
        warrantyStart: assets.warrantyStart,
        warrantyEnd: assets.warrantyEnd,
        currentLocationId: assets.currentLocationId,
        currentLocationName: locations.locationName,
        currentDepartmentId: assets.currentDepartmentId,
        currentDepartmentName: departments.departmentName,
        currentCustodianEmployeeId: assets.currentCustodianEmployeeId,
        currentCustodianName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        currentCustodianCode: employees.employeeId,
        isQuantityBased: assets.isQuantityBased,
        totalQuantity: assets.totalQuantity,
        availableQuantity: assets.availableQuantity,
        assignedQuantity: assets.assignedQuantity,
        status: assets.status,
        condition: assets.condition,
        ownership: assets.ownership,
        usefulLifeYears: assets.usefulLifeYears,
        disposalDate: assets.disposalDate,
        disposalReason: assets.disposalReason,
        remarks: assets.remarks,
        supportingDocumentUrl: assets.supportingDocumentUrl,
        createdAt: assets.createdAt,
        updatedAt: assets.updatedAt,
      })
      .from(assets)
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .leftJoin(locations, eq(assets.currentLocationId, locations.id))
      .leftJoin(departments, eq(assets.currentDepartmentId, departments.id))
      .leftJoin(employees, eq(assets.currentCustodianEmployeeId, employees.id))
      .where(finalCondition)
      .orderBy(desc(assets.createdAt));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching assets:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// ASSET SETTINGS (DEFINED BEFORE /:id)
// ==========================================
assetRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    let [settings] = await db
      .select()
      .from(assetSettings)
      .where(eq(assetSettings.companyId, companyId))
      .limit(1);

    if (!settings) {
      [settings] = await db
        .insert(assetSettings)
        .values({ companyId })
        .returning();
    }

    res.json(settings);
  } catch (error: any) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const { companyId, ...data } = req.body;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    const [updated] = await db
      .insert(assetSettings)
      .values({ companyId, ...data, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: assetSettings.companyId,
        set: { ...data, updatedAt: new Date() },
      })
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error saving settings:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return next();
    }
    const [asset] = await db
      .select({
        id: assets.id,
        companyId: assets.companyId,
        assetCode: assets.assetCode,
        categoryId: assets.categoryId,
        categoryName: assetCategories.categoryName,
        assetName: assets.assetName,
        description: assets.description,
        manufacturer: assets.manufacturer,
        brand: assets.brand,
        model: assets.model,
        serialNumber: assets.serialNumber,
        identificationNumber: assets.identificationNumber,
        deviceType: assets.deviceType,
        specifications: assets.specifications,
        purchaseDate: assets.purchaseDate,
        purchaseCost: assets.purchaseCost,
        supplierVendor: assets.supplierVendor,
        invoiceReference: assets.invoiceReference,
        warrantyStart: assets.warrantyStart,
        warrantyEnd: assets.warrantyEnd,
        currentLocationId: assets.currentLocationId,
        currentLocationName: locations.locationName,
        currentDepartmentId: assets.currentDepartmentId,
        currentDepartmentName: departments.departmentName,
        currentCustodianEmployeeId: assets.currentCustodianEmployeeId,
        currentCustodianName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        currentCustodianCode: employees.employeeId,
        isQuantityBased: assets.isQuantityBased,
        totalQuantity: assets.totalQuantity,
        availableQuantity: assets.availableQuantity,
        assignedQuantity: assets.assignedQuantity,
        status: assets.status,
        condition: assets.condition,
        ownership: assets.ownership,
        usefulLifeYears: assets.usefulLifeYears,
        disposalDate: assets.disposalDate,
        disposalReason: assets.disposalReason,
        remarks: assets.remarks,
        supportingDocumentUrl: assets.supportingDocumentUrl,
        createdAt: assets.createdAt,
        updatedAt: assets.updatedAt,
      })
      .from(assets)
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .leftJoin(locations, eq(assets.currentLocationId, locations.id))
      .leftJoin(departments, eq(assets.currentDepartmentId, departments.id))
      .leftJoin(employees, eq(assets.currentCustodianEmployeeId, employees.id))
      .where(eq(assets.id, id));

    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }

    // Historical assignments
    const assignments = await db
      .select({
        id: assetAssignments.id,
        assignmentNumber: assetAssignments.assignmentNumber,
        employeeId: assetAssignments.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        assignedDate: assetAssignments.assignedDate,
        expectedReturnDate: assetAssignments.expectedReturnDate,
        actualReturnDate: assetAssignments.actualReturnDate,
        conditionAtIssue: assetAssignments.conditionAtIssue,
        conditionAtReturn: assetAssignments.conditionAtReturn,
        status: assetAssignments.status,
      })
      .from(assetAssignments)
      .innerJoin(employees, eq(assetAssignments.employeeId, employees.id))
      .leftJoin(departments, eq(assetAssignments.departmentId, departments.id))
      .where(eq(assetAssignments.assetId, id))
      .orderBy(desc(assetAssignments.assignedDate));

    // Repairs
    const repairs = await db
      .select()
      .from(assetRepairs)
      .where(eq(assetRepairs.assetId, id))
      .orderBy(desc(assetRepairs.reportedDate));

    res.json({
      ...asset,
      assignments,
      repairs,
    });
  } catch (error: any) {
    console.error('Error fetching asset detail:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.categoryId || !data.assetName) {
      return res.status(400).json({ error: 'Company ID, Category, and Asset Name are required' });
    }

    // Generate Asset Code if not provided
    if (!data.assetCode) {
      const [settings] = await db
        .select()
        .from(assetSettings)
        .where(eq(assetSettings.companyId, data.companyId))
        .limit(1);

      const prefix = settings?.assetTagPrefix || 'AST-';
      const [countResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(assets)
        .where(eq(assets.companyId, data.companyId));

      const num = String(Number(countResult?.count || 0) + 1).padStart(6, '0');
      data.assetCode = `${prefix}${num}`;
    }

    const [created] = await db
      .insert(assets)
      .values({
        ...data,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'ASSETS',
      tableName: 'assets',
      recordId: created.id,
      newState: created,
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error creating asset:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.put('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return next();
    }
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(assets)
      .set(updateData)
      .where(eq(assets.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'ASSETS',
      tableName: 'assets',
      recordId: id,
      newState: updateData,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating asset:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return next();
    }
    await db.delete(assets).where(eq(assets.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'DELETE',
      module: 'ASSETS',
      tableName: 'assets',
      recordId: id,
    });

    res.json({ message: 'Asset deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting asset:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 4. ASSET ASSIGNMENTS (ISSUANCE)
// ==========================================
assetRouter.get('/assignments/list', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const employeeId = req.query.employeeId as string;
    const status = req.query.status as string;

    const conditions = [];
    if (companyId) conditions.push(eq(assetAssignments.companyId, companyId));
    if (employeeId) conditions.push(eq(assetAssignments.employeeId, employeeId));
    if (status) conditions.push(eq(assetAssignments.status, status));

    const finalCondition = conditions.length > 0 ? and(...conditions) : undefined;

    const list = await db
      .select({
        id: assetAssignments.id,
        companyId: assetAssignments.companyId,
        assignmentNumber: assetAssignments.assignmentNumber,
        assetId: assetAssignments.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        categoryName: assetCategories.categoryName,
        deviceType: assets.deviceType,
        serialNumber: assets.serialNumber,
        employeeId: assetAssignments.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        locationName: locations.locationName,
        quantity: assetAssignments.quantity,
        assignedDate: assetAssignments.assignedDate,
        expectedReturnDate: assetAssignments.expectedReturnDate,
        actualReturnDate: assetAssignments.actualReturnDate,
        conditionAtIssue: assetAssignments.conditionAtIssue,
        conditionAtReturn: assetAssignments.conditionAtReturn,
        employeeAcknowledged: assetAssignments.employeeAcknowledged,
        status: assetAssignments.status,
        remarks: assetAssignments.remarks,
        supportingDocumentUrl: assetAssignments.supportingDocumentUrl,
        createdAt: assetAssignments.createdAt,
      })
      .from(assetAssignments)
      .innerJoin(assets, eq(assetAssignments.assetId, assets.id))
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .innerJoin(employees, eq(assetAssignments.employeeId, employees.id))
      .leftJoin(departments, eq(assetAssignments.departmentId, departments.id))
      .leftJoin(locations, eq(assetAssignments.locationId, locations.id))
      .where(finalCondition)
      .orderBy(desc(assetAssignments.assignedDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching assignments:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/assignments', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      assetId,
      employeeId,
      assignedDate,
      expectedReturnDate,
      conditionAtIssue,
      remarks,
      supportingDocumentUrl,
    } = req.body;

    if (!companyId || !assetId || !employeeId || !assignedDate) {
      return res.status(400).json({ error: 'Company ID, Asset, Employee, and Assignment Date are required' });
    }

    // 1. Fetch asset to verify availability
    const [targetAsset] = await db.select().from(assets).where(eq(assets.id, assetId));
    if (!targetAsset) return res.status(404).json({ error: 'Asset not found' });

    if (['DISPOSED', 'SCRAPPED', 'RETIRED'].includes(targetAsset.status)) {
      return res.status(400).json({ error: `Cannot assign an asset with status ${targetAsset.status}` });
    }

    if (!targetAsset.isQuantityBased && targetAsset.status === 'ASSIGNED') {
      return res.status(400).json({ error: 'This serialized asset is already assigned to an active custodian' });
    }

    // 2. Fetch employee details for location/department
    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId));

    // 3. Generate Assignment Number
    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetAssignments)
      .where(eq(assetAssignments.companyId, companyId));

    const asnNumber = `ASN-${new Date().getFullYear()}-${String(Number(countResult?.count || 0) + 1).padStart(4, '0')}`;

    const [assignment] = await db
      .insert(assetAssignments)
      .values({
        companyId,
        assignmentNumber: asnNumber,
        assetId,
        employeeId,
        locationId: emp?.locationId || null,
        departmentId: emp?.departmentId || null,
        positionId: emp?.positionId || null,
        quantity: 1,
        assignedDate,
        expectedReturnDate: expectedReturnDate || null,
        conditionAtIssue: conditionAtIssue || 'GOOD',
        issuedByUserId: req.dbUser?.id || null,
        status: 'ACTIVE',
        remarks: remarks || null,
        supportingDocumentUrl: supportingDocumentUrl || null,
      })
      .returning();

    // 4. Update asset status & custodian
    await db
      .update(assets)
      .set({
        status: 'ASSIGNED',
        currentCustodianEmployeeId: employeeId,
        currentLocationId: emp?.locationId || targetAsset.currentLocationId,
        currentDepartmentId: emp?.departmentId || targetAsset.currentDepartmentId,
        assignedQuantity: targetAsset.assignedQuantity + 1,
        availableQuantity: Math.max(0, targetAsset.availableQuantity - 1),
        condition: conditionAtIssue || targetAsset.condition,
        updatedAt: new Date(),
      })
      .where(eq(assets.id, assetId));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'ASSIGN',
      module: 'ASSETS',
      tableName: 'asset_assignments',
      recordId: assignment.id,
      newState: assignment,
    });

    res.status(201).json(assignment);
  } catch (error: any) {
    console.error('Error assigning asset:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 5. ASSET TRANSFERS
// ==========================================
assetRouter.get('/transfers/list', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assetTransfers.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: assetTransfers.id,
        transferNumber: assetTransfers.transferNumber,
        assetId: assetTransfers.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        fromEmployeeId: assetTransfers.fromEmployeeId,
        fromEmployeeName: sql<string>`concat(from_emp.first_name, ' ', coalesce(from_emp.last_name, ''))`,
        toEmployeeId: assetTransfers.toEmployeeId,
        toEmployeeName: sql<string>`concat(to_emp.first_name, ' ', coalesce(to_emp.last_name, ''))`,
        transferDate: assetTransfers.transferDate,
        reason: assetTransfers.reason,
        condition: assetTransfers.condition,
        status: assetTransfers.status,
        remarks: assetTransfers.remarks,
        createdAt: assetTransfers.createdAt,
      })
      .from(assetTransfers)
      .innerJoin(assets, eq(assetTransfers.assetId, assets.id))
      .leftJoin(sql`employees as from_emp`, sql`asset_transfers.from_employee_id = from_emp.id`)
      .leftJoin(sql`employees as to_emp`, sql`asset_transfers.to_employee_id = to_emp.id`)
      .where(compCondition)
      .orderBy(desc(assetTransfers.transferDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching transfers:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/transfers', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      assetId,
      fromEmployeeId,
      toEmployeeId,
      transferDate,
      reason,
      condition,
      remarks,
    } = req.body;

    if (!companyId || !assetId || !transferDate || !reason) {
      return res.status(400).json({ error: 'Company ID, Asset, Transfer Date, and Reason are required' });
    }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetTransfers)
      .where(eq(assetTransfers.companyId, companyId));

    const trfNumber = `TRF-${new Date().getFullYear()}-${String(Number(countResult?.count || 0) + 1).padStart(4, '0')}`;

    const [transfer] = await db
      .insert(assetTransfers)
      .values({
        companyId,
        transferNumber: trfNumber,
        assetId,
        fromEmployeeId: fromEmployeeId || null,
        toEmployeeId: toEmployeeId || null,
        transferDate,
        reason,
        condition: condition || 'GOOD',
        status: 'COMPLETED',
        approvedByUserId: req.dbUser?.id || null,
        approvedAt: new Date(),
        remarks: remarks || null,
      })
      .returning();

    // End previous active assignment if fromEmployee exists
    if (fromEmployeeId) {
      await db
        .update(assetAssignments)
        .set({
          status: 'TRANSFERRED',
          actualReturnDate: transferDate,
          conditionAtReturn: condition || 'GOOD',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(assetAssignments.assetId, assetId),
            eq(assetAssignments.employeeId, fromEmployeeId),
            eq(assetAssignments.status, 'ACTIVE')
          )
        );
    }

    // If toEmployeeId exists, create new assignment
    if (toEmployeeId) {
      const [toEmp] = await db.select().from(employees).where(eq(employees.id, toEmployeeId));
      const asnNumber = `ASN-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

      await db.insert(assetAssignments).values({
        companyId,
        assignmentNumber: asnNumber,
        assetId,
        employeeId: toEmployeeId,
        locationId: toEmp?.locationId || null,
        departmentId: toEmp?.departmentId || null,
        positionId: toEmp?.positionId || null,
        quantity: 1,
        assignedDate: transferDate,
        conditionAtIssue: condition || 'GOOD',
        issuedByUserId: req.dbUser?.id || null,
        status: 'ACTIVE',
        remarks: `Transferred via ${trfNumber}: ${reason}`,
      });

      // Update asset custodian
      await db
        .update(assets)
        .set({
          status: 'ASSIGNED',
          currentCustodianEmployeeId: toEmployeeId,
          currentLocationId: toEmp?.locationId || null,
          currentDepartmentId: toEmp?.departmentId || null,
          condition: condition || 'GOOD',
          updatedAt: new Date(),
        })
        .where(eq(assets.id, assetId));
    } else {
      // Returned to company store
      await db
        .update(assets)
        .set({
          status: 'AVAILABLE',
          currentCustodianEmployeeId: null,
          condition: condition || 'GOOD',
          updatedAt: new Date(),
        })
        .where(eq(assets.id, assetId));
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'TRANSFER',
      module: 'ASSETS',
      tableName: 'asset_transfers',
      recordId: transfer.id,
      newState: transfer,
    });

    res.status(201).json(transfer);
  } catch (error: any) {
    console.error('Error executing transfer:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. ASSET RETURNS
// ==========================================
assetRouter.get('/returns/list', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assetReturns.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: assetReturns.id,
        returnNumber: assetReturns.returnNumber,
        assetId: assetReturns.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        categoryName: assetCategories.categoryName,
        employeeId: assetReturns.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        returnDate: assetReturns.returnDate,
        returnReason: assetReturns.returnReason,
        conditionAtReturn: assetReturns.conditionAtReturn,
        accessoriesReturned: assetReturns.accessoriesReturned,
        missingItems: assetReturns.missingItems,
        damageNoted: assetReturns.damageNoted,
        damageDeductionRequired: assetReturns.damageDeductionRequired,
        status: assetReturns.status,
        remarks: assetReturns.remarks,
        createdAt: assetReturns.createdAt,
      })
      .from(assetReturns)
      .innerJoin(assets, eq(assetReturns.assetId, assets.id))
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .innerJoin(employees, eq(assetReturns.employeeId, employees.id))
      .where(compCondition)
      .orderBy(desc(assetReturns.returnDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching returns:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/returns', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      assetId,
      employeeId,
      returnDate,
      returnReason,
      conditionAtReturn,
      accessoriesReturned,
      missingItems,
      damageNoted,
      damageDeductionRequired,
      remarks,
    } = req.body;

    if (!companyId || !assetId || !employeeId || !returnDate) {
      return res.status(400).json({ error: 'Company ID, Asset, Employee, and Return Date are required' });
    }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetReturns)
      .where(eq(assetReturns.companyId, companyId));

    const rtnNumber = `RTN-${new Date().getFullYear()}-${String(Number(countResult?.count || 0) + 1).padStart(4, '0')}`;

    // 1. Close out active assignment
    const [activeAsn] = await db
      .select()
      .from(assetAssignments)
      .where(
        and(
          eq(assetAssignments.assetId, assetId),
          eq(assetAssignments.employeeId, employeeId),
          eq(assetAssignments.status, 'ACTIVE')
        )
      )
      .limit(1);

    if (activeAsn) {
      await db
        .update(assetAssignments)
        .set({
          status: 'RETURNED',
          actualReturnDate: returnDate,
          conditionAtReturn: conditionAtReturn || 'GOOD',
          receivedByUserId: req.dbUser?.id || null,
          updatedAt: new Date(),
        })
        .where(eq(assetAssignments.id, activeAsn.id));
    }

    // 2. Insert Return Record
    const [ret] = await db
      .insert(assetReturns)
      .values({
        companyId,
        returnNumber: rtnNumber,
        assignmentId: activeAsn?.id || null,
        assetId,
        employeeId,
        returnDate,
        returnReason: returnReason || 'NORMAL',
        conditionAtReturn: conditionAtReturn || 'GOOD',
        accessoriesReturned: accessoriesReturned || null,
        missingItems: missingItems || null,
        damageNoted: Boolean(damageNoted),
        damageDeductionRequired: Boolean(damageDeductionRequired),
        receivedByUserId: req.dbUser?.id || null,
        status: 'COMPLETED',
        remarks: remarks || null,
      })
      .returning();

    // 3. Update asset master status
    const newStatus = damageNoted ? 'DAMAGED' : 'AVAILABLE';
    await db
      .update(assets)
      .set({
        status: newStatus,
        condition: conditionAtReturn || 'GOOD',
        currentCustodianEmployeeId: null,
        assignedQuantity: sql`greatest(0, ${assets.assignedQuantity} - 1)`,
        availableQuantity: sql`${assets.availableQuantity} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(assets.id, assetId));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'RETURN',
      module: 'ASSETS',
      tableName: 'asset_returns',
      recordId: ret.id,
      newState: ret,
    });

    res.status(201).json(ret);
  } catch (error: any) {
    console.error('Error processing return:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 7. DAMAGE & LOSS INCIDENT REPORTS
// ==========================================
assetRouter.get('/damage-loss/list', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assetDamageLossReports.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: assetDamageLossReports.id,
        incidentNumber: assetDamageLossReports.incidentNumber,
        incidentType: assetDamageLossReports.incidentType,
        assetId: assetDamageLossReports.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        employeeId: assetDamageLossReports.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        incidentDate: assetDamageLossReports.incidentDate,
        lastKnownLocation: assetDamageLossReports.lastKnownLocation,
        description: assetDamageLossReports.description,
        circumstances: assetDamageLossReports.circumstances,
        damageType: assetDamageLossReports.damageType,
        condition: assetDamageLossReports.condition,
        estimatedCost: assetDamageLossReports.estimatedRepairOrReplacementCost,
        actualCost: assetDamageLossReports.actualCost,
        policeReportReference: assetDamageLossReports.policeReportReference,
        investigationOutcome: assetDamageLossReports.investigationOutcome,
        financialRecoveryApproved: assetDamageLossReports.financialRecoveryApproved,
        recoveryAmount: assetDamageLossReports.recoveryAmount,
        status: assetDamageLossReports.status,
        remarks: assetDamageLossReports.remarks,
        createdAt: assetDamageLossReports.createdAt,
      })
      .from(assetDamageLossReports)
      .innerJoin(assets, eq(assetDamageLossReports.assetId, assets.id))
      .leftJoin(employees, eq(assetDamageLossReports.employeeId, employees.id))
      .where(compCondition)
      .orderBy(desc(assetDamageLossReports.incidentDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching damage/loss reports:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/damage-loss', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.assetId || !data.incidentType || !data.incidentDate || !data.description) {
      return res.status(400).json({ error: 'Company ID, Asset, Incident Type, Date, and Description are required' });
    }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetDamageLossReports)
      .where(eq(assetDamageLossReports.companyId, data.companyId));

    const prefix = data.incidentType === 'LOSS' ? 'LSS' : 'DMG';
    const incNumber = `${prefix}-${new Date().getFullYear()}-${String(Number(countResult?.count || 0) + 1).padStart(4, '0')}`;

    const [report] = await db
      .insert(assetDamageLossReports)
      .values({
        ...data,
        incidentNumber: incNumber,
        status: 'REPORTED',
      })
      .returning();

    // Update asset status
    const newStatus = data.incidentType === 'LOSS' ? 'LOST' : 'DAMAGED';
    await db
      .update(assets)
      .set({
        status: newStatus,
        condition: data.condition || (data.incidentType === 'LOSS' ? 'NON_FUNCTIONAL' : 'DAMAGED'),
        updatedAt: new Date(),
      })
      .where(eq(assets.id, data.assetId));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'INCIDENT_REPORT',
      module: 'ASSETS',
      tableName: 'asset_damage_loss_reports',
      recordId: report.id,
      newState: report,
    });

    res.status(201).json(report);
  } catch (error: any) {
    console.error('Error reporting damage/loss:', error);
    res.status(500).json({ error: error.message });
  }
});

// Resolve Incident & Optional Approved Payroll Recovery
assetRouter.post('/damage-loss/:id/resolve', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const {
      investigationOutcome,
      financialRecoveryApproved,
      recoveryAmount,
      recoveryPeriodId,
      remarks,
    } = req.body;

    const [report] = await db.select().from(assetDamageLossReports).where(eq(assetDamageLossReports.id, id));
    if (!report) return res.status(404).json({ error: 'Incident report not found' });

    let adjustmentId: string | null = null;

    // If financial recovery approved, integrate safely into Payroll Adjustment without touching engine directly
    if (financialRecoveryApproved && Number(recoveryAmount) > 0 && report.employeeId) {
      // Find open payroll period if not passed
      let periodId = recoveryPeriodId;
      if (!periodId) {
        const [openPeriod] = await db
          .select()
          .from(payrollPeriods)
          .where(and(eq(payrollPeriods.companyId, report.companyId), eq(payrollPeriods.status, 'OPEN')))
          .limit(1);
        periodId = openPeriod?.id;
      }

      if (periodId) {
        const adjNumber = `ADJ-AST-${Date.now().toString().slice(-5)}`;
        const [adjustment] = await db
          .insert(payrollAdjustments)
          .values({
            companyId: report.companyId,
            adjustmentNumber: adjNumber,
            employeeId: report.employeeId,
            payrollPeriodId: periodId,
            adjustmentType: 'DEDUCTION',
            amount: String(Number(recoveryAmount).toFixed(2)),
            reason: `Approved Asset Recovery for incident ${report.incidentNumber}: ${remarks || 'Damage/Loss deduction'}`,
            status: 'PENDING',
            requestedBy: req.dbUser?.id || null,
          })
          .returning();
        adjustmentId = adjustment.id;
      }
    }

    const [updated] = await db
      .update(assetDamageLossReports)
      .set({
        investigationOutcome,
        financialRecoveryApproved: Boolean(financialRecoveryApproved),
        recoveryAmount: recoveryAmount ? String(recoveryAmount) : '0.00',
        payrollAdjustmentId: adjustmentId,
        approvedByUserId: req.dbUser?.id || null,
        approvedAt: new Date(),
        status: 'RESOLVED',
        remarks: remarks || report.remarks,
        updatedAt: new Date(),
      })
      .where(eq(assetDamageLossReports.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error resolving incident:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 8. ASSET REPAIRS & MAINTENANCE
// ==========================================
assetRouter.get('/repairs/list', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assetRepairs.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: assetRepairs.id,
        repairNumber: assetRepairs.repairNumber,
        assetId: assetRepairs.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        problemDescription: assetRepairs.problemDescription,
        reportedDate: assetRepairs.reportedDate,
        vendorTechnician: assetRepairs.vendorTechnician,
        repairStartDate: assetRepairs.repairStartDate,
        repairEndDate: assetRepairs.repairEndDate,
        estimatedCost: assetRepairs.estimatedCost,
        actualCost: assetRepairs.actualCost,
        warrantyClaim: assetRepairs.warrantyClaim,
        repairDescription: assetRepairs.repairDescription,
        partsReplaced: assetRepairs.partsReplaced,
        conditionAfterRepair: assetRepairs.conditionAfterRepair,
        status: assetRepairs.status,
        remarks: assetRepairs.remarks,
        createdAt: assetRepairs.createdAt,
      })
      .from(assetRepairs)
      .innerJoin(assets, eq(assetRepairs.assetId, assets.id))
      .where(compCondition)
      .orderBy(desc(assetRepairs.reportedDate));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching repairs:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/repairs', async (req: AuthRequest, res) => {
  try {
    const data = req.body;
    if (!data.companyId || !data.assetId || !data.problemDescription || !data.reportedDate) {
      return res.status(400).json({ error: 'Company ID, Asset, Problem Description, and Reported Date are required' });
    }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetRepairs)
      .where(eq(assetRepairs.companyId, data.companyId));

    const repNumber = `REP-${new Date().getFullYear()}-${String(Number(countResult?.count || 0) + 1).padStart(4, '0')}`;

    const [repair] = await db
      .insert(assetRepairs)
      .values({
        ...data,
        repairNumber: repNumber,
        status: 'UNDER_REPAIR',
        approvedByUserId: req.dbUser?.id || null,
      })
      .returning();

    // Update asset master status
    await db
      .update(assets)
      .set({
        status: 'IN_REPAIR',
        condition: 'POOR',
        updatedAt: new Date(),
      })
      .where(eq(assets.id, data.assetId));

    res.status(201).json(repair);
  } catch (error: any) {
    console.error('Error creating repair record:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.put('/repairs/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body, updatedAt: new Date() };
    delete updateData.id;

    const [updated] = await db
      .update(assetRepairs)
      .set(updateData)
      .where(eq(assetRepairs.id, id))
      .returning();

    if (updated && (updated.status === 'REPAIRED' || updated.status === 'RETURNED_TO_STORE')) {
      await db
        .update(assets)
        .set({
          status: 'AVAILABLE',
          condition: updated.conditionAfterRepair || 'GOOD',
          updatedAt: new Date(),
        })
        .where(eq(assets.id, updated.assetId));
    }

    res.json(updated);
  } catch (error: any) {
    console.error('Error updating repair:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 9. ASSET CLEARANCE (SEPARATION INTEGRATION)
// ==========================================
assetRouter.get('/clearance/list', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const compCondition = companyId ? eq(assetClearanceRequests.companyId, companyId) : undefined;

    const list = await db
      .select({
        id: assetClearanceRequests.id,
        companyId: assetClearanceRequests.companyId,
        clearanceNumber: assetClearanceRequests.clearanceNumber,
        employeeId: assetClearanceRequests.employeeId,
        employeeName: sql<string>`concat(${employees.firstName}, ' ', coalesce(${employees.lastName}, ''))`,
        employeeCode: employees.employeeId,
        departmentName: departments.departmentName,
        separationDate: assetClearanceRequests.separationDate,
        status: assetClearanceRequests.status,
        totalAssetsIssued: assetClearanceRequests.totalAssetsIssued,
        returnedAssetsCount: assetClearanceRequests.returnedAssetsCount,
        pendingAssetsCount: assetClearanceRequests.pendingAssetsCount,
        exceptionReason: assetClearanceRequests.exceptionReason,
        clearedAt: assetClearanceRequests.clearedAt,
        remarks: assetClearanceRequests.remarks,
        createdAt: assetClearanceRequests.createdAt,
      })
      .from(assetClearanceRequests)
      .innerJoin(employees, eq(assetClearanceRequests.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .where(compCondition)
      .orderBy(desc(assetClearanceRequests.createdAt));

    res.json(list);
  } catch (error: any) {
    console.error('Error fetching clearance requests:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.get('/clearance/employee/:employeeId', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.params;

    // Find all active assets assigned to this employee
    const activeAssignments = await db
      .select({
        assignmentId: assetAssignments.id,
        assetId: assetAssignments.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        categoryName: assetCategories.categoryName,
        deviceType: assets.deviceType,
        serialNumber: assets.serialNumber,
        assignedDate: assetAssignments.assignedDate,
        condition: assetAssignments.conditionAtIssue,
        status: assetAssignments.status,
      })
      .from(assetAssignments)
      .innerJoin(assets, eq(assetAssignments.assetId, assets.id))
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .where(
        and(
          eq(assetAssignments.employeeId, employeeId),
          eq(assetAssignments.status, 'ACTIVE')
        )
      );

    res.json({
      employeeId,
      totalIssued: activeAssignments.length,
      activeItems: activeAssignments,
    });
  } catch (error: any) {
    console.error('Error fetching employee active assets for clearance:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/clearance', async (req: AuthRequest, res) => {
  try {
    const { companyId, employeeId, separationDate, remarks } = req.body;
    if (!companyId || !employeeId) {
      return res.status(400).json({ error: 'Company ID and Employee ID are required' });
    }

    // Count active items
    const activeAssignments = await db
      .select({ id: assetAssignments.id })
      .from(assetAssignments)
      .where(
        and(
          eq(assetAssignments.employeeId, employeeId),
          eq(assetAssignments.status, 'ACTIVE')
        )
      );

    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assetClearanceRequests)
      .where(eq(assetClearanceRequests.companyId, companyId));

    const clrNumber = `CLR-${new Date().getFullYear()}-${String(Number(countResult?.count || 0) + 1).padStart(4, '0')}`;

    const [clearance] = await db
      .insert(assetClearanceRequests)
      .values({
        companyId,
        clearanceNumber: clrNumber,
        employeeId,
        separationDate: separationDate || null,
        status: activeAssignments.length === 0 ? 'CLEARED' : 'PENDING',
        totalAssetsIssued: activeAssignments.length,
        returnedAssetsCount: 0,
        pendingAssetsCount: activeAssignments.length,
        clearedAt: activeAssignments.length === 0 ? new Date() : null,
        clearedByUserId: activeAssignments.length === 0 ? req.dbUser?.id || null : null,
        remarks: remarks || null,
      })
      .returning();

    res.status(201).json(clearance);
  } catch (error: any) {
    console.error('Error creating clearance request:', error);
    res.status(500).json({ error: error.message });
  }
});

assetRouter.post('/clearance/:id/complete', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { exceptionReason } = req.body;

    const [clr] = await db.select().from(assetClearanceRequests).where(eq(assetClearanceRequests.id, id));
    if (!clr) return res.status(404).json({ error: 'Clearance request not found' });

    const status = exceptionReason ? 'EXCEPTION_APPROVED' : 'CLEARED';

    const [updated] = await db
      .update(assetClearanceRequests)
      .set({
        status,
        exceptionReason: exceptionReason || null,
        exceptionApprovedByUserId: exceptionReason ? req.dbUser?.id || null : null,
        clearedAt: new Date(),
        clearedByUserId: req.dbUser?.id || null,
        pendingAssetsCount: 0,
        updatedAt: new Date(),
      })
      .where(eq(assetClearanceRequests.id, id))
      .returning();

    res.json(updated);
  } catch (error: any) {
    console.error('Error completing clearance:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 10. EMPLOYEE PROFILE INTEGRATION
// ==========================================
assetRouter.get('/employee/:employeeId', async (req: AuthRequest, res) => {
  try {
    const { employeeId } = req.params;

    const currentAssignments = await db
      .select({
        id: assetAssignments.id,
        assignmentNumber: assetAssignments.assignmentNumber,
        assetId: assetAssignments.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        categoryName: assetCategories.categoryName,
        deviceType: assets.deviceType,
        serialNumber: assets.serialNumber,
        assignedDate: assetAssignments.assignedDate,
        expectedReturnDate: assetAssignments.expectedReturnDate,
        conditionAtIssue: assetAssignments.conditionAtIssue,
        status: assetAssignments.status,
      })
      .from(assetAssignments)
      .innerJoin(assets, eq(assetAssignments.assetId, assets.id))
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .where(
        and(
          eq(assetAssignments.employeeId, employeeId),
          eq(assetAssignments.status, 'ACTIVE')
        )
      );

    const history = await db
      .select({
        id: assetAssignments.id,
        assignmentNumber: assetAssignments.assignmentNumber,
        assetId: assetAssignments.assetId,
        assetCode: assets.assetCode,
        assetName: assets.assetName,
        categoryName: assetCategories.categoryName,
        deviceType: assets.deviceType,
        assignedDate: assetAssignments.assignedDate,
        actualReturnDate: assetAssignments.actualReturnDate,
        conditionAtReturn: assetAssignments.conditionAtReturn,
        status: assetAssignments.status,
      })
      .from(assetAssignments)
      .innerJoin(assets, eq(assetAssignments.assetId, assets.id))
      .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .where(eq(assetAssignments.employeeId, employeeId))
      .orderBy(desc(assetAssignments.assignedDate));

    res.json({
      currentAssignments,
      history,
    });
  } catch (error: any) {
    console.error('Error fetching employee assets:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 12. SEED REALISTIC DEMO DATA FOR PHASE 11
// ==========================================
assetRouter.post('/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    const { companyId } = req.body;
    if (!companyId) return res.status(400).json({ error: 'Company ID is required' });

    // 1. Categories
    const categoriesSeed = [
      {
        companyId,
        categoryCode: 'CAT-IT-LAP',
        categoryName: 'IT & Laptops',
        description: 'Laptops, notebooks, executive workstations, and accessories.',
        assetType: 'SERIALIZED',
        requiresSerialNumber: true,
        requiresEmployeeAssignment: true,
        requiresClearance: true,
      },
      {
        companyId,
        categoryCode: 'CAT-MOB-SIM',
        categoryName: 'Mobile Phones & SIM Cards',
        description: 'Corporate mobile handsets, smartphones, and active telecom SIM cards.',
        assetType: 'SERIALIZED',
        requiresSerialNumber: true,
        requiresEmployeeAssignment: true,
        requiresClearance: true,
      },
      {
        companyId,
        categoryCode: 'CAT-VEH-FLEET',
        categoryName: 'Vehicles & Fleet',
        description: 'Company-owned and executive leased vehicles, sedans, pickups.',
        assetType: 'SERIALIZED',
        requiresSerialNumber: true,
        requiresRegistrationNumber: true,
        requiresEmployeeAssignment: true,
        requiresClearance: true,
      },
      {
        companyId,
        categoryCode: 'CAT-FUEL-CARD',
        categoryName: 'Fuel Cards',
        description: 'Authorized corporate fuel allocation cards with monthly quotas.',
        assetType: 'SERIALIZED',
        requiresSerialNumber: true,
        requiresEmployeeAssignment: true,
        requiresClearance: true,
      },
      {
        companyId,
        categoryCode: 'CAT-PPE-SAFETY',
        categoryName: 'Personal Protective Equipment (PPE)',
        description: 'Helmets, safety boots, high-vis vests, goggles, and ear protection.',
        assetType: 'NON_SERIALIZED_QUANTITY',
        requiresSerialNumber: false,
        requiresEmployeeAssignment: true,
        requiresClearance: true,
      },
      {
        companyId,
        categoryCode: 'CAT-UNIFORM',
        categoryName: 'Corporate & Factory Uniforms',
        description: 'Plant technical overalls, staff shirts, lab coats, and safety jackets.',
        assetType: 'NON_SERIALIZED_QUANTITY',
        requiresSerialNumber: false,
        requiresEmployeeAssignment: true,
        requiresClearance: false,
      },
      {
        companyId,
        categoryCode: 'CAT-TOOLS',
        categoryName: 'Tools & Plant Equipment',
        description: 'Testing multimeters, pneumatic wrenches, torque gauges, and toolkits.',
        assetType: 'SERIALIZED',
        requiresSerialNumber: true,
        requiresEmployeeAssignment: true,
        requiresClearance: true,
      },
    ];

    const categoryMap: Record<string, string> = {};

    for (const c of categoriesSeed) {
      const existing = await db
        .select()
        .from(assetCategories)
        .where(and(eq(assetCategories.companyId, companyId), eq(assetCategories.categoryCode, c.categoryCode)))
        .limit(1);

      if (existing.length > 0) {
        categoryMap[c.categoryCode] = existing[0].id;
      } else {
        const [inserted] = await db.insert(assetCategories).values(c).returning();
        categoryMap[c.categoryCode] = inserted.id;
      }
    }

    // 2. Fetch employees for assignments
    const companyEmployees = await db
      .select()
      .from(employees)
      .where(eq(employees.companyId, companyId))
      .limit(6);

    const emp1 = companyEmployees[0];
    const emp2 = companyEmployees[1];
    const emp3 = companyEmployees[2];

    // 3. Assets Seed List
    const assetsToSeed = [
      {
        companyId,
        assetCode: 'AST-000101',
        categoryId: categoryMap['CAT-IT-LAP'],
        assetName: 'Dell Latitude 5440 Core i7',
        deviceType: 'LAPTOP',
        manufacturer: 'Dell',
        brand: 'Dell Latitude',
        model: 'Latitude 5440',
        serialNumber: 'DL5440-SN-892110',
        identificationNumber: 'QR-IT-892110',
        specifications: {
          processor: 'Intel Core i7-1365U',
          ram: '32 GB DDR5',
          storage: '1 TB NVMe SSD',
          operatingSystem: 'Windows 11 Enterprise',
          macAddress: '00:1A:2B:3C:4D:5E',
          hostname: 'KHI-LPT-ZAHEER',
          antivirusInstalled: true,
        },
        purchaseDate: '2025-01-15',
        purchaseCost: '340000.00',
        supplierVendor: 'Inbox Business Technologies',
        warrantyStart: '2025-01-15',
        warrantyEnd: '2028-01-14',
        currentCustodianEmployeeId: emp1?.id || null,
        currentLocationId: emp1?.locationId || null,
        currentDepartmentId: emp1?.departmentId || null,
        status: 'ASSIGNED',
        condition: 'EXCELLENT',
      },
      {
        companyId,
        assetCode: 'AST-000102',
        categoryId: categoryMap['CAT-IT-LAP'],
        assetName: 'Lenovo ThinkPad T14s Gen 4',
        deviceType: 'LAPTOP',
        manufacturer: 'Lenovo',
        brand: 'ThinkPad',
        model: 'T14s Gen 4',
        serialNumber: 'TP14-SN-443219',
        identificationNumber: 'QR-IT-443219',
        specifications: {
          processor: 'AMD Ryzen 7 PRO 7840U',
          ram: '16 GB LPDDR5X',
          storage: '512 GB NVMe SSD',
          operatingSystem: 'Windows 11 Pro',
          hostname: 'KHI-LPT-AYESHA',
          antivirusInstalled: true,
        },
        purchaseDate: '2025-03-10',
        purchaseCost: '295000.00',
        supplierVendor: 'MegaPlus Pakistan',
        warrantyStart: '2025-03-10',
        warrantyEnd: '2028-03-09',
        currentCustodianEmployeeId: emp2?.id || null,
        currentLocationId: emp2?.locationId || null,
        currentDepartmentId: emp2?.departmentId || null,
        status: 'ASSIGNED',
        condition: 'GOOD',
      },
      {
        companyId,
        assetCode: 'AST-000103',
        categoryId: categoryMap['CAT-MOB-SIM'],
        assetName: 'Samsung Galaxy A54 5G + Jazz Postpaid',
        deviceType: 'MOBILE',
        manufacturer: 'Samsung',
        brand: 'Galaxy',
        model: 'A54 5G (128GB)',
        serialNumber: 'SM-A546E-78902',
        identificationNumber: 'IMEI-354928110948210',
        specifications: {
          imei1: '354928110948210',
          imei2: '354928110948211',
          msisdn: '+92 300 8219441',
          simNumber: 'SIM-899201-9941',
          networkCarrier: 'Jazz Corporate Postpaid',
        },
        purchaseDate: '2025-02-01',
        purchaseCost: '115000.00',
        supplierVendor: 'Airlink Communications',
        currentCustodianEmployeeId: emp1?.id || null,
        currentLocationId: emp1?.locationId || null,
        currentDepartmentId: emp1?.departmentId || null,
        status: 'ASSIGNED',
        condition: 'GOOD',
      },
      {
        companyId,
        assetCode: 'AST-000104',
        categoryId: categoryMap['CAT-VEH-FLEET'],
        assetName: 'Toyota Corolla Altis Grande 1.8 CVT',
        deviceType: 'VEHICLE',
        manufacturer: 'Toyota Indus Motors',
        brand: 'Corolla Altis Grande',
        model: 'Grande 1.8 FLX',
        serialNumber: '2ZR-FE-984421',
        identificationNumber: 'REG-BCX-892',
        specifications: {
          registrationNumber: 'BCX-892 (Sindh)',
          engineNumber: '2ZR-FE-984421',
          chassisNumber: 'NZE170-8472911',
          fuelType: 'PETROL',
          year: 2024,
          color: 'Super White',
          registrationExpiry: '2026-12-31',
          insuranceExpiry: '2026-06-30',
        },
        purchaseDate: '2024-04-15',
        purchaseCost: '7650000.00',
        supplierVendor: 'Toyota Indus Motor Company',
        currentCustodianEmployeeId: emp1?.id || null,
        currentLocationId: emp1?.locationId || null,
        currentDepartmentId: emp1?.departmentId || null,
        status: 'ASSIGNED',
        condition: 'EXCELLENT',
      },
      {
        companyId,
        assetCode: 'AST-000105',
        categoryId: categoryMap['CAT-FUEL-CARD'],
        assetName: 'PSO Corporate Fleet Fuel Card',
        deviceType: 'FUEL_CARD',
        manufacturer: 'Pakistan State Oil',
        brand: 'PSO Fleet Card',
        model: 'Platinum Executive',
        serialNumber: 'PSO-FLT-7049281',
        identificationNumber: '7049-2811-9042-8819',
        specifications: {
          cardNumber: '7049-2811-9042-8819',
          cardProvider: 'Pakistan State Oil (PSO)',
          monthlyLimitPkr: 45000,
          approvedLimitPkr: 45000,
          cardExpiry: '2027-12-31',
        },
        purchaseDate: '2024-05-01',
        purchaseCost: '0.00',
        supplierVendor: 'Pakistan State Oil',
        currentCustodianEmployeeId: emp1?.id || null,
        status: 'ASSIGNED',
        condition: 'GOOD',
      },
      {
        companyId,
        assetCode: 'AST-000106',
        categoryId: categoryMap['CAT-PPE-SAFETY'],
        assetName: 'Industrial Safety Kit (Hardhat, Boots, High-Vis)',
        deviceType: 'PPE',
        manufacturer: '3M / Delta Plus',
        brand: 'SafetyPro',
        model: 'Full Heavy Industry PPE Pack',
        isQuantityBased: false,
        specifications: {
          ppeType: 'Full Safety Pack',
          size: 'Boots Size 42 (UK 8)',
          safetyRating: 'EN 397 (Helmet) / EN ISO 20345 (Boots)',
        },
        purchaseDate: '2025-04-01',
        purchaseCost: '18500.00',
        supplierVendor: 'Safety First Industrial Supplies',
        currentCustodianEmployeeId: emp3?.id || null,
        status: 'ASSIGNED',
        condition: 'GOOD',
      },
      {
        companyId,
        assetCode: 'AST-000107',
        categoryId: categoryMap['CAT-TOOLS'],
        assetName: 'Fluke 87V Industrial True-RMS Multimeter',
        deviceType: 'TOOL',
        manufacturer: 'Fluke Corporation',
        brand: 'Fluke',
        model: '87V Heavy-Duty',
        serialNumber: 'FLK-87V-9428172',
        identificationNumber: 'TAG-TOOL-0042',
        specifications: {
          calibrationRequired: true,
          lastCalibrationDate: '2025-06-15',
          nextCalibrationDate: '2026-06-14',
          toolCategory: 'Electrical Diagnostic Testing',
        },
        purchaseDate: '2024-08-20',
        purchaseCost: '145000.00',
        supplierVendor: 'Testing Instruments Corp',
        currentCustodianEmployeeId: null,
        status: 'AVAILABLE',
        condition: 'EXCELLENT',
      },
      {
        companyId,
        assetCode: 'AST-000108',
        categoryId: categoryMap['CAT-IT-LAP'],
        assetName: 'HP EliteBook 840 G10 (In Storage)',
        deviceType: 'LAPTOP',
        manufacturer: 'HP',
        brand: 'EliteBook',
        model: '840 G10',
        serialNumber: 'HPEB-SN-990214',
        identificationNumber: 'QR-IT-990214',
        specifications: {
          processor: 'Intel Core i5-1340P',
          ram: '16 GB DDR5',
          storage: '512 GB SSD',
        },
        purchaseDate: '2025-05-10',
        purchaseCost: '260000.00',
        currentCustodianEmployeeId: null,
        status: 'AVAILABLE',
        condition: 'NEW',
      },
    ];

    for (const a of assetsToSeed) {
      const existing = await db
        .select()
        .from(assets)
        .where(and(eq(assets.companyId, companyId), eq(assets.assetCode, a.assetCode)))
        .limit(1);

      let assetId = existing[0]?.id;

      if (!assetId) {
        const [inserted] = await db.insert(assets).values(a).returning();
        assetId = inserted.id;

        // If assigned, create assignment record
        if (a.currentCustodianEmployeeId) {
          const asnNum = `ASN-2025-${a.assetCode.slice(-4)}`;
          await db.insert(assetAssignments).values({
            companyId,
            assignmentNumber: asnNum,
            assetId,
            employeeId: a.currentCustodianEmployeeId,
            assignedDate: a.purchaseDate || '2025-01-15',
            conditionAtIssue: a.condition as any,
            status: 'ACTIVE',
            employeeAcknowledged: true,
            acknowledgementDate: new Date(),
            remarks: 'Corporate asset issuance during technical onboarding.',
          });
        }
      }
    }

    res.json({ success: true, message: 'Phase 11 assets, categories, and assignments seeded successfully!' });
  } catch (error: any) {
    console.error('Error seeding asset demo data:', error);
    res.status(500).json({ error: error.message });
  }
});
