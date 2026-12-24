import * as THREE from 'three';
import { FLOOR, SEA_RANGE, type Terrain } from './pirateTerrain';

/*
 * The cove's sea. It is lit by the same sun, shadows and sky reflections as
 * everything else; the island heights tell it how deep it is, so it runs from
 * clear shallows over the sand to deep blue, and breaks into lacy foam along
 * every beach, hull and rock.
 */

const SIZE = 256;
let waves: THREE.DataTexture | null = null;

/** Tiling swell: slopes in rg, height in b, a second foamier pattern in a. */
function waveTexture(): THREE.DataTexture {
  if (waves) return waves;
  const sets = [0, 1].map((k) =>
    Array.from({ length: 34 }, (_, i) => {
      const a = i * 2.39996 + k * 1.3;
      const f = 2 + ((i * 7 + k * 3) % 17) * (k ? 1.1 : 0.7);
      const kx = Math.round(Math.cos(a) * f);
      const ky = Math.round(Math.sin(a) * f) || 1;
      return { kx, ky, p: i * 1.93 + k, amp: 1 / Math.hypot(kx, ky) ** 0.9 };
    }),
  );
  const data = new Uint8Array(SIZE * SIZE * 4);
  const TAU = Math.PI * 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = [0, 0, 0, 0];
      sets.forEach((set, k) => {
        for (const w of set) {
          const ph = ((w.kx * x + w.ky * y) / SIZE) * TAU + w.p;
          v[k ? 3 : 2] += Math.sin(ph) * w.amp;
          if (k) continue;
          v[0] += Math.cos(ph) * w.amp * w.kx;
          v[1] += Math.cos(ph) * w.amp * w.ky;
        }
      });
      const o = (y * SIZE + x) * 4;
      const byte = (n: number) => Math.max(0, Math.min(255, 127.5 + n * 127.5));
      data[o] = byte(v[0] * 0.09);
      data[o + 1] = byte(v[1] * 0.09);
      data[o + 2] = byte(v[2] * 0.3);
      data[o + 3] = byte(v[3] * 0.34);
    }
  }
  waves = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.magFilter = THREE.LinearFilter;
  waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.generateMipmaps = true;
  waves.anisotropy = 4;
  waves.needsUpdate = true;
  return waves;
}

const PARS = /* glsl */ `
  uniform float time;
  uniform float sea;
  uniform sampler2D heightMap;
  uniform sampler2D waveMap;
  uniform vec4 bounds;
  varying vec3 vWorld;
  vec3 seaNormal;
  float seaRough;
`;

const COLOR = /* glsl */ `
  {
    vec2 uv = (vWorld.xz - bounds.xy) / bounds.zw;
    vec2 field = texture2D(heightMap, uv).rg;
    float open = step(uv.x, 0.0) + step(uv.y, 0.0) + step(1.0, uv.x) + step(1.0, uv.y);
    float h = open > 0.0 ? ${FLOOR.toFixed(3)} : field.r * ${SEA_RANGE.toFixed(3)} + ${FLOOR.toFixed(3)};
    float wake = open > 0.0 ? 0.0 : field.g;
    float depth = sea - h;

    vec2 p = vWorld.xz;
    vec4 a = texture2D(waveMap, p * 0.043 + vec2(0.011, 0.007) * time);
    vec4 b = texture2D(waveMap, p.yx * 0.097 - vec2(0.013, 0.019) * time);
    vec4 c = texture2D(waveMap, p * 0.29 + vec2(-0.031, 0.027) * time);
    vec2 slope = (a.rg - 0.5) * 0.5 + (b.gr - 0.5) * 0.42 + (c.rg - 0.5) * 0.34;
    // Waves flatten out in the shallows.
    slope *= mix(0.35, 1.0, smoothstep(0.05, 1.1, depth));
    seaNormal = normalize(vec3(-slope.x, 1.0, -slope.y));

    float murk = 1.0 - exp(-max(depth, 0.0) * 1.55);
    vec3 water = mix(vec3(0.16, 0.74, 0.70), vec3(0.015, 0.33, 0.52), smoothstep(0.1, 0.82, murk));
    water = mix(water, vec3(0.008, 0.155, 0.36), smoothstep(0.78, 0.96, murk));
    // Broad swells catch the light; troughs stay dark.
    float swell = (a.b - 0.5) + (b.b - 0.5) * 0.6;
    water *= 1.0 + swell * 0.55;
    // Opaque by the time the bottom runs out of detail.
    float alpha = mix(mix(0.16, 0.94, murk), 1.0, smoothstep(0.72, 0.9, murk));

    // Lace: thin where two drifting patterns cross their midlines.
    float lace = abs(b.a - 0.5) + abs(texture2D(waveMap, p * 0.21 + vec2(0.017, -0.012) * time).a - 0.5);
    float froth = texture2D(waveMap, p * 0.55 - vec2(0.02, 0.03) * time).a;
    // Two rollers chase each other up the beach and thin out behind.
    float wob = (a.a - 0.5) * 0.5;
    float foam = 0.0;
    for (int i = 0; i < 2; i++) {
      float k = fract(time * 0.13 + float(i) * 0.5 + wob);
      float line = mix(0.85, 0.02, k);
      float behind = depth - line;
      float front = smoothstep(-0.035, 0.0, behind);
      foam = max(foam, front * exp(-max(behind, 0.0) * 9.0) * smoothstep(0.0, 0.25, k) * smoothstep(0.62, 0.3, froth + lace * 0.8 - 0.25 + behind));
    }
    // Swash right at the waterline and round anything standing in the water.
    float swash = 0.085 + 0.05 * sin(time * 1.1 + p.x * 0.45 + p.y * 0.3 + wob * 6.0);
    foam = max(foam, smoothstep(swash + 0.05, swash - 0.03, depth) * smoothstep(0.75, 0.45, froth * 0.7 + lace * 0.4));
    foam = max(foam, smoothstep(0.25, 0.85, wake + (froth - 0.5) * 0.7 + 0.12 * sin(time * 1.3 + p.x)) * smoothstep(0.42, 0.12, lace));
    // Stray whitecaps out at sea.
    foam = max(foam, smoothstep(0.73, 0.86, a.b * 0.62 + c.b * 0.38) * smoothstep(0.8, 1.8, depth) * smoothstep(0.24, 0.05, lace) * 0.8);
    foam = clamp(foam, 0.0, 1.0);

    diffuseColor.rgb = mix(water, vec3(0.93, 0.98, 1.0), foam);
    diffuseColor.a = mix(alpha, 1.0, foam * 0.92) * smoothstep(-0.02, 0.05, depth);
    seaNormal = normalize(mix(seaNormal, vec3(0.0, 1.0, 0.0), foam * 0.6));
    seaRough = mix(0.13, 0.85, foam);
  }
`;

export class SeaMaterial extends THREE.MeshStandardMaterial {
  readonly clock = { value: 0 };

  constructor(private terrain: Terrain) {
    super({ color: 0xffffff, roughness: 0.12, metalness: 0, transparent: true });
    // The post stack grounds things with depth, so the surface must be in it.
    this.depthWrite = true;
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, { time: this.clock, sea: this.terrain.sea, heightMap: { value: this.terrain.heightTex }, waveMap: { value: waveTexture() }, bounds: { value: this.terrain.bounds } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = seaRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(seaNormal, 0.0)).xyz);');
  }

  override customProgramCacheKey(): string {
    return 'pirate-sea';
  }
}

/** Animated sheet of falling water: bright strands over deep blue, bursting into foam at the foot. */
export function fallsMaterial(clock: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: clock, waveMap: { value: waveTexture() } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform sampler2D waveMap;
      varying vec2 vUv;
      void main() {
        // Water speeds up as it drops, so strands stretch toward the foot.
        float fall = 1.0 - vUv.y;
        float y = pow(fall, 0.75) * 0.5 - time * 0.42;
        float strands = texture2D(waveMap, vec2(vUv.x * 1.3, y * 0.22)).a * 0.6 + texture2D(waveMap, vec2(vUv.x * 2.7 + 0.3, y * 0.35)).a * 0.4;
        float mist = texture2D(waveMap, vec2(vUv.x * 0.8, y * 0.7)).b;
        float white = smoothstep(0.42, 0.66, strands) + smoothstep(0.7, 1.0, fall + mist * 0.25) * 0.9 + smoothstep(0.05, 0.0, fall) * 0.5;
        vec3 c = mix(vec3(0.05, 0.42, 0.58), vec3(0.95, 1.0, 1.05), clamp(white, 0.0, 1.0));
        float edge = smoothstep(0.0, 0.12, vUv.x + (strands - 0.5) * 0.16) * smoothstep(1.0, 0.88, vUv.x + (strands - 0.5) * 0.16);
        gl_FragColor = vec4(c, edge * mix(0.82, 1.0, clamp(white, 0.0, 1.0)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
