import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { ball, blend, carve, ripple, type Sdf } from '../render/sculpt';
import { glowSprite, seeded } from './decor';
import { clock, copies } from './spaceKit';

/*
 * Everything beyond Star Station: the nebula and stars, the living planet it
 * orbits, distant worlds, asteroids and a passing comet.
 */

const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { s += noise(p) * a; p = p * 2.03 + 11.7; a *= 0.5; }
    return s;
  }
`;

const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const WORLD_VERTEX = /* glsl */ `
  varying vec3 vPos, vN, vV;
  void main() {
    vPos = normalize(position);
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** Distant worlds are lit from low down, so they show a night side. */
const FAR_SUN = new THREE.Vector3(0.8, 0.42, 0.42).normalize();

function nebula(): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(240, 48, 32),
    new THREE.ShaderMaterial({
      vertexShader: WORLD_VERTEX,
      fragmentShader: /* glsl */ `
        varying vec3 vPos;
        ${NOISE}
        void main() {
          vec3 d = normalize(vPos);
          vec3 warp = vec3(fbm(d * 2.1), fbm(d * 2.1 + 7.0), fbm(d * 2.1 + 19.0));
          float gas = fbm(d * 2.4 + warp * 1.7);
          float dust = fbm(d * 5.2 - warp * 2.0);
          // A tilted band where the gas is thickest.
          float band = exp(-pow(dot(d, normalize(vec3(0.25, 0.62, -0.74))) * 2.0, 2.0));
          vec3 col = mix(vec3(0.006, 0.008, 0.028), vec3(0.018, 0.012, 0.06), gas);
          col += vec3(0.42, 0.07, 0.34) * smoothstep(0.46, 0.8, gas) * (0.25 + band);
          col += vec3(0.05, 0.26, 0.44) * smoothstep(0.42, 0.78, warp.y) * (0.2 + band * 0.8);
          col += vec3(0.95, 0.4, 0.16) * pow(smoothstep(0.5, 0.85, gas * 0.6 + warp.x * 0.5), 2.0) * band * 1.4;
          col *= 0.35 + 0.65 * smoothstep(0.62, 0.36, dust);
          gl_FragColor = vec4(col, 1.0);
          ${OUTPUT}
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  dome.renderOrder = -0.9;
  return dome;
}

/** Twinkling stars: mostly pinpricks, a few big ones with a cross flare. */
function stars(): THREE.Points {
  const n = 2600;
  const pos = new Float32Array(n * 3);
  const data = new Float32Array(n * 2);
  const tint = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  const tints = [0xffffff, 0xcfe0ff, 0xffe3b8, 0xffc4d8, 0xaef0ff].map((c) => new THREE.Color(c));
  const rand = seeded(7);
  for (let i = 0; i < n; i++) {
    do v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    while (v.lengthSq() > 1);
    v.setLength(230).toArray(pos, i * 3);
    data.set([rand() * 100, rand() ** 9], i * 2);
    tints[i % tints.length].toArray(tint, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('data', new THREE.BufferAttribute(data, 2));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  return new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { time: clock },
      vertexShader: /* glsl */ `
        uniform float time;
        attribute vec2 data;
        attribute vec3 tint;
        varying vec3 vTint;
        varying float vBig;
        void main() {
          vBig = data.y;
          vTint = tint * (0.65 + 0.35 * sin(time * (1.0 + fract(data.x) * 2.5) + data.x)) * (0.5 + data.y * 2.0);
          gl_PointSize = 2.2 + data.y * 20.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTint;
        varying float vBig;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
          float r = length(p);
          float core = exp(-r * r * mix(2.5, 26.0, min(1.0, vBig * 4.0)));
          float flare = smoothstep(0.1, 0.5, vBig) * (max(0.0, 1.0 - p.x) * exp(-p.y * 22.0) + max(0.0, 1.0 - p.y) * exp(-p.x * 22.0));
          gl_FragColor = vec4(vTint * (core + flare * 0.6) * smoothstep(1.0, 0.7, max(p.x, p.y)), 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
}

/** Thin shell of air glowing round a world's edge. */
function atmosphere(r: number, color: number, power: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(color).multiplyScalar(power) }, sun: { value: FAR_SUN } },
      vertexShader: WORLD_VERTEX,
      fragmentShader: /* glsl */ `
        uniform vec3 tint, sun;
        varying vec3 vN, vV;
        void main() {
          float k = clamp(-dot(normalize(vN), normalize(vV)), 0.0, 1.0);
          float day = smoothstep(-0.35, 0.5, dot(normalize(vN), sun));
          gl_FragColor = vec4(tint * pow(k, 2.6) * 3.2 * (0.12 + day), 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
}

/** The world the station orbits: seas, rust-red continents, drifting storms, lit cities at night. */
function homeworld(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(140, 128, 96),
    new THREE.ShaderMaterial({
      uniforms: { time: clock, sun: { value: FAR_SUN } },
      vertexShader: WORLD_VERTEX,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform vec3 sun;
        varying vec3 vPos, vN, vV;
        ${NOISE}
        void main() {
          vec3 p = normalize(vPos), n = normalize(vN), v = normalize(vV);
          float land = fbm(p * 5.0 + fbm(p * 9.0) * 0.6);
          float shore = smoothstep(0.505, 0.525, land);
          float high = smoothstep(0.53, 0.72, land);
          vec3 sea = mix(vec3(0.02, 0.24, 0.34), vec3(0.008, 0.06, 0.2), smoothstep(0.5, 0.34, land));
          vec3 ground = mix(vec3(0.17, 0.3, 0.16), vec3(0.5, 0.2, 0.12), high);
          ground = mix(ground, vec3(0.75, 0.6, 0.5), smoothstep(0.7, 0.8, land));
          vec3 col = mix(sea, ground, shore) * (0.75 + 0.5 * noise(p * 60.0));
          vec3 q = p * 6.5 + vec3(time * 0.006, 0.0, time * 0.004);
          vec3 w = q + fbm(q * 0.9 + 4.0) * 2.2;
          float cloud = smoothstep(0.5, 0.74, fbm(w));
          col *= 1.0 - smoothstep(0.5, 0.74, fbm(w + sun * 0.12)) * 0.45;
          col = mix(col, vec3(0.86, 0.8, 0.82), cloud * 0.9);
          float lit = dot(n, sun);
          float day = smoothstep(-0.12, 0.45, lit);
          float glint = pow(max(dot(reflect(-sun, n), v), 0.0), 40.0) * (1.0 - shore) * (1.0 - cloud);
          vec3 light = mix(vec3(0.95, 0.42, 0.24), vec3(1.0, 0.95, 0.88), smoothstep(0.0, 0.5, lit)) * day * 0.5;
          col = col * (light + vec3(0.014, 0.018, 0.05)) + vec3(1.0, 0.8, 0.5) * glint * 0.5 * day;
          // Cities strung along the coasts come on after dark.
          float town = smoothstep(0.72, 0.9, noise(p * 130.0)) * smoothstep(0.45, 0.7, noise(p * 26.0)) * shore * (1.0 - high);
          col += vec3(1.0, 0.62, 0.24) * town * (1.0 - day) * (1.0 - cloud) * 1.6;
          float air = pow(1.0 - max(dot(n, v), 0.0), 2.6);
          col += vec3(0.12, 0.42, 0.85) * air * (0.05 + day) * 0.9;
          gl_FragColor = vec4(col, 1.0);
          ${OUTPUT}
        }`,
    }),
  );
  g.add(body, atmosphere(146, 0x3f9cff, 0.9));
  g.userData.body = body;
  return g;
}

/** Banded gas world, optionally with a disc of fine rings. */
function gasWorld(r: number, colors: [number, number, number], ringTint?: number): THREE.Group {
  const g = new THREE.Group();
  const [a, b, c] = colors.map((h) => new THREE.Color(h));
  g.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(r, 64, 48),
      new THREE.ShaderMaterial({
        uniforms: { a: { value: a }, b: { value: b }, c: { value: c }, sun: { value: FAR_SUN } },
        vertexShader: WORLD_VERTEX,
        fragmentShader: /* glsl */ `
          uniform vec3 a, b, c, sun;
          varying vec3 vPos, vN, vV;
          ${NOISE}
          void main() {
            vec3 p = normalize(vPos), n = normalize(vN);
            float y = p.y + (fbm(vec3(p.x * 3.0, p.y * 16.0, p.z * 3.0)) - 0.5) * 0.16;
            float k = noise(vec3(1.0, y * 9.0, 2.0)) * 0.65 + noise(vec3(5.0, y * 27.0, 2.0)) * 0.35;
            vec3 col = mix(mix(a, b, smoothstep(0.25, 0.6, k)), c, smoothstep(0.6, 0.85, k));
            float lit = smoothstep(-0.15, 0.9, dot(n, sun));
            float air = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 3.0);
            gl_FragColor = vec4(col * (lit + 0.015) + mix(a, vec3(1.0), 0.3) * air * lit * 0.7, 1.0);
            ${OUTPUT}
          }`,
      }),
    ),
  );
  if (ringTint !== undefined) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 1.35, r * 2.3, 128, 1),
      new THREE.ShaderMaterial({
        uniforms: { tint: { value: new THREE.Color(ringTint) }, r: { value: r } },
        vertexShader: /* glsl */ `
          varying vec2 vP;
          void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 tint; uniform float r;
          varying vec2 vP;
          ${NOISE}
          void main() {
            float k = length(vP) / r;
            float n = noise(vec3(k * 26.0, 0.0, 0.0)) * 0.6 + noise(vec3(k * 90.0, 3.0, 0.0)) * 0.4;
            float gap = smoothstep(0.015, 0.03, abs(k - 1.86));
            float a = smoothstep(1.35, 1.42, k) * smoothstep(2.3, 2.15, k) * smoothstep(0.2, 0.7, n) * gap;
            gl_FragColor = vec4(tint * (0.5 + n * 0.6), a * 0.85);
            ${OUTPUT}
          }`,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  return g;
}

/** Cratered, knobbly rock. Three shapes, reused at every size. */
export function asteroid(kind: number): THREE.Mesh {
  return cachedModel(`station:asteroid:${kind}`, () => {
    const rand = seeded(40 + kind);
    const at = (d: number): [number, number, number] => {
      const v = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).setLength(d);
      return [v.x, v.y, v.z];
    };
    const lumps: Sdf[] = [ball(0, 0, 0, 0.72)];
    for (let i = 0; i < 5; i++) lumps.push(ball(...at(0.4), 0.4 + rand() * 0.18));
    const pits = Array.from({ length: 11 }, () => ball(...at(1.02), 0.14 + rand() * 0.2));
    const rock = ripple(carve(0.07, blend(0.2, ...lumps), ...pits), (x, y, z) => Math.sin(x * 9 + y * 4) * Math.sin(y * 8 - z * 5) * Math.sin(z * 9 + 1) * 0.025);
    const pale = new THREE.Color(0xa98f8c);
    return new Model().sculpt(rock, 0x574a62, { cell: 0.15, min: [-1.15, -1.15, -1.15], max: [1.15, 1.15, 1.15], finish: 'stone', paint: (c, x, y, z) => void c.lerp(pale, THREE.MathUtils.smoothstep(Math.hypot(x, y, z), 0.72, 1)) });
  });
}

/** Adds the whole backdrop and returns its animation. */
export function buildSky(scene: THREE.Scene): (t: number) => void {
  scene.add(nebula(), stars());

  const home = homeworld();
  home.position.set(26, -205, -62);
  home.rotation.set(0.5, 0, 0.3);
  scene.add(home);

  const big = gasWorld(15, [0xb5562e, 0xe9b27a, 0xf6e2c0], 0xd9a878);
  big.position.set(-68, -6, -130);
  big.rotation.set(0.35, 0, 0.4);
  const teal = gasWorld(7, [0x14587a, 0x2fb0a8, 0xa8ecd0]);
  teal.position.set(74, 12, -120);
  const violet = gasWorld(9, [0x3c2478, 0x8a48b8, 0xe08ad0], 0xb58ae0);
  violet.position.set(-105, -80, -30);
  violet.rotation.set(-0.5, 0, 0.5);
  scene.add(big, teal, violet);

  // Asteroid belt sweeping slowly round below the station.
  const rand = seeded(0x57a);
  const belt = new THREE.Group();
  for (let kind = 0; kind < 3; kind++) {
    belt.add(
      copies(
        asteroid(kind),
        Array.from({ length: 26 }, () => {
          const a = rand() * Math.PI * 2;
          const r = 36 + rand() * 13;
          return { p: new THREE.Vector3(Math.cos(a) * r, -10 + (rand() - 0.5) * 6, Math.sin(a) * r), ry: rand() * 6, s: 0.25 + rand() ** 2 * 1.5 };
        }),
        false,
      ),
    );
  }
  scene.add(belt);

  // Comet streaking across the far sky now and then.
  const comet = new THREE.Group();
  comet.add(glowSprite(0xffffff, 7, 1));
  for (let i = 1; i < 14; i++) {
    const tail = glowSprite(i < 6 ? 0x9fe4ff : 0xff9ad0, 6 - i * 0.36, 0.6 - i * 0.04);
    tail.position.x = -i * 1.9;
    comet.add(tail);
  }
  comet.rotation.z = -0.35;
  scene.add(comet);

  return (t) => {
    (home.userData.body as THREE.Object3D).rotation.y = t * 0.0025;
    big.children[0].rotation.y = t * 0.02;
    belt.rotation.y = t * 0.02;
    // One pass every 25 seconds.
    const k = (t % 25) / 6;
    comet.visible = k < 1;
    comet.position.set(-140 + k * 280, 30 - k * 40, -150);
  };
}
