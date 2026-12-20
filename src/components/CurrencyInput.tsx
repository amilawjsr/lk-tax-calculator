"use client";

import React from "react";
import { formatNumber } from "@/lib/formatters";

interface CurrencyInputProps {
  label: string;
  sublabel?: string;
  badge?: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  showSlider?: boolean;
  presets?: number[];
}

export function CurrencyInput({
  label,
  sublabel,
  badge,
  value,
  onChange,
  min = 0,
  max = 1_500_000,
  step = 5_000,
  showSlider = false,
  presets,
}: CurrencyInputProps) {
  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9]/g, "");
    const parsed = raw === "" ? 0 : parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChange(Math.min(100_000_000, parsed));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <label className="text-xs font-medium text-[var(--fg-primary)]">
            {label}
          </label>
          {sublabel && (
            <p className="text-[11px] text-[var(--fg-muted)] leading-snug">
              {sublabel}
            </p>
          )}
        </div>
        {badge && (
          <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-secondary)]">
            {badge}
          </span>
        )}
      </div>

      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3 font-mono text-xs text-[var(--fg-muted)]">
          LKR
        </span>
        <input
          type="text"
          inputMode="numeric"
          value={value === 0 ? "" : formatNumber(value)}
          placeholder="0"
          onChange={handleTextChange}
          aria-label={label}
          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2.5 pl-12 pr-3 text-right font-mono text-sm font-medium text-[var(--fg-primary)] tabular-nums outline-none transition-colors focus:border-[var(--fg-primary)]"
        />
      </div>

      {showSlider && (
        <div className="pt-1">
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={Math.min(max, value)}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label={`${label} slider`}
            className="mono-slider"
          />
        </div>
      )}

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {presets.map((preset) => {
            const active = Math.round(value) === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChange(preset)}
                className={`rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-secondary)] hover:border-[var(--fg-primary)] hover:text-[var(--fg-primary)]"
                }`}
              >
                {preset >= 1_000_000
                  ? `${preset / 1_000_000}M`
                  : `${preset / 1_000}k`}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
