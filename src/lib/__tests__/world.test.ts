import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, salaryOf, withGross } from "@/lib/profile";
import { DICTS } from "@/lib/i18n";
import map from "@/data/globe.json";
import {
  against, askFor, atTheBank, COUNTRIES, country, home, incomeOf, known, measure, median, members, outcome, PEER_IDS, pricesAhead, pricesNow, rankPlaces, REGION_IDS, TAXED,
  typicalPay, WORLD, type CountryId,
} from "@/lib/world";
import { chooseUsState, US_STATE_IDS, usCut, usState, shopTax, type UsStateId } from "@/lib/world";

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
  ["PL", [70844, 22.6], [105737, 24.4], [176581, 29.3]],
  ["CZ", [391778, 18.7], [584743, 21.3], [976521, 23.4]],
  ["HU", [5665176, 33.5], [8455487, 33.5], [14120663, 33.5]],
  ["GR", [17796, 21.1], [26562, 26.1], [44359, 33.0]],
];

describe("taxes abroad", () => {
  it.each(OECD)("%s is close to the OECD's own figures", (id, ...points) => {
    for (const [pay, taken] of points) {
      const cut = country(id).cut(pay);
      // Ours are 2026 rules against 2025 figures. Zurich and Poland also count a funded pension, which the OECD leaves out
      expect(Math.abs(((cut.tax + cut.social) / pay) * 100 - taken)).toBeLessThan(id === "CH" || id === "PL" ? 4 : 3);
    }
  });

  it("works out the United States by hand", () => {
    // 73,900 taxable after the 16,100 deduction: 1,240 + 4,560 + 23,500 at 22%
    const cut = usCut(90_000, "TX");
    expect(cut.tax).toBeCloseTo(1_240 + 4_560 + 5_170, 2);
    expect(cut.social).toBeCloseTo(90_000 * 0.0765, 2);
  });

  it("works out each state by hand", () => {
    const own = (pay: number, id: UsStateId) => usCut(pay, id).tax - usCut(pay, "TX").tax;
    // California: 84,100 taxable, less the 158 credit
    expect(own(90_000, "CA")).toBeCloseTo(114.56 + 314.02 + 628.16 + 998.22 + 1_255.92 + 827.979 - 158, 2);
    // New York: 82,000 taxable. State 4,269.75, city 3,053.49 less 63 and 180.12 of school credits
    expect(own(90_000, "NY")).toBeCloseTo(4_269.75 + 3_053.49 - 63 - 180.12, 2);
    // Above 157,650 the state takes 5.9% of everything: 192,000 taxable
    const city = 369.36 + 489.06 + 954.75 + 142_000 * 0.03876 - 63 - 20.52 - 180_000 * 0.00228;
    expect(own(200_000, "NY")).toBeCloseTo(192_000 * 0.059 + city, 2);
    expect(own(90_000, "NJ")).toBeCloseTo(280 + 262.5 + 175 + 1_933.75 + 891.8, 2);
    expect(own(90_000, "MA")).toBeCloseTo(83_600 * 0.05, 2);
    expect(own(90_000, "IL")).toBeCloseTo(87_075 * 0.0495, 2);
    for (const id of ["TX", "FL", "WA"] as const) expect(own(500_000, id)).toBe(0);
  });
  it("never leaves less for higher pay, in any state", () => {
    for (const id of US_STATE_IDS)
      for (let pay = 20_000; pay < 1_000_000; pay += 1_000) {
        // New York City's school credit really does end at 500,000
        if (id === "NY" && pay === 500_000) continue;
        const [a, b] = [usCut(pay, id), usCut(pay + 1_000, id)];
        expect(b.tax + b.social - a.tax - a.social, `${id} ${pay}`).toBeLessThan(1_000);
      }
  });
  it("follows the state that was picked", () => {
    expect(usState()).toBe("CA");
    expect(shopTax("US")).toBe(9.03);
    const before = outcome("US", 90_000).keep;
    chooseUsState("TX");
    expect(outcome("US", 90_000).keep).toBeGreaterThan(before);
    expect(shopTax("US")).toBe(8.2);
    chooseUsState("CA");
  });

  it("follows the newest rules", () => {
    // Portugal, November 2026: 20,000 less the 4,587.09 standard deduction
    const pt = 8_342 * 0.122 + 4_245 * 0.152 + (20_000 - 4_587.09 - 12_587) * 0.207;
    expect(country("PT").cut(20_000).tax).toBeCloseTo(pt, 0);
    // Brazil at 72,000: a fifth off, 6,936.77 by the table, less the 2026 cut
    const br = 4_774.2 * 0.075 + 11_092.8 * 0.15 + 10_963.56 * 0.225 + (57_600 - 55_976.16) * 0.275;
    expect(country("BR").cut(72_000).tax).toBeCloseTo(br - (8_429.73 - 0.095575 * 72_000), 0);
    // Italy gives 1,200 back on low pay, never on 20,000 or more
    expect(country("IT").cut(14_000).tax).toBe(0);
    // Spain's solidarity charge starts above the cap
    expect(country("ES").cut(62_000).social).toBeCloseTo(61_214.4 * 0.065 + 785.6 * 0.0019, 2);
  });

  it("works out Sri Lanka's peers by hand", () => {
    // Vietnam, 30m a month: 2.85m insurance and the 15.5m allowance leave 11.65m, taxed 0.5m + 0.165m
    const vn = country("VN").cut(360_000_000);
    expect(vn.social).toBeCloseTo(2_850_000 * 12, 0);
    expect(vn.tax).toBeCloseTo(665_000 * 12, 0);
    // India: no tax until 1,275,000, then no more than the extra pay
    expect(country("IN").cut(1_275_000).tax).toBe(0);
    expect(country("IN").cut(1_285_000).tax).toBeCloseTo(10_000 * 1.04, 0);
    // Philippines: PwC gives 51,000 as the most a foreign employee pays in
    expect(country("PH").cut(5_000_000).social).toBeCloseTo(51_000, 0);
    // Pakistan's own table: 116,000 at 2.2m
    expect(country("PK").cut(2_200_000).tax).toBeCloseTo(116_000, 0);
    // Malaysia's own table: 9,400 on 100,000 taxable
    expect(country("MY").cut(109_000 / 0.98).tax).toBeCloseTo(9_400, 0);
    // Brazil: nothing due on 5,000 a month
    expect(country("BR").cut(60_000).tax).toBe(0);
    // Cyprus: 30,000 less 3,435 insurance is 4,565 above the free 22,000
    expect(country("CY").cut(30_000).tax).toBeCloseTo(4_565 * 0.2, 0);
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
    expect(known.length).toBeGreaterThan(190);
    for (const id of known) {
      expect(WORLD.countries[id].ppp, id).toBeGreaterThan(0);
      expect(incomeOf(id), id).toBeGreaterThan(0);
      expect(Number.isFinite(pricesNow(id).rate + pricesAhead(id)), id).toBe(true);
    }
    for (const id of TAXED) {
      expect(typicalPay(id, 1), id).toBeGreaterThan(0);
      expect(atTheBank(id, 1_000), id).toBeGreaterThan(0);
    }
  });

  it("puts every country in one region, on the map and named in three languages", () => {
    expect(REGION_IDS.flatMap(members).sort()).toEqual(known.filter((id) => id !== "LK").sort());
    for (const id of known) expect((map as Record<string, number[]>)[id]?.length, id).toBeGreaterThan(1);
    for (const g of PEER_IDS) expect(members(g).length, g).toBeGreaterThan(5);
    for (const [lang, d] of Object.entries(DICTS)) {
      for (const id of known) {
        expect(d.place[id], `${lang} ${id}`).toBeTruthy();
        if (lang !== "en") expect(d.place[id], `${lang} ${id}`).not.toMatch(/[A-Za-z]/);
      }
    }
  });

  it("knows which way is better", () => {
    expect(against(300, 100, "income")).toBe(1);
    expect(against(2, 9, "prices")).toBe(1);
    expect(against(12, 9, "prices")).toBe(-1);
    expect(against(0.801, 0.8, "tax")).toBe(0);
    expect(median([5, 1, 9])).toBe(5);
    expect(median([1, 3])).toBe(2);
    // Vietnam: a little richer than Sri Lanka, with slower price rises
    expect(measure("VN", "income", b)! / measure("LK", "income", b)!).toBeCloseTo(WORLD.countries.VN.income / WORLD.countries.LK.income, 6);
  });

  it("asks for pay that buys the same as now", () => {
    for (const id of TAXED) expect(outcome(id, askFor(id, b.netMonthly)).keep / b.netMonthly, id).toBeCloseTo(1, 2);
  });

  it("ranks by what matters to you", () => {
    const top = (p: Parameters<typeof rankPlaces>[0]) => rankPlaces(p, 1, home(b));
    expect(top("tax")[0].share).toBe(1);
    const most = Math.max(...top("pay").map((o) => o.keep));
    expect(top("pay")[0].keep).toBe(most);
    for (const o of top("balanced")) expect(o.total).toBeLessThanOrEqual(100.001);
  });
});
