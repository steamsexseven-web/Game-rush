import './styles.css';
import { Game } from './core/Game';
import { UI } from './ui/UI';
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const game = new Game(canvas); const ui = new UI(game, document.getElementById('ui')!);
(window as any).__game = game; // for automated tests
ui.loading();
game.buildWorld((p, l) => ui.progress(p, l)).then(() => ui.menu()).catch((e) => { console.error(e); ui.progress(1, 'Ошибка запуска: ' + e.message); });
canvas.addEventListener('click', () => { if (game.state === 'play' && !game.panel) game.input.lock(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && game.state === 'play' && !game.panel && !game.input.touch) { game.state = 'pause'; ui.show('pause'); } });
