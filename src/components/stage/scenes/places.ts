import type { PlaceId } from "@/lib/world";
import { DOTS, scene, type DotKind, type DotTarget, type Hot, type Rect, type Scene, type SceneLabel } from "./base";
import { textWidth } from "./charts";
import { spread } from "./pay";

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
export interface Side {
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
