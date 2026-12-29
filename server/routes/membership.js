// Pausing a membership, receipts, renewals and gym reports.
import { fail, v, need, notify, dayIn, addDays, weekday, rateLimit } from "../lib.js";
import { FREEZE } from "../../public/js/rules.js";

const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

async function membership(q, userId, tz) {
  const today = dayIn(new Date(), tz);
  const [u] = await q("select plan, billing, paid_until from users where id=$1", [userId]);
  const freezes = await q("select id, from_day, to_day, days from freezes where user_id=$1 order by from_day desc limit 20", [userId]);
  const used = freezes.filter((f) => f.from_day > addDays(today, -365)).reduce((n, f) => n + f.days, 0);
  return {
    ...u, today, freezes, left: Math.max(0, FREEZE.perYear - used),
    active: freezes.find((f) => f.to_day >= today) || null,
    payments: await q("select id, amount, method, paid_until, created_at from payments where user_id=$1 order by id desc limit 24", [userId]),
  };
}

export default [
  ["GET", "/membership", async ({ db, me, tz }) => membership(db.query, me.id, tz)],

  ["POST", "/membership/freeze", async ({ db, me, body, tz }) => {
    await rateLimit(db, `freeze:${me.id}`, 10, 3600);
    const from = v.day(body.from, "Start date"), days = v.int(body.days, "Days", FREEZE.min, FREEZE.max);
    return db.tx(async (q) => {
      await q("select pg_advisory_xact_lock(72700434, $1)", [me.id]);
      const state = await membership(q, me.id, tz), to = addDays(from, days - 1);
      if (from < state.today || from > addDays(state.today, 60)) fail(400, "Start the pause today or within the next 60 days.");
      if (!state.paid_until || state.paid_until < from) fail(400, "Only a paid membership can be paused.");
      if (state.active) fail(409, "You already have a pause planned or running.");
      if (days > state.left) fail(400, `You have ${state.left} pause days left this year.`);
      const held = await q(
        "select 1 as x from bookings where user_id=$1 and status <> 'cancelled' and day between $2 and $3 and starts_at > now() union all select 1 from pt_bookings where user_id=$1 and status='booked' and starts_at > now() and starts_at::date between $2 and $3",
        [me.id, from, to]);
      if (held.length) fail(409, "Cancel your bookings on those days first.");
      await q("insert into freezes (user_id, from_day, to_day, days) values ($1,$2,$3,$4)", [me.id, from, to, days]);
      await q("update users set paid_until = paid_until + $1::int where id=$2", [days, me.id]);
      await notify(q, [me.id], `Membership paused from ${from} to ${to}. Your paid-until date moved ${days} days later.`, "pricing.html");
      return membership(q, me.id, tz);
    });
  }],
  // Ending early gives back only the days actually paused.
  ["DELETE", "/membership/freeze/:id", async ({ db, me, params, tz }) => {
    const id = v.id(params.id, "Pause");
    return db.tx(async (q) => {
      await q("select pg_advisory_xact_lock(72700434, $1)", [me.id]);
      const today = dayIn(new Date(), tz);
      const [f] = await q("select * from freezes where id=$1 and user_id=$2 and to_day >= $3", [id, me.id, today]);
      if (!f) fail(404, "That pause has already finished.");
      const used = Math.max(0, between(f.from_day, today));
      if (used) await q("update freezes set to_day=$1, days=$2 where id=$3", [addDays(today, -1), used, id]);
      else await q("delete from freezes where id=$1", [id]);
      await q("update users set paid_until = paid_until - $1::int where id=$2", [f.days - used, me.id]);
      return membership(q, me.id, tz);
    });
  }],

  ["GET", "/receipts/:id", async ({ db, me, params, settings }) => {
    const [p] = await db.query(
      `select p.id, p.amount, p.method, p.paid_until, p.created_at, p.user_id, u.name, u.email, u.plan from payments p join users u on u.id=p.user_id
       where p.id=$1 and (p.user_id=$2 or $3)`, [v.id(params.id, "Receipt"), me.id, me.role === "admin"]);
    if (!p) fail(404, "Receipt was not found.");
    return { receipt: p, gym: { address: settings.address, phone: settings.phone, email: settings.email } };
  }],

  ["GET", "/admin/reports", async ({ db, me, tz }) => {
    need(me, "admin");
    const q = db.query, today = dayIn(new Date(), tz);
    const renewals = await q(
      `select id, name, email, plan, paid_until from users where status='active' and role='member' and paid_until is not null
       and paid_until between $1 and $2 order by paid_until, name limit 100`, [addDays(today, -30), addDays(today, 14)]);
    const payments = await q(
      `select p.id, p.amount, p.method, p.paid_until, p.created_at, u.name from payments p join users u on u.id=p.user_id
       where p.created_at > now() - interval '365 days' order by p.id desc limit 1000`);
    const classes = await q(
      `select c.name, c.capacity, count(distinct (b.slot_id, b.day))::int as sessions,
         count(*)::int as booked, count(*) filter (where b.attended is true)::int as came,
         count(*) filter (where b.attended is false)::int as missed
       from bookings b join slots s on s.id=b.slot_id join classes c on c.id=s.class_id
       where b.status='booked' and b.starts_at between now() - interval '28 days' and now() group by c.id order by c.name`);
    return { today, renewals, payments, classes };
  }],
  ["POST", "/admin/renewals/:id", async ({ db, me, params }) => {
    need(me, "admin");
    const id = v.id(params.id, "Person");
    const [u] = await db.query("select paid_until from users where id=$1 and paid_until is not null", [id]);
    if (!u) fail(404, "Person was not found.");
    await rateLimit(db, `remind:${id}`, 1, 86400).catch(() => fail(429, "A reminder was already sent today."));
    await notify(db.query, [id], `Your membership ${u.paid_until < new Date().toISOString().slice(0, 10) ? "ended" : "ends"} on ${u.paid_until}. Renew at the front desk.`, "pricing.html");
  }],
];
