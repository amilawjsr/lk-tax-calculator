import { DEFAULT_PROFILE, NO_EXTRAS, type Extras, type Profile } from "./profile";

const PAY = ["basic", "fixed", "variable", "exempt", "other"] as const;
const EXTRA_KEYS = Object.keys(NO_EXTRAS) as Array<keyof Extras>;

/** Packs a profile into a URL fragment. Fragments never reach a server. */
export function encodeProfile(p: Profile): string {
  const q = new URLSearchParams();
  for (const k of PAY) if (p[k] > 0) q.set(k, String(Math.round(p[k])));
  for (const k of EXTRA_KEYS) if (p.extras[k] > 0) q.set(k, String(Math.round(p.extras[k])));
  if (p.mode === "foreign") q.set("mode", "foreign");
  if (p.year === "2027") q.set("year", "2027");
  if (!p.epf) q.set("epf", "0");
  return q.toString();
}

export function decodeProfile(hash: string): Profile | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  if (!PAY.some((k) => q.has(k))) return null;
  const num = (k: string) => {
    const v = Number(q.get(k));
    return Number.isFinite(v) && v > 0 ? Math.min(v, 9_999_999_999) : 0;
  };
  const extras = { ...NO_EXTRAS };
  for (const k of EXTRA_KEYS) extras[k] = num(k);
  return {
    ...DEFAULT_PROFILE,
    basic: num("basic"),
    fixed: num("fixed"),
    variable: num("variable"),
    exempt: num("exempt"),
    other: num("other"),
    mode: q.get("mode") === "foreign" ? "foreign" : "employee",
    year: q.get("year") === "2027" ? "2027" : "now",
    epf: q.get("epf") !== "0",
    extras,
  };
}
