import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/*
 * The studio finish: the scene is drawn once into an HDR target, then
 * ambient occlusion (from the depth buffer alone, so no second scene pass),
 * bloom, filmic grading, a vignette and a little dither go on top.
 */

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const DEPTH = /* glsl */ `
  uniform highp sampler2D tDepth;
  uniform mat4 invProj;
  vec3 viewPos(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    vec4 p = invProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
`;

const AO_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 texel;
  uniform float projScale;
  uniform float radius;
  ${DEPTH}
  void main() {
    float depth = texture2D(tDepth, vUv).x;
    if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 p = viewPos(vUv);
    // Normal from whichever neighbor is closer in depth, so edges stay crisp.
    vec3 r = viewPos(vUv + vec2(texel.x, 0.0)) - p, l = p - viewPos(vUv - vec2(texel.x, 0.0));
    vec3 u = viewPos(vUv + vec2(0.0, texel.y)) - p, d = p - viewPos(vUv - vec2(0.0, texel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
    // World-size radius, clamped on screen so close-ups stay cheap and far shots still ground things.
    float px = clamp(radius * projScale / -p.z, 0.012, 0.14);
    float world = px * -p.z / projScale;
    float occ = 0.0;
    const int N = 14;
    for (int i = 0; i < N; i++) {
      float k = (float(i) + 0.5) / float(N);
      float a = float(i) * 2.39996 + spin;
      vec2 off = vec2(cos(a), sin(a)) * sqrt(k) * px * vec2(texel.x / texel.y, 1.0);
      vec3 v = viewPos(vUv + off) - p;
      float dist = length(v);
      float up = max(dot(v / max(dist, 1e-4), n) - 0.08, 0.0);
      occ += up * smoothstep(world * 2.2, world * 0.4, dist);
    }
    gl_FragColor = vec4(clamp(1.0 - occ * 1.9 / float(N), 0.0, 1.0), 0.0, 0.0, 1.0);
  }
`;

const BLUR_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tAo;
  uniform vec2 dir;
  ${DEPTH}
  void main() {
    float z = viewPos(vUv).z;
    float sum = 0.0, w = 0.0;
    for (int i = -3; i <= 3; i++) {
      vec2 uv = vUv + dir * float(i);
      float k = exp(-float(i * i) * 0.18) * max(0.0, 1.0 - abs(viewPos(uv).z - z) * 2.5 / max(1.0, -z * 0.12));
      sum += texture2D(tAo, uv).r * k;
      w += k;
    }
    gl_FragColor = vec4(sum / max(w, 1e-4), 0.0, 0.0, 1.0);
  }
`;

/** 13-tap downsample; the first level also keeps only what is brighter than white. */
const DOWN_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform vec2 texel;
  uniform float threshold;
  vec3 tap(vec2 o) { return min(texture2D(tSrc, vUv + o * texel).rgb, vec3(12.0)); }
  void main() {
    vec3 c = tap(vec2(0.0)) * 0.25;
    c += (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.125;
    c += (tap(vec2(-2, 0)) + tap(vec2(2, 0)) + tap(vec2(0, 2)) + tap(vec2(0, -2))) * 0.0625;
    if (threshold > 0.0) {
      float b = max(c.r, max(c.g, c.b));
      c *= smoothstep(threshold, threshold + 1.2, b);
    }
    gl_FragColor = vec4(c, 1.0);
  }
`;

const UP_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform vec2 texel;
  void main() {
    vec3 c = vec3(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
      c += texture2D(tSrc, vUv + vec2(x, y) * texel).rgb * w;
    }
    gl_FragColor = vec4(c / 16.0, 1.0);
  }
`;

const FINAL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tAo;
  uniform sampler2D tBloom;
  uniform float aoAmount;
  uniform float bloomAmount;
  uniform float aspect;
  #include <tonemapping_pars_fragment>
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    float ao = mix(1.0, texture2D(tAo, vUv).r, aoAmount);
    // Occluded light goes toward a deep violet instead of plain black.
    c *= mix(vec3(0.16, 0.12, 0.24), vec3(1.0), ao);
    c += texture2D(tBloom, vUv).rgb * bloomAmount;
    c = NeutralToneMapping(c);
    // Grade: gentle S-curve, a touch more saturation, warm lights over cool shadows.
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.12);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
    c *= mix(vec3(0.97, 0.98, 1.05), vec3(1.02, 1.0, 0.98), smoothstep(0.05, 0.6, l));
    vec2 q = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.35), 1.0);
    c *= 1.0 - smoothstep(0.35, 1.0, length(q)) * 0.32;
    gl_FragColor = sRGBTransferOETF(vec4(max(c, 0.0), 1.0));
    // Break up banding in the big soft gradients.
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }
`;

const LEVELS = 5;

function pass(fragmentShader: string, uniforms: Record<string, unknown>, extra: Partial<THREE.ShaderMaterialParameters> = {}): FullScreenQuad & { u: Record<string, THREE.IUniform> } {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    ...extra,
  });
  return Object.assign(new FullScreenQuad(mat), { u: mat.uniforms });
}

export class PostFx {
  private scene: THREE.WebGLRenderTarget;
  private ao: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private mips: THREE.WebGLRenderTarget[] = [];
  private aoPass = pass(AO_FRAG, { tDepth: null, invProj: new THREE.Matrix4(), texel: new THREE.Vector2(), projScale: 1, radius: 0.55 });
  private blurPass = pass(BLUR_FRAG, { tDepth: null, tAo: null, invProj: new THREE.Matrix4(), dir: new THREE.Vector2() });
  private downPass = pass(DOWN_FRAG, { tSrc: null, texel: new THREE.Vector2(), threshold: 0 });
  private upPass = pass(UP_FRAG, { tSrc: null, texel: new THREE.Vector2() }, { blending: THREE.AdditiveBlending, transparent: true });
  private finalPass = pass(FINAL_FRAG, { tScene: null, tAo: null, tBloom: null, aoAmount: 1, bloomAmount: 0.09, aspect: 1, toneMappingExposure: 1 });

  constructor(samples: number) {
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    const flat = { depthBuffer: false } as const;
    this.ao = [new THREE.WebGLRenderTarget(1, 1, flat), new THREE.WebGLRenderTarget(1, 1, flat)];
    for (let i = 0; i < LEVELS; i++) this.mips.push(new THREE.WebGLRenderTarget(1, 1, { ...flat, type: THREE.HalfFloatType }));
  }

  /** Where the scene itself is drawn; shaders compiled for it match the real frame. */
  get target(): THREE.WebGLRenderTarget {
    return this.scene;
  }

  /** Size in physical pixels. */
  setSize(w: number, h: number): void {
    this.scene.setSize(w, h);
    for (const t of this.ao) t.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.mips.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    this.finalPass.u.aspect.value = w / h;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);

    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    const depth = this.scene.depthTexture;
    const { width, height } = this.ao[0];

    let u = this.aoPass.u;
    u.tDepth.value = depth;
    (u.invProj.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u.texel.value as THREE.Vector2).set(1 / width, 1 / height);
    // Screen heights covered by one world unit at distance 1.
    u.projScale.value = camera.projectionMatrix.elements[5] / 2;
    renderer.setRenderTarget(this.ao[0]);
    this.aoPass.render(renderer);

    u = this.blurPass.u;
    u.tDepth.value = depth;
    (u.invProj.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    for (let i = 0; i < 2; i++) {
      u.tAo.value = this.ao[i].texture;
      (u.dir.value as THREE.Vector2).set(i === 0 ? 1 / width : 0, i === 0 ? 0 : 1 / height);
      renderer.setRenderTarget(this.ao[1 - i]);
      this.blurPass.render(renderer);
    }

    u = this.downPass.u;
    this.mips.forEach((t, i) => {
      const src = i === 0 ? this.scene : this.mips[i - 1];
      u.tSrc.value = src.texture;
      (u.texel.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      u.threshold.value = i === 0 ? 0.95 : 0;
      renderer.setRenderTarget(t);
      this.downPass.render(renderer);
    });
    u = this.upPass.u;
    for (let i = LEVELS - 1; i > 0; i--) {
      const src = this.mips[i];
      u.tSrc.value = src.texture;
      (u.texel.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      renderer.setRenderTarget(this.mips[i - 1]);
      this.upPass.render(renderer);
    }

    u = this.finalPass.u;
    u.tScene.value = this.scene.texture;
    u.tAo.value = this.ao[0].texture;
    u.tBloom.value = this.mips[0].texture;
    renderer.setRenderTarget(null);
    this.finalPass.render(renderer);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.scene.depthTexture?.dispose();
    for (const t of [this.scene, ...this.ao, ...this.mips]) t.dispose();
    for (const p of [this.aoPass, this.blurPass, this.downPass, this.upPass, this.finalPass]) {
      (p.material as THREE.Material).dispose();
      p.dispose();
    }
  }
}
