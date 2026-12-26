import * as THREE from 'three';
import { Palette } from '../render/palette';
import { makeStar } from '../render/props';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { glowSprite } from './decor';

/**
 * Props for the second wave of board combat items: what flies, falls and
 * glows when they are used, plus the little effects that show a player's
 * status (shielded, poisoned, netted...) while it lasts.
 */

const BRASS = 0xffbf45;
const steel = { finish: 'metal', roughness: 0.32 } as const;

/** Round fizz bomb with a brass cap, a curled fuse and a spark on the end. */
export function makeBomb(): THREE.Group & { spark: THREE.Sprite } {
  const g = new THREE.Group() as THREE.Group & { spark: THREE.Sprite };
  g.add(
    cachedModel('bomb', () => {
      const m = new Model();
      m.add(new THREE.SphereGeometry(0.42, 40, 28), 0x3a3458, { roughness: 0.28, metalness: 0.2 });
      // A pastel stripe so it reads as a party bomb, not a real one.
      m.add(new THREE.TorusGeometry(0.418, 0.05, 12, 48), Palette.coral, { rot: [0.35, 0, 0.2], roughness: 0.3 });
      m.add(new THREE.SphereGeometry(0.1, 20, 14), 0xffffff, { at: [-0.16, 0.2, 0.3], scale: [1, 0.7, 0.4], roughness: 0.1, glow: 0.6 });
      m.add(bevelCylinder(0.14, 0.16, 0.14, 32, 0.03, 2), BRASS, { ...steel, at: [0, 0.44, 0] });
      const fuse = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0.06, 0.64, 0.02), new THREE.Vector3(0.16, 0.7, -0.02), new THREE.Vector3(0.22, 0.66, 0)]), 12, 0.025, 8);
      m.add(fuse, 0xd9b07a, { finish: 'fabric' });
      return m;
    }),
  );
  const spark = glowSprite(0xffb347, 0.6);
  spark.position.set(0.23, 0.67, 0);
  g.add(spark);
  g.spark = spark;
  return g;
}

/** A classic blacksmith's anvil, steel blue with a brass band. */
export function makeAnvil(): THREE.Mesh {
  return cachedModel('anvil', () => {
    const m = new Model();
    m.add(bevelBox(1.0, 0.22, 0.7, 0.05, 2), 0x5d667e, { ...steel, at: [0, 0.11, 0] });
    m.add(bevelBox(0.56, 0.36, 0.42, 0.05, 2), 0x6b748c, { ...steel, at: [0, 0.4, 0] });
    m.add(bevelBox(1.12, 0.26, 0.56, 0.05, 2), 0x7a84a0, { ...steel, at: [-0.08, 0.7, 0] });
    // Horn: a cone lying on its side off the front of the face.
    m.add(new THREE.ConeGeometry(0.21, 0.7, 32), 0x7a84a0, { ...steel, at: [0.78, 0.72, 0], rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.8] });
    m.add(bevelBox(0.58, 0.05, 0.44, 0.02, 2), BRASS, { ...steel, at: [0, 0.6, 0] });
    m.add(bevelBox(1.0, 0.02, 0.5, 0.01, 1), 0xb8c2dc, { finish: 'metal', roughness: 0.15, at: [-0.08, 0.84, 0] });
    return m;
  });
}

/** Faceted sun crystal in a brass cradle. */
export function makePrism(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('prism', () => {
      const m = new Model();
      m.add(new THREE.OctahedronGeometry(0.42, 0), 0xffe36b, { scale: [0.7, 1.15, 0.7], roughness: 0.05, metalness: 0.1, glow: 1.2 });
      m.add(new THREE.TorusGeometry(0.3, 0.04, 12, 40), BRASS, { ...steel, rot: [Math.PI / 2, 0, 0], at: [0, -0.12, 0] });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        m.add(new THREE.CylinderGeometry(0.025, 0.03, 0.42, 10), BRASS, { ...steel, at: [Math.cos(a) * 0.27, -0.3, Math.sin(a) * 0.27], rot: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] });
      }
      return m;
    }),
  );
  g.add(glowSprite(0xffe36b, 2.2, 0.75));
  return g;
}

/** Glowing beam from the prism down the path; stretch with `scale.z`. */
export function makeBeam(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(0.22, 0.22, 1, 16, 1, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 0.5);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe36b).multiplyScalar(2.5), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  return new THREE.Mesh(geo, mat);
}

/** A wobbly jelly dome with a blinking bulb in the owner's color. */
export function makeMine(color: number): THREE.Group & { bulb: THREE.Sprite } {
  const g = new THREE.Group() as THREE.Group & { bulb: THREE.Sprite };
  g.add(
    cachedModel(`mine:${color}`, () => {
      const m = new Model();
      m.add(bevelCylinder(0.42, 0.46, 0.08, 40, 0.03, 2), 0x5c5b70, { ...steel, at: [0, 0.04, 0] });
      m.add(new THREE.SphereGeometry(0.38, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), 0xff9ad5, { at: [0, 0.08, 0], scale: [1, 0.72, 1], roughness: 0.08, glow: 0.25 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        m.add(new THREE.SphereGeometry(0.06, 16, 10), color, { at: [Math.cos(a) * 0.44, 0.08, Math.sin(a) * 0.44], roughness: 0.2, metalness: 0.3 });
      }
      m.add(new THREE.SphereGeometry(0.08, 20, 14), color, { at: [0, 0.37, 0], glow: 1.6 });
      return m;
    }),
  );
  const bulb = glowSprite(color, 0.8, 0.8);
  bulb.position.y = 0.4;
  g.add(bulb);
  g.bulb = bulb;
  return g;
}

/** A tin lantern with a green swamp-light glass. */
export function makeLantern(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('lantern', () => {
      const m = new Model();
      m.add(bevelCylinder(0.24, 0.24, 0.42, 6, 0.02, 1), 0x7be0a6, { roughness: 0.05, glow: 1.4 });
      m.add(bevelCylinder(0.3, 0.3, 0.07, 6, 0.02, 2), 0x4b4f66, { ...steel, at: [0, -0.24, 0] });
      m.add(new THREE.ConeGeometry(0.32, 0.22, 6), 0x4b4f66, { ...steel, at: [0, 0.32, 0] });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        m.add(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), 0x4b4f66, { ...steel, at: [Math.cos(a) * 0.255, 0, Math.sin(a) * 0.255] });
      }
      m.add(new THREE.TorusGeometry(0.12, 0.02, 10, 24, Math.PI), BRASS, { ...steel, at: [0, 0.44, 0] });
      return m;
    }),
  );
  g.add(glowSprite(0x7be0a6, 1.8, 0.8));
  return g;
}

/** A cream pie in a crimped tin, cherry on top. */
export function makePie(): THREE.Mesh {
  return cachedModel('pie', () => {
    const m = new Model();
    m.add(bevelCylinder(0.42, 0.34, 0.16, 40, 0.03, 2), 0xc9cdd8, { ...steel, at: [0, 0, 0] });
    m.add(new THREE.TorusGeometry(0.4, 0.05, 10, 40), 0xe6b877, { rot: [Math.PI / 2, 0, 0], at: [0, 0.08, 0], finish: 'earth' });
    m.add(new THREE.SphereGeometry(0.38, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), 0xfff7ea, { at: [0, 0.07, 0], scale: [1, 0.55, 1], roughness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.add(new THREE.SphereGeometry(0.075, 16, 10), 0xffffff, { at: [Math.cos(a) * 0.27, 0.2, Math.sin(a) * 0.27], roughness: 0.6 });
    }
    m.add(new THREE.SphereGeometry(0.075, 20, 14), 0xe0233f, { at: [0, 0.3, 0], roughness: 0.15 });
    m.add(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 6), 0x4f8a3c, { at: [0.02, 0.4, 0], rot: [0, 0, -0.4] });
    return m;
  });
}

/** Splat left on a pied player's face for a moment. */
export function makeSplat(): THREE.Mesh {
  return cachedModel('splat', () => {
    const m = new Model();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = 0.18 + (i % 2) * 0.08;
      m.add(new THREE.SphereGeometry(0.13, 16, 10), 0xfff7ea, { at: [Math.cos(a) * r, Math.sin(a) * r, 0], scale: [1, 1, 0.5], roughness: 0.6 });
    }
    m.add(new THREE.SphereGeometry(0.22, 20, 14), 0xfff7ea, { scale: [1, 1, 0.5], roughness: 0.6 });
    return m;
  });
}

/** A drifting cloud of gloomy purple spores. */
export function makeSpores(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('spores', () => {
      const m = new Model();
      const puffs: [number, number, number, number][] = [
        [0, 0, 0, 0.42],
        [0.38, 0.06, 0.1, 0.3],
        [-0.36, 0.04, -0.06, 0.32],
        [0.1, 0.24, -0.22, 0.28],
        [-0.12, -0.1, 0.3, 0.26],
      ];
      for (const [x, y, z, r] of puffs) m.add(new THREE.IcosahedronGeometry(r, 3), 0x8a6bd1, { at: [x, y, z], roughness: 0.85, finish: 'fur' });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        m.add(new THREE.SphereGeometry(0.05, 12, 8), 0xd6ff7a, { at: [Math.cos(a) * 0.45, Math.sin(i * 1.3) * 0.3, Math.sin(a) * 0.45], glow: 1.5 });
      }
      return m;
    }),
  );
  g.add(glowSprite(0xb38bff, 2, 0.5));
  return g;
}

/** Three-pronged grappling claw. */
export function makeHook(): THREE.Mesh {
  return cachedModel('hook', () => {
    const m = new Model();
    m.add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 16), 0x8a93a8, { ...steel });
    m.add(new THREE.TorusGeometry(0.09, 0.03, 10, 24), BRASS, { ...steel, at: [0, 0.3, 0] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      // A half ring tipped outward makes each curved prong.
      m.add(new THREE.TorusGeometry(0.16, 0.04, 10, 20, Math.PI * 0.8), 0x8a93a8, { ...steel, at: [Math.cos(a) * 0.16, -0.25, Math.sin(a) * 0.16], rot: [0, -a, Math.PI] });
      m.add(new THREE.ConeGeometry(0.05, 0.14, 12), 0xd8deea, { ...steel, at: [Math.cos(a) * 0.3, -0.2, Math.sin(a) * 0.3] });
    }
    return m;
  });
}

/** A rope between two points; call `stretch` each frame. */
export function makeRope(): THREE.Mesh & { stretch: (a: THREE.Vector3, b: THREE.Vector3) => void } {
  const geo = new THREE.CylinderGeometry(0.03, 0.03, 1, 8);
  geo.translate(0, 0.5, 0);
  const rope = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xc7a27a, roughness: 0.9 })) as unknown as THREE.Mesh & { stretch: (a: THREE.Vector3, b: THREE.Vector3) => void };
  const up = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3();
  rope.stretch = (a, b) => {
    d.subVectors(b, a);
    rope.position.copy(a);
    rope.scale.set(1, Math.max(0.001, d.length()), 1);
    rope.quaternion.setFromUnitVectors(up, d.normalize());
  };
  return rope;
}

/** A rope net dome with lead weights round the rim. */
export function makeNet(): THREE.Mesh {
  return cachedModel('net', () => {
    const m = new Model();
    const rope = { finish: 'fabric', roughness: 0.9 } as const;
    for (let i = 1; i <= 4; i++) {
      const lat = (i / 5) * (Math.PI / 2);
      m.add(new THREE.TorusGeometry(Math.sin(lat) * 0.9, 0.025, 8, 48), 0x9fd4c9, { ...rope, rot: [Math.PI / 2, 0, 0], at: [0, Math.cos(lat) * 1.2, 0] });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      m.add(new THREE.TorusGeometry(0.9, 0.025, 8, 48, Math.PI), 0x9fd4c9, { ...rope, rot: [0, a, 0], scale: [1, 1.33, 1] });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      m.add(new THREE.SphereGeometry(0.07, 14, 10), 0x5c5b70, { ...steel, at: [Math.cos(a) * 0.9, 0.02, Math.sin(a) * 0.9] });
    }
    return m;
  });
}

/** A woven straw hive. */
export function makeHive(): THREE.Mesh {
  return cachedModel('hive', () => {
    const m = new Model();
    const rings = 6;
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1);
      const r = 0.5 * Math.sin(0.35 + t * 2.4) + 0.08;
      m.add(new THREE.TorusGeometry(r, 0.11, 14, 40), 0xe8b04a, { rot: [Math.PI / 2, 0, 0], at: [0, i * 0.17, 0], finish: 'wood', grain: 'y' });
    }
    m.add(new THREE.SphereGeometry(0.4, 28, 20), 0xd89a32, { at: [0, 0.42, 0], scale: [1, 1.1, 1], finish: 'wood' });
    m.add(new THREE.SphereGeometry(0.12, 20, 14), 0x2b2440, { at: [0, 0.18, 0.44], scale: [1, 0.8, 0.4] });
    return m;
  });
}

/** A round little hornet with clear wings. */
export function makeBee(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('bee', () => {
      const m = new Model();
      m.add(new THREE.SphereGeometry(0.13, 20, 14), Palette.yellow, { scale: [0.85, 0.85, 1.2], roughness: 0.35 });
      m.add(new THREE.TorusGeometry(0.105, 0.03, 8, 24), 0x2b2440, { at: [0, 0, 0.02] });
      m.add(new THREE.TorusGeometry(0.09, 0.03, 8, 24), 0x2b2440, { at: [0, 0, -0.1] });
      m.add(new THREE.SphereGeometry(0.08, 16, 12), 0x2b2440, { at: [0, 0.02, 0.17] });
      m.add(new THREE.ConeGeometry(0.03, 0.08, 8), 0x2b2440, { at: [0, 0, -0.19], rot: [-Math.PI / 2, 0, 0] });
      return m;
    }),
  );
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.6, roughness: 0.1, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), wingMat);
    w.scale.set(0.6, 1, 1);
    w.position.set(s * 0.1, 0.12, 0);
    w.rotation.set(-Math.PI / 2, 0, s * 0.5);
    g.add(w);
  }
  return g;
}

/** A round glass bottle of berry tonic. */
export function makeTonic(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    cachedModel('tonic', () => {
      const m = new Model();
      m.add(new THREE.SphereGeometry(0.3, 36, 24), 0xff6f91, { roughness: 0.04, glow: 0.7 });
      m.add(bevelCylinder(0.1, 0.12, 0.26, 24, 0.02, 2), 0xffc2d6, { at: [0, 0.34, 0], roughness: 0.05, glow: 0.3 });
      m.add(bevelCylinder(0.09, 0.08, 0.12, 24, 0.02, 2), 0xc98a4e, { at: [0, 0.5, 0], finish: 'earth' });
      m.add(new THREE.TorusGeometry(0.3, 0.035, 10, 40), BRASS, { ...steel, rot: [Math.PI / 2, 0, 0] });
      m.add(new THREE.SphereGeometry(0.06, 16, 10), 0xffffff, { at: [-0.12, 0.13, 0.22], scale: [1, 1.4, 0.4], glow: 0.8 });
      return m;
    }),
  );
  g.add(glowSprite(0xff6f91, 1.4, 0.6));
  return g;
}

/** A floating heart that rises out of healed players. */
export function makeHeart(): THREE.Mesh {
  return cachedModel('heart', () => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.3);
    s.bezierCurveTo(-0.45, 0.0, -0.3, 0.36, 0, 0.18);
    s.bezierCurveTo(0.3, 0.36, 0.45, 0.0, 0, -0.3);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 24 });
    geo.translate(0, 0, -0.04);
    return new Model().add(geo, 0xff6f91, { roughness: 0.15, glow: 0.8 });
  });
}

// ------------------------------------------------------------------ status effects

export interface StatusView {
  root: THREE.Group;
  bubble: THREE.Mesh;
  mirror: THREE.Group;
  spores: THREE.Group;
  net: THREE.Mesh;
  dizzy: THREE.Group;
}

/** Every status effect a player can show, all hidden; `animateStatus` drives them. */
export function makeStatusView(): StatusView {
  const root = new THREE.Group();
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 40, 28),
    new THREE.MeshStandardMaterial({ color: 0x9fe6ff, emissive: 0x3fa6d8, emissiveIntensity: 0.35, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  );
  bubble.position.y = 1;
  const mirror = new THREE.Group();
  mirror.position.y = 1;
  for (let i = 0; i < 6; i++) {
    const tile = cachedModel('mirror-tile', () =>
      new Model()
        .add(bevelCylinder(0.32, 0.32, 0.06, 6, 0.02, 1), 0xe8f0ff, { finish: 'metal', roughness: 0.04, metalness: 0.9, glow: 0.9, rot: [Math.PI / 2, 0, 0] })
        .add(new THREE.TorusGeometry(0.32, 0.035, 8, 6), BRASS, { ...steel, glow: 0.4 }),
    );
    const a = (i / 6) * Math.PI * 2;
    tile.position.set(Math.cos(a) * 1.1, Math.sin(i * 1.7) * 0.35, Math.sin(a) * 1.1);
    tile.lookAt(0, tile.position.y, 0);
    const glint = glowSprite(0xd9e4ff, 0.9, 0.7);
    glint.position.copy(tile.position).multiplyScalar(1.02);
    mirror.add(tile, glint);
  }
  const spores = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const s = glowSprite(i % 2 ? 0xb38bff : 0xd6ff7a, 0.35, 0.8);
    s.userData.phase = i;
    spores.add(s);
  }
  const net = makeNet();
  net.scale.setScalar(0.8);
  const dizzy = new THREE.Group();
  dizzy.position.y = 2.3;
  for (let i = 0; i < 3; i++) {
    const st = makeStar(0.16);
    const a = (i / 3) * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
    dizzy.add(st);
  }
  for (const o of [bubble, mirror, spores, net, dizzy]) {
    o.visible = false;
    root.add(o);
  }
  return { root, bubble, mirror, spores, net, dizzy };
}

/** Which effects a player shows right now; `animateStatus` fades each one in or out to match. */
export interface StatusShown {
  bubble: boolean;
  mirror: boolean;
  spores: boolean;
  net: boolean;
  dizzy: boolean;
}

/**
 * Per-frame look of a player's effects. Each one grows in when it starts and
 * shrinks or bursts away when it ends, instead of blinking on and off.
 * `userData.boost` on the bubble or mirror swells it for a hit.
 */
export function animateStatus(v: StatusView, t: number, dt: number, shown: StatusShown): void {
  const fade = (o: THREE.Object3D, on: boolean, speed = 7): number => {
    const k0 = (o.userData.k as number | undefined) ?? 0;
    let k = k0 + ((on ? 1 : 0) - k0) * Math.min(1, dt * speed);
    if (on && k > 0.995) k = 1;
    if (!on && k < 0.02) k = 0;
    o.userData.k = k;
    o.userData.on = on;
    o.visible = k > 0;
    return k;
  };
  const grow = (k: number) => Math.max(0.01, easeOutBack(k));

  const kb = fade(v.bubble, shown.bubble, shown.bubble ? 6 : 9);
  if (v.bubble.visible) {
    const boost = (v.bubble.userData.boost as number | undefined) ?? 1;
    // Ending: it swells and thins out like a bubble popping, rather than shrinking away.
    const size = shown.bubble ? grow(kb) : 1 + (1 - kb) * 0.7;
    v.bubble.scale.setScalar(size * boost * (1 + Math.sin(t * 3) * 0.03));
    (v.bubble.material as THREE.MeshStandardMaterial).opacity = 0.28 * (shown.bubble ? Math.min(1, kb * 2) : kb);
  }
  const km = fade(v.mirror, shown.mirror);
  if (v.mirror.visible) {
    const boost = (v.mirror.userData.boost as number | undefined) ?? 1;
    v.mirror.scale.setScalar((shown.mirror ? 1 + (1 - km) * 1.2 : Math.max(0.01, km)) * boost);
    v.mirror.rotation.y = t * 1.6 + (1 - km) * 3;
  }
  const ks = fade(v.spores, shown.spores, 4);
  if (v.spores.visible)
    for (const s of v.spores.children) {
      const ph = s.userData.phase as number;
      const k = (t * 0.5 + ph / 6) % 1;
      s.position.set(Math.cos(ph * 2.1 + t) * 0.5, 0.6 + k * 1.8, Math.sin(ph * 2.1 + t) * 0.5);
      (s as THREE.Sprite).material.opacity = Math.sin(k * Math.PI) * 0.9 * ks;
    }
  const kn = fade(v.net, shown.net);
  if (v.net.visible) {
    // Drops over the player, and slides down off them when it lets go.
    v.net.scale.setScalar(0.8 * (shown.net ? grow(kn) : 1));
    v.net.position.y = shown.net ? (1 - kn) * 1.5 : -(1 - kn) * 0.6;
    v.net.scale.y *= shown.net ? 1 : kn;
  }
  const kd = fade(v.dizzy, shown.dizzy);
  if (v.dizzy.visible) {
    v.dizzy.rotation.y = t * 4;
    v.dizzy.scale.setScalar(Math.max(0.01, shown.dizzy ? grow(kd) : kd));
  }
}

/** Overshoots a little and settles, for things popping into view. */
function easeOutBack(k: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}
