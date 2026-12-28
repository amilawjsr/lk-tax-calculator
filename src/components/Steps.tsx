import React from "react";
import { Banknote, Briefcase, CalendarCheck, ChevronRight, Gift, HandHeart, Landmark, PiggyBank, Receipt, Sun, TrendingUp, type LucideIcon } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { gainOf, sorted, type Move, type MoveId } from "@/lib/moves";
import type { Rect } from "./stage/scenes";

const ICONS: Record<MoveId, LucideIcon> = {
  raise: TrendingUp,
  rates: TrendingUp,
  budget: CalendarCheck,
  bonus: Gift,
  solar: Sun,
  donation: HandHeart,
  claims: Receipt,
  basic: PiggyBank,
  epf: PiggyBank,
  cap: Landmark,
  costs: Briefcase,
  interest: Banknote,
  interestGap: Banknote,
};

/** What can be done, in plain sentences: first what follows from the user's own numbers, then what only some people do. */
export function Steps({ d, moves, at, onLook }: { d: Dict; moves: Move[]; at: Rect; onLook: (topic: string) => void }) {
  const [mine, maybe] = sorted(moves);
  // Without much height the rarer ones are only their question, so they stay out of the way
  const short = at.h < 420;
  const parts = [
    { title: d.moves.you, list: mine },
    { title: d.moves.maybe, list: maybe, short },
  ];
  return (
    <div className="steps" style={{ left: at.x, top: at.y, width: at.w, height: at.h }}>
      {parts.map(
        ({ title, list, short }) =>
          list.length > 0 && (
            <section key={title} data-short={short}>
              <h2>{title}</h2>
              <ul>
                {list.map((m) => {
                  const Icon = ICONS[m.id];
                  return (
                    <li key={m.id}>
                      <button type="button" onClick={() => onLook(`move:${m.id}`)}>
                        <Icon aria-hidden className="h-6 w-6 shrink-0 text-keep" strokeWidth={1.6} />
                        <span className="min-w-0 flex-1">
                          <b>{d.moves[m.id].ask}</b>
                          {!short && <span className="block text-soft">{gainOf(m, d)}</span>}
                        </span>
                        {!short && <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-mute" strokeWidth={1.75} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )
      )}
    </div>
  );
}
