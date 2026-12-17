/**
 * Main entry point for SEKTOR NULL.
 * Orchestrates asset preloading, WebGL2 rendering, simulation loop, MOBA input controls,
 * audio/announcer dispatch, and clean lifecycle transitions between Menu, Match, and Practice.
 */

import './styles.css';
import { AudioManager } from './audio/audioManager';
import { MAP } from './config/balance';
import { BotController } from './engine/bot';
import { GameSimulation } from './engine/simulation';
import type { ActorId, GameMode, ProgramId } from './engine/types';
import { loadAllAssets, type GameAssets } from './render/assetLoader';
import { EntityRenderer } from './render/entityRenderer';
import { SceneManager } from './render/sceneManager';
import { HudManager } from './ui/hud';

const KEY_TO_PROGRAM: Record<string, ProgramId> = {
  KeyQ: 'pulse_lance',
  KeyW: 'phase_dash',
  KeyE: 'aegis_shell',
  KeyR: 'stasis_lock',
  KeyF: 'cortex_zone',
  KeyB: 'uplink',
};

class SektorNullApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly labelsRoot: HTMLElement;
  private readonly uiRoot: HTMLElement;
  private readonly audio: AudioManager;
  private readonly hud: HudManager;

  private assets: GameAssets | null = null;
  private sceneMgr: SceneManager | null = null;
  private entityRenderer: EntityRenderer | null = null;
  private sim: GameSimulation | null = null;
  private bot: BotController | null = null;
  private currentMode: GameMode = 'match';

  // Input state
  private pointerX = window.innerWidth * 0.5;
  private pointerY = window.innerHeight * 0.5;
  private keysHeld = new Set<string>();
  private middleDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;

  private lastFrameTs = 0;
  private endAudioPlayed = false;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.labelsRoot = document.getElementById('world-labels') as HTMLElement;
    this.uiRoot = document.getElementById('ui-root') as HTMLElement;

    this.audio = new AudioManager();
    this.hud = new HudManager(this.uiRoot, this.audio, {
      onStartMode: (mode) => this.startSession(mode),
      onReturnToMenu: () => this.returnToMenu(),
      onRestart: () => this.startSession(this.currentMode),
      onTogglePause: () => this.togglePause(),
      onToggleShop: () => this.toggleShop(),
      onBuyItem: (itemId) => this.sim?.submitCommand('player', { type: 'buy_item', itemId }),
      onCastProgramClick: (pid) => this.castProgramAtCursor(pid),
      onCenterCamera: () => this.centerCamera(),
      onMinimapClick: (worldX) => {
        if (this.sceneMgr) {
          this.sceneMgr.cameraLocked = false;
          this.sceneMgr.snapToPosition(worldX, 0);
        }
      },
    });

    this.bindInputs();
    void this.boot();
  }

  private async boot(): Promise<void> {
    this.assets = await loadAllAssets((pct) => {
      this.hud.renderLoading(pct);
    });

    // Build persistent 3D arena immediately so starting a match is instantaneous
    this.sceneMgr = new SceneManager(this.canvas, this.assets);
    this.hud.renderMainMenu();
    this.audio.preloadAll().catch(() => {});

    // Expose read-only diagnostics hook on window for automated QA & frame-time measurement
    (window as unknown as Record<string, unknown>).__sektorNull = {
      getState: () => ({
        screen: this.hud.screen,
        mode: this.sim?.mode ?? null,
        time: this.sim?.time ?? 0,
        ended: this.sim?.ended ?? false,
        winner: this.sim?.winner ?? null,
        paused: this.sim?.paused ?? false,
        shopOpen: this.hud.shopOpen,
        player: this.sim?.operatives.player ?? null,
        bot: this.sim?.operatives.bot ?? null,
        structures: this.sim?.structures ?? [],
        droneCount: this.sim?.drones.length ?? 0,
      }),
      exportLog: () => this.sim?.logger.exportPayload() ?? null,
      startMode: (m: GameMode) => this.startSession(m),
      stepFast: (seconds: number) => {
        if (!this.sim || !this.bot) return;
        const stepDt = 0.05;
        const n = Math.ceil(seconds / stepDt);
        for (let i = 0; i < n && !this.sim.ended; i++) {
          this.bot.update(this.sim, stepDt);
          this.sim.step(stepDt);
          // Drain audio/vfx queues during fast-forward so queues don't accumulate
          this.sim.vfxQueue.length = 0;
          this.sim.sfxQueue.length = 0;
          this.sim.announcerQueue.length = 0;
        }
      },
      submitPlayerCommand: (cmd: Parameters<GameSimulation['submitCommand']>[1]) =>
        this.sim?.submitCommand('player', cmd) ?? false,
      sim: () => this.sim,
      sceneMgr: () => this.sceneMgr,
    };

    this.lastFrameTs = performance.now();
    requestAnimationFrame(this.frameLoop);
  }

  private startSession(mode: GameMode): void {
    if (!this.assets || !this.sceneMgr) return;
    this.currentMode = mode;
    this.endAudioPlayed = false;

    if (this.entityRenderer) {
      this.entityRenderer.dispose();
      this.entityRenderer = null;
    }

    this.sim = new GameSimulation(mode);
    this.bot = new BotController();
    this.entityRenderer = new EntityRenderer(this.sceneMgr, this.assets, this.labelsRoot, this.sim);

    this.sceneMgr.cameraLocked = true;
    this.sceneMgr.snapToPosition(MAP.spawnX.player + 5, 0);

    this.hud.mountGameHud(this.sim);
    this.audio.unlock();
    this.audio.clearAnnouncerQueue();
    this.audio.playMusic('match');
  }

  private returnToMenu(): void {
    if (this.entityRenderer) {
      this.entityRenderer.dispose();
      this.entityRenderer = null;
    }
    this.sim = null;
    this.bot = null;
    this.audio.clearAnnouncerQueue();
    this.audio.playMusic('menu');
    this.hud.renderMainMenu();
  }

  private togglePause(): void {
    if (!this.sim || this.sim.ended) return;
    if (this.hud.shopOpen) {
      this.hud.setShopOpen(false);
      return;
    }
    this.sim.paused = !this.sim.paused;
    this.hud.setPaused(this.sim.paused);
  }

  private toggleShop(): void {
    if (!this.sim || this.sim.ended || this.sim.paused) return;
    this.hud.setShopOpen(!this.hud.shopOpen);
  }

  private centerCamera(): void {
    if (!this.sim || !this.sceneMgr) return;
    const p = this.sim.operatives.player;
    this.sceneMgr.cameraLocked = true;
    this.sceneMgr.snapToPosition(p.x, p.z);
  }

  private bindInputs(): void {
    // Unlock audio on very first user gesture so menu music starts smoothly
    const unlockOnce = () => {
      this.audio.unlock();
      if (this.hud.screen === 'menu') {
        this.audio.playMusic('menu');
      }
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('pointermove', (e) => {
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
      if (this.middleDragging && this.sceneMgr) {
        const dx = (this.lastDragX - e.clientX) * 0.045;
        const dz = (this.lastDragY - e.clientY) * 0.045;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.sceneMgr.panCamera(dx, dz);
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.sim || this.sim.paused || this.sim.ended) return;
      if (e.button === 1) {
        e.preventDefault();
        this.middleDragging = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        return;
      }
      if (e.button === 2) {
        e.preventDefault();
        this.handleRightClick(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 1) this.middleDragging = false;
    });

    window.addEventListener('keydown', (e) => {
      this.keysHeld.add(e.code);
      if (this.hud.screen !== 'playing' || !this.sim) return;

      if (e.code === 'Escape') {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (this.sim.paused || this.sim.ended) return;

      if (e.code === 'KeyP') {
        e.preventDefault();
        this.toggleShop();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.centerCamera();
        return;
      }
      if (e.code === 'KeyS') {
        e.preventDefault();
        this.sim.submitCommand('player', { type: 'stop' });
        return;
      }
      const pid = KEY_TO_PROGRAM[e.code];
      if (pid) {
        e.preventDefault();
        this.castProgramAtCursor(pid);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysHeld.delete(e.code);
    });
  }

  private handleRightClick(clientX: number, clientY: number): void {
    if (!this.sim || !this.sceneMgr || !this.entityRenderer) return;
    const ground = this.sceneMgr.screenToGround(clientX, clientY);
    if (!ground) return;

    // Check if right-clicked on an enemy unit or structure (generous MOBA click tolerance!)
    const picked = this.pickEnemyNear(ground.x, ground.z);
    if (picked) {
      this.sim.submitCommand('player', { type: 'attack', targetId: picked });
      return;
    }

    const ok = this.sim.submitCommand('player', { type: 'move', x: ground.x, z: ground.z });
    if (ok) {
      this.entityRenderer.showMoveClickMarker(ground.x, ground.z);
    }
  }

  private pickEnemyNear(wx: number, wz: number): ActorId | null {
    if (!this.sim) return null;
    let bestId: ActorId | null = null;
    let bestDist = Infinity;

    const bot = this.sim.operatives.bot;
    if (bot.alive) {
      const d = Math.hypot(bot.x - wx, bot.z - wz);
      if (d <= 1.65 && d < bestDist) {
        bestDist = d;
        bestId = 'bot';
      }
    }

    for (const dr of this.sim.drones) {
      if (!dr.alive || dr.side === 'player') continue;
      const d = Math.hypot(dr.x - wx, dr.z - wz);
      if (d <= dr.radius + 1.05 && d < bestDist) {
        bestDist = d;
        bestId = dr.actorId;
      }
    }

    for (const st of this.sim.structures) {
      if (!st.alive || st.side === 'player') continue;
      const d = Math.hypot(st.x - wx, st.z - wz);
      if (d <= st.radius + 1.4 && d < bestDist) {
        bestDist = d;
        bestId = st.actorId;
      }
    }

    return bestId;
  }

  private castProgramAtCursor(pid: ProgramId): void {
    if (!this.sim || !this.sceneMgr) return;
    const ground = this.sceneMgr.screenToGround(this.pointerX, this.pointerY);
    const p = this.sim.operatives.player;
    const tx = ground ? ground.x : p.x + Math.cos(p.facing) * 8;
    const tz = ground ? ground.z : p.z + Math.sin(p.facing) * 8;
    this.sim.submitCommand('player', {
      type: 'cast_program',
      programId: pid,
      targetX: tx,
      targetZ: tz,
    });
  }

  private frameLoop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;

    if (this.sceneMgr) {
      if (this.sim && this.entityRenderer && this.hud.screen === 'playing') {
        // Free camera panning via Arrow keys
        if (!this.sim.paused) {
          const panSpeed = 28 * dt;
          if (this.keysHeld.has('ArrowLeft')) this.sceneMgr.panCamera(-panSpeed, 0);
          if (this.keysHeld.has('ArrowRight')) this.sceneMgr.panCamera(panSpeed, 0);
          if (this.keysHeld.has('ArrowUp')) this.sceneMgr.panCamera(0, -panSpeed);
          if (this.keysHeld.has('ArrowDown')) this.sceneMgr.panCamera(0, panSpeed);
          if (this.keysHeld.has('Space')) this.centerCamera();

          // Step Bot AI + Simulation
          this.bot?.update(this.sim, dt);
          this.sim.step(dt);

          // Dispatch SFX & German Announcer cues
          const listenerX = this.sceneMgr.camTarget.x;
          while (this.sim.sfxQueue.length > 0) {
            this.audio.playSfx(this.sim.sfxQueue.shift()!, listenerX);
          }
          while (this.sim.announcerQueue.length > 0) {
            this.audio.enqueueAnnouncer(this.sim.announcerQueue.shift()!);
          }
          if (this.sim.ended && !this.endAudioPlayed && this.sim.winner) {
            this.endAudioPlayed = true;
            this.audio.playEndStinger(this.sim.winner);
          }
        }

        const p = this.sim.operatives.player;
        this.sceneMgr.update(dt, p.x, p.z);
        this.entityRenderer.update(this.sim, this.sim.paused ? 0 : dt);
        this.hud.update(this.sim);
      } else {
        // Slow atmospheric camera drift across arena behind loading/menu
        const swayX = Math.sin(ts * 0.00018) * 28;
        this.sceneMgr.snapToPosition(swayX, 0);
      }
      this.sceneMgr.render();
    }

    requestAnimationFrame(this.frameLoop);
  };
}

new SektorNullApp();
