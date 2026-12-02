import type { Game } from '../core/Game';
import type { Quality } from '../engine/Renderer';

const $ = (id: string) => document.getElementById(id)!;
type Screen = 'menu' | 'hud' | 'pause' | 'settings' | 'help' | 'note' | 'dead' | 'won' | 'none';

/** Russian-language DOM overlay. */
export class UI {
  private msgT: number | undefined; private zoneT: number | undefined; private prev: Screen = 'menu';
  constructor(private g: Game) {
    const on = (id: string, fn: () => void) => $(id).addEventListener('click', (e) => { e.stopPropagation(); g.audio.unlock(); fn(); });
    on('m-new', () => g.newGame()); on('m-cont', () => g.continueGame()); on('m-set', () => { this.prev = 'menu'; this.show('settings'); }); on('m-help', () => { this.prev = 'menu'; this.show('help'); });
    on('p-resume', () => g.pause(false)); on('p-set', () => { this.prev = 'pause'; this.show('settings'); }); on('p-menu', () => g.toMenu());
    on('s-back', () => { g.saveSettings(); this.show(this.prev); }); on('h-back', () => this.show(this.prev));
    on('n-close', () => g.closeNote()); on('d-retry', () => g.retry()); on('d-menu', () => g.toMenu()); on('w-menu', () => g.toMenu());
    on('b-pause', () => g.pause(true));
    addEventListener('keydown', (e) => { if (g.state === 'reading' && (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space')) g.closeNote(); });
    const s = g.settings;
    const bind = (id: string, key: 'sens' | 'volume' | 'brightness', scale: number) => { const el = $(id) as HTMLInputElement; el.value = String(s[key] * scale); el.addEventListener('input', () => { s[key] = Number(el.value) / scale; g.saveSettings(); }); };
    bind('s-sens', 'sens', 50); bind('s-vol', 'volume', 100); bind('s-bright', 'brightness', 100);
    const q = $('s-q') as HTMLSelectElement; q.value = s.quality; q.addEventListener('change', () => { s.quality = q.value as Quality; g.saveSettings(); });
    document.body.classList.toggle('touch', g.input.touch);
    $('m-cont').style.display = g.hasSave() ? '' : 'none';
  }
  show(s: Screen) {
    document.querySelectorAll<HTMLElement>('.screen').forEach((el) => el.classList.toggle('active', el.dataset.s === s));
    document.body.dataset.screen = s;
    if (s === 'menu') $('m-cont').style.display = this.g.hasSave() ? '' : 'none';
  }
  objective(t: string) { $('objective').textContent = t; }
  prompt(t: string) { const el = $('prompt'); if (el.textContent !== t) el.textContent = t; el.classList.toggle('on', !!t); $('b-use').classList.toggle('ready', !!t); }
  flashMsg(t: string, sec = 3) { const el = $('msg'); el.textContent = t; el.classList.add('on'); clearTimeout(this.msgT); this.msgT = setTimeout(() => el.classList.remove('on'), sec * 1000) as unknown as number; }
  zone(name: string) { const el = $('zone'); el.textContent = name; el.classList.add('on'); clearTimeout(this.zoneT); this.zoneT = setTimeout(() => el.classList.remove('on'), 2200) as unknown as number; }
  bars(battery: number, stamina: number, exhausted: boolean) {
    ($('bat-fill') as HTMLElement).style.width = `${battery * 100}%`; $('bat').classList.toggle('low', battery < 0.15);
    ($('sta-fill') as HTMLElement).style.width = `${stamina * 100}%`; $('sta').classList.toggle('low', exhausted); $('sta').style.opacity = stamina > 0.98 ? '0' : '1';
  }
  inventory(g: Game) { $('inv').innerHTML = `<span class="${g.fuses ? 'on' : ''}">⚡ ${g.fuses}/3</span><span class="${g.keycard ? 'on' : ''}">💳</span><span>📄 ${g.notes.size}/8</span>`; }
  hidden(on: boolean) { $('locker').classList.toggle('on', on); }
  note(n: { title: string; text: string }, found: number, total: number) { $('n-title').textContent = n.title; $('n-text').textContent = n.text; $('n-count').textContent = `Записка ${found} из ${total}`; this.show('note'); }
  dead(canCheckpoint: boolean) { $('d-retry').textContent = canCheckpoint ? 'С последнего сохранения' : 'Начать заново'; this.show('dead'); }
  won(time: number, notes: number, total: number, deaths: number) { const m = Math.floor(time / 60), s = Math.floor(time % 60); $('w-stats').textContent = `Время: ${m}:${String(s).padStart(2, '0')} · Записки: ${notes}/${total} · Смертей: ${deaths}`; this.show('won'); }
}
