import { randomUUID } from 'crypto';
import {
  roundInstallmentCurrency,
  validateInstallmentScheduleInputs,
} from '../utils/loanInstallmentPlan.ts';

export type LoanAdjustmentRequestType =
  | 'INSTALLMENT_REVISION'
  | 'TEMPORARY_SUSPENSION'
  | 'ADDITIONAL_PAYMENT'
  | 'FULL_SETTLEMENT';

export interface LoanMasterSnapshot {
  id: string;
  companyId: string;
  employeeId: string;
  outstandingBalance: string | number | null;
  installmentAmount: string | number | null;
  remainingInstallments: number | null;
  loanStatus: string | null;
}

export interface LoanAdjustmentRequestInput {
  requestType: string;
  initiatedBy?: string;
  requestedBy?: string | null;
  reason: string;
  effectiveMonth?: string | null;
  effectiveDate?: string | null;
  proposedInstallment?: string | number | null;
  revisedTenureMonths?: string | number | null;
  lastInstallmentAmount?: string | number | null;
  suspensionStartMonth?: string | null;
  suspensionEndMonth?: string | null;
  suspensionMonths?: string | number | null;
  paymentAmount?: string | number | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  supportingDocumentUrl?: string | null;
}

export type BuildLoanAdjustmentResult =
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      values: {
        id: string;
        companyId: string;
        requestNumber: string;
        loanId: string;
        employeeId: string;
        requestType: string;
        initiatedBy: string;
        requestedBy: string | null;
        reason: string;
        effectiveMonth: string;
        effectiveDate: string;
        currentInstallment: string;
        proposedInstallment: string | null;
        currentTenureMonths: number;
        revisedTenureMonths: number | null;
        suspensionStartMonth: string | null;
        suspensionEndMonth: string | null;
        suspensionMonths: number | null;
        paymentAmount: string | null;
        paymentMethod: string;
        paymentReference: string | null;
        supportingDocumentUrl: string | null;
        currentOutstandingBalance: string;
        newOutstandingBalance: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
      };
    };

/**
 * Pure builder/validator for inserting a `loan_adjustment_requests` record.
 * Always assigns an explicit UUID `id` and `createdAt`/`updatedAt` timestamps so inserts
 * remain resilient even if a PostgreSQL column lacks a DB-level DEFAULT expression.
 */
export function buildLoanAdjustmentInsertValues(
  loan: LoanMasterSnapshot,
  requestNumber: string,
  input: LoanAdjustmentRequestInput,
  now: Date = new Date(),
  generatedId: string = randomUUID()
): BuildLoanAdjustmentResult {
  const curBalance = parseFloat(String(loan.outstandingBalance || '0'));
  const curInst = parseFloat(String(loan.installmentAmount || '0'));
  const curTenure = Number(loan.remainingInstallments || 0);

  let propInst: number | null = null;
  let revTenure: number | null = null;
  let suspMonths: number | null = null;
  let payAmt: number | null = null;
  let newBalance: number = curBalance;

  if (input.requestType === 'INSTALLMENT_REVISION') {
    propInst = roundInstallmentCurrency(input.proposedInstallment);
    if (!Number.isFinite(propInst) || propInst <= 0) {
      return { ok: false, status: 400, error: 'Proposed monthly installment must be greater than 0' };
    }
    const requestedMonths =
      input.revisedTenureMonths !== undefined &&
      input.revisedTenureMonths !== null &&
      String(input.revisedTenureMonths).trim() !== ''
        ? Math.floor(Number(input.revisedTenureMonths))
        : null;

    if (requestedMonths !== null) {
      const check = validateInstallmentScheduleInputs({
        balance: curBalance,
        monthlyInstallment: propInst,
        remainingMonths: requestedMonths,
        lastInstallment: input.lastInstallmentAmount ?? null,
      });
      if (!check.ok) {
        return { ok: false, status: 400, error: check.error };
      }
      propInst = check.effectiveMonthly;
      revTenure = check.effectiveMonths;
    } else {
      revTenure = Math.max(1, Math.ceil(curBalance / propInst));
    }
  } else if (input.requestType === 'TEMPORARY_SUSPENSION') {
    if (!input.suspensionStartMonth || !input.suspensionEndMonth) {
      return { ok: false, status: 400, error: 'Suspension start and end months are required' };
    }
    suspMonths = Number(input.suspensionMonths) || 1;
    if (!Number.isFinite(suspMonths) || suspMonths <= 0 || suspMonths > 6) {
      return { ok: false, status: 400, error: 'Suspension duration must be between 1 and 6 months' };
    }
    revTenure = curTenure + suspMonths;
  } else if (input.requestType === 'ADDITIONAL_PAYMENT') {
    payAmt = parseFloat(String(input.paymentAmount || '0'));
    if (!Number.isFinite(payAmt) || payAmt <= 0) {
      return { ok: false, status: 400, error: 'Payment amount must be greater than 0' };
    }
    if (payAmt >= curBalance) {
      return {
        ok: false,
        status: 400,
        error: 'Payment amount covers or exceeds outstanding balance. Please select Full Loan Settlement instead.',
      };
    }
    newBalance = Math.max(0, curBalance - payAmt);
    revTenure = Math.max(1, Math.ceil(newBalance / (curInst || 1)));
  } else if (input.requestType === 'FULL_SETTLEMENT') {
    payAmt = curBalance;
    newBalance = 0;
    revTenure = 0;
  } else {
    return { ok: false, status: 400, error: 'Invalid request type' };
  }

  return {
    ok: true,
    values: {
      id: generatedId,
      companyId: loan.companyId,
      requestNumber,
      loanId: loan.id,
      employeeId: loan.employeeId,
      requestType: input.requestType,
      initiatedBy: input.initiatedBy || 'HR_FINANCE',
      requestedBy: input.requestedBy || null,
      reason: input.reason,
      effectiveMonth: input.effectiveMonth || now.toISOString().slice(0, 7),
      effectiveDate: input.effectiveDate || now.toISOString().slice(0, 10),
      currentInstallment: String(curInst),
      proposedInstallment: propInst !== null ? String(propInst) : null,
      currentTenureMonths: curTenure,
      revisedTenureMonths: revTenure,
      suspensionStartMonth: input.suspensionStartMonth || null,
      suspensionEndMonth: input.suspensionEndMonth || null,
      suspensionMonths: suspMonths,
      paymentAmount: payAmt !== null ? String(payAmt) : null,
      paymentMethod: input.paymentMethod || 'BANK_TRANSFER',
      paymentReference: input.paymentReference || null,
      supportingDocumentUrl: input.supportingDocumentUrl || null,
      currentOutstandingBalance: String(curBalance),
      newOutstandingBalance: String(newBalance),
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    },
  };
}
