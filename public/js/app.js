// Shared shell: session, navigation, search, alerts, help and page loading.
import { $, $$, api, esc, on, reduced, run, nice, setZone } from "./ui.js";
import { PLANS } from "./rules.js";

const PAGES = {
  index: ["home", "Home"], signin: ["signin", "Sign in"],
  dashboard: ["dashboard", "Dashboard", 1], checkin: ["checkin", "Check-in pass", 1], log: ["log", "Training log", 1], "workout-plan": ["workout", "Workout plan", 1], "strength-training": ["strength", "Strength", 1],
  classes: ["classes", "Classes"], trainers: ["trainers", "Trainers"], nutrition: ["nutrition", "Nutrition", 1],
  "progress-tracker": ["progress", "Progress", 1], community: ["community", "Community", 1], pricing: ["pricing", "Membership"],
  contact: ["contact", "Contact"], account: ["account", "Account settings", 1], coach: ["coach", "Coach desk", 1], admin: ["admin", "Admin", 1], desk: ["desk", "Front desk", 1], receipt: ["receipt", "Receipt", 1],
};
const GROUPS = [["Train", ["dashboard", "checkin", "log", "workout-plan", "strength-training", "classes", "trainers"]], ["Track", ["nutrition", "progress-tracker"]], ["Gym", ["community", "pricing", "contact"]]];
const link = (k, page) => `<a href="${k}.html" ${k === page ? 'aria-current="page"' : ""}>${PAGES[k][1]}</a>`;
const LOGO = `<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M1 10h30"/><path d="M8 2v16M24 2v16M4 5v10M28 5v10"/></svg><span>FLEX <em>GYM</em></span>`;

export const ctx = { user: null, offline: null, page: document.body.dataset.page };

const ANSWERS = [
  [/pause|freeze|holiday/, "You can pause a paid membership for 7 to 30 days on the Membership page. Your paid-until date moves by the same number of days."],
  [/check.?in|pass|qr/, "Open Check-in pass and show the code at the front desk."],
  [/price|member|plan|cost|pay/, `Basic is $${PLANS.Basic.month}, Premium $${PLANS.Premium.month} and Elite $${PLANS.Elite.month} a month, less if billed yearly. You pay at the front desk.`],
  [/trainer|coach|\bpt\b/, "Open the Trainers page to see who coaches what and pick a free one-hour slot."],
  [/class|yoga|hiit|schedule|book|wait/, "The timetable is on the Classes page. A full class puts you on a waitlist, and you can cancel up to 2 hours before it starts."],
  [/meal|food|diet|nutrition|protein|calorie/, "The Nutrition page works out a daily target from your profile and lets you log meals and water."],
  [/plate|bar|load|1rm|max/, "Use the bar loader on the Dashboard for plates, and the one-rep max calculator on the Strength page."],
  [/weight|bmi|progress|fat/, "Log body measurements on the Progress page. There is a BMI calculator there too."],
  [/hour|open|contact|where|phone/, "Opening hours and how to reach the gym are on the Contact page."],
  [/workout|exercise|train/, "Open the Workout plan page and press Start on the guided player."],
];

function frame(page) {
  const u = ctx.user, main = $("#main"), member = u && page !== "index" && page !== "signin";
  document.body.classList.add(member ? "in-app" : "on-site", `page-${page}`);
  const tools = `<button class="icon" id="theme" aria-label="Switch light or dark theme"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" class="fill"/></svg></button>`;
  if (member) {
    const groups = [...GROUPS];
    if (u.role !== "member") groups.push(["Staff", ["desk", "coach", ...(u.role === "admin" ? ["admin"] : [])]]);
    document.body.insertAdjacentHTML("afterbegin", `<a class="skip" href="#main">Skip to content</a>
      <aside id="side"><a class="logo" href="index.html">${LOGO}</a>
        <nav aria-label="Main">${groups.map(([g, list]) => `<p>${g}</p>${list.map((k) => link(k, page)).join("")}`).join("")}</nav>
        <a class="me" href="account.html"><b>${esc(u.name)}</b><small>${u.role === "member" ? `${esc(u.plan)} member` : u.role}</small></a></aside>
      <div id="shade"></div>
      <header id="top"><button class="btn ghost small" id="menu" aria-controls="side" aria-expanded="false">Menu</button><a class="logo" href="index.html">${LOGO}</a>
        <button class="search" id="find"><span>Search pages and classes</span><kbd>Ctrl K</kbd></button>
        <div class="actions"><button class="btn ghost small" id="help" aria-expanded="false" aria-controls="chat">Help</button>
        <button class="btn ghost small" id="bell" aria-expanded="false">Alerts <b ${u.unread ? "" : "hidden"}>${u.unread > 9 ? "9+" : u.unread}</b></button>${tools}</div>
        <div id="inbox" hidden></div></header>`);
  } else {
    document.body.insertAdjacentHTML("afterbegin", `<a class="skip" href="#main">Skip to content</a>
      <header id="site"><a class="logo" href="index.html">${LOGO}</a>
        <nav id="sitenav" aria-label="Main">${["classes", "trainers", "pricing", "contact"].map((k) => link(k, page)).join("")}</nav>
        <div class="actions">${tools}${u ? `<a class="btn small" href="dashboard.html">Dashboard</a>` : `<a class="btn ghost small" href="signin.html">Sign in</a><a class="btn small join" href="signin.html?mode=join">Join</a>`}
        <button class="btn ghost small" id="menu" aria-controls="sitenav" aria-expanded="false">Menu</button></div></header>`);
  }
  main.insertAdjacentHTML("afterend", `<footer class="foot"><a class="logo" href="index.html">${LOGO}</a><nav aria-label="Footer">${["classes", "trainers", "pricing", "contact"].map((k) => link(k, page)).join("")}</nav><small>Memberships are paid at the front desk. No card details are taken on this site.</small></footer>`);
}

function wire() {
  const drawer = $("#side") || $("#sitenav");
  const menu = (open) => { drawer.classList.toggle("open", open); $("#shade")?.classList.toggle("on", open); $("#menu").setAttribute("aria-expanded", open); };
  $("#menu").onclick = () => menu(!drawer.classList.contains("open"));
  if ($("#shade")) $("#shade").onclick = () => menu(false);
  $("#theme").onclick = () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("theme", t);
    document.dispatchEvent(new Event("theme"));
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { menu(false); if ($("#inbox")) $("#inbox").hidden = true; if ($("#chat")) $("#chat").hidden = true; }
    if (ctx.user && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); palette(); }
  });
  if (!$("#bell")) return;
  $("#find").onclick = palette;
  const inbox = $("#inbox");
  $("#bell").onclick = async () => {
    inbox.hidden = !inbox.hidden;
    $("#bell").setAttribute("aria-expanded", !inbox.hidden);
    if (inbox.hidden) return;
    inbox.innerHTML = "<p>Loading</p>";
    await run(async () => {
      const { items } = await api("/notifications");
      inbox.innerHTML = items.map((n) => `<p class="${n.read ? "" : "new"}">${n.link ? `<a href="${esc(n.link)}">${esc(n.body)}</a>` : esc(n.body)}<small>${nice(n.created_at)}</small></p>`).join("") || "<p>No alerts yet. Bookings and replies show up here.</p>";
      await api("/notifications/read", { method: "POST" });
      $("#bell b").hidden = true;
    });
  };
  document.addEventListener("click", (e) => { if (!e.target.closest("#inbox,#bell")) inbox.hidden = true; });

  document.body.insertAdjacentHTML("beforeend", `<section id="chat" hidden aria-label="Gym help"><header><b>Gym help</b><small>Answers common questions</small></header><div id="log" aria-live="polite"><p>Ask about classes, trainers, membership, food or training.</p></div>
    <form><input aria-label="Your question" placeholder="Type a question" autocomplete="off"><button class="btn small">Ask</button></form></section>`);
  $("#help").onclick = () => { const c = $("#chat"); c.hidden = !c.hidden; $("#help").setAttribute("aria-expanded", !c.hidden); if (!c.hidden) $("input", c).focus(); };
  $("#chat form").onsubmit = (e) => {
    e.preventDefault();
    const input = $("input", e.target), q = input.value.trim();
    if (!q) return;
    input.value = "";
    const a = ANSWERS.find(([re]) => re.test(q.toLowerCase()))?.[1] || "I can only answer questions about classes, trainers, membership, food, training and opening hours. For anything else, send a message from the Contact page.";
    $("#log").insertAdjacentHTML("beforeend", `<p class="q">${esc(q)}</p><p>${a}</p>`);
    $("#log").scrollTop = 1e6;
  };
}

async function palette() {
  let d = $("#palette");
  if (d?.open) return d.close();
  if (!d) {
    d = document.createElement("dialog");
    d.id = "palette";
    document.body.append(d);
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  }
  const pages = Object.entries(PAGES).filter(([k]) => k !== "signin" && k !== "receipt" && (!["coach", "desk"].includes(k) || ctx.user.role !== "member") && (k !== "admin" || ctx.user.role === "admin"))
    .map(([k, p]) => ({ label: p[1], hint: "Page", href: `${k}.html` }));
  d.innerHTML = `<input aria-label="Search" placeholder="Jump to a page, class or trainer" autocomplete="off"><div class="results"></div>`;
  d.showModal();
  let items = pages, pick = 0;
  const input = $("input", d);
  const found = () => items.filter((i) => i.label.toLowerCase().includes(input.value.toLowerCase())).slice(0, 8);
  const paint = () => { $(".results", d).innerHTML = found().map((i, n) => `<a href="${i.href}" class="${n === pick ? "on" : ""}">${esc(i.label)}<small>${i.hint}</small></a>`).join("") || "<p>Nothing matches.</p>"; };
  input.oninput = () => { pick = 0; paint(); };
  input.onkeydown = (e) => {
    const n = found().length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pick = (pick + (e.key === "ArrowDown" ? 1 : n - 1)) % (n || 1); paint(); }
    if (e.key === "Enter" && found()[pick]) location.href = found()[pick].href;
  };
  paint();
  try {
    const site = await api("/site");
    items = [...pages, ...site.classes.map((c) => ({ label: c.name, hint: "Class", href: `classes.html?class=${c.id}` })), ...site.coaches.map((c) => ({ label: c.name, hint: "Trainer", href: `trainers.html?book=${c.id}` }))];
    paint();
  } catch { /* pages are still searchable */ }
}

// Sections ease in as they reach the screen.
export function reveal(root = document) {
  if (reduced() || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.08 });
  $$("[data-reveal]:not(.in)", root).forEach((el) => { el.classList.add("rise"); io.observe(el); });
}

async function start() {
  document.documentElement.dataset.theme = localStorage.getItem("theme") === "light" ? "light" : "dark";
  const page = PAGES[ctx.page] ? ctx.page : "index", [file, , locked] = PAGES[page];
  try { const me = await api("/me"); ctx.user = me.user; setZone(me.timezone); } catch (e) { ctx.offline = e.message; }
  if (locked && !ctx.user && !ctx.offline) return location.replace(`signin.html?next=${page}.html${encodeURIComponent(location.search)}`);
  frame(page);
  wire();
  const main = $("#main");
  if (ctx.offline && locked) {
    main.innerHTML = `<div class="title"><div><h1>${PAGES[page][1]}</h1></div></div><section class="panel"><p>${esc(ctx.offline)}</p><button class="btn" onclick="location.reload()">Try again</button></section>`;
    return;
  }
  try {
    const mod = await import(`./pages/${file}.js`);
    await mod.default(main, ctx);
  } catch (e) {
    console.warn(e.message);
    main.innerHTML = `<section class="panel"><h2>This page did not load</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button></section>`;
  }
  reveal();
  if (location.hash.length > 1) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
}
start();
