/** Two plans kept on this device, to look at side by side. */
import { readCosts, type Cost } from "./costs";
import { DEFAULT_PLAN, readPlan, type Plan } from "./future";
import type { Profile } from "./profile";
import { decodeProfile, encodeProfile } from "./share";

export interface SavedPlan {
  name: string;
  profile: Profile;
  costs: Cost[] | null;
  plan: Plan;
  raise?: number;
  longPrices?: number;
}
export type Slots = [SavedPlan | null, SavedPlan | null];
const NAME_LENGTH = 24;

export const writeSlots = (slots: Slots): string | null =>
  slots.some(Boolean)
    ? JSON.stringify(slots.map((s) => s && { name: s.name.slice(0, NAME_LENGTH), pay: encodeProfile(s.profile), costs: s.costs, plan: { ...s.plan, raise: s.raise, longPrices: s.longPrices } }))
    : null;

/** Anything odd in what was kept leaves the place empty */
export function readSlots(text: string | null): Slots {
  const one = (k: unknown): SavedPlan | null => {
    const s = k as { name?: unknown; pay?: unknown; costs?: unknown; plan?: unknown } | null;
    const profile = typeof s?.pay === "string" ? decodeProfile(s.pay) : null;
    if (!s || !profile) return null;
    return { name: typeof s.name === "string" ? s.name.slice(0, NAME_LENGTH) : "", profile, costs: s.costs ? readCosts(JSON.stringify(s.costs)) : null, ...(readPlan(JSON.stringify(s.plan ?? null)) ?? { plan: DEFAULT_PLAN }) };
  };
  try {
    const list = JSON.parse(text ?? "null");
    return Array.isArray(list) ? [one(list[0]), one(list[1])] : [null, null];
  } catch {
    return [null, null];
  }
}
