import * as THREE from 'three';
import { Model } from '../render/model';
import { seeded } from './decor';
import { ReefMaterial, reefInstances, reefTime } from './reefKit';
import { CURRENTS, type Current } from './reefLayout';
import type { Space } from './types';

/*
 * The rushing streams between the reef's levels: a ribboned tube of water,
 * arrows and bubbles racing along it, and a whirl over each mouth. The mouth
 * that swallows players burns gold; the one that spits them out stays calm.
 */

const STREAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vEdge;
  uniform float time;
  void main() {
    vUv = uv;
    vec3 p = position + normal * (sin(uv.x * 26.0 + uv.y * 6.283 - time * 3.0) * 0.09 - 0.35 * smoothstep(0.12, 0.0, min(uv.x, 1.0 - uv.x)));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vEdge = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;

const STREAM_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vEdge;
  uniform float phase;
  uniform float strength;
  uniform vec3 color;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    // The second axis wraps round the tube.
    float a = mod(i.y, 8.0), b = mod(i.y + 1.0, 8.0);
    return mix(mix(hash(vec2(i.x, a)), hash(vec2(i.x + 1.0, a)), f.x), mix(hash(vec2(i.x, b)), hash(vec2(i.x + 1.0, b)), f.x), f.y);
  }
  void main() {
    float along = vUv.x * 9.0 - phase;
    float twist = vUv.y * 8.0 + vUv.x * 6.0;
    float streak = smoothstep(0.5, 0.95, noise(vec2(along, twist)) * 0.7 + noise(vec2(along * 2.3 + 9.0, twist)) * 0.4);
    float ends = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
    float a = (pow(vEdge, 2.2) * 0.42 + streak * 0.5 + 0.05) * ends * strength;
    gl_FragColor = vec4(mix(color, vec3(1.0), streak * 0.6) * 1.15, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WHIRL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float spin;
  uniform float strength;
  uniform vec3 color;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float arms = pow(0.5 + 0.5 * sin(a * 4.0 + r * 7.0 - spin), 3.0);
    // Leaves the tile's emblem readable.
    float ring = smoothstep(0.5, 0.6, r) * smoothstep(1.0, 0.72, r);
    gl_FragColor = vec4(color * (0.9 + arms * 1.3), ring * (0.35 + arms * 0.65) * strength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FLAT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HOT = new THREE.Color(0xff9d0a);
const CALM = new THREE.Color(0x4fd8ff);
const ARROWS = 6;
const BUBBLES = 26;

interface Stream {
  current: Current;
  water: THREE.ShaderMaterial;
  whirls: { top: THREE.ShaderMaterial; bottom: THREE.ShaderMaterial };
  /** Bubble offsets: along, angle, distance from the middle, size. */
  specks: [number, number, number, number][];
}

/** Everything seen of the currents. `flow` runs from 1 (sinking) to -1 (rising). */
export class CurrentsView {
  readonly group = new THREE.Group();
  private streams: Stream[] = [];
  private arrows: THREE.InstancedMesh;
  private bubbles: THREE.InstancedMesh;
  private flow = 1;
  private target = 1;
  private phase = 0;
  private last = 0;

  constructor(spaces: Space[]) {
    const rand = seeded(77);
    for (const current of CURRENTS) {
      const shader = (fragmentShader: string, vertexShader: string, uniforms: Record<string, unknown>) =>
        new THREE.ShaderMaterial({
          vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
          uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
        });
      const water = shader(STREAM_FRAG, STREAM_VERT, { phase: 0, time: 0, strength: 1, color: new THREE.Color(0x7fe9ff) });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(current.curve, 90, 0.95, 20), water);
      tube.renderOrder = 3;
      this.group.add(tube);
      const whirl = (id: number) => {
        const mat = shader(WHIRL_FRAG, FLAT_VERT, { spin: 0, strength: 1, color: CALM.clone() });
        const disc = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), mat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.copy(spaces[id].pos).y += 0.3;
        disc.renderOrder = 2;
        this.group.add(disc);
        return mat;
      };
      this.streams.push({
        current, water,
        whirls: { top: whirl(current.top), bottom: whirl(current.bottom) },
        specks: Array.from({ length: BUBBLES }, () => [rand(), rand() * Math.PI * 2, 0.25 + rand() * 0.6, 0.05 + rand() * 0.09]),
      });
    }
    const chevron = new THREE.Shape([[-0.42, -0.3], [0, 0.12], [0.42, -0.3], [0.42, 0.02], [0, 0.44], [-0.42, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
    const arrow = new Model().add(new THREE.ExtrudeGeometry(chevron, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), 0xffd23c, { at: [0, 0, -0.05], glow: 0.8, roughness: 0.3 });
    this.arrows = reefInstances(arrow.geometry(), new ReefMaterial({ side: THREE.DoubleSide }), CURRENTS.length * ARROWS, false);
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), bubbleMaterial(), CURRENTS.length * BUBBLES);
    this.arrows.frustumCulled = this.bubbles.frustumCulled = false;
    this.group.add(this.arrows, this.bubbles);
  }

  /** Points the water down (1) or up (-1); it swings round over a second unless `now`. */
  turn(down: boolean, now = false): void {
    this.target = down ? 1 : -1;
    if (now) this.flow = this.target;
  }

  update(t: number): void {
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    this.flow += Math.sign(this.target - this.flow) * Math.min(Math.abs(this.target - this.flow), dt * 1.6);
    this.phase += this.flow * dt;
    const dir = Math.sign(this.flow) || 1;
    const force = Math.abs(this.flow);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    const toCamera = new THREE.Vector3(0, 16, 14).normalize();
    this.streams.forEach((s, si) => {
      s.water.uniforms.phase.value = this.phase * 3.2;
      s.water.uniforms.time.value = t;
      s.water.uniforms.strength.value = 0.45 + 0.55 * force;
      const down = this.flow > 0;
      for (const [mat, hot] of [[s.whirls.top, down], [s.whirls.bottom, !down]] as const) {
        mat.uniforms.spin.value = t * (hot ? 5 : 1.5);
        mat.uniforms.strength.value = hot ? 1 : 0.4;
        (mat.uniforms.color.value as THREE.Color).copy(hot ? HOT : CALM);
      }
      const wrap = (n: number) => n - Math.floor(n);
      for (let i = 0; i < ARROWS; i++) {
        const k = wrap(i / ARROWS + this.phase * 0.22);
        s.current.curve.getPointAt(k, p);
        s.current.curve.getTangentAt(k, tan).multiplyScalar(dir);
        // Flat side toward the camera so the arrows always read.
        side.crossVectors(tan, toCamera).normalize();
        up.crossVectors(side, tan);
        const size = force * Math.min(1, Math.min(k, 1 - k) * 9) + 0.001;
        m.makeBasis(side, tan, up).setPosition(p).scale(side.setScalar(size));
        this.arrows.setMatrixAt(si * ARROWS + i, m);
      }
      s.specks.forEach(([off, a, r, size], i) => {
        const k = wrap(off + this.phase * (0.24 + (i % 5) * 0.03));
        s.current.curve.getPointAt(k, p);
        const turn = a + t * 2 + k * 9;
        p.x += Math.cos(turn) * r;
        p.y += Math.sin(turn) * r;
        // Shrink away at either end of the stream, so a bubble starting over never pops.
        const fade = size * Math.min(1, Math.min(k, 1 - k) * 12) + 0.0005;
        m.makeScale(fade, fade, fade).setPosition(p);
        this.bubbles.setMatrixAt(si * BUBBLES + i, m);
      });
    });
    this.arrows.instanceMatrix.needsUpdate = true;
    this.bubbles.instanceMatrix.needsUpdate = true;
  }
}

/** Clear bubble: a bright rim, a sky glint and next to nothing in between. */
export function bubbleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { reefTime },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      uniform float reefTime;
      void main() {
        vec3 p = position;
        #ifdef USE_INSTANCING
          p *= 1.0 + 0.09 * sin(reefTime * 7.0 + float(gl_InstanceID) + position.y * 2.0);
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        #else
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
        #endif
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec3 n = normalize(vN);
        float rim = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.4);
        float glint = smoothstep(0.93, 0.98, dot(n, normalize(vec3(0.35, 0.6, 0.72)))) + 0.4 * smoothstep(0.95, 0.99, dot(n, normalize(vec3(-0.5, -0.5, 0.7))));
        gl_FragColor = vec4(mix(vec3(0.55, 0.92, 1.0), vec3(1.0), glint) * 1.2, min(1.0, 0.1 + rim * 0.75 + glint));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
