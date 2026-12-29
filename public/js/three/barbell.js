// The bar loader: load(list, unit) slides plates on to match one side's list. Drag to turn.
import { THREE, stage, sun, orbit } from "./stage.js";
import { materials, add, box, contact, barbell, plate, plateSize, collar, SLEEVE_START } from "./equipment.js";

const BAR_Y = 0.3;

export function mount(el) {
  let shownYaw = 0.9, shownPitch = 0.3, t = 1;
  const moving = [];
  const s = stage(el, {
    fov: 26, env: 0.9, label: "3D view of the loaded barbell. Drag or use the arrow keys to turn it.",
    frame(dt) {
      const turning = Math.abs(o.yaw - shownYaw) + Math.abs(o.pitch - shownPitch) > 0.001;
      if (s.still) { shownYaw = o.yaw; shownPitch = o.pitch; t = 1.6; } else {
        shownYaw += (o.yaw - shownYaw) * Math.min(1, dt * 7);
        shownPitch += (o.pitch - shownPitch) * Math.min(1, dt * 7);
      }
      const sliding = t < 1.6;
      if (sliding) t = Math.min(1.6, t + dt * 2.2);
      for (const p of moving) {
        const k = Math.min(1, Math.max(0, t - p.delay));
        p.mesh.position.x = p.to + p.side * (1 - k) ** 3 * 0.55;
      }
      // Far enough that the whole 2.2 m bar fits the box.
      const half = Math.tan(THREE.MathUtils.degToRad(13)), d = Math.max(2.6, 1.36 / (half * camera.aspect));
      camera.position.set(Math.sin(shownYaw) * Math.cos(shownPitch) * d, BAR_Y - 0.04 + Math.sin(shownPitch) * d, Math.cos(shownYaw) * Math.cos(shownPitch) * d);
      camera.lookAt(0, BAR_Y - 0.06, 0);
      fog.near = d + 0.3;
      fog.far = d + 1.9;
      return turning || sliding;
    },
  });
  const { scene, camera } = s;
  // The floor fades into the dark instead of ending in a hard edge.
  scene.background = new THREE.Color(0x0e0f10);
  const fog = (scene.fog = new THREE.Fog(0x0e0f10, 3, 5));
  const o = orbit(s, { yaw: 0.42, pitch: 0.2, minPitch: 0.02, maxPitch: 0.9 });
  sun(scene, [1.2, 3, 2], 1.8, 1.6);
  const floor = add(scene, new THREE.CircleGeometry(1.7, 72), new THREE.MeshStandardMaterial({
    map: s.texture("rubber_tiles_diff.jpg", 2, true), normalMap: s.texture("rubber_tiles_nor_gl.jpg", 2), roughness: 0.85, color: 0xd0d0d0,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const m = materials();
  // Two low stands hold the bar so the plates clear the floor.
  for (const x of [-0.5, 0.5]) {
    box(scene, 0.06, BAR_Y - 0.035, 0.06, m.powder, x, (BAR_Y - 0.035) / 2, 0);
    box(scene, 0.07, 0.03, 0.07, m.red, x, BAR_Y - 0.03, 0);
    box(scene, 0.26, 0.025, 0.34, m.powder, x, 0.013, 0);
    contact(scene, 0.45, 0.5, x, 0, 0.8);
  }
  const bar = barbell(scene);
  bar.position.y = BAR_Y;
  const plates = new THREE.Group();
  bar.add(plates);
  const shade = contact(scene, 2.3, 0.5, 0, 0, 0.45);

  function load(list, unit = "lb") {
    plates.clear();
    moving.length = 0;
    for (const side of [-1, 1]) {
      let x = SLEEVE_START + 0.006;
      // Plates thin out if there are too many to fit on the sleeve.
      const room = list.reduce((n, p) => n + plateSize(p.big)[1] + 0.003, 0), squeeze = Math.min(1, 0.37 / (room || 1));
      list.forEach((p, i) => {
        const w = plateSize(p.big)[1] * squeeze;
        const mesh = plate(plates, { big: p.big, colour: p.c, label: `${p.w} ${unit.toUpperCase()}` });
        mesh.scale.x = squeeze;
        mesh.position.x = side * (x + w / 2);
        moving.push({ mesh, side, to: side * (x + w / 2), delay: i * 0.12 });
        x += w + 0.003;
      });
      const c = collar(plates, side * (x + 0.014));
      moving.push({ mesh: c, side, to: side * (x + 0.014), delay: list.length * 0.12 });
    }
    shade.material.opacity = list.length ? 0.55 : 0.35;
    t = s.still ? 1.6 : 0;
    s.redraw();
  }
  document.fonts?.ready.then(() => s.redraw());
  return { load };
}
