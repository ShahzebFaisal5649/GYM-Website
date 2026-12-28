import { $, api, esc, photo, on, empty, rows, skeleton } from "../ui.js";
import { bookingRow, bookingActions, bookTrainer } from "../booking.js";

export default async function trainers(main, ctx) {
  main.innerHTML = `<div class="title"><div><h1>Trainers</h1><p>One-to-one sessions, Monday to Saturday.</p></div></div><div class="cards" id="people">${skeleton()}</div>
    ${ctx.user ? '<section class="panel"><h2>Your sessions</h2><div id="mine"></div></section>' : '<p class="notice">Sign in or create an account to book a session.</p>'}`;
  const wanted = +new URLSearchParams(location.search).get("book");
  let coaches = [];
  const paint = async () => {
    ({ coaches } = await api("/site"));
    $("#people").innerHTML = coaches.map((c) => `<article class="card ${c.id === wanted ? "picked" : ""}">${c.photo ? `<img src="${photo(c.photo, 600)}" alt="">` : `<span class="noimg">${esc(c.name[0])}</span>`}<h3>${esc(c.name)}</h3><p>${[c.title, c.certs].filter(Boolean).map(esc).join(". ") || "Trainer"}</p>${c.bio ? `<p>${esc(c.bio)}</p>` : ""}<small>${c.start_hour}:00 to ${c.end_hour}:00</small>
      <div class="actions">${ctx.user?.coach_id === c.id ? "<span class='muted'>This is your profile</span>" : `<button class="btn small" data-trainer="${c.id}">Book a session</button>`}</div></article>`).join("") || empty("No trainers are taking bookings yet.");
    if (ctx.user) {
      const mine = await api("/bookings");
      $("#mine").innerHTML = rows(mine.upcoming.filter((b) => b.type === "pt").map(bookingRow), "No trainer sessions booked.");
    }
  };
  const pick = (id) => { const c = coaches.find((x) => x.id === id); if (c) bookTrainer(c, ctx, paint); };
  on(main, "[data-trainer]", (t) => pick(+t.dataset.trainer));
  bookingActions(main, ctx, paint);
  await paint();
  if (wanted && ctx.user && ctx.user.coach_id !== wanted) pick(wanted);
}
