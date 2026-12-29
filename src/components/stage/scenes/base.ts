import type { Dict } from "@/lib/i18n";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import type { PlaceId } from "@/lib/world";
import { strandAt } from "./pay";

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
export const thread = (s: River, o: number, width: number): River => ({ ...s, x: s.x + (s.dir || 1) * o, y1: s.dir ? s.y1 - o : s.y1, R: s.dir ? Math.max(1, s.R - o) : 0, width });
export const course = (s: River) =>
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

export const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const DOTS = 900;
const ORDER: DotKind[] = ["cost", "tax", "vat", "epf", "boss", "other", "ink", "ghost", "keep"];

/** Dots keep the same order in every scene, so each one travels instead of being swapped. */
export function scene(dots: DotTarget[], rest: Partial<Scene> = {}): Scene {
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
