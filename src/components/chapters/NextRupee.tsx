"use client";

import React, { useMemo, useState } from "react";
import { formatCompactLKR, formatNumber, formatShortPercent } from "@/lib/formatters";
import { raiseImpact } from "@/lib/moves";
import {
  compareContracts,
  grossForNet,
  grossOf,
  toSalaryInput,
  type Profile,
} from "@/lib/profile";
import { calculateSalary, type SalaryBreakdown } from "@/lib/tax-engine";
import { STATUTORY_RATES } from "@/lib/tax-regimes";
import { useSize } from "../hooks";
import { Chapter, Choice, Lkr, MoneyInput, Seen, Slider, Swatch } from "../ui";

export function NextRupee({ profile, salary }: { profile: Profile; salary: SalaryBreakdown }) {
  const [tab, setTab] = useState<"raise" | "goal">("raise");
  const [raisePct, setRaisePct] = useState(15);
  const [goal, setGoal] = useState<number | null>(null);

  const gross = grossOf(profile);
  const employee = profile.mode === "employee";
  const goalNet = goal ?? Math.ceil((salary.netMonthly * 1.2) / 5_000) * 5_000;
  const goalGross = useMemo(() => grossForNet(profile, goalNet), [profile, goalNet]);
  const raise = tab === "raise" ? raisePct / 100 : gross > 0 ? goalGross / gross - 1 : 0;
  const hit = useMemo(() => raiseImpact(profile, raise), [profile, raise]);

  // The next 100 rupees, at the current pay mix
  const mix = salary.grossMonthly > 0 ? salary.epfEligibleBaseMonthly / salary.grossMonthly : 0;
  const taxNext = Math.round(salary.marginalTaxRate * 100);
  const epfNext = Math.round(mix * STATUTORY_RATES.employeeEpf * 100);
  const keepNext = 100 - taxNext - epfNext;

  return (
    <Chapter id="raise">
      <Seen>
        <h2 className="display max-w-4xl text-5xl md:text-8xl">
          Of your next 100 rupees, you keep <b>{keepNext}</b>
        </h2>
        <div
          className="mt-12 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1 md:mt-16 md:grid-cols-[repeat(50,minmax(0,1fr))] md:gap-1.5"
          role="img"
          aria-label={`${keepNext} kept, ${epfNext} to EPF, ${taxNext} to tax`}
        >
          {Array.from({ length: 100 }, (_, i) => (
            <span
              key={i}
              style={{ "--i": i } as React.CSSProperties}
              className={`pop aspect-square rounded-full transition-colors duration-500 ${
                i < keepNext ? "bg-keep" : i < keepNext + epfNext ? "bg-epf" : "bg-tax"
              }`}
            />
          ))}
        </div>
        <Legend epf={epfNext > 0} />
      </Seen>

      <div className="mt-20 grid gap-12 md:mt-32 md:grid-cols-[2fr_3fr] md:gap-20">
        <div className="space-y-6">
          <Choice
            label="What to work out"
            value={tab}
            onChange={setTab}
            options={[
              { id: "raise", text: employee ? "Try a raise" : "Raise your rate" },
              { id: "goal", text: "Aim for a take-home" },
            ]}
          />
          {tab === "raise" ? (
            <Slider
              label="Raise"
              display={`${raisePct}%`}
              min={1}
              max={100}
              value={raisePct}
              onChange={setRaisePct}
            />
          ) : (
            <div>
              <label htmlFor="goal" className="text-soft">
                I want this in my account each month
              </label>
              <MoneyInput
                id="goal"
                value={goalNet}
                onChange={setGoal}
                className="display w-full border-b border-line py-2 text-5xl font-medium focus:border-ink"
              />
            </div>
          )}
          <p className="text-2xl font-light leading-snug" aria-live="polite">
            {tab === "goal" ? (
              <>Ask for <b className="font-semibold"><Lkr value={hit.after.grossMonthly} /></b> before tax. </>
            ) : (
              <>New pay is <b className="font-semibold"><Lkr value={hit.after.grossMonthly} /></b>. </>
            )}
            {hit.gross > 0
              ? `You feel ${formatShortPercent(hit.net / hit.gross, 0)} of the increase.`
              : "That is at or below what you take home now."}
          </p>
        </div>
        <RaiseFlow hit={hit} />
      </div>

      <RateCurve profile={profile} after={hit.after} />
      <Contracts budget={salary.totalCtcMonthly} profile={profile} />
    </Chapter>
  );
}

function Legend({ epf = true, keep = "You keep" }: { epf?: boolean; keep?: string }) {
  return (
    <div className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-soft">
      <span className="flex items-center gap-2"><Swatch kind="keep" />{keep}</span>
      {epf && <span className="flex items-center gap-2"><Swatch kind="epf" />Retirement savings</span>}
      <span className="flex items-center gap-2"><Swatch kind="tax" />Tax</span>
    </div>
  );
}

/** The raise as one stream that parts into what you keep, EPF and tax. */
function RaiseFlow({ hit }: { hit: ReturnType<typeof raiseImpact> }) {
  const { ref, w } = useSize<HTMLDivElement>();
  const H = 300;
  const parts = [
    { kind: "keep", value: hit.net, text: "more in hand", fill: "var(--keep)" },
    { kind: "epf", value: hit.epf, text: "into EPF", fill: "var(--epf)" },
    { kind: "tax", value: hit.tax, text: "more tax", fill: "var(--tax)" },
  ].filter((p) => p.value > 0.5);
  if (hit.gross <= 0.5 || parts.length === 0) return <div ref={ref} />;

  const gap = 26;
  const flow = H - 100;
  const total = parts.reduce((s, p) => s + p.value, 0);
  const x1 = Math.max(120, w - 132);
  const heights = parts.map((p) => (p.value / total) * flow);
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const ribbons = parts.map((p, i) => {
    const h = heights[i];
    return {
      ...p,
      h,
      left: (H - flow) / 2 + sum(heights.slice(0, i)),
      right: 8 + sum(heights.slice(0, i).map((v) => Math.max(v, 20) + gap)),
    };
  });
  return (
    <Seen>
      <p className="mb-4 text-soft">LKR {formatNumber(hit.gross)} a month extra, before tax</p>
      <div ref={ref} className="relative" style={{ height: H }}>
        {w > 0 && (
          <svg width={w} height={H} aria-hidden className="wipe absolute inset-0 overflow-visible">
            {ribbons.map((r) => {
              const m = x1 * 0.5;
              return (
                <path
                  key={r.kind}
                  className="glide"
                  d={`M0 ${r.left} C ${m} ${r.left} ${m} ${r.right} ${x1} ${r.right} L ${x1} ${r.right + r.h} C ${m} ${r.right + r.h} ${m} ${r.left + r.h} 0 ${r.left + r.h} Z`}
                  fill={r.fill}
                />
              );
            })}
          </svg>
        )}
        {ribbons.map((r) => (
          <div
            key={r.kind}
            className="glide absolute leading-tight"
            style={{ left: x1 + 14, top: r.right + r.h / 2, translate: "0 -50%" }}
          >
            <div className="text-2xl font-medium">{formatNumber(r.value)}</div>
            <div className="text-[0.95rem] text-soft">{r.text}</div>
          </div>
        ))}
      </div>
    </Seen>
  );
}

function RateCurve({ profile, after }: { profile: Profile; after: SalaryBreakdown }) {
  const { ref, w } = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gross = grossOf(profile);
  const max = Math.max(700_000, Math.max(gross, after.grossMonthly) * 1.25);
  const H = w < 600 ? 300 : 380;
  const pad = { l: 40, r: 12, t: 24, b: 30 };
  const topRate = profile.mode === "foreign" ? 0.2 : 0.4;

  const at = useMemo(() => {
    const base = toSalaryInput(profile);
    return (g: number) =>
      calculateSalary({
        ...base,
        basicSalary: g,
        fixedAllowances: 0,
        variableAllowances: 0,
        exemptReimbursements: 0,
        otherDeductions: 0,
      });
  }, [profile]);

  const X = (v: number) => pad.l + (v / max) * (w - pad.l - pad.r);
  const Y = (r: number) => H - pad.b - (r / topRate) * (H - pad.t - pad.b);

  const curve = useMemo(
    () => Array.from({ length: 121 }, (_, i) => ({ g: (i / 120) * max, e: at((i / 120) * max).effectiveTaxRate })),
    [at, max]
  );
  const slabs = at(max).slabs.filter((s) => s.monthlyFrom < max);
  const steps = slabs
    .map((s, i) => `${i ? "V" : `M${X(0)} `}${Y(s.rate)} H${X(Math.min(max, s.monthlyTo ?? max))}`)
    .join(" ");
  const line = curve.map((p, i) => `${i ? "L" : "M"}${X(p.g)} ${Y(p.e)}`).join(" ");
  const shown = at(hover ?? gross);
  const tickStep = [100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 20_000_000].find((s) => max / s <= (w < 600 ? 4 : 7)) ?? max;
  const ticks = Array.from({ length: Math.floor(max / tickStep) + 1 }, (_, i) => i * tickStep);

  return (
    <Seen className="mt-28 md:mt-44">
      <h3 className="display max-w-3xl text-4xl md:text-6xl">
        The rate jumps. What you pay only climbs
      </h3>
      <p className="mt-4 max-w-xl text-soft">
        Crossing into a higher band never leaves you worse off. Slide along the curve to see any income.
      </p>
      <div className="mt-8 flex flex-wrap gap-x-8 gap-y-1 text-soft" aria-live="off">
        <span>LKR <b className="font-medium text-ink">{formatNumber(shown.grossMonthly)}</b></span>
        <span className="flex items-center gap-2">
          <i aria-hidden className="h-0.5 w-5 bg-tax" />Next rupee <b className="font-medium text-ink">{formatShortPercent(shown.marginalTaxRate, 0)}</b>
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden className="h-[3px] w-5 bg-ink" />Whole salary <b className="font-medium text-ink">{formatShortPercent(shown.effectiveTaxRate)}</b>
        </span>
      </div>
      <div
        ref={ref}
        className="mt-4 touch-pan-y"
        onPointerMove={(e) => {
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          setHover(Math.max(0, Math.min(max, ((x - pad.l) / (w - pad.l - pad.r)) * max)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label="Marginal and effective tax rate against monthly income" className="overflow-visible">
            {Array.from({ length: Math.round(topRate * 10) + 1 }, (_, i) => i / 10).map((r) => (
              <g key={r}>
                <line x1={pad.l} x2={w - pad.r} y1={Y(r)} y2={Y(r)} stroke="var(--line)" />
                <text x={pad.l - 10} y={Y(r) + 5} textAnchor="end" fontSize="14" fill="var(--soft)">{Math.round(r * 100)}%</text>
              </g>
            ))}
            {ticks.map((t) => (
              <text key={t} x={X(t)} y={H - 6} textAnchor="middle" fontSize="14" fill="var(--soft)">{t ? formatCompactLKR(t) : "0"}</text>
            ))}
            <g className="wipe">
              <path d={`${line} L${X(max)} ${Y(0)} L${X(0)} ${Y(0)} Z`} fill="var(--tax)" opacity="0.1" />
              <path d={steps} fill="none" stroke="var(--tax)" strokeWidth="2" strokeLinejoin="round" />
              <path d={line} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
            </g>
            {hover !== null && (
              <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--soft)" />
            )}
            {hover !== null && (
              <circle cx={X(hover)} cy={Y(shown.effectiveTaxRate)} r="5" fill="var(--ink)" stroke="var(--ground)" strokeWidth="2" />
            )}
            <Marker x={X(gross)} y={Y(at(gross).effectiveTaxRate)} text="You" />
            {Math.abs(X(after.grossMonthly) - X(gross)) > 46 && (
              <Marker x={X(after.grossMonthly)} y={Y(at(after.grossMonthly).effectiveTaxRate)} text="After" hollow />
            )}
          </svg>
        )}
      </div>
    </Seen>
  );
}

function Marker({ x, y, text, hollow }: { x: number; y: number; text: string; hollow?: boolean }) {
  return (
    <g className="glide" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <circle r="7" fill={hollow ? "var(--ground)" : "var(--ink)"} stroke={hollow ? "var(--ink)" : "var(--ground)"} strokeWidth={hollow ? 3 : 2} />
      <text y="26" textAnchor="middle" fontSize="16" fontWeight="600" fill="var(--ink)" stroke="var(--ground)" strokeWidth="4" paintOrder="stroke">
        {text}
      </text>
    </g>
  );
}

const CONTRACT_NAMES = {
  employee: "Employee",
  local: "Local consultant",
  foreign: "Foreign client, paid in foreign currency",
} as const;

function Contracts({ budget, profile }: { budget: number; profile: Profile }) {
  const options = useMemo(() => compareContracts(budget, profile.year), [budget, profile.year]);
  const [employee, , foreign] = options;
  const equal = employee.inHand + employee.savings;
  return (
    <Seen className="mt-28 md:mt-44">
      <h3 className="display max-w-3xl text-4xl md:text-6xl">One budget, three contracts</h3>
      <p className="mt-4 max-w-xl text-soft">
        The same LKR {formatNumber(budget)} a month from whoever is paying, before any business costs.
      </p>
      <div className="mt-10 space-y-8">
        {options.map((o) => (
          <div key={o.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6">
              <span className="text-xl">{CONTRACT_NAMES[o.id]}</span>
              <span className="text-soft">
                <b className="font-medium text-ink">{formatNumber(o.inHand)}</b> in hand
                {o.savings > 0 && <>, {formatNumber(o.savings)} saved</>}, {formatNumber(o.tax)} tax
              </span>
            </div>
            <div className="mt-3 flex h-6 gap-0.5" aria-hidden>
              {(
                [
                  ["bg-keep", o.inHand],
                  ["bg-epf", o.savings],
                  ["bg-tax", o.tax],
                ] as const
              )
                .filter(([, v]) => v > 0)
                .map(([color, v], i) => (
                  <div
                    key={color}
                    style={{ width: `${(v / budget) * 100}%`, "--i": i * 3 } as React.CSSProperties}
                    className={`grow-x ${color} transition-[width] duration-500 last:rounded-r`}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
      <Legend keep="In hand" />
      <p className="mt-8 max-w-2xl text-2xl font-light leading-snug">
        {foreign.inHand > equal + 1
          ? `Foreign-currency work leaves LKR ${formatNumber(foreign.inHand - equal)} more a month than a job, savings included. It buys no leave, gratuity or job security.`
          : "At this level the contracts leave you with about the same. The job adds leave, gratuity and security for free."}
      </p>
    </Seen>
  );
}
