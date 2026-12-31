export interface AdjustmentAmountDisplay {
  text: string;
  colorClass: string;
  subLabel: string | null;
}

/**
 * Formats an adjustment row's amount cleanly without redundant '+' or '-' prefixes
 * on normal positive entries. Negative numbers still display their negative sign ('Rs. -10.00')
 * with a clear sub-label indicating deduction/allowance reduction.
 */
export function formatAdjustmentAmountDisplay(
  adjType: 'EARNING' | 'DEDUCTION',
  rawAmount: number | string
): AdjustmentAmountDisplay {
  const amt = Number(rawAmount || 0);
  const absStr = Math.abs(amt).toLocaleString('en-PK', { minimumFractionDigits: 2 });

  if (adjType === 'EARNING') {
    if (amt >= 0) {
      return { text: `Rs. ${absStr}`, colorClass: 'text-emerald-700', subLabel: null };
    }
    return {
      text: `Rs. -${absStr}`,
      colorClass: 'text-rose-700',
      subLabel: null,
    };
  }

  if (amt >= 0) {
    return { text: `Rs. ${absStr}`, colorClass: 'text-rose-700', subLabel: null };
  }
  return {
    text: `Rs. -${absStr}`,
    colorClass: 'text-emerald-700',
    subLabel: null,
  };
}

export function formatAdjustmentSummaryTotal(totalAmount: number): string {
  const amt = Number(totalAmount || 0);
  const absStr = Math.abs(amt).toLocaleString('en-PK');
  return amt < 0 ? `Rs. -${absStr}` : `Rs. ${absStr}`;
}

export function formatPayrollDeductionCell(
  rawAmount: number | string | null | undefined,
  prefix = ''
): string {
  const num = Math.round(Number(rawAmount || 0));
  const formatted = Math.abs(num).toLocaleString('en-PK');
  const signed = num < 0 ? `-${formatted}` : formatted;
  return prefix ? `${prefix}${signed}` : signed;
}
