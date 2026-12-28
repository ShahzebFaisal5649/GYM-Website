// Personal records as plate stacks: one stack per lift, one 45 lb plate per 45 lb of estimated max.
import { THREE, stage, box, add, mat } from "./stage.js";

const COLORS = { "Back squat": 0xb4361c, Deadlift: 0x2456a6, "Bench press": 0x2f7d4a, "Overhead press": 0xd9a21b };
const LIFTS = Object.keys(COLORS);

export function mount(el) {
  let grow = 0, turn = 0, drag = null;
  const stacks = [];
  const s = stage(el, {
    fov: 30, label: "3D plate stacks showing your estimated one-rep max for each lift. Drag to turn.",
    frame(dt, time) {
      const growing = grow < 2;
      if (growing) grow = s.still ? 2 : Math.min(2, grow + dt * 1.6);
      for (const { group, i } of stacks) group.children.forEach((m, n) => {
        const k = Math.min(1, Math.max(0, grow * 3 - n * 0.22 - i * 0.25));
        m.visible = k > 0;
        m.position.y = m.userData.y + (1 - k) ** 3 * 3;
      });
      rig.rotation.y = turn + (s.still ? 0 : Math.sin(time * 0.4) * 0.12);
      const d = Math.max(0.78, 1.55 / camera.aspect);
      camera.position.set(0, 6.5 * d, 13 * d);
      camera.lookAt(0, 1.4, 0);
      return !s.still || growing || !!drag;
    },
  });
  const { scene, camera, canvas } = s;
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(4, 10, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  scene.add(sun);
  const rig = new THREE.Group();
  scene.add(rig);
  box(rig, 10.6, 0.3, 3, mat(0x26282c, 0.8, 0.1), 0, -0.15, 0);

  function load(records) {
    stacks.forEach((st) => { st.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); rig.remove(st.group); });
    stacks.length = 0;
    LIFTS.forEach((lift, i) => {
      const group = new THREE.Group();
      group.position.x = (i - 1.5) * 2.5;
      const max = records.find((r) => r.lift === lift)?.e || 0;
      const count = Math.min(14, Math.ceil(max / 45));
      for (let n = 0; n < Math.max(1, count); n++) {
        const share = count ? Math.min(1, (max - n * 45) / 45) : 1;
        const h = count ? Math.max(0.07, 0.26 * share) : 0.04;
        const m = add(group, new THREE.CylinderGeometry(0.95, 0.95, h, 48), mat(count ? COLORS[lift] : 0x55585e, 0.45, 0.2), 0, 0, 0);
        m.userData.y = n * 0.29 + h / 2;
        m.position.y = m.userData.y;
        add(m, new THREE.CylinderGeometry(0.2, 0.2, h + 0.02, 24), mat(0x0e0f10, 0.5, 0.4), 0, 0, 0);
      }
      rig.add(group);
      stacks.push({ group, i });
    });
    grow = 0;
    s.dirty = true;
  }
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (drag === null) return; turn += (e.clientX - drag) * 0.008; drag = e.clientX; s.dirty = true; });
  canvas.addEventListener("pointerup", () => { drag = null; });
  canvas.addEventListener("pointercancel", () => { drag = null; });
  return { load };
}
