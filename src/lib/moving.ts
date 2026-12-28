/** Should you stay, ask for more, change jobs or change countries? Each worked out as a whole life, year by year. */
import { sumCosts, type Cost } from "./costs";
import { asLife, FAR, HORIZONS, liveAbroad, livingThere, outgoings, projectPlan, realOf, type Ahead, type Horizon, type Life, type Plan } from "./future";
import { salaryOf, scaleProfile, type Profile } from "./profile";
import { atTheBank, averagePay, grossFor, ownFund, samePay, taxed, typicalPay, WORLD, type CountryId, type PlaceId, type Work } from "./world";

/** Lives in one order: what they leave behind, or else how far they fall short */
export const standing = (l: Life) => (l.short ? -l.short : l.cash + l.pot);

/** Life here after each number of years */
export function livesHere(p: Profile, costs: Cost[], plan: Plan, a: Ahead): Record<Horizon, Life> {
  const list = projectPlan(p, costs, plan, a, FAR);
  return Object.fromEntries(HORIZONS.map((h) => {
    const end = realOf(list[h]);
    return [h, asLife("LK", end.cash, end.pot, end.all, h)];
  })) as Record<Horizon, Life>;
}

/** The smallest value from `low` for which `enough` holds. It must stay true from there on. Null when even `high` is too little */
function least(low: number, high: number, enough: (v: number) => boolean): number | null {
  if (enough(low)) return low;
  if (!enough(high)) return null;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (enough(mid)) high = mid;
    else low = mid;
  }
  return high;
}

/** The yearly pay there that leaves you ahead of staying, after so many years */
export const payToBeat = (id: CountryId, stay: Life, p: Profile, costs: Cost[], plan: Plan, a: Ahead, years: number) =>
  least(0, samePay(id, salaryOf(p).grossMonthly + sumCosts(costs)) * 20, (pay) => standing(liveAbroad(id, pay, p, costs, plan, a, years)) >= standing(stay));

/** What a move to one country takes, and what is paid there. Yearly, in local money: before tax where we know its tax rules, after tax where not. */
export interface Needs {
  gross: boolean;
  /** Pays for your life there, with nothing left over */
  cover: number;
  /** Buys what your pay buys here */
  same: number;
  /** Leaves you ahead of staying, and still pays for your life */
  beat: number | null;
  /** The one figure to ask for */
  ask: number;
  /** Before tax, everywhere */
  lowest: number | null;
  average: number | null;
  usual: number | null;
}
export function needsThere(id: PlaceId, p: Profile, costs: Cost[], plan: Plan, a: Ahead, work: Work, skill: number): Needs {
  // Loans and family in Sri Lanka still have to be paid from there
  const sent = outgoings(costs, p.other, 1, 0)[0].loans + sumCosts(costs.filter((c) => c.kind === "family")) * 12;
  const live = livingThere(id, costs) * 12 + sent / (atTheBank(id, 1) * 12);
  const net = samePay(id, salaryOf(p).netMonthly);
  const { min } = WORLD.countries[id];
  const paid = { lowest: min ? min * 12 : null, average: averagePay(id) };
  if (!taxed(id)) return { gross: false, cover: live, same: net, beat: null, ask: Math.max(live, net), ...paid, usual: null };
  const cover = grossFor(id, live);
  const beat = payToBeat(id, livesHere(p, costs, plan, a)[plan.years], p, costs, plan, a, plan.years);
  return { gross: true, cover, same: grossFor(id, net), beat, ask: Math.max(cover, beat ?? 0), ...paid, usual: typicalPay(id, skill, work) };
}

export const CHOICES = ["still", "stay", "jump", "away"] as const;
export type ChoiceId = (typeof CHOICES)[number];
/** The same person with their salary raised once, today */
export const withHike = (p: Profile, hike: number): Profile => ({ ...scaleProfile(p, 1 + hike), extras: { ...p.extras, bonus: p.extras.bonus * (1 + hike) } });

/** The four ways ahead, each after 5, 10, 15 and 20 years, and the raise here that would match moving. */
export function waysAhead(p: Profile, costs: Cost[], plan: Plan, a: Ahead, to: CountryId, pay: number, hike: number) {
  const ways: Record<ChoiceId, Record<Horizon, Life>> = {
    still: livesHere(p, costs, plan, { ...a, raise: 0 }),
    stay: livesHere(p, costs, plan, a),
    jump: livesHere(withHike(p, hike), costs, plan, a),
    away: Object.fromEntries(HORIZONS.map((h) => [h, liveAbroad(to, pay, p, costs, plan, a, h)])) as Record<Horizon, Life>,
  };
  const goal = standing(ways.away[plan.years]);
  /** Null when moving is no better than staying, or no raise would do */
  const match = goal <= standing(ways.stay[plan.years]) ? null : least(0, 50, (v) => standing(livesHere(withHike(p, v), costs, plan, a)[plan.years]) >= goal);
  return { ways, match };
}

/** Years of work or residence before a public pension is paid at all. Only where the country's own office says so */
export const PENSION_YEARS: Partial<Record<PlaceId, number>> = { US: 10, GB: 10, AU: 10, CA: 10, NZ: 20, DE: 5, JP: 10, KR: 10 };
/** Public pensions and savings funds that leave out workers from abroad. The Gulf pays a sum at the end of the job instead */
export const CITIZENS_ONLY: PlaceId[] = ["AE", "SA", "QA", "KW", "OM", "BH"];
/** Whether pay there also fills a retirement account of your own */
export const hasOwnFund = (id: PlaceId) => taxed(id) && ownFund(id, typicalPay(id, 1)) > 0;
