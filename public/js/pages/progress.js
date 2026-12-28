import { $, $$, api, day, nice, on, run, rows, empty, statRow, countUp, lineChart, onSubmit, toast, skeleton, download } from "../ui.js";
import { bmi, goalPercent } from "../rules.js";

const METRICS = { weight: ["Body weight", "lb"], fat: ["Body fat", "%"], muscle: ["Muscle mass", "lb"] };

export default async function progress(main, ctx) {
  main.innerHTML = `<div class="title"><div><h1>Progress</h1><p>Log measurements and watch the trend.</p></div></div>
    <div id="now">${skeleton(1)}</div>
    <div class="two wide">
      <div><section class="panel"><h2>Over time</h2><div class="pills" id="metrics">${Object.entries(METRICS).map(([k, [l]]) => `<button class="pill" data-metric="${k}">${l}</button>`).join("")}</div><div id="chart" class="chart"></div></section>
        <section class="panel"><h2>Add a measurement</h2><form id="measure" novalidate><div class="trio"><label>Weight (lb)<input name="weight" type="number" min="50" max="600" step="any"></label><label>Body fat (%)<input name="fat" type="number" min="2" max="70" step="any"></label><label>Muscle (lb)<input name="muscle" type="number" min="30" max="400" step="any"></label></div><button class="btn">Save</button></form></section>
        <section class="panel"><div class="head"><h2>Entries</h2><button class="btn ghost small" id="export">Download as CSV</button></div><div id="entries"></div></section></div>
      <div><section class="panel"><h2>Goal</h2><div id="goal-view"></div><form id="target" novalidate><div class="pair"><label>Target weight (lb)<input name="weight" type="number" min="50" max="600" step="any"></label><label>Target fat (%)<input name="fat" type="number" min="2" max="70" step="any"></label></div><button class="btn">Set goal</button></form></section>
        <section class="panel"><h2>Activity today</h2><p>Steps: <b id="steps"></b><br>Resting heart rate: <b id="hr"></b></p><form id="wear" novalidate><div class="pair"><label>Steps<input name="steps" type="number" min="0" max="100000" step="1"></label><label>Heart rate<input name="heart_rate" type="number" min="30" max="220" step="1"></label></div><button class="btn ghost">Save from your watch</button></form></section>
        <section class="panel"><h2>BMI</h2><form id="bmi" novalidate><div class="pair"><label>Weight (lb)<input name="weight" type="number" min="50" max="600" step="any" value="${ctx.user.weight}"></label><label>Height (in)<input name="height" type="number" min="36" max="96" step="any" value="${ctx.user.height}"></label></div><button class="btn ghost">Calculate</button></form><div id="bmi-out" aria-live="polite"></div></section></div>
    </div>`;
  let metric = "weight", data;
  const chart = () => {
    const [label, unit] = METRICS[metric];
    $("#chart").innerHTML = lineChart(data.history.map((h) => ({ value: h[metric], label: nice(h.day) })), { label, unit });
    $$("[data-metric]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.metric === metric));
  };
  const paint = async () => {
    data = await api(`/progress?day=${day()}`);
    const h = data.history, first = h[0], last = h.at(-1);
    $("#now").innerHTML = statRow(Object.entries(METRICS).map(([k, [l, u]]) => { const d = h.length > 1 ? +(last[k] - first[k]).toFixed(1) : 0; return [`${l}${h.length > 1 ? `, ${d > 0 ? "+" : ""}${d} since start` : ""}`, last ? String(last[k]) : "No data", last ? u : ""]; }));
    countUp($("#now"));
    chart();
    $("#entries").innerHTML = rows([...h].reverse().map((e) => `<div class="item"><div><b>${nice(e.day)}</b><small>${e.fat}% fat, ${e.muscle} lb muscle</small></div><span>${e.weight} lb</span><button class="link" data-del="${e.id}">Delete</button></div>`), "No entries yet.");
    const g = data.goal;
    $("#goal-view").innerHTML = !g ? '<p class="muted">Set a target to see how far along you are.</p>' : !last ? '<p class="muted">Add a measurement to track your goal.</p>'
      : [["Weight", "weight", "lb"], ["Body fat", "fat", "%"]].map(([l, k, u]) => { const pct = goalPercent(first[k], last[k], g[k]); return `<p>${l}: ${last[k]} to ${g[k]} ${u} <b>${pct}%</b></p><progress max="100" value="${pct}"></progress>`; }).join("");
    $("#steps").textContent = data.today.steps.toLocaleString();
    $("#hr").textContent = data.today.heart_rate ? `${data.today.heart_rate} bpm` : "not logged";
  };
  onSubmit($("#measure"), async (f, form) => {
    if (!(+f.weight >= 50 && +f.fat >= 2 && +f.muscle >= 30 && +f.muscle < +f.weight)) return toast("Check the numbers: muscle mass must be less than body weight.", true);
    await api("/measurements", { method: "POST", body: { ...f, day: day() } });
    form.reset();
    toast("Measurement saved");
    await paint();
  });
  onSubmit($("#target"), async (f) => { await api("/goal", { method: "PUT", body: f }); toast("Goal saved"); await paint(); });
  onSubmit($("#wear"), async (f, form) => { await api("/activity", { method: "PUT", body: { ...f, day: day() } }); form.reset(); toast("Saved"); await paint(); });
  onSubmit($("#bmi"), async (f) => {
    const w = +f.weight, h = +f.height;
    if (!(w > 0 && h > 0)) return toast("Enter weight and height.", true);
    const v = bmi(w, h);
    $("#bmi-out").innerHTML = `<p class="big">${v.toFixed(1)}</p><p>${v < 18.5 ? "Underweight" : v < 25 ? "Healthy range" : v < 30 ? "Overweight" : "Obese"} range. BMI does not separate muscle from fat.</p>`;
  });
  on($("#metrics"), "[data-metric]", (t) => { metric = t.dataset.metric; chart(); });
  on($("#entries"), "[data-del]", async (t) => { await run(() => api(`/measurements/${t.dataset.del}`, { method: "DELETE" })); await paint(); });
  $("#export").onclick = () => data.history.length
    ? download("progress.csv", "date,weight_lb,body_fat_pct,muscle_lb\n" + data.history.map((e) => `${e.day},${e.weight},${e.fat},${e.muscle}`).join("\n"), "text/csv")
    : toast("There is nothing to download yet.", true);
  await paint();
}
