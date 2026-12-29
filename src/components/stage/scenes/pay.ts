import { formatNumber, formatShortPercent } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { PlaceId } from "@/lib/world";
import { DOTS, GOLDEN, apportion, paySegs, scene, type DotKind, type DotTarget, type Hot, type Rect, type Scene, type SceneLabel, type Shape, type Strand } from "./base";
import { textWidth } from "./charts";

/** When each jar starts to fill, and for how long, in seconds. */
const POUR = { start: 1.1, tax: 1.3, epf: 1.0, other: 0.8, keep: 2.6, rest: 0.45 };

/**
 * Payday. The month's pay waits as a ring round its own number, then leaves
 * dot by dot: tax first, then EPF, then what is yours.
 */
export function paydayScene(rect: Rect, b: SalaryBreakdown, d: Dict): Scene {
  const segs = paySegs(b, d);
  const counts = apportion(segs.map((s) => s.value), DOTS);
  const digits = formatNumber(b.grossMonthly).length;
  const ballR = Math.min(rect.h * 0.17, rect.w * 0.2, 110);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + ballR + 6;
  // Wide screens show the hint right under the picture
  const foot = rect.w > 600 ? 74 : 50;
  const top = cy + ballR + 26;
  const floor = rect.y + rect.h - foot;
  const h = Math.max(40, floor - top);

  // The jar that holds your share is wider, because it has the most to hold
  const gap = Math.min(28, rect.w * 0.05);
  const span = Math.min(rect.w, 760);
  const free = span - gap * (segs.length - 1);
  // Very long figures need wider jars to stand side by side
  const asks = Math.max(...segs.filter((s) => s.kind !== "keep").map((s) => (textWidth(formatNumber(s.value)) * 1.15) / free));
  const small = segs.length > 3 ? Math.min(0.24, Math.max(0.17, asks)) : Math.min(0.31, Math.max(0.23, asks));
  const widths = segs.map((s) => (s.kind === "keep" ? 1 - small * (segs.length - 1) : small) * free);
  const inner = widths.map((w) => w - 12);
  const pitch = Math.min(...segs.map((_, i) => Math.sqrt((inner[i] * h * 0.94) / Math.max(1, counts[i]))), 15);

  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [
    { id: "pay", t: "money:gross", x: cx, y: cy, big: true, n: b.grossMonthly, text: ballR > 74 ? d.word.yourPay : undefined, size: Math.min(ballR * 0.5, (ballR * 1.5) / (digits * 0.56)) },
  ];
  const shapes: Shape[] = [];
  const hot: Hot[] = [{ t: "money:gross", x: cx - ballR, y: cy - ballR, w: ballR * 2, h: ballR * 2 }];
  let x = cx - span / 2;
  let clock = POUR.start;
  segs.forEach((s, i) => {
    const time = POUR[s.kind as "tax" | "epf" | "other" | "keep"];
    const cols = Math.max(1, Math.floor(inner[i] / pitch));
    const step = inner[i] / cols;
    for (let j = 0; j < counts[i]; j++) {
      const angle = dots.length * GOLDEN;
      const out = ballR * (0.8 + 0.2 * Math.sqrt((dots.length % 97) / 97));
      dots.push({
        at: "spot",
        x: x + 6 + ((j % cols) + 0.5) * step,
        y: floor - 5 - (Math.floor(j / cols) + 0.5) * pitch,
        r: Math.min(step, pitch) * 0.42,
        kind: s.kind,
        t: `money:${s.kind}`,
        wait: clock + (j / counts[i]) * time,
        from: { x: cx + Math.cos(angle) * out, y: cy + Math.sin(angle) * out },
      });
    }
    const [l, r] = [x, x + widths[i]];
    shapes.push({ d: `M${l} ${top - 8}V${floor - 8}Q${l} ${floor} ${l + 8} ${floor}H${r - 8}Q${r} ${floor} ${r} ${floor - 8}V${top - 8}Z`, kind: s.kind, alpha: 0.22, along: [0, top - 8, 0, floor] });
    hot.push({ t: `money:${s.kind}`, x: l, y: top - 8, w: r - l, h: floor - top + foot });
    shapes.push({ d: `M${l} ${top - 8}V${floor - 8}Q${l} ${floor} ${l + 8} ${floor}H${r - 8}Q${r} ${floor} ${r} ${floor - 8}V${top - 8}`, kind: "ink", alpha: 0.45, stroke: true });
    labels.push({ id: s.kind, x: (l + r) / 2, y: floor + 6, n: s.value, count: { wait: clock + 0.5, time }, text: s.text, kind: s.kind, t: `money:${s.kind}` });
    clock += time + POUR.rest;
    x += widths[i] + gap;
  });
  return scene(dots, { labels, shapes, hot });
}

/** Pushes labels apart along one axis until none touch, keeping their order. */
export function spread(labels: SceneLabel[], axis: "x" | "y", gap: number, min: number, max: number) {
  const list = [...labels].sort((a, b) => a[axis] - b[axis]);
  list.forEach((l, i) => {
    l[axis] = Math.max(l[axis], i ? list[i - 1][axis] + gap : min);
  });
  for (let i = list.length - 1; i >= 0; i--) {
    list[i][axis] = Math.min(list[i][axis], i === list.length - 1 ? max : list[i + 1][axis] - gap);
  }
}

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Centre of a strand, `u` of the way along. */
export function strandAt(s: Strand, u: number): { m: number; c: number } {
  const m = s.main[0] + u * (s.main[2] - s.main[0]);
  const second = m > s.main[1];
  const [a, z] = second ? [1, 2] : [0, 1];
  const t = smooth(Math.min(1, Math.max(0, (m - s.main[a]) / (s.main[z] - s.main[a]))));
  return { m, c: s.cross[a] + (s.cross[z] - s.cross[a]) * t };
}

export interface Tread {
  amount: number;
  rate: number;
  name: string;
  t?: string;
}

/**
 * 3 and 10. Income runs left to right and the tax rate rises from the floor,
 * so the area of the steps is the tax itself, to scale.
 */
const TOP_RATE = 0.4;
export function stairScene(rect: Rect, treads: Tread[], d: Dict, opts: { spare?: number; names?: boolean } = {}): Scene {
  const spare = opts.spare ?? 0;
  const income = treads.reduce((s, t) => s + t.amount, 0);
  const span = income + spare;
  const foot = opts.names ? 62 : 44;
  const h = rect.h - foot;
  const cols = Math.max(12, Math.round(Math.sqrt((DOTS * rect.w) / h)));
  const rows = Math.max(8, Math.round(DOTS / cols));
  const dx = rect.w / cols;
  const dy = h / rows;
  const r = Math.min(dx, dy) * 0.36;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  const floor = rect.y + h;
  const X = (v: number) => rect.x + (v / span) * rect.w;
  let carry = 0;
  for (let c = 0; c < cols; c++) {
    const v = ((c + 0.5) / cols) * span;
    let sum = 0;
    const tread = treads.find((t) => (sum += t.amount) > v);
    carry += tread ? (tread.rate / TOP_RATE) * rows : 0;
    const red = Math.floor(carry + 1e-6);
    carry -= red;
    for (let y = 0; y < rows; y++) {
      dots.push({
        at: "spot",
        x: rect.x + (c + 0.5) * dx,
        y: floor - (y + 0.5) * dy,
        r: tread && y < red ? r * 1.15 : r * 0.42,
        kind: !tread ? "ghost" : y < red ? "tax" : "keep",
        t: tread?.t,
      });
    }
  }
  let from = 0;
  let line = "";
  let named = "";
  treads.forEach((t, i) => {
    const x0 = X(from);
    const x1 = X(from + t.amount);
    const y = floor - (t.rate / TOP_RATE) * h;
    line += `${line ? "L" : "M"}${x0} ${y}L${x1} ${y}`;
    const wide = x1 - x0;
    const rateText = t.rate === 0 ? d.word.free : formatShortPercent(t.rate, 0);
    let same = 0;
    for (let k = i; k < treads.length && treads[k].rate === t.rate; k++) same += treads[k].amount;
    if (X(from + same) - x0 > 32 && treads[i - 1]?.rate !== t.rate) {
      labels.push({ id: `r${i}`, x: (x0 + X(from + same)) / 2, y: floor + 6, text: rateText, strong: true, t: t.t });
    }
    if (t.t) hot.push({ t: t.t, x: x0, y: rect.y, w: wide, h: h + foot });
    if (opts.names && t.name !== named) {
      let run = 0;
      for (let k = i; k < treads.length && treads[k].name === t.name; k++) run += treads[k].amount;
      const x2 = X(from + run);
      if (x2 - x0 > t.name.length * 8) {
        labels.push({ id: `n${i}`, x: (x0 + x2) / 2, y: floor + 28, text: t.name, t: t.t });
      }
      named = t.name;
    }
    from += t.amount;
  });
  if (spare > 0 && X(span) - X(income) > 70) {
    labels.push({ id: "spare", x: (X(income) + X(span)) / 2, y: floor + 6, text: d.word.room });
  }
  return scene(dots, { labels, hot, shapes: [{ d: line, kind: "ink", alpha: 0.95, stroke: true }] });
}

export function taxDays(b: SalaryBreakdown): number {
  return Math.round(b.effectiveTaxRate * 365);
}

/** Days in each month of the tax year, which starts in April. */
const LENGTHS = [30, 31, 30, 31, 31, 30, 31, 30, 31, 31, 28, 31];
const monthIndex = (j: number) => (j + 3) % 12;

/** The date tax is "paid off" when the tax year starts on 1 April. */
export function taxFreedomDate(days: number, d: Dict): string {
  let left = Math.max(1, days);
  for (let j = 0; j < 12; j++) {
    if (left <= LENGTHS[j]) return d.date(left, d.months[monthIndex(j)]);
    left -= LENGTHS[j];
  }
  return d.date(31, d.months[2]);
}

/* 4. The year as 365 days, spent on each thing in turn. */
export function yearScene(rect: Rect, b: SalaryBreakdown, d: Dict): Scene {
  const segs = paySegs(b, d);
  const counts = apportion(segs.map((s) => s.value), 365);
  const kinds = segs.flatMap((s, i) => Array<DotKind>(counts[i]).fill(s.kind));
  if (rect.w < rect.h) return monthBlocks(rect, kinds, d.months);
  const gutter = d.months.some((m) => m.length > 4) ? 56 : 40;
  const col = Math.min(26, (rect.w - gutter) / 31);
  const row = Math.min(col * 2, rect.h / 12);
  const x0 = rect.x + (rect.w - gutter - col * 31) / 2 + gutter;
  const y0 = rect.y + (rect.h - row * 12) / 2;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let day = 0;
  LENGTHS.forEach((len, j) => {
    const m = d.months[monthIndex(j)];
    labels.push({ id: m, x: x0 - 10, y: y0 + (j + 0.5) * row - 10, align: "right", text: m });
    for (let k = 0; k < len; k++) {
      dots.push({
        at: "spot",
        x: x0 + (k + 0.5) * col,
        y: y0 + (j + 0.5) * row,
        r: Math.min(col * 0.42, row * 0.44),
        t: `money:${kinds[day] ?? "keep"}`,
        kind: kinds[day++] ?? "keep",
      });
    }
  });
  return scene(dots, { labels });
}

/** The same year in two countries: 365 days each, tax first. */
export function yearsScene(rect: Rect, rows: Array<{ id: PlaceId; label: string; cap: string; tax: number; social: number }>): Scene {
  const slot = rect.h / rows.length;
  const head = 30;
  const tall = Math.min(slot - head - 12, 230);
  // The number of rows that makes the days biggest
  const size = (deep: number) => Math.min(rect.w / Math.ceil(365 / deep), tall / deep);
  const deep = Array.from({ length: 30 }, (_, i) => i + 1).reduce((a, k) => (size(k) > size(a) ? k : a));
  const pitch = size(deep);
  const wide = Math.ceil(365 / deep) * pitch;
  const x0 = rect.x + (rect.w - wide) / 2;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  rows.forEach((c, i) => {
    const t = `whole:${c.id}`;
    const top = rect.y + i * slot + (slot - head - pitch * deep) / 2;
    for (let k = 0; k < 365; k++) {
      dots.push({
        at: "spot",
        x: x0 + (Math.floor(k / deep) + 0.5) * pitch,
        y: top + head + ((k % deep) + 0.5) * pitch,
        r: pitch * 0.4,
        kind: k < c.tax ? "tax" : k < c.tax + c.social ? "epf" : "keep",
        t,
      });
    }
    labels.push({ id: `l${c.id}`, x: x0, y: top, align: "left", text: c.label, strong: true, flag: c.id, t });
    labels.push({ id: `c${c.id}`, x: x0 + wide, y: top, align: "right", text: c.cap });
    hot.push({ t, x: rect.x, y: rect.y + i * slot, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot });
}

/** On a tall screen the year is twelve small calendars, which keeps every day big enough to see. */
function monthBlocks(rect: Rect, kinds: DotKind[], months: string[]): Scene {
  const pitch = Math.min(rect.w / 23, (rect.h - 4 * 26) / 23);
  const x0 = rect.x + (rect.w - pitch * 23) / 2;
  const tall = pitch * 6 + 26;
  const y0 = rect.y + Math.max(0, (rect.h - tall * 4) / 2);
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let day = 0;
  LENGTHS.forEach((len, j) => {
    const m = months[monthIndex(j)];
    const x = x0 + (j % 3) * pitch * 8;
    const y = y0 + Math.floor(j / 3) * tall;
    labels.push({ id: m, x, y, align: "left", text: m });
    for (let k = 0; k < len; k++) {
      dots.push({
        at: "spot",
        x: x + ((k % 7) + 0.5) * pitch,
        y: y + 26 + (Math.floor(k / 7) + 0.5) * pitch,
        r: pitch * 0.42,
        t: `money:${kinds[day] ?? "keep"}`,
        kind: kinds[day++] ?? "keep",
      });
    }
  });
  return scene(dots, { labels });
}
