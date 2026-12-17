/**
 * Authoritative single-lane cyberpunk MOBA simulation for SEKTOR NULL.
 * Both human player and Bot AI submit identical AgentCommands through submitCommand().
 */

import {
  COMBAT,
  DRONES,
  ECONOMY,
  MAP,
  OPERATIVE_BASE,
  RESPAWN,
  STRUCTURES,
} from '../config/balance';
import { PROGRAM_BY_ID, SHOP_BY_ID } from '../config/shop';
import {
  buildDeathRecap,
  computeOperativeStats,
  formatActorLabel,
  formatSourceLabel,
  mitigateDamage,
} from './combat';
import { EventLogger } from './eventLog';
import type {
  ActorId,
  AgentCommand,
  AnnouncerCueEvent,
  BotObservation,
  DamageRecord,
  DamageSource,
  DamageType,
  DroneKind,
  DroneState,
  GameMode,
  NodeTier,
  OperativeState,
  ProgramId,
  ProjectileState,
  Side,
  SoundCueEvent,
  StructureState,
  VisualEffectEvent,
  ZoneState,
} from './types';

export interface PracticeDamageFeedEntry {
  id: number;
  t: number;
  targetLabel: string;
  sourceLabel: string;
  damageType: DamageType;
  rawAmount: number;
  finalAmount: number;
}

const NODE_ORDER: NodeTier[] = ['outer', 'middle', 'inner'];

export class GameSimulation {
  public readonly mode: GameMode;
  public readonly logger: EventLogger;

  public time = 0;
  public paused = false;
  public ended = false;
  public winner: Side | null = null;

  public operatives: Record<Side, OperativeState>;
  public structures: StructureState[] = [];
  public drones: DroneState[] = [];
  public projectiles: ProjectileState[] = [];
  public zones: ZoneState[] = [];

  /** Per-frame transient queues consumed by renderer and audio engine */
  public vfxQueue: VisualEffectEvent[] = [];
  public sfxQueue: SoundCueEvent[] = [];
  public announcerQueue: AnnouncerCueEvent[] = [];

  /** Practice mode state */
  public practiceBotEnabled = false;
  public practiceDamageFeed: PracticeDamageFeedEntry[] = [];

  private nextEntityId = 1;
  private nextVfxId = 1;
  private nextFeedId = 1;
  private waveCount = 0;
  private nextWaveTime: number = DRONES.firstWaveTime;
  private passiveAcc: Record<Side, number> = { player: 0, bot: 0 };
  private passiveLogTimer = 0;
  private lastDamagedByOperativeAt: Record<Side, number> = { player: -999, bot: -999 };
  private lastDamagedAt: Record<Side, number> = { player: -999, bot: -999 };
  private lastCoreAttackAnnounceAt = -999;
  private matchStartAnnounced = false;

  constructor(mode: GameMode) {
    this.mode = mode;
    this.logger = new EventLogger(mode);

    this.operatives = {
      player: this.createOperative('player'),
      bot: this.createOperative('bot'),
    };
    if (mode === 'practice') {
      // Bot starts parked in its base and dormant unless enabled in practice toolbar
      this.operatives.player.credits = 99999;
      this.operatives.bot.credits = 99999;
      this.nextWaveTime = 1e9; // Manual wave spawning in practice
    } else {
      // Log initial starting Credits so the event log alone reconstructs every side's Credits
      this.logger.record({
        t: 0,
        type: 'credit_award',
        actor: 'player',
        source: 'passive',
        credits: ECONOMY.startingCredits,
      });
      this.logger.record({
        t: 0,
        type: 'credit_award',
        actor: 'bot',
        source: 'passive',
        credits: ECONOMY.startingCredits,
      });
    }

    this.initStructures();

    if (mode === 'practice') {
      // Spawn a convenient armored target dummy right in front of the lane center
      this.spawnPracticeDummy();
    }
  }

  private createOperative(side: Side): OperativeState {
    const augments: Record<string, number> = {};
    const programs: Record<ProgramId, number> = {
      pulse_lance: 0,
      phase_dash: 0,
      aegis_shell: 0,
      stasis_lock: 0,
      cortex_zone: 0,
      uplink: 0,
    };
    const cooldowns: Record<ProgramId, number> = {
      pulse_lance: 0,
      phase_dash: 0,
      aegis_shell: 0,
      stasis_lock: 0,
      cortex_zone: 0,
      uplink: 0,
    };
    const stats = computeOperativeStats(augments, 0, 0);
    return {
      id: side,
      side,
      x: MAP.spawnX[side],
      z: 0,
      facing: side === 'player' ? 0 : Math.PI,
      alive: true,
      respawnTimer: 0,
      respawnTotal: 0,
      integrity: stats.maxIntegrity,
      bandwidth: stats.maxBandwidth,
      credits: ECONOMY.startingCredits,
      stats,
      augments,
      programs,
      cooldowns,
      attackCooldown: 0,
      moveTarget: null,
      attackTargetId: null,
      shield: null,
      rootTimer: 0,
      stunTimer: 0,
      slowTimer: 0,
      slowPct: 0,
      speedBuffTimer: 0,
      speedBuffAmount: 0,
      uplink: null,
      dash: null,
      animState: 'idle',
      animTimer: 0,
      hitFlashTimer: 0,
      kills: 0,
      deaths: 0,
      droneLastHits: 0,
      totalCreditsEarned: ECONOMY.startingCredits,
      recentDamage: [],
      lastDeathRecap: null,
    };
  }

  private initStructures(): void {
    this.structures = [];
    for (const side of ['player', 'bot'] as Side[]) {
      const tierLabels: Record<NodeTier, string> = {
        outer: 'Außen',
        middle: 'Mitte',
        inner: 'Innen',
      };
      for (const tier of NODE_ORDER) {
        const cfg = STRUCTURES[tier];
        this.structures.push({
          actorId: `node:${side}:${tier}`,
          side,
          kind: 'node',
          tier,
          label: `Defense Node (${tierLabels[tier]})`,
          x: MAP.nodeX[side][tier],
          z: 0,
          radius: MAP.nodeRadius,
          alive: true,
          vulnerable: tier === 'outer', // Strictly outer first!
          integrity: cfg.maxIntegrity,
          maxIntegrity: cfg.maxIntegrity,
          plating: cfg.plating,
          firewall: cfg.firewall,
          attackDamage: cfg.attackDamage,
          attackRange: cfg.attackRange,
          fireRate: cfg.fireRate,
          attackCooldown: 0,
          targetId: null,
          operativeHeatTarget: null,
          operativeHeatStacks: 0,
          lastDamagedAt: -999,
          hitFlashTimer: 0,
          invulnFlashTimer: 0,
        });
      }
      const ccfg = STRUCTURES.core;
      this.structures.push({
        actorId: `core:${side}`,
        side,
        kind: 'core',
        tier: 'core',
        label: 'Core',
        x: MAP.coreX[side],
        z: 0,
        radius: MAP.coreRadius,
        alive: true,
        vulnerable: false, // Strictly after all 3 Defense Nodes fall!
        integrity: ccfg.maxIntegrity,
        maxIntegrity: ccfg.maxIntegrity,
        plating: ccfg.plating,
        firewall: ccfg.firewall,
        attackDamage: 0,
        attackRange: 0,
        fireRate: 0,
        attackCooldown: 0,
        targetId: null,
        operativeHeatTarget: null,
        operativeHeatStacks: 0,
        lastDamagedAt: -999,
        hitFlashTimer: 0,
        invulnFlashTimer: 0,
      });
    }
  }

  public isInOwnBase(op: OperativeState): boolean {
    if (op.side === 'player') return op.x <= -MAP.baseBoundaryX;
    return op.x >= MAP.baseBoundaryX;
  }

  public canBuyNow(side: Side): { ok: boolean; reason: string | null } {
    if (this.mode === 'practice' && side === 'player') {
      return { ok: true, reason: null };
    }
    const op = this.operatives[side];
    if (!op.alive || this.isInOwnBase(op)) {
      return { ok: true, reason: null };
    }
    return { ok: false, reason: 'Nur in der Basis oder nach Tod kaufbar' };
  }

  public getItemPurchaseState(
    side: Side,
    itemId: string
  ): {
    ownedTier: number;
    nextTier: number | null;
    price: number | null;
    canBuy: boolean;
    reason: string | null;
  } {
    const cfg = SHOP_BY_ID[itemId];
    if (!cfg) {
      return { ownedTier: 0, nextTier: null, price: null, canBuy: false, reason: 'Unbekanntes Objekt' };
    }
    const op = this.operatives[side];
    const ownedTier = cfg.category === 'augment' ? op.augments[itemId] || 0 : op.programs[cfg.id] || 0;
    if (ownedTier >= 3) {
      return {
        ownedTier: 3,
        nextTier: null,
        price: null,
        canBuy: false,
        reason: 'Maximale Stufe erreicht',
      };
    }
    const nextTier = (ownedTier + 1) as 1 | 2 | 3;
    const price = cfg.tiers[nextTier - 1].price;
    const locCheck = this.canBuyNow(side);
    if (!locCheck.ok) {
      return { ownedTier, nextTier, price, canBuy: false, reason: locCheck.reason };
    }
    if (op.credits < price) {
      return { ownedTier, nextTier, price, canBuy: false, reason: 'Zu wenig Credits' };
    }
    return { ownedTier, nextTier, price, canBuy: true, reason: null };
  }

  /**
   * Identical validated command submission entry point for BOTH Human player and Bot AI.
   */
  public submitCommand(side: Side, cmd: AgentCommand): boolean {
    if (this.ended || this.paused) return false;
    const op = this.operatives[side];

    if (cmd.type === 'buy_item') {
      return this.handleBuyItem(side, cmd.itemId);
    }

    if (!op.alive) {
      if (cmd.type === 'cast_program') {
        this.logger.record({
          t: this.time,
          type: 'program_denied',
          actor: side,
          item: `${cmd.programId}:t${op.programs[cmd.programId] || 0}`,
          source: `program:${cmd.programId}`,
          reason: 'Operative ist ausgeschaltet',
        });
      }
      return false;
    }

    if (cmd.type === 'stop') {
      op.moveTarget = null;
      op.attackTargetId = null;
      if (op.uplink) this.interruptUplink(op, 'Durch Bewegung abgebrochen');
      return true;
    }

    if (cmd.type === 'move') {
      if (op.dash) return false;
      const clamped = this.clampToArena(cmd.x, cmd.z);
      op.moveTarget = clamped;
      op.attackTargetId = null;
      if (op.uplink) this.interruptUplink(op, 'Durch Bewegung abgebrochen');
      return true;
    }

    if (cmd.type === 'attack') {
      if (op.dash) return false;
      const target = this.resolveTarget(cmd.targetId);
      if (!target || !target.alive || target.side === side) return false;
      op.attackTargetId = cmd.targetId;
      op.moveTarget = null;
      if (op.uplink) this.interruptUplink(op, 'Durch Angriff abgebrochen');
      return true;
    }

    if (cmd.type === 'cast_program') {
      return this.handleCastProgram(side, cmd.programId, cmd.targetX, cmd.targetZ);
    }

    return false;
  }

  private handleBuyItem(side: Side, itemId: string): boolean {
    const cfg = SHOP_BY_ID[itemId];
    const op = this.operatives[side];
    const check = this.getItemPurchaseState(side, itemId);
    const tierTag = check.nextTier ? `${itemId}:t${check.nextTier}` : `${itemId}:t${check.ownedTier}`;

    if (!cfg || !check.canBuy || !check.nextTier || check.price === null) {
      this.logger.record({
        t: this.time,
        type: 'purchase_denied',
        actor: side,
        item: tierTag,
        credits: check.price,
        reason: check.reason || 'Kauf nicht möglich',
      });
      if (side === 'player') {
        this.sfxQueue.push({ kind: 'shop_deny', x: op.x });
      }
      return false;
    }

    const prevMaxInt = op.stats.maxIntegrity;
    const prevMaxBw = op.stats.maxBandwidth;

    if (this.mode === 'match' || side === 'bot') {
      op.credits -= check.price;
    }

    if (cfg.category === 'augment') {
      op.augments[itemId] = check.nextTier;
      this.recomputeStats(op);
      const addInt = Math.max(0, op.stats.maxIntegrity - prevMaxInt);
      const addBw = Math.max(0, op.stats.maxBandwidth - prevMaxBw);
      if (op.alive) {
        op.integrity = Math.min(op.stats.maxIntegrity, op.integrity + addInt);
        op.bandwidth = Math.min(op.stats.maxBandwidth, op.bandwidth + addBw);
      }
    } else {
      op.programs[cfg.id] = check.nextTier;
    }

    this.logger.record({
      t: this.time,
      type: 'purchase',
      actor: side,
      item: `${itemId}:t${check.nextTier}`,
      credits: check.price,
    });

    if (side === 'player') {
      this.sfxQueue.push({ kind: 'shop_buy', x: op.x });
    }
    return true;
  }

  private handleCastProgram(
    side: Side,
    programId: ProgramId,
    targetX?: number,
    targetZ?: number
  ): boolean {
    const op = this.operatives[side];
    const tier = op.programs[programId] || 0;
    const itemTag = `${programId}:t${tier}`;

    const deny = (reason: string): boolean => {
      this.logger.record({
        t: this.time,
        type: 'program_denied',
        actor: side,
        item: itemTag,
        source: `program:${programId}`,
        reason,
      });
      if (side === 'player') this.sfxQueue.push({ kind: 'shop_deny', x: op.x });
      return false;
    };

    if (tier < 1) return deny('Program nicht freigeschaltet');
    if (op.stunTimer > 0) return deny('Operative ist betäubt');
    if (op.dash) return deny('Dash aktiv');
    if (programId === 'phase_dash' && op.rootTimer > 0) return deny('Operative ist festgehalten');
    if (op.cooldowns[programId] > 0.01) return deny('Abklingzeit aktiv');

    const cfg = PROGRAM_BY_ID[programId];
    const tcfg = cfg.tiers[tier - 1];
    if (op.bandwidth < tcfg.bandwidthCost) return deny('Nicht genug Bandwidth');

    // Cancel active uplink if casting another Program
    if (op.uplink && programId !== 'uplink') {
      this.interruptUplink(op, 'Durch Program-Einsatz abgebrochen');
    }
    if (programId === 'uplink' && op.uplink) {
      return deny('Uplink bereits aktiv');
    }

    op.bandwidth -= tcfg.bandwidthCost;
    op.cooldowns[programId] = tcfg.cooldown;

    const tx = targetX ?? op.x + Math.cos(op.facing) * 6;
    const tz = targetZ ?? op.z + Math.sin(op.facing) * 6;
    const dx = tx - op.x;
    const dz = tz - op.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dist > 0.01 ? dx / dist : Math.cos(op.facing);
    const dirZ = dist > 0.01 ? dz / dist : Math.sin(op.facing);

    let loggedTarget: ActorId | null = null;

    if (programId === 'pulse_lance') {
      op.facing = Math.atan2(dirZ, dirX);
      op.animState = 'cast';
      op.animTimer = 0.48;
      const dmg = (tcfg.baseDamage || 0) + (tcfg.computeRatio || 0) * op.stats.compute;
      const proj: ProjectileState = {
        id: `proj_${this.nextEntityId++}`,
        owner: side,
        ownerSide: side,
        source: 'program:pulse_lance',
        programId: 'pulse_lance',
        programTier: tier,
        kind: 'pulse_lance',
        x: op.x + dirX * 0.9,
        z: op.z + dirZ * 0.9,
        vx: dirX * 26.0,
        vz: dirZ * 26.0,
        speed: 26.0,
        radius: tier === 1 ? 0.55 : tier === 2 ? 0.72 : 0.88,
        targetId: null,
        maxRange: tcfg.range,
        traveled: 0,
        damage: dmg,
        damageType: 'tech',
        overrideBonus: (tcfg.overrideDamage || 0) + op.stats.overrideBonusFlat,
        overrideConvertPct: op.stats.overrideConvertPct,
        pierceDrones: !!tcfg.pierceDrones,
        hitActors: new Set<ActorId>(),
        structureMultiplier: 0.75,
        alive: true,
      };
      this.projectiles.push(proj);
      this.sfxQueue.push({ kind: 'prog_pulse_lance', tier, x: op.x });
    } else if (programId === 'phase_dash') {
      op.facing = Math.atan2(dirZ, dirX);
      const dashDist = tcfg.dashDistance || 6.5;
      const dest = this.resolveDashDestination(op.x, op.z, dirX, dirZ, dashDist);
      const slamDmg = (tcfg.baseDamage || 0) > 0 ? (tcfg.baseDamage || 0) + (tcfg.computeRatio || 0) * op.stats.compute : 0;
      op.dash = {
        startX: op.x,
        startZ: op.z,
        endX: dest.x,
        endZ: dest.z,
        elapsed: 0,
        duration: 0.24,
        tier: tier as 1 | 2 | 3,
        arrivalDamage: slamDmg,
        arrivalRadius: tcfg.radius || 3.6,
        speedBuff: tcfg.speedBuff || 0,
        speedBuffDuration: tcfg.speedBuffDuration || 0,
      };
      op.moveTarget = null;
      op.animState = 'dash';
      op.animTimer = 0.35;
      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'dash_afterimage',
        x: op.x,
        y: 0.9,
        z: op.z,
        side,
        tier,
      });
      this.sfxQueue.push({ kind: 'prog_phase_dash', tier, x: op.x });
    } else if (programId === 'aegis_shell') {
      loggedTarget = side;
      op.animState = 'cast';
      op.animTimer = 0.42;
      const shieldAmt = (tcfg.shieldBase || 0) + (tcfg.shieldComputeRatio || 0) * op.stats.compute;
      const healAmt = (tcfg.healBase || 0) + (tcfg.healComputeRatio || 0) * op.stats.compute;
      const retalAmt =
        (tcfg.retaliationBase || 0) > 0
          ? (tcfg.retaliationBase || 0) + (tcfg.retaliationComputeRatio || 0) * op.stats.compute
          : 0;
      op.integrity = Math.min(op.stats.maxIntegrity, op.integrity + healAmt);
      op.shield = {
        amount: shieldAmt,
        maxAmount: shieldAmt,
        remaining: tcfg.shieldDuration || 3.5,
        retaliationDamage: retalAmt,
        retaliationRadius: tcfg.radius || 4.2,
        sourceProgramId: 'aegis_shell',
        sourceTier: tier,
      };
      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'aegis_pulse',
        x: op.x,
        y: 1.0,
        z: op.z,
        side,
        tier,
        radius: 1.6,
      });
      this.sfxQueue.push({ kind: 'prog_aegis_shell', tier, x: op.x });
    } else if (programId === 'stasis_lock') {
      const clampedDist = Math.min(dist, tcfg.range);
      const px = op.x + dirX * clampedDist;
      const pz = op.z + dirZ * clampedDist;
      const pt = this.clampToArena(px, pz);
      op.facing = Math.atan2(pt.z - op.z, pt.x - op.x);
      op.animState = 'cast';
      op.animTimer = 0.45;

      const rad = tcfg.radius || 2.8;
      const dmg = (tcfg.baseDamage || 0) + (tcfg.computeRatio || 0) * op.stats.compute;

      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'stasis_burst',
        x: pt.x,
        y: 0.2,
        z: pt.z,
        side,
        tier,
        radius: rad,
      });
      this.sfxQueue.push({ kind: 'prog_stasis_lock', tier, x: pt.x });

      // Apply to enemy Operative and enemy Drones inside radius
      const enemySide: Side = side === 'player' ? 'bot' : 'player';
      const enemyOp = this.operatives[enemySide];
      if (enemyOp.alive && Math.hypot(enemyOp.x - pt.x, enemyOp.z - pt.z) <= rad + MAP.operativeRadius) {
        loggedTarget = enemySide;
        enemyOp.rootTimer = Math.max(enemyOp.rootTimer, tcfg.rootDuration || 1.2);
        if ((tcfg.stunDuration || 0) > 0) {
          enemyOp.stunTimer = Math.max(enemyOp.stunTimer, tcfg.stunDuration || 0);
        }
        enemyOp.slowTimer = Math.max(enemyOp.slowTimer, tcfg.slowDuration || 2.0);
        enemyOp.slowPct = Math.max(enemyOp.slowPct, tcfg.slowPct || 0.35);
        this.applyDamageWithOverride(
          side,
          enemySide,
          'program:stasis_lock',
          'stasis_lock',
          tier,
          dmg,
          'tech',
          op.stats.overrideBonusFlat,
          op.stats.overrideConvertPct
        );
      }
      for (const d of this.drones) {
        if (!d.alive || d.side === side) continue;
        if (Math.hypot(d.x - pt.x, d.z - pt.z) <= rad + d.radius) {
          if (!loggedTarget) loggedTarget = d.actorId;
          d.rootTimer = Math.max(d.rootTimer, tcfg.rootDuration || 1.2);
          if ((tcfg.stunDuration || 0) > 0) d.stunTimer = Math.max(d.stunTimer, tcfg.stunDuration || 0);
          d.slowTimer = Math.max(d.slowTimer, tcfg.slowDuration || 2.0);
          d.slowPct = Math.max(d.slowPct, tcfg.slowPct || 0.35);
          this.applyDamageWithOverride(
            side,
            d.actorId,
            'program:stasis_lock',
            'stasis_lock',
            tier,
            dmg,
            'tech',
            op.stats.overrideBonusFlat,
            op.stats.overrideConvertPct
          );
        }
      }
    } else if (programId === 'cortex_zone') {
      const clampedDist = Math.min(dist, tcfg.range);
      const pt = this.clampToArena(op.x + dirX * clampedDist, op.z + dirZ * clampedDist);
      op.facing = Math.atan2(pt.z - op.z, pt.x - op.x);
      op.animState = 'cast';
      op.animTimer = 0.45;
      const dmgPerTick = (tcfg.baseDamage || 0) + (tcfg.computeRatio || 0) * op.stats.compute;
      this.zones.push({
        id: `zone_${this.nextEntityId++}`,
        owner: side,
        programId: 'cortex_zone',
        tier: tier as 1 | 2 | 3,
        x: pt.x,
        z: pt.z,
        radius: tcfg.radius || 3.3,
        remaining: tcfg.zoneDuration || 4.0,
        duration: tcfg.zoneDuration || 4.0,
        tickInterval: tcfg.tickInterval || 0.5,
        tickAccum: 0.45, // triggers first pulse quickly for responsive feel!
        damagePerTick: dmgPerTick,
        overrideDamagePerTick: tcfg.overrideDamage || 0,
        overrideBonusFlat: op.stats.overrideBonusFlat * 0.35,
        overrideConvertPct: op.stats.overrideConvertPct,
        slowPct: tcfg.slowPct || 0.22,
      });
      this.sfxQueue.push({ kind: 'prog_cortex_zone', tier, x: pt.x });
    } else if (programId === 'uplink') {
      loggedTarget = side;
      op.moveTarget = null;
      op.attackTargetId = null;
      op.animState = 'uplink';
      op.animTimer = tcfg.channelDuration || 4.8;
      op.uplink = {
        tier: tier as 1 | 2 | 3,
        elapsed: 0,
        duration: tcfg.channelDuration || 4.8,
        interruptMode: tcfg.interruptMode || 'any',
        arrivalRestorePct: tcfg.arrivalRestorePct || 0,
      };
      if ((tcfg.shieldBase || 0) > 0) {
        const sAmt = (tcfg.shieldBase || 0) + (tcfg.shieldComputeRatio || 0) * op.stats.compute;
        op.shield = {
          amount: Math.max(op.shield?.amount || 0, sAmt),
          maxAmount: Math.max(op.shield?.maxAmount || 0, sAmt),
          remaining: tcfg.channelDuration || 3.5,
          retaliationDamage: 0,
          retaliationRadius: 0,
          sourceProgramId: 'uplink',
          sourceTier: tier,
        };
      }
      this.logger.record({
        t: this.time,
        type: 'uplink_start',
        actor: side,
        target: side,
        item: itemTag,
        source: 'program:uplink',
      });
      this.sfxQueue.push({ kind: 'uplink_start', tier, x: op.x });
    }

    this.logger.record({
      t: this.time,
      type: 'program_activated',
      actor: side,
      target: loggedTarget,
      item: itemTag,
      source: `program:${programId}`,
    });

    return true;
  }

  private interruptUplink(op: OperativeState, reason: string): void {
    if (!op.uplink) return;
    const tier = op.uplink.tier;
    op.uplink = null;
    if (op.animState === 'uplink') {
      op.animState = 'idle';
      op.animTimer = 0;
    }
    this.logger.record({
      t: this.time,
      type: 'uplink_interrupted',
      actor: op.side,
      item: `uplink:t${tier}`,
      source: 'program:uplink',
      reason,
    });
    this.sfxQueue.push({ kind: 'uplink_interrupt', x: op.x });
  }

  /**
   * Advances simulation by dt seconds (clamped to <= 0.05s for deterministic stability).
   */
  public step(rawDt: number): void {
    if (this.paused || this.ended) return;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.time += dt;
    this.logger.setDuration(this.time);

    if (!this.matchStartAnnounced && this.mode === 'match' && this.time >= 0.4) {
      this.matchStartAnnounced = true;
      this.announcerQueue.push({
        clip: 'ann_match_start',
        subtitle: 'Willkommen in Sektor Null. Der Kampf beginnt.',
      });
    }

    // 1. Passive income (match mode only; practice keeps unlimited Credits)
    if (this.mode === 'match') {
      const gain = ECONOMY.passiveCreditsPerSecond * dt;
      this.operatives.player.credits += gain;
      this.operatives.bot.credits += gain;
      this.operatives.player.totalCreditsEarned += gain;
      this.operatives.bot.totalCreditsEarned += gain;
      this.passiveAcc.player += gain;
      this.passiveAcc.bot += gain;
      this.passiveLogTimer += dt;
      if (this.passiveLogTimer >= ECONOMY.passiveLogIntervalSeconds) {
        this.flushPassiveCredits();
      }
    } else {
      this.operatives.player.credits = 99999;
      this.operatives.bot.credits = 99999;
    }

    // 2. Drone Wave Spawning
    if (this.mode === 'match' && this.time >= this.nextWaveTime) {
      this.spawnWave();
    }

    // 3. Update Operatives
    this.updateOperative(this.operatives.player, dt);
    this.updateOperative(this.operatives.bot, dt);

    // 4. Update Drones
    this.updateDrones(dt);

    // 5. Update Structures (Defense Nodes shooting & Core regen)
    this.updateStructures(dt);

    // 6. Update Projectiles (in-flight projectiles resolve even if owner died!)
    this.updateProjectiles(dt);

    // 7. Update Persistent Zones (also resolve even if owner died!)
    this.updateZones(dt);

    // Clean up dead drones/projectiles
    this.drones = this.drones.filter((d) => d.alive);
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  private flushPassiveCredits(): void {
    for (const side of ['player', 'bot'] as Side[]) {
      const amt = Math.round(this.passiveAcc[side] * 100) / 100;
      if (amt > 0.001) {
        this.logger.record({
          t: this.time,
          type: 'credit_award',
          actor: side,
          source: 'passive',
          credits: amt,
        });
        this.passiveAcc[side] = 0;
      }
    }
    this.passiveLogTimer = 0;
  }

  private recomputeStats(op: OperativeState): void {
    op.stats = computeOperativeStats(
      op.augments,
      op.speedBuffTimer > 0 ? op.speedBuffAmount : 0,
      op.slowTimer > 0 ? op.slowPct : 0
    );
  }

  private updateOperative(op: OperativeState, dt: number): void {
    // Cooldowns always tick, even while dead
    for (const pid of Object.keys(op.cooldowns) as ProgramId[]) {
      if (op.cooldowns[pid] > 0) {
        op.cooldowns[pid] = Math.max(0, op.cooldowns[pid] - dt);
      }
    }
    if (op.attackCooldown > 0) op.attackCooldown = Math.max(0, op.attackCooldown - dt);
    if (op.hitFlashTimer > 0) op.hitFlashTimer = Math.max(0, op.hitFlashTimer - dt);

    // Respawn handling
    if (!op.alive) {
      op.respawnTimer -= dt;
      if (op.respawnTimer <= 0) {
        op.alive = true;
        op.respawnTimer = 0;
        op.x = MAP.spawnX[op.side];
        op.z = 0;
        op.facing = op.side === 'player' ? 0 : Math.PI;
        op.rootTimer = 0;
        op.stunTimer = 0;
        op.slowTimer = 0;
        op.slowPct = 0;
        op.shield = null;
        op.uplink = null;
        op.dash = null;
        op.moveTarget = null;
        op.attackTargetId = null;
        op.recentDamage = [];
        this.recomputeStats(op);
        op.integrity = op.stats.maxIntegrity;
        op.bandwidth = op.stats.maxBandwidth;
        op.animState = 'respawn';
        op.animTimer = 1.1;

        this.logger.record({ t: this.time, type: 'respawn', actor: op.side });
        this.sfxQueue.push({ kind: 'operative_respawn', x: op.x });
        if (op.side === 'player') {
          this.announcerQueue.push({
            clip: 'ann_player_respawn',
            subtitle: 'Operative wieder einsatzbereit.',
          });
        }
      }
      return;
    }

    // Status timers
    let statsDirty = false;
    if (op.rootTimer > 0) op.rootTimer = Math.max(0, op.rootTimer - dt);
    if (op.stunTimer > 0) op.stunTimer = Math.max(0, op.stunTimer - dt);
    if (op.slowTimer > 0) {
      op.slowTimer = Math.max(0, op.slowTimer - dt);
      if (op.slowTimer === 0) {
        op.slowPct = 0;
        statsDirty = true;
      }
    }
    if (op.speedBuffTimer > 0) {
      op.speedBuffTimer = Math.max(0, op.speedBuffTimer - dt);
      if (op.speedBuffTimer === 0) {
        op.speedBuffAmount = 0;
        statsDirty = true;
      }
    }
    if (statsDirty) this.recomputeStats(op);

    // Shield expiry + Tier 3 Aegis retaliation burst
    if (op.shield) {
      op.shield.remaining -= dt;
      if (op.shield.remaining <= 0 || op.shield.amount <= 0) {
        const retal = op.shield.retaliationDamage;
        const rad = op.shield.retaliationRadius;
        const sTier = op.shield.sourceTier;
        op.shield = null;
        if (retal > 0) {
          this.triggerAegisRetaliation(op, retal, rad, sTier);
        }
      }
    }

    // Base rapid regen vs normal regen
    const inBase = this.isInOwnBase(op);
    const intRate = inBase
      ? op.stats.integrityRegen +
        OPERATIVE_BASE.baseFlatIntegrityRegen +
        op.stats.maxIntegrity * OPERATIVE_BASE.baseIntegrityRegenPct
      : op.stats.integrityRegen;
    const bwRate = inBase
      ? op.stats.bandwidthRegen +
        OPERATIVE_BASE.baseFlatBandwidthRegen +
        op.stats.maxBandwidth * OPERATIVE_BASE.baseBandwidthRegenPct
      : op.stats.bandwidthRegen;

    op.integrity = Math.min(op.stats.maxIntegrity, op.integrity + intRate * dt);
    op.bandwidth = Math.min(op.stats.maxBandwidth, op.bandwidth + bwRate * dt);

    // Prune stale death recap history
    const cutoff = this.time - COMBAT.deathRecapWindowSeconds;
    if (op.recentDamage.length > 0 && op.recentDamage[0].t < cutoff) {
      op.recentDamage = op.recentDamage.filter((r) => r.t >= cutoff);
    }

    // Active Dash movement
    if (op.dash) {
      op.dash.elapsed += dt;
      const p = Math.min(1, op.dash.elapsed / op.dash.duration);
      op.x = op.dash.startX + (op.dash.endX - op.dash.startX) * p;
      op.z = op.dash.startZ + (op.dash.endZ - op.dash.startZ) * p;
      if (p >= 1) {
        const finished = op.dash;
        op.dash = null;
        if (finished.speedBuff > 0) {
          op.speedBuffAmount = Math.max(op.speedBuffAmount, finished.speedBuff);
          op.speedBuffTimer = Math.max(op.speedBuffTimer, finished.speedBuffDuration);
          this.recomputeStats(op);
        }
        if (finished.arrivalDamage > 0) {
          this.triggerDashSlam(op, finished.arrivalDamage, finished.arrivalRadius, finished.tier);
        }
      }
      this.resolveStructureCollisions(op, MAP.operativeRadius);
      return;
    }

    // Active Uplink channel
    if (op.uplink) {
      op.uplink.elapsed += dt;
      op.animState = 'uplink';
      if (op.uplink.elapsed >= op.uplink.duration) {
        const ul = op.uplink;
        op.uplink = null;
        op.x = MAP.spawnX[op.side];
        op.z = 0;
        op.moveTarget = null;
        op.attackTargetId = null;
        if (ul.arrivalRestorePct > 0) {
          op.integrity = Math.min(
            op.stats.maxIntegrity,
            op.integrity + op.stats.maxIntegrity * ul.arrivalRestorePct
          );
          op.bandwidth = Math.min(
            op.stats.maxBandwidth,
            op.bandwidth + op.stats.maxBandwidth * ul.arrivalRestorePct
          );
        }
        op.animState = 'respawn';
        op.animTimer = 0.65;
        this.logger.record({
          t: this.time,
          type: 'uplink_arrived',
          actor: op.side,
          target: op.side,
          item: `uplink:t${ul.tier}`,
          source: 'program:uplink',
        });
        this.vfxQueue.push({
          id: this.nextVfxId++,
          t: this.time,
          kind: 'uplink_arrive',
          x: op.x,
          y: 0.2,
          z: op.z,
          side: op.side,
          tier: ul.tier,
        });
        this.sfxQueue.push({ kind: 'uplink_arrive', tier: ul.tier, x: op.x });
        if (op.side === 'player') {
          this.announcerQueue.push({
            clip: 'ann_uplink_complete',
            subtitle: 'Uplink abgeschlossen.',
          });
        }
      }
      return;
    }

    if (op.animTimer > 0) {
      op.animTimer = Math.max(0, op.animTimer - dt);
    }

    if (op.stunTimer > 0) {
      if (op.animTimer <= 0) op.animState = 'idle';
      return;
    }

    // Attacking target or chasing into attack range
    let moved = false;
    if (op.attackTargetId) {
      const target = this.resolveTarget(op.attackTargetId);
      if (!target || !target.alive) {
        op.attackTargetId = null;
      } else {
        const dx = target.x - op.x;
        const dz = target.z - op.z;
        const centerDist = Math.hypot(dx, dz);
        const edgeDist = centerDist - target.radius;
        if (edgeDist <= op.stats.attackRange) {
          op.facing = Math.atan2(dz, dx);
          if (op.attackCooldown <= 0) {
            this.fireBasicAttack(op, target);
          }
        } else if (op.rootTimer <= 0) {
          moved = this.moveToward(op, target.x, target.z, dt);
        }
      }
    } else if (op.moveTarget && op.rootTimer <= 0) {
      moved = this.moveToward(op, op.moveTarget.x, op.moveTarget.z, dt);
      if (!moved) {
        op.moveTarget = null;
      }
    }

    this.resolveStructureCollisions(op, MAP.operativeRadius);

    if (op.animTimer <= 0) {
      op.animState = moved ? 'run' : 'idle';
    }
  }

  private fireBasicAttack(
    op: OperativeState,
    target: { actorId: ActorId; x: number; z: number; radius: number }
  ): void {
    op.attackCooldown = 1.0 / op.stats.fireRate;
    op.animState = 'attack';
    op.animTimer = Math.min(0.36, 0.55 / op.stats.fireRate);
    const dx = target.x - op.x;
    const dz = target.z - op.z;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const ux = dx / len;
    const uz = dz / len;
    op.facing = Math.atan2(uz, ux);

    this.projectiles.push({
      id: `proj_${this.nextEntityId++}`,
      owner: op.side,
      ownerSide: op.side,
      source: 'basic_attack',
      programId: null,
      programTier: null,
      kind: 'basic',
      x: op.x + ux * 0.75,
      z: op.z + uz * 0.75,
      vx: ux * OPERATIVE_BASE.projectileSpeed,
      vz: uz * OPERATIVE_BASE.projectileSpeed,
      speed: OPERATIVE_BASE.projectileSpeed,
      radius: 0.35,
      targetId: target.actorId,
      maxRange: op.stats.attackRange + 8,
      traveled: 0,
      damage: op.stats.weaponPower,
      damageType: 'kinetic',
      overrideBonus: op.stats.overrideBonusFlat,
      overrideConvertPct: op.stats.overrideConvertPct,
      pierceDrones: false,
      hitActors: new Set<ActorId>(),
      structureMultiplier: 1.0,
      alive: true,
    });
    this.sfxQueue.push({ kind: 'basic_attack', x: op.x });
  }

  private triggerDashSlam(op: OperativeState, dmg: number, rad: number, tier: number): void {
    this.vfxQueue.push({
      id: this.nextVfxId++,
      t: this.time,
      kind: 'dash_slam',
      x: op.x,
      y: 0.2,
      z: op.z,
      side: op.side,
      tier,
      radius: rad,
    });
    const enemySide: Side = op.side === 'player' ? 'bot' : 'player';
    const enemy = this.operatives[enemySide];
    if (enemy.alive && Math.hypot(enemy.x - op.x, enemy.z - op.z) <= rad + MAP.operativeRadius) {
      this.applyDamageWithOverride(
        op.side,
        enemySide,
        'program:phase_dash',
        'phase_dash',
        tier,
        dmg,
        'tech',
        op.stats.overrideBonusFlat,
        op.stats.overrideConvertPct
      );
    }
    for (const d of this.drones) {
      if (d.alive && d.side !== op.side && Math.hypot(d.x - op.x, d.z - op.z) <= rad + d.radius) {
        this.applyDamageWithOverride(
          op.side,
          d.actorId,
          'program:phase_dash',
          'phase_dash',
          tier,
          dmg,
          'tech',
          op.stats.overrideBonusFlat,
          op.stats.overrideConvertPct
        );
      }
    }
  }

  private triggerAegisRetaliation(op: OperativeState, dmg: number, rad: number, tier: number): void {
    this.vfxQueue.push({
      id: this.nextVfxId++,
      t: this.time,
      kind: 'aegis_pulse',
      x: op.x,
      y: 0.9,
      z: op.z,
      side: op.side,
      tier,
      radius: rad,
    });
    const enemySide: Side = op.side === 'player' ? 'bot' : 'player';
    const enemy = this.operatives[enemySide];
    if (enemy.alive && Math.hypot(enemy.x - op.x, enemy.z - op.z) <= rad + MAP.operativeRadius) {
      this.applyDamageWithOverride(
        op.side,
        enemySide,
        'program:aegis_shell',
        'aegis_shell',
        tier,
        dmg,
        'tech',
        op.stats.overrideBonusFlat,
        op.stats.overrideConvertPct
      );
    }
    for (const d of this.drones) {
      if (d.alive && d.side !== op.side && Math.hypot(d.x - op.x, d.z - op.z) <= rad + d.radius) {
        this.applyDamageWithOverride(
          op.side,
          d.actorId,
          'program:aegis_shell',
          'aegis_shell',
          tier,
          dmg,
          'tech',
          op.stats.overrideBonusFlat,
          op.stats.overrideConvertPct
        );
      }
    }
  }

  private steerAroundStructures(
    x: number,
    z: number,
    ux: number,
    uz: number,
    unitRadius: number
  ): { ux: number; uz: number } {
    let sx = ux;
    let sz = uz;
    for (const st of this.structures) {
      const toX = st.x - x;
      const toZ = st.z - z;
      const dist = Math.hypot(toX, toZ);
      const avoidDist = st.radius + unitRadius + 1.65;
      if (dist < avoidDist && dist > 0.001) {
        const towardX = toX / dist;
        const towardZ = toZ / dist;
        const dot = towardX * sx + towardZ * sz;
        if (dot > 0.05) {
          // Outward unit normal from obstacle center to unit
          const nx = -towardX;
          const nz = -towardZ;
          // Two unit tangents around the circle: T1 = (-nz, nx) and T2 = (nz, -nx)
          const t1x = -nz;
          const t1z = nx;
          const t2x = nz;
          const t2z = -nx;
          const d1 = t1x * ux + t1z * uz;
          const d2 = t2x * ux + t2z * uz;
          // Pick tangent aligned with desired heading; break exact head-on tie consistently toward +Z!
          let tx: number;
          let tz: number;
          if (Math.abs(d1 - d2) < 0.08) {
            if (t1z >= t2z) {
              tx = t1x;
              tz = t1z;
            } else {
              tx = t2x;
              tz = t2z;
            }
          } else if (d1 > d2) {
            tx = t1x;
            tz = t1z;
          } else {
            tx = t2x;
            tz = t2z;
          }
          const weight = Math.min(1.0, (avoidDist - dist) / 1.35 + 0.5);
          sx = sx * (1 - weight) + (tx + nx * 0.25) * weight;
          sz = sz * (1 - weight) + (tz + nz * 0.25) * weight;
          const nlen = Math.hypot(sx, sz);
          if (nlen > 0.001) {
            sx /= nlen;
            sz /= nlen;
          }
        }
      }
    }
    return { ux: sx, uz: sz };
  }

  private moveToward(op: OperativeState, tx: number, tz: number, dt: number): boolean {
    const dx = tx - op.x;
    const dz = tz - op.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) return false;
    const step = Math.min(dist, op.stats.mobility * dt);
    const steered = this.steerAroundStructures(op.x, op.z, dx / dist, dz / dist, MAP.operativeRadius);
    op.x += steered.ux * step;
    op.z += steered.uz * step;
    const clamped = this.clampToArena(op.x, op.z);
    op.x = clamped.x;
    op.z = clamped.z;

    // Smooth shortest-angle facing turn
    const desired = Math.atan2(steered.uz, steered.ux);
    let diff = desired - op.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    op.facing += diff * Math.min(1, dt * 16);
    return true;
  }

  public clampToArena(x: number, z: number): { x: number; z: number } {
    const cx = Math.max(-MAP.halfLength + 1.0, Math.min(MAP.halfLength - 1.0, x));
    const maxZ = Math.abs(cx) >= MAP.baseBoundaryX - 2 ? MAP.baseHalfWidth - 1.0 : MAP.laneHalfWidth - 0.85;
    const cz = Math.max(-maxZ, Math.min(maxZ, z));
    return { x: cx, z: cz };
  }

  private resolveDashDestination(
    sx: number,
    sz: number,
    dirX: number,
    dirZ: number,
    distance: number
  ): { x: number; z: number } {
    // Ray-march in small steps so Operative never clips through structures or exits arena
    const steps = 20;
    let bestX = sx;
    let bestZ = sz;
    for (let i = 1; i <= steps; i++) {
      const f = (distance * i) / steps;
      const cand = this.clampToArena(sx + dirX * f, sz + dirZ * f);
      let blocked = false;
      for (const st of this.structures) {
        if (Math.hypot(cand.x - st.x, cand.z - st.z) < st.radius + MAP.operativeRadius + 0.15) {
          blocked = true;
          break;
        }
      }
      if (blocked) break;
      bestX = cand.x;
      bestZ = cand.z;
    }
    return { x: bestX, z: bestZ };
  }

  private resolveStructureCollisions(unit: { x: number; z: number }, unitRadius: number): void {
    for (const st of this.structures) {
      const dx = unit.x - st.x;
      const dz = unit.z - st.z;
      const dist = Math.hypot(dx, dz);
      const minDist = st.radius + unitRadius;
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 0;
        const nz = dist > 0.001 ? dz / dist : 1;
        unit.x = st.x + nx * minDist;
        unit.z = st.z + nz * minDist;
      }
    }
    const c = this.clampToArena(unit.x, unit.z);
    unit.x = c.x;
    unit.z = c.z;
  }

  // ==================== DRONES & WAVES ====================

  private spawnWave(): void {
    this.waveCount++;
    const interval =
      this.time >= DRONES.lateWaveStartTime ? DRONES.lateWaveInterval : DRONES.baseWaveInterval;
    this.nextWaveTime = this.time + interval;

    if (this.waveCount === 1 && this.mode === 'match') {
      this.announcerQueue.push({
        clip: 'ann_first_wave',
        subtitle: 'Die ersten Drones sind gestartet.',
      });
    }

    let siegeCount = 0;
    if (this.time >= 660) {
      siegeCount = 2; // 11+ min: strong stalemate breaker
    } else if (this.time >= 420) {
      siegeCount = 1; // 7+ min: Siege every wave
    } else if (this.time >= 210) {
      siegeCount = this.waveCount % 2 === 1 ? 1 : 0; // 3.5+ min: every 2nd wave
    } else if (this.waveCount >= 3 && this.waveCount % 3 === 0) {
      siegeCount = 1; // early: every 3rd wave
    }

    for (const side of ['player', 'bot'] as Side[]) {
      const dir = side === 'player' ? 1 : -1;
      const baseX = MAP.coreX[side] + dir * 5.2;
      // 3 Assault Drones in front wedge
      this.spawnDrone(side, 'assault', baseX + dir * 1.4, -1.5);
      this.spawnDrone(side, 'assault', baseX + dir * 1.9, 0.0);
      this.spawnDrone(side, 'assault', baseX + dir * 1.4, 1.5);
      // 2 Ranged Drones behind
      this.spawnDrone(side, 'ranged', baseX - dir * 0.6, -1.2);
      this.spawnDrone(side, 'ranged', baseX - dir * 0.6, 1.2);
      // Siege Drone(s)
      for (let s = 0; s < siegeCount; s++) {
        const zOff = siegeCount === 1 ? 0 : s === 0 ? -1.4 : 1.4;
        this.spawnDrone(side, 'siege', baseX + dir * 0.3, zOff);
      }
    }
  }

  public spawnDrone(
    side: Side,
    kind: DroneKind,
    x: number,
    z: number,
    isPracticeDummy = false
  ): DroneState {
    const minutes = this.time / 60.0;
    const hpMult = 1 + minutes * DRONES.integrityScalePerMin;
    const dmgMult = 1 + minutes * DRONES.damageScalePerMin;
    const cfg = DRONES.types[kind];
    const idNum = this.nextEntityId++;
    const id = `${kind}_${idNum}`;
    const maxInt = isPracticeDummy ? 3500 : Math.round(cfg.maxIntegrity * hpMult);
    const drone: DroneState = {
      id,
      actorId: `drone:${id}`,
      side,
      kind,
      x,
      z,
      facing: side === 'player' ? 0 : Math.PI,
      radius: MAP.droneRadius[kind],
      alive: true,
      integrity: maxInt,
      maxIntegrity: maxInt,
      plating: isPracticeDummy ? 65 : cfg.plating,
      firewall: isPracticeDummy ? 65 : cfg.firewall,
      damage: isPracticeDummy ? 0 : cfg.damage * dmgMult,
      range: cfg.range,
      fireRate: cfg.fireRate,
      speed: isPracticeDummy ? 0 : cfg.speed,
      structureMultiplier: cfg.structureMultiplier,
      isRanged: cfg.isRanged,
      attackCooldown: 0,
      targetId: null,
      rootTimer: 0,
      stunTimer: 0,
      slowTimer: 0,
      slowPct: 0,
      hitFlashTimer: 0,
      isPracticeDummy,
    };
    this.drones.push(drone);
    return drone;
  }

  private updateDrones(dt: number): void {
    for (const d of this.drones) {
      if (!d.alive) continue;
      if (d.attackCooldown > 0) d.attackCooldown = Math.max(0, d.attackCooldown - dt);
      if (d.hitFlashTimer > 0) d.hitFlashTimer = Math.max(0, d.hitFlashTimer - dt);
      if (d.rootTimer > 0) d.rootTimer = Math.max(0, d.rootTimer - dt);
      if (d.stunTimer > 0) d.stunTimer = Math.max(0, d.stunTimer - dt);
      if (d.slowTimer > 0) {
        d.slowTimer = Math.max(0, d.slowTimer - dt);
        if (d.slowTimer === 0) d.slowPct = 0;
      }

      if (d.isPracticeDummy) {
        // Practice dummy slowly resets Integrity if out of combat
        d.integrity = Math.min(d.maxIntegrity, d.integrity + 85 * dt);
        continue;
      }

      if (d.stunTimer > 0) continue;

      // Acquire best target within aggro radius (11.5m), prioritizing enemy Drones -> vulnerable Structures -> enemy Operative
      const enemySide: Side = d.side === 'player' ? 'bot' : 'player';
      let bestTarget: { actorId: ActorId; x: number; z: number; radius: number } | null = null;
      let bestScore = Infinity;

      for (const other of this.drones) {
        if (!other.alive || other.side === d.side) continue;
        const dist = Math.hypot(other.x - d.x, other.z - d.z);
        if (dist <= 11.5 && dist < bestScore) {
          bestScore = dist;
          bestTarget = { actorId: other.actorId, x: other.x, z: other.z, radius: other.radius };
        }
      }

      const enemyOp = this.operatives[enemySide];
      if (enemyOp.alive && (this.mode === 'match' || enemySide === 'player' || this.practiceBotEnabled)) {
        const dist = Math.hypot(enemyOp.x - d.x, enemyOp.z - d.z);
        // Slightly prioritize enemy drones over chasing Operative unless Operative is closer
        if (dist <= 10.0 && dist + 1.8 < bestScore) {
          bestScore = dist + 1.8;
          bestTarget = { actorId: enemySide, x: enemyOp.x, z: enemyOp.z, radius: MAP.operativeRadius };
        }
      }

      for (const st of this.structures) {
        if (!st.alive || st.side === d.side || !st.vulnerable) continue;
        const dist = Math.hypot(st.x - d.x, st.z - d.z);
        if (dist <= 13.0 && dist + 2.5 < bestScore) {
          bestScore = dist + 2.5;
          bestTarget = { actorId: st.actorId, x: st.x, z: st.z, radius: st.radius };
        }
      }

      if (bestTarget) {
        const dx = bestTarget.x - d.x;
        const dz = bestTarget.z - d.z;
        const dist = Math.hypot(dx, dz);
        const edgeDist = dist - bestTarget.radius - d.radius;
        d.facing = Math.atan2(dz, dx);
        if (edgeDist <= d.range) {
          if (d.attackCooldown <= 0) {
            d.attackCooldown = 1.0 / d.fireRate;
            if (d.isRanged) {
              const ux = dx / Math.max(0.001, dist);
              const uz = dz / Math.max(0.001, dist);
              const projSpeed = d.kind === 'siege' ? 20.0 : 22.0;
              this.projectiles.push({
                id: `proj_${this.nextEntityId++}`,
                owner: d.actorId,
                ownerSide: d.side,
                source: 'drone',
                programId: null,
                programTier: null,
                kind: 'drone_bolt',
                x: d.x + ux * (d.radius + 0.3),
                z: d.z + uz * (d.radius + 0.3),
                vx: ux * projSpeed,
                vz: uz * projSpeed,
                speed: projSpeed,
                radius: 0.25,
                targetId: bestTarget.actorId,
                maxRange: d.range + 6,
                traveled: 0,
                damage: d.damage,
                damageType: 'kinetic',
                overrideBonus: 0,
                overrideConvertPct: 0,
                pierceDrones: false,
                hitActors: new Set<ActorId>(),
                structureMultiplier: d.structureMultiplier,
                alive: true,
              });
            } else {
              this.applySingleDamage(
                d.actorId,
                bestTarget.actorId,
                'drone',
                null,
                null,
                d.damage,
                'kinetic',
                d.structureMultiplier
              );
            }
          }
        } else if (d.rootTimer <= 0) {
          const effSpeed = d.speed * (1 - d.slowPct);
          const step = Math.min(dist, effSpeed * dt);
          const steered = this.steerAroundStructures(d.x, d.z, dx / dist, dz / dist, d.radius);
          d.x += steered.ux * step;
          d.z += steered.uz * step;
          d.facing = Math.atan2(steered.uz, steered.ux);
        }
      } else if (d.rootTimer <= 0) {
        // March down the lane toward enemy Core, steering cleanly around all standing & ruined structures!
        const goalX = MAP.coreX[enemySide];
        const goalZ = 0;
        const dx = goalX - d.x;
        const dz = goalZ - d.z;
        const dist = Math.max(0.001, Math.hypot(dx, dz));
        const effSpeed = d.speed * (1 - d.slowPct);
        const steered = this.steerAroundStructures(d.x, d.z, dx / dist, dz / dist, d.radius);
        d.x += steered.ux * effSpeed * dt;
        d.z += steered.uz * effSpeed * dt;
        d.facing = Math.atan2(steered.uz, steered.ux);
      }

      // Soft separation between nearby drones so waves look crisp and never stack onto a single pixel
      for (const other of this.drones) {
        if (other === d || !other.alive) continue;
        const sdx = d.x - other.x;
        const sdz = d.z - other.z;
        const sdist = Math.hypot(sdx, sdz);
        const minSep = d.radius + other.radius + 0.12;
        if (sdist > 0.001 && sdist < minSep) {
          const push = (minSep - sdist) * 0.35;
          d.x += (sdx / sdist) * push;
          d.z += (sdz / sdist) * push;
        }
      }

      this.resolveStructureCollisions(d, d.radius);
    }
  }

  // ==================== STRUCTURES & TURRET AI ====================

  private updateStructures(dt: number): void {
    for (const st of this.structures) {
      if (st.hitFlashTimer > 0) st.hitFlashTimer = Math.max(0, st.hitFlashTimer - dt);
      if (st.invulnFlashTimer > 0) st.invulnFlashTimer = Math.max(0, st.invulnFlashTimer - dt);
      if (!st.alive) continue;

      if (st.kind === 'core') {
        if (this.time - st.lastDamagedAt >= STRUCTURES.core.outOfCombatDelay) {
          st.integrity = Math.min(st.maxIntegrity, st.integrity + STRUCTURES.core.outOfCombatRegen * dt);
        }
        continue;
      }

      if (st.attackCooldown > 0) st.attackCooldown = Math.max(0, st.attackCooldown - dt);

      // Validate current target still alive and in range
      let target = st.targetId ? this.resolveTarget(st.targetId) : null;
      if (target && (!target.alive || Math.hypot(target.x - st.x, target.z - st.z) > st.attackRange + target.radius)) {
        st.targetId = null;
        target = null;
        st.operativeHeatTarget = null;
        st.operativeHeatStacks = 0;
      }

      // Learnable Defense Node targeting rule:
      // 1. Enemy Operative damaging allied Operative inside range overrides aggro immediately (triggered in applySingleDamage)
      // 2. Otherwise keep current valid target
      // 3. Otherwise prioritize nearest Siege Drone -> Assault/Ranged Drone -> Enemy Operative
      if (!target) {
        const enemySide: Side = st.side === 'player' ? 'bot' : 'player';
        let bestSiege: DroneState | null = null;
        let bestSiegeDist = Infinity;
        let bestDrone: DroneState | null = null;
        let bestDroneDist = Infinity;

        for (const d of this.drones) {
          if (!d.alive || d.side === st.side || d.isPracticeDummy) continue;
          const dist = Math.hypot(d.x - st.x, d.z - st.z);
          if (dist <= st.attackRange + d.radius) {
            if (d.kind === 'siege' && dist < bestSiegeDist) {
              bestSiegeDist = dist;
              bestSiege = d;
            } else if (dist < bestDroneDist) {
              bestDroneDist = dist;
              bestDrone = d;
            }
          }
        }

        const prevTarget = st.targetId;
        if (bestSiege) {
          st.targetId = bestSiege.actorId;
        } else if (bestDrone) {
          st.targetId = bestDrone.actorId;
        } else {
          const enemyOp = this.operatives[enemySide];
          if (
            enemyOp.alive &&
            Math.hypot(enemyOp.x - st.x, enemyOp.z - st.z) <= st.attackRange + MAP.operativeRadius
          ) {
            st.targetId = enemySide;
            if (enemySide === 'player' && prevTarget !== 'player') {
              this.sfxQueue.push({ kind: 'node_warning', x: st.x });
            }
          }
        }
        target = st.targetId ? this.resolveTarget(st.targetId) : null;
      }

      if (target && st.attackCooldown <= 0) {
        st.attackCooldown = 1.0 / st.fireRate;
        let dmg = st.attackDamage;
        if (target.actorId === 'player' || target.actorId === 'bot') {
          if (st.operativeHeatTarget === target.actorId) {
            st.operativeHeatStacks = Math.min(
              STRUCTURES.operativeHeatMaxStacks,
              st.operativeHeatStacks + 1
            );
          } else {
            st.operativeHeatTarget = target.actorId;
            st.operativeHeatStacks = 0;
          }
          dmg *= 1 + st.operativeHeatStacks * STRUCTURES.operativeHeatPerHit;
        } else {
          st.operativeHeatTarget = null;
          st.operativeHeatStacks = 0;
        }

        const dx = target.x - st.x;
        const dz = target.z - st.z;
        const dist = Math.max(0.001, Math.hypot(dx, dz));
        const speed = STRUCTURES[st.tier as NodeTier].projectileSpeed;
        this.projectiles.push({
          id: `proj_${this.nextEntityId++}`,
          owner: st.actorId,
          ownerSide: st.side,
          source: 'defense_node',
          programId: null,
          programTier: null,
          kind: 'node_bolt',
          x: st.x,
          z: st.z,
          vx: (dx / dist) * speed,
          vz: (dz / dist) * speed,
          speed,
          radius: 0.4,
          targetId: target.actorId,
          maxRange: st.attackRange + 8,
          traveled: 0,
          damage: dmg,
          damageType: 'kinetic',
          overrideBonus: 0,
          overrideConvertPct: 0,
          pierceDrones: false,
          hitActors: new Set<ActorId>(),
          structureMultiplier: 1.0,
          alive: true,
        });
      }
    }
  }

  private alertDefenseNodesToAggression(attacker: Side, victim: Side): void {
    const attOp = this.operatives[attacker];
    if (!attOp.alive) return;
    for (const st of this.structures) {
      if (!st.alive || st.kind !== 'node' || st.side !== victim) continue;
      const dist = Math.hypot(attOp.x - st.x, attOp.z - st.z);
      if (dist <= st.attackRange + MAP.operativeRadius) {
        const wasTargeting = st.targetId === attacker;
        st.targetId = attacker;
        if (attacker === 'player' && !wasTargeting) {
          this.sfxQueue.push({ kind: 'node_warning', x: st.x });
        }
      }
    }
  }

  // ==================== PROJECTILES & ZONES ====================

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;

      if (p.targetId) {
        // Homing projectile (basic attack, drone bolt, defense node bolt)
        const tgt = this.resolveTarget(p.targetId);
        if (!tgt || !tgt.alive) {
          p.alive = false;
          continue;
        }
        const dx = tgt.x - p.x;
        const dz = tgt.z - p.z;
        const dist = Math.hypot(dx, dz);
        const step = p.speed * dt;
        if (dist <= step + tgt.radius * 0.75) {
          p.alive = false;
          this.applyDamageWithOverride(
            p.owner,
            tgt.actorId,
            p.source,
            p.programId,
            p.programTier,
            p.damage,
            p.damageType,
            p.overrideBonus,
            p.overrideConvertPct,
            p.structureMultiplier
          );
        } else {
          p.vx = (dx / dist) * p.speed;
          p.vz = (dz / dist) * p.speed;
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          p.traveled += step;
          if (p.traveled > p.maxRange + 15) p.alive = false;
        }
      } else {
        // Skillshot projectile (Impuls-Lanze)
        const step = p.speed * dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.traveled += step;
        if (p.traveled >= p.maxRange || Math.abs(p.x) > MAP.halfLength) {
          p.alive = false;
          continue;
        }

        // Check enemy Operative
        const enemySide: Side = p.ownerSide === 'player' ? 'bot' : 'player';
        const enemyOp = this.operatives[enemySide];
        if (
          enemyOp.alive &&
          !p.hitActors.has(enemySide) &&
          Math.hypot(enemyOp.x - p.x, enemyOp.z - p.z) <= p.radius + MAP.operativeRadius
        ) {
          p.hitActors.add(enemySide);
          p.alive = false;
          this.applyDamageWithOverride(
            p.owner,
            enemySide,
            p.source,
            p.programId,
            p.programTier,
            p.damage,
            p.damageType,
            p.overrideBonus,
            p.overrideConvertPct,
            p.structureMultiplier
          );
          continue;
        }

        // Check enemy Structures (including invulnerable ones, to display shield deflection clearly!)
        let hitStruct = false;
        for (const st of this.structures) {
          if (!st.alive || st.side === p.ownerSide || p.hitActors.has(st.actorId)) continue;
          if (Math.hypot(st.x - p.x, st.z - p.z) <= p.radius + st.radius) {
            p.hitActors.add(st.actorId);
            p.alive = false;
            hitStruct = true;
            this.applyDamageWithOverride(
              p.owner,
              st.actorId,
              p.source,
              p.programId,
              p.programTier,
              p.damage,
              p.damageType,
              p.overrideBonus,
              p.overrideConvertPct,
              p.structureMultiplier
            );
            break;
          }
        }
        if (hitStruct) continue;

        // Check enemy Drones
        for (const d of this.drones) {
          if (!d.alive || d.side === p.ownerSide || p.hitActors.has(d.actorId)) continue;
          if (Math.hypot(d.x - p.x, d.z - p.z) <= p.radius + d.radius) {
            p.hitActors.add(d.actorId);
            this.applyDamageWithOverride(
              p.owner,
              d.actorId,
              p.source,
              p.programId,
              p.programTier,
              p.damage,
              p.damageType,
              p.overrideBonus,
              p.overrideConvertPct,
              p.structureMultiplier
            );
            if (!p.pierceDrones) {
              p.alive = false;
              break;
            }
          }
        }
      }
    }
  }

  private updateZones(dt: number): void {
    const aliveZones: ZoneState[] = [];
    for (const z of this.zones) {
      z.remaining -= dt;
      if (z.remaining <= 0) continue;
      aliveZones.push(z);

      const enemySide: Side = z.owner === 'player' ? 'bot' : 'player';
      // Continuous slow inside zone
      const enemyOp = this.operatives[enemySide];
      if (enemyOp.alive && Math.hypot(enemyOp.x - z.x, enemyOp.z - z.z) <= z.radius + MAP.operativeRadius) {
        enemyOp.slowTimer = Math.max(enemyOp.slowTimer, 0.25);
        enemyOp.slowPct = Math.max(enemyOp.slowPct, z.slowPct);
        this.recomputeStats(enemyOp);
      }
      for (const d of this.drones) {
        if (d.alive && d.side !== z.owner && Math.hypot(d.x - z.x, d.z - z.z) <= z.radius + d.radius) {
          d.slowTimer = Math.max(d.slowTimer, 0.25);
          d.slowPct = Math.max(d.slowPct, z.slowPct);
        }
      }

      z.tickAccum += dt;
      if (z.tickAccum >= z.tickInterval) {
        z.tickAccum -= z.tickInterval;
        if (enemyOp.alive && Math.hypot(enemyOp.x - z.x, enemyOp.z - z.z) <= z.radius + MAP.operativeRadius) {
          this.applyDamageWithOverride(
            z.owner,
            enemySide,
            'program:cortex_zone',
            'cortex_zone',
            z.tier,
            z.damagePerTick,
            'tech',
            z.overrideDamagePerTick + z.overrideBonusFlat,
            z.overrideConvertPct
          );
        }
        for (const d of this.drones) {
          if (d.alive && d.side !== z.owner && Math.hypot(d.x - z.x, d.z - z.z) <= z.radius + d.radius) {
            this.applyDamageWithOverride(
              z.owner,
              d.actorId,
              'program:cortex_zone',
              'cortex_zone',
              z.tier,
              z.damagePerTick,
              'tech',
              z.overrideDamagePerTick + z.overrideBonusFlat,
              z.overrideConvertPct
            );
          }
        }
        // Cortex zone also damages vulnerable structures cleanly at 50% rate
        for (const st of this.structures) {
          if (st.alive && st.side !== z.owner && Math.hypot(st.x - z.x, st.z - z.z) <= z.radius + st.radius) {
            this.applyDamageWithOverride(
              z.owner,
              st.actorId,
              'program:cortex_zone',
              'cortex_zone',
              z.tier,
              z.damagePerTick * 0.5,
              'tech',
              z.overrideDamagePerTick * 0.5,
              z.overrideConvertPct
            );
          }
        }
      }
    }
    this.zones = aliveZones;
  }

  // ==================== DAMAGE, DEATH, REWARDS ====================

  private applyDamageWithOverride(
    attacker: ActorId,
    targetId: ActorId,
    source: DamageSource,
    programId: ProgramId | null,
    programTier: number | null,
    baseRawDamage: number,
    baseType: DamageType,
    overrideBonusFlat: number,
    overrideConvertPct: number,
    structureMultiplier = 1.0
  ): void {
    const convertedOverride = baseRawDamage * Math.min(0.6, Math.max(0, overrideConvertPct));
    const remainingBase = Math.max(0, baseRawDamage - convertedOverride);
    const totalOverride = convertedOverride + Math.max(0, overrideBonusFlat);

    if (remainingBase > 0.01) {
      this.applySingleDamage(
        attacker,
        targetId,
        source,
        programId,
        programTier,
        remainingBase,
        baseType,
        structureMultiplier
      );
    }
    if (totalOverride > 0.01) {
      this.applySingleDamage(
        attacker,
        targetId,
        source,
        programId,
        programTier,
        totalOverride,
        'override',
        structureMultiplier
      );
    }
  }

  private applySingleDamage(
    attacker: ActorId,
    targetId: ActorId,
    source: DamageSource,
    programId: ProgramId | null,
    programTier: number | null,
    rawDamage: number,
    damageType: DamageType,
    structureMultiplier = 1.0
  ): void {
    if (this.ended || rawDamage <= 0) return;

    // 1. Target is an Operative
    if (targetId === 'player' || targetId === 'bot') {
      const victim = this.operatives[targetId];
      if (!victim.alive) return;

      const postMit = mitigateDamage(
        rawDamage,
        damageType,
        victim.stats.plating,
        victim.stats.firewall
      );
      let finalDamage = Math.max(1, postMit);

      // Absorb with active shield first
      let shieldAbsorbed = 0;
      if (victim.shield && victim.shield.amount > 0) {
        shieldAbsorbed = Math.min(victim.shield.amount, finalDamage);
        victim.shield.amount -= shieldAbsorbed;
        finalDamage -= shieldAbsorbed;
        if (victim.shield.amount <= 0.01) {
          const retal = victim.shield.retaliationDamage;
          const rad = victim.shield.retaliationRadius;
          const sTier = victim.shield.sourceTier;
          victim.shield = null;
          if (retal > 0) this.triggerAegisRetaliation(victim, retal, rad, sTier);
        }
      }

      const appliedTotal = finalDamage + shieldAbsorbed;
      victim.integrity = Math.max(0, victim.integrity - finalDamage);
      victim.hitFlashTimer = 0.16;
      if (victim.animState === 'idle') {
        victim.animState = 'hit';
        victim.animTimer = 0.25;
      }

      this.lastDamagedAt[targetId] = this.time;
      if (attacker === 'player' || attacker === 'bot') {
        this.lastDamagedByOperativeAt[targetId] = this.time;
        this.alertDefenseNodesToAggression(attacker, targetId);
      }

      // Check Uplink interruption rule (T1: any, T2: Operative or Node only, T3: immune)
      if (victim.uplink && appliedTotal > 0) {
        const mode = victim.uplink.interruptMode;
        const isOpOrNode = attacker === 'player' || attacker === 'bot' || attacker.startsWith('node:');
        if (mode === 'any' || (mode === 'operative_or_node' && isOpOrNode)) {
          this.interruptUplink(victim, 'Durch Schaden unterbrochen');
        }
      }

      // Record for Death Recap
      const rec: DamageRecord = {
        t: this.time,
        attacker,
        attackerLabel: formatActorLabel(attacker),
        source,
        sourceLabel: formatSourceLabel(source, programId, programTier),
        programId,
        programTier,
        damageType,
        rawAmount: rawDamage,
        amount: appliedTotal,
      };
      victim.recentDamage.push(rec);

      this.logger.record({
        t: this.time,
        type: 'damage',
        actor: attacker,
        target: targetId,
        item: programId && programTier ? `${programId}:t${programTier}` : null,
        source,
        damage_type: damageType,
        amount: appliedTotal,
      });

      this.emitHitFeedback(victim.x, 1.35, victim.z, damageType, appliedTotal);
      this.recordPracticeDamage(attacker, formatActorLabel(targetId), rec.sourceLabel, damageType, rawDamage, appliedTotal);

      if (victim.integrity <= 0) {
        this.handleOperativeDeath(victim, attacker);
      }
      return;
    }

    // 2. Target is a Drone
    if (targetId.startsWith('drone:')) {
      const drone = this.drones.find((d) => d.actorId === targetId && d.alive);
      if (!drone) return;
      const finalDamage = Math.max(1, mitigateDamage(rawDamage, damageType, drone.plating, drone.firewall));
      drone.integrity = Math.max(0, drone.integrity - finalDamage);
      drone.hitFlashTimer = 0.14;

      this.logger.record({
        t: this.time,
        type: 'damage',
        actor: attacker,
        target: targetId,
        item: programId && programTier ? `${programId}:t${programTier}` : null,
        source,
        damage_type: damageType,
        amount: finalDamage,
      });

      this.emitHitFeedback(drone.x, 1.0, drone.z, damageType, finalDamage);
      this.recordPracticeDamage(
        attacker,
        drone.isPracticeDummy ? 'Ziel-Attrappe' : formatActorLabel(targetId),
        formatSourceLabel(source, programId, programTier),
        damageType,
        rawDamage,
        finalDamage
      );

      if (drone.integrity <= 0) {
        if (drone.isPracticeDummy) {
          drone.integrity = drone.maxIntegrity;
          return;
        }
        drone.alive = false;
        this.logger.record({
          t: this.time,
          type: 'death',
          actor: attacker,
          target: targetId,
          source,
        });
        this.vfxQueue.push({
          id: this.nextVfxId++,
          t: this.time,
          kind: 'drone_explode',
          x: drone.x,
          y: 0.6,
          z: drone.z,
          side: drone.side,
        });
        this.sfxQueue.push({ kind: 'drone_destroy', x: drone.x });

        // Last-hit Credit reward ONLY when killer is an Operative
        if (attacker === 'player' || attacker === 'bot') {
          const reward = ECONOMY.droneCredits[drone.kind];
          this.awardCredits(attacker, reward, source, targetId);
          this.operatives[attacker].droneLastHits++;
          if (attacker === 'player') {
            this.vfxQueue.push({
              id: this.nextVfxId++,
              t: this.time,
              kind: 'floating_text',
              x: drone.x,
              y: 1.5,
              z: drone.z,
              text: `+${reward} Cr`,
            });
          }
        }
      }
      return;
    }

    // 3. Target is a Structure (Defense Node or Core)
    const st = this.structures.find((s) => s.actorId === targetId && s.alive);
    if (!st) return;

    // STRICT VULNERABILITY ORDER CHECK (even Override respects structure order!)
    if (!st.vulnerable) {
      st.invulnFlashTimer = 0.45;
      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'hit_invulnerable',
        x: st.x,
        y: st.kind === 'core' ? 3.5 : 2.8,
        z: st.z,
        side: st.side,
      });
      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'floating_text',
        x: st.x,
        y: st.kind === 'core' ? 5.2 : 4.2,
        z: st.z,
        text: 'GESCHÜTZT',
      });
      this.sfxQueue.push({ kind: 'hit_invulnerable', x: st.x });
      return;
    }

    const scaledRaw = rawDamage * structureMultiplier;
    const finalDamage = Math.max(1, mitigateDamage(scaledRaw, damageType, st.plating, st.firewall));
    st.integrity = Math.max(0, st.integrity - finalDamage);
    st.lastDamagedAt = this.time;
    st.hitFlashTimer = 0.16;

    if (st.kind === 'core' && st.side === 'player' && this.time - this.lastCoreAttackAnnounceAt > 18.0) {
      this.lastCoreAttackAnnounceAt = this.time;
      this.announcerQueue.push({
        clip: 'ann_core_under_attack',
        subtitle: 'Dein Core wird angegriffen.',
      });
    }

    this.logger.record({
      t: this.time,
      type: 'damage',
      actor: attacker,
      target: st.actorId,
      item: programId && programTier ? `${programId}:t${programTier}` : null,
      source,
      damage_type: damageType,
      amount: finalDamage,
    });

    this.emitHitFeedback(st.x, st.kind === 'core' ? 3.4 : 2.6, st.z, damageType, finalDamage);
    this.recordPracticeDamage(
      attacker,
      formatActorLabel(st.actorId),
      formatSourceLabel(source, programId, programTier),
      damageType,
      scaledRaw,
      finalDamage
    );

    if (st.integrity <= 0) {
      this.handleStructureDestroyed(st, attacker, source);
    }
  }

  private handleOperativeDeath(victim: OperativeState, killer: ActorId): void {
    victim.alive = false;
    victim.deaths++;
    victim.moveTarget = null;
    victim.attackTargetId = null;
    victim.shield = null;
    victim.dash = null;
    if (victim.uplink) {
      this.interruptUplink(victim, 'Operative ausgeschaltet');
    }

    const extra = Math.min(
      RESPAWN.maxExtraSeconds,
      Math.floor(this.time / 45.0) * RESPAWN.extraPer45s
    );
    victim.respawnTotal = RESPAWN.baseSeconds + extra;
    victim.respawnTimer = victim.respawnTotal;
    victim.animState = 'death';
    victim.animTimer = 2.0;

    // Build Death Recap snapshot
    victim.lastDeathRecap = buildDeathRecap(victim, this.time);

    this.logger.record({
      t: this.time,
      type: 'death',
      actor: killer,
      target: victim.side,
    });

    this.sfxQueue.push({ kind: 'operative_death', x: victim.x });

    const enemySide: Side = victim.side === 'player' ? 'bot' : 'player';
    const enemyOp = this.operatives[enemySide];
    // Award kill Credits if enemy Operative dealt the killing blow OR damaged victim within last 10s
    const creditedToEnemyOp =
      killer === enemySide || this.time - this.lastDamagedByOperativeAt[victim.side] <= 10.0;
    if (creditedToEnemyOp) {
      enemyOp.kills++;
      this.awardCredits(enemySide, ECONOMY.killOperativeCredits, 'basic_attack', victim.side);
    }

    if (victim.side === 'player') {
      this.announcerQueue.push({
        clip: 'ann_player_death',
        subtitle: 'Dein Operative wurde ausgeschaltet.',
      });
    } else {
      this.announcerQueue.push({
        clip: 'ann_player_kill',
        subtitle: 'Feindlicher Operative ausgeschaltet.',
      });
    }
  }

  private handleStructureDestroyed(
    st: StructureState,
    attacker: ActorId,
    source: DamageSource
  ): void {
    st.alive = false;
    st.vulnerable = false;
    st.targetId = null;

    this.logger.record({
      t: this.time,
      type: 'structure_destroyed',
      actor: attacker,
      target: st.actorId,
      source,
    });

    const attackingSide: Side = st.side === 'player' ? 'bot' : 'player';

    if (st.kind === 'node') {
      const reward = ECONOMY.nodeCredits[st.tier as NodeTier];
      this.awardCredits(attackingSide, reward, source, st.actorId);
      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'node_explode',
        x: st.x,
        y: 2.2,
        z: st.z,
        side: st.side,
      });
      this.sfxQueue.push({ kind: 'node_destroy', x: st.x });

      // Advance strict vulnerability order: outer -> middle -> inner -> core
      this.updateStructureVulnerability(st.side);

      const core = this.structures.find((s) => s.side === st.side && s.kind === 'core');
      if (core && core.vulnerable) {
        if (st.side === 'bot') {
          this.announcerQueue.push({
            clip: 'ann_enemy_core_vuln',
            subtitle: 'Der feindliche Core ist jetzt verwundbar.',
          });
        } else {
          this.announcerQueue.push({
            clip: 'ann_allied_core_vuln',
            subtitle: 'Warnung: Dein Core ist jetzt verwundbar.',
          });
        }
      } else {
        if (st.side === 'bot') {
          this.announcerQueue.push({
            clip: 'ann_enemy_node_down',
            subtitle: 'Ein feindlicher Defense Node ist gefallen.',
          });
        } else {
          this.announcerQueue.push({
            clip: 'ann_allied_node_down',
            subtitle: 'Dein Defense Node ist gefallen.',
          });
        }
      }
    } else {
      // CORE DESTROYED -> Match ends IMMEDIATELY!
      this.vfxQueue.push({
        id: this.nextVfxId++,
        t: this.time,
        kind: 'core_explode',
        x: st.x,
        y: 3.0,
        z: st.z,
        side: st.side,
      });
      this.sfxQueue.push({ kind: 'core_destroy', x: st.x });

      if (this.mode === 'match') {
        this.flushPassiveCredits();
      }

      this.ended = true;
      this.winner = attackingSide;
      this.logger.setWinner(attackingSide);
      this.logger.record({
        t: this.time,
        type: 'match_end',
        actor: attackingSide,
        target: st.actorId,
      });

      if (attackingSide === 'player') {
        this.announcerQueue.push({
          clip: 'ann_victory',
          subtitle: 'Sieg! Der feindliche Core wurde zerstört.',
        });
      } else {
        this.announcerQueue.push({
          clip: 'ann_defeat',
          subtitle: 'Niederlage. Dein Core wurde zerstört.',
        });
      }
    }
  }

  private updateStructureVulnerability(side: Side): void {
    const outer = this.structures.find((s) => s.actorId === `node:${side}:outer`)!;
    const middle = this.structures.find((s) => s.actorId === `node:${side}:middle`)!;
    const inner = this.structures.find((s) => s.actorId === `node:${side}:inner`)!;
    const core = this.structures.find((s) => s.actorId === `core:${side}`)!;

    outer.vulnerable = outer.alive;
    middle.vulnerable = !outer.alive && middle.alive;
    inner.vulnerable = !outer.alive && !middle.alive && inner.alive;
    core.vulnerable = !outer.alive && !middle.alive && !inner.alive && core.alive;
  }

  private awardCredits(side: Side, amount: number, source: DamageSource, target: ActorId | null): void {
    if (this.mode === 'match' || side === 'bot') {
      this.operatives[side].credits += amount;
    }
    this.operatives[side].totalCreditsEarned += amount;
    this.logger.record({
      t: this.time,
      type: 'credit_award',
      actor: side,
      target,
      source,
      credits: amount,
    });
  }

  private emitHitFeedback(
    x: number,
    y: number,
    z: number,
    damageType: DamageType,
    amount: number
  ): void {
    const kind =
      damageType === 'override'
        ? 'hit_override'
        : damageType === 'tech'
          ? 'hit_tech'
          : 'hit_kinetic';
    this.vfxQueue.push({
      id: this.nextVfxId++,
      t: this.time,
      kind,
      x,
      y,
      z,
      damageType,
      amount,
    });
    this.vfxQueue.push({
      id: this.nextVfxId++,
      t: this.time,
      kind: 'floating_number',
      x: x + (Math.random() - 0.5) * 0.7,
      y: y + 0.5,
      z,
      damageType,
      amount: Math.round(amount),
    });
    this.sfxQueue.push({ kind, x });
  }

  private recordPracticeDamage(
    attacker: ActorId,
    targetLabel: string,
    sourceLabel: string,
    damageType: DamageType,
    rawAmount: number,
    finalAmount: number
  ): void {
    if (this.mode !== 'practice' || attacker !== 'player') return;
    this.practiceDamageFeed.unshift({
      id: this.nextFeedId++,
      t: this.time,
      targetLabel,
      sourceLabel,
      damageType,
      rawAmount: Math.round(rawAmount),
      finalAmount: Math.round(finalAmount),
    });
    if (this.practiceDamageFeed.length > 14) {
      this.practiceDamageFeed.length = 14;
    }
  }

  public resolveTarget(
    actorId: ActorId
  ): { actorId: ActorId; side: Side; x: number; z: number; radius: number; alive: boolean } | null {
    if (actorId === 'player' || actorId === 'bot') {
      const op = this.operatives[actorId];
      return {
        actorId,
        side: op.side,
        x: op.x,
        z: op.z,
        radius: MAP.operativeRadius,
        alive: op.alive,
      };
    }
    if (actorId.startsWith('drone:')) {
      const d = this.drones.find((dr) => dr.actorId === actorId);
      if (!d) return null;
      return { actorId: d.actorId, side: d.side, x: d.x, z: d.z, radius: d.radius, alive: d.alive };
    }
    const st = this.structures.find((s) => s.actorId === actorId);
    if (!st) return null;
    return { actorId: st.actorId, side: st.side, x: st.x, z: st.z, radius: st.radius, alive: st.alive };
  }

  /**
   * Constructs the strictly public BotObservation.
   * ZERO access to human Credits, human cooldowns, human inputs, or camera position!
   */
  public getBotObservation(): BotObservation {
    const bot = this.operatives.bot;
    const player = this.operatives.player;
    return {
      time: this.time,
      self: bot,
      enemy: {
        id: 'player',
        side: 'player',
        x: player.x,
        z: player.z,
        alive: player.alive,
        integrity: player.integrity,
        maxIntegrity: player.stats.maxIntegrity,
        shieldAmount: player.shield ? player.shield.amount : 0,
        attackRange: player.stats.attackRange,
        mobility: player.stats.mobility,
        isChannelingUplink: !!player.uplink,
        isRooted: player.rootTimer > 0,
        isStunned: player.stunTimer > 0,
      },
      drones: this.drones
        .filter((d) => d.alive)
        .map((d) => ({
          actorId: d.actorId,
          side: d.side,
          kind: d.kind,
          x: d.x,
          z: d.z,
          radius: d.radius,
          integrity: d.integrity,
          maxIntegrity: d.maxIntegrity,
          damage: d.damage,
          range: d.range,
        })),
      structures: this.structures.map((s) => ({
        actorId: s.actorId,
        side: s.side,
        kind: s.kind,
        tier: s.tier,
        x: s.x,
        z: s.z,
        radius: s.radius,
        alive: s.alive,
        vulnerable: s.vulnerable,
        integrity: s.integrity,
        maxIntegrity: s.maxIntegrity,
        attackRange: s.attackRange,
        targetId: s.targetId,
      })),
      projectiles: this.projectiles
        .filter((p) => p.alive)
        .map((p) => ({
          ownerSide: p.ownerSide,
          kind: p.kind,
          x: p.x,
          z: p.z,
          vx: p.vx,
          vz: p.vz,
        })),
      zones: this.zones.map((z) => ({
        owner: z.owner,
        x: z.x,
        z: z.z,
        radius: z.radius,
        remaining: z.remaining,
      })),
      inOwnBase: this.isInOwnBase(bot),
      wasRecentlyDamagedByOperative: this.time - this.lastDamagedByOperativeAt.bot <= 4.0,
      lastDamagedAt: this.lastDamagedAt.bot,
    };
  }

  // ==================== PRACTICE MODE HELPERS ====================

  public resetPracticeBuild(): void {
    if (this.mode !== 'practice') return;
    const p = this.operatives.player;
    p.augments = {};
    p.programs = {
      pulse_lance: 0,
      phase_dash: 0,
      aegis_shell: 0,
      stasis_lock: 0,
      cortex_zone: 0,
      uplink: 0,
    };
    p.cooldowns = {
      pulse_lance: 0,
      phase_dash: 0,
      aegis_shell: 0,
      stasis_lock: 0,
      cortex_zone: 0,
      uplink: 0,
    };
    p.shield = null;
    p.uplink = null;
    p.dash = null;
    this.recomputeStats(p);
    p.integrity = p.stats.maxIntegrity;
    p.bandwidth = p.stats.maxBandwidth;
    p.credits = 99999;
    this.practiceDamageFeed = [];
  }

  public resetPracticeCooldowns(): void {
    if (this.mode !== 'practice') return;
    const p = this.operatives.player;
    for (const k of Object.keys(p.cooldowns) as ProgramId[]) p.cooldowns[k] = 0;
    p.integrity = p.stats.maxIntegrity;
    p.bandwidth = p.stats.maxBandwidth;
  }

  public spawnPracticeDrone(kind: DroneKind): void {
    if (this.mode !== 'practice') return;
    const p = this.operatives.player;
    const sx = Math.min(MAP.halfLength - 10, p.x + 8.5);
    const sz = Math.max(-5, Math.min(5, p.z + (Math.random() - 0.5) * 3));
    this.spawnDrone('bot', kind, sx, sz, false);
  }

  public spawnPracticeWave(): void {
    if (this.mode !== 'practice') return;
    this.spawnWave();
  }

  public spawnPracticeDummy(): void {
    if (this.mode !== 'practice') return;
    // Remove existing dummy if any so lane stays clean
    this.drones = this.drones.filter((d) => !d.isPracticeDummy);
    const p = this.operatives.player;
    // Place dummy cleanly in open lane away from Defense Nodes and Cores!
    let dx = Math.min(MAP.halfLength - 14, Math.max(-36.5, p.x + 8.0));
    let dz = 0;
    for (const st of this.structures) {
      if (Math.hypot(dx - st.x, dz - st.z) < st.radius + 3.2) {
        dx = st.x + 4.8;
      }
    }
    this.spawnDrone('bot', 'siege', dx, dz, true);
  }
}
