// Class timetable, capacity and waitlist, and one-to-one trainer sessions.
import { fail, v, notify, dayIn, addDays, weekday, zoned, when, rateLimit } from "../lib.js";
import { PLANS } from "../../public/js/rules.js";

const DAYS_AHEAD = 14;
export const CANCEL_HOURS = 2;

export async function timetable(q, tz, meId, days = DAYS_AHEAD) {
  const slots = await q(
    `select s.id, s.weekday, s.time, c.id as class_id, c.name, c.blurb, c.level, c.mins, c.capacity, c.photo, k.name as coach
     from slots s join classes c on c.id=s.class_id left join coaches k on k.id=s.coach_id where c.active`);
  const today = dayIn(new Date(), tz), end = addDays(today, days - 1);
  const counts = await q(
    `select slot_id, day, count(*) filter (where status='booked')::int as booked, count(*) filter (where status='waitlist')::int as waiting
     from bookings where day between $1 and $2 and status <> 'cancelled' group by slot_id, day`, [today, end]);
  const mine = meId ? await q("select id, slot_id, day, status from bookings where user_id=$1 and status <> 'cancelled' and day between $2 and $3", [meId, today, end]) : [];
  const off = await q("select slot_id, day, reason from cancellations where day between $1 and $2", [today, end]);
  const key = (r) => `${r.slot_id}|${r.day}`;
  const count = new Map(counts.map((r) => [key(r), r])), my = new Map(mine.map((r) => [key(r), r])), gone = new Map(off.map((r) => [key(r), r]));
  const out = [], now = Date.now();
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    for (const s of slots) {
      if (s.weekday !== weekday(day)) continue;
      const starts = zoned(day, s.time, tz);
      if (starts.getTime() <= now) continue;
      const k = `${s.id}|${day}`, n = count.get(k), m = my.get(k);
      out.push({
        slot: s.id, day, starts_at: starts.toISOString(), class_id: s.class_id, name: s.name, mins: s.mins, coach: s.coach || "To be confirmed",
        level: s.level, capacity: s.capacity, spots: Math.max(0, s.capacity - (n?.booked || 0)), waiting: n?.waiting || 0,
        booking: m ? { id: m.id, status: m.status } : null, cancelled: gone.has(k) ? gone.get(k).reason || "Cancelled" : null,
      });
    }
  }
  return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

// People who checked in and have not left. A forgotten check-out stops counting after three hours.
export const STAY_HOURS = 3;
export const onFloor = async (q) => (await q(
  `select count(distinct user_id)::int as n from visits where left_at is null and entered_at > now() - make_interval(hours => $1)`, [STAY_HOURS]))[0].n;

export async function site({ db, me, settings, tz }) {
  const q = db.query;
  const classes = await q("select id, name, blurb, level, mins, capacity, photo from classes where active order by id");
  const coaches = await q("select id, name, title, bio, certs, photo, start_hour, end_hour from coaches where active order by id");
  const { id, ...gym } = settings;
  return { gym, classes, coaches, sessions: await timetable(q, tz, me?.id), floor: { now: await onFloor(q) } };
}

export async function upcoming(q, userId) {
  const classes = await q(
    `select b.id, b.status, b.starts_at, c.name, c.mins, k.name as coach from bookings b join slots s on s.id=b.slot_id
     join classes c on c.id=s.class_id left join coaches k on k.id=s.coach_id
     where b.user_id=$1 and b.status <> 'cancelled' and b.starts_at > now() order by b.starts_at`, [userId]);
  const pt = await q(
    `select p.id, p.status, p.starts_at, p.notes, k.name as coach from pt_bookings p join coaches k on k.id=p.coach_id
     where p.user_id=$1 and p.status='booked' and p.starts_at > now() order by p.starts_at`, [userId]);
  return [...classes.map((r) => ({ ...r, type: "class" })), ...pt.map((r) => ({ ...r, type: "pt", name: `Session with ${r.coach}`, mins: 60 }))]
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

// Fills free places from the waitlist, oldest first. Caller holds the session lock.
export async function promote(q, slotId, day, tz) {
  const [c] = await q("select c.capacity, c.name from slots s join classes c on c.id=s.class_id where s.id=$1", [slotId]);
  const [n] = await q("select count(*)::int as n from bookings where slot_id=$1 and day=$2 and status='booked'", [slotId, day]);
  const next = await q("select id, user_id, starts_at from bookings where slot_id=$1 and day=$2 and status='waitlist' and starts_at > now() order by created_at, id limit $3",
    [slotId, day, Math.max(0, c.capacity - n.n)]);
  for (const b of next) {
    await q("update bookings set status='booked' where id=$1", [b.id]);
    await notify(q, [b.user_id], `A place opened up. You are now booked into ${c.name}, ${when(b.starts_at, tz)}.`, "classes.html");
  }
}

// Frees every upcoming class place a person holds and passes it to the waitlist.
export async function releaseMember(q, userId, tz) {
  const rows = await q("select slot_id, day from bookings where user_id=$1 and status <> 'cancelled' and starts_at > now() order by slot_id, day", [userId]);
  for (const b of rows) {
    await lockSession(q, b.slot_id, b.day);
    await q("update bookings set status='cancelled' where user_id=$1 and slot_id=$2 and day=$3", [userId, b.slot_id, b.day]);
    await promote(q, b.slot_id, b.day, tz);
  }
}

export const lockSession = (q, slotId, day) => q("select pg_advisory_xact_lock($1, $2)", [slotId, Math.floor(Date.parse(day) / 864e5)]);

// Free times with this trainer, leaving out hours the member already holds with anyone.
const slotsFor = async (q, coach, tz, userId) => {
  const taken = new Set((await q("select starts_at from pt_bookings where (coach_id=$1 or user_id=$2) and status='booked' and starts_at > now()", [coach.id, userId])).map((r) => r.starts_at));
  const out = [], today = dayIn(new Date(), tz);
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    if (!weekday(day)) continue; // no one-to-one sessions on Sunday
    for (let h = coach.start_hour; h < coach.end_hour; h++) {
      const at = zoned(day, `${String(h).padStart(2, "0")}:00`, tz).toISOString();
      if (!taken.has(at)) out.push(at);
    }
  }
  return out;
};

export default [
  ["GET", "/site", site, { public: true }],

  ["GET", "/bookings", async ({ db, me }) => {
    const past = await db.query(
      `select b.starts_at, b.attended, c.name from bookings b join slots s on s.id=b.slot_id join classes c on c.id=s.class_id
       where b.user_id=$1 and b.status='booked' and b.starts_at <= now() order by b.starts_at desc limit 20`, [me.id]);
    return { upcoming: await upcoming(db.query, me.id), past };
  }],

  ["POST", "/bookings", async ({ db, me, body, tz }) => {
    const slotId = v.id(body.slot, "Class"), day = v.day(body.day);
    return db.tx(async (q) => {
      // One booking at a time per person, so the weekly limit cannot be passed by booking two classes at once.
      await q("select pg_advisory_xact_lock(72700434, $1)", [me.id]);
      await lockSession(q, slotId, day);
      if ((await q("select 1 as x from freezes where user_id=$1 and $2::date between from_day and to_day", [me.id, day])).length) fail(403, "Your membership is paused on that day. End the pause on the Membership page to book.");
      const [s] = await q("select s.weekday, s.time, c.name, c.capacity from slots s join classes c on c.id=s.class_id where s.id=$1 and c.active", [slotId]);
      if (!s || s.weekday !== weekday(day) || day > addDays(dayIn(new Date(), tz), DAYS_AHEAD - 1)) fail(404, "That class session was not found.");
      const starts = zoned(day, s.time, tz);
      if (starts <= new Date()) fail(400, "That session has already started.");
      if ((await q("select 1 as x from cancellations where slot_id=$1 and day=$2", [slotId, day])).length) fail(400, "That session has been cancelled.");
      if ((await q("select 1 as x from bookings where user_id=$1 and slot_id=$2 and day=$3 and status <> 'cancelled'", [me.id, slotId, day])).length) fail(409, "You are already on the list for this session.");
      const limit = PLANS[me.plan]?.weekly;
      if (limit) {
        // Monday to Sunday of the session's week.
        const monday = addDays(day, -((weekday(day) + 6) % 7));
        const [n] = await q("select count(*)::int as n from bookings where user_id=$1 and status <> 'cancelled' and day between $2 and $3", [me.id, monday, addDays(monday, 6)]);
        if (n.n >= limit) fail(403, `The ${me.plan} plan includes ${limit} classes a week. Change plan on the Membership page to book more.`);
      }
      const [n] = await q("select count(*)::int as n from bookings where slot_id=$1 and day=$2 and status='booked'", [slotId, day]);
      const status = n.n < s.capacity ? "booked" : "waitlist";
      await q("insert into bookings (user_id, slot_id, day, starts_at, status) values ($1,$2,$3,$4,$5)", [me.id, slotId, day, starts.toISOString(), status]);
      await notify(q, [me.id], status === "booked" ? `${s.name} booked for ${when(starts, tz)}.` : `You are on the waitlist for ${s.name}, ${when(starts, tz)}.`, "classes.html");
      return { status };
    });
  }],

  ["DELETE", "/bookings/:id", async ({ db, me, params, tz }) => {
    const id = v.id(params.id, "Booking");
    return db.tx(async (q) => {
      const [b] = await q("select * from bookings where id=$1 and user_id=$2 and status <> 'cancelled'", [id, me.id]);
      if (!b) fail(404, "Booking was not found.");
      await lockSession(q, b.slot_id, b.day);
      const left = Date.parse(b.starts_at) - Date.now();
      if (left <= 0 || (b.status === "booked" && left < CANCEL_HOURS * 36e5)) fail(400, `It starts in under ${CANCEL_HOURS} hours, so it can no longer be cancelled.`);
      await q("update bookings set status='cancelled' where id=$1", [id]);
      await promote(q, b.slot_id, b.day, tz);
    });
  }],

  ["GET", "/coaches/:id/slots", async ({ db, me, params, tz }) => {
    const [coach] = await db.query("select * from coaches where id=$1 and active", [v.id(params.id, "Trainer")]);
    if (!coach) fail(404, "Trainer was not found.");
    return { slots: await slotsFor(db.query, coach, tz, me.id) };
  }],

  ["POST", "/pt", async ({ db, me, body, tz }) => {
    await rateLimit(db, `pt:${me.id}`, 20, 3600);
    const id = v.id(body.coach, "Trainer"), notes = v.opt(body.notes, "Notes", 200);
    return db.tx(async (q) => {
      await q("select pg_advisory_xact_lock(72700433, $1)", [id]);
      const [coach] = await q("select * from coaches where id=$1 and active", [id]);
      if (!coach) fail(404, "Trainer was not found.");
      if (coach.user_id === me.id) fail(400, "You cannot book yourself.");
      if (!(await slotsFor(q, coach, tz, me.id)).includes(body.at)) fail(409, "That time is no longer free. Pick another.");
      const [n] = await q("select count(*)::int as n from pt_bookings where user_id=$1 and status='booked' and starts_at > now()", [me.id]);
      if (n.n >= 8) fail(400, "You can hold up to 8 trainer sessions at a time.");
      await q("insert into pt_bookings (user_id, coach_id, starts_at, notes) values ($1,$2,$3,$4)", [me.id, id, body.at, notes]);
      await notify(q, [me.id], `Session with ${coach.name} booked for ${when(body.at, tz)}.`, "trainers.html");
      await notify(q, [coach.user_id], `${me.name} booked a session with you, ${when(body.at, tz)}.`, "coach.html");
    });
  }],

  ["DELETE", "/pt/:id", async ({ db, me, params, tz }) => {
    const [b] = await db.query(
      "select p.*, k.name as coach, k.user_id as coach_user from pt_bookings p join coaches k on k.id=p.coach_id where p.id=$1 and p.user_id=$2 and p.status='booked'",
      [v.id(params.id, "Booking"), me.id]);
    if (!b) fail(404, "Booking was not found.");
    if (Date.parse(b.starts_at) - Date.now() < CANCEL_HOURS * 36e5) fail(400, `It starts in under ${CANCEL_HOURS} hours, so it can no longer be cancelled.`);
    await db.query("update pt_bookings set status='cancelled' where id=$1", [b.id]);
    await notify(db.query, [b.coach_user], `${me.name} cancelled the session on ${when(b.starts_at, tz)}.`, "coach.html");
  }],
];
