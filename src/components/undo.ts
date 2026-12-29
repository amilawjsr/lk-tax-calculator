"use client";

import { useCallback, useReducer } from "react";
import { DEFAULT_PROFILE, type Profile } from "@/lib/profile";
import { DEFAULT_TUNING, type Tuning } from "./views/shared";

interface Work {
  profile: Profile;
  choices: Tuning;
}
interface State {
  now: Work;
  past: Work[];
  /** When the last change came, so a whole slide or a typed number is one step */
  at: number;
}
type Change<T> = T | ((was: T) => T);
type Action = { do: "profile"; to: Change<Profile>; at: number } | { do: "choices"; to: Change<Tuning>; at: number } | { do: "load"; to: (was: Work) => Work } | { do: "undo" };

const MOST = 50;
const ONE_MOVE = 900;
const next = <T,>(to: Change<T>, was: T) => (typeof to === "function" ? (to as (w: T) => T)(was) : to);

export function step(s: State, a: Action): State {
  if (a.do === "load") return { ...s, now: a.to(s.now) };
  if (a.do === "undo") return s.past.length ? { now: s.past[s.past.length - 1], past: s.past.slice(0, -1), at: 0 } : s;
  const now = a.do === "profile" ? { ...s.now, profile: next(a.to, s.now.profile) } : { ...s.now, choices: next(a.to, s.now.choices) };
  if (JSON.stringify(now) === JSON.stringify(s.now)) return s;
  return { now, past: a.at - s.at < ONE_MOVE ? s.past : [...s.past, s.now].slice(-MOST), at: a.at };
}
export const FRESH: State = { now: { profile: DEFAULT_PROFILE, choices: DEFAULT_TUNING }, past: [], at: -Infinity };

/** The pay and every choice, with a way back to how they were. Lasts for the visit. */
export function useWork() {
  const [state, send] = useReducer(step, FRESH);
  return {
    ...state.now,
    before: state.past.at(-1) ?? null,
    setProfile: useCallback((to: Change<Profile>) => send({ do: "profile", to, at: performance.now() }), []),
    setTuning: useCallback((to: Change<Tuning>) => send({ do: "choices", to, at: performance.now() }), []),
    /** Puts in what was kept, which is nothing to undo */
    load: useCallback((to: (was: Work) => Work) => send({ do: "load", to }), []),
    undo: useCallback(() => send({ do: "undo" }), []),
  };
}
