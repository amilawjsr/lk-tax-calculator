"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Play, Pointer } from "lucide-react";
import { formatNumber as n, formatShortPercent as pct } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import { computeYear, type Profile } from "@/lib/profile";
import { insidePrice, VAT } from "@/lib/spending";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { atTheBank, averagePay, feelsLike, WORLD } from "@/lib/world";
import { sumCosts } from "@/lib/costs";
import { Bars, type DetailRow } from "./DetailCard";
import { plain, row, Screen, searchBox } from "./Place";
import { costsOf, expected, localMoney, needsOf, rough, roundTo3, STORY, target, type StageId, type Tuning } from "./stages";

export type TermId = keyof Dict["guide"]["terms"];
interface Term {
  id: TermId;
  rows: DetailRow[];
  to: StageId;
  patch?: Partial<Tuning>;
}

/** Every word we lean on, each drawn with the user's own figures */
export function glossary(p: Profile, b: SalaryBreakdown, t: Tuning, d: Dict): Term[] {
  const r = d.guide.rows;
  const w = d.word;
  const place = target(t);
  const name = d.place[place];
  const needs = needsOf(place, p, b, t);
  const usual = expected(place, p, t);
  const average = averagePay(place);
  const spent = sumCosts(costsOf(t, b.netMonthly));
  const million = 1_000_000;
  const bank = 1 / (atTheBank(place, 1) * 12);
  const bar = (kind: DetailRow["kind"], size: number, text: string, show = n(size)): DetailRow => ({ kind, size: Math.max(0, size), text, show });
  const some = (...list: DetailRow[]) => list.filter((k) => k.size! > 0.5);
  const later = (years: number) => (1 + t.longPrices) ** years;
  const pension = (id: typeof place) => WORLD.countries[id].old?.pension;
  const bands = computeYear(p).regime.slabs.slice(0, 6);
  const wage = average ?? needs.ask;
  return [
    { id: "hand", to: "payday", rows: some(bar("keep", b.netMonthly, w.keep), bar("tax", b.apitMonthly, w.tax), bar("epf", b.employeeEpfMonthly, w.epf)) },
    { id: "tax", to: "bands", rows: some(bar("ink", b.grossMonthly, d.look.gross), bar("tax", b.apitMonthly, w.tax)).concat(b.apitMonthly > 0.5 ? [] : [{ kind: "tax", size: 0, text: w.tax, show: "0" }]) },
    { id: "band", to: "bands", rows: bands.map((k, i) => ({ kind: k.rate ? "tax" : "keep", size: k.rate * 100, text: !i && !k.rate ? `${w.taxFree}: ${n(k.annualWidth! / 12)}` : k.annualWidth ? d.look.nextPart(n(k.annualWidth / 12)) : d.look.above, show: pct(k.rate, 0) })) },
    { id: "epf", to: p.mode === "employee" && b.totalRetirementSavingsMonthly > 0 ? "pot" : "contract", rows: some(bar("epf", b.employeeEpfMonthly, r.you), bar("boss", b.totalEmployerContributionsMonthly, r.boss)) },
    { id: "vat", to: "shop", rows: [bar("ink", 1_000, r.price), bar("vat", 1_000 * insidePrice(VAT), r.inside)] },
    { id: "prices", to: "still", rows: [bar("ink", 100, r.now), ...[5, 10, 20].map((y) => bar("tax", 100 * later(y), r.later(y)))] },
    { id: "today", to: "future", rows: [{ ...bar("other", million, `${r.later(10)}: ${r.shown.toLowerCase()}`), show: rough(million, d) }, { ...bar("keep", million / later(10), r.buys), show: n(roundTo3(million / later(10))) }] },
    { id: "ppp", to: "ppp", rows: [bar("ink", (wage / 12) * (1 / bank), `${localMoney(place, wage / 12)}: ${r.bank}`, n(roundTo3(wage / 12 / bank))), bar("keep", feelsLike(place, wage), r.real, n(roundTo3(feelsLike(place, wage))))] },
    { id: "average", to: "need", rows: [...(average === null ? [] : [bar("other", average, `${name}: ${d.need.bars.average}`, localMoney(place, average))]), ...(usual === null ? [] : [bar("keep", usual, d.need.bars.usual, localMoney(place, usual))])] },
    { id: "need", to: "need", rows: [bar("ink", needs.ask, `${name}: ${d.need.needs}`, localMoney(place, needs.ask)), ...(usual === null ? [] : [bar(usual >= needs.ask ? "keep" : "tax", usual, d.need.bars.usual, localMoney(place, usual))])] },
    { id: "pension", to: "crowd", patch: { measure: "pension" }, rows: (["LK", place] as const).flatMap((id) => (pension(id) === undefined ? [] : [{ ...bar(id === "LK" ? "ink" : "epf", pension(id)!, d.place[id], d.old.of100(pension(id)!.toFixed(0))), flag: id }])) },
    { id: "short", to: "living", rows: [bar("keep", b.netMonthly, d.home.hand), bar("cost", spent, d.still.costs)] },
  ];
}

/** Answers "what is this?" for the page behind it and for every word, each with a picture. */
export function Help({ d, id, ids, profile, salary, tuning, onShow, onCoach, onView, onAbout, onClose }: {
  d: Dict; id: StageId; ids: StageId[]; profile: Profile; salary: SalaryBreakdown; tuning: Tuning;
  onShow: () => void; onCoach: () => void; onView: (id: StageId, patch?: Partial<Tuning>) => void; onAbout: () => void; onClose: () => void;
}) {
  const g = d.guide;
  const [text, setText] = useState("");
  const terms = useMemo(() => glossary(profile, salary, tuning, d), [profile, salary, tuning, d]);
  const words = plain(text.trim()).split(/\s+/).filter(Boolean);
  const fits = (all: string) => words.every((w) => plain(all).includes(w));
  const shown = terms.filter((k) => fits(g.terms[k.id].join(" ")));
  const pages = words.length ? ids.filter((v) => v !== "home" && fits(`${d.asks[v]} ${d.stage[v]} ${d.help[v]}`)).slice(0, 8) : [];
  return (
    <Screen d={d} title={g.open} onClose={onClose}>
      {!words.length && (
        <div className="mx-3 mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
          <section className="rounded-3xl bg-lift p-5">
            <h3 className="text-soft">{g.here}</h3>
            <p className="text-2xl font-semibold leading-tight">{d.stage[id]}</p>
            <p className="mt-2 max-w-[60ch] text-lg leading-snug">{d.help[id]}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" className="pill" onClick={onShow}>
                <Play aria-hidden className="h-4 w-4 fill-current" strokeWidth={1.75} /> {g.see}
              </button>
              <button type="button" className="ghost-pill" onClick={onCoach}>
                <Pointer aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {g.move}
              </button>
            </div>
          </section>
          <button type="button" className="group min-w-0 cursor-pointer rounded-3xl bg-lift p-5 text-left" onClick={() => onView(STORY[0])}>
            <span className="flex items-center gap-2 text-2xl font-semibold leading-tight">
              <BookOpen aria-hidden className="h-6 w-6 shrink-0 text-keep" strokeWidth={1.75} /> {g.start}
            </span>
            <span className="mt-2 block leading-snug text-soft">{g.startNote}</span>
            <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
              {STORY.map((v, i) => (
                <span key={v} className="sm:whitespace-nowrap">
                  <b className="text-keep">{i + 1}</b> {d.stage[v]}
                </span>
              ))}
            </span>
          </button>
        </div>
      )}
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={g.ask} aria-label={g.ask} className={searchBox} />
      {pages.length > 0 && (
        <section className="mb-4">
          <h3 className="mx-3 border-b border-line pb-1 text-soft">{g.pages}</h3>
          <ul className="grid gap-x-8 py-1 sm:grid-cols-2">
            {pages.map((v) => (
              <li key={v}>
                <button type="button" onClick={() => onView(v)} className={`${row} rounded-3xl py-2`}>
                  {d.asks[v]}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shown.length > 0 && <h3 className="mx-3 text-soft">{g.words}</h3>}
      <ul className="mx-3 mt-2 gap-4 sm:columns-2 xl:columns-3">
        {shown.map((k) => (
          <li key={k.id} className="mb-4 flex break-inside-avoid flex-col rounded-3xl bg-lift p-5">
            <h4 className="text-xl font-semibold leading-tight">{g.terms[k.id][0]}</h4>
            <p className="mt-1.5 leading-snug">{g.terms[k.id][1]}</p>
            {k.rows.length > 0 && <Bars rows={k.rows} />}
            <button type="button" onClick={() => onView(k.to, k.patch)} className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 pt-3 text-left font-medium underline underline-offset-4">
              {g.look} <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && !pages.length && <p className="px-3 text-soft">{g.nothing}</p>}
      <p className="mx-3 mt-auto pt-6 text-soft">
        <button type="button" onClick={onAbout} className="cursor-pointer underline underline-offset-4">{d.about.line}</button>
      </p>
    </Screen>
  );
}
