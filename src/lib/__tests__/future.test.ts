import { describe, expect, it } from "vitest";
import { loanCost, loanYears, pickCost, readCosts, exampleCosts, type Cost } from "../costs";
import { comparePaths, debtFree, DEFAULT_PLAN, liveAbroad, projectPlan, readPlan, realOf, runsOut, savedOf, whereItWent } from "../future";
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
  it("leaves more abroad on more pay, and less when there are loans at home", () => {
    const at = (level: number, costs: Cost[]) => liveAbroad("AU", level, p, costs, DEFAULT_PLAN, a, 10).cash;
    expect(at(2, [])).toBeGreaterThan(at(1, []));
    expect(at(1, [cost("card", 50_000)])).toBeLessThan(at(1, []));
  });
});
