import places from "@/data/places.json";
import { en, type Words } from "./en";

type Names = Record<keyof typeof places, string>;
/** Every word on the page in one language, with the name of every country */
export type Dict = Words & { place: Names };
export const withNames = (words: Words, lang: "en" | "si" | "ta"): Dict => ({
  ...words,
  place: Object.fromEntries(Object.entries(places).map(([id, p]) => [id, p[lang]])) as Names,
});
export type Lang = "en" | "si" | "ta";
/** English comes with the page. The others are fetched when someone picks them, and kept. */
const ready: Partial<Record<Lang, Dict>> = { en: withNames(en, "en") };
export const dictOf = (lang: Lang): Dict | undefined => ready[lang];
export const ENGLISH = ready.en!;
export async function loadDict(lang: Lang): Promise<Dict> {
  return (ready[lang] ??= withNames(lang === "si" ? (await import("./si")).si : (await import("./ta")).ta, lang));
}

/** Each language is listed in its own script, so people can find theirs. */
export const LANGUAGES: Array<{ id: Lang; name: string; short: string }> = [
  { id: "en", name: "English", short: "En" },
  { id: "si", name: "සිංහල", short: "සිං" },
  { id: "ta", name: "தமிழ்", short: "த" },
];
