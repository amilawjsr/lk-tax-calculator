"use client";

import React, { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, X } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import type { Profile } from "@/lib/profile";
import { Flag } from "./Place";
import { Swatch } from "./ui";
import type { Detail, DetailRow } from "./details";
import type { DotKind } from "./stage/scenes";

export type { DetailRow };

const BAR: Record<DotKind, string> = {
  keep: "bg-keep",
  tax: "bg-tax",
  vat: "bg-vat",
  cost: "bg-cost",
  epf: "bg-epf",
  boss: "border-2 border-epf",
  other: "bg-mute",
  ghost: "bg-mute opacity-50",
  ink: "bg-ink",
};

/** What a tapped part of a picture means, what it is made of, and where to go from here. */
export function DetailCard({
  d,
  detail,
  onOpen,
  onBack,
  onClose,
  onGo,
  onUse,
}: {
  d: Dict;
  detail: Detail;
  onOpen: (topic: string) => void;
  onBack?: () => void;
  onClose: () => void;
  onGo: (link: Detail["links"][number]) => void;
  onUse: (p: Profile) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={ref} tabIndex={-1} data-hold aria-label={detail.title} className="card" onWheel={(e) => e.stopPropagation()}>
      <header className="flex items-center gap-2 px-2 pt-2">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label={d.look.back} className="icon shrink-0">
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>
        ) : (
          <span className="w-1" />
        )}
        {detail.flag ? <Flag id={detail.flag} className="h-5 w-[30px]" /> : detail.kind && <Swatch kind={detail.kind} />}
        <h2 className="min-w-0 flex-1 text-lg font-medium leading-tight">{detail.title}</h2>
        <button type="button" onClick={onClose} aria-label={d.ui.close} className="icon shrink-0">
          <X className="h-5 w-5" strokeWidth={1.75} />
        </button>
      </header>
      <div className="card-body">
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
          <span className="text-[2.75rem] font-light leading-[1.1] tracking-tight">{detail.figure}</span>
          {detail.unit && <span className="text-soft">{detail.unit}</span>}
        </p>
        <p className="mt-1.5 text-lg leading-snug">{detail.text}</p>
        {detail.use && (
          <button type="button" className="pill mt-4" onClick={() => onUse(detail.use!)}>
            {d.look.use}
          </button>
        )}
        {detail.sections.map((s) => (s.rows.length > 0 || s.note) && <Section key={s.title} {...s} onOpen={onOpen} />)}
        {detail.links.length > 0 && (
          <nav aria-label={d.look.more} className="mt-6">
            <h3 className="text-soft">{d.look.more}</h3>
            <ul className="mt-1.5">
              {detail.links.map((k) => (
                <li key={k.to} className="border-t border-line">
                  <button type="button" onClick={() => onGo(k)} className="group flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 py-1.5 text-left text-lg font-medium leading-tight">
                    {d.stage[k.to]}
                    <ArrowRight aria-hidden className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}

/** The same bars outside a card, where nothing leads deeper */
export function Bars({ rows }: { rows: DetailRow[] }) {
  const max = Math.max(...rows.map((r) => r.size ?? 0), 1e-9);
  return (
    <ul className="mt-2">
      {rows.map((r) => (
        <li key={r.text} className="py-1.5">
          <Line row={r} max={max} />
        </li>
      ))}
    </ul>
  );
}

function Section({ title, note, rows, onOpen }: Detail["sections"][number] & { onOpen: (topic: string) => void }) {
  const max = Math.max(...rows.map((r) => r.size ?? 0), 1e-9);
  return (
    <section className="mt-6">
      <h3 className="leading-tight text-soft">{title}</h3>
      {note && <p className="mt-1 leading-snug">{note}</p>}
      <ul className="mt-1.5">
        {rows.map((r) => (
          <li key={`${r.t}${r.text}`}>
            {r.t ? (
              <button type="button" onClick={() => onOpen(r.t!)} className="-mx-2 block w-[calc(100%+1rem)] cursor-pointer rounded-xl px-2 py-1.5 text-left hover:bg-line">
                <Line row={r} max={max} />
              </button>
            ) : (
              <div className="py-1.5">
                <Line row={r} max={max} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Line({ row, max }: { row: DetailRow; max: number }) {
  return (
    <>
      <span className="flex items-center gap-2 leading-tight">
        {row.flag ? <Flag id={row.flag} /> : row.size === undefined && row.kind && <Swatch kind={row.kind} />}
        <span className="min-w-0 flex-1">{row.text}</span>
        <span className="shrink-0 font-semibold">{row.show}</span>
        {row.t && <ChevronRight aria-hidden className="-mr-1 h-4 w-4 shrink-0 text-soft" strokeWidth={2} />}
      </span>
      {row.size !== undefined && (
        <span aria-hidden className="mt-1.5 block h-2">
          <span className={`bar block h-full rounded-full ${BAR[row.kind ?? "ink"]}`} style={{ width: `${Math.max(1.5, (row.size / max) * 100)}%` }} />
        </span>
      )}
    </>
  );
}
