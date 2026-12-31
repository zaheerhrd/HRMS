export interface PeriodLike {
  id: string;
  companyId?: string | null;
  periodName?: string | null;
  salaryMonth?: string | null;
  status?: string | null;
}

const STATUS_PRIORITY: Record<string, number> = {
  PAID: 6,
  CLOSED: 5,
  FINALIZED: 4,
  APPROVED: 3,
  PROCESSING: 2,
  OPEN: 1,
};

function getPeriodStatusPriority(status?: string | null): number {
  return STATUS_PRIORITY[String(status || '').toUpperCase()] || 0;
}

function getDedupeKey(p: PeriodLike): string {
  const m = String(p.salaryMonth || '').trim();
  if (m) return `m:${m}`;
  const n = String(p.periodName || '').trim().toLowerCase();
  if (n) return `n:${n}`;
  return `id:${p.id}`;
}

/**
 * Filters periods by selected company (if a single company is chosen) and deduplicates
 * repeated months across multiple entities so each month appears only once in dropdowns.
 */
export function deduplicateAndFilterPeriods<T extends PeriodLike>(
  periods: T[],
  selectedCompanyIds: string[] = []
): T[] {
  const sorted = [...periods].sort((a, b) =>
    String(a.salaryMonth || a.periodName || '').localeCompare(
      String(b.salaryMonth || b.periodName || '')
    )
  );

  const companyFiltered =
    selectedCompanyIds.length > 0
      ? sorted.filter((p) => !p.companyId || selectedCompanyIds.includes(p.companyId))
      : sorted;

  const bestByKey = new Map<string, T>();
  for (const period of companyFiltered) {
    const key = getDedupeKey(period);
    const existing = bestByKey.get(key);
    if (!existing) {
      bestByKey.set(key, period);
      continue;
    }
    if (getPeriodStatusPriority(period.status) > getPeriodStatusPriority(existing.status)) {
      bestByKey.set(key, period);
    }
  }

  return Array.from(bestByKey.values());
}

/**
 * When company filter changes, ensures the active period ID belongs to `filteredPeriods`,
 * matching the same salaryMonth in the newly filtered company list when possible.
 */
export function resolveNextSelectedPeriodId<T extends PeriodLike>(
  filteredPeriods: T[],
  allPeriods: T[],
  currentPeriodId: string
): string {
  if (filteredPeriods.length === 0) return '';
  if (currentPeriodId && filteredPeriods.some((p) => p.id === currentPeriodId)) {
    return currentPeriodId;
  }
  if (currentPeriodId) {
    const previousPeriod = allPeriods.find((p) => p.id === currentPeriodId);
    if (previousPeriod?.salaryMonth) {
      const sameMonthMatch = filteredPeriods.find(
        (p) => p.salaryMonth === previousPeriod.salaryMonth
      );
      if (sameMonthMatch) return sameMonthMatch.id;
    }
  }
  return filteredPeriods[0].id;
}
