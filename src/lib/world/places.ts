import places from "@/data/places.json";
import data from "@/data/world.json";
import { COUNTRIES, type CountryId } from "./taxes";

export { COUNTRIES, type CountryId };
/** Every economy the IMF reports on, by its two-letter code */
export type PlaceId = keyof typeof places;

interface PlaceData {
  /** Local money that buys what one US dollar buys in America */
  ppp: number;
  /** Everything produced in a year, shared out equally, in dollars that buy the same everywhere */
  income: number;
  /** Average yearly pay before tax, in local money */
  pay?: number;
  payYear?: number;
  /** Consumer prices, % a year, one per year from `WORLD.from`. Null where nothing official exists */
  inflation: Array<number | null>;
  /** Years after this one are forecasts */
  actualTo: number;
  /** The newest month, against the same month a year before */
  latest?: { month: string; rate: number };
}

export const WORLD = { ...data, places } as unknown as {
  ratesOn: string;
  perUsd: Record<string, number>;
  pppYear: number;
  from: number;
  countries: Record<PlaceId, PlaceData>;
  places: Record<PlaceId, { region: string; currency: string }>;
};

export const known = (Object.keys(places) as PlaceId[]).filter((id) => WORLD.countries[id]);

const byId = Object.fromEntries(COUNTRIES.map((c) => [c.id, c])) as Record<CountryId, (typeof COUNTRIES)[number]>;
export const country = (id: CountryId) => byId[id];
/** The countries whose tax rules and average pay we have */
export const TAXED: CountryId[] = COUNTRIES.map((c) => c.id);
export const taxed = (id: PlaceId): id is CountryId => id in byId;
