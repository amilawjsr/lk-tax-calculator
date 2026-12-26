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

export function useSize<T extends Element>() {
  const [node, ref] = useState<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!node) return;
    const watcher = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [node]);
  return { ref, ...size };
}

/** True once the element has been scrolled into view. */
export function useSeen<T extends Element>() {
  const [node, ref] = useState<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!node) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          watcher.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [node]);
  return { ref, seen };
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

export function useDark() {
  const dark = useSyncExternalStore(
    (notify) => {
      const watcher = new MutationObserver(notify);
      watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => watcher.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => false
  );
  const toggle = useCallback(() => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Private browsing: the choice just lasts for this visit
    }
  }, []);
  return { dark, toggle };
}
