import * as THREE from 'three';
import { Face, type Expression } from './face';
import type { CharacterDef } from './roster';

export type Pose = 'idle' | 'walk' | 'jump' | 'cheer' | 'sulk' | 'wave';

/** The bones poses move. Props can hang off any of them; `handL`/`handR` follow the fists. */
export interface Rig {
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  // Joints that not every body has.
  elbowL?: THREE.Group;
  elbowR?: THREE.Group;
  kneeL?: THREE.Group;
  kneeR?: THREE.Group;
  handL?: THREE.Group;
  handR?: THREE.Group;
  /** Extra per-frame animation for custom bodies, run after the stock pose. */
  tick?: (dt: number, character: Character) => void;
}

/**
 * A chunky, sculpted character, animated procedurally.
 * Facing is +Z. Call `update(dt)` every frame and set `pose` / `moveSpeed`.
 */
export class Character extends THREE.Group {
  readonly def: CharacterDef;
  readonly rig: Rig;
  readonly face: Face;
  pose: Pose = 'idle';
  /** 0..1, drives walk cycle speed and stride. */
  moveSpeed = 1;
  private t = Math.random() * 10;
  private phase = 0;
  private landSquash = 0;

  constructor(def: CharacterDef) {
    super();
    this.def = def;
    this.name = def.name;
    this.face = new Face(def.face);
    this.rig = def.build(def, this.face);
    this.add(this.rig.body);
  }

  setExpression(e: Expression): void {
    this.face.set(e);
  }

  /** Brief squash when landing from a jump. */
  land(): void {
    this.landSquash = 1;
  }

  update(dt: number): void {
    this.t += dt;
    this.face.update(dt);
    const r = this.rig;
    const t = this.t;
    const ease = 1 - Math.exp(-dt * 14);
    const lerp = (obj: THREE.Object3D | undefined, key: 'x' | 'y' | 'z', target: number) => {
      if (obj) obj.rotation[key] += (target - obj.rotation[key]) * ease;
    };

    let bodyY = 0;
    let lean = 0;
    let headPitch = 0;
    let armRaiseL = 0.12;
    let armRaiseR = 0.12;
    let armSwing = 0;
    let legSwing = 0;
    let squash = 0;
    // Elbows bend forward (negative), knees bend back (positive).
    let elbowL = -0.28;
    let elbowR = -0.28;
    let kneeL = 0.04;
    let kneeR = 0.04;
    let headTilt = Math.sin(t * 0.9) * 0.03;
    let twist = 0;

    switch (this.pose) {
      case 'idle':
        bodyY = Math.sin(t * 2.2) * 0.015;
        squash = Math.sin(t * 2.2) * 0.015;
        armRaiseL = armRaiseR = 0.12 + Math.sin(t * 2.2) * 0.03;
        break;
      case 'walk': {
        const s = Math.max(0.2, this.moveSpeed);
        this.phase += dt * (6 + 6 * s);
        legSwing = Math.sin(this.phase) * 0.75 * s;
        armSwing = -legSwing * 0.8;
        bodyY = Math.abs(Math.sin(this.phase)) * 0.07 * s;
        lean = 0.12 * s;
        // Knees fold as a leg swings through; elbows tuck as the pace picks up.
        kneeL = 0.1 + Math.max(0, -Math.cos(this.phase)) * 1.15 * s;
        kneeR = 0.1 + Math.max(0, Math.cos(this.phase)) * 1.15 * s;
        elbowL = elbowR = -0.35 - 1.05 * s;
        twist = Math.sin(this.phase) * 0.14 * s;
        break;
      }
      case 'jump':
        armRaiseL = armRaiseR = 2.5;
        legSwing = -0.55;
        squash = -0.06;
        kneeL = 1.1;
        kneeR = 0.5;
        elbowL = elbowR = -0.45;
        break;
      case 'cheer': {
        const hop = Math.max(0, Math.sin(t * 9));
        bodyY = hop * 0.25;
        armRaiseL = 2.6 + Math.sin(t * 18) * 0.25;
        armRaiseR = 2.6 - Math.sin(t * 18) * 0.25;
        squash = hop > 0.05 ? -0.04 : 0.06;
        headPitch = -0.15;
        headTilt = Math.sin(t * 9) * 0.1;
        elbowL = elbowR = -0.35;
        kneeL = kneeR = hop > 0.05 ? 0.35 : 0.1;
        break;
      }
      case 'sulk':
        headPitch = 0.45;
        lean = 0.18;
        armRaiseL = armRaiseR = 0.02;
        bodyY = -0.04 + Math.sin(t * 1.2) * 0.01;
        squash = 0.05;
        elbowL = elbowR = -0.08;
        headTilt = 0;
        break;
      case 'wave':
        armRaiseL = 0.12;
        armRaiseR = 2.4 + Math.sin(t * 10) * 0.35;
        bodyY = Math.sin(t * 2.2) * 0.015;
        elbowR = -0.5;
        headTilt = 0.1;
        break;
    }

    this.landSquash = Math.max(0, this.landSquash - dt * 5);
    squash += this.landSquash * 0.18;

    r.body.position.y += (bodyY - r.body.position.y) * (this.pose === 'cheer' ? 1 : ease);
    r.body.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
    lerp(r.torso, 'x', lean);
    lerp(r.head, 'x', headPitch);
    lerp(r.armL, 'z', -armRaiseL);
    lerp(r.armR, 'z', armRaiseR);
    lerp(r.armL, 'x', armSwing);
    lerp(r.armR, 'x', -armSwing);
    lerp(r.legL, 'x', legSwing);
    lerp(r.legR, 'x', this.pose === 'jump' ? -0.2 : -legSwing);
    lerp(r.elbowL, 'x', elbowL);
    lerp(r.elbowR, 'x', elbowR);
    lerp(r.kneeL, 'x', kneeL);
    lerp(r.kneeR, 'x', kneeR);
    lerp(r.head, 'z', headTilt);
    lerp(r.torso, 'y', twist);
    r.tick?.(dt, this);
  }
}
