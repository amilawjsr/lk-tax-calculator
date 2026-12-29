import { sumCosts } from "@/lib/costs";
import { upcomingDates } from "@/lib/dates";
import { formatCompactLKR as short, formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import type { Dict, Lang } from "@/lib/i18n";
import { findMoves, gainOf, isMaybe, sorted, type Move } from "@/lib/moves";
import { writePdf, type PdfPage } from "@/lib/pdf";
import { whoTaxes } from "@/lib/border";
import { mustFile } from "@/lib/filing";
import { debtFree, HORIZONS, OUTLOOKS, realOf, runsOut, strayed, type Life } from "@/lib/future";
import { gratuity } from "@/lib/leaving";
import { CHOICES } from "@/lib/moving";
import { computeYear, type Profile } from "@/lib/profile";
import { CHECKED, SOURCES } from "@/lib/rules";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { PlaceId } from "@/lib/world";
import { SITE_URL } from "@/lib/site";
import { detailOf, type DetailRow } from "./details";
import { riverAt, type DotKind, type Rect, type Scene, type Tile } from "./stage/scenes";
import { aheadOf, buildStage, costsOf, futures, hasExamples, lifeCap, localMoney, missingIn, needName, needRows, offerOf, offerPlace, rangeTitle, target, wayName, waysOf, roundTo3, wholeTax, type StageId, type Tuning } from "./stages";

/** A page is drawn at the size of A4 on a screen, then sharpened for print */
const [W, H, SHARP] = [794, 1123, 2.5];
const SIDE = 48;
const WIDE = W - SIDE * 2;
const BOTTOM = H - 62;

/** The Paper colours, whatever the screen wears, so it prints well */
const INK: Record<DotKind | "ground" | "lift" | "soft" | "line", string> = {
  ground: "#ffffff",
  lift: "#eef2f7",
  ink: "#0d1c30",
  soft: "#475a72",
  line: "#ccd6e2",
  keep: "#0a7f78",
  tax: "#d83a2b",
  vat: "#6b48d6",
  cost: "#3c3283",
  epf: "#c08400",
  boss: "#c08400",
  other: "#8092a8",
  ghost: "#8092a8",
};

export interface Report {
  file: File;
  /** Each page as a picture, to look at before saving */
  pages: Array<{ url: string; title: string; /** How far its words ran past the bottom, which should be nothing */ over: number }>;
}

export interface ReportInput {
  d: Dict;
  lang: Lang;
  profile: Profile;
  salary: SalaryBreakdown;
  tuning: Tuning;
  today: Date;
}

type Align = "left" | "right" | "center";
interface Ink {
  size: number;
  color?: string;
  weight?: number;
  align?: Align;
  /** Narrows the words to fit */
  max?: number;
}

const OUTLOOK_INK = { bad: "tax", mid: "ink", good: "keep" } as const;

const loadFlag = (id: PlaceId) =>
  new Promise<[PlaceId, HTMLImageElement | null]>((done) => {
    const img = new Image();
    img.onload = () => done([id, img]);
    img.onerror = () => done([id, null]);
    img.src = `flags/${id}.svg`;
  });

/** Draws the whole report from the same numbers and pictures as the screen, and packs it as a PDF. */
export async function makeReport({ d, lang, profile, salary, tuning, today }: ReportInput): Promise<Report> {
  const r = d.report;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * SHARP);
  canvas.height = Math.round(H * SHARP);
  const ctx = canvas.getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily;
  // One missing fallback font rejects the whole request, though the real fonts have loaded
  await Promise.allSettled([300, 400, 500, 600].map((w) => document.fonts.load(`${w} 16px ${family}`, `Aa0 ${d.home.earn}`)));
  await document.fonts.ready;

  const view = (id: StageId) => buildStage(id, profile, salary, tuning, today, d);
  const flags = new Map(await Promise.all(["LK" as PlaceId, ...flagged([view("total"), view("choose")])].map(loadFlag)));

  // ---- words
  const font = (size: number, weight: number) => (ctx.font = `${weight} ${size}px ${family}`);
  const write = (words: string, x: number, y: number, { size, color = INK.ink, weight = 400, align = "left", max }: Ink) => {
    font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    const wide = ctx.measureText(words).width;
    if (max && wide > max) font((size * max) / wide, weight);
    ctx.fillText(words, x, y);
    return Math.min(wide, max ?? wide);
  };
  /** Words over several lines, `*bold*` where marked. Gives back where the next line would start. */
  const wrap = (words: string, x: number, y: number, max: number, { size, color = INK.ink, weight = 400 }: Ink, bold = 600) => {
    const space = (font(size, weight), ctx.measureText(" ").width);
    const line = size * (lang === "en" ? 1.24 : 1.36);
    let [cx, cy] = [x, y + size * 0.86];
    let heavy = false;
    for (const word of words.split(" ")) {
      const bits = word.split("*").map((s, i) => ({ s, heavy: i % 2 ? !heavy : heavy }));
      if (bits.length % 2 === 0) heavy = !heavy;
      const widths = bits.map((b) => (font(size, b.heavy ? bold : weight), ctx.measureText(b.s).width));
      const wide = widths.reduce((s, v) => s + v, 0);
      if (cx > x && cx + wide > x + max) [cx, cy] = [x, cy + line];
      bits.forEach((b, i) => {
        write(b.s, cx, cy, { size, color, weight: b.heavy ? bold : weight });
        cx += widths[i];
      });
      cx += space;
    }
    return cy - size * 0.86 + line;
  };
  const disc = (x: number, y: number, radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const box = (x: number, y: number, w: number, h: number, radius: number, color: string) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  };

  // ---- pictures
  const paint = (s: Scene) => {
    for (const k of s.shapes) {
      const path = new Path2D(k.d);
      ctx.globalAlpha = k.alpha;
      if (k.stroke) {
        ctx.strokeStyle = INK[k.kind];
        ctx.lineWidth = k.thick ?? 1.5;
        ctx.lineJoin = "round";
        ctx.stroke(path);
      } else {
        ctx.fillStyle = INK[k.kind];
        ctx.fill(path);
      }
    }
    for (const dot of s.dots) {
      const at = dot.at === "river" ? riverAt(dot.river, dot.u, dot.side * dot.river.width) : dot.at === "spot" ? dot : null;
      if (!at) continue;
      ctx.globalAlpha = dot.kind === "ghost" ? 0.55 : dot.at === "river" ? Math.min(1, dot.u * 16, (1 - dot.u) * 9) : 1;
      disc(at.x, at.y, dot.r, INK[dot.kind]);
    }
    ctx.globalAlpha = 1;
    for (const l of s.labels) {
      const align = l.align ?? "center";
      const tone = { align, color: l.strong || l.flag === "LK" ? INK.ink : INK.soft, weight: l.strong ? 600 : 400, size: 14 };
      let y = l.y + 14;
      if (l.value) {
        write(l.value, l.x, y + 2, { ...tone, size: 17, weight: 600, color: INK.ink });
        y += 19;
      }
      if (!l.text) continue;
      const img = l.flag && flags.get(l.flag);
      let x = l.x;
      if (img) {
        font(tone.size, tone.weight);
        const wide = ctx.measureText(l.text).width + 25;
        const from = align === "right" ? x - wide : align === "center" ? x - wide / 2 : x;
        ctx.drawImage(img, from, y - 11, 18, 12);
        x = from + 25;
        tone.align = "left";
      }
      write(l.text, x, y, tone);
    }
  };
  const tile = (k: Tile) => {
    const x = k.align === "right" ? k.x + k.w : k.align === "center" ? k.x + k.w / 2 : k.x;
    const color = ["tax", "hand", "left"].includes(k.id) ? INK[k.kind] : INK.ink;
    const mid = k.y + k.h / 2;
    if (k.id === "earn" || k.id === "left") {
      write(k.name, x, mid - 9, { size: 14, color: INK.soft, align: k.align });
      write(k.figure, x, mid + 21, { size: 32, color, weight: 600, align: k.align });
    } else if (k.h < 42) {
      const wide = write(k.name, x, mid + 5, { size: 14, color: INK.soft, align: k.align, max: k.w * 0.6 });
      write(k.figure, k.align === "right" ? x - wide - 9 : x + wide + 9, mid + 5, { size: 15, color, weight: 600, align: k.align });
    } else {
      const more = k.sub && k.h > 56;
      const top = mid - (more ? 11 : 4);
      write(k.name, x, top, { size: 14, color: INK.soft, align: k.align, max: k.w });
      write(k.figure, x, top + 20, { size: 20, color, weight: 600, align: k.align });
      if (more) write(k.sub!, x, top + 37, { size: 12.5, color: INK.soft, align: k.align, max: k.w });
    }
  };
  const legend = (list: Array<{ kind: DotKind; text: string }>, extra: string | null, y: number) => {
    let x = SIDE;
    for (const l of list) {
      disc(x + 5, y + 9, 5, INK[l.kind]);
      x += 17 + write(l.text, x + 17, y + 14, { size: 13.5 }) + 20;
    }
    font(13.5, 400);
    if (extra && x + ctx.measureText(extra).width < W - SIDE) write(extra, x, y + 14, { size: 13.5, color: INK.soft });
  };

  /** Pictures grow or shrink so each page is full, however long its words are */
  let stretch = 1;
  let pictures = 0;
  /** One view of the app: what it says, then its picture. Gives back where the next thing can start. */
  const section = (id: StageId, y: number, height: number) => {
    const tall = height * stretch;
    pictures += height;
    const v = view(id);
    y = wrap(v.title, SIDE, y, WIDE, { size: 27, weight: 300 }) + 3;
    if (v.note && id !== "home") y = wrap(v.note, SIDE, y, WIDE, { size: 14.5, color: INK.soft });
    const rect: Rect = { x: SIDE, y: y + (v.legend ? 38 : 14), w: WIDE, h: tall };
    const s = v.scene(rect);
    if (v.legend) legend(v.legend, v.rupees && s.per ? d.tour.dot(n(roundTo3(s.per))) : null, y + 6);
    paint(s);
    v.tiles?.(rect).forEach(tile);
    return rect.y + tall + 26;
  };
  const table = (title: string, rows: DetailRow[], y: number) => {
    write(title, SIDE, y + 14, { size: 15, weight: 600 });
    y += 26;
    const most = Math.max(...rows.map((k) => k.size ?? 0), 1);
    for (const k of rows) {
      write(k.text, SIDE, y + 14, { size: 14, color: INK.soft, max: 210 });
      box(SIDE + 226, y + 4, 340, 10, 5, INK.lift);
      if (k.size) box(SIDE + 226, y + 4, Math.max(4, (k.size / most) * 340), 10, 5, INK[k.kind ?? "ink"]);
      write(k.show, W - SIDE, y + 14, { size: 14.5, weight: 600, align: "right" });
      y += 24;
    }
    return y + 22;
  };

  // ---- pages
  const day = d.date(today.getDate(), d.months[today.getMonth()]) + ` ${today.getFullYear()}`;
  const pages: Report["pages"] = [];
  const files: PdfPage[] = [];
  const draws: Array<{ title: string; draw: (y: number) => number; most: number }> = [];
  const page = (title: string, draw: (y: number) => number, most = 1.22) => draws.push({ title, draw, most });

  const net = salary.netMonthly;
  const costs = costsOf(tuning, net);
  const left = net - sumCosts(costs);
  // The same sum as on the page about tax, which counts no more spending than there is pay
  const allTax = (wholeTax("LK", salary, tuning).taken / 100) * salary.grossMonthly;
  const moves = findMoves(profile, tuning.inflation);
  const groups: Array<[string, Move[]]> = [[d.moves.you, sorted(moves)[0]], [d.moves.maybe, sorted(moves)[1]]];

  const filing = mustFile(profile, tuning.facts);
  const { years } = tuning.plan;
  const all = futures(profile, costs, tuning);
  const half = (WIDE - 32) / 2;
  const right = SIDE + half + 32;
  const heading = (words: string, x: number, y: number) => {
    write(words, x, y + 15, { size: 16, weight: 600, max: x === SIDE ? WIDE : half });
    return y + 28;
  };
  /** A name in bold and what it means, one under the other */
  const point = (name: string, text: string, x: number, y: number, max: number, color: string) => {
    disc(x + 5, y + 9, 5, color);
    y = wrap(`*${name}*`, x + 20, y, max - 20, { size: 14 });
    return wrap(text, x + 20, y + 1, max - 20, { size: 12.5, color: INK.soft }) + 7;
  };

  page(r.pages[0], (y) => {
    y = section("home", y, 440);
    const cards: Array<[string, string, string, DotKind]> = [
      [d.home.hand, n(net), d.home.of100(pct(salary.takeHomeRatio)), "keep"],
      [r.allTax, n(allTax), d.home.of100(pct(allTax / Math.max(1, salary.grossMonthly))), "tax"],
      [left < -0.5 ? r.yearShort : r.yearLeft, n(Math.abs(left) * 12), left < -0.5 ? "" : d.home.of100(pct((left * 12) / Math.max(1, salary.grossMonthly * 12))), left < -0.5 ? "tax" : "keep"],
    ];
    const w = (WIDE - 24) / 3;
    cards.forEach(([name, figure, sub, kind], i) => {
      const x = SIDE + i * (w + 12);
      box(x, y, w, 92, 14, INK.lift);
      write(name, x + 16, y + 26, { size: 13.5, color: INK.soft, max: w - 32 });
      write(figure, x + 16, y + 57, { size: 27, weight: 600, color: INK[kind], max: w - 32 });
      write(sub, x + 16, y + 78, { size: 12.5, color: INK.soft, max: w - 32 });
    });
    y += 118;
    write(r.short, SIDE, y + 14, { size: 17, weight: 600 });
    y += 30;
    const told: Array<[string, DotKind, number]> = [
      [view("bands").title, "tax", 2],
      [`${d.asks.file} ${d.filing.title[filing.answer]}`, filing.answer === "yes" ? "tax" : "keep", 2],
      [view("raise").title, "epf", 3],
      [view("still").title, "cost", 4],
      [rangeTitle(all, years, today, d), "keep", 4],
      [view("choose").title, "ink", 5],
    ];
    for (const [words, kind, at] of told) {
      disc(SIDE + 6, y + 9, 6, INK[kind]);
      const next = wrap(words, SIDE + 26, y, WIDE - 110, { size: 15.5 });
      write(r.page(at), W - SIDE, y + 14, { size: 12.5, color: INK.soft, align: "right" });
      y = next + 6;
    }
    // What it was all worked out from
    const from = [profile.mode === "employee" ? r.pay(n(profile.basic), n(profile.fixed), n(profile.variable + profile.other + profile.exempt)) : "", r.saved(n(tuning.plan.saved), n(tuning.plan.pot)), hasExamples(tuning) ? `${r.example}.` : ""];
    return wrap(from.filter(Boolean).join(" "), SIDE, y + 4, WIDE, { size: 12.5, color: INK.soft });
  });

  page(r.pages[1], (y) => {
    y = section("bands", y, 235);
    const steps = detailOf("money:tax", "bands", profile, salary, tuning, today, d)?.sections[0];
    if (steps?.rows.length) y = table(steps.title, steps.rows, y);
    y = section("total", y, 165);
    // Who files, and when
    let a = wrap(d.filing.title[filing.answer], SIDE, heading(d.asks.file, SIDE, y), half, { size: 15.5 }) + 3;
    a = wrap(filing.answer === "yes" ? d.filing.because(filing.why.map((f) => d.filing.facts[f][0])) : d.filing.note[filing.answer], SIDE, a, half, { size: 13, color: INK.soft }) + 7;
    a = wrap(`*${d.filing.papers[0]}.* ${d.filing.papers[1]}.`, SIDE, a, half, { size: 13, color: INK.soft });
    let b = heading(d.dates.empty, right, y);
    for (const k of upcomingDates(today, filing.answer === "yes" || computeYear(profile).needsReturn, d).slice(0, 5)) {
      write(k.when, right, b + 13, { size: 14, weight: 600, max: 78 });
      b = wrap(k.text, right + 90, b, half - 90, { size: 14, color: INK.soft }) + 4;
    }
    return Math.max(a, b);
  });

  page(r.pages[2], (y) => {
    y = section("raise", y, 270);
    write(r.best, SIDE, y + 16, { size: 20, weight: 600 });
    y += 34;
    for (const [title, list] of groups) {
      if (!list.length) continue;
      write(title, SIDE, y + 14, { size: 14.5, color: INK.soft });
      y += 26;
      for (const m of list) {
        disc(SIDE + 6, y + 9, 6, isMaybe(m) ? INK.other : INK.keep);
        write(d.moves[m.id].ask, SIDE + 26, y + 14, { size: 15.5, weight: 600 });
        y = wrap(`*${gainOf(m, d)}.* ${d.moves[m.id].how}`, SIDE + 26, y + 21, WIDE - 26, { size: 13, color: INK.soft }, 500) + 9;
      }
      y += 6;
    }
    // Only a job in Sri Lanka comes with gratuity
    if (profile.mode !== "employee") return y;
    y = table(r.gratuity, [5, 10, 20].map((k) => ({ kind: "keep", size: gratuity(profile, k).kept, text: d.leaving.years(k), show: n(gratuity(profile, k).kept) })), y + 4) - 16;
    return wrap(`${d.leaving.note}. ${r.gratuityNote}`, SIDE, y, WIDE, { size: 12.5, color: INK.soft });
  });

  page(r.pages[3], (y) => {
    y = section("still", y, 280);
    y = wrap(rangeTitle(all, years, today, d), SIDE, y + 4, WIDE, { size: 27, weight: 300 }) + 3;
    y = wrap(r.unsure, SIDE, y, WIDE, { size: 14.5, color: INK.soft });
    const expected = view("future");
    if (expected.legend) legend(expected.legend, null, y + 6);
    y += 40;
    // The three futures side by side, drawn to one scale
    const w = (WIDE - 40) / 3;
    const tall = 235 * stretch;
    pictures += 235;
    OUTLOOKS.forEach((o, i) => {
      const x = SIDE + i * (w + 20);
      const how = strayed(aheadOf(tuning), o);
      write(d.range[o], x, y + 14, { size: 15.5, weight: 600, color: INK[OUTLOOK_INK[o]] });
      wrap(r.mix(pct(how.raise), pct(how.inflation)), x, y + 21, w, { size: 12.5, color: INK.soft });
      paint(buildStage("future", profile, salary, { ...tuning, outlook: o }, today, d).scene({ x, y: y + 58, w, h: tall }));
    });
    y += 58 + tall + 20;
    // The same three, at every distance
    write(r.today, SIDE, y + 14, { size: 14.5, weight: 600, max: 230 });
    const col = (i: number) => W - SIDE - (HORIZONS.length - 1 - i) * 112;
    HORIZONS.forEach((k, i) => write(d.plan.span(k), col(i), y + 14, { size: 13.5, color: k === years ? INK.ink : INK.soft, weight: k === years ? 600 : 400, align: "right", max: 104 }));
    y += 24;
    for (const o of OUTLOOKS) {
      box(SIDE, y, WIDE, 1, 0, INK.line);
      disc(SIDE + 6, y + 14, 5, INK[OUTLOOK_INK[o]]);
      write(d.range[o], SIDE + 20, y + 19, { size: 14 });
      HORIZONS.forEach((k, i) => {
        const gone = runsOut(all[o].slice(0, k + 1)) !== null;
        write(gone ? r.gone : short(Math.round(realOf(all[o][k]).all)), col(i), y + 19, { size: 14.5, weight: 600, color: gone ? INK.tax : INK.ink, align: "right", max: 104 });
      });
      y += 28;
    }
    const clear = debtFree(costs);
    return wrap([d.plan.note, clear !== null ? d.plan.clear(String(today.getFullYear() + clear)) : ""].join(" "), SIDE, y + 4, WIDE, { size: 12.5, color: INK.soft });
  });

  page(r.pages[4], (y) => {
    const place = offerPlace(tuning);
    /** What a view says, then its figures as slim bars. Dots would need more room than three of them have here */
    const lines = (id: StageId, rows: Array<{ name: string; show: string; parts: Array<[DotKind, number]> }>, most: number) => {
      const v = view(id);
      y = wrap(v.title, SIDE, y, WIDE, { size: 22, weight: 300 }) + 2;
      if (v.note) y = wrap(v.note, SIDE, y, WIDE, { size: 13.5, color: INK.soft }) + 6;
      if (id === "choose" && v.legend) {
        legend(v.legend, `${r.today}${lang === "en" ? "" : ","} ${d.plan.span(years)}`, y);
        y += 24;
      }
      const step = Math.max(20, 24 * stretch);
      pictures += rows.length * 24;
      for (const k of rows) {
        write(k.name, SIDE, y + 14, { size: 14, max: 262 });
        const room = 312;
        let x = SIDE + 278;
        box(x, y + 4, room, 11, 3, INK.lift);
        for (const [kind, value] of k.parts) {
          const w = (Math.max(0, value) / most) * room;
          box(x, y + 4, w, 11, 3, INK[kind]);
          x += w;
        }
        write(k.show, W - SIDE, y + 14, { size: 14.5, weight: 600, align: "right", max: 102 });
        y += step;
      }
      y += 16;
    };
    const { ways } = waysOf(profile, salary, tuning);
    const ends = CHOICES.map((k) => ({ k, l: ways[k][years] }));
    const parts = (l: Life): Array<[DotKind, number]> => (l.short ? [["tax", missingIn(l, years)]] : [["keep", l.cash], ["epf", l.pot]]);
    lines("choose", ends.map(({ k, l }) => ({ name: wayName(k, tuning, d), show: lifeCap(l, d), parts: parts(l) })), Math.max(1, ...ends.map(({ l }) => parts(l).reduce((sum, [, v]) => sum + Math.max(0, v), 0))));
    const where = target(tuning);
    const pays = needRows(where, profile, salary, tuning).filter((k) => k.id !== "same" && (k.id !== "cover" || !needRows(where, profile, salary, tuning).some((q) => q.id === "beat")));
    lines("need", pays.map((k) => ({ name: needName(k.id, tuning, where, d), show: localMoney(where, k.value), parts: [[k.kind, k.value]] })), Math.max(1, ...pays.map((k) => k.value)));
    const o = whoTaxes(tuning.moving, place, offerOf(profile, tuning), profile);
    lines("border", [["LK" as PlaceId, o.here] as const, [place as PlaceId, o.there] as const].map(([id, tax]) => ({ name: d.border.takes(d.place[id]), show: tax < 0.05 ? d.border.nothing : `${tax.toFixed(0)}%`, parts: [["tax", tax]] })), 100);
    const cards = view("border").board?.[0].cards ?? [];
    const tops = [y - 6, y - 6];
    cards.forEach((c, i) => {
      const side = i % 2;
      tops[side] = point(c.title, c.text ?? "", side ? right : SIDE, tops[side], half, INK.keep);
    });
    y = Math.max(...tops) + 8;
    let a = heading(r.about, SIDE, y);
    let b = y + 28;
    const small = { size: 12.5, color: INK.soft };
    const checked = new Date(`${CHECKED}T00:00:00Z`);
    const base = [profile.year === "2027" ? r.rules2027 : r.rules, `${d.law.checked(`${d.date(checked.getUTCDate(), d.months[checked.getUTCMonth()])} ${checked.getUTCFullYear()}`)}.`, r.assume(pct(tuning.inflation), pct(tuning.longPrices), pct(tuning.raise)), r.world(wholeTax("LK", salary, tuning).taken.toFixed(0))];
    for (const line of base) a = wrap(line, SIDE, a, half, small) + 3;
    const yours = [r.sources(SOURCES.act2026.name), d.ui.advice];
    for (const line of yours) b = wrap(line, right, b, half, small) + 3;
    return Math.max(a, b);
  }, 1.6);

  for (const [i, { title, draw, most }] of draws.entries()) {
    const clear = () => {
      ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = INK.ground;
      ctx.fillRect(0, 0, W, H);
    };
    // Once to see how much room the words leave, and once for real
    stretch = 1;
    pictures = 0;
    clear();
    const end = draw(94);
    stretch = Math.max(0.38, Math.min(most, 1 + (BOTTOM - 8 - end) / pictures));
    clear();
    // The mark, and what this page is about
    ctx.save();
    ctx.translate(SIDE, 30);
    ctx.scale(0.44, 0.44);
    ctx.fillStyle = INK.ink;
    ctx.fill(new Path2D("M5.3 47.75H21.75V34.75H38.75V21.75H61.26A31 31 0 1 0 5.3 47.75Z"));
    ctx.fillStyle = INK.tax;
    ctx.fill(new Path2D("M8.53 52.25H26.25V39.25H43.25V26.25H62.46A31 31 0 0 1 8.53 52.25Z"));
    ctx.restore();
    write("LK Tax", SIDE + 38, 50, { size: 18, weight: 600 });
    write(title, W - SIDE, 43, { size: 14, weight: 600, align: "right" });
    write(day, W - SIDE, 60, { size: 12, color: INK.soft, align: "right" });
    box(SIDE, 74, WIDE, 1, 0, INK.line);
    const over = Math.max(0, Math.round(draw(94) - BOTTOM));
    box(SIDE, BOTTOM + 8, WIDE, 1, 0, INK.line);
    write(SITE_URL.replace(/^https?:\/\//, ""), SIDE, BOTTOM + 30, { size: 12, color: INK.soft });
    write(`${i + 1} / ${draws.length}`, W - SIDE, BOTTOM + 30, { size: 12, color: INK.soft, align: "right" });
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    if (!blob) throw new Error("The page could not be drawn");
    pages.push({ url: URL.createObjectURL(blob), title, over });
    files.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  // Safari holds on to canvas memory until it is made small
  canvas.width = canvas.height = 1;
  const stamp = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((v) => String(v).padStart(2, "0")).join("-");
  const file = new File([writePdf(files, { title: `LK Tax: ${r.title}`, lang, link: `${SITE_URL}/` })], `lk-tax-report-${stamp}.pdf`, { type: "application/pdf" });
  return { file, pages };
}

/** Countries whose flags stand in these views. */
function flagged(views: Array<{ scene: (r: Rect) => Scene }>): PlaceId[] {
  const rect = { x: 0, y: 0, w: WIDE, h: 260 };
  return [...new Set(views.flatMap((v) => v.scene(rect).labels.flatMap((l) => l.flag ?? [])))].filter((id) => id !== "LK");
}
