"use client";

import React, { useState } from "react";
import { ExternalLink, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Dict } from "@/lib/i18n";
import { REPO } from "@/lib/site";
import { FEEDBACK_LINK } from "@/lib/support";
import { WHYS, vote } from "@/lib/visitors";

/** One question, answered with a tap. Only the tap is counted. */
export function Rate({ d, onDone }: { d: Dict; onDone?: () => void }) {
  const w = d.rate;
  const [said, setSaid] = useState<"ask" | "why" | "thanks">("ask");
  const end = () => {
    setSaid("thanks");
    if (onDone) window.setTimeout(onDone, 2500);
  };
  return (
    <div className="rate" aria-live="polite">
      {said === "ask" && (
        <>
          <b>{w.ask}</b>
          <span className="flex gap-2">
            <button type="button" className="ghost-pill" onClick={() => { vote("useful-yes"); end(); }}>
              <ThumbsUp aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {w.yes}
            </button>
            <button type="button" className="ghost-pill" onClick={() => { vote("useful-no"); setSaid("why"); }}>
              <ThumbsDown aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {w.no}
            </button>
          </span>
        </>
      )}
      {said === "why" && (
        <>
          <b>{w.why}</b>
          <span className="flex flex-wrap gap-2">
            {WHYS.map((k) => (
              <button key={k} type="button" className="ghost-pill" onClick={() => { vote(`useful-${k}`); end(); }}>
                {w.whys[k]}
              </button>
            ))}
          </span>
        </>
      )}
      {said === "thanks" && <b>{w.thanks}</b>}
      {!onDone && (
        <>
          <span className="text-soft">{w.note}</span>
          <a href={FEEDBACK_LINK || `${REPO}/issues/new/choose`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 underline underline-offset-4">
            {FEEDBACK_LINK ? w.write : d.about.report} <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          </a>
        </>
      )}
    </div>
  );
}
