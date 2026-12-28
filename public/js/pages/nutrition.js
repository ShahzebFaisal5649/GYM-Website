import { $, api, esc, day, on, run, rows, skeleton, bars, onSubmit, toast, nice } from "../ui.js";
import { GOALS } from "../rules.js";

const MENU = {
  "fat-loss": [["Breakfast", "Oats with berries and chia", 320, 14], ["Lunch", "Chicken salad with avocado", 420, 38], ["Dinner", "Steamed salmon and vegetables", 380, 34], ["Snack", "Apple and almond butter", 180, 5]],
  "muscle-gain": [["Breakfast", "Protein pancakes with banana", 520, 35], ["Lunch", "Beef and brown rice bowl", 650, 45], ["Dinner", "Salmon, quinoa and spinach", 580, 42], ["Snack", "Greek yoghurt and granola", 280, 18]],
  maintenance: [["Breakfast", "Greek yoghurt and fruit", 360, 22], ["Lunch", "Turkey and avocado wrap", 470, 30], ["Dinner", "Chicken stir-fry and rice", 440, 36], ["Snack", "Nuts and dark chocolate", 210, 6]],
  endurance: [["Breakfast", "Banana oat smoothie and eggs", 450, 28], ["Lunch", "Pasta with turkey ragu", 580, 38], ["Dinner", "Chicken and sweet potato", 520, 40], ["Snack", "Cereal bar and electrolytes", 240, 8]],
};

export default async function nutrition(main, ctx) {
  const goal = ctx.user.goal;
  main.innerHTML = `<div class="title"><div><h1>Nutrition</h1><p>Targets come from <a href="account.html">your profile</a> and reset every day.</p></div></div>
    <div class="three" id="meters">${skeleton()}</div>
    <div class="actions gap"><button class="btn" data-water="0.25">Add 250 ml water</button><button class="btn ghost" data-water="-0.25">Remove 250 ml</button></div>
    <div class="two">
      <section class="panel"><h2>Log a meal</h2><form id="meal" novalidate><label>Meal<input name="name" maxlength="60" placeholder="Chicken and rice"></label><div class="pair"><label>Calories<input name="kcal" type="number" min="1" max="5000" step="any"></label><label>Protein (g)<input name="protein" type="number" min="0" max="300" step="any"></label></div><button class="btn">Add meal</button></form><h3>Today</h3><div id="meals"></div></section>
      <section class="panel"><h2>Suggested day for ${GOALS[goal].toLowerCase()}</h2><div>${MENU[goal].map((m, i) => `<div class="item"><div><b>${m[1]}</b><small>${m[0]}, ${m[3]} g protein</small></div><span>${m[2]} kcal</span><button class="btn ghost small" data-eat="${i}">Log</button></div>`).join("")}</div><p class="muted">Targets use the Mifflin-St Jeor estimate with moderate activity. They are a guide, not medical advice.</p></section>
    </div>
    <section class="panel" data-reveal><h2>Calories, last 7 days</h2><div id="week"></div></section>`;
  const paint = async () => {
    const d = await api(`/nutrition?day=${day()}`);
    const kcal = d.meals.reduce((s, m) => s + m.kcal, 0), protein = d.meals.reduce((s, m) => s + m.protein, 0);
    $("#meters").innerHTML = [["Calories", kcal, d.target.kcal, "kcal"], ["Protein", protein, d.target.protein, "g"], ["Water", d.water, d.target.water, "L"]].map(([l, v, max, u]) => {
      const k = Math.min(1, v / max);
      return `<div class="panel meter"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><circle class="val" cx="40" cy="40" r="34" pathLength="100" style="stroke-dasharray:${k * 100} 100" ${k ? "" : "hidden"}/></svg><div><h3>${l}</h3><p class="big">${v.toLocaleString()}</p><small>of ${max.toLocaleString()} ${u}</small></div></div>`;
    }).join("");
    $("#meals").innerHTML = rows(d.meals.map((m) => `<div class="item"><div><b>${esc(m.name)}</b><small>${m.protein} g protein</small></div><span>${m.kcal} kcal</span><button class="link" data-del="${m.id}">Remove</button></div>`), "Nothing logged today.");
    $("#week").innerHTML = bars(d.week.map((w, i) => ({ label: nice(w.day).split(/[ ,]/)[0], title: nice(w.day), value: w.kcal, hot: i === 6 })), { label: "Calories logged per day", unit: " kcal", max: d.target.kcal });
  };
  const add = async (name, kcal, protein) => { await api("/meals", { method: "POST", body: { day: day(), name, kcal, protein } }); toast(`${name} logged`); await paint(); };
  onSubmit($("#meal"), async (f, form) => {
    if (!f.name.trim() || !(+f.kcal > 0 && +f.kcal <= 5000) || +f.protein < 0 || +f.protein > 300) return toast("Enter a meal name and calories between 1 and 5000.", true);
    await add(f.name.trim(), +f.kcal, +f.protein || 0);
    form.reset();
  });
  on(main, "[data-eat]", (t) => { const m = MENU[goal][+t.dataset.eat]; run(() => add(m[1], m[2], m[3])); });
  on(main, "[data-del]", async (t) => { await run(() => api(`/meals/${t.dataset.del}`, { method: "DELETE" })); await paint(); });
  on(main, "[data-water]", async (t) => { await run(() => api("/water", { method: "POST", body: { day: day(), delta: +t.dataset.water } })); await paint(); });
  await paint();
}
