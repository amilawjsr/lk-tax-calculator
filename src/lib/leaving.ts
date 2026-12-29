/** Leaving a job: gratuity, and the tax on money received at the end of it. */
import type { Profile } from "./profile";
import { rule } from "./rules";

export const GRATUITY_YEARS = rule("gratuityYears");
/** Most years of work that can be picked */
export const MOST_YEARS = 40;

/** Tax on gratuity and similar money at the end of work: a part free, as much again at the lower rate, then the higher one */
export function endTax(amount: number): number {
  const step = rule("retireStep");
  return Math.max(0, Math.min(amount, step * 2) - step) * rule("retireLow") + Math.max(0, amount - step * 2) * rule("retireHigh");
}

/** Half of the last month's pay for every full year, once there are enough of them. Based on basic pay and cost-of-living allowance. */
export function gratuity(p: Profile, years: number) {
  const base = p.basic + p.fixed;
  const full = Math.floor(years);
  const earned = base * rule("gratuityMonths") * full;
  const due = full >= GRATUITY_YEARS;
  const tax = due ? endTax(earned) : 0;
  return { base, years: full, due, earned, tax, kept: due ? earned - tax : 0 };
}
