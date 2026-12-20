"use client";

import React, { useState } from "react";
import { formatLKR, formatPercent } from "@/lib/formatters";
import type { SalaryBreakdown } from "@/lib/tax-engine";

interface MoneyFlowCanvasProps {
  breakdown: SalaryBreakdown;
  period: "monthly" | "annual";
}

type SegmentId = "net" | "apit" | "epf_emp" | "other" | "employer";

export function MoneyFlowCanvas({ breakdown, period }: MoneyFlowCanvasProps) {
  const [hovered, setHovered] = useState<SegmentId | null>(null);
  const mult = period === "annual" ? 12 : 1;

  const gross = breakdown.grossMonthly * mult;
  const ctc = breakdown.totalCtcMonthly * mult;
  const net = breakdown.netMonthly * mult;
  const apit = breakdown.apitMonthly * mult;
  const epfEmp = breakdown.employeeEpfMonthly * mult;
  const other = breakdown.otherDeductionsMonthly * mult;
  const employerContrib = breakdown.totalEmployerContributionsMonthly * mult;

  const safeGross = gross > 0 ? gross : 1;
  const safeCtc = ctc > 0 ? ctc : 1;

  const segments: Array<{
    id: SegmentId;
    label: string;
    sublabel: string;
    amount: number;
    pctOfGross: number;
    pctOfCtc: number;
    fillClass: string;
    pattern?: boolean;
  }> = [
    {
      id: "net",
      label: "Net Take-Home",
      sublabel: "Deposited to bank",
      amount: net,
      pctOfGross: net / safeGross,
      pctOfCtc: net / safeCtc,
      fillClass: "bg-[var(--fg-primary)] text-[var(--bg-surface)]",
    },
    {
      id: "apit",
      label: "Income Tax (APIT)",
      sublabel: `Eff. ${formatPercent(breakdown.effectiveTaxRate)} · Marg. ${formatPercent(breakdown.marginalTaxRate, 0)}`,
      amount: apit,
      pctOfGross: apit / safeGross,
      pctOfCtc: apit / safeCtc,
      fillClass: "bg-[var(--fg-secondary)] text-[var(--bg-surface)]",
      pattern: true,
    },
    {
      id: "epf_emp",
      label: `Employee EPF (${Math.round(breakdown.input.employeeEpfRate * 100)}%)`,
      sublabel: "Your retirement savings",
      amount: epfEmp,
      pctOfGross: epfEmp / safeGross,
      pctOfCtc: epfEmp / safeCtc,
      fillClass: "bg-[var(--fg-muted)] text-[var(--bg-surface)]",
    },
  ];

  if (other > 0) {
    segments.push({
      id: "other",
      label: "Other Deductions",
      sublabel: "Loans, welfare, insurance",
      amount: other,
      pctOfGross: other / safeGross,
      pctOfCtc: other / safeCtc,
      fillClass: "bg-[var(--border-strong)] text-[var(--fg-primary)]",
    });
  }

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
            Visual Compensation Flow
          </p>
          <h2 className="text-base font-medium tracking-tight mt-0.5">
            How every rupee of your {period} salary splits
          </h2>
        </div>
        <div className="text-right font-mono text-xs text-[var(--fg-secondary)] tabular-nums">
          <span>Gross: </span>
          <span className="font-semibold text-[var(--fg-primary)]">
            {formatLKR(gross)}
          </span>
          {employerContrib > 0 && (
            <span className="ml-3 text-[var(--fg-muted)]">
              CTC: <strong className="text-[var(--fg-primary)]">{formatLKR(ctc)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Primary Stacked Proportional Allocation Bar */}
      <div className="space-y-3">
        <div
          className="flex h-11 w-full overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)]"
          role="img"
          aria-label="Proportional salary breakdown bar"
        >
          {segments.map((seg) => {
            const widthPct = gross > 0 ? (seg.amount / safeGross) * 100 : 0;
            if (widthPct <= 0.1) return null;
            const isDimmed = hovered !== null && hovered !== seg.id;
            return (
              <div
                key={seg.id}
                onMouseEnter={() => setHovered(seg.id)}
                onMouseLeave={() => setHovered(null)}
                style={{
                  width: `${widthPct}%`,
                  backgroundImage: seg.pattern
                    ? "repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(255,255,255,0.14) 4px, rgba(255,255,255,0.14) 8px)"
                    : undefined,
                }}
                className={`${seg.fillClass} relative flex items-center justify-center px-1.5 text-[11px] font-mono font-medium transition-opacity duration-150 cursor-default select-none border-r border-[var(--bg-surface)]/30 last:border-r-0 ${
                  isDimmed ? "opacity-35" : "opacity-100"
                }`}
                title={`${seg.label}: ${formatLKR(seg.amount)} (${formatPercent(seg.pctOfGross)})`}
              >
                {widthPct >= 10 && (
                  <span className="truncate tabular-nums">
                    {formatPercent(seg.pctOfGross, 0)}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Node-to-node flow cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
          {segments.map((seg) => {
            const isActive = hovered === seg.id;
            return (
              <div
                key={seg.id}
                onMouseEnter={() => setHovered(seg.id)}
                onMouseLeave={() => setHovered(null)}
                className={`rounded-lg border p-3 transition-colors cursor-default ${
                  isActive
                    ? "border-[var(--fg-primary)] bg-[var(--bg-subtle)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-[2px] ${seg.fillClass}`}
                      style={{
                        backgroundImage: seg.pattern
                          ? "repeating-linear-gradient(-45deg, transparent, transparent 2px, rgba(255,255,255,0.35) 2px, rgba(255,255,255,0.35) 4px)"
                          : undefined,
                      }}
                    />
                    <span className="text-xs font-medium truncate">
                      {seg.label}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--fg-muted)] tabular-nums">
                    {formatPercent(seg.pctOfGross)}
                  </span>
                </div>
                <p className="mt-2 font-mono text-sm font-semibold tabular-nums">
                  {formatLKR(seg.amount)}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--fg-muted)] truncate">
                  {seg.sublabel}
                </p>
              </div>
            );
          })}

          {/* Employer Contributions (Beyond Gross) */}
          {employerContrib > 0 && (
            <div
              onMouseEnter={() => setHovered("employer")}
              onMouseLeave={() => setHovered(null)}
              className={`rounded-lg border border-dashed p-3 transition-colors cursor-default ${
                hovered === "employer"
                  ? "border-[var(--fg-primary)] bg-[var(--bg-subtle)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-dashed border-[var(--fg-primary)]" />
                  <span className="text-xs font-medium truncate">
                    Employer EPF + ETF
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[var(--fg-muted)] tabular-nums">
                  +{Math.round((breakdown.input.employerEpfRate + breakdown.input.employerEtfRate) * 100)}%
                </span>
              </div>
              <p className="mt-2 font-mono text-sm font-semibold tabular-nums">
                +{formatLKR(employerContrib)}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--fg-muted)] truncate">
                EPF {formatLKR(breakdown.employerEpfMonthly * mult)} · ETF{" "}
                {formatLKR(breakdown.employerEtfMonthly * mult)}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
