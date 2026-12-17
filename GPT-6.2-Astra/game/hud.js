import { icon, logo } from './icons.js';
import { items } from './config.js';
import { time, number, roman, laneMap, statLabels, sourceName, actorName } from './panels.js';
const programs = items.filter((i) => i.kind === 'program');
const $ = (id) => document.getElementById(id);
let hudCache = {};
function set(id, value) {
  if (hudCache[id] !== value) {
    $(id).textContent = value;
    hudCache[id] = value;
  }
}
function html(id, value) {
  if (hudCache[id] !== value) {
    $(id).innerHTML = value;
    hudCache[id] = value;
  }
}
export function buildHUD(g) {
  hudCache = {};
  $('hud').innerHTML =
    `<div class="match-location hud-panel"><span class="mini-logo">${logo}</span><div><span class="hud-caption">SEKTOR 07</span><b>Nullkanal</b></div></div>
  <div class="scoreboard hud-panel"><div class="side-ledger allied"><div class="side-name">EIGENE LINIE</div><div id="ownBuildings" class="sockets"></div></div><div class="clock"><span id="matchTime">00:00</span><small id="wave"></small></div><div class="side-ledger hostile"><div class="side-name">FEINDLICHE LINIE</div><div id="enemyBuildings" class="sockets"></div></div></div>
  <div class="game-options"><button class="hud-panel hud-shortcut" data-action="guide" title="Feldhandbuch">${icon('book', 17)}</button><button class="hud-panel hud-shortcut" data-action="pause" title="Pause (Esc)">${icon('pause', 15)}<kbd>Esc</kbd></button></div>
  ${g.mode === 'practice' ? `<aside class="practice-tools hud-panel"><span class="hud-caption">TRAININGSAREAL</span><button data-action="spawn">${icon('target', 16)} Feindliche Drones</button><button data-action="spawnAlly">${icon('cube', 16)} Eigene Drones</button><button data-action="reset">${icon('reset', 16)} Ausrüstung zurücksetzen</button><button data-action="download">${icon('download', 16)} Protokoll</button></aside>` : ''}
  <div class="map-hud hud-panel"><div class="map-hdr"><span class="hud-caption">SEKTORKARTE</span><button data-action="snap" title="Kamera zentrieren (Leertaste)">${icon('target', 15)}</button></div><button class="hud-map" id="hudMap" aria-label="Position auf der Sektorkarte ansehen"></button></div>
  <div class="actiondeck hud-panel"><div class="operative"><div class="portrait"></div><div class="identity"><div class="identity-title"><b>Operative</b><button data-action="stats" title="Werte anzeigen (C)">${icon('bars', 13)}</button></div><div class="meter hp"><i id="hpBar"></i><strong id="hpVal"></strong></div><div class="meter bw"><i id="mpBar"></i><strong id="mpVal"></strong></div></div></div>
  <div class="program-deck">${programs.map((p) => `<button data-program="${p.id}" data-tip="${p.id}" id="slot-${p.id}" class="ability ${p.id}" aria-label="${p.name} (${p.key})"><small>${p.key}</small>${icon(p.id, 25)}<b></b><em></em></button>`).join('')}</div><button class="shopbtn" data-action="shop"><span>${icon('credits', 17)} <b id="credits"></b></span><span>Arsenal <kbd>P</kbd></span></button></div>
  <div id="channel"></div><div id="statbox" class="hud-panel" hidden></div><div id="aimhint" hidden></div>`;
  updateHUD(g, true);
}
export function updateHUD(g, force = false) {
  const h = g.player;
  set('matchTime', time(g.t));
  set('wave', g.mode === 'practice' ? 'TRAINING' : 'WELLE ' + String(g.wave).padStart(2, '0'));
  set('credits', number(h.credits));
  set('hpVal', Math.ceil(h.hp) + ' / ' + Math.ceil(h.maxHp) + ' Integrity');
  set('mpVal', Math.floor(h.mp) + ' / ' + Math.ceil(h.maxMp) + ' Bandwidth');
  $('hpBar').style.transform = 'scaleX(' + Math.max(0, h.hp / h.maxHp) + ')';
  $('mpBar').style.transform = 'scaleX(' + Math.max(0, h.mp / h.maxMp) + ')';
  for (const p of programs) {
    const tier = h.tiers[p.id] || 0,
      cd = h.cooldowns[p.id] || 0;
    const b = $('slot-' + p.id);
    b.classList.toggle('locked', !tier);
    b.classList.toggle('cooldown', cd > 0);
    b.querySelector('b').textContent = cd > 0 ? Math.ceil(cd) : '';
    b.querySelector('em').textContent = tier ? 'Ⅰ'.repeat(tier) : '';
  }
  for (const [side, id] of [
    ['player', 'ownBuildings'],
    ['bot', 'enemyBuildings'],
  ]) {
    let buildings = g.structures.filter((s) => s.side === side);
    if (side === 'player') buildings = buildings.reverse();
    html(
      id,
      buildings
        .map(
          (s) =>
            `<i title="${s.kind === 'core' ? 'Core' : 'Defense Node'} · ${Math.ceil(s.hp)} Integrity" class="${s.kind} ${s.alive ? '' : 'lost'} ${g.vulnerable(s) ? 'vulnerable' : ''}"></i>`,
        )
        .join(''),
    );
  }
  if (!hudCache.mapNext || hudCache.mapNext < g.t || force) {
    html('hudMap', laneMap(g));
    hudCache.mapNext = g.t + 0.24;
  }
  set('channel', h.channel ? 'Uplink · ' + h.channel.toFixed(1).replace('.', ',') + ' s' : '');
  if (!$('statbox').hidden)
    html(
      'statbox',
      '<span class="hud-caption">OPERATIVE · WERTE</span>' +
        Object.entries(statLabels)
          .map(([key, label]) => `<div>${label}<b>${number(h.stats[key])}</b></div>`)
          .join(''),
    );
  if (!h.alive) {
    if (!$('deadTime')) {
      $('recap').innerHTML =
        `<div class="recapbox hud-panel"><span class="kicker">SIGNAL VERLOREN</span><h3>Rekonstruktion <b id="deadTime"></b></h3><details open><summary>Schadensprotokoll</summary><div class="recap-scroll">${g.recap.map((e) => `<p><time>${time(e.t)}</time><span>${actorName(e.actor)}<small>${sourceName(e)}</small></span><b class="${e.damage_type}">${number(e.amount)} ${e.damage_type[0].toUpperCase() + e.damage_type.slice(1)}</b></p>`).join('')}</div></details><button class="secondary" data-action="shop">Arsenal öffnen <kbd>P</kbd></button></div>`;
      const scroll = document.querySelector('.recap-scroll');
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
    }
    set('deadTime', Math.ceil(h.respawn) + ' s');
  } else if ($('deadTime')) {
    $('recap').innerHTML = '';
    hudCache.deadTime = null;
  }
}
