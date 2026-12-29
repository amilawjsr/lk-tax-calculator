/** Who has to file an income tax return. Section 94 of the Inland Revenue Act, as changed by Act No. 11 of 2026. */
import type { Profile } from "./profile";
import { rule } from "./rules";

export const FACTS = ["two", "interest", "rent", "local", "foreign", "dividends", "gain", "notice", "left"] as const;
export type Fact = (typeof FACTS)[number];
export type Facts = Partial<Record<Fact, boolean>>;

/** What the numbers already typed in say */
export const known = (p: Profile): Record<Fact, boolean> => ({
  two: false,
  interest: p.extras.interest > rule("smallInterest"),
  rent: p.extras.rentMonthly > 0,
  local: p.extras.local > 0,
  foreign: p.mode === "foreign" || p.extras.foreign > 0,
  dividends: p.extras.dividends > 0,
  gain: p.extras.gain > 0,
  notice: false,
  left: false,
});

/** Filing is a must, worth doing for a refund, or already covered by the tax the company takes. */
export function mustFile(p: Profile, said: Facts) {
  const facts = { ...known(p), ...said };
  const why = FACTS.filter((f) => facts[f] && f !== "left");
  return { facts, why, answer: why.length ? ("yes" as const) : facts.left ? ("refund" as const) : ("no" as const) };
}
