import './styles.css';
import { Game } from './core/Game';
import { UI } from './ui/UI';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const loadText = document.getElementById('load-text')!;
  const bar = document.getElementById('load-bar')!;
  const step = (p: number, t: string) => new Promise<void>((r) => { bar.style.width = `${p * 100}%`; loadText.textContent = t; requestAnimationFrame(() => setTimeout(r, 16)); });
  try {
    await step(0.15, 'Mixing slime...');
    await step(0.35, 'Building Central Slime City...');
    const game = new Game(canvas);
    await step(0.8, 'Waking up Turbo Pig...');
    const ui = new UI(game);
    game.ui = ui;
    (window as any).__game = game; // used by Playwright tests
    await step(1, 'Ready!');
    ui.show('menu');
    game.start();
    ui.hideLoading();
  } catch (e) {
    console.error(e);
    loadText.textContent = 'Sorry, this device could not start WebGL: ' + (e as Error).message;
    document.getElementById('loading')!.classList.add('error');
  }
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
boot();
