"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleHelp, LayoutGrid, Palette, Play, Plus, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { formatNumber, formatShortPercent as pct } from "@/lib/formatters";
import { DEFAULT_PROFILE, grossForNet, grossOf, salaryOf, withGross, type Profile } from "@/lib/profile";
import { decodeProfile, encodeProfile } from "@/lib/share";
import { DetailsSheet, type DetailsTab } from "./DetailsSheet";
import { LANGUAGES, type Dict, type Lang } from "@/lib/i18n";
import { country, MEASURES, taxed, type GroupId, type PlaceId } from "@/lib/world";
import { Logo } from "./Logo";
import { THEMES, useCount, useLang, useRect, useTheme, useToday } from "./hooks";
import { DotField } from "./stage/DotField";
import type { Hot, SceneLabel } from "./stage/scenes";
import { Flag, GroupPicker, PlacePicker } from "./Place";
import { buildStage, DEFAULT_TUNING, offerOf, offerPlace, PARTS, rival, stageIds, taxGroup, taxGroups, type StageId, type Tuning } from "./stages";
import { Choice, MoneyInput, Num, Rich, SalarySlider, Slider, Swatch } from "./ui";

/** Seconds each stage stays up while the story plays by itself. Payday needs time to pour. */
const HOLD = 6.5;
const HOLD_PAYDAY = 10;

/** Taps on these do their own job instead of turning the page. */
const OWN_TAP = "button, a, input, label, select, dialog, [data-hold]";

export function App() {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [tuning, setTuning] = useState<Tuning>(DEFAULT_TUNING);
  const [at, setAt] = useState<{ id: StageId; forward: boolean }>({ id: "payday", forward: true });
  const [playing, setPlaying] = useState(false);
  /** Bumped to run a stage's animation again */
  const [take, setTake] = useState(0);
  const [sheet, setSheet] = useState<DetailsTab | null>(null);
  const [map, setMap] = useState(false);
  const [tip, setTip] = useState<{ hot: Hot; x: number; y: number } | null>(null);
  const [moved, setMoved] = useState(false);
  /** Whether the plain explanation of this stage is open */
  const [help, setHelp] = useState(false);
  const { ref: slot, rect } = useRect<HTMLDivElement>();
  const today = useToday();
  const { lang, setLang, d } = useLang();

  const salary = useMemo(() => salaryOf(profile), [profile]);
  const ids = useMemo(() => stageIds(profile, salary), [profile, salary]);
  const index = Math.max(0, ids.indexOf(at.id));
  const id = ids[index];
  const stage = useMemo(() => buildStage(id, profile, salary, tuning, today, d), [id, profile, salary, tuning, today, d]);
  const ready = rect && rect.w > 40 && rect.h > 40 && salary.grossMonthly > 0;
  const scene = useMemo(() => (ready ? stage.scene(rect) : null), [ready, stage, rect]);
  const bubbles = ready && stage.bubbles ? stage.bubbles(rect) : [];

  // A shared link carries its figures after the #. Read once, after hydration.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const shared = decodeProfile(window.location.hash);
      if (shared) setProfile(shared);
      const wanted = new URLSearchParams(window.location.hash.slice(1)).get("at");
      if (PARTS.flat().includes(wanted as StageId)) setAt({ id: wanted as StageId, forward: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const goTo = useCallback(
    (i: number) => {
      const next = Math.min(ids.length - 1, Math.max(0, i));
      setTip(null);
      setHelp(false);
      setMoved(true);
      setAt({ id: ids[next], forward: next >= index });
    },
    [ids, index]
  );
  const last = index === ids.length - 1;
  const hold = id === "payday" ? HOLD_PAYDAY : HOLD;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (last) setPlaying(false);
      else goTo(index + 1);
    }, hold * 1000);
    return () => window.clearTimeout(timer);
  }, [playing, goTo, index, last, hold]);

  const playStory = () => {
    goTo(0);
    setTake((n) => n + 1);
    setPlaying(true);
  };

  useEffect(() => {
    if (sheet || map) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, select, dialog")) return;
      setPlaying(false);
      const press = e.key === " " || e.key === "Enter";
      if (press && el.closest("button, a")) return;
      if (press || ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key)) goTo(index + 1);
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) goTo(index - 1);
      else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(ids.length - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, ids.length, index, map, sheet]);

  // One flick of the wheel or trackpad is one stage, however long it coasts
  const wheel = useRef({ last: 0, spent: false });
  const onWheel = (e: React.WheelEvent) => {
    const w = wheel.current;
    if (e.timeStamp - w.last > 160) w.spent = false;
    w.last = e.timeStamp;
    const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (w.spent || Math.abs(delta) < 8) return;
    w.spent = true;
    setPlaying(false);
    goTo(index + Math.sign(delta));
  };

  const press = useRef<{ x: number; y: number; timer: number; held: boolean } | null>(null);
  const hotAt = (x: number, y: number) =>
    scene?.hot.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) ?? null;
  const showTip = (x: number, y: number) => {
    const hot = hotAt(x, y);
    setTip(hot ? { hot, x, y } : null);
    return !!hot;
  };
  const own = (e: React.SyntheticEvent) => !!(e.target as HTMLElement).closest(OWN_TAP);

  const onPointerDown = (e: React.PointerEvent) => {
    // While the story plays, the first tap only stops it
    if (playing) return setPlaying(false);
    if (own(e) || e.button !== 0) return;
    const { clientX: x, clientY: y } = e;
    const p = { x, y, timer: 0, held: false };
    if (e.pointerType !== "mouse") {
      p.timer = window.setTimeout(() => {
        p.held = showTip(x, y);
      }, 280);
    }
    press.current = p;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (p?.held) showTip(e.clientX, e.clientY);
    else if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) window.clearTimeout(p.timer);
    if (e.pointerType === "mouse") {
      if (own(e)) setTip(null);
      else showTip(e.clientX, e.clientY);
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    window.clearTimeout(p.timer);
    if (p.held) return setTip(null);
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 40) {
      const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      return goTo(index + (d < 0 ? 1 : -1));
    }
    if (Math.hypot(dx, dy) > 12) return;
    if (help) return setHelp(false);
    const go = hotAt(e.clientX, e.clientY)?.go;
    if (go) return openPlace(go);
    goTo(index + (e.clientX < window.innerWidth * 0.25 ? -1 : 1));
  };
  const onPointerCancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setTip(null);
  };

  const tune = (patch: Partial<Tuning>) => setTuning((t) => ({ ...t, ...patch }));
  /** A country opens its own page: its prices from the pair, an offer from the pay stages, or the pair with Sri Lanka */
  const openPlace = (place: PlaceId) => {
    const to: StageId = id === "versus" ? "prices" : ["globe", "groups", "members"].includes(id) ? "versus" : "offer";
    if (to !== "prices" && (place === "LK" || (to === "offer" && !taxed(place)))) return;
    tune({ place, offer: null });
    goTo(ids.indexOf(to));
  };
  const openGroup = (group: GroupId) => {
    tune({ group });
    goTo(ids.indexOf("members"));
  };
  const link = () => `${window.location.origin}${window.location.pathname}#${encodeProfile(profile)}`;

  return (
    <>
      <main
        className="deck"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={() => setTip(null)}
      >
        <DotField scene={scene} sceneId={`${id}-${take}`} forward={at.forward} />

        <header className="relative z-10 px-4 pt-3 sm:px-8">
          <nav aria-label={d.ui.stages} className="flex gap-2 sm:gap-5">
            {PARTS.map((part, k) => {
              const steps = part.filter((s) => ids.includes(s));
              const here = steps.includes(id);
              return (
                <div key={part[0]} className="chapter" data-here={here}>
                  <div className="flex gap-[3px] sm:gap-1">
                    {steps.map((s) => {
                      const i = ids.indexOf(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => goTo(i)}
                          aria-label={d.stage[s]}
                          title={d.stage[s]}
                          aria-current={i === index ? "step" : undefined}
                          className="group h-5 min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="block h-[3px] overflow-hidden rounded-full bg-line transition-transform group-hover:scale-y-200">
                            <span
                              key={playing && i === index ? "run" : "rest"}
                              className={`block h-full origin-left bg-ink ${playing && i === index ? "filling" : "glide"} ${i <= index ? "" : "scale-x-0"}`}
                              style={{ "--time": `${hold}s` } as React.CSSProperties}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" onClick={() => goTo(ids.indexOf(steps[0]))} className="chapter-name">
                    {d.groups[k]}
                  </button>
                </div>
              );
            })}
          </nav>
          <div className="flex items-center justify-between">
            <Logo />
            <Tools d={d} lang={lang} onLang={setLang} year={profile.year} onDetails={() => setSheet("parts")} onMap={() => setMap(true)} />
          </div>
        </header>

        <div className="stage relative min-h-0 flex-1">
          <section key={id} className="words" data-back={!at.forward}>
            <h1 className="display" aria-live="polite">
              <Rich text={stage.title} />
            </h1>
            {stage.note && <p className="note">{stage.note}</p>}
            {stage.legend && (
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem] lg:mt-6 lg:text-base">
                {stage.legend.map((l) => (
                  <li key={l.kind} className="flex items-center gap-2">
                    <Swatch kind={l.kind} />
                    {l.text}
                  </li>
                ))}
              </ul>
            )}
            {stage.controls && (
              <div data-hold className="controls">
                {stage.controls.map((c) => {
                  if (c === "mode")
                    return (
                      <Choice
                        key={c}
                        label={d.ui.howEarn}
                        value={profile.mode}
                        onChange={(mode) => setProfile({ ...profile, mode })}
                        options={[
                          { id: "employee", text: d.ui.job },
                          { id: "foreign", text: d.ui.foreign },
                        ]}
                      />
                    );
                  if (c === "inflation")
                    return (
                      <Slider key={c} label={d.ui.prices} min={0} max={20} step={0.1} value={tuning.inflation * 100}
                        display={pct(tuning.inflation)} onChange={(v) => tune({ inflation: v / 100 })} />
                    );
                  if (c === "longPrices")
                    return (
                      <Slider key={c} label={d.ui.prices} min={0} max={20} step={0.1} value={tuning.longPrices * 100}
                        display={pct(tuning.longPrices)} onChange={(v) => tune({ longPrices: v / 100 })} />
                    );
                  if (c === "group")
                    return <GroupPicker key={c} d={d} value={tuning.group} onChange={(group) => tune({ group })} />;
                  if (c === "taxGroup")
                    return <GroupPicker key={c} d={d} only={taxGroups} value={taxGroup(tuning)} onChange={(group) => tune({ group })} />;
                  if (c === "measure")
                    return (
                      <Choice key={c} label={d.world.by} value={tuning.measure} onChange={(measure) => tune({ measure })}
                        options={MEASURES.map((m) => ({ id: m, text: d.world.measures[m] }))} />
                    );
                  if (c === "sort")
                    return (
                      <Choice key={c} label={d.world.sort} value={tuning.sort} onChange={(sort) => tune({ sort })}
                        options={(["regions", "peers"] as const).map((m) => ({ id: m, text: d.world.sorts[m] }))} />
                    );
                  if (c === "rival")
                    return (
                      <PlacePicker key={c} d={d} value={rival(tuning)}
                        onChange={(place) => {
                          tune({ place, offer: null });
                          if (id !== "versus") goTo(ids.indexOf("versus"));
                        }} />
                    );
                  if (c === "priority")
                    return (
                      <Choice key={c} label={d.world.priority} value={tuning.priority} onChange={(priority) => tune({ priority })}
                        options={(["balanced", "pay", "tax", "prices"] as const).map((r) => ({ id: r, text: d.world.priorities[r] }))} />
                    );
                  if (c === "level")
                    return (
                      <Slider key={c} label={d.world.level} min={50} max={300} step={10} value={tuning.level * 100}
                        display={pct(tuning.level, 0)} onChange={(v) => tune({ level: v / 100 })} />
                    );
                  if (c === "place")
                    return (
                      <PlacePicker key={c} d={d} home={id === "prices"} taxedOnly={id === "offer"} value={id === "prices" ? tuning.place : offerPlace(tuning)}
                        onChange={(place) => tune({ place, offer: null })} />
                    );
                  if (c === "offer")
                    return (
                      <label key={c} className="block leading-tight">
                        <span className="block text-[0.95rem] text-soft">{d.world.offer}</span>
                        <span className="flex items-baseline gap-2 border-b border-mute text-lg font-semibold focus-within:border-ink">
                          {country(offerPlace(tuning)).currency}
                          <MoneyInput label={d.world.offer} value={offerOf(tuning)} onChange={(offer) => tune({ offer })} className="w-32" />
                        </span>
                      </label>
                    );
                  if (c === "raise")
                    return (
                      <Slider key={c} label={d.ui.yearlyRaise} min={0} max={25} step={0.5} value={tuning.raise * 100}
                        display={pct(tuning.raise)} onChange={(v) => tune({ raise: v / 100 })} />
                    );
                  if (c === "living")
                    return (
                      <Slider key={c} label={d.ui.livingCosts} min={10} max={150} value={tuning.living * 100}
                        display={formatNumber(salary.netMonthly * tuning.living)} onChange={(v) => tune({ living: v / 100 })} />
                    );
                  if (c === "extras")
                    return (
                      <button key={c} type="button" className="pill" onClick={() => setSheet("extras")}>
                        <Plus className="h-5 w-5" strokeWidth={1.75} /> {d.ui.addIncome}
                      </button>
                    );
                  if (c === "story")
                    return (
                      <div key={c} className="flex items-center gap-2">
                        <button type="button" className="pill" onPointerDown={(e) => e.stopPropagation()} onClick={playStory}>
                          <Play className="h-4 w-4 fill-current" strokeWidth={1.75} /> {d.ui.play}
                        </button>
                        <button type="button" className="icon" aria-label={d.ui.again} title={d.ui.again} onClick={() => setTake(take + 1)}>
                          <RotateCcw className="h-5 w-5" strokeWidth={1.75} />
                        </button>
                      </div>
                    );
                  return <Share key={c} d={d} link={link} />;
                })}
              </div>
            )}
          </section>
          <div ref={slot} className="slot" />
        </div>

        {scene && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {scene.labels.map((l) => (
              <Label key={`${id}-${take}-${l.id}`} label={l} onPlace={openPlace} onGroup={openGroup} />
            ))}
            {bubbles.map((b) => {
              const move = stage.moves?.find((m) => m.id === b.id);
              if (!move) return null;
              const on = stage.moves && (tuning.picked ?? stage.moves[0].id) === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => tune({ picked: b.id })}
                  className="stage-label pointer-events-auto absolute grid cursor-pointer place-items-center rounded-full text-center leading-[1.15] hover:bg-lift"
                  style={{ left: b.x - b.r + 8, top: b.y - b.r + 8, width: b.r * 2 - 16, height: b.r * 2 - 16, fontSize: Math.min(20, Math.max(13, b.r * 0.23)) }}
                >
                  <span className={`px-1 ${on ? "font-semibold" : ""}`}>{d.moves[move.id].tag}</span>
                </button>
              );
            })}
          </div>
        )}

        {tip && <Tip {...tip} />}

        <footer className="relative z-10 px-3 pb-3 sm:px-8 sm:pb-6">
          {help && (
            <div role="status" className="helper">
              {d.help[id]}
            </div>
          )}
          <div className="hint pointer-events-none absolute inset-x-0 -top-7 flex items-center justify-center gap-4 text-[0.95rem]">
            {(!moved || playing) && <p className={`beckon ${playing ? "" : "onward"}`}>{playing ? d.ui.playing : d.ui.tap}</p>}
            {!playing && (
              <button type="button" aria-expanded={help} onClick={() => setHelp(!help)}
                className="pointer-events-auto relative flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-soft after:absolute after:-inset-x-3 after:-inset-y-2.5 hover:text-ink">
                <CircleHelp aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                {d.help.ask}
              </button>
            )}
          </div>
          <div data-hold className="px-2 sm:hidden">
            <SalarySlider label={d.ui.income} display={d.ui.aMonth} gross={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <button type="button" className="round" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label={d.ui.previous}>
              <ArrowLeft className="h-6 w-6" strokeWidth={1.5} />
            </button>
            <div data-hold className="mx-auto flex min-w-0 max-w-3xl flex-1 items-center justify-between gap-3 rounded-full bg-lift px-5 max-[359px]:gap-2 max-[359px]:px-3.5 max-[359px]:tracking-tight sm:gap-6 sm:px-7">
              <Amount id="dock-earn" label={d.ui.earn} value={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
              <div className="hidden min-w-0 flex-1 sm:block">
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
            <button
              type="button"
              className="round bg-ink text-ground"
              onClick={() => goTo(last ? 0 : index + 1)}
              aria-label={last ? d.ui.restart : d.ui.next(d.stage[ids[index + 1]])}
            >
              {last ? <RotateCcw className="h-5 w-5" strokeWidth={1.75} /> : <ArrowRight className="h-6 w-6" strokeWidth={1.75} />}
            </button>
          </div>
        </footer>
      </main>

      <StageMap d={d} open={map} ids={ids} index={index} onClose={() => setMap(false)}
        onPick={(i) => {
          setMap(false);
          goTo(i);
        }}
      />
      <DetailsSheet tab={sheet} onTab={setSheet} profile={profile} salary={salary} onChange={setProfile} onClose={() => setSheet(null)} />
    </>
  );
}

function Label({ label: l, onPlace, onGroup }: { label: SceneLabel; onPlace: (place: PlaceId) => void; onGroup: (group: GroupId) => void }) {
  const shift = l.align === "right" ? "-100%" : l.align === "left" ? "0" : "-50%";
  if (l.count) {
    return (
      <div className="absolute whitespace-nowrap text-center leading-tight" style={{ left: l.x, top: l.y, transform: "translateX(-50%)" }}>
        <div className="text-[1.15rem] font-semibold sm:text-2xl">
          <Counted value={l.n ?? 0} wait={l.count.wait} time={l.count.time} />
        </div>
        <div className="text-[0.9rem] text-soft sm:text-base">
          {l.kind && (
            <span className="mr-1.5 inline-block align-middle leading-none">
              <Swatch kind={l.kind} />
            </span>
          )}
          {l.text}
        </div>
      </div>
    );
  }
  const { flag, group } = l;
  if (flag || group) {
    return (
      <button
        type="button"
        onClick={() => (group ? onGroup(group) : flag && onPlace(flag))}
        className="stage-label group pointer-events-auto absolute -my-1 cursor-pointer whitespace-nowrap py-1 text-[0.9rem] leading-tight sm:text-base [:lang(si)_&]:leading-[1.18]"
        style={{ left: l.x, top: l.y }}
      >
        {flag && <Flag id={flag} className="mr-2 h-3 w-[18px] align-[-1px]" />}
        <span className={`underline decoration-line underline-offset-4 group-hover:decoration-ink ${l.strong ? "font-medium" : "text-soft group-hover:text-ink"}`}>{l.text}</span>
      </button>
    );
  }
  if (l.big) {
    return (
      <div className="absolute text-center" style={{ left: l.x, top: l.y, transform: "translate(-50%, -50%)" }}>
        <div className="stage-label">
          <div className="font-semibold leading-none tracking-tight" style={{ fontSize: l.size }}>
            <Num value={l.n ?? 0} />
          </div>
          <div className="mt-2 text-soft">{l.text}</div>
        </div>
      </div>
    );
  }
  return (
    <div
      className={`absolute whitespace-nowrap leading-tight [:lang(si)_&]:leading-[1.18] ${l.align === "right" ? "text-right" : l.align === "left" ? "" : "text-center"}`}
      style={{ left: l.x, top: l.y, transform: `translateX(${shift})` }}
    >
      <div className="stage-label">
        {l.value && <div className="text-[1.05rem] font-semibold sm:text-xl">{l.value}</div>}
        {l.text && (
          <div className={`text-[0.9rem] sm:text-base ${l.strong ? "font-medium" : "text-soft"}`}>
            {l.kind && (
              <span className="mr-1.5 inline-block align-middle leading-none">
                <Swatch kind={l.kind} />
              </span>
            )}
            {l.text}
          </div>
        )}
      </div>
    </div>
  );
}

/** Climbs in step with the dots landing in its jar. Screen readers get the final figure. */
function Counted({ value, wait, time }: { value: number; wait: number; time: number }) {
  const shown = useCount(value, wait, time);
  return (
    <>
      <span aria-hidden>{formatNumber(shown)}</span>
      <span className="sr-only">{formatNumber(value)}</span>
    </>
  );
}

function Tip({ hot, x, y }: { hot: Hot; x: number; y: number }) {
  const flip = typeof window !== "undefined" && x > window.innerWidth - 230;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-20 rounded-xl bg-ink px-4 py-3 text-[0.95rem] leading-snug text-ground"
      style={{ left: x, top: Math.max(70, y - 24), transform: `translate(${flip ? "calc(-100% - 14px)" : "14px"}, -100%)` }}
    >
      <div className="font-semibold">{hot.title}</div>
      {hot.lines.map((l) => (
        <div key={l.text}>{l.text}</div>
      ))}
    </div>
  );
}

function Amount({ id, label, value, onChange, right }: { id: string; label: string; value: number; onChange: (v: number) => void; right?: boolean }) {
  return (
    <div className={`min-w-0 max-w-24 flex-1 py-1.5 leading-tight sm:w-24 ${right ? "text-right" : ""}`}>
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

function Tools({
  d,
  lang,
  onLang,
  year,
  onDetails,
  onMap,
}: {
  d: Dict;
  lang: Lang;
  onLang: (l: Lang) => void;
  year: Profile["year"];
  onDetails: () => void;
  onMap: () => void;
}) {
  const [colours, setColours] = useState(false);
  const { theme, setTheme } = useTheme();
  return (
    <div data-hold className="relative -mr-2 flex items-center">
      {year === "2027" && (
        <button type="button" onClick={onDetails} className="mr-1 hidden min-h-11 cursor-pointer px-3 text-[0.95rem] underline underline-offset-4 sm:block">
          {d.ui.rules2027}
        </button>
      )}
      <div role="group" aria-label={d.ui.language} className="langs">
        {LANGUAGES.map((l) => (
          <button key={l.id} type="button" lang={l.id} aria-label={l.name} aria-pressed={l.id === lang} onClick={() => onLang(l.id)}>
            <span>
              <span className="sm:hidden">{l.short}</span>
              <span className="hidden sm:inline">{l.name}</span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onDetails} className="icon" aria-label={d.ui.details}>
        <SlidersHorizontal className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={() => setColours(!colours)} className="icon" aria-label={d.ui.colours} aria-expanded={colours}>
        <Palette className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={onMap} className="icon" aria-label={d.ui.stages}>
        <LayoutGrid className="h-5 w-5" strokeWidth={1.5} />
      </button>
      {colours && (
        <div role="group" aria-label={d.ui.colours} className="absolute right-0 top-12 z-30 grid grid-cols-5 gap-1 rounded-3xl bg-lift p-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.name}
              aria-pressed={theme === t.id}
              onClick={() => setTheme(t.id)}
              className={`grid h-11 w-11 cursor-pointer place-items-center rounded-full border-2 ${theme === t.id ? "border-ink" : "border-transparent"}`}
            >
              <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
                <circle cx="16" cy="16" r="15.5" fill={t.ground} stroke="currentColor" strokeOpacity="0.3" />
                <circle cx="11" cy="13" r="4" fill={t.keep} />
                <circle cx="21" cy="13" r="4" fill={t.tax} />
                <circle cx="16" cy="21.5" r="4" fill={t.epf} />
              </svg>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Share({ d, link }: { d: Dict; link: () => string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      className="pill"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(link());
          setState("done");
        } catch {
          setState("failed");
        }
      }}
    >
      <span aria-live="polite">
        {state === "done" ? d.ui.shared : state === "failed" ? d.ui.shareFailed : d.ui.share}
      </span>
    </button>
  );
}

function StageMap({
  d,
  open,
  ids,
  index,
  onPick,
  onClose,
}: {
  d: Dict;
  open: boolean;
  ids: StageId[];
  index: number;
  onPick: (i: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    if (!open && el?.open) el?.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={d.ui.stages} className="whole">
      <div className="flex min-h-full flex-col gap-6 px-6 pb-8 pt-5 sm:px-12">
        <button type="button" onClick={onClose} aria-label={d.ui.close} className="-mr-3 grid h-11 w-11 cursor-pointer place-items-center self-end">
          <X className="h-6 w-6" strokeWidth={1.5} />
        </button>
        <div className="my-auto grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {PARTS.map((part, k) => (
            <section key={k}>
              <h2 className="mb-2 border-b border-line pb-2 text-soft">{d.groups[k]}</h2>
              <ul>
                {part.map((id) => {
                  const i = ids.indexOf(id);
                  if (i < 0) return null;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => onPick(i)}
                        aria-current={i === index ? "step" : undefined}
                        className={`min-h-11 w-full cursor-pointer py-1.5 text-left text-2xl leading-snug transition-transform hover:translate-x-2 ${
                          i === index ? "font-semibold" : "font-light"
                        }`}
                      >
                        {d.stage[id]}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <p className="max-w-[60ch] text-soft">{d.ui.advice}</p>
      </div>
    </dialog>
  );
}
