import { formatNumber as n, formatShortPercent as pct } from "./formatters";
import {
  breakEvenRaise,
  computeYear,
  grossOf,
  salaryOf,
  scaleProfile,
  type Profile,
} from "./profile";
import { OTHER_RATES } from "./tax-regimes";

export interface Move {
  id: string;
  title: string;
  /** One or two words for the bubble */
  tag: string;
  /** What to do, in one breath */
  how: string;
  /** Yearly LKR this is worth */
  value: number;
  /** What the number means, read straight after it */
  unit: string;
  detail: string;
  /** Money that arrives without doing anything */
  passive?: boolean;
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
    id: "raise",
    tag: employee ? "Ask for a raise" : "Raise rates",
    how: `Ask for ${pct(standStill)} or more. Less is a pay cut after inflation.`,
    title: employee
      ? `Open your next review at ${pct(standStill)}, not zero`
      : `Raise your rates ${pct(standStill)} this year`,
    value: standStillGross,
    unit: "a year, just to stand still",
    detail: `Prices rising ${pct(inflation)} means you need LKR ${n(gross * (1 + standStill))} a month to buy what LKR ${n(gross)} buys today. Anything below that is a pay cut.`,
  });

  // 2. Budget 2027
  if (p.year === "now") {
    const saved = year.totalTax - computeYear(p, "2027").totalTax;
    if (saved > 1) {
      moves.push({
        id: "budget",
        tag: "April tax cut",
        how: `Send LKR ${n(saved / 12)} a month straight to savings from April.`,
        title: "Give the April 2027 tax cut a job before it lands",
        value: saved,
        unit: "a year, if Budget 2027 passes",
        passive: true,
        detail: `LKR ${n(saved / 12)} a month would start arriving with no effort from you. Set up a standing transfer for that amount and you will never miss it.`,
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
          tag: "Bonus timing",
          how: "Ask to be paid after 1 April, once the new rates are law.",
          title: "Ask for the bonus after 1 April",
          value: gain,
          unit: "once, on this bonus",
          detail: `A bonus is taxed in the year it is paid. Paid after 1 April 2027 it would fall under the proposed bands. Worth asking only once Parliament has passed them.`,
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
        tag: "Solar panels",
        how: "Claim up to LKR 600,000 a year of the cost in your return.",
        title: "Putting up solar? Claim it",
        value: saved,
        unit: "a year in tax back",
        detail: `Grid-connected panels on your home take up to LKR 600,000 a year off your taxable income, until the cost or the loan repayments are used up. You claim it in your return.`,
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
        tag: "Charity",
        how: "Give LKR 75,000 to an approved charity and keep the receipt.",
        title: "Give through an approved charity",
        value: saved,
        unit: "a year back on LKR 75,000 given",
        detail: `A LKR 75,000 gift would cost you LKR ${n(OTHER_RATES.donationMax - saved)} after tax. Only charities approved by the Inland Revenue Department count, so keep the receipt.`,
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
        tag: "Work costs",
        how: `Claim work costs with receipts. Your salary is taxed at ${pct(now.marginalTaxRate, 0)}, a claim is not.`,
        title: "Claim work costs, do not absorb them",
        value: (cheaper.netMonthly - viaPay.netMonthly) * 12,
        unit: `a year for each LKR ${n(claim)} a month`,
        detail: `Paying for work travel or calls from your salary uses money taxed at ${pct(now.marginalTaxRate, 0)}. A genuine cost, claimed back with a receipt, is not income at all.`,
      });
    }
    // 7. Allowance to basic
    if (p.epf && p.variable > 0) {
      const moved = salaryOf({ ...p, basic: p.basic + p.variable, variable: 0 });
      const extra =
        moved.totalEmployerContributionsMonthly - now.totalEmployerContributionsMonthly;
      moves.push({
        id: "basic",
        tag: "Allowance to basic",
        how: "Ask to fold allowances into basic pay. Your employer then adds 15%.",
        title: "Move allowances into basic pay",
        value: extra * 12,
        unit: "a year more from your employer",
        detail: `Your LKR ${n(p.variable)} of allowances earns no EPF or ETF. As basic pay it would, though your take-home would drop LKR ${n(now.netMonthly - moved.netMonthly)} a month because your own 8% goes in too.`,
      });
    }
    if (!p.epf) {
      const on = salaryOf({ ...p, epf: true });
      moves.push({
        id: "epf",
        tag: "Missing EPF",
        how: "Ask your employer why no EPF or ETF is paid.",
        title: "Check why you have no EPF",
        value: on.totalEmployerContributionsMonthly * 12,
        unit: "a year your employer should add",
        detail: `Employees are normally entitled to 12% EPF and 3% ETF on top of pay. If your letter calls you a consultant, make sure the fee covers what you are giving up.`,
      });
    }
  } else {
    // Foreign-currency earners
    const ordinary = salaryOf({ ...p, mode: "employee", epf: false });
    const saved = (ordinary.apitMonthly - now.apitMonthly) * 12;
    if (saved > 1) {
      moves.push({
        id: "cap",
        tag: "15% ceiling",
        how: "Bring every payment in through a Sri Lankan bank, and keep the proof.",
        title: "Protect your 15% ceiling",
        value: saved,
        unit: "a year you would lose without it",
        detail: `It holds only if the work is used outside Sri Lanka, you are paid in foreign currency, and the money comes in through a Sri Lankan bank. Keep contracts, invoices and bank advices together.`,
      });
    }
    const costs = 20_000;
    const less = salaryOf({ ...p, basic: Math.max(0, p.basic - costs) });
    const kept = (now.apitMonthly - less.apitMonthly) * 12;
    if (kept > 1) {
      moves.push({
        id: "costs",
        tag: "Business costs",
        how: "Record every business bill. You pay tax on profit, not on sales.",
        title: "Record every business cost",
        value: kept,
        unit: `a year for each LKR ${n(costs)} a month`,
        detail: `Tax falls on profit, not on what clients pay you. Internet, software, equipment and workspace costs count when they are for the business and you have the bill.`,
      });
    }
  }

  // 8. Interest refund for people under the relief
  if (x.interest > 0 && year.assessable <= year.regime.annualRelief) {
    moves.push({
      id: "interest",
      tag: "Bank interest",
      how: "Give your bank a self-declaration so it stops taking 10%.",
      title: "Stop the bank taking 10% of your interest",
      value: x.interest * OTHER_RATES.interestAit,
      unit: "a year back",
      detail: `Your income is under the tax-free LKR ${n(year.regime.annualRelief)}. Give the bank a self-declaration and it stops the deduction. Tax already taken can be claimed back in a return.`,
    });
  } else if (x.interest > 0 && year.balance > 1) {
    const interestTax = year.sources.find((s) => s.source === "interest")?.tax ?? 0;
    const short = interestTax - x.interest * OTHER_RATES.interestAit;
    if (short > 1) {
      moves.push({
        id: "interest-gap",
        tag: "Interest tax",
        how: "Set this aside. The bank only takes the first 10%.",
        title: "Set aside the rest of the tax on your interest",
        value: short,
        unit: "a year still owed",
        detail: `The bank takes 10%, but your interest is taxed at up to ${pct(OTHER_RATES.interestAit + short / x.interest, 0)}. The difference falls due with your return.`,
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
