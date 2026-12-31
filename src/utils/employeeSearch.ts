import { isEmployeeProfileLocked } from './employeeProfileLock.ts';

export interface NormalizedEmployeeOption {
  value: string;
  code: string;
  name: string;
  department: string;
  designation: string;
  status: string;
  raw: any;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pickString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : val != null ? String(val).trim() : '';
}

export function normalizeEmployeeOption(
  emp: any,
  getValue?: (emp: any) => string
): NormalizedEmployeeOption {
  const idStr = pickString(emp?.id);
  const empIdStr = pickString(emp?.employeeId);
  const explicitCode =
    pickString(emp?.employeeCode) ||
    pickString(emp?.code) ||
    pickString(emp?.empCode) ||
    pickString(emp?.employeeNo);

  // In this HRMS, `employees.employeeId` is typically the human badge code (e.g. 'C-10098'),
  // while `employees.id` is the UUID primary key. Some payloads swap or duplicate UUIDs.
  let code = explicitCode;
  if (!code && empIdStr && !UUID_REGEX.test(empIdStr)) {
    code = empIdStr;
  } else if (!code && idStr && !UUID_REGEX.test(idStr)) {
    code = idStr;
  }

  const combinedName = `${pickString(emp?.firstName)} ${pickString(emp?.lastName)}`.trim();
  const name =
    pickString(emp?.fullName) ||
    combinedName ||
    pickString(emp?.employeeName) ||
    pickString(emp?.name) ||
    code ||
    idStr ||
    'Unknown Employee';

  const department =
    (typeof emp?.department === 'string' ? emp.department.trim() : '') ||
    pickString(emp?.departmentName) ||
    pickString(emp?.dept) ||
    '';

  const designation =
    (typeof emp?.designation === 'string' ? emp.designation.trim() : '') ||
    pickString(emp?.designationName) ||
    pickString(emp?.jobTitle) ||
    '';

  const status = pickString(emp?.employmentStatus) || pickString(emp?.status) || '';
  const value = getValue
    ? pickString(getValue(emp))
    : idStr || empIdStr || explicitCode || name;

  return {
    value,
    code,
    name,
    department,
    designation,
    status,
    raw: emp,
  };
}

export function extractEmployeeArray(input: unknown): any[] {
  if (Array.isArray(input)) return input;
  if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    if (Array.isArray(obj.employees)) return obj.employees;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.rows)) return obj.rows;
  }
  return [];
}

export function filterSelectableEmployees(
  options: NormalizedEmployeeOption[],
  includeInactive = false
): NormalizedEmployeeOption[] {
  if (includeInactive) return options;
  return options.filter((opt) => !isEmployeeProfileLocked(opt.raw));
}

export function normalizeEmployeeOptions(
  employees: any,
  getValue?: (emp: any) => string,
  opts?: { includeInactive?: boolean }
): NormalizedEmployeeOption[] {
  const list = extractEmployeeArray(employees);
  if (list.length === 0) return [];
  const seen = new Set<string>();
  const result: NormalizedEmployeeOption[] = [];
  for (const emp of list) {
    if (!emp) continue;
    const norm = normalizeEmployeeOption(emp, getValue);
    if (!norm.value || seen.has(norm.value)) continue;
    seen.add(norm.value);
    result.push(norm);
  }
  return opts?.includeInactive === false
    ? filterSelectableEmployees(result, false)
    : result;
}

function getMatchRank(opt: NormalizedEmployeeOption, fullQuery: string): number {
  const code = opt.code.toLowerCase();
  const name = opt.name.toLowerCase();

  if (code === fullQuery || name === fullQuery) return 0;
  if (code && code.startsWith(fullQuery)) return 1;
  // Numeric suffix or hyphen segment start (e.g. searching '10098' matches 'C-10098')
  if (code && code.split(/[-_\s]+/).some((seg) => seg.startsWith(fullQuery))) return 2;
  if (name.startsWith(fullQuery)) return 3;
  if (name.split(/\s+/).some((word) => word.startsWith(fullQuery))) return 4;
  if (code.includes(fullQuery)) return 5;
  if (name.includes(fullQuery)) return 6;
  return 7;
}

export function filterAndRankEmployees(
  options: NormalizedEmployeeOption[],
  query: string
): NormalizedEmployeeOption[] {
  const trimmed = (query || '').trim().toLowerCase();
  if (!trimmed) return options;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return options;

  const matched: Array<{ option: NormalizedEmployeeOption; rank: number; index: number }> = [];

  options.forEach((option, index) => {
    const haystack = [
      option.code,
      option.name,
      option.department,
      option.designation,
    ]
      .join(' ')
      .toLowerCase();

    const allMatch = tokens.every((token) => haystack.includes(token));
    if (allMatch) {
      matched.push({
        option,
        rank: getMatchRank(option, trimmed),
        index,
      });
    }
  });

  matched.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return matched.map((m) => m.option);
}

export function isUuidLike(val: unknown): boolean {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

export function findSelectedEmployeeOption(
  options: NormalizedEmployeeOption[],
  value: string
): NormalizedEmployeeOption | null {
  if (!value) return null;
  const exact = options.find((o) => o.value === value);
  if (exact) return exact;
  return (
    options.find(
      (o) =>
        pickString(o.raw?.id) === value ||
        pickString(o.raw?.employeeId) === value ||
        (o.code && o.code === value)
    ) || null
  );
}

export function formatEmployeeTriggerLabel(
  option: NormalizedEmployeeOption,
  includeDepartment = false
): string {
  const base = option.code ? `${option.code} — ${option.name}` : option.name;
  if (includeDepartment && option.department) {
    return `${base} (${option.department})`;
  }
  return base;
}

export function resolveEmployeeDisplayState(params: {
  selectedOption: NormalizedEmployeeOption | null;
  value: string;
  placeholder: string;
  emptyLabel?: string;
  includeDepartment?: boolean;
}): { displayLabel: string; isShowingPlaceholder: boolean } {
  const { selectedOption, value, placeholder, emptyLabel, includeDepartment = false } = params;

  if (selectedOption) {
    return {
      displayLabel: formatEmployeeTriggerLabel(selectedOption, includeDepartment),
      isShowingPlaceholder: false,
    };
  }

  if (!value) {
    return {
      displayLabel: emptyLabel || placeholder,
      isShowingPlaceholder: !emptyLabel,
    };
  }

  // Never expose raw database UUID primary keys in UI triggers when employees are loading,
  // belong to another company, or have been filtered out.
  if (isUuidLike(value)) {
    return {
      displayLabel: emptyLabel || placeholder,
      isShowingPlaceholder: true,
    };
  }

  return {
    displayLabel: value,
    isShowingPlaceholder: false,
  };
}

