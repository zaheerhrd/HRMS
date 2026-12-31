/**
 * Pure status helpers for payroll approval & authorization workflow badges.
 * Prevents post-approval states (FINALIZED, PAID, CLOSED) from falling back
 * to "AWAITING EXECUTIVE SIGN-OFF" or non-final badge styles.
 */

export const AUTHORIZED_PAYROLL_STATUSES = ['APPROVED', 'FINALIZED', 'PAID', 'CLOSED'] as const;
export const FINALIZED_OR_CLOSED_STATUSES = ['FINALIZED', 'PAID', 'CLOSED'] as const;

function normalizeStatus(status: string | null | undefined): string {
  return String(status || '').trim().toUpperCase();
}

export function isPayrollAuthorized(status: string | null | undefined): boolean {
  const s = normalizeStatus(status);
  return (AUTHORIZED_PAYROLL_STATUSES as readonly string[]).includes(s);
}

export function isPayrollFinalizedOrClosed(status: string | null | undefined): boolean {
  const s = normalizeStatus(status);
  return (FINALIZED_OR_CLOSED_STATUSES as readonly string[]).includes(s);
}

export interface ApprovalDossierBadge {
  tone: 'emerald' | 'amber';
  label: string;
}

export function getPayrollApprovalDossierBadge(status: string | null | undefined): ApprovalDossierBadge {
  switch (normalizeStatus(status)) {
    case 'APPROVED':
      return { tone: 'emerald', label: 'AUTHORIZED FOR DISBURSEMENT' };
    case 'FINALIZED':
      return { tone: 'emerald', label: 'APPROVED & FINALIZED' };
    case 'PAID':
      return { tone: 'emerald', label: 'APPROVED & DISBURSED' };
    case 'CLOSED':
      return { tone: 'emerald', label: 'APPROVED & CLOSED' };
    default:
      return { tone: 'amber', label: 'AWAITING EXECUTIVE SIGN-OFF' };
  }
}

export function getPayrollStatusPillClass(status: string | null | undefined, withBorder = false): string {
  const s = normalizeStatus(status);
  if (isPayrollAuthorized(s)) {
    return withBorder
      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
      : 'bg-emerald-100 text-emerald-800';
  }
  if (s === 'APPROVAL_PENDING') {
    return withBorder
      ? 'bg-amber-100 text-amber-800 border border-amber-300'
      : 'bg-amber-100 text-amber-800';
  }
  return withBorder
    ? 'bg-blue-100 text-blue-800 border border-blue-300'
    : 'bg-blue-100 text-blue-800';
}
