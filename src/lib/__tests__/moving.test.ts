import { describe, expect, it } from "vitest";
import { sumCosts, type Cost } from "../costs";
import { DEFAULT_PLAN, HORIZONS, liveAbroad, outgrown, standStill, type Ahead, type Plan } from "../future";
import { livesHere, needsThere, payToBeat, standing, waysAhead, withHike } from "../moving";
import { DEFAULT_PROFILE, salaryOf, withGross } from "../profile";
import { averagePay, costsAbroad, feelsLike, atTheBank, costThere, known, outcome, priced, samePay, TAXED, typicalPay, WORLD } from "../world";

const a: Ahead = { raise: 0.08, inflation: 0.05, epfReturn: 0.09 };
const plan: Plan = DEFAULT_PLAN;
const p = withGross(DEFAULT_PROFILE, 250_000);
const net = salaryOf(p).netMonthly;
const cost = (kind: Cost["kind"], value: number): Cost => ({ id: kind, kind, value, vat: 0 });
const costs = [cost("home", 50_000), cost("food", 50_000), cost("travel", 20_000)];

describe("pay that never rises", () => {
  it("buys less each year by exactly the price rise", () => {
    const list = standStill(p, costs, plan, 0.05);
    // Budget 2027 changes the tax after the first year, so pay is set against the second
    for (let k = 2; k <= 20; k++) expect(list[k].buys).toBeCloseTo(list[1].net / 1.05 ** k, 4);
    expect(list[0].costs).toBe(120_000);
    expect(list[20].costs).toBeCloseTo(120_000, 6);
  });
  it("finds the first year it no longer covers this life", () => {
    const list = standStill(p, costs, plan, 0.05);
    const year = outgrown(list)!;
    expect(list[year].buys).toBeLessThan(120_000);
    expect(list[year - 1].buys).toBeGreaterThanOrEqual(120_000 - 1);
    expect(outgrown(standStill(p, [cost("food", 1_000)], plan, 0.02))).toBeNull();
  });
  it("keeps loan payments the same in rupees", () => {
    const list = standStill(p, [cost("car", 40_000)], plan, 0.05);
    expect(list[10].costs).toBeCloseTo(40_000 / 1.05 ** 10, 6);
  });
});

describe("prices abroad", () => {
  it("agrees with what pay feels like", () => {
    for (const id of known) {
      if (id === "LK" || !priced(id)) continue;
      // 100 rupees' worth of life there, and back again
      expect(feelsLike(id, costThere(id, 100) * 12), id).toBeCloseTo(100, 6);
      expect(costsAbroad(id), id).toBeCloseTo(atTheBank(id, costThere(id, 100)) * 12, 6);
    }
    expect(known.filter((id) => !priced(id)).sort()).toEqual(["SD", "YE", "ZW"]);
  });
});

describe("pay you need abroad", () => {
  it("leaves you exactly level with staying", () => {
    for (const id of TAXED)
      for (const years of [5, 20] as const) {
        const stay = livesHere(p, costs, plan, a)[years];
        const pay = payToBeat(id, stay, p, costs, plan, a, years)!;
        const at = (k: number) => standing(liveAbroad(id, pay * k, p, costs, plan, a, years));
        expect(at(1.001), `${id} ${years}`).toBeGreaterThanOrEqual(standing(stay));
        expect(at(0.97), `${id} ${years}`).toBeLessThan(standing(stay));
      }
  });
  it("asks for enough to pay for life there and to be ahead", () => {
    for (const id of TAXED) {
      const o = needsThere(id, p, costs, plan, a, "professionals", 1);
      expect(o.ask).toBe(Math.max(o.cover, o.beat!));
      expect(outcome(id, o.same).keep / net, id).toBeCloseTo(1, 3);
      expect(o.usual).toBe(typicalPay(id, 1, "professionals"));
    }
  });
  it("counts loans here and money for the family", () => {
    const base = needsThere("AU", p, costs, plan, a, "professionals", 1);
    const more = needsThere("AU", p, [...costs, cost("car", 40_000), cost("family", 20_000)], plan, a, "professionals", 1);
    const share = (v: number) => outcome("AU", v).share * v;
    expect((share(more.cover) - share(base.cover)) * (WORLD.perUsd.LKR / WORLD.perUsd.AUD)).toBeCloseTo(60_000 * 12, -2);
  });
  it("works after tax where the tax rules are not known", () => {
    const o = needsThere("FJ", p, costs, plan, a, "professionals", 1);
    expect(o.gross).toBe(false);
    expect(o.beat).toBeNull();
    expect(o.same).toBeCloseTo(samePay("FJ", net), 6);
  });
  it("has official pay that makes sense", () => {
    for (const id of known) {
      const { min } = WORLD.countries[id];
      const average = averagePay(id);
      if (min && average) expect(min * 12, id).toBeLessThan(average * 1.4);
    }
  });
});

describe("stay, switch or move", () => {
  it.each(["AU", "AE", "IN", "GB", "JP"] as const)("finds the raise here that is as good as %s", (to) => {
    const pay = typicalPay(to, 1, "professionals");
    const { ways, match } = waysAhead(p, costs, plan, a, to, pay, 0.2);
    const goal = standing(ways.away[plan.years]);
    if (match === null) return expect(goal).toBeLessThanOrEqual(standing(ways.stay[plan.years]));
    expect(standing(livesHere(withHike(p, match), costs, plan, a)[plan.years]) / goal).toBeCloseTo(1, 3);
  });
  it("is better with a raise than without, at every distance", () => {
    const { ways } = waysAhead(p, costs, plan, a, "AU", typicalPay("AU", 1), 0.2);
    for (const h of HORIZONS) {
      expect(standing(ways.still[h])).toBeLessThan(standing(ways.stay[h]));
      expect(standing(ways.stay[h])).toBeLessThan(standing(ways.jump[h]));
    }
    expect(sumCosts(costs)).toBe(120_000);
  });
});
