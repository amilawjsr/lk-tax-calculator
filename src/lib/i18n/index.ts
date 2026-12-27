import { en, type Dict } from "./en";
import { si } from "./si";
import { ta } from "./ta";

export type { Dict };
export const DICTS = { en, si, ta } satisfies Record<string, Dict>;
export type Lang = keyof typeof DICTS;

/** Each language is listed in its own script, so people can find theirs. */
export const LANGUAGES: Array<{ id: Lang; name: string; short: string }> = [
  { id: "en", name: "English", short: "En" },
  { id: "si", name: "සිංහල", short: "සිං" },
  { id: "ta", name: "தமிழ்", short: "த" },
];
