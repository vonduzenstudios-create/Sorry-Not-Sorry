import * as THREE from 'three';
import { SurfaceMaterial } from '../render/toon';

/*
 * The Jade Temple's own materials, all built on the shared `SurfaceMaterial`:
 * stone that moss creeps over, foliage that sways and lets light through,
 * a jungle floor blended from four ground layers, and running water.
 */

/** Clock and shared textures every jungle shader reads. */
export const jungleClock = { value: 0 };

const swap = (src: string, find: string, put: string): string => {
  if (!src.includes(find)) throw new Error(`jungle shader: "${find}" not found`);
  return src.replace(find, put);
};
const after = (src: string, chunk: string, code: string) => swap(src, `#include <${chunk}>`, `#include <${chunk}>\n${code}`);

/** World position and normal for every kind of mesh, instanced or not. */
const WORLD_PARS = /* glsl */ `
varying vec3 vJunglePos;
varying vec3 vJungleNormal;
`;
const WORLD_MAIN = /* glsl */ `
{
  vec4 jp = vec4(position, 1.0);
  vec3 jn = normal;
  #ifdef USE_INSTANCING
    jp = instanceMatrix * jp;
    jn = mat3(instanceMatrix) * jn;
  #endif
  vJunglePos = (modelMatrix * jp).xyz;
  vJungleNormal = normalize(mat3(modelMatrix) * jn);
}
`;

const NOISE = /* glsl */ `
float jHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float jNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(jHash(i), jHash(i + vec2(1, 0)), f.x), mix(jHash(i + vec2(0, 1)), jHash(i + vec2(1, 1)), f.x), f.y);
}
float jFbm(vec2 p) { return jNoise(p) * 0.5 + jNoise(p * 2.03 + 7.1) * 0.27 + jNoise(p * 4.1 + 3.7) * 0.15 + jNoise(p * 8.3 + 1.3) * 0.08; }
`;

/** Sunlight broken up by a high canopy, drifting slowly. 1 in the open, lower in the shade of leaves. */
const DAPPLE = /* glsl */ `
float dapple(vec3 p) {
  vec2 q = p.xz - p.y * vec2(0.57, 0.43);
  float n = jFbm(q * 0.34 + vec2(sin(jungleTime * 0.31), cos(jungleTime * 0.23)) * 0.09);
  return mix(0.62, 1.1, smoothstep(0.4, 0.56, n));
}
`;

/** Carved stone and anything else baked by `Model`; stone parts grow moss on their upper sides. */
export class RuinMaterial extends SurfaceMaterial {
  constructor(private moss = 1) {
    super({ color: 0xffffff, vertexColors: true, surf: true });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.jungleTime = jungleClock;
    shader.uniforms.mossAmount = { value: this.moss };
    shader.vertexShader = after(after(shader.vertexShader, 'common', WORLD_PARS), 'begin_vertex', WORLD_MAIN);
    let f = after(shader.fragmentShader, 'common', `uniform float jungleTime;\nuniform float mossAmount;\n${WORLD_PARS}${NOISE}`);
    f = swap(
      f,
      'diffuseColor.rgb *= detailTint;',
      /* glsl */ `
      diffuseColor.rgb *= detailTint;
      float mossy = 0.0;
      if (int(mod(vSurf.x, 16.0) + 0.5) == 2) {
        vec3 wn = normalize(vJungleNormal);
        vec3 wp = vJunglePos;
        float n = jFbm(wp.xz * 0.9 + wp.y * vec2(0.7, -0.5)) + (detailTint - 1.0) * 0.35;
        // Thick on ledges, trickling down walls, denser close to the damp ground.
        float want = wn.y * 0.2 + smoothstep(2.2, 0.0, wp.y) * 0.1 + wn.z * -0.05;
        mossy = smoothstep(0.62, 0.74, n * 0.95 + want - (1.0 - mossAmount) * 0.2);
        // Rain streaks and grime on vertical faces.
        float streak = jNoise(vec2((wp.x + wp.z) * 3.1, wp.y * 0.35)) * (1.0 - abs(wn.y));
        diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.95, streak) * 0.3;
        float shade = 0.72 + 0.6 * jNoise(wp.xz * 5.0 + wp.y * 5.0);
        vec3 mossCol = mix(vec3(0.075, 0.2, 0.035), vec3(0.23, 0.36, 0.05), jNoise(wp.xz * 1.3 + wp.y)) * shade;
        diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossy);
      }
      `,
    );
    f = swap(f, 'roughnessFactor = clamp(', 'roughnessFactor = mix(roughnessFactor, 0.95, mossy);\nroughnessFactor = clamp(');
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'jungle-ruin';
  }
}

/**
 * Leaves: two-sided, shaded by the soft normals baked into the geometry, a
 * little light glowing through from behind, and swaying more the higher up.
 */
export class FoliageMaterial extends SurfaceMaterial {
  constructor(private sway = 0.03) {
    super({ color: 0xffffff, vertexColors: true, surf: true, side: THREE.DoubleSide });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.jungleTime = jungleClock;
    shader.uniforms.sway = { value: this.sway };
    let v = after(shader.vertexShader, 'common', `uniform float jungleTime;\nuniform float sway;\n${WORLD_PARS}`);
    v = after(
      v,
      'begin_vertex',
      /* glsl */ `${WORLD_MAIN}
      {
        float lift = max(position.y, 0.0);
        float ph = vJunglePos.x * 0.35 + vJunglePos.z * 0.28;
        float gust = sin(jungleTime * 0.9 + ph) * 0.6 + sin(jungleTime * 2.1 + ph * 2.7) * 0.4;
        float flutter = sin(jungleTime * 4.3 + position.x * 5.0 + position.z * 6.0 + ph) * 0.22;
        transformed.xz += vec2(1.0, 0.6) * (gust + flutter) * sway * lift;
      }
      `,
    );
    shader.vertexShader = v;
    let f = after(shader.fragmentShader, 'common', `uniform float jungleTime;\n${WORLD_PARS}`);
    // Geometry carries deliberately soft normals: never flip them for back faces.
    f = after(f, 'normal_fragment_begin', 'normal = normalize(vNormal);');
    f = swap(
      f,
      '#include <opaque_fragment>',
      /* glsl */ `
      if (int(mod(vSurf.x, 16.0) + 0.5) == 5) {
        float through = saturate(0.55 - vJungleNormal.y * 0.5);
        outgoingLight += diffuseColor.rgb * vec3(1.1, 1.25, 0.45) * through * 0.4;
      }
      #include <opaque_fragment>`,
    );
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'jungle-foliage';
  }
}

/** Jungle floor. `splat` channels: r trail, g flagstone bed, b wet mud, a openness (1 = no baked shade). */
export class GroundMaterial extends SurfaceMaterial {
  constructor(private splat: THREE.Texture, private span: number) {
    super({ color: 0xffffff, roughness: 0.95 });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.uniforms.jungleTime = jungleClock;
    shader.uniforms.splat = { value: this.splat };
    shader.uniforms.span = { value: this.span };
    shader.vertexShader = after(after(shader.vertexShader, 'common', WORLD_PARS), 'begin_vertex', WORLD_MAIN);
    let f = after(shader.fragmentShader, 'common', `uniform float jungleTime;\nuniform sampler2D splat;\nuniform float span;\n${WORLD_PARS}${NOISE}${DAPPLE}`);
    f = swap(
      f,
      'diffuseColor.rgb *= detailTint;',
      /* glsl */ `
      vec2 gp = vJunglePos.xz;
      vec4 s = texture2D(splat, gp / span + 0.5);
      float n = jFbm(gp * 0.55);
      float fine = jFbm(gp * 2.6 + 11.0);
      float edge = (fine - 0.5) * 0.7 + (n - 0.5) * 0.3;

      // Grass, moss and clover drifting into each other.
      sampleDetail(5.0);
      vec3 slope = detailSlope * 0.8;
      vec3 grass = mix(vec3(0.045, 0.165, 0.035), vec3(0.15, 0.33, 0.05), smoothstep(0.32, 0.68, n));
      grass = mix(grass, vec3(0.055, 0.2, 0.085), smoothstep(0.5, 0.75, jFbm(gp * 0.21 + 30.0)) * 0.7);
      vec3 col = grass * (0.62 + 0.76 * fine) * detailTint;
      float rough = 0.93;

      // Bare earth worn through under the trees, then the trodden trail.
      sampleDetail(6.0);
      vec3 soil = vec3(0.2, 0.115, 0.055) * (0.7 + 0.6 * fine) * detailTint;
      float bare = smoothstep(0.6, 0.72, jFbm(gp * 0.33 + 70.0) + (fine - 0.5) * 0.25) * 0.75;
      float trail = smoothstep(0.36, 0.58, s.r + edge * 0.75);
      vec3 track = mix(vec3(0.4, 0.245, 0.115), vec3(0.6, 0.41, 0.2), smoothstep(0.55, 1.0, s.r) * (0.55 + 0.45 * n)) * (0.78 + 0.44 * fine) * detailTint;
      col = mix(col, soil, bare * (1.0 - trail));
      // A darker lip where the grass meets the trail.
      col *= 1.0 - 0.42 * smoothstep(0.2, 0.42, s.r + edge * 0.75) * (1.0 - trail);
      col = mix(col, track, trail);
      slope = mix(slope, detailSlope, max(bare, trail));

      // Bed of sandy grout between flagstones.
      float bed = smoothstep(0.35, 0.6, s.g + edge * 0.6);
      col = mix(col, mix(vec3(0.24, 0.19, 0.11), vec3(0.12, 0.2, 0.05), smoothstep(0.42, 0.62, n)) * (0.7 + 0.6 * fine), bed);

      // River mud and pebbly shallows.
      float mud = smoothstep(0.3, 0.7, s.b + edge * 0.5);
      vec3 silt = mix(vec3(0.5, 0.38, 0.2), vec3(0.2, 0.17, 0.1), smoothstep(0.1, -0.7, vJunglePos.y)) * (0.75 + 0.5 * fine) * detailTint;
      col = mix(col, silt, mud);
      rough = mix(rough, 0.55, mud * smoothstep(0.0, -0.4, vJunglePos.y));

      diffuseColor.rgb = col * mix(0.42, 1.0, s.a) * dapple(vJunglePos);
      detailSlope = slope;
      detailRough = 0.0;
      `,
    );
    f = swap(f, 'roughnessFactor = clamp(', 'roughnessFactor = rough;\nroughnessFactor = clamp(');
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'jungle-ground';
  }
}

export interface WaterLook {
  shallow: number;
  deep: number;
  /** Speed of the current along v. */
  flow: number;
  /** White water: 0 calm, 1 churning. */
  churn: number;
}

/**
 * Running water. uv.y follows the current in world units; the `depth`
 * attribute is the water depth, and `foam` paints extra white water.
 * It is lit, shadowed and reflects the sky like everything else.
 */
export class WaterMaterial extends THREE.MeshStandardMaterial {
  constructor(private look: WaterLook) {
    super({ color: 0xffffff, roughness: 0.07, metalness: 0, transparent: true, depthWrite: false });
    this.envMapIntensity = 1.6;
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    const u = shader.uniforms;
    u.jungleTime = jungleClock;
    u.shallow = { value: new THREE.Color(this.look.shallow) };
    u.deep = { value: new THREE.Color(this.look.deep) };
    u.flow = { value: this.look.flow };
    u.churn = { value: this.look.churn };
    let v = after(shader.vertexShader, 'common', 'attribute float depth;\nattribute float foam;\nvarying float vDepth;\nvarying float vFoam;\nvarying vec2 vFlow;\nvarying vec3 vJunglePos;');
    v = after(v, 'begin_vertex', 'vDepth = depth; vFoam = foam; vFlow = uv; vJunglePos = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.vertexShader = v;
    let f = after(
      shader.fragmentShader,
      'common',
      /* glsl */ `
      uniform float jungleTime, flow, churn;
      uniform vec3 shallow, deep;
      uniform mat3 normalMatrix;
      varying float vDepth, vFoam;
      varying vec2 vFlow;
      varying vec3 vJunglePos;
      ${NOISE}
      float waves(vec2 p) {
        float t = jungleTime * flow;
        return jFbm(vec2(p.x * 1.5, p.y * 0.75 - t * 0.75)) * 0.65 + jFbm(vec2(p.x * 2.7 + 9.0, p.y * 1.7 - t * 1.35 + 4.0)) * 0.35;
      }`,
    );
    f = after(
      f,
      'color_fragment',
      /* glsl */ `
      float w0 = waves(vFlow);
      float k = smoothstep(0.0, 1.0, vDepth);
      // Light webs dancing over the shallows.
      vec2 cp = vJunglePos.xz * 1.5 + vec2(w0 * 0.8, -jungleTime * 0.12);
      float web = 1.0 - abs(jNoise(cp * 1.7) - jNoise(cp * 1.7 + 5.3 + jungleTime * 0.2)) * 3.2;
      vec3 body = mix(shallow, deep, k) + vec3(0.25, 0.4, 0.32) * pow(saturate(web), 5.0) * (1.0 - k * 0.75) * 0.4;
      // Foam: a lapping line at the banks, streaks in the current, and white water where asked.
      float t = jungleTime * flow;
      float lace = jFbm(vec2(vFlow.x * 3.4, vFlow.y * 1.9 - t * 1.9));
      float lap = smoothstep(0.17, 0.02, vDepth + (lace - 0.5) * 0.2 + sin(jungleTime * 1.3 + vFlow.y * 1.5) * 0.02);
      float streak = smoothstep(0.66, 0.8, jFbm(vec2(vFlow.x * 2.6 + 3.0, vFlow.y * 0.42 - t * 0.62)));
      float white = saturate(max(lap * 0.8, streak * 0.4) + smoothstep(0.78, 0.35, lace + 0.5 - vFoam) * step(0.01, vFoam) + churn * smoothstep(0.5, 0.75, lace));
      diffuseColor.rgb = mix(body, vec3(0.93, 0.98, 0.97), white);
      diffuseColor.a = max(mix(0.42, 0.93, smoothstep(0.0, 0.75, vDepth)), white * 0.95) * smoothstep(-0.03, 0.03, vDepth);
      `,
    );
    f = after(f, 'roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, 0.7, white);');
    f = after(
      f,
      'normal_fragment_maps',
      /* glsl */ `
      float we = 0.07;
      vec2 wd = vec2(waves(vFlow + vec2(we, 0.0)) - w0, waves(vFlow + vec2(0.0, we)) - w0) / we;
      normal = normalize(normal - normalMatrix * vec3(wd.x, 0.0, wd.y) * 0.24);
      `,
    );
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'jungle-water';
  }
}

/** Falling water: uv.x across, uv.y down the drop in world units, `foam` thickening toward the foot. */
export class FallsMaterial extends THREE.MeshStandardMaterial {
  constructor(private tint = 0x5fd0c4) {
    super({ color: 0xffffff, roughness: 0.3, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.jungleTime = jungleClock;
    shader.uniforms.tint = { value: new THREE.Color(this.tint) };
    shader.vertexShader = after(after(shader.vertexShader, 'common', 'attribute float foam;\nattribute float rim;\nvarying float vFoam;\nvarying float vRim;\nvarying vec2 vFlow;'), 'begin_vertex', 'vFoam = foam; vRim = rim; vFlow = uv;');
    let f = after(shader.fragmentShader, 'common', `uniform float jungleTime;\nuniform vec3 tint;\nvarying float vFoam, vRim;\nvarying vec2 vFlow;\n${NOISE}`);
    f = after(
      f,
      'color_fragment',
      /* glsl */ `
      float t = jungleTime * 5.2;
      float a = jFbm(vec2(vFlow.x * 3.2, vFlow.y * 0.42 - t * 0.42));
      float b = jFbm(vec2(vFlow.x * 7.5 + 4.0, vFlow.y * 0.8 - t * 1.05));
      float strand = a * 0.62 + b * 0.38;
      float white = saturate(smoothstep(0.47, 0.7, strand) * 0.85 + vFoam * smoothstep(0.25, 0.6, strand + vFoam * 0.4));
      diffuseColor.rgb = mix(tint * (0.55 + strand * 0.6), vec3(0.95, 0.99, 0.98), white);
      // Ragged edges and gaps where the curtain thins out.
      diffuseColor.a = smoothstep(0.0, 0.35, vRim + (strand - 0.55) * 0.9) * mix(0.72, 1.0, white);
      `,
    );
    f = after(f, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16;');
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'jungle-falls';
  }
}
