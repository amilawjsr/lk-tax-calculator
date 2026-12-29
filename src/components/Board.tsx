import React from "react";
import { Banknote, Briefcase, Building2, ChartPie, Check, FileText, Globe, Handshake, Home, Landmark, Laptop, LogOut, Mail, PiggyBank, ShieldQuestion, Tag, Users, type LucideIcon } from "lucide-react";
import type { BoardPart, Tuning } from "./stages";
import type { Rect } from "./stage/scenes";

const ICONS: Record<string, LucideIcon> = {
  two: Users, interest: Landmark, rent: Building2, local: Laptop, foreign: Globe, dividends: ChartPie, gain: Tag, notice: Mail, left: LogOut,
  papers: FileText, notice2: Mail, treaty: Handshake, none: ShieldQuestion, bank: Banknote, home: Home, epf: PiggyBank, etf: Briefcase,
};

/** Short facts and switches beside a picture. */
export function Board({ parts, at, onTune }: { parts: BoardPart[]; at: Rect; onTune: (patch: Partial<Tuning>) => void }) {
  return (
    <div className="steps board" role="group" tabIndex={parts.some((p) => p.cards.some((c) => c.patch)) ? undefined : 0} style={{ left: at.x, top: at.y, width: at.w, height: at.h }}>
      {parts.map((p, i) => (
        <section key={p.title ?? i}>
          {p.title && <h2>{p.title}</h2>}
          <ul data-switches={p.cards.some((c) => c.patch)}>
            {p.cards.map((c) => {
              const Icon = c.on ? Check : (ICONS[c.id] ?? FileText);
              const body = (
                <>
                  <Icon aria-hidden className="h-6 w-6 shrink-0" strokeWidth={1.6} />
                  <span className="min-w-0 flex-1">
                    <b>{c.title}</b>
                    {c.text && <span className="block text-soft">{c.text}</span>}
                  </span>
                </>
              );
              return (
                <li key={c.id}>
                  {c.patch ? (
                    <button type="button" aria-pressed={!!c.on} onClick={() => onTune(c.patch!)}>
                      {body}
                    </button>
                  ) : (
                    <div className="fact">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
