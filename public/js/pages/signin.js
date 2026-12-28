import { $, api, field, onSubmit, on, select } from "../ui.js";
import { PLANS } from "../rules.js";

export default async function signin(main, ctx) {
  const q = new URLSearchParams(location.search);
  // Only ever return to a page of this site.
  const asked = q.get("next") || "";
  const next = /^[a-z-]+\.html(\?[\w=&-]*)?$/.test(asked) ? asked : "dashboard.html";
  if (ctx.user) return location.replace(next);
  let joining = q.get("mode") === "join";
  main.innerHTML = `<div class="auth"><div class="art"><h2>Show up.<br>Write it down.<br>Add a little.</h2><p>Your bookings, lifts and food log in one place.</p></div><section class="box"></section></div>`;
  const box = $(".box", main);
  const paint = () => {
    box.innerHTML = `<div class="tabs" role="tablist"><button role="tab" aria-selected="${!joining}" data-mode="in">Sign in</button><button role="tab" aria-selected="${joining}" data-mode="join">Create account</button></div>
      <h1>${joining ? "Join FLEX GYM" : "Welcome back"}</h1>
      <form novalidate>${joining ? field("Your name", "name", "", 'autocomplete="name" maxlength="40"') : ""}${field("Email", "email", "", 'type="email" autocomplete="email"')}
      ${field("Password", "password", "", `type="password" autocomplete="${joining ? "new-password" : "current-password"}"`)}
      ${joining ? select("Plan (pay at the desk, change any time)", "plan", Object.entries(PLANS).map(([n, p]) => [n, `${n}, $${p.month} a month`]), q.get("plan") || "Basic") : ""}
      <button class="btn wide">${joining ? "Create account" : "Sign in"}</button></form>
      ${joining ? '<p class="muted">At least 8 characters for the password.</p>' : '<p class="muted">Forgot your password? Ask at the front desk for a temporary one.</p>'}`;
    onSubmit($("form", box), async (d) => {
      await api(joining ? "/signup" : "/signin", { method: "POST", body: d });
      location.href = next;
    });
  };
  on(box, "[data-mode]", (t) => { joining = t.dataset.mode === "join"; paint(); });
  paint();
}
