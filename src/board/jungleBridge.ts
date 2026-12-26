import * as THREE from 'three';
import { Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import type { V3 } from '../render/sculpt';
import { glowSprite, seeded } from './decor';
import { liana, sweep } from './jungleFlora';
import { shore } from './jungleTerrain';
import type { Space } from './types';
import { buildSpaces } from './view';

const ROPE = 0xc09a5e;
const WIDTH = 2.5;
const smooth = THREE.MathUtils.smoothstep;

/** A rope bridge holds for this many crossings. */
export const HOLDS = 2;

/**
 * A rope bridge that can fall into the river and grow back. Its look is a
 * pure function of three numbers (`whole`, `wear` and the clock), so it can
 * jump to any state at once when an online peer catches up.
 */
export class RopeBridge {
  readonly group = new THREE.Group();
  private hanging = new THREE.Group();
  private broken = new THREE.Group();
  private planks: THREE.InstancedMesh;
  private rest: { m: THREE.Matrix4; at: THREE.Vector3; q: THREE.Quaternion; spin: THREE.Vector3; delay: number; missing: number }[] = [];
  private gems: THREE.MeshBasicMaterial[] = [];
  private tile: THREE.Group;
  private splash: THREE.Sprite;
  private bloom: THREE.Sprite;
  private wear = 0;
  private whole = 1;

  constructor(from: THREE.Vector3, to: THREE.Vector3, space: Space, seed: number) {
    const rand = seeded(0xb41d + seed * 101);
    const span = new THREE.Vector3().subVectors(to, from);
    const total = span.length();
    // Deck only where there is water underneath.
    let [lo, hi] = [total, 0];
    for (let d = 0; d <= total; d += 0.05) {
      if (shore(from.x + (span.x * d) / total, from.z + (span.z * d) / total) > 0.75) continue;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    const len = hi - lo;
    const mid = from.clone().addScaledVector(span, (lo + hi) / 2 / total);
    this.group.position.set(mid.x, 0, mid.z);
    this.group.rotation.y = Math.atan2(span.x, span.z);
    const sag = (z: number) => 0.09 - 0.13 * (1 - (2 * z / len) ** 2);

    const n = Math.round(len / 0.33);
    const wood = new Model().add(bevelBox(WIDTH, 0.1, 0.28, 0.03, 2), 0xffffff, { finish: 'wood', grain: 'x' }).mesh();
    this.planks = new THREE.InstancedMesh(wood.geometry, wood.material, n);
    this.planks.castShadow = this.planks.receiveShadow = true;
    this.planks.frustumCulled = false;
    const tint = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const z = ((i + 0.5) / n - 0.5) * len;
      this.rest.push({
        m: new THREE.Matrix4(),
        at: new THREE.Vector3((rand() - 0.5) * 0.12, sag(z) - 0.04, z),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (rand() - 0.5) * 0.07, (rand() - 0.5) * 0.03)),
        spin: new THREE.Vector3((rand() - 0.5) * 5, (rand() - 0.5) * 3, (rand() - 0.5) * 4),
        delay: Math.abs(i / n - 0.5) * 0.7 + rand() * 0.15,
        // Boards that go first, away from the tile in the middle.
        missing: Math.abs(z) > 1.2 && Math.abs(z) < len / 2 - 0.4 ? (i % 5 === 2 ? 1 : i % 5 === 4 ? 2 : 9) : 9,
      });
      this.planks.setColorAt(i, tint.setHex([0xa8733f, 0xb98249, 0x94643a, 0xc08e55][Math.floor(rand() * 4)]));
    }

    const ropes = new Model();
    const stubs = new Model();
    const posts = new Model();
    const twist = { finish: 'fabric' } as const;
    for (const s of [-1, 1]) {
      const x = s * (WIDTH / 2 - 0.02);
      const rail = (y: number, dip: number): V3[] => [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const z = (i / 6 - 0.5) * len;
        return [x + s * 0.06 * (1 - (2 * z / len) ** 2), y - dip * (1 - (2 * z / len) ** 2), z];
      });
      ropes.add(sweep(rail(0.98, 0.3), () => 0.042, 40, 8), ROPE, twist);
      ropes.add(sweep(rail(0.06, 0.12), () => 0.05, 40, 8), ROPE, twist);
      for (let z = -len / 2 + 0.55; z < len / 2 - 0.3; z += 0.62) {
        const b = 1 - (2 * z / len) ** 2;
        ropes.add(new THREE.CylinderGeometry(0.02, 0.02, 0.92 - 0.18 * b, 8), ROPE, { ...twist, at: [x + s * 0.05 * b, 0.52 - 0.21 * b, z] });
        ropes.add(new THREE.SphereGeometry(0.05, 10, 8), 0xa87f48, { ...twist, at: [x + s * 0.06 * b, 0.98 - 0.3 * b, z] });
      }
      for (const e of [-1, 1]) {
        const z = e * (len / 2 + 0.08);
        posts.add(bevelCylinder(0.13, 0.17, 1.75, 16, 0.04), 0x7a5232, { at: [x + s * 0.08, 0.35, z], finish: 'wood', rot: [0, s, s * 0.05] });
        for (const y of [0.92, 1.0]) posts.add(new THREE.TorusGeometry(0.15, 0.03, 8, 20), ROPE, { ...twist, at: [x + s * 0.09, y, z], rot: [Math.PI / 2, 0, 0] });
        posts.add(bevelCylinder(0.19, 0.15, 0.1, 20, 0.03), 0xd9a23c, { at: [x + s * 0.12, 1.26, z], metalness: 0.7, roughness: 0.3 });
        liana(posts, [x + s * 0.24, 0.95, z], 0.75, rand);
        // Frayed ends left dangling when the bridge is down.
        stubs.add(sweep([[x + s * 0.08, 0.96, z], [x, 0.72, z - e * 0.24], [x - s * 0.05, 0.05, z - e * 0.4], [x, -0.42, z - e * 0.38]], (t) => 0.042 - t * 0.02, 14, 7), ROPE, twist);
        stubs.add(sweep([[x, 0.05, z], [x - s * 0.1, -0.1, z - e * 0.4], [x - s * 0.12, -0.6, z - e * 0.55]], (t) => 0.05 - t * 0.02, 12, 7), ROPE, twist);
        stubs.add(bevelBox(0.9, 0.09, 0.26, 0.03, 1), 0x94643a, { finish: 'wood', grain: 'x', at: [x - s * 0.35, -0.22, z - e * 0.5], rot: [0.9 * e, 0.2, s * 0.35] });
      }
    }
    // One lit gem on each end for every crossing left.
    [-1, 1].forEach((s, i) => {
      this.gems[i] = new THREE.MeshBasicMaterial();
      for (const e of [-1, 1]) {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), this.gems[i]);
        gem.position.set(s * (WIDTH / 2 + 0.1), 1.47, e * (len / 2 + 0.08));
        gem.scale.y = 1.3;
        this.group.add(gem);
      }
    });
    this.hanging.add(ropes.mesh(), this.planks);
    this.broken.add(stubs.mesh());
    // The space's own tile rides on the deck, so it falls with it.
    this.tile = buildSpaces([{ ...space, id: 0, pos: new THREE.Vector3(), next: [] }]);
    this.tile.rotation.y = -this.group.rotation.y;
    const holder = new THREE.Group();
    this.group.updateMatrixWorld();
    holder.position.copy(this.group.worldToLocal(space.pos.clone()));
    holder.add(this.tile);
    this.splash = glowSprite(0xe8fff8, 1, 0);
    this.splash.position.y = -0.2;
    this.bloom = glowSprite(0x9dff6a, 1, 0);
    this.bloom.position.y = 0.45;
    this.group.add(posts.mesh(), this.hanging, this.broken, holder, this.splash, this.bloom);
    this.pose(1, 0);
  }

  /**
   * `whole`: 1 standing, 0 in the river, anything between mid-fall. With
   * `growing`, the in-between is the vines weaving it back instead: ropes
   * reach out from the posts, boards settle from both banks to the middle,
   * and the tile appears last.
   */
  pose(whole: number, wear: number, growing = false): void {
    this.whole = whole;
    this.wear = wear;
    this.bloom.material.opacity = 0;
    this.hanging.children[0].scale.z = 1;
    this.tile.scale.setScalar(1);
    if (growing && whole < 1) {
      this.grow(whole);
      return;
    }
    const fall = 1 - whole;
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    this.rest.forEach((r, i) => {
      const k = THREE.MathUtils.clamp((fall - r.delay * 0.55) / 0.45, 0, 1);
      const gone = r.missing <= wear && whole === 1;
      at.copy(r.at);
      at.y -= k * k * 1.25;
      at.x += r.spin.z * k * 0.12;
      q.setFromEuler(e.set(r.spin.x * k, r.spin.y * k, r.spin.z * k)).premultiply(r.q);
      const s = gone ? 0 : 1 - smooth(k, 0.8, 1);
      this.planks.setMatrixAt(i, r.m.compose(at, q, size.setScalar(Math.max(s, 1e-4))));
    });
    this.planks.instanceMatrix.needsUpdate = true;
    this.hanging.children[0].visible = whole > 0.72;
    this.broken.visible = whole <= 0.72;
    const drop = smooth(fall, 0.15, 0.75);
    this.tile.position.y = -drop * drop * 1.4;
    this.tile.rotation.z = drop * 0.9;
    this.tile.visible = drop < 0.98;
    const wet = Math.sin(Math.PI * THREE.MathUtils.clamp((fall - 0.35) / 0.65, 0, 1));
    this.splash.material.opacity = wet * 0.75;
    this.splash.scale.setScalar(1.5 + fall * 5);
    this.gems.forEach((g, i) => (whole === 1 && HOLDS - wear > i ? g.color.setRGB(0.25, 2.6, 1.5) : g.color.setRGB(0.09, 0.12, 0.11)));
  }

  private grow(k: number): void {
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const len = this.rest.length;
    this.rest.forEach((r, i) => {
      // Boards settle from both banks inwards.
      const fromBank = 1 - Math.abs(i / (len - 1) - 0.5) * 2;
      const own = THREE.MathUtils.clamp((k - 0.2 - fromBank * 0.5) / 0.22, 0, 1);
      at.copy(r.at);
      at.y += (1 - own) * 0.35;
      const pop = own < 1 ? smooth(own, 0, 0.7) * (1 + Math.sin(own * Math.PI) * 0.15) : 1;
      this.planks.setMatrixAt(i, r.m.compose(at, r.q, size.setScalar(Math.max(pop, 1e-4))));
    });
    this.planks.instanceMatrix.needsUpdate = true;
    const reach = smooth(k, 0.02, 0.5);
    this.hanging.children[0].visible = reach > 0.01;
    this.hanging.children[0].scale.z = Math.max(reach, 1e-3);
    this.broken.visible = k < 0.25;
    const show = smooth(k, 0.72, 0.95);
    this.tile.visible = show > 0.01;
    this.tile.position.y = 0;
    this.tile.rotation.z = 0;
    this.tile.scale.setScalar(Math.max(show, 1e-3) * (1 + Math.sin(show * Math.PI) * 0.12));
    this.splash.material.opacity = 0;
    this.bloom.material.opacity = Math.sin(Math.PI * k) * 0.55;
    this.bloom.scale.setScalar(2 + k * 3);
    this.gems.forEach((g) => g.color.setRGB(0.09, 0.12, 0.11));
  }

  /** Worn bridges sway; the last crossing hangs by a thread. */
  sway(t: number): void {
    const loose = this.whole === 1 ? 0.006 + this.wear * 0.016 : 0;
    this.hanging.rotation.z = Math.sin(t * 1.7 + this.group.position.x) * loose + (this.whole === 1 && this.wear >= HOLDS ? 0.03 : 0);
    if (this.whole === 1) this.tile.rotation.z = this.hanging.rotation.z;
  }
}
