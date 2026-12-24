import * as THREE from 'three';
import { detailTexture, finishGlsl, FINISHES, type Finish } from './detail';
import { refineGeometry } from './refine';

export type { Finish } from './detail';

export interface ToonOptions {
  /** What the thing is made of; picks the procedural detail, roughness and metalness. */
  finish?: Finish;
  roughness?: number;
  metalness?: number;
  /** Direction wood grain runs in object space. toonMesh picks the longest side. */
  grain?: 'x' | 'y' | 'z';
  map?: THREE.Texture;
  emissive?: number;
  transparent?: boolean;
  opacity?: number;
}

const GRAIN = { y: 0, x: 1, z: 2 } as const;

/** Packs a finish and grain axis into the single number the shader reads. */
export function finishCode(finish: Finish, grain: 'x' | 'y' | 'z' = 'y'): number {
  return FINISHES[finish].layer + 16 * GRAIN[grain];
}

const VERTEX_PARS = /* glsl */ `
varying vec3 vDetailPos;
varying vec3 vDetailNormal;
#ifdef USE_SURF
  attribute vec4 surf;
  varying vec4 vSurf;
#endif
`;

const VERTEX_MAIN = /* glsl */ `
{
  // Undo the object's scale so detail stays the same size on every model.
  vec3 detailScale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  #ifdef USE_INSTANCING
    detailScale *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vDetailPos = position * detailScale + instanceMatrix[3].xyz * 0.37;
  #else
    vDetailPos = position * detailScale;
  #endif
  vDetailNormal = normal;
  #ifdef USE_SURF
    vSurf = surf;
  #endif
}
`;

const FRAGMENT_PARS = /* glsl */ `
uniform highp sampler2DArray detailMap;
uniform float finish;
uniform mat3 normalMatrix;
varying vec3 vDetailPos;
varying vec3 vDetailNormal;
#ifdef USE_SURF
  varying vec4 vSurf;
#endif
${finishGlsl()}
vec3 detailSlope;
float detailTint;
float detailRough;

vec2 grainUv(vec2 uv, bool swap) {
  return swap ? uv.yx : uv;
}

void sampleDetail(float code) {
  int layer = int(mod(code, 16.0) + 0.5);
  int axis = int(floor(code / 16.0) + 0.5);
  vec3 spec = FINISH[layer];
  vec3 w = pow(abs(normalize(vDetailNormal)), vec3(6.0));
  w /= w.x + w.y + w.z;
  vec3 p = vDetailPos * spec.x;
  // Grain runs along v; swap the axes of a plane when it should run along u.
  bool sx = axis == 2, sy = axis == 1, sz = axis == 1;
  float l = float(layer);
  vec4 a = texture(detailMap, vec3(grainUv(p.zy, sx), l));
  vec4 b = texture(detailMap, vec3(grainUv(p.xz + 0.37, sy), l));
  vec4 c = texture(detailMap, vec3(grainUv(p.xy + 0.71, sz), l));
  vec2 na = grainUv(a.rg - 0.5, sx);
  vec2 nb = grainUv(b.rg - 0.5, sy);
  vec2 nc = grainUv(c.rg - 0.5, sz);
  detailSlope = (vec3(0.0, na.y, na.x) * w.x + vec3(nb.x, 0.0, nb.y) * w.y + vec3(nc.x, nc.y, 0.0) * w.z) * spec.y * 2.0;
  float fine = a.b * w.x + b.b * w.y + c.b * w.z;
  // A much larger second sample keeps big floors from visibly repeating.
  vec3 q = vDetailPos * spec.x * 0.171;
  float broad = w.y > 0.5 ? texture(detailMap, vec3(q.xz, l)).b : w.x > 0.5 ? texture(detailMap, vec3(q.zy, l)).b : texture(detailMap, vec3(q.xy, l)).b;
  detailTint = 1.0 + ((fine - 0.5) + (broad - 0.5) * 0.6) * 2.0 * spec.z;
  detailRough = (a.a * w.x + b.a * w.y + c.a * w.z - 0.6) * 0.3;
}
`;

const COLOR = /* glsl */ `
#ifdef USE_SURF
  sampleDetail(vSurf.x);
#else
  sampleDetail(finish);
#endif
diffuseColor.rgb *= detailTint;
`;

const ROUGHNESS = /* glsl */ `
#ifdef USE_SURF
  roughnessFactor = vSurf.y;
#endif
roughnessFactor = clamp(roughnessFactor + detailRough, 0.06, 1.0);
`;

const METALNESS = /* glsl */ `
#ifdef USE_SURF
  metalnessFactor = vSurf.z;
#endif
`;

const NORMAL = /* glsl */ `
normal = normalize(normal + normalMatrix * detailSlope * faceDirection);
`;

const EMISSIVE = /* glsl */ `
#ifdef USE_SURF
  totalEmissiveRadiance += diffuseColor.rgb * vSurf.w;
#endif
`;

/** Soft edge light that lifts silhouettes off the background, tinted by the surface itself. */
const RIM = /* glsl */ `
{
  float facing = saturate(dot(normal, normalize(vViewPosition)));
  vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float up = dot(normal, upView);
  // Flat ground seen at a grazing angle must not glow.
  float rim = pow(1.0 - facing, 3.0) * smoothstep(-0.4, 0.5, up) * (1.0 - smoothstep(0.75, 0.97, up));
  outgoingLight += (diffuseColor.rgb * 0.5 + 0.05) * rim * (1.0 - metalnessFactor);
}
#include <opaque_fragment>
`;

/**
 * The one material the whole game is painted with: physically based, with
 * triplanar procedural detail. Geometry that carries a `surf` attribute
 * (finish code, roughness, metalness, glow) can mix finishes in a single draw.
 */
export class SurfaceMaterial extends THREE.MeshStandardMaterial {
  finish = 0;

  constructor(params: THREE.MeshStandardMaterialParameters & { finish?: number; surf?: boolean } = {}) {
    const { finish, surf, ...rest } = params;
    super(rest);
    this.finish = finish ?? 0;
    this.defines = { ...this.defines, ...(surf ? { USE_SURF: '' } : {}) };
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.detailMap = { value: detailTexture() };
    shader.uniforms.finish = { value: this.finish };
    const inject = (src: string, chunk: string, code: string) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    let v = inject(shader.vertexShader, 'common', VERTEX_PARS);
    v = inject(v, 'begin_vertex', VERTEX_MAIN);
    shader.vertexShader = v;
    let f = inject(shader.fragmentShader, 'common', FRAGMENT_PARS);
    f = inject(f, 'color_fragment', COLOR);
    f = inject(f, 'roughnessmap_fragment', ROUGHNESS);
    f = inject(f, 'metalnessmap_fragment', METALNESS);
    f = inject(f, 'normal_fragment_maps', NORMAL);
    f = inject(f, 'emissivemap_fragment', EMISSIVE);
    f = f.replace('#include <opaque_fragment>', RIM);
    shader.fragmentShader = f;
  }

  override customProgramCacheKey(): string {
    return 'surface';
  }

  override copy(source: this): this {
    super.copy(source);
    this.finish = source.finish;
    return this;
  }
}

/** A surface in one color. Kept under its historic name: every model in the game calls it. */
export function toon(color: number, opts: ToonOptions = {}): SurfaceMaterial {
  const spec = FINISHES[opts.finish ?? 'plain'];
  return new SurfaceMaterial({
    color,
    finish: finishCode(opts.finish ?? 'plain', opts.grain),
    roughness: opts.roughness ?? spec.roughness,
    metalness: opts.metalness ?? spec.metalness,
    map: opts.map ?? null,
    emissive: opts.emissive ?? 0x000000,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

/** A white, vertex-colored surface that reads its finish per vertex (see ModelBuilder and bake). */
export function mixedSurface(emissive = 0): SurfaceMaterial {
  return new SurfaceMaterial({ color: 0xffffff, vertexColors: true, surf: true, emissive });
}

const size = new THREE.Vector3();

/** Grain follows the longest side of whatever it is on. */
function longestAxis(geo: THREE.BufferGeometry): 'x' | 'y' | 'z' {
  if (!geo.boundingBox) geo.computeBoundingBox();
  geo.boundingBox!.getSize(size);
  return size.x > size.y && size.x > size.z ? 'x' : size.z > size.y ? 'z' : 'y';
}

/**
 * A shadow-casting mesh in one color. Hard-edged primitives come back with
 * bevelled edges and coarse curves smoothed out (see refineGeometry).
 */
export function toonMesh(
  geometry: THREE.BufferGeometry,
  color: number,
  opts: ToonOptions & {
    /** Ignored: the ink outlines are gone. Still accepted while older props are being rebuilt. */
    outline?: number | false;
    /** Skip bevelling and smoothing, for shapes that must stay exactly as given. */
    raw?: boolean;
  } = {},
): THREE.Mesh {
  // Only boxes keep their texture layout when refined.
  const keep = opts.raw || (opts.map && geometry.type !== 'BoxGeometry');
  const geo = keep ? geometry : refineGeometry(geometry);
  const grain = opts.grain ?? (opts.finish === 'wood' ? longestAxis(geo) : 'y');
  const mesh = new THREE.Mesh(geo, toon(color, { ...opts, grain }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
