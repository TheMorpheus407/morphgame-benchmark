/**
 * Exact SPEC Section 12 Event Log recorder and JSON exporter.
 * Guarantees every field is present (with explicit `null` when unused)
 * and that Credits for both sides are 100% reconstructible from the log alone.
 */

import { GAME_NAME } from '../config/balance';
import type {
  ActorId,
  DamageSource,
  DamageType,
  GameMode,
  LogEvent,
  LogEventType,
  MatchEventLog,
  Side,
} from './types';

export interface LogEventInput {
  t: number;
  type: LogEventType;
  actor: ActorId;
  target?: ActorId | null;
  item?: string | null;
  source?: DamageSource | null;
  damage_type?: DamageType | null;
  amount?: number | null;
  credits?: number | null;
  reason?: string | null;
}

export class EventLogger {
  private readonly mode: GameMode;
  private readonly startedAt: string;
  private durationS = 0;
  private winner: Side | null = null;
  private readonly events: LogEvent[] = [];

  constructor(mode: GameMode) {
    this.mode = mode;
    this.startedAt = new Date().toISOString();
  }

  public record(ev: LogEventInput): void {
    const t = Math.round(Math.max(0, ev.t) * 1000) / 1000;
    this.durationS = Math.max(this.durationS, t);
    this.events.push({
      t,
      type: ev.type,
      actor: ev.actor,
      target: ev.target ?? null,
      item: ev.item ?? null,
      source: ev.source ?? null,
      damage_type: ev.damage_type ?? null,
      amount: ev.amount !== undefined && ev.amount !== null ? Math.round(ev.amount * 100) / 100 : null,
      credits: ev.credits !== undefined && ev.credits !== null ? Math.round(ev.credits * 100) / 100 : null,
      reason: ev.reason ?? null,
    });
  }

  public setDuration(t: number): void {
    this.durationS = Math.max(this.durationS, Math.round(Math.max(0, t) * 1000) / 1000);
  }

  public setWinner(winner: Side | null): void {
    this.winner = winner;
  }

  public exportPayload(): MatchEventLog {
    return {
      game: GAME_NAME,
      mode: this.mode,
      started_at: this.startedAt,
      duration_s: this.durationS,
      winner: this.winner,
      events: this.events,
    };
  }

  public getEventCount(): number {
    return this.events.length;
  }

  public triggerJsonDownload(): void {
    const payload = this.exportPayload();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = this.startedAt.replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `sektor-null-${this.mode}-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
