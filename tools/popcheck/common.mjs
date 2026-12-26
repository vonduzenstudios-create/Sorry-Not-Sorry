// Shared bits for the pop checker: launch headless Chromium on the dev server and open a CPU board game.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
// Playwright is not a project dependency; run with NODE_PATH=$(npm root -g) to use a global install.
const { chromium } = require('playwright');

export async function openBoard(board, extra = '') {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const port = process.env.PORT || 5173;
  await page.goto(`http://localhost:${port}/?debug=board&board=${board}${extra}`);
  await page.waitForFunction(() => { const s = window.game?.scenes?.current; return s && s.board && s.t > 0.2; }, null, { timeout: 180000 });
  return { browser, page };
}

/** Installs window.__pop.check(camera matrices) in the page: compares every mesh/sprite with the last frame. */
export const installChecker = () => {
  const sc = window.game.scenes.current;
  const V = sc.camera.position.constructor;
  const Q = sc.camera.quaternion.constructor;
  /** 0 = not drawn; otherwise how solid it is (opacity, or 1). */
  const presence = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return 0;
    const ws = new V();
    o.matrixWorld.decompose(new V(), new Q(), ws);
    if (ws.x * ws.y * ws.z < 1e-4) return 0;
    const m = o.material;
    return m && !Array.isArray(m) && m.transparent ? m.opacity : 1;
  };
  const name = (o) => { const n = []; for (let p = o; p && p !== sc.scene; p = p.parent) n.push(p.name || p.type); return n.reverse().join('/').slice(-100); };
  const P = (window.__pop = { prev: new Map(), reports: new Map() });
  const note = (key, ex) => { const r = P.reports.get(key) ?? { n: 0, ex: [] }; r.n++; if (r.ex.length < 4) r.ex.push(ex); P.reports.set(key, r); };
  const fmt = (v) => [v.x, v.y, v.z].map((a) => +a.toFixed(1));
  P.check = (mats, seenBelow = -0.3) => {
    sc.scene.updateMatrixWorld(true);
    const tmp = new V();
    const seen = (p) => mats.some((M) => { tmp.copy(p).applyMatrix4(M); return Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1 && tmp.z < 1; });
    const live = new Set();
    const at = { t: +(P.now ?? sc.t).toFixed(1), turn: sc.turn };
    sc.scene.traverse((o) => {
      if (!(o.isMesh || o.isSprite || o.isPoints) || o.isInstancedMesh) return;
      live.add(o);
      const p = new V().setFromMatrixPosition(o.matrixWorld);
      const v = presence(o);
      const q = P.prev.get(o);
      P.prev.set(o, { p, v });
      if (!q) { if (P.started && v > 0.25 && seen(p)) note(name(o) + ' added', { ...at, at: fmt(p) }); return; }
      let kind = null;
      if (q.v > 0.25 && v === 0) kind = 'vanish';
      else if (q.v === 0 && v > 0.25) kind = 'appear';
      else if (v > 0.25 && q.v > 0.25 && p.distanceTo(q.p) > 2.5) kind = 'jump';
      if (!kind) return;
      const where = kind === 'appear' ? p : q.p;
      // Things that sink below ground (burrows, graves, water) are hidden by it.
      if (where.y < seenBelow && !o.isSprite) return;
      if (seen(where) || (kind === 'jump' && seen(p))) note(`${name(o)} ${kind}`, { ...at, at: fmt(where), to: kind === 'jump' ? fmt(p) : undefined });
    });
    for (const [o, q] of P.prev) if (!live.has(o)) { P.prev.delete(o); if (q.v > 0.25 && seen(q.p)) note(name(o) + ' removed', { ...at, at: fmt(q.p) }); }
    P.started = true;
  };
  P.list = () => [...P.reports.entries()].map(([k, r]) => `${k} x${r.n} ${JSON.stringify(r.ex)}`);
};
