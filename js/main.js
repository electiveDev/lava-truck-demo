import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createLavaTruck } from './truck.js';

// ---------------------------------------------------------------------------
// Lava Truck Demo – Renderer, warme Studio-Umgebung, Steuerung, Stats, Export.
// Laeuft komplett clientseitig (statisches HTML/CSS/JS, GitHub Pages ready).
//
// Debug-Parameter fuer reproduzierbare Screenshots:
//   ?cam=x,y,z     Kamera-Position
//   ?target=x,y,z  Orbit-Ziel
//   ?ui=0          blendet alle Overlays aus
//   ?still=1       rendert ein Standbild und setzt danach window.__stillDone
//   ?bloom=0       ohne Bloom-Nachbearbeitung
//   ?detail=low    reduzierte Variante fuer Gegner / Mobilgeraete
// ---------------------------------------------------------------------------

const params = new URLSearchParams(window.location.search);

function vecFromParam(name, fallback) {
  const raw = params.get(name);
  if (!raw) return fallback;
  const parts = raw.split(',').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return new THREE.Vector3(parts[0], parts[1], parts[2]);
  }
  return fallback;
}

if (params.get('ui') === '0') {
  for (const id of ['hud-top', 'stats', 'toolbar', 'hint']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
}

// Screenshot-Modus: wenige Frames bei fester Zeit, Drawing Buffer erhalten
const stillMode = params.get('still') === '1';

// ---------- Renderer ----------
const container = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: stillMode,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; // haelt das Lava-Orange gesaettigt
renderer.toneMappingExposure = 1.25;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// ---------- Szene ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0a0a);
scene.fog = new THREE.Fog(0x0b0a0a, 11, 30);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 200);
const HOME_POS = vecFromParam('cam', new THREE.Vector3(4.1, 2.8, 5.9));
const HOME_TARGET = vecFromParam('target', new THREE.Vector3(0, 1.25, 0));
camera.position.copy(HOME_POS);

// ---------- Steuerung (360 Grad drehen, zoomen, verschieben) ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3.5;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI / 2 - 0.04; // nicht unter den Boden
controls.autoRotateSpeed = 1.4;

// ---------- Environment & Licht (dunkles Studio wie in der Referenz) ----------
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;

scene.add(new THREE.HemisphereLight(0xb8bcc8, 0x2a1408, 0.5));

const keyLight = new THREE.DirectionalLight(0xfff0e2, 2.6);
keyLight.position.set(3.5, 8, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 20;
keyLight.shadow.camera.left = keyLight.shadow.camera.bottom = -4.5;
keyLight.shadow.camera.right = keyLight.shadow.camera.top = 4.5;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xc4ccdc, 0.8);
fillLight.position.set(-6, 3, 5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffd9c0, 1.5);
rimLight.position.set(-4, 5, -7);
scene.add(rimLight);

// ---------- Boden: dunkel, mit Glutschein um das Fahrzeug ----------
function createGroundGlow(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  // [x, z, Radius] in Metern, Bildausschnitt 12 x 12 m
  for (const [x, z, r, a] of [[0, -3.1, 2.4, 0.5], [1.5, -0.5, 1.5, 0.3], [-1.5, -0.5, 1.5, 0.3], [0, 2.9, 1.5, 0.3]]) {
    const [px, pz, pr] = [(x / 12 + 0.5) * size, (z / 12 + 0.5) * size, (r / 12) * size];
    const g = ctx.createRadialGradient(px, pz, 0, px, pz, pr);
    g.addColorStop(0, `rgba(255,70,8,${a})`);
    g.addColorStop(0.5, `rgba(200,40,4,${a * 0.35})`);
    g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(45, 64),
  new THREE.MeshLambertMaterial({ color: 0x262220 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const groundGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 12),
  new THREE.MeshBasicMaterial({
    map: createGroundGlow(), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.5, depthWrite: false,
  })
);
groundGlow.rotation.x = -Math.PI / 2;
groundGlow.position.y = 0.004;
scene.add(groundGlow);

// ---------- Fahrzeug ----------
const truck = createLavaTruck({ detail: params.get('detail') === 'low' ? 'low' : 'high' });
scene.add(truck);

// ---------- Nachbearbeitung: Bloom fuer das Gluehen ----------
const useBloom = params.get('bloom') !== '0';
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType, samples: 4,
}));
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.55, 0.8));
composer.addPass(new OutputPass());

// Draw Calls ueber alle Paesse zaehlen, nicht nur den letzten
renderer.info.autoReset = false;

// ---------- UI ----------
const ui = {
  fps: document.getElementById('fps'),
  tris: document.getElementById('tris'),
  calls: document.getElementById('calls'),
  btnWireframe: document.getElementById('btn-wireframe'),
  btnSpin: document.getElementById('btn-spin'),
  btnRotate: document.getElementById('btn-rotate'),
  btnReset: document.getElementById('btn-reset'),
  btnExport: document.getElementById('btn-export'),
};

const state = { wireframe: false, spin: false, steer: 0, steerInput: 0 };

// Alle Fahrzeug-Materialien sammeln (fuer den Wireframe-Schalter)
const truckMaterials = new Set();
truck.traverse((obj) => {
  if (obj.isMesh) truckMaterials.add(obj.material);
});

ui.btnWireframe.addEventListener('click', () => {
  state.wireframe = !state.wireframe;
  truckMaterials.forEach((m) => {
    m.wireframe = state.wireframe;
  });
  ui.btnWireframe.classList.toggle('active', state.wireframe);
});

ui.btnSpin.addEventListener('click', () => {
  state.spin = !state.spin;
  ui.btnSpin.classList.toggle('active', state.spin);
});

ui.btnRotate.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  ui.btnRotate.classList.toggle('active', controls.autoRotate);
});

ui.btnReset.addEventListener('click', () => {
  camera.position.copy(HOME_POS);
  controls.target.copy(HOME_TARGET);
  controls.update();
});

// ---------- GLB-Export ----------
async function exportGLB() {
  const { effects, setGlow, update } = truck.userData;
  const wasWireframe = state.wireframe;
  // Partikel und Lichter gehoeren nicht ins Asset; Materialwerte auf glTF-
  // konforme Basis (Farbfaktor <= 1) und Raeder in Ruhelage bringen
  effects.visible = false;
  setGlow(1);
  update(0, 0);
  if (wasWireframe) ui.btnWireframe.click();
  const angles = truck.userData.wheels.map((w) => w.rotation.x);
  truck.userData.wheels.forEach((w) => { w.rotation.x = 0; });
  truck.userData.setSteer(0);
  try {
    return await new GLTFExporter().parseAsync(truck, { binary: true, onlyVisible: true });
  } finally {
    effects.visible = true;
    setGlow(1.25);
    truck.userData.wheels.forEach((w, i) => { w.rotation.x = angles[i]; });
    if (wasWireframe) ui.btnWireframe.click();
  }
}

ui.btnExport.addEventListener('click', async () => {
  try {
    const blob = new Blob([await exportGLB()], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lava-truck.glb';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error(error);
    window.alert('GLB-Export fehlgeschlagen: ' + (error?.message ?? error));
  }
});

// Tastatur-Kuerzel
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') state.steerInput = 0;
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') state.steerInput = 1;
  if (e.key === 'ArrowRight') state.steerInput = -1;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.key.toLowerCase()) {
    case 'w':
      ui.btnWireframe.click();
      break;
    case 'r':
      ui.btnReset.click();
      break;
    case 'e':
      ui.btnExport.click();
      break;
    case ' ':
      ui.btnSpin.click();
      e.preventDefault();
      break;
  }
});

// ---------- Stats (FPS, Dreiecke, Draw Calls) ----------
let frames = 0;
let fpsTime = performance.now();

function updateStats() {
  frames++;
  const now = performance.now();
  if (now - fpsTime >= 500) {
    ui.fps.textContent = Math.round((frames * 1000) / (now - fpsTime)).toString();
    frames = 0;
    fpsTime = now;
    ui.tris.textContent = renderer.info.render.triangles.toLocaleString('de-DE');
    ui.calls.textContent = renderer.info.render.calls.toString();
  }
}

// ---------- Render-Loop ----------
const clock = new THREE.Clock();
let stillFrames = 0;

function draw() {
  renderer.info.reset();
  if (useBloom && !state.wireframe) composer.render();
  else renderer.render(scene, camera);
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = stillMode ? 20 : clock.elapsedTime;

  controls.update();

  if (state.spin) truck.userData.roll(3, dt);
  state.steer += (state.steerInput * truck.userData.specs.maxSteer - state.steer) * Math.min(1, dt * 8);
  truck.userData.setSteer(state.steer);

  truck.userData.update(dt, t);
  draw();
  updateStats();

  if (stillMode && ++stillFrames >= 2) {
    renderer.setAnimationLoop(null);
    window.__stillDone = true;
  }
});

// ---------- Resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// Zugriff fuer Konsole und automatisierte Tests
window.lavaTruckDemo = { THREE, renderer, scene, camera, controls, truck, exportGLB };
