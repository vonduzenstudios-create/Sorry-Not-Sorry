import * as THREE from 'three';

export type Expression = 'neutral' | 'happy' | 'sad' | 'surprised' | 'determined';

export type FaceStyle = 'human' | 'robot';

export interface FaceOptions {
  style: FaceStyle;
  /** Eye/iris color for humans, glow color for the robot screen. */
  eyeColor: string;
  lashes?: boolean;
  browColor?: string;
  /** Skin tone of the eyelids that close in for moody expressions. */
  lidColor?: string;
  blush?: string;
  /** Paints a custom face instead of the stock style (drawn in 256x256 units). */
  draw?: (g: CanvasRenderingContext2D, expression: Expression, blinking: boolean) => void;
}

/** Painters work on a 256-unit canvas; it is drawn at this many pixels. */
const SIZE = 512;

/**
 * A face painted on a canvas texture. Expressions and blinks are redrawn on
 * demand, so faces need no image files and can react every frame.
 */
export class Face {
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private expression: Expression = 'neutral';
  private blinking = false;
  private blinkTimer = 2 + Math.random() * 2;

  constructor(private opts: FaceOptions) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.draw();
  }

  set(expression: Expression): void {
    if (expression === this.expression) return;
    this.expression = expression;
    this.draw();
  }

  get current(): Expression {
    return this.expression;
  }

  update(dt: number): void {
    this.blinkTimer -= dt;
    if (!this.blinking && this.blinkTimer <= 0) {
      this.blinking = true;
      this.blinkTimer = 0.12;
      this.draw();
    } else if (this.blinking && this.blinkTimer <= 0) {
      this.blinking = false;
      this.blinkTimer = 2 + Math.random() * 3;
      this.draw();
    }
  }

  private draw(): void {
    const g = this.ctx;
    g.setTransform(SIZE / 256, 0, 0, SIZE / 256, 0, 0);
    g.clearRect(0, 0, 256, 256);
    if (this.opts.draw) this.opts.draw(g, this.expression, this.blinking);
    else if (this.opts.style === 'robot') this.drawRobot(g);
    else this.drawHuman(g);
    this.texture.needsUpdate = true;
  }

  private drawHuman(g: CanvasRenderingContext2D): void {
    const ink = '#2a1c2c';
    const e = this.expression;
    const eyeY = 128;
    const eyeDx = 47;
    const brow = this.opts.browColor ?? '#4a2f28';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Soft blush first, so everything else sits on top of it.
    for (const side of [-1, 1]) {
      const x = 128 + side * 74;
      const grad = g.createRadialGradient(x, 170, 2, x, 170, 26);
      grad.addColorStop(0, this.opts.blush ?? 'rgba(255, 96, 110, 0.42)');
      grad.addColorStop(1, 'rgba(255, 96, 110, 0)');
      g.fillStyle = grad;
      g.fillRect(x - 28, 142, 56, 56);
    }

    for (const side of [-1, 1]) {
      const x = 128 + side * eyeDx;
      if (this.blinking || e === 'happy') {
        g.strokeStyle = ink;
        g.lineWidth = 8;
        g.beginPath();
        if (e === 'happy') g.arc(x, eyeY + 14, 21, Math.PI * 1.14, Math.PI * 1.86);
        else g.arc(x, eyeY - 6, 22, Math.PI * 0.14, Math.PI * 0.86);
        g.stroke();
      } else this.drawEye(g, x, eyeY, side, ink);
      if (this.opts.lashes) {
        const drop = this.blinking ? 20 : 0;
        g.strokeStyle = ink;
        g.lineWidth = 5;
        for (const [ax, ay, bx, by] of [
          [19, -17, 30, -25],
          [23, -7, 34, -11],
        ]) {
          g.beginPath();
          g.moveTo(x + side * ax, eyeY + ay + drop);
          g.quadraticCurveTo(x + side * (bx - 3), eyeY + ay + drop, x + side * bx, eyeY + by + drop);
          g.stroke();
        }
      }
      this.drawBrow(g, x, eyeY - (e === 'surprised' ? 56 : 48), side, brow);
    }
    this.drawMouth(g, 200, ink);
  }

  /** Almond eye with a shaded white, a lit iris and a heavy upper lid. */
  private drawEye(g: CanvasRenderingContext2D, x: number, y: number, side: number, ink: string): void {
    const e = this.expression;
    const rx = 23;
    const ry = e === 'surprised' ? 35 : 30;
    g.save();
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.clip();
    const white = g.createLinearGradient(0, y - ry, 0, y + ry);
    white.addColorStop(0, '#c9c3dc');
    white.addColorStop(0.35, '#ffffff');
    g.fillStyle = white;
    g.fillRect(x - rx, y - ry, rx * 2, ry * 2);

    const ix = x - side * 2;
    const iy = y + 3;
    const ir = e === 'surprised' ? 15 : 19;
    const iris = g.createRadialGradient(ix, iy + ir * 0.55, 2, ix, iy, ir * 1.25);
    iris.addColorStop(0, tone(this.opts.eyeColor, 1.55));
    iris.addColorStop(0.55, this.opts.eyeColor);
    iris.addColorStop(1, tone(this.opts.eyeColor, 0.35));
    g.fillStyle = iris;
    g.beginPath();
    g.ellipse(ix, iy, ir, ir * 1.2, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = tone(this.opts.eyeColor, 0.3);
    g.lineWidth = 2.5;
    g.stroke();
    g.fillStyle = '#140c18';
    g.beginPath();
    g.ellipse(ix, iy, ir * 0.48, ir * 0.62, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix - 7, iy - 10, 6, 7.5, -0.4, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.75;
    g.beginPath();
    g.arc(ix + 7, iy + 11, 3, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    // Mood lids slice across the top of the eye.
    if (e === 'determined' || e === 'sad') {
      g.fillStyle = this.opts.lidColor ?? '#e8b89c';
      g.strokeStyle = ink;
      g.lineWidth = 6;
      const [inner, outer] = e === 'determined' ? [-10, -24] : [-26, -12];
      g.beginPath();
      g.moveTo(x - side * 40, y + inner);
      g.lineTo(x + side * 40, y + outer);
      g.lineTo(x + side * 40, y - 60);
      g.lineTo(x - side * 40, y - 60);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();

    // Upper lash line: thick over the pupil, fine at the corners.
    g.fillStyle = ink;
    if (e !== 'determined' && e !== 'sad') {
      g.beginPath();
      g.moveTo(x - rx - 1, y - 6);
      g.bezierCurveTo(x - rx, y - ry * 1.35, x + rx, y - ry * 1.35, x + rx + 1, y - 6);
      g.bezierCurveTo(x + rx - 3, y - ry * 1.06, x - rx + 3, y - ry * 1.06, x - rx - 1, y - 6);
      g.fill();
    }
    g.strokeStyle = ink;
    g.globalAlpha = 0.45;
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
    g.globalAlpha = 1;
  }

  /** Brows set the mood more than anything else: tapered strokes, thick at the nose. */
  private drawBrow(g: CanvasRenderingContext2D, x: number, y: number, side: number, color: string): void {
    const e = this.expression;
    const [inner, outer, arch] = e === 'sad' ? [-9, 6, -3] : e === 'determined' ? [12, -5, -2] : e === 'surprised' ? [0, 1, -11] : e === 'happy' ? [-1, 2, -9] : [1, 2, -6];
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - side * 21, y + inner - 5);
    g.quadraticCurveTo(x, y + arch - 5, x + side * 23, y + outer);
    g.quadraticCurveTo(x, y + arch + 5, x - side * 20, y + inner + 5);
    g.closePath();
    g.fill();
  }

  private drawMouth(g: CanvasRenderingContext2D, y: number, ink: string): void {
    g.strokeStyle = ink;
    g.lineWidth = 5.5;
    const open = (path: () => void) => {
      g.save();
      g.beginPath();
      path();
      g.closePath();
      g.fillStyle = '#6d1f33';
      g.fill();
      g.clip();
      g.fillStyle = '#ff7d8c';
      g.beginPath();
      g.ellipse(128, y + 24, 17, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillRect(96, y - 14, 64, 13);
      g.restore();
      g.beginPath();
      path();
      g.closePath();
      g.stroke();
    };
    switch (this.expression) {
      case 'happy':
        open(() => {
          g.moveTo(100, y - 8);
          g.quadraticCurveTo(128, y - 2, 156, y - 8);
          g.bezierCurveTo(154, y + 30, 102, y + 30, 100, y - 8);
        });
        break;
      case 'surprised':
        g.fillStyle = '#6d1f33';
        g.beginPath();
        g.ellipse(128, y + 4, 11, 15, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        break;
      case 'sad':
        g.beginPath();
        g.moveTo(111, y + 9);
        g.quadraticCurveTo(128, y - 6, 145, y + 9);
        g.stroke();
        break;
      case 'determined':
        // Cocky, off-centre smirk.
        g.beginPath();
        g.moveTo(110, y + 3);
        g.quadraticCurveTo(134, y + 9, 148, y - 5);
        g.stroke();
        break;
      default:
        g.beginPath();
        g.moveTo(109, y - 2);
        g.quadraticCurveTo(128, y + 13, 147, y - 2);
        g.stroke();
    }
  }

  private drawRobot(g: CanvasRenderingContext2D): void {
    const e = this.expression;
    // Faint scan lines; the dark glass itself is part of the head model.
    g.save();
    roundRect(g, 8, 28, 240, 200, 48);
    g.clip();
    g.fillStyle = 'rgba(127, 240, 255, 0.06)';
    for (let y = 28; y < 228; y += 6) g.fillRect(0, y, 256, 2);
    g.restore();

    g.fillStyle = this.opts.eyeColor;
    g.strokeStyle = this.opts.eyeColor;
    g.shadowColor = this.opts.eyeColor;
    g.shadowBlur = 18;
    g.lineCap = 'round';
    g.lineWidth = 14;
    for (const side of [-1, 1]) {
      const x = 128 + side * 52;
      const y = 112;
      g.beginPath();
      if (this.blinking) {
        g.moveTo(x - 20, y);
        g.lineTo(x + 20, y);
        g.stroke();
      } else if (e === 'happy') {
        g.arc(x, y + 10, 20, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      } else if (e === 'sad') {
        g.arc(x, y - 14, 20, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
      } else if (e === 'determined') {
        g.moveTo(x - 20, y - side * 8 * -1 - 6);
        g.lineTo(x + 20, y + side * 8 * -1 - 6);
        g.stroke();
        g.fillRect(x - 10, y, 20, 18);
      } else {
        const r = e === 'surprised' ? 22 : 17;
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.beginPath();
    g.lineWidth = 10;
    if (e === 'happy') {
      g.arc(128, 160, 26, Math.PI * 0.15, Math.PI * 0.85);
    } else if (e === 'sad') {
      g.arc(128, 190, 24, Math.PI * 1.2, Math.PI * 1.8);
    } else if (e === 'surprised') {
      g.arc(128, 172, 12, 0, Math.PI * 2);
    } else {
      // Little equalizer-bar mouth.
      for (let i = 0; i < 5; i++) {
        const h = e === 'determined' ? 6 : 6 + (i % 2) * 8;
        g.fillRect(100 + i * 12, 172 - h / 2, 7, h);
      }
    }
    g.stroke();
    g.shadowBlur = 0;
  }
}

/** Lightens (k > 1) or darkens (k < 1) a CSS hex color. */
function tone(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.min(255, Math.round(c * k + (k > 1 ? (k - 1) * 40 : 0))));
  return `rgb(${ch.join()})`;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
