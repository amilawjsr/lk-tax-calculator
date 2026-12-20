"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, TrendingDown, TrendingUp } from "lucide-react";
import { CurrencyInput } from "./CurrencyInput";
import { formatCompactLKR, formatLKR, formatPercent } from "@/lib/formatters";
import {
  SRI_LANKA_INFLATION_PRESETS,
  SRI_LANKA_LIVING_PRESETS,
  projectInflationReality,
} from "@/lib/inflation-engine";
import type { SalaryInput } from "@/lib/tax-engine";

interface InflationWisdomCanvasProps {
  salaryState: SalaryInput;
}

export function InflationWisdomCanvas({
  salaryState,
}: InflationWisdomCanvasProps) {
  const [inflationRatePercent, setInflationRatePercent] = useState<number>(6.1);
  const [monthlyExpenses, setMonthlyExpenses] = useState<number>(195_000);
  const [plannedIncrementPercent, setPlannedIncrementPercent] =
    useState<number>(6);
  const [jobSwitchBumpPercent, setJobSwitchBumpPercent] = useState<number>(30);
  const [years, setYears] = useState<number>(7);
  const [hoverIdxPower, setHoverIdxPower] = useState<number | null>(null);
  const [hoverIdxCost, setHoverIdxCost] = useState<number | null>(null);

  const report = useMemo(
    () =>
      projectInflationReality({
        salaryState,
        monthlyExpenses,
        inflationRatePercent,
        plannedIncrementPercent,
        jobSwitchBumpPercent,
        years,
      }),
    [
      salaryState,
      monthlyExpenses,
      inflationRatePercent,
      plannedIncrementPercent,
      jobSwitchBumpPercent,
      years,
    ]
  );

  // SVG Chart 1: Real Purchasing Power (Today's LKR)
  const w = 640;
  const h = 235;
  const pad = { top: 20, right: 24, bottom: 32, left: 54 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxRealVal = Math.max(
    ...report.points.flatMap((p) => [
      p.growthRealNet,
      p.plannedRealNet,
      p.stagnantRealNet,
      report.currentNetMonthly,
    ]),
    100_000
  );
  const realCeiling = Math.ceil((maxRealVal * 1.15) / 50_000) * 50_000;

  const xPos = (i: number) =>
    pad.left +
    (report.points.length > 1
      ? (i / (report.points.length - 1)) * plotW
      : plotW / 2);
  const yReal = (v: number) =>
    pad.top + plotH - (Math.max(0, v) / realCeiling) * plotH;

  const growthRealPath = report.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yReal(p.growthRealNet).toFixed(1)}`)
    .join(" ");
  const plannedRealPath = report.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yReal(p.plannedRealNet).toFixed(1)}`)
    .join(" ");
  const stagnantRealPath = report.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yReal(p.stagnantRealNet).toFixed(1)}`)
    .join(" ");

  // Shaded inflation erosion zone between Today's Baseline & Stagnant Real Net
  const baselineY = yReal(report.currentNetMonthly);
  const erosionAreaPath = `${stagnantRealPath} L ${xPos(report.points.length - 1).toFixed(1)} ${baselineY.toFixed(1)} L ${xPos(0).toFixed(1)} ${baselineY.toFixed(1)} Z`;

  // SVG Chart 2: Nominal Net vs. Inflating Living Costs
  const maxCostVal = Math.max(
    ...report.points.flatMap((p) => [
      p.inflatedExpensesMonthly,
      p.plannedNominalNet,
      p.stagnantNominalNet,
    ]),
    100_000
  );
  const costCeiling = Math.ceil((maxCostVal * 1.15) / 50_000) * 50_000;
  const yCost = (v: number) =>
    pad.top + plotH - (Math.max(0, v) / costCeiling) * plotH;

  const expensesPath = report.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yCost(p.inflatedExpensesMonthly).toFixed(1)}`)
    .join(" ");
  const plannedNomPath = report.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yCost(p.plannedNominalNet).toFixed(1)}`)
    .join(" ");
  const stagnantNomPath = report.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(i).toFixed(1)} ${yCost(p.stagnantNominalNet).toFixed(1)}`)
    .join(" ");

  const hoveredPowerPoint =
    hoverIdxPower !== null ? report.points[hoverIdxPower] : null;
  const hoveredCostPoint =
    hoverIdxCost !== null ? report.points[hoverIdxCost] : null;

  const VerdictIcon =
    report.verdictStatus === "thriving"
      ? CheckCircle2
      : report.verdictStatus === "financial_strain"
        ? ShieldAlert
        : AlertTriangle;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT CONTROLS */}
      <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
              Sri Lanka Inflation Reality
            </p>
            <h2 className="text-sm font-medium mt-0.5">
              Test your salary against living costs
            </h2>
          </div>

          {/* Inflation Rate Input & CBSL Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Annual Inflation (CCPI)</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.1}
                  value={inflationRatePercent}
                  onChange={(e) =>
                    setInflationRatePercent(
                      Math.min(30, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  aria-label="Annual inflation percentage"
                  className="w-16 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-right font-mono text-xs font-semibold tabular-nums outline-none focus:border-[var(--fg-primary)]"
                />
                <span className="font-mono text-xs text-[var(--fg-muted)]">%</span>
              </div>
            </div>

            <input
              type="range"
              min={2}
              max={18}
              step={0.1}
              value={Math.min(18, inflationRatePercent)}
              onChange={(e) => setInflationRatePercent(Number(e.target.value))}
              aria-label="Annual inflation slider"
              className="mono-slider"
            />

            <div className="grid grid-cols-2 gap-1.5">
              {SRI_LANKA_INFLATION_PRESETS.map((p) => {
                const active = Math.abs(inflationRatePercent - p.rate) < 0.05;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setInflationRatePercent(p.rate)}
                    title={p.note}
                    className={`rounded-md border px-2 py-1.5 text-left font-mono text-[10px] transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-subtle)] text-[var(--fg-secondary)] hover:border-[var(--fg-primary)]"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Monthly Living Expenses */}
          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <CurrencyInput
              label="Monthly Living Expenses"
              sublabel="Rent, groceries, utilities, transport, family & loans"
              value={monthlyExpenses}
              onChange={setMonthlyExpenses}
              min={50_000}
              max={1_000_000}
              step={5_000}
              showSlider
            />
            <div className="grid grid-cols-2 gap-1.5">
              {SRI_LANKA_LIVING_PRESETS.map((preset) => {
                const active = monthlyExpenses === preset.amount;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setMonthlyExpenses(preset.amount)}
                    className={`rounded-md border p-2 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-subtle)] hover:border-[var(--fg-primary)]"
                    }`}
                  >
                    <p className="text-[11px] font-medium leading-tight">
                      {preset.label}
                    </p>
                    <p className="font-mono text-[10px] opacity-75 tabular-nums mt-0.5">
                      {formatCompactLKR(preset.amount)}/mo
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Increment & Horizon */}
          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Expected Annual Increment</span>
                <span className="font-mono font-semibold tabular-nums">
                  {plannedIncrementPercent}% / yr
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={plannedIncrementPercent}
                onChange={(e) =>
                  setPlannedIncrementPercent(Number(e.target.value))
                }
                aria-label="Planned annual increment"
                className="mono-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Job Switch Scenario (Yr 3)</span>
                <span className="font-mono font-semibold tabular-nums">
                  +{jobSwitchBumpPercent}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={60}
                step={5}
                value={jobSwitchBumpPercent}
                onChange={(e) =>
                  setJobSwitchBumpPercent(Number(e.target.value))
                }
                aria-label="Job switch bump"
                className="mono-slider"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium">Horizon</span>
              <div className="flex gap-1">
                {[5, 7, 10].map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYears(y)}
                    className={`rounded border px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                      years === y
                        ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-subtle)] text-[var(--fg-secondary)]"
                    }`}
                  >
                    {y}Y
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* RIGHT VISUAL CANVAS */}
      <div className="lg:col-span-8 space-y-5">
        {/* Financial Wisdom Verdict Card */}
        <section className="rounded-xl border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-5 md:p-6 text-[var(--bg-surface)]">
          <div className="flex items-start gap-3">
            <VerdictIcon className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={1.75} />
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] opacity-75">
                Salary Viability Verdict · Sri Lanka ({inflationRatePercent.toFixed(1)}% Inflation)
              </p>
              <h2 className="text-lg font-semibold tracking-tight">
                {report.verdictHeadline}
              </h2>
              <p className="text-xs opacity-85 leading-relaxed max-w-2xl">
                {report.verdictSummary}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[var(--bg-surface)]/20 pt-4 font-mono tabular-nums">
            <div>
              <span className="block text-[10px] uppercase opacity-70">
                Monthly Surplus
              </span>
              <span className="text-sm font-semibold">
                {report.currentMonthlySurplus >= 0 ? "+" : ""}
                {formatLKR(report.currentMonthlySurplus)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase opacity-70">
                Savings Rate
              </span>
              <span className="text-sm font-semibold">
                {formatPercent(report.currentSavingsRate)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase opacity-70">
                Break-Even Raise
              </span>
              <span className="text-sm font-semibold">
                +{report.breakEvenGrossRaisePercent.toFixed(1)}% / yr
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase opacity-70">
                0% Raise Deficit
              </span>
              <span className="text-sm font-semibold">
                {report.stagnantDeficitYear
                  ? `Year ${report.stagnantDeficitYear}`
                  : `Safe (${years}Y)`}
              </span>
            </div>
          </div>
        </section>

        {/* GRAPH 1: REAL PURCHASING POWER EROSION vs GROWTH */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                Purchasing Power Projection (Today&apos;s Rupees)
              </p>
              <h3 className="text-base font-medium tracking-tight mt-0.5">
                Real Value of Your Net Salary After Inflation & APIT
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--fg-secondary)]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-[var(--fg-primary)]" />
                Job Switch
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-[var(--fg-secondary)]" />
                +{plannedIncrementPercent}%/yr
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-t border-dashed border-[var(--fg-muted)]" />
                0% Stagnant
              </span>
            </div>
          </div>

          {/* Interactive Readout Bar */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs font-mono tabular-nums">
            {hoveredPowerPoint ? (
              <>
                <strong className="text-[var(--fg-primary)]">
                  {hoveredPowerPoint.label} (in Today&apos;s LKR)
                </strong>
                <span className="text-[var(--fg-secondary)]">
                  Switch:{" "}
                  <strong className="text-[var(--fg-primary)]">
                    {formatLKR(hoveredPowerPoint.growthRealNet)}
                  </strong>{" "}
                  · +{plannedIncrementPercent}%:{" "}
                  <strong className="text-[var(--fg-primary)]">
                    {formatLKR(hoveredPowerPoint.plannedRealNet)}
                  </strong>{" "}
                  · 0%:{" "}
                  <strong className="text-[var(--fg-primary)]">
                    {formatLKR(hoveredPowerPoint.stagnantRealNet)}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-[var(--fg-secondary)]">
                  <TrendingDown className="h-3.5 w-3.5" />
                  Shaded zone = real purchasing power lost if salary stays flat
                </span>
                <span className="text-[var(--fg-muted)]">
                  Hover graph to inspect each year
                </span>
              </>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-auto select-none"
              onMouseLeave={() => setHoverIdxPower(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * w;
                const ratio = Math.min(1, Math.max(0, (relX - pad.left) / plotW));
                setHoverIdxPower(Math.round(ratio * (report.points.length - 1)));
              }}
            >
              <defs>
                <pattern
                  id="inflationHatch"
                  width="6"
                  height="6"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="6"
                    stroke="var(--fg-muted)"
                    strokeWidth="1"
                    strokeOpacity="0.28"
                  />
                </pattern>
              </defs>

              {/* Y Grid */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const val = realCeiling * t;
                const y = yReal(val);
                return (
                  <g key={t}>
                    <line
                      x1={pad.left}
                      x2={w - pad.right}
                      y1={y}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeWidth={1}
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-[var(--fg-muted)] font-mono text-[10px]"
                    >
                      {formatCompactLKR(val)}
                    </text>
                  </g>
                );
              })}

              {/* X Axis Labels */}
              {report.points.map((p, i) => (
                <text
                  key={p.year}
                  x={xPos(i)}
                  y={h - 10}
                  textAnchor="middle"
                  className="fill-[var(--fg-muted)] font-mono text-[10px]"
                >
                  {p.label}
                </text>
              ))}

              {/* Today's Purchasing Power Baseline */}
              <line
                x1={pad.left}
                x2={w - pad.right}
                y1={baselineY}
                y2={baselineY}
                stroke="var(--border-strong)"
                strokeWidth={1}
                strokeDasharray="2 3"
              />

              {/* Hatched Erosion Gap */}
              <path d={erosionAreaPath} fill="url(#inflationHatch)" />

              {/* Curves */}
              <path
                d={stagnantRealPath}
                fill="none"
                stroke="var(--fg-muted)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
              <path
                d={plannedRealPath}
                fill="none"
                stroke="var(--fg-secondary)"
                strokeWidth={2}
              />
              <path
                d={growthRealPath}
                fill="none"
                stroke="var(--fg-primary)"
                strokeWidth={2.5}
              />

              {/* Hover Crosshair */}
              {hoveredPowerPoint && hoverIdxPower !== null && (
                <g>
                  <line
                    x1={xPos(hoverIdxPower)}
                    x2={xPos(hoverIdxPower)}
                    y1={pad.top}
                    y2={pad.top + plotH}
                    stroke="var(--fg-primary)"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={xPos(hoverIdxPower)}
                    cy={yReal(hoveredPowerPoint.growthRealNet)}
                    r={4}
                    fill="var(--fg-primary)"
                  />
                  <circle
                    cx={xPos(hoverIdxPower)}
                    cy={yReal(hoveredPowerPoint.plannedRealNet)}
                    r={3.5}
                    fill="var(--bg-surface)"
                    stroke="var(--fg-secondary)"
                    strokeWidth={2}
                  />
                  <circle
                    cx={xPos(hoverIdxPower)}
                    cy={yReal(hoveredPowerPoint.stagnantRealNet)}
                    r={3.5}
                    fill="var(--bg-surface)"
                    stroke="var(--fg-muted)"
                    strokeWidth={1.75}
                  />
                </g>
              )}
            </svg>
          </div>
        </section>

        {/* GRAPH 2: NET INCOME VS INFLATING LIVING EXPENSES */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                Financial Stress & Crossover Forecast
              </p>
              <h3 className="text-base font-medium tracking-tight mt-0.5">
                Net Take-Home vs. Inflating Monthly Living Costs
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--fg-secondary)]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-[var(--fg-primary)]" />
                Net (+{plannedIncrementPercent}%/yr)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-t-2 border-dotted border-[var(--fg-primary)]" />
                Living Costs
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-t border-dashed border-[var(--fg-muted)]" />
                Flat Net (0%)
              </span>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs font-mono tabular-nums">
            {hoveredCostPoint ? (
              <>
                <strong className="text-[var(--fg-primary)]">
                  {hoveredCostPoint.label} Nominal Cashflow
                </strong>
                <span className="text-[var(--fg-secondary)]">
                  Costs:{" "}
                  <strong className="text-[var(--fg-primary)]">
                    {formatLKR(hoveredCostPoint.inflatedExpensesMonthly)}
                  </strong>{" "}
                  · Planned Net:{" "}
                  <strong className="text-[var(--fg-primary)]">
                    {formatLKR(hoveredCostPoint.plannedNominalNet)}
                  </strong>{" "}
                  · Surplus:{" "}
                  <strong className="text-[var(--fg-primary)]">
                    {hoveredCostPoint.plannedSurplusNominal >= 0 ? "+" : ""}
                    {formatLKR(hoveredCostPoint.plannedSurplusNominal)}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-[var(--fg-secondary)]">
                  <TrendingUp className="h-3.5 w-3.5" />
                  {report.stagnantDeficitYear
                    ? `Alert: Living costs overtake a stagnant salary in Year ${report.stagnantDeficitYear}`
                    : `Your current salary stays above projected living costs across ${years} years`}
                </span>
                <span className="text-[var(--fg-muted)]">
                  Hover to inspect yearly surplus
                </span>
              </>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-auto select-none"
              onMouseLeave={() => setHoverIdxCost(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * w;
                const ratio = Math.min(1, Math.max(0, (relX - pad.left) / plotW));
                setHoverIdxCost(Math.round(ratio * (report.points.length - 1)));
              }}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const val = costCeiling * t;
                const y = yCost(val);
                return (
                  <g key={t}>
                    <line
                      x1={pad.left}
                      x2={w - pad.right}
                      y1={y}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeWidth={1}
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-[var(--fg-muted)] font-mono text-[10px]"
                    >
                      {formatCompactLKR(val)}
                    </text>
                  </g>
                );
              })}

              {report.points.map((p, i) => (
                <text
                  key={p.year}
                  x={xPos(i)}
                  y={h - 10}
                  textAnchor="middle"
                  className="fill-[var(--fg-muted)] font-mono text-[10px]"
                >
                  {p.label}
                </text>
              ))}

              {/* Stagnant flat net line */}
              <path
                d={stagnantNomPath}
                fill="none"
                stroke="var(--fg-muted)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />

              {/* Planned net line */}
              <path
                d={plannedNomPath}
                fill="none"
                stroke="var(--fg-primary)"
                strokeWidth={2.25}
              />

              {/* Inflating living expenses line */}
              <path
                d={expensesPath}
                fill="none"
                stroke="var(--fg-primary)"
                strokeWidth={2}
                strokeDasharray="2 4"
              />

              {/* Deficit crossover marker if stagnant salary crosses into deficit */}
              {report.stagnantDeficitYear && (
                <g>
                  <circle
                    cx={xPos(report.stagnantDeficitYear - 1)}
                    cy={yCost(
                      report.points[report.stagnantDeficitYear - 1]
                        .inflatedExpensesMonthly
                    )}
                    r={5}
                    fill="var(--bg-surface)"
                    stroke="var(--fg-primary)"
                    strokeWidth={2.5}
                  />
                </g>
              )}

              {hoveredCostPoint && hoverIdxCost !== null && (
                <g>
                  <line
                    x1={xPos(hoverIdxCost)}
                    x2={xPos(hoverIdxCost)}
                    y1={pad.top}
                    y2={pad.top + plotH}
                    stroke="var(--fg-muted)"
                    strokeWidth={1}
                  />
                  <circle
                    cx={xPos(hoverIdxCost)}
                    cy={yCost(hoveredCostPoint.plannedNominalNet)}
                    r={3.5}
                    fill="var(--fg-primary)"
                  />
                  <circle
                    cx={xPos(hoverIdxCost)}
                    cy={yCost(hoveredCostPoint.inflatedExpensesMonthly)}
                    r={3.5}
                    fill="var(--bg-surface)"
                    stroke="var(--fg-primary)"
                    strokeWidth={2}
                  />
                </g>
              )}
            </svg>
          </div>
        </section>

        {/* ACTIONABLE FINANCIAL WISDOM CARDS */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {report.wisdom.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="text-xs font-semibold text-[var(--fg-primary)]">
                  {item.title}
                </h4>
                <span className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                  {item.metric}
                </span>
              </div>
              <p className="text-xs text-[var(--fg-secondary)] leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
