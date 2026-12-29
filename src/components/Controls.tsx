"use client";

import React, { useState } from "react";
import { FileText, ChevronDown, Heart, Plus, TrendingUp, X } from "lucide-react";
import { formatNumber, formatShortPercent as pct } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import type { Profile } from "@/lib/profile";
import { MOVES } from "@/lib/border";
import { HORIZONS, OUTLOOKS } from "@/lib/future";
import { MOST_YEARS } from "@/lib/leaving";
import { ITEM_IDS, ITEMS } from "@/lib/spending";
import { SUPPORT_LINK } from "@/lib/support";
import { country, MEASURES, taxedMembers, WORK } from "@/lib/world";
import { GroupPicker, PlacePicker, StatePicker } from "./Place";
import { workOf, offerOf, offerPlace, placeOn, priceOf, rival, SIDES, sizeOf, taxGroup, taxGroups, type SideId, type StageId, type StageView, type Tuning } from "./stages";
import { Choice, MoneyInput, Slider } from "./ui";

const SLIDERS = ["inflation", "longPrices", "raise", "living", "hike", "itemSize", "worked"];
/** From half of the usual pay to three times it */
const LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

/** What can be changed on a view. Every change redraws the picture at once. */
export function Controls({ d, id, list, tuning: t, profile, net, onTune, onProfile, onExtras, onCosts, onPlan, onReport, link }: {
  d: Dict;
  id: StageId;
  list: NonNullable<StageView["controls"]>;
  tuning: Tuning;
  profile: Profile;
  net: number;
  onTune: (patch: Partial<Tuning>) => void;
  onProfile: (p: Profile) => void;
  onExtras: () => void;
  onCosts: () => void;
  onPlan: () => void;
  onReport: () => void;
  link: () => string;
}) {
  const one: Record<(typeof list)[number], () => React.ReactNode> = {
    mode: () => (
      <Choice label={d.ui.howEarn} value={profile.mode} onChange={(mode) => onProfile({ ...profile, mode })}
        options={[{ id: "employee", text: d.ui.job }, { id: "foreign", text: d.ui.foreign }]} />
    ),
    inflation: () => <Slider label={d.ui.prices} min={0} max={20} step={0.1} value={t.inflation * 100} display={pct(t.inflation)} onChange={(v) => onTune({ inflation: v / 100 })} />,
    longPrices: () => <Slider label={d.ui.prices} min={0} max={20} step={0.1} value={t.longPrices * 100} display={pct(t.longPrices)} onChange={(v) => onTune({ longPrices: v / 100 })} />,
    raise: () => <Slider label={d.ui.yearlyRaise} min={0} max={25} step={0.5} value={t.raise * 100} display={pct(t.raise)} onChange={(v) => onTune({ raise: v / 100 })} />,
    living: () => <Slider label={d.ui.livingCosts} min={10} max={id === "living" ? 150 : 100} value={t.living * 100} display={formatNumber(net * t.living)} onChange={(v) => onTune({ living: v / 100 })} />,
    hike: () => <Slider label={d.choose.hike} min={0} max={100} step={1} value={t.hike * 100} display={pct(t.hike, 0)} onChange={(v) => onTune({ hike: v / 100 })} />,
    work: () => <Pick label={d.plan.work} value={workOf(profile, t)} onChange={(work) => onTune({ work })} options={WORK.map((k) => ({ id: k, text: d.plan.works[k] }))} />,
    skill: () => <Pick label={d.plan.skill} value={String(t.skill)} onChange={(v) => onTune({ skill: Number(v) })} options={LEVELS.map((v) => ({ id: String(v), text: d.plan.level(v === 1 ? null : pct(v, 0)) }))} />,
    ahead: () => <Pick label={d.plan.years} value={String(t.plan.years)} onChange={(y) => onTune({ plan: { ...t.plan, years: Number(y) as (typeof HORIZONS)[number] } })} options={HORIZONS.map((h) => ({ id: String(h), text: d.plan.span(h) }))} />,
    group: () => <GroupPicker d={d} value={t.group} onChange={(group) => onTune({ group })} />,
    taxGroup: () => <GroupPicker d={d} only={taxGroups} value={taxGroup(t)} onChange={(group) => onTune({ group })} />,
    lifeGroup: () => <GroupPicker d={d} only={taxGroups} value={t.lifeGroup} onChange={(lifeGroup) => onTune({ lifeGroup })} />,
    measure: () => <Pick label={d.world.by} value={t.measure} onChange={(measure) => onTune({ measure })} options={MEASURES.map((m) => ({ id: m, text: d.world.measures[m] }))} />,
    sort: () => <Choice label={d.world.sort} value={t.sort} onChange={(sort) => onTune({ sort })} options={(["regions", "peers"] as const).map((m) => ({ id: m, text: d.world.sorts[m] }))} />,
    side: () => <Choice label={d.versus.side} value={t.side} onChange={(side) => onTune({ side })} options={(Object.keys(SIDES) as SideId[]).map((m) => ({ id: m, text: d.versus.sides[m] }))} />,
    rival: () => <PlacePicker d={d} value={rival(t)} onChange={(place) => onTune({ place, offer: null })} />,
    taxRival: () => <PlacePicker d={d} taxedOnly value={offerPlace(t)} onChange={(place) => onTune({ place, offer: null })} />,
    beside: () => (
      <>
        <PlacePicker d={d} taxedOnly value={offerPlace(t)} empty={t.beside ? undefined : d.days.compare} onChange={(place) => onTune({ place, offer: null, beside: true })} />
        {t.beside && (
          <button type="button" className="ghost-pill" onClick={() => onTune({ beside: false })}>
            <X aria-hidden className="h-4 w-4" strokeWidth={2} /> {d.days.alone}
          </button>
        )}
      </>
    ),
    place: () => <PlacePicker d={d} home={id === "prices"} taxedOnly={id === "choose" || id === "border"} pricedOnly={id === "ppp" || id === "need"} value={placeOn(id, t)} onChange={(place) => onTune({ place, offer: null })} />,
    offer: () => <Money label={d.world.offer} unit={country(offerPlace(t)).currency} value={offerOf(profile, t)} onChange={(offer) => onTune({ offer: offer || null, place: offerPlace(t) })} />,
    bill: () => <Money label={d.shop.bill} unit="LKR" value={t.bill} onChange={(bill) => onTune({ bill })} />,
    item: () => <Pick label={d.imports.item} value={t.item} onChange={(item) => onTune({ item, itemPrice: null, itemSize: null })} options={ITEM_IDS.map((k) => ({ id: k, text: d.imports.items[k] }))} />,
    itemPrice: () => <Money label={d.imports.itemPrice} unit="LKR" value={priceOf(t)} onChange={(itemPrice) => onTune({ itemPrice })} />,
    itemSize: () => {
      const z = ITEMS[t.item].size;
      return z && <Slider label={d.imports.sizes[z.unit]} min={z.min} max={z.max} step={z.step} value={sizeOf(t)} display={formatNumber(sizeOf(t))} onChange={(itemSize) => onTune({ itemSize })} />;
    },
    costs: () => (
      <button type="button" className="pill" onClick={onCosts}>
        <Plus className="h-5 w-5" strokeWidth={1.75} /> {d.costs.edit}
      </button>
    ),
    plan: () => (
      <button type="button" className="pill plan-pill" onClick={onPlan}>
        <TrendingUp className="h-5 w-5" strokeWidth={1.75} /> {d.plan.open}
      </button>
    ),
    years: () => (
      <Choice label={d.plan.years} value={String(t.plan.years)} onChange={(y) => onTune({ plan: { ...t.plan, years: Number(y) as (typeof HORIZONS)[number] } })}
        options={HORIZONS.map((h) => ({ id: String(h), text: d.plan.span(h) }))} />
    ),
    report: () => (
      <button type="button" className="pill report-pill" onClick={onReport}>
        <FileText className="h-5 w-5" strokeWidth={1.75} /> {d.report.pill}
      </button>
    ),
    outlook: () => <Choice label={d.range.label} value={t.outlook} onChange={(outlook) => onTune({ outlook })} options={OUTLOOKS.map((o) => ({ id: o, text: d.range[o] }))} />,
    worked: () => <Slider label={d.leaving.worked} min={0} max={MOST_YEARS} step={1} value={t.worked} display={String(t.worked)} onChange={(worked) => onTune({ worked })} />,
    moving: () => <Pick label={d.border.kind} value={t.moving} onChange={(moving) => onTune({ moving })} options={MOVES.map((k) => ({ id: k, text: d.border.kinds[k] }))} />,
    extras: () => (
      <button type="button" className="pill" onClick={onExtras}>
        <Plus className="h-5 w-5" strokeWidth={1.75} /> {d.ui.addIncome}
      </button>
    ),
    share: () => (
      <>
        <Share d={d} link={link} />
        <SupportLink d={d} />
      </>
    ),
  };
  // A state can be picked wherever the United States is on show with its taxes
  const seen = {
    rival: rival(t) === "US",
    taxRival: offerPlace(t) === "US",
    beside: t.beside && offerPlace(t) === "US",
    place: id !== "prices" && placeOn(id, t) === "US",
    taxGroup: taxedMembers(taxGroup(t)).includes("US"),
    lifeGroup: false,
  } as Partial<Record<(typeof list)[number], boolean>>;
  const states = list.find((c) => seen[c]);
  return (
    <div data-hold className="controls" data-sliders={list.filter((c) => SLIDERS.includes(c)).length}>
      {list.map((c) => (
        <React.Fragment key={c}>
          {one[c]()}
          {c === states && <StatePicker d={d} value={t.usState} onChange={(usState) => onTune({ usState })} />}
        </React.Fragment>
      ))}
    </div>
  );
}

/** One choice from a list, using the phone's own picker. */
function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ id: T; text: string }>; onChange: (v: T) => void }) {
  return (
    <label className="pill relative">
      <span className="sr-only">{label}</span>
      <span aria-hidden>{options.find((o) => o.id === value)?.text}</span>
      <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={2} />
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="absolute inset-0 cursor-pointer opacity-0">
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Money({ label, unit, value, onChange }: { label: string; unit: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block leading-tight">
      <span className="block text-[0.95rem] text-soft">{label}</span>
      <span className="flex items-baseline gap-2 border-b border-mute text-lg font-semibold focus-within:border-ink">
        {unit}
        <MoneyInput label={label} value={value} onChange={onChange} className="w-32" />
      </span>
    </label>
  );
}

/** Opens the maker's PayPal page in a new tab. Hidden until a link is set in lib/support.ts. */
export function SupportLink({ d }: { d: Dict }) {
  if (!SUPPORT_LINK) return null;
  return (
    <a href={SUPPORT_LINK} target="_blank" rel="noopener noreferrer" className="pill">
      <Heart aria-hidden className="h-5 w-5 fill-current text-tax" strokeWidth={1.75} />
      {d.ui.support}
    </a>
  );
}

function Share({ d, link }: { d: Dict; link: () => string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      className="pill"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(link());
          setState("done");
        } catch {
          setState("failed");
        }
      }}
    >
      <span aria-live="polite">
        {state === "done" ? d.ui.shared : state === "failed" ? d.ui.shareFailed : d.ui.share}
      </span>
    </button>
  );
}

