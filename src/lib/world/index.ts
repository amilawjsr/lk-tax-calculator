import data from "@/data/world.json";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { COUNTRIES, type CountryId } from "./taxes";

export { COUNTRIES, type CountryId };
export type PlaceId = CountryId | "LK";

interface PlaceData {
  /** Local money that buys what one US dollar buys in America */
  ppp: number;
  /** Average yearly pay before tax, in local money */
  pay?: number;
  payYear?: number;
  /** Consumer prices, % a year, one per year from `WORLD.from` */
  inflation: number[];
  /** Years after this one are forecasts */
  actualTo: number;
  /** The newest month, against the same month a year before */
  latest?: { month: string; rate: number };
}

export const WORLD = data as {
  ratesOn: string;
  perUsd: Record<string, number>;
  pppYear: number;
  from: number;
  countries: Record<PlaceId, PlaceData>;
};

export type Region = "popular" | "europe" | "asia";
export const REGIONS: Record<Region, CountryId[]> = {
  popular: ["US", "GB", "AU", "NZ", "CA", "DE", "SG", "JP", "AE"],
  europe: ["DE", "GB", "IE", "NL", "FR", "ES", "IT", "PT", "AT", "BE", "CH", "SE", "DK", "NO", "FI"],
  asia: ["SG", "AE", "QA", "JP", "KR", "HK", "AU", "NZ"],
};

const byId = Object.fromEntries(COUNTRIES.map((c) => [c.id, c])) as Record<CountryId, (typeof COUNTRIES)[number]>;
export const country = (id: CountryId) => byId[id];
export const ALL = COUNTRIES.map((c) => c.id);

/** What a yearly salary turns into somewhere. `gross` is in local money, the rest in rupees a month. */
export interface Outcome {
  id: PlaceId;
  gross: number;
  /** What each part would buy, priced as if you were in Sri Lanka */
  keep: number;
  tax: number;
  social: number;
  /** Take-home as a share of pay */
  share: number;
}

/** Rupees a month that buy, in Sri Lanka, what `local` a year buys there. */
export const feelsLike = (id: PlaceId, local: number) => (local / WORLD.countries[id].ppp) * (WORLD.countries.LK.ppp / 12);

/** Yearly local pay that buys there what `monthly` rupees buy in Sri Lanka. */
export const samePay = (id: PlaceId, monthly: number) => ((monthly * 12) / WORLD.countries.LK.ppp) * WORLD.countries[id].ppp;

/** Rupees a month at the bank's exchange rate. */
export const atTheBank = (id: CountryId, local: number) => (local / WORLD.perUsd[country(id).currency]) * (WORLD.perUsd.LKR / 12);

export function outcome(id: CountryId, gross: number): Outcome {
  const cut = country(id).cut(gross);
  const keep = gross - cut.tax - cut.social;
  return {
    id, gross,
    keep: feelsLike(id, keep),
    tax: feelsLike(id, cut.tax),
    social: feelsLike(id, cut.social),
    share: gross > 0 ? keep / gross : 1,
  };
}

/** Your own pay today, in the same shape. */
export function home(b: SalaryBreakdown): Outcome {
  return {
    id: "LK",
    gross: b.grossMonthly * 12,
    keep: b.netMonthly,
    tax: b.apitMonthly,
    social: b.employeeEpfMonthly,
    share: b.takeHomeRatio,
  };
}

export const typicalPay = (id: CountryId, level: number) => (WORLD.countries[id].pay ?? 0) * level;

/** The yearly pay to ask for there, so take-home buys what `netMonthly` rupees buy here. */
export function askFor(id: CountryId, netMonthly: number): number {
  let low = 0;
  let high = samePay(id, netMonthly) * 4 + 1;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (outcome(id, mid).keep < netMonthly) low = mid;
    else high = mid;
  }
  return high;
}

export interface YearPrice {
  year: number;
  rate: number;
  forecast: boolean;
}

export function priceYears(id: PlaceId, from: number): YearPrice[] {
  const c = WORLD.countries[id];
  return c.inflation.map((rate, i) => ({ year: WORLD.from + i, rate, forecast: WORLD.from + i > c.actualTo })).filter((y) => y.year >= from);
}

/** The newest monthly figure, or the IMF's estimate for this year where that is over nine months old. */
export function pricesNow(id: PlaceId): { rate: number; month?: string; year?: number } {
  const c = WORLD.countries[id];
  const count = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  if (c.latest && count(WORLD.ratesOn) - count(c.latest.month) <= 9) return c.latest;
  const year = Math.min(Number(WORLD.ratesOn.slice(0, 4)), WORLD.from + c.inflation.length - 1);
  return { rate: c.inflation[year - WORLD.from], year };
}

/** Expected yearly price rise from here on: the forecast years if there are any, else today's rate. */
export function pricesAhead(id: PlaceId): number {
  const next = priceYears(id, WORLD.countries[id].actualTo + 2).filter((y) => y.forecast);
  return next.length ? next.reduce((s, y) => s + y.rate, 0) / next.length : pricesNow(id).rate;
}

export type Priority = "balanced" | "pay" | "tax" | "prices";
/** How much each thing counts, out of 100 */
export const WEIGHTS: Record<Priority, { pay: number; tax: number; prices: number }> = {
  balanced: { pay: 50, tax: 25, prices: 25 },
  pay: { pay: 80, tax: 10, prices: 10 },
  tax: { pay: 20, tax: 70, prices: 10 },
  prices: { pay: 20, tax: 10, prices: 70 },
};

export interface Score extends Outcome {
  points: { pay: number; tax: number; prices: number };
  total: number;
}

/** Best first, with staying home on your own pay as one of the choices. In each contest the best country gets full marks, the worst none. */
export function rankPlaces(priority: Priority, level: number, mine: Outcome): Score[] {
  const w = WEIGHTS[priority];
  const all = [mine, ...ALL.map((id) => outcome(id, typicalPay(id, level)))].map((c) => ({ ...c, drift: pricesAhead(c.id) }));
  const scale = (list: number[]) => {
    const low = Math.min(...list);
    const range = Math.max(...list) - low || 1;
    return (v: number) => (v - low) / range;
  };
  const pay = scale(all.map((c) => c.keep));
  const tax = scale(all.map((c) => c.share));
  const prices = scale(all.map((c) => -c.drift));
  return all
    .map(({ drift, ...c }) => {
      const points = { pay: pay(c.keep) * w.pay, tax: tax(c.share) * w.tax, prices: prices(-drift) * w.prices };
      return { ...c, points, total: points.pay + points.tax + points.prices };
    })
    .sort((a, b) => b.total - a.total);
}
