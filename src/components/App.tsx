"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, LayoutGrid, Palette, Plus, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { formatNumber, formatShortPercent as pct } from "@/lib/formatters";
import { DEFAULT_PROFILE, grossForNet, grossOf, salaryOf, withGross, type Profile } from "@/lib/profile";
import { decodeProfile, encodeProfile } from "@/lib/share";
import { DetailsSheet, type DetailsTab } from "./DetailsSheet";
import { THEMES, useRect, useTheme, useToday } from "./hooks";
import { DotField } from "./stage/DotField";
import type { Hot, SceneLabel } from "./stage/scenes";
import { buildStage, DEFAULT_TUNING, STAGE_NAMES, stageIds, type StageId, type Tuning } from "./stages";
import { Choice, MoneyInput, Num, SalarySlider, Slider, Swatch } from "./ui";

/** Taps on these do their own job instead of turning the page. */
const OWN_TAP = "button, a, input, label, select, dialog, [data-hold]";

export function App() {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [tuning, setTuning] = useState<Tuning>(DEFAULT_TUNING);
  const [at, setAt] = useState<{ id: StageId; forward: boolean }>({ id: "pay", forward: true });
  const [sheet, setSheet] = useState<DetailsTab | null>(null);
  const [map, setMap] = useState(false);
  const [tip, setTip] = useState<{ hot: Hot; x: number; y: number } | null>(null);
  const [moved, setMoved] = useState(false);
  const { ref: slot, rect } = useRect<HTMLDivElement>();
  const today = useToday();

  const salary = useMemo(() => salaryOf(profile), [profile]);
  const ids = useMemo(() => stageIds(profile, salary), [profile, salary]);
  const index = Math.max(0, ids.indexOf(at.id));
  const id = ids[index];
  const stage = useMemo(() => buildStage(id, profile, salary, tuning, today), [id, profile, salary, tuning, today]);
  const ready = rect && rect.w > 40 && rect.h > 40 && salary.grossMonthly > 0;
  const scene = useMemo(() => (ready ? stage.scene(rect) : null), [ready, stage, rect]);
  const bubbles = ready && stage.bubbles ? stage.bubbles(rect) : [];

  // A shared link carries its figures after the #. Read once, after hydration.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const shared = decodeProfile(window.location.hash);
      if (shared) setProfile(shared);
      const wanted = new URLSearchParams(window.location.hash.slice(1)).get("at");
      if (wanted && wanted in STAGE_NAMES) setAt({ id: wanted as StageId, forward: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const goTo = useCallback(
    (i: number) => {
      const next = Math.min(ids.length - 1, Math.max(0, i));
      setTip(null);
      setMoved(true);
      setAt({ id: ids[next], forward: next >= index });
    },
    [ids, index]
  );
  const last = index === ids.length - 1;

  useEffect(() => {
    if (sheet || map) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, select, dialog")) return;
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
    goTo(index + (e.clientX < window.innerWidth * 0.25 ? -1 : 1));
  };
  const onPointerCancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setTip(null);
  };

  const tune = (patch: Partial<Tuning>) => setTuning((t) => ({ ...t, ...patch }));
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
        <DotField scene={scene} sceneId={id} forward={at.forward} />

        <header className="relative z-10 px-4 pt-3 sm:px-8">
          <nav aria-label="Stages" className="flex gap-1">
            {ids.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => goTo(i)}
                aria-label={STAGE_NAMES[s]}
                aria-current={i === index ? "step" : undefined}
                className="group h-6 min-w-0 flex-1 cursor-pointer"
              >
                <span className="block h-[3px] overflow-hidden rounded-full bg-line transition-transform group-hover:scale-y-200">
                  <span className={`glide block h-full origin-left bg-ink ${i <= index ? "" : "scale-x-0"}`} />
                </span>
              </button>
            ))}
          </nav>
          <div className="flex items-center justify-between">
            <span className="text-lg font-semibold tracking-tight">LK Tax</span>
            <Tools profile={profile} onChange={setProfile} onDetails={() => setSheet("parts")} onMap={() => setMap(true)} />
          </div>
        </header>

        <div className="stage relative min-h-0 flex-1">
          <section key={id} className="words" data-back={!at.forward}>
            <h1 className="display" aria-live="polite">
              {stage.title}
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
                        label="How you earn"
                        value={profile.mode}
                        onChange={(mode) => setProfile({ ...profile, mode })}
                        options={[
                          { id: "employee", text: "I have a job" },
                          { id: "foreign", text: "Foreign clients pay me" },
                        ]}
                      />
                    );
                  if (c === "inflation")
                    return (
                      <Slider key={c} label="Prices rise" min={0} max={20} step={0.5} value={tuning.inflation * 100}
                        display={pct(tuning.inflation)} onChange={(v) => tune({ inflation: v / 100 })} />
                    );
                  if (c === "raise")
                    return (
                      <Slider key={c} label="Yearly raise" min={0} max={25} step={0.5} value={tuning.raise * 100}
                        display={pct(tuning.raise)} onChange={(v) => tune({ raise: v / 100 })} />
                    );
                  if (c === "living")
                    return (
                      <Slider key={c} label="Living costs" min={10} max={150} value={tuning.living * 100}
                        display={`${formatNumber(salary.netMonthly * tuning.living)} a month`} onChange={(v) => tune({ living: v / 100 })} />
                    );
                  if (c === "extras")
                    return (
                      <button key={c} type="button" className="pill" onClick={() => setSheet("extras")}>
                        <Plus className="h-5 w-5" strokeWidth={1.75} /> Add bonus, rent or more
                      </button>
                    );
                  return <Share key={c} link={link} />;
                })}
              </div>
            )}
          </section>
          <div ref={slot} className="slot" />
        </div>

        {scene && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {scene.labels.map((l) => (
              <Label key={`${id}-${l.id}`} label={l} />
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
                  <span className={`px-1 ${on ? "font-semibold" : ""}`}>{move.tag}</span>
                </button>
              );
            })}
          </div>
        )}

        {tip && <Tip {...tip} />}

        <footer className="relative z-10 px-3 pb-3 sm:px-8 sm:pb-6">
          {!moved && (
            <p aria-hidden className="beckon hint pointer-events-none absolute inset-x-0 -top-6 text-center text-[0.95rem]">
              Tap anywhere to go on
            </p>
          )}
          <div data-hold className="px-2 sm:hidden">
            <SalarySlider gross={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <button type="button" className="round" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Previous stage">
              <ArrowLeft className="h-6 w-6" strokeWidth={1.5} />
            </button>
            <div data-hold className="mx-auto flex min-w-0 max-w-3xl flex-1 items-center justify-between gap-3 rounded-full bg-lift px-5 sm:gap-6 sm:px-7">
              <Amount label="Earn" value={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
              <div className="hidden min-w-0 flex-1 sm:block">
                <SalarySlider gross={grossOf(profile)} onChange={(v) => setProfile(withGross(profile, v))} />
              </div>
              <Amount
                right
                label="Keep"
                value={salary.netMonthly}
                onChange={(v) => v > 0 && setProfile(withGross(profile, Math.round(grossForNet(profile, v))))}
              />
            </div>
            <button
              type="button"
              className="round bg-ink text-ground"
              onClick={() => goTo(last ? 0 : index + 1)}
              aria-label={last ? "Start again" : `Next: ${STAGE_NAMES[ids[index + 1]]}`}
            >
              {last ? <RotateCcw className="h-5 w-5" strokeWidth={1.75} /> : <ArrowRight className="h-6 w-6" strokeWidth={1.75} />}
            </button>
          </div>
        </footer>
      </main>

      <StageMap open={map} ids={ids} index={index} onClose={() => setMap(false)}
        onPick={(i) => {
          setMap(false);
          goTo(i);
        }}
      />
      <DetailsSheet tab={sheet} onTab={setSheet} profile={profile} salary={salary} onChange={setProfile} onClose={() => setSheet(null)} />
    </>
  );
}

function Label({ label: l }: { label: SceneLabel }) {
  const shift = l.align === "right" ? "-100%" : l.align === "left" ? "0" : "-50%";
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
      className={`absolute whitespace-nowrap leading-tight ${l.align === "right" ? "text-right" : l.align === "left" ? "" : "text-center"}`}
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

function Amount({ label, value, onChange, right }: { label: string; value: number; onChange: (v: number) => void; right?: boolean }) {
  const field = `dock-${label}`;
  return (
    <div className={`min-w-0 max-w-24 flex-1 py-1.5 leading-tight sm:w-24 ${right ? "text-right" : ""}`}>
      <label htmlFor={field} className="block text-[0.85rem] text-soft">
        {label}
      </label>
      <MoneyInput
        id={field}
        value={value}
        onChange={onChange}
        className={`w-full border-b border-mute font-semibold focus:border-ink sm:text-lg ${right ? "text-right" : ""}`}
      />
    </div>
  );
}

function Tools({
  profile,
  onChange,
  onDetails,
  onMap,
}: {
  profile: Profile;
  onChange: (p: Profile) => void;
  onDetails: () => void;
  onMap: () => void;
}) {
  const [colours, setColours] = useState(false);
  const { theme, setTheme } = useTheme();
  const icon = "grid h-11 w-10 cursor-pointer place-items-center rounded-full hover:bg-lift sm:w-11";
  return (
    <div data-hold className="relative -mr-2 flex items-center">
      <select
        aria-label="Tax rules"
        value={profile.year}
        onChange={(e) => onChange({ ...profile, year: e.target.value as Profile["year"] })}
        className="mr-1 min-h-11 cursor-pointer rounded-full bg-transparent px-1 text-[0.95rem] text-ink hover:bg-lift sm:px-3 sm:text-base"
      >
        <option value="now">2026/27 rules</option>
        <option value="2027">Budget 2027</option>
      </select>
      <button type="button" onClick={onDetails} className={icon} aria-label="Pay details">
        <SlidersHorizontal className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={() => setColours(!colours)} className={icon} aria-label="Colours" aria-expanded={colours}>
        <Palette className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button type="button" onClick={onMap} className={icon} aria-label="All stages">
        <LayoutGrid className="h-5 w-5" strokeWidth={1.5} />
      </button>
      {colours && (
        <div role="group" aria-label="Colour theme" className="absolute right-0 top-12 z-30 flex gap-1 rounded-full bg-lift p-1.5">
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

function Share({ link }: { link: () => string }) {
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
        {state === "done" ? "Link copied. It contains your pay" : state === "failed" ? "Could not copy the link" : "Copy a link to my numbers"}
      </span>
    </button>
  );
}

function StageMap({
  open,
  ids,
  index,
  onPick,
  onClose,
}: {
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
    <dialog ref={ref} onClose={onClose} aria-label="All stages" className="whole">
      <div className="flex min-h-full flex-col px-6 pb-8 pt-5 sm:px-12">
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-3 grid h-11 w-11 cursor-pointer place-items-center self-end">
          <X className="h-6 w-6" strokeWidth={1.5} />
        </button>
        <ol className="my-auto grid gap-x-12 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-7">
          {ids.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => onPick(i)}
                aria-current={i === index ? "step" : undefined}
                className={`w-full cursor-pointer py-1 text-left text-[clamp(1.45rem,4.6vh,2.6rem)] leading-tight tracking-tight transition-transform hover:translate-x-2 ${
                  i === index ? "font-semibold" : "font-light"
                }`}
              >
                {STAGE_NAMES[id]}
              </button>
            </li>
          ))}
        </ol>
        <p className="text-soft">Estimates to plan with, not tax advice. Check with the Inland Revenue Department before you act.</p>
      </div>
    </dialog>
  );
}
