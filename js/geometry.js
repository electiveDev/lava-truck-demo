import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
// Geometrie-Baukasten. Alle Helfer liefern nicht-indizierte Geometrien mit
// position / normal / uv, damit sie sich pro Material mergen lassen.
// ---------------------------------------------------------------------------

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

function flipWinding(geo) {
  for (const attr of Object.values(geo.attributes)) {
    const { array, itemSize: n } = attr;
    for (let i = 0; i < array.length; i += n * 3) {
      for (let k = 0; k < n; k++) {
        const tmp = array[i + n + k];
        array[i + n + k] = array[i + 2 * n + k];
        array[i + 2 * n + k] = tmp;
      }
    }
  }
}

/** Vereinheitlicht eine beliebige Geometrie (nicht indiziert, nur pos/normal/uv/color). */
export function clean(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  }
  g.clearGroups();
  return g;
}

/** An der Fahrzeug-Laengsebene (x = 0) gespiegelte Kopie. */
export function mirrorX(geo) {
  const g = geo.clone();
  for (const name of ['position', 'normal']) {
    const a = g.attributes[name].array;
    for (let i = 0; i < a.length; i += 3) a[i] = -a[i];
  }
  flipWinding(g);
  return g;
}

/** Legt eine Geometrie in ein neues Achsensystem; korrigiert Spiegelungen. */
export function orient(geo, ex, ey, ez, origin = V(0, 0, 0)) {
  const m = new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(origin);
  geo.applyMatrix4(m);
  if (m.determinant() < 0) flipWinding(geo);
  return geo;
}

function toPath(PathClass, pts) {
  return new PathClass(pts.map(([x, y]) => new THREE.Vector2(x, y)));
}

/** Gefastes Prisma: Polygon in XY, Tiefe 0..depth entlang +Z. */
export function prism(pts, depth, bevel = 0.012, holes = []) {
  const shape = toPath(THREE.Shape, pts);
  holes.forEach((h) => shape.holes.push(toPath(THREE.Path, h)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  g.translate(0, 0, bevel);
  return clean(g);
}

const X = V(1, 0, 0);
const Y = V(0, 1, 0);
const Z = V(0, 0, 1);

/** Polygon in (z, y), extrudiert von x0 nach x1. */
export const plateX = (pts, x0, x1, bevel, holes) =>
  orient(prism(pts, x1 - x0, bevel, holes), Z, Y, X, V(x0, 0, 0));
/** Polygon in (x, z), extrudiert von y0 nach y1. */
export const plateY = (pts, y0, y1, bevel, holes) =>
  orient(prism(pts, y1 - y0, bevel, holes), X, Z, Y, V(0, y0, 0));
/** Polygon in (x, y), extrudiert von z0 nach z1. */
export const plateZ = (pts, z0, z1, bevel, holes) =>
  orient(prism(pts, z1 - z0, bevel, holes), X, Y, Z, V(0, 0, z0));

export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function box(x0, x1, y0, y1, z0, z1, bevel = 0.012) {
  return plateZ(rect(x0, y0, x1, y1), z0, z1, bevel);
}

/** Gefaster Balken von a nach b; `front` bestimmt die Ausrichtung der Tiefe. */
export function beam(a, b, width, depth, front = Z, bevel = 0.01) {
  const ey = b.clone().sub(a);
  const len = ey.length();
  ey.normalize();
  const ez = front.clone().addScaledVector(ey, -front.dot(ey)).normalize();
  const ex = ey.clone().cross(ez);
  const g = prism(rect(-width / 2, 0, width / 2, len), depth, bevel);
  g.translate(0, 0, -depth / 2);
  return orient(g, ex, ey, ez, a);
}

/** Facettierte Flaeche aus Punktreihen (Reihen: unten -> oben, Spalten: im
 *  Uhrzeigersinn von aussen gesehen links -> rechts). */
export function loft(rows) {
  const pos = [];
  const put = (...p) => p.forEach((v) => pos.push(v[0], v[1], v[2]));
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < rows[r].length - 1; c++) {
      const [a, b] = [rows[r][c], rows[r][c + 1]];
      const [d, e] = [rows[r + 1][c], rows[r + 1][c + 1]];
      put(a, b, e, a, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Querschnitt (x, n) entlang eines Pfads in der (z, y)-Ebene – Kotfluegel. */
export function sweepFender(path, section) {
  const normals = path.map((p, i) => {
    const seg = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    };
    const n1 = i > 0 ? seg(path[i - 1], p) : seg(p, path[i + 1]);
    const n2 = i < path.length - 1 ? seg(p, path[i + 1]) : n1;
    const s = [n1[0] + n2[0], n1[1] + n2[1]];
    const k = 2 / (s[0] * s[0] + s[1] * s[1]); // Gehrung
    return [s[0] * k, s[1] * k];
  });
  const closed = [...section, section[0]];
  const rows = path.map((p, i) =>
    closed.map(([x, n]) => [x, p[1] + normals[i][1] * n, p[0] + normals[i][0] * n]));
  const caps = [rows[0], rows[rows.length - 1]].map((row, i) => {
    const pts = row.slice(0, -1);
    const tris = THREE.ShapeUtils.triangulateShape(section.map(([x, n]) => new THREE.Vector2(x, n)), []);
    const pos = [];
    // Kappe muss vom Pfad weg zeigen: Orientierung je Dreieck pruefen
    const out = i ? path[path.length - 1][0] - path[path.length - 2][0] : path[0][0] - path[1][0];
    for (const t of tris) {
      const [a, b, c] = t.map((k) => new THREE.Vector3(...pts[k]));
      const nz = b.clone().sub(a).cross(c.clone().sub(a)).z;
      for (const v of nz * out > 0 ? [a, b, c] : [a, c, b]) pos.push(v.x, v.y, v.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  });
  return mergeGeometries([loft(rows), ...caps]);
}

/** Gebogene Platte um die Kesselachse. theta 0 = oben, + = Richtung +X. */
export function arcPlate({ cy, r0, r1, z0, z1, t0 = -Math.PI, t1 = Math.PI, seg = 40 }) {
  const parts = [];
  const b = Math.min(0.014, (r1 - r0) / 3);
  // Profil (Radius, z) mit gefasten Aussenkanten
  const prof = [[r0, z1], [r1 - b, z1], [r1, z1 - b], [r1, z0 + b], [r1 - b, z0], [r0, z0]];
  for (let k = 0; k < prof.length - 1; k++) {
    const [pa, pb] = [prof[k], prof[k + 1]];
    const nz = pb[0] - pa[0];
    const nr = -(pb[1] - pa[1]);
    const l = Math.hypot(nz, nr);
    const pos = [];
    const nor = [];
    const uv = [];
    const put = (p, t) => {
      pos.push(p[0] * Math.sin(t), cy + p[0] * Math.cos(t), p[1]);
      nor.push((nr / l) * Math.sin(t), (nr / l) * Math.cos(t), nz / l);
      uv.push((p[1] - z0) / (z1 - z0), Math.abs(t) / Math.PI);
    };
    for (let i = 0; i < seg; i++) {
      const a = t0 + ((t1 - t0) * i) / seg;
      const c = t0 + ((t1 - t0) * (i + 1)) / seg;
      put(pa, a); put(pb, c); put(pb, a);
      put(pa, a); put(pa, c); put(pb, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    parts.push(g);
  }
  if (t1 - t0 < Math.PI * 2 - 1e-3) {
    for (const [t, s] of [[t0, 1], [t1, -1]]) {
      const p = (r, z) => [r * Math.sin(t), cy + r * Math.cos(t), z];
      const row0 = [p(r0, z0), p(r0, z1)];
      const row1 = [p(r1, z0), p(r1, z1)];
      parts.push(loft(s > 0 ? [row0, row1] : [row1, row0]));
    }
  }
  return mergeGeometries(parts);
}

/** Drehkoerper um Y (Profil unten -> oben), geglaettet oder facettiert. */
export function lathe(profile, seg = 20, flat = false) {
  const g = clean(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg));
  if (flat) g.computeVertexNormals();
  return g;
}

/** Halbkugel-Niete an Position p mit Aussennormale n. */
export function rivet(p, n, r = 0.02) {
  const g = clean(new THREE.SphereGeometry(r, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2));
  g.scale(1, 0.75, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, n.clone().normalize()));
  g.translate(p.x, p.y, p.z);
  return g;
}

/** Unregelmaessiger Felsbrocken. */
export function rock(cx, cy, cz, sx, sy, sz, seed) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const key = Math.round(p.getX(i) * 50) * 73 + Math.round(p.getY(i) * 50) * 179 + Math.round(p.getZ(i) * 50) * 283;
    const h = Math.sin(key * 12.9898 + seed * 78.233) * 43758.5453;
    const k = 0.86 + (h - Math.floor(h)) * 0.24;
    p.setXYZ(i, cx + p.getX(i) * sx * k, cy + p.getY(i) * sy * k, cz + p.getZ(i) * sz * k);
  }
  const out = clean(g);
  out.computeVertexNormals();
  return out;
}

// ---------- Lava (Vertexfarben: heller Kern, roter Rand) ----------
export const LAVA = {
  core: [1.0, 0.4, 0.03],
  mid: [1.0, 0.15, 0.004],
  edge: [0.62, 0.035, 0.0],
};

/** Weist allen Vertices eine Farbe zu; `fn(x, y, z)` darf variieren. */
export function tint(geo, color) {
  const p = geo.attributes.position;
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    out.set(typeof color === 'function' ? color(p.getX(i), p.getY(i), p.getZ(i)) : color, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

/** Leuchtendes Band entlang von Punkten, mit gluehendem Kern. */
export function lavaRibbon(points, widths, normals, bulge = 0.012) {
  const n = points.length;
  const rows = points.map((p, i) => {
    const tan = points[Math.min(i + 1, n - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
    const nor = (Array.isArray(normals) ? normals[i] : normals).clone().normalize();
    const side = tan.cross(nor).normalize();
    const w = (Array.isArray(widths) ? widths[i] : widths) / 2;
    return [-1, -0.45, 0.45, 1].map((s) => p.clone().addScaledVector(side, s * w)
      .addScaledVector(nor, Math.abs(s) < 1 ? bulge : -bulge * 0.3).toArray());
  });
  const g = loft(rows);
  const col = [];
  const c = [LAVA.edge, LAVA.core, LAVA.core, LAVA.edge];
  for (let r = 0; r < n - 1; r++) {
    for (let k = 0; k < 3; k++) col.push(...c[k], ...c[k + 1], ...c[k + 1], ...c[k], ...c[k + 1], ...c[k]);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Wuerfelprojektion der UVs in Weltmassstab – gleichmaessige Metallstruktur. */
export function boxUV(geo, scale = 0.7) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
      const [u, v] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
      uv[k * 2] = u * scale;
      uv[k * 2 + 1] = v * scale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Entfernt entartete Dreiecke, normiert Normalen und indiziert die Geometrie. */
export function finalize(geo) {
  const { position: p, normal: n } = geo.attributes;
  const [a, b, c] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  const keep = [];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    if (b.cross(c).lengthSq() > 1e-14) keep.push(i, i + 1, i + 2);
  }
  geo.setIndex(keep);
  geo.normalizeNormals();
  const g = mergeVertices(geo.toNonIndexed(), 1e-5);
  g.normalizeNormals();
  return g;
}

export { mergeGeometries };
