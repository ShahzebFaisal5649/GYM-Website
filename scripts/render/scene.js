// The home page's gym, built from the same equipment as the live 3D views, for path tracing.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { materials, add, box, rack, RACK, bench, barbell, plate, plateSize, collar, dumbbell, kettlebell, options, SLEEVE_START } from "/js/three/equipment.js";

export const COLOURS = { red: 0x8a1a15, blue: 0x1c3f6e, green: 0x24563a, yellow: 0xb08a16, black: 0x131315 };

export async function build() {
  options.contact = false; // the path tracer casts real shadows
  await document.fonts.load("800 100px 'Big Shoulders Display'");
  const loader = new THREE.TextureLoader();
  const tex = async (name, rx, ry, colour) => {
    const t = await loader.loadAsync(`/assets/${name}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const scene = new THREE.Scene();
  const env = await new HDRLoader().loadAsync("/assets/gym.hdr");
  env.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.42;
  scene.background = new THREE.Color(0x0b0b0c);
  const m = materials();

  const floor = add(scene, new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({
    map: await tex("rubber_tiles_diff.jpg", 7, 7, true), normalMap: await tex("rubber_tiles_nor_gl.jpg", 7, 7),
    roughnessMap: await tex("rubber_tiles_rough.jpg", 7, 7), color: 0xb4b4b4, roughness: 0.92,
  }));
  floor.rotation.x = -Math.PI / 2;
  add(scene, new THREE.PlaneGeometry(14, 4.8), new THREE.MeshStandardMaterial({
    map: await tex("concrete_wall_008_diff.jpg", 4.5, 1.6, true), normalMap: await tex("concrete_wall_008_nor_gl.jpg", 4.5, 1.6),
    roughnessMap: await tex("concrete_wall_008_rough.jpg", 4.5, 1.6), color: 0x77797c,
  }), 0, 2.4, -1.75);
  box(scene, 14, 0.09, 0.008, m.red, 0, 1.78, -1.744);
  box(scene, 14, 0.1, 0.03, m.dark, 0, 0.05, -1.735);

  const HOOK = 1.3;
  rack(scene, HOOK);
  const bar = barbell(scene);
  bar.position.set(0, HOOK, RACK.barZ);
  let x = SLEEVE_START + 0.002;
  for (const [big, colour, label] of [[1, COLOURS.red, "25 KG"], [0.8, COLOURS.blue, "20 KG"], [0.4, COLOURS.green, "10 KG"]]) {
    const [, w] = plateSize(big);
    for (const side of [-1, 1]) { const p = plate(bar, { big, colour, label }); p.position.x = side * (x + w / 2); p.rotation.x = side * (big * 2.3 + 0.2); }
    x += w + 0.0015;
  }
  for (const side of [-1, 1]) collar(bar, side * (x + 0.008));

  bench(scene, 1.2, -1.2, 0.06);

  // Two-tier dumbbell rack with angled shelves, to the left of the power rack.
  const stand = new THREE.Group();
  stand.position.set(-2.0, 0, -0.35);
  stand.rotation.y = 0.45;
  for (const [y, z, from] of [[0.74, -0.14, 0.2], [0.36, 0.15, 0.65]]) {
    for (const dz of [-0.07, 0.07]) box(stand, 1.56, 0.03, 0.045, m.powder, 0, y, z + dz);
    for (let i = 0; i < 5; i++) {
      const d = dumbbell(stand, from + i * 0.11, -0.62 + i * 0.31, y + 0.015, z, Math.PI / 2);
      d.rotation.x = (i % 3 - 1) * 0.09;
    }
  }
  for (const sx of [-0.8, 0.8]) {
    box(stand, 0.05, 0.76, 0.06, m.powder, sx, 0.38, -0.18);
    box(stand, 0.05, 0.38, 0.06, m.powder, sx, 0.19, 0.2);
    box(stand, 0.07, 0.035, 0.55, m.powder, sx, 0.018, 0.01);
  }
  scene.add(stand);

  [[-1.75, 0.62, 0.9, COLOURS.yellow, 0.5], [-1.42, 0.72, 1.02, COLOURS.blue, 0.1], [-1.05, 0.7, 1.15, COLOURS.red, 0.35]]
    .forEach(([px, pz, k, c, turn]) => kettlebell(scene, k, c, px, pz, turn));
  // Studio-style lighting: a warm key, a cool rim from behind and a low fill.
  RectAreaLightUniformsLib.init();
  const area = (colour, power, w, h, pos, at) => {
    const l = new THREE.RectAreaLight(colour, power, w, h);
    l.position.set(...pos);
    l.lookAt(...at);
    scene.add(l);
  };
  area(0xfff0dd, 13, 1.6, 1.1, [2.4, 3.3, 2.6], [0, 0.9, 0]);
  area(0xbcd4ff, 16, 0.35, 1.9, [-2.9, 2.2, -0.9], [0, 1.1, 0.1]);
  area(0xffffff, 2.2, 2.4, 1.4, [-1.2, 1.6, 3.6], [0, 0.9, 0]);
  area(0xfff0dd, 7, 0.9, 0.6, [-1.6, 2.4, 1.1], [-2.0, 0.4, -0.3]);
  area(0xfff4e8, 6, 2.6, 0.4, [-0.4, 3.6, -0.7], [-0.4, 0.6, -1.75]);
  return scene;
}

// Camera stops of the story: the whole station, the loaded bar, the free weights.
export const STOPS = [
  { eye: [3.15, 1.9, 5.05], at: [-0.32, 1.1, -0.25] },
  { eye: [3.85, 1.65, 4.1], at: [-0.12, 1.1, -0.15] },
  { eye: [-1.2, 1.85, 3.65], at: [-2.12, 0.14, 0.08] },
];
export const PER_LEG = 24;
export function view(camera, i) {
  const p = i / PER_LEG, leg = Math.min(STOPS.length - 2, Math.floor(p)), k = p - leg, e = k * k * (3 - 2 * k);
  const a = STOPS[leg], b = STOPS[leg + 1], mix = (u, v) => u.map((n, j) => n + (v[j] - n) * e);
  camera.position.set(...mix(a.eye, b.eye));
  camera.lookAt(...mix(a.at, b.at));
  camera.focusDistance = camera.position.distanceTo(new THREE.Vector3(...mix(a.at, b.at)));
  camera.updateMatrixWorld();
}
export const FRAMES = PER_LEG * (STOPS.length - 1) + 1;
