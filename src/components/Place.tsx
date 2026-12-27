"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { AE, AT, AU, BE, CA, CH, DE, DK, ES, FI, FR, GB, HK, IE, IT, JP, KR, LK, NL, NO, NZ, PT, QA, SE, SG, US } from "country-flag-icons/react/3x2";
import type { Dict } from "@/lib/i18n";
import { ALL, type PlaceId } from "@/lib/world";
import { placeTitle } from "./stages";

const FLAGS: Record<PlaceId, typeof US> = {
  AE, AT, AU, BE, CA, CH, DE, DK, ES, FI, FR, GB, HK, IE, IT, JP, KR, LK, NL, NO, NZ, PT, QA, SE, SG, US,
};

export function Flag({ id, className = "h-3 w-[18px]" }: { id: PlaceId; className?: string }) {
  const Picture = FLAGS[id];
  return <Picture aria-hidden className={`inline-block shrink-0 rounded-[2px] ${className}`} />;
}

/** Shows the chosen country, and opens all of them on one screen. */
export function PlacePicker({ d, value, onChange, home }: { d: Dict; value: PlaceId; onChange: (id: PlaceId) => void; home: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  const list: PlaceId[] = home ? ["LK", ...ALL] : ALL;
  return (
    <>
      <button type="button" className="pill" onClick={() => setOpen(true)} aria-label={`${d.world.country}: ${d.place[value]}`}>
        <Flag id={value} className="h-4 w-6" />
        {placeTitle(value, d)}
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={2} />
      </button>
      {open && (
        <dialog ref={ref} onClose={() => setOpen(false)} aria-label={d.world.country} className="whole">
          <div className="flex min-h-full flex-col px-4 pb-8 pt-5 sm:px-12">
            <div className="flex items-center justify-between pl-3">
              <h2 className="text-2xl font-light">{d.world.country}</h2>
              <button type="button" onClick={() => ref.current?.close()} aria-label={d.ui.close} className="grid h-11 w-11 cursor-pointer place-items-center">
                <X className="h-6 w-6" strokeWidth={1.5} />
              </button>
            </div>
            <ul className="my-auto grid grid-cols-2 gap-x-2 py-4 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={id === value}
                    onClick={() => {
                      onChange(id);
                      ref.current?.close();
                    }}
                    className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-full px-3 text-left leading-tight hover:bg-lift sm:text-xl ${id === value ? "bg-lift font-semibold" : ""}`}
                  >
                    <Flag id={id} className="h-5 w-[30px]" />
                    {placeTitle(id, d)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </dialog>
      )}
    </>
  );
}
