"use client";

import { useEffect, useRef } from "react";
import { strandAt, type DotKind, type DotTarget, type Scene } from "./scenes";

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
  epf: "--epf",
  boss: "--epf",
  other: "--mute",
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
  return out;
}

const DEPTH = 700;

/** One canvas, one crowd of dots. Scenes hand it targets and it does the travelling. */
export function DotField({
  scene,
  sceneId,
  forward,
  focus,
  open,
}: {
  scene: Scene | null;
  sceneId: string;
  forward: boolean;
  /** The topic to pick out. The rest dims, more so once its card is open */
  focus: string | null;
  open: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{ setScene: (s: Scene, id: string, forward: boolean) => void; setFocus: (t: string | null, dim: number) => void } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const glow = glowRef.current;
    const light = glow?.getContext("2d");
    if (!canvas || !ctx || !glow || !light) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let palette = readPalette();
    let dots: Dot[] = [];
    let target: Scene | null = null;
    let lastId = "";
    let shapes: Array<{ path: Path2D; kind: DotKind; alpha: number; stroke?: boolean; along?: [number, number, number, number] }> = [];
    let focused: string | null = null;
    let dimTo = 1;
    let shapeFade = 0;
    let frame = 0;
    let last = 0;
    let restless = false;
    let sceneStart = 0;
    /** Seconds until the last waiting dot sets off */
    let longest = 0;
    let awakeUntil = 0;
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

      const ease = still ? 1 : 1 - Math.exp(-dt * 6);
      shapeFade += (1 - shapeFade) * (still ? 1 : 1 - Math.exp(-dt * 2.6));
      for (const s of shapes) {
        const [r, g, b] = palette[s.kind];
        const strength = s.alpha * shapeFade * shapeFade;
        let color: string | CanvasGradient = `rgba(${r},${g},${b},${strength})`;
        if (s.along) {
          color = ctx.createLinearGradient(...s.along);
          color.addColorStop(0, `rgba(${r},${g},${b},${strength * 0.12})`);
          color.addColorStop(1, `rgba(${r},${g},${b},${strength})`);
        }
        if (s.stroke) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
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
          const px = x - pointer.x;
          const py = y - pointer.y;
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
      light.clearRect(0, 0, glow.width, glow.height);
      light.drawImage(canvas, 0, 0, glow.width, glow.height);
      // Still pictures stop drawing once settled, which spares the battery
      if (!still && !document.hidden && (restless || now < awakeUntil || t < sceneStart + longest + 3)) frame = requestAnimationFrame(step);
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
    };

    engine.current = {
      setFocus(topic, dim) {
        wanted = topic;
        dimTo = dim;
        settleFocus();
        wake();
      },
      setScene(next, id, ahead) {
        const lastStart = lastId === "";
        const changed = id !== lastId && !lastStart;
        lastId = id;
        target = next;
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
        if (changed && !reduced.matches) {
          // The crowd lifts off the screen and turns, then settles into the next picture
          const turn = ahead ? 1 : -1;
          for (const d of dots) {
            d.vx += (-(d.y - cy) * 2.4 - 260) * turn + (Math.random() - 0.5) * 240;
            d.vy += (d.x - cx) * 2.4 * turn + (Math.random() - 0.5) * 240;
            d.vz += 500 + Math.random() * 1900;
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
      dots = [];
    };
  }, []);

  useEffect(() => {
    if (scene) engine.current?.setScene(scene, sceneId, forward);
  }, [scene, sceneId, forward]);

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
