"use client";

import React, { useState } from "react";
import { ArrowRight, Plane, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { formatNumber } from "@/lib/formatters";
import type { Dict } from "@/lib/i18n";
import { MoneyInput } from "./ui";

export const GOALS = ["now", "ahead", "abroad"] as const;
export type Goal = (typeof GOALS)[number];
const ICONS: Record<Goal, LucideIcon> = { now: Wallet, ahead: TrendingUp, abroad: Plane };
const QUICK = [100_000, 200_000, 400_000, 800_000];

/** The first visit: what you earn, then what you came for. Two taps and the picture is yours. */
export function Welcome({ d, onPay, onDone }: { d: Dict; onPay: (gross: number) => void; onDone: (goal: Goal) => void }) {
  const w = d.welcome;
  const [pay, setPay] = useState(0);
  const [asked, setAsked] = useState(false);
  const next = () => {
    if (pay > 0) onPay(pay);
    setAsked(true);
  };
  return (
    <div data-hold className="coach" role="dialog" aria-label={asked ? w.goal : w.ask}>
      <div className="coach-card welcome" key={String(asked)}>
        {!asked ? (
          <form
            onKeyDown={(e) => {
              // The amount box takes Enter for itself, so it is passed on from here
              if (e.key === "Enter" && e.target instanceof HTMLInputElement && pay > 0) {
                // Or the same press would also land on the first goal
                e.preventDefault();
                next();
              }
            }}
            onSubmit={(e) => {
              e.preventDefault();
              if (pay > 0) next();
            }}
          >
            <h2>{w.ask}</h2>
            <p className="mt-1 text-soft">{w.note}</p>
            <div className="mt-6 flex items-baseline gap-3 border-b-2 border-mute focus-within:border-ink">
              <span className="text-xl text-soft">LKR</span>
              <MoneyInput focus label={w.ask} value={pay} onChange={setPay} className="w-full min-w-0 text-4xl font-semibold" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {QUICK.map((v) => (
                <button key={v} type="button" className="ghost-pill" aria-pressed={pay === v} onClick={() => setPay(v)}>
                  {formatNumber(v)}
                </button>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
              <button type="button" className="min-h-11 cursor-pointer text-left text-soft underline underline-offset-4" onClick={() => setAsked(true)}>
                {w.skip}
              </button>
              <button type="submit" className="pill" disabled={pay <= 0}>
                {w.go} <ArrowRight aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
          </form>
        ) : (
          <>
            <h2>{w.goal}</h2>
            <ul className="goals">
              {GOALS.map((g, i) => {
                const Icon = ICONS[g];
                return (
                  <li key={g}>
                    <button type="button" className="goal" autoFocus={i === 0} onClick={() => onDone(g)}>
                      <Icon aria-hidden className="h-8 w-8 shrink-0" strokeWidth={1.4} />
                      <span className="min-w-0 flex-1">
                        <b className="block text-xl leading-tight">{w.goals[g][0]}</b>
                        <span className="text-soft">{w.goals[g][1]}</span>
                      </span>
                      <ArrowRight aria-hidden className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
