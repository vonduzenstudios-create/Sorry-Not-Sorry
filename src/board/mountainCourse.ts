import * as THREE from 'three';

/**
 * A closed ski circuit: legs of different kinds strung into one loop, so a
 * skier can go round forever without ever popping in or out of the world.
 * Each leg has its own pace and its own amount of side-to-side carving, and
 * both blend smoothly across the joins.
 */

export type LegKind = 'glide' | 'carve' | 'tow';

export interface Leg {
  kind: LegKind;
  /** Ground points (x, z). The last point of one leg is the first of the next. */
  pts: [number, number][];
  /** Units per second. */
  speed: number;
  /** How far the skier swings either side of the line. */
  sway: number;
}

export interface CoursePoint {
  x: number;
  z: number;
  /** Unit direction of travel along the line, on the ground. */
  dx: number;
  dz: number;
  /** Phase of the current turn, for leaning and twisting. */
  turn: number;
  /** 0 on the snow, 1 on the tow rope (blended across the joins). */
  tow: number;
}

const N = 900;
/** Turns along a carving leg: one full left-right swing every this many units. */
const WAVE = 5.2;

export class Course {
  readonly period: number;
  /** Ground points every unit or so, for keeping trees off the line. */
  readonly trail: [number, number][] = [];
  private px = new Float32Array(N + 1);
  private pz = new Float32Array(N + 1);
  private tx = new Float32Array(N + 1);
  private tz = new Float32Array(N + 1);
  private sway: Float32Array;
  private towed: Float32Array;
  private dist = new Float32Array(N + 1);
  private time = new Float32Array(N + 1);

  constructor(legs: Leg[]) {
    const ctrl: { p: THREE.Vector3; leg: number }[] = [];
    legs.forEach((l, i) => l.pts.forEach((p, k) => (k < l.pts.length - 1 || i === legs.length - 1 ? ctrl.push({ p: new THREE.Vector3(p[0], 0, p[1]), leg: i }) : null)));
    // Closed: drop the last point if it repeats the first.
    if (ctrl.length > 1 && ctrl[ctrl.length - 1].p.distanceTo(ctrl[0].p) < 1e-3) ctrl.pop();
    const curve = new THREE.CatmullRomCurve3(ctrl.map((c) => c.p), true, 'centripetal');
    const per = 24;
    const lengths = curve.getLengths(ctrl.length * per);
    const total = lengths[lengths.length - 1];
    const legAt = (s: number): number => {
      let i = 0;
      while (i + 1 < ctrl.length && lengths[(i + 1) * per] <= s) i++;
      return ctrl[i].leg;
    };

    // Raw per-sample pace, sway and tow, then smoothed over a few units so joins blend.
    const raw = Array.from({ length: N }, (_, j) => legs[legAt((j / N) * total)]);
    const blur = (f: (l: Leg) => number, reach: number): Float32Array => {
      const out = new Float32Array(N + 1);
      const r = Math.round((reach / total) * N);
      for (let j = 0; j < N; j++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += f(raw[(j + k + N) % N]);
        out[j] = sum / (2 * r + 1);
      }
      out[N] = out[0];
      return out;
    };
    const speed = blur((l) => l.speed, 2.5);
    this.sway = blur((l) => l.sway, 3);
    this.towed = blur((l) => (l.kind === 'tow' ? 1 : 0), 0.9);

    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    let clock = 0;
    for (let j = 0; j <= N; j++) {
      const u = (j % N) / N;
      curve.getPointAt(u, p);
      curve.getTangentAt(u, t);
      const l = Math.hypot(t.x, t.z) || 1;
      this.px[j] = p.x;
      this.pz[j] = p.z;
      this.tx[j] = t.x / l;
      this.tz[j] = t.z / l;
      this.dist[j] = (j / N) * total;
      if (j) clock += total / N / ((speed[j - 1] + speed[j]) / 2);
      this.time[j] = clock;
    }
    this.period = clock;
    for (let s = 0; s < total; s += 1) {
      curve.getPointAt(s / total, p);
      this.trail.push([p.x, p.z]);
    }
  }

  /** Where a skier is `t` seconds into the loop. */
  at(t: number, out: CoursePoint): CoursePoint {
    const k = ((t % this.period) + this.period) % this.period;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.time[mid] <= k) lo = mid;
      else hi = mid;
    }
    const f = (k - this.time[lo]) / (this.time[hi] - this.time[lo] || 1);
    const mix = (a: Float32Array) => a[lo] + (a[hi] - a[lo]) * f;
    const [x, z, dx, dz] = [mix(this.px), mix(this.pz), mix(this.tx), mix(this.tz)];
    const l = Math.hypot(dx, dz) || 1;
    const turn = (mix(this.dist) / WAVE) * Math.PI * 2;
    const sway = Math.sin(turn) * mix(this.sway);
    out.dx = dx / l;
    out.dz = dz / l;
    out.x = x - out.dz * sway;
    out.z = z + out.dx * sway;
    out.turn = turn;
    out.tow = mix(this.towed);
    return out;
  }
}

/**
 * Closed loop round two wheels: up one side, round the far wheel, back down
 * the other side and round the near one. `at(u)` takes 0..1 by distance.
 */
export class Loop {
  private dir: THREE.Vector3;
  private side: THREE.Vector3;
  private run: number;
  private arc: number;

  constructor(private from: THREE.Vector3, private to: THREE.Vector3, private gauge: number) {
    this.dir = to.clone().sub(from).setY(0).normalize();
    // Up runs on this side (-x for a lift heading north), down on the other.
    this.side = new THREE.Vector3(-this.dir.z, 0, this.dir.x);
    this.run = to.clone().sub(from).length();
    this.arc = Math.PI * gauge;
  }

  /** Position and heading (yaw, 0 = facing +z) at loop fraction u. */
  at(u: number, out: THREE.Vector3): number {
    const total = 2 * (this.run + this.arc);
    let s = (((u % 1) + 1) % 1) * total;
    const g = this.gauge;
    const { dir, side } = this;
    if (s < this.run) {
      out.lerpVectors(this.from, this.to, s / this.run).addScaledVector(side, -g);
      return Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
    }
    s -= this.run;
    if (s < this.arc) {
      // Round the far wheel, from the up side to the down side.
      const a = s / g;
      out.copy(this.to).addScaledVector(side, -g * Math.cos(a)).addScaledVector(dir, g * Math.sin(a));
      const tx = side.x * Math.sin(a) + dir.x * Math.cos(a);
      const tz = side.z * Math.sin(a) + dir.z * Math.cos(a);
      return Math.atan2(tx, tz);
    }
    s -= this.arc;
    if (s < this.run) {
      out.lerpVectors(this.to, this.from, s / this.run).addScaledVector(side, g);
      return Math.atan2(this.from.x - this.to.x, this.from.z - this.to.z);
    }
    s -= this.run;
    const a = s / g;
    out.copy(this.from).addScaledVector(side, g * Math.cos(a)).addScaledVector(dir, -g * Math.sin(a));
    const tx = -side.x * Math.sin(a) - dir.x * Math.cos(a);
    const tz = -side.z * Math.sin(a) - dir.z * Math.cos(a);
    return Math.atan2(tx, tz);
  }
}
