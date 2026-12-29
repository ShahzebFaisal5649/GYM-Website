// Personal records as plate stacks: one stack per lift, one 20 kg size plate per 45 lb of estimated max.
import { THREE, stage, sun, orbit } from "./stage.js";
import { add, contact, plate, plateSize } from "./equipment.js";

const COLOURS = { "Back squat": 0xb0100a, Deadlift: 0x1b4f9c, "Bench press": 0x1f7a45, "Overhead press": 0xd7a400 };
const LIFTS = Object.keys(COLOURS);
const H = plateSize(1)[1] + 0.004;

export function mount(el) {
  let grow = 0;
  const stacks = new THREE.Group();
  const s = stage(el, {
    fov: 28, env: 0.8, label: "3D plate stacks showing your estimated one-rep max for each lift. Drag to turn.",
    frame(dt) {
      const growing = grow < 2.2;
      if (growing) grow = s.still ? 2.2 : Math.min(2.2, grow + dt * 1.6);
      stacks.children.forEach((stack, i) => stack.children.forEach((m, n) => {
        const k = Math.min(1, Math.max(0, grow * 3 - n * 0.2 - i * 0.3));
        m.visible = k > 0;
        m.position.y = m.userData.y + (1 - k) ** 3 * 0.7;
      }));
      const d = Math.max(2.9, 1.38 / (Math.tan(THREE.MathUtils.degToRad(14)) * camera.aspect));
      scene.fog.near = d + 0.2;
      scene.fog.far = d + 2.1;
      camera.position.set(Math.sin(o.yaw) * d * Math.cos(o.pitch), 0.3 + Math.sin(o.pitch) * d, Math.cos(o.yaw) * d * Math.cos(o.pitch));
      camera.lookAt(0, 0.3, 0);
      return growing || !!o.drag;
    },
  });
  const { scene, camera } = s;
  scene.background = new THREE.Color(0x0e0f10);
  scene.fog = new THREE.Fog(0x0e0f10, 3, 6);
  const o = orbit(s, { yaw: 0.1, pitch: 0.4, minPitch: 0.1, maxPitch: 1 });
  sun(scene, [1.5, 4, 2.5], 2, 2);
  const floor = add(scene, new THREE.CircleGeometry(2.1, 72), new THREE.MeshStandardMaterial({
    map: s.texture("rubber_tiles_diff.jpg", 3, true), normalMap: s.texture("rubber_tiles_nor_gl.jpg", 3), roughness: 0.85, color: 0xd0d0d0,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  scene.add(stacks);
  LIFTS.forEach((_, i) => contact(scene, 0.62, 0.62, (i - 1.5) * 0.62, 0, 0.75));

  function load(records) {
    stacks.clear();
    LIFTS.forEach((lift, i) => {
      const stack = new THREE.Group();
      stack.position.x = (i - 1.5) * 0.62;
      const max = records.find((r) => r.lift === lift)?.e || 0;
      const count = Math.min(14, Math.ceil(max / 45));
      for (let n = 0; n < count; n++) {
        const share = Math.min(1, (max - n * 45) / 45);
        // The top plate is thinner when it only stands for part of 45 lb.
        const g = new THREE.Group(), p = plate(g, { big: 1, colour: COLOURS[lift], label: "45 LB" });
        p.rotation.z = Math.PI / 2;
        p.scale.x = Math.max(0.3, share);
        p.rotation.x = 0;
        g.rotation.y = n * 0.7 + i;
        g.userData.y = n * H + (H * Math.max(0.3, share)) / 2;
        g.position.y = g.userData.y;
        stack.add(g);
      }
      stacks.add(stack);
    });
    grow = 0;
    s.redraw();
  }
  document.fonts?.ready.then(() => s.redraw());
  return { load };
}
