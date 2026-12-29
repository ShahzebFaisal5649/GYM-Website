import { $, $$, api, esc, photo, monogram, empty, skeleton, on, reduced, WEEKDAYS, day, nice } from "../ui.js";
import { PLANS } from "../rules.js";
import { sessionRow, bookingActions } from "../booking.js";
import { reveal } from "../app.js";

export default async function home(main, ctx) {
  const join = ctx.user ? "dashboard.html" : "signin.html?mode=join";
  main.innerHTML = `
  <section class="story" aria-label="Inside the gym">
    <div class="view">
      <div id="scene" class="scene"><img class="fallback" hidden src="img/rack-row.jpg" alt="Rows of dumbbells on the gym floor"></div>
      <div class="beats">
        <div class="beat on"><h1>Train with a plan.<br>Leave with numbers.</h1><p>Classes, coaches and a training log that works out the plates for you.</p><div class="actions"><a class="btn" href="${join}">${ctx.user ? "Open your dashboard" : "Become a member"}</a><a class="btn light" href="classes.html">See the timetable</a></div></div>
        <div class="beat"><h2>Load it right.</h2><p>Type a target weight and see each plate, in pounds or kilograms. Log a hard set and your one-rep max is kept for you.</p><div class="actions"><a class="btn light" href="${ctx.user ? "strength-training.html" : join}">Track your lifts</a></div></div>
        <div class="beat"><h2>The whole floor.</h2><p>Reserve a rack or a bench for the day, book an hour with a coach and follow a guided session from your phone.</p><div class="actions"><a class="btn light" href="trainers.html">Meet the coaches</a></div></div>
      </div>
      <p class="scrollhint" aria-hidden="true">Scroll to walk the floor</p>
      <p class="floor" id="floor" hidden></p>
    </div>
  </section>
  <section class="band" data-reveal><div class="head"><h2>Next on the timetable</h2><a href="classes.html">Full timetable</a></div><div id="next">${skeleton(4)}</div></section>
  <section class="band" data-reveal><div class="head"><h2>Classes</h2></div><div id="types" class="cards"></div></section>
  <section class="band gallery" data-reveal><figure><img src="img/dumbbells.jpg" alt="A row of dumbbells" loading="lazy"><figcaption>Free weights</figcaption></figure><figure><img src="img/rack-row.jpg" alt="Dumbbell racks on the gym floor" loading="lazy"><figcaption>The floor</figcaption></figure><figure><img src="img/back.jpg" alt="Athlete doing a pull-up" loading="lazy"><figcaption>Strength</figcaption></figure></section>
  <section class="band dark" data-reveal><div class="split"><div><h2>Your week, on one screen</h2><p>Members get a dashboard with bookings, training history, records, food and water, and body measurements. Your trainer can write you a plan that runs in the workout player.</p><a class="btn" href="${join}">${ctx.user ? "Open dashboard" : "Create your account"}</a></div>
    <ol class="steps"><li><b>Create an account</b><span>Name, email and a password.</span></li><li><b>Pick a plan</b><span>Pay at the front desk when you visit. No card details online.</span></li><li><b>Book and train</b><span>Join a class or take a place on its waitlist.</span></li></ol></div></section>
  <section class="band" data-reveal><div class="head"><h2>Coaches</h2><a href="trainers.html">Book a session</a></div><div id="coaches" class="cards"></div></section>
  <section class="band" data-reveal><div class="head"><h2>Membership</h2><a href="pricing.html">Compare plans</a></div><div class="prices">${Object.entries(PLANS).map(([n, p]) => `<a href="pricing.html"><h3>${n}</h3><p class="big">$${p.month}<small> a month</small></p><p class="muted">${p.note}</p></a>`).join("")}</div></section>
  <section class="band" data-reveal><div class="head"><h2>Opening hours</h2><a href="contact.html">Contact us</a></div><div id="hours"></div></section>`;

  story(main);
  const paint = async () => {
    let site;
    try { site = await api("/site"); } catch (e) {
      $("#next").innerHTML = empty(esc(e.message));
      for (const id of ["#types", "#coaches", "#hours"]) $(id).closest(".band").hidden = true;
      return;
    }
    $("#next").innerHTML = site.sessions.filter((s) => !s.cancelled).slice(0, 5).map((s) => sessionRow(s)).join("") || empty("No classes are scheduled right now.");
    $("#types").innerHTML = site.classes.map((c) => `<a class="card" href="classes.html?class=${c.id}">${c.photo ? `<img src="${photo(c.photo, 600)}" alt="" loading="lazy">` : `<span class="noimg">${esc(c.name[0])}</span>`}<h3>${esc(c.name)}</h3><p>${esc(c.blurb)}</p><small>${c.mins} minutes, ${esc(c.level.toLowerCase())} intensity</small></a>`).join("") || empty("Classes will appear here.");
    $("#coaches").innerHTML = site.coaches.map((c) => `<a class="card" href="trainers.html?book=${c.id}">${monogram(c.name)}<h3>${esc(c.name)}</h3><p>${esc(c.title)}</p></a>`).join("") || empty("Coaches will appear here.");
    const n = site.floor.now;
    $("#floor").hidden = false;
    $("#floor").textContent = n ? `${n} ${n === 1 ? "member" : "members"} on the floor now` : "The floor is quiet right now";
    $("#hours").innerHTML = `<table>${site.gym.hours.map(([d, h]) => `<tr><td>${esc(d)}</td><td>${esc(h)}</td></tr>`).join("")}</table>`;
  };
  bookingActions(main, ctx, paint);
  await paint();
}

// The hero stays put while the page scrolls: the camera moves and the headline changes with it.
function story(main) {
  const el = $(".story", main), beats = $$(".beat", el);
  const progress = () => Math.min(1, Math.max(0, -el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - innerHeight)));
  const mark = () => {
    const i = Math.round(progress() * (beats.length - 1));
    beats.forEach((b, n) => { b.classList.toggle("on", n === i); b.inert = n !== i; });
    $(".scrollhint", el).hidden = i > 0;
  };
  addEventListener("scroll", mark, { passive: true });
  mark();
  import("../three/gym.js").then((m) => m.mount($("#scene"), progress)).catch(() => { $(".fallback", el).hidden = false; });
}
