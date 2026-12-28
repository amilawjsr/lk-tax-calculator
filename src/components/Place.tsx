"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowRightLeft, ChevronDown, X } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import places from "@/data/places.json";
import { known, priced, members, PEER_IDS, REGION_IDS, stateKeeps, TAXED, US_STATE_IDS, type GroupId, type PlaceId, type UsStateId } from "@/lib/world";
import { placeTitle } from "./stages";

export function Flag({ id, className = "h-3 w-[18px]" }: { id: PlaceId; className?: string }) {
  // A plain relative address, so it works under any base path. There is only one page.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`flags/${id}.svg`} alt="" loading="lazy" className={`inline-block shrink-0 rounded-[2px] object-cover ${className}`} />;
}

/** A full screen over the page, with a title and a way out. Closes on Escape too. */
export function Screen({ d, title, onClose, children }: { d: Dict; title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="whole">
      <div className="flex min-h-full flex-col px-4 pb-8 pt-5 sm:px-12">
        <div className="flex items-center justify-between pl-3">
          <h2 className="text-2xl font-light">{title}</h2>
          <button type="button" onClick={() => ref.current?.close()} className="icon shrink-0" aria-label={d.ui.close}>
            <X className="h-6 w-6" strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** A pill that opens a full screen of choices. */
function Chooser({ d, label, button, title, children }: { d: Dict; label: string; button: React.ReactNode; title: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pill" onClick={() => setOpen(true)} aria-label={label}>
        {button}
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={2} />
      </button>
      {open && (
        <Screen d={d} title={title} onClose={() => setOpen(false)}>
          {children(() => setOpen(false))}
        </Screen>
      )}
    </>
  );
}

export const searchBox = "mx-3 my-4 max-w-md border-b border-mute bg-transparent py-2 text-xl outline-none placeholder:text-mute focus:border-ink";

export const row = "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-full px-3 text-left leading-tight hover:bg-lift sm:text-lg";

/** Letters without their accents, so "Turkiye" finds Türkiye */
export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Other names people type */
const ALSO: Partial<Record<PlaceId, string>> = { AE: "uae united arab emirates", GB: "uk united kingdom england", US: "usa united states america", KR: "south korea", NL: "holland" };

/** Countries whose name fits what was typed */
export const placesLike = (text: string, d: Dict, list: PlaceId[] = known) => {
  const wanted = plain(text.trim());
  return list
    .filter((id) => !wanted || [d.place[id], places[id].en, id, ALSO[id] ?? ""].some((n) => plain(n).includes(wanted)))
    .sort((a, b) => d.place[a].localeCompare(d.place[b]));
};

/** Every country with a search on top. The ones people ask about most come first. */
export function PlaceList({ d, value, onPick, home, taxedOnly, pricedOnly }: { d: Dict; value: PlaceId; onPick: (id: PlaceId) => void; home?: boolean; taxedOnly?: boolean; pricedOnly?: boolean }) {
  const [find, setFind] = useState("");
  const hits = placesLike(find, d, (taxedOnly ? (TAXED as PlaceId[]) : pricedOnly ? known.filter(priced) : known).filter((id) => home || id !== "LK"));
  const parts = [
    ...(find.trim() ? [] : [{ id: "popular", name: d.nav.popular, list: (["IN", "VN", ...members("popular")] as PlaceId[]).filter((id) => hits.includes(id)) }]),
    ...REGION_IDS.map((region) => ({ id: region as string, name: d.world.groups[region], list: hits.filter((id) => places[id].region === region) })),
  ];
  return (
    <>
      <input
        type="search"
        value={find}
        onChange={(e) => setFind(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hits.length) onPick(hits[0]);
        }}
        placeholder={d.world.find}
        aria-label={d.world.find}
        className={searchBox}
      />
      {!hits.length && <p className="px-3 text-soft">{d.world.notFound}</p>}
      {parts.map(
        (part) =>
          part.list.length > 0 && (
            <section key={part.id} className="mt-4">
              <h3 className="mx-3 border-b border-line pb-1 text-soft">{part.name}</h3>
              <ul className="grid grid-cols-2 gap-x-2 py-2 sm:grid-cols-3 lg:grid-cols-5">
                {part.list.map((id) => (
                  <li key={id}>
                    <button type="button" aria-pressed={id === value} onClick={() => onPick(id)} className={`${row} ${id === value ? "bg-lift font-semibold" : ""}`}>
                      <Flag id={id} className="h-5 w-[30px]" />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{taxedOnly && id !== "US" ? placeTitle(id, d) : d.place[id]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
      )}
    </>
  );
}

/** Which state stands for the United States, with what each leaves you. */
export function StatePicker({ d, value, onChange }: { d: Dict; value: UsStateId; onChange: (id: UsStateId) => void }) {
  return (
    <Chooser d={d} label={`${d.states.title}: ${d.states.names[value]}`} title={d.states.title} button={<><Flag id="US" className="h-4 w-6" /> {d.states.names[value]}</>}>
      {(close) => (
        <div className="max-w-xl">
          <p className="px-3 pb-2 pt-4 leading-snug text-soft">{d.states.why}</p>
          <ul className="py-2">
            {US_STATE_IDS.map((id) => {
              const keep = stateKeeps(id) * 100;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={id === value}
                    onClick={() => {
                      onChange(id);
                      close();
                    }}
                    className={`${row} ${id === value ? "bg-lift font-semibold" : ""}`}
                  >
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{d.states.names[id]}</span>
                    <span aria-hidden className="h-2 w-14 shrink-0 min-[380px]:w-24 overflow-hidden rounded-full bg-tax sm:w-40">
                      <span className="block h-full bg-keep" style={{ width: `${keep}%` }} />
                    </span>
                    <span className="w-14 shrink-0 text-right tabular-nums">{keep.toFixed(1)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="px-3 leading-snug text-soft">{d.states.note}</p>
        </div>
      )}
    </Chooser>
  );
}

/** Shows the chosen country, and opens the full list. */
export function PlacePicker({ d, value, onChange, home, taxedOnly, pricedOnly, empty }: { /** Said in place of a country, until one is chosen */ empty?: string; d: Dict; value: PlaceId; onChange: (id: PlaceId) => void; home?: boolean; taxedOnly?: boolean; pricedOnly?: boolean }) {
  return (
    <Chooser
      d={d}
      label={empty ?? `${d.world.country}: ${d.place[value]}`}
      title={home ? d.world.country : d.nav.compareWith}
      button={
        empty ? (
          <>
            <ArrowRightLeft aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {empty}
          </>
        ) : (
          <>
            <Flag id={value} className="h-4 w-6" />
            {/* The state has a pill of its own beside this one */}
            {value === "US" ? d.place.US : placeTitle(value, d)}
          </>
        )
      }
    >
      {(close) => (
        <PlaceList
          d={d}
          value={empty ? "LK" : value}
          home={home}
          taxedOnly={taxedOnly}
          pricedOnly={pricedOnly}
          onPick={(id) => {
            onChange(id);
            close();
          }}
        />
      )}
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
