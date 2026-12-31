const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

export function toUuidOrNull(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

export function isUnsetOrDefaultCompanyId(val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val !== 'string') return true;
  const trimmed = val.trim().toLowerCase();
  return trimmed === '' || trimmed === 'default' || trimmed === 'all' || trimmed === 'null' || trimmed === 'undefined';
}

export function buildNextReference(
  prefix: string,
  existingReferences: Array<string | null | undefined>,
  padLength = 3
): string {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matcher = new RegExp(`^${escaped}-(\\d+)$`, 'i');
  let maxNum = 0;

  for (const ref of existingReferences) {
    if (!ref) continue;
    const match = ref.trim().match(matcher);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(padLength, '0')}`;
}

export function sanitizeOptionalString(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface NormalizedIncidentInsert {
  companyId: string;
  locationId: string | null;
  departmentId: string | null;
  incidentReference: string;
  incidentCategory: string;
  incidentSeverity: string;
  incidentDate?: string;
  incidentTime: string | null;
  specificArea: string;
  title: string;
  description: string;
  immediateActionTaken: string | null;
  affectedPersonType: string;
  reportedByEmployeeId: string | null;
  reportedByName: string;
  witnessNames: string | null;
  equipmentMachineryInvolved: string | null;
  supervisorInCharge: string | null;
  status: string;
  isInjuryInvolved: boolean;
  isLostTimeInjury: boolean;
  lostWorkDays: number;
  evidenceDocUrls: string | null;
}

export function buildIncidentInsertPayload(
  data: Record<string, any>,
  resolvedCompanyId: string,
  incidentReference: string,
  fallbackReporterName?: string | null
): NormalizedIncidentInsert {
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const description = typeof data.description === 'string' ? data.description.trim() : '';

  return {
    companyId: resolvedCompanyId,
    locationId: toUuidOrNull(data.locationId),
    departmentId: toUuidOrNull(data.departmentId),
    incidentReference,
    incidentCategory: sanitizeOptionalString(data.incidentCategory) || 'MACHINERY_PINCH',
    incidentSeverity: sanitizeOptionalString(data.incidentSeverity) || 'FIRST_AID_ONLY',
    ...(sanitizeOptionalString(data.incidentDate) ? { incidentDate: sanitizeOptionalString(data.incidentDate)! } : {}),
    incidentTime: sanitizeOptionalString(data.incidentTime),
    specificArea: sanitizeOptionalString(data.specificArea) || 'Plant Floor',
    title,
    description,
    immediateActionTaken: sanitizeOptionalString(data.immediateActionTaken),
    affectedPersonType: sanitizeOptionalString(data.affectedPersonType) || 'EMPLOYEE',
    reportedByEmployeeId: toUuidOrNull(data.reportedByEmployeeId),
    reportedByName:
      sanitizeOptionalString(data.reportedByName) ||
      sanitizeOptionalString(fallbackReporterName) ||
      'Safety Inspector',
    witnessNames: sanitizeOptionalString(data.witnessNames),
    equipmentMachineryInvolved: sanitizeOptionalString(data.equipmentMachineryInvolved),
    supervisorInCharge: sanitizeOptionalString(data.supervisorInCharge),
    status: sanitizeOptionalString(data.status) || 'REPORTED',
    isInjuryInvolved: Boolean(data.isInjuryInvolved),
    isLostTimeInjury: Boolean(data.isLostTimeInjury),
    lostWorkDays: Math.max(0, Number.isFinite(Number(data.lostWorkDays)) ? Number(data.lostWorkDays) : 0),
    evidenceDocUrls: sanitizeOptionalString(data.evidenceDocUrls),
  };
}
