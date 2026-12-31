export interface ConsolidatableClearanceTask {
  id: string;
  caseId?: string | null;
  departmentCode: string;
  departmentName?: string | null;
  taskDescription?: string | null;
  checklistSummary?: string | null;
  status: string;
  recoveryAmountAssessed?: string | number | null;
  remarks?: string | null;
  issuesReported?: string | null;
  clearedAt?: string | Date | null;
  clearedByUserId?: string | null;
  clearedByName?: string | null;
  [key: string]: any;
}

const PLACEHOLDER_DESCRIPTION = 'Standard handover task';

export function parseChecklistJson(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
    }
  } catch {
    // Fallback below
  }
  return trimmed
    .split(/\s*[•\n]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatChecklistSummary(items: Array<string | null | undefined>): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'string') continue;
    for (const part of raw.split(/\s*[•\n]\s*/)) {
      const item = part.trim();
      if (!item) continue;
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push(item);
    }
  }

  const meaningful = cleaned.filter(
    (item) => item.toLowerCase() !== PLACEHOLDER_DESCRIPTION.toLowerCase()
  );

  if (meaningful.length > 0) {
    return meaningful.join(' • ');
  }

  return cleaned.length > 0 ? cleaned.join(' • ') : PLACEHOLDER_DESCRIPTION;
}

const CLEARED_TERMINAL_STATUSES = new Set(['CLEARED', 'WAIVED', 'NOT_APPLICABLE']);

export function resolveConsolidatedStatus(statuses: string[]): string {
  if (statuses.length === 0) return 'PENDING';
  const normalized = statuses.map((s) => String(s || 'PENDING').toUpperCase());

  if (normalized.includes('ISSUE_REPORTED')) return 'ISSUE_REPORTED';
  if (normalized.includes('REJECTED')) return 'REJECTED';
  if (normalized.includes('REQUIRES_REVIEW')) return 'REQUIRES_REVIEW';

  if (normalized.every((s) => CLEARED_TERMINAL_STATUSES.has(s))) {
    if (normalized.every((s) => s === 'WAIVED')) return 'WAIVED';
    if (normalized.every((s) => s === 'NOT_APPLICABLE')) return 'NOT_APPLICABLE';
    return 'CLEARED';
  }

  if (
    normalized.some((s) => CLEARED_TERMINAL_STATUSES.has(s) || s === 'IN_PROGRESS')
  ) {
    return 'IN_PROGRESS';
  }

  return 'PENDING';
}

export function consolidateClearanceTasksByDepartment<T extends ConsolidatableClearanceTask>(
  tasks: T[]
): Array<T & { siblingTaskIds: string[]; taskCount: number; checklistSummary: string }> {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];

  const groups = new Map<string, T[]>();
  const orderedKeys: string[] = [];

  for (const task of tasks) {
    const key = `${task.caseId || 'single'}::${task.departmentCode}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      orderedKeys.push(key);
    }
    groups.get(key)!.push(task);
  }

  return orderedKeys.map((key) => {
    const group = groups.get(key)!;
    const primary = group[0];

    const checklistSummary = formatChecklistSummary(
      group.flatMap((t) => [t.taskDescription, t.checklistSummary])
    );

    const status = resolveConsolidatedStatus(group.map((t) => t.status));

    const totalRecovery = group.reduce((sum, t) => {
      const val = Number(t.recoveryAmountAssessed ?? 0);
      return sum + (Number.isFinite(val) ? val : 0);
    }, 0);

    const distinctRemarks = Array.from(
      new Set(
        group
          .map((t) => (typeof t.remarks === 'string' ? t.remarks.trim() : ''))
          .filter(Boolean)
      )
    );

    const distinctIssues = Array.from(
      new Set(
        group
          .map((t) => (typeof t.issuesReported === 'string' ? t.issuesReported.trim() : ''))
          .filter(Boolean)
      )
    );

    const clearedEntries = group
      .filter((t) => t.clearedAt)
      .sort(
        (a, b) =>
          new Date(b.clearedAt as string | Date).getTime() -
          new Date(a.clearedAt as string | Date).getTime()
      );
    const latestCleared = clearedEntries[0];

    return {
      ...primary,
      taskDescription: checklistSummary,
      checklistSummary,
      status,
      recoveryAmountAssessed: totalRecovery.toFixed(2),
      remarks: distinctRemarks.length > 0 ? distinctRemarks.join(' | ') : primary.remarks ?? null,
      issuesReported:
        distinctIssues.length > 0 ? distinctIssues.join(' | ') : primary.issuesReported ?? null,
      clearedAt: status === 'CLEARED' ? latestCleared?.clearedAt ?? primary.clearedAt ?? null : null,
      clearedByUserId:
        status === 'CLEARED'
          ? latestCleared?.clearedByUserId ?? primary.clearedByUserId ?? null
          : null,
      clearedByName:
        status === 'CLEARED' ? latestCleared?.clearedByName ?? primary.clearedByName ?? null : null,
      siblingTaskIds: group.map((t) => t.id),
      taskCount: group.length,
    };
  });
}
