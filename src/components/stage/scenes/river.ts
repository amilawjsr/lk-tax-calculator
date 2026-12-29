import { apportion, course, riverLength, scene, thread, type DotKind, type DotTarget, type Hot, type Rect, type River, type Scene, type Shape } from "./base";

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
