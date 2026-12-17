/**
 * Core domain types for SEKTOR NULL.
 * Strictly separates PublicFieldView (observable by Bot AI) from PrivatePlayerState.
 */

import type { ProgramItemConfig } from '../config/shop';

export type Side = 'player' | 'bot';
export type GameMode = 'match' | 'practice';
export type DamageType = 'kinetic' | 'tech' | 'override';
export type DroneKind = 'assault' | 'ranged' | 'siege';
export type NodeTier = 'outer' | 'middle' | 'inner';
export type ProgramId = ProgramItemConfig['id'];

export type ActorId =
  | 'player'
  | 'bot'
  | `drone:${string}`
  | `node:${Side}:${NodeTier}`
  | `core:${Side}`;

export type DamageSource =
  | 'basic_attack'
  | `program:${ProgramId}`
  | 'drone'
  | 'defense_node'
  | 'core'
  | 'passive';

export type OperativeAnimState =
  | 'idle'
  | 'run'
  | 'attack'
  | 'cast'
  | 'dash'
  | 'hit'
  | 'death'
  | 'respawn'
  | 'uplink';

export interface Vec2 {
  x: number;
  z: number;
}

export interface OperativeStats {
  maxIntegrity: number;
  integrityRegen: number;
  maxBandwidth: number;
  bandwidthRegen: number;
  weaponPower: number;
  compute: number;
  plating: number;
  firewall: number;
  fireRate: number;
  attackRange: number;
  mobility: number;
  overrideBonusFlat: number;
  overrideConvertPct: number;
}

export interface ShieldState {
  amount: number;
  maxAmount: number;
  remaining: number;
  retaliationDamage: number;
  retaliationRadius: number;
  sourceProgramId: ProgramId;
  sourceTier: number;
}

export interface DamageRecord {
  t: number;
  attacker: ActorId;
  attackerLabel: string;
  source: DamageSource;
  sourceLabel: string;
  programId: ProgramId | null;
  programTier: number | null;
  damageType: DamageType;
  rawAmount: number;
  amount: number;
}

export interface DeathRecapData {
  diedAt: number;
  totalDamage: number;
  windowSeconds: number;
  records: DamageRecord[];
  byAttacker: Array<{
    attacker: ActorId;
    attackerLabel: string;
    total: number;
    pct: number;
    byType: Record<DamageType, number>;
  }>;
}

export interface UplinkChannelState {
  tier: 1 | 2 | 3;
  elapsed: number;
  duration: number;
  interruptMode: 'any' | 'operative_or_node' | 'none';
  arrivalRestorePct: number;
}

export interface DashState {
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  elapsed: number;
  duration: number;
  tier: 1 | 2 | 3;
  arrivalDamage: number;
  arrivalRadius: number;
  speedBuff: number;
  speedBuffDuration: number;
}

export interface OperativeState {
  id: Side;
  side: Side;
  x: number;
  z: number;
  facing: number; // radians, 0 = +X, PI = -X
  alive: boolean;
  respawnTimer: number;
  respawnTotal: number;
  integrity: number;
  bandwidth: number;
  credits: number;
  stats: OperativeStats;
  /** Owned tiers (0 = not owned, 1..3 = tier) */
  augments: Record<string, number>;
  programs: Record<ProgramId, number>;
  cooldowns: Record<ProgramId, number>;
  attackCooldown: number;
  moveTarget: Vec2 | null;
  attackTargetId: ActorId | null;
  /** Active status effects */
  shield: ShieldState | null;
  rootTimer: number;
  stunTimer: number;
  slowTimer: number;
  slowPct: number;
  speedBuffTimer: number;
  speedBuffAmount: number;
  uplink: UplinkChannelState | null;
  dash: DashState | null;
  /** Visual animation state */
  animState: OperativeAnimState;
  animTimer: number;
  hitFlashTimer: number;
  /** Combat stats */
  kills: number;
  deaths: number;
  droneLastHits: number;
  totalCreditsEarned: number;
  /** Recent incoming damage for Death Recap */
  recentDamage: DamageRecord[];
  lastDeathRecap: DeathRecapData | null;
}

export interface DroneState {
  id: string;
  actorId: `drone:${string}`;
  side: Side;
  kind: DroneKind;
  x: number;
  z: number;
  facing: number;
  radius: number;
  alive: boolean;
  integrity: number;
  maxIntegrity: number;
  plating: number;
  firewall: number;
  damage: number;
  range: number;
  fireRate: number;
  speed: number;
  structureMultiplier: number;
  isRanged: boolean;
  attackCooldown: number;
  targetId: ActorId | null;
  rootTimer: number;
  stunTimer: number;
  slowTimer: number;
  slowPct: number;
  hitFlashTimer: number;
  isPracticeDummy?: boolean;
}

export interface StructureState {
  actorId: `node:${Side}:${NodeTier}` | `core:${Side}`;
  side: Side;
  kind: 'node' | 'core';
  tier: NodeTier | 'core';
  label: string;
  x: number;
  z: number;
  radius: number;
  alive: boolean;
  vulnerable: boolean;
  integrity: number;
  maxIntegrity: number;
  plating: number;
  firewall: number;
  attackDamage: number;
  attackRange: number;
  fireRate: number;
  attackCooldown: number;
  targetId: ActorId | null;
  /** Consecutive hits against the same Operative target */
  operativeHeatTarget: Side | null;
  operativeHeatStacks: number;
  lastDamagedAt: number;
  hitFlashTimer: number;
  invulnFlashTimer: number;
}

export interface ProjectileState {
  id: string;
  owner: ActorId;
  ownerSide: Side;
  source: DamageSource;
  programId: ProgramId | null;
  programTier: number | null;
  kind: 'basic' | 'drone_bolt' | 'node_bolt' | 'pulse_lance';
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  radius: number;
  targetId: ActorId | null; // homing for basic/drone/node; null for skillshot pulse_lance
  maxRange: number;
  traveled: number;
  damage: number;
  damageType: DamageType;
  overrideBonus: number;
  overrideConvertPct: number;
  pierceDrones: boolean;
  hitActors: Set<ActorId>;
  structureMultiplier: number;
  alive: boolean;
}

export interface ZoneState {
  id: string;
  owner: Side;
  programId: 'cortex_zone';
  tier: 1 | 2 | 3;
  x: number;
  z: number;
  radius: number;
  remaining: number;
  duration: number;
  tickInterval: number;
  tickAccum: number;
  damagePerTick: number;
  overrideDamagePerTick: number;
  overrideBonusFlat: number;
  overrideConvertPct: number;
  slowPct: number;
}

export interface VisualEffectEvent {
  id: number;
  t: number;
  kind:
    | 'hit_kinetic'
    | 'hit_tech'
    | 'hit_override'
    | 'hit_invulnerable'
    | 'dash_afterimage'
    | 'dash_slam'
    | 'stasis_burst'
    | 'aegis_pulse'
    | 'uplink_arrive'
    | 'drone_explode'
    | 'node_explode'
    | 'core_explode'
    | 'floating_number'
    | 'floating_text';
  x: number;
  y: number;
  z: number;
  side?: Side;
  tier?: number;
  radius?: number;
  damageType?: DamageType;
  amount?: number;
  text?: string;
}

export interface SoundCueEvent {
  kind:
    | 'basic_attack'
    | 'hit_kinetic'
    | 'hit_tech'
    | 'hit_override'
    | 'hit_invulnerable'
    | 'prog_pulse_lance'
    | 'prog_phase_dash'
    | 'prog_aegis_shell'
    | 'prog_stasis_lock'
    | 'prog_cortex_zone'
    | 'uplink_start'
    | 'uplink_arrive'
    | 'uplink_interrupt'
    | 'drone_destroy'
    | 'node_destroy'
    | 'core_destroy'
    | 'operative_death'
    | 'operative_respawn'
    | 'shop_buy'
    | 'shop_deny'
    | 'node_warning';
  tier?: number;
  x?: number;
}

export interface AnnouncerCueEvent {
  clip:
    | 'ann_match_start'
    | 'ann_first_wave'
    | 'ann_player_kill'
    | 'ann_player_death'
    | 'ann_player_respawn'
    | 'ann_enemy_node_down'
    | 'ann_allied_node_down'
    | 'ann_enemy_core_vuln'
    | 'ann_allied_core_vuln'
    | 'ann_core_under_attack'
    | 'ann_uplink_complete'
    | 'ann_victory'
    | 'ann_defeat';
  subtitle: string;
}

/** Commands submitted identically by both Human player and Bot AI */
export type AgentCommand =
  | { type: 'move'; x: number; z: number }
  | { type: 'attack'; targetId: ActorId }
  | { type: 'stop' }
  | { type: 'cast_program'; programId: ProgramId; targetX?: number; targetZ?: number }
  | { type: 'buy_item'; itemId: string };

/**
 * Strictly public snapshot passed to Bot AI.
 * Contains ZERO human Credits, ZERO human cooldowns, ZERO human inputs, ZERO camera state.
 */
export interface PublicOperativeView {
  id: Side;
  side: Side;
  x: number;
  z: number;
  alive: boolean;
  integrity: number;
  maxIntegrity: number;
  shieldAmount: number;
  attackRange: number;
  mobility: number;
  isChannelingUplink: boolean;
  isRooted: boolean;
  isStunned: boolean;
}

export interface BotObservation {
  time: number;
  self: OperativeState; // Bot's own full resources, credits, cooldowns, inventory
  enemy: PublicOperativeView; // Public state of human Operative only!
  drones: ReadonlyArray<{
    actorId: ActorId;
    side: Side;
    kind: DroneKind;
    x: number;
    z: number;
    radius: number;
    integrity: number;
    maxIntegrity: number;
    damage: number;
    range: number;
  }>;
  structures: ReadonlyArray<{
    actorId: ActorId;
    side: Side;
    kind: 'node' | 'core';
    tier: NodeTier | 'core';
    x: number;
    z: number;
    radius: number;
    alive: boolean;
    vulnerable: boolean;
    integrity: number;
    maxIntegrity: number;
    attackRange: number;
    targetId: ActorId | null;
  }>;
  projectiles: ReadonlyArray<{
    ownerSide: Side;
    kind: ProjectileState['kind'];
    x: number;
    z: number;
    vx: number;
    vz: number;
  }>;
  zones: ReadonlyArray<{
    owner: Side;
    x: number;
    z: number;
    radius: number;
    remaining: number;
  }>;
  inOwnBase: boolean;
  wasRecentlyDamagedByOperative: boolean;
  lastDamagedAt: number;
}

/** Event log JSON schema — exact SPEC Section 12 shape */
export type LogEventType =
  | 'purchase'
  | 'purchase_denied'
  | 'credit_award'
  | 'program_activated'
  | 'program_denied'
  | 'damage'
  | 'death'
  | 'respawn'
  | 'structure_destroyed'
  | 'uplink_start'
  | 'uplink_interrupted'
  | 'uplink_arrived'
  | 'match_end';

export interface LogEvent {
  t: number;
  type: LogEventType;
  actor: ActorId;
  target: ActorId | null;
  item: string | null;
  source: DamageSource | null;
  damage_type: DamageType | null;
  amount: number | null;
  credits: number | null;
  reason: string | null;
}

export interface MatchEventLog {
  game: string;
  mode: GameMode;
  started_at: string;
  duration_s: number;
  winner: Side | null;
  events: LogEvent[];
}
