"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, TrendingUp } from "lucide-react";
import { CurrencyInput } from "./CurrencyInput";
import { formatLKR, formatPercent } from "@/lib/formatters";
import {
  calculateSalary,
  simulateIncrement,
  solveGrossFromNet,
  type SalaryInput,
} from "@/lib/tax-engine";

interface IncrementSimulatorProps {
  salaryState: SalaryInput;
  period: "monthly" | "annual";
}

type RaiseMode = "percent" | "new_gross" | "target_net_gain";

export function IncrementSimulator({
  salaryState,
  period,
}: IncrementSimulatorProps) {
  const mult = period === "annual" ? 12 : 1;

  const currentBreakdown = useMemo(
    () => calculateSalary(salaryState),
    [salaryState]
  );

  const [raiseMode, setRaiseMode] = useState<RaiseMode>("percent");
  const [raisePercent, setRaisePercent] = useState<number>(25);
  const [newGrossOffer, setNewGrossOffer] = useState<number>(
    Math.round(currentBreakdown.grossMonthly * 1.25)
  );
  const [desiredNetGainMonthly, setDesiredNetGainMonthly] =
    useState<number>(100_000);

  const epfEligibleRatio = useMemo(() => {
    if (currentBreakdown.taxableMonthly <= 0) return 1;
    return Math.min(
      1,
      Math.max(
        0,
        (salaryState.basicSalary + salaryState.fixedAllowances) /
          currentBreakdown.taxableMonthly
      )
    );
  }, [currentBreakdown.taxableMonthly, salaryState.basicSalary, salaryState.fixedAllowances]);

  const proposedBreakdown = useMemo(() => {
    if (raiseMode === "target_net_gain") {
      const targetNet = currentBreakdown.netMonthly + desiredNetGainMonthly;
      return solveGrossFromNet({
        targetNetMonthly: targetNet,
        epfEligibleRatio,
        exemptReimbursements: salaryState.exemptReimbursements,
        otherDeductions: salaryState.otherDeductions,
        includeEpfEtf: salaryState.includeEpfEtf,
        employeeEpfRate: salaryState.employeeEpfRate,
        employerEpfRate: salaryState.employerEpfRate,
        employerEtfRate: salaryState.employerEtfRate,
        regimeId: salaryState.regimeId,
      }).breakdown;
    }

    const targetGross =
      raiseMode === "percent"
        ? currentBreakdown.grossMonthly * (1 + raisePercent / 100)
        : newGrossOffer;

    const taxablePortion = Math.max(
      0,
      targetGross - salaryState.exemptReimbursements
    );

    return calculateSalary({
      ...salaryState,
      basicSalary: Math.round(taxablePortion * epfEligibleRatio),
      fixedAllowances: 0,
      variableAllowances: Math.round(taxablePortion * (1 - epfEligibleRatio)),
    });
  }, [
    raiseMode,
    raisePercent,
    newGrossOffer,
    desiredNetGainMonthly,
    currentBreakdown,
    epfEligibleRatio,
    salaryState,
  ]);

  const sim = useMemo(
    () => simulateIncrement(currentBreakdown, proposedBreakdown),
    [currentBreakdown, proposedBreakdown]
  );

  const isPositive = sim.grossDeltaMonthly > 0;
  const maxGrossBar = Math.max(
    currentBreakdown.grossMonthly,
    proposedBreakdown.grossMonthly,
    1
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT CONTROLS */}
      <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
              Current Baseline
            </p>
            <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
              <span className="text-xs text-[var(--fg-secondary)]">Gross / mo</span>
              <span className="text-sm font-semibold">
                {formatLKR(currentBreakdown.grossMonthly)}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
              <span className="text-xs text-[var(--fg-secondary)]">Net / mo</span>
              <span className="text-sm font-semibold">
                {formatLKR(currentBreakdown.netMonthly)}
              </span>
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <span className="block text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              Simulate Offer By
            </span>
            <div className="grid grid-cols-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 text-[11px]">
              {(
                [
                  { id: "percent", label: "% Raise" },
                  { id: "new_gross", label: "New Offer" },
                  { id: "target_net_gain", label: "+Net Goal" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRaiseMode(m.id)}
                  className={`rounded-md py-1.5 font-medium transition-colors cursor-pointer ${
                    raiseMode === m.id
                      ? "bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                      : "text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {raiseMode === "percent" && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <label className="text-xs font-medium">Gross Increment %</label>
                <span className="font-mono text-lg font-semibold tabular-nums">
                  +{raisePercent}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={1}
                value={raisePercent}
                onChange={(e) => setRaisePercent(Number(e.target.value))}
                aria-label="Gross increment percentage"
                className="mono-slider"
              />
              <div className="flex flex-wrap gap-1.5">
                {[10, 15, 25, 40, 50, 75].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setRaisePercent(pct)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                      raisePercent === pct
                        ? "border-[var(--fg-primary)] bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-subtle)] text-[var(--fg-secondary)] hover:border-[var(--fg-primary)]"
                    }`}
                  >
                    +{pct}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {raiseMode === "new_gross" && (
            <CurrencyInput
              label="New Monthly Gross Offer"
              sublabel="Compare against your current baseline"
              value={newGrossOffer}
              onChange={setNewGrossOffer}
              min={100_000}
              max={2_000_000}
              step={10_000}
              showSlider
              presets={[300_000, 500_000, 750_000, 1_000_000, 1_500_000]}
            />
          )}

          {raiseMode === "target_net_gain" && (
            <div className="space-y-3">
              <CurrencyInput
                label="Desired Extra Monthly Net"
                sublabel="How much more take-home cash you want per month"
                value={desiredNetGainMonthly}
                onChange={setDesiredNetGainMonthly}
                min={10_000}
                max={500_000}
                step={5_000}
                showSlider
                presets={[50_000, 100_000, 150_000, 250_000]}
              />
              <div className="rounded-lg border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-3.5 text-[var(--bg-surface)]">
                <p className="font-mono text-[10px] uppercase tracking-wider opacity-75">
                  Offer You Must Negotiate
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                  {formatLKR(proposedBreakdown.grossMonthly)}/mo
                </p>
                <p className="mt-0.5 font-mono text-[11px] opacity-80 tabular-nums">
                  +{formatLKR(sim.grossDeltaMonthly)} gross (+
                  {formatPercent(sim.grossDeltaPercent)})
                </p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT COMPARISON CANVAS */}
      <div className="lg:col-span-8 space-y-5">
        {/* Hero Delta Telemetry */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-4 text-[var(--bg-surface)]">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] opacity-70">
              Net Cash Gain ({period})
            </p>
            <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
              {sim.netDeltaMonthly >= 0 ? "+" : ""}
              {formatLKR(sim.netDeltaMonthly * mult)}
            </p>
            <p className="mt-1.5 font-mono text-[11px] opacity-75 tabular-nums">
              {sim.netDeltaPercent >= 0 ? "+" : ""}
              {formatPercent(sim.netDeltaPercent)} take-home
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              Gross Jump ({period})
            </p>
            <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
              {sim.grossDeltaMonthly >= 0 ? "+" : ""}
              {formatLKR(sim.grossDeltaMonthly * mult)}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
              {sim.grossDeltaPercent >= 0 ? "+" : ""}
              {formatPercent(sim.grossDeltaPercent)} gross
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              Tax Bite on Raise
            </p>
            <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
              {sim.apitDeltaMonthly >= 0 ? "+" : ""}
              {formatLKR(sim.apitDeltaMonthly * mult)}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
              {isPositive
                ? `${formatPercent(sim.incrementalTaxRate)} of raise taxed`
                : "Tax reduced"}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              Raise Keep Rate
            </p>
            <p className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
              {isPositive ? formatPercent(sim.incrementalKeepRate) : "—"}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
              {sim.bracketJumped
                ? `Bracket → ${formatPercent(proposedBreakdown.marginalTaxRate, 0)}`
                : `Same ${formatPercent(proposedBreakdown.marginalTaxRate, 0)} bracket`}
            </p>
          </div>
        </div>

        {/* Visual Split of the Increment Itself */}
        {isPositive && (
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
                  Marginal Reality Check
                </p>
                <h2 className="text-base font-medium tracking-tight mt-0.5">
                  Where every rupee of your {formatLKR(sim.grossDeltaMonthly * mult)} raise goes
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[11px] tabular-nums">
                <TrendingUp className="h-3 w-3" />
                Keep {formatPercent(sim.incrementalKeepRate)} in pocket
              </span>
            </div>

            <div className="flex h-10 w-full overflow-hidden rounded-lg border border-[var(--border-strong)]">
              <div
                style={{ width: `${Math.max(0, sim.incrementalKeepRate * 100)}%` }}
                className="flex items-center justify-center bg-[var(--fg-primary)] text-[var(--bg-surface)] font-mono text-[11px] font-medium tabular-nums"
              >
                {sim.incrementalKeepRate >= 0.12 &&
                  `Net ${formatPercent(sim.incrementalKeepRate, 0)}`}
              </div>
              <div
                style={{
                  width: `${Math.max(0, sim.incrementalTaxRate * 100)}%`,
                  backgroundImage:
                    "repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(255,255,255,0.16) 4px, rgba(255,255,255,0.16) 8px)",
                }}
                className="flex items-center justify-center bg-[var(--fg-secondary)] text-[var(--bg-surface)] font-mono text-[11px] font-medium tabular-nums border-l border-[var(--bg-surface)]/30"
              >
                {sim.incrementalTaxRate >= 0.12 &&
                  `APIT ${formatPercent(sim.incrementalTaxRate, 0)}`}
              </div>
              {sim.employeeEpfDeltaMonthly > 0 && (
                <div
                  style={{
                    width: `${Math.max(
                      0,
                      (sim.employeeEpfDeltaMonthly / sim.grossDeltaMonthly) * 100
                    )}%`,
                  }}
                  className="flex items-center justify-center bg-[var(--fg-muted)] text-[var(--bg-surface)] font-mono text-[11px] font-medium tabular-nums border-l border-[var(--bg-surface)]/30"
                >
                  {sim.employeeEpfDeltaMonthly / sim.grossDeltaMonthly >= 0.08 &&
                    "EPF"}
                </div>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
              <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                <span className="text-[11px] text-[var(--fg-muted)]">You Keep (Net)</span>
                <p className="mt-1 font-semibold">
                  +{formatLKR(sim.netDeltaMonthly * mult)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                <span className="text-[11px] text-[var(--fg-muted)]">IRD Takes (APIT)</span>
                <p className="mt-1 font-semibold">
                  +{formatLKR(sim.apitDeltaMonthly * mult)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] p-2.5">
                <span className="text-[11px] text-[var(--fg-muted)]">
                  Extra Retirement (EPF+ETF)
                </span>
                <p className="mt-1 font-semibold">
                  +{formatLKR(sim.retirementDeltaMonthly * mult)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Visual Side-by-Side Bar Comparison + Ledger */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6 space-y-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
              Before vs. After Offer Canvas
            </p>
            <h2 className="text-base font-medium tracking-tight mt-0.5">
              Side-by-side compensation comparison ({period})
            </h2>
          </div>

          {/* Proportional Visual Bars */}
          <div className="space-y-3">
            {[
              { label: "Current", b: currentBreakdown },
              { label: "New Offer", b: proposedBreakdown },
            ].map(({ label, b }) => {
              const netW = (b.netMonthly / maxGrossBar) * 100;
              const taxW = (b.apitMonthly / maxGrossBar) * 100;
              const epfW = (b.employeeEpfMonthly / maxGrossBar) * 100;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-medium text-[var(--fg-primary)]">{label}</span>
                    <span className="text-[var(--fg-secondary)]">
                      Net <strong className="text-[var(--fg-primary)]">{formatLKR(b.netMonthly * mult)}</strong>{" "}
                      / Gross {formatLKR(b.grossMonthly * mult)}
                    </span>
                  </div>
                  <div className="flex h-7 w-full overflow-hidden rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                    <div
                      style={{ width: `${netW}%` }}
                      className="bg-[var(--fg-primary)] transition-all duration-200"
                      title={`Net: ${formatLKR(b.netMonthly * mult)}`}
                    />
                    <div
                      style={{
                        width: `${taxW}%`,
                        backgroundImage:
                          "repeating-linear-gradient(-45deg, transparent, transparent 3px, rgba(255,255,255,0.18) 3px, rgba(255,255,255,0.18) 6px)",
                      }}
                      className="bg-[var(--fg-secondary)] transition-all duration-200"
                      title={`APIT: ${formatLKR(b.apitMonthly * mult)}`}
                    />
                    <div
                      style={{ width: `${epfW}%` }}
                      className="bg-[var(--fg-muted)] transition-all duration-200"
                      title={`Employee EPF: ${formatLKR(b.employeeEpfMonthly * mult)}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Clean Comparison Table */}
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[11px] text-[var(--fg-muted)] uppercase">
                  <th className="py-2 pr-3 font-medium">Component</th>
                  <th className="py-2 px-3 text-right font-medium">Current</th>
                  <th className="py-2 px-3 text-right font-medium">New Offer</th>
                  <th className="py-2 pl-3 text-right font-medium">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {[
                  {
                    name: "Gross Salary",
                    cur: currentBreakdown.grossMonthly * mult,
                    prop: proposedBreakdown.grossMonthly * mult,
                  },
                  {
                    name: "APIT Income Tax",
                    cur: currentBreakdown.apitMonthly * mult,
                    prop: proposedBreakdown.apitMonthly * mult,
                  },
                  {
                    name: "Employee EPF (8%)",
                    cur: currentBreakdown.employeeEpfMonthly * mult,
                    prop: proposedBreakdown.employeeEpfMonthly * mult,
                  },
                  {
                    name: "Net Take-Home",
                    cur: currentBreakdown.netMonthly * mult,
                    prop: proposedBreakdown.netMonthly * mult,
                    highlight: true,
                  },
                  {
                    name: "Employer EPF + ETF (15%)",
                    cur: currentBreakdown.totalEmployerContributionsMonthly * mult,
                    prop: proposedBreakdown.totalEmployerContributionsMonthly * mult,
                  },
                  {
                    name: "Total Cost to Company",
                    cur: currentBreakdown.totalCtcMonthly * mult,
                    prop: proposedBreakdown.totalCtcMonthly * mult,
                  },
                ].map((row) => {
                  const delta = row.prop - row.cur;
                  return (
                    <tr
                      key={row.name}
                      className={row.highlight ? "bg-[var(--bg-subtle)]/70 font-semibold" : ""}
                    >
                      <td className="py-2.5 pr-3 font-sans text-[var(--fg-primary)]">
                        {row.name}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--fg-secondary)]">
                        {formatLKR(row.cur)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--fg-primary)]">
                        {formatLKR(row.prop)}
                      </td>
                      <td className="py-2.5 pl-3 text-right text-[var(--fg-primary)]">
                        <span className="inline-flex items-center gap-1">
                          {delta >= 0 ? "+" : ""}
                          {formatLKR(delta)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td className="py-2.5 pr-3 font-sans text-[var(--fg-secondary)]">
                    Effective / Marginal Tax Rate
                  </td>
                  <td className="py-2.5 px-3 text-right text-[var(--fg-secondary)]">
                    {formatPercent(currentBreakdown.effectiveTaxRate)} /{" "}
                    {formatPercent(currentBreakdown.marginalTaxRate, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[var(--fg-primary)]">
                    {formatPercent(proposedBreakdown.effectiveTaxRate)} /{" "}
                    {formatPercent(proposedBreakdown.marginalTaxRate, 0)}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-[var(--fg-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <ArrowRight className="h-3 w-3" />
                      {proposedBreakdown.effectiveTaxRate >= currentBreakdown.effectiveTaxRate
                        ? "+"
                        : ""}
                      {formatPercent(
                        proposedBreakdown.effectiveTaxRate -
                          currentBreakdown.effectiveTaxRate
                      )}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
