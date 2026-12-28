import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Prozedurale Canvas-Texturen fuer den Lava-Truck.
// Alle Texturen werden zur Laufzeit generiert (keine externen Bilddateien),
// dadurch bleibt das Projekt komplett statisch und GitHub-Pages-kompatibel.
// ---------------------------------------------------------------------------

// Seeded RNG (mulberry32), damit Farb- und Emissive-Risse exakt uebereinstimmen.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

// Erzeugt organische, stark verzweigte Riss-Pfade (Random Walk mit Abzweigungen).
function generateCrackPaths(rand, count, size) {
  const paths = [];
  for (let i = 0; i < count; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let angle = rand() * Math.PI * 2;
    const points = [[x, y]];
    const segments = 7 + Math.floor(rand() * 8);
    for (let s = 0; s < segments; s++) {
      angle += (rand() - 0.5) * 0.9;
      const len = 14 + rand() * 36;
      x += Math.cos(angle) * len;
      y += Math.sin(angle) * len;
      points.push([x, y]);
      if (rand() < 0.5) {
        // Abzweigung
        let bx = x;
        let by = y;
        let ba = angle + (rand() < 0.5 ? 1 : -1) * (0.5 + rand() * 0.9);
        const branch = [[bx, by]];
        const bSegs = 3 + Math.floor(rand() * 4);
        for (let b = 0; b < bSegs; b++) {
          ba += (rand() - 0.5) * 0.6;
          const bl = 10 + rand() * 22;
          bx += Math.cos(ba) * bl;
          by += Math.sin(ba) * bl;
          branch.push([bx, by]);
        }
        paths.push(branch);
      }
    }
    paths.push(points);
  }
  return paths;
}

// Zeichnet Pfade als weiche Kurven (quadratische Segmente ueber Mittelpunkte),
// damit die Risse organisch statt kantig wirken.
function strokePaths(ctx, paths, style) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const path of paths) {
    if (path.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length - 1; i++) {
      const mx = (path[i][0] + path[i + 1][0]) / 2;
      const my = (path[i][1] + path[i + 1][1]) / 2;
      ctx.quadraticCurveTo(path[i][0], path[i][1], mx, my);
    }
    const last = path[path.length - 1];
    ctx.lineTo(last[0], last[1]);
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    ctx.shadowColor = style.shadow || 'transparent';
    ctx.shadowBlur = style.blur || 0;
    ctx.globalAlpha = style.alpha === undefined ? 1 : style.alpha;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

// Warmes, dunkles Gunmetal mit dicken, organischen Lava-Adern:
// heller Gelb-Weiss-Kern, orangefarbener Halo, verkohlte dunkle Raender.
// Liefert { map, emissiveMap } – beide teilen sich exakt dieselben Pfade.
export function createLavaTextures(size = 512) {
  const rand = mulberry32(20240817);
  const paths = generateCrackPaths(rand, 9, size);

  // Glut-Bereiche (weiche radiale Flecken), auf beiden Maps an identischen Stellen
  const blobs = [];
  for (let i = 0; i < 4; i++) {
    blobs.push({
      x: rand() * size,
      y: rand() * size,
      r: 60 + rand() * 60,
    });
  }

  // --- Farb-Map: warmes dunkles Metall, Platten-Nahta, Kratzer, Risse ---
  const colorCanvas = makeCanvas(size);
  const cctx = colorCanvas.getContext('2d');
  cctx.fillStyle = '#38352f';
  cctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 5000; i++) {
    const g = 40 + Math.floor(rand() * 40);
    cctx.fillStyle = `rgba(${g},${g - 2},${g - 6},${0.05 + rand() * 0.08})`;
    cctx.fillRect(rand() * size, rand() * size, 1 + rand() * 3, 1 + rand() * 3);
  }

  cctx.strokeStyle = 'rgba(14,12,10,0.5)';
  cctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    cctx.beginPath();
    cctx.moveTo((i * size) / 4, 0);
    cctx.lineTo((i * size) / 4, size);
    cctx.stroke();
    cctx.beginPath();
    cctx.moveTo(0, (i * size) / 4);
    cctx.lineTo(size, (i * size) / 4);
    cctx.stroke();
  }

  for (let i = 0; i < 70; i++) {
    cctx.strokeStyle = `rgba(170,165,155,${0.03 + rand() * 0.05})`;
    cctx.lineWidth = 1;
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * Math.PI;
    const l = 10 + rand() * 40;
    cctx.beginPath();
    cctx.moveTo(x, y);
    cctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    cctx.stroke();
  }

  // Glut-Bereiche (dunkelrot unterlegt)
  for (const b of blobs) {
    const g = cctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, 'rgba(110,34,8,0.4)');
    g.addColorStop(1, 'rgba(110,34,8,0)');
    cctx.fillStyle = g;
    cctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }

  // Dicke Riss-Adern: verkohlter Rand, gluehender Mittelstreifen, heller Kern
  strokePaths(cctx, paths, { color: '#0d0603', width: 12, alpha: 0.95 });
  strokePaths(cctx, paths, { color: '#8a3408', width: 7, alpha: 0.95 });
  strokePaths(cctx, paths, { color: '#ffb020', width: 3, alpha: 1 });

  // --- Emissive-Map: schwarz mit gluehenden Adern und Glut-Flecken ---
  const emissiveCanvas = makeCanvas(size);
  const ectx = emissiveCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  for (const b of blobs) {
    const g = ectx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, 'rgba(255,110,0,0.3)');
    g.addColorStop(0.6, 'rgba(255,110,0,0.12)');
    g.addColorStop(1, 'rgba(255,110,0,0)');
    ectx.fillStyle = g;
    ectx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }

  strokePaths(ectx, paths, { color: '#ff6a00', width: 10, blur: 18, shadow: '#ff6a00', alpha: 0.95 });
  strokePaths(ectx, paths, { color: '#ff9a10', width: 6, blur: 9, shadow: '#ffb020' });
  strokePaths(ectx, paths, { color: '#ffe08a', width: 2.5, blur: 4, shadow: '#ffd27a' });

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 8;

  return { map, emissiveMap };
}

// Dezente Rausch-Textur, dient als roughnessMap fuer Metall.
export function createMetalRoughnessTexture(size = 256) {
  const rand = mulberry32(777);
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3000; i++) {
    const v = 110 + Math.floor(rand() * 70);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Radialer Glow (weiss), als additiver Sprite fuer Augen, Feuer, Felgen.
export function createGlowTexture(size = 128) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Weicher Rauch-Punkt fuer die Partikelsysteme der Schornsteine.
export function createSmokeTexture(size = 64) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
