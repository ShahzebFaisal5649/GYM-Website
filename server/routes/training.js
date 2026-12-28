// Workouts, records, equipment, nutrition and body progress. Every query is scoped to the caller.
import { fail, v, addDays } from "../lib.js";
import { LIFTS, oneRm, targets } from "../../public/js/rules.js";
import { upcoming, timetable } from "./schedule.js";

const own = async (q, table, id, me) => {
  const rows = await q(`delete from ${table} where id=$1 and user_id=$2 returning id`, [v.id(id), me.id]);
  if (!rows.length) fail(404, "That entry was not found.");
};

async function records(q, userId) {
  const best = {};
  for (const l of await q("select id, lift, weight, reps, created_at from lifts where user_id=$1 order by created_at", [userId])) {
    const e = oneRm(l.weight, l.reps);
    if (!best[l.lift] || e > best[l.lift].e) best[l.lift] = { ...l, e };
  }
  return Object.values(best).sort((a, b) => b.e - a.e);
}

const workoutStats = async (q, userId) => (await q(
  `select count(*)::int as total, coalesce(sum(calories),0)::int as calories,
     count(*) filter (where created_at > now() - interval '7 days')::int as week,
     coalesce(sum(calories) filter (where created_at > now() - interval '7 days'),0)::int as week_calories
   from workouts where user_id=$1`, [userId]))[0];

async function nutrition(q, me, day) {
  const meals = await q("select id, name, kcal, protein from meals where user_id=$1 and day=$2 order by id", [me.id, day]);
  const [d] = await q("select water from daily where user_id=$1 and day=$2", [me.id, day]);
  const week = await q("select day, sum(kcal)::int as kcal from meals where user_id=$1 and day between $2 and $3 group by day", [me.id, addDays(day, -6), day]);
  const by = new Map(week.map((r) => [r.day, r.kcal]));
  return {
    meals, water: d?.water || 0, target: targets(me), goal: me.goal,
    week: Array.from({ length: 7 }, (_, i) => { const x = addDays(day, i - 6); return { day: x, kcal: by.get(x) || 0 }; }),
  };
}

async function progress(q, me, day) {
  const history = await q("select id, day, weight, fat, muscle from measurements where user_id=$1 order by day, id", [me.id]);
  const [goal] = await q("select weight, fat from goals where user_id=$1", [me.id]);
  const [today] = await q("select steps, heart_rate from daily where user_id=$1 and day=$2", [me.id, day]);
  return { history, goal: goal || null, today: today || { steps: 0, heart_rate: 0 } };
}

const equipment = (q, me, day) => q(
  `select e.id, e.name, e.total, count(r.user_id)::int as taken, coalesce(bool_or(r.user_id=$1), false) as mine
   from equipment e left join reservations r on r.equipment_id=e.id and r.day=$2 group by e.id order by e.id`, [me.id, day]);

export default [
  ["GET", "/dashboard", async ({ db, me, tz }) => {
    const q = db.query;
    return {
      stats: await workoutStats(q, me.id),
      records: await records(q, me.id),
      bookings: await upcoming(q, me.id),
      next: (await timetable(q, tz, me.id, 7)).filter((s) => !s.cancelled).slice(0, 4),
      activity: await q("select created_at, calories from workouts where user_id=$1 and created_at > now() - interval '28 days'", [me.id]),
    };
  }],

  ["GET", "/workouts", async ({ db, me }) => ({
    workouts: await db.query("select id, name, calories, reps, seconds, notes, created_at from workouts where user_id=$1 order by created_at desc, id desc limit 50", [me.id]),
    plans: await db.query("select p.id, p.name, p.note, p.moves, u.name as author from plans p left join users u on u.id=p.author_id where p.user_id=$1 order by p.id desc", [me.id]),
  })],
  ["POST", "/workouts", async ({ db, me, body }) => {
    const [row] = await db.query("insert into workouts (user_id, name, calories, reps, seconds, notes) values ($1,$2,$3,$4,$5,$6) returning id", [
      me.id, v.str(body.name, "Workout name", { max: 60 }), v.int(body.calories, "Calories", 0, 5000),
      v.int(body.reps ?? 0, "Reps", 0, 10000), v.int(body.seconds ?? 0, "Duration", 0, 86400), v.opt(body.notes, "Notes", 300)]);
    return row;
  }],
  ["DELETE", "/workouts/:id", async ({ db, me, params }) => own(db.query, "workouts", params.id, me)],

  ["GET", "/lifts", async ({ db, me }) => ({
    records: await records(db.query, me.id),
    history: await db.query("select id, lift, weight, reps, created_at from lifts where user_id=$1 order by created_at desc, id desc limit 40", [me.id]),
  })],
  ["POST", "/lifts", async ({ db, me, body }) => {
    const lift = v.oneOf(body.lift, LIFTS, "Lift"), weight = v.num(body.weight, "Weight", 1, 1000), reps = v.int(body.reps, "Reps", 1, 12);
    const before = (await records(db.query, me.id)).find((r) => r.lift === lift)?.e || 0;
    await db.query("insert into lifts (user_id, lift, weight, reps) values ($1,$2,$3,$4)", [me.id, lift, weight, reps]);
    const estimate = oneRm(weight, reps);
    return { estimate, record: estimate > before };
  }],
  ["DELETE", "/lifts/:id", async ({ db, me, params }) => own(db.query, "lifts", params.id, me)],

  ["GET", "/equipment", async ({ db, me, query }) => ({ items: await equipment(db.query, me, v.today(query.day)) })],
  ["POST", "/equipment/:id", async ({ db, me, params, body }) => {
    const id = v.id(params.id), day = v.today(body.day);
    return db.tx(async (q) => {
      // The row lock makes two people taking the last item wait for each other.
      const [e] = await q("select total from equipment where id=$1 for update", [id]);
      if (!e) fail(404, "That equipment was not found.");
      const held = await q("delete from reservations where equipment_id=$1 and user_id=$2 and day=$3 returning day", [id, me.id, day]);
      if (held.length) return { reserved: false };
      const [n] = await q("select count(*)::int as n from reservations where equipment_id=$1 and day=$2", [id, day]);
      if (n.n >= e.total) fail(409, "All of these are reserved for today.");
      await q("insert into reservations (equipment_id, user_id, day) values ($1,$2,$3)", [id, me.id, day]);
      return { reserved: true };
    });
  }],

  ["GET", "/nutrition", async ({ db, me, query }) => nutrition(db.query, me, v.today(query.day))],
  ["POST", "/meals", async ({ db, me, body }) => {
    await db.query("insert into meals (user_id, day, name, kcal, protein) values ($1,$2,$3,$4,$5)", [
      me.id, v.today(body.day), v.str(body.name, "Meal", { max: 60 }), Math.round(v.num(body.kcal, "Calories", 1, 5000)), Math.round(v.num(body.protein || 0, "Protein", 0, 300))]);
  }],
  ["DELETE", "/meals/:id", async ({ db, me, params }) => own(db.query, "meals", params.id, me)],
  ["POST", "/water", async ({ db, me, body }) => {
    const delta = v.num(body.delta, "Water", -1, 1);
    await db.query(
      `insert into daily (user_id, day, water) values ($1,$2, greatest(0, $3::numeric))
       on conflict (user_id, day) do update set water = least(20, greatest(0, daily.water + $3::numeric))`, [me.id, v.today(body.day), delta]);
  }],

  ["GET", "/progress", async ({ db, me, query }) => progress(db.query, me, v.today(query.day))],
  ["POST", "/measurements", async ({ db, me, body }) => {
    const weight = v.num(body.weight, "Weight", 50, 600), fat = v.num(body.fat, "Body fat", 2, 70), muscle = v.num(body.muscle, "Muscle mass", 30, 400);
    if (muscle >= weight) fail(400, "Muscle mass must be less than body weight.");
    await db.query("insert into measurements (user_id, day, weight, fat, muscle) values ($1,$2,$3,$4,$5)", [me.id, v.today(body.day), weight, fat, muscle]);
    await db.query("update users set weight=$1 where id=$2", [weight, me.id]);
  }],
  ["DELETE", "/measurements/:id", async ({ db, me, params }) => own(db.query, "measurements", params.id, me)],
  ["PUT", "/goal", async ({ db, me, body }) => {
    await db.query("insert into goals (user_id, weight, fat) values ($1,$2,$3) on conflict (user_id) do update set weight=excluded.weight, fat=excluded.fat",
      [me.id, v.num(body.weight, "Target weight", 50, 600), v.num(body.fat, "Target body fat", 2, 70)]);
  }],
  ["PUT", "/activity", async ({ db, me, body }) => {
    const steps = v.int(body.steps || 0, "Steps", 0, 100000);
    const hr = Number(body.heart_rate) ? v.int(body.heart_rate, "Heart rate", 30, 220) : 0;
    await db.query("insert into daily (user_id, day, steps, heart_rate) values ($1,$2,$3,$4) on conflict (user_id, day) do update set steps=excluded.steps, heart_rate=excluded.heart_rate",
      [me.id, v.today(body.day), steps, hr]);
  }],
];
