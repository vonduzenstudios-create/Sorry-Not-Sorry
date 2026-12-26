import * as THREE from 'three';
import { titleTheme } from '../audio/songs/title';
import type { Game } from '../core/game';
import type { Scene } from '../core/scene';
import { addLights, skyDome } from '../render/environment';
import { Character } from '../characters/character';
import { ROSTER } from '../characters/roster';
import { makeCloud, makeDie, makeIsland, makeStar } from '../render/props';
import type { Controller } from '../input/input';
import { LobbyScene } from './lobby';
import { SelectScene } from './select';

const MENU = ['Local game', 'Host online game', 'Join online game'];

export class TitleScene implements Scene {
  private game!: Game;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  private star!: THREE.Mesh;
  private die!: THREE.Mesh;
  private characters: Character[] = [];
  private clouds: THREE.Group[] = [];
  private t = 0;
  private menu: HTMLDivElement | null = null;
  private prompt!: HTMLDivElement;
  private sel = 0;
  private latch = new Map<Controller, number>();

  /** `message` shows once on arrival, e.g. why an online game ended. */
  constructor(private message = '') {}

  enter(game: Game): void {
    this.game = game;
    this.scene.add(skyDome());
    addLights(this.scene);

    const island = makeIsland(6);
    this.scene.add(island);

    // Low over the middle of the island, so the logo never hides it.
    this.star = makeStar(0.9);
    this.star.position.set(0, 1.7, 0);
    this.scene.add(this.star);

    this.die = makeDie(1.1);
    this.die.position.set(2.8, 1.6, 1.2);
    this.scene.add(this.die);

    ROSTER.forEach((def, i) => {
      const c = new Character(def);
      const n = ROSTER.length;
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      const radius = Math.max(3.2, n * 0.62);
      c.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      // Face outward so the orbiting camera sees their faces.
      c.lookAt(c.position.x * 2, 0, c.position.z * 2);
      this.scene.add(c);
      this.characters.push(c);
    });

    for (let i = 0; i < 6; i++) {
      const cloud = makeCloud(1 + (i % 3) * 0.4);
      cloud.userData.size = cloud.scale.x;
      cloud.position.set(-30 + i * 12, 4 + (i % 2) * 5, -18 - (i % 3) * 6);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }

    game.renderer.setView(this.scene, this.camera);
    game.ui.add(
      'logo',
      '<span>Sorry</span> <span>Not</span><br><span>Sorry!</span>',
    );
    this.prompt = game.ui.add('prompt', 'Press Start');
    game.ui.add('hint', 'Gamepad: Start or A &nbsp;·&nbsp; Keyboard: Enter or Space');
    game.audio.playSong(titleTheme);
    if (this.message) game.notify(this.message);
  }

  private renderMenu(): void {
    this.menu!.innerHTML = MENU.map((m, i) => `<div class="menu-row panel ${i === this.sel ? 'sel' : ''}"><span>${m}</span><span class="value">${i === this.sel ? '▶' : ''}</span></div>`).join('');
  }

  private updateMenu(): void {
    for (const c of this.game.input.controllers) {
      if (!this.menu) {
        if (c.pressed('start') || c.pressed('a')) {
          this.game.audio.play('confirm');
          this.prompt.remove();
          this.menu = this.game.ui.add('menu title-menu');
          this.renderMenu();
        }
        continue;
      }
      // One step per stick push.
      const d = c.stickY > 0.5 ? -1 : c.stickY < -0.5 ? 1 : 0;
      if (d !== 0 && d !== this.latch.get(c)) {
        this.sel = (this.sel + d + MENU.length) % MENU.length;
        this.game.audio.play('select');
        this.renderMenu();
      }
      this.latch.set(c, d);
      if (c.pressed('a') || c.pressed('start')) {
        this.game.audio.play('confirm');
        this.game.scenes.go(this.sel === 0 ? new SelectScene() : new LobbyScene(this.sel === 1 ? 'host' : 'guest'));
        return;
      }
      if (c.pressed('b')) {
        this.game.audio.play('back');
        this.menu.remove();
        this.menu = null;
        this.prompt = this.game.ui.add('prompt', 'Press Start');
        return;
      }
    }
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t;

    // Slow orbit around the island.
    const a = t * 0.12;
    this.camera.position.set(Math.sin(a) * 15, 6.5, Math.cos(a) * 15);
    this.camera.lookAt(0, 1.6, 0);

    this.star.rotation.y = t * 1.4;
    this.star.position.y = 1.7 + Math.sin(t * 2) * 0.2;
    this.die.rotation.set(t * 0.9, t * 1.3, 0);
    this.die.position.y = 1.8 + Math.sin(t * 2.4 + 1) * 0.3;

    // Each character takes a turn showing off while the others idle and wave.
    const star = Math.floor(t / 2.5) % this.characters.length;
    this.characters.forEach((c, i) => {
      c.pose = i === star ? 'cheer' : (i + Math.floor(t / 2.5)) % 3 === 0 ? 'wave' : 'idle';
      c.setExpression(i === star ? 'happy' : 'neutral');
      // Everyone keeps turning to face the orbiting camera, so we see faces, not backs.
      const yaw = Math.atan2(this.camera.position.x - c.position.x, this.camera.position.z - c.position.z);
      let d = yaw - c.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      c.rotation.y += d * Math.min(1, dt * 3);
      c.update(dt);
    });

    // Clouds drift across and shrink away at the far edges before wrapping round, so none pops.
    for (const c of this.clouds) {
      c.position.x += dt * 0.8;
      if (c.position.x > 42) c.position.x = -42;
      const edge = Math.min(1, Math.max(0, (42 - Math.abs(c.position.x)) / 8));
      c.scale.setScalar(Math.max(0.01, edge * (c.userData.size as number)));
    }

    this.updateMenu();
  }

  exit(): void {
    this.game.audio.stopSong();
  }
}
