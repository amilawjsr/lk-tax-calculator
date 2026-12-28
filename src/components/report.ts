import { sumCosts } from "@/lib/costs";
import { upcomingDates } from "@/lib/dates";
import { formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import type { Dict, Lang } from "@/lib/i18n";
import { findMoves } from "@/lib/moves";
import { writePdf, type PdfPage } from "@/lib/pdf";
import { computeYear, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { PlaceId } from "@/lib/world";
import { detailOf, type DetailRow } from "./details";
import { riverAt, type DotKind, type Rect, type Scene, type Tile } from "./stage/scenes";
import { buildStage, costsOf, roundTo3, stageIds, wholeTax, type StageId, type Tuning } from "./stages";

/** A page is drawn at the size of A4 on a screen, then sharpened for print */
const [W, H, SHARP] = [794, 1123, 2.5];
const SIDE = 48;
const WIDE = W - SIDE * 2;
const BOTTOM = H - 62;
const SITE = "https://amilawjsr.github.io/lk-tax-calculator/";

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
  pages: Array<{ url: string; title: string }>;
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

  const ids = stageIds(profile, salary);
  const view = (id: StageId) => buildStage(id, profile, salary, { ...tuning, picked: null }, today, d);
  const flags = new Map(await Promise.all(["LK" as PlaceId, ...flagged([view("taxes"), view("versus"), view("total")])].map(loadFlag)));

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
  /** Words against the right edge, over as many lines as they need. Gives back where the next line would start. */
  const wrapRight = (words: string, x: number, y: number, max: number, ink: Ink) => {
    font(ink.size, ink.weight ?? 400);
    const lines = [""];
    for (const word of words.split(" ")) {
      const longer = `${lines[lines.length - 1]} ${word}`.trim();
      if (lines[lines.length - 1] && ctx.measureText(longer).width > max) lines.push(word);
      else lines[lines.length - 1] = longer;
    }
    lines.forEach((l, i) => write(l, x, y + i * ink.size * 1.3, { ...ink, align: "right" }));
    return y + (lines.length - 1) * ink.size * 1.3;
  };
  const legend = (list: Array<{ kind: DotKind; text: string }>, extra: string | null, y: number) => {
    let x = SIDE;
    for (const l of list) {
      disc(x + 5, y + 9, 5, INK[l.kind]);
      x += 17 + write(l.text, x + 17, y + 14, { size: 13.5 }) + 20;
    }
    if (extra) write(extra, x, y + 14, { size: 13.5, color: INK.soft });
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
  const draws: Array<{ title: string; draw: (y: number) => number }> = [];
  const page = (title: string, draw: (y: number) => number) => draws.push({ title, draw });

  const net = salary.netMonthly;
  const costs = costsOf(tuning, net);
  const left = net - sumCosts(costs);
  // The same sum as on the page about tax, which counts no more spending than there is pay
  const allTax = (wholeTax("LK", salary, tuning).taken / 100) * salary.grossMonthly;
  // Tapping a step on screen puts it first there. Here the best one leads
  const moves = findMoves(profile, tuning.inflation).slice(0, 6);

  page(r.pages[0], (y) => {
    y = section("home", y, 500);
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
    y += 122;
    write(r.short, SIDE, y + 14, { size: 17, weight: 600 });
    y += 32;
    const told: Array<[StageId, DotKind, number]> = [["bands", "tax", 2], ["raise", "epf", 3], ["moves", "keep", 3], ["decade", "keep", 4], ["taxes", "ink", 5]];
    for (const [id, kind, at] of told) {
      disc(SIDE + 6, y + 9, 6, INK[kind]);
      // The best step is a sum of money, so say what it is
      const said = id === "moves" && moves[0] ? `${view(id).title}. ${d.moves[moves[0].id].unit}` : view(id).title;
      const next = wrap(said, SIDE + 26, y, WIDE - 110, { size: 16 });
      write(r.page(at), W - SIDE, y + 14, { size: 12.5, color: INK.soft, align: "right" });
      y = next + 8;
    }
    return tuning.costs ? y : wrap(r.example, SIDE, y + 4, WIDE, { size: 13, color: INK.soft });
  });

  page(r.pages[1], (y) => {
    y = section("bands", y, 290);
    const steps = detailOf("money:tax", "bands", profile, salary, tuning, today, d)?.sections[0];
    if (steps?.rows.length) y = table(steps.title, steps.rows, y);
    return section("total", y + 6, 200);
  });

  page(r.pages[2], (y) => {
    y = section("raise", y, 320);
    write(r.best, SIDE, y + 16, { size: 20, weight: 600 });
    y += 36;
    const most = Math.max(...moves.map((m) => m.value), 1);
    moves.forEach((m, i) => {
      const words = d.moves[m.id];
      disc(SIDE + 13, y + 14, 13, INK.keep);
      write(String(i + 1), SIDE + 13, y + 19, { size: 14, weight: 600, color: INK.ground, align: "center" });
      write(words.tag, SIDE + 40, y + 13, { size: 16, weight: 600 });
      const end = wrap(words.how(m.arg ?? ""), SIDE + 40, y + 21, 420, { size: 13.5, color: INK.soft });
      write(n(m.value), W - SIDE, y + 15, { size: 18, weight: 600, color: INK.keep, align: "right" });
      const under = wrapRight(words.unit, W - SIDE, y + 33, 225, { size: 12.5, color: INK.soft }) + 9;
      box(W - SIDE - 210, under, 210, 5, 2.5, INK.lift);
      const bar = Math.max(4, (m.value / most) * 210);
      box(W - SIDE - bar, under, bar, 5, 2.5, INK.keep);
      y = Math.max(end, under + 6) + 16;
    });
    return y;
  });

  page(r.pages[3], (y) => {
    y = section("decade", y, 355);
    return section(ids.includes("pot") ? "pot" : "living", y + 16, 355);
  });

  page(r.pages[4], (y) => {
    y = section("taxes", y, 240);
    y = section("versus", y + 4, 270);
    const dates = upcomingDates(today, computeYear(profile).needsReturn, d).slice(0, 3);
    const half = (WIDE - 32) / 2;
    write(d.dates.empty, SIDE, y + 14, { size: 16, weight: 600 });
    let a = y + 30;
    for (const k of dates) {
      write(k.when, SIDE, a + 13, { size: 14, weight: 600 });
      a = wrap(k.text, SIDE + 74, a, half - 74, { size: 14, color: INK.soft }) + 5;
    }
    const x = SIDE + half + 32;
    write(r.about, x, y + 14, { size: 16, weight: 600 });
    let b = y + 30;
    for (const line of [profile.year === "2027" ? r.rules2027 : r.rules, r.assume(pct(tuning.inflation), pct(tuning.longPrices), pct(tuning.raise)), r.world(wholeTax("LK", salary, tuning).taken.toFixed(0)), d.ui.advice]) b = wrap(line, x, b, half, { size: 12.5, color: INK.soft }) + 5;
    return Math.max(a, b);
  });

  for (const [i, { title, draw }] of draws.entries()) {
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
    stretch = Math.max(0.5, Math.min(1.22, 1 + (BOTTOM - 8 - end) / pictures));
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
    draw(94);
    box(SIDE, BOTTOM + 8, WIDE, 1, 0, INK.line);
    write(SITE.replace("https://", "").replace(/\/$/, ""), SIDE, BOTTOM + 30, { size: 12, color: INK.soft });
    write(`${i + 1} / ${draws.length}`, W - SIDE, BOTTOM + 30, { size: 12, color: INK.soft, align: "right" });
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    if (!blob) throw new Error("The page could not be drawn");
    pages.push({ url: URL.createObjectURL(blob), title });
    files.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  // Safari holds on to canvas memory until it is made small
  canvas.width = canvas.height = 1;
  const stamp = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((v) => String(v).padStart(2, "0")).join("-");
  const file = new File([writePdf(files, { title: `LK Tax: ${r.title}`, lang, link: SITE })], `lk-tax-report-${stamp}.pdf`, { type: "application/pdf" });
  return { file, pages };
}

/** Countries whose flags stand in these views. */
function flagged(views: Array<{ scene: (r: Rect) => Scene }>): PlaceId[] {
  const rect = { x: 0, y: 0, w: WIDE, h: 260 };
  return [...new Set(views.flatMap((v) => v.scene(rect).labels.flatMap((l) => l.flag ?? [])))].filter((id) => id !== "LK");
}
