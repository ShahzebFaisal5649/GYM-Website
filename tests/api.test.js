import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { handle } from "../server/app.js";
import { connectPglite, migrate } from "../server/db.js";
import { zoned, dayIn, addDays } from "../server/lib.js";
import { targets, plates, oneRm, goalPercent } from "../public/js/rules.js";

process.env.ADMIN_SETUP_CODE = "test-setup-code";
let db;
before(async () => { db = await migrate(await connectPglite()); });
after(() => db.close());

// A tiny client with its own cookie jar.
function client(ip) {
  let cookie = "";
  return async (method, url, body) => {
    const [path, search] = url.split("?");
    const res = await handle({ method, path, body, ip, query: Object.fromEntries(new URLSearchParams(search)), headers: { cookie, "x-requested-with": "flexgym" } }, db);
    if (res.headers["Set-Cookie"]) cookie = res.headers["Set-Cookie"].split(";")[0];
    return { status: res.status, data: JSON.parse(res.body) };
  };
}
const admin = client("a"), ann = client("b"), bob = client("c"), guest = client("g"), trainer = client("t");
const join = (c, name) => c("POST", "/signup", { name, email: `${name.toLowerCase()}@example.com`, password: "a-long-password" });
const today = new Date().toISOString().slice(0, 10);
const ok = async (p) => { const r = await p; assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };

test("all tables are in the gym schema and none in public", async () => {
  const rows = await db.query("select table_schema, count(*)::int as n from information_schema.tables where table_schema in ('gym','public') group by 1");
  assert.deepEqual(rows.map((r) => r.table_schema), ["gym"]);
  assert.ok(rows[0].n >= 28);
});

test("migration is safe to run again and does not reseed", async () => {
  await migrate(db);
  assert.equal((await guest("GET", "/site")).data.classes.length, 3);
});

test("shared calculations", () => {
  assert.equal(oneRm(200, 1), 200);
  assert.equal(Math.round(oneRm(200, 6)), 240);
  assert.deepEqual(plates(225, "lb").list.map((p) => p.w), [45, 45]);
  assert.equal(plates(100, "kg").total, 100);
  assert.equal(goalPercent(180, 175, 170), 50);
  assert.equal(goalPercent(180, 185, 170), 0);
  assert.equal(targets({ weight: 180, height: 70, age: 28, goal: "muscle-gain" }).protein, 144);
  assert.equal(zoned("2026-07-01", "18:00", "America/Los_Angeles").toISOString(), "2026-07-02T01:00:00.000Z");
  assert.equal(zoned("2026-01-05", "18:00", "Europe/London").toISOString(), "2026-01-05T18:00:00.000Z");
});

test("sign up, hashed password, duplicate and CSRF refusals", async () => {
  const a = await ok(join(admin, "Ada"));
  assert.equal(a.user.role, "member");
  assert.equal(a.user.password_hash, undefined);
  const [row] = await db.query("select password_hash from users where email='ada@example.com'");
  assert.match(row.password_hash, /^scrypt\$/);
  assert.equal((await join(client("z"), "ADA")).status, 409);
  assert.equal((await handle({ method: "POST", path: "/signin", headers: {}, body: {} }, db)).status, 403);
  assert.equal((await guest("GET", "/dashboard")).status, 401);
  assert.equal((await guest("POST", "/signin", { email: "ada@example.com", password: "wrong-password" })).status, 401);
});

test("admin is claimed once with the setup code only", async () => {
  await ok(join(ann, "Ann"));
  assert.equal((await ann("POST", "/claim-admin", { code: "guess-guess" })).status, 403);
  assert.equal((await ok(admin("POST", "/claim-admin", { code: "test-setup-code" }))).user.role, "admin");
  assert.equal((await ann("POST", "/claim-admin", { code: "test-setup-code" })).status, 403);
  assert.equal((await ann("GET", "/admin/overview")).status, 403);
  assert.equal((await ann("GET", "/coach/overview")).status, 403);
});

let session;
test("class capacity, waitlist and promotion", async () => {
  await ok(join(bob, "Bob"));
  const overview = await ok(admin("GET", "/admin/overview"));
  const yoga = overview.classes.find((c) => c.name === "Yoga Flow");
  await ok(admin("PATCH", `/admin/classes/${yoga.id}`, { ...yoga, capacity: 1 }));
  session = (await ok(ann("GET", "/site"))).sessions.find((s) => s.name === "Yoga Flow" && Date.parse(s.starts_at) > Date.now() + 3 * 36e5);
  const book = { slot: session.slot, day: session.day };
  assert.equal((await ok(ann("POST", "/bookings", book))).status, "booked");
  assert.equal((await ann("POST", "/bookings", book)).status, 409);
  assert.equal((await ok(bob("POST", "/bookings", book))).status, "waitlist");
  const find = async (c) => (await c("GET", "/site")).data.sessions.find((s) => s.slot === book.slot && s.day === book.day);
  assert.equal((await find(guest)).spots, 0);
  assert.equal((await find(guest)).booking, null);
  const mine = (await find(ann)).booking.id;
  assert.equal((await bob("DELETE", `/bookings/${mine}`)).status, 404, "another member cannot cancel it");
  await ok(ann("DELETE", `/bookings/${mine}`));
  assert.equal((await find(bob)).booking.status, "booked");
  assert.ok((await ok(bob("GET", "/notifications"))).items.some((n) => n.body.includes("A place opened up")));
});

test("Basic plan is limited to two classes a week", async () => {
  const sessions = (await ok(ann("GET", "/site"))).sessions.filter((s) => s.name === "HIIT Cardio");
  const monday = (d) => addDays(d, -((new Date(d).getUTCDay() + 6) % 7));
  const week = sessions.filter((s) => monday(s.day) === monday(sessions.at(-5).day)).slice(0, 3);
  assert.equal(week.length, 3);
  for (const s of week.slice(0, 2)) await ok(ann("POST", "/bookings", { slot: s.slot, day: s.day }));
  assert.equal((await ann("POST", "/bookings", { slot: week[2].slot, day: week[2].day })).status, 403);
  await ok(ann("PUT", "/plan", { plan: "Premium", billing: "month" }));
  await ok(ann("POST", "/bookings", { slot: week[2].slot, day: week[2].day }));
});

test("one member never sees or changes another's logs", async () => {
  const w = await ok(ann("POST", "/workouts", { name: "Legs", calories: 300, reps: 40 }));
  await ok(ann("POST", "/meals", { day: today, name: "Oats", kcal: 320, protein: 14 }));
  await ok(ann("POST", "/measurements", { day: today, weight: 170, fat: 20, muscle: 120 }));
  await ok(ann("POST", "/lifts", { lift: "Deadlift", weight: 225, reps: 5 }));
  assert.equal((await ok(bob("GET", "/workouts"))).workouts.length, 0);
  assert.equal((await ok(bob("GET", `/nutrition?day=${today}`))).meals.length, 0);
  assert.equal((await ok(bob("GET", `/progress?day=${today}`))).history.length, 0);
  assert.equal((await ok(bob("GET", "/lifts"))).records.length, 0);
  assert.equal((await bob("DELETE", `/workouts/${w.id}`)).status, 404);
  assert.equal((await ok(ann("GET", "/dashboard"))).stats.week, 1);
  assert.equal((await ann("POST", "/measurements", { day: today, weight: 100, fat: 20, muscle: 120 })).status, 400);
  assert.equal((await ann("POST", "/meals", { day: "2001-01-01", name: "Old", kcal: 1 })).status, 400);
  await ok(ann("POST", "/water", { day: today, delta: -0.25 }));
  await ok(ann("POST", "/water", { day: today, delta: 0.25 }));
  assert.equal((await ok(ann("GET", `/nutrition?day=${today}`))).water, 0.25);
});

test("trainer role: roster, attendance, plans and trainer sessions", async () => {
  await ok(join(trainer, "Tia"));
  const tia = (await ok(admin("GET", "/admin/overview"))).members.find((m) => m.name === "Tia");
  await ok(admin("PATCH", `/admin/members/${tia.id}`, { role: "trainer", status: "active" }));
  const me = (await ok(trainer("GET", "/me"))).user;
  assert.ok(me.coach_id);
  const { slots } = await ok(ann("GET", `/coaches/${me.coach_id}/slots`));
  await ok(ann("POST", "/pt", { coach: me.coach_id, at: slots[0], notes: "Knees" }));
  assert.equal((await bob("POST", "/pt", { coach: me.coach_id, at: slots[0] })).status, 409);
  const other = (await ok(guest("GET", "/site"))).coaches[0].id;
  assert.ok(!(await ok(ann("GET", `/coaches/${other}/slots`))).slots.includes(slots[0]), "an hour she already holds is not offered");
  const view = await ok(trainer("GET", "/coach/overview"));
  assert.deepEqual(view.clients.map((c) => c.name), ["Ann"]);
  const annId = view.clients[0].id;
  await ok(trainer("POST", "/coach/plans", { user: annId, name: "Start", moves: [{ name: "Goblet squat", cue: "3 x 10" }] }));
  assert.equal((await ok(ann("GET", "/workouts"))).plans.length, 1);
  const bobId = (await ok(bob("GET", "/me"))).user.id;
  assert.equal((await trainer("POST", "/coach/plans", { user: bobId, name: "No", moves: [{ name: "x" }] })).status, 403);
});

test("community posts, moderation, challenges", async () => {
  await ok(ann("POST", "/posts", { kind: "win", body: "<img src=x onerror=1>" }));
  const [post] = (await ok(bob("GET", "/posts"))).posts;
  assert.equal((await bob("DELETE", `/posts/${post.id}`)).status, 404);
  await ok(bob("POST", `/posts/${post.id}/like`));
  await ok(bob("POST", `/posts/${post.id}/comments`, { body: "Nice" }));
  const again = (await ok(ann("GET", "/posts"))).posts[0];
  assert.equal(again.likes, 1);
  assert.equal(again.comments.length, 1);
  await ok(admin("DELETE", `/posts/${post.id}`));
  const [c] = (await ok(ann("GET", "/challenges"))).challenges;
  await ok(ann("POST", `/challenges/${c.id}`, { day: today }));
  await ok(ann("POST", `/challenges/${c.id}`, { day: today }));
  await ok(ann("POST", `/challenges/${c.id}`, { day: today }));
  assert.equal((await ok(ann("GET", "/challenges"))).challenges[0].done, 1);
});

test("contact messages reach the admin and replies reach only the sender", async () => {
  await ok(guest("POST", "/messages", { name: "Vera", email: "ann@example.com", subject: "General", message: "Do you have parking?" }));
  await ok(bob("POST", "/messages", { name: "Bob", email: "bob@example.com", subject: "Classes", message: "Is there a spin class?" }));
  const list = (await ok(admin("GET", "/admin/overview"))).messages;
  assert.equal(list.length, 2);
  for (const m of list) await ok(admin("POST", `/admin/messages/${m.id}`, { reply: "Yes." }));
  assert.equal((await ok(bob("GET", "/messages"))).messages[0].reply, "Yes.");
  assert.equal((await ok(ann("GET", "/messages"))).messages.length, 0);
});

test("cancelling a session, payments, password reset, disabling and deleting", async () => {
  const s = (await ok(bob("GET", "/site"))).sessions.find((x) => x.booking);
  await ok(admin("POST", "/coach/cancel-session", { slot: s.slot, day: s.day, reason: "Coach is ill" }));
  assert.equal((await ok(bob("GET", "/bookings"))).upcoming.length, 0);
  const bobId = (await ok(bob("GET", "/me"))).user.id;
  await ok(admin("POST", `/admin/members/${bobId}/payment`, { amount: 29, method: "cash", paid_until: addDays(dayIn(new Date(), "UTC"), 30) }));
  assert.equal((await ok(bob("GET", "/me"))).user.paid, true);
  const { password } = await ok(admin("POST", `/admin/members/${bobId}/password`));
  assert.equal((await bob("GET", "/dashboard")).status, 401);
  await ok(bob("POST", "/signin", { email: "bob@example.com", password }));
  await ok(admin("PATCH", `/admin/members/${bobId}`, { role: "member", status: "disabled" }));
  assert.equal((await bob("GET", "/dashboard")).status, 401);
  assert.equal((await admin("POST", "/delete-account", { password: "a-long-password" })).status, 400);
  assert.equal((await ann("POST", "/delete-account", { password: "nope" })).status, 400);
  await ok(ann("POST", "/delete-account", { password: "a-long-password" }));
  assert.equal((await ann("GET", "/dashboard")).status, 401);
});

test("sign-in is rate limited", async () => {
  const c = client("brute");
  let last;
  for (let i = 0; i < 10; i++) last = await c("POST", "/signin", { email: "ada@example.com", password: "bad-password" });
  assert.equal(last.status, 429);
});

test("leaving the gym passes a class place on, and a demoted trainer's sessions are cancelled", async () => {
  const [one, two] = [client("l1"), client("l2")];
  await ok(join(one, "Lee"));
  await ok(join(two, "Kim"));
  const s = (await ok(one("GET", "/site"))).sessions.find((x) => x.name === "Yoga Flow" && !x.cancelled && x.spots === 1);
  const book = { slot: s.slot, day: s.day };
  await ok(one("POST", "/bookings", book));
  assert.equal((await ok(two("POST", "/bookings", book))).status, "waitlist");
  await ok(one("POST", "/delete-account", { password: "a-long-password" }));
  assert.equal((await ok(two("GET", "/bookings"))).upcoming[0].status, "booked");

  const tia = (await ok(admin("GET", "/admin/overview"))).members.find((m) => m.name === "Tia");
  const coach = (await ok(trainer("GET", "/me"))).user.coach_id;
  const { slots } = await ok(two("GET", `/coaches/${coach}/slots`));
  await ok(two("POST", "/pt", { coach, at: slots[0] }));
  await ok(admin("PATCH", `/admin/members/${tia.id}`, { role: "member", status: "active" }));
  assert.ok(!(await ok(two("GET", "/bookings"))).upcoming.some((b) => b.type === "pt"));
});

test("production without a database says so and stores nothing locally", async () => {
  process.env.VERCEL = "1";
  const res = await handle({ method: "GET", path: "/site" });
  delete process.env.VERCEL;
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(res.body).code, "no_database");
});
