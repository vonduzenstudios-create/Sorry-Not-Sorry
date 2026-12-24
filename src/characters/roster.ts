import type { Rig } from './character';
import type { Face, FaceOptions } from './face';
import { BOLT } from './bolt';
import { GHOST } from './ghost';
import { IVY } from './ivy';
import { JIN } from './jin';
import { MARCUS } from './marcus';
import { NIA } from './nia';
import { REX } from './rex';
import { ZUZU } from './zuzu';

export interface CharacterDef {
  id: string;
  name: string;
  tagline: string;
  colors: {
    accent: number;
    skin: number;
    top: number;
    sleeves?: number;
    bottom: number;
    shoes: number;
  };
  face: FaceOptions;
  /**
   * Builds the body. Return every required Rig slot (empty groups are fine for
   * parts the body lacks) so poses and minigame props still have anchors.
   */
  build: (def: CharacterDef, face: Face) => Rig;
}

/** Most players in one game; the roster can be larger than this. */
export const MAX_SEATS = 4;

export const ROSTER: CharacterDef[] = [REX, IVY, MARCUS, BOLT, ZUZU, NIA, GHOST, JIN];
