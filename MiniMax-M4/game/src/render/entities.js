// NAHT — everything on the lane that moves or changes: Drones (instanced), structures, ground markers and
// Integrity bars. Operatives live in operative.js, effects in fx.js.
import * as THREE from 'three';
import { BAL, TEAM_PLAYER, TEAM_BOT } from '../config.js';
import { TEAM_HEX } from './palette.js';
import { makeBakedMaterial } from './models.js';
import { canvasTexture } from './scene.js';
import { OperativeView } from './operative.js';

const TAU = Math.PI * 2;
const WHITE = new THREE.Color(1, 1, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const hypot = Math.hypot;

function ringTexture(kind) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#ffffff';
    g.fillStyle = '#ffffff';
    const c = w / 2;
    if (kind === 'ally') {
      g.lineWidth = 7;
      g.beginPath(); g.arc(c, c, 50, 0, TAU); g.stroke();
      g.globalAlpha = 0.25;
      g.lineWidth = 16;
      g.beginPath(); g.arc(c, c, 50, 0, TAU); g.stroke();
    } else if (kind === 'hostile') {
      g.lineWidth = 9;
      g.beginPath(); g.arc(c, c, 46, 0, TAU); g.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        g.save();
        g.translate(c + Math.cos(a) * 58, c + Math.sin(a) * 58);
        g.rotate(a);
        g.beginPath(); g.moveTo(-6, -9); g.lineTo(8, 0); g.lineTo(-6, 9); g.closePath(); g.fill();
        g.restore();
      }
    } else if (kind === 'player') {
      g.lineWidth = 8;
      g.beginPath(); g.arc(c, c, 52, 0, TAU); g.stroke();
      g.lineWidth = 3;
      g.beginPath(); g.arc(c, c, 40, 0, TAU); g.stroke();
      g.globalAlpha = 0.3;
      g.lineWidth = 20;
      g.beginPath(); g.arc(c, c, 52, 0, TAU); g.stroke();
    } else {
      g.lineWidth = 9;
      g.beginPath(); g.arc(c, c, 50, 0, TAU); g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.save();
        g.translate(c + Math.cos(a) * 60, c + Math.sin(a) * 60);
        g.rotate(a);
        g.beginPath(); g.moveTo(-7, -7); g.lineTo(9, 0); g.lineTo(-7, 7); g.closePath(); g.fill();
        g.restore();
      }
    }
  });
}

class StructureView {
  constructor(layer, s, playerTeam) {
    this.s = s;
    this.team = s.team;
    this.playerTeam = playerTeam;
    const view = layer.view;
    const name = s.type === 'core' ? 'core' : 'defense_node';
    const baked = view.baked[name];
    const wreck = view.baked[name + '_wreck'];
    this.range = s.type === 'core' ? BAL.structures.coreAttack.range : BAL.structures.nodeAttack.range;
    this.barY = s.type === 'core' ? 10.6 : 7.7;
    this.barW = s.type === 'core' ? 5.2 : 3.6;
    this.mat = makeBakedMaterial({
      tint: TEAM_HEX[s.team], replace: true, emit: 1.05,
      body: s.team === TEAM_PLAYER ? [0.8, 1.0, 1.28] : [1.3, 0.97, 0.72]
    });
    this.group = new THREE.Group();
    this.group.position.set(s.x, 0, s.z);
    this.intact = new THREE.Group();
    if (baked.body) {
      const m = new THREE.Mesh(baked.body, this.mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.intact.add(m);
    }
    this.parts = {};
    for (const p of baked.parts) {
      const m = new THREE.Mesh(p.geometry, this.mat);
      m.position.copy(p.pivot);
      m.castShadow = true;
      this.intact.add(m);
      this.parts[p.name] = m;
    }
    this.group.add(this.intact);
    this.wreck = new THREE.Mesh(wreck.body, view.wreckMat);
    this.wreck.castShadow = true;
    this.wreck.receiveShadow = true;
    this.wreck.visible = false;
    this.group.add(this.wreck);
    layer.group.add(this.group);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(this.range - 0.045, this.range + 0.045, 128),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(TEAM_HEX[s.team]), transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.set(s.x, 0.04, s.z);
    layer.group.add(this.ring);

    const scorchSize = s.type === 'core' ? 11 : 6;
    this.scorch = new THREE.Mesh(
      new THREE.PlaneGeometry(scorchSize, scorchSize),
      new THREE.MeshBasicMaterial({ map: view.assets.textures.cracks, transparent: true, opacity: 0, depthWrite: false })
    );
    this.scorch.rotation.x = -Math.PI / 2;
    this.scorch.position.set(s.x, 0.045, s.z);
    this.scorch.renderOrder = 1;
    layer.group.add(this.scorch);

    this.headYaw = 0;
    this.flash = 0;
    this.smokeT = 0;
  }

  hit() { this.flash = 1; }

  update(world, time, dt, playerOp) {
    const s = this.s;
    this.intact.visible = s.alive;
    this.wreck.visible = !s.alive;
    this.ring.visible = s.alive;
    if (!s.alive) {
      this.scorch.material.opacity = 0.95;
      return;
    }
    const frac = clamp(s.hp / s.maxHp, 0, 1);
    const vuln = world.isVulnerable(s);
    if (this.parts.head) {
      const t = s.targetId ? world.byId(s.targetId) : null;
      const want = t ? Math.atan2(t.x - s.x, t.z - s.z) : Math.sin(time * 0.45 + s.x * 0.1) * 1.1;
      this.headYaw += angDiff(want, this.headYaw) * Math.min(1, dt * 6);
      this.parts.head.rotation.y = this.headYaw;
    }
    if (this.parts.gyro) {
      this.parts.gyro.rotation.y += dt * (vuln ? 1.5 : 0.5);
      this.parts.ring.rotation.y -= dt * (vuln ? 1.0 : 0.3);
      this.parts.sphere.scale.setScalar(1 + Math.sin(time * 2.4) * 0.05);
    }
    const flicker = frac < 0.35 && Math.sin(time * 31 + s.x) > 0.25 ? 0.4 : 1;
    this.flash = Math.max(0, this.flash - dt * 5);
    const u = this.mat.userData.u;
    u.uGlow.value = (0.55 + 0.45 * frac) * flicker * (vuln ? 1.3 : 1) + this.flash * 0.8;
    u.uFlash.value.setScalar(this.flash * 0.3);
    this.scorch.material.opacity = clamp((1 - frac) * 1.3 - 0.2, 0, 0.85);
    const base = s.team === this.playerTeam ? 0.1 : 0.18;
    const inside = playerOp && playerOp.alive && hypot(playerOp.x - s.x, playerOp.z - s.z) <= this.range + playerOp.radius;
    const m = this.ring.material;
    m.opacity += ((inside ? 0.65 : base) - m.opacity) * Math.min(1, dt * 6);
  }
}

export class EntityLayer {
  constructor(view, assets) {
    this.view = view;
    this.assets = assets;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.droneBatches = {};
    this.droneState = new Map();
    this.structures = [];
    this.ops = [];
    this.structureById = new Map();
    this.m4 = new THREE.Matrix4();
    this.m4b = new THREE.Matrix4();
    this.local = new THREE.Matrix4();
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.euler = new THREE.Euler();
    this.scale = new THREE.Vector3(1, 1, 1);
    this.right = new THREE.Vector3(1, 0, 0);
    this.col = new THREE.Color();
    this.barsVisible = true; // the intro fly-in hides the Integrity bars
    this.teamCols = [new THREE.Color(TEAM_HEX[0]).multiplyScalar(1.3), new THREE.Color(TEAM_HEX[1]).multiplyScalar(1.3)];
    this.buildRings();
    this.buildBars();
  }

  // ------------------------------------------------------------------ ground markers
  buildRings() {
    const cap = 128;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.rings = {};
    for (const kind of ['ally', 'hostile', 'player', 'enemy']) {
      const mat = new THREE.MeshBasicMaterial({ map: ringTexture(kind), transparent: true, opacity: kind === 'ally' ? 0.6 : 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = 2;
      m.setColorAt(0, WHITE);
      this.group.add(m);
      this.rings[kind] = { mesh: m, n: 0, cap };
    }
    this.flatQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  }

  pushRing(kind, x, z, size, color) {
    const r = this.rings[kind];
    if (r.n >= r.cap) return;
    this.pos.set(x, 0.06, z);
    this.scale.set(size, size, 1);
    r.mesh.setMatrixAt(r.n, this.m4.compose(this.pos, this.flatQ, this.scale));
    r.mesh.setColorAt(r.n, color);
    r.n++;
  }

  // ------------------------------------------------------------------ Integrity bars
  buildBars() {
    const cap = 160;
    const geo = new THREE.PlaneGeometry(1, 1);
    const mk = (opacity, order) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false }), cap);
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = order;
      m.setColorAt(0, WHITE);
      this.group.add(m);
      return m;
    };
    this.barBg = mk(0.82, 20);
    this.barFill = mk(1, 21);
    this.barShield = mk(1, 22);
    this.nBar = 0;
    this.barCap = cap;
    this.barColors = [new THREE.Color(TEAM_HEX[0]).multiplyScalar(0.8), new THREE.Color(TEAM_HEX[1]).multiplyScalar(0.8)];
    this.bgColors = [new THREE.Color(0x06131f), new THREE.Color(0x1f0f06)];
    this.shieldColor = new THREE.Color(0xe8f6ff);
  }

  pushBar(x, y, z, w, h, frac, team, shieldFrac = 0) {
    const i = this.nBar;
    if (i >= this.barCap) return;
    this.nBar++;
    const q = this.view.camera.quaternion;
    this.pos.set(x, y, z);
    this.scale.set(w + 0.1, h + 0.1, 1);
    this.barBg.setMatrixAt(i, this.m4.compose(this.pos, q, this.scale));
    this.barBg.setColorAt(i, this.bgColors[team]);
    const f = clamp(frac, 0, 1);
    const fw = w * f;
    if (fw > 0.002) {
      this.pos.set(x - (w - fw) / 2, y, z);
      this.scale.set(fw, h, 1);
      this.barFill.setMatrixAt(i, this.m4.compose(this.pos, q, this.scale));
    } else {
      this.barFill.setMatrixAt(i, ZERO);
    }
    this.barFill.setColorAt(i, this.barColors[team]);
    const sf = clamp(shieldFrac, 0, 1 - f);
    const sw = w * sf;
    if (sw > 0.002) {
      this.pos.set(x - w / 2 + fw + sw / 2, y, z);
      this.scale.set(sw, h, 1);
      this.barShield.setMatrixAt(i, this.m4.compose(this.pos, q, this.scale));
    } else {
      this.barShield.setMatrixAt(i, ZERO);
    }
    this.barShield.setColorAt(i, this.shieldColor);
  }

  // ------------------------------------------------------------------ world binding
  attach(world, playerTeam) {
    this.detach();
    this.playerTeam = playerTeam;
    for (const s of world.structures) {
      const v = new StructureView(this, s, playerTeam);
      this.structures.push(v);
      this.structureById.set(s.id, v);
    }
    for (const op of world.ops) {
      const v = new OperativeView(this.assets.models.operative, op.team, op.team === playerTeam);
      v.yaw = Math.PI / 2 - op.facing;
      this.group.add(v.group);
      this.ops.push(v);
    }
  }

  detach() {
    for (const v of this.structures) {
      this.group.remove(v.group, v.ring, v.scorch);
      v.mat.dispose();
    }
    for (const v of this.ops) this.group.remove(v.group);
    this.structures.length = 0;
    this.ops.length = 0;
    this.structureById.clear();
    this.droneState.clear();
  }

  makeDroneBatch(type, team) {
    const baked = this.view.baked['drone_' + type];
    const mat = this.view.teamMaterial(team);
    const cap = 64;
    const parts = [{ name: 'body', geometry: baked.body, pivot: null }].concat(baked.parts);
    const meshes = parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geometry, mat, cap);
      m.count = 0;
      m.castShadow = true;
      m.frustumCulled = false;
      m.setColorAt(0, WHITE);
      this.group.add(m);
      return m;
    });
    return { parts, meshes, n: 0, cap };
  }

  droneHit(id) {
    const st = this.droneState.get(id);
    if (st) st.flash = 1;
  }

  structureHit(id) {
    const v = this.structureById.get(id);
    if (v) v.hit();
  }

  // ------------------------------------------------------------------ per frame
  sync(world, alpha, dt, time) {
    const view = this.view;
    const playerOp = world.ops[this.playerTeam];
    const colors = this.teamCols;

    // Drones
    for (const key of Object.keys(this.droneBatches)) this.droneBatches[key].n = 0;
    for (const d of world.drones) {
      const key = d.type + ':' + d.team;
      const batch = this.droneBatches[key] || (this.droneBatches[key] = this.makeDroneBatch(d.type, d.team));
      if (batch.n >= batch.cap) continue;
      let st = this.droneState.get(d.id);
      if (!st) {
        st = { yaw: Math.PI / 2 - d.facing, phase: Math.random() * TAU, recoil: 0, flash: 0, lean: 0, lastAttack: -9 };
        this.droneState.set(d.id, st);
      }
      const x = d.px + (d.x - d.px) * alpha, z = d.pz + (d.z - d.pz) * alpha;
      st.yaw += angDiff(Math.PI / 2 - d.facing, st.yaw) * Math.min(1, dt * 12);
      if (d.anim.attackT > st.lastAttack) { st.lastAttack = d.anim.attackT; st.recoil = 1; }
      st.recoil = Math.max(0, st.recoil - dt * 4);
      st.flash = Math.max(0, st.flash - dt * 7);
      const flying = d.type !== 'breaker';
      const moving = Math.abs(d.x - d.px) + Math.abs(d.z - d.pz) > 1e-4;
      st.lean += ((flying && moving ? 0.16 : 0) - st.lean) * Math.min(1, dt * 6);
      const hover = flying ? Math.sin(time * 3.1 + st.phase) * 0.06 : 0;
      this.euler.set(st.lean, st.yaw, 0, 'YXZ');
      this.quat.setFromEuler(this.euler);
      this.pos.set(x, hover, z);
      const base = this.m4.compose(this.pos, this.quat, this.scale);
      const i = batch.n++;
      const bright = 1 + st.flash * 2.2;
      this.col.setRGB(bright, bright, bright);
      for (let k = 0; k < batch.parts.length; k++) {
        const p = batch.parts[k];
        let m = base;
        if (p.name !== 'body') {
          this.local.identity();
          if (p.name.startsWith('rotor')) this.local.makeRotationY(time * 34 * (k % 2 ? -1 : 1) + st.phase);
          else if (p.name === 'drill') this.local.makeRotationZ(time * 10 + st.phase);
          this.local.setPosition(p.pivot.x, p.pivot.y, p.pivot.z - (p.name === 'gun' ? 0.16 * st.recoil : 0));
          m = this.m4b.multiplyMatrices(base, this.local);
        }
        batch.meshes[k].setMatrixAt(i, m);
        batch.meshes[k].setColorAt(i, this.col);
      }
      const hostile = d.team !== this.playerTeam;
      const size = d.type === 'breaker' ? 3.6 : d.type === 'gunner' ? 2.1 : 1.5;
      this.pushRing(hostile ? 'hostile' : 'ally', x, z, size, colors[d.team]);
      const barY = d.type === 'breaker' ? 2.3 : d.type === 'gunner' ? 1.95 : 1.5;
      this.pushBar(x, barY, z, d.type === 'breaker' ? 1.5 : d.type === 'gunner' ? 1.0 : 0.9, 0.14, d.hp / d.maxHp, d.team);
    }
    for (const key of Object.keys(this.droneBatches)) {
      const b = this.droneBatches[key];
      for (const m of b.meshes) {
        m.count = b.n;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }

    // Structures
    for (const v of this.structures) {
      v.update(world, time, dt, playerOp);
      const s = v.s;
      if (s.alive) this.pushBar(s.x, v.barY, s.z, v.barW, 0.3, s.hp / s.maxHp, s.team);
    }

    // Operatives
    for (let i = 0; i < world.ops.length; i++) {
      const op = world.ops[i];
      const v = this.ops[i];
      v.update(op, alpha, dt, time);
      if (!op.alive) continue;
      const x = v.group.position.x, z = v.group.position.z;
      const hostile = op.team !== this.playerTeam;
      this.pushRing(hostile ? 'enemy' : 'player', x, z, 2.2, colors[op.team]);
      if (this.barsVisible) this.pushBar(x, 2.5, z, 1.8, 0.2, op.hp / op.stats.integrity, op.team, op.shieldMax > 0 ? op.shield / op.stats.integrity : 0);
    }

    for (const kind of Object.keys(this.rings)) {
      const r = this.rings[kind];
      r.mesh.count = r.n;
      r.mesh.instanceMatrix.needsUpdate = true;
      if (r.mesh.instanceColor) r.mesh.instanceColor.needsUpdate = true;
      r.n = 0;
    }
    for (const m of [this.barBg, this.barFill, this.barShield]) {
      m.count = this.nBar;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.nBar = 0;
  }

  // Position of a moving entity on screen is needed by the effects layer (damage numbers, explosions).
  removeDrone(id) { this.droneState.delete(id); }
}
