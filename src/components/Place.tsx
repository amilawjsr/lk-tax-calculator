"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import places from "@/data/places.json";
import { known, members, PEER_IDS, REGION_IDS, TAXED, type GroupId, type PlaceId } from "@/lib/world";
import { placeTitle } from "./stages";

export function Flag({ id, className = "h-3 w-[18px]" }: { id: PlaceId; className?: string }) {
  // A plain relative address, so it works under any base path. There is only one page.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`flags/${id}.svg`} alt="" loading="lazy" className={`inline-block shrink-0 rounded-[2px] object-cover ${className}`} />;
}

/** A pill that opens a full screen of choices. */
function Chooser({ d, label, button, title, children }: { d: Dict; label: string; button: React.ReactNode; title: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  return (
    <>
      <button type="button" className="pill" onClick={() => setOpen(true)} aria-label={label}>
        {button}
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={2} />
      </button>
      {open && (
        <dialog ref={ref} onClose={() => setOpen(false)} aria-label={title} className="whole">
          <div className="flex min-h-full flex-col px-4 pb-8 pt-5 sm:px-12">
            <div className="flex items-center justify-between pl-3">
              <h2 className="text-2xl font-light">{title}</h2>
              <button type="button" onClick={() => ref.current?.close()} className="grid h-11 w-11 cursor-pointer place-items-center" aria-label={d.ui.close}>
                <X className="h-6 w-6" strokeWidth={1.5} />
              </button>
            </div>
            {children(() => setOpen(false))}
          </div>
        </dialog>
      )}
    </>
  );
}

const row = "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-full px-3 text-left leading-tight hover:bg-lift sm:text-lg";

/** Letters without their accents, so "Turkiye" finds Türkiye */
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Shows the chosen country, and opens the full list with a search. */
export function PlacePicker({ d, value, onChange, home, taxedOnly }: { d: Dict; value: PlaceId; onChange: (id: PlaceId) => void; home?: boolean; taxedOnly?: boolean }) {
  const [find, setFind] = useState("");
  const list = (taxedOnly ? (TAXED as PlaceId[]) : known).filter((id) => home || id !== "LK");
  const wanted = plain(find.trim());
  const hits = list
    .filter((id) => !wanted || [d.place[id], places[id].en, id].some((n) => plain(n).includes(wanted)))
    .sort((a, b) => d.place[a].localeCompare(d.place[b]));
  return (
    <Chooser
      d={d}
      label={`${d.world.country}: ${d.place[value]}`}
      title={d.world.country}
      button={
        <>
          <Flag id={value} className="h-4 w-6" />
          {placeTitle(value, d)}
        </>
      }
    >
      {(close) => {
        const pick = (id: PlaceId) => {
          onChange(id);
          setFind("");
          close();
        };
        return (
          <>
            <input
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && hits.length) pick(hits[0]);
              }}
              placeholder={d.world.find}
              aria-label={d.world.find}
              className="mx-3 my-4 max-w-md border-b border-mute bg-transparent py-2 text-xl outline-none placeholder:text-mute focus:border-ink"
            />
            {!hits.length && <p className="px-3 text-soft">{d.world.notFound}</p>}
            {REGION_IDS.map((region) => {
              const part = hits.filter((id) => places[id].region === region);
              if (!part.length) return null;
              return (
                <section key={region} className="mt-4">
                  <h3 className="mx-3 border-b border-line pb-1 text-soft">{d.world.groups[region]}</h3>
                  <ul className="grid grid-cols-2 gap-x-2 py-2 sm:grid-cols-3 lg:grid-cols-5">
                    {part.map((id) => (
                      <li key={id}>
                        <button type="button" aria-pressed={id === value} onClick={() => pick(id)} className={`${row} ${id === value ? "bg-lift font-semibold" : ""}`}>
                          <Flag id={id} className="h-5 w-[30px]" />
                          <span className="min-w-0">{taxedOnly ? placeTitle(id, d) : d.place[id]}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </>
        );
      }}
    </Chooser>
  );
}

/** Chooses a group of countries: a part of the world, or ones that share something with Sri Lanka. */
export function GroupPicker({ d, value, onChange, only }: { d: Dict; value: GroupId; onChange: (id: GroupId) => void; only?: GroupId[] }) {
  return (
    <Chooser d={d} label={`${d.world.group}: ${d.world.groups[value]}`} title={d.world.group} button={d.world.groups[value]}>
      {(close) => (
        <div className="my-auto grid gap-x-12 py-4 lg:grid-cols-2">
          {([["peers", PEER_IDS], ["regions", REGION_IDS]] as const).map(([kind, ids]) => (
            <section key={kind} className="mt-4">
              <h3 className="mx-3 border-b border-line pb-1 text-soft">{d.world.sorts[kind]}</h3>
              <ul className={`py-2 ${kind === "regions" ? "grid grid-cols-2 gap-x-2" : ""}`}>
                {ids.filter((g) => !only || only.includes(g)).map((g) => (
                  <li key={g}>
                    <button
                      type="button"
                      aria-pressed={g === value}
                      onClick={() => {
                        onChange(g);
                        close();
                      }}
                      className={`${row} rounded-3xl py-2 ${g === value ? "bg-lift font-semibold" : ""}`}
                    >
                      <span className="min-w-0">
                        {d.world.groups[g]}
                        {g in d.world.about && <span className="block text-[0.95rem] font-normal text-soft">{d.world.about[g as keyof typeof d.world.about]}</span>}
                      </span>
                      {kind === "peers" && (
                        <span aria-hidden className="ml-auto hidden shrink-0 gap-1 sm:flex">
                          {members(g).slice(0, 5).map((id) => (
                            <Flag key={id} id={id} />
                          ))}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Chooser>
  );
}
