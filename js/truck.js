import * as THREE from 'three';
import {
  V, LAVA, arcPlate, beam, box, boxUV, clean, finalize, lathe, lavaRibbon, loft, mergeGeometries,
  mirrorX, plateX, plateY, plateZ, prism, rect, rivet, rock, sweepFender, tint,
} from './geometry.js';
import { createBoilerTextures, createEyeTexture, createSteelTextures } from './textures.js';
import { createParticles } from './effects.js';

// ---------------------------------------------------------------------------
// Lava Truck – Fahrzeugmodell nach der Referenzcollage.
//
// Die Masse sind von der Seitenansicht (links) der Referenz abgenommen und auf
// die Bemassung der technischen Zeichnung skaliert: 5,60 m lang, 2,30 m breit.
// Achsen: +Z = Fahrtrichtung, +Y = oben, +X = links. Boden bei y = 0.
//
// Statische Teile werden pro Material zu einem Mesh gemergt; nur die Raeder
// bleiben eigenstaendig (Lenk- und Rollachse).
// ---------------------------------------------------------------------------

const WHEEL_R = 0.6;
const WHEEL_X = 0.94;
const FRONT_Z = 1.24;
const REAR_Z = -2.05;
const MAX_STEER = 0.35;

const CY = 1.5; // Kesselachse
const BOILER_Z0 = -1.02;
const BOILER_Z1 = 1.32;
const BARREL_R = 0.77;

// Bildpunkte der vergroesserten Seitenansicht -> Fahrzeugkoordinaten
const pz = (px) => (850 - px) * 0.00394;
const py = (y) => (835 - y) * 0.00394;

function rng(seed) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** Sammelt Geometrien je Material; `sym` ergaenzt die gespiegelte Seite. */
class Buckets {
  constructor() {
    this.map = {};
  }

  add(key, ...geos) {
    (this.map[key] ||= []).push(...geos);
  }

  sym(key, ...geos) {
    for (const g of geos) this.add(key, g, mirrorX(g));
  }

  merge(key) {
    return mergeGeometries(this.map[key].map(clean));
  }
}

export function createLavaTruck({ detail = 'high', effects: withEffects = true, lights = true } = {}) {
  const high = detail !== 'low';
  const b = new Buckets();
  const root = new THREE.Group();
  root.name = 'LavaTruck';

  const rivets = (key, list, r = 0.02) => {
    if (high) list.forEach(([p, n]) => b.add(key, rivet(p, n, r)));
  };
  const rivetsSym = (key, list, r) => rivets(key, list.flatMap(([p, n]) =>
    [[p, n], [V(-p.x, p.y, p.z), V(-n.x, n.y, n.z)]]), r);
  const lava = (...g) => b.sym('lava', ...g);

  buildHead();
  buildBoiler();
  buildStacksAndFins();
  buildPlow();
  buildFenders();
  buildFlanks();
  buildCab();
  buildRear();
  buildChassis();

  // ================= Kopf =================
  function buildHead() {
    // Alle Ebenen teilen sich dieselbe keilfoermige Grundriss-Logik:
    // Spalten = Mitte, Wange innen, Ecke, Seite, Anschluss am Kesselring.
    const halves = (key, rows) => b.sym(key, loft(rows));

    // Schwere Brauenplatte mit V-foermiger Unterkante
    halves('steel', [
      [[0, 1.51, 2.1], [0.3, 1.57, 1.98], [0.58, 1.7, 1.78], [0.64, 1.74, 1.66], [0.66, 1.74, 1.46]],
      [[0, 1.49, 2.44], [0.32, 1.56, 2.24], [0.63, 1.70, 1.95], [0.72, 1.76, 1.74], [0.74, 1.76, 1.46]],
      [[0, 1.57, 2.45], [0.325, 1.64, 2.24], [0.64, 1.78, 1.94], [0.73, 1.84, 1.73], [0.75, 1.84, 1.46]],
      [[0, 1.79, 2.13], [0.29, 1.84, 2.0], [0.53, 1.89, 1.76], [0.62, 1.88, 1.64], [0.65, 1.88, 1.46]],
      [[0, 1.65, 1.6], [0.2, 1.65, 1.6], [0.4, 1.65, 1.55], [0.5, 1.7, 1.5], [0.55, 1.75, 1.46]],
    ]);

    // Augenhoehle (zurueckgesetzt, dunkel)
    const socket = (y, inset = 0) => [
      [0, y, 2.24 - inset], [0.3, y, 2.07 - inset], [0.6, y, 1.83 - inset], [0.665, y, 1.7], [0.7, y, 1.46]];
    halves('dark', [socket(1.36), socket(1.8)]);

    // Schnauzenband: laeuft von Wange zu Wange und haengt in der Mitte durch
    halves('steel', [
      [[0, 1.215, 2.1], [0.3, 1.255, 1.95], [0.6, 1.29, 1.76], [0.66, 1.29, 1.66], [0.68, 1.29, 1.46]],
      [[0, 1.2, 2.40], [0.31, 1.24, 2.22], [0.65, 1.28, 1.94], [0.735, 1.28, 1.74], [0.75, 1.28, 1.46]],
      [[0, 1.33, 2.46], [0.32, 1.37, 2.26], [0.665, 1.41, 1.95], [0.745, 1.42, 1.74], [0.76, 1.42, 1.46]],
      [[0, 1.385, 2.40], [0.31, 1.42, 2.21], [0.65, 1.455, 1.92], [0.725, 1.46, 1.73], [0.74, 1.46, 1.46]],
      [[0, 1.40, 2.2], [0.3, 1.43, 2.03], [0.6, 1.46, 1.79], [0.665, 1.46, 1.7], [0.7, 1.46, 1.46]],
    ]);

    // Maulhoehle + Kieferwangen
    halves('dark', [
      [[0, 0.9, 2.2], [0.3, 0.9, 2.04], [0.58, 0.9, 1.88], [0.52, 0.9, 1.7], [0.5, 0.9, 1.46]],
      [[0, 1.3, 2.2], [0.3, 1.3, 2.04], [0.58, 1.3, 1.84], [0.66, 1.3, 1.7], [0.68, 1.3, 1.46]],
    ]);
    halves('steel', [
      [[0.55, 0.88, 1.98], [0.63, 0.92, 1.93], [0.71, 1.14, 1.73], [0.73, 1.24, 1.46]],
      [[0.58, 1.28, 1.97], [0.655, 1.28, 1.92], [0.735, 1.28, 1.73], [0.75, 1.28, 1.46]],
    ]);

    // Augen: boese Mandelform, aussen hoch, innen spitz zulaufend
    const eye2D = [[0.235, 1.485], [0.36, 1.455], [0.5, 1.46], [0.565, 1.53], [0.575, 1.665], [0.42, 1.6]];
    const zAt = (x) => (x < 0.3 ? 2.24 - (x / 0.3) * 0.17 : 2.07 - ((x - 0.3) / 0.3) * 0.24);
    const eye = clean(new THREE.ShapeGeometry(new THREE.Shape(eye2D.map((p) => new THREE.Vector2(...p)))));
    const p = eye.attributes.position;
    const uv = eye.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getX(i) - 0.22) / 0.37, (p.getY(i) - 1.445) / 0.23);
      p.setZ(i, zAt(p.getX(i)) + 0.05);
    }
    eye.computeVertexNormals();
    b.sym('eye', eye);
    // Nasenloecher
    lava(
      lavaRibbon([V(0.035, 1.435, 2.275), V(0.1, 1.475, 2.24)], [0.045, 0.02], V(0.4, 0, 1)),
    );

    // Maul: Glut am Boden, Grinsen und Reisszaehne
    const mouthZ = (x) => (x < 0.3 ? 2.2 - (x / 0.3) * 0.16 : 2.04 - ((x - 0.3) / 0.28) * 0.2);
    const gumPts = [0, 0.15, 0.3, 0.45, 0.58].map((x) => V(x, 1.085 + x * 0.05, mouthZ(x) + 0.02));
    lava(
      lavaRibbon(gumPts, [0.1, 0.07, 0.06, 0.06, 0.03], V(0.5, 0, 1)),
      lavaRibbon([V(0.27, 1.16, 2.12), V(0.4, 1.235, 2.03), V(0.54, 1.3, 1.92)], [0.014, 0.034, 0.018], V(0.6, 0, 1)),
    );
    const tooth = (x, y, w, h) => {
      const z = mouthZ(x) + 0.05;
      const g = clean(new THREE.ConeGeometry(w / 2, h, 4));
      g.scale(1, 1, 0.7);
      g.rotateY(0.65);
      g.translate(x, y + h / 2, z);
      return tint(g, (px, yy) => {
        const t = THREE.MathUtils.clamp((yy - y) / h, 0, 1);
        return [1, 0.3 + 0.3 * t, 0.02 + 0.13 * t];
      });
    };
    lava(tooth(0.13, 1.08, 0.1, 0.11), tooth(0.27, 1.09, 0.13, 0.15), tooth(0.4, 1.09, 0.13, 0.17), tooth(0.52, 1.1, 0.11, 0.14));

    // Helmkuppel mit genietetem Visierband und Mittelgrat
    const C = V(0, 1.6, 1.5);
    const R = V(0.7, 0.5, 0.67);
    const dome = (az, el, k = 1) => [
      C.x + R.x * k * Math.sin(az) * Math.cos(el), C.y + R.y * k * Math.sin(el), C.z + R.z * k * Math.cos(az) * Math.cos(el)];
    // Weiche Normalen der Kuppel statt Facetten
    const domeNormals = (g) => {
      const { position: dp, normal: dn } = g.attributes;
      for (let i = 0; i < dp.count; i++) {
        const q = V(dp.getX(i), dp.getY(i), dp.getZ(i)).sub(C).divide(R).divide(R).normalize();
        dn.setXYZ(i, q.x, q.y, q.z);
      }
      return g;
    };
    const deg = Math.PI / 180;
    const domeRows = [];
    for (let e = 10; e <= 90; e += high ? 10 : 20) {
      const row = [];
      for (let a = 0; a <= 100; a += high ? 12.5 : 25) row.push(dome(a * deg, Math.min(e, 89.5) * deg));
      domeRows.push(row);
    }
    b.sym('steel', domeNormals(loft(domeRows)));
    const visor = (el0, el1, k) => {
      const lo = [];
      const hi = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        lo.push([t * 72 * deg, (el0 + t * 24) * deg]);
        hi.push([t * 72 * deg, (el1 + t * 19) * deg]);
      }
      const at = (list, kk) => list.map(([a, e]) => dome(a, e, kk));
      b.sym('steel', loft([at(lo, 0.9), at(lo, k)]), domeNormals(loft([at(lo, k), at(hi, k)])), loft([at(hi, k), at(hi, 0.95)]));
      const end = [at(lo, 0.9), at(lo, k), at(hi, k), at(hi, 0.95)].map((row) => row[8]);
      b.sym('steel', loft([[end[1], end[0]], [end[2], end[3]]]));
      const riv = [0.12, 0.5, 0.88].map((t) => {
        const a = t * 72 * deg;
        const e = ((el0 + el1) / 2 + t * 21.5) * deg;
        const q = V(...dome(a, e, k));
        return [q, q.clone().sub(C).divide(R).divide(R)];
      });
      rivetsSym('rivet', riv, 0.021);
    };
    visor(25, 41, 1.09);
    const ridge = [];
    for (let e = 34; e <= 88; e += 9) ridge.push(e * deg);
    const ridgeRow = (x, k) => ridge.map((e) => {
      const q = dome(0, e, k);
      return [x, q[1], q[2]];
    });
    b.sym('steel', loft([ridgeRow(0.065, 0.97), ridgeRow(0.055, 1.075), ridgeRow(0, 1.095)]
      .map((r) => r.slice().reverse())));
    rivets('rivet', [ridge[1], ridge[4]].map((e) => {
      const q = V(...dome(0, e, 1.09));
      return [q, q.clone().sub(C)];
    }));
    // Nieten auf der Brauenplatte
    rivetsSym('rivet', [
      [V(0.2, 1.71, 2.23), V(0.3, 0.75, 0.6)], [V(0.45, 1.82, 1.99), V(0.45, 0.65, 0.6)],
      [V(0.745, 1.8, 1.6), V(1, 0.1, 0)], [V(0.755, 1.37, 1.6), V(1, 0, 0)], [V(0.742, 1.1, 1.58), V(1, 0, 0)],
    ]);
  }

  // ================= Kessel =================
  function buildBoiler() {
    const seg = high ? 44 : 22;
    // `t`: Bogen je Seite; ueber den Vorderraedern gekuerzt (Lenkfreigang)
    const ring = (r1, z0, z1, nRivets, t = Math.PI) => {
      b.add('steel', arcPlate({ cy: CY, r0: 0.6, r1, z0, z1, t0: -t, t1: t, seg }));
      rivets('rivet', Array.from({ length: nRivets }, (_, i) => {
        const a = 0.68 * Math.PI * ((2 * i) / (nRivets - 1) - 1);
        if (Math.abs(a) > t - 0.05) return null;
        const n = V(Math.sin(a), Math.cos(a), 0);
        return [n.clone().multiplyScalar(r1).add(V(0, CY, (z0 + z1) / 2)), n];
      }).filter(Boolean));
    };
    ring(0.79, 1.36, 1.54, 13, 1.9);
    ring(0.85, 1.16, 1.36, 15, 1.9);
    ring(0.84, 0.18, 0.39, 15);
    ring(0.84, -1.04, -0.83, 13);

    // Kesselhaut mit Lava-Rissen (eigene Textur)
    const skin = arcPlate({ cy: CY, r0: 0.5, r1: BARREL_R, z0: BOILER_Z0, z1: BOILER_Z1, seg });
    const { position: p, uv } = skin.attributes;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getZ(i) - BOILER_Z0) / (BOILER_Z1 - BOILER_Z0),
        Math.atan2(Math.abs(p.getX(i)), p.getY(i) - CY) / Math.PI);
    }
    b.add('boiler', skin);

    // Obere Panzerplatte des Vorderkessels mit genieteter Unterkante
    const T = 0.96;
    b.add('steel', arcPlate({ cy: CY, r0: 0.7, r1: 0.795, z0: 0.38, z1: 1.18, t0: -T, t1: T, seg: high ? 22 : 12 }));
    b.sym('steel', arcPlate({ cy: CY, r0: 0.7, r1: 0.82, z0: 0.38, z1: 1.18, t0: T - 0.15, t1: T + 0.02, seg: 3 }));
    b.sym('steel', arcPlate({ cy: CY, r0: 0.7, r1: 0.815, z0: 1.04, z1: 1.18, t0: T, t1: 1.9, seg: 8 }));
    const on = (r, a, z) => [V(Math.sin(a) * r, CY + Math.cos(a) * r, z), V(Math.sin(a), Math.cos(a), 0)];
    rivetsSym('rivet', [
      ...[0.5, 0.73, 0.96].map((z) => on(0.82, T - 0.065, z)),
      ...[1.15, 1.45, 1.75].map((a) => on(0.815, a, 1.11)),
      ...[1.35, 1.72].flatMap((a) => [0.55, 0.88].map((z) => on(BARREL_R, a, z))),
      on(BARREL_R, 0.5, -0.1), on(BARREL_R, 1.75, 0.08), on(BARREL_R, 0.75, -0.7),
    ], 0.018);

    // Lava, die unter der Platte hervorquillt
    const edge = [0.44, 0.55, 0.7, 0.85, 1.0].map((z) => on(0.785, T + 0.05, z));
    lava(lavaRibbon(edge.map((e) => e[0]), [0.12, 0.075, 0.045, 0.03, 0.012], edge.map((e) => e[1])));
  }

  // ================= Schornsteine + Finnen =================
  function buildStacksAndFins() {
    const profile = [
      [0.0, 2.12], [0.155, 2.12], [0.16, 2.3], [0.15, 2.335], [0.112, 2.36], [0.107, 2.4], [0.107, 2.62],
      [0.115, 2.65], [0.16, 2.72], [0.168, 2.735], [0.168, 2.8], [0.158, 2.815], [0.125, 2.815], [0.118, 2.8], [0.11, 2.7],
    ];
    const stack = lathe(profile, high ? 22 : 12);
    stack.translate(0.27, 0, 0.92);
    b.sym('brass', stack);
    const inner = clean(new THREE.CircleGeometry(0.115, 16));
    inner.rotateX(-Math.PI / 2);
    inner.translate(0.27, 2.72, 0.92);
    b.sym('dark', inner);

    // Geschwungene Finne: Spitze zeigt nach hinten oben
    const fin = (zFront, zBack, y0, y1, w) => {
      const L = zFront - zBack;
      const H = y1 - y0;
      const pts = [[0, -0.06], [0, 0.04], [0.16, 0.3], [0.42, 0.65], [0.72, 0.89], [0.97, 1], [1, 0.95], [0.955, 0.5], [0.95, -0.06]];
      // Zwei Lagen: Mittelgrat voll, Flanken eingezogen -> facettierte Klinge
      const mid = pts.map(([l, h]) => [0, y0 + h * H, zFront - l * L]);
      const c = [0.62, 0.36];
      const side = pts.map(([l, h]) => {
        const k = 0.72;
        return [w / 2, y0 + (h < 0 ? h : c[1] + (h - c[1]) * k) * H - 0.02, zFront - (c[0] + (l - c[0]) * k) * L];
      });
      const centre = pts.map(() => [w / 2, y0 + c[1] * H, zFront - c[0] * L]);
      b.sym('brass', loft([mid, side, centre].map((row) => [...row, row[0]])));
    };
    fin(0.17, -0.22, 2.24, 2.64, 0.2);
    fin(-0.42, -0.72, 2.24, 2.52, 0.17);
    fin(-1.12, -1.5, 2.68, 2.87, 0.17);
    fin(-1.76, -2.12, 2.68, 2.85, 0.16);
  }

  // ================= Kuhfaenger =================
  function buildPlow() {
    // Grundrisse (halb) von oben: Mitte -> Ecke -> Rueckseite
    const rail = (pts, t, y0, y1) => {
      const outer = [...pts, ...pts.slice(1).reverse().map(([x, z]) => [-x, z])];
      const inner = outer.map(([x, z], i) => {
        const sx = Math.sign(x);
        const atEnd = i === pts.length - 1 || i === pts.length;
        return [x - sx * t, atEnd ? z : z - t * 1.25];
      });
      // Reihenfolge: Mitte..rechts, zurueck ueber innen, links..Mitte
      const n = pts.length;
      const right = outer.slice(0, n);
      const left = outer.slice(n);
      const rightIn = inner.slice(0, n).reverse();
      const leftIn = inner.slice(n).reverse();
      return plateY([...right, ...rightIn, ...leftIn, ...left], y0, y1, 0.018);
    };
    const top = [[0, 2.56], [0.8, 2.16], [0.86, 1.9]];
    const bottom = [[0, 2.8], [0.86, 2.36], [0.99, 2.18], [0.99, 1.98]];
    b.add('steel', rail(top, 0.13, 0.99, 1.115));
    b.add('steel', rail(bottom, 0.14, 0.34, 0.45));

    const lerp = (p, q, t) => p + (q - p) * t;
    const slat = (t, w, d = 0.08) => {
      const a = V(lerp(0, 0.87, t), 0.42, lerp(2.72, 2.27, t));
      const c = V(lerp(0, 0.79, t), 1.01, lerp(2.49, 2.1, t));
      return beam(a, c, w, d, V(0.45, 0.15, 0.9), 0.012);
    };
    b.add('steel', beam(V(0, 0.42, 2.72), V(0, 1.01, 2.49), 0.13, 0.12, Z, 0.02));
    b.sym('steel', slat(0.25, 0.085), slat(0.47, 0.085), slat(0.69, 0.085), slat(0.95, 0.13, 0.13));
    b.sym('steel', beam(V(0.93, 0.42, 2.02), V(0.82, 1.01, 1.93), 0.16, 0.1, V(1, 0.15, 0), 0.012));

    // Glut hinter den Staeben: hell neben jedem Stab, dunkler in der Schlitzmitte
    const cols = 32;
    const glowRow = (y) => {
      const v = (y - 0.44) / 0.58;
      const row = [];
      for (let i = 0; i <= cols; i++) {
        const t = i / cols;
        row.push([lerp(0, lerp(0.86, 0.78, v), t), y, lerp(lerp(2.68, 2.46, v), lerp(2.24, 2.07, v), t)]);
      }
      return row;
    };
    const glow = loft([0.44, 0.62, 0.82, 1.02].map(glowRow));
    lava(tint(glow, (x, y) => {
      const v = (y - 0.44) / 0.58;
      const t = x / lerp(0.86, 0.78, v);
      const gap = Math.abs(((t / 0.235) % 1) - 0.5) * 2; // 0 = Schlitzmitte, 1 = Stab
      const h = 0.3 + 0.7 * THREE.MathUtils.smoothstep(gap + 0.35 * Math.abs(v - 0.5), 0.1, 0.6);
      return [h, 0.2 * h * h, 0.004];
    }));
    const sideGlow = loft([[[0.86, 0.44, 2.24], [0.88, 0.44, 1.98]], [[0.78, 1.02, 2.07], [0.8, 1.02, 1.92]]]);
    lava(tint(sideGlow, LAVA.mid));
    // Risse auf Stab und Oberkante
    lava(
      lavaRibbon([V(0.18, 1.121, 2.36), V(0.3, 1.121, 2.36), V(0.4, 1.121, 2.27)], [0.012, 0.026, 0.01], V(0, 1, 0), 0.004),
      lavaRibbon([V(0.03, 1.06, 2.552), V(0.0, 1.12, 2.5), V(0.02, 1.122, 2.42)], [0.012, 0.045, 0.03], V(0, 0.6, 0.6), 0.008),
    );
    b.add('lava', lavaRibbon([V(-0.03, 0.55, 2.735), V(0.02, 0.66, 2.69), V(-0.01, 0.76, 2.652), V(0.035, 0.88, 2.607)],
      [0.035, 0.022, 0.03, 0.006], V(0, 0.35, 1), 0.004));
    rivetsSym('rivet', [[V(0.4, 0.396, 2.6), V(0.45, 0, 1)], [V(0.99, 0.396, 2.08), V(1, 0, 0)], [V(0.84, 1.05, 2.0), V(1, 0, 0.2)]]);
  }

  // ================= Kotfluegel =================
  function buildFenders() {
    const section = [[0.52, 0.05], [0.84, 0.05], [1.07, 0.0], [1.15, -0.06], [1.15, -0.17], [1.1, -0.19], [1.08, -0.08], [0.84, -0.03], [0.52, -0.03]];
    b.sym('steel', sweepFender([[1.94, 1.0], [1.52, 1.4], [0.74, 1.42], [0.5, 1.04]], section));
    b.sym('steel', sweepFender([[-1.14, 1.08], [-1.52, 1.58], [-2.3, 1.58], [-2.72, 1.12]], section));
    rivetsSym('rivet', [
      [V(0.95, 1.45, 1.36), V(0.15, 1, 0)], [V(0.95, 1.46, 0.9), V(0.15, 1, 0)],
      [V(0.95, 1.61, -1.66), V(0.15, 1, 0)], [V(0.95, 1.61, -2.16), V(0.15, 1, 0)],
      [V(0.9, 1.25, 1.72), V(0, 0.7, 0.7)],
    ]);
    // Schwach gluehende Ruecklichter auf dem hinteren Kotfluegelblech
    [[0.82, 0.05], [0.93, 0.034]].forEach(([x, r]) => {
      const g = clean(new THREE.CircleGeometry(r, 10));
      g.scale(1.25, 0.75, 1);
      g.lookAt(V(0, 0.674, -0.738));
      g.translate(x, 1.3, -2.64);
      lava(tint(g, LAVA.mid));
    });
  }

  // ================= Flanken: Rohre, Felsen, Lavastroeme =================
  function buildFlanks() {
    const tube = (z0, z1, r, x, y, flat = 8) => {
      const g = clean(new THREE.CylinderGeometry(r, r, z1 - z0, flat));
      g.rotateX(Math.PI / 2);
      g.rotateZ(Math.PI / flat);
      g.translate(x, y, (z0 + z1) / 2);
      g.computeVertexNormals();
      return g;
    };
    b.sym('steel',
      tube(-1.2, 0.55, 0.16, 0.8, 1.06), tube(-1.16, -0.7, 0.2, 0.8, 1.07), tube(-0.46, -0.08, 0.205, 0.8, 1.07),
      tube(0.2, 0.52, 0.19, 0.8, 1.06), tube(-0.66, -0.52, 0.185, 0.8, 1.07));
    rivetsSym('rivet', [[V(0.99, 1.1, -0.2), V(1, 0.2, 0)], [V(0.99, 1.03, -0.36), V(1, 0, 0)], [V(0.98, 1.1, -0.8), V(1, 0.2, 0)]]);

    b.sym('rock',
      rock(0.84, 0.67, 0.1, 0.22, 0.21, 0.27, 1), rock(0.84, 0.67, -0.95, 0.22, 0.21, 0.27, 2),
      rock(0.72, 0.72, -0.42, 0.18, 0.17, 0.3, 3),
      rock(0.86, 1.33, -1.0, 0.13, 0.13, 0.16, 5));
    // Kralle, die sich ueber das Rohr legt
    b.sym('rock', beam(V(0.93, 1.2, -0.34), V(0.86, 1.49, -0.86), 0.14, 0.12, V(1, 0.3, 0), 0.035));

    // Aussenflaeche der Flanke als Funktion der Hoehe
    const surf = (y) => {
      const barrel = Math.sqrt(Math.max(0, BARREL_R ** 2 - (y - CY) ** 2));
      const pipe = Math.abs(y - 1.07) < 0.2 ? 0.8 + Math.sqrt(0.2 ** 2 - (y - 1.07) ** 2) : 0;
      return Math.max(barrel, pipe, y < 1.0 ? 0.93 : 0) + 0.02;
    };
    const stream = (pts) => {
      const P = pts.map(([x, y]) => V(surf(py(y)), py(y), pz(x)));
      const N = P.map((q, i) => {
        const d = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]);
        return V(-d.y, d.x, 0).multiplyScalar(d.y < 0 ? 1 : -1);
      });
      return lavaRibbon(P, pts.map((q) => q[2] * 0.00394), N, 0.03);
    };
    lava(
      // Strom am vorderen Kesselband
      stream([[750, 338, 42], [752, 370, 34], [754, 410, 28], [755, 450, 28], [758, 480, 40], [764, 500, 74], [772, 516, 46], [777, 545, 28], [778, 580, 28], [778, 612, 30], [778, 632, 8]]),
      // Hauptstrom vor dem Fahrerhaus mit Lache auf dem Rohr
      stream([[1088, 325, 8], [1088, 370, 16], [1087, 405, 34], [1082, 435, 66], [1075, 470, 62], [1070, 492, 110], [1070, 508, 124], [1071, 524, 62], [1072, 550, 34], [1071, 590, 34], [1071, 620, 38], [1071, 640, 10]]),
      // Duenner Tropfen in der Mitte
      stream([[966, 520, 10], [968, 545, 16], [972, 580, 12], [969, 620, 20], [967, 660, 24], [965, 688, 6]]),
      // Glut am Fuss der vorderen Platte
      stream([[568, 428, 4], [568, 450, 18], [566, 472, 34]]),
    );
    // Risse in den Rohren und zwischen den Felsen
    const s = V(1, 0, 0);
    lava(
      lavaRibbon([V(0.985, 1.15, 0.18), V(0.985, 1.145, 0.02), V(0.985, 1.16, -0.09)], [0.02, 0.05, 0.015], s),
      lavaRibbon([V(0.985, 1.02, 0.14), V(0.985, 1.025, -0.08)], [0.035, 0.012], s),
      lavaRibbon([V(0.93, 0.84, -0.18), V(0.92, 0.72, -0.25), V(0.92, 0.68, -0.31)], [0.05, 0.04, 0.01], s),
    );
  }

  // ================= Fahrerhaus =================
  function buildCab() {
    const side = [[-2.3, 1.23], [-1.02, 1.23], [-1.02, 2.4], [-2.3, 2.4]];
    const win = [[-2.06, 1.83], [-1.32, 1.83], [-1.32, 2.23], [-2.06, 2.23]];
    b.sym('steel', plateX(side, 0.72, 0.82, 0.014, [win.slice().reverse()]));
    // Fensterrahmen, Eckpfosten und dunkles Glas
    const frame = [[-2.12, 1.77], [-1.26, 1.77], [-1.26, 2.29], [-2.12, 2.29]];
    b.sym('steel', plateX(frame, 0.8, 0.845, 0.012, [win.slice().reverse()]));
    b.sym('steel', box(0.74, 0.85, 1.25, 2.36, -1.14, -1.0), box(0.74, 0.85, 1.25, 2.36, -2.32, -2.2));
    b.sym('glass', box(0.74, 0.76, 1.8, 2.26, -2.1, -1.28, 0));
    // Vorderwand, Rueckwand (zurueckgesetzt), Boden
    b.add('steel', plateZ([[-0.78, 1.2], [0.78, 1.2], [0.78, 2.36], [0.42, 2.56], [-0.42, 2.56], [-0.78, 2.36]], -1.1, -1.02, 0.01));
    b.add('dark', box(-0.76, 0.76, 1.23, 2.45, -2.18, -2.1, 0));
    rivetsSym('rivet', [
      ...[1.45, 1.68, 1.95, 2.18].map((y) => [V(0.85, y, -1.07), V(1, 0, 0)]),
      ...[1.68, 1.95, 2.18].map((y) => [V(0.85, y, -2.26), V(1, 0, 0)]),
      ...[-1.35, -1.68, -2.0].map((z) => [V(0.82, 1.69, z), V(1, 0, 0)]),
      ...[1.45, 1.8, 2.15].map((y) => [V(0.79, y, -2.32), V(0, 0, -1)]),
    ]);

    // Dach: facettiertes Tonnenprofil mit Ueberstand
    const outer = [[0.97, 2.31], [0.97, 2.39], [0.78, 2.52], [0.42, 2.67], [0, 2.71]];
    const inner = [[0, 2.62], [0.4, 2.58], [0.74, 2.43], [0.9, 2.31]];
    const full = (o, i) => [...o, ...o.slice(0, -1).reverse().map(([x, y]) => [-x, y]),
      ...i.slice(1).reverse().map(([x, y]) => [-x, y]), ...i];
    b.add('steel', plateZ(full(outer, inner), -2.46, -0.88, 0.018));
    // Verstaerkte Stirnkanten
    const grow = (l, k) => l.map(([x, y]) => [x * k, y + 0.018]);
    b.add('steel', plateZ(full(grow(outer, 1.015), inner), -1.0, -0.85, 0.014), plateZ(full(grow(outer, 1.015), inner), -2.49, -2.36, 0.014));
    rivetsSym('rivet', [-0.93, -1.45, -1.95, -2.42].flatMap((z) => [
      [V(0.88, z === -0.93 || z === -2.42 ? 2.478 : 2.452, z), V(0.55, 0.83, 0)],
      [V(0.55, z === -0.93 || z === -2.42 ? 2.632 : 2.616, z), V(0.38, 0.92, 0)],
    ]), 0.022);
    // Seitliche Bronze-Kloben (Front- und Heckansicht)
    b.sym('brass', box(0.82, 1.02, 1.72, 1.82, -1.2, -1.02, 0.02));
    b.sym('steel', beam(V(0.82, 1.5, -1.11), V(0.95, 1.72, -1.11), 0.1, 0.12, Z, 0.015));
  }

  // ================= Heck mit Feuerschale =================
  function buildRear() {
    // Seitliche Triebwerksgehaeuse
    const pod = lathe([[0.02, 0], [0.2, 0.02], [0.29, 0.12], [0.3, 0.3], [0.25, 0.42], [0.13, 0.47], [0.02, 0.47]], 9, true);
    pod.rotateX(-Math.PI / 2);
    pod.translate(0.43, 1.42, -2.16);
    b.sym('rock', pod);
    b.sym('rock', rock(0.35, 1.8, -2.32, 0.17, 0.15, 0.2, 8), rock(0.6, 1.1, -2.42, 0.13, 0.2, 0.16, 9), rock(0.2, 1.74, -2.3, 0.12, 0.12, 0.14, 11));
    // Glut-Ausbrueche an den Gehaeusen
    const back = V(0, 0, -1);
    lava(
      lavaRibbon([V(0.62, 1.6, -2.56), V(0.5, 1.66, -2.6), V(0.36, 1.62, -2.63), V(0.3, 1.5, -2.65), V(0.27, 1.32, -2.64)], [0.02, 0.07, 0.05, 0.1, 0.05], back),
      lavaRibbon([V(0.56, 1.4, -2.635), V(0.52, 1.28, -2.635), V(0.56, 1.16, -2.6)], [0.03, 0.1, 0.02], back),
      lavaRibbon([V(0.732, 1.5, -2.35), V(0.738, 1.4, -2.42), V(0.725, 1.3, -2.36)], [0.02, 0.05, 0.02], V(1, 0, 0)),
    );
    // Feuerschale
    const bowl = lathe([[0.16, 0], [0.28, 0.06], [0.33, 0.2], [0.32, 0.26], [0.27, 0.26], [0.24, 0.18]], 12, true);
    bowl.translate(0, 1.06, -2.47);
    b.add('rock', bowl);
    const pool = clean(new THREE.CircleGeometry(0.27, 14));
    pool.rotateX(-Math.PI / 2);
    pool.translate(0, 1.27, -2.47);
    b.add('lava', tint(pool, LAVA.core));

    // Heckgrill mit vier Schlitzen
    const slots = [-0.225, -0.075, 0.075, 0.225].map((x) => rect(x - 0.045, 0.62, x + 0.045, 0.93).reverse());
    const cut = [[-0.42, 0.53], [-0.38, 0.49], [0.38, 0.49], [0.42, 0.53], [0.42, 1.04], [0.38, 1.08], [-0.38, 1.08], [-0.42, 1.04]];
    b.add('steel', plateZ(cut, -2.7, -2.3, 0.02), plateZ(cut, -2.8, -2.7, 0.022, slots));
    const grill = clean(new THREE.PlaneGeometry(0.62, 0.36, 1, 4));
    grill.rotateY(Math.PI);
    grill.translate(0, 0.775, -2.755);
    b.add('lava', tint(grill, (x, y) => {
      const t = (y - 0.6) / 0.36;
      return [1, 0.5 - 0.28 * t, 0.045 - 0.035 * t];
    }));
    rivets('rivet', [-0.35, 0.35].flatMap((x) => [0.56, 1.01].map((y) => [V(x, y, -2.8), V(0, 0, -1)])));
    lava(lavaRibbon([V(0, 1.086, -2.76), V(0.2, 1.086, -2.75), V(0.36, 1.086, -2.7)], [0.05, 0.04, 0.01], V(0, 1, 0), 0.004));
  }

  // ================= Fahrgestell =================
  function buildChassis() {
    b.add('dark', box(-0.5, 0.5, 0.52, 1.12, -2.3, 1.95, 0.03));
    b.add('dark', box(-0.66, 0.66, 0.66, 1.05, -1.3, 0.5, 0.03));
    b.sym('steel', box(0.4, 0.52, 0.46, 0.6, -2.5, 2.1, 0.015));
    [FRONT_Z, REAR_Z].forEach((z) => {
      const axle = clean(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8));
      axle.rotateZ(Math.PI / 2);
      axle.translate(0, WHEEL_R, z);
      b.add('dark', axle);
    });
  }

  // ================= Materialien =================
  const steelTex = createSteelTextures();
  const uvZ = (px) => (pz(px) - BOILER_Z0) / (BOILER_Z1 - BOILER_Z0);
  const uvT = (y) => Math.acos(THREE.MathUtils.clamp((py(y) - CY) / BARREL_R, -1, 1)) / Math.PI;
  const path = (...pts) => pts.map(([x, y]) => [uvZ(x), uvT(y)]);
  // Risse 1:1 aus der Seitenansicht (Bildpunkte), Breite in Texeln
  const boilerTex = createBoilerTextures([
    { w: 15, pts: path([918, 256], [905, 272], [862, 292], [848, 320], [800, 330]) },
    { w: 15, pts: path([848, 320], [876, 352], [905, 380], [950, 385]) },
    { w: 15, pts: path([950, 385], [985, 412], [1022, 445], [1075, 425]) },
    { w: 12, pts: path([950, 385], [985, 355], [1025, 345], [1090, 360]) },
    { w: 8, pts: path([1025, 345], [1030, 305], [1045, 282]) },
    { w: 7, pts: path([905, 380], [905, 402], [875, 425]) },
    { w: 13, pts: path([805, 436], [860, 478], [905, 478], [950, 492]) },
    { w: 11, pts: path([860, 478], [832, 512]) },
    { w: 7, pts: path([606, 338], [582, 360], [574, 392]) },
    { w: 9, pts: path([735, 340], [726, 372], [732, 395]) },
    // Oberseite (Draufsicht): Risse laufen ueber den Ruecken zusammen
    { w: 13, pts: [[uvZ(918), uvT(256)], [uvZ(935), 0.03], [uvZ(932), 0]] },
    { w: 9, pts: [[uvZ(1045), uvT(282)], [uvZ(1030), 0.1], [uvZ(1012), 0]] },
  ], [
    path([890, 312], [915, 316], [950, 310]), path([700, 395], [690, 425], [712, 450]), path([610, 420], [640, 440], [636, 470]),
    path([1000, 300], [985, 325]), path([840, 400], [835, 440]), path([985, 450], [975, 475]), path([640, 360], [660, 385], [655, 405]),
  ], high ? 1024 : 512);

  const std = (name, o) => new THREE.MeshStandardMaterial({ name, ...o });
  const steel = { ...steelTex, metalness: 0.55, roughness: 0.62 };
  const materials = {
    steel: std('Steel', { ...steel, color: 0x5e5b59 }),
    dark: std('DarkSteel', { color: 0x100e0d, metalness: 0.3, roughness: 0.85 }),
    rock: std('Rock', { ...steel, color: 0x4a4542, metalness: 0.25, roughness: 0.85 }),
    rivet: std('Rivet', { color: 0x55504c, metalness: 0.75, roughness: 0.42 }),
    brass: std('Brass', { color: 0xb98a48, metalness: 0.75, roughness: 0.36, envMapIntensity: 1.8 }),
    rubber: std('Rubber', { color: 0x1c1a19, metalness: 0, roughness: 0.86 }),
    glass: std('Glass', { color: 0x050505, metalness: 0.2, roughness: 0.25 }),
    boiler: std('BoilerLava', {
      ...boilerTex, color: 0x5e5b59, metalness: 0.5, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 1.5,
    }),
    eye: std('Eye', { map: createEyeTexture(), color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1.15 }),
    lava: new THREE.MeshBasicMaterial({ name: 'Lava', vertexColors: true, side: THREE.DoubleSide }),
  };
  materials.eye.emissiveMap = materials.eye.map;
  materials.eye.map = null;

  // ================= Statische Karosserie =================
  const body = new THREE.Group();
  body.name = 'Body';
  root.add(body);
  for (const key of Object.keys(b.map)) {
    const merged = b.merge(key);
    if (key === 'steel' || key === 'rock') boxUV(merged);
    const geo = finalize(merged);
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Body_${materials[key].name}`;
    const glows = key === 'lava' || key === 'eye';
    mesh.castShadow = !glows && key !== 'rivet';
    mesh.receiveShadow = !glows;
    body.add(mesh);
  }

  // ================= Raeder =================
  const wheelGeo = buildWheel(high);
  const wheels = [];
  const steering = [];
  for (const [name, side, z] of [['FL', 1, FRONT_Z], ['FR', -1, FRONT_Z], ['RL', 1, REAR_Z], ['RR', -1, REAR_Z]]) {
    const pivot = new THREE.Group();
    pivot.name = `Suspension_${name}`;
    pivot.position.set(side * WHEEL_X, WHEEL_R, z);
    const wheel = new THREE.Group();
    wheel.name = `Wheel_${name}`;
    wheel.userData = { isWheel: true, spinAxis: 'x', radius: WHEEL_R };
    for (const key of ['rubber', 'steel', 'lava']) {
      const mesh = new THREE.Mesh(wheelGeo[key][side], materials[key]);
      mesh.name = `${wheel.name}_${materials[key].name}`;
      mesh.castShadow = key === 'rubber';
      mesh.receiveShadow = key !== 'lava';
      wheel.add(mesh);
    }
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (z > 0) steering.push(pivot);
  }

  // ================= Effekte =================
  const effects = new THREE.Group();
  effects.name = 'Effects';
  root.add(effects);
  const rand = rng(4711);
  const particles = [];
  if (withEffects) {
    const n = high ? 1 : 0.5;
    const bowl = Array.from({ length: 12 }, (_, i) => V(Math.sin(i * 2.4) * 0.14, 1.3, -2.47 + Math.cos(i * 2.4) * 0.12));
    particles.push(
      createParticles('Smoke', 'smoke', [V(0.27, 2.8, 0.92), V(-0.27, 2.8, 0.92)], Math.round(36 * n),
        { rate: 0.4, size: 0.17, grow: 3.0, spread: 0.12, turbulence: 0.07, velocity: V(0, 0.85, -0.18), opacity: 0.4 }, rand),
      createParticles('Fire', 'fire', bowl, Math.round(70 * n),
        { rate: 0.95, size: 0.46, grow: 1.1, spread: 0.2, turbulence: 0.08, velocity: V(0, 1.05, -0.5), opacity: 0.4 }, rand),
      createParticles('Embers', 'ember', bowl, Math.round(46 * n),
        { rate: 0.42, size: 0.03, grow: 0.5, spread: 0.75, turbulence: 0.2, velocity: V(0, 1.5, -0.65), opacity: 1 }, rand),
    );
    effects.add(...particles);
  }

  // Lichtschein der Glut; fuer viele Fahrzeuge per `lights: false` abschaltbar
  const lamps = [];
  if (lights) {
    for (const [name, pos, intensity, dist] of [
      ['FireLight', V(0, 1.75, -2.95), 4, 4.5],
      ['MawLight', V(0, 1.2, 2.75), 0.35, 1.6],
      ['LavaLight_L', V(1.35, 1.2, -0.45), 2.2, 2.4],
      ['LavaLight_R', V(-1.35, 1.2, -0.45), 2.2, 2.4],
    ]) {
      const l = new THREE.PointLight(0xff6a1a, intensity, dist, 2);
      l.name = name;
      l.position.copy(pos);
      l.userData.base = intensity;
      effects.add(l);
      lamps.push(l);
    }
  }

  let glow = 1.25;
  /** Animiert Glut und Partikel. dt wird nicht benoetigt, bleibt aber Teil der API. */
  function update(dt, t) {
    const pulse = 1 + Math.sin(t * 2.1) * 0.08 + Math.sin(t * 5.3) * 0.03;
    materials.lava.color.setScalar(glow * pulse);
    materials.boiler.emissiveIntensity = 1.2 * glow * pulse;
    particles.forEach((p) => { p.material.uniforms.uTime.value = t; });
    lamps.forEach((l, i) => {
      l.intensity = l.userData.base * glow * 0.8 * (1 + 0.14 * Math.sin(t * (9 + i * 3)) + 0.1 * Math.sin(t * 23 + i));
    });
  }

  /** Lenkeinschlag in Radiant (positiv = links), begrenzt auf den Freigang. */
  function setSteer(angle) {
    const a = THREE.MathUtils.clamp(angle, -MAX_STEER, MAX_STEER);
    steering.forEach((p) => { p.rotation.y = a; });
  }

  /** Dreht alle Raeder passend zur Geschwindigkeit (m/s, positiv = vorwaerts). */
  function roll(speed, dt) {
    wheels.forEach((w) => { w.rotation.x = (w.rotation.x + (speed / WHEEL_R) * dt) % (Math.PI * 2); });
  }

  function dispose() {
    const textures = new Set();
    root.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        Object.values(o.material).forEach((v) => v?.isTexture && textures.add(v));
        o.material.dispose();
      }
    });
    textures.forEach((t) => t.dispose());
  }

  const specs = {
    length: 5.6, width: 2.3, height: 2.87, wheelRadius: WHEEL_R, wheelbase: FRONT_Z - REAR_Z,
    frontAxleZ: FRONT_Z, rearAxleZ: REAR_Z, trackWidth: WHEEL_X * 2, maxSteer: MAX_STEER,
  };
  root.userData = {
    wheels,
    steering,
    effects,
    materials: Object.values(materials),
    specs,
    update,
    setSteer,
    roll,
    setGlow: (v) => { glow = v; },
    dispose,
    // Nur die Kenndaten serialisieren (GLB-Extras, Object3D.clone)
    toJSON: () => ({ specs }),
  };
  update(0, 0);
  return root;
}

const Z = V(0, 0, 1);

/** Radgeometrien (Achse = X, Aussenseite +X bzw. gespiegelt), von allen Raedern geteilt. */
function buildWheel(high) {
  const parts = { rubber: [], steel: [], lava: [] };
  const seg = high ? 36 : 20;
  const latheX = (profile, s = seg) => {
    // Lathe-Achse Y -> X
    const g = lathe(profile, s);
    g.rotateZ(-Math.PI / 2);
    return g;
  };
  // Karkasse
  parts.rubber.push(latheX([[0.3, -0.17], [0.42, -0.19], [0.51, -0.175], [0.555, -0.13], [0.565, 0], [0.555, 0.13], [0.51, 0.175], [0.43, 0.195], [0.4, 0.19], [0.385, 0.16], [0.375, 0.1]]));
  // V-Profil: Stollen laufen von der Mitte ueber die Schulter auf die Flanke
  const lugs = high ? 20 : 12;
  const line = [[0.0, 0.6, 0.0], [0.1, 0.6, 0.1], [0.165, 0.578, 0.17], [0.21, 0.52, 0.22], [0.208, 0.455, 0.245]];
  const lug = (phase, dir) => {
    const half = high ? 0.066 : 0.11;
    const ring = line.map(([x, r, a], i) => {
      const inner = [[-0.02, 0.55], [0.08, 0.55], [0.13, 0.54], [0.17, 0.5], [0.185, 0.45]][i];
      const at = (xx, rr, aa) => [xx, rr * Math.cos(phase - aa), rr * Math.sin(phase - aa)];
      const w = half * (i === 4 ? 0.6 : 1);
      return [at(inner[0], inner[1], a - w * 1.2), at(x, r, a - w), at(x, r, a + w), at(inner[0], inner[1], a + w * 1.2)];
    });
    const caps = [loft([[ring[0][0], ring[0][3]], [ring[0][1], ring[0][2]]]), loft([[ring[4][3], ring[4][0]], [ring[4][2], ring[4][1]]])];
    const g = mergeGeometries([loft(ring), ...caps]);
    return dir > 0 ? g : mirrorX(g);
  };
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    parts.rubber.push(lug(a, 1), lug(a + Math.PI / lugs, -1));
  }

  // Gluehende Felge: heller Ring, tiefer liegende Glutschale
  parts.lava.push(tint(latheX([[0.395, 0.165], [0.392, 0.2], [0.372, 0.208], [0.348, 0.2], [0.34, 0.16]]), (x, y, z) => {
    const r = Math.hypot(y, z);
    return r > 0.385 || r < 0.345 ? LAVA.mid : [1, 0.36, 0.022];
  }));
  parts.lava.push(tint(latheX([[0.345, 0.17], [0.32, 0.1], [0.2, 0.07], [0.02, 0.07]]), (x, y, z) => {
    const r = Math.hypot(y, z);
    return r > 0.33 ? [0.25, 0.01, 0] : r > 0.25 ? [0.8, 0.07, 0] : [1, 0.22, 0.01];
  }));
  // Sechs kurze, breite Speichen und Nabe
  for (let i = 0; i < 6; i++) {
    const g = prism([[-0.065, 0.05], [0.065, 0.05], [0.05, 0.19], [0.066, 0.29], [0.045, 0.325], [-0.045, 0.325], [-0.066, 0.29], [-0.05, 0.19]], 0.07, 0.014);
    g.rotateZ((i * Math.PI) / 3);
    g.rotateY(Math.PI / 2);
    g.translate(0.095, 0, 0);
    parts.steel.push(g);
  }
  parts.steel.push(latheX([[0.13, 0.1], [0.13, 0.165], [0.115, 0.18], [0.07, 0.185], [0.065, 0.198], [0.04, 0.208], [0.001, 0.21]], high ? 16 : 10));
  // Innenseite
  parts.steel.push(latheX([[0.001, -0.15], [0.31, -0.15], [0.33, -0.17]], 16));

  const out = {};
  for (const [key, list] of Object.entries(parts)) {
    const g = mergeGeometries(list.map(clean));
    if (key === 'steel') boxUV(g);
    out[key] = { 1: finalize(g.clone()), [-1]: finalize(mirrorX(g)) };
  }
  return out;
}
