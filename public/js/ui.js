// Small DOM, API and formatting helpers used by every page.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Times are always shown as the clock on the gym wall reads them, wherever the visitor is.
let zone;
export const setZone = (z) => { zone = z; };
// A plain date is shown as written; an instant is placed in the gym's time zone.
export const nice = (d) => {
  const plain = String(d).length === 10;
  return new Date(plain ? `${d}T12:00:00Z` : d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: plain ? "UTC" : zone });
};
export const clock = (d) => new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
// Photos shipped with the site (sources in public/assets/CREDITS.txt). Older ids in the database map to them.
const LOCAL = {
  "1558611848-73f7eb4001a1": "power-rack", "1593079831268-3381b0db4a77": "power-rack", "1599058917212-d750089bc07e": "ropes",
  "1544367567-0f2fcb009e0b": "yoga", "1518611012118-696072aa579a": "yoga",
};
export const photo = (id, w = 700) => (!id ? "" : LOCAL[id] ? `img/${LOCAL[id]}.jpg` : `https://images.unsplash.com/photo-${id}?w=${w}&q=78&auto=format&fit=crop`);
// A coach is shown by initials on a plate, never by a stock photo of a stranger.
export const monogram = (name) => `<span class="mono" aria-hidden="true"><b>${esc(String(name).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase())}</b></span>`;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function api(path, { method = "GET", body } = {}) {
  let res, data;
  try {
    res = await fetch(`/api${path}`, {
      method, credentials: "same-origin",
      headers: { "X-Requested-With": "flexgym", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await res.json();
  } catch {
    throw new Error("Could not reach the gym server. Check your connection and try again.");
  }
  if (!res.ok) {
    const e = new Error(data.error || "Something went wrong.");
    e.status = res.status;
    throw e;
  }
  return data;
}

export function toast(msg, bad) {
  let box = $("#toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("role", "status"); document.body.append(box); }
  const t = document.createElement("div");
  t.className = `toast${bad ? " bad" : ""}`;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), bad ? 5500 : 3200);
}

// Runs an action, reporting a failure as a toast. Returns true when it worked.
export async function run(fn, done) {
  try {
    await fn();
    if (done) toast(done);
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}

// Handles a form submit once at a time.
export function onSubmit(form, fn) {
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = e.submitter || $("button:not([type=button])", form);
    if (button?.disabled) return;
    if (button) button.disabled = true;
    await run(() => fn(Object.fromEntries(new FormData(form)), form));
    if (button) button.disabled = false;
  });
}

// Click delegation: on(el, "[data-x]", handler).
export const on = (el, sel, fn, type = "click") => el.addEventListener(type, (e) => {
  const t = e.target.closest(sel);
  if (t && el.contains(t)) fn(t, e);
});

// A modal form. submit(data) may throw; the dialog then stays open and shows why.
export function dialog(html, { submit, ok = "Save", danger } = {}) {
  let d = $("#dlg");
  if (!d) { d = document.createElement("dialog"); d.id = "dlg"; document.body.append(d); }
  d.innerHTML = `<form>${html}<p class="error" role="alert" hidden></p><div class="actions end"><button type="button" class="btn ghost" data-close>${submit ? "Cancel" : "Close"}</button>${submit ? `<button class="btn ${danger ? "danger" : ""}">${ok}</button>` : ""}</div></form>`;
  const form = $("form", d);
  $("[data-close]", d).onclick = () => d.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter;
    b.disabled = true;
    try {
      await submit(Object.fromEntries(new FormData(form)), form);
      d.close();
    } catch (err) {
      const p = $(".error", form);
      p.textContent = err.message;
      p.hidden = false;
    }
    b.disabled = false;
  };
  d.showModal();
  return d;
}

export const field = (label, name, value = "", attrs = "") => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const numField = (label, name, value, min, max, step = "any") => field(label, name, value ?? "", `type="number" min="${min}" max="${max}" step="${step}" required`);
export const select = (label, name, options, value) => `<label>${label}<select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
export const empty = (text, action = "") => `<div class="empty"><p>${text}</p>${action}</div>`;
export const rows = (list, fallback) => list.join("") || empty(fallback);
export const skeleton = (n = 3) => `<div class="skeleton" aria-label="Loading">${"<i></i>".repeat(n)}</div>`;

// Numbers marked data-count climb to their value when first shown.
export function countUp(root) {
  for (const el of $$("[data-count]", root)) {
    const to = Number(el.dataset.count);
    el.removeAttribute("data-count");
    if (reduced() || !to) { el.textContent = to.toLocaleString(); continue; }
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / 700);
      el.textContent = Math.round(to * (1 - (1 - k) ** 3)).toLocaleString();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

export const statRow = (list) => `<div class="stats">${list.map(([label, value, unit = ""]) => `<div><b>${typeof value === "number" && Number.isInteger(value) ? `<span data-count="${value}">0</span>` : value}${unit ? ` <small>${unit}</small>` : ""}</b><span>${label}</span></div>`).join("")}</div>`;

export function bars(data, { label, unit = "", max } = {}) {
  const top = Math.max(max || 0, ...data.map((d) => d.value), 1);
  return `<div class="bars" role="img" aria-label="${esc(label)}: ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}">${data.map((d, i) => `<div title="${esc(d.title || d.label)}: ${d.value.toLocaleString()}${unit}"><i style="--h:${(d.value / top) * 100}%;--i:${i}" class="${d.hot ? "hot" : ""}"></i><span>${esc(d.label)}</span></div>`).join("")}</div>`;
}

export function lineChart(points, { label, unit }) {
  if (!points.length) return empty("No entries yet. Add your first measurement below.");
  const v = points.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.2 || 1, W = innerWidth < 600 ? 360 : 640, H = 240;
  const x = (i) => 46 + (points.length === 1 ? (W - 60) / 2 : (i * (W - 66)) / (points.length - 1));
  const y = (n) => 14 + ((hi + pad - n) / (hi - lo + pad * 2)) * (H - 44);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} over time, from ${v[0]} to ${v.at(-1)} ${unit}">
    ${[0, 1, 2, 3].map((i) => { const n = lo - pad + ((hi - lo + pad * 2) * i) / 3; return `<line x1="46" x2="${W - 10}" y1="${y(n)}" y2="${y(n)}"/><text x="0" y="${y(n) + 4}">${n.toFixed(hi - lo < 4 ? 1 : 0)}</text>`; }).join("")}
    <polyline pathLength="1" points="${v.map((n, i) => `${x(i)},${y(n)}`).join(" ")}"/>${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="4"><title>${p.label}: ${p.value} ${unit}</title></circle>`).join("")}
    <text x="46" y="${H - 6}">${points[0].label}</text>${points.length > 1 ? `<text x="${W - 10}" y="${H - 6}" text-anchor="end">${points.at(-1).label}</text>` : ""}</svg>`;
}

export function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
