import type { GroupId, PlaceId } from "@/lib/world";
import { DOTS, GOLDEN, apportion, scene, type DotTarget, type Hot, type Rect, type Scene, type SceneLabel, type Seg } from "./base";

export interface Column {
  id: string;
  label: string;
  segs: Seg[];
  cap?: string;
  mine?: boolean;
  t?: string;
}

/** Columns built from dots, every dot worth the same amount across the chart. */
export function columnScene(rect: Rect, cols: Column[], opts: { every?: number; from?: number; under?: string; over?: string; max?: number } = {}): Scene {
  const totals = cols.map((c) => c.segs.reduce((s, x) => s + x.value, 0));
  const max = Math.max(...totals, opts.max ?? 0, 1);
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
