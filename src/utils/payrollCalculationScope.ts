export type PayrollCalculationScopeMode =
  | 'ALL'
  | 'GROUP'
  | 'DEPARTMENT'
  | 'EMPLOYEE'
  | 'COMBINATION';

export type PayrollCombinationMatchLogic = 'ALL' | 'ANY';

export interface PayrollCalculationScope {
  mode?: PayrollCalculationScopeMode;
  combinationLogic?: PayrollCombinationMatchLogic;
  departmentIds?: string[];
  employeeCategoryIds?: string[];
  employmentTypeIds?: string[];
  costCentreIds?: string[];
  sectionIds?: string[];
  employeeIds?: string[];
}

export interface ScopedEmployeeCandidate {
  id: string;
  employeeId?: string;
  fullName?: string;
  departmentId?: string | null;
  employeeCategoryId?: string | null;
  employmentTypeId?: string | null;
  costCentreId?: string | null;
  sectionId?: string | null;
}

export interface ScopeLookupOption {
  id: string;
  name: string;
  code?: string | null;
  count?: number;
  departmentId?: string | null;
}

export interface DraftPrecheckScopeOptions {
  departments: ScopeLookupOption[];
  employeeCategories: ScopeLookupOption[];
  employmentTypes: ScopeLookupOption[];
  costCentres: ScopeLookupOption[];
  sections: ScopeLookupOption[];
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    departmentId?: string | null;
    departmentName?: string | null;
    employeeCategoryId?: string | null;
    employeeCategoryName?: string | null;
    employmentTypeId?: string | null;
    employmentTypeName?: string | null;
    costCentreId?: string | null;
    costCentreName?: string | null;
    sectionId?: string | null;
    sectionName?: string | null;
  }>;
}

const ALLOWED_MODES = new Set<PayrollCalculationScopeMode>([
  'ALL',
  'GROUP',
  'DEPARTMENT',
  'EMPLOYEE',
  'COMBINATION',
]);

function normalizeIdArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const val of input) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) seen.add(trimmed);
    }
  }
  return Array.from(seen);
}

export function sanitizeCalculationScope(raw: unknown): PayrollCalculationScope {
  if (!raw || typeof raw !== 'object') {
    return { mode: 'ALL', combinationLogic: 'ALL' };
  }
  const obj = raw as Record<string, unknown>;
  const rawMode = String(obj.mode || 'ALL').trim().toUpperCase() as PayrollCalculationScopeMode;
  const mode: PayrollCalculationScopeMode = ALLOWED_MODES.has(rawMode) ? rawMode : 'ALL';
  const rawLogic = String(obj.combinationLogic || 'ALL').trim().toUpperCase();
  const combinationLogic: PayrollCombinationMatchLogic = rawLogic === 'ANY' ? 'ANY' : 'ALL';

  return {
    mode,
    combinationLogic,
    departmentIds: normalizeIdArray(obj.departmentIds),
    employeeCategoryIds: normalizeIdArray(obj.employeeCategoryIds),
    employmentTypeIds: normalizeIdArray(obj.employmentTypeIds),
    costCentreIds: normalizeIdArray(obj.costCentreIds),
    sectionIds: normalizeIdArray(obj.sectionIds),
    employeeIds: normalizeIdArray(obj.employeeIds),
  };
}

export function hasActiveScopeFilters(scope?: PayrollCalculationScope | null): boolean {
  if (!scope) return false;
  const normalized = sanitizeCalculationScope(scope);
  if (normalized.mode === 'ALL') return false;

  if (normalized.mode === 'DEPARTMENT') {
    return (normalized.departmentIds?.length || 0) > 0;
  }
  if (normalized.mode === 'EMPLOYEE') {
    return (normalized.employeeIds?.length || 0) > 0;
  }
  if (normalized.mode === 'GROUP') {
    return (
      (normalized.employeeCategoryIds?.length || 0) > 0 ||
      (normalized.employmentTypeIds?.length || 0) > 0 ||
      (normalized.costCentreIds?.length || 0) > 0 ||
      (normalized.sectionIds?.length || 0) > 0
    );
  }
  // COMBINATION
  return (
    (normalized.departmentIds?.length || 0) > 0 ||
    (normalized.employeeCategoryIds?.length || 0) > 0 ||
    (normalized.employmentTypeIds?.length || 0) > 0 ||
    (normalized.costCentreIds?.length || 0) > 0 ||
    (normalized.sectionIds?.length || 0) > 0 ||
    (normalized.employeeIds?.length || 0) > 0
  );
}

export function isFullCompanyScope(scope?: PayrollCalculationScope | null): boolean {
  return !hasActiveScopeFilters(scope);
}

export function filterEmployeesByCalculationScope<T extends ScopedEmployeeCandidate>(
  employeesList: T[],
  scope?: PayrollCalculationScope | null
): T[] {
  if (!scope) return employeesList;
  const s = sanitizeCalculationScope(scope);
  if (s.mode === 'ALL') return employeesList;

  const deptSet = new Set(s.departmentIds || []);
  const catSet = new Set(s.employeeCategoryIds || []);
  const typeSet = new Set(s.employmentTypeIds || []);
  const ccSet = new Set(s.costCentreIds || []);
  const secSet = new Set(s.sectionIds || []);
  const empSet = new Set(s.employeeIds || []);

  if (s.mode === 'DEPARTMENT') {
    if (deptSet.size === 0) return [];
    return employeesList.filter((e) => Boolean(e.departmentId && deptSet.has(e.departmentId)));
  }

  if (s.mode === 'EMPLOYEE') {
    if (empSet.size === 0) return [];
    return employeesList.filter((e) => empSet.has(e.id));
  }

  const activePredicates: Array<(e: T) => boolean> = [];

  if (s.mode === 'COMBINATION' && deptSet.size > 0) {
    activePredicates.push((e) => Boolean(e.departmentId && deptSet.has(e.departmentId)));
  }
  if (catSet.size > 0) {
    activePredicates.push((e) => Boolean(e.employeeCategoryId && catSet.has(e.employeeCategoryId)));
  }
  if (typeSet.size > 0) {
    activePredicates.push((e) => Boolean(e.employmentTypeId && typeSet.has(e.employmentTypeId)));
  }
  if (ccSet.size > 0) {
    activePredicates.push((e) => Boolean(e.costCentreId && ccSet.has(e.costCentreId)));
  }
  if (secSet.size > 0) {
    activePredicates.push((e) => Boolean(e.sectionId && secSet.has(e.sectionId)));
  }
  if (s.mode === 'COMBINATION' && empSet.size > 0) {
    activePredicates.push((e) => empSet.has(e.id));
  }

  if (activePredicates.length === 0) return [];

  if (s.combinationLogic === 'ANY') {
    return employeesList.filter((e) => activePredicates.some((fn) => fn(e)));
  }

  return employeesList.filter((e) => activePredicates.every((fn) => fn(e)));
}

export function buildCalculationScopeLabel(
  scope?: PayrollCalculationScope | null,
  lookups?: DraftPrecheckScopeOptions | null,
  matchedCount?: number
): string {
  if (!scope || isFullCompanyScope(scope)) {
    return matchedCount !== undefined
      ? `All Eligible Employees (${matchedCount})`
      : 'All Eligible Employees';
  }

  const s = sanitizeCalculationScope(scope);
  const resolveNames = (ids: string[] | undefined, list: ScopeLookupOption[] | undefined, fallback: string) => {
    if (!ids || ids.length === 0) return null;
    if (!list || list.length === 0) return `${ids.length} ${fallback}`;
    const names = ids
      .map((id) => list.find((o) => o.id === id)?.name)
      .filter(Boolean) as string[];
    if (names.length === 0) return `${ids.length} ${fallback}`;
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
  };

  const parts: string[] = [];

  if ((s.mode === 'DEPARTMENT' || s.mode === 'COMBINATION') && (s.departmentIds?.length || 0) > 0) {
    parts.push(`Dept: ${resolveNames(s.departmentIds, lookups?.departments, 'dept(s)')}`);
  }
  if ((s.mode === 'GROUP' || s.mode === 'COMBINATION') && (s.employeeCategoryIds?.length || 0) > 0) {
    parts.push(`Category: ${resolveNames(s.employeeCategoryIds, lookups?.employeeCategories, 'category(ies)')}`);
  }
  if ((s.mode === 'GROUP' || s.mode === 'COMBINATION') && (s.employmentTypeIds?.length || 0) > 0) {
    parts.push(`Type: ${resolveNames(s.employmentTypeIds, lookups?.employmentTypes, 'type(s)')}`);
  }
  if ((s.mode === 'GROUP' || s.mode === 'COMBINATION') && (s.costCentreIds?.length || 0) > 0) {
    parts.push(`Cost Centre: ${resolveNames(s.costCentreIds, lookups?.costCentres, 'cost centre(s)')}`);
  }
  if ((s.mode === 'GROUP' || s.mode === 'COMBINATION') && (s.sectionIds?.length || 0) > 0) {
    parts.push(`Section: ${resolveNames(s.sectionIds, lookups?.sections, 'section(s)')}`);
  }
  if ((s.mode === 'EMPLOYEE' || s.mode === 'COMBINATION') && (s.employeeIds?.length || 0) > 0) {
    const empLabels = (s.employeeIds || [])
      .map((id) => {
        const found = lookups?.employees?.find((e) => e.id === id);
        return found ? `${found.fullName} (${found.employeeCode})` : null;
      })
      .filter(Boolean) as string[];
    if (empLabels.length === 1) {
      parts.push(`Employee: ${empLabels[0]}`);
    } else if (empLabels.length > 1) {
      parts.push(`Employees: ${empLabels.length} selected`);
    } else {
      parts.push(`Employees: ${s.employeeIds?.length} selected`);
    }
  }

  const base = parts.join(' • ') || 'Targeted Selection';
  return matchedCount !== undefined ? `${base} [${matchedCount} matched]` : base;
}
