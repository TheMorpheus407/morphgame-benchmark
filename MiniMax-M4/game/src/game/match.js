// NAHT — one match (or practice session): owns the simulation and the bot, steps them at a fixed 60 Hz and
// turns simulation events into effects, sound, interface messages and practice statistics.
import { World } from '../sim/world.js';
import { Bot } from '../sim/bot.js';
import { MAP, TEAM_PLAYER, TEAM_BOT } from '../config.js';

const STEP = 1 / 60;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SLOT = { outer: 'äußere', middle: 'mittlere', inner: 'innere' };
const SLOT_LONG = { outer: 'Der äußere Defense Node', middle: 'Der mittlere Defense Node', inner: 'Der innere Defense Node' };
const K = '<b class="k">Kobalt</b>', C = '<b class="c">Kupfer</b>';
const T3 = new Set(['prog_bolt', 'prog_dash', 'prog_shield', 'prog_jam', 'prog_zone']);

export class Match {
  constructor(app, opts) {
    this.app = app;
    this.mode = opts.mode || 'match';
    this.difficulty = opts.difficulty || 'normal';
    this.speed = opts.speed || 1;
    this.world = new World({ mode: this.mode, shop: app.shop, seed: opts.seed, startedAt: new Date().toISOString() });
    this.player = this.world.ops[TEAM_PLAYER];
    this.bot = this.mode === 'practice' ? null : new Bot(this.world, TEAM_BOT, { skill: this.difficulty });
    this.auto = opts.autoplay ? new Bot(this.world, TEAM_PLAYER, { skill: opts.autoplay }) : null;
    this.passive = !!opts.passive;
    this.state = 'intro';
    this.introT = this.mode === 'practice' ? 0 : 3.6;
    this.acc = 0;
    this.endT = 0;
    this.lowT = 0;
    this.lowSaid = false;
    this.hover = null;
    this.aim = null;
    this.aimPoint = { x: 0, z: 0 };
    this.ground = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
    this.screen = { x: 0, y: 0, visible: false };
    this.practiceStats = { total: { kinetic: 0, tech: 0, override: 0 }, last: null, recent: [] };
    this.frameNo = 0;
    if (this.mode === 'practice') this.world.practiceSpawnDummy();
  }

  start() {
    const a = this.app;
    a.audio.stopMusic(0.6);
    a.audio.playMusic('match', { fade: 1.5 });
    a.audio.startLoop('amb_lane', 0.55);
    if (this.mode === 'match') {
      a.audio.playSfx('match_start');
      a.audio.playVoice('match_start', { priority: 3 });
      a.hud.announce('Die Naht ist offen', 'Der Kampf beginnt', 'start', 3.2);
    } else {
      a.hud.announce('Übung', 'Unbegrenzte Credits, Kaufen überall', 'start', 2.6);
    }
    if (this.introT <= 0) this.begin();
  }

  begin() {
    this.state = 'playing';
    this.app.entities.barsVisible = true;
    this.app.input.setEnabled(true);
  }

  alpha() { return this.state === 'playing' ? clamp(this.acc / STEP, 0, 1) : 1; }

  practiceDps() {
    const t = this.world.time;
    const r = this.practiceStats.recent;
    while (r.length && t - r[0].t > 5) r.shift();
    let sum = 0;
    for (const e of r) sum += e.amount;
    return sum / 5;
  }

  // ------------------------------------------------------------------ simulation
  step() {
    if (this.bot) this.bot.update(STEP);
    if (this.auto && !this.passive) this.auto.update(STEP);
    this.world.step(STEP);
  }

  frame(dt) {
    const w = this.world;
    const app = this.app;
    this.frameNo++;
    if (this.state === 'intro') {
      this.introT -= dt;
      if (this.introT <= 0) this.begin();
    } else if (this.state === 'playing' && !app.paused) {
      this.acc += dt * this.speed;
      const maxSteps = this.speed > 1 ? 400 : 6;
      let n = 0;
      while (this.acc >= STEP && n < maxSteps && !w.ended) { this.step(); this.acc -= STEP; n++; }
      if (n >= maxSteps) this.acc = 0;
      if (w.ended) this.finish();
    } else if (this.state === 'ended') {
      this.endT -= dt;
      if (this.endT <= 0 && !this.endShown) { this.endShown = true; app.showEnd(w); }
    }

    for (const ev of w.fx) this.onFx(ev);
    w.fx.length = 0;

    if (this.state === 'playing' && !app.paused) {
      // low Integrity warning
      const p = this.player;
      const low = p.alive && p.hp / p.stats.integrity < 0.25 && this.mode === 'match';
      if (low) {
        this.lowT -= dt;
        if (this.lowT <= 0) { this.lowT = 1.25; app.audio.playSfx('low_integrity', { gain: 0.8, minGap: 0.5 }); }
        if (!this.lowSaid) { this.lowSaid = true; app.audio.playVoice('low_integrity', { priority: 1 }); app.hud.announce('Integrität kritisch', '', 'bad small', 2); }
      } else {
        this.lowT = 0;
        if (!p.alive || p.hp / p.stats.integrity > 0.4) this.lowSaid = false;
      }
      if (this.frameNo % 3 === 0) {
        this.hover = app.input.mouse.inside ? this.pick(app.input.mouse.x, app.input.mouse.y) : null;
        app.canvas.style.cursor = this.hover ? 'crosshair' : 'default';
      }
    }

    // camera and listener follow the Operative
    const view = app.view;
    const pv = app.entities.ops[0];
    if (pv) view.cam.follow = pv.group.position;
    app.audio.listener.x = view.cam.focus.x;
    app.audio.listener.z = view.cam.focus.z;

    // aim indicator
    if (this.aim && this.state === 'playing') {
      const p = this.player;
      const params = this.world.programParams(p, this.aim);
      const m = app.input.mouse;
      const g = view.screenToGround(m.x, m.y, this.ground);
      if (params && g && p.alive) app.aim.set(p, this.aim, params, g.x, g.z);
      else app.aim.hide();
    } else {
      app.aim.hide();
    }
  }

  finish() {
    const w = this.world;
    const app = this.app;
    this.state = 'ended';
    this.endT = 3.4;
    this.endShown = false;
    app.input.setEnabled(false);
    app.hud.setShopOpen(false);
    app.hud.hideRecap();
    const win = w.winner === TEAM_PLAYER;
    const core = w.structures.find((s) => s.type === 'core' && s.team !== w.winner);
    if (core) { app.view.cam.locked = false; app.view.cam.target.set(core.x, 0, core.z * 0.55 - 0.8); app.view.cam.rate = 5.5; }
    app.audio.stopVoice();
    app.audio.playVoice(win ? 'victory' : 'defeat', { priority: 5, interrupt: true });
    app.audio.stopMusic(1.2);
    app.audio.playMusic(win ? 'victory' : 'defeat', { loop: false, fade: 0.8 });
    app.hud.announce(win ? 'Sieg für Kobalt' : 'Niederlage', win ? 'Der Core von Kupfer ist zerstört.' : 'Der Core von Kobalt ist gefallen.', win ? 'good big' : 'bad big', 3.4);
  }

  // ------------------------------------------------------------------ simulation events
  onFx(ev) {
    const app = this.app;
    const w = this.world;
    const a = app.audio;
    const hud = app.hud;
    const practice = this.mode === 'practice';
    const mine = ev.actor === 'player';
    const team = ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT;
    app.fx.handle(ev, w, { playerTeam: TEAM_PLAYER, showAll: practice, numbers: app.settings.damageNumbers });
    const pos = ev.x !== undefined ? { x: ev.x, z: ev.z } : {};
    switch (ev.type) {
      case 'attack': {
        const tier = this.player.items.aug_weapon || 0;
        a.playSfx(tier >= 3 ? 'attack_t3' : 'attack', Object.assign({ gain: ev.team === TEAM_PLAYER ? 0.9 : 0.7 }, pos));
        break;
      }
      case 'hit':
        a.playSfx('hit_' + ev.dtype, Object.assign({ gain: 0.55, minGap: 0.07, maxVoices: 3 }, pos));
        if (practice && ev.attackerTeam === TEAM_PLAYER && ev.amount > 0) {
          const st = this.practiceStats;
          st.total[ev.dtype] += ev.amount;
          st.last = { amount: ev.amount, type: ev.dtype };
          st.recent.push({ t: w.time, amount: ev.amount });
        }
        break;
      case 'blocked': a.playSfx('structure_blocked', Object.assign({ gain: 0.8 }, pos)); break;
      case 'credit': if (mine) a.playSfx('credit', { gain: 0.8 }); break;
      case 'drone_attack': if (!ev.melee) a.playSfx('drone_shot', Object.assign({ gain: 0.35, minGap: 0.09, maxVoices: 3 }, pos)); break;
      case 'structure_attack': a.playSfx(ev.structureType === 'core' ? 'core_shot' : 'node_shot', Object.assign({ gain: 0.6, minGap: 0.08 }, pos)); break;
      case 'drone_destroyed': a.playSfx('drone_destroyed', Object.assign({ gain: 0.75, minGap: 0.06 }, pos)); break;
      case 'cast': {
        const id = ev.item;
        if (id === 'prog_lance') a.playSfx('lance', pos);
        else if (id === 'prog_uplink') break;
        else if (T3.has(id)) a.playSfx(ev.tier >= 3 ? id.slice(5) + '_t3' : id.slice(5), pos);
        break;
      }
      case 'uplink_start': a.playSfx('uplink_start', pos); break;
      case 'uplink_interrupt': a.playSfx('uplink_interrupt', pos); break;
      case 'uplink_arrive':
        a.playSfx('uplink_arrive', pos);
        if (mine && !practice) { a.playVoice('uplink_done', { priority: 1 }); hud.announce('Uplink abgeschlossen', '', 'good small', 2); }
        break;
      case 'respawn':
        a.playSfx('respawn', pos);
        if (mine) { hud.hideRecap(); if (!practice) { a.playVoice('respawn', { priority: 1 }); hud.announce('Operative wieder online', '', 'good small', 2); } }
        break;
      case 'operative_death': {
        a.playSfx('death', pos);
        const victim = ev.actor;
        const killerTeam = victim === 'player' ? TEAM_BOT : TEAM_PLAYER;
        hud.feed(killerTeam === TEAM_PLAYER ? K + ' schaltet ' + C + ' aus' : C + ' schaltet ' + K + ' aus', killerTeam === TEAM_PLAYER ? 'good' : 'bad');
        if (victim === 'player') {
          hud.showRecap(ev.recap);
          if (!practice) { a.playVoice('kill_player', { priority: 2 }); hud.announce('Dein Operative wurde ausgeschaltet', '', 'bad', 2.6); }
        } else if (!practice) {
          a.playVoice('kill_enemy', { priority: 2 });
          hud.announce('Feindlicher Operative ausgeschaltet', '', 'good', 2.6);
        }
        break;
      }
      case 'structure_destroyed': {
        const core = ev.structureType === 'core';
        a.playSfx(core ? 'core_destroyed' : 'node_destroyed', pos);
        if (core) break;
        const enemy = ev.team === TEAM_BOT;
        hud.feed((enemy ? K : C) + ' zerstört: ' + SLOT[ev.slot] + 'r Defense Node', enemy ? 'good' : 'bad');
        if (practice) break;
        const who = enemy ? 'von Kupfer' : 'von Kobalt';
        hud.announce(enemy ? 'Defense Node gefallen' : 'Eigener Defense Node gefallen', SLOT_LONG[ev.slot] + ' ' + who + ' ist zerstört.', enemy ? 'good' : 'bad', 3.4);
        a.playVoice(enemy ? 'node_' + ev.slot + '_enemy' : 'node_own', { priority: 2 });
        const left = w.structures.filter((s) => s.team === ev.team && s.type === 'node' && s.alive).length;
        if (left === 0) {
          hud.announce('Der Core ist verwundbar', 'Alle Defense Nodes ' + who + ' sind zerstört.', enemy ? 'good' : 'bad', 3.2);
          a.playVoice('core_vulnerable', { priority: 2 });
        }
        break;
      }
      case 'purchase': {
        const it = w.items.get(ev.item);
        if (mine) {
          a.playSfx('purchase', { gain: 0.9 });
          hud.toast('Gekauft: ' + (it ? it.name : ev.item) + ' ' + ['', 'I', 'II', 'III'][ev.tier], 'good');
        } else if (it) {
          hud.feed(C + ' kauft ' + it.name + ' ' + ['', 'I', 'II', 'III'][ev.tier]);
        }
        if (hud.shopOpen) hud.renderShop(w, this.player, practice);
        break;
      }
      case 'denied':
        if (mine) { a.playSfx('purchase_denied', { gain: 0.8 }); hud.toast(ev.reason, 'bad'); }
        break;
      case 'wave':
        a.playSfx('wave_spawn', { gain: 0.7 });
        if (practice) break;
        if (ev.reinforcement) { a.playVoice('reinforcement', { priority: 1 }); hud.announce('Verstärkung rückt an', 'Brecher in der Welle', 'info small', 2.4); }
        else if (ev.index > 1) { a.playVoice('wave', { priority: 0 }); hud.announce('Drone-Welle rückt an', '', 'info small', 2); }
        break;
      default: break;
    }
  }

  // ------------------------------------------------------------------ commands (human side)
  groundAt(cx, cy) {
    const g = this.app.view.screenToGround(cx, cy, this.ground);
    return g ? { x: clamp(g.x, -MAP.halfLength, MAP.halfLength), z: clamp(g.z, -MAP.laneHalfWidth, MAP.laneHalfWidth) } : null;
  }

  pick(cx, cy) {
    const view = this.app.view;
    const w = this.world;
    const s = this.screen;
    const pxPerM = view.height / 28;
    let best = null, bestD = Infinity;
    const consider = (ent, x, y, z, radius) => {
      view.worldToScreen(x, y, z, s);
      if (!s.visible) return;
      const rr = Math.max(24, radius * pxPerM * 1.3);
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < rr && d < bestD) { bestD = d; best = ent; }
    };
    for (const d of w.drones) if (d.team !== TEAM_PLAYER) consider(d, d.x, 0.8, d.z, d.radius);
    const enemy = w.ops[TEAM_BOT];
    if (enemy.alive) consider(enemy, enemy.x, 1.0, enemy.z, 0.75);
    for (const st of w.structures) if (st.team !== TEAM_PLAYER && st.alive) consider(st, st.x, st.type === 'core' ? 3 : 2.6, st.z, st.radius * (st.type === 'core' ? 0.85 : 1.15));
    return best;
  }

  move(p) { if (p && this.state === 'playing') this.world.commandMove(this.player, p.x, p.z); }
  attack(t) { if (t && this.state === 'playing') this.world.commandAttack(this.player, t.id); }
  attackMove(p) { if (p && this.state === 'playing') this.world.commandAttackMove(this.player, p.x, p.z); }
  stop() { if (this.state === 'playing') this.world.commandStop(this.player); }
  program(id, p) {
    if (this.state !== 'playing') return;
    this.world.commandProgram(this.player, id, p ? p.x : undefined, p ? p.z : undefined);
  }
  buy(id) {
    const r = this.world.buy(this.player, id);
    if (this.app.hud.shopOpen) this.app.hud.renderShop(this.world, this.player, this.mode === 'practice');
    return r;
  }

  // ------------------------------------------------------------------ practice
  practice(action) {
    const w = this.world;
    const p = this.player;
    if (this.mode !== 'practice') return;
    const near = (team, comp) => {
      const dir = team === TEAM_BOT ? 1 : -1;
      // 15 m in front of the Operative; at the lane end the other side is used so nothing spawns on top of the player.
      const lim = MAP.halfLength - 8;
      let x0 = clamp(p.x + dir * 15, -lim, lim);
      if (Math.abs(x0 - p.x) < 10) x0 = clamp(p.x - dir * 15, -lim, lim);
      comp.forEach((type, i) => {
        const lane = comp.length > 1 ? (i / (comp.length - 1) - 0.5) * 2 : 0;
        w.spawnDrone(type, team, clamp(x0 + dir * (type === 'breaker' ? 0 : (i % 3) * 1.5), -MAP.halfLength + 4, MAP.halfLength - 4), clamp(p.z + lane * 5.5, -8.5, 8.5), 1);
      });
    };
    switch (action) {
      case 'wasp': case 'gunner': case 'breaker': near(TEAM_BOT, [action]); break;
      case 'wave': near(TEAM_BOT, ['gunner', 'gunner', 'wasp', 'wasp', 'breaker']); break;
      case 'allyWave': near(TEAM_PLAYER, ['gunner', 'gunner', 'wasp', 'wasp']); break;
      case 'dummy': w.practiceSpawnDummy(); break;
      case 'resetBuild': w.practiceResetBuild(); break;
      case 'resetField': w.practiceResetField(); w.practiceSpawnDummy(); break;
      case 'log': this.downloadLog(); break;
      default: break;
    }
  }

  downloadLog() {
    const data = this.world.exportLog();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'naht-' + data.mode + '-' + data.started_at.replace(/[:.]/g, '-') + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return data;
  }
}
