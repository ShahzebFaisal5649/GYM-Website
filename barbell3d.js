// A loaded barbell. load() takes the plates for one side; drag to turn.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export function mount(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 2, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x55504a, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 6, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1); rim.position.set(-6, 2, -4); scene.add(rim);
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.65, roughness: 0.3 });
  const knurl = new THREE.MeshStandardMaterial({ color: 0x74777c, metalness: 0.6, roughness: 0.75 });
  const rig = new THREE.Group(), plates = new THREE.Group(); scene.add(rig); rig.add(plates);
  const rod = (r, len, mat, x, parent = rig) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 40), mat); m.rotation.z = Math.PI / 2; m.position.x = x; parent.add(m); return m; };
  rod(0.09, 6.4, steel, 0);
  for (const x of [-1.5, 0, 1.5]) rod(0.095, x ? 1.1 : 0.45, knurl, x);
  for (const s of [-1, 1]) { rod(0.22, 0.14, steel, s * 3.2); rod(0.15, 2.3, steel, s * 4.4); }

  function load(list) {
    plates.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    plates.clear();
    for (const s of [-1, 1]) {
      let x = 3.27;
      for (const p of list) {
        const r = 0.42 + 0.95 * Math.sqrt(p.big), t = 0.09 + 0.2 * Math.sqrt(p.big);
        const shape = [[0.16, -t / 2], [r - 0.06, -t / 2], [r, -t / 2 + 0.05], [r, t / 2 - 0.05], [r - 0.06, t / 2], [r * 0.72, t / 2], [r * 0.68, t * 0.28], [0.34, t * 0.28], [0.3, t / 2], [0.16, t / 2], [0.16, -t / 2]].map(v => new THREE.Vector2(...v));
        const m = new THREE.Mesh(new THREE.LatheGeometry(shape, 64), new THREE.MeshStandardMaterial({ color: p.c, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }));
        m.rotation.z = -s * Math.PI / 2; m.position.x = s * (x + t / 2); plates.add(m);
        x += t + 0.02;
      }
      rod(0.24, 0.16, new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5 }), s * (x + 0.1), plates);
    }
    draw();
  }
  let yaw = 0.55, pitch = 0.18, drag = null;
  const draw = () => { rig.rotation.set(pitch, yaw, 0); renderer.render(scene, camera); };
  const canvas = renderer.domElement;
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', '3D view of the loaded barbell. Drag or use the arrow keys to turn it.');
  el.append(canvas);
  new ResizeObserver(() => {
    const w = el.clientWidth, h = el.clientHeight; if (!w) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.set(0, 0, Math.max(9.5, 13 / (Math.tan(THREE.MathUtils.degToRad(14)) * camera.aspect * 2))); camera.updateProjectionMatrix(); draw();
  }).observe(el);
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', () => drag = null);
  canvas.addEventListener('pointercancel', () => drag = null);
  canvas.addEventListener('pointermove', e => { if (!drag) return; yaw += (e.clientX - drag[0]) * 0.008; pitch = Math.max(-0.6, Math.min(0.9, pitch + (e.clientY - drag[1]) * 0.006)); drag = [e.clientX, e.clientY]; draw(); });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (!k) return; e.preventDefault(); yaw += k[0]; pitch += k[1]; draw(); });
  // draws only when something changes, so there is nothing to pause off screen or for reduced motion
  return { load };
}
