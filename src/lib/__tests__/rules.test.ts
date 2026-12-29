import { describe, expect, it } from "vitest";
import { hasTreaty, MOVES, whoTaxes } from "../border";
import { exampleCosts } from "../costs";
import { DEFAULT_PLAN, OUTLOOKS, projectPlan, realOf, strayed } from "../future";
import { mustFile } from "../filing";
import { endTax, gratuity } from "../leaving";
import { DEFAULT_PROFILE, NO_EXTRAS, salaryOf } from "../profile";
import { CHECKED, dayInSriLanka, planned, rule, ruleOn, RULE_IDS, RULES, SOURCES } from "../rules";
import { readSlots, writeSlots, type Slots } from "../saved";
import { TAXED, typicalPay, WORK } from "../world";
import { FRESH, step } from "@/components/undo";
import { findings } from "../../../scripts/alert.mjs";

describe("the list of tax rules", () => {
  it("has a source and tidy dates for each", () => {
    for (const id of RULE_IDS)
      for (const r of RULES[id]) {
        expect(SOURCES[r.source].url).toMatch(/^https:/);
        for (const day of [r.from, r.to]) if (day) expect(new Date(day).toISOString().slice(0, 10)).toBe(day);
      }
  });
  it("never has two laws on one day", () => {
    for (const id of RULE_IDS) {
      const law = RULES[id].filter((r) => !r.plan);
      law.slice(1).forEach((r, i) => expect(r.from! > (law[i].to ?? "9999"), id).toBe(true));
    }
  });
  it("picks the law of the day, and never a plan", () => {
    expect(ruleOn("capitalGains", "2026-06-02")?.value).toBe(0.1);
    expect(ruleOn("capitalGains", "2026-06-03")?.value).toBe(0.15);
    expect(ruleOn("relief", "2027-05-01")?.value).toBe(1_800_000);
    expect(planned("relief")).toBe(1_950_000);
    expect(ruleOn("carSurcharge", "2026-12-31")?.value).toBe(0.5);
    expect(ruleOn("carSurcharge", "2027-01-01")).toBeNull();
    for (const id of RULE_IDS) expect(rule(id)).toBeGreaterThan(0);
    expect(CHECKED).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  it("counts days as Sri Lanka does", () => {
    expect(dayInSriLanka(new Date("2026-12-31T18:29:00Z"))).toBe("2026-12-31");
    expect(dayInSriLanka(new Date("2026-12-31T18:31:00Z"))).toBe("2027-01-01");
  });
});

describe("telling the owner", () => {
  const rules = `export const CHECKED = "2026-12-29";\n  capitalGains: [{ value: 0.1, to: "2026-06-02" }, { value: 0.15, from: "2026-06-03" }],\n  carSurcharge: [{ value: 0.5, to: "2026-12-31" }],\n`;
  it("speaks up about a failed source, an old check and a rule near its end", () => {
    expect(findings([], rules, "2026-12-01")).toEqual([]);
    expect(findings([{ step: "rates", why: "503" }], rules, "2026-12-01")[0]).toContain("rates");
    expect(findings([], rules, "2026-12-29").join()).toContain("carSurcharge");
    expect(findings([], rules, "2027-03-01").join()).toContain("last checked");
  });
});

describe("leaving a job", () => {
  it("pays gratuity from five full years", () => {
    expect(gratuity(DEFAULT_PROFILE, 4)).toMatchObject({ due: false, kept: 0 });
    expect(gratuity(DEFAULT_PROFILE, 5)).toMatchObject({ due: true, earned: 1_000_000, tax: 0, kept: 1_000_000 });
    expect(gratuity({ ...DEFAULT_PROFILE, fixed: 100_000, variable: 50_000 }, 10).earned).toBe(2_500_000);
  });
  it("taxes it in the steps of the return guide", () => {
    expect(endTax(10_000_000)).toBe(0);
    expect(endTax(20_000_000)).toBe(600_000);
    expect(endTax(30_000_000)).toBe(1_800_000);
  });
});

describe("who files", () => {
  const p = DEFAULT_PROFILE;
  it("knows from the numbers and from what is tapped", () => {
    expect(mustFile(p, {}).answer).toBe("no");
    expect(mustFile(p, { left: true }).answer).toBe("refund");
    expect(mustFile(p, { left: true, two: true }).answer).toBe("yes");
    expect(mustFile({ ...p, extras: { ...NO_EXTRAS, interest: 5_000 } }, {}).answer).toBe("no");
    expect(mustFile({ ...p, extras: { ...NO_EXTRAS, interest: 5_001 } }, {}).why).toEqual(["interest"]);
    expect(mustFile({ ...p, mode: "foreign" }, {}).answer).toBe("yes");
    expect(mustFile({ ...p, extras: { ...NO_EXTRAS, rentMonthly: 9 } }, { rent: false }).answer).toBe("no");
  });
});

describe("working abroad", () => {
  it("shares each 100 without losing any", () => {
    for (const id of TAXED)
      for (const kind of MOVES) {
        const o = whoTaxes(kind, id, typicalPay(id, 1, WORK[0]), DEFAULT_PROFILE);
        expect(o.here + o.there + o.left).toBeCloseTo(100);
        expect(Math.min(o.here, o.there, o.left)).toBeGreaterThanOrEqual(0);
        expect(o.here).toBeLessThanOrEqual(15);
      }
  });
  it("takes nothing here from a long contract, and only here from work online", () => {
    expect(whoTaxes("contract", "AU", 90_000, DEFAULT_PROFILE).here).toBe(0);
    const online = whoTaxes("online", "AU", 90_000, DEFAULT_PROFILE);
    expect(online.there).toBe(0);
    expect(online.here).toBeCloseTo(salaryOf({ ...DEFAULT_PROFILE, mode: "foreign", epf: false }).effectiveTaxRate * 100);
  });
  it("leaves limited treaties out", () => {
    expect([hasTreaty("AU"), hasTreaty("GB"), hasTreaty("HK"), hasTreaty("SA")]).toEqual([true, true, false, false]);
  });
});

describe("three futures", () => {
  it("go from bad to good", () => {
    const [bad, mid, good] = OUTLOOKS.map((o) => realOf(projectPlan(DEFAULT_PROFILE, exampleCosts(180_000), DEFAULT_PLAN, strayed({ raise: 0.08, inflation: 0.05, epfReturn: 0.09 }, o))[10]).all);
    expect(bad).toBeLessThan(mid);
    expect(mid).toBeLessThan(good);
    expect(strayed({ raise: 0, inflation: 0, epfReturn: 0.09 }, "bad").raise).toBe(0);
  });
});

describe("saved plans", () => {
  it("come back as they were, and survive nonsense", () => {
    const slots: Slots = [{ name: "New job", profile: { ...DEFAULT_PROFILE, basic: 555_000 }, costs: exampleCosts(100_000), plan: { ...DEFAULT_PLAN, years: 20 }, raise: 0.1 }, null];
    const back = readSlots(writeSlots(slots));
    expect(back[0]).toMatchObject({ name: "New job", profile: { basic: 555_000 }, plan: { years: 20 }, raise: 0.1 });
    expect(back[0]?.costs).toHaveLength(slots[0]!.costs!.length);
    expect(back[1]).toBeNull();
    expect(writeSlots([null, null])).toBeNull();
    for (const bad of [null, "", "{", "7", '[1,"x"]', '[{"pay":"%%%"}]', '[{"name":5,"pay":"basic=1","costs":"no","plan":[]}]']) expect(() => readSlots(bad)).not.toThrow();
  });
});

describe("undo", () => {
  it("steps back, takes one slide as one step, and forgets what was loaded", () => {
    const pay = (basic: number, at: number) => ({ do: "profile", to: { ...DEFAULT_PROFILE, basic }, at }) as const;
    let s = step(FRESH, { do: "load", to: (w) => ({ ...w, profile: { ...w.profile, basic: 1 } }) });
    expect(s.past).toHaveLength(0);
    for (const [v, at] of [[2, 1000], [3, 1100], [4, 1200], [9, 5000]]) s = step(s, pay(v, at));
    expect(s.past.map((w) => w.profile.basic)).toEqual([1, 4]);
    expect(step(s, pay(9, 9000))).toBe(s);
    s = step(step(s, { do: "undo" }), { do: "undo" });
    expect(s.now.profile.basic).toBe(1);
    expect(step(s, { do: "undo" })).toBe(s);
  });
});
