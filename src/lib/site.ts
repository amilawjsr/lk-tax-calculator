/**
 * Where the site lives. Moving to another address needs only the SITE_URL variable at build time
 * (see "Moving to your own domain" in the README). Everything else reads it from here.
 */
export const SITE_URL = (process.env.SITE_URL || "https://amilawjsr.github.io/lk-tax-calculator").replace(/\/+$/, "");
export const REPO = "https://github.com/amilawjsr/lk-tax-calculator";
/** Folder the site sits in, such as /lk-tax-calculator. Empty at the root of a domain, and while developing. */
export const BASE_PATH = process.env.SITE_URL ? new URL(SITE_URL).pathname.replace(/\/$/, "") : "";
export const VERSION = process.env.APP_VERSION ?? "";
/** Day of the build, as 2026-12-28 */
export const BUILT_ON = process.env.BUILT_ON ?? "";
