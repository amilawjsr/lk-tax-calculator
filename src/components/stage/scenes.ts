import { formatNumber, formatShortPercent } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { GroupId, PlaceId } from "@/lib/world";
import type { StageId } from "../stages";

/** What a dot is. The canvas maps each to a theme colour. */
export type DotKind = "tax" | "vat" | "epf" | "other" | "keep" | "boss" | "ink" | "ghost";

/**
 * Where a dot belongs. Most sit still. A `ring` dot rolls round a tube, and a
 * `stream` dot travels along its strand, and a `globe` dot turns with the world,
 * so their place depends on time.
 */
export type DotTarget = {
  /** What a tap on this dot opens, such as `money:tax` or `country:VN`. Dots of one topic light up together */
  t?: string;
} & (
  | {
      at: "spot";
      x: number;
      y: number;
      r: number;
      kind: DotKind;
      /** Seconds to stay at `from` before setting off, counted from the start of the scene */
      wait?: number;
      from?: { x: number; y: number };
    }
  | { at: "ring"; cx: number; cy: number; R: number; tube: number; a: number; b: number; r: number; kind: DotKind }
  | { at: "stream"; strand: Strand; u: number; side: number; r: number; kind: DotKind }
  | { at: "globe"; ball: Ball; lon: number; lat: number; r: number; kind: DotKind });

/** A ball of the world. A small one is only for show and keeps turning by itself */
export interface Ball {
  cx: number;
  cy: number;
  R: number;
  small?: boolean;
}

/** Which way the world faces: the longitude and latitude at the front, in degrees. Shared by every globe. */
export const facing = { lon: 80, lat: 12 };

const RAD = Math.PI / 180;
/** Where a point of the world stands on the screen. `z` is above zero on the side you can see. */
export function onBall(b: Ball, lon: number, lat: number, f = facing, lift = 1): { x: number; y: number; z: number } {
  const [a, p, q] = [(lon - f.lon) * RAD, lat * RAD, f.lat * RAD];
  const x = Math.cos(p) * Math.sin(a);
  const depth = Math.cos(p) * Math.cos(a);
  const y = Math.sin(p) * Math.cos(q) - depth * Math.sin(q);
  const z = Math.sin(p) * Math.sin(q) + depth * Math.cos(q);
  return { x: b.cx + x * b.R * lift, y: b.cy - y * b.R * lift, z: z * b.R * lift };
}

export interface Strand {
  kind: DotKind;
  /** Position along the flow of each column, and the strand's centre there */
  main: number[];
  cross: number[];
  width: number;
  vertical: boolean;
}

export interface Shape {
  d: string;
  kind: DotKind;
  alpha: number;
  stroke?: boolean;
  /** Fades in along this line: from x, y to x, y */
  along?: [number, number, number, number];
}

export interface SceneLabel {
  id: string;
  x: number;
  y: number;
  align?: "center" | "left" | "right";
  value?: string;
  text?: string;
  kind?: DotKind;
  /** A large rolling number, centred on x and y */
  big?: boolean;
  /** A figure that rolls. With `count` it climbs from zero as its jar fills */
  n?: number;
  count?: { wait: number; time: number };
  size?: number;
  strong?: boolean;
  flag?: PlaceId;
  /** What a tap opens */
  t?: string;
}

/** An area that opens a topic wherever it is tapped, not only on its dots. */
export interface Hot {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Scene {
  dots: DotTarget[];
  labels: SceneLabel[];
  shapes: Shape[];
  hot: Hot[];
  /** Ripples spread from here */
  pulse?: { x: number; y: number };
  /** The world, where the picture is one. Dragging turns it */
  globe?: Ball & { home: { lon: number; lat: number; name: string }; names: Partial<Record<string, string>> };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Seg {
  kind: DotKind;
  value: number;
  text: string;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const DOTS = 900;
const ORDER: DotKind[] = ["tax", "vat", "epf", "boss", "other", "ink", "ghost", "keep"];

/** Dots keep the same order in every scene, so each one travels instead of being swapped. */
function scene(dots: DotTarget[], rest: Partial<Scene> = {}): Scene {
  const rank = (k: DotKind) => ORDER.indexOf(k);
  return {
    dots: [...dots].sort((a, b) => rank(a.kind) - rank(b.kind)),
    labels: [],
    shapes: [],
    hot: [],
    ...rest,
  };
}

/** The topic under a point: an area if there is one, else the nearest dot or strand. */
export function topicAt(s: Scene, x: number, y: number): string | null {
  const area = s.hot.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
  if (area) return area.t;
  let best: string | null = null;
  let near = 22;
  const strands = new Set<Strand>();
  for (const d of s.dots) {
    if (!d.t) continue;
    let far: number;
    if (d.at === "spot") far = Math.hypot(d.x - x, d.y - y) - d.r;
    else if (d.at === "globe") {
      const q = onBall(d.ball, d.lon, d.lat);
      if (q.z < 0) continue;
      far = Math.hypot(q.x - x, q.y - y) - d.r;
    } else if (d.at === "ring") far = Math.max(0, Math.hypot(d.cx + Math.cos(d.a) * d.R - x, d.cy + Math.sin(d.a) * d.R - y) - d.tube);
    else {
      if (strands.has(d.strand)) continue;
      strands.add(d.strand);
      const { main, vertical, width } = d.strand;
      const [m, c] = vertical ? [y, x] : [x, y];
      if (m < main[0] || m > main[2]) continue;
      far = Math.max(0, Math.abs(strandAt(d.strand, (m - main[0]) / (main[2] - main[0])).c - c) - width / 2);
    }
    if (far < near) {
      near = far;
      best = d.t;
    }
  }
  return best;
}

/** Splits `total` into whole parts proportional to `weights`, with nothing lost to rounding. */
export function apportion(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (w / sum) * total);
  const out = exact.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => ({ i, rest: v - Math.floor(v) }))
    .sort((a, b) => b.rest - a.rest)
    .forEach(({ i }) => {
      if (left-- > 0) out[i] += 1;
    });
  return out;
}

export function paySegs(b: SalaryBreakdown, d: Dict): Seg[] {
  return (
    [
      { kind: "tax", value: b.apitMonthly, text: d.word.tax },
      { kind: "epf", value: b.employeeEpfMonthly, text: d.word.epf },
      { kind: "other", value: b.otherDeductionsMonthly, text: d.word.other },
      { kind: "keep", value: b.netMonthly, text: d.word.keep },
    ] as Seg[]
  ).filter((s) => s.value > 0.5);
}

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
  const small = segs.length > 3 ? 0.17 : 0.23;
  const free = span - gap * (segs.length - 1);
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
function spread(labels: SceneLabel[], axis: "x" | "y", gap: number, min: number, max: number) {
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

function ribbon(s: Strand): string {
  const n = 48;
  const edge = (side: number) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const { m, c } = strandAt(s, i / n);
      const across = c + (side * s.width) / 2;
      return s.vertical ? `${across.toFixed(1)} ${m.toFixed(1)}` : `${m.toFixed(1)} ${across.toFixed(1)}`;
    });
  return `M${edge(-1).join("L")}L${edge(1).reverse().join("L")}Z`;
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
  const gutter = 40;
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

export interface Column {
  id: string;
  label: string;
  segs: Seg[];
  cap?: string;
  mine?: boolean;
  t?: string;
}

/** Columns built from dots, every dot worth the same amount across the chart. */
export function columnScene(rect: Rect, cols: Column[], opts: { every?: number; from?: number } = {}): Scene {
  const totals = cols.map((c) => c.segs.reduce((s, x) => s + x.value, 0));
  const max = Math.max(...totals, 1);
  const head = 30;
  const h = rect.h - 34 - head;
  const slot = rect.w / cols.length;
  const colW = Math.min(slot * 0.74, 110);
  const area = totals.reduce((s, t) => s + (t / max) * h * colW, 0);
  const wide = Math.max(2, Math.round(colW / Math.sqrt(area / DOTS)));
  const pitch = colW / wide;
  const unit = (max * pitch) / (h * wide);
  const floor = rect.y + head + h;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  cols.forEach((c, i) => {
    const cx = rect.x + (i + 0.5) * slot;
    const counts = apportion(c.segs.map((s) => s.value), Math.round(totals[i] / unit));
    let n = 0;
    c.segs.forEach((s, k) => {
      for (let j = 0; j < counts[k]; j++, n++) {
        dots.push({
          at: "spot",
          x: cx - colW / 2 + ((n % wide) + 0.5) * pitch,
          y: floor - (Math.floor(n / wide) + 0.5) * pitch,
          r: pitch * (s.kind === "ghost" ? 0.24 : 0.41),
          kind: s.kind,
          t: c.t,
        });
      }
    });
    if (!opts.every || (i + (opts.from ?? 0)) % opts.every === 0) {
      const foot: SceneLabel = { id: `l${c.id}`, x: cx, y: floor + 8, text: c.label, strong: c.mine, t: c.t };
      if (slot < 30 && i === cols.length - 1) Object.assign(foot, { x: rect.x + rect.w, align: "right" });
      labels.push(foot);
    }
    if (c.cap) {
      labels.push({ id: `c${c.id}`, x: cx, y: floor - Math.ceil(n / wide) * pitch - 28, text: c.cap, strong: true, t: c.t });
      const cap = labels[labels.length - 1];
      if (slot < 60 && i === cols.length - 1) Object.assign(cap, { x: rect.x + rect.w, align: "right" });
    }
    if (c.t) hot.push({ t: c.t, x: cx - slot / 2, y: rect.y, w: slot, h: rect.h });
  });
  return scene(dots, { labels, hot });
}

/** Wide bars of dots, one under another, for comparing a few whole things. */
export function barScene(rect: Rect, rows: Column[]): Scene {
  const totals = rows.map((c) => c.segs.reduce((s, x) => s + x.value, 0));
  const max = Math.max(...totals, 1);
  const slot = rect.h / rows.length;
  const head = 32;
  const thick = Math.min(slot - head - 14, 120);
  const area = totals.reduce((s, t) => s + (t / max) * rect.w * thick, 0);
  const deep = Math.max(2, Math.round(thick / Math.sqrt(area / DOTS)));
  const pitch = thick / deep;
  const unit = (max * pitch) / (rect.w * deep);
  const across = Math.min(pitch, rect.w / Math.ceil(Math.round(max / unit) / deep));
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  rows.forEach((c, i) => {
    const top = rect.y + i * slot + (slot - head - thick) / 2;
    const counts = apportion(c.segs.map((s) => s.value), Math.round(totals[i] / unit));
    let n = 0;
    c.segs.forEach((s, k) => {
      for (let j = 0; j < counts[k]; j++, n++) {
        dots.push({
          at: "spot",
          x: rect.x + (Math.floor(n / deep) + 0.5) * across,
          y: top + head + ((n % deep) + 0.5) * pitch,
          r: across * 0.41,
          kind: s.kind,
          t: c.t,
        });
      }
    });
    labels.push({ id: `l${c.id}`, x: rect.x, y: top, align: "left", text: c.label, strong: true, t: c.t });
    if (c.cap) labels.push({ id: `c${c.id}`, x: rect.x + rect.w, y: top, align: "right", text: c.cap });
    if (c.t) hot.push({ t: c.t, x: rect.x, y: rect.y + i * slot, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot });
}

let pen: CanvasRenderingContext2D | null = null;
/** How wide a label will be, in the page's own font. A plain guess where there is no page. */
function textWidth(text: string): number {
  if (typeof document === "undefined") return text.length * 8;
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return text.length * 8;
  pen.font = `500 ${window.innerWidth < 640 ? 14.4 : 16}px ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width;
}

export interface Row {
  /** A country, or a group of them when `group` is set */
  id: string;
  group?: GroupId;
  name: string;
  segs: Seg[];
  cap: string;
}

/**
 * Countries ranked in rows, best at the top. Where the screen is too short for all of them,
 * it keeps the top ones and always `mine`, each still numbered with its true place.
 */
export function rankScene(rect: Rect, all: Row[], mine: PlaceId, capW: number, most = 99, around = false): Scene {
  const fit = Math.max(3, Math.min(most, Math.floor(rect.h / 21)));
  const ranked = all.map((row, i) => ({ ...row, place: i + 1 }));
  const at = ranked.findIndex((r) => r.id === mine);
  let rows = at >= fit ? [...ranked.slice(0, fit - 1), ranked[at]] : ranked.slice(0, fit);
  if (around && ranked.length > fit) {
    // Too many to show: keep the top, the bottom, and the ones just above and below `mine`
    const last = ranked.length - 1;
    const wanted = new Set([at, 0, last]);
    for (let k = 1; wanted.size < fit; k++) {
      for (const i of [at - k, at + k, k, last - k]) if (i >= 0 && i <= last && wanted.size < fit) wanted.add(i);
    }
    rows = ranked.filter((_, i) => wanted.has(i));
  }
  const slot = Math.min(rect.h / rows.length, 52);
  const top = rect.y + (rect.h - slot * rows.length) / 2;
  const nameW = Math.min(rect.w * 0.63, 66 + Math.max(...rows.map((r) => textWidth(r.name))));
  const barW = Math.max(48, rect.w - nameW - capW);
  const totals = rows.map((r) => r.segs.reduce((s, x) => s + Math.max(0, x.value), 0));
  const max = Math.max(...totals, 1e-9);
  const thick = Math.min(slot * 0.62, 26);
  const area = totals.reduce((s, t) => s + (t / max) * barW * thick, 0);
  const deep = Math.max(1, Math.round(thick / Math.sqrt(area / DOTS)));
  const pitch = thick / deep;
  const long = Math.max(1, Math.floor(barW / pitch));
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  rows.forEach((row, i) => {
    const mid = top + (i + 0.5) * slot;
    const t = row.group ? `group:${row.group}` : `country:${row.id}`;
    const counts = apportion(row.segs.map((s) => Math.max(0, s.value)), Math.round((totals[i] / max) * long * deep));
    let k = 0;
    row.segs.forEach((s, j) => {
      for (let c = 0; c < counts[j]; c++, k++) {
        dots.push({
          at: "spot",
          x: rect.x + nameW + (Math.floor(k / deep) + 0.5) * pitch,
          y: mid - thick / 2 + ((k % deep) + 0.5) * pitch,
          r: pitch * 0.41,
          kind: s.kind,
          t,
        });
      }
    });
    const strong = row.id === mine;
    labels.push({ id: `p${row.id}`, x: rect.x + 20, y: mid - 11, align: "right", text: String(row.place), strong });
    labels.push({ id: `l${row.id}`, x: rect.x + 27, y: mid - 11, align: "left", text: row.name, t, flag: row.group ? undefined : (row.id as PlaceId), strong });
    labels.push({ id: `c${row.id}`, x: rect.x + rect.w, y: mid - 11, align: "right", text: row.cap, strong });
    hot.push({ t, x: rect.x, y: mid - slot / 2, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot });
}

/* A month of living costs: each day is a flower of dots. */
export function monthScene(rect: Rect, spent: number): Scene {
  const perRow = rect.w > rect.h * 1.05 ? 6 : 5;
  const rows = 30 / perRow;
  const cell = Math.min(rect.w / perRow, rect.h / rows, 130);
  const x0 = rect.x + (rect.w - cell * perRow) / 2;
  const y0 = rect.y + (rect.h - cell * rows) / 2;
  const petals = 24;
  const step = (cell * 0.4) / Math.sqrt(petals);
  const dots: DotTarget[] = [];
  for (let day = 0; day < 30; day++) {
    for (let p = 0; p < petals; p++) {
      const used = day + (p + 0.5) / petals < spent;
      const rad = step * Math.sqrt(p + 0.5);
      dots.push({
        at: "spot",
        x: x0 + ((day % perRow) + 0.5) * cell + Math.cos(p * GOLDEN) * rad,
        y: y0 + (Math.floor(day / perRow) + 0.5) * cell + Math.sin(p * GOLDEN) * rad,
        r: step * 0.68,
        kind: used ? "ink" : "keep",
        t: used ? "living:spent" : "living:saved",
      });
    }
  }
  return scene(dots);
}

export interface Bubble {
  id: string;
  value: number;
  x: number;
  y: number;
  r: number;
}

/** Packs circles whose size follows their value, kept big enough to read and tap. */
export function packBubbles(rect: Rect, items: Array<{ id: string; value: number }>): Bubble[] {
  if (!items.length) return [];
  const max = Math.sqrt(items[0].value);
  const side = Math.sqrt((rect.w * rect.h) / items.length);
  const big = Math.min(side * (side < 130 ? 0.46 : 0.62), rect.w * 0.3, rect.h * 0.34, 150);
  // On tiny screens the circles shrink rather than run into each other
  const small = Math.min(46, big, side * 0.4);
  const gap = Math.min(22, side * 0.12);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const list = items.map((it, i) => ({
    ...it,
    r: Math.max(small, big * (Math.sqrt(it.value) / max)),
    x: cx + Math.cos(i * GOLDEN) * 40 * Math.sqrt(i) * (rect.w / rect.h),
    y: cy + Math.sin(i * GOLDEN) * 40 * Math.sqrt(i),
  }));
  for (let turn = 0; turn < 400; turn++) {
    for (const p of list) {
      p.x += (cx - p.x) * 0.01;
      p.y += (cy - p.y) * 0.01;
    }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [p, q] = [list[i], list[j]];
        const dx = q.x - p.x || 0.01;
        const dy = q.y - p.y || 0.01;
        const dist = Math.hypot(dx, dy);
        const over = p.r + q.r + gap - dist;
        if (over <= 0) continue;
        p.x -= (dx / dist) * over * 0.5;
        p.y -= (dy / dist) * over * 0.5;
        q.x += (dx / dist) * over * 0.5;
        q.y += (dy / dist) * over * 0.5;
      }
      const p = list[i];
      p.x = Math.min(rect.x + rect.w - p.r - 8, Math.max(rect.x + p.r + 8, p.x));
      p.y = Math.min(rect.y + rect.h - p.r - 8, Math.max(rect.y + p.r + 8, p.y));
    }
  }
  return list;
}

export function bubbleScene(bubbles: Bubble[], picked: string | null): Scene {
  const girth = bubbles.map((b) => b.r);
  const counts = apportion(girth, Math.min(DOTS, Math.round(girth.reduce((a, v) => a + v, 0) * 1.5)));
  return scene(
    bubbles.flatMap((b, i) =>
      Array.from({ length: counts[i] }, (_, j) => ({
        at: "ring" as const,
        cx: b.x, cy: b.y, R: b.r, tube: 6,
        a: (j / counts[i]) * Math.PI * 2,
        b: j * GOLDEN,
        r: 1.9,
        kind: (b.id === picked ? "ink" : "keep") as DotKind,
        t: `move:${b.id}`,
      }))
    )
  );
}

export interface WheelDate {
  id: string;
  /** Days from today */
  days: number;
  when: string;
  text: string;
}

/* The year ahead as a clock face, starting at today. */
export function wheelScene(rect: Rect, dates: WheelDate[]): Scene {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  // Room beside the ring for the longest name, not counting vowel signs that sit on other letters
  const longest = Math.max(0, ...dates.map((k) => k.text.replace(/\p{Mn}/gu, "").length));
  const R = Math.max(40, Math.min(rect.w / 2 - Math.max(116, longest * 9 + 18), rect.h / 2 - 50));
  // Narrow screens stretch the ring, which gives the labels room
  const tall = Math.max(R, Math.min(rect.h / 2 - 34, R * 2.6));
  const next = dates[0]?.days ?? 0;
  const marks = new Map(dates.map((d) => [d.days, d]));
  const angle = (d: number) => -Math.PI / 2 + (d / 365) * Math.PI * 2;
  const dots: DotTarget[] = [];
  for (let d = 0; d < 365; d++) {
    const hit = marks.get(d);
    const ahead = dates.find((k) => k.days >= d);
    dots.push({
      at: "spot",
      x: cx + Math.cos(angle(d)) * R,
      y: cy + Math.sin(angle(d)) * tall,
      r: hit ? (d === next ? 11 : 7) : d < next ? 2.6 : 1.5,
      kind: hit ? (d === next ? "tax" : "keep") : d < next ? "tax" : "ghost",
      // The days before a date belong to it, so its card lights the way there
      t: ahead && `date:${ahead.id}`,
    });
  }
  const labels = dates.map((d): SceneLabel => {
    const a = angle(d.days);
    const c = Math.cos(a);
    return {
      id: d.id,
      t: `date:${d.id}`,
      x: cx + c * (R + 18),
      y: cy + Math.sin(a) * (tall + 10) - 22,
      align: c > 0 ? "left" : "right",
      text: d.text,
      value: d.when,
    };
  });
  for (const side of ["left", "right"] as const) {
    const list = labels.filter((l) => l.align === side);
    spread(list, "y", 44, rect.y, rect.y + rect.h - 42);
    for (const l of list) {
      // Sit just outside the ring at the part of the label nearest its middle
      const off = Math.max(0, l.y - cy, cy - l.y - 42) / tall;
      const reach = Math.sqrt(Math.max(0, 1 - off * off)) * R + 18;
      l.x = cx + (side === "left" ? reach : -reach);
    }
  }
  return scene(dots, { labels });
}

/** A round flag in the crowd of all countries */
export interface Face {
  id: PlaceId;
  x: number;
  y: number;
  r: number;
}

/**
 * Every country at once, best at the top left. Sri Lanka stands in a row of its own,
 * so whoever is above does better and whoever is below does worse.
 */
export function packFaces(rect: Rect, list: PlaceId[], mine: PlaceId): Face[] {
  const at = list.indexOf(mine);
  const above = list.slice(0, at);
  const below = list.slice(at + 1);
  const strip = Math.min(64, Math.max(40, rect.h * 0.14));
  let size = 50;
  const perRow = () => Math.max(1, Math.floor(rect.w / size));
  const lines = () => Math.ceil(above.length / perRow()) + Math.ceil(below.length / perRow());
  while (size > 8 && lines() * size + strip > rect.h - 8) size -= 0.5;
  const cols = perRow();
  const step = Math.min(rect.w / cols, size * 1.15);
  const cx = rect.x + rect.w / 2;
  const top = rect.y + (rect.h - lines() * size - strip) / 2;
  const lay = (ids: PlaceId[], y0: number, first: number): Face[] =>
    ids.map((id, i) => {
      // `first` places start the block, which lets the part-filled row sit at the outer edge
      const row = i < first ? 0 : 1 + Math.floor((i - first) / cols);
      const col = i < first ? i : (i - first) % cols;
      const wide = i < first ? first : Math.min(cols, ids.length - first - (row - 1) * cols);
      return { id, x: cx + (col - (wide - 1) / 2) * step, y: y0 + (row + 0.5) * size, r: size * 0.39 };
    });
  const up = above.length % cols || Math.min(cols, above.length);
  const mid = top + Math.ceil(above.length / cols) * size + strip / 2;
  return [
    ...lay(above, top, up),
    { id: mine, x: rect.x + rect.w * 0.2, y: mid, r: strip * 0.36 },
    ...lay(below, mid + strip / 2, Math.min(cols, below.length)),
  ];
}

/** A coloured ring behind each flag, and a line of dots at Sri Lanka's level. */
export function crowdScene(rect: Rect, faces: Face[], kinds: Partial<Record<PlaceId, DotKind>>, mine: PlaceId, name: string): Scene {
  const own = faces.find((f) => f.id === mine)!;
  const dots: DotTarget[] = faces.map((f) => ({ at: "spot", x: f.x, y: f.y, r: f.r + Math.max(2, f.r * 0.17), kind: kinds[f.id] ?? "other", t: `country:${f.id}` }));
  const from = own.x + own.r + 24 + textWidth(name);
  const line = (a: number, z: number) => {
    for (let x = a; x < z; x += 9) dots.push({ at: "spot", x, y: own.y, r: 1.7, kind: "ink" });
  };
  line(rect.x, own.x - own.r - 9);
  line(from, rect.x + rect.w);
  return scene(dots, { labels: [{ id: "mine", x: own.x + own.r + 12, y: own.y - 11, align: "left", text: name, strong: true, t: `country:${mine}` }], pulse: { x: own.x, y: own.y } });
}

export interface Duel {
  id: string;
  title: string;
  /** What the two figures mean, in words */
  says: string;
  sides: [Side, Side];
}
interface Side {
  id: PlaceId;
  name: string;
  value: number;
  cap: string;
  kind: DotKind;
}

/** Two countries face to face. From the middle, each bar grows towards its own flag. */
export function duelScene(rect: Rect, duels: Duel[]): Scene {
  const head = 34;
  const cx = rect.x + rect.w / 2;
  const slot = Math.min((rect.h - head) / duels.length, 132);
  const top = rect.y + (rect.h - head - slot * duels.length) / 2;
  const talk = slot >= 74;
  const thick = Math.max(8, Math.min(slot - (talk ? 54 : 26), 40));
  const capW = 10 + Math.max(...duels.flatMap((q) => q.sides.map((s) => textWidth(s.cap))));
  const barW = Math.min(rect.w / 2 - capW - 5, 420);
  const share = (q: Duel, s: Side) => Math.max(0, s.value) / Math.max(...q.sides.map((o) => o.value), 1e-9);
  const area = duels.reduce((sum, q) => sum + q.sides.reduce((a, s) => a + share(q, s), 0) * barW * thick, 0);
  const deep = Math.max(1, Math.round(thick / Math.sqrt(area / DOTS)));
  const pitch = thick / deep;
  const dots: DotTarget[] = [];
  const hot: Hot[] = [];
  const labels: SceneLabel[] = duels[0].sides.map((s, j) => ({
    id: `name${j}`, x: cx + (j ? 14 : -14), y: top, align: j ? "left" : "right", text: s.name, flag: s.id, strong: true, t: `country:${s.id}`,
  }));
  duels.forEach((q, i) => {
    const y0 = top + head + i * slot;
    const mid = y0 + 23 + thick / 2;
    labels.push({ id: `t${q.id}`, x: cx, y: y0, text: q.title, t: `ask:${q.id}` });
    q.sides.forEach((s, j) => {
      const way = j ? 1 : -1;
      const long = Math.max(1, Math.round((share(q, s) * barW) / pitch));
      for (let k = 0; k < long * deep; k++) {
        dots.push({
          at: "spot",
          x: cx + way * (5 + (Math.floor(k / deep) + 0.5) * pitch),
          y: mid - thick / 2 + ((k % deep) + 0.5) * pitch,
          r: pitch * 0.41,
          kind: s.kind,
          t: `ask:${q.id}`,
        });
      }
      labels.push({ id: `c${q.id}${j}`, x: cx + way * (13 + long * pitch), y: mid - 11, align: j ? "left" : "right", text: s.cap, strong: true });
    });
    if (talk) labels.push({ id: `s${q.id}`, x: cx, y: mid + thick / 2 + 4, text: q.says, strong: true });
    hot.push({ t: `ask:${q.id}`, x: rect.x, y: y0, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot, shapes: [{ d: `M${cx} ${top + head}V${top + head + slot * duels.length - 8}`, kind: "ghost", alpha: 0.25, stroke: true }] });
}

/** A block of the blueprint. It opens a view, zooming in from where it stands. */
export interface Tile {
  to: StageId;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Colour of the money in it. Doors to other rooms have none */
  kind?: DotKind;
  title: string;
  figure?: string;
  sub?: string;
  /** Room kept free on the right for the small picture */
  pad?: number;
}

export interface Plan {
  earn: { title: string; value: number };
  /** Where pay goes first. The one marked `on` flows on into `then` */
  first: Array<{ to: StageId; kind: DotKind; title: string; value: number; sub?: string; on?: boolean }>;
  then: Array<{ to: StageId; kind: DotKind; title: string; value: number; sub?: string }>;
  doors: Array<{ to: StageId; title: string; sub: string; art: "world" | "move" | "marks" | "bubbles"; marks?: [number, number] }>;
}

/** Splits a length by weight, while no part falls below `least`. */
function shareOut(weights: number[], length: number, least: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const min = Math.min(least, length / weights.length);
  const extra = weights.map((w) => Math.max(0, (w / sum) * length - min));
  const all = extra.reduce((a, b) => a + b, 0) || 1;
  return extra.map((e) => min + (e / all) * (length - min * weights.length));
}

/**
 * The blueprint: a month of money as a river running through blocks, with doors to
 * everything else. Tall screens flow down, wide ones flow to the right.
 */
export function blueprint(rect: Rect, plan: Plan, land: Record<string, number[]>): { tiles: Tile[]; scene: Scene } {
  const tall = rect.w < 520 || rect.w < rect.h * 1.15;
  const gapC = tall ? 8 : Math.min(14, rect.h * 0.03);
  // Along the flow: earn, stream, first, stream, then
  const unit = tall ? Math.min(1.35, rect.h / 520) : rect.w / 1300;
  const doorSpace = tall ? 184 * unit : Math.max(230, rect.w * 0.26);
  const M = tall ? rect.h - doorSpace : rect.w - doorSpace - Math.max(20, rect.w * 0.03);
  const C = tall ? rect.w : rect.h;
  const parts = tall ? [0.2, 0.12, 0.27, 0.12, 0.29] : [0.2, 0.13, 0.24, 0.13, 0.3];
  const at = parts.map((_, i) => parts.slice(0, i).reduce((a, b) => a + b, 0) * M * (tall ? 0.965 : 1));
  const deep = parts.map((p) => p * M * (tall ? 0.965 : 1));
  const tile = (m: number, md: number, c: number, cd: number): Rect =>
    tall ? { x: rect.x + c, y: rect.y + m, w: cd, h: md } : { x: rect.x + m, y: rect.y + c, w: md, h: cd };
  const money = (v: number) => formatNumber(v);

  const tiles: Tile[] = [{ to: "payday", kind: "ink", title: plan.earn.title, figure: money(plan.earn.value), ...tile(at[0], deep[0], 0, C) }];
  const column = (list: Array<{ value: number }>, least: number) => {
    const size = shareOut(list.map((k) => k.value), C - gapC * (list.length - 1), least);
    let c = 0;
    return size.map((s) => {
      const from = c;
      c += s + gapC;
      return { from, size: s, mid: from + s / 2 };
    });
  };
  const one = column(plan.first, tall ? Math.min(96, C * 0.27) : C * 0.24);
  const two = column(plan.then, tall ? Math.min(104, C * 0.29) : C * 0.25);
  plan.first.forEach((k, i) => tiles.push({ to: k.to, kind: k.kind, title: k.title, figure: money(k.value), sub: k.sub, ...tile(at[2], deep[2], one[i].from, one[i].size) }));
  plan.then.forEach((k, i) => tiles.push({ to: k.to, kind: k.kind, title: k.title, figure: money(k.value), sub: k.sub, ...tile(at[4], deep[4], two[i].from, two[i].size) }));

  const strands: Strand[] = [];
  const m0 = tall ? rect.y : rect.x;
  const c0 = tall ? rect.x : rect.y;
  const flow = (list: Array<{ kind: DotKind; value: number }>, ends: typeof one, from: { from: number; size: number }, a: number, z: number) => {
    const sum = list.reduce((s, k) => s + k.value, 0) || 1;
    const scale = Math.min((from.size * 0.8) / sum, ...list.map((k, i) => (k.value > 0 ? (ends[i].size * 0.86) / k.value : Infinity)));
    let c = from.from + (from.size - sum * scale) / 2;
    list.forEach((k, i) => {
      const width = k.value * scale;
      if (width > 0.4) strands.push({ kind: k.kind, main: [m0 + a, m0 + z, m0 + z + 0.01], cross: [c0 + c + width / 2, c0 + ends[i].mid, c0 + ends[i].mid], width: Math.max(2, width), vertical: tall });
      c += width;
    });
  };
  flow(plan.first, one, { from: 0, size: C }, at[0] + deep[0] + 3, at[2] - 3);
  const on = plan.first.findIndex((k) => k.on);
  if (on >= 0) flow(plan.then, two, one[on], at[2] + deep[2] + 3, at[4] - 3);

  const dots: DotTarget[] = [];
  const shapes: Shape[] = [];
  const area = strands.map((s) => s.width * (s.main[2] - s.main[0]));
  const counts = apportion(area, Math.min(620, Math.round(area.reduce((a, b) => a + b, 0) / 34)));
  strands.forEach((strand, i) => {
    shapes.push({ d: ribbon(strand), kind: strand.kind, alpha: 0.2 });
    for (let j = 0; j < counts[i]; j++) {
      dots.push({ at: "stream", strand, u: (j * 0.61803) % 1, side: ((j * 0.7548) % 1) - 0.5, r: tall ? 1.7 : 2.1, kind: strand.kind });
    }
  });

  // Doors to the other rooms, each with a small picture of what is behind it
  const cols = tall ? 2 : 1;
  const rows = Math.ceil(plan.doors.length / cols);
  const gapD = tall ? 8 : gapC;
  const dw = ((tall ? rect.w : doorSpace) - gapD * (cols - 1)) / cols;
  const dh = ((tall ? doorSpace : rect.h) - gapD * (rows - 1)) / rows;
  const dx0 = tall ? rect.x : rect.x + rect.w - doorSpace;
  const dy0 = tall ? rect.y + rect.h - doorSpace : rect.y;
  plan.doors.forEach((k, i) => {
    const x = dx0 + (i % cols) * (dw + gapD);
    const y = dy0 + Math.floor(i / cols) * (dh + gapD);
    const R = Math.min(dh * 0.36, dw * (tall ? 0.115 : 0.15));
    tiles.push({ to: k.to, title: k.title, sub: k.sub, x, y, w: dw, h: dh, pad: R < 12 ? 0 : R * 2 + dh * 0.13 });
    const [cx, cy] = [x + dw - R - dh * 0.13, y + dh / 2];
    if (R < 12) return;
    if (k.art === "world") {
      const ball: Ball = { cx, cy, R, small: true };
      for (const [id, spots] of Object.entries(land)) {
        for (let j = 0; j < spots.length; j += id === "LK" ? 2 : 8) {
          dots.push({ at: "globe", ball, lon: spots[j], lat: spots[j + 1], r: id === "LK" ? 3 : Math.max(0.9, R * 0.045), kind: id === "LK" ? "keep" : "other" });
        }
      }
    } else if (k.art === "move") {
      const strand: Strand = { kind: "keep", main: [cx - R, cx + R, cx + R + 0.01], cross: [cy + R * 0.55, cy - R * 0.55, cy - R * 0.55], width: 5, vertical: false };
      for (let j = 0; j < 16; j++) dots.push({ at: "stream", strand, u: j / 16, side: 0, r: 1.8, kind: "ink" });
      dots.push({ at: "spot", x: cx - R, y: cy + R * 0.55, r: R * 0.24, kind: "keep" }, { at: "spot", x: cx + R, y: cy - R * 0.55, r: R * 0.24, kind: "epf" });
    } else if (k.art === "marks") {
      const [good, bad] = k.marks ?? [0, 0];
      const step = (R * 2) / Math.max(good, bad);
      for (let j = 0; j < good; j++) dots.push({ at: "spot", x: cx - R + (j + 0.5) * step, y: cy - step * 0.5, r: step * 0.36, kind: "keep" });
      for (let j = 0; j < bad; j++) dots.push({ at: "spot", x: cx - R + (j + 0.5) * step, y: cy + step * 0.5, r: step * 0.36, kind: "tax" });
    } else {
      [[-0.42, 0.1, 0.52], [0.5, -0.42, 0.36], [0.42, 0.52, 0.26]].forEach(([px, py, r], n) => {
        const all = Math.max(14, Math.round((r * R * Math.PI * 2) / 4.2));
        for (let j = 0; j < all; j++) dots.push({ at: "spot", x: cx + (px + Math.cos((j / all) * Math.PI * 2) * r) * R, y: cy + (py + Math.sin((j / all) * Math.PI * 2) * r) * R, r: 1.3, kind: (["keep", "epf", "ink"] as const)[n] });
      });
    }
  });
  return { tiles, scene: scene(dots, { shapes }) };
}

/** The world as a ball of dots you can turn. Every country with a figure opens with a tap. */
export function globeScene(rect: Rect, land: Record<string, number[]>, places: Partial<Record<string, DotKind>>, mine: PlaceId, names: Partial<Record<string, string>>): Scene {
  const ball: Ball = { cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2, R: Math.min(rect.w, rect.h) / 2 - 6 };
  const r = Math.max(1.7, ball.R * 0.021);
  const dots: DotTarget[] = [];
  for (const [id, spots] of Object.entries(land)) {
    const kind = places[id];
    const own = id === mine;
    for (let i = 0; i < spots.length; i += 2) {
      dots.push({ at: "globe", ball, lon: spots[i], lat: spots[i + 1], r: own ? Math.max(6, r * 1.7) : kind ? (spots.length < 5 ? r * 1.25 : r) : r * 0.55, kind: kind ?? "ghost", t: kind && `country:${id}` });
    }
  }
  const [lon, lat] = land[mine];
  return scene(dots, { globe: { ...ball, home: { lon, lat, name: names[mine] ?? "" }, names } });
}

export interface Rung {
  id: string;
  name: string;
  value: number;
  kind: DotKind;
  cap: string;
  t: string;
  /** Starts again from the left, for a start or a total */
  whole?: Seg[];
}

/** Costs added one under another, each starting where the last one ended. */
export function ladderScene(rect: Rect, rungs: Rung[], top: number): Scene {
  const slot = Math.min(rect.h / rungs.length, 62);
  const y0 = rect.y + (rect.h - slot * rungs.length) / 2;
  const capW = Math.max(...rungs.map((k) => textWidth(k.cap))) + 14;
  const nameW = Math.min(rect.w * 0.56, Math.max(...rungs.map((k) => textWidth(k.name))) + 24);
  // Names go above the bars where there is height for them, which leaves the bars the full width
  const over = slot >= 46;
  const x0 = rect.x + (over ? 0 : nameW);
  const barW = rect.w - capW - (over ? 0 : nameW);
  const thick = Math.max(6, Math.min(over ? slot - 32 : slot * 0.6, 24));
  const deep = Math.max(1, Math.round(thick / 7));
  const pitch = thick / deep;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  const shapes: Shape[] = [];
  let run = 0;
  rungs.forEach((k, i) => {
    const y = y0 + i * slot;
    const mid = over ? y + 25 + thick / 2 : y + slot / 2;
    const segs = k.whole ?? [{ kind: k.kind, value: k.value, text: k.name }];
    let v = k.whole ? 0 : run;
    for (const s of segs) {
      const from = x0 + (v / top) * barW;
      const wide = (s.value / top) * barW;
      const n = Math.max(1, Math.round(wide / pitch));
      for (let c = 0; c < n * deep; c++) {
        dots.push({ at: "spot", x: from + (Math.floor(c / deep) + 0.5) * Math.min(pitch, Math.max(wide / n, 2)), y: mid - thick / 2 + ((c % deep) + 0.5) * pitch, r: pitch * 0.41, kind: s.kind, t: k.t });
      }
      v += s.value;
    }
    const end = x0 + (v / top) * barW;
    run = v;
    if (i < rungs.length - 1) shapes.push({ d: `M${end} ${mid + thick / 2 + 2}V${mid + slot - thick / 2 - 2}`, kind: "ghost", alpha: 0.5, stroke: true });
    labels.push({ id: `l${k.id}`, x: rect.x, y: over ? y : mid - 11, align: "left", text: k.name, t: k.t, strong: !!k.whole });
    labels.push({ id: `c${k.id}`, x: end + 8, y: mid - 11, align: "left", text: k.cap, strong: true });
    hot.push({ t: k.t, x: rect.x, y, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot, shapes });
}

export interface Mark {
  id: string;
  good: boolean;
  title: string;
  says: string;
}

/** A report card: a cluster of dots for each point, strong ones first. */
export function marksScene(rect: Rect, marks: Mark[]): Scene {
  const cols = rect.w > 620 ? 2 : 1;
  const rows = Math.ceil(marks.length / cols);
  const slot = Math.min(rect.h / rows, cols > 1 ? 150 : 104);
  const wide = rect.w / cols;
  const y0 = rect.y + (rect.h - slot * rows) / 2;
  const R = Math.min(slot * 0.36, 34);
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  marks.forEach((k, i) => {
    // Two columns put the strong points on the left and the weak ones on the right
    const x = rect.x + Math.floor(i / rows) * wide;
    const y = y0 + (i % rows) * slot;
    const cy = y + slot / 2;
    const n = 48;
    for (let j = 0; j < n; j++) {
      const rad = R * Math.sqrt((j + 0.5) / n);
      dots.push({ at: "spot", x: x + R + Math.cos(j * GOLDEN) * rad, y: cy + Math.sin(j * GOLDEN) * rad, r: R * 0.115, kind: k.good ? "keep" : "tax", t: `mark:${k.id}` });
    }
    const roomy = slot >= 50;
    labels.push({ id: k.id, x: x + R * 2 + 16, y: roomy ? cy - 23 : cy - 11, align: "left", text: k.title, strong: true, t: `mark:${k.id}` });
    if (roomy) labels.push({ id: `s${k.id}`, x: x + R * 2 + 16, y: cy + 1, align: "left", text: k.says });
    hot.push({ t: `mark:${k.id}`, x, y, w: wide, h: slot });
  });
  return scene(dots, { labels, hot });
}
