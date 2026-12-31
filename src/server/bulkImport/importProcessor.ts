import { randomUUID } from 'crypto';
import { eq, and, or, sql, gte, lte, ne, isNull } from 'drizzle-orm';
import { resolveEffectivePaymentMethod } from '../payrollEngine.ts';
import { db } from '../../db/index.ts';
import {
  bulkImportBatches,
  bulkImportErrors,
  bulkImportRecords,
  companies,
  locations,
  departments,
  sections,
  designations,
  grades,
  shifts,
  shiftRosters,
  employees,
  employeeAssignments,
  employeeIdentityDocuments,
  employeeAddresses,
  employeeEmergencyContacts,
  employeeBankAccounts,
  employeeEobi,
  employeePessi,
  employeeTaxInformation,
  employeeAttendanceSettings,
  leaveTypes,
  leaveYears,
  leaveEntitlements,
  leaveTransactions,
  leaveApplications,
  leaveApplicationDays,
  leaveApprovalHistory,
  costCentres,
  employeeCategories,
  salaryStructures,
  salaryStructureComponents,
  salaryComponents,
  employeeCompensation,
  employeeSalaryComponents,
  attendancePunches,
  dailyAttendance,
  jobPositions,
  users,
  employeeLoans,
  loanTypes,
  loanRepaymentSchedules,
  fiscalYears,
  loanFiscalYearOpeningBalances,
  fuelAllocations,
} from '../../db/schema.ts';
import type {
  BulkImportType,
  ImportMode,
  ValidationRowResult,
} from '../../types/bulkImport.ts';
import { logAudit } from '../../middleware/audit.ts';
import { resolveEmployeeWeeklyOff, processEmployeeDailyAttendance, parseWeeklyOffDays } from '../attendanceEngine.ts';
import { resolveHalfDayThresholds } from '../attendanceHalfDayHelper.ts';
import {
  normalizeDateStr,
  normalizeTimeStr,
  toTimeString,
  safeToIsoString,
  extractTimeString,
  formatTime,
  safeToTimestampDate,
  normalizeCompanyToken,
  validateLeaveApplicationRow,
  resolveLeaveYearForDate,
  resolveLeaveTypeForCompany,
  buildBulkLeaveApplicationNumber,
} from './validationEngine.ts';
import { sanitizeUuid } from '../utils/sanitize.ts';
import {
  buildBalancedRepaymentSchedulePlan,
  reconcileExistingLoanSchedules,
  roundLoanAmount,
} from '../loanScheduleHelper.ts';
import { calculateEmployeeLeaveDays } from '../leaveRoutes.ts';
import { applyApprovedLeaveEffectsInTx, releasePendingLeaveHold } from '../services/leaveBalanceService.ts';
import { validateLeaveOverlap } from '../services/leaveOverlapService.ts';

/**
 * Extracts a human-readable error description from PostgreSQL / Drizzle exceptions.
 * By default, Drizzle puts the raw SQL and params in err.message while hiding the
 * actual database constraint violation or error reason inside err.cause.
 */
function formatDatabaseError(err: any): string {
  if (!err) return 'Unknown processing failure';
  const cause = err.cause || err;
  const parts: string[] = [];

  if (cause.message) {
    parts.push(cause.message);
  }
  if (cause.detail) {
    parts.push(`Detail: ${cause.detail}`);
  }
  if (cause.hint) {
    parts.push(`Hint: ${cause.hint}`);
  }
  if (cause.table && cause.column) {
    parts.push(`Table: ${cause.table}, Column: ${cause.column}`);
  }

  if (parts.length > 0) {
    return parts.join(' | ');
  }

  return err.message || 'Row processing failure';
}

/**
 * Synchronizes secondary employee tables (Identity/CNIC, Attendance Settings, Address, Emergency Contact, Bank Details, EOBI)
 * following logical separation rules without creating duplicate records.
 */
async function syncEmployeeSubRecords(params: {
  employeeId: string;
  fullName: string;
  mobileNumber: string;
  joiningDate: string;
  d: Record<string, any>;
  normPaymentMethod: string;
  onWarning?: (message: string) => Promise<void>;
}) {
  const { employeeId, fullName, mobileNumber, joiningDate, d, normPaymentMethod, onWarning } = params;

  const trunc = (val: unknown, maxLen: number): string => {
    const s = String(val ?? '').trim();
    return s.length > maxLen ? s.slice(0, maxLen) : s;
  };
  const safeJoiningDate =
    (joiningDate ? normalizeDateStr(String(joiningDate)) : '') ||
    safeToIsoString(new Date())?.slice(0, 10) ||
    '2026-01-01';

  const recordWarning = async (context: string, err: any) => {
    const detail = formatDatabaseError(err);
    console.warn(`[BulkImport] Notice: Could not sync ${context} for employee ${employeeId}:`, detail);
    if (onWarning) {
      await onWarning(`${context}: ${detail}`);
    }
  };

  // 1. Identity Document (CNIC & CNIC Expiry)
  const rawCnic = d.cnic || d.cnic_number || d.national_id;
  if (rawCnic && String(rawCnic).trim()) {
    try {
      const cnicVal = trunc(rawCnic, 100);
      const rawExpiry = d.cnic_expiry || d.cnic_expiry_date;
      const cnicExpiryVal = rawExpiry && String(rawExpiry).trim() ? (normalizeDateStr(String(rawExpiry)) || null) : null;

      const [existingCnic] = await db
        .select()
        .from(employeeIdentityDocuments)
        .where(
          and(
            eq(employeeIdentityDocuments.employeeId, employeeId),
            eq(employeeIdentityDocuments.documentType, 'CNIC')
          )
        )
        .limit(1);

      if (existingCnic) {
        await db
          .update(employeeIdentityDocuments)
          .set({
            documentNumber: cnicVal,
            expiryDate: cnicExpiryVal || existingCnic.expiryDate,
          })
          .where(eq(employeeIdentityDocuments.id, existingCnic.id));
      } else {
        await db.insert(employeeIdentityDocuments).values({
          employeeId,
          documentType: 'CNIC',
          documentNumber: cnicVal,
          expiryDate: cnicExpiryVal,
          issuingAuthority: 'NADRA',
          verificationStatus: 'Verified',
        });
      }
    } catch (docErr) {
      await recordWarning('CNIC', docErr);
    }
  }

  // 2. Attendance Settings (Machine ID, Web IN/OUT, Mobile IN/OUT)
  if (
    d.attendance_machine_id !== undefined ||
    d.web_in_allowed !== undefined ||
    d.web_out_allowed !== undefined ||
    d.mobile_in_allowed !== undefined ||
    d.mobile_out_allowed !== undefined
  ) {
    try {
      const [existingAtt] = await db
        .select()
        .from(employeeAttendanceSettings)
        .where(eq(employeeAttendanceSettings.employeeId, employeeId))
        .limit(1);

      const mId = d.attendance_machine_id ? trunc(d.attendance_machine_id, 50) : null;
      const webIn = d.web_in_allowed !== undefined ? Boolean(d.web_in_allowed) : true;
      const webOut = d.web_out_allowed !== undefined ? Boolean(d.web_out_allowed) : true;
      const mobIn = d.mobile_in_allowed !== undefined ? Boolean(d.mobile_in_allowed) : false;
      const mobOut = d.mobile_out_allowed !== undefined ? Boolean(d.mobile_out_allowed) : false;

      if (existingAtt) {
        await db
          .update(employeeAttendanceSettings)
          .set({
            attendanceMachineId: d.attendance_machine_id !== undefined ? mId : existingAtt.attendanceMachineId,
            webInAllowed: d.web_in_allowed !== undefined ? webIn : existingAtt.webInAllowed,
            webOutAllowed: d.web_out_allowed !== undefined ? webOut : existingAtt.webOutAllowed,
            mobileInAllowed: d.mobile_in_allowed !== undefined ? mobIn : existingAtt.mobileInAllowed,
            mobileOutAllowed: d.mobile_out_allowed !== undefined ? mobOut : existingAtt.mobileOutAllowed,
            updatedAt: new Date(),
          })
          .where(eq(employeeAttendanceSettings.id, existingAtt.id));
      } else {
        await db.insert(employeeAttendanceSettings).values({
          employeeId,
          attendanceMachineId: mId,
          webInAllowed: webIn,
          webOutAllowed: webOut,
          mobileInAllowed: mobIn,
          mobileOutAllowed: mobOut,
        });
      }
    } catch (attErr) {
      await recordWarning('Attendance Settings', attErr);
    }
  }

  // 3. Address & City (Current & Permanent)
  const currentAddressStr = String(
    d.address || d.addresses || d.current_address || d.street_address || d.address_line_1 || ''
  ).trim();
  const permAddressStr = String(d.permanent_address || '').trim();
  const inferCityFromText = (txt: string): string => {
    const m = txt.match(/\b(Karachi|Lahore|Islamabad|Rawalpindi|Faisalabad|Multan|Peshawar|Quetta|Sialkot|Gujranwala|Hyderabad|Sheikhupura|Gujrat|Sargodha|Bahawalpur|Sukkur|Mardan|Abbottabad)\b/i);
    return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : '';
  };
  const cityRaw = String(d.city || '').trim() || inferCityFromText(currentAddressStr || permAddressStr);
  const cityStr = trunc(cityRaw, 100);
  const provRaw =
    String(d.province || '').trim() ||
    (/karachi|hyderabad|sukkur/i.test(cityStr)
      ? 'Sindh'
      : /lahore|rawalpindi|faisalabad|multan|gujranwala|sialkot|sheikhupura|gujrat|sargodha|bahawalpur/i.test(cityStr)
      ? 'Punjab'
      : /peshawar|mardan|abbottabad|swat/i.test(cityStr)
      ? 'Khyber Pakhtunkhwa'
      : /quetta/i.test(cityStr)
      ? 'Balochistan'
      : /islamabad/i.test(cityStr)
      ? 'Islamabad Capital Territory'
      : 'Punjab');
  const provStr = trunc(provRaw, 100);
  const postalCodeStr = d.postal_code && String(d.postal_code).trim() ? trunc(d.postal_code, 20) : null;

  if (currentAddressStr || cityStr) {
    try {
      const [existingAddr] = await db
        .select()
        .from(employeeAddresses)
        .where(and(eq(employeeAddresses.employeeId, employeeId), eq(employeeAddresses.isCurrent, true)))
        .limit(1);

      if (existingAddr) {
        await db
          .update(employeeAddresses)
          .set({
            addressLine1: currentAddressStr || existingAddr.addressLine1,
            city: cityStr || existingAddr.city,
            province: provStr || existingAddr.province,
            postalCode: postalCodeStr !== null ? postalCodeStr : existingAddr.postalCode,
          })
          .where(eq(employeeAddresses.id, existingAddr.id));
      } else {
        await db.insert(employeeAddresses).values({
          employeeId,
          addressType: 'Current',
          addressLine1: currentAddressStr || cityStr || 'Not Provided',
          city: cityStr || 'Not Specified',
          province: provStr || 'Punjab',
          country: 'Pakistan',
          postalCode: postalCodeStr,
          effectiveFrom: safeJoiningDate,
          isCurrent: true,
        });
      }
    } catch (addrErr) {
      await recordWarning('Current Address', addrErr);
    }
  }

  // Permanent Address
  if (permAddressStr) {
    try {
      const [existingPerm] = await db
        .select()
        .from(employeeAddresses)
        .where(and(eq(employeeAddresses.employeeId, employeeId), eq(employeeAddresses.addressType, 'Permanent')))
        .limit(1);

      if (existingPerm) {
        await db
          .update(employeeAddresses)
          .set({
            addressLine1: permAddressStr,
            city: cityStr || existingPerm.city,
            province: provStr || existingPerm.province,
            postalCode: postalCodeStr !== null ? postalCodeStr : existingPerm.postalCode,
          })
          .where(eq(employeeAddresses.id, existingPerm.id));
      } else {
        await db.insert(employeeAddresses).values({
          employeeId,
          addressType: 'Permanent',
          addressLine1: permAddressStr,
          city: cityStr || 'Not Specified',
          province: provStr || 'Punjab',
          country: 'Pakistan',
          postalCode: postalCodeStr,
          effectiveFrom: safeJoiningDate,
          isCurrent: false,
        });
      }
    } catch (permErr) {
      await recordWarning('Permanent Address', permErr);
    }
  }

  // 4. Emergency Contact
  if (d.emergency_contact_name || d.emergency_contact_mobile) {
    try {
      const [existingEmg] = await db
        .select()
        .from(employeeEmergencyContacts)
        .where(and(eq(employeeEmergencyContacts.employeeId, employeeId), eq(employeeEmergencyContacts.isPrimary, true)))
        .limit(1);

      if (existingEmg) {
        await db
          .update(employeeEmergencyContacts)
          .set({
            contactName: d.emergency_contact_name ? trunc(d.emergency_contact_name, 150) : existingEmg.contactName,
            relationship: d.emergency_contact_relationship ? trunc(d.emergency_contact_relationship, 50) : existingEmg.relationship,
            mobile: d.emergency_contact_mobile ? trunc(d.emergency_contact_mobile, 50) : existingEmg.mobile,
            address: d.emergency_contact_address ? String(d.emergency_contact_address).trim() : existingEmg.address,
          })
          .where(eq(employeeEmergencyContacts.id, existingEmg.id));
      } else {
        await db.insert(employeeEmergencyContacts).values({
          employeeId,
          contactName: d.emergency_contact_name ? trunc(d.emergency_contact_name, 150) : 'Emergency Contact',
          relationship: d.emergency_contact_relationship ? trunc(d.emergency_contact_relationship, 50) : 'Next of Kin',
          mobile: d.emergency_contact_mobile ? trunc(d.emergency_contact_mobile, 50) : trunc(mobileNumber, 50),
          address: d.emergency_contact_address ? String(d.emergency_contact_address).trim() : null,
          priority: 1,
          isPrimary: true,
          status: 'ACTIVE',
        });
      }
    } catch (emgErr) {
      await recordWarning('Emergency Contact', emgErr);
    }
  }

  // 5. Bank Account & Salary Payment Method
  const bankNameInput = d.bank_name || d.bank_details || d.bank_detail || d.bank;
  const branchNameInput = d.branch_name || d.bank_branch;
  const branchCodeInput = d.branch_code;
  const accNumInput = d.account_number || d.bank_account || d.account_no || d.acc_no || d.acc_number;
  const ibanInput = d.iban;
  const accTitleInput = d.account_title || d.account_name || fullName;

  const hasAnyBankData = Boolean(
    String(bankNameInput || '').trim() ||
    String(ibanInput || '').trim() ||
    String(accNumInput || '').trim() ||
    String(branchNameInput || '').trim()
  );

  if (hasAnyBankData) {
    try {
      const [existingBank] = await db
        .select()
        .from(employeeBankAccounts)
        .where(and(eq(employeeBankAccounts.employeeId, employeeId), eq(employeeBankAccounts.isPrimary, true)))
        .limit(1);

      const cleanIban = ibanInput ? trunc(String(ibanInput).replace(/\s+/g, '').toUpperCase(), 50) : null;
      const accNum = accNumInput
        ? trunc(accNumInput, 50)
        : cleanIban
        ? trunc(cleanIban, 50)
        : '0000000000';

      const resolvedBankName = bankNameInput
        ? trunc(bankNameInput, 150)
        : cleanIban
        ? 'Commercial Bank (IBAN)'
        : 'Commercial Bank';

      if (existingBank) {
        await db
          .update(employeeBankAccounts)
          .set({
            bankName: bankNameInput ? trunc(bankNameInput, 150) : existingBank.bankName,
            branchName: branchNameInput !== undefined && String(branchNameInput).trim() ? trunc(branchNameInput, 150) : existingBank.branchName,
            branchCode: branchCodeInput !== undefined && String(branchCodeInput).trim() ? trunc(branchCodeInput, 30) : existingBank.branchCode,
            accountTitle: accTitleInput ? trunc(accTitleInput, 200) : existingBank.accountTitle,
            accountNumber: accNumInput ? accNum : existingBank.accountNumber,
            iban: cleanIban || existingBank.iban,
            paymentMethod: trunc(normPaymentMethod, 30),
          })
          .where(eq(employeeBankAccounts.id, existingBank.id));
      } else {
        await db.insert(employeeBankAccounts).values({
          employeeId,
          bankName: resolvedBankName,
          branchName: branchNameInput && String(branchNameInput).trim() ? trunc(branchNameInput, 150) : null,
          branchCode: branchCodeInput && String(branchCodeInput).trim() ? trunc(branchCodeInput, 30) : null,
          accountTitle: trunc(accTitleInput || fullName, 200),
          accountNumber: accNum,
          iban: cleanIban,
          paymentMethod: trunc(normPaymentMethod, 30),
          accountType: 'Salary',
          isPrimary: true,
          effectiveFrom: safeJoiningDate,
          status: 'ACTIVE',
        });
      }
    } catch (bankErr) {
      await recordWarning('Bank Account', bankErr);
    }
  }

  // 6. EOBI Registration
  if (d.eobi_number) {
    try {
      const [existingEobi] = await db
        .select()
        .from(employeeEobi)
        .where(eq(employeeEobi.employeeId, employeeId))
        .limit(1);

      if (existingEobi) {
        await db
          .update(employeeEobi)
          .set({
            eobiRegistrationNumber: trunc(d.eobi_number, 60),
          })
          .where(eq(employeeEobi.id, existingEobi.id));
      } else {
        await db.insert(employeeEobi).values({
          employeeId,
          eobiRegistrationNumber: trunc(d.eobi_number, 60),
          eobiStatus: 'Registered',
          effectiveFrom: safeJoiningDate,
        });
      }
    } catch (eobiErr) {
      await recordWarning('EOBI Registration', eobiErr);
    }
  }

  // 7. Tax Information (NTN)
  const rawNtn = d.ntn || d.tax_number || d.ntn_number;
  if (rawNtn && String(rawNtn).trim()) {
    try {
      const ntnVal = trunc(rawNtn, 50);
      const [existingTax] = await db
        .select()
        .from(employeeTaxInformation)
        .where(eq(employeeTaxInformation.employeeId, employeeId))
        .limit(1);

      if (existingTax) {
        await db
          .update(employeeTaxInformation)
          .set({
            ntn: ntnVal,
            taxStatus: d.tax_status || existingTax.taxStatus,
          })
          .where(eq(employeeTaxInformation.id, existingTax.id));
      } else {
        await db.insert(employeeTaxInformation).values({
          employeeId,
          ntn: ntnVal,
          taxStatus: d.tax_status || 'Filer',
          taxProfile: 'Salaried Individual',
          effectiveFrom: safeJoiningDate,
        });
      }
    } catch (taxErr) {
      await recordWarning('Tax Information / NTN', taxErr);
    }
  }

  // 8. PESSI Registration
  const rawPessi = d.pessi_number || d.social_security_number;
  if (rawPessi && String(rawPessi).trim()) {
    try {
      const pessiVal = trunc(rawPessi, 60);
      const [existingPessi] = await db
        .select()
        .from(employeePessi)
        .where(eq(employeePessi.employeeId, employeeId))
        .limit(1);

      if (existingPessi) {
        await db
          .update(employeePessi)
          .set({
            pessiRegistrationNumber: pessiVal,
            status: d.pessi_status || existingPessi.status,
          })
          .where(eq(employeePessi.id, existingPessi.id));
      } else {
        await db.insert(employeePessi).values({
          employeeId,
          pessiRegistrationNumber: pessiVal,
          status: d.pessi_status || 'Active',
          effectiveFrom: safeJoiningDate,
        });
      }
    } catch (pessiErr) {
      await recordWarning('PESSI Registration', pessiErr);
    }
  }
}

export async function processImportBatch(params: {
  importType: BulkImportType;
  importMode: ImportMode;
  companyId?: string | null;
  fileName: string;
  fileSize?: number;
  templateVersion: string;
  columnMappings: any;
  validRows: ValidationRowResult[];
  userId?: string | null;
  userEmail?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const {
    importType,
    importMode,
    companyId,
    fileName,
    fileSize = 0,
    templateVersion,
    columnMappings,
    validRows,
    userId,
    ipAddress,
    userAgent,
  } = params;

  const safeValidRows = Array.isArray(validRows) ? validRows : [];

  // Verify userId validity against database to avoid foreign key failures on created_by / updated_by
  let validUserId: string | null = null;
  if (userId) {
    try {
      const [foundUser] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
      if (foundUser) validUserId = foundUser.id;
    } catch {
      validUserId = null;
    }
  }

  // 1. Generate unique batch number: BATCH-YYYYMMDD-XXXX
  const todayStr = safeToIsoString(new Date())?.slice(0, 10).replace(/-/g, '') || '20260101';
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const batchNumber = `BATCH-${todayStr}-${randomSuffix}`;

  // 2. Insert Batch record
  const [batch] = await db
    .insert(bulkImportBatches)
    .values({
      batchNumber,
      companyId: sanitizeUuid(companyId),
      importType,
      templateVersion,
      fileName,
      fileSize,
      importMode,
      status: 'IMPORTING',
      totalRows: safeValidRows.length,
      startedAt: new Date(),
      uploadedBy: validUserId,
      columnMapping: columnMappings,
      canRollback: true,
    })
    .returning();

  let importedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const collectedRowErrors: Array<{ rowNumber: number; message: string }> = [];

  // 3. Pre-fetch reference IDs safely and selectively
  const norm = String(importType || '').trim().toLowerCase();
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

  let allCompanies: { id: string; code: string; name?: string }[] = [];
  let allLocations: { id: string; code: string; name?: string }[] = [];
  let allDepartments: { id: string; code: string; name?: string }[] = [];
  let allDesignations: { id: string; code: string; name?: string }[] = [];
  let allGrades: { id: string; code: string; name?: string }[] = [];
  let allShifts: {
    id: string;
    code: string;
    name?: string;
    weeklyOffDays?: any;
    workingMinutes?: number | null;
    overtimeRule?: string | null;
  }[] = [];
  let allEmployees: {
    id: string;
    employeeId: string;
    fullName?: string | null;
    reportingToEmployeeId?: string | null;
    companyId?: string | null;
    locationId?: string | null;
    departmentId?: string | null;
    sectionId?: string | null;
    shiftId?: string | null;
    gradeId?: string | null;
    gender?: string | null;
    employeeCategoryId?: string | null;
    employmentTypeId?: string | null;
    salaryPaymentMethod?: string | null;
  }[] = [];
  let allLeaveTypes: { id: string; code: string; name?: string; companyId?: string | null }[] = [];
  let allLeaveYears: {
    id: string;
    name: string;
    yearCode?: string | null;
    companyId?: string | null;
    status?: string | null;
    isCurrent?: boolean | null;
    startDate: string;
    endDate: string;
  }[] = [];
  let allCostCentres: { id: string; code: string; name?: string }[] = [];
  let allCategories: { id: string; code: string; name?: string }[] = [];
  let allSections: { id: string; code: string; name?: string; departmentId?: string }[] = [];
  let allPositions: { id: string; code: string; title?: string }[] = [];
  let allStructures: { id: string; code: string; name?: string; companyId?: string | null }[] = [];

  try {
    allCompanies = await db
      .select({
        id: companies.id,
        code: companies.companyCode,
        name: companies.companyName,
        legalName: companies.legalName,
      })
      .from(companies);
  } catch {
    allCompanies = [];
  }

  if (!isDesignations) {
    if (isEmployees || isAttendance || norm.includes('location')) {
      try {
        allLocations = await db.select({ id: locations.id, code: locations.locationCode, name: locations.locationName }).from(locations);
      } catch {
        allLocations = [];
      }
    }

    if (isEmployees || isDepartment || norm.includes('position')) {
      try {
        allDepartments = await db.select({ id: departments.id, code: departments.departmentCode, name: departments.departmentName }).from(departments);
      } catch {
        allDepartments = [];
      }
    }

    if (isEmployees || isDesignations || norm.includes('position')) {
      try {
        allDesignations = await db.select({ id: designations.id, code: designations.designationCode, name: designations.designationName }).from(designations);
      } catch {
        allDesignations = [];
      }
    }

    if (isEmployees || isGrade || norm.includes('position') || norm.includes('structure')) {
      try {
        allGrades = await db.select({ id: grades.id, code: grades.gradeCode, name: grades.gradeName }).from(grades);
      } catch {
        allGrades = [];
      }
    }

    if (isEmployees || isShift || isAttendance) {
      try {
        allShifts = await db
          .select({
            id: shifts.id,
            code: shifts.shiftCode,
            name: shifts.shiftName,
            weeklyOffDays: shifts.weeklyOffDays,
            workingMinutes: shifts.workingMinutes,
            overtimeRule: shifts.overtimeRule,
          })
          .from(shifts);
      } catch {
        allShifts = [];
      }
    }

    if (isEmployees || isAttendance || isLeaveRelated || isPayrollCompensation || isLoans) {
      try {
        allEmployees = await db
          .select({
            id: employees.id,
            employeeId: employees.employeeId,
            fullName: employees.fullName,
            reportingToEmployeeId: employees.reportingToEmployeeId,
            companyId: employees.companyId,
            locationId: employees.locationId,
            departmentId: employees.departmentId,
            sectionId: employees.sectionId,
            shiftId: employees.shiftId,
            gradeId: employees.gradeId,
            gender: employees.gender,
            employeeCategoryId: employees.employeeCategoryId,
            employmentTypeId: employees.employmentTypeId,
            salaryPaymentMethod: employees.salaryPaymentMethod,
          })
          .from(employees);
      } catch (empErr: any) {
        console.error('[BulkImport] Extended employee lookup failed, retrying minimal columns:', empErr?.message || empErr);
        try {
          allEmployees = await db
            .select({
              id: employees.id,
              employeeId: employees.employeeId,
              fullName: employees.fullName,
              companyId: employees.companyId,
              locationId: employees.locationId,
              departmentId: employees.departmentId,
              shiftId: employees.shiftId,
            })
            .from(employees);
        } catch (fallbackErr: any) {
          console.error('[BulkImport] Minimal employee lookup failed:', fallbackErr?.message || fallbackErr);
          allEmployees = [];
        }
      }
    }

    if (isLeaveRelated) {
      try {
        allLeaveTypes = await db
          .select({ id: leaveTypes.id, code: leaveTypes.leaveCode, name: leaveTypes.leaveName, companyId: leaveTypes.companyId })
          .from(leaveTypes);
      } catch (ltErr: any) {
        console.error('[BulkImport] Failed to load leave types:', ltErr?.message || ltErr);
        allLeaveTypes = [];
      }

      try {
        allLeaveYears = await db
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
      } catch (lyErr: any) {
        console.error('[BulkImport] Failed to load leave years:', lyErr?.message || lyErr);
        allLeaveYears = [];
      }
    }

    if (isEmployees || isCostCentre) {
      try {
        allCostCentres = await db.select({ id: costCentres.id, code: costCentres.costCentreCode, name: costCentres.costCentreName }).from(costCentres);
      } catch {
        allCostCentres = [];
      }
    }

    if (isEmployees || norm.includes('categor')) {
      try {
        allCategories = await db.select({ id: employeeCategories.id, code: employeeCategories.categoryCode, name: employeeCategories.categoryName }).from(employeeCategories);
      } catch {
        allCategories = [];
      }
    }

    if (isDepartment || norm.includes('section')) {
      try {
        allSections = await db.select({ id: sections.id, code: sections.sectionCode, name: sections.sectionName, departmentId: sections.departmentId }).from(sections);
      } catch {
        allSections = [];
      }
    }

    if (norm.includes('position')) {
      try {
        allPositions = await db.select({ id: jobPositions.id, code: jobPositions.positionCode, title: jobPositions.positionTitle }).from(jobPositions);
      } catch {
        allPositions = [];
      }
    }

    if (isPayrollCompensation || norm.includes('structure')) {
      try {
        allStructures = await db
          .select({
            id: salaryStructures.id,
            code: salaryStructures.structureCode,
            name: salaryStructures.structureName,
            companyId: salaryStructures.companyId,
          })
          .from(salaryStructures);
      } catch {
        allStructures = [];
      }
    }
  }

  // Resilient Company Lookups (supporting Code, Name, Legal Name, Token, & Fuzzy Matching)
  const findCompany = (rawVal: any) => {
    if (!rawVal) return null;
    const str = String(rawVal).trim();
    if (!str) return null;
    const upper = str.toUpperCase();
    const token = normalizeCompanyToken(str);

    // 1. Exact ID
    const byId = allCompanies.find((c: any) => c.id === str);
    if (byId) return byId;

    // 2. Exact Code
    const byCode = allCompanies.find((c: any) => c.code && String(c.code).toUpperCase().trim() === upper);
    if (byCode) return byCode;

    // 3. Exact Name or LegalName
    const byName = allCompanies.find(
      (c: any) =>
        (c.name && String(c.name).toUpperCase().trim() === upper) ||
        (c.legalName && String(c.legalName).toUpperCase().trim() === upper)
    );
    if (byName) return byName;

    // 4. Token match
    const byToken = allCompanies.find((c: any) => {
      const cCodeTok = normalizeCompanyToken(c.code);
      const cNameTok = normalizeCompanyToken(c.name);
      const cLegTok = normalizeCompanyToken(c.legalName);
      return (
        token === cCodeTok ||
        token === cNameTok ||
        token === cLegTok ||
        (token.length >= 3 && (cNameTok.includes(token) || token.includes(cNameTok)))
      );
    });
    if (byToken) return byToken;

    // 5. Keyword heuristic for group entities
    if (upper.includes('NEXTIC') || upper.includes('NEXTTIC') || upper.startsWith('NEX')) {
      return allCompanies.find((c: any) => String(c.code).toUpperCase() === 'NEX');
    }
    if (upper.includes('GIFTO') || upper.startsWith('GPI')) {
      return allCompanies.find((c: any) => String(c.code).toUpperCase() === 'GPI');
    }
    if (upper.includes('CONTINENTAL') || upper.startsWith('CPI')) {
      return allCompanies.find((c: any) => String(c.code).toUpperCase() === 'CPI');
    }

    return null;
  };

  // Maps supporting Code, Name, Legal Name, and Token
  const compMap = new Map<string, string>();
  allCompanies.forEach((c) => {
    if (c.code) compMap.set(c.code.toUpperCase().trim(), c.id);
    if (c.name) compMap.set(c.name.toUpperCase().trim(), c.id);
    if (c.legalName) compMap.set(c.legalName.toUpperCase().trim(), c.id);
  });

  const locMap = new Map<string, string>();
  allLocations.forEach((l) => {
    if (l.code) locMap.set(l.code.toUpperCase().trim(), l.id);
    if (l.name) locMap.set(l.name.toUpperCase().trim(), l.id);
  });

  const deptMap = new Map<string, string>();
  allDepartments.forEach((d) => {
    if (d.code) deptMap.set(d.code.toUpperCase().trim(), d.id);
    if (d.name) deptMap.set(d.name.toUpperCase().trim(), d.id);
  });

  const desMap = new Map<string, string>();
  allDesignations.forEach((d) => {
    if (d.code) desMap.set(d.code.toUpperCase().trim(), d.id);
    if (d.name) desMap.set(d.name.toUpperCase().trim(), d.id);
  });

  const grdMap = new Map<string, string>();
  allGrades.forEach((g) => {
    if (g.code) grdMap.set(g.code.toUpperCase().trim(), g.id);
    if (g.name) grdMap.set(g.name.toUpperCase().trim(), g.id);
  });

  const shfMap = new Map<string, string>();
  const shfObjMap = new Map<string, any>();
  allShifts.forEach((s) => {
    if (s.code) {
      const codeKey = s.code.toUpperCase().trim();
      shfMap.set(codeKey, s.id);
      shfObjMap.set(codeKey, s);
    }
    if (s.name) {
      const nameKey = s.name.toUpperCase().trim();
      shfMap.set(nameKey, s.id);
      shfObjMap.set(nameKey, s);
      const cleanKey = s.name.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim().toUpperCase();
      if (cleanKey && cleanKey !== nameKey) {
        shfMap.set(cleanKey, s.id);
        shfObjMap.set(cleanKey, s);
      }
    }
  });

  const empMap = new Map(allEmployees.map((e) => [e.employeeId.toUpperCase().trim(), e.id]));
  const empObjMap = new Map(allEmployees.map((e) => [e.employeeId.toUpperCase().trim(), e]));
  const empByNameMap = new Map<string, string[]>();
  allEmployees.forEach((e) => {
    const nameKey = String(e.fullName || '').trim().toLowerCase();
    if (nameKey) {
      const list = empByNameMap.get(nameKey) || [];
      list.push(e.id);
      empByNameMap.set(nameKey, list);
    }
  });

  const findEmpFlexibly = (codeStr: string, _compId?: string): { id: string; emp: any } | null => {
    if (!codeStr) return null;
    const clean = codeStr.toUpperCase().trim();
    if (empMap.has(clean)) {
      return { id: empMap.get(clean)!, emp: empObjMap.get(clean) };
    }
    const digits = (clean.match(/\d+/) || [''])[0];
    const digitsNoZero = digits.replace(/^0+/, '');
    const cleanStripped = clean.replace(/^[A-Z]+-?/i, '');

    for (const [code, id] of empMap.entries()) {
      const emp = empObjMap.get(code);
      const strippedCode = code.replace(/^[A-Z]+-?/i, '');
      if (cleanStripped && cleanStripped === strippedCode) {
        return { id, emp };
      }
      if (digits && code.includes(digits)) {
        const codeDigits = (code.match(/\d+/) || [''])[0];
        if (codeDigits === digits || (digitsNoZero && codeDigits.replace(/^0+/, '') === digitsNoZero)) {
          return { id, emp };
        }
      }
    }
    return null;
  };

  const resolveManagerUuid = (rawRef: unknown, selfEmpUuid?: string | null): string | null => {
    if (!rawRef) return null;
    const mgrRaw = String(rawRef).trim();
    if (!mgrRaw) return null;

    let mgrCode = mgrRaw.toUpperCase();
    const parenMatch = mgrRaw.match(/\(([A-Za-z]{1,6}-?\d+[A-Za-z0-9-]*)\)/);
    const prefixMatch = mgrRaw.match(/^([A-Za-z]{1,6}-\d+[A-Za-z0-9-]*)\s*[-–—|]/);
    if (parenMatch) mgrCode = parenMatch[1].toUpperCase().trim();
    else if (prefixMatch) mgrCode = prefixMatch[1].toUpperCase().trim();

    let resolved: string | null = empMap.get(mgrCode) || null;
    if (!resolved) {
      const flex = findEmpFlexibly(mgrCode);
      if (flex) resolved = flex.id;
    }
    if (!resolved) {
      const nameMatches = empByNameMap.get(mgrRaw.toLowerCase()) || [];
      if (nameMatches.length === 1) resolved = nameMatches[0];
    }

    if (resolved && selfEmpUuid && resolved === selfEmpUuid) return null;
    return resolved;
  };

  const registerEmpInMemory = (empCode: string, uuid: string, fullName: string) => {
    empMap.set(empCode, uuid);
    const nameKey = String(fullName || '').trim().toLowerCase();
    if (nameKey) {
      const list = empByNameMap.get(nameKey) || [];
      if (!list.includes(uuid)) {
        list.push(uuid);
        empByNameMap.set(nameKey, list);
      }
    }
  };

  // Tracks same-batch manager references where manager row appears later in the file
  const pendingManagerLinks: Array<{ employeeUuid: string; managerRef: string }> = [];

  const ltMap = new Map<string, string>();
  allLeaveTypes.forEach((lt) => {
    if (lt.code) ltMap.set(lt.code.toUpperCase().trim(), lt.id);
    if (lt.name) ltMap.set(lt.name.toUpperCase().trim(), lt.id);
  });

  const ccMap = new Map<string, string>();
  allCostCentres.forEach((cc) => {
    if (cc.code) ccMap.set(cc.code.toUpperCase().trim(), cc.id);
    if (cc.name) ccMap.set(cc.name.toUpperCase().trim(), cc.id);
  });

  const catMap = new Map<string, string>();
  allCategories.forEach((c) => {
    if (c.code) catMap.set(c.code.toUpperCase().trim(), c.id);
    if (c.name) catMap.set(c.name.toUpperCase().trim(), c.id);
  });

  const secMap = new Map<string, string>();
  allSections.forEach((s) => {
    if (s.code) secMap.set(s.code.toUpperCase().trim(), s.id);
    if (s.name) secMap.set(s.name.toUpperCase().trim(), s.id);
  });

  const posMap = new Map<string, string>();
  allPositions.forEach((p) => {
    if (p.code) posMap.set(p.code.toUpperCase().trim(), p.id);
    if (p.title) posMap.set(p.title.toUpperCase().trim(), p.id);
  });

  const strMap = new Map<string, string>();
  allStructures.forEach((st) => {
    if (st.code) strMap.set(st.code.toUpperCase().trim(), st.id);
    if (st.name) strMap.set(st.name.toUpperCase().trim(), st.id);
  });

  const resolveSalaryStructureId = (rawStruct: string, targetCompId?: string | null): string | null => {
    const key = String(rawStruct || '').toUpperCase().trim();
    if (!key) return null;
    const candidates = allStructures.filter(
      (st) =>
        (st.code && st.code.toUpperCase().trim() === key) ||
        (st.name && st.name.toUpperCase().trim() === key)
    );
    if (candidates.length === 0) {
      throw new Error(`Salary Structure "${rawStruct}" not found in Salary Structures master.`);
    }
    if (targetCompId) {
      const exactComp = candidates.find((st) => st.companyId === targetCompId);
      if (exactComp) return exactComp.id;
    }
    const shared = candidates.find((st) => !st.companyId);
    if (shared) return shared.id;

    if (candidates.length === 1) {
      return candidates[0].id;
    }

    throw new Error(
      `Salary Structure "${rawStruct}" belongs to a different company and is not shared with this employee's company.`
    );
  };

  // Default fallback entities
  const sanitizedCompanyId = sanitizeUuid(companyId);
  let defaultCompanyId = sanitizedCompanyId || allCompanies[0]?.id;
  if (!defaultCompanyId) {
    try {
      const [firstC] = await db.select({ id: companies.id }).from(companies).limit(1);
      if (firstC) defaultCompanyId = firstC.id;
    } catch {}
  }

  let defaultLocationId = allLocations[0]?.id;
  if (!defaultLocationId) {
    try {
      const [firstL] = await db.select({ id: locations.id }).from(locations).limit(1);
      if (firstL) defaultLocationId = firstL.id;
    } catch {}
  }

  // Loan opening balances lookups
  const fyMap = new Map<string, string>();
  const loanTypeMap = new Map<string, string>();
  const existingLoanMap = new Map<string, any>();

  if (importType === 'LOAN_OPENING_BALANCES') {
    try {
      const allFys = await db.select().from(fiscalYears);
      allFys.forEach((f) => {
        if (f.fiscalYearCode) fyMap.set(f.fiscalYearCode.toUpperCase().trim(), f.id);
        if (f.fiscalYearName) fyMap.set(f.fiscalYearName.toUpperCase().trim(), f.id);
      });
      const allLt = await db.select().from(loanTypes);
      allLt.forEach((lt) => {
        if (lt.typeCode) loanTypeMap.set(lt.typeCode.toUpperCase().trim(), lt.id);
        if (lt.typeName) loanTypeMap.set(lt.typeName.toUpperCase().trim(), lt.id);
      });
      const allLoans = await db.select().from(employeeLoans);
      allLoans.forEach((l) => {
        if (l.loanNumber) existingLoanMap.set(l.loanNumber.toUpperCase().trim(), l);
      });
    } catch (e) {
      console.warn('Error loading loan opening balance lookups:', e);
    }
  }

  // 4. Process Rows through module-specific logic
  for (const row of safeValidRows) {
    if (row.status === 'INVALID' || (Array.isArray(row.errors) && row.errors.length > 0)) {
      failedCount++;
      const errMessage = Array.isArray(row.errors) ? row.errors.map((e) => e.message).join('; ') : 'Invalid row data';
      collectedRowErrors.push({ rowNumber: row.rowNumber, message: errMessage });
      await db.insert(bulkImportErrors).values({
        batchId: batch.id,
        rowNumber: row.rowNumber,
        severity: 'ERROR',
        message: errMessage,
      });
      continue;
    }

    try {
      const d = row.data || (row as any).mappedData || (row as any).rawData || {};

      // ----------------------------------------------------
      // MODULE: EMPLOYEE MASTER
      // ----------------------------------------------------
      if (importType === 'EMPLOYEE_MASTER') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const existingEmpId = empMap.get(empCode);

        const fullName =
          d.full_name?.trim() ||
          `${d.first_name || ''} ${d.last_name || ''}`.trim() ||
          empCode;

        let normPaymentMethod = 'ONLINE_TRANSFER';
        if (/cash/i.test(String(d.salary_payment_method || ''))) {
          normPaymentMethod = 'CASH';
        } else if (/cheque|check/i.test(String(d.salary_payment_method || ''))) {
          normPaymentMethod = 'CROSS_CHEQUE';
        } else if (d.salary_payment_method) {
          normPaymentMethod = 'ONLINE_TRANSFER';
        } else if (!d.bank_name && !d.iban && !d.account_number) {
          normPaymentMethod = 'CASH';
        }

        const logSubWarning = async (msg: string) => {
          await db.insert(bulkImportErrors).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            severity: 'WARNING',
            message: msg,
          });
        };

        const rawMgrRef = d.reporting_manager_emp_id || d.reporting_to_employee_id || d.reporting_manager;

        if (existingEmpId && importMode === 'INSERT_ONLY') {
          // Synchronize secondary sub-records (CNIC, addresses, bank details, emergency contacts)
          await syncEmployeeSubRecords({
            employeeId: existingEmpId,
            fullName,
            mobileNumber: d.mobile_number,
            joiningDate: d.joining_date,
            d,
            normPaymentMethod,
            onWarning: logSubWarning,
          });

          // Backfill reporting manager if currently unassigned
          const existingEmpObj = empObjMap.get(empCode);
          if (rawMgrRef && !existingEmpObj?.reportingToEmployeeId) {
            const backfilledMgrId = resolveManagerUuid(rawMgrRef, existingEmpId);
            if (backfilledMgrId) {
              await db
                .update(employees)
                .set({ reportingToEmployeeId: backfilledMgrId, updatedAt: new Date(), updatedBy: validUserId })
                .where(eq(employees.id, existingEmpId));
              await db
                .update(employeeAssignments)
                .set({ reportingToEmployeeId: backfilledMgrId })
                .where(and(eq(employeeAssignments.employeeId, existingEmpId), eq(employeeAssignments.isCurrent, true)));
            } else {
              pendingManagerLinks.push({ employeeUuid: existingEmpId, managerRef: String(rawMgrRef) });
            }
          }

          registerEmpInMemory(empCode, existingEmpId, fullName);
          skippedCount++;
          continue;
        }

        const targetCompanyId = findCompany(d.company_code)?.id || (existingEmpId ? empObjMap.get(empCode)?.companyId : null) || defaultCompanyId;
        const targetLocId = locMap.get(String(d.location_code || '').toUpperCase()) || allLocations[0]?.id;
        const targetDeptId = deptMap.get(String(d.department_code || '').toUpperCase()) || allDepartments[0]?.id;
        const targetDesId = desMap.get(String(d.designation_code || '').toUpperCase()) || allDesignations[0]?.id;
        const targetGradeId = d.grade_code ? grdMap.get(String(d.grade_code).toUpperCase()) : null;
        const targetShiftId = d.shift_code ? shfMap.get(String(d.shift_code).toUpperCase()) : null;
        const targetManagerId = resolveManagerUuid(rawMgrRef, existingEmpId || null);

        if (existingEmpId && (importMode === 'UPSERT' || importMode === 'UPDATE_ONLY')) {
          // Update core employee
          const [updatedEmp] = await db
            .update(employees)
            .set({
              firstName: d.first_name,
              lastName: d.last_name,
              fullName,
              fatherName: d.father_name,
              gender: d.gender,
              dateOfBirth: d.date_of_birth,
              bloodGroup: d.blood_group || null,
              religion: d.religion || null,
              maritalStatus: d.marital_status || 'Single',
              nationality: d.nationality || 'Pakistani',
              mobileNumber: d.mobile_number,
              officialEmail: d.official_email || null,
              joiningDate: d.joining_date,
              companyId: targetCompanyId,
              locationId: targetLocId,
              departmentId: targetDeptId,
              designationId: targetDesId,
              gradeId: targetGradeId || null,
              shiftId: targetShiftId || null,
              reportingToEmployeeId: rawMgrRef ? targetManagerId : undefined,
              employmentStatus: d.employment_status || 'ACTIVE',
              confirmationStatus: d.confirmation_status || 'PROBATION',
              confirmationDate: d.confirmation_date || null,
              salaryPaymentMethod: normPaymentMethod,
              status: 'ACTIVE',
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(employees.id, existingEmpId))
            .returning();

          if (rawMgrRef && targetManagerId) {
            await db
              .update(employeeAssignments)
              .set({ reportingToEmployeeId: targetManagerId })
              .where(and(eq(employeeAssignments.employeeId, existingEmpId), eq(employeeAssignments.isCurrent, true)));
          } else if (rawMgrRef && !targetManagerId) {
            pendingManagerLinks.push({ employeeUuid: existingEmpId, managerRef: String(rawMgrRef) });
          }

          registerEmpInMemory(empCode, existingEmpId, fullName);

          // Sync secondary tables
          await syncEmployeeSubRecords({
            employeeId: existingEmpId,
            fullName,
            mobileNumber: d.mobile_number,
            joiningDate: d.joining_date,
            d,
            normPaymentMethod,
            onWarning: logSubWarning,
          });

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: existingEmpId,
            tableName: 'employees',
            action: 'UPDATED',
            newData: updatedEmp,
          });
          importedCount++;
        } else if (!existingEmpId && importMode !== 'UPDATE_ONLY') {
          // Insert
          const [newEmp] = await db
            .insert(employees)
            .values({
              employeeId: empCode,
              firstName: d.first_name,
              lastName: d.last_name,
              fullName,
              fatherName: d.father_name,
              gender: d.gender,
              dateOfBirth: d.date_of_birth,
              bloodGroup: d.blood_group || null,
              religion: d.religion || null,
              maritalStatus: d.marital_status || 'Single',
              nationality: d.nationality || 'Pakistani',
              mobileNumber: d.mobile_number,
              officialEmail: d.official_email || null,
              joiningDate: d.joining_date,
              companyId: targetCompanyId,
              locationId: targetLocId,
              departmentId: targetDeptId,
              designationId: targetDesId,
              gradeId: targetGradeId || null,
              shiftId: targetShiftId || null,
              reportingToEmployeeId: targetManagerId || null,
              employmentStatus: d.employment_status || 'ACTIVE',
              confirmationStatus: d.confirmation_status || 'PROBATION',
              confirmationDate: d.confirmation_date || null,
              salaryPaymentMethod: normPaymentMethod,
              status: 'ACTIVE',
              createdBy: validUserId,
            })
            .returning();

          // Create initial assignment record safely
          try {
            await db.insert(employeeAssignments).values({
              employeeId: newEmp.id,
              companyId: targetCompanyId,
              locationId: targetLocId,
              departmentId: targetDeptId,
              designationId: targetDesId,
              gradeId: targetGradeId || null,
              shiftId: targetShiftId || null,
              reportingToEmployeeId: targetManagerId || null,
              effectiveFrom: d.joining_date,
              isCurrent: true,
              assignmentType: 'PERMANENT',
              reason: 'Initial Bulk Upload',
              createdBy: validUserId,
            });
          } catch (assignErr: any) {
            console.warn(
              `[BulkImport] Notice: Could not record initial assignment for employee ${empCode}:`,
              assignErr?.cause?.message || assignErr?.message
            );
          }

          // Queue same-batch reporting manager resolution if manager row appears later in file
          if (rawMgrRef && !targetManagerId) {
            pendingManagerLinks.push({ employeeUuid: newEmp.id, managerRef: String(rawMgrRef) });
          }

          // Sync secondary tables
          await syncEmployeeSubRecords({
            employeeId: newEmp.id,
            fullName,
            mobileNumber: d.mobile_number,
            joiningDate: d.joining_date,
            d,
            normPaymentMethod,
            onWarning: logSubWarning,
          });

          // Update memory cache (both code and fullName for downstream rows)
          registerEmpInMemory(empCode, newEmp.id, fullName);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: newEmp.id,
            tableName: 'employees',
            action: 'INSERTED',
            newData: newEmp,
          });
          importedCount++;
        } else {
          skippedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: ATTENDANCE PUNCHES
      // ----------------------------------------------------
      else if (importType === 'ATTENDANCE_PUNCHES') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const empId = empMap.get(empCode);
        if (!empId) {
          throw new Error(`Employee ${empCode} not found in system.`);
        }

        const pDate = normalizeDateStr(d.punch_date);
        const pTimeStr = extractTimeString(d.punch_time) || '00:00:00';
        const punchDateTime = safeToTimestampDate(d.punch_time, pDate) || (pDate ? new Date(`${pDate}T${pTimeStr}`) : new Date());

        const [newPunch] = await db
          .insert(attendancePunches)
          .values({
            companyId: empObjMap.get(empCode)?.companyId || null,
            employeeId: empId,
            punchDate: pDate,
            punchTime: punchDateTime,
            punchType: d.punch_type || 'CHECK_IN',
            punchSource: d.punch_source || 'BULK_IMPORT',
            deviceEmployeeReference: d.device_reference || null,
            rawReference: `Batch: ${batch.batchNumber} | Row: ${row.rowNumber}`,
            verifiedBy: validUserId,
          })
          .returning();

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: newPunch.id,
          tableName: 'attendance_punches',
          action: 'INSERTED',
          newData: newPunch,
        });
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: ATTENDANCE TRANSACTIONS (DAILY ATTENDANCE TIMECARDS)
      // ----------------------------------------------------
      else if (importType === 'ATTENDANCE_TRANSACTIONS') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const emp = empObjMap.get(empCode);
        if (!emp) {
          throw new Error(`Employee "${empCode}" not found in system.`);
        }

        const inDate = normalizeDateStr(d.attendance_date || d.in_date || d.date);
        if (!inDate) {
          throw new Error(`Check-In date is required for employee ${empCode}.`);
        }
        const outDate = d.out_date ? normalizeDateStr(d.out_date) : inDate;

        const inTimeStr = extractTimeString(d.in_time);
        const outTimeStr = extractTimeString(d.out_time);
        const rawStatus = String(d.attendance_status || 'PRESENT').toUpperCase().trim();
        const lateMins = Number(d.late_minutes || 0);
        const earlyExitMins = Number(d.early_exit_minutes || 0);
        const overtimeMins = Number(d.overtime_minutes || 0);

        // Duration calculation: use local Date parsing only for computing work duration and hours
        let calcWorkMinutes = 0;
        let calcWorkedHours = '0.00';
        if (inDate && outDate && inTimeStr && outTimeStr) {
          try {
            const dtIn = new Date(`${inDate}T${inTimeStr}`);
            const dtOut = new Date(`${outDate}T${outTimeStr}`);
            if (!isNaN(dtIn.getTime()) && !isNaN(dtOut.getTime())) {
              const diffMs = dtOut.getTime() - dtIn.getTime();
              calcWorkMinutes = Math.max(0, Math.round(diffMs / (1000 * 60)));
              calcWorkedHours = (calcWorkMinutes / 60).toFixed(2);
            }
          } catch {
            calcWorkMinutes = 0;
            calcWorkedHours = '0.00';
          }
        }
        if (calcWorkMinutes === 0 && inTimeStr && outTimeStr) {
          try {
            const [inH, inM] = inTimeStr.split(':').map(Number);
            const [outH, outM] = outTimeStr.split(':').map(Number);
            if (!isNaN(inH) && !isNaN(inM) && !isNaN(outH) && !isNaN(outM)) {
              let diffMins = (outH * 60 + outM) - (inH * 60 + inM);
              if (diffMins < 0) diffMins += 24 * 60; // Overnight span fallback
              calcWorkMinutes = Math.max(0, diffMins);
              calcWorkedHours = (calcWorkMinutes / 60).toFixed(2);
            }
          } catch {
            calcWorkMinutes = rawStatus === 'PRESENT' ? 480 : 0;
            calcWorkedHours = rawStatus === 'PRESENT' ? '8.00' : '0.00';
          }
        } else if (calcWorkMinutes === 0 && rawStatus === 'PRESENT') {
          calcWorkMinutes = 480;
          calcWorkedHours = '8.00';
        }

        // Resolve employee weekly off to guarantee correct weekly off audit traceability
        let weeklyOffRes: any = null;
        try {
          weeklyOffRes = await resolveEmployeeWeeklyOff(emp.id, inDate, emp.shiftId || null, emp.companyId || undefined);
        } catch (woErr) {
          console.warn(`[BulkImport] Could not resolve weekly off for ${empCode} on ${inDate}:`, woErr);
        }

        const empShift = emp.shiftId ? allShifts.find((s) => s.id === emp.shiftId) : null;
        const halfDayCfg = resolveHalfDayThresholds({
          shiftWorkingMinutes: empShift?.workingMinutes,
          overtimeRuleJson: empShift?.overtimeRule,
          dateStr: inDate,
        });

        let effectiveStatus = (rawStatus === 'PRESENT' && weeklyOffRes?.isWeeklyOff && calcWorkMinutes > 0)
          ? 'OFF_DAY_WORKED'
          : rawStatus;
        let calcAbsentHours = effectiveStatus === 'ABSENT'
          ? (halfDayCfg.effectiveShiftWorkingMinutes / 60).toFixed(2)
          : '0.00';

        if (
          !weeklyOffRes?.isWeeklyOff &&
          (effectiveStatus === 'PRESENT' || effectiveStatus === 'LATE') &&
          calcWorkMinutes > 0 &&
          calcWorkMinutes < halfDayCfg.fullDayThresholdMinutes
        ) {
          if (calcWorkMinutes < halfDayCfg.minWorkForHalfDayCreditMinutes) {
            effectiveStatus = 'ABSENT';
            calcAbsentHours = (halfDayCfg.effectiveShiftWorkingMinutes / 60).toFixed(2);
          } else {
            effectiveStatus = 'HALF_DAY';
            calcAbsentHours = (halfDayCfg.effectiveShiftWorkingMinutes / 2 / 60).toFixed(2);
          }
        }

        const calcShortHours =
          !weeklyOffRes?.isWeeklyOff &&
          calcWorkMinutes > 0 &&
          calcWorkMinutes < halfDayCfg.effectiveShiftWorkingMinutes
            ? ((halfDayCfg.effectiveShiftWorkingMinutes - calcWorkMinutes) / 60).toFixed(2)
            : '0.00';
        const calcScheduledHours = (halfDayCfg.effectiveShiftWorkingMinutes / 60).toFixed(2);

        const isOvernight = outDate !== inDate;
        const defaultRemarks = isOvernight
          ? `Overnight night shift (${inDate} ${inTimeStr || '—'} to ${outDate} ${outTimeStr || '—'}) | Batch ${batch.batchNumber}`
          : `Imported via Batch ${batch.batchNumber}`;

        const [existing] = await db
          .select()
          .from(dailyAttendance)
          .where(
            and(
              eq(dailyAttendance.employeeId, emp.id),
              eq(dailyAttendance.attendanceDate, inDate)
            )
          )
          .limit(1);

        if (existing) {
          // Mutual Exclusion: If employee is on approved leave, do not overwrite leave with attendance
          if (existing.isLeave || existing.attendanceStatus === 'ON_LEAVE') {
            skippedCount++;
            await db.insert(bulkImportRecords).values({
              batchId: batch.id,
              rowNumber: row.rowNumber,
              recordId: existing.id,
              tableName: 'daily_attendance',
              action: 'SKIPPED',
              newData: { reason: `Attendance skipped: Employee has approved leave marked on ${inDate}. Attendance cannot overwrite leave.` },
            });
            continue;
          }

          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }

          const [updated] = await db
            .update(dailyAttendance)
            .set({
              firstPunchIn: formatTime(inTimeStr || existing.firstPunchIn),
              lastPunchOut: formatTime(outTimeStr || existing.lastPunchOut),
              actualIn: formatTime(inTimeStr || existing.actualIn),
              actualOut: formatTime(outTimeStr || existing.actualOut),
              scheduledIn: formatTime(d.scheduled_in || existing.scheduledIn),
              scheduledOut: formatTime(d.scheduled_out || existing.scheduledOut),
              attendanceStatus: effectiveStatus || existing.attendanceStatus,
              actualWorkMinutes: calcWorkMinutes > 0 ? calcWorkMinutes : existing.actualWorkMinutes,
              workedHours: calcWorkMinutes > 0 ? calcWorkedHours : existing.workedHours,
              scheduledHours: calcScheduledHours,
              shortHours: calcShortHours,
              absentHours: calcAbsentHours,
              lateMinutes: d.late_minutes !== undefined ? lateMins : existing.lateMinutes,
              earlyDepartureMinutes: d.early_exit_minutes !== undefined ? earlyExitMins : existing.earlyDepartureMinutes,
              overtimeMinutes: d.overtime_minutes !== undefined ? overtimeMins : existing.overtimeMinutes,
              overtimeHours: overtimeMins > 0 ? (overtimeMins / 60).toFixed(2) : existing.overtimeHours,
              isLate: (lateMins > 0 || existing.isLate) && effectiveStatus !== 'ABSENT',
              isHalfDay: effectiveStatus === 'HALF_DAY',
              isLeave: effectiveStatus === 'LEAVE' || effectiveStatus === 'ON_LEAVE',
              isOvertime: overtimeMins > 0 || existing.isOvertime,
              weeklyOffSource: weeklyOffRes ? weeklyOffRes.weeklyOffSource : existing.weeklyOffSource,
              attendanceSource: 'MANUAL',
              remarks: d.remarks || defaultRemarks,
              updatedAt: new Date(),
            })
            .where(eq(dailyAttendance.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'daily_attendance',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const compId = emp.companyId || defaultCompanyId;
          const locId = emp.locationId || defaultLocationId || allLocations[0]?.id;

          const [created] = await db
            .insert(dailyAttendance)
            .values({
              employeeId: emp.id,
              companyId: compId,
              locationId: locId,
              departmentId: emp.departmentId || null,
              sectionId: emp.sectionId || null,
              attendanceDate: inDate,
              firstPunchIn: formatTime(inTimeStr),
              lastPunchOut: formatTime(outTimeStr),
              actualIn: formatTime(inTimeStr),
              actualOut: formatTime(outTimeStr),
              scheduledIn: formatTime(d.scheduled_in),
              scheduledOut: formatTime(d.scheduled_out),
              scheduledHours: calcScheduledHours,
              workedHours: calcWorkedHours,
              normalHours: effectiveStatus === 'ABSENT' ? '0.00' : calcWorkedHours,
              shortHours: calcShortHours,
              absentHours: calcAbsentHours,
              actualWorkMinutes: calcWorkMinutes,
              lateMinutes: lateMins,
              earlyDepartureMinutes: earlyExitMins,
              overtimeMinutes: overtimeMins,
              overtimeHours: (overtimeMins / 60).toFixed(2),
              attendanceStatus: effectiveStatus,
              weeklyOffSource: weeklyOffRes ? weeklyOffRes.weeklyOffSource : 'NONE',
              attendanceSource: 'MANUAL',
              isLate: lateMins > 0 && effectiveStatus !== 'ABSENT',
              isHalfDay: effectiveStatus === 'HALF_DAY',
              isLeave: effectiveStatus === 'LEAVE' || effectiveStatus === 'ON_LEAVE',
              isOvertime: overtimeMins > 0,
              remarks: d.remarks || defaultRemarks,
              processedBy: validUserId,
            })
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'daily_attendance',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: HISTORICAL ATTENDANCE
      // ----------------------------------------------------
      else if (importType === 'HISTORICAL_ATTENDANCE') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const emp = empObjMap.get(empCode);
        if (!emp) {
          throw new Error(`Employee "${empCode}" not found in system.`);
        }

        const attDate = normalizeDateStr(d.attendance_date);
        if (!attDate) {
          throw new Error(`Attendance date is required for employee ${empCode}.`);
        }

        const rawStatus = String(d.attendance_status || 'PRESENT').toUpperCase().trim();
        const workHours = d.work_hours !== undefined && d.work_hours !== null && d.work_hours !== ''
          ? Number(d.work_hours).toFixed(2)
          : rawStatus === 'PRESENT' ? '8.00' : '0.00';
        const workMins = Math.round(Number(workHours) * 60);

        // Resolve weekly off
        let histWeeklyOffRes: any = null;
        try {
          histWeeklyOffRes = await resolveEmployeeWeeklyOff(emp.id, attDate, emp.shiftId || null, emp.companyId || undefined);
        } catch {
          // ignore
        }

        const [existing] = await db
          .select()
          .from(dailyAttendance)
          .where(
            and(
              eq(dailyAttendance.employeeId, emp.id),
              eq(dailyAttendance.attendanceDate, attDate)
            )
          )
          .limit(1);

        if (existing) {
          // Mutual Exclusion: If employee is on approved leave, do not overwrite leave with attendance
          if (existing.isLeave || existing.attendanceStatus === 'ON_LEAVE') {
            skippedCount++;
            await db.insert(bulkImportRecords).values({
              batchId: batch.id,
              rowNumber: row.rowNumber,
              recordId: existing.id,
              tableName: 'daily_attendance',
              action: 'SKIPPED',
              newData: { reason: `Skipped: Employee has approved leave marked on ${attDate}. Attendance cannot overwrite leave.` },
            });
            continue;
          }

          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }

          const [updated] = await db
            .update(dailyAttendance)
            .set({
              attendanceStatus: rawStatus,
              workedHours: workHours,
              actualWorkMinutes: workMins,
              isLeave: rawStatus === 'LEAVE' || rawStatus === 'ON_LEAVE',
              isHalfDay: rawStatus === 'HALF_DAY',
              weeklyOffSource: histWeeklyOffRes ? histWeeklyOffRes.weeklyOffSource : existing.weeklyOffSource,
              remarks: d.remarks || `Updated legacy attendance Batch ${batch.batchNumber}`,
              updatedAt: new Date(),
            })
            .where(eq(dailyAttendance.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'daily_attendance',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const compId = emp.companyId || defaultCompanyId;
          const locId = emp.locationId || defaultLocationId || allLocations[0]?.id;

          const [created] = await db
            .insert(dailyAttendance)
            .values({
              employeeId: emp.id,
              companyId: compId,
              locationId: locId,
              departmentId: emp.departmentId || null,
              sectionId: emp.sectionId || null,
              attendanceDate: attDate,
              scheduledHours: '8.00',
              workedHours: workHours,
              actualWorkMinutes: workMins,
              attendanceStatus: rawStatus,
              weeklyOffSource: histWeeklyOffRes ? histWeeklyOffRes.weeklyOffSource : 'NONE',
              attendanceSource: 'MANUAL',
              isLeave: rawStatus === 'LEAVE' || rawStatus === 'ON_LEAVE',
              isHalfDay: rawStatus === 'HALF_DAY',
              remarks: d.remarks || `Legacy migration Batch ${batch.batchNumber}`,
              processedBy: validUserId,
            })
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'daily_attendance',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: SHIFTS
      // ----------------------------------------------------
      else if (importType === 'SHIFTS') {
        const sCode = String(d.shift_code).toUpperCase().trim();
        const existingShiftId = shfMap.get(sCode);
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;

        if (existingShiftId && importMode === 'INSERT_ONLY') {
          skippedCount++;
          continue;
        }

        const weeklyOffs = d.weekly_off_days !== undefined && d.weekly_off_days !== null
          ? (Array.isArray(d.weekly_off_days)
              ? JSON.stringify(d.weekly_off_days)
              : JSON.stringify(String(d.weekly_off_days).split(',').map((x: string) => x.trim()).filter(Boolean)))
          : undefined;

        if (existingShiftId) {
          const [updatedShift] = await db
            .update(shifts)
            .set({
              shiftName: d.shift_name,
              startTime: d.start_time,
              endTime: d.end_time,
              breakMinutes: Number(d.break_minutes || 60),
              graceMinutes: Number(d.grace_minutes || 15),
              isOvernight: Boolean(d.is_overnight),
              weeklyOffDays: weeklyOffs !== undefined ? weeklyOffs : undefined,
              isVariableWeeklyOff: d.is_variable_weekly_off !== undefined ? Boolean(d.is_variable_weekly_off) : undefined,
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(shifts.id, existingShiftId))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: existingShiftId,
            tableName: 'shifts',
            action: 'UPDATED',
            newData: updatedShift,
          });
          importedCount++;
        } else {
          const [newShift] = await db
            .insert(shifts)
            .values({
              companyId: compId,
              shiftCode: sCode,
              shiftName: d.shift_name,
              startTime: d.start_time,
              endTime: d.end_time,
              breakMinutes: Number(d.break_minutes || 60),
              graceMinutes: Number(d.grace_minutes || 15),
              isOvernight: Boolean(d.is_overnight),
              weeklyOffDays: weeklyOffs || '["Sunday"]',
              isVariableWeeklyOff: Boolean(d.is_variable_weekly_off),
              createdBy: validUserId,
            })
            .returning();

          shfMap.set(sCode, newShift.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: newShift.id,
            tableName: 'shifts',
            action: 'INSERTED',
            newData: newShift,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: SHIFT ROSTERS (Date Range Effective-Dated)
      // ----------------------------------------------------
      else if (importType === 'SHIFT_ROSTERS') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const empId = empMap.get(empCode);
        const rawShift = String(d.shift || d.shift_code || '').trim().toUpperCase();
        let targetShiftId = shfMap.get(rawShift) || null;

        if (!targetShiftId && rawShift) {
          for (const [key, id] of shfMap.entries()) {
            if (key.includes(rawShift) || rawShift.includes(key)) {
              targetShiftId = id;
              break;
            }
          }
        }

        if (!empId) throw new Error(`Employee ${empCode} not found.`);

        const startDate = normalizeDateStr(d.start_date || d.roster_date);
        const endDate = normalizeDateStr(d.end_date || d.start_date || d.roster_date);
        if (!startDate) throw new Error(`Start Date is required for Row ${row.rowNumber}.`);
        if (!endDate) throw new Error(`End Date is required for Row ${row.rowNumber}.`);

        // Weekly Off Configuration
        let isWeeklyOff = Boolean(d.is_weekly_off);
        let weeklyOffDaysJson: string | null = null;
        if (d.weekly_off) {
          const wStr = String(d.weekly_off).trim();
          if (wStr.toLowerCase() === 'true' || wStr.toLowerCase() === 'yes') {
            isWeeklyOff = true;
          } else if (wStr.toLowerCase() !== 'false' && wStr.toLowerCase() !== 'no') {
            const days = parseWeeklyOffDays(wStr);
            if (days.length > 0) {
              weeklyOffDaysJson = JSON.stringify(days);
            }
          }
        }

        // If weekly off days was not specified on row, inherit from shift's default weekly off days!
        if (!isWeeklyOff && !weeklyOffDaysJson && targetShiftId) {
          const shiftObj = shfObjMap.get(rawShift) || allShifts.find((s) => s.id === targetShiftId);
          if (shiftObj?.weeklyOffDays) {
            const shiftDays = parseWeeklyOffDays(shiftObj.weeklyOffDays);
            if (shiftDays.length > 0) {
              weeklyOffDaysJson = JSON.stringify(shiftDays);
            }
          }
        }

        // Find existing matching or overlapping active rosters for this employee
        const existingRosters = await db
          .select()
          .from(shiftRosters)
          .where(
            and(
              eq(shiftRosters.employeeId, empId),
              ne(shiftRosters.status, 'CANCELLED'),
              or(
                and(
                  sql`${shiftRosters.startDate} <= ${endDate}`,
                  sql`${shiftRosters.endDate} >= ${startDate}`
                ),
                and(
                  eq(shiftRosters.startDate, startDate),
                  eq(shiftRosters.endDate, endDate)
                ),
                eq(shiftRosters.rosterDate, startDate)
              )
            )
          );

        let savedRosterRecord: any = null;

        if (existingRosters.length > 0) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }

          const existingRoster = existingRosters[0];
          const [updated] = await db
            .update(shiftRosters)
            .set({
              startDate,
              endDate,
              rosterDate: startDate,
              shiftId: targetShiftId || existingRoster.shiftId,
              isWeeklyOff,
              weeklyOffDays: weeklyOffDaysJson || existingRoster.weeklyOffDays,
              isHoliday: Boolean(d.is_holiday),
              remarks: d.remarks || existingRoster.remarks,
              status: 'APPROVED',
              updatedAt: new Date(),
            })
            .where(eq(shiftRosters.id, existingRoster.id))
            .returning();

          savedRosterRecord = updated;

          // Cancel any remaining conflicting overlapping records
          for (let i = 1; i < existingRosters.length; i++) {
            await db
              .update(shiftRosters)
              .set({ status: 'CANCELLED', updatedAt: new Date() })
              .where(eq(shiftRosters.id, existingRosters[i].id));
          }

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'shift_rosters',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [newRoster] = await db
            .insert(shiftRosters)
            .values({
              companyId: empObjMap.get(empCode)?.companyId || defaultCompanyId,
              employeeId: empId,
              startDate,
              endDate,
              rosterDate: startDate,
              shiftId: targetShiftId || null,
              isWeeklyOff,
              weeklyOffDays: weeklyOffDaysJson,
              isHoliday: Boolean(d.is_holiday),
              remarks: d.remarks || null,
              status: 'APPROVED',
              createdBy: validUserId,
              approvedBy: validUserId,
            })
            .returning();

          savedRosterRecord = newRoster;

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: newRoster.id,
            tableName: 'shift_rosters',
            action: 'INSERTED',
            newData: newRoster,
          });
          importedCount++;
        }

        // CRITICAL FIX 1: Update Employee Master record & Current Assignment with newly assigned shift!
        if (targetShiftId && !isWeeklyOff) {
          await db
            .update(employees)
            .set({ shiftId: targetShiftId, updatedAt: new Date() })
            .where(eq(employees.id, empId));

          await db
            .update(employeeAssignments)
            .set({ shiftId: targetShiftId })
            .where(and(eq(employeeAssignments.employeeId, empId), eq(employeeAssignments.isCurrent, true)));
        }

        // CRITICAL FIX 2: Synchronize and recalculate Daily Attendance records for this employee within range
        if (targetShiftId) {
          await db
            .update(dailyAttendance)
            .set({ shiftId: targetShiftId, updatedAt: new Date() })
            .where(
              and(
                eq(dailyAttendance.employeeId, empId),
                gte(dailyAttendance.attendanceDate, startDate),
                lte(dailyAttendance.attendanceDate, endDate)
              )
            );
        }

        // Recalculate daily attendance across entire roster date range so off days & new shift reflect immediately
        try {
          const [yFrom, mFrom, dFrom] = startDate.split('-').map(Number);
          const [yTo, mTo, dTo] = endDate.split('-').map(Number);
          const startUtc = Date.UTC(yFrom, mFrom - 1, dFrom);
          const endUtc = Date.UTC(yTo, mTo - 1, dTo);
          let curUtc = startUtc;
          let dCount = 0;
          while (curUtc <= endUtc && dCount < 366) {
            const curDateStr = safeToIsoString(new Date(curUtc))?.split('T')[0] || '';
            try {
              await processEmployeeDailyAttendance(empId, curDateStr, validUserId || undefined);
            } catch (err) {
              console.warn(`Could not recalculate attendance for ${empCode} on ${curDateStr}:`, err);
            }
            curUtc += 86400000;
            dCount++;
          }
        } catch (recalcErr) {
          console.warn(`Error in date range attendance recalculation for ${empCode}:`, recalcErr);
        }
      }

      // ----------------------------------------------------
      // MODULE: LEAVE OPENING BALANCES
      // ----------------------------------------------------
      else if (importType === 'LEAVE_OPENING_BALANCES') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const empId = empMap.get(empCode);
        const ltCode = String(d.leave_type_code).toUpperCase().trim();
        const leaveTypeId = ltMap.get(ltCode);

        if (!empId) throw new Error(`Employee ${empCode} not found.`);
        if (!leaveTypeId) throw new Error(`Leave type ${ltCode} not found.`);

        const targetYear = allLeaveYears.find((y) => y.name.includes(String(d.leave_year))) || allLeaveYears[0];
        const yearId = targetYear?.id;

        if (!yearId) throw new Error(`Leave year ${d.leave_year} not configured.`);

        const openingBal = String(Number(d.opening_balance || 0).toFixed(2));
        const entitled = String(Number(d.entitled_days || 0).toFixed(2));

        // Check if entitlement exists
        const [existingEntitlement] = await db
          .select()
          .from(leaveEntitlements)
          .where(
            and(
              eq(leaveEntitlements.employeeId, empId),
              eq(leaveEntitlements.leaveTypeId, leaveTypeId),
              eq(leaveEntitlements.leaveYearId, yearId)
            )
          );

        let entitlementId = '';
        if (existingEntitlement) {
          const recalculatedClosing = (
            Number(openingBal) +
            Number(existingEntitlement.carriedForward || 0) +
            Number(existingEntitlement.accrued || 0) +
            Number(existingEntitlement.adjustment || 0) -
            Number(existingEntitlement.consumed || 0) -
            Number(existingEntitlement.encashed || 0) -
            Number(existingEntitlement.expired || 0)
          ).toFixed(2);
          const [updated] = await db
            .update(leaveEntitlements)
            .set({
              openingBalance: openingBal,
              entitledDays: entitled,
              closingBalance: recalculatedClosing,
              updatedAt: new Date(),
            })
            .where(eq(leaveEntitlements.id, existingEntitlement.id))
            .returning();
          entitlementId = updated.id;
        } else {
          const [created] = await db
            .insert(leaveEntitlements)
            .values({
              employeeId: empId,
              leaveTypeId,
              leaveYearId: yearId,
              entitledDays: entitled,
              openingBalance: openingBal,
              closingBalance: openingBal,
            })
            .returning();
          entitlementId = created.id;
        }

        // Insert into immutable Leave Ledger
        const [trans] = await db
          .insert(leaveTransactions)
          .values({
            employeeId: empId,
            leaveTypeId,
            leaveYearId: yearId,
            transactionType: 'OPENING',
            quantity: openingBal,
            balanceBefore: '0.00',
            balanceAfter: openingBal,
            referenceType: 'MANUAL_OVERRIDE',
            remarks: d.remarks || `Bulk opening import Batch ${batch.batchNumber}`,
            createdBy: validUserId,
          })
          .returning();

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: trans.id,
          tableName: 'leave_transactions',
          action: 'INSERTED',
          newData: { entitlementId, transaction: trans },
        });
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: DEPARTMENTS
      // ----------------------------------------------------
      else if (importType === 'DEPARTMENTS') {
        const dCode = String(d.department_code).toUpperCase().trim();
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;
        const locId = d.location_code ? locMap.get(String(d.location_code).toUpperCase()) : null;

        const [existing] = await db
          .select()
          .from(departments)
          .where(and(or(eq(departments.companyId, compId), isNull(departments.companyId)), eq(departments.departmentCode, dCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(departments)
            .set({
              departmentName: d.department_name,
              locationId: locId || existing.locationId,
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(departments.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'departments',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(departments)
            .values({
              companyId: compId,
              departmentCode: dCode,
              departmentName: d.department_name,
              locationId: locId || null,
              createdBy: validUserId,
            })
            .returning();

          deptMap.set(dCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'departments',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: DESIGNATIONS
      // ----------------------------------------------------
      else if (importType === 'DESIGNATIONS') {
        const dCode = String(d.designation_code).toUpperCase().trim();
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;

        const [existing] = await db
          .select()
          .from(designations)
          .where(and(or(eq(designations.companyId, compId), isNull(designations.companyId)), eq(designations.designationCode, dCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(designations)
            .set({
              designationName: d.designation_name,
              description: d.description || null,
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(designations.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'designations',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(designations)
            .values({
              companyId: compId,
              designationCode: dCode,
              designationName: d.designation_name,
              description: d.description || null,
              createdBy: validUserId,
            })
            .returning();

          desMap.set(dCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'designations',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: GRADES
      // ----------------------------------------------------
      else if (importType === 'GRADES') {
        const gCode = String(d.grade_code).toUpperCase().trim();
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;

        const [existing] = await db
          .select()
          .from(grades)
          .where(and(eq(grades.companyId, compId), eq(grades.gradeCode, gCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(grades)
            .set({
              gradeName: d.grade_name,
              level: Number(d.level || 1),
              minimumSalary: String(Number(d.minimum_salary || 0).toFixed(2)),
              maximumSalary: String(Number(d.maximum_salary || 0).toFixed(2)),
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(grades.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'grades',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(grades)
            .values({
              companyId: compId,
              gradeCode: gCode,
              gradeName: d.grade_name,
              level: Number(d.level || 1),
              minimumSalary: String(Number(d.minimum_salary || 0).toFixed(2)),
              maximumSalary: String(Number(d.maximum_salary || 0).toFixed(2)),
              createdBy: validUserId,
            })
            .returning();

          grdMap.set(gCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'grades',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: EMPLOYEE SALARIES
      // ----------------------------------------------------
      else if (importType === 'EMPLOYEE_SALARIES') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const empId = empMap.get(empCode);
        if (!empId) throw new Error(`Employee ${empCode} not found.`);

        const compId = (d.company_code ? findCompany(d.company_code)?.id : null) || empObjMap.get(empCode)?.companyId || defaultCompanyId;
        let basicNum = Number(d.basic_salary || 0);
        const grossNum = Number(d.gross_salary || 0);
        const cashAlloc = Math.max(0, Number(d.cash_salary_allocation || 0));
        const taxExemptCash = Math.max(0, Number(d.tax_exempt_cash_allocation || 0));
        const approvalRef = d.approval_reference ? String(d.approval_reference).trim() : null;
        const legalBasis = d.legal_basis ? String(d.legal_basis).trim() : null;
        const rawStructureCode = String(d.structure_code || '').trim();
        let resolvedStructureId = rawStructureCode
          ? resolveSalaryStructureId(rawStructureCode, compId)
          : null;

        const [existingComp] = await db
          .select({
            salaryStructureId: employeeCompensation.salaryStructureId,
            paymentMethod: employeeCompensation.paymentMethod,
            cashSalaryAllocation: employeeCompensation.cashSalaryAllocation,
            remarks: employeeCompensation.remarks,
          })
          .from(employeeCompensation)
          .where(
            and(
              eq(employeeCompensation.employeeId, empId),
              eq(employeeCompensation.isCurrent, true)
            )
          )
          .limit(1);

        // If structure_code was not in the row, check if employee already has an active salary structure
        if (!resolvedStructureId && existingComp?.salaryStructureId) {
          resolvedStructureId = existingComp.salaryStructureId;
        }

        // If still not resolved, check employee grade default salary structure
        if (!resolvedStructureId) {
          const empObj = empObjMap.get(empCode);
          if (empObj?.gradeId) {
            const [gradeStruct] = await db
              .select({ id: salaryStructures.id })
              .from(salaryStructures)
              .where(
                and(
                  eq(salaryStructures.gradeId, empObj.gradeId),
                  eq(salaryStructures.status, 'ACTIVE')
                )
              )
              .limit(1);
            if (gradeStruct?.id) {
              resolvedStructureId = gradeStruct.id;
            }
          }
        }

        // Fetch structure components if linked to a Salary Structure
        let structComps: {
          link: typeof salaryStructureComponents.$inferSelect;
          component: typeof salaryComponents.$inferSelect;
        }[] = [];

        if (resolvedStructureId) {
          structComps = await db
            .select({
              link: salaryStructureComponents,
              component: salaryComponents,
            })
            .from(salaryStructureComponents)
            .innerJoin(salaryComponents, eq(salaryStructureComponents.componentId, salaryComponents.id))
            .where(eq(salaryStructureComponents.salaryStructureId, resolvedStructureId))
            .orderBy(salaryStructureComponents.sortOrder);
        }

        // Auto-calculate basic_salary from structure rule if omitted/zero in upload
        if (basicNum <= 0 && grossNum > 0) {
          const basicStructComp = structComps.find((sc) => sc.component.componentCode === 'BASIC');
          if (basicStructComp) {
            const defVal = Number(basicStructComp.link.defaultValue || 0);
            if (basicStructComp.link.calculationType === 'PERCENTAGE_OF_GROSS') {
              basicNum = Math.round(((grossNum * defVal) / 100) * 100) / 100;
            } else if (basicStructComp.link.calculationType === 'FIXED') {
              basicNum = defVal;
            } else {
              basicNum = Math.round(grossNum * 0.6 * 100) / 100;
            }
          } else {
            basicNum = Math.round(grossNum * 0.6 * 100) / 100;
          }
        }

        const basicSal = String(basicNum.toFixed(2));
        const grossSal = String(grossNum.toFixed(2));

        // Never automatically approve a tax exemption through an ordinary Excel import.
        // Tax exemption is only approved if an authorized approval reference is explicitly supplied.
        const isTaxExemptApproved = Boolean(taxExemptCash > 0 && approvalRef && approvalRef.length >= 4);

        const effectiveStartDate = d.effective_from ? String(d.effective_from).trim() : '2026-07-01';

        // Close out previous current compensation record
        await db
          .update(employeeCompensation)
          .set({
            isCurrent: false,
            effectiveTo: effectiveStartDate,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(employeeCompensation.employeeId, empId),
              eq(employeeCompensation.isCurrent, true)
            )
          );

        const rawPayInput = d.payment_method ? String(d.payment_method).trim().toUpperCase() : '';
        const explicitPayMethod =
          rawPayInput === 'CASH' || rawPayInput.includes('CASH IN HAND')
            ? 'CASH'
            : rawPayInput === 'CROSS_CHEQUE' || rawPayInput.includes('CHEQUE')
            ? 'CROSS_CHEQUE'
            : rawPayInput === 'SPLIT' || rawPayInput.includes('SPLIT')
            ? 'SPLIT'
            : rawPayInput === 'ONLINE_TRANSFER' || rawPayInput === 'BANK_TRANSFER' || rawPayInput.includes('BANK')
            ? 'ONLINE_TRANSFER'
            : null;
        const empMasterObj = empObjMap.get(empCode);
        const importedPayMethod =
          explicitPayMethod ||
          (cashAlloc > 0
            ? (cashAlloc >= grossNum ? 'CASH' : 'SPLIT')
            : resolveEffectivePaymentMethod(existingComp, empMasterObj));

        const [created] = await db
          .insert(employeeCompensation)
          .values({
            employeeId: empId,
            companyId: compId,
            salaryStructureId: resolvedStructureId,
            basicSalary: basicSal,
            grossSalary: grossSal,
            cashSalaryAllocation: cashAlloc.toFixed(2),
            taxExemptCashAllocation: taxExemptCash.toFixed(2),
            isTaxExemptionApproved: isTaxExemptApproved,
            taxExemptionApprovalRef: approvalRef,
            taxExemptionLegalBasis: legalBasis,
            paymentMethod: importedPayMethod,
            currency: d.currency || 'PKR',
            effectiveFrom: effectiveStartDate,
            effectiveTo: d.effective_to || null,
            isCurrent: true,
            status: 'ACTIVE',
            remarks: `Imported via Bulk Data Uploader Batch ${batch.batchNumber}`,
            createdBy: validUserId,
          })
          .returning();

        if (explicitPayMethod) {
          const syncedEmpPayMethod =
            explicitPayMethod === 'SPLIT' ? 'ONLINE_TRANSFER' : explicitPayMethod;
          await db
            .update(employees)
            .set({ salaryPaymentMethod: syncedEmpPayMethod, updatedAt: new Date() })
            .where(eq(employees.id, empId));
        }

        // Populate itemized salary components when linked to a Salary Structure
        if (resolvedStructureId && structComps.length > 0) {
          for (const sc of structComps) {
            // Exclude the redundant container GROSS component so Rs. 0 does not show as an itemized component
            if (sc.component.componentCode === 'GROSS') {
              continue;
            }

            const defVal = Number(sc.link.defaultValue) || 0;
            const isFixed =
              sc.component.calculationMethod === 'FIXED' ||
              sc.link.calculationType === 'FIXED' ||
              defVal > 100;

            let calculatedAmt = 0;
            if (sc.component.componentCode === 'BASIC') {
              calculatedAmt = Math.round(basicNum * 100) / 100;
            } else if (!isFixed && sc.link.calculationType === 'PERCENTAGE_OF_BASIC') {
              calculatedAmt = Math.round(((basicNum * defVal) / 100) * 100) / 100;
            } else if (!isFixed && sc.link.calculationType === 'PERCENTAGE_OF_GROSS') {
              calculatedAmt = Math.round(((grossNum * defVal) / 100) * 100) / 100;
            } else {
              calculatedAmt = defVal || Number(sc.component.defaultAmount || 0);
            }

            const employerVal = Number(sc.link.employerContributionValue || 0);
            let employerAmt = 0;
            if (employerVal > 0) {
              if (!isFixed && sc.link.calculationType === 'PERCENTAGE_OF_BASIC') {
                employerAmt = Math.round(((basicNum * employerVal) / 100) * 100) / 100;
              } else if (!isFixed && sc.link.calculationType === 'PERCENTAGE_OF_GROSS') {
                employerAmt = Math.round(((grossNum * employerVal) / 100) * 100) / 100;
              } else {
                employerAmt = employerVal;
              }
            }

            await db.insert(employeeSalaryComponents).values({
              compensationId: created.id,
              componentId: sc.component.id,
              amount: calculatedAmt.toFixed(2),
              employerAmount: employerAmt.toFixed(2),
              isActive: true,
            });
          }
        }

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: created.id,
          tableName: 'employee_compensation',
          action: 'INSERTED',
          newData: created,
        });
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: FUEL_ALLOCATIONS
      // ----------------------------------------------------
      else if (importType === 'FUEL_ALLOCATIONS') {
        const empCode = String(d.employee_id || '').toUpperCase().trim();
        const targetCompId = sanitizeUuid(d.company_id) || defaultCompanyId;
        const matched = findEmpFlexibly(empCode, targetCompId);
        let empId = matched?.id;
        let empObj = matched?.emp;

        // Auto-provision employee if not found in Employee Master
        if (!empId) {
          const autoEmpCode = empCode || `EMP-${Date.now().toString().slice(-6)}`;
          const newEmpId = randomUUID();
          const targetLocId = defaultLocationId || allLocations[0]?.id;
          const targetDeptId = allDepartments[0]?.id;
          const targetDesId = allDesignations[0]?.id;

          const [newEmp] = await db
            .insert(employees)
            .values({
              id: newEmpId,
              companyId: targetCompId,
              locationId: targetLocId,
              departmentId: targetDeptId,
              designationId: targetDesId,
              employeeId: autoEmpCode,
              firstName: d.employee_name ? String(d.employee_name).trim() : `Employee ${autoEmpCode}`,
              lastName: '',
              fullName: d.employee_name ? String(d.employee_name).trim() : `Employee ${autoEmpCode}`,
              fatherName: 'N/A',
              gender: 'Male',
              dateOfBirth: '1990-01-01',
              maritalStatus: 'Single',
              nationality: 'Pakistani',
              mobileNumber: '0300-0000000',
              joiningDate: d.effective_from ? String(d.effective_from).trim() : '2026-07-01',
              employmentStatus: 'ACTIVE',
              status: 'ACTIVE',
              createdBy: validUserId,
            })
            .returning();

          empId = newEmp.id;
          empObj = newEmp as any;
          empMap.set(autoEmpCode.toUpperCase().trim(), empId);
          empObjMap.set(autoEmpCode.toUpperCase().trim(), newEmp as any);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: newEmp.id,
            tableName: 'employees',
            action: 'INSERTED',
            newData: newEmp,
          });
        }

        const litres = Number(d.allocated_litres || 0);
        if (litres <= 0) throw new Error(`Allocated litres must be greater than zero for employee ${empCode}.`);

        const fType = d.fuel_type ? String(d.fuel_type).toUpperCase().trim() : 'PETROL';
        const effFrom = d.effective_from ? String(d.effective_from).trim() : '2026-07-01';
        const effTo = d.effective_to ? String(d.effective_to).trim() : null;
        const allocStatus = d.status ? String(d.status).toUpperCase().trim() : 'ACTIVE';
        const remarks = d.remarks ? String(d.remarks).trim() : `Imported via Bulk Uploader Batch ${batch.batchNumber}`;

        // Close out previous current allocation
        await db
          .update(fuelAllocations)
          .set({
            isCurrent: false,
            effectiveTo: effFrom,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(fuelAllocations.employeeId, empId),
              eq(fuelAllocations.isCurrent, true)
            )
          );

        const compId = empObj?.companyId || targetCompId;

        const [created] = await db
          .insert(fuelAllocations)
          .values({
            id: randomUUID(),
            companyId: compId,
            employeeId: empId,
            fuelType: fType,
            allocatedLitres: litres.toFixed(2),
            effectiveFrom: effFrom,
            effectiveTo: effTo,
            isCurrent: true,
            status: allocStatus,
            remarks,
            createdBy: batch.uploadedBy,
          })
          .returning();

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: created.id,
          tableName: 'fuel_allocations',
          action: 'INSERTED',
          newData: created,
        });
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: SECTIONS
      // ----------------------------------------------------
      else if (importType === 'SECTIONS') {
        const dCode = String(d.department_code || '').toUpperCase().trim();
        const sCode = String(d.section_code || '').toUpperCase().trim();
        const deptId = deptMap.get(dCode) || allDepartments[0]?.id;
        if (!deptId) throw new Error(`Department ${dCode} not found.`);

        const [existing] = await db
          .select()
          .from(sections)
          .where(and(eq(sections.departmentId, deptId), eq(sections.sectionCode, sCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(sections)
            .set({
              sectionName: d.section_name,
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(sections.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'sections',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(sections)
            .values({
              departmentId: deptId,
              sectionCode: sCode,
              sectionName: d.section_name,
              createdBy: validUserId,
            })
            .returning();

          secMap.set(sCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'sections',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: POSITIONS
      // ----------------------------------------------------
      else if (importType === 'POSITIONS') {
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;
        const pCode = String(d.position_code || '').toUpperCase().trim();
        const deptId = deptMap.get(String(d.department_code || '').toUpperCase()) || allDepartments[0]?.id;
        const desId = desMap.get(String(d.designation_code || '').toUpperCase()) || allDesignations[0]?.id;
        const locId = defaultLocationId || allLocations[0]?.id;
        const gradeId = d.grade_code ? grdMap.get(String(d.grade_code).toUpperCase()) : null;

        if (!deptId || !desId) {
          throw new Error(`Position requires valid Department and Designation.`);
        }

        const [existing] = await db
          .select()
          .from(jobPositions)
          .where(and(eq(jobPositions.companyId, compId), eq(jobPositions.positionCode, pCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(jobPositions)
            .set({
              positionTitle: d.position_title,
              departmentId: deptId,
              designationId: desId,
              gradeId: gradeId || existing.gradeId,
              approvedHeadcount: Number(d.approved_headcount || 1),
              updatedAt: new Date(),
              updatedBy: validUserId,
            })
            .where(eq(jobPositions.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'job_positions',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(jobPositions)
            .values({
              companyId: compId,
              locationId: locId,
              departmentId: deptId,
              designationId: desId,
              gradeId: gradeId || null,
              positionCode: pCode,
              positionTitle: d.position_title,
              approvedHeadcount: Number(d.approved_headcount || 1),
              createdBy: validUserId,
            })
            .returning();

          posMap.set(pCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'job_positions',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: LEAVE TYPES
      // ----------------------------------------------------
      else if (importType === 'LEAVE_TYPES') {
        const ltCode = String(d.type_code || d.leave_type_code || '').toUpperCase().trim();
        const compId = compMap.get(String(d.company_code || '').toUpperCase().trim()) || defaultCompanyId;

        const [existing] = await db
          .select()
          .from(leaveTypes)
          .where(and(eq(leaveTypes.companyId, compId), eq(leaveTypes.leaveCode, ltCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(leaveTypes)
            .set({
              leaveName: d.type_name,
              paidOrUnpaid: String(d.is_paid).toLowerCase() === 'false' ? 'UNPAID' : 'PAID',
              description: d.description || null,
              annualQuota: d.annual_quota ? String(d.annual_quota) : existing.annualQuota,
              updatedAt: new Date(),
            })
            .where(eq(leaveTypes.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'leave_types',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(leaveTypes)
            .values({
              companyId: compId,
              leaveCode: ltCode,
              leaveName: d.type_name,
              paidOrUnpaid: String(d.is_paid).toLowerCase() === 'false' ? 'UNPAID' : 'PAID',
              description: d.description || null,
              annualQuota: d.annual_quota ? String(d.annual_quota) : '14.00',
            })
            .returning();

          ltMap.set(ltCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'leave_types',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: COST CENTRES
      // ----------------------------------------------------
      else if (importType === 'COST_CENTRES') {
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;
        const ccCode = String(d.cost_centre_code || '').toUpperCase().trim();

        const [existing] = await db
          .select()
          .from(costCentres)
          .where(and(eq(costCentres.companyId, compId), eq(costCentres.costCentreCode, ccCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(costCentres)
            .set({
              costCentreName: d.cost_centre_name,
              description: d.description || null,
            })
            .where(eq(costCentres.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'cost_centres',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(costCentres)
            .values({
              companyId: compId,
              costCentreCode: ccCode,
              costCentreName: d.cost_centre_name,
              description: d.description || null,
            })
            .returning();

          ccMap.set(ccCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'cost_centres',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: EMPLOYEE CATEGORIES
      // ----------------------------------------------------
      else if (importType === 'EMPLOYEE_CATEGORIES') {
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;
        const cCode = String(d.category_code || '').toUpperCase().trim();

        const [existing] = await db
          .select()
          .from(employeeCategories)
          .where(and(eq(employeeCategories.companyId, compId), eq(employeeCategories.categoryCode, cCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(employeeCategories)
            .set({
              categoryName: d.category_name,
              description: d.description || null,
              updatedAt: new Date(),
            })
            .where(eq(employeeCategories.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'employee_categories',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(employeeCategories)
            .values({
              companyId: compId,
              categoryCode: cCode,
              categoryName: d.category_name,
              description: d.description || null,
            })
            .returning();

          catMap.set(cCode, created.id);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'employee_categories',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: SALARY STRUCTURES
      // ----------------------------------------------------
      else if (importType === 'SALARY_STRUCTURES') {
        const compId = findCompany(d.company_code)?.id || defaultCompanyId;
        const sCode = String(d.structure_code || '').toUpperCase().trim();
        const gradeId = d.grade_code ? grdMap.get(String(d.grade_code).toUpperCase()) : null;

        const [existing] = await db
          .select()
          .from(salaryStructures)
          .where(and(eq(salaryStructures.companyId, compId), eq(salaryStructures.structureCode, sCode)));

        if (existing) {
          if (importMode === 'INSERT_ONLY') {
            skippedCount++;
            continue;
          }
          const [updated] = await db
            .update(salaryStructures)
            .set({
              structureName: d.structure_name,
              gradeId: gradeId || existing.gradeId,
              description: d.description || null,
              updatedAt: new Date(),
            })
            .where(eq(salaryStructures.id, existing.id))
            .returning();

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: updated.id,
            tableName: 'salary_structures',
            action: 'UPDATED',
            newData: updated,
          });
          importedCount++;
        } else {
          const [created] = await db
            .insert(salaryStructures)
            .values({
              companyId: compId,
              structureCode: sCode,
              structureName: d.structure_name,
              gradeId: gradeId || null,
              description: d.description || null,
            })
            .returning();

          strMap.set(sCode, created.id);
          allStructures.push({
            id: created.id,
            code: created.structureCode,
            name: created.structureName,
            companyId: created.companyId,
          });

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: created.id,
            tableName: 'salary_structures',
            action: 'INSERTED',
            newData: created,
          });
          importedCount++;
        }
      }

      // ----------------------------------------------------
      // MODULE: EMPLOYEE ASSIGNMENTS & POSTINGS
      // ----------------------------------------------------
      else if (importType === 'EMPLOYEE_ASSIGNMENTS') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const emp = empObjMap.get(empCode);
        if (!emp) throw new Error(`Employee "${empCode}" not found.`);

        const locId = d.location_code ? locMap.get(String(d.location_code).toUpperCase().trim()) : (emp.locationId || defaultLocationId);
        const deptId = d.department_code ? deptMap.get(String(d.department_code).toUpperCase().trim()) : emp.departmentId;
        const desId = d.designation_code ? desMap.get(String(d.designation_code).toUpperCase().trim()) : null;
        const grdId = d.grade_code ? grdMap.get(String(d.grade_code).toUpperCase().trim()) : null;
        const shfId = d.shift_code ? shfMap.get(String(d.shift_code).toUpperCase().trim()) : null;
        const mgrCode = d.reporting_to_employee_id ? String(d.reporting_to_employee_id).toUpperCase().trim() : null;
        const mgrId = mgrCode ? empMap.get(mgrCode) : null;
        const effDate = d.effective_from ? String(d.effective_from).trim() : (safeToIsoString(new Date())?.split('T')[0] || '2026-01-01');

        if (!locId || !deptId || !desId) {
          throw new Error(`Assignment requires valid Location, Department, and Designation.`);
        }

        const compId = emp.companyId || defaultCompanyId;

        // Archive previous current assignments
        await db
          .update(employeeAssignments)
          .set({ isCurrent: false })
          .where(and(eq(employeeAssignments.employeeId, emp.id), eq(employeeAssignments.isCurrent, true)));

        // Create new active assignment
        const [newAssignment] = await db
          .insert(employeeAssignments)
          .values({
            employeeId: emp.id,
            companyId: compId,
            locationId: locId,
            departmentId: deptId,
            designationId: desId,
            gradeId: grdId || null,
            shiftId: shfId || null,
            reportingToEmployeeId: mgrId || null,
            effectiveFrom: effDate,
            isCurrent: true,
            reason: d.reason || 'Bulk Assignment Import',
          })
          .returning();

        // Also sync employees table
        await db
          .update(employees)
          .set({
            companyId: compId,
            locationId: locId,
            departmentId: deptId,
            designationId: desId,
            gradeId: grdId || null,
            shiftId: shfId || null,
            reportingToEmployeeId: mgrId || null,
            updatedAt: new Date(),
          })
          .where(eq(employees.id, emp.id));

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: newAssignment.id,
          tableName: 'employee_assignments',
          action: 'INSERTED',
          newData: newAssignment,
        });
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: LEAVE TRANSACTIONS (HISTORICAL / LEDGER)
      // ----------------------------------------------------
      else if (importType === 'LEAVE_TRANSACTIONS') {
        const empCode = String(d.employee_id).toUpperCase().trim();
        const empId = empMap.get(empCode);
        if (!empId) throw new Error(`Employee "${empCode}" not found.`);

        const ltCode = String(d.leave_type_code).toUpperCase().trim();
        const leaveTypeId = ltMap.get(ltCode);
        if (!leaveTypeId) throw new Error(`Leave type "${ltCode}" not found.`);

        const targetYear = allLeaveYears.find((y) => y.name.includes(String(d.leave_year))) || allLeaveYears[0];
        const yearId = targetYear?.id;
        if (!yearId) throw new Error(`Leave year "${d.leave_year}" not configured.`);

        const qty = String(Number(d.days || 1).toFixed(2));
        const txType = String(d.transaction_type || 'LEAVE_USED').toUpperCase().trim();

        const [trans] = await db
          .insert(leaveTransactions)
          .values({
            employeeId: empId,
            leaveTypeId,
            leaveYearId: yearId,
            transactionType: txType,
            quantity: qty,
            balanceBefore: '0.00',
            balanceAfter: '0.00',
            referenceType: 'MANUAL_OVERRIDE',
            remarks: d.remarks || `Imported via Batch ${batch.batchNumber}`,
            createdBy: validUserId,
          })
          .returning();

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: trans.id,
          tableName: 'leave_transactions',
          action: 'INSERTED',
          newData: trans,
        });
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: LEAVE APPLICATIONS (DATED REQUESTS)
      // ----------------------------------------------------
      else if (importType === 'LEAVE_APPLICATIONS') {
        const empCode = String(d.employee_id || '').toUpperCase().trim();
        const emp = empObjMap.get(empCode) || findEmpFlexibly(empCode)?.emp;
        if (!emp) throw new Error(`Employee "${empCode}" not found in Employee Master.`);

        const ltCode = String(d.leave_type_code || '').toUpperCase().trim();
        const normFrom = normalizeDateStr(d.from_date);
        const normTo = d.to_date ? normalizeDateStr(d.to_date) : normFrom;
        const rowCheck = validateLeaveApplicationRow({
          employeeCode: empCode,
          leaveTypeCode: ltCode,
          fromDate: normFrom,
          toDate: normTo,
          rawIsHalfDay: d.is_half_day,
          rawHalfDayType: d.half_day_type,
          rawStatus: d.status,
        });
        if (!rowCheck.valid) {
          throw new Error(rowCheck.errors.map((e) => e.message).join(' | '));
        }

        // Load this employee's actual entitlement IDs so year & leave type always align with Employee Leave Balances Matrix
        const empEntRows = await db
          .select({
            leaveYearId: leaveEntitlements.leaveYearId,
            leaveTypeId: leaveEntitlements.leaveTypeId,
          })
          .from(leaveEntitlements)
          .where(eq(leaveEntitlements.employeeId, emp.id));
        const empEntitledYearIds = new Set(empEntRows.map((r) => r.leaveYearId));

        const targetYear = resolveLeaveYearForDate(
          allLeaveYears,
          rowCheck.fromDate,
          d.leave_year,
          emp.companyId,
          empEntitledYearIds
        );
        if (!targetYear) {
          throw new Error(`No leave year configured covering "${rowCheck.fromDate}".`);
        }

        const empEntitledLtIdsForYear = new Set(
          empEntRows.filter((r) => r.leaveYearId === targetYear.id).map((r) => r.leaveTypeId)
        );
        const leaveTypeObj = resolveLeaveTypeForCompany(
          allLeaveTypes,
          ltCode,
          emp.companyId,
          empEntitledLtIdsForYear
        );
        if (!leaveTypeObj) throw new Error(`Leave type "${ltCode}" not found.`);
        const leaveTypeId = leaveTypeObj.id;

        // Authoritative overlap guard right before insert
        const overlapCheck = await validateLeaveOverlap({
          employeeId: emp.id,
          fromDate: rowCheck.fromDate,
          toDate: rowCheck.toDate,
          isHalfDay: rowCheck.isHalfDay,
          halfDayType: rowCheck.halfDayType,
        });
        if (overlapCheck.hasOverlap) {
          throw new Error(
            overlapCheck.errorMessage ||
              `Overlapping leave already exists for ${empCode} (${rowCheck.fromDate} to ${rowCheck.toDate}).`
          );
        }

        // Compute itemized days (holidays, weekly offs, half-day, sandwich rule)
        const calc = await calculateEmployeeLeaveDays({
          emp,
          leaveTypeId,
          leaveYearId: targetYear.id,
          fromDate: rowCheck.fromDate,
          toDate: rowCheck.toDate,
          isHalfDay: rowCheck.isHalfDay,
          halfDayType: rowCheck.halfDayType,
        });

        const isApproved = rowCheck.status === 'APPROVED';
        const appNumber = buildBulkLeaveApplicationNumber(batch.batchNumber, row.rowNumber).slice(0, 24);
        const workingDaysStr = Number(calc.totalWorkingDays || 0).toFixed(2);
        const remarksText = String(d.remarks || `Imported via Bulk Upload Batch ${batch.batchNumber}`).trim();
        const reasonText = String(d.reason || `Bulk leave import (${batch.batchNumber})`).trim();
        const contactText = d.contact_during_leave ? String(d.contact_during_leave).trim().slice(0, 100) : null;
        const appStatus = isApproved ? 'APPROVED' : 'PENDING_APPROVAL';
        const appApprovalStatus = isApproved ? 'APPROVED' : 'PENDING';
        let currentStep = 'init leave_applications';

        let createdApp: any;
        try {
          createdApp = await db.transaction(async (tx) => {
            currentStep = `insert leave_applications (appNumber=${appNumber}[${appNumber.length}], status=${appStatus}[${appStatus.length}], halfDayType=${rowCheck.halfDayType}[${rowCheck.halfDayType.length}], contactLen=${contactText?.length || 0}, reasonLen=${reasonText.length}, approvalRemarksLen=${isApproved ? remarksText.length : 0})`;
            const [app] = await tx
              .insert(leaveApplications)
              .values({
                applicationNumber: appNumber,
                employeeId: emp.id,
                leaveTypeId,
                leaveYearId: targetYear.id,
                leavePolicyId: calc.appliedPolicy?.id || null,
                fromDate: rowCheck.fromDate,
                toDate: rowCheck.toDate,
                totalCalendarDays: calc.totalCalendarDays,
                workingDaysDeducted: workingDaysStr,
                isHalfDay: rowCheck.isHalfDay,
                halfDayType: rowCheck.halfDayType,
                isHourly: false,
                reason: reasonText,
                contactDuringLeave: contactText,
                status: appStatus,
                approvalStatus: appApprovalStatus,
                approvedBy: isApproved ? validUserId : null,
                approvedAt: isApproved ? new Date() : null,
                approvalRemarks: isApproved ? remarksText : null,
              })
              .returning();

            if (calc.days.length > 0) {
              currentStep = `insert leave_application_days (count=${calc.days.length})`;
              await tx.insert(leaveApplicationDays).values(
                calc.days.map((dayItem: any) => ({
                  applicationId: app.id,
                  leaveDate: dayItem.leaveDate,
                  dayType: String(dayItem.dayType || 'FULL_DAY').slice(0, 30),
                  leaveUnits: Number(dayItem.leaveUnits || 0).toFixed(2),
                  hours: Number(dayItem.hours || 0).toFixed(2),
                  isCounted: Boolean(dayItem.isCounted),
                  holidayOrOffReason: dayItem.holidayOrOffReason
                    ? String(dayItem.holidayOrOffReason).slice(0, 150)
                    : null,
                }))
              );
            }

            currentStep = `insert leave_approval_history (levelName=HR Bulk Upload[14], commentsLen=${remarksText.length})`;
            await tx.insert(leaveApprovalHistory).values({
              applicationId: app.id,
              approverId: validUserId,
              approverUserId: validUserId,
              levelOrder: 1,
              levelName: 'HR Bulk Upload',
              action: isApproved ? 'APPROVED' : 'SUBMITTED',
              comments: remarksText,
              previousStatus: 'PENDING_APPROVAL',
              newStatus: appStatus,
            });

            if (isApproved) {
              await applyApprovedLeaveEffectsInTx(tx, {
                app,
                leaveType: leaveTypeObj ? { leaveCode: leaveTypeObj.code } : { leaveCode: ltCode },
                employee: emp,
                actorUserId: validUserId,
                isDirectApproval: true,
                onStep: (s) => {
                  currentStep = s;
                },
              });
            } else {
              const workingDaysNum = Number(calc.totalWorkingDays || 0);
              if (workingDaysNum > 0) {
                currentStep = 'update leave_entitlements (pendingApproval)';
                await tx
                  .update(leaveEntitlements)
                  .set({
                    pendingApproval: sql`${leaveEntitlements.pendingApproval} + ${workingDaysNum}`,
                    updatedAt: new Date(),
                  })
                  .where(
                    and(
                      eq(leaveEntitlements.employeeId, emp.id),
                      eq(leaveEntitlements.leaveTypeId, leaveTypeId),
                      eq(leaveEntitlements.leaveYearId, targetYear.id)
                    )
                  );
              }
            }

            return app;
          });

          currentStep = 'insert bulk_import_records';
          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: createdApp.id,
            tableName: 'leave_applications',
            action: 'INSERTED',
            newData: {
              id: createdApp.id,
              applicationNumber: createdApp.applicationNumber,
              employeeId: emp.id,
              employeeCode: empCode,
              leaveTypeCode: leaveTypeObj?.code || ltCode,
              fromDate: rowCheck.fromDate,
              toDate: rowCheck.toDate,
              workingDaysDeducted: workingDaysStr,
              status: createdApp.status,
            },
          });
        } catch (stepErr: any) {
          throw new Error(`[${currentStep}] ${formatDatabaseError(stepErr)}`);
        }
        importedCount++;
      }

      // ----------------------------------------------------
      // MODULE: LOAN OPENING BALANCES & CARRY-FORWARDS
      // ----------------------------------------------------
      else if (importType === 'LOAN_OPENING_BALANCES') {
        const empCode = String(d.employee_id || '').toUpperCase().trim();
        const emp = empObjMap.get(empCode);
        if (!emp) throw new Error(`Employee "${empCode}" not found in master records.`);

        const targetFyCode = String(d.new_fiscal_year || '').toUpperCase().trim();
        const targetFyId = fyMap.get(targetFyCode);
        if (!targetFyId) throw new Error(`Target Fiscal Year "${d.new_fiscal_year}" not found.`);

        const prevFyCode = String(d.previous_fiscal_year || '').toUpperCase().trim();
        const prevFyId = prevFyCode ? fyMap.get(prevFyCode) : null;

        const ltCode = String(d.loan_type_code || '').toUpperCase().trim();
        let ltId = loanTypeMap.get(ltCode);
        if (!ltId) {
          const firstLt = Array.from(loanTypeMap.values())[0];
          if (firstLt) ltId = firstLt;
          else throw new Error(`Loan Type "${d.loan_type_code}" not found.`);
        }

        const origAmt = parseFloat(String(d.original_loan_amount || '0'));
        const prevRec = parseFloat(String(d.previous_recovery_amount || '0'));
        const openBal = parseFloat(String(d.opening_outstanding_balance || '0'));
        const monthlyInst = parseFloat(String(d.monthly_installment || '0'));
        const remInst = parseInt(String(d.remaining_installments || '0'), 10);
        const compId = emp.companyId || defaultCompanyId;

        const existingLoanRef = String(d.existing_loan_id || '').toUpperCase().trim();
        let targetLoan = existingLoanRef ? existingLoanMap.get(existingLoanRef) : null;

        if (targetLoan) {
          const [alreadyExists] = await db
            .select()
            .from(loanFiscalYearOpeningBalances)
            .where(
              and(
                eq(loanFiscalYearOpeningBalances.loanId, targetLoan.id),
                eq(loanFiscalYearOpeningBalances.fiscalYearId, targetFyId)
              )
            );

          if (alreadyExists) {
            if (importMode === 'INSERT_ONLY') {
              skippedCount++;
              continue;
            } else {
              await db
                .update(loanFiscalYearOpeningBalances)
                .set({
                  openingOutstandingBalance: String(openBal),
                  totalRecoveredPrior: String(prevRec),
                  monthlyInstallment: String(monthlyInst),
                  remainingInstallments: remInst,
                  updatedAt: new Date(),
                })
                .where(eq(loanFiscalYearOpeningBalances.id, alreadyExists.id));
              importedCount++;
              continue;
            }
          }

          // Link to existing loan: preserve original amount, update opening fiscal year reference & balance
          await db
            .update(employeeLoans)
            .set({
              outstandingBalance: String(openBal),
              openingFiscalYearId: targetFyId,
              remainingInstallments: remInst,
              installmentAmount: monthlyInst > 0 ? String(monthlyInst) : undefined,
              updatedAt: new Date(),
            })
            .where(eq(employeeLoans.id, targetLoan.id));
        } else {
          // Controlled Historical Loan registration for pre-HRMS running loan
          const loanNum = existingLoanRef || `LON-HIST-${new Date().getFullYear()}-${String(row.rowNumber).padStart(4, '0')}`;
          const [createdLoan] = await db
            .insert(employeeLoans)
            .values({
              companyId: compId,
              loanNumber: loanNum,
              employeeId: emp.id,
              loanTypeId: ltId,
              approvedAmount: String(origAmt),
              disbursedAmount: String(origAmt),
              totalPrincipal: String(origAmt),
              totalPayable: String(origAmt),
              totalRecovered: String(prevRec),
              historicalRecoveriesBeforeGoLive: String(prevRec),
              initialOpeningBalance: String(openBal),
              openingFiscalYearId: targetFyId,
              remainingPrincipal: String(openBal),
              outstandingBalance: String(openBal),
              tenureMonths: remInst || 12,
              installmentAmount: String(monthlyInst),
              totalInstallments: remInst || 12,
              paidInstallments: 0,
              remainingInstallments: remInst,
              disbursementDate: d.original_loan_date || '2026-06-30',
              disbursementReference: d.original_disbursement_ref || 'Historical Opening Import',
              loanStatus: openBal === 0 ? 'SETTLED' : 'ACTIVE',
              isHistorical: true,
              approvedBy: validUserId,
              approvedAt: new Date(),
            })
            .returning();

          targetLoan = createdLoan;
          existingLoanMap.set(loanNum.toUpperCase().trim(), createdLoan);

          await db.insert(bulkImportRecords).values({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            recordId: createdLoan.id,
            tableName: 'employee_loans',
            action: 'INSERTED',
            newData: createdLoan,
          });
        }

        // Generate or reconcile balanced repayment schedules so historical loans never over-recover
        const openBalNum = Math.max(0, roundLoanAmount(openBal));
        const openDateStr = d.opening_date || '2026-07-01';
        const startMonth = String(openDateStr).slice(0, 7);
        const existingSchedules = await db
          .select()
          .from(loanRepaymentSchedules)
          .where(eq(loanRepaymentSchedules.loanId, targetLoan.id));

        if (existingSchedules.length === 0 && openBalNum > 0.005) {
          const schPlan = buildBalancedRepaymentSchedulePlan({
            outstandingBalance: openBalNum,
            installmentAmount: monthlyInst,
            remainingInstallments: remInst,
            startMonth,
            paidInstallmentsCount: 0,
          });
          if (schPlan.rows.length > 0) {
            await db.insert(loanRepaymentSchedules).values(
              schPlan.rows.map((r) => ({
                companyId: compId,
                loanId: targetLoan.id,
                installmentNumber: r.installmentNumber,
                dueDate: r.dueDate,
                dueMonth: r.dueMonth,
                principalAmount: r.principalAmount.toFixed(2),
                interestAmount: '0.00',
                chargesAmount: '0.00',
                totalInstallmentAmount: r.totalInstallmentAmount.toFixed(2),
                installmentAmount: r.totalInstallmentAmount.toFixed(2),
                paidAmount: '0.00',
                paidPrincipal: '0.00',
                paidInterest: '0.00',
                paidCharges: '0.00',
                totalPaidAmount: '0.00',
                outstandingAmount: r.outstandingAmount.toFixed(2),
                status: 'SCHEDULED',
              }))
            );
            await db
              .update(employeeLoans)
              .set({
                remainingInstallments: schPlan.effectiveInstallmentCount,
                totalInstallments: schPlan.effectiveInstallmentCount,
                nextInstallmentDueDate: schPlan.rows[0].dueDate,
                nextInstallmentAmount: schPlan.rows[0].totalInstallmentAmount.toFixed(2),
                deductionStartMonth: startMonth,
                updatedAt: new Date(),
              })
              .where(eq(employeeLoans.id, targetLoan.id));
          }
        } else if (existingSchedules.length > 0) {
          const recPlan = reconcileExistingLoanSchedules({
            outstandingBalance: openBalNum,
            installmentAmount: monthlyInst,
            loanStatus: openBalNum <= 0.005 ? 'SETTLED' : 'ACTIVE',
            schedules: existingSchedules,
            startMonth,
          });
          if (recPlan.deleteIds.length > 0) {
            for (const delId of recPlan.deleteIds) {
              await db.delete(loanRepaymentSchedules).where(eq(loanRepaymentSchedules.id, delId));
            }
          }
          for (const upd of recPlan.updates) {
            await db
              .update(loanRepaymentSchedules)
              .set({
                principalAmount: upd.principalAmount,
                totalInstallmentAmount: upd.totalInstallmentAmount,
                installmentAmount: upd.installmentAmount,
                outstandingAmount: upd.outstandingAmount,
                ...(upd.status ? { status: upd.status } : {}),
                updatedAt: new Date(),
              })
              .where(eq(loanRepaymentSchedules.id, upd.id));
          }
          if (recPlan.inserts.length > 0) {
            await db.insert(loanRepaymentSchedules).values(
              recPlan.inserts.map((r) => ({
                companyId: compId,
                loanId: targetLoan.id,
                installmentNumber: r.installmentNumber,
                dueDate: r.dueDate,
                dueMonth: r.dueMonth,
                principalAmount: r.principalAmount.toFixed(2),
                interestAmount: '0.00',
                chargesAmount: '0.00',
                totalInstallmentAmount: r.totalInstallmentAmount.toFixed(2),
                installmentAmount: r.totalInstallmentAmount.toFixed(2),
                paidAmount: '0.00',
                paidPrincipal: '0.00',
                paidInterest: '0.00',
                paidCharges: '0.00',
                totalPaidAmount: '0.00',
                outstandingAmount: r.outstandingAmount.toFixed(2),
                status: 'SCHEDULED',
              }))
            );
          }
          await db
            .update(employeeLoans)
            .set({
              remainingInstallments: recPlan.effectiveRemainingInstallments,
              nextInstallmentDueDate: recPlan.nextDueDate,
              nextInstallmentAmount: recPlan.nextDueAmount.toFixed(2),
              updatedAt: new Date(),
            })
            .where(eq(employeeLoans.id, targetLoan.id));
        }

        const [createdOpening] = await db
          .insert(loanFiscalYearOpeningBalances)
          .values({
            companyId: compId,
            loanId: targetLoan.id,
            employeeId: emp.id,
            fiscalYearId: targetFyId,
            previousFiscalYearId: prevFyId || null,
            originalLoanAmount: String(origAmt),
            originalLoanDate: d.original_loan_date || null,
            originalDisbursementReference: d.original_disbursement_ref || null,
            totalRecoveredPrior: String(prevRec),
            openingOutstandingBalance: String(openBal),
            openingBalance: String(openBal),
            openingPrincipal: String(openBal),
            openingInterest: '0.00',
            openingBalanceDate: d.opening_date || '2026-07-01',
            monthlyInstallment: String(monthlyInst),
            remainingInstallments: remInst,
            currentFyRecovered: '0.00',
            closingOutstandingBalance: String(openBal),
            entryType: existingLoanRef ? 'GO_LIVE_MIGRATION' : 'HISTORICAL_REGISTRATION',
            carryForwardStatus: 'ACTIVE',
            status: 'APPROVED',
            isVerified: true,
            remarks: d.remarks || `Imported via Bulk Import Batch ${batch.batchNumber}`,
            enteredBy: validUserId,
            approvedBy: validUserId,
            approvedAt: new Date(),
          })
          .returning();

        await db.insert(bulkImportRecords).values({
          batchId: batch.id,
          rowNumber: row.rowNumber,
          recordId: createdOpening.id,
          tableName: 'loan_fiscal_year_opening_balances',
          action: 'INSERTED',
          newData: createdOpening,
        });
        importedCount++;
      } else {
        throw new Error(`Unsupported or unrecognized import entity type "${importType}".`);
      }
    } catch (err: any) {
      failedCount++;
      const readableError = formatDatabaseError(err);
      collectedRowErrors.push({ rowNumber: row.rowNumber, message: readableError });
      await db.insert(bulkImportErrors).values({
        batchId: batch.id,
        rowNumber: row.rowNumber,
        severity: 'ERROR',
        message: readableError,
      });
    }
  }

  // Pass 2: Resolve any same-batch reporting manager links where the manager appeared later in the spreadsheet
  if (importType === 'EMPLOYEE_MASTER' && pendingManagerLinks.length > 0) {
    for (const link of pendingManagerLinks) {
      try {
        const managerUuid = resolveManagerUuid(link.managerRef, link.employeeUuid);
        if (managerUuid) {
          await db
            .update(employees)
            .set({ reportingToEmployeeId: managerUuid, updatedAt: new Date(), updatedBy: validUserId })
            .where(eq(employees.id, link.employeeUuid));
          await db
            .update(employeeAssignments)
            .set({ reportingToEmployeeId: managerUuid })
            .where(and(eq(employeeAssignments.employeeId, link.employeeUuid), eq(employeeAssignments.isCurrent, true)));
        }
      } catch (linkErr) {
        console.warn(`[BulkImport] Notice: Pass-2 manager link failed for ${link.employeeUuid}:`, linkErr);
      }
    }
  }

  // 5. Finalize Batch Status
  const finalStatus =
    failedCount === 0
      ? 'COMPLETED'
      : importedCount > 0
      ? 'COMPLETED_WITH_ERRORS'
      : 'FAILED';

  const [updatedBatch] = await db
    .update(bulkImportBatches)
    .set({
      status: finalStatus,
      importedRows: importedCount,
      skippedRows: skippedCount,
      failedRows: failedCount,
      validRows: importedCount + skippedCount,
      errorRows: failedCount,
      completedAt: new Date(),
      summary: {
        total: safeValidRows.length,
        imported: importedCount,
        skipped: skippedCount,
        failed: failedCount,
      },
    })
    .where(eq(bulkImportBatches.id, batch.id))
    .returning();

  // 6. Log Audit
  await logAudit({
    userId: userId || undefined,
    action: 'IMPORT_CONFIRM',
    module: 'Bulk Data Import',
    tableName: 'bulk_import_batches',
    recordId: batch.id,
    newState: {
      batchNumber,
      importType,
      status: finalStatus,
      importedCount,
      failedCount,
      skippedCount,
    },
    ipAddress,
    userAgent,
  });

  const groupedErrorMap = new Map<string, { message: string; count: number; sampleRows: number[] }>();
  for (const errItem of collectedRowErrors) {
    const key = errItem.message || 'Unknown processing failure';
    const existing = groupedErrorMap.get(key);
    if (existing) {
      existing.count++;
      if (existing.sampleRows.length < 5) existing.sampleRows.push(errItem.rowNumber);
    } else {
      groupedErrorMap.set(key, { message: key, count: 1, sampleRows: [errItem.rowNumber] });
    }
  }
  const errorSummary = Array.from(groupedErrorMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  const sampleErrors = collectedRowErrors.slice(0, 20);

  return {
    ...updatedBatch,
    errorSummary,
    sampleErrors,
  };
}

// Rollback Handler
export async function rollbackImportBatch(params: {
  batchId: string;
  userId?: string | null;
  rollbackNotes?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const { batchId, userId, rollbackNotes = 'Administrative batch reversal', ipAddress, userAgent } = params;

  let validRollbackUserId: string | null = null;
  if (userId) {
    try {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
      if (u) validRollbackUserId = u.id;
    } catch {
      validRollbackUserId = null;
    }
  }

  const [batch] = await db
    .select()
    .from(bulkImportBatches)
    .where(eq(bulkImportBatches.id, batchId));

  if (!batch) {
    throw new Error('Import batch not found');
  }

  if (batch.isRolledBack) {
    throw new Error('This batch has already been rolled back.');
  }

  // Fetch all records generated by this batch
  const records = await db
    .select()
    .from(bulkImportRecords)
    .where(eq(bulkImportRecords.batchId, batchId));

  let reversedCount = 0;

  for (const rec of records) {
    try {
      if (rec.action === 'INSERTED') {
        if (rec.tableName === 'attendance_punches') {
          await db.delete(attendancePunches).where(eq(attendancePunches.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'daily_attendance') {
          await db.delete(dailyAttendance).where(eq(dailyAttendance.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'sections') {
          await db.delete(sections).where(eq(sections.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'job_positions') {
          await db.delete(jobPositions).where(eq(jobPositions.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'leave_types') {
          await db.delete(leaveTypes).where(eq(leaveTypes.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'cost_centres') {
          await db.delete(costCentres).where(eq(costCentres.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'employee_categories') {
          await db.delete(employeeCategories).where(eq(employeeCategories.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'salary_structures') {
          await db.delete(salaryStructures).where(eq(salaryStructures.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'employee_assignments') {
          await db.delete(employeeAssignments).where(eq(employeeAssignments.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'shift_rosters') {
          await db.delete(shiftRosters).where(eq(shiftRosters.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'leave_transactions') {
          // Revert leave ledger
          await db.delete(leaveTransactions).where(eq(leaveTransactions.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'leave_applications') {
          await db.transaction(async (tx) => {
            const [app] = await tx
              .select()
              .from(leaveApplications)
              .where(eq(leaveApplications.id, rec.recordId))
              .limit(1);
            if (!app) return;

            const workingDays = Number(app.workingDaysDeducted || 0);

            if (app.status === 'APPROVED') {
              if (workingDays > 0) {
                await tx
                  .update(leaveEntitlements)
                  .set({
                    consumed: sql`GREATEST(0, ${leaveEntitlements.consumed} - ${workingDays})`,
                    closingBalance: sql`${leaveEntitlements.closingBalance} + ${workingDays}`,
                    updatedAt: new Date(),
                  })
                  .where(
                    and(
                      eq(leaveEntitlements.employeeId, app.employeeId),
                      eq(leaveEntitlements.leaveTypeId, app.leaveTypeId),
                      eq(leaveEntitlements.leaveYearId, app.leaveYearId)
                    )
                  );
              }

              await tx
                .delete(leaveTransactions)
                .where(
                  and(
                    eq(leaveTransactions.referenceType, 'LEAVE_APPLICATION'),
                    eq(leaveTransactions.referenceId, app.id)
                  )
                );

              const appDays = await tx
                .select({ leaveDate: leaveApplicationDays.leaveDate })
                .from(leaveApplicationDays)
                .where(
                  and(
                    eq(leaveApplicationDays.applicationId, app.id),
                    eq(leaveApplicationDays.isCounted, true)
                  )
                );

              for (const dayRow of appDays) {
                await tx
                  .update(dailyAttendance)
                  .set({
                    attendanceStatus: 'ABSENT',
                    isLeave: false,
                    isHalfDay: false,
                    leaveTypeCode: null,
                    remarks: `Rolled back leave ${app.applicationNumber}`,
                    updatedAt: new Date(),
                  })
                  .where(
                    and(
                      eq(dailyAttendance.employeeId, app.employeeId),
                      eq(dailyAttendance.attendanceDate, dayRow.leaveDate),
                      eq(dailyAttendance.isLeave, true),
                      eq(dailyAttendance.isLocked, false)
                    )
                  );
              }
            } else if (app.status === 'PENDING_APPROVAL') {
              await releasePendingLeaveHold(tx, {
                employeeId: app.employeeId,
                leaveTypeId: app.leaveTypeId,
                leaveYearId: app.leaveYearId,
                workingDays,
              });
            }

            await tx.delete(leaveApplications).where(eq(leaveApplications.id, app.id));
          });
          reversedCount++;
        } else if (rec.tableName === 'loan_fiscal_year_opening_balances') {
          await db.delete(loanFiscalYearOpeningBalances).where(eq(loanFiscalYearOpeningBalances.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'employee_loans') {
          await db.delete(employeeLoans).where(eq(employeeLoans.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'employee_compensation') {
          await db.delete(employeeCompensation).where(eq(employeeCompensation.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'fuel_allocations') {
          await db.delete(fuelAllocations).where(eq(fuelAllocations.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'departments') {
          await db.delete(departments).where(eq(departments.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'designations') {
          await db.delete(designations).where(eq(designations.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'grades') {
          await db.delete(grades).where(eq(grades.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'shifts') {
          await db.delete(shifts).where(eq(shifts.id, rec.recordId));
          reversedCount++;
        } else if (rec.tableName === 'employees') {
          // Deactivate employee rather than hard delete if assignments exist
          await db
            .update(employees)
            .set({ status: 'INACTIVE', employmentStatus: 'INACTIVE' })
            .where(eq(employees.id, rec.recordId));
          reversedCount++;
        }
      }
    } catch (reversalErr) {
      console.warn(`Could not reverse record ${rec.recordId} on ${rec.tableName}:`, reversalErr);
    }
  }

  // Mark batch as rolled back
  const [updated] = await db
    .update(bulkImportBatches)
    .set({
      isRolledBack: true,
      status: 'ROLLED_BACK',
      rollbackNotes: `${rollbackNotes} (${reversedCount} records reversed)`,
      rolledBackAt: new Date(),
      rolledBackBy: validRollbackUserId,
    })
    .where(eq(bulkImportBatches.id, batchId))
    .returning();

  await logAudit({
    userId: userId || undefined,
    action: 'ROLLBACK',
    module: 'Bulk Data Import',
    tableName: 'bulk_import_batches',
    recordId: batchId,
    newState: {
      isRolledBack: true,
      reversedRecordsCount: reversedCount,
      notes: rollbackNotes,
    },
    ipAddress,
    userAgent,
  });

  return updated;
}
