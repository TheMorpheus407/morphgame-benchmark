// NAHT — the in-game interface: structure state of both sides, Integrity/Bandwidth/Credits, Program bar,
// shop, minimap, death recap, event feed, announcements and the practice panel. Plain DOM over the canvas.
import { h, setText, setClass, setStyle, fmtTime, num, ROMAN } from './dom.js';
import { TEAM_CSS, DTYPE_CSS, TEAM_NAMES, DTYPE_NAMES } from '../render/palette.js';
import { BAL, MAP, TEAM_PLAYER, TEAM_BOT } from '../config.js';

const PROGRAM_ORDER = ['prog_bolt', 'prog_dash', 'prog_shield', 'prog_jam', 'prog_zone', 'prog_lance', 'prog_uplink'];
const SLOT_NAMES = { outer: 'Äußerer Defense Node', middle: 'Mittlerer Defense Node', inner: 'Innerer Defense Node', core: 'Core' };
const STAT_ROWS = [
  ['weaponPower', 'Weapon Power', (v) => num(v)],
  ['fireRate', 'Fire Rate', (v) => v.toFixed(2)],
  ['compute', 'Compute', (v) => v.toFixed(2)],
  ['plating', 'Plating', num],
  ['firewall', 'Firewall', num],
  ['moveSpeed', 'Mobility', (v) => v.toFixed(1)],
  ['range', 'Reichweite', (v) => v.toFixed(1)]
];

export function attackerName(key, kind) {
  if (!key) return 'Unbekannt';
  if (key === 'player') return 'Operative Kobalt';
  if (key === 'bot') return 'Operative Kupfer';
  if (key.startsWith('drone')) return 'Drone';
  const parts = key.split(':');
  if (parts[0] === 'node') return 'Defense Node ' + TEAM_NAMES[parts[1] === 'player' ? 0 : 1];
  if (parts[0] === 'core') return 'Core ' + TEAM_NAMES[parts[1] === 'player' ? 0 : 1];
  return key;
}

export class Hud {
  constructor(root, assets, shop, handlers) {
    this.assets = assets;
    this.shop = shop;
    this.items = new Map(shop.items.map((i) => [i.id, i]));
    this.handlers = handlers;
    this.el = h('div', { class: 'hud hidden' });
    root.appendChild(this.el);
    this.feedItems = [];
    this.announceQueue = [];
    this.announceT = 0;
    this.toastT = 0;
    this.shopOpen = false;
    this.shopT = 0;
    this.frame = 0;
    this.mode = 'match';
    this.hintT = 0;
    this.view = null;
    this.build();
  }

  build() {
    const el = this.el;
    const pips = (this.pips = {});
    const side = (team, order) => {
      const box = h('div', { class: 'side side-' + (team === TEAM_PLAYER ? 'player' : 'bot') });
      box.appendChild(h('div', { class: 'side-name', text: TEAM_NAMES[team].toUpperCase() }));
      const row = h('div', { class: 'structs' });
      for (const slot of order) {
        const id = slot === 'core' ? 'c' + team : 'n' + team + slot;
        const fill = h('i', { class: 'pip-fill' });
        const pip = h('div', { class: 'pip pip-' + slot, title: SLOT_NAMES[slot] }, [fill, h('span', { class: 'pip-lock', text: '◆' })]);
        row.appendChild(pip);
        pips[id] = { el: pip, fill };
      }
      box.appendChild(row);
      return box;
    };
    this.clock = h('div', { class: 'clock', text: '00:00' });
    this.wave = h('div', { class: 'wave', text: '' });
    this.top = h('div', { class: 'top' }, [
      side(TEAM_PLAYER, ['core', 'inner', 'middle', 'outer']),
      h('div', { class: 'clock-box' }, [this.clock, this.wave]),
      side(TEAM_BOT, ['outer', 'middle', 'inner', 'core'])
    ]);
    el.appendChild(this.top);

    this.feedEl = h('div', { class: 'feed' });
    el.appendChild(this.feedEl);
    this.announceEl = h('div', { class: 'announce' }, [h('div', { class: 'ann-title' }), h('div', { class: 'ann-sub' })]);
    el.appendChild(this.announceEl);
    this.toastEl = h('div', { class: 'toast' });
    el.appendChild(this.toastEl);
    this.vignette = h('div', { class: 'vignette' });
    el.appendChild(this.vignette);

    const portrait = h('div', { class: 'portrait' });
    if (this.assets.images.portrait) portrait.style.backgroundImage = 'url(' + this.assets.images.portrait.src + ')';
    this.hpFill = h('div', { class: 'bar-fill' });
    this.hpShield = h('div', { class: 'bar-shield' });
    this.hpVal = h('span', { class: 'bar-val' });
    this.bwFill = h('div', { class: 'bar-fill' });
    this.bwVal = h('span', { class: 'bar-val' });
    this.hpBar = h('div', { class: 'bar bar-hp' }, [this.hpFill, this.hpShield, h('span', { class: 'bar-label', text: 'Integrity' }), this.hpVal]);
    this.bwBar = h('div', { class: 'bar bar-bw' }, [this.bwFill, h('span', { class: 'bar-label', text: 'Bandwidth' }), this.bwVal]);
    this.stats = {};
    const statRow = h('div', { class: 'stats' });
    for (const [key, label, fmt] of STAT_ROWS) {
      const val = h('b', { text: '0' });
      statRow.appendChild(h('div', { class: 'stat', title: label }, [h('span', { text: label }), val]));
      this.stats[key] = { val, fmt };
    }
    this.programs = {};
    const progRow = h('div', { class: 'programs' });
    PROGRAM_ORDER.forEach((id) => {
      const it = this.items.get(id);
      const cd = h('div', { class: 'prog-cd' });
      const numEl = h('div', { class: 'prog-num' });
      const pipsEl = h('div', { class: 'prog-tier' }, [h('i'), h('i'), h('i')]);
      const slot = h('div', { class: 'prog' + (id === 'prog_uplink' ? ' prog-uplink' : ''), title: it.name }, [
        h('img', { class: 'prog-icon', src: this.assets.iconUrl(id), alt: '' }),
        cd, numEl, h('kbd', { class: 'prog-key', text: it.key }), pipsEl,
        h('div', { class: 'prog-lock', text: 'Laden' })
      ]);
      progRow.appendChild(slot);
      this.programs[id] = { el: slot, cd, num: numEl, pips: [...pipsEl.children] };
    });
    this.credits = h('div', { class: 'credits', text: '0' });
    this.shopBtn = h('button', { class: 'shop-btn', onclick: () => this.handlers.shop() }, [h('span', { text: 'Laden' }), h('kbd', { text: 'P' })]);
    this.wallet = h('div', { class: 'wallet' }, [h('div', { class: 'credits-label', text: 'Credits' }), this.credits, this.shopBtn]);
    this.bottom = h('div', { class: 'bottom' }, [
      h('div', { class: 'frame' }, [portrait, h('div', { class: 'vitals' }, [this.hpBar, this.bwBar, statRow]), progRow, this.wallet])
    ]);
    el.appendChild(this.bottom);

    this.mm = h('canvas', { class: 'minimap', width: 380, height: 76 });
    el.appendChild(this.mm);
    this.mmCtx = this.mm.getContext('2d');

    this.deathTimer = h('div', { class: 'death-timer' });
    this.death = h('div', { class: 'death hidden' }, [
      h('div', { class: 'death-title', text: 'AUSGESCHALTET' }),
      this.deathTimer,
      h('div', { class: 'death-hint', text: 'Du kannst jetzt im Laden kaufen [P]' })
    ]);
    el.appendChild(this.death);
    this.recap = h('div', { class: 'recap hidden' });
    el.appendChild(this.recap);

    const key = (t) => h('kbd', { text: t });
    this.hint = h('div', { class: 'hint' }, [
      h('span', null, [key('Rechtsklick'), ' bewegen / angreifen']),
      h('span', null, [key('Q'), key('W'), key('E'), key('R'), key('F'), key('C'), ' Programs']),
      h('span', null, [key('B'), ' Uplink']),
      h('span', null, [key('P'), ' Laden']),
      h('span', null, [key('Leertaste'), ' Kamera']),
      h('span', null, [key('H'), ' Steuerung'])
    ]);
    el.appendChild(this.hint);

    this.buildShop();
    this.buildPractice();
  }

  show(mode) {
    this.mode = mode;
    this.el.classList.remove('hidden');
    this.practice.classList.toggle('hidden', mode !== 'practice');
    this.hint.classList.remove('hidden');
    this.hintT = mode === 'practice' ? 30 : 16;
    this.setShopOpen(false);
    this.hideRecap();
    this.feedEl.innerHTML = '';
    this.feedItems.length = 0;
    this.announceQueue.length = 0;
    this.announceT = 0;
    this.announceEl.classList.remove('show');
    this.toastEl.classList.remove('show');
  }

  hide() {
    this.el.classList.add('hidden');
    this.setShopOpen(false);
  }

  setShopOpen(on) {
    this.shopOpen = on;
    this.shopEl.classList.toggle('hidden', !on);
    // the shop is wider than the gap to the death recap: hide the recap while the shop is open
    this.recap.classList.toggle('under-shop', on);
    this.hint.classList.toggle('under-shop', on);
    this.shopT = 0;
  }

  feed(text, cls) {
    const item = h('div', { class: 'feed-item ' + (cls || '') });
    item.innerHTML = text;
    this.feedEl.insertBefore(item, this.feedEl.firstChild);
    this.feedItems.unshift({ el: item, t: 0 });
    while (this.feedItems.length > 6) this.feedItems.pop().el.remove();
  }

  announce(title, sub, cls, dur) {
    this.announceQueue.push({ title, sub: sub || '', cls: cls || '', dur: dur || 3 });
    if (this.announceQueue.length > 4) this.announceQueue.shift();
  }

  toast(text, cls) {
    this.toastEl.textContent = text;
    this.toastEl.className = 'toast show ' + (cls || '');
    this.toastT = 2.2;
  }

  hideRecap() { this.recap.classList.add('hidden'); }
}

Object.assign(Hud.prototype, {
  // ------------------------------------------------------------------ shop
  buildShop() {
    this.cards = {};
    const itemCard = (it) => {
      const tier = h('div', { class: 'item-tier' });
      const desc = h('div', { class: 'item-desc' });
      const price = h('div', { class: 'item-price' });
      const reason = h('div', { class: 'item-reason' });
      const pipsEl = h('div', { class: 'item-pips' }, it.tiers.map(() => h('i')));
      const name = h('div', { class: 'item-name' }, [it.name, it.key ? h('kbd', { text: it.key }) : null, pipsEl]);
      const card = h('button', { class: 'item', onclick: () => this.handlers.buy(it.id) }, [
        h('img', { src: this.assets.iconUrl(it.id), alt: '' }),
        h('div', { class: 'item-info' }, [name, tier, desc, reason]),
        price
      ]);
      this.cards[it.id] = { el: card, tier, desc, price, reason, pips: [...pipsEl.children] };
      return card;
    };
    const augCol = h('div', { class: 'shop-col' }, [h('h3', { text: 'Augments' }), h('div', { class: 'shop-items' }, this.shop.items.filter((i) => i.type === 'augment').map(itemCard))]);
    const progCol = h('div', { class: 'shop-col' }, [h('h3', { text: 'Programs' }), h('div', { class: 'shop-items' }, this.shop.items.filter((i) => i.type === 'program').map(itemCard))]);
    this.shopStats = {};
    this.shopCredits = h('b', { text: '0' });
    this.shopHint = h('div', { class: 'shop-hint' });
    const dot = (css, text) => h('div', { class: 'legend-row' }, [h('i', { style: { background: css } }), text]);
    const statCol = h('div', { class: 'shop-col shop-stats' }, [
      h('h3', { text: 'Operative' }),
      h('div', { class: 'shop-credits' }, [h('span', { text: 'Credits' }), this.shopCredits]),
      this.shopHint,
      h('div', { class: 'shop-statlist' }, STAT_ROWS.map(([key, label]) => {
        const val = h('b', { text: '0' });
        this.shopStats[key] = val;
        return h('div', { class: 'shop-stat' }, [h('span', { text: label }), val]);
      })),
      h('div', { class: 'shop-legend' }, [
        dot(DTYPE_CSS.kinetic, 'Kinetic: Grundangriffe, wird von Plating reduziert'),
        dot(DTYPE_CSS.tech, 'Tech: Programs, wird von Firewall reduziert'),
        dot(DTYPE_CSS.override, 'Override: ignoriert Plating und Firewall')
      ])
    ]);
    this.shopEl = h('div', { class: 'shop hidden' }, [
      h('div', { class: 'shop-head' }, [
        h('h2', { text: 'Laden' }),
        h('span', { class: 'shop-sub', text: 'Kein Verkauf, keine Rückerstattung. Stufen werden der Reihe nach gekauft.' }),
        h('button', { class: 'shop-close', onclick: () => this.handlers.shop(), text: 'Schließen [P]' })
      ]),
      h('div', { class: 'shop-body' }, [augCol, progCol, statCol])
    ]);
    this.el.appendChild(this.shopEl);
  },

  renderShop(world, op, practice) {
    for (const it of this.shop.items) {
      const card = this.cards[it.id];
      const tier = op.items[it.id] || 0;
      const maxed = tier >= it.tiers.length;
      const check = world.canBuy(op, it.id);
      const next = maxed ? null : it.tiers[tier];
      setText(card.tier, maxed ? 'Stufe ' + ROMAN[tier] + ' · Maximum' : tier ? 'Stufe ' + ROMAN[tier] + ' → ' + ROMAN[tier + 1] : 'Stufe I');
      setText(card.desc, maxed ? it.tiers[tier - 1].desc : next.desc);
      setText(card.price, maxed ? '—' : num(next.price));
      setClass(card.el, 'maxed', maxed);
      setClass(card.el, 'disabled', !maxed && !check.ok);
      setClass(card.el, 'owned', tier > 0);
      setText(card.reason, !maxed && !check.ok ? check.reason : '');
      for (let i = 0; i < card.pips.length; i++) setClass(card.pips[i], 'on', i < tier);
    }
    for (const [key, , fmt] of STAT_ROWS) setText(this.shopStats[key], fmt(op.stats[key]));
    setText(this.shopCredits, practice ? '∞' : num(op.credits));
    setText(this.shopHint, practice ? 'Übung: unbegrenzte Credits, Kauf überall.'
      : !op.alive ? 'Du bist ausgeschaltet: Kaufen ist möglich.'
        : world.inBase(op) ? 'Du bist in der Basis: Kaufen ist möglich.' : 'Kaufen nur in der eigenen Basis oder während du ausgeschaltet bist.');
  },

  // ------------------------------------------------------------------ practice panel
  buildPractice() {
    const meter = (dtype) => {
      const val = h('b', { text: '0' });
      const bar = h('i');
      const row = h('div', { class: 'meter-row' }, [
        h('span', { text: DTYPE_NAMES[dtype], style: { color: DTYPE_CSS[dtype] } }),
        h('div', { class: 'meter-bar' }, [bar]),
        val
      ]);
      return { row, val, bar };
    };
    this.meters = { kinetic: meter('kinetic'), tech: meter('tech'), override: meter('override') };
    this.lastHit = h('div', { class: 'last-hit', text: 'Noch kein Treffer' });
    this.dps = h('div', { class: 'dps', text: '' });
    const btn = (label, action, cls) => h('button', { class: 'p-btn ' + (cls || ''), onclick: () => this.handlers.practice(action) }, label);
    this.practice = h('div', { class: 'practice hidden' }, [
      h('h3', { text: 'Übung' }),
      h('div', { class: 'p-note', text: 'Unbegrenzte Credits. Kaufen überall. Weder Structures noch Drones greifen Structures an.' }),
      h('div', { class: 'p-group' }, [btn('+ Wespe', 'wasp'), btn('+ Schütze', 'gunner'), btn('+ Brecher', 'breaker')]),
      h('div', { class: 'p-group' }, [btn('+ Gegner-Welle', 'wave'), btn('+ Verbündete Welle', 'allyWave'), btn('Dummy', 'dummy')]),
      h('div', { class: 'p-group' }, [btn('Build zurücksetzen', 'resetBuild'), btn('Feld leeren', 'resetField')]),
      h('div', { class: 'p-group' }, [btn('Protokoll', 'log'), btn('Hauptmenü', 'menu', 'p-menu')]),
      h('h3', { text: 'Schaden' }),
      this.lastHit,
      this.meters.kinetic.row, this.meters.tech.row, this.meters.override.row,
      this.dps
    ]);
    this.el.appendChild(this.practice);
  },

  // ------------------------------------------------------------------ death recap
  showRecap(recap) {
    const r = this.recap;
    r.innerHTML = '';
    const total = Math.max(1, recap.total);
    const typeRow = (key) => {
      const v = recap.byType[key];
      return h('div', { class: 'recap-type' }, [
        h('span', { text: DTYPE_NAMES[key], style: { color: DTYPE_CSS[key] } }),
        h('div', { class: 'recap-bar' }, [h('i', { style: { width: (v / total * 100).toFixed(1) + '%', background: DTYPE_CSS[key] } })]),
        h('b', { text: num(v) })
      ]);
    };
    const sources = (a) => {
      const names = new Set();
      for (const s of a.sources) {
        if (s === 'basic_attack') names.add('Grundangriff');
        else if (s.startsWith('program:')) { const it = this.items.get(s.slice(8)); names.add(it ? it.name : s.slice(8)); }
        else if (s === 'drone') names.add('Drone');
        else if (s === 'defense_node') names.add('Defense Node');
        else if (s === 'core') names.add('Core');
      }
      return [...names].join(', ');
    };
    const attackers = recap.attackers.slice(0, 5).map((a) => h('div', { class: 'recap-att' }, [
      h('div', { class: 'recap-att-head' }, [h('b', { text: attackerName(a.attacker, a.kind) }), h('span', { text: num(a.amount) + ' Schaden · ' + a.hits + '×' })]),
      h('div', { class: 'recap-bar' }, [h('i', { style: { width: (a.amount / total * 100).toFixed(1) + '%', background: '#9fb4d8' } })]),
      h('div', { class: 'recap-src', text: sources(a) })
    ]));
    const timeline = h('div', { class: 'recap-timeline' });
    const tl = recap.timeline.slice(-40);
    let maxAmt = 1;
    for (const e of tl) if (e.amount > maxAmt) maxAmt = e.amount;
    for (const e of tl) {
      timeline.appendChild(h('i', {
        title: attackerName(e.attacker) + ': ' + num(e.amount) + ' ' + DTYPE_NAMES[e.type],
        style: { height: Math.max(8, (e.amount / maxAmt) * 100).toFixed(0) + '%', background: DTYPE_CSS[e.type] || '#fff' }
      }));
    }
    r.appendChild(h('div', { class: 'recap-head' }, [h('h3', { text: 'Schadensbilanz' }), h('span', { text: 'letzte ' + Math.round(BAL.operative.recapWindow) + ' s' })]));
    r.appendChild(h('div', { class: 'recap-total' }, [h('span', { text: 'Gesamtschaden' }), h('b', { text: num(recap.total) })]));
    r.appendChild(h('div', { class: 'recap-types' }, [typeRow('kinetic'), typeRow('tech'), typeRow('override')]));
    r.appendChild(h('h4', { text: 'Angreifer' }));
    r.appendChild(h('div', { class: 'recap-atts' }, attackers));
    r.appendChild(h('h4', { text: 'Reihenfolge der Treffer' }));
    r.appendChild(timeline);
    r.classList.remove('hidden');
  },

  // ------------------------------------------------------------------ per frame
  update(match, dt) {
    const w = match.world;
    const op = w.ops[TEAM_PLAYER];
    const practice = match.mode === 'practice';
    this.frame++;

    setText(this.clock, fmtTime(w.time));
    if (practice) setText(this.wave, 'Übung');
    else {
      const left = Math.max(0, Math.ceil(w.nextWaveAt - w.time));
      setText(this.wave, 'Welle ' + (w.waveIndex + 1) + ' in ' + left + ' s');
    }

    for (const s of w.structures) {
      const pip = this.pips[s.id];
      const frac = s.alive ? s.hp / s.maxHp : 0;
      setStyle(pip.fill, 'height', (frac * 100).toFixed(0) + '%');
      setClass(pip.el, 'dead', !s.alive);
      setClass(pip.el, 'locked', s.alive && !w.isVulnerable(s));
      const t = SLOT_NAMES[s.slot] + ' (' + TEAM_NAMES[s.team] + '): ' + (s.alive ? num(s.hp) + ' / ' + num(s.maxHp) + ' Integrity' : 'zerstört');
      if (pip.el.__title !== t) { pip.el.__title = t; pip.el.title = t; }
    }

    const maxHp = op.stats.integrity, maxBw = op.stats.bandwidth;
    const hp = Math.max(0, op.hp);
    setStyle(this.hpFill, 'width', (hp / maxHp * 100).toFixed(1) + '%');
    setStyle(this.hpShield, 'left', (hp / maxHp * 100).toFixed(1) + '%');
    setStyle(this.hpShield, 'width', (Math.min(op.shield, maxHp - hp) / maxHp * 100).toFixed(1) + '%');
    setText(this.hpVal, num(hp) + ' / ' + num(maxHp) + (op.shield > 0 ? '  +' + num(op.shield) : ''));
    setStyle(this.bwFill, 'width', (op.bw / maxBw * 100).toFixed(1) + '%');
    setText(this.bwVal, num(op.bw) + ' / ' + num(maxBw));
    const low = op.alive && hp / maxHp < 0.3;
    setClass(this.hpBar, 'low', low);
    setClass(this.vignette, 'on', low);
    for (const [key, , fmt] of STAT_ROWS) setText(this.stats[key].val, fmt(op.stats[key]));

    for (const id of PROGRAM_ORDER) {
      const slot = this.programs[id];
      const tier = op.items[id] || 0;
      const it = this.items.get(id);
      const p = tier ? it.tiers[tier - 1] : null;
      const cd = op.cooldowns[id] || 0;
      const max = p ? p.cooldown : 1;
      setClass(slot.el, 'locked', !tier);
      setClass(slot.el, 'cooling', tier > 0 && cd > 0);
      setClass(slot.el, 'nobw', tier > 0 && op.bw < p.cost);
      setClass(slot.el, 'max', tier >= it.tiers.length);
      for (let i = 0; i < 3; i++) setClass(slot.pips[i], 'on', i < tier);
      if (tier > 0 && cd > 0) {
        setStyle(slot.cd, 'background', 'conic-gradient(rgba(3,7,14,0.78) ' + (cd / max * 360).toFixed(0) + 'deg, rgba(3,7,14,0) 0)');
        setText(slot.num, cd >= 1 ? String(Math.ceil(cd)) : cd.toFixed(1));
      } else {
        setStyle(slot.cd, 'background', 'none');
        setText(slot.num, '');
      }
    }

    setText(this.credits, practice ? '∞' : num(op.credits));
    const canShop = practice || !op.alive || w.inBase(op);
    let affordable = false;
    if (canShop) {
      for (const it of this.shop.items) {
        if (w.canBuy(op, it.id).ok) { affordable = true; break; }
      }
    }
    setClass(this.shopBtn, 'ready', affordable);

    const dead = !op.alive && !practice;
    setClass(this.death, 'hidden', !dead);
    if (dead) setText(this.deathTimer, 'Wieder online in ' + Math.max(0, Math.ceil(op.respawnTimer)) + ' s');

    for (let i = this.feedItems.length - 1; i >= 0; i--) {
      const f = this.feedItems[i];
      f.t += dt;
      if (f.t > 8) { f.el.remove(); this.feedItems.splice(i, 1); }
      else if (f.t > 6.5) f.el.style.opacity = String(1 - (f.t - 6.5) / 1.5);
    }
    if (this.announceT > 0) {
      this.announceT -= dt;
      if (this.announceT <= 0) this.announceEl.classList.remove('show');
    } else if (this.announceQueue.length) {
      const a = this.announceQueue.shift();
      this.announceEl.children[0].textContent = a.title;
      this.announceEl.children[1].textContent = a.sub;
      this.announceEl.className = 'announce show ' + a.cls;
      this.announceT = a.dur;
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toastEl.classList.remove('show');
    }
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.hint.classList.add('hidden');
    }

    if (this.shopOpen) {
      this.shopT -= dt;
      if (this.shopT <= 0) { this.shopT = 0.2; this.renderShop(w, op, practice); }
    }

    if (practice) {
      const st = match.practiceStats;
      const max = Math.max(1, st.total.kinetic, st.total.tech, st.total.override);
      for (const k of ['kinetic', 'tech', 'override']) {
        setText(this.meters[k].val, num(st.total[k]));
        setStyle(this.meters[k].bar, 'width', (st.total[k] / max * 100).toFixed(1) + '%');
      }
      if (st.last) {
        setText(this.lastHit, 'Letzter Treffer: ' + num(st.last.amount) + ' ' + DTYPE_NAMES[st.last.type]);
        setStyle(this.lastHit, 'color', DTYPE_CSS[st.last.type]);
      }
      setText(this.dps, 'Schaden pro Sekunde (5 s): ' + num(match.practiceDps()));
    }

    if (this.frame % 2 === 0) this.drawMinimap(match);
  },

  drawMinimap(match) {
    const g = this.mmCtx;
    const W = this.mm.width, H = this.mm.height;
    const w = match.world;
    const X = (x) => 8 + (x + 98) / 196 * (W - 16);
    const Z = (z) => 8 + (z + 11.5) / 23 * (H - 16);
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(6,12,22,0.82)';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(120,150,200,0.16)';
    g.fillRect(X(-72), Z(-10.4), X(72) - X(-72), Z(10.4) - Z(-10.4));
    g.fillStyle = 'rgba(25,184,255,0.2)';
    g.fillRect(X(-98), Z(-10.4), X(-72) - X(-98), Z(10.4) - Z(-10.4));
    g.fillStyle = 'rgba(255,138,42,0.2)';
    g.fillRect(X(72), Z(-10.4), X(98) - X(72), Z(10.4) - Z(-10.4));
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(X(0), 3); g.lineTo(X(0), H - 3); g.stroke();
    for (const s of w.structures) {
      const r = s.type === 'core' ? 5.5 : 3.5;
      g.fillStyle = s.alive ? TEAM_CSS[s.team] : 'rgba(90,100,115,0.6)';
      g.beginPath();
      if (s.type === 'core') g.arc(X(s.x), Z(s.z), r, 0, Math.PI * 2);
      else g.rect(X(s.x) - r, Z(s.z) - r, r * 2, r * 2);
      g.fill();
      if (s.alive && !w.isVulnerable(s)) { g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(); }
    }
    for (const d of w.drones) {
      g.fillStyle = TEAM_CSS[d.team];
      const r = d.type === 'breaker' ? 2.6 : 1.7;
      g.fillRect(X(d.x) - r, Z(d.z) - r, r * 2, r * 2);
    }
    for (const op of w.ops) {
      if (!op.alive) continue;
      g.fillStyle = TEAM_CSS[op.team];
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(X(op.x), Z(op.z), 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    const f = this.view ? this.view.cam.focus : { x: 0, z: 0 };
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 1;
    g.strokeRect(X(f.x - 25), 2, X(f.x + 25) - X(f.x - 25), H - 4);
  }
});
