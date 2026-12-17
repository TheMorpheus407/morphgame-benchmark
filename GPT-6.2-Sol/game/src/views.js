import { PROGRAMS } from './items.js';
import { icon } from './icons.js';

export const LABELS = {
  player: 'Kaltnetz',
  bot: 'Rotvolt',
  outer: 'Äußerer Defense Node',
  middle: 'Mittlerer Defense Node',
  inner: 'Innerer Defense Node',
  core: 'Core',
};
export const DAMAGE = { kinetic: ['Kinetic', '#f4c377'], tech: ['Tech', '#7debf4'], override: ['Override', '#f8a7fd'] };
export const STATS = [
  ['weaponPower', 'Weapon Power', 'weapon'], ['compute', 'Compute', 'compute'],
  ['plating', 'Plating', 'plating'], ['firewall', 'Firewall', 'firewall'],
  ['fireRate', 'Fire Rate', 'fireRate'], ['range', 'Reichweite', 'range'],
  ['mobility', 'Mobility', 'mobility'], ['healthRegen', 'Integrity / s', 'regen'],
  ['bandwidthRegen', 'Bandwidth / s', 'bandregen'],
];
const controlRows = [
  ['Rechtsklick', 'Bewegen / angreifen'], ['Q W E R F T', 'Programs'],
  ['B', 'Uplink'], ['P', 'Werkstatt'], ['Leertaste', 'Kamera zentrieren'],
  ['Pfeiltasten', 'Kamera verschieben'], ['Esc', 'Pause'],
];
const displayKeys = key => key.includes(' ') ? key.split(' ').map(k => '<kbd>' + k + '</kbd>').join('') : '<kbd>' + key + '</kbd>';

export function controls() {
  return '<dl class="bindings">' + controlRows.map(([key, label]) => '<div><dt>' + label + '</dt><dd>' + displayKeys(key) + '</dd></div>').join('') + '</dl>';
}

function programSlot(program) {
  const color = program.id === 'override' ? '#f7abfa' : program.id === 'uplink' ? '#9af4c7' : '#a9e5f5';
  return '<button class="program-slot locked" data-program="' + program.id + '" aria-label="' + program.name
    + '" title="' + program.name + ' · ' + program.description + '" type="button"><span class="slot-fill"></span>'
    + icon(program.id, color) + '<span class="slot-key">' + program.key + '</span><span class="slot-count"></span>'
    + '<span class="slot-tier"><i></i><i></i><i></i></span></button>';
}

function structures(side, order) {
  return '<div class="structure-side ' + side + '"><span class="faction">' + LABELS[side] + '</span><div class="structure-icons">'
    + order.map(part => '<span class="structure-unit" data-structure="' + side + ':' + part + '" aria-label="' + LABELS[part] + '">'
      + icon(part === 'core' ? 'core' : 'node', side === 'player' ? '#96f6d1' : '#ff9d90') + '<i></i></span>').join('') + '</div></div>';
}

export function appView() {
  return `
<section class="menu-screen" id="menu">
  <div class="key-art"></div><div class="key-shade"></div><div class="menu-grain"></div>
  <header class="menu-header">
    <div class="brand"><span class="brand-mark"></span><span>NACHTLEITUNG</span></div>
    <div class="header-tools">
      <button class="quiet" data-action="audio">${icon('sound')}<span>Ton aktivieren</span></button>
      <button class="quiet" data-action="settings">${icon('settings')}<span>Einstellungen</span></button>
    </div>
  </header>
  <div class="hero">
    <div class="hero-tag"><i></i> EINZELSPIELER <b></b> 1 GEGEN 1</div>
    <h1 aria-label="NACHTLEITUNG"><span>NACHT</span><span>LEITUNG</span></h1>
    <p class="hero-copy">Zwei Bezirke. Eine Leitung.<br>Rüste deinen Operative auf und durchbrich den feindlichen Core.</p>
    <div class="hero-actions">
      <button class="button primary" data-action="start-match">${icon('match', '#102522')}<span>Gefecht starten</span>${icon('arrow', '#102522')}</button>
      <button class="button secondary" data-action="start-practice">${icon('lab')}<span>Übungsmodus</span>${icon('arrow')}</button>
    </div>
  </div>
  <footer class="menu-footer">
    <div class="menu-location"><i></i><span>Trennstelle · Hochleitung</span></div>
    <button class="quiet" data-action="controls">${icon('help')}<span>Steuerung</span></button>
  </footer>
</section>
<section class="arena" id="arena" hidden>
  <canvas id="field" aria-label="Spielfeld der Trennstelle"></canvas>
  <div id="floating" class="floating" aria-hidden="true"></div>
  <div class="hud" id="hud">
    <header class="hud-head">
      <div class="match-ident"><span class="brand-mark"></span><div><strong>TRENNSTELLE</strong><span id="mode-label">HOCHLEITUNG</span></div></div>
      <div class="structure-board">
        ${structures('player', ['core', 'inner', 'middle', 'outer'])}
        <div class="clock"><span id="clock">00:00</span><small id="wave">WELLE 0</small></div>
        ${structures('bot', ['outer', 'middle', 'inner', 'core'])}
      </div>
      <div class="hud-actions">
        <button class="button small shop-toggle" data-action="shop">${icon('shop')}<span>Werkstatt</span><kbd>P</kbd></button>
        <button class="button small square" data-action="pause" aria-label="Pause" title="Pause (Esc)">${icon('pause')}</button>
      </div>
    </header>
    <div class="match-callout" id="callout" hidden><i></i><span></span></div>
    <div class="target-readout" id="target" hidden></div>
    <div class="notice" id="notice" role="status" hidden></div>
    <section class="practice-tools" id="practice-tools" hidden>
      <div class="practice-heading">${icon('lab')} Übung</div>
      <button data-action="spawn-bot" class="quiet">Feindliche Drones einsetzen</button>
      <button data-action="spawn-player" class="quiet">Verbündete Drones einsetzen</button>
      <button data-action="reset-practice" class="quiet">Ausrüstung zurücksetzen</button>
      <button data-action="download" class="quiet">${icon('download')} Ereignisse laden</button>
      <div class="practice-damage"><span>${DAMAGE.kinetic[0]}</span><span>${DAMAGE.tech[0]}</span><span>${DAMAGE.override[0]}</span></div>
    </section>
    <div class="uplink-progress" id="uplink-progress" hidden><span>Uplink</span><i><b></b></i></div>
    <div id="defeat-prompt" class="defeat-prompt" hidden>${icon('skull', '#ff9d90')}<span></span><button class="quiet" data-action="recap">Schadensbericht</button></div>
    <footer class="hud-bottom">
      <section class="operative-panel" aria-label="Status des Operative">
        <div class="status-portrait" aria-hidden="true"><i></i></div>
        <div class="status-detail">
          <div class="status-name"><span>OPERATIVE</span><strong id="credits">${icon('credits', '#f6ce86')} <b>650</b><small>Credits</small></strong></div>
          <div class="resource health"><i></i><div><b>Integrity</b><span id="hp"></span></div></div>
          <div class="resource bandwidth"><i></i><div><b>Bandwidth</b><span id="bw"></span></div></div>
          <div class="status-stats" id="stats"></div>
        </div>
      </section>
      <section class="program-panel" aria-label="Programs">
        <div class="program-caption" id="program-caption">PROGRAMS</div>
        <div class="program-list">${PROGRAMS.map(programSlot).join('')}</div>
        <div class="program-hint"><span><kbd>Rechtsklick</kbd> Bewegen / angreifen</span><button class="quiet" data-action="controls">Steuerung</button></div>
      </section>
      <section class="radar-panel" aria-label="Übersicht der Hochleitung">
        <div class="radar-head"><span>HOCHLEITUNG</span><button class="quiet" data-action="center" title="Kamera zentrieren (Leertaste)" aria-label="Kamera zentrieren">${icon('target')}</button></div>
        <canvas width="476" height="104" id="radar" title="Klicken, um die Kamera zu verschieben"></canvas>
        <div class="radar-foot"><span id="base-status">Basis</span><span id="camera-status">Kamera folgt</span></div>
      </section>
    </footer>
  </div>
</section>
<div id="overlay" class="overlay" hidden></div>
<div id="fatal" class="fatal" role="alert" hidden></div>`;
}

export function modal(title, body, className = '') {
  return `<section class="dialog ${className}" role="dialog" aria-modal="true" aria-label="${title}"><header class="dialog-header"><h2>${title}</h2><button class="button small square" data-action="close" aria-label="Schließen">${icon('close')}</button></header>${body}</section>`;
}

export function volumeControls(volumes) {
  return '<div class="volume-controls">' + [['music', 'Musik'], ['fx', 'Effekte'], ['voice', 'Stimme']].map(([key, label]) => {
    const volume = Math.round(volumes[key] * 100);
    return '<label><span>' + label + '</span><input type="range" min="0" max="100" value="' + volume + '" data-volume="' + key
      + '"><output>' + volume + ' %</output></label>';
  }).join('') + '</div>';
}
