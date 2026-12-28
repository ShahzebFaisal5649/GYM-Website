// The landing page scene: a rack, a loaded bar, a bench and the free-weight row.
// progress() is how far the visitor has scrolled through the story, 0 to 1.
import { THREE, stage, barbell, plate, plateSize, box, rod, add, mat } from "./stage.js";

export function mount(el, progress) {
  const pointer = { x: 0, y: 0 }, at = new THREE.Vector3(), eye = new THREE.Vector3();
  let shown = progress(), intro = 0;
  // Camera stops along the story: the whole floor, the plates, the free weights.
  const STOPS = [
    { eye: [9.5, 6.2, 14], at: [0, 2.7, 0] },
    { eye: [7.4, 4.9, 5.2], at: [3, 4.1, 0] },
    { eye: [-7.5, 4.4, 10], at: [-1.6, 1.3, 1.6] },
  ];
  const s = stage(el, {
    fov: 32,
    frame(dt, time) {
      shown = s.still ? progress() : shown + (progress() - shown) * Math.min(1, dt * 5);
      intro = s.still ? 1 : Math.min(1, intro + dt * 0.8);
      const p = shown * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(p)), k = p - i, e = k * k * (3 - 2 * k);
      const a = STOPS[i], b = STOPS[i + 1];
      eye.set(...a.eye).lerp(new THREE.Vector3(...b.eye), e);
      at.set(...a.at).lerp(new THREE.Vector3(...b.at), e);
      // Pull back on narrow screens so the rack stays in frame.
      const pull = Math.max(1, 1.25 / camera.aspect);
      // The haze starts further out when the camera does.
      scene.fog.near = 24 * pull;
      scene.fog.far = 48 * pull;
      eye.sub(at).multiplyScalar(pull * (1 + (1 - intro) ** 3 * 0.5)).add(at);
      if (!s.still) { eye.x += pointer.x * 0.7 + Math.sin(time * 0.25) * 0.25; eye.y += -pointer.y * 0.4; }
      camera.position.copy(eye);
      camera.lookAt(at);
      // Leave room for the headline on wide screens.
      if (camera.aspect > 1.3) camera.setViewOffset(el.clientWidth, el.clientHeight, -el.clientWidth * 0.25, 0, el.clientWidth, el.clientHeight);
      else camera.setViewOffset(el.clientWidth, el.clientHeight, 0, el.clientHeight * 0.17, el.clientWidth, el.clientHeight);
      return !s.still;
    },
  });
  const { scene, camera, renderer } = s;
  renderer.toneMappingExposure = 1.05;
  scene.fog = new THREE.Fog(0x101113, 24, 48);

  const sun = new THREE.DirectionalLight(0xfff3e6, 2.4);
  sun.position.set(5, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const back = new THREE.DirectionalLight(0xbfd2e8, 1.1);
  back.position.set(-8, 5, -8);
  scene.add(back);

  const floor = add(scene, new THREE.PlaneGeometry(90, 90), mat(0x141517, 0.95, 0));
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const rubber = mat(0x1d1f22, 0.9, 0), wood = mat(0x8a6a48, 0.65, 0);
  box(scene, 10.4, 0.14, 6.4, rubber, 0, 0.07, 0);
  box(scene, 4.2, 0.16, 6.4, wood, 0, 0.09, 0);

  const paint = mat(0x2b2d31, 0.45, 0.7), red = mat(0xb4361c, 0.4, 0.35), pin = mat(0x0c0c0d, 0.5, 0.5), steel = mat(0xc4c7cb, 0.3, 0.85);
  const BAR = 4.1;
  for (const x of [-2.6, 2.6]) {
    for (const z of [-1.7, 1.1]) {
      box(scene, 0.3, 6.6, 0.3, paint, x, 3.45, z);
      for (let y = 1.2; y < 6.4; y += 0.45) rod(scene, 0.05, 0.02, pin, x + Math.sign(x) * 0.152, y, z);
    }
    box(scene, 0.3, 0.3, 3.1, paint, x, 6.6, -0.3);
    box(scene, 0.34, 0.2, 4, paint, x, 0.26, -0.3);
    box(scene, 0.4, 0.16, 0.55, red, x, BAR - 0.19, 1.36);
    box(scene, 0.4, 0.3, 0.1, red, x, BAR - 0.04, 1.62);
    box(scene, 0.14, 0.14, 2.6, red, x, 2.35, -0.3);
  }
  box(scene, 5.5, 0.3, 0.3, paint, 0, 6.6, -1.7);
  box(scene, 5.5, 0.3, 0.3, paint, 0, 6.6, 1.1);
  rod(scene, 0.08, 5.2, steel, 0, 6.85, -0.3);

  const bar = barbell(scene);
  bar.position.set(0, BAR, 1.36);
  let x = 3.3;
  for (const [big, color] of [[1, 0xb4361c], [1, 0xb4361c], [0.55, 0x2456a6], [0.22, 0xd9d6cc]]) {
    const [r, w] = plateSize(big);
    for (const side of [-1, 1]) plate(bar, r, w, mat(color, 0.45, 0.2), side * (x + w / 2));
    x += w + 0.02;
  }
  for (const side of [-1, 1]) rod(bar, 0.24, 0.16, pin, side * (x + 0.1));

  // Flat bench inside the rack.
  const pad = mat(0x17181a, 0.55, 0.05);
  box(scene, 1, 0.26, 3.1, pad, 0, 1.35, 0.2);
  box(scene, 0.16, 0.16, 2.6, paint, 0, 1.13, 0.2);
  for (const z of [-0.9, 1.3]) { box(scene, 0.16, 0.95, 0.16, paint, 0, 0.62, z); box(scene, 1.5, 0.12, 0.2, paint, 0, 0.2, z); }

  // Kettlebells and dumbbells along the front.
  const bell = (px, pz, size, material) => {
    add(scene, new THREE.SphereGeometry(size, 32, 24), material, px, size * 0.9, pz);
    const handle = add(scene, new THREE.TorusGeometry(size * 0.62, size * 0.15, 14, 32), paint, px, size * 1.85, pz);
    handle.rotation.y = 0.4;
  };
  [[-6.6, 2.6, 0.34], [-5.7, 2.9, 0.44], [-4.6, 3.2, 0.55]].forEach(([px, pz, r], n) => bell(px, pz, r, n === 2 ? red : mat(0x232528, 0.4, 0.6)));
  const dumbbell = (px, pz, size, turn) => {
    const g = new THREE.Group();
    rod(g, 0.07, 1.1, steel);
    for (const side of [-1, 1]) for (const [dx, k] of [[0.5, 1], [0.7, 0.82]]) rod(g, size * k, 0.18, mat(0x1b1c1f, 0.5, 0.45), side * dx);
    g.position.set(px, size + 0.02, pz);
    g.rotation.y = turn;
    scene.add(g);
  };
  dumbbell(-4.2, 4.6, 0.36, 0.3);
  dumbbell(-2.4, 4.9, 0.3, -0.2);
  dumbbell(4.6, 3.8, 0.42, 1.1);
  // A spare pair of plates leaning on the rack.
  for (const [dx, color] of [[3.25, 0x2f7d4a], [3.55, 0xd9a21b]]) plate(scene, 0.9, 0.2, mat(color, 0.5, 0.15), dx, 0.95, -1.2).rotation.z += 0.12;

  if (!s.still) addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  addEventListener("scroll", () => { s.dirty = true; }, { passive: true });
}
