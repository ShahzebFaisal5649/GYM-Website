// The bar loader: load(list, unit) slides plates on to match one side's list. Drag to turn.
// A loaded bar rests on its own plates on the gym floor; with only small plates it sits on pull blocks.
import { THREE, stage, sun, orbit } from "./stage.js";
import { materials, add, box, contact, barbell, plate, plateSize, collar, room, SLEEVE_START } from "./equipment.js";

const BAR_Y = 0.225, SLIDE = 0.55, STAGGER = 0.38;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export function mount(el) {
  let shownYaw = 0.95, shownPitch = 0.34, clock = 99, length = 0;
  const moving = [];
  const s = stage(el, {
    fov: 24, env: 0.75, label: "3D view of the loaded barbell. Drag or use the arrow keys to turn it.",
    frame(dt) {
      const turning = Math.abs(o.yaw - shownYaw) + Math.abs(o.pitch - shownPitch) > 0.001;
      const k = s.still ? 1 : 1 - Math.exp(-dt * 6);
      shownYaw += (o.yaw - shownYaw) * k;
      shownPitch += (o.pitch - shownPitch) * k;
      const sliding = clock < length;
      if (sliding) clock = s.still ? length : clock + dt;
      for (const p of moving) {
        const t = Math.min(1, Math.max(0, (clock - p.delay) / SLIDE));
        p.mesh.visible = t > 0;
        // Starts over the end of the sleeve and slides home.
        p.mesh.position.x = p.to + p.side * (1 - ease(t)) * Math.max(0.05, 1.1 - Math.abs(p.to));
        if (p.shade) p.shade.material.opacity = 0.75 * t;
      }
      // Far enough that the whole 2.2 m bar fits the box at any angle.
      const half = Math.tan(THREE.MathUtils.degToRad(12)), d = Math.max(3.1, 1.3 / (half * camera.aspect));
      camera.position.set(Math.sin(shownYaw) * Math.cos(shownPitch) * d, 0.18 + Math.sin(shownPitch) * d, Math.cos(shownYaw) * Math.cos(shownPitch) * d);
      camera.lookAt(0, 0.17, 0);
      scene.fog.near = d + 1.5;
      scene.fog.far = d + 9;
      return turning || sliding;
    },
  });
  const { scene, camera, renderer } = s;
  renderer.toneMappingExposure = 1.1;
  const o = orbit(s, { yaw: 0.46, pitch: 0.24, minPitch: 0.06, maxPitch: 0.7 });
  scene.background = new THREE.Color(0x0e0f10);
  scene.fog = new THREE.Fog(0x0e0f10, 4, 8);
  sun(scene, [1.4, 3.2, 1.8], 2.6, 1.7);
  room(s);
  const bar = barbell(scene);
  bar.position.y = BAR_Y;
  const blocks = new THREE.Group(), m = materials();
  for (const x of [-0.45, 0.45]) {
    box(blocks, 0.2, BAR_Y - 0.028, 0.42, m.powder, x, (BAR_Y - 0.028) / 2, 0, 0.012);
    box(blocks, 0.19, 0.014, 0.41, m.vinyl, x, BAR_Y - 0.022, 0);
    contact(blocks, 0.36, 0.58, x, 0, 0.8);
  }
  scene.add(blocks);
  const plates = new THREE.Group(), shades = new THREE.Group();
  bar.add(plates);
  scene.add(shades);
  contact(scene, 2.35, 0.22, 0, 0, 0.4);

  function load(list, unit = "lb") {
    plates.clear();
    shades.clear();
    moving.length = 0;
    const resting = list.some((p) => p.big >= 0.3);
    blocks.visible = !resting;
    // Plates thin out if there are too many to fit on the sleeve.
    const room = list.reduce((n, p) => n + plateSize(p.big)[1] + 0.002, 0), squeeze = Math.min(1, 0.37 / (room || 1));
    for (const side of [-1, 1]) {
      let x = SLEEVE_START + 0.002;
      list.forEach((p, i) => {
        const [r, width] = plateSize(p.big), w = width * squeeze;
        const mesh = plate(plates, { big: p.big, colour: p.c, label: `${p.w} ${unit.toUpperCase()}` });
        mesh.scale.x = squeeze;
        mesh.rotation.x = side * (i * 1.7 + 0.25);
        const to = side * (x + w / 2);
        moving.push({ mesh, side, to, delay: i * STAGGER, shade: r >= BAR_Y ? contact(shades, w * 2.4, 0.3, to, 0, 0.75) : null });
        x += w + 0.002;
      });
      moving.push({ mesh: collar(plates, side * (x + 0.009)), side, to: side * (x + 0.009), delay: list.length * STAGGER });
    }
    length = list.length * STAGGER + SLIDE;
    clock = s.still ? length : 0;
    s.redraw();
  }
  document.fonts?.ready.then(() => s.redraw());
  return { load };
}
