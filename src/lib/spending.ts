import { CHECKED, dayInSriLanka, rule, ruleOn, RULES } from "./rules";

/**
 * Taxes met after payday: on shopping and on things brought in from abroad.
 * Rates and the order of the sums follow the National Imports Tariff Guide 2026
 * of Sri Lanka Customs, as updated on 3 November 2026, for new goods at the general rate.
 */
export const VAT = rule("vat");
/** The part of a price with VAT in it that is VAT. */
export const insidePrice = (rate: number) => rate / (1 + rate);
/** VAT inside a month's spending, when only `share` of it carries VAT. */
export const vatIn = (spent: number, share: number, rate = VAT) => spent * share * insidePrice(rate);

/** Social security contribution levy, charged on the same base as VAT when goods arrive */
const SSCL = rule("levy");

type Charge = {
  /** Share of the value */
  rate?: number;
  /** Rupees for each piece, engine cc or motor kW. Where both are set, the higher one is charged */
  each?: number;
};

interface Rules {
  duty?: Charge;
  /** Ports and airports levy */
  port?: number;
  cess?: Charge;
  excise?: Charge;
  /** Pays the extra charge on the duty itself */
  surcharge?: boolean;
  /** Charged on value above a limit */
  luxury?: { over: number; rate: number };
}

export const ITEM_IDS = ["phone", "laptop", "tv", "ac", "washer", "fan", "game", "shirt", "shoes", "car", "ev"] as const;
export type ItemId = (typeof ITEM_IDS)[number];

interface Item {
  /** Customs code the rates were read from */
  code: string;
  /** A round starting price before tax, for the user to change */
  price: number;
  /** Vehicles are also taxed by engine or motor size */
  size?: { unit: "cc" | "kW"; start: number; min: number; max: number; step: number };
  rules: (size: number) => Rules;
}

/** The extra charge on vehicle duty, and nothing once the day it was to end has passed */
const surchargeOn = (today: Date | null) => ruleOn("carSurcharge", today ? dayInSriLanka(today) : CHECKED)?.value ?? 0;
/** Its last day, for the words beside the picture */
export const SURCHARGE_ENDS = RULES.carSurcharge.at(-1)!.to ?? null;

const CAR = { duty: { rate: 0.3 }, surcharge: true };

export const ITEMS: Record<ItemId, Item> = {
  phone: { code: "8517.13.90", price: 150_000, rules: () => ({ port: 0.05 }) },
  laptop: { code: "8471.30.90", price: 250_000, rules: () => ({ port: 0.05 }) },
  tv: { code: "8528.72.49", price: 120_000, rules: () => ({ duty: { rate: 0.2 }, port: 0.05 }) },
  ac: { code: "8415.10.22", price: 100_000, rules: () => ({ duty: { rate: 0.2, each: 11_600 }, port: 0.05, cess: { rate: 0.1, each: 5_800 } }) },
  washer: { code: "8450.11.33", price: 80_000, rules: () => ({ duty: { rate: 0.2, each: 6_300 }, port: 0.05, cess: { rate: 0.1, each: 3_100 }, excise: { rate: 0.25 } }) },
  fan: { code: "8414.51", price: 10_000, rules: () => ({ duty: { rate: 0.2 }, port: 0.05 }) },
  game: { code: "9504.50", price: 150_000, rules: () => ({ duty: { rate: 0.3 }, port: 0.1 }) },
  shirt: { code: "6109", price: 2_000, rules: () => ({ duty: { each: 100 }, cess: { each: 200 } }) },
  shoes: { code: "6404.11", price: 10_000, rules: () => ({ duty: { rate: 0.2 }, cess: { each: 700 } }) },
  car: {
    code: "8703.21 / 8703.22",
    price: 4_000_000,
    size: { unit: "cc", start: 1_200, min: 660, max: 1_500, step: 10 },
    rules: (cc) => ({
      ...CAR,
      excise: { each: cc <= 1_000 ? Math.max(1_992_000, 2_450 * cc) : (cc <= 1_300 ? 3_850 : 4_450) * cc },
      luxury: { over: 5_000_000, rate: 1 },
    }),
  },
  ev: {
    code: "8703.80",
    price: 6_000_000,
    size: { unit: "kW", start: 70, min: 51, max: 100, step: 1 },
    rules: (kw) => ({ ...CAR, excise: { each: 24_100 * kw }, luxury: { over: 6_000_000, rate: 0.6 } }),
  },
};

export const CHARGES = ["duty", "surcharge", "port", "cess", "excise", "vat", "sscl", "luxury"] as const;
export type ChargeId = (typeof CHARGES)[number];

export interface Landed {
  price: number;
  charges: Record<ChargeId, number>;
  tax: number;
  total: number;
}

const charge = (c: Charge | undefined, base: number) => (c ? Math.max((c.rate ?? 0) * base, c.each ?? 0) : 0);

/** One item brought into Sri Lanka. `price` is its cost with shipping and insurance. */
export function landed(id: ItemId, price: number, size: number, today: Date | null = null): Landed {
  const r = ITEMS[id].rules(size);
  const duty = charge(r.duty, price);
  const surcharge = r.surcharge ? duty * surchargeOn(today) : 0;
  const port = price * (r.port ?? 0);
  const cess = charge(r.cess, price);
  const excise = charge(r.excise, price * 1.15 + duty + cess + port);
  // Customs adds a tenth to the value before VAT
  const base = price * 1.1 + duty + cess + port + excise + surcharge;
  const charges = {
    duty, surcharge, port, cess, excise,
    vat: base * VAT,
    sscl: base * SSCL,
    luxury: r.luxury ? Math.max(0, price - r.luxury.over) * r.luxury.rate : 0,
  };
  const tax = Object.values(charges).reduce((s, v) => s + v, 0);
  return { price, charges, tax, total: price + tax };
}

/**
 * Tax collected out of every 100 rupees Sri Lanka earns, 2025.
 * Ministry of Finance: 7.3 in 2022, the lowest, and 15.4 in 2025 (provisional).
 * The named parts are rounded in the report, so a rest is left over.
 */
export const REVENUE = {
  before: 7.3,
  now: 15.4,
  parts: { vat: 5.3, income: 3.5, excise: 3.2, trade: 2, rest: 1.4 },
};
export type RevenueId = keyof typeof REVENUE.parts;
