import { whoTaxes } from "@/lib/border";
import { mustFile } from "@/lib/filing";
import { gratuity } from "@/lib/leaving";
import { formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { upcomingDates } from "@/lib/dates";
import { LOANS } from "@/lib/costs";
import { comparePaths, HORIZONS, liveAbroad, PRICED, projectPlan, realOf, standStill, strayed, startAbroad, whereItWent, type Life } from "@/lib/future";
import { CITIZENS_ONLY, hasOwnFund, livesHere, PENSION_YEARS, standing, type ChoiceId } from "@/lib/moving";
import type { Dict } from "@/lib/i18n";
import { findMoves, isRaise, raiseImpact, type MoveId } from "@/lib/moves";
import { compareContracts, computeYear, grossOf, projectHorizon, salaryOf, scaleProfile, withGross, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { creep, fundWorth, nextHundred, oneOrTwo, underLaws, workFor } from "@/lib/truths";
import { CHARGES, insidePrice, ITEMS, landed, REVENUE, VAT, type ChargeId, type RevenueId } from "@/lib/spending";
import {
  against,
  atTheBank,
  country,
  known,
  measure,
  median,
  members,
  outcome,
  priced,
  costThere,
  feelsLike,
  samePay,
  taxed,
  MEASURES,
  shopTax,
  US_STATE_IDS,
  stateKeeps,
  usState,
  WORLD,
  type GroupId,
  type Measure,
  type PlaceId,
} from "@/lib/world";
import {
  aheadOf,
  costsOf,
  basket,
  costName,
  lifeCap,
  awayNote,
  localMoney,
  needName,
  needRows,
  needsOf,
  target,
  wayName,
  waysOf,
  EPF_RETURN,
  inOrder,
  offerOf,
  offerPlace,
  placeTitle,
  POT_YEARS,
  priceTrail,
  questions,
  rival,
  rough,
  taxGroups,
  dealOf,
  dealOrder,
  priceOf,
  sizeOf,
  VERDICT,
  wholeTax,
  written,
  type StageId,
  type Tuning,
  roundTo3,
  tenth,
  workTime,
} from "./stages";
import type { DotKind } from "./stage/scenes";

/** One line in a detail card: a bar when `size` is set, and a way deeper when `t` is. */
export interface DetailRow {
  text: string;
  show: string;
  kind?: DotKind;
  /** Bar length, compared with the other rows of its section */
  size?: number;
  t?: string;
  flag?: PlaceId;
}

export interface Detail {
  title: string;
  kind?: DotKind;
  flag?: PlaceId;
  figure: string;
  /** What the figure counts */
  unit?: string;
  text: string;
  sections: Array<{ title: string; note?: string; rows: DetailRow[] }>;
  /** Stages that carry on from here */
  links: Array<{ to: StageId; patch?: Partial<Tuning> }>;
  /** Puts this pay on the dock */
  use?: Profile;
}

/** A life at the end of so many years, as one bar */
const lifeRow = (o: Life, text: string, d: Dict): DetailRow => ({ kind: o.short ? "tax" : "keep", text, size: o.short ? 0 : o.cash + o.pot, show: o.short ? lifeCap(o, d) : rough(o.cash + o.pot, d) });
/** What a unit of its money is worth in rupees at the bank */
const bankRate = (id: PlaceId) => atTheBank(id, 1) * 12;
/** Costs that stay in Sri Lanka when you leave */
const HERE: string[] = ["family", "saving", ...LOANS];

/** Pensions and help without work in one country. Leaves out what no official source says */
function oldAge(c: PlaceId, d: Dict): Detail["sections"][number] {
  const v = d.old;
  const { pension, jobless, keeps, age } = WORLD.countries[c].old ?? {};
  const years = PENSION_YEARS[c];
  const of100 = (x: number, text: string, kind: DotKind): DetailRow => ({ kind, text, size: x, show: v.of100(x > 0 && x < 1 ? "<1" : x.toFixed(0)) });
  const notes = [c === "LK" && v.here, CITIZENS_ONLY.includes(c) && v.citizens, c === "SG" && v.residents, hasOwnFund(c) && v.own, keeps !== undefined && v.keepsNote];
  const rows: DetailRow[] = [
    ...(pension === undefined ? [] : [of100(pension, v.pension, "epf")]),
    ...(jobless === undefined ? [] : [of100(jobless, v.jobless, "keep")]),
    ...(keeps === undefined ? [] : [of100(keeps, v.keeps, "ink")]),
    ...(age === undefined ? [] : [{ text: v.age, show: String(age) }]),
    ...(years === undefined ? [] : [{ text: v.years, show: String(years) }]),
  ];
  return { title: v.title, note: rows.length ? notes.filter(Boolean).join(" ") || undefined : d.world.unknown, rows };
}

const DAYS = 365;
const HOURS = 52 * 40;

/** Everything a tapped part of a picture has to say. `topic` is a name such as `money:tax` or `country:VN`. */
export function detailOf(topic: string, stage: StageId, p: Profile, b: SalaryBreakdown, t: Tuning, today: Date | null, d: Dict): Detail | null {
  const [what, id, extra] = topic.split(":");
  const w = d.word;
  const l = d.look;
  const row = (kind: DotKind, v: number, text: string, t?: string): DetailRow => ({ kind, size: Math.max(0, v), text, show: n(v), t: t === topic ? undefined : t });
  /** Leaves out parts that come to nothing */
  const rows = (...list: DetailRow[]) => list.filter((r) => (r.size ?? 1) > 0.5);
  const spans = (v: number, kind: DotKind) => ({
    title: l.adds,
    rows: [
      { kind, text: l.hour, show: n((v * 12) / HOURS) },
      { kind, text: l.day, show: n((v * 12) / DAYS) },
      { kind, text: l.year, show: n(v * 12) },
    ],
  });
  const payRows = (s: SalaryBreakdown, deep = false) =>
    rows(
      row("keep", s.netMonthly, w.keep, deep ? "money:keep" : undefined),
      row("tax", s.apitMonthly, w.tax, deep ? "money:tax" : undefined),
      row("epf", s.employeeEpfMonthly, w.epf, deep ? "money:epf" : undefined),
      row("other", s.otherDeductionsMonthly, w.other, deep ? "money:other" : undefined)
    );
  const bandName = (rate: number) => (rate ? d.band(pct(rate, 0)) : w.taxFree);
  const bandRows = (s: SalaryBreakdown, deep = false): DetailRow[] =>
    s.slabs
      .filter((k) => k.monthlyTaxableInSlab > 0.5)
      .map((k) => ({ ...row("tax", k.monthlyTax, bandName(k.rate), deep ? `band:${k.index}` : undefined) }));
  const savings = rows(
    row("epf", b.employeeEpfMonthly, l.fromYou),
    row("boss", b.employerEpfMonthly, l.fromCompanyEpf),
    row("boss", b.employerEtfMonthly, l.fromCompanyEtf)
  );
  const flagRow = (c: PlaceId, by: Measure, kind: DotKind): DetailRow => {
    const v = measure(c, by, b)!;
    return { kind, flag: c, text: d.place[c], show: written(v, by), size: Math.max(0, v), t: `country:${c}` };
  };

  const yearName = (k: number) => (today ? String(today.getFullYear() + k) : `+${k}`);

  switch (what) {
    case "money": {
      const share = (v: number) => pct(v / b.grossMonthly, 0);
      if (id === "gross")
        return {
          title: l.gross, kind: "ink", figure: n(b.grossMonthly), unit: l.month, text: l.grossText,
          sections: [{ title: l.goes, rows: payRows(b, true) }, spans(b.grossMonthly, "ink")],
          links: [{ to: "bands" }, { to: "ladder" }, { to: "raise" }],
        };
      if (id === "tax")
        return {
          title: w.tax, kind: "tax", figure: n(b.apitMonthly), unit: l.month,
          text: b.apitMonthly > 0.5 ? l.taxText(share(b.apitMonthly)) : d.bands.free.replaceAll("*", ""),
          sections: [{ title: l.steps, rows: bandRows(b, true) }, spans(b.apitMonthly, "tax")],
          links: [{ to: "bands" }, { to: "budget" }, { to: "moves" }, { to: "taxes" }],
        };
      if (id === "epf" || id === "boss")
        return {
          title: id === "epf" ? w.epf : l.boss, kind: id, unit: l.month,
          figure: n(id === "epf" ? b.employeeEpfMonthly : b.totalEmployerContributionsMonthly),
          text: id === "epf" ? l.epfText : l.bossText,
          sections: [{ title: l.saved(n(b.totalRetirementSavingsMonthly)), rows: savings }, spans(b.totalRetirementSavingsMonthly, "epf")],
          links: [...(b.totalRetirementSavingsMonthly > 0 && p.mode === "employee" ? [{ to: "pot" as const }] : []), { to: "contract" }, { to: "still" }],
        };
      if (id === "other")
        return {
          title: w.deductions, kind: "other", figure: n(b.otherDeductionsMonthly), unit: l.month, text: l.otherText,
          sections: [spans(b.otherDeductionsMonthly, "other")], links: [{ to: "payday" }, { to: "living" }],
        };
      return {
        title: w.keep, kind: "keep", figure: n(b.netMonthly), unit: l.month, text: l.keepText(share(b.netMonthly)),
        sections: [{ title: l.goes, rows: payRows(b, true) }, spans(b.netMonthly, "keep")],
        links: [{ to: "total" }, { to: "living" }, { to: "still" }, { to: "ppp" }],
      };
    }

    case "band": {
      const s = b.slabs.find((k) => k.index === Number(id) && k.monthlyTaxableInSlab > 0.5);
      if (!s) return null;
      const amount = s.monthlyTaxableInSlab;
      return {
        title: bandName(s.rate), kind: s.rate ? "tax" : "keep", figure: n(s.monthlyTax), unit: l.taxMonth,
        text: s.rate ? l.bandText(n(amount), pct(s.rate, 0)) : l.bandFree(n(amount)),
        sections: [
          { title: l.part, rows: rows(row("tax", s.monthlyTax, w.tax), row("keep", amount - s.monthlyTax, w.notTax)) },
          { title: l.steps, rows: bandRows(b, true).filter((r) => r.t !== topic) },
        ],
        links: [{ to: "raise" }, { to: "budget" }, { to: "ladder" }],
      };
    }

    case "salary": {
      const s = salaryOf(scaleProfile(p, Number(id)));
      return {
        title: l.pay(n(s.grossMonthly)), kind: "keep", figure: n(s.netMonthly), unit: l.month,
        text: l.salaryText(pct(s.takeHomeRatio, 0), pct(s.effectiveTaxRate, 0)),
        sections: [
          { title: l.goes, rows: payRows(s) },
          { title: l.steps, rows: bandRows(s) },
          ...(id === "1" ? [] : [{ title: l.inHand, rows: [row("ink", b.netMonthly, l.now, "money:keep"), row("keep", s.netMonthly, l.atThis)] }]),
        ],
        links: [{ to: "raise" }, { to: "still" }, { to: "need" }],
        use: id === "1" ? undefined : withGross(p, Math.round(grossOf(p) * Number(id))),
      };
    }

    case "raise": {
      const up = raiseImpact(p, Number(id) / 100);
      const lost = b.netMonthly * t.inflation;
      return {
        title: l.raise(`${id}%`), kind: up.net > lost ? "keep" : "tax", figure: `+${n(up.net)}`, unit: l.month,
        text: up.net > lost ? l.raiseGain(n(up.net - lost)) : l.raiseLoss(n(lost - up.net)),
        sections: [
          { title: l.raiseGoes(n(up.gross)), rows: rows(row("tax", up.tax, w.tax), row("epf", up.epf, w.epf), row("ghost", Math.min(lost, up.net), d.raise.lost), row("keep", up.net - lost, d.raise.gain)) },
          { title: l.inHand, rows: [row("ink", up.before.netMonthly, l.now, "money:keep"), row("keep", up.after.netMonthly, l.after)] },
        ],
        links: [{ to: "still" }, { to: "moves" }, { to: "ladder" }],
        use: withGross(p, Math.round(grossOf(p) * (1 + Number(id) / 100))),
      };
    }

    case "deal": {
      const all = compareContracts(p.mode === "employee" ? b.totalCtcMonthly : b.grossMonthly, p.year);
      const o = all.find((k) => k.id === id);
      if (!o) return null;
      return {
        title: d.contract[o.id], kind: "keep", figure: n(o.inHand), unit: l.month, text: l.deal[o.id],
        sections: [
          { title: l.goes, rows: rows(row("keep", o.inHand, d.contract.hand), row("epf", o.savings, d.contract.savings), row("tax", o.tax, w.tax)) },
          { title: l.inHand, rows: all.map((k) => row(k.id === id ? "keep" : "other", k.inHand, d.contract[k.id], k.id === id ? undefined : `deal:${k.id}`)) },
        ],
        links: [{ to: "year" }, { to: "moves" }, { to: "pot" }],
      };
    }

    case "rules": {
      const s = salaryOf(p, id === "now" ? "now" : "2027");
      const free = s.regime.annualRelief / 12;
      return {
        title: id === "now" ? d.ui.rulesNow : d.ui.rules2027, kind: "tax", figure: n(s.apitMonthly), unit: l.taxMonth, text: l.rulesText(n(free)),
        sections: [
          { title: l.steps, rows: bandRows(s) },
          { title: d.ui.rules, rows: s.regime.slabs.map((k) => ({ kind: (k.rate ? "tax" : "keep") as DotKind, text: k.annualWidth ? l.nextPart(n(k.annualWidth / 12)) : l.above, show: pct(k.rate, 0) })) },
        ],
        links: [{ to: "still" }, { to: "moves" }, { to: "bands" }],
      };
    }

    case "pot": {
      const year = Number(id);
      const q = projectHorizon(p, { raise: t.raise, inflation: t.longPrices, switchYear: null, switchBump: 0, epfReturn: EPF_RETURN, livingCosts: 0, years: POT_YEARS })[year];
      if (!q) return null;
      return {
        title: d.pot.years(year), kind: "epf", figure: rough(q.pot, d), text: l.potText(rough(q.pot / Math.pow(1 + t.longPrices, year), d)),
        sections: [{ title: l.madeOf, rows: [{ ...row("epf", q.paidIn, d.pot.paid), show: rough(q.paidIn, d) }, { ...row("keep", q.pot - q.paidIn, d.pot.interest), show: rough(q.pot - q.paidIn, d) }] }],
        links: [{ to: "leave" }, { to: "contract" }, { to: "still" }],
      };
    }

    case "gratuity": {
      const v = d.leaving;
      const g = gratuity(p, Number(id));
      if (!g.years) return null;
      return {
        title: v.years(g.years), kind: g.due ? "keep" : "other", figure: rough(g.due ? g.kept : 0, d), text: g.due ? v.sum(n(g.base), g.years) : v.early,
        sections: [
          { title: l.madeOf, rows: rows(row("keep", g.kept, v.kept), row("tax", g.tax, w.tax)) },
          { title: v.also, note: v.alsoText, rows: [] },
          { title: v.who, note: v.whoText, rows: [] },
          { title: v.taxed, note: v.taxedText, rows: [] },
        ],
        links: [{ to: "pot" }, { to: "border" }, { to: "choose" }],
      };
    }

    case "takes": {
      const v = d.border;
      const there = offerPlace(t);
      const o = whoTaxes(t.moving, there, offerOf(p, t), p);
      const tax = id === "LK" ? o.here : o.there;
      const part = (kind: DotKind, x: number, text: string, to?: string): DetailRow => ({ kind, size: x, text, show: v.of100(tenth(x)), t: to === topic ? undefined : to });
      return {
        title: v.takes(d.place[id as PlaceId]), flag: id as PlaceId, figure: tax < 0.05 ? "0" : tenth(tax), unit: d.word.tax, text: v.when[t.moving],
        sections: [{ title: l.goes, rows: [part("tax", o.here, d.place.LK, "takes:LK"), part("tax", o.there, d.place[there], `takes:${there}`), part("keep", o.left, w.notTax)] }],
        links: [{ to: "choose" }, { to: "need" }, { to: "leave" }],
      };
    }

    case "filing": {
      const v = d.filing;
      const { answer, why } = mustFile(p, t.facts);
      return {
        title: d.asks.file, kind: answer === "no" ? "keep" : "tax", figure: d.date(30, d.months[10]), unit: d.dates.return, text: answer === "yes" ? v.because(why.map((f) => v.facts[f][0])) : v.note[answer],
        sections: [v.papers, v.anyway].map(([title, note]) => ({ title, note, rows: [] })),
        links: [{ to: "dates" }, { to: "year" }],
      };
    }

    case "still": {
      const v = d.still;
      const list = standStill(p, costsOf(t, b.netMonthly), t.plan, t.longPrices);
      const y = list[Number(id)];
      if (!y) return null;
      const missing = Math.max(0, y.costs - y.buys);
      return {
        title: yearName(y.year), kind: missing > 1 ? "tax" : "keep", figure: n(y.buys), unit: l.month, text: y.year ? v.text(n(y.net), n(y.buys)) : v.start,
        sections: [
          { title: l.goes, rows: rows(row("cost", Math.min(y.costs, y.buys), v.costs), row("keep", y.buys - y.costs, v.left), row("tax", missing, v.missing), row("ghost", list[0].buys - y.buys - missing, v.eaten)) },
          ...(y.year ? [{ title: v.keepUp, note: v.note(pct(t.longPrices)), rows: [row("ink", b.netMonthly, l.now, "money:keep"), row("keep", b.netMonthly * (1 + t.longPrices) ** y.year, yearName(y.year))] }] : []),
        ],
        links: [{ to: "choose" }, { to: "raise" }, { to: "living" }],
      };
    }

    case "basket": {
      const v = d.ppp;
      const place = target(t);
      const all = basket(place);
      const o = all.find((k) => k.id === id);
      if (!o) return null;
      const name = o.id === "all" ? v.all : v.parts[o.id];
      const whole = all[0].v;
      const costs = costsOf(t, b.netMonthly);
      return {
        title: name, flag: place, kind: o.v > 100 ? "tax" : "keep", figure: n(o.v), unit: "LKR", text: v.text(d.place[place], "100", n(o.v)),
        sections: [
          {
            title: v.how, note: v.howNote,
            rows: [{ kind: "other", text: v.bank, size: 1000 / bankRate(place), show: localMoney(place, 1000 / bankRate(place)) }, { kind: "ink", text: v.need, size: costThere(place, 1000), show: localMoney(place, costThere(place, 1000)) }],
          },
          {
            title: v.mine, note: v.mineNote,
            rows: costs.filter((c) => !HERE.includes(c.kind)).slice(0, 8).map((c): DetailRow => {
              const there = costThere(place, c.value, PRICED[c.kind]) * bankRate(place);
              return { kind: there > c.value ? "tax" : "keep", text: costName(c, d), size: there, show: `${n(c.value)} → ${n(roundTo3(there))}` };
            }),
          },
          { title: d.place[place], rows: all.filter((k) => k !== o).map((k) => ({ kind: (k.v > 100 ? "tax" : "keep") as DotKind, text: k.id === "all" ? v.all : v.parts[k.id], show: n(k.v), size: k.v, t: `basket:${k.id}` })) },
          { title: d.world.country, rows: [{ flag: place, text: d.place[place], show: n(whole), t: `country:${place}` }] },
        ],
        links: [{ to: "need" }, { to: "versus", patch: { place } }, { to: "prices", patch: { place } }],
      };
    }

    case "need": {
      const v = d.need;
      const place = target(t);
      const all = needRows(place, p, b, t);
      const o = all.find((k) => k.id === id);
      if (!o) return null;
      const { gross } = needsOf(place, p, b, t);
      const own = o.id === "usual" && !!t.offer && place === t.place;
      const c = WORLD.countries[place];
      const from = o.id === "lowest" ? c.minYear : o.id === "average" && !taxed(place) ? c.avgYear : undefined;
      const there = taxed(place) ? outcome(place, o.value) : null;
      // In the hand a month: after their tax where we know it. Where not, only what you need is known after tax
      const hand = there ? (o.value * there.share) / 12 : o.kind === "ink" ? o.value / 12 : null;
      const money = (value: number, text: string): DetailRow => ({ text, show: localMoney(place, value) });
      return {
        title: needName(o.id, t, place, d), flag: place, kind: o.kind, figure: localMoney(place, o.value), unit: v.year.toLowerCase(),
        text: `${own ? v.text.offer : v.text[o.id]}${from ? ` ${v.from(from)}` : ""}`,
        sections: [
          { title: l.adds, rows: [money(o.value / 12, v.month), ...(hand === null ? [] : [money(hand, v.hand), { text: v.rupees, show: n(roundTo3(hand * bankRate(place))) }, { text: v.feels, show: n(roundTo3(feelsLike(place, hand * 12))) }])] },
          { title: d.place[place], note: gross ? undefined : v.simple, rows: all.map((k) => ({ kind: k.kind, text: needName(k.id, t, place, d), size: k.value, show: localMoney(place, k.value), t: k === o ? undefined : `need:${k.id}` })) },
          { title: d.world.country, rows: [{ flag: place, text: d.place[place], show: "", t: `country:${place}` }] },
        ],
        links: [{ to: "choose", patch: { place } }, { to: "away" }, { to: "ppp", patch: { place } }],
      };
    }

    case "way": {
      const v = d.choose;
      const way = id as ChoiceId;
      const { ways } = waysOf(p, b, t);
      const mine = ways[way];
      if (!mine) return null;
      const { years } = t.plan;
      const end = mine[years];
      const gap = standing(end) - standing(ways.stay[years]);
      const big = (kind: DotKind, value: number, text: string): DetailRow => ({ kind, size: Math.max(0, value), text, show: rough(value, d) });
      const place = offerPlace(t);
      return {
        title: wayName(way, t, d), flag: way === "away" ? place : undefined, kind: end.short ? "tax" : "keep", figure: end.short ? n(Number(end.short.toPrecision(2))) : rough(end.cash + end.pot, d), unit: end.short ? d.plan.begin.missing : d.plan.after(years),
        text: way === "away" && t.offer && place === t.place ? d.need.text.offer : v.text[way],
        sections: [
          { title: l.madeOf, rows: rows(big("keep", end.cash, d.plan.cash), big("epf", end.pot, d.plan.pot)) },
          { title: v.later, note: v.laterNote, rows: HORIZONS.map((h) => lifeRow(mine[h], d.plan.span(h), d)) },
          // Falling short and saving cannot be set against each other
          ...(way === "stay" || end.short || ways.stay[years].short || Math.abs(gap) < 1000 ? [] : [{ title: gap > 0 ? v.ahead : v.behind, rows: [big(gap > 0 ? "keep" : "tax", Math.abs(gap), d.plan.after(years))] }]),
          ...(way === "away" ? [{ title: v.costs, note: v.costsNote, rows: [{ flag: place, text: d.place[place], show: "", t: `country:${place}` }] }] : []),
        ],
        links: [{ to: way === "away" ? "need" : way === "still" ? "still" : "raise" }, { to: "away" }, { to: "future" }],
      };
    }

    case "plan": {
      const v = d.plan;
      const list = projectPlan(p, costsOf(t, b.netMonthly), t.plan, strayed(aheadOf(t), t.outlook));
      const y = list[Number(id)];
      if (!y) return null;
      const real = realOf(y);
      const big = (kind: DotKind, value: number, text: string): DetailRow => ({ kind, size: Math.max(0, value), text, show: rough(value, d) });
      return {
        title: today ? String(today.getFullYear() + y.year) : `+${y.year}`, kind: real.all < 0 ? "tax" : "keep", figure: (real.all < 0 ? "-" : "") + rough(Math.abs(real.all), d), unit: v.today, text: v.face(rough(Math.max(0, y.cash) + y.pot, d)),
        sections: [
          { title: l.madeOf, rows: rows(big("keep", real.cash, v.cash), big("epf", real.pot, v.pot)) },
          ...(y.year ? [{ title: v.thatYear, rows: rows(big("ink", y.income, v.in), big("tax", y.tax, v.parts.tax), big("epf", y.epf, v.parts.epf), big("other", y.living, v.parts.living), big("vat", y.loans - y.interest, v.parts.loans), big("tax", y.interest, v.parts.interest)) }] : []),
          ...(y.owed > 1 ? [{ title: v.owed, rows: [big("tax", y.owed, v.owed)] }] : []),
        ],
        links: [{ to: "choose" }, { to: "still" }, { to: "paths" }],
      };
    }

    case "path": {
      const v = d.plan;
      const { years } = t.plan;
      const way = comparePaths(p, costsOf(t, b.netMonthly), t.plan, aheadOf(t), years).find((k) => k.id === id);
      if (!way) return null;
      const went = whereItWent(way.list, years);
      const real = realOf(way.end);
      const big = (kind: DotKind, value: number, text: string): DetailRow => ({ kind, size: Math.max(0, value), text, show: rough(value, d) });
      const deal = way.id === "job" ? "employee" : way.id;
      return {
        title: d.contract[deal], kind: real.all < 0 ? "tax" : "keep", figure: (real.all < 0 ? "-" : "") + rough(Math.abs(real.all), d), unit: v.after(years), text: v.way[way.id],
        sections: [
          { title: l.madeOf, rows: rows(big("keep", real.cash, v.cash), big("epf", real.pot, v.pot)) },
          { title: v.goes(years), rows: rows(big("tax", went.tax, v.parts.tax), big("epf", went.epf, v.parts.epf), big("other", went.living, v.parts.living), big("vat", went.loans, v.parts.loans), big("tax", went.interest, v.parts.interest), big("keep", went.kept, v.parts.kept)) },
        ],
        links: [{ to: "contract" }, { to: "future" }, { to: "away" }],
      };
    }

    case "next": {
      const v = d.truths.next;
      const both = nextHundred(b, t.living, t.vatShare);
      const o = id === "all" ? both.all : both.more;
      const part = (kind: DotKind, size: number, text: string): DetailRow => ({ kind, size, text, show: size.toFixed(1) });
      return {
        title: id === "all" ? v.all : v.more, kind: "keep", figure: o.left.toFixed(1), unit: v.left,
        text: id === "all" ? v.allText : v.moreText(pct(b.marginalTaxRate, 0)),
        sections: [{ title: d.total.goes, rows: [part("epf", o.retire, v.retire), part("tax", o.tax, w.tax), part("vat", o.vat, d.total.shop), part("keep", o.left, v.left)].filter((k) => k.size! > 0.05) }],
        links: [{ to: "raise" }, { to: "bands" }, { to: "contract" }],
      };
    }

    case "law": {
      const v = d.truths.laws;
      const list = underLaws(b.taxableMonthly);
      const o = list.find((k) => k.id === id);
      if (!o) return null;
      return {
        title: o.id, kind: "tax", figure: tenth(o.share), unit: v.unit, text: (id === "2027" ? v.plan : "") + v.text(n(roundTo3(o.pay)), n(o.free / 12)),
        sections: [
          { title: l.goes, rows: [row("ink", roundTo3(o.pay), v.pay), row("tax", roundTo3(o.tax), w.tax)] },
          { title: v.every, note: v.source, rows: list.map((k) => ({ kind: (k === o ? "tax" : "other") as DotKind, text: k.id, show: tenth(k.share), size: k.share, t: k === o ? undefined : `law:${k.id}` })) },
        ],
        links: [{ to: "budget" }, { to: "bands" }, { to: "creep" }],
      };
    }

    case "creep": {
      const v = d.truths.creep;
      const list = creep(p, t.longPrices);
      const o = list[Number(id)];
      if (!o) return null;
      return {
        title: today ? String(today.getFullYear() + o.year) : `+${o.year}`, kind: "tax", figure: tenth(o.share), unit: d.truths.laws.unit,
        text: o.year ? v.text(n(o.tax - list[0].tax)) : v.start,
        sections: [{ title: v.buys, rows: [row("ink", list[0].net, l.now), ...(o.year ? [row("keep", o.net, today ? String(today.getFullYear() + o.year) : `+${o.year}`)] : [])] }],
        links: [{ to: "laws" }, { to: "raise" }, { to: "still" }],
      };
    }

    case "fund": {
      const v = d.truths.fund;
      const o = fundWorth().find((k) => String(k.year) === id);
      if (!o) return null;
      return {
        title: String(o.year), kind: "epf", figure: o.buys.toFixed(0), unit: v.buys, text: o.paid ? v.text(o.rupees.toFixed(0), o.buys.toFixed(0)) : v.start,
        sections: [
          { title: String(o.year), note: v.source, rows: o.paid ? [{ kind: "epf", text: v.paid, show: pct(o.paid / 100), size: o.paid }, { kind: "tax", text: v.rise, show: pct(o.rise / 100), size: Math.max(0, o.rise) }] : [] },
        ],
        links: [{ to: "pot" }, { to: "prices", patch: { place: "LK" } }, { to: "still" }],
      };
    }

    case "couple": {
      const v = d.truths.couple;
      const { gross, one, half, more } = oneOrTwo(p);
      const two = id === "two";
      const net = two ? half.netMonthly * 2 : one.netMonthly;
      return {
        title: two ? v.two(n(gross / 2)) : v.one(n(gross)), kind: "keep", figure: n(net), unit: l.month, text: two ? v.twoText : v.oneText,
        sections: [
          { title: l.goes, rows: rows(row("keep", net, w.keep), row("tax", two ? half.apitMonthly * 2 : one.apitMonthly, w.tax), row("epf", two ? half.employeeEpfMonthly * 2 : one.employeeEpfMonthly, w.epf)) },
          ...(more > 0.5 ? [{ ...spans(more, "keep"), title: v.year }] : []),
        ],
        links: [{ to: "bands" }, { to: "ladder" }, { to: "moves" }],
      };
    }

    case "work": {
      const v = d.truths.work;
      const x = landed(t.item, priceOf(t), sizeOf(t), today);
      const o = workFor(b, x.price, x.tax);
      if (!o || !(id in v.parts)) return null;
      const part = id as keyof typeof v.parts;
      const kinds = { price: "ink", taxes: "vat", income: "tax", savings: "epf" } as const;
      return {
        title: v.parts[part], kind: part === "all" ? "ink" : kinds[part], figure: workTime(o[part], d), text: v.about[part],
        sections: [{ title: v.parts.all, rows: (Object.keys(kinds) as Array<keyof typeof kinds>).filter((k) => o[k] > 0.005).map((k) => ({ kind: kinds[k] as DotKind, text: v.parts[k], show: workTime(o[k], d), size: o[k], t: k === part ? undefined : `work:${k}` })) }],
        links: [{ to: "import" }, { to: "total" }, { to: "living" }],
      };
    }

    case "living": {
      const spent = b.netMonthly * t.living;
      const left = Math.max(0, b.netMonthly - spent);
      const mine = id === "saved";
      return {
        title: mine ? d.living.save : d.living.living, kind: mine ? "keep" : "ink", figure: n(mine ? left : spent), unit: l.month,
        text: mine ? l.savedText((left / Math.max(1, spent)).toFixed(1)) : l.spentText(pct(t.living, 0)),
        sections: [{ title: l.inHand, rows: rows(row("ink", spent, d.living.living, mine ? "living:spent" : undefined), row("keep", left, d.living.save, mine ? undefined : "living:saved")) }, spans(mine ? left : spent, mine ? "keep" : "ink")],
        links: [{ to: "shop" }, { to: "total" }, { to: "still" }, { to: "prices", patch: { place: "LK" } }],
      };
    }

    case "country": {
      const c = id as PlaceId;
      if (!known.includes(c)) return null;
      // Lead with what the stage is about
      const by = stage === "taxes" ? "tax" : stage === "prices" ? "prices" : t.measure;
      const own = c === "LK";
      const region = WORLD.places[c].region as GroupId;
      const group = members(region).length > 1 ? region : null;
      const ranks = MEASURES.flatMap((m) => {
        const list = inOrder(m, b);
        const at = list.findIndex((o) => o.id === c);
        return at < 0 ? [] : [{ text: d.world.measures[m], show: d.crowd.spot(at + 1, list.length), kind: (own ? "ink" : VERDICT[against(list[at].v, measure("LK", m, b)!, m)]) as DotKind }];
      });
      if (own)
        return {
          title: d.place.LK, flag: "LK", kind: "ink", figure: written(measure("LK", by, b)!, by), unit: d.world.measures[by], text: d.globe.notes[by],
          sections: [oldAge("LK", d), { title: l.ranks, rows: ranks }],
          links: [{ to: "crowd" }, { to: "groups" }, { to: "members", patch: { group: region } }, { to: "prices", patch: { place: "LK" } }],
        };
      const lives = taxed(c) ? HORIZONS.map((h) => liveAbroad(c, offerOf(p, t, c), p, costsOf(t, b.netMonthly), t.plan, aheadOf(t), h)) : [];
      const us = livesHere(p, costsOf(t, b.netMonthly), t.plan, aheadOf(t));
      const at = HORIZONS.indexOf(t.plan.years);
      const life = lives[at];
      const asked = questions(c, b, d);
      const first = asked.find((q) => q.by === by) ?? asked[0];
      const sections: Detail["sections"] = [first, ...asked.filter((q) => q !== first)].map((q) => ({
        title: q === first ? d.stage.versus : q.title,
        note: q === first ? undefined : q.says,
        rows: [
          { kind: VERDICT[q.verdict], flag: c, text: d.place[c], show: written(q.theirs, q.by), size: Math.max(0, q.theirs) },
          { kind: "ink", flag: "LK", text: d.place.LK, show: written(q.mine, q.by), size: Math.max(0, q.mine), t: "country:LK" },
        ],
      }));
      if (taxed(c)) {
        const o = outcome(c, samePay(c, b.grossMonthly));
        sections.push({ title: l.taxedThere, rows: rows(row("keep", o.keep, w.keep), row("tax", o.tax, w.tax), row("epf", o.social, d.world.social)) });
        if (c === "US")
          sections.push({
            title: d.states.title, note: d.states.why,
            rows: US_STATE_IDS.map((s) => {
              const kept = stateKeeps(s);
              return { kind: s === usState() ? "keep" : "other", text: d.states.names[s], show: pct(kept, 0), size: kept };
            }),
          });
        {
          const there = startAbroad(c, offerOf(p, t, c), costsOf(t, b.netMonthly), aheadOf(t));
          const mine = us[t.plan.years];
          const v = d.plan;
          const local = (kind: DotKind, value: number, text: string): DetailRow => ({ kind, text, size: Math.max(0, value), show: `${country(c).currency}\u00a0${n(roundTo3(value))}` });
          const both = (of: (l: Life) => number): DetailRow[] => [[life, "keep"] as const, [mine, "ink"] as const].map(([l, kind]) => ({ kind: l.short ? "tax" : kind, flag: l.id, text: d.place[l.id], size: l.short ? 0 : of(l), show: l.short ? lifeCap(l, d) : rough(of(l), d) }));
          sections.unshift(
            { title: d.stage.away, note: awayNote(p, t, d), rows: both((l) => l.cash + l.pot) },
            { title: d.choose.later, note: d.choose.laterNote, rows: HORIZONS.map((h, i) => lifeRow(lives[i], v.span(h), d)) },
            {
              title: v.begin.title, note: ["AE", "QA", "SA"].includes(c) ? `${v.begin.note} ${v.citizens}` : v.begin.note,
              rows: [local("ink", there.pay, v.begin.pay), local("tax", there.taken, v.begin.taken), local("vat", there.living, v.begin.living), there.left < 0 ? local("tax", -there.left, v.begin.missing) : local("keep", there.left, v.begin.left)],
            },
            { title: v.expect.title, note: v.expect.note, rows: [{ kind: "tax", text: v.expect.prices, show: pct(there.prices) }, { kind: "keep", text: v.expect.pay, show: pct(there.raise) }, { kind: "epf", text: v.expect.bank, show: pct(there.bank) }] },
            ...(life.short || mine.short ? [] : [{ title: v.sent, note: v.sentNote, rows: both((l) => l.sent) }])
          );
        }
      }
      const real = priced(c);
      const needs = real ? needRows(c, p, b, t) : [];
      const moving = c === t.place ? { place: c } : { place: c, offer: null };
      if (real) sections.splice(stage === "away" && taxed(c) ? 2 : 0, 0, {
        title: d.stage.need, note: taxed(c) ? undefined : d.need.simple,
        rows: needs.map((k) => ({ kind: k.kind, text: needName(k.id, t, c, d), size: k.value, show: localMoney(c, k.value) })),
      });
      sections.push(oldAge(c, d));
      sections.push({ title: l.ranks, rows: ranks });
      if (life && stage === "away") {
        return {
          title: placeTitle(c, d), flag: c, kind: life.short ? "tax" : "keep", figure: life.short ? n(Number(life.short.toPrecision(2))) : rough(life.cash + life.pot, d), unit: life.short ? d.plan.begin.missing : d.plan.after(t.plan.years),
          text: life.short ? d.plan.stuck(n(Number(life.short.toPrecision(2))), t.plan.years) : awayNote(p, t, d),
          sections,
          links: [{ to: "need", patch: moving }, { to: "choose", patch: moving }, { to: "ppp", patch: moving }, { to: "versus", patch: moving }],
        };
      }
      return {
        title: placeTitle(c, d), flag: c, kind: VERDICT[first.verdict], figure: written(first.theirs, first.by), unit: first.title, text: first.says,
        sections,
        links: [
          ...(real ? [{ to: "need" as const, patch: moving }] : []),
          ...(taxed(c) ? [{ to: "choose" as const, patch: moving }] : []),
          ...(real ? [{ to: "ppp" as const, patch: moving }] : []),
          { to: "versus", patch: moving },
          { to: "prices", patch: { place: c } },
          ...(group ? [{ to: "members" as const, patch: { group } }] : []),
        ],
      };
    }

    case "group": {
      const g = id as GroupId;
      const by = t.measure;
      const mine = measure("LK", by, b)!;
      const inside = inOrder(by, b).filter((o) => members(g).includes(o.id));
      if (!inside.length) return null;
      const mid = median(inside.map((o) => o.v));
      const verdict = against(mid, mine, by);
      const kindOf = (v: number) => VERDICT[against(v, mine, by)];
      const pick = (list: typeof inside) => list.map((o) => flagRow(o.id, by, kindOf(o.v)));
      const deep = Math.min(3, Math.floor(inside.length / 2));
      const about = g in d.world.about ? d.world.about[g as keyof typeof d.world.about] : null;
      return {
        title: d.world.groups[g], kind: VERDICT[verdict], figure: written(mid, by), unit: d.world.measures[by],
        text: `${about ? `${about}. ` : ""}${l.groupText(inside.length)}`,
        sections: [
          { title: d.globe.notes[by], rows: [{ kind: VERDICT[verdict], text: d.world.groups[g], show: written(mid, by), size: Math.max(0, mid) }, flagRow("LK", by, "ink")] },
          { title: l.top, rows: pick(inside.slice(0, deep || 1)) },
          ...(deep ? [{ title: l.bottom, rows: pick(inside.slice(-deep)) }] : []),
        ],
        links: [{ to: "members", patch: { group: g } }, ...(taxGroups.includes(g) ? [{ to: "taxes" as const, patch: { group: g } }, { to: "away" as const, patch: { lifeGroup: g } }] : [])],
      };
    }

    case "ask": {
      const other = rival(t);
      const q = questions(other, b, d).find((k) => k.id === id);
      if (!q) return null;
      const near = inOrder(q.by, b);
      const at = near.findIndex((o) => o.id === other);
      return {
        title: q.title, kind: q.verdict > 0 ? "keep" : q.verdict < 0 ? "ink" : "other", figure: written(q.theirs, q.by), unit: d.place[other], text: q.says,
        sections: [
          { title: d.stage.versus, note: l.ask[q.id], rows: [
            { kind: VERDICT[q.verdict], flag: other, text: d.place[other], show: written(q.theirs, q.by), size: Math.max(0, q.theirs), t: `country:${other}` },
            { kind: "ink", flag: "LK", text: d.place.LK, show: written(q.mine, q.by), size: Math.max(0, q.mine), t: "country:LK" },
          ] },
          ...(q.id === "ahead" ? [] : [{ title: l.near(d.place[other]), rows: near.slice(Math.max(0, at - 2), at + 3).filter((o) => o.id !== other).map((o) => flagRow(o.id, q.by, "other")) }]),
        ],
        links: [{ to: "crowd", patch: { measure: q.by } }, { to: "globe", patch: { measure: q.by } }, ...(q.by === "vat" ? [{ to: "shop" as const }] : q.by === "duty" ? [{ to: "import" as const }] : q.by === "health" || q.by === "school" ? [{ to: "verdict" as const }] : []), ...(q.by === "prices" ? [{ to: "prices" as const, patch: { place: other } }] : [])],
      };
    }

    case "price": {
      const place = id as PlaceId;
      const trail = priceTrail(place);
      const c = trail.find((k) => k.year === Number(extra));
      if (!c) return null;
      const here = priceTrail("LK").find((k) => k.year === c.year);
      const first = c.year === trail[0].year;
      type Year = NonNullable<typeof c>;
      const both = (show: (k: Year) => string, size: (k: Year) => number): DetailRow[] => [
        { kind: c.forecast ? "ghost" : "tax", flag: place, text: d.place[place], show: show(c), size: Math.max(0, size(c)), t: `country:${place}` },
        ...(here && place !== "LK" ? [{ kind: "ink" as DotKind, flag: "LK" as PlaceId, text: d.place.LK, show: show(here), size: Math.max(0, size(here)), t: "country:LK" }] : []),
      ];
      return {
        title: `${d.place[place]}, ${c.year}`, flag: place, kind: c.forecast ? "ghost" : "tax",
        figure: first ? "100" : pct(c.rate / 100), unit: first ? d.prices.cost : c.forecast ? `${d.prices.rose}, ${d.prices.ahead}` : d.prices.rose,
        text: first ? l.priceStart(c.year) : l.priceText(trail[0].year, n(c.cost)),
        sections: [
          ...(place === "LK"
            ? []
            : [
                ...(first ? [] : [{ title: l.thatYear, rows: both((k) => pct(k.rate / 100), (k) => k.rate) }]),
                { title: l.since(trail[0].year), rows: both((k) => n(k.cost), (k) => k.cost) },
              ]),
          { title: d.stage.prices, rows: trail.slice(1).map((k) => ({ kind: (k.year === c.year ? "tax" : "other") as DotKind, text: String(k.year), show: pct(k.rate / 100), size: Math.max(0, k.rate), t: k.year === c.year ? undefined : `price:${place}:${k.year}` })) },
        ],
        links: [...(place === "LK" ? [] : [{ to: "versus" as const }]), { to: "crowd", patch: { measure: "prices" } }, { to: "still" }],
      };
    }


    case "bill": {
      const c = id as PlaceId;
      const rate = shopTax(c);
      if (rate === null) return null;
      const goods = t.bill * (1 - insidePrice(VAT));
      const tax = (goods * rate) / 100;
      const near = inOrder("vat", b);
      return {
        title: d.shop.there(d.place[c]), flag: c, kind: "vat", figure: n(tax), unit: d.shop.vat, text: d.shop.text(d.place[c], pct(rate / 100)),
        sections: [
          { title: d.shop.inside, rows: [row("ink", goods, d.shop.goods), row("vat", tax, d.shop.vat)] },
          ...(c === "LK"
            ? [
                { title: d.shop.free, rows: d.shop.freeList.map((text) => ({ kind: "keep" as DotKind, text, show: "0%" })) },
                { title: d.shop.also, note: d.shop.alsoNote, rows: [] },
              ]
            : [{ title: d.world.measures.vat, rows: [flagRow(c, "vat", "vat"), flagRow("LK", "vat", "ink")] }]),
          { title: d.crowd.spot(near.findIndex((o) => o.id === c) + 1, near.length), note: d.globe.notes.vat, rows: [] },
        ],
        links: [{ to: "total" }, { to: "crowd", patch: { measure: "vat" } }, { to: "import" }, { to: "living" }],
      };
    }

    case "charge": {
      const w2 = d.imports;
      const x = landed(t.item, priceOf(t), sizeOf(t), today);
      const v = id === "price" ? x.price : id === "total" ? x.total : x.charges[id as ChargeId];
      if (!v) return null;
      const all = CHARGES.filter((c) => x.charges[c] > 0.5);
      const whole = id === "price" || id === "total";
      const other = rival(t);
      const duty = [other, "LK" as PlaceId].filter((c) => measure(c, "duty", b) !== null);
      return {
        title: id === "price" ? w2.price : id === "total" ? w2.total : w2.charges[id as ChargeId],
        kind: whole ? "ink" : "vat", figure: n(v), unit: w2.items[t.item],
        text: id === "price" ? w2.priceText : id === "total" ? w2.totalText(pct(x.tax / x.price)) : w2.about[id as ChargeId],
        sections: [
          { title: w2.stack, rows: [row("ink", x.price, w2.price, "charge:price"), ...all.map((c) => row("vat", x.charges[c], w2.charges[c], `charge:${c}`))] },
          ...(duty.length > 1 ? [{ title: d.world.measures.duty, note: w2.dutyNote, rows: duty.map((c) => flagRow(c, "duty", c === "LK" ? "ink" : VERDICT[against(measure(c, "duty", b)!, measure("LK", "duty", b)!, "duty")])) }] : []),
          { title: w2.source, note: w2.sourceText(ITEMS[t.item].code), rows: [] },
        ],
        links: [{ to: "shop" }, { to: "crowd", patch: { measure: "duty" } }, { to: "total" }],
      };
    }

    case "whole": {
      const c = id as PlaceId;
      const o = wholeTax(c, b, t);
      const show = (kind: DotKind, v: number, text: string): DetailRow => ({ kind, size: v, text, show: v.toFixed(1) });
      return {
        title: placeTitle(c, d), flag: c, kind: "tax", figure: o.taken.toFixed(1), unit: d.total.unit, text: d.total.text(o.tax.toFixed(1), o.vat.toFixed(1)),
        sections: [
          { title: d.total.goes, rows: [show("tax", o.tax, d.total.pay), show("vat", o.vat, d.total.shop), show("epf", o.social, d.world.social), show("keep", o.left, d.total.left)].filter((k) => k.size! > 0.05) },
          { title: d.total.rough, note: d.total.roughText, rows: [] },
        ],
        links: [{ to: "shop" }, { to: "bands" }, { to: "taxes" }, { to: "verdict" }],
      };
    }

    case "swap": {
      const v = d.verdict;
      const other = offerPlace(t);
      const by = id === "back" ? "back" : "paid";
      const list = dealOrder(by, b, t);
      const mine = dealOf("LK", b, t);
      const part = (kind: DotKind, value: number, text: string): DetailRow => ({ kind, size: value, text, show: value.toFixed(1) });
      const spots = list.filter((o, i) => i < 3 || o.id === "LK" || o.id === other);
      const place = {
        title: v.place,
        rows: spots.map((o): DetailRow => ({ kind: o.id === "LK" ? "ink" : "other", flag: o.id, text: `${list.indexOf(o) + 1}. ${d.place[o.id]}`, show: o.v.toFixed(1), size: o.v, t: `country:${o.id}` })),
      };
      const pair = (m: Measure) => {
        const there = measure(other, m, b);
        return { title: d.world.measures[m], rows: [flagRow("LK", m, "ink"), ...(there === null ? [] : [flagRow(other, m, VERDICT[against(there, measure("LK", m, b)!, m)])])] };
      };
      if (by === "back")
        return {
          title: v.backShort, kind: "keep", figure: mine.back!.toFixed(1), unit: v.back, text: v.backText,
          sections: [pair("health"), pair("school"), place],
          links: [{ to: "state" }, { to: "crowd", patch: { measure: "health" } }, { to: "versus", patch: { side: "state" } }],
        };
      const parts = (c: PlaceId) => {
        const o = dealOf(c, b, t);
        return { title: d.place[c], rows: [part("tax", o.tax, d.total.pay), part("vat", o.vat, d.total.shop), part("epf", o.social, d.world.social)].filter((k) => k.size! > 0.05) };
      };
      return {
        title: v.paid, kind: "tax", figure: mine.paid.toFixed(1), unit: d.place.LK, text: v.paidText(d.place[other]),
        sections: [parts("LK"), parts(other), place, { title: v.own, note: v.ownText, rows: [] }, { title: d.total.rough, note: d.total.roughText, rows: [] }],
        links: [{ to: "total" }, { to: "taxes" }, { to: "bands" }],
      };
    }

    case "revenue": {
      const v = d.state;
      const part = id === "all" ? REVENUE.now : REVENUE.parts[id as RevenueId];
      return {
        title: id === "all" ? v.all : v.parts[id as RevenueId], kind: id === "income" ? "tax" : id === "all" ? "ink" : id === "rest" ? "other" : "vat",
        figure: part.toFixed(1), unit: v.unit, text: v.about[id as RevenueId | "all"],
        sections: [
          { title: v.byPart, rows: (Object.keys(REVENUE.parts) as RevenueId[]).map((k) => ({ kind: (k === "income" ? "tax" : k === "rest" ? "other" : "vat") as DotKind, text: v.parts[k], show: REVENUE.parts[k].toFixed(1), size: REVENUE.parts[k], t: k === id ? undefined : `revenue:${k}` })) },
          { title: v.source, note: v.sourceText, rows: [] },
        ],
        links: [{ to: "verdict" }, { to: "shop" }, { to: "import" }, { to: "bands" }],
      };
    }

    case "source": {
      const y = computeYear(p);
      const s = y.sources.find((k) => k.source === id);
      if (!s) return null;
      return {
        title: d.source[s.source], kind: "tax", figure: n(s.tax), unit: l.taxYear, text: l.sourceText(n(s.gross), pct(s.tax / s.gross)),
        sections: [
          { title: l.steps, rows: y.blocks.filter((k) => k.source === id).map((k) => ({ ...row(k.rate ? "tax" : "keep", k.amount, bandName(k.rate)) })) },
          { title: d.stage.year, rows: y.sources.map((k) => row(k.source === id ? "tax" : "other", k.gross, d.source[k.source], k.source === id ? undefined : `source:${k.source}`)) },
        ],
        links: [{ to: "moves" }, { to: "dates" }, { to: "bands" }],
      };
    }

    case "move": {
      const m = findMoves(p, t.inflation).find((k) => k.id === id);
      if (!m) return null;
      const words = d.moves[m.id];
      const v = d.moves;
      const real = b.netMonthly / (1 + t.inflation);
      const rows = isRaise(m)
        ? [row("ink", b.netMonthly, v.today), row("tax", real, v.same), row("keep", b.netMonthly, v.more(m.arg!))]
        : m.spend
          ? [row("ink", m.spend, v.spend), row("keep", m.value, v.back), row("tax", m.spend - m.value, v.real)]
          : m.id === "claims"
            ? [row("tax", 120_000 - m.value, v.added), row("keep", 120_000, v.repaid)]
            : [];
      return {
        title: words.ask, kind: "keep", figure: isRaise(m) ? m.arg! : n(m.value), unit: words.unit, text: words.how,
        sections: [{ title: isRaise(m) ? l.buys : l.adds, rows }],
        links: (MOVE_LINKS[m.id] ?? ["year", "bands"]).map((to) => ({ to })),
      };
    }

    case "date": {
      if (!today) return null;
      const list = upcomingDates(today, computeYear(p).needsReturn, d);
      const k = list.find((x) => x.id === id);
      if (!k) return null;
      return {
        title: k.text, kind: k === list[0] ? "tax" : "keep", figure: k.when, unit: k.days ? l.inDays(k.days) : undefined, text: l.date[k.id],
        sections: [{ title: d.stage.dates, rows: list.filter((x) => x !== k).map((x) => ({ kind: "other" as DotKind, text: x.text, show: x.when, t: `date:${x.id}` })) }],
        links: [{ to: "file" }, { to: "year" }, { to: "moves" }],
      };
    }
  }
  return null;
}

const MOVE_LINKS: Partial<Record<MoveId, StageId[]>> = {
  raise: ["raise", "ladder", "still"],
  rates: ["raise", "still"],
  budget: ["budget", "still"],
  bonus: ["budget", "year"],
  basic: ["pot", "contract"],
  epf: ["contract", "pot"],
  cap: ["contract", "year"],
};
