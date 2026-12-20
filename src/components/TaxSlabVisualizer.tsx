"use client";

import React from "react";
import { formatCompactLKR, formatLKR, formatPercent } from "@/lib/formatters";
import type { SalaryBreakdown } from "@/lib/tax-engine";

interface TaxSlabVisualizerProps {
  breakdown: SalaryBreakdown;
  period: "monthly" | "annual";
}

export function TaxSlabVisualizer({
  breakdown,
  period,
}: TaxSlabVisualizerProps) {
  const mult = period === "annual" ? 12 : 1;

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
            Progressive Tax Slabs · {breakdown.regime.shortName}
          </p>
          <h2 className="text-base font-medium tracking-tight mt-0.5">
            Exact APIT breakdown by bracket
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 tabular-nums">
            Marginal:{" "}
            <strong className="text-[var(--fg-primary)]">
              {formatPercent(breakdown.marginalTaxRate, 0)}
            </strong>
          </span>
          {breakdown.nextSlab ? (
            <span className="rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--fg-secondary)] tabular-nums">
              +{formatCompactLKR(breakdown.nextSlab.monthlyHeadroom * mult)} to{" "}
              {formatPercent(breakdown.nextSlab.nextRate, 0)} slab
            </span>
          ) : (
            <span className="rounded-md border border-[var(--fg-primary)] px-2.5 py-1 text-[var(--fg-primary)]">
              Top Bracket Active
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {breakdown.slabs.map((slab) => {
          const fromVal = period === "annual" ? slab.annualFrom : slab.monthlyFrom;
          const toVal =
            period === "annual" ? slab.annualTo : slab.monthlyTo;
          const taxableInSlab = slab.monthlyTaxableInSlab * mult;
          const taxInSlab = slab.monthlyTax * mult;

          return (
            <div
              key={slab.index}
              className={`rounded-lg border p-3 transition-colors ${
                slab.isMarginal
                  ? "border-[var(--fg-primary)] bg-[var(--bg-subtle)]/70"
                  : slab.isActive
                    ? "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    : "border-[var(--border-subtle)]/60 bg-[var(--bg-surface)] opacity-50"
              }`}
            >
              <div className="grid grid-cols-12 items-center gap-2 text-xs">
                {/* Rate Badge */}
                <div className="col-span-3 sm:col-span-2 flex items-center gap-2">
                  <span
                    className={`inline-flex w-11 justify-center rounded px-1.5 py-0.5 font-mono font-semibold tabular-nums ${
                      slab.rate === 0
                        ? "border border-[var(--border-strong)] text-[var(--fg-secondary)]"
                        : slab.isActive
                          ? "bg-[var(--fg-primary)] text-[var(--bg-surface)]"
                          : "bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
                    }`}
                  >
                    {Math.round(slab.rate * 100)}%
                  </span>
                </div>

                {/* Range & Fill Bar */}
                <div className="col-span-9 sm:col-span-6 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-[var(--fg-primary)] truncate">
                      {slab.label}
                      {slab.isMarginal && (
                        <span className="ml-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--fg-muted)]">
                          · Current
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[var(--fg-muted)] tabular-nums shrink-0">
                      {formatCompactLKR(fromVal)} –{" "}
                      {toVal === null ? "∞" : formatCompactLKR(toVal)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(slab.isActive ? 2 : 0, slab.fillRatio * 100)}%`,
                        backgroundColor:
                          slab.rate === 0
                            ? "var(--fg-muted)"
                            : "var(--fg-primary)",
                      }}
                    />
                  </div>
                </div>

                {/* Taxable Slice & Tax Amount */}
                <div className="col-span-12 sm:col-span-4 flex sm:flex-col justify-between sm:items-end text-right font-mono tabular-nums pt-1 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
                  <span className="text-[11px] text-[var(--fg-muted)]">
                    Slice: {formatLKR(taxableInSlab)}
                  </span>
                  <span className="text-xs font-semibold text-[var(--fg-primary)]">
                    {slab.rate === 0 ? "LKR 0" : formatLKR(taxInSlab)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary Footer */}
      <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <span className="text-[var(--fg-muted)]">
          Taxable Income ({period}):{" "}
          <strong className="text-[var(--fg-primary)] tabular-nums">
            {formatLKR(breakdown.taxableMonthly * mult)}
          </strong>
        </span>
        <span className="text-[var(--fg-secondary)]">
          Total APIT ({period}):{" "}
          <strong className="text-sm text-[var(--fg-primary)] tabular-nums">
            {formatLKR(breakdown.apitMonthly * mult)}
          </strong>
        </span>
      </div>
    </section>
  );
}
