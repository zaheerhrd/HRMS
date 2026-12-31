import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AuthUser } from '../context/AuthContext.tsx';
import {
  canUserAccessModule,
  canUserAccessView,
  filterAccessibleTabs,
  getFirstPermittedModuleView,
} from './rbacRules.ts';

function makeUser(permCodes: string[], overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'u-test',
    email: 'operator@example.com',
    firstName: 'Muhammad',
    lastName: 'Waqas',
    fullName: 'Muhammad Waqas',
    companyId: 'c-1',
    companyName: null,
    locationId: null,
    locationName: null,
    departmentId: null,
    departmentName: null,
    isSuperAdmin: false,
    dataScope: 'COMPANY',
    forcePasswordChange: false,
    roles: [{ id: 'r-1', roleCode: 'BIOMETRIC_OPERATOR', roleName: 'Biometric Operator', isSystemRole: false }],
    effectivePermissions: permCodes.map((code) => ({
      permissionCode: code,
      permissionName: code,
      module: code.split(':')[0] || 'general',
      category: code.split(':')[2] || 'view',
    })),
    ...overrides,
  };
}

describe('RBAC view & top-menu filtering rules', () => {
  it('allows only the 4 assigned Attendance tabs and denies Attendance Dashboard + other 11 tabs', () => {
    const user = makeUser([
      'attendance:attendance-daily:view',
      'attendance:attendance-calendar:view',
      'attendance:attendance-transactions:view',
      'attendance:attendance-punches:view',
    ]);

    assert.equal(canUserAccessModule(user, 'attendance'), true);
    assert.equal(canUserAccessView(user, 'attendance-dashboard'), false);
    assert.equal(canUserAccessView(user, 'attendance-devices'), false);
    assert.equal(canUserAccessView(user, 'attendance-processing'), false);
    assert.equal(canUserAccessView(user, 'attendance-reports'), false);

    assert.equal(canUserAccessView(user, 'attendance-daily'), true);
    assert.equal(canUserAccessView(user, 'attendance-calendar'), true);
    assert.equal(canUserAccessView(user, 'attendance-transactions'), true);
    assert.equal(canUserAccessView(user, 'attendance-punches'), true);

    const allAttendanceTabs = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'daily', label: 'Daily Attendance' },
      { id: 'calendar', label: 'Calendar View' },
      { id: 'transactions', label: 'Transactions & Pairing' },
      { id: 'punches', label: 'Raw Punches (Layer 1)' },
      { id: 'devices', label: 'Device Integration' },
      { id: 'shifts', label: 'Shift Rules' },
      { id: 'roster', label: 'Shift Roster' },
      { id: 'lateEarly', label: 'Late / Early Departures' },
      { id: 'missing', label: 'Missing Attendance' },
      { id: 'overtime', label: 'Overtime' },
      { id: 'regularization', label: 'Regularization' },
      { id: 'approvals', label: 'Approvals' },
      { id: 'processing', label: 'Attendance Engine' },
      { id: 'closing', label: 'Period Closing' },
      { id: 'reports', label: 'Reports' },
    ];

    const filtered = filterAccessibleTabs(
      user,
      allAttendanceTabs,
      (t) => (t.id === 'lateEarly' ? 'attendance-late-early' : `attendance-${t.id}`)
    );

    assert.deepEqual(
      filtered.map((t) => t.id),
      ['daily', 'calendar', 'transactions', 'punches']
    );
    assert.equal(getFirstPermittedModuleView(user, 'attendance'), 'attendance-daily');
  });

  it('does not leak all module tabs when holding 4 permissions in benefits, separation, compliance, or payroll', () => {
    const benefitsUser = makeUser([
      'benefits:benefits-dashboard:view',
      'benefits:benefits-medical:view',
      'benefits:benefits-claims:view',
      'benefits:benefits-fuel:view',
    ]);
    assert.equal(canUserAccessView(benefitsUser, 'benefits-dashboard'), true);
    assert.equal(canUserAccessView(benefitsUser, 'benefits-medical'), true);
    assert.equal(canUserAccessView(benefitsUser, 'benefits-claims'), true);
    assert.equal(canUserAccessView(benefitsUser, 'benefits-fuel'), true);
    assert.equal(canUserAccessView(benefitsUser, 'benefits-settings'), false);
    assert.equal(canUserAccessView(benefitsUser, 'benefits-gratuity'), false);

    const separationUser = makeUser([
      'separation:separation-dashboard:view',
      'separation:separation-cases:view',
      'separation:separation-resignations:view',
      'separation:separation-clearance:view',
    ]);
    assert.equal(canUserAccessView(separationUser, 'separation-dashboard'), true);
    assert.equal(canUserAccessView(separationUser, 'separation-cases'), true);
    assert.equal(canUserAccessView(separationUser, 'separation-resignations'), true);
    assert.equal(canUserAccessView(separationUser, 'separation-clearance'), true);
    assert.equal(canUserAccessView(separationUser, 'separation-settings'), false);
    assert.equal(canUserAccessView(separationUser, 'separation-settlements'), false);

    const complianceUser = makeUser([
      'compliance:compliance-dashboard:view',
      'compliance:compliance-eobi:view',
      'compliance:compliance-calendar:view',
      'compliance:compliance-reports:view',
    ]);
    assert.equal(canUserAccessView(complianceUser, 'compliance-dashboard'), true);
    assert.equal(canUserAccessView(complianceUser, 'compliance-eobi'), true);
    assert.equal(canUserAccessView(complianceUser, 'compliance-calendar'), true);
    assert.equal(canUserAccessView(complianceUser, 'compliance-reports'), true);
    assert.equal(canUserAccessView(complianceUser, 'compliance-settings'), false);
    assert.equal(canUserAccessView(complianceUser, 'compliance-legal-cases'), false);

    const payrollUser = makeUser([
      'payroll:payroll-processing:view',
      'payroll:salary-slips:view',
      'payroll:payroll-reports:view',
      'payroll:accounting-integration:view',
    ]);
    assert.equal(canUserAccessView(payrollUser, 'payroll-processing'), true);
    assert.equal(canUserAccessView(payrollUser, 'payroll-slips'), true);
    assert.equal(canUserAccessView(payrollUser, 'payroll-reports'), true);
    assert.equal(canUserAccessView(payrollUser, 'payroll-accounting'), true);
    assert.equal(canUserAccessView(payrollUser, 'payroll-dashboard'), false);
    assert.equal(canUserAccessView(payrollUser, 'payroll-settings'), false);
    assert.equal(getFirstPermittedModuleView(payrollUser, 'payroll'), 'payroll-processing');
  });

  it('resolves catalog singular keys cleanly for loans and assets without granting extra tabs', () => {
    const user = makeUser([
      'loans:loan-applications:view',
      'loans:loan-disbursements:view',
      'assets:asset-master:view',
      'assets:asset-returns:view',
    ]);

    assert.equal(canUserAccessView(user, 'loans-applications'), true);
    assert.equal(canUserAccessView(user, 'loans-disbursement'), true);
    assert.equal(canUserAccessView(user, 'loans-dashboard'), false);
    assert.equal(canUserAccessView(user, 'loans-settings'), false);
    assert.equal(getFirstPermittedModuleView(user, 'loans'), 'loans-applications');

    assert.equal(canUserAccessView(user, 'assets-register'), true);
    assert.equal(canUserAccessView(user, 'assets-returns'), true);
    assert.equal(canUserAccessView(user, 'assets-dashboard'), false);
    assert.equal(canUserAccessView(user, 'assets-settings'), false);
    assert.equal(getFirstPermittedModuleView(user, 'assets'), 'assets-register');
  });

  it('allows all tabs and dashboard for SUPER_ADMIN', () => {
    const admin = makeUser([], {
      isSuperAdmin: true,
      roles: [{ id: 'r-sa', roleCode: 'SUPER_ADMIN', roleName: 'Super Admin', isSystemRole: true }],
    });
    assert.equal(canUserAccessView(admin, 'attendance-dashboard'), true);
    assert.equal(canUserAccessView(admin, 'payroll-settings'), true);
    assert.equal(getFirstPermittedModuleView(admin, 'attendance'), 'attendance-dashboard');
  });

  it('prevents legacy wildcards, cross-module grants, and empty roles from exposing unauthorized menus', () => {
    const emptyUser = makeUser([]);
    assert.equal(canUserAccessModule(emptyUser, 'dashboard'), false);
    assert.equal(canUserAccessModule(emptyUser, 'org'), false);
    assert.equal(canUserAccessModule(emptyUser, 'attendance'), false);
    assert.equal(canUserAccessModule(emptyUser, 'payroll'), false);
    assert.equal(canUserAccessModule(emptyUser, 'reports'), false);
    assert.equal(canUserAccessView(emptyUser, 'reports-crystal-daily'), false);
    assert.equal(canUserAccessView(emptyUser, 'companies'), false);
    assert.equal(canUserAccessView(emptyUser, 'bulk-import'), false);

    const legacyUser = makeUser([
      'reports:view',
      'admin:masters:manage',
      'special:data:export',
      'special:fiscal:reopen',
      'er:er-dashboard:view',
      'analytics:analytics-kpi:view',
    ]);
    // reports:view must not unlock all reports or analytics
    assert.equal(canUserAccessView(legacyUser, 'reports-crystal-daily'), false);
    assert.equal(canUserAccessView(legacyUser, 'reports-custom'), false);
    assert.equal(canUserAccessView(legacyUser, 'analytics-headcount'), false);
    assert.equal(canUserAccessView(legacyUser, 'analytics-kpi'), true);
    // analytics:* must not unlock the separate reports module
    assert.equal(canUserAccessModule(makeUser(['analytics:analytics-kpi:view']), 'reports'), false);
    // er:* must not unlock discipline module
    assert.equal(canUserAccessModule(legacyUser, 'discipline'), false);
    // admin:masters:manage & special:* must not unlock org master screens, fiscal-years, or bulk-import
    assert.equal(canUserAccessModule(legacyUser, 'org'), false);
    assert.equal(canUserAccessView(legacyUser, 'companies'), false);
    assert.equal(canUserAccessView(legacyUser, 'employmentTypes'), false);
    assert.equal(canUserAccessView(legacyUser, 'fiscal-years'), false);
    assert.equal(canUserAccessView(legacyUser, 'bulk-import'), false);
  });
});
