// Gym equipment modelled to real dimensions (metres): Olympic bar, competition bumper plates,
// hex dumbbells, kettlebells, a power rack and a flat bench, with soft contact shadows.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const V2 = (p) => new THREE.Vector2(...p);
const cache = new Map();
const once = (key, make) => cache.get(key) || cache.set(key, make()).get(key);

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (parent, w, h, d, material, x, y, z, round = 0.006) =>
  add(parent, once(`b${w},${h},${d},${round}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2, h / 2, d / 2))), material, x, y, z);
// A cylinder lying along the x axis.
export const rod = (parent, r, len, material, x = 0, y = 0, z = 0) => {
  const m = add(parent, once(`r${r},${len}`, () => new THREE.CylinderGeometry(r, r, len, 40)), material, x, y, z);
  m.rotation.z = Math.PI / 2;
  return m;
};
// A profile of [radius, height] points spun around the y axis.
const lathe = (key, points, segments = 64) => once(key, () => new THREE.LatheGeometry(points.map(V2), segments));

const canvas = (size, draw) => {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  return c;
};
const noiseMap = (repeat) => once(`noise${repeat}`, () => {
  const t = new THREE.CanvasTexture(canvas(256, (x, n) => {
    const d = x.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + Math.random() * 135; d.data.set([v, v, v, 255], i); }
    x.putImageData(d, 0, 0);
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
});
// Diamond knurling as a normal map.
const knurl = () => once("knurl", () => {
  const t = new THREE.CanvasTexture(canvas(128, (x, n) => {
    const height = (u, v) => Math.min(Math.abs(((u + v) % 16 + 16) % 16 - 8), Math.abs(((u - v) % 16 + 16) % 16 - 8)) / 8;
    const d = x.createImageData(n, n);
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const nx = (height(u - 1, v) - height(u + 1, v)) * 2.2, ny = (height(u, v + 1) - height(u, v - 1)) * 2.2, len = Math.hypot(nx, ny, 1);
      d.data.set([(nx / len) * 127 + 128, (ny / len) * 127 + 128, (1 / len) * 127 + 128, 255], (v * n + u) * 4);
    }
    x.putImageData(d, 0, 0);
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 6);
  return t;
});

// Fine wear: faint scuffs and speckle multiplied over a colour (value is the base brightness).
const wear = (key, base, scratches, spread) => once(`wear${key}`, () => {
  const t = new THREE.CanvasTexture(canvas(1024, (x, n) => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    x.fillStyle = `rgb(${base},${base},${base})`;
    x.fillRect(0, 0, n, n);
    for (let i = 0; i < 26000; i++) { const v = base + (rnd() - 0.5) * spread; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2); }
    // Arcs in the lathe's own coordinates read as turning scuffs on the face.
    for (let i = 0; i < scratches; i++) {
      const v = base + (rnd() - 0.35) * spread * 2.2;
      x.strokeStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.5})`;
      x.lineWidth = 0.5 + rnd() * 1.6;
      const px = rnd() * n, py = rnd() * n;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 220, py + (rnd() - 0.5) * 14); x.stroke();
    }
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
});

const std = (o) => new THREE.MeshStandardMaterial(o);
export const materials = () => once("materials", () => ({
  chrome: std({ color: 0xc9ccd0, metalness: 1, roughness: 0.34, roughnessMap: wear("chrome", 215, 500, 70) }),
  steel: std({ color: 0x9fa2a6, metalness: 1, roughness: 0.55, roughnessMap: wear("steel", 200, 700, 90) }),
  knurl: std({ color: 0x8f9297, metalness: 1, roughness: 0.48, normalMap: knurl(), normalScale: new THREE.Vector2(1.4, 1.4) }),
  iron: std({ color: 0x19191b, metalness: 0.55, roughness: 0.68, roughnessMap: wear("iron", 225, 250, 60), bumpMap: noiseMap([3, 3]), bumpScale: 0.4 }),
  powder: std({ color: 0x161719, metalness: 0.35, roughness: 0.62, roughnessMap: wear("powder", 225, 350, 50), bumpMap: noiseMap([6, 6]), bumpScale: 0.3 }),
  red: std({ color: 0x7c120e, metalness: 0.3, roughness: 0.52, roughnessMap: wear("red", 225, 400, 60), bumpMap: noiseMap([6, 6]), bumpScale: 0.2 }),
  vinyl: std({ color: 0x0f1012, metalness: 0, roughness: 0.6, bumpMap: noiseMap([8, 8]), bumpScale: 0.7 }),
  liner: std({ color: 0x8b8c88, metalness: 0, roughness: 0.55, roughnessMap: wear("liner", 215, 600, 70) }),
  dark: std({ color: 0x050506, metalness: 0.3, roughness: 0.8 }),
}));
// Moulded rubber: matte, lightly grained and scuffed.
const rubber = (colour) => once(`rubber${colour}`, () => std({ color: colour, metalness: 0, roughness: 0.66, map: wear("tone", 244, 180, 34), roughnessMap: wear("rough", 222, 900, 80), bumpMap: noiseMap([14, 3]), bumpScale: 0.5 }));

// A soft dark patch under an object, so it sits on the floor instead of floating.
export const options = { contact: true };
export function contact(parent, w, d, x, z, strength = 0.65, y = 0.002) {
  if (!options.contact) return { material: {} };
  const map = once("contact", () => new THREE.CanvasTexture(canvas(128, (c, n) => {
    c.shadowColor = "#000"; c.shadowBlur = 26; c.shadowOffsetX = n;
    c.fillRect(-n + 28, 28, n - 56, n - 56);
  })));
  const m = new THREE.Mesh(once("plane", () => new THREE.PlaneGeometry(1, 1)), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: strength, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const lettering = (top, bottom, ink) => once(`text${top}${bottom}${ink}`, () => {
  const t = new THREE.CanvasTexture(canvas(1024, (x, n) => {
    x.translate(n / 2, n / 2);
    x.fillStyle = ink;
    x.textAlign = "center";
    x.textBaseline = "middle";
    const around = (text, radius, size, flip) => {
      x.font = `800 ${size}px 'Big Shoulders Display', 'Arial Narrow', sans-serif`;
      const widths = [...text].map((ch) => x.measureText(ch).width + size * 0.08), total = widths.reduce((a, b) => a + b, 0);
      let a = -total / 2 / radius;
      [...text].forEach((ch, i) => {
        const mid = a + widths[i] / 2 / radius;
        x.save();
        x.rotate(flip ? -mid : mid);
        x.translate(0, flip ? radius : -radius);
        x.fillText(ch, 0, 0);
        x.restore();
        a += widths[i] / radius;
      });
    };
    around(top, n * 0.355, 118, false);
    around(bottom, n * 0.355, 128, true);
  }));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
});

// [radius, width] of a plate by its share of the heaviest one in the set. As on a real competition set,
// every bumper of 10 kg or more is 450 mm across, so a loaded bar rests level on the floor.
export const plateSize = (big) => big >= 0.3 ? [0.225, 0.024 + 0.042 * big] : [0.085 + 0.36 * big, 0.018 + 0.05 * big];

// A competition bumper plate (or a small change plate), axis along x, centred on the origin.
export function plate(parent, { big, colour, label }) {
  const [r, t] = plateSize(big), h = t / 2, small = r < 0.2, m = materials();
  const g = new THREE.Group(), spin = new THREE.Group();
  spin.rotation.z = -Math.PI / 2;
  g.add(spin);
  const bore = 0.0255, hub = Math.min(r * 0.42, 0.088), dish = Math.min(0.0065, t * 0.16), c = Math.min(0.006, t * 0.2);
  // One half of the face profile from the hub outwards: dish, raised ring, dish, rim lip.
  const face = [[hub, dish], [hub + 0.004, dish * 0.2], [hub + 0.012, 0], [r * 0.47, 0], [r * 0.485, dish * 0.55], [r * 0.5, dish], [r * 0.855, dish], [r * 0.87, dish * 0.55], [r * 0.885, 0], [r - c - 0.004, 0]];
  const round = [0, 1, 2, 3].map((i) => { const a = (i / 3) * Math.PI / 2; return [r - c + Math.sin(a) * c, c - Math.cos(a) * c]; });
  const profile = [[bore, -h + dish], ...face.map(([x, d]) => [x, -h + d]), ...round.map(([x, d]) => [x, -h + d]),
    ...round.slice().reverse().map(([x, d]) => [x, h - d]), ...face.slice().reverse().map(([x, d]) => [x, h - d]), [bore, h - dish], [bore, -h + dish]];
  add(spin, lathe(`p${r},${t}`, profile, 128), rubber(colour));
  // Machined steel hub with a lip, a turned groove and a chamfered bore.
  const f = h - dish;
  const steelHalf = [[bore, f + 0.004], [bore + 0.003, f + 0.006], [bore + 0.013, f + 0.006], [bore + 0.016, f + 0.001], [hub * 0.66, f + 0.001], [hub * 0.69, f - 0.001], [hub * 0.72, f + 0.001], [hub - 0.012, f + 0.001], [hub - 0.009, f + 0.005], [hub - 0.003, f + 0.005], [hub, f]];
  add(spin, lathe(`h${hub},${t}`, [...steelHalf.map(([x, y]) => [x, -y]), ...steelHalf.slice().reverse()], 96), m.steel);
  if (label && !small) {
    const ink = new THREE.Color(colour).getHSL({}).l > 0.5 ? "#141414" : "#e9e6de";
    const print = once(`print${label}${ink}`, () => std({ map: lettering("FLEX GYM", label, ink), transparent: true, roughness: 0.55, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    for (const side of [-1, 1]) {
      const d = new THREE.Mesh(once(`ring${r}`, () => new THREE.RingGeometry(r * 0.5, r * 0.855, 96)), print);
      // RingGeometry maps the square texture across its outer diameter.
      d.position.x = side * (h - dish + 0.0007);
      d.rotation.y = side * Math.PI / 2;
      g.add(d);
    }
  }
  parent.add(g);
  return g;
}

// Spring collar with its two grip handles.
export function collar(parent, x) {
  const m = materials(), g = new THREE.Group();
  const ring = add(g, once("collar", () => new THREE.TorusGeometry(0.031, 0.006, 12, 40, Math.PI * 1.85)), m.chrome);
  ring.rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) { const grip = box(g, 0.012, 0.055, 0.012, m.iron, 0, 0.052, s * 0.012); grip.rotation.x = s * 0.25; }
  g.position.x = x;
  parent.add(g);
  return g;
}

export const SLEEVE_START = 0.69;
// A 2.2 m, 20 kg bar: knurled shaft, collars and rotating sleeves.
export function barbell(parent) {
  const m = materials(), g = new THREE.Group();
  rod(g, 0.0145, 1.31, m.chrome);
  for (const [x, len] of [[0, 0.12], [-0.36, 0.42], [0.36, 0.42]]) rod(g, 0.0149, len, m.knurl, x);
  for (const s of [-1, 1]) {
    rod(g, 0.038, 0.03, m.steel, s * 0.67);
    rod(g, 0.032, 0.008, m.chrome, s * 0.689);
    rod(g, 0.0248, 0.405, m.chrome, s * 0.895);
    rod(g, 0.027, 0.012, m.steel, s * 1.1);
    rod(g, 0.011, 0.014, m.dark, s * 1.1);
  }
  parent.add(g);
  return g;
}

// Hex dumbbell, handle along x.
export function dumbbell(parent, size, x, y, z, turn = 0) {
  const m = materials(), g = new THREE.Group(), r = 0.05 + size * 0.04, w = 0.045 + size * 0.06;
  const head = once(`hex${r},${w}`, () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: w - 0.016, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.008, bevelOffset: -0.007, bevelSegments: 3 });
    geo.center();
    geo.rotateY(Math.PI / 2);
    return geo;
  });
  const grip = add(g, lathe("dbgrip", [[0.0001, -0.085], [0.02, -0.085], [0.02, -0.062], [0.0155, -0.05], [0.0175, 0], [0.0155, 0.05], [0.02, 0.062], [0.02, 0.085], [0.0001, 0.085]], 32), m.knurl);
  grip.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    add(g, head, rubber(0x141416), s * (0.078 + w / 2));
    rod(g, r * 0.42, 0.004, m.chrome, s * (0.078 + w + 0.0015));
  }
  g.position.set(x, y + r * 0.866, z);
  g.rotation.y = turn;
  parent.add(g);
  return g;
}

// Cast iron kettlebell with a flat base and a colour band on the handle.
export function kettlebell(parent, scale, colour, x, z, turn = 0) {
  const m = materials(), g = new THREE.Group();
  add(g, lathe("kbody", [[0.0001, 0], [0.066, 0], [0.078, 0.008], [0.104, 0.05], [0.112, 0.095], [0.104, 0.14], [0.08, 0.175], [0.045, 0.196], [0.0001, 0.2]], 48), m.iron);
  const curve = new THREE.CatmullRomCurve3([[-0.062, 0.165, 0], [-0.075, 0.232, 0], [-0.045, 0.27, 0], [0, 0.278, 0], [0.045, 0.27, 0], [0.075, 0.232, 0], [0.062, 0.165, 0]].map((p) => new THREE.Vector3(...p)));
  add(g, once("khandle", () => new THREE.TubeGeometry(curve, 64, 0.0175, 20)), m.iron);
  for (const s of [-1, 1]) {
    const band = add(g, once("kband", () => new THREE.CylinderGeometry(0.0182, 0.0182, 0.024, 24)), rubber(colour), s * 0.071, 0.215, 0);
    band.rotation.z = s * 0.2;
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  g.rotation.y = turn;
  parent.add(g);
  contact(parent, 0.3 * scale, 0.26 * scale, x, z, 0.8);
  return g;
}

// Power rack: four uprights with hole spacing, J-hooks holding the bar inside the cage, safety arms
// between the uprights and a pull-up bar. Returns the z position of a racked bar.
export const RACK = { x: 0.575, front: 0.33, back: -0.57, barZ: 0.33 - 0.0375 - 0.052 };
export function rack(parent, hookY = 1.32) {
  const m = materials(), g = new THREE.Group(), { x: X, front, back, barZ } = RACK, depth = front - back, mid = (front + back) / 2;
  const hole = once("hole", () => new THREE.CircleGeometry(0.0095, 16)), bolt = once("bolt", () => new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6));
  for (const x of [-X, X]) {
    for (const z of [front, back]) {
      box(g, 0.075, 2.3, 0.075, m.powder, x, 1.165, z);
      for (let i = 0; i < 28; i++) {
        add(g, hole, m.dark, x, 0.3 + i * 0.07, z + 0.0378).castShadow = false;
        const s = add(g, hole, m.dark, x + Math.sign(x) * 0.0378, 0.3 + i * 0.07, z);
        s.rotation.y = Math.sign(x) * Math.PI / 2;
      }
      box(g, 0.13, 0.012, 0.13, m.powder, x, 0.006, z);
      for (const bx of [-0.045, 0.045]) for (const bz of [-0.045, 0.045]) add(g, bolt, m.steel, x + bx, 0.018, z + bz);
    }
    box(g, 0.075, 0.075, depth - 0.075, m.powder, x, 2.277, mid);
    box(g, 0.075, 0.05, depth - 0.075, m.powder, x, 0.09, mid);
    // J-hook: saddle plate on the inner face, a lined cradle under the bar and a lip to stop it rolling off.
    const saddle = front - 0.0375 - 0.009;
    box(g, 0.082, 0.19, 0.018, m.red, x, hookY - 0.02, saddle);
    box(g, 0.064, 0.02, 0.078, m.red, x, hookY - 0.0345, barZ - 0.002);
    box(g, 0.058, 0.01, 0.07, m.liner, x, hookY - 0.0196, barZ - 0.002, 0.003);
    box(g, 0.064, 0.058, 0.014, m.red, x, hookY - 0.017, barZ - 0.047);
    // Safety arm spanning the two uprights.
    box(g, 0.05, 0.065, depth - 0.075, m.red, x, 0.72, mid);
    box(g, 0.054, 0.01, depth - 0.11, m.liner, x, 0.757, mid, 0.003);
    for (const z of [front, back]) add(g, bolt, m.chrome, x + Math.sign(x) * 0.043, 0.72, z).rotation.z = Math.PI / 2;
  }
  box(g, 1.225, 0.11, 0.075, m.powder, 0, 2.26, front);
  box(g, 1.225, 0.075, 0.075, m.powder, 0, 2.277, back);
  box(g, 1.075, 0.075, 0.075, m.powder, 0, 0.09, back);
  rod(g, 0.016, 1.075, m.knurl, 0, 2.12, front);
  const sign = canvas(512, (c) => { c.fillStyle = "#e9e6de"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 150px 'Big Shoulders Display', 'Arial Narrow', sans-serif"; c.fillText("FLEX GYM", 256, 256, 500); });
  const tex = new THREE.CanvasTexture(sign);
  tex.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), std({ map: tex, transparent: true, roughness: 0.6 }));
  badge.position.set(0, 2.26, front + 0.0385);
  g.add(badge);
  parent.add(g);
  for (const x of [-X, X]) for (const z of [front, back]) contact(parent, 0.3, 0.3, x, z, 0.85);
  return g;
}

export function bench(parent, x, z, turn = 0) {
  const m = materials(), g = new THREE.Group();
  box(g, 0.3, 0.075, 1.2, m.vinyl, 0, 0.425, 0, 0.03);
  box(g, 0.2, 0.02, 1.1, m.powder, 0, 0.375, 0);
  box(g, 0.07, 0.05, 1.05, m.powder, 0, 0.34, 0);
  for (const s of [-1, 1]) {
    box(g, 0.07, 0.3, 0.07, m.powder, 0, 0.19, s * 0.45);
    box(g, 0.46, 0.055, 0.08, m.powder, 0, 0.035, s * 0.47);
    for (const e of [-1, 1]) box(g, 0.05, 0.065, 0.09, m.dark, e * 0.23, 0.033, s * 0.47);
  }
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  parent.add(g);
  contact(parent, 0.55, 1.35, x, z, 0.6);
  return g;
}

// A rubber floor, a round concrete wall with the gym's red stripe and a cool light from behind,
// so a live 3D view has a room around it from every angle.
export function room(s) {
  const scene = s.scene;
  const floor = add(scene, new THREE.CircleGeometry(5.6, 72), new THREE.MeshStandardMaterial({
    map: s.texture("rubber_tiles_diff.jpg", 5.6, true), normalMap: s.texture("rubber_tiles_nor_gl.jpg", 5.6),
    roughnessMap: s.texture("rubber_tiles_rough.jpg", 5.6), color: 0x9c9c9c, roughness: 0.95,
  }));
  floor.rotation.x = -Math.PI / 2;
  const wall = add(scene, new THREE.CylinderGeometry(5.6, 5.6, 3, 72, 1, true), new THREE.MeshStandardMaterial({
    map: s.texture("concrete_wall_008_diff.jpg", [16, 1.4], true), normalMap: s.texture("concrete_wall_008_nor_gl.jpg", [16, 1.4]),
    color: 0x8d8f91, roughness: 0.95, side: THREE.BackSide,
  }), 0, 1.5, 0);
  const stripe = add(scene, new THREE.CylinderGeometry(5.59, 5.59, 0.05, 72, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a1a15, roughness: 0.6, side: THREE.BackSide }), 0, 0.44, 0);
  floor.castShadow = wall.castShadow = wall.receiveShadow = stripe.castShadow = stripe.receiveShadow = false;
  const rim = new THREE.DirectionalLight(0xb9d0f5, 1.6);
  rim.position.set(-2.5, 1.4, -1.6);
  scene.add(rim);
}
