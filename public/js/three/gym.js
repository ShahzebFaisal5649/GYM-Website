// The landing page scene: a power rack with a loaded bar, a bench, a dumbbell rack and kettlebells.
// progress() is how far the visitor has scrolled through the story, 0 to 1.
import { THREE, stage, sun } from "./stage.js";
import { materials, add, box, rod, rack, bench, barbell, plate, plateSize, collar, dumbbell, kettlebell, contact, SLEEVE_START } from "./equipment.js";

export function mount(el, progress) {
  const pointer = { x: 0, y: 0 }, at = new THREE.Vector3(), eye = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  let shown = progress(), intro = 0;
  // Camera stops along the story: the rack, the plates, the free weights.
  const STOPS = [
    { eye: [2.15, 1.72, 3.75], at: [-0.36, 1.05, 0], wide: 1.4 },
    { eye: [2.15, 1.55, 1.45], at: [0.78, 1.25, 0.34], wide: 0.95 },
    { eye: [-0.7, 1.55, 3.0], at: [-1.85, 0.36, 0.35], wide: 1.25 },
  ];
  const s = stage(el, {
    fov: 34, env: 0.55, staticShadows: true, label: "A power rack with a loaded barbell, dumbbells and kettlebells",
    frame(dt, time) {
      const target = progress();
      const moving = Math.abs(target - shown) > 0.0005 || intro < 1;
      shown = s.still ? target : shown + (target - shown) * Math.min(1, dt * 4);
      intro = s.still ? 1 : Math.min(1, intro + dt * 0.7);
      const p = shown * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(p)), k = p - i, e = k * k * (3 - 2 * k);
      const from = STOPS[i], to = STOPS[i + 1];
      eye.set(...from.eye).lerp(a.set(...to.eye), e);
      at.set(...from.at).lerp(b.set(...to.at), e);
      // Pull back on tall boxes so the subject stays in frame.
      const pull = Math.max(1, (from.wide + (to.wide - from.wide) * e) / camera.aspect);
      eye.sub(at).multiplyScalar(pull * (1 + (1 - intro) ** 3 * 0.35)).add(at);
      if (!s.still) { eye.x += pointer.x * 0.18 + Math.sin(time * 0.22) * 0.05; eye.y += -pointer.y * 0.1; }
      camera.position.copy(eye);
      camera.lookAt(at);
      return !s.still && (moving || true);
    },
  });
  const { scene, camera, renderer } = s;
  renderer.toneMappingExposure = 1.05;
  scene.background = new THREE.Color(0x0e0f10);
  scene.fog = new THREE.Fog(0x0e0f10, 6.5, 13);

  sun(scene, [2.5, 5, 3.5], 2.1, 4);
  const rim = new THREE.DirectionalLight(0xbdd0e8, 1.1);
  rim.position.set(-4, 2.5, -1.5);
  scene.add(rim);
  const lamp = new THREE.SpotLight(0xffffff, 22, 9, 0.75, 0.8, 2);
  lamp.position.set(-0.6, 3.4, 0.4);
  lamp.target.position.set(0.2, 0.6, -1.7);
  scene.add(lamp, lamp.target);

  const floor = add(scene, new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({
    map: s.texture("rubber_tiles_diff.jpg", 8, true), normalMap: s.texture("rubber_tiles_nor_gl.jpg", 8),
    roughnessMap: s.texture("rubber_tiles_rough.jpg", 8), color: 0xd0d0d0, roughness: 1,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const concrete = new THREE.MeshStandardMaterial({
    map: s.texture("concrete_wall_008_diff.jpg", 1, true), normalMap: s.texture("concrete_wall_008_nor_gl.jpg"),
    roughnessMap: s.texture("concrete_wall_008_rough.jpg"), color: 0x8d8f91,
  });
  for (const t of [concrete.map, concrete.normalMap, concrete.roughnessMap]) t.repeat.set(4, 1.6);
  const wall = add(scene, new THREE.PlaneGeometry(12, 4.8), concrete, 0, 2.4, -1.75);
  wall.castShadow = false;
  const m = materials();
  box(scene, 12, 0.14, 0.02, m.red, 0, 1.72, -1.73);
  box(scene, 12, 0.1, 0.04, m.dark, 0, 0.05, -1.73);
  // The lifting platform's painted edge.
  for (const x of [-1.02, 1.02]) { const line = box(scene, 0.05, 0.004, 1.9, m.red, x, 0.002, 0.05); line.castShadow = false; }

  const HOOK = 1.32, BAR_Z = 0.365;
  rack(scene, HOOK);
  const bar = barbell(scene);
  bar.position.set(0, HOOK, BAR_Z);
  let x = SLEEVE_START + 0.006;
  for (const [big, colour, label] of [[1, 0xb0100a, "25 KG"], [0.8, 0x1b4f9c, "20 KG"], [0.4, 0x1f7a45, "10 KG"]]) {
    const [, w] = plateSize(big);
    for (const side of [-1, 1]) plate(bar, { big, colour, label }).position.x = side * (x + w / 2);
    x += w + 0.004;
  }
  for (const side of [-1, 1]) collar(bar, side * (x + 0.012));
  // Spare plates on the rear pegs.
  for (const side of [-1, 1]) for (const [y, big, colour, label] of [[0.55, 1, 0x141416, "25 KG"], [1.0, 0.6, 0xd7a400, "15 KG"]]) plate(scene, { big, colour, label }).position.set(side * 0.69, y, -0.62);

  bench(scene, 0, -0.08);

  // Two-tier dumbbell rack to the left, facing the camera.
  const stand = new THREE.Group();
  stand.position.set(-1.85, 0, -0.05);
  stand.rotation.y = 0.42;
  for (const [y, z] of [[0.72, -0.12], [0.36, 0.14]]) {
    for (const dz of [-0.075, 0.075]) box(stand, 1.5, 0.035, 0.035, m.powder, 0, y, z + dz);
    for (let i = 0; i < 5; i++) {
      const d = dumbbell(stand, y > 0.5 ? 0.35 + i * 0.12 : 0.7 + i * 0.13, -0.6 + i * 0.3, y + 0.0, z, Math.PI / 2);
      d.position.y -= 0.012;
    }
  }
  for (const sx of [-0.77, 0.77]) {
    box(stand, 0.05, 0.78, 0.06, m.powder, sx, 0.39, -0.16);
    box(stand, 0.05, 0.42, 0.06, m.powder, sx, 0.21, 0.2);
    box(stand, 0.07, 0.04, 0.52, m.powder, sx, 0.02, 0.02);
  }
  contact(stand, 1.75, 0.6, 0, 0.02, 0.7);
  scene.add(stand);

  [[-1.95, 0.85, 0.85, 0xd7a400, 0.3], [-1.6, 0.98, 1, 0x1b4f9c, -0.2], [-1.2, 0.98, 1.15, 0xb0100a, 0.15], [1.35, -0.55, 1.2, 0x1f7a45, 0.5]]
    .forEach(([px, pz, k, c, turn]) => kettlebell(scene, k, c, px, pz, turn));
  // Two plates leaning against the wall.
  for (const [px, big, colour, label] of [[1.55, 1, 0x1b4f9c, "20 KG"], [1.95, 0.8, 0x1f7a45, "10 KG"]]) {
    const p = plate(scene, { big, colour, label });
    p.position.set(px, 0.222, -1.62);
    p.rotation.set(0, Math.PI / 2, 0);
    contact(scene, 0.5, 0.2, px, -1.62, 0.7);
  }

  if (!s.still) addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  addEventListener("scroll", () => { s.dirty = true; }, { passive: true });
  document.fonts?.ready.then(() => s.redraw());
}
