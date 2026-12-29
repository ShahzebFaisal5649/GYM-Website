import { fail, v, hashPassword, verifyPassword, newToken, sha, sameSecret, rateLimit, notify, dayIn } from "../lib.js";
import { releaseMember } from "./schedule.js";
import { GOALS, PLANS } from "../../public/js/rules.js";

const SESSION_DAYS = 14;

async function startSession(q, ctx, userId) {
  const token = newToken();
  await q("delete from sessions where expires_at < now()");
  await q("insert into sessions (token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(days => $3))",
    [sha(token), userId, SESSION_DAYS]);
  ctx.setCookie(token, SESSION_DAYS * 86400);
}

export async function profile(q, userId, tz) {
  const [u] = await q("select * from users where id=$1", [userId]);
  const { password_hash, ...user } = u;
  const [coach] = await q("select id from coaches where user_id=$1", [userId]);
  const [n] = await q("select count(*)::int as n from notifications where user_id=$1 and not read", [userId]);
  user.coach_id = coach?.id || null;
  user.unread = n.n;
  user.paid = !!user.paid_until && user.paid_until >= dayIn(new Date(), tz);
  // Only offer the admin setup step while nobody is admin and the owner has set a code.
  const [admin] = await q("select 1 as x from users where role='admin' limit 1");
  user.can_claim = !admin && (process.env.ADMIN_SETUP_CODE || "").length >= 8;
  return { user, timezone: tz };
}

export default [
  ["POST", "/signup", async (ctx) => {
    const { db, body } = ctx;
    await rateLimit(db, `signup:${ctx.ip}`, 10, 3600);
    const name = v.str(body.name, "Your name", { min: 2, max: 40 });
    const email = v.email(body.email);
    const plan = body.plan ? v.oneOf(body.plan, Object.keys(PLANS), "Plan") : "Basic";
    const hash = await hashPassword(v.password(body.password));
    return db.tx(async (q) => {
      if ((await q("select 1 from users where email=$1", [email])).length) fail(409, "An account with this email already exists. Sign in instead.");
      const [user] = await q("insert into users (email, name, password_hash, plan) values ($1,$2,$3,$4) returning id", [email, name, hash, plan]);
      await notify(q, [user.id], "Welcome to FLEX GYM. Set your body measurements so your food targets fit you.", "account.html");
      await startSession(q, ctx, user.id);
      return profile(q, user.id, ctx.tz);
    });
  }, { public: true }],

  ["POST", "/signin", async (ctx) => {
    const { db, body } = ctx;
    const email = v.email(body.email);
    await rateLimit(db, `signin:${ctx.ip}:${email}`, 8, 900);
    await rateLimit(db, `signin-ip:${ctx.ip}`, 60, 900);
    const [user] = await db.query("select id, password_hash, status from users where email=$1", [email]);
    // Verify against a throwaway hash when the account is unknown, so timing does not reveal it.
    const ok = await verifyPassword(String(body.password || "").slice(0, 128), user?.password_hash || "scrypt$AAAA$AAAA");
    if (!user || !ok || user.status !== "active") fail(401, "Email or password is not correct.");
    await startSession(db.query, ctx, user.id);
    return profile(db.query, user.id, ctx.tz);
  }, { public: true }],

  ["POST", "/signout", async (ctx) => {
    if (ctx.token) await ctx.db.query("delete from sessions where token_hash=$1", [sha(ctx.token)]);
    ctx.setCookie("", 0);
  }, { public: true }],

  ["GET", "/me", async (ctx) => (ctx.me ? profile(ctx.db.query, ctx.me.id, ctx.tz) : { user: null, timezone: ctx.tz }), { public: true }],

  ["PATCH", "/profile", async ({ db, me, body, tz }) => {
    await db.query("update users set name=$1, age=$2, height=$3, weight=$4, goal=$5, phone=$6 where id=$7", [
      v.str(body.name, "Name", { min: 2, max: 40 }), v.int(body.age, "Age", 13, 100), v.num(body.height, "Height", 36, 96),
      v.num(body.weight, "Weight", 50, 600), v.oneOf(body.goal, Object.keys(GOALS), "Goal"), v.opt(body.phone, "Phone", 30), me.id]);
    return profile(db.query, me.id, tz);
  }],

  // No card details: a member picks a plan here and pays at the front desk.
  ["PUT", "/plan", async ({ db, me, body, tz }) => {
    const plan = v.oneOf(body.plan, Object.keys(PLANS), "Plan");
    const billing = v.oneOf(body.billing, ["month", "year"], "Billing");
    await db.query("update users set plan=$1, billing=$2 where id=$3", [plan, billing, me.id]);
    await notify(db.query, [me.id], `Your membership is now ${plan}, billed ${billing === "year" ? "yearly" : "monthly"}. Pay at the front desk.`, "pricing.html");
    return profile(db.query, me.id, tz);
  }],

  ["POST", "/password", async ({ db, me, body, token }) => {
    await rateLimit(db, `password:${me.id}`, 8, 900);
    if (!(await verifyPassword(String(body.current || "").slice(0, 128), me.password_hash))) fail(400, "Current password is not correct.");
    await db.query("update users set password_hash=$1 where id=$2", [await hashPassword(v.password(body.next)), me.id]);
    await db.query("delete from sessions where user_id=$1 and token_hash <> $2", [me.id, sha(token)]);
  }],

  ["POST", "/claim-admin", async ({ db, me, body, tz, ip }) => {
    await rateLimit(db, `claim-admin:${ip}`, 5, 900);
    const code = process.env.ADMIN_SETUP_CODE || "";
    if (code.length < 8) fail(403, "Admin setup is not enabled.");
    return db.tx(async (q) => {
      await q("select pg_advisory_xact_lock(72700432)");
      if ((await q("select 1 as x from users where role='admin' limit 1")).length) fail(403, "This gym already has an admin.");
      if (!sameSecret(String(body.code || ""), code)) fail(403, "That setup code is not correct.");
      await q("update users set role='admin' where id=$1", [me.id]);
      return profile(q, me.id, tz);
    });
  }],

  ["GET", "/export", async ({ db, me }) => {
    const rows = (sql) => db.query(sql, [me.id]);
    const { password_hash, ...account } = me;
    return {
      account,
      workouts: await rows("select name, calories, reps, seconds, notes, created_at from workouts where user_id=$1"),
      lifts: await rows("select lift, weight, reps, created_at from lifts where user_id=$1"),
      meals: await rows("select day, name, kcal, protein from meals where user_id=$1"),
      daily: await rows("select day, water, steps, heart_rate from daily where user_id=$1"),
      measurements: await rows("select day, weight, fat, muscle from measurements where user_id=$1"),
      bookings: await rows("select starts_at, status, attended from bookings where user_id=$1"),
      trainer_sessions: await rows("select starts_at, status, notes from pt_bookings where user_id=$1"),
      posts: await rows("select kind, body, created_at from posts where user_id=$1"),
      messages: await rows("select subject, body, reply, created_at from messages where user_id=$1"),
      payments: await rows("select amount, method, paid_until, created_at from payments where user_id=$1"),
      visits: await rows("select entered_at, left_at from visits where user_id=$1"),
      routines: await rows("select name, moves, created_at from routines where user_id=$1"),
      sets: await rows("select exercise, set_no, weight, reps, created_at from set_logs where user_id=$1"),
      freezes: await rows("select from_day, to_day, days from freezes where user_id=$1"),
    };
  }],

  ["POST", "/delete-account", async (ctx) => {
    const { db, me, body } = ctx;
    await rateLimit(db, `delete:${me.id}`, 5, 900);
    if (!(await verifyPassword(String(body.password || "").slice(0, 128), me.password_hash))) fail(400, "Password is not correct.");
    if (me.role === "admin") {
      const [n] = await db.query("select count(*)::int as n from users where role='admin' and status='active'");
      if (n.n < 2) fail(400, "Make someone else an admin before deleting this account.");
    }
    await db.tx(async (q) => {
      await releaseMember(q, me.id, ctx.tz);
      await q("delete from users where id=$1", [me.id]);
    });
    ctx.setCookie("", 0);
  }],
];
