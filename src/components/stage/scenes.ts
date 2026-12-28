import { formatNumber, formatShortPercent } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { GroupId, PlaceId } from "@/lib/world";

/** What a dot is. The canvas maps each to a theme colour. */
export type DotKind = "cost" | "tax" | "vat" | "epf" | "other" | "keep" | "boss" | "ink" | "ghost";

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
  | { at: "river"; river: River; u: number; side: number; r: number; kind: DotKind }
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

/** A stream that runs straight down, then turns off to one side. `dir` 0 never turns. */
export interface River {
  x: number;
  /** Where it starts, and the middle of the level part */
  y0: number;
  y1: number;
  R: number;
  dir: -1 | 0 | 1;
  /** Where it ends */
  x1: number;
  width: number;
}

const riverParts = (s: River) => {
  const down = s.y1 - s.y0 - s.R;
  const turn = (Math.PI / 2) * s.R;
  const along = s.dir ? Math.max(0, Math.abs(s.x1 - s.x) - s.R) : 0;
  return { down, turn, along, all: down + turn + along };
};
export const riverLength = (s: River) => riverParts(s).all;

/** A point `u` of the way along a stream, `o` pixels from its middle towards the inside of the bend. */
export function riverAt(s: River, u: number, o = 0): { x: number; y: number } {
  const { down, turn, all } = riverParts(s);
  const way = s.dir || 1;
  const l = u * all;
  if (l <= down || !s.dir) return { x: s.x + way * o, y: s.y0 + l };
  if (l <= down + turn) {
    const a = (l - down) / s.R;
    return { x: s.x + way * (s.R - Math.cos(a) * (s.R - o)), y: s.y1 - s.R + Math.sin(a) * (s.R - o) };
  }
  return { x: s.x + way * (s.R + l - down - turn), y: s.y1 - o };
}

/** The same stream, moved sideways and with another width: one thread of it */
const thread = (s: River, o: number, width: number): River => ({ ...s, x: s.x + (s.dir || 1) * o, y1: s.dir ? s.y1 - o : s.y1, R: s.dir ? Math.max(1, s.R - o) : 0, width });
const course = (s: River) =>
  s.dir
    ? `M${s.x} ${s.y0}V${s.y1 - s.R}A${s.R} ${s.R} 0 0 ${s.dir > 0 ? 0 : 1} ${s.x + s.dir * s.R} ${s.y1}H${s.x1}`
    : `M${s.x} ${s.y0}V${s.y1}`;

export interface Shape {
  /** Stroke width. Without one, lines are 2 thick */
  thick?: number;
  /** Fades with its topic, as dots do */
  t?: string;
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
  /** How much one dot stands for */
  per?: number;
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
const ORDER: DotKind[] = ["cost", "tax", "vat", "epf", "boss", "other", "ink", "ghost", "keep"];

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
    else if (d.at === "river") {
      far = Infinity;
      for (let u = 0; u <= 1; u += 0.05) {
        const q = riverAt(d.river, u);
        far = Math.min(far, Math.max(0, Math.hypot(q.x - x, q.y - y) - d.river.width / 2 - 4));
      }
    } else {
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

export interface Column {
  id: string;
  label: string;
  segs: Seg[];
  cap?: string;
  mine?: boolean;
  t?: string;
}

/** Columns built from dots, every dot worth the same amount across the chart. */
export function columnScene(rect: Rect, cols: Column[], opts: { every?: number; from?: number; under?: string; over?: string } = {}): Scene {
  const totals = cols.map((c) => c.segs.reduce((s, x) => s + x.value, 0));
  const max = Math.max(...totals, 1);
  // A low picture keeps its columns and drops the words about them
  if (rect.h < 190) opts = { ...opts, over: undefined, under: undefined };
  const head = opts.over ? 64 : 30;
  const h = Math.max(20, rect.h - (opts.under ? 56 : 34) - head);
  const slot = rect.w / cols.length;
  const colW = Math.min(slot * 0.74, 110);
  const area = totals.reduce((s, t) => s + (t / max) * h * colW, 0);
  const wide = Math.max(2, Math.round(colW / Math.sqrt(area / DOTS)));
  const pitch = colW / wide;
  const unit = (max * pitch) / (h * wide);
  const floor = rect.y + head + h;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const feet: SceneLabel[] = [];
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
      feet.push(foot);
    }
    if (c.cap) {
      labels.push({ id: `c${c.id}`, x: cx, y: floor - Math.ceil(n / wide) * pitch - 28, text: c.cap, strong: true, t: c.t });
      const cap = labels[labels.length - 1];
      if (slot < 60 && i === cols.length - 1) Object.assign(cap, { x: rect.x + rect.w, align: "right" });
    }
    if (c.t) hot.push({ t: c.t, x: cx - slot / 2, y: rect.y, w: slot, h: rect.h });
  });
  // Names that would touch give way to the one after them, so the last always stands
  let edge = Infinity;
  for (const foot of feet.reverse()) {
    const wide = textWidth(foot.text ?? "");
    const right = foot.align === "right" ? foot.x : foot.x + wide / 2;
    if (right > edge) continue;
    labels.push(foot);
    edge = right - wide - 6;
  }
  // What the two rows of figures are
  if (opts.over) labels.push({ id: "over", x: rect.x, y: rect.y, align: "left", text: opts.over });
  if (opts.under) labels.push({ id: "under", x: rect.x + rect.w / 2, y: floor + 32, text: opts.under });
  return scene(dots, { labels, hot, per: unit });
}

/** Wide bars of dots, one under another, for comparing a few whole things. */
export function barScene(rect: Rect, rows: Column[]): Scene {
  const totals = rows.map((c) => c.segs.reduce((s, x) => s + x.value, 0));
  const max = Math.max(...totals, 1);
  const slot = rect.h / rows.length;
  // Short screens drop the spare space before the bars get thin
  const head = slot < 74 ? 25 : 32;
  const thick = Math.max(5, Math.min(slot - head - (slot < 74 ? 5 : 14), 120));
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
    const name = fitted(c.label, rect.w - (c.cap ? textWidth(c.cap) + 10 : 0));
    labels.push({ id: `l${c.id}`, x: rect.x, y: top, align: "left", text: name, strong: true, t: c.t });
    if (c.cap) labels.push({ id: `c${c.id}`, x: rect.x + rect.w, y: top, align: "right", text: c.cap });
    if (c.t) hot.push({ t: c.t, x: rect.x, y: rect.y + i * slot, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot, per: unit });
}

let pen: CanvasRenderingContext2D | null = null;
/** How wide a label will be, in the page's own font. A plain guess where there is no page. */
export function textWidth(text: string): number {
  if (typeof document === "undefined") return text.length * 8;
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return text.length * 8;
  pen.font = `500 ${window.innerWidth < 640 ? 14.4 : 16}px ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width;
}

/** A name cut to the room there is for it */
export function fitted(name: string, room: number): string {
  while (name.length > 3 && textWidth(name) > room) name = `${name.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
  return name;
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

/** One stream of the money river, and the words at its end. */
export interface Flow {
  /** `earn`, `tax`, `epf`, `held`, `hand`, `left`, or a cost */
  id: string;
  kind: DotKind;
  name: string;
  value: number;
  figure: string;
  /** Part of it that is tax inside prices */
  hidden?: number;
  sub?: string;
}

/** Where the words of a stream stand on the picture. */
export interface Tile extends Flow {
  x: number;
  y: number;
  w: number;
  h: number;
  align: "left" | "right" | "center";
}

export interface Month {
  earn: Flow;
  /** Taken before pay arrives */
  taken: Flow[];
  hand: Flow;
  costs: Flow[];
  left: Flow;
}

/**
 * A month of money as one river. Pay comes in at the top, as wide as it is large. Each stream
 * leaves it in turn, and what is left runs out at the end. All widths are to the same scale.
 */
export function riverScene(rect: Rect, m: Month): { tiles: Tile[]; scene: Scene } {
  const wide = rect.w >= 600;
  const short = rect.h < 300;
  const earnH = Math.max(28, Math.min(wide ? 84 : 64, rect.h * 0.13));
  const lastH = Math.max(32, Math.min(wide ? 96 : 72, rect.h * 0.15));
  const top = rect.y + earnH;
  const room = rect.h - earnH - lastH;
  // A narrow screen has one side for words, so everything leaves the river in one line
  const lines: Array<{ dir: -1 | 1; list: Flow[] }> = wide
    ? [{ dir: -1, list: [...m.taken, m.hand] }, { dir: 1, list: m.costs }]
    : [{ dir: 1, list: [...m.taken, m.hand, ...m.costs] }];
  const spent = m.costs.reduce((s, c) => s + c.value, 0);
  const taken = m.taken.reduce((s, c) => s + c.value, 0);
  // Costs above take-home are squeezed into it
  const fit = Math.min(1, m.hand.value / Math.max(1, spent));
  const amount = (f: Flow) => (f.id === "hand" ? 0 : m.costs.includes(f) ? f.value * fit : f.value);
  const total = taken + m.hand.value || 1;
  const gap = short ? 8 : 16;
  const least = (n: number) => Math.min(room / n, wide ? 64 : 46);
  const need = (list: Flow[], scale: number) => list.reduce((s, f) => s + Math.max(least(list.length), amount(f) * scale + gap), 0);
  let W = Math.min(wide ? 420 : 200, rect.w * (wide ? 0.32 : 0.46));
  while (W > 40 && (lines.some((l) => l.list.length > 0 && need(l.list, W / total) > room + 1) || (!wide && ((m.left.value * W) / total) > lastH * 0.92))) W -= 3;
  const scale = W / total;
  const x0 = wide ? rect.x + rect.w / 2 - W / 2 : rect.x;
  const run = wide ? Math.min(190, rect.w * 0.12) : 24;

  const tiles: Tile[] = [];
  const dots: DotTarget[] = [];
  const shapes: Shape[] = [];
  const hot: Hot[] = [];
  const streams: Array<{ river: River; kind: DotKind; t: string }> = [];
  /** Nested soft strokes, brightest in the middle, so a flat line reads as a round tube of light */
  const glass = (river: River, kind: DotKind, t: string) => {
    const w = river.width;
    const line = (width: number, alpha: number, o = 0, k = kind) => shapes.push({ d: course(o ? thread(river, o, w) : river), kind: k, alpha, stroke: true, thick: width, t });
    if (w < 5) return line(w, 0.6);
    for (const [part, alpha] of [[1, 0.24], [0.86, 0.12], [0.7, 0.12], [0.52, 0.12], [0.34, 0.12]]) line(w * part, alpha);
    if (w > 9) line(Math.min(2.4, w * 0.08), 0.4, w * 0.36, "ink");
  };
  /** A bright bar across the end of a stream */
  const cap = (kind: DotKind, t: string, x1: number, y1: number, x2: number, y2: number) => shapes.push({ d: `M${x1} ${y1}L${x2} ${y2}`, kind, alpha: 1, stroke: true, thick: 5, t });
  const pour = (f: Flow, river: River) => {
    const t = `flow:${f.id}`;
    const inside = f.hidden && f.value ? (river.width * f.hidden) / f.value : 0;
    glass(river, f.kind, t);
    streams.push({ river, kind: f.kind, t });
    if (inside > 0.4) {
      const lace = thread(river, -(river.width - inside) / 2, Math.max(1.6, inside));
      shapes.push({ d: course(lace), kind: "vat", alpha: 0.95, stroke: true, thick: lace.width, t });
    }
    const half = river.width / 2;
    if (river.dir) cap(f.kind, t, river.x1, river.y1 - half, river.x1, river.y1 + half);
    else cap(f.kind, t, river.x - half, river.y1, river.x + half, river.y1);
  };

  let [from, to] = [x0, x0 + W];
  for (const { dir, list } of lines) {
    if (!list.length) continue;
    const spare = room - need(list, scale);
    let y = top;
    for (const f of list) {
      const w = amount(f) * scale;
      const h = Math.max(least(list.length), w + gap) + spare / list.length;
      const mid = y + h / 2;
      const edge = dir > 0 ? x0 + W + run : x0 - run;
      if (w > 0.2) {
        const x = dir > 0 ? to - w / 2 : from + w / 2;
        if (dir > 0) to -= w;
        else from += w;
        pour(f, { x, y0: top, y1: mid, R: Math.max(1, Math.min(w / 2 + (short ? 5 : 12), mid - top)), dir, x1: edge, width: Math.max(1.2, w - 1.5) });
      }
      const space = wide ? Math.min(300, x0 - rect.x - run - 10) : rect.x + rect.w - edge - 10;
      const tile: Tile = { ...f, align: dir > 0 ? "left" : "right", x: dir > 0 ? edge + 10 : edge - 10 - space, y, w: space, h };
      tiles.push(tile);
      hot.push({ t: `flow:${f.id}`, x: Math.min(tile.x, edge - (dir > 0 ? run : 0)), y, w: space + run + 10, h });
      y += h;
    }
  }

  // What is left runs out at the end
  const end = rect.y + rect.h - lastH / 2;
  const w = Math.max(0, to - from);
  if (w > 0.6 && m.left.value > 0) {
    const x = (from + to) / 2;
    pour(m.left, wide ? { x, y0: top, y1: rect.y + rect.h - lastH, R: 0, dir: 0, x1: x, width: w - 1.5 } : { x, y0: top, y1: end, R: Math.min(w / 2 + 10, end - top), dir: 1, x1: x0 + W + run, width: w - 1.5 });
  }
  const last: Tile = wide
    ? { ...m.left, align: "center", x: rect.x + rect.w / 2 - 200, y: rect.y + rect.h - lastH, w: 400, h: lastH }
    : { ...m.left, align: "left", x: x0 + W + run + 10, y: rect.y + rect.h - lastH, w: rect.w - W - run - 10, h: lastH };
  tiles.push(last);
  hot.push({ t: "flow:left", x: last.x, y: last.y, w: last.w, h: last.h });
  tiles.unshift({ ...m.earn, align: wide ? "center" : "left", x: wide ? rect.x + rect.w / 2 - 200 : rect.x, y: rect.y, w: wide ? 400 : rect.w, h: earnH - 10 });
  hot.push({ t: "flow:earn", x: tiles[0].x, y: rect.y, w: tiles[0].w, h: earnH });

  // Across the top, one bar for all of the pay, cut into what is taken and what reaches you
  let at = wide ? x0 : x0 + W;
  for (const f of [...m.taken, m.hand]) {
    const w = f.value * scale * (wide ? 1 : -1);
    if (Math.abs(w) > 1) cap(f.kind, `flow:${f.id}`, at + Math.sign(w), top - 5, at + w - Math.sign(w), top - 5);
    at += w;
  }

  const counts = apportion(streams.map((s) => Math.sqrt(s.river.width) * riverLength(s.river)), wide ? 760 : 520);
  streams.forEach(({ river, kind, t }, i) => {
    for (let j = 0; j < counts[i]; j++) {
      const side = ((j * 0.7548) % 1) - 0.5;
      dots.push({ at: "river", river, u: (j * 0.61803) % 1, side: side * 0.86, r: Math.min(river.width * 0.4, (wide ? 1.5 : 1.2) + ((j * 0.377) % 1) * (wide ? 1.8 : 1.3)), kind, t });
    }
  });
  return { tiles, scene: scene(dots, { shapes, hot }) };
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
    labels.push({ id: `l${k.id}`, x: rect.x, y: over ? y : mid - 11, align: "left", text: fitted(k.name, over ? rect.w : nameW - 10), t: k.t, strong: !!k.whole });
    labels.push({ id: `c${k.id}`, x: end + 8, y: mid - 11, align: "left", text: k.cap, strong: true });
    hot.push({ t: k.t, x: rect.x, y, w: rect.w, h: slot });
  });
  return scene(dots, { labels, hot, shapes });
}

export interface Block {
  id: PlaceId;
  name: string;
  /** Parts of 100, or nothing where the figure is not known */
  parts: Array<[DotKind, number]>;
  cap: string;
}

/** Two questions, each asked of two countries: a hundred dots for each answer, coloured in as far as the figure goes. */
export function blocksScene(rect: Rect, asks: Array<{ t: string; title: string; blocks: Block[] }>): Scene {
  const small = rect.h < 260;
  const top = small ? 20 : 30;
  const head = small ? 20 : 27;
  const gap = small ? 6 : 14;
  const between = 24;
  const slot = Math.min(rect.h / asks.length, 330);
  const y0 = rect.y + (rect.h - slot * asks.length) / 2;
  // Side by side or one below the other, and as many dots in a row as makes them biggest
  const best = [1, 2]
    .flatMap((cols) =>
      [2, 3, 4, 5, 6, 7, 8, 9, 10].map((deep) => {
        const across = Math.ceil(100 / deep);
        const lines = 2 / cols;
        const wide = (rect.w - between * (cols - 1)) / cols;
        const tall = (slot - top - gap - (lines - 1) * 8) / lines - head;
        return { cols, across, deep, wide, pitch: Math.min(wide / across, tall / deep) };
      })
    )
    .reduce((a, k) => (k.pitch > a.pitch ? k : a));
  const { cols, across, deep, wide, pitch } = best;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  const hot: Hot[] = [];
  asks.forEach((ask, a) => {
    const y = y0 + a * slot;
    labels.push({ id: `a${a}`, x: rect.x, y, align: "left", text: ask.title });
    hot.push({ t: ask.t, x: rect.x, y, w: rect.w, h: slot });
    ask.blocks.forEach((b, i) => {
      const x = rect.x + (i % cols) * (wide + between);
      const by = y + top + Math.floor(i / cols) * (head + pitch * deep + 8);
      const room = Math.max(pitch * across, Math.min(wide, 220));
      let name = b.name;
      const free = room - textWidth(b.cap) - 38;
      name = fitted(name, free);
      labels.push({ id: `n${a}${b.id}`, x, y: by, align: "left", text: name, flag: b.id, t: ask.t });
      labels.push({ id: `c${a}${b.id}`, x: x + room, y: by, align: "right", text: b.cap, strong: true });
      const rest = Math.max(0, 100 - b.parts.reduce((s, [, v]) => s + v, 0));
      const kinds: Array<[DotKind, number]> = [...b.parts, ["ghost", rest]];
      let n = 0;
      apportion(kinds.map(([, v]) => v), 100).forEach((count, k) => {
        for (let j = 0; j < count; j++, n++)
          dots.push({ at: "spot", x: x + (Math.floor(n / deep) + 0.5) * pitch, y: by + head + ((n % deep) + 0.5) * pitch, r: pitch * 0.4, kind: kinds[k][0], t: ask.t });
      });
    });
  });
  return scene(dots, { labels, hot });
}
