import React from "react";
import { upcomingDates } from "@/lib/dates";
import { formatCompactLKR, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import { findMoves, raiseImpact, type Move } from "@/lib/moves";
import {
  breakEvenRaise,
  compareContracts,
  computeYear,
  projectHorizon,
  salaryOf,
  type Profile,
  type SourceId,
} from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { OTHER_RATES } from "@/lib/tax-regimes";
import {
  apportion,
  barScene,
  blockScene,
  bubbleScene,
  columnScene,
  flowScene,
  monthScene,
  packBubbles,
  ringScene,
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

export const STAGE_NAMES = {
  pay: "What you keep",
  map: "Money map",
  bands: "Tax bands",
  days: "Your year in days",
  next: "Your next 100",
  raise: "Raises",
  contract: "Job or contract",
  budget: "Budget 2027",
  decade: "Ten years",
  pot: "Retirement",
  living: "Living costs",
  year: "All your income",
  moves: "What to do",
  dates: "Tax dates",
} as const;

export type StageId = keyof typeof STAGE_NAMES;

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
  title: React.ReactNode;
  note?: string;
  legend?: Array<{ kind: DotKind; text: string }>;
  controls?: Array<"mode" | "inflation" | "raise" | "living" | "extras" | "share">;
  scene: (rect: Rect) => Scene;
  bubbles?: (rect: Rect) => Bubble[];
  moves?: Move[];
}

const EPF_RETURN = 0.09;
const POT_YEARS = 20;

const SOURCE: Record<SourceId, string> = {
  salary: "Salary",
  bonus: "Bonus",
  local: "Freelance",
  rent: "Rent",
  interest: "Interest",
  foreign: "Foreign",
  dividends: "Dividends",
  gain: "Gain",
};

/** Long-range figures are guesses, so they are shown as round ones. */
function rough(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1)} million`;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1);
  return n(Math.round(v / step) * step);
}

export function stageIds(p: Profile, salary: SalaryBreakdown): StageId[] {
  return (Object.keys(STAGE_NAMES) as StageId[]).filter(
    (id) => id !== "pot" || (p.mode === "employee" && salary.totalRetirementSavingsMonthly > 0)
  );
}

export function buildStage(
  id: StageId,
  p: Profile,
  b: SalaryBreakdown,
  t: Tuning,
  today: Date | null
): StageView {
  const employee = p.mode === "employee";
  switch (id) {
    case "pay":
      return {
        title: (
          <>
            You keep <b>{pct(b.takeHomeRatio, 0)}</b> of your pay
          </>
        ),
        controls: ["mode"],
        scene: (r) => ringScene(r, b),
      };

    case "map": {
      const cost = b.totalCtcMonthly;
      return {
        title: (
          <>
            Of every 100 {employee ? "your company spends" : "clients pay"}, <b>{Math.round((b.netMonthly / cost) * 100)}</b>{" "}
            {employee ? "reaches" : "stays with"} you
          </>
        ),
        note: "Each month, in LKR",
        scene: (r) => flowScene(r, b),
      };
    }

    case "bands": {
      const treads = b.slabs
        .filter((s) => s.monthlyTaxableInSlab > 0.5)
        .map((s) => ({ amount: s.monthlyTaxableInSlab, rate: s.rate, name: s.rate ? `${pct(s.rate, 0)} band` : "Tax-free" }));
      const spare = b.nextSlab && b.nextSlab.monthlyHeadroom < b.taxableMonthly ? b.nextSlab.monthlyHeadroom : 0;
      return {
        title:
          b.apitMonthly > 0.5 ? (
            <>
              Your top slice is taxed at {pct(b.marginalTaxRate, 0)}. Overall you pay <b>{pct(b.effectiveTaxRate)}</b>
            </>
          ) : (
            <>
              All of your pay is <b>tax-free</b>
            </>
          ),
        note: b.apitMonthly > 0.5 ? `The steps are your tax: ${n(b.apitMonthly)} a month` : undefined,
        legend:
          b.apitMonthly > 0.5
            ? [
                { kind: "tax", text: "Tax" },
                { kind: "keep", text: "Not tax" },
              ]
            : undefined,
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: "Tax-free" }], { spare }),
      };
    }

    case "days": {
      const days = taxDays(b);
      const epf = Math.round((b.employeeEpfMonthly / b.grossMonthly) * 365);
      return {
        title:
          days > 0 ? (
            <>
              You work for tax until <b>{taxFreedomDate(days)}</b>
            </>
          ) : (
            <>
              Not one day of your year goes to <b>tax</b>
            </>
          ),
        note: "One dot is one day. The tax year starts on 1 April",
        legend: [
          ...(days ? [{ kind: "tax" as const, text: `${days} days tax` }] : []),
          ...(epf ? [{ kind: "epf" as const, text: `${epf} days EPF` }] : []),
          { kind: "keep", text: "Yours" },
        ],
        scene: (r) => yearScene(r, b),
      };
    }

    case "next": {
      const up = raiseImpact(p, 1000 / Math.max(1, b.grossMonthly));
      const kinds: DotKind[] = ["tax", "epf", "keep"];
      const counts = apportion([up.tax, up.epf, up.net], 100);
      return {
        title: (
          <>
            Of your next 100 rupees, you keep <b>{counts[2]}</b>
          </>
        ),
        note: b.nextSlab
          ? `Earn ${n(b.nextSlab.monthlyHeadroom)} more a month and the tax rate steps up to ${pct(b.nextSlab.nextRate, 0)}`
          : "You are in the top band. The rate will not rise again",
        legend: [
          ...(counts[0] ? [{ kind: "tax" as const, text: `${counts[0]} tax` }] : []),
          ...(counts[1] ? [{ kind: "epf" as const, text: `${counts[1]} EPF` }] : []),
          { kind: "keep", text: `${counts[2]} yours` },
        ],
        scene: (r) =>
          blockScene(r, kinds.flatMap((k, i) => Array<DotKind>(counts[i]).fill(k)), r.w > r.h * 1.5 ? 20 : 10),
      };
    }

    case "raise": {
      const even = breakEvenRaise(p, t.inflation);
      const lost = b.netMonthly * t.inflation;
      return {
        title: (
          <>
            A raise under <b>{pct(even)}</b> is a pay cut
          </>
        ),
        note: "What each raise is really worth a month, after tax and rising prices",
        legend: [
          { kind: "keep", text: "Real gain" },
          ...(raiseImpact(p, 0.3).tax > 0.5 ? [{ kind: "tax" as const, text: "Tax" }] : []),
          ...(b.employeeEpfMonthly > 0 ? [{ kind: "epf" as const, text: "EPF" }] : []),
          { kind: "ghost", text: "Lost to prices" },
        ],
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
                segs: segs(["tax", up.tax, "Tax"], ["epf", up.epf, "EPF"], ["ghost", Math.min(lost, up.net), "Lost to prices"], ["keep", real, "Real gain"]),
              };
            })
          ),
      };
    }

    case "contract": {
      const cost = employee ? b.totalCtcMonthly : b.grossMonthly;
      const options = compareContracts(cost, p.year);
      const [job, , foreign] = options;
      const names = { employee: "Job with EPF", local: "Local contract", foreign: "Foreign clients" };
      return {
        title: (
          <>
            Foreign clients leave <b>{n(foreign.inHand - job.inHand)}</b> more in hand than a job
          </>
        ),
        note: `At the same ${n(cost)} a month. A job also brings savings and leave`,
        legend: [
          { kind: "keep", text: "In hand" },
          { kind: "epf", text: "Savings" },
          ...(options.some((o) => o.tax > 0.5) ? [{ kind: "tax" as const, text: "Tax" }] : []),
        ],
        scene: (r) =>
          barScene(
            r,
            options.map((o) => ({
              id: o.id,
              label: names[o.id],
              cap: `${n(o.inHand)} in hand`,
              segs: segs(["keep", o.inHand, "In hand"], ["epf", o.savings, "Savings"], ["tax", o.tax, "Tax"]),
            }))
          ),
      };
    }

    case "budget": {
      const now = salaryOf(p, "now").apitMonthly;
      const then = salaryOf(p, "2027").apitMonthly;
      const saved = now - then;
      return {
        title:
          saved > 0.5 ? (
            <>
              Budget 2027 would give you <b>{n(saved)}</b> more a month
            </>
          ) : (
            <>
              Budget 2027 would change <b>nothing</b> for your pay
            </>
          ),
        note: "A proposal, from 1 April 2027 if Parliament passes it",
        legend:
          now > 0.5
            ? [
                { kind: "tax", text: "Tax" },
                ...(saved > 0.5 ? [{ kind: "keep" as const, text: "Back to you" }] : []),
              ]
            : [{ kind: "keep", text: "Tax-free pay" }],
        scene: (r) =>
          barScene(
            r,
            now > 0.5
              ? [
                  { id: "now", label: "Tax a month now", cap: n(now), segs: segs(["tax", now, "Tax"]) },
                  { id: "then", label: "From April 2027", cap: n(then), segs: segs(["tax", then, "Tax"], ["keep", saved, "Back to you"]) },
                ]
              : [
                  { id: "now", label: "Now", cap: "No tax", segs: segs(["keep", b.grossMonthly, "Pay"]) },
                  { id: "then", label: "From April 2027", cap: "No tax", segs: segs(["keep", b.grossMonthly, "Pay"]) },
                ]
          ),
      };
    }

    case "decade": {
      const points = projectHorizon(p, {
        raise: t.raise, inflation: t.inflation, switchYear: null, switchBump: 0, epfReturn: EPF_RETURN, livingCosts: 0,
      });
      const end = points[points.length - 1];
      const change = end.real / Math.max(1, b.netMonthly) - 1;
      const flat = Math.abs(change) < 0.015;
      const from = today ? today.getFullYear() : 0;
      return {
        title: flat ? (
          <>
            In ten years your pay buys <b>about the same</b>
          </>
        ) : (
          <>
            In ten years your pay buys <b>{pct(Math.abs(change), 0)}</b> {change > 0 ? "more" : "less"}
          </>
        ),
        note: "Take-home a month. Assumes Budget 2027 passes",
        legend: [
          { kind: "keep", text: "In today's rupees" },
          { kind: "ghost", text: "Only rising prices" },
        ],
        controls: ["raise", "inflation"],
        scene: (r) =>
          columnScene(
            r,
            points.map((q) => ({
              id: String(q.year),
              label: from ? String(from + q.year) : `+${q.year}`,
              cap: q.year === 0 || q.year === 10 ? formatCompactLKR(q.net) : undefined,
              segs: segs(["keep", Math.min(q.real, q.net), "Buys today's"], ["ghost", q.net - q.real, "Rising prices"]),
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
      const today$ = end.pot / Math.pow(1 + t.inflation, POT_YEARS);
      return {
        title: (
          <>
            In {POT_YEARS} years your EPF and ETF could reach <b>{rough(end.pot)}</b>
          </>
        ),
        note: `Worth about ${rough(today$)} in today's rupees. Starts from zero and earns ${pct(EPF_RETURN)} a year`,
        legend: [
          { kind: "epf", text: "Paid in" },
          { kind: "keep", text: "Interest" },
        ],
        controls: ["raise"],
        scene: (r) =>
          columnScene(
            r,
            points.slice(1).map((q) => ({
              id: String(q.year),
              label: `${q.year} yr`,
              cap: q.year === POT_YEARS ? rough(q.pot) : undefined,
              segs: segs(["epf", q.paidIn, "Paid in"], ["keep", q.pot - q.paidIn, "Interest"]),
            })),
            { every: 5, from: 1 }
          ),
      };
    }

    case "living": {
      const costs = b.netMonthly * t.living;
      const day = t.living * 30;
      const left = b.netMonthly - costs;
      return {
        title:
          t.living > 1.001 ? (
            <>
              Your pay runs out on day <b>{Math.max(1, Math.floor(30 / t.living))}</b>
            </>
          ) : (
            <>
              By day <b>{Math.max(1, Math.round(day))}</b>, the month is paid for
            </>
          ),
        note:
          left < -1
            ? `You are short by ${n(-left)} a month`
            : `${n(left)} is left. Saved monthly, that is ${rough(left * 12)} in a year`,
        legend: [
          { kind: "ink", text: "Living" },
          { kind: "keep", text: "Yours to save" },
        ],
        controls: ["living"],
        scene: (r) => monthScene(r, day),
      };
    }

    case "year": {
      const y = computeYear(p);
      const treads = y.blocks.map((k) => ({ amount: k.amount, rate: k.rate, name: SOURCE[k.source] }));
      const due = Math.round(y.balance);
      return {
        title:
          due > 0 ? (
            <>
              You still have <b>{n(due)}</b> to pay this year
            </>
          ) : due < 0 ? (
            <>
              You can claim <b>{n(-due)}</b> back
            </>
          ) : (
            <>
              Nothing left to pay. It is <b>all settled</b>
            </>
          ),
        note: `Tax for the year ${n(y.totalTax)}, already taken ${n(y.withheld)}`,
        legend: [
          { kind: "tax", text: "Tax" },
          { kind: "keep", text: "Not tax" },
        ],
        controls: ["extras"],
        scene: (r) => stairScene(r, treads.length ? treads : [{ amount: 1, rate: 0, name: "Income" }], { names: true }),
      };
    }

    case "moves": {
      const moves = findMoves(p, t.inflation).slice(0, 7);
      const pick = moves.find((m) => m.id === t.picked) ?? moves[0];
      const items = moves.map((m) => ({ id: m.id, value: m.value }));
      return {
        title: pick ? (
          <>
            {pick.tag}: <b>{n(pick.value)}</b>
          </>
        ) : (
          <>Enter your pay to see what to do</>
        ),
        note: pick ? `${pick.unit[0].toUpperCase()}${pick.unit.slice(1)}. ${pick.how}` : undefined,
        moves,
        bubbles: (r) => packBubbles(r, items),
        scene: (r) => bubbleScene(packBubbles(r, items), pick?.id ?? null),
      };
    }

    case "dates": {
      const files = computeYear(p).needsReturn;
      const dates = today ? upcomingDates(today, files) : [];
      const next = dates[0];
      return {
        title: next ? (
          <>
            {next.text.replace(" ", "\u00a0")} {next.days === 0 ? <b>today</b> : <>in <b>{next.days} days</b></>}
          </>
        ) : (
          <>Your tax dates</>
        ),
        note: files
          ? "You need to file a return, so all of these apply to you"
          : "Your employer pays your tax, so you have little to do",
        controls: ["share"],
        scene: (r) => wheelScene(r, dates),
      };
    }
  }
}

function segs(...list: Array<[DotKind, number, string]>): Seg[] {
  return list.filter(([, v]) => v > 0.5).map(([kind, value, text]) => ({ kind, value, text }));
}

export const EXTRA_FIELDS = [
  { key: "bonus", name: "Bonus", per: "a year", note: "Taxed at your highest rates. Your employer deducts it", only: "employee" },
  { key: "rentMonthly", name: "Rent received", per: "a month", note: "A quarter is tax-free" },
  { key: "interest", name: "Bank interest", per: "a year", note: "The 10% your bank takes is only a part-payment" },
  { key: "local", name: "Local freelance", per: "a year", note: "Profit after costs, taxed at your normal rates" },
  { key: "foreign", name: "Foreign clients", per: "a year", note: "Profit after costs, never taxed above 15%", only: "employee" },
  { key: "dividends", name: "Dividends", per: "a year", note: "15%, taken by the company. Nothing more to pay" },
  { key: "gain", name: "Property or share gain", per: "this year", note: `${pct(OTHER_RATES.capitalGains)} since 3 June 2026. Some sales are exempt` },
  { key: "solar", name: "Solar panels", per: "a year", note: "Comes off taxable income, up to 600,000" },
  { key: "donation", name: "Charity", per: "a year", note: "Comes off taxable income, up to 75,000 or a third of it" },
] as const;
