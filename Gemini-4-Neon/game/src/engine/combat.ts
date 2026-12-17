/**
 * Combat math, stat computation, damage mitigation (Kinetic/Tech/Override),
 * and Death Recap builder for SEKTOR NULL.
 */

import { COMBAT, OPERATIVE_BASE } from '../config/balance';
import { AUGMENTS, PROGRAM_BY_ID } from '../config/shop';
import type {
  ActorId,
  DamageRecord,
  DamageSource,
  DamageType,
  DeathRecapData,
  OperativeState,
  OperativeStats,
  ProgramId,
} from './types';

export function computeOperativeStats(
  augments: Record<string, number>,
  speedBuffAmount = 0,
  slowPct = 0
): OperativeStats {
  let maxIntegrity: number = OPERATIVE_BASE.maxIntegrity;
  let integrityRegen: number = OPERATIVE_BASE.integrityRegen;
  let maxBandwidth: number = OPERATIVE_BASE.maxBandwidth;
  let bandwidthRegen: number = OPERATIVE_BASE.bandwidthRegen;
  let weaponPower: number = OPERATIVE_BASE.weaponPower;
  let compute: number = OPERATIVE_BASE.compute;
  let plating: number = OPERATIVE_BASE.plating;
  let firewall: number = OPERATIVE_BASE.firewall;
  let fireRatePct = 0;
  let attackRange: number = OPERATIVE_BASE.attackRange;
  let mobility: number = OPERATIVE_BASE.mobility;
  let overrideBonusFlat = 0;
  let overrideConvertPct = 0;

  for (const aug of AUGMENTS) {
    const ownedTier = augments[aug.id] || 0;
    if (ownedTier >= 1 && ownedTier <= 3) {
      const bonus = aug.tiers[ownedTier - 1].bonus;
      if (bonus.maxIntegrity) maxIntegrity += bonus.maxIntegrity;
      if (bonus.integrityRegen) integrityRegen += bonus.integrityRegen;
      if (bonus.maxBandwidth) maxBandwidth += bonus.maxBandwidth;
      if (bonus.bandwidthRegen) bandwidthRegen += bonus.bandwidthRegen;
      if (bonus.weaponPower) weaponPower += bonus.weaponPower;
      if (bonus.compute) compute += bonus.compute;
      if (bonus.plating) plating += bonus.plating;
      if (bonus.firewall) firewall += bonus.firewall;
      if (bonus.fireRatePct) fireRatePct += bonus.fireRatePct;
      if (bonus.attackRange) attackRange += bonus.attackRange;
      if (bonus.mobility) mobility += bonus.mobility;
      if (bonus.overrideBonusFlat) overrideBonusFlat += bonus.overrideBonusFlat;
      if (bonus.overrideConvertPct) overrideConvertPct += bonus.overrideConvertPct;
    }
  }

  const finalMobility = Math.max(2.0, (mobility + speedBuffAmount) * (1 - Math.min(0.75, slowPct)));
  const finalFireRate = OPERATIVE_BASE.fireRate * (1 + fireRatePct);

  return {
    maxIntegrity,
    integrityRegen,
    maxBandwidth,
    bandwidthRegen,
    weaponPower,
    compute,
    plating,
    firewall,
    fireRate: finalFireRate,
    attackRange,
    mobility: finalMobility,
    overrideBonusFlat,
    overrideConvertPct: Math.min(0.6, overrideConvertPct),
  };
}

/**
 * Computes post-mitigation damage:
 * - Kinetic: reduced by Plating
 * - Tech: reduced by Firewall
 * - Override: ignores both Plating and Firewall completely
 */
export function mitigateDamage(
  rawDamage: number,
  damageType: DamageType,
  plating: number,
  firewall: number
): number {
  if (rawDamage <= 0) return 0;
  if (damageType === 'override') {
    return rawDamage;
  }
  const resist = damageType === 'kinetic' ? Math.max(0, plating) : Math.max(0, firewall);
  const mult = COMBAT.mitigationConstant / (COMBAT.mitigationConstant + resist);
  return rawDamage * mult;
}

export function formatActorLabel(actor: ActorId): string {
  if (actor === 'player') return 'Dein Operative';
  if (actor === 'bot') return 'Gegnerischer Operative';
  if (actor.startsWith('drone:')) {
    const rest = actor.slice('drone:'.length);
    if (rest.includes('siege')) return 'Belagerungs-Drone';
    if (rest.includes('ranged')) return 'Puls-Drone';
    return 'Sturm-Drone';
  }
  if (actor.startsWith('node:')) {
    const parts = actor.split(':');
    const tierMap: Record<string, string> = {
      outer: 'Außen',
      middle: 'Mitte',
      inner: 'Innen',
    };
    const sideLabel = parts[1] === 'bot' ? 'Feindlicher' : 'Verbündeter';
    return `${sideLabel} Defense Node (${tierMap[parts[2]] || parts[2]})`;
  }
  if (actor.startsWith('core:')) {
    return actor.endsWith(':bot') ? 'Feindlicher Core' : 'Verbündeter Core';
  }
  return actor;
}

export function formatSourceLabel(
  source: DamageSource,
  programId: ProgramId | null,
  programTier: number | null
): string {
  if (source === 'basic_attack') return 'Basisangriff';
  if (source === 'drone') return 'Drone-Angriff';
  if (source === 'defense_node') return 'Defense Node-Geschütz';
  if (source === 'core') return 'Core-Abwehr';
  if (source.startsWith('program:')) {
    const pid = (programId || source.slice('program:'.length)) as ProgramId;
    const cfg = PROGRAM_BY_ID[pid];
    const name = cfg ? cfg.name : pid;
    return programTier ? `Program: ${name} (Stufe ${programTier})` : `Program: ${name}`;
  }
  return source;
}

export function buildDeathRecap(op: OperativeState, now: number): DeathRecapData {
  const cutoff = now - COMBAT.deathRecapWindowSeconds;
  const records = op.recentDamage.filter((r) => r.t >= cutoff);
  const totalDamage = records.reduce((acc, r) => acc + r.amount, 0);
  const earliest = records.length > 0 ? records[0].t : now;

  const grouped = new Map<
    ActorId,
    { attacker: ActorId; attackerLabel: string; total: number; byType: Record<DamageType, number> }
  >();

  for (const r of records) {
    let entry = grouped.get(r.attacker);
    if (!entry) {
      entry = {
        attacker: r.attacker,
        attackerLabel: r.attackerLabel,
        total: 0,
        byType: { kinetic: 0, tech: 0, override: 0 },
      };
      grouped.set(r.attacker, entry);
    }
    entry.total += r.amount;
    entry.byType[r.damageType] += r.amount;
  }

  const byAttacker = Array.from(grouped.values())
    .sort((a, b) => b.total - a.total)
    .map((e) => ({
      ...e,
      pct: totalDamage > 0 ? (e.total / totalDamage) * 100 : 0,
    }));

  return {
    diedAt: now,
    totalDamage,
    windowSeconds: Math.max(0.1, now - earliest),
    records: [...records],
    byAttacker,
  };
}
