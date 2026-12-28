// Class session rows and trainer booking, shared by several pages.
import { api, esc, nice, clock, dialog, toast, on, run, select } from "./ui.js";

export function sessionRow(s) {
  const b = s.booking;
  const state = s.cancelled ? esc(s.cancelled) : b?.status === "booked" ? "You are booked" : b ? "On the waitlist" : s.spots ? `${s.spots} of ${s.capacity} places` : `Full${s.waiting ? `, ${s.waiting} waiting` : ""}`;
  const action = s.cancelled ? "" : b
    ? `<button class="btn ghost small" data-cancel="${b.id}">${b.status === "waitlist" ? "Leave waitlist" : "Cancel"}</button>`
    : `<button class="btn small ${s.spots ? "" : "ghost"}" data-book="${s.slot}" data-day="${s.day}">${s.spots ? "Book" : "Join waitlist"}</button>`;
  return `<div class="item session ${s.cancelled ? "off" : ""}"><time><b>${clock(s.starts_at)}</b><small>${nice(s.day)}</small></time>
    <div><b>${esc(s.name)}</b><small>${s.mins} min with ${esc(s.coach)}</small></div>
    <span class="${b?.status === "booked" ? "good" : "muted"}">${state}</span>${action}</div>`;
}

export const bookingRow = (b) => `<div class="item"><div><b>${esc(b.name)}</b><small>${nice(b.starts_at)} at ${clock(b.starts_at)}${b.status === "waitlist" ? ", waitlist" : ""}</small></div>
  <button class="btn ghost small" data-${b.type === "pt" ? "cancel-pt" : "cancel"}="${b.id}">Cancel</button></div>`;

// Book, cancel and waitlist buttons inside el. refresh() repaints afterwards.
export function bookingActions(el, ctx, refresh) {
  on(el, "[data-book]", async (t) => {
    if (!ctx.user) return (location.href = `signin.html?next=${ctx.page}.html`);
    t.disabled = true;
    await run(async () => {
      const r = await api("/bookings", { method: "POST", body: { slot: Number(t.dataset.book), day: t.dataset.day } });
      toast(r.status === "booked" ? "Booked. See you there." : "You are on the waitlist. We will alert you if a place opens.");
    });
    await refresh();
  });
  for (const [sel, path, key] of [["[data-cancel]", "/bookings/", "cancel"], ["[data-cancel-pt]", "/pt/", "cancelPt"]]) {
    on(el, sel, async (t) => {
      t.disabled = true;
      await run(() => api(path + t.dataset[key], { method: "DELETE" }), "Booking cancelled");
      await refresh();
    });
  }
}

export async function bookTrainer(coach, ctx, refresh) {
  if (!ctx.user) return (location.href = `signin.html?next=trainers.html%3Fbook%3D${coach.id}`);
  await run(async () => {
    const { slots } = await api(`/coaches/${coach.id}/slots`);
    if (!slots.length) return toast(`${coach.name} has no free times this week.`, true);
    dialog(`<h2>Session with ${esc(coach.name)}</h2><p class="muted">One hour. Free to cancel up to 2 hours before.</p>
      ${select("Time", "at", slots.map((s) => [s, `${nice(s)} at ${clock(s)}`]))}<label>Notes (optional)<textarea name="notes" rows="2" maxlength="200" placeholder="Goals or injuries to know about"></textarea></label>`,
      { ok: "Book session", submit: async (d) => { await api("/pt", { method: "POST", body: { coach: coach.id, ...d } }); toast("Session booked"); await refresh(); } });
  });
}
