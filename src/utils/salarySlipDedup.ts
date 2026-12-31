/**
 * Deduplicates salary slip records by a composite key (typically payrollPeriodId + employeeId),
 * keeping the most recent record when duplicate snapshots exist while preserving list order.
 */
export function deduplicateSalarySlips<T>(
  items: T[],
  getKey: (item: T) => string,
  getTimestamp?: (item: T) => string | Date | number | null | undefined
): T[] {
  const indexByKey = new Map<string, number>();
  const timeByKey = new Map<string, number>();
  const result: T[] = [];

  const toMillis = (val: string | Date | number | null | undefined): number => {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const ms = val instanceof Date ? val.getTime() : Date.parse(val);
    return Number.isFinite(ms) ? ms : 0;
  };

  for (const item of items) {
    const key = getKey(item);
    const ts = getTimestamp ? toMillis(getTimestamp(item)) : 0;
    const existingIdx = indexByKey.get(key);

    if (existingIdx === undefined) {
      indexByKey.set(key, result.length);
      timeByKey.set(key, ts);
      result.push(item);
    } else {
      const existingTs = timeByKey.get(key) ?? 0;
      if (ts >= existingTs) {
        timeByKey.set(key, ts);
        result[existingIdx] = item;
      }
    }
  }

  return result;
}
