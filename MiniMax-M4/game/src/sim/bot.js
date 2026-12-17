// NAHT — the bot. It plays an Operative through the same command API as the human
// (move / attack / program / buy) and decides only from the public field state plus its own resources.
// It never reads the opponent's Credits, Bandwidth, cooldowns or inputs.
import { MAP, BAL, TEAM_PLAYER } from '../config.js';

const hypot = Math.hypot;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// A trip back to the base costs an Uplink plus the walk back to the lane. The bot does not pay for
// that detour more often than this, so it keeps pushing instead of shuttling.
const SHOP_TRIP_COOLDOWN = 60;

export const BOT_BUILDS = {
  brawler: ['prog_uplink', 'aug_weapon', 'prog_shield', 'prog_bolt', 'aug_integrity', 'prog_dash', 'aug_plating', 'aug_fire_rate',
    'prog_shield', 'aug_weapon', 'aug_integrity', 'prog_jam', 'aug_mobility', 'aug_weapon', 'aug_plating', 'aug_fire_rate',
    'aug_integrity', 'prog_bolt', 'prog_lance', 'aug_range', 'aug_mobility', 'prog_shield', 'prog_dash', 'prog_jam',
    'prog_bolt', 'prog_lance'],
  caster: ['prog_uplink', 'prog_zone', 'prog_shield', 'aug_compute', 'prog_bolt', 'aug_bandwidth', 'prog_jam', 'prog_shield',
    'aug_compute', 'prog_bolt', 'aug_bandwidth_regen', 'prog_zone', 'aug_firewall', 'prog_lance', 'aug_compute',
    'prog_bolt', 'prog_zone', 'prog_jam', 'aug_bandwidth', 'aug_integrity', 'prog_shield', 'aug_firewall',
    'prog_lance', 'aug_regen', 'aug_range', 'prog_jam'],
  skirmisher: ['prog_uplink', 'prog_bolt', 'prog_shield', 'aug_mobility', 'prog_dash', 'aug_range', 'aug_weapon', 'prog_shield',
    'aug_fire_rate', 'aug_weapon', 'aug_mobility', 'prog_jam', 'aug_integrity', 'aug_range', 'prog_bolt',
    'prog_lance', 'aug_fire_rate', 'prog_dash', 'aug_weapon', 'aug_plating', 'prog_shield', 'prog_jam',
    'aug_integrity', 'prog_bolt', 'aug_firewall', 'prog_lance']
};

export const BOT_SKILLS = {
  // the in-game opponent: solid but beatable by a competent first-time player
  // farm: share of decisions in the lane that go into attacking; siegeDrones: own Drones needed at a structure
  // before the bot commits; siegeCommit: Integrity fraction at which it backs off while the structure shoots it;
  // siegePrograms: how often it spends Bandwidth on the structure; defendAt / defendRange: when it comes home;
  // soloSiege: Integrity fraction above which it hits a structure without a wave when nobody is around (0 = never);
  // caution: 1 = also leave when the damage coming in would kill it within about three seconds.
  normal: { reaction: 0.5, aimError: 1.6, lastHit: 0.45, aggression: 0.35, dodge: 0.1, programRate: 0.25, farm: 0.45, siegeDrones: 3, siegeCommit: 0.75, siegePrograms: 0, defendAt: 4, defendRange: 20, soloSiege: 0, fightRange: 9, caution: 0, fightBack: 1 },
  // used by the balance tests as a stand-in for a competent human
  strong: { reaction: 0.2, aimError: 0.6, lastHit: 0.9, aggression: 0.55, dodge: 0.5, programRate: 0.9, farm: 1.0, siegeDrones: 1, siegeCommit: 0.45, siegePrograms: 0.9, defendAt: 2, defendRange: 50, soloSiege: 0, fightRange: 12, caution: 1, fightBack: 1 },
  weak: { reaction: 0.8, aimError: 2.6, lastHit: 0.2, aggression: 0.2, dodge: 0, programRate: 0.1, farm: 0.35, siegeDrones: 4, siegeCommit: 0.8, siegePrograms: 0, defendAt: 6, defendRange: 18, soloSiege: 0, fightRange: 8, caution: 0, fightBack: 1 }
};

export class Bot {
  constructor(world, team, opts = {}) {
    this.world = world;
    this.team = team;
    this.dir = team === TEAM_PLAYER ? 1 : -1;           // +1: "ahead" is +x
    this.skill = Object.assign({}, BOT_SKILLS[opts.skill || 'normal'], opts.overrides || {});
    this.rng = opts.rng || world.rng;
    this.buildName = opts.build || ['brawler', 'caster', 'skirmisher'][Math.floor(this.rng() * 3) % 3];
    this.queue = BOT_BUILDS[this.buildName].slice();
    this.think = 0.6 + this.rng() * 0.4;
    this.enemyPrev = null;
    this.enemyVel = { x: 0, z: 0 };
    this.lastHitSeen = new Map();
    this.state = 'lane';
    this.castLock = 0;
    this.lastBaseTime = -99;
  }

  // Everything the bot is allowed to know.
  perceive() {
    const w = this.world;
    const me = w.ops[this.team];
    const enemy = w.ops[1 - this.team];
    return {
      time: w.time,
      me: {
        x: me.x, z: me.z, hp: me.hp, maxHp: me.stats.integrity, bw: me.bw, maxBw: me.stats.bandwidth,
        alive: me.alive, credits: me.credits, cooldowns: Object.assign({}, me.cooldowns), items: Object.assign({}, me.items),
        stats: Object.assign({}, me.stats), inBase: w.inBase(me), shield: me.shield, stun: me.stun,
        channel: !!me.channel, respawnTimer: me.respawnTimer, order: me.order.type, orderTarget: me.order.targetId,
        lastHitBy: me.damageLog.length ? me.damageLog[me.damageLog.length - 1] : null
      },
      enemy: { x: enemy.x, z: enemy.z, hp: enemy.hp, maxHp: enemy.stats.integrity, alive: enemy.alive },
      drones: w.drones.map((d) => ({ id: d.id, team: d.team, type: d.type, x: d.x, z: d.z, hp: d.hp, radius: d.radius })),
      structures: w.structures.map((s) => ({
        id: s.id, team: s.team, type: s.type, slot: s.slot, x: s.x, z: s.z, hp: s.hp, maxHp: s.maxHp,
        alive: s.alive, radius: s.radius, vulnerable: w.isVulnerable(s), targetId: s.targetId
      })),
      projectiles: w.projectiles.map((p) => ({
        id: p.id, kind: p.kind, team: p.team, x: p.x, z: p.z, dirx: p.dirx, dirz: p.dirz,
        speed: p.speed, width: p.width || 0, remaining: p.remaining === undefined ? 0 : p.remaining
      })),
      zones: w.zones.map((z) => ({ id: z.id, team: z.team, x: z.x, z: z.z, radius: z.radius }))
    };
  }

  update(dt) {
    if (this.world.ended) return;
    this.think -= dt;
    this.castLock -= dt;
    if (this.think > 0) return;
    this.think = this.skill.reaction * (0.85 + this.rng() * 0.3);
    const v = this.perceive();
    if (v.enemy.alive && this.enemyPrev && this.enemyPrev.alive) {
      const dtw = Math.max(0.05, v.time - this.enemyPrevTime);
      this.enemyVel.x = (v.enemy.x - this.enemyPrev.x) / dtw;
      this.enemyVel.z = (v.enemy.z - this.enemyPrev.z) / dtw;
    } else {
      this.enemyVel.x = 0; this.enemyVel.z = 0;
    }
    this.enemyPrev = { x: v.enemy.x, z: v.enemy.z, alive: v.enemy.alive };
    this.enemyPrevTime = v.time;
    this.decide(v);
  }

  // ---------------------------------------------------------------- helpers

  ahead(x) { return x * this.dir; }
  toX(a) { return a * this.dir; }
  owned(me, id) { return (me.items[id] || 0) > 0; }
  ready(me, id) { return this.owned(me, id) && !(me.cooldowns[id] > 0) && !me.stun; }
  params(id) {
    const it = this.world.items.get(id);
    const tier = this.world.ops[this.team].items[id] || 0;
    return tier ? it.tiers[tier - 1] : null;
  }
  canPay(me, id) { const p = this.params(id); return p && me.bw >= p.cost; }

  enemyStructures(v) { return v.structures.filter((s) => s.team !== this.team && s.alive); }
  attackRangeOf(s) { return s.type === 'core' ? BAL.structures.coreAttack.range : BAL.structures.nodeAttack.range; }

  // The enemy structure whose weapon covers a point, if any.
  threatAt(v, x, z, pad = 0) {
    for (const s of this.enemyStructures(v)) {
      if (hypot(s.x - x, s.z - z) <= this.attackRangeOf(s) + pad) return s;
    }
    return null;
  }

  // Largest "ahead" coordinate that is still outside every enemy weapon range.
  safeAhead(v, pad = 1.6) {
    let limit = MAP.coreX + 40;
    for (const s of this.enemyStructures(v)) {
      limit = Math.min(limit, this.ahead(s.x) - this.attackRangeOf(s) - pad);
    }
    return limit;
  }

  // The next enemy structure in the order outer, middle, inner, Core.
  frontStructure(v) {
    const mine = v.structures.filter((s) => s.team !== this.team);
    for (const slot of ['outer', 'middle', 'inner']) {
      const s = mine.find((n) => n.slot === slot);
      if (s && s.alive) return s;
    }
    return mine.find((n) => n.type === 'core') || null;
  }

  // My own most advanced structure.
  ownFrontStructure(v) {
    let best = null;
    for (const s of v.structures) {
      if (s.team !== this.team || !s.alive) continue;
      if (!best || this.ahead(s.x) > this.ahead(best.x)) best = s;
    }
    return best;
  }

  countDrones(v, team, x, z, r) {
    let n = 0;
    for (const d of v.drones) if (d.team === team && hypot(d.x - x, d.z - z) <= r) n++;
    return n;
  }

  aimAt(v, tx, tz, speed) {
    const me = v.me;
    const d = hypot(tx - me.x, tz - me.z);
    const t = speed ? d / speed : 0;
    const err = this.skill.aimError * (0.35 + d / 12);
    return {
      x: tx + this.enemyVel.x * t + (this.rng() * 2 - 1) * err,
      z: tz + this.enemyVel.z * t + (this.rng() * 2 - 1) * err
    };
  }

  // May I attack this Drone without standing in an enemy weapon that is looking at me?
  safeToHit(v, d, myPct) {
    const s = this.threatAt(v, d.x, d.z, -1.5);
    if (!s) return true;
    if (s.targetId === 'op' + this.team) return false;
    return myPct > 0.5 && this.countDrones(v, this.team, s.x, s.z, this.attackRangeOf(s) + 1) >= 1;
  }

  // ---------------------------------------------------------------- shopping

  openItems(me) {
    const open = [];
    for (const id of this.queue) {
      const it = this.world.items.get(id);
      const tier = me.items[id] || 0;
      if (tier < it.tiers.length) open.push({ id, tier, price: it.tiers[tier].price });
    }
    return open;
  }

  nextPurchase(me) { return this.openItems(me)[0] || null; }

  recall(v, state) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    this.state = state;
    if (me.channel) return;
    if (this.ready(me, 'prog_uplink')) { w.commandProgram(op, 'prog_uplink'); return; }
    w.commandMove(op, this.toX(-MAP.spawnX), clamp(me.z, -4, 4));
  }

  // Buy in build order: the first item in the queue that the Credits cover. The Credits never pile up.
  shop(me) {
    for (let guard = 0; guard < 8; guard++) {
      const open = this.openItems(me);
      const pick = open.find((o) => o.price <= me.credits);
      if (!pick) return;
      const res = this.world.buy(this.world.ops[this.team], pick.id);
      if (!res.ok) return;
      me.items[pick.id] = res.tier;
      me.credits -= pick.price;
    }
  }

  // ---------------------------------------------------------------- decisions

  decide(v) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    if (!me.alive) { this.state = 'dead'; this.shop(me); return; }

    const myPct = me.hp / me.maxHp;
    const bwPct = me.bw / me.maxBw;
    const e = v.enemy;
    const ePct = e.alive ? e.hp / e.maxHp : 1;
    const distE = e.alive ? hypot(e.x - me.x, e.z - me.z) : 999;
    const myAhead = this.ahead(me.x);
    const front = this.frontStructure(v);
    const cover = this.threatAt(v, me.x, me.z, 0.5);
    const nodeOnMe = !!cover && cover.targetId === 'op' + this.team;
    const dronesNear = this.countDrones(v, 1 - this.team, me.x, me.z, 10);
    const dronesOnMe = this.countDrones(v, 1 - this.team, me.x, me.z, 6);
    const myDronesAtFront = front ? this.countDrones(v, this.team, front.x, front.z, 12) : 0;
    const ctx = { myAhead, e, distE, ePct, myPct, dronesNear, dronesOnMe, myDronesAtFront, front, nodeOnMe, cover };

    // --- base: buy, heal, leave
    if (me.inBase) {
      this.lastBaseTime = v.time;
      this.shop(me);
      if (myPct < 0.9 || bwPct < 0.8) { this.state = 'base'; w.commandStop(op); return; }
    } else {
      // --- recall: shop or heal when the field is calm and the trip is worth it
      const calm = dronesNear === 0 && !(e.alive && distE < 14);
      const next = this.nextPurchase(me);
      const wantShop = !!next && me.credits >= next.price && v.time - this.lastBaseTime > SHOP_TRIP_COOLDOWN;
      const siegeOn = myDronesAtFront >= 1;
      const finishing = front && front.hp / front.maxHp < 0.2 && siegeOn;
      const needHeal = myPct < 0.45 || (bwPct < 0.1 && myPct < 0.8);
      if (calm && !finishing && (needHeal || (wantShop && !siegeOn))) {
        this.recall(v, wantShop ? 'shop' : 'heal');
        return;
      }
    }

    // --- retreat when Integrity is low
    let incoming = 0;
    if (this.skill.caution > 0) {
      if (nodeOnMe) incoming += cover.type === 'core' ? BAL.structures.coreAttack.damage : BAL.structures.nodeAttack.damage;
      if (me.lastHitBy && me.lastHitBy.attacker === 'op' + (1 - this.team) && (v.time - me.lastHitBy.t) < 2) incoming += me.lastHitBy.amount;
      incoming += dronesOnMe * 5;
    }
    const low = myPct < (nodeOnMe ? Math.max(0.5, this.skill.siegeCommit + 0.1) : 0.38);
    const threatened = incoming > 0 && me.hp < incoming * 3;
    if (low || threatened) {
      const enemyOnMe = e.alive && distE <= me.stats.range + 2;
      const waveOnMe = dronesOnMe >= 2;
      if (this.skill.fightBack && enemyOnMe && myPct > 0.3 && (ePct < 0.35 || myPct > ePct + 0.1)) {
        // The enemy Operative stands right there: turn and fight instead of walking into its wave.
        this.state = 'fight';
        this.fight(v, e, distE, ePct, myPct);
        return;
      }
      if (nodeOnMe && !enemyOnMe && !waveOnMe && !threatened) {
        // Only a Defense Node is shooting at me: step out of its reach instead of running home.
        this.state = 'regroup';
        const safe = this.ahead(cover.x) - this.attackRangeOf(cover) - 2.2;
        w.commandMove(op, this.toX(Math.min(myAhead, safe)), clamp(me.z, -6, 6));
        return;
      }
      this.state = 'retreat';
      this.retreat(v, distE);
      return;
    }

    const hitByEnemy = me.lastHitBy && me.lastHitBy.attacker === 'op' + (1 - this.team) && (v.time - me.lastHitBy.t) < 2.5;
    const siegeReady = front && front.vulnerable && myDronesAtFront >= this.skill.siegeDrones && myPct > 0.45;

    // --- fight the enemy Operative
    if (e.alive && distE < 18 && (distE < this.skill.fightRange || hitByEnemy || ePct < 0.3 || cover)) {
      const myDrones = this.countDrones(v, this.team, e.x, e.z, 9);
      const theirDrones = this.countDrones(v, 1 - this.team, me.x, me.z, 9);
      const advantage = (myPct - ePct) + 0.12 * (myDrones - theirDrones) + (me.shield > 0 ? 0.1 : 0) + (this.skill.aggression - 0.5) * 0.3;
      const inNodeRange = !!cover;
      const enemyInMyNode = v.structures.some((s) => s.team === this.team && s.alive && hypot(e.x - s.x, e.z - s.z) <= this.attackRangeOf(s) + 1);
      const killChance = ePct < 0.3 && myPct > 0.35 && (!inNodeRange || hitByEnemy);
      let wantFight = myPct > 0.3 && (killChance || (!inNodeRange && (advantage > -0.12 || ePct < 0.22)) || (enemyInMyNode && advantage > 0.05) || (ePct < 0.18 && myPct > 0.45));
      // my wave is at the enemy structure: keep hitting it unless the enemy Operative is on me
      if (siegeReady && !hitByEnemy && !killChance && !(distE < 7 && advantage > 0.1)) wantFight = false;
      if (wantFight) {
        this.state = 'fight';
        this.fight(v, e, distE, ePct, myPct);
        return;
      }
      if (inNodeRange && !siegeReady) {
        // step out of the enemy weapon range
        const safe = this.ahead(cover.x) - this.attackRangeOf(cover) - 2.2;
        w.commandMove(op, this.toX(Math.min(myAhead, safe)), clamp(me.z, -6, 6));
        this.useDefence(v, e, distE, myPct);
        return;
      }
    }

    // --- siege: destroy the next vulnerable enemy structure, with my wave in front of me
    if (front && front.vulnerable) {
      const nodeRange = this.attackRangeOf(front);
      const myDronesAtNode = this.countDrones(v, this.team, front.x, front.z, nodeRange + 1);
      const outranges = me.stats.range + front.radius > nodeRange + 1.0;
      // without a wave the bot may still hit the structure when the field is clear and it is healthy enough to tank it
      const clearField = dronesOnMe === 0 && !hitByEnemy && !(e.alive && distE < 25) && this.countDrones(v, 1 - this.team, front.x, front.z, nodeRange + 3) === 0;
      const solo = this.skill.soloSiege > 0 && clearField && !nodeOnMe && myPct > this.skill.soloSiege;
      const supported = outranges || myDronesAtNode >= this.skill.siegeDrones || solo;
      // the weapon is on me: step out of its reach for a moment so that it turns to my Drones
      const exposed = nodeOnMe && !outranges && (myDronesAtNode < this.skill.siegeDrones || myPct < this.skill.siegeCommit);
      if (supported && !exposed && myPct > 0.45 && !(hitByEnemy && myPct < ePct)) {
        this.state = 'siege';
        this.siege(v, front, ctx);
        return;
      }
      if (exposed) {
        // tank what the shield can take, otherwise back off and recover
        if (this.ready(me, 'prog_shield') && this.canPay(me, 'prog_shield') && me.shield <= 0 && myPct > 0.4) {
          w.commandProgram(op, 'prog_shield');
          this.castLock = 0.5;
          return;
        }
        if (dronesNear === 0 && !(e.alive && distE < 14) && myPct < 0.62) { this.recall(v, 'heal'); return; }
        this.state = 'regroup';
        w.commandMove(op, this.toX(this.ahead(front.x) - nodeRange - 2.5), clamp(me.z, -6, 6));
        return;
      }
    }

    // --- defend: enemy Drones are hitting my next structure and my own wave is not there
    const myFront = this.ownFrontStructure(v);
    if (myFront) {
      const attackers = this.countDrones(v, 1 - this.team, myFront.x, myFront.z, 9);
      const helpers = this.countDrones(v, this.team, myFront.x, myFront.z, 9);
      if (attackers >= this.skill.defendAt && helpers <= attackers && myPct > 0.45 && hypot(myFront.x - me.x, myFront.z - me.z) < this.skill.defendRange) {
        this.state = 'defend';
        this.defend(v, myFront);
        return;
      }
    }

    // --- lane: farm Drones, hold the front line
    this.state = 'lane';
    this.lane(v, ctx);
  }

  retreat(v, distE) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    const homeAhead = -MAP.spawnX;
    if (me.inBase) { w.commandMove(op, this.toX(homeAhead), 0); return; }
    // Uplink when it is safe enough to channel
    if (this.ready(me, 'prog_uplink') && !me.channel) {
      const p = this.params('prog_uplink');
      const dronesNear = this.countDrones(v, 1 - this.team, me.x, me.z, 6);
      const danger = p.interruptedByDamage && (distE < 9 || dronesNear > 0);
      if (!danger || me.hp / me.maxHp < 0.18) {
        // Drones chew on the Operative while it channels: put a shield up first.
        if (dronesNear > 0 && this.ready(me, 'prog_shield') && this.canPay(me, 'prog_shield') && me.shield <= 0) {
          w.commandProgram(op, 'prog_shield');
          this.castLock = 0.5;
          return;
        }
        if (this.ready(me, 'prog_shield') && this.canPay(me, 'prog_shield') && distE < 10) w.commandProgram(op, 'prog_shield');
        w.commandProgram(op, 'prog_uplink');
        return;
      }
    }
    if (me.channel) return;
    // dash home, away from the enemy
    if (this.ready(me, 'prog_dash') && this.canPay(me, 'prog_dash') && distE < 9 && this.rng() < 0.7) {
      const p = this.params('prog_dash');
      w.commandProgram(op, 'prog_dash', me.x + this.dir * -1 * p.distance, me.z * 0.5);
      return;
    }
    if (this.ready(me, 'prog_shield') && this.canPay(me, 'prog_shield') && distE < 10) { w.commandProgram(op, 'prog_shield'); return; }
    if (this.ready(me, 'prog_jam') && this.canPay(me, 'prog_jam') && distE < 8) {
      const aim = this.aimAt(v, v.enemy.x, v.enemy.z, 0);
      w.commandProgram(op, 'prog_jam', aim.x, aim.z);
      return;
    }
    w.commandMove(op, this.toX(homeAhead), clamp(me.z, -4, 4));
  }

  useDefence(v, e, distE, myPct) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    if (this.castLock > 0) return;
    if (this.ready(me, 'prog_shield') && this.canPay(me, 'prog_shield') && me.shield <= 0 && (myPct < 0.85 || distE < 9)) {
      if (this.rng() < this.skill.programRate) { w.commandProgram(op, 'prog_shield'); this.castLock = 0.5; }
    }
  }

  fight(v, e, distE, ePct, myPct) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    // Programs, one per decision, in priority order
    if (this.castLock <= 0 && this.rng() < this.skill.programRate) {
      const tryCast = (id, aim) => {
        if (!this.ready(me, id) || !this.canPay(me, id)) return false;
        const p = this.params(id);
        const res = w.commandProgram(op, id, aim ? aim.x : undefined, aim ? aim.z : undefined);
        if (res.ok) { this.castLock = 0.45; return true; }
        return false;
      };
      if (me.shield <= 0 && myPct < 0.8 && tryCast('prog_shield')) return;
      const lance = this.params('prog_lance');
      if (lance && distE <= lance.range - 1 && tryCast('prog_lance', this.aimAt(v, e.x, e.z, 0))) return;
      const jam = this.params('prog_jam');
      if (jam && distE <= jam.range + 0.5 && tryCast('prog_jam', this.aimAt(v, e.x, e.z, 0))) return;
      const zone = this.params('prog_zone');
      if (zone && distE <= zone.range + 0.5 && tryCast('prog_zone', this.aimAt(v, e.x, e.z, 0))) return;
      const bolt = this.params('prog_bolt');
      if (bolt && distE <= bolt.range - 1.5 && tryCast('prog_bolt', this.aimAt(v, e.x, e.z, bolt.speed))) return;
      const dash = this.params('prog_dash');
      if (dash && ePct < 0.28 && distE > me.stats.range + 1 && distE < 13 && tryCast('prog_dash', { x: e.x, z: e.z })) return;
    }
    // dodge an incoming skillshot
    if (this.ready(me, 'prog_dash') && this.canPay(me, 'prog_dash') && this.rng() < this.skill.dodge) {
      for (const p of v.projectiles) {
        if (p.team === this.team || p.kind !== 'bolt') continue;
        const dx = me.x - p.x, dz = me.z - p.z;
        const along = dx * p.dirx + dz * p.dirz;
        if (along < 0 || along > 7) continue;
        const off = Math.abs(dx * p.dirz - dz * p.dirx);
        if (off > 1.6) continue;
        const side = (dx * p.dirz - dz * p.dirx) > 0 ? 1 : -1;
        const d = this.params('prog_dash');
        w.commandProgram(op, 'prog_dash', me.x + p.dirz * side * d.distance, me.z - p.dirx * side * d.distance);
        this.castLock = 0.45;
        return;
      }
    }
    // basic attacks; do not walk into the enemy weapon range for a fight I am not sure to win
    const reach = me.stats.range + 0.5;
    if (distE > reach) {
      const t = this.threatAt(v, e.x, e.z, 0);
      if (t && myPct < 0.75) { w.commandMove(op, this.toX(this.safeAhead(v)), clamp(me.z, -6, 6)); return; }
    }
    if (me.order !== 'attack' || me.orderTarget !== 'op' + (1 - this.team)) w.commandAttack(op, 'op' + (1 - this.team));
  }

  defend(v, s) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    let best = null, bestScore = Infinity;
    for (const d of v.drones) {
      if (d.team === this.team) continue;
      const dist = hypot(d.x - s.x, d.z - s.z);
      if (dist > 11) continue;
      const score = dist + (d.hp <= me.stats.weaponPower ? -6 : 0);
      if (score < bestScore) { bestScore = score; best = d; }
    }
    if (best) {
      if (me.order !== 'attack' || me.orderTarget !== best.id) w.commandAttack(op, best.id);
      return;
    }
    w.commandMove(op, s.x + this.dir * -3, clamp(s.z * 0.3, -4, 4));
  }

  siege(v, s, ctx) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    // The structure is the objective. Only a killable Drone in reach (a last hit) or Drones that are on me
    // while I am getting hurt come first.
    const hurt = ctx.myPct < 0.65;
    let best = null, bestScore = Infinity;
    for (const d of v.drones) {
      if (d.team === this.team) continue;
      const centre = hypot(d.x - me.x, d.z - me.z);
      const dist = centre - d.radius;
      if (dist > me.stats.range) continue;
      const killable = d.hp <= me.stats.weaponPower;
      if (!killable && !(hurt && centre < 4.5)) continue;
      const score = dist - (killable ? 10 : 0);
      if (score < bestScore) { bestScore = score; best = d; }
    }
    if (best) {
      if (me.order !== 'attack' || me.orderTarget !== best.id) w.commandAttack(op, best.id);
      return;
    }
    // spare Bandwidth goes into the structure
    if (this.castLock <= 0 && this.rng() < this.skill.siegePrograms && me.bw > 45) {
      const dist = hypot(s.x - me.x, s.z - me.z) - s.radius;
      const lance = this.params('prog_lance');
      if (lance && this.ready(me, 'prog_lance') && this.canPay(me, 'prog_lance') && dist <= lance.range) {
        w.commandProgram(op, 'prog_lance', s.x, s.z);
        this.castLock = 0.6;
        return;
      }
      const zone = this.params('prog_zone');
      if (zone && this.ready(me, 'prog_zone') && this.canPay(me, 'prog_zone') && dist <= zone.range) {
        w.commandProgram(op, 'prog_zone', s.x, s.z);
        this.castLock = 0.6;
        return;
      }
      const bolt = this.params('prog_bolt');
      if (bolt && this.ready(me, 'prog_bolt') && this.canPay(me, 'prog_bolt') && dist <= bolt.range - 1) {
        w.commandProgram(op, 'prog_bolt', s.x, s.z);
        this.castLock = 0.6;
        return;
      }
    }
    if (me.order !== 'attack' || me.orderTarget !== s.id) w.commandAttack(op, s.id);
  }

  lane(v, ctx) {
    const w = this.world;
    const me = v.me;
    const op = w.ops[this.team];
    const { myAhead, e, distE, ePct, myPct, dronesOnMe } = ctx;
    const reach = me.stats.range;
    const dmg = me.stats.weaponPower;
    if (this.lastHitSeen.size > 300) this.lastHitSeen.clear();

    // --- pick a Drone to hit: last hits first, then the weakest one in reach
    let best = null, bestScore = Infinity;
    for (const d of v.drones) {
      if (d.team === this.team) continue;
      const dist = hypot(d.x - me.x, d.z - me.z) - d.radius;
      if (dist > reach + 6) continue;
      if (!this.safeToHit(v, d, myPct)) continue;
      let score = dist + (d.hp / dmg) * 1.5;
      if (d.hp <= dmg) {
        let seen = this.lastHitSeen.get(d.id);
        if (!seen) { seen = { take: this.rng() < this.skill.lastHit }; this.lastHitSeen.set(d.id, seen); }
        if (seen.take) score -= 10;
      }
      if (score < bestScore) { bestScore = score; best = d; }
    }

    // --- alone against a wave: fall back toward my own structure and let it shoot
    const myNear = this.countDrones(v, this.team, me.x, me.z, 8);
    if (best && dronesOnMe >= 2 && myNear < dronesOnMe && best.hp > dmg && myPct < 0.75) best = null;

    if (best && this.rng() > this.skill.farm) best = null;        // hesitation: a weaker player lets Drones slip away
    if (best) {
      if (me.order !== 'attack' || me.orderTarget !== best.id) w.commandAttack(op, best.id);
      return;
    }

    // --- spend spare Bandwidth on a cluster of Drones
    if (this.castLock <= 0 && this.rng() < this.skill.programRate * 0.6 && me.bw / me.maxBw > 0.5) {
      const zone = this.params('prog_zone');
      const bolt = this.params('prog_bolt');
      const jam = this.params('prog_jam');
      const cluster = v.drones.filter((d) => d.team !== this.team && hypot(d.x - me.x, d.z - me.z) < 9.5);
      if (cluster.length >= 3 && zone && this.ready(me, 'prog_zone') && this.canPay(me, 'prog_zone')) {
        const c = cluster[0];
        w.commandProgram(op, 'prog_zone', c.x, c.z);
        this.castLock = 1.2;
        return;
      }
      if (cluster.length >= 2 && jam && this.ready(me, 'prog_jam') && this.canPay(me, 'prog_jam')) {
        const c = cluster[0];
        w.commandProgram(op, 'prog_jam', c.x, c.z);
        this.castLock = 1.2;
        return;
      }
      if (cluster.length >= 2 && bolt && this.ready(me, 'prog_bolt') && this.canPay(me, 'prog_bolt')) {
        const c = cluster[0];
        const aim = this.aimAt(v, c.x, c.z, bolt.speed);
        w.commandProgram(op, 'prog_bolt', aim.x, aim.z);
        this.castLock = 1.2;
        return;
      }
    }

    // --- nothing to hit: stay right behind my wave, outside enemy weapon range
    let myFront = null, theirFront = null;
    for (const d of v.drones) {
      if (d.team === this.team) { if (!myFront || this.ahead(d.x) > this.ahead(myFront.x)) myFront = d; }
      else if (!theirFront || this.ahead(d.x) < this.ahead(theirFront.x)) theirFront = d;
    }
    const own = this.ownFrontStructure(v);
    const safe = this.safeAhead(v);
    let want;
    if (myFront) want = this.ahead(myFront.x) - 2.5;
    else if (theirFront) want = this.ahead(theirFront.x) - (reach + 2.5);
    else want = own ? this.ahead(own.x) + 6 : 0;
    want = Math.min(want, safe);
    if (own) want = Math.max(want, this.ahead(own.x) + 3);
    // keep clear of the enemy Operative when I am weaker
    if (e.alive && distE < 9 && myPct < ePct - 0.1) want = Math.min(want, this.ahead(e.x) - 9);
    if (Math.abs(want - myAhead) > 1.2) {
      const z = clamp(me.z + (0 - me.z) * 0.3, -6, 6);
      w.commandMove(op, this.toX(want), z);
    }
  }
}
