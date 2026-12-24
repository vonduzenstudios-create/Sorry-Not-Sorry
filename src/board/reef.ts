import * as THREE from 'three';
import { reefTheme } from '../audio/songs/reef';
import { CurrentsView } from './reefCurrents';
import { buildSpaces, idOf } from './reefLayout';
import { tideRules } from './reefRules';
import { buildReef, type ReefLife } from './reefScenery';
import type { BoardDef, Space } from './types';

export function bubbleReef(): BoardDef {
  let life: ReefLife;
  let currents: CurrentsView;
  return {
    id: 'reef',
    name: 'Bubble Reef',
    spaces: buildSpaces(),
    startId: idOf.start,
    song: reefTheme,
    sky: [0x3fb4dc, 0x0b4f86],
    buildScenery(scene: THREE.Scene, spaces: Space[]) {
      life = buildReef(scene, spaces);
      currents = new CurrentsView(spaces);
      scene.add(currents.group);
    },
    updateScenery(t: number) {
      life.update(t);
      currents.update(t);
    },
    intro: 'Step on a golden whirl and the current sweeps you to another depth. The tide turns every round!',
    overview: { at: new THREE.Vector3(0, 0, 1.5), zoom: 2.65 },
    rules: (ctx) => tideRules(ctx, life, currents),
    happening: {
      title: 'Bubble geyser!',
      description: 'A vent blasts you across the reef!',
      style: 'launch',
    },
  };
}
