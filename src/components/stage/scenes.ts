import { formatNumber, formatShortPercent } from "@/lib/formatters";
import type { SalaryBreakdown } from "@/lib/tax-engine";

/** What a dot is. The canvas maps each to a theme colour. */
export type DotKind = "tax" | "epf" | "other" | "keep" | "boss" | "ink" | "ghost";

/**
 * Where a dot belongs. Most sit still. A `ring` dot rolls round a tube, and a
 * `stream` dot travels along its strand, so their place depends on time.
 */
export type DotTarget =
  | { at: "spot"; x: number; y: number; r: number; kind: DotKind }
  | { at: "ring"; cx: number; cy: number; R: number; tube: number; a: number; b: number; r: number; kind: DotKind }
  | { at: "stream"; strand: Strand; u: number; side: number; r: number; kind: DotKind };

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
  n?: number;
  size?: number;
  strong?: boolean;
}

export interface Hot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Shown while the pointer rests here */
  title: string;
  lines: Array<{ kind: DotKind; text: string }>;
}

export interface Scene {
  dots: DotTarget[];
  labels: SceneLabel[];
  shapes: Shape[];
  hot: Hot[];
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
const ORDER: DotKind[] = ["tax", "epf", "boss", "other", "ink", "ghost", "keep"];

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

export function paySegs(b: SalaryBreakdown): Seg[] {
  return (
    [
      { kind: "tax", value: b.apitMonthly, text: "Tax" },
      { kind: "epf", value: b.employeeEpfMonthly, text: "EPF" },
      { kind: "other", value: b.otherDeductionsMonthly, text: "Other" },
      { kind: "keep", value: b.netMonthly, text: "You keep" },
    ] as Seg[]
  ).filter((s) => s.value > 0.5);
}

/* 1. A rolling ring. The length of each arc is its share of pay. */
export function ringScene(rect: Rect, b: SalaryBreakdown): Scene {
  const outer = Math.min(rect.w / 2 - 8, (rect.h - 60) / 2.14);
  const tube = outer * 0.19;
  const R = outer - tube;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + 58 + outer * 1.07;
  // Perspective makes the near side of the tube reach a little past its true edge
  const edge = outer * 1.07;
  const segs = paySegs(b);
  const counts = apportion(segs.map((s) => s.value), DOTS);
  const gap = segs.length > 1 ? 0.07 : 0;
  const free = Math.PI * 2 - gap * segs.length;
  const small = segs.filter((s) => s.kind !== "keep");
  const smallShare = small.reduce((s, x) => s + x.value, 0) / b.grossMonthly;
  // Whatever leaves your pay is centred at the top, where the labels have room
  let angle = -Math.PI / 2 - (smallShare * free + gap * small.length) / 2;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  segs.forEach((s, i) => {
    const span = (counts[i] / DOTS) * free;
    for (let j = 0; j < counts[i]; j++) {
      dots.push({
        at: "ring", cx, cy, R, tube,
        a: angle + ((j + 0.5) / counts[i]) * span,
        b: j * GOLDEN,
        r: Math.max(1.6, outer * 0.0145),
        kind: s.kind,
      });
    }
    if (s.kind !== "keep") {
      const mid = angle + span / 2;
      labels.push({
        id: s.kind,
        x: cx + Math.cos(mid) * (edge + 16),
        y: cy + Math.sin(mid) * (edge + 32) - 26,
        align: Math.cos(mid) < -0.12 ? "right" : Math.cos(mid) > 0.12 ? "left" : "center",
        value: formatNumber(s.value),
        text: s.text,
        kind: s.kind,
      });
    }
    angle += span + gap;
  });
  spread(labels.filter((l) => l.align === "left"), "y", 44, rect.y, cy);
  const digits = formatNumber(b.netMonthly).length;
  labels.push({
    id: "mid", x: cx, y: cy, big: true, n: b.netMonthly,
    text: R - tube > 82 ? "yours, every month" : undefined,
    size: Math.min(outer * 0.42, ((R - tube) * 1.62) / (digits * 0.56)),
  });
  return scene(dots, { labels });
}

/* 2. The money map. Every strand keeps its colour from start to finish. */
export function flowScene(rect: Rect, b: SalaryBreakdown): Scene {
  const vertical = rect.w < 560;
  const employee = b.totalEmployerContributionsMonthly > 0;
  const strands = [
    { kind: "keep" as const, value: b.netMonthly },
    { kind: "other" as const, value: b.otherDeductionsMonthly },
    { kind: "tax" as const, value: b.apitMonthly },
    { kind: "epf" as const, value: b.employeeEpfMonthly },
    { kind: "boss" as const, value: b.totalEmployerContributionsMonthly },
  ].filter((s) => s.value > 0.5);
  const total = strands.reduce((s, x) => s + x.value, 0);
  const M = vertical ? rect.h : rect.w;
  const C = vertical ? rect.w : rect.h;
  const m0 = vertical ? rect.y : rect.x;
  const c0 = vertical ? rect.x : rect.y;
  const pad = vertical ? 46 : 118;
  const ends = [m0 + pad, m0 + M * 0.42, m0 + M - (vertical ? 58 : 150)];
  const gap = vertical ? 34 : 46;
  const room = C - gap * Math.max(1, strands.length - 1) - (vertical ? 30 : 10);
  const scale = (room * 0.92) / total;

  // Each column stacks the strands in the same order with its own spacing
  const column = (gapBefore: (k: DotKind, i: number) => number) => {
    const gaps = strands.map((s, i) => (i ? gapBefore(s.kind, i) : 0));
    const size = total * scale + gaps.reduce((a, g) => a + g, 0);
    let at = c0 + (C - size) / 2;
    return strands.map((s, i) => {
      at += gaps[i];
      const mid = at + (s.value * scale) / 2;
      at += s.value * scale;
      return mid;
    });
  };
  const start = column(() => 0);
  const middle = column((k) => (k === "boss" ? gap : 0));
  const finish = column((k) => (k === "boss" ? 3 : gap));

  const counts = apportion(strands.map((s) => s.value), DOTS);
  const dots: DotTarget[] = [];
  const shapes: Shape[] = [];
  const labels: SceneLabel[] = [];
  strands.forEach((s, i) => {
    const strand: Strand = {
      kind: s.kind,
      main: ends,
      cross: [start[i], middle[i], finish[i]],
      width: s.value * scale,
      vertical,
    };
    shapes.push({ d: ribbon(strand), kind: s.kind, alpha: 0.2 });
    for (let j = 0; j < counts[i]; j++) {
      dots.push({
        at: "stream",
        strand,
        u: (j * 0.61803) % 1,
        side: ((j * 0.7548) % 1) - 0.5,
        r: vertical ? 1.9 : 2.5,
        kind: s.kind,
      });
    }
  });

  const put = (id: string, m: number, c: number, value: string, text: string, kind?: DotKind): SceneLabel =>
    vertical ? { id, x: c, y: m, value, text, kind } : { id, x: m, y: c - 24, value, text, kind, align: id === "start" ? "right" : "left" };
  const mean = (list: number[]) => list.reduce((a, v) => a + v, 0) / list.length;
  labels.push(
    put("start", vertical ? m0 - 4 : ends[0] - 16, (Math.min(...start) + Math.max(...start)) / 2, formatNumber(total), employee ? "Company pays" : "Clients pay")
  );
  const endAt = vertical ? ends[2] + 8 : ends[2] + 16;
  const saved = strands.filter((s) => s.kind === "epf" || s.kind === "boss");
  strands.forEach((s, i) => {
    if (s.kind === "epf" || s.kind === "boss") return;
    const name = { keep: "Your account", tax: "Tax", other: "Deductions" }[s.kind as "keep" | "tax" | "other"];
    labels.push(put(s.kind, endAt, finish[i], formatNumber(s.value), name, s.kind));
  });
  if (saved.length) {
    labels.push(
      put("saved", endAt, mean(saved.map((s) => finish[strands.indexOf(s)])), formatNumber(b.totalRetirementSavingsMonthly), "Retirement", "epf")
    );
  }
  spread(labels.slice(1), vertical ? "x" : "y", vertical ? 78 : 50, vertical ? rect.x + 40 : rect.y, vertical ? rect.x + rect.w - 40 : rect.y + rect.h - 44);
  return scene(dots, { labels, shapes });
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
}

/**
 * 3 and 10. Income runs left to right and the tax rate rises from the floor,
 * so the area of the steps is the tax itself, to scale.
 */
const TOP_RATE = 0.4;
export function stairScene(rect: Rect, treads: Tread[], opts: { spare?: number; names?: boolean } = {}): Scene {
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
    const rateText = t.rate === 0 ? "Free" : formatShortPercent(t.rate, 0);
    let same = 0;
    for (let k = i; k < treads.length && treads[k].rate === t.rate; k++) same += treads[k].amount;
    if (X(from + same) - x0 > 32 && treads[i - 1]?.rate !== t.rate) {
      labels.push({ id: `r${i}`, x: (x0 + X(from + same)) / 2, y: floor + 6, text: rateText, strong: true });
    }
    hot.push({
      id: `t${i}`, x: x0, y: rect.y, w: wide, h,
      title: `${t.name}, ${formatNumber(t.amount)}`,
      lines: [{ kind: t.rate ? "tax" : "keep", text: t.rate ? `${rateText} = ${formatNumber(t.amount * t.rate)} tax` : "No tax" }],
    });
    if (opts.names && t.name !== named) {
      let run = 0;
      for (let k = i; k < treads.length && treads[k].name === t.name; k++) run += treads[k].amount;
      const x2 = X(from + run);
      if (x2 - x0 > t.name.length * 7) {
        labels.push({ id: `n${i}`, x: (x0 + x2) / 2, y: floor + 28, text: t.name });
      }
      named = t.name;
    }
    from += t.amount;
  });
  if (spare > 0 && X(span) - X(income) > 70) {
    labels.push({ id: "spare", x: (X(income) + X(span)) / 2, y: floor + 6, text: "Room left" });
  }
  return scene(dots, { labels, hot, shapes: [{ d: line, kind: "ink", alpha: 0.95, stroke: true }] });
}

export function taxDays(b: SalaryBreakdown): number {
  return Math.round(b.effectiveTaxRate * 365);
}

const MONTHS = [
  ["Apr", 30], ["May", 31], ["Jun", 30], ["Jul", 31], ["Aug", 31], ["Sep", 30],
  ["Oct", 31], ["Nov", 30], ["Dec", 31], ["Jan", 31], ["Feb", 28], ["Mar", 31],
] as const;

/** The date tax is "paid off" when the tax year starts on 1 April. */
export function taxFreedomDate(days: number): string {
  let left = Math.max(1, days);
  for (const [m, len] of MONTHS) {
    if (left <= len) return `${left} ${m}`;
    left -= len;
  }
  return "31 Mar";
}

/* 4. The year as 365 days, spent on each thing in turn. */
export function yearScene(rect: Rect, b: SalaryBreakdown): Scene {
  const segs = paySegs(b);
  const counts = apportion(segs.map((s) => s.value), 365);
  const kinds = segs.flatMap((s, i) => Array<DotKind>(counts[i]).fill(s.kind));
  if (rect.w < rect.h) return monthBlocks(rect, kinds);
  const gutter = 40;
  const col = Math.min(26, (rect.w - gutter) / 31);
  const row = Math.min(col * 2, rect.h / 12);
  const x0 = rect.x + (rect.w - gutter - col * 31) / 2 + gutter;
  const y0 = rect.y + (rect.h - row * 12) / 2;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let day = 0;
  MONTHS.forEach(([m, len], j) => {
    labels.push({ id: m, x: x0 - 10, y: y0 + (j + 0.5) * row - 10, align: "right", text: m });
    for (let d = 0; d < len; d++) {
      dots.push({
        at: "spot",
        x: x0 + (d + 0.5) * col,
        y: y0 + (j + 0.5) * row,
        r: Math.min(col * 0.42, row * 0.44),
        kind: kinds[day++] ?? "keep",
      });
    }
  });
  return scene(dots, { labels });
}

/** On a tall screen the year is twelve small calendars, which keeps every day big enough to see. */
function monthBlocks(rect: Rect, kinds: DotKind[]): Scene {
  const pitch = Math.min(rect.w / 23, (rect.h - 4 * 26) / 23);
  const x0 = rect.x + (rect.w - pitch * 23) / 2;
  const tall = pitch * 6 + 26;
  const y0 = rect.y + Math.max(0, (rect.h - tall * 4) / 2);
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let day = 0;
  MONTHS.forEach(([m, len], j) => {
    const x = x0 + (j % 3) * pitch * 8;
    const y = y0 + Math.floor(j / 3) * tall;
    labels.push({ id: m, x, y, align: "left", text: m });
    for (let d = 0; d < len; d++) {
      dots.push({
        at: "spot",
        x: x + ((d % 7) + 0.5) * pitch,
        y: y + 26 + (Math.floor(d / 7) + 0.5) * pitch,
        r: pitch * 0.42,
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
        });
      }
    });
    if (!opts.every || (i + (opts.from ?? 0)) % opts.every === 0) {
      labels.push({ id: `l${c.id}`, x: cx, y: floor + 8, text: c.label, strong: c.mine });
    }
    if (c.cap) {
      labels.push({ id: `c${c.id}`, x: cx, y: floor - Math.ceil(n / wide) * pitch - 28, text: c.cap, strong: true });
      const cap = labels[labels.length - 1];
      if (slot < 60 && i === cols.length - 1) Object.assign(cap, { x: rect.x + rect.w, align: "right" });
    }
    hot.push({
      id: c.id, x: cx - slot / 2, y: rect.y, w: slot, h: h + head,
      title: c.label,
      lines: c.segs.map((s) => ({ kind: s.kind, text: `${s.text} ${formatNumber(s.value)}` })),
    });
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
        });
      }
    });
    labels.push({ id: `l${c.id}`, x: rect.x, y: top, align: "left", text: c.label, strong: true });
    if (c.cap) labels.push({ id: `c${c.id}`, x: rect.x + rect.w, y: top, align: "right", text: c.cap });
  });
  return scene(dots, { labels });
}

/** Whole units in a block, such as the next hundred rupees or the thirty days of a month. */
export function blockScene(rect: Rect, kinds: DotKind[], perRow: number, centreFrom = 0): Scene {
  const rows = Math.ceil(kinds.length / perRow);
  const pitch = Math.min(rect.w / perRow, rect.h / rows);
  const x0 = rect.x + (rect.w - pitch * perRow) / 2;
  const y0 = rect.y + (rect.h - pitch * rows) / 2 + centreFrom;
  return scene(
    kinds.map((kind, i) => ({
      at: "spot",
      x: x0 + ((i % perRow) + 0.5) * pitch,
      y: y0 + (Math.floor(i / perRow) + 0.5) * pitch,
      r: pitch * 0.41,
      kind,
    }))
  );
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
  const big = Math.min(side * 0.62, rect.w * 0.3, rect.h * 0.34, 150);
  const small = Math.min(46, big);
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
        const over = p.r + q.r + 22 - dist;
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
  const R = Math.max(46, Math.min(rect.w / 2 - 116, rect.h / 2 - 50));
  // Narrow screens stretch the ring, which gives the labels room
  const tall = Math.max(R, Math.min(rect.h / 2 - 34, R * 2.6));
  const next = dates[0]?.days ?? 0;
  const marks = new Map(dates.map((d) => [d.days, d]));
  const angle = (d: number) => -Math.PI / 2 + (d / 365) * Math.PI * 2;
  const dots: DotTarget[] = [];
  for (let d = 0; d < 365; d++) {
    const hit = marks.get(d);
    dots.push({
      at: "spot",
      x: cx + Math.cos(angle(d)) * R,
      y: cy + Math.sin(angle(d)) * tall,
      r: hit ? (d === next ? 11 : 7) : d < next ? 2.6 : 1.5,
      kind: hit ? (d === next ? "tax" : "keep") : d < next ? "tax" : "ghost",
    });
  }
  const labels = dates.map((d): SceneLabel => {
    const a = angle(d.days);
    const c = Math.cos(a);
    return {
      id: d.id,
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
