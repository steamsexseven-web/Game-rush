// Deterministic simulation harness: steps the game logic without rendering (headless GPU is too slow for real-time).
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 320, height: 180 } }); const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + e.stack?.split('\n')[1])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
await page.addInitScript(() => localStorage.setItem('if_settings', JSON.stringify({ quality: 'low' })));
await page.goto('http://localhost:4173/'); await page.waitForSelector('#mNew', { timeout: 40000 });
await page.evaluate(() => { const g = window.__game; g.input.lock = () => {}; g.ui.mountGame(); g.newGame(); g.renderer.setAnimationLoop?.(null); g.state = 'sim';
  window.step = (sec) => { g.state = 'play'; const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) g.updatePlay(0.05); g.state = 'sim'; }; });
import fs from 'fs'; const code = fs.readFileSync(process.argv[2], 'utf8');
const R = await page.evaluate(code);
console.log(JSON.stringify(R, null, 1)); console.log(errors.slice(0, 8).join('\n')); await b.close();
