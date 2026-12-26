"use client";

import React, { useMemo, useState } from "react";
import { formatNumber, formatShortPercent } from "@/lib/formatters";
import {
  computeYear,
  type Extras,
  type Profile,
  type SkylineBlock,
  type SourceId,
} from "@/lib/profile";
import { useSize } from "../hooks";
import { Chapter, Lkr, MoneyInput, Seen, Slider } from "../ui";

const NAMES: Record<SourceId, string> = {
  salary: "Salary",
  bonus: "Bonus",
  local: "Local freelance or business",
  rent: "Rent",
  interest: "Bank interest",
  foreign: "Foreign clients",
  dividends: "Dividends",
  gain: "Capital gain",
};

interface Field {
  key: keyof Extras;
  name: string;
  per: string;
  max: number;
  start: number;
  rule: string;
  hideFor?: Profile["mode"];
}

const FIELDS: Field[] = [
  { key: "bonus", name: "Bonus", per: "a year", max: 10_000_000, start: 400_000, rule: "Stacks on top of your salary, so it is taxed at your highest rates. Your employer deducts it.", hideFor: "foreign" },
  { key: "interest", name: "Bank interest", per: "a year", max: 5_000_000, start: 200_000, rule: "Taxed at your normal rates. The 10% your bank takes is only a part-payment." },
  { key: "rentMonthly", name: "Rent received", per: "a month", max: 1_000_000, start: 60_000, rule: "A quarter is tax-free, the rest is taxed at your normal rates. Tenants withhold 10% above LKR 100,000 a month." },
  { key: "local", name: "Local freelance", per: "a year, after costs", max: 10_000_000, start: 600_000, rule: "Profit is taxed at your normal rates. Clients withhold 5% on fees above LKR 100,000 a month." },
  { key: "foreign", name: "Foreign clients", per: "a year, after costs", max: 20_000_000, start: 1_000_000, rule: "Never taxed above 15% when it arrives in foreign currency through a Sri Lankan bank.", hideFor: "foreign" },
  { key: "dividends", name: "Dividends", per: "a year", max: 10_000_000, start: 200_000, rule: "15%, taken by the company. Nothing more to pay." },
  { key: "gain", name: "Property or share gain", per: "this year", max: 50_000_000, start: 1_000_000, rule: "15% since 3 June 2026, up from 10%. Quoted shares and your own home can be exempt, so check first." },
  { key: "solar", name: "Solar panels", per: "a year", max: 2_000_000, start: 600_000, rule: "Cost or loan repayments come off taxable income, up to LKR 600,000 a year." },
  { key: "donation", name: "Charity", per: "a year", max: 300_000, start: 75_000, rule: "Gifts to approved charities come off taxable income, up to LKR 75,000 or a third of it." },
];

// Small amounts get most of the slider's travel
const toPos = (v: number, max: number) => Math.pow(Math.min(1, v / max), 1 / 2.4) * 1000;
const stepAt = (v: number) => (v < 100_000 ? 1_000 : v < 1_000_000 ? 10_000 : 50_000);
const fromPos = (p: number, max: number) => {
  const v = max * Math.pow(p / 1000, 2.4);
  const step = stepAt(v);
  return Math.round(v / step) * step;
};

export function WholeYear({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const [open, setOpen] = useState<Array<keyof Extras>>([]);
  const year = useMemo(() => computeYear(profile), [profile]);
  const fields = FIELDS.filter((f) => f.hideFor !== profile.mode);
  const shown = fields.filter((f) => open.includes(f.key) || profile.extras[f.key] > 0);
  const set = (key: keyof Extras, v: number) =>
    onChange({ ...profile, extras: { ...profile.extras, [key]: v } });
  const rate = year.grossIncome > 0 ? year.totalTax / year.grossIncome : 0;

  return (
    <Chapter id="year">
      <Seen>
        <h2 className="display max-w-4xl text-5xl md:text-8xl">
          Your year is worth <b><Lkr value={year.totalTax} /></b> to the tax office
        </h2>
        <p className="mt-6 max-w-xl text-soft">
          Width is money you made. Height is the rate on it. So the painted area is your tax, to scale.
        </p>
        <Skyline blocks={year.blocks} />
      </Seen>

      <div className="mt-20 md:mt-28">
        <h3 className="display text-4xl md:text-6xl">What else came in?</h3>
        <div className="mt-6 flex flex-wrap gap-2">
          {fields.map((f) => {
            const on = shown.includes(f);
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setOpen((o) => (on ? o.filter((k) => k !== f.key) : [...o, f.key]));
                  set(f.key, on ? 0 : f.start);
                }}
                className={`min-h-11 cursor-pointer rounded-full border px-5 transition-colors ${
                  on ? "border-ink bg-ink text-ground" : "border-mute hover:border-ink"
                }`}
              >
                {f.name}
              </button>
            );
          })}
        </div>
        <div className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
          {shown.map((f) => (
            <div key={f.key}>
              <div className="flex items-baseline justify-between gap-4">
                <label htmlFor={`x-${f.key}`} className="text-soft">
                  {f.name}, {f.per}
                </label>
                <MoneyInput
                  id={`x-${f.key}`}
                  value={profile.extras[f.key]}
                  onChange={(v) => set(f.key, v)}
                  className="w-40 border-b border-line text-right text-xl font-medium focus:border-ink"
                />
              </div>
              <Slider
                hideLabel
                label={f.name}
                display={`LKR ${formatNumber(profile.extras[f.key])}`}
                min={0}
                max={1000}
                value={toPos(profile.extras[f.key], f.max)}
                onNudge={(d) => {
                  const v = profile.extras[f.key];
                  set(f.key, Math.min(f.max, Math.max(0, v + d * stepAt(v))));
                }}
                onChange={(p) => set(f.key, fromPos(p, f.max))}
              />
              <p className="text-[0.95rem] text-soft">{f.rule}</p>
            </div>
          ))}
        </div>
      </div>

      <Settlement year={year} rate={rate} />
    </Chapter>
  );
}

function Skyline({ blocks }: { blocks: SkylineBlock[] }) {
  const { ref, w } = useSize<HTMLDivElement>();
  const [pick, setPick] = useState<number | null>(null);
  const H = w < 600 ? 260 : 380;
  const total = blocks.reduce((s, b) => s + b.amount, 0);
  if (total <= 0) return <div ref={ref} className="mt-12 text-soft">Add some income to see it here.</div>;
  const Y = (r: number) => H - 40 - (r / 0.4) * (H - 60);
  const placed = blocks.map((b, i) => ({
    ...b,
    x: (blocks.slice(0, i).reduce((s, q) => s + q.amount, 0) / total) * w,
    width: (b.amount / total) * w,
  }));
  // One name per source, at the middle of its run
  const spans = placed.reduce<Array<{ source: SourceId; x: number; width: number }>>((acc, b) => {
    const prev = acc.at(-1);
    if (prev?.source === b.source) prev.width += b.width;
    else acc.push({ source: b.source, x: b.x, width: b.width });
    return acc;
  }, []);
  const chosen = pick === null ? null : placed[pick];

  return (
    <div className="mt-10">
      <p className="min-h-7" aria-live="polite">
        {chosen ? (
          <>
            {NAMES[chosen.source]}: LKR {formatNumber(chosen.amount)} at {formatShortPercent(chosen.rate, 0)} is{" "}
            <b className="font-medium">LKR {formatNumber(chosen.amount * chosen.rate)}</b> of tax
          </>
        ) : (
          <span className="text-soft">Touch a block to read it.</span>
        )}
      </p>
      <div ref={ref} className="mt-2" onPointerLeave={() => setPick(null)}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label="Income by source against the tax rate on each part">
            {placed.map((b, i) => {
              const h = H - 40 - Y(b.rate);
              return (
                <g key={i} onPointerEnter={() => setPick(i)} onPointerDown={() => setPick(i)}>
                  <rect x={b.x} y={0} width={b.width} height={H - 40} fill="transparent" />
                  <rect
                    className="glide"
                    x={b.x + 1}
                    y={Y(b.rate)}
                    width={Math.max(0.5, b.width - 2)}
                    height={h}
                    fill="var(--tax)"
                    opacity={pick === null || pick === i ? 1 : 0.45}
                  />
                  <rect x={b.x + 1} y={H - 38} width={Math.max(0.5, b.width - 2)} height="4" fill={b.rate === 0 ? "var(--keep)" : "var(--ink)"} />
                  {b.width > 44 && (
                    <text x={b.x + b.width / 2} y={Y(b.rate) - 8} textAnchor="middle" fontSize={w < 600 ? 14 : 18} fontWeight="500" fill="var(--ink)">
                      {b.rate === 0 ? "Tax-free" : formatShortPercent(b.rate, 0)}
                    </text>
                  )}
                </g>
              );
            })}
            {spans.filter((s) => s.width > NAMES[s.source].length * 7.4).map((s) => (
              <text key={s.source} x={s.x + s.width / 2} y={H - 12} textAnchor="middle" fontSize="15" fill="var(--soft)">
                {NAMES[s.source]}
              </text>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}

function Settlement({ year, rate }: { year: ReturnType<typeof computeYear>; rate: number }) {
  const refund = year.balance < -1;
  const owed = year.balance > 1;
  return (
    <Seen className="mt-24 md:mt-36">
      <h3 className="display max-w-4xl text-4xl md:text-6xl">
        {owed ? (
          <>You still owe <b><Lkr value={year.balance} /></b></>
        ) : refund ? (
          <>You can claim back <b><Lkr value={-year.balance} /></b></>
        ) : (
          <>Already settled. <b>Nothing left to pay</b></>
        )}
      </h3>
      <div className="mt-8 flex h-6 gap-0.5" aria-hidden>
        <div
          className="grow-x bg-ink transition-[width] duration-500"
          style={{ width: `${year.totalTax > 0 ? Math.min(100, (year.withheld / Math.max(year.totalTax, year.withheld)) * 100) : 0}%` }}
        />
        {owed && <div className="grow-x flex-1 rounded-r bg-tax" style={{ "--i": 6 } as React.CSSProperties} />}
      </div>
      <p className="mt-4 max-w-2xl text-soft">
        {year.withheld > 0
          ? `LKR ${formatNumber(year.withheld)} is taken before the money reaches you. `
          : "Nobody deducts tax for you along the way. "}
        {owed &&
          `Put aside ${formatShortPercent(year.balance / Math.max(1, year.grossIncome))} of what you make and the bill is covered. `}
        {refund ? "File a return to get it back. " : year.needsReturn ? "You need to file a return. " : "With only a salary, you do not need to file a return. "}
        Across everything you made, tax is {formatShortPercent(rate)}.
      </p>
      {year.sources.length > 1 && (
        <table className="mt-10 w-full max-w-2xl">
          <thead>
            <tr className="text-left text-soft">
              <th scope="col" className="pb-2 font-normal">Source</th>
              <th scope="col" className="pb-2 text-right font-normal">Made</th>
              <th scope="col" className="pb-2 text-right font-normal">Tax</th>
              <th scope="col" className="pb-2 text-right font-normal">Rate</th>
            </tr>
          </thead>
          <tbody>
            {year.sources.map((s) => (
              <tr key={s.source} className="border-t border-line">
                <th scope="row" className="py-3 text-left font-normal">{NAMES[s.source]}</th>
                <td className="py-3 pl-3 text-right">{formatNumber(s.gross)}</td>
                <td className="py-3 pl-3 text-right">{formatNumber(s.tax)}</td>
                <td className="py-3 pl-3 text-right font-medium">{formatShortPercent(s.tax / s.gross)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Seen>
  );
}
