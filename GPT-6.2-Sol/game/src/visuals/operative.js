import * as THREE from 'three';
import { BLUE, RED, TAU, bake, bar, box, cyl, decal, ellipsoid, flat, glowMaterial, groundRing, group, mesh, shadowMaterial, standard, taperedBar } from './kit.js';

const graphite = standard(0x232a34, .24);
const black = standard(0x101823, .21);
const nearBlack = standard(0x090e17, .15);
const ridged = standard(0x344351, .28);
const leather = standard(0x38434a, .06);
const ceramic = standard(0x4f6673, .46);
const alloy = standard(0x88a2a9, .45, .44);
const chrome = standard(0xd4d8ce, .44, .41);
const etched = standard(0x253441, .58, .48);
const inner = standard(0x0c242e, .49, .61);
const cloth = standard(0x263946, .12, .88);
const coatEdge = standard(0x4a6b71, .28, .75);
const skin = standard(0xad7051, .03, .74);
const skinWarm = standard(0xbb7c57, .03, .68);
const skinShade = standard(0x925644, .02, .8);
const hair = standard(0x19171b, .08, .78);
const hairEdge = standard(0x34272a, .08, .75);
const lips = standard(0x6e3432, .02);
const white = standard(0xf4d8bc, .03);
const amber = flat(0xffbd7c);

const torsoGeometry = (() => {
  const levels = [
    [-.05,.305,.195], [.10,.322,.206], [.36,.273,.191], [.58,.356,.243], [.77,.423,.229], [.87,.346,.180], [.945,.17,.139],
  ];
  const points = [];
  const indices = [];
  const sides = 12;
  for (const [y, w, d] of levels) {
    for (let s = 0; s < sides; s++) {
      const a = s * TAU / sides;
      points.push(Math.cos(a) * w, y, Math.sin(a) * d);
    }
  }
  for (let row = 0; row < levels.length - 1; row++) {
    for (let s = 0; s < sides; s++) {
      const a = row * sides + s;
      const b = row * sides + (s + 1) % sides;
      indices.push(a,a + sides,b, b,a + sides,b + sides);
    }
  }
  for (let s = 1; s < sides - 1; s++) {
    const top = (levels.length - 1) * sides;
    indices.push(0,s,s + 1,top,top + s + 1,top + s);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
})();

function plate(parent, material, points, depth, x, y, z) {
  const shape = new THREE.Shape(points.map(([a,b]) => new THREE.Vector2(a,b)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, steps: 1, bevelThickness: .016, bevelSegments: 1, bevelSize: .016 });
  return mesh(parent, geo, material, x, y, z);
}

function bodyTorso(parent, stripped, tint) {
  mesh(parent, torsoGeometry, graphite);
  box(parent, leather, 0, .14, .11, .594, .132, .268, true);
  box(parent, ceramic, .087, .14, .261, .138, .091, .044, true);
  box(parent, black, .087, .142, .288, .068, .043, .016);
  box(parent, tint, .084, .143, .30, .035, .037, .009);
  plate(parent, cloth, [[-.37,.76],[-.23,.87],[.15,.85],[.30,.52],[.25,.36],[-.25,.33],[-.35,.53]], .035, 0, 0, .16);
  plate(parent, ridged, [[-.32,.70],[-.21,.795],[.155,.753],[.23,.59],[.082,.50],[-.21,.542]], .028, 0, 0, .213);
  bar(parent, ceramic, [-.30,.802,.255],[-.14,.829,.264], .048, .028, true);
  bar(parent, tint, [-.19,.82,.275],[.10,.779,.267], .023, .019);
  bar(parent, nearBlack, [.27,.81,.235],[-.231,.19,.24], .109, .063, true);
  bar(parent, leather, [.261,.792,.266],[-.234,.184,.265], .041, .021, true);
  for (let n = 0; n < 3; n++) {
    const buckle = box(parent, riser, -.043 + .055 * n, .397 + .068 * n, .274, .102, .039, .043, true);
    buckle.rotation.z = -.66;
  }
  box(parent, nearBlack, -.22, .222, -.143, .247, .184, .111, true);
  box(parent, riser, -.228, .22, -.207, .184, .058, .025, true);
  box(parent, leather, .241, .22, .127, .19, .229, .139, true);
  box(parent, tint, .271, .233, .199, .071, .027, .018);
  cyl(parent, black, 0, .956, -.04, .198, .231, .15, 10);
  cyl(parent, ceramic, 0, 1.003, -.04, .178, .198, .062, 10);
  cyl(parent, skinShade, 0, 1.045, .014, .113, .126, .21, 12);
  const pauldron = plate(parent, ceramic, [[-.035,.04],[.13,.075],[.218,-.02],[.163,-.173],[-.055,-.167],[-.11,-.088]], .10, .365, .831, .005);
  pauldron.rotation.y = -.31;
  bar(parent, tint, [.44,.875,.115],[.54,.823,.147], .028, .025);
  box(parent, ridged, -.382, .789, -.007, .129, .235, .276, true).rotation.z = -.37;
  if (stripped) {
    box(parent, black, 0, .638, -.256, .69, .38, .193, true);
    for (const s of [-1,0,1]) {
      bar(parent, nearBlack, [s * .20,.45,-.225],[s * .28,.99 + (s === 0 ? .11 : 0),-.44], .12, .19, true);
      bar(parent, ceramic, [s * .24,.69,-.352],[s * .283,1.06 + (s === 0 ? .11 : 0),-.49], .10, .095, true);
      bar(parent, tint, [s * .25,.78,-.421],[s * .281,.995 + (s === 0 ? .11 : 0),-.535], .029, .023, true);
    }
  } else {
    box(parent, ceramic, 0, .693, -.213, .51, .177, .10, true);
    bar(parent, tin, [-.139,.728,-.273],[.139,.727,-.273], .044, .036, true);
    bar(parent, tint, [-.107,.722,-.29],[.107,.723,-.29], .023, .029);
  }
}
const riser = standard(0x3c484b, .58);
const tin = standard(0x758a87, .43);

function createHead(parent, tint) {
  const skull = ellipsoid(parent, skin, 0, .165, .012, .196, .247, .192);
  skull.rotation.x = -.085;
  ellipsoid(parent, skinWarm, 0, .112, .103, .177, .179, .128);
  ellipsoid(parent, skin, 0, -.013, .118, .128, .086, .105);
  ellipsoid(parent, skinShade, 0, -.041, .103, .098, .050, .091);
  for (const s of [-1,1]) {
    ellipsoid(parent, skinShade, s * .199, .128, -.004, .038, .074, .037);
    ellipsoid(parent, skinWarm, s * .215, .132, .014, .019, .048, .024);
    ellipsoid(parent, skin, s * .113, .128, .177, .065, .054, .045);
    const brow = bar(parent, hairEdge, [s * .045,.193,.209],[s * .137,.198,.177], .028, .027, true);
    brow.scale.y *= 1.10;
    ellipsoid(parent, skinShade, s * .084, .161, .193, .057, .027, .026);
    ellipsoid(parent, white, s * .083, .159, .208, .047, .014, .013);
    ellipsoid(parent, hair, s * .083, .159, .218, .014, .016, .005);
  }
  ellipsoid(parent, skinWarm, 0, .120, .219, .035, .051, .033);
  ellipsoid(parent, skinWarm, 0, .097, .241, .033, .024, .020);
  bar(parent, lips, [-.054,.040,.212],[.052,.042,.212], .014, .018, true);
  ellipsoid(parent, skinWarm, -.001, .022, .213, .039, .011, .009);
  bar(parent, skinShade, [.132,.192,.199],[.145,.100,.197], .013, .009, true);
  ellipsoid(parent, hair, -.013, .25, -.056, .195, .178, .169);
  ellipsoid(parent, hair, -.017, .292, .016, .193, .127, .19).rotation.z = -.25;
  ellipsoid(parent, hair, -.042, .315, .09, .168, .108, .128).rotation.z = -.30;
  ellipsoid(parent, hair, -.096, .287, .147, .109, .074, .057).rotation.z = -.32;
  ellipsoid(parent, hairEdge, .125, .215, -.031, .085, .117, .122).rotation.z = -.13;
  for (let n = 0; n < 4; n++) {
    bar(parent, n % 2 ? hairEdge : hair, [-.124 + n * .037,.326 + n * .009,.172 - n * .020],[.001 + n * .034,.393 - n * .015,.034 - n * .021], .022, .014, true);
  }
  box(parent, etched, .209, .092, -.05, .043, .123, .116, true);
  bar(parent, tint, [.233,.135,-.06],[.236,.085,-.021], .022, .017, true);
  box(parent, tin, .221, .047, -.004, .022, .035, .039, true);
}

function armRig(parent, side, tint) {
  const isCyber = side > 0;
  const shoulder = group(parent, side * .431, .736, .008);
  const elbow = group(shoulder, 0, -.574, 0);
  const upper = new THREE.Group();
  const lower = new THREE.Group();
  if (isCyber) {
    ellipsoid(upper, etched, 0, -.054, 0, .169, .209, .171);
    ellipsoid(upper, alloy, .022, -.114, .006, .148, .203, .150);
    taperedBar(upper, etched, [0,-.155,0],[0,-.498,0], .076, .102);
    taperedBar(upper, chrome, [.066,-.153,.052],[.078,-.469,.045], .042, .072, 6);
    taperedBar(upper, alloy, [-.051,-.173,-.060],[-.038,-.528,-.046], .054, .072, 6);
    bar(upper, tint, [.134,-.145,.018],[.144,-.417,.015], .033, .024, true);
    const piv = cyl(upper, etched, .015, -.557, .01, .087, .095, .142, 10);
    piv.rotation.z = Math.PI / 2;
    const cap = cyl(upper, chrome, .09, -.558, .009, .067, .067, .046, 10);
    cap.rotation.z = Math.PI / 2;
    ellipsoid(lower, inner, 0, -.13, 0, .105, .169, .111);
    box(lower, alloy, .018, -.197, .043, .198, .298, .211, true);
    box(lower, chrome, .100, -.179, .047, .062, .243, .168, true);
    box(lower, etched, .122, -.154, .053, .023, .154, .103, true);
    bar(lower, tint, [.141,-.041,.063],[.138,-.225,.067], .034, .035);
    for (const s of [-1,1]) {
      bar(lower, chrome, [s * .064,-.26,-.065],[s * .043,-.433,-.043], .044, .038);
    }
    box(lower, ceramic, 0, -.44, .028, .12, .13, .12, true);
    box(lower, alloy, .02, -.507, .04, .11, .162, .15, true);
    for (let n = 0; n < 3; n++) {
      bar(lower, chrome, [.066,-.54,.019 + n * .040],[.07,-.606,.024 + n * .033], .028, .032, true);
    }
  } else {
    box(upper, graphite, 0, .027, 0, .299, .207, .314, true);
    ellipsoid(upper, skinShade, -.015, -.16, .006, .141, .208, .139);
    ellipsoid(upper, skinWarm, -.009, -.30, .022, .126, .245, .128).rotation.x = .09;
    taperedBar(upper, skin, [0,-.285,-.025],[0,-.573,0], .086, .105, 12);
    bar(upper, skinShade, [-.113,-.235,.012],[-.11,-.42,.033], .021, .029, true);
    ellipsoid(lower, skin, 0, -.122, .013, .108, .190, .109);
    taperedBar(lower, skinWarm, [0,-.097,.023],[0,-.444,.014], .067, .098, 12);
    taperedBar(lower, leather, [0,-.392,.014],[0,-.435,.014], .082, .078, 12);
    ellipsoid(lower, skin, 0, -.466, .039, .077, .116, .073);
    ellipsoid(lower, skinWarm, .008, -.507, .077, .065, .079, .060);
    bar(lower, skinShade, [-.055,-.484,.055],[-.06,-.545,.082], .032, .028, true);
    const weapon = group(lower, 0, -.52, .081);
    // In a firing pose the rail is perpendicular to the forearm.
    box(weapon, nearBlack, 0, -.053, .111, .103, .105, .345, true);
    box(weapon, ceramic, 0, -.066, .158, .107, .049, .303, true);
    box(weapon, etched, 0, -.032, .295, .106, .093, .107, true);
    box(weapon, tint, 0, -.028, .351, .064, .039, .025);
    box(weapon, amber, 0, -.101, .217, .046, .022, .054);
  }
  bake(upper, shoulder);
  bake(lower, elbow);
  return { shoulder, elbow };
}

function legRig(parent, side, tint) {
  const upper = group(parent, side * .177, 0, 0);
  const shin = group(upper, 0, -.718, 0);
  const foot = group(shin, 0, -.670, 0);
  const thighAsset = new THREE.Group();
  const shinAsset = new THREE.Group();
  const bootAsset = new THREE.Group();
  taperedBar(thighAsset, black, [0,.02,0],[0,-.689,-.009], .105, .161, 10);
  ellipsoid(thighAsset, cloth, .014 * side, -.253, .023, .146, .275, .146);
  const sideplate = box(thighAsset, leather, .112 * side, -.293, -.006, .106, .381, .225, true);
  sideplate.rotation.z = side * .13;
  bar(thighAsset, coatEdge, [.144 * side,-.155,.034],[.129 * side,-.432,.025], .028, .02, true);
  box(thighAsset, leather, 0, -.609, .024, .224, .195, .178, true);
  taperedBar(shinAsset, black, [0,0,0],[0,-.662,0], .077, .115, 10);
  const kneepad = box(shinAsset, ceramic, 0, .013, .104, .216, .173, .133, true);
  kneepad.rotation.x = -.17;
  box(shinAsset, etched, 0, -.115, .112, .162, .111, .078, true);
  bar(shinAsset, tint, [-.040,-.133,.153],[.055,-.133,.153], .023, .018);
  bar(shinAsset, leather, [0,-.128,.088],[0,-.529,.06], .166, .085, true);
  const boot = box(bootAsset, black, 0, -.043, .101, .192, .160, .400, true);
  boot.rotation.x = -.04;
  box(bootAsset, nearBlack, 0, -.103, .123, .212, .043, .415, true);
  box(bootAsset, ridged, 0, -.027, .247, .164, .093, .126, true);
  bar(bootAsset, etched, [-.08,-.070,.093],[.083,-.070,.093], .024, .021);
  bake(thighAsset, upper);
  bake(shinAsset, shin);
  bake(bootAsset, foot);
  return { upper, shin, foot };
}

function coat(parent, side, tint) {
  const hinge = group(parent, side * .196, .317, -.091);
  const raw = new THREE.Group();
  const p = side;
  plate(raw, cloth, [[-.11,-.005],[.102,.02],[p * .148,-.42],[p * .204,-.936],[-.085,-.991],[-.114,-.59]], .027, 0, 0, 0);
  bar(raw, coatEdge, [p * .103,.01,-.016],[p * .192,-.92,-.018], .036, .035, true);
  bar(raw, tint, [p * .134,-.20,-.016],[p * .149,-.38,-.016], .022, .031);
  bar(raw, nearBlack, [p * .166,-.63,-.008],[p * .173,-.84,-.008], .036, .045);
  bake(raw, hinge);
  return hinge;
}

function solveLeg(leg, hipHeight, ankleY, z, stride, pitch) {
  const dy = ankleY - hipHeight;
  const a = .718;
  const b = .670;
  const d = Math.min(a + b - .003, Math.hypot(dy, z));
  const offset = Math.acos(THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const knee = Math.PI - Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  leg.upper.rotation.x = Math.atan2(-z, -dy) - offset;
  leg.upper.rotation.z = stride;
  leg.shin.rotation.x = knee;
  leg.foot.rotation.x = pitch - leg.upper.rotation.x - knee;
  leg.foot.rotation.z = -stride;
}

const approach = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

export function makeOperative(root, unit, options = {}) {
  const color = unit.side === 'player' ? BLUE : RED;
  const tint = flat(unit.side === 'player' ? 0x9affed : 0xff9383);
  const muted = flat(unit.side === 'player' ? 0x367f7d : 0x914b47);
  const yaw = group(root);
  yaw.scale.setScalar(1.16);
  const hips = group(yaw, 0, 1.455);
  const torso = group(hips);
  const head = group(torso, 0, 1.113, .005);
  const bodyAsset = new THREE.Group();
  const headAsset = new THREE.Group();
  const hostile = unit.side === 'bot';
  bodyTorso(bodyAsset, hostile, tint);
  createHead(headAsset, tint);
  bake(bodyAsset, torso);
  bake(headAsset, head);
  const organic = armRig(torso, -1, tint);
  const cyber = armRig(torso, 1, tint);
  const legs = [legRig(hips, -1, tint), legRig(hips, 1, tint)];
  const coats = hostile ? [] : [coat(torso, -1, tint), coat(torso, 1, tint)];
  const marker = group(root);
  if (!options.clean) {
    decal(marker, shadowMaterial(), 0, .018, .05, 3.7, 3.2);
    decal(marker, glowMaterial(color, .42), 0, .039, 0, 3.9, 3.9);
    const band = groundRing(marker, muted, 0, .048, 0, 1.28, .053, hostile ? 4 : 48);
    band.rotation.z = Math.PI / 4;
    if (!hostile) {
      groundRing(marker, tint, 0, .059, 0, 1.29, .042, 26, Math.PI * .40).rotation.z = -.68;
      groundRing(marker, tint, 0, .059, 0, 1.29, .042, 26, Math.PI * .40).rotation.z = 2.47;
    } else {
      for (const side of [-1,1]) {
        const a = groundRing(marker, tint, 0, .062, 0, 1.34, .05, 4, Math.PI / 2);
        a.rotation.z = side * Math.PI / 2 - Math.PI / 4;
      }
    }
  }
  let phase = 0;
  let movement = 0;
  let bodyAngle = Math.PI / 2 - unit.dir;
  let previous = unit.animation;
  let stateTime = 0;
  let death = 0;
  let alpha = 0;
  let facing = bodyAngle;
  yaw.rotation.y = bodyAngle;
  return {
    labelY: 3.81,
    update(u, dt, t) {
      const action = u.animation;
      if (action !== previous) {
        stateTime = 0;
        previous = action;
      } else {
        stateTime += dt;
      }
      alpha = Math.min(1, dt * 13);
      movement = approach(movement, action === 'run' ? 1 : 0, alpha);
      phase += dt * movement * 10.9;
      facing = Math.PI / 2 - u.dir;
      const shortest = Math.atan2(Math.sin(facing - bodyAngle), Math.cos(facing - bodyAngle));
      bodyAngle += shortest * Math.min(1, dt * (action === 'dash' ? 19 : 13));
      yaw.rotation.y = bodyAngle;
      const fire = action === 'attack' ? Math.max(.60, 1 - stateTime * 1.55) : 0;
      const cast = action === 'cast' ? ( .53 + .47 * Math.sin(Math.min(1, stateTime * 3.2) * Math.PI)) : 0;
      const dash = action === 'dash' ? 1 : 0;
      const hit = action === 'hit' ? Math.max(0, 1 - stateTime * 4.1) : 0;
      const uplink = action === 'uplink' || u.casting ? 1 : 0;
      const respawn = action === 'respawn' ? Math.max(0, 1 - stateTime * 1.6) : 0;
      death = approach(death, u.alive ? 0 : 1, Math.min(1, dt * (u.alive ? 14 : 3.7)));
      yaw.rotation.z = death * -1.41;
      yaw.position.y = death * .53;
      yaw.visible = u.alive || (u.respawn > .2 && death < .9999);
      marker.visible = u.alive;
      const swing = Math.sin(phase) * movement;
      const turn = clamp(shortest * .16, -.22, .22);
      const hipHeight = 1.454 + (.054 * Math.cos(2 * phase) - .104) * movement - dash * .25 - uplink * .073 - respawn * .38;
      hips.position.y = hipHeight;
      hips.rotation.y = swing * .105;
      torso.rotation.x = approach(torso.rotation.x, .165 * movement + .62 * dash - .245 * hit + .10 * uplink + .25 * respawn, alpha);
      torso.rotation.z = approach(torso.rotation.z, turn - .065 * swing + .114 * hit, alpha);
      torso.rotation.y = approach(torso.rotation.y, -.21 * swing + .12 * fire - .21 * cast, alpha);
      head.rotation.y = approach(head.rotation.y, -.70 * turn + .13 * uplink, alpha);
      head.rotation.x = approach(head.rotation.x, -.11 * movement + .14 * uplink - .12 * hit, alpha);

      for (const [index, leg] of legs.entries()) {
        const p = phase + index * Math.PI;
        const z = .59 * Math.cos(p) * movement + (index ? -.063 : .043);
        const lifted = Math.max(0, Math.sin(p));
        const ankle = .128 + .285 * lifted * movement + dash * .19 * index;
        solveLeg(leg, hipHeight, ankle, z + dash * (index ? -.62 : .29), (index ? .017 : -.017) * (1 - movement), .14 * lifted * movement);
      }
      const breath = Math.sin(t * 2.4) * .023;
      organic.shoulder.rotation.z = approach(organic.shoulder.rotation.z, -.14 - .27 * dash - .13 * hit + .30 * fire, alpha);
      organic.shoulder.rotation.x = approach(organic.shoulder.rotation.x, .25 + .58 * swing + .62 * dash - 1.05 * fire + .09 * breath, alpha);
      organic.elbow.rotation.x = approach(organic.elbow.rotation.x, -.34 - .56 * fire - .08 * movement + .12 * dash - .18 * hit, alpha);
      cyber.shoulder.rotation.z = approach(cyber.shoulder.rotation.z, .18 + .21 * dash + .28 * cast + .40 * uplink, alpha);
      cyber.shoulder.rotation.x = approach(cyber.shoulder.rotation.x, .18 - .65 * swing + .46 * dash - 1.18 * cast - .66 * uplink + breath, alpha);
      cyber.elbow.rotation.x = approach(cyber.elbow.rotation.x, -.25 - .32 * movement - .72 * uplink - .16 * cast + .17 * dash, alpha);
      for (const [j,panel] of coats.entries()) {
        panel.rotation.x = approach(panel.rotation.x, .30 + .49 * movement + .59 * dash + .13 * Math.sin(phase + j * .8) * movement + .028 * Math.sin(t * 2 + j), alpha);
        panel.rotation.z = approach(panel.rotation.z, .033 * (j ? -1 : 1) + .092 * swing + .12 * turn, alpha);
      }
    },
  };
}
