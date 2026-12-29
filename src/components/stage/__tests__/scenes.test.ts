import { known, priced, WORLD, taxed, type PlaceId } from "@/lib/world";
import { COST_IDS, COST_KINDS, type Cost } from "@/lib/costs";
import { describe, expect, it } from "vitest";
import { upcomingDates } from "@/lib/dates";
import { DEFAULT_PROFILE, salaryOf, withGross } from "@/lib/profile";
import { DICTS } from "@/lib/i18n/all";
import { type Lang } from "@/lib/i18n";
import { glossary } from "../../Help";
import { detailOf } from "../../details";
import { DEFAULT_TUNING, buildStage, settled, stageIds } from "../../stages";
import { apportion, columnScene, onBall, paydayScene, stairScene, taxFreedomDate, yearScene, type Scene, topicAt } from "../scenes";

const en = DICTS.en;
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
      const day = paydayScene(rect, b, en);
      expect(count(day, "keep") / day.dots.length).toBeCloseTo(b.takeHomeRatio, 2);
      // Every dot lands inside the picture, and tax leaves before your share does
      for (const dot of day.dots) if (dot.at === "spot") expect(dot.y).toBeGreaterThan(100);
      expect(yearScene(rect, b, en).dots).toHaveLength(365);
      expect(yearScene({ ...rect, w: 340 }, b, en).dots).toHaveLength(365);

      // The steps are drawn against a 40% ceiling
      const stairs = stairScene(rect, b.slabs.map((s) => ({ amount: s.monthlyTaxableInSlab, rate: s.rate, name: s.label })), en);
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

describe("the globe", () => {
  it("puts what it faces in the middle and the far side behind", () => {
    const ball = { cx: 100, cy: 100, R: 50 };
    const front = onBall(ball, 80, 12, { lon: 80, lat: 12 });
    expect([front.x, front.y, front.z].map(Math.round)).toEqual([100, 100, 50]);
    expect(onBall(ball, -100, -12, { lon: 80, lat: 12 }).z).toBeCloseTo(-50);
    // East is to the right, north is up
    expect(onBall(ball, 110, 12, { lon: 80, lat: 12 }).x).toBeGreaterThan(110);
    expect(onBall(ball, 80, 50, { lon: 80, lat: 12 }).y).toBeLessThan(80);
  });
});

describe("dates", () => {
  it("counts tax days from 1 April", () => {
    expect(taxFreedomDate(1, en)).toBe("1 Apr");
    expect(taxFreedomDate(46, en)).toBe("16 May");
  });

  it("puts the soonest date first and rolls past ones to next year", () => {
    const list = upcomingDates(new Date(2026, 11, 27), true, en);
    expect(list[0]).toMatchObject({ id: "q3", days: 50 });
    expect(list.every((d) => d.days >= 0 && d.days < 366)).toBe(true);
    expect(upcomingDates(new Date(2026, 3, 1), false, en)[0]).toMatchObject({ id: "new", days: 0 });
  });
});

describe("three languages", () => {
  const script: Record<Lang, RegExp> = { en: /[A-Za-z]/, si: /[\u0D80-\u0DFF]/, ta: /[\u0B80-\u0BFF]/ };
  // Names and units that stay in Latin letters everywhere
  const shared = new RegExp(`EPF|ETF|APIT|PPP|API|PDF|PNG|JPG|WebP|Gemini|AI|LKR|${known.map((k) => WORLD.places[k].currency).join("|")}|MB|KB|T10|TIN|[kM]\\b`, "g");
  const today = new Date(2026, 11, 27);

  for (const lang of Object.keys(DICTS) as Lang[]) {
    const d = DICTS[lang];
    it.each([60_000, 160_000, 400_000, 2_000_000])(`says every stage in ${lang}, with one bold part, at %i`, (gross) => {
      {
        for (const mode of ["employee", "foreign"] as const) {
          const p = { ...withGross(DEFAULT_PROFILE, gross), mode };
          const b = salaryOf(p);
          for (const id of stageIds(p, b)) {
            const view = buildStage(id, p, b, DEFAULT_TUNING, today, d);
            expect(view.title.split("*"), `${id} title`).toHaveLength(3);
            const words = [view.title, view.note ?? "", ...(view.legend ?? []).map((l) => l.text)];
            expect(words.join(" "), id).not.toMatch(/undefined|NaN|Infinity/);
            for (const text of words.filter(Boolean)) {
              if (lang !== "en") expect(text.replace(shared, ""), id).not.toMatch(/[A-Za-z]/);
            }
            expect(view.title, id).toMatch(script[lang]);
            // Every part that can be tapped has a card, with somewhere to go from it
            const drawn = view.scene(rect);
            // The river opens editors, not cards. See the river tests
            if (id === "home") continue;
            const topics = new Set([...drawn.dots, ...drawn.hot, ...drawn.labels].flatMap((k) => k.t ?? []));
            expect(topics.size, `${id} can be tapped`).toBeGreaterThan(0);
            for (const topic of [...topics].slice(0, 40)) {
              const card = detailOf(topic, id, p, b, DEFAULT_TUNING, today, d);
              expect(card, topic).not.toBeNull();
              const said = [card!.title, card!.figure, card!.unit ?? "", card!.text, ...card!.sections.flatMap((k) => [k.title, k.note ?? "", ...k.rows.flatMap((x) => [x.text, x.show])])].join(" ");
              expect(said, topic).not.toMatch(/undefined|NaN|Infinity|\*/);
              if (lang !== "en") expect(said.replace(shared, ""), topic).not.toMatch(/[A-Za-z]/);
              expect(card!.links.some((k) => k.to !== id), topic).toBe(true);
              // Rows that lead deeper lead somewhere
              for (const x of card!.sections.flatMap((k) => k.rows)) if (x.t) expect(detailOf(x.t, id, p, b, DEFAULT_TUNING, today, d), x.t).not.toBeNull();
            }
            for (const r of [rect, { x: 0, y: 0, w: 288, h: 260 }]) {
              const s = view.scene(r);
              expect(s.dots.length, id).toBeGreaterThan(20);
              expect(JSON.stringify(s.dots.slice(0, 50)), id).not.toMatch(/null/);
            }
          }
        }
      }
    });
  }
});

describe("moving to any country", () => {
  const costs: Cost[] = [
    { id: "home", kind: "home", value: 60_000, vat: 0 },
    { id: "car", kind: "car", value: 45_000, vat: 0 },
    { id: "family", kind: "family", value: 20_000, vat: 0 },
    { id: "food", kind: "food", value: 50_000, vat: 0.4 },
  ];
  it.each(Object.keys(DICTS) as Lang[])("has a price, a need and a card for each, in %s", (lang) => {
    const d = DICTS[lang];
    const b = salaryOf(withGross(DEFAULT_PROFILE, 250_000));
    const p = withGross(DEFAULT_PROFILE, 250_000);
    for (const place of known) {
      if (place === "LK" || !priced(place)) continue;
      const t = settled({ ...DEFAULT_TUNING, place, costs }, b.netMonthly);
      for (const id of taxed(place) ? (["ppp", "need", "choose"] as const) : (["ppp", "need"] as const)) {
        const view = buildStage(id, p, b, t, null, d);
        expect(view.title.split("*"), `${place} ${id} ${view.title}`).toHaveLength(3);
        const s = view.scene(rect);
        expect(s.dots.length, `${place} ${id}`).toBeGreaterThan(20);
        expect(JSON.stringify([view.title, view.note, s.labels, s.dots.slice(0, 30)]), `${place} ${id}`).not.toMatch(/undefined|NaN|null|Infinity/);
      }
      const card = detailOf(`country:${place}`, "crowd", p, b, t, null, d)!;
      expect(JSON.stringify(card), place).not.toMatch(/NaN|Infinity|undefined/);
      expect(card.sections.some((k) => k.title === d.old.title), place).toBe(true);
    }
  });
  it.each(Object.keys(DICTS) as Lang[])("draws every word in the glossary, in %s", (lang) => {
    for (const gross of [60_000, 400_000])
      for (const place of ["LK", "AE", "FJ"] as PlaceId[]) {
        const p = withGross(DEFAULT_PROFILE, gross);
        const b = salaryOf(p);
        const list = glossary(p, b, settled({ ...DEFAULT_TUNING, place }, b.netMonthly), DICTS[lang]);
        expect(new Set(list.map((k) => k.id)).size).toBe(Object.keys(DICTS[lang].guide.terms).length);
        for (const k of list) {
          expect(k.rows.length, `${place} ${k.id}`).toBeGreaterThan(0);
          expect(JSON.stringify(k.rows), k.id).not.toMatch(/undefined|NaN|null/);
        }
      }
  });
});

describe("the year next to another country", () => {
  const b = salaryOf(withGross(DEFAULT_PROFILE, 400_000));
  it.each(Object.keys(DICTS) as Lang[])("gives both countries 365 days, in %s", (lang) => {
    const view = buildStage("days", DEFAULT_PROFILE, b, { ...DEFAULT_TUNING, place: "DE", beside: true }, null, DICTS[lang]);
    for (const w of [288, 900]) expect(view.scene({ x: 0, y: 0, w, h: 260 }).dots).toHaveLength(730);
    expect(view.note).toContain(DICTS[lang].place.DE);
    expect(view.note).not.toMatch(/undefined|NaN/);
  });
});

describe("the deal you get for your tax", () => {
  const view = (pay: number, place: PlaceId, lang: Lang = "en") => {
    const b = salaryOf(withGross(DEFAULT_PROFILE, pay));
    return buildStage("verdict", DEFAULT_PROFILE, b, settled({ ...DEFAULT_TUNING, place }, b.netMonthly), null, DICTS[lang]);
  };
  it("follows the country", () => {
    expect(view(250_000, "GB").title).toContain("less back");
    expect(view(250_000, "MV").title).toContain("A worse deal than");
    expect(view(250_000, "NG").title).toContain("A better deal than");
  });
  it("follows the pay", () => {
    expect(view(250_000, "VN").title).not.toBe(view(900_000, "VN").title);
  });
  it.each(Object.keys(DICTS) as Lang[])("has an answer for every country, in %s", (lang) => {
    for (const place of known.filter(taxed)) {
      const v = view(250_000, place, lang);
      expect(v.title.split("*")).toHaveLength(3);
      const s = v.scene({ x: 0, y: 0, w: 288, h: 180 });
      expect(s.dots).toHaveLength(400);
      expect(JSON.stringify([v.title, v.note, s.labels])).not.toMatch(/undefined|NaN/);
    }
  });
});

describe("the money river", () => {
  const sizes = [rect, { x: 0, y: 0, w: 366, h: 520 }, { x: 0, y: 0, w: 296, h: 270 }, { x: 0, y: 0, w: 800, h: 190 }, { x: 0, y: 0, w: 1376, h: 620 }];
  const many: Cost[] = COST_IDS.map((kind, i) => ({ id: kind, kind, value: 5_000 + i * 2_000, vat: COST_KINDS[kind] }));
  it.each([60_000, 160_000, 400_000, 2_000_000])("keeps every stream on the picture and to one scale, at %i", (gross) => {
    const p = withGross(DEFAULT_PROFILE, gross);
    const b = salaryOf(p);
    for (const costs of [null, [], many]) {
      const view = buildStage("home", p, b, { ...DEFAULT_TUNING, costs }, null, en);
      expect(view.title).not.toMatch(/NaN|undefined/);
      for (const r of sizes) {
        const tiles = view.tiles!(r);
        for (const k of tiles) expect([k.x >= -0.5, k.y >= -0.5, k.x + k.w <= r.w + 0.5, k.y + k.h <= r.h + 0.5, k.w > 90, k.h > 17], `${k.name} ${r.w} ${JSON.stringify([k.x, k.y, k.w, k.h])}`).not.toContain(false);
        for (const [i, k] of tiles.entries()) for (const o of tiles.slice(i + 1)) expect(k.x + k.w <= o.x + 0.5 || o.x + o.w <= k.x + 0.5 || k.y + k.h <= o.y + 0.5 || o.y + o.h <= k.y + 0.5, `${k.name} ${o.name} ${r.w}`).toBe(true);
        const drawn = view.scene(r);
        expect(drawn.shapes.map((s) => s.d).join()).not.toMatch(/NaN|Infinity/);
        const wide = new Map(drawn.dots.flatMap((d) => (d.at === "river" ? [[d.t, d.river.width + 1.5]] : [])) as Array<[string, number]>);
        // Tax next to EPF is the same picture as tax next to EPF in the figures
        if (b.apitMonthly / b.grossMonthly > 0.05) expect(wide.get("flow:tax")! / wide.get("flow:epf")!).toBeCloseTo(b.apitMonthly / b.employeeEpfMonthly, 1);
        expect(topicAt(drawn, tiles[1].x + tiles[1].w / 2, tiles[1].y + tiles[1].h / 2)).toBe(`flow:${tiles[1].id}`);
      }
    }
  });
});
