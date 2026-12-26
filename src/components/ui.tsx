"use client";

import React, { useId, useState } from "react";
import { formatNumber } from "@/lib/formatters";
import { useSeen, useTween } from "./hooks";

/** A number that rolls to its new value. Screen readers get the final figure only. */
export function Num({ value, prefix = "" }: { value: number; prefix?: string }) {
  const shown = useTween(value);
  return (
    <>
      <span aria-hidden className="whitespace-nowrap">
        {prefix}
        {formatNumber(shown)}
      </span>
      <span className="sr-only">
        {prefix}
        {formatNumber(value)}
      </span>
    </>
  );
}

export function Lkr({ value }: { value: number }) {
  return <Num value={value} prefix={"LKR\u00a0"} />;
}

export function Swatch({ kind }: { kind: "keep" | "tax" | "epf" | "boss" | "other" | "ink" }) {
  const style: Record<string, string> = {
    keep: "bg-keep",
    tax: "bg-tax",
    epf: "bg-epf",
    boss: "border-2 border-epf",
    other: "bg-mute",
    ink: "bg-ink",
  };
  return <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${style[kind]}`} />;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
  hideLabel,
  onNudge,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  onChange: (v: number) => void;
  hideLabel?: boolean;
  /** Arrow keys, for sliders whose values are rounded and would swallow a one-unit move */
  onNudge?: (direction: 1 | -1) => void;
}) {
  const id = useId();
  const p = ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100;
  return (
    <div>
      {!hideLabel && (
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor={id} className="text-soft">
            {label}
          </label>
          <span className="text-xl font-medium">{display}</span>
        </div>
      )}
      <input
        id={id}
        type="range"
        className="range"
        aria-label={hideLabel ? label : undefined}
        aria-valuetext={display}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ "--p": `${p}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
        onKeyDown={(e) => {
          if (!onNudge) return;
          const up = e.key === "ArrowRight" || e.key === "ArrowUp";
          const down = e.key === "ArrowLeft" || e.key === "ArrowDown";
          if (!up && !down) return;
          e.preventDefault();
          onNudge(up ? 1 : -1);
        }}
      />
    </div>
  );
}

const SALARY_MIN = 40_000;
const SALARY_MAX = 5_000_000;

const stepAt = (v: number) => (v < 200_000 ? 1_000 : v < 1_000_000 ? 5_000 : 25_000);

function nice(v: number): number {
  const step = stepAt(v);
  return Math.round(v / step) * step;
}

/** Salary on a log scale, so LKR 60,000 and LKR 3 million are both easy to reach. */
export function SalarySlider({ gross, onChange }: { gross: number; onChange: (v: number) => void }) {
  const span = Math.log(SALARY_MAX / SALARY_MIN);
  const pos = (Math.log(Math.max(SALARY_MIN, gross) / SALARY_MIN) / span) * 1000;
  return (
    <Slider
      hideLabel
      label="Monthly income"
      display={`LKR ${formatNumber(gross)} a month`}
      min={0}
      max={1000}
      value={Math.min(1000, pos)}
      onNudge={(d) => onChange(Math.min(SALARY_MAX, Math.max(SALARY_MIN, nice(gross + d * stepAt(gross)))))}
      onChange={(v) => onChange(nice(SALARY_MIN * Math.exp((v / 1000) * span)))}
    />
  );
}

/** Money you can type. Keeps thousands separators in place while editing. */
export function MoneyInput({
  value,
  onChange,
  label,
  className = "",
  id,
  fontSize,
}: {
  value: number;
  onChange: (v: number) => void;
  label?: string;
  className?: string;
  id?: string;
  fontSize?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? formatNumber(value);
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      className={`bg-transparent outline-none ${className}`}
      style={fontSize ? { fontSize } : undefined}
      value={shown}
      onFocus={(e) => e.target.select()}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
        setDraft(digits ? formatNumber(Number(digits)) : "");
        onChange(Number(digits || 0));
      }}
    />
  );
}

export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: T; text: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-x-6 gap-y-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`min-h-11 cursor-pointer border-b-2 transition-colors ${
            o.id === value
              ? "border-ink text-ink"
              : "border-transparent text-soft hover:border-line hover:text-ink"
          }`}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

/** Flags its content once it scrolls into view, which starts the CSS growth animations. */
export function Seen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const { ref, seen } = useSeen<HTMLDivElement>();
  return (
    <div ref={ref} data-seen={seen} className={className}>
      {children}
    </div>
  );
}

export function Chapter({
  id,
  night,
  children,
}: {
  id: string;
  night?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`relative scroll-mt-0 bg-ground px-5 py-24 text-ink sm:px-10 md:py-36 ${night ? "night" : ""}`}
    >
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}
