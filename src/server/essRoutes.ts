import { Router, type Response } from 'express';
import { and, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { deduplicateSalarySlips } from '../utils/salarySlipDedup.ts';
import {
  employees,
  employeeAssignments,
  employeeContacts,
  employeeIdentityDocuments,
  employeeBankAccounts,
  employeeAddresses,
  employeeAttendanceSettings,
  employeeProfileChangeRequests,
  employeeHrServiceRequests,
  employeeEssPreferences,
  dailyAttendance,
  attendancePunches,
  attendanceLocations,
  attendanceRegularizations,
  attendanceAdjustments,
  attendanceOvertimeRecords,
  leaveApplications,
  leaveApplicationDays,
  leaveApprovalHistory,
  leaveEntitlements,
  leaveTypes,
  leaveYears,
  salarySlips,
  payrollPeriods,
  employeeDocuments,
  documentCategories,
  employeeLoans,
  loanTypes,
  loanApplications,
  benefitClaims,
  medicalClaims,
  erCases,
  trainingRequests,
  trainingPrograms,
  trainingParticipants,
  notifications,
  companies,
  departments,
  designations,
  grades,
  locations,
  shifts,
  users,
  holidays,
  reportingHierarchies,
} from '../db/schema.ts';
import { logAudit } from '../middleware/audit.ts';
import { type AuthRequest } from '../middleware/auth.ts';
import { QuizService } from './services/quizService.ts';
import { RequestTrackerService } from './services/requestTrackerService.ts';
import { processEmployeeDailyAttendance } from './attendanceEngine.ts';
import { isAttendanceDateLocked } from './services/integratedPeriodClosingService.ts';
import { calculateEmployeeLeaveDays, checkAttendanceConflict } from './leaveRoutes.ts';
import { validateLeaveOverlap } from './services/leaveOverlapService.ts';

export const essRouter = Router();

/**
 * Selects a single authoritative entitlement row per leave type for ESS views.
 * Prevents duplicate cards when an employee has balances across multiple leave years
 * or overlapping leave type definitions with the same code.
 */
function pickActiveEssLeaveBalances<
  T extends {
    leaveTypeId: string;
    leaveTypeCode?: string | null;
    entitlementStatus?: string | null;
    updatedAt?: Date | string | null;
    yearCompanyId?: string | null;
    yearIsCurrent?: boolean | null;
    yearStatus?: string | null;
    yearStartDate?: string | null;
  }
>(rows: T[], employeeCompanyId?: string | null): T[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const scoreRow = (r: T): [number, number, number, number, number, number] => [
    employeeCompanyId && r.yearCompanyId === employeeCompanyId ? 1 : 0,
    r.yearIsCurrent ? 1 : 0,
    String(r.yearStatus || '').toUpperCase() === 'OPEN' ? 1 : 0,
    String(r.entitlementStatus || '').toUpperCase() === 'ACTIVE' ? 1 : 0,
    r.yearStartDate ? Date.parse(String(r.yearStartDate)) || 0 : 0,
    r.updatedAt ? new Date(r.updatedAt as any).getTime() || 0 : 0,
  ];

  const isBetter = (candidate: T, existing: T): boolean => {
    const a = scoreRow(candidate);
    const b = scoreRow(existing);
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  };

  const bestByKey = new Map<string, T>();
  for (const row of rows) {
    const normCode = String(row.leaveTypeCode || '').trim().toUpperCase();
    const key = normCode || String(row.leaveTypeId);
    const prev = bestByKey.get(key);
    if (!prev || isBetter(row, prev)) {
      bestByKey.set(key, row);
    }
  }

  return Array.from(bestByKey.values()).sort((a, b) =>
    String(a.leaveTypeCode || a.leaveTypeId).localeCompare(String(b.leaveTypeCode || b.leaveTypeId))
  );
}

// ============================================================================
// HELPER: Resolve authenticated or impersonated ESS Employee
// ============================================================================
export async function resolveEssEmployee(req: AuthRequest) {
  const asEmployeeId = (req.query.asEmployeeId as string) || (req.headers['x-ess-employee-id'] as string);

  // Impersonation is STRICTLY restricted to SUPER_ADMIN and SYS_ADMIN
  const isSuperAdmin = req.dbUser?.isSuperAdmin || (req.effectiveAccess?.roles || []).some(
    (r: any) => r.roleCode === 'SUPER_ADMIN' || r.roleCode === 'SYS_ADMIN'
  );

  // If impersonation requested (ONLY allowed for super admins / sys admins)
  if (asEmployeeId && isSuperAdmin) {
    const [emp] = await db
      .select()
      .from(employees)
      .where(or(eq(employees.id, asEmployeeId), eq(employees.employeeId, asEmployeeId)))
      .limit(1);
    if (emp) return emp;
  }

  // Next, try matching by user's linked employeeId
  if (req.dbUser?.employeeId) {
    const [empByLinkedId] = await db
      .select()
      .from(employees)
      .where(or(eq(employees.id, req.dbUser.employeeId), eq(employees.employeeId, req.dbUser.employeeId)))
      .limit(1);
    if (empByLinkedId) return empByLinkedId;
  }

  // Direct database query on users table to ensure linked employee is resolved even if session cache was old
  if (req.dbUser?.id) {
    const [userRec] = await db
      .select({ employeeId: users.employeeId })
      .from(users)
      .where(eq(users.id, req.dbUser.id))
      .limit(1);
    if (userRec?.employeeId) {
      const [empByDb] = await db
        .select()
        .from(employees)
        .where(or(eq(employees.id, userRec.employeeId), eq(employees.employeeId, userRec.employeeId)))
        .limit(1);
      if (empByDb) return empByDb;
    }
  }

  // Next, try matching by userId
  if (req.dbUser?.id) {
    const [empByUser] = await db
      .select()
      .from(employees)
      .where(eq(employees.userId, req.dbUser.id))
      .limit(1);
    if (empByUser) return empByUser;
  }

  // Next, try matching by email
  if (req.dbUser?.email) {
    const [empByEmail] = await db
      .select()
      .from(employees)
      .where(
        or(
          ilike(employees.officialEmail, req.dbUser.email),
          ilike(employees.personalEmail, req.dbUser.email)
        )
      )
      .limit(1);
    if (empByEmail) return empByEmail;
  }

  // Fallback ONLY for Super Admin testing if no employee matched
  if (isSuperAdmin) {
    const [defaultEmp] = await db
      .select()
      .from(employees)
      .where(eq(employees.status, 'ACTIVE'))
      .orderBy(employees.employeeId)
      .limit(1);

    return defaultEmp || null;
  }

  return null;
}

// ============================================================================
// 1. ESS IDENTITY & PROFILE
// ============================================================================

// Get list of employees for persona/demo switcher (SUPER_ADMIN and SYS_ADMIN only)
essRouter.get('/employees-list', async (req: AuthRequest, res: Response) => {
  try {
    const isSuperAdmin = req.dbUser?.isSuperAdmin || (req.effectiveAccess?.roles || []).some(
      (r: any) => r.roleCode === 'SUPER_ADMIN' || r.roleCode === 'SYS_ADMIN'
    );

    if (!isSuperAdmin) {
      return res.json([]);
    }
    const list = await db
      .select({
        id: employees.id,
        employeeId: employees.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        officialEmail: employees.officialEmail,
        departmentId: employees.departmentId,
        designationId: employees.designationId,
        companyId: employees.companyId,
        status: employees.status,
      })
      .from(employees)
      .where(eq(employees.status, 'ACTIVE'))
      .orderBy(employees.employeeId)
      .limit(50);

    const deptMap = new Map();
    const desigMap = new Map();

    const depts = await db.select().from(departments);
    depts.forEach((d) => deptMap.set(d.id, d.departmentName));
    const desigs = await db.select().from(designations);
    desigs.forEach((d) => desigMap.set(d.id, d.designationName));

    const result = list.map((e) => ({
      ...e,
      fullName: `${e.firstName} ${e.lastName || ''}`.trim(),
      departmentName: e.departmentId ? deptMap.get(e.departmentId) : 'General',
      designationName: e.designationId ? desigMap.get(e.designationId) : 'Officer',
    }));

    res.json(result);
  } catch (error: any) {
    console.error('Error fetching ESS employees list:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch employees list' });
  }
});

// Get current ESS employee profile details
essRouter.get('/me', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'No employee record linked to current user account.' });
    }

    // Fetch related master records
    const [company] = emp.companyId ? await db.select().from(companies).where(eq(companies.id, emp.companyId)) : [null];
    const [dept] = emp.departmentId ? await db.select().from(departments).where(eq(departments.id, emp.departmentId)) : [null];
    const [desig] = emp.designationId ? await db.select().from(designations).where(eq(designations.id, emp.designationId)) : [null];
    const [grade] = emp.gradeId ? await db.select().from(grades).where(eq(grades.id, emp.gradeId)) : [null];
    const [location] = emp.locationId ? await db.select().from(locations).where(eq(locations.id, emp.locationId)) : [null];
    const [shift] = emp.shiftId ? await db.select().from(shifts).where(eq(shifts.id, emp.shiftId)) : [null];

    // Fetch reporting manager if any from reportingHierarchies
    let managerName = 'HR Operations';
    const [rep] = await db
      .select({ managerId: reportingHierarchies.reportsToEmployeeId })
      .from(reportingHierarchies)
      .where(and(eq(reportingHierarchies.employeeId, emp.id), eq(reportingHierarchies.status, 'ACTIVE')))
      .limit(1);

    if (rep?.managerId) {
      const [mgr] = await db.select().from(employees).where(eq(employees.id, rep.managerId));
      if (mgr) {
        managerName = `${mgr.firstName} ${mgr.lastName || ''}`.trim();
      }
    }

    // Fetch contacts, bank accounts, attendance settings, preferences, identity
    const [cnicDoc] = await db
      .select()
      .from(employeeIdentityDocuments)
      .where(and(eq(employeeIdentityDocuments.employeeId, emp.id), eq(employeeIdentityDocuments.documentType, 'CNIC')))
      .limit(1);
    const [contacts] = await db.select().from(employeeContacts).where(eq(employeeContacts.employeeId, emp.id));
    const [address] = await db.select().from(employeeAddresses).where(and(eq(employeeAddresses.employeeId, emp.id), eq(employeeAddresses.isCurrent, true)));
    const [bankAccount] = await db.select().from(employeeBankAccounts).where(eq(employeeBankAccounts.employeeId, emp.id));
    const [attSettings] = await db.select().from(employeeAttendanceSettings).where(eq(employeeAttendanceSettings.employeeId, emp.id));
    const [preferences] = await db.select().from(employeeEssPreferences).where(eq(employeeEssPreferences.employeeId, emp.id));

    res.json({
      employee: {
        id: emp.id,
        employeeId: emp.employeeId,
        firstName: emp.firstName,
        lastName: emp.lastName,
        fullName: `${emp.firstName} ${emp.lastName || ''}`.trim(),
        gender: emp.gender,
        dateOfBirth: emp.dateOfBirth,
        cnic: cnicDoc?.documentNumber || '42101-1234567-1',
        cnicExpiryDate: cnicDoc?.expiryDate || null,
        maritalStatus: emp.maritalStatus,
        bloodGroup: emp.bloodGroup,
        officialEmail: emp.officialEmail,
        personalEmail: emp.personalEmail,
        mobileNumber: emp.mobileNumber,
        joiningDate: emp.joiningDate,
        confirmationDate: emp.confirmationDate,
        employmentType: emp.employmentStatus || 'CONFIRMED',
        employmentCategory: 'Permanent Staff',
        status: emp.status,
        companyName: company?.companyName || 'Gifto Group',
        companyCode: company?.companyCode || 'GG',
        departmentName: dept?.departmentName || 'Operations',
        designationName: desig?.designationName || 'Staff Member',
        gradeName: grade?.gradeName || 'Standard',
        locationName: location?.locationName || 'Head Office Karachi',
        locationCoordinates: {
          latitude: location?.latitude ? Number(location.latitude) : 24.8607,
          longitude: location?.longitude ? Number(location.longitude) : 67.0011,
          geofenceRadiusMeters: location?.geofenceRadiusMeters || 500,
        },
        shiftName: shift?.shiftName || 'Standard Day Shift',
        shiftTimings: shift ? `${shift.startTime} - ${shift.endTime}` : '09:00 - 18:00',
        reportingManager: managerName,
        residentialAddress: address ? `${address.addressLine1}, ${address.city}` : 'Karachi, Pakistan',
        emergencyContact: contacts?.contactName ? `${contacts.contactName} (${contacts.mobile || ''})` : 'Not specified',
        bankDetails: bankAccount ? {
          bankName: bankAccount.bankName,
          accountTitle: bankAccount.accountTitle,
          accountNumber: bankAccount.accountNumber,
          iban: bankAccount.iban,
        } : null,
        attendancePermissions: {
          webInAllowed: attSettings ? attSettings.webInAllowed : true,
          webOutAllowed: attSettings ? attSettings.webOutAllowed : true,
          mobileInAllowed: attSettings ? attSettings.mobileInAllowed : true,
          mobileOutAllowed: attSettings ? attSettings.mobileOutAllowed : true,
          isOvertimeEligible: attSettings ? attSettings.isOvertimeEligible : true,
        },
        preferences: preferences || {
          preferredLanguage: 'en',
          emailNotifications: true,
          smsNotifications: false,
          whatsappNotifications: true,
        },
      },
    });
  } catch (error: any) {
    console.error('Error in /api/ess/me:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch ESS employee profile' });
  }
});

// ============================================================================
// 2. MY DASHBOARD OVERVIEW
// ============================================================================
essRouter.get('/dashboard', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Today's attendance
    const [todayAttendance] = await db
      .select()
      .from(dailyAttendance)
      .where(and(eq(dailyAttendance.employeeId, emp.id), eq(dailyAttendance.attendanceDate, todayStr)));

    // Latest raw punch today
    const todayPunches = await db
      .select()
      .from(attendancePunches)
      .where(and(eq(attendancePunches.employeeId, emp.id), eq(attendancePunches.punchDate, todayStr)))
      .orderBy(desc(attendancePunches.punchTime));

    // Leave Balances / Entitlements (scoped to current/active leave year & deduplicated by leave type)
    const rawBalances = await db
      .select({
        balanceId: leaveEntitlements.id,
        leaveTypeId: leaveEntitlements.leaveTypeId,
        leaveYearId: leaveEntitlements.leaveYearId,
        leaveTypeName: leaveTypes.leaveName,
        leaveTypeCode: leaveTypes.leaveCode,
        totalEntitled: leaveEntitlements.entitledDays,
        usedDays: leaveEntitlements.consumed,
        remainingDays: leaveEntitlements.closingBalance,
        entitlementStatus: leaveEntitlements.status,
        updatedAt: leaveEntitlements.updatedAt,
        yearCompanyId: leaveYears.companyId,
        yearIsCurrent: leaveYears.isCurrent,
        yearStatus: leaveYears.status,
        yearStartDate: leaveYears.startDate,
      })
      .from(leaveEntitlements)
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .leftJoin(leaveYears, eq(leaveEntitlements.leaveYearId, leaveYears.id))
      .where(eq(leaveEntitlements.employeeId, emp.id));

    const balances = pickActiveEssLeaveBalances(rawBalances, emp.companyId);

    // Pending Leave Applications
    const pendingLeaves = await db
      .select()
      .from(leaveApplications)
      .where(and(eq(leaveApplications.employeeId, emp.id), eq(leaveApplications.status, 'PENDING_APPROVAL')))
      .orderBy(desc(leaveApplications.createdAt))
      .limit(5);

    // Latest Finalized Salary Slip
    const [latestSlip] = await db
      .select({
        id: salarySlips.id,
        slipNumber: salarySlips.slipNumber,
        periodId: salarySlips.payrollPeriodId,
        grossSalary: salarySlips.grossEarnings,
        totalDeductions: salarySlips.totalDeductions,
        netSalary: salarySlips.netSalary,
        isFinalized: salarySlips.isPublished,
        paymentStatus: salarySlips.paymentMethod,
        periodName: payrollPeriods.periodName,
      })
      .from(salarySlips)
      .leftJoin(payrollPeriods, eq(salarySlips.payrollPeriodId, payrollPeriods.id))
      .where(and(eq(salarySlips.employeeId, emp.id), eq(salarySlips.isPublished, true)))
      .orderBy(desc(salarySlips.createdAt))
      .limit(1);

    // Active Loans Summary
    const activeLoans = await db
      .select()
      .from(employeeLoans)
      .where(and(eq(employeeLoans.employeeId, emp.id), eq(employeeLoans.loanStatus, 'ACTIVE')));

    let totalLoanAmount = 0;
    let totalOutstanding = 0;
    let totalMonthlyInstallment = 0;
    activeLoans.forEach((l) => {
      totalLoanAmount += Number(l.approvedAmount || l.totalPrincipal || 0);
      totalOutstanding += Number(l.outstandingBalance || 0);
      totalMonthlyInstallment += Number(l.installmentAmount || 0);
    });

    // Unread Notifications Count
    const unreadNotifs = await db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(and(eq(notifications.employeeId, emp.id), eq(notifications.isRead, false)));

    // Pending Requests Count (Aggregated across modules)
    const [pendingRegs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendanceRegularizations)
      .where(and(eq(attendanceRegularizations.employeeId, emp.id), eq(attendanceRegularizations.status, 'PENDING')));

    const [pendingProfileChanges] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employeeProfileChangeRequests)
      .where(and(eq(employeeProfileChangeRequests.employeeId, emp.id), eq(employeeProfileChangeRequests.status, 'PENDING')));

    const [pendingHrReqs] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employeeHrServiceRequests)
      .where(and(eq(employeeHrServiceRequests.employeeId, emp.id), eq(employeeHrServiceRequests.status, 'PENDING')));

    res.json({
      employeeId: emp.employeeId,
      fullName: `${emp.firstName} ${emp.lastName || ''}`.trim(),
      attendance: {
        todayStatus: todayAttendance?.attendanceStatus || (todayPunches.length > 0 ? 'PUNCHED' : 'NOT_MARKED'),
        firstIn: todayAttendance?.firstPunchIn || (todayPunches.length > 0 ? todayPunches[todayPunches.length - 1].punchTime : null),
        lastOut: todayAttendance?.lastPunchOut || (todayPunches.length > 1 ? todayPunches[0].punchTime : null),
        workedMinutes: todayAttendance?.actualWorkMinutes || 0,
        lateMinutes: todayAttendance?.lateMinutes || 0,
        punchesCount: todayPunches.length,
      },
      leave: {
        balances: balances.map((b) => ({
          type: b.leaveTypeName,
          code: b.leaveTypeCode,
          entitled: Number(b.totalEntitled || 0),
          used: Number(b.usedDays || 0),
          remaining: Number(b.remainingDays || 0),
        })),
        pendingCount: pendingLeaves.length,
      },
      payroll: latestSlip
        ? {
            periodName: latestSlip.periodName || 'Current Month',
            netSalary: Number(latestSlip.netSalary || 0),
            grossSalary: Number(latestSlip.grossSalary || 0),
            totalDeductions: Number(latestSlip.totalDeductions || 0),
            paymentStatus: latestSlip.paymentStatus || 'PROCESSED',
          }
        : null,
      loans: {
        activeCount: activeLoans.length,
        totalAmount: totalLoanAmount,
        outstandingBalance: totalOutstanding,
        monthlyInstallment: totalMonthlyInstallment,
      },
      requests: {
        pendingLeaves: pendingLeaves.length,
        pendingRegularizations: Number(pendingRegs?.count || 0),
        pendingProfileChanges: Number(pendingProfileChanges?.count || 0),
        pendingHrRequests: Number(pendingHrReqs?.count || 0),
        totalPending:
          pendingLeaves.length +
          Number(pendingRegs?.count || 0) +
          Number(pendingProfileChanges?.count || 0) +
          Number(pendingHrReqs?.count || 0),
      },
      unreadNotificationsCount: Number(unreadNotifs[0]?.count || 0),
    });
  } catch (error: any) {
    console.error('Error in /api/ess/dashboard:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch dashboard data' });
  }
});

// ============================================================================
// 3. ATTENDANCE & GPS PUNCH
// ============================================================================
essRouter.post('/attendance/punch', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const { punchType = 'CHECK_IN', latitude, longitude, accuracy, source = 'ESS_WEB', deviceInfo } = req.body;

    // Check permissions
    const [attSettings] = await db
      .select()
      .from(employeeAttendanceSettings)
      .where(eq(employeeAttendanceSettings.employeeId, emp.id));

    if (attSettings) {
      if ((punchType === 'CHECK_IN' || punchType === 'IN') && attSettings.webInAllowed === false && source === 'ESS_WEB') {
        return res.status(403).json({ error: 'Web Check-In is not permitted for your profile.' });
      }
      if ((punchType === 'CHECK_OUT' || punchType === 'OUT') && attSettings.webOutAllowed === false && source === 'ESS_WEB') {
        return res.status(403).json({ error: 'Web Check-Out is not permitted for your profile.' });
      }
    }

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const lockCheck = await isAttendanceDateLocked(emp.companyId, todayStr);
    if (lockCheck.isLocked) {
      return res.status(403).json({
        error: `Attendance Period Locked: Payroll & Attendance for ${lockCheck.periodName || todayStr} have been closed. Punches for this date are locked.`,
      });
    }

    // Check geofence if coordinates are provided
    let isWithinGeofence = true;
    let locationMatchName = 'Online Punch';
    let distanceMeters: number | null = null;

    if (latitude && longitude) {
      // Find employee's assigned plant location
      let plantLat = 24.8607;
      let plantLon = 67.0011;
      let plantRadius = 500;
      let plantName = 'Head Office Karachi';

      if (emp.locationId) {
        const [loc] = await db.select().from(locations).where(eq(locations.id, emp.locationId));
        if (loc) {
          plantLat = loc.latitude ? Number(loc.latitude) : plantLat;
          plantLon = loc.longitude ? Number(loc.longitude) : plantLon;
          plantRadius = loc.geofenceRadiusMeters || plantRadius;
          plantName = loc.locationName;
        }
      }

      // Calculate Haversine distance
      const R = 6371e3; // metres
      const φ1 = (Number(latitude) * Math.PI) / 180;
      const φ2 = (plantLat * Math.PI) / 180;
      const Δφ = ((plantLat - Number(latitude)) * Math.PI) / 180;
      const Δλ = ((plantLon - Number(longitude)) * Math.PI) / 180;

      const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      distanceMeters = Math.round(R * c);

      isWithinGeofence = distanceMeters <= plantRadius;
      locationMatchName = isWithinGeofence ? plantName : `Remote / Off-Site (${distanceMeters}m from ${plantName})`;
    }

    // Insert Raw Punch into Layer 1 immutable table
    const [punch] = await db
      .insert(attendancePunches)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        punchTime: now,
        punchDate: todayStr,
        punchType: punchType === 'CHECK_OUT' || punchType === 'OUT' ? 'CHECK_OUT' : 'CHECK_IN',
        punchSource: source || 'ESS_WEB',
        latitude: latitude ? String(latitude) : null,
        longitude: longitude ? String(longitude) : null,
        locationAccuracy: accuracy ? String(accuracy) : null,
        rawReference: JSON.stringify({
          deviceInfo,
          geofenceVerified: isWithinGeofence,
          distanceMeters,
          locationMatch: locationMatchName,
        }),
      })
      .returning();

    // Trigger authoritative daily attendance processing engine
    const attendanceResult = await processEmployeeDailyAttendance(emp.id, todayStr, req.dbUser?.id);

    // Audit log
    await logAudit({
      userId: req.dbUser?.id,
      action: 'CREATE',
      module: 'Attendance',
      tableName: 'attendance_punches',
      recordId: punch.id,
      newState: { punchId: punch.id, punchType, isWithinGeofence, distanceMeters, todayStr },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({
      message: `Punch ${punchType} recorded successfully`,
      punch,
      dailyAttendance: attendanceResult,
      locationMatch: locationMatchName,
      isWithinGeofence,
      distanceMeters,
      serverTime: now.toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/ess/attendance/punch:', error);
    res.status(500).json({ error: error.message || 'Failed to record attendance punch' });
  }
});

// Attendance History for the employee
essRouter.get('/attendance/history', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const { month, year } = req.query;
    const now = new Date();
    const targetYear = year ? Number(year) : now.getFullYear();
    const targetMonth = month ? Number(month) : now.getMonth() + 1;

    const startDate = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
    const lastDay = new Date(targetYear, targetMonth, 0).getDate();
    const endDate = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const records = await db
      .select()
      .from(dailyAttendance)
      .where(
        and(
          eq(dailyAttendance.employeeId, emp.id),
          gte(dailyAttendance.attendanceDate, startDate),
          lte(dailyAttendance.attendanceDate, endDate)
        )
      )
      .orderBy(desc(dailyAttendance.attendanceDate));

    // Summary calculations
    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let leaveCount = 0;
    let weeklyOffCount = 0;
    let totalWorkedMinutes = 0;
    let totalLateMinutes = 0;
    let totalOtMinutes = 0;

    records.forEach((r) => {
      if (r.attendanceStatus === 'PRESENT') presentCount++;
      else if (r.attendanceStatus === 'LATE') {
        presentCount++;
        lateCount++;
      } else if (r.attendanceStatus === 'ABSENT') absentCount++;
      else if (r.attendanceStatus === 'ON_LEAVE') leaveCount++;
      else if (r.attendanceStatus === 'WEEKLY_OFF') weeklyOffCount++;

      totalWorkedMinutes += Number(r.actualWorkMinutes || 0);
      totalLateMinutes += Number(r.lateMinutes || 0);
      totalOtMinutes += Number(r.overtimeMinutes || 0);
    });

    res.json({
      records,
      summary: {
        presentDays: presentCount,
        lateDays: lateCount,
        absentDays: absentCount,
        leaveDays: leaveCount,
        weeklyOffDays: weeklyOffCount,
        totalWorkedHours: (totalWorkedMinutes / 60).toFixed(1),
        totalLateMinutes,
        totalOvertimeHours: (totalOtMinutes / 60).toFixed(1),
      },
    });
  } catch (error: any) {
    console.error('Error in /api/ess/attendance/history:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch attendance history' });
  }
});

// ============================================================================
// 4. MY LEAVE & APPLICATIONS
// ============================================================================
essRouter.get('/leave/overview', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Leave Balances / Entitlements (scoped to current/active leave year & deduplicated by leave type)
    const rawBalances = await db
      .select({
        id: leaveEntitlements.id,
        leaveTypeId: leaveEntitlements.leaveTypeId,
        leaveYearId: leaveEntitlements.leaveYearId,
        typeName: leaveTypes.leaveName,
        typeCode: leaveTypes.leaveCode,
        isPaid: sql<boolean>`${leaveTypes.paidOrUnpaid} = 'PAID'`,
        totalEntitled: leaveEntitlements.entitledDays,
        usedDays: leaveEntitlements.consumed,
        remainingDays: leaveEntitlements.closingBalance,
        entitlementStatus: leaveEntitlements.status,
        updatedAt: leaveEntitlements.updatedAt,
        yearCompanyId: leaveYears.companyId,
        yearIsCurrent: leaveYears.isCurrent,
        yearStatus: leaveYears.status,
        yearStartDate: leaveYears.startDate,
        leaveTypeCode: leaveTypes.leaveCode,
      })
      .from(leaveEntitlements)
      .innerJoin(leaveTypes, eq(leaveEntitlements.leaveTypeId, leaveTypes.id))
      .leftJoin(leaveYears, eq(leaveEntitlements.leaveYearId, leaveYears.id))
      .where(eq(leaveEntitlements.employeeId, emp.id));

    const balances = pickActiveEssLeaveBalances(rawBalances, emp.companyId).map(
      ({ entitlementStatus: _es, updatedAt: _ua, yearCompanyId: _yc, yearIsCurrent: _yi, yearStatus: _ys, yearStartDate: _yd, leaveTypeCode: _ltc, ...rest }) => rest
    );

    // Leave Applications
    const applications = await db
      .select({
        id: leaveApplications.id,
        applicationNumber: leaveApplications.applicationNumber,
        leaveTypeId: leaveApplications.leaveTypeId,
        typeName: leaveTypes.leaveName,
        fromDate: leaveApplications.fromDate,
        toDate: leaveApplications.toDate,
        totalCalendarDays: leaveApplications.totalCalendarDays,
        workingDaysDeducted: leaveApplications.workingDaysDeducted,
        isHalfDay: leaveApplications.isHalfDay,
        halfDayType: leaveApplications.halfDayType,
        reason: leaveApplications.reason,
        supportingDocumentUrl: leaveApplications.supportingDocumentUrl,
        supportingDocumentName: leaveApplications.supportingDocumentName,
        status: leaveApplications.status,
        rejectionReason: leaveApplications.rejectionReason,
        createdAt: leaveApplications.createdAt,
      })
      .from(leaveApplications)
      .innerJoin(leaveTypes, eq(leaveApplications.leaveTypeId, leaveTypes.id))
      .where(eq(leaveApplications.employeeId, emp.id))
      .orderBy(desc(leaveApplications.createdAt));

    // Upcoming Holidays for leave calendar
    const holidaysList = await db
      .select()
      .from(holidays)
      .where(gte(holidays.holidayDate, new Date().toISOString().split('T')[0]))
      .orderBy(holidays.holidayDate)
      .limit(10);

    res.json({ employeeId: emp.id, balances, applications, holidays: holidaysList });
  } catch (error: any) {
    console.error('Error in /api/ess/leave/overview:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch leave overview' });
  }
});

// Preview leave days (policy-aware: holidays, weekly offs, and sandwich rule)
essRouter.post('/leave/calculate-days', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    const { leaveTypeId, startDate, endDate, isHalfDay, halfDayType = 'NONE' } = req.body;
    if (!leaveTypeId || !startDate || !endDate) {
      return res.status(400).json({ error: 'Leave type, start date, and end date are required.' });
    }
    const calc = await calculateEmployeeLeaveDays({
      emp,
      leaveTypeId,
      fromDate: startDate,
      toDate: endDate,
      isHalfDay: Boolean(isHalfDay),
      halfDayType: isHalfDay ? halfDayType : 'NONE',
    });
    res.json({
      totalCalendarDays: calc.totalCalendarDays,
      workingDaysDeducted: calc.totalWorkingDays,
      sandwichDaysCount: calc.sandwichDaysCount,
      appliedPolicy: calc.appliedPolicy
        ? {
            id: calc.appliedPolicy.id,
            policyName: calc.appliedPolicy.policyName,
            sandwichRuleEnabled: Boolean(calc.appliedPolicy.sandwichRuleEnabled),
            sandwichRuleScope: calc.appliedPolicy.sandwichRuleScope || 'BOTH',
            sandwichCountingMode: calc.appliedPolicy.sandwichCountingMode || 'BETWEEN_LEAVE_DAYS',
          }
        : null,
      days: calc.days,
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to calculate leave days' });
  }
});

// Apply for Leave
essRouter.post('/leave/apply', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const {
      leaveTypeId,
      startDate,
      endDate,
      isHalfDay,
      halfDayType = 'NONE',
      reason,
      documentUrl,
      supportingDocumentUrl,
      supportingDocumentName,
    } = req.body;

    if (!leaveTypeId || !startDate || !endDate || !reason) {
      return res.status(400).json({ error: 'Please provide leave type, start date, end date, and reason.' });
    }

    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
      return res.status(400).json({ error: 'End date must be on or after start date.' });
    }

    // Fetch active leave year first
    let leaveYearId: string;
    const [currYear] = await db
      .select()
      .from(leaveYears)
      .where(and(eq(leaveYears.companyId, emp.companyId), eq(leaveYears.isCurrent, true)))
      .limit(1);

    if (currYear) {
      leaveYearId = currYear.id;
    } else {
      const [anyYear] = await db.select().from(leaveYears).limit(1);
      if (anyYear) {
        leaveYearId = anyYear.id;
      } else {
        const [newYear] = await db
          .insert(leaveYears)
          .values({
            companyId: emp.companyId,
            yearCode: `LY-${new Date().getFullYear()}`,
            yearName: `Leave Year ${new Date().getFullYear()}`,
            startDate: `${new Date().getFullYear()}-01-01`,
            endDate: `${new Date().getFullYear()}-12-31`,
            isCurrent: true,
          })
          .returning();
        leaveYearId = newYear.id;
      }
    }

    const calcBreakdown = await calculateEmployeeLeaveDays({
      emp,
      leaveTypeId,
      leaveYearId,
      fromDate: startDate,
      toDate: endDate,
      isHalfDay: Boolean(isHalfDay),
      halfDayType,
    });
    const daysToInsert = calcBreakdown.days;
    const dayCount = calcBreakdown.totalWorkingDays;
    const appliedPolicyId = calcBreakdown.appliedPolicy?.id || null;

    const effectiveIsHalfDay = Boolean(isHalfDay || (halfDayType && halfDayType !== 'NONE'));

    const overlapResult = await validateLeaveOverlap({
      employeeId: emp.id,
      fromDate: startDate,
      toDate: endDate,
      isHalfDay: effectiveIsHalfDay,
      halfDayType: effectiveIsHalfDay ? (halfDayType || 'FIRST_HALF') : 'NONE',
    });
    if (overlapResult.hasOverlap) {
      return res.status(400).json({
        error: overlapResult.errorMessage || 'Overlapping leave application exists for the selected dates.',
      });
    }

    const attConflict = await checkAttendanceConflict(emp.id, startDate, endDate, effectiveIsHalfDay);
    if (attConflict.hasConflict) {
      return res.status(400).json({
        error: attConflict.message || 'Attendance is already marked on one or more selected dates.',
      });
    }

    const [lt] = await db.select().from(leaveTypes).where(eq(leaveTypes.id, leaveTypeId)).limit(1);
    const [balance] = await db
      .select()
      .from(leaveEntitlements)
      .where(
        and(
          eq(leaveEntitlements.employeeId, emp.id),
          eq(leaveEntitlements.leaveTypeId, leaveTypeId),
          eq(leaveEntitlements.leaveYearId, leaveYearId)
        )
      );

    if (
      lt &&
      lt.paidOrUnpaid !== 'UNPAID' &&
      !lt.allowNegativeBalance &&
      balance &&
      Number(balance.closingBalance) < dayCount
    ) {
      return res.status(400).json({
        error: `Insufficient leave balance. You have ${balance.closingBalance} days remaining, but requested ${dayCount} days.`,
      });
    }

    const appNumber = `LA-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;

    const newApp = await db.transaction(async (tx) => {
      const [createdApp] = await tx
        .insert(leaveApplications)
        .values({
          employeeId: emp.id,
          leaveTypeId,
          leaveYearId,
          leavePolicyId: appliedPolicyId,
          applicationNumber: appNumber,
          fromDate: startDate,
          toDate: endDate,
          totalCalendarDays: daysToInsert.length,
          workingDaysDeducted: String(dayCount.toFixed(2)),
          isHalfDay: !!isHalfDay,
          halfDayType: halfDayType || 'NONE',
          reason,
          supportingDocumentUrl: supportingDocumentUrl || documentUrl || null,
          supportingDocumentName: supportingDocumentName || null,
          status: 'PENDING_APPROVAL',
          approvalStatus: 'PENDING',
        })
        .returning();

      for (const day of daysToInsert) {
        await tx.insert(leaveApplicationDays).values({
          applicationId: createdApp.id,
          leaveDate: day.leaveDate,
          dayType: day.dayType,
          leaveUnits: String(day.leaveUnits),
          hours: String(day.hours || '0.00'),
          isCounted: day.isCounted,
          holidayOrOffReason: day.holidayOrOffReason,
        });
      }

      if (balance) {
        await tx
          .update(leaveEntitlements)
          .set({
            pendingApproval: sql`${leaveEntitlements.pendingApproval} + ${dayCount}`,
            updatedAt: new Date(),
          })
          .where(eq(leaveEntitlements.id, balance.id));
      }

      await tx.insert(leaveApprovalHistory).values({
        applicationId: createdApp.id,
        approverId: req.dbUser?.id || null,
        approverUserId: req.dbUser?.id || null,
        levelOrder: 1,
        levelName: 'Line Manager Endorsement',
        action: 'SUBMITTED',
        comments: 'Application submitted via Employee Self-Service',
        previousStatus: 'DRAFT',
        newStatus: 'PENDING_APPROVAL',
        actionDate: new Date(),
      });

      return createdApp;
    });

    // Create notification
    await db.insert(notifications).values({
      companyId: emp.companyId,
      employeeId: emp.id,
      title: 'Leave Application Submitted',
      message: `Your leave request ${appNumber} for ${dayCount} day(s) from ${startDate} to ${endDate} has been submitted for approval.`,
      type: 'INFO',
      actionUrl: '/ess-leave',
    });

    res.status(201).json({ message: 'Leave application submitted successfully', application: newApp });
  } catch (error: any) {
    console.error('Error applying for leave:', error);
    res.status(500).json({ error: error.message || 'Failed to submit leave application' });
  }
});

// Cancel Leave Application
essRouter.post('/leave/cancel/:id', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const { id } = req.params;
    const [app] = await db
      .select()
      .from(leaveApplications)
      .where(and(eq(leaveApplications.id, id), eq(leaveApplications.employeeId, emp.id)));

    if (!app) {
      return res.status(404).json({ error: 'Leave application not found' });
    }

    if (app.status !== 'PENDING_APPROVAL' && app.status !== 'SUBMITTED') {
      return res.status(400).json({ error: 'Only pending leave applications can be cancelled.' });
    }

    const result = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(leaveApplications)
        .set({
          status: 'CANCELLED',
          cancellationStatus: 'APPROVED',
          cancellationDate: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(leaveApplications.id, id),
            eq(leaveApplications.employeeId, emp.id),
            inArray(leaveApplications.status, ['PENDING_APPROVAL', 'SUBMITTED'])
          )
        )
        .returning();

      if (!updated) return null;

      await tx
        .update(leaveEntitlements)
        .set({
          pendingApproval: sql`GREATEST(0, ${leaveEntitlements.pendingApproval} - ${Number(updated.workingDaysDeducted || 0)})`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(leaveEntitlements.employeeId, updated.employeeId),
            eq(leaveEntitlements.leaveTypeId, updated.leaveTypeId),
            eq(leaveEntitlements.leaveYearId, updated.leaveYearId)
          )
        );

      return updated;
    });

    if (!result) {
      return res.status(409).json({ error: 'Only pending leave applications can be cancelled.' });
    }

    res.json({ message: 'Leave application cancelled successfully', application: result });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to cancel leave application' });
  }
});

// ============================================================================
// 5. ATTENDANCE REGULARIZATION
// ============================================================================
essRouter.get('/regularization', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const requests = await db
      .select()
      .from(attendanceRegularizations)
      .where(eq(attendanceRegularizations.employeeId, emp.id))
      .orderBy(desc(attendanceRegularizations.createdAt));

    res.json({ requests });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch regularizations' });
  }
});

essRouter.post('/regularization/apply', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const {
      attendanceDate,
      regularizationType = 'MISSING_PUNCH',
      proposedInTime,
      proposedOutTime,
      reason,
      supportingDocumentUrl,
    } = req.body;

    if (!attendanceDate || !reason) {
      return res.status(400).json({ error: 'Attendance date and reason are required.' });
    }

    // Get current attendance for reference
    const [currentAtt] = await db
      .select()
      .from(dailyAttendance)
      .where(and(eq(dailyAttendance.employeeId, emp.id), eq(dailyAttendance.attendanceDate, attendanceDate)));

    const [reg] = await db
      .insert(attendanceRegularizations)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        attendanceDate,
        dailyAttendanceId: currentAtt?.id || null,
        regularizationType: regularizationType || 'MISSING_IN',
        requestedIn: proposedInTime ? String(proposedInTime).slice(0, 10) : null,
        requestedOut: proposedOutTime ? String(proposedOutTime).slice(0, 10) : null,
        reason,
        supportingDocumentUrl: supportingDocumentUrl || null,
        status: 'SUBMITTED',
        requestedBy: (req as any).dbUser?.id || null,
      })
      .returning();

    res.status(201).json({ message: 'Regularization request submitted successfully', request: reg });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit regularization' });
  }
});

// ============================================================================
// 6. OVERTIME
// ============================================================================
essRouter.get('/overtime', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const records = await db
      .select()
      .from(attendanceOvertimeRecords)
      .where(eq(attendanceOvertimeRecords.employeeId, emp.id))
      .orderBy(desc(attendanceOvertimeRecords.overtimeDate));

    let totalOtMinutes = 0;
    records.forEach((r) => {
      totalOtMinutes += (Number(r.approvedHours || 0) > 0 ? Number(r.approvedHours) : Number(r.requestedHours || 0)) * 60;
    });

    res.json({
      records,
      summary: {
        totalOtHours: (totalOtMinutes / 60).toFixed(1),
        recordsCount: records.length,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch overtime records' });
  }
});

essRouter.post('/overtime/request', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { requestedDate, expectedHours, reason, remarks } = req.body;
    if (!requestedDate || !expectedHours || !reason) {
      return res.status(400).json({ error: 'Date, expected hours, and reason are required.' });
    }

    const otMinutes = Math.round(Number(expectedHours) * 60);

    const [otRec] = await db
      .insert(attendanceOvertimeRecords)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        overtimeDate: requestedDate,
        overtimeType: 'NORMAL_DAY',
        eligibleMinutes: otMinutes,
        eligibleHours: Number(expectedHours).toFixed(2),
        requestedHours: Number(expectedHours).toFixed(2),
        approvedHours: '0.00',
        rateMultiplier: '1.50',
        status: 'REQUESTED',
        approvalRemarks: `${reason} - ${remarks || ''}`.trim(),
      })
      .returning();

    res.status(201).json({ message: 'Prior overtime approval request submitted', record: otRec });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to request overtime' });
  }
});

// ============================================================================
// 7. MY SALARY SLIPS
// ============================================================================
essRouter.get('/salary-slips', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const slips = await db
      .select({
        id: salarySlips.id,
        slipNumber: salarySlips.slipNumber,
        periodId: salarySlips.payrollPeriodId,
        periodName: payrollPeriods.periodName,
        startDate: payrollPeriods.startDate,
        endDate: payrollPeriods.endDate,
        grossSalary: salarySlips.grossEarnings,
        totalDeductions: salarySlips.totalDeductions,
        netSalary: salarySlips.netSalary,
        paymentStatus: salarySlips.paymentMethod,
        isFinalized: salarySlips.isPublished,
        createdAt: salarySlips.createdAt,
      })
      .from(salarySlips)
      .innerJoin(payrollPeriods, eq(salarySlips.payrollPeriodId, payrollPeriods.id))
      .where(and(eq(salarySlips.employeeId, emp.id), eq(salarySlips.isPublished, true)))
      .orderBy(desc(salarySlips.createdAt));

    const uniqueSlips = deduplicateSalarySlips(
      slips,
      (s) => s.periodId || s.slipNumber,
      (s) => s.createdAt
    );

    res.json({ slips: uniqueSlips });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch salary slips' });
  }
});

essRouter.get('/salary-slips/:id', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { id } = req.params;

    const [slip] = await db
      .select({
        slip: salarySlips,
        period: payrollPeriods,
      })
      .from(salarySlips)
      .innerJoin(payrollPeriods, eq(salarySlips.payrollPeriodId, payrollPeriods.id))
      .where(and(eq(salarySlips.id, id), eq(salarySlips.employeeId, emp.id), eq(salarySlips.isPublished, true)));

    if (!slip) {
      return res.status(404).json({ error: 'Salary slip not found or unauthorized.' });
    }

    // Company and designation details for slip header
    const [comp] = emp.companyId ? await db.select().from(companies).where(eq(companies.id, emp.companyId)) : [null];
    const [desig] = emp.designationId ? await db.select().from(designations).where(eq(designations.id, emp.designationId)) : [null];
    const [dept] = emp.departmentId ? await db.select().from(departments).where(eq(departments.id, emp.departmentId)) : [null];
    const [cnicDoc] = await db
      .select()
      .from(employeeIdentityDocuments)
      .where(and(eq(employeeIdentityDocuments.employeeId, emp.id), eq(employeeIdentityDocuments.documentType, 'CNIC')))
      .limit(1);

    res.json({
      slip: slip.slip,
      period: slip.period,
      employee: {
        employeeId: emp.employeeId,
        fullName: `${emp.firstName} ${emp.lastName || ''}`.trim(),
        designation: desig?.designationName || 'Staff',
        department: dept?.departmentName || 'Operations',
        cnic: cnicDoc?.documentNumber || '42101-1234567-1',
        companyName: comp?.companyName || 'Gifto Group of Companies',
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch salary slip detail' });
  }
});

// ============================================================================
// 8. MY DOCUMENTS
// ============================================================================
essRouter.get('/documents', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const docs = await db
      .select()
      .from(employeeDocuments)
      .where(eq(employeeDocuments.employeeId, emp.id))
      .orderBy(desc(employeeDocuments.createdAt));

    res.json({ documents: docs });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch documents' });
  }
});

essRouter.post('/documents/upload', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { documentName, documentType = 'OTHER', fileUrl, notes } = req.body;

    if (!documentName || !fileUrl) {
      return res.status(400).json({ error: 'Document name and file URL are required.' });
    }

    const [doc] = await db
      .insert(employeeDocuments)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        documentTitle: documentName,
        documentType: documentType || 'OTHER',
        fileUrl: fileUrl,
        verificationStatus: 'PENDING',
        description: notes || 'Uploaded by employee via ESS Portal',
        uploadedByRole: 'EMPLOYEE',
      })
      .returning();

    res.status(201).json({ message: 'Document uploaded for verification', document: doc });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to upload document' });
  }
});

// ============================================================================
// 9. PERSONAL INFORMATION UPDATE REQUESTS
// ============================================================================
essRouter.get('/profile-change-requests', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const requests = await db
      .select()
      .from(employeeProfileChangeRequests)
      .where(eq(employeeProfileChangeRequests.employeeId, emp.id))
      .orderBy(desc(employeeProfileChangeRequests.requestedAt));

    res.json({ requests });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch profile change requests' });
  }
});

essRouter.post('/profile-change-requests', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { fieldName, fieldLabel, requestedValue, reason, supportingDocUrl } = req.body;

    if (!fieldName || !requestedValue || !reason) {
      return res.status(400).json({ error: 'Field name, requested value, and reason are required.' });
    }

    // Determine current value
    let currentValue = '';
    if (fieldName === 'mobileNumber') currentValue = emp.mobileNumber || '';
    else if (fieldName === 'personalEmail') currentValue = emp.personalEmail || '';
    else if (fieldName === 'maritalStatus') currentValue = emp.maritalStatus || '';
    else if (fieldName === 'residentialAddress') {
      const [addr] = await db.select().from(employeeAddresses).where(and(eq(employeeAddresses.employeeId, emp.id), eq(employeeAddresses.isCurrent, true)));
      currentValue = addr?.addressLine1 || '';
    } else if (fieldName === 'emergencyContact') {
      const [cont] = await db.select().from(employeeContacts).where(eq(employeeContacts.employeeId, emp.id));
      currentValue = cont?.mobile || '';
    } else if (fieldName === 'bankAccount') {
      const [bank] = await db.select().from(employeeBankAccounts).where(eq(employeeBankAccounts.employeeId, emp.id));
      currentValue = bank?.accountNumber || '';
    }

    const [changeReq] = await db
      .insert(employeeProfileChangeRequests)
      .values({
        employeeId: emp.id,
        companyId: emp.companyId,
        fieldName,
        fieldLabel: fieldLabel || fieldName,
        currentValue,
        requestedValue,
        reason,
        supportingDocUrl: supportingDocUrl || null,
        status: 'PENDING',
      })
      .returning();

    res.status(201).json({ message: 'Profile update request submitted for HR approval', request: changeReq });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit profile change request' });
  }
});

// ============================================================================
// 10. MY LOANS & ADVANCES
// ============================================================================
essRouter.get('/loans', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const loans = await db
      .select()
      .from(employeeLoans)
      .where(eq(employeeLoans.employeeId, emp.id))
      .orderBy(desc(employeeLoans.createdAt));

    const applications = await db
      .select()
      .from(loanApplications)
      .where(eq(loanApplications.employeeId, emp.id))
      .orderBy(desc(loanApplications.createdAt));

    res.json({ activeLoans: loans, loanApplications: applications });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch loans' });
  }
});

essRouter.post('/loans/apply', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { loanType = 'SALARY_ADVANCE', amount, installmentCount = 6, reason, supportingDocuments } = req.body;

    if (!amount || Number(amount) <= 0 || !reason) {
      return res.status(400).json({ error: 'Valid amount and reason are required.' });
    }

    // Find or create active loan type
    let [loanTypeRecord] = await db
      .select()
      .from(loanTypes)
      .where(and(eq(loanTypes.companyId, emp.companyId), eq(loanTypes.status, 'ACTIVE')))
      .limit(1);

    if (!loanTypeRecord) {
      [loanTypeRecord] = await db.select().from(loanTypes).limit(1);
    }

    if (!loanTypeRecord) {
      const [newType] = await db
        .insert(loanTypes)
        .values({
          companyId: emp.companyId,
          typeCode: 'SALARY_ADVANCE',
          typeName: 'Salary Advance / Emergency Loan',
          description: 'Standard employee salary advance',
          status: 'ACTIVE',
        })
        .returning();
      loanTypeRecord = newType;
    }

    const appNumber = `LA-${Date.now().toString().slice(-6)}`;
    const [app] = await db
      .insert(loanApplications)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        applicationNumber: appNumber,
        loanTypeId: loanTypeRecord.id,
        applicationDate: new Date().toISOString().split('T')[0],
        requestedAmount: String(amount),
        requestedTenureMonths: Number(installmentCount),
        purpose: reason,
        supportingDocuments: supportingDocuments || null,
        status: 'SUBMITTED',
      })
      .returning();

    res.status(201).json({ message: 'Loan application submitted successfully', application: app });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to apply for loan' });
  }
});

// ============================================================================
// 11. MY CLAIMS & EXPENSES
// ============================================================================
essRouter.get('/claims', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const claims = await db
      .select()
      .from(benefitClaims)
      .where(eq(benefitClaims.employeeId, emp.id))
      .orderBy(desc(benefitClaims.claimDate));

    res.json({ claims });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch claims' });
  }
});

essRouter.post('/claims/apply', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { claimCategory = 'CONVEYANCE', claimDate, amount, description, receiptUrl } = req.body;

    if (!amount || !description) {
      return res.status(400).json({ error: 'Amount and description are required.' });
    }

    const claimRef = `CLM-${Date.now().toString().slice(-6)}`;
    const dateStr = claimDate || new Date().toISOString().split('T')[0];

    const [claim] = await db
      .insert(benefitClaims)
      .values({
        companyId: emp.companyId,
        employeeId: emp.id,
        claimReference: claimRef,
        categoryCode: claimCategory || 'CONVEYANCE',
        claimDate: dateStr,
        claimedAmount: String(amount),
        approvedAmount: '0.00',
        expenseDate: dateStr,
        expenseDescription: description,
        receiptDocsUrl: receiptUrl || null,
        status: 'SUBMITTED',
        remarks: description,
      })
      .returning();

    res.status(201).json({ message: 'Expense claim submitted successfully', claim });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit claim' });
  }
});

// ============================================================================
// 12. MY GRIEVANCES / COMPLAINTS
// ============================================================================
essRouter.get('/grievances', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const cases = await db
      .select({
        id: erCases.id,
        caseNumber: erCases.caseNumber,
        subject: erCases.subject,
        confidentialityLevel: erCases.confidentialityLevel,
        incidentDate: erCases.incidentDate,
        status: erCases.status,
        resolutionSummary: erCases.resolutionSummary,
        createdAt: erCases.createdAt,
      })
      .from(erCases)
      .where(eq(erCases.employeeId, emp.id))
      .orderBy(desc(erCases.createdAt));

    res.json({ grievances: cases });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch grievances' });
  }
});

essRouter.post('/grievances/submit', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const {
      category = 'WORKPLACE_DISPUTE',
      confidentiality = 'CONFIDENTIAL',
      incidentDate,
      description,
      location,
      personsInvolved,
    } = req.body;

    if (!description) {
      return res.status(400).json({ error: 'Grievance description is required.' });
    }

    const caseNumber = `GRV-${Date.now().toString().slice(-6)}`;
    const [c] = await db
      .insert(erCases)
      .values({
        companyId: emp.companyId,
        caseNumber,
        caseType: 'GRIEVANCE',
        subject: `ESS Grievance: ${category}`,
        confidentialityLevel: confidentiality || 'CONFIDENTIAL',
        priority: confidentiality === 'HIGHLY_CONFIDENTIAL' ? 'CRITICAL' : 'MEDIUM',
        incidentDate: incidentDate || new Date().toISOString().split('T')[0],
        incidentLocation: location || 'Company Premises',
        employeeId: emp.id,
        description: `${description}\n\nPersons Involved: ${personsInvolved || 'N/A'}\nConfidentiality: ${confidentiality}`,
        status: 'SUBMITTED',
      })
      .returning();

    res.status(201).json({ message: 'Grievance submitted securely to HR Relations', grievance: c });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit grievance' });
  }
});

// ============================================================================
// 13. MY TRAINING & REQUESTS
// ============================================================================
essRouter.get('/training', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const requests = await db
      .select()
      .from(trainingRequests)
      .where(eq(trainingRequests.employeeId, emp.id))
      .orderBy(desc(trainingRequests.createdAt));

    const enrollments = await db
      .select({
        participantId: trainingParticipants.id,
        status: trainingParticipants.attendanceStatus,
        preScore: trainingParticipants.preTestScore,
        postScore: trainingParticipants.postTestScore,
        isCertified: trainingParticipants.isCertified,
      })
      .from(trainingParticipants)
      .where(eq(trainingParticipants.employeeId, emp.id));

    res.json({ requests, enrollments });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch training data' });
  }
});

essRouter.post('/training/request', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { programTitle, category = 'SKILLS_DEVELOPMENT', businessJustification, expectedOutcome } = req.body;

    if (!programTitle || !businessJustification) {
      return res.status(400).json({ error: 'Training title and justification are required.' });
    }

    const reqCode = `TRQ-${Date.now().toString().slice(-6)}`;

    const [reqRec] = await db
      .insert(trainingRequests)
      .values({
        companyId: emp.companyId,
        requestCode: reqCode,
        employeeId: emp.id,
        trainingType: 'INTERNAL',
        justification: `${programTitle} (${category}): ${businessJustification} - Expected: ${expectedOutcome || 'Professional skill enhancement'}`,
        approvalStatus: 'SUBMITTED',
      })
      .returning();

    res.status(201).json({ message: 'Training request submitted', request: reqRec });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to request training' });
  }
});

// GET /api/ess/training/quizzes (List assigned quizzes for employee)
essRouter.get('/training/quizzes', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const quizzes = await QuizService.getEmployeeQuizzes(emp.id);
    res.json(quizzes);
  } catch (error: any) {
    console.error('Failed to get employee quizzes:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch quizzes' });
  }
});

// POST /api/ess/training/quizzes/:id/start (Start or resume attempt)
essRouter.post('/training/quizzes/:id/start', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { id } = req.params;
    const session = await QuizService.startQuizAttempt(id, emp.id);
    res.json(session);
  } catch (error: any) {
    console.error('Failed to start quiz attempt:', error);
    res.status(400).json({ error: error.message || 'Failed to start quiz' });
  }
});

// POST /api/ess/training/quizzes/attempts/:attemptId/submit (Submit completed attempt)
essRouter.post('/training/quizzes/attempts/:attemptId/submit', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { attemptId } = req.params;
    const { answers } = req.body;
    if (!Array.isArray(answers)) {
      return res.status(400).json({ error: 'Answers array is required' });
    }

    const evaluated = await QuizService.submitQuizAttempt(attemptId, emp.id, answers);
    res.json(evaluated);
  } catch (error: any) {
    console.error('Failed to submit quiz attempt:', error);
    res.status(400).json({ error: error.message || 'Failed to submit quiz' });
  }
});

// GET /api/ess/training/quizzes/attempts/:attemptId (View own attempt detail/result)
essRouter.get('/training/quizzes/attempts/:attemptId', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { attemptId } = req.params;
    const detail = await QuizService.getAttemptDetail(attemptId);
    if (!detail) return res.status(404).json({ error: 'Attempt not found' });

    if (detail.employeeId !== emp.id) {
      return res.status(403).json({ error: 'Unauthorized to view this attempt' });
    }

    res.json(detail);
  } catch (error: any) {
    console.error('Failed to fetch attempt detail:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch attempt detail' });
  }
});

// ============================================================================
// 14. MY HR SERVICE REQUESTS (Letters, Certificates, Verifications)
// ============================================================================
essRouter.get('/hr-requests', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const requests = await db
      .select()
      .from(employeeHrServiceRequests)
      .where(eq(employeeHrServiceRequests.employeeId, emp.id))
      .orderBy(desc(employeeHrServiceRequests.createdAt));

    res.json({ requests });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch HR requests' });
  }
});

essRouter.post('/hr-requests', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { requestType = 'SALARY_CERTIFICATE', priority = 'MEDIUM', subject, description, requiredByDate } = req.body;

    if (!subject || !description) {
      return res.status(400).json({ error: 'Subject and description are required.' });
    }

    const reqNum = `HRR-${Date.now().toString().slice(-6)}`;

    const [hrReq] = await db
      .insert(employeeHrServiceRequests)
      .values({
        requestNumber: reqNum,
        employeeId: emp.id,
        companyId: emp.companyId,
        requestType,
        priority,
        subject,
        description,
        requiredByDate: requiredByDate || null,
        status: 'PENDING',
      })
      .returning();

    res.status(201).json({ message: 'HR Service Request submitted successfully', request: hrReq });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit HR request' });
  }
});

// ============================================================================
// 15. CENTRALIZED REQUEST TRACKER (Aggregating all 12 modules)
// ============================================================================
essRouter.get('/requests/summary', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const summary = await RequestTrackerService.getRequestSummaryCounts(emp.id);
    res.json({ summary });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch request summary' });
  }
});

essRouter.get('/requests', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const {
      module = 'ALL',
      status = 'ALL',
      search = '',
      dateFrom,
      dateTo,
      sortBy = 'newest',
      page = '1',
      pageSize = '20',
    } = req.query;

    const result = await RequestTrackerService.getAggregatedRequests({
      employeeId: emp.id,
      module: module as any,
      displayStatus: status as any,
      searchQuery: String(search || ''),
      dateFrom: dateFrom ? String(dateFrom) : undefined,
      dateTo: dateTo ? String(dateTo) : undefined,
      sortBy: sortBy as any,
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch tracked requests' });
  }
});

essRouter.get('/requests/export', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { module = 'ALL', status = 'ALL', search = '', dateFrom, dateTo } = req.query;

    const buffer = await RequestTrackerService.exportRequestsToExcel(emp.id, {
      module: module as any,
      displayStatus: status as any,
      searchQuery: String(search || ''),
      dateFrom: dateFrom ? String(dateFrom) : undefined,
      dateTo: dateTo ? String(dateTo) : undefined,
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="my_requests_${emp.employeeId || 'history'}.xlsx"`);
    res.send(buffer);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to export requests' });
  }
});

essRouter.get('/requests/:module/:id', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { module, id } = req.params;
    const detail = await RequestTrackerService.getRequestDetailsWithTimeline(module as any, id, emp.id);
    res.json(detail);
  } catch (error: any) {
    res.status(404).json({ error: error.message || 'Failed to fetch request detail' });
  }
});

essRouter.post('/requests/:module/:id/cancel', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { module, id } = req.params;
    const { reason } = req.body;

    const result = await RequestTrackerService.cancelRequest(module as any, id, emp.id, reason);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Failed to cancel request' });
  }
});

// Legacy backward-compatible endpoint
essRouter.get('/all-requests', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const result = await RequestTrackerService.getAggregatedRequests({
      employeeId: emp.id,
      module: 'ALL',
      displayStatus: 'ALL',
      pageSize: 500,
    });

    // Map to legacy format expected by existing consumers
    const legacyRequests = result.requests.map((r) => ({
      id: r.id,
      reference: r.reference,
      module: r.module,
      moduleLabel: r.moduleLabel,
      submissionDate: r.submissionDate,
      status: r.displayStatus,
      internalStatus: r.internalStatus,
      details: r.description,
      remarks: r.remarks,
      pendingApprover: r.pendingApprover,
      lastUpdatedDate: r.lastUpdatedDate,
      canCancel: r.canCancel,
      targetSubView: r.targetSubView,
    }));

    res.json({ requests: legacyRequests });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to aggregate requests' });
  }
});

// ============================================================================
// 16. NOTIFICATIONS & PREFERENCES
// ============================================================================
essRouter.get('/notifications', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const notifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.employeeId, emp.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    res.json({ notifications: notifs });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch notifications' });
  }
});

essRouter.patch('/notifications/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id));

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

essRouter.put('/preferences', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { preferredLanguage, emailNotifications, smsNotifications, whatsappNotifications } = req.body;

    const [existing] = await db
      .select()
      .from(employeeEssPreferences)
      .where(eq(employeeEssPreferences.employeeId, emp.id));

    if (existing) {
      const [updated] = await db
        .update(employeeEssPreferences)
        .set({
          preferredLanguage: preferredLanguage || existing.preferredLanguage,
          emailNotifications: emailNotifications ?? existing.emailNotifications,
          smsNotifications: smsNotifications ?? existing.smsNotifications,
          whatsappNotifications: whatsappNotifications ?? existing.whatsappNotifications,
          updatedAt: new Date(),
        })
        .where(eq(employeeEssPreferences.employeeId, emp.id))
        .returning();
      res.json({ preferences: updated });
    } else {
      const [created] = await db
        .insert(employeeEssPreferences)
        .values({
          employeeId: emp.id,
          preferredLanguage: preferredLanguage || 'en',
          emailNotifications: emailNotifications ?? true,
          smsNotifications: smsNotifications ?? false,
          whatsappNotifications: whatsappNotifications ?? true,
        })
        .returning();
      res.json({ preferences: created });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// 17. MANAGER SELF-SERVICE (Team Overview & Approvals)
// ============================================================================
essRouter.get('/manager/team', async (req: AuthRequest, res: Response) => {
  try {
    const emp = await resolveEssEmployee(req);
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    // Direct reportees from reportingHierarchies
    const repList = await db
      .select({
        targetEmployeeId: reportingHierarchies.employeeId,
      })
      .from(reportingHierarchies)
      .where(and(eq(reportingHierarchies.reportsToEmployeeId, emp.id), eq(reportingHierarchies.status, 'ACTIVE')));

    const reporteeIds = repList.map((r) => r.targetEmployeeId);

    let reportees: any[] = [];
    if (reporteeIds.length > 0) {
      reportees = await db
        .select({
          id: employees.id,
          employeeId: employees.employeeId,
          firstName: employees.firstName,
          lastName: employees.lastName,
          departmentId: employees.departmentId,
          designationId: employees.designationId,
          status: employees.status,
        })
        .from(employees)
        .where(inArray(employees.id, reporteeIds));
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Today's attendance for team
    let teamAttendance: any[] = [];
    if (reporteeIds.length > 0) {
      teamAttendance = await db
        .select()
        .from(dailyAttendance)
        .where(
          and(
            inArray(dailyAttendance.employeeId, reporteeIds),
            eq(dailyAttendance.attendanceDate, todayStr)
          )
        );
    }

    // Pending leave applications from team
    let pendingTeamLeaves: any[] = [];
    if (reporteeIds.length > 0) {
      pendingTeamLeaves = await db
        .select({
          id: leaveApplications.id,
          employeeId: leaveApplications.employeeId,
          applicationNumber: leaveApplications.applicationNumber,
          fromDate: leaveApplications.fromDate,
          toDate: leaveApplications.toDate,
          workingDaysDeducted: leaveApplications.workingDaysDeducted,
          reason: leaveApplications.reason,
          createdAt: leaveApplications.createdAt,
        })
        .from(leaveApplications)
        .where(
          and(
            inArray(leaveApplications.employeeId, reporteeIds),
            eq(leaveApplications.status, 'PENDING_APPROVAL')
          )
        );
    }

    res.json({
      teamMembers: reportees.map((r) => {
        const att = teamAttendance.find((a) => a.employeeId === r.id);
        return {
          ...r,
          fullName: `${r.firstName} ${r.lastName || ''}`.trim(),
          todayAttendance: att?.attendanceStatus || 'NOT_MARKED',
          firstIn: att?.firstPunchIn || null,
          lastOut: att?.lastPunchOut || null,
        };
      }),
      pendingTeamLeaves,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch manager team' });
  }
});

essRouter.post('/manager/action', async (req: AuthRequest, res: Response) => {
  try {
    const { requestType, requestId, action, remarks } = req.body;
    if (!requestId || !action) {
      return res.status(400).json({ error: 'Request ID and action (APPROVE/REJECT) are required.' });
    }

    if (requestType === 'LEAVE') {
      const [app] = await db
        .update(leaveApplications)
        .set({
          status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          approvalStatus: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          rejectionReason: action === 'REJECT' ? remarks : null,
          approvalRemarks: action === 'APPROVE' ? remarks : null,
          approvedAt: action === 'APPROVE' ? new Date() : null,
          rejectedAt: action === 'REJECT' ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(leaveApplications.id, requestId))
        .returning();

      return res.json({ message: `Leave application ${action.toLowerCase()}d successfully`, application: app });
    }

    res.status(400).json({ error: 'Unsupported request type' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// 18. ADMINISTRATIVE ESS DASHBOARD (HR View)
// ============================================================================
essRouter.get('/admin-dashboard', async (req: AuthRequest, res: Response) => {
  try {
    const [totalActiveEmployees] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employees)
      .where(eq(employees.status, 'ACTIVE'));

    const todayStr = new Date().toISOString().split('T')[0];

    const [todayEssPunches] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendancePunches)
      .where(and(eq(attendancePunches.punchDate, todayStr), or(eq(attendancePunches.punchSource, 'ESS_WEB'), eq(attendancePunches.punchSource, 'MOBILE'))));

    const [pendingProfileChanges] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employeeProfileChangeRequests)
      .where(eq(employeeProfileChangeRequests.status, 'PENDING'));

    const [pendingHrRequests] = await db
      .select({ count: sql<number>`count(*)` })
      .from(employeeHrServiceRequests)
      .where(eq(employeeHrServiceRequests.status, 'PENDING'));

    const [pendingLeaves] = await db
      .select({ count: sql<number>`count(*)` })
      .from(leaveApplications)
      .where(eq(leaveApplications.status, 'PENDING_APPROVAL'));

    const [pendingRegularizations] = await db
      .select({ count: sql<number>`count(*)` })
      .from(attendanceRegularizations)
      .where(eq(attendanceRegularizations.status, 'PENDING'));

    const [pendingClaims] = await db
      .select({ count: sql<number>`count(*)` })
      .from(benefitClaims)
      .where(eq(benefitClaims.status, 'SUBMITTED'));

    const [pendingLoans] = await db
      .select({ count: sql<number>`count(*)` })
      .from(loanApplications)
      .where(eq(loanApplications.status, 'PENDING'));

    const [openGrievances] = await db
      .select({ count: sql<number>`count(*)` })
      .from(erCases)
      .where(or(eq(erCases.status, 'SUBMITTED'), eq(erCases.status, 'UNDER_REVIEW')));

    res.json({
      metrics: {
        totalEmployees: Number(totalActiveEmployees?.count || 0),
        todayPunchesThroughEss: Number(todayEssPunches?.count || 0),
        pendingProfileChanges: Number(pendingProfileChanges?.count || 0),
        pendingHrRequests: Number(pendingHrRequests?.count || 0),
        pendingLeaves: Number(pendingLeaves?.count || 0),
        pendingRegularizations: Number(pendingRegularizations?.count || 0),
        pendingClaims: Number(pendingClaims?.count || 0),
        pendingLoans: Number(pendingLoans?.count || 0),
        openGrievances: Number(openGrievances?.count || 0),
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch admin ESS metrics' });
  }
});

// HR review for Profile Change Request
essRouter.post('/admin/profile-change-requests/:id/review', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action, remarks } = req.body; // action: 'APPROVED' | 'REJECTED'

    const [changeReq] = await db
      .select()
      .from(employeeProfileChangeRequests)
      .where(eq(employeeProfileChangeRequests.id, id));

    if (!changeReq) {
      return res.status(404).json({ error: 'Change request not found' });
    }

    const [updatedReq] = await db
      .update(employeeProfileChangeRequests)
      .set({
        status: action === 'APPROVED' ? 'APPROVED' : 'REJECTED',
        approvedBy: req.dbUser?.id || null,
        approvedAt: new Date(),
        reviewRemarks: remarks || null,
      })
      .where(eq(employeeProfileChangeRequests.id, id))
      .returning();

    // If approved, update authoritative employee master records!
    if (action === 'APPROVED') {
      const fName = changeReq.fieldName;
      const val = changeReq.requestedValue;

      if (fName === 'mobileNumber') {
        await db.update(employees).set({ mobileNumber: val }).where(eq(employees.id, changeReq.employeeId));
      } else if (fName === 'personalEmail') {
        await db.update(employees).set({ personalEmail: val }).where(eq(employees.id, changeReq.employeeId));
      } else if (fName === 'maritalStatus') {
        await db.update(employees).set({ maritalStatus: val }).where(eq(employees.id, changeReq.employeeId));
      } else if (fName === 'residentialAddress') {
        const [existingAddr] = await db
          .select()
          .from(employeeAddresses)
          .where(and(eq(employeeAddresses.employeeId, changeReq.employeeId), eq(employeeAddresses.isCurrent, true)));

        if (existingAddr) {
          await db
            .update(employeeAddresses)
            .set({ addressLine1: val })
            .where(eq(employeeAddresses.id, existingAddr.id));
        } else {
          await db.insert(employeeAddresses).values({
            employeeId: changeReq.employeeId,
            addressType: 'Current',
            addressLine1: val,
            city: 'Karachi',
            province: 'Sindh',
            isCurrent: true,
          });
        }
      } else if (fName === 'emergencyContact') {
        const [existingContact] = await db
          .select()
          .from(employeeContacts)
          .where(eq(employeeContacts.employeeId, changeReq.employeeId));

        if (existingContact) {
          await db
            .update(employeeContacts)
            .set({ mobile: val })
            .where(eq(employeeContacts.id, existingContact.id));
        } else {
          await db.insert(employeeContacts).values({
            employeeId: changeReq.employeeId,
            contactType: 'Personal',
            mobile: val,
          });
        }
      }

      await logAudit({
        userId: req.dbUser?.id,
        action: 'UPDATE',
        module: 'ESS Profile',
        tableName: 'employees',
        recordId: changeReq.employeeId,
        newState: { field: fName, newValue: val },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }

    res.json({ message: `Profile change request ${action.toLowerCase()} successfully`, request: updatedReq });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// HR response for Service Request
essRouter.post('/admin/hr-requests/:id/respond', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status = 'COMPLETED', hrResponse, issuedDocUrl } = req.body;

    const [updated] = await db
      .update(employeeHrServiceRequests)
      .set({
        status,
        hrResponse: hrResponse || 'Request processed by HR Operations',
        issuedDocUrl: issuedDocUrl || null,
        assignedTo: req.dbUser?.id || null,
        completedAt: status === 'COMPLETED' ? new Date() : null,
      })
      .where(eq(employeeHrServiceRequests.id, id))
      .returning();

    res.json({ message: 'HR service request updated successfully', request: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
