import { $, api, field, numField, select, onSubmit, toast, dialog, download, nice } from "../ui.js";
import { GOALS } from "../rules.js";

export default async function account(main, ctx) {
  const u = ctx.user;
  main.innerHTML = `<div class="title"><div><h1>Account settings</h1><p>${u.plan} plan, ${u.role}. Member since ${nice(u.created_at)}.</p></div><button class="btn ghost" id="out">Sign out</button></div>
    ${u.can_claim ? `<section class="panel claim"><h2>Set up as administrator</h2><p>This gym has no administrator. Enter the setup code from the server settings to manage it.</p><form id="claim" class="loadform">${field("Setup code", "code", "", 'type="password" autocomplete="off"')}<button class="btn">Become administrator</button></form></section>` : ""}
    <div class="two">
      <section class="panel"><h2>Your profile</h2><form id="profile">${field("Name", "name", u.name, 'maxlength="40"')}<p class="muted">Email: ${u.email.replace(/[<>&]/g, "")}</p>
        <div class="pair">${numField("Age", "age", u.age, 13, 100, 1)}${numField("Height (in)", "height", u.height, 36, 96)}</div><div class="pair">${numField("Weight (lb)", "weight", u.weight, 50, 600)}${field("Phone (optional)", "phone", u.phone, 'maxlength="30"')}</div>
        ${select("Main goal", "goal", Object.entries(GOALS), u.goal)}<button class="btn">Save profile</button></form></section>
      <div><section class="panel"><h2>Password</h2><form id="pass">${field("Current password", "current", "", 'type="password" autocomplete="current-password"')}${field("New password", "next", "", 'type="password" autocomplete="new-password"')}<button class="btn">Change password</button></form></section>
        <section class="panel"><h2>Your data</h2><p class="muted">Download everything stored about you, or remove your account and its records.</p><div class="actions"><button class="btn ghost" id="export">Download my data</button><button class="btn ghost danger" id="delete">Delete account</button></div></section></div>
    </div>`;
  onSubmit($("#profile"), async (d) => { await api("/profile", { method: "PATCH", body: d }); toast("Profile saved"); setTimeout(() => location.reload(), 700); });
  onSubmit($("#pass"), async (d, form) => { await api("/password", { method: "POST", body: d }); form.reset(); toast("Password changed. Other devices were signed out."); });
  onSubmit($("#claim"), async (d) => { await api("/claim-admin", { method: "POST", body: d }); location.href = "admin.html"; });
  $("#out").onclick = async () => { await api("/signout", { method: "POST" }).catch(() => {}); location.href = "index.html"; };
  $("#export").onclick = async () => download("flex-gym-data.json", JSON.stringify(await api("/export"), null, 2), "application/json");
  $("#delete").onclick = () => dialog(`<h2>Delete your account?</h2><p>Bookings, logs and posts are removed. This cannot be undone.</p>${field("Your password", "password", "", 'type="password" required')}`,
    { ok: "Delete account", danger: true, submit: async (d) => { await api("/delete-account", { method: "POST", body: d }); location.href = "index.html"; } });
}
