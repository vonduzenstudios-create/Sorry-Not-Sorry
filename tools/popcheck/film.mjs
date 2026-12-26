// Renders stills of a board at chosen camera spots and scenery times, to look at motion frame by frame.
// Usage: NODE_PATH=$(npm root -g) node tools/popcheck/film.mjs space shots.json outDir
// shots.json: [{ "name": "pad", "x": 0, "z": -17, "zoom": 1.4, "t0": 40, "t1": 48, "n": 5 }]
import fs from 'fs';
import { openBoard } from './common.mjs';
const [board, shotsFile, outDir] = process.argv.slice(2);
const shots = JSON.parse(fs.readFileSync(shotsFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const { browser, page } = await openBoard(board, '&quality=high');
await page.evaluate(() => window.game.renderer.three.setAnimationLoop(null));
for (const s of shots) {
  for (let i = 0; i < s.n; i++) {
    const t = s.t0 + (s.n > 1 ? (i * (s.t1 - s.t0)) / (s.n - 1) : 0);
    const url = await page.evaluate(({ s, t }) => {
      const sc = window.game.scenes.current;
      sc.board.updateScenery?.(t);
      sc.rules?.update?.(t, 1 / 60);
      sc.camera.position.set(s.x, (s.y ?? 0) + 16 * s.zoom, s.z + 14 * s.zoom);
      sc.camera.lookAt(s.x, (s.y ?? 0) + 0.5, s.z);
      sc.sun.target.position.set(s.x, 0, s.z);
      sc.sun.position.set(s.x + 8, 14, s.z + 6);
      sc.sun.target.updateMatrixWorld();
      window.game.renderer.render();
      return window.game.renderer.three.domElement.toDataURL('image/jpeg', 0.85);
    }, { s, t });
    fs.writeFileSync(`${outDir}/${s.name}-${String(i).padStart(3, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
}
await browser.close();
