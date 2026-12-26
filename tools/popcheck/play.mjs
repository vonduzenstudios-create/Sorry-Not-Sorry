// Plays a whole CPU game fast (no drawing) and reports anything that pops in the live board camera.
// Usage: NODE_PATH=$(npm root -g) node tools/popcheck/play.mjs manor [minutes]
// Pressing Enter now and then keeps prompts moving; path arrows and menus it closes show up as
// "removed" lines, which are expected. Blinking lights show up as appear/vanish pairs.
import { installChecker, openBoard } from './common.mjs';
const [board, mins = '10'] = process.argv.slice(2);
const { browser, page } = await openBoard(board, '&turns=10');
await page.evaluate(installChecker);
await page.evaluate(() => {
  const g = window.game;
  g.renderer.three.setAnimationLoop(null);
  g.renderer.render = () => {};
  const sc = g.scenes.current;
  window.__step = (n) => {
    for (let f = 0; f < n; f++) {
      g.scenes.update(1 / 30);
      if (g.scenes.current !== sc || sc.runner?.active) { window.__pop.prev.clear(); window.__pop.started = false; continue; }
      sc.camera.updateMatrixWorld();
      window.__pop.check([sc.camera.projectionMatrix.clone().multiply(sc.camera.matrixWorldInverse)]);
    }
    return { turn: sc.turn, scene: g.scenes.current.constructor.name };
  };
});
const end = Date.now() + Number(mins) * 60000;
let st;
while (Date.now() < end) {
  st = await page.evaluate(() => window.__step(300));
  await page.keyboard.press('Enter');
  if (st.scene !== 'BoardScene') break;
}
console.log('reached', JSON.stringify(st));
console.log((await page.evaluate(() => window.__pop.list())).join('\n'));
await browser.close();
