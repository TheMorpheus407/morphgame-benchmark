import * as T from 'three';
import { createWorld } from './arena-world.js';
import { makeUnit, animateUnit } from './arena-units.js';
import { clamp, faction, textureCanvas } from './arena-geometry.js';

const WARM = '#ffd084',
  TECH = '#73e9fa',
  OVERRIDE = '#ee8bff';
const damageColor = (t) => (t === 'override' ? OVERRIDE : t === 'tech' ? TECH : WARM);
const TAU = Math.PI * 2;
const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
const ray = new T.Raycaster(),
  v = new T.Vector3(),
  right = new T.Vector3(),
  down = new T.Vector3(),
  pointer = new T.Vector2();
const color = new T.Color(),
  a = new T.Vector3(),
  q = new T.Quaternion(),
  b = new T.Vector3(),
  scale = new T.Vector3(),
  matrix = new T.Matrix4();
const up = new T.Vector3(0, 1, 0);
function skyLight() {
  const tex = textureCanvas(512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#839aa6');
    grad.addColorStop(0.24, '#b0b9b6');
    grad.addColorStop(0.44, '#f2b680');
    grad.addColorStop(0.54, '#967b68');
    grad.addColorStop(0.63, '#607479');
    grad.addColorStop(1, '#33434c');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const sun = g.createRadialGradient(139, 110, 2, 139, 110, 83);
    sun.addColorStop(0, '#ffdb9e');
    sun.addColorStop(0.4, '#eaa979');
    sun.addColorStop(1, 'rgba(210,152,97,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) {
      const y = 133 + Math.sin(i * 0.74) * 10 + Math.cos(i * 1.32) * 15;
      g.fillStyle = i % 4 ? '#53666d' : '#4c5a61';
      g.fillRect(i * 8, y, 8, 167 - y);
    }
  });
  tex.mapping = T.EquirectangularReflectionMapping;
  return tex;
}
function pool(scene, g, capacity = 768, transparent = false) {
  const mat = transparent
    ? new T.MeshBasicMaterial({
        color: 'white',
        opacity: 0.16,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      })
    : new T.MeshBasicMaterial({ color: 'white', toneMapped: false });
  const obj = new T.InstancedMesh(g, mat, capacity);
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
  obj.count = 0;
  obj.frustumCulled = false;
  scene.add(obj);
  return obj;
}
function stamp(pool, pos, quat, sc, col) {
  const i = pool.count;
  if (i >= pool.instanceMatrix.count) return;
  matrix.compose(pos, quat, sc);
  pool.setMatrixAt(i, matrix);
  pool.setColorAt(i, color.set(col));
  pool.count++;
}
function stroke(pool, x, y, z, xx, yy, zz, width, col) {
  b.set(xx - x, yy - y, zz - z);
  const len = b.length();
  if (len < 0.0001) return;
  q.setFromUnitVectors(up, b.multiplyScalar(1 / len));
  a.set((x + xx) / 2, (y + yy) / 2, (z + zz) / 2);
  stamp(pool, a, q, scale.set(width, len, width), col);
}
function disc(pool, x, y, z, r, col) {
  a.set(x, y, z);
  q.setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
  stamp(pool, a, q, scale.set(r, r, 1), col);
}
function poly(pool, x, z, y, r, sides, c, w = 0.033, turn = 0, parts = 1) {
  for (let j = 0; j < sides; j++) {
    const angle = turn + (TAU * j) / sides,
      next = angle + (TAU * parts) / sides;
    stroke(
      pool,
      x + r * Math.cos(angle),
      y,
      z + r * Math.sin(angle),
      x + r * Math.cos(next),
      y,
      z + r * Math.sin(next),
      w,
      c,
    );
  }
}
function effects(arena, game) {
  const { lines, bolts, flashes, fields } = arena;
  lines.count = 0;
  bolts.count = 0;
  flashes.count = 0;
  fields.count = 0;
  const aimed = arena.aim,
    hero = game.player,
    engaged = hero.target;
  if (engaged && engaged.alive && hero.alive) {
    const r = engaged.radius + 0.22;
    poly(lines, engaged.x, engaged.y, 0.093, r, 8, '#ffb98d', 0.036, game.t * 0.44, 0.58);
  }
  if (aimed && hero.alive) {
    const ci = aimed.id === 'override' ? OVERRIDE : TECH,
      ar = aimed.range || 0;
    if (ar > 0) poly(lines, hero.x, hero.y, 0.069, ar, 64, ci, 0.021, 0, 0.64);
    const dx = aimed.x - hero.x,
      dy = aimed.y - hero.y,
      d = Math.hypot(dx, dy) || 1;
    const length = ar ? Math.min(ar, d) : 0,
      ex = hero.x + (dx * length) / d,
      ey = hero.y + (dy * length) / d;
    if (!['barrier', 'shield', 'uplink'].includes(aimed.id)) {
      poly(lines, ex, ey, 0.09, aimed.radius || 0.48, aimed.radius ? 32 : 4, ci, 0.039, Math.PI / 4, 0.82);
      if (length > 1) {
        for (let j = 0.7; j < length - 0.49; j += 0.95) {
          const e = Math.min(length - 0.35, j + 0.55);
          stroke(
            lines,
            hero.x + (dx * j) / d,
            0.085,
            hero.y + (dy * j) / d,
            hero.x + (dx * e) / d,
            0.085,
            hero.y + (dy * e) / d,
            0.026,
            ci,
          );
        }
      }
    }
  }
  for (const u of game.units) {
    if (!u.alive || !u.root || Math.abs(u.x - arena.cx) > arena.range) continue;
    const r = u.radius * 1.2;
    poly(lines, u.x, u.y, 0.12, r, 6, TECH, 0.05, Math.PI / 6);
    for (let i = 0; i < 4; i++) {
      const n = i * Math.PI * 0.5;
      stroke(
        lines,
        u.x + Math.cos(n) * r,
        0.14,
        u.y + Math.sin(n) * r,
        u.x + Math.cos(n + 0.62) * r * 0.66,
        0.52,
        u.y + Math.sin(n + 0.62) * r * 0.66,
        0.048,
        TECH,
      );
    }
  }
  for (const p of game.projectiles) {
    if (Math.abs(p.x - arena.cx) > arena.range) continue;
    let dx = p.dx || 0,
      dy = p.dy || 0;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    const col = damageColor(p.damage_type),
      high =
        p.source === 'defense_node'
          ? 2.17
          : p.source === 'core'
            ? 2.65
            : p.source === 'drone'
              ? 0.76
              : 1.18;
    const thick = p.damage_type === 'kinetic' ? 0.055 : 0.1 + (p.tier || 0) * 0.039;
    const l = p.damage_type === 'kinetic' ? 0.85 : 1.21 + (p.tier || 0) * 0.29;
    stroke(bolts, p.x, high, p.y, p.x - dx * l, high, p.y - dy * l, thick, col);
    stroke(bolts, p.x, high, p.y, p.x - dx * 0.3, high, p.y - dy * 0.3, thick * 1.36, '#fff4cf');
    if (p.source === 'program:root') {
      const n = game.t * 9;
      for (let j = 0; j < 4; j++) {
        const t = j / 3,
          r = 0.2 + 0.05 * p.tier;
        let off = Math.cos(n + t * 5) * r,
          oy = Math.sin(n + t * 5) * r;
        stroke(
          bolts,
          p.x - dx * t * l - dy * off,
          high + oy,
          p.y - dy * t * l + dx * off,
          p.x - dx * t * l + dy * off,
          high - oy,
          p.y - dy * t * l - dx * off,
          0.043,
          TECH,
        );
      }
    } else if (p.damage_type === 'override') {
      for (let j = 0; j < 3; j++) {
        let u = j * 0.4,
          v = u + 0.36,
          da = (j % 2 ? 1 : -1) * (0.17 + p.tier * 0.03);
        stroke(
          bolts,
          p.x - dx * u - dy * da,
          high + 0.1,
          p.y - dy * u + dx * da,
          p.x - dx * v + dy * da,
          high - 0.09,
          p.y - dy * v - dx * da,
          thick * 0.49,
          '#ffe4ff',
        );
      }
    } else if (p.damage_type !== 'kinetic') {
      stroke(
        bolts,
        p.x - dx * 0.4 - dy * 0.23,
        high,
        p.y - dy * 0.4 + dx * 0.23,
        p.x + 0.1 * dx,
        high,
        p.y + 0.1 * dy,
        thick * 0.54,
        col,
      );
      stroke(
        bolts,
        p.x - dx * 0.4 + dy * 0.23,
        high,
        p.y - dy * 0.4 - dx * 0.23,
        p.x + 0.1 * dx,
        high,
        p.y + 0.1 * dy,
        thick * 0.54,
        col,
      );
    }
  }
  for (const z of game.zones) {
    if (Math.abs(z.x - arena.cx) > arena.range) continue;
    const col = faction(z.side).bright,
      r = z.radius,
      tier = z.tier || 1;
    disc(fields, z.x, 0.05, z.y, r, col);
    poly(lines, z.x, z.y, 0.088, r, 8, col, 0.035 + tier * 0.009, Math.PI / 8);
    poly(lines, z.x, z.y, 0.075, r * (0.46 + ((game.t * 0.38) % 0.51)), 12, TECH, 0.022, game.t * 0.3, 0.7);
    for (let j = 0; j < tier * 3; j++) {
      let n = game.t * 0.6 + (TAU * j) / (tier * 3);
      stroke(
        lines,
        z.x + r * 0.83 * Math.cos(n),
        0.05,
        z.y + r * 0.83 * Math.sin(n),
        z.x + r * 0.83 * Math.cos(n),
        0.27 + (1 + Math.sin(n * 5)) * 0.19,
        z.y + r * 0.83 * Math.sin(n),
        0.048,
        TECH,
      );
    }
  }
  for (const e of game.effects) {
    if (Math.abs(e.x - arena.cx) > arena.range) continue;
    const progress = clamp(e.age / e.duration, 0, 1),
      t = progress,
      r = e.radius || 1,
      team = faction(e.side).bright,
      tier = e.tier || 1;
    const col = e.damage_type ? damageColor(e.damage_type) : team;
    if (e.type === 'move') {
      poly(lines, e.x, e.y, 0.075, r * (1 - 0.52 * t), 4, team, 0.037, Math.PI / 4, 0.68);
      for (let j = 0; j < 4; j++) {
        let n = (j * TAU) / 4;
        stroke(
          lines,
          e.x + Math.cos(n) * r * (1.7 - 0.6 * t),
          0.08,
          e.y + Math.sin(n) * r * (1.7 - 0.6 * t),
          e.x + Math.cos(n) * r * (0.8 - 0.36 * t),
          0.08,
          e.y + Math.sin(n) * r * (0.8 - 0.36 * t),
          0.049,
          team,
        );
      }
    } else if (e.type === 'hit' || e.type === 'shielded') {
      if (t > 0.64) continue;
      for (let j = 0; j < (e.damage_type === 'override' ? 8 : 4); j++) {
        const ang = e.id * 3.87 + j * 2.16,
          k = (0.18 + 0.75 * t) * r;
        stroke(
          lines,
          e.x + Math.cos(ang) * k,
          0.48 + 0.6 * Math.sin(t * 3 + j) * t,
          e.y + Math.sin(ang) * k,
          e.x + Math.cos(ang) * (k + 0.22 * (1 - t)),
          0.65 + 0.6 * Math.sin(t * 3 + j) * t,
          e.y + Math.sin(ang) * (k + 0.22 * (1 - t)),
          0.047 * (1 - 0.7 * t),
          col,
        );
      }
    } else if (e.type === 'dash') {
      for (let i = -1; i <= 1; i++) {
        let dx = e.x - e.fromX,
          dy = e.y - e.fromY,
          l = Math.hypot(dx, dy) || 1,
          offset = i * 0.21;
        stroke(
          lines,
          e.fromX + dx * t - (dy / l) * offset,
          0.48 + i * 0.12,
          e.fromY + dy * t + (dx / l) * offset,
          e.x - (dy / l) * offset,
          0.55 + i * 0.12,
          e.y + (dx / l) * offset,
          0.05 + tier * 0.024,
          team,
        );
      }
    } else if (e.type === 'lock') {
      poly(lines, e.x, e.y, 0.15, r, 8, '#e3b476', 0.034, 0, 0.77);
      for (let j = 0; j < 8; j++) {
        const n = (j * TAU) / 8;
        stroke(
          lines,
          e.x + Math.cos(n) * r,
          0.15,
          e.y + Math.sin(n) * r,
          e.x + Math.cos(n) * r * 0.87,
          1.8 * (1 - t) + 0.5,
          e.y + Math.sin(n) * r * 0.87,
          0.035,
          '#f1ca79',
        );
      }
    } else if (e.type === 'death' || e.type === 'destruction') {
      const big = e.type === 'destruction',
        count = big ? 22 : 8;
      if (t < 0.64) poly(lines, e.x, e.y, 0.12, r * (0.25 + t * 1.46), 14, '#ffac67', 0.065 * (1 - t));
      for (let j = 0; j < count; j++) {
        const n = e.id * 1.39 + j * 2.399,
          k = r * (0.12 + t * (0.49 + (j % 7) * 0.104)),
          h = 0.2 + (j % 5) * 0.28 + (big ? 2.8 : 1.2) * Math.sin(t * Math.PI);
        stroke(
          lines,
          e.x + Math.cos(n) * k,
          h,
          e.y + Math.sin(n) * k,
          e.x + Math.cos(n) * (k + 0.19),
          h + 0.19 * (1 - t),
          e.y + Math.sin(n) * (k + 0.19),
          (0.047 + (j % 4) * 0.025) * (1 - t),
          j % 3 ? WARM : '#ed7d43',
        );
      }
    } else {
      const up = e.type === 'uplink',
        rr = r * (up ? 1.05 - 0.29 * t : 0.36 + t * 0.72);
      poly(
        lines,
        e.x,
        e.y,
        0.08,
        rr,
        up ? 12 : 8,
        team,
        0.032 + tier * 0.009,
        game.t * 0.71,
        up ? 0.76 : 0.92,
      );
      if (up || e.type === 'spawn' || e.type === 'cast') {
        const count = 4 + tier;
        for (let j = 0; j < count; j++) {
          const n = (j * TAU) / count + game.t * (up ? 1.6 : 0.62),
            h = (up ? 0.9 + 1.8 * t : 0.55) * (tier * 0.17 + 1);
          stroke(
            lines,
            e.x + Math.cos(n) * rr,
            0.1,
            e.y + Math.sin(n) * rr,
            e.x + Math.cos(n + 0.14) * rr * 0.88,
            0.1 + h * (0.7 + 0.3 * Math.sin(game.t * 5 + j)),
            e.y + Math.sin(n + 0.14) * rr * 0.88,
            0.029,
            team,
          );
        }
      }
    }
  }
  for (const obj of game.structures) {
    const hp = obj.hp / obj.maxHp;
    if (Math.abs(obj.x - arena.cx) > arena.range || hp > 0.64) continue;
    const count = hp === 0 ? 2 : hp < 0.3 ? 5 : 3;
    for (let j = 0; j < count; j++) {
      const t = (game.t * (0.44 + 0.03 * j) + 0.37 * j) % 1;
      const x = obj.x + Math.sin(j * 3.52) * obj.radius * 0.56,
        y = obj.y + Math.cos(j * 3.52) * obj.radius * 0.56;
      const size = (0.075 + 0.23 * t) * (hp === 0 ? 0.75 : 1);
      a.set(x + 0.2 * t, 0.82 + t * (obj.kind === 'core' ? 2.7 : 1.9), y + Math.sin(j + t * 3) * 0.16);
      q.setFromAxisAngle(up, t * 2.8 + j);
      stamp(
        flashes,
        a,
        q,
        scale.set(size, size * 0.72, size * 0.85),
        t < 0.22 ? '#f9a763' : t > 0.79 ? '#515255' : '#6c625b',
      );
    }
  }
  for (const mesh of [lines, bolts, flashes, fields]) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
export class Arena {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene();
    this.scene.background = new T.Color('#6c716e');
    this.scene.fog = new T.FogExp2('#565660', 0.0033);
    this.scene.environment = skyLight();
    this.scene.environmentIntensity = 0.43;
    this.camera = new T.OrthographicCamera(-20, 20, 12, -12, 0.25, 175);
    this.scene.add(new T.HemisphereLight('#c4e5ed', '#53707a', 0.91));
    this.sun = new T.DirectionalLight('#ffc68a', 3.05);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    Object.assign(sc, { left: -29, right: 29, top: 27, bottom: -27, near: 1, far: 100 });
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.00042;
    this.sun.shadow.normalBias = 0.034;
    this.scene.add(this.sun, this.sun.target);
    this.lamps = Array.from({ length: 3 }, () => {
      const light = new T.PointLight(0x63ffe6, 20, 10, 2);
      this.scene.add(light);
      return light;
    });
    const rim = new T.DirectionalLight('#88c6cb', 0.8);
    rim.position.set(-9, 6, -16);
    this.scene.add(rim);
    this.world = createWorld(this.scene);
    this.registry = new Map();
    this.lines = pool(this.scene, new T.CylinderGeometry(1, 1, 1, 5), 1450);
    this.bolts = pool(this.scene, new T.CylinderGeometry(1, 1, 1, 6), 640);
    this.bolts.material.transparent = true;
    this.bolts.material.depthTest = false;
    this.bolts.material.depthWrite = false;
    this.bolts.renderOrder = 4;
    this.flashes = pool(this.scene, new T.IcosahedronGeometry(1), 70);
    this.fields = pool(this.scene, new T.CircleGeometry(1, 40), 32, true);
    this.overlay = document.createElement('canvas');
    this.overlay.ariaHidden = 'true';
    Object.assign(this.overlay.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
    });
    canvas.after(this.overlay);
    this.ctx = this.overlay.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.range = 34;
    this.cx = -75;
    this.cz = -1.9;
    this.follow = true;
    this.game = null;
    this.hits = [];
    this.resize();
  }
  resize() {
    const w = Math.round(this.canvas.clientWidth || window.innerWidth),
      h = Math.round(this.canvas.clientHeight || window.innerHeight);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.overlay.width = w;
    this.overlay.height = h;
    const span = clamp(21.3 + Math.max(0, 1.65 - w / h) * 4.8, 21.3, 25.5);
    this.camera.left = ((-span / 2) * w) / h;
    this.camera.right = ((span / 2) * w) / h;
    this.camera.top = span / 2;
    this.camera.bottom = -span / 2;
    this.camera.updateProjectionMatrix();
    this.range = this.camera.right + 13;
  }
  updateCamera(game, dt, reset) {
    if (this.follow) {
      const k = reset ? 1 : 1 - Math.exp(-dt * 7);
      let x = clamp(game.player.x + 2.3, -78, 78),
        z = clamp(game.player.y * 0.69 - 0.5, -7, 7);
      this.cx += (x - this.cx) * k;
      this.cz += (z - this.cz) * k;
    }
    this.camera.position.set(this.cx - 12.8, 27, this.cz + 28.5);
    this.camera.lookAt(this.cx, 0, this.cz);
    this.camera.updateMatrixWorld();
    // Quantised shadow framing prevents subpixel crawling while the camera follows a runner.
    const lampX = Math.round(this.cx * 4) * 0.25,
      lampZ = Math.round(this.cz * 4) * 0.25;
    this.sun.position.set(lampX - 29, 25, lampZ - 17);
    this.sun.target.position.set(lampX, 0, lampZ);
  }
  focus(x, y) {
    this.follow = false;
    this.cx = clamp(x, -84, 84);
    this.cz = clamp(y, -10, 10);
  }
  snap() {
    this.follow = true;
  }
  pan(dx, dy) {
    const scale = (this.camera.right - this.camera.left) / this.width;
    right.setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
    down.set(this.camera.position.x - this.cx, 0, this.camera.position.z - this.cz).normalize();
    this.focus(
      this.cx + right.x * dx * scale + down.x * dy * scale * 1.48,
      this.cz + right.z * dx * scale + down.z * dy * scale * 1.48,
    );
  }
  screen(x, y, z = 0) {
    v.set(x, z, y).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (0.5 - v.y * 0.5) * this.height };
  }
  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect(),
      x = clientX - rect.left,
      y = clientY - rect.top;
    pointer.set((x / Math.max(1, rect.width)) * 2 - 1, (-y / Math.max(1, rect.height)) * 2 + 1);
    ray.setFromCamera(pointer, this.camera);
    const point = ray.ray.intersectPlane(ground, v);
    const px = point?.x || 0,
      py = point?.z || 0;
    let best = null,
      nearest = Infinity;
    for (const h of this.hits) {
      if (x >= h.label.left && x <= h.label.right && y >= h.label.top && y <= h.label.bottom) {
        best = h.id;
        break;
      }
      const t = clamp((y - h.head) / (h.foot - h.head || 1), 0, 1),
        dx = (x - h.x) / (h.r + 4),
        dy = (y - (h.head + (h.foot - h.head) * t)) / (h.r * 0.55 + 4),
        score = dx * dx + dy * dy;
      if (score <= 1.2 && score < nearest) {
        best = h.id;
        nearest = score;
      }
    }
    return { x: clamp(px, -84, 84), y: clamp(py, -9.5, 9.5), id: best };
  }
  render(game, dt = 1 / 60) {
    if (!game) return;
    const fresh = this.game !== game;
    this.game = game;
    if (fresh) {
      for (const m of this.registry.values()) this.scene.remove(m.group);
      this.registry.clear();
      this.snap();
    }
    this.resize();
    this.updateCamera(game, dt, fresh);
    this.world.update(this.cx, this.range);
    const units = game.units,
      visible = [];
    const objectives = game.structures
      .filter((s) => s.alive)
      .sort((a, b) => Math.abs(a.x - this.cx) - Math.abs(b.x - this.cx));
    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i],
        s = objectives[i];
      lamp.intensity = s ? (s.kind === 'core' ? 52 : 32) * (0.3 + (0.7 * s.hp) / s.maxHp) : 0;
      if (s) {
        lamp.color.set(faction(s.side).bright);
        lamp.position.set(s.x, 2.45, s.y + 0.35);
      }
    }
    for (const m of this.registry.values()) m.seen = false;
    for (const u of units) {
      let m = this.registry.get(u.id);
      const near = Math.abs(u.x - this.cx) < this.range;
      if (!m && near) {
        m = makeUnit(u);
        this.scene.add(m.group);
        this.registry.set(u.id, m);
      }
      if (!m) continue;
      m.seen = true;
      m.group.visible = near;
      if (near) {
        animateUnit(m, u, game.t, dt);
        if (m.xray) {
          const close =
            game.structures.some(
              (s) => Math.abs(s.x - u.x) < s.radius + 2.7 && Math.abs(s.y - u.y) < s.radius + 5.5,
            ) ||
            Math.abs(u.y) > 8 ||
            Math.abs(u.x) > 81;
          for (const piece of m.xray) piece.visible = close;
        }
        visible.push([m, u]);
      }
    }
    for (const [id, m] of this.registry) {
      if (!m.seen) {
        this.scene.remove(m.group);
        this.registry.delete(id);
      }
    }
    effects(this, game);
    this.renderer.render(this.scene, this.camera);
    this.labels(visible, game);
  }
  labels(visible, game) {
    const ctx = this.ctx,
      w = this.width,
      h = this.height,
      coef = clamp(h / 880, 0.95, 1.26);
    ctx.clearRect(0, 0, w, h);
    this.hits.length = 0;
    const pxPer = h / (this.camera.top - this.camera.bottom),
      occupied = [];
    const priority = ([m, u]) => (u.kind === 'operative' ? 0 : u.kind === 'drone' ? 2 : 1);
    visible.sort((a, b) => priority(a) - priority(b));
    for (const [m, u] of visible) {
      if (!u.alive) continue;
      const isHero = u.kind === 'operative',
        struct = u.kind === 'node' || u.kind === 'core',
        isOwn = u.side === 'player';
      const pos = this.screen(u.x, u.y, m.height),
        feet = this.screen(u.x, u.y),
        sx = Math.round(pos.x),
        sy = Math.round(pos.y - 7 * coef);
      if (sx < -70 || sx > w + 70 || sy < -40 || sy > h + 30) continue;
      const width = (isHero ? 65 : struct ? 60 : 23) * coef,
        barHeight = (u.kind === 'drone' ? 3 : 5) * coef;
      const x = Math.round(sx - width * 0.5),
        titleArea = isHero || struct ? 13 * coef : 0;
      let y = sy;
      for (let j = 0; j < 6; j++) {
        const overlap = occupied.find(
          (rect) =>
            x < rect.right + 3 &&
            x + width + 3 > rect.left &&
            y - titleArea < rect.bottom + 2 &&
            y + barHeight + 2 > rect.top,
        );
        if (!overlap) break;
        y = Math.round(overlap.top - barHeight - 3);
      }
      this.hits.push({
        id: u.id,
        label: { left: x - 2, right: x + width + 2, top: y - titleArea - 2, bottom: y + barHeight + 2 },
        x: sx,
        head: pos.y,
        foot: feet.y,
        r: u.radius * pxPer * (struct ? 0.92 : 1.06),
      });
      occupied.push({ left: x - 1, right: x + width + 1, top: y - titleArea, bottom: y + barHeight });
      if (y < sy - 4) {
        ctx.strokeStyle = isOwn ? 'rgba(129,214,198,.6)' : 'rgba(231,157,126,.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + width - 3, y + barHeight + 1);
        ctx.lineTo(x + width + 4, y + barHeight + 6);
        ctx.lineTo(x + width + 4, sy + 3);
        ctx.stroke();
      }
      if (isHero || struct) {
        const title = isHero
          ? isOwn
            ? '◆  Operative'
            : '▼  Operative'
          : u.kind === 'core'
            ? 'Core'
            : 'Defense Node';
        ctx.font = '600 ' + Math.round(12 * coef) + 'px Barlow, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(17,27,36,.96)';
        ctx.lineWidth = 3.3;
        ctx.strokeText(title, sx, y - 2);
        ctx.fillStyle = isHero ? '#fff6df' : '#e5ebe5';
        ctx.fillText(title, sx, y - 2);
      }
      ctx.fillStyle = 'rgba(10,21,33,.92)';
      ctx.fillRect(x - 1, y - 1, width + 2, barHeight + 2);
      ctx.fillStyle = isOwn ? '#74f5dc' : '#ff8c69';
      ctx.fillRect(x, y, width * clamp(u.hp / u.maxHp, 0, 1), barHeight);
      if (isHero || struct) {
        ctx.fillStyle = 'rgba(18,35,42,.55)';
        for (let i = 1; i < 5; i++) ctx.fillRect(Math.round(x + (width * i) / 5), y, 1, barHeight);
        if (u.shield > 0) {
          ctx.fillStyle = '#d4faff';
          ctx.fillRect(x, y + barHeight + 1, width * clamp(u.shield / u.maxHp, 0, 1), 2);
        }
      }
    }
    // Give the newest hit the row nearest its target. Earlier hits rise above it;
    // this keeps simultaneous Drone volleys and overlapping unit labels legible.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const fontSize = Math.round(12 * coef);
    ctx.font = '500 ' + fontSize + 'px Plex, monospace';
    for (let i = game.effects.length - 1; i >= 0; i--) {
      const e = game.effects[i];
      const isDamage = e.type === 'hit' || e.type === 'shielded';
      if (e.type !== 'lock' && !(isDamage && game.mode === 'practice')) continue;
      const t = e.age / e.duration;
      const p = this.screen(e.x, e.y, 1.5 + t * 1.1);
      if (p.x < -60 || p.x > w + 60 || p.y < 0 || p.y > h + 40) continue;
      const damageType = { tech: 'Tech', override: 'Override', kinetic: 'Kinetic' }[e.damage_type];
      const label =
        e.type === 'lock'
          ? 'Gesperrt'
          : String(e.amount).replace('.', ',') +
            ' ' +
            damageType +
            (e.type === 'shielded' ? ' · Schild' : '');
      const halfWidth = label.length * fontSize * 0.31 + 2;
      const left = p.x - halfWidth,
        right = p.x + halfWidth;
      let y = p.y;
      const nearby = occupied
        .filter((rect) => rect.right + 3 > left && rect.left - 3 < right)
        .sort((a, b) => b.bottom - a.bottom);
      for (const rect of nearby) {
        if (y > rect.top - 2 && y - fontSize < rect.bottom + 2) y = rect.top - 3;
      }
      occupied.push({ left, right, top: y - fontSize, bottom: y });
      ctx.globalAlpha = Math.min(1, (1 - t) * 3.5);
      ctx.strokeStyle = '#1e262f';
      ctx.lineWidth = 3;
      ctx.strokeText(label, p.x, y);
      ctx.fillStyle = e.type === 'lock' ? '#ffd59e' : damageColor(e.damage_type);
      ctx.fillText(label, p.x, y);
    }
    ctx.globalAlpha = 1;
  }
  dispose() {
    this.overlay.remove();
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    this.scene.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material)
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    });
    for (const m of materials) {
      for (const val of Object.values(m)) if (val?.isTexture) textures.add(val);
      m.dispose();
    }
    if (this.scene.environment) textures.add(this.scene.environment);
    for (const mesh of [this.lines, this.bolts, this.fields, this.flashes]) mesh.dispose();
    for (const tex of textures) tex.dispose();
    for (const geo of geometries) geo.dispose();
    this.sun.shadow.dispose();
    this.registry.clear();
    this.scene.clear();
    this.renderer.resetState();
    this.renderer.dispose();
  }
}
