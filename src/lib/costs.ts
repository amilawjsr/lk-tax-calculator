/** What a month of living costs, one line at a time. The user can name and change every line. */
import { insidePrice, VAT } from "./spending";

/**
 * How much of a cost usually carries VAT. Homes to rent, schooling, medicine and loan
 * payments are free of it, and food, travel and bills are mixed.
 */
export const COST_KINDS = { home: 0, food: 0.5, travel: 0.5, bills: 0.5, loan: 0, school: 0, health: 0, family: 0, fun: 1, other: 1 } as const;
export type CostKind = keyof typeof COST_KINDS;
export const COST_IDS = Object.keys(COST_KINDS) as CostKind[];
export const MAX_COSTS = 12;

export interface Cost {
  id: string;
  kind: CostKind;
  /** The user's own name for it */
  name?: string;
  value: number;
  /** Share of it with VAT in the price: none, some or all */
  vat: number;
}

/** An example month, as shares of living costs, until the user puts in their own. */
const EXAMPLE: Array<[CostKind, number]> = [["home", 0.27], ["food", 0.33], ["travel", 0.17], ["bills", 0.1], ["other", 0.13]];

export const exampleCosts = (spent: number): Cost[] => EXAMPLE.map(([kind, share]) => ({ id: kind, kind, value: Math.round((spent * share) / 100) * 100, vat: COST_KINDS[kind] }));

export const sumCosts = (list: Cost[]) => list.reduce((s, c) => s + c.value, 0);
export const vatOf = (c: Cost) => c.value * c.vat * insidePrice(VAT);

export function newCost(kind: CostKind, value: number, name?: string): Cost {
  return { id: `${kind}-${Date.now().toString(36)}`, kind, name, value, vat: COST_KINDS[kind] };
}

/** Reads what was kept on this device, and drops anything that does not look right. */
export function readCosts(text: string | null): Cost[] | null {
  try {
    const list: unknown = JSON.parse(text ?? "null");
    if (!Array.isArray(list)) return null;
    return list
      .filter((c): c is Cost => !!c && typeof c.id === "string" && c.kind in COST_KINDS && Number.isFinite(c.value) && c.value >= 0 && [0, 0.5, 1].includes(c.vat))
      .slice(0, MAX_COSTS)
      .map((c) => ({ id: c.id, kind: c.kind, value: Math.min(c.value, 9_999_999_999), vat: c.vat, ...(typeof c.name === "string" && c.name ? { name: c.name.slice(0, 40) } : {}) }));
  } catch {
    return null;
  }
}
