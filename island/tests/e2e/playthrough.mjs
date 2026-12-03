// Real-browser smoke + gameplay scenario test (headless Chromium, SwiftShader WebGL).
import { chromium } from 'playwright';
const URL = process.env.URL || 'http://localhost:4173/'; const OUT = process.env.OUT || 'shots'; const PHASE = process.env.PHASE || 'A';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 800, height: 450 } }); const errors = [];
await page.addInitScript((q) => { if (!localStorage.getItem('if_settings')) localStorage.setItem('if_settings', JSON.stringify({ quality: q })); }, process.env.Q || 'medium');
page.on('crash', () => console.log('PAGE CRASH'));
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const t0 = Date.now(); await page.goto(URL); await page.waitForSelector('#mNew', { timeout: 120000 }); console.log('world+menu ready in', Date.now() - t0, 'ms');
await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/01_menu.png` });
await page.evaluate(() => { window.__game.input.lock = () => {}; document.getElementById('mNew').click(); }); console.log('clicked new'); await page.waitForTimeout(2500);
const ev = (f, ...a) => page.evaluate(f, ...a);
const report = {};
if (PHASE === 'A') {
await page.screenshot({ path: `${OUT}/02_start.png` });
// scenario 1: gather -> craft -> build -> save -> reload -> continue
report.state = await ev(() => window.__game.state);
report.quest0 = await ev(() => window.__game.quest.title);
await ev(() => { const g = window.__game; g.input.locked = false; const kit = g.landmarks.loot.find((l) => l.id === 'start_kit'); g.player.pos.set(kit.x - 1.6, g.hf.at(kit.x - 1.6, kit.z), kit.z); g.player.yaw = -Math.PI / 2; g.player.pitch = 0; });
await page.waitForTimeout(300); report.prompt = await ev(() => { const t = window.__game.interactTarget(); return t && t.label; });
await page.keyboard.press('KeyE'); await page.waitForTimeout(300); report.afterKit = await ev(() => window.__game.questIdx);
// chop the nearest palm/jungle tree by aiming at it and holding attack with hands
console.log('kit', JSON.stringify(report)); report.chop = await ev(async () => { const g = window.__game; const n = g.veg.nearest(g.player.pos.x, g.player.pos.z, 80, (n) => n.type === 'palm');
  g.player.pos.set(n.x + 1.8, g.hf.at(n.x + 1.8, n.z), n.z); g.player.yaw = Math.PI / 2; g.player.pitch = -0.1; const before = g.inv.count('wood'); g.input.mouseDown = true;
  await new Promise((r) => setTimeout(r, 7000)); g.input.mouseDown = false; return { before, after: g.inv.count('wood'), alive: n.alive }; });
await page.screenshot({ path: `${OUT}/03_chop.png` });
console.log('chop', JSON.stringify(report.chop)); report.craft = await ev(async () => { const g = window.__game; g.give({ wood: 40, flint: 6, fiber: 20, stone: 30, leaves: 20, bamboo: 10 }); const e = g.craft('r_axe'); await new Promise((r) => setTimeout(r, 2600)); return { err: e, axe: g.inv.count('stone_axe') }; });
report.build = await ev(async () => { const g = window.__game; const p = g.player; p.pos.set(-20, g.hf.at(-20, 470), 470); p.yaw = 0; p.pitch = -0.4; await new Promise((r) => setTimeout(r, 300));
  g.startBuild('banner'); await new Promise((r) => setTimeout(r, 300)); const why1 = g.structures.updateGhost(g.camera, p.pos, true, true); g.input.press('Mouse0'); await new Promise((r) => setTimeout(r, 400));
  const placed = g.structures.list.length; g.exitBuild(); await new Promise((r) => setTimeout(r, 4000));
  const ok = []; for (let i = 0; i < 4; i++) { const s = g.structures.place('wall_wood', -27 + i * 2, g.hf.at(-27 + i * 2, 460), 460, 0, 1); ok.push(!!s); }
  g.structures.place('campfire', -20, g.hf.at(-20, 466), 466, 0, 1); g.structures.place('turret', -16, g.hf.at(-16, 462), 462, 0, 1).ammo.add('arrow', 20);
  return { why1, placed, level: g.structures.level(), banner: !!g.structures.banner, terr: g.structures.territory() }; });
await page.waitForTimeout(800); await ev(() => { const g = window.__game; g.player.pos.set(-20, g.hf.at(-20, 448), 448); g.player.yaw = 0; g.player.pitch = -0.15; });
await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}/04_base.png` });
console.log('build', JSON.stringify(report.build)); report.save = await ev(async () => { const g = window.__game; await g.save(true); return { structs: g.structures.list.length, wood: g.inv.count('wood') }; });
await page.reload(); await page.waitForSelector('#mCont:not([disabled])', { timeout: 120000 }); await page.evaluate(() => { window.__game.input.lock = () => {}; document.getElementById('mCont').click(); }); console.log('clicked continue'); await page.waitForTimeout(2500);
report.loaded = await ev(() => { const g = window.__game; return { state: g.state, structs: g.structures.list.length, wood: g.inv.count('wood'), q: g.questIdx }; });
}
if (PHASE === 'B') {
await ev(() => { const g = window.__game; const st = g.structures; st.place('banner', -20, g.hf.at(-20, 470), 470, 0, 1); for (let i = 0; i < 6; i++) st.place('wall_wood', -27 + i * 2, g.hf.at(-27 + i * 2, 460), 460, 0, 1); st.place('campfire', -20, g.hf.at(-20, 466), 466, 0, 1); st.place('turret', -16, g.hf.at(-16, 462), 462, 0, 1).ammo.add('arrow', 20); g.player.pos.set(-20, g.hf.at(-20, 468), 468); });
// scenario 2: safe period ends -> raid -> defenses -> repair
console.log('loaded', JSON.stringify(report.loaded)); report.raid = await ev(async () => { const g = window.__game; g.director.elapsed = 600 + 1; g.director.phase = 'open'; g.director.nextRaid = g.director.elapsed; g.director.update(0.1, g.structures.level());
  const plan = !!g.director.raid; g.director.raid.at = g.director.elapsed + 2; g.director.raid.warned = true; await new Promise((r) => setTimeout(r, 3500));
  const n = g.raiders.list.length; g.player.hp = 100000; await new Promise((r) => setTimeout(r, 22000));
  return { plan, spawned: n, active: g.raiders.raidActive, alive: g.raiders.list.filter((r) => r.state !== 'dead').length, kills: g.raiders.raidKills, states: g.raiders.list.map((r) => r.state).join(','), turretAmmo: g.structures.list.find((s) => s.def.id === 'turret')?.ammo?.count('arrow'), damaged: g.structures.list.filter((s) => s.hp < s.maxHp).length }; });
await page.screenshot({ path: `${OUT}/05_raid.png` });
}
if (PHASE === 'C') {
console.log('raid', JSON.stringify(report.raid));
// visual tour
const spots = [['06_jungle', 60, 60, 0.6, 0.02, 0.45], ['07_beach', 40, 470, 2.5, 0.0, 0.42], ['08_falls', 330, -100, -2.6, 0.08, 0.4], ['09_ruins', -330, 20, 1.6, 0.0, 0.62], ['10_village', 290, 360, -1.0, -0.05, 0.5], ['11_camp_night', -330, -290, 1.0, 0, 0.92], ['12_cliffs', 0, -230, 0.3, 0.15, 0.55]];
for (const [name, x, z, yaw, pitch, t] of spots) { await ev(([x, z, yaw, pitch, t]) => { const g = window.__game; g.player.pos.set(x, g.hf.at(x, z) + 0.1, z); g.player.yaw = yaw; g.player.pitch = pitch; g.dayTime = t; g.panel = null; g.ui.show(null); g.weather.set('clear', 999); g.weather.rain = 0; }, [x, z, yaw, pitch, t]); await page.waitForTimeout(1800); await page.screenshot({ path: `${OUT}/${name}.png` }); }
await ev(() => window.__game.openPanel('craft')); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/13_craft.png` });
await ev(() => { window.__game.closePanel(); window.__game.openPanel('build'); }); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/14_build.png` });
await ev(() => { window.__game.closePanel(); window.__game.openPanel('map'); }); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/15_map.png` });
}
report.fps = await ev(() => Math.round(window.__game.fps)); report.errors = errors.slice(0, 15);
console.log(JSON.stringify(report, null, 1)); await b.close();
