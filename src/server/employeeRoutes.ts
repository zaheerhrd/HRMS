import { Router } from 'express';
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  costCentres,
  departments,
  designations,
  employeeAddresses,
  employeeAssignments,
  employeeAttendanceSettings,
  employeeBankAccounts,
  employeeCategories,
  employeeCompensation,
  employeeContacts,
  employeeDocuments,
  employeeEducation,
  employeeEmergencyContacts,
  employeeEobi,
  employeeFamily,
  employeeIdentityDocuments,
  employeePessi,
  employeePreviousEmployment,
  employeeQualifications,
  employeeSkills,
  employeeStatusHistory,
  employeeTaxInformation,
  employees,
  employmentTypes,
  grades,
  jobDescriptions,
  jobPositions,
  locations,
  sections,
  shifts,
  systemSettings,
  leaveEntitlements,
  leaveTypes,
  leaveYears,
  separationCases,
  separationFinalSettlements,
} from '../db/schema.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { logAudit } from '../middleware/audit.ts';
import { processEmployeeDailyAttendance } from './attendanceEngine.ts';
import { getCompanyLeaveCycle, ensureLeaveYearForCycle } from './leaveRoutes.ts';
import { sanitizeUuid, sanitizeString, sanitizeDate, sanitizeCompanyId } from './utils/sanitize.ts';
import {
  evaluateProfileMutationAccess,
  isEmployeeProfileLocked,
  isSuperAdminUser,
} from '../utils/employeeProfileLock.ts';
import {
  type NewJoinerInput,
  buildNewJoinersReport,
  formatJoinDate,
  getDefaultNewJoinersRange,
} from '../utils/newJoinersReport.ts';
import {
  type CnicExpiryInput,
  buildCnicExpiryReport,
} from '../utils/cnicExpiryReport.ts';
import {
  type BloodGroupInput,
  buildBloodGroupReport,
} from '../utils/bloodGroupReport.ts';
import {
  type EmployeeListInput,
  buildEmployeeListReport,
  normalizeEmployeeListGroupBy,
} from '../utils/employeeListReports.ts';
import { validateProfilePhotoUrl } from '../utils/profilePhoto.ts';

const cleanUuid = (val: any, fallback?: string | null): string | null => {
  return sanitizeUuid(val, fallback);
};

export const employeeRouter = Router();

// ==========================================
// 1. EMPLOYMENT TYPES
// ==========================================
employeeRouter.get('/employment-types', async (req, res) => {
  try {
    const rawCompanyId = req.query.companyId as string | undefined;
    const sanitized = sanitizeCompanyId(rawCompanyId);
    const companyId = sanitized.isValid ? sanitized.value : null;

    let query = db
      .select({
        id: employmentTypes.id,
        companyId: employmentTypes.companyId,
        companyName: sql<string>`COALESCE(${companies.companyName}, 'All Companies (Shared Standard)')`,
        isCommon: sql<boolean>`CASE WHEN ${employmentTypes.companyId} IS NULL THEN TRUE ELSE FALSE END`,
        typeCode: employmentTypes.typeCode,
        typeName: employmentTypes.typeName,
        description: employmentTypes.description,
        status: employmentTypes.status,
        createdAt: employmentTypes.createdAt,
      })
      .from(employmentTypes)
      .leftJoin(companies, eq(employmentTypes.companyId, companies.id));

    if (companyId) {
      query = query.where(or(eq(employmentTypes.companyId, companyId), isNull(employmentTypes.companyId))) as any;
    }
    const list = await query.orderBy(employmentTypes.typeName);
    res.json(list);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch employment types' });
  }
});

employeeRouter.post('/employment-types', async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body.typeCode || !body.typeName) {
      return res.status(400).json({ error: 'typeCode and typeName are required' });
    }

    const code = String(body.typeCode).toUpperCase().trim();
    const targetCompanyId = sanitizeCompanyId(body.companyId).value;

    const existing = await db
      .select({ id: employmentTypes.id })
      .from(employmentTypes)
      .where(
        and(
          targetCompanyId ? eq(employmentTypes.companyId, targetCompanyId) : isNull(employmentTypes.companyId),
          eq(employmentTypes.typeCode, code)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      return res.status(409).json({
        error: `Employment type with code "${code}" already exists for the selected scope.`,
      });
    }

    const [created] = await db.insert(employmentTypes).values({
      companyId: targetCompanyId,
      typeCode: code,
      typeName: String(body.typeName).trim(),
      description: body.description?.trim() || null,
      status: body.status || 'ACTIVE',
    }).returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Personnel',
      tableName: 'employment_types',
      recordId: created.id,
      newState: created,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(created);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create employment type' });
  }
});

employeeRouter.put('/employment-types/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    const [existing] = await db.select().from(employmentTypes).where(eq(employmentTypes.id, id));
    if (!existing) return res.status(404).json({ error: 'Employment type not found' });

    const nextCompanyId =
      body.companyId !== undefined ? sanitizeCompanyId(body.companyId).value : existing.companyId;

    const [updated] = await db.update(employmentTypes)
      .set({
        companyId: nextCompanyId,
        typeName: body.typeName?.trim() || existing.typeName,
        description: body.description !== undefined ? (body.description?.trim() || null) : existing.description,
        status: body.status || existing.status,
      })
      .where(eq(employmentTypes.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employment_types',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update employment type' });
  }
});

// ==========================================
// 2. CONTROLLED EMPLOYEE ID GENERATION
// ==========================================
employeeRouter.get('/employees/next-id', async (req, res) => {
  try {
    const prefix = (req.query.prefix as string) || 'EMP-';
    
    // Find highest numeric suffix with matching prefix
    const allMatching = await db
      .select({ employeeId: employees.employeeId })
      .from(employees)
      .where(ilike(employees.employeeId, `${prefix}%`));

    let maxNum = 0;
    for (const row of allMatching) {
      const numPart = row.employeeId.slice(prefix.length);
      const parsed = parseInt(numPart, 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    const nextNum = maxNum + 1;
    const padded = String(nextNum).padStart(4, '0');
    const nextId = `${prefix}${padded}`;

    res.json({ nextId, currentCount: allMatching.length, prefix });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to generate next Employee ID' });
  }
});

// ==========================================
// 3. EMPLOYEE MASTER LIST / SEARCH / STATS
// ==========================================
employeeRouter.get('/employees', async (req, res) => {
  try {
    const {
      companyId,
      locationId,
      departmentId,
      designationId,
      employmentStatus,
      status,
      search,
      activeOnly,
    } = req.query as Record<string, string>;

    let query = db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        employeeCode: employees.employeeId,
        firstName: employees.firstName,
        middleName: employees.middleName,
        lastName: employees.lastName,
        fullName: employees.fullName,
        fatherName: employees.fatherName,
        gender: employees.gender,
        dateOfBirth: employees.dateOfBirth,
        maritalStatus: employees.maritalStatus,
        nationality: employees.nationality,
        bloodGroup: employees.bloodGroup,
        religion: employees.religion,
        personalEmail: employees.personalEmail,
        officialEmail: employees.officialEmail,
        mobileNumber: employees.mobileNumber,
        alternateMobileNumber: employees.alternateMobileNumber,
        profilePhotoUrl: employees.profilePhotoUrl,
        joiningDate: employees.joiningDate,
        confirmationDate: employees.confirmationDate,
        lastWorkingDate: employees.lastWorkingDate,
        confirmationStatus: employees.confirmationStatus,
        salaryPaymentMethod: employees.salaryPaymentMethod,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        isOvertimeEligible: employees.isOvertimeEligible,
        createdAt: employees.createdAt,
        updatedAt: employees.updatedAt,
        // Master joins
        companyId: employees.companyId,
        companyName: companies.companyName,
        locationId: employees.locationId,
        locationName: locations.locationName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        sectionId: employees.sectionId,
        sectionName: sections.sectionName,
        designationId: employees.designationId,
        designationName: designations.designationName,
        positionId: employees.positionId,
        positionTitle: jobPositions.positionTitle,
        gradeId: employees.gradeId,
        gradeName: grades.gradeName,
        gradeCode: grades.gradeCode,
        costCentreId: employees.costCentreId,
        costCentreName: costCentres.costCentreName,
        shiftId: employees.shiftId,
        shiftName: shifts.shiftName,
        employmentTypeId: employees.employmentTypeId,
        employmentTypeName: employmentTypes.typeName,
        employeeCategoryId: employees.employeeCategoryId,
        categoryName: employeeCategories.categoryName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
        cnic: employeeIdentityDocuments.documentNumber,
        cnicNumber: employeeIdentityDocuments.documentNumber,
        ntn: employeeTaxInformation.ntn,
        taxStatus: employeeTaxInformation.taxStatus,
        bankName: employeeBankAccounts.bankName,
        accountNumber: employeeBankAccounts.accountNumber,
        iban: employeeBankAccounts.iban,
        eobiNumber: employeeEobi.eobiRegistrationNumber,
        pessiNumber: employeePessi.pessiRegistrationNumber,
        webInAllowed: employeeAttendanceSettings.webInAllowed,
        webOutAllowed: employeeAttendanceSettings.webOutAllowed,
        mobileInAllowed: employeeAttendanceSettings.mobileInAllowed,
        mobileOutAllowed: employeeAttendanceSettings.mobileOutAllowed,
        attendanceMachineId: employeeAttendanceSettings.attendanceMachineId,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(sections, eq(employees.sectionId, sections.id))
      .leftJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .leftJoin(costCentres, eq(employees.costCentreId, costCentres.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .leftJoin(employmentTypes, eq(employees.employmentTypeId, employmentTypes.id))
      .leftJoin(employeeCategories, eq(employees.employeeCategoryId, employeeCategories.id))
      .leftJoin(
        employeeIdentityDocuments,
        and(
          eq(employees.id, employeeIdentityDocuments.employeeId),
          eq(employeeIdentityDocuments.documentType, 'CNIC')
        )
      )
      .leftJoin(employeeTaxInformation, eq(employees.id, employeeTaxInformation.employeeId))
      .leftJoin(
        employeeBankAccounts,
        and(
          eq(employees.id, employeeBankAccounts.employeeId),
          eq(employeeBankAccounts.isPrimary, true)
        )
      )
      .leftJoin(employeeEobi, eq(employees.id, employeeEobi.employeeId))
      .leftJoin(employeePessi, eq(employees.id, employeePessi.employeeId))
      .leftJoin(employeeAttendanceSettings, eq(employees.id, employeeAttendanceSettings.employeeId));

    const conditions: any[] = [];

    if (companyId) conditions.push(eq(employees.companyId, companyId));
    if (locationId) conditions.push(eq(employees.locationId, locationId));
    if (departmentId) conditions.push(eq(employees.departmentId, departmentId));
    if (designationId) conditions.push(eq(employees.designationId, designationId));
    if (employmentStatus) conditions.push(eq(employees.employmentStatus, employmentStatus));
    if (status) conditions.push(eq(employees.status, status));

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(employees.fullName, term),
          ilike(employees.fatherName, term),
          ilike(employees.employeeId, term),
          ilike(employees.officialEmail, term),
          ilike(employees.mobileNumber, term),
          ilike(employeeIdentityDocuments.documentNumber, term),
          ilike(designations.designationName, term),
          ilike(departments.departmentName, term)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const rawList = await query.orderBy(employees.employeeId);

    // Enrich with reporting manager name & code for directory display
    const allMgrRows = await db
      .select({ id: employees.id, employeeId: employees.employeeId, fullName: employees.fullName })
      .from(employees);
    const mgrLookup = new Map(allMgrRows.map((m) => [m.id, m]));
    const enrichedList = rawList.map((e) => {
      const mgr = e.reportingToEmployeeId ? mgrLookup.get(e.reportingToEmployeeId) : undefined;
      return {
        ...e,
        reportingManagerName: mgr?.fullName || undefined,
        reportingManagerEmployeeId: mgr?.employeeId || undefined,
      };
    });
    const isActiveOnly =
      String(activeOnly || '').toLowerCase() === 'true' ||
      String(status || '').toUpperCase().trim() === 'ACTIVE';
    const list = isActiveOnly
      ? enrichedList.filter((e) => !isEmployeeProfileLocked(e))
      : enrichedList;

    // Compute stats summary
    const stats = {
      total: list.length,
      active: list.filter((e) => e.status === 'ACTIVE').length,
      probation: list.filter((e) => e.employmentStatus === 'PROBATION').length,
      confirmed: list.filter((e) => e.employmentStatus === 'CONFIRMED' || e.employmentStatus === 'ACTIVE').length,
      noticePeriod: list.filter((e) => e.employmentStatus === 'NOTICE_PERIOD').length,
      inactive: list.filter((e) => isEmployeeProfileLocked(e)).length,
    };

    if (req.query.format === 'array' || req.query.listOnly === 'true') {
      return res.json(list);
    }

    res.json({ employees: list, data: list, stats });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch employees' });
  }
});

// ==========================================
// 4. CREATE NEW EMPLOYEE (WITH INITIAL ASSIGNMENT)
// ==========================================
employeeRouter.post('/employees', async (req: AuthRequest, res) => {
  try {
    const body = req.body;

    // Validate required fields
    if (
      !body.firstName ||
      !body.lastName ||
      !body.fatherName ||
      !body.gender ||
      !body.dateOfBirth ||
      !body.mobileNumber ||
      !body.joiningDate ||
      !body.companyId ||
      !body.locationId ||
      !body.departmentId ||
      !body.designationId
    ) {
      return res.status(400).json({
        error:
          'Required: firstName, lastName, fatherName, gender, dateOfBirth, mobileNumber, joiningDate, companyId, locationId, departmentId, designationId',
      });
    }

    // Determine employeeId
    let employeeId = body.employeeId?.trim();
    if (!employeeId) {
      // Auto generate
      const allMatching = await db
        .select({ employeeId: employees.employeeId })
        .from(employees)
        .where(ilike(employees.employeeId, 'EMP-%'));
      let maxNum = 0;
      for (const row of allMatching) {
        const parsed = parseInt(row.employeeId.slice(4), 10);
        if (!isNaN(parsed) && parsed > maxNum) maxNum = parsed;
      }
      employeeId = `EMP-${String(maxNum + 1).padStart(4, '0')}`;
    } else {
      // Check unique
      const existing = await db
        .select()
        .from(employees)
        .where(eq(employees.employeeId, employeeId.toUpperCase()));
      if (existing.length > 0) {
        return res
          .status(400)
          .json({ error: `Employee ID "${employeeId}" is already taken` });
      }
      employeeId = employeeId.toUpperCase();
    }

    const fName = (body.firstName || '').trim();
    const mName = body.middleName?.trim() || null;
    const lNameRaw = (body.lastName || '').trim();
    const cleanLastName = !lNameRaw || lNameRaw === '.' ? ' ' : lNameRaw;
    const hasValidLast = cleanLastName.trim().length > 0 && cleanLastName.trim() !== '.';

    const fullName =
      body.fullName && body.fullName.trim() !== '.' && !body.fullName.endsWith(' .')
        ? body.fullName.trim()
        : [fName, mName, hasValidLast ? cleanLastName : null].filter(Boolean).join(' ');

    const companyId = cleanUuid(body.companyId);
    const locationId = cleanUuid(body.locationId);
    const departmentId = cleanUuid(body.departmentId);
    const designationId = cleanUuid(body.designationId);

    if (!companyId || !locationId || !departmentId || !designationId) {
      return res.status(400).json({
        error: 'Valid companyId, locationId, departmentId, and designationId UUIDs are required',
      });
    }

    let shiftId = cleanUuid(body.shiftId);
    if (!shiftId && companyId) {
      const [defShift] = await db
        .select({ id: shifts.id })
        .from(shifts)
        .where(eq(shifts.companyId, companyId))
        .limit(1);
      shiftId = defShift?.id || null;
    }

    let employmentTypeId = cleanUuid(body.employmentTypeId);
    if (!employmentTypeId && companyId) {
      const [defType] = await db
        .select({ id: employmentTypes.id })
        .from(employmentTypes)
        .where(or(eq(employmentTypes.companyId, companyId), sql`${employmentTypes.companyId} IS NULL`))
        .limit(1);
      employmentTypeId = defType?.id || null;
    }

    let employeeCategoryId = cleanUuid(body.employeeCategoryId);
    if (!employeeCategoryId && companyId) {
      const [defCat] = await db
        .select({ id: employeeCategories.id })
        .from(employeeCategories)
        .where(or(eq(employeeCategories.companyId, companyId), sql`${employeeCategories.companyId} IS NULL`))
        .limit(1);
      employeeCategoryId = defCat?.id || null;
    }

    const sectionId = cleanUuid(body.sectionId);
    const positionId = cleanUuid(body.positionId);
    const gradeId = cleanUuid(body.gradeId);
    const costCentreId = cleanUuid(body.costCentreId);
    const reportingToEmployeeId = cleanUuid(body.reportingToEmployeeId);
    const createdByUserId = cleanUuid(req.dbUser?.id);

    // 1. Insert into employees
    const [newEmp] = await db
      .insert(employees)
      .values({
        employeeId,
        firstName: fName,
        middleName: mName,
        lastName: cleanLastName,
        fullName,
        fatherName: body.fatherName.trim(),
        gender: body.gender,
        dateOfBirth: body.dateOfBirth,
        maritalStatus: body.maritalStatus || 'Single',
        nationality: body.nationality || 'Pakistani',
        bloodGroup: body.bloodGroup || null,
        religion: body.religion || null,
        personalEmail: body.personalEmail?.trim() || null,
        officialEmail: body.officialEmail?.trim() || null,
        mobileNumber: body.mobileNumber.trim(),
        alternateMobileNumber: body.alternateMobileNumber?.trim() || null,
        profilePhotoUrl: (() => {
          const checked = validateProfilePhotoUrl(body.profilePhotoUrl);
          if (!checked.ok) {
            throw Object.assign(new Error(checked.error), { statusCode: 400 });
          }
          return checked.value;
        })(),
        joiningDate: body.joiningDate,
        confirmationDate: body.confirmationDate || null,
        lastWorkingDate: body.lastWorkingDate || null,

        companyId,
        locationId,
        departmentId,
        sectionId,
        designationId,
        positionId,
        gradeId,
        costCentreId,
        shiftId,
        employmentTypeId,
        employeeCategoryId,
        reportingToEmployeeId,

        employmentStatus: body.employmentStatus || 'PROBATION',
        confirmationStatus: body.confirmationStatus || 'PROBATION',
        salaryPaymentMethod: body.salaryPaymentMethod || 'ONLINE_TRANSFER',
        status: body.status || 'ACTIVE',
        isOvertimeEligible: body.isOvertimeEligible !== undefined ? Boolean(body.isOvertimeEligible) : false,
        createdBy: createdByUserId,
      })
      .returning();

    // 2. Insert initial assignment record in employee_assignments
    try {
      await db.insert(employeeAssignments).values({
        employeeId: newEmp.id,
        companyId: newEmp.companyId,
        locationId: newEmp.locationId,
        departmentId: newEmp.departmentId,
        sectionId: newEmp.sectionId || null,
        designationId: newEmp.designationId,
        positionId: newEmp.positionId || null,
        gradeId: newEmp.gradeId || null,
        costCentreId: newEmp.costCentreId || null,
        shiftId: newEmp.shiftId || null,
        reportingToEmployeeId: newEmp.reportingToEmployeeId || null,
        employmentTypeId: newEmp.employmentTypeId || null,
        employeeCategoryId: newEmp.employeeCategoryId || null,
        effectiveFrom: newEmp.joiningDate,
        isCurrent: true,
        assignmentType: 'PERMANENT',
        reason: 'Initial Joining',
        notes: 'Initial organizational assignment generated on employee onboarding',
        createdBy: createdByUserId,
      });
    } catch (assignErr) {
      console.error('Non-fatal warning creating initial employee assignment:', assignErr);
    }

    // 3. Initial status history
    try {
      await db.insert(employeeStatusHistory).values({
        employeeId: newEmp.id,
        previousStatus: null,
        newStatus: newEmp.employmentStatus,
        changeReason: 'Initial Onboarding',
        effectiveDate: newEmp.joiningDate,
        remarks: 'Employee inducted into workforce',
        createdBy: createdByUserId,
      });
    } catch (statusErr) {
      console.error('Non-fatal warning creating initial status history:', statusErr);
    }

    // 4. If primary address was submitted
    if (body.addressLine1 && String(body.addressLine1).trim()) {
      try {
        await db.insert(employeeAddresses).values({
          employeeId: newEmp.id,
          addressType: body.addressType || 'Current',
          addressLine1: String(body.addressLine1).trim(),
          addressLine2: body.addressLine2?.trim() || null,
          city: body.city?.trim() || 'Not Specified',
          province: body.province?.trim() || 'Punjab',
          country: body.country || 'Pakistan',
          postalCode: body.postalCode || null,
          effectiveFrom: newEmp.joiningDate,
          isCurrent: true,
        });
      } catch (addrErr) {
        console.error('Non-fatal warning creating employee address:', addrErr);
      }
    }

    // 5. If emergency contact submitted
    if (body.emergencyContactName && body.emergencyMobile) {
      try {
        await db.insert(employeeEmergencyContacts).values({
          employeeId: newEmp.id,
          contactName: body.emergencyContactName.trim(),
          relationship: body.emergencyRelationship || 'Next of Kin',
          mobile: body.emergencyMobile.trim(),
          priority: 1,
          isPrimary: true,
          status: 'ACTIVE',
        });
      } catch (emgErr) {
        console.error('Non-fatal warning creating emergency contact:', emgErr);
      }
    }

    // 6. If primary bank account submitted
    if (body.bankName?.trim() || body.accountNumber?.trim() || body.iban?.trim()) {
      try {
        const cleanIban = body.iban ? String(body.iban).replace(/\s+/g, '').trim().toUpperCase() : null;
        await db.insert(employeeBankAccounts).values({
          employeeId: newEmp.id,
          bankName: body.bankName?.trim() || 'Commercial Bank',
          branchName: body.branchName?.trim() || null,
          branchCode: body.branchCode?.trim() || null,
          accountTitle: body.accountTitle?.trim() || newEmp.fullName,
          accountNumber: body.accountNumber?.trim() || cleanIban || '0000000000',
          iban: cleanIban,
          paymentMethod: newEmp.salaryPaymentMethod || 'ONLINE_TRANSFER',
          accountType: 'Salary',
          isPrimary: true,
          effectiveFrom: newEmp.joiningDate,
          verificationStatus: 'Verified',
          status: 'ACTIVE',
        });
      } catch (bankErr) {
        console.error('Non-fatal warning creating bank account:', bankErr);
      }
    }

    // 7. If CNIC / identity document submitted
    if (body.cnicNumber) {
      try {
        await db.insert(employeeIdentityDocuments).values({
          employeeId: newEmp.id,
          documentType: 'CNIC',
          documentNumber: body.cnicNumber.trim(),
          issueDate: body.cnicIssueDate || null,
          expiryDate: body.cnicExpiryDate || null,
          issuingAuthority: 'NADRA',
          verificationStatus: 'Verified',
        });
      } catch (docErr) {
        console.error('Non-fatal warning creating identity document:', docErr);
      }
    }

    // 8. If Tax NTN submitted
    if (body.ntn) {
      try {
        await db.insert(employeeTaxInformation).values({
          employeeId: newEmp.id,
          ntn: body.ntn.trim(),
          taxStatus: body.taxStatus || 'Filer',
          taxProfile: 'Salaried Individual',
          effectiveFrom: newEmp.joiningDate,
        });
      } catch (taxErr) {
        console.error('Non-fatal warning creating tax record:', taxErr);
      }
    }

    // 9. If attendance machine / permissions submitted
    if (
      body.attendanceMachineId !== undefined ||
      body.webInAllowed !== undefined ||
      body.webOutAllowed !== undefined ||
      body.mobileInAllowed !== undefined ||
      body.mobileOutAllowed !== undefined
    ) {
      try {
        await db.insert(employeeAttendanceSettings).values({
          employeeId: newEmp.id,
          attendanceMachineId: body.attendanceMachineId ? String(body.attendanceMachineId).trim() : null,
          webInAllowed: body.webInAllowed !== undefined ? Boolean(body.webInAllowed) : true,
          webOutAllowed: body.webOutAllowed !== undefined ? Boolean(body.webOutAllowed) : true,
          mobileInAllowed: body.mobileInAllowed !== undefined ? Boolean(body.mobileInAllowed) : false,
          mobileOutAllowed: body.mobileOutAllowed !== undefined ? Boolean(body.mobileOutAllowed) : false,
        });
      } catch (attSetErr) {
        console.error('Non-fatal warning creating attendance settings:', attSetErr);
      }
    }

    // 10. Auto-initialize Leave Entitlements for active open leave year (respecting Fiscal vs Calendar cycle)
    try {
      let [openYear] = await db
        .select()
        .from(leaveYears)
        .where(and(eq(leaveYears.companyId, newEmp.companyId), eq(leaveYears.status, 'OPEN')))
        .orderBy(desc(leaveYears.isCurrent), desc(leaveYears.startDate))
        .limit(1);

      const activeTypes = await db
        .select()
        .from(leaveTypes)
        .where(
          and(
            or(eq(leaveTypes.companyId, newEmp.companyId), isNull(leaveTypes.companyId)),
            eq(leaveTypes.active, true)
          )
        );

      if (!openYear && activeTypes.length > 0) {
        const companyCycle = await getCompanyLeaveCycle(newEmp.companyId);
        openYear = await ensureLeaveYearForCycle(newEmp.companyId, companyCycle, createdByUserId, true);
      }

      if (openYear) {
        for (const lt of activeTypes) {
          if (lt.applicableGender && lt.applicableGender !== 'ALL' && newEmp.gender) {
            if (lt.applicableGender.toUpperCase() !== newEmp.gender.toUpperCase()) continue;
          }
          const quota = Number(lt.annualQuota || 0);
          await db
            .insert(leaveEntitlements)
            .values({
              employeeId: newEmp.id,
              leaveTypeId: lt.id,
              leaveYearId: openYear.id,
              entitledDays: String(quota),
              openingBalance: String(quota),
              carriedForward: '0.00',
              accrued: '0.00',
              adjustment: '0.00',
              consumed: '0.00',
              pendingApproval: '0.00',
              encashed: '0.00',
              expired: '0.00',
              closingBalance: String(quota),
              effectiveFrom: openYear.startDate,
              effectiveTo: openYear.endDate,
              status: 'ACTIVE',
            })
            .onConflictDoNothing();
        }
      }
    } catch (leaveInitErr) {
      console.error('Non-fatal error initializing leave entitlements on onboarding:', leaveInitErr);
    }

    // 11. Auto-initialize today's daily attendance ledger record
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      if (newEmp.joiningDate <= todayStr && newEmp.status === 'ACTIVE') {
        await processEmployeeDailyAttendance(newEmp.id, todayStr, createdByUserId || undefined);
      }
    } catch (attInitErr) {
      console.error('Non-fatal error generating daily attendance record on onboarding:', attInitErr);
    }

    await logAudit({
      userId: createdByUserId || undefined,
      action: 'CREATE',
      module: 'Personnel',
      tableName: 'employees',
      recordId: newEmp.id,
      newState: newEmp,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newEmp);
  } catch (error: any) {
    res.status(error?.statusCode || 500).json({ error: error.message || 'Failed to create employee' });
  }
});

// ==========================================
// 5. GET EMPLOYEE 360 COMPLETE PROFILE
// ==========================================
employeeRouter.get('/employees/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const whereCond = isUuid ? eq(employees.id, id) : eq(employees.employeeId, id);

    // 1. Employee master record with joined names
    const [emp] = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        employeeCode: employees.employeeId,
        firstName: employees.firstName,
        middleName: employees.middleName,
        lastName: employees.lastName,
        fullName: employees.fullName,
        fatherName: employees.fatherName,
        gender: employees.gender,
        dateOfBirth: employees.dateOfBirth,
        maritalStatus: employees.maritalStatus,
        nationality: employees.nationality,
        bloodGroup: employees.bloodGroup,
        religion: employees.religion,
        personalEmail: employees.personalEmail,
        officialEmail: employees.officialEmail,
        mobileNumber: employees.mobileNumber,
        alternateMobileNumber: employees.alternateMobileNumber,
        profilePhotoUrl: employees.profilePhotoUrl,
        joiningDate: employees.joiningDate,
        confirmationDate: employees.confirmationDate,
        lastWorkingDate: employees.lastWorkingDate,
        confirmationStatus: employees.confirmationStatus,
        salaryPaymentMethod: employees.salaryPaymentMethod,
        employmentStatus: employees.employmentStatus,
        status: employees.status,
        isOvertimeEligible: employees.isOvertimeEligible,
        createdAt: employees.createdAt,
        updatedAt: employees.updatedAt,
        companyId: employees.companyId,
        companyName: companies.companyName,
        locationId: employees.locationId,
        locationName: locations.locationName,
        departmentId: employees.departmentId,
        departmentName: departments.departmentName,
        sectionId: employees.sectionId,
        sectionName: sections.sectionName,
        designationId: employees.designationId,
        designationName: designations.designationName,
        positionId: employees.positionId,
        positionTitle: jobPositions.positionTitle,
        gradeId: employees.gradeId,
        gradeName: grades.gradeName,
        gradeCode: grades.gradeCode,
        costCentreId: employees.costCentreId,
        costCentreName: costCentres.costCentreName,
        shiftId: employees.shiftId,
        shiftName: shifts.shiftName,
        employmentTypeId: employees.employmentTypeId,
        employmentTypeName: employmentTypes.typeName,
        employeeCategoryId: employees.employeeCategoryId,
        categoryName: employeeCategories.categoryName,
        reportingToEmployeeId: employees.reportingToEmployeeId,
      })
      .from(employees)
      .leftJoin(companies, eq(employees.companyId, companies.id))
      .leftJoin(locations, eq(employees.locationId, locations.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(designations, eq(employees.designationId, designations.id))
      .leftJoin(sections, eq(employees.sectionId, sections.id))
      .leftJoin(jobPositions, eq(employees.positionId, jobPositions.id))
      .leftJoin(grades, eq(employees.gradeId, grades.id))
      .leftJoin(costCentres, eq(employees.costCentreId, costCentres.id))
      .leftJoin(shifts, eq(employees.shiftId, shifts.id))
      .leftJoin(employmentTypes, eq(employees.employmentTypeId, employmentTypes.id))
      .leftJoin(employeeCategories, eq(employees.employeeCategoryId, employeeCategories.id))
      .where(whereCond);

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    // Reporting manager name lookup
    let reportingManagerName: string | undefined;
    let reportingManagerEmployeeId: string | undefined;
    if (emp.reportingToEmployeeId) {
      const [manager] = await db
        .select({ fullName: employees.fullName, employeeId: employees.employeeId })
        .from(employees)
        .where(eq(employees.id, emp.reportingToEmployeeId));
      if (manager) {
        reportingManagerName = manager.fullName;
        reportingManagerEmployeeId = manager.employeeId;
      }
    }

    // Parallel fetch of all 14 sub-arrays
    const [
      assignmentsList,
      contactsList,
      familyList,
      emergencyList,
      identityList,
      addressList,
      educationList,
      qualificationList,
      skillsList,
      prevEmploymentList,
      bankList,
      taxList,
      eobiList,
      pessiList,
      documentsList,
      statusHistoryList,
      attendanceSettingsList,
    ] = await Promise.all([
      db
        .select({
          id: employeeAssignments.id,
          employeeId: employeeAssignments.employeeId,
          companyId: employeeAssignments.companyId,
          companyName: companies.companyName,
          locationId: employeeAssignments.locationId,
          locationName: locations.locationName,
          departmentId: employeeAssignments.departmentId,
          departmentName: departments.departmentName,
          sectionId: employeeAssignments.sectionId,
          sectionName: sections.sectionName,
          designationId: employeeAssignments.designationId,
          designationName: designations.designationName,
          positionId: employeeAssignments.positionId,
          positionTitle: jobPositions.positionTitle,
          gradeId: employeeAssignments.gradeId,
          gradeName: grades.gradeName,
          costCentreId: employeeAssignments.costCentreId,
          costCentreName: costCentres.costCentreName,
          shiftId: employeeAssignments.shiftId,
          shiftName: shifts.shiftName,
          reportingToEmployeeId: employeeAssignments.reportingToEmployeeId,
          employmentTypeId: employeeAssignments.employmentTypeId,
          employmentTypeName: employmentTypes.typeName,
          employeeCategoryId: employeeAssignments.employeeCategoryId,
          categoryName: employeeCategories.categoryName,
          effectiveFrom: employeeAssignments.effectiveFrom,
          effectiveTo: employeeAssignments.effectiveTo,
          isCurrent: employeeAssignments.isCurrent,
          reason: employeeAssignments.reason,
          notes: employeeAssignments.notes,
          createdAt: employeeAssignments.createdAt,
        })
        .from(employeeAssignments)
        .leftJoin(companies, eq(employeeAssignments.companyId, companies.id))
        .leftJoin(locations, eq(employeeAssignments.locationId, locations.id))
        .leftJoin(departments, eq(employeeAssignments.departmentId, departments.id))
        .leftJoin(sections, eq(employeeAssignments.sectionId, sections.id))
        .leftJoin(designations, eq(employeeAssignments.designationId, designations.id))
        .leftJoin(jobPositions, eq(employeeAssignments.positionId, jobPositions.id))
        .leftJoin(grades, eq(employeeAssignments.gradeId, grades.id))
        .leftJoin(costCentres, eq(employeeAssignments.costCentreId, costCentres.id))
        .leftJoin(shifts, eq(employeeAssignments.shiftId, shifts.id))
        .leftJoin(employmentTypes, eq(employeeAssignments.employmentTypeId, employmentTypes.id))
        .leftJoin(employeeCategories, eq(employeeAssignments.employeeCategoryId, employeeCategories.id))
        .where(eq(employeeAssignments.employeeId, emp.id))
        .orderBy(desc(employeeAssignments.effectiveFrom)),

      db.select().from(employeeContacts).where(eq(employeeContacts.employeeId, emp.id)),
      db.select().from(employeeFamily).where(eq(employeeFamily.employeeId, emp.id)),
      db.select().from(employeeEmergencyContacts).where(eq(employeeEmergencyContacts.employeeId, emp.id)).orderBy(employeeEmergencyContacts.priority),
      db.select().from(employeeIdentityDocuments).where(eq(employeeIdentityDocuments.employeeId, emp.id)),
      db.select().from(employeeAddresses).where(eq(employeeAddresses.employeeId, emp.id)),
      db.select().from(employeeEducation).where(eq(employeeEducation.employeeId, emp.id)).orderBy(desc(employeeEducation.completionYear)),
      db.select().from(employeeQualifications).where(eq(employeeQualifications.employeeId, emp.id)),
      db.select().from(employeeSkills).where(eq(employeeSkills.employeeId, emp.id)),
      db.select().from(employeePreviousEmployment).where(eq(employeePreviousEmployment.employeeId, emp.id)).orderBy(desc(employeePreviousEmployment.leavingDate)),
      db.select().from(employeeBankAccounts).where(eq(employeeBankAccounts.employeeId, emp.id)),
      db.select().from(employeeTaxInformation).where(eq(employeeTaxInformation.employeeId, emp.id)),
      db.select().from(employeeEobi).where(eq(employeeEobi.employeeId, emp.id)),
      db.select().from(employeePessi).where(eq(employeePessi.employeeId, emp.id)),
      db.select().from(employeeDocuments).where(eq(employeeDocuments.employeeId, emp.id)).orderBy(desc(employeeDocuments.createdAt)),
      db.select().from(employeeStatusHistory).where(eq(employeeStatusHistory.employeeId, emp.id)).orderBy(desc(employeeStatusHistory.effectiveDate)),
      db.select().from(employeeAttendanceSettings).where(eq(employeeAttendanceSettings.employeeId, emp.id)),
    ]);

    const primaryCnic = identityList.find((d) => d.documentType === 'CNIC')?.documentNumber || null;
    const primaryBank = bankList.find((b) => b.isPrimary) || bankList[0] || null;
    const primaryTax = taxList[0] || null;
    const primaryEobi = eobiList[0] || null;
    const primaryPessi = pessiList[0] || null;

    // Matching Job Description based on employee's designationId
    let matchedJd = null;
    if (emp.designationId) {
      const jdQuery = await db
        .select({
          id: jobDescriptions.id,
          jdCode: jobDescriptions.jdCode,
          jobTitle: jobDescriptions.jobTitle,
          jobPurpose: jobDescriptions.jobPurpose,
          keyResponsibilities: jobDescriptions.keyResponsibilities,
          keyPerformanceIndicators: jobDescriptions.keyPerformanceIndicators,
          requiredQualification: jobDescriptions.requiredQualification,
          requiredExperience: jobDescriptions.requiredExperience,
          requiredSkills: jobDescriptions.requiredSkills,
          behavioralCompetencies: jobDescriptions.behavioralCompetencies,
          workingConditions: jobDescriptions.workingConditions,
          version: jobDescriptions.version,
          status: jobDescriptions.status,
        })
        .from(jobDescriptions)
        .where(
          and(
            eq(jobDescriptions.designationId, emp.designationId),
            eq(jobDescriptions.status, 'ACTIVE')
          )
        )
        .orderBy(desc(jobDescriptions.isCurrent), desc(jobDescriptions.version))
        .limit(1);

      if (jdQuery.length > 0) {
        matchedJd = jdQuery[0];
      }
    }

    const primaryAttendanceSettings = (attendanceSettingsList as any[])[0] || null;

    // Fetch latest linked separation case & final settlement (if any) for real-time profile sync
    let linkedSeparationCase: any = null;
    try {
      const [sepCase] = await db
        .select({
          id: separationCases.id,
          caseNumber: separationCases.caseNumber,
          separationType: separationCases.separationType,
          status: separationCases.status,
          currentStage: separationCases.currentStage,
          proposedLastWorkingDate: separationCases.proposedLastWorkingDate,
          approvedLastWorkingDate: separationCases.approvedLastWorkingDate,
          actualLastWorkingDate: separationCases.actualLastWorkingDate,
          closedAt: separationCases.closedAt,
        })
        .from(separationCases)
        .where(eq(separationCases.employeeId, emp.id))
        .orderBy(desc(separationCases.createdAt))
        .limit(1);

      if (sepCase) {
        const [sepSettlement] = await db
          .select({
            id: separationFinalSettlements.id,
            settlementNumber: separationFinalSettlements.settlementNumber,
            status: separationFinalSettlements.status,
            paymentDate: separationFinalSettlements.paymentDate,
            netSettlementAmount: separationFinalSettlements.netSettlementAmount,
          })
          .from(separationFinalSettlements)
          .where(eq(separationFinalSettlements.caseId, sepCase.id))
          .orderBy(desc(separationFinalSettlements.createdAt))
          .limit(1);

        linkedSeparationCase = {
          ...sepCase,
          settlement: sepSettlement || null,
        };
      }
    } catch (sepErr) {
      console.warn('[Employee Profile] Linked separation lookup skipped:', sepErr);
    }

    const completeProfile = {
      ...emp,
      cnic: primaryCnic,
      cnicNumber: primaryCnic,
      ntn: primaryTax?.ntn || null,
      taxStatus: primaryTax?.taxStatus || null,
      bankName: primaryBank?.bankName || null,
      accountNumber: primaryBank?.accountNumber || null,
      iban: primaryBank?.iban || null,
      eobiNumber: primaryEobi?.eobiRegistrationNumber || null,
      pessiNumber: primaryPessi?.pessiRegistrationNumber || null,
      reportingManagerName,
      reportingManagerEmployeeId,
      jobDescription: matchedJd,
      assignments: assignmentsList,
      contacts: contactsList,
      family: familyList,
      emergencyContacts: emergencyList,
      identityDocuments: identityList,
      addresses: addressList,
      education: educationList,
      qualifications: qualificationList,
      skills: skillsList,
      previousEmployment: prevEmploymentList,
      bankAccounts: bankList,
      taxInformation: taxList[0] || null,
      eobi: eobiList[0] || null,
      pessi: pessiList[0] || null,
      documents: documentsList,
      statusHistory: statusHistoryList,
      attendanceSettings: primaryAttendanceSettings,
      attendanceMachineId: primaryAttendanceSettings?.attendanceMachineId ?? null,
      webInAllowed: primaryAttendanceSettings?.webInAllowed ?? true,
      webOutAllowed: primaryAttendanceSettings?.webOutAllowed ?? true,
      mobileInAllowed: primaryAttendanceSettings?.mobileInAllowed ?? false,
      separationCase: linkedSeparationCase,
    };

    res.json(completeProfile);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch employee profile' });
  }
});

// ==========================================
// 5B. READ-ONLY LOCK GUARD FOR INACTIVE / SEPARATED PROFILES
// ==========================================
employeeRouter.use('/employees/:id', async (req: AuthRequest, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  if (req.path === '/rehire' || req.path.endsWith('/rehire')) {
    return next();
  }
  const id = sanitizeUuid(req.params.id);
  if (!id) {
    return next();
  }
  try {
    const [existingEmp] = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        fullName: employees.fullName,
        status: employees.status,
        employmentStatus: employees.employmentStatus,
      })
      .from(employees)
      .where(eq(employees.id, id))
      .limit(1);

    if (!existingEmp) return next();

    const rawReason =
      (req.body && typeof req.body.overrideReason === 'string' && req.body.overrideReason) ||
      (typeof req.headers['x-profile-override-reason'] === 'string'
        ? req.headers['x-profile-override-reason']
        : '');
    const isSuperAdmin = isSuperAdminUser(req.user);

    const access = evaluateProfileMutationAccess({
      employee: existingEmp,
      isSuperAdmin,
      overrideReason: rawReason,
    });

    if (!access.allowed) {
      return res.status(403).json({
        error: access.error,
        code: access.code,
        isProfileLocked: true,
      });
    }

    if (access.requiresAuditOverride) {
      await logAudit({
        userId: req.dbUser?.id,
        action: 'UPDATE',
        module: 'Personnel',
        tableName: 'employees',
        recordId: existingEmp.id,
        newState: {
          auditEvent: 'SUPER_ADMIN_LOCKED_PROFILE_OVERRIDE',
          employeeCode: existingEmp.employeeId,
          employeeName: existingEmp.fullName,
          overrideReason: rawReason.trim(),
          method: req.method,
          path: req.originalUrl,
        },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      }).catch((e) => console.warn('[Override Audit Warning]:', e));
    }

    next();
  } catch (err) {
    console.error('[Profile Lock Guard Error]:', err);
    next(err);
  }
});

// Dedicated SUPER_ADMIN Rehire / Reactivation Endpoint
employeeRouter.post('/employees/:id/rehire', async (req: AuthRequest, res) => {
  try {
    const id = sanitizeUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid employee ID' });

    if (!isSuperAdminUser(req.user)) {
      return res.status(403).json({
        error: 'Only a SUPER_ADMIN can rehire or reactivate an inactive/separated employee.',
        code: 'SUPER_ADMIN_REQUIRED',
      });
    }

    const {
      newEmploymentStatus = 'PROBATION',
      effectiveDate = new Date().toISOString().split('T')[0],
      reason,
      remarks,
    } = req.body || {};

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 5) {
      return res.status(400).json({
        error: 'A mandatory rehire reason (at least 5 characters) is required.',
      });
    }

    const allowedRehireStatuses = ['PROBATION', 'CONFIRMED', 'ACTIVE'];
    const targetStatus = allowedRehireStatuses.includes(String(newEmploymentStatus).toUpperCase())
      ? String(newEmploymentStatus).toUpperCase()
      : 'PROBATION';

    const [emp] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    if (!isEmployeeProfileLocked(emp)) {
      return res.status(409).json({ error: 'Employee is already active.' });
    }

    const [history] = await db
      .insert(employeeStatusHistory)
      .values({
        employeeId: id,
        previousStatus: emp.employmentStatus,
        newStatus: targetStatus,
        changeReason: `REHIRE: ${cleanReason}`,
        effectiveDate,
        remarks: remarks ? String(remarks).trim() : `Rehired/reactivated by SUPER_ADMIN from ${emp.employmentStatus}`,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    const [updatedEmp] = await db
      .update(employees)
      .set({
        status: 'ACTIVE',
        employmentStatus: targetStatus,
        lastWorkingDate: null,
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(employees.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employees',
      recordId: id,
      previousState: { status: emp.status, employmentStatus: emp.employmentStatus, lastWorkingDate: emp.lastWorkingDate },
      newState: {
        auditEvent: 'SUPER_ADMIN_REHIRE',
        status: 'ACTIVE',
        employmentStatus: targetStatus,
        effectiveDate,
        reason: cleanReason,
        remarks: remarks || null,
      },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      employee: updatedEmp,
      history,
      message: `${emp.fullName} has been rehired and reactivated as ${targetStatus}.`,
    });
  } catch (error: any) {
    console.error('[Rehire Error]:', error);
    res.status(500).json({ error: error.message || 'Failed to rehire employee' });
  }
});

// ==========================================
// 6. UPDATE EMPLOYEE MASTER DETAILS
// ==========================================
employeeRouter.put('/employees/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [existing] = await db.select().from(employees).where(eq(employees.id, id));
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const effectiveFirst = (body.firstName || existing.firstName).trim();
    const effectiveMiddle = body.middleName !== undefined ? (body.middleName ? body.middleName.trim() : null) : existing.middleName;
    const effectiveLastRaw = body.lastName !== undefined ? body.lastName : existing.lastName;
    const effectiveLastTrimmed = (effectiveLastRaw || '').trim();
    const cleanLastName = !effectiveLastTrimmed || effectiveLastTrimmed === '.' ? ' ' : effectiveLastTrimmed;
    const hasValidLast = cleanLastName.trim().length > 0 && cleanLastName.trim() !== '.';

    const fullName =
      body.fullName && body.fullName.trim() !== '.' && !body.fullName.endsWith(' .')
        ? body.fullName.trim()
        : [effectiveFirst, effectiveMiddle, hasValidLast ? cleanLastName : null].filter(Boolean).join(' ');

    const [updated] = await db
      .update(employees)
      .set({
        firstName: effectiveFirst,
        middleName: effectiveMiddle,
        lastName: cleanLastName,
        fullName,
        fatherName: body.fatherName?.trim() || existing.fatherName,
        gender: body.gender || existing.gender,
        dateOfBirth: body.dateOfBirth || existing.dateOfBirth,
        maritalStatus: body.maritalStatus || existing.maritalStatus,
        nationality: body.nationality || existing.nationality,
        bloodGroup: body.bloodGroup !== undefined ? body.bloodGroup : existing.bloodGroup,
        religion: body.religion !== undefined ? body.religion : existing.religion,
        personalEmail: body.personalEmail !== undefined ? body.personalEmail : existing.personalEmail,
        officialEmail: body.officialEmail !== undefined ? body.officialEmail : existing.officialEmail,
        mobileNumber: body.mobileNumber?.trim() || existing.mobileNumber,
        alternateMobileNumber: body.alternateMobileNumber !== undefined ? body.alternateMobileNumber : existing.alternateMobileNumber,
        profilePhotoUrl: (() => {
          if (body.profilePhotoUrl === undefined) return existing.profilePhotoUrl;
          const checked = validateProfilePhotoUrl(body.profilePhotoUrl);
          if (!checked.ok) {
            throw Object.assign(new Error(checked.error), { statusCode: 400 });
          }
          return checked.value;
        })(),
        joiningDate: body.joiningDate || existing.joiningDate,
        confirmationDate: body.confirmationDate !== undefined ? body.confirmationDate : existing.confirmationDate,
        lastWorkingDate: body.lastWorkingDate !== undefined ? (body.lastWorkingDate || null) : existing.lastWorkingDate,
        confirmationStatus: body.confirmationStatus !== undefined ? body.confirmationStatus : existing.confirmationStatus,
        salaryPaymentMethod: body.salaryPaymentMethod !== undefined ? body.salaryPaymentMethod : existing.salaryPaymentMethod,

        companyId: cleanUuid(body.companyId, existing.companyId) || existing.companyId,
        locationId: cleanUuid(body.locationId, existing.locationId) || existing.locationId,
        departmentId: cleanUuid(body.departmentId, existing.departmentId) || existing.departmentId,
        sectionId: body.sectionId !== undefined ? cleanUuid(body.sectionId) : existing.sectionId,
        designationId: cleanUuid(body.designationId, existing.designationId) || existing.designationId,
        positionId: body.positionId !== undefined ? cleanUuid(body.positionId) : existing.positionId,
        gradeId: body.gradeId !== undefined ? cleanUuid(body.gradeId) : existing.gradeId,
        costCentreId: body.costCentreId !== undefined ? cleanUuid(body.costCentreId) : existing.costCentreId,
        shiftId: body.shiftId !== undefined ? cleanUuid(body.shiftId) : existing.shiftId,
        employmentTypeId: body.employmentTypeId !== undefined ? cleanUuid(body.employmentTypeId) : existing.employmentTypeId,
        employeeCategoryId: body.employeeCategoryId !== undefined ? cleanUuid(body.employeeCategoryId) : existing.employeeCategoryId,
        reportingToEmployeeId: body.reportingToEmployeeId !== undefined ? cleanUuid(body.reportingToEmployeeId) : existing.reportingToEmployeeId,

        employmentStatus: body.employmentStatus || existing.employmentStatus,
        status: (() => {
          const nextEmpStatus = String(body.employmentStatus || existing.employmentStatus || '').toUpperCase();
          if (['INACTIVE', 'TERMINATED', 'RESIGNED', 'RETIRED', 'CONTRACT_EXPIRED', 'DECEASED', 'DISMISSED', 'FORMER_EMPLOYEE'].includes(nextEmpStatus)) {
            return 'INACTIVE';
          }
          return body.status || existing.status;
        })(),
        isOvertimeEligible: body.isOvertimeEligible !== undefined ? Boolean(body.isOvertimeEligible) : existing.isOvertimeEligible,
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(employees.id, id))
      .returning();

    // Upsert attendance settings if provided
    if (
      body.attendanceMachineId !== undefined ||
      body.webInAllowed !== undefined ||
      body.webOutAllowed !== undefined ||
      body.mobileInAllowed !== undefined ||
      body.mobileOutAllowed !== undefined
    ) {
      const [existingAtt] = await db
        .select()
        .from(employeeAttendanceSettings)
        .where(eq(employeeAttendanceSettings.employeeId, id))
        .limit(1);

      if (existingAtt) {
        await db
          .update(employeeAttendanceSettings)
          .set({
            attendanceMachineId: body.attendanceMachineId !== undefined ? (body.attendanceMachineId ? String(body.attendanceMachineId).trim() : null) : existingAtt.attendanceMachineId,
            webInAllowed: body.webInAllowed !== undefined ? Boolean(body.webInAllowed) : existingAtt.webInAllowed,
            webOutAllowed: body.webOutAllowed !== undefined ? Boolean(body.webOutAllowed) : existingAtt.webOutAllowed,
            mobileInAllowed: body.mobileInAllowed !== undefined ? Boolean(body.mobileInAllowed) : existingAtt.mobileInAllowed,
            mobileOutAllowed: body.mobileOutAllowed !== undefined ? Boolean(body.mobileOutAllowed) : existingAtt.mobileOutAllowed,
            updatedAt: new Date(),
          })
          .where(eq(employeeAttendanceSettings.id, existingAtt.id));
      } else {
        await db.insert(employeeAttendanceSettings).values({
          employeeId: id,
          attendanceMachineId: body.attendanceMachineId ? String(body.attendanceMachineId).trim() : null,
          webInAllowed: body.webInAllowed !== undefined ? Boolean(body.webInAllowed) : true,
          webOutAllowed: body.webOutAllowed !== undefined ? Boolean(body.webOutAllowed) : true,
          mobileInAllowed: body.mobileInAllowed !== undefined ? Boolean(body.mobileInAllowed) : false,
          mobileOutAllowed: body.mobileOutAllowed !== undefined ? Boolean(body.mobileOutAllowed) : false,
        });
      }
    }

    // Sync reportingToEmployeeId & core assignment pointers on active assignment record
    if (body.reportingToEmployeeId !== undefined) {
      try {
        await db
          .update(employeeAssignments)
          .set({
            reportingToEmployeeId: updated.reportingToEmployeeId,
          })
          .where(and(eq(employeeAssignments.employeeId, id), eq(employeeAssignments.isCurrent, true)));
      } catch (asgnSyncErr) {
        console.warn('Non-fatal warning syncing reporting manager to active assignment:', asgnSyncErr);
      }
    }

    // Upsert CNIC / primary identity document if provided
    if (body.cnicNumber !== undefined && String(body.cnicNumber).trim()) {
      try {
        const [existingCnic] = await db
          .select()
          .from(employeeIdentityDocuments)
          .where(
            and(
              eq(employeeIdentityDocuments.employeeId, id),
              eq(employeeIdentityDocuments.documentType, 'CNIC')
            )
          )
          .limit(1);

        if (existingCnic) {
          await db
            .update(employeeIdentityDocuments)
            .set({
              documentNumber: String(body.cnicNumber).trim(),
              issueDate: body.cnicIssueDate ? sanitizeDate(body.cnicIssueDate) : existingCnic.issueDate,
              expiryDate: body.cnicExpiryDate ? sanitizeDate(body.cnicExpiryDate) : existingCnic.expiryDate,
            })
            .where(eq(employeeIdentityDocuments.id, existingCnic.id));
        } else {
          await db.insert(employeeIdentityDocuments).values({
            employeeId: id,
            documentType: 'CNIC',
            documentNumber: String(body.cnicNumber).trim(),
            issueDate: body.cnicIssueDate ? sanitizeDate(body.cnicIssueDate) : null,
            expiryDate: body.cnicExpiryDate ? sanitizeDate(body.cnicExpiryDate) : null,
            issuingAuthority: 'NADRA',
            verificationStatus: 'Verified',
          });
        }
      } catch (cnicErr) {
        console.warn('Non-fatal warning updating employee CNIC:', cnicErr);
      }
    }

    // Upsert primary address if provided (avoid creating fake address rows when addressLine1 is empty)
    if (body.addressLine1 && String(body.addressLine1).trim()) {
      try {
        const [existingAddr] = await db
          .select()
          .from(employeeAddresses)
          .where(and(eq(employeeAddresses.employeeId, id), eq(employeeAddresses.isCurrent, true)))
          .limit(1);

        if (existingAddr) {
          await db
            .update(employeeAddresses)
            .set({
              addressType: body.addressType || existingAddr.addressType,
              addressLine1: String(body.addressLine1).trim(),
              addressLine2: body.addressLine2 !== undefined ? (body.addressLine2 ? body.addressLine2.trim() : null) : existingAddr.addressLine2,
              city: body.city?.trim() ? body.city.trim() : existingAddr.city,
              province: body.province?.trim() ? body.province.trim() : existingAddr.province,
              country: body.country || existingAddr.country,
              postalCode: body.postalCode !== undefined ? (body.postalCode ? body.postalCode.trim() : null) : existingAddr.postalCode,
            })
            .where(eq(employeeAddresses.id, existingAddr.id));
        } else {
          await db.insert(employeeAddresses).values({
            employeeId: id,
            addressType: body.addressType || 'Current',
            addressLine1: String(body.addressLine1).trim(),
            addressLine2: body.addressLine2?.trim() || null,
            city: body.city?.trim() || 'Not Specified',
            province: body.province?.trim() || 'Punjab',
            country: body.country || 'Pakistan',
            postalCode: body.postalCode?.trim() || null,
            effectiveFrom: updated.joiningDate || new Date().toISOString().slice(0, 10),
            isCurrent: true,
          });
        }
      } catch (addrErr) {
        console.warn('Non-fatal warning updating employee address:', addrErr);
      }
    }

    // Upsert primary bank account if provided
    if (body.bankName || body.accountNumber || body.iban) {
      try {
        const [existingBank] = await db
          .select()
          .from(employeeBankAccounts)
          .where(and(eq(employeeBankAccounts.employeeId, id), eq(employeeBankAccounts.isPrimary, true)))
          .limit(1);

        const accNum = body.accountNumber
          ? String(body.accountNumber).trim()
          : (body.iban ? String(body.iban).trim().slice(-10) : (existingBank?.accountNumber || '0000000000'));

        if (existingBank) {
          await db
            .update(employeeBankAccounts)
            .set({
              bankName: body.bankName ? body.bankName.trim() : existingBank.bankName,
              branchName: body.branchName !== undefined ? (body.branchName ? body.branchName.trim() : null) : existingBank.branchName,
              branchCode: body.branchCode !== undefined ? (body.branchCode ? body.branchCode.trim() : null) : existingBank.branchCode,
              accountTitle: body.accountTitle ? body.accountTitle.trim() : existingBank.accountTitle,
              accountNumber: accNum,
              iban: body.iban ? String(body.iban).trim().toUpperCase() : existingBank.iban,
              paymentMethod: body.salaryPaymentMethod || updated.salaryPaymentMethod || existingBank.paymentMethod,
            })
            .where(eq(employeeBankAccounts.id, existingBank.id));
        } else {
          await db.insert(employeeBankAccounts).values({
            employeeId: id,
            bankName: body.bankName?.trim() || 'Commercial Bank',
            branchName: body.branchName?.trim() || null,
            branchCode: body.branchCode?.trim() || null,
            accountTitle: body.accountTitle?.trim() || fullName,
            accountNumber: accNum,
            iban: body.iban ? String(body.iban).trim().toUpperCase() : null,
            paymentMethod: body.salaryPaymentMethod || updated.salaryPaymentMethod || 'ONLINE_TRANSFER',
            accountType: 'Salary',
            isPrimary: true,
            effectiveFrom: updated.joiningDate || new Date().toISOString().slice(0, 10),
            status: 'ACTIVE',
          });
        }
      } catch (bankErr) {
        console.warn('Non-fatal warning updating employee bank account:', bankErr);
      }
    }

    // Upsert primary emergency contact if provided
    if (body.emergencyContactName || body.emergencyMobile) {
      try {
        const [existingEmg] = await db
          .select()
          .from(employeeEmergencyContacts)
          .where(and(eq(employeeEmergencyContacts.employeeId, id), eq(employeeEmergencyContacts.isPrimary, true)))
          .limit(1);

        if (existingEmg) {
          await db
            .update(employeeEmergencyContacts)
            .set({
              contactName: body.emergencyContactName ? body.emergencyContactName.trim() : existingEmg.contactName,
              relationship: body.emergencyRelationship ? body.emergencyRelationship.trim() : existingEmg.relationship,
              mobile: body.emergencyMobile ? body.emergencyMobile.trim() : existingEmg.mobile,
            })
            .where(eq(employeeEmergencyContacts.id, existingEmg.id));
        } else {
          await db.insert(employeeEmergencyContacts).values({
            employeeId: id,
            contactName: body.emergencyContactName?.trim() || 'Emergency Contact',
            relationship: body.emergencyRelationship?.trim() || 'Next of Kin',
            mobile: body.emergencyMobile?.trim() || updated.mobileNumber,
            priority: 1,
            isPrimary: true,
            status: 'ACTIVE',
          });
        }
      } catch (emgErr) {
        console.warn('Non-fatal warning updating emergency contact:', emgErr);
      }
    }

    // Upsert tax information (NTN) if provided
    if (body.ntn !== undefined || body.taxStatus !== undefined) {
      try {
        const [existingTax] = await db
          .select()
          .from(employeeTaxInformation)
          .where(eq(employeeTaxInformation.employeeId, id))
          .limit(1);

        if (existingTax) {
          await db
            .update(employeeTaxInformation)
            .set({
              ntn: body.ntn ? String(body.ntn).trim() : existingTax.ntn,
              taxStatus: body.taxStatus || existingTax.taxStatus,
              taxProfile: body.taxProfile || existingTax.taxProfile,
            })
            .where(eq(employeeTaxInformation.id, existingTax.id));
        } else if (body.ntn && String(body.ntn).trim()) {
          await db.insert(employeeTaxInformation).values({
            employeeId: id,
            ntn: String(body.ntn).trim(),
            taxStatus: body.taxStatus || 'Filer',
            taxProfile: body.taxProfile || 'Salaried Individual',
            effectiveFrom: updated.joiningDate || new Date().toISOString().slice(0, 10),
          });
        }
      } catch (taxErr) {
        console.warn('Non-fatal warning updating employee tax information:', taxErr);
      }
    }

    // Upsert EOBI registration if provided
    if (body.eobiRegistrationNumber !== undefined || body.eobiNumber !== undefined) {
      const eobiVal = (body.eobiRegistrationNumber || body.eobiNumber || '').trim();
      try {
        const [existingEobi] = await db
          .select()
          .from(employeeEobi)
          .where(eq(employeeEobi.employeeId, id))
          .limit(1);

        if (existingEobi) {
          if (eobiVal) {
            await db
              .update(employeeEobi)
              .set({
                eobiRegistrationNumber: eobiVal,
                eobiStatus: body.eobiStatus || existingEobi.eobiStatus,
              })
              .where(eq(employeeEobi.id, existingEobi.id));
          }
        } else if (eobiVal) {
          await db.insert(employeeEobi).values({
            employeeId: id,
            eobiRegistrationNumber: eobiVal,
            eobiStatus: body.eobiStatus || 'Registered',
            effectiveFrom: updated.joiningDate || new Date().toISOString().slice(0, 10),
          });
        }
      } catch (eobiErr) {
        console.warn('Non-fatal warning updating employee EOBI:', eobiErr);
      }
    }

    // Upsert PESSI registration if provided
    if (body.pessiRegistrationNumber !== undefined || body.pessiNumber !== undefined) {
      const pessiVal = (body.pessiRegistrationNumber || body.pessiNumber || '').trim();
      try {
        const [existingPessi] = await db
          .select()
          .from(employeePessi)
          .where(eq(employeePessi.employeeId, id))
          .limit(1);

        if (existingPessi) {
          if (pessiVal) {
            await db
              .update(employeePessi)
              .set({
                pessiRegistrationNumber: pessiVal,
                status: body.pessiStatus || existingPessi.status,
              })
              .where(eq(employeePessi.id, existingPessi.id));
          }
        } else if (pessiVal) {
          await db.insert(employeePessi).values({
            employeeId: id,
            pessiRegistrationNumber: pessiVal,
            status: body.pessiStatus || 'Active',
            effectiveFrom: updated.joiningDate || new Date().toISOString().slice(0, 10),
          });
        }
      } catch (pessiErr) {
        console.warn('Non-fatal warning updating employee PESSI:', pessiErr);
      }
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employees',
      recordId: id,
      previousState: existing,
      newState: updated,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    res.status(error?.statusCode || 500).json({ error: error.message || 'Failed to update employee' });
  }
});

// Fast Update / Remove Employee Profile Photo
employeeRouter.patch('/employees/:id/photo', async (req: AuthRequest, res) => {
  try {
    const id = cleanUuid(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Valid employee ID is required.' });
    }

    const checked = validateProfilePhotoUrl(req.body?.profilePhotoUrl);
    if (!checked.ok) {
      return res.status(400).json({ error: checked.error });
    }

    const [existing] = await db
      .select({
        id: employees.id,
        companyId: employees.companyId,
        profilePhotoUrl: employees.profilePhotoUrl,
      })
      .from(employees)
      .where(eq(employees.id, id));

    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    if (
      req.user &&
      !req.user.isSuperAdmin &&
      req.user.dataScope !== 'ALL' &&
      req.user.companyId &&
      existing.companyId !== req.user.companyId
    ) {
      return res.status(403).json({ error: 'Not authorized to update employees outside your company.' });
    }

    const [updated] = await db
      .update(employees)
      .set({
        profilePhotoUrl: checked.value,
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(employees.id, id))
      .returning({
        id: employees.id,
        profilePhotoUrl: employees.profilePhotoUrl,
      });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employees',
      recordId: id,
      previousState: { hasProfilePhoto: Boolean(existing.profilePhotoUrl) },
      newState: { hasProfilePhoto: Boolean(updated.profilePhotoUrl) },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json(updated);
  } catch (error: any) {
    console.error('[Employee Photo Update Error]:', error);
    res.status(error?.statusCode || 500).json({ error: error.message || 'Failed to update employee photo.' });
  }
});

// Fast Toggle Overtime Entitlement
employeeRouter.patch('/employees/:id/overtime-eligibility', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { isOvertimeEligible } = req.body;

    if (isOvertimeEligible === undefined) {
      return res.status(400).json({ error: 'isOvertimeEligible boolean is required' });
    }

    const [existing] = await db.select().from(employees).where(eq(employees.id, id));
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const newEligible = Boolean(isOvertimeEligible);

    // 1. Update employee master
    const [updated] = await db
      .update(employees)
      .set({
        isOvertimeEligible: newEligible,
        updatedAt: new Date(),
        updatedBy: req.dbUser?.id || null,
      })
      .where(eq(employees.id, id))
      .returning();

    // 2. Sync to active employeeCompensation if present
    await db
      .update(employeeCompensation)
      .set({
        isOvertimeEligible: newEligible,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(employeeCompensation.employeeId, id),
          eq(employeeCompensation.isCurrent, true)
        )
      );

    // 3. Sync to employeeAttendanceSettings if present
    await db
      .update(employeeAttendanceSettings)
      .set({
        isOvertimeEligible: newEligible,
        updatedAt: new Date(),
      })
      .where(eq(employeeAttendanceSettings.employeeId, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employees',
      recordId: id,
      previousState: { isOvertimeEligible: existing.isOvertimeEligible },
      newState: { isOvertimeEligible: newEligible },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      employeeId: id,
      isOvertimeEligible: newEligible,
      message: `Overtime entitlement for ${existing.fullName} (${existing.employeeId}) is now ${newEligible ? 'ENABLED' : 'DISABLED'}.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update overtime eligibility' });
  }
});

// ==========================================
// 6B. UPDATE ATTENDANCE & PUNCH PERMISSIONS (WEB IN, WEB OUT, MOBILE PUNCH)
// ==========================================
employeeRouter.patch('/employees/:id/attendance-permissions', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { webInAllowed, webOutAllowed, mobileInAllowed, mobileOutAllowed, attendanceMachineId } = req.body;

    const [existing] = await db.select().from(employees).where(eq(employees.id, id));
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const [existingAtt] = await db
      .select()
      .from(employeeAttendanceSettings)
      .where(eq(employeeAttendanceSettings.employeeId, id))
      .limit(1);

    let updatedAtt;
    if (existingAtt) {
      const updateData: any = {
        updatedAt: new Date(),
      };
      if (webInAllowed !== undefined) updateData.webInAllowed = Boolean(webInAllowed);
      if (webOutAllowed !== undefined) updateData.webOutAllowed = Boolean(webOutAllowed);
      if (mobileInAllowed !== undefined) updateData.mobileInAllowed = Boolean(mobileInAllowed);
      if (mobileOutAllowed !== undefined) updateData.mobileOutAllowed = Boolean(mobileOutAllowed);
      if (attendanceMachineId !== undefined) {
        updateData.attendanceMachineId = attendanceMachineId ? String(attendanceMachineId).trim() : null;
      }

      const [resAtt] = await db
        .update(employeeAttendanceSettings)
        .set(updateData)
        .where(eq(employeeAttendanceSettings.id, existingAtt.id))
        .returning();
      updatedAtt = resAtt;
    } else {
      const [resAtt] = await db
        .insert(employeeAttendanceSettings)
        .values({
          employeeId: id,
          webInAllowed: webInAllowed !== undefined ? Boolean(webInAllowed) : true,
          webOutAllowed: webOutAllowed !== undefined ? Boolean(webOutAllowed) : true,
          mobileInAllowed: mobileInAllowed !== undefined ? Boolean(mobileInAllowed) : false,
          mobileOutAllowed: mobileOutAllowed !== undefined ? Boolean(mobileOutAllowed) : false,
          attendanceMachineId: attendanceMachineId ? String(attendanceMachineId).trim() : null,
          isOvertimeEligible: Boolean(existing.isOvertimeEligible),
        })
        .returning();
      updatedAtt = resAtt;
    }

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employee_attendance_settings',
      recordId: updatedAtt.id,
      previousState: existingAtt || null,
      newState: updatedAtt,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      success: true,
      employeeId: id,
      attendanceSettings: updatedAtt,
      message: `Punch permissions for ${existing.fullName} (${existing.employeeId}) updated successfully.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update attendance permissions' });
  }
});

// ==========================================
// 7. ASSIGNMENT MANAGEMENT (PROMOTIONS, TRANSFERS, RE-DESIGNATION)
// ==========================================
employeeRouter.post('/employees/:id/assignments', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const [emp] = await db.select().from(employees).where(eq(employees.id, id));
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    if (!body.companyId || !body.locationId || !body.departmentId || !body.designationId || !body.effectiveFrom || !body.reason) {
      return res.status(400).json({
        error: 'Required: companyId, locationId, departmentId, designationId, effectiveFrom, reason',
      });
    }

    // 1. Mark previous active assignment effectiveTo and isCurrent = false
    await db
      .update(employeeAssignments)
      .set({
        isCurrent: false,
        effectiveTo: body.effectiveFrom,
      })
      .where(and(eq(employeeAssignments.employeeId, id), eq(employeeAssignments.isCurrent, true)));

    // 2. Insert new assignment
    const [newAssignment] = await db
      .insert(employeeAssignments)
      .values({
        employeeId: id,
        companyId: cleanUuid(body.companyId) || emp.companyId,
        locationId: cleanUuid(body.locationId) || emp.locationId,
        departmentId: cleanUuid(body.departmentId) || emp.departmentId,
        sectionId: cleanUuid(body.sectionId),
        designationId: cleanUuid(body.designationId) || emp.designationId,
        positionId: cleanUuid(body.positionId),
        gradeId: cleanUuid(body.gradeId),
        costCentreId: cleanUuid(body.costCentreId),
        shiftId: cleanUuid(body.shiftId),
        reportingToEmployeeId: cleanUuid(body.reportingToEmployeeId),
        employmentTypeId: cleanUuid(body.employmentTypeId) || emp.employmentTypeId,
        employeeCategoryId: cleanUuid(body.employeeCategoryId) || emp.employeeCategoryId,
        effectiveFrom: sanitizeDate(body.effectiveFrom) || new Date().toISOString().split('T')[0],
        effectiveTo: sanitizeDate(body.effectiveTo),
        isCurrent: true,
        reason: body.reason, // 'Promotion', 'Transfer', 'Redesignation', etc.
        notes: body.notes || null,
        createdBy: cleanUuid(req.dbUser?.id),
      })
      .returning();

    // 3. Update current pointers on employee master
    await db
      .update(employees)
      .set({
        companyId: cleanUuid(body.companyId) || emp.companyId,
        locationId: cleanUuid(body.locationId) || emp.locationId,
        departmentId: cleanUuid(body.departmentId) || emp.departmentId,
        sectionId: cleanUuid(body.sectionId),
        designationId: cleanUuid(body.designationId) || emp.designationId,
        positionId: cleanUuid(body.positionId),
        gradeId: cleanUuid(body.gradeId),
        costCentreId: cleanUuid(body.costCentreId),
        shiftId: cleanUuid(body.shiftId),
        reportingToEmployeeId: cleanUuid(body.reportingToEmployeeId),
        employmentTypeId: cleanUuid(body.employmentTypeId) || emp.employmentTypeId,
        employeeCategoryId: cleanUuid(body.employeeCategoryId) || emp.employeeCategoryId,
        updatedAt: new Date(),
        updatedBy: cleanUuid(req.dbUser?.id),
      })
      .where(eq(employees.id, id));

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employee_assignments',
      recordId: newAssignment.id,
      newState: newAssignment,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json(newAssignment);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to record assignment change' });
  }
});

// ==========================================
// 8. STATUS TRANSITIONS & LIFECYCLE
// ==========================================
employeeRouter.post('/employees/:id/status-change', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    if (!body.newStatus || !body.changeReason) {
      return res.status(400).json({ error: 'newStatus and changeReason are required' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, id));
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const effectiveDate = body.effectiveDate || new Date().toISOString().split('T')[0];

    // Record in history
    const [history] = await db
      .insert(employeeStatusHistory)
      .values({
        employeeId: id,
        previousStatus: emp.employmentStatus,
        newStatus: body.newStatus,
        changeReason: body.changeReason.trim(),
        effectiveDate,
        remarks: body.remarks || null,
        createdBy: req.dbUser?.id || null,
      })
      .returning();

    // Determine status and confirmation date if confirmed
    const updates: any = {
      employmentStatus: body.newStatus,
      updatedAt: new Date(),
      updatedBy: req.dbUser?.id || null,
    };

    if (body.newStatus === 'CONFIRMED' && !emp.confirmationDate) {
      updates.confirmationDate = effectiveDate;
    }

    if (['INACTIVE', 'TERMINATED', 'RESIGNED', 'RETIRED', 'CONTRACT_EXPIRED', 'DECEASED', 'DISMISSED', 'FORMER_EMPLOYEE'].includes(body.newStatus)) {
      updates.status = 'INACTIVE';
      updates.lastWorkingDate = body.lastWorkingDate || emp.lastWorkingDate || effectiveDate;
    } else {
      updates.status = 'ACTIVE';
      updates.lastWorkingDate = null;
    }

    const [updatedEmp] = await db.update(employees).set(updates).where(eq(employees.id, id)).returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'UPDATE',
      module: 'Personnel',
      tableName: 'employee_status_history',
      recordId: history.id,
      newState: history,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, history, employee: updatedEmp });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update employee status' });
  }
});

// ==========================================
// 9. SUB-RECORD CRUD HELPERS
// ==========================================

// Contacts
employeeRouter.post('/employees/:id/contacts', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    const [record] = await db.insert(employeeContacts).values({
      employeeId: id,
      contactType: body.contactType || 'Personal',
      mobile: body.mobile || null,
      telephone: body.telephone || null,
      email: body.email || null,
      contactName: body.contactName || null,
      relationship: body.relationship || null,
      isPrimary: Boolean(body.isPrimary),
      status: body.status || 'ACTIVE',
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/contacts/:subId', async (req, res) => {
  try {
    await db.delete(employeeContacts).where(eq(employeeContacts.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Family / Dependents
employeeRouter.post('/employees/:id/family', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.name || !body.relationship || !body.gender) {
      return res.status(400).json({ error: 'name, relationship, and gender are required' });
    }
    const [record] = await db.insert(employeeFamily).values({
      employeeId: id,
      name: body.name.trim(),
      relationship: body.relationship,
      gender: body.gender,
      dateOfBirth: body.dateOfBirth || null,
      identityNumber: body.identityNumber || null,
      occupation: body.occupation || null,
      dependentStatus: body.dependentStatus || 'Dependent',
      contactNumber: body.contactNumber || null,
      isBeneficiary: Boolean(body.isBeneficiary),
      remarks: body.remarks || null,
      status: 'ACTIVE',
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/family/:subId', async (req, res) => {
  try {
    await db.delete(employeeFamily).where(eq(employeeFamily.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Emergency Contacts
employeeRouter.post('/employees/:id/emergency-contacts', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.contactName || !body.relationship || !body.mobile) {
      return res.status(400).json({ error: 'contactName, relationship, and mobile are required' });
    }
    const [record] = await db.insert(employeeEmergencyContacts).values({
      employeeId: id,
      contactName: body.contactName.trim(),
      relationship: body.relationship,
      mobile: body.mobile.trim(),
      alternateMobile: body.alternateMobile || null,
      address: body.address || null,
      priority: Number(body.priority) || 1,
      isPrimary: Boolean(body.isPrimary),
      status: 'ACTIVE',
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/emergency-contacts/:subId', async (req, res) => {
  try {
    await db.delete(employeeEmergencyContacts).where(eq(employeeEmergencyContacts.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Identity Documents
employeeRouter.post('/employees/:id/identity-documents', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.documentType || !body.documentNumber) {
      return res.status(400).json({ error: 'documentType and documentNumber are required' });
    }
    const [record] = await db.insert(employeeIdentityDocuments).values({
      employeeId: id,
      documentType: body.documentType,
      documentNumber: body.documentNumber.trim(),
      issueDate: body.issueDate || null,
      expiryDate: body.expiryDate || null,
      issuingAuthority: body.issuingAuthority || null,
      documentFileUrl: body.documentFileUrl || null,
      verificationStatus: body.verificationStatus || 'Unverified',
      verifiedBy: body.verificationStatus === 'Verified' ? req.dbUser?.id : null,
      verificationDate: body.verificationStatus === 'Verified' ? new Date().toISOString().split('T')[0] : null,
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/identity-documents/:subId', async (req, res) => {
  try {
    await db.delete(employeeIdentityDocuments).where(eq(employeeIdentityDocuments.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Addresses
employeeRouter.post('/employees/:id/addresses', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.addressType || !body.addressLine1 || !body.city || !body.province) {
      return res.status(400).json({ error: 'addressType, addressLine1, city, and province are required' });
    }
    const [record] = await db.insert(employeeAddresses).values({
      employeeId: id,
      addressType: body.addressType,
      addressLine1: body.addressLine1.trim(),
      addressLine2: body.addressLine2 || null,
      city: body.city.trim(),
      district: body.district || null,
      province: body.province.trim(),
      country: body.country || 'Pakistan',
      postalCode: body.postalCode || null,
      effectiveFrom: body.effectiveFrom || new Date().toISOString().split('T')[0],
      isCurrent: body.isCurrent !== undefined ? Boolean(body.isCurrent) : true,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/addresses/:subId', async (req, res) => {
  try {
    await db.delete(employeeAddresses).where(eq(employeeAddresses.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Education
employeeRouter.post('/employees/:id/education', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.degreeLevel || !body.qualificationName || !body.institution || !body.completionYear) {
      return res.status(400).json({ error: 'degreeLevel, qualificationName, institution, and completionYear are required' });
    }
    const [record] = await db.insert(employeeEducation).values({
      employeeId: id,
      degreeLevel: body.degreeLevel,
      qualificationName: body.qualificationName.trim(),
      majorSubject: body.majorSubject || null,
      institution: body.institution.trim(),
      boardUniversity: body.boardUniversity || null,
      startYear: body.startYear ? Number(body.startYear) : null,
      completionYear: Number(body.completionYear),
      gradeDivision: body.gradeDivision || null,
      percentageCgpa: body.percentageCgpa || null,
      verificationStatus: body.verificationStatus || 'Unverified',
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/education/:subId', async (req, res) => {
  try {
    await db.delete(employeeEducation).where(eq(employeeEducation.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Professional Qualifications
employeeRouter.post('/employees/:id/qualifications', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.qualificationTitle || !body.issuingOrganization) {
      return res.status(400).json({ error: 'qualificationTitle and issuingOrganization are required' });
    }
    const [record] = await db.insert(employeeQualifications).values({
      employeeId: id,
      qualificationTitle: body.qualificationTitle.trim(),
      certificationCategory: body.certificationCategory || 'Professional',
      issuingOrganization: body.issuingOrganization.trim(),
      certificateNumber: body.certificateNumber || null,
      issueDate: body.issueDate || null,
      expiryDate: body.expiryDate || null,
      verificationStatus: body.verificationStatus || 'Unverified',
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/qualifications/:subId', async (req, res) => {
  try {
    await db.delete(employeeQualifications).where(eq(employeeQualifications.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Skills
employeeRouter.post('/employees/:id/skills', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.skillName || !body.skillCategory) {
      return res.status(400).json({ error: 'skillName and skillCategory are required' });
    }
    const [record] = await db.insert(employeeSkills).values({
      employeeId: id,
      skillName: body.skillName.trim(),
      skillCategory: body.skillCategory,
      skillLevel: body.skillLevel || 'Intermediate',
      yearsOfExperience: body.yearsOfExperience ? Number(body.yearsOfExperience) : 1,
      isVerified: Boolean(body.isVerified),
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/skills/:subId', async (req, res) => {
  try {
    await db.delete(employeeSkills).where(eq(employeeSkills.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Previous Employment
employeeRouter.post('/employees/:id/previous-employment', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.employerName || !body.designation || !body.joiningDate || !body.leavingDate) {
      return res.status(400).json({ error: 'employerName, designation, joiningDate, and leavingDate are required' });
    }
    const [record] = await db.insert(employeePreviousEmployment).values({
      employeeId: id,
      employerName: body.employerName.trim(),
      designation: body.designation.trim(),
      department: body.department || null,
      joiningDate: body.joiningDate,
      leavingDate: body.leavingDate,
      lastSalary: body.lastSalary ? String(body.lastSalary) : null,
      reasonForLeaving: body.reasonForLeaving || null,
      referenceContactName: body.referenceContactName || null,
      referenceContactPhone: body.referenceContactPhone || null,
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/previous-employment/:subId', async (req, res) => {
  try {
    await db.delete(employeePreviousEmployment).where(eq(employeePreviousEmployment.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Bank Accounts
employeeRouter.post('/employees/:id/bank-accounts', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.bankName || !body.accountTitle || !body.accountNumber) {
      return res.status(400).json({ error: 'bankName, accountTitle, and accountNumber are required' });
    }

    if (body.isPrimary) {
      await db.update(employeeBankAccounts).set({ isPrimary: false }).where(eq(employeeBankAccounts.employeeId, id));
    }

    const [record] = await db.insert(employeeBankAccounts).values({
      employeeId: id,
      bankName: body.bankName.trim(),
      branchName: body.branchName || null,
      branchCode: body.branchCode || null,
      accountTitle: body.accountTitle.trim(),
      accountNumber: body.accountNumber.trim(),
      iban: body.iban || null,
      accountType: body.accountType || 'Salary',
      isPrimary: body.isPrimary !== undefined ? Boolean(body.isPrimary) : true,
      verificationStatus: body.verificationStatus || 'Verified',
      status: 'ACTIVE',
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/bank-accounts/:subId', async (req, res) => {
  try {
    await db.delete(employeeBankAccounts).where(eq(employeeBankAccounts.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Statutory: Tax, EOBI, PESSI Upsert
employeeRouter.post('/employees/:id/tax', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.ntn) return res.status(400).json({ error: 'NTN is required' });

    // check existing
    const [existing] = await db.select().from(employeeTaxInformation).where(eq(employeeTaxInformation.employeeId, id));
    if (existing) {
      const [updated] = await db.update(employeeTaxInformation).set({
        ntn: body.ntn.trim(),
        taxStatus: body.taxStatus || existing.taxStatus,
        taxProfile: body.taxProfile || existing.taxProfile,
        taxYear: body.taxYear ? Number(body.taxYear) : existing.taxYear,
        taxExemptionNotes: body.taxExemptionNotes || existing.taxExemptionNotes,
      }).where(eq(employeeTaxInformation.id, existing.id)).returning();
      return res.json(updated);
    }

    const [record] = await db.insert(employeeTaxInformation).values({
      employeeId: id,
      ntn: body.ntn.trim(),
      taxStatus: body.taxStatus || 'Filer',
      taxProfile: body.taxProfile || 'Salaried Individual',
      taxYear: body.taxYear ? Number(body.taxYear) : 2026,
      taxExemptionNotes: body.taxExemptionNotes || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

const ALLOWED_EOBI_STATUSES = new Set(['Registered', 'Exempt', 'Inactive', 'Pending']);

function canManageEmployeeCompany(req: AuthRequest, targetCompanyId?: string | null): boolean {
  if (!req.dbUser) return false;
  if (req.dbUser.isSuperAdmin) return true;
  if (!req.dbUser.companyId || !targetCompanyId) return true;
  return req.dbUser.companyId === targetCompanyId;
}

employeeRouter.post('/employees/:id/eobi', async (req: AuthRequest, res) => {
  try {
    const id = sanitizeUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid employee ID format.' });

    const [emp] = await db
      .select({ id: employees.id, companyId: employees.companyId, employeeCode: employees.employeeId, joiningDate: employees.joiningDate })
      .from(employees)
      .where(eq(employees.id, id))
      .limit(1);

    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    if (!canManageEmployeeCompany(req, emp.companyId)) {
      return res.status(403).json({ error: 'You do not have permission to update EOBI for this company.' });
    }

    const body = req.body || {};
    const eobiNo = String(body.eobiRegistrationNumber ?? body.eobiNumber ?? '').trim();
    if (!eobiNo) {
      return res.status(400).json({ error: 'EOBI registration number is required.' });
    }
    if (eobiNo.length > 60) {
      return res.status(400).json({ error: 'EOBI registration number must be 60 characters or fewer.' });
    }

    const requestedStatus = String(body.eobiStatus || '').trim();
    const eobiStatus = ALLOWED_EOBI_STATUSES.has(requestedStatus) ? requestedStatus : 'Registered';
    const hasRegDate = body.registrationDate !== undefined;
    const cleanedRegDate = hasRegDate ? sanitizeDate(body.registrationDate) : undefined;
    const remarks = body.remarks !== undefined ? sanitizeString(body.remarks, '') || null : undefined;

    const existingRows = await db
      .select()
      .from(employeeEobi)
      .where(eq(employeeEobi.employeeId, id))
      .orderBy(desc(employeeEobi.createdAt));

    const existing = existingRows[0];
    if (existing) {
      const [updated] = await db
        .update(employeeEobi)
        .set({
          eobiRegistrationNumber: eobiNo,
          registrationDate: hasRegDate ? cleanedRegDate : existing.registrationDate,
          eobiStatus,
          remarks: remarks !== undefined ? remarks : existing.remarks,
        })
        .where(eq(employeeEobi.id, existing.id))
        .returning();

      await logAudit({
        userId: req.dbUser?.id,
        action: 'UPDATE',
        module: 'PERSONNEL',
        tableName: 'employee_eobi',
        recordId: updated.id,
        oldState: { eobiRegistrationNumber: existing.eobiRegistrationNumber, eobiStatus: existing.eobiStatus },
        newState: { employeeCode: emp.employeeCode, eobiRegistrationNumber: updated.eobiRegistrationNumber, eobiStatus: updated.eobiStatus },
      });

      return res.json(updated);
    }

    const [record] = await db
      .insert(employeeEobi)
      .values({
        employeeId: id,
        eobiRegistrationNumber: eobiNo,
        registrationDate: cleanedRegDate || null,
        eobiStatus,
        effectiveFrom: emp.joiningDate || new Date().toISOString().slice(0, 10),
        remarks: remarks ?? null,
      })
      .returning();

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'PERSONNEL',
      tableName: 'employee_eobi',
      recordId: record.id,
      newState: { employeeCode: emp.employeeCode, eobiRegistrationNumber: record.eobiRegistrationNumber, eobiStatus: record.eobiStatus },
    });

    return res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to save EOBI number.' });
  }
});

employeeRouter.delete('/employees/:id/eobi', async (req: AuthRequest, res) => {
  try {
    const id = sanitizeUuid(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid employee ID format.' });

    const [emp] = await db
      .select({ id: employees.id, companyId: employees.companyId, employeeCode: employees.employeeId })
      .from(employees)
      .where(eq(employees.id, id))
      .limit(1);

    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    if (!canManageEmployeeCompany(req, emp.companyId)) {
      return res.status(403).json({ error: 'You do not have permission to modify EOBI for this company.' });
    }

    const deleted = await db
      .delete(employeeEobi)
      .where(eq(employeeEobi.employeeId, id))
      .returning();

    if (deleted.length > 0) {
      await logAudit({
        userId: req.dbUser?.id,
        action: 'DELETE',
        module: 'PERSONNEL',
        tableName: 'employee_eobi',
        recordId: deleted[0].id,
        oldState: { employeeCode: emp.employeeCode, count: deleted.length },
      });
    }

    return res.json({ success: true, deletedCount: deleted.length });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to remove EOBI number.' });
  }
});

employeeRouter.post('/employees/:id/pessi', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.pessiRegistrationNumber) return res.status(400).json({ error: 'PESSI number is required' });

    const [existing] = await db.select().from(employeePessi).where(eq(employeePessi.employeeId, id));
    if (existing) {
      const [updated] = await db.update(employeePessi).set({
        pessiRegistrationNumber: body.pessiRegistrationNumber.trim(),
        socialSecurityNumber: body.socialSecurityNumber || existing.socialSecurityNumber,
        registrationDate: body.registrationDate || existing.registrationDate,
        status: body.status || existing.status,
        remarks: body.remarks || existing.remarks,
      }).where(eq(employeePessi.id, existing.id)).returning();
      return res.json(updated);
    }

    const [record] = await db.insert(employeePessi).values({
      employeeId: id,
      pessiRegistrationNumber: body.pessiRegistrationNumber.trim(),
      socialSecurityNumber: body.socialSecurityNumber || null,
      registrationDate: body.registrationDate || null,
      status: body.status || 'Active',
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Employee Documents
employeeRouter.post('/employees/:id/documents', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const body = req.body;
    if (!body.documentType || !body.documentTitle) {
      return res.status(400).json({ error: 'documentType and documentTitle are required' });
    }
    const [record] = await db.insert(employeeDocuments).values({
      employeeId: id,
      documentType: body.documentType,
      documentTitle: body.documentTitle.trim(),
      documentNumber: body.documentNumber || null,
      issueDate: body.issueDate || null,
      expiryDate: body.expiryDate || null,
      fileUrl: body.fileUrl || null,
      verificationStatus: body.verificationStatus || 'Unverified',
      verifiedDate: body.verificationStatus === 'Verified' ? new Date() : null,
      remarks: body.remarks || null,
    }).returning();
    res.status(201).json(record);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

employeeRouter.delete('/employees/:id/documents/:subId', async (req, res) => {
  try {
    await db.delete(employeeDocuments).where(eq(employeeDocuments.id, req.params.subId));
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 10. SEED DEMO EMPLOYEES
// ==========================================
employeeRouter.post('/employees/seed-demo', async (_req, res) => {
  return res.status(410).json({ error: 'Seed demo endpoints have been permanently decommissioned.' });
  try {
    // Check if demo company exists
    const [comp] = await db.select().from(companies).limit(1);
    if (!comp) {
      return res.status(400).json({ error: 'No company found. Please initialize demo organization first.' });
    }

    const [hoLoc] = await db.select().from(locations).where(eq(locations.companyId, comp.id)).limit(1);
    const [hrDept] = await db.select().from(departments).where(eq(departments.companyId, comp.id)).limit(1);
    const [desig] = await db.select().from(designations).where(eq(designations.companyId, comp.id)).limit(1);
    const [pos] = await db.select().from(jobPositions).where(eq(jobPositions.companyId, comp.id)).limit(1);
    const [grd] = await db.select().from(grades).where(eq(grades.companyId, comp.id)).limit(1);
    const [cc] = await db.select().from(costCentres).where(eq(costCentres.companyId, comp.id)).limit(1);
    const [cat] = await db.select().from(employeeCategories).where(eq(employeeCategories.companyId, comp.id)).limit(1);
    const [shf] = await db.select().from(shifts).where(eq(shifts.companyId, comp.id)).limit(1);

    // Ensure default employment types exist
    let [empTypePermanent] = await db.select().from(employmentTypes).where(eq(employmentTypes.typeCode, 'PERM'));
    if (!empTypePermanent) {
      [empTypePermanent] = await db.insert(employmentTypes).values({
        companyId: comp.id,
        typeCode: 'PERM',
        typeName: 'Permanent / Regular',
        description: 'Permanent employment with standard benefits',
        status: 'ACTIVE',
      }).returning();
    }

    let [empTypeContract] = await db.select().from(employmentTypes).where(eq(employmentTypes.typeCode, 'CONT'));
    if (!empTypeContract) {
      [empTypeContract] = await db.insert(employmentTypes).values({
        companyId: comp.id,
        typeCode: 'CONT',
        typeName: 'Fixed Term Contract',
        description: 'Contractual employment with fixed tenure',
        status: 'ACTIVE',
      }).returning();
    }

    // Check if EMP-0001 already exists
    const [exists0001] = await db.select().from(employees).where(eq(employees.employeeId, 'EMP-0001'));
    if (exists0001) {
      return res.json({ success: true, message: 'Demo employees already exist!' });
    }

    // 1. Employee 1: Senior HR Director / Head of People (Zaheer Ahmed Khan)
    const [emp1] = await db.insert(employees).values({
      employeeId: 'EMP-0001',
      firstName: 'Zaheer',
      middleName: 'Ahmed',
      lastName: 'Khan',
      fullName: 'Zaheer Ahmed Khan',
      fatherName: 'Muhammad Tariq Khan',
      gender: 'Male',
      dateOfBirth: '1984-06-15',
      maritalStatus: 'Married',
      nationality: 'Pakistani',
      bloodGroup: 'B+',
      religion: 'Islam',
      personalEmail: 'zaheer.khan.hr@gmail.com',
      officialEmail: 'zaheer.khan@indus-industries.demo',
      mobileNumber: '+92 300 8245190',
      alternateMobileNumber: '+92 321 4455667',
      joiningDate: '2020-03-01',
      confirmationDate: '2020-09-01',
      companyId: comp.id,
      locationId: hoLoc.id,
      departmentId: hrDept.id,
      designationId: desig.id,
      positionId: pos ? pos.id : null,
      gradeId: grd ? grd.id : null,
      costCentreId: cc ? cc.id : null,
      shiftId: shf ? shf.id : null,
      employmentTypeId: empTypePermanent.id,
      employeeCategoryId: cat ? cat.id : null,
      employmentStatus: 'CONFIRMED',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    // Assignment 1
    await db.insert(employeeAssignments).values({
      employeeId: emp1.id,
      companyId: comp.id,
      locationId: hoLoc.id,
      departmentId: hrDept.id,
      designationId: desig.id,
      positionId: pos ? pos.id : null,
      gradeId: grd ? grd.id : null,
      costCentreId: cc ? cc.id : null,
      shiftId: shf ? shf.id : null,
      employmentTypeId: empTypePermanent.id,
      employeeCategoryId: cat ? cat.id : null,
      effectiveFrom: '2020-03-01',
      isCurrent: true,
      reason: 'Initial Joining',
      notes: 'Inducted as Head of People Operations',
    });

    // Sub-records for EMP-0001
    await db.insert(employeeAddresses).values({
      employeeId: emp1.id,
      addressType: 'Current',
      addressLine1: 'House 45-B, Sector 11-A, North Nazimabad',
      city: 'Karachi',
      province: 'Sindh',
      country: 'Pakistan',
      postalCode: '74700',
      isCurrent: true,
    });

    await db.insert(employeeEmergencyContacts).values({
      employeeId: emp1.id,
      contactName: 'Fatima Zaheer Khan',
      relationship: 'Spouse',
      mobile: '+92 333 2198745',
      priority: 1,
      isPrimary: true,
    });

    await db.insert(employeeFamily).values([
      {
        employeeId: emp1.id,
        name: 'Fatima Zaheer Khan',
        relationship: 'Spouse',
        gender: 'Female',
        dateOfBirth: '1987-11-20',
        identityNumber: '42101-9876543-2',
        dependentStatus: 'Dependent',
        isBeneficiary: true,
      },
      {
        employeeId: emp1.id,
        name: 'Rayyan Zaheer',
        relationship: 'Child',
        gender: 'Male',
        dateOfBirth: '2016-04-12',
        identityNumber: '42101-1122334-1',
        dependentStatus: 'Dependent',
        isBeneficiary: true,
      }
    ]);

    await db.insert(employeeEducation).values([
      {
        employeeId: emp1.id,
        degreeLevel: 'Master',
        qualificationName: 'Master of Business Administration (HR & OD)',
        institution: 'Institute of Business Administration (IBA)',
        boardUniversity: 'University of Karachi',
        completionYear: 2008,
        gradeDivision: 'First Division',
        percentageCgpa: '3.65 CGPA',
        verificationStatus: 'Verified',
      },
      {
        employeeId: emp1.id,
        degreeLevel: 'Bachelor',
        qualificationName: 'B.Sc. Honours (Economics & Statistics)',
        institution: 'Karachi University',
        completionYear: 2005,
        gradeDivision: 'First Division',
        verificationStatus: 'Verified',
      }
    ]);

    await db.insert(employeeQualifications).values({
      employeeId: emp1.id,
      qualificationTitle: 'Senior Certified Professional (SHRM-SCP)',
      issuingOrganization: 'Society for Human Resource Management (USA)',
      certificateNumber: 'SHRM-SCP-88712',
      issueDate: '2018-05-15',
      expiryDate: '2027-05-15',
      verificationStatus: 'Verified',
    });

    await db.insert(employeeSkills).values([
      {
        employeeId: emp1.id,
        skillName: 'Strategic HR Leadership & Organization Design',
        skillCategory: 'Functional',
        skillLevel: 'Expert',
        yearsOfExperience: 16,
        isVerified: true,
      },
      {
        employeeId: emp1.id,
        skillName: 'Labor Law & Industrial Relations Compliance',
        skillCategory: 'Domain',
        skillLevel: 'Expert',
        yearsOfExperience: 14,
        isVerified: true,
      }
    ]);

    await db.insert(employeeBankAccounts).values({
      employeeId: emp1.id,
      bankName: 'Habib Bank Limited (HBL)',
      branchName: 'Corporate Centre, I.I. Chundrigar Road',
      branchCode: '0012',
      accountTitle: 'Zaheer Ahmed Khan',
      accountNumber: '00127900148201',
      iban: 'PK36HABB0000127900148201',
      accountType: 'Salary',
      isPrimary: true,
      verificationStatus: 'Verified',
    });

    await db.insert(employeeTaxInformation).values({
      employeeId: emp1.id,
      ntn: '3489102-7',
      taxStatus: 'Filer',
      taxProfile: 'Salaried Individual',
      taxYear: 2026,
    });

    await db.insert(employeeEobi).values({
      employeeId: emp1.id,
      eobiRegistrationNumber: 'EOBI-KHI-490182',
      registrationDate: '2020-03-15',
      eobiStatus: 'Registered',
    });

    await db.insert(employeeStatusHistory).values({
      employeeId: emp1.id,
      previousStatus: 'PROBATION',
      newStatus: 'CONFIRMED',
      changeReason: 'Successful completion of 6 months probationary review',
      effectiveDate: '2020-09-01',
      remarks: 'Exemplary leadership demonstrated in restructuring people operations',
    });

    // 2. Employee 2: Production Engineer reporting to Zaheer / Head (Ayesha Siddiqui)
    const [emp2] = await db.insert(employees).values({
      employeeId: 'EMP-0002',
      firstName: 'Ayesha',
      lastName: 'Siddiqui',
      fullName: 'Ayesha Siddiqui',
      fatherName: 'Rashid Siddiqui',
      gender: 'Female',
      dateOfBirth: '1992-09-22',
      maritalStatus: 'Single',
      nationality: 'Pakistani',
      bloodGroup: 'O+',
      personalEmail: 'ayesha.eng@yahoo.com',
      officialEmail: 'ayesha.siddiqui@indus-industries.demo',
      mobileNumber: '+92 334 5519823',
      joiningDate: '2021-08-16',
      confirmationDate: '2022-02-16',
      companyId: comp.id,
      locationId: hoLoc.id,
      departmentId: hrDept.id,
      designationId: desig.id,
      positionId: pos ? pos.id : null,
      gradeId: grd ? grd.id : null,
      costCentreId: cc ? cc.id : null,
      shiftId: shf ? shf.id : null,
      employmentTypeId: empTypePermanent.id,
      employeeCategoryId: cat ? cat.id : null,
      reportingToEmployeeId: emp1.id,
      employmentStatus: 'CONFIRMED',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    await db.insert(employeeAssignments).values({
      employeeId: emp2.id,
      companyId: comp.id,
      locationId: hoLoc.id,
      departmentId: hrDept.id,
      designationId: desig.id,
      reportingToEmployeeId: emp1.id,
      effectiveFrom: '2021-08-16',
      isCurrent: true,
      reason: 'Initial Joining',
    });

    await db.insert(employeeBankAccounts).values({
      employeeId: emp2.id,
      bankName: 'Meezan Bank Limited',
      branchName: 'PECHS Commercial Branch',
      accountTitle: 'Ayesha Siddiqui',
      accountNumber: '0201010398214',
      iban: 'PK45MEZN000201010398214',
      accountType: 'Salary',
      isPrimary: true,
      verificationStatus: 'Verified',
    });

    // 3. Employee 3: Probationary Executive (Bilal Farooq)
    const [emp3] = await db.insert(employees).values({
      employeeId: 'EMP-0003',
      firstName: 'Bilal',
      middleName: 'Hassan',
      lastName: 'Farooq',
      fullName: 'Bilal Hassan Farooq',
      fatherName: 'Farooq Ahmed',
      gender: 'Male',
      dateOfBirth: '1998-03-10',
      maritalStatus: 'Single',
      nationality: 'Pakistani',
      bloodGroup: 'A+',
      personalEmail: 'bilal.farooq98@gmail.com',
      officialEmail: 'bilal.farooq@indus-industries.demo',
      mobileNumber: '+92 312 9988112',
      joiningDate: '2026-08-01',
      companyId: comp.id,
      locationId: hoLoc.id,
      departmentId: hrDept.id,
      designationId: desig.id,
      employmentTypeId: empTypePermanent.id,
      reportingToEmployeeId: emp1.id,
      employmentStatus: 'PROBATION',
      status: 'ACTIVE',
      createdBy: req.dbUser?.id || null,
    }).returning();

    await db.insert(employeeAssignments).values({
      employeeId: emp3.id,
      companyId: comp.id,
      locationId: hoLoc.id,
      departmentId: hrDept.id,
      designationId: desig.id,
      reportingToEmployeeId: emp1.id,
      effectiveFrom: '2026-08-01',
      isCurrent: true,
      reason: 'Initial Joining',
    });

    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Personnel',
      tableName: 'employees',
      recordId: emp1.id,
      newState: { seededEmployees: 3 },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({ success: true, message: 'Seeded 3 demo employees with complete profiles successfully!' });
  } catch (error: any) {
    console.error('Error seeding demo employees:', error);
    res.status(500).json({ error: error.message || 'Failed to seed demo employees' });
  }
});

// ==========================================
// NEW JOINERS REPORT (HR-NJR-01)
// ==========================================
employeeRouter.get('/employees/reports/new-joiners', async (req: AuthRequest, res) => {
  try {
    const defaultRange = getDefaultNewJoinersRange();
    const fromDate = sanitizeDate(req.query.fromDate) || defaultRange.fromDate;
    const toDate = sanitizeDate(req.query.toDate) || defaultRange.toDate;

    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const requestedDeptId = sanitizeUuid(req.query.departmentId || req.query.department);
    const requestedLocId = sanitizeUuid(req.query.locationId || req.query.location);
    const requestedGradeId = sanitizeUuid(req.query.gradeId || req.query.grade);
    const statusFilter = (sanitizeString(req.query.employmentStatus || req.query.status, 'ALL') || 'ALL').toUpperCase();
    const genderFilter = (sanitizeString(req.query.gender, 'ALL') || 'ALL').trim();
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();
    const showSalaryRequested = String(req.query.showSalary || 'false').toLowerCase() === 'true';

    // Check salary visibility permission server-side
    const userPerms = req.user?.effectivePermissions || [];
    const canViewSalary = Boolean(
      req.user?.isSuperAdmin ||
        req.user?.roles?.some((r) => String(r.roleCode || '').toUpperCase() === 'SUPER_ADMIN') ||
        userPerms.some((p) => {
          const code = String(p.permissionCode || '').toLowerCase();
          return (
            code === 'payroll:salary:view' ||
            code === 'payroll:view' ||
            code.includes('salary:view')
          );
        })
    );
    const includeSalary = Boolean(showSalaryRequested && canViewSalary);

    // Enforce company data scope if user is restricted
    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    const targetCompId = selectedCompany?.id || userScopeCompanyId;

    const [deptRows, locRows, gradeRows, empRows] = await Promise.all([
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: locations.id, locationName: locations.locationName })
        .from(locations)
        .where(targetCompId ? eq(locations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(locations.locationName)),
      db
        .select({ id: grades.id, gradeName: grades.gradeName })
        .from(grades)
        .where(targetCompId ? eq(grades.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(grades.level), asc(grades.gradeName)),
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          fatherName: employees.fatherName,
          gender: employees.gender,
          dateOfBirth: employees.dateOfBirth,
          mobileNumber: employees.mobileNumber,
          officialEmail: employees.officialEmail,
          personalEmail: employees.personalEmail,
          joiningDate: employees.joiningDate,
          confirmationDate: employees.confirmationDate,
          confirmationStatus: employees.confirmationStatus,
          employmentStatus: employees.employmentStatus,
          status: employees.status,
          companyId: employees.companyId,
          companyName: companies.companyName,
          departmentId: employees.departmentId,
          departmentName: departments.departmentName,
          designationName: designations.designationName,
          locationId: employees.locationId,
          locationName: locations.locationName,
          gradeId: employees.gradeId,
          gradeName: grades.gradeName,
          shiftName: shifts.shiftName,
          employmentTypeName: employmentTypes.typeName,
          reportingToEmployeeId: employees.reportingToEmployeeId,
        })
        .from(employees)
        .leftJoin(companies, eq(employees.companyId, companies.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .leftJoin(grades, eq(employees.gradeId, grades.id))
        .leftJoin(shifts, eq(employees.shiftId, shifts.id))
        .leftJoin(employmentTypes, eq(employees.employmentTypeId, employmentTypes.id))
        .where(
          and(
            gte(employees.joiningDate, fromDate),
            lte(employees.joiningDate, toDate),
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(employees.departmentId, requestedDeptId) : sql`TRUE`,
            requestedLocId ? eq(employees.locationId, requestedLocId) : sql`TRUE`,
            requestedGradeId ? eq(employees.gradeId, requestedGradeId) : sql`TRUE`,
            statusFilter && statusFilter !== 'ALL' ? eq(employees.employmentStatus, statusFilter) : sql`TRUE`,
            genderFilter && genderFilter.toUpperCase() !== 'ALL'
              ? ilike(employees.gender, genderFilter)
              : sql`TRUE`
          )
        )
        .orderBy(asc(employees.joiningDate), asc(employees.employeeId)),
    ]);

    const empIds = empRows.map((r) => r.id);
    const managerIds = Array.from(
      new Set(empRows.map((r) => r.reportingToEmployeeId).filter((id): id is string => Boolean(id)))
    );

    const cnicByEmp = new Map<string, string>();
    const managerNameById = new Map<string, string>();
    const compByEmp = new Map<string, { basicSalary: number; grossSalary: number }>();

    if (empIds.length > 0) {
      const [idDocs, managerRows, salaryRows] = await Promise.all([
        db
          .select({
            employeeId: employeeIdentityDocuments.employeeId,
            documentType: employeeIdentityDocuments.documentType,
            documentNumber: employeeIdentityDocuments.documentNumber,
          })
          .from(employeeIdentityDocuments)
          .where(inArray(employeeIdentityDocuments.employeeId, empIds))
          .orderBy(desc(employeeIdentityDocuments.createdAt)),
        managerIds.length > 0
          ? db
              .select({ id: employees.id, fullName: employees.fullName })
              .from(employees)
              .where(inArray(employees.id, managerIds))
          : Promise.resolve([]),
        includeSalary
          ? db
              .select({
                employeeId: employeeCompensation.employeeId,
                basicSalary: employeeCompensation.basicSalary,
                grossSalary: employeeCompensation.grossSalary,
              })
              .from(employeeCompensation)
              .where(inArray(employeeCompensation.employeeId, empIds))
              .orderBy(desc(employeeCompensation.effectiveFrom))
          : Promise.resolve([]),
      ]);

      for (const doc of idDocs) {
        const dt = String(doc.documentType || '').trim().toUpperCase();
        if (!doc.documentNumber) continue;
        if ((dt === 'CNIC' || dt === 'SMART CARD' || dt === 'SMART_CARD') && !cnicByEmp.has(doc.employeeId)) {
          cnicByEmp.set(doc.employeeId, doc.documentNumber);
        }
      }
      for (const m of managerRows) {
        managerNameById.set(m.id, m.fullName);
      }
      for (const s of salaryRows) {
        if (!compByEmp.has(s.employeeId)) {
          compByEmp.set(s.employeeId, {
            basicSalary: Number(s.basicSalary || 0),
            grossSalary: Number(s.grossSalary || 0),
          });
        }
      }
    }

    const enrichedInputs: NewJoinerInput[] = empRows
      .map((r) => {
        const sal = compByEmp.get(r.id);
        return {
          id: r.id,
          employeeId: r.employeeId,
          fullName: r.fullName,
          fatherName: r.fatherName,
          gender: r.gender,
          dateOfBirth: r.dateOfBirth,
          cnic: cnicByEmp.get(r.id) || '',
          mobileNumber: r.mobileNumber,
          officialEmail: r.officialEmail,
          personalEmail: r.personalEmail,
          joiningDate: r.joiningDate,
          confirmationDate: r.confirmationDate,
          confirmationStatus: r.confirmationStatus,
          employmentStatus: r.employmentStatus,
          status: r.status,
          companyId: r.companyId,
          companyName: r.companyName,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          designationName: r.designationName,
          locationId: r.locationId,
          locationName: r.locationName,
          gradeId: r.gradeId,
          gradeName: r.gradeName,
          shiftName: r.shiftName,
          employmentTypeName: r.employmentTypeName,
          reportingManagerName: r.reportingToEmployeeId
            ? managerNameById.get(r.reportingToEmployeeId) || ''
            : '',
          basicSalary: includeSalary ? sal?.basicSalary || 0 : 0,
          grossSalary: includeSalary ? sal?.grossSalary || 0 : 0,
        };
      })
      .filter((item) => {
        if (!searchParam) return true;
        const cnicDigits = (item.cnic || '').replace(/[-\s]/g, '').toLowerCase();
        return (
          item.employeeId.toLowerCase().includes(searchParam) ||
          item.fullName.toLowerCase().includes(searchParam) ||
          item.fatherName.toLowerCase().includes(searchParam) ||
          (item.cnic || '').toLowerCase().includes(searchParam) ||
          cnicDigits.includes(searchParam.replace(/[-\s]/g, '')) ||
          (item.mobileNumber || '').toLowerCase().includes(searchParam) ||
          (item.officialEmail || '').toLowerCase().includes(searchParam) ||
          (item.personalEmail || '').toLowerCase().includes(searchParam) ||
          (item.departmentName || '').toLowerCase().includes(searchParam) ||
          (item.designationName || '').toLowerCase().includes(searchParam)
        );
      });

    const { rows, summary } = buildNewJoinersReport(enrichedInputs);

    res.json({
      meta: {
        formCode: 'HR-NJR-01',
        title: `New Joiners Report (${formatJoinDate(fromDate)} to ${formatJoinDate(toDate)})`,
        fromDate,
        toDate,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Operating Entities',
        canViewSalary,
        includeSalary,
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: deptRows,
      locations: locRows,
      grades: gradeRows,
      rows,
      summary,
    });
  } catch (err: any) {
    console.error('[New Joiners Report Error]:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate New Joiners Report.' });
  }
});

// ==========================================
// 13. CNIC EXPIRY REPORT (HR-CNI-01)
// ==========================================
employeeRouter.get('/employees/reports/cnic-expiry', async (req: AuthRequest, res) => {
  try {
    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const requestedDeptId = sanitizeUuid(req.query.departmentId || req.query.department);
    const requestedLocId = sanitizeUuid(req.query.locationId || req.query.location);
    const expiryStatusFilter = (sanitizeString(req.query.expiryStatus || req.query.statusFilter, 'ALL') || 'ALL').toUpperCase();
    const daysHorizon = Math.max(1, Math.min(3650, Number(req.query.daysHorizon || 90) || 90));
    const empStatusFilter = (sanitizeString(req.query.employmentStatus, 'ACTIVE_ONLY') || 'ACTIVE_ONLY').toUpperCase();
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();
    const referenceDate = sanitizeDate(req.query.asOfDate) || new Date().toISOString().slice(0, 10);

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    const targetCompId = selectedCompany?.id || userScopeCompanyId;

    const [deptRows, locRows, empRows] = await Promise.all([
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: locations.id, locationName: locations.locationName })
        .from(locations)
        .where(targetCompId ? eq(locations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(locations.locationName)),
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          fatherName: employees.fatherName,
          companyId: employees.companyId,
          companyName: companies.companyName,
          departmentId: employees.departmentId,
          departmentName: departments.departmentName,
          designationName: designations.designationName,
          locationId: employees.locationId,
          locationName: locations.locationName,
          employmentStatus: employees.employmentStatus,
          joiningDate: employees.joiningDate,
          mobileNumber: employees.mobileNumber,
        })
        .from(employees)
        .leftJoin(companies, eq(employees.companyId, companies.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(employees.departmentId, requestedDeptId) : sql`TRUE`,
            requestedLocId ? eq(employees.locationId, requestedLocId) : sql`TRUE`,
            empStatusFilter === 'ACTIVE_ONLY'
              ? eq(employees.status, 'ACTIVE')
              : empStatusFilter !== 'ALL'
              ? eq(employees.employmentStatus, empStatusFilter)
              : sql`TRUE`
          )
        )
        .orderBy(asc(employees.employeeId)),
    ]);

    const empIds = empRows.map((r) => r.id);
    const cnicDocByEmp = new Map<
      string,
      { documentNumber: string; issueDate: string | null; expiryDate: string | null; verificationStatus: string | null }
    >();

    if (empIds.length > 0) {
      const idDocs = await db
        .select({
          employeeId: employeeIdentityDocuments.employeeId,
          documentType: employeeIdentityDocuments.documentType,
          documentNumber: employeeIdentityDocuments.documentNumber,
          issueDate: employeeIdentityDocuments.issueDate,
          expiryDate: employeeIdentityDocuments.expiryDate,
          verificationStatus: employeeIdentityDocuments.verificationStatus,
        })
        .from(employeeIdentityDocuments)
        .where(inArray(employeeIdentityDocuments.employeeId, empIds))
        .orderBy(desc(employeeIdentityDocuments.expiryDate), desc(employeeIdentityDocuments.createdAt));

      for (const doc of idDocs) {
        const dt = String(doc.documentType || '').trim().toUpperCase();
        if (dt !== 'CNIC' && dt !== 'SMART CARD' && dt !== 'SMART_CARD') continue;
        if (!cnicDocByEmp.has(doc.employeeId)) {
          cnicDocByEmp.set(doc.employeeId, {
            documentNumber: doc.documentNumber || '',
            issueDate: doc.issueDate ? String(doc.issueDate) : null,
            expiryDate: doc.expiryDate ? String(doc.expiryDate) : null,
            verificationStatus: doc.verificationStatus || 'Unverified',
          });
        }
      }
    }

    const searchDigits = searchParam.replace(/[-\s]/g, '');
    const inputs: CnicExpiryInput[] = empRows
      .map((r) => {
        const doc = cnicDocByEmp.get(r.id);
        return {
          id: r.id,
          employeeId: r.employeeId,
          fullName: r.fullName,
          fatherName: r.fatherName,
          companyId: r.companyId,
          companyName: r.companyName,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          designationName: r.designationName,
          locationId: r.locationId,
          locationName: r.locationName,
          employmentStatus: r.employmentStatus,
          joiningDate: r.joiningDate,
          mobileNumber: r.mobileNumber,
          cnicNumber: doc?.documentNumber || '',
          issueDate: doc?.issueDate || null,
          expiryDate: doc?.expiryDate || null,
          verificationStatus: doc?.verificationStatus || 'Unverified',
        };
      })
      .filter((item) => {
        if (!searchParam) return true;
        const cnicDigits = (item.cnicNumber || '').replace(/[-\s]/g, '').toLowerCase();
        return (
          item.employeeId.toLowerCase().includes(searchParam) ||
          item.fullName.toLowerCase().includes(searchParam) ||
          (item.fatherName || '').toLowerCase().includes(searchParam) ||
          (item.cnicNumber || '').toLowerCase().includes(searchParam) ||
          (Boolean(searchDigits) && cnicDigits.includes(searchDigits)) ||
          (item.mobileNumber || '').toLowerCase().includes(searchParam) ||
          (item.departmentName || '').toLowerCase().includes(searchParam) ||
          (item.designationName || '').toLowerCase().includes(searchParam)
        );
      });

    const { rows, summary } = buildCnicExpiryReport(inputs, {
      referenceDate,
      statusFilter: expiryStatusFilter,
      daysHorizon,
    });

    res.json({
      meta: {
        formCode: 'HR-CNI-01',
        title: 'CNIC Expiry Report',
        asOfDate: referenceDate,
        expiryStatus: expiryStatusFilter,
        daysHorizon,
        employmentStatus: empStatusFilter,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: deptRows,
      locations: locRows,
      rows,
      summary,
    });
  } catch (err: any) {
    console.error('[CNIC Expiry Report Error]:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate CNIC Expiry Report.' });
  }
});

// ==========================================
// 14. BLOOD GROUP REPORT (HR-BLD-01)
// ==========================================
employeeRouter.get('/employees/reports/blood-group', async (req: AuthRequest, res) => {
  try {
    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const requestedDeptId = sanitizeUuid(req.query.departmentId || req.query.department);
    const requestedLocId = sanitizeUuid(req.query.locationId || req.query.location);
    const bloodGroupFilter = sanitizeString(req.query.bloodGroup, 'ALL') || 'ALL';
    const empStatusFilter = (sanitizeString(req.query.employmentStatus, 'ACTIVE_ONLY') || 'ACTIVE_ONLY').toUpperCase();
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120).toLowerCase();

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    const targetCompId = selectedCompany?.id || userScopeCompanyId;

    const [deptRows, locRows, empRows] = await Promise.all([
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: locations.id, locationName: locations.locationName })
        .from(locations)
        .where(targetCompId ? eq(locations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(locations.locationName)),
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          fatherName: employees.fatherName,
          gender: employees.gender,
          bloodGroup: employees.bloodGroup,
          companyId: employees.companyId,
          companyName: companies.companyName,
          departmentId: employees.departmentId,
          departmentName: departments.departmentName,
          designationName: designations.designationName,
          locationId: employees.locationId,
          locationName: locations.locationName,
          employmentStatus: employees.employmentStatus,
          mobileNumber: employees.mobileNumber,
          alternateMobileNumber: employees.alternateMobileNumber,
        })
        .from(employees)
        .leftJoin(companies, eq(employees.companyId, companies.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(employees.departmentId, requestedDeptId) : sql`TRUE`,
            requestedLocId ? eq(employees.locationId, requestedLocId) : sql`TRUE`,
            empStatusFilter === 'ACTIVE_ONLY'
              ? eq(employees.status, 'ACTIVE')
              : empStatusFilter !== 'ALL'
              ? eq(employees.employmentStatus, empStatusFilter)
              : sql`TRUE`
          )
        )
        .orderBy(asc(employees.employeeId)),
    ]);

    const empIds = empRows.map((r) => r.id);
    const emergencyByEmp = new Map<
      string,
      { contactName: string; relationship: string; mobile: string }
    >();

    if (empIds.length > 0) {
      const contactRows = await db
        .select({
          employeeId: employeeEmergencyContacts.employeeId,
          contactName: employeeEmergencyContacts.contactName,
          relationship: employeeEmergencyContacts.relationship,
          mobile: employeeEmergencyContacts.mobile,
          isPrimary: employeeEmergencyContacts.isPrimary,
          priority: employeeEmergencyContacts.priority,
        })
        .from(employeeEmergencyContacts)
        .where(
          and(
            inArray(employeeEmergencyContacts.employeeId, empIds),
            eq(employeeEmergencyContacts.status, 'ACTIVE')
          )
        )
        .orderBy(desc(employeeEmergencyContacts.isPrimary), asc(employeeEmergencyContacts.priority));

      for (const c of contactRows) {
        if (!emergencyByEmp.has(c.employeeId)) {
          emergencyByEmp.set(c.employeeId, {
            contactName: c.contactName || '',
            relationship: c.relationship || '',
            mobile: c.mobile || '',
          });
        }
      }
    }

    const inputs: BloodGroupInput[] = empRows
      .map((r) => {
        const ec = emergencyByEmp.get(r.id);
        return {
          id: r.id,
          employeeId: r.employeeId,
          fullName: r.fullName,
          fatherName: r.fatherName,
          gender: r.gender,
          bloodGroup: r.bloodGroup,
          companyId: r.companyId,
          companyName: r.companyName,
          departmentId: r.departmentId,
          departmentName: r.departmentName,
          designationName: r.designationName,
          locationId: r.locationId,
          locationName: r.locationName,
          employmentStatus: r.employmentStatus,
          mobileNumber: r.mobileNumber,
          alternateMobileNumber: r.alternateMobileNumber,
          emergencyContactName: ec?.contactName || '',
          emergencyContactRelation: ec?.relationship || '',
          emergencyContactPhone: ec?.mobile || '',
        };
      })
      .filter((item) => {
        if (!searchParam) return true;
        return (
          item.employeeId.toLowerCase().includes(searchParam) ||
          item.fullName.toLowerCase().includes(searchParam) ||
          (item.bloodGroup || '').toLowerCase().includes(searchParam) ||
          (item.mobileNumber || '').toLowerCase().includes(searchParam) ||
          (item.alternateMobileNumber || '').toLowerCase().includes(searchParam) ||
          (item.emergencyContactName || '').toLowerCase().includes(searchParam) ||
          (item.emergencyContactPhone || '').toLowerCase().includes(searchParam) ||
          (item.departmentName || '').toLowerCase().includes(searchParam) ||
          (item.designationName || '').toLowerCase().includes(searchParam)
        );
      });

    const { rows, summary } = buildBloodGroupReport(inputs, bloodGroupFilter);

    res.json({
      meta: {
        formCode: 'HR-BLD-01',
        title: 'Blood Group Report',
        bloodGroupFilter,
        employmentStatus: empStatusFilter,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: deptRows,
      locations: locRows,
      rows,
      summary,
    });
  } catch (err: any) {
    console.error('[Blood Group Report Error]:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate Blood Group Report.' });
  }
});

// ==========================================
// 15. EMPLOYEE LIST REPORTS (HR-DEL-01, HR-DGL-01, HR-LEL-01, HR-CEL-01)
// ==========================================
employeeRouter.get('/employees/reports/employee-list', async (req: AuthRequest, res) => {
  try {
    const groupBy = normalizeEmployeeListGroupBy(req.query.groupBy);

    const rawCompanyParam = req.query.companyId || req.query.company;
    const requestedCompanyId = sanitizeUuid(rawCompanyParam);
    const requestedCompanyName =
      !requestedCompanyId && rawCompanyParam && String(rawCompanyParam) !== 'ALL'
        ? sanitizeString(rawCompanyParam, '')
        : '';

    const requestedDeptId = sanitizeUuid(req.query.departmentId || req.query.department);
    const requestedDesigId = sanitizeUuid(req.query.designationId || req.query.designation);
    const requestedLocId = sanitizeUuid(req.query.locationId || req.query.location);
    const empStatusFilter = (sanitizeString(req.query.employmentStatus, 'ACTIVE_ONLY') || 'ACTIVE_ONLY').toUpperCase();
    const genderFilter = sanitizeString(req.query.gender, 'ALL') || 'ALL';
    const searchParam = (sanitizeString(req.query.search, '') || '').slice(0, 120);

    const userScopeCompanyId =
      req.user && !req.user.isSuperAdmin && req.user.dataScope !== 'ALL' && req.user.companyId
        ? req.user.companyId
        : undefined;

    const allCompanies = await db
      .select({ id: companies.id, companyName: companies.companyName, companyCode: companies.companyCode })
      .from(companies)
      .where(userScopeCompanyId ? eq(companies.id, userScopeCompanyId) : sql`TRUE`)
      .orderBy(asc(companies.companyName));

    const selectedCompany = userScopeCompanyId
      ? allCompanies.find((c) => c.id === userScopeCompanyId)
      : requestedCompanyId
      ? allCompanies.find((c) => c.id === requestedCompanyId)
      : requestedCompanyName
      ? allCompanies.find((c) => c.companyName.toLowerCase() === requestedCompanyName.toLowerCase())
      : undefined;

    const targetCompId = selectedCompany?.id || userScopeCompanyId;

    const [deptRows, desigRows, locRows, empRows] = await Promise.all([
      db
        .select({ id: departments.id, departmentName: departments.departmentName })
        .from(departments)
        .where(targetCompId ? or(eq(departments.companyId, targetCompId), isNull(departments.companyId)) : sql`TRUE`)
        .orderBy(asc(departments.departmentName)),
      db
        .select({ id: designations.id, designationName: designations.designationName })
        .from(designations)
        .where(targetCompId ? eq(designations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(designations.designationName)),
      db
        .select({ id: locations.id, locationName: locations.locationName })
        .from(locations)
        .where(targetCompId ? eq(locations.companyId, targetCompId) : sql`TRUE`)
        .orderBy(asc(locations.locationName)),
      db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          fullName: employees.fullName,
          fatherName: employees.fatherName,
          gender: employees.gender,
          joiningDate: employees.joiningDate,
          mobileNumber: employees.mobileNumber,
          officialEmail: employees.officialEmail,
          companyId: employees.companyId,
          companyName: companies.companyName,
          departmentId: employees.departmentId,
          departmentName: departments.departmentName,
          designationId: employees.designationId,
          designationName: designations.designationName,
          locationId: employees.locationId,
          locationName: locations.locationName,
          gradeName: grades.gradeName,
          employmentStatus: employees.employmentStatus,
          status: employees.status,
        })
        .from(employees)
        .leftJoin(companies, eq(employees.companyId, companies.id))
        .leftJoin(departments, eq(employees.departmentId, departments.id))
        .leftJoin(designations, eq(employees.designationId, designations.id))
        .leftJoin(locations, eq(employees.locationId, locations.id))
        .leftJoin(grades, eq(employees.gradeId, grades.id))
        .where(
          and(
            targetCompId ? eq(employees.companyId, targetCompId) : sql`TRUE`,
            requestedDeptId ? eq(employees.departmentId, requestedDeptId) : sql`TRUE`,
            requestedDesigId ? eq(employees.designationId, requestedDesigId) : sql`TRUE`,
            requestedLocId ? eq(employees.locationId, requestedLocId) : sql`TRUE`,
            empStatusFilter === 'ACTIVE_ONLY'
              ? eq(employees.status, 'ACTIVE')
              : empStatusFilter !== 'ALL'
              ? eq(employees.employmentStatus, empStatusFilter)
              : sql`TRUE`
          )
        )
        .orderBy(asc(employees.employeeId)),
    ]);

    const empIds = empRows.map((r) => r.id);
    const cnicByEmp = new Map<string, string>();
    if (empIds.length > 0) {
      const idDocs = await db
        .select({
          employeeId: employeeIdentityDocuments.employeeId,
          documentType: employeeIdentityDocuments.documentType,
          documentNumber: employeeIdentityDocuments.documentNumber,
        })
        .from(employeeIdentityDocuments)
        .where(inArray(employeeIdentityDocuments.employeeId, empIds))
        .orderBy(desc(employeeIdentityDocuments.expiryDate), desc(employeeIdentityDocuments.createdAt));

      for (const docRow of idDocs) {
        if (!cnicByEmp.has(docRow.employeeId)) {
          const dt = String(docRow.documentType || '').toUpperCase();
          if (dt.includes('CNIC') || dt === 'NIC' || dt === 'NATIONAL_ID') {
            cnicByEmp.set(docRow.employeeId, docRow.documentNumber || '');
          }
        }
      }
    }

    const inputs: EmployeeListInput[] = empRows.map((r) => ({
      id: r.id,
      employeeId: r.employeeId,
      fullName: r.fullName,
      fatherName: r.fatherName,
      gender: r.gender,
      joiningDate: r.joiningDate,
      cnic: cnicByEmp.get(r.id) || '',
      mobileNumber: r.mobileNumber,
      officialEmail: r.officialEmail,
      companyId: r.companyId,
      companyName: r.companyName,
      departmentId: r.departmentId,
      departmentName: r.departmentName,
      designationId: r.designationId,
      designationName: r.designationName,
      locationId: r.locationId,
      locationName: r.locationName,
      gradeName: r.gradeName,
      employmentStatus: r.employmentStatus,
      status: r.status,
    }));

    const report = buildEmployeeListReport(inputs, groupBy, {
      employmentStatus: empStatusFilter,
      gender: genderFilter,
      search: searchParam,
    });

    res.json({
      meta: {
        formCode: report.config.formCode,
        title: report.config.title,
        subtitle: report.config.subtitle,
        groupBy,
        employmentStatus: empStatusFilter,
        gender: genderFilter,
        companyId: selectedCompany?.id || null,
        companyName: selectedCompany?.companyName || 'All Operating Entities',
        generatedAt: new Date().toISOString(),
      },
      companies: allCompanies,
      departments: deptRows,
      designations: desigRows,
      locations: locRows,
      groups: report.groups,
      rows: report.rows,
      summary: report.summary,
    });
  } catch (err: any) {
    console.error('[Employee List Report Error]:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate Employee List Report.' });
  }
});
