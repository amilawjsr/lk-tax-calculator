"use client";

import React, { useState } from "react";
import { ArrowRight, Banknote, Briefcase, Building2, ChartPie, ChevronDown, Columns2, Gift, Globe, Landmark, Laptop, PiggyBank, Trash2, TrendingUp, type LucideIcon } from "lucide-react";
import { LOAN_START, LOANS, loanCost, MAX_COSTS, pickCost, type Cost, type CostKind } from "@/lib/costs";
import { formatCompactLKR as short, formatShortPercent as pct } from "@/lib/formatters";
import { comparePaths, debtFree, FAR, HORIZONS, OUTLOOKS, realOf, RISES, runsOut, savedOf, whereItWent, type Plan, type Rise } from "@/lib/future";
import type { Dict } from "@/lib/i18n";
import { grossOf, withGross, type Extras, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { COST_ICONS, CostGrid, LoanSums, PayBar } from "./Costs";
import { Flag, Screen } from "./Place";
import { aheadOf, awayNote, costName, futures, lifeCap, livesAhead, rangeTitle, type StageId, type Tuning } from "./stages";
import { MoneyInput, Rich, Slider } from "./ui";

type Source = Rise | "bonus";
const SOURCE_ICONS: Record<Source, LucideIcon> = { bonus: Gift, rentMonthly: Building2, local: Laptop, foreign: Globe, dividends: ChartPie };
const field = "w-28 shrink-0 border-b border-mute py-1 text-right text-xl font-semibold sm:w-36 focus:border-ink";

/** One line of the plan: a picture, a name, an amount, and more under it when opened */
function Line({ icon: Icon, name, note, more, moreName, open, children }: { icon: LucideIcon; name: React.ReactNode; note?: string; more?: React.ReactNode; moreName?: string; open?: boolean; children: React.ReactNode }) {
  const [shown, setShown] = useState(!!open);
  return (
    <li className="border-b border-line py-3">
      <div className="flex items-center gap-3">
        <Icon aria-hidden className="h-6 w-6 shrink-0 text-soft" strokeWidth={1.5} />
        <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
          {name}
          {note && <span className="block text-[0.95rem] text-soft">{note}</span>}
        </span>
        {children}
        {more && (
          <button type="button" className="icon -mx-2 shrink-0" aria-expanded={shown} aria-label={moreName} title={moreName} onClick={() => setShown(!shown)}>
            <ChevronDown className={`h-5 w-5 transition-transform ${shown ? "rotate-180" : ""}`} strokeWidth={1.75} />
          </button>
        )}
      </div>
      {more && shown && <div className="mt-3 grid gap-3 pl-9">{more}</div>}
    </li>
  );
}

/** Bars side by side, the longest one full width */
function Bars({ rows }: { rows: Array<{ id: string; name: React.ReactNode; value: number; show: string; colour: string; strong?: boolean }> }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.id}>
          <p className={`flex items-baseline justify-between gap-3 ${r.strong ? "font-semibold" : ""}`}>
            <span className="flex min-w-0 items-center gap-2">{r.name}</span>
            <span className="whitespace-nowrap">{r.show}</span>
          </p>
          <div aria-hidden className="plan-bar">
            <i style={{ width: `${(Math.max(0, r.value) / max) * 100}%`, background: r.colour }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Everything that comes in, goes out and is saved, and where it leads. Each change redraws the years ahead. */
export function PlanScreen({ d, profile, salary, costs, own, tuning, today, onProfile, onCosts, onTune, onGo, onPlans, onClose }: {
  d: Dict;
  profile: Profile;
  salary: SalaryBreakdown;
  costs: Cost[];
  own: boolean;
  tuning: Tuning;
  today: Date | null;
  onProfile: (p: Profile) => void;
  onCosts: (list: Cost[] | null) => void;
  onTune: (patch: Partial<Tuning>) => void;
  onGo: (id: StageId) => void;
  onPlans: () => void;
  onClose: () => void;
}) {
  const w = d.plan;
  const { plan } = tuning;
  const [fresh, setFresh] = useState<string | null>(null);
  const employee = profile.mode === "employee";
  const set = (patch: Partial<Plan>) => onTune({ plan: { ...plan, ...patch } });
  const extra = (key: keyof Extras, v: number) => onProfile({ ...profile, extras: { ...profile.extras, [key]: v } });
  const saved = savedOf(profile, plan);
  const setSaved = (amount: number, rate: number) => {
    set({ saved: amount, rate });
    extra("interest", Math.round(amount * rate));
  };
  const sources = (["bonus", ...RISES] as Source[]).filter((k) => employee || (k !== "bonus" && k !== "foreign"));
  const mine = sources.filter((k) => profile.extras[k] > 0 || k === fresh);
  const change = (id: string, patch: Partial<Cost>) => onCosts(costs.map((k) => (k.id === id ? { ...k, guess: undefined, ...patch } : k)));

  const ahead = aheadOf(tuning);
  const all = futures(profile, costs, tuning);
  const list = all.mid;
  const top = Math.max(...list.map((y) => (Math.max(0, y.cash) + y.pot) / y.prices), 1);
  const calendar = (k: number) => (today ? String(today.getFullYear() + k) : `+${k}`);
  const clear = debtFree(costs);
  const went = whereItWent(list, plan.years);
  const out = runsOut(list.slice(0, plan.years + 1));
  const parts = [
    { id: "living", value: went.living, colour: "color-mix(in srgb, var(--vat), var(--ink))" },
    { id: "tax", value: went.tax, colour: "var(--tax)" },
    { id: "epf", value: went.epf, colour: "var(--epf)" },
    { id: "loans", value: went.loans, colour: "var(--vat)" },
    { id: "interest", value: went.interest, colour: "var(--tax)" },
    { id: "kept", value: went.kept, colour: "var(--keep)" },
  ] as const;
  const ways = comparePaths(profile, costs, plan, ahead, plan.years).map((k) => ({ id: k.id, value: realOf(k.end).all }));
  const best = Math.max(...ways.map((k) => k.value));
  const lives = livesAhead(profile, costs, tuning);
  const here = lives.findIndex((l) => l.id === "LK");
  const shown = lives.filter((_, i) => i < 5 || i === here);

  return (
    <Screen d={d} title={w.open} onClose={onClose}>
      <div className="plan">
        <div className="plan-top">
        <div className="plan-ahead">
          <p className="text-2xl font-light leading-tight [&_b]:font-semibold" aria-live="polite">
            <Rich text={rangeTitle(all, plan.years, today, d)} />
          </p>
          <div aria-hidden className="plan-chart">
            {list.map((y) => (
              <span key={y.year} data-off={y.year > plan.years}>
                <i style={{ height: `${(Math.max(0, y.cash) / y.prices / top) * 100}%`, background: "var(--keep)" }} />
                <i style={{ height: `${(y.pot / y.prices / top) * 100}%`, background: "var(--epf)" }} />
              </span>
            ))}
          </div>
          <p aria-hidden className="flex justify-between text-[0.9rem] text-soft">
            <span>{calendar(0)}</span>
            <span>{calendar(FAR)}</span>
          </p>
          <div role="group" aria-label={w.years} className="plan-steps">
            {HORIZONS.map((h) => {
              const v = realOf(list[h]).all;
              return (
                <button key={h} type="button" aria-pressed={h === plan.years} onClick={() => set({ years: h })}>
                  <span>{w.span(h)}</span>
                  <b className={list[h].cash < -1 ? "text-tax" : ""}>{short(Math.round(v))}</b>
                </button>
              );
            })}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem]">
            {(["cash", "pot"] as const).map((k) => (
              <li key={k} className="flex items-center gap-2">
                <i aria-hidden className="h-3 w-3 rounded-full" style={{ background: k === "cash" ? "var(--keep)" : "var(--epf)" }} />
                {w[k]}
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <h3 className="mb-2 text-soft">{d.range.row}</h3>
            <Bars rows={OUTLOOKS.map((o) => {
              const v = realOf(all[o][plan.years]).all;
              return { id: o, name: d.range[o], value: v, show: short(Math.round(v)), colour: o === "bad" ? "var(--tax)" : o === "good" ? "var(--keep)" : "var(--ink)", strong: o === "mid" };
            })} />
          </div>
          <button type="button" className="ghost-pill mt-4" onClick={onPlans}>
            <Columns2 aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {d.plans.open}
          </button>
          <p className="mt-2 text-[0.95rem] text-soft">
            {w.note} {clear !== null && w.clear(calendar(clear))}
          </p>
        </div>

        <div className="plan-lines">
          <section>
            <h3>{w.in}</h3>
            <ul>
              <Line icon={Briefcase} name={employee ? w.salary : d.source.foreign} note={w.aMonth} moreName={`${w.salary}, ${w.rise}`} open
                more={<Slider label={w.rise} min={0} max={25} step={0.5} value={tuning.raise * 100} display={pct(tuning.raise)} onChange={(v) => onTune({ raise: v / 100 })} />}>
                <MoneyInput label={w.salary} value={grossOf(profile)} onChange={(v) => onProfile(withGross(profile, v))} className={field} />
              </Line>
              {mine.map((k) => {
                const name = d.sheet[k][0];
                const rise = k === "bonus" ? null : (plan.rises[k] ?? tuning.longPrices);
                return (
                  <Line key={k} icon={SOURCE_ICONS[k]} name={name} note={d.sheet[k][1]} open={k === fresh} moreName={`${name}, ${w.rise}`}
                    more={rise !== null && <Slider label={w.rise} min={0} max={25} step={0.5} value={rise * 100} display={pct(rise)} onChange={(v) => set({ rises: { ...plan.rises, [k]: v / 100 } })} />}>
                    <MoneyInput focus={k === fresh} label={name} value={profile.extras[k]} onChange={(v) => extra(k, v)} className={field} />
                  </Line>
                );
              })}
            </ul>
            {mine.length < sources.length && (
              <ul className="cost-grid mt-3">
                {sources.filter((k) => !mine.includes(k)).map((k) => {
                  const Icon = SOURCE_ICONS[k];
                  return (
                    <li key={k}>
                      <button type="button" className="cost-tile" data-source={k} onClick={() => setFresh(k)}>
                        <Icon aria-hidden className="h-6 w-6" strokeWidth={1.5} />
                        <span>{d.source[k === "rentMonthly" ? "rent" : k]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h3>{w.now}</h3>
            <ul>
              <Line icon={PiggyBank} name={w.saved} moreName={`${w.saved}, ${w.earns}`} open
                more={<Slider label={w.earns} min={1} max={20} step={0.25} value={plan.rate * 100} display={pct(plan.rate, 2)} onChange={(v) => setSaved(saved, v / 100)} />}>
                <MoneyInput label={w.saved} value={saved} onChange={(v) => setSaved(v, plan.rate)} className={field} />
              </Line>
              <Line icon={Landmark} name={w.potNow}>
                <MoneyInput label={w.potNow} value={plan.pot} onChange={(pot) => set({ pot })} className={field} />
              </Line>
              <Line icon={TrendingUp} name={d.ui.prices} moreName={d.ui.prices} open
                more={<Slider hideLabel label={d.ui.prices} min={0} max={20} step={0.1} value={tuning.longPrices * 100} display={pct(tuning.longPrices)} onChange={(v) => onTune({ longPrices: v / 100 })} />}>
                <span className="text-xl font-semibold">{pct(tuning.longPrices)}</span>
              </Line>
            </ul>
          </section>

          <section>
            <h3>{d.costs.title}</h3>
            <PayBar d={d} salary={salary} costs={costs} on={costs.some((c) => c.id === fresh) ? fresh! : undefined} />
            <ul className="mt-2">
              {costs.map((k) => {
                const start = LOAN_START[k.kind];
                const debt = (LOANS as readonly CostKind[]).includes(k.kind);
                const name = costName(k, d);
                return (
                  <Line key={k.id} icon={COST_ICONS[k.kind]} open={k.id === fresh && !!start} moreName={`${name}, ${d.costs.loan.find}`}
                    note={debt && !k.loan ? (start ? w.endless : w.always) : k.loan ? w.until(calendar(k.loan.years)) : undefined}
                    name={
                      <input value={k.name ?? name} onFocus={(e) => e.target.select()} onChange={(e) => change(k.id, { name: e.target.value.slice(0, 40) })} onBlur={(e) => !e.target.value.trim() && change(k.id, { name: undefined })}
                        aria-label={d.costs.name} className="w-full min-w-0 bg-transparent py-1 text-lg outline-none" />
                    }
                    more={
                      start &&
                      (k.loan ? (
                        <LoanSums d={d} loan={k.loan} onLoan={(loan) => change(k.id, { loan, value: Math.round(loanCost(loan).monthly) })} />
                      ) : (
                        <button type="button" className="ghost-pill justify-self-start" onClick={() => change(k.id, { loan: start, value: Math.round(loanCost(start).monthly) })}>
                          <Banknote aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {d.costs.loan.find}
                        </button>
                      ))
                    }
                  >
                    <MoneyInput focus={k.id === fresh} label={`${name}, ${d.costs.amount}`} value={k.value} onChange={(value) => change(k.id, { value, loan: undefined })} className={field.replace("w-28", "w-24")} />
                    <button type="button" className="icon -mx-2 shrink-0" aria-label={d.costs.remove(name)} onClick={() => onCosts(costs.filter((x) => x.id !== k.id))}>
                      <Trash2 className="h-5 w-5 text-soft" strokeWidth={1.6} />
                    </button>
                  </Line>
                );
              })}
            </ul>
            <h4 className="mb-3 mt-5 text-soft">{costs.length < MAX_COSTS ? d.costs.add : d.costs.full}</h4>
            {costs.length < MAX_COSTS && (
              <div className="grid gap-4">
                <CostGrid d={d} costs={costs}
                  onPick={(kind) => {
                    const made = pickCost(costs, kind, d.costs.kinds[kind]);
                    setFresh(made.id);
                    onCosts(made.list);
                  }}
                />
              </div>
            )}
            {own && (
              <button type="button" className="mt-4 cursor-pointer text-soft underline underline-offset-4" onClick={() => onCosts(null)}>
                {d.costs.reset}
              </button>
            )}
          </section>
        </div>

        </div>
        <div className="plan-ends">
          <section>
            <h3>{w.goes(plan.years)}</h3>
            <Bars rows={parts.filter((k) => k.value > 0.5).map((k) => ({ ...k, name: w.parts[k.id], show: short(Math.round(k.value)) }))} />
            {out !== null && <p className="mt-3 text-tax">{w.shortfall(calendar(out))}</p>}
          </section>
          <section>
            <h3>{d.stage.paths}</h3>
            <Bars rows={ways.map((k) => ({ ...k, name: d.contract[k.id === "job" ? "employee" : k.id], show: short(Math.round(k.value)), colour: k.value === best ? "var(--keep)" : "var(--mute)", strong: k.value === best }))} />
            <p className="mt-3 text-[0.95rem] text-soft">{w.waysNote}</p>
            <button type="button" className="ghost-pill mt-3" onClick={() => onGo("paths")}>
              {w.look} <ArrowRight aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </section>
          <section>
            <h3>{d.stage.away}</h3>
            <Bars rows={shown.map((l) => ({ id: l.id, value: l.short ? 0 : l.cash + l.pot, name: <><Flag id={l.id} /> {d.place[l.id]}</>, show: lifeCap(l, d), colour: l.id === "LK" ? "var(--ink)" : "var(--keep)", strong: l.id === "LK" }))} />
            <p className="mt-3 text-[0.95rem] text-soft">{awayNote(profile, tuning, d)}</p>
            <button type="button" className="ghost-pill mt-3" onClick={() => onGo("away")}>
              {w.look} <ArrowRight aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </section>
        </div>
        <p className="col-span-full text-[0.95rem] text-soft">
          {d.costs.kept}. {d.ui.advice}
        </p>
      </div>
    </Screen>
  );
}
