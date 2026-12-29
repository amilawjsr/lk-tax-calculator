import type { PlaceId } from "@/lib/world";
import { apportion, scene, type Ball, type DotKind, type DotTarget, type Hot, type Rect, type Scene, type SceneLabel, type Seg, type Shape } from "./base";
import { fitted, textWidth } from "./charts";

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
