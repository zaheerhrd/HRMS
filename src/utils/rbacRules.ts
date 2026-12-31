import type { AuthUser } from '../context/AuthContext.tsx';
import type { ActiveNavView } from '../components/layout/Sidebar.tsx';

/**
 * Normalizes permission codes between dot and colon notation.
 * e.g., 'leave.view' <-> 'leave:view'
 */
function normalizePerm(code: string): string {
  return code.trim().toLowerCase().replace(/[.:_]/g, ':');
}

/**
 * Check if the user has a specific permission or any from a list.
 * Super Admins always return true.
 */
export function hasUserPermission(
  user: AuthUser | null,
  permissionCodeOrList: string | string[]
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (user.roles?.some((r) => r.roleCode === 'SUPER_ADMIN')) return true;

  const requiredCodes = Array.isArray(permissionCodeOrList)
    ? permissionCodeOrList
    : [permissionCodeOrList];
  const normalizedRequired = requiredCodes.map(normalizePerm);

  const userPerms = user.effectivePermissions || [];
  return userPerms.some((p) => {
    const norm = normalizePerm(p.permissionCode);
    return normalizedRequired.includes(norm);
  });
}

/**
 * Check if the user has any of the specified roles.
 * Super Admins always return true for SUPER_ADMIN checks.
 */
export function hasUserRole(user: AuthUser | null, roleCodeOrList: string | string[]): boolean {
  if (!user) return false;
  const rolesToCheck = (Array.isArray(roleCodeOrList) ? roleCodeOrList : [roleCodeOrList]).map((r) =>
    r.trim().toUpperCase()
  );

  if (user.isSuperAdmin && rolesToCheck.includes('SUPER_ADMIN')) return true;
  if (!user.roles || user.roles.length === 0) return false;

  return user.roles.some((r) => {
    const code = (r.roleCode || '').trim().toUpperCase();
    const nameAsCode = (r.roleName || '').trim().toUpperCase().replace(/\s+/g, '_');
    return rolesToCheck.includes(code) || rolesToCheck.includes(nameAsCode);
  });
}

/**
 * Module access check: checks if the entire module / category is permitted for the user.
 * Access is STRICTLY determined by effective permissions assigned to the user's role.
 * Roles never bypass permission checks (only SUPER_ADMIN does).
 */
export function canUserAccessModule(user: AuthUser | null, moduleKey: string): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || hasUserRole(user, 'SUPER_ADMIN')) return true;

  const mod = String(moduleKey).toLowerCase().trim();

  // ESS is universally accessible to all authenticated users
  if (mod === 'ess') return true;

  // Notifications inbox is accessible to all authenticated users
  if (mod === 'notifications') return true;

  // MSS - Manager Self Service
  if (mod === 'mss') {
    return (
      hasUserRole(user, [
        'LINE_MANAGER',
        'MANAGER',
        'HOD',
        'PLANT_HEAD',
        'HR_MANAGER',
      ]) ||
      hasUserPermission(user, [
        'leave:approve',
        'attendance:overtime:approve',
        'movement:approve',
        'recruitment:approve',
        'loans:approve',
      ]) ||
      (user.effectivePermissions || []).some((p) =>
        p.permissionCode.toLowerCase().startsWith('mss:')
      )
    );
  }

  // Admin & Security Hub: Strictly gated by administrative permissions, never blanket roles!
  if (mod === 'admin-security' || mod === 'security' || mod === 'admin') {
    return hasUserPermission(user, [
      'admin:roles:manage',
      'admin:permissions:manage',
      'admin:users:manage',
      'admin:users:view',
      'USER_ACCOUNT_VIEW',
      'security:user:manage',
      'security:role:manage',
      'security:audit:view',
      'admin:masters:manage',
      'admin:backups:manage',
      'admin:integrations:manage',
      'admin:settings:manage',
    ]);
  }

  // Dashboard: accessible if user has explicit dashboard:view or at least one granular operational module permission
  if (mod === 'dashboard') {
    if (hasUserPermission(user, ['dashboard:view'])) return true;
    const userPerms = user.effectivePermissions || [];
    return userPerms.some((p) => {
      const code = p.permissionCode.toLowerCase();
      const parts = code.split(':');
      return (
        parts.length >= 3 &&
        !['ess', 'notifications', 'special', 'admin'].includes(parts[0])
      );
    });
  }

  // Granular check for all other modules:
  // User must possess at least one effective permission belonging strictly to this module!
  const userPerms = user.effectivePermissions || [];
  return userPerms.some((p) => {
    const code = p.permissionCode.toLowerCase();
    if (code.startsWith(`${mod}:`)) return true;

    // Strict alias only for personnel/employee rename
    if ((mod === 'personnel' || mod === 'employees') && code.startsWith('employee:')) {
      return true;
    }
    return false;
  });
}

function hasAnyScreenPermission(
  userPerms: { permissionCode: string }[],
  modulePrefixes: string[],
  targetKeys: string[]
): boolean {
  return userPerms.some((p) => {
    const code = p.permissionCode.toLowerCase();
    const parts = code.split(':');
    return (
      parts.length >= 3 &&
      (modulePrefixes.length === 0 || modulePrefixes.includes(parts[0])) &&
      targetKeys.includes(parts[1])
    );
  });
}

/**
 * Detailed view access check for a specific ActiveNavView.
 * Strict enforcement: If a user does NOT hold permission for this view, access is DENIED.
 */
export function canUserAccessView(user: AuthUser | null, view: ActiveNavView | string): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || hasUserRole(user, 'SUPER_ADMIN')) return true;

  const viewNormalized = String(view).toLowerCase().trim();

  // ESS Views - Personal self-service is universally allowed to every authenticated user
  if (viewNormalized === 'ess' || viewNormalized.startsWith('ess-')) {
    if (viewNormalized === 'ess-manager') {
      return canUserAccessModule(user, 'mss');
    }
    if (viewNormalized === 'ess-admin-dashboard') {
      return canUserAccessModule(user, 'admin-security');
    }
    return true;
  }

  // MSS Views - Manager self-service
  if (viewNormalized === 'mss' || viewNormalized.startsWith('mss-')) {
    return canUserAccessModule(user, 'mss');
  }

  // Dashboard
  if (viewNormalized === 'dashboard') {
    return canUserAccessModule(user, 'dashboard');
  }

  // Notifications & Announcements & Polls & Surveys & Suggestions & Events
  if (
    viewNormalized === 'notifications-inbox' ||
    viewNormalized === 'notifications-announcements' ||
    viewNormalized === 'notifications-polls' ||
    viewNormalized === 'notifications-surveys' ||
    viewNormalized === 'notifications-suggestions' ||
    viewNormalized === 'notifications-events'
  ) {
    return true;
  }
  if (viewNormalized === 'notifications-dashboard') {
    return hasUserPermission(user, [
      'notifications:notifications-dashboard:view',
      'admin:settings:manage',
    ]);
  }

  // Administrative & Security Views - STRICTLY GATED BY EXPLICIT PERMISSION
  if (viewNormalized === 'rolespermissions' || viewNormalized === 'roles-permissions') {
    return hasUserPermission(user, [
      'admin:roles:manage',
      'admin:permissions:manage',
      'security:role:manage',
    ]);
  }

  if (viewNormalized === 'user-accounts' || viewNormalized === 'useraccounts') {
    return hasUserPermission(user, [
      'admin:users:manage',
      'security:user:manage',
      'admin:users:view',
      'USER_ACCOUNT_VIEW',
    ]);
  }

  if (viewNormalized === 'auditlogs' || viewNormalized === 'audit-logs') {
    return (
      hasUserPermission(user, ['security:audit:view', 'admin:users:manage']) ||
      hasUserRole(user, 'AUDITOR')
    );
  }

  if (viewNormalized === 'admin-security') {
    return (
      canUserAccessView(user, 'rolesPermissions') ||
      canUserAccessView(user, 'user-accounts') ||
      canUserAccessView(user, 'auditLogs') ||
      hasUserPermission(user, [
        'admin:masters:manage',
        'admin:backups:manage',
        'admin:integrations:manage',
      ])
    );
  }

  if (viewNormalized === 'fiscal-years' || viewNormalized === 'fiscalyears') {
    return hasUserPermission(user, [
      'org:fiscal-years:view',
      'org:fiscal-years:create',
      'org:fiscal-years:edit',
      'org:fiscal-years:delete',
    ]);
  }

  if (viewNormalized === 'bulk-import' || viewNormalized === 'bulkimport') {
    return hasUserPermission(user, [
      'org:bulk-import:view',
      'org:bulk-import:create',
      'org:bulk-import:edit',
      'org:bulk-import:delete',
    ]);
  }

  const userPerms = user.effectivePermissions || [];

  // 1. Direct granular 3-part permission check: module:menu:action
  // If user holds ANY action (view, create, edit, delete) on this screen, they can access the view!
  const hasGranularViewAccess = userPerms.some((p) => {
    const code = p.permissionCode.toLowerCase();
    const parts = code.split(':');
    return parts.length >= 3 && parts[1] === viewNormalized;
  });
  if (hasGranularViewAccess) return true;

  // 2. Legacy / 2-part code mappings for backward compatibility:
  if (viewNormalized === 'employees' || viewNormalized === 'orgchart') {
    return hasUserPermission(user, ['employee:view', 'employee:manage', 'personnel:employees:view']);
  }
  if (viewNormalized === 'employmenttypes') {
    return hasUserPermission(user, ['personnel:employmenttypes:view']);
  }

  // Org master views legacy mapping
  const orgViewMap: Record<string, string> = {
    companies: 'org:company:view',
    locations: 'org:location:view',
    departments: 'org:department:view',
    sections: 'org:section:view',
    designations: 'org:designation:view',
    positions: 'org:position:view',
    grades: 'org:grade:view',
    shifts: 'org:shift:view',
    policies: 'org:policy:view',
    templates: 'org:template:view',
    calendar: 'org:calendar:view',
    approvals: 'org:approval:view',
    costcentres: 'org:costcentres:view',
    categories: 'org:categories:view',
    banks: 'org:banks:view',
    demographics: 'org:demographics:view',
    reporting: 'org:reporting:view',
  };
  if (orgViewMap[viewNormalized]) {
    return hasUserPermission(user, [orgViewMap[viewNormalized]]);
  }

  // Attendance legacy mapping:
  if (
    viewNormalized === 'attendance-punches' ||
    viewNormalized === 'attendance-daily' ||
    viewNormalized === 'attendance-calendar' ||
    viewNormalized === 'attendance-transactions'
  ) {
    return hasUserPermission(user, ['attendance:view', 'attendance.view']);
  }
  if (viewNormalized === 'attendance-devices') {
    return hasUserPermission(user, ['admin:integrations:manage']);
  }
  if (viewNormalized === 'attendance-shifts') {
    return hasUserPermission(user, ['org:shift:edit', 'org:shift:view']);
  }
  if (viewNormalized === 'attendance-processing') {
    return hasUserPermission(user, ['attendance.process', 'attendance:process']);
  }
  if (viewNormalized === 'attendance-closing') {
    return hasUserPermission(user, ['attendance.close', 'attendance:close']);
  }

  // Leave legacy mapping:
  if (
    viewNormalized === 'leave-applications' ||
    viewNormalized === 'leave-balances' ||
    viewNormalized === 'leave-calendar'
  ) {
    return hasUserPermission(user, ['leave:view', 'leave.view']);
  }
  if (viewNormalized === 'leave-settings') {
    return hasUserPermission(user, ['leave.close_year']);
  }
  if (viewNormalized === 'leave-policies') {
    return hasUserPermission(user, ['org:policy:manage']);
  }
  if (viewNormalized === 'leave-accrual') {
    return hasUserPermission(user, ['leave.accrual']);
  }
  if (viewNormalized === 'leave-encashment') {
    return hasUserPermission(user, ['leave.encash']);
  }

  // Payroll module mapping:
  if (
    viewNormalized.startsWith('payroll-') ||
    viewNormalized === 'payroll' ||
    viewNormalized === 'draft-payroll' ||
    viewNormalized === 'accounting-integration'
  ) {
    const payrollAliases: Record<string, string[]> = {
      'payroll-structures': ['salary-structures', 'payroll-structures'],
      'payroll-components': ['salary-components', 'payroll-components'],
      'payroll-salaries': ['payroll-salaries', 'salary-structures'],
      'payroll-fuel-allowance': ['fuel-allowance', 'benefits-fuel', 'payroll-fuel-allowance'],
      'payroll-revisions': ['salary-revisions', 'payroll-revisions'],
      'payroll-increments': ['salary-revisions', 'payroll-increments', 'payroll-revisions'],
      'payroll-arrears': ['payroll-adjustments', 'salary-revisions', 'payroll-arrears'],
      'payroll-overtime': ['payroll-attendance', 'payroll-adjustments', 'payroll-overtime'],
      'payroll-attendance-deductions': ['payroll-attendance', 'payroll-adjustments', 'payroll-attendance-deductions'],
      'payroll-lwp': ['payroll-attendance', 'payroll-adjustments', 'payroll-lwp'],
      'payroll-loans': ['payroll-adjustments', 'loan-deductions', 'loan-dashboard', 'loan-applications', 'payroll-loans'],
      'payroll-bonuses': ['payroll-adjustments', 'payroll-bonuses'],
      'payroll-incentives': ['payroll-adjustments', 'payroll-incentives'],
      'payroll-commissions': ['payroll-adjustments', 'payroll-commissions'],
      'payroll-tax': ['payroll-settings', 'salary-components', 'payroll-tax'],
      'payroll-eobi': ['salary-components', 'payroll-settings', 'payroll-eobi'],
      'payroll-pessi': ['salary-components', 'payroll-settings', 'payroll-pessi'],
      'payroll-periods': ['payroll-processing', 'payroll-settings', 'payroll-periods'],
      'payroll-processing': ['payroll-processing', 'draft-payroll'],
      'draft-payroll': ['draft-payroll', 'payroll-processing'],
      'payroll-review': ['draft-payroll', 'payroll-processing', 'payroll-review'],
      'payroll-approval': ['payroll-processing', 'draft-payroll', 'payroll-approval'],
      'payroll-final': ['payroll-processing', 'draft-payroll', 'payroll-final'],
      'payroll-slips': ['salary-slips', 'payroll-slips'],
      'payroll-bank': ['bank-salary-sheet', 'cash-disbursement', 'payroll-bank'],
      'cash-disbursement': ['cash-disbursement', 'bank-salary-sheet', 'payroll-bank'],
      'payroll-adjustments': ['payroll-adjustments'],
      'payroll-reports': ['payroll-reports'],
      'payroll-settings': ['payroll-settings'],
      'payroll-accounting': ['accounting-integration', 'payroll-accounting'],
      'accounting-integration': ['accounting-integration', 'payroll-accounting'],
      'payroll-dashboard': ['payroll-dashboard'],
    };

    const targetKeys = payrollAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['payroll', 'loans'], targetKeys)) {
      return true;
    }

    // Backward compatibility broad module permission check ONLY (never single-screen codes)
    return hasUserPermission(user, [
      'payroll:view',
      'payroll:manage',
      'payroll:salary:view',
    ]);
  }

  // Loans module catalog (singular) <-> Sidebar (plural) alias mapping:
  if (viewNormalized.startsWith('loans-') || viewNormalized === 'loans') {
    const loanAliases: Record<string, string[]> = {
      'loans-dashboard': ['loans-dashboard', 'loan-dashboard'],
      'loans-types': ['loans-types', 'loan-types'],
      'loans-policies': ['loans-policies', 'loan-policies'],
      'loans-applications': ['loans-applications', 'loan-applications'],
      'loans-approvals': ['loans-approvals', 'loan-approvals'],
      'loans-approved': ['loans-approved', 'loan-disbursements', 'loan-approvals'],
      'loans-disbursement': ['loans-disbursement', 'loan-disbursements'],
      'loans-schedules': ['loans-schedules', 'loan-repayment'],
      'loans-deductions': ['loans-deductions', 'loan-deductions'],
      'loans-advances': ['loans-advances', 'loan-advances'],
      'loans-recoveries': ['loans-recoveries', 'loan-recoveries'],
      'loans-adjustments': ['loans-adjustments', 'loan-adjustments'],
      'loans-balances': ['loans-balances', 'loan-recoveries', 'loan-repayment'],
      'loans-opening-balances': ['loans-opening-balances', 'loan-settings'],
      'loans-settlement': ['loans-settlement', 'loan-settlements'],
      'loans-history': ['loans-history', 'loan-history'],
      'loans-reports': ['loans-reports', 'loan-reports'],
      'loans-settings': ['loans-settings', 'loan-settings'],
    };
    const targetKeys = loanAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['loans'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['loans:view', 'loans:manage']);
  }

  // Assets module catalog (singular) <-> Sidebar (plural) alias mapping:
  if (viewNormalized.startsWith('assets-') || viewNormalized === 'assets') {
    const assetAliases: Record<string, string[]> = {
      'assets-dashboard': ['assets-dashboard', 'asset-dashboard'],
      'assets-register': ['assets-register', 'asset-master'],
      'assets-categories': ['assets-categories', 'asset-categories'],
      'assets-assignments': ['assets-assignments', 'asset-allocations', 'asset-issuance'],
      'assets-transfers': ['assets-transfers', 'asset-transfers'],
      'assets-returns': ['assets-returns', 'asset-returns'],
      'assets-damage-loss': ['assets-damage-loss', 'asset-damage-loss'],
      'assets-repairs': ['assets-repairs', 'asset-maintenance'],
      'assets-clearance': ['assets-clearance', 'asset-returns'],
      'assets-history': ['assets-history', 'asset-history'],
      'assets-reports': ['assets-reports', 'asset-reports'],
      'assets-settings': ['assets-settings', 'asset-categories'],
    };
    const targetKeys = assetAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['assets'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['assets:view', 'assets:manage']);
  }

  // Benefits module mapping:
  if (viewNormalized.startsWith('benefits-') || viewNormalized === 'benefits') {
    const benefitAliases: Record<string, string[]> = {
      'benefits-fuel': ['benefits-fuel', 'fuel-allowance', 'benefits-allowances', 'fuel'],
      'benefits-dashboard': ['benefits-dashboard'],
      'benefits-policies': ['benefits-plans', 'benefits-policies'],
      'benefits-eligibility': ['benefits-plans', 'benefits-eligibility'],
      'benefits-enrolments': ['benefits-enrollment', 'benefits-enrolments'],
      'benefits-medical': ['benefits-health', 'benefits-medical'],
      'benefits-insurance': ['benefits-health', 'benefits-insurance'],
      'benefits-life-insurance': ['benefits-life', 'benefits-life-insurance'],
      'benefits-provident-fund': ['benefits-funds', 'benefits-provident-fund'],
      'benefits-gratuity': ['benefits-funds', 'benefits-gratuity'],
      'benefits-bonus': ['benefits-welfare', 'benefits-bonus'],
      'benefits-incentives': ['benefits-welfare', 'benefits-incentives'],
      'benefits-mobile': ['benefits-allowances', 'benefits-mobile'],
      'benefits-travel': ['benefits-allowances', 'benefits-travel'],
      'benefits-welfare-other': ['benefits-welfare', 'benefits-welfare-other'],
      'benefits-claims': ['benefits-claims'],
      'benefits-approvals': ['benefits-claims', 'benefits-approvals'],
      'benefits-payments': ['benefits-claims', 'benefits-payments'],
      'benefits-history': ['benefits-reports', 'benefits-history'],
      'benefits-reports': ['benefits-reports'],
      'benefits-settings': ['benefits-plans', 'benefits-settings'],
    };

    const targetKeys = benefitAliases[viewNormalized] || [viewNormalized];
    const hasSpecificViewAccess = userPerms.some((p) => {
      const code = p.permissionCode.toLowerCase();
      const parts = code.split(':');
      return (
        (parts[0] === 'benefits' || (parts[0] === 'payroll' && parts[1] === 'fuel-allowance')) &&
        parts.length >= 3 &&
        targetKeys.includes(parts[1])
      );
    });
    if (hasSpecificViewAccess) return true;

    return hasUserPermission(user, ['benefits:view', 'benefits:manage']);
  }

  // Documents module mapping:
  if (viewNormalized.startsWith('documents-')) {
    const docAliases: Record<string, string[]> = {
      'documents-register': ['documents-register', 'documents-central'],
      'documents-letters': ['documents-letters', 'documents-official-letters'],
      'documents-search': ['documents-search', 'documents-central'],
      'documents-reports': ['documents-reports', 'documents-dashboard'],
      'documents-settings': ['documents-settings', 'documents-categories'],
    };
    const targetKeys = docAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['documents'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['documents:view', 'documents:manage']);
  }

  // Performance module mapping:
  if (viewNormalized.startsWith('performance-')) {
    const perfAliases: Record<string, string[]> = {
      'performance-kpi-library': ['performance-kpi-library', 'performance-templates'],
      'performance-employee-kras': ['performance-employee-kras', 'performance-goals'],
      'performance-competencies': ['performance-competencies', 'performance-templates'],
      'performance-reviews': [
        'performance-reviews',
        'performance-self-review',
        'performance-manager-review',
        'performance-hod-review',
        'performance-hr-review',
        'performance-feedback',
      ],
      'performance-matrix': ['performance-matrix', 'performance-ratings'],
      'performance-increments': ['performance-increments', 'performance-pipeline'],
      'performance-settings': ['performance-settings', 'performance-cycles'],
    };
    const targetKeys = perfAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['performance'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['performance:view', 'performance:manage']);
  }

  // Training module mapping:
  if (viewNormalized.startsWith('training-')) {
    const trainAliases: Record<string, string[]> = {
      'training-providers': ['training-providers', 'training-trainers'],
      'training-settings': ['training-settings', 'training-programs'],
    };
    const targetKeys = trainAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['training'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['training:view', 'training:manage']);
  }

  // Movement module mapping:
  if (viewNormalized.startsWith('movement-')) {
    const moveAliases: Record<string, string[]> = {
      'movement-salary-revisions': ['movement-salary-revisions', 'movement-revisions', 'movement-increments'],
      'movement-career-history': ['movement-career-history', 'movement-history'],
      'movement-position-changes': ['movement-position-changes', 'movement-transfers'],
      'movement-grade-changes': ['movement-grade-changes', 'movement-promotions'],
      'movement-reporting-manager-changes': ['movement-reporting-manager-changes', 'movement-transfers'],
      'movement-temporary-assignments': ['movement-temporary-assignments', 'movement-transfers'],
      'movement-requests': ['movement-requests', 'movement-promotions', 'movement-transfers'],
      'movement-succession-planning': ['movement-succession-planning', 'movement-dashboard'],
      'movement-settings': ['movement-settings', 'movement-dashboard'],
    };
    const targetKeys = moveAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['movement'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['movement:view', 'movement:manage']);
  }

  // Employee Relations module mapping:
  if (viewNormalized.startsWith('er-')) {
    const erAliases: Record<string, string[]> = {
      'er-counselling': ['er-counselling', 'er-counseling'],
      'er-feedback': ['er-feedback', 'er-surveys', 'er-suggestions'],
      'er-meetings': ['er-meetings', 'er-committees', 'er-events'],
      'er-resolutions': ['er-resolutions', 'er-recognition'],
      'er-complaints': ['er-complaints', 'discipline-grievance'],
      'er-grievances': ['er-grievances', 'discipline-grievance'],
    };
    const targetKeys = erAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['er', 'discipline'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['er:view', 'er:manage']);
  }

  // Discipline module mapping:
  if (viewNormalized.startsWith('discipline-')) {
    const discAliases: Record<string, string[]> = {
      'discipline-cases': ['discipline-cases', 'discipline-misconduct'],
      'discipline-violations': ['discipline-violations', 'discipline-misconduct'],
      'discipline-responses': ['discipline-responses', 'discipline-notices'],
      'discipline-investigations': ['discipline-investigations', 'discipline-inquiry'],
      'discipline-hearings': ['discipline-hearings', 'discipline-inquiry'],
      'discipline-decisions': ['discipline-decisions', 'discipline-actions'],
      'discipline-warnings': ['discipline-warnings', 'discipline-actions'],
      'discipline-penalties': ['discipline-penalties', 'discipline-actions'],
      'discipline-history': ['discipline-history', 'discipline-reports'],
      'discipline-settings': ['discipline-settings', 'discipline-misconduct'],
    };
    const targetKeys = discAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['discipline'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['discipline:view', 'discipline:manage']);
  }

  // Safety module mapping:
  if (viewNormalized.startsWith('safety-')) {
    const safetyAliases: Record<string, string[]> = {
      'safety-medical-records': ['safety-medical-records', 'safety-medical'],
      'safety-medical-fitness': ['safety-medical-fitness', 'safety-medical'],
      'safety-investigations': ['safety-investigations', 'safety-incidents'],
      'safety-capa': ['safety-capa', 'safety-incidents'],
      'safety-first-aid': ['safety-first-aid', 'safety-medical', 'safety-emergency'],
      'safety-claims': ['safety-claims', 'safety-medical'],
      'safety-providers': ['safety-providers', 'safety-medical'],
      'safety-hazards': ['safety-hazards', 'safety-near-miss'],
      'safety-welfare-facilities': ['safety-welfare-facilities', 'safety-inspections'],
      'safety-welfare-requests': ['safety-welfare-requests', 'safety-inspections'],
      'safety-settings': ['safety-settings', 'safety-dashboard'],
    };
    const targetKeys = safetyAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['safety'], targetKeys)) {
      return true;
    }
    return hasUserPermission(user, ['safety:view', 'safety:manage']);
  }

  // Analytics: require explicit granular analytics:* permission (never grant from legacy reports:view)
  if (viewNormalized.startsWith('analytics-')) {
    return hasGranularViewAccess;
  }

  // Separation module mapping:
  if (viewNormalized.startsWith('separation-') || viewNormalized === 'separation') {
    const viewAliases: Record<string, string[]> = {
      'separation-asset-recovery': ['separation-assets-recovery', 'separation-asset-recovery', 'separation-handover'],
      'separation-assets-recovery': ['separation-assets-recovery', 'separation-asset-recovery', 'separation-handover'],
      'separation-settlements': ['separation-settlement', 'separation-settlements'],
      'separation-settlement': ['separation-settlement', 'separation-settlements'],
      'separation-exit-interviews': ['separation-interviews', 'separation-exit-interviews'],
      'separation-interviews': ['separation-interviews', 'separation-exit-interviews'],
      'separation-certificates': ['separation-documents', 'separation-certificates'],
      'separation-documents': ['separation-documents', 'separation-certificates'],
    };

    const targetKeys = viewAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['separation'], targetKeys)) {
      return true;
    }

    return hasUserPermission(user, [
      'separation:view',
      'separation:manage',
      'separation:approve',
    ]);
  }

  // Compliance module mapping:
  if (viewNormalized.startsWith('compliance-') || viewNormalized === 'compliance') {
    const viewAliases: Record<string, string[]> = {
      'compliance-social-security': ['compliance-pessi', 'compliance-social-security'],
      'compliance-pessi': ['compliance-pessi', 'compliance-social-security'],
      'compliance-income-tax': ['compliance-fbr', 'compliance-income-tax'],
      'compliance-fbr': ['compliance-fbr', 'compliance-income-tax'],
      'compliance-statutory-registers': ['compliance-registers', 'compliance-statutory-registers'],
      'compliance-registers': ['compliance-registers', 'compliance-statutory-registers'],
      'compliance-labour-laws': ['compliance-labor', 'compliance-labour-laws'],
      'compliance-labor': ['compliance-labor', 'compliance-labour-laws'],
    };

    const targetKeys = viewAliases[viewNormalized] || [viewNormalized];
    if (hasAnyScreenPermission(userPerms, ['compliance'], targetKeys)) {
      return true;
    }

    return hasUserPermission(user, ['compliance:view', 'compliance:manage']);
  }

  // Reports module mapping: strictly require explicit granular permission for the report screen
  if (viewNormalized.startsWith('reports-') || viewNormalized === 'reports') {
    return hasGranularViewAccess;
  }

  // If no granular or legacy permission matches, ACCESS IS STRICTLY DENIED!
  return false;
}

/**
 * Canonical ordered views per module, preferring the module's dashboard/landing page
 * when permitted and falling back to the first permitted subview.
 */
export const MODULE_CANDIDATE_VIEWS: Record<string, ActiveNavView[]> = {
  'admin-security': ['admin-security', 'rolesPermissions', 'user-accounts', 'auditLogs'],
  org: [
    'companies',
    'locations',
    'departments',
    'sections',
    'designations',
    'positions',
    'grades',
    'reporting',
    'costCentres',
    'categories',
    'banks',
    'demographics',
    'shifts',
    'policies',
    'templates',
    'calendar',
    'approvals',
    'fiscal-years',
    'bulk-import',
  ],
  personnel: ['employees', 'employmentTypes', 'orgChart'],
  ess: [
    'ess-dashboard',
    'ess-profile',
    'ess-attendance',
    'ess-leave',
    'ess-regularization',
    'ess-overtime',
    'ess-salary-slips',
    'ess-documents',
    'ess-profile-change',
    'ess-loans',
    'ess-claims',
    'ess-grievances',
    'ess-training',
    'ess-hr-requests',
    'ess-all-requests',
    'ess-manager',
    'ess-admin-dashboard',
  ],
  mss: [
    'mss-dashboard',
    'mss-availability-calendar',
    'mss-team',
    'mss-attendance',
    'mss-leaves',
    'mss-regularizations',
    'mss-overtimes',
    'mss-requests',
    'mss-performance',
    'mss-requisitions',
    'mss-training',
    'mss-discipline',
    'mss-reports',
    'mss-history',
    'mss-delegations',
  ],
  documents: [
    'documents-dashboard',
    'documents-register',
    'documents-cnic',
    'documents-contracts',
    'documents-letters',
    'documents-verification',
    'documents-expiry',
    'documents-categories',
    'documents-search',
    'documents-reports',
    'documents-settings',
  ],
  recruitment: [
    'recruitment-dashboard',
    'recruitment-requisitions',
    'recruitment-vacancies',
    'recruitment-job-descriptions',
    'recruitment-advertisements',
    'recruitment-candidates',
    'recruitment-applications',
    'recruitment-screening',
    'recruitment-interviews',
    'recruitment-tests',
    'recruitment-shortlisting',
    'recruitment-selection',
    'recruitment-offers',
    'recruitment-pre-employment',
    'recruitment-verification',
    'recruitment-medical',
    'recruitment-reports',
  ],
  onboarding: [
    'onboarding-dashboard',
    'onboarding-checklist',
    'onboarding-pending',
    'onboarding-registration',
    'onboarding-verification',
    'onboarding-allocation',
    'onboarding-shift',
    'onboarding-assets',
    'onboarding-uniform-ppe',
    'onboarding-access',
    'onboarding-orientation',
    'onboarding-policies',
    'onboarding-probation',
    'onboarding-completed',
    'onboarding-reports',
  ],
  attendance: [
    'attendance-dashboard',
    'attendance-daily',
    'attendance-calendar',
    'attendance-transactions',
    'attendance-punches',
    'attendance-devices',
    'attendance-shifts',
    'attendance-roster',
    'attendance-off-swaps',
    'attendance-late-early',
    'attendance-missing',
    'attendance-overtime',
    'attendance-regularization',
    'attendance-approvals',
    'attendance-processing',
    'attendance-closing',
    'attendance-reports',
  ],
  leave: [
    'leave-dashboard',
    'leave-applications',
    'leave-approvals',
    'leave-calendar',
    'leave-balances',
    'leave-entitlements',
    'leave-types',
    'leave-policies',
    'leave-accrual',
    'leave-adjustments',
    'leave-encashment',
    'leave-lwp',
    'leave-reports',
    'leave-settings',
  ],
  payroll: [
    'payroll-dashboard',
    'payroll-structures',
    'payroll-components',
    'payroll-salaries',
    'payroll-fuel-allowance',
    'payroll-revisions',
    'payroll-increments',
    'payroll-arrears',
    'payroll-overtime',
    'payroll-attendance-deductions',
    'payroll-lwp',
    'payroll-loans',
    'payroll-bonuses',
    'payroll-incentives',
    'payroll-commissions',
    'payroll-tax',
    'payroll-eobi',
    'payroll-pessi',
    'payroll-processing',
    'payroll-periods',
    'payroll-review',
    'payroll-approval',
    'payroll-final',
    'payroll-slips',
    'payroll-bank',
    'payroll-adjustments',
    'payroll-reports',
    'payroll-settings',
    'payroll-accounting',
    'fiscal-years',
  ],
  performance: [
    'performance-dashboard',
    'performance-cycles',
    'performance-kpi-library',
    'performance-employee-kras',
    'performance-goals',
    'performance-competencies',
    'performance-templates',
    'performance-reviews',
    'performance-matrix',
    'performance-increments',
    'performance-pip',
    'performance-reports',
    'performance-settings',
  ],
  training: [
    'training-dashboard',
    'training-programs',
    'training-quizzes',
    'training-providers',
    'training-trainers',
    'training-sessions',
    'training-calendar',
    'training-enrollment',
    'training-attendance',
    'training-costs',
    'training-evaluations',
    'training-certifications',
    'training-needs',
    'training-requests',
    'training-skills',
    'training-idp',
    'training-reports',
    'training-settings',
  ],
  movement: [
    'movement-dashboard',
    'movement-requests',
    'movement-transfers',
    'movement-promotions',
    'movement-demotions',
    'movement-position-changes',
    'movement-designation-changes',
    'movement-grade-changes',
    'movement-reporting-manager-changes',
    'movement-temporary-assignments',
    'movement-salary-revisions',
    'movement-career-history',
    'movement-succession-planning',
    'movement-approvals',
    'movement-reports',
    'movement-settings',
  ],
  assets: [
    'assets-dashboard',
    'assets-register',
    'assets-categories',
    'assets-assignments',
    'assets-transfers',
    'assets-returns',
    'assets-damage-loss',
    'assets-repairs',
    'assets-clearance',
    'assets-history',
    'assets-reports',
    'assets-settings',
  ],
  loans: [
    'loans-dashboard',
    'loans-types',
    'loans-policies',
    'loans-applications',
    'loans-approvals',
    'loans-approved',
    'loans-disbursement',
    'loans-schedules',
    'loans-deductions',
    'loans-advances',
    'loans-recoveries',
    'loans-adjustments',
    'loans-balances',
    'loans-opening-balances',
    'loans-settlement',
    'loans-history',
    'loans-reports',
    'loans-settings',
  ],
  er: [
    'er-dashboard',
    'er-complaints',
    'er-grievances',
    'er-my-cases',
    'er-pending-actions',
    'er-investigations',
    'er-counselling',
    'er-conflicts',
    'er-meetings',
    'er-feedback',
    'er-resolutions',
    'er-history',
    'er-reports',
    'er-settings',
  ],
  discipline: [
    'discipline-dashboard',
    'discipline-cases',
    'discipline-violations',
    'discipline-notices',
    'discipline-responses',
    'discipline-investigations',
    'discipline-hearings',
    'discipline-decisions',
    'discipline-warnings',
    'discipline-penalties',
    'discipline-appeals',
    'discipline-history',
    'discipline-reports',
    'discipline-settings',
  ],
  separation: [
    'separation-dashboard',
    'separation-resignations',
    'separation-cases',
    'separation-notice-period',
    'separation-early-release',
    'separation-in-lieu',
    'separation-terminations',
    'separation-dismissals',
    'separation-retirements',
    'separation-contract-expiry',
    'separation-position-abolition',
    'separation-exit-interviews',
    'separation-clearance',
    'separation-asset-recovery',
    'separation-settlements',
    'separation-settlement-payments',
    'separation-certificates',
    'separation-history',
    'separation-reports',
    'separation-settings',
  ],
  compliance: [
    'compliance-dashboard',
    'compliance-overview',
    'compliance-legal-register',
    'compliance-calendar',
    'compliance-eobi',
    'compliance-social-security',
    'compliance-income-tax',
    'compliance-professional-tax',
    'compliance-minimum-wage',
    'compliance-working-hours',
    'compliance-overtime',
    'compliance-leave',
    'compliance-child-labour',
    'compliance-contracts',
    'compliance-statutory-registers',
    'compliance-notices',
    'compliance-inspections',
    'compliance-legal-cases',
    'compliance-reports',
    'compliance-settings',
  ],
  safety: [
    'safety-dashboard',
    'safety-medical-records',
    'safety-medical-fitness',
    'safety-incidents',
    'safety-investigations',
    'safety-capa',
    'safety-first-aid',
    'safety-claims',
    'safety-providers',
    'safety-training',
    'safety-ppe',
    'safety-welfare-facilities',
    'safety-welfare-requests',
    'safety-inspections',
    'safety-hazards',
    'safety-reports',
    'safety-settings',
  ],
  benefits: [
    'benefits-dashboard',
    'benefits-policies',
    'benefits-eligibility',
    'benefits-enrolments',
    'benefits-medical',
    'benefits-insurance',
    'benefits-life-insurance',
    'benefits-provident-fund',
    'benefits-gratuity',
    'benefits-bonus',
    'benefits-incentives',
    'benefits-fuel',
    'benefits-mobile',
    'benefits-travel',
    'benefits-welfare-other',
    'benefits-claims',
    'benefits-approvals',
    'benefits-payments',
    'benefits-history',
    'benefits-reports',
    'benefits-settings',
  ],
  analytics: [
    'analytics-management',
    'analytics-kpi',
    'analytics-headcount',
    'analytics-dept-headcount',
    'analytics-manpower-cost',
    'analytics-attendance',
    'analytics-absenteeism',
    'analytics-overtime',
    'analytics-leave',
    'analytics-payroll',
    'analytics-turnover',
    'analytics-recruitment',
    'analytics-training',
    'analytics-performance',
    'analytics-disciplinary',
    'analytics-movement',
    'analytics-statutory',
    'analytics-report-builder',
    'analytics-scheduled-reports',
    'analytics-report-history',
    'analytics-settings',
  ],
  notifications: [
    'notifications-inbox',
    'notifications-announcements',
    'notifications-polls',
    'notifications-surveys',
    'notifications-suggestions',
    'notifications-events',
    'notifications-dashboard',
  ],
  reports: [
    'reports-center',
    'reports-custom',
    'reports-workforce',
    'reports-attendance',
    'reports-payroll',
    'reports-leaves',
    'reports-loans',
    'reports-training',
    'reports-crystal-daily',
    'reports-crystal-monthly',
    'reports-crystal-dossier',
    'reports-crystal-roles',
    'reports-crystal-loans',
    'reports-crystal-employee-loan-ledger',
    'reports-crystal-salary-advance-register',
    'reports-crystal-salary-advance-recovery',
    'reports-crystal-loan-settlement',
    'reports-crystal-loan-adjustment',
    'reports-crystal-skipped-instalment',
    'reports-crystal-loan-closure-register',
    'reports-crystal-salary-slips',
    'reports-crystal-yearly-tax',
    'reports-crystal-monthly-eobi',
    'reports-crystal-monthly-pessi',
    'reports-crystal-eobi-pessi-history',
    'reports-crystal-monthly-salary-summary',
    'reports-crystal-monthly-salary-report',
    'reports-crystal-salary-structure',
    'reports-crystal-monthly-fuel-allowance',
    'reports-crystal-fuel-allocation',
    'reports-crystal-annual-salary-certificate',
    'reports-crystal-employee-annual-salary',
    'reports-crystal-salary-certificate',
    'reports-crystal-salary-verification-letter',
    'reports-crystal-experience-certificate',
    'reports-crystal-service-certificate',
    'reports-crystal-employment-certificate',
    'reports-crystal-appointment-letter',
    'reports-crystal-confirmation-letter',
    'reports-crystal-promotion-letter',
    'reports-crystal-increment-letter',
    'reports-crystal-transfer-letter',
    'reports-crystal-new-joiners',
    'reports-crystal-cnic-expiry',
    'reports-crystal-blood-group',
    'reports-crystal-department-employee-list',
    'reports-crystal-designation-employee-list',
    'reports-crystal-location-employee-list',
    'reports-crystal-company-employee-list',
    'reports-crystal-employee-attendance-statement',
    'reports-crystal-late-coming',
    'reports-crystal-early-leaving',
    'reports-crystal-missing-punch',
    'reports-crystal-employee-leave-history',
    'reports-crystal-monthly-leave-summary',
    'reports-crystal-department-leave-summary',
    'reports-crystal-leave-type-summary',
    'reports-crystal-leave-balance',
    'reports-crystal-attendance-machine-sync',
    'reports-crystal-shift-change-history',
    'reports-crystal-shift-assignment-register',
    'reports-crystal-half-day-leave',
    'reports-crystal-consecutive-leave',
    'reports-crystal-leave-calendar',
    'reports-crystal-allowances-register',
    'reports-crystal-deduction-register',
    'reports-crystal-logins',
  ],
};

/**
 * Filter any list of tab/menu definitions down to those the user holds permission to access.
 */
export function filterAccessibleTabs<T>(
  user: AuthUser | null,
  tabs: T[],
  getViewKey: (tab: T) => string
): T[] {
  if (!user) return [];
  return tabs.filter((tab) => canUserAccessView(user, getViewKey(tab)));
}

/**
 * Resolve the first permitted landing view for a module (or ordered list of views).
 * Avoids hardcoding an unpermitted `*-dashboard` view when launching a module.
 */
export function getFirstPermittedModuleView(
  user: AuthUser | null,
  moduleKeyOrViews: string | string[],
  fallback?: ActiveNavView
): ActiveNavView {
  const candidates = Array.isArray(moduleKeyOrViews)
    ? moduleKeyOrViews
    : MODULE_CANDIDATE_VIEWS[String(moduleKeyOrViews).toLowerCase().trim()] || [];

  for (const view of candidates) {
    if (canUserAccessView(user, view)) {
      return view as ActiveNavView;
    }
  }

  return (fallback || candidates[0] || getDefaultViewForUser(user)) as ActiveNavView;
}

/**
 * Returns the recommended landing view based on user permissions.
 * Standard employees land on ESS Dashboard ('ess-dashboard').
 * Managers land on MSS Dashboard ('mss-dashboard') or Dashboard.
 * Admins/HR land on Main Dashboard ('dashboard').
 */
export function getDefaultViewForUser(user: AuthUser | null): ActiveNavView {
  if (!user) return 'dashboard';

  // If user has access to main executive dashboard
  if (canUserAccessView(user, 'dashboard')) {
    return 'dashboard';
  }

  // If user has access to MSS
  if (canUserAccessModule(user, 'mss')) {
    return 'mss-dashboard';
  }

  // Default to ESS
  return 'ess-dashboard';
}
