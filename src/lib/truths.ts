/**
 * Things worked out from a person's own pay that a payslip never shows.
 * Pure sums. The words and pictures are in stages.ts and details.ts.
 */
import { grossOf, salaryOf, scaleProfile, type Profile } from "./profile";
import { insidePrice, VAT } from "./spending";
import type { SalaryBreakdown } from "./tax-engine";
import { TAX_REGIMES } from "./tax-regimes";
import { priceYears, WORLD } from "./world";

/** Days worked in a year: 48 weeks of five */
export const WORKDAYS = 240;

/* ---------------- The next 100 a company spends on you ---------------- */

export interface Split {
  retire: number;
  tax: number;
  vat: number;
  left: number;
}
/** Where 100 rupees of a company's spending on you goes: all of it so far, and the next 100. */
export function nextHundred(b: SalaryBreakdown, spent: number, vatShare: number): { all: Split; more: Split } {
  const hidden = (net: number) => net * Math.min(1, spent) * vatShare * insidePrice(VAT);
  const split = (cost: number, retire: number, tax: number): Split => {
    const net = cost - retire - tax;
    const vat = hidden(net);
    const k = 100 / Math.max(1e-9, cost);
    return { retire: retire * k, tax: tax * k, vat: vat * k, left: (net - vat) * k };
  };
  const i = b.input;
  const [own, company] = i.includeEpfEtf ? [i.employeeEpfRate, i.employerEpfRate + i.employerEtfRate] : [0, 0];
  return {
    all: split(b.grossMonthly + b.totalEmployerContributionsMonthly, b.totalRetirementSavingsMonthly, b.apitMonthly),
    // One more rupee of basic pay, with what the law adds on top of it
    more: split(1 + company, own + company, b.marginalTaxRate),
  };
}

/* ---------------- The same pay under each tax law ---------------- */

type Bands = Array<[width: number, rate: number]>;
interface Law {
  id: string;
  /** The year whose prices stand for it */
  year: number;
  free: number;
  bands: Bands;
}
const even = (width: number, rates: number[], top: number): Bands => [...rates.map((r): [number, number] => [width, r]), [Infinity, top]];
const today = (id: "fy_2025_2026" | "fy_2027_2028") => {
  const r = TAX_REGIMES[id];
  return { free: r.annualRelief, bands: r.slabs.slice(1).map((s): [number, number] => [s.annualWidth ?? Infinity, s.rate]) };
};
/**
 * Inland Revenue Act No. 24 of 2017 with its changes, First and Fifth Schedules, as published by Inland Revenue.
 * Before 2020 an employee had 500,000 of relief and 700,000 more for pay from a job.
 */
export const LAWS: Law[] = [
  { id: "2019", year: 2019, free: 1_200_000, bands: even(600_000, [0.04, 0.08, 0.12, 0.16, 0.2], 0.24) },
  { id: "2021", year: 2021, free: 3_000_000, bands: even(3_000_000, [0.06, 0.12], 0.18) },
  { id: "2023", year: 2023, free: 1_200_000, bands: even(500_000, [0.06, 0.12, 0.18, 0.24, 0.3], 0.36) },
  { id: "2026", year: 2026, ...today("fy_2025_2026") },
  { id: "2027", year: 2027, ...today("fy_2027_2028") },
];
export const LAW_NOW = "2026";

const taxOn = (yearly: number, law: Law) => {
  let rest = Math.max(0, yearly - law.free);
  let tax = 0;
  for (const [width, rate] of law.bands) {
    const part = Math.min(rest, width);
    tax += part * rate;
    rest -= part;
  }
  return tax;
};

/** How many times dearer things are now than in `year` */
export const dearer = (year: number) =>
  priceYears("LK", year + 1)
    .filter((y) => y.year <= Number(LAW_NOW))
    .reduce((k, y) => k * (1 + y.rate / 100), 1);

/** Pay that bought the same in each law's year, and the share of it that law took. */
export const underLaws = (taxable: number) =>
  LAWS.map((law) => {
    const pay = taxable / dearer(law.year);
    const tax = taxOn(pay * 12, law) / 12;
    return { ...law, pay, tax, share: pay > 0 ? (tax / pay) * 100 : 0 };
  });

/* ---------------- Prices rise, bands stand still ---------------- */

/** Pay that only keeps up with prices, taxed by bands that never move. */
export function creep(p: Profile, prices: number, years = 10) {
  return Array.from({ length: years + 1 }, (_, year) => {
    const k = (1 + prices) ** year;
    const b = salaryOf(scaleProfile(p, k));
    return { year, share: b.effectiveTaxRate * 100, tax: b.apitMonthly / k, net: b.netMonthly / k };
  });
}

/* ---------------- What EPF interest was really worth ---------------- */

/** Interest the EPF gave its members, %. EPF annual report 2022, and the fund's own page for 2023 to 2025. */
export const EPF_PAID: Record<number, number> = { 2021: 9, 2022: 9, 2023: 13, 2024: 11, 2025: 10.75 };

/** 100 rupees left in the fund from 2020: in rupees, and in what it buys. */
export function fundWorth() {
  let [rupees, prices] = [100, 100];
  return [
    { year: 2020, paid: 0, rise: 0, rupees, buys: 100 },
    ...priceYears("LK", 2021).flatMap(({ year, rate }) => {
      const paid = EPF_PAID[year];
      if (paid === undefined) return [];
      rupees *= 1 + paid / 100;
      prices *= 1 + rate / 100;
      return [{ year, paid, rise: rate, rupees, buys: (rupees / prices) * 100 }];
    }),
  ];
}

/* ---------------- One pay or two ---------------- */

export function oneOrTwo(p: Profile) {
  const one = salaryOf(p);
  const half = salaryOf(scaleProfile(p, 0.5));
  return { gross: grossOf(p), one, half, more: half.netMonthly * 2 - one.netMonthly };
}

/* ---------------- The price of things in days of work ---------------- */

/** Days of work behind a purchase, split into what each day's pay went to. */
export function workFor(b: SalaryBreakdown, price: number, taxes: number) {
  const net = b.netMonthly;
  if (net <= 0 || b.grossMonthly <= 0) return null;
  const all = (price + taxes) / ((net * 12) / WORKDAYS);
  const reached = (all * net) / b.grossMonthly;
  const part = reached / (price + taxes);
  const income = (all * b.apitMonthly) / b.grossMonthly;
  return { all, price: price * part, taxes: taxes * part, income, savings: all - reached - income };
}

/** The last year in the price figures, so a test can tell when a new one is needed */
export const pricesUntil = WORLD.countries.LK.actualTo;
