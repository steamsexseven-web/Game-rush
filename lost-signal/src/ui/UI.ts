import type { SaveManager, Settings } from '../systems/SaveManager';
import { ITEM_INFO, type Inventory, type ItemId } from '../inventory/Inventory';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
/** DOM overlay: menus, settings, stats, HUD, transition card. Pure view; Game owns the logic. */
export class UI {
  private toastT = 0;
  constructor(private save: SaveManager, onSettings: (s: Settings) => void) {
    const show = (id: string) => ['#menu', '#settings', '#stats'].forEach((s) => $(s).classList.toggle('hidden', s !== id));
    $('#openSettings').onclick = () => { this.fillSettings(); show('#settings'); };
    $('#openStats').onclick = () => { this.fillStats(); show('#stats'); };
    document.querySelectorAll<HTMLElement>('.back').forEach((b) => (b.onclick = () => show('#menu')));
    const s = save.settings;
    const bind = (id: string, key: keyof Settings, kind: 'num' | 'bool' | 'str') => {
      const el = $<HTMLInputElement>(id);
      el.oninput = el.onchange = () => { (s as any)[key] = kind === 'num' ? parseFloat(el.value) : kind === 'bool' ? el.checked : el.value; save.save(); onSettings(s); };
    };
    bind('#sSens', 'sensitivity', 'num'); bind('#sFov', 'fov', 'num'); bind('#sVol', 'volume', 'num'); bind('#sQual', 'quality', 'str');
    bind('#sBob', 'headBob', 'bool'); bind('#sInv', 'invertY', 'bool'); bind('#sFps', 'showFps', 'bool');
  }
  setControlsHint(touch: boolean) {
    $('#controlsHint').innerHTML = touch
      ? 'Left thumb: move &middot; Right thumb: look<br>Find the EXIT. Opening it makes noise. It hears you.<br>Headphones strongly recommended.'
      : 'WASD move &middot; Shift run &middot; C/Ctrl crouch &middot; E use &middot; F throw bottle &middot; Q drink &middot; Esc pause<br>Find the EXIT. Opening it makes noise. It hears you.<br>Headphones strongly recommended.';
  }
  private fillSettings() {
    const s = this.save.settings;
    $<HTMLInputElement>('#sSens').value = String(s.sensitivity); $<HTMLInputElement>('#sFov').value = String(s.fov); $<HTMLInputElement>('#sVol').value = String(s.volume);
    $<HTMLSelectElement>('#sQual').value = s.quality; $<HTMLInputElement>('#sBob').checked = s.headBob; $<HTMLInputElement>('#sInv').checked = s.invertY; $<HTMLInputElement>('#sFps').checked = s.showFps;
  }
  private fillStats() {
    const t = this.save.stats; const m = (x: number) => `${Math.floor(x / 60)}m ${Math.floor(x % 60)}s`;
    $('#statsBody').innerHTML = [
      ['Runs', t.runs], ['Levels cleared', t.levelsCleared], ['Deaths', t.deaths], ['Longest run (levels)', t.longestRun],
      ['Total survival time', m(t.totalSurvival)], ['Fastest exit', t.fastestExit ? m(t.fastestExit) : '-'],
      ['Secrets found', t.secretsFound.length], ['Unique levels visited', t.uniqueLevels.length],
    ].map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('');
  }
  screen(name: 'menu' | 'pause' | 'dead' | 'none' | 'loading') {
    for (const id of ['menu', 'pause', 'dead', 'loading', 'settings', 'stats']) $('#' + id).classList.toggle('hidden', id !== name);
  }
  hud(on: boolean, touch: boolean) { $('#hud').classList.toggle('hidden', !on); $('#touch').classList.toggle('hidden', !(on && touch)); }
  dead(rows: [string, string | number][]) { $('#deadBody').innerHTML = rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join(''); this.screen('dead'); }
  card(show: boolean, top = '', title = '', sub = '') { $('#card').classList.toggle('hidden', !show); $('#cardTop').textContent = top; $('#cardTitle').textContent = title; $('#cardSub').textContent = sub; }
  prompt(t: string) { $('#prompt').textContent = t; }
  toast(t: string, secs = 3) { const el = $('#toast'); el.textContent = t; el.style.opacity = '1'; this.toastT = secs; }
  update(dt: number, stamina01: number, noise: number, inv: Inventory, depth: string, fps: number | null) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('#toast').style.opacity = '0'; }
    $('#stam').style.width = `${stamina01 * 100}%`;
    const lv = Math.round(noise * 4);
    $('#noise').querySelectorAll('span').forEach((s, i) => { s.className = i < lv ? (lv >= 3 ? 'hot' : 'on') : ''; });
    $('#inv').innerHTML = (Object.keys(inv.counts) as ItemId[]).filter((k) => inv.counts[k] > 0).map((k) => `${ITEM_INFO[k].name} x${inv.counts[k]}`).join('<br>');
    $('#depth').textContent = depth; $('#fps').textContent = fps === null ? '' : `${fps} fps`;
  }
}
