import { formatNumber, formatShortPercent } from "@/lib/formatters";
import type { SalaryBreakdown } from "@/lib/tax-engine";

/** What a dot is. The canvas maps each to a colour; "boss" dots are drawn hollow. */
export type DotKind = "tax" | "epf" | "other" | "keep" | "boss";

export interface DotTarget {
  x: number;
  y: number;
  r: number;
  kind: DotKind;
}

export interface Ring {
  inner: number;
  outer: number;
}

export interface SceneLabel {
  id: string;
  x: number;
  y: number;
  align: "center" | "left" | "right";
  value?: string;
  text: string;
  kind?: DotKind;
}

export interface Scene {
  dots: DotTarget[];
  labels: SceneLabel[];
  rings: { cx: number; cy: number; list: Ring[] } | null;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const MAX_DOTS = 900;
const MONTHS = [
  ["Apr", 30], ["May", 31], ["Jun", 30], ["Jul", 31], ["Aug", 31], ["Sep", 30],
  ["Oct", 31], ["Nov", 30], ["Dec", 31], ["Jan", 31], ["Feb", 28], ["Mar", 31],
] as const;

export function dotUnit(gross: number): number {
  for (let scale = 100; ; scale *= 10) {
    for (const m of [1, 2, 5]) {
      if (gross / (scale * m) <= MAX_DOTS) return scale * m;
    }
  }
}

/** Splits `total` into whole parts proportional to `weights`, with nothing lost to rounding. */
export function apportion(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (w / sum) * total);
  const out = exact.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, rest: v - Math.floor(v) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] += 1;
    left -= 1;
  }
  return out;
}

interface Counts {
  tax: number;
  epf: number;
  other: number;
  keep: number;
  boss: number;
  gross: number;
}

function countDots(b: SalaryBreakdown): Counts {
  const gross = Math.round(b.grossMonthly / dotUnit(b.grossMonthly));
  const [tax, epf, other, keep] = apportion(
    [b.apitMonthly, b.employeeEpfMonthly, b.otherDeductionsMonthly, b.netMonthly],
    gross
  );
  const boss = Math.round(
    b.totalEmployerContributionsMonthly / dotUnit(b.grossMonthly)
  );
  return { tax, epf, other, keep, boss, gross };
}

/** The order dots keep for life, so each one travels rather than being swapped. */
function kindsInOrder(c: Counts, withBoss: boolean): DotKind[] {
  return [
    ...Array<DotKind>(c.tax).fill("tax"),
    ...Array<DotKind>(c.epf).fill("epf"),
    ...Array<DotKind>(c.other).fill("other"),
    ...Array<DotKind>(c.keep).fill("keep"),
    ...Array<DotKind>(withBoss ? c.boss : 0).fill("boss"),
  ];
}

const centre = (r: Rect) => ({ cx: r.x + r.w / 2, cy: r.y + r.h / 2 });

/** Small screens get a wider opening, or the figure inside would touch the dots. */
export const isTight = (rect: Rect) => Math.min(rect.w, rect.h) < 270;
export const holeRatio = (rect: Rect) => (isTight(rect) ? 0.72 : 0.6);

/** Sunflower ring around an open centre. The last rupees earned sit on the rim. */
function halo(rect: Rect, kinds: DotKind[], insideOut: DotKind[]): DotTarget[] {
  const { cx, cy } = centre(rect);
  const outer = Math.min(rect.w, rect.h) / 2 - 6;
  const hole = outer * holeRatio(rect);
  const step = Math.min(13, Math.sqrt((outer * outer - hole * hole) / Math.max(1, kinds.length)));
  const skip = (hole / step) ** 2;
  const rank = kinds
    .map((k, i) => ({ i, o: insideOut.indexOf(k) }))
    .sort((a, b) => a.o - b.o || a.i - b.i);
  const out: DotTarget[] = new Array(kinds.length);
  rank.forEach(({ i }, pos) => {
    const radius = step * Math.sqrt(pos + skip + 0.5);
    const angle = pos * GOLDEN;
    out[i] = {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      r: Math.min(6, step * 0.68),
      kind: kinds[i],
    };
  });
  return out;
}

function haloScene(rect: Rect, b: SalaryBreakdown): Scene {
  return {
    dots: halo(rect, kindsInOrder(countDots(b), false), ["keep", "other", "epf", "tax"]),
    labels: [],
    rings: null,
  };
}

function splitScene(rect: Rect, b: SalaryBreakdown): Scene {
  const c = countDots(b);
  const small = (
    [
      ["tax", c.tax, b.apitMonthly, "income tax"],
      ["epf", c.epf, b.employeeEpfMonthly, "your EPF"],
      ["other", c.other, b.otherDeductionsMonthly, "other deductions"],
    ] as const
  ).filter((s) => s[2] > 0);
  const LABEL = rect.w > 450 ? 64 : 48;
  const keepX = small.length ? rect.x + rect.w * 0.33 : rect.x + rect.w / 2;
  let step = Math.min(
    12,
    (rect.w * (small.length ? 0.31 : 0.42)) / Math.sqrt(Math.max(1, c.keep)),
    (rect.h - LABEL) / 2 / Math.sqrt(Math.max(1, c.keep))
  );
  if (small.length) {
    const sumR = small.reduce((s, [, k]) => s + Math.sqrt(Math.max(1, k)), 0);
    const widest = Math.max(...small.map(([, k]) => Math.sqrt(Math.max(1, k))));
    step = Math.min(
      step,
      Math.max(2, (rect.h - LABEL * small.length - 16 * (small.length - 1)) / 2 / sumR),
      (rect.w * 0.17) / widest
    );
  }
  const r = Math.min(6, step * 0.68);
  const buckets: Record<string, DotTarget[]> = {};
  const labels: SceneLabel[] = [];
  const cluster = (kind: DotKind, count: number, x: number, y: number) => {
    buckets[kind] = Array.from({ length: count }, (_, i) => {
      const radius = step * Math.sqrt(i + 0.5);
      return { x: x + Math.cos(i * GOLDEN) * radius, y: y + Math.sin(i * GOLDEN) * radius, r, kind };
    });
  };
  const radiusOf = (count: number) => step * Math.sqrt(Math.max(1, count));

  const keepY = rect.y + (rect.h - LABEL) / 2;
  cluster("keep", c.keep, keepX, keepY);
  labels.push({
    id: "keep",
    x: keepX,
    y: keepY + radiusOf(c.keep) + 10,
    align: "center",
    value: formatNumber(b.netMonthly),
    text: "in your account",
    kind: "keep",
  });

  const total =
    small.reduce((s, [, k]) => s + radiusOf(k) * 2 + LABEL, 0) + 16 * (small.length - 1);
  let y = rect.y + (rect.h - total) / 2;
  const sx = rect.x + rect.w * 0.8;
  for (const [kind, count, amount, text] of small) {
    const radius = radiusOf(count);
    cluster(kind, count, sx, y + radius);
    labels.push({
      id: kind,
      x: sx,
      y: y + radius * 2 + 8,
      align: "center",
      value: formatNumber(amount),
      text,
      kind,
    });
    y += radius * 2 + LABEL + 16;
  }
  return {
    dots: [
      ...(buckets.tax ?? []),
      ...(buckets.epf ?? []),
      ...(buckets.other ?? []),
      ...buckets.keep,
    ],
    labels,
    rings: null,
  };
}

/**
 * Tax bands as the half-rings of a moonstone. Ring area is proportional to the
 * band's width in rupees, and within a ring the taxed dots are spread evenly,
 * so the density of red is the rate.
 */
function moonstoneScene(rect: Rect, b: SalaryBreakdown): Scene {
  const top = b.slabs[b.slabs.length - 1].monthlyFrom;
  const max = Math.max(b.taxableMonthly, top * 1.14);
  const unit = dotUnit(b.grossMonthly);
  const outer = Math.min(rect.w / 2 - 6, rect.h - 40);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + (rect.h + outer) / 2 - 12;
  const at = (v: number) => outer * Math.sqrt(v / max);
  const spacing = Math.sqrt((Math.PI * outer * outer) / 2 / (max / unit));
  const taxed: DotTarget[] = [];
  const kept: DotTarget[] = [];
  const list: Ring[] = [];
  const labels: SceneLabel[] = [];
  let lastLabel = Infinity;
  let carry = 0;

  [...b.slabs].reverse().forEach((s, k) => {
    const inner = at(s.monthlyFrom);
    const rim = at(s.monthlyTo ?? max);
    // Name the outermost ring first, then any that leave the text room to breathe
    const mid = (inner + rim) / 2;
    if (k === 0 || lastLabel - mid > 30) {
      labels.push({
        id: `rate-${s.index}`,
        x: cx + mid,
        y: cy + 8,
        align: "center",
        text: s.rate === 0 ? "Tax-free" : formatShortPercent(s.rate, 0),
      });
      lastLabel = mid;
    }
  });

  for (const s of b.slabs) {
    const from = at(s.monthlyFrom);
    const rim = at(s.monthlyTo ?? max);
    const gap = s.index === 0 ? 0 : Math.min(2.5, (rim - from) * 0.18);
    const inner = from + gap;
    list.push({ inner, outer: rim });
    const capacity = Math.round(((s.monthlyTo ?? max) - s.monthlyFrom) / unit);
    const filled = Math.min(capacity, Math.round(s.monthlyTaxableInSlab / unit));
    if (filled <= 0) continue;
    const rows = Math.max(1, Math.round((rim - inner) / spacing));
    const radii = Array.from({ length: rows }, (_, j) => inner + ((j + 0.5) * (rim - inner)) / rows);
    const perRow = apportion(radii, capacity);
    const spots: Array<{ angle: number; radius: number }> = [];
    perRow.forEach((n, j) => {
      for (let i = 0; i < n; i++) {
        spots.push({ angle: Math.PI + ((i + 0.5) / n) * Math.PI, radius: radii[j] });
      }
    });
    spots.sort((p, q) => p.angle - q.angle || p.radius - q.radius);
    for (const spot of spots.slice(0, filled)) {
      carry += s.rate;
      const isTax = carry >= 1;
      if (isTax) carry -= 1;
      (isTax ? taxed : kept).push({
        x: cx + Math.cos(spot.angle) * spot.radius,
        y: cy + Math.sin(spot.angle) * spot.radius,
        r: Math.min(6, spacing * 0.4),
        kind: isTax ? "tax" : "keep",
      });
    }
  }

  return { dots: [...taxed, ...kept], labels, rings: { cx, cy, list } };
}

export function taxDays(b: SalaryBreakdown): number {
  return Math.round(b.effectiveTaxRate * 365);
}

/** The date tax is "paid off" when the tax year starts on 1 April. */
export function taxFreedomDate(days: number): string {
  let left = Math.max(1, days);
  const names: Record<string, string> = {
    Apr: "April", May: "May", Jun: "June", Jul: "July", Aug: "August", Sep: "September",
    Oct: "October", Nov: "November", Dec: "December", Jan: "January", Feb: "February", Mar: "March",
  };
  for (const [m, len] of MONTHS) {
    if (left <= len) return `${left} ${names[m]}`;
    left -= len;
  }
  return "31 March";
}

function yearScene(rect: Rect, b: SalaryBreakdown): Scene {
  const tax = taxDays(b);
  const [epf, other] = [b.employeeEpfMonthly, b.otherDeductionsMonthly].map((v) =>
    b.grossMonthly > 0 ? Math.round((v / b.grossMonthly) * 365) : 0
  );
  const gutter = 38;
  const col = Math.min(20, (rect.w - gutter) / 31);
  const row = Math.min(col * 1.9, (rect.h - 8) / 12, 34);
  const x0 = rect.x + (rect.w - gutter - col * 31) / 2 + gutter;
  const y0 = rect.y + (rect.h - row * 12) / 2;
  const dots: DotTarget[] = [];
  const labels: SceneLabel[] = [];
  let day = 0;
  MONTHS.forEach(([m, len], j) => {
    labels.push({
      id: m,
      x: x0 - 10,
      y: y0 + (j + 0.5) * row - 9,
      align: "right",
      text: m,
    });
    for (let d = 0; d < len; d++, day++) {
      dots.push({
        x: x0 + (d + 0.5) * col,
        y: y0 + (j + 0.5) * row,
        r: Math.min(col * 0.38, row * 0.42),
        kind: day < tax ? "tax" : day < tax + epf ? "epf" : day < tax + epf + other ? "other" : "keep",
      });
    }
  });
  return { dots, labels, rings: null };
}

function employerScene(rect: Rect, b: SalaryBreakdown): Scene {
  const { cx, cy } = centre(rect);
  return {
    dots: halo(rect, kindsInOrder(countDots(b), true), ["keep", "other", "tax", "epf", "boss"]),
    labels: [
      {
        id: "ctc",
        x: cx,
        y: cy - 34,
        align: "center",
        value: formatNumber(b.totalCtcMonthly),
        text: isTight(rect)
          ? "a month in all"
          : b.totalEmployerContributionsMonthly > 0
            ? "what you cost a month"
            : "all of it from your work",
      },
    ],
    rings: null,
  };
}

export const SCENES = [haloScene, splitScene, moonstoneScene, yearScene, employerScene];
