import { baseStats, items, itemById } from './config.js';
export { items };

const sides = ['player', 'bot'];
const other = (side) => (side === 'player' ? 'bot' : 'player');
const direction = (side) => (side === 'player' ? 1 : -1);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const within = (a, b, range) => d2(a, b) <= (range + b.radius) ** 2;
const round = (n) => Math.round(n * 100) / 100;
const done = () => ({ ok: true, reason: null });
const fail = (reason) => ({ ok: false, reason });
const isBuilding = (u) => u.kind === 'node' || u.kind === 'core';
const home = (u) => ({ x: -80 * direction(u.side), y: -4.3 * direction(u.side) });
const blueprints = [
  { slot: 'outer', x: 22, hp: 2400, power: 89 },
  { slot: 'middle', x: 44, hp: 3050, power: 103 },
  { slot: 'inner', x: 62, hp: 3640, power: 115 },
  { slot: 'core', x: 79, hp: 4800, power: 128 }
];
const models = {
  guard: { hp: 200, power: 17, range: 1.6, speed: 3.85, rate: 0.95, radius: 0.54, bounty: 30 },
  gunner: { hp: 131, power: 23, range: 6.4, speed: 3.85, rate: 0.8, radius: 0.46, bounty: 34 },
  siege: { hp: 290, power: 32, range: 7.1, speed: 3.48, rate: 0.69, radius: 0.72, bounty: 52 }
};

function unit(id, kind, side, x, y, radius, hp) {
  return {
    id,
    kind,
    side,
    x,
    y,
    radius,
    alive: true,
    hp,
    maxHp: hp,
    facing: side === 'player' ? 0 : Math.PI,
    state: 'idle',
    stateTime: 0,
    lockedPose: 0,
    lastHit: -Infinity,
    root: 0,
    weaponTimer: 0,
    target: null,
    goal: null,
    plating: 0,
    firewall: 0
  };
}
function operative(side) {
  const start = home({ side });
  return Object.assign(unit(side, 'operative', side, start.x, start.y, 0.63, baseStats.integrity), {
    stats: { ...baseStats },
    mp: baseStats.bandwidth,
    maxMp: baseStats.bandwidth,
    credits: 0,
    tiers: {},
    cooldowns: {},
    shield: 0,
    shieldTime: 0,
    channel: 0,
    channelTier: 0,
    respawn: 0,
    kills: 0,
    deaths: 0,
    lastHits: 0,
    history: [],
    ai: { next: 0, retreat: false, purchaseVisit: 0 }
  });
}
function pose(u, name, duration = 0) {
  if (duration || name !== u.state) u.stateTime = 0;
  u.state = name;
  u.lockedPose = duration;
}
function toward(u, x, y) {
  return Math.atan2(y - u.y, x - u.x);
}

export class Game {
  constructor(mode = 'match') {
    this.mode = mode === 'practice' ? mode : 'match';
    this.started_at = new Date().toISOString();
    this.t = 0;
    this.accumulator = 0;
    this.winner = null;
    this.events = [];
    this.recap = [];
    this.player = operative('player');
    this.bot = operative('bot');
    this.heroes = [this.player, this.bot];
    this.structures = [];
    this.drones = [];
    this.units = [...this.heroes];
    this.projectiles = [];
    this.effects = [];
    this.zones = [];
    this.wave = 0;
    this.nextWave = this.mode === 'match' ? 7 : Infinity;
    this.nextIncome = 10;
    this.serial = 0;
    this.onEvent = null;
    this.onCue = null;
    for (const hero of this.heroes) {
      this.award(hero, 520, null, null);
      if (hero === this.player && this.mode === 'practice') {
        hero.credits = Infinity;
        this.events.at(-1).unlimited = true;
        this.events.at(-1).credits = null;
        this.events.at(-1).amount = null;
      }
      const sign = -direction(hero.side);
      for (const bp of blueprints) {
        const core = bp.slot === 'core';
        const id = core ? 'core:' + hero.side : 'node:' + hero.side + ':' + bp.slot;
        const s = unit(
          id,
          core ? 'core' : 'node',
          hero.side,
          sign * bp.x,
          core ? 0 : 2.5 * sign,
          core ? 2.8 : 1.8,
          bp.hp
        );
        Object.assign(s, {
          slot: bp.slot,
          power: bp.power,
          range: core ? 12.6 : 13.2,
          plating: 52,
          firewall: 36
        });
        this.structures.push(s);
        this.units.push(s);
      }
    }
  }
  record(type, actor, target = null, data = {}) {
    const event = {
      t: round(this.t),
      type,
      actor: actor?.id ?? actor ?? null,
      target: target?.id ?? target ?? null,
      item: null,
      source: null,
      damage_type: null,
      amount: null,
      credits: null,
      reason: null,
      ...data
    };
    this.events.push(event);
    this.onEvent?.(event);
    return event;
  }
  cue(name, u, data = {}) {
    this.onCue?.(name, { side: u.side, x: u.x, y: u.y, tier: 1, ...data });
  }
  effect(type, u, duration, radius, data = {}) {
    this.effects.push({
      id: ++this.serial,
      type,
      x: u.x,
      y: u.y,
      side: u.side,
      age: 0,
      duration,
      radius,
      ...data
    });
  }
  award(hero, amount, source, target) {
    hero.credits += amount;
    this.record('credit_award', hero, target, {
      source,
      amount,
      credits: Number.isFinite(hero.credits) ? hero.credits : null
    });
  }
  log() {
    return {
      game: 'NULLLINIE',
      mode: this.mode,
      started_at: this.started_at,
      duration_s: round(this.t),
      winner: this.winner,
      events: this.events
    };
  }
  atBase(u = this.player) {
    return (u.x + direction(u.side) * 79) ** 2 + u.y ** 2 <= 10 ** 2;
  }
  vulnerable(s) {
    if (!isBuilding(s) || !s.alive) return false;
    return this.structures.find((u) => u.side === s.side && u.alive) === s;
  }
  canBuy(id, hero = this.player) {
    const item = itemById[id];
    const owned = hero.tiers[id] || 0;
    const row = item?.tiers[owned];
    let reason = null;
    if (this.winner) reason = 'Partie beendet';
    else if (!item) reason = 'Unbekannter Eintrag';
    else if (!row) reason = 'Höchste Stufe erreicht';
    else if (hero.alive && !this.atBase(hero)) reason = 'Nur an der Basis';
    else if (hero.credits < row.price) reason = row.price - hero.credits + ' Credits fehlen';
    return {
      ok: !reason,
      reason,
      price: row?.price ?? 0,
      tier: Math.min(owned + 1, item?.tiers.length || 0)
    };
  }
  purchase(id, hero = this.player) {
    const result = this.canBuy(id, hero);
    const info = {
      item: id + ':' + result.tier,
      credits: Number.isFinite(hero.credits) ? hero.credits : null
    };
    if (!result.ok) {
      this.record('purchase_denied', hero, null, { ...info, reason: result.reason });
      this.cue('denied', hero);
      return result;
    }
    hero.credits -= result.price;
    hero.tiers[id] = result.tier;
    const stats = itemById[id].tiers[result.tier - 1].stats;
    if (stats) {
      for (const [key, value] of Object.entries(stats)) hero.stats[key] += value;
      hero.maxHp = hero.stats.integrity;
      hero.maxMp = hero.stats.bandwidth;
      if (hero.alive) {
        hero.hp += stats.integrity || 0;
        hero.mp += stats.bandwidth || 0;
      }
    } else hero.cooldowns[id] ??= 0;
    this.record('purchase', hero, null, {
      ...info,
      amount: result.price,
      credits: Number.isFinite(hero.credits) ? hero.credits : null
    });
    this.cue('purchase', hero, { tier: result.tier, item: id });
    this.effect('purchase', hero, 0.5, 1.7, { tier: result.tier });
    return result;
  }
  resetBuild() {
    if (this.mode !== 'practice') return false;
    const hero = this.player;
    const previous = hero.alive;
    if (hero.channel) this.interrupt(hero, 'Zurückgesetzt');
    Object.assign(hero, operative('player'), { credits: Infinity });
    this.recap = [];
    if (!previous) {
      this.record('respawn', hero);
      this.cue('respawn', hero);
    }
    this.effect('spawn', hero, 0.9, 2);
    return true;
  }
  spawnDrones(side = 'bot') {
    if (this.mode !== 'practice' || !sides.includes(side)) return false;
    this.spawnPack(
      side,
      Math.max(1, this.wave),
      clamp(this.player.x + (side === 'bot' ? 10 : -6), -74, 74),
      true
    );
    return true;
  }
  spawnPack(side, wave, x, practice = false) {
    const dir = direction(side);
    const roles = ['guard', 'guard', 'gunner'];
    if (wave % 3 === 0 || wave >= 10 || practice) roles.push('siege');
    if (wave >= 15) roles.push('gunner');
    if (wave >= 22) roles.push('siege');
    const broken = this.structures.filter(
      (s) => s.side !== side && s.kind === 'node' && !s.alive
    ).length;
    if (broken >= 1) roles.push('guard');
    if (broken >= 2) roles.push('siege');
    if (broken >= 3) roles.push('gunner');
    const growth = 1 + 0.052 * (wave - 1) + 0.014 * Math.max(0, wave - 16) ** 1.5;
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i],
        b = models[role];
      const y = [-1.65, 1.3, -0.75, 2.65, -2.85, 1.3, 2.25, -1.8, 0.6][i] * dir;
      const u = unit(
        'drone:' + ++this.serial,
        'drone',
        side,
        x - (i >> 1) * 1.55 * dir,
        y,
        b.radius,
        Math.round(b.hp * growth)
      );
      Object.assign(u, {
        role,
        laneY: y,
        power: b.power * growth,
        range: b.range,
        speed: b.speed,
        rate: b.rate,
        bounty: b.bounty,
        plating: role === 'guard' ? 16 : 5,
        firewall: role === 'siege' ? 12 : 0,
        scan: i * 0.027,
        deadFor: 0
      });
      this.drones.push(u);
      this.units.push(u);
      // Spawns near the Core are placed clear of its footprint.
      this.clearFootprints(u);
      this.effect('spawn', u, 0.58, 0.85);
    }
  }
  getUnit(target) {
    return typeof target === 'string' ? this.units.find((u) => u.id === target) : target;
  }
  move(x, y, hero = this.player) {
    if (!hero.alive || this.winner || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (hero.channel) this.interrupt(hero, 'Bewegung');
    hero.target = null;
    const dest = {
      x: clamp(x, -84 + hero.radius, 84 - hero.radius),
      y: clamp(y, -9.5 + hero.radius, 9.5 - hero.radius),
      radius: hero.radius
    };
    this.clearFootprints(dest, hero);
    hero.goal = dest;
    if (hero === this.player) this.effect('move', { ...dest, side: hero.side }, 0.62, 0.75);
    return true;
  }
  attack(target, hero = this.player) {
    const u = this.getUnit(target);
    if (!hero.alive || this.winner || !u?.alive || u.side === hero.side) return false;
    if (hero.channel) this.interrupt(hero, 'Angriff');
    hero.target = u;
    hero.goal = null;
    return true;
  }
  castTarget(hero, x, y, target, range) {
    const explicit = this.getUnit(target);
    if (explicit) return explicit.alive && explicit.side !== hero.side ? explicit : null;
    let nearest = null,
      best = Infinity;
    for (const u of this.units) {
      if (!u.alive || u.side === hero.side || !within(hero, u, range)) continue;
      const dist = d2(u, { x, y });
      if (dist < best && dist <= (u.radius + 2.5) ** 2) {
        best = dist;
        nearest = u;
      }
    }
    return nearest;
  }
  canCast(id, x, y, target, hero = this.player) {
    const item = itemById[id],
      tier = hero.tiers[id] || 0,
      row = item?.tiers[tier - 1];
    if (this.winner) return fail('Partie beendet');
    if (!hero.alive) return fail('Operative ausgefallen');
    if (!row || item.kind !== 'program') return fail('Program nicht installiert');
    if (hero.channel) return fail('Uplink wird aufgebaut');
    if (hero.cooldowns[id] > 0.00001) return fail('Program lädt');
    if (hero.mp < row.cost) return fail('Zu wenig Bandwidth');
    if (hero.root > 0 && id === 'dash') return fail('Bewegung blockiert');
    if (id === 'override') {
      const u = this.castTarget(hero, x, y, target, row.range);
      if (!u) return fail('Gegner anvisieren');
      if (!within(hero, u, row.range)) return fail('Ziel außer Reichweite');
    }
    return done();
  }
  cast(id, x, y, target, hero = this.player) {
    const tier = hero.tiers[id] || 0,
      source = 'program:' + id;
    const explicit = this.getUnit(target);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      x = explicit?.x ?? hero.x + 12 * Math.cos(hero.facing);
      y = explicit?.y ?? hero.y + 12 * Math.sin(hero.facing);
    }
    const check = this.canCast(id, x, y, target, hero);
    const selfCast = id === 'shield' || id === 'uplink';
    const positional = id === 'dash' || id === 'field';
    const aimedEnemy = explicit?.alive && explicit.side !== hero.side ? explicit : null;
    const data = { item: id + ':' + tier, source };
    if (!selfCast) Object.assign(data, { target_x: round(x), target_y: round(y) });
    if (!check.ok) {
      this.record('program_denied', hero, positional ? null : aimedEnemy, {
        ...data,
        reason: check.reason
      });
      this.cue('denied', hero);
      return check;
    }
    const row = itemById[id].tiers[tier - 1];
    const victim = id === 'override' ? this.castTarget(hero, x, y, target, row.range) : aimedEnemy;
    this.record('program_activated', hero, selfCast ? hero : positional ? null : victim, data);
    hero.mp -= row.cost;
    hero.cooldowns[id] = row.cd;
    if (!selfCast) hero.facing = toward(hero, x, y);
    pose(hero, 'cast', 0.27);
    if (id !== 'uplink') this.cue(id, hero, { tier });
    const power = (row.power || 0) + (row.scaling || 0) * hero.stats.compute;
    if (id === 'uplink') {
      hero.goal = null;
      hero.target = null;
      hero.channel = row.duration;
      hero.channelTier = tier;
      pose(hero, 'uplink');
      this.effect('uplink', hero, row.duration, 1.7, { tier });
      this.record('uplink_start', hero, hero, data);
      this.cue('uplink_start', hero, { tier });
    } else if (id === 'dash') {
      const start = { x: hero.x, y: hero.y };
      const dist = Math.min(row.range, Math.hypot(x - hero.x, y - hero.y));
      for (let walked = 0; walked < dist; walked += 0.22) {
        const step = Math.min(0.22, dist - walked),
          nx = hero.x + Math.cos(hero.facing) * step,
          ny = hero.y + Math.sin(hero.facing) * step;
        if (
          Math.abs(nx) > 84 - hero.radius ||
          Math.abs(ny) > 9.5 - hero.radius ||
          this.footprint(nx, ny, hero.radius)
        )
          break;
        hero.x = nx;
        hero.y = ny;
      }
      hero.goal = null;
      pose(hero, 'dash', 0.26);
      this.effect('dash', hero, 0.34, 1.2, { tier, fromX: start.x, fromY: start.y });
    } else if (id === 'shield') {
      hero.shield = power;
      hero.shieldTime = row.duration;
      this.effect('cast', hero, 0.5, 2.2, { tier, program: id });
    } else if (id === 'field') {
      const dist = Math.min(row.range, Math.hypot(x - hero.x, y - hero.y));
      const pos = {
        x: clamp(hero.x + dist * Math.cos(hero.facing), -84, 84),
        y: clamp(hero.y + dist * Math.sin(hero.facing), -9.5, 9.5)
      };
      this.zones.push({
        id: ++this.serial,
        ...pos,
        side: hero.side,
        owner: hero,
        source,
        damage_type: 'tech',
        power,
        tier,
        radius: row.radius,
        remaining: row.duration,
        tick: 0,
        hits: row.duration
      });
    } else if (id === 'override') {
      this.launch(hero, victim, source, 'override', power, 35, tier);
    } else {
      const dx = Math.cos(hero.facing),
        dy = Math.sin(hero.facing);
      this.projectiles.push({
        id: ++this.serial,
        x: hero.x + dx * 0.45,
        y: hero.y + dy * 0.45,
        dirX: dx,
        dirY: dy,
        dx,
        dy,
        side: hero.side,
        source,
        damage_type: 'tech',
        owner: hero,
        target: null,
        power,
        tier,
        range: row.range,
        radius: row.radius,
        speed: id === 'root' ? 19 : 28,
        root: id === 'root' ? row.duration : 0
      });
      this.effect('cast', hero, 0.28, 1.1, { tier, program: id });
    }
    return check;
  }
  interrupt(hero, reason) {
    if (!hero.channel) return;
    const tier = hero.channelTier;
    hero.channel = 0;
    hero.channelTier = 0;
    pose(hero, 'idle');
    this.effects = this.effects.filter((e) => !(e.type === 'uplink' && e.side === hero.side));
    this.record('uplink_interrupted', hero, null, {
      item: 'uplink:' + tier,
      source: 'program:uplink',
      reason
    });
    this.cue('uplink_interrupted', hero);
  }
  footprint(x, y, radius) {
    return this.structures.find(
      (s) => (x - s.x) ** 2 + (y - s.y) ** 2 < (s.radius + radius + 0.03) ** 2
    );
  }
  clearFootprints(u, approach = null) {
    for (const s of this.structures) {
      const radius = s.radius + u.radius + 0.055;
      const dx = u.x - s.x,
        dy = u.y - s.y,
        d = Math.hypot(dx, dy);
      if (d >= radius) continue;
      const a =
        d > 0.001 ? Math.atan2(dy, dx) : approach ? toward(s, approach.x, approach.y) : Math.PI / 2;
      u.x = s.x + Math.cos(a) * radius;
      u.y = s.y + Math.sin(a) * radius;
    }
  }
  walk(u, x, y, speed, dt) {
    if (u.root > 0) {
      if (u.state === 'run') pose(u, 'idle');
      return;
    }
    const dx = x - u.x,
      dy = y - u.y,
      dist = Math.hypot(dx, dy);
    if (dist < 0.06) return;
    let ux = dx / dist,
      uy = dy / dist;
    // Follow a tangent when the route crosses a building. Preserve the chosen side until past it.
    for (const s of this.structures) {
      const ox = s.x - u.x,
        oy = s.y - u.y,
        along = ox * ux + oy * uy,
        r = s.radius + u.radius + 0.13;
      if (along <= 0 || along >= dist + 0.02 || along > r + 2 || Math.abs(ox * uy - oy * ux) >= r)
        continue;
      const centerDist = Math.hypot(ox, oy);
      const centerAngle = Math.atan2(oy, ox);
      const cross = ux * oy - uy * ox;
      const side = u.avoidId === s.id ? u.avoidSide : cross >= 0 ? -1 : 1;
      u.avoidId = s.id;
      u.avoidSide = side;
      const tangent = centerAngle + side * Math.asin(Math.min(1, r / Math.max(r, centerDist)));
      ux = Math.cos(tangent);
      uy = Math.sin(tangent);
      break;
    }
    const step = Math.min(dist, speed * dt);
    u.x = clamp(u.x + ux * step, -84 + u.radius, 84 - u.radius);
    u.y = clamp(u.y + uy * step, -9.5 + u.radius, 9.5 - u.radius);
    this.clearFootprints(u);
    u.facing = Math.atan2(uy, ux);
    if (u.lockedPose <= 0) pose(u, 'run');
  }
  nearest(u, range, predicate = () => true) {
    let result = null,
      best = Infinity;
    for (const v of this.units) {
      if (!v.alive || v.side === u.side || !predicate(v)) continue;
      const q = d2(u, v);
      if (q < best && q <= (range + v.radius) ** 2) {
        result = v;
        best = q;
      }
    }
    return result;
  }
  launch(owner, target, source, type, power, speed, tier = 0) {
    const a = toward(owner, target.x, target.y);
    this.projectiles.push({
      id: ++this.serial,
      x: owner.x + 0.35 * Math.cos(a),
      y: owner.y + 0.35 * Math.sin(a),
      side: owner.side,
      dx: Math.cos(a),
      dy: Math.sin(a),
      source,
      damage_type: type,
      owner,
      target,
      power,
      speed,
      tier,
      targetLife: target.deaths || 0
    });
  }
  basic(u, v) {
    if (u.weaponTimer > 0 || !v.alive || u.channel) return;
    let source, rate, power, speed, cue;
    if (u.kind === 'operative') {
      source = 'basic_attack';
      rate = u.stats.fireRate;
      power = u.stats.power;
      speed = 24;
      cue = source;
    } else if (u.kind === 'drone') {
      source = 'drone';
      rate = u.rate;
      power = u.power * (u.role === 'siege' && isBuilding(v) ? 2 : 1);
      speed = u.role === 'guard' ? 18 : 17;
      cue = 'drone_attack';
    } else {
      source = u.kind === 'core' ? 'core' : 'defense_node';
      rate = u.kind === 'node' ? 0.82 : 0.93;
      power = u.power;
      speed = 18;
      cue = u.kind + '_attack';
    }
    u.weaponTimer = 1 / rate;
    u.facing = toward(u, v.x, v.y);
    if (u.lockedPose <= 0 || (u.state !== 'dash' && u.state !== 'cast' && u.state !== 'hit'))
      pose(u, 'attack', Math.min(0.29, 0.65 / rate));
    this.launch(u, v, source, 'kinetic', power, speed);
    this.cue(cue, u, { source, damage_type: 'kinetic' });
  }
  damage(owner, target, power, source, type, tier = 0, root = 0) {
    if (!target.alive || this.winner) return;
    if (isBuilding(target) && !this.vulnerable(target)) {
      this.effect('lock', target, 0.8, target.radius + 1, { damage_type: type });
      this.record('damage', owner, target, {
        source,
        damage_type: type,
        amount: 0,
        blocked: true,
        item: tier ? source.slice(8) + ':' + tier : null
      });
      this.cue('hit', target, { source, damage_type: type, blocked: true });
      return;
    }
    const stats = target.stats || target;
    const defense = type === 'override' ? 0 : type === 'kinetic' ? stats.plating : stats.firewall;
    const raw = (power * 100) / (100 + defense);
    const absorbed = Math.min(target.shield || 0, raw);
    if (absorbed) target.shield -= absorbed;
    const dealt = Math.min(target.hp, raw - absorbed);
    target.hp = Math.max(0, target.hp - dealt);
    target.lastHit = this.t;
    const info = {
      source,
      damage_type: type,
      amount: round(dealt),
      item: tier ? source.slice(8) + ':' + tier : null
    };
    if (absorbed) info.absorbed = round(absorbed);
    const event = this.record('damage', owner, target, info);
    if (target.kind === 'operative') {
      // Keep the entire sequence since the latest respawn for an unambiguous death recap.
      target.history.push(event);
      if (target.channel && target.channelTier === 1 && raw > 0)
        this.interrupt(target, 'Eingehender Schaden');
    }
    this.effect(absorbed && !dealt ? 'shielded' : 'hit', target, 0.62, Math.max(0.65, target.radius), {
      amount: round(dealt),
      damage_type: type,
      tier
    });
    this.cue('hit', target, { source, damage_type: type, tier });
    if (target.hp <= 0) this.kill(owner, target, info);
    else {
      if (root && !isBuilding(target)) target.root = Math.max(target.root, root);
      if (!target.channel && target.lockedPose <= 0 && !isBuilding(target)) pose(target, 'hit', 0.12);
    }
  }
  kill(owner, target, info) {
    target.alive = false;
    target.target = null;
    target.goal = null;
    if (target.channel) this.interrupt(target, 'Operative ausgefallen');
    pose(target, 'dead');
    const hero = this[owner.side];
    if (isBuilding(target)) {
      this.record('structure_destroyed', owner, target, info);
      this.effect('destruction', target, 1.6, target.radius * 2.2);
      this.cue(target.kind + '_destroyed', target);
      if (target.kind === 'node') this.award(hero, 260, info.source, target);
      else if (this.mode === 'match') {
        this.winner = owner.side;
        this.record('match_end', hero, target);
        this.cue(this.winner === 'player' ? 'victory' : 'defeat', hero);
      }
    } else {
      if (target.kind === 'operative') {
        if (target === this.player) this.recap = target.history.slice();
        target.deaths++;
        target.respawn = Math.min(44, 12 + Math.floor(this.t / 75) * 3);
        target.shield = 0;
        target.root = 0;
        target.ai.retreat = false;
      }
      this.record('death', owner, target, info);
      this.effect('death', target, target.kind === 'operative' ? 1.2 : 0.6, target.radius * 2);
      if (target.kind === 'drone') {
        this.cue('drone_destroyed', target);
        if (owner.kind === 'operative') {
          owner.lastHits++;
          this.award(owner, target.bounty, info.source, target);
        }
      } else {
        if (owner.kind === 'operative') hero.kills++;
        this.award(hero, 175, info.source, target);
        this.cue('death', target);
      }
    }
  }
  updateHero(u, dt) {
    for (const id of Object.keys(u.cooldowns)) u.cooldowns[id] = Math.max(0, u.cooldowns[id] - dt);
    if (!u.alive) {
      u.respawn -= dt;
      if (u.respawn <= 0) {
        Object.assign(u, home(u), {
          alive: true,
          hp: u.maxHp,
          mp: u.maxMp,
          shield: 0,
          shieldTime: 0,
          respawn: 0,
          root: 0,
          history: [],
          lastHit: -Infinity,
          weaponTimer: 0.5,
          avoidId: null
        });
        u.facing = u.side === 'player' ? 0 : Math.PI;
        pose(u, 'idle');
        this.record('respawn', u);
        this.effect('spawn', u, 1.1, 2.2);
        this.cue('respawn', u);
      }
      return;
    }
    const base = this.atBase(u);
    u.hp = Math.min(u.maxHp, u.hp + dt * (u.stats.integrityRegen + (base ? u.maxHp * 0.095 : 0)));
    u.mp = Math.min(u.maxMp, u.mp + dt * (u.stats.bandwidthRegen + (base ? u.maxMp * 0.14 : 0)));
    u.shieldTime = Math.max(0, u.shieldTime - dt);
    if (u.shieldTime <= 0) u.shield = 0;
    if (u.channel) {
      u.channel = Math.max(0, u.channel - dt);
      if (u.channel <= 0) {
        const tier = u.channelTier;
        Object.assign(u, home(u));
        u.avoidId = null;
        u.channelTier = 0;
        pose(u, 'idle');
        this.record('uplink_arrived', u, u, { source: 'program:uplink', item: 'uplink:' + tier });
        this.effect('spawn', u, 0.95, 2.1, { tier });
        this.cue('uplink_arrived', u, { tier });
      }
      return;
    }
    if (u.goal) {
      this.walk(u, u.goal.x, u.goal.y, u.stats.mobility, dt);
      if (d2(u, u.goal) < 0.09) u.goal = null;
      return;
    }
    if (!u.target?.alive) u.target = null;
    // Standing Operatives fire automatically at enemies already within their purchased range.
    const victim =
      u.target || this.nearest(u, u.stats.range, (v) => !isBuilding(v) || this.vulnerable(v));
    if (victim) {
      if (within(u, victim, u.stats.range)) this.basic(u, victim);
      else this.walk(u, victim.x, victim.y, u.stats.mobility, dt);
    }
  }
  updateDrone(u, dt) {
    if (!u.alive) {
      u.deadFor += dt;
      return;
    }
    u.scan -= dt;
    if (!u.target?.alive || u.scan <= 0) {
      u.scan = 0.44;
      u.target = this.nearest(u, 10.8, (v) => !isBuilding(v) || this.vulnerable(v));
    }
    if (u.target) {
      if (within(u, u.target, u.range)) this.basic(u, u.target);
      else this.walk(u, u.target.x, u.target.y, u.speed, dt);
    } else this.walk(u, 79 * direction(u.side), u.laneY, u.speed, dt);
  }
  updateStructure(u) {
    if (!u.alive || u.weaponTimer > 0) return;
    // Fire at the closest Drone first, then at the closest enemy Operative.
    const v =
      this.nearest(u, u.range, (v) => v.kind === 'drone') ||
      this.nearest(u, u.range, (v) => v.kind === 'operative');
    u.target = v;
    if (v) this.basic(u, v);
  }
  updateShots(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i],
        travel = p.speed * dt;
      let remove = false,
        hit = null;
      if (p.target) {
        const v = p.target;
        if (!v.alive || p.targetLife !== (v.deaths || 0)) remove = true;
        else {
          const dx = v.x - p.x,
            dy = v.y - p.y,
            dist = Math.hypot(dx, dy);
          if (dist <= travel + v.radius * 0.7) hit = v;
          else {
            p.dx = dx / dist;
            p.dy = dy / dist;
            p.x += p.dx * travel;
            p.y += p.dy * travel;
          }
        }
      } else {
        // Sweep the actual segment, including the last partial step at maximum range.
        const len = Math.min(travel, p.range);
        let closest = Infinity;
        for (const v of this.units) {
          if (!v.alive || v.side === p.side) continue;
          const dx = v.x - p.x,
            dy = v.y - p.y,
            forward = dx * p.dx + dy * p.dy;
          const r = v.radius + p.radius,
            normal2 = Math.max(0, dx * dx + dy * dy - forward * forward);
          if (normal2 > r * r) continue;
          const along = Math.sqrt(r * r - normal2);
          const first = Math.max(0, forward - along);
          if (forward + along >= 0 && first <= len && first < closest) {
            hit = v;
            closest = first;
          }
        }
        p.x += p.dx * len;
        p.y += p.dy * len;
        p.range -= len;
        remove = p.range <= 0;
      }
      if (hit) this.damage(p.owner, hit, p.power, p.source, p.damage_type, p.tier, p.root);
      if (remove || hit) this.projectiles.splice(i, 1);
      if (this.winner) return;
    }
  }
  updateZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.remaining -= dt;
      z.tick -= dt;
      if (z.tick <= 0 && z.hits > 0) {
        z.tick += 1;
        z.hits--;
        for (const u of this.units) {
          if (u.alive && u.side !== z.side && within(z, u, z.radius))
            this.damage(z.owner, u, z.power, z.source, z.damage_type, z.tier);
          if (this.winner) return;
        }
      }
      if (z.remaining <= 0) this.zones.splice(i, 1);
    }
  }
  aiOrder(u, x, y) {
    if (!u.goal || d2(u.goal, { x, y }) > 1) this.move(x, y, u);
  }
  botThink(u = this.bot) {
    // Only this Operative's private economy and loadout enter the decision.
    // Enemy decisions use visible positions, health, unit classes and projectiles.
    const ai = u.ai,
      dir = direction(u.side),
      base = this.atBase(u);
    const order = [
      'bolt',
      'amplifier',
      'uplink',
      'shield',
      'armor',
      'bolt',
      'relay',
      'chassis',
      'field',
      'processor',
      'amplifier',
      'shield',
      'cache',
      'bolt',
      'chassis',
      'relay',
      'root',
      'armor',
      'field',
      'processor',
      'optics',
      'amplifier',
      'chassis',
      'override',
      'relay',
      'uplink',
      'drive'
    ];
    if (base || !u.alive) {
      let id;
      while ((id = order[ai.purchaseVisit]) && this.canBuy(id, u).ok) {
        this.purchase(id, u);
        ai.purchaseVisit++;
      }
      if (!u.alive) return;
      if (u.hp / u.maxHp > 0.89 && u.mp / u.maxMp > 0.76) ai.retreat = false;
      if (ai.retreat) {
        u.target = null;
        u.goal = null;
        return;
      }
    }
    if (u.channel) return;
    const health = u.hp / u.maxHp;
    const enemy = this[other(u.side)];
    const foeNear = enemy.alive && within(u, enemy, 13);
    const structure = this.structures.find((v) => v.side !== u.side && v.alive);
    if (!structure) return;
    const canUse = (id) =>
      u.tiers[id] && u.cooldowns[id] <= 0 && u.mp >= itemById[id].tiers[u.tiers[id] - 1].cost;
    const recentlyHit = this.t - u.lastHit < 1.8;
    const visibleThreat = foeNear || this.projectiles.some((p) => p.side !== u.side && p.target === u);
    if (
      (health < 0.6 || (visibleThreat && recentlyHit && health < 0.84)) &&
      canUse('shield') &&
      u.shield < 5
    )
      this.cast('shield', u.x, u.y, null, u);
    const next = itemById[order[ai.purchaseVisit]];
    if (
      !base &&
      (health < 0.28 ||
        (u.credits >= Math.max(780, (next?.tiers[u.tiers[next?.id] || 0]?.price ?? Infinity) * 1.5) &&
          !recentlyHit))
    )
      ai.retreat = true;
    if (ai.retreat) {
      if (!base && !recentlyHit && !foeNear && canUse('uplink')) this.cast('uplink', u.x, u.y, null, u);
      else {
        const h = home(u);
        this.aiOrder(u, h.x, h.y);
      }
      return;
    }
    const allies = this.drones.filter((v) => v.alive && v.side === u.side);
    const escorts = allies.some((v) => within(structure, v, structure.range));
    const nearestDrone = this.nearest(u, 18, (v) => v.kind === 'drone');
    // Seize last hits. The threshold includes only public health and the bot's own power.
    const lastHit = this.nearest(
      u,
      u.stats.range + 1,
      (v) => v.kind === 'drone' && v.hp < u.stats.power * 0.88
    );
    let victim = lastHit;
    if (!victim && foeNear && (enemy.hp / enemy.maxHp < 0.48 || recentlyHit || !nearestDrone))
      victim = enemy;
    victim ??= nearestDrone;
    if (!victim && escorts) victim = structure;
    if (victim) {
      const atTower = within(structure, victim, structure.range + 1);
      const safe =
        escorts ||
        !atTower ||
        (health > 0.76 && victim.kind === 'operative' && victim.hp / victim.maxHp < 0.22);
      if (safe) {
        // Aiming at the current, visible position allows an opponent to sidestep the pulse.
        if (
          canUse('bolt') &&
          within(u, victim, itemById.bolt.tiers[u.tiers.bolt - 1].range) &&
          (victim.kind !== 'drone' || victim.hp >= 65 || !within(u, victim, u.stats.range))
        )
          this.cast('bolt', victim.x, victim.y, victim, u);
        if (canUse('root') && victim.kind === 'operative' && within(u, victim, 13))
          this.cast('root', victim.x, victim.y, victim, u);
        if (canUse('override') && victim.kind !== 'drone' && within(u, victim, 13))
          this.cast('override', victim.x, victim.y, victim, u);
        if (
          canUse('field') &&
          within(u, victim, 12) &&
          (isBuilding(victim) ||
            this.units.filter((v) => v.alive && v.side !== u.side && d2(v, victim) < 20).length >= 2)
        )
          this.cast('field', victim.x, victim.y, victim, u);
        this.attack(victim, u);
        return;
      }
    }
    // Assemble behind the forward screen when the next Node has no Drone in range.
    const front = allies.reduce((best, v) => (!best || v.x * dir > best.x * dir ? v : best), null);
    const fallback = structure.x - dir * (structure.range + 4.5);
    const advance = front ? front.x - dir * 1.7 : u.x + dir * 4;
    const desired = escorts ? structure.x - dir * 5 : dir * Math.min(fallback * dir, advance * dir);
    if (Math.abs(desired - u.x) > 0.9) this.aiOrder(u, desired, -dir * 0.8);
    else {
      u.target = null;
      u.goal = null;
    }
  }
  update(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0 || this.winner) return;
    // A fixed gameplay clock gives identical attacks and pulses at different display refresh rates.
    const step = 1 / 60;
    this.accumulator += seconds;
    while (this.accumulator + 1e-9 >= step && !this.winner) {
      this.step(step);
      this.accumulator -= step;
    }
  }
  step(dt) {
    this.t += dt;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      if (e.age >= e.duration) this.effects.splice(i, 1);
    }
    if (this.t + 0.000001 >= this.nextIncome) {
      this.nextIncome += 10;
      for (const hero of this.heroes)
        if (Number.isFinite(hero.credits)) this.award(hero, 44, 'passive', null);
    }
    if (this.t + 0.000001 >= this.nextWave) {
      this.wave++;
      this.nextWave += 27;
      for (const side of sides) this.spawnPack(side, this.wave, -72 * direction(side));
    }
    for (const u of this.units) {
      u.stateTime += dt;
      if (!u.alive) continue;
      u.weaponTimer = Math.max(0, u.weaponTimer - dt);
      u.root = Math.max(0, u.root - dt);
      u.lockedPose = Math.max(0, u.lockedPose - dt);
      if (u.lockedPose <= 0 && !u.channel && u.state !== 'run') pose(u, 'idle');
    }
    if (this.mode === 'match' && this.t >= this.bot.ai.next) {
      this.bot.ai.next = this.t + 0.36;
      this.botThink();
    }
    for (const hero of this.heroes) {
      this.updateHero(hero, dt);
      if (
        hero.state === 'run' &&
        !hero.goal &&
        (!hero.target || within(hero, hero.target, hero.stats.range))
      )
        pose(hero, 'idle');
    }
    for (const u of this.drones) {
      this.updateDrone(u, dt);
      if (u.state === 'run' && u.target && within(u, u.target, u.range)) pose(u, 'idle');
    }
    for (const u of this.structures) this.updateStructure(u);
    this.updateShots(dt);
    if (!this.winner) this.updateZones(dt);
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const u = this.drones[i];
      if (!u.alive && u.deadFor > 1.05) {
        this.drones.splice(i, 1);
        this.units.splice(this.units.indexOf(u), 1);
      }
    }
  }
}
