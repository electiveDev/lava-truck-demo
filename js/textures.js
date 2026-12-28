import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Prozedurale Canvas-Texturen (keine Bilddateien, deterministisch per Seed).
// ---------------------------------------------------------------------------

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas2d(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(canvas, { srgb = false, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Wolkige Flecken und feine Kratzer; kachelbar durch versetztes Mehrfachzeichnen.
function weathering(ctx, w, h, rand, { blotches, scratches }) {
  const wrap = (x, y, r, draw) => {
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      if (x + ox + r > 0 && x + ox - r < w && y + oy + r > 0 && y + oy - r < h) draw(x + ox, y + oy);
    }
  };
  for (let i = 0; i < blotches; i++) {
    const r = 10 + rand() * 60;
    const tone = rand() < 0.5 ? '0,0,0' : '255,240,225';
    const a = tone === '0,0,0' ? 0.13 : 0.045;
    wrap(rand() * w, rand() * h, r, (x, y) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${tone},${a})`);
      g.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < scratches; i++) {
    const a = rand() * Math.PI;
    const l = 4 + rand() * 34;
    ctx.strokeStyle = rand() < 0.6 ? `rgba(255,240,225,${0.04 + rand() * 0.1})` : `rgba(0,0,0,${0.1 + rand() * 0.2})`;
    ctx.lineWidth = 0.6 + rand() * 0.9;
    wrap(rand() * w, rand() * h, l, (x, y) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    });
  }
}

/** Geschwaerzter Panzerstahl (kachelbar): Farb- und Rauheitskarte. */
export function createSteelTextures(size = 512) {
  const [c, ctx] = canvas2d(size);
  ctx.fillStyle = '#c4c0bc';
  ctx.fillRect(0, 0, size, size);
  weathering(ctx, size, size, rng(11), { blotches: 170, scratches: 170 });

  const [rc, rctx] = canvas2d(size);
  rctx.fillStyle = '#b0b0b0';
  rctx.fillRect(0, 0, size, size);
  weathering(rctx, size, size, rng(23), { blotches: 220, scratches: 120 });
  return { map: texture(c, { srgb: true, repeat: true }), roughnessMap: texture(rc, { repeat: true }) };
}

/**
 * Kesselhaut mit Lava-Rissen. Die Pfade kommen in UV-Koordinaten (0..1) aus dem
 * Fahrzeugmodell und sind von der Seitenansicht der Referenz abgenommen.
 */
export function createBoilerTextures(lavaPaths, hairlines, size = 1024) {
  const rand = rng(5);
  // Zwischenpunkte versetzen, damit die Risse gezackt statt gerade verlaufen
  const jag = (pts) => {
    let p = pts.map(([u, v]) => [u * size, (1 - v) * size]);
    for (let it = 0; it < 3; it++) {
      const next = [p[0]];
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const o = (rand() - 0.5) * l * 0.22;
        next.push([(a[0] + b[0]) / 2 - ((b[1] - a[1]) / l) * o, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / l) * o], b);
      }
      p = next;
    }
    return p;
  };
  const stroke = (ctx, pts, width, color, blur = 0) => {
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (let i = 1; i < pts.length; i++) {
      // Breite schwankt leicht und laeuft bei `taper` zum Ende hin aus
      ctx.lineWidth = width * (0.8 + 0.4 * Math.abs(Math.sin(i * 1.7)));
      ctx.beginPath();
      ctx.moveTo(...pts[i - 1]);
      ctx.lineTo(...pts[i]);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  };
  const lava = lavaPaths.map(({ pts, w }) => ({ pts: jag(pts), w: (w * size) / 1024 }));
  const hair = hairlines.map((pts) => jag(pts));

  const [c, ctx] = canvas2d(size);
  ctx.fillStyle = '#c4c0bc';
  ctx.fillRect(0, 0, size, size);
  weathering(ctx, size, size, rng(31), { blotches: 260, scratches: 260 });
  hair.forEach((p) => stroke(ctx, p, 2.4, 'rgba(10,8,7,0.85)'));
  lava.forEach(({ pts, w }) => stroke(ctx, pts, w * 2.1, 'rgba(24,12,8,0.9)', 8));

  const [ec, ectx] = canvas2d(size);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, size, size);
  lava.forEach(({ pts, w }) => stroke(ectx, pts, w * 1.5, 'rgba(190,38,0,0.55)', 26));
  lava.forEach(({ pts, w }) => stroke(ectx, pts, w, '#ff5a00', 6));
  lava.forEach(({ pts, w }) => stroke(ectx, pts, w * 0.42, '#ffb52e', 2));
  return { map: texture(c, { srgb: true }), emissiveMap: texture(ec, { srgb: true }) };
}

/** Auge: gelbe Iris mit orangem Rand und geschlitzter Pupille. */
export function createEyeTexture(size = 256) {
  const [c, ctx] = canvas2d(size);
  const g = ctx.createRadialGradient(size * 0.5, size * 0.42, size * 0.05, size * 0.5, size * 0.45, size * 0.62);
  g.addColorStop(0, '#ffd640');
  g.addColorStop(0.55, '#ffb414');
  g.addColorStop(1, '#ff6a00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#120400';
  ctx.beginPath();
  ctx.ellipse(size * 0.47, size * 0.36, size * 0.085, size * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  return texture(c, { srgb: true });
}
