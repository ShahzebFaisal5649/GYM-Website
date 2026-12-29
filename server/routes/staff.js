// Trainer and admin screens.
import { fail, v, need, notify, hashPassword, newToken, dayIn, addDays, weekday, zoned, when, isTimeZone } from "../lib.js";
import { PLANS } from "../../public/js/rules.js";
import { lockSession, promote, releaseMember } from "./schedule.js";

const coachOf = async (q, me) => {
  need(me, "trainer", "admin");
  const [c] = await q("select id from coaches where user_id=$1", [me.id]);
  return c?.id || 0;
};
const PHOTO = /^\d{10}-[0-9a-f]{12}$|^$/;

const coachFields = (b) => [
  v.str(b.name, "Name", { min: 2, max: 60 }), v.opt(b.title, "Speciality", 80), v.opt(b.bio, "Bio", 400), v.opt(b.certs, "Qualifications", 120),
  v.int(b.start_hour, "First hour", 5, 22), v.int(b.end_hour, "Last hour", 6, 23),
];
const classFields = (b) => [
  v.str(b.name, "Class name", { min: 2, max: 60 }), v.opt(b.blurb, "Description", 200), v.str(b.level, "Intensity", { max: 20 }),
  v.int(b.mins, "Minutes", 10, 180), v.int(b.capacity, "Places", 1, 200),
];

// Cancels every live booking matching the condition and tells the people affected.
async function releaseBookings(q, where, params, message, tz) {
  const rows = await q(`update bookings set status='cancelled' where status <> 'cancelled' and starts_at > now() and ${where} returning user_id, starts_at`, params);
  for (const r of rows) await notify(q, [r.user_id], `${message} ${when(r.starts_at, tz)}.`, "classes.html");
}

// Cancels a trainer's upcoming one-to-one sessions and tells the members.
async function releaseCoach(q, coachId, name, tz) {
  const cancelled = await q("update pt_bookings set status='cancelled' where coach_id=$1 and status='booked' and starts_at > now() returning user_id, starts_at", [coachId]);
  for (const c of cancelled) await notify(q, [c.user_id], `${name} is no longer taking sessions. Cancelled: ${when(c.starts_at, tz)}.`, "trainers.html");
}

export default [
  /* ---------- Trainer ---------- */
  ["GET", "/coach/overview", async ({ db, me, tz }) => {
    const q = db.query, coach = await coachOf(q, me), today = dayIn(new Date(), tz);
    const sessions = [];
    // Yesterday through next week, so attendance can still be marked after a class.
    for (let i = -1; i <= 7; i++) {
      const day = addDays(today, i);
      const slots = await q(
        `select s.id as slot, s.time, c.name, c.capacity from slots s join classes c on c.id=s.class_id
         where s.weekday=$1 and c.active and ($2 or s.coach_id=$3) order by s.time`, [weekday(day), me.role === "admin", coach]);
      for (const s of slots) {
        const people = await q(
          `select b.id, b.status, b.attended, u.name from bookings b join users u on u.id=b.user_id
           where b.slot_id=$1 and b.day=$2 and b.status <> 'cancelled' order by b.status, b.created_at`, [s.slot, day]);
        const [off] = await q("select reason from cancellations where slot_id=$1 and day=$2", [s.slot, day]);
        sessions.push({ ...s, day, starts_at: zoned(day, s.time, tz).toISOString(), people, cancelled: off ? off.reason || "Cancelled" : null });
      }
    }
    const pt = await q(
      `select p.id, p.starts_at, p.notes, u.id as user_id, u.name from pt_bookings p join users u on u.id=p.user_id
       where p.coach_id=$1 and p.status='booked' and p.starts_at > now() - interval '1 day' order by p.starts_at`, [coach]);
    // Members this trainer works with: a session, or a class they teach.
    const clients = await q(
      `select u.id, u.name, u.goal from users u where u.id <> $3 and ($1 or u.id in (select user_id from pt_bookings where coach_id=$2 and status='booked')
         or u.id in (select b.user_id from bookings b join slots s on s.id=b.slot_id where s.coach_id=$2 and b.status='booked'))
       order by u.name limit 200`, [me.role === "admin", coach, me.id]);
    const plans = await q(
      `select p.id, p.name, p.moves, u.name as member from plans p join users u on u.id=p.user_id where p.author_id=$1 order by p.id desc limit 50`, [me.id]);
    return { linked: !!coach, sessions, pt, clients, plans };
  }],

  ["POST", "/coach/attendance", async ({ db, me, body }) => {
    const coach = await coachOf(db.query, me);
    const attended = body.attended === null ? null : !!body.attended;
    const rows = await db.query(
      `update bookings set attended=$1 where id=$2 and status='booked' and starts_at < now() + interval '30 minutes'
       and ($3 or slot_id in (select id from slots where coach_id=$4)) returning id`,
      [attended, v.id(body.booking, "Booking"), me.role === "admin", coach]);
    if (!rows.length) fail(400, "Attendance can be marked from 30 minutes before the class starts.");
  }],

  ["POST", "/coach/cancel-session", async ({ db, me, body, tz }) => {
    const slot = v.id(body.slot, "Class"), day = v.day(body.day), reason = v.opt(body.reason, "Reason", 120);
    const coach = await coachOf(db.query, me);
    await db.tx(async (q) => {
      await lockSession(q, slot, day);
      const [s] = await q("select c.name, s.coach_id, s.time, s.weekday from slots s join classes c on c.id=s.class_id where s.id=$1", [slot]);
      if (!s || (me.role !== "admin" && s.coach_id !== coach)) fail(404, "That class session was not found.");
      if (s.weekday !== weekday(day) || zoned(day, s.time, tz) <= new Date()) fail(400, "Only upcoming sessions can be cancelled.");
      await q("insert into cancellations (slot_id, day, reason) values ($1,$2,$3) on conflict (slot_id, day) do update set reason=excluded.reason", [slot, day, reason]);
      await releaseBookings(q, "slot_id=$1 and day=$2", [slot, day], `${s.name} was cancelled${reason ? ` (${reason})` : ""}:`, tz);
    });
  }],

  ["POST", "/coach/plans", async ({ db, me, body }) => {
    const coach = await coachOf(db.query, me);
    const userId = v.id(body.user, "Member"), name = v.str(body.name, "Plan name", { max: 60 }), note = v.opt(body.note, "Note", 300);
    if (!Array.isArray(body.moves) || !body.moves.length || body.moves.length > 12) fail(400, "Add between 1 and 12 exercises.");
    const moves = body.moves.map((m) => ({ name: v.str(m?.name, "Exercise", { max: 60 }), cue: v.opt(m?.cue, "Sets and reps", 120) }));
    const [ok] = await db.query(
      `select 1 as x from users u where u.id=$1 and ($2 or u.id in (select user_id from pt_bookings where coach_id=$3 and status='booked')
        or u.id in (select b.user_id from bookings b join slots s on s.id=b.slot_id where s.coach_id=$3 and b.status='booked'))`,
      [userId, me.role === "admin", coach]);
    if (!ok) fail(403, "You can write plans for members you train.");
    await db.query("insert into plans (user_id, author_id, name, note, moves) values ($1,$2,$3,$4,$5)", [userId, me.id, name, note, JSON.stringify(moves)]);
    await notify(db.query, [userId], `${me.name} wrote you a workout plan: ${name}.`, "workout-plan.html");
  }],
  ["DELETE", "/coach/plans/:id", async ({ db, me, params }) => {
    need(me, "trainer", "admin");
    const rows = await db.query("delete from plans where id=$1 and (author_id=$2 or $3) returning id", [v.id(params.id, "Plan"), me.id, me.role === "admin"]);
    if (!rows.length) fail(404, "Plan was not found.");
  }],

  /* ---------- Admin ---------- */
  ["GET", "/admin/overview", async ({ db, me, settings, tz }) => {
    need(me, "admin");
    const q = db.query, today = dayIn(new Date(), tz);
    const [counts] = await q(
      `select count(*) filter (where role='member')::int as members, count(*) filter (where role='member' and paid_until >= $1)::int as paid,
         count(*) filter (where created_at > now() - interval '30 days')::int as joined from users`, [today]);
    const [money] = await q("select coalesce(sum(amount),0)::numeric as total from payments where created_at > now() - interval '30 days'");
    const booked = await q(
      `select day, count(*)::int as n from bookings where status='booked' and day between $1 and $2 group by day`, [addDays(today, -6), addDays(today, 7)]);
    const by = new Map(booked.map((r) => [r.day, r.n]));
    const { id, ...gym } = settings;
    return {
      counts, takings: money.total, gym,
      bookings: Array.from({ length: 14 }, (_, i) => { const day = addDays(today, i - 6); return { day, n: by.get(day) || 0 }; }),
      members: await q("select id, name, email, role, status, plan, billing, paid_until, created_at from users order by created_at desc, id desc limit 500"),
      messages: await q("select * from messages order by (status='new') desc, id desc limit 100"),
      coaches: await q("select k.*, u.email from coaches k left join users u on u.id=k.user_id where k.active order by k.id"),
      classes: await q("select * from classes where active order by id"),
      slots: await q("select s.* from slots s join classes c on c.id=s.class_id where c.active order by s.weekday, s.time"),
      equipment: await q("select * from equipment order by id"),
      challenges: await q("select * from challenges order by id"),
    };
  }],

  ["PATCH", "/admin/members/:id", async ({ db, me, params, body, tz }) => {
    need(me, "admin");
    const id = v.id(params.id, "Person");
    if (id === me.id) fail(400, "You cannot change your own role or status.");
    const role = v.oneOf(body.role, ["member", "trainer", "admin"], "Role"), status = v.oneOf(body.status, ["active", "disabled"], "Status");
    await db.tx(async (q) => {
      const rows = await q("update users set role=$1, status=$2 where id=$3 returning name", [role, status, id]);
      if (!rows.length) fail(404, "Person was not found.");
      if (status === "disabled") {
        await q("delete from sessions where user_id=$1", [id]);
        await releaseMember(q, id, tz);
        await q("update pt_bookings set status='cancelled' where user_id=$1 and starts_at > now()", [id]);
      }
      // A new trainer gets a public profile so members can book them.
      if (role === "trainer") {
        await q("update coaches set active=true where user_id=$1", [id]);
        await q("insert into coaches (user_id, name) values ($1,$2) on conflict (user_id) do nothing", [id, rows[0].name]);
      } else if (role === "member") {
        const [c] = await q("update coaches set active=false where user_id=$1 and active returning id", [id]);
        if (c) await releaseCoach(q, c.id, rows[0].name, tz);
      }
    });
  }],

  ["POST", "/admin/members/:id/payment", async ({ db, me, params, body, tz }) => {
    need(me, "admin");
    const id = v.id(params.id, "Person");
    const amount = v.num(body.amount, "Amount", 0, 100000), method = v.oneOf(body.method, ["cash", "card terminal", "bank transfer"], "Method");
    const until = v.day(body.paid_until, "Paid until");
    if (until < dayIn(new Date(), tz)) fail(400, "Paid until cannot be in the past.");
    const [person] = await db.query("select paid_until from users where id=$1", [id]);
    if (!person) fail(404, "Person was not found.");
    if (person.paid_until && until < person.paid_until) fail(400, `They are already paid until ${person.paid_until}. Choose that date or later.`);
    await db.query("update users set paid_until=$1 where id=$2", [until, id]);
    await db.query("insert into payments (user_id, amount, method, paid_until, recorded_by) values ($1,$2,$3,$4,$5)", [id, amount, method, until, me.id]);
    await notify(db.query, [id], `Payment received at the desk. Your membership is paid until ${until}.`, "pricing.html");
  }],

  // There is no email service, so an admin hands over a one-time password in person.
  ["POST", "/admin/members/:id/password", async ({ db, me, params }) => {
    need(me, "admin");
    const id = v.id(params.id, "Person");
    if (id === me.id) fail(400, "Change your own password in Account settings.");
    const password = newToken().slice(0, 12);
    const rows = await db.query("update users set password_hash=$1 where id=$2 returning id", [await hashPassword(password), id]);
    if (!rows.length) fail(404, "Person was not found.");
    await db.query("delete from sessions where user_id=$1", [id]);
    return { password };
  }],

  ["POST", "/admin/messages/:id", async ({ db, me, params, body }) => {
    need(me, "admin");
    const reply = v.opt(body.reply, "Reply", 800);
    const rows = await db.query("update messages set status='done', reply=$1 where id=$2 returning user_id, subject", [reply, v.id(params.id, "Message")]);
    if (!rows.length) fail(404, "Message was not found.");
    if (reply && rows[0].user_id) await notify(db.query, [rows[0].user_id], `The gym replied to your ${rows[0].subject.toLowerCase()} message.`, "contact.html");
  }],

  ["POST", "/admin/classes", async ({ db, me, body }) => {
    need(me, "admin");
    await db.query("insert into classes (name, blurb, level, mins, capacity) values ($1,$2,$3,$4,$5)", classFields(body));
  }],
  ["PATCH", "/admin/classes/:id", async ({ db, me, params, body, tz }) => {
    need(me, "admin");
    const id = v.id(params.id, "Class"), fields = classFields(body);
    await db.tx(async (q) => {
      const rows = await q("update classes set name=$1, blurb=$2, level=$3, mins=$4, capacity=$5 where id=$6 and active returning id", [...fields, id]);
      if (!rows.length) fail(404, "Class was not found.");
      // More places may let people off the waitlist.
      for (const w of await q("select distinct b.slot_id, b.day from bookings b join slots s on s.id=b.slot_id where s.class_id=$1 and b.status='waitlist' and b.starts_at > now()", [id])) {
        await lockSession(q, w.slot_id, w.day);
        await promote(q, w.slot_id, w.day, tz);
      }
    });
  }],
  ["DELETE", "/admin/classes/:id", async ({ db, me, params, tz }) => {
    need(me, "admin");
    const id = v.id(params.id, "Class");
    await db.tx(async (q) => {
      const rows = await q("update classes set active=false where id=$1 and active returning name", [id]);
      if (!rows.length) fail(404, "Class was not found.");
      await releaseBookings(q, "slot_id in (select id from slots where class_id=$1)", [id], `${rows[0].name} is no longer running:`, tz);
    });
  }],
  ["POST", "/admin/slots", async ({ db, me, body }) => {
    need(me, "admin");
    const classId = v.id(body.class_id, "Class"), coach = body.coach_id ? v.id(body.coach_id, "Trainer") : null;
    if (!(await db.query("select 1 as x from classes where id=$1 and active", [classId])).length) fail(404, "Class was not found.");
    if (coach && !(await db.query("select 1 as x from coaches where id=$1 and active", [coach])).length) fail(404, "Trainer was not found.");
    await db.query("insert into slots (class_id, coach_id, weekday, time) values ($1,$2,$3,$4)", [classId, coach, v.int(body.weekday, "Day", 0, 6), v.time(body.time)]);
  }],
  ["DELETE", "/admin/slots/:id", async ({ db, me, params, tz }) => {
    need(me, "admin");
    const id = v.id(params.id, "Time");
    await db.tx(async (q) => {
      await releaseBookings(q, "slot_id=$1", [id], "A class time was removed. Your booking is cancelled:", tz);
      const rows = await q("delete from slots where id=$1 returning id", [id]);
      if (!rows.length) fail(404, "That time was not found.");
    });
  }],

  ["POST", "/admin/coaches", async ({ db, me, body }) => {
    need(me, "admin");
    const f = coachFields(body);
    if (f[5] <= f[4]) fail(400, "The last hour must be after the first hour.");
    await db.query("insert into coaches (name, title, bio, certs, start_hour, end_hour) values ($1,$2,$3,$4,$5,$6)", f);
  }],
  ["PATCH", "/admin/coaches/:id", async ({ db, me, params, body }) => {
    need(me, "admin");
    const f = coachFields(body), photo = String(body.photo || "");
    if (f[5] <= f[4]) fail(400, "The last hour must be after the first hour.");
    if (!PHOTO.test(photo)) fail(400, "Photo id is not valid.");
    const rows = await db.query("update coaches set name=$1, title=$2, bio=$3, certs=$4, start_hour=$5, end_hour=$6 where id=$7 and active returning id", [...f, v.id(params.id, "Trainer")]);
    if (!rows.length) fail(404, "Trainer was not found.");
  }],
  ["DELETE", "/admin/coaches/:id", async ({ db, me, params, tz }) => {
    need(me, "admin");
    const id = v.id(params.id, "Trainer");
    await db.tx(async (q) => {
      const rows = await q("update coaches set active=false where id=$1 and active returning name", [id]);
      if (!rows.length) fail(404, "Trainer was not found.");
      await releaseCoach(q, id, rows[0].name, tz);
    });
  }],

  ["PUT", "/admin/settings", async ({ db, me, body }) => {
    need(me, "admin");
    if (!isTimeZone(body.timezone)) fail(400, "Time zone is not valid. Use a name such as Europe/London.");
    if (!Array.isArray(body.hours) || body.hours.length > 10) fail(400, "Opening hours are not valid.");
    const hours = body.hours.map((h) => [v.str(h?.[0], "Day", { max: 40 }), v.str(h?.[1], "Hours", { max: 60 })]);
    await db.query("update settings set timezone=$1, address=$2, phone=$3, email=$4, hours=$5 where id=1",
      [body.timezone, v.opt(body.address, "Address", 160), v.opt(body.phone, "Phone", 40), body.email ? v.email(body.email) : "", JSON.stringify(hours)]);
  }],
  ["POST", "/admin/announce", async ({ db, me, body }) => {
    need(me, "admin");
    const text = v.str(body.body, "Announcement", { min: 4, max: 300 });
    const rows = await db.query("insert into notifications (user_id, body) select id, $1 from users where status='active' and id <> $2 returning id", [text, me.id]);
    return { sent: rows.length };
  }],
  ["POST", "/admin/equipment", async ({ db, me, body }) => {
    need(me, "admin");
    await db.query("insert into equipment (name, total) values ($1,$2) on conflict (name) do update set total=excluded.total",
      [v.str(body.name, "Equipment", { max: 40 }), v.int(body.total, "How many", 0, 500)]);
  }],
  ["DELETE", "/admin/equipment/:id", async ({ db, me, params }) => {
    need(me, "admin");
    await db.query("delete from equipment where id=$1", [v.id(params.id)]);
  }],
  ["POST", "/admin/challenges", async ({ db, me, body }) => {
    need(me, "admin");
    await db.query("insert into challenges (name, days) values ($1,$2)", [v.str(body.name, "Challenge", { max: 60 }), v.int(body.days, "Days", 1, 365)]);
  }],
  ["DELETE", "/admin/challenges/:id", async ({ db, me, params }) => {
    need(me, "admin");
    await db.query("delete from challenges where id=$1", [v.id(params.id)]);
  }],
];
