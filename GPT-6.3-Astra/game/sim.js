import { BASE, ITEMS, SHOP, PROGRAMS } from './catalog.js'
import { DT, clamp, distance, facing, gap, toward, destination, separate, walk } from './motion.js'
import { Rival, observe } from './rival.js'

export { ITEMS, SHOP, AUGMENTS, PROGRAMS } from './catalog.js'

const STRUCTURES = [
  ['outer', 12, 2450], ['middle', 23, 2800], ['inner', 34, 3200], ['core', 46, 4500],
]
const isStructure = u => u.kind === 'node' || u.kind === 'core'
const down = val => val <= DT + 1e-8 ? 0 : val - DT
const round = n => Math.round(n * 1000) / 1000
const sourceOf = u => ({ hero:'basic_attack', node:'defense_node', core:'core' })[u.kind] || 'drone'
const initBuild = u => Object.assign(u, BASE, {
  tiers: Object.fromEntries(ITEMS.map(it => [it.id, 0])),
  cd: Object.fromEntries(PROGRAMS.map(it => [it.id, 0])),
  hp: BASE.maxHp, bp: BASE.maxBp, shield: 0, shieldTime: 0,
  uplink: 0, uplinkTier: 0, slow: 0, slowPct: 0,
})

function unit(id, side, kind, x, z, radius, hp, power, range, rate, speed = 0) {
  return {
    id, side, kind, x, z, radius, maxHp: hp, hp, power, range, rate, speed, alive: true,
    moving: false, angle: side === 'player' ? 0 : Math.PI,
    target: null, goal: null, attackMove: false, attackCd: 0,
    attackTime: -100, hitTime: -100, deathTime: -100, castTime: -100, castId: null,
    plating: 0, firewall: 0, shield: 0, slow: 0, slowPct: 0,
  }
}

function hero(side) {
  const u = unit(side, side, 'hero', -43 * toward(side), 0, 0.45)
  return initBuild(Object.assign(u, { credits: 0, respawn: 0, recap: [], history: [] }))
}

function structure(side, index) {
  const [rank, x, hp] = STRUCTURES[index]
  const core = rank === 'core'
  const id = core ? 'core:' + side : 'node:' + side + ':' + rank
  const u = unit(id, side, core ? 'core' : 'node', -x * toward(side), 0, core ? 1.75 : 1.15,
    hp, core ? 0 : 150, core ? 0 : 7.6, core ? 0 : 0.95)
  return Object.assign(u, { rank, index, plating: 45, firewall: 60 })
}

function drone(id, side, kind, pos, wave) {
  const melee = kind === 'guard'
  const hp = Math.round((melee ? 260 : 155) * (1 + 0.032 * wave))
  const power = Math.round((melee ? 19 : 24) * (1 + 0.035 * wave))
  const u = unit('drone:' + id, side, kind, pos.x, pos.z, melee ? 0.46 : 0.37,
    hp, power, melee ? 0.85 : 4, melee ? 0.85 : 0.78, 2.65)
  u.plating = melee ? 12 : 4
  u.firewall = melee ? 3 : 10
  u.laneZ = pos.z
  u.siege = 1 + Math.max(0, wave - 44) * 0.15
  return u
}

function clearOrder(u) {
  u.target = null
  u.goal = null
  u.moving = false
  u.attackMove = false
  u.avoiding = null
}

// The simulation uses only fixed ticks. Presentation receives a separate
// callback so a JSON replay of the economy never depends on a frame being drawn.
export class Sim {
  constructor(mode = 'match', fx = () => {}) {
    this.mode = mode
    this.fx = fx
    this.started_at = new Date().toISOString()
    this.t = this.tick = this.wave = this.serial = 0
    this.nextWave = mode === 'match' ? 4 : Infinity
    this.winner = null
    this.events = []
    this.player = hero('player')
    this.bot = hero('bot')
    this.heroes = [this.player, this.bot]
    this.structures = this.heroes.flatMap(u => STRUCTURES.map((_, i) => structure(u.side, i)))
    this.drones = []
    this.projectiles = []
    this.zones = []
    this.reindex()
    if (mode === 'practice') this.player.credits = Infinity
    else {
      this.rival = new Rival()
      for (const h of this.heroes) this.award(h, 900, null)
    }
  }

  reindex() {
    this.mobiles = [...this.heroes, ...this.drones]
    this.units = [...this.mobiles, ...this.structures]
    this.byId = new Map(this.units.map(u => [u.id, u]))
  }

  get(id) { return this.byId.get(id) }
  opponent(u) { return u === this.player ? this.bot : this.player }
  inBase(u = this.player) { return u.x * toward(u.side) <= -39 }
  locked(s) {
    return isStructure(s) && this.structures.some(u => u.side === s.side && u.alive && u.index < s.index)
  }

  log() {
    return { game:'NACHTSTROM', mode:this.mode, started_at:this.started_at,
      duration_s:round(this.t), winner:this.winner, events:this.events }
  }

  record(type, actor, target = null, fields = {}) {
    const pos = target || actor
    const event = {
      t:round(this.t), type, actor:actor?.id ?? null, target:target?.id ?? null,
      item:null, source:null, damage_type:null, amount:null, credits:null, reason:null,
      side:actor?.side, x:round(pos.x), z:round(pos.z), ...fields,
    }
    this.events.push(event)
    this.fx(event)
    return event
  }

  signal(type, actor, target, pos = actor) {
    this.fx({ t:this.t, type, actor:actor.id, target:target?.id ?? null,
      side:actor.side, x:pos.x, z:pos.z })
  }

  award(h, credits, source, target = null) {
    if (this.mode === 'practice') return
    h.credits += credits
    this.record('credit_award', h, target, { source, credits, balance:h.credits })
  }

  buyReason(id, u = this.player) {
    const item = SHOP[id]
    if (!item?.prices) return 'Unbekannter Eintrag'
    if (this.winner) return 'Partie beendet'
    if (u.tiers[id] >= item.prices.length) return 'Maximale Stufe'
    if (this.mode !== 'practice' && u.alive && !this.inBase(u)) return 'Nur in der Basis'
    const missing = item.prices[u.tiers[id]] - u.credits
    if (missing > 0) return missing + ' Credits fehlen'
    return ''
  }

  buy(id, u = this.player) {
    if (this.winner) return false
    const tier = (u.tiers[id] ?? 0) + 1
    const fields = { id, tier, item:id + ':' + tier }
    const reason = this.buyReason(id, u)
    if (reason) {
      this.record('purchase_denied', u, null, { ...fields, reason })
      return false
    }
    const item = SHOP[id]
    const price = item.prices[tier - 1]
    u.credits -= price
    u.tiers[id] = tier
    if (item.stat) {
      const gain = item.bonuses[tier - 1]
      u[item.stat] = round(u[item.stat] + gain)
      if (u.alive && item.stat === 'maxHp') u.hp += gain
      if (u.alive && item.stat === 'maxBp') u.bp += gain
    }
    this.record('purchase', u, null, { ...fields, price, credits:this.mode === 'practice' ? 0 : price,
      balance:Number.isFinite(u.credits) ? u.credits : null })
    return true
  }

  move(x, z, attackMove = false, u = this.player) {
    if (this.winner || !u.alive || !Number.isFinite(x) || !Number.isFinite(z)) return false
    this.interrupt(u, 'Bewegung')
    u.target = null
    u.goal = destination(this.structures, u, x, z)
    u.attackMove = attackMove
    return true
  }

  attack(id, u = this.player) {
    const target = this.get(id)
    if (this.winner || !u.alive || !target?.alive || target.side === u.side) return false
    this.interrupt(u, 'Angriff')
    u.goal = null
    u.attackMove = false
    u.target = target.id
    return true
  }

  stop(u = this.player) {
    if (this.winner || !u.alive) return false
    this.interrupt(u, 'Befehl aufgehoben')
    clearOrder(u)
    return true
  }

  castReason(id, u = this.player) {
    const p = SHOP[id]
    if (!p?.key) return 'Unbekanntes Program'
    if (this.winner) return 'Partie beendet'
    if (!u.alive) return 'Operative ausgefallen'
    if (!u.tiers[id]) return 'Program im Laden freischalten'
    if (u.uplink > 0) return 'Uplink läuft'
    if (u.cd[id] > 0) return 'Noch ' + (Math.ceil(u.cd[id] * 10) / 10).toFixed(1).replace('.', ',') + ' s'
    if (u.bp < p.cost) return 'Zu wenig Bandwidth'
    return ''
  }

  cast(id, x, z, u = this.player) {
    if (this.winner) return false
    const p = SHOP[id]
    const tier = u.tiers[id] ?? 0, i = tier - 1
    const source = 'program:' + id
    const info = { id, tier, item:id + ':' + tier, source }
    const reason = this.castReason(id, u) || (p.aim !== 'self' &&
      (!Number.isFinite(x) || !Number.isFinite(z)) ? 'Ziel fehlt' : '')
    if (reason) {
      this.record('program_denied', u, null, { ...info, reason })
      return false
    }
    const self = p.aim === 'self'
    const range = p.ranges[i], radius = p.radii[i], duration = p.durations?.[i] ?? 0
    const power = p.strength ? p.strength[i] + u.compute * p.scale : 0
    let pos = { x:u.x, z:u.z }
    if (!self) {
      const d = distance(u, { x, z })
      const len = p.aim === 'direction' ? range : Math.min(range, d)
      if (d > 0.01) u.angle = facing(u, { x, z })
      pos = { x:u.x + len * Math.cos(u.angle), z:u.z + len * Math.sin(u.angle) }
      if (id === 'blink') {
        pos = destination(this.structures, u, pos.x, pos.z)
        const enemy = this.opponent(u)
        // Shorten the jump if its endpoint is occupied.
        if (enemy.alive && gap(pos, enemy) < u.radius) {
          for (let back = len; back >= 0; back -= 0.05) {
            pos = destination(this.structures, u,
              u.x + back * Math.cos(u.angle), u.z + back * Math.sin(u.angle))
            if (gap(pos, enemy) >= u.radius) break
          }
        }
      }
    }
    u.castTime = this.t
    u.castId = id
    u.bp -= p.cost
    u.cd[id] = p.cooldowns[i]
    this.record('program_activated', u, self ? u : null, { ...info, ...pos, fromX:u.x, fromZ:u.z, radius, duration })
    switch (id) {
      case 'bolt':
        this.projectiles.push({ id:++this.serial, kind:'bolt', actor:u.id, side:u.side, x:u.x, z:u.z,
          angle:u.angle, target:null, speed:16, remaining:range, radius, power, tier })
        break
      case 'blink':
        clearOrder(u)
        u.x = pos.x
        u.z = pos.z
        break
      case 'shield':
        u.shield = power
        u.shieldTime = duration
        break
      case 'snare':
      case 'override':
        this.area(u, id, pos, radius, power, tier)
        break
      case 'field':
        this.zones.push({ id:++this.serial, side:u.side, actor:u.id, ...pos, radius,
          duration, remaining:duration, nextTick:0, tier, power:power / 2 })
        break
      case 'uplink':
        clearOrder(u)
        u.uplink = duration
        u.uplinkTier = tier
        this.record('uplink_start', u, null, { ...info, duration })
        break
    }
    return true
  }

  interrupt(u, reason) {
    if (!u.uplink) return
    u.uplink = 0
    this.record('uplink_interrupted', u, null, { source:'program:uplink',
      item:'uplink:' + u.uplinkTier, id:'uplink', tier:u.uplinkTier, reason })
  }

  area(u, id, pos, radius, power, tier) {
    const type = id === 'override' ? 'override' : 'tech'
    for (const v of this.units) {
      if (!v.alive || v.side === u.side || gap(pos, v) > radius) continue
      this.damage(u, v, power, type, 'program:' + id, tier)
      if (id === 'snare' && v.alive && !isStructure(v)) {
        v.slow = SHOP.snare.durations[tier - 1]
        v.slowPct = SHOP.snare.slow[tier - 1]
      }
      if (this.winner) break
    }
  }

  // Every attack and ability passes the same structural lock and lethal-hit
  // check. A projectile keeps its launcher's identity even after despawn.
  damage(u, v, raw, damage_type, source, tier = 0) {
    if (!v.alive || this.winner || v.side === u.side) return
    if (this.locked(v)) {
      this.signal('blocked', u, v, v)
      return
    }
    const armor = damage_type === 'override' ? 0 : damage_type === 'tech' ? v.firewall : v.plating
    const mitigated = raw * 100 / (100 + armor)
    const absorbed = Math.min(v.shield, mitigated)
    const dealt = Math.min(v.hp, mitigated - absorbed)
    v.shield -= absorbed
    v.hp -= dealt
    v.hitTime = this.t
    const item = tier ? source.slice(8) + ':' + tier : null
    const hit = this.record('damage', u, v, { amount:round(dealt), absorbed:round(absorbed),
      source, damage_type, item, tier, attacker:u.kind, victim:v.kind })
    if (v.kind === 'hero') {
      v.history.push(hit)
      if (absorbed && !v.shield) this.endShield(v)
      if (v.uplinkTier === 1 && dealt > 0) this.interrupt(v, 'Schaden')
    }
    if (v.hp > 0) return
    v.alive = false
    v.deathTime = this.t
    clearOrder(v)
    const killer = this.get(u.side)
    if (isStructure(v)) {
      this.record('structure_destroyed', u, v, { source, damage_type, item })
      if (v.kind === 'node') this.award(killer, 420, source, v)
      else {
        this.winner = u.side
        this.record('match_end', killer, v)
      }
    } else {
      if (v.kind === 'hero') {
        this.interrupt(v, 'Operative ausgefallen')
        v.respawn = this.mode === 'practice' ? 4 : Math.min(34, 10 + Math.floor(this.t / 60) * 2)
        v.recap = v.history
        v.history = []
        this.award(killer, 300, source, v)
      } else if (u.kind === 'hero') {
        this.award(killer, v.kind === 'guard' ? 44 : 36, source, v)
      }
      this.record('death', u, v, { source, damage_type, item })
    }
  }

  endShield(h) {
    h.shield = h.shieldTime = 0
    this.signal('shield_end', h)
  }

  returnHome(h) {
    clearOrder(h)
    h.x = -43 * toward(h.side)
    h.z = 0
    const enemy = this.opponent(h)
    if (enemy.alive && gap(h,enemy) < h.radius) h.z = enemy.z > 0 ? -1.2 : 1.2
    h.angle = h.side === 'player' ? 0 : Math.PI
  }

  beginTick(u) {
    u.moving = false
    u.attackCd = down(u.attackCd)
    if (u.slow && !(u.slow = down(u.slow))) u.slowPct = 0
    if (u.kind !== 'hero') return
    for (const p of PROGRAMS) u.cd[p.id] = down(u.cd[p.id])
    if (!u.alive) {
      u.respawn = down(u.respawn)
      if (!u.respawn) {
        this.returnHome(u)
        u.hp = u.maxHp
        u.bp = u.maxBp
        u.slow = u.slowPct = 0
        u.alive = true
        this.record('respawn', u)
      }
      return
    }
    if (u.uplink && !(u.uplink = down(u.uplink))) {
      this.returnHome(u)
      this.record('uplink_arrived', u, null, { id:'uplink', tier:u.uplinkTier,
        item:'uplink:' + u.uplinkTier, source:'program:uplink' })
    }
    if (u.shield && !(u.shieldTime = down(u.shieldTime))) this.endShield(u)
    const boost = this.inBase(u) ? 0.18 : 0
    u.hp = Math.min(u.maxHp, u.hp + DT * (u.hpRegen + boost * u.maxHp))
    u.bp = Math.min(u.maxBp, u.bp + DT * (u.bpRegen + boost * u.maxBp))
  }

  shoot(u, v) {
    u.angle = facing(u, v)
    if (u.attackCd > 0) return
    u.attackCd = 1 / u.rate
    u.attackTime = this.t
    this.signal('attack', u, v)
    this.projectiles.push({ id:++this.serial, kind:'basic', actor:u.id, side:u.side, x:u.x, z:u.z,
      angle:u.angle, target:v.id, speed:u.kind === 'node' ? 13 : 17,
      power:u.power * (isStructure(v) ? u.siege ?? 1 : 1), tier:0,
      origin:{ id:u.id, side:u.side, kind:u.kind } })
  }

  advanceShot(p) {
    let v = this.get(p.target)
    const actor = this.get(p.actor) || p.origin
    let step = p.speed * DT
    if (p.kind === 'basic') {
      if (!v?.alive) return false
      if (gap(p, v) <= step) {
        this.damage(actor, v, p.power, 'kinetic', sourceOf(actor))
        return false
      }
      p.angle = facing(p, v)
    } else {
      step = Math.min(step, p.remaining)
      let best = Infinity
      for (const target of this.units) {
        if (!target.alive || target.side === p.side) continue
        const dx = target.x - p.x, dz = target.z - p.z
        const sum = target.radius + p.radius
        if (Math.abs(dx) > step + sum || Math.abs(dz) > step + sum) continue
        const projection = dx * Math.cos(p.angle) + dz * Math.sin(p.angle)
        const offsetSq = dx * dx + dz * dz - projection * projection
        if (offsetSq > sum * sum) continue
        const halfChord = Math.sqrt(sum * sum - offsetSq)
        if (projection + halfChord < 0 || projection - halfChord > step) continue
        const entry = Math.max(0, projection - halfChord)
        if (entry < best) { v = target; best = entry }
      }
      if (v) {
        this.damage(actor, v, p.power, 'tech', 'program:bolt', p.tier)
        return false
      }
      p.remaining -= step
      if (p.remaining <= 0) return false
    }
    p.x += step * Math.cos(p.angle)
    p.z += step * Math.sin(p.angle)
    return true
  }

  // Nearby hostile Drones take priority over an Operative for every Node.
  // Automatic mobile attacks choose the closest vulnerable enemy in reach.
  nearest(u, ring) {
    let best = Infinity, chosen = null
    for (const v of u.kind === 'node' ? this.mobiles : this.units) {
      if (!v.alive || v.side === u.side || Math.abs(u.x - v.x) > ring + v.radius) continue
      const d = gap(u, v)
      if (d > ring || this.locked(v)) continue
      const score = d + (u.kind === 'node' && v.kind === 'hero' ? 20 : 0)
      if (score < best) { best = score; chosen = v }
    }
    return chosen
  }

  pursue(u, v) {
    const d = distance(u, v)
    if (d <= u.range + v.radius) this.shoot(u, v)
    else {
      // End at the attack perimeter, not the center of the solid target.
      const k = (u.range * 0.97 + v.radius) / d
      walk(this.structures, u, { x:v.x + (u.x - v.x) * k, z:v.z + (u.z - v.z) * k }, this.t)
    }
  }

  advanceUnit(u) {
    if (!u.alive || u.kind === 'core' || u.uplink) return
    if (u.kind === 'node') {
      const v = this.nearest(u, u.range)
      u.target = v?.id ?? null
      if (v) this.shoot(u, v)
    } else if (u.kind === 'hero') {
      let v = this.get(u.target)
      if (u.attackMove && (!v?.alive || gap(u, v) > u.range)) v = this.nearest(u, u.range)
      u.target = v?.alive ? v.id : null
      if (u.target) this.pursue(u, v)
      else if (u.goal && walk(this.structures, u, u.goal, this.t, this.opponent(u))) u.goal = null
    } else {
      let v = this.get(u.target)
      if (!v?.alive || gap(u, v) > u.range) v = this.nearest(u, 5.8)
      u.target = v?.id ?? null
      if (v) this.pursue(u, v)
      else walk(this.structures, u, { x:46 * toward(u.side), z:u.laneZ }, this.t)
    }
  }

  addDrone(side, kind, x, z, wave) {
    const pos = destination(this.structures, { x:-43 * toward(side), z, radius:0.46 }, x, z)
    const v = drone(++this.serial, side, kind, pos, wave)
    this.drones.push(v)
    return v
  }

  sendWave() {
    this.wave++
    this.nextWave = 18
    for (const side of ['player', 'bot']) {
      const dir = toward(side)
      const rows = [
        ['guard', -40, -1.15], ['guard', -40, 1.15],
        ['dart', -41.7, -1.15], ['dart', -41.7, 1.15],
      ]
      if (this.wave >= 14) rows.push(['guard', -40, 0])
      if (this.wave >= 27) rows.push(['dart', -41.7, 0])
      const breach = this.structures.filter(s => !s.alive && s.side !== side).length
      if (breach >= 1) rows.push(['guard', -39, -0.5], ['guard', -39, 0.5])
      if (breach >= 2) rows.push(['dart', -41.7, 2.2])
      if (breach >= 3) rows.push(['dart', -41.7, -2.2])
      for (const [kind, x, z] of rows) this.addDrone(side, kind, dir * x, dir * z, this.wave - 1)
    }
    this.reindex()
  }

  spawn(side = 'bot', kind = 'guard', x, z) {
    if (this.mode !== 'practice' || this.winner) return false
    if (!['player','bot'].includes(side) || !['guard','dart'].includes(kind)) return false
    const here = this.player
    const dir = here.x > 45 ? -1 : 1
    // At the spawn point, keep new targets out of the friendly Node's range.
    if (this.inBase() && x == null && z == null) {
      x = Math.min(-42.5, here.x + 0.9 * ((this.drones.length + 1) % 3 - 1))
      z = here.z + (here.z > 0 ? -3.4 : 3.4)
    }
    this.addDrone(side, kind, x ?? here.x + dir * (3 + this.drones.length % 2),
      z ?? here.z + ((this.drones.length + 1) % 3 - 1) * 1.2, 0)
    this.reindex()
    return true
  }

  reset() {
    if (this.mode !== 'practice' || this.winner) return false
    const u = this.player
    this.stop()
    initBuild(u)
    if (!u.alive) {
      u.alive = true
      u.respawn = 0
      this.returnHome(u)
      this.record('respawn', u)
    }
    u.history = []
    u.recap = []
    u.attackCd = 0
    return true
  }

  clear() {
    if (this.mode !== 'practice' || this.winner) return false
    this.drones = []
    this.projectiles = []
    this.zones = []
    this.reindex()
    return true
  }

  step() {
    if (this.winner) return
    this.t = ++this.tick * DT
    if (this.mode === 'match') {
      this.nextWave = down(this.nextWave)
      if (this.nextWave === 0) this.sendWave()
      if (this.tick % 300 === 0) for (const u of this.heroes) this.award(u, 40, 'passive')
    }
    for (const u of this.units) this.beginTick(u)
    if (this.rival && this.tick % 41 === 1) this.rival.think(this.bot, observe(this), {
      move:(x,z) => this.move(x,z,false,this.bot),
      attack:id => this.attack(id,this.bot),
      stop:() => this.stop(this.bot),
      buy:id => this.buy(id,this.bot),
      cast:(id,x,z) => this.cast(id,x,z,this.bot),
    })
    if (this.winner) return
    // Exchange orders before any shot resolves. This lets two lethal basic
    // attacks cross even when one has a shorter flight time.
    for (const u of this.units) this.advanceUnit(u)
    separate(this.mobiles, this.structures)
    this.projectiles = this.projectiles.filter(p => !this.winner && this.advanceShot(p))
    if (this.winner) return
    this.zones = this.zones.filter(zone => {
      if (this.winner) return false
      if (!zone.nextTick) {
        this.area(this.get(zone.actor), 'field', zone, zone.radius, zone.power, zone.tier)
        zone.nextTick = 0.5
      }
      zone.nextTick = down(zone.nextTick)
      zone.remaining = down(zone.remaining)
      return zone.remaining > 0
    })
    if (this.drones.some(v => !v.alive)) {
      this.drones = this.drones.filter(v => v.alive)
      this.reindex()
    }
  }
}
