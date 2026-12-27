import places from "@/data/places.json";
import { en, type Words } from "./en";
import { si } from "./si";
import { ta } from "./ta";

type Names = Record<keyof typeof places, string>;
/** Every word on the page in one language, with the name of every country */
export type Dict = Words & { place: Names };
const withNames = (words: Words, lang: "en" | "si" | "ta"): Dict => ({
  ...words,
  place: Object.fromEntries(Object.entries(places).map(([id, p]) => [id, p[lang]])) as Names,
});
export const DICTS = { en: withNames(en, "en"), si: withNames(si, "si"), ta: withNames(ta, "ta") };
export type Lang = keyof typeof DICTS;

/** Each language is listed in its own script, so people can find theirs. */
export const LANGUAGES: Array<{ id: Lang; name: string; short: string }> = [
  { id: "en", name: "English", short: "En" },
  { id: "si", name: "සිංහල", short: "සිං" },
  { id: "ta", name: "தமிழ்", short: "த" },
];
