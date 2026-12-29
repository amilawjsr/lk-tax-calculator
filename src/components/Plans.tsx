"use client";

import React, { useState } from "react";
import { Check, Save, Trash2 } from "lucide-react";
import { sumCosts } from "@/lib/costs";
import { keep, kept } from "@/lib/device";
import { formatCompactLKR as short, formatNumber as n } from "@/lib/formatters";
import { projectPlan, realOf } from "@/lib/future";
import type { Dict } from "@/lib/i18n";
import { salaryOf, type Profile } from "@/lib/profile";
import { readSlots, writeSlots, type SavedPlan, type Slots } from "@/lib/saved";
import { Screen } from "./Place";
import { aheadOf, costsOf, DEFAULT_TUNING, settled, type Tuning } from "./stages";

const tuningOf = (s: SavedPlan): Tuning => ({ ...DEFAULT_TUNING, costs: s.costs, plan: s.plan, ...(s.raise !== undefined && { raise: s.raise }), ...(s.longPrices !== undefined && { longPrices: s.longPrices }) });

/** What a plan comes to, all looked at the same number of years ahead */
function sums(profile: Profile, choices: Tuning, years: number) {
  const net = salaryOf(profile).netMonthly;
  const t = settled(choices, net);
  const costs = costsOf(t, net);
  const spent = sumCosts(costs);
  return { net, costs: spent, left: net - spent, later: realOf(projectPlan(profile, costs, t.plan, aheadOf(t), years)[years]).all };
}
const ROWS = ["net", "costs", "left", "later"] as const;
const COLOURS = ["var(--ink)", "var(--keep)", "var(--epf)"];

/** Your numbers now, next to one or two you saved. */
export function Plans({ d, profile, choices, onUse, onClose }: { d: Dict; profile: Profile; choices: Tuning; onUse: (p: Profile, patch: Partial<Tuning>) => void; onClose: () => void }) {
  const w = d.plans;
  const [slots, setSlots] = useState<Slots>(() => readSlots(kept("plans")));
  const put = (i: number, s: SavedPlan | null) => {
    const list = slots.map((k, j) => (j === i ? s : k)) as Slots;
    setSlots(list);
    keep("plans", writeSlots(list));
  };
  const { years } = choices.plan;
  const shown = [{ name: w.now, ...sums(profile, choices, years) }, ...slots.flatMap((s, i) => (s ? [{ name: s.name || w.names[i], ...sums(s.profile, tuningOf(s), years) }] : []))];
  const colour = (i: number) => COLOURS[i === 0 ? 0 : slots[0] ? i : 2];
  return (
    <Screen d={d} title={w.title} onClose={onClose}>
      <p className="mx-3 mt-1 max-w-[60ch] text-soft">{w.note}</p>
      <div className="plans">
        <ul className="plan-slots">
          {slots.map((s, i) => (
            <li key={i} data-full={!!s}>
              <span className="flex items-center gap-3">
                <i aria-hidden className="h-4 w-4 shrink-0 rounded-full" style={{ background: COLOURS[i + 1] }} />
                {s ? (
                  <input value={s.name} maxLength={24} aria-label={w.name} placeholder={w.names[i]} onChange={(e) => put(i, { ...s, name: e.target.value })} className="min-w-0 flex-1 border-b border-line bg-transparent text-xl font-semibold outline-none focus:border-ink" />
                ) : (
                  <b className="text-xl">{w.names[i]}</b>
                )}
                {s && (
                  <button type="button" className="icon" aria-label={`${w.drop}: ${s.name || w.names[i]}`} title={w.drop} onClick={() => put(i, null)}>
                    <Trash2 className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                )}
              </span>
              <span className="mt-3 flex flex-wrap gap-2">
                {s && (
                  <button type="button" className="pill" onClick={() => onUse(s.profile, { ...tuningOf(s), ...keepLook(choices) })}>
                    <Check aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {w.use}
                  </button>
                )}
                <button type="button" className={s ? "ghost-pill" : "pill"} onClick={() => put(i, { name: s?.name ?? w.names[i], profile, costs: choices.costs, plan: choices.plan, raise: choices.raise, longPrices: choices.longPrices })}>
                  <Save aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {s ? w.again : w.save}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="plan-rows">
          {ROWS.map((r) => {
            const top = Math.max(...shown.map((s) => Math.abs(s[r])), 1);
            return (
              <section key={r}>
                <h3>{typeof w.rows[r] === "function" ? w.rows.later(years) : (w.rows[r] as string)}</h3>
                <ul className="grid gap-2">
                  {shown.map((s, i) => (
                    <li key={i}>
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate">{s.name}</span>
                        <b className={`whitespace-nowrap text-lg ${s[r] < -0.5 ? "text-tax" : ""}`}>{r === "later" ? short(Math.round(s[r])) : n(s[r])}</b>
                      </p>
                      <div aria-hidden className="plan-bar">
                        <i style={{ width: `${(Math.abs(s[r]) / top) * 100}%`, background: s[r] < -0.5 ? "var(--tax)" : colour(i) }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </Screen>
  );
}

/** Using a plan changes the money, and leaves the countries and the rest of the view as they were */
const keepLook = ({ place, usState, group, sort, measure, side, lifeGroup, item, itemPrice, itemSize, bill, outlook, worked, moving, facts }: Tuning): Partial<Tuning> => ({ place, usState, group, sort, measure, side, lifeGroup, item, itemPrice, itemSize, bill, outlook, worked, moving, facts });
