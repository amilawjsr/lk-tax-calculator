import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, salaryOf, withGross } from "@/lib/profile";
import { ALL, askFor, atTheBank, COUNTRIES, country, home, outcome, pricesAhead, pricesNow, rankPlaces, REGIONS, typicalPay, WORLD, type CountryId } from "@/lib/world";

/**
 * OECD Taxing Wages 2026: yearly pay of a single worker on 67%, 100% and 167% of the average wage in 2025,
 * and the share taken by income tax plus employee social contributions.
 */
type Point = [pay: number, taken: number];
const OECD: Array<[CountryId, Point, Point, Point]> = [
  ["GB", [37508, 18.6], [55982, 23.1], [93490, 30.7]],
  ["AU", [72811, 19.4], [108674, 23.5], [181485, 28.7]],
  ["NZ", [55658, 15.1], [83073, 20.8], [138731, 25.7]],
  ["CA", [61908, 22.1], [92400, 25.6], [154309, 31.1]],
  ["JP", [3821035, 20.6], [5703038, 22.6], [9524074, 27.0]],
  ["KR", [38022363, 13.3], [56749796, 16.5], [94772160, 20.9]],
  ["DE", [44689, 34.1], [66700, 38.7], [111389, 42.3]],
  ["CH", [67478, 15.0], [100714, 18.1], [168193, 22.9]],
  ["IE", [40372, 16.1], [60257, 25.1], [100630, 35.5]],
  ["NL", [46249, 18.3], [69028, 27.9], [115277, 37.2]],
  ["FR", [30796, 23.7], [45964, 28.0], [76760, 33.8]],
  ["ES", [21894, 18.9], [32678, 23.5], [54572, 29.7]],
  ["IT", [24517, 19.1], [36593, 28.6], [61111, 39.9]],
  ["PT", [16250, 20.9], [24253, 24.9], [40504, 32.2]],
  ["AT", [42246, 26.9], [63053, 32.5], [105300, 37.1]],
  ["BE", [41773, 31.5], [62348, 39.5], [104121, 47.4]],
  ["SE", [373225, 19.6], [557053, 22.6], [930279, 32.7]],
  ["DK", [359837, 32.5], [537071, 35.3], [896908, 41.6]],
  ["NO", [537135, 23.5], [801695, 28.1], [1338830, 35.1]],
  ["FI", [37159, 22.6], [55462, 30.7], [92621, 38.8]],
];

describe("taxes abroad", () => {
  it.each(OECD)("%s is close to the OECD's own figures", (id, ...points) => {
    for (const [pay, taken] of points) {
      const cut = country(id).cut(pay);
      // Ours are 2026 rules against 2025 figures. Zurich also counts the work pension, which the OECD leaves out
      expect(Math.abs(((cut.tax + cut.social) / pay) * 100 - taken)).toBeLessThan(id === "CH" ? 4 : 3);
    }
  });

  it("works out the United States by hand", () => {
    // 73,900 taxable after the 16,100 deduction: 1,240 + 4,560 + 23,500 at 22%
    const cut = country("US").cut(90_000);
    expect(cut.tax).toBeCloseTo(1_240 + 4_560 + 5_170, 2);
    expect(cut.social).toBeCloseTo(90_000 * 0.0765, 2);
  });

  it("never takes more than the pay, or less than nothing", () => {
    for (const { id, cut } of COUNTRIES) {
      const average = typicalPay(id, 1);
      for (let k = 0; k <= 80; k++) {
        const pay = (average * k) / 8;
        const { tax, social } = cut(pay);
        expect(tax, id).toBeGreaterThanOrEqual(0);
        expect(social, id).toBeGreaterThanOrEqual(0);
        expect(tax + social, id).toBeLessThanOrEqual(pay);
      }
    }
  });
});

describe("comparing countries", () => {
  const b = salaryOf(withGross(DEFAULT_PROFILE, 400_000));

  it("has every figure for every country", () => {
    for (const id of ["LK", ...ALL] as const) {
      expect(WORLD.countries[id].ppp, id).toBeGreaterThan(0);
      expect(Number.isFinite(pricesNow(id).rate + pricesAhead(id)), id).toBe(true);
    }
    for (const id of ALL) {
      expect(typicalPay(id, 1), id).toBeGreaterThan(0);
      expect(atTheBank(id, 1_000), id).toBeGreaterThan(0);
    }
    expect(new Set(Object.values(REGIONS).flat()).size).toBe(ALL.length);
  });

  it("asks for pay that buys the same as now", () => {
    for (const id of ALL) expect(outcome(id, askFor(id, b.netMonthly)).keep / b.netMonthly, id).toBeCloseTo(1, 2);
  });

  it("ranks by what matters to you", () => {
    const top = (p: Parameters<typeof rankPlaces>[0]) => rankPlaces(p, 1, home(b));
    expect(top("tax")[0].share).toBe(1);
    const most = Math.max(...top("pay").map((o) => o.keep));
    expect(top("pay")[0].keep).toBe(most);
    for (const o of top("balanced")) expect(o.total).toBeLessThanOrEqual(100.001);
  });
});
