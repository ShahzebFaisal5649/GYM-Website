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
  lb: { bar: 45, step: 5, max: 700, plates: [[45, "#2456a6"], [35, "#d9a21b"], [25, "#2f7d4a"], [10, "#d9d6cc"], [5, "#2b2b2b"], [2.5, "#8a8d91"]] },
  kg: { bar: 20, step: 2.5, max: 320, plates: [[25, "#b8321f"], [20, "#2456a6"], [15, "#d9a21b"], [10, "#2f7d4a"], [5, "#d9d6cc"], [2.5, "#2b2b2b"], [1.25, "#8a8d91"]] },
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
