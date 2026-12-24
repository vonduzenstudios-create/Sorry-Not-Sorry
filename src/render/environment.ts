import * as THREE from 'three';
import { Palette } from './palette';

/** What a scene's sky looks like; the renderer turns it into image-based light. */
export interface SkySpec {
  top: number;
  bottom: number;
  /** 0 = none. Soft procedural clouds drifting along the horizon. */
  clouds: number;
  /** Direction toward the sun disc. */
  sun: THREE.Vector3;
  sunColor: number;
}

/** Where addLights puts the sun, so sky, highlights and shadows agree. */
export const SUN_DIR = new THREE.Vector3(8, 14, 6).normalize();

const SKY_VERTEX = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 top;
  uniform vec3 bottom;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform float clouds;
  uniform float studio;
  varying vec3 vPos;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { s += noise(p) * a; p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }

  void main() {
    vec3 d = normalize(vPos);
    float t = smoothstep(-0.25, 0.5, d.y);
    vec3 col = mix(bottom, top, t);
    // Air glows toward the sun and deepens overhead.
    float s = max(dot(d, sunDir), 0.0);
    col *= mix(1.0, 0.82, smoothstep(0.35, 1.0, d.y));
    col += sunColor * (pow(s, 6.0) * 0.1 + pow(s, 90.0) * 0.35);
    if (clouds > 0.0 && d.y > -0.15) {
      vec2 p = d.xz / (d.y + 0.32) * 1.6;
      float n = fbm(p + 3.0);
      float body = smoothstep(0.5, 0.78, n) * smoothstep(-0.12, 0.12, d.y) * clouds;
      float lit = clamp(0.55 + (n - fbm(p + 3.0 + sunDir.xz * 0.25)) * 2.4, 0.0, 1.0);
      col = mix(col, mix(mix(top, bottom, 0.55) * 0.95, vec3(1.0, 0.98, 0.95) * 1.08, lit), body * 0.85);
    }
    if (studio > 0.0) {
      // Seen only in reflections: a hot sun, two soft boxes and a dim floor.
      col = mix(col * 0.45, col, smoothstep(-0.3, 0.05, d.y));
      col += sunColor * smoothstep(0.965, 0.985, s) * 14.0;
      col += vec3(1.0) * smoothstep(0.8, 0.9, dot(d, normalize(vec3(-0.8, 0.45, 0.5)))) * 2.2;
      col += vec3(1.0) * smoothstep(0.86, 0.93, dot(d, normalize(vec3(0.1, 0.35, -1.0)))) * 1.6;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function skyMaterial(sky: SkySpec, studio: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(sky.top) },
      bottom: { value: new THREE.Color(sky.bottom) },
      sunDir: { value: sky.sun },
      sunColor: { value: new THREE.Color(sky.sunColor) },
      clouds: { value: studio ? 0 : sky.clouds },
      studio: { value: studio ? 1 : 0 },
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/** Painted sky dome: gradient, sun glow and soft clouds. Also lights the scene (see Renderer). */
export function skyDome(top: number = Palette.skyTop, bottom: number = Palette.skyBottom, opts: Partial<SkySpec> = {}): THREE.Mesh {
  const sky: SkySpec = { top, bottom, clouds: opts.clouds ?? cloudiness(top), sun: opts.sun ?? SUN_DIR, sunColor: opts.sunColor ?? 0xfff0d0 };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), skyMaterial(sky, false));
  dome.name = 'sky';
  dome.userData.sky = sky;
  dome.renderOrder = -1;
  return dome;
}

/** Dark skies (space, night) stay clear unless a scene asks for clouds. */
function cloudiness(top: number): number {
  const c = new THREE.Color(top);
  return c.r + c.g + c.b > 0.9 ? 1 : 0;
}

const DEFAULT_SKY: SkySpec = { top: Palette.skyTop, bottom: Palette.skyBottom, clouds: 0, sun: SUN_DIR, sunColor: 0xfff0d0 };

/** Bakes skies into prefiltered environment maps, one per distinct sky. */
export class EnvironmentBaker {
  private cache = new Map<string, THREE.Texture>();
  private pmrem: THREE.PMREMGenerator;

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  /** Gives a scene image-based light matching its sky dome. */
  apply(scene: THREE.Scene): void {
    if (scene.environment) return;
    const sky = (scene.getObjectByName('sky')?.userData.sky as SkySpec | undefined) ?? DEFAULT_SKY;
    const key = `${sky.top}:${sky.bottom}:${sky.sunColor}:${sky.sun.toArray().join()}`;
    let env = this.cache.get(key);
    if (!env) {
      const studio = new THREE.Scene();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMaterial(sky, true));
      studio.add(dome);
      env = this.pmrem.fromScene(studio, 0.02, 0.1, 50).texture;
      dome.geometry.dispose();
      dome.material.dispose();
      this.cache.set(key, env);
    }
    scene.environment = env;
    scene.environmentIntensity = 0.5;
  }
}

/** Sky fill plus one warm, soft-shadowed sun. Image-based light does the rest. */
export function addLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xdcebff, 0xe0b49c, 0.5));
  const sun = new THREE.DirectionalLight(0xffecd2, 2.8);
  sun.position.set(8, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const s = 14;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 50 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3.5;
  scene.add(sun);
  return sun;
}
