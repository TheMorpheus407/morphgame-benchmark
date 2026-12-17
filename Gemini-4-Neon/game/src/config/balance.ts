/**
 * Central gameplay & map balance constants for SEKTOR NULL.
 * All units are in meters (m) and seconds (s).
 */

export const GAME_NAME = 'Sektor Null';

export const MAP = {
  /** Total playable X extent: -72 (Player rear) to +72 (Bot rear) */
  halfLength: 72,
  /** Main lane half-width along Z */
  laneHalfWidth: 9.0,
  /** Base platform half-width along Z (wider area around Cores) */
  baseHalfWidth: 14.0,
  /** X threshold where Player Base begins (x <= -52) and Bot Base begins (x >= +52) */
  baseBoundaryX: 52.0,
  /** Spawn / Fountain pad positions */
  spawnX: { player: -66.5, bot: 66.5 },
  /** Core positions */
  coreX: { player: -58.0, bot: 58.0 },
  /** Defense Node X coordinates (outer -> middle -> inner) */
  nodeX: {
    player: { outer: -14.0, middle: -29.0, inner: -44.0 },
    bot: { outer: 14.0, middle: 29.0, inner: 44.0 },
  },
  /** Collision radii (meters) */
  coreRadius: 3.1,
  nodeRadius: 1.75,
  operativeRadius: 0.65,
  droneRadius: { assault: 0.55, ranged: 0.52, siege: 0.88 },
} as const;

export const OPERATIVE_BASE = {
  maxIntegrity: 680,
  integrityRegen: 3.2,
  maxBandwidth: 320,
  bandwidthRegen: 5.5,
  weaponPower: 52,
  compute: 20,
  plating: 22,
  firewall: 20,
  fireRate: 0.92, // attacks per second
  attackRange: 6.2, // meters
  mobility: 6.2, // meters per second
  projectileSpeed: 28.0,
  /** Rapid base regeneration rates (per second) while inside own base */
  baseIntegrityRegenPct: 0.14, // +14% max Integrity / s
  baseBandwidthRegenPct: 0.18, // +18% max Bandwidth / s
  baseFlatIntegrityRegen: 30,
  baseFlatBandwidthRegen: 25,
} as const;

export const ECONOMY = {
  startingCredits: 450,
  passiveCreditsPerSecond: 6.0,
  passiveLogIntervalSeconds: 10.0,
  killOperativeCredits: 325,
  droneCredits: {
    assault: 35,
    ranged: 42,
    siege: 95,
  },
  nodeCredits: {
    outer: 400,
    middle: 500,
    inner: 600,
  },
} as const;

export const RESPAWN = {
  baseSeconds: 6.0,
  extraPer45s: 1.5,
  maxExtraSeconds: 14.0,
} as const;

export const STRUCTURES = {
  outer: {
    maxIntegrity: 1750,
    plating: 22,
    firewall: 18,
    attackDamage: 125,
    attackRange: 9.5,
    fireRate: 0.88,
    projectileSpeed: 24.0,
  },
  middle: {
    maxIntegrity: 2250,
    plating: 32,
    firewall: 26,
    attackDamage: 148,
    attackRange: 9.5,
    fireRate: 0.92,
    projectileSpeed: 24.0,
  },
  inner: {
    maxIntegrity: 2750,
    plating: 42,
    firewall: 34,
    attackDamage: 172,
    attackRange: 9.5,
    fireRate: 0.96,
    projectileSpeed: 24.0,
  },
  core: {
    maxIntegrity: 4100,
    plating: 38,
    firewall: 32,
    attackDamage: 0, // Core does not shoot; defended by 3 Defense Nodes + respawn pad
    attackRange: 0,
    fireRate: 0,
    outOfCombatRegen: 8.0,
    outOfCombatDelay: 10.0,
  },
  /** Consecutive hits on an Operative escalate Defense Node damage by +22% per stack (max 3 stacks) */
  operativeHeatPerHit: 0.22,
  operativeHeatMaxStacks: 3,
} as const;

export const DRONES = {
  firstWaveTime: 5.0,
  baseWaveInterval: 27.0,
  lateWaveInterval: 21.0,
  lateWaveStartTime: 480.0, // 8 minutes
  /** Time scaling per minute so stalemates always resolve */
  integrityScalePerMin: 0.08,
  damageScalePerMin: 0.07,
  types: {
    assault: {
      maxIntegrity: 340,
      plating: 12,
      firewall: 8,
      damage: 20,
      range: 1.65,
      fireRate: 0.95,
      speed: 4.35,
      structureMultiplier: 1.0,
      isRanged: false,
    },
    ranged: {
      maxIntegrity: 225,
      plating: 6,
      firewall: 10,
      damage: 26,
      range: 6.4,
      fireRate: 0.85,
      speed: 4.35,
      structureMultiplier: 1.0,
      isRanged: true,
      projectileSpeed: 22.0,
    },
    siege: {
      maxIntegrity: 760,
      plating: 26,
      firewall: 20,
      damage: 56,
      range: 7.4,
      fireRate: 0.65,
      speed: 3.9,
      structureMultiplier: 1.65,
      isRanged: true,
      projectileSpeed: 20.0,
    },
  },
} as const;

export const COMBAT = {
  /** Duration in seconds that a damage event stays in the Death Recap history */
  deathRecapWindowSeconds: 18.0,
  /** Armor/Firewall formula constant: 100 / (100 + stat) */
  mitigationConstant: 100.0,
} as const;
