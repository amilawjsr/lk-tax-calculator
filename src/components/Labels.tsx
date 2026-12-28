"use client";

import React from "react";
import { formatNumber } from "@/lib/formatters";
import { useCount } from "./hooks";
import { Flag } from "./Place";
import type { Detail } from "./details";
import type { SceneLabel, Tile } from "./stage/scenes";
import { Num, Swatch } from "./ui";

/** A block of the blueprint. The river of dots on the canvas runs between them. */
export function Block({ tile: k, onOpen }: { tile: Tile; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block-tile"
      data-kind={k.kind ?? "door"}
      data-flat={k.w / k.h > 3.2}
      style={{ left: k.x, top: k.y, width: k.w, height: k.h, "--c": k.kind ? `var(--${k.kind === "other" ? "mute" : k.kind})` : "var(--mute)", "--pad": `${k.pad ?? 0}px` } as React.CSSProperties}
    >
      <span className="tile-title">{k.title}</span>
      {k.figure && <span className="tile-figure">{k.figure}</span>}
      {k.sub && <span className="tile-sub">{k.sub}</span>}
    </button>
  );
}

/** Words on the picture. Those that name a part of it are buttons, so the keyboard can open it too. */
export function Label({ label: l, onLook }: { label: SceneLabel; onLook: (topic: string) => void }) {
  const Tag = l.t ? "button" : "div";
  const tap = l.t ? { type: "button" as const, onClick: () => onLook(l.t!) } : {};
  const live = l.t ? "pointer-events-auto cursor-pointer" : "";
  const shift = l.align === "right" ? "-100%" : l.align === "left" ? "0" : "-50%";
  if (l.count) {
    return (
      <Tag {...tap} className={`${live} absolute whitespace-nowrap text-center leading-tight`} style={{ left: l.x, top: l.y, transform: "translateX(-50%)" }}>
        <div className="text-[1.15rem] font-semibold sm:text-2xl">
          <Counted value={l.n ?? 0} wait={l.count.wait} time={l.count.time} />
        </div>
        <div className="text-[0.9rem] text-soft sm:text-base">
          {l.kind && (
            <span className="mr-1.5 inline-block align-middle leading-none">
              <Swatch kind={l.kind} />
            </span>
          )}
          {l.text}
        </div>
      </Tag>
    );
  }
  const { flag } = l;
  if (flag || (l.t && l.align === "left" && !l.value && !l.kind)) {
    return (
      <button
        {...tap}
        className="group pointer-events-auto absolute -my-1 cursor-pointer whitespace-nowrap py-1 text-[0.9rem] leading-tight sm:text-base [:lang(si)_&]:leading-[1.18]"
        style={{ left: l.x, top: l.y, transform: `translateX(${shift})` }}
      >
        <span className="stage-label inline-block">
        {flag && <Flag id={flag} className="mr-2 h-3 w-[18px] align-[-1px]" />}
        <span className={`underline decoration-line underline-offset-4 group-hover:decoration-ink ${l.strong ? "font-medium" : "text-soft group-hover:text-ink"}`}>{l.text}</span>
        </span>
      </button>
    );
  }
  if (l.big) {
    return (
      <Tag {...tap} className={`${live} absolute text-center`} style={{ left: l.x, top: l.y, transform: "translate(-50%, -50%)" }}>
        <div className="stage-label">
          <div className="font-semibold leading-none tracking-tight" style={{ fontSize: l.size }}>
            <Num value={l.n ?? 0} />
          </div>
          <div className="mt-2 text-soft">{l.text}</div>
        </div>
      </Tag>
    );
  }
  return (
    <Tag
      {...tap}
      className={`${live} absolute whitespace-nowrap leading-tight [:lang(si)_&]:leading-[1.18] ${l.align === "right" ? "text-right" : l.align === "left" ? "" : "text-center"}`}
      style={{ left: l.x, top: l.y, transform: `translateX(${shift})` }}
    >
      <div className="stage-label">
        {l.value && <div className="text-[1.05rem] font-semibold sm:text-xl">{l.value}</div>}
        {l.text && (
          <div className={`text-[0.9rem] sm:text-base ${l.strong ? "font-medium" : "text-soft"}`}>
            {l.kind && (
              <span className="mr-1.5 inline-block align-middle leading-none">
                <Swatch kind={l.kind} />
              </span>
            )}
            {l.text}
          </div>
        )}
      </div>
    </Tag>
  );
}

/** Climbs in step with the dots landing in its jar. Screen readers get the final figure. */
function Counted({ value, wait, time }: { value: number; wait: number; time: number }) {
  const shown = useCount(value, wait, time);
  return (
    <>
      <span aria-hidden>{formatNumber(shown)}</span>
      <span className="sr-only">{formatNumber(value)}</span>
    </>
  );
}

export function Tip({ detail, x, y }: { detail: Detail; x: number; y: number }) {
  const flip = typeof window !== "undefined" && x > window.innerWidth - 230;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-20 rounded-xl bg-ink px-4 py-3 text-[0.95rem] leading-snug text-ground"
      style={{ left: x, top: Math.max(70, y - 24), transform: `translate(${flip ? "calc(-100% - 14px)" : "14px"}, -100%)` }}
    >
      <div>{detail.title}</div>
      <div className="text-lg font-semibold">
        {detail.figure} <span className="text-[0.95rem] font-normal">{detail.unit}</span>
      </div>
    </div>
  );
}

