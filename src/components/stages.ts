import land from "@/data/globe.json";
import { upcomingDates } from "@/lib/dates";
import { formatCompactLKR, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { exampleCosts, sumCosts, vatOf, type Cost } from "@/lib/costs";
import { asLife, byLife, comparePaths, DEFAULT_PLAN, liveAbroad, outgrown, projectPlan, realOf, runsOut, standStill, type Ahead, type Life, type Plan, type PlanYear } from "@/lib/future";
import type { Dict } from "@/lib/i18n";
import { CHOICES, needsThere, standing, waysAhead, type ChoiceId, type Needs } from "@/lib/moving";
import { findMoves, isRaise, raiseImpact, type Move } from "@/lib/moves";
import {
  breakEvenRaise,
  compareContracts,
  computeYear,
  projectHorizon,
  salaryOf,
  scaleProfile,
  type Extras,
  type Profile,
} from "@/lib/profile";
import { CHARGES, insidePrice, ITEMS, landed, REVENUE, VAT, type ItemId, type RevenueId } from "@/lib/spending";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import {
  against,
  costsAbroad,
  home,
  incomeOf,
  keptShare,
  hiddenShare,
  known,
  lowWins,
  measure,
  median,
  members,
  outcome,
  PEER_IDS,
  priceYears,
  pricesAhead,
  priced,
  pricesNow,
  REGION_IDS,
  guessWork,
  samePay,
  type Work,
  usState,
  shopTax,
  type UsStateId,
  TAXED,
  taxed,
  taxedMembers,
  typicalPay,
  WORLD,
  type CountryId,
  type GroupId,
  type Measure,
  type Part,
  type PlaceId,
} from "@/lib/world";
import { creep, fundWorth, LAW_NOW, nextHundred, oneOrTwo, underLaws, WORKDAYS, workFor } from "@/lib/truths";
import {
  barScene,
  riverScene,
  columnScene,
  crowdScene,
  duelScene,
  globeScene,
  ladderScene,
  blocksScene,
  monthScene,
  packFaces,
  paydayScene,
  rankScene,
  textWidth,
  stairScene,
  taxDays,
  taxFreedomDate,
  wheelScene,
  yearScene,
  yearsScene,
  type DotKind,
  type Duel,
  type Face,
  type Block,
  type Flow,
  type Month,
  type Rect,
  type Scene,
  type Seg,
  type Tile,
} from "./stage/scenes";

export type StageId = keyof Dict["stage"];

/** The views, sorted into the rooms. The first of each is where its door leads. The first room is the story: where you are heading, and what to do. */
export const ROOMS = {
  future: ["still", "future", "ppp", "need", "away", "choose"],
  pay: ["payday", "ladder", "raise", "contract", "paths", "year"],
  tax: ["bands", "days", "budget"],
  savings: ["pot", "fund"],
  spending: ["living", "shop", "import", "total"],
  hidden: ["next", "laws", "creep", "couple", "work"],
  world: ["versus", "taxes", "globe", "crowd", "groups", "members", "prices"],
  fair: ["verdict", "state"],
  act: ["moves", "dates"],
} satisfies Record<string, StageId[]>;
export type RoomId = keyof typeof ROOMS;
export const STORY: StageId[] = ROOMS.future;
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];
export const roomOf = (id: StageId) => ROOM_IDS.find((r) => (ROOMS[r] as StageId[]).includes(id));

/** Things you can change that are not part of the pay itself. */
export interface Tuning {
  /** How fast prices are rising now */
  inflation: number;
  /** How fast they rise on average over the years ahead */
  longPrices: number;
  /** The countries on show */
  group: GroupId;
  sort: "regions" | "peers";
  measure: Measure;
  place: PlaceId;
  /** Which state stands for the United States */
  usState: UsStateId;
  /** A yearly offer in local money. Until one is typed, the usual pay there */
  offer: number | null;
  raise: number;
  /** How much more a new job in Sri Lanka would pay */
  hike: number;
  /** Share of take-home that goes on living */
  living: number;
  /** A second country next to the year of work */
  beside: boolean;
  /** The user's own monthly costs. Until there are any, an example month */
  costs: Cost[] | null;
  /** Share of living costs that has VAT in it */
  vatShare: number;
  /** A shop bill to look inside */
  bill: number;
  item: ItemId;
  /** Price of the item before tax, and its engine or motor size. Until typed, a usual one */
  itemPrice: number | null;
  itemSize: number | null;
  /** Which part of life the two countries are compared on */
  side: SideId;
  /** Money saved so far, and how far ahead to look */
  plan: Plan;
  /** Where life is compared. It starts from the countries people move to */
  lifeGroup: GroupId;
  /** The kind of work there, until chosen guessed from the salary, and pay against what is usual for it */
  work: Work | null;
  skill: number;
}

/** What two countries are compared on, a few things at a time */
export const SIDES = { pay: ["income", "tax"], shop: ["now", "ahead", "vat", "duty"], state: ["health", "school", "pension"] } satisfies Record<string, Question["id"][]>;
export type SideId = keyof typeof SIDES;

export const DEFAULT_TUNING: Tuning = {
  inflation: pricesNow("LK").rate / 100,
  longPrices: Number((pricesAhead("LK") / 100).toFixed(3)),
  raise: 0.08,
  hike: 0.2,
  living: 0.6,
  beside: false,
  costs: null,
  vatShare: 0.41,
  bill: 10_000,
  item: "phone",
  itemPrice: null,
  itemSize: null,
  side: "pay",
  group: "south",
  sort: "regions",
  measure: "income",
  place: "LK",
  usState: usState(),
  offer: null,
  plan: DEFAULT_PLAN,
  lifeGroup: "popular",
  work: null,
  skill: 1,
};

/** Where an offer can come from: the chosen country, or a well-known one where we have no tax rules. */
export const offerPlace = (t: Tuning): CountryId => (taxed(t.place) ? t.place : "AU");
/** The country beside Sri Lanka. */
export const rival = (t: Tuning): PlaceId => (t.place === "LK" ? "VN" : t.place);
/** Groups with enough countries whose tax rules we have. */
export const taxGroups = [...PEER_IDS, ...REGION_IDS].filter((g) => taxedMembers(g).length > 1);
export const taxGroup = (t: Tuning): GroupId => (taxGroups.includes(t.group) ? t.group : "popular");
export const priceOf = (t: Tuning) => t.itemPrice ?? ITEMS[t.item].price;
export const sizeOf = (t: Tuning) => t.itemSize ?? ITEMS[t.item].size?.start ?? 0;
/** The country the move is about. It can be any, with or without tax rules */
export const target = (t: Tuning): PlaceId => (t.place === "LK" || !priced(t.place) ? "AU" : t.place);
/** Which country a view's country button is about */
export const placeOn = (id: StageId, t: Tuning): PlaceId => (id === "prices" ? t.place : id === "ppp" || id === "need" ? target(t) : offerPlace(t));
/** Yearly pay there: the offer if one was typed, or else what is usual for the user's work */
export const offerOf = (p: Profile, t: Tuning, id: CountryId = offerPlace(t)) => (id === t.place && t.offer) || Math.round(typicalPay(id, t.skill, workOf(p, t)));

export interface StageView {
  /** `*stars*` mark the bold part */
  title: string;
  note?: string;
  legend?: Array<{ kind: DotKind; text: string }>;
  controls?: Array<"mode" | "inflation" | "longPrices" | "group" | "taxGroup" | "lifeGroup" | "work" | "skill" | "ahead" | "measure" | "sort" | "rival" | "hike" | "place" | "offer" | "raise" | "living" | "extras" | "share" | "bill" | "item" | "itemPrice" | "itemSize" | "side" | "taxRival" | "costs" | "plan" | "years" | "report" | "beside">;
  scene: (rect: Rect) => Scene;
  /** Dots stand for rupees, so their worth can be told */
  rupees?: boolean;
  /** Where the list of things to do goes */
  steps?: (rect: Rect) => Rect;
  /** The words at the end of each stream of the river */
  tiles?: (rect: Rect) => Tile[];
  /** Every country as a round flag */
  faces?: (rect: Rect) => Face[];
  moves?: Move[];
}

export const EPF_RETURN = 0.09;
export const POT_YEARS = 20;

export const aheadOf = (t: Tuning): Ahead => ({ raise: t.raise, inflation: t.longPrices, epfReturn: EPF_RETURN });

/** What the plan comes to, or the year the money runs out */
export function planTitle(list: PlanYear[], years: number, today: Date | null, d: Dict): string {
  const out = runsOut(list.slice(0, years + 1));
  if (out !== null) return d.plan.runs(today ? String(today.getFullYear() + out) : `+${out}`);
  return d.plan.have(years, rough(realOf(list[years]).all, d));
}

/** The kind of work life abroad is worked out on: chosen, or guessed from the salary */
export const workOf = (p: Profile, t: Tuning): Work => t.work ?? guessWork(salaryOf(p).grossMonthly);

/** The same life in each country of the chosen group, and at home, best first */
export function livesAhead(p: Profile, costs: Cost[], t: Tuning, group: GroupId = t.lifeGroup): Life[] {
  const { years } = t.plan;
  const mine = realOf(projectPlan(p, costs, t.plan, aheadOf(t), years)[years]);
  return [asLife("LK", mine.cash, mine.pot, mine.all, years), ...taxedMembers(group).map((c) => liveAbroad(c, offerOf(p, t, c), p, costs, t.plan, aheadOf(t), years))].sort(byLife);
}

export const needsOf = (id: PlaceId, p: Profile, b: SalaryBreakdown, t: Tuning): Needs => needsThere(id, p, costsOf(t, b.netMonthly), t.plan, aheadOf(t), workOf(p, t), t.skill);
/** What stands on the ladder of pay in a country: what you need in one colour, what is paid in others */
export const NEEDS = ["cover", "same", "beat", "lowest", "average", "usual"] as const;
export type NeedId = (typeof NEEDS)[number];
/** The pay a user can expect there, before tax, where we know its tax rules */
export const expected = (id: PlaceId, p: Profile, t: Tuning) => (taxed(id) ? offerOf(p, t, id) : null);
export const needName = (k: NeedId, t: Tuning, id: PlaceId, d: Dict) => (k === "beat" ? d.need.bars.beat(t.plan.years) : k === "usual" && t.offer && id === t.place ? d.need.bars.offer : d.need.bars[k]);
export function needRows(id: PlaceId, p: Profile, b: SalaryBreakdown, t: Tuning): Array<{ id: NeedId; value: number; kind: DotKind }> {
  const o = needsOf(id, p, b, t);
  const usual = expected(id, p, t);
  const worth: Record<NeedId, number | null> = { ...o, beat: o.beat !== null && o.beat > o.cover ? o.beat : null, usual };
  return NEEDS.flatMap((k) => {
    const value = worth[k];
    return value === null ? [] : [{ id: k, value, kind: (k === "usual" ? (value >= o.ask ? "keep" : "tax") : k === "lowest" || k === "average" ? "other" : "ink") as DotKind }];
  }).sort((x, y) => x.value - y.value);
}
/** Local money, as exact as a comparison gets */
export const localMoney = (id: PlaceId, v: number) => `${WORLD.places[id].currency}\u00a0${n(roundTo3(v))}`;

/** The four ways ahead, to the chosen country */
export const waysOf = (p: Profile, b: SalaryBreakdown, t: Tuning) => waysAhead(p, costsOf(t, b.netMonthly), t.plan, aheadOf(t), offerPlace(t), offerOf(p, t), t.hike);
export const wayName = (id: ChoiceId, t: Tuning, d: Dict) =>
  id === "stay" ? d.choose.ways.stay(pct(t.raise)) : id === "jump" ? d.choose.ways.jump(pct(t.hike, 0)) : id === "away" ? d.choose.ways.away(d.place[offerPlace(t)]) : d.choose.ways.still;
/** Everything a life would be short of by the end */
export const missingIn = (l: Life, years: number) => l.short * years * 12;

/** The kinds of spending priced on their own, and everything together */
export const BASKET = ["all", "housing", "food", "transport", "phone", "fun"] as const;
export type BasketId = (typeof BASKET)[number];
/** What 100 rupees of each costs there, leaving out what nobody has priced */
export const basket = (id: PlaceId) =>
  BASKET.flatMap((k) => (k === "all" || (WORLD.countries[id].parts?.[k] && WORLD.countries.LK.parts?.[k]) ? [{ id: k, v: costsAbroad(id, k === "all" ? undefined : (k as Part)) }] : []));

/** Two figures are all that a guess this far ahead can bear */
const about = (v: number) => (v >= 999_500 ? `${Number((v / 1e6).toPrecision(2))}M` : `${Number((v / 1e3).toPrecision(2))}k`);
/** What a life leaves at the end, or how far pay falls short */
export const lifeCap = (l: Life, d: Dict) => (l.short ? d.plan.short(about(l.short)) : about(l.cash + l.pot));
export const awayNote = (p: Profile, t: Tuning, d: Dict) => d.plan.awayNote(d.plan.works[workOf(p, t)], t.skill === 1 ? null : pct(t.skill, 0));

/** Long-range figures are guesses, so they are shown as round ones. */
export function rough(v: number, d: Dict): string {
  if (v >= 1_000_000) return d.million((v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1));
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1);
  return n(Math.round(v / step) * step);
}

export const times = (v: number) => (v >= 9.95 ? n(v) : String(Number(v.toFixed(1))));
/** Names the place whose local taxes were used, where they differ inside a country. */
export const placeTitle = (id: PlaceId, d: Dict) => (id === "US" ? `${d.place.US}, ${d.states.names[usState()]}` : id in d.where ? `${d.place[id]}, ${d.where[id as keyof Dict["where"]]}` : d.place[id]);

export const VERDICT: Record<string, DotKind> = { "1": "keep", "0": "other", "-1": "tax" };
export const written = (v: number, by: Measure) => (by === "income" ? formatCompactLKR(Math.round(v / 1000) * 1000) : by === "tax" ? pct(v, 0) : pct(v / 100));

/** Three figures are as exact as these comparisons get. */
export function roundTo3(v: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 2);
  return Math.round(v / step) * step;
}

const orders = new WeakMap<SalaryBreakdown, Record<string, Array<{ id: PlaceId; v: number }>>>();
/** Every country with a figure, best first. Kept for each salary, because many cards ask for it. */
export function inOrder(by: Measure, b: SalaryBreakdown): Array<{ id: PlaceId; v: number }> {
  const kept = orders.get(b) ?? {};
  orders.set(b, kept);
  return (kept[by + usState()] ??= known
    .flatMap((id) => {
      const v = measure(id, by, b);
      return v === null ? [] : [{ id, v }];
    })
    .sort((x, y) => (lowWins(by) ? x.v - y.v : y.v - x.v)));
}

/** What 100 in 2020 costs in each later year. */
export function priceTrail(place: PlaceId) {
  const cols = [{ year: 2020, rate: 0, forecast: false, cost: 100 }];
  for (const y of priceYears(place, 2021)) cols.push({ ...y, cost: cols[cols.length - 1].cost * (1 + y.rate / 100) });
  return cols;
}

export interface Question {
  id: "income" | "tax" | "now" | "ahead" | "vat" | "duty" | "health" | "school" | "pension";
  by: Measure;
  title: string;
  theirs: number;
  mine: number;
  verdict: 1 | 0 | -1;
  /** The difference in plain words */
  says: string;
}

/** Everything we can ask about a country and Sri Lanka, leaving out what is not known. */
export function questions(other: PlaceId, b: SalaryBreakdown, d: Dict): Question[] {
  const name = d.place[other];
  const say = d.versus.say;
  let list: Array<[Question["id"], Measure, number | null, number | null]> = [];
  list = [
    ["income", "income", incomeOf(other), incomeOf("LK")],
    ["tax", "tax", keptShare(other, b), keptShare("LK", b)],
    ["now", "prices", pricesNow(other).rate, pricesNow("LK").rate],
    ["ahead", "prices", pricesAhead(other), pricesAhead("LK")],
    ...(["vat", "duty", "health", "school", "pension"] as const).map((m) => [m, m, measure(other, m, b), measure("LK", m, b)] as (typeof list)[number]),
  ];
  return list.flatMap(([id, by, theirs, mine]) => {
    if (theirs === null || mine === null) return [];
    const verdict = against(theirs, mine, by);
    const [high, low] = theirs > mine ? [theirs, mine] : [mine, theirs];
    const winner = theirs > mine ? name : d.place.LK;
    const gap = String(Number(((high - low) * 100).toFixed(high - low < 0.095 ? 1 : 0)));
    const says =
      by === "prices"
        ? say.prices(n100(theirs), n100(mine))
        : by === "pension"
          ? say.pension(theirs.toFixed(0), mine.toFixed(0))
        : verdict === 0
          ? d.world.same
          : by === "income"
            ? say.income(winner, high / low < 1.1 ? (high / low).toFixed(2) : times(high / low))
            : by === "vat" || by === "duty"
              ? say.bill(n(100 * (1 + theirs / 100)), n(100 * (1 + mine / 100)))
              : by === "health" || by === "school"
                ? say.back(winner, high / low < 1.1 ? (high / low).toFixed(2) : times(high / low))
            : say.tax(winner, gap);
    return [{ id, by, title: d.versus[id], theirs, mine, verdict, says }];
  });
}
/** What 100 rupees of shopping becomes after a price rise. */
const n100 = (rate: number) => (100 + rate).toFixed(1).replace(".0", "");

/** Views about a company, its savings fund, or tax law for pay from a job */
const JOB_ONLY: StageId[] = ["next", "laws", "fund"];

export function stageIds(p: Profile, salary: SalaryBreakdown): StageId[] {
  return ["home" as StageId, ...ROOM_IDS.flatMap((r) => ROOMS[r] as StageId[])].filter(
    (id) => (id !== "pot" || (p.mode === "employee" && salary.totalRetirementSavingsMonthly > 0)) && (p.mode === "employee" || !JOB_ONLY.includes(id))
  );
}

/** Drops legend entries whose amount is nothing. */
function legend(...list: Array<[DotKind, string, number?]>) {
  return list.filter(([, , v]) => v === undefined || v > 0.5).map(([kind, text]) => ({ kind, text }));
}

function segs(...list: Array<[DotKind, number, string]>): Seg[] {
  return list.filter(([, v]) => v > 0.5).map(([kind, value, text]) => ({ kind, value, text }));
}

/** Countries where the slice we call social insurance is mostly the worker's own savings account */
const OWN_FUND: PlaceId[] = ["LK", "IN", "HK", "MY", "ID"];

/** What a country takes from your pay, and what its government spends on people. Both out of 100. */
export function dealOf(id: PlaceId, b: SalaryBreakdown, t: Tuning) {
  const o = wholeTax(id, b, t);
  const social = OWN_FUND.includes(id) ? 0 : o.social;
  const [health, school] = [measure(id, "health", b), measure(id, "school", b)];
  return { tax: o.tax, vat: o.vat, social, paid: o.taken + social, health, school, back: health === null || school === null ? null : health + school };
}

/** Every country with a figure, best first: the least taken, or the most given back. */
export function dealOrder(by: "paid" | "back", b: SalaryBreakdown, t: Tuning): Array<{ id: PlaceId; v: number }> {
  return known
    .filter((id) => id === "LK" || taxed(id))
    .flatMap((id) => {
      const v = dealOf(id, b, t)[by];
      return v === null ? [] : [{ id, v }];
    })
    .sort((x, y) => (by === "paid" ? x.v - y.v : y.v - x.v));
}

/** Is Sri Lanka's figure lower, higher, or too close to tell apart? */
const beside = (mine: number, theirs: number, near: number) => (Math.abs(mine - theirs) <= near ? "same" : mine < theirs ? "less" : "more");

/** Where each 100 rupees of pay ends up, counting the VAT met while spending. */
export function wholeTax(id: PlaceId, b: SalaryBreakdown, t: Tuning) {
  const o = id === "LK" ? home(b) : outcome(id as CountryId, samePay(id, b.grossMonthly));
  const all = o.keep + o.tax + o.social || 1;
  const vat = hiddenShare(id, o.keep / all, Math.min(1, t.living), t.vatShare) * 100;
  const [tax, social, keep] = [o.tax, o.social, o.keep].map((v) => (v / all) * 100);
  return { tax, social, vat, left: keep - vat, taken: tax + vat };
}

export const costsOf = (t: Tuning, net: number): Cost[] => t.costs ?? exampleCosts(net * t.living);
/** Some costs are still ours and not the user's */
export const hasExamples = (t: Tuning) => !t.costs || t.costs.some((c) => c.guess);
export const costName = (c: Cost, d: Dict) => c.name ?? d.costs.kinds[c.kind];

/** The other views work with the share of pay that is spent and the share of that with VAT, so both follow the costs. */
export function settled(t: Tuning, net: number): Tuning {
  const list = costsOf(t, net);
  const spent = sumCosts(list);
  return { ...t, living: t.costs ? spent / Math.max(1, net) : t.living, vatShare: spent > 0 ? list.reduce((s, c) => s + c.value * c.vat, 0) / spent : 0 };
}

/** The streams of the money river. */
export function month(b: SalaryBreakdown, t: Tuning, d: Dict, most = 99): Month {
  const h = d.home;
  const flow = (id: string, kind: DotKind, name: string, value: number, sub?: string): Flow => ({ id, kind, name, value, figure: n(Math.abs(value)), sub });
  const list = costsOf(t, b.netMonthly);
  const costs: Flow[] = list.map((c) => ({ ...flow(c.id, "cost", costName(c, d), c.value, vatOf(c) > 0.5 ? h.hides(n(vatOf(c))) : undefined), hidden: vatOf(c) }));
  if (costs.length > most) {
    // The smallest are gathered. The rest keep their order
    const shown = new Set([...costs].sort((x, y) => y.value - x.value).slice(0, most - 1));
    const rest = costs.filter((c) => !shown.has(c));
    costs.splice(0, costs.length, ...costs.filter((c) => shown.has(c)));
    costs.push({ ...flow("more", "cost", h.more(rest.length), rest.reduce((s, c) => s + c.value, 0)), hidden: rest.reduce((s, c) => s + (c.hidden ?? 0), 0) });
  }
  const left = b.netMonthly - sumCosts(list);
  return {
    earn: flow("earn", "ink", h.earn, b.grossMonthly),
    taken: [
      flow("tax", "tax", h.tax, b.apitMonthly, b.apitMonthly > 0.5 ? h.of100(pct(b.effectiveTaxRate)) : d.word.taxFree),
      ...(b.employeeEpfMonthly > 0.5 ? [flow("epf", "epf", h.epf, b.employeeEpfMonthly, h.company(n(b.totalEmployerContributionsMonthly)))] : []),
      ...(b.otherDeductionsMonthly > 0.5 ? [flow("held", "other", d.word.other, b.otherDeductionsMonthly)] : []),
    ],
    hand: flow("hand", "keep", h.hand, b.netMonthly, h.of100(pct(b.takeHomeRatio))),
    costs,
    left: flow("left", left < -0.5 ? "tax" : "keep", left < -0.5 ? h.shortBy : h.left, left),
  };
}

/** Like `segs`, for shares of 100, where a small part still counts. */
const segs2 = (...list: Array<[DotKind, number, string]>): Seg[] => list.filter(([, v]) => v > 0.05).map(([kind, value, text]) => ({ kind, value, text }));

/** A share with one decimal only where it is small */
export const tenth = (v: number) => (v > 0.05 && v < 9.95 ? v.toFixed(1).replace(".0", "") : v.toFixed(0));
/** Days of work, or years of it once there are many */
export const workTime = (days: number, d: Dict) => (days >= WORKDAYS ? d.truths.work.years((days / WORKDAYS).toFixed(1).replace(".0", "")) : d.truths.work.days(days < 9.95 ? days.toFixed(1).replace(".0", "") : n(days)));
const segs3 = (...list: Array<[DotKind, number]>): Seg[] => list.filter(([, v]) => v > 0).map(([kind, value]) => ({ kind, value, text: "" }));

export function buildStage(
  id: StageId,
  p: Profile,
  b: SalaryBreakdown,
  t: Tuning,
  today: Date | null,
  d: Dict
): StageView {
  const employee = p.mode === "employee";
  const w = d.word;
  const taxed = b.apitMonthly > 0.5;
  switch (id) {
    case "home": {
      const left = b.netMonthly - sumCosts(costsOf(t, b.netMonthly));
      // Short screens gather the last costs into one stream, so each keeps room for a finger
      const river = (r: Rect) => riverScene(r, month(b, t, d, Math.max(2, Math.floor((r.h * 0.72) / 23) - (r.w >= 600 ? 0 : 3))));
      return {
        title: left < -0.5 ? d.home.short(n(-left)) : d.home.title(n(left), n(b.grossMonthly)),
        note: !hasExamples(t) ? d.home.note : t.costs?.some((c) => !c.guess) ? d.home.some : d.home.example,
        legend: costsOf(t, b.netMonthly).some((c) => vatOf(c) > 0.5) ? [{ kind: "vat", text: d.home.hidden }] : undefined,
        controls: ["costs", "plan", "report"],
        tiles: (r) => river(r).tiles,
        scene: (r) => river(r).scene,
      };
    }

    case "shop": {
      const bill = Math.max(1, t.bill);
      const inside = bill * insidePrice(VAT);
      const other = rival(t);
      const rate = shopTax(other);
      const goods = bill - inside;
      const there = rate === null ? null : (goods * rate) / 100;
      const parts = (v: number) => segs(["ink", goods, d.shop.goods], ["vat", v, d.shop.vat]);
      return {
        title: d.shop.title(n(bill), n(inside)),
        note: d.shop.note,
        legend: legend(["ink", d.shop.goods], ["vat", d.shop.vat]),
        controls: ["bill", "rival"],
        rupees: true,
        scene: (r) =>
          barScene(r, [
            { id: "here", t: "bill:LK", label: d.shop.here, cap: `${d.shop.vat} ${n(inside)}`, segs: parts(inside) },
            ...(there === null ? [] : [{ id: "there", t: `bill:${other}`, label: d.shop.there(d.place[other]), cap: `${d.shop.vat} ${n(there)}`, segs: parts(there) }]),
          ]),
      };
    }

    case "import": {
      const w2 = d.imports;
      const x = landed(t.item, priceOf(t), sizeOf(t), today);
      const name = w2.items[t.item];
      return {
        title: w2.title(name, n(x.price), n(x.tax)),
        note: w2.note,
        legend: legend(["ink", w2.price], ["vat", w2.taxes]),
        controls: ["item", "itemPrice", ...(ITEMS[t.item].size ? ["itemSize" as const] : [])],
        scene: (r) =>
          ladderScene(
            r,
            [
              { id: "price", name: w2.price, value: x.price, kind: "ink", cap: n(x.price), t: "charge:price", whole: segs(["ink", x.price, ""]) },
              ...CHARGES.filter((c) => x.charges[c] > 0.5).map((c) => ({ id: c, name: w2.charges[c], value: x.charges[c], kind: "vat" as const, cap: `+${n(x.charges[c])}`, t: `charge:${c}` })),
              { id: "total", name: w2.total, value: x.total, kind: "ink", cap: n(x.total), t: "charge:total", whole: segs(["ink", x.price, ""], ["vat", x.tax, ""]) },
            ],
            x.total
          ),
      };
    }

    case "total": {
      const other = offerPlace(t);
      const [mine, theirs] = [wholeTax("LK", b, t), wholeTax(other, b, t)];
      const bar = (o: typeof mine) => segs2(["tax", o.tax, d.total.pay], ["vat", o.vat, d.total.shop], ["epf", o.social, d.world.social], ["keep", o.left, d.total.left]);
      const one = (v: number) => String(Number(v.toFixed(v < 10 ? 1 : 0)));
      return {
        title: d.total.title(one(mine.taken), n((b.grossMonthly * mine.taken) / 100)),
        note: d.total.note(d.place[other], one(theirs.taken)),
        legend: legend(["tax", d.total.pay], ["vat", d.total.shop], ["epf", d.world.social], ["keep", d.total.left]),
        controls: ["taxRival", "living"],
        scene: (r) =>
          barScene(r, [
            { id: "here", t: "whole:LK", label: d.place.LK, cap: d.total.of(one(mine.taken)), segs: bar(mine) },
            { id: "there", t: `whole:${other}`, label: placeTitle(other, d), cap: d.total.of(one(theirs.taken)), segs: bar(theirs) },
          ]),
      };
    }

    case "next": {
      const v = d.truths;
      const { all, more } = nextHundred(b, t.living, t.vatShare);
      const bar = (o: typeof all) => segs2(["epf", o.retire, v.next.retire], ["tax", o.tax, w.tax], ["vat", o.vat, d.total.shop], ["keep", o.left, v.next.left]);
      return {
        title: v.next.title(more.left.toFixed(0)),
        note: v.next.note,
        legend: legend(["epf", v.next.retire, more.retire], ["tax", w.tax], ["vat", d.total.shop], ["keep", v.next.left]),
        scene: (r) =>
          barScene(r, [
            { id: "all", t: "next:all", label: v.next.all, cap: v.of(all.left.toFixed(0)), segs: bar(all) },
            { id: "more", t: "next:more", label: v.next.more, cap: v.of(more.left.toFixed(0)), segs: bar(more) },
          ]),
      };
    }

    case "laws": {
      const v = d.truths.laws;
      const list = underLaws(b.taxableMonthly);
      const now = list.find((k) => k.id === LAW_NOW)!;
      const top = list.filter((k) => k !== now && k.year < now.year).reduce((x, k) => (k.share > x.share ? k : x));
      const none = list.every((k) => k.share < 0.05);
      return {
        title: none ? v.none : v.title(top.id, tenth(top.share), tenth(now.share)),
        note: v.note,
        scene: (r) => columnScene(r, list.map((k) => ({ id: k.id, t: `law:${k.id}`, label: k.id, cap: tenth(k.share), mine: k === now, segs: none ? segs2(["keep", 100, w.keep]) : segs2([k.id === "2027" ? "cost" : "tax", k.share, w.tax]) }))),
      };
    }

    case "creep": {
      const v = d.truths.creep;
      const list = creep(p, t.longPrices);
      const [first, last] = [list[0].share, list[10].share];
      const from = today ? today.getFullYear() : 0;
      return {
        title: last < 0.05 ? v.none : v.title(tenth(first), tenth(last)),
        note: v.note,
        legend: last < 0.05 ? legend(["keep", w.keep]) : legend(["tax", v.today, first * 10], ["vat", v.extra, (last - first) * 10]),
        controls: ["longPrices"],
        scene: (r) =>
          columnScene(
            r,
            list.map((k) => ({
              id: String(k.year), t: `creep:${k.year}`, label: from ? String(from + k.year) : `+${k.year}`, cap: k.year % 5 === 0 ? tenth(k.share) : undefined,
              segs: last < 0.05 ? segs2(["keep", 100, w.keep]) : segs2(["tax", Math.min(first, k.share), v.today], ["vat", k.share - first, v.extra]),
            })),
            { every: 5 }
          ),
      };
    }

    case "fund": {
      const v = d.truths.fund;
      const list = fundWorth();
      const end = list[list.length - 1];
      return {
        title: v.title(end.buys.toFixed(0)),
        note: v.note((end.rupees - 100).toFixed(0)),
        legend: legend(["epf", v.buys], ["ghost", v.lost]),
        scene: (r) =>
          columnScene(r, list.map((k) => ({ id: String(k.year), t: `fund:${k.year}`, label: String(k.year), cap: k.buys.toFixed(0), segs: segs2(["epf", k.buys, v.buys], ["ghost", 100 - k.buys, v.lost]) }))),
      };
    }

    case "couple": {
      const v = d.truths.couple;
      const { gross, one, half, more } = oneOrTwo(p);
      const bar = (s: SalaryBreakdown, k: number) => segs(["keep", s.netMonthly * k, w.keep], ["tax", s.apitMonthly * k, w.tax], ["epf", s.employeeEpfMonthly * k, w.epf], ["other", s.otherDeductionsMonthly * k, w.other]);
      return {
        title: more > 0.5 ? v.title(n(more)) : v.same,
        note: v.note,
        legend: legend(["keep", w.keep], ["tax", w.tax, one.apitMonthly], ["epf", w.epf, one.employeeEpfMonthly]),
        rupees: true,
        scene: (r) =>
          barScene(r, [
            { id: "one", t: "couple:one", label: v.one(n(gross)), cap: v.inHand(n(one.netMonthly)), segs: bar(one, 1) },
            { id: "two", t: "couple:two", label: v.two(n(gross / 2)), cap: v.inHand(n(half.netMonthly * 2)), segs: bar(half, 2) },
          ]),
      };
    }

    case "work": {
      const v = d.truths.work;
      const x = landed(t.item, priceOf(t), sizeOf(t), today);
      const o = workFor(b, x.price, x.tax);
      const kinds = { price: "ink", taxes: "vat", income: "tax", savings: "epf" } as const;
      const parts = Object.keys(kinds) as Array<keyof typeof kinds>;
      return {
        title: v.title(d.imports.items[t.item], o ? workTime(o.all, d) : "0"),
        note: v.note,
        controls: ["item", "itemPrice", ...(ITEMS[t.item].size ? ["itemSize" as const] : [])],
        scene: (r) =>
          !o ? { dots: [], labels: [], shapes: [], hot: [] } :
          ladderScene(
            r,
            [
              ...parts.filter((k) => o[k] > 0.005).map((k) => ({ id: k, name: v.parts[k], value: o[k], kind: kinds[k], cap: workTime(o[k], d), t: `work:${k}`, ...(k === "price" && { whole: segs3(["ink", o[k]]) }) })),
              { id: "all", name: v.parts.all, value: o.all, kind: "ink" as const, cap: workTime(o.all, d), t: "work:all", whole: segs3(...parts.map((k): [DotKind, number] => [kinds[k], o[k]])) },
            ],
            o.all
          ),
      };
    }

    case "globe": {
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const places: Partial<Record<PlaceId, DotKind>> = {};
      const count = { "1": 0, "0": 0, "-1": 0 };
      for (const c of known) {
        const v = measure(c, by, b);
        if (v === null) continue;
        const verdict = String(against(v, mine, by)) as keyof typeof count;
        if (c !== "LK") count[verdict]++;
        places[c] = c === "LK" ? "ink" : VERDICT[verdict];
      }
      const all = count["1"] + count["0"] + count["-1"];
      const [more, less] = d.world.than[by];
      return {
        title: d.globe[by](count["1"], all),
        note: d.globe.notes[by],
        legend: legend(["keep", `${more} ${count["1"]}`], ["tax", `${less} ${count["-1"]}`], ["other", `${d.world.same} ${count["0"]}`, count["0"]], ["ghost", d.world.unknown]),
        controls: ["measure"],
        scene: (r) => globeScene(r, land, places, "LK", d.place),
      };
    }

    case "versus": {
      const other = rival(t);
      const asked = questions(other, b, d);
      const side = (c: PlaceId, v: number, by: Measure, best: boolean) => ({ id: c, name: d.place[c], value: v, cap: written(v, by), kind: (best ? "keep" : "other") as DotKind });
      const duels: Duel[] = asked
        .filter((q) => (SIDES[t.side] as Question["id"][]).includes(q.id))
        .map((q) => ({
          id: q.id, title: q.title, says: q.says,
          sides: [side(other, q.theirs, q.by, q.verdict > 0), side("LK", q.mine, q.by, q.verdict < 0)],
        }));
      const wins = asked.filter((q) => q.verdict > 0).length;
      return {
        title: wins ? d.versus.title(d.place[other], wins, asked.length) : d.versus.none(d.place[other]),
        note: d.versus.note,
        legend: legend(["keep", d.versus.wins]),
        controls: ["rival", "side"],
        scene: (r) => duelScene(r, duels),
      };
    }

    case "verdict": {
      const v = d.verdict;
      const other = offerPlace(t);
      const [mine, theirs] = [dealOf("LK", b, t), dealOf(other, b, t)];
      const paid = beside(mine.paid, theirs.paid, 0.5);
      const back = theirs.back === null ? "none" : beside(mine.back!, theirs.back, 0.3);
      const spot = (by: "paid" | "back") => {
        const list = dealOrder(by, b, t);
        return d.crowd.spot(list.findIndex((o) => o.id === "LK") + 1, list.length);
      };
      const each = (fill: (o: typeof mine) => Pick<Block, "parts" | "cap">): Block[] => [
        { id: "LK", name: d.place.LK, ...fill(mine) },
        { id: other, name: d.place[other], ...fill(theirs) },
      ];
      return {
        title: v.title[paid][back](d.place[other]),
        note: v.note(spot("paid"), spot("back")),
        legend: legend(["tax", d.total.pay], ["vat", d.total.shop], ["epf", d.world.social, theirs.social]),
        controls: ["taxRival"],
        scene: (r) =>
          blocksScene(r, [
            { t: "swap:paid", title: v.paid, blocks: each((o) => ({ parts: [["tax", o.tax], ["vat", o.vat], ["epf", o.social]], cap: o.paid.toFixed(1) })) },
            { t: "swap:back", title: v.back, blocks: each((o) => ({ parts: [["keep", o.back ?? 0]], cap: o.back?.toFixed(1) ?? "?" })) },
          ]),
      };
    }

    case "state": {
      const v = d.state;
      const parts = Object.entries(REVENUE.parts) as Array<[RevenueId, number]>;
      const kinds: Record<RevenueId, DotKind> = { vat: "vat", income: "tax", excise: "vat", trade: "vat", rest: "other" };
      return {
        title: v.title(String(Math.round((REVENUE.parts.income / REVENUE.now) * 100))),
        note: v.note(String(REVENUE.now), String(REVENUE.before)),
        legend: legend(["tax", v.fromPay], ["vat", v.fromBuying], ["other", v.parts.rest]),
        scene: (r) =>
          ladderScene(
            r,
            [
              ...parts.map(([id, value]) => ({ id, name: v.parts[id], value, kind: kinds[id], cap: value.toFixed(1), t: `revenue:${id}` })),
              { id: "all", name: v.all, value: REVENUE.now, kind: "ink", cap: String(REVENUE.now), t: "revenue:all", whole: parts.map(([id, value]) => ({ kind: kinds[id], value, text: "" })) },
            ],
            REVENUE.now
          ),
      };
    }

    case "payday":
      return {
        title: d.payday.title(pct(b.takeHomeRatio, 0)),
        note: d.payday.note,
        controls: ["mode"],
        rupees: true,
        scene: (r) => paydayScene(r, b, d),
      };

    case "bands": {
      const treads = b.slabs
        .filter((s) => s.monthlyTaxableInSlab > 0.5)
        .map((s) => ({ amount: s.monthlyTaxableInSlab, rate: s.rate, t: `band:${s.index}`, name: s.rate ? d.band(pct(s.rate, 0)) : w.taxFree }));
      const spare = b.nextSlab && b.nextSlab.monthlyHeadroom < b.taxableMonthly ? b.nextSlab.monthlyHeadroom : 0;
      return {
        title: taxed ? d.bands.title(pct(b.marginalTaxRate, 0), pct(b.effectiveTaxRate)) : d.bands.free,
        note: taxed ? d.bands.note(n(b.apitMonthly)) : undefined,
        legend: taxed ? legend(["tax", w.tax], ["keep", w.notTax]) : undefined,
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: w.taxFree }], d, { spare }),
      };
    }

    case "days": {
      const days = taxDays(b);
      const epf = Math.round((b.employeeEpfMonthly / b.grossMonthly) * 365);
      const other = offerPlace(t);
      const o = wholeTax(other, b, t);
      const theirs = { tax: Math.round(o.tax * 3.65), social: Math.round(o.social * 3.65) };
      const until = (k: number) => (k > 0 ? d.days.until(taxFreedomDate(k, d)) : d.days.never);
      return {
        title: days > 0 ? d.days.title(taxFreedomDate(days, d)) : d.days.none,
        note: t.beside ? d.days.beside(d.place[other], until(theirs.tax)) + (theirs.social ? `. ${d.days.then(theirs.social)}` : "") : d.days.note,
        legend: t.beside
          ? legend(["tax", w.tax], ["epf", d.world.social], ["keep", w.yours])
          : legend(["tax", d.days.count(days, w.tax), days], ["epf", d.days.count(epf, w.epf), epf], ["keep", w.yours]),
        controls: ["beside"],
        scene: (r) =>
          t.beside
            ? yearsScene(r, [
                { id: "LK", label: d.place.LK, cap: until(days), tax: days, social: epf },
                { id: other, label: placeTitle(other, d), cap: until(theirs.tax), ...theirs },
              ])
            : yearScene(r, b, d),
      };
    }

    case "ladder": {
      const at = (f: number) => salaryOf(scaleProfile(p, f));
      const twice = at(2).apitMonthly;
      return {
        title: taxed
          ? d.ladder.title(String(Number((twice / b.apitMonthly).toFixed(1))))
          : twice > 0.5
            ? d.ladder.first(n(twice))
            : d.ladder.none,
        note: d.ladder.note,
        legend: legend(["keep", w.keep], ["other", w.other, b.otherDeductionsMonthly], ["epf", w.epf, b.employeeEpfMonthly], ["tax", w.tax]),
        scene: (r) =>
          columnScene(
            r,
            [0.5, 1, 1.5, 2, 3, 5].map((f) => {
              const s = at(f);
              const part = (kind: DotKind, v: number, text: string): Seg => ({ kind, text, value: (Math.max(0, v) / s.grossMonthly) * 100 });
              return {
                id: String(f),
                t: `salary:${f}`,
                label: formatCompactLKR(s.grossMonthly),
                mine: f === 1,
                cap: pct(s.takeHomeRatio, 0),
                segs: [
                  part("keep", s.netMonthly, w.keep),
                  part("other", s.otherDeductionsMonthly, w.other),
                  part("epf", s.employeeEpfMonthly, w.epf),
                  part("tax", s.apitMonthly, w.tax),
                ].filter((x) => x.value > 0.05),
              };
            }),
            { under: d.ladder.under, over: d.ladder.over }
          ),
      };
    }

    case "raise": {
      const lost = b.netMonthly * t.inflation;
      return {
        title: d.raise.title(pct(breakEvenRaise(p, t.inflation))),
        note: d.raise.note,
        legend: legend(["keep", d.raise.gain], ["tax", w.tax, raiseImpact(p, 0.3).tax], ["epf", w.epf, b.employeeEpfMonthly], ["ghost", d.raise.lost]),
        controls: ["inflation"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            [5, 10, 15, 20, 25, 30].map((k) => {
              const up = raiseImpact(p, k / 100);
              const real = up.net - lost;
              return {
                id: String(k),
                t: `raise:${k}`,
                label: `${k}%`,
                cap: `${real > 0 ? "+" : ""}${formatCompactLKR(real)}`,
                segs: segs(["tax", up.tax, w.tax], ["epf", up.epf, w.epf], ["ghost", Math.min(lost, up.net), d.raise.lost], ["keep", real, d.raise.gain]),
              };
            }),
            { under: d.raise.under, over: d.raise.over }
          ),
      };
    }

    case "contract": {
      const c = d.contract;
      const cost = employee ? b.totalCtcMonthly : b.grossMonthly;
      const options = compareContracts(cost, p.year);
      return {
        title: c.title(n(options[2].inHand - options[0].inHand)),
        note: c.note(n(cost)),
        legend: legend(["keep", c.hand], ["epf", c.savings], ["tax", w.tax, Math.max(...options.map((o) => o.tax))]),
        rupees: true,
        scene: (r) =>
          barScene(
            r,
            options.map((o) => ({
              id: o.id,
              t: `deal:${o.id}`,
              label: c[o.id],
              cap: r.w < 320 ? n(o.inHand) : c.inHand(n(o.inHand)),
              segs: segs(["keep", o.inHand, c.hand], ["epf", o.savings, c.savings], ["tax", o.tax, w.tax]),
            }))
          ),
      };
    }

    case "budget": {
      const now = salaryOf(p, "now").apitMonthly;
      const then = salaryOf(p, "2027").apitMonthly;
      const saved = now - then;
      const free = segs(["keep", b.grossMonthly, w.income]);
      return {
        title: saved > 0.5 ? d.budget.title(n(saved)) : d.budget.none,
        note: d.budget.note,
        legend: now > 0.5 ? legend(["tax", w.tax], ["keep", d.budget.back, saved]) : legend(["keep", w.taxFree]),
        rupees: now > 0.5,
        scene: (r) =>
          barScene(r, [
            { id: "now", t: "rules:now", label: d.budget.now, cap: n(now), segs: now > 0.5 ? segs(["tax", now, w.tax]) : free },
            { id: "then", t: "rules:2027", label: d.budget.then, cap: n(then), segs: now > 0.5 ? segs(["tax", then, w.tax], ["keep", saved, d.budget.back]) : free },
          ]),
      };
    }

    case "still": {
      const list = standStill(p, costsOf(t, b.netMonthly), t.plan, t.longPrices);
      const { years } = t.plan;
      const v = d.still;
      const label = (k: number) => (today ? String(today.getFullYear() + k) : `+${k}`);
      const out = outgrown(list);
      const start = list[0].buys;
      return {
        title: out === 0 ? v.now : out !== null ? v.out(label(out)) : v.less(pct(1 - list[years].buys / start, 0), years),
        note: v.note(pct(t.longPrices)),
        legend: legend(["cost", v.costs], ["keep", v.left], ["tax", v.missing, list[20].costs - list[20].buys], ["ghost", v.eaten]),
        controls: ["longPrices"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            [0, 5, 10, 15, 20].map((k) => {
              const y = list[k];
              const missing = Math.max(0, y.costs - y.buys);
              return {
                id: String(k),
                t: `still:${k}`,
                label: label(k),
                mine: k === 0,
                cap: formatCompactLKR(Math.round(y.buys)),
                segs: segs(["cost", Math.min(y.costs, y.buys), v.costs], ["tax", missing, v.missing], ["keep", y.buys - y.costs, v.left], ["ghost", start - y.buys - missing, v.eaten]),
              };
            })
          ),
      };
    }

    case "ppp": {
      const place = target(t);
      const rows = basket(place);
      return {
        title: d.ppp.title(d.place[place], n(rows[0].v)),
        note: d.ppp.note,
        legend: legend(["ink", d.place.LK, Math.max(...rows.map((o) => o.v)) - 100], ["tax", d.ppp.dear, Math.max(...rows.map((o) => o.v)) - 100], ["keep", d.ppp.cheap, 100 - Math.min(...rows.map((o) => o.v))]),
        controls: ["place"],
        // A low picture keeps the first few, each still wide enough to touch
        scene: (r) =>
          barScene(
            r,
            rows.slice(0, Math.max(2, Math.floor(r.h / 40))).map((o) => ({
              id: o.id,
              t: `basket:${o.id}`,
              label: o.id === "all" ? d.ppp.all : d.ppp.parts[o.id],
              cap: n(o.v),
              segs: o.v > 100 ? segs(["ink", 100, d.place.LK], ["tax", o.v - 100, d.ppp.dear]) : segs(["keep", o.v, d.ppp.cheap], ["ghost", 100 - o.v, d.place.LK]),
            }))
          ),
      };
    }

    case "need": {
      const place = target(t);
      const o = needsOf(place, p, b, t);
      const v = d.need;
      const rows = needRows(place, p, b, t);
      const pay = expected(place, p, t);
      const { years } = t.plan;
      const own = !!t.offer && place === t.place;
      const works = d.plan.works[workOf(p, t)];
      return {
        title: o.gross ? v.title(d.place[place], localMoney(place, o.ask)) : v.after(d.place[place], localMoney(place, o.ask)),
        note: pay === null ? v.simple : pay >= o.ask ? (own ? v.offerYes(years) : v.yes(works, years)) : own ? v.offerNo(years) : v.no(works, years),
        legend: legend(["ink", v.needs], ...rows.filter((k) => k.id === "usual").map((k): [DotKind, string] => [k.kind, k.kind === "keep" ? v.enough : v.few]), ["other", v.pays, o.lowest ?? o.average ?? 0]),
        controls: pay === null ? ["place"] : ["place", "work", "offer"],
        scene: (r) => {
          const fit = Math.max(2, Math.floor(r.h / 40));
          // The most telling ones stay when there is little room
          const telling: NeedId[] = ["usual", o.beat !== null && o.beat > o.cover ? "beat" : "cover", "average", "lowest", "same", "cover"];
          const shown = telling.filter((k) => rows.some((q) => q.id === k)).slice(0, fit);
          return barScene(r, rows.filter((k) => shown.includes(k.id)).map((k) => ({ id: k.id, t: `need:${k.id}`, label: needName(k.id, t, place, d), cap: localMoney(place, k.value), segs: [{ kind: k.kind, value: k.value, text: "" }] })));
        },
      };
    }

    case "choose": {
      const place = d.place[offerPlace(t)];
      const { ways, match } = waysOf(p, b, t);
      const { years } = t.plan;
      const v = d.choose;
      const end = CHOICES.map((k) => ({ id: k, l: ways[k][years] }));
      const wins = standing(ways.away[years]) > standing(ways.stay[years]);
      const near = match !== null && match <= t.hike;
      return {
        title: !wins ? v.stay(place, years) : match === null ? v.only(place) : near ? v.jump(place, pct(match, 0)) : v.go(place, pct(match, 0)),
        note: !wins ? v.notes.stay : near ? v.notes.jump : v.notes.go,
        legend: legend(["keep", d.plan.cash], ["epf", d.plan.pot], ["tax", d.plan.begin.missing, Math.max(...end.map((o) => o.l.short))]),
        controls: ["place", "ahead", "hike"],
        rupees: true,
        scene: (r) =>
          barScene(
            r,
            end.map(({ id: k, l }) => ({
              id: k,
              t: `way:${k}`,
              label: wayName(k, t, d),
              cap: lifeCap(l, d),
              segs: l.short ? segs(["tax", missingIn(l, years), d.plan.begin.missing]) : segs(["keep", l.cash, d.plan.cash], ["epf", l.pot, d.plan.pot]),
            }))
          ),
      };
    }

    case "future": {
      const list = projectPlan(p, costsOf(t, b.netMonthly), t.plan, aheadOf(t));
      const { years } = t.plan;
      const v = d.plan;
      const label = (k: number) => (today ? String(today.getFullYear() + k) : `+${k}`);
      return {
        title: planTitle(list, years, today, d),
        note: v.note,
        legend: legend(["keep", v.cash], ["epf", v.pot], ["ghost", v.lost]),
        controls: ["plan", "years"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            list.slice(0, years + 1).map((y) => {
              const real = realOf(y);
              const cash = Math.max(0, y.cash);
              return {
                id: String(y.year),
                t: `plan:${y.year}`,
                label: label(y.year),
                cap: y.year === years ? formatCompactLKR(Math.round(real.all)) : undefined,
                segs: segs(["keep", Math.max(0, real.cash), v.cash], ["epf", real.pot, v.pot], ["ghost", cash + y.pot - (cash + y.pot) / y.prices, v.lost]),
              };
            }),
            { every: years > 10 ? 5 : years > 5 ? 2 : 1 }
          ),
      };
    }

    case "paths": {
      const { years } = t.plan;
      const v = d.plan;
      const ways = comparePaths(p, costsOf(t, b.netMonthly), t.plan, aheadOf(t), years).map((k) => ({ id: k.id, ...realOf(k.end) }));
      const best = [...ways].sort((x, y) => y.all - x.all)[0];
      const name = { job: d.contract.employee, local: d.contract.local, foreign: d.contract.foreign };
      return {
        title: best.id === "job" ? v.stay(years) : v.leave(name[best.id], rough(best.all - ways[0].all, d), years),
        note: v.waysNote,
        legend: legend(["keep", v.cash], ["epf", v.pot]),
        controls: ["plan", "years"],
        rupees: true,
        scene: (r) => barScene(r, ways.map((k) => ({ id: k.id, t: `path:${k.id}`, label: name[k.id], cap: formatCompactLKR(Math.round(k.all)), segs: segs(["keep", Math.max(0, k.cash), v.cash], ["epf", k.pot, v.pot]) }))),
      };
    }

    case "away": {
      const lives = livesAhead(p, costsOf(t, b.netMonthly), t);
      const v = d.plan;
      const { years } = t.plan;
      return {
        title: lives[0].short ? v.none : lives[0].id === "LK" ? v.home(years) : v.away(d.place[lives[0].id], years),
        note: awayNote(p, t, d),
        legend: legend(["keep", v.cash], ["epf", v.fund]),
        controls: ["ahead", "lifeGroup", "work", "skill"],
        rupees: true,
        // Those that do not work out stay on the list, so nobody has to wonder where they went
        scene: (r) => rankScene(r, lives.map((l) => ({ id: l.id, name: d.place[l.id], cap: lifeCap(l, d), segs: l.short ? [] : segs(["keep", l.cash, v.cash], ["epf", l.pot, v.fund]) })), "LK", Math.max(60, 14 + Math.max(...lives.map((l) => textWidth(lifeCap(l, d))))), 99, true),
      };
    }

    case "pot": {
      const points = projectHorizon(p, {
        raise: t.raise, inflation: t.longPrices, switchYear: null, switchBump: 0, epfReturn: EPF_RETURN, livingCosts: 0, years: POT_YEARS,
      });
      const end = points[POT_YEARS];
      return {
        title: d.pot.title(POT_YEARS, rough(end.pot, d)),
        note: d.pot.note(rough(end.pot / Math.pow(1 + t.longPrices, POT_YEARS), d), pct(EPF_RETURN)),
        legend: legend(["epf", d.pot.paid], ["keep", d.pot.interest]),
        controls: ["raise"],
        rupees: true,
        scene: (r) =>
          columnScene(
            r,
            points.slice(1).map((q) => ({
              id: String(q.year),
              t: `pot:${q.year}`,
              label: d.pot.years(q.year),
              cap: q.year === POT_YEARS ? rough(q.pot, d) : undefined,
              segs: segs(["epf", q.paidIn, d.pot.paid], ["keep", q.pot - q.paidIn, d.pot.interest]),
            })),
            { every: r.w < 320 ? 10 : 5, from: 1 }
          ),
      };
    }

    case "living": {
      const day = t.living * 30;
      const left = b.netMonthly * (1 - t.living);
      return {
        title: t.living > 1.001 ? d.living.out(Math.max(1, Math.floor(30 / t.living))) : d.living.title(Math.max(1, Math.round(day))),
        note: left < -1 ? d.living.short(n(-left)) : d.living.left(n(left), rough(left * 12, d)),
        legend: legend(["ink", d.living.living], ["keep", d.living.save, left]),
        controls: ["living"],
        scene: (r) => monthScene(r, day),
      };
    }

    case "crowd": {
      const by = t.measure;
      const list = inOrder(by, b);
      const place = list.findIndex((o) => o.id === "LK") + 1;
      const mine = measure("LK", by, b)!;
      const kinds = Object.fromEntries(list.map((o) => [o.id, o.id === "LK" ? "ink" : VERDICT[against(o.v, mine, by)]]));
      const [more, less] = d.world.than[by];
      const faces = (r: Rect) => packFaces(r, list.map((o) => o.id), "LK");
      return {
        title: d.crowd[by](place, list.length),
        note: d.crowd.note,
        legend: legend(["keep", more], ["tax", less], ["other", d.world.same]),
        controls: ["measure"],
        faces,
        scene: (r) => crowdScene(r, faces(r), kinds, "LK", `${d.place.LK}, ${d.crowd.spot(place, list.length)}`),
      };
    }

    case "groups": {
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const rows = (t.sort === "regions" ? REGION_IDS : PEER_IDS).flatMap((g) => {
        const list = members(g).map((c) => measure(c, by, b)).filter((v) => v !== null);
        // One country is not a group
        return list.length > 1 ? [{ id: g as string, group: g as GroupId, name: d.world.groups[g], v: median(list) }] : [];
      });
      const beaten = rows.filter((r) => against(r.v, mine, by) < 0).length;
      const sorted = [...rows, { id: "LK", group: undefined, name: d.place.LK, v: mine }].sort((x, y) => (lowWins(by) ? x.v - y.v : y.v - x.v));
      return {
        title: d.clusters[by](beaten, rows.length),
        note: d.clusters.note,
        legend: legend(["keep", d.world.than[by][0]], ["tax", d.world.than[by][1]]),
        controls: ["measure", "sort"],
        scene: (r) =>
          rankScene(
            r,
            sorted.map((o) => ({
              id: o.id, group: o.group, name: o.name, cap: written(o.v, by),
              segs: [{ kind: o.group ? VERDICT[against(o.v, mine, by)] : "ink", value: Math.max(0, o.v), text: d.world.measures[by] }],
            })),
            "LK",
            56,
            99,
            true
          ),
      };
    }

    case "members": {
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const rows = members(t.group).flatMap((c) => {
        const v = measure(c, by, b);
        return v === null ? [] : [{ id: c, v }];
      });
      const better = rows.filter((r) => against(r.v, mine, by) > 0).length;
      const sorted = [...rows, { id: "LK" as PlaceId, v: mine }].sort((x, y) => (lowWins(by) ? x.v - y.v : y.v - x.v));
      const about = t.group in d.world.about ? d.world.about[t.group as keyof typeof d.world.about] : null;
      return {
        title: `${d.world.groups[t.group]}: ${d.globe[by](better, rows.length)}`,
        note: about ? `${about}. ${d.globe.notes[by]}` : d.globe.notes[by],
        legend: legend(["keep", d.world.than[by][0]], ["tax", d.world.than[by][1]]),
        controls: ["measure", "group"],
        scene: (r) =>
          rankScene(
            r,
            sorted.map((o) => ({
              id: o.id, name: d.place[o.id], cap: written(o.v, by),
              segs: [{ kind: o.id === "LK" ? "ink" : VERDICT[against(o.v, mine, by)], value: Math.max(0, o.v), text: d.world.measures[by] }],
            })),
            "LK",
            56,
            99,
            true
          ),
      };
    }

    case "taxes": {
      const mine = home(b);
      const moved = TAXED.map((c) => outcome(c, samePay(c, b.grossMonthly)));
      const beaten = moved.filter((o) => o.share < mine.share).length;
      const shown = taxedMembers(taxGroup(t));
      const rows = [mine, ...moved.filter((o) => shown.includes(o.id as CountryId))].sort((x, y) => y.share - x.share);
      return {
        title: beaten ? d.taxes.title(beaten, TAXED.length) : d.taxes.none(TAXED.length),
        note: d.taxes.note,
        legend: legend(["keep", w.keep], ["tax", w.tax], ["epf", d.world.social]),
        controls: ["taxGroup"],
        scene: (r) =>
          rankScene(
            r,
            rows.map((o) => {
              const all = o.keep + o.tax + o.social;
              const part = (kind: DotKind, v: number, text: string): Seg => ({ kind, text, value: v / all });
              return {
                id: o.id, name: d.place[o.id], cap: pct(o.share, 0),
                segs: [part("keep", o.keep, w.keep), part("tax", o.tax, w.tax), part("epf", o.social, d.world.social)],
              };
            }),
            "LK",
            48
          ),
      };
    }

    case "prices": {
      const cols = priceTrail(t.place);
      const from = cols[0].year;
      const now = today?.getFullYear() ?? cols[cols.length - 1].year;
      const current = cols.find((c) => c.year === now) ?? cols[cols.length - 1];
      return {
        title: d.prices.title(d.place[t.place], from, n(current.cost)),
        note: d.prices.note,
        legend: cols.some((c) => c.forecast) ? legend(["tax", d.prices.past], ["ghost", d.prices.ahead]) : undefined,
        controls: ["place"],
        scene: (r) =>
          columnScene(
            r,
            cols.map((c) => ({
              id: String(c.year),
              t: `price:${t.place}:${c.year}`,
              label: r.w < 480 ? `'${String(c.year).slice(2)}` : String(c.year),
              mine: c === current,
              cap: c.year === from ? undefined : pct(c.rate / 100, r.w < 480 ? 0 : 1),
              segs: [{ kind: c.forecast ? "ghost" : "tax", value: c.cost, text: "" }],
            }))
          ),
      };
    }

    case "year": {
      const y = computeYear(p);
      const treads = y.blocks.map((k) => ({ t: `source:${k.source}`, amount: k.amount, rate: k.rate, name: d.source[k.source] }));
      const due = Math.round(y.balance);
      return {
        title: due > 0 ? d.year.due(n(due)) : due < 0 ? d.year.back(n(-due)) : d.year.settled,
        note: d.year.note(n(y.totalTax), n(y.withheld)),
        legend: legend(["tax", w.tax, y.totalTax], ["keep", w.notTax]),
        controls: ["extras"],
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: w.income }], d, { names: true }),
      };
    }

    case "moves": {
      const m = d.moves;
      const moves = findMoves(p, t.inflation);
      const raise = moves.find(isRaise);
      const more = raise ? pct(breakEvenRaise(p, t.inflation)) : "";
      const now = b.netMonthly;
      const later = now / (1 + t.inflation);
      const bars = [
        { id: "today", t: `move:${raise?.id}`, label: m.today, cap: m.buys(n(now)), segs: segs(["keep", now, w.keep]) },
        { id: "same", t: `move:${raise?.id}`, label: m.same, cap: m.lost(n(roundTo3(now - later))), segs: segs(["keep", later, w.keep], ["tax", now - later, w.tax]) },
        { id: "more", t: `move:${raise?.id}`, label: m.more(more), cap: m.buys(n(now)), segs: segs(["keep", now, w.keep]) },
      ];
      const wide = (r: Rect) => r.w >= 720;
      // Side by side, both start at the same height
      const beside = (r: Rect) => ({ y: r.y + Math.max(0, (r.h - 480) / 2), h: Math.min(r.h, 480) });
      const barsTall = (r: Rect) => (r.h < 230 ? 0 : Math.min(230, Math.max(150, r.h * 0.4)));
      const under = (r: Rect) => barsTall(r) && barsTall(r) + 14;
      const rest = moves.filter((k) => !isRaise(k));
      return {
        title: !raise ? m.none : t.inflation < 0.0005 ? m.flat : m.title(pct(t.inflation), more),
        note: raise ? m.note : undefined,
        controls: ["inflation"],
        moves: rest,
        steps: (r) => (wide(r) ? { ...beside(r), x: r.x + r.w * 0.54, w: r.w * 0.46 } : { ...r, y: r.y + under(r), h: r.h - under(r) }),
        scene: (r) => {
          const box = wide(r) ? { ...beside(r), x: r.x, w: r.w * 0.48 } : { ...r, h: barsTall(r) };
          return box.h && raise ? barScene(box, bars) : { dots: [], labels: [], shapes: [], hot: [] };
        },
      };
    }

    case "dates": {
      const files = computeYear(p).needsReturn;
      const dates = today ? upcomingDates(today, files, d) : [];
      const next = dates[0];
      const what = next?.text.replace(" ", "\u00a0");
      return {
        title: !next ? d.dates.empty : next.days === 0 ? d.dates.today(what) : d.dates.title(what, next.days),
        note: files ? d.dates.files : d.dates.simple,
        controls: ["share"],
        scene: (r) => wheelScene(r, dates),
      };
    }
  }
}

export const EXTRA_FIELDS: Array<{ key: keyof Extras; employeeOnly?: boolean }> = [
  { key: "bonus", employeeOnly: true },
  { key: "rentMonthly" },
  { key: "interest" },
  { key: "local" },
  { key: "foreign", employeeOnly: true },
  { key: "dividends" },
  { key: "gain" },
  { key: "solar" },
  { key: "donation" },
];
