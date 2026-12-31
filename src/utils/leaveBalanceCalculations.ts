export interface LeaveEntitlementNumbersInput {
  entitledDays?: unknown;
  openingBalance?: unknown;
  carriedForward?: unknown;
  accrued?: unknown;
  adjustment?: unknown;
  consumed?: unknown;
  pendingApproval?: unknown;
  encashed?: unknown;
  expired?: unknown;
  closingBalance?: unknown;
}

export interface LeaveEntitlementSummary {
  entitledDays: number;
  openingBalance: number;
  carriedForward: number;
  accrued: number;
  adjustment: number;
  consumed: number;
  pendingApproval: number;
  encashed: number;
  expired: number;
  totalQuota: number;
  closingBalance: number;
  availableBalance: number;
  availableAfterPending: number;
  percentageUsed: number;
}

export interface ReconciledEntitlementInput extends LeaveEntitlementNumbersInput {
  approvedApplicationsTotal: unknown;
  pendingApplicationsTotal: unknown;
  standaloneLeaveUsedTotal?: unknown;
  accrualLedgerTotal?: unknown;
}

export interface ReconciledEntitlementResult {
  openingBalance: number;
  carriedForward: number;
  accrued: number;
  adjustment: number;
  consumed: number;
  pendingApproval: number;
  encashed: number;
  expired: number;
  closingBalance: number;
  totalQuota: number;
  availableAfterPending: number;
  percentageUsed: number;
  needsUpdate: boolean;
  normalizedDuplicateAccrual: boolean;
}

export function roundLeaveDays(value: unknown): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(num * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatLeaveDays(value: unknown): string {
  const num = roundLeaveDays(value);
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

/**
 * Computes authoritative leave entitlement totals without double-counting
 * `entitledDays` on top of `openingBalance` / `accrued`.
 */
export function computeEntitlementSummary(
  input: LeaveEntitlementNumbersInput
): LeaveEntitlementSummary {
  const entitledDays = roundLeaveDays(input.entitledDays);
  const openingBalance = roundLeaveDays(input.openingBalance);
  const carriedForward = roundLeaveDays(input.carriedForward);
  const accrued = roundLeaveDays(input.accrued);
  const adjustment = roundLeaveDays(input.adjustment);
  const consumed = Math.max(0, roundLeaveDays(input.consumed));
  const pendingApproval = Math.max(0, roundLeaveDays(input.pendingApproval));
  const encashed = Math.max(0, roundLeaveDays(input.encashed));
  const expired = Math.max(0, roundLeaveDays(input.expired));

  const baseSources = roundLeaveDays(openingBalance + carriedForward + accrued);
  const effectiveBase = baseSources > 0 ? baseSources : Math.max(0, entitledDays);
  const totalQuota = Math.max(0, roundLeaveDays(effectiveBase + adjustment));

  const calculatedClosing = roundLeaveDays(
    effectiveBase + adjustment - consumed - encashed - expired
  );
  const closingBalance =
    input.closingBalance !== undefined && input.closingBalance !== null
      ? roundLeaveDays(input.closingBalance)
      : calculatedClosing;

  const availableAfterPending = roundLeaveDays(Math.max(0, closingBalance - pendingApproval));
  const percentageUsed =
    totalQuota > 0 ? Math.min(100, Math.max(0, Math.round((consumed / totalQuota) * 100))) : 0;

  return {
    entitledDays,
    openingBalance,
    carriedForward,
    accrued,
    adjustment,
    consumed,
    pendingApproval,
    encashed,
    expired,
    totalQuota,
    closingBalance,
    availableBalance: closingBalance,
    availableAfterPending,
    percentageUsed,
  };
}

/**
 * Reconciles an entitlement row's consumed, pendingApproval, and closingBalance
 * against authoritative approved/pending leave applications and standalone manual usage.
 * Also detects and heals the historical onboarding bug where openingBalance and accrued
 * were both initialized to `entitledDays` with zero accrual ledger transactions.
 */
export function computeReconciledEntitlementState(
  input: ReconciledEntitlementInput
): ReconciledEntitlementResult {
  const entitledDays = roundLeaveDays(input.entitledDays);
  const openingBalance = roundLeaveDays(input.openingBalance);
  const carriedForward = roundLeaveDays(input.carriedForward);
  let accrued = roundLeaveDays(input.accrued);
  const adjustment = roundLeaveDays(input.adjustment);
  const encashed = Math.max(0, roundLeaveDays(input.encashed));
  const expired = Math.max(0, roundLeaveDays(input.expired));

  const currentConsumed = roundLeaveDays(input.consumed);
  const currentPending = roundLeaveDays(input.pendingApproval);
  const currentClosing = roundLeaveDays(input.closingBalance);

  const accrualLedgerTotal = roundLeaveDays(input.accrualLedgerTotal ?? 0);
  let normalizedDuplicateAccrual = false;

  if (
    entitledDays > 0 &&
    Math.abs(openingBalance - entitledDays) < 0.001 &&
    Math.abs(accrued - entitledDays) < 0.001 &&
    accrualLedgerTotal === 0
  ) {
    accrued = 0;
    normalizedDuplicateAccrual = true;
  }

  const authoritativeConsumed = Math.max(
    0,
    roundLeaveDays(
      roundLeaveDays(input.approvedApplicationsTotal) +
        Math.max(0, roundLeaveDays(input.standaloneLeaveUsedTotal ?? 0))
    )
  );
  const authoritativePending = Math.max(0, roundLeaveDays(input.pendingApplicationsTotal));

  const baseSources = roundLeaveDays(openingBalance + carriedForward + accrued);
  const effectiveBase = baseSources > 0 ? baseSources : Math.max(0, entitledDays);
  const totalQuota = Math.max(0, roundLeaveDays(effectiveBase + adjustment));
  const authoritativeClosing = roundLeaveDays(
    effectiveBase + adjustment - authoritativeConsumed - encashed - expired
  );

  const needsUpdate =
    normalizedDuplicateAccrual ||
    Math.abs(currentConsumed - authoritativeConsumed) > 0.001 ||
    Math.abs(currentPending - authoritativePending) > 0.001 ||
    Math.abs(currentClosing - authoritativeClosing) > 0.001;

  const availableAfterPending = roundLeaveDays(
    Math.max(0, authoritativeClosing - authoritativePending)
  );
  const percentageUsed =
    totalQuota > 0
      ? Math.min(100, Math.max(0, Math.round((authoritativeConsumed / totalQuota) * 100)))
      : 0;

  return {
    openingBalance,
    carriedForward,
    accrued,
    adjustment,
    consumed: authoritativeConsumed,
    pendingApproval: authoritativePending,
    encashed,
    expired,
    closingBalance: authoritativeClosing,
    totalQuota,
    availableAfterPending,
    percentageUsed,
    needsUpdate,
    normalizedDuplicateAccrual,
  };
}
