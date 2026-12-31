export interface OrgLocationOption {
  id: string;
  companyId?: string | null;
  companyName?: string | null;
  locationCode?: string;
  locationName?: string;
  name?: string;
  locationType?: string;
  city?: string | null;
  province?: string | null;
  status?: string;
}

export interface OrgCompanyOption {
  id: string;
  companyCode?: string;
  companyName: string;
  legalName?: string;
  ntn?: string | null;
  strn?: string | null;
  province?: string | null;
  city?: string | null;
}

export function normalizeLocationsPayload(payload: unknown): OrgLocationOption[] {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.locations)) return obj.locations as OrgLocationOption[];
    if (Array.isArray(obj.data)) return obj.data as OrgLocationOption[];
  }
  return [];
}

export function getLocationDisplayName(loc: OrgLocationOption): string {
  return (loc.locationName || loc.name || loc.locationCode || 'Unnamed Location').trim();
}

export function filterLocationsForCompany(
  locations: OrgLocationOption[],
  companyId: string
): OrgLocationOption[] {
  const active = locations.filter((l) => (l.status || 'ACTIVE') !== 'INACTIVE');
  if (!companyId) return active;
  return active.filter((l) => l.companyId === companyId || !l.companyId);
}

export function resolveJurisdictionFromProvince(province?: string | null): string {
  const norm = (province || '').trim().toLowerCase();
  if (norm.includes('khyber') || norm === 'kp' || norm === 'kpk') return 'KHYBER_PAKHTUNKHWA';
  if (norm.includes('islamabad') || norm === 'ict') return 'ISLAMABAD_CAPITAL_TERRITORY';
  if (norm.includes('sindh')) return 'SINDH';
  if (norm.includes('balochistan')) return 'BALOCHISTAN';
  if (norm.includes('federal')) return 'FEDERAL';
  return 'PUNJAB';
}

export function resolveEstablishmentTypeFromLocation(locationType?: string | null): string {
  const norm = (locationType || '').trim().toLowerCase();
  if (norm.includes('plant') || norm.includes('factory')) return 'MANUFACTURING_PLANT';
  if (norm.includes('warehouse')) return 'WAREHOUSE';
  if (norm.includes('shop') || norm.includes('retail')) return 'RETAIL_SHOP';
  return 'OFFICE';
}

export function buildPrefillFromLocation(params: {
  location: OrgLocationOption;
  company?: OrgCompanyOption | null;
}) {
  const { location, company } = params;
  const estType = resolveEstablishmentTypeFromLocation(location.locationType);
  const jurisdiction = resolveJurisdictionFromProvince(location.province || company?.province);
  const locName = getLocationDisplayName(location);
  const compName = company?.companyName?.trim();
  const fullEstName =
    compName && !locName.toLowerCase().includes(compName.toLowerCase())
      ? `${compName} — ${locName}`
      : locName;

  return {
    establishmentCode: (location.locationCode || '').trim(),
    establishmentName: fullEstName,
    establishmentType: estType,
    jurisdictionCode: jurisdiction,
    socialSecurityInstitution: jurisdiction === 'KHYBER_PAKHTUNKHWA' ? 'KPK_ESSI' : 'PESSI',
    businessActivity: [location.locationType, location.city, location.province].filter(Boolean).join(' • '),
    factoryActApplicable: estType === 'MANUFACTURING_PLANT',
    shopsActApplicable: estType !== 'MANUFACTURING_PLANT',
    fbrNtn: company?.ntn || '',
    fbrStrn: company?.strn || '',
  };
}
