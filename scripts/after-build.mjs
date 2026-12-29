/**
 * Runs after every build. Fails when the first page has grown too big to load well on a slow phone,
 * then writes the service worker that lets the site open without the internet.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Most that the first page may send, in KB after squeezing */
const LIMIT = { js: 300, css: 25 };

const OUT = fileURLToPath(new URL("../out", import.meta.url));
const read = (f) => readFileSync(join(OUT, f));
const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative(OUT, join(f.parentPath, f.name)).split(sep).join("/"));

const html = read("index.html").toString();
let heavy = false;
for (const kind of ["js", "css"]) {
  const used = files.filter((f) => f.startsWith("_next/static/") && f.endsWith(`.${kind}`) && html.includes(f.replace("_next/", "")) && !new RegExp(`<script[^>]*${f.split("/").at(-1)}[^>]*noModule`, "i").test(html));
  const kb = Math.round(used.reduce((s, f) => s + gzipSync(read(f)).length, 0) / 1024);
  console.log(`first page ${kind}: ${kb} KB of ${LIMIT[kind]} KB`);
  heavy ||= kb > LIMIT[kind];
}
if (heavy) {
  console.error("The first page is too big. Load the new part only when it is opened, or raise LIMIT on purpose.");
  process.exit(1);
}

const base = process.env.SITE_URL ? new URL(process.env.SITE_URL).pathname.replace(/\/$/, "") : "";
const wanted = files.filter((f) => f.startsWith("_next/static/") || /^(icon|apple|manifest|favicon)[^/]*\.(svg|png|ico|webmanifest)$/.test(f));
const hash = createHash("sha256");
for (const f of [...wanted, "index.html"].sort()) hash.update(f).update(read(f));
const list = [`${base}/`, ...wanted.map((f) => `${base}/${f}`)];
const source = readFileSync(new URL("./offline.js", import.meta.url), "utf8");
writeFileSync(join(OUT, "sw.js"), source.replace("__NAME__", `lk-tax-${hash.digest("hex").slice(0, 12)}`).replace("__HOME__", `${base}/`).replace('["__FILES__"]', JSON.stringify(list)));
console.log(`works offline: ${list.length} files, ${Math.round(wanted.reduce((s, f) => s + read(f).length, 0) / 1024)} KB`);
