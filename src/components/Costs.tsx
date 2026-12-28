"use client";

import React from "react";
import {
  Banknote, Bus, Car, CirclePlus, Clapperboard, CreditCard, Fuel, GraduationCap, HeartPulse, House, KeyRound, Landmark,  PiggyBank, Plug, Smartphone, TrendingUp, Umbrella, Users, Utensils, X,
  type LucideIcon,
} from "lucide-react";
import { COST_GROUPS, LOANS, loanCost, sumCosts, type Cost, type CostKind, type Loan } from "@/lib/costs";
import { formatNumber as n } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { Choice, MoneyInput, Slider } from "./ui";

export const COST_ICONS: Record<CostKind, LucideIcon> = {
  lease: KeyRound, car: Car, house: Landmark, loan: Banknote, card: CreditCard, home: House, food: Utensils, bills: Plug, phone: Smartphone, travel: Bus, fuel: Fuel,
  school: GraduationCap, health: HeartPulse, insurance: Umbrella, family: Users, fun: Clapperboard, saving: PiggyBank, other: CirclePlus,
};

/** All of your pay as one bar, and what is left of it. It follows every key and slide. */
export function PayBar({ d, salary, costs, on }: { d: Dict; salary: SalaryBreakdown; costs: Cost[]; on?: string }) {
  const left = salary.netMonthly - sumCosts(costs);
  const parts = [
    { id: "tax", value: salary.apitMonthly, c: "var(--tax)" },
    { id: "epf", value: salary.employeeEpfMonthly, c: "var(--epf)" },
    { id: "held", value: salary.otherDeductionsMonthly, c: "var(--mute)" },
    ...costs.map((k) => ({ id: k.id, value: k.value, c: "color-mix(in srgb, var(--vat), var(--ink))" })),
    { id: "left", value: Math.max(0, left), c: "var(--keep)" },
  ].filter((k) => k.value > 0.5);
  const owed = costs.reduce((s, c) => s + ((LOANS as readonly CostKind[]).includes(c.kind) ? c.value : 0), 0);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3" aria-live="polite">
        <span className="text-soft">{left < -0.5 ? d.home.shortBy : d.home.left}</span>
        <span className={`text-3xl font-semibold tracking-tight ${left < -0.5 ? "text-tax" : "text-keep"}`}>{n(Math.abs(left))}</span>
      </p>
      <div aria-hidden className="pay-bar">
        {parts.map((k) => (
          <i key={k.id} data-on={k.id === on} style={{ flexGrow: k.value, background: k.c }} />
        ))}
      </div>
      {owed > 0.5 && salary.netMonthly > 0 && <p className="mt-2 text-[0.95rem] text-soft">{d.costs.debt(n((owed / salary.netMonthly) * 100))}</p>}
    </div>
  );
}

/** Every kind of cost as a picture to tap. */
export function CostGrid({ d, costs, onPick }: { d: Dict; costs: Cost[]; onPick: (kind: CostKind) => void }) {
  return (
    <>
      {(Object.keys(COST_GROUPS) as Array<keyof typeof COST_GROUPS>).map((g) => (
        <section key={g}>
          <h3 className="mb-1.5 text-[0.95rem] text-soft">{d.costs.groups[g]}</h3>
          <ul className="cost-grid">
            {COST_GROUPS[g].map((kind) => {
              const Icon = COST_ICONS[kind];
              const mine = costs.filter((c) => c.kind === kind && !c.guess);
              return (
                <li key={kind}>
                  <button type="button" className="cost-tile" data-kind={kind} data-mine={mine.length > 0} onClick={() => onPick(kind)}>
                    <Icon aria-hidden className="h-6 w-6" strokeWidth={1.5} />
                    <span>{d.costs.kinds[kind]}</span>
                    {mine.length > 0 && <b>{n(sumCosts(mine))}</b>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Adds costs without leaving the river. */
export function AddCosts({ d, salary, costs, onPick, onAll, onClose }: { d: Dict; salary: SalaryBreakdown; costs: Cost[]; onPick: (kind: CostKind) => void; onAll: () => void; onClose: () => void }) {
  return (
    <section data-hold className="editor adder" aria-label={d.costs.edit}>
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-lg font-medium">{d.costs.edit}</h2>
        <button type="button" onClick={onClose} className="icon -mr-2 shrink-0" aria-label={d.ui.close}>
          <X className="h-6 w-6" strokeWidth={1.6} />
        </button>
      </div>
      <PayBar d={d} salary={salary} costs={costs} />
      <CostGrid d={d} costs={costs} onPick={onPick} />
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" className="ghost-pill" onClick={onAll}>
          <TrendingUp aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {d.plan.open}
        </button>
      </div>
    </section>
  );
}

/** What is owed, the rate and the time, turned into a payment a month. The rate may change on the way. */
export function LoanSums({ d, loan, onLoan }: { d: Dict; loan: Loan; onLoan: (l: Loan) => void }) {
  const l = d.costs.loan;
  const { interest, later } = loanCost(loan);
  const { then } = loan;
  return (
    <div className="grid gap-2.5">
      <label className="flex items-baseline justify-between gap-4">
        <span className="text-soft">{l.amount}</span>
        <MoneyInput value={loan.amount} onChange={(amount) => onLoan({ ...loan, amount })} className="w-36 border-b border-mute py-1 text-right text-xl font-semibold focus:border-ink" />
      </label>
      <Slider label={l.years} min={1} max={30} value={loan.years} display={l.time(loan.years)}
        onChange={(years) => onLoan({ ...loan, years, then: then && years > 1 ? { ...then, after: Math.min(then.after, years - 1) } : undefined })} />
      <Slider label={then ? l.first : l.rate} min={0} max={36} step={0.25} value={loan.rate} display={`${loan.rate}%`} onChange={(rate) => onLoan({ ...loan, rate })} />
      {loan.years > 1 && (
        <Choice label={l.rate} value={then ? "floats" : "fixed"} options={[{ id: "fixed", text: l.fixed }, { id: "floats", text: l.floats }]}
          onChange={(v) => onLoan({ ...loan, then: v === "floats" ? (then ?? { after: Math.min(3, loan.years - 1), rate: loan.rate + 2 }) : undefined })} />
      )}
      {then && (
        <>
          <Slider label={l.after} min={1} max={Math.max(2, loan.years - 1)} value={then.after} display={l.time(then.after)} onChange={(after) => onLoan({ ...loan, then: { ...then, after: Math.min(after, loan.years - 1) } })} />
          <Slider label={l.second} min={0} max={36} step={0.25} value={then.rate} display={`${then.rate}%`} onChange={(rate) => onLoan({ ...loan, then: { ...then, rate } })} />
        </>
      )}
      {loan.amount > 0 && (
        <div>
          <div aria-hidden className="pay-bar">
            <i style={{ flexGrow: loan.amount, background: "color-mix(in srgb, var(--vat), var(--ink))" }} />
            <i style={{ flexGrow: Math.max(0, interest), background: "var(--tax)" }} />
          </div>
          <p className="mt-2">{l.back(n(loan.amount + interest), n(interest))}</p>
          {then && later !== null && <p className="mt-1">{l.later(then.after, n(later))}</p>}
          <p className="mt-1 text-[0.95rem] text-soft">{l.bank}</p>
        </div>
      )}
    </div>
  );
}
