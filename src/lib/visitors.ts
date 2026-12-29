import { keep, kept } from "./device";
import { SITE_URL } from "./site";

/**
 * Counts visitors and knows nothing about them. Each browser adds one to a public number, once.
 * No name, pay, cookie or id is sent. The service is Abacus, free and open source:
 * https://github.com/JasonLovesDoggo/abacus. To change it, change COUNTER and `ask`,
 * and the host in src/lib/policy.ts follows.
 */
export const COUNTER = "https://abacus.jasoncameron.dev";
const NAME = "lk-tax-calculator/visitors";

export interface Visitors {
  total: number;
  /** Which visitor this browser was, if it was counted */
  you: number | null;
}

/** A whole number above zero, or nothing */
export const count = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null);

async function ask(what: "hit" | "get"): Promise<number | null> {
  try {
    const answer = await fetch(`${COUNTER}/${what}/${NAME}`, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(8000) });
    return answer.ok ? count(((await answer.json()) as { value?: unknown }).value) : null;
  } catch {
    return null;
  }
}

let asked: Promise<Visitors | null> | undefined;
/** The number of visitors, or nothing when the counter cannot be reached. The page works the same without it. */
export const visitors = () =>
  (asked ??= (async () => {
    const mine = count(Number(kept("visitor")));
    // Copies, previews and test robots look at the number but are not counted
    const real = window.location.hostname === new URL(SITE_URL).hostname && !navigator.webdriver;
    const first = real && !mine;
    const total = await ask(first ? "hit" : "get");
    if (!total) return null;
    if (first) keep("visitor", String(total));
    return { total, you: mine ?? (first ? total : null) };
  })());

/** Why someone said no */
export const WHYS = ["wrong", "hard", "missing", "broken"] as const;
export type Vote = "useful-yes" | "useful-no" | `useful-${(typeof WHYS)[number]}`;
/** Adds one to a public tally. Nothing else is sent, and nothing is said when it fails. */
export function vote(what: Vote) {
  keep("rated", "1");
  if (window.location.hostname !== new URL(SITE_URL).hostname || navigator.webdriver) return;
  fetch(`${COUNTER}/hit/lk-tax-calculator/${what}`, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", keepalive: true }).catch(() => {});
}
