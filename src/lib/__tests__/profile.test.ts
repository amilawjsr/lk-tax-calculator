import { describe, expect, it } from "vitest";
import { findMoves, sorted } from "../moves";
import {
  DEFAULT_PROFILE,
  NO_EXTRAS,
  breakEvenRaise,
  compareContracts,
  computeYear,
  grossForNet,
  projectHorizon,
  salaryOf,
  withGross,
  type Extras,
  type Profile,
} from "../profile";

const at = (basic: number, extras: Partial<Extras> = {}, rest: Partial<Profile> = {}): Profile => ({
  ...DEFAULT_PROFILE,
  ...rest,
  basic,
  extras: { ...NO_EXTRAS, ...extras },
});

describe("Budget 2027 against today", () => {
  // Published monthly savings, reported consistently by several tax firms
  it.each([
    [150_000, 0],
    [200_000, 750],
    [250_000, 1_750],
    [300_000, 5_250],
    [400_000, 13_750],
    [500_000, 15_750],
    [2_000_000, 15_750],
  ])("saves the published amount at %i", (gross, saving) => {
    const p = at(gross);
    expect(salaryOf(p, "now").apitMonthly - salaryOf(p, "2027").apitMonthly).toBeCloseTo(saving, 2);
  });
});

describe("The whole year", () => {
  it("matches the monthly engine for a salary on its own", () => {
    for (const g of [90_000, 260_000, 400_000, 1_500_000]) {
      const p = at(g);
      const y = computeYear(p);
      expect(y.totalTax).toBeCloseTo(salaryOf(p).apitAnnual, 4);
      expect(y.balance).toBeCloseTo(0, 4);
      expect(y.needsReturn).toBe(false);
    }
  });

  it("matches the foreign regime when that is the only income", () => {
    const p = at(500_000, {}, { mode: "foreign" });
    expect(computeYear(p).totalTax).toBeCloseTo(540_000, 4);
    expect(computeYear(p, "2027").totalTax).toBeCloseTo(salaryOf(p, "2027").apitAnnual, 4);
  });

  it("caps foreign income at 15% on top of a salary", () => {
    const base = computeYear(at(400_000)).totalTax;
    const mixed = computeYear(at(400_000, { foreign: 1_000_000 }));
    expect(mixed.totalTax - base).toBeCloseTo(150_000, 4);
  });

  it("lets foreign income use whatever relief and low band a small salary leaves", () => {
    // 1.2M salary leaves 600k of relief, then 1M at 6%, then the ceiling
    const y = computeYear(at(100_000, { foreign: 2_000_000 }));
    expect(y.totalTax).toBeCloseTo(60_000 + 400_000 * 0.15, 4);
  });

  it("taxes interest at the top rate and credits the 10% already taken", () => {
    const y = computeYear(at(400_000, { interest: 500_000 }));
    expect(y.balance).toBeCloseTo(500_000 * (0.36 - 0.1), 4);
    expect(y.needsReturn).toBe(true);
  });

  it("gives rent its 25% relief and credits withholding only above LKR 100,000 a month", () => {
    const small = computeYear(at(400_000, { rentMonthly: 100_000 }));
    expect(small.balance).toBeCloseTo(1_200_000 * 0.75 * 0.36, 4);
    const large = computeYear(at(400_000, { rentMonthly: 150_000 }));
    expect(large.balance).toBeCloseTo(1_800_000 * (0.75 * 0.36 - 0.1), 4);
  });

  it("keeps dividends and gains outside the bands", () => {
    const y = computeYear(at(100_000, { dividends: 200_000, gain: 1_000_000 }));
    expect(y.totalTax).toBeCloseTo(30_000 + 150_000, 4);
    expect(y.balance).toBeCloseTo(150_000, 4);
    expect(computeYear(at(100_000, { gain: 50_000 })).totalTax).toBe(0);
  });

  it("caps solar relief and donations", () => {
    const base = computeYear(at(500_000)).totalTax;
    const y = computeYear(at(500_000, { solar: 2_000_000, donation: 500_000 }));
    expect(y.reliefs.solar).toBe(600_000);
    expect(y.reliefs.donation).toBe(75_000);
    expect(base - y.totalTax).toBeCloseTo(675_000 * 0.36, 4);
  });

  it("limits donations to a third of taxable income", () => {
    const y = computeYear(at(160_000, { donation: 75_000 }));
    expect(y.reliefs.donation).toBeCloseTo(40_000, 4);
  });
});

describe("Planning tools", () => {
  it("keeps the pay mix when gross changes", () => {
    const p = withGross({ ...at(200_000), variable: 100_000 }, 600_000);
    expect([p.basic, p.variable]).toEqual([400_000, 200_000]);
    expect(withGross(at(0), 90_000).basic).toBe(90_000);
  });

  it("finds the gross behind a take-home target, loans included", () => {
    const p = { ...at(300_000), variable: 50_000, exempt: 10_000, other: 20_000 };
    const gross = grossForNet(p, 400_000);
    expect(salaryOf(withGross(p, gross)).netMonthly).toBeCloseTo(400_000, 0);
    expect(grossForNet(at(0), 138_000)).toBeCloseTo(150_000, 0);
  });

  it("needs a raise above inflation once tax bites", () => {
    expect(breakEvenRaise(at(400_000), 0.1)).toBeGreaterThan(0.1);
    expect(breakEvenRaise(at(100_000), 0.1)).toBeCloseTo(0.1, 6);
  });

  it("projects real pay and an EPF pot", () => {
    const pts = projectHorizon(at(100_000), {
      raise: 0.05,
      inflation: 0.05,
      switchYear: null,
      switchBump: 0,
      epfReturn: 0,
      livingCosts: 50_000,
    });
    expect(pts).toHaveLength(11);
    expect(pts[5].real).toBeCloseTo(pts[0].real, 4);
    expect(pts[1].pot).toBeCloseTo(276_000, 4);
    expect(pts[10].pot).toBeCloseTo(pts[10].paidIn, 4);
  });

  it("splits one budget three ways without losing a rupee", () => {
    for (const o of compareContracts(460_000, "now")) {
      expect(o.inHand + o.savings + o.tax).toBeCloseTo(460_000, 4);
    }
  });
});

describe("Moves", () => {
  it("ranks by value and never suggests a zero", () => {
    for (const p of [
      at(60_000),
      at(150_000),
      at(400_000, { bonus: 800_000, interest: 200_000 }),
      { ...at(3_000_000), variable: 200_000 },
      at(700_000, {}, { mode: "foreign" }),
      at(300_000, {}, { epf: false, year: "2027" }),
    ]) {
      const values = findMoves(p, 0.06).map((m) => m.value);
      expect(values.length).toBeGreaterThan(0);
      expect(values.every((v) => v > 1)).toBe(true);
      expect(values).toEqual([...values].sort((a, b) => b - a));
    }
  });

  it("tells what follows from the pay apart from what only some people do", () => {
    const [mine, maybe] = sorted(findMoves(at(400_000), 0.06));
    expect(mine.map((m) => m.id)).toEqual(["raise", "budget"]);
    expect(maybe.map((m) => m.id)).toEqual(["claims", "donation", "solar"]);
    // A tax cut never pays for the whole of what was spent
    for (const m of maybe) if (m.spend) expect(m.value).toBeLessThan(m.spend / 2);
  });

  it("offers nothing without income", () => {
    expect(findMoves(at(0), 0.06)).toEqual([]);
  });
});
