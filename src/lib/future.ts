/** A money plan: what is earned, owed and saved, carried forward year by year. */
import { LOANS, loanYears, sumCosts, type Cost } from "./costs";
import { computeYear, NO_EXTRAS, salaryOf, scaleProfile, type Profile } from "./profile";
import { STATUTORY_RATES } from "./tax-regimes";
import { atTheBank, costThere, country, feelsLike, interestTax, ownFund, payGrowth, pricesAhead, rise, savingGrowth, THIS_YEAR, typicalPay, taxed, type CountryId, type Part, type PlaceId } from "./world";

export const HORIZONS = [5, 10, 15, 20] as const;
export type Horizon = (typeof HORIZONS)[number];
export const FAR = 20;

/** Income besides the salary that comes every year */
export const RISES = ["rentMonthly", "local", "foreign", "dividends"] as const;
export type Rise = (typeof RISES)[number];

export interface Plan {
  years: Horizon;
  /** Money in the bank now, and the yearly interest on it */
  saved: number;
  rate: number;
  /** EPF and ETF so far */
  pot: number;
  /** How much each income grows a year. Until set, as fast as prices */
  rises: Partial<Record<Rise, number>>;
}
export const DEFAULT_PLAN: Plan = { years: 10, saved: 0, rate: 0.08, pot: 0, rises: {} };

export interface Ahead {
  raise: number;
  inflation: number;
  epfReturn: number;
}

export const OUTLOOKS = ["bad", "mid", "good"] as const;
export type Outlook = (typeof OUTLOOKS)[number];
/** How far a bad and a good run stray from what is expected, in points a year for the whole time. A choice of ours, not a forecast */
const STRAY: Record<Outlook, Ahead> = {
  bad: { raise: -0.03, inflation: 0.03, epfReturn: -0.01 },
  mid: { raise: 0, inflation: 0, epfReturn: 0 },
  good: { raise: 0.02, inflation: -0.02, epfReturn: 0.01 },
};
export const strayed = (a: Ahead, o: Outlook): Ahead => ({
  raise: Math.max(0, a.raise + STRAY[o].raise),
  inflation: Math.max(0, a.inflation + STRAY[o].inflation),
  epfReturn: a.epfReturn + STRAY[o].epfReturn,
});

/** The yearly interest in the pay details and the money in the bank are one thing, so whichever was typed last counts. */
export const savedOf = (p: Profile, plan: Plan) =>
  Math.round(plan.saved * plan.rate) === Math.round(p.extras.interest) ? plan.saved : plan.rate > 0 ? Math.round(p.extras.interest / plan.rate) : plan.saved;

/** One year of the plan. All in rupees of that year. */
export interface PlanYear {
  year: number;
  income: number;
  tax: number;
  /** The worker's own EPF, which goes into the pot */
  epf: number;
  living: number;
  /** Paid on loans in the year, the interest within it, and what is still owed after it */
  loans: number;
  interest: number;
  owed: number;
  /** Money in the bank and retirement money at the end of the year */
  cash: number;
  pot: number;
  /** How much dearer things are than today */
  prices: number;
}
export const realOf = (y: PlanYear) => ({ cash: y.cash / y.prices, pot: y.pot / y.prices, all: (y.cash + y.pot) / y.prices });

interface Outgo { living: number; loans: number; interest: number; owed: number }

/** Costs that rise with prices, and loan payments that do not. Money put aside is not spent, so it is left out. */
export function outgoings(costs: Cost[], other: number, years: number, inflation: number): Outgo[] {
  const debts: readonly string[] = LOANS;
  const spent = costs.filter((c) => c.kind !== "saving");
  const living = sumCosts(spent.filter((c) => !debts.includes(c.kind))) * 12;
  const timed = spent.flatMap((c) => (debts.includes(c.kind) && c.loan ? [loanYears(c.loan, years)] : []));
  // Without the details nobody can say when it ends, so it is counted every year
  const endless = sumCosts(spent.filter((c) => debts.includes(c.kind) && !c.loan)) * 12 + other * 12;
  return Array.from({ length: years }, (_, i) => ({
    living: living * (1 + inflation) ** i,
    loans: endless + timed.reduce((s, l) => s + l[i].paid, 0),
    interest: timed.reduce((s, l) => s + l[i].interest, 0),
    owed: timed.reduce((s, l) => s + l[i].owed, 0),
  }));
}

/** This year uses the chosen rules. Budget 2027 applies from next year. */
export function projectPlan(p: Profile, costs: Cost[], plan: Plan, a: Ahead, years: number = FAR): PlanYear[] {
  const out = outgoings(costs, p.other, years, a.inflation);
  let cash = savedOf(p, plan);
  let pot = plan.pot;
  const list: PlanYear[] = [{ year: 0, income: 0, tax: 0, epf: 0, living: 0, loans: 0, interest: 0, owed: costs.reduce((s, c) => s + (c.loan?.amount ?? 0), 0), cash, pot, prices: 1 }];
  for (let k = 0; k < years; k++) {
    const grow = (key: Rise) => p.extras[key] * (1 + (plan.rises[key] ?? a.inflation)) ** k;
    const factor = (1 + a.raise) ** k;
    const now: Profile = {
      ...scaleProfile(p, factor),
      extras: {
        ...NO_EXTRAS,
        bonus: p.extras.bonus * factor,
        rentMonthly: grow("rentMonthly"), local: grow("local"), foreign: grow("foreign"), dividends: grow("dividends"),
        interest: Math.max(0, cash) * plan.rate,
        gain: k === 0 ? p.extras.gain : 0,
      },
    };
    const rules = k === 0 ? p.year : "2027";
    const year = computeYear(now, rules);
    const b = salaryOf(now, rules);
    const { living, loans, interest, owed } = out[k];
    cash += year.grossIncome - year.totalTax - b.employeeEpfAnnual - living - loans;
    // Paid in through the year, so it earns about half a year's interest
    pot = pot * (1 + a.epfReturn) + b.totalRetirementSavingsAnnual * (1 + a.epfReturn / 2);
    list.push({ year: k + 1, income: year.grossIncome, tax: year.totalTax, epf: b.employeeEpfAnnual, living, loans, interest, owed, cash, pot, prices: (1 + a.inflation) ** (k + 1) });
  }
  return list;
}

export interface StillYear {
  year: number;
  /** A month of take-home in the rupees of that year, and what it buys in today's */
  net: number;
  buys: number;
  /** A month of today's life, in today's money. Loan payments shrink, since they stay the same in rupees */
  costs: number;
}
/** A salary that never rises again, while prices do. Other income keeps rising as planned. */
export function standStill(p: Profile, costs: Cost[], plan: Plan, inflation: number, years: number = FAR): StillYear[] {
  const out = outgoings(costs, p.other, years + 1, inflation);
  return out.map(({ living, loans }, k) => {
    const grow = (key: Rise) => p.extras[key] * (1 + (plan.rises[key] ?? inflation)) ** k;
    const now: Profile = { ...p, extras: { ...NO_EXTRAS, bonus: p.extras.bonus, rentMonthly: grow("rentMonthly"), local: grow("local"), foreign: grow("foreign"), dividends: grow("dividends") } };
    const rules = k === 0 ? p.year : "2027";
    const y = computeYear(now, rules);
    const net = (y.grossIncome - y.totalTax - salaryOf(now, rules).employeeEpfAnnual) / 12;
    const prices = (1 + inflation) ** k;
    return { year: k, net, buys: net / prices, costs: (living + loans) / 12 / prices };
  });
}
/** The first year pay that never rises no longer covers this life */
export const outgrown = (list: StillYear[]) => list.find((y) => y.costs > y.buys + 1)?.year ?? null;

/** The first year with nothing left in the bank, if there is one */
export const runsOut = (list: PlanYear[]) => list.find((y) => y.cash < -1)?.year ?? null;
/** The year the last loan is paid, if every loan has its details */
export function debtFree(costs: Cost[]): number | null {
  const loans = costs.filter((c) => c.loan && c.loan.amount > 0);
  return loans.length ? Math.max(...loans.map((c) => c.loan!.years)) : null;
}

/** Everything earned up to a year, and where it went, in today's money */
export function whereItWent(list: PlanYear[], years: number) {
  const add = (f: (y: PlanYear) => number) => list.slice(1, years + 1).reduce((s, y) => s + f(y) / y.prices, 0);
  const parts = { tax: add((y) => y.tax), epf: add((y) => y.epf), living: add((y) => y.living), loans: add((y) => y.loans - y.interest), interest: add((y) => y.interest) };
  const income = add((y) => y.income);
  return { income, ...parts, kept: income - Object.values(parts).reduce((s, v) => s + v, 0) };
}

export const WAYS = ["job", "local", "foreign"] as const;
export type Way = (typeof WAYS)[number];

/** The same money from the same payer, earned in three ways, with the rest of life unchanged. */
export function comparePaths(p: Profile, costs: Cost[], plan: Plan, a: Ahead, years: number): Array<{ id: Way; end: PlanYear; list: PlanYear[] }> {
  const b = salaryOf(p);
  const job = p.mode === "employee";
  const budget = job ? b.totalCtcMonthly + p.extras.bonus / 12 : b.grossMonthly;
  const alone: Profile = { ...p, basic: budget, fixed: 0, variable: 0, exempt: 0, epf: false, extras: { ...p.extras, bonus: 0 } };
  const made: Record<Way, Profile> = {
    job: job ? p : { ...alone, mode: "employee", epf: true, basic: budget / (1 + STATUTORY_RATES.employerEpf + STATUTORY_RATES.employerEtf) },
    local: { ...alone, mode: "employee" },
    foreign: { ...alone, mode: "foreign" },
  };
  return WAYS.map((id) => {
    const list = projectPlan(made[id], costs, plan, a, years);
    return { id, list, end: list[years] };
  });
}

export interface Life {
  id: CountryId | "LK";
  /** At the end, in today's rupees: what it would buy there, and its worth sent home through a bank */
  cash: number;
  pot: number;
  sent: number;
  /** When pay does not cover this life: how much more a month it would take, in today's rupees. Then there is nothing to show as saved. */
  short: number;
}
/** Ends below zero are told as what is missing each month, since nobody can go on owing for years */
export const asLife = (id: Life["id"], cash: number, pot: number, sent: number, years: number): Life =>
  cash < -1 ? { id, cash: 0, pot, sent: 0, short: -cash / (years * 12) } : { id, cash, pot, sent, short: 0 };
/** Best first, then those that do not work out, from the smallest gap */
export const byLife = (x: Life, y: Life) => x.short - y.short || y.cash + y.pot - x.cash - x.pot;

/** What each cost is priced by abroad. The rest follow prices in general. Money for the family is still sent home. */
export const PRICED: Partial<Record<Cost["kind"], Part>> = { home: "housing", food: "food", travel: "transport", fuel: "transport", phone: "phone", fun: "fun" };
/** Whoever pays no rent here still needs a home there. As in our example month, 27 of every 100 spent on living */
const RENT = 0.27 / 0.73;

/** Nobody lives there on less than this share of what average pay leaves. Rich countries draw their poverty lines about here */
const LEAST = 0.4;

/** A month of the same life there, in local money, but never less than a modest life there costs */
export function livingThere(id: PlaceId, costs: Cost[]): number {
  let least = 0;
  if (taxed(id)) {
    const average = typicalPay(id, 1);
    const cut = country(id).cut(average);
    least = ((average - cut.tax - cut.social) / 12) * LEAST;
  }
  const spent = costs.filter((c) => !(["saving", "family", ...LOANS] as string[]).includes(c.kind));
  const rented = spent.some((c) => c.kind === "home" && c.value > 0);
  return Math.max(least, sum(spent, (c) => costThere(id, c.value, PRICED[c.kind])) + (rented ? 0 : costThere(id, sumCosts(spent) * RENT, "housing")));
}

/** Yearly pay growth there past prices: the country's own, and what your raises here add to Sri Lanka's */
const growthThere = (id: CountryId, a: Ahead) => payGrowth(id) / 100 + (1 + a.raise) / (1 + a.inflation) - 1 - payGrowth("LK") / 100;

/** The first month there in local money, and what each year is expected to bring, as shares */
export function startAbroad(id: CountryId, pay: number, costs: Cost[], a: Ahead) {
  const { tax, social } = country(id).cut(pay);
  const living = livingThere(id, costs);
  const prices = pricesAhead(id) / 100;
  return {
    pay: pay / 12, taken: (tax + social) / 12, living, left: (pay - tax - social) / 12 - living,
    prices, raise: (1 + prices) * (1 + growthThere(id, a)) - 1, bank: Math.max(0, (1 + prices) * (1 + savingGrowth(id) / 100) - 1),
  };
}

/**
 * The same life in another country on `pay` a year, worked out year by year in that country's own money and prices.
 *
 * Its taxes, prices, bank interest and retirement fund are its own. Pay grows past prices as fast as output there is
 * expected to, plus whatever your own raises add to that here. Loans, family and rent in Sri Lanka stay in rupees, and
 * the exchange rate moves with the gap between the two countries' prices. Everything is kept in today's money, so tax
 * steps abroad rise with prices.
 */
export function liveAbroad(id: CountryId, pay: number, p: Profile, costs: Cost[], plan: Plan, a: Ahead, years: number): Life {
  const perRupee = 1 / (atTheBank(id, 1) * 12);
  const buys = feelsLike(id, 1) * 12;
  const family = sumCosts(costs.filter((c) => c.kind === "family")) * 12;
  const living = livingThere(id, costs) * 12;
  const out = outgoings(costs, p.other, years, a.inflation);
  const growth = growthThere(id, a);
  const saver = 1 + savingGrowth(id) / 100;
  const fundReal = (1 + a.epfReturn) / (1 + a.inflation);
  let cash = savedOf(p, plan) * perRupee;
  let fund = 0;
  for (let k = 0; k < years; k++) {
    const prices = 1 + rise(id, THIS_YEAR + 1 + k) / 100;
    const here = (1 + a.inflation) ** k;
    const gross = pay * (1 + growth) ** k;
    const { tax, social } = country(id).cut(gross);
    const side: Profile = {
      ...p, basic: 0, fixed: 0, variable: 0, exempt: 0,
      extras: { ...NO_EXTRAS, rentMonthly: p.extras.rentMonthly * (1 + (plan.rises.rentMonthly ?? a.inflation)) ** k, dividends: p.extras.dividends * (1 + (plan.rises.dividends ?? a.inflation)) ** k },
    };
    const home = computeYear(side, k === 0 ? p.year : "2027");
    const interest = Math.max(0, cash) * Math.max(0, saver * prices - 1);
    const fromHome = ((home.grossIncome - home.totalTax - out[k].loans) / here - family) * perRupee;
    cash = (cash + interest - interestTax(country(id), gross, interest) + gross - tax - social - living + fromHome) / prices;
    const earns = fundReal * prices - 1;
    fund = (fund * (1 + earns) + ownFund(id, gross) * (1 + earns / 2)) / prices;
  }
  // What was saved in EPF before leaving stays there and grows
  const left = plan.pot * fundReal ** years;
  return asLife(id, cash * buys, fund * buys + left * perRupee * buys, (cash + fund) / perRupee + left, years);
}

const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0);
const within = (v: unknown, low: number, high: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= low && v <= high;

/** Reads what was kept on this device, and ignores anything broken */
export function readPlan(text: string | null): { plan: Plan; raise?: number; longPrices?: number } | null {
  try {
    const k = JSON.parse(text ?? "null");
    if (!k || typeof k !== "object") return null;
    const rises: Plan["rises"] = {};
    for (const r of RISES) if (within(k.rises?.[r], 0, 1)) rises[r] = k.rises[r];
    return {
      plan: {
        years: HORIZONS.includes(k.years) ? k.years : DEFAULT_PLAN.years,
        saved: within(k.saved, 0, 1e10) ? k.saved : 0,
        rate: within(k.rate, 0, 1) ? k.rate : DEFAULT_PLAN.rate,
        pot: within(k.pot, 0, 1e10) ? k.pot : 0,
        rises,
      },
      ...(within(k.raise, 0, 1) && { raise: k.raise }),
      ...(within(k.longPrices, 0, 1) && { longPrices: k.longPrices }),
    };
  } catch {
    return null;
  }
}
