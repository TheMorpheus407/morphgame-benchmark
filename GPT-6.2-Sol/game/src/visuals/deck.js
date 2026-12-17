import * as THREE from 'three';
import { BLUE, RED, bar, bake, box, canvasTexture, decal, flat, glowMaterial, groundRing, group, seeded, standard } from './kit.js';

const WIDTH = 234;
const DEPTH = 32;
const BRASS = 0xb78b44;

function deckTexture() {
  return canvasTexture(4096, 576, (ctx, w, h) => {
    const rand = seeded(12);
    const X = x => (x / WIDTH + .5) * w;
    const Y = y => (y / DEPTH + .5) * h;
    const rect = (x, y, width, depth, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(X(x), Y(y), width * w / WIDTH, depth * h / DEPTH);
    };
    function line(points, width, color) {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)));
      ctx.lineWidth = width * w / WIDTH;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    const floor = ctx.createLinearGradient(0, 0, 0, h);
    floor.addColorStop(0, '#08101c');
    floor.addColorStop(.12, '#141f2a');
    floor.addColorStop(.31, '#222d37');
    floor.addColorStop(.48, '#273440');
    floor.addColorStop(.73, '#222e3a');
    floor.addColorStop(.93, '#14202d');
    floor.addColorStop(1, '#09141e');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 270; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const radius = 16 + rand() * 66;
      const stain = ctx.createRadialGradient(x, y, 1, x, y, radius);
      stain.addColorStop(0, i % 3 ? 'rgba(134,169,174,.071)' : 'rgba(3,11,20,.23)');
      stain.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    for (let i = 0; i < 138000; i++) {
      ctx.fillStyle = rand() < .48 ? 'rgba(195,216,218,.031)' : 'rgba(0,0,0,.071)';
      ctx.fillRect(rand() * w, rand() * h, rand() * 3 + 1, rand() * 1.3 + 1);
    }
    for (let x = -116; x < 116; x += 8) {
      for (let z = -12; z < 12; z += 4) {
        const nx = x + (z % 8 ? -2 : 0);
        const channel = nx < 0 ? '53,133,150' : '183,84,72';
        rect(nx + .05, z + .07, 7.91, 3.85, `rgba(${channel},${rand() * .1})`);
        line([[nx, z + 3.95], [nx, z], [nx + 7.95, z]], .046, 'rgba(5,12,21,.82)');
        line([[nx + .095, z + 3.67], [nx + .095, z + .09], [nx + 2, z + .09]], .039, 'rgba(151,166,165,.22)');
        for (const [dx, dz] of [[.19,.18],[7.73,.18],[.19,3.78],[7.73,3.78]]) {
          rect(nx + dx - .04, z + dz - .04, .13, .13, '#19232d');
          rect(nx + dx, z + dz, .07, .038, '#52616a');
        }
      }
    }
    for (const side of [-1, 1]) {
      const color = side < 0 ? '#378e8d' : '#a45046';
      const pale = side < 0 ? '#629e99' : '#ab7565';
      for (let lane of [-1, 1]) {
        for (let x = 3; x < 112; x += 7.7) {
          let bx = x * side;
          line([[bx, lane * 8.95], [bx + side * 2, lane * 8.95], [bx + side * 3.1, lane * 10.1], [bx + side * 5.5, lane * 10.1]], .055, '#121b27');
          line([[bx, lane * 9.08], [bx + side * 2, lane * 9.08], [bx + side * 3.1, lane * 10.22], [bx + side * 5.5, lane * 10.22]], .033, color);
          for (let contact = 0; contact < 5; contact++) rect(bx + side * (2.5 + .21 * contact), lane * 10.67, .071, .21, color);
          for (const off of [0, .23, .46]) line([[bx + side * off, lane * 5.83], [bx + side * (.40 + off), lane * 6.21]], .059, pale);
        }
        for (let x = 4; x < 108; x += 4.3) {
          const nx = side * x;
          rect(nx, lane * 2.75, 1.04, .059, '#73736a');
          rect(nx, lane * 11.9, 2.75, .10, color);
          rect(nx + 2.9, lane * 11.9, .5, .10, pale);
        }
      }
      for (const [sx, name, number] of [[29,'VORRING','03'],[53,'MITTLERER RING','02'],[76,'INNENRING','01'],[101,side < 0 ? 'KALTNETZ' : 'ROTVOLT','00']]) {
        const x = sx * side;
        for (const lane of [-1, 1]) {
          line([[x - 7, lane * 4.1],[x - 4, lane * 7.2],[x + 4, lane * 7.2],[x + 7, lane * 4.1]], .10, color);
          line([[x - 6.85, lane * 4.1],[x - 3.94, lane * 6.98],[x + 3.94, lane * 6.98],[x + 6.85, lane * 4.1]], .03, pale);
        }
        ctx.font = 'bold 30px monospace';
        ctx.fillStyle = pale;
        ctx.fillText(number, X(x - 4.2), Y(8.55));
        ctx.font = 'bold 11px monospace';
        ctx.fillText(name, X(x - 1.4), Y(8.43));
        rect(x - 4.25, 8.72, 7.5, .045, pale);
      }
      rect(side < 0 ? -116.8 : 91, -13.1, 25.8, 26.2, side < 0 ? 'rgba(64,132,139,.08)' : 'rgba(186,89,74,.08)');
      for (let y = -11; y < 11; y += .71) line([[91.4 * side, y], [90.65 * side, y + .43]], .085, '#a88c53');
    }
    for (let x = -116; x < 116; x += .52) {
      for (const on of [-1,1]) line([[x, on * 13.67], [x + .31, on * 14.03]], .11, '#635442');
    }
    for (const edge of [-1, 1]) {
      line([[-116, edge * 13.31],[116, edge * 13.31]], .10, '#675745');
      line([[-116, edge * 12.55],[116, edge * 12.55]], .035, '#6c8591');
      if (edge < 0) continue;
      for (let x = -110; x <= 110; x += 18.6) {
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#718187';
        ctx.fillText('WARTUNGSSTRASSE', X(x), Y(11.55));
      }
    }
    for (let y = -10.4; y < 10.3; y += .61) {
      line([[-.74, y], [-.26, y + .45]], .14, '#9b7946');
      line([[.26, y], [.74, y + .45]], .14, '#9b7946');
    }
    rect(-.10, -12, .20, 24, '#141b21');
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#b5996a';
    ctx.textAlign = 'center';
    ctx.fillText('TRENNSTELLE', X(0), Y(12.63));
  });
}

export function makeDeck(scene) {
  const floorMaterial = flat(0xffffff, { map: deckTexture() });
  decal(scene, floorMaterial, 0, -.024, 0, WIDTH, DEPTH);
  const shell = standard(0x151e2b, .42);
  const panel = standard(0x333c4d, .48);
  const shade = flat(0x141e2b);
  const inset = standard(0x111b25, .64);
  const rail = standard(0x46535a, .56);
  const brass = standard(BRASS, .44);
  const mint = flat(0x91fff2);
  const red = flat(0xff8679);
  const amber = flat(0xf3c981);
  const faintBlue = flat(0x295160);
  const faintRed = flat(0x733f3a);
  const mintGlow = glowMaterial(BLUE, .48);
  const redGlow = glowMaterial(RED, .52);
  const amberGlow = glowMaterial(0xffb95c, .38);
  const rand = seeded(4152);
  const glow = group(scene);
  for (let section = -5; section <= 5; section++) {
    const center = section * 22;
    const raw = new THREE.Group();
    const length = section === 5 || section === -5 ? 18 : 22;
    const cx = center > 109 ? 108 : center < -109 ? -108 : center;
    const cool = section <= 0;
    const signal = cool ? mint : red;
    const faintSignal = cool ? faintBlue : faintRed;
    const lamp = cool ? mintGlow : redGlow;
    box(raw, shell, cx, -.96, 0, length, 1.8, 31.9);
    box(raw, inset, cx, -1.91, 0, length, .26, 31.35);
    for (const edge of [-1, 1]) {
      box(raw, rail, cx, -.125, edge * 15.63, length - .07, .19, .44);
      box(raw, panel, cx, -.45, edge * 15.74, length - .09, .19, .31);
      box(raw, faintSignal, cx, -.7, edge * 15.88, length - .55, .12, .10);
      box(raw, shade, cx, -.98, edge * 15.92, length - .35, .26, .13);
      box(raw, panel, cx, -1.66, edge * 15.94, length - .15, .13, .19);
      for (let j = 0; j < 4; j++) {
        const x = cx + (j - 1.5) * length / 4;
        box(raw, panel, x, -.96, edge * 16.05, .24, 1.77, .33, true);
        box(raw, brass, x, -.56, edge * 16.24, .13, .28, .055);
        box(raw, inset, x + length / 8, -1.02, edge * 16.06, length / 4 - .45, .63, .14, true);
        box(raw, signal, x + length / 8, -1.05, edge * 16.24, 1.3, .07, .07);
        box(raw, panel, x, .04, edge * 14.91, 2.86, .15, .79, true);
        box(raw, inset, x, .13, edge * 14.89, 2.45, .05, .54);
        box(raw, signal, x, .169, edge * 14.86, 1.84, .04, .10);
        decal(glow, lamp, x, .205, edge * 14.86, 4.15, 1.55);
        if (edge < 0) {
          box(raw, inset, x, .40, edge * 15.47, .48, 1.13, .48, true);
          box(raw, rail, x, .98, edge * 15.47, .47, .12, .41, true);
          box(raw, signal, x, .76, edge * 15.19, .19, .26, .04);
          bar(raw, panel, [x, .61, edge * 15.45], [x + 1.36, .08, edge * 15.4], .09);
        }
        for (let k = 0; k < 7; k++) box(raw, rail, x - 1.1 + k * .35, .024, edge * 12.97, .075, .026, .52);
      }
      if (edge < 0) {
        box(raw, rail, cx, .94, edge * 15.53, length - .21, .092, .13);
        box(raw, panel, cx, .53, edge * 15.45, length - .23, .05, .065);
      }
    }
    const strutX = cx + (section % 2) * 4;
    for (const edge of [-1, 1]) {
      bar(raw, shell, [strutX, -2, edge * 12], [strutX - 3, -8.9, edge * 4], 1.42, .85);
      bar(raw, rail, [strutX, -1.7, edge * 12], [strutX - 3, -8.6, edge * 4], .11, .12);
      for (let j = -3; j <= 3; j++) box(raw, panel, strutX + j * .53, -2.02, edge * 11.1, .12, .8, .83);
    }
    // Rear fixtures double as distinct silhouettes for each section.
    const plinthX = cx + 2 + rand() * 3;
    box(raw, inset, plinthX, .07, -14.18, 2.8, .16, 1.16, true);
    box(raw, shell, plinthX, .55, -14.2, 2.3, .94, .95, true);
    box(raw, panel, plinthX, 1.02, -14.2, 2.33, .30, .95, true);
    box(raw, amber, plinthX + .82, .73, -13.71, .33, .078, .035);
    for (let j = -3; j <= 3; j++) box(raw, shade, plinthX - .24 + .13 * j, .63, -13.68, .055, .44, .048);
    const postX = cx - 5.6;
    box(raw, panel, postX, .13, -15.04, .88, .26, .90, true);
    bar(raw, shell, [postX, .1, -15.06], [postX, 6.2, -15.06], .14);
    if (section % 2 !== 0) {
      bar(raw, rail, [postX, 5.4, -15.06], [postX, 6.32, -13.08], .10);
      box(raw, panel, postX, 6.29, -13, .36, .21, .92, true);
      box(raw, amber, postX, 6.17, -13, .19, .046, .65);
      decal(glow, amberGlow, postX, .035, -12.22, 9, 6.8);
    } else {
      box(raw, signal, postX, 5.41, -15.06, .059, 1.3, .17);
      box(raw, brass, postX, .78, -15.06, .21, .28, .24);
    }
    const block = group(scene, cx, 0, 0);
    raw.position.x = -cx;
    const wrap = new THREE.Group();
    wrap.add(raw);
    bake(wrap, block);
  }
  // Annular induction plates mark each home base.
  for (const side of [-1, 1]) {
    const raw = new THREE.Group();
    const signal = side < 0 ? faintBlue : faintRed;
    const lamp = side < 0 ? mintGlow : redGlow;
    const x = side * 102;
    groundRing(raw, signal, x, .011, 0, 9.7, .04, 8);
    groundRing(raw, rail, x, .012, 0, 8.77, .027, 64);
    groundRing(raw, signal, x, .013, 0, 7.6, .06, 64);
    for (let j = 0; j < 24; j++) {
      const a = j * Math.PI / 12;
      const tick = box(raw, j % 3 ? rail : brass, x + Math.cos(a) * 8.5, .02, Math.sin(a) * 8.5, j % 3 ? .34 : .65, .03, .086);
      tick.rotation.y = -a;
    }
    decal(glow, lamp, x, .021, 0, 23, 23);
    bake(raw, scene);
  }
  bake(glow, scene);
  scene.remove(glow);
  const carrier = new THREE.Group();
  for (const [index, x, title, serial] of [[0,-101,'KALTNETZ','01'],[1,-54,'HOCHLEITUNG','02'],[2,0,'TRENNSTELLE','00'],[3,54,'HOCHLEITUNG','02'],[4,101,'ROTVOLT','01']]) {
    const accent = index < 2 ? mint : index > 2 ? red : amber;
    const tint = index < 2 ? '#76c5c3' : index > 2 ? '#ff917e' : '#e4bd82';
    const p = group(carrier, x, 0, -14.74);
    for (const side of [-1,1]) {
      box(p, inset, side * 3.1, .13, 0, .84, .26, 1.09, true);
      bar(p, shell, [side * 3.10,.16,0],[side * 3.10,4.52,0], .21, .29);
      bar(p, rail, [side * 3.10,.26,.16],[side * 3.10,2.62,.16], .049, .039);
      bar(p, panel, [side * 3.10,3.97,.03],[side * 2.56,3.60,.36], .154, .17, true);
      box(p, panel, side * 3.1, 4.55, 0, .56, .32, .47, true);
      box(p, accent, side * 3.10, 4.59, .248, .23, .082, .04);
      box(p, brass, side * 3.1, .42, .16, .18, .14, .069);
    }
    box(p, shell, 0, 3.88, .29, 5.69, 1.06, .30, true);
    box(p, panel, 0, 4.39, .28, 5.49, .09, .35, true);
    const texture = canvasTexture(512, 96, (ctx, w, h) => {
      ctx.fillStyle = '#101d27';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, 2);
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillRect(15, 19, 4, 58);
      ctx.fillRect(w - 82, 19, 2, 58);
      ctx.font = 'bold 36px monospace';
      ctx.fillText(title, 32, 52);
      ctx.font = 'bold 23px monospace';
      ctx.fillText(serial, w - 62, 62);
      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = '#758995';
      ctx.fillText('WARTUNG  /  ZUGANG NUR FÜR PERSONAL', 33, 73);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    });
    box(p, flat(0xffffff, { map: texture }), 0, 3.88, .454, 5.39, .88, .013);
  }
  bake(carrier, scene);
}

function cityFacade(i, warm) {
  return canvasTexture(128, 192, (ctx, w, h) => {
    const rnd = seeded(i * 127 + (warm ? 4161 : 891));
    ctx.fillStyle = ['#142132','#182737','#182537','#101d2c','#162232','#202839'][i];
    ctx.fillRect(0, 0, w, h);
    const width = [15, 20, 10, 24, 16, 10][i];
    const height = [11, 13, 15, 8, 12, 18][i];
    for (let y = 4; y + 6 < h; y += height) {
      ctx.fillStyle = 'rgba(148,174,209,.065)';
      ctx.fillRect(0, y - 2, w, 1);
      for (let x = 3; x + width < w; x += width) {
        const lit = rnd();
        ctx.fillStyle = lit < .064 ? '#847158' : lit < .19 ? (warm ? '#6b565f' : '#386977') : lit < .45 ? '#283e51' : '#0b151f';
        ctx.fillRect(x, y, width - (i % 3 ? 6 : 4), height > 10 ? 3 : 2);
        if (lit < .06) {
          ctx.fillStyle = lit < .03 ? '#b3986e' : '#68929c';
          ctx.fillRect(x + 2, y, Math.round((width - 6) * .5), 1);
        }
      }
    }
    for (let x = 2; x <= w; x += width * 2) {
      ctx.fillStyle = 'rgba(0,8,18,.25)';
      ctx.fillRect(x - 2, 0, 1, h);
    }
  });
}

export function makeCity(scene) {
  const random = seeded(341);
  const coolFaces = Array.from({ length: 6 }, (_, i) => flat(0xacbdcc, { map: cityFacade(i, false) }));
  const warmFaces = Array.from({ length: 6 }, (_, i) => flat(0xbcb9c5, { map: cityFacade(i, true) }));
  const roof = [flat(0x293445), flat(0x273144), flat(0x323b4f), flat(0x1d2c3e)];
  const panels = [flat(0x43435a), flat(0x3e5364), flat(0x274254)];
  const base = flat(0x192639);
  const street = flat(0x101c2b);
  const edgeLight = [flat(0x45a9af), flat(0xb36865), flat(0xb19763), flat(0x466b86)];
  const fog = flat(0x0a1726);
  const body = new THREE.Group();
  box(body, fog, 0, -42, -21, 420, 2, 240);
  for (let x = -155; x < 160; x += 20) {
    box(body, street, x, -40.8, -24, 4, .14, 135);
    for (let k = 0; k < 13; k++) {
      box(body, edgeLight[k % 4], x + (k % 2 ? 1.1 : -1.1), -40.65, -100.5 + k * 8.8, .13, .18, .75);
    }
  }
  const makeBlock = (x, z, width, depth, top) => {
    const pick = Math.floor(random() * 6);
    const color = (x > 0 ? warmFaces : coolFaces)[pick];
    const height = top + 40;
    box(body, color, x, top - height / 2, z, width, height, depth);
    box(body, roof[pick % 4], x, top, z, width + .15, .41, depth + .15);
    if (random() > .30) {
      box(body, panels[pick % 3], x + width * .32, top + .25, z, .10, .20, depth * .91);
      box(body, panels[pick % 3], x, top + .25, z + depth * .44, width * .88, .17, .09);
    }
    if (random() > .45) {
      const ventX = x + width * .21;
      const ventZ = z - depth * .20;
      box(body, panels[(pick + 1) % 3], ventX, top + .50, ventZ, width * .26, .72, depth * .18);
      for (let j = -2; j <= 2; j++) box(body, roof[pick % 4], ventX + width * .043 * j, top + .87, ventZ, .074, .07, depth * .16);
    }
    const count = random() > .45 ? 2 : 1;
    for (let j = 0; j < count; j++) {
      const utilityHeight = .32 + random() * 1.75;
      box(body, roof[(pick + j + 1) % 4], x + width * (j - .57) * .48, top + utilityHeight / 2, z + depth * .12, width * (.25 + random() * .20), utilityHeight, depth * .42);
      if (random() > .55) {
        const aH = 1.4 + random() * 4;
        const ax = x + .23 * width;
        const az = z + .15 * depth;
        bar(body, panels[pick % 3], [ax, top, az], [ax, top + aH, az], .071);
        box(body, edgeLight[pick % 4], ax, top + aH, az, .13, .15, .13);
      }
    }
    if (random() > .67) {
      const r = random();
      box(body, edgeLight[pick % 4], x - width * .28, top - 2.4, z + depth / 2 + .009, .065 * width, 3.5 + r, .04);
      box(body, base, x + width * .19, top - 3.5, z + depth / 2 + .009, .19 * width, 1.15, .06);
      box(body, edgeLight[(pick + 1) % 4], x + width * .22, top - 3.34, z + depth / 2 + .045, .099 * width, .15, .055);
    }
  };
  for (let row = 0; row < 9; row++) {
    const band = -23 - row * 9.6;
    let x = -158 + random() * 10;
    while (x < 158) {
      const width = 3.8 + random() * 8.8;
      const depth = 4 + random() * 4.4;
      const z = band + random() * 4 - 2;
      const top = (row < 2 ? -15 + row * 4 : -1) + (random() - .5) * (row < 2 ? 10 : 36);
      makeBlock(x, z, width, depth, top);
      x += width + 1.0 + random() * 3.3;
    }
  }
  for (let row = 0; row < 3; row++) {
    let x = -141;
    while (x < 142) {
      const width = 4.7 + random() * 11;
      makeBlock(x, 25 + row * 12 + random() * 3, width, 4.5 + random() * 4.2, -18 + row * 3 + (random() - .5) * 10);
      x += width + 1.2 + random() * 4;
    }
  }
  bake(body, scene);
}

export function makeWeather(scene) {
  const rand = seeded(6391);
  const strokes = [];
  const seedValues = [];
  for (let i = 0; i < 1200; i++) {
    const x = (rand() - .5) * 270;
    const outside = rand() < .72;
    const z = outside ? -15 - rand() * 44 : 17 + rand() * 20;
    const phase = rand();
    const length = .27 + rand() * .66;
    strokes.push(x, 0, z, x - length * .18, length, z + length * .13);
    seedValues.push(phase, phase);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(strokes, 3));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(seedValues, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { now: { value: 0 } },
    vertexShader: `
      uniform float now;
      attribute float phase;
      varying float shade;
      void main() {
        vec3 p = position;
        float fall = fract(phase + now * (.78 + .43 * phase));
        p.y += (1.0 - fall) * 43.0 - (position.z > 0.0 ? 42.0 : 27.0);
        p.x += fall * 5.8;
        p.z -= fall * 2.3;
        shade = smoothstep(0.02, 0.18, fall) * (1.0 - smoothstep(0.71, 0.97, fall)) * (.28 + phase * .63);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying float shade;
      void main() {
        gl_FragColor = vec4(.53, .71, .78, shade * .20);
      }
    `,
  });
  const rain = new THREE.LineSegments(geometry, material);
  rain.frustumCulled = false;
  scene.add(rain);
  return time => { material.uniforms.now.value = time; };
}
