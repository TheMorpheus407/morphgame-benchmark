// NAHT — simulation core. No rendering, no DOM: runs in the browser and in Node (balance tests).
// World coordinates: x along the lane (Kobalt owns negative x, Kupfer positive x), z across the lane, y is up.
import { MAP, BAL, STRUCT_SLOTS, SIDE_KEYS, TEAM_PLAYER, TEAM_BOT, KINETIC, TECH, OVERRIDE, mitigation } from '../config.js';
import { mulberry32 } from './rng.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hypot = Math.hypot;
const round1 = (v) => Math.round(v * 10) / 10;

export const DENY = {
  dead: 'Ausgeschaltet',
  stunned: 'Betäubt',
  dashing: 'Im Phasensprung',
  cooldown: 'Abklingzeit läuft',
  bandwidth: 'Nicht genug Bandwidth',
  notOwned: 'Program nicht gekauft',
  inBase: 'Bereits in der Basis',
  credits: 'Nicht genug Credits',
  baseOnly: 'Nur in der Basis oder während des Respawns',
  maxTier: 'Maximale Stufe erreicht',
  unknown: 'Unbekanntes Item'
};

export class World {
  constructor(opts = {}) {
    this.mode = opts.mode || 'match';
    this.shop = opts.shop;
    this.items = new Map(this.shop.items.map((it) => [it.id, it]));
    this.rng = mulberry32(opts.seed === undefined ? 20260103 : opts.seed);
    this.startedAt = opts.startedAt || new Date().toISOString();
    this.practice = this.mode === 'practice';
    this.time = 0;
    this.tick = 0;
    this.events = [];
    this.fx = [];
    this.nextId = 1;
    this.drones = [];
    this.projectiles = [];
    this.zones = [];
    this.winner = null;
    this.ended = false;
    this.waveIndex = 0;
    this.nextWaveAt = BAL.waves.firstAt;
    this.passiveTimer = 0;
    this.structures = this.makeStructures();
    this.ops = [this.makeOperative(TEAM_PLAYER), this.makeOperative(TEAM_BOT)];
    if (this.practice) {
      const bot = this.ops[TEAM_BOT];
      bot.dummy = true;
      bot.alive = false;
      bot.respawnTimer = Infinity;
      bot.credits = Infinity;
      this.ops[TEAM_PLAYER].credits = Infinity;
    } else {
      for (const op of this.ops) this.awardCredits(op, this.shop.startingCredits, 'passive', 'Startguthaben', 'starting');
    }
  }

  // ---------------------------------------------------------------- construction

  makeOperative(team) {
    const dir = team === TEAM_PLAYER ? -1 : 1;
    const op = {
      // The id is the string byId() and every target reference use; drones and structures keep their own ids.
      kind: 'operative', team, id: 'op' + team, key: SIDE_KEYS[team], dummy: false,
      x: dir * MAP.spawnX, z: MAP.spawnZ, px: dir * MAP.spawnX, pz: MAP.spawnZ,
      facing: team === TEAM_PLAYER ? 0 : Math.PI,
      radius: BAL.operative.radius,
      alive: true, hp: BAL.operative.integrity, bw: BAL.operative.bandwidth,
      shield: 0, shieldMax: 0, shieldTime: 0, shieldHeal: 0,
      items: {}, stats: null,
      cooldowns: {}, attackTimer: 0, attackLock: 0,
      order: { type: 'idle', x: 0, z: 0, targetId: null },
      channel: null, dash: null,
      stun: 0, slowFactor: 0, slowTime: 0, boostFactor: 0, boostTime: 0,
      respawnTimer: 0, deaths: 0, kills: 0, lastHits: 0, nodesDestroyed: 0,
      credits: 0, creditsEarned: 0, creditsSpent: 0,
      damageLog: [], lastDeath: null,
      anim: { name: 'idle', seq: 0 },
      moving: false, inBase: true
    };
    this.recomputeStats(op);
    op.hp = op.stats.integrity;
    op.bw = op.stats.bandwidth;
    return op;
  }

  makeStructures() {
    const list = [];
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      const z = team === TEAM_PLAYER ? -MAP.nodeZ : MAP.nodeZ;
      STRUCT_SLOTS.forEach((slot, index) => {
        const hp = BAL.structures.node[slot].hp;
        list.push({
          kind: 'structure', type: 'node', slot, index, team, id: 'n' + team + slot,
          key: 'node:' + SIDE_KEYS[team] + ':' + slot,
          x: dir * MAP[slot + 'X'], z, px: dir * MAP[slot + 'X'], pz: z,
          radius: BAL.structures.nodeRadius, hp, maxHp: hp, alive: true,
          cooldown: 1, targetId: null, aggroId: null, aggroTime: 0, lastHitTime: -99, destroyedAt: null
        });
      });
      const coreHp = BAL.structures.core.hp;
      list.push({
        kind: 'structure', type: 'core', slot: 'core', index: 3, team, id: 'c' + team,
        key: 'core:' + SIDE_KEYS[team],
        x: dir * MAP.coreX, z: 0, px: dir * MAP.coreX, pz: 0,
        radius: BAL.structures.coreRadius, hp: coreHp, maxHp: coreHp, alive: true,
        cooldown: 1, targetId: null, aggroId: null, aggroTime: 0, lastHitTime: -99, destroyedAt: null
      });
    }
    return list;
  }

  // ---------------------------------------------------------------- helpers

  logId(ent) {
    if (!ent) return null;
    if (ent.kind === 'operative') return ent.key;
    if (ent.kind === 'drone') return 'drone:' + ent.id;
    if (ent.kind === 'structure') return ent.key;
    return null;
  }

  log(type, actor, target, f = {}) {
    const ev = {
      t: Math.round(this.time * 1000) / 1000,
      type,
      actor: actor === undefined ? null : actor,
      target: target === undefined ? null : target,
      item: f.item === undefined ? null : f.item,
      source: f.source === undefined ? null : f.source,
      damage_type: f.damage_type === undefined ? null : f.damage_type,
      amount: f.amount === undefined ? null : f.amount,
      credits: f.credits === undefined ? null : f.credits,
      reason: f.reason === undefined ? null : f.reason
    };
    if (f.extra) Object.assign(ev, f.extra);
    this.events.push(ev);
    return ev;
  }

  emit(type, data = {}) {
    this.fx.push(Object.assign({ type, t: this.time }, data));
  }

  recomputeStats(op) {
    const s = Object.assign({}, BAL.operative);
    for (const id of Object.keys(op.items)) {
      const it = this.items.get(id);
      if (it && it.type === 'augment') s[it.stat] += it.tiers[op.items[id] - 1].value;
    }
    op.stats = s;
    if (op.hp > s.integrity) op.hp = s.integrity;
    if (op.bw > s.bandwidth) op.bw = s.bandwidth;
    return s;
  }

  programParams(op, programId) {
    const tier = op.items[programId];
    if (!tier) return null;
    const it = this.items.get(programId);
    if (!it || it.type !== 'program') return null;
    return it.tiers[tier - 1];
  }

  tierOf(op, itemId) { return op.items[itemId] || 0; }

  inBase(op) { return op.team === TEAM_PLAYER ? op.x <= -MAP.baseInnerX : op.x >= MAP.baseInnerX; }

  isVulnerable(s) {
    if (!s.alive) return false;
    if (s.type === 'core') {
      return STRUCT_SLOTS.every((slot) => !this.structures.find((n) => n.team === s.team && n.slot === slot).alive);
    }
    for (let i = 0; i < s.index; i++) {
      const prev = this.structures.find((n) => n.team === s.team && n.slot === STRUCT_SLOTS[i]);
      if (prev.alive) return false;
    }
    return true;
  }

  nextVulnerableStructure(team) {
    for (const slot of STRUCT_SLOTS) {
      const n = this.structures.find((s) => s.team === team && s.slot === slot);
      if (n.alive) return n;
    }
    return this.structures.find((s) => s.team === team && s.type === 'core');
  }

  byId(id) {
    if (id === null || id === undefined) return null;
    if (id === 'op0') return this.ops[0];
    if (id === 'op1') return this.ops[1];
    for (const d of this.drones) if (d.id === id) return d;
    for (const s of this.structures) if (s.id === id) return s;
    return null;
  }

  setAnim(op, name) {
    if (op.anim.name !== name) { op.anim.name = name; op.anim.seq++; }
  }

  // ---------------------------------------------------------------- economy

  awardCredits(op, amount, source, reason, kind) {
    if (this.practice) return;
    if (!Number.isFinite(amount) || amount <= 0) return;
    op.credits += amount;
    op.creditsEarned += amount;
    this.log('credit_award', op.key, null, { source, credits: round1(amount), extra: { reason: reason || null, kind: kind || null, balance: round1(op.credits) } });
  }

  canBuy(op, itemId) {
    const it = this.items.get(itemId);
    if (!it) return { ok: false, reason: DENY.unknown };
    const tier = this.tierOf(op, itemId);
    if (tier >= it.tiers.length) return { ok: false, reason: DENY.maxTier };
    const price = it.tiers[tier].price;
    if (!this.practice && op.credits < price) return { ok: false, reason: DENY.credits };
    if (!this.practice && op.alive && !this.inBase(op)) return { ok: false, reason: DENY.baseOnly };
    return { ok: true, tier: tier + 1, price };
  }

  buy(op, itemId) {
    const check = this.canBuy(op, itemId);
    if (!check.ok) {
      this.log('purchase_denied', op.key, null, { item: itemId, reason: check.reason });
      this.emit('denied', { actor: op.key, item: itemId, reason: check.reason });
      return check;
    }
    const it = this.items.get(itemId);
    op.items[itemId] = check.tier;
    if (!this.practice) {
      op.credits -= check.price;
      op.creditsSpent += check.price;
    }
    this.recomputeStats(op);
    if (it.type === 'augment') {
      // a new maximum also tops the bar up so the purchase is felt at once
      if (it.stat === 'integrity') op.hp = Math.min(op.stats.integrity, op.hp + it.tiers[check.tier - 1].value);
      if (it.stat === 'bandwidth') op.bw = Math.min(op.stats.bandwidth, op.bw + it.tiers[check.tier - 1].value);
    } else if (op.cooldowns[itemId] === undefined) {
      op.cooldowns[itemId] = 0;
    }
    this.log('purchase', op.key, null, {
      item: itemId + ':' + check.tier,
      credits: this.practice ? null : check.price,
      extra: { name: it.name, tier: check.tier, price: check.price, balance: this.practice ? null : round1(op.credits) }
    });
    this.emit('purchase', { actor: op.key, item: itemId, tier: check.tier });
    return { ok: true, tier: check.tier, price: check.price };
  }

  // ---------------------------------------------------------------- commands (identical for the human and the bot)

  commandMove(op, x, z) {
    if (!op.alive) return { ok: false, reason: DENY.dead };
    this.cancelChannel(op, 'Bewegung');
    op.order = { type: 'move', x: clamp(x, -MAP.halfLength, MAP.halfLength), z: clamp(z, -MAP.laneHalfWidth, MAP.laneHalfWidth), targetId: null };
    return { ok: true };
  }

  commandAttack(op, targetId) {
    if (!op.alive) return { ok: false, reason: DENY.dead };
    const t = this.byId(targetId);
    if (!t || t.team === op.team || (t.kind !== 'structure' && !t.alive)) return { ok: false, reason: 'Kein gültiges Ziel' };
    this.cancelChannel(op, 'Bewegung');
    op.order = { type: 'attack', x: t.x, z: t.z, targetId };
    return { ok: true };
  }

  commandAttackMove(op, x, z) {
    if (!op.alive) return { ok: false, reason: DENY.dead };
    this.cancelChannel(op, 'Bewegung');
    op.order = { type: 'amove', x: clamp(x, -MAP.halfLength, MAP.halfLength), z: clamp(z, -MAP.laneHalfWidth, MAP.laneHalfWidth), targetId: null };
    return { ok: true };
  }

  commandStop(op) {
    if (!op.alive) return { ok: false, reason: DENY.dead };
    this.cancelChannel(op, 'Bewegung');
    op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
    return { ok: true };
  }

  cancelChannel(op, reason) {
    if (!op.channel) return;
    op.channel = null;
    this.log('uplink_interrupted', op.key, null, { item: 'prog_uplink:' + op.items.prog_uplink, reason });
    this.emit('uplink_interrupt', { actor: op.key, x: op.x, z: op.z });
    if (op.alive) this.setAnim(op, 'idle');
  }

  canCast(op, programId) {
    const p = this.programParams(op, programId);
    if (!p) return { ok: false, reason: DENY.notOwned };
    if (!op.alive) return { ok: false, reason: DENY.dead };
    if (op.stun > 0) return { ok: false, reason: DENY.stunned };
    if (op.dash) return { ok: false, reason: DENY.dashing };
    if ((op.cooldowns[programId] || 0) > 0) return { ok: false, reason: DENY.cooldown };
    if (op.bw < p.cost) return { ok: false, reason: DENY.bandwidth };
    if (programId === 'prog_uplink' && this.inBase(op)) return { ok: false, reason: DENY.inBase };
    return { ok: true, params: p };
  }

  commandProgram(op, programId, aimX, aimZ) {
    const check = this.canCast(op, programId);
    if (!check.ok) {
      this.log('program_denied', op.key, null, { item: programId, reason: check.reason });
      this.emit('denied', { actor: op.key, item: programId, reason: check.reason });
      return check;
    }
    const p = check.params;
    const tier = op.items[programId];
    const compute = op.stats.compute;
    let dx = (aimX === undefined ? op.x + Math.cos(op.facing) : aimX) - op.x;
    let dz = (aimZ === undefined ? op.z + Math.sin(op.facing) : aimZ) - op.z;
    let len = hypot(dx, dz);
    if (len < 1e-4) { dx = Math.cos(op.facing); dz = Math.sin(op.facing); len = 1; }
    const ux = dx / len, uz = dz / len;
    if (programId !== 'prog_uplink') this.cancelChannel(op, 'Abgebrochen');
    op.bw -= p.cost;
    op.cooldowns[programId] = p.cooldown;
    let target = null;
    const aimDist = (maxRange) => Math.min(len, maxRange);

    if (programId === 'prog_bolt') {
      this.spawnProjectile({
        kind: 'bolt', team: op.team, ownerKey: op.key, x: op.x + ux * 0.8, z: op.z + uz * 0.8,
        dirx: ux, dirz: uz, speed: p.speed, remaining: p.range - 0.8, width: p.width,
        damage: p.damage * compute, dtype: TECH, source: 'program:prog_bolt', programId, tier, pierce: p.pierce, hit: new Set()
      });
      op.facing = Math.atan2(uz, ux);
      this.setAnim(op, 'cast');
    } else if (programId === 'prog_lance') {
      const end = aimDist(p.range);
      const ex = op.x + ux * end, ez = op.z + uz * end;
      for (const e of this.enemiesOf(op.team)) {
        if (e.kind === 'operative' && !e.alive) continue;
        // distance from the entity centre to the beam segment
        const t = clamp((e.x - op.x) * ux + (e.z - op.z) * uz, 0, end);
        const cx = op.x + ux * t, cz = op.z + uz * t;
        if (hypot(e.x - cx, e.z - cz) <= e.radius + p.width / 2) {
          this.applyDamage(e, p.damage * compute, OVERRIDE, op, 'program:prog_lance', { programId });
        }
      }
      op.facing = Math.atan2(uz, ux);
      this.setAnim(op, 'cast');
      this.emit('lance', { actor: op.key, x0: op.x, z0: op.z, x1: ex, z1: ez, width: p.width, tier });
    } else if (programId === 'prog_dash') {
      op.dash = { dirx: ux, dirz: uz, remaining: p.distance, speed: p.distance / p.duration };
      op.facing = Math.atan2(uz, ux);
      op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
      if (p.speedBoost > 0) { op.boostFactor = p.speedBoost; op.boostTime = p.boostTime; }
      this.setAnim(op, 'dash');
      this.emit('dash', { actor: op.key, x: op.x, z: op.z, dirx: ux, dirz: uz, distance: p.distance, tier });
    } else if (programId === 'prog_shield') {
      const absorb = p.absorb * compute;
      op.shield = absorb; op.shieldMax = absorb; op.shieldTime = p.duration; op.shieldHeal = p.healOnExpire * compute;
      target = op.key;
      this.setAnim(op, 'cast');
      this.emit('shield', { actor: op.key, x: op.x, z: op.z, amount: absorb, duration: p.duration, tier });
    } else if (programId === 'prog_jam') {
      const d = aimDist(p.range);
      const cx = op.x + ux * d, cz = op.z + uz * d;
      for (const e of this.enemiesOf(op.team)) {
        if (e.kind === 'operative' && !e.alive) continue;
        if (hypot(e.x - cx, e.z - cz) > e.radius + p.radius) continue;
        if (e.kind === 'structure') { this.applyDamage(e, p.damage * compute, TECH, op, 'program:prog_jam', { programId }); continue; }
        this.applyDamage(e, p.damage * compute, TECH, op, 'program:prog_jam', { programId });
        if (e.alive === false) continue;
        if (e.kind === 'operative') {
          if (p.stun > 0) e.stun = Math.max(e.stun, p.stun);
          e.slowFactor = Math.max(e.slowFactor, p.slow); e.slowTime = Math.max(e.slowTime, p.slowTime);
          this.cancelChannel(e, 'Schaden');
        } else if (e.kind === 'drone') {
          e.stun = Math.max(e.stun, p.stun);
          e.slowFactor = Math.max(e.slowFactor, p.slow); e.slowTime = Math.max(e.slowTime, p.slowTime);
        }
      }
      op.facing = Math.atan2(uz, ux);
      this.setAnim(op, 'cast');
      this.emit('jam', { actor: op.key, x: cx, z: cz, radius: p.radius, tier });
    } else if (programId === 'prog_zone') {
      const d = aimDist(p.range);
      const zone = {
        id: this.nextId++, kind: 'zone', team: op.team, ownerKey: op.key, x: op.x + ux * d, z: op.z + uz * d,
        radius: p.radius, remaining: p.duration, duration: p.duration, dps: p.dps * compute, slow: p.slow,
        tick: 0, programId, tier, source: 'program:prog_zone'
      };
      this.zones.push(zone);
      op.facing = Math.atan2(uz, ux);
      this.setAnim(op, 'cast');
      this.emit('zone', { actor: op.key, zoneId: zone.id, x: zone.x, z: zone.z, radius: zone.radius, duration: zone.duration, tier });
    } else if (programId === 'prog_uplink') {
      op.channel = { t: 0, duration: p.channel, interruptedByDamage: p.interruptedByDamage, tier, arrivalShield: p.arrivalShield * compute };
      op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
      this.setAnim(op, 'channel');
      this.log('uplink_start', op.key, null, { item: 'prog_uplink:' + tier });
      this.emit('uplink_start', { actor: op.key, x: op.x, z: op.z, duration: p.channel, tier });
    }

    if (programId !== 'prog_uplink' && programId !== 'prog_dash') op.anim.seq++;
    this.log('program_activated', op.key, target, { item: programId + ':' + tier, source: 'program:' + programId });
    this.emit('cast', { actor: op.key, item: programId, tier, x: op.x, z: op.z });
    return { ok: true, tier };
  }

  // ---------------------------------------------------------------- entities

  enemiesOf(team) {
    const out = [];
    for (const d of this.drones) if (d.team !== team) out.push(d);
    for (const s of this.structures) if (s.team !== team && s.alive) out.push(s);
    const op = this.ops[team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER];
    if (op.alive) out.push(op);
    return out;
  }

  spawnDrone(type, team, x, z, scale) {
    const c = BAL.drones[type];
    if (typeof scale === 'number') scale = { hp: scale, damage: scale };
    if (!scale) scale = { hp: 1, damage: 1 };
    const d = {
      kind: 'drone', type, team, id: this.nextId++, name: c.name,
      x, z, px: x, pz: z, facing: team === TEAM_PLAYER ? 0 : Math.PI,
      radius: c.radius, hp: c.hp * scale.hp, maxHp: c.hp * scale.hp, damage: c.damage * scale.damage,
      alive: true, attackTimer: 0.3 + this.rng() * 0.4, retarget: 0, targetId: null,
      stun: 0, slowFactor: 0, slowTime: 0, laneZ: z, born: this.time,
      anim: { name: 'idle', seq: 0, attackT: -9 }
    };
    this.drones.push(d);
    this.emit('drone_spawn', { id: d.id, droneType: type, team, x, z });
    return d;
  }

  waveComposition(n) {
    // Waves stay small on purpose: the Operative, not the Drones, decides a clash. Every third wave is a
    // reinforcement wave with a Brecher; the escalation over the match is mostly pressure on structures.
    const r = BAL.waves.reinforcementEvery;
    const list = [];
    const gunners = 3 + (n >= 12 ? 1 : 0);
    const wasps = 2 + (n >= 22 ? 1 : 0);
    const breakers = n % r === 0 ? 1 : 0;
    for (let i = 0; i < gunners; i++) list.push('gunner');
    for (let i = 0; i < wasps; i++) list.push('wasp');
    for (let i = 0; i < breakers; i++) list.push('breaker');
    return list;
  }

  spawnWave() {
    this.waveIndex++;
    const n = this.waveIndex;
    const minutes = this.time / 60;
    const scale = {
      hp: 1 + BAL.waves.escalationHpPerMinute * minutes,
      damage: 1 + BAL.waves.escalationDamagePerMinute * minutes
    };
    const comp = this.waveComposition(n);
    const reinforcement = n % BAL.waves.reinforcementEvery === 0;
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      const alive = this.drones.filter((d) => d.team === team).length;
      const room = Math.max(0, BAL.waves.maxPerSide - alive);
      const mine = comp.slice(0, room);
      const count = mine.length;
      mine.forEach((type, i) => {
        const lane = count > 1 ? (i / (count - 1) - 0.5) * 2 : 0;      // -1 .. 1
        const z = clamp(lane * (MAP.droneLaneHalfWidth - 1.2), -MAP.droneLaneHalfWidth, MAP.droneLaneHalfWidth);
        const row = type === 'breaker' ? 0 : type === 'gunner' ? 1 : 2;
        const x = dir * (MAP.droneSpawnX + row * 2.2 + (i % 2) * 0.9);
        this.spawnDrone(type, team, x, z, scale);
      });
    }
    this.emit('wave', { index: n, reinforcement, count: comp.length });
    void comp;
    return n;
  }

  spawnProjectile(p) {
    p.id = this.nextId++;
    p.kind = p.kind || 'basic';
    p.px = p.x; p.pz = p.z;
    p.alive = true;
    p.age = 0;
    this.projectiles.push(p);
    return p;
  }

  // ---------------------------------------------------------------- damage

  applyDamage(target, raw, dtype, attacker, source, opts = {}) {
    if (this.ended || raw <= 0) return 0;
    const attackerId = this.logId(attacker);
    if (target.kind === 'structure') {
      if (!this.isVulnerable(target)) {
        this.log('damage', attackerId, target.key, { source, damage_type: dtype, amount: 0, extra: { blocked: true } });
        this.emit('blocked', { x: target.x, z: target.z, targetId: target.id, team: target.team });
        return 0;
      }
      const pressure = attacker && attacker.kind === 'drone' ? 1 + BAL.waves.structurePressurePerMinute * (this.time / 60) : 1;
      const opMult = attacker && attacker.kind === 'operative' ? BAL.structures.operativeMult : 1;
      const amount = raw * (opts.structureMult === undefined ? 1 : opts.structureMult) * pressure * opMult;
      const dealt = Math.min(target.hp, amount);
      target.hp -= amount;
      target.lastHitTime = this.time;
      this.log('damage', attackerId, target.key, { source, damage_type: dtype, amount: round1(dealt), extra: { hp: round1(Math.max(0, target.hp)) } });
      this.emit('hit', { x: target.x, z: target.z, targetId: target.id, targetKind: 'structure', dtype, amount: dealt, team: target.team, attackerTeam: attacker ? attacker.team : null });
      if (target.hp <= 0) this.destroyStructure(target, attacker, source);
      return dealt;
    }

    if (target.kind === 'operative') {
      if (!target.alive) return 0;
      let amount = attacker && attacker.kind === 'drone' ? raw * BAL.drones.droneVsOperative : raw;
      if (dtype === KINETIC) amount *= mitigation(target.stats.plating);
      else if (dtype === TECH) amount *= mitigation(target.stats.firewall);
      let absorbed = 0;
      if (target.shield > 0) {
        absorbed = Math.min(target.shield, amount);
        target.shield -= absorbed;
      }
      const hpLoss = Math.min(target.hp, amount - absorbed);
      target.hp -= hpLoss;
      target.damageLog.push({
        t: this.time, attacker: attackerId, attackerKind: attacker ? attacker.kind : null,
        amount, hpLoss, absorbed, type: dtype, source, programId: opts.programId || null
      });
      if (target.damageLog.length > 400) target.damageLog.splice(0, 100);
      this.log('damage', attackerId, target.key, {
        source, damage_type: dtype, amount: round1(amount),
        extra: { absorbed: round1(absorbed), hp_loss: round1(hpLoss), hp: round1(Math.max(0, target.hp)) }
      });
      this.emit('hit', { x: target.x, z: target.z, targetId: 'op' + target.team, targetKind: 'operative', dtype, amount, absorbed, team: target.team, attackerTeam: attacker ? attacker.team : null });
      if (target.channel && target.channel.interruptedByDamage) this.cancelChannel(target, 'Schaden');
      if (attacker && attacker.kind === 'operative' && target.kind === 'operative') this.notifyAggro(attacker, target);
      if (target.hp <= 0) this.killOperative(target, attacker, source, dtype);
      else if (target.alive && !target.dash && !target.channel && target.anim.name !== 'attack' && target.anim.name !== 'cast') this.setAnim(target, 'hit');
      return amount;
    }

    if (target.kind === 'drone') {
      if (!target.alive) return 0;
      const amount = attacker && attacker.kind === 'drone' ? raw * BAL.drones.droneVsDrone
        : attacker && attacker.kind === 'structure' ? raw * BAL.structures.vsDrone : raw;
      const dealt = Math.min(target.hp, amount);
      target.hp -= amount;
      this.log('damage', attackerId, 'drone:' + target.id, { source, damage_type: dtype, amount: round1(dealt) });
      this.emit('hit', { x: target.x, z: target.z, targetId: target.id, targetKind: 'drone', dtype, amount: dealt, team: target.team, attackerTeam: attacker ? attacker.team : null });
      if (target.hp <= 0) this.killDrone(target, attacker, source, dtype);
      return dealt;
    }
    return 0;
  }

  notifyAggro(attacker, victim) {
    // A Defense Node (or Core) switches to the enemy Operative that hurts the allied Operative inside its range.
    for (const s of this.structures) {
      if (!s.alive || s.team !== victim.team) continue;
      const atk = s.type === 'core' ? BAL.structures.coreAttack : BAL.structures.nodeAttack;
      if (hypot(attacker.x - s.x, attacker.z - s.z) <= atk.range + attacker.radius) {
        s.aggroId = 'op' + attacker.team;
        s.aggroTime = this.time + 3;
      }
    }
  }

  killDrone(d, attacker, source, dtype) {
    d.alive = false;
    const idx = this.drones.indexOf(d);
    if (idx >= 0) this.drones.splice(idx, 1);
    if (attacker && attacker.kind === 'operative') {
      attacker.lastHits++;
      this.awardCredits(attacker, BAL.rewards.drone[d.type], source, 'Letzter Treffer: ' + d.name, 'last_hit');
      this.emit('credit', { actor: attacker.key, amount: BAL.rewards.drone[d.type], x: d.x, z: d.z });
    }
    this.log('death', this.logId(attacker) || 'drone:' + d.id, 'drone:' + d.id, { source, damage_type: dtype, extra: { victim: 'drone:' + d.id, drone_type: d.type } });
    this.emit('drone_destroyed', { id: d.id, droneType: d.type, team: d.team, x: d.x, z: d.z });
  }

  killOperative(op, attacker, source, dtype) {
    op.alive = false;
    op.hp = 0;
    op.shield = 0; op.shieldTime = 0;
    op.channel = null; op.dash = null;
    op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
    op.deaths++;
    op.moving = false;
    const minutes = this.time / 60;
    op.respawnTimer = Math.min(BAL.operative.respawnMax, BAL.operative.respawnBase + BAL.operative.respawnPerMinute * minutes);
    const recap = this.buildRecap(op);
    op.lastDeath = recap;
    const killer = this.logId(attacker);
    this.log('death', killer || op.key, op.key, { source, damage_type: dtype, extra: { victim: op.key, killer: killer, respawn_s: round1(op.respawnTimer) } });
    const enemy = this.ops[op.team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER];
    if (!this.practice) {
      enemy.kills++;
      this.awardCredits(enemy, BAL.rewards.operativeKill, source, 'Operative ausgeschaltet', 'kill');
      this.emit('credit', { actor: enemy.key, amount: BAL.rewards.operativeKill, x: op.x, z: op.z });
    }
    this.setAnim(op, 'death');
    this.emit('operative_death', { actor: op.key, x: op.x, z: op.z, killer, recap });
  }

  buildRecap(op) {
    const from = this.time - BAL.operative.recapWindow;
    const items = op.damageLog.filter((e) => e.t >= from);
    const byAttacker = new Map();
    const byType = { kinetic: 0, tech: 0, override: 0 };
    let total = 0;
    for (const e of items) {
      total += e.amount;
      byType[e.type] += e.amount;
      const key = e.attacker || 'unbekannt';
      if (!byAttacker.has(key)) byAttacker.set(key, { attacker: key, kind: e.attackerKind, amount: 0, hits: 0, types: { kinetic: 0, tech: 0, override: 0 }, sources: new Set(), programs: new Set() });
      const a = byAttacker.get(key);
      a.amount += e.amount; a.hits++; a.types[e.type] += e.amount;
      if (e.source) a.sources.add(e.source);
      if (e.programId) a.programs.add(e.programId);
    }
    return {
      t: this.time,
      total: round1(total),
      byType: { kinetic: round1(byType.kinetic), tech: round1(byType.tech), override: round1(byType.override) },
      attackers: [...byAttacker.values()].map((a) => ({
        attacker: a.attacker, kind: a.kind, amount: round1(a.amount), hits: a.hits,
        types: { kinetic: round1(a.types.kinetic), tech: round1(a.types.tech), override: round1(a.types.override) },
        sources: [...a.sources], programs: [...a.programs]
      })).sort((a, b) => b.amount - a.amount),
      timeline: items.map((e) => ({ t: round1(e.t - this.time), attacker: e.attacker, amount: round1(e.amount), type: e.type, source: e.source, program: e.programId }))
    };
  }

  destroyStructure(s, attacker, source) {
    if (!s.alive) return;
    s.alive = false;
    s.hp = 0;
    s.targetId = null; s.aggroId = null;
    s.destroyedAt = this.time;
    const killerTeam = s.team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER;
    const killer = this.ops[killerTeam];
    this.log('structure_destroyed', this.logId(attacker) || killer.key, s.key, {
      source, extra: { structure: s.key, slot: s.slot, structure_type: s.type, team: SIDE_KEYS[s.team] }
    });
    killer.nodesDestroyed++;
    this.awardCredits(killer, BAL.rewards.node, source, 'Defense Node zerstört', 'structure');
    this.emit('structure_destroyed', { id: s.id, structureType: s.type, slot: s.slot, team: s.team, x: s.x, z: s.z, attackerTeam: killerTeam });
    if (s.type === 'core' && !this.practice) {
      this.winner = killerTeam;
      this.ended = true;
      this.log('match_end', killer.key, s.key, { extra: { winner: killer.key, duration_s: round1(this.time) } });
      this.emit('match_end', { winner: killer.key, loser: SIDE_KEYS[s.team], x: s.x, z: s.z });
    }
  }

  // ---------------------------------------------------------------- step

  step(dt) {
    if (this.ended) return;
    this.time += dt;
    this.tick++;
    for (const op of this.ops) { op.px = op.x; op.pz = op.z; }
    for (const d of this.drones) { d.px = d.x; d.pz = d.z; }
    for (const p of this.projectiles) { p.px = p.x; p.pz = p.z; }
    this.stepEconomy(dt);
    for (const op of this.ops) this.stepOperative(op, dt);
    this.stepDrones(dt);
    for (const s of this.structures) this.stepStructure(s, dt);
    this.stepProjectiles(dt);
    this.stepZones(dt);
  }

  stepEconomy(dt) {
    if (!this.practice) {
      if (this.time >= this.nextWaveAt) {
        this.spawnWave();
        this.nextWaveAt += BAL.waves.interval;
      }
      this.passiveTimer += dt;
      if (this.passiveTimer >= BAL.rewards.passiveInterval - 1e-9) {
        this.passiveTimer -= BAL.rewards.passiveInterval;
        const amount = BAL.rewards.passivePerSecond * BAL.rewards.passiveInterval;
        for (const op of this.ops) this.awardCredits(op, amount, 'passive', 'Passives Einkommen', 'passive');
      }
    }
  }

  moveEntity(ent, dx, dz, radius) {
    ent.x += dx;
    ent.z += dz;
    for (const s of this.structures) {
      const min = s.radius + radius;
      const ox = ent.x - s.x, oz = ent.z - s.z;
      const d = hypot(ox, oz);
      if (d < min) {
        if (d < 1e-4) { ent.x = s.x + min; }
        else {
          // push out radially; add a small tangential nudge so units slide around instead of sticking
          const nx = ox / d, nz = oz / d;
          ent.x = s.x + nx * min;
          ent.z = s.z + nz * min;
          const tx = -nz, tz = nx;
          const side = (dx * tx + dz * tz) >= 0 ? 1 : -1;
          const nudge = Math.min(0.06, min - d);
          ent.x += tx * side * nudge;
          ent.z += tz * side * nudge;
        }
      }
    }
    ent.x = clamp(ent.x, -MAP.halfLength, MAP.halfLength);
    ent.z = clamp(ent.z, -MAP.laneHalfWidth, MAP.laneHalfWidth);
  }

  stepOperative(op, dt) {
    // timers
    for (const k of Object.keys(op.cooldowns)) if (op.cooldowns[k] > 0) op.cooldowns[k] = Math.max(0, op.cooldowns[k] - dt);
    if (op.attackTimer > 0) op.attackTimer -= dt;
    if (op.attackLock > 0) op.attackLock -= dt;
    if (op.slowTime > 0) { op.slowTime -= dt; if (op.slowTime <= 0) op.slowFactor = 0; }
    if (op.boostTime > 0) { op.boostTime -= dt; if (op.boostTime <= 0) op.boostFactor = 0; }
    if (op.shieldTime > 0) {
      op.shieldTime -= dt;
      if (op.shieldTime <= 0 || op.shield <= 0) {
        if (op.shieldHeal > 0 && op.alive) {
          const heal = Math.min(op.stats.integrity - op.hp, op.shieldHeal);
          if (heal > 0) { op.hp += heal; this.emit('heal', { x: op.x, z: op.z, amount: heal, team: op.team }); }
        }
        op.shield = 0; op.shieldTime = 0; op.shieldHeal = 0;
      }
    }

    if (!op.alive) {
      op.respawnTimer -= dt;
      if (op.respawnTimer <= 0) this.respawn(op);
      return;
    }

    const st = op.stats;
    op.inBase = this.inBase(op);
    // regeneration
    const baseBoost = op.inBase ? 1 : 0;
    op.hp = Math.min(st.integrity, op.hp + (st.integrityRegen + baseBoost * BAL.baseRegen.integrityPct * st.integrity) * dt);
    op.bw = Math.min(st.bandwidth, op.bw + (st.bandwidthRegen + baseBoost * BAL.baseRegen.bandwidthPct * st.bandwidth) * dt);

    if (op.dummy) {
      // practice target: stands still, regenerates, never acts
      op.hp = Math.min(st.integrity, op.hp + BAL.practice.dummyRegen * dt);
      if (op.anim.name === 'hit') this.setAnim(op, 'idle');
      op.moving = false;
      return;
    }

    if (op.stun > 0) {
      op.stun -= dt;
      op.moving = false;
      return;
    }

    if (op.dash) {
      const d = op.dash;
      const stepLen = Math.min(d.remaining, d.speed * dt);
      this.moveEntity(op, d.dirx * stepLen, d.dirz * stepLen, op.radius);
      d.remaining -= stepLen;
      if (d.remaining <= 1e-6) {
        op.dash = null;
        this.setAnim(op, 'idle');
        this.emit('dash_end', { actor: op.key, x: op.x, z: op.z });
      }
      op.moving = true;
      return;
    }

    if (op.channel) {
      op.channel.t += dt;
      op.moving = false;
      if (op.channel.t >= op.channel.duration) this.finishUplink(op);
      return;
    }

    // orders
    const o = op.order;
    let target = null;
    if (o.type === 'attack') {
      target = this.byId(o.targetId);
      if (!target || (target.kind !== 'structure' && !target.alive)) { op.order = { type: 'idle', x: op.x, z: op.z, targetId: null }; target = null; }
    } else if (o.type === 'amove') {
      target = this.nearestEnemyFor(op, st.range + 3);
      if (target && hypot(target.x - o.x, target.z - o.z) > st.range + 2) target = null;
    }

    const speed = st.moveSpeed * (1 - op.slowFactor) * (1 + op.boostFactor);
    let moved = false;

    if (target) {
      const d = hypot(target.x - op.x, target.z - op.z);
      const reach = st.range + target.radius;
      if (d > reach) {
        // a shot only roots the Operative for the windup; between shots it keeps closing in, so chases work
        if (op.attackLock <= 0) {
          const stepLen = Math.min(speed * dt, d - reach + 0.01);
          this.moveEntity(op, ((target.x - op.x) / d) * stepLen, ((target.z - op.z) / d) * stepLen, op.radius);
          moved = true;
        }
      } else {
        op.facing = Math.atan2(target.z - op.z, target.x - op.x);
        if (op.attackTimer <= 0) {
          this.basicAttack(op, target);
          op.attackTimer = 1 / st.fireRate;
          op.attackLock = Math.min(BAL.operative.attackWindup, 0.5 / st.fireRate);
        }
      }
    } else if (o.type === 'move' || o.type === 'amove') {
      const dx = o.x - op.x, dz = o.z - op.z;
      const d = hypot(dx, dz);
      if (d > 0.12) {
        const stepLen = Math.min(speed * dt, d);
        this.moveEntity(op, (dx / d) * stepLen, (dz / d) * stepLen, op.radius);
        moved = true;
      } else if (o.type === 'move') {
        op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
      }
    }

    op.moving = moved;
    if (moved) {
      op.facing = Math.atan2(op.z - op.pz, op.x - op.px);
      if (op.anim.name !== 'run') this.setAnim(op, 'run');
    } else if (op.anim.name === 'run' || op.anim.name === 'hit') {
      this.setAnim(op, 'idle');
    }
  }

  basicAttack(op, target) {
    const st = op.stats;
    const d = hypot(target.x - op.x, target.z - op.z) || 1;
    this.spawnProjectile({
      kind: 'basic', team: op.team, ownerKey: op.key, x: op.x + ((target.x - op.x) / d) * 0.7, z: op.z + ((target.z - op.z) / d) * 0.7,
      dirx: (target.x - op.x) / d, dirz: (target.z - op.z) / d, speed: st.projectileSpeed,
      targetId: target.kind === 'operative' ? 'op' + target.team : target.id,
      damage: st.weaponPower, dtype: KINETIC, source: 'basic_attack', owner: op
    });
    this.setAnim(op, 'attack');
    op.anim.seq++;
    this.emit('attack', { actor: op.key, x: op.x, z: op.z, team: op.team });
  }

  nearestEnemyFor(op, maxDist) {
    let best = null, bestD = maxDist;
    for (const d of this.drones) {
      if (d.team === op.team) continue;
      const dd = hypot(d.x - op.x, d.z - op.z) - d.radius;
      if (dd < bestD) { bestD = dd; best = d; }
    }
    const enemy = this.ops[op.team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER];
    if (enemy.alive) {
      const dd = hypot(enemy.x - op.x, enemy.z - op.z) - enemy.radius;
      if (dd < bestD) { bestD = dd; best = enemy; }
    }
    return best;
  }

  finishUplink(op) {
    const ch = op.channel;
    op.channel = null;
    const dir = op.team === TEAM_PLAYER ? -1 : 1;
    this.emit('uplink_leave', { actor: op.key, x: op.x, z: op.z });
    op.x = dir * MAP.spawnX; op.z = MAP.spawnZ;
    op.px = op.x; op.pz = op.z;
    op.facing = op.team === TEAM_PLAYER ? 0 : Math.PI;
    op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
    if (ch.arrivalShield > 0) {
      op.shield = ch.arrivalShield; op.shieldMax = ch.arrivalShield; op.shieldTime = 4; op.shieldHeal = 0;
    }
    this.setAnim(op, 'respawn');
    this.log('uplink_arrived', op.key, null, { item: 'prog_uplink:' + ch.tier });
    this.emit('uplink_arrive', { actor: op.key, x: op.x, z: op.z, tier: ch.tier });
  }

  respawn(op) {
    const dir = op.team === TEAM_PLAYER ? -1 : 1;
    if (op.dummy && this.practice) {
      op.alive = true; op.hp = op.stats.integrity; op.bw = op.stats.bandwidth;
      op.x = 30; op.z = 0; op.px = op.x; op.pz = op.z; op.facing = Math.PI;
      op.shield = 0; op.shieldTime = 0; op.stun = 0; op.slowFactor = 0; op.slowTime = 0;
      op.damageLog = []; op.respawnTimer = 0;
      this.setAnim(op, 'respawn');
      this.emit('respawn', { actor: op.key, x: op.x, z: op.z });
      return;
    }
    op.alive = true;
    op.hp = op.stats.integrity;
    op.bw = op.stats.bandwidth;
    op.shield = 0; op.shieldTime = 0;
    op.stun = 0; op.slowFactor = 0; op.slowTime = 0; op.boostFactor = 0; op.boostTime = 0;
    op.x = dir * MAP.spawnX; op.z = MAP.spawnZ; op.px = op.x; op.pz = op.z;
    op.facing = op.team === TEAM_PLAYER ? 0 : Math.PI;
    op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
    op.respawnTimer = 0;
    op.damageLog = [];
    this.setAnim(op, 'respawn');
    this.log('respawn', op.key, null, {});
    this.emit('respawn', { actor: op.key, x: op.x, z: op.z });
  }

  // ---------------------------------------------------------------- drones

  pickDroneTarget(d) {
    const c = BAL.drones[d.type];
    let best = null, bestD = c.aggro;
    for (const o of this.drones) {
      if (o.team === d.team) continue;
      const dd = hypot(o.x - d.x, o.z - d.z) - o.radius;
      if (dd < bestD) { bestD = dd; best = o; }
    }
    if (best) return best;
    if (this.practice) return null;
    // A vulnerable enemy structure in reach comes before an Operative that is merely standing nearby.
    const front = this.nextVulnerableStructure(d.team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER);
    if (front && hypot(front.x - d.x, front.z - d.z) - front.radius <= c.range + 2) return front;
    // No Drone and no structure in reach: an enemy Operative inside the aggro radius is a target like any other.
    const enemy = this.ops[d.team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER];
    if (enemy.alive && hypot(enemy.x - d.x, enemy.z - d.z) - enemy.radius < c.aggro) return enemy;
    // nothing in reach: march on the next vulnerable enemy structure (outer, middle, inner, then the Core)
    return front;
  }

  stepDrones(dt) {
    const list = this.drones;
    for (const d of list) {
      const c = BAL.drones[d.type];
      if (d.attackTimer > 0) d.attackTimer -= dt;
      if (d.slowTime > 0) { d.slowTime -= dt; if (d.slowTime <= 0) d.slowFactor = 0; }
      d.retarget -= dt;
      let target = d.targetId ? this.byId(d.targetId) : null;
      if (target && target.kind === 'structure' && !this.isVulnerable(target)) target = null;
      if (target && target.kind !== 'structure' && !target.alive) target = null;
      if (target && target.kind === 'operative' && hypot(target.x - d.x, target.z - d.z) > c.aggro * 1.3) target = null;
      if (target && target.kind === 'drone' && hypot(target.x - d.x, target.z - d.z) > c.aggro * 1.4) target = null;
      if (!target || d.retarget <= 0) {
        const cand = this.pickDroneTarget(d);
        d.retarget = 0.3;
        if (cand && (!target || hypot(cand.x - d.x, cand.z - d.z) < hypot(target.x - d.x, target.z - d.z) - 1.5)) target = cand;
        if (!target && cand) target = cand;
      }
      d.targetId = target ? (target.kind === 'operative' ? 'op' + target.team : target.id) : null;
      if (d.stun > 0) { d.stun -= dt; continue; }

      const speed = c.speed * (1 - d.slowFactor);
      let moved = false;
      if (target) {
        const dx = target.x - d.x, dz = target.z - d.z;
        const dist = hypot(dx, dz);
        const reach = c.range + target.radius;
        if (dist > reach) {
          const stepLen = Math.min(speed * dt, dist - reach + 0.01);
          this.moveEntity(d, (dx / dist) * stepLen, (dz / dist) * stepLen, d.radius);
          moved = true;
        } else {
          d.facing = Math.atan2(dz, dx);
          if (d.attackTimer <= 0) {
            d.attackTimer = c.period;
            d.anim.attackT = this.time;
            this.droneAttack(d, target, c);
          }
        }
      } else {
        const dir = d.team === TEAM_PLAYER ? 1 : -1;
        const dz = d.laneZ - d.z;
        const stepLen = speed * dt;
        const lateral = clamp(dz, -stepLen * 0.5, stepLen * 0.5);
        this.moveEntity(d, dir * stepLen, lateral, d.radius);
        d.facing = dir > 0 ? 0 : Math.PI;
        moved = true;
      }
      d.moving = moved;
      if (moved) d.facing = Math.atan2(d.z - d.pz, d.x - d.px);
    }
    // soft separation so drones do not stack
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const min = (a.radius + b.radius) * 0.9;
        const dx = b.x - a.x, dz = b.z - a.z;
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const dist = hypot(dx, dz);
        if (dist >= min) continue;
        const push = (min - dist) * 0.5 * 0.35;
        const nx = dist > 1e-4 ? dx / dist : 1, nz = dist > 1e-4 ? dz / dist : 0;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
      }
    }
    for (const d of list) {
      d.z = clamp(d.z, -MAP.droneLaneHalfWidth - 1.5, MAP.droneLaneHalfWidth + 1.5);
      d.x = clamp(d.x, -MAP.halfLength, MAP.halfLength);
    }
  }

  droneAttack(d, target, c) {
    const src = 'drone';
    if (c.projectileSpeed > 0) {
      const dx = target.x - d.x, dz = target.z - d.z;
      const dist = hypot(dx, dz) || 1;
      this.spawnProjectile({
        kind: 'drone', team: d.team, ownerKey: 'drone:' + d.id, x: d.x + (dx / dist) * 0.5, z: d.z + (dz / dist) * 0.5,
        dirx: dx / dist, dirz: dz / dist, speed: c.projectileSpeed,
        targetId: target.kind === 'operative' ? 'op' + target.team : target.id,
        damage: d.damage, dtype: KINETIC, source: src, owner: d, structureMult: c.structureMult
      });
      this.emit('drone_attack', { id: d.id, droneType: d.type, team: d.team, x: d.x, z: d.z });
    } else {
      this.emit('drone_attack', { id: d.id, droneType: d.type, team: d.team, x: d.x, z: d.z, melee: true });
      this.applyDamage(target, d.damage, KINETIC, d, src, { structureMult: c.structureMult });
    }
  }

  // ---------------------------------------------------------------- structures

  stepStructure(s, dt) {
    if (!s.alive || this.practice) return;
    const atk = s.type === 'core' ? BAL.structures.coreAttack : BAL.structures.nodeAttack;
    if (s.cooldown > 0) s.cooldown -= dt;
    let target = s.targetId ? this.byId(s.targetId) : null;
    const inRange = (e) => e && (e.kind === 'structure' ? false : e.alive) && e.team !== s.team && hypot(e.x - s.x, e.z - s.z) <= atk.range + e.radius;
    if (s.aggroId && this.time <= s.aggroTime) {
      const a = this.byId(s.aggroId);
      if (inRange(a)) target = a; else s.aggroId = null;
    }
    if (!inRange(target)) {
      target = null;
      let bestD = Infinity;
      for (const d of this.drones) {
        if (!inRange(d)) continue;
        const dd = hypot(d.x - s.x, d.z - s.z);
        if (dd < bestD) { bestD = dd; target = d; }
      }
      const enemy = this.ops[s.team === TEAM_PLAYER ? TEAM_BOT : TEAM_PLAYER];
      if (inRange(enemy)) {
        const dd = hypot(enemy.x - s.x, enemy.z - s.z);
        if (dd < bestD) { bestD = dd; target = enemy; }
      }
    }
    s.targetId = target ? (target.kind === 'operative' ? 'op' + target.team : target.id) : null;
    if (target && s.cooldown <= 0) {
      s.cooldown = atk.period;
      const dx = target.x - s.x, dz = target.z - s.z;
      const dist = hypot(dx, dz) || 1;
      const muzzleH = s.type === 'core' ? 5.2 : 5.6;
      this.spawnProjectile({
        kind: s.type === 'core' ? 'core' : 'node', team: s.team, ownerKey: s.key, x: s.x, z: s.z, y: muzzleH,
        dirx: dx / dist, dirz: dz / dist, speed: atk.projectileSpeed,
        targetId: target.kind === 'operative' ? 'op' + target.team : target.id,
        damage: atk.damage, dtype: atk.type, source: s.type === 'core' ? 'core' : 'defense_node', owner: s
      });
      this.emit('structure_attack', { id: s.id, structureType: s.type, team: s.team, x: s.x, z: s.z, y: muzzleH });
    }
  }

  // ---------------------------------------------------------------- projectiles

  stepProjectiles(dt) {
    const list = this.projectiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      let remove = false;
      if (p.targetId) {
        const t = this.byId(p.targetId);
        const tx = t ? t.x : p.x + p.dirx;
        const tz = t ? t.z : p.z + p.dirz;
        const dx = tx - p.x, dz = tz - p.z;
        const dist = hypot(dx, dz);
        const stepLen = p.speed * dt;
        if (t && (t.kind === 'structure' || t.alive) && dist <= stepLen + t.radius * 0.6) {
          p.x = tx; p.z = tz;
          this.applyDamage(t, p.damage, p.dtype, p.owner, p.source, { structureMult: p.structureMult, programId: p.programId });
          remove = true;
        } else if (dist <= stepLen) {
          remove = true; // target died: the shot fizzles where it was going
        } else {
          p.dirx = dx / dist; p.dirz = dz / dist;
          p.x += p.dirx * stepLen; p.z += p.dirz * stepLen;
          if (p.age > 4) remove = true;
        }
      } else {
        const stepLen = p.speed * dt;
        p.x += p.dirx * stepLen; p.z += p.dirz * stepLen;
        p.remaining -= stepLen;
        for (const e of this.enemiesOf(p.team)) {
          if (e.kind === 'operative' && !e.alive) continue;
          if (p.hit.has(e.kind === 'operative' ? 'op' + e.team : e.id)) continue;
          if (hypot(e.x - p.x, e.z - p.z) <= e.radius + p.width / 2) {
            p.hit.add(e.kind === 'operative' ? 'op' + e.team : e.id);
            this.applyDamage(e, p.damage, p.dtype, this.ops[p.team], p.source, { programId: p.programId });
            p.pierce--;
            this.emit('bolt_hit', { x: p.x, z: p.z, team: p.team });
            if (p.pierce < 0) { remove = true; break; }
          }
        }
        if (p.remaining <= 0) { remove = true; this.emit('bolt_end', { x: p.x, z: p.z, team: p.team }); }
        if (Math.abs(p.x) > MAP.halfLength + 4 || Math.abs(p.z) > MAP.laneHalfWidth + 4) remove = true;
      }
      if (remove) { p.alive = false; list.splice(i, 1); }
    }
  }

  stepZones(dt) {
    const list = this.zones;
    for (let i = list.length - 1; i >= 0; i--) {
      const z = list[i];
      z.remaining -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick += 0.5;
        const owner = this.ops[z.team];
        for (const e of this.enemiesOf(z.team)) {
          if (e.kind === 'operative' && !e.alive) continue;
          if (hypot(e.x - z.x, e.z - z.z) > z.radius + e.radius * 0.5) continue;
          if (e.kind === 'structure' && this.practice) continue;
          this.applyDamage(e, z.dps * 0.5, TECH, owner, z.source, { programId: z.programId });
          if (z.slow > 0 && e.alive !== false && e.kind !== 'structure') {
            e.slowFactor = Math.max(e.slowFactor || 0, z.slow);
            e.slowTime = Math.max(e.slowTime || 0, 0.7);
          }
        }
      }
      if (z.remaining <= 0) { list.splice(i, 1); this.emit('zone_end', { zoneId: z.id, x: z.x, z: z.z }); }
    }
  }

  // ---------------------------------------------------------------- practice helpers

  practiceSpawnDrone(type, team, x, z) {
    if (!this.practice) return null;
    return this.spawnDrone(type, team, x, z, 1);
  }

  practiceSpawnWave(team, composition) {
    if (!this.practice) return [];
    const comp = composition || ['gunner', 'gunner', 'wasp', 'wasp', 'breaker'];
    const dir = team === TEAM_PLAYER ? -1 : 1;
    return comp.map((type, i) => {
      const lane = comp.length > 1 ? (i / (comp.length - 1) - 0.5) * 2 : 0;
      const z = clamp(lane * 7, -7, 7);
      return this.spawnDrone(type, team, dir * (MAP.droneSpawnX + (i % 3) * 1.6), z, 1);
    });
  }

  practiceResetBuild() {
    if (!this.practice) return false;
    const op = this.ops[TEAM_PLAYER];
    op.items = {};
    op.cooldowns = {};
    this.recomputeStats(op);
    op.hp = op.stats.integrity;
    op.bw = op.stats.bandwidth;
    op.shield = 0; op.shieldTime = 0;
    op.channel = null; op.dash = null;
    op.stun = 0; op.slowFactor = 0; op.slowTime = 0;
    this.log('purchase', op.key, null, { item: 'build_reset', extra: { name: 'Build zurückgesetzt', tier: 0 } });
    this.emit('build_reset', { actor: op.key });
    return true;
  }

  practiceResetField() {
    if (!this.practice) return false;
    this.drones.length = 0;
    this.projectiles.length = 0;
    this.zones.length = 0;
    for (const s of this.structures) {
      s.alive = true; s.hp = s.maxHp; s.targetId = null; s.aggroId = null; s.destroyedAt = null;
    }
    const op = this.ops[TEAM_PLAYER];
    op.x = -MAP.spawnX; op.z = MAP.spawnZ; op.px = op.x; op.pz = op.z;
    op.order = { type: 'idle', x: op.x, z: op.z, targetId: null };
    this.emit('field_reset', {});
    return true;
  }

  practiceSpawnDummy() {
    if (!this.practice) return false;
    const op = this.ops[TEAM_BOT];
    op.dummy = true;
    op.stats = Object.assign({}, BAL.operative, { integrity: BAL.practice.dummyIntegrity });
    op.x = 30; op.z = 0; op.px = op.x; op.pz = op.z;
    op.facing = Math.PI;
    op.alive = true;
    op.hp = op.stats.integrity;
    op.bw = op.stats.bandwidth;
    op.respawnTimer = 0;
    this.setAnim(op, 'respawn');
    this.emit('respawn', { actor: op.key, x: op.x, z: op.z });
    return true;
  }

  // ---------------------------------------------------------------- export

  exportLog() {
    const duration = Math.round(this.time * 10) / 10;
    return {
      game: 'NAHT',
      mode: this.mode,
      started_at: this.startedAt,
      duration_s: duration,
      winner: this.winner === null ? null : SIDE_KEYS[this.winner],
      events: this.events.slice()
    };
  }
}
