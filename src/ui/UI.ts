import type { Game } from '../core/Game';
import { CATALOG, type ItemCategory } from '../shop/Catalog';
import { missionDef } from '../missions/Missions';
import { ACHIEVEMENTS } from '../progression/Achievements';
import { POWERS, type PowerId } from '../powerups/PowerUps';
import { audio } from '../audio/AudioManager';
import type { InputAction } from '../input/InputManager';

type Screen = 'loading' | 'menu' | 'hud' | 'pause' | 'gameover' | 'shop' | 'missions' | 'achievements' | 'settings' | 'records';
const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');

/** DOM overlay UI. Every button is wired to real game/save state. */
export class UI {
  private root: HTMLElement;
  private shopTab: ItemCategory = 'skin';
  private debugOn = new URLSearchParams(location.search).has('debug');
  private debugEl: HTMLElement;
  private hudEls: Record<string, HTMLElement> = {};
  private tutStep = 0;

  constructor(private game: Game) {
    this.root = $('#ui');
    this.debugEl = $('#debug');
    this.bind();
    let taps = 0; let tapT = 0;
    $('#debug-corner').addEventListener('pointerdown', () => { const now = performance.now(); taps = now - tapT < 500 ? taps + 1 : 1; tapT = now; if (taps >= 3) { this.debugOn = !this.debugOn; taps = 0; } });
    window.addEventListener('keydown', (e) => { if (e.code === 'F3' || e.code === 'Backquote') this.debugOn = !this.debugOn; });
    ['dist', 'coins', 'score', 'mult', 'powers', 'chase', 'letters'].forEach((k) => (this.hudEls[k] = $(`#hud-${k}`)));
  }

  private click(sel: string, fn: () => void) {
    this.root.querySelectorAll<HTMLElement>(sel).forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); audio.unlock(); audio.play('click'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); fn(); }));
  }
  private bind() {
    const g = this.game;
    this.click('[data-act=play]', () => g.startRun());
    this.click('[data-act=shop]', () => { g.preview = true; this.show('shop'); });
    this.click('[data-act=missions]', () => this.show('missions'));
    this.click('[data-act=achievements]', () => this.show('achievements'));
    this.click('[data-act=settings]', () => this.show('settings'));
    this.click('[data-act=records]', () => this.show('records'));
    this.click('[data-act=back]', () => { g.preview = false; this.show('menu'); });
    this.click('[data-act=pause]', () => g.pause(true));
    this.click('[data-act=resume]', () => g.pause(false));
    this.click('[data-act=menu]', () => g.toMenu());
    this.click('[data-act=retry]', () => g.startRun());
    this.click('[data-act=continue]', () => g.continueRun());
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => el.addEventListener('click', () => { this.shopTab = el.dataset.tab as ItemCategory; audio.play('click'); this.renderShop(); }));
    const s = g.save.data.settings;
    const range = (id: string, key: 'master' | 'music' | 'sfx') => {
      const el = $<HTMLInputElement>(id); el.value = String(Math.round(s[key] * 100));
      el.addEventListener('input', () => { s[key] = Number(el.value) / 100; audio.setVolumes({ [key]: s[key] }); g.save.save(); });
    };
    range('#set-master', 'master'); range('#set-music', 'music'); range('#set-sfx', 'sfx');
    const q = $<HTMLSelectElement>('#set-quality'); q.value = s.quality;
    q.addEventListener('change', () => g.setQuality(q.value as any));
    const hap = $<HTMLInputElement>('#set-haptics'); hap.checked = s.haptics; hap.addEventListener('change', () => { s.haptics = hap.checked; g.save.save(); });
    const fps = $<HTMLInputElement>('#set-fps'); fps.checked = s.showFps; fps.addEventListener('change', () => { s.showFps = fps.checked; g.save.save(); });
    this.click('[data-act=reset]', () => { if (confirm('Reset ALL progress?')) { g.save.reset(); location.reload(); } });
  }

  show(screen: Screen) {
    this.root.querySelectorAll<HTMLElement>('.screen').forEach((el) => el.classList.toggle('active', el.dataset.screen === screen));
    this.root.dataset.screen = screen;
    if (screen === 'menu') this.renderMenu();
    if (screen === 'shop') this.renderShop();
    if (screen === 'missions') this.renderMissions();
    if (screen === 'achievements') this.renderAchievements();
    if (screen === 'records') this.renderRecords();
    if (screen === 'hud') this.letters([]);
  }
  hideLoading() { $('#loading').classList.add('done'); setTimeout(() => $('#loading').remove(), 700); }
  progress(p: number, text: string) { $('#load-bar').style.width = `${Math.round(p * 100)}%`; $('#load-text').textContent = text; }

  private renderMenu() {
    const d = this.game.save.data;
    $('#menu-coins').textContent = fmt(d.coins); $('#menu-gems').textContent = fmt(d.gems);
    $('#menu-best').textContent = fmt(d.bestScore);
    const done = d.missions.daily.filter((m) => m.done).length;
    $('#menu-missions-badge').textContent = `${done}/3`;
  }
  private renderShop() {
    const g = this.game; const d = g.save.data;
    $('#shop-coins').textContent = fmt(d.coins); $('#shop-gems').textContent = fmt(d.gems);
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => el.classList.toggle('on', el.dataset.tab === this.shopTab));
    const list = $('#shop-list'); list.innerHTML = '';
    for (const it of CATALOG.filter((i) => i.category === this.shopTab)) {
      const owned = d.owned.includes(it.id); const eq = d.equipped[it.category] === it.id;
      const el = document.createElement('div'); el.className = `card ${eq ? 'equipped' : ''}`;
      const price = it.gems ? `💎 ${it.gems}` : it.price ? `🪙 ${fmt(it.price)}` : 'Free';
      el.innerHTML = `<div class="icon">${it.icon}</div><div class="info"><b>${it.name}</b><small>${it.desc}</small></div><button class="btn small ${owned ? (eq ? 'ghost' : 'green') : 'gold'}">${owned ? (eq ? 'Equipped' : 'Equip') : price}</button>`;
      el.querySelector('button')!.addEventListener('click', () => {
        audio.unlock();
        if (owned) g.equip(it.id);
        else { const r = g.buy(it.id); if (r === 'poor') { this.toast('Not enough ' + (it.gems ? 'gems' : 'coins')); audio.play('hit'); } }
        this.renderShop();
      });
      el.addEventListener('pointerenter', () => { if (owned) return; /* preview on hover not applied to keep the equipped look */ });
      list.appendChild(el);
    }
  }
  private renderMissions() {
    const d = this.game.save.data;
    const row = (st: { id: string; progress: number; done: boolean }) => {
      const def = missionDef(st.id); if (!def) return '';
      const pct = Math.min(100, (st.progress / def.target) * 100);
      return `<div class="mission ${st.done ? 'done' : ''}"><div><b>${def.title}</b><small>${fmt(st.progress)} / ${fmt(def.target)} · reward 🪙 ${def.reward}</small></div><div class="bar"><i style="width:${pct}%"></i></div>${st.done ? '<span class="check">✓</span>' : ''}</div>`;
    };
    $('#missions-daily').innerHTML = d.missions.daily.map(row).join('');
    $('#missions-long').innerHTML = d.missions.long.map(row).join('');
  }
  private renderAchievements() {
    const d = this.game.save.data;
    $('#ach-list').innerHTML = ACHIEVEMENTS.map((a) => { const got = d.achievements.includes(a.id); const hidden = a.secret && !got; return `<div class="ach ${got ? 'got' : ''}"><span class="icon">${hidden ? '❔' : a.icon}</span><div><b>${hidden ? 'Secret achievement' : a.title}</b><small>${hidden ? 'Keep running...' : a.desc}</small></div></div>`; }).join('');
  }
  private renderRecords() {
    const d = this.game.save.data;
    $('#records-list').innerHTML = d.records.length ? d.records.map((r, i) => `<div class="rec"><span>#${i + 1}</span><b>${fmt(r.score)}</b><small>${fmt(r.distance)} m · ${r.date}</small></div>`).join('') : '<p class="muted">No runs yet. Go escape Turbo Pig!</p>';
    $('#records-stats').innerHTML = `Runs: <b>${fmt(d.totalRuns)}</b> · Total distance: <b>${fmt(d.totalDistance)} m</b> · Total coins: <b>${fmt(d.totalCoins)}</b>`;
  }

  hud(g: Game) {
    this.hudEls.dist.textContent = `${fmt(g.distance)} m`;
    this.hudEls.coins.textContent = fmt(g.coins);
    this.hudEls.score.textContent = fmt(g.score);
    this.hudEls.mult.textContent = `x${g.multiplier}`;
    this.hudEls.mult.classList.toggle('hot', g.multiplier > 1);
    // power-up timers
    const wrap = this.hudEls.powers;
    const ids = [...g.powers.keys()];
    if (wrap.dataset.ids !== ids.join(',')) {
      wrap.dataset.ids = ids.join(',');
      wrap.innerHTML = ids.map((id) => `<div class="pw" data-id="${id}" style="--c:#${POWERS[id].color.toString(16).padStart(6, '0')}"><span>${POWERS[id].icon}</span><i></i></div>`).join('');
    }
    for (const [id, t] of g.powers) { const el = wrap.querySelector<HTMLElement>(`[data-id=${id}] i`); if (el) el.style.width = `${(t / POWERS[id as PowerId].duration) * 100}%`; }
    // chase meter: pig marker moves toward the slime as danger rises
    const danger = g.chase.danger;
    this.hudEls.chase.style.setProperty('--d', String(Math.min(1, danger)));
    this.hudEls.chase.classList.toggle('danger', danger > 0.6);
  }
  letters(got: string[]) { this.hudEls.letters.innerHTML = ['S', 'L', 'I', 'M', 'E'].map((l) => `<span class="${got.includes(l) ? 'on' : ''}">${l}</span>`).join(''); }
  chaseEvent(on: boolean) { this.root.classList.toggle('chase-event', on); }

  gameOver(r: { score: number; distance: number; coins: number; best: boolean; bestScore: number; missions: string[]; canContinue: boolean }) {
    $('#go-score').textContent = fmt(r.score); $('#go-dist').textContent = `${fmt(r.distance)} m`; $('#go-coins').textContent = fmt(r.coins);
    $('#go-best').textContent = r.best ? 'NEW RECORD!' : `Best: ${fmt(r.bestScore)}`;
    $('#go-best').classList.toggle('new', r.best);
    $('#go-missions').innerHTML = r.missions.map((m) => `<li>✓ ${m}</li>`).join('');
    $('#go-continue').style.display = r.canContinue ? '' : 'none';
    this.show('gameover');
  }

  toast(text: string) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
    $('#toasts').appendChild(t); setTimeout(() => t.classList.add('out'), 2200); setTimeout(() => t.remove(), 2700);
  }
  tutorial(on: boolean) { this.tutStep = 0; $('#tutorial').classList.toggle('on', on); this.tutText(); }
  tutorialStep(a: InputAction) {
    const order: InputAction[] = ['left', 'right', 'up', 'down'];
    if (a === order[this.tutStep]) { this.tutStep++; this.tutText(); if (this.tutStep >= 4) { $('#tutorial').classList.remove('on'); this.game.save.data.settings.tutorialDone = true; this.game.save.save(); } }
  }
  private tutText() { $('#tutorial').textContent = ['Swipe LEFT ←', 'Swipe RIGHT →', 'Swipe UP to jump ↑', 'Swipe DOWN to slide ↓', ''][this.tutStep] ?? ''; }

  debug(stats: Record<string, string | number>) {
    const show = this.debugOn || this.game.save.data.settings.showFps;
    this.debugEl.style.display = show ? 'block' : 'none';
    if (!show) return;
    this.debugEl.textContent = this.debugOn ? Object.entries(stats).map(([k, v]) => `${k}: ${v}`).join('\n') : `${stats.fps ?? ''} fps`;
  }
}
