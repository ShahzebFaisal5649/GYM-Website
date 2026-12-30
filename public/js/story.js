// The home page story: photographs path traced from the gym's 3D models (scripts/render), played
// like a camera move as the page scrolls. progress() runs from 0 to 1. Needs no WebGL.
import { reduced } from "./ui.js";

const FRAMES = 49, STOPS = 3;
const src = (i) => `img/story/${String(i).padStart(2, "0")}.webp`;

export function mount(el, progress) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "A power rack with a loaded barbell, a dumbbell rack and kettlebells");
  el.append(canvas);
  const ctx = canvas.getContext("2d"), frames = [], still = reduced() || !!navigator.connection?.saveData;
  let shown = progress() * (FRAMES - 1), drawn = -1, visible = true, raf = 0, last = performance.now();

  const load = (i) => {
    if (frames[i]) return;
    const img = (frames[i] = new Image());
    img.decoding = "async";
    img.onload = () => { img.ready = true; drawn = -1; wake(); };
    img.src = src(i);
  };
  // The nearest frame already downloaded, so a fast scroll on a slow line never shows a gap.
  const near = (i) => {
    for (let d = 0; d < FRAMES; d++) for (const j of [i - d, i + d]) if (frames[j]?.ready) return frames[j];
  };
  const paint = (img, alpha) => {
    const k = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  };
  const draw = () => {
    const low = Math.floor(shown), a = near(low);
    if (!a) return;
    paint(a, 1);
    const b = frames[low + 1];
    if (b?.ready && shown > low) paint(b, shown - low);
    el.dataset.ready = "1";
    drawn = shown;
  };
  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Rest on a whole frame: the blend between two frames is only seen while moving.
    let target = Math.round(progress() * (FRAMES - 1));
    if (still) target = Math.round(progress() * (STOPS - 1)) * ((FRAMES - 1) / (STOPS - 1));
    shown = still || Math.abs(target - shown) < 0.02 ? target : shown + (target - shown) * (1 - Math.exp(-dt * 9));
    if (shown !== drawn) draw();
    if (shown !== target && visible) wake();
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(el.clientWidth * ratio);
    canvas.height = Math.round(el.clientHeight * ratio);
    drawn = -1;
    wake();
  }).observe(el);
  new IntersectionObserver(([x]) => { visible = x.isIntersecting; if (visible) wake(); }).observe(el);
  addEventListener("scroll", () => { if (visible) wake(); }, { passive: true });

  // The first view and the two other stops, then every fourth frame, then the rest.
  const stops = [0, 24, 48];
  stops.forEach(load);
  const rest = () => [4, 2, 1].forEach((step) => { for (let i = 0; i < FRAMES; i += step) load(i); });
  if (!still) frames[0].addEventListener("load", rest, { once: true });
}
