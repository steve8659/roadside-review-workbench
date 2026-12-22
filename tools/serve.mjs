import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";
import handler from "../api/workbench.js";

const directory = fileURLToPath(new URL("../public/", import.meta.url));
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};
const root = resolve(directory);
const port = Number(process.env.REVIEW_PORT ?? 4173);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/workbench") return handler(req, res);
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405).end();
    return;
  }
  try {
    const pathname = decodeURIComponent(url.pathname);
    const target = resolve(root, "." + pathname + (pathname.endsWith("/") ? "index.html" : ""));
    if (!target.startsWith(root + sep) || !contentTypes[extname(target)]) {
      res.writeHead(404).end("Page not found");
      return;
    }
    const asset = await readFile(target);
    res.writeHead(200, {"Content-Type": contentTypes[extname(target)], "X-Content-Type-Options": "nosniff"});
    res.end(req.method === "HEAD" ? undefined : asset);
  } catch {
    res.writeHead(404).end("Page not found");
  }
});
server.listen(port, "127.0.0.1", () => console.log(`Roadside Review running at http://127.0.0.1:${port}`));
