/**
 * US states for 2026: income tax on pay, what the state takes off pay for sick and family leave, and sales tax.
 * One single person on the standard deduction. The federal part is in taxes.ts.
 *
 * Brackets are from each tax office (California 540 schedule X, New York IT-2105 instructions) or the
 * Tax Foundation's 2026 table. Sales tax is the July 2026 average with local tax; New York City's own rate is used.
 */
import { bands, INF, over, upTo, type Band, type Cut } from "./bands";

interface UsState {
  /** Sales tax, % */
  sales: number;
  cut: (gross: number) => Cut;
}

/** Social security pay cap, which some states share */
const CAP = 184_500;
const none = () => 0;

const california = (g: number) => {
  const taxable = over(g, 5_900);
  const list: Band[] = [[11_456, 0.01], [27_157, 0.02], [42_861, 0.04], [59_498, 0.06], [75_197, 0.08], [384_109, 0.093], [460_927, 0.103], [768_213, 0.113], [INF, 0.123]];
  // The credit fades at high pay. The start for 2026 is not out yet, so 2025's is raised by the same 3.4% as the bands
  const credit = over(158, Math.ceil(over(g, 260_778) / 2_500) * 6);
  return over(bands(taxable, list), credit) + over(taxable, 1_000_000) * 0.01;
};

const newYork = (g: number) => {
  const taxable = over(g, 8_000);
  const list: Band[] = [[8_500, 0.039], [11_700, 0.044], [13_900, 0.0515], [80_650, 0.054], [215_400, 0.059], [1_077_550, 0.0685], [5_000_000, 0.0965], [25_000_000, 0.103], [INF, 0.109]];
  const plain = bands(taxable, list);
  // Higher pay loses the gain from the lower bands, step by step, over the next 50,000
  const steps: Array<[from: number, rate: number, band: number]> = [[107_650, 0.059, 0], [215_400, 0.0685, 215_400], [1_077_550, 0.0965, 1_077_550], [5_000_000, 0.103, 5_000_000], [25_000_000, 0.109, 25_000_000]];
  const [from, rate, band] = steps.filter(([, , b]) => taxable > b).at(-1) ?? steps[0];
  const before = list.filter(([to]) => to <= band).at(-1);
  const base = before ? band * before[1] - bands(band, list) : 0;
  const lost = taxable * rate - plain - base;
  return plain + base + lost * Math.min(1, over(g, from) / 50_000);
};

const newYorkCity = (g: number) => {
  const taxable = over(g, 8_000);
  const school = (g <= 250_000 ? 63 : 0) + (g <= 500_000 ? bands(taxable, [[12_000, 0.00171], [INF, 0.00228]]) : 0);
  return over(bands(taxable, [[12_000, 0.03078], [25_000, 0.03762], [50_000, 0.03819], [INF, 0.03876]]), school);
};

const newJersey = (g: number) =>
  g <= 10_000 ? 0 : bands(over(g, 1_000), [[20_000, 0.014], [35_000, 0.0175], [40_000, 0.035], [75_000, 0.05525], [500_000, 0.0637], [1_000_000, 0.0897], [INF, 0.1075]]);

const massachusetts = (g: number) => {
  const taxable = over(g, 4_400 + Math.min(2_000, upTo(g, CAP) * 0.062 + g * 0.0145));
  return g <= 8_000 ? 0 : taxable * 0.05 + over(taxable, 1_107_750) * 0.04;
};

const state = (sales: number, tax: (g: number) => number, social: (g: number) => number): UsState => ({ sales, cut: (g) => ({ tax: tax(g), social: social(g) }) });

export const US_STATES = {
  CA: state(9.03, california, (g) => g * 0.013),
  NY: state(8.875, (g) => newYork(g) + newYorkCity(g), (g) => Math.min(31.2, g * 0.005) + Math.min(411.91, g * 0.00432)),
  NJ: state(6.6, newJersey, (g) => upTo(g, 44_800) * 0.00425 + upTo(g, 171_100) * 0.0042),
  TX: state(8.2, none, none),
  FL: state(6.98, none, none),
  // The long-term care charge is left out: workers on a temporary visa do not pay it
  WA: state(9.57, none, (g) => upTo(g, CAP) * 0.0113 * 0.7143),
  IL: state(8.98, (g) => over(g, g > 250_000 ? 0 : 2_925) * 0.0495, none),
  MA: state(6.25, massachusetts, (g) => upTo(g, CAP) * 0.0046),
} satisfies Record<string, UsState>;

export type UsStateId = keyof typeof US_STATES;
export const US_STATE_IDS = Object.keys(US_STATES) as UsStateId[];

/** The state on show. There is one user and one choice, so it lives here and not in every call. */
let chosen: UsStateId = "CA";
export const usState = () => chosen;
export const chooseUsState = (id: UsStateId) => void (chosen = id);
