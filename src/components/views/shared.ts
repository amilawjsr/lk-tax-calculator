import { exampleCosts, sumCosts, vatOf, type Cost } from "@/lib/costs";
import { formatCompactLKR, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import type { MoveKind } from "@/lib/border";
import type { Facts } from "@/lib/filing";
import { DEFAULT_PLAN, OUTLOOKS, asLife, byLife, liveAbroad, projectPlan, realOf, runsOut, strayed, type Ahead, type Life, type Outlook, type Plan, type PlanYear } from "@/lib/future";
import type { Dict } from "@/lib/i18n";
import type { Move } from "@/lib/moves";
import { needsThere, waysAhead, type ChoiceId, type Needs } from "@/lib/moving";
import { salaryOf, type Extras, type Profile } from "@/lib/profile";
import { ITEMS, type ItemId } from "@/lib/spending";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { WORKDAYS } from "@/lib/truths";
import { PEER_IDS, REGION_IDS, WORLD, against, costsAbroad, guessWork, hiddenShare, home, incomeOf, keptShare, known, lowWins, measure, outcome, priceYears, priced, pricesAhead, pricesNow, samePay, taxed, taxedMembers, typicalPay, usState, type CountryId, type GroupId, type Measure, type Part, type PlaceId, type UsStateId, type Work } from "@/lib/world";
import type { DotKind, Face, Flow, Month, Rect, Scene, Seg, Tile } from "../stage/scenes";

export type StageId = keyof Dict["stage"];

/** The views, sorted into the rooms. The first of each is where its door leads. The first room is the story: where you are heading, and what to do. */
export const ROOMS = {
  future: ["still", "future", "ppp", "need", "away", "choose", "border"],
  pay: ["payday", "ladder", "raise", "contract", "paths", "year"],
  tax: ["bands", "days", "budget"],
  savings: ["pot", "leave", "fund"],
  spending: ["living", "shop", "import", "total"],
  hidden: ["next", "laws", "creep", "couple", "work"],
  world: ["versus", "taxes", "globe", "crowd", "groups", "members", "prices"],
  fair: ["verdict", "state"],
  act: ["moves", "file", "dates"],
} satisfies Record<string, StageId[]>;
export type RoomId = keyof typeof ROOMS;
export const STORY: StageId[] = ["still", "future", "ppp", "need", "away", "choose"];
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
  /** Which of the three futures is on show */
  outlook: Outlook;
  /** Full years in the job, for gratuity */
  worked: number;
  /** What was said about filing, where it differs from the numbers typed in */
  facts: Facts;
  /** The way of working abroad */
  moving: MoveKind;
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
  outlook: "mid",
  worked: 3,
  facts: {},
  moving: "contract",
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
  controls?: Array<"mode" | "inflation" | "longPrices" | "group" | "taxGroup" | "lifeGroup" | "work" | "skill" | "ahead" | "measure" | "sort" | "rival" | "hike" | "place" | "offer" | "raise" | "living" | "extras" | "share" | "bill" | "item" | "itemPrice" | "itemSize" | "side" | "taxRival" | "costs" | "plan" | "years" | "report" | "beside" | "outlook" | "worked" | "moving">;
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
  /** Cards that stand where `steps` says, some of them switches */
  board?: BoardPart[];
}

export interface BoardPart {
  title?: string;
  cards: Array<{ id: string; title: string; text?: string; on?: boolean; patch?: Partial<Tuning>; flag?: PlaceId }>;
}

export const EPF_RETURN = 0.09;
export const POT_YEARS = 20;

export const aheadOf = (t: Tuning): Ahead => ({ raise: t.raise, inflation: t.longPrices, epfReturn: EPF_RETURN });

/** The plan in a bad, an expected and a good run */
export const futures = (p: Profile, costs: Cost[], t: Tuning) =>
  Object.fromEntries(OUTLOOKS.map((o) => [o, projectPlan(p, costs, t.plan, strayed(aheadOf(t), o))])) as Record<Outlook, PlanYear[]>;
/** Where the plan leads, from the bad run to the good one */
export function rangeTitle(all: Record<Outlook, PlanYear[]>, years: number, today: Date | null, d: Dict): string {
  const at = (o: Outlook) => (runsOut(all[o].slice(0, years + 1)) === null ? realOf(all[o][years]).all : null);
  const [bad, good] = [at("bad"), at("good")];
  if (good === null) return planTitle(all.good, years, today, d);
  if (bad === null) return d.range.risky(rough(good, d), years);
  // A loan can weigh less when prices run away, so the ends are put in order
  const [low, high] = [rough(Math.min(bad, good), d), rough(Math.max(bad, good), d)];
  return low === high ? d.plan.have(years, high) : d.range.title(years, low, high);
}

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
export const about = (v: number) => (v >= 999_500 ? `${Number((v / 1e6).toPrecision(2))}M` : `${Number((v / 1e3).toPrecision(2))}k`);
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
const JOB_ONLY: StageId[] = ["next", "laws", "fund", "leave"];

export function stageIds(p: Profile, salary: SalaryBreakdown): StageId[] {
  return ["home" as StageId, ...ROOM_IDS.flatMap((r) => ROOMS[r] as StageId[])].filter(
    (id) => (id !== "pot" || (p.mode === "employee" && salary.totalRetirementSavingsMonthly > 0)) && (p.mode === "employee" || !JOB_ONLY.includes(id))
  );
}

/** Drops legend entries whose amount is nothing. */
export function legend(...list: Array<[DotKind, string, number?]>) {
  return list.filter(([, , v]) => v === undefined || v > 0.5).map(([kind, text]) => ({ kind, text }));
}

export function segs(...list: Array<[DotKind, number, string]>): Seg[] {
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
export const beside = (mine: number, theirs: number, near: number) => (Math.abs(mine - theirs) <= near ? "same" : mine < theirs ? "less" : "more");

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
export const segs2 = (...list: Array<[DotKind, number, string]>): Seg[] => list.filter(([, v]) => v > 0.05).map(([kind, value, text]) => ({ kind, value, text }));

/** A share with one decimal only where it is small */
export const tenth = (v: number) => (v > 0.05 && v < 9.95 ? v.toFixed(1).replace(".0", "") : v.toFixed(0));
/** Days of work, or years of it once there are many */
export const workTime = (days: number, d: Dict) => (days >= WORKDAYS ? d.truths.work.years((days / WORKDAYS).toFixed(1).replace(".0", "")) : d.truths.work.days(days < 9.95 ? days.toFixed(1).replace(".0", "") : n(days)));
export const segs3 = (...list: Array<[DotKind, number]>): Seg[] => list.filter(([, v]) => v > 0).map(([kind, value]) => ({ kind, value, text: "" }));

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

/** Everything a view may draw on */
export interface ViewInput {
  p: Profile;
  b: SalaryBreakdown;
  t: Tuning;
  today: Date | null;
  d: Dict;
}
