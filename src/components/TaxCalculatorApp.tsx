"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { SalaryCanvas } from "./SalaryCanvas";
import { IncrementSimulator } from "./IncrementSimulator";
import { CareerProjector } from "./CareerProjector";
import { PaysheetScanner } from "./PaysheetScanner";
import { InflationWisdomCanvas } from "./InflationWisdomCanvas";
import type { SalaryInput } from "@/lib/tax-engine";
import {
  STATUTORY_RATES,
  TAX_REGIMES,
  TAX_REGIME_LIST,
  type TaxRegimeId,
} from "@/lib/tax-regimes";

type ActiveTab = "canvas" | "paysheet" | "increment" | "inflation" | "career";

export function TaxCalculatorApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("canvas");
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  const [dark, setDark] = useState(false);

  const [salaryState, setSalaryState] = useState<SalaryInput>({
    basicSalary: 400_000,
    fixedAllowances: 0,
    variableAllowances: 0,
    exemptReimbursements: 0,
    otherDeductions: 0,
    includeEpfEtf: true,
    employeeEpfRate: STATUTORY_RATES.employeeEpf,
    employerEpfRate: STATUTORY_RATES.employerEpf,
    employerEtfRate: STATUTORY_RATES.employerEtf,
    regimeId: "fy_2025_2026",
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [dark]);

  const handleRegimeChange = (regimeId: TaxRegimeId) => {
    const nextRegime = TAX_REGIMES[regimeId];
    setSalaryState((prev) => ({
      ...prev,
      regimeId,
      includeEpfEtf: nextRegime.defaultIncludeEpfEtf,
    }));
  };

  return (
    <div className="min-h-screen flex flex-col canvas-grid">
      {/* Minimalist Architectural Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--fg-primary)] bg-[var(--fg-primary)] font-mono text-xs font-bold text-[var(--bg-surface)] tracking-tighter">
              LK
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight">
                  LK Tax Calculator
                </h1>
                <span className="hidden sm:inline-block rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-secondary)]">
                  {TAX_REGIMES[salaryState.regimeId].shortName}
                </span>
              </div>
              <p className="text-[11px] text-[var(--fg-muted)]">
                Sri Lanka APIT · EPF / ETF · Salary Canvas
              </p>
            </div>
          </div>

          {/* Center Navigation Tabs */}
          <nav
            aria-label="Calculator Workspaces"
            className="order-3 md:order-2 flex w-full md:w-auto items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
          >
            {(
              [
                { id: "canvas", label: "Salary Canvas" },
                { id: "paysheet", label: "Paysheet AI" },
                { id: "increment", label: "Raise & Job Change" },
                { id: "inflation", label: "Inflation & Wisdom" },
                { id: "career", label: "Career Projector" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 md:flex-none rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-xs"
                    : "text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Right Global Controls */}
          <div className="order-2 md:order-3 flex items-center gap-2">
            {/* Period Toggle */}
            <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => setPeriod("monthly")}
                className={`rounded px-2 py-1 transition-colors cursor-pointer ${
                  period === "monthly"
                    ? "bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                    : "text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
                }`}
              >
                Mo
              </button>
              <button
                type="button"
                onClick={() => setPeriod("annual")}
                className={`rounded px-2 py-1 transition-colors cursor-pointer ${
                  period === "annual"
                    ? "bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                    : "text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]"
                }`}
              >
                Yr
              </button>
            </div>

            {/* Regime Selector */}
            <select
              aria-label="Sri Lanka Tax Regime"
              value={salaryState.regimeId}
              onChange={(e) =>
                handleRegimeChange(e.target.value as TaxRegimeId)
              }
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--fg-primary)] outline-none focus:border-[var(--fg-primary)] cursor-pointer"
            >
              {TAX_REGIME_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.shortName}
                </option>
              ))}
            </select>

            {/* Light / Dark Monochrome Toggle */}
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle dark mode"
              title={
                dark
                  ? "Switch to light paper theme"
                  : "Switch to dark obsidian theme"
              }
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-primary)] hover:border-[var(--fg-primary)] transition-colors cursor-pointer"
            >
              {dark ? (
                <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        {activeTab === "canvas" && (
          <SalaryCanvas
            salaryState={salaryState}
            onChangeSalary={setSalaryState}
            period={period}
            onSwitchRegime={handleRegimeChange}
          />
        )}
        {activeTab === "paysheet" && (
          <PaysheetScanner
            salaryState={salaryState}
            onApplyToCalculator={(next) => {
              setSalaryState(next);
              setActiveTab("canvas");
            }}
          />
        )}
        {activeTab === "increment" && (
          <IncrementSimulator salaryState={salaryState} period={period} />
        )}
        {activeTab === "inflation" && (
          <InflationWisdomCanvas salaryState={salaryState} />
        )}
        {activeTab === "career" && (
          <CareerProjector salaryState={salaryState} />
        )}
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 text-[11px] text-[var(--fg-muted)]">
          <p className="font-mono">
            LK TAX CALCULATOR · Built on Inland Revenue (Amendment) Act No. 02 of 2025 & Budget 2027 Proposals
          </p>
          <p>
            For estimation & career planning. Consult a qualified Sri Lankan tax advisor for official IRD filings.
          </p>
        </div>
      </footer>
    </div>
  );
}
