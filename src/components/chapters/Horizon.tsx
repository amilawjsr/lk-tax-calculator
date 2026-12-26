"use client";

import React, { useMemo, useState } from "react";
import { formatCompactLKR, formatNumber, formatShortPercent } from "@/lib/formatters";
import {
  breakEvenRaise,
  grossOf,
  projectHorizon,
  salaryOf,
  scaleProfile,
  type HorizonPoint,
  type Profile,
} from "@/lib/profile";
import { useSize } from "../hooks";
import { Chapter, Choice, Lkr, MoneyInput, Seen, Slider, Swatch } from "../ui";

/** Ten-year figures are estimates, so they are shown to three significant digits. */
function rough(v: number): number {
  if (v <= 0) return 0;
  const unit = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 2));
  return Math.round(v / unit) * unit;
}

/** Year 0 of the projection is tax year 2026/27 */
const BASE_YEAR = 2026;

const INFLATION = [
  { id: "5", text: "5% target" },
  { id: "6.1", text: "6.1% core" },
  { id: "9.4", text: "9.4% now" },
] as const;

export function Horizon({
  profile,
  inflation,
  onInflation,
}: {
  profile: Profile;
  inflation: number;
  onInflation: (v: number) => void;
}) {
  return (
    <Chapter id="ahead" night>
      <Budget profile={profile} />
      <Decade profile={profile} inflation={inflation} onInflation={onInflation} />
    </Chapter>
  );
}

function Budget({ profile }: { profile: Profile }) {
  const { ref, w } = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gross = grossOf(profile);
  const max = Math.max(700_000, gross * 1.25);
  const saving = useMemo(() => {
    return (g: number) => {
      const p = gross > 0 ? scaleProfile(profile, g / gross) : { ...profile, basic: g };
      return salaryOf(p, "now").apitMonthly - salaryOf(p, "2027").apitMonthly;
    };
  }, [profile, gross]);
  const mine = saving(gross);
  const points = useMemo(
    () => Array.from({ length: 141 }, (_, i) => ({ g: (i / 140) * max, s: saving((i / 140) * max) })),
    [saving, max]
  );
  const peak = Math.max(...points.map((p) => p.s), 1);
  const H = w < 600 ? 240 : 320;
  const X = (g: number) => (g / max) * w;
  const Y = (s: number) => H - 30 - (s / peak) * (H - 80);
  const line = points.map((p, i) => `${i ? "L" : "M"}${X(p.g)} ${Y(p.s)}`).join(" ");
  const focus = hover ?? gross;
  const fx = X(focus);
  const anchor = fx < 90 ? "start" : fx > w - 90 ? "end" : "middle";

  return (
    <Seen>
      <h2 className="display max-w-4xl text-5xl md:text-8xl">
        {mine > 1 ? (
          <>In April 2027, <b><Lkr value={mine} /></b> a month could come back</>
        ) : (
          <>April 2027 changes nothing at your income</>
        )}
      </h2>
      <p className="mt-6 max-w-xl text-soft">
        Budget 2027 lifts tax-free pay to LKR 162,500 a month and adds a 12% band. It is a proposal until
        Parliament passes it.
        {profile.mode === "foreign" && " For foreign-client income this assumes the 15% ceiling stays."}
      </p>
      <div
        ref={ref}
        className="mt-12 touch-pan-y"
        onPointerMove={(e) => {
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          setHover(Math.max(0, Math.min(max, (x / w) * max)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`Monthly tax saving under Budget 2027 by income. Largest saving LKR ${formatNumber(peak)}.`} className="overflow-visible">
            <g className="wipe">
              <path d={`${line} L${w} ${H - 30} L0 ${H - 30} Z`} fill="var(--keep)" opacity="0.18" />
              <path d={line} fill="none" stroke="var(--keep)" strokeWidth="3" strokeLinejoin="round" />
            </g>
            <line x1="0" x2={w} y1={H - 30} y2={H - 30} stroke="var(--line)" />
            <g className={hover === null ? "glide" : ""} style={{ transform: `translate(${fx}px, ${Y(saving(focus))}px)` }}>
              <circle r="8" fill="var(--ink)" stroke="var(--ground)" strokeWidth="2" />
              <text y="-20" textAnchor={anchor} fontSize="18" fontWeight="600" fill="var(--ink)">
                {hover === null ? "You" : `Saves ${formatNumber(saving(focus))}`}
              </text>
            </g>
            <text x="0" y={H - 6} fontSize="14" fill="var(--soft)">LKR 0</text>
            <text x={w / 2} y={H - 6} textAnchor="middle" fontSize="14" fill="var(--soft)">Monthly income{hover !== null && `: ${formatNumber(hover)}`}</text>
            <text x={w} y={H - 6} textAnchor="end" fontSize="14" fill="var(--soft)">{formatCompactLKR(max)}</text>
          </svg>
        )}
      </div>
    </Seen>
  );
}

function Decade({
  profile,
  inflation,
  onInflation,
}: {
  profile: Profile;
  inflation: number;
  onInflation: (v: number) => void;
}) {
  const [raise, setRaise] = useState(7);
  const [move, setMove] = useState<"stay" | "move">("stay");
  const [switchYear, setSwitchYear] = useState(3);
  const [switchBump, setSwitchBump] = useState(30);
  const [costs, setCosts] = useState(0);
  const [epfReturn, setEpfReturn] = useState(9);

  const points = useMemo(
    () =>
      projectHorizon(profile, {
        raise: raise / 100,
        inflation,
        switchYear: move === "move" ? switchYear : null,
        switchBump: switchBump / 100,
        epfReturn: epfReturn / 100,
        livingCosts: costs,
      }),
    [profile, raise, inflation, move, switchYear, switchBump, epfReturn, costs]
  );
  const still = useMemo(() => breakEvenRaise(profile, inflation), [profile, inflation]);
  const first = points[0];
  const last = points[points.length - 1];
  const change = first.net > 0 ? last.real / first.net - 1 : 0;
  const short = costs > 0 ? points.find((p) => p.costs > p.net) : undefined;
  const flat = Math.abs(change) < 0.015;

  return (
    <div className="mt-32 md:mt-52">
      <Seen>
        <h3 className="display max-w-4xl text-5xl md:text-8xl">
          {flat ? (
            <>In ten years you are <b>about where you are now</b></>
          ) : (
            <>In ten years you are <b>{formatShortPercent(Math.abs(change), 0)} {change > 0 ? "richer" : "poorer"}</b></>
          )}
        </h3>
        <p className="mt-6 max-w-2xl text-soft">
          Your account would show LKR {formatNumber(rough(last.net))} a month. In the shops it would buy what
          LKR {formatNumber(rough(last.real))} buys today. You need raises of{" "}
          <b className="font-medium text-ink">{formatShortPercent(still)}</b> a year just to stand still.
        </p>
        <DecadeChart points={points} costs={costs > 0} />
      </Seen>

      <div className="mt-10 grid gap-x-16 gap-y-8 md:grid-cols-3">
        <div>
          <Slider label="Yearly raise" display={`${raise}%`} min={0} max={25} value={raise} onChange={setRaise} />
          <Choice
            label="Job plans"
            value={move}
            onChange={setMove}
            options={[
              { id: "stay", text: "Stay put" },
              { id: "move", text: "Change jobs" },
            ]}
          />
          {move === "move" && (
            <div className="mt-4">
              <Slider label="When" display={`Year ${switchYear}`} min={1} max={9} value={switchYear} onChange={setSwitchYear} />
              <Slider label="Pay jump" display={`${switchBump}%`} min={5} max={100} step={5} value={switchBump} onChange={setSwitchBump} />
            </div>
          )}
        </div>
        <div>
          <Slider
            label="Inflation"
            display={formatShortPercent(inflation)}
            min={0}
            max={20}
            step={0.1}
            value={Number((inflation * 100).toFixed(1))}
            onChange={(v) => onInflation(v / 100)}
          />
          <Choice
            label="Inflation presets"
            value={String(Number((inflation * 100).toFixed(1)))}
            onChange={(v) => onInflation(Number(v) / 100)}
            options={[...INFLATION]}
          />
        </div>
        <div>
          <label htmlFor="costs" className="text-soft">Living costs a month, if you want them drawn</label>
          <MoneyInput
            id="costs"
            value={costs}
            onChange={setCosts}
            className="w-full border-b border-line py-2 text-2xl font-medium focus:border-ink"
          />
          {costs > 0 && (
            <p className="mt-3" aria-live="polite">
              {short
                ? short.year === 0
                  ? "They are already more than you take home."
                  : `They overtake your pay in year ${short.year}.`
                : "Your pay stays ahead of them for all ten years."}
            </p>
          )}
        </div>
      </div>

      {last.pot > 0 && <Pot points={points} rate={epfReturn} onRate={setEpfReturn} inflation={inflation} />}
    </div>
  );
}

function DecadeChart({ points, costs }: { points: HorizonPoint[]; costs: boolean }) {
  const { ref, w } = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = w < 600 ? 320 : 440;
  const pad = { l: 0, r: 0, t: 30, b: 34 };
  const top = Math.max(...points.map((p) => Math.max(p.net, costs ? p.costs : 0)), 1) * 1.05;
  const X = (y: number) => pad.l + 4 + (y / (points.length - 1)) * (w - 8);
  const Y = (v: number) => H - pad.b - (v / top) * (H - pad.t - pad.b);
  const path = (get: (p: HorizonPoint) => number) =>
    points.map((p, i) => `${i ? "L" : "M"}${X(p.year)} ${Y(get(p))}`).join(" ");
  const base = Y(0);
  const focus = points[hover ?? points.length - 1];

  return (
    <div className="mt-12">
      <div className="flex flex-wrap gap-x-8 gap-y-1 text-soft">
        <span className="font-medium text-ink">{hover === null ? "In ten years" : hover === 0 ? "Today" : `Year ${hover}, ${BASE_YEAR + hover}/${String(BASE_YEAR + hover + 1).slice(2)}`}</span>
        <span className="flex items-center gap-2"><i aria-hidden className="h-[3px] w-5 bg-ink" />On paper {formatNumber(rough(focus.net))}</span>
        <span className="flex items-center gap-2"><Swatch kind="keep" />In today&apos;s money {formatNumber(rough(focus.real))}</span>
        {costs && <span className="flex items-center gap-2"><i aria-hidden className="h-[3px] w-5 bg-tax" />Living costs {formatNumber(rough(focus.costs))}</span>}
        <span>Tax takes {formatShortPercent(focus.effectiveRate)}</span>
      </div>
      <div
        ref={ref}
        className="mt-4 touch-pan-y"
        onPointerMove={(e) => {
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          setHover(Math.max(0, Math.min(points.length - 1, Math.round((x / w) * (points.length - 1)))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label="Take-home pay over ten years, on paper and in today's money" className="overflow-visible">
            <line x1="0" x2={w} y1={Y(points[0].net)} y2={Y(points[0].net)} stroke="var(--soft)" strokeWidth="1.5" strokeDasharray="6 4" />
            <g className="wipe">
              <path className="glide" d={`${path((p) => p.real)} L${X(points.length - 1)} ${base} L${X(0)} ${base} Z`} fill="var(--keep)" opacity="0.85" />
              <path className="glide" d={path((p) => p.net)} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
              {costs && <path className="glide" d={path((p) => p.costs)} fill="none" stroke="var(--tax)" strokeWidth="3" strokeLinejoin="round" />}
            </g>
            <text x="8" y={Y(points[0].net) + 22} fontSize="15" fill="var(--ink)">Today, {formatCompactLKR(points[0].net)}</text>
            {hover !== null && <line x1={X(hover)} x2={X(hover)} y1={pad.t} y2={base} stroke="var(--ink)" />}
            <circle cx={X(focus.year)} cy={Y(focus.net)} r="6" fill="var(--ink)" stroke="var(--ground)" strokeWidth="2" />
            <circle cx={X(focus.year)} cy={Y(focus.real)} r="6" fill="var(--keep)" stroke="var(--ground)" strokeWidth="2" />
            {points.filter((p) => p.year % (w < 600 ? 5 : 2) === 0).map((p) => (
              <text
                key={p.year}
                x={X(p.year)}
                y={H - 8}
                fontSize="14"
                fill="var(--soft)"
                textAnchor={p.year === 0 ? "start" : p.year === points.length - 1 ? "end" : "middle"}
              >
                {p.year === 0 ? "Now" : BASE_YEAR + p.year}
              </text>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}

function Pot({
  points,
  rate,
  onRate,
  inflation,
}: {
  points: HorizonPoint[];
  rate: number;
  onRate: (v: number) => void;
  inflation: number;
}) {
  const last = points[points.length - 1];
  const grown = last.pot - last.paidIn;
  const bars = points.slice(1);
  return (
    <Seen className="mt-28 md:mt-44">
      <div className="grid gap-12 md:grid-cols-[2fr_3fr] md:items-end md:gap-20">
        <div>
          <h3 className="display text-4xl md:text-6xl">
            Meanwhile, <b><Lkr value={rough(last.pot)} /></b> builds up unseen
          </h3>
          <p className="mt-6 text-soft">
            That is ten years of EPF and ETF, not counting what you already have. LKR {formatNumber(rough(grown))} of it
            is interest. In today&apos;s money it is worth LKR{" "}
            {formatNumber(rough(last.pot / Math.pow(1 + inflation, points.length - 1)))}.
          </p>
          <div className="mt-6">
            <Slider label="Yearly interest" display={`${rate}%`} min={0} max={15} step={0.25} value={rate} onChange={onRate} />
            <p className="text-[0.95rem] text-soft">EPF paid 10.75% for 2025, 11% for 2024 and 13% for 2023.</p>
          </div>
        </div>
        <div>
          <div className="flex h-72 items-end gap-2 md:h-96 md:gap-3" role="img" aria-label={`Savings pot by year, reaching LKR ${formatNumber(last.pot)}`}>
            {bars.map((p, i) => (
              <div key={p.year} className="flex h-full flex-1 flex-col justify-end gap-0.5">
                <div
                  className="w-full rounded-t bg-ink transition-[height] duration-700"
                  style={{ height: `${((p.pot - p.paidIn) / last.pot) * 100}%`, transitionDelay: `${i * 30}ms` }}
                />
                <div
                  className="w-full bg-epf transition-[height] duration-700"
                  style={{ height: `${(p.paidIn / last.pot) * 100}%`, transitionDelay: `${i * 30}ms` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-[0.95rem] text-soft">
            <span>Year 1</span>
            <span className="flex gap-5">
              <span className="flex items-center gap-2"><Swatch kind="epf" />Paid in</span>
              <span className="flex items-center gap-2"><Swatch kind="ink" />Interest</span>
            </span>
            <span>Year 10</span>
          </div>
        </div>
      </div>
    </Seen>
  );
}
