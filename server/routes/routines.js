// Saved routines and the set-by-set training log.
import { fail, v, addDays, dayIn, weekday, rateLimit } from "../lib.js";
import { EXERCISES, LIFTS, oneRm, muscleOf } from "../../public/js/rules.js";

const NAMES = EXERCISES.map((e) => e.name);
const WEEKS = 8;

async function overview(q, userId, tz) {
  const routines = await q("select id, name, moves from routines where user_id=$1 order by id desc", [userId]);
  const rows = await q(
    `select workout_id, exercise, set_no, weight, reps, created_at from set_logs
     where user_id=$1 and created_at > now() - interval '180 days' order by created_at, id`, [userId]);
  const today = dayIn(new Date(), tz), monday = addDays(today, -((weekday(today) + 6) % 7));
  const weeks = Array.from({ length: WEEKS }, (_, i) => ({ week: addDays(monday, -7 * (WEEKS - 1 - i)), volume: 0 }));
  const muscles = {}, last = {}, trend = {};
  for (const r of rows) {
    const day = dayIn(new Date(r.created_at), tz), start = addDays(day, -((weekday(day) + 6) % 7));
    const w = weeks.find((x) => x.week === start);
    if (w) w.volume += r.weight * r.reps;
    if (start === monday) muscles[muscleOf(r.exercise)] = (muscles[muscleOf(r.exercise)] || 0) + 1;
    if (last[r.exercise]?.workout !== r.workout_id) last[r.exercise] = { workout: r.workout_id, day, sets: [] };
    last[r.exercise].sets.push({ weight: r.weight, reps: r.reps });
    const points = (trend[r.exercise] ??= []), e = Math.round(oneRm(r.weight, r.reps));
    if (points.at(-1)?.day === day) points.at(-1).e = Math.max(points.at(-1).e, e); else points.push({ day, e });
  }
  const done = await q(
    `select id, name, seconds, created_at from workouts where user_id=$1
     and id in (select workout_id from set_logs where user_id=$1) order by created_at desc, id desc limit 10`, [userId]);
  const history = done.map((w) => {
    const sets = rows.filter((r) => r.workout_id === w.id), moves = new Map();
    for (const s of sets) (moves.get(s.exercise) || moves.set(s.exercise, []).get(s.exercise)).push({ weight: s.weight, reps: s.reps });
    return { id: w.id, name: w.name, day: dayIn(new Date(w.created_at), tz), seconds: w.seconds, volume: Math.round(sets.reduce((n, s) => n + s.weight * s.reps, 0)), moves: [...moves].map(([exercise, list]) => ({ exercise, sets: list })) };
  }).filter((w) => w.moves.length);
  return { history, routines, last, trend, muscles, weeks: weeks.map((w) => ({ ...w, volume: Math.round(w.volume) })) };
}

const moves = (list) => {
  if (!Array.isArray(list) || !list.length || list.length > 12) fail(400, "A routine needs between 1 and 12 exercises.");
  return list.map((m) => ({ exercise: v.oneOf(m?.exercise, NAMES, "Exercise"), sets: v.int(m?.sets, "Sets", 1, 10), reps: v.int(m?.reps, "Reps", 1, 50) }));
};

export default [
  ["GET", "/training", async ({ db, me, tz }) => overview(db.query, me.id, tz)],
  ["GET", "/training/export", async ({ db, me, tz }) => ({
    rows: (await db.query(
      `select s.created_at, w.name, s.exercise, s.set_no, s.weight, s.reps from set_logs s join workouts w on w.id=s.workout_id
       where s.user_id=$1 order by s.created_at, s.id limit 5000`, [me.id]))
      .map((r) => [dayIn(new Date(r.created_at), tz), r.name, r.exercise, r.set_no, r.weight, r.reps]),
  })],
  ["POST", "/routines", async ({ db, me, body }) => {
    const name = v.str(body.name, "Routine name", { max: 40 }), list = moves(body.moves);
    const [n] = await db.query("select count(*)::int as n from routines where user_id=$1", [me.id]);
    if (n.n >= 20) fail(400, "You can keep up to 20 routines.");
    const [row] = await db.query("insert into routines (user_id, name, moves) values ($1,$2,$3) returning id", [me.id, name, JSON.stringify(list)]);
    return row;
  }],
  ["DELETE", "/routines/:id", async ({ db, me, params }) => {
    const rows = await db.query("delete from routines where id=$1 and user_id=$2 returning id", [v.id(params.id, "Routine"), me.id]);
    if (!rows.length) fail(404, "Routine was not found.");
  }],

  // A finished session: one workout entry, its sets, and any new one-rep max record.
  ["POST", "/sessions", async ({ db, me, body }) => {
    await rateLimit(db, `session:${me.id}`, 30, 3600);
    const name = v.str(body.name, "Session name", { max: 60 }), seconds = v.int(body.seconds ?? 0, "Duration", 0, 86400);
    if (!Array.isArray(body.sets) || !body.sets.length || body.sets.length > 120) fail(400, "Tick at least one set before finishing.");
    const sets = body.sets.map((s) => ({ exercise: v.oneOf(s?.exercise, NAMES, "Exercise"), weight: v.num(s?.weight, "Weight", 0, 1500), reps: v.int(s?.reps, "Reps", 1, 100) }));
    const reps = sets.reduce((n, s) => n + s.reps, 0), volume = Math.round(sets.reduce((n, s) => n + s.weight * s.reps, 0));
    const kcal = Math.min(5000, Math.round(seconds * 0.1 + reps * 0.4));
    return db.tx(async (q) => {
      const [w] = await q("insert into workouts (user_id, name, calories, reps, seconds, notes) values ($1,$2,$3,$4,$5,$6) returning id",
        [me.id, name, kcal, Math.min(10000, reps), seconds, `${sets.length} sets, ${volume.toLocaleString("en-US")} lb lifted`]);
      const count = {};
      for (const s of sets) {
        count[s.exercise] = (count[s.exercise] || 0) + 1;
        await q("insert into set_logs (user_id, workout_id, exercise, set_no, weight, reps) values ($1,$2,$3,$4,$5,$6)", [me.id, w.id, s.exercise, count[s.exercise], s.weight, s.reps]);
      }
      const records = [];
      for (const lift of LIFTS) {
        const best = sets.filter((s) => s.exercise === lift && s.weight >= 1 && s.weight <= 1000 && s.reps <= 12).sort((a, b) => oneRm(b.weight, b.reps) - oneRm(a.weight, a.reps))[0];
        if (!best) continue;
        const old = await q("select weight, reps from lifts where user_id=$1 and lift=$2", [me.id, lift]);
        if (oneRm(best.weight, best.reps) <= Math.max(0, ...old.map((o) => oneRm(o.weight, o.reps)))) continue;
        await q("insert into lifts (user_id, lift, weight, reps) values ($1,$2,$3,$4)", [me.id, lift, best.weight, best.reps]);
        records.push(lift);
      }
      return { volume, reps, sets: sets.length, records };
    });
  }],
];
