export const SEPARATED_EMPLOYMENT_STATUSES = [
  'INACTIVE',
  'RESIGNED',
  'TERMINATED',
  'DISMISSED',
  'RETIRED',
  'CONTRACT_EXPIRED',
  'DECEASED',
  'FORMER_EMPLOYEE',
] as const;

export const FINAL_SEPARATED_EMPLOYMENT_STATUS = 'INACTIVE' as const;

export function isSeparatedEmploymentStatus(status?: string | null): boolean {
  if (!status) return false;
  return (SEPARATED_EMPLOYMENT_STATUSES as readonly string[]).includes(
    String(status).toUpperCase().trim()
  );
}

/**
 * Once an employee's final settlement is paid or separation case is closed,
 * their actual employment status becomes INACTIVE regardless of separation method
 * (resignation, termination, dismissal, retirement, contract expiry, etc.).
 * The separation method itself remains preserved in `separation_cases.separation_type`.
 */
export function getFinalSeparatedEmploymentStatus(): typeof FINAL_SEPARATED_EMPLOYMENT_STATUS {
  return FINAL_SEPARATED_EMPLOYMENT_STATUS;
}

export function isEmployeeProfileLocked(
  employee?: { status?: string | null; employmentStatus?: string | null } | null
): boolean {
  if (!employee) return false;
  if (String(employee.status || '').toUpperCase().trim() === 'INACTIVE') {
    return true;
  }
  return isSeparatedEmploymentStatus(employee.employmentStatus);
}

export function isSuperAdminUser(user?: {
  isSuperAdmin?: boolean;
  role?: string | null;
  roleCode?: string | null;
  roles?: Array<{ roleCode?: string | null; code?: string | null } | string>;
} | null): boolean {
  if (!user) return false;
  if (user.isSuperAdmin === true) return true;
  if (String(user.role || '').toUpperCase().trim() === 'SUPER_ADMIN') return true;
  if (String(user.roleCode || '').toUpperCase().trim() === 'SUPER_ADMIN') return true;
  if (Array.isArray(user.roles)) {
    return user.roles.some((r) => {
      if (typeof r === 'string') return r.toUpperCase().trim() === 'SUPER_ADMIN';
      return (
        String(r?.roleCode || '').toUpperCase().trim() === 'SUPER_ADMIN' ||
        String(r?.code || '').toUpperCase().trim() === 'SUPER_ADMIN'
      );
    });
  }
  return false;
}

export type ProfileMutationAccessResult =
  | { allowed: true; requiresAuditOverride: boolean }
  | { allowed: false; code: 'PROFILE_LOCKED' | 'OVERRIDE_REASON_REQUIRED'; error: string };

export function evaluateProfileMutationAccess(params: {
  employee?: { status?: string | null; employmentStatus?: string | null } | null;
  isSuperAdmin: boolean;
  overrideReason?: string | null;
}): ProfileMutationAccessResult {
  if (!isEmployeeProfileLocked(params.employee)) {
    return { allowed: true, requiresAuditOverride: false };
  }

  if (!params.isSuperAdmin) {
    return {
      allowed: false,
      code: 'PROFILE_LOCKED',
      error:
        'This employee profile is inactive/separated and locked as read-only. Only a SUPER_ADMIN can make audited typo corrections or rehire.',
    };
  }

  const trimmedReason = String(params.overrideReason || '').trim();
  if (trimmedReason.length < 5) {
    return {
      allowed: false,
      code: 'OVERRIDE_REASON_REQUIRED',
      error:
        'A mandatory override reason (at least 5 characters) is required to edit an inactive/separated employee profile.',
    };
  }

  return { allowed: true, requiresAuditOverride: true };
}
