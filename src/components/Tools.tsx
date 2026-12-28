"use client";

import React, { useState } from "react";
import { Heart, Palette } from "lucide-react";
import { LANGUAGES, type Dict, type Lang } from "@/lib/i18n";
import { SUPPORT_LINK } from "@/lib/support";
import { THEMES, useTheme } from "./hooks";

/** Language, donation and colours. */
export function Tools({ d, lang, onLang }: { d: Dict; lang: Lang; onLang: (l: Lang) => void }) {
  const [colours, setColours] = useState(false);
  const { theme, setTheme } = useTheme();
  return (
    <div data-hold className="relative -mr-2 flex items-center">
      <div role="group" aria-label={d.ui.language} className="langs">
        {LANGUAGES.map((l) => (
          <button key={l.id} type="button" lang={l.id} aria-label={`${l.short}, ${l.name}`} aria-pressed={l.id === lang} onClick={() => onLang(l.id)}>
            <span>
              <span className="sm:hidden">{l.short}</span>
              <span className="hidden sm:inline">{l.name}</span>
            </span>
          </button>
        ))}
      </div>
      {SUPPORT_LINK && (
        <a href={SUPPORT_LINK} target="_blank" rel="noopener noreferrer" className="icon" aria-label={d.ui.support} title={d.ui.support}>
          <Heart className="h-5 w-5 fill-current text-tax" strokeWidth={1.5} />
        </a>
      )}
      <button type="button" onClick={() => setColours(!colours)} className="icon" aria-label={d.ui.colours} title={d.ui.colours} aria-expanded={colours}>
        <Palette className="h-5 w-5" strokeWidth={1.5} />
      </button>
      {colours && (
        <div role="group" aria-label={d.ui.colours} className="absolute right-0 top-12 z-30 grid grid-cols-4 gap-1 rounded-3xl bg-lift p-2 shadow-2xl">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.name}
              aria-pressed={theme === t.id}
              onClick={() => setTheme(t.id)}
              className={`grid h-12 w-12 cursor-pointer place-items-center rounded-full border-2 ${theme === t.id ? "border-ink" : "border-transparent"}`}
            >
              <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
                <circle cx="16" cy="16" r="15.5" fill={t.ground} stroke="currentColor" strokeOpacity="0.3" />
                <circle cx="11" cy="11.5" r="3.8" fill={t.keep} />
                <circle cx="21" cy="11.5" r="3.8" fill={t.tax} />
                <circle cx="11" cy="20.5" r="3.8" fill={t.epf} />
                <circle cx="21" cy="20.5" r="3.8" fill={t.vat} />
              </svg>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
