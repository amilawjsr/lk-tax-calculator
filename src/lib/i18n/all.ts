/** All three at once, for tests. The page itself loads one at a time. */
import { withNames, type Dict, type Lang } from ".";
import { en } from "./en";
import { si } from "./si";
import { ta } from "./ta";

export const DICTS: Record<Lang, Dict> = { en: withNames(en, "en"), si: withNames(si, "si"), ta: withNames(ta, "ta") };
