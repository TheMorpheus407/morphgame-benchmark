import { icon } from './icons.js';
import { items } from './config.js';

export const time = (t) =>
  Math.floor(t / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  Math.floor(t % 60)
    .toString()
    .padStart(2, '0');
export const number = (n) =>
  n === Infinity ? '∞' : Number(n).toLocaleString('de-DE', { maximumFractionDigits: 2 });
export const roman = ['–', 'I', 'II', 'III'];
export const colors = { player: '#6be1cc', bot: '#f78961' };
export const labels = { outer: 'Äußerer', middle: 'Mittlerer', inner: 'Innerer' };
export const statLabels = {
  integrity: 'Integrity',
  integrityRegen: 'Integrity/s',
  bandwidth: 'Bandwidth',
  bandwidthRegen: 'Bandwidth/s',
  power: 'Weapon Power',
  compute: 'Compute',
  plating: 'Plating',
  firewall: 'Firewall',
  fireRate: 'Fire Rate',
  range: 'Reichweite',
  mobility: 'Mobility',
};

export function mapArt() {
  return `<svg viewBox="0 0 180 130" aria-hidden="true" fill="none"><g transform="translate(88 65) rotate(-31)" stroke="#78836c" stroke-width="1"><path d="M-95-11h18l5-6h28l8 7h18l6-3h22l5 3h18l9-7h27l8 6h19v22H76l-6 6H41l-8-7H15l-6 3h-23l-6-3h-18l-8 7h-26l-6-6h-17z" fill="#2c3529"/><path d="M-96-24h41l9-7h28l12 8h23l17-9h26l11 6h30M-94 25h33l8 7h23l14-9H2l13 6h28l10-5h39" stroke="#505c48"/><path d="M-97 0H92" stroke="#b8c2a4" stroke-dasharray="3 4"/> ${[-73, -56, -37, -17, 17, 37, 56, 73].map((x, i) => `<g transform="translate(${x} 0) rotate(45)" stroke="${i < 4 ? '#b9db84' : '#de9a72'}"><rect x="-${i % 7 ? 3 : 6}" y="-${i % 7 ? 3 : 6}" width="${i % 7 ? 6 : 12}" height="${i % 7 ? 6 : 12}" fill="${i < 4 ? '#71895b' : '#976647'}"/></g>`).join('')}<circle cx="0" cy="0" r="19" stroke="#879277" stroke-dasharray="3 5"/></g></svg>`;
}

export function laneMap(game) {
  const x = (v) => 10 + ((v + 84) / 168) * 280;
  const y = (v) => 32 + v * 0.88;
  const parts = [
    '<path d="M4 21h17l9-5h41l5 4h148l5-4h41l9 5h17v22h-17l-9 5h-41l-5-4H76l-5 4H30l-9-5H4Z" fill="#232e28" stroke="#536254"/>',
    '<path d="M12 32h276" stroke="#778178" stroke-dasharray="3 4"/>',
  ];
  for (const s of ['player', 'bot']) {
    const sign = s === 'player' ? -1 : 1;
    for (const [i, pos] of [22, 44, 62, 79].entries()) {
      const real = game?.structures.find(
        (v) => v.side === s && v.slot === ['outer', 'middle', 'inner', 'core'][i],
      );
      const color = real && !real.alive ? '#555a53' : colors[s];
      const r = i === 3 ? 5 : 3;
      parts.push(
        `<rect transform="translate(${x(pos * sign)} 32) rotate(45)" x="-${r}" y="-${r}" width="${2 * r}" height="${2 * r}" fill="${color}"/>`,
      );
    }
  }
  if (game) {
    for (const u of game.drones)
      if (u.alive)
        parts.push(
          `<circle cx="${x(u.x).toFixed(1)}" cy="${y(u.y).toFixed(1)}" r="1.4" fill="${colors[u.side]}"/>`,
        );
    for (const u of game.heroes)
      if (u.alive)
        parts.push(
          `<circle cx="${x(u.x).toFixed(1)}" cy="${y(u.y).toFixed(1)}" r="4.2" fill="${colors[u.side]}" stroke="#f2edce" stroke-width="1.3"/>`,
        );
  }
  return (
    '<svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">' + parts.join('') + '</svg>'
  );
}
export function volumeRows(audio) {
  return Object.entries({ music: 'Musik', effects: 'Effekte', voice: 'Stimme' })
    .map(
      ([k, label]) =>
        `<label class="volrow">${label}<input type="range" min="0" max="100" step="1" data-volume="${k}" value="${Math.round(audio.volumes[k] * 100)}"><output>${Math.round(audio.volumes[k] * 100)} %</output></label>`,
    )
    .join('');
}
export function guide() {
  const keys = [
    ['Bewegen / Angreifen', 'Rechtsklick'],
    ['Programs auf den Mauszeiger', 'Q W E R F T'],
    ['Uplink zur Basis', 'B'],
    ['Arsenal in der Basis', 'P'],
    ['Kamera verschieben', 'Pfeiltasten'],
    ['Kamera zum Operative', 'Leertaste'],
    ['Werte anzeigen', 'C'],
    ['Pause / Zurück', 'Esc'],
  ];
  return `<div class="guide"><div class="guide-map">${laneMap()}</div><div class="guide-layout"><section><h3>Der Nullkanal</h3><p>Dein türkisfarbener Core liegt im Westen. Begleite deine Drones durch die Kanaltrasse und zerstöre nacheinander den äußeren, mittleren und inneren Defense Node. Danach liegt der feindliche Core frei.</p><h3>Credits &amp; Ausrüstung</h3><p>Letzte Treffer auf Drones, Abschüsse und gefallene Defense Nodes bringen Credits. Kaufe an der eigenen Basis oder während der Rekonstruktion. Die Basis füllt Integrity und Bandwidth auf.</p></section><section><h3>Im Gefecht</h3><p>Defense Nodes nehmen zuerst Drones in Reichweite ins Visier. Bleibe hinter deiner Welle. Ein Rechtsklick auf einen Gegner greift ihn an und verfolgt ihn.</p><h3>Schadensarten</h3><p><b class="kinetic">Kinetic</b> trifft auf Plating. <b class="tech">Tech</b> trifft auf Firewall. <b class="override">Override</b> durchdringt beide. Gesperrte Strukturen widerstehen allen drei Arten.</p></section></div><h3>Steuerung</h3><div class="guide-grid">${keys.map(([text, key]) => `<div><span>${text}</span><kbd>${key}</kbd></div>`).join('')}</div></div>`;
}
export function shopTabs(kind, game) {
  return `<div class="tabs"><button class="tab ${kind === 'program' ? 'selected' : ''}" data-kind="program">Programs</button><button class="tab ${kind === 'augment' ? 'selected' : ''}" data-kind="augment">Augments</button>${game ? `<span class="credit-balance">${icon('credits', 17)} <b data-balance>${number(game.player.credits)}</b> Credits</span>` : ''}</div>`;
}
export function catalog(kind, game) {
  return items
    .filter((i) => i.kind === kind)
    .map((i) => {
      const tier = game?.player.tiers[i.id] || 0;
      const buy = game?.canBuy(i.id);
      const next = i.tiers[Math.min(tier, 2)];
      const stats = i.kind === 'program' ? ' · ' + next.cost + ' Bandwidth' : '';
      return `<article class="item"><div class="glyph ${i.kind} ${i.id}">${icon(i.id, 31)}</div><div><span class="tier">${game ? 'STUFE ' + roman[tier] + ' / III' : i.kind.toUpperCase()}${i.key ? ' · ' + i.key : ''}</span><h3>${i.name}</h3><p>${i.description}</p></div>${game ? `<div class="effect">${next.effect}${stats}</div><div class="item-bottom"><span class="price">${icon('credits', 14)}${buy.price || next.price}</span><button data-buy="${i.id}" aria-label="${i.name}, ${buy.ok ? 'Stufe ' + roman[buy.tier] + ' kaufen' : buy.reason}" aria-disabled="${!buy.ok}">${buy.ok ? 'Stufe ' + roman[buy.tier] + ' kaufen' : buy.reason}</button></div>` : `<div class="catalog-tiers">${i.tiers.map((r, n) => `<div><b>${roman[n + 1]}</b><span>${r.effect}</span><span>${r.price} Credits</span></div>`).join('')}</div>`}</article>`;
    })
    .join('');
}
export function actorName(id) {
  if (id === 'player') return 'Dein Operative';
  if (id === 'bot') return 'Feindlicher Operative';
  const [type, side, slot] = String(id).split(':');
  if (type === 'drone') return 'Drone ' + side;
  if (type === 'node') return labels[slot] + ' Defense Node';
  return 'Core';
}
export function sourceName(e) {
  if (e.source?.startsWith('program:'))
    return items.find((i) => i.id === e.source.slice(8))?.name || 'Program';
  return (
    { basic_attack: 'Grundangriff', defense_node: 'Defense Node', core: 'Core', drone: 'Drone' }[
      e.source
    ] || 'Treffer'
  );
}
