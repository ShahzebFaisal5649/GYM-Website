import { $, api, esc, photo, statRow, countUp, empty, skeleton, bars, on, day, nice, clock } from "../ui.js";
import { BARS, plates } from "../rules.js";
import { sessionRow, bookingRow, bookingActions } from "../booking.js";

export default async function dashboard(main, ctx) {
  const first = ctx.user.name.split(" ")[0];
  const hour = new Date().getHours();
  main.innerHTML = `<div class="title"><div><h1>Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, ${esc(first)}</h1><p>Your week at a glance.</p></div></div>
    ${ctx.user.can_claim ? `<section class="notice">This gym has no administrator yet. If you run it, enter the setup code in <a href="account.html">Account settings</a>.</section>` : ""}
    <section class="hero"><img src="${photo("1534438327276-14e5300c3a48", 1400)}" alt="Rows of dumbbells on the gym floor">
      <div><h2>Today's session</h2><p>Five moves, timed, with a rep counter. Or open a plan your coach wrote for you.</p><div class="actions"><a class="btn" href="workout-plan.html">Start today's workout</a><a class="btn light" href="classes.html">Book a class</a></div></div></section>
    <div id="stats">${skeleton(1)}</div>
    <section class="panel loader" data-reveal><div><h2>Load the bar</h2><p class="muted">Enter a target and see which plates go on each side.</p>
      <form id="load" class="loadform"><label>Target weight<input type="number" name="weight" value="225" min="0" max="700" step="any"></label>
        <label>Units<select name="unit"><option value="lb">Pounds</option><option value="kg">Kilograms</option></select></label>
        <div class="actions"><button type="button" class="btn ghost small" data-bump="-1">Lighter</button><button type="button" class="btn ghost small" data-bump="1">Heavier</button></div></form>
      <p id="load-out" aria-live="polite"></p></div><div><div id="stage"></div><div class="flat" id="flat" aria-hidden="true"></div></div></section>
    <div class="two"><section class="panel" data-reveal><h2>Your bookings</h2><div id="mine">${skeleton()}</div></section><section class="panel" data-reveal><h2>Calories, last 4 weeks</h2><div id="activity">${skeleton()}</div></section></div>
    <div class="two"><section class="panel" data-reveal><h2>Next classes</h2><div id="upcoming">${skeleton(4)}</div></section><section class="panel" data-reveal><h2>Achievements</h2><div id="achievements">${skeleton(4)}</div></section></div>`;
  loader(main);

  const paint = async () => {
    const d = await api("/dashboard");
    $("#stats").innerHTML = statRow([["Workouts, last 7 days", d.stats.week], ["Calories, last 7 days", d.stats.week_calories], ["Upcoming bookings", d.bookings.length], ["Personal records", d.records.length]]);
    countUp($("#stats"));
    $("#mine").innerHTML = d.bookings.slice(0, 5).map(bookingRow).join("") || empty("Nothing booked yet.", '<a class="btn small" href="classes.html">Find a class</a>');
    const weeks = [3, 2, 1, 0].map((ago) => {
      const inWeek = d.activity.filter((a) => Math.floor((Date.now() - Date.parse(a.created_at)) / (7 * 864e5)) === ago);
      return { label: ago ? `${ago} wk ago` : "This week", value: inWeek.reduce((s, a) => s + a.calories, 0), hot: !ago };
    });
    $("#activity").innerHTML = d.activity.length ? bars(weeks, { label: "Calories burned by week", unit: " kcal" }) : empty("Log a workout and your weeks appear here.", '<a class="btn small" href="workout-plan.html">Start training</a>');
    $("#upcoming").innerHTML = d.next.map((s) => sessionRow(s)).join("") || empty("No classes are scheduled this week.");
    const earned = [["First week", "3 workouts in 7 days", d.stats.week, 3], ["Regular", "20 workouts logged", d.stats.total, 20], ["Calorie count", "10,000 kcal logged", d.stats.calories, 10000], ["Record holder", "3 lifts with a record", d.records.length, 3]];
    $("#achievements").innerHTML = earned.map(([n, about, v, goal]) => `<div class="item"><div><b>${n}</b><small>${about}</small><progress max="${goal}" value="${Math.min(v, goal)}"></progress></div><span class="${v >= goal ? "good" : "muted"}">${v >= goal ? "Earned" : `${v.toLocaleString()} / ${goal.toLocaleString()}`}</span></div>`).join("");
  };
  bookingActions(main, ctx, paint);
  await paint();
}

// Plates per side for a target weight, drawn flat and in 3D.
function loader(main) {
  const f = $("#load"), box = $("#stage");
  let scene = null, current = [];
  const paint = () => {
    const unit = f.unit.value, p = plates(f.weight.value, unit);
    current = p.list;
    $("#load-out").innerHTML = p.want < p.bar ? `The empty bar weighs ${p.bar} ${unit}.` : `<b>${p.total} ${unit}</b> on a ${p.bar} ${unit} bar.${p.total !== p.want ? ` Closest you can load below ${p.want}.` : ""} Each side: ${current.map((x) => x.w).join(" + ") || "no plates"}.`;
    $("#flat").innerHTML = current.map((x) => `<i style="height:${40 + 60 * Math.sqrt(x.big)}px;background:${x.c}"><span>${x.w}</span></i>`).join("");
    scene?.load(current);
  };
  const asked = +new URLSearchParams(location.search).get("load");
  if (asked) f.weight.value = asked;
  f.addEventListener("input", (e) => { if (e.target.name === "unit") f.weight.value = f.unit.value === "kg" ? 100 : 225; paint(); });
  f.addEventListener("submit", (e) => e.preventDefault());
  on(f, "[data-bump]", (t) => {
    const set = BARS[f.unit.value];
    f.weight.value = Math.min(set.max, Math.max(set.bar, (+f.weight.value || 0) + +t.dataset.bump * set.step * 2));
    paint();
  });
  paint();
  new IntersectionObserver(([x], io) => {
    if (!x.isIntersecting) return;
    io.disconnect();
    import("../three/barbell.js").then((m) => { scene = m.mount(box); scene.load(current); }).catch(() => { box.hidden = true; });
  }, { rootMargin: "200px" }).observe(box);
  if (location.hash === "#loader" || asked) setTimeout(() => $(".loader", main).scrollIntoView(), 100);
}
