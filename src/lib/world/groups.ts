import { known, taxed, WORLD, type CountryId, type PlaceId } from "./places";

/** Parts of the world, as set for each country in places.json */
export const REGION_IDS = ["south", "southeast", "eastasia", "central", "mideast", "africa", "west", "east", "north", "latin", "oceania"] as const;
/** Countries that share something with Sri Lanka, wherever they are */
export const PEER_IDS = ["income", "jobs", "rivals", "crisis", "popular"] as const;
export type RegionId = (typeof REGION_IDS)[number];
export type PeerId = (typeof PEER_IDS)[number];
export type GroupId = RegionId | PeerId;

/** The other peer group, `income`, is worked out from the figures */
const PEERS: Record<Exclude<PeerId, "income">, PlaceId[]> = {
  /** Where most registered Sri Lankan workers go */
  jobs: ["KW", "AE", "QA", "SA", "OM", "BH", "JO", "LB", "IL", "KR", "JP", "MY", "SG", "MV", "CY", "RO", "IT"],
  /** Compete with Sri Lanka in clothes, tea or rubber goods */
  rivals: ["VN", "BD", "IN", "PK", "KH", "ID", "CN", "TR", "KE", "TH"],
  /** Missed or had to renegotiate payments on foreign debt since 2020 */
  crisis: ["AR", "BZ", "EC", "ET", "GH", "LB", "SR", "UA", "ZM"],
  /** Where people most often ask about moving */
  popular: ["US", "GB", "AU", "NZ", "CA", "DE", "SG", "JP", "AE"],
};

/** Countries whose income per person is within about a third of Sri Lanka's */
const near = () => {
  const mine = WORLD.countries.LK.income;
  return known.filter((id) => id !== "LK" && WORLD.countries[id].income > mine * 0.75 && WORLD.countries[id].income < mine * 1.33);
};

/** Everyone in a group, without Sri Lanka itself. */
export function members(group: GroupId): PlaceId[] {
  if (group === "income") return near();
  if (group in PEERS) return PEERS[group as keyof typeof PEERS].filter((id) => known.includes(id));
  return known.filter((id) => id !== "LK" && WORLD.places[id].region === group);
}

/** The ones whose tax rules we have. */
export const taxedMembers = (group: GroupId) => members(group).filter(taxed) as CountryId[];

export function median(list: number[]): number {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
