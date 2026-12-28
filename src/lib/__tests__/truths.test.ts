import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, salaryOf, withGross } from "../profile";
import { creep, EPF_PAID, fundWorth, LAWS, nextHundred, oneOrTwo, underLaws, workFor, dearer, pricesUntil } from "../truths";
import { priceYears } from "../world";

const pay = (gross: number) => withGross(DEFAULT_PROFILE, gross);

describe("each tax law", () => {
  const tax = (id: string, yearly: number) => {
    const law = LAWS.find((k) => k.id === id)!;
    return Math.round((underLaws((yearly / 12) * dearer(law.year)).find((k) => k.id === id)!.tax) * 12);
  };
  // The running totals printed in the First Schedule of the Act
  it("matches the totals printed in the 2018 table", () => {
    expect(tax("2019", 1_200_000 + 600_000)).toBe(24_000);
    expect(tax("2019", 1_200_000 + 1_800_000)).toBe(144_000);
    expect(tax("2019", 1_200_000 + 3_000_000)).toBe(360_000);
    expect(tax("2019", 1_200_000 + 4_000_000)).toBe(600_000);
  });
  it("matches the totals printed in the 2020 table", () => {
    expect(tax("2021", 3_000_000 + 3_000_000)).toBe(180_000);
    expect(tax("2021", 3_000_000 + 6_000_000)).toBe(540_000);
  });
  it("adds the 2023 bands up", () => expect(tax("2023", 1_200_000 + 2_500_000)).toBe(450_000));
  it("agrees with the main calculator on today's law", () => {
    for (const gross of [100_000, 250_000, 900_000]) {
      const b = salaryOf(pay(gross));
      expect(underLaws(b.taxableMonthly).find((k) => k.id === "2026")!.tax).toBeCloseTo(b.apitMonthly, 0);
    }
  });
});

describe("the next hundred", () => {
  it.each([60_000, 160_000, 400_000, 2_000_000])("shares out exactly 100 at %i", (gross) => {
    const { all, more } = nextHundred(salaryOf(pay(gross)), 0.6, 0.5);
    for (const s of [all, more]) expect(s.retire + s.tax + s.vat + s.left).toBeCloseTo(100, 6);
    expect(more.left).toBeLessThanOrEqual(all.left + 1e-6);
  });
  it("comes to what a real raise leaves", () => {
    const [a, b] = [salaryOf(pay(400_000)), salaryOf(pay(401_000))];
    const { more } = nextHundred(a, 0.6, 0);
    const cost = (s: typeof a) => s.grossMonthly + s.totalEmployerContributionsMonthly;
    expect(more.left).toBeCloseTo(((b.netMonthly - a.netMonthly) / (cost(b) - cost(a))) * 100, 1);
  });
});

it("takes more each year when the bands stand still, and leaves less", () => {
  const list = creep(pay(400_000), 0.05);
  for (let i = 1; i < list.length; i++) {
    expect(list[i].share).toBeGreaterThan(list[i - 1].share);
    expect(list[i].net).toBeLessThan(list[i - 1].net);
  }
});

describe("the fund against prices", () => {
  it("has an interest rate for every year with final prices", () => {
    for (const y of priceYears("LK", 2021)) if (y.year <= pricesUntil) expect(EPF_PAID[y.year], String(y.year)).toBeDefined();
  });
  it("comes to about 165 rupees that buy about 91", () => {
    const end = fundWorth().at(-1)!;
    expect(end.year).toBe(2025);
    expect(end.rupees).toBeCloseTo(1.09 * 1.09 * 1.13 * 1.11 * 1.1075 * 100, 6);
    expect(end.buys).toBeGreaterThan(88);
    expect(end.buys).toBeLessThan(94);
  });
});

it("never leaves two smaller pays worse off", () => {
  for (const gross of [100_000, 200_000, 400_000, 3_000_000]) expect(oneOrTwo(pay(gross)).more).toBeGreaterThanOrEqual(0);
  // At the highest rate two people use every lower band twice
  expect(oneOrTwo(pay(100_000)).more).toBe(0);
});

it("splits the days of work without losing any", () => {
  const o = workFor(salaryOf(pay(400_000)), 150_000, 42_000)!;
  expect(o.price + o.taxes + o.income + o.savings).toBeCloseTo(o.all, 6);
  expect(workFor(salaryOf(pay(0)), 1, 1)).toBeNull();
});
