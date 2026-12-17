/**
 * Complete German UI layer for SEKTOR NULL:
 * Main Menu (with Higgsfield title art), In-Game HUD (structures, lane radar,
 * Operative console, Program bar, keybindings), Shop, Respawn + Death Recap,
 * Pause Menu (independent Music/SFX/Voice sliders), End Screen + JSON Event Log download,
 * and Practice Mode controls + live Damage-Type Breakdown Feed.
 */

import type { AudioManager } from '../audio/audioManager';
import { MAP } from '../config/balance';
import { AUGMENTS, PROGRAMS, type ShopItemConfig } from '../config/shop';
import type { GameSimulation } from '../engine/simulation';
import type { DroneKind, GameMode, ProgramId } from '../engine/types';

export interface HudCallbacks {
  onStartMode: (mode: GameMode) => void;
  onReturnToMenu: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onToggleShop: () => void;
  onBuyItem: (itemId: string) => void;
  onCastProgramClick: (pid: ProgramId) => void;
  onCenterCamera: () => void;
  onMinimapClick: (worldX: number) => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class HudManager {
  private readonly root: HTMLElement;
  private readonly audio: AudioManager;
  private readonly cb: HudCallbacks;

  public screen: 'loading' | 'menu' | 'playing' = 'loading';
  public shopOpen = false;
  public menuSettingsOpen = false;
  public deathRecapExpanded = true;
  private shopTab: 'all' | 'augment' | 'program' = 'all';

  private announcerText: string | null = null;
  private lastHudTick = 0;

  // Cached DOM references during gameplay for zero-jank 60 FPS DOM updates
  private elHud: HTMLElement | null = null;
  private elShop: HTMLElement | null = null;
  private elPause: HTMLElement | null = null;
  private elDeath: HTMLElement | null = null;
  private elEnd: HTMLElement | null = null;
  private elPractice: HTMLElement | null = null;
  private elAnnouncer: HTMLElement | null = null;
  private elUplinkBar: HTMLElement | null = null;

  private lastShopHash = '';
  private lastDeathKey = '';
  private lastEndRendered = false;
  private lastPracticeFeedId = -1;

  constructor(root: HTMLElement, audio: AudioManager, cb: HudCallbacks) {
    this.root = root;
    this.audio = audio;
    this.cb = cb;

    this.audio.onAnnouncerSubtitle = (text) => {
      this.announcerText = text;
      if (this.elAnnouncer) {
        if (text) {
          this.elAnnouncer.textContent = text;
          this.elAnnouncer.classList.add('visible');
        } else {
          this.elAnnouncer.classList.remove('visible');
        }
      }
    };

    this.renderLoading(0);
  }

  public renderLoading(pct: number): void {
    this.screen = 'loading';
    this.root.innerHTML = `
      <div class="screen-loading">
        <div class="loading-box">
          <div class="loading-title">SEKTOR NULL</div>
          <div class="loading-sub">Initialisiere Arena-Assets &amp; Audio-Systeme...</div>
          <div class="loading-bar"><div class="loading-fill" style="width:${pct}%"></div></div>
          <div class="loading-pct">${pct} %</div>
        </div>
      </div>
    `;
  }

  public renderMainMenu(): void {
    this.screen = 'menu';
    this.shopOpen = false;
    const vol = this.audio.getVolumes();
    this.root.innerHTML = `
      <div class="screen-menu">
        <img class="menu-bg" src="./assets/art/title_art.webp" alt="SEKTOR NULL" />
        <div class="menu-vignette"></div>
        <div class="menu-panel">
          <div class="menu-tagline">1v1 CYBERPUNK-ARENA · EINZEL-LANE-GEFECHT</div>
          <div class="menu-buttons">
            <button class="btn-primary" id="btn-start-match">
              <span class="btn-icon">▶</span>
              <span>
                <strong>Gefecht starten</strong>
                <small>1v1 gegen den taktischen Bot-Operative</small>
              </span>
            </button>
            <button class="btn-secondary" id="btn-start-practice">
              <span class="btn-icon">◈</span>
              <span>
                <strong>Trainingsmodus</strong>
                <small>Unbegrenzte Credits · Alle Augments, Programs &amp; Stufen testen</small>
              </span>
            </button>
            <button class="btn-ghost" id="btn-menu-settings">
              <span>⚙ Steuerung &amp; Lautstärke</span>
            </button>
          </div>
          <div class="menu-bindings-preview">
            <span><b>Rechtsklick</b> Bewegen / Angreifen</span>
            <span><b>Q W E R F</b> Programs</span>
            <span><b>B</b> Uplink</span>
            <span><b>P</b> Shop</span>
            <span><b>Leertaste</b> Kamera</span>
          </div>
        </div>

        <div class="modal-overlay ${this.menuSettingsOpen ? 'open' : ''}" id="menu-settings-modal">
          <div class="modal-card">
            <div class="modal-head">
              <h2>Steuerung &amp; Audio-Einstellungen</h2>
              <button class="btn-close" id="btn-close-menu-settings">✕</button>
            </div>
            <div class="vol-group">
              <label><span>Musik</span><span id="val-m-music">${Math.round(vol.music * 100)} %</span></label>
              <input type="range" min="0" max="100" value="${Math.round(vol.music * 100)}" id="sl-m-music" />
              <label><span>Effekte</span><span id="val-m-sfx">${Math.round(vol.sfx * 100)} %</span></label>
              <input type="range" min="0" max="100" value="${Math.round(vol.sfx * 100)}" id="sl-m-sfx" />
              <label><span>Stimme (Ansager)</span><span id="val-m-voice">${Math.round(vol.voice * 100)} %</span></label>
              <input type="range" min="0" max="100" value="${Math.round(vol.voice * 100)}" id="sl-m-voice" />
            </div>
            <div class="controls-grid">
              <div><b>Rechtsklick</b></div><div>Bewegen oder Gegner/Struktur angreifen</div>
              <div><b>Q / W / E / R / F</b></div><div>Freigeschaltete Programs einsetzen (in Mausrichtung)</div>
              <div><b>B</b></div><div>Uplink kanalisieren (Teleport zur eigenen Basis)</div>
              <div><b>P</b></div><div>Shop öffnen / schließen (Kauf in Basis oder nach Tod)</div>
              <div><b>Pfeiltasten / Mittlere Maus</b></div><div>Kamera frei über die Lane bewegen</div>
              <div><b>Leertaste</b></div><div>Kamera auf deinen Operative zentrieren</div>
              <div><b>S</b></div><div>Sofort anhalten</div>
              <div><b>ESC</b></div><div>Pause-Menü öffnen</div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-start-match')?.addEventListener('click', () => {
      this.audio.unlock();
      this.cb.onStartMode('match');
    });
    this.root.querySelector('#btn-start-practice')?.addEventListener('click', () => {
      this.audio.unlock();
      this.cb.onStartMode('practice');
    });
    this.root.querySelector('#btn-menu-settings')?.addEventListener('click', () => {
      this.audio.unlock();
      this.menuSettingsOpen = true;
      this.root.querySelector('#menu-settings-modal')?.classList.add('open');
    });
    this.root.querySelector('#btn-close-menu-settings')?.addEventListener('click', () => {
      this.menuSettingsOpen = false;
      this.root.querySelector('#menu-settings-modal')?.classList.remove('open');
    });
    this.bindVolumeSliders('m');
  }

  private bindVolumeSliders(prefix: 'm' | 'p'): void {
    const map: Array<['music' | 'sfx' | 'voice', string]> = [
      ['music', `sl-${prefix}-music`],
      ['sfx', `sl-${prefix}-sfx`],
      ['voice', `sl-${prefix}-voice`],
    ];
    for (const [ch, id] of map) {
      const inp = this.root.querySelector(`#${id}`) as HTMLInputElement | null;
      const valEl = this.root.querySelector(`#val-${prefix}-${ch}`) as HTMLElement | null;
      inp?.addEventListener('input', () => {
        const v = Number(inp.value) / 100;
        this.audio.setVolume(ch, v);
        if (valEl) valEl.textContent = `${inp.value} %`;
      });
    }
  }

  public mountGameHud(sim: GameSimulation): void {
    this.screen = 'playing';
    this.shopOpen = false;
    this.lastShopHash = '';
    this.lastDeathKey = '';
    this.lastEndRendered = false;
    this.lastPracticeFeedId = -1;
    const vol = this.audio.getVolumes();

    const programSlotsHtml = PROGRAMS.map(
      (p) => `
      <button class="prog-slot locked" data-pid="${p.id}" title="${p.name} (${p.key}) – ${p.subtitle}">
        <img src="${p.icon}" alt="${p.name}" />
        <span class="prog-key">${p.key}</span>
        <span class="prog-cost"></span>
        <span class="prog-pips"><i class="pip"></i><i class="pip"></i><i class="pip"></i></span>
        <div class="prog-cd"></div>
        <div class="prog-lock-tag">GESPERRT</div>
      </button>
    `
    ).join('');

    this.root.innerHTML = `
      <div class="hud-root">
        <!-- TOP BAR: Structure states of BOTH sides + Clock + 1D Lane Radar -->
        <div class="hud-top">
          <div class="side-structs side-player" id="structs-player">
            <span class="side-label">AEGIS (DU)</span>
            <div class="struct-pill" data-st="core:player"><span>Core</span><div class="sp-bar"><i></i></div></div>
            <div class="struct-pill" data-st="node:player:inner"><span>Innen</span><div class="sp-bar"><i></i></div></div>
            <div class="struct-pill" data-st="node:player:middle"><span>Mitte</span><div class="sp-bar"><i></i></div></div>
            <div class="struct-pill" data-st="node:player:outer"><span>Außen</span><div class="sp-bar"><i></i></div></div>
          </div>

          <div class="hud-clock-box">
            <div class="hud-mode-badge">${sim.mode === 'practice' ? 'TRAININGSMODUS' : 'SEKTOR NULL'}</div>
            <div class="hud-clock" id="hud-clock">00:00</div>
            <div class="hud-kda" id="hud-kda">0 / 0 · 0 Drones</div>
          </div>

          <div class="side-structs side-bot" id="structs-bot">
            <div class="struct-pill" data-st="node:bot:outer"><span>Außen</span><div class="sp-bar"><i></i></div></div>
            <div class="struct-pill" data-st="node:bot:middle"><span>Mitte</span><div class="sp-bar"><i></i></div></div>
            <div class="struct-pill" data-st="node:bot:inner"><span>Innen</span><div class="sp-bar"><i></i></div></div>
            <div class="struct-pill" data-st="core:bot"><span>Core</span><div class="sp-bar"><i></i></div></div>
            <span class="side-label">VEKTOR (BOT)</span>
          </div>
        </div>

        <!-- LANE MINI-RADAR (clickable to jump camera) -->
        <div class="lane-radar" id="lane-radar" title="Klicken, um Kamera zu verschieben">
          <div class="radar-half left"></div>
          <div class="radar-half right"></div>
          <div class="radar-entities" id="radar-entities"></div>
        </div>

        <!-- ANNOUNCER BANNER -->
        <div class="announcer-banner" id="announcer-banner"></div>

        <!-- UPLINK CHANNEL BAR -->
        <div class="uplink-channel-box" id="uplink-channel-box">
          <div class="uc-label" id="uc-label">UPLINK WIRD KANALISIERT...</div>
          <div class="uc-track"><div class="uc-fill" id="uc-fill"></div></div>
        </div>

        <!-- PRACTICE MODE TOOLBAR (strictly omitted in normal match!) -->
        ${
          sim.mode === 'practice'
            ? `
          <div class="practice-panel" id="practice-panel">
            <div class="pp-header">
              <span>◈ TRAININGSMODUS</span>
              <button class="pp-btn accent" id="pp-dl-log">Ereignisprotokoll (JSON)</button>
            </div>
            <div class="pp-grid">
              <button class="pp-btn" id="pp-reset-build">Build zurücksetzen</button>
              <button class="pp-btn" id="pp-reset-cd">Cooldowns &amp; Ressourcen</button>
              <button class="pp-btn" id="pp-spawn-assault">+ Sturm-Drone</button>
              <button class="pp-btn" id="pp-spawn-ranged">+ Puls-Drone</button>
              <button class="pp-btn" id="pp-spawn-siege">+ Belagerungs-Drone</button>
              <button class="pp-btn" id="pp-spawn-wave">+ Drone-Welle</button>
              <button class="pp-btn" id="pp-spawn-dummy">Ziel-Attrappe</button>
              <button class="pp-btn" id="pp-toggle-bot">Bot-Gegner: AUS</button>
            </div>
            <div class="pp-feed-title">Schadens-Analyse (Kinetic · Tech · Override)</div>
            <div class="pp-feed" id="pp-feed"><div class="pp-empty">Greife ein Ziel an, um den Schaden nach Typ zu prüfen.</div></div>
          </div>
        `
            : ''
        }

        <!-- BOTTOM CONSOLE -->
        <div class="hud-bottom">
          <div class="hud-bindings">
            <span><b>Rechtsklick</b> Bewegen / Angreifen</span>
            <span><b>Q W E R F</b> Programs</span>
            <span><b>B</b> Uplink</span>
            <span><b>P</b> Shop</span>
            <span><b>Leertaste</b> Kamera</span>
            <span><b>ESC</b> Pause</span>
          </div>

          <div class="console-frame">
            <div class="console-left">
              <div class="op-portrait-wrap">
                <img src="./assets/art/operative_portrait.webp" alt="Operative" class="op-portrait" />
                <div class="op-status-dot" id="op-status-dot"></div>
              </div>
              <div class="stats-grid" id="stats-grid"></div>
            </div>

            <div class="console-center">
              <div class="augments-strip" id="augments-strip"></div>
              <div class="programs-bar" id="programs-bar">${programSlotsHtml}</div>
              <div class="res-bar integrity-bar">
                <div class="res-fill" id="hud-hp-fill"></div>
                <div class="res-shield" id="hud-sh-fill"></div>
                <span class="res-label">Integrity</span>
                <span class="res-val" id="hud-hp-val">680 / 680</span>
              </div>
              <div class="res-bar bandwidth-bar">
                <div class="res-fill" id="hud-bw-fill"></div>
                <span class="res-label">Bandwidth</span>
                <span class="res-val" id="hud-bw-val">320 / 320</span>
              </div>
            </div>

            <div class="console-right">
              <div class="credits-box">
                <span class="cr-label">Credits</span>
                <strong class="cr-value" id="hud-credits">450</strong>
              </div>
              <div class="base-status" id="hud-base-status">IN BASIS</div>
              <button class="btn-shop-open" id="btn-toggle-shop">SHOP [P]</button>
              <div class="mini-actions">
                <button class="btn-mini" id="btn-center-cam" title="Kamera auf Operative [Leertaste]">⌖</button>
                <button class="btn-mini" id="btn-open-pause" title="Pause [ESC]">❚❚</button>
              </div>
            </div>
          </div>
        </div>

        <!-- SHOP OVERLAY -->
        <div class="shop-overlay" id="shop-overlay">
          <div class="shop-modal">
            <div class="shop-header">
              <div>
                <h2>CYBER-SHOP · SEKTOR NULL</h2>
                <div class="shop-sub" id="shop-eligibility"></div>
              </div>
              <div class="shop-head-right">
                <div class="shop-tabs">
                  <button class="stab active" data-tab="all">Alle (16)</button>
                  <button class="stab" data-tab="augment">Augments (10)</button>
                  <button class="stab" data-tab="program">Programs (6)</button>
                </div>
                <div class="shop-credits-pill">Credits: <b id="shop-credits">450</b></div>
                <button class="btn-close" id="btn-close-shop">✕</button>
              </div>
            </div>
            <div class="shop-note">Feste Preisliste · Stufen werden nacheinander (I → II → III) gekauft · Kein Verkauf / keine Rückerstattung.</div>
            <div class="shop-grid" id="shop-grid"></div>
          </div>
        </div>

        <!-- DEATH RECAP & RESPAWN OVERLAY -->
        <div class="death-overlay" id="death-overlay"></div>

        <!-- PAUSE MENU (strictly NO practice link from normal match!) -->
        <div class="modal-overlay" id="pause-overlay">
          <div class="modal-card">
            <div class="modal-head">
              <h2>PAUSIERT</h2>
              <button class="btn-close" id="btn-resume-x">✕</button>
            </div>
            <div class="vol-group">
              <label><span>Musik</span><span id="val-p-music">${Math.round(vol.music * 100)} %</span></label>
              <input type="range" min="0" max="100" value="${Math.round(vol.music * 100)}" id="sl-p-music" />
              <label><span>Effekte</span><span id="val-p-sfx">${Math.round(vol.sfx * 100)} %</span></label>
              <input type="range" min="0" max="100" value="${Math.round(vol.sfx * 100)}" id="sl-p-sfx" />
              <label><span>Stimme (Ansager)</span><span id="val-p-voice">${Math.round(vol.voice * 100)} %</span></label>
              <input type="range" min="0" max="100" value="${Math.round(vol.voice * 100)}" id="sl-p-voice" />
            </div>
            <div class="controls-grid compact">
              <div><b>Rechtsklick</b></div><div>Bewegen / Angreifen</div>
              <div><b>Q / W / E / R / F / B</b></div><div>Programs &amp; Uplink</div>
              <div><b>P / Leertaste / Pfeile</b></div><div>Shop · Kamera zentrieren · Kamera bewegen</div>
            </div>
            <div class="pause-actions">
              <button class="btn-primary small" id="btn-resume">Fortsetzen</button>
              <button class="btn-secondary small" id="btn-restart">Neu starten</button>
              <button class="btn-ghost small" id="btn-menu">Zum Hauptmenü</button>
            </div>
          </div>
        </div>

        <!-- END SCREEN -->
        <div class="end-overlay" id="end-overlay"></div>
      </div>
    `;

    this.elHud = this.root.querySelector('.hud-root');
    this.elShop = this.root.querySelector('#shop-overlay');
    this.elPause = this.root.querySelector('#pause-overlay');
    this.elDeath = this.root.querySelector('#death-overlay');
    this.elEnd = this.root.querySelector('#end-overlay');
    this.elPractice = this.root.querySelector('#practice-panel');
    this.elAnnouncer = this.root.querySelector('#announcer-banner');
    this.elUplinkBar = this.root.querySelector('#uplink-channel-box');

    // Wire buttons
    this.root.querySelector('#btn-toggle-shop')?.addEventListener('click', () => this.cb.onToggleShop());
    this.root.querySelector('#btn-close-shop')?.addEventListener('click', () => this.cb.onToggleShop());
    this.root.querySelector('#btn-center-cam')?.addEventListener('click', () => this.cb.onCenterCamera());
    this.root.querySelector('#btn-open-pause')?.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-resume-x')?.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => this.cb.onReturnToMenu());
    this.bindVolumeSliders('p');

    // Shop tabs
    this.root.querySelectorAll('.stab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shopTab = (btn as HTMLElement).dataset.tab as 'all' | 'augment' | 'program';
        this.root.querySelectorAll('.stab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.lastShopHash = '';
      });
    });

    // Clickable Program slots
    this.root.querySelectorAll('.prog-slot').forEach((slot) => {
      slot.addEventListener('click', () => {
        const pid = (slot as HTMLElement).dataset.pid as ProgramId;
        this.cb.onCastProgramClick(pid);
      });
    });

    // Clickable 1D Lane Radar
    const radar = this.root.querySelector('#lane-radar') as HTMLElement | null;
    radar?.addEventListener('click', (e) => {
      const rect = radar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const worldX = -MAP.halfLength + ratio * MAP.halfLength * 2;
      this.cb.onMinimapClick(worldX);
    });

    // Practice buttons
    if (sim.mode === 'practice') {
      const bindP = (id: string, fn: () => void) => this.root.querySelector(id)?.addEventListener('click', fn);
      bindP('#pp-dl-log', () => sim.logger.triggerJsonDownload());
      bindP('#pp-reset-build', () => {
        sim.resetPracticeBuild();
        this.lastShopHash = '';
      });
      bindP('#pp-reset-cd', () => sim.resetPracticeCooldowns());
      bindP('#pp-spawn-assault', () => sim.spawnPracticeDrone('assault'));
      bindP('#pp-spawn-ranged', () => sim.spawnPracticeDrone('ranged'));
      bindP('#pp-spawn-siege', () => sim.spawnPracticeDrone('siege'));
      bindP('#pp-spawn-wave', () => sim.spawnPracticeWave());
      bindP('#pp-spawn-dummy', () => sim.spawnPracticeDummy());
      bindP('#pp-toggle-bot', () => {
        sim.practiceBotEnabled = !sim.practiceBotEnabled;
        const b = this.root.querySelector('#pp-toggle-bot');
        if (b) b.textContent = `Bot-Gegner: ${sim.practiceBotEnabled ? 'EIN' : 'AUS'}`;
      });
    }
  }

  public setShopOpen(open: boolean): void {
    this.shopOpen = open;
    this.elShop?.classList.toggle('open', open);
    if (open) this.lastShopHash = '';
  }

  public setPaused(paused: boolean): void {
    this.elPause?.classList.toggle('open', paused);
  }

  public update(sim: GameSimulation): void {
    if (this.screen !== 'playing' || !this.elHud) return;
    const now = performance.now();
    // Throttle HUD DOM updates to ~15 Hz for ultra-low frame times (<1ms) while feeling instantaneous
    if (now - this.lastHudTick < 65 && !sim.ended) return;
    this.lastHudTick = now;

    const p = sim.operatives.player;
    const st = p.stats;

    // 1. Top clock & KDA
    const clockEl = this.root.querySelector('#hud-clock');
    if (clockEl) clockEl.textContent = fmtTime(sim.time);
    const kdaEl = this.root.querySelector('#hud-kda');
    if (kdaEl) kdaEl.textContent = `${p.kills} Kills · ${p.deaths} Tode · ${p.droneLastHits} Drones`;

    // 2. Structure pills of both sides
    for (const s of sim.structures) {
      const pill = this.root.querySelector(`.struct-pill[data-st="${s.actorId}"]`) as HTMLElement | null;
      if (!pill) continue;
      pill.classList.toggle('dead', !s.alive);
      pill.classList.toggle('vuln', s.alive && s.vulnerable);
      pill.classList.toggle('locked', s.alive && !s.vulnerable);
      const fill = pill.querySelector('.sp-bar i') as HTMLElement | null;
      if (fill) fill.style.width = `${s.alive ? Math.round((s.integrity / s.maxIntegrity) * 100) : 0}%`;
    }

    // 3. 1D Lane Radar dots
    const radarEnt = this.root.querySelector('#radar-entities');
    if (radarEnt) {
      const toPct = (x: number) => ((x + MAP.halfLength) / (MAP.halfLength * 2)) * 100;
      let html = '';
      for (const s of sim.structures) {
        if (!s.alive) continue;
        html += `<i class="rd rd-struct side-${s.side} ${s.kind}" style="left:${toPct(s.x).toFixed(1)}%"></i>`;
      }
      for (const d of sim.drones) {
        if (!d.alive) continue;
        html += `<i class="rd rd-drone side-${d.side}" style="left:${toPct(d.x).toFixed(1)}%"></i>`;
      }
      if (p.alive) {
        html += `<i class="rd rd-op side-player" style="left:${toPct(p.x).toFixed(1)}%"></i>`;
      }
      if (sim.operatives.bot.alive) {
        html += `<i class="rd rd-op side-bot" style="left:${toPct(sim.operatives.bot.x).toFixed(1)}%"></i>`;
      }
      radarEnt.innerHTML = html;
    }

    // 4. Integrity & Bandwidth bars + Stats grid
    const hpFill = this.root.querySelector('#hud-hp-fill') as HTMLElement | null;
    const shFill = this.root.querySelector('#hud-sh-fill') as HTMLElement | null;
    const hpVal = this.root.querySelector('#hud-hp-val');
    if (hpFill) hpFill.style.width = `${Math.max(0, Math.min(100, (p.integrity / st.maxIntegrity) * 100))}%`;
    if (shFill) {
      const shPct = p.shield ? Math.min(100, (p.shield.amount / st.maxIntegrity) * 100) : 0;
      shFill.style.width = `${shPct}%`;
    }
    if (hpVal) {
      const shTxt = p.shield && p.shield.amount > 1 ? ` (+${Math.round(p.shield.amount)} Schild)` : '';
      hpVal.textContent = `${Math.ceil(p.integrity)} / ${Math.round(st.maxIntegrity)}${shTxt}  (+${st.integrityRegen.toFixed(1)}/s)`;
    }

    const bwFill = this.root.querySelector('#hud-bw-fill') as HTMLElement | null;
    const bwVal = this.root.querySelector('#hud-bw-val');
    if (bwFill) bwFill.style.width = `${Math.max(0, Math.min(100, (p.bandwidth / st.maxBandwidth) * 100))}%`;
    if (bwVal) {
      bwVal.textContent = `${Math.floor(p.bandwidth)} / ${Math.round(st.maxBandwidth)}  (+${st.bandwidthRegen.toFixed(1)}/s)`;
    }

    const statsEl = this.root.querySelector('#stats-grid');
    if (statsEl) {
      statsEl.innerHTML = `
        <div><span>Weapon Power</span><b>${Math.round(st.weaponPower)}</b></div>
        <div><span>Compute</span><b>${Math.round(st.compute)}</b></div>
        <div><span>Plating</span><b>${Math.round(st.plating)}</b></div>
        <div><span>Firewall</span><b>${Math.round(st.firewall)}</b></div>
        <div><span>Fire Rate</span><b>${st.fireRate.toFixed(2)}/s</b></div>
        <div><span>Mobility</span><b>${st.mobility.toFixed(1)}</b></div>
        <div><span>Reichweite</span><b>${st.attackRange.toFixed(1)}m</b></div>
        <div><span>Override</span><b class="ov-val">${st.overrideBonusFlat > 0 ? `+${Math.round(st.overrideBonusFlat)}` : '0'}</b></div>
      `;
    }

    const dot = this.root.querySelector('#op-status-dot');
    if (dot) dot.className = `op-status-dot ${p.alive ? 'alive' : 'dead'}`;

    // 5. Owned Augments mini-strip
    const augStrip = this.root.querySelector('#augments-strip');
    if (augStrip) {
      const owned = AUGMENTS.filter((a) => (p.augments[a.id] || 0) > 0);
      augStrip.innerHTML =
        owned.length === 0
          ? `<span class="aug-empty">Noch keine Augments gekauft [P]</span>`
          : owned
              .map(
                (a) =>
                  `<div class="aug-mini" title="${a.name} Stufe ${p.augments[a.id]}"><img src="${a.icon}" alt="${a.name}" /><span>T${p.augments[a.id]}</span></div>`
              )
              .join('');
    }

    // 6. Program Bar (cooldowns, tiers, bandwidth affordability)
    for (const prog of PROGRAMS) {
      const slot = this.root.querySelector(`.prog-slot[data-pid="${prog.id}"]`) as HTMLElement | null;
      if (!slot) continue;
      const tier = p.programs[prog.id] || 0;
      const cd = p.cooldowns[prog.id] || 0;
      const cost = tier >= 1 ? prog.tiers[tier - 1].bandwidthCost : 0;
      const oom = tier >= 1 && p.bandwidth < cost;
      slot.classList.toggle('locked', tier === 0);
      slot.classList.toggle('on-cd', tier >= 1 && cd > 0.05);
      slot.classList.toggle('oom', oom);

      const costEl = slot.querySelector('.prog-cost');
      if (costEl) costEl.textContent = tier >= 1 ? `${cost} BW` : '';

      const pips = slot.querySelectorAll('.pip');
      pips.forEach((pip, idx) => pip.classList.toggle('lit', idx < tier));

      const cdEl = slot.querySelector('.prog-cd') as HTMLElement | null;
      if (cdEl) {
        if (tier >= 1 && cd > 0.05) {
          cdEl.textContent = cd >= 1 ? `${cd.toFixed(0)}s` : `${cd.toFixed(1)}s`;
          cdEl.style.display = 'flex';
        } else {
          cdEl.style.display = 'none';
        }
      }
    }

    // 7. Credits & Base shop status
    const crEl = this.root.querySelector('#hud-credits');
    if (crEl) crEl.textContent = sim.mode === 'practice' ? '∞' : `${Math.floor(p.credits)}`;
    const baseEl = this.root.querySelector('#hud-base-status');
    const canBuy = sim.canBuyNow('player').ok;
    if (baseEl) {
      baseEl.textContent =
        sim.mode === 'practice'
          ? 'TRAINING · SHOP AKTIV'
          : !p.alive
            ? 'TOT · SHOP AKTIV'
            : sim.isInOwnBase(p)
              ? 'BASIS · SHOP AKTIV'
              : 'AUSSERHALB DER BASIS';
      baseEl.className = `base-status ${canBuy ? 'active' : 'inactive'}`;
    }

    // 8. Uplink Channel Bar
    if (this.elUplinkBar) {
      if (p.alive && p.uplink) {
        this.elUplinkBar.classList.add('visible');
        const pct = Math.min(100, (p.uplink.elapsed / p.uplink.duration) * 100);
        const rem = Math.max(0, p.uplink.duration - p.uplink.elapsed);
        const lbl = this.root.querySelector('#uc-label');
        const fl = this.root.querySelector('#uc-fill') as HTMLElement | null;
        if (lbl) lbl.textContent = `UPLINK STUFE ${p.uplink.tier} · TELEPORT IN ${rem.toFixed(1)} s`;
        if (fl) fl.style.width = `${pct}%`;
      } else {
        this.elUplinkBar.classList.remove('visible');
      }
    }

    // 9. Shop Grid (re-render only when affordability/tiers/tab change!)
    if (this.shopOpen) {
      this.updateShopView(sim);
    }

    // 10. Respawn Timer & Death Recap Overlay
    this.updateDeathOverlay(sim);

    // 11. Practice Live Damage Feed
    if (sim.mode === 'practice') {
      const topId = sim.practiceDamageFeed[0]?.id ?? -1;
      if (topId !== this.lastPracticeFeedId) {
        this.lastPracticeFeedId = topId;
        const feedEl = this.root.querySelector('#pp-feed');
        if (feedEl) {
          feedEl.innerHTML =
            sim.practiceDamageFeed.length === 0
              ? `<div class="pp-empty">Greife ein Ziel an, um den Schaden nach Typ zu prüfen.</div>`
              : sim.practiceDamageFeed
                  .map(
                    (e) => `
                <div class="pp-row">
                  <span class="dmg-pill dmg-${e.damageType}">${e.damageType.toUpperCase()}</span>
                  <span class="pp-src">${e.sourceLabel} → ${e.targetLabel}</span>
                  <b class="pp-amt">${e.finalAmount}</b>
                </div>
              `
                  )
                  .join('');
        }
      }
    }

    // 12. Match End Screen
    if (sim.ended && !this.lastEndRendered) {
      this.lastEndRendered = true;
      this.setShopOpen(false);
      this.renderEndScreen(sim);
    }
  }

  private updateShopView(sim: GameSimulation): void {
    const p = sim.operatives.player;
    const buyCheck = sim.canBuyNow('player');
    const hash = `${this.shopTab}|${Math.floor(p.credits)}|${buyCheck.ok}|${JSON.stringify(p.augments)}|${JSON.stringify(p.programs)}`;
    if (hash === this.lastShopHash) return;
    this.lastShopHash = hash;

    const crEl = this.root.querySelector('#shop-credits');
    if (crEl) crEl.textContent = sim.mode === 'practice' ? '∞' : `${Math.floor(p.credits)}`;
    const eligEl = this.root.querySelector('#shop-eligibility');
    if (eligEl) {
      eligEl.textContent = buyCheck.ok
        ? sim.mode === 'practice'
          ? 'Trainingsmodus: Unbegrenzte Credits – kaufe jedes Augment und Program.'
          : !p.alive
            ? 'Operative wartet auf Respawn – Einkauf im Shop verfügbar.'
            : 'In eigener Basis – Einkauf im Shop verfügbar.'
        : '⚠ Du bist außerhalb deiner Basis. Kehre zurück oder nutze Uplink [B], um einzukaufen.';
      eligEl.className = `shop-sub ${buyCheck.ok ? 'ok' : 'warn'}`;
    }

    const items: ShopItemConfig[] =
      this.shopTab === 'augment'
        ? AUGMENTS
        : this.shopTab === 'program'
          ? PROGRAMS
          : [...PROGRAMS, ...AUGMENTS];

    const grid = this.root.querySelector('#shop-grid');
    if (!grid) return;

    grid.innerHTML = items
      .map((item) => {
        const st = sim.getItemPurchaseState('player', item.id);
        const tierObj = st.nextTier ? item.tiers[st.nextTier - 1] : item.tiers[2];
        const keyBadge = item.category === 'program' ? `<span class="sc-key">${item.key}</span>` : '';
        const catTag = item.category === 'program' ? 'PROGRAM' : 'AUGMENT';
        const btnLabel =
          st.ownedTier >= 3
            ? 'MAX. STUFE'
            : st.canBuy
              ? `KAUFEN · ${st.price} Cr`
              : `${st.price} Cr · ${st.reason}`;

        const progMeta =
          item.category === 'program'
            ? `<div class="sc-meta">Bandwidth: ${(tierObj as (typeof PROGRAMS)[0]['tiers'][0]).bandwidthCost} · CD: ${(tierObj as (typeof PROGRAMS)[0]['tiers'][0]).cooldown}s</div>`
            : '';

        return `
          <div class="shop-card ${st.canBuy ? 'buyable' : 'disabled'} ${st.ownedTier >= 3 ? 'maxed' : ''}" style="--accent:${item.accentColor}">
            <div class="sc-top">
              <div class="sc-icon-wrap">
                <img src="${item.icon}" alt="${item.name}" />
                ${keyBadge}
              </div>
              <div class="sc-head">
                <div class="sc-cat">${catTag} · STUFE ${st.ownedTier}/3</div>
                <div class="sc-name">${item.name}</div>
                <div class="sc-sub">${item.subtitle}</div>
              </div>
            </div>
            <div class="sc-desc">${st.ownedTier >= 3 ? `Aktiv (Stufe III): ${tierObj.summary}` : `Stufe ${st.nextTier}: ${tierObj.summary}`}</div>
            ${progMeta}
            <div class="sc-tiers">
              ${item.tiers
                .map(
                  (t) =>
                    `<span class="t-pill ${st.ownedTier >= t.tier ? 'owned' : st.nextTier === t.tier ? 'next' : ''}">T${t.tier}: ${t.price}</span>`
                )
                .join('')}
            </div>
            <button class="sc-buy-btn" data-buy="${item.id}" ${st.canBuy ? '' : 'disabled'}>${btnLabel}</button>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.sc-buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.buy!;
        this.cb.onBuyItem(id);
        this.lastShopHash = '';
      });
    });
  }

  private updateDeathOverlay(sim: GameSimulation): void {
    if (!this.elDeath) return;
    const p = sim.operatives.player;
    if (p.alive || sim.ended) {
      if (this.lastDeathKey !== 'alive') {
        this.lastDeathKey = 'alive';
        this.elDeath.classList.remove('open');
        this.elDeath.innerHTML = '';
      }
      return;
    }

    const recap = p.lastDeathRecap;
    const key = `dead|${recap?.diedAt ?? 0}|${Math.ceil(p.respawnTimer * 5)}`;
    if (key === this.lastDeathKey) return;
    this.lastDeathKey = key;

    this.elDeath.classList.add('open');

    const attackerBars = recap
      ? recap.byAttacker
          .map((a) => {
            const kPct = a.total > 0 ? (a.byType.kinetic / a.total) * 100 : 0;
            const tPct = a.total > 0 ? (a.byType.tech / a.total) * 100 : 0;
            const oPct = a.total > 0 ? (a.byType.override / a.total) * 100 : 0;
            return `
              <div class="dr-attacker">
                <div class="dr-att-head">
                  <span>${a.attackerLabel}</span>
                  <b>${Math.round(a.total)} Schaden (${Math.round(a.pct)} %)</b>
                </div>
                <div class="dr-att-bar">
                  <i class="seg-kinetic" style="width:${kPct}%"></i>
                  <i class="seg-tech" style="width:${tPct}%"></i>
                  <i class="seg-override" style="width:${oPct}%"></i>
                </div>
              </div>
            `;
          })
          .join('')
      : '';

    const hitRows = recap
      ? recap.records
          .slice(-14)
          .map(
            (r, idx) => `
          <tr>
            <td>#${idx + 1}</td>
            <td>${r.attackerLabel}</td>
            <td>${r.sourceLabel}</td>
            <td><span class="dmg-pill dmg-${r.damageType}">${r.damageType.toUpperCase()}</span></td>
            <td class="num">${Math.round(r.amount)}</td>
          </tr>
        `
          )
          .join('')
      : '';

    this.elDeath.innerHTML = `
      <div class="death-card">
        <div class="death-top">
          <div>
            <div class="death-title">OPERATIVE AUSGESCHALTET</div>
            <div class="death-sub">Wiedereinstieg in der Basis in <b>${p.respawnTimer.toFixed(1)} s</b> · Einkauf im Shop [P] ist aktiv!</div>
          </div>
          <button class="btn-secondary small" id="btn-death-shop">Shop öffnen [P]</button>
        </div>

        <div class="recap-section">
          <div class="recap-head">
            <h3>SCHADENSBERICHT (DEATH RECAP)</h3>
            <span>Gesamtschaden: <b>${Math.round(recap?.totalDamage || 0)}</b> in ${(recap?.windowSeconds || 0).toFixed(1)} s</span>
          </div>
          <div class="dr-attackers">${attackerBars}</div>
          <div class="dr-table-wrap">
            <table class="dr-table">
              <thead>
                <tr>
                  <th>Reihenfolge</th>
                  <th>Angreifer</th>
                  <th>Quelle / Program</th>
                  <th>Schadenstyp</th>
                  <th class="num">Schaden</th>
                </tr>
              </thead>
              <tbody>${hitRows}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    this.elDeath.querySelector('#btn-death-shop')?.addEventListener('click', () => {
      this.cb.onToggleShop();
    });
  }

  private renderEndScreen(sim: GameSimulation): void {
    if (!this.elEnd) return;
    const isWin = sim.winner === 'player';
    const p = sim.operatives.player;
    const b = sim.operatives.bot;
    const botNodesDown = sim.structures.filter((s) => s.side === 'bot' && s.kind === 'node' && !s.alive).length;
    const playerNodesDown = sim.structures.filter((s) => s.side === 'player' && s.kind === 'node' && !s.alive).length;

    this.elEnd.classList.add('open');
    this.elEnd.innerHTML = `
      <div class="end-card ${isWin ? 'victory' : 'defeat'}">
        <div class="end-badge">${isWin ? 'SEKTOR GESICHERT' : 'SYSTEMVERSAGEN'}</div>
        <h1>${isWin ? 'SIEG' : 'NIEDERLAGE'}</h1>
        <p class="end-sub">
          ${isWin ? 'Der feindliche Core wurde zerstört. Dein Operative dominiert Sektor Null.' : 'Dein Core wurde zerstört. Der gegnerische Operative gewinnt das Gefecht.'}
        </p>

        <div class="end-summary-grid">
          <div class="es-stat"><span>Match-Dauer</span><b>${fmtTime(sim.time)}</b></div>
          <div class="es-stat"><span>Sieger</span><b>${isWin ? 'Dein Operative' : 'Gegnerischer Operative (Bot)'}</b></div>
          <div class="es-stat"><span>Deine Kills / Tode</span><b>${p.kills} / ${p.deaths}</b></div>
          <div class="es-stat"><span>Bot Kills / Tode</span><b>${b.kills} / ${b.deaths}</b></div>
          <div class="es-stat"><span>Drone Last-Hits</span><b>${p.droneLastHits} (Bot: ${b.droneLastHits})</b></div>
          <div class="es-stat"><span>Zerstörte Defense Nodes</span><b>${botNodesDown} / 3 (Verloren: ${playerNodesDown})</b></div>
          <div class="es-stat"><span>Verdiente Credits</span><b>${Math.round(p.totalCreditsEarned)} Cr</b></div>
          <div class="es-stat"><span>Protokollierte Ereignisse</span><b>${sim.logger.getEventCount()}</b></div>
        </div>

        <div class="end-actions">
          <button class="btn-primary" id="btn-end-download">⬇ Ereignisprotokoll herunterladen (JSON)</button>
          <button class="btn-secondary" id="btn-end-rematch">Neues Gefecht</button>
          <button class="btn-ghost" id="btn-end-menu">Zum Hauptmenü</button>
        </div>
      </div>
    `;

    this.elEnd.querySelector('#btn-end-download')?.addEventListener('click', () => {
      sim.logger.triggerJsonDownload();
    });
    this.elEnd.querySelector('#btn-end-rematch')?.addEventListener('click', () => {
      this.cb.onRestart();
    });
    this.elEnd.querySelector('#btn-end-menu')?.addEventListener('click', () => {
      this.cb.onReturnToMenu();
    });
  }
}
