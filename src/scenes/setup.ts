import * as THREE from 'three';
import { Character } from '../characters/character';
import { ROSTER } from '../characters/roster';
import type { Game } from '../core/game';
import type { Scene } from '../core/scene';
import type { Controller } from '../input/input';
import { addLights, skyDome } from '../render/environment';
import { Palette } from '../render/palette';
import { makeIsland } from '../render/props';
import { BoardScene } from './board';
import { SelectScene } from './select';

const BOARDS = [
  { id: 'pirate', name: 'Pirate Cove', ready: true, about: 'Hop between islands. The tide turns every two rounds: low tide bares the sandbars, high tide floats the barges.' },
  { id: 'western', name: 'Dusty Gulch', ready: true, about: 'A railroad town on a figure-eight track. Ride the train, or stay off the rails when it comes through.' },
  { id: 'space', name: 'Star Station', ready: true, about: 'A hub with four modules that turn and rewire the paths between rounds.' },
  { id: 'jungle', name: 'Jade Temple', ready: true, about: 'A temple maze in the jungle. Rope bridges give way, so the shortcuts keep changing.' },
  { id: 'mountain', name: 'Frostbite Peak', ready: true, about: 'Climb to the summit by trail and chairlift, slide back down, and look out for avalanches.' },
  { id: 'manor', name: 'Hollow Hill Manor', ready: true, about: 'Nine haunted rooms joined by secret doors that shift. Someone else lives here too.' },
  { id: 'reef', name: 'Bubble Reef', ready: true, about: 'An undersea reef in layers of depth, with currents that carry you along and change direction.' },
];
const TURNS = [10, 15, 20];
/** Height of the island the players stand on, low enough to sit under the menu. */
const GROUND = -3.4;

/** Pick a board and a game length. Any human player can drive the menu; online, only the host. */
export class SetupScene implements Scene {
  private game!: Game;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  private row = 0;
  private board = 0;
  private turns = 0;
  private menu!: HTMLDivElement;
  private about!: HTMLDivElement;
  private characters: Character[] = [];
  private latch = new Map<Controller, string>();

  enter(game: Game): void {
    this.game = game;
    this.scene.add(skyDome(Palette.sky, Palette.mint));
    addLights(this.scene);
    // The players wait on the same floating island as the title, under the menu.
    const island = makeIsland(6);
    island.position.set(0, GROUND, -1.2);
    this.scene.add(island);
    game.session.seats.forEach((seat, i) => {
      const c = new Character(ROSTER.find((d) => d.id === seat.characterId)!);
      c.position.set((i - 1.5) * 1.7, GROUND, 0.6 - Math.abs(i - 1.5) * 0.35);
      this.scene.add(c);
      this.characters.push(c);
    });
    this.camera.position.set(0, 1.6, 10.5);
    // Aimed a little high so the players stand lower on screen, clear of the board description.
    this.camera.lookAt(0, -0.25, 0);
    game.renderer.setView(this.scene, this.camera);
    game.ui.add('screen-title', 'Game setup');
    this.menu = game.ui.add('menu setup-menu');
    this.about = game.ui.add('setup-about panel');
    const guest = game.net && !game.net.isHost;
    game.ui.add('hint', guest ? 'The host is choosing the board...' : 'Up/Down: choose · Left/Right: change · A: start · B: back');
    this.turns = Math.max(0, TURNS.indexOf(game.session.turns));
    this.render();
  }

  /** One step per stick push. */
  private dir(c: Controller): string {
    const d =
      c.stickY > 0.5 ? 'up' : c.stickY < -0.5 ? 'down' : c.stickX < -0.5 ? 'left' : c.stickX > 0.5 ? 'right' : '';
    const prev = this.latch.get(c) ?? '';
    this.latch.set(c, d);
    return d !== prev ? d : '';
  }

  update(dt: number): void {
    for (const ch of this.characters) {
      ch.pose = 'idle';
      ch.update(dt);
    }
    // Online, the menu is the host's alone; guests watch it change.
    const net = this.game.net;
    const drivers = net ? [net.controllers[0]] : this.game.session.humans.map((s) => s.controller!);
    for (const c of drivers) {
      const d = this.dir(c);
      if (d === 'up' || d === 'down') {
        this.row = (this.row + (d === 'down' ? 1 : 2)) % 3;
        this.game.audio.play('select');
      } else if (d === 'left' || d === 'right') {
        const step = d === 'right' ? 1 : -1;
        if (this.row === 0) this.board = (this.board + step + BOARDS.length) % BOARDS.length;
        if (this.row === 1) this.turns = (this.turns + step + TURNS.length) % TURNS.length;
        this.game.audio.play('select');
      }
      if (c.pressed('a') || c.pressed('start')) {
        if (!BOARDS[this.board].ready) {
          this.game.audio.play('back');
        } else if (this.row === 2 || c.pressed('start')) {
          this.game.session.boardId = BOARDS[this.board].id;
          this.game.session.turns = TURNS[this.turns];
          this.game.audio.play('confirm');
          this.game.scenes.go(new BoardScene());
          return;
        } else {
          this.row = 2;
          this.game.audio.play('select');
        }
      }
      if (c.pressed('b')) {
        this.game.audio.play('back');
        this.game.scenes.go(new SelectScene());
        return;
      }
    }
    this.render();
  }

  private render(): void {
    const b = BOARDS[this.board];
    const rows = [
      `<span>Board</span><span class="value">◀ ${b.name} ▶${b.ready ? '' : ' <span class="locked">(coming soon)</span>'}</span>`,
      `<span>Turns</span><span class="value">◀ ${TURNS[this.turns]} ▶</span>`,
      `<span>Start game</span><span class="value">${b.ready ? 'Go!' : '—'}</span>`,
    ];
    const html = rows.map((r, i) => `<div class="menu-row panel ${i === this.row ? 'sel' : ''}">${r}</div>`).join('');
    if (this.menu.innerHTML !== html) this.menu.innerHTML = html;
    const about = `<b>${b.name}</b> ${b.about}`;
    if (this.about.innerHTML !== about) this.about.innerHTML = about;
  }

  exit(): void {}
}
