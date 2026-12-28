import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
export async function verifyPassword(password, stored) {
  const [, salt, key] = (stored || "").split("$");
  if (!key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}
export const newToken = () => randomBytes(32).toString("base64url");
export const sha = (t) => createHash("sha256").update(t).digest("hex");
export const sameSecret = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

export const isDay = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

export const v = {
  str(value, label, { min = 1, max = 200 } = {}) {
    const s = typeof value === "string" ? value.trim() : "";
    if (s.length < min) fail(400, min > 1 ? `${label} needs at least ${min} characters.` : `${label} is required.`);
    if (s.length > max) fail(400, `${label} is too long (${max} characters at most).`);
    return s;
  },
  opt(value, label, max = 200) { return value == null || value === "" ? "" : v.str(value, label, { max }); },
  email(value) {
    const s = v.str(value, "Email", { max: 120 }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(400, "Enter a valid email address.");
    return s;
  },
  password(value) {
    if (typeof value !== "string" || value.length < 8) fail(400, "Use a password with at least 8 characters.");
    if (value.length > 128) fail(400, "Password is too long.");
    return value;
  },
  num(value, label, min = 0, max = 1e9) {
    const n = Number(value);
    if (value === "" || value == null || typeof value === "boolean" || !Number.isFinite(n) || n < min || n > max) fail(400, `${label} must be between ${min} and ${max}.`);
    return n;
  },
  int(value, label, min, max) {
    const n = v.num(value, label, min, max);
    if (!Number.isInteger(n)) fail(400, `${label} must be a whole number.`);
    return n;
  },
  id(value, label = "Item") {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > 2147483647) fail(404, `${label} was not found.`);
    return n;
  },
  day(value, label = "Date") {
    if (!isDay(value)) fail(400, `${label} is not a valid date.`);
    return value;
  },
  // "Today" as the visitor's own calendar sees it, so it must be within a day or so of the server's.
  today(value) {
    const d = v.day(value);
    if (Math.abs(Date.parse(d) - Date.now()) > 2.5 * 864e5) fail(400, "Your device date looks wrong.");
    return d;
  },
  time(value, label = "Time") {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || "")) fail(400, `${label} must be a time such as 18:00.`);
    return value;
  },
  oneOf(value, list, label) {
    if (!list.includes(value)) fail(400, `${label} is not valid.`);
    return value;
  },
};

export async function rateLimit(db, key, limit, seconds) {
  const [row] = await db.query(
    `insert into rate_limits (key, count, reset_at) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at < now() then excluded.reset_at else rate_limits.reset_at end
     returning count`, [key, seconds]);
  if (row.count > limit) fail(429, "Too many attempts. Wait a few minutes and try again.");
}

export const notify = async (q, userIds, body, link = "") => {
  for (const id of new Set(userIds.filter(Boolean))) await q("insert into notifications (user_id, body, link) values ($1,$2,$3)", [id, body, link]);
};

export const need = (me, ...roles) => roles.includes(me.role) || fail(403, "Your account cannot do that.");

/* ---------- Gym-local time ---------- */

const parts = (date, timeZone) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
}).formatToParts(date).map((p) => [p.type, p.value]));

export const dayIn = (date, tz) => { const p = parts(date, tz); return `${p.year}-${p.month}-${p.day}`; };
export const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (day) => new Date(day).getUTCDay();
// The instant at which the clock in `tz` reads this day and time.
export function zoned(day, time, tz) {
  const wall = Date.parse(`${day}T${time}:00Z`);
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(guess), tz);
    guess += wall - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return new Date(guess);
}
export const isTimeZone = (tz) => { try { new Intl.DateTimeFormat("en", { timeZone: String(tz) }); return !!tz; } catch { return false; } };
export const when = (iso, tz) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
