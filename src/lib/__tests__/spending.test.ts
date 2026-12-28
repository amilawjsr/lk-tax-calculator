import { describe, expect, it } from "vitest";
import { insidePrice, ITEM_IDS, ITEMS, landed, REVENUE, VAT, vatIn } from "../spending";
import { against, known, measure, MEASURES, STATE } from "../world";
import { DEFAULT_PROFILE, salaryOf } from "../profile";

describe("VAT in a price", () => {
  it("is 18 of every 118", () => {
    expect(118 * insidePrice(VAT)).toBeCloseTo(18);
    expect(vatIn(236_000, 0.5)).toBeCloseTo(18_000);
  });
});

describe("bringing goods in, by the sums in the Customs guide", () => {
  it("adds 28.575% to a phone or laptop", () => {
    // 5% port levy, then 20.5% of 110% of the value plus that levy
    for (const id of ["phone", "laptop"] as const) expect(landed(id, 100_000, 0).tax).toBeCloseTo(28_575);
  });
  it("adds 52.675% to a large TV", () => {
    expect(landed("tv", 100_000, 0).tax).toBeCloseTo(52_675);
  });
  it("charges the higher of the two where the guide gives a rate and an amount", () => {
    expect(landed("ac", 30_000, 0).charges).toMatchObject({ duty: 11_600, cess: 5_800 });
    expect(landed("ac", 100_000, 0).charges).toMatchObject({ duty: 20_000, cess: 10_000 });
  });
  it("puts excise on the value with a margin and the taxes before it", () => {
    // (115,000 + 20,000 + 10,000 + 5,000) x 25%
    expect(landed("washer", 100_000, 0).charges.excise).toBeCloseTo(37_500);
  });
  it("taxes a car by its engine, and only the value above the limit as luxury", () => {
    const c = landed("car", 6_000_000, 1_200).charges;
    expect(c).toMatchObject({ duty: 1_800_000, surcharge: 900_000, excise: 4_620_000, luxury: 1_000_000, port: 0 });
    expect(c.vat).toBeCloseTo((6_600_000 + 1_800_000 + 900_000 + 4_620_000) * 0.18);
    expect(landed("car", 4_000_000, 1_000).charges).toMatchObject({ excise: 2_450_000, luxury: 0 });
    expect(landed("car", 4_000_000, 700).charges.excise).toBe(1_992_000);
    expect(landed("ev", 6_000_000, 70).charges.excise).toBe(1_687_000);
  });
  it("stops the extra charge on vehicles after its last day", () => {
    expect(landed("car", 4_000_000, 1_000, new Date("2026-12-31T12:00:00+05:30")).charges.surcharge).toBe(600_000);
    expect(landed("car", 4_000_000, 1_000, new Date("2027-01-01T00:00:00+05:30")).charges.surcharge).toBe(0);
  });
  it("always adds up", () => {
    for (const id of ITEM_IDS) {
      const x = landed(id, ITEMS[id].price, ITEMS[id].size?.start ?? 0);
      expect(x.price + Object.values(x.charges).reduce((a, b) => a + b, 0)).toBeCloseTo(x.total);
      expect(x.tax).toBeGreaterThan(0);
    }
  });
});

describe("country figures", () => {
  const b = salaryOf(DEFAULT_PROFILE);
  it("has every measure for Sri Lanka, and enough countries beside it", () => {
    for (const m of MEASURES) {
      expect(measure("LK", m, b), m).not.toBeNull();
      expect(known.filter((id) => measure(id, m, b) !== null).length, m).toBeGreaterThan(45);
    }
  });
  it("matches the published rates", () => {
    expect(STATE.LK).toMatchObject({ vat: 18, health: 1.2, school: 1.7, duty: [5.7, 2021] });
    expect([STATE.GB?.vat, STATE.SG?.vat, STATE.AU?.vat, STATE.VN?.vat, STATE.AE?.vat]).toEqual([20, 9, 10, 10, 5]);
    // Tariffs there have moved too far since the last figures
    expect(STATE.US?.duty).toBeUndefined();
  });
  it("knows when lower is better", () => {
    expect(against(5, 18, "vat")).toBe(1);
    expect(against(5, 1.2, "health")).toBe(1);
    expect(against(20, 18, "vat")).toBe(-1);
  });
  it("leaves the gap in the report as a part of its own", () => {
    expect(Object.values(REVENUE.parts).reduce((a, v) => a + v, 0)).toBeCloseTo(REVENUE.now);
  });
  it("backs the claims on the report card", () => {
    const both = known.filter((id) => STATE[id]?.health !== undefined && STATE[id]?.school !== undefined);
    expect(both.length).toBe(174);
    expect(Math.round((1 - REVENUE.parts.income / REVENUE.now) * 100)).toBe(77);
  });
});
