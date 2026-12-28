import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createLavaTextures,
  createMetalRoughnessTexture,
  createGlowTexture,
  createSmokeTexture,
} from './textures.js';

// ---------------------------------------------------------------------------
// Lava Truck – prozedurales, vollstaendig 3D Fahrzeugmodell (Three.js).
// Nachbau der Referenz: gepanzerter Lava-Truck mit "Gesicht" (Brow + gluehende
// Augen), Panzer-Pflug, nietenbesetztem Kessel mit dicken Lava-Adern, zwei
// Messing-Schornsteinen, Finnen auf dem Ruecken, kantigem Fahrerhaus, Heckfeuer
// und vier Monsterraedern mit gluehenden Sternenfelgen.
//
// Achsen-Konvention: +Z = Fahrtrichtung (vorne), +Y = oben, +X = links.
// Schnittstelle (root.userData):
//   wheels   – vier Rad-Gruppen (Drehpunkt = Radmitte, Spin-Achse lokal X)
//   effects  – Dekor-Effekte (beim GLB-Export ausblenden)
//   update(dt, t) – animiert Feuer, Rauch, Glut und Lava-Pulsieren
//   materials, specs
// ---------------------------------------------------------------------------

const WHEEL_RADIUS = 0.9; // zugleich Hoehe des Radmittelpunkts ueber Grund
const TRACK_X = 1.34;
const FRONT_AXLE_Z = 1.55;
const REAR_AXLE_Z = -1.55;

const BOILER_R = 1.0;
const BOILER_L = 2.2;
const BOILER_Y = 2.0;
const BOILER_Z = 0.3;
// Trommel spanzt z: -0.8 .. 1.4, Oberseite y = 3.0

// Schnauzen-Ellipsoid (fuer Oberflächen-Berechnungen der Anbauteile)
const SNOUT = { cx: 0, cy: 1.82, cz: 2.0, rx: 1.08, ry: 0.72, rz: 0.62 };
// oben 2.54, vorne 2.62, unten 1.10

function snoutSurfaceZ(x, y) {
  const q = 1 - ((x - SNOUT.cx) / SNOUT.rx) ** 2 - ((y - SNOUT.cy) / SNOUT.ry) ** 2;
  return SNOUT.cz + SNOUT.rz * Math.sqrt(Math.max(0.04, q));
}

export function createLavaTruck() {
  const root = new THREE.Group();
  root.name = 'LavaTruck';

  // ---------- Texturen ----------
  const lavaTex = createLavaTextures();
  const metalRough = createMetalRoughnessTexture();
  const glowTex = createGlowTexture();
  const smokeTex = createSmokeTexture();

  function lavaMaterial(repeatX = 1, repeatY = 1, emissiveIntensity = 1.8) {
    const map = lavaTex.map.clone();
    map.repeat.set(repeatX, repeatY);
    map.needsUpdate = true;
    const emissiveMap = lavaTex.emissiveMap.clone();
    emissiveMap.repeat.set(repeatX, repeatY);
    emissiveMap.needsUpdate = true;
    return new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity,
      metalness: 0.3,
      roughness: 0.65,
    });
  }

  // ---------- Materialien (neutrales, mattes Gunmetal) ----------
  const mats = {
    armor: new THREE.MeshStandardMaterial({
      color: 0x3e3e42, metalness: 0.2, roughness: 0.78, roughnessMap: metalRough,
    }),
    armorDark: new THREE.MeshStandardMaterial({
      color: 0x2c2c30, metalness: 0.25, roughness: 0.8, roughnessMap: metalRough,
    }),
    iron: new THREE.MeshStandardMaterial({ color: 0x262628, metalness: 0.45, roughness: 0.6 }),
    brass: new THREE.MeshStandardMaterial({ color: 0x6e5a2c, metalness: 0.75, roughness: 0.55 }),
    brassDark: new THREE.MeshStandardMaterial({ color: 0x5c4a24, metalness: 0.75, roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x131313, metalness: 0.0, roughness: 0.95 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x232326, metalness: 0.5, roughness: 0.55 }),
    rimGlow: new THREE.MeshStandardMaterial({
      color: 0x1a0d05, emissive: 0xff4d00, emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.45,
    }),
    headlight: new THREE.MeshStandardMaterial({
      color: 0x201408, emissive: 0xff7000, emissiveIntensity: 1.2, side: THREE.DoubleSide,
    }),
    taillight: new THREE.MeshStandardMaterial({
      color: 0x1a0a0a, emissive: 0xff2a00, emissiveIntensity: 2.5,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x0d0c0b, metalness: 0.2, roughness: 0.5, emissive: 0xff6a00, emissiveIntensity: 0.08,
    }),
    lava: lavaMaterial(1.1, 1.1, 1.6),
    lavaBoiler: lavaMaterial(1.6, 1, 1.5),
    lavaSide: lavaMaterial(1.0, 1.0, 1.4),
    lavaGlow: new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: 0xff4d00, emissiveIntensity: 1.4,
    }),
  };

  // Kotfluegel: dunkles Metall (im Original nicht lava-bedeckt)
  const fenderMat = new THREE.MeshStandardMaterial({
    color: 0x333337, metalness: 0.3, roughness: 0.7,
  });

  // Kuppel etwas dunkler als der Rest der Panzerung
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x38383c, metalness: 0.2, roughness: 0.78, roughnessMap: metalRough,
  });

  const lavaMats = [
    { mat: mats.lava, base: 1.6 },
    { mat: mats.lavaBoiler, base: 1.5 },
    { mat: mats.lavaSide, base: 1.4 },
    { mat: mats.lavaGlow, base: 1.4 },
  ];

  // ---------- Hilfsfunktionen ----------
  function mesh(geometry, material, name) {
    const m = new THREE.Mesh(geometry, material);
    if (name) m.name = name;
    return m;
  }

  function rbox(w, h, d, material, x, y, z, options = {}) {
    const geo = options.plain
      ? new THREE.BoxGeometry(w, h, d)
      : new RoundedBoxGeometry(w, h, d, options.segments || 2, options.radius || 0.04);
    const m = mesh(geo, material, options.name);
    m.position.set(x, y, z);
    if (options.rx) m.rotation.x = options.rx;
    if (options.ry) m.rotation.y = options.ry;
    if (options.rz) m.rotation.z = options.rz;
    return m;
  }

  function cylinder(rTop, rBottom, h, seg, material, x, y, z, options = {}) {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, options.open || false);
    if (options.axis === 'x') geo.rotateZ(Math.PI / 2);
    if (options.axis === 'z') geo.rotateX(Math.PI / 2);
    const m = mesh(geo, material, options.name);
    m.position.set(x, y, z);
    if (options.rx) m.rotation.x = options.rx;
    if (options.ry) m.rotation.y = options.ry;
    if (options.rz) m.rotation.z = options.rz;
    return m;
  }

  // Nieten als eine einzige merged Geometry (ein Draw Call)
  function rivetGeometry(positions, radius = 0.03) {
    const base = new THREE.SphereGeometry(radius, 6, 4);
    const geos = positions.map((p) => {
      const g = base.clone();
      g.translate(p[0], p[1], p[2]);
      return g;
    });
    const merged = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    base.dispose();
    return merged;
  }

  function rivetRingZ(cx, cy, cz, radius, count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cz]);
    }
    return pts;
  }

  function rivetLineZ(x, y, z0, z1, count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      pts.push([x, y, z0 + ((z1 - z0) * i) / (count - 1)]);
    }
    return pts;
  }

  function addGlowSprite(parent, x, y, z, color, scale, opacity) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex, color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    parent.add(sprite);
    return sprite;
  }

  // ---------- Gruppen & Zustand ----------
  const chassis = new THREE.Group();
  chassis.name = 'Chassis';
  const body = new THREE.Group();
  body.name = 'Body';
  const effects = new THREE.Group();
  effects.name = 'Effects';

  const wheels = [];
  const flames = [];
  const smokeSystems = [];
  let emberSystem = null;
  let fireLight = null;
  let fireGlow = null;

  // ---------- Fahrgestell ----------
  chassis.add(rbox(1.5, 0.3, 4.2, mats.iron, 0, 0.78, 0, { radius: 0.06, name: 'Frame' }));
  chassis.add(cylinder(0.1, 0.1, 2.9, 12, mats.iron, 0, WHEEL_RADIUS, FRONT_AXLE_Z, { axis: 'x', name: 'AxleFront' }));
  chassis.add(cylinder(0.1, 0.1, 2.9, 12, mats.iron, 0, WHEEL_RADIUS, REAR_AXLE_Z, { axis: 'x', name: 'AxleRear' }));
  chassis.add(cylinder(0.18, 0.18, 0.36, 12, mats.armorDark, 0, WHEEL_RADIUS, FRONT_AXLE_Z, { axis: 'x' }));
  chassis.add(cylinder(0.18, 0.18, 0.36, 12, mats.armorDark, 0, WHEEL_RADIUS, REAR_AXLE_Z, { axis: 'x' }));
  chassis.add(cylinder(0.06, 0.06, 3.0, 8, mats.iron, 0, WHEEL_RADIUS, 0, { axis: 'z', name: 'DriveShaft' }));

  // ---------- Raeder (Monsterraeder mit gluehenden Sternenfelgen) ----------
  function buildWheel(name, x, z, side) {
    const wheel = new THREE.Group();
    wheel.name = name;

    // Reifen-Karkasse
    const tireGeo = new THREE.CylinderGeometry(0.86, 0.86, 0.78, 48, 1);
    tireGeo.rotateZ(Math.PI / 2);
    wheel.add(mesh(tireGeo, mats.rubber, 'Tire'));

    // Seitenwangen-Wulste
    for (const s of [-1, 1]) {
      const sw = mesh(new THREE.TorusGeometry(0.68, 0.18, 10, 36), mats.rubber);
      sw.rotation.y = Math.PI / 2;
      sw.position.x = s * 0.33;
      wheel.add(sw);
    }

    // Profilbloecke (zwei Fischgraten-Reihen, merged)
    const blockBase = new THREE.BoxGeometry(0.34, 0.14, 0.22);
    const dummy = new THREE.Object3D();
    const blockGeos = [];
    const treadCount = 22;
    for (let i = 0; i < treadCount; i++) {
      const a = (i / treadCount) * Math.PI * 2;
      for (const row of [-1, 1]) {
        const g = blockBase.clone();
        dummy.position.set(row * 0.17, Math.cos(a) * 0.83, Math.sin(a) * 0.83);
        dummy.rotation.set(a, 0, 0);
        dummy.rotateY(row * 0.5);
        dummy.updateMatrix();
        g.applyMatrix4(dummy.matrix);
        blockGeos.push(g);
      }
    }
    wheel.add(mesh(mergeGeometries(blockGeos), mats.rubber, 'Treads'));
    blockGeos.forEach((g) => g.dispose());
    blockBase.dispose();

    // Felgenbett
    wheel.add(cylinder(0.48, 0.48, 0.66, 24, mats.rimDark, 0, 0, 0, { axis: 'x', name: 'RimBarrel' }));

    // Felgenscheibe (ragt aus der Reifen-Seitenflaeche heraus)
    const faceX = side * 0.37;
    wheel.add(cylinder(0.5, 0.5, 0.08, 24, mats.rimDark, faceX, 0, 0, { axis: 'x' }));

    // 6 gluehende Speichen (Stern-Muster), extrudierte Trapeze
    const spokeShape = new THREE.Shape();
    spokeShape.moveTo(0.15, -0.09);
    spokeShape.lineTo(0.49, -0.055);
    spokeShape.lineTo(0.49, 0.055);
    spokeShape.lineTo(0.15, 0.09);
    spokeShape.closePath();
    const spokeBase = new THREE.ExtrudeGeometry(spokeShape, { depth: 0.06, bevelEnabled: false });
    const spokeGeos = [];
    for (let i = 0; i < 6; i++) {
      const g = spokeBase.clone();
      g.rotateY(Math.PI / 2); // Dicke entlang X, Speiche in der ZY-Ebene
      g.rotateX((i / 6) * Math.PI * 2);
      g.translate(faceX + side * 0.06 - 0.03, 0, 0);
      spokeGeos.push(g);
    }
    wheel.add(mesh(mergeGeometries(spokeGeos), mats.rimGlow, 'Spokes'));
    spokeGeos.forEach((g) => g.dispose());
    spokeBase.dispose();

    // Gluehende Felgenringe
    const ringOuter = mesh(new THREE.TorusGeometry(0.48, 0.034, 8, 40), mats.rimGlow);
    ringOuter.rotation.y = Math.PI / 2;
    ringOuter.position.x = faceX + side * 0.07;
    wheel.add(ringOuter);
    const ringInner = mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 24), mats.rimGlow);
    ringInner.rotation.y = Math.PI / 2;
    ringInner.position.x = faceX + side * 0.08;
    wheel.add(ringInner);

    // Nabe + Messing-Mutter
    wheel.add(cylinder(0.17, 0.17, 0.18, 12, mats.rimDark, faceX + side * 0.1, 0, 0, { axis: 'x' }));
    wheel.add(cylinder(0.09, 0.09, 0.1, 6, mats.brass, faceX + side * 0.21, 0, 0, { axis: 'x' }));

    // Glow an der Nabe (Position rotationsinvariant, folgt dem Rad)
    addGlowSprite(wheel, faceX + side * 0.26, 0, 0, 0xff5a00, 1.2, 0.3);

    wheel.position.set(x, WHEEL_RADIUS, z);
    wheel.userData = { isWheel: true, radius: WHEEL_RADIUS, spinAxis: 'x', side };
    return wheel;
  }

  const wheelDefs = [
    ['Wheel_FL', TRACK_X, FRONT_AXLE_Z, 1],
    ['Wheel_FR', -TRACK_X, FRONT_AXLE_Z, -1],
    ['Wheel_RL', TRACK_X, REAR_AXLE_Z, 1],
    ['Wheel_RR', -TRACK_X, REAR_AXLE_Z, -1],
  ];
  for (const [name, x, z, side] of wheelDefs) {
    const w = buildWheel(name, x, z, side);
    wheels.push(w);
    root.add(w);
  }

  // ---------- Kotfluegel (extrudierte Bogenplatten) ----------
  function buildFender(x, z, side) {
    const g = new THREE.Group();
    g.name = 'Fender';
    const outerR = 1.18;
    const innerR = 0.98;
    const width = 0.94;

    const shape = new THREE.Shape();
    const a0 = THREE.MathUtils.degToRad(20);
    const a1 = THREE.MathUtils.degToRad(160);
    shape.absarc(0, 0, outerR, a0, a1, false);
    shape.absarc(0, 0, innerR, a1, a0, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 32,
    });
    geo.rotateY(Math.PI / 2); // Breite entlang X, Bogen in der ZY-Ebene
    geo.translate(-width / 2, 0, 0);

    const shell = mesh(geo, fenderMat);
    shell.position.set(x, WHEEL_RADIUS, z);
    g.add(shell);

    // Nietenbogen auf der Aussenseite
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = THREE.MathUtils.degToRad(25 + (i / 8) * 130);
      pts.push([
        x + side * (width / 2 + 0.01),
        WHEEL_RADIUS + Math.sin(a) * (outerR - 0.07),
        z - Math.cos(a) * (outerR - 0.07),
      ]);
    }
    g.add(mesh(rivetGeometry(pts, 0.032), mats.armorDark));
    return g;
  }
  body.add(buildFender(TRACK_X, FRONT_AXLE_Z, 1));
  body.add(buildFender(-TRACK_X, FRONT_AXLE_Z, -1));
  body.add(buildFender(TRACK_X, REAR_AXLE_Z, 1));
  body.add(buildFender(-TRACK_X, REAR_AXLE_Z, -1));

  // ---------- Rumpf ----------
  body.add(rbox(1.9, 0.6, 4.1, mats.armorDark, 0, 1.2, 0, { radius: 0.08, segments: 3, name: 'Hull' }));
  // Verbindungselemente Bug/Heck
  body.add(rbox(1.8, 0.55, 0.7, mats.armorDark, 0, 1.0, 2.4, { rx: 0.2, radius: 0.06 }));
  body.add(rbox(1.9, 0.55, 0.55, mats.armorDark, 0, 1.0, -2.45, { radius: 0.06 }));

  // Seiten-Schuerzen mit Lava-Rissen zwischen den Raedern
  for (const s of [-1, 1]) {
    body.add(rbox(0.08, 0.5, 1.5, mats.lavaSide, s * 0.99, 1.25, 0, { radius: 0.02, name: 'SideSkirt' }));
    const rows = rivetLineZ(s * 1.01, 1.52, -0.65, 0.65, 6).concat(rivetLineZ(s * 1.01, 0.98, -0.65, 0.65, 6));
    body.add(mesh(rivetGeometry(rows, 0.026), mats.armorDark));
    // Trittstufe
    body.add(rbox(0.42, 0.07, 0.9, mats.iron, s * 1.06, 0.62, 0, { plain: true }));
  }
  // Auspuffrohr links zwischen den Raedern
  body.add(cylinder(0.06, 0.06, 1.1, 10, mats.iron, 1.02, 1.02, 0, { axis: 'z' }));
  body.add(cylinder(0.08, 0.08, 0.07, 10, mats.brassDark, 1.02, 1.02, 0.58, { axis: 'z' }));

  // ---------- Bug: Panzer-"Schnauze" mit Gesicht ----------
  const snout = new THREE.Group();
  snout.name = 'Snout';

  // abgerundete Panzerkuppel
  const dome = mesh(new THREE.SphereGeometry(1, 40, 28), domeMat, 'SnoutDome');
  dome.scale.set(SNOUT.rx, SNOUT.ry, SNOUT.rz);
  dome.position.set(SNOUT.cx, SNOUT.cy, SNOUT.cz);
  snout.add(dome);

  // Nietenbogen ueber die Stirn (auf der Ellipsoid-Oberflaeche)
  const foreheadRivets = [];
  for (let i = 0; i < 9; i++) {
    const x = -0.72 + (i / 8) * 1.44;
    const y = 2.3 - 0.26 * (x / 0.72) ** 2;
    foreheadRivets.push([x, y, snoutSurfaceZ(x, y) + 0.01]);
  }
  snout.add(mesh(rivetGeometry(foreheadRivets, 0.03), mats.iron));

  // Panzerbraue ueber den Augen
  snout.add(rbox(1.9, 0.16, 0.4, mats.armorDark, 0, 2.18, 2.28, { rx: 0.5, radius: 0.05, name: 'Brow' }));
  const browRivets = [];
  for (let i = 0; i < 7; i++) browRivets.push([-0.72 + (i / 6) * 1.44, 2.22, 2.44]);
  snout.add(mesh(rivetGeometry(browRivets, 0.026), mats.iron));

  // Stirn-Grat (Plattennaht ueber der Kuppel)
  snout.add(rbox(0.26, 0.55, 0.12, mats.armorDark, 0, 2.3, 2.2, { rx: 0.55, radius: 0.03 }));

  // Augen: schraeg gestellte, extrudierte Leucht-Schlitze (zornig)
  const eyeShape = new THREE.Shape();
  eyeShape.moveTo(0, 0);
  eyeShape.lineTo(0.52, 0.09);
  eyeShape.lineTo(0.52, 0.23);
  eyeShape.lineTo(0, 0.13);
  eyeShape.closePath();
  const eyeGeo = new THREE.ExtrudeGeometry(eyeShape, { depth: 0.08, bevelEnabled: false });
  // dunkle Augenpartie (Masken-Platte) hinter beiden Augen
  snout.add(rbox(1.75, 0.52, 0.08, mats.armorDark, 0, 1.84, 2.5, { plain: true, name: 'EyeMask' }));
  for (const s of [-1, 1]) {
    const eye = mesh(eyeGeo, mats.headlight, 'Headlight');
    eye.position.set(s * 0.14, 1.7, 2.64);
    eye.rotation.y = s * 0.3;
    if (s === -1) eye.scale.x = -1;
    snout.add(eye);
    addGlowSprite(effects, s * 0.45, 1.81, 2.82, 0xff9a30, 0.55, 0.22);
  }

  // Nasengrat zwischen den Augen
  snout.add(rbox(0.14, 0.36, 0.2, mats.armorDark, 0, 1.92, 2.58, { rx: 0.2, radius: 0.03 }));

  // Maul/Kinn mit Lava-Rissen unter den Augen
  snout.add(rbox(1.75, 0.55, 0.75, mats.lava, 0, 1.34, 2.38, { rx: -0.45, radius: 0.08, segments: 3, name: 'Muzzle' }));

  // Wangenplatten mit Lava-Rissen
  for (const s of [-1, 1]) {
    snout.add(rbox(0.18, 0.65, 1.0, mats.lavaSide, s * 1.03, 1.59, 2.02, { ry: -s * 0.35, rz: s * 0.15, radius: 0.05 }));
  }
  body.add(snout);

  // ---------- Bug: Panzer-Pflug ----------
  const plow = new THREE.Group();
  plow.name = 'Plow';

  // gluehende Grill-Flaeche hinter den Lamellen
  const grillGlow = mesh(new THREE.PlaneGeometry(2.45, 0.95), mats.lavaGlow);
  grillGlow.position.set(0, 0.78, 3.06);
  grillGlow.rotation.x = -0.15;
  plow.add(grillGlow);

  // 7 dicke Lamellen mit gerundeten Enden
  for (let i = 0; i < 7; i++) {
    const x = -1.05 + i * 0.35;
    plow.add(rbox(0.2, 0.95, 0.24, mats.armorDark, x, 0.78, 3.02, { rx: -0.15, radius: 0.03, segments: 3 }));
  }

  // gluehende Unterkante
  plow.add(rbox(2.45, 0.08, 0.14, mats.lavaGlow, 0, 0.32, 3.1, { rx: -0.15, radius: 0.03 }));

  // Oberer Querträger + Eckzacken
  plow.add(rbox(2.55, 0.14, 0.3, mats.armor, 0, 1.28, 2.94, { rx: -0.15, radius: 0.05 }));
  for (const s of [-1, 1]) {
    const spike = mesh(new THREE.ConeGeometry(0.07, 0.22, 6), mats.iron);
    spike.position.set(s * 1.18, 1.44, 2.9);
    plow.add(spike);
    // Abschlepphaken
    const hook = mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16), mats.brass);
    hook.position.set(s * 0.75, 0.5, 3.06);
    hook.rotation.x = Math.PI / 2;
    plow.add(hook);
    // Seitenfluegel
    plow.add(rbox(0.18, 0.95, 0.75, mats.armor, s * 1.32, 0.8, 2.76, { ry: -s * 0.55, radius: 0.06 }));
  }

  // Unterfahrschutz
  plow.add(rbox(2.3, 0.12, 0.85, mats.iron, 0, 0.38, 2.69, { rx: 0.35, radius: 0.03 }));
  body.add(plow);

  // ---------- Kessel ----------
  const boiler = new THREE.Group();
  boiler.name = 'Boiler';

  const drumGeo = new THREE.CylinderGeometry(BOILER_R, BOILER_R, BOILER_L, 48, 1);
  drumGeo.rotateX(Math.PI / 2);
  const drum = mesh(drumGeo, mats.lavaBoiler, 'BoilerDrum');
  drum.position.set(0, BOILER_Y, BOILER_Z);
  boiler.add(drum);

  // Kesseldekel (abgeflacht, damit sie nicht ueber Schnauze/Fahrerhaus ragen)
  const capFrontGeo = new THREE.SphereGeometry(BOILER_R, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  capFrontGeo.rotateX(Math.PI / 2);
  const capFront = mesh(capFrontGeo, mats.armor, 'BoilerCapFront');
  capFront.scale.set(1, 0.5, 0.55);
  capFront.position.set(0, BOILER_Y, BOILER_Z + BOILER_L / 2);
  boiler.add(capFront);

  const capRearGeo = new THREE.SphereGeometry(BOILER_R, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  capRearGeo.rotateX(-Math.PI / 2);
  const capRear = mesh(capRearGeo, mats.armor, 'BoilerCapRear');
  capRear.scale.set(1, 0.5, 0.6);
  capRear.position.set(0, BOILER_Y, BOILER_Z - BOILER_L / 2);
  boiler.add(capRear);

  // Breite Nietenbaender
  for (const bz of [1.0, 0.3, -0.4]) {
    boiler.add(cylinder(BOILER_R + 0.04, BOILER_R + 0.04, 0.16, 48, mats.iron, 0, BOILER_Y, bz, { axis: 'z' }));
    const ringPts = rivetRingZ(0, BOILER_Y, bz + 0.06, BOILER_R + 0.07, 18).concat(
      rivetRingZ(0, BOILER_Y, bz - 0.06, BOILER_R + 0.07, 18)
    );
    boiler.add(mesh(rivetGeometry(ringPts, 0.028), mats.armorDark));
  }

  // Gepanzerter Sockel fuer die Schornsteine (sitzt auf der Trommel-Oberseite)
  boiler.add(rbox(1.1, 0.25, 1.0, mats.armorDark, 0, 2.98, 0.95, { radius: 0.06, name: 'StackBase' }));
  const baseRivets = [];
  for (let i = 0; i < 5; i++) baseRivets.push([-0.42 + (i / 4) * 0.84, 3.12, 1.43]);
  boiler.add(mesh(rivetGeometry(baseRivets, 0.026), mats.iron));

  // Panzerplatte zwischen Trommel und Fahrerhaus-Dach
  boiler.add(rbox(1.7, 0.5, 0.12, mats.armor, 0, 2.85, -0.85, { rx: -0.4, radius: 0.04 }));

  // Zwei Messing-Schornsteine mit ausgestellter Muendung
  const stackProfile = [
    new THREE.Vector2(0.125, 0),
    new THREE.Vector2(0.125, 0.4),
    new THREE.Vector2(0.16, 0.46),
    new THREE.Vector2(0.24, 0.56),
    new THREE.Vector2(0.25, 0.68),
    new THREE.Vector2(0.17, 0.68),
  ];
  const stackGeo = new THREE.LatheGeometry(stackProfile, 20);
  for (const sx of [0.32, -0.32]) {
    const stack = mesh(stackGeo, mats.brass, 'Smokestack');
    stack.position.set(sx, 3.1, 0.95);
    boiler.add(stack);
    boiler.add(cylinder(0.21, 0.21, 0.09, 16, mats.brassDark, sx, 3.12, 0.95));
    boiler.add(cylinder(0.16, 0.16, 0.03, 12, mats.iron, sx, 3.76, 0.95));
  }
  body.add(boiler);

  // ---------- Ruecken-Finnen (extrudierte Profile) ----------
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.12, 0.42);
  finShape.lineTo(0.3, 0.48);
  finShape.lineTo(0.5, 0.12);
  finShape.lineTo(0.5, 0);
  finShape.closePath();
  const finBase = new THREE.ExtrudeGeometry(finShape, { depth: 0.16, bevelEnabled: false });

  const finDefs = [
    // z, basisY, hoehenScale
    [0.35, 2.95, 1.3],
    [-0.05, 2.95, 1.5],
    [-0.45, 2.95, 1.35],
    [-1.1, 2.8, 1.2],
    [-1.5, 2.8, 1.1],
    [-1.9, 2.8, 1.0],
  ];
  const finGeos = finDefs.map(([z, baseY, s]) => {
    const g = finBase.clone();
    g.rotateY(Math.PI / 2); // Profil in der ZY-Ebene, Dicke entlang X
    g.scale(1, s, 1);
    g.translate(-0.08, baseY, z);
    return g;
  });
  body.add(mesh(mergeGeometries(finGeos), mats.iron, 'Fins'));
  finGeos.forEach((g) => g.dispose());
  finBase.dispose();

  // ---------- Fahrerhaus ----------
  const cabin = new THREE.Group();
  cabin.name = 'Cabin';
  cabin.add(rbox(1.9, 0.3, 1.6, mats.armorDark, 0, 1.55, -1.75, { radius: 0.05 }));
  cabin.add(rbox(2.1, 1.15, 1.7, mats.armor, 0, 2.15, -1.75, { radius: 0.08, segments: 3, name: 'CabinBody' }));
  cabin.add(rbox(2.24, 0.14, 1.84, mats.armorDark, 0, 2.79, -1.75, { radius: 0.05, name: 'CabinRoof' }));

  // Dach-Nietenreihen
  const roofRivets = [];
  for (let i = 0; i < 6; i++) {
    const z = -1.05 - i * 0.28;
    roofRivets.push([1.0, 2.87, z]);
    roofRivets.push([-1.0, 2.87, z]);
  }
  cabin.add(mesh(rivetGeometry(roofRivets, 0.026), mats.iron));

  // Windschutzscheibe (geneigt) mit Rahmen
  cabin.add(rbox(1.85, 0.8, 0.08, mats.armorDark, 0, 2.33, -0.87, { rx: -0.5, plain: true }));
  cabin.add(rbox(1.65, 0.62, 0.06, mats.glass, 0, 2.33, -0.83, { rx: -0.5, plain: true, name: 'Windshield' }));

  // Seitenfenster + Lava-Paneler darunter
  for (const s of [-1, 1]) {
    cabin.add(rbox(0.06, 0.46, 1.0, mats.armorDark, s * 1.04, 2.33, -1.75, { plain: true }));
    cabin.add(rbox(0.05, 0.34, 0.85, mats.glass, s * 1.07, 2.33, -1.75, { plain: true }));
    cabin.add(rbox(0.08, 0.42, 1.4, mats.armorDark, s * 1.06, 1.85, -1.75, { radius: 0.02 }));
    const cabSideRivets = rivetLineZ(s * 1.08, 2.02, -2.3, -1.2, 5).concat(rivetLineZ(s * 1.08, 1.68, -2.3, -1.2, 5));
    cabin.add(mesh(rivetGeometry(cabSideRivets, 0.024), mats.iron));
  }

  // Front-Nietenreihe unter der Scheibe
  const cabFrontRivets = [];
  for (let i = 0; i < 6; i++) cabFrontRivets.push([-0.8 + (i / 5) * 1.6, 1.75, -0.83]);
  cabin.add(mesh(rivetGeometry(cabFrontRivets, 0.024), mats.iron));

  // Heckplatte mit Lava-Rissen
  cabin.add(rbox(2.05, 0.9, 0.14, mats.lava, 0, 2.05, -2.63, { radius: 0.04, name: 'RearPlate' }));
  body.add(cabin);

  // ---------- Heck: Stossstange, Rueckleuchten, Auspuffe ----------
  const rear = new THREE.Group();
  rear.name = 'Rear';
  rear.add(rbox(2.35, 0.2, 0.32, mats.iron, 0, 0.7, -2.72, { radius: 0.05, name: 'RearBumper' }));
  for (const s of [-1, 1]) {
    rear.add(rbox(0.2, 0.12, 0.07, mats.taillight, s * 0.85, 1.65, -2.71, { plain: true, name: 'Taillight' }));
    addGlowSprite(effects, s * 0.85, 1.65, -2.8, 0xff2a00, 0.35, 0.4);
    rear.add(cylinder(0.06, 0.07, 0.9, 10, mats.iron, s * 0.95, 1.85, -2.4));
    rear.add(cylinder(0.09, 0.09, 0.07, 10, mats.brassDark, s * 0.95, 2.32, -2.4));
  }
  body.add(rear);

  // ---------- Effekte: Heckfeuer, Rauch, Glut ----------
  const fireGroup = new THREE.Group();
  fireGroup.name = 'Fire';
  fireGroup.position.set(0, 2.7, -2.55);
  const flameColors = [0xff3d00, 0xff5a00, 0xff7a00, 0xffa040];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: flameColors[i % flameColors.length],
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const geo = new THREE.ConeGeometry(0.15 + Math.random() * 0.13, 0.7 + Math.random() * 0.6, 7, 1, true);
    const flame = new THREE.Mesh(geo, mat);
    flame.position.set((Math.random() - 0.5) * 1.2, Math.random() * 0.3, (Math.random() - 0.5) * 0.3);
    flame.rotation.z = (Math.random() - 0.5) * 0.6;
    flame.userData.phase = Math.random() * Math.PI * 2;
    flame.userData.speed = 6 + Math.random() * 6;
    fireGroup.add(flame);
    flames.push(flame);
  }
  effects.add(fireGroup);

  fireGlow = addGlowSprite(effects, 0, 2.95, -2.75, 0xff5a00, 4.0, 0.6);
  fireLight = new THREE.PointLight(0xff5a00, 14, 10, 2);
  fireLight.position.set(0, 3.0, -3.0);
  effects.add(fireLight);

  function createSmokeSystem(origin) {
    const count = 22;
    const positions = new Float32Array(count * 3);
    const seeds = [];
    for (let i = 0; i < count; i++) {
      seeds.push({
        life: Math.random(),
        speed: 0.12 + Math.random() * 0.1,
        driftX: (Math.random() - 0.5) * 0.25,
        driftZ: (Math.random() - 0.5) * 0.25,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: smokeTex, color: 0xc0c0c8, size: 0.45, transparent: true,
      opacity: 0.2, depthWrite: false, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    effects.add(points);
    return { points, seeds, origin, positions, geo };
  }
  smokeSystems.push(createSmokeSystem(new THREE.Vector3(0.32, 3.9, 0.95)));
  smokeSystems.push(createSmokeSystem(new THREE.Vector3(-0.32, 3.9, 0.95)));

  function createEmberSystem() {
    const count = 30;
    const positions = new Float32Array(count * 3);
    const seeds = [];
    for (let i = 0; i < count; i++) {
      seeds.push({
        life: Math.random(),
        speed: 0.35 + Math.random() * 0.3,
        driftX: (Math.random() - 0.5) * 0.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: glowTex, color: 0xff7a1a, size: 0.1, transparent: true,
      opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    effects.add(points);
    return { points, seeds, positions, geo, origin: new THREE.Vector3(0, 2.8, -2.65) };
  }
  emberSystem = createEmberSystem();

  // ---------- Zusammenbau ----------
  root.add(chassis, body, effects);

  // Schatten nur fuer opake Meshes
  root.traverse((obj) => {
    if (obj.isMesh) {
      const transparent = obj.material && obj.material.transparent;
      obj.castShadow = !transparent;
      obj.receiveShadow = !transparent;
    }
  });

  // ---------- Animation ----------
  function update(dt, t) {
    // Lava pulsiert
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 5.7);
    for (const { mat, base } of lavaMats) {
      mat.emissiveIntensity = base * pulse;
    }
    mats.rimGlow.emissiveIntensity = 1.0 + 0.2 * Math.sin(t * 3.1);

    // Feuer flackert
    const flicker = 0.7 + 0.3 * Math.sin(t * 13.7) * Math.sin(t * 7.1) + 0.12 * Math.sin(t * 31.3);
    if (fireLight) fireLight.intensity = 14 * Math.max(0.35, flicker);
    if (fireGlow) fireGlow.material.opacity = 0.5 + 0.15 * flicker;
    for (const flame of flames) {
      const s = 0.75 + 0.4 * Math.abs(Math.sin(t * flame.userData.speed + flame.userData.phase));
      flame.scale.set(1, s, 1);
      flame.material.opacity =
        0.35 + 0.25 * Math.abs(Math.sin(t * flame.userData.speed * 0.7 + flame.userData.phase));
    }

    // Rauch aus den Schornsteinen
    for (const sys of smokeSystems) {
      const pos = sys.positions;
      for (let i = 0; i < sys.seeds.length; i++) {
        const seed = sys.seeds[i];
        seed.life += dt * seed.speed;
        if (seed.life > 1) seed.life -= 1;
        const l = seed.life;
        pos[i * 3] = sys.origin.x + seed.driftX * l + Math.sin(l * 5 + seed.phase) * 0.12;
        pos[i * 3 + 1] = sys.origin.y + l * 1.7;
        pos[i * 3 + 2] = sys.origin.z + seed.driftZ * l;
      }
      sys.geo.attributes.position.needsUpdate = true;
    }

    // Glut-Funken am Heck
    if (emberSystem) {
      const pos = emberSystem.positions;
      for (let i = 0; i < emberSystem.seeds.length; i++) {
        const seed = emberSystem.seeds[i];
        seed.life += dt * seed.speed;
        if (seed.life > 1) seed.life -= 1;
        const l = seed.life;
        pos[i * 3] = emberSystem.origin.x + seed.driftX * l + Math.sin(l * 9 + seed.phase) * 0.15;
        pos[i * 3 + 1] = emberSystem.origin.y + l * 1.9;
        pos[i * 3 + 2] = emberSystem.origin.z + Math.cos(l * 7 + seed.phase) * 0.15;
      }
      emberSystem.geo.attributes.position.needsUpdate = true;
    }
  }

  // ---------- Oeffentliche Schnittstelle ----------
  root.userData = {
    wheels,
    effects,
    materials: mats,
    update,
    specs: {
      length: 6.3,
      width: 3.6,
      height: 3.95,
      wheelRadius: WHEEL_RADIUS,
      wheelbase: FRONT_AXLE_Z - REAR_AXLE_Z,
      forwardAxis: '+Z',
      upAxis: '+Y',
    },
  };

  return root;
}
