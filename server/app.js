// A small router over plain request and response objects, shared by Vercel, local dev and tests.
import { getDb } from "./db.js";
import { HttpError, rateLimit, sha } from "./lib.js";
import auth from "./routes/auth.js";
import schedule from "./routes/schedule.js";
import training from "./routes/training.js";
import community from "./routes/community.js";
import staff from "./routes/staff.js";
import desk from "./routes/desk.js";
import routines from "./routes/routines.js";
import membership from "./routes/membership.js";

const routes = [auth, schedule, training, community, staff, desk, routines, membership].flat().map(([method, path, handler, opts = {}]) => ({
  method, handler, public: !!opts.public,
  keys: [...path.matchAll(/:(\w+)/g)].map((m) => m[1]),
  regex: new RegExp(`^${path.replace(/:\w+/g, "([^/]+)")}$`),
}));

const COOKIE = "flex_session";
const readCookie = (header = "") => header.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || "";

const reply = (status, data, headers = {}) => ({
  status, body: JSON.stringify(data),
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
});

export async function handle({ method, path, query = {}, headers = {}, body = {}, ip = "local" }, db) {
  let cookie;
  const secure = headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  try {
    let route, match;
    for (const r of routes) {
      if (r.method === method && (match = r.regex.exec(path))) { route = r; break; }
    }
    if (!route) return reply(404, { error: "Not found." });
    // Cross-site forms cannot set this header, which blocks request forgery.
    if (method !== "GET" && headers["x-requested-with"] !== "flexgym") return reply(403, { error: "Request blocked." });

    db ??= await getDb();
    if (!db) return reply(503, { error: "Accounts and bookings are not available yet because the database is not connected.", code: "no_database" });

    const token = readCookie(headers.cookie);
    let me = null;
    if (token) {
      [me = null] = await db.query(
        `select u.* from sessions s join users u on u.id=s.user_id
         where s.token_hash=$1 and s.expires_at > now() and u.status='active'`, [sha(token)]);
    }
    if (!route.public && !me) return reply(401, { error: "Sign in to continue." });
    if (method !== "GET" && me) await rateLimit(db, `write:${me.id}`, 240, 300);

    const [settings] = await db.query("select * from settings where id=1");
    const params = Object.fromEntries(route.keys.map((k, i) => [k, match[i + 1]]));
    const out = await route.handler({
      db, me, token, ip, params, query, settings, tz: settings.timezone,
      body: body && typeof body === "object" ? body : {},
      setCookie: (value, maxAge) => { cookie = `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`; },
    });
    return reply(200, out ?? { ok: true }, cookie ? { "Set-Cookie": cookie } : {});
  } catch (e) {
    if (e instanceof HttpError) return reply(e.status, { error: e.message });
    if (e.code === "23505") return reply(409, { error: "That already exists. Refresh and try again." });
    console.error("API error:", e.message);
    return reply(500, { error: "Something went wrong on our side. Please try again." });
  }
}

// Node's http request and response, as used by Vercel and the local server.
export async function nodeHandler(req, res) {
  const url = new URL(req.url, "http://x");
  const query = Object.fromEntries(url.searchParams);
  const path = `/${(query.path ?? url.pathname.replace(/^\/api\/?/, "")).replace(/^\/|\/$/g, "")}`;
  delete query.path;
  let body = req.body;
  if (body === undefined && req.method !== "GET") {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 100 * 1024) { res.statusCode = 413; return res.end('{"error":"That request is too large."}'); }
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks).toString();
  }
  if (typeof body === "string") {
    try { body = body ? JSON.parse(body) : {}; } catch { body = {}; }
  }
  const forwarded = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const out = await handle({ method: req.method, path, query, headers: req.headers, body, ip: forwarded || req.socket?.remoteAddress || "local" });
  res.statusCode = out.status;
  for (const [k, value] of Object.entries(out.headers)) res.setHeader(k, value);
  res.end(out.body);
}
