"use client";

import React, { useState } from "react";
import { ArrowRight, Plus, Trash2, X } from "lucide-react";
import { COST_IDS, MAX_COSTS, newCost, sumCosts, vatOf, type Cost, type CostKind } from "@/lib/costs";
import { formatNumber as n } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import { grossForNet, grossOf, regimeIdFor, withGross, type Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { TAX_REGIMES } from "@/lib/tax-regimes";
import { Screen } from "./Place";
import type { DotKind, Tile } from "./stage/scenes";
import { costName, rough, type StageId } from "./stages";
import { Choice, MoneyInput, SalarySlider, Slider } from "./ui";

const colourOf = (k: DotKind) => (k === "cost" ? "color-mix(in srgb, var(--vat), var(--ink))" : `var(--${k === "other" ? "mute" : k})`);

/** These follow from the rest, so there is nothing to type */
const FIXED = ["tax", "epf", "held", "left", "more"];

/** The words at the end of a stream. Tapping them, or the stream, opens it. */
export function StreamLabel({ tile: k, on, onOpen }: { tile: Tile; on: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="stream"
      data-id={k.id}
      data-align={k.align}
      data-line={k.h < 42}
      data-edit={!FIXED.includes(k.id)}
      data-on={on}
      style={{ left: k.x, top: k.y, width: k.w, height: k.h, "--c": colourOf(k.kind) } as React.CSSProperties}
    >
      <span className="stream-name">{k.name}</span>
      <span className="stream-figure">
        {k.figure}
      </span>
      {k.sub && k.h >= 58 && <span className="stream-sub">{k.sub}</span>}
    </button>
  );
}

/** What a stream is, in one plain sentence. */
export function tellOf(id: string, p: Profile, b: SalaryBreakdown, costs: Cost[], d: Dict): string {
  const say = d.home.tell;
  const free = n(TAX_REGIMES[regimeIdFor(p.mode, p.year)].monthlyRelief);
  const left = b.netMonthly - sumCosts(costs);
  if (id === "tax") return b.apitMonthly > 0.5 ? say.tax(free) : say.noTax(free);
  if (id === "left") return left < -0.5 ? say.short : say.left(rough(left * 12, d));
  if (id === "earn" || id === "epf" || id === "hand" || id === "held") return say[id];
  const cost = costs.find((c) => c.id === id);
  const vat = cost ? vatOf(cost) : costs.reduce((s, c) => s + vatOf(c), 0);
  return vat > 0.5 ? say.cost(n(vat)) : say.noVat;
}

const INSIDE: Record<string, StageId> = { earn: "payday", tax: "bands", epf: "pot", held: "payday", hand: "living", left: "decade" };

/** Changes one stream while the river answers behind it. */
export function StreamEditor({ d, tile, profile, salary, costs, onProfile, onCosts, onExtras, onGo, onClose }: {
  d: Dict;
  tile: Tile;
  profile: Profile;
  salary: SalaryBreakdown;
  costs: Cost[];
  onProfile: (p: Profile) => void;
  onCosts: (list: Cost[]) => void;
  onExtras: () => void;
  onGo: (id: StageId) => void;
  onClose: () => void;
}) {
  const cost = costs.find((c) => c.id === tile.id);
  const change = (patch: Partial<Cost>) => onCosts(costs.map((c) => (c.id === tile.id ? { ...c, ...patch } : c)));
  const pay = tile.id === "earn" ? grossOf(profile) : tile.id === "hand" ? salary.netMonthly : null;
  const setPay = (v: number) => v > 0 && onProfile(withGross(profile, tile.id === "hand" ? Math.round(grossForNet(profile, v)) : v));
  const value = cost?.value ?? pay;
  const inside = cost ? (cost.vat ? "shop" : "living") : INSIDE[tile.id];
  return (
    <section data-hold className="editor" aria-label={tile.name} style={{ "--c": colourOf(tile.kind) } as React.CSSProperties}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="h-3 w-3 shrink-0 rounded-full bg-[var(--c)]" />
        {cost ? (
          <input
            value={cost.name ?? costName(cost, d)}
            onChange={(e) => change({ name: e.target.value.slice(0, 40) })}
            onBlur={(e) => !e.target.value.trim() && change({ name: undefined })}
            aria-label={d.costs.name}
            className="min-w-0 flex-1 border-b border-dashed border-mute bg-transparent py-1 text-lg outline-none focus:border-ink"
          />
        ) : (
          <h2 className="min-w-0 flex-1 text-lg">{tile.name}</h2>
        )}
        {cost && (
          <button type="button" className="icon shrink-0" aria-label={d.costs.remove(costName(cost, d))} onClick={() => { onClose(); onCosts(costs.filter((c) => c !== cost)); }}>
            <Trash2 className="h-5 w-5" strokeWidth={1.6} />
          </button>
        )}
        <button type="button" onClick={onClose} className="icon -mr-2 shrink-0" aria-label={d.ui.close}>
          <X className="h-6 w-6" strokeWidth={1.6} />
        </button>
      </div>
      {value === null ? (
        <p className="text-4xl font-semibold tracking-tight">{tile.figure}</p>
      ) : (
        <>
          <MoneyInput label={tile.name} value={Math.round(value)} onChange={cost ? (v) => change({ value: v }) : setPay} className="w-full border-b-2 border-line pb-1 text-4xl font-semibold tracking-tight focus:border-ink" />
          {cost ? (
            <Slider label={d.costs.amount} hideLabel min={0} max={Math.max(20_000, Math.ceil(salary.netMonthly / 10_000) * 10_000)} step={500} value={cost.value} display={n(cost.value)} onChange={(v) => change({ value: v })} />
          ) : (
            <SalarySlider label={d.ui.income} display={d.ui.aMonth} gross={grossOf(profile)} onChange={(v) => onProfile(withGross(profile, v))} />
          )}
        </>
      )}
      <p className="text-soft">{tellOf(tile.id, profile, salary, costs, d)}</p>
      {cost && (
        <div>
          <p className="text-[0.95rem]">{d.costs.vat}</p>
          <Choice label={d.costs.vat} value={String(cost.vat)} onChange={(v) => change({ vat: Number(v) })} options={["0", "0.5", "1"].map((id, i) => ({ id, text: d.costs.levels[i] }))} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {tile.id === "earn" && (
          <button type="button" className="pill" onClick={onExtras}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {d.ui.addIncome}
          </button>
        )}
        {inside && (
          <button type="button" className="ghost-pill" onClick={() => onGo(inside)}>
            {d.costs.open} <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
        )}
      </div>
    </section>
  );
}

/** Every cost in one list, to fill in quickly. */
export function CostsScreen({ d, costs, own, net, onCosts, onClose }: { d: Dict; costs: Cost[]; own: boolean; net: number; onCosts: (list: Cost[] | null) => void; onClose: () => void }) {
  const [fresh, setFresh] = useState<string | null>(null);
  const c = d.costs;
  const left = net - sumCosts(costs);
  const add = (kind: CostKind) => {
    const made = newCost(kind, 0);
    setFresh(made.id);
    onCosts([...costs, made]);
  };
  const change = (id: string, patch: Partial<Cost>) => onCosts(costs.map((k) => (k.id === id ? { ...k, ...patch } : k)));
  return (
    <Screen d={d} title={c.title} onClose={onClose}>
      <div className="mx-auto w-full max-w-2xl px-3">
        <div className="sticky top-0 z-10 -mx-3 flex items-baseline justify-between bg-ground px-3 py-4">
          <span className="text-soft">{left < -0.5 ? d.home.shortBy : d.home.left}</span>
          <span className={`text-3xl font-semibold tracking-tight ${left < -0.5 ? "text-tax" : "text-keep"}`}>{n(Math.abs(left))}</span>
        </div>
        <ul>
          {costs.map((k) => (
            <li key={k.id} className="border-b border-line py-3">
              <div className="flex items-center gap-3">
                <input
                  value={k.name ?? costName(k, d)}
                  autoFocus={k.id === fresh && k.kind === "other"}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => change(k.id, { name: e.target.value.slice(0, 40) })}
                  onBlur={(e) => !e.target.value.trim() && change(k.id, { name: undefined })}
                  aria-label={c.name}
                  className="min-w-0 flex-1 bg-transparent py-1 text-lg outline-none"
                />
                <MoneyInput label={`${costName(k, d)}, ${c.amount}`} value={k.value} onChange={(value) => change(k.id, { value })} className="w-24 shrink-0 border-b border-mute py-1 text-right text-xl font-semibold sm:w-32 focus:border-ink" />
                <button type="button" className="icon -mr-3 shrink-0" aria-label={c.remove(costName(k, d))} onClick={() => onCosts(costs.filter((x) => x.id !== k.id))}>
                  <Trash2 className="h-5 w-5 text-soft" strokeWidth={1.6} />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <h3 className="mt-6 text-soft">{costs.length < MAX_COSTS ? c.add : c.full}</h3>
        {costs.length < MAX_COSTS && (
          <div className="mt-3 flex flex-wrap gap-2">
            {COST_IDS.map((kind) => (
              <button key={kind} type="button" className="ghost-pill" onClick={() => add(kind)}>
                <Plus aria-hidden className="h-4 w-4" strokeWidth={2} /> {c.kinds[kind]}
              </button>
            ))}
          </div>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-soft">
          {own && (
            <button type="button" className="cursor-pointer underline underline-offset-4" onClick={() => onCosts(null)}>
              {c.reset}
            </button>
          )}
          <span>{c.kept}</span>
        </div>
      </div>
    </Screen>
  );
}
