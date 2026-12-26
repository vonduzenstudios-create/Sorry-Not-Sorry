// Steps a board's scenery clock (no game) and reports anything that pops while in view of
// the overview or of the play camera over any space.
// Usage: NODE_PATH=$(npm root -g) node tools/popcheck/scenery.mjs western [seconds]
import { installChecker, openBoard } from './common.mjs';
const [board, secs = '90'] = process.argv.slice(2);
const { browser, page } = await openBoard(board);
await page.evaluate(installChecker);
const list = await page.evaluate((secs) => {
  const g = window.game;
  g.renderer.three.setAnimationLoop(null);
  const sc = g.scenes.current;
  const cam = sc.camera.clone();
  cam.aspect = 16 / 9;
  cam.updateProjectionMatrix();
  // Board camera: (0, 16, 14) x zoom from its focus. Zoom 1 is normal play, 1.6 events.
  const views = [{ x: 0, y: 0, z: 0, zoom: sc.board.overview?.zoom ?? 2.6 }];
  for (const s of sc.spaces) for (const zoom of [1, 1.6]) views.push({ x: s.pos.x, y: s.pos.y ?? 0, z: s.pos.z, zoom });
  const mats = views.map((v) => {
    cam.position.set(v.x, v.y + 16 * v.zoom, v.z + 14 * v.zoom);
    cam.lookAt(v.x, v.y + 0.5, v.z);
    cam.updateMatrixWorld();
    return cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
  });
  for (let f = 0; f < secs * 30; f++) {
    const t = sc.t + f / 30;
    sc.board.updateScenery?.(t);
    sc.rules?.update?.(t, 1 / 30);
    window.__pop.now = t;
    window.__pop.check(mats);
  }
  return window.__pop.list();
}, Number(secs));
console.log(list.join('\n') || 'nothing popped');
await browser.close();
