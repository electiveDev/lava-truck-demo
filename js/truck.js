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
// Lava Truck – prozedurales 3D-Fahrzeugmodell (Three.js), Nachbau der
// Referenzcollage: kantiger Panzer-Kopf mit großen gelben Augen und
// Reißzahn-Maul, nietenbesetzter Kessel mit organischen Lava-Adern, zwei
// Messing-Schornsteine, Messing-Finnen auf dem Ruecken, kantiges Fahrerhaus,
// Heckfeuer mit Heck-Gitter und vier massive Raeder mit gluehenden Sternenfelgen.
//
// Proportionen nach technischer Referenz: Laenge 5,60 m, Breite ~2,3-2,4 m.
// Achsen: +Z = vorne, +Y = oben, +X = links.
// Schnittstelle (root.userData): wheels, effects, update(dt, t), materials, specs
// ---------------------------------------------------------------------------

const WHEEL_RADIUS = 0.6;
const WHEEL_WIDTH = 0.44;
const TRACK_X = 0.92;
const FRONT_AXLE_Z = 1.55;
const REAR_AXLE_Z = -1.55;

const BOILER_R = 0.8;
const BOILER_L = 2.3;
const BOILER_Y = 1.62;
const BOILER_Z = 0.15;
// Trommel: z -1.0 .. 1.3, Oberseite y = 2.42

const HEAD_LIFT = 0.1; // Kopf leicht angehoben (Augen ueber Kotfluegel-Linie)

export function createLavaTruck() {
  const root = new THREE.Group();
  root.name = 'LavaTruck';

  // ---------- Texturen ----------
  const lavaTex = createLavaTextures();
  const metalRough = createMetalRoughnessTexture();
  const glowTex = createGlowTexture();
  const smokeTex = createSmokeTexture();

  function lavaMaterial(repeatX = 1, repeatY = 1, emissiveIntensity = 1.5) {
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
      metalness: 0.4,
      roughness: 0.6,
    });
  }

  // ---------- Materialien ----------
  const mats = {
    armor: new THREE.MeshStandardMaterial({
      color: 0x332f2b, metalness: 0.45, roughness: 0.6, roughnessMap: metalRough,
    }),
    armorDark: new THREE.MeshStandardMaterial({
      color: 0x26241f, metalness: 0.5, roughness: 0.65, roughnessMap: metalRough,
    }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1a1815, metalness: 0.6, roughness: 0.55 }),
    brass: new THREE.MeshStandardMaterial({ color: 0x9a7b3f, metalness: 0.9, roughness: 0.35 }),
    brassDark: new THREE.MeshStandardMaterial({ color: 0x6b5527, metalness: 0.85, roughness: 0.45 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x121212, metalness: 0.0, roughness: 0.95 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x1e1c1a, metalness: 0.5, roughness: 0.55 }),
    rimGlow: new THREE.MeshStandardMaterial({
      color: 0x1a0d05, emissive: 0xff5a00, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.45,
    }),
    eyeGlow: new THREE.MeshStandardMaterial({
      color: 0x1a1206, emissive: 0xffbf2e, emissiveIntensity: 1.6, side: THREE.DoubleSide,
    }),
    pupil: new THREE.MeshStandardMaterial({ color: 0x080604, metalness: 0.2, roughness: 0.4 }),
    taillight: new THREE.MeshStandardMaterial({
      color: 0x1a0a0a, emissive: 0xff2a00, emissiveIntensity: 2.5,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x0a0908, metalness: 0.0, roughness: 0.95, emissive: 0xff6a00, emissiveIntensity: 0.0,
    }),
    lava: lavaMaterial(1, 1, 1.5),
    lavaBoiler: lavaMaterial(1.5, 1, 1.7),
    lavaSide: lavaMaterial(1, 1, 1.4),
    lavaGlow: new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: 0xff5e00, emissiveIntensity: 1.3,
    }),
  };

  // Kotfluegel: dunkles Metall ohne roughnessMap (verzerrte Extrude-UVs)
  const fenderMat = new THREE.MeshStandardMaterial({
    color: 0x2e2c28, metalness: 0.4, roughness: 0.7,
  });

  // Kronen-Schale: facettiert (Flat Shading) fuer kantige Panzer-Optik
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x332f2b, metalness: 0.45, roughness: 0.6, roughnessMap: metalRough,
    flatShading: true, side: THREE.DoubleSide,
  });

  const lavaMats = [
    { mat: mats.lava, base: 1.5 },
    { mat: mats.lavaBoiler, base: 1.7 },
    { mat: mats.lavaSide, base: 1.4 },
    { mat: mats.lavaGlow, base: 1.3 },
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
      : new RoundedBoxGeometry(w, h, d, options.segments || 2, options.radius || 0.03);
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

  // Reißzahn: vierseitige Pyramide (Kegel mit 4 Segmenten)
  function tooth(x, y, z, size, pointingDown) {
    const geo = new THREE.ConeGeometry(size, size * 2.2, 4);
    const m = mesh(geo, mats.iron);
    m.position.set(x, y, z);
    m.rotation.y = Math.PI / 4;
    if (pointingDown) m.rotation.x = Math.PI;
    return m;
  }

  // Nieten als eine einzige merged Geometry (ein Draw Call)
  function rivetGeometry(positions, radius = 0.024) {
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
  chassis.add(rbox(1.2, 0.22, 3.6, mats.iron, 0, 0.62, 0, { radius: 0.05, name: 'Frame' }));
  chassis.add(cylinder(0.07, 0.07, 2.2, 10, mats.iron, 0, WHEEL_RADIUS, FRONT_AXLE_Z, { axis: 'x', name: 'AxleFront' }));
  chassis.add(cylinder(0.07, 0.07, 2.2, 10, mats.iron, 0, WHEEL_RADIUS, REAR_AXLE_Z, { axis: 'x', name: 'AxleRear' }));
  chassis.add(cylinder(0.13, 0.13, 0.28, 10, mats.armorDark, 0, WHEEL_RADIUS, FRONT_AXLE_Z, { axis: 'x' }));
  chassis.add(cylinder(0.13, 0.13, 0.28, 10, mats.armorDark, 0, WHEEL_RADIUS, REAR_AXLE_Z, { axis: 'x' }));
  chassis.add(cylinder(0.045, 0.045, 2.8, 8, mats.iron, 0, WHEEL_RADIUS, 0, { axis: 'z', name: 'DriveShaft' }));

  // ---------- Raeder (massiv, mit gluehenden Sternenfelgen) ----------
  function buildWheel(name, x, z, side) {
    const wheel = new THREE.Group();
    wheel.name = name;

    // Reifen-Karkasse
    const tireGeo = new THREE.CylinderGeometry(0.57, 0.57, WHEEL_WIDTH, 36, 1);
    tireGeo.rotateZ(Math.PI / 2);
    wheel.add(mesh(tireGeo, mats.rubber, 'Tire'));

    // Seitenwangen-Wulste
    for (const s of [-1, 1]) {
      const sw = mesh(new THREE.TorusGeometry(0.45, 0.12, 8, 28), mats.rubber);
      sw.rotation.y = Math.PI / 2;
      sw.position.x = s * 0.18;
      wheel.add(sw);
    }

    // Grobe Profilbloecke (zwei Fischgraten-Reihen, merged)
    const blockBase = new THREE.BoxGeometry(0.22, 0.1, 0.15);
    const dummy = new THREE.Object3D();
    const blockGeos = [];
    const treadCount = 16;
    for (let i = 0; i < treadCount; i++) {
      const a = (i / treadCount) * Math.PI * 2;
      for (const row of [-1, 1]) {
        const g = blockBase.clone();
        dummy.position.set(row * 0.11, Math.cos(a) * 0.54, Math.sin(a) * 0.54);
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
    wheel.add(cylinder(0.32, 0.32, 0.38, 18, mats.rimDark, 0, 0, 0, { axis: 'x', name: 'RimBarrel' }));

    // Felgenscheibe
    const faceX = side * 0.23;
    wheel.add(cylinder(0.34, 0.34, 0.06, 18, mats.rimDark, faceX, 0, 0, { axis: 'x' }));

    // 5 gluehende Speichen (Stern-Muster)
    const spokeShape = new THREE.Shape();
    spokeShape.moveTo(0.1, -0.06);
    spokeShape.lineTo(0.32, -0.04);
    spokeShape.lineTo(0.32, 0.04);
    spokeShape.lineTo(0.1, 0.06);
    spokeShape.closePath();
    const spokeBase = new THREE.ExtrudeGeometry(spokeShape, { depth: 0.045, bevelEnabled: false });
    const spokeGeos = [];
    for (let i = 0; i < 5; i++) {
      const g = spokeBase.clone();
      g.rotateY(Math.PI / 2);
      g.rotateX((i / 5) * Math.PI * 2);
      g.translate(faceX + side * 0.045 - 0.0225, 0, 0);
      spokeGeos.push(g);
    }
    wheel.add(mesh(mergeGeometries(spokeGeos), mats.rimGlow, 'Spokes'));
    spokeGeos.forEach((g) => g.dispose());
    spokeBase.dispose();

    // Gluehender Aussenring
    const ringOuter = mesh(new THREE.TorusGeometry(0.32, 0.026, 8, 32), mats.rimGlow);
    ringOuter.rotation.y = Math.PI / 2;
    ringOuter.position.x = faceX + side * 0.05;
    wheel.add(ringOuter);

    // Nabe + Messing-Mutter
    wheel.add(cylinder(0.11, 0.11, 0.12, 10, mats.rimDark, faceX + side * 0.07, 0, 0, { axis: 'x' }));
    wheel.add(cylinder(0.06, 0.06, 0.07, 6, mats.brass, faceX + side * 0.15, 0, 0, { axis: 'x' }));

    // Glow an der Nabe
    addGlowSprite(wheel, faceX + side * 0.19, 0, 0, 0xff5a00, 0.7, 0.15);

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

  // ---------- Kotfluegel (extrudierte Bogenplatten, flach ueber dem Rad) ----------
  function buildFender(x, z, side) {
    const g = new THREE.Group();
    g.name = 'Fender';
    const outerR = 0.8;
    const innerR = 0.64;
    const width = 0.5;

    const shape = new THREE.Shape();
    const a0 = THREE.MathUtils.degToRad(20);
    const a1 = THREE.MathUtils.degToRad(160);
    shape.absarc(0, 0, outerR, a0, a1, false);
    shape.absarc(0, 0, innerR, a1, a0, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 28,
    });
    geo.rotateY(Math.PI / 2);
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
        WHEEL_RADIUS + Math.sin(a) * (outerR - 0.05),
        z - Math.cos(a) * (outerR - 0.05),
      ]);
    }
    g.add(mesh(rivetGeometry(pts, 0.026), mats.armorDark));
    return g;
  }
  body.add(buildFender(TRACK_X, FRONT_AXLE_Z, 1));
  body.add(buildFender(-TRACK_X, FRONT_AXLE_Z, -1));
  body.add(buildFender(TRACK_X, REAR_AXLE_Z, 1));
  body.add(buildFender(-TRACK_X, REAR_AXLE_Z, -1));

  // ---------- Rumpf ----------
  body.add(rbox(1.4, 0.5, 3.8, mats.armorDark, 0, 0.95, 0, { radius: 0.06, segments: 3, name: 'Hull' }));
  body.add(rbox(1.3, 0.45, 0.6, mats.armorDark, 0, 0.85, 2.1, { rx: 0.2, radius: 0.05 }));
  body.add(rbox(1.4, 0.45, 0.5, mats.armorDark, 0, 0.85, -2.2, { radius: 0.05 }));

  // Seiten-Schuerzen mit Lava-Rissen zwischen den Raedern
  for (const s of [-1, 1]) {
    body.add(rbox(0.07, 0.4, 1.3, mats.lavaSide, s * 0.72, 0.98, 0, { radius: 0.02, name: 'SideSkirt' }));
    const rows = rivetLineZ(s * 0.74, 1.18, -0.55, 0.55, 5).concat(rivetLineZ(s * 0.74, 0.76, -0.55, 0.55, 5));
    body.add(mesh(rivetGeometry(rows, 0.022), mats.armorDark));
    body.add(rbox(0.3, 0.06, 0.7, mats.iron, s * 0.75, 0.48, 0, { plain: true }));
  }

  // ---------- Kopf: kantige Panzerung mit Gesicht ----------
  //Alle Kopf-Koordinaten sind lokal; die Gruppe wird um HEAD_LIFT angehoben.
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.y = HEAD_LIFT;

  // Facettierte Kronen-Schale (Halbzylinder, Flat Shading = kantige Platten)
  const crownGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.3, 6, 1, true, Math.PI / 2, Math.PI);
  crownGeo.rotateX(Math.PI / 2);
  const crown = mesh(crownGeo, crownMat, 'Crown');
  crown.position.set(0, 1.62, 1.9);
  head.add(crown);

  // Nietenbogen am vorderen Kronenrand
  const crownRivets = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 + 0.25 + (i / 8) * (Math.PI - 0.5);
    crownRivets.push([0.68 * Math.sin(a), 1.62 - 0.68 * Math.cos(a), 2.56]);
  }
  head.add(mesh(rivetGeometry(crownRivets, 0.024), mats.iron));

  // Dünne, hohe Brauenplatten ueber den Augen (nach innen abfallend = zornig)
  for (const s of [-1, 1]) {
    head.add(rbox(0.72, 0.13, 0.3, mats.armorDark, s * 0.42, 1.88, 2.24, {
      rx: 0.35, rz: s * 0.22, ry: s * 0.25, radius: 0.03, name: 'Brow',
    }));
  }
  const browRivets = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) browRivets.push([s * (0.2 + i * 0.22), 1.95, 2.36]);
  }
  head.add(mesh(rivetGeometry(browRivets, 0.022), mats.iron));

  // Dunkle Augenpartie + Sockel (hinter den Augen, mit Abstand)
  head.add(rbox(1.5, 0.48, 0.08, mats.armorDark, 0, 1.46, 2.34, { plain: true, name: 'EyeMask' }));
  for (const s of [-1, 1]) {
    head.add(rbox(0.72, 0.4, 0.1, mats.armorDark, s * 0.4, 1.47, 2.4, { ry: s * 0.32, plain: true }));
  }

  // Stirnplatte: schliesst die Kronen-Oeffnung ueber den Brauen (kein Kessel-Schein)
  head.add(rbox(1.35, 0.55, 0.12, mats.armor, 0, 2.02, 2.38, { rx: -0.35, radius: 0.03, name: 'Forehead' }));
  const foreheadRivets = [];
  for (let i = 0; i < 5; i++) foreheadRivets.push([-0.5 + i * 0.25, 1.86, 2.5]);
  head.add(mesh(rivetGeometry(foreheadRivets, 0.022), mats.iron));

  // Grosse Mandel-Augen mit Pupillenschlitz (tief und weit vorne)
  // WICHTIG: gegen den Uhrzeigersinn wickeln (unten zuerst), sonst bricht
  // die Extrude-Triangulierung und die Augen rendern nicht.
  const eyeShape = new THREE.Shape();
  eyeShape.moveTo(0, 0);
  eyeShape.quadraticCurveTo(0.29, -0.02, 0.57, 0.07);
  eyeShape.quadraticCurveTo(0.63, 0.16, 0.52, 0.18);
  eyeShape.quadraticCurveTo(0.23, 0.21, 0, 0);
  const eyeGeo = new THREE.ExtrudeGeometry(eyeShape, { depth: 0.06, bevelEnabled: false, curveSegments: 12 });
  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(s * 0.16, 1.44, 2.62);
    eyeGroup.rotation.y = s * 0.32;
    const eye = mesh(eyeGeo, mats.eyeGlow, 'Eye');
    if (s === -1) eye.scale.x = -1;
    eyeGroup.add(eye);
    const pupil = mesh(new THREE.BoxGeometry(0.06, 0.24, 0.03), mats.pupil, 'Pupil');
    pupil.position.set(s * 0.36, 0.1, 0.08);
    pupil.rotation.z = s * 0.45;
    eyeGroup.add(pupil);
    head.add(eyeGroup);
    addGlowSprite(effects, s * 0.46, 1.62, 2.8, 0xffc833, 0.6, 0.35);
  }

  // Nasensteg zwischen den Augen
  head.add(rbox(0.16, 0.45, 0.25, mats.armorDark, 0, 1.56, 2.54, { rx: 0.15, radius: 0.03 }));

  // Maulpartie (Oberkiefer)
  head.add(rbox(1.3, 0.3, 0.55, mats.armor, 0, 1.18, 2.42, { rx: 0.25, radius: 0.05, name: 'Muzzle' }));

  // Wangenplatten (hoher, deckt die Kronen-Kanten seitlich ab)
  for (const s of [-1, 1]) {
    head.add(rbox(0.14, 0.95, 0.9, mats.armor, s * 0.66, 1.45, 2.05, {
      ry: -s * 0.35, rz: s * 0.12, radius: 0.04, name: 'Cheek',
    }));
  }
  const cheekRivets = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) cheekRivets.push([s * 0.72, 1.15 + i * 0.3, 2.3]);
  }
  head.add(mesh(rivetGeometry(cheekRivets, 0.022), mats.iron));

  // ---------- Maul mit Reisszaehnen ----------
  const mouth = new THREE.Group();
  mouth.name = 'Mouth';
  mouth.position.z = -0.04;
  mouth.rotation.x = -0.08;

  // Gluehendes Magma hinter den Stäben
  const mouthGlow = mesh(new THREE.PlaneGeometry(1.35, 0.72), mats.lavaGlow);
  mouthGlow.position.set(0, 0.72, 2.56);
  mouth.add(mouthGlow);

  // Kieferplatten
  mouth.add(rbox(1.5, 0.16, 0.35, mats.armorDark, 0, 1.12, 2.6, { rx: 0.1, radius: 0.03 }));
  mouth.add(rbox(1.5, 0.2, 0.4, mats.armorDark, 0, 0.32, 2.58, { rx: -0.1, radius: 0.03 }));
  for (const s of [-1, 1]) {
    mouth.add(rbox(0.14, 0.85, 0.4, mats.armor, s * 0.72, 0.72, 2.55, { ry: -s * 0.3, radius: 0.03 }));
  }

  // Vertikale Stäbe (hinter den Zaehnen)
  for (let i = 0; i < 7; i++) {
    mouth.add(rbox(0.1, 0.72, 0.14, mats.armorDark, -0.54 + i * 0.18, 0.72, 2.66, { plain: true }));
  }

  // Reisszaehne in den Stab-Luecken, vor den Stäben:
  // oben nach unten, unten nach oben
  for (let i = 0; i < 6; i++) {
    mouth.add(tooth(-0.45 + i * 0.18, 1.0, 2.72, 0.11, true));
    mouth.add(tooth(-0.45 + i * 0.18, 0.44, 2.72, 0.1, false));
  }

  // Kinnplatte
  mouth.add(rbox(1.3, 0.2, 0.45, mats.armor, 0, 0.24, 2.45, { rx: -0.25, radius: 0.04 }));

  // Nieten an den Kieferplatten
  const jawRivets = [];
  for (let i = 0; i < 5; i++) {
    jawRivets.push([-0.6 + i * 0.3, 1.16, 2.75]);
    jawRivets.push([-0.6 + i * 0.3, 0.28, 2.75]);
  }
  mouth.add(mesh(rivetGeometry(jawRivets, 0.02), mats.iron));
  head.add(mouth);
  body.add(head);

  // ---------- Kessel ----------
  const boiler = new THREE.Group();
  boiler.name = 'Boiler';

  const drumGeo = new THREE.CylinderGeometry(BOILER_R, BOILER_R, BOILER_L, 40, 1);
  drumGeo.rotateX(Math.PI / 2);
  const drum = mesh(drumGeo, mats.lavaBoiler, 'BoilerDrum');
  drum.position.set(0, BOILER_Y, BOILER_Z);
  boiler.add(drum);

  // Abgeflachte Kesseldekel
  const capFrontGeo = new THREE.SphereGeometry(BOILER_R, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  capFrontGeo.rotateX(Math.PI / 2);
  const capFront = mesh(capFrontGeo, mats.armor, 'BoilerCapFront');
  capFront.scale.set(1, 0.5, 0.5);
  capFront.position.set(0, BOILER_Y, BOILER_Z + BOILER_L / 2);
  boiler.add(capFront);

  const capRearGeo = new THREE.SphereGeometry(BOILER_R, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  capRearGeo.rotateX(-Math.PI / 2);
  const capRear = mesh(capRearGeo, mats.armor, 'BoilerCapRear');
  capRear.scale.set(1, 0.5, 0.5);
  capRear.position.set(0, BOILER_Y, BOILER_Z - BOILER_L / 2);
  boiler.add(capRear);

  // Nietenbaender
  for (const bz of [0.85, 0.15, -0.55]) {
    boiler.add(cylinder(BOILER_R + 0.04, BOILER_R + 0.04, 0.14, 40, mats.iron, 0, BOILER_Y, bz, { axis: 'z' }));
    const ringPts = rivetRingZ(0, BOILER_Y, bz + 0.05, BOILER_R + 0.07, 16).concat(
      rivetRingZ(0, BOILER_Y, bz - 0.05, BOILER_R + 0.07, 16)
    );
    boiler.add(mesh(rivetGeometry(ringPts, 0.022), mats.armorDark));
  }

  // Schornstein-Sockel
  boiler.add(rbox(0.9, 0.22, 0.7, mats.armorDark, 0, 2.48, 0.75, { radius: 0.05, name: 'StackBase' }));
  const baseRivets = [];
  for (let i = 0; i < 4; i++) baseRivets.push([-0.3 + i * 0.2, 2.6, 1.08]);
  boiler.add(mesh(rivetGeometry(baseRivets, 0.02), mats.iron));

  // Zwei kurze, dicke Messing-Schornsteine mit ausgestellter Muendung
  const stackProfile = [
    new THREE.Vector2(0.13, 0),
    new THREE.Vector2(0.13, 0.26),
    new THREE.Vector2(0.17, 0.32),
    new THREE.Vector2(0.23, 0.38),
    new THREE.Vector2(0.24, 0.46),
    new THREE.Vector2(0.16, 0.46),
  ];
  const stackGeo = new THREE.LatheGeometry(stackProfile, 16);
  for (const sx of [0.25, -0.25]) {
    const stack = mesh(stackGeo, mats.brass, 'Smokestack');
    stack.position.set(sx, 2.59, 0.75);
    boiler.add(stack);
    boiler.add(cylinder(0.2, 0.2, 0.08, 12, mats.brassDark, sx, 2.61, 0.75));
    boiler.add(cylinder(0.15, 0.15, 0.03, 10, mats.iron, sx, 3.03, 0.75));
  }
  body.add(boiler);

  // ---------- Messing-Finnen auf dem Ruecken (gross) ----------
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.09, 0.3);
  finShape.lineTo(0.22, 0.36);
  finShape.lineTo(0.36, 0.08);
  finShape.lineTo(0.36, 0);
  finShape.closePath();
  const finBase = new THREE.ExtrudeGeometry(finShape, { depth: 0.1, bevelEnabled: false });

  const finDefs = [
    // z, basisY, hoehenScale
    [0.3, 2.36, 1.4],
    [-0.2, 2.36, 1.6],
    [-0.7, 2.36, 1.4],
    [-1.35, 2.42, 1.25],
    [-1.75, 2.42, 1.1],
    [-2.15, 2.42, 0.95],
  ];
  const finGeos = finDefs.map(([z, baseY, s]) => {
    const g = finBase.clone();
    g.rotateY(Math.PI / 2);
    g.scale(1, s, 1);
    g.translate(-0.05, baseY, z);
    return g;
  });
  body.add(mesh(mergeGeometries(finGeos), mats.brass, 'Fins'));
  finGeos.forEach((g) => g.dispose());
  finBase.dispose();

  // ---------- Fahrerhaus ----------
  const cabin = new THREE.Group();
  cabin.name = 'Cabin';
  cabin.add(rbox(1.4, 0.25, 1.3, mats.armorDark, 0, 1.32, -1.9, { radius: 0.05 }));
  cabin.add(rbox(1.7, 1.0, 1.4, mats.armor, 0, 1.87, -1.9, { radius: 0.06, segments: 3, name: 'CabinBody' }));
  cabin.add(rbox(1.8, 0.12, 1.5, mats.armorDark, 0, 2.43, -1.9, { radius: 0.04, name: 'CabinRoof' }));

  const roofRivets = [];
  for (let i = 0; i < 6; i++) {
    const z = -1.3 - i * 0.24;
    roofRivets.push([0.8, 2.5, z]);
    roofRivets.push([-0.8, 2.5, z]);
  }
  cabin.add(mesh(rivetGeometry(roofRivets, 0.022), mats.iron));

  // Windschutzscheibe (geneigt) mit Rahmen
  cabin.add(rbox(1.55, 0.72, 0.06, mats.armorDark, 0, 2.02, -1.2, { rx: -0.5, plain: true }));
  cabin.add(rbox(1.4, 0.6, 0.07, mats.glass, 0, 2.02, -1.16, { rx: -0.5, plain: true, name: 'Windshield' }));

  // Seitenfenster + Panzerplatten mit Nieten
  for (const s of [-1, 1]) {
    cabin.add(rbox(0.05, 0.42, 0.85, mats.armorDark, s * 0.84, 2.02, -1.9, { plain: true }));
    cabin.add(rbox(0.05, 0.24, 0.55, mats.glass, s * 0.87, 2.02, -1.9, { plain: true }));
    cabin.add(rbox(0.07, 0.4, 1.2, mats.armorDark, s * 0.86, 1.57, -1.9, { radius: 0.02 }));
    const sideRivets = rivetLineZ(s * 0.88, 1.8, -2.4, -1.4, 5).concat(rivetLineZ(s * 0.88, 1.34, -2.4, -1.4, 5));
    cabin.add(mesh(rivetGeometry(sideRivets, 0.02), mats.iron));
  }

  // Front-Nieten unter der Scheibe
  const cabFrontRivets = [];
  for (let i = 0; i < 5; i++) cabFrontRivets.push([-0.6 + i * 0.3, 1.47, -1.14]);
  cabin.add(mesh(rivetGeometry(cabFrontRivets, 0.02), mats.iron));

  // Heckplatte mit Lava-Rissen
  cabin.add(rbox(1.7, 0.85, 0.12, mats.lava, 0, 1.82, -2.62, { radius: 0.03, name: 'RearPlate' }));
  body.add(cabin);

  // ---------- Heck: Gitter, Stossstange, Rueckleuchten, Auspuffe ----------
  const rear = new THREE.Group();
  rear.name = 'Rear';

  // Leuchtendes Heck-Gitter
  const rearGlow = mesh(new THREE.PlaneGeometry(1.2, 0.5), mats.lavaGlow);
  rearGlow.position.set(0, 0.7, -2.72);
  rearGlow.rotation.y = Math.PI;
  rear.add(rearGlow);
  for (let i = 0; i < 5; i++) {
    rear.add(rbox(0.09, 0.5, 0.12, mats.armorDark, -0.4 + i * 0.2, 0.7, -2.78, { plain: true }));
  }
  rear.add(rbox(1.4, 0.12, 0.2, mats.armorDark, 0, 1.0, -2.74, { plain: true }));
  rear.add(rbox(1.4, 0.12, 0.2, mats.armorDark, 0, 0.4, -2.74, { plain: true }));

  // Stossstange
  rear.add(rbox(1.9, 0.18, 0.3, mats.iron, 0, 0.26, -2.75, { radius: 0.04, name: 'RearBumper' }));

  for (const s of [-1, 1]) {
    rear.add(rbox(0.16, 0.1, 0.06, mats.taillight, s * 0.7, 1.28, -2.7, { plain: true, name: 'Taillight' }));
    addGlowSprite(effects, s * 0.7, 1.28, -2.78, 0xff2a00, 0.3, 0.4);
    rear.add(cylinder(0.05, 0.06, 0.7, 8, mats.iron, s * 0.75, 1.52, -2.45));
    rear.add(cylinder(0.08, 0.08, 0.06, 8, mats.brassDark, s * 0.75, 1.9, -2.45));
  }
  body.add(rear);

  // ---------- Effekte: Heckfeuer, Rauch, Glut ----------
  const fireGroup = new THREE.Group();
  fireGroup.name = 'Fire';
  fireGroup.position.set(0, 2.42, -2.75);
  const flameColors = [0xff2a00, 0xff4500, 0xff5e00];
  for (let i = 0; i < 9; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: flameColors[i % flameColors.length],
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const geo = new THREE.ConeGeometry(0.13 + Math.random() * 0.11, 0.6 + Math.random() * 0.6, 7, 1, true);
    const flame = new THREE.Mesh(geo, mat);
    flame.position.set((Math.random() - 0.5) * 1.0, Math.random() * 0.3, (Math.random() - 0.5) * 0.3);
    flame.rotation.z = (Math.random() - 0.5) * 0.6;
    flame.userData.phase = Math.random() * Math.PI * 2;
    flame.userData.speed = 6 + Math.random() * 6;
    fireGroup.add(flame);
    flames.push(flame);
  }
  effects.add(fireGroup);

  fireGlow = addGlowSprite(effects, 0, 2.72, -2.9, 0xff5a00, 2.2, 0.25);
  fireLight = new THREE.PointLight(0xff5a00, 3, 8, 2);
  fireLight.position.set(0, 2.8, -3.5);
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
      map: smokeTex, color: 0xc0c0c8, size: 0.42, transparent: true,
      opacity: 0.18, depthWrite: false, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    effects.add(points);
    return { points, seeds, origin, positions, geo };
  }
  smokeSystems.push(createSmokeSystem(new THREE.Vector3(0.25, 3.15, 0.75)));
  smokeSystems.push(createSmokeSystem(new THREE.Vector3(-0.25, 3.15, 0.75)));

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
      map: glowTex, color: 0xff7a1a, size: 0.09, transparent: true,
      opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    effects.add(points);
    return { points, seeds, positions, geo, origin: new THREE.Vector3(0, 2.52, -2.7) };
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
    mats.rimGlow.emissiveIntensity = 1.3 + 0.25 * Math.sin(t * 3.1);

    // Feuer flackert
    const flicker = 0.7 + 0.3 * Math.sin(t * 13.7) * Math.sin(t * 7.1) + 0.12 * Math.sin(t * 31.3);
    if (fireLight) fireLight.intensity = 3 * Math.max(0.35, flicker);
    if (fireGlow) fireGlow.material.opacity = 0.2 + 0.08 * flicker;
    for (const flame of flames) {
      const s = 0.75 + 0.4 * Math.abs(Math.sin(t * flame.userData.speed + flame.userData.phase));
      flame.scale.set(1, s, 1);
      flame.material.opacity =
        0.16 + 0.14 * Math.abs(Math.sin(t * flame.userData.speed * 0.7 + flame.userData.phase));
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
      length: 5.6,
      width: 2.34,
      height: 3.2,
      wheelRadius: WHEEL_RADIUS,
      wheelbase: FRONT_AXLE_Z - REAR_AXLE_Z,
      forwardAxis: '+Z',
      upAxis: '+Y',
    },
  };

  return root;
}
