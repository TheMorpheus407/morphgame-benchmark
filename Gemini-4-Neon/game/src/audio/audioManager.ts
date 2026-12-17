/**
 * Web Audio API sound engine for SEKTOR NULL.
 * - Independent GainNode buses for Music, SFX, and Voice (persisted in localStorage)
 * - Master DynamicsCompressorNode so nothing clips or distorts
 * - Sample-accurate seamless looping for menu and match music
 * - Automatic subtle music ducking while the German announcer speaks so voice stays crystal-clear
 * - Program Tier 2/3 harmonic upgrade punch via sfx_tier_surge accent layering
 */

import type { AnnouncerCueEvent, SoundCueEvent } from '../engine/types';

export interface VolumeSettings {
  music: number; // 0..1
  sfx: number;   // 0..1
  voice: number; // 0..1
}

const STORAGE_KEY = 'sektor_null_volume_v1';

const SFX_FILES: Record<SoundCueEvent['kind'] | 'tier_surge', string> = {
  basic_attack: './assets/audio/sfx/sfx_basic_attack.ogg',
  hit_kinetic: './assets/audio/sfx/sfx_hit_kinetic.ogg',
  hit_tech: './assets/audio/sfx/sfx_hit_tech.ogg',
  hit_override: './assets/audio/sfx/sfx_hit_override.ogg',
  hit_invulnerable: './assets/audio/sfx/sfx_hit_invulnerable.ogg',
  prog_pulse_lance: './assets/audio/sfx/sfx_prog_pulse_lance.ogg',
  prog_phase_dash: './assets/audio/sfx/sfx_prog_phase_dash.ogg',
  prog_aegis_shell: './assets/audio/sfx/sfx_prog_aegis_shell.ogg',
  prog_stasis_lock: './assets/audio/sfx/sfx_prog_stasis_lock.ogg',
  prog_cortex_zone: './assets/audio/sfx/sfx_prog_cortex_zone.ogg',
  uplink_start: './assets/audio/sfx/sfx_uplink_start.ogg',
  uplink_arrive: './assets/audio/sfx/sfx_uplink_arrive.ogg',
  uplink_interrupt: './assets/audio/sfx/sfx_uplink_interrupt.ogg',
  drone_destroy: './assets/audio/sfx/sfx_drone_destroy.ogg',
  node_destroy: './assets/audio/sfx/sfx_node_destroy.ogg',
  core_destroy: './assets/audio/sfx/sfx_core_destroy.ogg',
  operative_death: './assets/audio/sfx/sfx_operative_death.ogg',
  operative_respawn: './assets/audio/sfx/sfx_operative_respawn.ogg',
  shop_buy: './assets/audio/sfx/sfx_shop_buy.ogg',
  shop_deny: './assets/audio/sfx/sfx_shop_deny.ogg',
  node_warning: './assets/audio/sfx/sfx_node_warning.ogg',
  tier_surge: './assets/audio/sfx/sfx_tier_surge.ogg',
};

const MUSIC_FILES = {
  menu: './assets/audio/music/music_menu.ogg',
  match: './assets/audio/music/music_match.ogg',
  victory: './assets/audio/music/stinger_victory.ogg',
  defeat: './assets/audio/music/stinger_defeat.ogg',
} as const;

const VOICE_FILES: Record<AnnouncerCueEvent['clip'], string> = {
  ann_match_start: './assets/audio/voice/ann_match_start.ogg',
  ann_first_wave: './assets/audio/voice/ann_first_wave.ogg',
  ann_player_kill: './assets/audio/voice/ann_player_kill.ogg',
  ann_player_death: './assets/audio/voice/ann_player_death.ogg',
  ann_player_respawn: './assets/audio/voice/ann_player_respawn.ogg',
  ann_enemy_node_down: './assets/audio/voice/ann_enemy_node_down.ogg',
  ann_allied_node_down: './assets/audio/voice/ann_allied_node_down.ogg',
  ann_enemy_core_vuln: './assets/audio/voice/ann_enemy_core_vuln.ogg',
  ann_allied_core_vuln: './assets/audio/voice/ann_allied_core_vuln.ogg',
  ann_core_under_attack: './assets/audio/voice/ann_core_under_attack.ogg',
  ann_uplink_complete: './assets/audio/voice/ann_uplink_complete.ogg',
  ann_victory: './assets/audio/voice/ann_victory.ogg',
  ann_defeat: './assets/audio/voice/ann_defeat.ogg',
};

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;

  private buffers = new Map<string, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;
  private volumes: VolumeSettings;

  private currentMusicKey: 'menu' | 'match' | null = null;
  private currentMusicSource: AudioBufferSourceNode | null = null;
  private voiceQueue: AnnouncerCueEvent[] = [];
  private voicePlaying = false;
  private lastSfxTime = new Map<string, number>();

  public onAnnouncerSubtitle: ((text: string | null) => void) | null = null;

  constructor() {
    this.volumes = this.loadVolumes();
  }

  private loadVolumes(): VolumeSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          music: typeof parsed.music === 'number' ? Math.max(0, Math.min(1, parsed.music)) : 0.65,
          sfx: typeof parsed.sfx === 'number' ? Math.max(0, Math.min(1, parsed.sfx)) : 0.85,
          voice: typeof parsed.voice === 'number' ? Math.max(0, Math.min(1, parsed.voice)) : 0.95,
        };
      }
    } catch {
      // ignore storage errors
    }
    return { music: 0.65, sfx: 0.85, voice: 0.95 };
  }

  public getVolumes(): VolumeSettings {
    return { ...this.volumes };
  }

  public setVolume(channel: keyof VolumeSettings, value: number): void {
    const v = Math.max(0, Math.min(1, value));
    this.volumes[channel] = v;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // ignore
    }
    this.applyVolumes();
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.92;

      this.musicDuckGain = this.ctx.createGain();
      this.musicDuckGain.gain.value = 1.0;

      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();

      this.musicGain.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain || !this.voiceGain) return;
    const now = this.ctx.currentTime;
    // Perceptual curve with balanced defaults so voice > sfx > music cleanly
    this.musicGain.gain.setTargetAtTime(this.volumes.music * 0.55, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx * 0.82, now, 0.04);
    this.voiceGain.gain.setTargetAtTime(this.volumes.voice * 1.12, now, 0.04);
  }

  public unlock(): void {
    this.ensureContext();
    if (!this.loadingPromise) {
      void this.preloadAll();
    }
  }

  public async preloadAll(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    const ctx = this.ensureContext();

    const entries: Array<[string, string]> = [
      ...Object.entries(MUSIC_FILES).map(([k, u]) => [`music:${k}`, u] as [string, string]),
      ...Object.entries(SFX_FILES).map(([k, u]) => [`sfx:${k}`, u] as [string, string]),
      ...Object.entries(VOICE_FILES).map(([k, u]) => [`voice:${k}`, u] as [string, string]),
    ];

    this.loadingPromise = Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // ignore decode error in headless/muted environments
        }
      })
    ).then(() => {
      if (this.currentMusicKey && !this.currentMusicSource) {
        this.startLoopMusic(this.currentMusicKey);
      }
    });

    return this.loadingPromise;
  }

  public playMusic(track: 'menu' | 'match'): void {
    if (this.currentMusicKey === track && this.currentMusicSource) return;
    this.currentMusicKey = track;
    this.ensureContext();
    this.startLoopMusic(track);
  }

  private startLoopMusic(track: 'menu' | 'match'): void {
    this.stopMusicSource();
    if (!this.ctx || !this.musicGain) return;
    const buf = this.buffers.get(`music:${track}`);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicGain);
    src.start(0);
    this.currentMusicSource = src;
  }

  private stopMusicSource(): void {
    if (this.currentMusicSource) {
      try {
        this.currentMusicSource.stop();
        this.currentMusicSource.disconnect();
      } catch {
        // ignore
      }
      this.currentMusicSource = null;
    }
  }

  public playEndStinger(winner: 'player' | 'bot'): void {
    this.currentMusicKey = null;
    this.stopMusicSource();
    if (!this.ctx || !this.musicGain) return;
    const key = winner === 'player' ? 'music:victory' : 'music:defeat';
    const buf = this.buffers.get(key);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = false;
    src.connect(this.musicGain);
    src.start(0);
    this.currentMusicSource = src;
  }

  public playSfx(cue: SoundCueEvent, listenerX = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Throttle identical rapid hits (e.g., 5 drones firing simultaneously) to prevent muddiness
    const prev = this.lastSfxTime.get(cue.kind) || 0;
    const minGap = cue.kind.startsWith('hit_') || cue.kind === 'basic_attack' ? 0.055 : 0.03;
    if (now - prev < minGap) return;
    this.lastSfxTime.set(cue.kind, now);

    const buf = this.buffers.get(`sfx:${cue.kind}`);
    if (!buf) return;

    // Gentle distance attenuation relative to camera/player X
    let atten = 1.0;
    let panVal = 0;
    if (cue.x !== undefined) {
      const dx = cue.x - listenerX;
      const dist = Math.abs(dx);
      atten = Math.max(0.25, 1.0 - dist / 46.0);
      panVal = Math.max(-0.65, Math.min(0.65, dx / 22.0));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    // Slight pitch enrichment for upgraded Tier 2 / Tier 3 Programs
    const tier = cue.tier || 1;
    const pitchJitter = 1.0 + (Math.random() - 0.5) * 0.05;
    src.playbackRate.value = tier === 3 ? 0.94 * pitchJitter : tier === 2 ? 0.97 * pitchJitter : pitchJitter;

    const gain = this.ctx.createGain();
    const tierBoost = tier === 3 ? 1.18 : tier === 2 ? 1.08 : 1.0;
    gain.gain.value = atten * tierBoost;

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = panVal;
      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      src.connect(gain);
      gain.connect(this.sfxGain);
    }
    src.start(now);

    // Layer upgraded harmonic surge accent for Tier 2 & Tier 3 Program activations!
    if (tier >= 2 && cue.kind.startsWith('prog_')) {
      const surge = this.buffers.get('sfx:tier_surge');
      if (surge) {
        const s2 = this.ctx.createBufferSource();
        s2.buffer = surge;
        s2.playbackRate.value = tier === 3 ? 1.12 : 0.98;
        const g2 = this.ctx.createGain();
        g2.gain.value = (tier === 3 ? 0.55 : 0.32) * atten;
        s2.connect(g2);
        g2.connect(this.sfxGain);
        s2.start(now);
      }
    }
  }

  public enqueueAnnouncer(cue: AnnouncerCueEvent): void {
    // Keep queue crisp (max 3 pending announcements; victory/defeat takes priority!)
    if (cue.clip === 'ann_victory' || cue.clip === 'ann_defeat') {
      this.voiceQueue = [cue];
    } else if (this.voiceQueue.length < 3) {
      this.voiceQueue.push(cue);
    }
    if (!this.voicePlaying) {
      this.playNextAnnouncer();
    }
  }

  public clearAnnouncerQueue(): void {
    this.voiceQueue = [];
  }

  private playNextAnnouncer(): void {
    const next = this.voiceQueue.shift();
    if (!next) {
      this.voicePlaying = false;
      this.duckMusic(false);
      if (this.onAnnouncerSubtitle) this.onAnnouncerSubtitle(null);
      return;
    }

    this.voicePlaying = true;
    if (this.onAnnouncerSubtitle) this.onAnnouncerSubtitle(next.subtitle);

    if (!this.ctx || !this.voiceGain) {
      setTimeout(() => this.playNextAnnouncer(), 2200);
      return;
    }

    const buf = this.buffers.get(`voice:${next.clip}`);
    if (!buf) {
      setTimeout(() => this.playNextAnnouncer(), 2200);
      return;
    }

    this.duckMusic(true);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.voiceGain);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      setTimeout(() => this.playNextAnnouncer(), 200);
    };
    src.onended = finish;
    // Fallback timer guarantees subtitle auto-clears cleanly even in headless/muted contexts
    setTimeout(finish, Math.ceil((buf.duration + 0.4) * 1000));
    src.start(0);
  }

  private duckMusic(duck: boolean): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const target = duck ? 0.38 : 1.0;
    this.musicDuckGain.gain.setTargetAtTime(target, this.ctx.currentTime, duck ? 0.08 : 0.25);
  }
}
