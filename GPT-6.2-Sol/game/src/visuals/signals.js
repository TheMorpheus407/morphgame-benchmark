import * as THREE from 'three';
import { BLUE, RED, TAU, TYPE, bar, box, cyl, decal, flat, flare, glowMaterial, groundRing, group, mesh, torus } from './kit.js';

const round = new THREE.SphereGeometry(1, 12, 8);
const shard = new THREE.OctahedronGeometry(1, 0);
const hexWire = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 1));
const nodes = new Map();
const beamMaterial = new Map();

function solid(color) {
  let material = beamMaterial.get(color);
  if (!material) {
    material = flat(color);
    beamMaterial.set(color, material);
  }
  return material;
}

function pulseColor(effect) {
  if (effect.kind === 'blocked') return 0xffbf7b;
  if (effect.kind === 'shield') return 0x87fff1;
  if (effect.kind === 'snare') return 0x7fb9ff;
  if (effect.kind === 'zone') return 0x577fff;
  if (effect.kind === 'destroyed' || effect.kind === 'death') return 0xff8660;
  if (effect.damageType) return TYPE[effect.damageType] ?? TYPE.tech;
  return effect.side === 'player' ? BLUE : RED;
}

function projectileShape(kind, damageType) {
  const key = `${kind}:${damageType}`;
  if (nodes.has(key)) return nodes.get(key);
  const color = TYPE[damageType] ?? TYPE.kinetic;
  const group = new THREE.Group();
  const isWave = kind === 'snare' || kind === 'bolt' || kind === 'override';
  const spread = kind === 'override' ? .40 : kind === 'snare' ? .28 : kind === 'bolt' ? .20 : .095;
  const trail = kind === 'override' ? 2.7 : isWave ? 1.65 : kind === 'drone' ? .66 : 1.5;
  const head = mesh(group, isWave ? shard : round, solid(color));
  head.scale.set(spread, spread, spread * (isWave ? 1.85 : 2.35));
  if (kind === 'override') {
    const helixA = torus(group, solid(0xffcaff), 0, 0, .05, spread * 1.16, .046, 18);
    helixA.rotation.set(.62, .39, .58);
    const helixB = torus(group, solid(0xb26dff), 0, 0, -.08, spread * 1.50, .036, 18);
    helixB.rotation.set(-.64, .32, -.67);
  }
  if (kind === 'snare') {
    for (const s of [-1,1]) {
      const wing = mesh(group, shard, solid(0x9be6ff), spread * s, 0, -.11);
      wing.scale.set(spread * .47, .08, .42);
      wing.rotation.y = s * -.5;
    }
  }
  const tail = mesh(group, shard, solid(color), 0, 0, -trail * .39);
  tail.scale.set(spread * .42, spread * .37, trail * .55);
  const inner = mesh(group, round, solid(0xfff9e7), 0, .013, .059);
  inner.scale.set(spread * .55, spread * .50, spread * 1.36);
  flare(group, color, 0, 0, 0, spread * (isWave ? 8.9 : 11.8), isWave ? 1 : .86);
  nodes.set(key, group);
  return group;
}

export function addProjectile(parent, p) {
  const projectile = projectileShape(p.kind, p.damageType).clone(true);
  parent.add(projectile);
  return projectile;
}

export function positionProjectile(object, p, target) {
  const dx = p.dx ?? p.toX - p.fromX;
  const dz = p.dy ?? p.toY - p.fromY;
  const angle = Math.atan2(dx, dz);
  const flown = Math.hypot(p.x - p.fromX, p.y - p.fromY);
  const range = Math.hypot(p.toX - p.fromX, p.toY - p.fromY);
  const advance = { node: 1.03, core: .51, basic: .27, drone: .31 }[p.kind] ?? .13;
  const offset = advance * Math.max(0, 1 - flown / Math.max(advance * 3, range * .49));
  const progress = Math.min(1, (flown + offset) / Math.max(.38, range));
  const origin = { basic: 1.70, drone: .91, node: 4.03, core: 3.52, override: 1.72 }[p.kind] ?? 1.54;
  const impact = target ? { operative: 1.61, node: 2.66, core: 3.1, drone: .81 }[target.kind] : 1.28;
  const altitude = origin + (impact - origin) * progress;
  object.position.set(p.x + dx * offset, altitude, p.y + dz * offset);
  object.rotation.order = 'YXZ';
  object.rotation.set(Math.atan2(origin - impact, Math.max(1, range)), angle, 0);
  object.scale.setScalar(1 + Math.max(0, (p.tier || 1) - 1) * .18);
}

function makePulse(root, fx) {
  const color = pulseColor(fx);
  const mat = flat(color, { transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const glow = glowMaterial(color, .75);
  const t = fx.tier || 1;
  const pillar = [];
  const rings = [];
  const sparks = [];
  const r = fx.radius;
  let light;
  let cage;
  let field;
  let beam;
  switch (fx.kind) {
    case 'zone':
      field = decal(root, glow, 0, .06, 0, r * 2.15, r * 2.15);
      rings.push(groundRing(root, mat, 0, .075, 0, r, .061, 32));
      rings.push(groundRing(root, mat, 0, .067, 0, r * .79, .025, 32));
      rings.push(groundRing(root, mat, 0, .072, 0, r * .73, .029, 32));
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12;
        const arm = group(root, Math.cos(a) * r, .083, Math.sin(a) * r);
        arm.rotation.y = -a;
        box(arm, mat, -.28, 0, 0, i % 3 === 0 ? .78 : .36, .012, .055);
      }
      for (let i = 0; i < 3; i++) {
        const rail = box(root, mat, 0, .086, (i - 1) * r * .42, r * (i === 1 ? 1.6 : 1.4), .011, .052);
        rail.rotation.y = .37;
      }
      break;
    case 'shield':
      field = decal(root, glow, 0, .061, 0, r * 4.25, r * 4.25);
      cage = new THREE.LineSegments(hexWire, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .52, depthWrite: false, blending: THREE.AdditiveBlending }));
      cage.position.y = 1.5;
      cage.scale.set(r * 1.06, 1.81, r * 1.06);
      root.add(cage);
      rings.push(groundRing(root, mat, 0, .14, 0, r * 1.13, .039 + t * .008, 36));
      rings.push(groundRing(root, mat, 0, .22, 0, r * .93, .034, 6));
      if (t > 1) rings.push(groundRing(root, mat, 0, .99, 0, r * 1.12, .024, 26, Math.PI * 1.48));
      if (t > 2) rings.push(groundRing(root, mat, 0, 2.04, 0, r * .94, .026, 24, Math.PI * 1.48));
      light = flare(root, color, 0, 1.3, 0, r * (2.67 + .24 * t), .63);
      break;
    case 'uplink':
    case 'arrival':
    case 'respawn': {
      field = decal(root, glow, 0, .07, 0, r * 3.9, r * 3.9);
      for (let i = 0; i < 4; i++) rings.push(groundRing(root, mat, 0, .086 + i * .065, 0, r * (1 - i * .12), .035 + t * .009, i === 1 ? 6 : 50, i > 1 ? Math.PI * 1.3 : TAU));
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8;
        const off = (i % 2 === 0 ? 1 : .84) * r;
        const ray = box(root, mat, Math.cos(a) * off, i % 2, Math.sin(a) * off, .04 + .014 * t, 3.32, .047);
        pillar.push(ray);
      }
      beam = cyl(root, mat, 0, 3, 0, .11 * t, .48 * t, 6, 8);
      light = flare(root, color, 0, 1.64, 0, r * 4.15, .83);
      break;
    }
    case 'snare':
      field = decal(root, glow, 0, .083, 0, r * 3.1, r * 3.1);
      rings.push(groundRing(root, mat, 0, .11, 0, r, .029 + t * .014, 8));
      rings.push(groundRing(root, mat, 0, .25, 0, r * .74, .036, 8));
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + TAU / 8;
        pillar.push(bar(root, mat, [Math.cos(a) * r, .10, Math.sin(a) * r], [Math.cos(a) * r * .71, .85, Math.sin(a) * r * .71], .085, .055));
      }
      break;
    case 'dash': {
      const forward = group(root);
      forward.rotation.y = Math.PI / 2 - (fx.dir ?? 0);
      for (const s of [-1,1]) {
        for (let j = 0; j < 3; j++) {
          pillar.push(bar(forward, mat, [s * (.39 + j * .16), .26 + j * .22, -.2], [s * (.66 + j * .26), .30 + j * .36, r * (.93 - j * .10)], .083 + t * .021, .059));
        }
      }
      light = flare(forward, color, 0, .82, r * .32, r * 1.38, .47);
      break;
    }
    case 'blocked':
      light = flare(root, color, 0, 2.15, 0, r * 2.25, .8);
      rings.push(groundRing(root, mat, 0, .25, 0, r, .055, 6));
      rings.push(torus(root, mat, 0, 2.3, 0, r * .74, .075, 6));
      rings.push(torus(root, mat, 0, 2.3, 0, r * .48, .039, 6));
      rings[1].rotation.y = Math.PI / 5;
      rings[2].rotation.y = Math.PI / 5;
      break;
    default: {
      const heavy = fx.kind === 'destroyed';
      const dissipate = heavy || fx.kind === 'death';
      const height = heavy ? 1.6 : fx.targetId?.startsWith('drone') ? .92 : 1.6;
      light = flare(root, color, 0, height, 0, (dissipate ? 6.6 : 3.3) * Math.max(.65, Math.min(r, 3)), dissipate ? 1 : .75);
      rings.push(groundRing(root, mat, 0, .095, 0, Math.max(.8,r), dissipate ? .097 : .045, dissipate ? 36 : 16));
      for (let n = 0; n < (heavy ? 14 : dissipate ? 8 : 4); n++) {
        const a = n * 2.399963229728653;
        const elongate = n % 3 !== 0 ? .44 : .75;
        const ore = mesh(root, shard, mat, 0, height, 0);
        const scale = (dissipate ? .31 : .20) + (n % 4) * .048;
        ore.scale.set(scale * .32, scale * elongate, scale * .32);
        ore.rotation.set(a, n * .34, a * .41);
        sparks.push({ ore, a, elongate, height });
      }
    }
  }

  return {
    root,
    dispose() {
      mat.dispose();
      glow.dispose();
      light?.material.dispose();
      cage?.material.dispose();
    },
    position(fx, t) {
      const progress = 1 - Math.max(0, fx.life / fx.maxLife);
      const r = fx.radius;
      const swing = Math.sin(t * 8.4);
      root.position.set(fx.x, 0, fx.y);
      switch (fx.kind) {
        case 'zone': {
          const wave = (1 - (fx.nextPulse ?? .3) / .7);
          mat.opacity = .31 + .54 * Math.pow(Math.max(0, 1 - ((wave + .96) % 1)), 3);
          glow.opacity = .44 + .16 * swing;
          const scale = .22 + .86 * Math.max(0, wave);
          rings[2].scale.set(scale, scale, 1);
          rings[2].rotation.z += .014;
          break;
        }
        case 'shield':
          mat.opacity = .56 + .17 * swing;
          cage.material.opacity = .42 + .12 * swing;
          cage.rotation.y = t * .74;
          if (rings[2]) rings[2].rotation.z = t * 1.9;
          if (rings[3]) rings[3].rotation.z = -t * 2.1;
          light.material.opacity = .38 + .11 * swing;
          break;
        case 'uplink':
        case 'arrival':
        case 'respawn': {
          const restoring = fx.kind !== 'uplink';
          const intensity = restoring ? Math.max(0, 1 - progress) : .53 + .47 * progress;
          mat.opacity = .74 * intensity * (.92 + .08 * swing);
          light.material.opacity = intensity * .54;
          glow.opacity = intensity * .88;
          beam.visible = restoring || progress > .75;
          beam.scale.set(intensity, 1, intensity);
          rings[2].rotation.z = t * 2.2;
          rings[3].rotation.z = t * -3.4;
          for (const [n, ray] of pillar.entries()) {
            const phase = (t * 1.85 + n * .141) % 1;
            ray.position.y = .51 + 3.4 * phase;
            ray.scale.y = (.30 + intensity * 3.1) * Math.sin(phase * Math.PI);
          }
          break;
        }
        case 'snare':
          mat.opacity = (.80 + .13 * swing) * Math.min(1, fx.life * 5);
          rings[1].rotation.z = t * 1.7;
          break;
        case 'dash':
          mat.opacity = (1 - progress) * .8;
          light.material.opacity = (1 - progress) * .52;
          break;
        case 'blocked':
          mat.opacity = (1 - progress) * .82;
          light.material.opacity = (1 - progress) * .75;
          rings[1].rotation.z = progress * .52;
          rings[2].rotation.z = -progress * .88;
          break;
        default: {
          const heavy = fx.kind === 'destroyed';
          const expand = heavy ? 1 + progress * 3.5 : .54 + progress * 1.23;
          const opacity = Math.pow(1 - progress, 2.5);
          rings[0].scale.set(expand, expand, 1);
          light.material.opacity = opacity * (heavy ? 1 : .68);
          mat.opacity = opacity * .92;
          for (const s of sparks) {
            const distance = Math.max(.79, r) * progress * (heavy ? 3.9 : 2.6) * s.elongate;
            s.ore.position.set(Math.cos(s.a) * distance, Math.max(.15, s.height + progress * (heavy ? 3.4 : 1.5) - progress ** 2 * (heavy ? 5.1 : 2.8)), Math.sin(s.a) * distance);
          }
        }
      }
    },
  };
}

export function addEffect(parent, fx) {
  return makePulse(group(parent), fx);
}
