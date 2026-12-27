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

const PLACES = JSON.parse(readFileSync(new URL("../src/data/places.json", import.meta.url), "utf8"));
/** Our id, then the three-letter code the IMF and OECD use */
const IDS = Object.entries(PLACES).map(([id, p]) => [id, p.code]);
const CURRENCIES = [...new Set(Object.values(PLACES).map((p) => p.currency))].sort();

async function get(url, type = "json") {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "User-Agent": "Mozilla/5.0 (compatible; data refresh)" } });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res[type]();
}

const round = (v, d = 2) => Number(v.toFixed(d));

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
  const next = Object.fromEntries(CURRENCIES.filter((c) => j.rates[c] > 0).map((c) => [c, j.rates[c]]));
  // A currency the service drops keeps its last rate, but not while the rupee itself is missing
  if (!next.LKR) throw new Error("the rupee is missing");
  world.perUsd = { ...world.perUsd, ...next };
  world.ratesOn = new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10);
}

/** IMF World Economic Outlook: yearly prices with forecasts, what local money buys, and income per person */
async function outlook(world) {
  const got = series(await get(`${IMF}/WEO/.PCPIPCH+PPPEX+PPPPC.A?startPeriod=${FIRST_YEAR}`, "text"), "INDICATOR");
  const year = new Date().getFullYear();
  const missing = [];
  for (const [id, code] of IDS) {
    const { PCPIPCH: rises = {}, PPPEX: buying = {}, PPPPC: income = {} } = got[code] ?? {};
    const inflation = [];
    // Argentina has no official figures for its first two years, so those stay empty
    const last = Math.max(...Object.keys(rises).map(Number));
    for (let y = FIRST_YEAR; y <= last; y++) inflation.push(rises[y] === undefined ? null : round(rises[y], 1));
    // A few countries have no estimate for this year yet, so last year's stands in
    const at = [year, year - 1, year - 2].find((y) => buying[y] > 0 && income[y] > 0);
    if (!at || FIRST_YEAR + inflation.length <= at) {
      missing.push(id);
      continue;
    }
    const next = { ppp: Number(buying[at].toPrecision(5)), income: Math.round(income[at]), inflation, actualTo: year - 1 };
    world.countries[id] = { ...world.countries[id], ...next };
  }
  if (missing.length > 20 || missing.includes("LK")) throw new Error(`figures for ${missing.length} countries are missing`);
  if (missing.length) console.warn(`outlook: no new figures for ${missing.join(", ")}`);
  world.pppYear = year;
  world.from = FIRST_YEAR;
}

/** IMF monthly consumer prices: the newest month against the same month a year before */
async function months(world) {
  const since = `${new Date().getFullYear() - 1}-06`;
  const got = series(await get(`${IMF}/CPI/.CPI._T.YOY_PCH_PA_PT.M?startPeriod=${since}`, "text"), "TYPE_OF_TRANSFORMATION");
  let found = 0;
  for (const [id, code] of IDS) {
    const list = Object.entries(got[code]?.YOY_PCH_PA_PT ?? {}).map(([t, v]) => ({ month: t.replace("-M", "-"), rate: round(v, 1) }));
    const last = list.sort((a, b) => a.month.localeCompare(b.month)).at(-1);
    if (!last || !world.countries[id]) continue;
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
    if (last && world.countries[id]) Object.assign(world.countries[id], { pay: Math.round(Number(col(last, "OBS_VALUE"))), payYear: Number(col(last, "TIME_PERIOD")) });
  }
}

/** Average pay a year in local money from national offices, where the ILO has none or an old one */
const OFFICES = {
  CN: { pay: 129441, payYear: 2025 }, // National Bureau of Statistics, urban non-private units
  MY: { pay: 3803 * 12, payYear: 2025 }, // Department of Statistics Malaysia
  ZA: { pay: 30611 * 12, payYear: 2026 }, // Statistics South Africa, formal jobs, May 2026
  KE: { pay: 988177, payYear: 2025 }, // Kenya National Bureau of Statistics
  SA: { pay: 5795 * 12, payYear: 2025 }, // General Authority for Statistics, all paid workers
};
const FROM_ILO = ["VN", "IN", "PK", "BD", "MV", "TH", "ID", "PH", "KH", "NG", "EG", "BR", "CY", "RO"];
/** Reported to the ILO in euros, though paid in local money */
const IN_EUROS = ["RO"];

/** ILO average monthly earnings of employees, for the countries whose tax rules we have but the OECD's figures leave out */
async function earnings(world) {
  for (const [id, own] of Object.entries(OFFICES)) Object.assign(world.countries[id], own);
  const csv = await get(
    `https://rplumber.ilo.org/data/indicator/?id=EAR_EMTA_SEX_NB_A&timefrom=${new Date().getFullYear() - 5}&sex=SEX_T&type=code&format=.csv`,
    "text"
  );
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.replaceAll('"', "").split(","));
  const col = (r, name) => r[head.indexOf(name)];
  let found = 0;
  for (const id of FROM_ILO) {
    const mine = rows.filter((r) => col(r, "ref_area") === PLACES[id].code).sort((a, b) => col(a, "time") - col(b, "time")).at(-1);
    if (!mine) continue;
    found++;
    const rate = IN_EUROS.includes(id) ? world.perUsd[PLACES[id].currency] / world.perUsd.EUR : 1;
    Object.assign(world.countries[id], { pay: Math.round(Number(col(mine, "obs_value")) * 12 * rate), payYear: Number(col(mine, "time")) });
  }
  if (!found) throw new Error("no earnings found");
}

const world = JSON.parse(readFileSync(FILE, "utf8"));
for (const step of [rates, outlook, months, wages, earnings]) {
  try {
    await step(world);
    console.log(`${step.name}: updated`);
  } catch (e) {
    console.warn(`${step.name}: kept the last figures (${e.message})`);
  }
}
// One country to a line keeps the daily changes easy to read
const { countries, ...rest } = world;
const lines = Object.keys(countries).sort().map((id) => `  "${id}": ${JSON.stringify(countries[id])}`);
writeFileSync(FILE, `${JSON.stringify(rest, null, 1).slice(0, -2)},\n "countries": {\n${lines.join(",\n")}\n }\n}\n`);
