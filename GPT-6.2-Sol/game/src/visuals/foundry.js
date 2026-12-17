import * as THREE from 'three';
import { BLUE, RED, TAU, bake, bar, box, cyl, decal, flare, flat, glowMaterial, groundRing, group, mesh, polygon, seeded, shadowMaterial, standard, torus } from './kit.js';

const dark = standard(0x152230, .33);
const graphite = standard(0x2f4050, .41);
const pale = standard(0x667985, .42);
const iron = standard(0x425863, .56);
const black = standard(0x0f1920, .19);
const rust = standard(0x554342, .66);
const ruined = standard(0x303237, .42);
const amber = flat(0xffb469);
const blackLens = standard(0x091c24, .78, .23);
const fogTone = 0xa7b2b8;
const materialsets = {
  player: { lit: flat(0x75f8e5), bright: flat(0xc0fff3), mid: standard(0x4c9094, .49), color: BLUE, muted: flat(0x3f6871), glow: glowMaterial(0x42e9df, .78) },
  bot: { lit: flat(0xff7466), bright: flat(0xffc2a1), mid: standard(0xa45b54, .49), color: RED, muted: flat(0x794641), glow: glowMaterial(0xff4948, .78) },
};
let lockMaterial;
export function makeLock(parent) {
  if (!lockMaterial) lockMaterial = flat(0xf2bb75);
  const raw = new THREE.Group();
  box(raw, lockMaterial, 0, -.12, 0, .50, .39, .055, true);
  const shackle = torus(raw, lockMaterial, 0, .104, 0, .135, .031, 16, Math.PI);
  shackle.rotation.z = 0;
  box(raw, lockMaterial, -.132, .04, 0, .064, .14, .063);
  box(raw, lockMaterial, .132, .04, 0, .064, .14, .063);
  box(raw, dark, 0, -.13, .032, .065, .108, .029);
  bake(raw, parent);
}

function mark(parent, team, radius, core) {
  groundRing(parent, team.muted, 0, .022, 0, radius + .83, .037, 48);
  groundRing(parent, pale, 0, .036, 0, radius + 1.14, .032, 8).rotation.z = Math.PI / 8;
  for (let n = 0; n < 8; n++) {
    const a = n * Math.PI / 4;
    const ar = radius + 1.05;
    const marker = group(parent, Math.cos(a) * ar, .038, Math.sin(a) * ar);
    marker.rotation.y = -a;
    box(marker, n % 2 ? team.muted : team.lit, 0, 0, 0, n % 2 ? .45 : .70, .03, .079);
    if (core) box(marker, team.muted, .28, 0, -.19, .31, .03, .068);
  }
}

function sockets(parent, team) {
  for (let n = 0; n < 4; n++) {
    const leg = group(parent);
    leg.rotation.y = n * Math.PI / 2 + Math.PI / 4;
    box(leg, graphite, 0, .42, 1.68, .76, .81, .89, true);
    box(leg, pale, 0, .61, 1.74, .51, .31, .69, true);
    box(leg, team.mid, 0, .64, 2.09, .46, .103, .082);
    box(leg, team.lit, 0, .53, 2.12, .30, .059, .043);
    box(leg, iron, 0, .13, 2.19, .59, .21, .47, true);
  }
}

function nodeAsset(parent, superstructure, spin, team, tier) {
  cyl(parent, dark, 0, .17, 0, 1.84, 2.03, .34, 8);
  cyl(parent, graphite, 0, .38, 0, 1.59, 1.90, .33, 8);
  cyl(parent, iron, 0, .59, 0, 1.18, 1.64, .24, 8);
  sockets(parent, team);
  const y = (tier === 'inner' ? .48 : tier === 'middle' ? .22 : 0);
  cyl(superstructure, dark, 0, 1.6 + y / 2, 0, .94, 1.27, 2.06 + y);
  cyl(superstructure, graphite, 0, 2.69 + y, 0, 1.03, .91, .40, 8);
  cyl(superstructure, pale, 0, 2.94 + y, 0, 1.11, 1.03, .19, 8);
  cyl(superstructure, dark, 0, 3.07 + y, 0, 1.19, 1.11, .13, 8);
  cyl(superstructure, team.mid, 0, 3.13 + y, 0, 1.10, 1.12, .076, 8);
  for (let n = 0; n < 4; n++) {
    const limb = group(superstructure);
    limb.rotation.y = n * TAU / 4;
    const stilt = box(limb, graphite, 0, 1.56 + y / 2, 1.01, .70, 1.80 + y, .43, true);
    stilt.rotation.x = .12;
    const stripe = box(limb, team.lit, 0, 1.69 + y / 2, 1.248, .097, 1.46 + y, .043, true);
    stripe.rotation.x = .12;
    for (let band = 0; band < (tier === 'inner' ? 3 : tier === 'middle' ? 2 : 1); band++) {
      box(limb, iron, 0, 1.06 + band * .21, 1.284 - band * .025, .30, .067, .052, true);
    }
  }

  spin.position.y = 3.22 + y;
  const raw = new THREE.Group();
  cyl(raw, iron, 0, .16, 0, 1.08, 1.25, .34, 8);
  cyl(raw, graphite, 0, .36, 0, .90, 1.12, .19, 8);
  cyl(raw, dark, 0, .76, -.04, .60, 1.05, .68, 6);
  box(raw, pale, 0, .70, .77, .64, .63, .75, true);
  box(raw, blackLens, 0, .68, 1.186, .53, .35, .24, true);
  box(raw, team.bright, 0, .68, 1.324, .31, .12, .071, true);
  for (const side of [-1, 1]) {
    box(raw, graphite, side * .88, .57, .14, .41, .48, 1.16, true);
    box(raw, team.lit, side * .88, .58, .746, .20, .086, .07);
    box(raw, dark, side * .64, .8, .55, .34, .31, .97, true);
    box(raw, iron, side * .64, .8, 1.24, .23, .197, .84, true);
    box(raw, team.lit, side * .64, .8, 1.68, .13, .089, .054);
  }
  const topTier = tier === 'inner' ? 3 : tier === 'middle' ? 2 : 1;
  for (let n = 0; n < topTier + 1; n++) {
    const vent = box(raw, iron, (n - topTier / 2) * .29, 1.16, -.29, .16, .09, .59, true);
    vent.rotation.x = -.18;
  }
  bake(raw, spin);
  flare(spin, team.color, 0, .69, 1.36, 1.7, .58);
  return flare(spin, 0xffd4a9, 0, .80, 1.75, 2.7, .0);
}

function coreAsset(parent, superstructure, spin, team) {
  cyl(parent, dark, 0, .19, 0, 3.70, 3.99, .40);
  cyl(parent, graphite, 0, .44, 0, 3.18, 3.64, .36);
  cyl(parent, iron, 0, .68, 0, 2.92, 3.12, .18);
  cyl(parent, dark, 0, .80, 0, 2.33, 2.91, .14);
  groundRing(parent, team.mid, 0, .84, 0, 2.93, .077, 8);
  cyl(superstructure, graphite, 0, 1.12, 0, 1.68, 2.35, .70, 8);
  cyl(superstructure, pale, 0, 1.52, 0, 1.08, 1.74, .22, 8);
  cyl(superstructure, dark, 0, 1.64, 0, 1.40, 1.56, .15, 8);
  groundRing(superstructure, team.lit, 0, 1.73, 0, 1.27, .064, 36);
  for (let n = 0; n < 4; n++) {
    const pylon = group(superstructure);
    pylon.rotation.y = n * Math.PI / 2 + Math.PI / 4;
    box(pylon, graphite, 0, .64, 3.09, 1.33, 1.08, 1.13, true);
    box(pylon, iron, 0, .89, 3.45, 1.08, .28, .59, true);
    box(pylon, team.lit, 0, .89, 3.76, .68, .075, .042);
    bar(pylon, graphite, [0, .69, 3.16], [0, 3.63, 2.33], .77, .92, true);
    bar(pylon, pale, [0,.97, 3.40],[0,3.52,2.70], .36, .40, true);
    bar(pylon, team.lit, [0, 1.23, 3.55], [0, 3.43, 2.93], .12, .041, true);
    bar(pylon, iron, [0, 3.17, 2.47], [0, 4.94, 1.61], 1.08, .69, true);
    bar(pylon, dark, [0, 3.18, 2.72], [0, 4.79, 2.02], .93, .40, true);
    bar(pylon, team.mid, [0, 3.42, 2.86], [0, 4.79, 2.27], .125, .06, true);
    box(pylon, graphite, 0, 5.19, 1.66, .76, 1.01, .72, true).rotation.x = -.33;
    box(pylon, team.bright, 0, 5.36, 1.98, .42, .16, .078).rotation.x = -.31;
    for (const side of [-1,1]) box(pylon, black, side * .35, 2.94, 2.67, .06, .073, .29);
  }
  spin.position.y = 3.62;
  const crystal = new THREE.OctahedronGeometry(1.12, 0);
  const crystalOuter = mesh(spin, crystal, flat(team.color, { transparent: true, opacity: .63, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  crystalOuter.scale.set(1.08, 1.76, 1.08);
  crystalOuter.rotation.y = Math.PI / 4;
  const crystalInner = mesh(spin, crystal, team.bright);
  crystalInner.scale.set(.51, 1.24, .51);
  const coil = torus(spin, team.lit, 0, -.26, 0, 1.50, .052, 42);
  coil.rotation.x = Math.PI / 3;
  const coil2 = torus(spin, team.mid, 0, .24, 0, 1.69, .044, 46);
  coil2.rotation.y = Math.PI * .28;
  coil2.rotation.x = Math.PI * .22;
  flare(spin, team.color, 0, 0, 0, 8.0, .68);
  flare(spin, team.color, 0, 0, 0, 3.0, .87);
}

function deadState(parent, core) {
  const raw = new THREE.Group();
  const rand = seeded(core ? 761 : 773);
  const r = core ? 1.56 : 1;
  const stump = cyl(raw, ruined, 0, .81 * r, 0, .64 * r, 1.19 * r, .96 * r, 7);
  stump.rotation.z = -.23;
  const rings = cyl(raw, rust, -.13, 1.35 * r, 0, .56 * r, .76 * r, .24 * r, 8);
  rings.rotation.set(-.17, .35, -.36);
  cyl(raw, dark, -.17, 1.38 * r, .02, .50 * r, .50 * r, .27 * r, 8).rotation.z = -.36;
  for (let n = 0; n < 15; n++) {
    const a = rand() * TAU;
    const spread = (1.25 + rand() * 1.8) * r;
    const piece = box(raw, n % 3 ? ruined : rust, Math.cos(a) * spread, .14 + rand() * .30, Math.sin(a) * spread, .22 + rand() * .62 * r, .16 + rand() * .24, .34 + rand() * .70 * r, true);
    piece.rotation.set(rand() * .54, a, rand() * .52);
  }
  for (const [dx,dz] of [[-.86,.08],[.82,-.13],[.53,.70],[-.03,-.95]]) {
    bar(raw, ruined, [dx * r, .30, dz * r], [dx * r * 1.25, r * (1.11 + rand() * .67), dz * r * 1.22], .24 * r, .13, true);
  }
  bake(raw, parent);
}

export function makeStructure(root, unit) {
  const team = materialsets[unit.side];
  const core = unit.kind === 'core';
  const base = new THREE.Group();
  const whole = new THREE.Group();
  const intact = group(root);
  const spin = group(intact);
  let muzzle;
  if (core) coreAsset(base, whole, spin, team);
  else muzzle = nodeAsset(base, whole, spin, team, unit.variant);
  let prevAttack = false;
  let shotTime = 0;
  mark(base, team, core ? 4 : 2.04, core);
  bake(base, root);
  bake(whole, intact);
  decal(root, shadowMaterial(), 0, .025, 0, core ? 12 : 7.5, core ? 12 : 7.5);
  const baseGlow = decal(intact, team.glow, 0, .051, 0, core ? 14 : 8, core ? 14 : 8);
  const damage = group(intact);
  const sparks = [];
  for (let n = 0; n < 4; n++) {
    const spark = flare(damage, n % 2 ? 0xf8a174 : fogTone, 0, 0, 0, 1, .4);
    sparks.push(spark);
  }
  const destroyed = group(root);
  deadState(destroyed, core);
  const ashes = [flare(destroyed, 0xff8851, 0, .46, 0, 2.4, .6), flare(destroyed, 0xffa757, -.52, .59, -.14, 1.6, .52)];
  const shieldRadius = core ? 4.51 : 2.49;
  const shieldMat = flat(team.color, { transparent: true, opacity: .38, depthWrite: false, blending: THREE.AdditiveBlending });
  const protection = group(root);
  groundRing(protection, shieldMat, 0, .16, 0, shieldRadius, .055, 8).rotation.z = Math.PI / 8;
  groundRing(protection, shieldMat, 0, .23, 0, shieldRadius, .027, 8).rotation.z = Math.PI / 8;
  for (let j = 0; j < 8; j++) {
    const a = (j + .5) * TAU / 8;
    const x = Math.cos(a) * shieldRadius;
    const z = Math.sin(a) * shieldRadius;
    box(protection, shieldMat, x, .32, z, .044, .25, .044);
  }
  const labelY = core ? 6.84 : unit.variant === 'inner' ? 5.34 : unit.variant === 'middle' ? 5.07 : 4.88;
  return {
    labelY,
    update(u, dt, t) {
      intact.visible = u.alive;
      destroyed.visible = !u.alive;
      protection.visible = u.alive && !u.vulnerable;
      shieldMat.opacity = .28 + .12 * Math.sin(t * 2.6);
      if (!u.alive) {
        ashes[0].material.opacity = .53 + .22 * Math.sin(t * 8.6);
        ashes[1].material.opacity = .44 + .18 * Math.sin(t * 4 + 1.1);
        return;
      }
      const hp = Math.max(0, u.hp / u.maxHp);
      damage.visible = hp < .6;
      if (damage.visible) {
        for (const [n, spark] of sparks.entries()) {
          const phase = (t * (1.3 + n * .08) + n * .31) % 1;
          spark.position.set(Math.cos(n * 4.3 + phase * 1.7) * (1 + .41 * phase), (core ? 3.6 : 2.9) + phase * 1.94, Math.sin(n * 4.3) * (.48 + .51 * phase));
          spark.scale.setScalar((.23 + .61 * phase) * (core ? 2.2 : 1.55));
          spark.material.opacity = Math.max(0, Math.sin(phase * Math.PI) * (.87 - hp));
        }
      }
      baseGlow.scale.x = (core ? 14 : 8) * (.91 + .09 * Math.sin(t * 2.1));
      if (core) {
        spin.rotation.y = t * (.42 + .63 * (1 - hp));
        spin.position.y = 3.59 + .19 * Math.sin(t * 2.4);
      } else {
        const angle = Math.PI / 2 - u.dir;
        const delta = Math.atan2(Math.sin(angle - spin.rotation.y), Math.cos(angle - spin.rotation.y));
        const firing = u.animation === 'attack';
        if (firing && !prevAttack) shotTime = .12;
        else shotTime = Math.max(0, shotTime - dt);
        prevAttack = firing;
        spin.rotation.y += delta * Math.min(1, dt * (firing ? 15 : 9));
        spin.position.z = -shotTime * 1.04;
        muzzle.material.opacity = shotTime * 6.9;
      }
    },
  };
}

function droneBlade(parent, team) {
  polygon(parent, graphite, [[-.24,1.05],[-.97,.40],[-.88,-.72],[-.65,-.44],[0,-.81],[.65,-.44],[.88,-.72],[.97,.4],[.24,1.05]], .24, 0, 0, 0);
  polygon(parent, iron, [[-.18,.82],[-.53,.31],[-.62,-.43],[.62,-.43],[.53,.31],[.18,.82]], .115, 0, .24, 0);
  box(parent, blackLens, 0, .30, .48, .30, .21, .44, true).rotation.x = -.17;
  box(parent, team.bright, 0, .31, .731, .22, .074, .064);
  for (const side of [-1, 1]) {
    bar(parent, team.lit, [side * .91,.087,.37],[side * .79,.123,-.53], .053);
    bar(parent, dark, [side * .48,.142,-.17],[side * .69,.33,.44], .19, .35, true);
    box(parent, team.mid, side * .67, .13, -.52, .26, .13, .33, true);
    box(parent, team.lit, side * .67, .117, -.71, .16, .062, .039);
    box(parent, team.bright, side * .63, .327, -.07, .12, .033, .36).rotation.y = side * .19;
  }
  for (let n = 0; n < 3; n++) box(parent, dark, 0, .366, -.29 + n * .12, .38, .049, .054);
  box(parent, team.lit, 0, .381, .234, .17, .044, .28, true);
}

function droneGunner(parent, team) {
  box(parent, dark, 0, .27, -.08, 1.22, .44, 1.63, true);
  box(parent, graphite, 0, .52, -.09, 1.24, .34, 1.23, true);
  box(parent, team.mid, 0, .64, -.27, .95, .25, .69, true);
  for (const side of [-1, 1]) {
    box(parent, iron, side * .68, .19, -.11, .43, .37, 1.76, true);
    box(parent, dark, side * .71, .14, -.08, .43, .24, 1.79, true);
    for (let n = 0; n < 4; n++) box(parent, graphite, side * .9, .17, (n - 1.5) * .39, .066, .16, .18, true);
    box(parent, team.lit, side * .65, .39, .72, .23, .087, .092, true);
    box(parent, team.mid, side * .47, .57, .43, .20, .14, .31, true);
  }
  cyl(parent, graphite, 0, .76, -.09, .45, .51, .21, 8);
  box(parent, dark, 0, .91, -.07, .74, .25, .63, true);
  box(parent, iron, 0, .89, .56, .25, .25, .98, true);
  box(parent, team.lit, 0, .9, 1.11, .16, .11, .065);
  box(parent, team.bright, 0, 1.015, .041, .42, .065, .083);
  box(parent, pale, .23, .86, -.43, .045, .35, .07);
}

function droneSiege(parent, team) {
  cyl(parent, dark, 0, .56, -.06, 1.01, 1.16, .53, 6);
  cyl(parent, graphite, 0, .85, -.11, .81, 1.08, .32, 6);
  box(parent, iron, 0, 1.04, -.10, 1.34, .47, 1.38, true);
  box(parent, blackLens, 0, 1.29, -.31, .57, .17, .69, true);
  box(parent, team.lit, 0, 1.31, .12, .40, .13, .21, true);
  for (const side of [-1, 1]) {
    box(parent, pale, side * .86, .76, -.22, .48, .40, 1.24, true);
    box(parent, team.mid, side * .89, .91, -.19, .39, .19, 1.18, true);
    box(parent, team.lit, side * .89, .90, .47, .25, .12, .043);
    for (const z of [-.68,.63]) {
      bar(parent, graphite, [side * .56,.66,z * .63],[side * 1.21,.46,z], .33, .26, true);
      bar(parent, pale, [side * .76,.71,z * .78],[side * 1.34,.43,z], .17, .10, true);
      bar(parent, graphite, [side * 1.19,.49,z],[side * 1.41,.14,z + .11], .27, .18, true);
      box(parent, dark, side * 1.42, .10, z + .12, .34, .18, .44, true);
    }
  }
  box(parent, iron, 0, 1.32, .68, .53, .29, .99, true).rotation.x = -.2;
  box(parent, dark, 0, 1.40, 1.17, .69, .36, .39, true);
  box(parent, team.lit, 0, 1.40, 1.39, .47, .13, .052);
}

const droneTemplates = new Map();

export function makeDrone(root, u) {
  const team = materialsets[u.side];
  const type = u.variant;
  const isBlade = type === 'blade';
  const isSiege = type === 'siege';
  const yaw = group(root);
  const body = group(yaw);
  const key = `${u.side}:${type}`;
  if (!droneTemplates.has(key)) {
    const raw = new THREE.Group();
    if (isBlade) droneBlade(raw, team);
    else if (isSiege) droneSiege(raw, team);
    else droneGunner(raw, team);
    const template = new THREE.Group();
    bake(raw, template);
    droneTemplates.set(key, template);
  }
  const size = isBlade ? 1.08 : isSiege ? .93 : 1.06;
  body.scale.setScalar(size);
  body.add(droneTemplates.get(key).clone(true));
  decal(root, shadowMaterial(), 0, .017, .08, isBlade ? 2.04 : isSiege ? 3.6 : 2.94, 2.8);
  groundRing(root, team.muted, 0, .039, 0, isBlade ? .94 : isSiege ? 1.33 : 1.12, .025, u.side === 'player' ? 24 : 4).rotation.z = Math.PI / 4;
  if (isBlade) decal(root, team.glow, 0, .031, 0, 1.33, 2.15);
  return {
    labelY: isSiege ? 2.0 : 1.55,
    pickRadius: isSiege ? 1.25 : .90,
    update(u, dt, t) {
      root.visible = u.alive;
      if (!u.alive) return;
      const yawTarget = Math.PI / 2 - u.dir;
      const shortest = Math.atan2(Math.sin(yawTarget - yaw.rotation.y), Math.cos(yawTarget - yaw.rotation.y));
      yaw.rotation.y += shortest * Math.min(1, dt * 12);
      const isRoaming = u.animation === 'run';
      const phase = t * (isBlade ? 12 : 14) + u.x * .19;
      body.position.y = isBlade ? .68 + .093 * Math.sin(phase) : isRoaming ? .029 + .034 * Math.sin(phase) : .01;
      body.rotation.z = isBlade ? Math.sin(phase * .72) * .085 : isRoaming ? Math.sin(phase) * .029 : 0;
      body.rotation.x = u.animation === 'attack' ? (isBlade ? .20 + Math.sin(t * 25) * .16 : Math.sin(t * 25) * .054) : isBlade ? (isRoaming ? .055 : -.02) : 0;
    },
  };
}
