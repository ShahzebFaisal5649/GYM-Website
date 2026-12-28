// One renderer per scene: sized to its box, lit from a studio environment, paused off screen.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { reduced } from "../ui.js";

export { THREE };

export function stage(el, { fov = 30, shadows = true, label = "", frame } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 2, 0.1, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const canvas = renderer.domElement;
  if (label) { canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", label); } else canvas.setAttribute("aria-hidden", "true");
  el.append(canvas);
  const s = { renderer, scene, camera, canvas, still: reduced(), dirty: true };
  let visible = true, last = performance.now(), id = 0;
  const tick = (now) => {
    id = requestAnimationFrame(tick);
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
  id = requestAnimationFrame(tick);
  s.stop = () => cancelAnimationFrame(id);
  return s;
}

export const mat = (color, roughness = 0.5, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};
export const box = (parent, w, h, d, material, x, y, z) => add(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
// A cylinder lying along the x axis.
export const rod = (parent, r, len, material, x = 0, y = 0, z = 0) => {
  const m = add(parent, new THREE.CylinderGeometry(r, r, len, 40), material, x, y, z);
  m.rotation.z = Math.PI / 2;
  return m;
};
// A moulded plate with a recessed face, turned around the x axis.
export function plate(parent, radius, width, material, x, y = 0, z = 0) {
  const r = radius, t = width;
  const shape = [[0.16, -t / 2], [r - 0.06, -t / 2], [r, -t / 2 + 0.05], [r, t / 2 - 0.05], [r - 0.06, t / 2], [r * 0.74, t / 2], [r * 0.68, t * 0.24], [0.36, t * 0.24], [0.3, t / 2], [0.16, t / 2], [0.16, -t / 2]].map((p) => new THREE.Vector2(...p));
  const m = add(parent, new THREE.LatheGeometry(shape, 56), material, x, y, z);
  m.rotation.z = Math.PI / 2;
  m.material.side = THREE.DoubleSide;
  return m;
}
export const plateSize = (big) => [0.42 + 0.95 * Math.sqrt(big), 0.09 + 0.2 * Math.sqrt(big)];

// A bare Olympic bar with knurling and sleeves.
export function barbell(parent) {
  const g = new THREE.Group();
  const steel = mat(0xc4c7cb, 0.28, 0.85), knurl = mat(0x85888d, 0.7, 0.7);
  rod(g, 0.09, 6.4, steel);
  for (const x of [-1.5, 0, 1.5]) rod(g, 0.095, x ? 1.1 : 0.45, knurl, x);
  for (const s of [-1, 1]) { rod(g, 0.22, 0.14, steel, s * 3.2); rod(g, 0.15, 2.3, steel, s * 4.4); }
  parent.add(g);
  return g;
}
