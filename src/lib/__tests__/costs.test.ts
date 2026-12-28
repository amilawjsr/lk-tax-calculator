import { describe, expect, it } from "vitest";
import { costsOf, DEFAULT_TUNING, settled } from "@/components/stages";
import { exampleCosts, readCosts, sumCosts, vatOf, type Cost } from "../costs";

const cost = (value: number, vat: number): Cost => ({ id: `${value}`, kind: "other", value, vat });

describe("the user's own costs", () => {
  it("starts from an example that adds up to the share spent", () => {
    expect(Math.abs(sumCosts(exampleCosts(200_000)) - 200_000)).toBeLessThan(500);
    expect(Math.abs(sumCosts(costsOf(DEFAULT_TUNING, 300_000)) - 300_000 * DEFAULT_TUNING.living)).toBeLessThan(500);
  });

  it("finds the VAT inside a price", () => {
    expect(vatOf(cost(118_000, 1))).toBeCloseTo(18_000);
    expect(vatOf(cost(118_000, 0.5))).toBeCloseTo(9_000);
    expect(vatOf(cost(118_000, 0))).toBe(0);
  });

  it("carries them into the other views", () => {
    const t = settled({ ...DEFAULT_TUNING, costs: [cost(50_000, 0), cost(150_000, 1)] }, 400_000);
    expect(t.living).toBeCloseTo(0.5);
    expect(t.vatShare).toBeCloseTo(0.75);
    expect(settled({ ...DEFAULT_TUNING, costs: [] }, 400_000)).toMatchObject({ living: 0, vatShare: 0 });
  });

  it("reads back what was kept, and ignores anything broken", () => {
    const list = [{ ...cost(5_000, 0.5), name: "Gym" }];
    expect(readCosts(JSON.stringify(list))).toEqual(list);
    expect(readCosts(null)).toBeNull();
    expect(readCosts("{oops")).toBeNull();
    expect(readCosts(JSON.stringify([{ id: "x", kind: "nope", value: 5, vat: 1 }, { id: "y", kind: "food", value: -5, vat: 1 }]))).toEqual([]);
  });
});
