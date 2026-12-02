import './styles.css';
import { Game } from './core/Game';

async function boot() {
  const lt = document.getElementById('load-t')!;
  await new Promise((r) => setTimeout(r, 50));
  try {
    lt.textContent = 'Генерация текстур…';
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    const game = new Game(document.getElementById('c') as HTMLCanvasElement);
    game.ui.show('menu'); game.start();
    document.getElementById('loading')!.classList.add('done');
  } catch (e) {
    console.error(e); lt.textContent = 'Не удалось запустить WebGL на этом устройстве: ' + (e as Error).message;
  }
}
boot();
