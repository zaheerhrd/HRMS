import { Router } from 'express';
import { and, desc, eq, sql, inArray, gte, lte, or, getTableColumns } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../db/index.ts';
import { formatDate } from '../utils/dateUtils.ts';
import {
  isInlinePreviewableMime,
  getPublicDocumentFileUrl,
  parseStoredFileDataUrl,
  sanitizeDocumentFileName,
  validateDocumentFileDataUrl,
} from '../utils/documentFile.ts';
import {
  companies,
  employees,
  departments,
  designations,
  users,
  documentCategories,
  employeeDocuments,
  documentVersions,
  documentExpiryAlerts,
  documentAccessLogs,
  documentRetentionPolicies,
  documentTemplates,
  employeeIdentityDocuments,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';

const verifierUsers = alias(users, 'verifier_users');
const uploaderUsers = alias(users, 'uploader_users');

export const documentRouter = Router();

// ==========================================
// HELPERS
// ==========================================

function maskDocumentNumber(num?: string | null, type?: string | null): string {
  if (!num) return '—';
  const clean = num.replace(/\D/g, '');
  if (clean.length === 13) {
    // Pakistani CNIC format 35201-1234567-1
    return `${clean.slice(0, 5)}-*****${clean.slice(10, 12)}-${clean.slice(12)}`;
  }
  if (num.length > 7) {
    return num.slice(0, 3) + '*****' + num.slice(-2);
  }
  return '*****';
}

function computeExpiryInfo(expiryDateStr?: string | null, hasExpiry: boolean = true) {
  if (!hasExpiry || !expiryDateStr) {
    return { daysToExpiry: null, expiryState: 'NO_EXPIRY' as const };
  }
  const exp = new Date(expiryDateStr);
  const now = new Date();
  const diff = exp.getTime() - now.getTime();
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  if (days < 0) {
    return { daysToExpiry: days, expiryState: 'EXPIRED' as const };
  } else if (days <= 30) {
    return { daysToExpiry: days, expiryState: 'EXPIRING_SOON' as const };
  }
  return { daysToExpiry: days, expiryState: 'VALID' as const };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canAccessDocumentCompany(req: AuthRequest, targetCompanyId?: string | null): boolean {
  if (!req.dbUser) return false;
  if (req.dbUser.isSuperAdmin) return true;
  if (!req.dbUser.companyId || !targetCompanyId) return true;
  return req.dbUser.companyId === targetCompanyId;
}

const { fileUrl: _employeeDocFileUrlCol, ...employeeDocPublicColumns } = getTableColumns(employeeDocuments);
const { fileUrl: _docVersionFileUrlCol, ...docVersionPublicColumns } = getTableColumns(documentVersions);


// ==========================================
// 1. DASHBOARD & STATS
// ==========================================
documentRouter.get('/dashboard-stats', async (req: AuthRequest, res) => {
  try {
    const companyId = req.query.companyId as string;
    const baseFilter = companyId ? eq(employeeDocuments.companyId, companyId) : undefined;

    const allDocs = await db
      .select({
        id: employeeDocuments.id,
        categoryCode: employeeDocuments.categoryCode,
        verificationStatus: employeeDocuments.verificationStatus,
        confidentialityLevel: employeeDocuments.confidentialityLevel,
        expiryDate: employeeDocuments.expiryDate,
        hasExpiry: employeeDocuments.hasExpiry,
        status: employeeDocuments.status,
        createdAt: employeeDocuments.createdAt,
      })
      .from(employeeDocuments)
      .where(baseFilter);

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let uploadedThisMonth = 0;
    let pendingVerification = 0;
    let verifiedDocuments = 0;
    let expiringIn30Days = 0;
    let expiringIn60Days = 0;
    let expiringIn90Days = 0;
    let expiredDocuments = 0;
    let confidentialCount = 0;

    const categoryCounts: Record<string, number> = {};

    for (const doc of allDocs) {
      if (doc.categoryCode) {
        categoryCounts[doc.categoryCode] = (categoryCounts[doc.categoryCode] || 0) + 1;
      }
      if (doc.verificationStatus === 'PENDING') pendingVerification++;
      if (doc.verificationStatus === 'VERIFIED') verifiedDocuments++;
      if (doc.confidentialityLevel !== 'NORMAL') confidentialCount++;

      if (doc.createdAt) {
        const cDate = new Date(doc.createdAt);
        if (cDate.getMonth() === currentMonth && cDate.getFullYear() === currentYear) {
          uploadedThisMonth++;
        }
      }

      if (doc.hasExpiry && doc.expiryDate) {
        const expDate = new Date(doc.expiryDate);
        const diffDays = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
          expiredDocuments++;
        } else if (diffDays <= 30) {
          expiringIn30Days++;
          expiringIn60Days++;
          expiringIn90Days++;
        } else if (diffDays <= 60) {
          expiringIn60Days++;
          expiringIn90Days++;
        } else if (diffDays <= 90) {
          expiringIn90Days++;
        }
      }
    }

    const allIdentityDocs = await db
      .select({
        id: employeeIdentityDocuments.id,
        verificationStatus: employeeIdentityDocuments.verificationStatus,
        expiryDate: employeeIdentityDocuments.expiryDate,
        createdAt: employeeIdentityDocuments.createdAt,
      })
      .from(employeeIdentityDocuments);

    categoryCounts['IDENTITY'] = (categoryCounts['IDENTITY'] || 0) + allIdentityDocs.length;
    for (const doc of allIdentityDocs) {
      if ((doc.verificationStatus || '').toUpperCase() === 'VERIFIED') verifiedDocuments++;
      else pendingVerification++;
      confidentialCount++;

      if (doc.expiryDate) {
        const expDate = new Date(doc.expiryDate);
        const diffDays = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
          expiredDocuments++;
        } else if (diffDays <= 30) {
          expiringIn30Days++;
          expiringIn60Days++;
          expiringIn90Days++;
        } else if (diffDays <= 60) {
          expiringIn60Days++;
          expiringIn90Days++;
        } else if (diffDays <= 90) {
          expiringIn90Days++;
        }
      }
    }

    // Check missing mandatory docs across active employees
    const allEmployees = await db
      .select({
        id: employees.id,
        employmentStatus: employees.employmentStatus,
      })
      .from(employees);

    const activeEmployees = allEmployees.filter(
      (e) => !e.employmentStatus || e.employmentStatus === 'ACTIVE' || e.employmentStatus === 'PROBATION'
    );

    // Get employees who have CNIC from either employeeDocuments or employeeIdentityDocuments
    const [cnicDocs, cnicIdentityDocs] = await Promise.all([
      db
        .select({ employeeId: employeeDocuments.employeeId })
        .from(employeeDocuments)
        .where(
          or(
            eq(employeeDocuments.categoryCode, 'IDENTITY'),
            sql`${employeeDocuments.documentType} ILIKE '%CNIC%'`
          )
        ),
      db
        .select({ employeeId: employeeIdentityDocuments.employeeId })
        .from(employeeIdentityDocuments)
        .where(
          or(
            eq(employeeIdentityDocuments.documentType, 'CNIC'),
            sql`${employeeIdentityDocuments.documentType} ILIKE '%CNIC%'`
          )
        ),
    ]);
    const employeesWithCnic = new Set([
      ...cnicDocs.map((d) => d.employeeId),
      ...cnicIdentityDocs.map((d) => d.employeeId),
    ]);
    const missingMandatoryCnicCount = activeEmployees.filter((e) => !employeesWithCnic.has(e.id)).length;

    // Get employees who have Contract/Appointment
    const contractDocs = await db
      .select({ employeeId: employeeDocuments.employeeId })
      .from(employeeDocuments)
      .where(
        or(
          eq(employeeDocuments.categoryCode, 'EMPLOYMENT'),
          sql`${employeeDocuments.documentType} ILIKE '%Appointment%' OR ${employeeDocuments.documentType} ILIKE '%Contract%'`
        )
      );
    const employeesWithContract = new Set(contractDocs.map((d) => d.employeeId));
    const missingContractsCount = activeEmployees.filter((e) => !employeesWithContract.has(e.id)).length;

    // Categories summary
    const categoriesList = await db.select().from(documentCategories).orderBy(documentCategories.displayOrder);
    const categoriesSummary = categoriesList.map((c) => ({
      categoryCode: c.categoryCode,
      categoryName: c.categoryName,
      count: categoryCounts[c.categoryCode] || 0,
    }));

    // Recent uploads
    const recentUploadsRaw = await db
      .select({
        doc: employeeDocuments,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(baseFilter)
      .orderBy(desc(employeeDocuments.createdAt))
      .limit(6);

    const recentUploads = recentUploadsRaw.map(({ doc, emp, dept, desig }) => {
      const exp = computeExpiryInfo(doc.expiryDate, doc.hasExpiry);
      return {
        ...doc,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeId,
        departmentName: dept?.departmentName || '—',
        designationName: desig?.designationName || '—',
        maskedDocumentNumber: maskDocumentNumber(doc.documentNumber, doc.documentType),
        daysToExpiry: exp.daysToExpiry,
        expiryState: exp.expiryState,
      };
    });

    // Urgent Alerts
    const alertsRaw = await db
      .select({
        alert: documentExpiryAlerts,
        doc: employeeDocuments,
        emp: employees,
      })
      .from(documentExpiryAlerts)
      .innerJoin(employeeDocuments, eq(documentExpiryAlerts.documentId, employeeDocuments.id))
      .innerJoin(employees, eq(documentExpiryAlerts.employeeId, employees.id))
      .where(eq(documentExpiryAlerts.alertStatus, 'PENDING'))
      .orderBy(desc(documentExpiryAlerts.alertDate))
      .limit(8);

    const urgentAlerts = alertsRaw.map(({ alert, doc, emp }) => ({
      ...alert,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      documentTitle: doc.documentTitle,
      documentType: doc.documentType,
    }));

    return res.json({
      totalDocuments: allDocs.length + allIdentityDocs.length,
      uploadedThisMonth,
      pendingVerification,
      verifiedDocuments,
      expiringIn30Days,
      expiringIn60Days,
      expiringIn90Days,
      expiredDocuments,
      missingMandatoryCnicCount,
      missingContractsCount,
      confidentialCount,
      categoriesSummary,
      recentUploads,
      urgentAlerts,
    });
  } catch (error: any) {
    console.error('Error fetching document dashboard stats:', error);
    return res.status(500).json({ error: error.message || 'Failed to load dashboard stats' });
  }
});

// ==========================================
// 2. DOCUMENT CATEGORIES
// ==========================================
const DEFAULT_DOCUMENT_CATEGORIES = [
  {
    categoryCode: 'IDENTITY',
    categoryName: 'Identity & Personal Documents',
    description: 'Government issued identity, CNIC, Passport, Family Registration Certificates (FRC), Police Clearance',
    groupName: 'Identity & Personal',
    isMandatory: true,
    requiresExpiry: true,
    defaultAlertDays: 60,
    confidentialityDefault: 'HIGHLY_CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf,image/jpeg,image/png',
    maxFileSizeMb: 5,
    requiresVerification: true,
    allowEmployeeUpload: true,
    displayOrder: 1,
  },
  {
    categoryCode: 'EMPLOYMENT',
    categoryName: 'Employment Contracts & Agreements',
    description: 'Official employment contracts, Appointment letters, Job Offer letters, NDAs, Code of Conduct signoffs',
    groupName: 'Employment & Legal',
    isMandatory: true,
    requiresExpiry: true,
    defaultAlertDays: 30,
    confidentialityDefault: 'CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf',
    maxFileSizeMb: 10,
    requiresVerification: true,
    allowEmployeeUpload: false,
    displayOrder: 2,
  },
  {
    categoryCode: 'SALARY_COMP',
    categoryName: 'Salary, Compensation & Tax',
    description: 'Annual increment letters, Salary revisions, Bank verification letters, Tax deductions (FBR), EOBI/PESSI registration cards',
    groupName: 'Compensation & Benefits',
    isMandatory: false,
    requiresExpiry: false,
    defaultAlertDays: 0,
    confidentialityDefault: 'CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf',
    maxFileSizeMb: 10,
    requiresVerification: true,
    allowEmployeeUpload: false,
    displayOrder: 3,
  },
  {
    categoryCode: 'MOVEMENT',
    categoryName: 'Career, Movement & Promotions',
    description: 'Promotion orders, Department transfer notices, Designation changes, Secondment & Deputation documents',
    groupName: 'Career & Movement',
    isMandatory: false,
    requiresExpiry: false,
    defaultAlertDays: 0,
    confidentialityDefault: 'CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf',
    maxFileSizeMb: 10,
    requiresVerification: true,
    allowEmployeeUpload: false,
    displayOrder: 4,
  },
  {
    categoryCode: 'DISCIPLINARY',
    categoryName: 'Conduct, Disciplinary & Inquiry',
    description: 'Show Cause Notices (SCN), Explanation letters, Warning letters, Inquiry committee reports, Disciplinary penalty orders',
    groupName: 'Conduct & Discipline',
    isMandatory: false,
    requiresExpiry: true,
    defaultAlertDays: 30,
    confidentialityDefault: 'RESTRICTED',
    allowedMimeTypes: 'application/pdf',
    maxFileSizeMb: 15,
    requiresVerification: true,
    allowEmployeeUpload: false,
    displayOrder: 5,
  },
  {
    categoryCode: 'EDUCATIONAL',
    categoryName: 'Educational & Academic Degrees',
    description: 'Matriculation/SSC, Intermediate/HSSC, Bachelor degrees, Master degrees, Transcripts, HEC Attestations',
    groupName: 'Qualifications',
    isMandatory: true,
    requiresExpiry: false,
    defaultAlertDays: 0,
    confidentialityDefault: 'NORMAL',
    allowedMimeTypes: 'application/pdf,image/jpeg',
    maxFileSizeMb: 10,
    requiresVerification: true,
    allowEmployeeUpload: true,
    displayOrder: 6,
  },
  {
    categoryCode: 'TRAINING_CERT',
    categoryName: 'Certifications & Technical Training',
    description: 'Forklift operator licenses, ISO 9001/45001 certificates, First Aid certifications, Polymer processing courses',
    groupName: 'Training & Skill',
    isMandatory: false,
    requiresExpiry: true,
    defaultAlertDays: 45,
    confidentialityDefault: 'NORMAL',
    allowedMimeTypes: 'application/pdf,image/jpeg',
    maxFileSizeMb: 10,
    requiresVerification: true,
    allowEmployeeUpload: true,
    displayOrder: 7,
  },
  {
    categoryCode: 'HEALTH_MEDICAL',
    categoryName: 'Occupational Health & Medical',
    description: 'Pre-employment fitness certificates, Audiometry audiograms, Spirometry lung function tests, Injury medical records',
    groupName: 'Safety & Health',
    isMandatory: false,
    requiresExpiry: true,
    defaultAlertDays: 30,
    confidentialityDefault: 'HIGHLY_CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf,image/jpeg',
    maxFileSizeMb: 15,
    requiresVerification: true,
    allowEmployeeUpload: true,
    displayOrder: 8,
  },
  {
    categoryCode: 'SEPARATION',
    categoryName: 'Exit, Separation & Clearance',
    description: 'Resignation letters, Clearance forms, Experience certificates, Final settlement receipts, Relieving orders',
    groupName: 'Exit & Separation',
    isMandatory: false,
    requiresExpiry: false,
    defaultAlertDays: 0,
    confidentialityDefault: 'CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf',
    maxFileSizeMb: 10,
    requiresVerification: true,
    allowEmployeeUpload: false,
    displayOrder: 9,
  },
  {
    categoryCode: 'EMPLOYEE_UPLOADED',
    categoryName: 'Employee Self-Service (ESS) Uploads',
    description: 'Utility bills for address verification, Marriage certificates, Child birth certificates (NADRA B-Form), Driving licenses',
    groupName: 'Employee Self-Service',
    isMandatory: false,
    requiresExpiry: false,
    defaultAlertDays: 0,
    confidentialityDefault: 'CONFIDENTIAL',
    allowedMimeTypes: 'application/pdf,image/jpeg,image/png',
    maxFileSizeMb: 5,
    requiresVerification: true,
    allowEmployeeUpload: true,
    displayOrder: 10,
  },
];

let seedCategoriesPromise: Promise<void> | null = null;
async function ensureDefaultDocumentCategories() {
  if (!seedCategoriesPromise) {
    seedCategoriesPromise = (async () => {
      const existing = await db.select({ id: documentCategories.id }).from(documentCategories).limit(1);
      if (existing.length === 0) {
        for (const cat of DEFAULT_DOCUMENT_CATEGORIES) {
          await db.insert(documentCategories).values(cat as any);
        }
      }
    })().catch((err) => {
      seedCategoriesPromise = null;
      throw err;
    });
  }
  await seedCategoriesPromise;
}

documentRouter.get('/categories', async (req: AuthRequest, res) => {
  try {
    await ensureDefaultDocumentCategories();
    const categories = await db
      .select()
      .from(documentCategories)
      .orderBy(documentCategories.displayOrder);

    // Get counts
    const docCounts = await db
      .select({
        categoryCode: employeeDocuments.categoryCode,
        count: sql<number>`count(*)::int`,
      })
      .from(employeeDocuments)
      .groupBy(employeeDocuments.categoryCode);

    const countsMap = new Map(docCounts.map((c) => [c.categoryCode, Number(c.count)]));

    const result = categories.map((cat) => ({
      ...cat,
      documentCount: countsMap.get(cat.categoryCode) || 0,
    }));

    return res.json(result);
  } catch (error: any) {
    console.error('Error fetching document categories:', error);
    return res.status(500).json({ error: error.message });
  }
});

documentRouter.post('/categories', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      categoryCode,
      categoryName,
      description,
      groupName,
      isMandatory,
      requiresExpiry,
      defaultAlertDays,
      confidentialityDefault,
      allowedMimeTypes,
      maxFileSizeMb,
      requiresVerification,
      allowEmployeeUpload,
      displayOrder,
    } = req.body;

    const [category] = await db
      .insert(documentCategories)
      .values({
        companyId,
        categoryCode: categoryCode.toUpperCase(),
        categoryName,
        description,
        groupName: groupName || 'General Documents',
        isMandatory: isMandatory ?? false,
        requiresExpiry: requiresExpiry ?? false,
        defaultAlertDays: defaultAlertDays ?? 30,
        confidentialityDefault: confidentialityDefault || 'NORMAL',
        allowedMimeTypes: allowedMimeTypes || 'application/pdf,image/jpeg,image/png',
        maxFileSizeMb: maxFileSizeMb ?? 10,
        requiresVerification: requiresVerification ?? true,
        allowEmployeeUpload: allowEmployeeUpload ?? true,
        displayOrder: displayOrder ?? 0,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'DOCUMENTS',
      tableName: 'document_categories',
      recordId: category.id,
      newState: { categoryCode: category.categoryCode, categoryName: category.categoryName },
    });

    return res.status(201).json(category);
  } catch (error: any) {
    console.error('Error creating document category:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 3. EMPLOYEE DOCUMENTS (REGISTER & CRUD)
// ==========================================
documentRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      categoryId,
      categoryCode,
      verificationStatus,
      confidentialityLevel,
      relatedModule,
      expiryState,
      search,
    } = req.query as Record<string, string>;

    let query = db
      .select({
        doc: employeeDocPublicColumns,
        hasStoredFile: sql<boolean>`(${employeeDocuments.fileUrl} LIKE 'data:%' AND ${employeeDocuments.fileUrl} LIKE '%;base64,%') OR (${employeeDocuments.fileUrl} LIKE '/api/documents/letters/%')`,
        letterFileUrl: sql<string | null>`CASE WHEN ${employeeDocuments.fileUrl} LIKE '/api/documents/letters/%' THEN ${employeeDocuments.fileUrl} ELSE NULL END`,
        emp: employees,
        dept: departments,
        desig: designations,
        cat: documentCategories,
        verifier: verifierUsers,
        uploader: uploaderUsers,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(documentCategories, eq(employeeDocuments.categoryId, documentCategories.id))
      .leftJoin(verifierUsers, eq(employeeDocuments.verifiedBy, verifierUsers.id))
      .leftJoin(uploaderUsers, eq(employeeDocuments.uploadedByUserId, uploaderUsers.id))
      .orderBy(desc(employeeDocuments.createdAt));

    const conditions: any[] = [];

    if (companyId) conditions.push(eq(employeeDocuments.companyId, companyId));
    if (employeeId) conditions.push(eq(employeeDocuments.employeeId, employeeId));
    if (categoryId) conditions.push(eq(employeeDocuments.categoryId, categoryId));
    if (categoryCode) conditions.push(eq(employeeDocuments.categoryCode, categoryCode));
    if (verificationStatus) conditions.push(eq(employeeDocuments.verificationStatus, verificationStatus));
    if (confidentialityLevel) conditions.push(eq(employeeDocuments.confidentialityLevel, confidentialityLevel));
    if (relatedModule) conditions.push(eq(employeeDocuments.relatedModule, relatedModule));

    if (search) {
      const term = `%${search}%`;
      conditions.push(
        or(
          sql`${employeeDocuments.documentTitle} ILIKE ${term}`,
          sql`${employeeDocuments.documentReference} ILIKE ${term}`,
          sql`${employeeDocuments.documentNumber} ILIKE ${term}`,
          sql`${employeeDocuments.documentType} ILIKE ${term}`,
          sql`${employees.firstName} ILIKE ${term}`,
          sql`${employees.lastName} ILIKE ${term}`,
          sql`${employees.employeeId} ILIKE ${term}`
        )
      );
    }

    const rows = conditions.length > 0 ? await query.where(and(...conditions)) : await query;

    const results = rows.map(({ doc, hasStoredFile, letterFileUrl, emp, dept, desig, cat, verifier, uploader }) => {
      const exp = computeExpiryInfo(doc.expiryDate, doc.hasExpiry);
      const fileInfo = getPublicDocumentFileUrl(doc.id, {
        rawFileUrl: letterFileUrl,
        hasStoredFile: Boolean(hasStoredFile),
      });
      return {
        ...doc,
        fileUrl: fileInfo.fileUrl,
        hasStoredFile: fileInfo.hasStoredFile,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeId,
        departmentName: dept?.departmentName || '—',
        designationName: desig?.designationName || '—',
        categoryName: cat?.categoryName || doc.categoryCode || 'General',
        verifiedByName: verifier ? `${verifier.firstName} ${verifier.lastName}`.trim() : null,
        uploadedByName: uploader ? `${uploader.firstName} ${uploader.lastName}`.trim() : null,
        maskedDocumentNumber: maskDocumentNumber(doc.documentNumber, doc.documentType),
        daysToExpiry: exp.daysToExpiry,
        expiryState: exp.expiryState,
      };
    });

    let identityResults: any[] = [];
    if (!categoryCode || categoryCode === 'IDENTITY') {
      const idConditions: any[] = [];
      if (companyId) idConditions.push(eq(employees.companyId, companyId));
      if (employeeId) idConditions.push(eq(employeeIdentityDocuments.employeeId, employeeId));
      if (verificationStatus) idConditions.push(sql`UPPER(${employeeIdentityDocuments.verificationStatus}) = UPPER(${verificationStatus})`);
      if (search) {
        const term = `%${search}%`;
        idConditions.push(
          or(
            sql`${employeeIdentityDocuments.documentNumber} ILIKE ${term}`,
            sql`${employeeIdentityDocuments.documentType} ILIKE ${term}`,
            sql`${employees.firstName} ILIKE ${term}`,
            sql`${employees.lastName} ILIKE ${term}`,
            sql`${employees.employeeId} ILIKE ${term}`
          )
        );
      }

      const idRows = await db
        .select({
          idDoc: employeeIdentityDocuments,
          emp: employees,
          dept: departments,
          desig: designations,
        })
        .from(employeeIdentityDocuments)
        .innerJoin(employees, eq(employeeIdentityDocuments.employeeId, employees.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .where(idConditions.length > 0 ? and(...idConditions) : undefined);

      identityResults = idRows.map(({ idDoc, emp, dept, desig }) => {
        const exp = computeExpiryInfo(idDoc.expiryDate, !!idDoc.expiryDate);
        return {
          id: idDoc.id,
          companyId: emp.companyId,
          employeeId: idDoc.employeeId,
          categoryId: 'identity-cat-uuid',
          categoryCode: 'IDENTITY',
          categoryName: 'Identity & Legal',
          documentType: idDoc.documentType || 'CNIC',
          documentTitle: `${idDoc.documentType || 'CNIC'} - ${emp.fullName || `${emp.firstName} ${emp.lastName}`.trim()}`,
          documentReference: `ID-${idDoc.documentNumber}`,
          documentNumber: idDoc.documentNumber,
          issueDate: idDoc.issueDate,
          expiryDate: idDoc.expiryDate,
          hasExpiry: !!idDoc.expiryDate,
          issuingAuthority: idDoc.issuingAuthority || 'NADRA',
          verificationStatus: (idDoc.verificationStatus || 'Verified').toUpperCase(),
          confidentialityLevel: 'CONFIDENTIAL',
          fileUrl: getPublicDocumentFileUrl(idDoc.id, { rawFileUrl: idDoc.documentFileUrl }).fileUrl,
          hasStoredFile: getPublicDocumentFileUrl(idDoc.id, { rawFileUrl: idDoc.documentFileUrl }).hasStoredFile,
          fileName: `${idDoc.documentType || 'CNIC'}_${emp.employeeId}.pdf`,
          fileSizeKb: 120,
          fileMimeType: 'application/pdf',
          versionNumber: 1,
          relatedModule: 'PERSONNEL',
          remarks: idDoc.remarks,
          status: 'ACTIVE',
          createdAt: idDoc.createdAt,
          updatedAt: idDoc.createdAt,
          employeeName: emp.fullName || `${emp.firstName} ${emp.lastName}`.trim(),
          employeeCode: emp.employeeId,
          departmentName: dept?.departmentName || '—',
          designationName: desig?.designationName || '—',
          verifiedByName: 'NADRA Integration',
          uploadedByName: 'System Importer',
          maskedDocumentNumber: maskDocumentNumber(idDoc.documentNumber, idDoc.documentType),
          daysToExpiry: exp.daysToExpiry,
          expiryState: exp.expiryState,
        };
      });
    }

    const combinedResults = [...results, ...identityResults];

    // Client-side expiryState filter if requested
    const filteredResults = expiryState
      ? combinedResults.filter((r) => r.expiryState === expiryState)
      : combinedResults;

    return res.json(filteredResults);
  } catch (error: any) {
    console.error('Error fetching documents:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Upload / Create Document
documentRouter.post('/', async (req: AuthRequest, res) => {
  try {
    const {
      companyId,
      employeeId,
      categoryId,
      categoryCode,
      documentType,
      documentTitle,
      documentNumber,
      description,
      issuingAuthority,
      issueDate,
      effectiveDate,
      expiryDate,
      hasExpiry,
      fileDataUrl,
      fileName,
      fileMimeType,
      verificationStatus,
      confidentialityLevel,
      relatedModule,
      relatedRecordId,
      relatedRecordReference,
      uploadedByRole,
      remarks,
    } = req.body;

    if (!employeeId || !documentType || !documentTitle) {
      return res.status(400).json({ error: 'Employee, Document Type, and Document Title are required.' });
    }

    if (!UUID_REGEX.test(employeeId)) {
      return res.status(400).json({ error: 'Invalid employee ID format.' });
    }

    const [employeeRow] = await db
      .select({ id: employees.id, companyId: employees.companyId })
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!employeeRow) {
      return res.status(404).json({ error: 'Selected employee was not found.' });
    }

    const effectiveCompanyId = companyId || employeeRow.companyId || null;
    if (!canAccessDocumentCompany(req, effectiveCompanyId)) {
      return res.status(403).json({ error: 'You do not have permission to upload documents for this company.' });
    }

    // Validate real file bytes (allowlisted MIME, max 15 MB, magic-byte check)
    const validatedFile = validateDocumentFileDataUrl(fileDataUrl, fileName, fileMimeType);
    if (!validatedFile.ok) {
      return res.status(400).json({ error: validatedFile.error });
    }

    // Generate reference DOC-YYYY-XXXX
    const year = new Date().getFullYear();
    const countRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(employeeDocuments);
    const nextSeq = (countRes[0]?.count || 0) + 1;
    const documentReference = `DOC-${year}-${String(nextSeq).padStart(4, '0')}`;

    // Insert Document with real validated file bytes stored in file_url
    const [createdDoc] = await db
      .insert(employeeDocuments)
      .values({
        companyId: effectiveCompanyId,
        employeeId,
        documentReference,
        categoryId: categoryId || null,
        categoryCode: categoryCode || 'GENERAL',
        documentType,
        documentTitle,
        documentNumber,
        description,
        issuingAuthority,
        issueDate: issueDate || null,
        effectiveDate: effectiveDate || null,
        expiryDate: hasExpiry ? (expiryDate || null) : null,
        hasExpiry: hasExpiry ?? (Boolean(expiryDate)),
        fileUrl: validatedFile.dataUrl,
        fileName: validatedFile.fileName,
        fileSizeBytes: validatedFile.fileSizeBytes,
        fileMimeType: validatedFile.mimeType,
        verificationStatus: verificationStatus || 'PENDING',
        confidentialityLevel: confidentialityLevel || 'NORMAL',
        currentVersionNumber: 1,
        relatedModule: relatedModule || 'EMPLOYEE_MASTER',
        relatedRecordId: relatedRecordId || null,
        relatedRecordReference: relatedRecordReference || null,
        uploadedByUserId: req.dbUser?.id || null,
        uploadedByRole: uploadedByRole || 'HR_STAFF',
        remarks,
        status: 'ACTIVE',
      })
      .returning();

    // Create Initial Version 1 with the real stored bytes
    await db.insert(documentVersions).values({
      documentId: createdDoc.id,
      versionNumber: 1,
      fileUrl: validatedFile.dataUrl,
      fileName: validatedFile.fileName,
      fileSizeBytes: validatedFile.fileSizeBytes,
      fileMimeType: validatedFile.mimeType,
      changeReason: 'Initial document upload',
      uploadedByUserId: req.dbUser?.id || null,
    });

    // If document has expiry date, schedule alerts
    if (createdDoc.hasExpiry && createdDoc.expiryDate) {
      const expDate = new Date(createdDoc.expiryDate);
      const thresholds = [90, 60, 30, 15, 7];
      for (const t of thresholds) {
        const aDate = new Date(expDate);
        aDate.setDate(aDate.getDate() - t);
        await db.insert(documentExpiryAlerts).values({
          documentId: createdDoc.id,
          employeeId: createdDoc.employeeId,
          alertDaysThreshold: t,
          alertDate: aDate.toISOString().split('T')[0],
          expiryDate: createdDoc.expiryDate,
          alertStatus: 'PENDING',
        });
      }
    }

    // If CNIC, sync with employeeIdentityDocuments if needed
    if (documentType.toUpperCase().includes('CNIC') && documentNumber) {
      try {
        const existingIdentities = await db
          .select()
          .from(employeeIdentityDocuments)
          .where(
            and(
              eq(employeeIdentityDocuments.employeeId, employeeId),
              eq(employeeIdentityDocuments.documentType, 'CNIC')
            )
          )
          .limit(1);

        if (existingIdentities.length > 0) {
          await db
            .update(employeeIdentityDocuments)
            .set({
              documentNumber,
              expiryDate: createdDoc.expiryDate || null,
            })
            .where(eq(employeeIdentityDocuments.id, existingIdentities[0].id));
        } else {
          await db.insert(employeeIdentityDocuments).values({
            employeeId,
            documentType: 'CNIC',
            documentNumber,
            issuingAuthority: issuingAuthority || 'NADRA',
            issueDate: issueDate || null,
            expiryDate: createdDoc.expiryDate || null,
          });
        }
      } catch (err) {
        console.warn('CNIC sync warning:', err);
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'DOCUMENTS',
      tableName: 'employee_documents',
      recordId: createdDoc.id,
      newState: {
        documentReference,
        documentTitle,
        employeeId,
        fileName: validatedFile.fileName,
        fileMimeType: validatedFile.mimeType,
        fileSizeBytes: validatedFile.fileSizeBytes,
      },
    });

    const { fileUrl: _createdRawFileUrl, ...safeCreatedDoc } = createdDoc;
    return res.status(201).json({
      ...safeCreatedDoc,
      fileUrl: `/api/documents/${encodeURIComponent(createdDoc.id)}/file`,
      hasStoredFile: true,
    });
  } catch (error: any) {
    console.error('Error creating document:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 4. OFFICIAL LETTER GENERATION ENGINE
// ==========================================
documentRouter.post('/generate-letter', async (req: AuthRequest, res) => {
  try {
    const {
      employeeId,
      templateType,
      templateId,
      letterHtml,
      subject,
      customFields,
      effectiveDate,
      issuingAuthority,
      confidentialityLevel,
    } = req.body;

    if (!employeeId || (!templateType && !templateId)) {
      return res.status(400).json({ error: 'Employee and Template are required.' });
    }

    // Retrieve Employee Master Data
    const empRows = await db
      .select({
        emp: employees,
        dept: departments,
        desig: designations,
        comp: companies,
        cnicDoc: employeeIdentityDocuments.documentNumber,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(
        employeeIdentityDocuments,
        and(
          eq(employees.id, employeeIdentityDocuments.employeeId),
          eq(employeeIdentityDocuments.documentType, 'CNIC')
        )
      )
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (empRows.length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const { emp, dept, desig, comp, cnicDoc } = empRows[0];
    const companyName = comp?.legalName || comp?.companyName || 'Corporate HR';
    const empFullName = `${emp.firstName} ${emp.lastName}`.trim();
    const empCode = emp.employeeId;
    const departmentName = dept?.departmentName || 'Operations';
    const designationName = desig?.designationName || 'Staff Member';
    const cnicNumber = cnicDoc || (emp as any).cnicNumber || (emp as any).cnic || 'Not Recorded';
    const dateOfJoining = emp.joiningDate ? formatDate(emp.joiningDate) : 'N/A';
    const effDateFormatted = effectiveDate ? formatDate(effectiveDate) : formatDate(new Date());

    // Generate Document Reference
    const year = new Date().getFullYear();
    const countRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(employeeDocuments);
    const nextSeq = (countRes[0]?.count || 0) + 1;
    const documentReference = `LTR-${year}-${String(nextSeq).padStart(4, '0')}`;

    // Query Document Template if templateId or templateType provided
    let docTemplate: any = null;
    if (templateId) {
      const found = await db
        .select()
        .from(documentTemplates)
        .where(eq(documentTemplates.id, templateId))
        .limit(1);
      if (found.length > 0) docTemplate = found[0];
    }
    if (!docTemplate && templateType) {
      const found = await db
        .select()
        .from(documentTemplates)
        .where(
          and(
            eq(documentTemplates.companyId, emp.companyId),
            or(
              eq(documentTemplates.templateCode, templateType),
              eq(documentTemplates.templateCode, templateType.toUpperCase())
            )
          )
        )
        .limit(1);
      if (found.length > 0) {
        docTemplate = found[0];
      } else {
        // Fallback without company filter
        const anyFound = await db
          .select()
          .from(documentTemplates)
          .where(
            or(
              eq(documentTemplates.templateCode, templateType),
              eq(documentTemplates.templateCode, templateType.toUpperCase())
            )
          )
          .limit(1);
        if (anyFound.length > 0) docTemplate = anyFound[0];
      }
    }

    const fields = customFields || {};

    let categoryCode = 'EMPLOYMENT';
    let documentType = docTemplate?.documentType || 'Appointment Letter';
    let documentTitle = docTemplate
      ? `${docTemplate.templateName} - ${empFullName} (${empCode})`
      : `${documentType} - ${empFullName}`;
    let letterBodyHtml = '';

    // Determine category from document type
    const docTypeLower = (documentType || '').toLowerCase();
    if (docTypeLower.includes('warning') || docTypeLower.includes('show cause') || docTypeLower.includes('cause') || docTypeLower.includes('discipline')) {
      categoryCode = 'DISCIPLINARY';
    } else if (docTypeLower.includes('salary') || docTypeLower.includes('increment') || docTypeLower.includes('compensation')) {
      categoryCode = 'SALARY_COMP';
    } else if (docTypeLower.includes('transfer') || docTypeLower.includes('promotion') || docTypeLower.includes('posting')) {
      categoryCode = 'MOVEMENT';
    } else if (docTypeLower.includes('experience') || docTypeLower.includes('relieving') || docTypeLower.includes('service') || docTypeLower.includes('separation')) {
      categoryCode = 'SEPARATION';
    }

    // Helper token replacer
    const replaceToken = (text: string, token: string, value: string) => {
      const regex = new RegExp(`\\{\\{${token}\\}\\}`, 'gi');
      return text.replace(regex, value);
    };

    if (letterHtml && typeof letterHtml === 'string' && letterHtml.trim().length > 0) {
      // Direct customized HTML supplied by user in letter generator
      letterBodyHtml = replaceToken(letterHtml, 'reference_no', documentReference);
      letterBodyHtml = replaceToken(letterBodyHtml, 'effective_date', effDateFormatted);
    } else if (docTemplate && docTemplate.templateContent) {
      // Interpolate tokens from dynamic template
      let content = docTemplate.templateContent;
      content = replaceToken(content, 'company_name', companyName);
      content = replaceToken(content, 'reference_no', documentReference);
      content = replaceToken(content, 'effective_date', effDateFormatted);
      content = replaceToken(content, 'joining_date', dateOfJoining);
      content = replaceToken(content, 'employee_name', empFullName);
      content = replaceToken(content, 'employee_id', empCode);
      content = replaceToken(content, 'cnic', cnicNumber);
      content = replaceToken(content, 'department', departmentName);
      content = replaceToken(content, 'designation', designationName);
      content = replaceToken(content, 'reporting_manager', issuingAuthority || companyName);
      content = replaceToken(content, 'salary', fields.salary ? Number(fields.salary).toLocaleString() : '65,000');
      content = replaceToken(content, 'probation_months', String(fields.probationMonths || 3));
      content = replaceToken(content, 'increment_amount', fields.incrementAmount ? Number(fields.incrementAmount).toLocaleString() : '10,000');
      content = replaceToken(content, 'new_salary', fields.newSalary ? Number(fields.newSalary).toLocaleString() : '85,000');
      content = replaceToken(content, 'rating', fields.rating || 'Exceeds Expectations (4.2/5)');
      content = replaceToken(content, 'new_designation', fields.newDesignation || 'Senior Team Lead');
      content = replaceToken(content, 'new_department', fields.newDepartment || 'Production Operations');
      content = replaceToken(content, 'misconduct_type', fields.misconductType || 'Unpunctuality / Habitual Late Coming');
      content = replaceToken(content, 'incident_summary', fields.incidentSummary || 'Misconduct details recorded.');

      // Any additional custom field values
      Object.keys(fields).forEach((k) => {
        if (fields[k] !== undefined && fields[k] !== null) {
          content = replaceToken(content, k, String(fields[k]));
        }
      });

      letterBodyHtml = content;
    } else {
      // Fallback switch
      switch (templateType) {
        case 'APPOINTMENT':
          documentType = 'Appointment Letter';
          categoryCode = 'EMPLOYMENT';
          documentTitle = `Appointment Letter - ${empFullName} (${empCode})`;
          letterBodyHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto;">
              <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
                <h2 style="color: #0f172a; margin: 0; font-size: 20px; text-transform: uppercase;">${companyName}</h2>
                <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px;">Plot 12-B, Industrial Estate, Sundar, Lahore, Pakistan | Tel: +92-42-35800000</p>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px;">
                <div><strong>Ref:</strong> ${documentReference}</div>
                <div><strong>Date:</strong> ${effDateFormatted}</div>
              </div>
              <div style="margin-bottom: 16px; font-size: 14px;">
                <strong>To:</strong><br/>
                <strong>Mr./Ms. ${empFullName}</strong> (CNIC: ${cnicNumber})<br/>
                Employee ID: ${empCode}<br/>
                Department: ${departmentName}
              </div>
              <h3 style="text-align: center; text-decoration: underline; color: #0f172a; font-size: 16px; margin: 20px 0;">LETTER OF APPOINTMENT</h3>
              <p>Dear ${empFullName},</p>
              <p>With reference to your interview and subsequent discussions, the Management of <strong>${companyName}</strong> is pleased to appoint you as <strong>${designationName}</strong> in the <strong>${departmentName}</strong> department, effective from <strong>${effDateFormatted}</strong> on the following terms and conditions:</p>
              <ol style="margin-left: 20px;">
                <li><strong>Probation Period:</strong> You will be on probation for a period of ${fields.probationMonths || 3} months from your date of joining.</li>
                <li><strong>Remuneration:</strong> Your gross monthly salary will be PKR ${Number(fields.salary || 65000).toLocaleString()}/- subject to applicable statutory tax and deductions.</li>
                <li><strong>Duties:</strong> You will report to the Head of Department and perform such duties and tasks as may be assigned to you from time to time.</li>
                <li><strong>Code of Conduct:</strong> You agree to abide by the Company's Employment Rules, Safety Policies, and Employee Handbook.</li>
              </ol>
              <p>Please sign and return the duplicate copy of this letter as a token of your acceptance.</p>
              <div style="margin-top: 40px; display: flex; justify-content: space-between;">
                <div>
                  <br/><br/>
                  ___________________________<br/>
                  <strong>Head of Human Resources</strong><br/>
                  ${companyName}
                </div>
                <div style="text-align: right;">
                  <br/><br/>
                  ___________________________<br/>
                  <strong>Candidate Acceptance Signature</strong><br/>
                  Date: ____________________
                </div>
              </div>
            </div>
          `;
          break;

        case 'INCREMENT':
          documentType = 'Increment Letter';
          categoryCode = 'SALARY_COMP';
          documentTitle = `Annual Increment Order - ${empFullName} (${empCode})`;
          const newSalary = Number(fields.newSalary || 85000);
          const incrementAmount = Number(fields.incrementAmount || 10000);
          letterBodyHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto;">
              <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
                <h2 style="color: #0f172a; margin: 0; font-size: 20px; text-transform: uppercase;">${companyName}</h2>
                <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px;">Human Resources Department | Private & Confidential</p>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px;">
                <div><strong>Ref:</strong> ${documentReference}</div>
                <div><strong>Date:</strong> ${effDateFormatted}</div>
              </div>
              <div style="margin-bottom: 16px; font-size: 14px;">
                <strong>To:</strong> ${empFullName} (${empCode})<br/>
                <strong>Designation:</strong> ${designationName} | <strong>Department:</strong> ${departmentName}
              </div>
              <h3 style="text-align: center; text-decoration: underline; color: #0f172a; font-size: 16px; margin: 20px 0;">ANNUAL SALARY INCREMENT LETTER</h3>
              <p>Dear ${empFullName},</p>
              <p>In recognition of your dedicated contribution and performance during the past appraisal period, the Management is pleased to revise your compensation structure with effect from <strong>${effDateFormatted}</strong>.</p>
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; margin: 16px 0;">
                <table style="width: 100%; font-size: 14px;">
                  <tr><td><strong>Increment Amount:</strong></td><td style="text-align: right; color: #16a34a; font-weight: bold;">+ PKR ${incrementAmount.toLocaleString()}/-</td></tr>
                  <tr><td><strong>Revised Gross Monthly Salary:</strong></td><td style="text-align: right; color: #0f172a; font-weight: bold;">PKR ${newSalary.toLocaleString()}/-</td></tr>
                  <tr><td><strong>Performance Rating:</strong></td><td style="text-align: right;">${fields.rating || 'Exceeds Expectations (4.2/5)'}</td></tr>
                </table>
              </div>
              <p>All other terms and conditions of your employment contract remain unchanged. We congratulate you on your achievements and look forward to your continued dedication to ${companyName}.</p>
              <div style="margin-top: 40px;">
                <br/><br/>
                ___________________________<br/>
                <strong>General Manager / HR Director</strong><br/>
                ${companyName}
              </div>
            </div>
          `;
          break;

        case 'PROMOTION':
          documentType = 'Promotion Order';
          categoryCode = 'MOVEMENT';
          documentTitle = `Promotion Notification - ${empFullName} to ${fields.newDesignation || 'Senior Role'}`;
          letterBodyHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto;">
              <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
                <h2 style="color: #0f172a; margin: 0; font-size: 20px; text-transform: uppercase;">${companyName}</h2>
                <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px;">Office of Chief Operating Officer</p>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px;">
                <div><strong>Ref:</strong> ${documentReference}</div>
                <div><strong>Date:</strong> ${effDateFormatted}</div>
              </div>
              <h3 style="text-align: center; text-decoration: underline; color: #0f172a; font-size: 16px; margin: 20px 0;">PROMOTION & REDESIGNATION ORDER</h3>
              <p>Dear <strong>${empFullName}</strong> (Emp #${empCode}),</p>
              <p>Following the Annual Performance Review and approval by the Board of Directors, we are delighted to inform you of your promotion to the post of <strong>${fields.newDesignation || 'Senior Team Lead'}</strong> in <strong>${departmentName}</strong>, effective from <strong>${effDateFormatted}</strong>.</p>
              <p>Your demonstrated leadership, technical expertise in plastics manufacturing, and dedication to team excellence have earned you this well-deserved milestone.</p>
              <p>In your new capacity, you will assume expanded responsibilities including departmental oversight and production mentoring. Your revised salary structure will be communicated via separate compensation schedule.</p>
              <p>Please accept our heartiest congratulations.</p>
              <div style="margin-top: 40px;">
                ___________________________<br/>
                <strong>Chief Operating Officer</strong><br/>
                ${companyName}
              </div>
            </div>
          `;
          break;

        case 'TRANSFER':
          documentType = 'Transfer Letter';
          categoryCode = 'MOVEMENT';
          documentTitle = `Transfer Order - ${empFullName} (${empCode})`;
          letterBodyHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto;">
              <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
                <h2 style="color: #0f172a; margin: 0; font-size: 20px; text-transform: uppercase;">${companyName}</h2>
                <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px;">Department of Human Resources</p>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px;">
                <div><strong>Ref:</strong> ${documentReference}</div>
                <div><strong>Date:</strong> ${effDateFormatted}</div>
              </div>
              <h3 style="text-align: center; text-decoration: underline; color: #0f172a; font-size: 16px; margin: 20px 0;">INTERNAL TRANSFER / POSTING ORDER</h3>
              <p>Dear ${empFullName},</p>
              <p>Due to operational requirements and realignment of our manufacturing facilities, the Management has decided to transfer your posting from <strong>${departmentName}</strong> to <strong>${fields.newDepartment || 'Injection Molding Plant - Shift B'}</strong> with effect from <strong>${effDateFormatted}</strong>.</p>
              <p>You are requested to hand over all pending charges and company equipment to your current supervisor and report to the Unit Manager at your new assignment by 08:00 AM on the effective date.</p>
              <div style="margin-top: 40px;">
                ___________________________<br/>
                <strong>HR Operations Manager</strong><br/>
                ${companyName}
              </div>
            </div>
          `;
          break;

        case 'WARNING':
          documentType = 'Warning Letter';
          categoryCode = 'DISCIPLINARY';
          documentTitle = `Written Warning - ${empFullName} (${empCode})`;
          letterBodyHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto; border: 1px solid #fecaca; background: #fff5f5; border-radius: 8px;">
              <div style="text-align: center; border-bottom: 2px solid #dc2626; padding-bottom: 12px; margin-bottom: 20px;">
                <h2 style="color: #991b1b; margin: 0; font-size: 20px; text-transform: uppercase;">${companyName}</h2>
                <p style="color: #b91c1c; margin: 4px 0 0 0; font-size: 13px; font-weight: bold;">STRICTLY CONFIDENTIAL - DISCIPLINARY RECORD</p>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px;">
                <div><strong>Notice Ref:</strong> ${documentReference}</div>
                <div><strong>Date:</strong> ${effDateFormatted}</div>
              </div>
              <p><strong>To:</strong> ${empFullName} (${empCode})<br/>
              <strong>Department:</strong> ${departmentName} | <strong>Designation:</strong> ${designationName}</p>
              <h3 style="text-align: center; text-decoration: underline; color: #991b1b; font-size: 16px; margin: 20px 0;">FORMAL WRITTEN WARNING</h3>
              <p>Dear ${empFullName},</p>
              <p>This is a formal written warning issued under the CPI Employment Regulations 2024 regarding: <strong>${fields.misconductType || 'Unauthorised Absence / Safety Non-Compliance'}</strong>.</p>
              <p><strong>Details of Incident:</strong> ${fields.incidentSummary || 'It has been observed that you failed to comply with standard operating safety procedures despite prior verbal reminders.'}</p>
              <p>You are hereby advised to improve your conduct and maintain strict adherence to company regulations. Please note that recurrence of similar misconduct within the next 6 months may lead to severe disciplinary action including suspension or termination of employment.</p>
              <div style="margin-top: 40px;">
                ___________________________<br/>
                <strong>Manager Employee Relations & HR</strong><br/>
                ${companyName}
              </div>
            </div>
          `;
          break;

        case 'EXPERIENCE':
          documentType = 'Experience Certificate';
          categoryCode = 'SEPARATION';
          documentTitle = `Experience Certificate - ${empFullName}`;
          letterBodyHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto;">
              <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
                <h2 style="color: #0f172a; margin: 0; font-size: 20px; text-transform: uppercase;">${companyName}</h2>
                <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px;">Sundar Industrial Estate, Lahore | Web: www.continentalplastics.com.pk</p>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px;">
                <div><strong>Ref:</strong> ${documentReference}</div>
                <div><strong>Date:</strong> ${effDateFormatted}</div>
              </div>
              <h3 style="text-align: center; text-decoration: underline; color: #0f172a; font-size: 16px; margin: 24px 0;">TO WHOM IT MAY CONCERN</h3>
              <p>This is to certify that <strong>Mr./Ms. ${empFullName}</strong> (CNIC: ${cnicNumber}, Emp ID: ${empCode}) has been employed with <strong>${companyName}</strong> from <strong>${dateOfJoining}</strong> to <strong>${effDateFormatted}</strong>.</p>
              <p>During their tenure with us, they served as <strong>${designationName}</strong> in the <strong>${departmentName}</strong> department.</p>
              <p>During their service, we found them to be diligent, hardworking, and professionally committed to their responsibilities. Their conduct and character were found satisfactory.</p>
              <p>We wish them success in their future endeavors.</p>
              <div style="margin-top: 50px;">
                ___________________________<br/>
                <strong>Head of Human Resources</strong><br/>
                ${companyName}
              </div>
            </div>
          `;
          break;

        default:
          letterBodyHtml = `<p>Letter content generated for ${empFullName}</p>`;
      }
    }

    // Lookup Category ID
    const cat = await db.query.documentCategories.findFirst({
      where: eq(documentCategories.categoryCode, categoryCode),
    });

    // Save into employeeDocuments
    const [savedDoc] = await db
      .insert(employeeDocuments)
      .values({
        companyId: emp.companyId,
        employeeId,
        documentReference,
        categoryId: cat?.id || null,
        categoryCode,
        documentType,
        documentTitle,
        documentNumber: documentReference,
        description: `System generated official letter (${templateType})`,
        issuingAuthority: issuingAuthority || companyName,
        issueDate: effectiveDate || new Date().toISOString().split('T')[0],
        effectiveDate: effectiveDate || new Date().toISOString().split('T')[0],
        hasExpiry: false,
        fileUrl: `/api/documents/letters/${documentReference}`,
        fileName: `${documentTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
        fileSizeBytes: letterBodyHtml.length,
        fileMimeType: 'text/html',
        verificationStatus: 'VERIFIED',
        verifiedBy: req.dbUser?.id || null,
        verifiedDate: new Date(),
        confidentialityLevel: confidentialityLevel || (templateType === 'WARNING' ? 'CONFIDENTIAL' : 'NORMAL'),
        currentVersionNumber: 1,
        relatedModule: templateType === 'WARNING' ? 'DISCIPLINE' : 'EMPLOYEE_MASTER',
        uploadedByUserId: req.dbUser?.id || null,
        uploadedByRole: 'HR_STAFF',
        status: 'ACTIVE',
        metadataJson: {
          templateType: templateType || docTemplate?.templateCode,
          templateId: docTemplate?.id || templateId || null,
          templateCode: docTemplate?.templateCode || templateType,
          subject,
          customFields,
          letterHtml: letterBodyHtml,
        },
      })
      .returning();

    // Version 1
    await db.insert(documentVersions).values({
      documentId: savedDoc.id,
      versionNumber: 1,
      fileUrl: savedDoc.fileUrl || '',
      fileName: savedDoc.fileName,
      fileSizeBytes: savedDoc.fileSizeBytes,
      fileMimeType: 'text/html',
      changeReason: 'Generated from Official Letter Template',
      uploadedByUserId: req.dbUser?.id || null,
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'DOCUMENTS',
      tableName: 'employee_documents',
      recordId: savedDoc.id,
      newState: { letterType: templateType, documentReference, employeeId },
    });

    return res.status(201).json({
      document: savedDoc,
      letterHtml: letterBodyHtml,
    });
  } catch (error: any) {
    console.error('Error generating letter:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Serve / Download Generated Official Letter by Reference (e.g. LTR-2026-0006) or Document UUID
documentRouter.get('/letters/:reference', async (req: AuthRequest, res) => {
  try {
    const rawRef = decodeURIComponent(String(req.params.reference || '')).trim();
    if (!rawRef) {
      return res.status(400).json({ error: 'Letter reference is required' });
    }

    const matchCondition = UUID_REGEX.test(rawRef)
      ? or(eq(employeeDocuments.documentReference, rawRef), eq(employeeDocuments.id, rawRef))
      : or(eq(employeeDocuments.documentReference, rawRef), eq(employeeDocuments.documentNumber, rawRef));

    const rows = await db
      .select({
        doc: employeeDocuments,
        emp: employees,
        dept: departments,
        desig: designations,
        comp: companies,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(companies, eq(employeeDocuments.companyId, companies.id))
      .where(matchCondition)
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: `Official letter "${rawRef}" not found` });
    }

    const { doc, emp, dept, desig, comp } = rows[0];
    const isAttachmentDownload = req.query.download === '1' || req.query.download === 'true';

    try {
      await db.insert(documentAccessLogs).values({
        documentId: doc.id,
        employeeId: doc.employeeId,
        userId: req.dbUser?.id || null,
        accessType: isAttachmentDownload ? 'DOWNLOAD' : 'VIEW',
        ipAddress: req.ip || null,
        userAgent: req.get('user-agent') || null,
        confidentialityLevel: doc.confidentialityLevel,
        justificationReason: `Accessed generated letter ${doc.documentReference || doc.id}`,
      });
    } catch {
      // Do not fail document delivery if audit insert fails
    }

    const escapeHtmlText = (v: string) =>
      String(v || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const empName = `${emp.firstName} ${emp.lastName}`.trim() || emp.fullName;
    const rawMetaHtml = (doc.metadataJson as Record<string, any> | null)?.letterHtml;
    const innerHtml =
      typeof rawMetaHtml === 'string' && rawMetaHtml.trim().length > 0
        ? rawMetaHtml
        : `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; padding: 24px; max-width: 720px; margin: 0 auto;">
            <h2 style="margin: 0 0 8px 0;">${escapeHtmlText(comp?.legalName || comp?.companyName || doc.issuingAuthority || 'Human Resources Department')}</h2>
            <p style="color: #64748b; margin: 0 0 20px 0;">Ref: ${escapeHtmlText(doc.documentReference || doc.id)} | Date: ${escapeHtmlText(doc.issueDate || '')}</p>
            <h3 style="margin: 0 0 12px 0;">${escapeHtmlText(doc.documentTitle)}</h3>
            <p><strong>Employee:</strong> ${escapeHtmlText(empName)} (${escapeHtmlText(emp.employeeId)})</p>
            <p><strong>Department:</strong> ${escapeHtmlText(dept?.departmentName || '—')} | <strong>Designation:</strong> ${escapeHtmlText(desig?.designationName || '—')}</p>
            <p>${escapeHtmlText(doc.description || '')}</p>
          </div>
        `;

    const safeTitle = escapeHtmlText(doc.documentTitle || doc.documentReference || 'Official Letter');
    const refUrl = `/api/documents/letters/${encodeURIComponent(doc.documentReference || doc.id)}`;
    const downloadFileName = `${(doc.documentReference || doc.documentTitle || 'official_letter').replace(/[^a-zA-Z0-9._-]/g, '_')}.html`;

    const standaloneHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      margin: 0;
      padding: ${isAttachmentDownload ? '16px' : '24px 16px'};
      background: ${isAttachmentDownload ? '#ffffff' : '#f1f5f9'};
      color: #1e293b;
    }
    .toolbar {
      max-width: 794px;
      margin: 0 auto 16px auto;
      padding: 10px 16px;
      background: #0f172a;
      color: #ffffff;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
    }
    .toolbar-actions { display: flex; align-items: center; gap: 8px; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      border: none;
    }
    .btn-primary { background: #0284c7; color: #ffffff; }
    .btn-primary:hover { background: #0369a1; }
    .btn-secondary { background: #334155; color: #ffffff; }
    .btn-secondary:hover { background: #475569; }
    .letter-sheet {
      max-width: 794px;
      margin: 0 auto;
      background: #ffffff;
      padding: ${isAttachmentDownload ? '12px' : '32px'};
      border-radius: 8px;
      box-shadow: ${isAttachmentDownload ? 'none' : '0 4px 20px rgba(15, 23, 42, 0.08)'};
      border: ${isAttachmentDownload ? 'none' : '1px solid #e2e8f0'};
    }
    @media print {
      .no-print { display: none !important; }
      body { background: #ffffff !important; padding: 0 !important; }
      .letter-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; max-width: 100% !important; padding: 0 !important; }
    }
  </style>
</head>
<body>
  ${isAttachmentDownload ? '' : `
  <div class="toolbar no-print">
    <div>
      <strong>${safeTitle}</strong>
      <span style="opacity: 0.75; margin-left: 8px; font-family: monospace;">${escapeHtmlText(doc.documentReference || doc.id)}</span>
    </div>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
      <a class="btn btn-secondary" href="${refUrl}?download=1" download="${downloadFileName}">Download File</a>
    </div>
  </div>`}
  <div class="letter-sheet">
    ${innerHtml}
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      isAttachmentDownload ? `attachment; filename="${downloadFileName}"` : `inline; filename="${downloadFileName}"`
    );
    return res.send(standaloneHtml);
  } catch (error: any) {
    console.error('Error serving generated letter:', error);
    return res.status(500).json({ error: error.message || 'Failed to serve official letter' });
  }
});

// ==========================================
// 5. EXPIRING & EXPIRED DOCUMENTS
// ==========================================
documentRouter.get('/expiring', async (req: AuthRequest, res) => {
  try {
    const daysThreshold = parseInt((req.query.days as string) || '90', 10);
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(now.getDate() + daysThreshold);

    const docs = await db
      .select({
        doc: employeeDocuments,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          eq(employeeDocuments.hasExpiry, true),
          sql`${employeeDocuments.expiryDate} IS NOT NULL`,
          gte(employeeDocuments.expiryDate, now.toISOString().split('T')[0]),
          lte(employeeDocuments.expiryDate, futureDate.toISOString().split('T')[0])
        )
      )
      .orderBy(employeeDocuments.expiryDate);

    const result = docs.map(({ doc, emp, dept, desig }) => {
      const exp = computeExpiryInfo(doc.expiryDate, true);
      return {
        ...doc,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeId,
        departmentName: dept?.departmentName || '—',
        designationName: desig?.designationName || '—',
        maskedDocumentNumber: maskDocumentNumber(doc.documentNumber, doc.documentType),
        daysToExpiry: exp.daysToExpiry,
        expiryState: exp.expiryState,
      };
    });

    return res.json(result);
  } catch (error: any) {
    console.error('Error fetching expiring docs:', error);
    return res.status(500).json({ error: error.message });
  }
});

documentRouter.get('/expired', async (req: AuthRequest, res) => {
  try {
    const now = new Date();

    const docs = await db
      .select({
        doc: employeeDocuments,
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        and(
          eq(employeeDocuments.hasExpiry, true),
          sql`${employeeDocuments.expiryDate} IS NOT NULL`,
          lte(employeeDocuments.expiryDate, now.toISOString().split('T')[0])
        )
      )
      .orderBy(desc(employeeDocuments.expiryDate));

    const result = docs.map(({ doc, emp, dept, desig }) => {
      const exp = computeExpiryInfo(doc.expiryDate, true);
      return {
        ...doc,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeId,
        departmentName: dept?.departmentName || '—',
        designationName: desig?.designationName || '—',
        maskedDocumentNumber: maskDocumentNumber(doc.documentNumber, doc.documentType),
        daysToExpiry: exp.daysToExpiry,
        expiryState: exp.expiryState,
      };
    });

    return res.json(result);
  } catch (error: any) {
    console.error('Error fetching expired docs:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. ACCESS LOGS & AUDIT TRAIL
// ==========================================
documentRouter.get('/access-logs', async (req: AuthRequest, res) => {
  try {
    const limit = parseInt((req.query.limit as string) || '50', 10);

    const logs = await db
      .select({
        log: documentAccessLogs,
        doc: employeeDocuments,
        emp: employees,
        user: users,
      })
      .from(documentAccessLogs)
      .leftJoin(employeeDocuments, eq(documentAccessLogs.documentId, employeeDocuments.id))
      .leftJoin(employees, eq(documentAccessLogs.employeeId, employees.id))
      .leftJoin(users, eq(documentAccessLogs.userId, users.id))
      .orderBy(desc(documentAccessLogs.accessedAt))
      .limit(limit);

    const result = logs.map(({ log, doc, emp, user }) => ({
      ...log,
      documentTitle: doc?.documentTitle || 'Document Record',
      employeeName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : '—',
      userName: user ? `${user.firstName} ${user.lastName}`.trim() : 'System / ESS User',
    }));

    return res.json(result);
  } catch (error: any) {
    console.error('Error fetching document access logs:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 7. RETENTION POLICIES
// ==========================================
documentRouter.get('/retention-policies', async (req: AuthRequest, res) => {
  try {
    const policies = await db
      .select()
      .from(documentRetentionPolicies)
      .orderBy(documentRetentionPolicies.policyName);
    return res.json(policies);
  } catch (error: any) {
    console.error('Error fetching retention policies:', error);
    return res.status(500).json({ error: error.message });
  }
});

documentRouter.post('/retention-policies', async (req: AuthRequest, res) => {
  try {
    const { policyName, categoryCode, retentionYears, retentionTrigger, actionOnExpiry, description } = req.body;

    const [policy] = await db
      .insert(documentRetentionPolicies)
      .values({
        policyName,
        categoryCode,
        retentionYears: retentionYears ?? 5,
        retentionTrigger: retentionTrigger || 'SEPARATION_DATE',
        actionOnExpiry: actionOnExpiry || 'ARCHIVE',
        description,
        isActive: true,
      })
      .returning();

    return res.status(201).json(policy);
  } catch (error: any) {
    console.error('Error saving retention policy:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 8. DOCUMENT COMPLETENESS AUDIT REPORT
// ==========================================
documentRouter.get('/reports/completeness', async (req: AuthRequest, res) => {
  try {
    const allEmps = await db
      .select({
        emp: employees,
        dept: departments,
        desig: designations,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .where(
        or(
          eq(employees.employmentStatus, 'ACTIVE'),
          eq(employees.employmentStatus, 'PROBATION')
        )
      )
      .orderBy(employees.employeeId);

    const [allDocs, allIdentityDocs] = await Promise.all([
      db
        .select({
          id: employeeDocuments.id,
          employeeId: employeeDocuments.employeeId,
          categoryCode: employeeDocuments.categoryCode,
          documentType: employeeDocuments.documentType,
          verificationStatus: employeeDocuments.verificationStatus,
        })
        .from(employeeDocuments),
      db
        .select({
          id: employeeIdentityDocuments.id,
          employeeId: employeeIdentityDocuments.employeeId,
          documentType: employeeIdentityDocuments.documentType,
          verificationStatus: employeeIdentityDocuments.verificationStatus,
        })
        .from(employeeIdentityDocuments),
    ]);

    const docMap = new Map<string, typeof allDocs>();
    for (const d of allDocs) {
      const list = docMap.get(d.employeeId) || [];
      list.push(d);
      docMap.set(d.employeeId, list);
    }

    const idMap = new Map<string, typeof allIdentityDocs>();
    for (const d of allIdentityDocs) {
      const list = idMap.get(d.employeeId) || [];
      list.push(d);
      idMap.set(d.employeeId, list);
    }

    const report = allEmps.map(({ emp, dept, desig }) => {
      const empDocs = docMap.get(emp.id) || [];
      const empIdDocs = idMap.get(emp.id) || [];
      const hasCnic =
        empDocs.some((d) => d.categoryCode === 'IDENTITY' || d.documentType.toLowerCase().includes('cnic')) ||
        empIdDocs.some((d) => d.documentType.toLowerCase().includes('cnic'));
      const hasContract = empDocs.some((d) => d.categoryCode === 'EMPLOYMENT' || d.documentType.toLowerCase().includes('appointment') || d.documentType.toLowerCase().includes('contract'));
      const hasEducation = empDocs.some((d) => d.categoryCode === 'EDUCATIONAL' || d.documentType.toLowerCase().includes('degree') || d.documentType.toLowerCase().includes('matric'));
      const hasMedical = empDocs.some((d) => d.categoryCode === 'HEALTH_MEDICAL' || d.documentType.toLowerCase().includes('fitness') || d.documentType.toLowerCase().includes('medical'));

      const verifiedCount =
        empDocs.filter((d) => d.verificationStatus === 'VERIFIED').length +
        empIdDocs.filter((d) => (d.verificationStatus || '').toUpperCase() === 'VERIFIED').length;
      const pendingCount =
        empDocs.filter((d) => d.verificationStatus === 'PENDING').length +
        empIdDocs.filter((d) => (d.verificationStatus || '').toUpperCase() !== 'VERIFIED').length;

      const totalMandatory = 3; // CNIC, Contract, Education
      let metMandatory = 0;
      if (hasCnic) metMandatory++;
      if (hasContract) metMandatory++;
      if (hasEducation) metMandatory++;

      const completenessPercentage = Math.round((metMandatory / totalMandatory) * 100);

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeId,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        departmentName: dept?.departmentName || '—',
        designationName: desig?.designationName || '—',
        totalDocuments: empDocs.length,
        verifiedCount,
        pendingCount,
        hasCnic,
        hasContract,
        hasEducation,
        hasMedical,
        completenessPercentage,
        status: completenessPercentage === 100 ? 'COMPLETE' : completenessPercentage >= 66 ? 'PARTIAL' : 'CRITICAL_MISSING',
      };
    });

    return res.json(report);
  } catch (error: any) {
    console.error('Error fetching completeness report:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 9. SEED DEMO DATA
// ==========================================
documentRouter.post('/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    // 1. Seed Categories if empty
    const existingCats = await db.select().from(documentCategories);
    if (existingCats.length === 0) {
      const defaultCategories = [
        {
          categoryCode: 'IDENTITY',
          categoryName: 'Identity & Personal Documents',
          description: 'Government issued identity, CNIC, Passport, Family Registration Certificates (FRC), Police Clearance',
          groupName: 'Identity & Personal',
          isMandatory: true,
          requiresExpiry: true,
          defaultAlertDays: 60,
          confidentialityDefault: 'HIGHLY_CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf,image/jpeg,image/png',
          maxFileSizeMb: 5,
          requiresVerification: true,
          allowEmployeeUpload: true,
          displayOrder: 1,
        },
        {
          categoryCode: 'EMPLOYMENT',
          categoryName: 'Employment Contracts & Agreements',
          description: 'Official employment contracts, Appointment letters, Job Offer letters, NDAs, Code of Conduct signoffs',
          groupName: 'Employment & Legal',
          isMandatory: true,
          requiresExpiry: true,
          defaultAlertDays: 30,
          confidentialityDefault: 'CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf',
          maxFileSizeMb: 10,
          requiresVerification: true,
          allowEmployeeUpload: false,
          displayOrder: 2,
        },
        {
          categoryCode: 'SALARY_COMP',
          categoryName: 'Salary, Compensation & Tax',
          description: 'Annual increment letters, Salary revisions, Bank verification letters, Tax deductions (FBR), EOBI/PESSI registration cards',
          groupName: 'Compensation & Benefits',
          isMandatory: false,
          requiresExpiry: false,
          defaultAlertDays: 0,
          confidentialityDefault: 'CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf',
          maxFileSizeMb: 10,
          requiresVerification: true,
          allowEmployeeUpload: false,
          displayOrder: 3,
        },
        {
          categoryCode: 'MOVEMENT',
          categoryName: 'Career, Movement & Promotions',
          description: 'Promotion orders, Department transfer notices, Designation changes, Secondment & Deputation documents',
          groupName: 'Career & Movement',
          isMandatory: false,
          requiresExpiry: false,
          defaultAlertDays: 0,
          confidentialityDefault: 'CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf',
          maxFileSizeMb: 10,
          requiresVerification: true,
          allowEmployeeUpload: false,
          displayOrder: 4,
        },
        {
          categoryCode: 'DISCIPLINARY',
          categoryName: 'Conduct, Disciplinary & Inquiry',
          description: 'Show Cause Notices (SCN), Explanation letters, Warning letters, Inquiry committee reports, Disciplinary penalty orders',
          groupName: 'Conduct & Discipline',
          isMandatory: false,
          requiresExpiry: true,
          defaultAlertDays: 30,
          confidentialityDefault: 'RESTRICTED',
          allowedMimeTypes: 'application/pdf',
          maxFileSizeMb: 15,
          requiresVerification: true,
          allowEmployeeUpload: false,
          displayOrder: 5,
        },
        {
          categoryCode: 'EDUCATIONAL',
          categoryName: 'Educational & Academic Degrees',
          description: 'Matriculation/SSC, Intermediate/HSSC, Bachelor degrees, Master degrees, Transcripts, HEC Attestations',
          groupName: 'Qualifications',
          isMandatory: true,
          requiresExpiry: false,
          defaultAlertDays: 0,
          confidentialityDefault: 'NORMAL',
          allowedMimeTypes: 'application/pdf,image/jpeg',
          maxFileSizeMb: 10,
          requiresVerification: true,
          allowEmployeeUpload: true,
          displayOrder: 6,
        },
        {
          categoryCode: 'TRAINING_CERT',
          categoryName: 'Certifications & Technical Training',
          description: 'Forklift operator licenses, ISO 9001/45001 certificates, First Aid certifications, Polymer processing courses',
          groupName: 'Training & Skill',
          isMandatory: false,
          requiresExpiry: true,
          defaultAlertDays: 45,
          confidentialityDefault: 'NORMAL',
          allowedMimeTypes: 'application/pdf,image/jpeg',
          maxFileSizeMb: 10,
          requiresVerification: true,
          allowEmployeeUpload: true,
          displayOrder: 7,
        },
        {
          categoryCode: 'HEALTH_MEDICAL',
          categoryName: 'Occupational Health & Medical',
          description: 'Pre-employment fitness certificates, Audiometry audiograms, Spirometry lung function tests, Injury medical records',
          groupName: 'Safety & Health',
          isMandatory: false,
          requiresExpiry: true,
          defaultAlertDays: 30,
          confidentialityDefault: 'HIGHLY_CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf,image/jpeg',
          maxFileSizeMb: 15,
          requiresVerification: true,
          allowEmployeeUpload: true,
          displayOrder: 8,
        },
        {
          categoryCode: 'SEPARATION',
          categoryName: 'Exit, Separation & Clearance',
          description: 'Resignation letters, Clearance forms, Experience certificates, Final settlement receipts, Relieving orders',
          groupName: 'Exit & Separation',
          isMandatory: false,
          requiresExpiry: false,
          defaultAlertDays: 0,
          confidentialityDefault: 'CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf',
          maxFileSizeMb: 10,
          requiresVerification: true,
          allowEmployeeUpload: false,
          displayOrder: 9,
        },
        {
          categoryCode: 'EMPLOYEE_UPLOADED',
          categoryName: 'Employee Self-Service (ESS) Uploads',
          description: 'Utility bills for address verification, Marriage certificates, Child birth certificates (NADRA B-Form), Driving licenses',
          groupName: 'Employee Self-Service',
          isMandatory: false,
          requiresExpiry: false,
          defaultAlertDays: 0,
          confidentialityDefault: 'CONFIDENTIAL',
          allowedMimeTypes: 'application/pdf,image/jpeg,image/png',
          maxFileSizeMb: 5,
          requiresVerification: true,
          allowEmployeeUpload: true,
          displayOrder: 10,
        },
      ];

      for (const cat of defaultCategories) {
        await db.insert(documentCategories).values(cat as any);
      }
    }

    // 2. Seed Retention Policies if empty
    const existingPolicies = await db.select().from(documentRetentionPolicies);
    if (existingPolicies.length === 0) {
      const defaultPolicies = [
        {
          policyName: 'Permanent Identity & NADRA Records Retention',
          categoryCode: 'IDENTITY',
          retentionYears: 50,
          retentionTrigger: 'SEPARATION_DATE',
          actionOnExpiry: 'ARCHIVE',
          description: 'All CNIC, Passport, and National Identity records are permanently archived in encrypted cold storage.',
        },
        {
          policyName: 'Employment Contracts & Agreements Compliance Policy',
          categoryCode: 'EMPLOYMENT',
          retentionYears: 10,
          retentionTrigger: 'SEPARATION_DATE',
          actionOnExpiry: 'ARCHIVE',
          description: 'Employment agreements retained for 10 years after separation pursuant to Pakistani Industrial and Commercial Employment Ordinance.',
        },
        {
          policyName: 'Financial, Payroll & Increment Records Policy',
          categoryCode: 'SALARY_COMP',
          retentionYears: 7,
          retentionTrigger: 'CREATION_DATE',
          actionOnExpiry: 'ARCHIVE',
          description: 'Mandatory 7-year retention in accordance with FBR Income Tax Ordinance and statutory accounting standards.',
        },
        {
          policyName: 'Disciplinary Records Expiry & Expungement Policy',
          categoryCode: 'DISCIPLINARY',
          retentionYears: 3,
          retentionTrigger: 'EXPIRY_DATE',
          actionOnExpiry: 'ARCHIVE',
          description: 'Minor warning records archived after 12 months; formal inquiry reports retained 3 years after closure.',
        },
        {
          policyName: 'Occupational Health & Chemical Exposure Records',
          categoryCode: 'HEALTH_MEDICAL',
          retentionYears: 30,
          retentionTrigger: 'SEPARATION_DATE',
          actionOnExpiry: 'ARCHIVE',
          description: 'EHS & Industrial hygiene records must be retained for 30 years under OSHA and Factories Act regulations.',
        },
      ];
      for (const pol of defaultPolicies) {
        await db.insert(documentRetentionPolicies).values(pol as any);
      }
    }

    // 3. Seed Realistic Employee Documents
    const emps = await db.select().from(employees).limit(10);
    const cats = await db.select().from(documentCategories);
    const catMap = new Map(cats.map((c) => [c.categoryCode, c]));

    const existingDocs = await db.select({ count: sql<number>`count(*)::int` }).from(employeeDocuments);
    if ((existingDocs[0]?.count || 0) < 5 && emps.length > 0) {
      const sampleDocsList = [
        // Emp 0: Full comprehensive package
        {
          empIdx: 0,
          catCode: 'IDENTITY',
          type: 'CNIC Front & Back',
          title: 'NADRA Smart National Identity Card (SNIC)',
          number: '35201-4928172-1',
          authority: 'NADRA Lahore Office',
          hasExp: true,
          expDate: '2028-09-14',
          confidentiality: 'HIGHLY_CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'EMPLOYEE_MASTER',
          size: 420000,
        },
        {
          empIdx: 0,
          catCode: 'EMPLOYMENT',
          type: 'Employment Contract',
          title: 'Permanent Employment Contract & NDA',
          number: 'CNT-2023-0188',
          authority: 'Continental Plastic Industries (Pvt.) Ltd.',
          hasExp: true,
          expDate: '2026-12-31',
          confidentiality: 'CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'ONBOARDING',
          size: 1250000,
        },
        {
          empIdx: 0,
          catCode: 'SALARY_COMP',
          type: 'Increment Letter',
          title: 'Annual Performance Increment Notification 2026',
          number: 'INC-2026-0042',
          authority: 'CPI HR Directorate',
          hasExp: false,
          confidentiality: 'CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'COMPENSATION',
          size: 380000,
        },
        {
          empIdx: 0,
          catCode: 'EDUCATIONAL',
          type: 'Educational Degree',
          title: 'B.Sc. Mechanical Engineering Degree & Transcripts',
          number: 'UET-2018-ME-091',
          authority: 'University of Engineering and Technology (UET) Lahore',
          hasExp: false,
          confidentiality: 'NORMAL',
          status: 'VERIFIED',
          mod: 'EMPLOYEE_MASTER',
          size: 1800000,
        },
        {
          empIdx: 0,
          catCode: 'TRAINING_CERT',
          type: 'Safety Certificate',
          title: 'ISO 45001 Occupational Safety Lead Auditor Certificate',
          number: 'TUV-2024-SAF-991',
          authority: 'TÜV Austria Bureau of Certification',
          hasExp: true,
          expDate: '2027-04-10',
          confidentiality: 'NORMAL',
          status: 'VERIFIED',
          mod: 'TRAINING',
          size: 510000,
        },

        // Emp 1: Expiring soon document (urgent alert)
        {
          empIdx: Math.min(1, emps.length - 1),
          catCode: 'IDENTITY',
          type: 'CNIC Smart Card',
          title: 'Computerized National Identity Card',
          number: '35202-8819203-3',
          authority: 'NADRA Islamabad',
          hasExp: true,
          expDate: new Date(Date.now() + 18 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 18 days away
          confidentiality: 'HIGHLY_CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'EMPLOYEE_MASTER',
          size: 340000,
        },
        {
          empIdx: Math.min(1, emps.length - 1),
          catCode: 'EMPLOYMENT',
          type: 'Contract Renewal',
          title: 'Fixed-Term Employment Contract (Plant Supervisor)',
          number: 'CNT-2025-081',
          authority: 'Continental Plastic Industries (Pvt.) Ltd.',
          hasExp: true,
          expDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 45 days away
          confidentiality: 'CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'ONBOARDING',
          size: 980000,
        },
        {
          empIdx: Math.min(1, emps.length - 1),
          catCode: 'HEALTH_MEDICAL',
          type: 'Medical Clearance',
          title: 'Annual Periodic Spirometry & Audiometry Medical Card',
          number: 'MED-2025-104',
          authority: 'PESSI Social Security Hospital Multan Road',
          hasExp: true,
          expDate: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // EXPIRED 12 days ago
          confidentiality: 'HIGHLY_CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'HEALTH_SAFETY',
          size: 670000,
        },

        // Emp 2: Pending verification queue & disciplinary record
        {
          empIdx: Math.min(2, emps.length - 1),
          catCode: 'EMPLOYEE_UPLOADED',
          type: 'Utility Bill (Address Verification)',
          title: 'LESCO Electricity Bill - Residence Verification',
          number: 'LESCO-99281729',
          authority: 'LESCO Lahore',
          hasExp: false,
          confidentiality: 'CONFIDENTIAL',
          status: 'PENDING',
          mod: 'EMPLOYEE_MASTER',
          size: 290000,
        },
        {
          empIdx: Math.min(2, emps.length - 1),
          catCode: 'DISCIPLINARY',
          type: 'Warning Letter',
          title: 'Formal Written Warning for Safety Protocol Infraction',
          number: 'WRN-2026-003',
          authority: 'CPI Disciplinary Inquiry Committee',
          hasExp: true,
          expDate: '2026-09-30',
          confidentiality: 'RESTRICTED',
          status: 'VERIFIED',
          mod: 'DISCIPLINE',
          size: 420000,
        },
        {
          empIdx: Math.min(2, emps.length - 1),
          catCode: 'MOVEMENT',
          type: 'Promotion Order',
          title: 'Promotion Notification to Senior Injection Molding Specialist',
          number: 'PRM-2026-001',
          authority: 'CPI Management Board',
          hasExp: false,
          confidentiality: 'CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'MOVEMENT',
          size: 510000,
        },

        // Emp 3: Educational Degree Pending Verification
        {
          empIdx: Math.min(3, emps.length - 1),
          catCode: 'EDUCATIONAL',
          type: 'DAE Diploma',
          title: 'Diploma of Associate Engineer (DAE) in Polymer & Plastics',
          number: 'PBTE-2020-DAE-8812',
          authority: 'Punjab Board of Technical Education (PBTE)',
          hasExp: false,
          confidentiality: 'NORMAL',
          status: 'PENDING',
          mod: 'EMPLOYEE_MASTER',
          size: 1100000,
        },
        {
          empIdx: Math.min(3, emps.length - 1),
          catCode: 'IDENTITY',
          type: 'CNIC Smart Card',
          title: 'National Identity Card (Front & Back)',
          number: '35203-1928472-5',
          authority: 'NADRA Mega Center Defence',
          hasExp: true,
          expDate: '2029-01-20',
          confidentiality: 'HIGHLY_CONFIDENTIAL',
          status: 'VERIFIED',
          mod: 'EMPLOYEE_MASTER',
          size: 480000,
        },
      ];

      for (let i = 0; i < sampleDocsList.length; i++) {
        const item = sampleDocsList[i];
        const targetEmp = emps[item.empIdx];
        if (!targetEmp) continue;

        const category = catMap.get(item.catCode);
        const year = 2026;
        const ref = `DOC-${year}-${String(i + 1).padStart(4, '0')}`;

        const [doc] = await db
          .insert(employeeDocuments)
          .values({
            companyId: targetEmp.companyId,
            employeeId: targetEmp.id,
            documentReference: ref,
            categoryId: category?.id || null,
            categoryCode: item.catCode,
            documentType: item.type,
            documentTitle: item.title,
            documentNumber: item.number,
            description: `Official ${item.title} maintained in Central Records Repository.`,
            issuingAuthority: item.authority,
            issueDate: '2023-01-15',
            effectiveDate: '2023-01-15',
            expiryDate: item.hasExp ? (item.expDate || '2027-12-31') : null,
            hasExpiry: item.hasExp,
            fileUrl: `/documents/${item.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.pdf`,
            fileName: `${item.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
            fileSizeBytes: item.size,
            fileMimeType: 'application/pdf',
            verificationStatus: item.status as any,
            confidentialityLevel: item.confidentiality as any,
            currentVersionNumber: 1,
            relatedModule: item.mod,
            uploadedByRole: 'HR_STAFF',
            status: 'ACTIVE',
          })
          .returning();

        // Version 1
        await db.insert(documentVersions).values({
          documentId: doc.id,
          versionNumber: 1,
          fileUrl: doc.fileUrl || '',
          fileName: doc.fileName,
          fileSizeBytes: doc.fileSizeBytes,
          fileMimeType: 'application/pdf',
          changeReason: 'Initial scanned document archival',
        });

        // Alerts if hasExpiry
        if (doc.hasExpiry && doc.expiryDate) {
          const expDate = new Date(doc.expiryDate);
          const aDate = new Date(expDate);
          aDate.setDate(aDate.getDate() - 30);
          await db.insert(documentExpiryAlerts).values({
            documentId: doc.id,
            employeeId: doc.employeeId,
            alertDaysThreshold: 30,
            alertDate: aDate.toISOString().split('T')[0],
            expiryDate: doc.expiryDate,
            alertStatus: 'PENDING',
          });
        }
      }
    }

    return res.json({ message: 'Demo document repository successfully seeded' });
  } catch (error: any) {
    console.error('Error seeding demo document data:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 10. INDIVIDUAL DOCUMENT BY ID (CRUD & WORKFLOWS)
// ==========================================

// Stream / Download Stored Document File (Authenticated & Company-Scoped)
documentRouter.get('/:id/file', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: `Invalid document ID format: ${id}` });
    }

    const versionParam = req.query.version ? Number(req.query.version) : null;
    if (versionParam !== null && (!Number.isInteger(versionParam) || versionParam <= 0)) {
      return res.status(400).json({ error: 'Invalid version number.' });
    }
    const forceDownload = req.query.download === '1' || req.query.download === 'true';

    const docRows = await db
      .select({
        doc: employeeDocuments,
        empCompanyId: employees.companyId,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .where(eq(employeeDocuments.id, id))
      .limit(1);

    if (docRows.length === 0) {
      return res.status(404).json({ error: 'Document not found.' });
    }

    const { doc, empCompanyId } = docRows[0];
    if (!canAccessDocumentCompany(req, doc.companyId || empCompanyId)) {
      return res.status(403).json({ error: 'You do not have permission to access this document.' });
    }

    let rawFileUrl: string | null = doc.fileUrl || null;
    let rawFileName: string | null = doc.fileName || doc.documentTitle || 'document';

    if (versionParam !== null) {
      const [verRow] = await db
        .select()
        .from(documentVersions)
        .where(and(eq(documentVersions.documentId, id), eq(documentVersions.versionNumber, versionParam)))
        .limit(1);

      if (!verRow) {
        return res.status(404).json({ error: `Document version v${versionParam} was not found.` });
      }
      rawFileUrl = verRow.fileUrl || null;
      rawFileName = verRow.fileName || rawFileName;
    }

    const parsed = parseStoredFileDataUrl(rawFileUrl);
    if (!parsed) {
      return res.status(404).json({
        error:
          'No actual file was saved with this earlier record (only its filename was stored). Please upload a fresh copy using "Upload New Version".',
        code: 'FILE_BYTES_MISSING',
      });
    }

    const safeFileName = sanitizeDocumentFileName(rawFileName, doc.documentTitle || 'document', parsed.mimeType);
    const shouldDownload = forceDownload || !isInlinePreviewableMime(parsed.mimeType);

    try {
      await db.insert(documentAccessLogs).values({
        documentId: doc.id,
        employeeId: doc.employeeId,
        userId: req.dbUser?.id || null,
        accessType: shouldDownload ? 'DOWNLOAD' : 'PREVIEW',
        ipAddress: req.ip || null,
        userAgent: req.get('user-agent') || null,
        confidentialityLevel: doc.confidentialityLevel,
      });
    } catch (logErr) {
      console.warn('Document access log warning:', logErr);
    }

    res.setHeader('Content-Type', parsed.mimeType);
    res.setHeader('Content-Length', String(parsed.buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${shouldDownload ? 'attachment' : 'inline'}; filename="${safeFileName.replace(/"/g, '')}"`
    );
    return res.send(parsed.buffer);
  } catch (error: any) {
    console.error('Error serving document file:', error);
    return res.status(500).json({ error: error.message || 'Unable to read document file.' });
  }
});

// Single Document by ID (with access audit log)
documentRouter.get('/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: `Invalid document ID format: ${id}` });
    }

    const rows = await db
      .select({
        doc: employeeDocPublicColumns,
        hasStoredFile: sql<boolean>`(${employeeDocuments.fileUrl} LIKE 'data:%' AND ${employeeDocuments.fileUrl} LIKE '%;base64,%') OR (${employeeDocuments.fileUrl} LIKE '/api/documents/letters/%')`,
        letterFileUrl: sql<string | null>`CASE WHEN ${employeeDocuments.fileUrl} LIKE '/api/documents/letters/%' THEN ${employeeDocuments.fileUrl} ELSE NULL END`,
        emp: employees,
        dept: departments,
        desig: designations,
        cat: documentCategories,
        verifier: verifierUsers,
        uploader: uploaderUsers,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(documentCategories, eq(employeeDocuments.categoryId, documentCategories.id))
      .leftJoin(verifierUsers, eq(employeeDocuments.verifiedBy, verifierUsers.id))
      .leftJoin(uploaderUsers, eq(employeeDocuments.uploadedByUserId, uploaderUsers.id))
      .where(eq(employeeDocuments.id, id))
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const { doc, hasStoredFile, letterFileUrl, emp, dept, desig, cat, verifier, uploader } = rows[0];
    if (!canAccessDocumentCompany(req, doc.companyId || emp.companyId)) {
      return res.status(403).json({ error: 'You do not have permission to access this document.' });
    }

    // Log access
    await db.insert(documentAccessLogs).values({
      documentId: doc.id,
      employeeId: doc.employeeId,
      userId: req.dbUser?.id || null,
      accessType: 'VIEW',
      ipAddress: req.ip || null,
      userAgent: req.get('user-agent') || null,
      confidentialityLevel: doc.confidentialityLevel,
    });

    // Fetch versions (without raw base64 payloads)
    const versions = await db
      .select({
        version: docVersionPublicColumns,
        hasStoredFile: sql<boolean>`(${documentVersions.fileUrl} LIKE 'data:%' AND ${documentVersions.fileUrl} LIKE '%;base64,%') OR (${documentVersions.fileUrl} LIKE '/api/documents/letters/%')`,
        letterFileUrl: sql<string | null>`CASE WHEN ${documentVersions.fileUrl} LIKE '/api/documents/letters/%' THEN ${documentVersions.fileUrl} ELSE NULL END`,
        user: users,
      })
      .from(documentVersions)
      .leftJoin(users, eq(documentVersions.uploadedByUserId, users.id))
      .where(eq(documentVersions.documentId, doc.id))
      .orderBy(desc(documentVersions.versionNumber));

    const exp = computeExpiryInfo(doc.expiryDate, doc.hasExpiry);
    const fileInfo = getPublicDocumentFileUrl(doc.id, {
      rawFileUrl: letterFileUrl,
      hasStoredFile: Boolean(hasStoredFile),
    });

    return res.json({
      ...doc,
      fileUrl: fileInfo.fileUrl,
      hasStoredFile: fileInfo.hasStoredFile,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      employeeCode: emp.employeeId,
      departmentName: dept?.departmentName || '—',
      designationName: desig?.designationName || '—',
      categoryName: cat?.categoryName || doc.categoryCode,
      verifiedByName: verifier ? `${verifier.firstName} ${verifier.lastName}`.trim() : null,
      uploadedByName: uploader ? `${uploader.firstName} ${uploader.lastName}`.trim() : null,
      maskedDocumentNumber: maskDocumentNumber(doc.documentNumber, doc.documentType),
      daysToExpiry: exp.daysToExpiry,
      expiryState: exp.expiryState,
      versions: versions.map(({ version, hasStoredFile: vHasFile, letterFileUrl: vLetterUrl, user }) => {
        const vFileInfo = getPublicDocumentFileUrl(doc.id, {
          rawFileUrl: vLetterUrl,
          hasStoredFile: Boolean(vHasFile),
          versionNumber: version.versionNumber,
        });
        return {
          ...version,
          fileUrl: vFileInfo.fileUrl,
          hasStoredFile: vFileInfo.hasStoredFile,
          uploadedByName: user ? `${user.firstName} ${user.lastName}`.trim() : 'System',
        };
      }),
    });
  } catch (error: any) {
    console.error('Error fetching document details:', error);
    return res.status(500).json({ error: error.message });
  }
});


// Update Document Metadata
documentRouter.put('/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: `Invalid document ID format: ${id}` });
    }
    const {
      documentTitle,
      documentNumber,
      description,
      issuingAuthority,
      issueDate,
      effectiveDate,
      expiryDate,
      hasExpiry,
      confidentialityLevel,
      remarks,
      isArchived,
      status,
      letterHtml,
    } = req.body;

    const [existingDoc] = await db
      .select()
      .from(employeeDocuments)
      .where(eq(employeeDocuments.id, id))
      .limit(1);

    if (!existingDoc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const updateValues: any = {
      updatedAt: new Date(),
    };
    if (documentTitle !== undefined) updateValues.documentTitle = documentTitle;
    if (documentNumber !== undefined) updateValues.documentNumber = documentNumber;
    if (description !== undefined) updateValues.description = description;
    if (issuingAuthority !== undefined) updateValues.issuingAuthority = issuingAuthority;
    if (issueDate !== undefined) updateValues.issueDate = issueDate || null;
    if (effectiveDate !== undefined) updateValues.effectiveDate = effectiveDate || null;
    if (expiryDate !== undefined) updateValues.expiryDate = hasExpiry ? (expiryDate || null) : null;
    if (hasExpiry !== undefined) updateValues.hasExpiry = hasExpiry ?? Boolean(expiryDate);
    if (confidentialityLevel !== undefined) updateValues.confidentialityLevel = confidentialityLevel;
    if (remarks !== undefined) updateValues.remarks = remarks;
    if (isArchived !== undefined) updateValues.isArchived = isArchived ?? false;
    if (status !== undefined) updateValues.status = status || 'ACTIVE';

    if (letterHtml !== undefined && typeof letterHtml === 'string') {
      const prevMeta = (existingDoc.metadataJson as Record<string, any>) || {};
      updateValues.metadataJson = {
        ...prevMeta,
        letterHtml,
      };
      updateValues.fileSizeBytes = letterHtml.length;
    }

    const [updated] = await db
      .update(employeeDocuments)
      .set(updateValues)
      .where(eq(employeeDocuments.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'DOCUMENTS',
      tableName: 'employee_documents',
      recordId: id,
      newState: { documentTitle, confidentialityLevel },
    });

    return res.json(updated);
  } catch (error: any) {
    console.error('Error updating document:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Verify / Reject Document
documentRouter.post('/:id/verify', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: `Invalid document ID format: ${id}` });
    }
    const { verificationStatus, verificationRemarks, rejectionReason, isOriginalVerified } = req.body;

    if (!['VERIFIED', 'REJECTED', 'PENDING'].includes(verificationStatus)) {
      return res.status(400).json({ error: 'Valid verification status is required.' });
    }

    const [updated] = await db
      .update(employeeDocuments)
      .set({
        verificationStatus,
        verificationRemarks,
        rejectionReason: verificationStatus === 'REJECTED' ? rejectionReason : null,
        isOriginalVerified: verificationStatus === 'VERIFIED' ? (isOriginalVerified ?? true) : false,
        verifiedBy: req.dbUser?.id || null,
        verifiedDate: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(employeeDocuments.id, id))
      .returning();

    // Log access
    await db.insert(documentAccessLogs).values({
      documentId: id,
      employeeId: updated.employeeId,
      userId: req.dbUser?.id || null,
      accessType: 'VERIFY',
      ipAddress: req.ip || null,
      userAgent: req.get('user-agent') || null,
      confidentialityLevel: updated.confidentialityLevel,
      justificationReason: `Verification changed to ${verificationStatus}: ${verificationRemarks || ''}`,
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'DOCUMENTS',
      tableName: 'employee_documents',
      recordId: id,
      newState: { verificationStatus, verificationRemarks },
    });

    return res.json(updated);
  } catch (error: any) {
    console.error('Error verifying document:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Upload New Version (Version Control)
documentRouter.post('/:id/new-version', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: `Invalid document ID format: ${id}` });
    }
    const { fileDataUrl, fileName, fileMimeType, changeReason } = req.body;

    const validatedFile = validateDocumentFileDataUrl(fileDataUrl, fileName, fileMimeType);
    if (!validatedFile.ok) {
      return res.status(400).json({ error: validatedFile.error });
    }

    const docRows = await db
      .select({
        id: employeeDocuments.id,
        companyId: employeeDocuments.companyId,
        currentVersionNumber: employeeDocuments.currentVersionNumber,
        documentTitle: employeeDocuments.documentTitle,
        empCompanyId: employees.companyId,
      })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .where(eq(employeeDocuments.id, id))
      .limit(1);

    if (docRows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const doc = docRows[0];
    if (!canAccessDocumentCompany(req, doc.companyId || doc.empCompanyId)) {
      return res.status(403).json({ error: 'You do not have permission to update this document.' });
    }

    const nextVersion = (doc.currentVersionNumber || 1) + 1;

    // Insert into versions
    const [version] = await db
      .insert(documentVersions)
      .values({
        documentId: id,
        versionNumber: nextVersion,
        fileUrl: validatedFile.dataUrl,
        fileName: validatedFile.fileName,
        fileSizeBytes: validatedFile.fileSizeBytes,
        fileMimeType: validatedFile.mimeType,
        changeReason: changeReason || `Version ${nextVersion} uploaded`,
        uploadedByUserId: req.dbUser?.id || null,
      })
      .returning();

    // Update main document record
    const [updatedDoc] = await db
      .update(employeeDocuments)
      .set({
        currentVersionNumber: nextVersion,
        fileUrl: validatedFile.dataUrl,
        fileName: validatedFile.fileName,
        fileSizeBytes: validatedFile.fileSizeBytes,
        fileMimeType: validatedFile.mimeType,
        verificationStatus: 'PENDING', // Re-verify on new version upload
        updatedAt: new Date(),
      })
      .where(eq(employeeDocuments.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'DOCUMENTS',
      tableName: 'employee_documents',
      recordId: id,
      newState: {
        newVersion: nextVersion,
        changeReason,
        fileName: validatedFile.fileName,
        fileMimeType: validatedFile.mimeType,
        fileSizeBytes: validatedFile.fileSizeBytes,
      },
    });

    const { fileUrl: _uRaw, ...safeUpdatedDoc } = updatedDoc;
    const { fileUrl: _vRaw, ...safeVersion } = version;
    return res.json({
      document: {
        ...safeUpdatedDoc,
        fileUrl: `/api/documents/${encodeURIComponent(id)}/file`,
        hasStoredFile: true,
      },
      version: {
        ...safeVersion,
        fileUrl: `/api/documents/${encodeURIComponent(id)}/file?version=${nextVersion}`,
        hasStoredFile: true,
        uploadedByName: req.dbUser
          ? `${req.dbUser.firstName} ${req.dbUser.lastName}`.trim()
          : 'System',
      },
    });
  } catch (error: any) {
    console.error('Error creating document version:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Get Document Versions
documentRouter.get('/:id/versions', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: `Invalid document ID format: ${id}` });
    }

    const docRows = await db
      .select({ companyId: employeeDocuments.companyId, empCompanyId: employees.companyId })
      .from(employeeDocuments)
      .innerJoin(employees, eq(employeeDocuments.employeeId, employees.id))
      .where(eq(employeeDocuments.id, id))
      .limit(1);

    if (docRows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }
    if (!canAccessDocumentCompany(req, docRows[0].companyId || docRows[0].empCompanyId)) {
      return res.status(403).json({ error: 'You do not have permission to view this document.' });
    }

    const versions = await db
      .select({
        version: docVersionPublicColumns,
        hasStoredFile: sql<boolean>`(${documentVersions.fileUrl} LIKE 'data:%' AND ${documentVersions.fileUrl} LIKE '%;base64,%') OR (${documentVersions.fileUrl} LIKE '/api/documents/letters/%')`,
        letterFileUrl: sql<string | null>`CASE WHEN ${documentVersions.fileUrl} LIKE '/api/documents/letters/%' THEN ${documentVersions.fileUrl} ELSE NULL END`,
        user: users,
      })
      .from(documentVersions)
      .leftJoin(users, eq(documentVersions.uploadedByUserId, users.id))
      .where(eq(documentVersions.documentId, id))
      .orderBy(desc(documentVersions.versionNumber));

    return res.json(
      versions.map(({ version, hasStoredFile, letterFileUrl, user }) => {
        const vFileInfo = getPublicDocumentFileUrl(id, {
          rawFileUrl: letterFileUrl,
          hasStoredFile: Boolean(hasStoredFile),
          versionNumber: version.versionNumber,
        });
        return {
          ...version,
          fileUrl: vFileInfo.fileUrl,
          hasStoredFile: vFileInfo.hasStoredFile,
          uploadedByName: user ? `${user.firstName} ${user.lastName}`.trim() : 'System',
        };
      })
    );
  } catch (error: any) {
    console.error('Error fetching document versions:', error);
    return res.status(500).json({ error: error.message });
  }
});

