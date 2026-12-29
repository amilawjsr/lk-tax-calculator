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

async function get(url, type = "json", tries = 4) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "User-Agent": "Mozilla/5.0 (compatible; data refresh)" } });
    if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
    return await res[type]();
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise((done) => setTimeout(done, 5_000));
    return get(url, type, tries - 1);
  }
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
  const got = series(await get(`${IMF}/WEO/.PCPIPCH+PPPEX+PPPPC+NGDPRPC.A?startPeriod=${FIRST_YEAR}`, "text"), "INDICATOR");
  const year = new Date().getFullYear();
  const missing = [];
  for (const [id, code] of IDS) {
    const { PCPIPCH: rises = {}, PPPEX: buying = {}, PPPPC: income = {}, NGDPRPC: output = {} } = got[code] ?? {};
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
    // How fast output per person is expected to grow past prices, over the forecast years still ahead
    const ahead = Object.keys(output).map(Number).filter((y) => y > year);
    const [a, z] = [Math.min(...ahead), Math.max(...ahead)];
    if (z > a) next.grows = round((Math.pow(output[z] / output[a], 1 / (z - a)) - 1) * 100, 1);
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
  SG: { pay: Math.round(6021 / 1.17) * 12, payYear: 2026 }, // Ministry of Manpower median, less the employer's 17% CPF, which newcomers do not get
  // The last official survey: AED 7,451 a month in 2009 (ILO), raised by the 6% prices rose up to 2014. Later years are added like everywhere else
  AE: { pay: Math.round(7451 * 1.06) * 12, payYear: 2014 },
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

const BANK = "https://api.worldbank.org/v2";
/** Those we work out a life in: Sri Lanka and every country with average pay */
const lived = (world) => IDS.filter(([id]) => id === "LK" || world.countries[id]?.pay);
/** World Bank yearly figures as { LKA: { 2025: 81.1 } } */
async function yearly(indicator) {
  const out = {};
  const [, rows] = await get(`${BANK}/country/all/indicator/${indicator}?format=json&date=${FIRST_YEAR}:${new Date().getFullYear()}&per_page=20000`);
  for (const r of rows) if (r.value !== null) (out[r.countryiso3code] ??= {})[r.date] = r.value;
  return out;
}

/** What households pay: the World Bank's price level for their shopping, moved to this year, and for each kind of spending against the whole */
const PARTS = { food: "1101000", housing: "9060000", transport: "1107000", phone: "1108000", fun: "9110000" };
const ALL_SPENDING = "9100000";
async function living(world) {
  const year = new Date().getFullYear();
  const buying = await yearly("PA.NUS.PRVT.PP");
  const everyone = IDS.filter(([id]) => world.countries[id]);
  const found = {};
  // The address may only be so long, so countries are asked for in parts
  for (let i = 0; i < everyone.length; i += 60) {
    const codes = everyone.slice(i, i + 60).map(([, code]) => code);
    const url = `${BANK}/sources/90/country/${codes.join(";")}/series/${[...Object.values(PARTS), ALL_SPENDING].join(";")}/classification/PPPGlob/time/YR2021/data?format=json&per_page=5000`;
    for (const { variable, value } of (await get(url)).source.data) {
      const at = (name) => variable.find((v) => v.concept === name).id;
      if (value) (found[at("Country")] ??= {})[at("Series")] = value;
    }
  }
  const rise = (id, y) => 1 + (world.countries[id].inflation[y - world.from] ?? 0) / 100;
  let count = 0;
  for (const [id, code] of everyone) {
    const last = Math.max(...Object.keys(buying[code] ?? {}).map(Number));
    const icp = found[code];
    if (!(last > year - 5) || !icp?.[ALL_SPENDING]) continue;
    let home = buying[code][last];
    // Local prices against American ones, as the World Bank does between its surveys
    for (let y = last + 1; y <= year; y++) home *= rise(id, y) / rise("US", y);
    const parts = Object.fromEntries(Object.entries(PARTS).filter(([, s]) => icp[s]).map(([k, s]) => [k, round(icp[s] / icp[ALL_SPENDING], 3)]));
    // Far from the IMF's figure means one of the two is still in old money
    const off = home / world.countries[id].ppp;
    if (off < 0.3 || off > 3) { delete world.countries[id].home; delete world.countries[id].parts; continue; }
    Object.assign(world.countries[id], { home: Number(home.toPrecision(5)), parts });
    count++;
  }
  if (count < 40 || !world.countries.LK.home) throw new Error(`price levels for only ${count} countries`);
}

/** The middle one of a list */
const middle = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** Money tied to the dollar, so American interest stands in where nobody reports any */
const PEGGED = ["AE", "SA"];
/** What banks pay savers: this year's interest between banks from the OECD, else the World Bank's newest deposit rate */
async function interest(world) {
  const year = new Date().getFullYear();
  const banks = await yearly("FR.INR.DPST");
  const csv = await get(`https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_FINMARK,/.M.IR3TIB.PA.....?startPeriod=${year - 1}-07&format=csvfile`, "text");
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.split(","));
  const col = (r, name) => r[head.indexOf(name)];
  const newest = {};
  for (const r of rows) {
    const [area, on, v] = ["REF_AREA", "TIME_PERIOD", "OBS_VALUE"].map((c) => col(r, c));
    if (v !== "" && on > (newest[area]?.on ?? "")) newest[area] = { on, rate: Number(v) };
  }
  if (!newest.USA) throw new Error("no interest found");
  for (const [id, code] of lived(world)) {
    if (id === "LK") continue;
    const market = newest[code] ?? (PEGGED.includes(id) ? newest.USA : undefined);
    const last = Math.max(...Object.keys(banks[code] ?? {}).map(Number));
    // Older figures say nothing about today, so a country without a newer one is left without
    if (market) world.countries[id].bank = { rate: round(market.rate), year: Number(market.on.slice(0, 4)) };
    else if (last >= year - 3) world.countries[id].bank = { rate: round(banks[code][last]), year: last };
    else delete world.countries[id].bank;
  }
}

/** ILO pay by kind of work, against the average for everyone. Managers, professionals, technicians, office, shops and service, trades and machines, helpers */
const WORK = [["1"], ["2"], ["3"], ["4"], ["5"], ["7", "8"], ["9"]];
/** Reported there in euros, though paid in local money */
const WORK_IN_EUROS = ["SE", "DK", "NO", "PL", "CZ", "HU", "RO"];
async function work(world) {
  const csv = await get(`https://rplumber.ilo.org/data/indicator/?id=EAR_EMTA_SEX_OCU_NB_A&timefrom=2009&sex=SEX_T&type=code&format=.csv`, "text");
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.replaceAll('"', "").split(","));
  const col = (r, name) => r[head.indexOf(name)];
  const made = {};
  for (const [id, code] of lived(world)) {
    const mine = rows.filter((r) => col(r, "ref_area") === code && Number(col(r, "obs_value")) > 0);
    const kind = ["OCU_ISCO08_", "OCU_ISCO88_"].find((k) => mine.some((r) => col(r, "classif1") === `${k}TOTAL`));
    if (!kind) continue;
    const year = Math.max(...mine.filter((r) => col(r, "classif1") === `${kind}TOTAL`).map((r) => Number(col(r, "time"))));
    const at = (g) => Number(mine.find((r) => col(r, "classif1") === kind + g && Number(col(r, "time")) === year)?.[head.indexOf("obs_value")] ?? NaN);
    made[id] = { year, work: WORK.map((gs) => gs.reduce((s, g) => s + at(g), 0) / gs.length / at("TOTAL")), all: at("TOTAL") * 12 * (WORK_IN_EUROS.includes(id) ? world.perUsd[PLACES[id].currency] / world.perUsd.EUR : 1) };
  }
  if (Object.keys(made).length < 30 || !made.LK) throw new Error(`only ${Object.keys(made).length} countries`);
  // Where nobody asks, or a group is missing, the middle of the others stands in
  const usual = WORK.map((_, i) => middle(Object.values(made).map((m) => m.work[i]).filter(Number.isFinite)));
  for (const [id] of lived(world)) {
    const m = made[id];
    const c = world.countries[id];
    // Our average may cover other workers than this survey, such as full-time or formal jobs only. Pay for a kind of work
    // is then taken halfway between the two. A gap beyond five times means the survey is not by the month
    const now = (v, from) => c.inflation.reduce((s, r, i) => (world.from + i > from && world.from + i <= new Date().getFullYear() ? s * (1 + (r ?? 0) / 100) : s), v);
    const gap = m && id !== "LK" ? now(m.all, m.year) / now(c.pay, c.payYear) : 1;
    const fit = id === "AE" || gap < 0.2 || gap > 5 ? 1 : Math.sqrt(gap);
    c.work = usual.map((u, i) => round((Number.isFinite(m?.work[i]) ? m.work[i] : u) * fit));
    if (m) world.countries[id].workYear = m.year;
    else delete world.countries[id].workYear;
  }
  const mine = await get(`https://rplumber.ilo.org/data/indicator/?id=EAR_EMTA_SEX_NB_A&timefrom=${new Date().getFullYear() - 5}&sex=SEX_T&ref_area=LKA&type=code&format=.csv`, "text");
  const [h, ...own] = mine.trim().split(/\r?\n/).map((l) => l.replaceAll('"', "").split(","));
  const last = own.sort((a, b) => a[h.indexOf("time")] - b[h.indexOf("time")]).at(-1);
  // Kept under another name: it is only used to guess your kind of work
  if (last) world.countries.LK.usual = Math.round(Number(last[h.indexOf("obs_value")]));
}

/** Rows of an ILO table */
async function ilo(id, more) {
  const csv = await get(`https://rplumber.ilo.org/data/indicator/?id=${id}&type=code&format=.csv&${more}`, "text");
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.replaceAll('"', "").split(","));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))).filter((r) => r.obs_value !== "" && Number.isFinite(Number(r.obs_value)));
}
/** The newest row of each country */
function newest(rows) {
  const out = {};
  for (const r of rows) if (r.time > (out[r.ref_area]?.time ?? "")) out[r.ref_area] = r;
  return out;
}

/** The lowest legal pay a month, newer than the ILO's. By the hour or week it is for 40 hours, in Australia for its full week of 38 */
const HOURS = (52 * 40) / 12;
const LOWEST = {
  LK: { min: 30000, minYear: 2026 }, // National Minimum Wage of Workers Act, amended 2025
  AU: { min: Math.round((1004.9 * 52) / 12), minYear: 2026 }, // Fair Work Commission, July 2026
  NZ: { min: Math.round(23.95 * HOURS), minYear: 2026 }, // Employment New Zealand, April 2026
  GB: { min: Math.round(12.71 * HOURS), minYear: 2026 }, // National Living Wage, April 2026
  CA: { min: Math.round(18.15 * HOURS), minYear: 2026 }, // Federal rate, April 2026. Provinces set their own
  JP: { min: Math.round(1177 * HOURS), minYear: 2026 }, // Average of the prefectures, autumn 2026
};
/** Published by the hour, in another currency, or for another unit, so they cannot be read as a month's pay */
// Indonesia's is only for its capital, and Uganda's was never signed into law
const NOT_MONTHLY = ["ID", "UG", "HK", "KH", "GE", "LR", "SL", "VE", "ZW", "BI", "RW", "KG", "SA"];

/** ILO: the lowest legal pay, and average pay where we have no figure of our own */
async function lowest(world) {
  const year = new Date().getFullYear();
  const least = newest(await ilo("EAR_INEE_NOC_NB_A", `timefrom=${year - 4}`));
  const usual = newest(await ilo("EAR_EMTA_SEX_NB_A", `timefrom=${year - 5}&sex=SEX_T`));
  // Against what the country produces for each person. Outside these limits the unit is wrong
  const fits = (c, v, low, high) => { const s = (v * 12) / c.ppp / c.income; return s >= low && s <= high; };
  let count = 0;
  for (const [id, code] of IDS) {
    const c = world.countries[id];
    if (!c) continue;
    for (const k of ["min", "minYear", "avg", "avgYear"]) delete c[k];
    const m = least[code];
    if (m && !NOT_MONTHLY.includes(id) && fits(c, m.obs_value, 0.045, 1.6)) Object.assign(c, { min: Math.round(m.obs_value), minYear: Number(m.time) });
    if (LOWEST[id] && LOWEST[id].minYear >= (c.minYear ?? 0)) Object.assign(c, LOWEST[id]);
    const a = usual[code];
    if (a && !c.pay && id !== "LK" && fits(c, a.obs_value, 0.4, 2)) Object.assign(c, { avg: Math.round(a.obs_value), avgYear: Number(a.time) });
    if (c.min) count++;
  }
  if (count < 100) throw new Error(`lowest pay for only ${count} countries`);
}

/** ILO: out of 100 people past pension age, how many get a pension, and out of 100 without work, how many get help */
async function safety(world) {
  const rows = await ilo("SDG_0131_SEX_SOC_RT_A", "timefrom=2015&sex=SEX_T");
  const old = newest(rows.filter((r) => r.classif1 === "SOC_CONTIG_PENSION"));
  const jobless = newest(rows.filter((r) => r.classif1 === "SOC_CONTIG_UNE"));
  if (Object.keys(old).length < 150) throw new Error("too few countries");
  for (const [id, code] of IDS) {
    const c = world.countries[id];
    if (!c) continue;
    const [p, j] = [old[code], jobless[code]];
    c.old = {
      ...c.old,
      ...(p && { pension: round(Number(p.obs_value), 1), year: Number(p.time) }),
      ...(j && { jobless: round(Number(j.obs_value), 1) }),
    };
  }
}

/** OECD: what a pension comes to against pay, and from what age. Compulsory schemes only, for a man on average pay all his life */
async function pensions(world) {
  const csv = await get("https://sdmx.oecd.org/public/rest/data/OECD.ELS.SPD,DSD_PAG@DF_PAG,/all?startPeriod=2024&format=csvfile", "text");
  const [head, ...lines] = csv.trim().split(/\r?\n/).map((l) => l.split(","));
  const table = lines.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  const find = (what, code, choice) => {
    const r = table.filter((x) => x.MEASURE === what && x.REF_AREA === code && x.SEX === "M" && x.OPTIONALITY === choice && x.OBS_VALUE !== "").sort((a, b) => a.TIME_PERIOD - b.TIME_PERIOD).at(-1);
    return r && Number(r.OBS_VALUE);
  };
  if (!find("NPRR100", "AUS", "M")) throw new Error("no pensions found");
  for (const [id, code] of IDS) {
    const [keeps, age] = [find("NPRR100", code, "M"), find("FRPLF22", code, "_Z")];
    if (keeps && world.countries[id]) world.countries[id].old = { ...world.countries[id].old, keeps: Math.round(keeps), ...(age && { age: round(age, 1) }) };
  }
}

const world = JSON.parse(readFileSync(FILE, "utf8"));
const faults = [];
for (const step of [rates, outlook, months, wages, earnings, living, interest, work, lowest, safety, pensions]) {
  try {
    await step(world);
    console.log(`${step.name}: updated`);
  } catch (e) {
    faults.push({ step: step.name, why: String(e.message).slice(0, 300) });
    console.warn(`${step.name}: kept the last figures (${e.message})`);
  }
}
// One country to a line keeps the daily changes easy to read
const { countries, ...rest } = world;
const lines = Object.keys(countries).sort().map((id) => `  "${id}": ${JSON.stringify(countries[id])}`);
writeFileSync(FILE, `${JSON.stringify(rest, null, 1).slice(0, -2)},\n "countries": {\n${lines.join(",\n")}\n }\n}\n`);
// Read by scripts/alert.mjs, which tells the owner
if (process.env.FAULTS) writeFileSync(process.env.FAULTS, JSON.stringify(faults));
