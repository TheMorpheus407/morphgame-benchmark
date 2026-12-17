import { AUGMENTS, ITEM_BY_ID } from './items.js';

export const SIDES = ['player', 'bot'];
export const FIELD = {
  left: -112,
  right: 112,
  halfWidth: 12,
  baseStart: 91,
  cores: { player: -102, bot: 102 },
  nodes: { outer: 29, middle: 53, inner: 76 },
};

const NODE_ORDER = ['outer', 'middle', 'inner'];
const OPENING_CREDITS = 650;
const PASSIVE_CREDITS = 6;
const WAVE_INTERVAL = 25;
const STEP = 1 / 60;
const SPAWN_POINT = { player: { x: -99, y: 4 }, bot: { x: 99, y: -4 } };
const DUMMY_POINT = { x: -87, y: -4 };
const BASE_STATS = {
  integrity: 560,
  healthRegen: 2.2,
  bandwidth: 92,
  bandwidthRegen: 3.8,
  weaponPower: 49,
  compute: 0,
  plating: 11,
  firewall: 9,
  fireRate: 1.32,
  range: 7.2,
  mobility: 8.4,
};
const DRONE_TYPES = {
  blade: { name: 'Klingen-Drone', hp: 132, damage: 19, range: 1.4, fireRate: 1.4, speed: 4.25, radius: 0.72, reward: 26, plating: 8 },
  gunner: { name: 'Schützen-Drone', hp: 101, damage: 15, range: 5.7, fireRate: 1.15, speed: 4.15, radius: 0.66, reward: 30, plating: 3 },
  siege: { name: 'Belagerungs-Drone', hp: 212, damage: 29, range: 7.3, fireRate: 0.67, speed: 3.95, radius: 1.02, reward: 43, plating: 13 },
};
const STRUCTURES = {
  outer: { hp: 2490, plating: 20, firewall: 24, range: 8.9, damage: 68, fireRate: 1.12, radius: 2.05, reward: 180 },
  middle: { hp: 2890, plating: 23, firewall: 24, range: 9.2, damage: 78, fireRate: 1.12, radius: 2.15, reward: 220 },
  inner: { hp: 3360, plating: 26, firewall: 24, range: 9.5, damage: 89, fireRate: 1.12, radius: 2.25, reward: 270 },
  core: { hp: 4010, plating: 31, firewall: 27, range: 10.4, damage: 99, fireRate: 1.03, radius: 3.05, reward: 0 },
};
const BOT_BUILD = [
  'shield', 'plating', 'uplink', 'weapon', 'bolt', 'dash', 'integrity', 'firewall', 'fireRate', 'snare',
  'regen', 'zone', 'weapon', 'range', 'bolt', 'shield', 'firewall', 'plating', 'override',
  'bandwidth', 'mobility', 'compute', 'bandregen', 'uplink', 'integrity', 'dash', 'zone',
  'fireRate', 'weapon', 'bolt', 'regen', 'shield', 'compute', 'snare', 'override',
];

const otherSide = side => side === 'player' ? 'bot' : 'player';
const direction = side => side === 'player' ? 1 : -1;
const sideName = side => side === 'player' ? 'Kaltnetz' : 'Rotvolt';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const seconds = value => Math.round(value * 1000) / 1000;
const precise = value => Math.round(value * 100) / 100;
const isBuilding = unit => unit.kind === 'node' || unit.kind === 'core';
const formatTier = (id, tier) => `${id}:${tier}`;

function segmentCircleHit(x, y, dx, dy, cx, cy, radius) {
  const ox = x - cx, oy = y - cy;
  const a = dx * dx + dy * dy;
  const c = ox * ox + oy * oy - radius * radius;
  if (c <= 0) return 0;
  if (a < 0.000001) return Infinity;
  const b = ox * dx + oy * dy;
  const discriminant = b * b - a * c;
  if (b >= 0 || discriminant < 0) return Infinity;
  const ratio = (-b - Math.sqrt(discriminant)) / a;
  return ratio <= 1 ? ratio : Infinity;
}

function makeOperative(side, position) {
  return {
    id: side, kind: 'operative', side, variant: side, ...position,
    hp: BASE_STATS.integrity, maxHp: BASE_STATS.integrity,
    bw: BASE_STATS.bandwidth, maxBw: BASE_STATS.bandwidth, credits: 0,
    stats: { ...BASE_STATS }, tiers: {}, cooldowns: {},
    radius: 0.84, dir: side === 'player' ? 0 : Math.PI,
    alive: true, vulnerable: true, animation: 'idle', animTime: 0,
    casting: null, dash: null, order: null, basicCooldown: 0, respawn: 0,
    deathCount: 0, shield: 0, shieldUntil: 0, slow: 0, slowUntil: 0,
    aggressorUntil: 0, lastDamage: -100,
  };
}

export class Game {
  constructor(mode = 'match', options = {}) {
    this.name = options.name ?? 'NACHTLEITUNG';
    this.mode = mode === 'practice' ? 'practice' : 'match';
    this.time = 0;
    this.elapsedSteps = 0;
    this.remainingTime = 0;
    this.startedAt = new Date().toISOString();
    this.winner = null;
    this.events = [];
    this.cues = [];
    this.projectiles = [];
    this.effects = [];
    this.recap = [];
    this.incoming = [];
    this.units = [];
    this.unitById = new Map();
    this.serial = 0;
    this.wave = 0;
    this.nextWave = 3;
    this.nextIncome = 1;
    this.nextThink = 0;
    this.nextBotOffensive = 0;
    this.botBuilding = 0;
    this.botRetreating = false;
    this.autoBot = this.mode === 'match' && options.bot !== false;
    this.autoWaves = this.mode === 'match' && options.waves !== false;

    this.player = this.addUnit(makeOperative('player', SPAWN_POINT.player));
    this.bot = this.addUnit(makeOperative('bot', this.mode === 'practice' ? DUMMY_POINT : SPAWN_POINT.bot));
    this.structures = { player: {}, bot: {} };
    for (const side of SIDES) {
      const sideStructures = this.structures[side];
      for (const variant of [...NODE_ORDER, 'core']) {
        const kind = variant === 'core' ? 'core' : 'node';
        const id = kind === 'core' ? `core:${side}` : `node:${side}:${variant}`;
        const x = kind === 'core' ? FIELD.cores[side] : -direction(side) * FIELD.nodes[variant];
        const spec = STRUCTURES[variant];
        sideStructures[variant] = this.addUnit({
          id, side, kind, variant, x, y: 0, hp: spec.hp, maxHp: spec.hp,
          radius: spec.radius, dir: side === 'player' ? 0 : Math.PI,
          alive: true, vulnerable: variant === 'outer', animation: 'idle', animTime: 0,
          plating: spec.plating, firewall: spec.firewall, reward: spec.reward,
          range: spec.range, damage: spec.damage, fireRate: spec.fireRate, basicCooldown: 0,
        });
      }
      this.award(side, OPENING_CREDITS, null, null, { grant: 'opening' });
    }
    this.buildings = this.units.filter(isBuilding);
  }

  addUnit(unit) {
    this.units.push(unit);
    this.unitById.set(unit.id, unit);
    return unit;
  }

  operative(side) {
    if (side === 'player') return this.player;
    if (side === 'bot') return this.bot;
    return null;
  }

  inBase(side) {
    const unit = this.operative(side);
    return !!unit && -direction(side) * unit.x >= FIELD.baseStart;
  }

  log(type, actor, fields = {}) {
    const event = {
      t: seconds(this.time), type, actor,
      target: null, item: null, source: null, damage_type: null,
      amount: null, credits: null, reason: null,
      ...fields,
    };
    this.events.push(event);
    return event;
  }

  cue(name, unit, fields = {}) {
    const cue = {
      name, x: unit.x, y: unit.y, side: unit.side, actor: unit.id,
      t: seconds(this.time), ...fields,
    };
    if (this.cues.length >= 640) this.cues.splice(0, 160);
    this.cues.push(cue);
  }

  effect(kind, unit, life, radius, extra = {}) {
    const effect = {
      id: `e${++this.serial}`, kind, x: unit.x, y: unit.y, side: unit.side,
      radius, life, maxLife: life, damageType: null, ...extra,
    };
    this.effects.push(effect);
    return effect;
  }

  exportLog() {
    return {
      game: this.name, mode: this.mode, started_at: this.startedAt,
      duration_s: seconds(this.time), winner: this.winner,
      events: this.events.map(event => ({ ...event })),
    };
  }

  award(side, credits, source, target = null, fields = {}) {
    const unit = this.operative(side);
    unit.credits += credits;
    this.log('credit_award', side, { target, source, credits, balance: unit.credits, ...fields });
  }

  purchaseState(side, id) {
    const unit = this.operative(side);
    const item = ITEM_BY_ID[id];
    const tier = item ? (unit?.tiers[id] ?? 0) + 1 : 1;
    const max = item?.tiers.length ?? 0;
    const price = item?.tiers[tier - 1]?.price ?? null;
    let reason = null;
    if (!unit || !item) reason = 'Unbekannter Artikel';
    else if (this.winner) reason = 'Die Partie ist beendet';
    else if (tier > max) reason = 'Höchste Stufe erreicht';
    else if (this.mode === 'match' && unit.alive && !this.inBase(side)) reason = 'Nur in deiner Basis oder während des Wiederaufbaus';
    else if (this.mode === 'match' && unit.credits < price) reason = 'Zu wenig Credits';
    return { ok: reason === null, reason, price, tier, max };
  }

  buy(side, id) {
    const unit = this.operative(side);
    if (!unit) return false;
    const state = this.purchaseState(side, id);
    const item = ITEM_BY_ID[id];
    if (!state.ok) {
      this.log('purchase_denied', side, { item: item ? formatTier(id, state.tier) : null, reason: state.reason });
      this.cue('purchase_denied', unit, { item: id, reason: state.reason });
      return false;
    }
    if (this.mode === 'practice' && unit.credits < state.price) {
      this.award(side, state.price - unit.credits, null, null, { grant: 'practice' });
    }
    unit.credits -= state.price;
    unit.tiers[id] = state.tier;
    if (item.kind === 'augment') this.applyStats(unit);
    this.log('purchase', side, { item: formatTier(id, state.tier), credits: state.price, balance: unit.credits });
    this.cue('purchase', unit, { item: id, tier: state.tier });
    return true;
  }

  applyStats(unit) {
    const stats = { ...BASE_STATS };
    for (const augment of AUGMENTS) {
      const acquired = augment.tiers[(unit.tiers[augment.id] ?? 0) - 1];
      if (!acquired) continue;
      const { price, description, ...modifiers } = acquired;
      for (const [name, value] of Object.entries(modifiers)) {
        stats[name] = name === 'fireRate' || name === 'mobility' ? BASE_STATS[name] * (1 + value) : BASE_STATS[name] + value;
      }
    }
    if (unit.alive) unit.hp = clamp(unit.hp + (stats.integrity - unit.maxHp), 1, stats.integrity);
    unit.bw = clamp(unit.bw + (stats.bandwidth - unit.maxBw), 0, stats.bandwidth);
    unit.maxHp = stats.integrity;
    unit.maxBw = stats.bandwidth;
    unit.stats = stats;
  }

  resetPractice() {
    if (this.mode !== 'practice') return false;
    const unit = this.player;
    unit.tiers = {};
    unit.cooldowns = {};
    unit.basicCooldown = 0;
    unit.shield = 0;
    unit.shieldUntil = 0;
    unit.dash = null;
    if (unit.casting) this.interruptUplink(unit, 'Trainingsaufbau zurückgesetzt');
    this.applyStats(unit);
    if (unit.alive) {
      unit.hp = unit.maxHp;
      unit.bw = unit.maxBw;
    }
    this.cue('reset', unit);
    return true;
  }

  move(side, x, y) {
    const unit = this.operative(side);
    if (!unit?.alive || this.winner || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (unit.casting) this.interruptUplink(unit, 'Bewegungsbefehl');
    unit.order = { kind: 'move', x: clamp(x, FIELD.left, FIELD.right), y: clamp(y, -FIELD.halfWidth, FIELD.halfWidth) };
    return true;
  }

  attack(side, targetId) {
    const unit = this.operative(side);
    const target = this.unitById.get(targetId);
    if (!unit?.alive || !target?.alive || target.side === side || this.winner) return false;
    if (unit.casting) this.interruptUplink(unit, 'Angriffsbefehl');
    unit.order = { kind: 'attack', targetId };
    return true;
  }

  cast(side, id, x, y, targetId = null) {
    const unit = this.operative(side);
    if (!unit) return false;
    const item = ITEM_BY_ID[id];
    const tier = unit.tiers[id] ?? 0;
    const spec = item?.kind === 'program' ? item.tiers[tier - 1] : null;
    const key = item?.kind === 'program' ? formatTier(id, Math.max(1, tier)) : null;
    const target = this.unitById.get(targetId);
    const enemy = target?.alive && target.side !== side ? target : null;
    let reason = null;
    if (!item || item.kind !== 'program') reason = 'Unbekanntes Program';
    else if (this.winner) reason = 'Die Partie ist beendet';
    else if (!unit.alive) reason = 'Der Wiedereinstieg deines Operative läuft';
    else if (!spec) reason = 'Program noch nicht gekauft';
    else if (unit.casting) reason = 'Uplink wird bereits kanalisiert';
    else if (unit.dash) reason = 'Vektorsprung läuft';
    else if ((unit.cooldowns[id] ?? 0) > 0) reason = 'Program lädt';
    else if (unit.bw < spec.cost) reason = 'Zu wenig Bandwidth';
    if (reason) {
      this.log('program_denied', side, { item: key, source: item?.kind === 'program' ? `program:${id}` : null, target: enemy?.id ?? null, reason });
      this.cue('program_denied', unit, { item: id, reason });
      return false;
    }

    const aim = {
      x: enemy?.x ?? (Number.isFinite(x) ? x : unit.x + Math.cos(unit.dir)),
      y: enemy?.y ?? (Number.isFinite(y) ? y : unit.y + Math.sin(unit.dir)),
    };
    const ratio = Math.min(1, (spec.range ?? 1) / Math.max(distance(unit, aim), 0.001));
    const angle = distance(unit, aim) < 0.001 ? unit.dir : Math.atan2(aim.y - unit.y, aim.x - unit.x);
    const source = `program:${id}`;
    const targeted = id === 'bolt' || id === 'snare' || id === 'override' || id === 'zone';
    unit.bw -= spec.cost;
    unit.cooldowns[id] = spec.cooldown;
    this.log('program_activated', side, { item: key, source, target: id === 'shield' ? side : targeted ? enemy?.id ?? null : null });

    if (id === 'uplink') {
      unit.casting = { id, tier, protected: spec.protected, remaining: spec.duration, total: spec.duration };
      unit.order = null;
      this.animate(unit, 'uplink', spec.duration);
      this.effect('uplink', unit, spec.duration, 2.1, { tier, targetId: unit.id });
      this.log('uplink_start', side, { item: key, source });
      this.cue('uplink_start', unit, { item: id, tier });
      return true;
    }

    this.animate(unit, id === 'dash' ? 'dash' : 'cast', id === 'dash' ? spec.duration : 0.48);
    this.cue(id, unit, { item: id, tier });
    if (id === 'shield') {
      unit.shield = spec.shield + spec.scale * unit.stats.compute;
      unit.shieldUntil = this.time + spec.duration;
      this.effect('shield', unit, spec.duration, 1.75, { tier, targetId: unit.id });
      return true;
    }

    unit.dir = angle;
    if (id === 'dash') {
      const speed = spec.range / spec.duration;
      unit.dash = { dx: Math.cos(angle), dy: Math.sin(angle), speed, remaining: spec.duration };
      unit.order = null;
      this.effect('dash', unit, 0.42, spec.range, { tier, dir: angle });
    } else if (id === 'zone') {
      const point = {
        x: clamp(unit.x + (aim.x - unit.x) * ratio, FIELD.left, FIELD.right),
        y: clamp(unit.y + (aim.y - unit.y) * ratio, -FIELD.halfWidth, FIELD.halfWidth),
        side,
      };
      this.effect('zone', point, (spec.pulses - 1) * 0.7 + 0.6, spec.radius, {
        tier, damageType: 'tech', pulses: spec.pulses, nextPulse: 0.18,
        hit: this.damageProfile(unit, source, 'tech', spec.damage + spec.scale * unit.stats.compute, tier),
      });
    } else {
      const damageType = id === 'override' ? 'override' : 'tech';
      this.launch(unit, null, {
        kind: id, angle, range: spec.range, speed: spec.speed, radius: spec.radius, tier,
        hit: this.damageProfile(unit, source, damageType, spec.damage + spec.scale * unit.stats.compute, tier),
        slow: spec.slow, slowDuration: spec.duration,
      });
    }
    return true;
  }

  animate(unit, animation, length) {
    unit.animation = animation;
    unit.animTime = length;
  }

  interruptUplink(unit, reason) {
    const casting = unit.casting;
    if (!casting) return;
    unit.casting = null;
    for (const effect of this.effects) {
      if (effect.kind === 'uplink' && effect.targetId === unit.id) effect.life = 0;
    }
    this.animate(unit, 'idle', 0);
    this.log('uplink_interrupted', unit.id, { item: formatTier('uplink', casting.tier), source: 'program:uplink', reason });
    this.cue('uplink_interrupted', unit, { tier: casting.tier, reason });
  }

  arriveUplink(unit) {
    const tier = unit.casting.tier;
    unit.casting = null;
    Object.assign(unit, SPAWN_POINT[unit.side]);
    unit.dir = unit.side === 'player' ? 0 : Math.PI;
    this.animate(unit, 'respawn', 0.7);
    this.effect('arrival', unit, 0.85, 2.6, { tier, targetId: unit.id });
    this.log('uplink_arrived', unit.id, { item: formatTier('uplink', tier), source: 'program:uplink' });
    this.cue('uplink_arrived', unit, { tier });
  }

  label(unit) {
    if (unit.kind === 'operative') return `Operative · ${sideName(unit.side)}`;
    if (unit.kind === 'drone') return DRONE_TYPES[unit.variant].name;
    if (unit.kind === 'node') return 'Defense Node';
    return 'Core';
  }

  damageProfile(unit, source, damageType, damage, tier = null) {
    return { actor: unit.id, actorLabel: this.label(unit), side: unit.side, source, damageType, damage, tier };
  }

  launch(unit, target, spec) {
    const angle = spec.angle ?? Math.atan2(target.y - unit.y, target.x - unit.x);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const x = unit.x + dx * 0.36, y = unit.y + dy * 0.36;
    this.projectiles.push({
      id: `p${++this.serial}`, kind: spec.kind, side: unit.side, x, y,
      fromX: x, fromY: y, toX: target?.x ?? x + dx * spec.range,
      toY: target?.y ?? y + dy * spec.range,
      dx, dy, speed: spec.speed, radius: spec.radius ?? 0.22,
      remaining: spec.range ?? 35, hit: spec.hit, source: spec.hit.source,
      damageType: spec.hit.damageType, tier: spec.tier ?? 1,
      targetId: target?.id ?? null, slow: spec.slow, slowDuration: spec.slowDuration,
    });
  }

  basicAttack(unit, target) {
    const kind = unit.kind;
    const source = { operative: 'basic_attack', drone: 'drone', node: 'defense_node', core: 'core' }[kind];
    const siege = kind === 'drone' && unit.variant === 'siege' && isBuilding(target);
    const damage = (kind === 'operative' ? unit.stats.weaponPower : unit.damage) *
      (siege ? 1.35 + Math.max(0, this.time / 60 - 8) * 0.10 : 1);
    const fireRate = kind === 'operative' ? unit.stats.fireRate : unit.fireRate;
    const melee = kind === 'drone' && unit.variant === 'blade';
    unit.basicCooldown = 1 / fireRate;
    unit.dir = Math.atan2(target.y - unit.y, target.x - unit.x);
    this.animate(unit, 'attack', Math.min(0.4, 0.60 / fireRate));
    this.cue(kind === 'operative' ? source : `${kind}_attack`, unit, { target: target.id });
    const hit = this.damageProfile(unit, source, 'kinetic', damage);
    if (melee) {
      this.applyDamage(target, hit);
    } else {
      this.launch(unit, target, {
        kind: { operative: 'basic', drone: 'drone', node: 'node', core: 'core' }[kind],
        speed: { operative: 32, drone: 20, node: 24, core: 26 }[kind], hit,
      });
    }
  }

  applyDamage(target, hit) {
    if (!target.alive || this.winner) return false;
    const item = hit.tier ? formatTier(hit.source.slice(8), hit.tier) : null;
    const fields = { target: target.id, source: hit.source, damage_type: hit.damageType, item };
    if (isBuilding(target) && !target.vulnerable) {
      this.log('damage', hit.actor, { ...fields, amount: 0, blocked: true });
      this.effect('blocked', target, 0.46, target.radius + 0.35, { damageType: hit.damageType, amount: 0, targetId: target.id, tier: hit.tier });
      this.cue('blocked', target, { target: target.id, damageType: hit.damageType });
      return false;
    }
    const armor = target.stats ?? target;
    const defense = hit.damageType === 'kinetic' ? armor.plating : hit.damageType === 'tech' ? armor.firewall : 0;
    const damage = hit.damage * 100 / (100 + (defense ?? 0));
    const absorbed = Math.min(target.shield ?? 0, damage);
    if (absorbed > 0) target.shield -= absorbed;
    const dealt = Math.min(target.hp, damage - absorbed);
    target.hp -= dealt;
    target.lastDamage = this.time;
    const hitUnit = this.unitById.get(hit.actor);
    if (target.kind === 'operative' && hit.actor === otherSide(target.side)) target.lastDuelDamage = this.time;
    if (hitUnit?.alive && hitUnit.kind === 'operative' && target.kind === 'operative') {
      hitUnit.aggressorUntil = this.time + 4;
    }
    if (target.casting && !target.casting.protected) this.interruptUplink(target, 'Eingehender Schaden');
    const event = this.log('damage', hit.actor, { ...fields, amount: precise(dealt), absorbed: precise(absorbed) });
    if (target === this.player) {
      this.incoming.push({ ...event, targetHp: precise(target.hp), attackerLabel: hit.actorLabel });
    }
    this.effect('hit', target, 0.65, target.radius * 0.62, {
      damageType: hit.damageType, amount: precise(dealt), absorbed: precise(absorbed), targetId: target.id, tier: hit.tier,
    });
    this.cue('hit', target, { amount: precise(dealt), absorbed: precise(absorbed), damageType: hit.damageType, source: hit.source, attacker: hit.actor, target: target.id });
    if (target.hp <= 0) this.destroy(target, hit);
    else if (target.kind === 'operative' && target.animTime < 0.12) this.animate(target, 'hit', 0.21);
    return true;
  }

  destroy(target, hit) {
    target.alive = false;
    target.vulnerable = false;
    target.hp = 0;
    target.deadAt = this.time;
    const structure = isBuilding(target);
    const event = structure ? 'structure_destroyed' : 'death';
    this.log(event, hit.actor, { target: target.id, item: hit.tier ? formatTier(hit.source.slice(8), hit.tier) : null, source: hit.source });
    this.animate(target, 'death', structure ? 0.9 : 0.72);
    this.effect(structure ? 'destroyed' : 'death', target, structure ? 1.8 : 0.85, target.radius * 1.65, { targetId: target.id });
    const cues = { operative: 'death', drone: 'drone_destroyed', node: 'node_destroyed', core: 'core_destroyed' };
    this.cue(cues[target.kind], target, { attacker: hit.actor, variant: target.variant, target: target.id });

    if (target.kind === 'operative') {
      this.interruptUplink(target, 'Operative ausgeschaltet');
      this.animate(target, 'death', 0.72);
      target.order = null;
      target.dash = null;
      target.shield = 0;
      target.deathCount += 1;
      target.respawn = this.mode === 'practice' ? 3 : Math.min(32, 9 + Math.floor(this.time / 85) * 2);
      if (target === this.player) {
        this.recap = this.incoming;
        this.incoming = [];
      }
      this.award(hit.side, 250 + Math.min(150, 20 * Math.floor(this.time / 75)), hit.source, target.id);
    } else if (target.kind === 'drone') {
      if (SIDES.includes(hit.actor)) this.award(hit.side, target.reward, hit.source, target.id);
    } else if (target.kind === 'node') {
      this.award(hit.side, target.reward, hit.source, target.id);
      this.refreshStructureOrder(target.side);
    } else if (this.mode === 'match') {
      this.winner = hit.side;
      this.log('match_end', hit.side, { target: target.id, source: hit.source });
      this.cue('match_end', this.operative(hit.side), { target: target.id });
    }
  }

  refreshStructureOrder(side) {
    const structures = this.structures[side];
    let open = true;
    for (const tier of [...NODE_ORDER, 'core']) {
      const structure = structures[tier];
      structure.vulnerable = open && structure.alive;
      if (structure.alive) open = false;
    }
  }

  respawnOperative(unit) {
    const point = this.mode === 'practice' && unit === this.bot ? DUMMY_POINT : SPAWN_POINT[unit.side];
    Object.assign(unit, point, {
      hp: unit.maxHp, bw: unit.maxBw, alive: true, vulnerable: true, respawn: 0,
      dir: unit.side === 'player' ? 0 : Math.PI, slowUntil: 0, slow: 0, shieldUntil: 0,
      basicCooldown: 0, aggressorUntil: 0, lastDamage: -100,
    });
    this.animate(unit, 'respawn', 0.72);
    this.effect('respawn', unit, 0.8, 2.25, { targetId: unit.id });
    this.log('respawn', unit.id);
    this.cue('respawn', unit);
  }

  spawnWave(side, practice = false) {
    const base = SPAWN_POINT[side];
    const facing = direction(side);
    const roles = ['blade', 'blade', 'gunner', 'siege'];
    if (!practice && this.wave >= 8) roles.push('gunner');
    if (!practice && this.wave >= 16) roles.push('blade', 'siege');
    if (!practice && this.wave >= 24) roles.push('gunner');
    const lanes = [-3.1, 2.9, -5.7, 5.0, 0.6, 7.2, -7.1, -1.2];
    const rally = practice ? clamp(this.player.x + (side === 'bot' ? 14 : -8), -106, 106) : base.x + facing * 5;
    const minutes = this.time / 60;
    const scaling = practice ? 1 : 1 + 0.055 * minutes + Math.max(0, minutes - 9) * 0.055;
    roles.forEach((variant, index) => {
      const spec = DRONE_TYPES[variant];
      const y = lanes[index] * facing;
      const hp = spec.hp * scaling;
      const x = rally - facing * (index > 2 ? 2.1 : 0) + facing * (index % 2) * 0.8;
      const unit = this.addUnit({
        id: `drone:${++this.serial}`, kind: 'drone', side, variant, x, y, hp, maxHp: hp,
        radius: spec.radius, dir: side === 'player' ? 0 : Math.PI,
        alive: true, vulnerable: true, animation: 'run', animTime: 0,
        damage: spec.damage * scaling, speed: spec.speed, plating: spec.plating,
        firewall: 5, range: spec.range, fireRate: spec.fireRate, basicCooldown: 0,
        reward: spec.reward + (practice ? 0 : Math.min(16, 3 * Math.floor(minutes / 3))),
        laneY: y, slow: 0, slowUntil: 0, lastDamage: -100, practice,
      });
      this.keepOutsideBuildings(unit);
    });
    if (!practice) this.cue('wave', { id: `core:${side}`, side, x: rally, y: 0 });
  }

  spawnPractice(side = 'bot') {
    if (this.mode !== 'practice' || !SIDES.includes(side)) return false;
    this.spawnWave(side, true);
    return true;
  }

  buildingClearance(unit, building) {
    return unit.radius + building.radius * (building.alive ? 1 : 0.58) + 0.12;
  }

  keepOutsideBuildings(unit) {
    for (const building of this.buildings) {
      const d = distance(unit, building);
      const safe = this.buildingClearance(unit, building);
      if (d >= safe) continue;
      const angle = d < 0.001 ? Math.PI / 2 : Math.atan2(unit.y - building.y, unit.x - building.x);
      unit.x = building.x + (safe + 0.04) * Math.cos(angle);
      unit.y = building.y + (safe + 0.04) * Math.sin(angle);
    }
  }

  tryStep(unit, dx, dy) {
    const x = clamp(unit.x + dx, FIELD.left, FIELD.right);
    const y = clamp(unit.y + dy, -FIELD.halfWidth + unit.radius, FIELD.halfWidth - unit.radius);
    for (const building of this.buildings) {
      const radius = this.buildingClearance(unit, building);
      if (Math.abs(building.x - x) > radius) continue;
      if (Math.hypot(x - building.x, y - building.y) < radius) return false;
    }
    if (Math.abs(x - unit.x) + Math.abs(y - unit.y) < 0.0001) return false;
    unit.x = x;
    unit.y = y;
    return true;
  }

  stepToward(unit, point, speed, dt) {
    let targetX = point.x, targetY = point.y;
    let blocker = null;
    for (const building of this.buildings) {
      const clear = this.buildingClearance(unit, building);
      if (Math.abs(building.x - unit.x) > clear + 3 || distance(unit, building) > clear + 3) continue;
      if (distance(point, building) < clear) continue;
      const limit = clear + 0.18;
      const hit = segmentCircleHit(unit.x, unit.y, targetX - unit.x, targetY - unit.y, building.x, building.y, limit);
      if (hit !== Infinity) {
        blocker = building;
        const fromAngle = Math.atan2(unit.y - building.y, unit.x - building.x);
        const toAngle = Math.atan2(point.y - building.y, point.x - building.x);
        const turn = Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle));
        const hand = unit.detour?.id === building.id ? unit.detour.hand : Math.abs(turn) > 3.10
          ? direction(unit.side) * (unit.y < building.y ? 1 : -1)
          : Math.sign(turn) || 1;
        unit.detour = { id: building.id, hand };
        const angle = fromAngle + hand * 0.48;
        targetX = building.x + (clear + 0.75) * Math.cos(angle);
        targetY = building.y + (clear + 0.75) * Math.sin(angle);
        break;
      }
    }
    if (!blocker) unit.detour = null;
    const dx = targetX - unit.x, dy = targetY - unit.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.035) return false;
    const scale = Math.min(speed * dt / d, 1);
    const mx = dx * scale, my = dy * scale;
    const moved = this.tryStep(unit, mx, my) ||
      (Math.abs(my) > 0.001 && this.tryStep(unit, 0, my)) ||
      (Math.abs(mx) > 0.001 && this.tryStep(unit, mx, 0));
    if (moved) {
      unit.dir = Math.atan2(dy, dx);
      if (unit.animTime <= 0 || unit.animation === 'attack') this.animate(unit, 'run', 0);
    }
    return moved;
  }

  stepOperative(unit, dt) {
    for (const id of Object.keys(unit.cooldowns)) {
      unit.cooldowns[id] = Math.max(0, unit.cooldowns[id] - dt);
    }
    if (!unit.alive) {
      unit.respawn = Math.max(0, unit.respawn - dt);
      if (unit.respawn <= 0) this.respawnOperative(unit);
      return;
    }
    if (unit.shieldUntil <= this.time) unit.shield = 0;
    const base = this.inBase(unit.side);
    unit.hp = Math.min(unit.maxHp, unit.hp + (unit.stats.healthRegen + (base ? 33 + unit.maxHp * 0.03 : 0)) * dt);
    unit.bw = Math.min(unit.maxBw, unit.bw + (unit.stats.bandwidthRegen + (base ? 30 : 0)) * dt);
    if (unit.casting) {
      unit.casting.remaining = Math.max(0, unit.casting.remaining - dt);
      if (unit.casting.remaining <= 0) this.arriveUplink(unit);
      return;
    }
    if (unit.dash) {
      const dash = unit.dash;
      const progress = Math.min(dt, dash.remaining);
      dash.remaining -= progress;
      const step = dash.speed * progress;
      const moved = this.tryStep(unit, dash.dx * step, dash.dy * step);
      if (!moved || dash.remaining <= 0.0001) unit.dash = null;
      return;
    }
    const speed = unit.stats.mobility * (unit.slowUntil > this.time ? 1 - unit.slow : 1);
    if (unit.order?.kind === 'move') {
      if (this.stepToward(unit, unit.order, speed, dt)) return;
      unit.order = null;
    } else if (unit.order?.kind === 'attack') {
      const target = this.unitById.get(unit.order.targetId);
      if (!target?.alive) {
        unit.order = null;
      } else if (distance(unit, target) > unit.stats.range + target.radius) {
        this.stepToward(unit, target, speed, dt);
        return;
      } else {
        unit.dir = Math.atan2(target.y - unit.y, target.x - unit.x);
        if (unit.basicCooldown <= 0 && unit.animation !== 'cast' && unit.animation !== 'respawn') this.basicAttack(unit, target);
      }
    }
    if (unit.animTime <= 0) this.animate(unit, 'idle', 0);
  }

  stepDrone(unit, dt) {
    const facing = direction(unit.side);
    let target = null, best = Infinity;
    for (const enemy of this.units) {
      if (!enemy.alive || enemy.side === unit.side || Math.abs(enemy.x - unit.x) > 11) continue;
      if (isBuilding(enemy) && !enemy.vulnerable) continue;
      const edge = distance(unit, enemy) - enemy.radius;
      if (edge > 9.0) continue;
      const bias = isBuilding(enemy) ? (unit.variant === 'siege' ? -2.6 : 1.65) : enemy.kind === 'operative' ? 0.15 : -0.25;
      if (edge + bias < best) {
        best = edge + bias;
        target = enemy;
      }
    }
    if (target && distance(unit, target) <= unit.range + target.radius) {
      if (unit.basicCooldown <= 0) this.basicAttack(unit, target);
      if (unit.animTime <= 0) this.animate(unit, 'idle', 0);
      return;
    }
    const speed = unit.speed * (unit.slowUntil > this.time ? 1 - unit.slow : 1);
    if (!this.stepToward(unit, target ?? { x: facing * 109, y: unit.laneY }, speed, dt) && unit.animTime <= 0) {
      this.animate(unit, 'idle', 0);
    }
  }

  stepBuilding(unit) {
    if (unit.basicCooldown > 0) return;
    let target = null, best = Infinity;
    for (const enemy of this.units) {
      if (!enemy.alive || enemy.side === unit.side || isBuilding(enemy)) continue;
      const dx = Math.abs(enemy.x - unit.x);
      if (dx > unit.range + enemy.radius) continue;
      const d = distance(unit, enemy);
      if (d > unit.range + enemy.radius) continue;
      const priority = enemy.kind === 'drone' ? 0 : enemy.aggressorUntil > this.time ? -100 : 100;
      if (priority + d < best) {
        best = priority + d;
        target = enemy;
      }
    }
    if (target) this.basicAttack(unit, target);
  }

  stepProjectiles(dt) {
    const survivors = [];
    for (const shot of this.projectiles) {
      if (this.winner) break;
      const step = Math.min(shot.remaining, shot.speed * dt);
      if (shot.targetId) {
        const target = this.unitById.get(shot.targetId);
        if (!target?.alive) continue;
        const dx = target.x - shot.x, dy = target.y - shot.y;
        const d = Math.hypot(dx, dy);
        shot.toX = target.x;
        shot.toY = target.y;
        if (d <= step + target.radius * 0.62) {
          this.applyDamage(target, shot.hit);
          continue;
        }
        shot.dx = dx / d;
        shot.dy = dy / d;
      } else {
        let found = null, first = Infinity;
        for (const target of this.units) {
          if (!target.alive || target.side === shot.side || Math.abs(target.x - shot.x) > step + target.radius + shot.radius) continue;
          const ratio = segmentCircleHit(shot.x, shot.y, shot.dx * step, shot.dy * step, target.x, target.y, target.radius + shot.radius);
          if (ratio < first) {
            first = ratio;
            found = target;
          }
        }
        if (found) {
          const applied = this.applyDamage(found, shot.hit);
          if (applied && found.alive && !isBuilding(found) && shot.slow) {
            found.slow = shot.slow;
            found.slowUntil = this.time + shot.slowDuration;
            this.effect('snare', found, shot.slowDuration, found.radius + 0.72, {
              targetId: found.id, tier: shot.tier, damageType: shot.damageType,
            });
          }
          continue;
        }
      }
      shot.x += shot.dx * step;
      shot.y += shot.dy * step;
      shot.remaining -= step;
      if (shot.remaining > 0.0001) survivors.push(shot);
    }
    this.projectiles = survivors;
  }

  stepEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (this.winner) return;
      const effect = this.effects[i];
      const target = this.unitById.get(effect.targetId);
      if (target && ['shield', 'snare', 'uplink'].includes(effect.kind)) {
        effect.x = target.x;
        effect.y = target.y;
        if (!target.alive || (effect.kind === 'shield' && target.shield <= 0)) effect.life = 0;
      }
      effect.life -= dt;
      if (effect.life <= 0) {
        this.effects.splice(i, 1);
        continue;
      }
      if (effect.kind !== 'zone' || effect.pulses <= 0) continue;
      effect.nextPulse -= dt;
      if (effect.nextPulse > 0) continue;
      effect.nextPulse += 0.7;
      effect.pulses -= 1;
      for (const unit of this.units) {
        if (this.winner) return;
        if (unit.alive && unit.side !== effect.side && distance(unit, effect) <= effect.radius + unit.radius * 0.5) {
          this.applyDamage(unit, effect.hit);
        }
      }
    }
  }

  getBotProgram(id) {
    const bot = this.bot;
    const spec = ITEM_BY_ID[id].tiers[(bot.tiers[id] ?? 0) - 1];
    return spec && !bot.dash && !bot.casting && (bot.cooldowns[id] ?? 0) <= 0 && bot.bw >= spec.cost ? spec : null;
  }

  botUse(id, target = null) {
    const spec = this.getBotProgram(id);
    const offensive = ['bolt', 'snare', 'zone', 'override'].includes(id);
    if (!spec || (offensive && this.time < this.nextBotOffensive) ||
        (target && distance(this.bot, target) > (spec.range ?? Infinity) + (target.radius ?? 0))) return false;
    const used = this.cast('bot', id, target?.x, target?.y, target?.id);
    if (offensive && used) this.nextBotOffensive = this.time + 1.45;
    return used;
  }

  thinkBot() {
    const bot = this.bot;
    let shopping = this.inBase('bot') || !bot.alive;
    if (shopping) {
      while (this.botBuilding < BOT_BUILD.length) {
        const id = BOT_BUILD[this.botBuilding];
        if (!this.purchaseState('bot', id).ok) break;
        this.buy('bot', id);
        this.botBuilding++;
      }
    }
    if (!bot.alive || bot.casting) return;

    const human = this.player;
    const humanDistance = human.alive ? distance(bot, human) : Infinity;
    const visibleThreat = humanDistance < 11;
    const health = bot.hp / bot.maxHp;
    const next = ITEM_BY_ID[BOT_BUILD[this.botBuilding]];
    const nextPrice = next?.tiers[bot.tiers[next.id] ?? 0]?.price ?? Infinity;
    const affordable = bot.credits >= nextPrice;
    const alliedDrones = this.units.filter(unit => unit.alive && unit.side === 'bot' && unit.kind === 'drone');
    const enemyDrones = this.units.filter(unit => unit.alive && unit.side === 'player' && unit.kind === 'drone');
    const incomingDanger = this.projectiles.some(shot => shot.side === 'player' &&
      (shot.targetId === bot.id || distance(shot, bot) < 3.5));
    const attackable = NODE_ORDER.map(tier => this.structures.player[tier]).find(unit => unit.alive) ?? this.structures.player.core;
    const shelter = this.structures.bot.core;

    const losingDuel = visibleThreat && health < 0.64 && this.time - (bot.lastDuelDamage ?? -100) < 2.4;
    if (losingDuel || health < 0.36 || (health < 0.49 && visibleThreat && affordable) ||
        (affordable && bot.credits > 1000 && !visibleThreat && human.x > -36 && this.time - bot.lastDamage > 4)) {
      this.botRetreating = true;
    }
    if (shopping && health > 0.85) this.botRetreating = false;
    if (this.botRetreating || (shopping && health < 0.85)) {
      if (shopping) {
        bot.order = null;
        return;
      }
      const samePoint = { x: SPAWN_POINT.bot.x, y: bot.y > 0 ? 5.5 : -5.5 };
      if (humanDistance > 13 && !incomingDanger && !enemyDrones.some(unit => distance(unit, bot) < 8) &&
          !this.inThreatRadius(bot, attackable) && bot.x < shelter.x - 42 && this.botUse('uplink')) return;
      if (visibleThreat && health < 0.42) this.botUse('shield');
      if (humanDistance < 11 && this.botUse('snare', human)) {
        this.move('bot', samePoint.x, samePoint.y);
        return;
      }
      if (humanDistance < 10 && this.getBotProgram('dash')) this.cast('bot', 'dash', samePoint.x, samePoint.y);
      this.move('bot', samePoint.x, samePoint.y);
      return;
    }

    const humanFortified = human.x < -FIELD.baseStart;
    const alliedNear = alliedDrones.some(unit => distance(unit, attackable) <= attackable.range + unit.radius + 0.8);
    const canFightHuman = humanDistance < bot.stats.range + 1.1 && !humanFortified &&
      (!this.inThreatRadius(bot, attackable) || alliedNear || health > 0.82);
    const nearbyDrones = enemyDrones.filter(unit => distance(unit, bot) < 12);
    const lastHit = nearbyDrones.filter(unit => distance(unit, bot) <= bot.stats.range + unit.radius &&
      unit.hp <= bot.stats.weaponPower * 100 / (100 + unit.plating) * 1.06)
      .sort((a, b) => a.hp - b.hp)[0];
    const enemyCoreNear = attackable.kind === 'core' && distance(bot, attackable) < 15.8;
    const pursueHuman = canFightHuman && (!enemyCoreNear || humanDistance < 6.2 || human.hp < bot.stats.weaponPower * 2);
    if (incomingDanger && (pursueHuman || this.inThreatRadius(bot, attackable)) && health < 0.72 && bot.shield < 5) this.botUse('shield');

    if (pursueHuman && (humanDistance < 7.8 || !lastHit)) {
      const ready = human.hp < 380 && this.botUse('override', human)
        || (humanDistance > 5.5 && this.botUse('snare', human))
        || this.botUse('bolt', human)
        || (visibleThreat && nearbyDrones.length > 1 && this.botUse('zone', human));
      if (!ready && humanDistance > bot.stats.range + 2.6 && humanDistance < 11 && human.hp < bot.hp * 0.38) {
        this.botUse('dash', human);
      }
      this.attack('bot', human.id);
      return;
    }
    if (lastHit) {
      this.attack('bot', lastHit.id);
      return;
    }

    const targetDistance = distance(bot, attackable);
    const vulnerableRange = targetDistance <= bot.stats.range + attackable.radius + 2.5;
    if (attackable.alive && vulnerableRange && (alliedNear || health > 0.78 || enemyCoreNear)) {
      this.botUse('override', attackable) || this.botUse('zone', attackable) || this.botUse('bolt', attackable);
      this.attack('bot', attackable.id);
      return;
    }
    if (nearbyDrones.length) {
      const target = nearbyDrones.reduce((best, drone) => drone.hp + 5 * distance(drone, bot) < best.hp + 5 * distance(best, bot) ? drone : best);
      if (nearbyDrones.length >= 3) this.botUse('zone', target);
      else if (target.hp < 180 && target.hp > bot.stats.weaponPower * 1.2) this.botUse('bolt', target);
      this.attack('bot', target.id);
      return;
    }
    if (attackable.alive && targetDistance < attackable.range + 6) {
      this.botUse('override', attackable) || this.botUse('bolt', attackable);
      if (alliedNear || health > 0.84) {
        this.attack('bot', attackable.id);
      } else {
        this.move('bot', attackable.x + attackable.range + 1.5, 4.2);
      }
      return;
    }
    this.move('bot', attackable.x + 6.7, 3.6);
  }

  inThreatRadius(unit, structure) {
    return structure.alive && distance(unit, structure) <= structure.range + unit.radius + 0.55;
  }

  tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0 || this.winner) return;
    this.remainingTime += Math.min(dt, 10);
    while (this.remainingTime + 0.000001 >= STEP && !this.winner) {
      this.remainingTime = Math.max(0, this.remainingTime - STEP);
      this.elapsedSteps++;
      this.time = this.elapsedSteps * STEP;
      this.step(STEP);
    }
  }

  step(dt) {
    while (this.time + 0.000001 >= this.nextIncome && this.mode === 'match') {
      for (const side of SIDES) this.award(side, PASSIVE_CREDITS, 'passive');
      this.nextIncome++;
    }
    if (this.autoWaves && this.time >= this.nextWave) {
      this.wave++;
      this.nextWave += WAVE_INTERVAL;
      for (const side of SIDES) this.spawnWave(side);
    }
    if (this.autoBot && this.time >= this.nextThink) {
      this.nextThink = this.time + 0.34;
      this.thinkBot();
    }
    for (const unit of this.units) {
      if (this.winner) return;
      unit.animTime = Math.max(0, unit.animTime - dt);
      unit.basicCooldown = Math.max(0, unit.basicCooldown - dt);
      if (unit.kind === 'operative') this.stepOperative(unit, dt);
      else if (unit.alive && unit.kind === 'drone') this.stepDrone(unit, dt);
      else if (unit.alive) this.stepBuilding(unit);
    }
    this.stepProjectiles(dt);
    this.stepEffects(dt);
    for (let i = this.units.length - 1; i >= 0; i--) {
      const unit = this.units[i];
      if (unit.kind === 'drone' && !unit.alive && this.time - unit.deadAt > 0.85) {
        this.units.splice(i, 1);
        this.unitById.delete(unit.id);
      }
    }
  }
}
