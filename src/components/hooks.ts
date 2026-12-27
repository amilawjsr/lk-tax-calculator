"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Eases a number towards its target. The first value is shown as is. */
export function useTween(target: number, ms = 700): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = quick ? 1 : Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 4);
      current.current = t === 1 ? target : from + (target - from) * eased;
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}

/** Where an element sits on the screen, kept current as the layout changes. */
export function useRect<T extends Element>() {
  const [node, ref] = useState<T | null>(null);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!node) return;
    const watcher = new ResizeObserver(() => {
      const b = node.getBoundingClientRect();
      setRect({ x: b.left, y: b.top, w: b.width, h: b.height });
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [node]);
  return { ref, rect };
}

const never = () => () => {};

/** Today, on the client only. The page is prerendered, so the server has no "today". */
export function useToday(): Date | null {
  const day = useSyncExternalStore(
    never,
    () => new Date().toDateString(),
    () => null
  );
  return day ? new Date(day) : null;
}

/** Must match the palettes in globals.css. Each trio is checked for colour-blind separation. */
export const THEMES = [
  { id: "cobalt", name: "Cobalt", ground: "#1b2acb", keep: "#8fe3ff", tax: "#ff6a5b", epf: "#ffd23f" },
  { id: "lagoon", name: "Lagoon", ground: "#06212a", keep: "#3db2da", tax: "#ff5a66", epf: "#f2c230" },
  { id: "tea", name: "Tea", ground: "#0e3b2f", keep: "#a9e8f0", tax: "#ff7355", epf: "#ffd04a" },
  { id: "plum", name: "Plum", ground: "#4a0f3a", keep: "#8ed8ff", tax: "#ff6b4a", epf: "#ffd35a" },
  { id: "mist", name: "Mist", ground: "#e9f2f0", keep: "#0b7fa8", tax: "#e4432d", epf: "#d99a00" },
  { id: "clay", name: "Clay", ground: "#f6d9cc", keep: "#1d4ed8", tax: "#c81e3a", epf: "#b87400" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export function useTheme() {
  const theme = useSyncExternalStore(
    (notify) => {
      const watcher = new MutationObserver(notify);
      watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => watcher.disconnect();
    },
    () => (document.documentElement.dataset.theme as ThemeId | undefined) ?? "cobalt",
    () => "cobalt" as ThemeId
  );
  const setTheme = useCallback((id: ThemeId) => {
    document.documentElement.dataset.theme = id;
    const ground = THEMES.find((t) => t.id === id)?.ground;
    if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground);
    try {
      localStorage.setItem("colours", id);
    } catch {
      // Private browsing: the choice just lasts for this visit
    }
  }, []);
  return { theme, setTheme };
}
