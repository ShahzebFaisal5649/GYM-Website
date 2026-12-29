import { $, $$, api, esc, photo, on, empty, skeleton, rows, day, nice, download, toast } from "../ui.js";
import { calendar } from "../rules.js";
import { sessionRow, bookingRow, bookingActions } from "../booking.js";
import { reveal } from "../app.js";

export default async function classes(main, ctx) {
  main.innerHTML = `<div class="title"><div><h1>Classes</h1><p>Book a place, or join the waitlist when a class is full. Cancel up to 2 hours before.</p></div></div>
    <div class="cards" id="types"></div>
    <div class="two ${ctx.user ? "wide" : "single"}">
      <section class="panel"><h2>Timetable</h2><div class="pills" id="filters"></div><div class="days" id="days"></div><div id="schedule">${skeleton(5)}</div><p class="muted" id="zone"></p></section>
      ${ctx.user ? `<div><section class="panel"><h2>Your bookings</h2><div id="mine">${skeleton()}</div><div class="actions"><button class="btn ghost small" id="ics">Add bookings to calendar</button><a href="trainers.html">Book a trainer</a></div></section><section class="panel"><h2>Attendance board</h2><p class="muted">Classes in the last 30 days.</p><div id="board"></div></section></div>` : ""}
    </div>`;
  let site, filter = new URLSearchParams(location.search).get("class") || "all", date = "all";
  const paintList = () => {
    const list = site.sessions.filter((s) => (filter === "all" || String(s.class_id) === filter) && (date === "all" || s.day === date));
    $("#schedule").innerHTML = list.slice(0, date === "all" ? 10 : 30).map((s) => sessionRow(s)).join("") || empty("No sessions match. Try another day or class.");
    $$("#filters button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.filter === filter));
    $$("#days button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.date === date));
  };
  const paint = async () => {
    site = await api("/site");
    $("#types").innerHTML = site.classes.map((c) => `<article class="card">${c.photo ? `<img src="${photo(c.photo, 600)}" alt="" loading="lazy">` : `<span class="noimg">${esc(c.name[0])}</span>`}<h3>${esc(c.name)}</h3><p>${esc(c.blurb)}</p><small>${c.mins} minutes, ${esc(c.level.toLowerCase())} intensity, ${c.capacity} places</small>
      <div class="actions"><button class="btn small" data-filter="${c.id}">Show times</button>${/strength/i.test(c.name) && ctx.user ? '<a href="strength-training.html">Class details</a>' : ""}</div></article>`).join("");
    $("#filters").innerHTML = [["all", "All classes"], ...site.classes.map((c) => [String(c.id), c.name])].map(([v, l]) => `<button class="pill" data-filter="${v}">${esc(l)}</button>`).join("");
    const dates = [...new Set(site.sessions.map((s) => s.day))].slice(0, 7);
    $("#days").innerHTML = `<button data-date="all"><b>All</b><small>days</small></button>${dates.map((d) => `<button data-date="${d}"><b>${new Date(`${d}T12:00:00`).getDate()}</b><small>${nice(d).split(/[ ,]/)[0]}</small></button>`).join("")}`;
    $("#zone").textContent = `Times are shown in the gym's time zone, ${site.gym.timezone.replace(/_/g, " ")}.`;
    paintList();
    if (ctx.user) {
      const [mine, board] = await Promise.all([api("/bookings"), api("/challenges")]);
      $("#ics").onclick = () => mine.upcoming.length ? download("flex-gym-bookings.ics", calendar(mine.upcoming, site.gym), "text/calendar") : toast("There is nothing booked yet.", true);
      $("#mine").innerHTML = rows(mine.upcoming.map(bookingRow), "Nothing booked yet.");
      $("#board").innerHTML = rows(board.leaderboard.map((p, i) => `<div class="item"><span class="rank">${i + 1}</span><div><b class="${p.id === ctx.user.id ? "accent" : ""}">${esc(p.name)}</b></div><span>${p.classes} ${p.classes === 1 ? "class" : "classes"}</span></div>`), "The board fills up as members attend classes.");
    }
  };
  on(main, "[data-filter]", (t) => { filter = t.dataset.filter; paintList(); if (t.classList.contains("btn")) $("#filters").scrollIntoView({ behavior: "smooth", block: "center" }); });
  on(main, "[data-date]", (t) => { date = t.dataset.date; paintList(); });
  bookingActions(main, ctx, paint);
  await paint();
}
