// NAHT — entry point: checks the browser, then hands over to the application.
import { App } from './app.js';

const canvas = document.getElementById('view');
const ui = document.getElementById('ui');

function fatal(message) {
  const box = document.createElement('div');
  box.className = 'screen error';
  const panel = document.createElement('div');
  panel.className = 'panel';
  const title = document.createElement('h2');
  title.textContent = 'Fehler beim Start';
  const text = document.createElement('div');
  text.className = 'err-text';
  text.textContent = message;
  panel.append(title, text);
  box.appendChild(panel);
  ui.appendChild(box);
}

const probe = document.createElement('canvas').getContext('webgl2');
if (!probe) {
  fatal('Dieser Browser stellt kein WebGL 2 bereit. NAHT braucht einen aktuellen Desktop-Browser mit Hardwarebeschleunigung.');
} else {
  const lose = probe.getExtension('WEBGL_lose_context');
  if (lose) lose.loseContext();
  const app = new App(canvas, ui);
  window.naht = app; // handle for the browser console
  app.boot().catch((e) => app.fail(e));
}
