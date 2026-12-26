"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Moon, SlidersHorizontal, Sun } from "lucide-react";
import { formatNumber } from "@/lib/formatters";
import { DEFAULT_PROFILE, grossOf, salaryOf, withGross, type Profile } from "@/lib/profile";
import { decodeProfile, encodeProfile } from "@/lib/share";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { Brief } from "./chapters/Brief";
import { Horizon } from "./chapters/Horizon";
import { Moves } from "./chapters/Moves";
import { NextRupee } from "./chapters/NextRupee";
import { WholeYear } from "./chapters/WholeYear";
import { DetailsSheet } from "./DetailsSheet";
import { useDark } from "./hooks";
import { Story } from "./stage/Story";
import { SalarySlider } from "./ui";

const CHAPTERS = [
  ["pay", "Your pay"],
  ["split", "Where it goes"],
  ["bands", "The bands"],
  ["days", "In days"],
  ["cost", "Employer cost"],
  ["raise", "The next rupee"],
  ["ahead", "What is coming"],
  ["year", "The whole year"],
  ["moves", "What to do"],
  ["brief", "Questions"],
] as const;

export function App() {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [inflation, setInflation] = useState(0.05);
  const [details, setDetails] = useState(false);
  const chapter = useChapter();
  const salary = useMemo(() => salaryOf(profile), [profile]);

  // A shared link carries its figures after the #. Read once, after hydration.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const shared = decodeProfile(window.location.hash);
      if (shared) setProfile(shared);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <Header profile={profile} onChange={setProfile} onDetails={() => setDetails(true)} />
      <Rail chapter={chapter} />
      <main>
        <Story profile={profile} salary={salary} onChange={setProfile} onDetails={() => setDetails(true)} />
        <NextRupee profile={profile} salary={salary} />
        <Horizon profile={profile} inflation={inflation} onInflation={setInflation} />
        <WholeYear profile={profile} onChange={setProfile} />
        <Moves profile={profile} inflation={inflation} />
        <Brief
          profile={profile}
          link={() => `${window.location.origin}${window.location.pathname}#${encodeProfile(profile)}`}
        />
      </main>
      <Dock chapter={chapter} profile={profile} salary={salary} onChange={setProfile} />
      <DetailsSheet
        open={details}
        profile={profile}
        salary={salary}
        onChange={setProfile}
        onClose={() => setDetails(false)}
      />
    </>
  );
}

/** Index of the chapter crossing the middle of the screen. */
function useChapter(): number {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const find = () => {
      const line = window.innerHeight * 0.5;
      let at = 0;
      CHAPTERS.forEach(([id], i) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= line) at = i;
      });
      setIndex(at);
    };
    find();
    window.addEventListener("scroll", find, { passive: true });
    window.addEventListener("resize", find);
    return () => {
      window.removeEventListener("scroll", find);
      window.removeEventListener("resize", find);
    };
  }, []);
  return index;
}

function Header({
  profile,
  onChange,
  onDetails,
}: {
  profile: Profile;
  onChange: (p: Profile) => void;
  onDetails: () => void;
}) {
  const { dark, toggle } = useDark();
  const icon = "grid h-11 w-11 cursor-pointer place-items-center rounded-full hover:bg-lift";
  return (
    <header className="absolute inset-x-0 top-0 z-30 flex h-16 items-center justify-between px-5 sm:px-10">
      <a href="#pay" className="whitespace-nowrap text-xl font-semibold tracking-tight">
        LK Tax
      </a>
      <div className="flex items-center gap-1">
        <label className="flex min-h-11 items-center">
          <span className="sr-only">Tax rules</span>
          <select
            value={profile.year}
            onChange={(e) => onChange({ ...profile, year: e.target.value as Profile["year"] })}
            className="min-h-11 cursor-pointer rounded-full bg-transparent px-2 text-ink sm:px-3 hover:bg-lift"
          >
            <option value="now">2026/27 rules</option>
            <option value="2027">Budget 2027</option>
          </select>
        </label>
        <button type="button" onClick={onDetails} className={icon} aria-label="Pay details">
          <SlidersHorizontal className="h-5 w-5" strokeWidth={1.5} />
        </button>
        <button type="button" onClick={toggle} className={icon} aria-label={dark ? "Light colours" : "Dark colours"}>
          {dark ? <Sun className="h-5 w-5" strokeWidth={1.5} /> : <Moon className="h-5 w-5" strokeWidth={1.5} />}
        </button>
      </div>
    </header>
  );
}

const NIGHT = new Set(["ahead", "brief"]);

/** Desktop chapter marks. On phones the dock carries the same thing as a progress line. */
function Rail({ chapter }: { chapter: number }) {
  return (
    <nav
      aria-label="Chapters"
      className={`fixed right-0 top-1/2 z-30 hidden -translate-y-1/2 lg:block ${NIGHT.has(CHAPTERS[chapter][0]) ? "night" : ""}`}
    >
      <ol>
        {CHAPTERS.map(([id, name], i) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={i === chapter ? "step" : undefined}
              className="group flex h-7 items-center justify-end gap-3 pl-3 pr-4 text-[0.95rem] text-ink"
            >
              <span className="pointer-events-none whitespace-nowrap rounded-full bg-ground px-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {name}
              </span>
              <span className={`glide h-0.5 rounded-full ${i === chapter ? "w-7 bg-ink" : "w-3.5 bg-mute group-hover:w-6"}`} />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The salary stays in reach all the way down, so every chapter answers to it live. */
function Dock({
  chapter,
  profile,
  salary,
  onChange,
}: {
  chapter: number;
  profile: Profile;
  salary: SalaryBreakdown;
  onChange: (p: Profile) => void;
}) {
  const shown = chapter > 0;
  const gross = grossOf(profile);
  return (
    <div
      inert={!shown}
      className={`glide fixed inset-x-3 bottom-3 z-40 mx-auto max-w-2xl overflow-hidden rounded-2xl bg-lift px-5 shadow-[0_6px_30px_rgb(6_33_42/0.18)] ${
        shown ? "" : "translate-y-28 opacity-0"
      }`}
    >
      <div className="absolute inset-x-0 top-0 h-0.5 bg-line" aria-hidden>
        <div
          className="glide h-full bg-ink"
          style={{ width: `${(chapter / (CHAPTERS.length - 1)) * 100}%` }}
        />
      </div>
      <div className="flex items-center gap-4 pt-0.5 sm:gap-6">
        <div className="w-[5.4rem] shrink-0 leading-tight">
          <div className="text-[0.85rem] text-soft">Earn</div>
          <div className="font-medium">{formatNumber(gross)}</div>
        </div>
        <div className="min-w-0 flex-1 py-1.5">
          <SalarySlider gross={gross} onChange={(v) => onChange(withGross(profile, v))} />
        </div>
        <div className="w-[5.4rem] shrink-0 text-right leading-tight">
          <div className="text-[0.85rem] text-soft">Keep</div>
          <div className="font-medium">{formatNumber(salary.netMonthly)}</div>
        </div>
      </div>
    </div>
  );
}
