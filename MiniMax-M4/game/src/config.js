// NAHT — map layout and balance constants. Pure data: imported by the simulation, the renderer and the tests.

export const TEAM_PLAYER = 0;
export const TEAM_BOT = 1;
export const SIDE_KEYS = ['player', 'bot'];
export const SECTOR_NAMES = ['Kobalt', 'Kupfer'];

// The lane runs along X. Sector Kobalt (the player) owns negative X, sector Kupfer (the bot) positive X.
// The map is point symmetric: Kobalt structures sit at z = -nodeZ, Kupfer structures at z = +nodeZ.
export const MAP = {
  halfLength: 98,          // playable |x|
  laneHalfWidth: 10.4,     // playable |z| for unit centres
  laneHalfWidthVisual: 11.5,
  coreX: 86,
  innerX: 64,
  middleX: 44,
  outerX: 24,
  nodeZ: 4.6,
  baseInnerX: 72,          // a side's base is |x| >= baseInnerX on its own half
  spawnX: 77,
  spawnZ: 0,
  droneSpawnX: 70,
  droneLaneHalfWidth: 8.5
};

export const STRUCT_SLOTS = ['outer', 'middle', 'inner'];

// Damage types
export const KINETIC = 'kinetic';
export const TECH = 'tech';
export const OVERRIDE = 'override';

export const BAL = {
  operative: {
    integrity: 620,
    integrityRegen: 1.5,     // per second, outside the base
    bandwidth: 100,
    bandwidthRegen: 2.6,     // per second, outside the base
    weaponPower: 44,         // kinetic damage of a basic attack
    compute: 1.0,            // multiplier for Program damage, shields and heals
    plating: 0,              // reduces kinetic damage
    firewall: 0,             // reduces tech damage
    fireRate: 0.9,           // basic attacks per second
    range: 7.5,              // metres, centre to target edge
    moveSpeed: 6.4,          // m/s
    radius: 0.5,
    projectileSpeed: 34,
    attackWindup: 0.22,     // seconds the Operative stays planted after a shot; the rest of the attack period it may move
    respawnBase: 8,          // seconds
    respawnPerMinute: 1.5,   // extra seconds per minute of match time
    respawnMax: 36,
    recapWindow: 14          // seconds of damage history shown in the death recap
  },
  baseRegen: { integrityPct: 0.06, bandwidthPct: 0.09 }, // fraction of the maximum per second inside the own base
  mitigationK: 100,         // damage * K / (K + resistance)
  rewards: {
    drone: { wasp: 20, gunner: 28, breaker: 55 },
    operativeKill: 320,
    node: 350,
    passivePerSecond: 2.6,
    passiveInterval: 10      // passive income is granted in one award every 10 s per side
  },
  drones: {
    droneVsDrone: 0.5,        // Drones grind each other down; the Operative tips the clash
    droneVsOperative: 0.35,   // a full wave hurts, but does not delete an Operative in seconds
    wasp:    { name: 'Wespe',   hp: 90,  damage: 9,  period: 0.7, range: 2.6, speed: 6.2, radius: 0.42, structureMult: 0.3, reward: 20, projectileSpeed: 0,  aggro: 10 },
    gunner:  { name: 'Schütze', hp: 150, damage: 16, period: 1.1, range: 6.5, speed: 4.4, radius: 0.55, structureMult: 0.45, reward: 28, projectileSpeed: 26, aggro: 12 },
    breaker: { name: 'Brecher', hp: 420, damage: 38, period: 1.6, range: 3.2, speed: 3.2, radius: 1.1,  structureMult: 1.6, reward: 55, projectileSpeed: 0,  aggro: 8.0 }
  },
  structures: {
    node: { outer: { hp: 2100 }, middle: { hp: 2600 }, inner: { hp: 2900 } },
    core: { hp: 3400 },
    operativeMult: 1.5,       // an Operative hits structures harder than Drones do: sieges are decided by the Operative
    vsDrone: 0.3,            // structures deal this fraction of their damage to Drones
    nodeRadius: 1.7,
    coreRadius: 3.2,
    nodeAttack: { damage: 44, period: 1.0, range: 8.5, projectileSpeed: 30, type: TECH },
    coreAttack: { damage: 34, period: 1.05, range: 10.0, projectileSpeed: 30, type: TECH }
  },
  waves: {
    firstAt: 6,
    interval: 38,
    escalationDamagePerMinute: 0.03,  // drone damage grows by this fraction per minute
    escalationHpPerMinute: 0.05,      // drone integrity grows, so structures lose their grip on waves over time
    reinforcementEvery: 3,        // every n-th wave is a reinforcement wave with Brecher
    maxPerSide: 14,               // a wave is trimmed when a side already fields this many Drones
    structurePressurePerMinute: 0.2 // Drone damage against structures grows by this fraction per minute
  },
  practice: {
    dummyIntegrity: 4000,
    dummyRegen: 120
  }
};

export function mitigation(resistance) {
  return BAL.mitigationK / (BAL.mitigationK + Math.max(0, resistance));
}
