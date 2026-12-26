"use client";

import React, { useMemo } from "react";
import { findMoves } from "@/lib/moves";
import type { Profile } from "@/lib/profile";
import { Chapter, Num, Seen } from "../ui";

export function Moves({ profile, inflation }: { profile: Profile; inflation: number }) {
  const moves = useMemo(() => findMoves(profile, inflation), [profile, inflation]);
  const most = moves[0]?.value ?? 1;
  return (
    <Chapter id="moves">
      <Seen>
        <h2 className="display max-w-4xl text-5xl md:text-8xl">
          What to do <b>next</b>
        </h2>
        <p className="mt-6 max-w-xl text-soft">
          Worked out from your numbers, largest first. Each one is worth what it says in a full year.
        </p>
      </Seen>
      {moves.length === 0 && <p className="mt-12">Enter an income to see what you can do with it.</p>}
      <ol className="mt-14 md:mt-24">
        {moves.map((m) => (
          <li key={m.id}>
            <Seen className="grid gap-x-16 gap-y-4 border-t border-line py-10 md:grid-cols-[5fr_6fr] md:py-14">
              <div>
                <div className="display text-6xl font-medium md:text-8xl">
                  <Num value={m.value} />
                </div>
                <div className="mt-2 text-soft">LKR {m.unit}</div>
                <div
                  aria-hidden
                  className={`grow-x mt-5 h-1.5 rounded-r ${m.passive ? "bg-epf" : "bg-keep"}`}
                  style={{ width: `${Math.max(1.5, (m.value / most) * 100)}%`, "--i": 3 } as React.CSSProperties}
                />
              </div>
              <div className="self-center">
                <h3 className="text-2xl font-medium leading-tight tracking-tight md:text-3xl">{m.title}</h3>
                <p className="mt-3 max-w-xl text-soft">{m.detail}</p>
              </div>
            </Seen>
          </li>
        ))}
      </ol>
    </Chapter>
  );
}
