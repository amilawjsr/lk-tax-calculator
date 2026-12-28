"use client";

import React, { useEffect } from "react";
import { eraseAll, startAgain } from "@/lib/device";
import { REPO } from "@/lib/site";

/** Its own few words, so it works even when the rest of the page does not */
const WORDS = {
  en: { broke: "Something went wrong", brokeNote: "Your figures are safe on this device.", again: "Try again", fresh: "Erase my figures and start again", tell: "Report it", lost: "There is no page here", lostNote: "The address may have changed.", home: "Go to the map" },
  si: { broke: "යම් දෝෂයක් සිදු විය", brokeNote: "ඔබේ ගණන් මේ උපාංගයේ සුරක්ෂිතයි.", again: "නැවත උත්සාහ කරන්න", fresh: "මගේ ගණන් මකා මුල සිට අරඹන්න", tell: "වාර්තා කරන්න", lost: "මෙහි පිටුවක් නැත", lostNote: "ලිපිනය වෙනස් වී තිබිය හැක.", home: "සිතියමට යන්න" },
  ta: { broke: "ஏதோ தவறு நடந்துவிட்டது", brokeNote: "உங்கள் எண்கள் இந்தச் சாதனத்தில் பாதுகாப்பாக உள்ளன.", again: "மீண்டும் முயலுங்கள்", fresh: "என் எண்களை அழித்து மீண்டும் தொடங்கு", tell: "தெரிவியுங்கள்", lost: "இங்கே பக்கம் இல்லை", lostNote: "முகவரி மாறியிருக்கலாம்.", home: "வரைபடத்துக்குச் செல்" },
};

const words = () => WORDS[(typeof document === "undefined" ? "en" : document.documentElement.lang) as keyof typeof WORDS] ?? WORDS.en;

function Page({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-3 p-6">
      <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
      <p className="text-lg text-soft">{note}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">{children}</div>
    </main>
  );
}

/** Shown when a view breaks. The figures are kept unless the user erases them. */
export function Broke({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const w = words();
  return (
    <Page title={w.broke} note={w.brokeNote}>
      <button type="button" className="pill" onClick={retry}>
        {w.again}
      </button>
      <button
        type="button"
        className="ghost-pill"
        onClick={() => {
          eraseAll();
          startAgain();
        }}
      >
        {w.fresh}
      </button>
      <a href={`${REPO}/issues/new`} target="_blank" rel="noopener noreferrer" className="ghost-pill">
        {w.tell}
      </a>
    </Page>
  );
}

const never = () => () => {};
/** For an address with no page. It is written in English first, then in the chosen language. */
export function Lost({ home }: { home: string }) {
  const w = React.useSyncExternalStore(never, words, () => WORDS.en);
  return (
    <Page title={w.lost} note={w.lostNote}>
      <a href={home} className="pill">
        {w.home}
      </a>
    </Page>
  );
}
