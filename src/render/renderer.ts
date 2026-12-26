import * as THREE from 'three';
import { EnvironmentBaker } from './environment';
import { Palette } from './palette';
import { PostFx } from './postfx';

/** From cheapest to prettiest. `post` runs AO, bloom and grading. */
const TIERS = [
  { name: 'low', pixelRatio: 0.75, shadow: 1024, post: false, samples: 0 },
  { name: 'medium', pixelRatio: 1, shadow: 2048, post: true, samples: 2 },
  { name: 'high', pixelRatio: 1.5, shadow: 4096, post: true, samples: 4 },
  { name: 'ultra', pixelRatio: 2, shadow: 4096, post: true, samples: 4 },
] as const;

/**
 * Owns the WebGL renderer, the active camera and scene, and resizing.
 * Scenes call `setView` on enter to show their own scene graph.
 *
 * Quality starts at `high` and steps down by itself if the machine can't hold
 * a playable frame rate. `?quality=low|medium|high|ultra` pins it instead.
 */
export class Renderer {
  readonly three: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  /**
   * A second scene drawn on top of the main one, inside the screen rectangle
   * of an HTML element (the minigame preview's practice pads).
   */
  inset: { scene: THREE.Scene; camera: THREE.Camera; el: HTMLElement } | null = null;
  private env: EnvironmentBaker;
  private post: PostFx | null = null;
  private tier = 2;
  private pinned = false;
  // Frame pacing, for stepping quality down.
  private lastFrame = 0;
  private slow = 0;
  private settle = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.three = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.three.outputColorSpace = THREE.SRGBColorSpace;
    // Applies only when drawing straight to the screen; PostFx tone maps its own output.
    this.three.toneMapping = THREE.NeutralToneMapping;
    this.three.shadowMap.enabled = true;
    this.three.shadowMap.type = THREE.PCFShadowMap;
    this.three.setClearColor(Palette.sky);
    this.env = new EnvironmentBaker(this.three);
    const asked = TIERS.findIndex((t) => t.name === new URLSearchParams(location.search).get('quality'));
    if (asked >= 0) {
      this.tier = asked;
      this.pinned = true;
    }
    this.applyTier();
    window.addEventListener('resize', () => this.resize());
    if (new URLSearchParams(location.search).get('fps')) this.startMeter();
  }

  get quality(): string {
    return TIERS[this.tier].name;
  }

  private applyTier(): void {
    const t = TIERS[this.tier];
    this.three.setPixelRatio(Math.min(window.devicePixelRatio, t.pixelRatio));
    this.post?.dispose();
    this.post = t.post ? new PostFx(t.samples) : null;
    this.resize();
    this.fitShadows();
  }

  /** Caps every shadow map in the scene at the tier's size. */
  private fitShadows(): void {
    const max = TIERS[this.tier].shadow;
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.DirectionalLight) || !o.castShadow || o.shadow.mapSize.x <= max) return;
      o.shadow.mapSize.set(max, max);
      o.shadow.map?.dispose();
      o.shadow.map = null;
    });
  }

  setView(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.scene = scene;
    this.camera = camera;
    this.env.apply(scene);
    this.fitShadows();
    this.resize();
    // Loading hitches right after a scene change say nothing about frame rate.
    this.settle = 90;
  }

  /**
   * Gets a scene ready to draw without stalling: bakes its sky light and
   * compiles its shaders in the background (where the browser can), for the
   * target the real frame draws into. Call it before `setView`.
   */
  async prepare(scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
    this.env.apply(scene);
    // A hidden tab draws nothing, and compileAsync polls with timers that a
    // background tab runs once a second (once a minute after five minutes):
    // online, everyone would wait on this tab. Shaders compile on first draw instead.
    if (document.hidden) return;
    const t = this.three;
    const before = t.getRenderTarget();
    t.setRenderTarget(this.post ? this.post.target : null);
    // Compiling starts right here; the promise resolves once every program links.
    const done = t.compileAsync(scene, camera);
    t.setRenderTarget(before);
    await done;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.three.setSize(w, h, false);
    const size = this.three.getDrawingBufferSize(new THREE.Vector2());
    this.post?.setSize(size.x, size.y);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Steps down a tier after two seconds or so of frames under about 40 fps. */
  private watchPace(): void {
    const now = performance.now();
    const ms = now - this.lastFrame;
    this.lastFrame = now;
    if (this.pinned || this.tier === 0 || document.hidden || ms > 400) return;
    if (this.settle > 0) {
      this.settle--;
      return;
    }
    this.slow = Math.max(0, this.slow + (ms > 25 ? 1 : -1.5));
    if (this.slow < 80) return;
    this.slow = 0;
    this.settle = 90;
    this.tier--;
    this.applyTier();
  }

  /** `?fps=1`: a corner readout of frame rate, quality tier and GPU load, for checking real hardware. */
  private meter: { el: HTMLDivElement; frames: number; since: number } | null = null;

  private startMeter(): void {
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;left:6px;bottom:6px;z-index:99;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,.6);color:#fff;font:12px/1.3 monospace;pointer-events:none;white-space:pre';
    document.body.appendChild(el);
    this.meter = { el, frames: 0, since: performance.now() };
    this.three.info.autoReset = false;
  }

  private tickMeter(): void {
    const m = this.meter!;
    m.frames++;
    const now = performance.now();
    if (now - m.since >= 500) {
      const info = this.three.info;
      const fps = (m.frames * 1000) / (now - m.since);
      const tris = info.render.triangles / m.frames / 1e6;
      m.el.textContent = `${fps.toFixed(0)} fps  ${this.quality}  ${Math.round(info.render.calls / m.frames)} draws  ${tris.toFixed(2)}M tris  ${info.memory.geometries} geo  ${info.memory.textures} tex`;
      m.frames = 0;
      m.since = now;
      info.reset();
    }
  }

  render(): void {
    if (this.meter) this.tickMeter();
    this.watchPace();
    if (this.post) this.post.render(this.three, this.scene, this.camera);
    else this.three.render(this.scene, this.camera);
    const inset = this.inset;
    if (!inset) return;
    const r = inset.el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    this.env.apply(inset.scene);
    const y = window.innerHeight - r.bottom;
    const t = this.three;
    t.autoClear = false;
    t.setScissorTest(true);
    t.setViewport(r.left, y, r.width, r.height);
    t.setScissor(r.left, y, r.width, r.height);
    t.clearDepth();
    t.render(inset.scene, inset.camera);
    t.setScissorTest(false);
    t.setViewport(0, 0, window.innerWidth, window.innerHeight);
    t.autoClear = true;
  }
}
