"use client";

import React, { useMemo, useState } from "react";
import { formatCompactLKR, formatLKR, formatPercent } from "@/lib/formatters";
import { generateTaxCurvePoints, type SalaryBreakdown } from "@/lib/tax-engine";

interface TaxCurveChartProps {
  breakdown: SalaryBreakdown;
  compareGrossMonthly?: number;
}

export function TaxCurveChart({
  breakdown,
  compareGrossMonthly,
}: TaxCurveChartProps) {
  const maxGross = Math.max(
    1_000_000,
    Math.ceil(
      (Math.max(breakdown.taxableMonthly, compareGrossMonthly ?? 0) * 1.25) /
        100_000
    ) * 100_000
  );

  const points = useMemo(
    () => generateTaxCurvePoints(breakdown.regime.id, maxGross, 80),
    [breakdown.regime.id, maxGross]
  );

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const pad = { top: 18, right: 20, bottom: 32, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxRate = 0.4; // 40% ceiling for clean Y axis

  const xScale = (gross: number) =>
    pad.left + (Math.min(maxGross, Math.max(0, gross)) / maxGross) * plotW;
  const yScale = (rate: number) =>
    pad.top + plotH - (Math.min(maxRate, Math.max(0, rate)) / maxRate) * plotH;

  const effectivePath = points
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"} ${xScale(p.grossMonthly).toFixed(1)} ${yScale(p.effectiveRate).toFixed(1)}`
    )
    .join(" ");

  const effectiveArea = `${effectivePath} L ${xScale(maxGross).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${pad.left} ${(pad.top + plotH).toFixed(1)} Z`;

  const marginalPath = points
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"} ${xScale(p.grossMonthly).toFixed(1)} ${yScale(p.marginalRate).toFixed(1)}`
    )
    .join(" ");

  const currentX = xScale(breakdown.taxableMonthly);
  const currentEffY = yScale(breakdown.effectiveTaxRate);

  const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--fg-muted)]">
            Tax Rate Curve · Interactive Canvas
          </p>
          <h2 className="text-base font-medium tracking-tight mt-0.5">
            Effective vs. Marginal APIT Rate
          </h2>
        </div>

        <div className="flex items-center gap-4 text-[11px] font-mono text-[var(--fg-secondary)]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[var(--fg-primary)]" />
            Effective Rate
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-[var(--fg-muted)]" />
            Marginal Slab
          </span>
        </div>
      </div>

      {/* Hover readout bar */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs font-mono tabular-nums">
        {hoveredPoint ? (
          <>
            <span>
              Inspecting{" "}
              <strong className="text-[var(--fg-primary)]">
                {formatLKR(hoveredPoint.grossMonthly)}/mo
              </strong>
            </span>
            <span className="text-[var(--fg-secondary)]">
              APIT: <strong className="text-[var(--fg-primary)]">{formatLKR(hoveredPoint.apitMonthly)}</strong> ·
              Eff: <strong className="text-[var(--fg-primary)]">{formatPercent(hoveredPoint.effectiveRate)}</strong> ·
              Marg: <strong className="text-[var(--fg-primary)]">{formatPercent(hoveredPoint.marginalRate, 0)}</strong>
            </span>
          </>
        ) : (
          <>
            <span>
              Your position:{" "}
              <strong className="text-[var(--fg-primary)]">
                {formatLKR(breakdown.taxableMonthly)}/mo
              </strong>
            </span>
            <span className="text-[var(--fg-muted)]">
              Hover curve to inspect any salary level
            </span>
          </>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const ratio = Math.min(
              1,
              Math.max(0, (relX - pad.left) / plotW)
            );
            const idx = Math.round(ratio * (points.length - 1));
            setHoverIndex(idx);
          }}
        >
          {/* Horizontal grid lines */}
          {[0, 0.1, 0.2, 0.3, 0.36].map((rate) => {
            const y = yScale(rate);
            return (
              <g key={rate}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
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
                  {Math.round(rate * 100)}%
                </text>
              </g>
            );
          })}

          {/* X-axis ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = maxGross * t;
            const x = xScale(val);
            return (
              <text
                key={t}
                x={x}
                y={height - 10}
                textAnchor="middle"
                className="fill-[var(--fg-muted)] font-mono text-[10px]"
              >
                {formatCompactLKR(val)}
              </text>
            );
          })}

          {/* Subtle Effective Rate Area */}
          <path
            d={effectiveArea}
            fill="var(--fg-primary)"
            fillOpacity={0.05}
          />

          {/* Marginal Step Line */}
          <path
            d={marginalPath}
            fill="none"
            stroke="var(--fg-muted)"
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />

          {/* Effective Rate Smooth Curve */}
          <path
            d={effectivePath}
            fill="none"
            stroke="var(--fg-primary)"
            strokeWidth={2}
          />

          {/* Current Salary Pin */}
          <line
            x1={currentX}
            x2={currentX}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="var(--fg-primary)"
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <circle
            cx={currentX}
            cy={currentEffY}
            r={4.5}
            fill="var(--bg-surface)"
            stroke="var(--fg-primary)"
            strokeWidth={2}
          />

          {/* Compare Salary Pin if present */}
          {compareGrossMonthly !== undefined && compareGrossMonthly > 0 && (
            <line
              x1={xScale(compareGrossMonthly)}
              x2={xScale(compareGrossMonthly)}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="var(--fg-secondary)"
              strokeWidth={1.5}
            />
          )}

          {/* Hover Crosshair */}
          {hoveredPoint && (
            <g>
              <line
                x1={xScale(hoveredPoint.grossMonthly)}
                x2={xScale(hoveredPoint.grossMonthly)}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--fg-muted)"
                strokeWidth={1}
              />
              <circle
                cx={xScale(hoveredPoint.grossMonthly)}
                cy={yScale(hoveredPoint.effectiveRate)}
                r={3.5}
                fill="var(--fg-primary)"
              />
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}
