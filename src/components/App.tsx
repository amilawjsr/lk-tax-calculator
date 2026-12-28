"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowRightLeft, CircleHelp, Map as MapIcon, Minus, Plus, Search, SlidersHorizontal } from "lucide-react";
import { DEFAULT_PROFILE, grossForNet, grossOf, salaryOf, withGross, type Profile } from "@/lib/profile";
import { decodeProfile, encodeProfile } from "@/lib/share";
import type { PlaceId } from "@/lib/world";
import { Controls } from "./Controls";
import { DetailCard } from "./DetailCard";
import { detailOf, type Detail } from "./details";
import { DetailsSheet, type DetailsTab } from "./DetailsSheet";
import { Find } from "./Find";
import { useLang, useRect, useToday } from "./hooks";
import { Block, Label, Tip } from "./Labels";
import { Logo } from "./Logo";
import { Flag, PlaceList, Screen } from "./Place";
import { DotField, LENS_TIME, START_SIZE, type Move, type Stagehand } from "./stage/DotField";
import { topicAt } from "./stage/scenes";
import { buildStage, DEFAULT_TUNING, rival, roomOf, ROOMS, stageIds, type StageId, type Tuning } from "./stages";
import { Tools } from "./Tools";
import { MoneyInput, Rich, SalarySlider, Swatch } from "./ui";

/** Taps on these do their own job instead of opening a part of the picture. */
const OWN_TAP = "button, a, input, label, select, dialog, [data-hold]";
/** Closest you can look at a picture */
const CLOSEST = 5;
/** On the blueprint, coming this close opens the block you are looking at */
const ENTER = 1.7;

/** Where you are: a view, and the cards opened on it. `n` counts the steps taken, for Back and Forward. */
interface Spot {
  id: StageId;
  trail: string[];
  n: number;
  move: Move;
}
const START: Spot = { id: "home", trail: [], n: 0, move: { way: "in", x: 0, y: 0 } };

export function App() {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [tuning, setTuning] = useState<Tuning>(DEFAULT_TUNING);
  const [spot, setSpot] = useState<Spot>(START);
  /** The furthest step, so Forward knows whether there is one */
  const [top, setTop] = useState(0);
  const [sheet, setSheet] = useState<DetailsTab | null>(null);
  const [screen, setScreen] = useState<"find" | "compare" | null>(null);
  const [tip, setTip] = useState<{ topic: string; x: number; y: number } | null>(null);
  const [help, setHelp] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const { ref: slot, rect } = useRect<HTMLDivElement>();
  const deck = useRef<HTMLElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const hand = useRef<Stagehand>(null);
  const today = useToday();
  const { lang, setLang, d } = useLang();

  const salary = useMemo(() => salaryOf(profile), [profile]);
  const ids = useMemo(() => stageIds(profile, salary), [profile, salary]);
  const index = Math.max(0, ids.indexOf(spot.id));
  const id = ids[index];
  const { trail, move } = spot;
  const room = roomOf(id);
  const views = room ? (ROOMS[room] as StageId[]).filter((v) => ids.includes(v)) : [];
  const after = ids[index + 1] ?? "home";
  const stage = useMemo(() => buildStage(id, profile, salary, tuning, today, d), [id, profile, salary, tuning, today, d]);
  const ready = rect && rect.w > 40 && rect.h > 40 && salary.grossMonthly > 0;
  const scene = useMemo(() => (ready ? stage.scene(rect) : null), [ready, stage, rect]);
  const tiles = ready && stage.tiles ? stage.tiles(rect) : [];
  const bubbles = ready && stage.bubbles ? stage.bubbles(rect) : [];
  const faces = ready && stage.faces ? stage.faces(rect) : [];
  const topic = trail[trail.length - 1] ?? null;
  const tell = (name: string) => detailOf(name, id, profile, salary, tuning, today, d);
  const detail = topic ? tell(topic) : null;
  const hint = tip && !detail ? tell(tip.topic) : null;
  const tune = (patch: Partial<Tuning>) => setTuning((t) => ({ ...t, ...patch }));

  // The camera moves every frame, so it lives outside React and writes straight to the page
  const cam = useRef({ k: 1, x: 0, y: 0 });
  const setCam = useCallback((k: number, x: number, y: number) => {
    if (k >= 1) {
      // Never lose the picture off the edge
      x = Math.min(0, Math.max(window.innerWidth * (1 - k), x));
      y = Math.min(0, Math.max(window.innerHeight * (1 - k), y));
    }
    cam.current = { k, x, y };
    hand.current?.setCam(k, x, y);
    if (overlay.current) overlay.current.style.transform = k === 1 ? "" : `translate(${x}px, ${y}px) scale(${k})`;
    setZoomed(k > 1.02);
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
  const middle = () => (rect ? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 });

  /** Settles on a spot that was just reached, by a tap or by the browser's Back */
  const arrive = useCallback(
    (next: Spot) => {
      cancelAnimationFrame(gliding.current);
      // The canvas carries its own camera over into the move, so only the words are reset here
      cam.current = { k: 1, x: 0, y: 0 };
      if (overlay.current) overlay.current.style.transform = "";
      setZoomed(false);
      setTip(null);
      setHelp(false);
      setSpot(next);
    },
    []
  );
  const wayTo = useCallback(
    (from: StageId, to: StageId): Move["way"] => (from === "home" ? "in" : to === "home" ? "out" : ids.indexOf(to) >= ids.indexOf(from) ? "next" : "back"),
    [ids]
  );
  const entered = useRef<{ x: number; y: number } | null>(null);
  const goTo = (to: StageId, cards: string[] = [], from?: { x: number; y: number }) => {
    if (to === id && cards.join() === trail.join()) return arrive({ ...spot });
    if (from) entered.current = from;
    const point = from ?? entered.current ?? middle();
    const next: Spot = { id: to, trail: cards, n: spot.n + 1, move: to === id ? move : { way: wayTo(id, to), ...point } };
    window.history.pushState({ spot: next }, "");
    setTop(next.n);
    arrive(next);
  };

  // The browser's own Back and Forward, and the phone's back gesture, walk the same path
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const to: Spot = e.state?.spot ?? START;
      const point = entered.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      arrive({ ...to, move: to.id === spot.id ? spot.move : { way: wayTo(spot.id, to.id), ...point } });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [arrive, spot, wayTo]);

  // A shared link carries its figures after the #. Read once, after hydration.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const shared = decodeProfile(window.location.hash);
      if (shared) setProfile(shared);
      const wanted = new URLSearchParams(window.location.hash.slice(1)).get("at") as StageId | null;
      if (wanted && (wanted === "home" || roomOf(wanted))) setSpot({ ...START, id: wanted });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  /** One level out: from a close look to the whole picture, from a card to its picture, from a view to the blueprint */
  const further = () => {
    if (cam.current.k > 1.05) {
      const m = middle();
      return glideTo(cam.current.k > 2.4 ? cam.current.k / 1.7 : 1, m.x, m.y);
    }
    setCam(1, 0, 0);
    if (trail.length && spot.n > 0) window.history.back();
    else if (trail.length) goTo(id);
    else if (id !== "home") goTo("home");
  };
  const closer = () => {
    const m = middle();
    glideTo(Math.min(CLOSEST, cam.current.k * 1.7), m.x, m.y);
  };
  const beside = (step: 1 | -1) => goTo(ids[(index + step + ids.length) % ids.length]);

  const look = (name: string) => {
    if (name.startsWith("move:")) tune({ picked: name.slice(5) });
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
    if (k) goTo(k.to, [], { x, y });
    return !!k;
  };

  // Keys and the wheel are read from the window, with the newest handlers
  const act = useRef({ further, closer, beside, zoomAt, enterTile });
  useEffect(() => {
    act.current = { further, closer, beside, zoomAt, enterTile };
  });
  const busy = !!sheet || !!screen;
  useEffect(() => {
    if (busy) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = !!el.closest("input:not([type=range]), select, dialog");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        return setScreen("find");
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
      if ((e.target as HTMLElement).closest(".card, dialog")) return;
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
      if (!g.turning && !zoomed && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) beside(dx < 0 ? 1 : -1);
      return;
    }
    if (g.own) return;
    if (help) return setHelp(false);
    const name = topicUnder(e.clientX, e.clientY);
    if (name && tell(name)) look(name);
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
    tune({ place, offer: null });
    setScreen(null);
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
        data-look={!!detail}
        data-near={!!hint}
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
        <DotField scene={scene} sceneId={id} move={move} handRef={hand} focus={detail ? topic : hint && tip ? tip.topic : null} open={!!detail} />

        <header className="top">
          <button type="button" onClick={() => goTo("home")} aria-label={d.stage.home} className="cursor-pointer">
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
              </ul>
            )}
            {stage.controls && (
              <Controls d={d} id={id} list={stage.controls} tuning={tuning} profile={profile} net={salary.netMonthly} onTune={tune} onProfile={setProfile} onExtras={() => setSheet("extras")} link={link} />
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
                <Block key={k.title} tile={k} onOpen={() => goTo(k.to, [], { x: k.x + k.w / 2, y: k.y + k.h / 2 })} />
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
              {bubbles.map((b) => {
                const m = stage.moves?.find((k) => k.id === b.id);
                if (!m) return null;
                const on = stage.moves && (tuning.picked ?? stage.moves[0].id) === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => look(`move:${b.id}`)}
                    className="stage-label pointer-events-auto absolute grid cursor-pointer place-items-center rounded-full text-center leading-[1.15] hover:bg-lift"
                    style={{ left: b.x - b.r + 8, top: b.y - b.r + 8, width: b.r * 2 - 16, height: b.r * 2 - 16, fontSize: Math.min(20, Math.max(13, b.r * 0.23)) }}
                  >
                    <span className={`px-1 ${on ? "font-semibold" : ""}`}>{d.moves[m.id].tag}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {tip && hint && <Tip detail={hint} x={tip.x} y={tip.y} />}

        <footer className="foot">
          {help && (
            <div role="status" className="helper">
              {d.help[id]}
            </div>
          )}
          <div data-hold className="guide">
            <button type="button" aria-expanded={help} onClick={() => setHelp(!help)} className="guide-link">
              <CircleHelp aria-hidden className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={1.75} />
              <span>{d.help.ask}</span>
            </button>
            <div className="zoom">
              <button type="button" onClick={further} aria-label={d.nav.further} title={d.nav.further} disabled={id === "home" && !zoomed}>
                <Minus className="h-5 w-5" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={closer} aria-label={d.nav.closer} title={d.nav.closer}>
                <Plus className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <button type="button" className="guide-link justify-end text-right" onClick={() => goTo(after)}>
              <span>
                <span className="text-soft">{d.nav.next}: </span>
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
          </nav>
        </footer>
      </main>

      {screen === "find" && (
        <Find d={d} ids={ids} here={id} onClose={() => setScreen(null)} onPlace={compare}
          onView={(v) => {
            setScreen(null);
            goTo(v);
          }}
        />
      )}
      {screen === "compare" && (
        <Screen d={d} title={d.nav.compareWith} onClose={() => setScreen(null)}>
          <PlaceList d={d} value={rival(tuning)} onPick={compare} />
        </Screen>
      )}
      <DetailsSheet tab={sheet} onTab={setSheet} profile={profile} salary={salary} onChange={setProfile} onClose={() => setSheet(null)} />
    </>
  );
}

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

