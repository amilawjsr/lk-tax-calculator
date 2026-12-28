/** What a month of living costs, one line at a time. The user can name and change every line. */
import { insidePrice, VAT } from "./spending";

/**
 * How much of a cost usually carries VAT. Homes to rent, schooling, medicine and loan
 * payments are free of it, and food, travel and bills are mixed.
 */
export const COST_KINDS = {
  home: 0, food: 0.5, travel: 0.5, bills: 0.5, loan: 0, school: 0, health: 0, family: 0, fun: 1, other: 1,
  lease: 0, car: 0, house: 0, card: 0, fuel: 1, phone: 1, insurance: 0.5, saving: 0,
} as const;
export type CostKind = keyof typeof COST_KINDS;
export const COST_IDS = Object.keys(COST_KINDS) as CostKind[];
/** Far more than anyone needs. It only keeps the page quick */
export const MAX_COSTS = 100;

/** How they are laid out to pick from */
export const COST_GROUPS = {
  debts: ["lease", "car", "house", "loan", "card"],
  living: ["home", "food", "bills", "phone", "travel", "fuel"],
  people: ["school", "health", "insurance", "family", "fun", "saving", "other"],
} as const satisfies Record<string, readonly CostKind[]>;
export const LOANS = COST_GROUPS.debts;

/** What is still to pay, the yearly rate in %, and the years left. Payments are equal for as long as the rate stays the same. */
export interface Loan {
  amount: number;
  rate: number;
  years: number;
  /** After this many years a fixed rate gives way to a floating one, and the payment is worked out again */
  then?: { after: number; rate: number };
}
/** To begin with, until the user puts in their own. A card has no fixed term, so it has only an amount */
export const LOAN_START: Partial<Record<CostKind, Loan>> = {
  lease: { amount: 5_000_000, rate: 14, years: 5 },
  car: { amount: 5_000_000, rate: 14, years: 5 },
  house: { amount: 15_000_000, rate: 12, years: 20 },
  loan: { amount: 1_000_000, rate: 15, years: 4 },
};
const payment = (owed: number, rate: number, months: number) => (rate > 0 ? (owed * rate) / 1200 / (1 - (1 + rate / 1200) ** -months) : owed / months);

/** Each year of a loan: what is paid, the interest in it, and what is still owed at its end. */
export function loanYears(l: Loan, years: number = Math.ceil(l.years)) {
  const months = Math.round(l.years * 12);
  const turn = l.then && l.then.after < l.years ? l.then.after * 12 : Infinity;
  let owed = l.amount;
  let rate = l.rate;
  let monthly = payment(owed, rate, months);
  return Array.from({ length: years }, (_, y) => {
    let [paid, interest] = [0, 0];
    for (let m = y * 12; m < Math.min(months, (y + 1) * 12); m++) {
      if (m === turn) {
        rate = l.then!.rate;
        monthly = payment(owed, rate, months - m);
      }
      const part = (owed * rate) / 1200;
      owed += part - monthly;
      paid += monthly;
      interest += part;
    }
    if (owed < 0.01) owed = 0;
    return { paid, interest, owed };
  });
}

/** The payment a month now, the one after the rate changes, and all the interest */
export function loanCost(l: Loan) {
  const all = loanYears(l);
  return {
    monthly: payment(l.amount, l.rate, Math.round(l.years * 12)),
    later: l.then && l.then.after < l.years ? all[l.then.after].paid / 12 : null,
    interest: all.reduce((s, y) => s + y.interest, 0),
  };
}

export interface Cost {
  id: string;
  kind: CostKind;
  /** The user's own name for it */
  name?: string;
  value: number;
  /** Share of it with VAT in the price: none, some or all */
  vat: number;
  /** Worked out from a loan */
  loan?: Loan;
  /** Our example, which the user has not touched */
  guess?: true;
}

/** An example month, as shares of living costs, until the user puts in their own. */
const EXAMPLE: Array<[CostKind, number]> = [["home", 0.27], ["food", 0.33], ["travel", 0.17], ["bills", 0.1], ["other", 0.13]];

export const exampleCosts = (spent: number): Cost[] => EXAMPLE.map(([kind, share]) => ({ id: kind, kind, value: Math.round((spent * share) / 100) * 100, vat: COST_KINDS[kind], guess: true as const }));

export const sumCosts = (list: Cost[]) => list.reduce((s, c) => s + c.value, 0);
export const vatOf = (c: Cost) => c.value * c.vat * insidePrice(VAT);

let made = 0;
export function newCost(kind: CostKind, value: number, name?: string): Cost {
  return { id: `${kind}-${Date.now().toString(36)}${(made++).toString(36)}`, kind, name, value, vat: COST_KINDS[kind] };
}

/**
 * Picking a kind opens our example of it if there is one, else adds a new one.
 * Buying a home takes the place of example rent.
 */
export function pickCost(list: Cost[], kind: CostKind, label: string): { list: Cost[]; id: string } {
  const example = list.find((c) => c.kind === kind && c.guess);
  if (example) return { list, id: example.id };
  const same = list.filter((c) => c.kind === kind).length;
  const made = newCost(kind, 0, same ? `${label} ${same + 1}` : undefined);
  return { list: [...list.filter((c) => !(kind === "house" && c.kind === "home" && c.guess)), made], id: made.id };
}

const fair = (l: unknown): l is Loan => {
  const { amount, rate, years } = (l ?? {}) as Loan;
  return [amount, rate, years].every(Number.isFinite) && amount >= 0 && amount < 1e10 && rate >= 0 && rate <= 100 && Number.isInteger(years) && years >= 1 && years <= 50;
};

/** Only what we know of a loan, with a change of rate only where it makes sense */
const cleanLoan = ({ amount, rate, years, then }: Loan): Loan => ({
  amount, rate, years,
  ...(then && Number.isInteger(then.after) && then.after >= 1 && then.after < years && Number.isFinite(then.rate) && then.rate >= 0 && then.rate <= 100 && { then: { after: then.after, rate: then.rate } }),
});

/** Reads what was kept on this device, and drops anything that does not look right. */
export function readCosts(text: string | null): Cost[] | null {
  try {
    const list: unknown = JSON.parse(text ?? "null");
    if (!Array.isArray(list)) return null;
    return list
      .filter((c): c is Cost => !!c && typeof c.id === "string" && c.kind in COST_KINDS && Number.isFinite(c.value) && c.value >= 0 && [0, 0.5, 1].includes(c.vat))
      .slice(0, MAX_COSTS)
      .map((c) => ({ id: c.id, kind: c.kind, value: Math.min(c.value, 9_999_999_999), vat: c.vat, ...(typeof c.name === "string" && c.name ? { name: c.name.slice(0, 40) } : {}), ...(fair(c.loan) && { loan: cleanLoan(c.loan) }), ...(c.guess === true && { guess: true as const }) }));
  } catch {
    return null;
  }
}
