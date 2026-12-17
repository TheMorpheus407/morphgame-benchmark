import { AudioDirector } from './audio.js';
import { ArenaRenderer } from './renderer.js';
import { Game, FIELD } from './sim.js';
import { AUGMENTS, ITEM_BY_ID, PROGRAMS } from './items.js';
import { appView, controls, DAMAGE, LABELS, modal, STATS, volumeControls } from './views.js';
import { icon } from './icons.js';

const app = document.querySelector('#app');
app.innerHTML = appView();
const get = id => document.getElementById(id);
const menu = get('menu');
const arena = get('arena');
const canvas = get('field');
const overlay = get('overlay');
const radar = get('radar');
const radarContext = radar.getContext('2d');
const formatNumber = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const programControls = new Map(PROGRAMS.map(item => [item.id, canvas.parentElement.querySelector('[data-program="' + item.id + '"]')]));
const keyPrograms = Object.fromEntries(PROGRAMS.map(item => [item.key.toLowerCase(), item.id]));
const directionalKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const roleNames = { blade: 'Klingen-Drone', gunner: 'Schützen-Drone', siege: 'Belagerungs-Drone' };
const defaultVolumes = { music: 0.67, fx: 0.77, voice: 0.8 };
const volumeKey = 'nachtleitung-lautstaerke';
const keys = new Set();
const pings = [];
let volumes = loadVolumes();
const audio = new AudioDirector(volumes);
let game = null;
let renderer;
let audioEnabled = false;
let dialog = '';
let cameraDrag = null;
let latestPointer = null;
let target = null;
let armedProgram = null;
let shopTab = 'program';
let shopFocus = 'bolt';
let shopSnapshot = '';
let refreshAt = 0;
let lastFrame = 0;
let noticeTimer = 0;
let calloutTimer = 0;
let resultShown = false;
let verificationRate = 1;

function loadVolumes() {
  try {
    const saved = JSON.parse(localStorage.getItem(volumeKey));
    return Object.fromEntries(Object.entries(defaultVolumes).map(([channel, fallback]) => {
      const savedValue = saved?.[channel];
      return [channel, Number.isFinite(savedValue) ? Math.max(0, Math.min(1, savedValue)) : fallback];
    }));
  } catch {
    return { ...defaultVolumes };
  }
}

function unlockAudio() {
  if (audioEnabled) return;
  audioEnabled = true;
  app.querySelector('[data-action="audio"]').hidden = true;
  void audio.unlock();
}

function clock(seconds) {
  const entire = Math.max(0, Math.floor(seconds));
  return String(Math.floor(entire / 60)).padStart(2, '0') + ':' + String(entire % 60).padStart(2, '0');
}

function displayNumber(value) {
  return formatNumber.format(value || 0);
}

function statLine(stats, full = false) {
  const rows = full ? STATS : STATS.slice(0, 7);
  return rows.map(([key, title, artwork]) => {
    const value = displayNumber(stats[key]);
    return '<span title="' + title + ' · ' + value + '">' + icon(artwork, '#9ac3c2') + (full ? title + ' ' : '') + value + '</span>';
  }).join('');
}

function openDialog(name, content) {
  dialog = name;
  overlay.innerHTML = content;
  overlay.hidden = false;
  keys.clear();
  cancelArming();
  overlay.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
}

function closeDialog() {
  if (dialog === 'result') return;
  if (isPaused()) audio.setPaused(false);
  dialog = '';
  overlay.hidden = true;
  overlay.replaceChildren();
  shopSnapshot = '';
}

function openControls(fromPause = false) {
  const body = '<div class="dialog-content">' + controls()
    + '<p class="controls-tip">Für gerichtete Programs mit der Maus zielen und die Taste drücken. Alternativ unten ein Program auswählen und aufs Feld klicken.</p>'
    + '<div class="dialog-actions"><button class="button primary" data-action="' + (fromPause ? 'pause' : 'close') + '">Zurück</button></div></div>';
  openDialog(fromPause ? 'controls-pause' : 'controls', modal('Steuerung', body));
}

function openSettings() {
  openDialog('settings', modal('Einstellungen', '<div class="dialog-content">' + volumeControls(volumes)
    + '<div class="dialog-actions"><button class="button primary" data-action="close">Fertig</button></div></div>'));
}

function openPause() {
  if (!game || game.winner) return;
  audio.setPaused(true);
  const controlsButton = '<button class="button" data-action="pause-controls">' + icon('help') + 'Steuerung</button>';
  const recapButton = game.recap.length ? '<button class="button" data-action="recap">Schadensbericht</button>' : '';
  const menuButton = game.mode === 'practice' ? '<button class="button" data-action="menu">Zum Hauptmenü</button>' : '';
  openDialog('pause', modal('Pause', '<div class="dialog-content"><h3>Lautstärke</h3>' + volumeControls(volumes)
    + '<div class="dialog-actions"><button class="button primary" data-action="close">Fortsetzen</button>' + controlsButton + recapButton + menuButton + '</div></div>'));
}

function showNotice(message, denied = false) {
  const notice = get('notice');
  notice.textContent = message;
  notice.classList.toggle('denied', denied);
  notice.hidden = false;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, denied ? 2400 : 2000);
}

function setCallout(message, duration = 2700) {
  const callout = get('callout');
  callout.querySelector('span').textContent = message;
  callout.hidden = false;
  window.clearTimeout(calloutTimer);
  if (duration > 0) calloutTimer = window.setTimeout(() => { callout.hidden = true; }, duration);
}

function cancelArming() {
  if (!armedProgram) return;
  programControls.get(armedProgram)?.classList.remove('armed');
  armedProgram = null;
  renderer?.setAim?.(null);
  get('callout').hidden = true;
}

function start(mode) {
  game = new Game(mode);
  menu.hidden = true;
  arena.hidden = false;
  try {
    renderer ||= new ArenaRenderer(canvas);
  } catch (error) {
    console.error(error);
    game = null;
    menu.hidden = false;
    arena.hidden = true;
    const fatal = get('fatal');
    fatal.textContent = 'Die Hochleitung konnte nicht geladen werden. WebGL 2 im Browser aktivieren und die Seite neu laden.';
    fatal.hidden = false;
    return;
  }
  resultShown = false;
  renderer.centerOnPlayer();
  target = latestPointer = null;
  get('practice-tools').hidden = mode !== 'practice';
  get('mode-label').textContent = mode === 'practice' ? 'ÜBUNG' : 'HOCHLEITUNG';
  get('notice').hidden = true;
  get('target').hidden = true;
  get('defeat-prompt').hidden = true;
  get('uplink-progress').hidden = true;
  get('floating').replaceChildren();
  pings.length = 0;
  shopTab = 'program';
  shopFocus = 'bolt';
  audio.setPaused(false);
  audio.setScene(mode);
  audio.cue(mode === 'practice' ? 'practice_start' : 'match_start');
  closeDialog();
  setCallout(mode === 'practice' ? 'Übungsbetrieb · In der Werkstatt sind alle Stufen verfügbar.' : 'Werkstatt freigegeben · Öffnen mit P');
  refreshHUD();
  lastFrame = performance.now();
}

function backToMenu() {
  audio.setScene('menu');
  audio.setPaused(false);
  game = null;
  resultShown = false;
  dialog = '';
  closeDialog();
  cameraDrag = latestPointer = target = null;
  menu.hidden = false;
  arena.hidden = true;
  menu.querySelector('[data-action="start-match"]').focus({ preventScroll: true });
}

function whereToShop() {
  if (game.mode === 'practice') return 'Übung · Kauf überall möglich';
  if (!game.player.alive) return 'Kauf während des Wiederaufbaus möglich';
  if (game.inBase('player')) return 'Kaltnetz-Basis · Kauf möglich';
  return 'Kauf in der eigenen Basis oder während des Wiederaufbaus';
}

function shopItems() {
  return shopTab === 'augment' ? AUGMENTS : PROGRAMS;
}

function card(item) {
  const state = game.purchaseState('player', item.id);
  const tier = game.player.tiers[item.id] ?? 0;
  const reason = state.reason || item.tiers[tier]?.description || '';
  const price = state.price === null ? '—' : displayNumber(state.price);
  const color = item.id === 'override' ? '#f4abfc' : '#b7f2de';
  return '<button class="shop-card' + (shopFocus === item.id ? ' selected' : '') + (state.ok ? '' : ' unavailable')
    + '" type="button" data-select-item="' + item.id + '" title="' + reason + '" aria-pressed="' + (shopFocus === item.id)
    + '"><span class="shop-swatch">' + icon(item.id, color) + '</span><strong class="shop-name">' + item.name
    + '</strong><span class="shop-card-info"><span>' + tier + ' / ' + item.tiers.length + '</span><b>' + price + '</b></span>'
    + '<span class="reason">' + reason + '</span></button>';
}

function detail(item) {
  const state = game.purchaseState('player', item.id);
  const level = game.player.tiers[item.id] ?? 0;
  const classLabel = item.kind === 'augment' ? 'Augment' : 'Program · ' + item.key;
  const tiers = item.tiers.map((tier, index) => '<li class="' + (index < level ? 'owned' : index === level ? 'next' : '') + '"><small>Stufe ' + (index + 1)
    + '</small><span>' + tier.description + '</span><strong>' + (index < level ? icon('check') : displayNumber(tier.price) + ' C') + '</strong></li>').join('');
  const buttonText = state.price === null ? 'Vollständig aufgerüstet' : 'Stufe ' + state.tier + ' kaufen · ' + displayNumber(state.price) + ' Credits';
  return '<div class="detail-title"><div class="detail-graphic">' + icon(item.id, item.id === 'override' ? '#f4abfc' : '#b7f2de') + '</div><div><h3>'
    + item.name + '</h3><p>' + classLabel + ' · Stufe ' + level + ' / ' + item.tiers.length + '</p></div></div>'
    + '<p class="detail-desc">' + item.description + '</p><ol class="tier-list">' + tiers + '</ol>'
    + '<div class="shop-buy-row"><button class="button primary" data-buy="' + item.id + '" aria-disabled="' + !state.ok + '">'
    + icon('credits', state.ok ? '#132822' : '#a3b2ad') + buttonText + '</button><span class="buy-reason">' + (state.reason || '') + '</span></div>';
}

function refreshShop(force = false) {
  const inBase = game.inBase('player');
  const snapshot = [game.player.credits, game.player.alive, inBase, shopTab, shopFocus, Object.values(game.player.tiers).join(',')].join('/');
  if (!force && snapshot === shopSnapshot) return;
  shopSnapshot = snapshot;
  const content = get('shop-content');
  const focus = document.activeElement;
  const focusedSelector = focus?.dataset.buy ? '[data-buy="' + focus.dataset.buy + '"]'
    : focus?.dataset.selectItem ? '[data-select-item="' + focus.dataset.selectItem + '"]'
    : focus?.dataset.tab ? '[data-tab="' + focus.dataset.tab + '"]' : '';
  const funds = game.mode === 'practice' ? '∞' : displayNumber(game.player.credits);
  const allowed = game.mode === 'practice' || !game.player.alive || inBase;
  content.innerHTML = '<div class="shop-headline"><span class="shop-where' + (allowed ? ' allowed' : '') + '">' + whereToShop() + '</span><span class="shop-funds">'
    + icon('credits', '#f6ce86') + funds + ' Credits</span></div><div class="shop-body"><div class="shop-inventory">'
    + '<div class="shop-tabs"><button class="shop-tab' + (shopTab === 'program' ? ' active' : '') + '" data-tab="program">Programs</button>'
    + '<button class="shop-tab' + (shopTab === 'augment' ? ' active' : '') + '" data-tab="augment">Augments</button></div><div class="shop-grid">'
    + shopItems().map(card).join('') + '</div></div><div class="shop-detail">' + detail(ITEM_BY_ID[shopFocus]) + '</div></div>'
    + '<div class="shop-statline">' + statLine(game.player.stats, true) + '</div>';
  if (focusedSelector) content.querySelector(focusedSelector)?.focus({ preventScroll: true });
}

function openShop() {
  if (!game || game.winner) return;
  if (dialog === 'shop') {
    closeDialog();
    return;
  }
  if (dialog === 'pause' || dialog === 'controls-pause') return;
  openDialog('shop', modal('Werkstatt', '<div id="shop-content"></div>', 'shop-dialog'));
  audio.cue('shop_open');
  refreshShop(true);
}

function unitName(unit) {
  if (unit.kind === 'operative') return 'Operative · ' + LABELS[unit.side];
  if (unit.kind === 'drone') return roleNames[unit.variant] || 'Drone';
  return LABELS[unit.variant] || LABELS.core;
}

function describeSource(event) {
  const [id, tier] = event.item?.split(':') ?? [];
  if (id && ITEM_BY_ID[id]) return ITEM_BY_ID[id].name + ' · Stufe ' + tier;
  return ({
    basic_attack: 'Standardangriff', drone: 'Drone-Angriff', defense_node: 'Defense Node', core: 'Core',
  })[event.source] ?? 'Angriff';
}

function openRecap() {
  if (!game?.recap.length) return;
  const fromPause = dialog === 'pause';
  const recap = game.recap.filter(entry => (entry.amount ?? 0) > 0 || (entry.absorbed ?? 0) > 0);
  const total = recap.reduce((value, entry) => value + entry.amount, 0);
  const rows = recap.map(event => {
    const [label, color] = DAMAGE[event.damage_type] || ['', '#dcece9'];
    return '<div class="recap-row"><time>' + clock(event.t) + '</time><span>' + (event.attackerLabel || 'Angriff')
      + '</span><span>' + describeSource(event) + '</span><strong style="--tone:' + color + '">' + displayNumber(event.amount) + ' ' + label + '</strong></div>';
  }).join('');
  openDialog(fromPause ? 'recap-pause' : 'recap', modal('Schadensbericht', '<div class="dialog-content"><div class="recap-intro"><span>'
    + (game.player.alive ? 'Letzter Ausfall' : 'Operative ausgefallen') + '</span><b>' + displayNumber(total) + ' Integrity verloren</b></div><div class="recap-list">'
    + rows + '</div><div class="dialog-actions"><button class="button primary" data-action="' + (fromPause ? 'pause' : 'close') + '">Zurück</button>'
    + (fromPause ? '' : '<button class="button" data-action="shop">Werkstatt öffnen</button>') + '</div></div>', 'recap-dialog'));
  get('overlay').querySelector('.recap-list').scrollTop = 0;
}

function showResult() {
  resultShown = true;
  audio.setScene('result');
  const victory = game.winner === 'player';
  const title = victory ? 'Sieg' : 'Niederlage';
  const outcome = victory ? 'Kaltnetz hält die Leitung' : 'Rotvolt hält die Leitung';
  const body = '<div class="result-content"><div class="result-symbol">' + icon('core', victory ? '#a9f7d6' : '#ff9b8b') + '</div><p>' + outcome
    + '</p><h2>' + title + '</h2><div class="result-stats"><span><small>Sieger</small>' + LABELS[game.winner]
    + '</span><span><small>Gefecht</small>' + clock(game.time) + '</span></div><div class="dialog-actions">'
    + '<button class="button primary" data-action="download">' + icon('download', '#142b26') + 'Ereignisse laden</button>'
    + '<button class="button" data-action="menu">Zum Hauptmenü</button></div></div>';
  openDialog('result', '<section role="dialog" aria-modal="true" aria-label="' + title + '" class="dialog result-dialog'
    + (victory ? '' : ' loss') + '">' + body + '</section>');
}

function download() {
  if (!game) return;
  const log = game.exportLog();
  const url = URL.createObjectURL(new Blob([JSON.stringify(log, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nachtleitung-' + (game.mode === 'practice' ? 'uebung' : 'gefecht') + '-' + log.started_at.replace(/[:.]/g, '-') + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showNumber(detail, label, color, height = 2.6) {
  if (pings.length >= 34) pings.shift().element.remove();
  const element = document.createElement('span');
  element.className = 'float-number';
  element.style.setProperty('--tone', color);
  if (detail.amount > 0) {
    element.textContent = displayNumber(detail.amount);
    if (game.mode === 'practice') {
      const type = document.createElement('small');
      type.textContent = label;
      element.append(type);
    }
  } else element.textContent = label;
  get('floating').append(element);
  const drift = ((pings.length * 11) % 23) - 11;
  pings.push({ x: detail.x, y: detail.y, height, element, age: 0, drift });
}

function processCues() {
  for (const cue of game.cues.splice(0)) {
    audio.cue(cue.name, { ...cue, listenerX: game.player.x, winner: game.winner });
    if (cue.name === 'hit' && Math.abs(cue.x - game.player.x) < 62) {
      const [type, color] = DAMAGE[cue.damageType] || ['Schaden', '#e6f6ef'];
      if (cue.amount > 0 && (game.mode === 'practice' || cue.attacker === 'player' || cue.target === 'player')) {
        const unit = game.unitById.get(cue.target);
        showNumber(cue, type, color, unit?.kind === 'drone' ? 1.8 : unit?.kind === 'node' || unit?.kind === 'core' ? 4.9 : 2.8);
      }
    } else if (cue.name === 'blocked' && Math.abs(cue.x - game.player.x) < 62) {
      showNumber(cue, 'GESCHÜTZT', '#d3e4e9', 4.1);
    } else if (cue.name === 'node_destroyed') {
      const unit = game.unitById.get(cue.target);
      setCallout(LABELS[cue.side] + ' · ' + (LABELS[unit?.variant] || 'Defense Node') + ' gefallen');
    } else if (cue.side === 'player') {
      switch (cue.name) {
        case 'purchase':
          showNotice(ITEM_BY_ID[cue.item].name + ' · Stufe ' + cue.tier + ' installiert');
          break;
        case 'purchase_denied':
        case 'program_denied':
          showNotice(cue.reason, true);
          break;
        case 'death':
          if (!dialog && game.recap.length) openRecap();
          break;
        case 'respawn':
          renderer.centerOnPlayer();
          showNotice('Operative wieder einsatzbereit');
          break;
        case 'uplink_interrupted':
          showNotice('Uplink unterbrochen · ' + cue.reason, true);
          break;
        case 'uplink_arrived':
          renderer.centerOnPlayer();
          showNotice('Uplink abgeschlossen · Basis erreicht');
          break;
        case 'reset':
          showNotice('Ausrüstung zurückgesetzt');
          break;
      }
    }
  }
}

function updateNumbers(dt) {
  for (let index = pings.length - 1; index >= 0; index--) {
    const ping = pings[index];
    ping.age += dt;
    if (ping.age >= 0.96) {
      ping.element.remove();
      pings.splice(index, 1);
      continue;
    }
    const screen = renderer.project?.(ping.x, ping.y, ping.height);
    if (!screen) continue;
    ping.element.style.transform = 'translate3d(' + Math.round(screen.x + ping.drift - 12) + 'px,'
      + Math.round(screen.y - 8 - ping.age * 45) + 'px,0)';
    ping.element.style.opacity = Math.min(1, (1 - ping.age / 0.96) * 2.6);
  }
}

function setTarget(unit) {
  const id = unit?.id ?? null;
  const previous = target?.id ?? null;
  target = unit || null;
  if (id === previous) return;
  renderer.setHover?.(id);
  canvas.classList.toggle('attackable', !!unit && unit.side === 'bot');
  const readout = get('target');
  readout.hidden = !unit;
  if (!unit) return;
  const protectedStructure = (unit.kind === 'node' || unit.kind === 'core') && !unit.vulnerable;
  readout.innerHTML = icon(protectedStructure ? 'lock' : 'target') + unitName(unit)
    + (protectedStructure ? ' <b>GESCHÜTZT</b>' : '');
}

function worldPoint() {
  if (!latestPointer) return null;
  return renderer.pick(latestPointer.x, latestPointer.y, game);
}

function updateAim() {
  if (!armedProgram) return;
  const point = worldPoint();
  if (!point) return;
  const item = ITEM_BY_ID[armedProgram];
  const tier = item.tiers[(game.player.tiers[armedProgram] || 1) - 1];
  const dx = point.x - game.player.x;
  const dy = point.y - game.player.y;
  const factor = Math.min(1, (tier.range || 1) / Math.max(0.001, Math.hypot(dx, dy)));
  const color = armedProgram === 'override' ? '#f8a7fd' : '#7debf4';
  renderer.setAim?.(game.player.x + dx * factor, game.player.y + dy * factor, tier.radius || 0.65, color);
}

function castProgram(id, point = worldPoint()) {
  const fallbackSide = game.player.side === 'player' ? 1 : -1;
  const x = point?.x ?? game.player.x + 7 * fallbackSide;
  const y = point?.y ?? game.player.y;
  cancelArming();
  game.cast('player', id, x, y, point?.unit?.id);
}

function selectProgram(id) {
  const unit = game.player;
  if (id === 'uplink' || id === 'shield' || !unit.tiers[id] || (unit.cooldowns[id] ?? 0) > 0 || !unit.alive || unit.casting) {
    castProgram(id);
    return;
  }
  if (armedProgram === id) {
    cancelArming();
    return;
  }
  cancelArming();
  armedProgram = id;
  programControls.get(id).classList.add('armed');
  setCallout(ITEM_BY_ID[id].name + ' · Linksklick zum Auslösen · Esc zum Abbrechen', 0);
  updateAim();
}

function drawRadar() {
  const w = radar.width;
  const h = radar.height;
  const ctx = radarContext;
  const mapX = x => 15 + (x - FIELD.left) / (FIELD.right - FIELD.left) * (w - 30);
  const mapY = y => h / 2 + y * 2;
  ctx.fillStyle = '#0f1c24';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#244039';
  ctx.fillRect(15, 18, w / 2 - 15, h - 36);
  ctx.fillStyle = '#3c252a';
  ctx.fillRect(w / 2, 18, w / 2 - 15, h - 36);
  ctx.strokeStyle = '#9ab2b44f';
  ctx.lineWidth = 2;
  ctx.strokeRect(15, 18, w - 30, h - 36);
  ctx.beginPath();
  ctx.moveTo(15, h / 2);
  ctx.lineTo(w - 15, h / 2);
  ctx.moveTo(w / 2, 18);
  ctx.lineTo(w / 2, h - 18);
  ctx.stroke();
  for (const unit of game.units) {
    if (!unit.alive) continue;
    ctx.fillStyle = unit.side === 'player' ? '#a9f7d6' : '#ff9b8b';
    const x = mapX(unit.x);
    const y = mapY(unit.y);
    if (unit.kind === 'drone') {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    } else {
      const radius = unit.kind === 'core' ? 7 : unit.kind === 'operative' ? 6 : 5;
      ctx.beginPath();
      if (unit.kind === 'operative' && unit.side === 'player') ctx.arc(x, y, radius, 0, Math.PI * 2);
      else {
        ctx.moveTo(x, y - radius);
        ctx.lineTo(x + radius, y);
        ctx.lineTo(x, y + radius);
        ctx.lineTo(x - radius, y);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  const markerX = mapX(renderer.cameraLocked === false && Number.isFinite(renderer.cameraX) ? renderer.cameraX : game.player.x);
  ctx.strokeStyle = '#d9eee9b8';
  ctx.strokeRect(markerX - 42, h / 2 - 23, 84, 46);
}

let lastStatLine = '';
function refreshHUD() {
  const player = game.player;
  get('clock').textContent = clock(game.time);
  get('wave').textContent = game.mode === 'practice' ? 'ÜBUNG' : 'WELLE ' + game.wave;
  get('credits').querySelector('b').textContent = game.mode === 'practice' ? '∞' : displayNumber(player.credits);
  const values = [
    ['hp', player.hp, player.maxHp, player.shield > 0 ? ' + ' + Math.ceil(player.shield) : ''],
    ['bw', player.bw, player.maxBw, ''],
  ];
  for (const [id, current, max, extra] of values) {
    const label = get(id);
    label.textContent = Math.ceil(current) + ' / ' + Math.ceil(max) + extra;
    label.closest('.resource').style.setProperty('--amount', Math.max(0, Math.min(100, 100 * current / max)) + '%');
  }
  const stats = statLine(player.stats);
  if (stats !== lastStatLine) {
    get('stats').innerHTML = stats;
    lastStatLine = stats;
  }
  const inBase = game.inBase('player');
  const base = get('base-status');
  base.textContent = inBase ? 'In der Basis' : 'Außerhalb der Basis';
  base.classList.toggle('ready', inBase);
  get('camera-status').textContent = renderer.cameraLocked === false ? 'Freie Kamera' : 'Kamera folgt';
  app.querySelector('.shop-toggle').classList.toggle('available', game.mode === 'practice' || inBase || !player.alive);

  for (const item of PROGRAMS) {
    const element = programControls.get(item.id);
    const tier = player.tiers[item.id] ?? 0;
    const cooldown = player.cooldowns[item.id] ?? 0;
    const spec = item.tiers[tier - 1];
    element.classList.toggle('locked', !tier);
    element.classList.toggle('cooling', cooldown > 0.03);
    element.classList.toggle('starved', Boolean(spec && player.bw < spec.cost));
    element.title = item.name + ' · ' + (tier ? 'Stufe ' + tier + ' · ' + spec.description : 'In der Werkstatt freischalten');
    element.style.setProperty('--cooldown', (spec ? 100 * cooldown / spec.cooldown : 0) + '%');
    element.querySelector('.slot-count').textContent = cooldown > 0.03 ? Math.ceil(cooldown) : '';
    element.querySelectorAll('.slot-tier i').forEach((pip, index) => pip.classList.toggle('filled', index < tier));
  }
  for (const marker of get('hud').querySelectorAll('[data-structure]')) {
    const [side, part] = marker.dataset.structure.split(':');
    const structure = game.structures[side][part];
    marker.classList.toggle('protected', structure.alive && !structure.vulnerable);
    marker.classList.toggle('destroyed', !structure.alive);
    const state = !structure.alive ? 'Zerstört' : structure.vulnerable ? 'Angreifbar' : 'Geschützt';
    marker.title = LABELS[side] + ' · ' + LABELS[part] + ' · ' + state + ' · ' + Math.ceil(100 * structure.hp / structure.maxHp) + ' %';
    marker.style.setProperty('--hp', (100 * structure.hp / structure.maxHp) + '%');
  }

  const casting = get('uplink-progress');
  casting.hidden = player.casting?.id !== 'uplink';
  if (!casting.hidden) casting.style.setProperty('--progress', (100 * (1 - player.casting.remaining / player.casting.total)) + '%');
  const prompt = get('defeat-prompt');
  prompt.hidden = player.alive;
  if (!player.alive) prompt.querySelector('span:not(.icon)').textContent = 'Operative ausgefallen · ' + Math.ceil(player.respawn) + ' s';
  if (target && !target.alive) setTarget(null);
  if (dialog === 'shop') refreshShop();
  drawRadar();
}

const isPaused = () => dialog === 'pause' || dialog === 'controls-pause' || dialog === 'recap-pause';

app.addEventListener('pointerdown', unlockAudio, { once: true });
app.addEventListener('input', event => {
  const channel = event.target.dataset.volume;
  if (!channel) return;
  volumes[channel] = Number(event.target.value) / 100;
  event.target.nextElementSibling.textContent = event.target.value + ' %';
  audio.setVolumes(volumes);
  try { localStorage.setItem(volumeKey, JSON.stringify(volumes)); } catch {}
});

app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  unlockAudio();
  const { action, buy, selectItem, tab, program } = button.dataset;
  if (action !== 'start-match' && action !== 'start-practice' && !buy) audio.cue('ui_click');
  if (selectItem) {
    shopFocus = selectItem;
    refreshShop(true);
    return;
  }
  if (tab) {
    shopTab = tab;
    shopFocus = shopItems()[0].id;
    refreshShop(true);
    return;
  }
  if (buy) {
    game.buy('player', buy);
    refreshHUD();
    return;
  }
  if (program) {
    selectProgram(program);
    return;
  }
  switch (action) {
    case 'audio': break;
    case 'start-match': start('match'); break;
    case 'start-practice': start('practice'); break;
    case 'settings': openSettings(); break;
    case 'controls': openControls(); break;
    case 'pause-controls': openControls(true); break;
    case 'pause': openPause(); break;
    case 'shop': openShop(); break;
    case 'center': renderer.centerOnPlayer(); break;
    case 'close':
      if (dialog === 'recap-pause' || dialog === 'controls-pause') openPause();
      else closeDialog();
      break;
    case 'menu': backToMenu(); break;
    case 'download': download(); break;
    case 'recap': openRecap(); break;
    case 'spawn-player': game.spawnPractice('player'); break;
    case 'spawn-bot': game.spawnPractice('bot'); break;
    case 'reset-practice': game.resetPractice(); refreshHUD(); break;
  }
});

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  unlockAudio();
  const key = event.key;
  const lower = key.toLowerCase();
  if (key === 'Escape' && !event.repeat) {
    if (armedProgram) cancelArming();
    else if (dialog === 'recap-pause' || dialog === 'controls-pause') openPause();
    else if (dialog) closeDialog();
    else if (game && !game.winner) openPause();
    return;
  }
  if (!game || game.winner || event.target.tagName === 'INPUT') return;
  if (lower === 'p' && !event.repeat) {
    event.preventDefault();
    openShop();
    return;
  }
  if (dialog) return;
  if (key === ' ') {
    event.preventDefault();
    renderer.centerOnPlayer();
    return;
  }
  if (directionalKeys.has(key)) {
    keys.add(key);
    event.preventDefault();
    return;
  }
  if (keyPrograms[lower] && !event.repeat) {
    event.preventDefault();
    castProgram(keyPrograms[lower]);
  }
});
document.addEventListener('keyup', event => keys.delete(event.key));
window.addEventListener('blur', () => { keys.clear(); cameraDrag = null; });

canvas.addEventListener('contextmenu', event => {
  event.preventDefault();
  if (!game || dialog || game.winner) return;
  unlockAudio();
  const point = renderer.pick(event.clientX, event.clientY, game);
  if (!point) return;
  latestPointer = { x: event.clientX, y: event.clientY };
  cancelArming();
  if (point.unit?.side === 'bot' && point.unit.alive) game.attack('player', point.unit.id);
  else if (game.move('player', point.x, point.y)) renderer.setMoveMarker?.(point.x, point.y);
});

canvas.addEventListener('pointerdown', event => {
  if (!game || dialog || game.winner) return;
  if (event.button === 0 && armedProgram) {
    castProgram(armedProgram, renderer.pick(event.clientX, event.clientY, game));
  } else if (event.button === 1) {
    event.preventDefault();
    cameraDrag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', event => {
  if (!game || dialog || game.winner) return;
  latestPointer = { x: event.clientX, y: event.clientY };
  if (cameraDrag) {
    renderer.pan(cameraDrag.x - event.clientX, cameraDrag.y - event.clientY);
    cameraDrag = latestPointer;
  } else {
    const point = worldPoint();
    setTarget(point?.unit);
    updateAim();
  }
});
canvas.addEventListener('pointerup', () => { cameraDrag = null; });
canvas.addEventListener('pointercancel', () => { cameraDrag = null; });
canvas.addEventListener('pointerleave', () => {
  if (game && !cameraDrag) setTarget(null);
});
radar.addEventListener('pointerdown', event => {
  if (!game || dialog || game.winner) return;
  const bounds = radar.getBoundingClientRect();
  const percent = ((event.clientX - bounds.left) / bounds.width - 15 / radar.width) / (1 - 30 / radar.width);
  renderer.focusAt?.(FIELD.left + percent * (FIELD.right - FIELD.left));
});

function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (timestamp - lastFrame) / 1000));
  lastFrame = timestamp;
  if (!game) return;
  const paused = isPaused();
  if (!paused && !game.winner) {
    const horizontal = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const vertical = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    if (horizontal || vertical) renderer.pan(horizontal * 820 * dt, vertical * 590 * dt);
    game.tick(dt * verificationRate);
  }
  if (!paused && !resultShown) {
    renderer.render(game, dt);
    processCues();
    updateNumbers(dt);
    if (timestamp >= refreshAt || game.winner) {
      refreshHUD();
      refreshAt = timestamp + 95;
    }
    if (game.winner) showResult();
  }
}

if (new URLSearchParams(location.search).get('verify') === '1') {
  Object.defineProperty(window, 'nachtleitung', { value: {
    get game() { return game; },
    get renderer() { return renderer; },
    get audio() { return audio; },
    setRate(rate) { verificationRate = rate; },
  } });
}
requestAnimationFrame(frame);
