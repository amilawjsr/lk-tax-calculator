import { describe, expect, it } from "vitest";
import { upcomingDates } from "@/lib/dates";
import { DEFAULT_PROFILE, salaryOf, withGross } from "@/lib/profile";
import { apportion, columnScene, flowScene, ringScene, stairScene, taxFreedomDate, yearScene, type Scene } from "../scenes";

const rect = { x: 0, y: 0, w: 800, h: 600 };
const count = (s: Scene, kind: string) => s.dots.filter((d) => d.kind === kind).length;

describe("pictures match the money", () => {
  it("shares dots out without losing any", () => {
    expect(apportion([1, 1, 1], 100).reduce((a, b) => a + b)).toBe(100);
    expect(apportion([0, 0], 100)).toEqual([0, 0]);
  });

  for (const gross of [60_000, 250_000, 400_000, 3_000_000]) {
    const b = salaryOf(withGross(DEFAULT_PROFILE, gross));

    it(`draws tax to scale at ${gross}`, () => {
      const ring = ringScene(rect, b);
      expect(count(ring, "tax") / ring.dots.length).toBeCloseTo(b.effectiveTaxRate, 2);

      const flow = flowScene(rect, b);
      expect(count(flow, "keep") / flow.dots.length).toBeCloseTo(b.netMonthly / b.totalCtcMonthly, 2);

      expect(yearScene(rect, b).dots).toHaveLength(365);
      expect(yearScene({ ...rect, w: 340 }, b).dots).toHaveLength(365);

      // The steps are drawn against a 40% ceiling
      const stairs = stairScene(rect, b.slabs.map((s) => ({ amount: s.monthlyTaxableInSlab, rate: s.rate, name: s.label })));
      expect((count(stairs, "tax") / stairs.dots.length) * 0.4).toBeCloseTo(b.apitMonthly / b.taxableMonthly, 1);
    });
  }

  it("keeps column heights in proportion", () => {
    const col = (id: string, value: number) => ({ id, label: id, segs: [{ kind: "keep" as const, value, text: "" }] });
    const s = columnScene(rect, [col("a", 100), col("b", 50)]);
    const left = s.dots.filter((d) => d.at === "spot" && d.x < 400).length;
    expect(left / s.dots.length).toBeCloseTo(2 / 3, 1);
  });
});

describe("dates", () => {
  it("counts tax days from 1 April", () => {
    expect(taxFreedomDate(1)).toBe("1 Apr");
    expect(taxFreedomDate(46)).toBe("16 May");
  });

  it("puts the soonest date first and rolls past ones to next year", () => {
    const list = upcomingDates(new Date(2026, 11, 27), true);
    expect(list[0]).toMatchObject({ id: "q3", days: 50 });
    expect(list.every((d) => d.days >= 0 && d.days < 366)).toBe(true);
    expect(upcomingDates(new Date(2026, 3, 1), false)[0]).toMatchObject({ id: "new", days: 0 });
  });
});
