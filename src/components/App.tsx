"use client";

import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowRightLeft, FileText, CircleHelp, Lightbulb, Map as MapIcon, Minus, Play, Plus, Search, SlidersHorizontal, TrendingUp, Undo2, X } from "lucide-react";
import { grossForNet, grossOf, salaryOf, withGross } from "@/lib/profile";
import { decodeProfile, encodeProfile } from "@/lib/share";
import { chooseUsState, taxed, type PlaceId } from "@/lib/world";
import { pickCost, readCosts, sumCosts, type Cost, type CostKind } from "@/lib/costs";
import { readPlan } from "@/lib/future";
import { keep, kept } from "@/lib/device";
import { formatNumber } from "@/lib/formatters";
import { BASE_PATH } from "@/lib/site";
import { Board } from "./Board";
import { AddCosts } from "./Costs";
import { Coach, Nudge } from "./Coach";
import { Controls } from "./Controls";
import { DetailCard } from "./DetailCard";
import { detailOf, type Detail } from "./details";
import type { DetailsTab } from "./DetailsSheet";
import { useLang, useOffline, useRect, useToday, useVisitors } from "./hooks";
import { Label, Tip } from "./Labels";
import { Logo } from "./Logo";
import { Steps } from "./Steps";
import { Rate } from "./Rate";
import { StreamEditor, StreamLabel, tellOf } from "./Money";
import { Flag, PlaceList, Screen } from "./Place";
import { DotField, LENS_TIME, START_SIZE, type Move, type Stagehand } from "./stage/DotField";
import { topicAt, type Tile } from "./stage/scenes";
import { buildStage, costName, costsOf, DEFAULT_TUNING, rival, roomOf, ROOM_IDS, ROOMS, roundTo3, settled, stageIds, STORY, type RoomId, type StageId, type Tuning } from "./stages";
import { Tools } from "./Tools";
import { MoneyInput, Rich, SalarySlider, Swatch } from "./ui";
import { useWork } from "./undo";
import { Welcome, type Goal } from "./Welcome";

// Whole screens load when they are first opened, so the first page stays light
const About = lazy(() => import("./About").then((m) => ({ default: m.About })));
const DetailsSheet = lazy(() => import("./DetailsSheet").then((m) => ({ default: m.DetailsSheet })));
const Find = lazy(() => import("./Find").then((m) => ({ default: m.Find })));
const Help = lazy(() => import("./Help").then((m) => ({ default: m.Help })));
const Plans = lazy(() => import("./Plans").then((m) => ({ default: m.Plans })));
const PlanScreen = lazy(() => import("./PlanScreen").then((m) => ({ default: m.PlanScreen })));
const ReportScreen = lazy(() => import("./ReportScreen").then((m) => ({ default: m.ReportScreen })));

/** Taps on these do their own job instead of opening a part of the picture. */
const OWN_TAP = "button, a, input, label, select, dialog, [data-hold]";
/** Closest you can look at a picture */
const CLOSEST = 5;
/** On the river, coming this close opens the stream you are looking at */
const ENTER = 1.7;
/** Pages opened before we ask whether this is useful */
const ENOUGH = 8;

/** Where you are: a view, and the cards opened on it. `n` counts the steps taken, for Back and Forward. */
interface Spot {
  id: StageId;
  trail: string[];
  n: number;
  move: Move;
}
const START: Spot = { id: "home", trail: [], n: 0, move: { way: "in", x: 0, y: 0 } };

export function App() {
  const { profile, choices, before, setProfile, setTuning, load, undo } = useWork();
  const [spot, setSpot] = useState<Spot>(START);
  /** The furthest step, so Forward knows whether there is one */
  const [top, setTop] = useState(0);
  const [sheet, setSheet] = useState<DetailsTab | null>(null);
  const [screen, setScreen] = useState<"find" | "compare" | "plan" | "report" | "about" | "help" | "plans" | null>(null);
  const [tip, setTip] = useState<{ topic: string; x: number; y: number } | null>(null);
  /** Which step of the guided look is showing */
  const [tour, setTour] = useState<number | null>(null);
  /** Costs are being picked, with the river behind */
  const [adding, setAdding] = useState(false);
  const [coach, setCoach] = useState(false);
  const [welcome, setWelcome] = useState(false);
  /** Says what a tap does, until the first one */
  const [hintTap, setHintTap] = useState(false);
  /** The one question we ask: still to come, on show, or done with */
  const [rate, setRate] = useState<"later" | "now" | "done">("later");
  const offline = useOffline();
  const [nudge, setNudge] = useState(false);
  /** What was kept on this device has been read, so it is safe to write */
  const [loaded, setLoaded] = useState(false);
  const visiting = useRef<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const { ref: slot, rect } = useRect<HTMLDivElement>();
  const deck = useRef<HTMLElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const hand = useRef<Stagehand>(null);
  const today = useToday();
  const crowd = useVisitors();
  const { lang, setLang, waiting, d } = useLang();

  const salary = useMemo(() => salaryOf(profile), [profile]);
  const tuning = useMemo(() => settled(choices, salary.netMonthly), [choices, salary.netMonthly]);
  const costs = costsOf(tuning, salary.netMonthly);
  const ids = useMemo(() => stageIds(profile, salary), [profile, salary]);
  const index = Math.max(0, ids.indexOf(spot.id));
  const id = ids[index];
  const { trail, move } = spot;
  const room = roomOf(id);
  const views = room ? (ROOMS[room] as StageId[]).filter((v) => ids.includes(v)) : [];
  const after = ids[index + 1] ?? "home";
  const chapter = STORY.indexOf(id);
  const nextChapter = STORY.indexOf(after);
  const stage = useMemo(() => buildStage(id, profile, salary, tuning, today, d), [id, profile, salary, tuning, today, d]);
  const ready = rect && rect.w > 40 && rect.h > 40 && salary.grossMonthly > 0;
  const scene = useMemo(() => (ready ? stage.scene(rect) : null), [ready, stage, rect]);
  const tiles = ready && stage.tiles ? stage.tiles(rect) : [];
  const faces = ready && stage.faces ? stage.faces(rect) : [];
  const topic = trail[trail.length - 1] ?? null;
  const tell = (name: string) => detailOf(name, id, profile, salary, tuning, today, d);
  const detail = topic ? tell(topic) : null;
  const hint = tip && !detail ? tell(tip.topic) : null;
  // A small cost may be gathered with others on the picture, and still opens on its own
  const inPicture = id === "home" ? tiles.find((k) => `flow:${k.id}` === topic) : undefined;
  const gathered = id === "home" && !inPicture ? costs.find((c) => `flow:${c.id}` === topic) : undefined;
  const open: Tile | undefined = inPicture ?? (gathered && { id: gathered.id, kind: "cost", name: costName(gathered, d), value: gathered.value, figure: formatNumber(gathered.value), x: 0, y: 0, w: 0, h: 0, align: "left" });
  const tune = (patch: Partial<Tuning>) => {
    if (patch.usState) chooseUsState(patch.usState);
    setTuning((t) => {
      // Sliding living costs as a whole stretches the user's own lines together
      const now = t.costs && patch.living !== undefined ? sumCosts(t.costs) : 0;
      const grown = now > 0 ? (patch.living! * salary.netMonthly) / now : 1;
      return { ...t, ...patch, ...(now > 0 && { costs: t.costs!.map((c) => ({ ...c, value: Math.round((c.value * grown) / 100) * 100, loan: undefined })) }) };
    });
  };
  const setCosts = (list: Cost[] | null) => tune({ costs: list });
  /** One that was picked and never filled in leaves nothing behind */
  const tidy = () => costs.some((c) => c.value === 0) && setCosts(costs.filter((c) => c.value > 0));

  // The guided look: what the picture is, then each part of it in turn
  const stops = useMemo(() => [...new Set((scene?.hot ?? []).map((h) => h.t))].filter((t) => t !== "flow:more").sort((a, b) => (a === "flow:earn" ? -1 : b === "flow:earn" ? 1 : 0)).slice(0, id === "home" ? 12 : 6), [scene, id]);
  const stop = tour ? stops[tour - 1] : undefined;
  const stopTile = stop && tiles.find((k) => `flow:${k.id}` === stop);
  const said = stopTile
    ? { title: stopTile.name, figure: stopTile.figure, unit: "", text: tellOf(stopTile.id, profile, salary, costs, d) }
    : stop
      ? tell(stop)
      : null;

  // The camera moves every frame, so it lives outside React and writes straight to the page
  const cam = useRef({ k: 1, x: 0, y: 0 });
  const setCam = useCallback((k: number, x: number, y: number, free = false) => {
    if (k >= 1 && !free) {
      // Never lose the picture off the edge
      x = Math.min(0, Math.max(window.innerWidth * (1 - k), x));
      y = Math.min(0, Math.max(window.innerHeight * (1 - k), y));
    }
    cam.current = { k, x, y };
    hand.current?.setCam(k, x, y);
    if (overlay.current) overlay.current.style.transform = k === 1 && !x && !y ? "" : `translate(${x}px, ${y}px) scale(${k})`;
    setZoomed(k > 1.02 || Math.hypot(x, y) > 20);
  }, []);
  const zoomAt = useCallback(
    (k: number, x: number, y: number) => {
      const c = cam.current;
      const next = Math.min(CLOSEST, k);
      setCam(next, x - ((x - c.x) * next) / c.k, y - ((y - c.y) * next) / c.k);
    },
    [setCam]
  );
  const gliding = useRef(0);
  const glideTo = (k: number, x: number, y: number) => {
    cancelAnimationFrame(gliding.current);
    const from = cam.current.k;
    const start = performance.now();
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      const t = quick ? 1 : Math.min(1, Math.max(0, (now - start) / 320));
      zoomAt(from + (k - from) * (1 - (1 - t) ** 3), x, y);
      if (t < 1) gliding.current = requestAnimationFrame(tick);
    };
    gliding.current = requestAnimationFrame(tick);
  };
  const panTo = (k: number, x: number, y: number) => {
    cancelAnimationFrame(gliding.current);
    const from = { ...cam.current };
    const start = performance.now();
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      const t = quick ? 1 : Math.min(1, Math.max(0, (now - start) / 620));
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      setCam(from.k + (k - from.k) * e, from.x + (x - from.x) * e, from.y + (y - from.y) * e, true);
      if (t < 1) gliding.current = requestAnimationFrame(tick);
    };
    gliding.current = requestAnimationFrame(tick);
  };
  /** Moves the camera so a part of the picture stands clear of the panel that talks about it */
  const showPart = (name: string, closest: number) => {
    const at = scene?.hot.find((h) => h.t === name);
    const panel = deck.current?.querySelector<HTMLElement>("[data-panel]");
    if (!at || !rect || !panel) return;
    // Its final place, since it may still be sliding in
    const [W, H] = [window.innerWidth, window.innerHeight];
    const across = panel.offsetWidth > W * 0.7;
    // The headline steps aside, so the picture may use its place too
    const top = (deck.current?.querySelector(".top")?.getBoundingClientRect().bottom ?? 0) + 12;
    const area = { w: across ? W : W - panel.offsetWidth - 48, top, h: (across ? H - panel.offsetHeight : rect.y + rect.h) - top };
    const k = Math.max(1, Math.min(closest, (area.w * 0.94) / at.w, (area.h * 0.94) / at.h));
    // Never past the edge of the picture, which would only show empty space
    const within = (v: number, low: number, high: number) => Math.min(high, Math.max(Math.min(low, high), v));
    const x = within(area.w / 2 - (at.x + at.w / 2) * k, area.w - 12 - (rect.x + rect.w) * k, 12 - rect.x * k);
    const y = within(area.top + area.h / 2 - (at.y + at.h / 2) * k, area.top + area.h - 12 - (rect.y + rect.h) * k, area.top - rect.y * k);
    panTo(k, x, y);
  };
  const middle = () => (rect ? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 });

  /** Settles on a spot that was just reached, by a tap or by the browser's Back */
  const arrive = useCallback(
    (next: Spot, stay: boolean) => {
      cancelAnimationFrame(gliding.current);
      setTour(null);
      setAdding(false);
      setTip(null);
      setSpot(next);
      // On the same view the camera glides, see below
      if (stay) return;
      // The canvas carries its own camera over into the move, so only the words are reset here
      cam.current = { k: 1, x: 0, y: 0 };
      if (overlay.current) overlay.current.style.transform = "";
      setZoomed(false);
    },
    []
  );
  const wayTo = useCallback(
    (from: StageId, to: StageId): Move["way"] => (from === "home" ? "in" : to === "home" ? "out" : ids.indexOf(to) >= ids.indexOf(from) ? "next" : "back"),
    [ids]
  );
  const entered = useRef<{ x: number; y: number } | null>(null);
  const goTo = (to: StageId, cards: string[] = [], from?: { x: number; y: number }) => {
    if (to === id && cards.join() === trail.join()) return arrive({ ...spot }, true);
    if (from) entered.current = from;
    const point = from ?? entered.current ?? middle();
    const next: Spot = { id: to, trail: cards, n: spot.n + 1, move: to === id ? move : { way: wayTo(id, to), ...point } };
    window.history.pushState({ spot: next }, "");
    setTop(next.n);
    arrive(next, to === id);
    if (to !== "home" && id === "home" && !kept("swiped")) setNudge(true);
    // Asked once, after someone has seen enough to have a view
    if (next.n === ENOUGH && rate === "later" && !kept("rated")) {
      setRate("now");
      setNudge(false);
    }
  };

  // The browser's own Back and Forward, and the phone's back gesture, walk the same path
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const to: Spot = e.state?.spot ?? START;
      const point = entered.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      arrive({ ...to, move: to.id === spot.id ? spot.move : { way: wayTo(spot.id, to.id), ...point } }, to.id === spot.id);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [arrive, spot, wayTo]);

  // A shared link carries its figures after the #. Read once, after hydration.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const shared = decodeProfile(window.location.hash);
      const mine = kept("pay");
      if (shared ?? mine) load((w) => ({ ...w, profile: shared ?? decodeProfile(mine!) ?? w.profile }));
      // A friend's link is only looked at. It never replaces the pay kept here
      visiting.current = shared && encodeProfile(shared);
      const list = readCosts(kept("costs"));
      if (list) load((w) => ({ ...w, choices: { ...w.choices, costs: list } }));
      const plan = readPlan(kept("plan"));
      if (plan) load((w) => ({ ...w, choices: { ...w.choices, ...plan } }));
      setLoaded(true);
      // Someone who follows a link came to see that, and is not asked anything
      if (!kept("coached") && !shared && !window.location.hash.includes("at=")) setWelcome(true);
      const wanted = new URLSearchParams(window.location.hash.slice(1)).get("at") as StageId | null;
      if (wanted && (wanted === "home" || roomOf(wanted))) setSpot({ ...START, id: wanted });
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  // Keeps a copy of the site itself, so it opens without the internet. Test robots go without
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator && !navigator.webdriver) navigator.serviceWorker.register(`${BASE_PATH}/sw.js`).catch(() => {});
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (encodeProfile(profile) !== visiting.current) keep("pay", encodeProfile(profile));
    keep("costs", choices.costs && JSON.stringify(choices.costs));
    // Only what was changed is kept, so a new forecast of prices still reaches the rest
    const { plan, raise, longPrices } = choices;
    const mine = { ...(raise !== DEFAULT_TUNING.raise && { raise }), ...(longPrices !== DEFAULT_TUNING.longPrices && { longPrices }) };
    keep("plan", plan === DEFAULT_TUNING.plan && !Object.keys(mine).length ? null : JSON.stringify({ ...plan, ...mine }));
  }, [loaded, profile, choices]);

  // The camera follows whatever is being talked about, and steps back when the talk ends
  const target = adding ? "flow:earn" : open ? topic : tour !== null ? (stop ?? "") : null;
  const camera = useRef({ showPart, panTo });
  useEffect(() => {
    camera.current = { showPart, panTo };
  });
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (target) camera.current.showPart(target, adding ? 1 : open ? 1.3 : 1.55);
    else if (was.current !== null) camera.current.panTo(1, 0, 0);
    was.current = target;
    // Only a new part moves the camera, not each change of its amount
  }, [target, open !== undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  /** One level out: from a close look to the whole picture, from a card to its picture, from a view to the river */
  const further = () => {
    if (tour !== null) return setTour(null);
    if (adding) return setAdding(false);
    if (cam.current.k > 1.05 && !open) {
      const m = middle();
      return glideTo(cam.current.k > 2.4 ? cam.current.k / 1.7 : 1, m.x, m.y);
    }
    if (!open) setCam(1, 0, 0);
    if (trail.length && spot.n > 0) window.history.back();
    else if (trail.length) goTo(id);
    else if (id !== "home") goTo("home");
  };
  const closer = () => {
    const m = middle();
    glideTo(Math.min(CLOSEST, cam.current.k * 1.7), m.x, m.y);
  };
  const addCosts = () => {
    tidy();
    if (trail.length) goTo("home");
    setTour(null);
    setAdding(true);
  };
  const pick = (kind: CostKind) => {
    const made = pickCost(costs, kind, d.costs.kinds[kind]);
    if (made.list !== costs) setCosts(made.list);
    goTo("home", [`flow:${made.id}`]);
  };
  const takeBack = () => {
    if (!before) return;
    if (before.choices.usState !== choices.usState) chooseUsState(before.choices.usState);
    // The stream being changed may be about to vanish
    if (open) closeCards();
    undo();
  };
  const start = (goal: Goal) => {
    keep("coached", "1");
    setWelcome(false);
    if (goal === "now") setHintTap(true);
    else goTo(goal === "ahead" ? "future" : "need");
  };
  const beside = (step: 1 | -1) => goTo(ids[(index + step + ids.length) % ids.length]);

  const look = (name: string) => {
    if (name === "flow:more") return setScreen("plan");
    if (topic === name) return;
    goTo(id, [name]);
  };
  const closeCards = () => (spot.n >= trail.length ? window.history.go(-trail.length) : goTo(id));

  /** From the screen to the picture, wherever the camera is */
  const inside = (x: number, y: number) => ({ x: (x - cam.current.x) / cam.current.k, y: (y - cam.current.y) / cam.current.k });
  const topicUnder = (x: number, y: number) => {
    const p = inside(x, y);
    return scene && topicAt(scene, p.x, p.y);
  };
  const enterTile = (x: number, y: number) => {
    const p = inside(x, y);
    const k = tiles.find((q) => p.x >= q.x && p.x < q.x + q.w && p.y >= q.y && p.y < q.y + q.h);
    if (k && !open) look(`flow:${k.id}`);
    return !!k;
  };

  // Keys and the wheel are read from the window, with the newest handlers
  const act = useRef({ further, closer, beside, zoomAt, enterTile, takeBack });
  useEffect(() => {
    act.current = { further, closer, beside, zoomAt, enterTile, takeBack };
  });
  const busy = !!sheet || !!screen || coach || welcome;
  useEffect(() => {
    if (busy) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = !!el.closest("input:not([type=range]), select, dialog");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        return setScreen("find");
      }
      if (e.key === "z" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !typing) {
        e.preventDefault();
        return act.current.takeBack();
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing || el.closest("input")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") act.current.beside(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") act.current.beside(-1);
      else if (e.key === "Escape" || e.key === "Backspace" || e.key === "-") act.current.further();
      else if (e.key === "+" || e.key === "=") act.current.closer();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy]);

  // Wheel and trackpad: up comes closer to the pointer, down goes further out, sideways turns to the next view
  const wheel = useRef({ last: 0, spent: false, out: 0 });
  useEffect(() => {
    const el = deck.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest(".card, .editor, .coach, .steps, dialog")) return;
      e.preventDefault();
      const w = wheel.current;
      if (e.timeStamp - w.last > 220) Object.assign(w, { spent: false, out: 0 });
      w.last = e.timeStamp;
      if (w.spent) return;
      const a = act.current;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) {
        if (Math.abs(e.deltaX) < 14) return;
        w.spent = true;
        return a.beside(e.deltaX > 0 ? 1 : -1);
      }
      const k = cam.current.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022));
      if (k < 1 && cam.current.k <= 1) {
        w.out += Math.abs(e.deltaY) * (e.ctrlKey ? 6 : 1);
        if (w.out > 90) {
          w.spent = true;
          a.further();
        }
        return;
      }
      a.zoomAt(Math.max(1, k), e.clientX, e.clientY);
      if (k > ENTER && a.enterTile(e.clientX, e.clientY)) w.spent = true;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Fingers and mouse: one drags, turns the world or swipes, two pinch, a short touch opens
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; own: boolean; moved: boolean; pinch: boolean; turning: boolean } | null>(null);
  const own = (e: React.SyntheticEvent) => {
    const el = e.target as HTMLElement;
    return !!el.closest(OWN_TAP) && !overlay.current?.contains(el);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (own(e) || e.button !== 0) return;
    cancelAnimationFrame(gliding.current);
    if (hintTap) setHintTap(false);
    if (nudge) {
      setNudge(false);
      keep("swiped", "1");
    }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size > 1) {
      if (drag.current) drag.current.pinch = drag.current.moved = true;
      return;
    }
    const p = inside(e.clientX, e.clientY);
    const g = scene?.globe;
    drag.current = {
      x: e.clientX, y: e.clientY, moved: false, pinch: false,
      own: !!(e.target as HTMLElement).closest(OWN_TAP),
      turning: !!g && Math.hypot(p.x - g.cx, p.y - g.cy) < g.R,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const was = fingers.current.get(e.pointerId);
    const g = drag.current;
    if (!was || !g) {
      if (e.pointerType !== "mouse") return;
      const over = own(e) ? null : topicUnder(e.clientX, e.clientY);
      return setTip(over ? { topic: over, x: e.clientX, y: e.clientY } : null);
    }
    const now = { x: e.clientX, y: e.clientY };
    if (fingers.current.size === 2) {
      const other = [...fingers.current].find(([k]) => k !== e.pointerId)![1];
      const c = cam.current;
      const grow = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
      const k = Math.min(CLOSEST, Math.max(0.5, c.k * grow));
      const [mx, my, wx, wy] = [(now.x + other.x) / 2, (now.y + other.y) / 2, (was.x + other.x) / 2, (was.y + other.y) / 2];
      setCam(k, mx - ((wx - c.x) * k) / c.k, my - ((wy - c.y) * k) / c.k);
      fingers.current.set(e.pointerId, now);
      if (k > ENTER && enterTile(mx, my)) {
        fingers.current.clear();
        drag.current = null;
      }
      return;
    }
    if (!g.moved && Math.hypot(now.x - g.x, now.y - g.y) > 10) {
      g.moved = true;
      setTip(null);
    }
    if (g.moved && !g.pinch) {
      if (g.turning) hand.current?.turn(now.x - was.x, now.y - was.y);
      else if (cam.current.k > 1.02) setCam(cam.current.k, cam.current.x + now.x - was.x, cam.current.y + now.y - was.y);
    }
    fingers.current.set(e.pointerId, now);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = drag.current;
    if (!g || fingers.current.size) return;
    if (g.turning) hand.current?.letGo();
    // Kept a moment longer, so the click that follows a drag on a button is dropped
    window.setTimeout(() => (drag.current = null));
    if (g.pinch) {
      if (cam.current.k < 0.86) further();
      else if (cam.current.k < 1.06) setCam(1, 0, 0);
      return;
    }
    const [dx, dy] = [e.clientX - g.x, e.clientY - g.y];
    if (g.moved) {
      if (!g.turning && !zoomed && tour === null && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) beside(dx < 0 ? 1 : -1);
      return;
    }
    if (g.own) return;
    if (tour !== null) return setTour(null);
    if (adding) return setAdding(false);
    const name = topicUnder(e.clientX, e.clientY);
    if (name && (id === "home" || tell(name))) look(name);
    else if (trail.length) closeCards();
  };
  const onPointerCancel = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    drag.current = null;
    setTip(null);
  };

  const follow = (to: Detail["links"][number]) => {
    if (to.patch) tune(to.patch);
    if (ids.includes(to.to)) goTo(to.to);
  };
  /** Any country, from anywhere. Views that already show a second country stay where they are */
  const compare = (place: PlaceId) => {
    const beside = !!stage.controls?.includes("beside") && taxed(place);
    tune({ place, offer: null, ...(beside && { beside }) });
    setScreen(null);
    if (beside) return;
    if (!stage.controls?.some((c) => c === "rival" || c === "taxRival" || c === "place")) goTo("versus");
  };
  const link = () => `${window.location.origin}${window.location.pathname}#${encodeProfile(profile)}`;
  const names = `${id}-${lang}`;
  const size = START_SIZE[move.way];

  return (
    <>
      <main
        ref={deck}
        className="deck"
        data-home={id === "home"}
        data-waiting={waiting}
        data-look={!!detail}
        data-near={!!hint || (!!tip && id === "home")}
        data-panel-open={!!open || adding || tour !== null}
        data-zoomed={zoomed}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={() => setTip(null)}
        onClickCapture={(e) => {
          if (!drag.current?.moved) return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <DotField scene={scene} sceneId={id} move={move} handRef={hand} focus={detail || open ? topic : (stop ?? (tip && (hint || id === "home") ? tip.topic : null))} open={!!detail || !!open || !!stop} />

        <header className="top">
          <button type="button" onClick={() => goTo("home")} aria-label={`LK Tax. ${d.stage.home}`} className="cursor-pointer">
            <Logo />
          </button>
          <nav aria-label={room ? d.rooms[room] : d.stage.home} className="rail">
            {spot.n > 0 && (
              <button type="button" className="icon shrink-0" onClick={() => window.history.back()} aria-label={d.nav.back} title={d.nav.back}>
                <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
              </button>
            )}
            {spot.n < top && (
              <button type="button" className="icon -ml-2 shrink-0" onClick={() => window.history.forward()} aria-label={d.nav.forward} title={d.nav.forward}>
                <ArrowRight className="h-5 w-5" strokeWidth={1.75} />
              </button>
            )}
            {id === "home" && (
              <div className="chips">
                {HOME_CHIPS.filter((k) => (ROOMS[k] as StageId[]).some((v) => ids.includes(v))).map((k) => (
                  <Chip key={k} on={false} onPick={() => goTo((ROOMS[k] as StageId[]).find((v) => ids.includes(v))!)}>
                    {k === "future" && <TrendingUp aria-hidden className="mr-1.5 inline h-[1.1rem] w-[1.1rem] align-[-0.2em]" strokeWidth={1.75} />}
                    {k === "hidden" && <Lightbulb aria-hidden className="mr-1.5 inline h-[1.1rem] w-[1.1rem] align-[-0.2em]" strokeWidth={1.75} />}
                    {d.rooms[k]}
                  </Chip>
                ))}
              </div>
            )}
            {room && (
              <div key={room} className="chips">
                <span className="room">{d.rooms[room]}</span>
                {views.map((v) => (
                  <Chip key={v} on={v === id} onPick={() => goTo(v)}>
                    {d.stage[v]}
                  </Chip>
                ))}
              </div>
            )}
          </nav>
          <Tools d={d} lang={lang} onLang={setLang} />
        </header>

        <div className="stage relative min-h-0 flex-1">
          <section key={names} className="words" data-way={move.way}>
            {chapter >= 0 && (
              <ol className="story" aria-label={d.guide.step(chapter + 1, STORY.length, d.stage[id])}>
                {STORY.map((v, i) => (
                  <li key={v} data-done={i <= chapter} />
                ))}
              </ol>
            )}
            <h1 className="display" aria-live="polite">
              <Rich text={stage.title} />
            </h1>
            {stage.note && <p className="note">{stage.note}</p>}
            {stage.legend && (
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem] lg:mt-6 lg:text-base">
                {stage.legend.map((l) => (
                  <li key={l.text} className="flex items-center gap-2">
                    <Swatch kind={l.kind} />
                    {l.text}
                  </li>
                ))}
                {stage.rupees && scene?.per && <li className="per">{d.tour.dot(formatNumber(roundTo3(scene.per)))}</li>}
              </ul>
            )}
            {stage.controls && (
              <Controls d={d} id={id} list={stage.controls} tuning={tuning} profile={profile} net={salary.netMonthly} onTune={tune} onProfile={setProfile} onExtras={() => setSheet("extras")} onCosts={addCosts} onPlan={() => setScreen("plan")} onReport={() => setScreen("report")} link={link} />
            )}
          </section>
          {detail && topic && (
            <DetailCard
              key={topic}
              d={d}
              detail={{ ...detail, links: detail.links.filter((k) => ids.includes(k.to) && k.to !== id) }}
              onOpen={(name) => goTo(id, [...trail, name])}
              onBack={trail.length > 1 && spot.n > 0 ? () => window.history.back() : undefined}
              onClose={closeCards}
              onGo={follow}
              onUse={(next) => {
                setProfile(next);
                closeCards();
              }}
            />
          )}
          <div ref={slot} className="slot" />
        </div>

        <div ref={overlay} className="picture">
          {scene && (
            <div key={names} className="lens" style={{ "--from": size, "--time": `${LENS_TIME}s`, transformOrigin: `${move.x}px ${move.y}px` } as React.CSSProperties}>
              {tiles.map((k) => (
                <StreamLabel key={k.id} tile={k} on={`flow:${k.id}` === (topic ?? stop)} onOpen={() => look(`flow:${k.id}`)} />
              ))}
              {scene.labels.map((l) => (
                <Label key={l.id} label={l} onLook={look} />
              ))}
              {faces.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  tabIndex={f.id === "LK" ? 0 : -1}
                  aria-label={d.place[f.id]}
                  onClick={() => look(`country:${f.id}`)}
                  onPointerMove={(e) => e.pointerType === "mouse" && setTip({ topic: `country:${f.id}`, x: e.clientX, y: e.clientY })}
                  className="face"
                  data-lit={topic && detail && f.id !== "LK" ? topic === `country:${f.id}` : undefined}
                  style={{ width: f.r * 2, height: f.r * 2, translate: `${f.x - f.r}px ${f.y - f.r}px` }}
                >
                  <Flag id={f.id} className="!block h-full w-full !rounded-full" />
                </button>
              ))}
              {rect && stage.steps && (stage.board ? <Board parts={stage.board} at={stage.steps(rect)} onTune={tune} /> : <Steps d={d} moves={stage.moves ?? []} at={stage.steps(rect)} onLook={look} />)}
            </div>
          )}
        </div>

        {open && (
          <div data-panel className="panel" key={open.id}>
            <StreamEditor d={d} tile={open} profile={profile} salary={salary} costs={costs} onProfile={setProfile} onCosts={setCosts} onExtras={() => setSheet("extras")} onGo={(v) => goTo(ids.includes(v) ? v : "payday")} onAdd={addCosts}
              onClose={() => {
                tidy();
                closeCards();
              }}
            />
          </div>
        )}
        {adding && !open && (
          <div data-panel className="panel">
            <AddCosts d={d} salary={salary} costs={costs} onPick={pick} onClose={() => setAdding(false)}
              onAll={() => {
                setAdding(false);
                setScreen("plan");
              }}
            />
          </div>
        )}
        {tour !== null && (
          <div data-panel data-hold className="panel tour" role="status">
            <button type="button" className="icon absolute right-1 top-1" aria-label={d.ui.close} onClick={() => setTour(null)}>
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <div key={tour} className="tour-words">
              {said ? (
                <>
                  <p className="pr-10 text-soft">{said.title}</p>
                  <p className="text-3xl font-semibold tracking-tight">
                    {said.figure} <span className="text-base font-normal text-soft">{said.unit}</span>
                  </p>
                  <p className="mt-1">{said.text}</p>
                </>
              ) : (
                <p className="pr-10 text-lg leading-snug">{d.help[id]}</p>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span aria-hidden className="tour-bar">
                <i style={{ width: `${((tour + 1) / (stops.length + 1)) * 100}%` }} />
              </span>
              {tour > 0 && (
                <button type="button" className="ghost-pill" onClick={() => setTour(tour - 1)}>
                  {d.tour.back}
                </button>
              )}
              <button type="button" className="pill" onClick={() => setTour(tour < stops.length ? tour + 1 : null)}>
                {tour < stops.length ? d.tour.next : d.tour.done}
              </button>
            </div>
          </div>
        )}
        {nudge && id !== "home" && !detail && tour === null && <Nudge text={d.coach.nudge} />}
        {hintTap && id === "home" && !open && !adding && tour === null && <Nudge still text={d.welcome.tap} />}
        {rate === "now" && !open && !detail && !adding && !nudge && tour === null && (
          <div data-hold className="rate-ask">
            <Rate d={d} onDone={() => setRate("done")} />
            <button
              type="button"
              className="icon absolute right-1 top-1"
              aria-label={d.ui.close}
              onClick={() => {
                keep("rated", "0");
                setRate("done");
              }}
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        )}
        {welcome && !waiting && <Welcome d={d} onPay={(v) => setProfile((p) => withGross(p, v))} onDone={start} />}
        {coach && (
          <Coach
            d={d}
            onClose={() => {
              setCoach(false);
              keep("coached", "1");
            }}
          />
        )}

        {tip && hint && <Tip detail={hint} x={tip.x} y={tip.y} />}

        <footer className="foot">
          <div data-hold className="guide">
            <button type="button" onClick={() => setScreen("help")} className="show-me">
              <CircleHelp aria-hidden className="h-5 w-5 shrink-0" strokeWidth={1.75} />
              {d.guide.open}
            </button>
            <div className="zoom">
              {before && (
                <button type="button" onClick={takeBack} aria-label={d.undo} title={d.undo}>
                  <Undo2 className="h-5 w-5" strokeWidth={1.75} />
                </button>
              )}
              <button type="button" onClick={() => setTour(0)} aria-label={d.guide.see} title={d.guide.see}>
                <Play className="h-[1.1rem] w-[1.1rem] fill-current" strokeWidth={1.75} />
              </button>
              <button type="button" className="by" onClick={further} aria-label={d.nav.further} title={d.nav.further} disabled={id === "home" && !zoomed}>
                <Minus className="h-5 w-5" strokeWidth={1.75} />
              </button>
              <button type="button" className="by" onClick={closer} aria-label={d.nav.closer} title={d.nav.closer}>
                <Plus className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <button type="button" className="guide-link justify-end text-right" data-story={nextChapter >= 0} onClick={() => goTo(after)}>
              <span>
                <span className="text-soft">{nextChapter >= 0 ? `${nextChapter + 1}/${STORY.length} ` : `${d.nav.next}: `}</span>
                {d.stage[after]}
              </span>
              <ArrowRight aria-hidden className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
            </button>
          </div>
          <div data-hold className="dock">
            <Amount id="dock-earn" label={d.ui.earn} value={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
            <div className="dock-slide min-w-0 flex-1">
              <SalarySlider label={d.ui.income} display={d.ui.aMonth} gross={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
            </div>
            <Amount
              right
              id="dock-keep"
              label={d.ui.keep}
              value={salary.netMonthly}
              onChange={(v) => v > 0 && setProfile(withGross(profile, Math.round(grossForNet(profile, v))))}
            />
          </div>
          <nav data-hold aria-label={d.stage.home} className="tabs">
            <Tab on={id === "home"} icon={<MapIcon strokeWidth={1.6} />} text={d.nav.map} onPick={() => goTo("home")} />
            <Tab icon={id === "versus" || tuning.place !== "LK" ? <Flag id={rival(tuning)} className="!h-[1.1rem] !w-[1.65rem]" /> : <ArrowRightLeft strokeWidth={1.6} />} text={d.nav.compare} onPick={() => setScreen("compare")} />
            <Tab icon={<Search strokeWidth={1.6} />} text={d.nav.find} onPick={() => setScreen("find")} />
            <Tab icon={<SlidersHorizontal strokeWidth={1.6} />} text={d.nav.numbers} onPick={() => setSheet("parts")} />
            <Tab icon={<FileText strokeWidth={1.6} />} text={d.report.tab} onPick={() => setScreen("report")} />
          </nav>
          <button type="button" data-hold className="imprint" onClick={() => setScreen("about")}>
            {offline ? (
              <span>{d.offline} · </span>
            ) : crowd && (
              <>
                <i aria-hidden /> {d.about.count(formatNumber(crowd.total))}
                <span aria-hidden>·</span>
              </>
            )}
            <span className="underline underline-offset-4">{d.about.line}</span>
          </button>
        </footer>
      </main>

      <Suspense fallback={null}>
      {screen === "find" && (
        <Find d={d} ids={ids} here={id} onAbout={() => setScreen("about")} onClose={() => setScreen(null)} onPlace={compare}
          onView={(v) => {
            setScreen(null);
            goTo(v);
          }}
        />
      )}
      {screen === "help" && (
        <Help d={d} id={id} ids={ids} profile={profile} salary={salary} tuning={tuning} onAbout={() => setScreen("about")} onClose={() => setScreen((s) => (s === "help" ? null : s))}
          onShow={() => {
            setScreen(null);
            if (trail.length) goTo(id);
            setTour(0);
          }}
          onCoach={() => {
            setScreen(null);
            setCoach(true);
          }}
          onView={(v, patch) => {
            if (patch) tune(patch);
            setScreen(null);
            goTo(v);
          }}
        />
      )}
      {screen === "plans" && (
        <Plans d={d} profile={profile} choices={choices} onClose={() => setScreen((s) => (s === "plans" ? null : s))}
          onUse={(p, patch) => {
            setProfile(p);
            tune(patch);
            setScreen("plan");
          }}
        />
      )}
      {screen === "about" && <About d={d} onClose={() => setScreen(null)} />}
      {screen === "plan" && (
        <PlanScreen d={d} profile={profile} salary={salary} costs={costs} own={!!choices.costs} tuning={tuning} today={today} onProfile={setProfile} onCosts={setCosts} onTune={tune}
          onGo={(v) => {
            tidy();
            setScreen(null);
            goTo(v);
          }}
          onPlans={() => {
            tidy();
            setScreen("plans");
          }}
          onClose={() => {
            tidy();
            setScreen((s) => (s === "plan" ? null : s));
          }}
        />
      )}
      {screen === "report" && today && <ReportScreen input={{ d, lang, profile, salary, tuning, today }} onCosts={() => setScreen("plan")} onClose={() => setScreen((s) => (s === "report" ? null : s))} />}
      {screen === "compare" && (
        <Screen d={d} title={d.nav.compareWith} onClose={() => setScreen(null)}>
          <PlaceList d={d} value={rival(tuning)} onPick={compare} />
        </Screen>
      )}
      {sheet && <DetailsSheet tab={sheet} onTab={setSheet} profile={profile} salary={salary} onChange={setProfile} onClose={() => setSheet(null)} />}
      </Suspense>
    </>
  );
}

/** The rooms people do not know to look for come first */
const FIRST: RoomId[] = ["hidden", "future"];
const HOME_CHIPS = [...ROOM_IDS].sort((a, b) => FIRST.indexOf(b) - FIRST.indexOf(a));

function Tab({ icon, text, on, onPick }: { icon: React.ReactNode; text: string; on?: boolean; onPick: () => void }) {
  return (
    <button type="button" className="tab" aria-current={on ? "page" : undefined} onClick={onPick}>
      <span aria-hidden className="tab-icon">
        {icon}
      </span>
      {text}
    </button>
  );
}

/** A sibling view. The open one scrolls itself into sight. */
function Chip({ on, onPick, children }: { on: boolean; onPick: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (on && el && box) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [on]);
  return (
    <button ref={ref} type="button" className="chip" aria-current={on ? "page" : undefined} onClick={onPick}>
      {children}
    </button>
  );
}

function Amount({ id, label, value, onChange, right }: { id: string; label: string; value: number; onChange: (v: number) => void; right?: boolean }) {
  return (
    <div className={`min-w-0 w-[5.6rem] shrink-0 py-1 leading-tight lg:w-28 ${right ? "text-right" : ""}`}>
      <label htmlFor={id} className="block text-[0.85rem] text-soft">
        {label}
      </label>
      <MoneyInput
        id={id}
        value={value}
        onChange={onChange}
        className={`w-full border-b border-mute font-semibold focus:border-ink sm:text-lg ${right ? "text-right" : ""}`}
      />
    </div>
  );
}

