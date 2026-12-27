import { formatNumber, formatShortPercent } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { GroupId, PlaceId } from "@/lib/world";

/** What a dot is. The canvas maps each to a theme colour. */
export type DotKind = "tax" | "epf" | "other" | "keep" | "boss" | "ink" | "ghost";

/**
 * Where a dot belongs. Most sit still. A `ring` dot rolls round a tube, and a
 * `stream` dot travels along its strand, so their place depends on time.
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
  | { at: "stream"; strand: Strand; u: number; side: number; r: number; kind: DotKind });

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
    else if (d.at === "ring") far = Math.max(0, Math.hypot(d.cx + Math.cos(d.a) * d.R - x, d.cy + Math.sin(d.a) * d.R - y) - d.tube);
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

/* An eight-hour day as a clock face that starts at nine. */
export function clockScene(rect: Rect, b: SalaryBreakdown, d: Dict): Scene {
  const outer = Math.min(rect.w / 2 - 50, (rect.h - 74) / 2.14);
  const tube = outer * 0.19;
  const R = outer - tube;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const segs = paySegs(b, d);
  const counts = apportion(segs.map((s) => s.value), DOTS);
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let done = 0;
  segs.forEach((s, i) => {
    for (let j = 0; j < counts[i]; j++, done++) {
      dots.push({
        at: "ring", cx, cy, R, tube,
        a: -Math.PI / 2 + ((done + 0.5) / DOTS) * Math.PI * 2,
        b: j * GOLDEN,
        r: Math.max(1.6, outer * 0.0145),
        kind: s.kind,
        t: `money:${s.kind}`,
      });
    }
  });
  const ticks: string[] = [];
  for (let hour = 0; hour < 8; hour++) {
    const a = -Math.PI / 2 + (hour / 8) * Math.PI * 2;
    const [c, q] = [Math.cos(a), Math.sin(a)];
    ticks.push(`M${cx + c * outer * 1.08} ${cy + q * outer * 1.08}L${cx + c * (outer * 1.08 + 7)} ${cy + q * (outer * 1.08 + 7)}`);
    if (hour % 2 === 0) {
      labels.push({
        id: `h${hour}`, x: cx + c * (outer * 1.08 + 12), y: cy + q * (outer * 1.08 + 22) - 11,
        align: c > 0.5 ? "left" : c < -0.5 ? "right" : "center",
        text: `${9 + hour}:00`, strong: true,
      });
    }
  }
  const hourly = (b.netMonthly * 12) / (52 * 40);
  const digits = formatNumber(hourly).length;
  labels.push({
    id: "mid", t: "money:keep", x: cx, y: cy, big: true, n: hourly,
    text: R - tube > 82 ? d.clock.hour : undefined,
    size: Math.min(outer * 0.42, ((R - tube) * 1.62) / (digits * 0.56)),
  });
  return scene(dots, { labels, shapes: [{ d: ticks.join(""), kind: "ink", alpha: 0.7, stroke: true }] });
}

/* 2. The money map. Every strand keeps its colour from start to finish. */
export function flowScene(rect: Rect, b: SalaryBreakdown, d: Dict): Scene {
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
    shapes.push({ d: ribbon(strand), kind: s.kind, alpha: 0.42, along: vertical ? [0, ends[0], 0, ends[2]] : [ends[0], 0, ends[2], 0] });
    for (let j = 0; j < counts[i]; j++) {
      dots.push({
        at: "stream",
        strand,
        u: (j * 0.61803) % 1,
        side: ((j * 0.7548) % 1) - 0.5,
        r: vertical ? 1.9 : 2.5,
        kind: s.kind,
        t: `money:${s.kind}`,
      });
    }
  });

  const put = (id: string, m: number, c: number, value: string, text: string, t: string, kind?: DotKind): SceneLabel =>
    vertical ? { id, t, x: c, y: m, value, text, kind } : { id, t, x: m, y: c - 24, value, text, kind, align: id === "start" ? "right" : "left" };
  const mean = (list: number[]) => list.reduce((a, v) => a + v, 0) / list.length;
  labels.push(
    put("start", vertical ? m0 - 4 : ends[0] - 16, (Math.min(...start) + Math.max(...start)) / 2, formatNumber(total), employee ? d.word.companyPays : d.word.clientsPay, "money:gross")
  );
  const endAt = vertical ? ends[2] + 8 : ends[2] + 16;
  const saved = strands.filter((s) => s.kind === "epf" || s.kind === "boss");
  strands.forEach((s, i) => {
    if (s.kind === "epf" || s.kind === "boss") return;
    const name = { keep: d.word.account, tax: d.word.tax, other: d.word.deductions }[s.kind as "keep" | "tax" | "other"];
    labels.push(put(s.kind, endAt, finish[i], formatNumber(s.value), name, `money:${s.kind}`, s.kind));
  });
  if (saved.length) {
    labels.push(
      put("saved", endAt, mean(saved.map((s) => finish[strands.indexOf(s)])), formatNumber(b.totalRetirementSavingsMonthly), d.word.retirement, "money:epf", "epf")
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
      t: `money:${kind}`,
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

/** The dots of the world map: columns, rows, and for each country a flat list of column, row, column, row */
export interface WorldMap {
  cols: number;
  rows: number;
  dots: Record<string, number[]>;
}

/** The world in dots. `mine` is drawn large and named, and every country with a figure opens with a tap. */
export function mapScene(rect: Rect, map: WorldMap, places: Partial<Record<string, DotKind>>, mine: PlaceId, name: string): Scene {
  const across = Math.min(rect.w / map.cols, (rect.h - 24) / map.rows);
  // A tall screen has room to spare, so the rows open up a little
  const down = Math.min((rect.h - 24) / map.rows, across * 1.3);
  const left = rect.x + (rect.w - across * map.cols) / 2;
  const top = rect.y + (rect.h - down * map.rows) / 2;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let pulse: Scene["pulse"];
  for (const [id, cells] of Object.entries(map.dots)) {
    const kind = places[id];
    for (let i = 0; i < cells.length; i += 2) {
      const x = left + (cells[i] + 0.5) * across;
      const y = top + (cells[i + 1] + 0.5) * down;
      const own = id === mine;
      dots.push({ at: "spot", x, y, r: own ? Math.max(across * 0.95, 5) : across * (kind ? 0.43 : 0.24), kind: kind ?? "ghost", t: kind && `country:${id}` });
      if (own) {
        labels.push({ id: "mine", x, y: y + Math.max(across, 5) + 3, text: name, strong: true, t: `country:${id}` });
        pulse = { x, y };
      }
    }
  }
  return scene(dots, { labels, pulse });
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
