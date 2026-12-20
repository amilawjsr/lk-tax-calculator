"use client";

import React, { useMemo, useState } from "react";
import { formatCompactLKR, formatLKR, formatPercent } from "@/lib/formatters";
import {
  calculateSalary,
  projectCareerGrowth,
  type SalaryInput,
} from "@/lib/tax-engine";

interface CareerProjectorProps {
  salaryState: SalaryInput;
}

export function CareerProjector({ salaryState }: CareerProjectorProps) {
  const baseline = useMemo(() => calculateSalary(salaryState), [salaryState]);

  const [years, setYears] = useState<number>(5);
  const [annualIncrementPercent, setAnnualIncrementPercent] =
    useState<number>(10);
  const [includeJobSwitch, setIncludeJobSwitch] = useState<boolean>(true);
  const [jobSwitchYear, setJobSwitchYear] = useState<number>(3);
  const [jobSwitchBumpPercent, setJobSwitchBumpPercent] = useState<number>(30);
  const [epfAnnualReturnPercent, setEpfAnnualReturnPercent] =
    useState<number>(10);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const epfEligibleRatio = useMemo(() => {
    if (baseline.taxableMonthly <= 0) return 1;
    return Math.min(
      1,
      Math.max(
        0,
        (salaryState.basicSalary + salaryState.fixedAllowances) /
          baseline.taxableMonthly
      )
    );
  }, [baseline.taxableMonthly, salaryState.basicSalary, salaryState.fixedAllowances]);

  const projection = useMemo(
    () =>
      projectCareerGrowth({
        startingGrossMonthly: baseline.grossMonthly,
        epfEligibleRatio,
        annualIncrementPercent,
        jobSwitchYear: includeJobSwitch
          ? Math.min(years, Math.max(2, jobSwitchYear))
          : null,
        jobSwitchBumpPercent,
        epfAnnualReturnPercent,
        years,
        includeEpfEtf: salaryState.includeEpfEtf,
        regimeId: salaryState.regimeId,
      }),
    [
      baseline.grossMonthly,
      epfEligibleRatio,
      annualIncrementPercent,
      includeJobSwitch,
      jobSwitchYear,
      jobSwitchBumpPercent,
      epfAnnualReturnPercent,
      years,
      salaryState.includeEpfEtf,
      salaryState.regimeId,
    ]
  );

  const finalYear = projection[projection.length - 1];
  const maxMonthlyGross = Math.max(
    ...projection.map((p) => p.grossMonthly),
    1
  );

  const activeRow =
    hoveredYear !== null
      ? projection.find((p) => p.year === hoveredYear) ?? finalYear
      : finalYear;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT CONTROLS */}
      <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
              Career Trajectory Parameters
            </p>
            <p className="mt-1 text-xs text-[var(--fg-secondary)]">
              Starting from{" "}
              <strong className="font-mono text-[var(--fg-primary)]">
                {formatLKR(baseline.grossMonthly)}/mo
              </strong>
            </p>
          </div>

          {/* Projection Horizon */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium">Projection Horizon</span>
              <span className="font-mono font-semibold tabular-nums">
                {years} Years
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[3, 5, 7, 10].map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYears(y)}
                  className={`rounded-md border py-1.5 font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                    years === y
                      ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                      : "border-[var(--border-subtle)] text-[var(--fg-secondary)] hover:border-[var(--fg-primary)]"
                  }`}
                >
                  {y}Y
                </button>
              ))}
            </div>
          </div>

          {/* Annual Increment */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium">Annual Increment</span>
              <span className="font-mono font-semibold tabular-nums">
                {annualIncrementPercent}% / yr
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={1}
              value={annualIncrementPercent}
              onChange={(e) => setAnnualIncrementPercent(Number(e.target.value))}
              aria-label="Annual increment percentage"
              className="mono-slider"
            />
          </div>

          {/* Planned Job Switch */}
          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <p className="text-xs font-medium">Model a Job Switch</p>
                <p className="text-[11px] text-[var(--fg-muted)]">
                  Simulate a mid-career salary jump
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeJobSwitch}
                onClick={() => setIncludeJobSwitch((v) => !v)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  includeJobSwitch
                    ? "border-[var(--fg-primary)] bg-[var(--fg-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-subtle)]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                    includeJobSwitch
                      ? "translate-x-4 bg-[var(--bg-surface)]"
                      : "translate-x-0.5 bg-[var(--fg-muted)]"
                  }`}
                />
              </button>
            </label>

            {includeJobSwitch && (
              <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span>Switch in Year</span>
                    <span className="font-mono font-semibold tabular-nums">
                      Year {Math.min(years, Math.max(2, jobSwitchYear))}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={Math.max(2, years)}
                    step={1}
                    value={Math.min(years, Math.max(2, jobSwitchYear))}
                    onChange={(e) => setJobSwitchYear(Number(e.target.value))}
                    aria-label="Job switch year"
                    className="mono-slider"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span>Job Switch Bump</span>
                    <span className="font-mono font-semibold tabular-nums">
                      +{jobSwitchBumpPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={75}
                    step={5}
                    value={jobSwitchBumpPercent}
                    onChange={(e) =>
                      setJobSwitchBumpPercent(Number(e.target.value))
                    }
                    aria-label="Job switch bump percentage"
                    className="mono-slider"
                  />
                </div>
              </div>
            )}
          </div>

          {/* EPF/ETF Dividend Rate */}
          {salaryState.includeEpfEtf && (
            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium">EPF/ETF Compounding Return</span>
                <span className="font-mono font-semibold tabular-nums">
                  {epfAnnualReturnPercent}% / yr
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={14}
                step={0.5}
                value={epfAnnualReturnPercent}
                onChange={(e) =>
                  setEpfAnnualReturnPercent(Number(e.target.value))
                }
                aria-label="EPF compounding return percentage"
                className="mono-slider"
              />
              <p className="text-[11px] text-[var(--fg-muted)]">
                Sri Lanka EPF dividend historically averages ~9%–11% annually.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT TRAJECTORY CANVAS */}
      <div className="lg:col-span-8 space-y-5">
        {/* Horizon Summary KPIs */}
        {finalYear && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-4 text-[var(--bg-surface)]">
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] opacity-70">
                Year {years} Monthly Net
              </p>
              <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
                {formatLKR(finalYear.netMonthly)}
              </p>
              <p className="mt-1.5 font-mono text-[11px] opacity-75 tabular-nums">
                Gross {formatCompactLKR(finalYear.grossMonthly)}/mo
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
                {years}Y Cumulative Net
              </p>
              <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
                LKR {formatCompactLKR(finalYear.cumulativeNet)}
              </p>
              <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
                Total cash take-home
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
                {years}Y Cumulative Tax
              </p>
              <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
                LKR {formatCompactLKR(finalYear.cumulativeTax)}
              </p>
              <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
                Yr {years} Eff. {formatPercent(finalYear.effectiveTaxRate)}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
                EPF + ETF Corpus
              </p>
              <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
                LKR {formatCompactLKR(finalYear.cumulativeRetirementCorpus)}
              </p>
              <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
                Compounded @ {epfAnnualReturnPercent}%
              </p>
            </div>
          </div>
        )}

        {/* Visual Career Trajectory Bar Canvas */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                Career Growth Canvas
              </p>
              <h2 className="text-base font-medium tracking-tight mt-0.5">
                Monthly Gross, Net & APIT Trajectory
              </h2>
            </div>
            {activeRow && (
              <div className="font-mono text-xs text-[var(--fg-secondary)] tabular-nums">
                <strong className="text-[var(--fg-primary)]">{activeRow.label}</strong>:{" "}
                Net {formatLKR(activeRow.netMonthly)} · APIT{" "}
                {formatLKR(activeRow.apitMonthly)}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3">
            {projection.map((row) => {
              const netW = (row.netMonthly / maxMonthlyGross) * 100;
              const taxW = (row.apitMonthly / maxMonthlyGross) * 100;
              const restW = Math.max(
                0,
                ((row.grossMonthly - row.netMonthly - row.apitMonthly) /
                  maxMonthlyGross) *
                  100
              );
              const isHovered = hoveredYear === row.year;
              return (
                <div
                  key={row.year}
                  onMouseEnter={() => setHoveredYear(row.year)}
                  onMouseLeave={() => setHoveredYear(null)}
                  className={`rounded-lg border p-2.5 transition-colors ${
                    isHovered
                      ? "border-[var(--fg-primary)] bg-[var(--bg-subtle)]/60"
                      : "border-[var(--border-subtle)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--fg-primary)]">
                        {row.label}
                      </span>
                      {row.isJobSwitch && (
                        <span className="rounded border border-[var(--fg-primary)] px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                          Job Switch +{jobSwitchBumpPercent}%
                        </span>
                      )}
                    </div>
                    <span className="text-[var(--fg-secondary)]">
                      Net{" "}
                      <strong className="text-[var(--fg-primary)]">
                        {formatLKR(row.netMonthly)}
                      </strong>{" "}
                      <span className="text-[var(--fg-muted)]">
                        / Gross {formatLKR(row.grossMonthly)}
                      </span>
                    </span>
                  </div>

                  <div className="flex h-5 w-full overflow-hidden rounded bg-[var(--bg-subtle)]">
                    <div
                      style={{ width: `${netW}%` }}
                      className="bg-[var(--fg-primary)] transition-all duration-200"
                    />
                    <div
                      style={{
                        width: `${taxW}%`,
                        backgroundImage:
                          "repeating-linear-gradient(-45deg, transparent, transparent 3px, rgba(255,255,255,0.18) 3px, rgba(255,255,255,0.18) 6px)",
                      }}
                      className="bg-[var(--fg-secondary)] transition-all duration-200"
                    />
                    <div
                      style={{ width: `${restW}%` }}
                      className="bg-[var(--fg-muted)] transition-all duration-200"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Detailed Annual Ledger */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)] mb-3">
            Annualized Projection Ledger
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[11px] text-[var(--fg-muted)] uppercase">
                  <th className="py-2 pr-3 font-medium">Year</th>
                  <th className="py-2 px-2 text-right font-medium">Gross/mo</th>
                  <th className="py-2 px-2 text-right font-medium">Net/mo</th>
                  <th className="py-2 px-2 text-right font-medium">APIT/mo</th>
                  <th className="py-2 px-2 text-right font-medium">Eff. Tax</th>
                  <th className="py-2 pl-2 text-right font-medium">EPF+ETF Corpus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {projection.map((row) => (
                  <tr
                    key={row.year}
                    className={row.isJobSwitch ? "bg-[var(--bg-subtle)]/60" : ""}
                  >
                    <td className="py-2.5 pr-3 font-medium">
                      {row.label}
                      {row.isJobSwitch && " *"}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {formatLKR(row.grossMonthly)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold">
                      {formatLKR(row.netMonthly)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[var(--fg-secondary)]">
                      {formatLKR(row.apitMonthly)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[var(--fg-secondary)]">
                      {formatPercent(row.effectiveTaxRate)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      {formatLKR(row.cumulativeRetirementCorpus)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
