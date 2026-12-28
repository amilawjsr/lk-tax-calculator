import { describe, expect, it } from "vitest";
import { loanCost, loanYears, pickCost, readCosts, exampleCosts, type Cost } from "../costs";
import { asLife, byLife, comparePaths, debtFree, DEFAULT_PLAN, HORIZONS, liveAbroad, livingThere, projectPlan, type Life, readPlan, realOf, runsOut, savedOf, whereItWent } from "../future";
import { atTheBank, costThere, country, feelsLike, guessWork, interestTax, ownFund, rise, savingGrowth, TAXED, THIS_YEAR, typicalPay, WORK, WORLD, type CountryId } from "../world";
import { computeYear, DEFAULT_PROFILE, NO_EXTRAS, salaryOf } from "../profile";

const flat = { raise: 0, inflation: 0, epfReturn: 0 };
const p = DEFAULT_PROFILE;
const cost = (kind: Cost["kind"], value: number, more: Partial<Cost> = {}): Cost => ({ id: kind, kind, value, vat: 0, ...more });

describe("loans", () => {
  it("matches the bank's own sum for equal payments", () => {
    // 1,000,000 at 12% for 12 months is the textbook 88,848.79 a month
    const l = loanCost({ amount: 1_000_000, rate: 12, years: 1 });
    expect(l.monthly).toBeCloseTo(88_848.79, 1);
    expect(l.interest).toBeCloseTo(88_848.79 * 12 - 1_000_000, 0);
    expect(l.later).toBeNull();
    expect(loanCost({ amount: 1_200_000, rate: 0, years: 10 })).toMatchObject({ monthly: 10_000 });
  });
  it("works the payment out again when a fixed rate ends", () => {
    const loan = { amount: 10_000_000, rate: 10, years: 20, then: { after: 5, rate: 14 } };
    const years = loanYears(loan);
    const fixed = loanYears({ amount: 10_000_000, rate: 10, years: 20 });
    expect(years[4].owed).toBeCloseTo(fixed[4].owed, 2);
    // From there it is a new 15-year loan at the new rate
    expect(loanCost(loan).later).toBeCloseTo(loanCost({ amount: fixed[4].owed, rate: 14, years: 15 }).monthly, 2);
    expect(years[19].owed).toBe(0);
    expect(years.reduce((s, y) => s + y.paid - y.interest, 0)).toBeCloseTo(10_000_000, 0);
  });
  it("is paid only until it ends", () => {
    expect(loanYears({ amount: 1e6, rate: 12, years: 2 }, 5).map((y) => y.paid > 0)).toEqual([true, true, false, false, false]);
  });
  it("is read back, and a senseless change of rate is dropped", () => {
    const good = cost("house", 5, { loan: { amount: 1e6, rate: 12, years: 5, then: { after: 2, rate: 15 } }, guess: true });
    expect(readCosts(JSON.stringify([good]))).toEqual([good]);
    const bad = { ...good, loan: { ...good.loan!, then: { after: 9, rate: 15 } } };
    expect(readCosts(JSON.stringify([bad]))![0].loan).toEqual({ amount: 1e6, rate: 12, years: 5 });
  });
});

describe("picking a cost", () => {
  const start = exampleCosts(200_000);
  it("opens the example of that kind, and numbers a second one of your own", () => {
    expect(pickCost(start, "food", "Food").list).toBe(start);
    const one = pickCost([], "car", "Vehicle loan");
    const two = pickCost(one.list, "car", "Vehicle loan");
    expect(two.list.map((c) => c.name)).toEqual([undefined, "Vehicle loan 2"]);
    expect(new Set(two.list.map((c) => c.id)).size).toBe(2);
  });
  it("lets a housing loan take the place of example rent only", () => {
    expect(pickCost(start, "house", "Housing loan").list.some((c) => c.kind === "home")).toBe(false);
    expect(pickCost([cost("home", 9)], "house", "Housing loan").list.some((c) => c.kind === "home")).toBe(true);
  });
});

describe("the plan", () => {
  it("adds up by hand when nothing grows", () => {
    const list = projectPlan({ ...p, year: "2027" }, [cost("food", 100_000)], { ...DEFAULT_PLAN, rate: 0 }, flat, 3);
    const b = salaryOf(p, "2027");
    expect(list[3].cash).toBeCloseTo((b.netMonthly - 100_000) * 36, 0);
    expect(list[3].pot).toBeCloseTo(b.totalRetirementSavingsMonthly * 36, 0);
  });
  it("taxes the interest on savings", () => {
    const plan = { ...DEFAULT_PLAN, saved: 1_000_000, rate: 0.1 };
    const mine = { ...p, extras: { ...NO_EXTRAS, interest: 100_000 } };
    const [, y] = projectPlan(mine, [], plan, flat, 1);
    expect(y.tax).toBeCloseTo(computeYear(mine).totalTax, 0);
    expect(savedOf(mine, plan)).toBe(1_000_000);
    expect(savedOf({ ...p, extras: { ...NO_EXTRAS, interest: 50_000 } }, plan)).toBe(500_000);
  });
  it("counts money put aside as kept, not spent", () => {
    const a = projectPlan(p, [cost("saving", 50_000)], DEFAULT_PLAN, flat, 5);
    expect(a[5].cash).toBeCloseTo(projectPlan(p, [], DEFAULT_PLAN, flat, 5)[5].cash, 0);
  });
  it("ends loan payments with the loan, and tells when money runs out", () => {
    const loan = cost("car", 0, { loan: { amount: 1e6, rate: 12, years: 2 } });
    const list = projectPlan(p, [loan], DEFAULT_PLAN, flat, 4);
    expect(list.map((y) => y.loans > 0)).toEqual([false, true, true, false, false]);
    expect(list[2].owed).toBe(0);
    expect(debtFree([loan])).toBe(2);
    expect(runsOut(list)).toBeNull();
    expect(runsOut(projectPlan(p, [cost("food", 900_000)], DEFAULT_PLAN, flat, 4))).toBe(1);
  });
  it("accounts for every rupee earned", () => {
    const list = projectPlan(p, [cost("food", 90_000), cost("car", 0, { loan: { amount: 3e6, rate: 14, years: 4 } })], DEFAULT_PLAN, { raise: 0.08, inflation: 0, epfReturn: 0.09 }, 10);
    const w = whereItWent(list, 10);
    expect(w.kept).toBeCloseTo(list[10].cash - list[0].cash, 0);
    expect(w.loans).toBeCloseTo(3e6, 0);
  });
  it("shrinks with rising prices", () => {
    const list = projectPlan(p, [], { ...DEFAULT_PLAN, saved: 0, pot: 1e6 }, { raise: 0, inflation: 0.05, epfReturn: 0 }, 10);
    expect(realOf(list[10]).pot).toBeLessThan(list[10].pot);
  });
  it("reads back what was kept, and ignores anything broken", () => {
    const plan = { ...DEFAULT_PLAN, years: 15 as const, saved: 5, rises: { local: 0.1 } };
    expect(readPlan(JSON.stringify({ ...plan, raise: 0.05 }))).toEqual({ plan, raise: 0.05 });
    expect(readPlan("{oops")).toBeNull();
    expect(readPlan(null)).toBeNull();
    expect(readPlan('{"years":7,"saved":-1,"rate":"x","pot":1e99,"rises":{"local":9},"raise":null}')).toEqual({ plan: DEFAULT_PLAN });
  });
});

describe("other choices", () => {
  const a = { raise: 0.08, inflation: 0.05, epfReturn: 0.09 };
  it("gives the job in the comparison the same end as the plan itself", () => {
    const costs = [cost("food", 100_000)];
    const ways = comparePaths(p, costs, DEFAULT_PLAN, a, 10);
    expect(ways[0].end).toEqual(projectPlan(p, costs, DEFAULT_PLAN, a, 10)[10]);
    // Foreign work is never taxed more than the same pay from here
    expect(ways[2].end.cash).toBeGreaterThanOrEqual(ways[1].end.cash);
    expect(ways[1].end.pot).toBe(0);
  });
});

describe("life in another country", () => {
  const a = { raise: 0.08, inflation: 0.05, epfReturn: 0.09 };
  const costs = [cost("home", 50_000), cost("food", 60_000), cost("other", 40_000)];
  const live = (id: CountryId, pay: number, list = costs, plan = DEFAULT_PLAN, years = 10) => liveAbroad(id, pay, p, list, plan, a, years);

  it("leaves more on more pay, and less when there are loans or family at home", () => {
    expect(live("AU", 200_000).cash).toBeGreaterThan(live("AU", 120_000).cash);
    for (const kind of ["card", "family"] as const) expect(live("AU", 120_000, [...costs, cost(kind, 50_000)]).cash).toBeLessThan(live("AU", 120_000).cash);
  });
  it("matches one year worked out by hand", () => {
    // Dubai has no tax. Pay less living, a year later, in today's money
    const pay = 240_000;
    const left = (pay - livingThere("AE", costs) * 12) / (1 + rise("AE", THIS_YEAR + 1) / 100);
    expect(live("AE", pay, costs, DEFAULT_PLAN, 1).cash).toBeCloseTo(feelsLike("AE", left) * 12, 4);
    expect(live("AE", pay, costs, DEFAULT_PLAN, 1).sent).toBeCloseTo(atTheBank("AE", left) * 12, 4);
  });
  it("prices each cost by what that thing costs there", () => {
    const { LK, SG } = WORLD.countries;
    expect(costThere("SG", 1_000, "food")).toBeCloseTo((1_000 * SG.home! * SG.parts!.food!) / (LK.home! * LK.parts!.food!), 6);
    // Rent is far dearer next to Sri Lanka than food is
    expect(costThere("SG", 1_000, "housing")).toBeGreaterThan(costThere("SG", 1_000, "food"));
  });
  it("adds a home for those who pay no rent here, and never lets life cost less than a modest one", () => {
    const [food, rent] = [cost("food", 300_000), cost("home", 1_000)];
    expect(livingThere("AU", [food])).toBeGreaterThan(livingThere("AU", [food, rent]));
    const { tax, social } = country("AU").cut(typicalPay("AU", 1));
    expect(livingThere("AU", [cost("food", 100)])).toBeCloseTo(((typicalPay("AU", 1) - tax - social) / 12) * 0.4, 6);
  });
  it("counts a compulsory fund where a newcomer has one, and none where they do not", () => {
    expect(live("AU", 120_000).pot).toBeGreaterThan(0);
    expect(live("SG", 120_000).pot).toBe(0);
    expect(ownFund("AU", 100_000)).toBeCloseTo(10_200);
    expect(ownFund("HK", 600_000)).toBe(36_000);
  });
  it("taxes bank interest by each country's own rule", () => {
    expect(interestTax(country("SG"), 100_000, 1_000)).toBe(0);
    expect(interestTax(country("DE"), 60_000, 1_000)).toBeCloseTo(263.75);
    // 30% band and the 2% Medicare levy, which is charged on all taxable income
    expect(interestTax(country("AU"), 100_000, 1_000)).toBeCloseTo(320, 2);
  });
  it("tells a life that does not work out as what is missing each month, never as a debt", () => {
    const poor = live("BD", 300_000);
    expect(poor.short).toBeGreaterThan(0);
    expect([poor.cash, poor.sent]).toEqual([0, 0]);
    expect(asLife("LK", -1_200_000, 5, 0, 10).short).toBe(10_000);
    expect([asLife("LK", -120, 0, 0, 1), asLife("LK", 5, 0, 5, 1), asLife("LK", -12, 9, 0, 1)].sort(byLife).map((l) => l.short)).toEqual([0, 1, 10]);
  });
  it("gives sound figures for every country, kind of work and span", () => {
    for (const id of TAXED) {
      const c = WORLD.countries[id];
      expect(c.home, id).toBeGreaterThan(0);
      expect(Object.keys(c.parts ?? {}).length, id).toBe(5);
      expect(c.work, id).toHaveLength(WORK.length);
      expect(savingGrowth(id), id).toBeGreaterThanOrEqual(-2);
      expect(savingGrowth(id), id).toBeLessThanOrEqual(3);
      for (const work of WORK) {
        let before: Life | null = null;
        for (const years of HORIZONS) {
          const l = live(id, typicalPay(id, 1, work), costs, DEFAULT_PLAN, years);
          for (const v of [l.cash, l.pot, l.sent, l.short]) expect(Number.isFinite(v) && v >= 0, `${id} ${work} ${years}`).toBe(true);
          // No one saves more than all their pay with the best growth allowed
          const most = (feelsLike(id, typicalPay(id, 1, work)) * 12 * years * 1.06 ** years) * 1.4;
          expect(l.cash + l.pot, `${id} ${work} ${years}`).toBeLessThan(most);
          // A life that works out for ten years still does so later
          if (before && !before.short && before.cash > 0) expect(l.short, `${id} ${work} ${years}`).toBe(0);
          before = l;
        }
      }
    }
  });
  it("guesses the kind of work from pay, but never takes anyone for a manager", () => {
    expect(guessWork(400_000)).toBe("professionals");
    expect(guessWork(35_000)).toBe("helpers");
  });
});
