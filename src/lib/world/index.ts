import state from "@/data/state.json";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { US_STATES, usState, type UsStateId } from "./states";
import { usCut } from "./taxes";
import { country, taxed, TAXED, WORLD, type CountryId, type Part, type PlaceId } from "./places";

export * from "./places";
export * from "./groups";
export { interestTax, ownFund, usCut } from "./taxes";
export { chooseUsState, US_STATE_IDS, usState, type UsStateId } from "./states";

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

/** Local money for a dollar's worth. A salary is spent on what households buy. Where only the price of everything produced is known, both sides use that. */
const buying = (id: PlaceId, of: PlaceId = id) => WORLD.countries[of][WORLD.countries[id].home ? "home" : "ppp"]!;

/** Rupees a month that buy, in Sri Lanka, what `local` a year buys there. */
export const feelsLike = (id: PlaceId, local: number) => (local / buying(id)) * (buying(id, "LK") / 12);

/** Yearly local pay that buys there what `monthly` rupees buy in Sri Lanka. */
export const samePay = (id: PlaceId, monthly: number) => ((monthly * 12) / buying(id, "LK")) * buying(id);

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

export const THIS_YEAR = Number(WORLD.ratesOn.slice(0, 4));
/** The price rise of one year, %. Years past the forecasts repeat the last one */
export function rise(id: PlaceId, year: number): number {
  const list = WORLD.countries[id].inflation;
  return list[Math.min(year - WORLD.from, list.length - 1)] ?? 0;
}

/** Kinds of work, as the ILO groups them */
export const WORK = ["managers", "professionals", "technicians", "office", "service", "trades", "helpers"] as const;
export type Work = (typeof WORK)[number];
/** Yearly pay there in today's money: `level` times the average for everyone, or for one kind of work. Older figures are raised by the prices since. */
export function typicalPay(id: CountryId, level: number, work?: Work): number {
  const c = WORLD.countries[id];
  let pay = (c.pay ?? 0) * level * (work ? (c.work?.[WORK.indexOf(work)] ?? 1) : 1);
  for (let y = (c.payYear ?? THIS_YEAR) + 1; y <= THIS_YEAR; y++) pay *= 1 + rise(id, y) / 100;
  return pay;
}
/** The kind of work whose usual pay in Sri Lanka is nearest. Nobody is taken for a manager on pay alone */
export function guessWork(monthly: number): Work {
  const { work = [], usual = 1 } = WORLD.countries.LK;
  const off = (k: Work) => Math.abs(Math.log(Math.max(1, monthly) / usual / work[WORK.indexOf(k)]));
  return WORK.slice(1).reduce((best, k) => (off(k) < off(best) ? k : best));
}

/** What `rupees` of one thing in Sri Lanka costs there, in local money */
export function costThere(id: CountryId, rupees: number, part?: Part): number {
  const at = (c: PlaceId) => buying(id, c) * (part ? (WORLD.countries[c].parts?.[part] ?? 1) : 1);
  return (rupees * at(id)) / at("LK");
}

/** Yearly pay growth past prices, %. Held between 0 and 3, since pay rarely keeps up with fast output for long */
export const payGrowth = (id: PlaceId) => Math.min(3, Math.max(0, WORLD.countries[id].grows ?? 0));

/** What savings there earn past prices, %, before tax. An old rate is set against the prices of its own year too. Unknown means they only keep up. */
export function savingGrowth(id: CountryId): number {
  const { bank } = WORLD.countries[id];
  if (!bank) return 0;
  const gap = bank.rate - pricesAhead(id);
  return Math.min(3, Math.max(-2, bank.year < THIS_YEAR ? Math.min(gap, bank.rate - rise(id, bank.year)) : gap));
}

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

/** Every year with a figure, from `from` on */
export function priceYears(id: PlaceId, from: number): YearPrice[] {
  const c = WORLD.countries[id];
  return c.inflation.flatMap((rate, i) => {
    const year = WORLD.from + i;
    return rate === null || year < from ? [] : [{ year, rate, forecast: year > c.actualTo }];
  });
}

/** The newest monthly figure, or the IMF's estimate for this year where that is over nine months old. */
export function pricesNow(id: PlaceId): { rate: number; month?: string; year?: number } {
  const c = WORLD.countries[id];
  const count = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  if (c.latest && count(WORLD.ratesOn) - count(c.latest.month) <= 9) return c.latest;
  const year = Math.min(Number(WORLD.ratesOn.slice(0, 4)), WORLD.from + c.inflation.length - 1);
  return { rate: c.inflation[year - WORLD.from] ?? 0, year };
}

/** Expected yearly price rise from here on: the forecast years if there are any, else today's rate. */
export function pricesAhead(id: PlaceId): number {
  const next = priceYears(id, WORLD.countries[id].actualTo + 2).filter((y) => y.forecast);
  return next.length ? next.reduce((s, y) => s + y.rate, 0) / next.length : pricesNow(id).rate;
}

/** What people there earn on average, a month, in rupees that buy the same. All output shared out equally, so pay alone is lower. */
export const incomeOf = (id: PlaceId) => (WORLD.countries[id].income * WORLD.countries.LK.ppp) / 12;

/** The share of the same buying power you would keep there. Null where we have no tax rules. */
export function keptShare(id: PlaceId, b: SalaryBreakdown): number | null {
  if (id === "LK") return b.takeHomeRatio;
  return taxed(id) ? outcome(id, samePay(id, b.grossMonthly)).share : null;
}

/** Taxes on spending, and what the government gives back. Yearly World Bank figures are the newest since 2018. */
interface StateData {
  /** Usual rate of tax on shopping, % */
  vat?: number;
  /** Average customs duty, %, and its year */
  duty?: [number, number];
  /** Government spending on health and on schools, out of every 100 the country earns */
  health?: number;
  school?: number;
}
export const STATE = state as unknown as Partial<Record<PlaceId, StateData>>;

/** Share of average US pay left after tax in one state */
export const stateKeeps = (state: UsStateId) => {
  const pay = typicalPay("US", 1);
  const { tax, social } = usCut(pay, state);
  return (pay - tax - social) / pay;
};

/** Tax on shopping, %. Each US state sets its own. */
export const shopTax = (id: PlaceId): number | null => (id === "US" ? US_STATES[usState()].sales : (STATE[id]?.vat ?? null));

/** What countries are compared by. */
export const MEASURES = ["income", "prices", "tax", "vat", "duty", "health", "school"] as const;
export type Measure = (typeof MEASURES)[number];
/** For these, a lower figure is better for you. */
export const lowWins = (by: Measure) => by === "prices" || by === "vat" || by === "duty";

export function measure(id: PlaceId, by: Measure, b: SalaryBreakdown): number | null {
  if (by === "income") return incomeOf(id);
  if (by === "prices") return pricesNow(id).rate;
  if (by === "tax") return keptShare(id, b);
  if (by === "vat") return shopTax(id);
  const s = STATE[id];
  return (by === "duty" ? s?.duty?.[0] : s?.[by]) ?? null;
}

/** Is `v` better than Sri Lanka's figure (1), worse (-1), or close enough to call the same (0)? */
export function against(v: number, mine: number, by: Measure): 1 | 0 | -1 {
  const near = { income: mine * 0.03, prices: 0.25, tax: 0.005, vat: 0.25, duty: 0.25, health: 0.1, school: 0.1 }[by];
  if (Math.abs(v - mine) <= near) return 0;
  return v > mine === !lowWins(by) ? 1 : -1;
}

/** The share of pay left after income tax and social insurance goes on living. How much of the whole pay is lost to VAT there? */
export function hiddenShare(id: PlaceId, kept: number, living: number, taxed: number): number {
  const rate = (shopTax(id) ?? 0) / 100;
  return kept * living * taxed * (rate / (1 + rate));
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
  const all = [mine, ...TAXED.map((id) => outcome(id, typicalPay(id, level)))].map((c) => ({ ...c, drift: pricesAhead(c.id) }));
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
