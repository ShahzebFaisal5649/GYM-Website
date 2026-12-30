// One renderer per scene: sized to its box, lit from a real gym HDRI, drawn only when something
// changes and never while off screen. Units are metres.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { reduced } from "../ui.js";

export { THREE };

const asset = (name) => new URL(`../../assets/${name}`, import.meta.url).href;
let hdr;
const loadHdr = () => (hdr ??= new HDRLoader().loadAsync(asset("gym.hdr")));

export function stage(el, { fov = 30, label = "", env = 0.7, staticShadows = false, frame } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = !staticShadows;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 2, 0.05, 60);
  const canvas = renderer.domElement;
  if (label) { canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", label); } else canvas.setAttribute("aria-hidden", "true");
  el.append(canvas);
  const s = { renderer, scene, camera, canvas, still: reduced(), dirty: true, asset };
  s.redraw = () => { s.dirty = true; renderer.shadowMap.needsUpdate = true; };

  loadHdr().then((map) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(map).texture;
    scene.environmentIntensity = env;
    pmrem.dispose();
    s.redraw();
    el.dataset.ready = "1";
  }).catch(() => { scene.add(new THREE.HemisphereLight(0xdfe4ea, 0x1a1a1a, 1.6)); s.redraw(); });

  const manager = new THREE.TextureLoader();
  // A repeating texture from assets/. Colour maps are sRGB, the rest are data.
  s.texture = (name, repeat = 1, colour = false) => {
    const t = manager.load(asset(name), () => s.redraw());
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...[].concat(repeat, repeat).slice(0, 2));
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  let visible = true, last = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible || document.hidden) return;
    // frame() returns true while something is moving.
    const moving = frame?.(dt, now / 1000, s);
    if (moving || s.dirty) { renderer.render(scene, camera); s.dirty = false; }
  };
  new ResizeObserver(() => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    s.dirty = true;
  }).observe(el);
  new IntersectionObserver(([x]) => { visible = x.isIntersecting; s.dirty = true; }).observe(el);
  requestAnimationFrame(tick);
  return s;
}

// A key light that casts the scene's shadows.
export function sun(scene, [x, y, z], intensity = 2, span = 3, colour = 0xfff1e2) {
  const light = new THREE.DirectionalLight(colour, intensity);
  light.position.set(x, y, z);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.5, far: 20 });
  light.shadow.bias = -0.0003;
  light.shadow.normalBias = 0.02;
  light.shadow.radius = 4;
  scene.add(light);
  return light;
}

// Drag or arrow keys to turn something.
export function orbit(s, { yaw, pitch, minPitch, maxPitch }) {
  const o = { yaw, pitch, drag: null };
  const { canvas } = s;
  canvas.tabIndex = 0;
  canvas.style.touchAction = "pan-y";
  canvas.style.cursor = "grab";
  const turn = (dx, dy) => { o.yaw += dx; o.pitch = Math.max(minPitch, Math.min(maxPitch, o.pitch + dy)); s.dirty = true; };
  canvas.addEventListener("pointerdown", (e) => { o.drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointerup", () => { o.drag = null; });
  canvas.addEventListener("pointercancel", () => { o.drag = null; });
  canvas.addEventListener("pointermove", (e) => {
    if (!o.drag) return;
    turn((e.clientX - o.drag[0]) * 0.008, (e.clientY - o.drag[1]) * 0.004);
    o.drag = [e.clientX, e.clientY];
  });
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-0.18, 0], ArrowRight: [0.18, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
    if (!k) return;
    e.preventDefault();
    turn(...k);
  });
  return o;
}
