// The bar loader: load(list) slides plates on to match one side's list. Drag to turn.
import { THREE, stage, barbell, plate, plateSize, rod, mat } from "./stage.js";

export function mount(el) {
  let yaw = 0.55, pitch = 0.2, shownYaw = 1.2, shownPitch = 0.45, drag = null, t = 1;
  const moving = [];
  const s = stage(el, {
    fov: 28, shadows: false, label: "3D view of the loaded barbell. Drag or use the arrow keys to turn it.",
    frame(dt) {
      const turning = Math.abs(yaw - shownYaw) + Math.abs(pitch - shownPitch) > 0.001;
      if (s.still) { shownYaw = yaw; shownPitch = pitch; t = 1; } else {
        shownYaw += (yaw - shownYaw) * Math.min(1, dt * 7);
        shownPitch += (pitch - shownPitch) * Math.min(1, dt * 7);
      }
      const sliding = t < 1.6;
      if (sliding) t = Math.min(1.6, t + dt * 2.4);
      for (const p of moving) {
        const k = Math.min(1, Math.max(0, t - p.delay));
        p.mesh.position.x = p.to + p.side * (1 - k) ** 3 * 2.6;
      }
      rig.rotation.set(shownPitch, shownYaw, 0);
      camera.position.z = Math.max(9.6, 12.8 / (Math.tan(THREE.MathUtils.degToRad(14)) * camera.aspect * 2));
      return turning || sliding;
    },
  });
  const { scene, camera, canvas } = s;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 6, 5);
  scene.add(key);
  const rig = new THREE.Group(), plates = new THREE.Group();
  scene.add(rig);
  barbell(rig);
  rig.add(plates);

  function load(list) {
    plates.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    plates.clear();
    moving.length = 0;
    const collar = mat(0x1b1b1b, 0.45, 0.6);
    for (const side of [-1, 1]) {
      let x = 3.27;
      list.forEach((p, i) => {
        const [r, w] = plateSize(p.big);
        const mesh = plate(plates, r, w, mat(p.c, 0.5, 0.15), side * (x + w / 2));
        moving.push({ mesh, side, to: side * (x + w / 2), delay: i * 0.12 });
        x += w + 0.02;
      });
      const c = rod(plates, 0.24, 0.16, collar, side * (x + 0.1));
      moving.push({ mesh: c, side, to: side * (x + 0.1), delay: list.length * 0.12 });
    }
    t = s.still ? 1.6 : 0;
    s.dirty = true;
  }

  canvas.tabIndex = 0;
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointerup", () => { drag = null; });
  canvas.addEventListener("pointercancel", () => { drag = null; });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    yaw += (e.clientX - drag[0]) * 0.009;
    pitch = Math.max(-0.6, Math.min(0.9, pitch + (e.clientY - drag[1]) * 0.006));
    drag = [e.clientX, e.clientY];
    s.dirty = true;
  });
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
    if (!k) return;
    e.preventDefault();
    yaw += k[0];
    pitch += k[1];
    s.dirty = true;
  });
  return { load };
}
