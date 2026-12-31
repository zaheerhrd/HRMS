export interface OrgCompanyInput {
  id: string;
  companyCode: string;
  companyName: string;
  legalName: string;
  ntn?: string | null;
  strn?: string | null;
  province?: string | null;
  city?: string | null;
  status?: string | null;
}

export interface OrgLocationInput {
  id: string;
  companyId: string | null;
  locationCode: string;
  locationName: string;
  locationType: string;
  city?: string | null;
  province?: string | null;
  status?: string | null;
}

export interface ExistingComplianceEstablishmentInput {
  id: string;
  companyId: string;
  locationId?: string | null;
  establishmentCode: string;
  establishmentName: string;
  fbrNtn?: string | null;
  fbrStrn?: string | null;
}

export interface PlannedEstablishmentInsert {
  companyId: string;
  locationId: string | null;
  establishmentCode: string;
  establishmentName: string;
  establishmentType: string;
  jurisdictionCode: string;
  businessActivity: string;
  fbrNtn: string | null;
  fbrStrn: string | null;
  socialSecurityInstitution: string;
  standingOrdersApplicable: boolean;
  factoryActApplicable: boolean;
  shopsActApplicable: boolean;
  status: string;
  notes: string;
}

export interface PlannedEstablishmentBackfill {
  id: string;
  locationId: string | null;
  fbrNtn: string | null;
  fbrStrn: string | null;
}

export function mapLocationTypeToEstablishmentType(locationType?: string | null): string {
  const norm = (locationType || '').trim().toLowerCase();
  if (norm.includes('plant') || norm.includes('factory') || norm.includes('manufacturing')) {
    return 'MANUFACTURING_PLANT';
  }
  if (norm.includes('warehouse') || norm.includes('logistics') || norm.includes('depot')) {
    return 'WAREHOUSE';
  }
  if (norm.includes('shop') || norm.includes('retail')) {
    return 'RETAIL_SHOP';
  }
  return 'OFFICE';
}

export function mapProvinceToJurisdiction(province?: string | null): string {
  const norm = (province || '').trim().toLowerCase();
  if (norm.includes('khyber') || norm === 'kp' || norm === 'kpk') {
    return 'KHYBER_PAKHTUNKHWA';
  }
  if (norm.includes('islamabad') || norm === 'ict') {
    return 'ISLAMABAD_CAPITAL_TERRITORY';
  }
  if (norm.includes('sindh')) {
    return 'SINDH';
  }
  if (norm.includes('balochistan')) {
    return 'BALOCHISTAN';
  }
  if (norm.includes('federal')) {
    return 'FEDERAL';
  }
  return 'PUNJAB';
}

export function computeMissingOrgEstablishments(params: {
  companies: OrgCompanyInput[];
  locations: OrgLocationInput[];
  existingEstablishments: ExistingComplianceEstablishmentInput[];
}): {
  toInsert: PlannedEstablishmentInsert[];
  backfills: PlannedEstablishmentBackfill[];
} {
  const activeCompanies = params.companies.filter((c) => (c.status || 'ACTIVE') !== 'INACTIVE');
  const activeLocations = params.locations.filter((l) => (l.status || 'ACTIVE') !== 'INACTIVE');

  const companyById = new Map<string, OrgCompanyInput>(activeCompanies.map((c) => [c.id, c]));

  const linkedLocationKeys = new Set<string>();
  const codeByCompany = new Set<string>();
  const companiesWithEstablishments = new Set<string>();

  for (const est of params.existingEstablishments) {
    companiesWithEstablishments.add(est.companyId);
    codeByCompany.add(`${est.companyId}::${est.establishmentCode.trim().toUpperCase()}`);
    if (est.locationId) {
      linkedLocationKeys.add(`${est.companyId}::${est.locationId}`);
    }
  }

  const toInsert: PlannedEstablishmentInsert[] = [];
  const backfills: PlannedEstablishmentBackfill[] = [];

  for (const loc of activeLocations) {
    if (!loc.companyId) continue;
    const comp = companyById.get(loc.companyId);
    if (!comp) continue;

    const locKey = `${comp.id}::${loc.id}`;
    if (linkedLocationKeys.has(locKey)) {
      continue;
    }

    const locCodeUpper = loc.locationCode.trim().toUpperCase();
    const matchedUnlinked = params.existingEstablishments.find(
      (est) =>
        est.companyId === comp.id &&
        !est.locationId &&
        (est.establishmentCode.trim().toUpperCase() === locCodeUpper ||
          est.establishmentName.toLowerCase().includes(loc.locationName.trim().toLowerCase()))
    );

    if (matchedUnlinked) {
      backfills.push({
        id: matchedUnlinked.id,
        locationId: loc.id,
        fbrNtn: matchedUnlinked.fbrNtn || comp.ntn || null,
        fbrStrn: matchedUnlinked.fbrStrn || comp.strn || null,
      });
      linkedLocationKeys.add(locKey);
      continue;
    }

    let codeCandidate = loc.locationCode.trim().toUpperCase();
    if (codeByCompany.has(`${comp.id}::${codeCandidate}`)) {
      codeCandidate = `${codeCandidate}-${loc.id.slice(0, 4).toUpperCase()}`;
    }
    codeByCompany.add(`${comp.id}::${codeCandidate}`);
    linkedLocationKeys.add(locKey);
    companiesWithEstablishments.add(comp.id);

    const estType = mapLocationTypeToEstablishmentType(loc.locationType);
    const jurisdiction = mapProvinceToJurisdiction(loc.province || comp.province);
    const alreadyIncludesCompany = loc.locationName
      .toLowerCase()
      .includes(comp.companyName.trim().toLowerCase());

    toInsert.push({
      companyId: comp.id,
      locationId: loc.id,
      establishmentCode: codeCandidate.slice(0, 50),
      establishmentName: (alreadyIncludesCompany
        ? loc.locationName.trim()
        : `${comp.companyName.trim()} — ${loc.locationName.trim()}`
      ).slice(0, 150),
      establishmentType: estType,
      jurisdictionCode: jurisdiction,
      businessActivity: [loc.locationType, loc.city, loc.province].filter(Boolean).join(' • ').slice(0, 255),
      fbrNtn: comp.ntn || null,
      fbrStrn: comp.strn || null,
      socialSecurityInstitution: jurisdiction === 'KHYBER_PAKHTUNKHWA' ? 'KPK_ESSI' : 'PESSI',
      standingOrdersApplicable: true,
      factoryActApplicable: estType === 'MANUFACTURING_PLANT',
      shopsActApplicable: estType !== 'MANUFACTURING_PLANT',
      status: 'ACTIVE',
      notes: 'Auto-linked from Organization Master (Company & Physical Location).',
    });
  }

  for (const comp of activeCompanies) {
    if (companiesWithEstablishments.has(comp.id)) continue;

    const hqCode = `${(comp.companyCode || 'CMP').trim().toUpperCase()}-HQ`.slice(0, 50);
    if (codeByCompany.has(`${comp.id}::${hqCode}`)) continue;

    const jurisdiction = mapProvinceToJurisdiction(comp.province);
    codeByCompany.add(`${comp.id}::${hqCode}`);
    companiesWithEstablishments.add(comp.id);

    toInsert.push({
      companyId: comp.id,
      locationId: null,
      establishmentCode: hqCode,
      establishmentName: (comp.legalName || comp.companyName).trim().slice(0, 150),
      establishmentType: 'OFFICE',
      jurisdictionCode: jurisdiction,
      businessActivity: ['Corporate Head Office', comp.city, comp.province].filter(Boolean).join(' • ').slice(0, 255),
      fbrNtn: comp.ntn || null,
      fbrStrn: comp.strn || null,
      socialSecurityInstitution: jurisdiction === 'KHYBER_PAKHTUNKHWA' ? 'KPK_ESSI' : 'PESSI',
      standingOrdersApplicable: true,
      factoryActApplicable: false,
      shopsActApplicable: true,
      status: 'ACTIVE',
      notes: 'Auto-linked from Company Master.',
    });
  }

  return { toInsert, backfills };
}
