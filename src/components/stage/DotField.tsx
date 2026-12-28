"use client";

import { useEffect, useRef, type RefObject } from "react";
import { facing, onBall, riverAt, riverLength, strandAt, type DotKind, type DotTarget, type Scene } from "./scenes";

type Rgb = [number, number, number];

interface Dot {
  x: number;
  y: number;
  z: number;
  /** The point perspective shrinks towards */
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  a: number;
  c: Rgb;
  hollow: number;
  /** How lit it is: 1, or less while another part of the picture is picked out */
  lit: number;
  /** Per-dot stiffness, so a crowd arrives as a crowd and not as a slab */
  k: number;
  u: number;
}

const VARS: Record<DotKind, string> = {
  keep: "--keep",
  tax: "--tax",
  vat: "--vat",
  epf: "--epf",
  boss: "--epf",
  other: "--mute",
  cost: "--vat",
  ghost: "--mute",
  ink: "--ink",
};

function readPalette() {
  const css = getComputedStyle(document.documentElement);
  const out = {} as Record<DotKind, Rgb>;
  for (const kind of Object.keys(VARS) as DotKind[]) {
    const hex = css.getPropertyValue(VARS[kind]).trim().replace("#", "").replace(/^(.)(.)(.)$/, "$1$1$2$2$3$3");
    out[kind] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  }
  // Living costs are a paler shade of the tax that hides in them
  out.cost = out.vat.map((v, i) => Math.round(v * 0.5 + out.ink[i] * 0.5)) as Rgb;
  return out;
}

const DEPTH = 700;

/** How a new picture arrives: closer in or further out from a point, or from the next one along. */
export interface Move {
  way: "in" | "out" | "next" | "back";
  x: number;
  y: number;
}
/** How large the new picture starts, before it settles at its true size. The words over it use the same figures */
export const START_SIZE = { in: 0.45, out: 1.8, next: 1, back: 1 };
export const LENS_TIME = 0.75;

/** What the page can ask of the canvas between pictures. */
export interface Stagehand {
  /** Magnifies by `k`, then shifts */
  setCam: (k: number, x: number, y: number) => void;
  /** Turns the world by a drag of so many pixels */
  turn: (dx: number, dy: number) => void;
  /** Lets it roll on after the drag */
  letGo: () => void;
}

/** One canvas, one crowd of dots. Scenes hand it targets and it does the travelling. */
export function DotField({
  scene,
  sceneId,
  move,
  focus,
  open,
  handRef,
}: {
  scene: Scene | null;
  sceneId: string;
  move: Move;
  /** The topic to pick out. The rest dims, more so once its card is open */
  focus: string | null;
  open: boolean;
  handRef: RefObject<Stagehand | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{ setScene: (s: Scene, id: string, move: Move) => void; setFocus: (t: string | null, dim: number) => void } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const glow = glowRef.current;
    const light = glow?.getContext("2d");
    if (!canvas || !ctx || !glow || !light) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let palette = readPalette();
    let ground = getComputedStyle(document.documentElement).getPropertyValue("--ground");
    let dots: Dot[] = [];
    let target: Scene | null = null;
    let lastId = "";
    let shapes: Array<{ path: Path2D; kind: DotKind; alpha: number; stroke?: boolean; thick?: number; t?: string; along?: [number, number, number, number] }> = [];
    let focused: string | null = null;
    let dimTo = 1;
    /** The last topic picked out, and how far the other lines have faded for it */
    let picked: string | null = null;
    let faded = 0;
    let shapeFade = 0;
    let frame = 0;
    let last = 0;
    let restless = false;
    let sceneStart = 0;
    /** Seconds until the last waiting dot sets off */
    let longest = 0;
    let awakeUntil = 0;
    const cam = { k: 1, x: 0, y: 0 };
    const lens = { from: 1, x: 0, y: 0, start: 0 };
    /** Speed of the world, in degrees a second, and where it is asked to face */
    const roll = { lon: 0, lat: 0, held: false, last: 0 };
    /** Where the world faced in the last frame. Its dots are carried round with it, so names stay on them */
    const faced = { ...facing };
    let face: { lon: number; lat: number } | null = null;
    /** Middle of the country picked out on the globe */
    let spot: [number, number] | null = null;
    let font = "sans-serif";
    const small = { lon: 0, lat: 15 };
    const pointer = { x: -999, y: -999, tx: 0, ty: 0 };

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // The glow is a tiny copy of the picture, blurred by the browser as it is stretched
      glow.width = Math.max(1, Math.round(canvas.clientWidth / 4));
      glow.height = Math.max(1, Math.round(canvas.clientHeight / 4));
      wake();
    };

    const goal = { x: 0, y: 0, z: 0, ox: 0, oy: 0, jump: false, fade: 1 };
    const place = (g: DotTarget, d: Dot, t: number) => {
      goal.z = 0;
      goal.jump = false;
      goal.fade = 1;
      goal.ox = canvas.clientWidth / 2;
      goal.oy = canvas.clientHeight / 2;
      if (g.at === "spot") {
        const held = g.from && !reduced.matches && t - sceneStart < (g.wait ?? 0) ? g.from : g;
        goal.x = held.x;
        goal.y = held.y;
      } else if (g.at === "ring") {
        const b = g.b + t * 0.55;
        const rad = g.R + Math.cos(b) * g.tube;
        const x = Math.cos(g.a) * rad;
        const y = Math.sin(g.a) * rad;
        const z = Math.sin(b) * g.tube;
        // Lean towards the pointer, or sway gently without one
        const lx = pointer.tx * 0.3 + Math.sin(t * 0.4) * 0.09;
        const ly = pointer.ty * 0.3 + Math.cos(t * 0.33) * 0.09;
        goal.ox = g.cx;
        goal.oy = g.cy;
        goal.x = g.cx + x;
        goal.y = g.cy + y;
        goal.z = z * 1.6 + x * lx + y * ly;
      } else if (g.at === "river") {
        const all = riverLength(g.river);
        const u = (g.u + (t * 52 * (0.75 + Math.abs(g.side))) / all) % 1;
        goal.jump = u < d.u - 0.5;
        d.u = u;
        const q = riverAt(g.river, u, g.side * g.river.width);
        goal.x = q.x;
        goal.y = q.y;
        goal.fade = Math.min(1, u * 16, (1 - u) * 9);
      } else if (g.at === "globe") {
        const q = onBall(g.ball, g.lon, g.lat, g.ball.small ? small : facing);
        goal.x = q.x;
        goal.y = q.y;
        if (!g.ball.small && (faced.lon !== facing.lon || faced.lat !== facing.lat)) {
          const before = onBall(g.ball, g.lon, g.lat, faced);
          d.x += q.x - before.x;
          d.y += q.y - before.y;
        }
        const front = q.z / g.ball.R;
        goal.fade = front <= 0 ? 0 : 0.25 + 0.75 * Math.min(1, front * 1.6);
      } else {
        const u = (g.u + t * 0.07) % 1;
        goal.jump = u < d.u - 0.5;
        d.u = u;
        const { m, c } = strandAt(g.strand, u);
        const across = c + g.side * g.strand.width * 0.94;
        goal.x = g.strand.vertical ? across : m;
        goal.y = g.strand.vertical ? m : across;
        goal.fade = Math.min(1, u * 14, (1 - u) * 14);
      }
    };

    const step = (now: number) => {
      frame = 0;
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      const still = reduced.matches;
      const t = still ? 0 : now / 1000;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      if (!target) return;

      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.k, cam.k);
      const lensAge = still ? 1 : Math.min(1, Math.max(0, (now - lens.start) / 1000 / LENS_TIME));
      const size = 1 + (lens.from - 1) * (1 - lensAge) ** 3;
      ctx.translate(lens.x * (1 - size), lens.y * (1 - size));
      ctx.scale(size, size);
      // The pointer, as the picture sees it
      const at = {
        x: ((pointer.x - cam.x) / cam.k - lens.x * (1 - size)) / size,
        y: ((pointer.y - cam.y) / cam.k - lens.y * (1 - size)) / size,
      };

      small.lon = t * 14;
      if (target.globe) turnWorld(dt, still);

      const ease = still ? 1 : 1 - Math.exp(-dt * 6);
      shapeFade += (1 - shapeFade) * (still ? 1 : 1 - Math.exp(-dt * 2.6));
      if (focused) picked = focused;
      faded += ((focused ? 1 : 0) - faded) * ease;
      for (const s of shapes) {
        const [r, g, b] = palette[s.kind];
        const strength = s.alpha * shapeFade * shapeFade * (s.t && s.t !== picked ? 1 - faded * (1 - dimTo) : 1);
        let color: string | CanvasGradient = `rgba(${r},${g},${b},${strength})`;
        if (s.along) {
          color = ctx.createLinearGradient(...s.along);
          color.addColorStop(0, `rgba(${r},${g},${b},${strength * 0.12})`);
          color.addColorStop(1, `rgba(${r},${g},${b},${strength})`);
        }
        if (s.stroke) {
          ctx.strokeStyle = color;
          ctx.lineWidth = s.thick ?? 2;
          ctx.lineJoin = "round";
          ctx.stroke(s.path);
        } else {
          ctx.fillStyle = color;
          ctx.fill(s.path);
        }
      }

      if (target.pulse && !still) {
        const [r, g, b] = palette.ink;
        const age = t - sceneStart - 0.8;
        for (let i = 0; i < 5; i++) {
          const p = (age - i * 1.3) / 2.6;
          if (p <= 0 || p >= 1) continue;
          ctx.beginPath();
          ctx.arc(target.pulse.x, target.pulse.y, 6 + p * 70, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${r},${g},${b},${(1 - p) ** 2 * 0.7})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      const goals = target.dots;
      for (let i = dots.length - 1; i >= 0; i--) {
        const d = dots[i];
        const g = goals[i];
        let fade = 1;
        if (g) {
          place(g, d, t);
          fade = goal.fade;
          if (still || goal.jump) {
            d.x = goal.x;
            d.y = goal.y;
            d.z = goal.z;
            d.vx = d.vy = d.vz = 0;
          } else {
            const damp = 2 * Math.sqrt(d.k) * 0.88;
            d.vx += ((goal.x - d.x) * d.k - d.vx * damp) * dt;
            d.vy += ((goal.y - d.y) * d.k - d.vy * damp) * dt;
            d.vz += ((goal.z - d.z) * d.k - d.vz * damp) * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.z += d.vz * dt;
          }
          d.ox += (goal.ox - d.ox) * ease;
          d.oy += (goal.oy - d.oy) * ease;
          d.r += (g.r - d.r) * ease;
          d.a += ((g.kind === "ghost" ? 0.55 : 1) - d.a) * ease;
          const want = palette[g.kind];
          for (let q = 0; q < 3; q++) d.c[q] += (want[q] - d.c[q]) * ease;
          d.hollow += ((g.kind === "boss" ? 1 : 0) - d.hollow) * ease;
          d.lit += ((focused && g.t !== focused ? dimTo : 1) - d.lit) * ease;
        } else {
          d.a -= d.a * ease;
          if (d.a < 0.02) {
            dots.splice(i, 1);
            continue;
          }
        }

        // Perspective
        const near = Math.min(3.2, DEPTH / Math.max(180, DEPTH - d.z));
        let x = d.ox + (d.x - d.ox) * near;
        let y = d.oy + (d.y - d.oy) * near;
        if (!still) {
          const px = x - at.x;
          const py = y - at.y;
          const dist = Math.hypot(px, py);
          if (dist < 64 && dist > 0.1) {
            const push = (1 - dist / 64) ** 2 * 18;
            x += (px / dist) * push;
            y += (py / dist) * push;
          }
        }
        const shade = Math.min(1, Math.max(0.35, 1 + d.z / 120));
        const alpha = d.a * fade * shade * d.lit;
        const size = Math.max(0.3, d.r * near);
        if (alpha < 0.02) continue;
        const rgb = `rgba(${d.c[0] | 0},${d.c[1] | 0},${d.c[2] | 0},${alpha})`;
        ctx.beginPath();
        if (d.hollow > 0.5 && size > 1.4) {
          ctx.arc(x, y, size - 0.5, 0, Math.PI * 2);
          ctx.strokeStyle = rgb;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fillStyle = rgb;
          ctx.fill();
          // A catch of light makes the larger ones read as beads
          if (size > 3.4) {
            ctx.beginPath();
            ctx.arc(x - size * 0.3, y - size * 0.32, size * 0.26, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${alpha * 0.5})`;
            ctx.fill();
          }
        }
      }
      Object.assign(faced, facing);
      if (target.globe) drawWorld(target.globe, t, still);
      ctx.restore();
      light.clearRect(0, 0, glow.width, glow.height);
      light.drawImage(canvas, 0, 0, glow.width, glow.height);
      // Still pictures stop drawing once settled, which spares the battery
      if (!still && !document.hidden && (restless || now < awakeUntil || t < sceneStart + longest + 3)) frame = requestAnimationFrame(step);
    };

    /** Rolls on after a drag, or glides round to the country that was asked for */
    const turnWorld = (dt: number, still: boolean) => {
      if (face) {
        const k = still ? 1 : 1 - Math.exp(-dt * 3.2);
        const gap = ((((face.lon - facing.lon) % 360) + 540) % 360) - 180;
        facing.lon += gap * k;
        facing.lat += (face.lat - facing.lat) * k;
        if (Math.abs(gap) < 0.05) face = null;
      } else if (!roll.held) {
        facing.lon += roll.lon * dt;
        facing.lat = Math.max(-70, Math.min(70, facing.lat + roll.lat * dt));
        const slow = Math.exp(-dt * 2.2);
        roll.lon *= slow;
        roll.lat *= slow;
      }
    };

    /** The edge of the ball, a thread from home to the chosen country, and the names of both */
    const drawWorld = (g: NonNullable<Scene["globe"]>, t: number, still: boolean) => {
      const [r, gr, b] = palette.ink;
      const ink = (a: number) => `rgba(${r},${gr},${b},${a})`;
      const shine = ctx.createRadialGradient(g.cx - g.R * 0.4, g.cy - g.R * 0.45, g.R * 0.1, g.cx, g.cy, g.R);
      shine.addColorStop(0, ink(0.1));
      shine.addColorStop(1, ink(0.02));
      ctx.beginPath();
      ctx.arc(g.cx, g.cy, g.R + 3, 0, Math.PI * 2);
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = shine;
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = ink(0.22);
      ctx.lineWidth = 1;
      ctx.stroke();

      const home = onBall(g, g.home.lon, g.home.lat);
      if (home.z > 0 && !still) {
        for (let i = 0; i < 2; i++) {
          const p = (t / 2.6 + i / 2) % 1;
          ctx.beginPath();
          ctx.arc(home.x, home.y, 6 + p * 34, 0, Math.PI * 2);
          ctx.strokeStyle = ink((1 - p) ** 2 * 0.6);
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      if (spot) {
        ctx.beginPath();
        let down = false;
        const rad = Math.PI / 180;
        const vec = (lon: number, lat: number) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];
        const [a, z] = [vec(g.home.lon, g.home.lat), vec(...spot)];
        const angle = Math.acos(Math.min(1, Math.max(-1, a[0] * z[0] + a[1] * z[1] + a[2] * z[2]))) || 0.001;
        for (let i = 0; i <= 40; i++) {
          const u = i / 40;
          const [p, q] = [Math.sin((1 - u) * angle) / Math.sin(angle), Math.sin(u * angle) / Math.sin(angle)];
          const v = a.map((k, n) => k * p + z[n] * q);
          const lift = 1 + Math.sin(u * Math.PI) * Math.min(0.3, angle * 0.22);
          const s = onBall(g, Math.atan2(v[1], v[0]) / rad, Math.asin(Math.min(1, Math.max(-1, v[2]))) / rad, facing, lift);
          // Behind the ball it is hidden, unless it rises past the edge
          if (s.z < 0 && Math.hypot(s.x - g.cx, s.y - g.cy) < g.R) down = false;
          else if (down) ctx.lineTo(s.x, s.y);
          else {
            ctx.moveTo(s.x, s.y);
            down = true;
          }
        }
        ctx.strokeStyle = ink(0.95);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const name = (text: string, lon: number, lat: number) => {
        const p = onBall(g, lon, lat);
        if (p.z < g.R * 0.1 || !text) return;
        ctx.font = `600 15px ${font}`;
        const wide = ctx.measureText(text).width;
        const x = Math.min(canvas.clientWidth - wide - 14, Math.max(6, p.x - wide / 2));
        ctx.fillStyle = ink(1);
        ctx.beginPath();
        ctx.roundRect(x - 8, p.y + 11, wide + 16, 25, 12);
        ctx.fill();
        ctx.fillStyle = ground;
        ctx.textBaseline = "middle";
        ctx.fillText(text, x, p.y + 24);
      };
      name(g.home.name, g.home.lon, g.home.lat);
      const chosen = focused?.startsWith("country:") ? focused.slice(8) : "";
      if (spot && chosen !== "LK") name(g.names[chosen] ?? "", ...spot);
    };

    const wake = () => {
      awakeUntil = performance.now() + 3500;
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };

    let wanted: string | null = null;
    /** A picture may have no dots for the topic, and then nothing dims */
    const settleFocus = () => {
      focused = wanted && target?.dots.some((d) => d.t === wanted) ? wanted : null;
      spot = null;
      if (!target?.globe || !focused) return;
      // The dot nearest the middle, because the middle of a scattered country can be open sea
      const mine = target.dots.flatMap((d) => (d.at === "globe" && d.t === focused ? [d] : []));
      const [lon, lat] = [mine.reduce((s, d) => s + d.lon, 0) / mine.length, mine.reduce((s, d) => s + d.lat, 0) / mine.length];
      const mid = mine.reduce((a, d) => (Math.hypot(d.lon - lon, d.lat - lat) < Math.hypot(a.lon - lon, a.lat - lat) ? d : a));
      if (focused !== "country:LK") spot = [mid.lon, mid.lat];
      // Hovering only names a country. Opening its card brings it to the front
      if (dimTo < 0.5) {
        const home = target.globe.home;
        const way = ((((mid.lon - home.lon) % 360) + 540) % 360) - 180;
        face = { lon: home.lon + way * 0.62, lat: (mid.lat + home.lat) / 2 };
      }
    };

    handRef.current = {
      setCam(k, x, y) {
        Object.assign(cam, { k, x, y });
        wake();
      },
      turn(dx, dy) {
        const R = target?.globe?.R;
        if (!R) return;
        const now = performance.now();
        const dt = Math.max(8, now - roll.last) / 1000;
        const [lon, lat] = [(-dx / R / cam.k) * 57.3, (dy / R / cam.k) * 57.3];
        facing.lon += lon;
        facing.lat = Math.max(-70, Math.min(70, facing.lat + lat));
        Object.assign(roll, { lon: Math.max(-260, Math.min(260, lon / dt)), lat: Math.max(-160, Math.min(160, lat / dt)), held: true, last: now });
        face = null;
        wake();
      },
      letGo() {
        roll.held = false;
        if (performance.now() - roll.last > 90) roll.lon = roll.lat = 0;
        wake();
      },
    };

    engine.current = {
      setFocus(topic, dim) {
        wanted = topic;
        dimTo = dim;
        settleFocus();
        wake();
      },
      setScene(next, id, move) {
        const lastStart = lastId === "";
        const changed = id !== lastId && !lastStart;
        lastId = id;
        target = next;
        font = getComputedStyle(document.body).fontFamily;
        settleFocus();
        restless = next.dots.some((d) => d.at !== "spot");
        shapes = next.shapes.map((s) => ({ ...s, path: new Path2D(s.d) }));
        if (changed || lastStart) {
          shapeFade = 0;
          sceneStart = performance.now() / 1000;
          longest = next.dots.reduce((m, d) => Math.max(m, d.at === "spot" ? (d.wait ?? 0) : 0), next.pulse ? 6 : 0);
        }
        const cx = canvas.clientWidth / 2;
        const cy = canvas.clientHeight / 2;
        for (let i = dots.length; i < next.dots.length; i++) {
          const c = palette[next.dots[i].kind];
          const angle = Math.random() * Math.PI * 2;
          const far = Math.max(cx, cy) * (0.4 + Math.random() * 0.9);
          dots.push({
            x: cx + Math.cos(angle) * far,
            y: cy + Math.sin(angle) * far,
            ox: cx,
            oy: cy,
            z: -300 + Math.random() * 600,
            vx: 0,
            vy: 0,
            vz: 0,
            r: 0,
            a: 0,
            c: [c[0], c[1], c[2]],
            hollow: 0,
            lit: 1,
            k: 24 + Math.random() * 60,
            u: 0,
          });
        }
        if (changed) {
          const from = START_SIZE[move.way];
          // Keep every dot where it is on the screen while the camera jumps back or closer
          for (const d of dots) {
            d.x = move.x + (d.x * cam.k + cam.x - move.x) / from;
            d.y = move.y + (d.y * cam.k + cam.y - move.y) / from;
          }
          Object.assign(cam, { k: 1, x: 0, y: 0 });
          Object.assign(lens, { from, x: move.x, y: move.y, start: performance.now() });
          if (next.globe) {
            // The world swings round to Sri Lanka
            Object.assign(facing, { lon: next.globe.home.lon - (reduced.matches ? 0 : 110), lat: 12 });
            Object.assign(faced, facing);
            face = { lon: next.globe.home.lon, lat: 12 };
            roll.lon = roll.lat = 0;
          }
          if (!reduced.matches) {
            const side = move.way === "next" ? -1 : move.way === "back" ? 1 : 0;
            for (const d of dots) {
              // Going in, the crowd flies past you. Going out, it falls away
              if (side) {
                d.vx += side * (500 + Math.random() * 900);
                d.vz += (Math.random() - 0.3) * 900;
              } else d.vz += (move.way === "in" ? 1 : -1) * (300 + Math.random() * 1300);
              d.vy += (Math.random() - 0.5) * 260;
            }
          }
        }
        wake();
      },
    };

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
      pointer.tx = pointer.x / box.width - 0.5;
      pointer.ty = pointer.y / box.height - 0.5;
      wake();
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const theme = new MutationObserver(() => {
      palette = readPalette();
      ground = getComputedStyle(document.documentElement).getPropertyValue("--ground");
      wake();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", wake);

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      theme.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", wake);
      engine.current = null;
      handRef.current = null;
      dots = [];
    };
  }, [handRef]);

  useEffect(() => {
    if (scene) engine.current?.setScene(scene, sceneId, move);
  }, [scene, sceneId, move]);

  useEffect(() => {
    engine.current?.setFocus(focus, open ? 0.2 : 0.55);
  }, [focus, open]);

  return (
    <>
      <canvas ref={glowRef} aria-hidden className="glow pointer-events-none absolute inset-0 h-full w-full" />
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
    </>
  );
}
