// Posts, challenges, leaderboard, contact messages and notifications.
import { fail, v, rateLimit, notify } from "../lib.js";

const KINDS = ["win", "pr", "tip"];

export default [
  ["GET", "/posts", async ({ db, me, query }) => {
    const kind = KINDS.includes(query.kind) ? query.kind : null;
    const posts = await db.query(
      `select p.id, p.kind, p.body, p.created_at, p.user_id, u.name, u.role,
         (select count(*)::int from likes l where l.post_id=p.id) as likes,
         exists(select 1 from likes l where l.post_id=p.id and l.user_id=$1) as liked
       from posts p join users u on u.id=p.user_id where ($2::text is null or p.kind=$2) order by p.created_at desc, p.id desc limit 50`, [me.id, kind]);
    const comments = posts.length ? await db.query(
      `select c.id, c.post_id, c.body, c.created_at, c.user_id, u.name from comments c join users u on u.id=c.user_id
       where c.post_id = any($1::int[]) order by c.id`, [posts.map((p) => p.id)]) : [];
    return { posts: posts.map((p) => ({ ...p, comments: comments.filter((c) => c.post_id === p.id) })) };
  }],
  ["POST", "/posts", async ({ db, me, body }) => {
    await rateLimit(db, `post:${me.id}`, 20, 3600);
    await db.query("insert into posts (user_id, kind, body) values ($1,$2,$3)",
      [me.id, v.oneOf(body.kind, KINDS, "Type"), v.str(body.body, "Message", { max: 400 })]);
  }],
  ["DELETE", "/posts/:id", async ({ db, me, params }) => {
    const rows = await db.query("delete from posts where id=$1 and (user_id=$2 or $3) returning id", [v.id(params.id, "Post"), me.id, me.role === "admin"]);
    if (!rows.length) fail(404, "Post was not found.");
  }],
  ["POST", "/posts/:id/like", async ({ db, me, params }) => {
    const id = v.id(params.id, "Post");
    if (!(await db.query("select 1 as x from posts where id=$1", [id])).length) fail(404, "Post was not found.");
    const removed = await db.query("delete from likes where post_id=$1 and user_id=$2 returning post_id", [id, me.id]);
    if (!removed.length) await db.query("insert into likes (post_id, user_id) values ($1,$2) on conflict do nothing", [id, me.id]);
  }],
  ["POST", "/posts/:id/comments", async ({ db, me, params, body }) => {
    await rateLimit(db, `comment:${me.id}`, 60, 3600);
    const id = v.id(params.id, "Post"), text = v.str(body.body, "Reply", { max: 300 });
    const [post] = await db.query("select user_id from posts where id=$1", [id]);
    if (!post) fail(404, "Post was not found.");
    await db.query("insert into comments (post_id, user_id, body) values ($1,$2,$3)", [id, me.id, text]);
    if (post.user_id !== me.id) await notify(db.query, [post.user_id], `${me.name} replied to your post.`, "community.html");
  }],
  ["DELETE", "/comments/:id", async ({ db, me, params }) => {
    const rows = await db.query("delete from comments where id=$1 and (user_id=$2 or $3) returning id", [v.id(params.id, "Reply"), me.id, me.role === "admin"]);
    if (!rows.length) fail(404, "Reply was not found.");
  }],

  ["GET", "/challenges", async ({ db, me }) => ({
    challenges: await db.query(
      `select c.id, c.name, c.days,
         exists(select 1 from members_in m where m.challenge_id=c.id and m.user_id=$1) as joined,
         (select count(*)::int from members_in m where m.challenge_id=c.id) as people,
         (select count(*)::int from checkins k where k.challenge_id=c.id and k.user_id=$1) as done,
         (select max(day) from checkins k where k.challenge_id=c.id and k.user_id=$1) as last
       from challenges c order by c.id`, [me.id]),
    // Classes attended or booked in the past 30 days. Names are visible to signed-in members only.
    leaderboard: await db.query(
      `select u.id, u.name, count(*)::int as classes from bookings b join users u on u.id=b.user_id
       where b.status='booked' and b.attended is not false and b.starts_at between now() - interval '30 days' and now()
       group by u.id order by classes desc, u.name limit 8`),
  })],
  ["POST", "/challenges/:id", async ({ db, me, params, body }) => {
    const id = v.id(params.id, "Challenge");
    const [c] = await db.query("select days from challenges where id=$1", [id]);
    if (!c) fail(404, "Challenge was not found.");
    const joined = await db.query("insert into members_in (challenge_id, user_id) values ($1,$2) on conflict do nothing returning user_id", [id, me.id]);
    if (joined.length) return { joined: true };
    const [n] = await db.query("select count(*)::int as n from checkins where challenge_id=$1 and user_id=$2", [id, me.id]);
    if (n.n < c.days) await db.query("insert into checkins (challenge_id, user_id, day) values ($1,$2,$3) on conflict do nothing", [id, me.id, v.today(body.day)]);
    return { checked: true };
  }],

  ["POST", "/messages", async ({ db, me, body, ip }) => {
    await rateLimit(db, `message:${ip}`, 6, 3600);
    await db.query("insert into messages (user_id, name, email, subject, body) values ($1,$2,$3,$4,$5)", [
      me?.id ?? null, v.str(body.name, "Name", { min: 2, max: 60 }), v.email(body.email),
      v.oneOf(body.subject, ["General", "Membership", "Classes", "Personal training", "Billing"], "Subject"),
      v.str(body.message, "Message", { min: 10, max: 800 })]);
  }, { public: true }],
  // Matched by account, never by email address, because addresses are not verified.
  ["GET", "/messages", async ({ db, me }) => ({
    messages: await db.query("select id, subject, body, reply, status, created_at from messages where user_id=$1 order by id desc limit 20", [me.id]),
  })],

  ["GET", "/notifications", async ({ db, me }) => ({
    items: await db.query("select id, body, link, read, created_at from notifications where user_id=$1 order by id desc limit 30", [me.id]),
  })],
  ["POST", "/notifications/read", async ({ db, me }) => { await db.query("update notifications set read=true where user_id=$1", [me.id]); }],
];
