/**
 * Keeps one GitHub issue open while something needs the owner: a daily data source that failed,
 * tax rules not checked for a while, or a rule about to end. GitHub emails the owner when it opens.
 * It closes by itself once all is well.
 */
import { existsSync, readFileSync } from "node:fs";

const LABEL = "needs-attention";
/** Days before the tax rules should be read again */
const STALE = 45;
const SOON = 14;

/** What needs doing, from what failed and the text of rules.ts */
export function findings(faults, rules, today) {
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  const list = faults.map((f) => `**Data source \`${f.step}\` failed**, so the last good figures are still on show. ${f.why}`);
  const checked = rules.match(/CHECKED = "([\d-]+)"/)?.[1];
  if (!checked) list.push("**No check date** was found in `src/lib/rules.ts`.");
  else if (days(checked, today) > STALE) list.push(`**The tax rules were last checked on ${checked}.** Read the Inland Revenue notices, then update \`CHECKED\` in \`src/lib/rules.ts\`.`);
  for (const [, name, body] of rules.matchAll(/^ {2}(\w+): \[(.*)\],$/gm)) {
    const end = [...body.matchAll(/to: "([\d-]+)"/g)].at(-1)?.[1];
    const last = body.lastIndexOf("{");
    // Only the newest line of a rule matters. An older one has already been replaced
    if (!end || !body.slice(last).includes(end) || end < checked) continue;
    const left = days(today, end);
    if (left <= SOON) list.push(`**The rule \`${name}\` ${left < 0 ? "ended" : "ends"} on ${end}.** Check whether it was extended.`);
    }
  return list;
}

async function main() {
  const file = process.argv[2];
  // Without the file the update itself broke, which is worth telling too
  const faults = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [{ step: "all", why: "The daily update did not finish." }];
  const list = findings(faults, readFileSync(new URL("../src/lib/rules.ts", import.meta.url), "utf8"), new Date().toISOString().slice(0, 10));
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, GITHUB_API_URL: api = "https://api.github.com" } = process.env;
  if (!repo || !token) return console.log(list.join("\n") || "nothing to tell");
  const ask = async (path, method = "GET", body) => {
    const r = await fetch(`${api}/repos/${repo}/${path}`, { method, headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`);
    return r.json();
  };
  const [open] = await ask(`issues?labels=${LABEL}&state=open&per_page=1`);
  const text = `${list.map((l) => `- ${l}`).join("\n")}\n\nThe site keeps working meanwhile. This issue closes by itself when all is well.`;
  if (list.length && !open) await ask("issues", "POST", { title: "LK Tax needs a look", body: text, labels: [LABEL], assignees: [repo.split("/")[0]] });
  // Changing the text sends no new email, so a long outage does not become noise
  else if (list.length && open.body !== text) await ask(`issues/${open.number}`, "PATCH", { body: text });
  else if (!list.length && open) await ask(`issues/${open.number}`, "PATCH", { state: "closed" });
  console.log(list.length ? list.join("\n") : "all well");
}
if (process.argv[1]?.endsWith("alert.mjs")) await main();
