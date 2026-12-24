import * as THREE from 'three';
import { cachedModel, Model } from '../render/model';
import { bevelBox, bevelCylinder } from '../render/refine';
import { blend, block, carve, ellipsoid } from '../render/sculpt';
import { toon } from '../render/toon';
import type { Rig } from './character';
import type { Face } from './face';
import type { CharacterDef } from './roster';

const YELLOW = 0xffb81f;
const YELLOW_DARK = 0xd98a0c;
const STEEL = 0xc4c8d8;
const DARK = 0x363448;
const CYAN = 0x6ff0ff;
const RED = 0xff4d4d;
const HIP_Y = 0.55;

const PAINT = { roughness: 0.32, metalness: 0.15 } as const;

/** Accordion rubber sleeve between two joints. */
function bellows(m: Model, y0: number, y1: number, r: number, rings: number): void {
  for (let i = 0; i < rings; i++) m.add(new THREE.TorusGeometry(r * 0.72, r * 0.36, 12, 28), DARK, { at: [0, y0 + ((y1 - y0) * (i + 0.5)) / rings, 0], rot: [Math.PI / 2, 0, 0], roughness: 0.75 });
}

/** Hex-head bolts, the namesake detail. */
function rivet(m: Model, x: number, y: number, z: number, rot: readonly [number, number, number] = [Math.PI / 2, 0, 0], r = 0.017): void {
  m.add(new THREE.CylinderGeometry(r, r, 0.016, 6), STEEL, { at: [x, y, z], rot, finish: 'metal' });
}

function buildBolt(_def: CharacterDef, face: Face): Rig {
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const part = (name: string, parent: THREE.Object3D, build: (m: Model) => void) =>
    parent.add(
      cachedModel(`bolt:${name}`, () => {
        const m = new Model();
        build(m);
        return m;
      }),
    );
  const body = new THREE.Group();
  const hips = group(body, 0, HIP_Y);
  part('pelvis', hips, (m) => {
    m.add(bevelBox(0.4, 0.13, 0.28, 0.05, 3), DARK, { at: [0, 0.0, 0], roughness: 0.6 });
    m.pair(bevelCylinder(0.075, 0.075, 0.1, 32), STEEL, { at: [0.17, -0.03, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
  });

  const legs = [-1, 1].map((side) => {
    const leg = group(hips, side * 0.16);
    part('thigh', leg, (m) => {
      bellows(m, -0.05, -0.17, 0.07, 3);
      m.add(new THREE.SphereGeometry(0.082, 28, 18), YELLOW, { at: [0, -0.2, 0.01], ...PAINT });
    });
    const knee = group(leg, 0, -0.2, 0);
    part('shin', knee, (m) => {
      m.add(bevelCylinder(0.075, 0.1, 0.17, 32, 0.025), YELLOW, { at: [0, -0.11, 0], ...PAINT });
      m.add(new THREE.TorusGeometry(0.092, 0.014, 12, 32), STEEL, { at: [0, -0.17, 0], rot: [Math.PI / 2, 0, 0], finish: 'metal' });
      // Magnetic boots.
      m.sculpt(carve(0.02, blend(0.05, block([0, -0.285, 0.045], [0.12, 0.085, 0.175], 0.06), ellipsoid([0, -0.22, 0], [0.1, 0.07, 0.1])), (_x, y) => y + 0.31), YELLOW, { cell: 0.018, min: [-0.15, -0.35, -0.17], max: [0.15, -0.1, 0.26], ...PAINT });
      m.add(bevelBox(0.262, 0.05, 0.375, 0.022, 2), DARK, { at: [0, -0.323, 0.047], roughness: 0.8 });
      m.add(bevelBox(0.2, 0.035, 0.05, 0.015, 2), STEEL, { at: [0, -0.25, 0.205], rot: [-0.5, 0, 0], finish: 'metal' });
    });
    return { leg, knee };
  });

  const torso = group(hips);
  part('torso', torso, (m) => {
    m.add(bevelCylinder(0.15, 0.17, 0.1, 40, 0.03), DARK, { at: [0, 0.07, 0], roughness: 0.7 });
    m.sculpt(blend(0.08, block([0, 0.36, 0], [0.3, 0.2, 0.215], 0.12), block([0, 0.22, 0.01], [0.24, 0.12, 0.19], 0.09)), YELLOW, { cell: 0.022, min: [-0.36, 0.05, -0.28], max: [0.36, 0.62, 0.3], ...PAINT });
    // Inset chest gauge: bezel, dark dial, glowing needle and ticks.
    m.add(new THREE.TorusGeometry(0.105, 0.02, 16, 48), STEEL, { at: [0, 0.365, 0.218], finish: 'metal' });
    m.add(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 40), 0x1b1928, { at: [0, 0.365, 0.214], rot: [Math.PI / 2, 0, 0], roughness: 0.12 });
    for (let i = 0; i < 7; i++) {
      const a = -2 + (i / 6) * 4;
      m.add(new THREE.CapsuleGeometry(0.0045, 0.014, 4, 8), i > 4 ? RED : CYAN, { at: [Math.sin(a) * 0.076, 0.365 + Math.cos(a) * 0.076, 0.227], rot: [0, 0, -a], glow: 1.6 });
    }
    m.add(new THREE.CapsuleGeometry(0.0065, 0.062, 4, 8), CYAN, { at: [0.022, 0.392, 0.229], rot: [0, 0, -0.75], glow: 2.2 });
    m.add(new THREE.SphereGeometry(0.014, 14, 10), STEEL, { at: [0, 0.365, 0.229], finish: 'metal' });
    // Vents, status lights, rivets.
    for (let i = 0; i < 3; i++) m.add(bevelBox(0.12, 0.014, 0.02, 0.006, 2), DARK, { at: [0, 0.225 - i * 0.026, 0.213 - i * 0.004], roughness: 0.6 });
    [RED, 0x7dff8a, CYAN].forEach((c, i) => m.add(new THREE.SphereGeometry(0.014, 14, 10), c, { at: [-0.215, 0.45 - i * 0.045, 0.196], glow: 1.3 }));
    for (const x of [-0.235, 0.235]) for (const y of [0.205, 0.515]) rivet(m, x, y, 0.186);
    // Power pack.
    m.add(bevelBox(0.34, 0.3, 0.12, 0.045, 3), STEEL, { at: [0, 0.36, -0.245], finish: 'metal', roughness: 0.4 });
    m.pair(bevelCylinder(0.05, 0.05, 0.24, 28, 0.02), DARK, { at: [0.09, 0.36, -0.305], roughness: 0.45 });
    m.pair(new THREE.TorusGeometry(0.05, 0.008, 8, 28), CYAN, { at: [0.09, 0.41, -0.305], rot: [Math.PI / 2, 0, 0], glow: 1.5 });
    m.add(bevelCylinder(0.13, 0.17, 0.05, 40, 0.02), DARK, { at: [0, 0.575, 0], roughness: 0.6 });
  });

  const arms = [-1, 1].map((side) => {
    const arm = group(torso, side * 0.36, 0.47, 0);
    part(`upper${side}`, arm, (m) => {
      m.add(new THREE.SphereGeometry(0.115, 32, 20), YELLOW, { ...PAINT });
      m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 28), STEEL, { at: [side * 0.108, 0.01, 0], rot: [0, 0, Math.PI / 2], finish: 'metal' });
      bellows(m, -0.09, -0.19, 0.058, 3);
    });
    const elbow = group(arm, 0, -0.2, 0);
    part('fore', elbow, (m) => {
      m.add(new THREE.SphereGeometry(0.062, 24, 16), STEEL, { finish: 'metal' });
      m.add(bevelCylinder(0.066, 0.092, 0.14, 32, 0.025), YELLOW, { at: [0, -0.095, 0], ...PAINT });
      m.add(new THREE.TorusGeometry(0.086, 0.012, 12, 32), YELLOW_DARK, { at: [0, -0.145, 0], rot: [Math.PI / 2, 0, 0], ...PAINT });
    });
    const wrist = group(elbow, 0, -0.17, 0);
    part(`hand${side}`, wrist, (m) => {
      m.add(new THREE.SphereGeometry(0.056, 24, 16), DARK, { at: [0, -0.02, 0], roughness: 0.5 });
      // Two-finger gripper with rubber pads, plus a thumb.
      for (const [z, rx] of [[0.034, -0.12], [-0.034, 0.12]]) {
        m.add(new THREE.CapsuleGeometry(0.025, 0.045, 8, 20), STEEL, { at: [side * 0.022, -0.07, z], rot: [rx, 0, side * 0.35], finish: 'metal' });
        m.add(new THREE.CapsuleGeometry(0.022, 0.03, 8, 20), DARK, { at: [side * 0.014, -0.118, z * 1.15], rot: [rx, 0, -side * 0.45], roughness: 0.8 });
      }
      m.add(new THREE.CapsuleGeometry(0.023, 0.04, 8, 20), STEEL, { at: [-side * 0.032, -0.07, 0.01], rot: [0, 0, -side * 0.5], finish: 'metal' });
      m.add(new THREE.CapsuleGeometry(0.02, 0.024, 8, 20), DARK, { at: [-side * 0.036, -0.112, 0.01], rot: [0, 0, side * 0.35], roughness: 0.8 });
    });
    return { arm, elbow, wrist };
  });

  const head = group(torso, 0, 0.62);
  part('head', head, (m) => {
    bellows(m, 0.0, 0.1, 0.095, 3);
    // Shell with the visor recess carved out.
    const shell = carve(0.025, block([0, 0.42, 0], [0.43, 0.335, 0.32], 0.17), block([0, 0.42, 0.36], [0.335, 0.25, 0.09], 0.1));
    m.sculpt(shell, YELLOW, { cell: 0.0225, min: [-0.5, 0.05, -0.38], max: [0.5, 0.82, 0.38], ...PAINT });
    m.sculpt(block([0, 0.42, 0.24], [0.32, 0.235, 0.05], 0.045), 0x14121f, { cell: 0.02, min: [-0.36, 0.15, 0.15], max: [0.36, 0.7, 0.32], roughness: 0.07 });
    // Ear pods.
    for (const s of [-1, 1]) {
      m.add(bevelCylinder(0.115, 0.13, 0.07, 40, 0.02), STEEL, { at: [s * 0.445, 0.42, 0], rot: [0, 0, (-s * Math.PI) / 2], finish: 'metal' });
      m.add(new THREE.TorusGeometry(0.07, 0.012, 12, 36), CYAN, { at: [s * 0.483, 0.42, 0], rot: [0, Math.PI / 2, 0], glow: 1.8 });
      m.add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 28), DARK, { at: [s * 0.485, 0.42, 0], rot: [0, 0, Math.PI / 2], roughness: 0.5 });
      for (const y of [0.2, 0.64]) rivet(m, s * 0.345, y, 0.262, [Math.PI / 2, 0, 0], 0.015);
    }
    // Seam and racing stripe over the crown.
    m.add(bevelBox(0.15, 0.022, 0.44, 0.01, 2), YELLOW_DARK, { at: [0, 0.752, -0.02], ...PAINT });
    m.add(bevelBox(0.15, 0.4, 0.022, 0.01, 2), YELLOW_DARK, { at: [0, 0.43, -0.317], ...PAINT });
    m.add(bevelCylinder(0.045, 0.065, 0.045, 32, 0.015), STEEL, { at: [0, 0.775, -0.02], finish: 'metal' });
  });
  // The face glows on the visor glass.
  const screenMat = toon(0x000000, { map: face.texture, transparent: true, emissive: 0xffffff });
  screenMat.emissiveMap = face.texture;
  screenMat.emissiveIntensity = 1.7;
  screenMat.depthWrite = false;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), screenMat);
  screen.position.set(0, 0.42, 0.293);
  head.add(screen);

  // Spring antenna that wobbles when he moves.
  const antenna = group(head, 0, 0.79, -0.02);
  antenna.add(
    cachedModel('bolt:antenna', () => {
      const coil = Array.from({ length: 61 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.52) * 0.026, i * 0.0025, Math.sin(i * 0.52) * 0.026));
      return new Model()
        .add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 160, 0.0075, 8), STEEL, { finish: 'metal' })
        .add(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 16), STEEL, { at: [0, 0.19, 0], finish: 'metal' })
        .add(new THREE.SphereGeometry(0.062, 32, 20), RED, { at: [0, 0.27, 0], roughness: 0.15, glow: 0.9 });
    }),
  );
  let t = Math.random() * 9;
  const tick: Rig['tick'] = (dt, c) => {
    t += dt;
    const busy = c.pose === 'walk' || c.pose === 'cheer' || c.pose === 'jump';
    antenna.rotation.z = Math.sin(t * (busy ? 17 : 2.6)) * (busy ? 0.22 : 0.05);
    antenna.rotation.x = Math.sin(t * (busy ? 13 : 1.9)) * (busy ? 0.18 : 0.04);
  };

  return {
    body, hips, torso, head, tick,
    armL: arms[0].arm, armR: arms[1].arm, legL: legs[0].leg, legR: legs[1].leg,
    elbowL: arms[0].elbow, elbowR: arms[1].elbow, kneeL: legs[0].knee, kneeR: legs[1].knee,
    handL: arms[0].wrist, handR: arms[1].wrist,
  };
}

/** Bolt: enamel-yellow robot with a visor face, chest gauge and spring antenna. */
export const BOLT: CharacterDef = {
  id: 'bolt',
  name: 'Bolt',
  tagline: 'Beep boop. Sorry not sorry.',
  colors: { accent: 0xffd23f, skin: STEEL, top: YELLOW, bottom: DARK, shoes: YELLOW },
  face: { style: 'robot', eyeColor: '#7ff0ff' },
  build: buildBolt,
};
