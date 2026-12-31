import { Router } from 'express';
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import * as XLSX from '../../utils/excelAdapter.ts';
import { db } from '../../db/index.ts';
import { sanitizeUuid } from '../utils/sanitize.ts';
import {
  bulkImportBatches,
  bulkImportErrors,
  bulkImportRecords,
  companies,
  users,
  locations,
  departments,
  designations,
  grades,
  shifts,
  employees,
  leaveTypes as leave_types,
  leaveYears,
  costCentres,
  employeeCategories,
  salaryStructures as salary_structures,
} from '../../db/schema.ts';
import { type AuthRequest } from '../../middleware/auth.ts';
import { BULK_IMPORT_TEMPLATES } from './templateDefinitions.ts';
import { validateImportPayload } from './validationEngine.ts';
import { processImportBatch, rollbackImportBatch } from './importProcessor.ts';
import type { BulkImportType } from '../../types/bulkImport.ts';

export const bulkImportRouter = Router();

/**
 * Safely fetches reference lookups matching the current import entity type.
 * Each query is wrapped in try/catch returning [] so if a table does not exist
 * yet or fails, the route returns empty lookup options without throwing a 500 error.
 */
export async function fetchEntityLookups(entityOrType: string) {
  const norm = (entityOrType || '').trim().toLowerCase();

  const isDesignations = norm === 'designations' || norm === 'designation';
  const isEmployees = norm === 'employees' || norm === 'employee' || norm.includes('employee');
  const isLeaveRelated = norm.includes('leave');
  const isPayrollCompensation =
    norm.includes('salar') ||
    norm.includes('payroll') ||
    norm.includes('compensation') ||
    norm.includes('structure') ||
    norm.includes('fuel');
  const isLoans = norm.includes('loan');
  const isDepartment = norm.includes('department') || norm.includes('section');
  const isGrade = norm.includes('grade');
  const isShift = norm.includes('shift');
  const isAttendance = norm.includes('attendance') || norm.includes('punch') || norm.includes('roster');
  const isCostCentre = norm.includes('cost_centre') || norm.includes('cost_center');

  let companiesList: { id: string; code: string; name: string; legalName?: string | null }[] = [];
  let locationsList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let departmentsList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let designationsList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let gradesList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let shiftsList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let employeesList: { id: string; employeeId: string; fullName: string; status: string; companyId?: string | null }[] = [];
  let leaveTypesList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let leaveYearsList: { id: string; name: string; yearCode?: string | null; companyId?: string | null; status?: string | null; isCurrent?: boolean | null; startDate: string; endDate: string }[] = [];
  let costCentresList: { id: string; code: string; name: string; companyId?: string | null }[] = [];
  let employeeCategoriesList: { id: string; code: string; name: string }[] = [];
  let salaryStructuresList: { id: string; code: string; name: string; companyId?: string | null }[] = [];

  // 1. Companies: Always load legal entities so all bulk uploaders and validation recognize all companies
  try {
    companiesList = await db
      .select({
        id: companies.id,
        code: companies.companyCode,
        name: companies.companyName,
        legalName: companies.legalName,
      })
      .from(companies);
  } catch (err) {
    companiesList = [];
  }

  // RULE: If entity === 'designations', only query 'companies'
  if (isDesignations) {
    return {
      companies: companiesList,
      locations: [],
      departments: [],
      designations: [],
      grades: [],
      shifts: [],
      employees: [],
      leaveTypes: [],
      leaveYears: [],
      costCentres: [],
      employeeCategories: [],
      salaryStructures: [],
    };
  }

  // RULE: If entity === 'employees', only query relevant employee lookups
  if (isEmployees) {
    try {
      locationsList = await db
        .select({
          id: locations.id,
          code: locations.locationCode,
          name: locations.locationName,
          companyId: locations.companyId,
        })
        .from(locations);
    } catch (err) {
      locationsList = [];
    }

    try {
      departmentsList = await db
        .select({
          id: departments.id,
          code: departments.departmentCode,
          name: departments.departmentName,
          companyId: departments.companyId,
        })
        .from(departments);
    } catch (err) {
      departmentsList = [];
    }

    try {
      designationsList = await db
        .select({
          id: designations.id,
          code: designations.designationCode,
          name: designations.designationName,
          companyId: designations.companyId,
        })
        .from(designations);
    } catch (err) {
      designationsList = [];
    }

    try {
      gradesList = await db
        .select({
          id: grades.id,
          code: grades.gradeCode,
          name: grades.gradeName,
          companyId: grades.companyId,
        })
        .from(grades);
    } catch (err) {
      gradesList = [];
    }

    try {
      shiftsList = await db
        .select({
          id: shifts.id,
          code: shifts.shiftCode,
          name: shifts.shiftName,
          companyId: shifts.companyId,
        })
        .from(shifts);
    } catch (err) {
      shiftsList = [];
    }

    try {
      employeesList = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          status: employees.status,
          companyId: employees.companyId,
        })
        .from(employees);
    } catch (err) {
      employeesList = [];
    }

    try {
      costCentresList = await db
        .select({
          id: costCentres.id,
          code: costCentres.costCentreCode,
          name: costCentres.costCentreName,
          companyId: costCentres.companyId,
        })
        .from(costCentres);
    } catch (err) {
      costCentresList = [];
    }

    try {
      employeeCategoriesList = await db
        .select({
          id: employeeCategories.id,
          code: employeeCategories.categoryCode,
          name: employeeCategories.categoryName,
        })
        .from(employeeCategories);
    } catch (err) {
      employeeCategoriesList = [];
    }
  }

  // RULE: Only query 'leave_types' if the imported entity is leave-related
  if (isLeaveRelated) {
    try {
      leaveTypesList = await db
        .select({
          id: leave_types.id,
          code: leave_types.leaveCode,
          name: leave_types.leaveName,
          companyId: leave_types.companyId,
        })
        .from(leave_types);
    } catch (err) {
      leaveTypesList = [];
    }

    try {
      leaveYearsList = await db
        .select({
          id: leaveYears.id,
          name: leaveYears.yearName,
          yearCode: leaveYears.yearCode,
          companyId: leaveYears.companyId,
          status: leaveYears.status,
          isCurrent: leaveYears.isCurrent,
          startDate: leaveYears.startDate,
          endDate: leaveYears.endDate,
        })
        .from(leaveYears);
    } catch (err) {
      leaveYearsList = [];
    }

    try {
      employeesList = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          status: employees.status,
          companyId: employees.companyId,
        })
        .from(employees);
    } catch (err) {
      employeesList = [];
    }
  }

  // RULE: Only query 'salary_structures' if the imported entity is payroll/compensation
  if (isPayrollCompensation) {
    try {
      salaryStructuresList = await db
        .select({
          id: salary_structures.id,
          code: salary_structures.structureCode,
          name: salary_structures.structureName,
          companyId: salary_structures.companyId,
        })
        .from(salary_structures);
    } catch (err) {
      salaryStructuresList = [];
    }

    try {
      employeesList = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          status: employees.status,
          companyId: employees.companyId,
        })
        .from(employees);
    } catch (err) {
      employeesList = [];
    }
  }

  // Loans lookups
  if (isLoans && employeesList.length === 0) {
    try {
      employeesList = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          status: employees.status,
          companyId: employees.companyId,
        })
        .from(employees);
    } catch (err) {
      employeesList = [];
    }
  }

  // Attendance / Shift roster lookups
  if (isAttendance || isShift) {
    if (shiftsList.length === 0) {
      try {
        shiftsList = await db
          .select({
            id: shifts.id,
            code: shifts.shiftCode,
            name: shifts.shiftName,
            companyId: shifts.companyId,
          })
          .from(shifts);
      } catch (err) {
        shiftsList = [];
      }
    }
    if (employeesList.length === 0) {
      try {
        employeesList = await db
          .select({
            id: employees.id,
            employeeId: employees.employeeId,
            fullName: employees.fullName,
            status: employees.status,
            companyId: employees.companyId,
          })
          .from(employees);
      } catch (err) {
        employeesList = [];
      }
    }
  }

  // Department / Sections
  if (isDepartment && departmentsList.length === 0) {
    try {
      departmentsList = await db
        .select({
          id: departments.id,
          code: departments.departmentCode,
          name: departments.departmentName,
          companyId: departments.companyId,
        })
        .from(departments);
    } catch (err) {
      departmentsList = [];
    }
  }

  // Grades
  if (isGrade && gradesList.length === 0) {
    try {
      gradesList = await db
        .select({
          id: grades.id,
          code: grades.gradeCode,
          name: grades.gradeName,
          companyId: grades.companyId,
        })
        .from(grades);
    } catch (err) {
      gradesList = [];
    }
  }

  return {
    companies: companiesList,
    locations: locationsList,
    departments: departmentsList,
    designations: designationsList,
    grades: gradesList,
    shifts: shiftsList,
    employees: employeesList,
    leaveTypes: leaveTypesList,
    leaveYears: leaveYearsList,
    costCentres: costCentresList,
    employeeCategories: employeeCategoriesList,
    salaryStructures: salaryStructuresList,
  };
}

// Optional: GET /lookups - Retrieve reference options for a specific entity type
bulkImportRouter.get('/lookups', async (req, res) => {
  try {
    const entity = (req.query.entity || req.query.importType || '') as string;
    const lookupOptions = await fetchEntityLookups(entity);
    res.json(lookupOptions);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch lookup options' });
  }
});

// 1. GET /templates - List all available templates
bulkImportRouter.get('/templates', (req, res) => {
  try {
    const list = Object.values(BULK_IMPORT_TEMPLATES).map((t) => ({
      importType: t.importType,
      module: t.module,
      title: t.title,
      description: t.description,
      templateVersion: t.templateVersion,
      versionDate: t.versionDate,
      status: t.status,
      supportedModes: t.supportedModes,
      columnsCount: t.columns.length,
      columns: t.columns,
    }));
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to list templates' });
  }
});

// 2. GET /templates/:type/download - Download CSV or XLSX template
bulkImportRouter.get('/templates/:type/download', async (req, res) => {
  try {
    const type = req.params.type as BulkImportType;
    const format = (req.query.format as string) || 'csv'; // 'csv' or 'xlsx'
    const template = BULK_IMPORT_TEMPLATES[type];

    if (!template) {
      return res.status(404).json({ error: `Template for "${type}" not found` });
    }

    // Build headers and sample row
    const headers = template.columns.map((col) => col.key);
    const displayHeaders = template.columns.map((col) => `${col.name} ${col.required ? '(*)' : ''}`);
    const sampleRow: Record<string, any> = {};
    const instructionsRow: Record<string, any> = {};

    for (const col of template.columns) {
      sampleRow[col.key] = col.example;
      instructionsRow[col.key] = `[${col.type.toUpperCase()}] ${col.description}`;
    }

    // Create SheetJS workbook
    const wsData = [
      headers, // Row 1: Technical keys (ideal for system matching)
      displayHeaders, // Row 2: Human readable names
      headers.map((k) => sampleRow[k]), // Row 3: Example data
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Set column widths
    ws['!cols'] = template.columns.map((col) => ({
      wch: Math.max(col.name.length + 5, 20),
    }));

    XLSX.utils.book_append_sheet(wb, ws, template.title.slice(0, 30));

    // For XLSX, add an Instructions & Field Guide documentation worksheet and Reference Master sheets
    if (format === 'xlsx') {
      const guideHeaders = ['Column Name', 'Field Key', 'Required', 'Data Type', 'Sample Example', 'Description', 'Allowed Values / Constraints'];
      const guideRows = template.columns.map((col) => [
        col.name,
        col.key,
        col.required ? 'YES' : 'NO',
        col.type.toUpperCase(),
        col.example || '',
        col.description || '',
        col.allowedValues ? col.allowedValues.join(', ') : (col.format || ''),
      ]);

      const wsGuide = XLSX.utils.aoa_to_sheet([guideHeaders, ...guideRows]);
      wsGuide['!cols'] = [
        { wch: 25 },
        { wch: 25 },
        { wch: 12 },
        { wch: 15 },
        { wch: 25 },
        { wch: 45 },
        { wch: 45 },
      ];
      XLSX.utils.book_append_sheet(wb, wsGuide, 'Field Guide & Guide');

      // Reference sheets for employee uploads
      if (type === 'EMPLOYEE_MASTER' || type === 'EMPLOYEE_ASSIGNMENTS') {
        const refHeaders = ['Display Name / Title (Use in Upload)', 'System Code'];
        const wsDept = XLSX.utils.aoa_to_sheet([refHeaders, ['Human Resources', 'DEP-HR'], ['Information Technology', 'IT-01'], ['Production & Manufacturing', 'PRD-01'], ['Finance & Accounts', 'FIN-01'], ['Quality Assurance', 'QA-01']]);
        wsDept['!cols'] = [{ wch: 35 }, { wch: 15 }];
        XLSX.utils.book_append_sheet(wb, wsDept, 'Ref - Departments');

        const wsDesig = XLSX.utils.aoa_to_sheet([refHeaders, ['Manager HR', 'DSG-MHR'], ['Senior Software Engineer', 'DES-ENG'], ['Production Supervisor', 'DES-SUP'], ['Accounts Officer', 'DES-ACC']]);
        wsDesig['!cols'] = [{ wch: 35 }, { wch: 15 }];
        XLSX.utils.book_append_sheet(wb, wsDesig, 'Ref - Designations');

        const wsLoc = XLSX.utils.aoa_to_sheet([refHeaders, ['Main Corporate Plant', 'HO-KHI'], ['North Distribution Hub', 'PLANT-02'], ['Head Office Karachi', 'HO-01']]);
        wsLoc['!cols'] = [{ wch: 35 }, { wch: 15 }];
        XLSX.utils.book_append_sheet(wb, wsLoc, 'Ref - Locations');
      }

      if (type === 'LEAVE_APPLICATIONS') {
        let ltRows: Array<{ leaveCode: string; leaveName: string; paidOrUnpaid: string; companyId: string | null }> = [];
        let lyRows: Array<{ yearCode: string; yearName: string; startDate: string; endDate: string; status: string; isCurrent: boolean; companyId: string }> = [];
        let compNameById = new Map<string, string>();
        try {
          const compRows = await db
            .select({ id: companies.id, companyCode: companies.companyCode, companyName: companies.companyName })
            .from(companies);
          for (const c of compRows) {
            compNameById.set(c.id, `${c.companyCode} - ${c.companyName}`);
          }
        } catch {
          compNameById = new Map();
        }
        try {
          ltRows = await db
            .select({
              leaveCode: leave_types.leaveCode,
              leaveName: leave_types.leaveName,
              paidOrUnpaid: leave_types.paidOrUnpaid,
              companyId: leave_types.companyId,
            })
            .from(leave_types);
        } catch {
          ltRows = [];
        }
        try {
          lyRows = await db
            .select({
              yearCode: leaveYears.yearCode,
              yearName: leaveYears.yearName,
              startDate: leaveYears.startDate,
              endDate: leaveYears.endDate,
              status: leaveYears.status,
              isCurrent: leaveYears.isCurrent,
              companyId: leaveYears.companyId,
            })
            .from(leaveYears);
        } catch {
          lyRows = [];
        }

        const ltData: any[][] = [['Leave Code (Use in Upload)', 'Leave Name', 'Paid / Unpaid', 'Company Scope']];
        if (ltRows.length > 0) {
          for (const lt of ltRows) {
            ltData.push([
              lt.leaveCode,
              lt.leaveName,
              String(lt.paidOrUnpaid || 'PAID').toUpperCase() === 'UNPAID' ? 'UNPAID (LWP)' : 'PAID',
              lt.companyId ? (compNameById.get(lt.companyId) || lt.companyId) : 'ALL (Shared)',
            ]);
          }
        } else {
          ltData.push(['AL', 'Annual Leave', 'PAID', 'ALL (Shared)'], ['CL', 'Casual Leave', 'PAID', 'ALL (Shared)'], ['SL', 'Sick Leave', 'PAID', 'ALL (Shared)'], ['LWP', 'Leave Without Pay', 'UNPAID (LWP)', 'ALL (Shared)']);
        }
        const wsLt = XLSX.utils.aoa_to_sheet(ltData);
        wsLt['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 16 }, { wch: 28 }];
        XLSX.utils.book_append_sheet(wb, wsLt, 'Ref - Leave Types');

        const lyData: any[][] = [['Year Code', 'Leave Year Name', 'Company', 'Start Date', 'End Date', 'Status', 'Current']];
        for (const ly of lyRows) {
          lyData.push([
            ly.yearCode,
            ly.yearName,
            compNameById.get(ly.companyId) || ly.companyId,
            String(ly.startDate || '').slice(0, 10),
            String(ly.endDate || '').slice(0, 10),
            ly.status,
            ly.isCurrent ? 'YES' : 'NO',
          ]);
        }
        const wsLy = XLSX.utils.aoa_to_sheet(lyData);
        wsLy['!cols'] = [{ wch: 16 }, { wch: 32 }, { wch: 28 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }];
        XLSX.utils.book_append_sheet(wb, wsLy, 'Ref - Leave Years');
      }
    }

    const fileName = `${type.toLowerCase()}_template_${template.templateVersion}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;

    if (format === 'xlsx') {
      const buf = await XLSX.writeBuffer(wb);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(buf);
    } else {
      // CSV format
      const csvContent = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(csvContent);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to download template' });
  }
});

// 3. POST /validate - Stage 1: File reading, mapping, validation & preview
bulkImportRouter.post('/validate', async (req: AuthRequest, res) => {
  try {
    const {
      importType,
      entity,
      importMode = 'INSERT_ONLY',
      companyId,
      columnMappings = [],
      rawRows = [],
      fileName = 'upload.csv',
      fileSize = 0,
    } = req.body;

    const targetEntity = (entity || importType || '').toString();

    if (!targetEntity) {
      return res.status(400).json({ error: 'importType or entity is required.' });
    }

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ error: 'Uploaded file has no data rows.' });
    }

    if (rawRows.length > 50000) {
      return res.status(400).json({ error: 'File exceeds maximum upload batch limit of 50,000 rows.' });
    }

    // Safely and selectively fetch only matching reference lookups
    const lookupOptions = await fetchEntityLookups(targetEntity);
    const resolvedCompanyId = companyId && companyId !== 'ALL' && companyId !== 'all' ? sanitizeUuid(companyId) : null;

    const validationResult = await validateImportPayload({
      importType: (importType || targetEntity.toUpperCase()) as any,
      importMode,
      companyId: resolvedCompanyId,
      columnMappings,
      rawRows,
      fileName,
      fileSize,
      lookupOptions,
    });

    res.json({
      ...validationResult,
      lookupOptions,
    });
  } catch (error: any) {
    console.error('Validation error:', error);
    res.status(500).json({ error: error.message || 'Validation failed' });
  }
});

// 4. POST /execute - Stage 2: Confirmed execution and batch generation
bulkImportRouter.post('/execute', async (req: AuthRequest, res) => {
  try {
    const {
      importType,
      importMode = 'INSERT_ONLY',
      companyId,
      fileName = 'upload.csv',
      fileSize = 0,
      templateVersion = 'v1.0.0',
      columnMappings = [],
      validRows = [],
    } = req.body;

    if (!importType) {
      return res.status(400).json({ error: 'importType is required.' });
    }

    if (!Array.isArray(validRows) || validRows.length === 0) {
      return res.status(400).json({ error: 'No validated rows provided for import.' });
    }

    const resolvedCompanyId = companyId && companyId !== 'ALL' && companyId !== 'all' ? sanitizeUuid(companyId) : null;

    const batch = await processImportBatch({
      importType,
      importMode,
      companyId: resolvedCompanyId,
      fileName,
      fileSize,
      templateVersion,
      columnMappings,
      validRows,
      userId: req.dbUser?.id || null,
      userEmail: req.user?.email,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(batch);
  } catch (error: any) {
    console.error('Execution error:', error);
    res.status(500).json({ error: error.message || 'Import execution failed' });
  }
});

// 5. GET /batches - List import history
bulkImportRouter.get('/batches', async (req, res) => {
  try {
    const rawCompanyId = req.query.companyId as string;
    const companyId = rawCompanyId && rawCompanyId !== 'ALL' && rawCompanyId !== 'all' ? sanitizeUuid(rawCompanyId) : null;
    const importType = req.query.importType as string;

    const conditions = [];
    if (companyId) {
      conditions.push(or(eq(bulkImportBatches.companyId, companyId), isNull(bulkImportBatches.companyId)));
    }
    if (importType && importType !== 'ALL' && importType !== 'all') {
      conditions.push(eq(bulkImportBatches.importType, importType as any));
    }

    const query = db
      .select({
        id: bulkImportBatches.id,
        batchNumber: bulkImportBatches.batchNumber,
        companyId: bulkImportBatches.companyId,
        companyName: companies.companyName,
        importType: bulkImportBatches.importType,
        templateVersion: bulkImportBatches.templateVersion,
        fileName: bulkImportBatches.fileName,
        fileSize: bulkImportBatches.fileSize,
        importMode: bulkImportBatches.importMode,
        status: bulkImportBatches.status,
        totalRows: bulkImportBatches.totalRows,
        validRows: bulkImportBatches.validRows,
        errorRows: bulkImportBatches.errorRows,
        warningRows: bulkImportBatches.warningRows,
        importedRows: bulkImportBatches.importedRows,
        skippedRows: bulkImportBatches.skippedRows,
        failedRows: bulkImportBatches.failedRows,
        summary: bulkImportBatches.summary,
        canRollback: bulkImportBatches.canRollback,
        isRolledBack: bulkImportBatches.isRolledBack,
        rollbackNotes: bulkImportBatches.rollbackNotes,
        rolledBackAt: bulkImportBatches.rolledBackAt,
        uploadedBy: bulkImportBatches.uploadedBy,
        uploadedByName: users.firstName,
        startedAt: bulkImportBatches.startedAt,
        completedAt: bulkImportBatches.completedAt,
        createdAt: bulkImportBatches.createdAt,
      })
      .from(bulkImportBatches)
      .leftJoin(companies, eq(bulkImportBatches.companyId, companies.id))
      .leftJoin(users, eq(bulkImportBatches.uploadedBy, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(bulkImportBatches.createdAt));

    const list = await query.limit(100);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch import batches' });
  }
});

// 6. GET /batches/:id - Get single batch details and errors
bulkImportRouter.get('/batches/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const [batch] = await db
      .select({
        id: bulkImportBatches.id,
        batchNumber: bulkImportBatches.batchNumber,
        companyId: bulkImportBatches.companyId,
        companyName: companies.companyName,
        importType: bulkImportBatches.importType,
        templateVersion: bulkImportBatches.templateVersion,
        fileName: bulkImportBatches.fileName,
        fileSize: bulkImportBatches.fileSize,
        importMode: bulkImportBatches.importMode,
        status: bulkImportBatches.status,
        totalRows: bulkImportBatches.totalRows,
        validRows: bulkImportBatches.validRows,
        errorRows: bulkImportBatches.errorRows,
        warningRows: bulkImportBatches.warningRows,
        importedRows: bulkImportBatches.importedRows,
        skippedRows: bulkImportBatches.skippedRows,
        failedRows: bulkImportBatches.failedRows,
        summary: bulkImportBatches.summary,
        canRollback: bulkImportBatches.canRollback,
        isRolledBack: bulkImportBatches.isRolledBack,
        rollbackNotes: bulkImportBatches.rollbackNotes,
        rolledBackAt: bulkImportBatches.rolledBackAt,
        uploadedBy: bulkImportBatches.uploadedBy,
        uploadedByName: users.firstName,
        startedAt: bulkImportBatches.startedAt,
        completedAt: bulkImportBatches.completedAt,
        createdAt: bulkImportBatches.createdAt,
      })
      .from(bulkImportBatches)
      .leftJoin(companies, eq(bulkImportBatches.companyId, companies.id))
      .leftJoin(users, eq(bulkImportBatches.uploadedBy, users.id))
      .where(eq(bulkImportBatches.id, id));

    if (!batch) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    const errors = await db
      .select()
      .from(bulkImportErrors)
      .where(eq(bulkImportErrors.batchId, id))
      .limit(500);

    const records = await db
      .select()
      .from(bulkImportRecords)
      .where(eq(bulkImportRecords.batchId, id))
      .limit(100);

    res.json({ batch, errors, records });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch batch details' });
  }
});

// 7. GET /batches/:id/errors/download - Download batch error report as CSV
bulkImportRouter.get('/batches/:id/errors/download', async (req, res) => {
  try {
    const { id } = req.params;
    const errors = await db
      .select()
      .from(bulkImportErrors)
      .where(eq(bulkImportErrors.batchId, id));

    const csvRows = [
      ['Row Number', 'Field', 'Severity', 'Error Message', 'Provided Value'],
      ...errors.map((e) => [
        e.rowNumber,
        e.field || 'General',
        e.severity,
        `"${(e.message || '').replace(/"/g, '""')}"`,
        `"${(e.providedValue || '').replace(/"/g, '""')}"`,
      ]),
    ];

    const csvContent = csvRows.map((r) => r.join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="import_errors_batch_${id}.csv"`);
    res.send(csvContent);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to download error report' });
  }
});

// 8. POST /batches/:id/rollback - Rollback an imported batch
bulkImportRouter.post('/batches/:id/rollback', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    const rolledBack = await rollbackImportBatch({
      batchId: id,
      userId: req.dbUser?.id || null,
      rollbackNotes: notes,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, batch: rolledBack });
  } catch (error: any) {
    console.error('Rollback error:', error);
    res.status(500).json({ error: error.message || 'Failed to rollback batch' });
  }
});
