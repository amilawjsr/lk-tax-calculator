import { upcomingDates } from "@/lib/dates";
import { formatCompactLKR, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import { findMoves, raiseImpact, type Move } from "@/lib/moves";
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
import type { SalaryBreakdown } from "@/lib/tax-engine";
import {
  apportion,
  barScene,
  blockScene,
  bubbleScene,
  clockScene,
  columnScene,
  flowScene,
  monthScene,
  packBubbles,
  paydayScene,
  stairScene,
  taxDays,
  taxFreedomDate,
  wheelScene,
  yearScene,
  type Bubble,
  type DotKind,
  type Rect,
  type Scene,
  type Seg,
} from "./stage/scenes";

export type StageId = keyof Dict["stage"];

/** The stages in order, in the four parts named by `groups` in the dictionaries. */
export const PARTS: StageId[][] = [
  ["payday", "map", "bands", "clock", "days"],
  ["next", "ladder", "raise", "contract"],
  ["budget", "decade", "pot", "living"],
  ["year", "moves", "dates"],
];

/** Things you can change that are not part of the pay itself. */
export interface Tuning {
  inflation: number;
  raise: number;
  /** Share of take-home that goes on living */
  living: number;
  picked: string | null;
}

export const DEFAULT_TUNING: Tuning = { inflation: 0.06, raise: 0.08, living: 0.6, picked: null };

export interface StageView {
  /** `*stars*` mark the bold part */
  title: string;
  note?: string;
  legend?: Array<{ kind: DotKind; text: string }>;
  controls?: Array<"mode" | "inflation" | "raise" | "living" | "extras" | "share" | "story">;
  scene: (rect: Rect) => Scene;
  bubbles?: (rect: Rect) => Bubble[];
  moves?: Move[];
}

const EPF_RETURN = 0.09;
const POT_YEARS = 20;
const DAY_START = 9 * 60;
const DAY_MINUTES = 8 * 60;

/** Long-range figures are guesses, so they are shown as round ones. */
function rough(v: number, d: Dict): string {
  if (v >= 1_000_000) return d.million((v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1));
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1);
  return n(Math.round(v / step) * step);
}

export function stageIds(p: Profile, salary: SalaryBreakdown): StageId[] {
  return PARTS.flat().filter(
    (id) => id !== "pot" || (p.mode === "employee" && salary.totalRetirementSavingsMonthly > 0)
  );
}

/** Drops legend entries whose amount is nothing. */
function legend(...list: Array<[DotKind, string, number?]>) {
  return list.filter(([, , v]) => v === undefined || v > 0.5).map(([kind, text]) => ({ kind, text }));
}

function segs(...list: Array<[DotKind, number, string]>): Seg[] {
  return list.filter(([, v]) => v > 0.5).map(([kind, value, text]) => ({ kind, value, text }));
}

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
    case "payday":
      return {
        title: d.payday.title(pct(b.takeHomeRatio, 0)),
        note: d.payday.note,
        controls: ["mode", "story"],
        scene: (r) => paydayScene(r, b, d),
      };

    case "map": {
      const share = String(Math.round((b.netMonthly / b.totalCtcMonthly) * 100));
      return {
        title: employee ? d.map.job(share) : d.map.foreign(share),
        note: d.map.note,
        scene: (r) => flowScene(r, b, d),
      };
    }

    case "bands": {
      const treads = b.slabs
        .filter((s) => s.monthlyTaxableInSlab > 0.5)
        .map((s) => ({ amount: s.monthlyTaxableInSlab, rate: s.rate, name: s.rate ? d.band(pct(s.rate, 0)) : w.taxFree }));
      const spare = b.nextSlab && b.nextSlab.monthlyHeadroom < b.taxableMonthly ? b.nextSlab.monthlyHeadroom : 0;
      return {
        title: taxed ? d.bands.title(pct(b.marginalTaxRate, 0), pct(b.effectiveTaxRate)) : d.bands.free,
        note: taxed ? d.bands.note(n(b.apitMonthly)) : undefined,
        legend: taxed ? legend(["tax", w.tax], ["keep", w.notTax]) : undefined,
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: w.taxFree }], d, { spare }),
      };
    }

    case "clock": {
      const minutes = (v: number) => Math.round((v / b.grossMonthly) * DAY_MINUTES);
      const tax = minutes(b.apitMonthly);
      const epf = minutes(b.employeeEpfMonthly);
      const until = DAY_START + tax;
      return {
        title: tax > 0 ? d.clock.title(`${Math.floor(until / 60)}:${String(until % 60).padStart(2, "0")}`) : d.clock.none,
        note: d.clock.note,
        legend: legend(["tax", d.clock.minutes(tax, w.tax), tax], ["epf", d.clock.minutes(epf, w.epf), epf], ["keep", w.yours]),
        scene: (r) => clockScene(r, b, d),
      };
    }

    case "days": {
      const days = taxDays(b);
      const epf = Math.round((b.employeeEpfMonthly / b.grossMonthly) * 365);
      return {
        title: days > 0 ? d.days.title(taxFreedomDate(days, d)) : d.days.none,
        note: d.days.note,
        legend: legend(["tax", d.days.count(days, w.tax), days], ["epf", d.days.count(epf, w.epf), epf], ["keep", w.yours]),
        scene: (r) => yearScene(r, b, d),
      };
    }

    case "next": {
      const up = raiseImpact(p, 1000 / Math.max(1, b.grossMonthly));
      const kinds: DotKind[] = ["tax", "epf", "keep"];
      const counts = apportion([up.tax, up.epf, up.net], 100);
      return {
        title: d.next.title(String(counts[2])),
        note: b.nextSlab ? d.next.step(n(b.nextSlab.monthlyHeadroom), pct(b.nextSlab.nextRate, 0)) : d.next.top,
        legend: legend(["tax", `${w.tax} ${counts[0]}`, counts[0]], ["epf", `${w.epf} ${counts[1]}`, counts[1]], ["keep", `${w.yours} ${counts[2]}`]),
        scene: (r) =>
          blockScene(r, kinds.flatMap((k, i) => Array<DotKind>(counts[i]).fill(k)), r.w > r.h * 1.5 ? 20 : 10),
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
              const part = (kind: DotKind, v: number, text: string): Seg => ({
                kind, text, value: (Math.max(0, v) / s.grossMonthly) * 100, show: `${pct(v / s.grossMonthly)}, ${n(v)}`,
              });
              return {
                id: String(f),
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
            })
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
        scene: (r) =>
          columnScene(
            r,
            [5, 10, 15, 20, 25, 30].map((k) => {
              const up = raiseImpact(p, k / 100);
              const real = up.net - lost;
              return {
                id: String(k),
                label: `${k}%`,
                cap: `${real > 0 ? "+" : ""}${formatCompactLKR(real)}`,
                segs: segs(["tax", up.tax, w.tax], ["epf", up.epf, w.epf], ["ghost", Math.min(lost, up.net), d.raise.lost], ["keep", real, d.raise.gain]),
              };
            })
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
        scene: (r) =>
          barScene(
            r,
            options.map((o) => ({
              id: o.id,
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
        scene: (r) =>
          barScene(r, [
            { id: "now", label: d.budget.now, cap: n(now), segs: now > 0.5 ? segs(["tax", now, w.tax]) : free },
            { id: "then", label: d.budget.then, cap: n(then), segs: now > 0.5 ? segs(["tax", then, w.tax], ["keep", saved, d.budget.back]) : free },
          ]),
      };
    }

    case "decade": {
      const points = projectHorizon(p, {
        raise: t.raise, inflation: t.inflation, switchYear: null, switchBump: 0, epfReturn: EPF_RETURN, livingCosts: 0,
      });
      const change = points[points.length - 1].real / Math.max(1, b.netMonthly) - 1;
      const size = pct(Math.abs(change), 0);
      const from = today ? today.getFullYear() : 0;
      return {
        title: Math.abs(change) < 0.015 ? d.decade.same : change > 0 ? d.decade.more(size) : d.decade.less(size),
        note: d.decade.note,
        legend: legend(["keep", d.decade.real], ["ghost", d.decade.prices]),
        controls: ["raise", "inflation"],
        scene: (r) =>
          columnScene(
            r,
            points.map((q) => ({
              id: String(q.year),
              label: from ? String(from + q.year) : `+${q.year}`,
              cap: q.year === 0 || q.year === 10 ? formatCompactLKR(q.net) : undefined,
              segs: segs(["keep", Math.min(q.real, q.net), d.decade.real], ["ghost", q.net - q.real, d.decade.prices]),
            })),
            { every: 5 }
          ),
      };
    }

    case "pot": {
      const points = projectHorizon(p, {
        raise: t.raise, inflation: t.inflation, switchYear: null, switchBump: 0, epfReturn: EPF_RETURN, livingCosts: 0, years: POT_YEARS,
      });
      const end = points[POT_YEARS];
      return {
        title: d.pot.title(POT_YEARS, rough(end.pot, d)),
        note: d.pot.note(rough(end.pot / Math.pow(1 + t.inflation, POT_YEARS), d), pct(EPF_RETURN)),
        legend: legend(["epf", d.pot.paid], ["keep", d.pot.interest]),
        controls: ["raise"],
        scene: (r) =>
          columnScene(
            r,
            points.slice(1).map((q) => ({
              id: String(q.year),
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

    case "year": {
      const y = computeYear(p);
      const treads = y.blocks.map((k) => ({ amount: k.amount, rate: k.rate, name: d.source[k.source] }));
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
      const moves = findMoves(p, t.inflation).slice(0, 7);
      const pick = moves.find((m) => m.id === t.picked) ?? moves[0];
      const words = pick && d.moves[pick.id];
      const items = moves.map((m) => ({ id: m.id, value: m.value }));
      return {
        title: pick ? d.moves.title(words.tag, n(pick.value)) : d.moves.none,
        note: pick ? `${words.unit}. ${words.how(pick.arg ?? "")}` : undefined,
        moves,
        bubbles: (r) => packBubbles(r, items),
        scene: (r) => bubbleScene(packBubbles(r, items), pick?.id ?? null),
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
