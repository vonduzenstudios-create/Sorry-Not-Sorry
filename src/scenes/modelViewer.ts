import * as THREE from 'three';
import { makeBoulder, makeCork, makePile, makeStorm, makeTrap } from '../board/combat';
import { DiceBlock } from '../board/dice';
import { bird, crab } from '../board/decor';
import { makeGate } from '../board/gate';
import { makeGrudge } from '../board/grudge';
import { buildSpaces } from '../board/view';
import { Character, type Pose } from '../characters/character';
import type { Expression } from '../characters/face';
import { ROSTER } from '../characters/roster';
import type { Game } from '../core/game';
import type { Scene } from '../core/scene';
import type { Space, SpaceType } from '../board/types';
import { addLights, skyDome } from '../render/environment';
import { Palette, PlayerColors } from '../render/palette';
import { makeCloud, makeCoin, makeDie, makeIsland, makeStar } from '../render/props';
import { FINISHES, type Finish } from '../render/detail';
import { toonMesh } from '../render/toon';

const SPACES: SpaceType[] = ['start', 'blue', 'red', 'happening', 'item', 'battle', 'villain', 'shop'];

/** Everything the viewer can show that isn't a character. */
const MODELS: Record<string, () => THREE.Object3D> = {
  star: () => makeStar(0.9).translateY(1.2),
  coin: () => makeCoin(0.7).translateY(0).translateZ(-1),
  die: () => makeDie(1.3).translateY(1),
  dice: () => new DiceBlock().translateY(1),
  cloud: () => makeCloud(0.8).translateY(1.2),
  island: () => makeIsland(3).translateY(1.5),
  gate: () => makeGate(),
  grudge: () => makeGrudge(),
  cork: () => makeCork().translateY(0.6),
  storm: () => {
    const s = makeStorm();
    s.position.y = 4.5;
    s.bolt.visible = true;
    return s;
  },
  trap: () => makeTrap(PlayerColors[0]),
  boulder: () => makeBoulder().translateY(0.95),
  pile: () => makePile(14),
  bird: () => bird(0xffffff, 0xdfe6f5).group.translateY(1),
  crab: () => crab(),
  spaces: () => buildSpaces(SPACES.map((type, i): Space => ({ id: i, type, pos: new THREE.Vector3((i % 4) * 2.6 - 3.9, 0, Math.floor(i / 4) * 2.8 - 1.4), next: i % 4 < 3 ? [i + 1] : [] }) as Space)),
  finishes: () => {
    const g = new THREE.Group();
    (Object.keys(FINISHES) as Finish[]).forEach((finish, i) => {
      const color = { wood: 0xb5784a, stone: 0xb8b0c4, metal: 0xd8d8e4, foliage: 0x5fb368, earth: 0xd8b070, skin: 0xe8b898, fur: 0x8fd8cc }[finish as string] ?? 0xff8a7a;
      const m = toonMesh(new THREE.SphereGeometry(0.55, 40, 24), color, { finish });
      m.position.set((i % 5) * 1.3 - 2.6, 0.6, Math.floor(i / 5) * -1.5);
      const b = toonMesh(new THREE.BoxGeometry(1, 0.9, 0.6), color, { finish });
      b.position.set((i % 5) * 1.3 - 2.6, 1.8, Math.floor(i / 5) * -1.5 - 0.6);
      g.add(m, b);
    });
    return g;
  },
};

/**
 * Dev aid: `?debug=model&id=rex` shows one character or prop on a turntable
 * under the game's own lighting. `&pose=walk`, `&face=happy`, `&angle=90`
 * (degrees, holds still), `&dist=4`, `&y=1` frame the shot.
 */
export class ModelViewerScene implements Scene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 500);
  private characters: Character[] = [];
  private pivot = new THREE.Group();
  private angle: number | null = null;

  enter(game: Game): void {
    const q = new URLSearchParams(location.search);
    const ids = (q.get('id') ?? 'rex').split(',');
    this.scene.add(skyDome(), addLights(this.scene), this.pivot);
    const floor = toonMesh(new THREE.CylinderGeometry(8, 8, 0.4, 64), Palette.cream, { finish: 'plaster' });
    floor.position.y = -0.2;
    this.scene.add(floor);
    ids.forEach((id, i) => {
      const def = ROSTER.find((d) => d.id === id);
      const holder = new THREE.Group();
      holder.position.x = (i - (ids.length - 1) / 2) * Number(q.get('gap') ?? 1.7);
      if (def) {
        const c = new Character(def);
        c.pose = (q.get('pose') as Pose) ?? 'idle';
        c.setExpression((q.get('face') as Expression) ?? 'neutral');
        this.characters.push(c);
        holder.add(c);
      } else if (MODELS[id]) holder.add(MODELS[id]());
      holder.userData.spin = true;
      this.pivot.add(holder);
    });
    if (q.get('angle')) this.angle = (Number(q.get('angle')) * Math.PI) / 180;
    const y = Number(q.get('y') ?? 1);
    const dist = Number(q.get('dist') ?? 6);
    this.camera.position.set(0, y + dist * Number(q.get('tilt') ?? 0.15), dist);
    this.camera.lookAt(0, y, 0);
    game.renderer.setView(this.scene, this.camera);
  }

  update(dt: number): void {
    for (const h of this.pivot.children) h.rotation.y = this.angle ?? h.rotation.y + dt * 0.7;
    for (const c of this.characters) c.update(dt);
  }

  exit(): void {}
}
