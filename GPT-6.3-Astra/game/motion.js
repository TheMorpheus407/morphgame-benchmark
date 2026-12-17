export const DT = 1 / 60
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const gap = (a, b) => distance(a, b) - b.radius
export const facing = (a, b) => Math.atan2(b.z - a.z, b.x - a.x)
export const toward = side => side === 'player' ? 1 : -1

// Structures retain their solid footprint, even after they become ruins.
// If clicked directly, approach their nearest edge on the caller's side.
export function destination(structures, u, x, z) {
  const pos = { x: clamp(x, -50, 50), z: clamp(z, -7, 7) }
  for (const s of structures) {
    const min = u.radius + s.radius + 0.015
    if (distance(pos, s) >= min) continue
    const a = facing(s, u)
    pos.x = s.x + min * Math.cos(a)
    pos.z = s.z + min * Math.sin(a)
  }
  return pos
}

function constrain(u, structures) {
  u.x = clamp(u.x, -50, 50)
  u.z = clamp(u.z, -7, 7)
  for (const s of structures) {
    const r = u.radius + s.radius
    if (Math.abs(s.x - u.x) > r || Math.abs(s.z - u.z) > r) continue
    const d = distance(u, s)
    if (d >= r) continue
    if (d === 0) u.z = s.z + r
    else {
      u.x += (u.x - s.x) * (r - d) / d
      u.z += (u.z - s.z) * (r - d) / d
    }
  }
}

// Find the first obstruction on the direct segment. Aim just outside its
// visible tangent until we have a clear path, keeping the chosen side.
function steer(structures, u, goal, d) {
  const dx = (goal.x - u.x) / d
  const dz = (goal.z - u.z) / d
  let obstacle, nearest = Infinity, cross = 0
  for (const s of structures) {
    const x = s.x - u.x, z = s.z - u.z
    const ahead = x * dx + z * dz
    if (ahead <= 0 || ahead >= nearest) continue
    const side = z * dx - x * dz
    const r = u.radius + s.radius + 0.003
    if (side * side + Math.max(0, ahead - d) ** 2 >= r * r) continue
    nearest = ahead
    obstacle = s
    cross = side
  }
  if (!obstacle) {
    u.avoiding = null
    return Math.atan2(dz, dx)
  }
  if (u.avoiding !== obstacle.id) {
    u.avoiding = obstacle.id
    u.turn = Math.abs(cross) < 0.001 ? (u.z > 0 ? 1 : -1) * Math.sign(dx || 1) : -Math.sign(cross)
  }
  const r = u.radius + obstacle.radius + 0.025
  const offset = Math.asin(Math.min(1, r / distance(u, obstacle)))
  return facing(u, obstacle) + u.turn * offset
}

export function walk(structures, u, goal, t, blocker) {
  let obstacles = structures
  if (blocker?.alive && distance(u, blocker) < 2) {
    obstacles = [blocker, ...structures]
    if (distance(goal, blocker) < u.radius + blocker.radius) {
      goal = destination(obstacles, u, goal.x, goal.z)
    }
  }
  const d = distance(u, goal)
  if (d < 0.015) return true
  const dir = steer(obstacles, u, goal, d)
  const step = Math.min(d, u.speed * (1 - u.slowPct / 100) * DT)
  u.x += Math.cos(dir) * step
  u.z += Math.sin(dir) * step
  if (t - u.castTime > 0.18 && t - u.attackTime > 0.12) u.angle = dir
  u.moving = true
  constrain(u, structures)
  return d <= step
}

// Drones give way to Operatives. A stationary Operative cannot be displaced
// by an advancing wave or moved out of a channel.
export function separate(mobiles, structures) {
  for (let i = 0; i < mobiles.length; i++) {
    const a = mobiles[i]
    if (!a.alive) continue
    for (let j = i + 1; j < mobiles.length; j++) {
      const b = mobiles[j]
      if (!b.alive) continue
      const min = a.radius + b.radius
      let dx = a.x - b.x, dz = a.z - b.z
      if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue
      const d = Math.hypot(dx,dz)
      if (d >= min) continue
      let share = 0.5
      if (a.kind === 'hero' && b.kind === 'hero') {
        if (!a.moving && !b.moving) continue
        if (!a.moving) share = 0
        if (!b.moving) share = 1
      } else if (a.kind === 'hero') share = 0
      else if (b.kind === 'hero') share = 1
      const shift = (min - d) / (d || 1)
      dx *= shift
      dz = d ? dz * shift : min
      a.x += dx * share
      a.z += dz * share
      b.x -= dx * (1 - share)
      b.z -= dz * (1 - share)
      constrain(a, structures)
      constrain(b, structures)
    }
  }
}
