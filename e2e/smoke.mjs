/**
 * Walks through every view of the built site in a real browser and fails on anything a visitor would call broken:
 * a script error, something blocked, words cut off or on top of the picture, a page that scrolls sideways,
 * an accessibility fault. Run `npm run build` first, then `npm run smoke`.
 */
import { createRequire } from "node:module";
import { serve } from "./serve.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = require.resolve("axe-core/axe.min.js");
const ONLY = process.env.ONLY;

const PHONE = [390, 844], SMALL = [320, 568], BARS = [390, 664], SIDE = [740, 360], TABLET = [820, 1180], DESK = [1440, 900], LAPTOP = [1280, 720];
const pay = (basic, more = "") => `mode=employee&year=2025&basic=${basic}${more}`;
const walks = [
  ...["en", "si", "ta"].flatMap((lang) => [SMALL, PHONE, DESK].map((size) => ({ lang, size, hash: pay(400000) }))),
  ...["en", "si", "ta"].map((lang) => ({ lang, size: BARS, hash: pay(250000) })),
  ...["en", "si", "ta"].map((lang) => ({ lang, size: LAPTOP, hash: pay(250000) })),
  { lang: "ta", size: SIDE, hash: pay(400000) },
  { lang: "si", size: TABLET, hash: pay(400000) },
  { lang: "en", size: SMALL, hash: pay(1) },
  { lang: "en", size: PHONE, hash: pay(40000) },
  { lang: "si", size: SMALL, hash: pay(999999999) },
  { lang: "ta", size: DESK, hash: pay(2500000) },
  { lang: "en", size: PHONE, hash: pay(900000).replace("employee", "foreign") },
];

const faults = new Set();
const { url, close } = await serve();
const browser = await chromium.launch();

async function open({ lang = "en", size = PHONE, hash = "", store = {}, counter = 12345, coached = true, motion = "reduce" }, name) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: motion, hasTouch: size[0] < 900 });
  const fault = (text) => faults.add(`${name}: ${text}`);
  // Nothing outside is called from a test, and anything else that is asked for is a fault
  await context.route((u) => u.origin !== url, (route) => {
    if (!route.request().url().startsWith("https://abacus.jasoncameron.dev/get/")) fault(`asked for ${route.request().url()}`);
    return counter === null ? route.abort() : route.fulfill({ json: { value: counter }, headers: { "access-control-allow-origin": "*" } });
  });
  await context.addInitScript((kept) => {
    if (sessionStorage.getItem("set")) return;
    sessionStorage.setItem("set", "1");
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
  }, { lang, ...(coached && { coached: "1", swiped: "1", rated: "1" }), ...store });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => fault(`error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !(counter === null && m.text().includes("ERR_FAILED")) && fault(`console: ${m.text().slice(0, 300)}`));
  await page.goto(`${url}/${hash && `#${hash}`}`);
  await page.waitForSelector(".dock");
  return { page, context, fault };
}

/** What a person would see as broken in the view that is open now */
const look = () => {
  const out = [];
  const [W, H] = [innerWidth, innerHeight];
  const box = (s) => document.querySelector(s)?.getBoundingClientRect();
  const text = document.querySelector("main").innerText;
  if (/undefined|NaN|Infinity|\[object/.test(text)) out.push(`odd words: ${text.match(/.{0,30}(undefined|NaN|Infinity|\[object).{0,20}/)[0]}`);
  if (document.documentElement.scrollWidth > W + 1) out.push("scrolls sideways");
  const [words, slot, foot] = [box(".words"), box(".slot"), box(".foot")];
  if (words.right > W + 1 || words.left < -1) out.push("headline cut off");
  if (foot.bottom > H + 1) out.push(`bottom bar ${Math.round(foot.bottom - H)}px below the screen`);
  if (words.bottom > foot.top + 1) out.push(`words run ${Math.round(words.bottom - foot.top)}px into the bottom bar`);
  if (slot.height < 70 || slot.width < 200) out.push(`picture is only ${Math.round(slot.width)}x${Math.round(slot.height)}`);
  if (slot.top < words.bottom - 2 && slot.left < words.right - 2) out.push("picture under the words");
  for (const el of document.querySelectorAll(".picture *")) {
    if (el.children.length || !el.textContent.trim() || getComputedStyle(el).visibility === "hidden" || getComputedStyle(el).opacity === "0") continue;
    // A list that scrolls hides its own end
    if (el.closest(".steps, .sr-only")) continue;
    // The words themselves, not the box around them
    const range = document.createRange();
    range.selectNodeContents(el);
    const b = range.getBoundingClientRect();
    if (b.width && (b.left < -2 || b.right > W + 2)) out.push(`label "${el.textContent}" is cut off, ${Math.round(b.left)} to ${Math.round(b.right)}`);
    if (b.width && b.bottom > foot.top + 6) out.push(`label "${el.textContent}" is under the bottom bar`);
  }
  const names = [...document.querySelectorAll(".picture *")].filter((el) => !el.children.length && el.textContent.trim() && !el.closest(".steps, .sr-only") && getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).opacity !== "0")
    .map((el) => { const r = document.createRange(); r.selectNodeContents(el); return { t: el.textContent, b: r.getBoundingClientRect() }; }).filter((x) => x.b.width);
  names.forEach((x, i) => names.slice(i + 1).forEach((y) => {
    const across = Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left), down = Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top);
    if (across > 4 && down > 0.45 * Math.min(x.b.height, y.b.height)) out.push(`label "${x.t}" is on top of "${y.t}"`);
  }));
  return out;
};

async function axe(page, fault) {
  if (!(await page.evaluate(() => "axe" in window))) await page.evaluate(require("node:fs").readFileSync(AXE, "utf8"));
  const found = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.length}, such as ${v.nodes[0].html.slice(0, 160)}`)));
  found.forEach((f) => fault(`accessibility, ${f}`));
}
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));

const jobs = walks.map((w) => [`${w.lang} ${w.size.join("x")} ${w.hash}`, async (name) => {
  const { page, context, fault } = await open(w, name);
  let views = 0;
  await page.waitForTimeout(150);
  do {
    await settle(page);
    const title = await page.locator("h1").innerText();
    let seen = await page.evaluate(look);
    // Something still moving is not a fault, so look again once it has had time to settle
    if (seen.length) seen = await page.waitForTimeout(700).then(() => page.evaluate(look));
    for (const f of seen) fault(`"${title}" ${f}`);
    if (w.size === PHONE && w.lang === "en" && w.hash === pay(400000)) await axe(page, (f) => fault(`"${title}" ${f}`));
    await page.keyboard.press("ArrowRight");
    views++;
    await settle(page);
  } while (views < 60 && !(await page.locator('.deck[data-home="true"]').count()));
  if (views < 20 || views === 60) fault(`walked through ${views} views`);
  await context.close();
  return views;
}]);

const TABS = ["compare", "find", "numbers", "report"];
for (const lang of ["en", "si", "ta"])
  for (const size of [SMALL, DESK])
    jobs.push([`screens ${lang} ${size.join("x")}`, async (name) => {
      const { page, context, fault } = await open({ lang, size }, name);
      const check = async (what) => {
        await page.waitForSelector("dialog[open]");
        await settle(page);
        const wide = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d.scrollWidth - d.clientWidth; });
        if (wide > 1) fault(`${what} scrolls ${wide}px sideways`);
        if (size === DESK || lang === "en") await axe(page, (f) => fault(`${what}: ${f}`));
        await page.keyboard.press("Escape");
        await page.waitForSelector("dialog[open]", { state: "detached" });
      };
      for (const [i, what] of TABS.entries()) {
        await page.locator(".tab").nth(i + 1).click();
        if (what === "report") await page.waitForSelector("a[download]", { timeout: 30000 });
        await check(what);
      }
      // Help explains the open page, finds a word, and leads on to its picture
      await page.locator(".show-me").click();
      await check("help");
      await page.locator(".show-me").click();
      await page.locator("dialog[open] input").first().fill("EPF");
      await settle(page);
      if (!(await page.locator("dialog[open]").innerText()).includes("EPF")) fault("help does not know EPF");
      await page.keyboard.press("Escape");
      if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");
      await page.waitForSelector("dialog[open]", { state: "detached" });
      // The last line leads to the About screen. On short screens it is under Find
      if (size === DESK) {
        if (!(await page.locator(".imprint").innerText()).includes("12,345")) fault("the number of visitors is missing");
        await page.locator(".imprint").click();
      } else {
        await page.locator(".tab").nth(2).click();
        await page.locator("dialog button.underline").last().click();
      }
      await page.waitForSelector(".crowd");
      await check("about");
      await context.close();
    }]);

// Adding costs on the first page, then the whole plan: a loan that floats later, another income, and what was kept
for (const lang of ["en", "si", "ta"])
  for (const size of [SMALL, PHONE, DESK])
    jobs.push([`plan ${lang} ${size.join("x")}`, async (name) => {
      const { page, context, fault } = await open({ lang, size, hash: pay(400000) }, name);
      const narrow = async (what, where) => {
        await settle(page);
        const wide = await page.evaluate((w) => { const e = document.querySelector(w); return e.scrollWidth - e.clientWidth; }, where);
        if (wide > 1) fault(`${what} scrolls ${wide}px sideways`);
        const odd = await page.evaluate((w) => document.querySelector(w).innerText.match(/.{0,30}(undefined|NaN|Infinity|\[object).{0,20}/)?.[0], where);
        if (odd) fault(`${what} says "${odd}"`);
        await axe(page, (f) => fault(`${what}: ${f}`));
      };
      await page.locator(".controls .pill").first().click();
      await narrow("adding", ".panel");
      await page.locator('.cost-tile[data-kind="house"]').click();
      await page.locator('.editor [role="group"] button').nth(1).click();
      await page.locator('.editor [role="group"]').nth(1).locator("button").nth(1).click();
      await narrow("a loan", ".panel");
      await page.locator(".editor .pill").first().click();
      await page.locator('.cost-tile[data-kind="lease"]').click();
      await page.locator(".editor input[inputmode]").first().fill("65000");
      await page.locator(".editor .ghost-pill").first().click();
      await page.locator(".editor").waitFor({ state: "detached" });
      await page.locator(".controls .pill").nth(1).click();
      await page.locator('.cost-tile[data-source="rentMonthly"]').click();
      await page.keyboard.type("80000");
      await page.locator(".plan-steps button").nth(3).click();
      await narrow("the plan", "dialog[open]");
      await page.keyboard.press("Escape");
      await page.waitForSelector("dialog[open]", { state: "detached" });
      const kept = await page.evaluate(() => ({ costs: JSON.parse(localStorage.getItem("costs")), plan: JSON.parse(localStorage.getItem("plan")), pay: localStorage.getItem("pay") }));
      const house = kept.costs.find((c) => c.kind === "house");
      if (!house?.loan?.then || !(house.value > 1000)) fault("the housing loan was not kept");
      if (kept.costs.find((c) => c.kind === "lease")?.value !== 65000) fault("the lease was not kept");
      if (kept.costs.some((c) => c.kind === "home")) fault("example rent stayed next to a housing loan");
      if (kept.plan?.years !== 20) fault("the plan was not kept");
      await context.close();
    }]);

jobs.push(["broken storage", async (name) => {
  const { page, context, fault } = await open({ store: { pay: "%%%&basic=abc&year=9999", costs: '[{"id":1},null,{"id":"x","kind":"home","value":1e99,"vat":7}]', plan: '{"years":7,"rate":"x"}', colours: "none", lang: "xx", visitor: "-3" } }, name);
  await settle(page);
  for (const f of await page.evaluate(look)) fault(f);
  await context.close();
}]);
jobs.push(["counter down", async (name) => {
  const { page, context, fault } = await open({ counter: null, size: DESK }, name);
  await page.locator(".imprint").click();
  await page.waitForSelector(".about");
  if (await page.locator(".crowd").count()) fault("shows visitors it does not know");
  await context.close();
}]);
jobs.push(["erase", async (name) => {
  const { page, context, fault } = await open({ store: { pay: pay(777000), costs: "[]" }, size: DESK }, name);
  await page.locator(".imprint").click();
  const erase = page.locator(".about button").first();
  await erase.click();
  await Promise.all([page.waitForNavigation(), erase.click()]);
  await page.waitForSelector(".welcome");
  const pays = await page.evaluate(() => localStorage.getItem("pay"));
  if (pays?.includes("777000")) fault("pay was still there");
  await context.close();
}]);
jobs.push(["a view that breaks", async (name) => {
  const { page, context, fault } = await open({ store: { pay: pay(777000) } }, name);
  page.removeAllListeners("console");
  page.removeAllListeners("pageerror");
  await settle(page);
  await page.evaluate(() => {
    window.whole = Intl.NumberFormat;
    Intl.NumberFormat = function () { throw new Error("made to fail"); };
  });
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector("h1:text('Something went wrong')").catch(() => fault("no message"));
  await page.evaluate(() => void (Intl.NumberFormat = window.whole));
  await page.locator("button.pill").first().click();
  await page.waitForSelector(".dock").catch(() => fault("did not recover"));
  await page.waitForFunction(() => document.querySelector("#dock-earn")?.value === "777,000", null, { timeout: 5000 }).catch(() => fault("lost the pay"));
  await context.close();
}]);
jobs.push(["no such page", async (name) => {
  const { page, context, fault } = await open({}, name);
  page.removeAllListeners("console");
  await page.goto(`${url}/nothing/here`);
  await page.locator("a.pill").click();
  await page.waitForSelector(".dock").catch(() => fault("no way back to the map"));
  await context.close();
}]);

// The first visit: pay, then what you came for. Then undo, two saved plans, and the one question
for (const lang of ["en", "si", "ta"])
  for (const size of [SMALL, SIDE, DESK])
    jobs.push([`first visit ${lang} ${size.join("x")}`, async (name) => {
      const { page, context, fault } = await open({ lang, size, coached: false }, name);
      const fits = async (what, where) => {
        await settle(page);
        const out = await page.evaluate((w) => { const b = document.querySelector(w).getBoundingClientRect(); return document.querySelector(w).scrollWidth > document.querySelector(w).clientWidth + 1 || b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1; }, where);
        if (out) fault(`${what} does not fit the screen`);
        await axe(page, (f) => fault(`${what}: ${f}`));
      };
      await page.waitForSelector(".welcome");
      await page.waitForTimeout(700);
      await fits("the first question", ".welcome");
      await page.keyboard.type("250000");
      await page.keyboard.press("Enter");
      await page.waitForSelector(".goal");
      await page.waitForTimeout(700);
      await fits("the second question", ".welcome");
      await page.locator(".goal").nth(size === DESK ? 0 : 1).click();
      await page.waitForSelector(".welcome", { state: "detached" });
      if ((await page.inputValue("#dock-earn")) !== "250,000") fault("the pay was not taken");
      if ((await page.locator('.deck[data-home="true"]').count()) !== (size === DESK ? 1 : 0)) fault("the goal led to the wrong page");
      await page.waitForTimeout(1000);
      await page.locator("#dock-earn").fill("300000");
      await page.locator("#dock-earn").blur();
      await page.locator(".zoom button").first().click();
      if ((await page.inputValue("#dock-earn")) !== "250,000") fault("undo did not bring the pay back");
      await page.reload();
      await page.waitForSelector(".dock");
      await settle(page);
      if (await page.locator(".welcome").count()) fault("asked again on the second visit");
      for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight").then(() => settle(page));
      await page.locator(".rate-ask").waitFor();
      await page.waitForTimeout(700);
      await fits("the question", ".rate-ask");
      await page.locator(".rate-ask .ghost-pill").nth(1).click();
      await fits("the reasons", ".rate-ask");
      await page.locator(".rate-ask .ghost-pill").nth(1).click();
      await page.locator(".rate-ask").waitFor({ state: "detached" });
      if ((await page.evaluate(() => localStorage.getItem("rated"))) !== "1") fault("the answer was not remembered");
      await context.close();
    }]);
for (const lang of ["en", "si", "ta"])
  for (const size of [SMALL, DESK])
    jobs.push([`two plans ${lang} ${size.join("x")}`, async (name) => {
      const { page, context, fault } = await open({ lang, size, hash: "", store: { pay: pay(300000) } }, name);
      await page.locator(".plan-pill").click();
      await page.locator(".plan-ahead .ghost-pill").click();
      await page.locator(".plan-slots .pill").first().click();
      await page.locator(".plan-slots input").first().fill("Now job");
      await page.locator(".plan-slots li").nth(1).locator("button").first().click();
      await settle(page);
      const wide = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d.scrollWidth - d.clientWidth; });
      if (wide > 1) fault(`scrolls ${wide}px sideways`);
      await axe(page, fault);
      if ((await page.locator(".plan-rows li").count()) !== 12) fault("does not show three plans side by side");
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("plans")));
      if (kept[0].name !== "Now job" || !kept[1].pay.includes("300000")) fault("the plans were not kept");
      await page.locator(".plan-slots .icon").first().click();
      if (await page.evaluate(() => JSON.parse(localStorage.getItem("plans"))[0])) fault("the plan was not deleted");
      await context.close();
    }]);
// On a slow line the words of a language come late. The first question waits for them, ready to type in
for (const lang of ["si", "ta"])
  jobs.push([`slow words ${lang}`, async (name) => {
    const { page, context, fault } = await open({ lang, coached: false, motion: "no-preference" }, name);
    await context.route("**/*.js", async (route) => {
      const got = await route.fetch();
      const words = (await got.text()).includes(lang === "si" ? "ඔබේ" : "உங்கள்");
      if (words) await new Promise((r) => setTimeout(r, 900));
      await route.fulfill({ response: got });
    });
    await page.reload();
    await page.waitForSelector(".welcome");
    await page.waitForTimeout(300);
    await page.keyboard.type("250000");
    if ((await page.inputValue(".welcome input")) !== "250,000") fault("typing went nowhere");
    await context.close();
  }]);
// The PDF is five full pages, with nothing past the bottom, whatever is put in
const REPORTS = {
  plain: { hash: pay(400000) },
  small: { hash: pay(45000) },
  huge: { hash: pay(9000000, "&fixed=900000&variable=700000") },
  foreign: { hash: pay(900000).replace("employee", "foreign") },
  busy: { hash: pay(650000, "&fixed=50000&interest=9000&rentMonthly=60000&local=300000&dividends=100000&gain=900000"), store: { costs: JSON.stringify(["lease", "house", "card", "school", "health", "food", "fuel", "phone", "family", "fun"].map((kind, i) => ({ id: `c${i}`, kind, name: "", value: 35000, vat: 0 }))) } },
};
for (const lang of ["en", "si", "ta"])
  jobs.push([`report ${lang}`, async (name) => {
    for (const [what, given] of Object.entries(REPORTS)) {
      const { page, context, fault } = await open({ lang, size: DESK, ...given }, name);
      await page.locator(".tab").nth(4).click();
      await page.waitForSelector("a[download]", { timeout: 60000 }).catch(() => fault(`${what}: no report`));
      const over = await page.locator(".report-pages li").evaluateAll((l) => l.map((k) => Number(k.dataset.over)));
      if (over.length !== 5) fault(`${what}: ${over.length} pages`);
      over.forEach((v, i) => v > 0 && fault(`${what}: page ${i + 1} runs ${v}px past the bottom`));
      await context.close();
    }
  }]);
jobs.push(["filing switches", async (name) => {
  const { page, context, fault } = await open({ hash: `${pay(400000)}&at=file` }, name);
  const before = await page.locator("h1").innerText();
  await page.locator(".board button").first().click();
  await settle(page);
  if ((await page.locator("h1").innerText()) === before) fault("a tap did not change the answer");
  await context.close();
}]);
jobs.push(["a followed link asks nothing", async (name) => {
  const { page, context, fault } = await open({ hash: pay(123000), coached: false }, name);
  await settle(page);
  if (await page.locator(".welcome").count()) fault("was asked for pay");
  await context.close();
}]);
jobs.push(["without the internet", async (name) => {
  const { page, context, fault } = await open({ lang: "ta", size: DESK, store: { pay: pay(345000) } }, name);
  page.removeAllListeners("console");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector(".dock").catch(() => fault("did not open"));
  await page.waitForFunction(() => document.querySelector("#dock-earn")?.value === "345,000", null, { timeout: 5000 }).catch(() => fault("lost the pay"));
  await page.locator(".tab").nth(2).click();
  await page.waitForSelector("dialog[open] input").catch(() => fault("a screen did not open"));
  await context.close();
}]);

const list = jobs.filter(([name]) => !ONLY || name.includes(ONLY));
const started = Date.now();
let views = 0;
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE) || 6 }, async () => {
  for (let job; (job = list.shift()); ) {
    const [name, run] = job;
    const walked = (await run(name).catch((e) => void faults.add(`${name}: ${e.message.split("\n").slice(0, 3).join(" ")}`))) ?? 0;
    views += walked;
  }
}));
await browser.close();
close();
console.log(`${views} views walked in ${Math.round((Date.now() - started) / 1000)}s`);
if (faults.size) {
  console.error([...faults].join("\n"));
  console.error(`${faults.size} faults`);
  process.exit(1);
}
