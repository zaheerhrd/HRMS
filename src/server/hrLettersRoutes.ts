import { Router } from 'express';
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  departments,
  designations,
  employeeAddresses,
  employeeAssignments,
  employeeBankAccounts,
  employeeCategories,
  employeeCompensation,
  employeeIdentityDocuments,
  employeeMovementRequests,
  employeeSalaryComponents,
  employeeTaxInformation,
  employees,
  employmentTypes,
  grades,
  increments,
  locations,
  payrollEmployeeResults,
  payrollPeriods,
  salaryComponents,
  salaryRevisions,
  sections,
} from '../db/schema.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { sanitizeString, sanitizeUuid } from './utils/sanitize.ts';
import {
  buildLetterRefNumber,
  getHrLetterDef,
  isValidHrLetterType,
} from '../utils/hrLetterReports.ts';

export const hrLettersRouter = Router();

const MAX_BATCH_EMPLOYEES = 50;

function normalizeDateStr(val: unknown): string | null {
  if (!val) return null;
  const s = String(val).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

/**
 * GET /api/hr-letters/data
 * Loads live employee, company letterhead, compensation, latest payroll,
 * service history, promotions, increments, salary revisions, and transfers
 * for any of the 10 Official HR Certificates & Letters (HR-LTR-01 .. HR-LTR-10).
 *
 * Supports:
 * - Single employee mode (default)
 * - Batch mode (`batch=true`) returning up to 50 employees in the selected department/company
 */
hrLettersRouter.get('/data', async (req: AuthRequest, res) => {
  try {
    const rawLetterType = sanitizeString(req.query.letterType, 'salary-certificate');
    const letterType = isValidHrLetterType(rawLetterType) ? rawLetterType : 'salary-certificate';
    const def = getHrLetterDef(letterType)!;

    const requestedCompanyId = sanitizeUuid(req.query.companyId || req.query.company);
    const requestedDeptId = sanitizeUuid(req.query.departmentId || req.query.department);
    const requestedEmpParam = sanitizeString(req.query.employeeId || req.query.employee, '').trim();
    const requestedEmpUuid = sanitizeUuid(requestedEmpParam);
    const batchMode = String(req.query.batch || 'false').toLowerCase() === 'true';

    // Strict company isolation for non-super-admins with restricted dataScope
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({
        id: companies.id,
        companyCode: companies.companyCode,
        companyName: companies.companyName,
        legalName: companies.legalName,
        ntn: companies.ntn,
        address: companies.address,
        city: companies.city,
        province: companies.province,
        country: companies.country,
        phone: companies.phone,
        email: companies.email,
      })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : allCompanies[0];

    const targetCompId = selectedCompany?.id;

    // Dropdown lists scoped to selected company
    const [deptRows, empDropdownRows] = await Promise.all([
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          departmentId: employees.departmentId,
          employmentStatus: employees.employmentStatus,
        })
        .from(employees)
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(employees.departmentId, requestedDeptId) : sql`TRUE`
          )
        )
        .orderBy(asc(employees.employeeId)),
    ]);

    // Determine target employee IDs
    let targetEmpIds: string[] = [];
    if (batchMode) {
      targetEmpIds = empDropdownRows.slice(0, MAX_BATCH_EMPLOYEES).map((e) => e.id);
    } else if (requestedEmpUuid && empDropdownRows.some((e) => e.id === requestedEmpUuid)) {
      targetEmpIds = [requestedEmpUuid];
    } else if (requestedEmpParam) {
      const lower = requestedEmpParam.toLowerCase();
      const matched = empDropdownRows.find(
        (e) =>
          e.employeeId.toLowerCase() === lower ||
          e.fullName.toLowerCase().includes(lower) ||
          e.employeeId.toLowerCase().includes(lower)
      );
      if (matched) targetEmpIds = [matched.id];
    }

    if (targetEmpIds.length === 0 && empDropdownRows.length > 0 && !batchMode) {
      targetEmpIds = [empDropdownRows[0].id];
    }

    const issuedDate = new Date().toISOString().slice(0, 10);

    if (targetEmpIds.length === 0) {
      return res.json({
        meta: {
          letterType,
          formCode: def.formCode,
          title: def.title,
          documentHeading: def.documentHeading,
          issuedDate,
          batchMode,
          totalAvailableInScope: empDropdownRows.length,
          batchLimit: MAX_BATCH_EMPLOYEES,
        },
        company: selectedCompany || null,
        companies: allCompanies,
        departments: deptRows,
        employees: empDropdownRows,
        records: [],
      });
    }

    // Lookup maps scoped to company for resolving assignment & movement names cleanly
    const [locRows, allDeptMapRows, secRows, desigRows, gradeRows, empTypeRows, catRows] =
      await Promise.all([
        db
          .select({ id: locations.id, locationName: locations.locationName, city: locations.city })
          .from(locations)
          .where(targetCompId ? or(eq(locations.companyId, targetCompId), sql`${locations.companyId} IS NULL`) : sql`TRUE`),
        db
          .select({ id: departments.id, departmentName: departments.departmentName })
          .from(departments),
        db
          .select({ id: sections.id, sectionName: sections.sectionName })
          .from(sections),
        db
          .select({ id: designations.id, designationName: designations.designationName })
          .from(designations),
        db
          .select({ id: grades.id, gradeName: grades.gradeName, gradeCode: grades.gradeCode })
          .from(grades),
        db
          .select({ id: employmentTypes.id, typeName: employmentTypes.typeName })
          .from(employmentTypes),
        db
          .select({ id: employeeCategories.id, categoryName: employeeCategories.categoryName })
          .from(employeeCategories),
      ]);

    const locMap = new Map(locRows.map((r) => [r.id, r]));
    const deptMap = new Map(allDeptMapRows.map((r) => [r.id, r.departmentName]));
    const secMap = new Map(secRows.map((r) => [r.id, r.sectionName]));
    const desigMap = new Map(desigRows.map((r) => [r.id, r.designationName]));
    const gradeMap = new Map(gradeRows.map((r) => [r.id, r.gradeName || r.gradeCode]));
    const empTypeMap = new Map(empTypeRows.map((r) => [r.id, r.typeName]));
    const catMap = new Map(catRows.map((r) => [r.id, r.categoryName]));

    // Fetch all target employee master records & related details in parallel
    const [
      empRows,
      idDocRows,
      taxRows,
      addrRows,
      bankRows,
      compRows,
      payrollRows,
      assignmentRows,
      movementRows,
      incrementRows,
      revisionRows,
    ] = await Promise.all([
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          fatherName: employees.fatherName,
          gender: employees.gender,
          dateOfBirth: employees.dateOfBirth,
          joiningDate: employees.joiningDate,
          confirmationDate: employees.confirmationDate,
          lastWorkingDate: employees.lastWorkingDate,
          confirmationStatus: employees.confirmationStatus,
          salaryPaymentMethod: employees.salaryPaymentMethod,
          employmentStatus: employees.employmentStatus,
          status: employees.status,
          companyId: employees.companyId,
          locationId: employees.locationId,
          departmentId: employees.departmentId,
          sectionId: employees.sectionId,
          designationId: employees.designationId,
          gradeId: employees.gradeId,
          employmentTypeId: employees.employmentTypeId,
          employeeCategoryId: employees.employeeCategoryId,
          reportingToEmployeeId: employees.reportingToEmployeeId,
          mobileNumber: employees.mobileNumber,
          officialEmail: employees.officialEmail,
        })
        .from(employees)
        .where(
          and(
            inArray(employees.id, targetEmpIds),
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`
          )
        )
        .orderBy(asc(employees.employeeId)),
      db
        .select({
          employeeId: employeeIdentityDocuments.employeeId,
          documentType: employeeIdentityDocuments.documentType,
          documentNumber: employeeIdentityDocuments.documentNumber,
          createdAt: employeeIdentityDocuments.createdAt,
        })
        .from(employeeIdentityDocuments)
        .where(inArray(employeeIdentityDocuments.employeeId, targetEmpIds))
        .orderBy(desc(employeeIdentityDocuments.createdAt)),
      db
        .select({
          employeeId: employeeTaxInformation.employeeId,
          ntn: employeeTaxInformation.ntn,
          taxStatus: employeeTaxInformation.taxStatus,
          createdAt: employeeTaxInformation.createdAt,
        })
        .from(employeeTaxInformation)
        .where(inArray(employeeTaxInformation.employeeId, targetEmpIds))
        .orderBy(desc(employeeTaxInformation.createdAt)),
      db
        .select({
          employeeId: employeeAddresses.employeeId,
          addressType: employeeAddresses.addressType,
          addressLine1: employeeAddresses.addressLine1,
          addressLine2: employeeAddresses.addressLine2,
          city: employeeAddresses.city,
          province: employeeAddresses.province,
          country: employeeAddresses.country,
          isCurrent: employeeAddresses.isCurrent,
        })
        .from(employeeAddresses)
        .where(inArray(employeeAddresses.employeeId, targetEmpIds))
        .orderBy(desc(employeeAddresses.isCurrent), desc(employeeAddresses.createdAt)),
      db
        .select({
          employeeId: employeeBankAccounts.employeeId,
          bankName: employeeBankAccounts.bankName,
          branchName: employeeBankAccounts.branchName,
          accountTitle: employeeBankAccounts.accountTitle,
          accountNumber: employeeBankAccounts.accountNumber,
          iban: employeeBankAccounts.iban,
          paymentMethod: employeeBankAccounts.paymentMethod,
          isPrimary: employeeBankAccounts.isPrimary,
        })
        .from(employeeBankAccounts)
        .where(
          and(
            inArray(employeeBankAccounts.employeeId, targetEmpIds),
            eq(employeeBankAccounts.status, 'ACTIVE')
          )
        )
        .orderBy(desc(employeeBankAccounts.isPrimary), desc(employeeBankAccounts.createdAt)),
      db
        .select({
          id: employeeCompensation.id,
          employeeId: employeeCompensation.employeeId,
          basicSalary: employeeCompensation.basicSalary,
          grossSalary: employeeCompensation.grossSalary,
          currency: employeeCompensation.currency,
          paymentMethod: employeeCompensation.paymentMethod,
          effectiveFrom: employeeCompensation.effectiveFrom,
          isCurrent: employeeCompensation.isCurrent,
        })
        .from(employeeCompensation)
        .where(
          and(
            inArray(employeeCompensation.employeeId, targetEmpIds),
            eq(employeeCompensation.isCurrent, true)
          )
        )
        .orderBy(desc(employeeCompensation.effectiveFrom)),
      db
        .select({
          employeeId: payrollEmployeeResults.employeeId,
          salaryMonth: payrollPeriods.salaryMonth,
          periodName: payrollPeriods.periodName,
          basicSalary: payrollEmployeeResults.basicSalary,
          allowancesTotal: payrollEmployeeResults.allowancesTotal,
          grossSalary: payrollEmployeeResults.grossSalary,
          overtimeAmount: payrollEmployeeResults.overtimeAmount,
          bonusAmount: payrollEmployeeResults.bonusAmount,
          arrearsAmount: payrollEmployeeResults.arrearsAmount,
          totalEarnings: payrollEmployeeResults.totalEarnings,
          taxDeduction: payrollEmployeeResults.taxDeduction,
          eobiDeduction: payrollEmployeeResults.eobiDeduction,
          pessiDeduction: payrollEmployeeResults.pessiDeduction,
          loanDeduction: payrollEmployeeResults.loanDeduction,
          attendanceDeduction: payrollEmployeeResults.attendanceDeduction,
          lwpDeduction: payrollEmployeeResults.lwpDeduction,
          otherDeductions: payrollEmployeeResults.otherDeductions,
          totalDeductions: payrollEmployeeResults.totalDeductions,
          netSalary: payrollEmployeeResults.netSalary,
        })
        .from(payrollEmployeeResults)
        .innerJoin(payrollPeriods, eq(payrollEmployeeResults.payrollPeriodId, payrollPeriods.id))
        .where(
          and(
            inArray(payrollEmployeeResults.employeeId, targetEmpIds),
            targetCompId ? eq(payrollEmployeeResults.companyId, targetCompId) : sql`TRUE`
          )
        )
        .orderBy(desc(payrollPeriods.salaryMonth)),
      db
        .select({
          id: employeeAssignments.id,
          employeeId: employeeAssignments.employeeId,
          locationId: employeeAssignments.locationId,
          departmentId: employeeAssignments.departmentId,
          sectionId: employeeAssignments.sectionId,
          designationId: employeeAssignments.designationId,
          gradeId: employeeAssignments.gradeId,
          effectiveFrom: employeeAssignments.effectiveFrom,
          effectiveTo: employeeAssignments.effectiveTo,
          isCurrent: employeeAssignments.isCurrent,
          reason: employeeAssignments.reason,
        })
        .from(employeeAssignments)
        .where(inArray(employeeAssignments.employeeId, targetEmpIds))
        .orderBy(asc(employeeAssignments.effectiveFrom)),
      db
        .select({
          id: employeeMovementRequests.id,
          requestNumber: employeeMovementRequests.requestNumber,
          employeeId: employeeMovementRequests.employeeId,
          movementType: employeeMovementRequests.movementType,
          currentLocationId: employeeMovementRequests.currentLocationId,
          currentDepartmentId: employeeMovementRequests.currentDepartmentId,
          currentSectionId: employeeMovementRequests.currentSectionId,
          currentDesignationId: employeeMovementRequests.currentDesignationId,
          currentGradeId: employeeMovementRequests.currentGradeId,
          currentReportingToEmployeeId: employeeMovementRequests.currentReportingToEmployeeId,
          currentBasicSalary: employeeMovementRequests.currentBasicSalary,
          currentGrossSalary: employeeMovementRequests.currentGrossSalary,
          proposedLocationId: employeeMovementRequests.proposedLocationId,
          proposedDepartmentId: employeeMovementRequests.proposedDepartmentId,
          proposedSectionId: employeeMovementRequests.proposedSectionId,
          proposedDesignationId: employeeMovementRequests.proposedDesignationId,
          proposedGradeId: employeeMovementRequests.proposedGradeId,
          proposedReportingToEmployeeId: employeeMovementRequests.proposedReportingToEmployeeId,
          proposedBasicSalary: employeeMovementRequests.proposedBasicSalary,
          proposedGrossSalary: employeeMovementRequests.proposedGrossSalary,
          effectiveDate: employeeMovementRequests.effectiveDate,
          reason: employeeMovementRequests.reason,
          justification: employeeMovementRequests.justification,
          status: employeeMovementRequests.status,
          isTemporary: employeeMovementRequests.isTemporary,
          temporaryEndDate: employeeMovementRequests.temporaryEndDate,
        })
        .from(employeeMovementRequests)
        .where(
          and(
            inArray(employeeMovementRequests.employeeId, targetEmpIds),
            targetCompId ? eq(employeeMovementRequests.companyId, targetCompId) : sql`TRUE`
          )
        )
        .orderBy(desc(employeeMovementRequests.effectiveDate), desc(employeeMovementRequests.createdAt)),
      db
        .select({
          id: increments.id,
          incrementNumber: increments.incrementNumber,
          employeeId: increments.employeeId,
          currentSalary: increments.currentSalary,
          incrementAmount: increments.incrementAmount,
          incrementPercentage: increments.incrementPercentage,
          revisedSalary: increments.revisedSalary,
          effectiveDate: increments.effectiveDate,
          reason: increments.reason,
          status: increments.status,
          remarks: increments.remarks,
        })
        .from(increments)
        .where(
          and(
            inArray(increments.employeeId, targetEmpIds),
            targetCompId ? eq(increments.companyId, targetCompId) : sql`TRUE`
          )
        )
        .orderBy(desc(increments.effectiveDate), desc(increments.createdAt)),
      db
        .select({
          id: salaryRevisions.id,
          revisionNumber: salaryRevisions.revisionNumber,
          employeeId: salaryRevisions.employeeId,
          previousBasic: salaryRevisions.previousBasic,
          newBasic: salaryRevisions.newBasic,
          previousGross: salaryRevisions.previousGross,
          newGross: salaryRevisions.newGross,
          effectiveDate: salaryRevisions.effectiveDate,
          revisionType: salaryRevisions.revisionType,
          reason: salaryRevisions.reason,
          status: salaryRevisions.status,
          remarks: salaryRevisions.remarks,
        })
        .from(salaryRevisions)
        .where(
          and(
            inArray(salaryRevisions.employeeId, targetEmpIds),
            targetCompId ? eq(salaryRevisions.companyId, targetCompId) : sql`TRUE`
          )
        )
        .orderBy(desc(salaryRevisions.effectiveDate), desc(salaryRevisions.createdAt)),
    ]);

    // Fetch itemized salary components for active compensation records
    const compIds = compRows.map((c) => c.id);
    const compItemRows =
      compIds.length > 0
        ? await db
            .select({
              compensationId: employeeSalaryComponents.compensationId,
              amount: employeeSalaryComponents.amount,
              componentName: salaryComponents.componentName,
              componentCode: salaryComponents.componentCode,
              componentType: salaryComponents.componentType,
            })
            .from(employeeSalaryComponents)
            .innerJoin(salaryComponents, eq(employeeSalaryComponents.componentId, salaryComponents.id))
            .where(
              and(
                inArray(employeeSalaryComponents.compensationId, compIds),
                eq(employeeSalaryComponents.isActive, true)
              )
            )
            .orderBy(asc(salaryComponents.componentType), asc(salaryComponents.componentName))
        : [];

    const compItemsByCompId = new Map<string, typeof compItemRows>();
    for (const item of compItemRows) {
      const list = compItemsByCompId.get(item.compensationId) || [];
      list.push(item);
      compItemsByCompId.set(item.compensationId, list);
    }

    // Resolve reporting manager names
    const managerIds = Array.from(
      new Set(
        [
          ...empRows.map((e) => e.reportingToEmployeeId),
          ...movementRows.map((m) => m.currentReportingToEmployeeId),
          ...movementRows.map((m) => m.proposedReportingToEmployeeId),
        ].filter((id): id is string => Boolean(id))
      )
    );
    const managerRows =
      managerIds.length > 0
        ? await db
            .select({ id: employees.id, fullName: employees.fullName, employeeId: employees.employeeId })
            .from(employees)
            .where(inArray(employees.id, managerIds))
        : [];
    const managerMap = new Map(managerRows.map((m) => [m.id, `${m.fullName} (${m.employeeId})`]));

    // Build per-employee records
    const records = empRows.map((e) => {
      const cnicDoc = idDocRows.find(
        (d) => d.employeeId === e.id && String(d.documentType || '').toUpperCase().includes('CNIC')
      );
      const taxInfo = taxRows.find((t) => t.employeeId === e.id);
      const addr = addrRows.find((a) => a.employeeId === e.id);
      const bank = bankRows.find((b) => b.employeeId === e.id);
      const comp = compRows.find((c) => c.employeeId === e.id);
      const empPayrolls = payrollRows.filter((p) => p.employeeId === e.id);
      const latestPayroll = empPayrolls[0] || null;
      const empAssignments = assignmentRows
        .filter((a) => a.employeeId === e.id)
        .map((a) => ({
          id: a.id,
          effectiveFrom: normalizeDateStr(a.effectiveFrom),
          effectiveTo: normalizeDateStr(a.effectiveTo),
          isCurrent: Boolean(a.isCurrent),
          reason: a.reason || 'Assignment',
          locationName: (a.locationId && locMap.get(a.locationId)?.locationName) || '—',
          departmentName: (a.departmentId && deptMap.get(a.departmentId)) || '—',
          sectionName: (a.sectionId && secMap.get(a.sectionId)) || '—',
          designationName: (a.designationId && desigMap.get(a.designationId)) || '—',
          gradeName: (a.gradeId && gradeMap.get(a.gradeId)) || '—',
        }));

      const empMovements = movementRows.filter((m) => m.employeeId === e.id);
      const mapMovement = (m: (typeof empMovements)[number]) => ({
        id: m.id,
        requestNumber: m.requestNumber,
        movementType: m.movementType,
        effectiveDate: normalizeDateStr(m.effectiveDate),
        reason: m.reason,
        justification: m.justification,
        status: m.status,
        isTemporary: Boolean(m.isTemporary),
        temporaryEndDate: normalizeDateStr(m.temporaryEndDate),
        previous: {
          locationName: (m.currentLocationId && locMap.get(m.currentLocationId)?.locationName) || '—',
          departmentName: (m.currentDepartmentId && deptMap.get(m.currentDepartmentId)) || '—',
          sectionName: (m.currentSectionId && secMap.get(m.currentSectionId)) || '—',
          designationName: (m.currentDesignationId && desigMap.get(m.currentDesignationId)) || '—',
          gradeName: (m.currentGradeId && gradeMap.get(m.currentGradeId)) || '—',
          managerName: (m.currentReportingToEmployeeId && managerMap.get(m.currentReportingToEmployeeId)) || '—',
          basicSalary: Number(m.currentBasicSalary || 0),
          grossSalary: Number(m.currentGrossSalary || 0),
        },
        proposed: {
          locationName: (m.proposedLocationId && locMap.get(m.proposedLocationId)?.locationName) || '—',
          departmentName: (m.proposedDepartmentId && deptMap.get(m.proposedDepartmentId)) || '—',
          sectionName: (m.proposedSectionId && secMap.get(m.proposedSectionId)) || '—',
          designationName: (m.proposedDesignationId && desigMap.get(m.proposedDesignationId)) || '—',
          gradeName: (m.proposedGradeId && gradeMap.get(m.proposedGradeId)) || '—',
          managerName: (m.proposedReportingToEmployeeId && managerMap.get(m.proposedReportingToEmployeeId)) || '—',
          basicSalary: Number(m.proposedBasicSalary || 0),
          grossSalary: Number(m.proposedGrossSalary || 0),
        },
      });

      const promotions = empMovements
        .filter((m) => String(m.movementType || '').toUpperCase() === 'PROMOTION')
        .map(mapMovement);

      const transfers = empMovements
        .filter((m) => String(m.movementType || '').toUpperCase() !== 'PROMOTION')
        .map(mapMovement);

      const empIncrements = incrementRows
        .filter((i) => i.employeeId === e.id)
        .map((i) => ({
          id: i.id,
          source: 'INCREMENT' as const,
          refNo: i.incrementNumber,
          effectiveDate: normalizeDateStr(i.effectiveDate),
          previousSalary: Number(i.currentSalary || 0),
          incrementAmount: Number(i.incrementAmount || 0),
          incrementPercentage: Number(i.incrementPercentage || 0),
          revisedSalary: Number(i.revisedSalary || 0),
          reason: i.reason || 'Annual Increment',
          status: i.status,
          remarks: i.remarks || null,
        }));

      const empRevisions = revisionRows
        .filter((r) => r.employeeId === e.id)
        .map((r) => {
          const prevGross = Number(r.previousGross || 0);
          const newGross = Number(r.newGross || 0);
          const diff = newGross - prevGross;
          const pct = prevGross > 0 ? Math.round((diff / prevGross) * 10000) / 100 : 0;
          return {
            id: r.id,
            source: 'REVISION' as const,
            refNo: r.revisionNumber,
            effectiveDate: normalizeDateStr(r.effectiveDate),
            previousSalary: prevGross,
            incrementAmount: diff,
            incrementPercentage: pct,
            revisedSalary: newGross,
            previousBasic: Number(r.previousBasic || 0),
            newBasic: Number(r.newBasic || 0),
            reason: r.reason || r.revisionType || 'Salary Revision',
            status: r.status,
            remarks: r.remarks || null,
          };
        });

      const compItems = comp ? (compItemsByCompId.get(comp.id) || []).map((ci) => ({
        componentName: ci.componentName,
        componentCode: ci.componentCode,
        componentType: ci.componentType,
        amount: Number(ci.amount || 0),
      })) : [];

      const formattedAddress = addr
        ? [addr.addressLine1, addr.addressLine2, addr.city, addr.province, addr.country]
            .filter(Boolean)
            .join(', ')
        : '';

      const loc = e.locationId ? locMap.get(e.locationId) : undefined;

      return {
        refNo: buildLetterRefNumber(selectedCompany?.companyCode, def.formCode, e.employeeId, issuedDate),
        employee: {
          id: e.id,
          empId: e.employeeId,
          fullName: e.fullName,
          fatherName: e.fatherName || '',
          gender: e.gender || '',
          dateOfBirth: normalizeDateStr(e.dateOfBirth),
          joiningDate: normalizeDateStr(e.joiningDate),
          confirmationDate: normalizeDateStr(e.confirmationDate),
          lastWorkingDate: normalizeDateStr(e.lastWorkingDate),
          confirmationStatus: e.confirmationStatus || 'PROBATION',
          employmentStatus: e.employmentStatus || 'ACTIVE',
          salaryPaymentMethod: e.salaryPaymentMethod || comp?.paymentMethod || 'ONLINE_TRANSFER',
          departmentName: (e.departmentId && deptMap.get(e.departmentId)) || '—',
          sectionName: (e.sectionId && secMap.get(e.sectionId)) || '—',
          designationName: (e.designationId && desigMap.get(e.designationId)) || '—',
          locationName: loc?.locationName || 'Head Office',
          locationCity: loc?.city || selectedCompany?.city || '',
          gradeName: (e.gradeId && gradeMap.get(e.gradeId)) || '—',
          employmentTypeName: (e.employmentTypeId && empTypeMap.get(e.employmentTypeId)) || 'Permanent',
          categoryName: (e.employeeCategoryId && catMap.get(e.employeeCategoryId)) || 'Staff',
          reportingManagerName: (e.reportingToEmployeeId && managerMap.get(e.reportingToEmployeeId)) || '—',
          mobileNumber: e.mobileNumber || '',
          officialEmail: e.officialEmail || '',
          cnic: cnicDoc?.documentNumber || '',
          ntn: taxInfo?.ntn || '',
          taxStatus: taxInfo?.taxStatus || '',
          address: formattedAddress,
          bank: bank
            ? {
                bankName: bank.bankName,
                branchName: bank.branchName || '',
                accountTitle: bank.accountTitle,
                accountNumber: bank.accountNumber,
                iban: bank.iban || '',
                paymentMethod: bank.paymentMethod || 'ONLINE_TRANSFER',
              }
            : null,
        },
        compensation: comp
          ? {
              basicSalary: Number(comp.basicSalary || 0),
              grossSalary: Number(comp.grossSalary || 0),
              currency: comp.currency || 'PKR',
              paymentMethod: comp.paymentMethod || e.salaryPaymentMethod || 'ONLINE_TRANSFER',
              effectiveFrom: normalizeDateStr(comp.effectiveFrom),
              components: compItems,
            }
          : null,
        latestPayroll: latestPayroll
          ? {
              salaryMonth: latestPayroll.salaryMonth,
              periodName: latestPayroll.periodName,
              basicSalary: Number(latestPayroll.basicSalary || 0),
              allowancesTotal: Number(latestPayroll.allowancesTotal || 0),
              grossSalary: Number(latestPayroll.grossSalary || 0),
              overtimeAmount: Number(latestPayroll.overtimeAmount || 0),
              bonusAmount: Number(latestPayroll.bonusAmount || 0),
              arrearsAmount: Number(latestPayroll.arrearsAmount || 0),
              totalEarnings: Number(latestPayroll.totalEarnings || 0),
              taxDeduction: Number(latestPayroll.taxDeduction || 0),
              eobiDeduction: Number(latestPayroll.eobiDeduction || 0),
              pessiDeduction: Number(latestPayroll.pessiDeduction || 0),
              loanDeduction: Number(latestPayroll.loanDeduction || 0),
              attendanceDeduction: Number(latestPayroll.attendanceDeduction || 0),
              lwpDeduction: Number(latestPayroll.lwpDeduction || 0),
              otherDeductions: Number(latestPayroll.otherDeductions || 0),
              totalDeductions: Number(latestPayroll.totalDeductions || 0),
              netSalary: Number(latestPayroll.netSalary || 0),
            }
          : null,
        recentPayrollMonths: empPayrolls.slice(0, 6).map((p) => ({
          salaryMonth: p.salaryMonth,
          grossSalary: Number(p.grossSalary || 0),
          totalDeductions: Number(p.totalDeductions || 0),
          taxDeduction: Number(p.taxDeduction || 0),
          netSalary: Number(p.netSalary || 0),
        })),
        assignments: empAssignments,
        promotions,
        transfers,
        increments: [...empIncrements, ...empRevisions].sort((a, b) =>
          String(b.effectiveDate || '').localeCompare(String(a.effectiveDate || ''))
        ),
      };
    });

    res.json({
      meta: {
        letterType,
        formCode: def.formCode,
        title: def.title,
        documentHeading: def.documentHeading,
        issuedDate,
        batchMode,
        totalAvailableInScope: empDropdownRows.length,
        batchLimit: MAX_BATCH_EMPLOYEES,
      },
      company: selectedCompany || null,
      companies: allCompanies,
      departments: deptRows,
      employees: empDropdownRows,
      records,
    });
  } catch (error: any) {
    console.error('[HR Letters Data Error]:', error);
    res.status(500).json({ error: error?.message || 'Failed to load HR letter/certificate data.' });
  }
});
