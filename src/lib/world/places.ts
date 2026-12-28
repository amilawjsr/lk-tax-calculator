import places from "@/data/places.json";
import data from "@/data/world.json";
import { COUNTRIES, type CountryId } from "./taxes";

export { COUNTRIES, type CountryId };
/** Every economy the IMF reports on, by its two-letter code */
export type PlaceId = keyof typeof places;

/** Things whose prices differ much from the rest */
export type Part = "food" | "housing" | "transport" | "phone" | "fun";

interface PlaceData {
  /** Local money that buys what one US dollar buys in America */
  ppp: number;
  /** The same for what households buy, which is what a salary is spent on. `parts` are the prices of some things against it */
  home?: number;
  parts?: Partial<Record<Part, number>>;
  /** Expected yearly growth of output per person past prices, % */
  grows?: number;
  /** What banks pay savers, % a year, and the year of the figure */
  bank?: { rate: number; year: number };
  /** Pay in each kind of work against the average, in the order of `WORK`, and its year. Without a year it is the usual pattern elsewhere */
  work?: number[];
  workYear?: number;
  /** Average pay of employees in Sri Lanka, a month */
  usual?: number;
  /** The lowest legal pay, a month, in local money, and its year */
  min?: number;
  minYear?: number;
  /** Average pay a month from the ILO, for countries without tax rules here */
  avg?: number;
  avgYear?: number;
  /** Out of 100 people past pension age, how many get a pension. Out of 100 without work, how many get help. What a compulsory pension
   * comes to, % of pay after tax, after a whole working life, and the age it starts for those who begin work now */
  old?: { pension?: number; year?: number; jobless?: number; keeps?: number; age?: number };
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
