import { Game } from './sim.js';
import { items, itemById } from './config.js';
import { audio } from './audio.js';
import { icon, logo } from './icons.js';
import { time, number, roman, guide, volumeRows, mapArt, catalog, shopTabs } from './panels.js';
import { buildHUD, updateHUD } from './hud.js';

const $ = (id) => document.getElementById(id);
const home = $('home'),
  view = $('gameview'),
  canvas = $('arena'),
  overlay = $('overlay'),
  tip = $('tip');
let game = null,
  arena = null,
  screen = '',
  kind = 'program',
  starting = false,
  aim = null;
let animation = 0,
  prevTime = 0,
  lastHUD = 0,
  shopState = '',
  pointer = { x: 0, y: 0 },
  drag = null,
  returnFocus = null,
  toastTimer = 0;
const held = new Set();
const pos = () => arena.pick(pointer.x, pointer.y);
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
document.querySelectorAll('[data-logo]').forEach((el) => (el.innerHTML = logo));
document.querySelector('.map-art').innerHTML = mapArt();
function audioIcon() {
  const muted = Object.values(audio.volumes).every((v) => v === 0);
  const b = document.querySelector('[data-action="mute"]');
  b.innerHTML = icon(muted ? 'muted' : 'sound');
  b.setAttribute('aria-pressed', String(muted));
}
audioIcon();
function announce(text) {
  const el = document.createElement('div');
  el.className = 'notice';
  el.textContent = text;
  const box = $('notices');
  while (box.children.length >= 2) box.firstElementChild.remove();
  box.appendChild(el);
  setTimeout(() => el.remove(), 3100);
}
function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 2300);
}
function setAim(id) {
  aim = id;
  document.querySelectorAll('.ability.aiming').forEach((b) => b.classList.remove('aiming'));
  const hint = $('aimhint');
  if (hint) {
    hint.hidden = !id;
    if (id) {
      hint.textContent = itemById[id].name + ' · Ziel mit Linksklick wählen';
      $('slot-' + id)?.classList.add('aiming');
    }
  }
}
function closeScreen() {
  overlay.hidden = true;
  overlay.innerHTML = '';
  screen = '';
  tip.hidden = true;
  shopState = '';
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
  if (game?.winner) showEnd();
}
function panel(id, category, title, content, styles = '', closable = true) {
  setAim(null);
  tip.hidden = true;
  if (!screen) returnFocus = document.activeElement;
  screen = id;
  overlay.hidden = false;
  held.clear();
  overlay.innerHTML = `<section class="panel ${styles}" role="dialog" aria-modal="true" aria-labelledby="panel-title"><div class="panel-head"><div class="panel-title"><div class="eyebrow">${category}</div><h2 id="panel-title">${title}</h2></div>${closable ? `<button class="xclose" data-action="close" aria-label="Schließen">${icon('close', 19)}</button>` : ''}</div><div class="panel-content">${content}</div></section>`;
  overlay.querySelector('button')?.focus({ preventScroll: true });
}
function showShop(fromGame) {
  const g = fromGame ? game : null;
  panel(
    g ? 'shop' : 'arsenal',
    g ? 'BASISTERMINAL · SEKTOR 07' : 'AUSRÜSTUNGSKATALOG',
    'Arsenal',
    shopTabs(kind, g) +
      '<div id="catalog" class="catalog">' +
      catalog(kind, g) +
      '</div>' +
      (g
        ? '<p class="shop-info">Käufe bleiben bei der Rekonstruktion erhalten. Einkauf in der Basis oder während der Rekonstruktion.</p>'
        : ''),
  );
  shopState = '';
}
function refreshShop() {
  if (screen !== 'shop') return;
  const state = JSON.stringify([
    game.player.credits,
    game.player.tiers,
    game.atBase(),
    game.player.alive,
    kind,
  ]);
  if (state === shopState) return;
  shopState = state;
  const selected = document.activeElement?.dataset.buy;
  const content = overlay.querySelector('.panel-content'),
    scroll = content.scrollTop;
  $('catalog').innerHTML = catalog(kind, game);
  overlay.querySelector('[data-balance]').textContent = number(game.player.credits);
  if (selected) overlay.querySelector('[data-buy="' + selected + '"]')?.focus({ preventScroll: true });
  content.scrollTop = scroll;
}
function showPause() {
  panel(
    'pause',
    'EINSATZ ANGEHALTEN',
    'Pause',
    volumeRows(audio) +
      '<div class="actions"><button class="primary" data-action="close">Fortsetzen</button><button class="secondary" data-action="guide">Feldhandbuch</button><button class="secondary" data-action="leave">Zur Zentrale</button></div>',
    'narrow',
  );
}
function showEnd() {
  if (screen === 'end') return;
  const won = game.winner === 'player';
  audio.scene('end');
  panel(
    'end',
    'EINSATZPROTOKOLL',
    'Duell beendet',
    `<div class="end-banner"><div class="end-title">${won ? 'Sieg' : 'Niederlage'}</div><p>${won ? 'Der feindliche Core ist gefallen. Die Linie gehört dir.' : 'Dein Core ist gefallen. Die feindliche Linie hält.'}</p></div><div class="end-stats"><span>SPIELDAUER<b>${time(game.t)}</b></span><span>ABSCHÜSSE<b>${game.player.kills}</b></span><span>LETZTE TREFFER<b>${game.player.lastHits}</b></span></div><div class="actions"><button class="primary" data-action="home">Zur Zentrale</button><button class="secondary" data-action="download">${icon('download', 17)} Protokoll laden</button></div>`,
    'narrow',
    false,
  );
}
function resetLobby() {
  cancelAnimationFrame(animation);
  game = null;
  screen = '';
  overlay.innerHTML = '';
  overlay.hidden = true;
  view.hidden = true;
  home.hidden = false;
  aim = null;
  held.clear();
  $('hud').innerHTML = '';
  $('notices').innerHTML = '';
  $('recap').innerHTML = '';
  tip.hidden = true;
  $('toast').hidden = true;
  arena?.dispose();
  arena = null;
  audio.scene('menu');
  document.title = 'NULLLINIE — Einsatzzentrale';
  document.querySelector('.launch').focus({ preventScroll: true });
}
function event(e) {
  if (e.actor === 'player' && ['program_denied', 'purchase_denied'].includes(e.type)) {
    toast(e.reason);
    return;
  }
  if (e.type === 'purchase' && e.actor === 'player') {
    const [id, lvl] = e.item.split(':');
    toast(itemById[id].name + ' · Stufe ' + roman[Number(lvl)]);
  }
  if (e.type === 'structure_destroyed' && e.target.startsWith('node:'))
    announce((e.target.includes('player') ? 'Eigener' : 'Feindlicher') + ' Defense Node gefallen');
  if (
    e.type === 'damage' &&
    e.blocked &&
    e.actor === 'player' &&
    (!event.blockTime || game.t - event.blockTime > 0.8)
  ) {
    event.blockTime = game.t;
    announce('Struktur gesperrt · Erst den vorderen Defense Node zerstören');
  }
  if (e.type === 'death' && e.target === 'bot') announce('Feindlicher Operative ausgeschaltet');
  if (e.type === 'respawn' && e.actor === 'player') {
    arena.snap();
    announce('Operative wieder einsatzbereit');
  }
  if (e.type === 'uplink_interrupted' && e.actor === 'player')
    announce('Uplink unterbrochen · ' + e.reason);
  if (e.type === 'uplink_arrived' && e.actor === 'player') {
    arena.snap();
    announce('Uplink abgeschlossen');
  }
}
async function start(mode) {
  if (starting || game) return;
  starting = true;
  tip.hidden = true;
  clearTimeout(toastTimer);
  const launch = document.querySelector('.launch');
  launch.setAttribute('aria-busy', 'true');
  try {
    const { Arena } = await import('./arena.js');
    home.hidden = true;
    view.hidden = false;
    overlay.hidden = true;
    screen = '';
    arena = new Arena(canvas);
    game = new Game(mode);
    game.onEvent = event;
    game.onCue = (name, detail) => {
      audio.cue(name, detail);
    };
    event.blockTime = null;
    lastHUD = -1;
    game.recap = [];
    buildHUD(game);
    arena.snap();
    arena.render(game, 1 / 60);
    audio.listener(game.player.x, game.player.y);
    audio.scene(mode);
    document.title = 'NULLLINIE — ' + (mode === 'practice' ? 'Trainingsareal' : 'Nullkanal');
    announce(
      mode === 'practice'
        ? 'Training bereit · P öffnet das Arsenal'
        : 'An der Basis · P öffnet das Arsenal',
    );
    prevTime = performance.now();
    animation = requestAnimationFrame(frame);
  } catch (error) {
    console.error(error);
    resetLobby();
    toast('Die Arena konnte nicht gestartet werden. WebGL 2 wird benötigt.');
  } finally {
    starting = false;
    launch.removeAttribute('aria-busy');
  }
}
function frame(now) {
  if (!game) return;
  const dt = Math.max(0, Math.min(0.1, (now - prevTime) / 1000));
  prevTime = now;
  if (!screen || screen === 'shop') {
    const dx = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
    const dy = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'));
    if (dx || dy) arena.pan(dx * dt * 750, dy * dt * 750);
    game.update(dt);
    audio.listener(game.player.x, game.player.y);
    arena.aim = null;
    if (aim) {
      const cursor = pos(),
        unit = game.getUnit(cursor.id);
      const tier = itemById[aim].tiers[(game.player.tiers[aim] || 1) - 1];
      arena.aim = {
        id: aim,
        range: tier.range || 0,
        radius: tier.radius || 0.7,
        x: unit?.side === 'bot' ? unit.x : cursor.x,
        y: unit?.side === 'bot' ? unit.y : cursor.y,
      };
    }
    arena.render(game, dt);
    if (game.t - lastHUD > 0.1 || game.winner) {
      lastHUD = game.t;
      updateHUD(game);
      refreshShop();
    }
    if (game.winner) showEnd();
  }
  animation = requestAnimationFrame(frame);
}
function doCast(id, target = pos()) {
  setAim(null);
  const unit = game.getUnit(target.id);
  const aimAtUnit = unit?.alive && unit.side === 'bot' && id !== 'dash';
  game.cast(id, aimAtUnit ? unit.x : target.x, aimAtUnit ? unit.y : target.y, target.id);
}
function download() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(game.log(), null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download =
    'nulllinie-' +
    (game.mode === 'match' ? 'duell' : 'training') +
    '-' +
    game.started_at.replaceAll(':', '-') +
    '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function action(id) {
  if (id !== 'mute') audio.cue('ui');
  switch (id) {
    case 'match':
    case 'practice':
      start(id);
      break;
    case 'home':
      if (game) resetLobby();
      else closeScreen();
      break;
    case 'arsenal':
    case 'shop':
      kind = 'program';
      showShop(id === 'shop');
      break;
    case 'guide':
    case 'map':
      panel('guide', 'TAKTIK · SEKTOR 07', 'Feldhandbuch', guide(), 'guide-panel');
      break;
    case 'settings':
      panel(
        'settings',
        'SYSTEMKONSOLE',
        'Einstellungen',
        volumeRows(audio) +
          '<div class="actions"><button class="secondary" data-action="fullscreen">' +
          icon('expand', 16) +
          ' Vollbild umschalten</button></div>',
        'narrow',
      );
      break;
    case 'fullscreen':
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => toast('Vollbild ist hier nicht verfügbar.'));
      break;
    case 'mute': {
      if (Object.values(audio.volumes).some((v) => v > 0)) {
        try {
          localStorage.setItem('nulllinie-vor-stumm', JSON.stringify(audio.volumes));
        } catch {}
        for (const ch of Object.keys(audio.volumes)) audio.setVolume(ch, 0);
      } else {
        let levels = { music: 0.55, effects: 0.72, voice: 0.88 };
        try {
          levels = JSON.parse(localStorage.getItem('nulllinie-vor-stumm')) || levels;
        } catch {}
        Object.entries(levels).forEach(([k, v]) => audio.setVolume(k, v));
      }
      audioIcon();
      break;
    }
    case 'pause':
      showPause();
      break;
    case 'close':
      if (screen === 'guide' && game) showPause();
      else if (screen === 'leave') showPause();
      else closeScreen();
      break;
    case 'leave':
      if (game.mode === 'practice') resetLobby();
      else
        panel(
          'leave',
          'DUELL ANGEHALTEN',
          'Einsatz verlassen?',
          '<p class="panel-lead">Der laufende Einsatz wird verworfen.</p><div class="actions"><button class="primary" data-action="close">Zurück</button><button class="secondary" data-action="home">Einsatz verlassen</button></div>',
          'narrow',
        );
      break;
    case 'spawn':
    case 'spawnAlly':
      game.spawnDrones(id === 'spawn' ? 'bot' : 'player');
      announce('Drone-Gruppe eingetroffen');
      break;
    case 'reset':
      game.resetBuild();
      arena.snap();
      updateHUD(game, true);
      announce('Ausrüstung zurückgesetzt');
      break;
    case 'stats':
      $('statbox').hidden = !$('statbox').hidden;
      updateHUD(game, true);
      break;
    case 'snap':
      arena.snap();
      break;
    case 'download':
      download();
      break;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) {
    if (e.target === overlay && screen !== 'end') action('close');
    return;
  }
  tip.hidden = true;
  if (b.dataset.action) {
    action(b.dataset.action);
    return;
  }
  if (b.dataset.kind) {
    kind = b.dataset.kind;
    showShop(screen === 'shop');
    return;
  }
  if (b.dataset.buy) {
    game.purchase(b.dataset.buy);
    refreshShop();
    updateHUD(game, true);
    return;
  }
  if (b.dataset.program) {
    const id = b.dataset.program;
    if (['shield', 'uplink'].includes(id) || !game.player.tiers[id])
      doCast(id, { x: game.player.x, y: game.player.y, id: null });
    else setAim(aim === id ? null : id);
    return;
  }
  if (b.id === 'hudMap') {
    const rect = b.getBoundingClientRect();
    arena.focus(
      Math.max(-84, Math.min(84, ((((e.clientX - rect.left) / rect.width) * 300 - 10) / 280) * 168 - 84)),
      0,
    );
  }
});
overlay.addEventListener('input', (e) => {
  if (e.target.dataset.volume) {
    audio.setVolume(e.target.dataset.volume, +e.target.value / 100);
    e.target.nextElementSibling.value = e.target.value + ' %';
    audioIcon();
  }
});
overlay.addEventListener('change', (e) => {
  if (e.target.dataset.volume) audio.preview(e.target.dataset.volume);
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!game || screen) return;
  setAim(null);
  const hit = arena.pick(e.clientX, e.clientY);
  const target = game.getUnit(hit.id);
  if (target?.alive && target.side === 'bot') game.attack(target);
  else game.move(hit.x, hit.y);
});
canvas.addEventListener('pointerdown', (e) => {
  if (screen || !game) return;
  if (e.button === 1) {
    e.preventDefault();
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  } else if (e.button === 0 && aim) doCast(aim, arena.pick(e.clientX, e.clientY));
});
window.addEventListener('pointermove', (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  if (drag && arena) {
    arena.pan(drag.x - e.clientX, drag.y - e.clientY);
    drag = { ...pointer };
  }
});
window.addEventListener('pointerup', () => {
  drag = null;
});
window.addEventListener('blur', () => {
  held.clear();
  drag = null;
});
window.addEventListener('resize', () => arena?.resize());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && screen) {
    const list = [...overlay.querySelectorAll('button,input,summary')];
    if (
      list.length &&
      ((e.shiftKey && document.activeElement === list[0]) ||
        (!e.shiftKey && document.activeElement === list.at(-1)))
    ) {
      e.preventDefault();
      list[e.shiftKey ? list.length - 1 : 0].focus();
    }
    return;
  }
  if (e.repeat && !e.key.startsWith('Arrow')) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (screen === 'end') return;
    if (screen) action('close');
    else if (aim) setAim(null);
    else if (game) showPause();
    return;
  }
  if (game && e.code === 'KeyP' && (!screen || screen === 'shop')) {
    e.preventDefault();
    if (screen) closeScreen();
    else action('shop');
    return;
  }
  if (screen || !game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    held.add(e.key);
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    arena.snap();
    return;
  }
  if (e.code === 'KeyC') {
    action('stats');
    return;
  }
  const program = items.find((i) => i.key && e.code === 'Key' + i.key);
  if (program) {
    e.preventDefault();
    doCast(program.id);
  }
});
window.addEventListener('keyup', (e) => held.delete(e.key));
document.addEventListener('pointerover', (e) => {
  const b = e.target.closest('[data-tip]');
  if (!b || !game || screen) return;
  const p = itemById[b.dataset.tip],
    tier = game.player.tiers[p.id] || 0,
    row = p.tiers[Math.max(0, tier - 1)];
  tip.innerHTML = `<strong>${p.name} <kbd>${p.key}</kbd></strong>${tier ? 'Stufe ' + roman[tier] : 'Im Arsenal freischalten'} · ${row.effect}<br>${row.cost} Bandwidth · ${number(row.cd)} s Abklingzeit`;
  tip.hidden = false;
  const rect = b.getBoundingClientRect();
  tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 10, Math.max(10, rect.left)) + 'px';
  tip.style.top = rect.top - tip.offsetHeight - 9 + 'px';
});
document.addEventListener('pointerout', (e) => {
  const b = e.target.closest('[data-tip]');
  if (b && !b.contains(e.relatedTarget)) tip.hidden = true;
});
