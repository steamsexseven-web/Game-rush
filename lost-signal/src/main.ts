import { Game } from './core/Game';
const canvas = document.getElementById('c') as HTMLCanvasElement;
try {
  const g = new Game(canvas);
  (window as any).__game = g; // debug / automated test hook
} catch (e) {
  document.getElementById('loading')!.innerHTML = '<div class="sub">WebGL2 is required. ' + String(e) + '</div>';
}
