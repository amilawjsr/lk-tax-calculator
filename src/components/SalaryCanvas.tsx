"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { CurrencyInput } from "./CurrencyInput";
import { MoneyFlowCanvas } from "./MoneyFlowCanvas";
import { TaxCurveChart } from "./TaxCurveChart";
import { TaxSlabVisualizer } from "./TaxSlabVisualizer";
import { formatLKR, formatNumber, formatPercent } from "@/lib/formatters";
import {
  calculateSalary,
  solveGrossFromNet,
  type SalaryBreakdown,
  type SalaryInput,
} from "@/lib/tax-engine";
import type { TaxRegimeId } from "@/lib/tax-regimes";

interface SalaryCanvasProps {
  salaryState: SalaryInput;
  onChangeSalary: (next: SalaryInput) => void;
  period: "monthly" | "annual";
  onSwitchRegime: (regimeId: TaxRegimeId) => void;
}

export function SalaryCanvas({
  salaryState,
  onChangeSalary,
  period,
  onSwitchRegime,
}: SalaryCanvasProps) {
  const [direction, setDirection] = useState<"gross_to_net" | "net_to_gross">(
    "gross_to_net"
  );
  const [inputMode, setInputMode] = useState<"quick" | "detailed">("quick");
  const [targetNetMonthly, setTargetNetMonthly] = useState<number>(350_000);
  const [epfSplitRatio, setEpfSplitRatio] = useState<number>(100); // % of taxable gross that is EPF-eligible
  const [showCustomRates, setShowCustomRates] = useState(false);

  const mult = period === "annual" ? 12 : 1;

  // Compute forward or reverse breakdown
  const reverseResult = useMemo(() => {
    if (direction !== "net_to_gross") return null;
    return solveGrossFromNet({
      targetNetMonthly,
      epfEligibleRatio: epfSplitRatio / 100,
      exemptReimbursements: salaryState.exemptReimbursements,
      otherDeductions: salaryState.otherDeductions,
      includeEpfEtf: salaryState.includeEpfEtf,
      employeeEpfRate: salaryState.employeeEpfRate,
      employerEpfRate: salaryState.employerEpfRate,
      employerEtfRate: salaryState.employerEtfRate,
      regimeId: salaryState.regimeId,
    });
  }, [direction, targetNetMonthly, epfSplitRatio, salaryState]);

  const breakdown: SalaryBreakdown = useMemo(() => {
    if (direction === "net_to_gross" && reverseResult) {
      return reverseResult.breakdown;
    }
    return calculateSalary(salaryState);
  }, [direction, reverseResult, salaryState]);

  // Budget 2027 comparison savings when viewing FY 2025/26
  const budget2027Diff = useMemo(() => {
    if (salaryState.regimeId !== "fy_2025_2026") return null;
    const b27 = calculateSalary({
      ...breakdown.input,
      regimeId: "fy_2027_2028",
    });
    const monthlySavings = breakdown.apitMonthly - b27.apitMonthly;
    if (monthlySavings <= 1) return null;
    return {
      monthlySavings,
      annualSavings: monthlySavings * 12,
    };
  }, [salaryState.regimeId, breakdown]);

  const currentQuickGross =
    salaryState.basicSalary +
    salaryState.fixedAllowances +
    salaryState.variableAllowances;

  const handleQuickGrossChange = (newGross: number) => {
    const ratio = epfSplitRatio / 100;
    onChangeSalary({
      ...salaryState,
      basicSalary: Math.round(newGross * ratio),
      fixedAllowances: 0,
      variableAllowances: Math.round(newGross * (1 - ratio)),
    });
  };

  const handleEpfSplitRatioChange = (newPercent: number) => {
    const clamped = Math.min(100, Math.max(0, Number.isFinite(newPercent) ? newPercent : 0));
    setEpfSplitRatio(Math.round(clamped * 10) / 10);
    if (direction === "gross_to_net" && inputMode === "quick") {
      const ratio = clamped / 100;
      onChangeSalary({
        ...salaryState,
        basicSalary: Math.round(currentQuickGross * ratio),
        fixedAllowances: 0,
        variableAllowances: Math.round(currentQuickGross * (1 - ratio)),
      });
    }
  };

  const handleCustomBasicLkrChange = (rawStr: string) => {
    const digits = rawStr.replace(/[^0-9]/g, "");
    const parsed = digits === "" ? 0 : parseInt(digits, 10);
    if (Number.isNaN(parsed)) return;
    const clampedBasic = Math.min(currentQuickGross, Math.max(0, parsed));
    const nextRatio =
      currentQuickGross > 0
        ? Math.round((clampedBasic / currentQuickGross) * 1000) / 10
        : 0;
    setEpfSplitRatio(nextRatio);
    onChangeSalary({
      ...salaryState,
      basicSalary: clampedBasic,
      fixedAllowances: 0,
      variableAllowances: Math.max(0, currentQuickGross - clampedBasic),
    });
  };

  const applyReverseToForward = () => {
    if (!reverseResult) return;
    onChangeSalary({
      ...salaryState,
      basicSalary: Math.round(reverseResult.requiredBasicMonthly),
      fixedAllowances: 0,
      variableAllowances: Math.round(reverseResult.requiredVariableAllowancesMonthly),
    });
    setDirection("gross_to_net");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT STUDIO PANEL: INTELLIGENT INPUTS */}
      <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          {/* Direction Toggle: Gross -> Net vs Net -> Gross */}
          <div className="grid grid-cols-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              onClick={() => setDirection("gross_to_net")}
              className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                direction === "gross_to_net"
                  ? "bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                  : "text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
              }`}
            >
              Gross → Net
            </button>
            <button
              type="button"
              onClick={() => setDirection("net_to_gross")}
              className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                direction === "net_to_gross"
                  ? "bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                  : "text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
              }`}
            >
              Net → Gross
            </button>
          </div>

          {direction === "gross_to_net" ? (
            <>
              {/* Quick vs Detailed Component Mode */}
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
                  Salary Structure
                </span>
                <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setInputMode("quick")}
                    className={`rounded px-2 py-0.5 transition-colors cursor-pointer ${
                      inputMode === "quick"
                        ? "bg-[var(--bg-subtle)] font-medium text-[var(--fg-primary)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                    }`}
                  >
                    Quick
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("detailed")}
                    className={`rounded px-2 py-0.5 transition-colors cursor-pointer ${
                      inputMode === "detailed"
                        ? "bg-[var(--bg-subtle)] font-medium text-[var(--fg-primary)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                    }`}
                  >
                    Components
                  </button>
                </div>
              </div>

              {inputMode === "quick" ? (
                <div className="space-y-5">
                  <CurrencyInput
                    label="Monthly Gross Salary"
                    sublabel="Total taxable monthly remuneration before EPF & APIT"
                    value={currentQuickGross}
                    onChange={handleQuickGrossChange}
                    min={50_000}
                    max={1_500_000}
                    step={5_000}
                    showSlider
                    presets={[150_000, 250_000, 400_000, 600_000, 1_000_000]}
                  />

                  {salaryState.includeEpfEtf && (
                    <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium">
                          Basic + Fixed (EPF-Eligible)
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={epfSplitRatio}
                            onChange={(e) =>
                              handleEpfSplitRatioChange(Number(e.target.value))
                            }
                            aria-label="Custom EPF eligible percentage"
                            className="w-14 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-right font-mono text-xs font-semibold tabular-nums outline-none focus:border-[var(--fg-primary)]"
                          />
                          <span className="font-mono text-xs text-[var(--fg-muted)]">%</span>
                        </div>
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={epfSplitRatio}
                        onChange={(e) =>
                          handleEpfSplitRatioChange(Number(e.target.value))
                        }
                        aria-label="EPF eligible salary percentage"
                        className="mono-slider"
                      />

                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <div>
                          <label className="block text-[10px] font-mono uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                            Custom Basic (LKR)
                          </label>
                          <div className="relative flex items-center">
                            <span className="pointer-events-none absolute left-2 font-mono text-[10px] text-[var(--fg-muted)]">
                              Rs
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={
                                breakdown.epfEligibleBaseMonthly === 0
                                  ? ""
                                  : formatNumber(breakdown.epfEligibleBaseMonthly)
                              }
                              placeholder="0"
                              onChange={(e) =>
                                handleCustomBasicLkrChange(e.target.value)
                              }
                              aria-label="Custom Basic EPF-eligible LKR amount"
                              className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 pl-7 pr-2 text-right font-mono text-xs font-medium tabular-nums outline-none focus:border-[var(--fg-primary)]"
                            />
                          </div>
                        </div>
                        <div>
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                            Non-EPF Balance
                          </span>
                          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-1 px-2 text-right font-mono text-xs text-[var(--fg-secondary)] tabular-nums">
                            {formatLKR(salaryState.variableAllowances)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <CurrencyInput
                    label="Basic Salary"
                    sublabel="Core monthly salary"
                    badge="APIT + EPF/ETF"
                    value={salaryState.basicSalary}
                    onChange={(basicSalary) =>
                      onChangeSalary({ ...salaryState, basicSalary })
                    }
                  />
                  <CurrencyInput
                    label="Fixed / Living Allowances"
                    sublabel="COLA, Budgetary Relief, regular fixed allowances"
                    badge="APIT + EPF/ETF"
                    value={salaryState.fixedAllowances}
                    onChange={(fixedAllowances) =>
                      onChangeSalary({ ...salaryState, fixedAllowances })
                    }
                  />
                  <CurrencyInput
                    label="Variable / Non-EPF Allowances"
                    sublabel="OT, incentives, monthly-averaged bonus"
                    badge="APIT Only"
                    value={salaryState.variableAllowances}
                    onChange={(variableAllowances) =>
                      onChangeSalary({ ...salaryState, variableAllowances })
                    }
                  />
                  <CurrencyInput
                    label="Tax-Exempt Reimbursements"
                    sublabel="Actual receipted travel / expense claims"
                    badge="Tax & EPF Free"
                    value={salaryState.exemptReimbursements}
                    onChange={(exemptReimbursements) =>
                      onChangeSalary({ ...salaryState, exemptReimbursements })
                    }
                  />
                  <CurrencyInput
                    label="Other Deductions"
                    sublabel="Staff loans, welfare, private medical"
                    badge="Post-Tax"
                    value={salaryState.otherDeductions}
                    onChange={(otherDeductions) =>
                      onChangeSalary({ ...salaryState, otherDeductions })
                    }
                  />
                </div>
              )}
            </>
          ) : (
            /* REVERSE MODE: NET -> GROSS */
            <div className="space-y-5">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3 text-xs text-[var(--fg-secondary)]">
                Enter the exact <strong className="text-[var(--fg-primary)]">Net Take-Home</strong> you want in your bank account. The solver computes the exact Gross Salary you need to negotiate.
              </div>

              <CurrencyInput
                label="Desired Monthly Net Salary"
                sublabel="Target take-home after APIT & 8% EPF"
                value={targetNetMonthly}
                onChange={setTargetNetMonthly}
                min={50_000}
                max={1_000_000}
                step={5_000}
                showSlider
                presets={[150_000, 250_000, 350_000, 500_000, 750_000]}
              />

              {salaryState.includeEpfEtf && (
                <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">
                      Assumed EPF-Eligible Portion
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={epfSplitRatio}
                        onChange={(e) =>
                          handleEpfSplitRatioChange(Number(e.target.value))
                        }
                        aria-label="Custom assumed EPF eligible percentage"
                        className="w-14 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-right font-mono text-xs font-semibold tabular-nums outline-none focus:border-[var(--fg-primary)]"
                      />
                      <span className="font-mono text-xs text-[var(--fg-muted)]">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={epfSplitRatio}
                    onChange={(e) => setEpfSplitRatio(Number(e.target.value))}
                    aria-label="Assumed EPF eligible portion"
                    className="mono-slider"
                  />
                </div>
              )}

              {reverseResult && (
                <div className="rounded-lg border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-4 text-[var(--bg-surface)] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider opacity-75">
                    <span>Required Gross ({period})</span>
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </div>
                  <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                    {formatLKR(reverseResult.requiredGrossMonthly * mult)}
                  </p>
                  <button
                    type="button"
                    onClick={applyReverseToForward}
                    className="mt-2 w-full rounded-md border border-[var(--bg-surface)]/30 py-1.5 text-xs font-medium hover:bg-[var(--bg-surface)]/10 transition-colors cursor-pointer"
                  >
                    Use this Gross in Calculator →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Statutory EPF / ETF Controls */}
          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <p className="text-xs font-medium">Statutory EPF & ETF</p>
                <p className="text-[11px] text-[var(--fg-muted)]">
                  8% Employee · 12% Employer · 3% ETF
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={salaryState.includeEpfEtf}
                onClick={() =>
                  onChangeSalary({
                    ...salaryState,
                    includeEpfEtf: !salaryState.includeEpfEtf,
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  salaryState.includeEpfEtf
                    ? "border-[var(--fg-primary)] bg-[var(--fg-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-subtle)]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                    salaryState.includeEpfEtf
                      ? "translate-x-4 bg-[var(--bg-surface)]"
                      : "translate-x-0.5 bg-[var(--fg-muted)]"
                  }`}
                />
              </button>
            </label>

            {salaryState.includeEpfEtf && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowCustomRates((v) => !v)}
                  className="flex items-center gap-1 text-[11px] font-mono text-[var(--fg-muted)] hover:text-[var(--fg-primary)] cursor-pointer"
                >
                  {showCustomRates ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Customize voluntary EPF rates
                </button>
                {showCustomRates && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-mono text-[var(--fg-muted)] mb-1">
                        Emp EPF %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={Math.round((salaryState.employeeEpfRate ?? 0.08) * 1000) / 10}
                        onChange={(e) =>
                          onChangeSalary({
                            ...salaryState,
                            employeeEpfRate: Math.max(0, Number(e.target.value) / 100),
                          })
                        }
                        className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-[var(--fg-muted)] mb-1">
                        Co. EPF %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={Math.round((salaryState.employerEpfRate ?? 0.12) * 1000) / 10}
                        onChange={(e) =>
                          onChangeSalary({
                            ...salaryState,
                            employerEpfRate: Math.max(0, Number(e.target.value) / 100),
                          })
                        }
                        className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-[var(--fg-muted)] mb-1">
                        ETF %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.5}
                        value={Math.round((salaryState.employerEtfRate ?? 0.03) * 1000) / 10}
                        onChange={(e) =>
                          onChangeSalary({
                            ...salaryState,
                            employerEtfRate: Math.max(0, Number(e.target.value) / 100),
                          })
                        }
                        className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Policy Note */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[11px] leading-relaxed text-[var(--fg-muted)]">
          <p className="font-mono uppercase tracking-wider text-[10px] text-[var(--fg-primary)] mb-1">
            {breakdown.regime.authority}
          </p>
          <p>{breakdown.regime.description}</p>
        </div>
      </aside>

      {/* RIGHT ARCHITECTURAL VISUAL CANVAS */}
      <div className="lg:col-span-8 space-y-5">
        {/* Hero Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Primary Metric */}
          <div className="rounded-xl border border-[var(--fg-primary)] bg-[var(--fg-primary)] p-4 text-[var(--bg-surface)]">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] opacity-70">
              {direction === "net_to_gross"
                ? `Required Gross (${period})`
                : `Net Take-Home (${period})`}
            </p>
            <p className="mt-2 font-mono text-xl xl:text-2xl font-semibold tracking-tight tabular-nums">
              {formatLKR(
                (direction === "net_to_gross"
                  ? breakdown.grossMonthly
                  : breakdown.netMonthly) * mult
              )}
            </p>
            <p className="mt-1.5 font-mono text-[11px] opacity-75 tabular-nums">
              {formatPercent(breakdown.takeHomeRatio)} of gross kept
            </p>
          </div>

          {/* APIT Tax */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              APIT Tax ({period})
            </p>
            <p className="mt-2 font-mono text-xl xl:text-2xl font-semibold tracking-tight tabular-nums">
              {formatLKR(breakdown.apitMonthly * mult)}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
              Eff. {formatPercent(breakdown.effectiveTaxRate)} · Marg.{" "}
              {formatPercent(breakdown.marginalTaxRate, 0)}
            </p>
          </div>

          {/* Total Deductions */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              Total Deductions
            </p>
            <p className="mt-2 font-mono text-xl xl:text-2xl font-semibold tracking-tight tabular-nums">
              {formatLKR(breakdown.totalDeductionsMonthly * mult)}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
              EPF {formatLKR(breakdown.employeeEpfMonthly * mult)} ·{" "}
              {formatPercent(breakdown.effectiveDeductionRate)}
            </p>
          </div>

          {/* Total CTC & Retirement Wealth */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--fg-muted)]">
              Total CTC ({period})
            </p>
            <p className="mt-2 font-mono text-xl xl:text-2xl font-semibold tracking-tight tabular-nums">
              {formatLKR(breakdown.totalCtcMonthly * mult)}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--fg-secondary)] tabular-nums">
              EPF+ETF:{" "}
              {formatLKR(breakdown.totalRetirementSavingsMonthly * mult)}
            </p>
          </div>
        </div>

        {/* Budget 2027 Insight Callout */}
        {budget2027Diff && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--fg-primary)]" />
              <span className="text-[var(--fg-secondary)]">
                Under <strong className="text-[var(--fg-primary)]">Budget 2027</strong> (effective Apr 2027), your APIT drops by{" "}
                <strong className="font-mono text-[var(--fg-primary)] tabular-nums">
                  {formatLKR(budget2027Diff.monthlySavings)}/mo
                </strong>{" "}
                ({formatLKR(budget2027Diff.annualSavings)}/year).
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSwitchRegime("fy_2027_2028")}
              className="rounded-md border border-[var(--fg-primary)] px-2.5 py-1 font-mono text-[11px] font-medium hover:bg-[var(--fg-primary)] hover:text-[var(--bg-surface)] transition-colors cursor-pointer"
            >
              Preview Budget 2027 →
            </button>
          </div>
        )}

        {/* Visual Money Flow Canvas */}
        <MoneyFlowCanvas breakdown={breakdown} period={period} />

        {/* Progressive Tax Slabs */}
        <TaxSlabVisualizer breakdown={breakdown} period={period} />

        {/* Interactive Effective vs Marginal Tax Rate Curve */}
        <TaxCurveChart breakdown={breakdown} />
      </div>
    </div>
  );
}
