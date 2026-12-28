/** The sums every country's rules are built from. */
export interface Cut {
  tax: number;
  social: number;
}

export type Band = [upTo: number, rate: number];

/** Tax on `income` where each band charges its own slice. */
export function bands(income: number, list: Band[]): number {
  let tax = 0;
  let from = 0;
  for (const [upTo, rate] of list) {
    if (income <= from) break;
    tax += (Math.min(income, upTo) - from) * rate;
    from = upTo;
  }
  return tax;
}

export const over = (v: number, floor: number) => Math.max(0, v - floor);
export const upTo = (v: number, cap: number) => Math.min(v, cap);
export const INF = Infinity;
