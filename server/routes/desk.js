// Member check-in passes, the front desk and visit history.
import { randomInt } from "node:crypto";
import { fail, v, need, rateLimit, dayIn, addDays, weekday } from "../lib.js";
import { onFloor, STAY_HOURS } from "./schedule.js";

// No 0/O or 1/I, so a code can be read out loud at the desk.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const WEEKS = 12;

async function passCode(q, userId) {
  const [found] = await q("select code from passes where user_id=$1", [userId]);
  if (found) return found.code;
  await q("insert into passes (user_id, code) values ($1,$2) on conflict (user_id) do nothing", [userId, newCode()]);
  return (await q("select code from passes where user_id=$1", [userId]))[0].code;
}

// Days with a visit or a logged workout, and the run of weeks that each have at least one.
async function consistency(q, userId, tz) {
  const today = dayIn(new Date(), tz), monday = addDays(today, -((weekday(today) + 6) % 7));
  const from = addDays(monday, -7 * (WEEKS - 1));
  const stamps = await q(
    `select entered_at as at from visits where user_id=$1 and entered_at > now() - interval '400 days'
     union all select created_at as at from workouts where user_id=$1 and created_at > now() - interval '400 days'`, [userId]);
  const days = new Map();
  for (const s of stamps) { const d = dayIn(new Date(s.at), tz); days.set(d, (days.get(d) || 0) + 1); }
  const weeks = new Set([...days.keys()].map((d) => addDays(d, -((weekday(d) + 6) % 7))));
  // The current week does not break a streak until it is over.
  let streak = 0;
  for (let w = weeks.has(monday) ? monday : addDays(monday, -7); weeks.has(w); w = addDays(w, -7)) streak++;
  const grid = Array.from({ length: WEEKS * 7 }, (_, i) => { const d = addDays(from, i); return { day: d, n: days.get(d) || 0, future: d > today }; });
  return { grid, streak, days: grid.filter((g) => g.n).length };
}

export default [
  ["GET", "/pass", async ({ db, me, tz }) => {
    const q = db.query;
    return {
      code: await passCode(q, me.id), floor: await onFloor(q), ...(await consistency(q, me.id, tz)),
      visits: await q("select id, entered_at, left_at from visits where user_id=$1 order by entered_at desc limit 10", [me.id]),
    };
  }],
  // A lost or shared pass is replaced; the old code stops working.
  ["POST", "/pass/renew", async ({ db, me }) => {
    await rateLimit(db, `pass:${me.id}`, 5, 3600);
    await passCode(db.query, me.id);
    const code = newCode();
    await db.query("update passes set code=$1 where user_id=$2", [code, me.id]);
    return { code };
  }],

  ["POST", "/desk/checkin", async ({ db, me, body, tz }) => {
    need(me, "trainer", "admin");
    const code = v.str(body.code, "Pass code", { max: 40 }).toUpperCase().replace(/^FLEXGYM:/, "").replace(/[\s-]/g, "");
    return db.tx(async (q) => {
      const [u] = await q("select u.id, u.name, u.plan, u.paid_until, u.status from passes p join users u on u.id=p.user_id where p.code=$1", [code]);
      if (!u || u.status !== "active") fail(404, "No active member has that pass code.");
      await q("select pg_advisory_xact_lock(72700434, $1)", [u.id]);
      const today = dayIn(new Date(), tz);
      if ((await q("select 1 as x from visits where user_id=$1 and left_at is null and entered_at > now() - make_interval(hours => $2)", [u.id, STAY_HOURS])).length) fail(409, `${u.name} is already checked in.`);
      const [pause] = await q("select to_day from freezes where user_id=$1 and $2::date between from_day and to_day limit 1", [u.id, today]);
      if (pause) fail(403, `${u.name}'s membership is paused until ${pause.to_day}.`);
      await q("insert into visits (user_id, checked_by) values ($1,$2)", [u.id, me.id]);
      // A class starting around now is marked as attended at the same time.
      const classes = await q(
        `update bookings set attended=true where user_id=$1 and status='booked'
         and starts_at between now() - interval '30 minutes' and now() + interval '30 minutes' returning slot_id`, [u.id]);
      return { name: u.name, plan: u.plan, paid: !!u.paid_until && u.paid_until >= today, paid_until: u.paid_until, classes: classes.length };
    });
  }],
  ["POST", "/desk/checkout", async ({ db, me, body }) => {
    need(me, "trainer", "admin");
    const rows = await db.query("update visits set left_at=now() where id=$1 and left_at is null returning id", [v.id(body.visit, "Visit")]);
    if (!rows.length) fail(404, "That visit is already closed.");
  }],
  ["GET", "/desk", async ({ db, me, tz }) => {
    need(me, "trainer", "admin");
    const q = db.query;
    const recent = await q(
      `select v.id, v.entered_at, v.left_at, u.name, u.plan from visits v join users u on u.id=v.user_id
       where v.entered_at > now() - interval '28 days' order by v.entered_at desc limit 4000`);
    const today = dayIn(new Date(), tz);
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" });
    const hours = Array(24).fill(0);
    for (const r of recent) hours[Number(hour.format(new Date(r.entered_at)))]++;
    const todays = recent.filter((r) => dayIn(new Date(r.entered_at), tz) === today);
    const cut = Date.now() - STAY_HOURS * 36e5;
    return { floor: recent.filter((r) => !r.left_at && Date.parse(r.entered_at) > cut), today: todays.length, recent: todays.slice(0, 30), hours };
  }],
];
