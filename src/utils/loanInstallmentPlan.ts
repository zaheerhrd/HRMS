export function roundInstallmentCurrency(value: string | number | null | undefined): number {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export interface InstallmentPlanResult {
  monthlyInstallment: number;
  remainingMonths: number;
  lastInstallment: number;
}

/**
 * Given balance and an arbitrary monthly installment (e.g. 12546, 16660, 47814),
 * computes exact remaining months and final installment without exceeding balance.
 */
export function derivePlanFromMonthlyInstallment(
  balanceInput: number,
  monthlyInput: number
): InstallmentPlanResult {
  const balance = Math.max(0, roundInstallmentCurrency(balanceInput));
  const monthly = Math.max(0, roundInstallmentCurrency(monthlyInput));
  if (balance <= 0.005) {
    return { monthlyInstallment: monthly, remainingMonths: 0, lastInstallment: 0 };
  }
  if (monthly <= 0) {
    return { monthlyInstallment: 0, remainingMonths: 1, lastInstallment: balance };
  }
  if (monthly >= balance - 0.005) {
    return { monthlyInstallment: monthly, remainingMonths: 1, lastInstallment: balance };
  }
  const months = Math.max(1, Math.ceil((balance - 0.005) / monthly));
  const last = roundInstallmentCurrency(balance - monthly * (months - 1));
  return {
    monthlyInstallment: monthly,
    remainingMonths: months,
    lastInstallment: Math.max(0, last),
  };
}

/**
 * Given balance, current monthly installment, and a user-specified Remaining Months (e.g. 2 instead of 3),
 * folds any remaining small balance into the Last Installment (e.g. 16666 + 388 = 17054) when valid,
 * or splits evenly if current monthly installment cannot stretch across the requested months.
 */
export function derivePlanFromRemainingMonths(
  balanceInput: number,
  currentMonthlyInput: number,
  remainingMonthsInput: number
): InstallmentPlanResult {
  const balance = Math.max(0, roundInstallmentCurrency(balanceInput));
  const months = Math.max(1, Math.floor(Number(remainingMonthsInput) || 1));
  const curMonthly = Math.max(0, roundInstallmentCurrency(currentMonthlyInput));

  if (balance <= 0.005) {
    return { monthlyInstallment: curMonthly, remainingMonths: 0, lastInstallment: 0 };
  }
  if (months === 1) {
    return {
      monthlyInstallment: balance,
      remainingMonths: 1,
      lastInstallment: balance,
    };
  }

  // If keeping current monthly installment for (months - 1) leaves a strictly positive last installment,
  // fold the remaining balance (e.g. 388) into the final installment (e.g. 16,666 + 388 = 17,054).
  if (curMonthly > 0 && curMonthly * (months - 1) < balance - 0.005) {
    const last = roundInstallmentCurrency(balance - curMonthly * (months - 1));
    return {
      monthlyInstallment: curMonthly,
      remainingMonths: months,
      lastInstallment: last,
    };
  }

  // Otherwise recalculate an even monthly installment across the requested number of months.
  const evenMonthly = Math.floor((balance / months) * 100) / 100;
  const adjustedLast = roundInstallmentCurrency(balance - evenMonthly * (months - 1));
  return {
    monthlyInstallment: evenMonthly,
    remainingMonths: months,
    lastInstallment: adjustedLast,
  };
}

/**
 * Given balance, Remaining Months, and an explicit Last Installment (e.g. 17054 for 2 months),
 * solves for the equal Monthly Installment for the first (Remaining Months - 1) months.
 */
export function derivePlanFromLastInstallment(
  balanceInput: number,
  remainingMonthsInput: number,
  lastInstallmentInput: number
): InstallmentPlanResult & { valid: boolean; error?: string } {
  const balance = Math.max(0, roundInstallmentCurrency(balanceInput));
  const months = Math.max(1, Math.floor(Number(remainingMonthsInput) || 1));
  const last = Math.max(0, roundInstallmentCurrency(lastInstallmentInput));

  if (balance <= 0.005) {
    return { valid: true, monthlyInstallment: 0, remainingMonths: 0, lastInstallment: 0 };
  }
  if (months === 1) {
    if (Math.abs(last - balance) > 0.01) {
      return {
        valid: false,
        monthlyInstallment: balance,
        remainingMonths: 1,
        lastInstallment: last,
        error: `With 1 remaining month, the last installment must equal the full balance (Rs. ${balance.toLocaleString()}).`,
      };
    }
    return { valid: true, monthlyInstallment: balance, remainingMonths: 1, lastInstallment: balance };
  }

  if (last <= 0) {
    return {
      valid: false,
      monthlyInstallment: 0,
      remainingMonths: months,
      lastInstallment: last,
      error: 'Last installment amount must be greater than zero.',
    };
  }
  if (last >= balance - 0.005) {
    return {
      valid: false,
      monthlyInstallment: 0,
      remainingMonths: months,
      lastInstallment: last,
      error: `With ${months} remaining months, last installment must be less than the current balance (Rs. ${balance.toLocaleString()}).`,
    };
  }

  const regularSum = roundInstallmentCurrency(balance - last);
  const monthly = roundInstallmentCurrency(regularSum / (months - 1));
  return {
    valid: true,
    monthlyInstallment: monthly,
    remainingMonths: months,
    lastInstallment: last,
  };
}

export function validateInstallmentScheduleInputs(params: {
  balance: string | number;
  monthlyInstallment: string | number;
  remainingMonths: string | number;
  lastInstallment?: string | number | null;
}): { ok: true; effectiveMonthly: number; effectiveMonths: number; effectiveLast: number } | { ok: false; error: string } {
  const balance = roundInstallmentCurrency(params.balance);
  const months = Math.floor(Number(params.remainingMonths) || 0);
  const monthly = roundInstallmentCurrency(params.monthlyInstallment);
  const lastInput =
    params.lastInstallment !== undefined && params.lastInstallment !== null && String(params.lastInstallment) !== ''
      ? roundInstallmentCurrency(params.lastInstallment)
      : null;

  if (balance <= 0.005) {
    return { ok: false, error: 'Loan balance must be greater than zero.' };
  }
  if (months < 1 || months > 120) {
    return { ok: false, error: 'Remaining months must be between 1 and 120.' };
  }
  if (months === 1) {
    if (lastInput !== null && Math.abs(lastInput - balance) > 0.05) {
      return {
        ok: false,
        error: `With 1 remaining month, the last installment must equal the full remaining balance (Rs. ${balance.toLocaleString()}).`,
      };
    }
    return { ok: true, effectiveMonthly: balance, effectiveMonths: 1, effectiveLast: balance };
  }

  if (monthly <= 0) {
    return { ok: false, error: 'Monthly installment must be greater than zero.' };
  }

  const priorTotal = roundInstallmentCurrency(monthly * (months - 1));
  if (priorTotal >= balance - 0.005) {
    return {
      ok: false,
      error: `${months - 1} months × Rs. ${monthly.toLocaleString()} (Rs. ${priorTotal.toLocaleString()}) already covers or exceeds the balance (Rs. ${balance.toLocaleString()}). Reduce Remaining Months or Monthly Installment.`,
    };
  }

  const exactRemainder = roundInstallmentCurrency(balance - priorTotal);
  if (lastInput !== null && Math.abs(lastInput - exactRemainder) > 1.0) {
    return {
      ok: false,
      error: `Total of first ${months - 1} installments (Rs. ${priorTotal.toLocaleString()}) + Last Installment (Rs. ${lastInput.toLocaleString()}) = Rs. ${(priorTotal + lastInput).toLocaleString()}, which does not equal the balance (Rs. ${balance.toLocaleString()}).`,
    };
  }

  return {
    ok: true,
    effectiveMonthly: monthly,
    effectiveMonths: months,
    effectiveLast: exactRemainder,
  };
}
