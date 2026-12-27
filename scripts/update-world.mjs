/**
 * Refreshes src/data/world.json: exchange rates, prices, pay and buying power for each country.
 * Runs before every deploy, once a day. A source that fails keeps its last good figures.
 *
 *   node scripts/update-world.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../src/data/world.json", import.meta.url));
const FIRST_YEAR = 2015;

/** Our id, then the three-letter code the IMF, OECD and World Bank use */
const CODES = {
  LK: "LKA", US: "USA", GB: "GBR", AU: "AUS", NZ: "NZL", CA: "CAN", SG: "SGP", AE: "ARE", QA: "QAT", JP: "JPN", KR: "KOR", HK: "HKG", DE: "DEU",
  CH: "CHE", IE: "IRL", NL: "NLD", FR: "FRA", ES: "ESP", IT: "ITA", PT: "PRT", AT: "AUT", BE: "BEL", SE: "SWE", DK: "DNK", NO: "NOR", FI: "FIN",
};
const CURRENCIES = ["LKR", "USD", "GBP", "AUD", "NZD", "CAD", "SGD", "AED", "QAR", "JPY", "KRW", "HKD", "EUR", "CHF", "SEK", "DKK", "NOK"];

async function get(url, type = "json") {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "User-Agent": "Mozilla/5.0 (compatible; data refresh)" } });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res[type]();
}

const round = (v, d = 2) => Number(v.toFixed(d));

const IDS = Object.entries(CODES);
const ALL = Object.values(CODES).join("+");
const IMF = "https://api.imf.org/external/sdmx/2.1/data";

/** IMF series as { USA: { PCPIPCH: { "2026": 3.1 } } } */
function series(xml, key) {
  const out = {};
  for (const [, attrs, body] of xml.matchAll(/<Series ([^>]*)>(.*?)<\/Series>/gs)) {
    const at = (name) => attrs.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
    const obs = [...body.matchAll(/TIME_PERIOD="([^"]*)" OBS_VALUE="([^"]*)"/g)].filter(([, , v]) => v && Number.isFinite(Number(v)));
    ((out[at("COUNTRY")] ??= {})[at(key)] = Object.fromEntries(obs.map(([, t, v]) => [t, Number(v)])));
  }
  return out;
}

/** Units of each currency for one US dollar */
async function rates(world) {
  const j = await get("https://open.er-api.com/v6/latest/USD");
  const next = Object.fromEntries(CURRENCIES.map((c) => [c, j.rates[c]]));
  if (Object.values(next).some((v) => !(v > 0))) throw new Error("a rate is missing");
  world.perUsd = next;
  world.ratesOn = new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10);
}

/** IMF World Economic Outlook: yearly prices with forecasts, and what local money buys */
async function outlook(world) {
  const got = series(await get(`${IMF}/WEO/${ALL}.PCPIPCH+PPPEX.A?startPeriod=${FIRST_YEAR}`, "text"), "INDICATOR");
  const year = new Date().getFullYear();
  const next = {};
  for (const [id, code] of IDS) {
    const { PCPIPCH: rises = {}, PPPEX: buying = {} } = got[code] ?? {};
    const inflation = [];
    for (let y = FIRST_YEAR; rises[y] !== undefined; y++) inflation.push(round(rises[y], 1));
    if (inflation.length < year - FIRST_YEAR + 2 || !(buying[year] > 0)) throw new Error(`figures for ${id} are missing`);
    next[id] = { ppp: Number(buying[year].toPrecision(5)), inflation, actualTo: year - 1 };
  }
  for (const id in next) Object.assign(world.countries[id], next[id]);
  world.pppYear = year;
  world.from = FIRST_YEAR;
}

/** IMF monthly consumer prices: the newest month against the same month a year before */
async function months(world) {
  const since = `${new Date().getFullYear() - 1}-06`;
  const got = series(await get(`${IMF}/CPI/${ALL}.CPI._T.YOY_PCH_PA_PT.M?startPeriod=${since}`, "text"), "TYPE_OF_TRANSFORMATION");
  let found = 0;
  for (const [id, code] of IDS) {
    const list = Object.entries(got[code]?.YOY_PCH_PA_PT ?? {}).map(([t, v]) => ({ month: t.replace("-M", "-"), rate: round(v, 1) }));
    const last = list.sort((a, b) => a.month.localeCompare(b.month)).at(-1);
    if (!last) continue;
    found++;
    // A figure typed in from a national office stays until the IMF has a newer month
    if (last.month > (world.countries[id].latest?.month ?? "")) world.countries[id].latest = last;
  }
  if (!found) throw new Error("no months found");
}

/** OECD Taxing Wages: the average wage of a single worker. Other countries use the national figures in the file. */
async function wages(world) {
  const csv = await get(
    `https://sdmx.oecd.org/public/rest/data/OECD.CTP.TPS,DSD_TAX_WAGES_COMP@DF_TW_COMP,/all?startPeriod=${new Date().getFullYear() - 2}&format=csvfile`,
    "text"
  );
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.split(","));
  const col = (r, name) => r[head.indexOf(name)];
  const mine = rows
    .filter((r) => col(r, "MEASURE") === "GEBT" && col(r, "UNIT_MEASURE") === "XDC" && col(r, "HOUSEHOLD_TYPE") === "S_C0" && col(r, "INCOME_PRINCIPAL") === "AW100")
    .sort((a, b) => col(a, "TIME_PERIOD") - col(b, "TIME_PERIOD"));
  if (!mine.length) throw new Error("no wages found");
  for (const [id, code] of IDS) {
    const last = mine.filter((r) => col(r, "REF_AREA") === code).at(-1);
    if (last) Object.assign(world.countries[id], { pay: Math.round(Number(col(last, "OBS_VALUE"))), payYear: Number(col(last, "TIME_PERIOD")) });
  }
}

const world = JSON.parse(readFileSync(FILE, "utf8"));
for (const step of [rates, outlook, months, wages]) {
  try {
    await step(world);
    console.log(`${step.name}: updated`);
  } catch (e) {
    console.warn(`${step.name}: kept the last figures (${e.message})`);
  }
}
const text = JSON.stringify(world, null, 1).replace(/\[[^\]]*\]/g, (list) => list.replace(/\s+/g, " "));
writeFileSync(FILE, `${text}\n`);
