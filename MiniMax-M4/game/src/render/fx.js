// NAHT — effects: particles, projectiles, Program visuals, explosions, status columns and floating numbers.
// Damage-type colours are used everywhere so the three types stay apart at a glance:
// Kinetic = hot white/yellow, Tech = violet, Override = acid green.
import * as THREE from 'three';
import { TEAM_PLAYER, TEAM_BOT } from '../config.js';
import { TEAM_HEX, DTYPE_HEX } from './palette.js';

const P_CAP = 3600;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hdr = (hex, m) => new THREE.Color(hex).multiplyScalar(m);
const TAU = Math.PI * 2;

class Particles {
  constructor() {
    this.pos = new Float32Array(P_CAP * 3);
    this.col = new Float32Array(P_CAP * 3);
    this.size = new Float32Array(P_CAP);
    this.alpha = new Float32Array(P_CAP);
    this.vel = new Float32Array(P_CAP * 3);
    this.life = new Float32Array(P_CAP);
    this.max = new Float32Array(P_CAP);
    this.grav = new Float32Array(P_CAP);
    this.drag = new Float32Array(P_CAP);
    this.s0 = new Float32Array(P_CAP);
    this.a0 = new Float32Array(P_CAP);
    this.grow = new Float32Array(P_CAP);
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    const dyn = (arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    geo.setAttribute('position', dyn(this.pos, 3));
    geo.setAttribute('aColor', dyn(this.col, 3));
    geo.setAttribute('aSize', dyn(this.size, 1));
    geo.setAttribute('aAlpha', dyn(this.alpha, 1));
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: 'attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale; varying vec3 vColor; varying float vAlpha; void main(){ vColor = aColor; vAlpha = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vColor; varying float vAlpha; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d) * vAlpha; if (a < 0.003) discard; gl_FragColor = vec4(vColor, a); }'
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  emit(x, y, z, vx, vy, vz, life, size, c, alpha = 1, grav = 0, drag = 0, grow = 0) {
    const i = this.next;
    this.next = (i + 1) % P_CAP;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.a0[i] = alpha;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
  }

  update(dt) {
    const { pos, vel, life, max, grav, drag, s0, a0, grow, size, alpha } = this;
    for (let i = 0; i < P_CAP; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { alpha[i] = 0; size[i] = 0; continue; }
      const k = life[i] / max[i];
      const d = Math.max(0, 1 - drag[i] * dt);
      vel[i * 3] *= d; vel[i * 3 + 2] *= d;
      vel[i * 3 + 1] = vel[i * 3 + 1] * d - grav[i] * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.04 && grav[i] > 0) { pos[i * 3 + 1] = 0.04; vel[i * 3 + 1] *= -0.3; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
      alpha[i] = a0[i] * Math.min(1, k * 2.4);
      size[i] = s0[i] * (grow[i] ? 1 + grow[i] * (1 - k) : 0.5 + 0.5 * k);
    }
    const at = this.points.geometry.attributes;
    at.position.needsUpdate = true;
    at.aColor.needsUpdate = true;
    at.aSize.needsUpdate = true;
    at.aAlpha.needsUpdate = true;
  }
}

const PROJ = {
  basic: { geo: 'tracer', color: DTYPE_HEX.kinetic, mult: 2.9, len: 1.5, rad: 0.065, y: 1.25 },
  drone: { geo: 'tracer', color: DTYPE_HEX.kinetic, mult: 2.0, len: 0.6, rad: 0.045, y: 0.95 },
  node: { geo: 'orb', color: DTYPE_HEX.tech, mult: 3.0, rad: 0.28 },
  core: { geo: 'orb', color: DTYPE_HEX.tech, mult: 3.2, rad: 0.36 },
  bolt: { geo: 'tracer', color: DTYPE_HEX.tech, mult: 3.4, len: 2.2, rad: 0.17, y: 1.2 }
};

export class FxLayer {
  constructor(view, entities, overlay) {
    this.view = view;
    this.entities = entities;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.particles = new Particles();
    this.group.add(this.particles.points);
    this.layer = document.createElement('div');
    this.layer.className = 'float-layer';
    overlay.appendChild(this.layer);
    this.textPool = [];
    this.screen = { x: 0, y: 0, visible: false };

    const tracer = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false);
    tracer.rotateX(Math.PI / 2);
    this.geos = { tracer, orb: new THREE.SphereGeometry(1, 14, 10), ring: new THREE.RingGeometry(0.9, 1, 64), beam: (() => { const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true); g.rotateX(Math.PI / 2); return g; })(), column: new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), quad: new THREE.PlaneGeometry(1, 1) };
    this.glowTex = view.glowTex;
    this.hexTex = this.makeHexTexture();
    this.pools = {};
    this.transients = [];
    this.projViews = new Map();
    this.zoneViews = new Map();
    this.col = new THREE.Color();
    this.c = {
      kinetic: hdr(DTYPE_HEX.kinetic, 1.6), tech: hdr(DTYPE_HEX.tech, 1.8), override: hdr(DTYPE_HEX.override, 1.8),
      fire: hdr(0xffa040, 1.8), white: hdr(0xffffff, 1.5), smoke: hdr(0x5a6a80, 0.5), gold: hdr(0xffd060, 1.6),
      team: [hdr(TEAM_HEX[0], 1.8), hdr(TEAM_HEX[1], 1.8)], green: hdr(0x66ffb0, 1.5), block: hdr(0xbfe6ff, 1.6)
    };
    this.smokeT = 0;
    this.dashT = 0;
  }

  makeHexTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    const r = 22;
    for (let row = -1; row < 9; row++) {
      for (let col = -1; col < 9; col++) {
        const cx = col * r * 1.732 + (row % 2 ? r * 0.866 : 0), cy = row * r * 1.5;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + Math.PI / 6;
          const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        g.stroke();
      }
    }
    const grad = g.createRadialGradient(128, 128, 40, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // ------------------------------------------------------------------ pooled meshes
  acquire(kind, make) {
    const pool = this.pools[kind] || (this.pools[kind] = []);
    const m = pool.pop() || make();
    m.visible = true;
    this.group.add(m);
    return m;
  }

  release(kind, m) {
    m.visible = false;
    this.group.remove(m);
    this.pools[kind].push(m);
  }

  additiveMat(color, map) {
    return new THREE.MeshBasicMaterial({ color, map: map || null, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }

  ringWave(x, z, r0, r1, color, life, y = 0.08) {
    const m = this.acquire('ring', () => new THREE.Mesh(this.geos.ring, this.additiveMat(0xffffff)));
    m.material.color.copy(color);
    m.rotation.set(-Math.PI / 2, 0, 0);
    m.position.set(x, y, z);
    this.transients.push({ kind: 'ring', mesh: m, t: 0, life, r0, r1, color: color.clone() });
  }

  flash(x, y, z, size, color, life) {
    const m = this.acquire('flash', () => new THREE.Mesh(this.geos.quad, this.additiveMat(0xffffff, this.glowTex)));
    m.material.color.copy(color);
    m.position.set(x, y, z);
    this.transients.push({ kind: 'flash', mesh: m, t: 0, life, size, color: color.clone() });
  }

  beam(x0, z0, x1, z1, y, width, color, life) {
    const m = this.acquire('beam', () => new THREE.Mesh(this.geos.beam, this.additiveMat(0xffffff)));
    m.material.color.copy(color);
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 0.01;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.rotation.set(0, Math.atan2(dx, dz), 0);
    m.scale.set(width, width, len);
    this.transients.push({ kind: 'beam', mesh: m, t: 0, life, width, color: color.clone() });
  }

  column(x, z, radius, height, color, life) {
    const m = this.acquire('column', () => new THREE.Mesh(this.geos.column, this.additiveMat(0xffffff)));
    m.material.color.copy(color);
    m.position.set(x, height / 2, z);
    m.scale.set(radius, height, radius);
    this.transients.push({ kind: 'column', mesh: m, t: 0, life, radius, height, color: color.clone() });
  }

  hexShield(x, y, z, size, color, life) {
    const m = this.acquire('hex', () => new THREE.Mesh(this.geos.quad, this.additiveMat(0xffffff, this.hexTex)));
    m.material.color.copy(color);
    m.position.set(x, y, z);
    this.transients.push({ kind: 'hex', mesh: m, t: 0, life, size, color: color.clone() });
  }

  // ------------------------------------------------------------------ particles
  burst(x, y, z, n, speed, life, size, color, opts = {}) {
    const P = this.particles;
    const up = opts.up === undefined ? 0.6 : opts.up;
    const grav = opts.gravity === undefined ? 9 : opts.gravity;
    const drag = opts.drag === undefined ? 1.5 : opts.drag;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, e = Math.random();
      const s = speed * (0.35 + Math.random() * 0.65);
      const h = Math.sqrt(Math.max(0, 1 - e * e * up));
      P.emit(x, y, z, Math.cos(a) * h * s, e * up * s + (opts.vy || 0), Math.sin(a) * h * s, life * (0.5 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.6), color, opts.alpha === undefined ? 1 : opts.alpha, grav, drag, opts.grow || 0);
    }
  }

  // ------------------------------------------------------------------ floating numbers
  text(x, y, z, str, cls, life = 0.9) {
    let t = this.textPool.find((e) => e.t >= e.life);
    if (!t) {
      if (this.textPool.length >= 60) return;
      const el = document.createElement('div');
      this.layer.appendChild(el);
      t = { el, t: 0, life: 1 };
      this.textPool.push(t);
    }
    t.el.className = 'ft ' + cls;
    t.el.textContent = str;
    t.el.style.display = 'block';
    t.x = x; t.y = y; t.z = z; t.t = 0; t.life = life;
    t.ox = (Math.random() - 0.5) * 30;
  }

  updateTexts(dt) {
    const view = this.view;
    for (const t of this.textPool) {
      if (t.t >= t.life) continue;
      t.t += dt;
      if (t.t >= t.life) { t.el.style.display = 'none'; continue; }
      const k = t.t / t.life;
      view.worldToScreen(t.x, t.y + k * 1.4, t.z, this.screen);
      const s = this.screen;
      const scale = k < 0.12 ? 0.7 + (k / 0.12) * 0.5 : 1.2 - Math.min(0.2, (k - 0.12) * 0.6);
      t.el.style.transform = 'translate(' + (s.x + t.ox).toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + scale.toFixed(3) + ')';
      t.el.style.opacity = s.visible ? (k > 0.6 ? (1 - (k - 0.6) / 0.4).toFixed(3) : '1') : '0';
    }
  }

  // ------------------------------------------------------------------ events from the simulation
  handle(ev, world, ctx) {
    const c = this.c;
    const P = this.particles;
    const playerTeam = ctx.playerTeam;
    const myOp = world.ops[playerTeam];
    switch (ev.type) {
      case 'hit': {
        const col = c[ev.dtype] || c.kinetic;
        const y = ev.targetKind === 'structure' ? (ev.targetId[0] === 'c' ? 5 : 3.2) : ev.targetKind === 'operative' ? 1.2 : 0.9;
        const n = 4 + Math.min(9, Math.round(ev.amount / 22));
        this.burst(ev.x, y, ev.z, n, 6.5, 0.45, 0.34, col, { up: 0.7 });
        this.flash(ev.x, y, ev.z, 1.5 + Math.min(2, ev.amount / 60), col, 0.16);
        if (ev.targetKind === 'drone') this.entities.droneHit(ev.targetId);
        else if (ev.targetKind === 'structure') this.entities.structureHit(ev.targetId);
        const mine = ev.targetId === 'op' + playerTeam || ev.attackerTeam === playerTeam;
        if (ctx.numbers !== false && (ctx.showAll || mine) && ev.amount >= 0.5) {
          this.text(ev.x, y + 0.9, ev.z, String(Math.round(ev.amount)), 'ft-dmg ft-' + ev.dtype);
        }
        break;
      }
      case 'blocked': {
        const core = ev.targetId[0] === 'c';
        this.hexShield(ev.x, core ? 4.6 : 3.4, ev.z + (core ? 3.4 : 1.8), core ? 9 : 6, c.block, 0.55);
        this.burst(ev.x, core ? 4.6 : 3.4, ev.z + (core ? 3.4 : 1.8), 10, 5, 0.4, 0.3, c.block, { up: 0.8 });
        this.text(ev.x, core ? 7.5 : 5.2, ev.z, 'Geschützt', 'ft-block', 1.1);
        break;
      }
      case 'credit':
        if (ev.actor === myOp.key) this.text(ev.x, 1.6, ev.z, '+' + Math.round(ev.amount), 'ft-credit', 1.0);
        break;
      case 'heal':
        this.burst(ev.x, 1.0, ev.z, 8, 1.6, 0.8, 0.3, c.green, { up: 1.0, gravity: -1.5, drag: 0.5 });
        if (ev.team === playerTeam) this.text(ev.x, 2.4, ev.z, '+' + Math.round(ev.amount), 'ft-heal', 1.0);
        break;
      case 'drone_destroyed': {
        const big = ev.droneType === 'breaker';
        const n = big ? 46 : 20;
        this.burst(ev.x, big ? 0.9 : 0.8, ev.z, n, big ? 10 : 7.5, 0.7, 0.42, c.fire, { up: 0.8 });
        this.burst(ev.x, 0.8, ev.z, Math.round(n * 0.6), big ? 7 : 5, 0.6, 0.36, c.team[ev.team], { up: 0.9 });
        this.flash(ev.x, 0.9, ev.z, big ? 6.5 : 3.6, c.fire, 0.22);
        this.ringWave(ev.x, ev.z, 0.4, big ? 4.2 : 2.2, c.fire, 0.35);
        if (big) this.view.shake(0.25);
        this.entities.removeDrone(ev.id);
        break;
      }
      case 'operative_death':
        this.burst(ev.x, 1.1, ev.z, 50, 9, 0.9, 0.45, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], { up: 0.9 });
        this.flash(ev.x, 1.2, ev.z, 7, c.white, 0.3);
        this.ringWave(ev.x, ev.z, 0.5, 5, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], 0.5);
        break;
      case 'structure_destroyed': {
        const core = ev.structureType === 'core';
        const h = core ? 4 : 3;
        this.burst(ev.x, h, ev.z, core ? 190 : 110, core ? 18 : 13, 1.4, 0.6, c.fire, { up: 0.9 });
        this.burst(ev.x, h, ev.z, core ? 120 : 70, core ? 12 : 9, 1.2, 0.5, c.team[ev.team], { up: 1.0 });
        this.burst(ev.x, 1, ev.z, 40, 7, 1.6, 0.9, c.smoke, { up: 1.0, gravity: -1.2, drag: 0.6, grow: 2.2, alpha: 0.6 });
        this.flash(ev.x, h, ev.z, core ? 30 : 16, c.fire, 0.5);
        this.flash(ev.x, h, ev.z, core ? 18 : 10, c.white, 0.25);
        this.ringWave(ev.x, ev.z, 1, core ? 22 : 12, c.fire, 0.8);
        this.ringWave(ev.x, ev.z, 0.5, core ? 14 : 7, c.team[ev.team], 1.1);
        this.column(ev.x, ev.z, core ? 4 : 2, core ? 30 : 18, c.fire, 0.9);
        this.view.shake(core ? 1.2 : 0.7);
        break;
      }
      case 'attack': {
        const op = world.ops[ev.team];
        const fx = ev.x + Math.cos(op.facing) * 0.9, fz = ev.z + Math.sin(op.facing) * 0.9;
        this.flash(fx, 1.3, fz, 1.3, c.kinetic, 0.09);
        break;
      }
      case 'drone_attack':
        if (ev.melee) this.flash(ev.x, 0.7, ev.z, 1.2, c.kinetic, 0.1);
        else this.flash(ev.x, 0.95, ev.z, 1.0, c.kinetic, 0.08);
        break;
      case 'structure_attack':
        this.flash(ev.x, ev.y, ev.z, 3.2, c.tech, 0.16);
        break;
      case 'cast': {
        const col = c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT];
        this.ringWave(ev.x, ev.z, 0.4, 1.6 + ev.tier * 0.5, col, 0.3);
        this.burst(ev.x, 0.4, ev.z, 6 + ev.tier * 4, 3, 0.5, 0.28, col, { up: 1.0, gravity: -2, drag: 1 });
        break;
      }
      case 'lance': {
        this.beam(ev.x0, ev.z0, ev.x1, ev.z1, 1.25, ev.width * 1.2, c.override, 0.4);
        this.beam(ev.x0, ev.z0, ev.x1, ev.z1, 1.25, ev.width * 0.4, c.white, 0.25);
        const len = Math.hypot(ev.x1 - ev.x0, ev.z1 - ev.z0);
        const n = Math.min(60, Math.round(len * 3));
        for (let i = 0; i < n; i++) {
          const k = Math.random();
          P.emit(ev.x0 + (ev.x1 - ev.x0) * k, 1.25 + (Math.random() - 0.5) * 0.5, ev.z0 + (ev.z1 - ev.z0) * k,
            (Math.random() - 0.5) * 2.5, Math.random() * 2, (Math.random() - 0.5) * 2.5, 0.5 + Math.random() * 0.4, 0.32, c.override, 1, 2, 1.5);
        }
        this.view.shake(0.18);
        break;
      }
      case 'dash':
        this.flash(ev.x, 1.0, ev.z, 3.2, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], 0.2);
        break;
      case 'dash_end':
        this.ringWave(ev.x, ev.z, 0.3, 1.8, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], 0.25);
        break;
      case 'shield': {
        const col = c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT];
        this.ringWave(ev.x, ev.z, 0.5, 2.6, col, 0.4);
        this.flash(ev.x, 1.1, ev.z, 4.2, col, 0.25);
        break;
      }
      case 'jam':
        this.ringWave(ev.x, ev.z, 0.6, ev.radius, c.tech, 0.4);
        this.ringWave(ev.x, ev.z, 0.3, ev.radius * 0.7, c.tech, 0.55);
        this.burst(ev.x, 0.8, ev.z, 26 + ev.tier * 8, 6, 0.6, 0.36, c.tech, { up: 0.9 });
        this.flash(ev.x, 1.0, ev.z, ev.radius * 2.4, c.tech, 0.25);
        break;
      case 'zone':
        this.ringWave(ev.x, ev.z, 0.5, ev.radius, c.tech, 0.35);
        break;
      case 'uplink_start':
        this.ringWave(ev.x, ev.z, 2.2, 0.6, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], 0.6);
        break;
      case 'uplink_interrupt':
        this.burst(ev.x, 1.2, ev.z, 24, 6, 0.5, 0.34, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], { up: 0.9 });
        break;
      case 'uplink_leave':
        this.column(ev.x, ev.z, 1.2, 22, c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT], 0.5);
        this.flash(ev.x, 1, ev.z, 6, c.white, 0.25);
        break;
      case 'uplink_arrive':
      case 'respawn': {
        const col = c.team[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT];
        this.column(ev.x, ev.z, 1.3, 24, col, 0.8);
        this.ringWave(ev.x, ev.z, 0.4, 4.5, col, 0.6);
        this.burst(ev.x, 0.3, ev.z, 34, 4, 1.0, 0.34, col, { up: 1.0, gravity: -3, drag: 0.8 });
        this.flash(ev.x, 1.2, ev.z, 6, col, 0.3);
        break;
      }
      case 'purchase': {
        const op = world.ops[ev.actor === 'player' ? TEAM_PLAYER : TEAM_BOT];
        if (op.alive) {
          this.ringWave(op.x, op.z, 0.4, 2.4, c.gold, 0.5);
          this.burst(op.x, 0.4, op.z, 16, 3, 0.9, 0.3, c.gold, { up: 1.0, gravity: -2.5, drag: 0.8 });
        }
        break;
      }
      case 'wave':
        for (const team of [TEAM_PLAYER, TEAM_BOT]) {
          const dir = team === TEAM_PLAYER ? -1 : 1;
          this.ringWave(dir * 70, 0, 1, 7, c.team[team], 0.9);
        }
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ projectile views
  acquireProjectile(p) {
    const def = PROJ[p.kind] || PROJ.basic;
    const mat = new THREE.MeshBasicMaterial({ color: hdr(def.color, def.mult) });
    const mesh = this.acquire('proj_' + p.kind, () => new THREE.Mesh(def.geo === 'orb' ? this.geos.orb : this.geos.tracer, mat));
    if (def.geo === 'orb') mesh.scale.setScalar(def.rad);
    else mesh.scale.set(def.rad, def.rad, def.len * (p.kind === 'bolt' ? 1 + (p.tier - 1) * 0.3 : 1) * (p.kind === 'bolt' ? 1 : 1));
    if (p.kind === 'bolt') mesh.scale.x = mesh.scale.y = def.rad * (1 + (p.tier - 1) * 0.35);
    return { mesh, def, kind: p.kind, d0: undefined, color: hdr(def.color, 1.7), tier: p.tier || 1 };
  }

  // ------------------------------------------------------------------ per frame
  update(world, alpha, dt, time) {
    const P = this.particles;
    const c = this.c;

    // projectiles
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (const p of world.projectiles) {
      let v = this.projViews.get(p.id);
      if (!v) { v = this.acquireProjectile(p); this.projViews.set(p.id, v); }
      seen.add(p.id);
      const x = p.px + (p.x - p.px) * alpha, z = p.pz + (p.z - p.pz) * alpha;
      if (v.def.geo === 'tracer') {
        v.mesh.position.set(x, v.def.y, z);
        v.mesh.rotation.y = Math.atan2(p.dirx, p.dirz);
        if (p.kind === 'bolt') {
          const n = 1 + v.tier;
          for (let i = 0; i < n; i++) {
            P.emit(x - p.dirx * Math.random() * 1.2, v.def.y + (Math.random() - 0.5) * 0.3, z - p.dirz * Math.random() * 1.2,
              (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, 0.22 + Math.random() * 0.2, 0.3 + v.tier * 0.1, v.color, 0.9, 0, 1);
          }
        }
      } else {
        const t = world.byId(p.targetId);
        if (t && v.d0 === undefined) v.d0 = Math.max(0.5, Math.hypot(t.x - p.x, t.z - p.z));
        const dist = t ? Math.hypot(t.x - x, t.z - z) : 0;
        const k = v.d0 ? clamp(1 - dist / v.d0, 0, 1) : 1;
        const y0 = p.y || 5.6;
        const y1 = t && t.kind === 'structure' ? 3.4 : 1.0;
        const y = y0 + (y1 - y0) * k;
        v.mesh.position.set(x, y, z);
        P.emit(x, y, z, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0.2 + Math.random() * 0.15, 0.34, v.color, 0.8, 0, 1);
      }
    }
    for (const [id, v] of this.projViews) {
      if (!seen.has(id)) { this.release('proj_' + v.kind, v.mesh); this.projViews.delete(id); }
    }

    // zones
    const live = this._live || (this._live = new Set());
    live.clear();
    for (const zn of world.zones) {
      live.add(zn.id);
      let v = this.zoneViews.get(zn.id);
      if (!v) {
        const mat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uColor: { value: hdr(DTYPE_HEX.tech, 1.7) }, uTime: { value: 0 }, uFade: { value: 0 } },
          vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform vec3 uColor; uniform float uTime; uniform float uFade; varying vec2 vP; void main(){ float r = length(vP); float edge = smoothstep(0.84, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r)); float pulse = 0.5 + 0.5 * sin(r * 20.0 - uTime * 5.0); float swirl = 0.5 + 0.5 * sin(atan(vP.y, vP.x) * 6.0 + r * 9.0 - uTime * 2.0); float a = (edge * 0.95 + pulse * 0.2 * (0.35 + 0.65 * swirl) + 0.07) * uFade; gl_FragColor = vec4(uColor, a); }'
        });
        const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 64), mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(zn.x, 0.07, zn.z);
        mesh.scale.setScalar(zn.radius);
        mesh.renderOrder = 3;
        this.group.add(mesh);
        v = { mesh };
        this.zoneViews.set(zn.id, v);
      }
      const u = v.mesh.material.uniforms;
      u.uTime.value = time;
      u.uFade.value = Math.min(1, u.uFade.value + dt * 5) * Math.min(1, zn.remaining / 0.4);
      if (Math.random() < dt * 22) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * zn.radius;
        P.emit(zn.x + Math.cos(a) * r, 0.1, zn.z + Math.sin(a) * r, 0, 1.6 + Math.random() * 1.6, 0, 0.6 + Math.random() * 0.5, 0.3, c.tech, 0.9, -0.5, 0.3);
      }
    }
    for (const [id, v] of this.zoneViews) {
      if (!live.has(id)) { this.group.remove(v.mesh); v.mesh.geometry.dispose(); v.mesh.material.dispose(); this.zoneViews.delete(id); }
    }

    // transient meshes
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const t = this.transients[i];
      t.t += dt;
      const k = Math.min(1, t.t / t.life);
      const m = t.mesh;
      if (t.kind === 'ring') {
        m.scale.setScalar(t.r0 + (t.r1 - t.r0) * (1 - Math.pow(1 - k, 2.2)));
        m.material.opacity = 1 - k;
      } else if (t.kind === 'flash') {
        m.quaternion.copy(this.view.camera.quaternion);
        m.scale.setScalar(t.size * (0.6 + 0.6 * k));
        m.material.opacity = (1 - k) * (1 - k);
      } else if (t.kind === 'beam') {
        m.material.opacity = (1 - k) * (1 - k);
        const w = t.width * (1 - k * 0.6);
        m.scale.x = w; m.scale.y = w;
      } else if (t.kind === 'column') {
        m.material.opacity = (1 - k) * 0.8;
        const r = t.radius * (1 - k * 0.5);
        m.scale.x = r; m.scale.z = r;
      } else if (t.kind === 'hex') {
        m.quaternion.copy(this.view.camera.quaternion);
        m.scale.setScalar(t.size * (0.85 + 0.25 * k));
        m.material.opacity = Math.sin(Math.min(1, k * 1.1) * Math.PI) * 0.95;
      }
      if (k >= 1) { this.release(t.kind, m); this.transients.splice(i, 1); }
    }

    // smoke and sparks from structures
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.09;
      for (const s of world.structures) {
        if (!s.alive) {
          const top = s.type === 'core' ? 2.4 : 2.0;
          P.emit(s.x + (Math.random() - 0.5) * 1.6, top, s.z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.6, 1.6 + Math.random(), (Math.random() - 0.5) * 0.6, 2.4, 1.2, c.smoke, 0.5, -0.25, 0.2, 2.4);
          if (Math.random() < 0.12) this.burst(s.x, top, s.z, 5, 4, 0.5, 0.26, c.fire, { up: 0.9 });
        } else if (s.hp / s.maxHp < 0.5 && Math.random() < 0.3) {
          const h = s.type === 'core' ? 6.5 : 4.8;
          this.burst(s.x + (Math.random() - 0.5), h, s.z + (Math.random() - 0.5), 3, 3.5, 0.45, 0.26, c.fire, { up: 0.6 });
          if (s.hp / s.maxHp < 0.3) P.emit(s.x, h, s.z, (Math.random() - 0.5) * 0.5, 1.4, (Math.random() - 0.5) * 0.5, 1.8, 0.9, c.smoke, 0.4, -0.2, 0.2, 2);
        }
      }
    }

    // dash trails
    this.dashT -= dt;
    if (this.dashT <= 0) {
      this.dashT = 0.025;
      for (const op of world.ops) {
        if (op.dash && op.alive) {
          const col = c.team[op.team];
          for (let i = 0; i < 3; i++) {
            P.emit(op.x + (Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 1.2, op.z + (Math.random() - 0.5) * 0.5, 0, 0, 0, 0.32, 0.6, col, 0.7, 0, 0);
          }
        }
      }
    }

    P.material.uniforms.uScale.value = this.view.renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan((this.view.camera.fov * Math.PI) / 360));
    P.update(dt);
    this.updateTexts(dt);
  }

  clear() {
    for (const [, v] of this.projViews) this.release('proj_' + v.kind, v.mesh);
    this.projViews.clear();
    for (const [, v] of this.zoneViews) { this.group.remove(v.mesh); }
    this.zoneViews.clear();
    for (const t of this.transients) this.release(t.kind, t.mesh);
    this.transients.length = 0;
    for (const t of this.textPool) { t.t = t.life; t.el.style.display = 'none'; }
  }
}
