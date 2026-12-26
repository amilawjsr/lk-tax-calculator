import {
  calculateSalary,
  calculateSlabs,
  type SalaryBreakdown,
  type SalaryInput,
} from "./tax-engine";
import {
  OTHER_RATES,
  STATUTORY_RATES,
  TAX_REGIMES,
  type TaxRegime,
  type TaxRegimeId,
} from "./tax-regimes";

export type EarnerMode = "employee" | "foreign";
export type TaxYear = "now" | "2027";

/** Everything beyond the monthly salary. All amounts are annual LKR unless named otherwise. */
export interface Extras {
  bonus: number;
  interest: number;
  rentMonthly: number;
  /** Profit from local freelance or business work, after costs */
  local: number;
  /** Profit from foreign-currency service work, after costs */
  foreign: number;
  dividends: number;
  gain: number;
  solar: number;
  donation: number;
}

export interface Profile {
  mode: EarnerMode;
  year: TaxYear;
  basic: number;
  fixed: number;
  variable: number;
  exempt: number;
  other: number;
  epf: boolean;
  extras: Extras;
}

export const NO_EXTRAS: Extras = {
  bonus: 0,
  interest: 0,
  rentMonthly: 0,
  local: 0,
  foreign: 0,
  dividends: 0,
  gain: 0,
  solar: 0,
  donation: 0,
};

export const DEFAULT_PROFILE: Profile = {
  mode: "employee",
  year: "now",
  basic: 400_000,
  fixed: 0,
  variable: 0,
  exempt: 0,
  other: 0,
  epf: true,
  extras: NO_EXTRAS,
};

export function regimeIdFor(mode: EarnerMode, year: TaxYear): TaxRegimeId {
  if (mode === "foreign") {
    return year === "2027" ? "foreign_service_15_2027" : "foreign_service_15";
  }
  return year === "2027" ? "fy_2027_2028" : "fy_2025_2026";
}

export function toSalaryInput(p: Profile, year: TaxYear = p.year): SalaryInput {
  return {
    basicSalary: p.basic,
    fixedAllowances: p.fixed,
    variableAllowances: p.variable,
    exemptReimbursements: p.exempt,
    otherDeductions: p.other,
    includeEpfEtf: p.mode === "employee" && p.epf,
    regimeId: regimeIdFor(p.mode, year),
  };
}

export function salaryOf(p: Profile, year: TaxYear = p.year): SalaryBreakdown {
  return calculateSalary(toSalaryInput(p, year));
}

export function grossOf(p: Profile): number {
  return p.basic + p.fixed + p.variable + p.exempt;
}

/** Scales every pay component by the same factor. Deductions such as loans stay fixed. */
export function scaleProfile(p: Profile, factor: number): Profile {
  return {
    ...p,
    basic: p.basic * factor,
    fixed: p.fixed * factor,
    variable: p.variable * factor,
    exempt: p.exempt * factor,
  };
}

export function withGross(p: Profile, gross: number): Profile {
  const current = grossOf(p);
  if (current <= 0) return { ...p, basic: gross };
  const next = scaleProfile(p, gross / current);
  const fixed = Math.round(next.fixed);
  const variable = Math.round(next.variable);
  const exempt = Math.round(next.exempt);
  return { ...next, fixed, variable, exempt, basic: gross - fixed - variable - exempt };
}

/** The gross pay that leaves exactly `targetNet` in hand, keeping the current pay mix. */
export function grossForNet(p: Profile, targetNet: number): number {
  const base = grossOf(p) > 0 ? p : { ...p, basic: 100_000 };
  let low = 0;
  let high = 1;
  const netAt = (f: number) => {
    const b = salaryOf(scaleProfile(base, f));
    // netMonthly is floored at zero, which would stall the search
    return b.grossMonthly - b.totalDeductionsMonthly;
  };
  while (netAt(high) < targetNet && high < 1e7) high *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (netAt(mid) < targetNet) low = mid;
    else high = mid;
  }
  return grossOf(base) * high;
}

/** The yearly raise, as a fraction, needed for take-home to keep pace with inflation. */
export function breakEvenRaise(p: Profile, inflation: number): number {
  const b = salaryOf(p);
  if (b.netMonthly <= 0) return inflation;
  return grossForNet(p, b.netMonthly * (1 + inflation)) / b.grossMonthly - 1;
}

/* ------------------------------------------------------------------ */
/* The whole year, every source                                        */
/* ------------------------------------------------------------------ */

export type SourceId =
  | "salary"
  | "bonus"
  | "local"
  | "rent"
  | "interest"
  | "foreign"
  | "dividends"
  | "gain";

export interface SkylineBlock {
  source: SourceId;
  /** Annual LKR taxed at `rate` */
  amount: number;
  rate: number;
}

export interface SourceResult {
  source: SourceId;
  gross: number;
  tax: number;
}

export interface YearResult {
  regime: TaxRegime;
  blocks: SkylineBlock[];
  sources: SourceResult[];
  grossIncome: number;
  totalTax: number;
  /** Tax already taken by employers, banks, tenants and clients during the year */
  withheld: number;
  /** Positive: still to pay with the return. Negative: refundable. */
  balance: number;
  reliefs: { rent: number; solar: number; donation: number };
  /** Income counted against the personal relief: everything except dividends and gains */
  assessable: number;
  needsReturn: boolean;
}

interface Layer {
  source: SourceId;
  amount: number;
  cap: number;
}

function takeFromTop(layers: Layer[], amount: number): number {
  let left = amount;
  for (let i = layers.length - 1; i >= 0 && left > 0; i--) {
    const used = Math.min(layers[i].amount, left);
    layers[i].amount -= used;
    left -= used;
  }
  return amount - left;
}

/** Stacks income through the bands in order. Each layer may carry its own rate ceiling. */
function walkBands(layers: Layer[], regime: TaxRegime): SkylineBlock[] {
  const blocks: SkylineBlock[] = [];
  let band = 0;
  let room = regime.slabs[0].annualWidth ?? Infinity;
  for (const layer of layers) {
    let left = layer.amount;
    while (left > 0.005) {
      while (room <= 0.005) {
        band += 1;
        room = regime.slabs[band].annualWidth ?? Infinity;
      }
      const used = Math.min(left, room);
      blocks.push({
        source: layer.source,
        amount: used,
        rate: Math.min(regime.slabs[band].rate, layer.cap),
      });
      left -= used;
      room -= used;
    }
  }
  return blocks;
}

const taxOf = (blocks: SkylineBlock[]) =>
  blocks.reduce((sum, b) => sum + b.amount * b.rate, 0);

export function computeYear(p: Profile, year: TaxYear = p.year): YearResult {
  // Mixed income always walks the ordinary bands. The 15% ceiling belongs to the foreign layer.
  const regime = TAX_REGIMES[regimeIdFor("employee", year)];
  const x = p.extras;
  const mainAnnual = (p.basic + p.fixed + p.variable) * 12;
  const salary = p.mode === "employee" ? mainAnnual : 0;
  const bonus = p.mode === "employee" ? x.bonus : 0;
  const foreign = x.foreign + (p.mode === "foreign" ? mainAnnual : 0);
  const rent = x.rentMonthly * 12;
  const rentRelief = rent * OTHER_RATES.rentRelief;

  // Local income uses the relief and low bands first. Foreign income sits on
  // top, where its ceiling bites hardest.
  const layers: Layer[] = [
    { source: "salary", amount: salary, cap: 1 },
    { source: "bonus", amount: bonus, cap: 1 },
    { source: "local", amount: x.local, cap: 1 },
    { source: "rent", amount: rent - rentRelief, cap: 1 },
    { source: "interest", amount: x.interest, cap: 1 },
  ];
  const foreignLayer: Layer = {
    source: "foreign",
    amount: foreign,
    cap: OTHER_RATES.foreignServiceCap,
  };
  const assessable = layers.reduce((s, l) => s + l.amount, 0) + foreign;

  const deduct = (amount: number) => {
    const local = takeFromTop(layers, amount);
    const rest = Math.min(foreignLayer.amount, amount - local);
    foreignLayer.amount -= rest;
    return local + rest;
  };
  const solar = deduct(Math.min(x.solar, OTHER_RATES.solarReliefMax));
  const taxableBeforeGiving = Math.max(0, assessable - solar - regime.annualRelief);
  const donation = deduct(
    Math.min(x.donation, OTHER_RATES.donationMax, taxableBeforeGiving / 3)
  );

  const gainTaxable = x.gain > OTHER_RATES.capitalGainsExemptGain ? x.gain : 0;
  const blocks = walkBands([...layers, foreignLayer], regime);
  if (x.dividends > 0) {
    blocks.push({ source: "dividends", amount: x.dividends, rate: OTHER_RATES.dividend });
  }
  if (x.gain > 0) {
    blocks.push({
      source: "gain",
      amount: x.gain,
      rate: gainTaxable > 0 ? OTHER_RATES.capitalGains : 0,
    });
  }

  const totalTax = taxOf(blocks);

  const apit = calculateSlabs(salary + bonus, regime).apitAnnual;
  const bankAit = x.interest * OTHER_RATES.interestAit;
  const rentWht =
    x.rentMonthly > OTHER_RATES.whtMonthlyThreshold ? rent * OTHER_RATES.rentWht : 0;
  const feeWht =
    x.local / 12 > OTHER_RATES.whtMonthlyThreshold
      ? x.local * OTHER_RATES.serviceFeeWht
      : 0;
  const withheld =
    apit + bankAit + rentWht + feeWht + x.dividends * OTHER_RATES.dividend;

  const exempt = p.exempt * 12;
  const grossBySource: Array<[SourceId, number]> = [
    ["salary", salary + (p.mode === "employee" ? exempt : 0)],
    ["bonus", bonus],
    ["local", x.local],
    ["rent", rent],
    ["interest", x.interest],
    ["foreign", foreign + (p.mode === "foreign" ? exempt : 0)],
    ["dividends", x.dividends],
    ["gain", x.gain],
  ];
  const sources = grossBySource
    .filter(([, gross]) => gross > 0)
    .map(([source, gross]) => ({
      source,
      gross,
      tax: taxOf(blocks.filter((b) => b.source === source)),
    }));

  return {
    regime,
    blocks,
    sources,
    grossIncome: sources.reduce((s, r) => s + r.gross, 0),
    totalTax,
    withheld,
    balance: totalTax - withheld,
    reliefs: { rent: rentRelief, solar, donation },
    assessable,
    needsReturn:
      p.mode === "foreign" ||
      x.interest > OTHER_RATES.noReturnInterestLimit ||
      x.rentMonthly + x.local + x.foreign + x.dividends + x.gain > 0,
  };
}

/* ------------------------------------------------------------------ */
/* Ten years out                                                       */
/* ------------------------------------------------------------------ */

export interface HorizonInput {
  raise: number;
  inflation: number;
  switchYear: number | null;
  switchBump: number;
  epfReturn: number;
  livingCosts: number;
  years?: number;
}

export interface HorizonPoint {
  year: number;
  net: number;
  /** Take-home in today's rupees */
  real: number;
  costs: number;
  effectiveRate: number;
  pot: number;
  paidIn: number;
}

/** Year 0 uses the current rules. Budget 2027 applies from year 1. */
export function projectHorizon(p: Profile, input: HorizonInput): HorizonPoint[] {
  const years = input.years ?? 10;
  const points: HorizonPoint[] = [];
  let factor = 1;
  let pot = 0;
  let paidIn = 0;
  for (let y = 0; y <= years; y++) {
    if (y > 0) factor *= 1 + (y === input.switchYear ? input.switchBump : input.raise);
    const b = salaryOf(scaleProfile(p, factor), y === 0 ? p.year : "2027");
    const prices = Math.pow(1 + input.inflation, y);
    points.push({
      year: y,
      net: b.netMonthly,
      real: b.netMonthly / prices,
      costs: input.livingCosts * prices,
      effectiveRate: b.effectiveTaxRate,
      pot,
      paidIn,
    });
    // Contributions arrive through the year, so they earn about half a year's interest
    pot =
      pot * (1 + input.epfReturn) +
      b.totalRetirementSavingsAnnual * (1 + input.epfReturn / 2);
    paidIn += b.totalRetirementSavingsAnnual;
  }
  return points;
}

/* ------------------------------------------------------------------ */
/* One budget, three contracts                                         */
/* ------------------------------------------------------------------ */

export interface ContractOption {
  id: "employee" | "local" | "foreign";
  inHand: number;
  savings: number;
  tax: number;
}

/** What the same monthly company budget becomes under each kind of contract. */
export function compareContracts(budget: number, year: TaxYear): ContractOption[] {
  const run = (gross: number, epf: boolean, mode: EarnerMode) =>
    calculateSalary({
      basicSalary: gross,
      fixedAllowances: 0,
      variableAllowances: 0,
      exemptReimbursements: 0,
      otherDeductions: 0,
      includeEpfEtf: epf,
      regimeId: regimeIdFor(mode, year),
    });
  const onCost = 1 + STATUTORY_RATES.employerEpf + STATUTORY_RATES.employerEtf;
  const asOption = (id: ContractOption["id"], b: SalaryBreakdown): ContractOption => ({
    id,
    inHand: b.netMonthly,
    savings: b.totalRetirementSavingsMonthly,
    tax: b.apitMonthly,
  });
  return [
    asOption("employee", run(budget / onCost, true, "employee")),
    asOption("local", run(budget, false, "employee")),
    asOption("foreign", run(budget, false, "foreign")),
  ];
}
