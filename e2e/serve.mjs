/** Serves the built site from out/, the way GitHub Pages does. PORT changes the port. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain", ".xml": "application/xml" };

export function serve(port = 0) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const send = async (file, code) => {
      const body = await readFile(join(OUT, file));
      res.writeHead(code, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    };
    try {
      await send(path.endsWith("/") ? `${path}index.html` : path, 200);
    } catch {
      await send("404.html", 404).catch(() => res.writeHead(404).end());
    }
  });
  return new Promise((done) => server.listen(port, () => done({ url: `http://localhost:${server.address().port}`, close: () => server.close() })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(Number(process.env.PORT) || 3000)).url);
