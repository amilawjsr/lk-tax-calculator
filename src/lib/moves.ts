import { formatNumber as n, formatShortPercent as pct } from "./formatters";
import {
  breakEvenRaise,
  computeYear,
  grossOf,
  salaryOf,
  scaleProfile,
  type Profile,
} from "./profile";
import type { Dict } from "./i18n";
import { OTHER_RATES } from "./tax-regimes";

type Words = Dict["moves"];
export type MoveId = { [K in keyof Words]: Words[K] extends { ask: string } ? K : never }[keyof Words];

/** An action worth taking. The words for it live in the dictionaries. */
export interface Move {
  id: MoveId;
  /** Yearly LKR this is worth */
  value: number;
  /** The one figure its advice quotes */
  arg?: string;
  /** Yearly LKR that has to be spent first */
  spend?: number;
}

/** Things only some people do, the most common first. The rest follow from the user's own numbers. */
const MAYBE: MoveId[] = ["costs", "claims", "donation", "solar"];
export const isMaybe = (m: Move) => MAYBE.includes(m.id);
/** What follows from the user's own numbers, best first, and then what only some people do. */
export const sorted = (moves: Move[]): [Move[], Move[]] => [
  moves.filter((m) => !isMaybe(m)),
  moves.filter(isMaybe).sort((a, b) => MAYBE.indexOf(a.id) - MAYBE.indexOf(b.id)),
];
/** The raise that keeps up with prices is not a gain, so it is told on its own */
export const isRaise = (m: Move) => m.id === "raise" || m.id === "rates";

/** What a move gives, in one line. */
export function gainOf(m: Move, d: Dict): string {
  return d.moves[m.id].gain(n(isRaise(m) ? Math.round(m.value / 1200) * 100 : m.value), m.spend ? n(m.spend) : (m.arg ?? ""));
}

const withExtras = (p: Profile, patch: Partial<Profile["extras"]>): Profile => ({
  ...p,
  extras: { ...p.extras, ...patch },
});

/** Concrete actions for this profile, most valuable first. Every figure is a before/after run of the engine. */
export function findMoves(p: Profile, inflation: number): Move[] {
  const moves: Move[] = [];
  const now = salaryOf(p);
  const year = computeYear(p);
  const gross = grossOf(p);
  if (gross <= 0) return moves;
  const employee = p.mode === "employee";
  const x = p.extras;

  // 1. The raise that only stands still
  const standStill = breakEvenRaise(p, inflation);
  const standStillGross = gross * standStill * 12;
  moves.push({
    id: employee ? "raise" : "rates",
    arg: pct(standStill),
    value: standStillGross,
  });

  // 2. Budget 2027
  if (p.year === "now") {
    const saved = year.totalTax - computeYear(p, "2027").totalTax;
    if (saved > 1) {
      moves.push({
        id: "budget",
        arg: n(saved / 12),
        value: saved,
      });
    }
    // 3. Bonus timing
    if (employee && x.bonus > 0) {
      const taxOnBonus = (y: "now" | "2027") =>
        computeYear(p, y).totalTax - computeYear(withExtras(p, { bonus: 0 }), y).totalTax;
      const gain = taxOnBonus("now") - taxOnBonus("2027");
      if (gain > 1) {
        moves.push({
          id: "bonus",
          value: gain,
        });
      }
    }
  }

  // 4. Solar
  if (x.solar < OTHER_RATES.solarReliefMax) {
    const saved =
      year.totalTax -
      computeYear(withExtras(p, { solar: OTHER_RATES.solarReliefMax })).totalTax;
    if (saved > 1) {
      moves.push({
        id: "solar",
        spend: OTHER_RATES.solarReliefMax - x.solar,
        value: saved,
      });
    }
  }

  // 5. Giving
  if (x.donation < OTHER_RATES.donationMax) {
    const saved =
      year.totalTax -
      computeYear(withExtras(p, { donation: OTHER_RATES.donationMax })).totalTax;
    if (saved > 1) {
      moves.push({
        id: "donation",
        spend: OTHER_RATES.donationMax - x.donation,
        value: saved,
      });
    }
  }

  if (employee) {
    // 6. Work costs paid out of taxed salary
    if (now.marginalTaxRate > 0) {
      const claim = 10_000;
      const cheaper = salaryOf({
        ...p,
        exempt: p.exempt + claim,
        variable: p.variable,
      });
      const viaPay = salaryOf({ ...p, variable: p.variable + claim });
      moves.push({
        id: "claims",
        value: (cheaper.netMonthly - viaPay.netMonthly) * 12,
      });
    }
    // 7. Allowance to basic
    if (p.epf && p.variable > 0) {
      const moved = salaryOf({ ...p, basic: p.basic + p.variable, variable: 0 });
      const extra =
        moved.totalEmployerContributionsMonthly - now.totalEmployerContributionsMonthly;
      moves.push({
        id: "basic",
        value: extra * 12,
      });
    }
    if (!p.epf) {
      const on = salaryOf({ ...p, epf: true });
      moves.push({
        id: "epf",
        value: on.totalEmployerContributionsMonthly * 12,
      });
    }
  } else {
    // Foreign-currency earners
    const ordinary = salaryOf({ ...p, mode: "employee", epf: false });
    const saved = (ordinary.apitMonthly - now.apitMonthly) * 12;
    if (saved > 1) {
      moves.push({
        id: "cap",
        value: saved,
      });
    }
    const costs = 20_000;
    const less = salaryOf({ ...p, basic: Math.max(0, p.basic - costs) });
    const kept = (now.apitMonthly - less.apitMonthly) * 12;
    if (kept > 1) {
      moves.push({
        id: "costs",
        value: kept,
      });
    }
  }

  // 8. Interest refund for people under the relief
  if (x.interest > 0 && year.assessable <= year.regime.annualRelief) {
    moves.push({
      id: "interest",
      value: x.interest * OTHER_RATES.interestAit,
    });
  } else if (x.interest > 0 && year.balance > 1) {
    const interestTax = year.sources.find((s) => s.source === "interest")?.tax ?? 0;
    const short = interestTax - x.interest * OTHER_RATES.interestAit;
    if (short > 1) {
      moves.push({
        id: "interestGap",
        value: short,
      });
    }
  }

  return moves.sort((a, b) => b.value - a.value);
}

/** Take-home change from a raise given as a fraction. */
export function raiseImpact(p: Profile, raise: number) {
  const before = salaryOf(p);
  const after = salaryOf(scaleProfile(p, 1 + raise));
  return {
    before,
    after,
    gross: after.grossMonthly - before.grossMonthly,
    net: after.netMonthly - before.netMonthly,
    tax: after.apitMonthly - before.apitMonthly,
    epf: after.employeeEpfMonthly - before.employeeEpfMonthly,
  };
}
