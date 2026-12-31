export interface GeoProvinceOption {
  id: string;
  name: string;
  code?: string | null;
  country?: string | null;
  isActive?: boolean | null;
}

export interface GeoCityOption {
  id: string;
  name: string;
  code?: string | null;
  provinceId?: string | null;
  provinceName?: string | null;
  country?: string | null;
  isActive?: boolean | null;
}

function norm(value?: string | null): string {
  return (value || '').trim().toLowerCase();
}

export function getCountryOptions(
  provinces: GeoProvinceOption[],
  cities: GeoCityOption[],
  currentCountry?: string | null
): string[] {
  const seen = new Map<string, string>();

  const add = (raw?: string | null) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) seen.set(key, trimmed);
  };

  for (const p of provinces) {
    if (p.isActive !== false) add(p.country);
  }
  for (const c of cities) {
    if (c.isActive !== false) add(c.country);
  }
  if (seen.size === 0) {
    add('Pakistan');
  }
  add(currentCountry);

  return Array.from(seen.values()).sort((a, b) => {
    if (norm(a) === 'pakistan' && norm(b) !== 'pakistan') return -1;
    if (norm(b) === 'pakistan' && norm(a) !== 'pakistan') return 1;
    return a.localeCompare(b);
  });
}

export function getProvinceOptions(
  provinces: GeoProvinceOption[],
  selectedCountry?: string | null,
  currentProvince?: string | null
): Array<{ id: string; name: string; country: string; isLegacy?: boolean }> {
  const targetCountry = norm(selectedCountry);
  const active = provinces.filter((p) => {
    if (p.isActive === false) return false;
    if (!targetCountry) return true;
    const provCountry = norm(p.country) || 'pakistan';
    return provCountry === targetCountry;
  });

  const options: Array<{ id: string; name: string; country: string; isLegacy?: boolean }> = [];
  const seenNames = new Set<string>();

  for (const p of active) {
    const trimmed = p.name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenNames.has(key)) {
      seenNames.add(key);
      options.push({
        id: p.id,
        name: trimmed,
        country: (p.country || 'Pakistan').trim(),
      });
    }
  }

  const trimmedCurrent = (currentProvince || '').trim();
  if (trimmedCurrent && !seenNames.has(trimmedCurrent.toLowerCase())) {
    options.push({
      id: `legacy-province:${trimmedCurrent}`,
      name: trimmedCurrent,
      country: (selectedCountry || 'Pakistan').trim() || 'Pakistan',
      isLegacy: true,
    });
  }

  return options;
}

function resolveCityProvinceName(
  city: GeoCityOption,
  provincesById: Map<string, GeoProvinceOption>
): string {
  if (city.provinceName && city.provinceName.trim()) {
    return city.provinceName.trim();
  }
  if (city.provinceId && provincesById.has(city.provinceId)) {
    return (provincesById.get(city.provinceId)?.name || '').trim();
  }
  return '';
}

export function getCityOptions(
  cities: GeoCityOption[],
  provinces: GeoProvinceOption[],
  selectedCountry?: string | null,
  selectedProvince?: string | null,
  currentCity?: string | null
): Array<{ id: string; name: string; provinceName: string; country: string; isLegacy?: boolean }> {
  const provincesById = new Map<string, GeoProvinceOption>();
  for (const p of provinces) {
    provincesById.set(p.id, p);
  }

  const targetProvince = norm(selectedProvince);
  const targetCountry = norm(selectedCountry);

  const filtered = cities.filter((c) => {
    if (c.isActive === false) return false;
    const provName = resolveCityProvinceName(c, provincesById);
    const cityCountry = norm(c.country) || norm(c.provinceId ? provincesById.get(c.provinceId)?.country : '') || 'pakistan';

    if (targetProvince) {
      return norm(provName) === targetProvince;
    }
    if (targetCountry) {
      return cityCountry === targetCountry;
    }
    return true;
  });

  const options: Array<{ id: string; name: string; provinceName: string; country: string; isLegacy?: boolean }> = [];
  const seenNames = new Set<string>();

  for (const c of filtered) {
    const trimmed = c.name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenNames.has(key)) {
      seenNames.add(key);
      options.push({
        id: c.id,
        name: trimmed,
        provinceName: resolveCityProvinceName(c, provincesById),
        country: (c.country || (c.provinceId ? provincesById.get(c.provinceId)?.country : '') || 'Pakistan').trim(),
      });
    }
  }

  const trimmedCurrent = (currentCity || '').trim();
  if (trimmedCurrent && !seenNames.has(trimmedCurrent.toLowerCase())) {
    options.push({
      id: `legacy-city:${trimmedCurrent}`,
      name: trimmedCurrent,
      provinceName: (selectedProvince || '').trim(),
      country: (selectedCountry || 'Pakistan').trim() || 'Pakistan',
      isLegacy: true,
    });
  }

  return options;
}

export function resolveLocationOnCityChange(
  nextCityName: string,
  cities: GeoCityOption[],
  provinces: GeoProvinceOption[],
  currentProvince?: string | null,
  currentCountry?: string | null
): { city: string; province: string; country: string } {
  const trimmedCity = (nextCityName || '').trim();
  if (!trimmedCity) {
    return {
      city: '',
      province: (currentProvince || '').trim(),
      country: (currentCountry || 'Pakistan').trim() || 'Pakistan',
    };
  }

  const provincesById = new Map<string, GeoProvinceOption>();
  for (const p of provinces) provincesById.set(p.id, p);

  const matchingCities = cities.filter(
    (c) => c.isActive !== false && norm(c.name) === norm(trimmedCity)
  );

  // Prefer city in currently selected province if duplicate city names exist
  const preferred =
    matchingCities.find((c) => norm(resolveCityProvinceName(c, provincesById)) === norm(currentProvince)) ||
    matchingCities[0];

  if (!preferred) {
    return {
      city: trimmedCity,
      province: (currentProvince || '').trim(),
      country: (currentCountry || 'Pakistan').trim() || 'Pakistan',
    };
  }

  const resolvedProvince =
    resolveCityProvinceName(preferred, provincesById) || (currentProvince || '').trim();
  const matchedProvinceObj = provinces.find(
    (p) => norm(p.name) === norm(resolvedProvince)
  );
  const resolvedCountry =
    (preferred.country || matchedProvinceObj?.country || currentCountry || 'Pakistan').trim() ||
    'Pakistan';

  return {
    city: preferred.name.trim(),
    province: resolvedProvince,
    country: resolvedCountry,
  };
}

export function resolveLocationOnProvinceChange(
  nextProvinceName: string,
  provinces: GeoProvinceOption[],
  cities: GeoCityOption[],
  currentCity?: string | null,
  currentCountry?: string | null
): { city: string; province: string; country: string } {
  const trimmedProv = (nextProvinceName || '').trim();
  const matchedProv = provinces.find(
    (p) => p.isActive !== false && norm(p.name) === norm(trimmedProv)
  );
  const nextCountry =
    (matchedProv?.country || currentCountry || 'Pakistan').trim() || 'Pakistan';

  if (!trimmedProv) {
    return { city: '', province: '', country: nextCountry };
  }

  const provincesById = new Map<string, GeoProvinceOption>();
  for (const p of provinces) provincesById.set(p.id, p);

  const trimmedCity = (currentCity || '').trim();
  const cityStillValid = trimmedCity
    ? cities.some(
        (c) =>
          c.isActive !== false &&
          norm(c.name) === norm(trimmedCity) &&
          norm(resolveCityProvinceName(c, provincesById)) === norm(trimmedProv)
      )
    : false;

  return {
    city: cityStillValid ? trimmedCity : '',
    province: matchedProv ? matchedProv.name.trim() : trimmedProv,
    country: nextCountry,
  };
}

export function resolveLocationOnCountryChange(
  nextCountry: string,
  provinces: GeoProvinceOption[],
  cities: GeoCityOption[],
  currentProvince?: string | null,
  currentCity?: string | null
): { city: string; province: string; country: string } {
  const trimmedCountry = (nextCountry || '').trim();
  const targetCountry = norm(trimmedCountry);

  const matchedProv = provinces.find(
    (p) =>
      p.isActive !== false &&
      norm(p.name) === norm(currentProvince) &&
      (!targetCountry || (norm(p.country) || 'pakistan') === targetCountry)
  );

  if (!matchedProv) {
    return {
      country: trimmedCountry,
      province: '',
      city: '',
    };
  }

  const provincesById = new Map<string, GeoProvinceOption>();
  for (const p of provinces) provincesById.set(p.id, p);

  const cityValid = currentCity
    ? cities.some(
        (c) =>
          c.isActive !== false &&
          norm(c.name) === norm(currentCity) &&
          norm(resolveCityProvinceName(c, provincesById)) === norm(matchedProv.name)
      )
    : false;

  return {
    country: trimmedCountry,
    province: matchedProv.name.trim(),
    city: cityValid ? (currentCity || '').trim() : '',
  };
}
