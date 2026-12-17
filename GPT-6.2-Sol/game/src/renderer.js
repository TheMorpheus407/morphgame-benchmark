import * as THREE from 'three';
import { FIELD } from './sim.js';
import { BLUE, RED, box, decal, flat, glowMaterial, groundRing, group } from './visuals/kit.js';
import { makeCity, makeDeck, makeWeather } from './visuals/deck.js';
import { makeDrone, makeLock, makeStructure } from './visuals/foundry.js';
import { makeOperative } from './visuals/operative.js';
import { addEffect, addProjectile, positionProjectile } from './visuals/signals.js';

const clamp = THREE.MathUtils.clamp;
const halfHeight = 19;
const CAMERA_OFFSET = new THREE.Vector3(-6.35, 40.3, 39.0);
const ARENA_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const HEALTH = {
  player: flat(0x81f4dd, { depthTest: false, depthWrite: false }),
  bot: flat(0xff7769, { depthTest: false, depthWrite: false }),
};
const TRIM = flat(0x25323c, { depthTest: false, depthWrite: false });
const TRACK = flat(0x0a131a, { depthTest: false, depthWrite: false });
const LOST = flat(0x916248, { depthTest: false, depthWrite: false });
const OUTLINE = flat(0x8da29e, { depthTest: false, depthWrite: false });
const lockGroups = new Map();

function buildLabel(scene, view, u) {
  const label = group(scene);
  const large = u.kind === 'node' || u.kind === 'core';
  const width = u.kind === 'drone' ? 1.08 : u.kind === 'core' ? 2.81 : large ? 2.26 : 1.97;
  const height = u.kind === 'drone' ? .092 : .145;
  const facing = group(label);
  const padding = u.kind === 'drone' ? .024 : .046;
  const background = box(facing, TRIM, 0, 0, 0, width + .125, height + padding, .010);
  const track = box(facing, TRACK, 0, 0, .015, width, height, .009);
  const loss = box(facing, LOST, 0, 0, .025, width, height, .008);
  const fill = box(facing, HEALTH[u.side], 0, 0, .032, width, height, .007);
  [background, track, loss, fill].forEach((element, i) => { element.renderOrder = 140 + i; });
  const divisors = u.kind === 'drone' ? 0 : u.kind === 'operative' ? 3 : u.kind === 'core' ? 6 : 4;
  for (let j = 1; j <= divisors; j++) {
    const nick = box(facing, TRACK, (-.5 + j / (divisors + 1)) * width, 0, .042, .027, height, .006);
    nick.renderOrder = 145;
  }
  if (u.kind === 'operative') {
    const signal = box(facing, HEALTH[u.side], -width * .5 - .21, .01, .048, .137, .137, .008);
    signal.rotation.z = u.side === 'player' ? 0 : Math.PI / 4;
    signal.renderOrder = 146;
  }
  let lock;
  if (large) {
    for (const end of [-1, 1]) {
      const cap = box(facing, OUTLINE, end * (width / 2), -.024, .011, .021, .09, .008);
      cap.renderOrder = 139;
    }
    lock = group(facing, 0, .49, 0);
    if (!lockGroups.has('base')) {
      const template = new THREE.Group();
      makeLock(template);
      lockGroups.set('base', template);
    }
    lock.add(lockGroups.get('base').clone(true));
    lock.scale.setScalar(.67);
  }
  view.label = label;
  view.labelFacing = facing;
  view.labelWidth = width;
  view.labelLock = lock;
  view.hpBar = fill;
  view.lostBar = loss;
  view.displayHp = 1;
}

function updateLabel(view, u, camera, dt) {
  const label = view.label;
  label.visible = u.alive;
  if (!u.alive) return;
  label.position.set(u.x, view.labelY, u.y);
  view.labelFacing.quaternion.copy(camera.quaternion);
  const ratio = clamp(u.hp / u.maxHp, 0, 1);
  const lost = Math.max(ratio, view.displayHp - dt * .55);
  view.displayHp = lost;
  view.hpBar.scale.x = Math.max(.0001, ratio * view.labelWidth);
  view.hpBar.position.x = (ratio - 1) * view.labelWidth * .5;
  view.lostBar.visible = lost > ratio + .001;
  view.lostBar.scale.x = Math.max(.0001, lost * view.labelWidth);
  view.lostBar.position.x = (lost - 1) * view.labelWidth * .5;
  if (view.labelLock) view.labelLock.visible = !u.vulnerable;
}

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x152738);
    this.scene.fog = new THREE.Fog(0x152738, 59, 139);
    this.camera = new THREE.PerspectiveCamera(37.2, 16 / 9, .5, 246);
    this.worldHalfWidth = 34;
    this.worldHalfHeight = halfHeight;
    this.camera.position.copy(CAMERA_OFFSET);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld(true);
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.tmp = new THREE.Vector3();
    this.world = new THREE.Vector3();
    this.cameraLocked = true;
    this.cameraX = 0;
    this.cameraY = 0;
    this.panX = 0;
    this.panY = 0;
    this.hovered = null;
    this.active = null;
    this.width = 0;
    this.height = 0;
    this.pixelRatio = 1;
    this.layers = {
      lights: group(this.scene),
      stage: group(this.scene),
      units: group(this.scene),
      labels: group(this.scene),
      spells: group(this.scene),
      indicators: group(this.scene),
    };
    this.layers.lights.add(new THREE.HemisphereLight(0xc9e5ec, 0x415061, 2.33));
    const main = new THREE.DirectionalLight(0xe6f6ff, 2.91);
    main.position.set(-28, 38, 31);
    this.layers.lights.add(main);
    const rim = new THREE.DirectionalLight(0x719dff, 1.12);
    rim.position.set(25, 14, -39);
    this.layers.lights.add(rim);
    const redRim = new THREE.DirectionalLight(0xffc0aa, .71);
    redRim.position.set(57, 12, 17);
    this.layers.lights.add(redRim);
    makeCity(this.layers.stage);
    makeDeck(this.layers.stage);
    this.updateWeather = makeWeather(this.layers.stage);
    this.frame = 0;
    this.units = new Map();
    this.projectiles = new Map();
    this.effects = new Map();
    this.ringMat = flat(0xa7efe0, { transparent: true, opacity: .64, depthWrite: false, blending: THREE.AdditiveBlending });
    this.aim = group(this.layers.indicators);
    this.aim.visible = false;
    groundRing(this.aim, this.ringMat, 0, .086, 0, 1, .025, 64);
    groundRing(this.aim, this.ringMat, 0, .079, 0, .94, .013, 64);
    this.reticle = group(this.layers.indicators);
    this.reticle.visible = false;
    this.reticleMaterial = flat(RED, { transparent: true, opacity: .84, depthWrite: false, blending: THREE.AdditiveBlending });
    groundRing(this.reticle, this.reticleMaterial, 0, .083, 0, 1, .036, 36, Math.PI * .74).rotation.z = .65;
    groundRing(this.reticle, this.reticleMaterial, 0, .083, 0, 1, .036, 36, Math.PI * .74).rotation.z = Math.PI + .65;
    this.cursorMaterial = flat(BLUE, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.cursorGlow = glowMaterial(BLUE, .68);
    this.cursor = group(this.layers.indicators);
    this.cursor.visible = false;
    decal(this.cursor, this.cursorGlow, 0, .083, 0, 4.19, 4.19);
    groundRing(this.cursor, this.cursorMaterial, 0, .12, 0, .54, .044, 26);
    for (let j = 0; j < 4; j++) {
      const arm = group(this.cursor);
      arm.rotation.y = j * Math.PI / 2;
      box(arm, this.cursorMaterial, 0, .12, .84, .072, .025, .29).rotation.y = .33;
    }
    this.markerTime = -1;
  }

  resize() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (!width || !height || (width === this.width && height === this.height && dpr === this.pixelRatio)) return;
    this.width = width;
    this.height = height;
    this.pixelRatio = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    const h = Math.max(halfHeight, 28 / aspect);
    this.worldHalfWidth = h * aspect;
    this.worldHalfHeight = h;
    this.camera.aspect = aspect;
    this.camera.fov = THREE.MathUtils.radToDeg(Math.atan(h / CAMERA_OFFSET.length()) * 2);
    this.camera.updateProjectionMatrix();
  }

  project(x, y, height = 0) {
    this.tmp.set(x, height, y).project(this.camera);
    return { x: (this.tmp.x + 1) * this.width / 2, y: (1 - this.tmp.y) * this.height / 2 };
  }

  pick(clientX, clientY, game) {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    this.ndc.set(localX / rect.width * 2 - 1, 1 - localY / rect.height * 2);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (!this.raycaster.ray.intersectPlane(ARENA_PLANE, this.world)) this.world.set(game.player.x, 0, game.player.y);
    let unit = null;
    let best = Infinity;
    const pixels = this.height / (2 * this.worldHalfHeight);
    for (const u of game.units) {
      if (!u.alive || Math.abs(u.x - this.cameraX) > this.worldHalfWidth + 14) continue;
      const yHint = this.units.get(u.id)?.labelY ?? (u.kind === 'operative' ? 3.60 : 1.65);
      const clipHead = this.project(u.x, u.y, yHint);
      const clipFeet = this.project(u.x, u.y, 0);
      const visualRadius = u.kind === 'core' ? 3.92 : this.units.get(u.id)?.pickRadius ?? u.radius;
      const projectedEdge = this.project(u.x + Math.max(visualRadius, .52), u.y, 0);
      const halfWidth = Math.abs(projectedEdge.x - clipFeet.x) + 6;
      const top = clipHead.y - 4;
      const bottom = clipFeet.y + Math.max(12, u.radius * pixels * .52);
      if (Math.abs(localX - clipFeet.x) > halfWidth || localY < top || localY > bottom) continue;
      const center = (top + bottom) / 2;
      const score = Math.abs(localX - clipFeet.x) / halfWidth + Math.abs(localY - center) / (bottom - top) + (u.kind === 'operative' ? -.15 : 0);
      if (score < best) {
        best = score;
        unit = u;
      }
    }
    return { x: this.world.x, y: this.world.z, unit };
  }

  setAim(x, y, radius, color = 0x8afce8) {
    this.aim.visible = Number.isFinite(x) && Number.isFinite(y) && radius > 0;
    if (!this.aim.visible) return;
    this.aim.position.set(x, 0, y);
    this.aim.scale.set(radius, 1, radius);
    this.ringMat.color.set(color);
  }

  setHover(id) {
    this.hovered = typeof id === 'object' ? id?.id : id;
  }

  setMoveMarker(x, y) {
    this.cursor.position.set(clamp(x, FIELD.left, FIELD.right), 0, clamp(y, -FIELD.halfWidth, FIELD.halfWidth));
    this.markerTime = 0;
  }

  centerOnPlayer() {
    this.cameraLocked = true;
  }

  focusAt(x, y = 0) {
    this.cameraLocked = false;
    this.panX = clamp(x, FIELD.left, FIELD.right);
    this.panY = clamp(y, -15, 15);
  }

  pan(dx, dy) {
    const ratio = 2 * this.worldHalfHeight / Math.max(1, this.height);
    if (this.cameraLocked) this.focusAt(this.cameraX, this.cameraY);
    this.panX = clamp(this.panX + dx * ratio, FIELD.left, FIELD.right);
    this.panY = clamp(this.panY + dy * ratio, -15, 15);
  }

  reset(game) {
    this.active = game;
    this.cameraLocked = true;
    this.cameraX = game.player.x;
    this.cameraY = 0;
    this.markerTime = -1;
    this.hovered = null;
    this.aim.visible = false;
    this.layers.units.clear();
    this.layers.labels.clear();
    this.layers.spells.clear();
    for (const fx of this.effects.values()) fx.dispose();
    this.units.clear();
    this.projectiles.clear();
    this.effects.clear();
  }

  updateCamera(game, dt) {
    const desiredX = this.cameraLocked ? game.player.x : this.panX;
    const desiredY = this.cameraLocked ? clamp(game.player.y * .30, -4, 4) : this.panY;
    const smooth = 1 - Math.exp(-Math.max(dt, .001) * (this.cameraLocked ? 7.2 : 13));
    this.cameraX += (desiredX - this.cameraX) * smooth;
    this.cameraY += (desiredY - this.cameraY) * smooth;
    this.camera.position.copy(CAMERA_OFFSET).add(this.tmp.set(this.cameraX, 0, this.cameraY));
    this.camera.lookAt(this.cameraX, 0, this.cameraY);
    this.camera.updateMatrixWorld(true);
  }

  updateUnits(game, dt) {
    for (const u of game.units) {
      const inView = Math.abs(u.x - this.cameraX) < this.worldHalfWidth + 14 && Math.abs(u.y - this.cameraY) < this.worldHalfHeight * 2;
      let view = this.units.get(u.id);
      if (!view) {
        if (!inView) continue;
        const root = group(this.layers.units);
        const asset = u.kind === 'operative' ? makeOperative(root, u) : u.kind === 'drone' ? makeDrone(root, u) : makeStructure(root, u);
        view = { root, ...asset };
        buildLabel(this.layers.labels, view, u);
        this.units.set(u.id, view);
      }
      view.last = this.frame;
      view.root.visible = inView;
      if (inView) {
        view.root.position.set(u.x, 0, u.y);
        view.update(u, dt, game.time);
        updateLabel(view, u, this.camera, dt);
      } else {
        view.label.visible = false;
      }
    }
    for (const [id, view] of this.units) {
      if (view.last !== this.frame) {
        this.layers.units.remove(view.root);
        this.layers.labels.remove(view.label);
        this.units.delete(id);
      }
    }
  }

  updateSpells(game) {
    for (const p of game.projectiles) {
      if (Math.abs(p.x - this.cameraX) > this.worldHalfWidth + 13) continue;
      let view = this.projectiles.get(p.id);
      if (!view) {
        view = { node: addProjectile(this.layers.spells, p) };
        this.projectiles.set(p.id, view);
      }
      view.last = this.frame;
      positionProjectile(view.node, p, p.targetId === null ? null : game.unitById.get(p.targetId));
    }
    for (const [id, view] of this.projectiles) {
      if (view.last !== this.frame) {
        this.layers.spells.remove(view.node);
        this.projectiles.delete(id);
      }
    }
    for (const fx of game.effects) {
      if (Math.abs(fx.x - this.cameraX) > this.worldHalfWidth + 15) continue;
      let view = this.effects.get(fx.id);
      if (!view) {
        view = addEffect(this.layers.spells, fx);
        this.effects.set(fx.id, view);
      }
      view.last = this.frame;
      view.position(fx, game.time);
    }
    for (const [id, view] of this.effects) {
      if (view.last !== this.frame) {
        this.layers.spells.remove(view.root);
        view.dispose();
        this.effects.delete(id);
      }
    }
  }

  render(game, dt = 1 / 60) {
    this.resize();
    if (!this.height) return;
    if (game !== this.active) this.reset(game);
    this.frame++;
    this.updateWeather(game.time);
    this.updateCamera(game, Math.min(dt, .10));
    this.updateUnits(game, Math.min(dt, .10));
    this.updateSpells(game);
    const hovered = this.hovered ? game.unitById?.get(this.hovered) ?? game.units.find(u => u.id === this.hovered) : null;
    this.reticle.visible = !!hovered?.alive;
    if (this.reticle.visible) {
      const radius = hovered.radius + .35;
      this.reticle.position.set(hovered.x, 0, hovered.y);
      this.reticle.scale.set(radius, 1, radius);
      this.reticleMaterial.color.setHex(hovered.side === 'player' ? BLUE : RED);
    }
    if (this.markerTime >= 0) this.markerTime += dt;
    this.cursor.visible = this.markerTime >= 0 && this.markerTime < .82;
    if (this.cursor.visible) {
      const x = this.markerTime;
      this.cursor.scale.set(1 + x * 1.95, 1, 1 + x * 1.95);
      this.cursorMaterial.opacity = Math.pow(Math.max(0, 1 - x / .82), 2) * .96;
      this.cursorGlow.opacity = this.cursorMaterial.opacity * .69;
    }
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    for (const fx of this.effects.values()) fx.dispose();
    this.renderer.dispose();
  }
}
