import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://localhost:4173/'); await p.waitForTimeout(800);
await p.evaluate(() => { const g = window.__game; g.dynamicRes = () => {}; g.resScale = 1; window.__seed = 4242; g.run.pool = ['lobby']; g.startRun(); });
await p.waitForFunction(() => window.__game.mode === 'play', null, { timeout: 20000 }); await p.waitForTimeout(2500);
// find the longest straight view: test 8 yaws, choose the one with most open cells ahead
await p.evaluate(() => { const g = window.__game; const L = g.level.layout; const C = 1.25; let best = 0, by = 0;
  for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8; let d = 0; for (; d < 40; d += 0.5) { const x = g.player.pos.x - Math.sin(y) * d, z = g.player.pos.z - Math.cos(y) * d; if (L.cells[Math.floor(z / C) * L.w + Math.floor(x / C)] === 0) break; } if (d > best) { best = d; by = y; } }
  g.player.yaw = by; g.player.pitch = 0.05; });
await p.waitForFunction(() => window.__game.fade < 0.02, null, { timeout: 90000 }); await p.waitForTimeout(500);
await p.screenshot({ path: '/home/user/shots/A.png', timeout: 120000 });
await p.waitForTimeout(800);
await b.close();
