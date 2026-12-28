import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Feuer, Rauch und Funken als zustandslose GPU-Partikel: die Bewegung wird
// komplett im Vertex-Shader aus uTime berechnet (1 Draw Call je System, keine
// CPU-Kosten pro Frame).
// ---------------------------------------------------------------------------

const vertexShader = /* glsl */ `
  attribute vec4 aSeed;            // x: Phase, y/z: Streuung, w: Groesse
  uniform float uTime, uRate, uSize, uGrow, uSpread, uTurb, uHeight;
  uniform vec3 uVelocity;
  varying float vLife;
  varying float vSeed;
  void main() {
    float life = fract(aSeed.x + uTime * uRate * (0.75 + aSeed.w * 0.5));
    vLife = life;
    vSeed = aSeed.y;
    vec3 p = position + uVelocity * life * (0.6 + 0.8 * aSeed.w);
    float a = aSeed.y * 6.2831 + uTime * (aSeed.z - 0.5) * 2.0;
    p.xz += vec2(cos(a), sin(a)) * uSpread * (0.3 + life) * aSeed.z;
    p.x += sin(uTime * 3.0 + aSeed.x * 40.0 + life * 6.0) * uTurb * life;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = uSize * (0.6 + 0.7 * aSeed.w) * mix(1.0, uGrow, life);
    gl_PointSize = size * uHeight * projectionMatrix[1][1] * 0.5 / -mv.z;
  }
`;

const fragmentHead = /* glsl */ `
  uniform float uOpacity;
  varying float vLife;
  varying float vSeed;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float puff() {
    vec2 q = gl_PointCoord - 0.5;
    float n = noise(gl_PointCoord * 4.0 + vSeed * 50.0) * 0.6 + noise(gl_PointCoord * 9.0 - vSeed * 30.0) * 0.4;
    return smoothstep(0.5, 0.08, length(q) + (n - 0.5) * 0.34);
  }
`;

const fragmentTail = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const fragments = {
  fire: `${fragmentHead}
  void main() {
    vec3 hot = vec3(1.0, 0.5, 0.03), mid = vec3(0.95, 0.19, 0.004), cold = vec3(0.35, 0.02, 0.0);
    vec3 col = vLife < 0.4 ? mix(hot, mid, vLife / 0.4) : mix(mid, cold, (vLife - 0.4) / 0.6);
    float a = puff() * smoothstep(0.0, 0.08, vLife) * pow(1.0 - vLife, 1.2) * uOpacity;
    gl_FragColor = vec4(col, a);
  ${fragmentTail}`,
  smoke: `${fragmentHead}
  void main() {
    float a = puff() * smoothstep(0.0, 0.12, vLife) * pow(1.0 - vLife, 1.4) * uOpacity;
    gl_FragColor = vec4(mix(vec3(0.42), vec3(0.2), vLife), a);
  ${fragmentTail}`,
  ember: `${fragmentHead}
  void main() {
    float d = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vec3(2.4, 0.6, 0.06), d * (1.0 - vLife) * uOpacity);
  ${fragmentTail}`,
};

/** @param origins Liste von THREE.Vector3; Partikel werden gleichmaessig verteilt. */
export function createParticles(name, kind, origins, count, opts, rand) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    origins[i % origins.length].toArray(pos, i * 3);
    seed.set([rand(), rand(), rand(), rand()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));

  const material = new THREE.ShaderMaterial({
    name,
    vertexShader,
    fragmentShader: fragments[kind],
    transparent: true,
    depthWrite: false,
    blending: kind === 'smoke' ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uHeight: { value: 800 },
      uRate: { value: opts.rate },
      uSize: { value: opts.size },
      uGrow: { value: opts.grow },
      uSpread: { value: opts.spread },
      uTurb: { value: opts.turbulence },
      uVelocity: { value: opts.velocity },
      uOpacity: { value: opts.opacity },
    },
  });
  const points = new THREE.Points(geo, material);
  points.name = name;
  points.frustumCulled = false; // Bounding Box kennt die Shader-Bewegung nicht
  const viewport = new THREE.Vector4();
  points.onBeforeRender = (renderer) => {
    material.uniforms.uHeight.value = renderer.getCurrentViewport(viewport).w;
  };
  return points;
}
