import { SHOP } from './catalog.js'
import { distance, gap } from './motion.js'

// Explicitly whitelist visible human state. Never expose the human order,
// loadout, private resources, Program timers, event log or viewport to the AI.
export function observe(sim) {
  const { id, kind, side, x, z, radius, alive, hp, maxHp } = sim.player
  return {
    t:sim.t, enemy:{ id, kind, side, x, z, radius, alive, hp, maxHp },
    structures:sim.structures, drones:sim.drones, projectiles:sim.projectiles, zones:sim.zones,
  }
}

const PLAN = [
  'bolt','hp','uplink','hpRegen','bp','power','speed','bpRegen','firewall',
  'rate','field','bolt','range','blink','hp','power','shield','uplink',
  'snare','rate','plating','hp','range','field','compute','override',
  'plating','bolt','hpRegen','bpRegen','compute','power','shield','range',
  'field','plating','compute','override','firewall','blink','speed','shield',
  'snare','rate','firewall','uplink','blink','snare','override','hpRegen',
  'bp','speed','bpRegen','bp',
]

export class Rival {
  constructor() {
    this.returning = false
    this.next = 0
  }

  think(me, { t, enemy, structures, drones, projectiles, zones }, act) {
    const home = me.x >= 39
    if (!me.alive || home) {
      this.returning = false
      while (this.next < PLAN.length) {
        const id = PLAN[this.next]
        if (SHOP[id].prices[me.tiers[id]] > me.credits) break
        if (!act.buy(id)) break
        this.next++
      }
      if (!me.alive || me.uplink) return
      if (me.hp < me.maxHp * 0.96 || me.bp < me.maxBp * 0.88) {
        if (enemy.alive && gap(me,enemy) <= me.range && t - me.hitTime < 1) act.attack(enemy.id)
        else act.stop()
        return
      }
    }
    if (me.uplink) return
    const target = structures.find(s => s.side === 'player' && s.alive)
    if (!target) return
    const ready = id => me.tiers[id] && me.cd[id] === 0 && me.bp >= SHOP[id].cost
    const cast = (id, pos = me) => act.cast(id, pos.x, pos.z)
    const tower = target.kind === 'node' ? target : null
    const covered = tower && drones.some(d => d.alive && d.side === me.side && gap(tower,d) < tower.range - 0.1)
    const safeX = tower && !covered ? tower.x + tower.range + 1.4 : -49
    const heroDist = enemy.alive ? gap(me,enemy) : Infinity
    const danger = projectiles.some(p => p.target === me.id) || t - me.hitTime < 1
    const foes = drones.filter(d => d.side !== me.side && d.alive && gap(me,d) < 8)
    const low = me.hp < me.maxHp * 0.16
    const next = PLAN[this.next]
    const shopping = next && me.credits >= Math.max(1450, SHOP[next].prices[me.tiers[next]])
    if (low || (shopping && heroDist > 8 && !danger)) this.returning = true
    if (this.returning) {
      if (me.x < 18 && ready('uplink') && !danger && heroDist > 8 && !foes.length) {
        cast('uplink')
        return
      }
      const back = { x:43, z:2 }
      if (danger && ready('shield')) cast('shield')
      else if ((danger || heroDist < 6) && ready('blink')) cast('blink', back)
      act.move(back.x, back.z)
      return
    }

    // One ability per decision. Save some Bandwidth for an escape.
    const lastHit = foes.find(d => gap(me,d) <= me.range && d.hp <= me.power * 0.87)
    const nearest = foes.sort((a,b) => gap(me,a) - gap(me,b))[0]
    const champion = heroDist < 6.5 && enemy.x > safeX - me.range
    const objective = gap(me,target) <= me.range
    const focus = champion ? enemy : nearest || target
    const crowd = foes.filter(d => distance(d, focus) < 2.4).length
    if (danger && ready('shield') && !me.shield) cast('shield')
    else if (champion && ready('override') && heroDist < 6) cast('override', enemy)
    else if (champion && ready('snare')) cast('snare', enemy)
    else if ((crowd >= 2 || champion || objective) && ready('field') && gap(me,focus) < 6.3) cast('field', focus)
    else if (ready('bolt') && gap(me,focus) < 7.8 && (me.bp > 90 || champion || lastHit)) cast('bolt', focus)

    const pool = zones.find(o => o.side !== me.side && distance(o, me) < o.radius)
    if (pool && me.hp < me.maxHp * 0.65) {
      act.move(Math.max(safeX, me.x + 1), pool.z > 0 ? -4 : 4)
      return
    }
    if (me.x < safeX - 0.4) {
      act.move(safeX + 0.3, 1.7)
      return
    }
    if (lastHit) act.attack(lastHit.id)
    else if (champion) act.attack(enemy.id)
    else if (nearest && nearest.x >= safeX - me.range) act.attack(nearest.id)
    else if (!tower || covered) act.attack(target.id)
    else act.move(safeX, 1.7)
  }
}
