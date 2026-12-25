export type ItemId =
  | 'turbo'
  | 'gold'
  | 'key'
  | 'swap'
  | 'glove'
  | 'chest'
  | 'lamp'
  // Attack items: they hurt rivals' board HP.
  | 'cork'
  | 'storm'
  | 'trap'
  | 'quake'
  | 'boulder'
  | 'bomb'
  | 'anvil'
  | 'prism'
  | 'mines'
  | 'leech'
  | 'pie'
  | 'spores'
  | 'hook'
  | 'net'
  | 'hive'
  // Defense items: heal or guard your own board HP.
  | 'tonic'
  | 'bubble'
  | 'mirror';

export interface ItemDef {
  id: ItemId;
  name: string;
  /** Shop price in coins. */
  price: number;
  /** Relative chance on an item space. */
  weight: number;
  /** Used automatically (the key opens gates) instead of before a roll. */
  passive?: boolean;
  /** Damages rivals' board HP. */
  attack?: boolean;
  /** Heals or protects the user instead of hurting anyone. */
  defense?: boolean;
  /** Single glyph for the HUD chip. */
  glyph: string;
  color: string;
  description: string;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  turbo: { id: 'turbo', name: 'Turbo Boot', price: 5, weight: 5, glyph: '×2', color: '#ff7a7a', description: 'Roll two dice this turn.' },
  gold: { id: 'gold', name: 'Gold Boot', price: 10, weight: 3, glyph: '×3', color: '#ffd23f', description: 'Roll three dice this turn.' },
  key: { id: 'key', name: 'Skeleton Key', price: 5, weight: 4, passive: true, glyph: 'K', color: '#c9a36b', description: 'Opens a locked gate shortcut.' },
  swap: { id: 'swap', name: 'Swap Block', price: 10, weight: 3, glyph: '⇄', color: '#6fb7ff', description: 'Swap places with a random rival.' },
  glove: { id: 'glove', name: 'Duel Glove', price: 10, weight: 3, glyph: 'VS', color: '#ffa65c', description: 'Challenge a rival to a duel for coins.' },
  chest: { id: 'chest', name: 'Pickpocket Chest', price: 15, weight: 2, glyph: '$', color: '#a98bff', description: "Steal a rival's item." },
  lamp: { id: 'lamp', name: 'Star Lamp', price: 25, weight: 1, glyph: '★', color: '#fff0a8', description: 'Warp straight to the star.' },
  cork: { id: 'cork', name: 'Cork Cannon', price: 5, weight: 4, attack: true, glyph: '➶', color: '#ffb0cf', description: 'Pop a rival up to 5 spaces away for 4 damage.' },
  storm: { id: 'storm', name: 'Storm Jar', price: 10, weight: 3, attack: true, glyph: 'ϟ', color: '#a9dcff', description: 'Zap any rival on the board for 3 damage.' },
  trap: { id: 'trap', name: 'Snap Trap', price: 5, weight: 3, attack: true, glyph: '✲', color: '#cfcfdc', description: 'Set a trap on your space. The next rival to step on it takes 5 damage.' },
  quake: { id: 'quake', name: 'Quake Drum', price: 10, weight: 3, attack: true, glyph: '≋', color: '#ffc27a', description: 'Pound the ground: 3 damage to every rival within 3 spaces.' },
  boulder: { id: 'boulder', name: 'Bowling Boulder', price: 15, weight: 2, attack: true, glyph: '◍', color: '#d2bc9c', description: 'Roll a boulder 10 spaces ahead: 4 damage to every rival in its path.' },
  bomb: { id: 'bomb', name: 'Fizz Bomb', price: 10, weight: 3, attack: true, glyph: '●', color: '#ff8f6b', description: 'Lob a bomb at a rival up to 6 spaces away. The blast hits every rival within 1 space of them for 3.' },
  anvil: { id: 'anvil', name: 'Sky Anvil', price: 15, weight: 2, attack: true, glyph: '▼', color: '#9aa3b8', description: 'Drop an anvil on the rival in the lead for 6 damage.' },
  prism: { id: 'prism', name: 'Sunbeam Prism', price: 10, weight: 3, attack: true, glyph: '◆', color: '#ffe36b', description: 'Fire a beam back down the path: 3 damage to every rival up to 8 spaces behind you.' },
  mines: { id: 'mines', name: 'Jelly Mines', price: 10, weight: 3, attack: true, glyph: '⁂', color: '#ff9ad5', description: 'Scatter 3 mines on spaces near you. Each one bursts for 3 damage on the first rival to step on it.' },
  leech: { id: 'leech', name: 'Leech Lantern', price: 10, weight: 3, attack: true, glyph: '♨', color: '#7be0a6', description: 'Drain 3 health from a rival up to 4 spaces away and keep it for yourself.' },
  pie: { id: 'pie', name: 'Cream Pie', price: 5, weight: 4, attack: true, glyph: '◒', color: '#fff3d6', description: 'Splat a rival up to 3 spaces away: 2 damage, and their next roll only goes up to 5.' },
  spores: { id: 'spores', name: 'Gloom Spores', price: 10, weight: 3, attack: true, glyph: '☁', color: '#b38bff', description: 'Poison any rival: they lose 1 health at the start of each of their next 3 turns.' },
  hook: { id: 'hook', name: 'Grapple Hook', price: 10, weight: 3, attack: true, glyph: '⌐', color: '#c7a27a', description: 'Yank a rival up to 7 spaces away onto your space and bonk them for 2.' },
  net: { id: 'net', name: 'Snare Net', price: 10, weight: 2, attack: true, glyph: '#', color: '#9fd4c9', description: 'Net a rival up to 5 spaces away: 1 damage, and they skip their next move.' },
  hive: { id: 'hive', name: 'Hornet Hive', price: 15, weight: 2, attack: true, glyph: '✺', color: '#ffc93c', description: 'Let loose a swarm that stings every rival on the board for 2.' },
  tonic: { id: 'tonic', name: 'Berry Tonic', price: 5, weight: 4, defense: true, glyph: '♥', color: '#ff6f91', description: 'Drink up to get 5 health back.' },
  bubble: { id: 'bubble', name: 'Bubble Shield', price: 10, weight: 3, defense: true, glyph: '◯', color: '#9fe6ff', description: 'A bubble that soaks up the next hit you take, whatever it is.' },
  mirror: { id: 'mirror', name: 'Mirror Shell', price: 15, weight: 2, defense: true, glyph: '◈', color: '#d9e4ff', description: 'The next attack a rival aims at you bounces straight back at them.' },
};

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

/** Weighted random item for an item space. */
export function rollItem(r: number): ItemId {
  const total = ITEM_IDS.reduce((n, id) => n + ITEMS[id].weight, 0);
  let x = r * total;
  for (const id of ITEM_IDS) {
    x -= ITEMS[id].weight;
    if (x < 0) return id;
  }
  return 'turbo';
}

export function itemChip(id: ItemId): string {
  const it = ITEMS[id];
  return `<span class="item-chip" style="background:${it.color}" title="${it.name}">${it.glyph}</span>`;
}
