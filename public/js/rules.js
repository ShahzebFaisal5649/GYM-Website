// Calculations shared by the browser and the server.
export const PLANS = {
  Basic: { month: 29, year: 23, note: "For getting started", weekly: 2, has: ["Full gym access", "2 classes a week", "Locker room"], not: ["Personal training", "Nutrition coaching", "24/7 access"] },
  Premium: { month: 59, year: 47, note: "For regular training", weekly: 0, has: ["Full gym access", "Unlimited classes", "Locker room", "1 PT session a month", "Nutrition coaching"], not: ["24/7 access"] },
  Elite: { month: 99, year: 79, note: "For serious athletes", weekly: 0, has: ["Full gym access", "Unlimited classes", "Locker room and sauna", "4 PT sessions a month", "Nutrition and meal plans", "24/7 access"], not: [] },
};
export const GOALS = { "fat-loss": "Fat loss", "muscle-gain": "Muscle gain", maintenance: "Maintenance", endurance: "Endurance" };
export const LIFTS = ["Back squat", "Deadlift", "Bench press", "Overhead press"];

// Epley estimate of a one-rep maximum.
export const oneRm = (weight, reps) => (reps === 1 ? weight : weight * (1 + reps / 30));

export const bmi = (lb, inches) => (703 * lb) / (inches * inches);

// Mifflin-St Jeor with moderate activity. Weight in lb, height in inches.
export function targets({ weight, height, age, goal }) {
  const bmr = 10 * weight * 0.4536 + 6.25 * height * 2.54 - 5 * age - 78;
  return {
    kcal: Math.round((bmr * 1.5 + ({ "fat-loss": -400, "muscle-gain": 300 }[goal] || 0)) / 50) * 50,
    protein: Math.round(weight * (goal === "maintenance" ? 0.65 : 0.8)),
    water: 3,
  };
}

// Share of the way from the first value to the target, in whichever direction the target lies.
export const goalPercent = (start, now, to) =>
  start === to ? (now === to ? 100 : 0) : Math.round(Math.min(1, Math.max(0, (now - start) / (to - start))) * 100);

export const BARS = {
  lb: { bar: 45, step: 5, max: 700, plates: [[45, "#1c3f6e"], [35, "#b08a16"], [25, "#24563a"], [10, "#aeaba2"], [5, "#1b1b1d"], [2.5, "#6f7276"]] },
  kg: { bar: 20, step: 2.5, max: 320, plates: [[25, "#8a1a15"], [20, "#1c3f6e"], [15, "#b08a16"], [10, "#24563a"], [5, "#aeaba2"], [2.5, "#1b1b1d"], [1.25, "#6f7276"]] },
};
// Plates for one side of the bar, heaviest first.
export function plates(target, unit) {
  const set = BARS[unit];
  const want = Math.min(set.max, Math.max(0, Number(target) || 0));
  let side = (want - set.bar) / 2;
  const list = [];
  for (const [w, c] of set.plates) while (side >= w - 1e-9 && list.length < 8) { list.push({ w, c, big: w / set.plates[0][0] }); side -= w; }
  return { want, list, total: set.bar + 2 * list.reduce((s, p) => s + p.w, 0), bar: set.bar };
}

// Warm-up ramp up to a working weight: the empty bar, then 40, 60 and 80 percent, each rounded down to
// something that can be loaded. Steps that land on the same weight are dropped.
export function warmups(target, unit) {
  const work = plates(target, unit), out = [];
  for (const [share, reps] of [[0, 10], [0.4, 5], [0.6, 3], [0.8, 2]]) {
    const step = plates(work.total * share, unit);
    if (step.total < work.total && step.total > (out.at(-1)?.total ?? 0)) out.push({ ...step, reps, share });
  }
  return out.length ? [...out, { ...work, reps: null, share: 1 }] : [];
}

// Rows as CSV. Text that a spreadsheet would read as a formula is prefixed with an apostrophe.
export const toCsv = (rows) => rows.map((row) => row.map((v) => {
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(",")).join("\r\n") + "\r\n";

export const FREEZE = { min: 7, max: 30, perYear: 60 };

export const EXERCISES = [
  ["Back squat", "Legs"], ["Front squat", "Legs"], ["Leg press", "Legs"], ["Romanian deadlift", "Legs"], ["Walking lunge", "Legs"], ["Calf raise", "Legs"],
  ["Deadlift", "Back"], ["Barbell row", "Back"], ["Pull-up", "Back"], ["Lat pulldown", "Back"], ["Seated cable row", "Back"],
  ["Bench press", "Chest"], ["Incline dumbbell press", "Chest"], ["Push-up", "Chest"], ["Cable fly", "Chest"], ["Dip", "Chest"],
  ["Overhead press", "Shoulders"], ["Lateral raise", "Shoulders"], ["Face pull", "Shoulders"],
  ["Barbell curl", "Arms"], ["Hammer curl", "Arms"], ["Triceps pushdown", "Arms"],
  ["Hanging leg raise", "Core"], ["Cable crunch", "Core"], ["Back extension", "Core"],
].map(([name, muscle]) => ({ name, muscle }));
export const MUSCLES = ["Legs", "Back", "Chest", "Shoulders", "Arms", "Core"];
export const muscleOf = (name) => EXERCISES.find((e) => e.name === name)?.muscle || "Core";

// Next target for an exercise: add weight once every set reached the planned reps.
export function nextWeight(sets, reps) {
  if (!sets?.length) return null;
  const top = Math.max(...sets.map((s) => s.weight));
  return sets.every((s) => s.reps >= reps) && top > 0 ? top + 5 : top;
}

// Bookings as an iCalendar file that phone and desktop calendars can import.
export function calendar(bookings, gym = {}) {
  const stamp = (d) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const text = (s) => String(s).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FLEX GYM//Bookings//EN", ...bookings.flatMap((b) => [
    "BEGIN:VEVENT", `UID:${b.type}-${b.id}@flexgym`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(b.starts_at)}`, `DTEND:${stamp(Date.parse(b.starts_at) + (b.mins || 60) * 6e4)}`,
    `SUMMARY:${text(`${b.name} at FLEX GYM${b.status === "waitlist" ? " (waitlist)" : ""}`)}`, ...(gym.address ? [`LOCATION:${text(gym.address)}`] : []), "END:VEVENT",
  ]), "END:VCALENDAR", ""].join("\r\n");
}
