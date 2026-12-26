"use client";

import { useEffect, useRef } from "react";
import type { DotKind, Scene } from "./scenes";

interface Dot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  c: [number, number, number];
  hollow: number;
  /** Per-dot stiffness, so a crowd arrives as a crowd and not as a slab */
  k: number;
  seed: number;
}

type Rgb = [number, number, number];

function readPalette(): Record<DotKind | "ring", Rgb> {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string): Rgb => {
    const hex = css.getPropertyValue(name).trim().replace("#", "");
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  };
  return {
    keep: get("--keep"),
    tax: get("--tax"),
    epf: get("--epf"),
    boss: get("--epf"),
    other: get("--mute"),
    ring: get("--ink"),
  };
}

/** One canvas, one crowd of dots. Scenes hand it targets and it does the travelling. */
export function DotField({ scene, sceneIndex }: { scene: Scene | null; sceneIndex: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{ setScene: (s: Scene, index: number) => void } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let palette = readPalette();
    let dots: Dot[] = [];
    let target: Scene | null = null;
    let lastIndex = -1;
    let ringAlpha = 0;
    let rings: Scene["rings"] = null;
    let frame = 0;
    let last = 0;
    let visible = true;
    const pointer = { x: -999, y: -999 };

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    };

    const step = (now: number) => {
      frame = 0;
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      const still = reduced.matches;
      const t = now / 1000;
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      if (!target) return;

      ringAlpha += ((target.rings ? 1 : 0) - ringAlpha) * (still ? 1 : 1 - Math.exp(-dt * 5));
      if (rings && ringAlpha > 0.01) {
        ctx.strokeStyle = `rgba(${palette.ring.join(",")},${0.22 * ringAlpha})`;
        ctx.lineWidth = 1;
        for (const ring of rings.list) {
          ctx.beginPath();
          ctx.arc(rings.cx, rings.cy, ring.outer, Math.PI, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        const edge = rings.list[rings.list.length - 1].outer;
        ctx.moveTo(rings.cx - edge, rings.cy);
        ctx.lineTo(rings.cx + edge, rings.cy);
        ctx.stroke();
      }

      const ease = still ? 1 : 1 - Math.exp(-dt * 6);
      const goals = target.dots;
      for (let i = dots.length - 1; i >= 0; i--) {
        const d = dots[i];
        const g = goals[i];
        if (g) {
          if (still) {
            d.x = g.x;
            d.y = g.y;
          } else {
            const damp = 2 * Math.sqrt(d.k) * 0.86;
            d.vx += ((g.x - d.x) * d.k - d.vx * damp) * dt;
            d.vy += ((g.y - d.y) * d.k - d.vy * damp) * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
          }
          d.r += (g.r - d.r) * ease;
          d.a += (1 - d.a) * ease;
          const want = palette[g.kind];
          for (let q = 0; q < 3; q++) d.c[q] += (want[q] - d.c[q]) * ease;
          d.hollow += ((g.kind === "boss" ? 1 : 0) - d.hollow) * ease;
        } else {
          d.a += (0 - d.a) * ease;
          if (d.a < 0.02) {
            dots.splice(i, 1);
            continue;
          }
        }

        let x = d.x;
        let y = d.y;
        if (!still) {
          x += Math.sin(t * 0.7 + d.seed) * 0.7;
          y += Math.cos(t * 0.6 + d.seed * 1.7) * 0.7;
          const px = x - pointer.x;
          const py = y - pointer.y;
          const dist = Math.hypot(px, py);
          if (dist < 70 && dist > 0.1) {
            const push = (1 - dist / 70) ** 2 * 22;
            x += (px / dist) * push;
            y += (py / dist) * push;
          }
        }
        const rgb = `${d.c[0] | 0},${d.c[1] | 0},${d.c[2] | 0}`;
        ctx.beginPath();
        if (d.hollow > 0.5) {
          ctx.arc(x, y, Math.max(0.5, d.r - 0.7), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${rgb},${d.a})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          ctx.arc(x, y, d.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb},${d.a})`;
          ctx.fill();
        }
      }
      if (visible && !still) frame = requestAnimationFrame(step);
    };

    const wake = () => {
      if (frame || !visible) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };

    engine.current = {
      setScene(next, index) {
        const changed = index !== lastIndex && lastIndex !== -1;
        lastIndex = index;
        target = next;
        if (next.rings) rings = next.rings;
        const cx = canvas.clientWidth / 2;
        const cy = canvas.clientHeight / 2;
        for (let i = dots.length; i < next.dots.length; i++) {
          // Newcomers fly in from beyond their own place
          const g = next.dots[i];
          const far = reduced.matches ? 1 : 1.5 + Math.random() * 0.5;
          const c = palette[g.kind];
          dots.push({
            x: cx + (g.x - cx) * far,
            y: cy + (g.y - cy) * far,
            vx: 0,
            vy: 0,
            r: 0,
            a: 0,
            c: [c[0], c[1], c[2]],
            hollow: g.kind === "boss" ? 1 : 0,
            k: 26 + Math.random() * 60,
            seed: Math.random() * 6.28,
          });
        }
        if (changed && !reduced.matches) {
          // A sideways shove turns straight-line travel into a swirl
          dots.forEach((d, i) => {
            const g = next.dots[i];
            if (!g) return;
            d.vx += -(g.y - d.y) * 2.6 + (Math.random() - 0.5) * 160;
            d.vy += (g.x - d.x) * 2.6 + (Math.random() - 0.5) * 160;
          });
        }
        wake();
      },
    };

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const views = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    views.observe(canvas);
    const theme = new MutationObserver(() => {
      palette = readPalette();
      wake();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      views.disconnect();
      theme.disconnect();
      window.removeEventListener("pointermove", onPointer);
      engine.current = null;
      dots = [];
    };
  }, []);

  useEffect(() => {
    if (scene) engine.current?.setScene(scene, sceneIndex);
  }, [scene, sceneIndex]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" />;
}
