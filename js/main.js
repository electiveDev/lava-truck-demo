import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createLavaTruck } from './truck.js';

// ---------------------------------------------------------------------------
// Lava Truck Demo – Renderer, warme Studio-Umgebung, Steuerung, Stats, Export.
// Laeuft komplett clientseitig (statisches HTML/CSS/JS, GitHub Pages ready).
//
// Debug-Parameter fuer reproduzierbare Screenshots:
//   ?cam=x,y,z     Kamera-Position
//   ?target=x,y,z  Orbit-Ziel
//   ?ui=0          blendet alle Overlays aus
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

// Screenshot-Modus (?still=1): wenige Frames, Drawing Buffer erhalten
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
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// ---------- Szene ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1816);
scene.fog = new THREE.Fog(0x1a1816, 30, 80);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);
const HOME_POS = vecFromParam('cam', new THREE.Vector3(5.5, 3.0, 6.5));
const HOME_TARGET = vecFromParam('target', new THREE.Vector3(0, 1.3, 0));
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

// ---------- Environment & Licht (warmes, neutrales Studio) ----------
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.4;

scene.add(new THREE.HemisphereLight(0x9a958c, 0x1a1816, 0.45));

const keyLight = new THREE.DirectionalLight(0xfff2e0, 2.7);
keyLight.position.set(5, 8, 6);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 30;
keyLight.shadow.camera.left = -8;
keyLight.shadow.camera.right = 8;
keyLight.shadow.camera.top = 8;
keyLight.shadow.camera.bottom = -8;
keyLight.shadow.bias = -0.0006;
keyLight.shadow.normalBias = 0.05;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xc8c8d0, 0.45);
fillLight.position.set(-6, 3, 5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffe2c8, 0.7);
rimLight.position.set(-5, 6, -7);
scene.add(rimLight);

// Lava-Bounce: fake Glut-Schein auf den unteren Karosserieflaechen
const lavaBounce = new THREE.PointLight(0xff6a00, 3, 5, 2);
lavaBounce.position.set(0, 1.1, 0.4);
scene.add(lavaBounce);

// ---------- Boden ----------
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(45, 64),
  new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.95, metalness: 0.05 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ---------- Fahrzeug ----------
const truck = createLavaTruck();
scene.add(truck);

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

const state = { wireframe: false, spin: false };

// Alle Fahrzeug-Materialien sammeln (fuer den Wireframe-Schalter)
const truckMaterials = new Set();
truck.traverse((obj) => {
  if ((obj.isMesh || obj.isPoints || obj.isSprite) && obj.material) {
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    list.forEach((m) => truckMaterials.add(m));
  }
});

ui.btnWireframe.addEventListener('click', () => {
  state.wireframe = !state.wireframe;
  truckMaterials.forEach((m) => {
    if ('wireframe' in m) m.wireframe = state.wireframe;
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
ui.btnExport.addEventListener('click', () => {
  const effects = truck.userData.effects;
  const previousVisibility = effects.visible;
  // Dekor-Effekte (Partikel, Sprites, Feuerlicht) gehoeren nicht ins Export-Asset
  effects.visible = false;
  // zusaetzlich alle Sprites ausblenden (GLTFExporter unterstuetzt keine Sprites)
  const hiddenSprites = [];
  truck.traverse((obj) => {
    if (obj.isSprite && obj.visible) {
      obj.visible = false;
      hiddenSprites.push(obj);
    }
  });
  const restoreVisibility = () => {
    effects.visible = previousVisibility;
    hiddenSprites.forEach((s) => {
      s.visible = true;
    });
  };

  const exporter = new GLTFExporter();
  exporter.parse(
    truck,
    (result) => {
      restoreVisibility();
      const blob = new Blob([result], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lava-truck.glb';
      a.click();
      URL.revokeObjectURL(url);
    },
    (error) => {
      restoreVisibility();
      console.error(error);
      window.alert('GLB-Export fehlgeschlagen: ' + (error && error.message ? error.message : error));
    },
    { binary: true, onlyVisible: true }
  );
});

// Tastatur-Kuerzel
window.addEventListener('keydown', (e) => {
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

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  controls.update();

  // Raeder sind separate Gruppen mit Drehpunkt in der Radmitte (Achse: lokal X)
  if (state.spin) {
    for (const wheel of truck.userData.wheels) {
      wheel.rotation.x += dt * 5;
    }
  }

  truck.userData.update(dt, t);
  renderer.render(scene, camera);
  updateStats();

  // Screenshot-Modus (?still=1): nach wenigen Frames stoppen und das
  // gerenderte Canvas als PNG an den lokalen Dev-Server POSTen (headless)
  if (stillMode) {
    stillFrames++;
    if (stillFrames >= 6) {
      renderer.setAnimationLoop(null);
      const name = params.get('shot') || 'shot';
      fetch('/shot?name=' + encodeURIComponent(name), {
        method: 'POST',
        body: renderer.domElement.toDataURL('image/png'),
      }).catch(() => {});
    }
  }
});

// ---------- Resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
