"use client";

import { keep } from "@/lib/device";
import { visitors, type Visitors } from "@/lib/visitors";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { dictOf, ENGLISH, LANGUAGES, loadDict, type Lang } from "@/lib/i18n";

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

/** Must match the palettes in globals.css. Each set is checked for colour-blind separation. */
export const THEMES = [
  { id: "harbour", name: "Harbour", ground: "#0b1b30", keep: "#5fd6b4", tax: "#ff7d68", vat: "#b8a0ff", epf: "#f6c750" },
  { id: "paper", name: "Paper", ground: "#f6f8fb", keep: "#0a7f78", tax: "#d83a2b", vat: "#6b48d6", epf: "#c08400" },
  { id: "forest", name: "Forest", ground: "#062a1e", keep: "#a6f4c5", tax: "#ff7355", vat: "#c3a5ff", epf: "#ffd04a" },
  { id: "cobalt", name: "Cobalt", ground: "#1b2acb", keep: "#8fe3ff", tax: "#ff6a5b", vat: "#c9a6ff", epf: "#ffd23f" },
  { id: "lagoon", name: "Lagoon", ground: "#06212a", keep: "#3db2da", tax: "#ff5a66", vat: "#906ef7", epf: "#f2c230" },
  { id: "plum", name: "Plum", ground: "#4a0f3a", keep: "#8ed8ff", tax: "#ff6b4a", vat: "#b26ef7", epf: "#ffd35a" },
  { id: "night", name: "Night", ground: "#101114", keep: "#7cc7ff", tax: "#ff6a5b", vat: "#925ff7", epf: "#ffd23f" },
  { id: "ember", name: "Ember", ground: "#3a0f12", keep: "#9be0f5", tax: "#ff7a4d", vat: "#d3a6ff", epf: "#ffd66b" },
  { id: "leaf", name: "Leaf", ground: "#ddefe0", keep: "#0b6fa0", tax: "#da3b2a", vat: "#7440c4", epf: "#c48a00" },
  { id: "mist", name: "Mist", ground: "#e9f2f0", keep: "#0b7fa8", tax: "#e4432d", vat: "#7440c4", epf: "#d99a00" },
  { id: "jasmine", name: "Jasmine", ground: "#fbf3d6", keep: "#14639e", tax: "#d9382b", vat: "#7216f3", epf: "#c48a00" },
  { id: "clay", name: "Clay", ground: "#f6d9cc", keep: "#1d4ed8", tax: "#c81e3a", vat: "#8b3fa8", epf: "#b87400" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export function useTheme() {
  const theme = useSyncExternalStore(
    (notify) => {
      const watcher = new MutationObserver(notify);
      watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => watcher.disconnect();
    },
    () => {
      const chosen = document.documentElement.dataset.theme;
      return THEMES.find((t) => t.id === chosen)?.id ?? "harbour";
    },
    (): ThemeId => "harbour"
  );
  const setTheme = useCallback((id: ThemeId) => {
    document.documentElement.dataset.theme = id;
    const ground = THEMES.find((t) => t.id === id)?.ground;
    if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground);
    keep("colours", id);
  }, []);
  return { theme, setTheme };
}

const wantedLang = () => LANGUAGES.find((l) => l.id === document.documentElement.lang)?.id ?? "en";
const loads = new Set<() => void>();
let failed = false;
/** The language lives on <html lang>, where the font rules and screen readers need it anyway. */
export function useLang() {
  const subscribe = useCallback((notify: () => void) => {
    loads.add(notify);
    const tell = () => loads.forEach((k) => k());
    // Without the internet a language that was never opened cannot come, so English stays
    const fetchIt = () => {
      if (!dictOf(wantedLang())) loadDict(wantedLang()).then(tell, () => { failed = true; tell(); });
    };
    const watcher = new MutationObserver(() => { fetchIt(); notify(); });
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    fetchIt();
    return () => {
      loads.delete(notify);
      watcher.disconnect();
    };
  }, []);
  const lang = useSyncExternalStore(subscribe, () => (dictOf(wantedLang()) ? wantedLang() : "en"), (): Lang => "en");
  const waiting = useSyncExternalStore(subscribe, () => !failed && !dictOf(wantedLang()), () => false);
  const setLang = useCallback((id: Lang) => {
    // The page changes once the words are here
    loadDict(id).then(() => {
      document.documentElement.lang = id;
      keep("lang", id);
    }, () => {});
  }, []);
  return { lang, setLang, waiting, d: dictOf(lang) ?? ENGLISH };
}

/** Climbs from zero once `wait` seconds have passed, then follows later changes at once. */
export function useCount(target: number, wait: number, time: number): number {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + wait * 1000;
    let frame = requestAnimationFrame(function tick(now) {
      const t = quick ? 1 : Math.min(1, Math.max(0, (now - start) / (time * 1000)));
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [wait, time]);
  return target * progress;
}

export function useVisitors() {
  const [v, setV] = useState<Visitors | null>(null);
  useEffect(() => {
    let gone = false;
    visitors().then((got) => !gone && setV(got));
    return () => {
      gone = true;
    };
  }, []);
  return v;
}

const onNet = (tell: () => void) => {
  window.addEventListener("online", tell);
  window.addEventListener("offline", tell);
  return () => {
    window.removeEventListener("online", tell);
    window.removeEventListener("offline", tell);
  };
};
/** The internet is gone. The site keeps working from its own copy */
export const useOffline = () => useSyncExternalStore(onNet, () => !navigator.onLine, () => false);
