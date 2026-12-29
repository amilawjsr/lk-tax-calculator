"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import type { Dict } from "@/lib/i18n";

const STEPS = ["tap", "swipe", "pinch", "back"] as const;
type Step = (typeof STEPS)[number];

const useTouch = () =>
  useSyncExternalStore(
    () => () => {},
    () => window.matchMedia("(pointer: coarse)").matches,
    () => true
  );

/** A fingertip, drawn as light rather than as a cartoon hand */
const Finger = ({ className }: { className: string }) => <span aria-hidden className={`finger ${className}`} />;

/** A tiny screen that acts the gesture out, over and over. */
function Demo({ step, touch }: { step: Step; touch: boolean }) {
  return (
    <div aria-hidden className="demo" data-step={step} data-touch={touch}>
      <div className="demo-screen">
        {step === "swipe" ? (
          <div className="demo-track">
            <svg viewBox="0 0 100 100">
              {[["tax", 26], ["epf", 18], ["keep", 60]].map(([k, h], i) => (
                <rect key={k} x={14 + i * 26} y={82 - Number(h)} width="20" height={h} rx="5" fill={`var(--${k})`} />
              ))}
            </svg>
            <svg viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="32" fill="none" stroke="var(--keep)" strokeWidth="14" strokeDasharray="140 61" />
              <circle cx="50" cy="50" r="32" fill="none" stroke="var(--vat)" strokeWidth="14" strokeDasharray="54 147" strokeDashoffset="-144" />
            </svg>
          </div>
        ) : (
          <svg viewBox="0 0 100 100" className="demo-art">
            <path d="M20 8V34Q20 44 32 44H92" stroke="var(--tax)" strokeWidth="9" fill="none" />
            <path className="demo-pick" d="M33 8V56Q33 68 47 68H92" stroke="var(--epf)" strokeWidth="13" fill="none" />
            <path d="M52 8V100" stroke="var(--keep)" strokeWidth="0" fill="none" />
            <path d="M8 8V92" stroke="var(--keep)" strokeWidth="12" fill="none" />
          </svg>
        )}
        {step === "tap" && <span className="demo-card" />}
        {step === "back" && (
          <span className="demo-tabs">
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
      {touch || step === "tap" || step === "back" ? (
        <>
          <Finger className="finger-a" />
          {step === "pinch" && <Finger className="finger-b" />}
        </>
      ) : step === "swipe" ? (
        <span className="demo-keys">
          <kbd>←</kbd>
          <kbd>→</kbd>
        </span>
      ) : (
        <span className="demo-wheel" />
      )}
    </div>
  );
}

/** Shows the ways to move around, one gesture at a time. Opened from Help. */
export function Coach({ d, onClose }: { d: Dict; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const touch = useTouch();
  const step = STEPS[at];
  const [title, text] = (touch ? d.coach.steps : d.coach.mouse)[step];
  const last = at === STEPS.length - 1;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setAt((v) => Math.min(STEPS.length - 1, v + 1));
      else if (e.key === "ArrowLeft") setAt((v) => Math.max(0, v - 1));
      else return;
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div data-hold className="coach" role="dialog" aria-label={d.coach.title}>
      <div className="coach-card">
        <button type="button" className="icon absolute right-2 top-2" aria-label={d.ui.close} onClick={onClose}>
          <X className="h-6 w-6" strokeWidth={1.6} />
        </button>
        <Demo key={step} step={step} touch={touch} />
        <div className="coach-words" aria-live="polite">
          <h2 className="text-2xl font-semibold leading-tight">{title}</h2>
          <p className="mt-1.5 text-soft">{text}</p>
          <div className="mt-5 flex items-center justify-between gap-4">
            <span className="flex gap-2">
              {STEPS.map((s, i) => (
                <button key={s} type="button" className="bead" aria-label={(touch ? d.coach.steps : d.coach.mouse)[s][0]} aria-current={i === at ? "step" : undefined} onClick={() => setAt(i)} />
              ))}
            </span>
            <button type="button" className="pill" onClick={() => (last ? onClose() : setAt(at + 1))}>
              {last ? d.tour.done : d.tour.next}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A ghost finger that swipes across the picture the first time a view is opened. */
export function Nudge({ text, still }: { text: string; still?: boolean }) {
  return (
    <div aria-hidden className="nudge">
      {!still && <Finger className="finger-swipe" />}
      <span>{text}</span>
    </div>
  );
}
