// DOM interface: loading, main menu, HUD (vitals, hotbar, minimap, compass, quests, timers), and all panels.
import { Game } from '../core/Game';
import { ITEMS, RECIPES, STRUCTURES, TECH, OUTPOST_LEVELS, SPECIALIZATIONS, SpecId, StructCat, Cost } from '../config/balance';
import { recipeStatus } from '../economy/Crafting';
import { MAIN, SIDE, JOURNAL } from '../quests/Quests';
import { LANDMARKS, HALF, WORLD_SIZE, HeightField, zoneAt, Zone } from '../world/IslandData';
import { hasSave } from '../save/Save';
import { audio } from '../audio/Audio';
import { WEATHER_NAMES } from '../world/Weather';
import { TURRET } from '../defense/Defense';

const h = (s: string) => { const d = document.createElement('div'); d.innerHTML = s.trim(); return d.firstElementChild as HTMLElement; };
const costHtml = (c: Cost, have: (k: string) => number) => Object.entries(c).map(([k, v]) => `<span class="cost ${have(k) >= v ? 'ok' : 'no'}">${ITEMS[k]?.icon ?? ''} ${v}</span>`).join(' ');
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class UI {
  root: HTMLElement; hud!: HTMLElement; panelEl!: HTMLElement; toasts!: HTMLElement; mini!: HTMLCanvasElement; mapImg!: HTMLCanvasElement; touchAttack = false; touchPlace = false;
  private craftCat = 'tools'; private buildCat: StructCat = 'living'; private swapFrom: number | null = null; private zoneT = 0; private hudT = 0;
  constructor(private g: Game, root: HTMLElement) { this.root = root; g.ui = this; }
  loading() { this.root.innerHTML = `<div class="screen loading"><div class="logo">ISLAND<b>FRONTIER</b></div><div class="bar"><i id="lb"></i></div><div id="ll">Загрузка…</div></div>`; }
  progress(p: number, l: string) { const b = document.getElementById('lb'); if (b) b.style.width = p * 100 + '%'; const t = document.getElementById('ll'); if (t) t.textContent = l; }
  async menu() {
    const cont = await hasSave('slot1');
    this.root.innerHTML = `<div class="screen menu"><div class="logo big">ISLAND<b>FRONTIER</b><small>выживи · построй · защити</small></div>
      <nav><button id="mNew">NEW GAME</button><button id="mCont" ${cont ? '' : 'disabled'}>CONTINUE</button><button id="mSet">SETTINGS</button><button id="mCred">CREDITS</button><button id="mExit">EXIT</button></nav>
      <div class="hint">WASD — движение · Shift — бег · E — действие · B — стройка · C — крафт · Tab — инвентарь · M — карта</div></div>`;
    const go = (f: () => void) => () => { audio.init(); audio.play('click'); f(); };
    document.getElementById('mNew')!.onclick = go(() => { this.mountGame(); this.g.newGame(); });
    document.getElementById('mCont')!.onclick = go(async () => { this.mountGame(); if (!(await this.g.continueGame())) { this.toast('Сохранение не найдено', 'bad'); } });
    document.getElementById('mSet')!.onclick = go(() => this.overlay(this.settingsHtml(), () => this.bindSettings()));
    document.getElementById('mCred')!.onclick = go(() => this.overlay(`<h2>CREDITS</h2><p>ISLAND FRONTIER — 3D survival / base defense.</p><p>Код, процедурные модели, текстуры, звук и музыка созданы с нуля на Three.js + TypeScript + Web Audio.</p><p>Без сторонних ассетов: всё генерируется в браузере.</p><p>Визуальные ориентиры — референсы заказчика (тропический остров, частоколы, хижины, вышки).</p>`));
    document.getElementById('mExit')!.onclick = go(() => this.overlay(`<h2>Выход</h2><p>Браузерная игра закрывается вместе с вкладкой. Прогресс сохраняется автоматически каждые 2 минуты.</p>`));
  }
  private overlay(html: string, bind?: () => void) { const o = h(`<div class="overlay"><div class="card">${html}<button class="close">Закрыть</button></div></div>`); this.root.appendChild(o); (o.querySelector('.close') as HTMLElement).onclick = () => o.remove(); bind?.(); }
  mountGame() {
    this.root.innerHTML = `<div id="hud">
      <div class="compass"><div id="cmp"></div></div><div id="zone"></div>
      <div id="timer"></div><div id="topinfo"></div>
      <div class="vitals"><div class="vb hp"><i></i><span>♥</span></div><div class="vb st"><i></i><span>⚡</span></div><div class="vb hu"><i></i><span>🍖</span></div><div class="vb th"><i></i><span>💧</span></div></div>
      <div id="hot"></div><div id="cross">+</div><div id="hitm">✕</div><div id="bars"></div><div id="ring"></div><div id="prompt"></div><div id="buildhint"></div><div id="craftbar"><i></i></div>
      <canvas id="mini" width="180" height="180"></canvas><div id="quest"></div><div id="vign"></div><div id="hurt"></div><div id="fps"></div>
      <div id="touch"></div></div><div id="panel"></div><div id="toasts"></div>`;
    this.hud = document.getElementById('hud')!; this.panelEl = document.getElementById('panel')!; this.toasts = document.getElementById('toasts')!; this.mini = document.getElementById('mini') as HTMLCanvasElement;
    this.buildMapImage(); if (this.g.input.touch) this.mountTouch();
  }
  private buildMapImage() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; const img = x.createImageData(256, 256); const hf = this.g.hf;
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const wx = -HALF + (i + 0.5) * WORLD_SIZE / 256, wz = -HALF + (j + 0.5) * WORLD_SIZE / 256; const hh = hf.at(wx, wz); let col: number[];
      if (hh < -0.4) { const d = Math.min(1, -hh / 15); col = [40 + 30 * (1 - d), 140 + 60 * (1 - d), 170 + 30 * (1 - d)]; } else if (hh < 2.6) col = [222, 204, 150];
      else { const z = zoneAt(wx, wz, hh); col = z === Zone.Cliffs ? [130, 125, 110] : z === Zone.Plains ? [135, 170, 80] : z === Zone.Danger ? [140, 90, 60] : z === Zone.River ? [70, 120, 60] : [60, 110, 45]; const s = Math.min(1, hf.slope(wx, wz)); col = col.map((v) => v * (1 - s * 0.3) + (hh > 50 ? 30 : 0)); }
      const k = (j * 256 + i) * 4; img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255; }
    x.putImageData(img, 0, 0); this.mapImg = c;
  }
  // ---------------- toasts ----------------
  toast(text: string, kind = 'info') { if (!this.toasts) return; const t = h(`<div class="toast ${kind}">${text}</div>`); this.toasts.appendChild(t); setTimeout(() => t.classList.add('out'), 4200); setTimeout(() => t.remove(), 5000); while (this.toasts.children.length > 5) this.toasts.firstElementChild!.remove(); }
  gain(id: string, n: number) { this.toast(`+${n} ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`, 'gain'); }
  zone(name: string) { const z = document.getElementById('zone'); if (z) { z.textContent = name; z.classList.add('show'); this.zoneT = 3; } }
  buildHint(def: any, why: string) { const b = document.getElementById('buildhint'); if (b) b.innerHTML = `<b>${def.name}</b> ${costHtml(def.cost, (k) => this.g.inv.count(k) + (this.g.baseStorage()?.count(k) ?? 0))}<br><span class="${why ? 'bad' : 'good'}">${why || 'ЛКМ — построить · R — поворот · G — привязка'}</span>`; }
  // ---------------- per-frame HUD ----------------
  frame(dt: number) {
    const g = this.g; if (g.state !== 'play' && g.state !== 'pause' && g.state !== 'dead') return; if (!this.hud) return;
    this.zoneT -= dt; if (this.zoneT < 0) document.getElementById('zone')?.classList.remove('show');
    const p = g.player; const set = (sel: string, v: number) => { const e = this.hud.querySelector(sel + ' i') as HTMLElement; if (e) e.style.width = Math.max(0, v) + '%'; };
    set('.hp', p.hp); set('.st', p.stamina); set('.hu', p.hunger); set('.th', p.thirst);
    (document.getElementById('hurt') as HTMLElement).style.opacity = String(g.hurtFlash * 0.7 + (p.hp < 30 ? 0.25 + Math.sin(g.time * 4) * 0.1 : 0));
    (document.getElementById('vign') as HTMLElement).style.opacity = String(0.25 + g.night * 0.35);
    const bh = document.getElementById('buildhint')!; bh.style.display = g.buildMode ? 'block' : 'none';
    const pr = document.getElementById('prompt')!; const t = !g.buildMode && !g.panel ? g.interactTarget() : null; pr.textContent = t ? `[E] ${t.label}` : ''; pr.style.display = t ? 'block' : 'none';
    const cb = document.getElementById('craftbar')!; cb.style.display = g.craftJob ? 'block' : 'none'; if (g.craftJob) (cb.firstElementChild as HTMLElement).style.width = (1 - g.craftJob.left / g.craftJob.total) * 100 + '%';
    // hit marker, enemy health bars, threat arrows, hurt direction
    (document.getElementById('hitm') as HTMLElement).style.opacity = String(g.hitMark);
    this.drawBars(); this.drawRing();
    // compass
    const deg = ((-p.yaw * 180) / Math.PI + 3600) % 360; (document.getElementById('cmp') as HTMLElement).style.backgroundPositionX = -deg * 2 + 'px';
    this.hudT -= dt; if (this.hudT > 0) { this.drawMini(); return; } this.hudT = 0.25;
    // hotbar
    const hot = document.getElementById('hot')!; hot.innerHTML = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const s = g.inv.slots[i]; const it = s ? ITEMS[s.id] : null; const dur = s?.dur !== undefined && it ? (s.dur / (it.tool?.dur || it.ranged?.dur || 1)) * 100 : -1;
      return `<div class="hs ${i === g.hotSel ? 'sel' : ''}" data-i="${i}"><em>${i + 1}</em>${it ? `<span>${it.icon}</span><b>${s!.n > 1 ? s!.n : ''}</b>${dur >= 0 ? `<u style="width:${dur}%"></u>` : ''}` : ''}</div>`; }).join('');
    hot.querySelectorAll('.hs').forEach((e) => ((e as HTMLElement).onclick = () => { g.hotSel = +(e as HTMLElement).dataset.i!; }));
    const eq = g.equipped(); const am = ITEMS[eq]?.ranged ? ` · ${ITEMS[ITEMS[eq].ranged!.ammo].icon} ${g.inv.count(ITEMS[eq].ranged!.ammo)}` : '';
    // timers & info
    const tm = document.getElementById('timer')!; const d = g.director;
    if (d.phase !== 'open') tm.innerHTML = `<span class="safe">БЕЗОПАСНЫЙ ПЕРИОД ${fmt(d.safeLeft)}</span>`;
    else if (g.raiders.raidActive) tm.innerHTML = `<span class="raid">РЕЙД · врагов: ${g.raiders.list.filter((r) => r.raid && r.state !== 'dead').length}</span>`;
    else if (d.raid) tm.innerHTML = `<span class="${d.raid.warned ? 'raid' : 'warn'}">Рейд через ${fmt(Math.max(0, d.raid.at - d.elapsed))}</span>`; else tm.innerHTML = '';
    const lvl = g.structures.level(); const pw = (g as any).powerInfo ?? { supply: 0, demand: 0 }; const hrs = (g.dayTime * 24 + 0) % 24;
    document.getElementById('topinfo')!.innerHTML = `День ${g.day} · ${String(Math.floor(hrs)).padStart(2, '0')}:${String(Math.floor((hrs % 1) * 60)).padStart(2, '0')} · ${WEATHER_NAMES[g.weather.kind]}${g.structures.banner ? ` · <b>${OUTPOST_LEVELS[lvl - 1].name}</b>` : ''}${pw.supply || pw.demand ? ` · ⚡ ${pw.supply}/${pw.demand}` : ''}<br><small>${ITEMS[eq]?.name ?? ''}${am} · груз ${g.inv.weight().toFixed(0)}/${g.inv.maxWeight}</small>`;
    const q = g.quest; document.getElementById('quest')!.innerHTML = q ? `<b>${q.title}</b><p>${q.text}</p>` : '<b>Все основные задания выполнены</b>';
    const f = document.getElementById('fps')!; f.style.display = g.settings.showFps ? 'block' : 'none'; f.textContent = Math.round(g.fps) + ' FPS';
    this.drawMini();
  }
  private barEls: HTMLElement[] = [];
  private drawBars() {
    const g = this.g, cam = g.camera, wrap = document.getElementById('bars')!; const list: { p: any; hp: number; max: number; name: string; hostile: boolean }[] = [];
    for (const r of g.raiders.list) if (r.state !== 'dead' && (r.hp < r.def.hp || r.def.id === 'chief')) list.push({ p: r.pos, hp: r.hp, max: r.def.hp, name: r.def.name, hostile: true });
    for (const c of g.eco.list) if (c.state !== 'dead' && c.hp < c.def.hp) list.push({ p: c.pos, hp: c.hp, max: c.def.hp, name: c.def.name, hostile: c.def.hostile });
    let n = 0; const v = new (cam.position.constructor as any)();
    for (const e of list) { const d = e.p.distanceTo(g.player.pos); if (d > 40) continue; v.copy(e.p); v.y += 2.2; v.project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      let el = this.barEls[n]; if (!el) { el = h('<div class="ebar"><small></small><i></i></div>'); wrap.appendChild(el); this.barEls.push(el); }
      el.style.display = 'block'; el.style.left = ((v.x + 1) / 2) * innerWidth + 'px'; el.style.top = ((1 - v.y) / 2) * innerHeight + 'px'; el.style.opacity = String(Math.min(1, (40 - d) / 10));
      (el.firstElementChild as HTMLElement).textContent = e.name; (el.lastElementChild as HTMLElement).style.width = Math.max(0, (e.hp / e.max) * 100) + '%'; el.classList.toggle('hostile', e.hostile); n++; }
    for (let i = n; i < this.barEls.length; i++) this.barEls[i].style.display = 'none';
  }
  private drawRing() {
    const g = this.g, ring = document.getElementById('ring')!; const p = g.player.pos; let html = '';
    const threats = [...g.raiders.list.filter((r) => r.state !== 'dead' && (r.state === 'chase' || r.state === 'attack' || r.raid)).map((r) => r.pos), ...g.eco.list.filter((c) => c.def.hostile && c.state !== 'dead' && (c.state === 'chase' || c.state === 'stalk')).map((c) => c.pos)];
    for (const t of threats) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d > 60) continue; const a = Math.atan2(t.x - p.x, t.z - p.z) - g.player.yaw + Math.PI; html += `<b style="transform:rotate(${(-a * 180) / Math.PI}deg);opacity:${Math.min(1, (60 - d) / 25)}"></b>`; }
    if (g.hurtFlash > 0.05) html += `<i style="transform:rotate(${(-(g.player.hurtDir + Math.PI) * 180) / Math.PI}deg);opacity:${g.hurtFlash}"></i>`;
    ring.innerHTML = html;
  }
  private drawMini() {
    const g = this.g, c = this.mini.getContext('2d')!; const p = g.player.pos; const S = 180, scale = 256 / WORLD_SIZE, view = 160; // metres radius
    c.save(); c.clearRect(0, 0, S, S); c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, 7); c.clip(); c.fillStyle = '#1e5a6a'; c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2); c.rotate(g.player.yaw); const k = S / (view * 2); c.scale(k, k); c.translate(-p.x, -p.z);
    c.drawImage(this.mapImg, -HALF, -HALF, WORLD_SIZE, WORLD_SIZE);
    const t = g.structures.territory(); if (t) { c.strokeStyle = '#ffd36a'; c.lineWidth = 2 / k; c.beginPath(); c.arc(t.x, t.z, t.r, 0, 7); c.stroke(); }
    for (const s of g.structures.list) { c.fillStyle = s.def.cat === 'defense' ? '#e8c070' : '#f4e2b0'; c.fillRect(s.x - 1, s.z - 1, 2, 2); }
    for (const r of g.raiders.list) if (r.state !== 'dead' && (r.pos.distanceTo(p) < 40 || r.raid)) { c.fillStyle = '#ff3b30'; c.beginPath(); c.arc(r.pos.x, r.pos.z, 2.5 / k * 0.8, 0, 7); c.fill(); }
    for (const a of g.eco.list) if (a.def.hostile && a.state !== 'dead' && a.pos.distanceTo(p) < 30) { c.fillStyle = '#ff9f0a'; c.beginPath(); c.arc(a.pos.x, a.pos.z, 2 / k * 0.8, 0, 7); c.fill(); }
    for (const lm of LANDMARKS) if (this.revealed(lm.x, lm.z) || g.visited.has(lm.id)) { c.fillStyle = g.visited.has(lm.id) ? '#9be7ff' : '#ffffff'; c.beginPath(); c.arc(lm.x, lm.z, 3 / k, 0, 7); c.fill(); }
    const q = g.quest?.marker; if (q) { c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(q[0], q[1], 4 / k, 0, 7); c.fill(); }
    c.restore(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(S / 2, S / 2 - 7); c.lineTo(S / 2 - 5, S / 2 + 5); c.lineTo(S / 2 + 5, S / 2 + 5); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 2, 0, 7); c.stroke();
  }
  private revealed(x: number, z: number) { const R = 64, cs = WORLD_SIZE / R; const i = Math.floor((x + HALF) / cs), j = Math.floor((z + HALF) / cs); return i >= 0 && j >= 0 && i < R && j < R && this.g.reveal[j * R + i] === 1; }
  // ---------------- panels ----------------
  show(name: string | null, data?: any) {
    if (!this.panelEl) return; const g = this.g; this.swapFrom = null;
    if (!name) { this.panelEl.innerHTML = ''; this.panelEl.className = ''; return; }
    this.panelEl.className = 'open ' + name; const close = () => (g.state === 'pause' ? g.resume() : g.closePanel());
    const wrap = (title: string, body: string, tabs = '') => `<div class="pcard"><header><h2>${title}</h2>${tabs}<button class="x">✕</button></header><div class="pbody">${body}</div></div>`;
    const render = () => {
      let html = '';
      switch (name) {
        case 'inventory': html = wrap('Инвентарь', this.invHtml()); break;
        case 'craft': html = wrap('Крафт', this.craftHtml(), this.tabs(['tools', 'weapons', 'ammo', 'gear', 'food', 'materials'], this.craftCat, { tools: 'Инструменты', weapons: 'Оружие', ammo: 'Боеприпасы', gear: 'Снаряжение', food: 'Еда и лечение', materials: 'Материалы' })); break;
        case 'build': html = wrap('Строительство', this.buildHtml(), this.tabs(['living', 'defense', 'production', 'infra'], this.buildCat, { living: 'Жилые', defense: 'Оборона', production: 'Производство', infra: 'Инфраструктура' })); break;
        case 'map': html = wrap('Карта острова', `<canvas id="bigmap" width="720" height="720"></canvas><div class="legend">◆ места · ● цель задания · жёлтый круг — территория аванпоста · серое — не исследовано</div>`); break;
        case 'journal': html = wrap('Дневник исследователя', this.journalHtml()); break;
        case 'tech': html = wrap('Технологии', this.techHtml()); break;
        case 'quests': html = wrap('Задания', this.questsHtml()); break;
        case 'structure': html = wrap(data.def.name, this.structHtml(data)); break;
        case 'pause': html = wrap('Пауза', `<div class="menu-list"><button data-a="resume">Продолжить</button><button data-a="save">Сохранить</button><button data-a="settings">Настройки</button><button data-a="quit">В главное меню</button></div>`); break;
        case 'settings': html = wrap('Настройки', this.settingsHtml()); break;
        case 'report': { const r = g.director.lastReport ?? {}; html = wrap(r.survived ? 'Рейд отражён' : 'Аванпост разграблен', `<p>Нападавших: ${r.size ?? '?'} · Уничтожено построек: ${r.destroyed ?? 0}</p><p>Украдено: ${Object.entries(r.stolen ?? {}).map(([k, v]) => `${ITEMS[k]?.icon} ${v}`).join(' ') || 'ничего'}</p><p>Повреждённые постройки можно починить молотом (E по постройке). Следующий рейд будет сильнее.</p>`); break; }
        case 'dead': html = `<div class="pcard dead"><h1>ВЫ ПОГИБЛИ</h1><p>Часть ресурсов осталась на месте гибели: ${Object.entries(data ?? {}).map(([k, v]) => `${ITEMS[k]?.icon} ${v}`).join(' ') || '—'}</p><button data-a="respawn">Очнуться ${g.spawnPoint.distanceTo(g.player.pos) > 1 ? 'у точки возрождения' : ''}</button></div>`; break;
      }
      this.panelEl.innerHTML = html; (this.panelEl.querySelector('.x') as HTMLElement | null)?.addEventListener('click', close);
      this.panelEl.querySelectorAll('[data-tab]').forEach((e) => ((e as HTMLElement).onclick = () => { const v = (e as HTMLElement).dataset.tab!; if (name === 'craft') this.craftCat = v; else this.buildCat = v as StructCat; render(); }));
      this.panelEl.querySelectorAll('[data-a]').forEach((e) => ((e as HTMLElement).onclick = () => { audio.play('click'); this.action((e as HTMLElement).dataset.a!, (e as HTMLElement).dataset.v, data, render); }));
      if (name === 'map') this.drawBigMap(); if (name === 'settings') this.bindSettings();
    };
    render();
  }
  private tabs(keys: string[], cur: string, names: Record<string, string>) { return `<div class="tabs">${keys.map((k) => `<button data-tab="${k}" class="${k === cur ? 'on' : ''}">${names[k]}</button>`).join('')}</div>`; }
  private action(a: string, v: string | undefined, data: any, render: () => void) {
    const g = this.g; const err = (e: string | null) => { if (e) this.toast(e, 'bad'); render(); };
    switch (a) {
      case 'resume': g.resume(); break; case 'save': g.save(true); break; case 'settings': this.show('settings'); break;
      case 'quit': g.save(); g.state = 'menu'; this.menu(); break; case 'respawn': g.respawn(); break;
      case 'slot': { const i = +v!; if (this.swapFrom === null) { this.swapFrom = i; this.panelEl.querySelectorAll('.slot')[i]?.classList.add('pick'); return; } const s = g.inv.slots; [s[this.swapFrom], s[i]] = [s[i], s[this.swapFrom]]; this.swapFrom = null; render(); break; }
      case 'use': { const i = +v!; const s = g.inv.slots[i]; if (!s) return; const it = ITEMS[s.id];
        if (it.kind === 'food') { g.inv.remove(s.id, 1); g.player.eat(it.food!); audio.play('eat'); }
        else if (it.kind === 'gear') { const slot = it.gear!.slots ? 'bag' : it.gear!.armor ? 'armor' : 'feet'; const old = g.gear[slot]; g.inv.remove(s.id, 1); g.gear[slot] = s.id; if (old) g.inv.add(old, 1); g.applyModifiers(); this.toast('Надето: ' + it.name, 'good'); }
        else { g.hotSel = Math.min(i, 7); if (i > 7) { const sl = g.inv.slots; [sl[g.hotSel], sl[i]] = [sl[i], sl[g.hotSel]]; } }
        render(); break; }
      case 'unequip': { const id = g.gear[v!]; if (id && g.inv.add(id, 1) === 0) { g.gear[v!] = null; g.applyModifiers(); } render(); break; }
      case 'drop': { const i = +v!; const s = g.inv.slots[i]; if (s) { g.drop({ [s.id]: s.n }, g.player.pos.clone().setY(g.player.pos.y + 0.3).addScaledVector(g.player.forward(), -2.5)); g.inv.slots[i] = null; } render(); break; }
      case 'craft': err(g.craft(v!)); break;
      case 'build': g.startBuild(v!); break;
      case 'tech': err(g.unlockTech(v!)); break;
      case 'repair': { const s = data; if (!g.inv.count('hammer')) return err('Нужен строительный молот'); const c = g.structures.repairCost(s); if (!g.inv.pay(c, g.baseStorage())) return err('Не хватает ресурсов'); s.hp = s.maxHp; s.fire = 0; if (s.uses !== undefined && ['spike_trap', 'fire_trap', 'snare', 'stakes'].includes(s.def.id)) { s.uses = s.def.id === 'spike_trap' ? 3 : s.def.id === 'fire_trap' ? 5 : s.def.id === 'snare' ? 2 : 12; s.obj.visible = true; } audio.play('build', s.obj.position); render(); break; }
      case 'upgrade': { const s = data; const to = STRUCTURES[s.def.upgradeTo]; if (!g.inv.count('hammer')) return err('Нужен строительный молот'); if (to.tech && !g.tech.has(to.tech)) return err('Нужна технология'); if (!g.inv.pay(to.cost, g.baseStorage())) return err('Не хватает ресурсов');
        const n = g.structures.upgrade(s); audio.play('build', n.obj.position); g.closePanel(); setTimeout(() => g.applyModifiers(), 7000); break; }
      case 'demolish': { const s = data; if (s.def.id === 'banner' && g.structures.list.length > 1) return err('Сначала разберите остальные постройки'); g.give(g.structures.refund(s)); s.storage?.slots.forEach((sl: any) => sl && g.give({ [sl.id]: sl.n })); g.structures.remove(s); g.closePanel(); g.applyModifiers(); break; }
      case 'take': { const inv = data.storage ?? data.station?.output; inv.moveSlot(+v!, g.inv); render(); break; }
      case 'put': { const inv = data.storage; g.inv.moveSlot(+v!, inv); render(); break; }
      case 'takeall': { const inv = data.station.output; for (let i = 0; i < inv.slots.length; i++) inv.moveSlot(i, g.inv); render(); break; }
      case 'fuel': { if (!g.inv.remove(v!, 5)) return err('Нужно 5 ' + ITEMS[v!].name); if (data.station) data.station.fuel += v === 'charcoal' ? 60 : 25; else data.grow = (data.grow ?? 0) + (v === 'charcoal' ? 300 : 150); render(); break; }
      case 'ammo': { const n = Math.min(10, g.inv.count(v!)); if (!n) return err('Нет: ' + ITEMS[v!].name); g.inv.remove(v!, n); data.ammo.add(v!, n); render(); break; }
      case 'sleep': { const e = g.sleep(); if (e) err(e); else { g.closePanel(); this.toast('Вы проспали до утра', 'good'); } break; }
      case 'spawn': g.spawnPoint.set(data.x, data.y + 0.5, data.z); this.toast('Точка возрождения сохранена', 'good'); break;
      case 'spec': g.spec = v as SpecId; g.applyModifiers(); this.toast('Специализация: ' + SPECIALIZATIONS[v as SpecId].name, 'good'); render(); break;
      case 'trophy': { if (!g.inv.remove(v!, 1)) return err('Нет трофея'); if (data.trophy) g.inv.add(data.trophy, 1); data.trophy = v; g.applyModifiers(); render(); break; }
      case 'harvest': { if ((data.grow ?? 0) < 1) return err('Ещё не готово'); data.grow = 0; g.give(data.def.id === 'planter' ? { berries: 4, fiber: 3 } : { water_flask: 1 }); audio.play('pickup'); render(); break; }
      case 'drinkc': { if ((data.grow ?? 0) < 0.3) return err('Мало воды'); data.grow -= 0.3; g.player.thirst = Math.min(100, g.player.thirst + 35); audio.play('drink'); render(); break; }
    }
  }
  private slotHtml(s: any, i: number, act = 'slot') { const it = s ? ITEMS[s.id] : null; return `<div class="slot ${i < 8 && act === 'slot' ? 'hb' : ''}" data-a="${act}" data-v="${i}" title="${it ? it.name + (it.desc ? ' — ' + it.desc : '') : ''}">${it ? `<span>${it.icon}</span><b>${s.n > 1 ? s.n : ''}</b><small>${it.name}</small>` : ''}</div>`; }
  private invHtml() {
    const g = this.g; const gear = (['bag', 'armor', 'feet'] as const).map((k) => `<div class="gear"><small>${{ bag: 'Сумка', armor: 'Броня', feet: 'Обувь' }[k]}</small>${g.gear[k] ? `<button data-a="unequip" data-v="${k}">${ITEMS[g.gear[k]!].icon} ${ITEMS[g.gear[k]!].name}</button>` : '<i>—</i>'}</div>`).join('');
    return `<div class="invtop">${gear}<div class="w">Вес: ${g.inv.weight().toFixed(1)} / ${g.inv.maxWeight}</div></div>
      <p class="sub">Клик по двум ячейкам — поменять местами (первые 8 — панель быстрого доступа). Кнопки ниже — использовать/надеть или выбросить.</p>
      <div class="grid">${g.inv.slots.map((s, i) => this.slotHtml(s, i)).join('')}</div>
      <div class="grid small">${g.inv.slots.map((s, i) => s ? `<div class="row"><button data-a="use" data-v="${i}">${ITEMS[s.id].kind === 'food' ? 'Съесть' : ITEMS[s.id].kind === 'gear' ? 'Надеть' : 'В руки'} ${ITEMS[s.id].icon}</button><button class="ghost" data-a="drop" data-v="${i}">✕</button></div>` : '').join('')}</div>`;
  }
  private craftHtml() {
    const g = this.g; const near = g.nearStations(); const have = (k: string) => g.inv.count(k) + (g.baseStorage()?.count(k) ?? 0);
    const list = RECIPES.filter((r) => r.cat === this.craftCat).map((r) => { const st = recipeStatus(r, g.tech, near); const it = ITEMS[r.out]; const afford = Object.entries(r.cost).every(([k, v]) => have(k) >= v);
      const where = r.station === 'hand' ? 'руками' : { workbench: 'верстак', workshop: 'мастерская', smelter: 'печь', campfire: 'костёр/сушилка' }[r.station] + (r.stationLevel && r.stationLevel > 1 ? ' ' + r.stationLevel : '');
      return `<div class="rec ${st}"><div class="ic">${it.icon}</div><div class="info"><b>${it.name}${r.qty > 1 ? ' ×' + r.qty : ''}</b><small>${where} · ${r.time}с${st === 'locked' ? ' · 🔒 ' + TECH.find((t) => t.id === r.tech)?.name : ''}</small><div>${costHtml(r.cost, have)}</div></div>
        <button data-a="craft" data-v="${r.id}" ${st === 'ok' && afford ? '' : 'disabled'}>${st === 'station' ? 'Нет станции' : st === 'locked' ? 'Закрыто' : 'Создать'}</button></div>`; }).join('');
    return `<p class="sub">Станции рядом: ${near.map((n) => n.s.def.name).join(', ') || 'нет'} · Ресурсы считаются из инвентаря и ящиков базы.</p><div class="recs">${list}</div>`;
  }
  private buildHtml() {
    const g = this.g; const have = (k: string) => g.inv.count(k) + (g.baseStorage()?.count(k) ?? 0); const t = g.structures.territory();
    const list = Object.values(STRUCTURES).filter((d) => d.cat === this.buildCat && !['workbench2', 'workshop2', 'wall_rein', 'wall_stone', 'turret2'].includes(d.id) || (d.cat === this.buildCat && ['wall_stone', 'wall_rein'].includes(d.id)))
      .map((d) => { const locked = d.tech && !g.tech.has(d.tech); const afford = Object.entries(d.cost).every(([k, v]) => have(k) >= v);
        return `<div class="rec ${locked ? 'locked' : ''}"><div class="info"><b>${d.name}</b><small>${d.desc}</small><div>${costHtml(d.cost, have)} · ❤ ${d.hp}${locked ? ' · 🔒 ' + TECH.find((x) => x.id === d.tech)?.name : ''}</div></div>
        <button data-a="build" data-v="${d.id}" ${!locked && afford ? '' : 'disabled'}>Строить</button></div>`; }).join('');
    const lvl = g.structures.level(); const next = OUTPOST_LEVELS[lvl];
    return `<p class="sub">${t ? `Аванпост: <b>${OUTPOST_LEVELS[lvl - 1].name}</b> · радиус ${t.r} м${next ? ` · следующий уровень: ${next.req}` : ''}` : 'Сначала поставьте <b>Знамя аванпоста</b> (вкладка «Жилые») — оно задаёт территорию базы.'}</p><div class="recs">${list}</div>`;
  }
  private techHtml() {
    const g = this.g; return `<p class="sub">Записи исследователя: <b>${g.inv.count('notes')}</b> 📜 — находите их в руинах, тайниках, на вышках и за задания.</p><div class="tech">${TECH.map((t) => { const done = g.tech.has(t.id); const ready = t.req.every((r) => g.tech.has(r));
      return `<div class="tn ${done ? 'done' : ready ? 'ready' : 'lock'}"><b>${t.name}</b><small>${t.desc}</small><small>${t.req.length ? 'Требует: ' + t.req.map((r) => TECH.find((x) => x.id === r)!.name).join(', ') : ''}</small>${done ? '<i>Изучено</i>' : `<button data-a="tech" data-v="${t.id}" ${ready && g.inv.count('notes') >= t.cost ? '' : 'disabled'}>Изучить · ${t.cost} 📜</button>`}</div>`; }).join('')}</div>`;
  }
  private journalHtml() {
    const g = this.g; const entries = Object.entries(JOURNAL).map(([k, v]) => g.journal.has(k) ? `<div class="je"><b>${v.title}</b><p>${v.text}</p></div>` : `<div class="je lock"><b>???</b></div>`).join('');
    const places = LANDMARKS.map((l) => g.visited.has(l.id) ? `<div class="je"><b>${l.name}</b><p>${l.hint}</p></div>` : `<div class="je lock"><b>Неизвестное место</b></div>`).join('');
    return `<p class="sub">Записей: ${g.journal.size}</p><h3>Природа и обитатели</h3><div class="jgrid">${entries}</div><h3>Места</h3><div class="jgrid">${places}</div>`;
  }
  private questsHtml() { const g = this.g; return `<h3>Основные</h3>${MAIN.map((q, i) => `<div class="q ${i < g.questIdx ? 'done' : i === g.questIdx ? 'cur' : 'fut'}"><b>${i < g.questIdx ? '✔ ' : ''}${q.title}</b>${i <= g.questIdx ? `<p>${q.text}</p>` : ''}</div>`).join('')}
    <h3>Дополнительные</h3>${SIDE.map((q) => `<div class="q ${g.sideDone.has(q.id) ? 'done' : 'cur'}"><b>${g.sideDone.has(q.id) ? '✔ ' : ''}${q.title}</b><p>${q.text}</p></div>`).join('')}`; }
  private structHtml(s: any) {
    const g = this.g; const pct = Math.round((s.hp / s.maxHp) * 100); let extra = '';
    if (s.built < 1) extra += `<p>Строится: ${Math.round(s.built * 100)}% (оставайтесь рядом)</p>`;
    if (s.def.id === 'banner') { const lvl = g.structures.level(); extra += `<p>Уровень: <b>${OUTPOST_LEVELS[lvl - 1].name}</b> · территория ${OUTPOST_LEVELS[lvl - 1].radius} м</p>${OUTPOST_LEVELS[lvl] ? `<p class="sub">Дальше: ${OUTPOST_LEVELS[lvl].req}</p>` : ''}`;
      extra += lvl >= 2 ? `<h3>Специализация</h3><div class="row">${(Object.keys(SPECIALIZATIONS) as SpecId[]).map((k) => `<button data-a="spec" data-v="${k}" class="${g.spec === k ? 'on' : ''}">${SPECIALIZATIONS[k].name}<small>${SPECIALIZATIONS[k].desc}</small></button>`).join('')}</div>` : '<p class="sub">Специализация откроется на уровне OUTPOST.</p>'; }
    if (s.storage) extra += `<h3>Хранилище</h3><div class="grid">${s.storage.slots.map((x: any, i: number) => this.slotHtml(x, i, 'take')).join('')}</div><h3>Положить из инвентаря</h3><div class="grid">${g.inv.slots.map((x, i) => this.slotHtml(x, i, 'put')).join('')}</div>`;
    if (s.station) { extra += `<p>Очередь: ${s.station.queue.map((j: any) => `${ITEMS[RECIPES.find((r) => r.id === j.recipe)!.out].icon} ${Math.ceil(j.left)}с`).join(' · ') || 'пусто'}${s.station.powered ? ' · ⚡ ускорено' : ''}</p>`;
      if (s.def.id === 'smelter') extra += `<p>Топливо: ${Math.round(s.station.fuel)} <button data-a="fuel" data-v="wood">+5 🪵</button> <button data-a="fuel" data-v="charcoal">+5 ⚫</button></p>`;
      extra += `<h3>Готово</h3><div class="grid">${s.station.output.slots.map((x: any, i: number) => this.slotHtml(x, i, 'take')).join('')}</div><button data-a="takeall">Забрать всё</button><p class="sub">Рецепты станции — в меню крафта (C), пока вы рядом.</p>`; }
    if (s.def.id === 'generator') extra += `<p>Топливо: ${Math.round(s.grow ?? 0)} с <button data-a="fuel" data-v="wood">+5 🪵</button> <button data-a="fuel" data-v="charcoal">+5 ⚫</button></p>`;
    if (s.ammo) { const a = s.def.id === 'catapult' ? 'stone' : TURRET[s.def.id].ammo; extra += `<p>Боезапас: ${ITEMS[a].icon} ${s.ammo.count(a)} <button data-a="ammo" data-v="${a}">Зарядить 10</button>${s.def.id === 'gun_turret' ? (s.powered ? ' · ⚡ есть энергия' : ' · ⚠ нет энергии') : ''}</p>`; }
    if (s.def.id === 'bed') extra += `<button data-a="sleep">Спать до утра</button> <button data-a="spawn">Точка возрождения</button>`;
    if (s.def.id === 'leanto' || s.def.id === 'hut') extra += `<button data-a="spawn">Точка возрождения</button>`;
    if (s.def.id === 'planter' || s.def.id === 'collector') extra += `<p>Готовность: ${Math.round((s.grow ?? 0) * 100)}%</p><button data-a="harvest">Собрать</button>${s.def.id === 'collector' ? ' <button data-a="drinkc">Попить</button>' : ''}`;
    if (s.def.id === 'trophy_rack') extra += `<p>Висит: ${s.trophy ? ITEMS[s.trophy].name : 'ничего'}</p><button data-a="trophy" data-v="jaguar_pelt">Повесить шкуру ягуара</button> <button data-a="trophy" data-v="chief_mask">Повесить маску вождя</button>`;
    if (['spike_trap', 'fire_trap', 'snare', 'stakes'].includes(s.def.id)) extra += `<p>Осталось срабатываний: ${s.uses}</p>`;
    const up = s.def.upgradeTo ? STRUCTURES[s.def.upgradeTo] : null; const have = (k: string) => g.inv.count(k) + (g.baseStorage()?.count(k) ?? 0);
    return `<p>${s.def.desc}</p><div class="hpbar"><i style="width:${pct}%"></i><span>${Math.round(s.hp)} / ${Math.round(s.maxHp)}</span></div>${s.fire > 0 ? '<p class="bad">🔥 Горит!</p>' : ''}${extra}
      <h3>Обслуживание ${g.inv.count('hammer') ? '' : '(нужен молот)'}</h3><div class="row"><button data-a="repair" ${pct < 100 || s.uses === 0 ? '' : 'disabled'}>Ремонт ${costHtml(g.structures.repairCost(s), have)}</button>
      ${up ? `<button data-a="upgrade">Улучшить → ${up.name} ${costHtml(up.cost, have)}</button>` : ''}<button class="ghost" data-a="demolish">Разобрать (+50%)</button></div>`;
  }
  private drawBigMap() {
    const g = this.g; const c = document.getElementById('bigmap') as HTMLCanvasElement; const x = c.getContext('2d')!; const S = 720, k = S / WORLD_SIZE; const w2s = (wx: number, wz: number) => [(wx + HALF) * k, (wz + HALF) * k];
    x.fillStyle = '#1e5a6a'; x.fillRect(0, 0, S, S); x.drawImage(this.mapImg, 0, 0, S, S); const R = 64, cs = S / R;
    x.fillStyle = 'rgba(20,28,32,0.82)'; for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) if (!g.reveal[j * R + i]) x.fillRect(i * cs, j * cs, cs + 0.5, cs + 0.5);
    const t = g.structures.territory(); if (t) { const [a, b] = w2s(t.x, t.z); x.strokeStyle = '#ffd36a'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, t.r * k, 0, 7); x.stroke(); }
    x.font = '12px system-ui'; for (const lm of LANDMARKS) { if (!this.revealed(lm.x, lm.z) && !g.visited.has(lm.id)) continue; const [a, b] = w2s(lm.x, lm.z); x.fillStyle = g.visited.has(lm.id) ? '#9be7ff' : '#fff'; x.beginPath(); x.moveTo(a, b - 6); x.lineTo(a + 5, b); x.lineTo(a, b + 6); x.lineTo(a - 5, b); x.fill(); x.fillStyle = '#fff'; x.fillText(lm.name, a + 8, b + 4); }
    for (const m of [g.quest?.marker, ...SIDE.filter((s) => !g.sideDone.has(s.id)).map((s) => s.marker)]) if (m) { const [a, b] = w2s(m[0], m[1]); x.strokeStyle = '#ffd60a'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 8, 0, 7); x.stroke(); }
    const [px, pz] = w2s(g.player.pos.x, g.player.pos.z); x.save(); x.translate(px, pz); x.rotate(-g.player.yaw); x.fillStyle = '#ff375f'; x.beginPath(); x.moveTo(0, -9); x.lineTo(-6, 6); x.lineTo(6, 6); x.fill(); x.restore();
  }
  settingsHtml() { const s = this.g.settings; const sel = (k: string, opts: [string, string][]) => `<select data-s="${k}">${opts.map(([v, l]) => `<option value="${v}" ${(s as any)[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const rng = (k: string, a: number, b: number, st: number) => `<input type="range" data-s="${k}" min="${a}" max="${b}" step="${st}" value="${(s as any)[k]}">`;
    return `<h2>SETTINGS</h2><div class="set"><label>Графика ${sel('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']])}<small>применится после перезагрузки страницы</small></label>
      <label>Сложность ${sel('difficulty', [['easy', 'Лёгкая'], ['normal', 'Нормальная'], ['hard', 'Сложная']])}</label><label>Громкость ${rng('volume', 0, 1, 0.05)}</label><label>Музыка ${rng('music', 0, 1, 0.05)}</label>
      <label>Чувствительность ${rng('sens', 0.3, 2.5, 0.05)}</label><label>Поле зрения ${rng('fov', 60, 95, 1)}</label><label>Инверсия Y <input type="checkbox" data-s="invertY" ${s.invertY ? 'checked' : ''}></label>
      <label>Размер сенсорных кнопок ${rng('touchSize', 0.7, 1.5, 0.05)}</label><label>Прозрачность сенсорных кнопок ${rng('touchOpacity', 0.2, 1, 0.05)}</label><label>Показывать FPS <input type="checkbox" data-s="showFps" ${s.showFps ? 'checked' : ''}></label></div>`; }
  bindSettings() { document.querySelectorAll('[data-s]').forEach((e) => (e as HTMLInputElement).addEventListener('change', () => { const el = e as HTMLInputElement; const k = el.dataset.s!; const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    this.g.setSettings({ [k]: v } as any); this.applyTouchStyle(); if (k === 'quality') this.toast('Качество применится после перезагрузки', 'info'); })); }
  applyTouchStyle() { const t = document.getElementById('touch'); if (t) { t.style.setProperty('--ts', String(this.g.settings.touchSize)); t.style.opacity = String(this.g.settings.touchOpacity); } }
  // ---------------- mobile controls ----------------
  private mountTouch() {
    const t = document.getElementById('touch')!; t.innerHTML = `<div class="joy" id="joy"><i></i></div><div class="look" id="look"></div>
      <div class="tb" id="tAtk">⚔</div><div class="tb" id="tJump">⤒</div><div class="tb" id="tRun">⇧</div><div class="tb" id="tUse">E</div><div class="tb" id="tEat">🍖</div>
      <div class="tb sm" id="tBuild">🔨</div><div class="tb sm" id="tInv">🎒</div><div class="tb sm" id="tCraft">⚒</div><div class="tb sm" id="tMap">🗺</div><div class="tb sm" id="tMenu">☰</div><div class="tb sm" id="tRot">⟳</div>`;
    this.applyTouchStyle(); const g = this.g; const inp = g.input; const joy = document.getElementById('joy')!, knob = joy.firstElementChild as HTMLElement; let jid = -1, jx = 0, jy = 0, lid = -1, lx = 0, ly = 0;
    joy.addEventListener('touchstart', (e) => { const p = e.changedTouches[0]; jid = p.identifier; const r = joy.getBoundingClientRect(); jx = r.left + r.width / 2; jy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
    const look = document.getElementById('look')!;
    look.addEventListener('touchstart', (e) => { const p = e.changedTouches[0]; lid = p.identifier; lx = p.clientX; ly = p.clientY; e.preventDefault(); }, { passive: false });
    addEventListener('touchmove', (e) => { for (const p of Array.from(e.changedTouches)) { if (p.identifier === jid) { let dx = p.clientX - jx, dy = p.clientY - jy; const L = Math.hypot(dx, dy), m = 50; if (L > m) { dx *= m / L; dy *= m / L; } inp.moveX = dx / m; inp.moveZ = dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`; }
      if (p.identifier === lid) { inp.lookX += (p.clientX - lx) * 0.005 * g.settings.sens; inp.lookY += (p.clientY - ly) * 0.005 * g.settings.sens * (g.settings.invertY ? -1 : 1); lx = p.clientX; ly = p.clientY; } } }, { passive: true });
    const end = (e: TouchEvent) => { for (const p of Array.from(e.changedTouches)) { if (p.identifier === jid) { jid = -1; inp.moveX = inp.moveZ = 0; knob.style.transform = ''; } if (p.identifier === lid) lid = -1; } };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
    const btn = (id: string, down: () => void, up?: () => void) => { const b = document.getElementById(id)!; b.addEventListener('touchstart', (e) => { e.preventDefault(); b.classList.add('on'); down(); }, { passive: false }); b.addEventListener('touchend', (e) => { e.preventDefault(); b.classList.remove('on'); up?.(); }, { passive: false }); };
    btn('tAtk', () => { this.touchAttack = true; if (g.buildMode) this.touchPlace = true; inp.press('Mouse0'); }, () => (this.touchAttack = false));
    btn('tJump', () => inp.press('Space')); btn('tRun', () => { inp.touchSprint = !inp.touchSprint; document.getElementById('tRun')!.classList.toggle('lock', inp.touchSprint); });
    btn('tUse', () => inp.press('KeyE')); btn('tEat', () => inp.press('KeyF')); btn('tBuild', () => inp.press('KeyB')); btn('tInv', () => inp.press('Tab')); btn('tCraft', () => inp.press('KeyC'));
    btn('tMap', () => inp.press('KeyM')); btn('tMenu', () => inp.press('Escape')); btn('tRot', () => inp.press('KeyR'));
  }
}
