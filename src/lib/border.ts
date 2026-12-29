/** Working abroad: which country taxes the pay. */
import { salaryOf, withGross, type Profile } from "./profile";
import { atTheBank, outcome, type CountryId, type PlaceId } from "./world";

export const MOVES = ["contract", "short", "online"] as const;
export type MoveKind = (typeof MOVES)[number];

/**
 * Countries with a full double tax treaty with Sri Lanka, from Inland Revenue's list of 1 January 2024.
 * The ones with Hong Kong, Jordan and Saudi Arabia are limited, so they are left out.
 */
const TREATIES: readonly string[] = [
  "AU", "BH", "BD", "BY", "BE", "CA", "CN", "CZ", "DK", "FI", "FR", "DE", "IN", "ID", "IR", "IT", "JP", "KR", "KW", "LU", "MY", "MU", "NP", "NL",
  "NO", "OM", "PK", "PS", "PH", "PL", "QA", "RO", "RU", "SC", "SG", "SE", "CH", "TH", "TR", "AE", "GB", "US", "VN",
];
export const hasTreaty = (id: PlaceId) => TREATIES.includes(id);

/** Income tax out of every 100 of pay, there and here. `gross` is the yearly pay there, in its own money. */
export function whoTaxes(kind: MoveKind, id: CountryId, gross: number, p: Profile) {
  const o = outcome(id, gross);
  const there = kind === "online" ? 0 : (o.tax / Math.max(1, o.keep + o.tax + o.social)) * 100;
  if (kind === "contract") return { there, here: 0, left: 100 - there };
  // Money from abroad through a bank is taxed at the normal steps, and never above the 15% limit
  const own: Profile = { ...p, mode: "foreign", epf: false, other: 0 };
  const rupees = kind === "online" ? salaryOf(own).grossMonthly : atTheBank(id, gross);
  const full = salaryOf(withGross(own, Math.round(rupees))).effectiveTaxRate * 100;
  // Tax paid there comes off the tax due here
  const here = Math.max(0, full - there);
  return { there, here, left: 100 - there - here };
}
