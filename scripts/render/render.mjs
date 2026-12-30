// Path traces the home page frames into public/img/story/. Needs the local server running and a GPU.
//   PORT=4682 npm start          (in one terminal)
//   node scripts/render/render.mjs http://localhost:4682 [samples] [frame,frame,...]
// Uses Playwright's bundled headless shell. Playwright is not a project dependency; set PLAYWRIGHT to its path.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const [base = "http://localhost:4682", samples = "96", only = ""] = process.argv.slice(2);
const W = 1080, H = 936;
const out = fileURLToPath(new URL("../../public/img/story", import.meta.url));
mkdirSync(out, { recursive: true });

const page = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@800&display=swap">
<script type="importmap">{"imports":{
"three":"https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
"three/addons/":"https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/",
"three/examples/":"https://cdn.jsdelivr.net/npm/three@0.180.0/examples/",
"three-mesh-bvh":"https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.9.1/build/index.module.js",
"three-gpu-pathtracer":"https://cdn.jsdelivr.net/npm/three-gpu-pathtracer@0.0.23/build/index.module.js"}}</script>
<body style="margin:0"><script type="module">
import * as THREE from "three";
import { WebGLPathTracer, PhysicalCamera, DenoiseMaterial } from "three-gpu-pathtracer";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { build, view, FRAMES } from "/__render/scene.js";
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(${W}, ${H});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.75;
document.body.append(renderer.domElement);
const scene = await build();
const camera = new PhysicalCamera(31, ${W} / ${H}, 0.1, 60);
camera.fStop = 9;
view(camera, 0);
const tracer = new WebGLPathTracer(renderer);
tracer.tiles.set(2, 2);
tracer.bounces = 3;
tracer.filterGlossyFactor = 0.4;
tracer.renderDelay = 0;
tracer.fadeDuration = 0;
tracer.minSamples = 1;
tracer.rasterizeScene = false;
tracer.dynamicLowRes = false;
tracer.renderToCanvas = false;
tracer.setScene(scene, camera);
const denoise = new FullScreenQuad(new DenoiseMaterial({ sigma: 2.6, kSigma: 1, threshold: 0.035 }));
window.frames_ = FRAMES;
window.shoot = async (i, samples) => {
  view(camera, i);
  tracer.updateCamera();
  tracer.reset();
  while (tracer.samples < samples) {
    tracer.renderSample();
    if (Math.floor(tracer.samples * 4) % 24 === 0) await new Promise((r) => setTimeout(r));
  }
  denoise.material.map = tracer.target.texture;
  renderer.setRenderTarget(null);
  denoise.render(renderer);
  return renderer.domElement.toDataURL("image/webp", 0.82);
};
window.ready = true;
</script>`;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const tab = await browser.newPage({ viewport: { width: W, height: H } });
tab.on("pageerror", (e) => console.log("page:", e.message));
tab.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 300)); });
await tab.route("**/__render/**", (route) => route.request().url().endsWith("scene.js")
  ? route.fulfill({ contentType: "text/javascript", body: readFileSync(new URL("./scene.js", import.meta.url), "utf8") })
  : route.fulfill({ contentType: "text/html", body: page }));
await tab.goto(`${base}/__render/`);
await tab.waitForFunction(() => window.ready, null, { timeout: 120000 });
const list = only ? only.split(",").map(Number) : [...Array(await tab.evaluate(() => window.frames_)).keys()];
for (const i of list) {
  const started = Date.now();
  const url = await tab.evaluate(([i, s]) => window.shoot(i, s), [i, Number(samples)]);
  writeFileSync(`${out}/${String(i).padStart(2, "0")}.webp`, Buffer.from(url.split(",")[1], "base64"));
  console.log(i, `${Math.round((Date.now() - started) / 1000)}s`);
}
await browser.close();
