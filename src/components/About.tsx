"use client";

import React, { useState } from "react";
import { CircleCheck, ExternalLink, Trash2 } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { formatNumber } from "@/lib/formatters";
import { eraseAll, startAgain } from "@/lib/device";
import { BUILT_ON, REPO, VERSION } from "@/lib/site";
import type { Visitors } from "@/lib/visitors";
import { WORLD } from "@/lib/world";
import { CHECKED, RULE_IDS, RULES, SOURCES as LAWS, type RuleId } from "@/lib/rules";
import { formatShortPercent as pct } from "@/lib/formatters";
import { useVisitors } from "./hooks";
import { Screen } from "./Place";
import { Rate } from "./Rate";

const MOST = 700;
/** Every visitor as a dot, laid out like the seeds of a sunflower. One dot stands for more people as the number grows. */
function Crowd({ d, v }: { d: Dict; v: Visitors }) {
  const a = d.about;
  const per = [1, 10, 100, 1000, 10_000, 100_000, 1_000_000].find((k) => v.total / k <= MOST) ?? 10_000_000;
  const dots = Math.max(1, Math.round(v.total / per));
  const you = v.you === null ? -1 : Math.min(dots - 1, Math.floor((v.you - 1) / per));
  // A small crowd still fills the picture
  const R = Math.sqrt(Math.max(dots, 40)) * 5;
  return (
    <figure className="flex flex-wrap items-center gap-x-8 gap-y-3">
      <svg viewBox={`${-R - 6} ${-R - 6} ${R * 2 + 12} ${R * 2 + 12}`} className="crowd w-full max-w-[17rem]" aria-hidden>
        {Array.from({ length: dots }, (_, i) => {
          const [r, turn] = [Math.sqrt(i + 0.5) * 5, i * 2.39996];
          return <circle key={i} cx={(r * Math.cos(turn)).toFixed(2)} cy={(r * Math.sin(turn)).toFixed(2)} r={i === you ? 4 : 2.8} className={i === you ? "fill-epf" : "fill-keep"} style={{ animationDelay: `${((i / dots) * 1.1).toFixed(3)}s` }} />;
        })}
      </svg>
      <figcaption>
        <p className="text-6xl font-semibold tracking-tight">{formatNumber(v.total)}</p>
        <p className="text-xl">{a.visitors}</p>
        <p className="mt-2 text-soft">{a.dot(formatNumber(per))}</p>
        {v.you !== null && (
          <p className="flex items-center gap-2">
            <span aria-hidden className="h-3 w-3 rounded-full bg-epf" /> {a.you(formatNumber(v.you))}
          </p>
        )}
      </figcaption>
    </figure>
  );
}

const SOURCES = {
  tax: "https://www.ird.gov.lk/",
  imports: "https://www.customs.gov.lk/",
  prices: "https://www.imf.org/en/Publications/WEO",
  pay: "https://www.oecd.org/en/topics/taxing-wages.html",
  costs: "https://www.worldbank.org/en/programs/icp",
  abroad: "https://taxsummaries.pwc.com/",
  old: "https://www.social-protection.org/gimi/WSPDB.action",
  wages: "https://ilostat.ilo.org/topics/wages/",
  rates: "https://www.exchangerate-api.com/",
} as const;

/** Rules counted in rupees, years or months. The rest are shares */
const PLAIN: RuleId[] = ["relief", "solar", "charity", "smallInterest", "retireStep", "gratuityYears", "gratuityMonths"];
const figure = (id: RuleId, v: number) => (PLAIN.includes(id) ? (v < 1 ? String(v) : formatNumber(v)) : pct(v));

/** Who counts, what is kept, where the figures come from and what they are good for. */
export function About({ d, onClose }: { d: Dict; onClose: () => void }) {
  const a = d.about;
  const v = useVisitors();
  const [sure, setSure] = useState(false);
  const day = (iso: string) => (iso ? `${d.date(Number(iso.slice(8, 10)), d.months[Number(iso.slice(5, 7)) - 1])} ${iso.slice(0, 4)}` : "");
  const when: Partial<Record<keyof typeof SOURCES, string>> = { rates: day(WORLD.ratesOn), imports: day("2026-11-03") };
  return (
    <Screen d={d} title={a.title} onClose={onClose}>
      <div className="about">
        {v && (
          <section>
            <Crowd d={d} v={v} />
          </section>
        )}
        <section>
          <h3>{a.privacy}</h3>
          <ul className="grid gap-2">
            {a.promises.map((p) => (
              <li key={p} className="flex gap-3">
                <CircleCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-keep" strokeWidth={1.75} />
                {p}
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary>{a.more}</summary>
            <p className="mt-2 text-soft">{a.moreText}</p>
          </details>
          <button
            type="button"
            className={`mt-4 ${sure ? "pill" : "ghost-pill"}`}
            onClick={() => {
              if (!sure) return setSure(true);
              eraseAll();
              startAgain();
            }}
          >
            <Trash2 aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {sure ? a.sure : a.erase}
          </button>
        </section>
        <section>
          <h3>{a.sources}</h3>
          <ul>
            {(Object.keys(SOURCES) as Array<keyof typeof SOURCES>).map((k) => (
              <li key={k}>
                <a href={SOURCES[k]} target="_blank" rel="noopener noreferrer" className="source">
                  <span>
                    {a.source[k][0]}
                    <span className="block text-[0.95rem] text-soft">
                      {a.source[k][1]}
                      {when[k] && `, ${when[k]}`}
                    </span>
                  </span>
                  <ExternalLink aria-hidden className="h-4 w-4 shrink-0 text-soft" strokeWidth={1.75} />
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>{a.checked}</h3>
          <p>{a.checkedText}</p>
          <details className="mt-3">
            <summary>{d.law.title}</summary>
            <p className="mt-2 text-soft">{d.law.checked(day(CHECKED))}</p>
            <ul className="law-list mt-2">
              {RULE_IDS.flatMap((id) =>
                RULES[id].map((r) => (
                  <li key={`${id}${r.from}${r.value}`}>
                    <span>
                      {d.law.names[id]}
                      <span className="block text-[0.95rem] text-soft">
                        {[r.from && d.law.from(day(r.from)), r.to && d.law.to(day(r.to)), r.plan && d.law.plan].filter(Boolean).join(", ")}{" "}
                        <a href={LAWS[r.source].url} target="_blank" rel="noopener noreferrer" className="block underline underline-offset-4" lang="en">{LAWS[r.source].name}</a>
                      </span>
                    </span>
                    <b className="whitespace-nowrap">{figure(id, r.value)}</b>
                  </li>
                ))
              )}
            </ul>
          </details>
        </section>
        <section>
          <h3>{a.terms}</h3>
          <p>{a.termsText}</p>
        </section>
        <section>
          <Rate d={d} />
          <h3 className="mt-6">{a.wrong}</h3>
          <p>{a.wrongText}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a href={`${REPO}/issues/new`} target="_blank" rel="noopener noreferrer" className="ghost-pill">
              {a.report}
            </a>
            <a href={REPO} target="_blank" rel="noopener noreferrer" className="ghost-pill">
              {a.code}
            </a>
          </div>
        </section>
      </div>
      <p className="mx-3 mt-auto pt-8 text-soft">{a.version(VERSION, day(BUILT_ON))}</p>
    </Screen>
  );
}
