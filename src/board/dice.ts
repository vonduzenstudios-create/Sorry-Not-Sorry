import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { corners } from '../render/props';
import { bevelBox } from '../render/refine';
import { toon } from '../render/toon';

/** Floating number block above a player's head that cycles 1-10 until hit. */
export class DiceBlock extends THREE.Group {
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private cube = new THREE.Group();
  private shown = 0;
  private timer = 0;
  rolling = false;

  constructor(private max = 10) {
    super();
    this.canvas.width = this.canvas.height = 256;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.cube.add(
      cachedModel('dice', () => {
        const m = new Model();
        m.add(bevelBox(0.98, 0.98, 0.98, 0.14, 5), 0x4a2bb8, { roughness: 0.14 });
        corners(m, 1);
        return m;
      }),
    );
    // Numbers glow through inset glass on all six sides.
    const mat = toon(0x000000, { map: this.texture, emissive: 0xffffff, transparent: true, roughness: 0.1 });
    mat.emissiveMap = this.texture;
    mat.emissiveIntensity = 1.25;
    mat.depthWrite = false;
    const face = new THREE.PlaneGeometry(0.72, 0.72);
    for (const [x, y] of [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [-1, 0]]) {
      const p = new THREE.Mesh(face, mat);
      p.rotation.set((x * Math.PI) / 2, (y * Math.PI) / 2, 0, 'YXZ');
      p.position.set(0, 0, 0.496).applyEuler(p.rotation);
      this.cube.add(p);
    }
    this.add(this.cube);
    this.show(1);
  }

  show(n: number): void {
    if (n === this.shown) return;
    this.shown = n;
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 256, 256);
    g.font = '900 178px ui-rounded, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 16;
    g.strokeStyle = '#ff9d1f';
    g.strokeText(String(n), 128, 140);
    g.fillStyle = '#fff6d8';
    g.fillText(String(n), 128, 140);
    this.texture.needsUpdate = true;
  }

  get value(): number {
    return this.shown;
  }

  update(dt: number, t: number): void {
    this.cube.rotation.y = Math.sin(t * 1.5) * 0.35;
    this.cube.rotation.x = Math.sin(t * 1.1) * 0.15;
    if (!this.rolling) return;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.055;
      let n = this.shown;
      while (n === this.shown) n = 1 + Math.floor(Math.random() * this.max);
      this.show(n);
    }
  }
}
