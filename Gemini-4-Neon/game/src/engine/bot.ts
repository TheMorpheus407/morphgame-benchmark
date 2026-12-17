/**
 * Fair, strategic Bot AI for SEKTOR NULL.
 * Observes strictly BotObservation (public battlefield state + bot's own private resources/cooldowns).
 * Never inspects human Credits, human cooldowns, human inputs, or human camera state.
 * Submits all actions via GameSimulation.submitCommand('bot', cmd).
 */

import { MAP } from '../config/balance';
import { PROGRAM_BY_ID } from '../config/shop';
import type { GameSimulation } from './simulation';
import type { BotObservation, ProgramId } from './types';

type BotArchetype = 'kinetic_brawler' | 'tech_controller';

const BUILD_PLANS: Record<BotArchetype, string[]> = {
  kinetic_brawler: [
    'pulse_lance',
    'uplink',
    'rail_core',
    'aegis_shell',
    'vital_matrix',
    'phase_dash',
    'overclock_trigger',
    'titanium_shell',
    'rail_core',
    'vital_matrix',
    'aegis_shell',
    'stasis_lock',
    'optic_rail',
    'servo_drive',
    'overclock_trigger',
    'pulse_lance',
    'override_kernel',
    'rail_core',
    'cipher_ward',
    'vital_matrix',
    'override_kernel',
    'aegis_shell',
    'uplink',
  ],
  tech_controller: [
    'pulse_lance',
    'uplink',
    'neural_amp',
    'cortex_zone',
    'synapse_bus',
    'stasis_lock',
    'aegis_shell',
    'pulse_lance',
    'vital_matrix',
    'phase_dash',
    'neural_amp',
    'cortex_zone',
    'cipher_ward',
    'servo_drive',
    'stasis_lock',
    'pulse_lance',
    'override_kernel',
    'neural_amp',
    'cortex_zone',
    'titanium_shell',
    'override_kernel',
    'uplink',
  ],
};

export class BotController {
  public readonly archetype: BotArchetype;
  private decisionTimer = 0;
  private buildIndex = 0;
  private retreatingToBase = false;
  private kitingJitterZ = 0;

  constructor(archetype?: BotArchetype) {
    this.archetype = archetype ?? (Math.random() < 0.5 ? 'kinetic_brawler' : 'tech_controller');
  }

  public update(sim: GameSimulation, dt: number): void {
    if (sim.ended || sim.paused) return;
    if (sim.mode === 'practice' && !sim.practiceBotEnabled) return;

    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;
    this.decisionTimer = 0.4; // Natural human-like ~2.5 Hz tactical reaction cadence so a competent human can outplay it

    const obs = sim.getBotObservation();
    const self = obs.self;

    // 1. Shop whenever eligible (in base or dead!)
    if (!self.alive || obs.inOwnBase) {
      this.tryShopping(sim, obs);
    }

    if (!self.alive) return;

    // 2. If currently channeling Uplink, let it finish unless an immediate lethal enemy walks right up
    if (self.uplink) {
      const distEnemy = obs.enemy.alive ? Math.hypot(obs.enemy.x - self.x, obs.enemy.z - self.z) : 999;
      if (distEnemy < 5.5 && self.uplink.interruptMode !== 'none') {
        // Cancel and walk back safely instead of getting interrupted & killed
        sim.submitCommand('bot', { type: 'move', x: MAP.spawnX.bot, z: 0 });
      }
      return;
    }

    const hpPct = self.integrity / Math.max(1, self.stats.maxIntegrity);
    const bwPct = self.bandwidth / Math.max(1, self.stats.maxBandwidth);

    // 3. Stay in base briefly until recovered if retreating
    if (obs.inOwnBase && (hpPct < 0.88 || bwPct < 0.72)) {
      this.retreatingToBase = false;
      sim.submitCommand('bot', { type: 'move', x: MAP.spawnX.bot, z: 0 });
      return;
    }

    // 4. Decide whether to retreat (low HP OR sitting on large unspent gold near safe wave)
    const unspentWealthy = self.credits >= 950 && !obs.wasRecentlyDamagedByOperative;
    if (hpPct < 0.28 || (hpPct < 0.42 && obs.wasRecentlyDamagedByOperative)) {
      this.retreatingToBase = true;
    } else if (hpPct > 0.75 && !unspentWealthy) {
      this.retreatingToBase = false;
    }

    // 5. Check active enemy Defense Node danger!
    const dangerousEnemyNode = obs.structures.find(
      (s) =>
        s.alive &&
        s.side === 'player' &&
        s.kind === 'node' &&
        Math.hypot(s.x - self.x, s.z - self.z) <= s.attackRange + 1.4
    );

    const alliedDronesUnderNode = dangerousEnemyNode
      ? obs.drones.filter(
          (d) =>
            d.side === 'bot' &&
            Math.hypot(d.x - dangerousEnemyNode.x, d.z - dangerousEnemyNode.z) <=
              dangerousEnemyNode.attackRange + 0.5
        ).length
      : 0;

    // Immediately back off if Defense Node is targeting Bot OR if inside enemy Node range without allied Drone tanking!
    if (
      dangerousEnemyNode &&
      (dangerousEnemyNode.targetId === 'bot' || alliedDronesUnderNode === 0)
    ) {
      if (this.canCast(obs, 'aegis_shell') && dangerousEnemyNode.targetId === 'bot') {
        sim.submitCommand('bot', { type: 'cast_program', programId: 'aegis_shell' });
      }
      if (this.canCast(obs, 'phase_dash') && hpPct < 0.55) {
        sim.submitCommand('bot', {
          type: 'cast_program',
          programId: 'phase_dash',
          targetX: self.x + 8,
          targetZ: 0,
        });
      } else {
        sim.submitCommand('bot', {
          type: 'move',
          x: Math.min(MAP.spawnX.bot, dangerousEnemyNode.x + dangerousEnemyNode.attackRange + 3.5),
          z: self.z * 0.5,
        });
      }
      return;
    }

    // 6. Retreat / Uplink execution
    if (this.retreatingToBase || unspentWealthy) {
      const safeX = this.findSafeRecallX(obs);
      const distEnemy = obs.enemy.alive ? Math.hypot(obs.enemy.x - self.x, obs.enemy.z - self.z) : 999;

      // Defensive cast while retreating under fire
      if (obs.wasRecentlyDamagedByOperative && this.canCast(obs, 'aegis_shell')) {
        sim.submitCommand('bot', { type: 'cast_program', programId: 'aegis_shell' });
      }

      if (self.x >= safeX && distEnemy > 12.5 && this.canCast(obs, 'uplink') && !obs.inOwnBase) {
        sim.submitCommand('bot', { type: 'cast_program', programId: 'uplink' });
        return;
      }

      if (hpPct < 0.25 && distEnemy < 8.5 && this.canCast(obs, 'phase_dash')) {
        sim.submitCommand('bot', {
          type: 'cast_program',
          programId: 'phase_dash',
          targetX: self.x + 9,
          targetZ: 0,
        });
        return;
      }

      sim.submitCommand('bot', { type: 'move', x: MAP.spawnX.bot, z: 0 });
      return;
    }

    // 7. Dodge enemy Cortex Zone if standing inside one
    const enemyZone = obs.zones.find(
      (z) => z.owner === 'player' && Math.hypot(self.x - z.x, self.z - z.z) <= z.radius + 0.5
    );
    if (enemyZone && hpPct < 0.85) {
      const awayX = self.x >= enemyZone.x ? enemyZone.x + enemyZone.radius + 2.0 : enemyZone.x - enemyZone.radius - 2.0;
      const awayZ = self.z >= enemyZone.z ? Math.min(7.5, enemyZone.z + enemyZone.radius + 1.5) : Math.max(-7.5, enemyZone.z - enemyZone.radius - 1.5);
      sim.submitCommand('bot', { type: 'move', x: Math.max(awayX, self.x + 2.5), z: awayZ });
      return;
    }

    // 8. Combat & Lane Logic
    const enemy = obs.enemy;
    const distToEnemy = enemy.alive ? Math.hypot(enemy.x - self.x, enemy.z - self.z) : 999;
    const enemyHpPct = enemy.integrity / Math.max(1, enemy.maxIntegrity);

    // React defensively if recently damaged by player Operative
    if (obs.wasRecentlyDamagedByOperative && hpPct < 0.78 && this.canCast(obs, 'aegis_shell')) {
      sim.submitCommand('bot', { type: 'cast_program', programId: 'aegis_shell' });
    }

    // Check if enemy Operative is in engagement range (and not safely behind their own active Defense Node without our drones)
    const enemyProtectedByNode = obs.structures.some(
      (s) =>
        s.alive &&
        s.side === 'player' &&
        s.kind === 'node' &&
        Math.hypot(enemy.x - s.x, enemy.z - s.z) <= s.attackRange + 1.5
    );

    // 8a. Priority: Last-hit low Integrity enemy Drones!
    const lastHitDrone = obs.drones
      .filter(
        (d) =>
          d.side === 'player' &&
          Math.hypot(d.x - self.x, d.z - self.z) <= self.stats.attackRange + 3.5 &&
          d.integrity <= self.stats.weaponPower * 1.25
      )
      .sort((a, b) => a.integrity - b.integrity)[0];

    if (lastHitDrone && !(enemy.alive && enemyHpPct < 0.22 && distToEnemy < self.stats.attackRange + 2)) {
      // Ensure walking to last-hit does not enter untanked enemy node range
      const nodeUnsafe = obs.structures.some(
        (s) =>
          s.alive &&
          s.side === 'player' &&
          s.kind === 'node' &&
          Math.hypot(lastHitDrone.x - s.x, lastHitDrone.z - s.z) <= s.attackRange - 1.5 &&
          obs.drones.filter((ad) => ad.side === 'bot' && Math.hypot(ad.x - s.x, ad.z - s.z) <= s.attackRange).length === 0
      );
      if (!nodeUnsafe) {
        sim.submitCommand('bot', { type: 'attack', targetId: lastHitDrone.actorId });
        return;
      }
    }

    // 8b. Fight enemy Operative if close or retaliating or killable!
    const shouldFightOperative =
      enemy.alive &&
      distToEnemy <= 13.5 &&
      (!enemyProtectedByNode || enemyHpPct < 0.25 || alliedDronesUnderNode >= 2) &&
      (hpPct >= enemyHpPct - 0.12 || enemyHpPct < 0.32 || obs.wasRecentlyDamagedByOperative);

    if (shouldFightOperative) {
      const aimX = () => (Math.random() - 0.5) * 1.9;
      const aimZ = () => (Math.random() - 0.5) * 1.9;
      // Cast Stasis Lock to catch enemy (with slight natural aim scatter so observant players can dodge)
      if (this.canCast(obs, 'stasis_lock') && distToEnemy <= this.progRange(obs, 'stasis_lock') - 0.5) {
        sim.submitCommand('bot', {
          type: 'cast_program',
          programId: 'stasis_lock',
          targetX: enemy.x + aimX(),
          targetZ: enemy.z + aimZ(),
        });
      }
      // Cast Cortex Zone on rooted or close enemy
      if (
        this.canCast(obs, 'cortex_zone') &&
        distToEnemy <= this.progRange(obs, 'cortex_zone') - 0.5 &&
        (enemy.isRooted || distToEnemy < 8.5)
      ) {
        sim.submitCommand('bot', {
          type: 'cast_program',
          programId: 'cortex_zone',
          targetX: enemy.x + aimX() * 0.8,
          targetZ: enemy.z + aimZ() * 0.8,
        });
      }
      // Cast Pulse Lance toward enemy
      if (this.canCast(obs, 'pulse_lance') && distToEnemy <= this.progRange(obs, 'pulse_lance') - 1.0) {
        sim.submitCommand('bot', {
          type: 'cast_program',
          programId: 'pulse_lance',
          targetX: enemy.x + aimX(),
          targetZ: enemy.z + aimZ(),
        });
      }
      // Aggressive Phase Dash to finish low HP enemy
      if (
        enemyHpPct < 0.30 &&
        hpPct > 0.48 &&
        distToEnemy > self.stats.attackRange &&
        distToEnemy < 11.0 &&
        !enemyProtectedByNode &&
        this.canCast(obs, 'phase_dash')
      ) {
        sim.submitCommand('bot', {
          type: 'cast_program',
          programId: 'phase_dash',
          targetX: enemy.x,
          targetZ: enemy.z,
        });
      }

      sim.submitCommand('bot', { type: 'attack', targetId: 'player' });
      return;
    }

    // 8c. Push the currently vulnerable enemy Structure (outer -> middle -> inner -> core)
    const vulnStruct = obs.structures.find((s) => s.alive && s.side === 'player' && s.vulnerable);
    if (vulnStruct) {
      const distStruct = Math.hypot(vulnStruct.x - self.x, vulnStruct.z - self.z);
      const alliedFrontDrones = obs.drones.filter(
        (d) =>
          d.side === 'bot' &&
          Math.hypot(d.x - vulnStruct.x, d.z - vulnStruct.z) <= Math.max(vulnStruct.attackRange, 8.5)
      );

      // Clear enemy Drones nearby first so allied wave pushes forward cleanly
      const nearestEnemyDrone = obs.drones
        .filter((d) => d.side === 'player')
        .sort((a, b) => Math.hypot(a.x - self.x, a.z - self.z) - Math.hypot(b.x - self.x, b.z - self.z))[0];

      if (nearestEnemyDrone) {
        const dDist = Math.hypot(nearestEnemyDrone.x - self.x, nearestEnemyDrone.z - self.z);
        if (dDist <= 13.0) {
          // Use Cortex Zone or Pulse Lance to clear clusters of >=3 enemy drones efficiently
          const clusterCount = obs.drones.filter(
            (d) =>
              d.side === 'player' &&
              Math.hypot(d.x - nearestEnemyDrone.x, d.z - nearestEnemyDrone.z) <= 3.5
          ).length;
          if (clusterCount >= 3 && bwPct > 0.45 && this.canCast(obs, 'cortex_zone') && dDist <= 10.5) {
            sim.submitCommand('bot', {
              type: 'cast_program',
              programId: 'cortex_zone',
              targetX: nearestEnemyDrone.x,
              targetZ: nearestEnemyDrone.z,
            });
          } else if (clusterCount >= 2 && bwPct > 0.55 && this.canCast(obs, 'pulse_lance') && dDist <= 12.0) {
            sim.submitCommand('bot', {
              type: 'cast_program',
              programId: 'pulse_lance',
              targetX: nearestEnemyDrone.x,
              targetZ: nearestEnemyDrone.z,
            });
          }
          sim.submitCommand('bot', { type: 'attack', targetId: nearestEnemyDrone.actorId });
          return;
        }
      }

      // Attack vulnerable structure safely: Cores don't shoot; Defense Nodes require allied Drones tanking!
      const safeToHitStruct =
        vulnStruct.kind === 'core' ||
        alliedFrontDrones.length >= 1 ||
        vulnStruct.integrity < self.stats.weaponPower * 2.2;

      if (safeToHitStruct) {
        if (vulnStruct.kind === 'core' && distStruct <= 11.0 && this.canCast(obs, 'pulse_lance')) {
          sim.submitCommand('bot', {
            type: 'cast_program',
            programId: 'pulse_lance',
            targetX: vulnStruct.x,
            targetZ: vulnStruct.z,
          });
        }
        sim.submitCommand('bot', { type: 'attack', targetId: vulnStruct.actorId });
        return;
      }

      // Otherwise escort the foremost allied Drone wave cleanly down the lane!
      const frontAllied = obs.drones
        .filter((d) => d.side === 'bot')
        .sort((a, b) => a.x - b.x)[0]; // Bot pushes toward -X

      const waitX = frontAllied
        ? Math.max(vulnStruct.x + vulnStruct.attackRange + 2.5, frontAllied.x + 2.2)
        : vulnStruct.x + vulnStruct.attackRange + 3.0;
      this.kitingJitterZ = Math.sin(obs.time * 0.7) * 2.0;
      sim.submitCommand('bot', { type: 'move', x: waitX, z: this.kitingJitterZ });
    }
  }

  private tryShopping(sim: GameSimulation, obs: BotObservation): void {
    const plan = BUILD_PLANS[this.archetype];
    let safety = 0;
    while (this.buildIndex < plan.length && safety < 6) {
      safety++;
      const itemId = plan[this.buildIndex];
      const check = sim.getItemPurchaseState('bot', itemId);
      if (check.ownedTier >= 3) {
        this.buildIndex++;
        continue;
      }
      if (check.canBuy) {
        const bought = sim.submitCommand('bot', { type: 'buy_item', itemId });
        if (bought) {
          this.buildIndex++;
          continue;
        }
      }
      // Wait to save up for the planned item (don't skip expensive core items)
      break;
    }
  }

  private canCast(obs: BotObservation, pid: ProgramId): boolean {
    const tier = obs.self.programs[pid] || 0;
    if (tier < 1) return false;
    if (obs.self.cooldowns[pid] > 0.05) return false;
    const cost = PROGRAM_BY_ID[pid].tiers[tier - 1].bandwidthCost;
    return obs.self.bandwidth >= cost;
  }

  private progRange(obs: BotObservation, pid: ProgramId): number {
    const tier = obs.self.programs[pid] || 1;
    return PROGRAM_BY_ID[pid].tiers[Math.max(0, tier - 1)].range;
  }

  private findSafeRecallX(obs: BotObservation): number {
    // Nearest standing allied Defense Node (or own base boundary)
    const standing = obs.structures
      .filter((s) => s.side === 'bot' && s.alive && s.kind === 'node')
      .sort((a, b) => a.x - b.x)[0];
    return standing ? standing.x + 4.5 : MAP.baseBoundaryX + 2.0;
  }
}
