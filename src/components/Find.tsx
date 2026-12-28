"use client";

import React, { useState } from "react";
import type { Dict } from "@/lib/i18n";
import type { PlaceId } from "@/lib/world";
import { Flag, placesLike, plain, row, Screen, searchBox } from "./Place";
import { ROOM_IDS, ROOMS, type StageId } from "./stages";

/** Every view as the question it answers, and every country, in one search. With nothing typed it is the full index. */
export function Find({ d, ids, here, onView, onPlace, onAbout, onClose }: { d: Dict; ids: StageId[]; here: StageId; onView: (id: StageId) => void; onPlace: (id: PlaceId) => void; onAbout: () => void; onClose: () => void }) {
  const [text, setText] = useState("");
  // Any word may match, so "tax phone" finds buying a phone from abroad
  const words = plain(text.trim()).split(/\s+/).filter(Boolean);
  const fits = (id: StageId, room: string) => {
    const all = plain(`${d.asks[id]} ${d.stage[id]} ${room}`);
    return words.every((w) => all.includes(w));
  };
  const rooms = ROOM_IDS.map((r) => ({ id: r, name: d.rooms[r], list: (ROOMS[r] as StageId[]).filter((v) => ids.includes(v) && fits(v, d.rooms[r])) })).filter((r) => r.list.length);
  const countries = words.length ? placesLike(text, d).filter((id) => id !== "LK").slice(0, 10) : [];
  const first = () => (rooms.length && !countries.length ? onView(rooms[0].list[0]) : countries.length ? onPlace(countries[0]) : undefined);
  return (
    <Screen d={d} title={d.nav.find} onClose={onClose}>
      <input
        type="search"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && first()}
        placeholder={d.nav.findHint}
        aria-label={d.nav.findHint}
        className={searchBox}
      />
      {countries.length > 0 && (
        <section className="mt-2">
          <h3 className="mx-3 border-b border-line pb-1 text-soft">{d.nav.compareWith}</h3>
          <ul className="grid gap-x-2 py-2 sm:grid-cols-3 lg:grid-cols-5">
            {countries.map((id) => (
              <li key={id}>
                <button type="button" onClick={() => onPlace(id)} className={row}>
                  <Flag id={id} className="h-5 w-[30px]" />
                  {d.place[id]}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!rooms.length && !countries.length && <p className="px-3 text-soft">{d.nav.nothing}</p>}
      <div className="mt-2 gap-x-10 sm:columns-2 xl:columns-3">
        {rooms.map((r) => (
          <section key={r.id} className="mb-5 break-inside-avoid">
            <h3 className="mx-3 border-b border-line pb-1 text-soft">{r.name}</h3>
            <ul className="py-1">
              {r.list.map((id) => (
                <li key={id}>
                  <button type="button" onClick={() => onView(id)} aria-current={id === here ? "page" : undefined} className={`${row} rounded-3xl py-2 text-lg ${id === here ? "bg-lift font-semibold" : ""}`}>
                    {d.asks[id]}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mx-3 mt-auto max-w-[60ch] pt-4 text-soft">{d.ui.advice} <button type="button" onClick={onAbout} className="cursor-pointer underline underline-offset-4">{d.about.line}</button></p>
    </Screen>
  );
}
