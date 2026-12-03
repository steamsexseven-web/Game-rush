import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:4173/'); await p.waitForTimeout(800);
await p.evaluate(() => { const g = window.__game; g.dynamicRes = () => {}; g.resScale = 1; window.__seed = 4242; g.run.pool = ['lobby']; g.startRun(); });
await p.waitForFunction(() => window.__game.mode === 'play', null, { timeout: 30000 });
await p.evaluate(() => { const g = window.__game; const L = g.level.layout; const C = 1.25; let best = 0, by = 0;
  for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8; let d = 0; for (; d < 40; d += 0.5) { const x = g.player.pos.x - Math.sin(y) * d, z = g.player.pos.z - Math.cos(y) * d; if (L.cells[Math.floor(z / C) * L.w + Math.floor(x / C)] === 0) break; } if (d > best) { best = d; by = y; } }
  g.player.yaw = by; g.player.pitch = 0.05; g.fade = 0; });
await p.waitForTimeout(1500);
console.log(await p.evaluate(() => JSON.stringify({ fade: window.__game.fade, post: !!window.__game.post })));
await p.screenshot({ path: '/home/user/shots/P.png', timeout: 120000 });
console.log('errors', errs.slice(0, 5));
await b.close();
