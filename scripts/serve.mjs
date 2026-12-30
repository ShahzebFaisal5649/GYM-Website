// Serves public/ and the API from one Node process, for local work.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { nodeHandler } from "../server/app.js";

const root = fileURLToPath(new URL("../public", import.meta.url));
const port = Number(process.env.PORT) || 4110;
process.env.PGLITE_DIR ??= fileURLToPath(new URL("../.data", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".hdr": "application/octet-stream", ".txt": "text/plain; charset=utf-8" };

createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) return nodeHandler(req, res);
  let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\]|\.\.)+/, "");
  if (!path || path === ".") path = "index.html";
  try {
    const data = await readFile(join(root, path));
    res.setHeader("Content-Type", types[extname(path)] || "application/octet-stream");
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
}).listen(port, () => console.log(`FLEX GYM on http://localhost:${port}`));
