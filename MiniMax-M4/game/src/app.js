// NAHT — the application: start-up and loading, the main loop, and everything around a match
// (menu, pause, settings, end screen). The match itself lives in game/match.js.
import * as THREE from 'three';
import { Assets } from './render/assets.js';
import { SceneView } from './render/scene.js';
import { EntityLayer } from './render/entities.js';
import { FxLayer } from './render/fx.js';
import { AimLayer } from './render/aim.js';
import { AudioManager } from './audio/audio.js';
import { Input } from './input/input.js';
import { Hud } from './ui/hud.js';
import { Screens } from './ui/screens.js';
import { Match } from './game/match.js';
import { loadSettings, saveSettings } from './settings.js';
import { TEAM_PLAYER } from './config.js';

const PERF_FRAMES = 3600;

export class App {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.settings = loadSettings();
    this.params = new URLSearchParams(window.location.search);
    this.assets = new Assets();
    this.audio = new AudioManager(this.settings);
    this.shop = null;
    this.view = null;
    this.entities = null;
    this.fx = null;
    this.aim = null;
    this.hud = null;
    this.input = null;
    this.match = null;
    this.paused = false;
    this.helpPaused = false;
    this.ready = false;
    this.lastMode = 'match';
    // frame times of the last minute (milliseconds), for the performance check
    this.perf = { times: new Float32Array(PERF_FRAMES), n: 0, last: 0 };
  }

  // ------------------------------------------------------------------ start-up
  async boot() {
    this.screens = new Screens(this.ui, this.assets, this.settings, {
      startMatch: () => this.start('match'),
      startPractice: () => this.start('practice'),
      settingsChanged: (key) => this.applySetting(key),
      resume: () => this.resume(),
      restart: () => this.start(this.lastMode),
      toMenu: () => this.toMenu(),
      downloadLog: () => { if (this.match) this.match.downloadLog(); },
      helpClosed: () => { if (this.helpPaused) { this.helpPaused = false; this.paused = false; } }
    });
    this.screens.show('loading');
    this.screens.setLoading(0.1, 'Lade Titelbild und Musik …');

    // Browsers only allow sound after a gesture; the first click or key press anywhere starts it.
    const unlock = () => this.unlockAudio();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);

    try {
      this.shop = await (await fetch(this.assets.url('src/data/shop.json'))).json();
      await this.assets.loadEssential();
    } catch (e) {
      this.fail(e);
      return;
    }
    this.screens.setTitle(this.assets.images.title);
    await this.decodeAudio(['music_menu']);
    this.screens.showMenu();
    this.screens.setReady(0);
    this.audio.playMusic('menu', { fade: 2 });
    this.loadEverythingElse();
  }

  async loadEverythingElse() {
    try {
      await this.assets.loadRest((p) => this.screens.setReady(p * 0.85));
      await this.decodeAudio(Object.keys(this.assets.audio), (p) => this.screens.setReady(0.85 + p * 0.1));
      this.buildWorld();
      this.screens.setReady(1);
      this.ready = true;
      const auto = this.params.get('autostart');
      if (auto) this.start(auto === 'practice' ? 'practice' : 'match');
    } catch (e) {
      this.fail(e);
    }
  }

  fail(e) {
    console.error(e);
    this.screens.showError(String(e && e.message ? e.message : e));
  }

  // Decoding happens before the first gesture, so it uses an offline context; the buffers then play on the live one.
  async decodeAudio(ids, onProgress) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) {
      const map = {};
      for (const id of ids) map[id] = this.assets.audio[id];
      await this.audio.decodeAll(map, onProgress);
      return;
    }
    const off = new OAC(2, 1, 48000);
    let next = 0, done = 0;
    const worker = async () => {
      while (next < ids.length) {
        const id = ids[next++];
        const data = this.assets.audio[id];
        if (data) {
          try { this.audio.buffers.set(id, await off.decodeAudioData(data.slice(0))); }
          catch (err) { this.audio.failed.push(id); }
          this.assets.audio[id] = null;
        }
        done++;
        if (onProgress) onProgress(done / ids.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  unlockAudio() {
    const a = this.audio;
    const c = a.ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    if (a.pendingMusic) {
      const p = a.pendingMusic;
      a.pendingMusic = null;
      a.playMusic(p.id, p);
    }
    if (this.match && this.match.state !== 'ended') a.startLoop('amb_lane', 0.55);
  }

  buildWorld() {
    this.view = new SceneView(this.canvas, this.assets);
    this.entities = new EntityLayer(this.view, this.assets);
    const floatRoot = document.createElement('div');
    floatRoot.className = 'float-root';
    this.ui.appendChild(floatRoot);
    this.fx = new FxLayer(this.view, this.entities, floatRoot);
    this.aim = new AimLayer(this.view);
    this.hud = new Hud(this.ui, this.assets, this.shop, {
      shop: () => this.toggleShop(),
      buy: (id) => { if (this.match) this.match.buy(id); },
      practice: (action) => this.practice(action)
    });
    this.hud.view = this.view;
    const live = () => this.match;
    this.input = new Input(this.canvas, {
      gesture: () => this.unlockAudio(),
      pick: (x, y) => { const m = live(); return m ? m.pick(x, y) : null; },
      ground: (x, y) => { const m = live(); return m ? m.groundAt(x, y) : null; },
      attack: (t) => { const m = live(); if (m) m.attack(t); },
      move: (p) => { const m = live(); if (m) m.move(p); },
      attackMove: (p) => { const m = live(); if (m) m.attackMove(p); },
      aimStart: (id) => { const m = live(); if (m) m.aim = id; },
      aimEnd: () => { const m = live(); if (m) m.aim = null; },
      program: (id, p) => { const m = live(); if (m) m.program(id, p); },
      owns: (id) => { const m = live(); return !!(m && m.world.canCast(m.player, id).ok); },
      denied: (id) => {
        const m = live();
        if (!m) return;
        this.hud.toast(m.world.canCast(m.player, id).reason, 'bad');
        this.audio.ui('purchase_denied');
      },
      shop: () => this.toggleShop(),
      stop: () => { const m = live(); if (m) m.stop(); },
      snap: () => this.setCameraLock(true),
      lock: () => this.setCameraLock(!this.settings.cameraLock),
      help: () => this.showHelp(),
      escape: () => this.escape(),
      zoom: (dir) => this.view.setZoom(this.view.cam.zoom + dir * 0.1),
      pan: (dx, dz) => { this.setCameraLock(false); this.view.pan(dx, dz); }
    }, () => this.settings);

    for (const key of ['bloom', 'shadows', 'cameraLock']) this.applySetting(key, false);
    window.addEventListener('resize', () => this.view.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.match && this.match.state === 'playing' && !this.paused) this.pause();
    });
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.screens.showError('Der Grafikkontext wurde verloren. Lade die Seite neu.');
    });
    requestAnimationFrame((t) => this.loop(t));
  }

  // ------------------------------------------------------------------ settings
  applySetting(key, save = true) {
    if (save) saveSettings(this.settings);
    const s = this.settings;
    switch (key) {
      case 'music': case 'sfx': case 'voice': this.audio.applyVolumes(); break;
      case 'bloom': if (this.view) this.view.setBloom(s.bloom); break;
      case 'shadows': if (this.view) this.view.setShadows(s.shadows); break;
      case 'cameraLock': if (this.view) this.view.cam.locked = s.cameraLock; break;
      default: break;
    }
  }

  setCameraLock(on) {
    this.settings.cameraLock = on;
    this.view.cam.locked = on;
    saveSettings(this.settings);
    this.screens.syncSettings();
  }

  // ------------------------------------------------------------------ match flow
  start(mode) {
    if (!this.ready) return;
    this.disposeMatch();
    this.lastMode = mode;
    this.screens.hideAll();
    const p = this.params;
    const match = new Match(this, {
      mode,
      difficulty: p.get('difficulty') || this.settings.difficulty,
      seed: p.has('seed') ? Number(p.get('seed')) : (Math.random() * 0x7fffffff) | 0,
      speed: p.has('speed') ? Math.max(0.1, Number(p.get('speed')) || 1) : 1,
      autoplay: p.get('autoplay') || null,
      passive: p.has('passive')
    });
    this.match = match;
    this.paused = false;
    this.entities.attach(match.world, TEAM_PLAYER);
    this.fx.clear();
    this.aim.hide();
    this.view.resize();
    this.view.cam.locked = true;
    this.view.cam.rate = 9;
    this.view.cam.intro = null;
    const op = match.player;
    this.view.snapTo(op.x, op.z);
    if (mode === 'match') {
      // fly in from a close look at the player's Operative
      this.view.startIntro(new THREE.Vector3(op.x + 5.2, 2.3, op.z + 5.6), new THREE.Vector3(op.x, 1.35, op.z), match.introT);
    }
    this.entities.barsVisible = mode !== 'match';
    this.hud.show(mode);
    match.start();
  }

  disposeMatch() {
    if (!this.match) return;
    this.input.setEnabled(false);
    this.audio.stopAll();
    this.audio.stopMusic(0.6);
    this.entities.detach();
    this.fx.clear();
    this.aim.hide();
    this.hud.hide();
    this.match = null;
    this.paused = false;
    this.helpPaused = false;
  }

  toMenu() {
    this.disposeMatch();
    this.screens.showMenu();
    this.audio.playMusic('menu', { fade: 1.5 });
  }

  showEnd(world) {
    this.input.setEnabled(false);
    this.hud.hide();
    this.audio.stopLoop('amb_lane', 1.5);
    this.screens.showEnd(world);
  }

  pause() {
    if (!this.match || this.paused) return;
    this.paused = true;
    this.input.setEnabled(false);
    this.audio.ui('pause');
    this.screens.showPause();
  }

  resume() {
    if (!this.match) return;
    this.paused = false;
    this.screens.hideAll();
    if (this.match.state === 'playing') this.input.setEnabled(true);
  }

  showHelp() {
    if (this.match && !this.paused) {
      this.helpPaused = true;
      this.paused = true;
      this.input.setEnabled(false);
    }
    this.screens.showHelp();
  }

  escape() {
    if (this.screens.current === 'help') { this.screens.hideHelp(); return; }
    if (!this.match || this.match.state !== 'playing') return;
    if (this.paused) this.resume();
    else this.pause();
  }

  toggleShop() {
    const m = this.match;
    if (!m || m.state !== 'playing') return;
    const open = !this.hud.shopOpen;
    this.hud.setShopOpen(open);
    if (open) this.hud.renderShop(m.world, m.player, m.mode === 'practice');
    this.audio.ui(open ? 'ui_open' : 'ui_close');
  }

  practice(action) {
    if (action === 'menu') { this.toMenu(); return; }
    if (!this.match) return;
    this.audio.ui('ui_click');
    this.match.practice(action);
  }

  // ------------------------------------------------------------------ main loop
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const raw = this.perf.last ? (now - this.perf.last) / 1000 : 1 / 60;
    this.perf.last = now;
    if (raw > 0 && raw < 1) { this.perf.times[this.perf.n % PERF_FRAMES] = raw * 1000; this.perf.n++; }
    const dt = Math.min(raw, 0.1);
    const m = this.match;
    if (!m) return;
    this.input.update(dt);
    m.frame(dt);
    const alpha = m.alpha();
    const vdt = this.paused ? 0 : dt;
    this.entities.sync(m.world, alpha, vdt, this.view.time);
    this.fx.update(m.world, alpha, vdt, this.view.time);
    this.hud.update(m, dt);
    this.view.render(vdt);
  }
}
