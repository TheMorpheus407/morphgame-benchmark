import * as T from 'three';
import { Builder, seeded, faction, textureCanvas, materialPlane, glow } from './arena-geometry.js';

const HALF = 10.5;
const roadX = 24;
const TAU = Math.PI * 2;
const c2 = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
function polygon(g, points, fill, stroke) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.stroke();
  }
}
function roadTexture(index) {
  return textureCanvas(1152, 1008, (g, W, H) => {
    const rnd = seeded(4132 + index * 521),
      p = faction(index < 4 ? 'player' : 'bot'),
      accent = index < 4 ? '#78c3bf' : '#c78867';
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#374753');
    grad.addColorStop(0.27, '#48525c');
    grad.addColorStop(0.62, '#5d6267');
    grad.addColorStop(1, '#39444e');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    const seam = (x, y, w, h, ch) => {
      g.lineWidth = 3;
      const s = Math.floor(63 + rnd() * 15);
      const pts = [
        [x + ch, y],
        [x + w - 21, y],
        [x + w, y + 21],
        [x + w, y + h - ch],
        [x + w - ch, y + h],
        [x + 10, y + h],
        [x, y + h - 10],
        [x, y + ch],
      ];
      polygon(g, pts, `rgb(${s - 14},${s + 5},${s + 8})`, '#2b3945');
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(181,197,201,.32)';
      g.beginPath();
      g.moveTo(x + ch + 1, y + 3);
      g.lineTo(x + w - 22, y + 3);
      g.lineTo(x + w - 3, y + 22);
      g.stroke();
      g.strokeStyle = 'rgba(20,31,40,.25)';
      g.strokeRect(x + 15, y + 15, w - 30, h - 30);
      [
        [x + 22, y + 24],
        [x + w - 25, y + 24],
        [x + 21, y + h - 23],
        [x + w - 25, y + h - 23],
      ].forEach(([px, py]) => {
        c2(g, px, py, 5, 3, '#35414a');
        c2(g, px, py + 3, 5, 1, '#849096');
      });
    };
    for (let row = 0; row < 5; row++) {
      let offset = row % 2 ? W / 6 : 0;
      for (let x = -W / 3 + offset; x < W; x += W / 3)
        seam(x + 2, 74 + row * 172, W / 3 - 4, 168, 10 + Math.floor(rnd() * 20));
    }
    // Aggregate, rain scuffs and fine diagonal tooling on the painted deck.
    for (let i = 0; i < 64000; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(21,32,42,.115)' : 'rgba(212,222,221,.10)';
      let x = rnd() * W,
        y = rnd() * H;
      g.fillRect(x, y, 1 + rnd() * 2, 1.1);
    }
    for (let i = 0; i < 390; i++) {
      const x = rnd() * W,
        y = rnd() * H,
        len = 4 + Math.pow(rnd(), 3) * 80;
      c2(g, x, y, len, 1, rnd() > 0.4 ? 'rgba(195,207,209,.21)' : 'rgba(17,29,43,.24)');
    }
    for (const sign of [-1, 1]) {
      let mirror = sign > 0;
      g.save();
      if (mirror) {
        g.translate(W, H);
        g.rotate(Math.PI);
      }
      c2(g, 0, 0, W, 66, '#252f3c');
      c2(g, 0, 64, W, 9, '#101e2a');
      c2(g, 0, 74, W, 3, '#9babb0');
      for (let x = 0; x < W; x += 24) {
        polygon(
          g,
          [
            [x, 5],
            [x + 11, 5],
            [x + 24, 41],
            [x + 14, 41],
          ],
          '#56626c',
        );
      }
      for (let x = 13; x < W; x += 144) {
        c2(g, x, 51, 85, 3, '#83948f');
        c2(g, x + 3, 80, 60, 2, accent);
      }
      c2(g, 0, 111, W, 3, '#959b91');
      for (let x = 0; x < W; x += 70) c2(g, x, 119, 42, 3, '#797f78');
      g.restore();
    }
    g.save();
    // An inset cable trough splits the two traffic channels.
    c2(g, 0, H * 0.5 - 7, W, 14, '#33414a');
    c2(g, 0, H * 0.5 - 7, W, 2, '#25343e');
    for (let x = 10; x < W; x += 112) {
      c2(g, x, H * 0.5 - 3, 69, 4, '#9aa6a2');
      c2(g, x + 70, H * 0.5 - 3, 11, 4, accent);
    }
    g.strokeStyle = 'rgba(176,193,192,.42)';
    g.lineWidth = 5;
    for (const y of [290, 712]) {
      let dir = y < 400 ? -1 : 1;
      for (let j = 0; j < 2; j++) {
        let x = 606 - j * 22;
        g.beginPath();
        g.moveTo(x - dir * 18, y - 21);
        g.lineTo(x + dir * 4, y);
        g.lineTo(x - dir * 18, y + 21);
        g.stroke();
      }
    }
    g.translate(40, 854);
    g.fillStyle = 'rgba(177,192,189,.53)';
    g.font = 'bold 58px Headline, Barlow, sans-serif';
    g.fillText(String(index + 31).padStart(2, '0'), 0, 0);
    g.font = '500 12px Plex, monospace';
    g.fillText(index < 4 ? 'WESTWERK  //  W' : 'OSTWERK  //  O', 82, -10);
    g.restore();
    // Worn coloured transit bands and stamped maintenance hatches.
    for (let h = 0; h < 2; h++) {
      g.save();
      if (h) {
        g.translate(W, H);
        g.rotate(Math.PI);
      }
      polygon(
        g,
        [
          [0, 138],
          [344, 138],
          [377, 166],
          [557, 166],
          [557, 174],
          [372, 174],
          [340, 147],
          [0, 147],
        ],
        index < 4 ? '#397c7e' : '#9c6652',
      );
      for (let k = 0; k < 3; k++)
        polygon(
          g,
          [
            [580 + k * 22, 161],
            [592 + k * 22, 161],
            [581 + k * 22, 177],
            [569 + k * 22, 177],
          ],
          accent,
        );
      let hx = 765,
        hy = 136;
      polygon(
        g,
        [
          [hx, hy + 4],
          [hx + 12, hy - 8],
          [hx + 178, hy - 8],
          [hx + 193, hy + 5],
          [hx + 189, hy + 51],
          [hx + 8, hy + 51],
        ],
        '#33434a',
        '#81918d',
      );
      c2(g, hx + 7, hy + 2, 177, 38, '#26343a');
      for (let j = 0; j < 18; j++) {
        let xx = hx + 11 + j * 9;
        c2(g, xx, hy + 4, 3, 32, '#677a78');
      }
      c2(g, 79, 149, 80, 2, '#bdab7e');
      g.restore();
    }
    g.save();
    g.translate(988, 160);
    g.rotate(Math.PI);
    g.font = '500 15px Plex, monospace';
    g.fillStyle = 'rgba(185,194,189,.5)';
    g.fillText('K-04   /   140 m', 0, 0);
    g.restore();
    if (index === 3 || index === 4) {
      c2(g, index === 3 ? W - 6 : 0, 74, 6, H - 148, '#c8a771');
    }
  });
}
function signTexture(text, sub, ink, vertical = false) {
  return textureCanvas(vertical ? 200 : 600, vertical ? 400 : 180, (g, w, h) => {
    c2(g, 0, 0, w, h, '#172932');
    c2(g, 7, 7, w - 14, 4, ink);
    c2(g, 7, h - 12, w - 14, 4, ink);
    g.fillStyle = ink;
    g.font = 'bold ' + (vertical ? 76 : 58) + 'px Headline, Barlow, sans-serif';
    g.textBaseline = 'middle';
    if (vertical) {
      let chars = text.split('');
      chars.forEach((v, i) => g.fillText(v, w * 0.33, 65 + i * 80));
    } else {
      g.fillText(text, 20, h * 0.45, w - 38);
      g.font = '500 16px Plex, monospace';
      g.fillText(sub, 22, h * 0.83);
      for (let i = 0; i < 16; i++) c2(g, w - 148 + i * 7, h * 0.77, 1 + ((i * 7) % 5), 21, ink);
    }
    for (let y = 0; y < h; y += 5) c2(g, 0, y, w, 1, 'rgba(16,27,38,.28)');
  });
}
function building(b, x, z, w, d, top, base, seed, side) {
  const rnd = seeded(seed),
    p = faction(side);
  const shade = ['#334456', '#394b59', '#44525d', '#384750', '#354359'][seed % 5];
  b.plate(x, (top + base) / 2, z, w, top - base, d, shade, null, true, 0.055);
  b.plate(x, top - 0.7, z, w + 0.16, 0.48, d + 0.15, '#253242', null, true, 0.05);
  b.plate(x, top + 0.07, z, w + 0.32, 0.22, d + 0.24, '#738182', null, true, 0.055);
  const front = z + d / 2;
  for (let j = 0; j < Math.floor(w / 1.36); j++) {
    const wx = x - w / 2 + 1 + j * 1.36;
    b.box(wx, (top + base) / 2, front + 0.015, 0.13, top - base - 0.4, 0.12, '#273645');
    for (let h = base + 1.9; h < top - 1; h += 2.15) {
      let tint = rnd();
      b.box(wx + 0.43, h, front + 0.03, 0.64, 0.66, 0.07, tint < 0.32 ? '#a99f88' : '#233547');
      if (tint > 0.3 && tint < 0.65)
        b.box(
          wx + 0.43,
          h + 0.08,
          front + 0.09,
          0.52,
          0.14,
          0.04,
          tint < 0.5 ? '#d8b17f' : '#749da6',
          null,
          false,
        );
    }
  }
  for (let xx = x - w / 2 + 1.2; xx < x + w / 2 - 1; xx += 3.7) {
    b.plate(xx, top + 0.36, z + 0.7, 2.1, 0.51, 1.4, '#44535b');
    for (let j = 0; j < 6; j++) b.box(xx - 0.73 + j * 0.28, top + 0.64, z + 0.7, 0.13, 0.07, 1.06, '#202e3b');
  }
  const ductx = x + w * 0.32;
  b.cyl(ductx, top + 0.87, z - d * 0.21, 0.53, 0.65, 1.55, '#52616a', 12);
  b.cyl(ductx, top + 1.61, z - d * 0.21, 0.67, 0.67, 0.17, '#293742', 12);
  if (seed % 3 === 0) {
    b.rod([x - w * 0.35, top, z], [x - w * 0.35, top + 4, z], 0.035, 0.08, '#738488', 6);
    b.ball(x - w * 0.35, top + 4, z, 0.14, 0.17, 0.14, p.bright, null, false);
  }
}
function districtPanel(index) {
  return textureCanvas(640, 240, (g, w, h) => {
    const cold = index < 4,
      light = cold ? '#8bffdf' : '#ffc487',
      mid = cold ? '#2cc1aa' : '#e77347',
      base = cold ? '#185759' : '#753e34';
    c2(g, 0, 0, w, h, '#15282e');
    c2(g, 6, 6, w - 12, h - 12, base);
    c2(g, 13, 14, 196, h - 28, mid);
    const mark = '#172e35';
    for (let i = 0; i < 3; i++) {
      const y = 42 + i * 42;
      polygon(
        g,
        [
          [40, y],
          [90, y],
          [116, y + 17],
          [143, y],
          [185, y],
          [116, y + 48],
        ],
        mark,
      );
    }
    g.font = 'bold 81px Headline, Barlow, sans-serif';
    g.fillStyle = light;
    g.fillText(
      index === 0
        ? 'WERK 01'
        : index === 7
          ? 'WERK 02'
          : index === 3 || index === 4
            ? 'KANAL 07'
            : 'PUMPWERK',
      230,
      117,
      383,
    );
    g.font = '500 22px Plex, monospace';
    g.fillText(cold ? 'WEST • TURBINE' : 'OST • TURBINE', 234, 172);
    c2(g, 232, 187, 365, 5, light);
    for (let i = 0; i < 9; i++) c2(g, 505 + i * 11, 146, 4 + (i % 3), 23, light);
    for (let y = 0; y < h; y += 5) c2(g, 0, y, w, 1, 'rgba(18,36,41,.21)');
  });
}
function billboard(b, group, x, z, i) {
  const y = 1.67,
    p = faction(i < 4 ? 'player' : 'bot');
  for (const dx of [-1.66, 1.66]) {
    b.rod([x + dx, -0.12, z], [x + dx, y, z], 0.071, 0.12, '#7f8d88', 8);
    b.rod([x + dx, -0.12, z - 0.82], [x + dx, y - 0.42, z], 0.064, 0.077, '#58696d', 7);
  }
  b.plate(x, y, z, 4.64, 1.83, 0.32, '#273a41');
  materialPlane(group, districtPanel(i), 4.42, 1.6, x, y, z + 0.17, [0, 0, 0], { unlit: true });
  b.box(x, y + 0.9, z + 0.06, 4.48, 0.105, 0.22, '#9ba398');
  b.box(x, y - 0.92, z + 0.05, 4.43, 0.066, 0.14, p.bright, null, false);
}
function spillTexture(tone) {
  return textureCanvas(384, 192, (g, w, h) => {
    const rgb = tone === 'player' ? '55,223,191' : '246,132,73';
    g.save();
    g.scale(1, 0.5);
    const r = g.createRadialGradient(w / 2, h, 4, w / 2, h, w * 0.5);
    r.addColorStop(0, 'rgba(' + rgb + ',.51)');
    r.addColorStop(0.35, 'rgba(' + rgb + ',.32)');
    r.addColorStop(0.75, 'rgba(' + rgb + ',.12)');
    r.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h * 2);
    g.restore();
    const rnd = seeded(tone === 'player' ? 71 : 84);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 760; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.04 + rnd() * 0.24) + ')';
      g.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 61, 1 + rnd() * 2);
    }
  });
}
function platformSeal(core, side) {
  const p = faction(side);
  return textureCanvas(1024, 1024, (g, w, h) => {
    const x = w / 2,
      y = h / 2,
      outer = core ? 430 : 359;
    const line = (rr, start, end, ink, width) => {
      g.beginPath();
      g.arc(x, y, rr, start, end);
      g.strokeStyle = ink;
      g.lineWidth = width;
      g.stroke();
    };
    const oct = (rr, paint, stroke) => {
      const pts = Array.from({ length: 8 }, (_, i) => [
        x + Math.cos(((i + 0.5) * TAU) / 8) * rr,
        y + Math.sin(((i + 0.5) * TAU) / 8) * rr,
      ]);
      polygon(g, pts, paint, stroke);
    };
    oct(outer, 'rgba(16,35,42,.46)', null);
    for (let i = 0; i < 4; i++) {
      let a = (i * TAU) / 4;
      line(outer - 25, a + 0.11, a + 1.35, core ? '#78958e' : '#818d85', 2);
      line(outer - 38, a + 0.24, a + 0.73, p.paint, 7);
    }
    oct(outer * 0.87, 'rgba(24,43,47,.32)', '#95988b');
    for (let i = 0; i < 50; i++) {
      const a = (TAU * i) / 50;
      line(outer * 0.81, a, a + 0.039, i % 5 === 0 ? '#bcab7c' : '#657875', i % 5 === 0 ? 10 : 4);
    }
    for (let k = 0; k < 2; k++) {
      g.save();
      g.translate(x, y);
      g.rotate(k * Math.PI);
      g.fillStyle = side === 'player' ? '#8cb1a9' : '#b8967f';
      g.textAlign = 'center';
      g.font = '500 39px Plex, monospace';
      g.fillText(
        core ? (side === 'player' ? 'W 01  //  Core' : 'O 02  //  Core') : 'Defense Node',
        0,
        outer * 0.79,
      );
      g.font = '500 17px Plex, monospace';
      g.fillText(core ? 'BASISBEREICH' : 'VERTEIDIGUNG', 0, outer * 0.84);
      g.restore();
    }
  });
}
function terminus(b, group, i, side) {
  const dir = i === 0 ? -1 : 1,
    p = faction(side),
    x = dir * 5.5;
  // The causeway continues into a sealed floodgate behind each spawn.
  b.plate(x, 1.91, 0, 3.7, 4.0, 19.7, '#3b4c52', null, true, 0.055);
  b.plate(x - dir * 1.65, 1.98, 0, 0.72, 3.68, 9.18, '#202e37');
  for (let j = 0; j < 12; j++) b.box(x - dir * 2.02, 0.42 + j * 0.24, 0, 0.1, 0.08, 8.62, '#586869');
  b.plate(x - dir * 1.85, 3.84, 0, 0.8, 0.54, 10.4, '#75817b');
  for (const f of [-1, 1]) {
    let face = x + f * 1.89;
    b.box(face, 2.2, -0.22, 0.086, 2.73, 8.7, '#324149');
    for (let j = 0; j < 3; j++) {
      let z = -2.97 + j * 2.85;
      b.plate(face + f * 0.095, 2.24, z, 0.15, 2.65, 2.67, '#617273');
      b.plate(face + f * 0.17, 2.27, z, 0.1, 2.35, 2.51, '#3b5055');
      for (let k = 0; k < 7; k++)
        b.box(face + f * 0.22, 1.56 + k * 0.182, z, 0.093, 0.082, 2.15, '#697b7a', [0, 0, -f * 0.16]);
    }
    b.box(face + f * 0.16, 3.59, 0, 0.16, 0.16, 9.3, '#242d36');
    b.box(face + f * 0.23, 3.61, 0, 0.05, 0.074, 5.9, p.bright, null, false);
  }
  // Roof access hatches, lift motors and exposed terminal buses.
  for (let z = -4.1; z < 5; z += 2.15) {
    b.plate(x, 4.03, z, 2.64, 0.29, 1.84, '#77837f');
    b.plate(x, 4.2, z, 2.45, 0.15, 1.71, '#3e5056');
    for (let j = 0; j < 7; j++) b.box(x - 0.9 + j * 0.29, 4.288, z, 0.112, 0.032, 1.38, '#7d918d');
  }
  for (let z of [-6.35, 6.35])
    for (let k = 0; k < 4; k++) {
      b.plate(x - dir * 2.06, (k + 0.85) * 0.87, z, 0.24, 0.39, 2.68, k === 2 ? p.paint : '#657577');
      b.plate(x + dir * 2.06, (k + 0.85) * 0.87, z, 0.24, 0.39, 2.68, k === 2 ? p.paint : '#657577');
    }
  for (let j = -4; j <= 4; j++) b.box(x - dir * 2.28, 3.8, j, 0.056, 0.096, 0.58, '#efbb77', null, false);
  for (let z of [-6.35, 6.35]) {
    b.plate(x, 2.35, z, 4.14, 5.25, 3.22, '#47585a');
    for (const n of [-1, 1])
      b.rod(
        [x - dir * 2.12, 0.16, z + n * 0.96],
        [x - dir * 1.7, 4.64, z + n * 0.97],
        0.2,
        0.3,
        '#87918a',
        6,
      );
    b.box(x - dir * 2.08, 3.4, z, 0.1, 1.32, 0.52, p.bright, null, false);
    b.cyl(x, 5.12, z, 0.61, 0.93, 0.47, '#627172', 10);
  }
  materialPlane(
    group,
    signTexture(i === 0 ? 'W 01' : 'O 02', 'WERKSZUGANG', p.trim),
    2.64,
    0.93,
    x + dir * 2.285,
    3.11,
    -5.08,
    [0, (dir * Math.PI) / 2, 0],
    { unlit: true },
  );
  const lit = '#e38e53';
  b.plate(x - dir * 1.56, 3.83, -4.95, 0.65, 0.87, 0.56, lit);
  materialPlane(
    group,
    signTexture(i === 0 ? 'W 01' : 'O 02', 'WERKSZUGANG', p.trim),
    3.46,
    1.01,
    x - dir * 2.065,
    2.78,
    -0.4,
    [0, (-dir * Math.PI) / 2, 0],
    { unlit: true },
  );
}
function pipeline(b, x0, x1, y, z, r) {
  b.rod([x0, y, z], [x1, y, z], r, r, '#53616a', 12);
  for (let x = x0 + 0.15; x < x1; x += 3.1)
    b.rod([x, y, z], [x + 0.14, y, z], r * 1.2, r * 1.2, '#333f4a', 12);
}
function gantry(b, x, z, height, p) {
  const foot = -3.1;
  b.plate(x, foot + 0.35, z, 2.7, 0.7, 2, '#465565');
  for (const dx of [-0.73, 0.73]) {
    b.rod([x + dx, foot + 0.52, z], [x + dx, height, z], 0.11, 0.19, '#68767a', 6);
    b.rod([x + dx, foot + 0.52, z - 0.75], [x + dx, height, z - 0.45], 0.1, 0.13, '#364653', 6);
  }
  let step = 1.7;
  for (let h = foot + 1; h < height - 1; h += step) {
    b.rod([x - 0.7, h, z], [x + 0.7, h + step, z], 0.068, 0.068, '#a68c68', 5);
    b.rod([x + 0.7, h, z], [x - 0.7, h + step, z], 0.065, 0.065, '#5b666b', 5);
  }
  b.plate(x, height, z, 2.1, 0.57, 1.55, '#34404e');
  b.plate(x, height + 0.4, z, 1.48, 0.34, 0.97, '#a7a38f');
  b.box(x, height + 0.13, z + 0.82, 1.28, 0.15, 0.035, p.bright, null, false);
}
export function createWorld(scene) {
  const sections = [],
    spill = { player: spillTexture('player'), bot: spillTexture('bot') };
  const ocean = new T.Mesh(
    new T.PlaneGeometry(370, 180),
    new T.MeshStandardMaterial({ color: '#283e4c', roughness: 0.48, metalness: 0.4 }),
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -7.7;
  ocean.receiveShadow = true;
  scene.add(ocean);
  for (let i = 0; i < 8; i++) {
    let center = -84 + i * 24,
      side = center < 0 ? 'player' : 'bot',
      p = faction(side);
    const group = new T.Group();
    group.position.x = center;
    scene.add(group);
    sections.push(group);
    const b = new Builder();
    materialPlane(group, roadTexture(i), roadX, HALF * 2, 0, 0.003, 0, [-Math.PI / 2, 0, 0]);
    b.box(0, -1.65, 0, 24, 3.28, 21.36, '#3b4752');
    for (const dir of [-1, 1]) {
      const z = dir * 10.6,
        outer = dir * 12.6;
      b.box(0, -0.15, z, 24, 0.28, 0.48, '#80908e');
      b.box(0, -0.58, z + 0.16 * dir, 24, 0.3, 0.28, '#25303f');
      pipeline(b, -12, 12, -1.47, z + dir * 0.22, 0.35);
      pipeline(b, -12, 12, -2.22, z + dir * 0.18, 0.21);
      for (let x = -11; x < 12; x += 4) {
        b.plate(x, -1.53, z + dir * 0.12, 0.78, 2.65, 0.53, '#667079');
        b.plate(x, 0.19, z, 1.75, 0.46, 0.47, '#52616a');
        if (x === 1 && dir === -1) {
          b.plate(x, 1.2, z - dir * 0.46, 0.5, 1.98, 0.65, '#34454e');
          b.box(x, 1.55, z + 0.36, 0.31, 0.94, 0.09, p.bright, null, false);
          b.plate(x, 2.22, z, 0.67, 0.38, 0.81, '#788884');
        }
        b.box(x, 0.426, z, 0.79, 0.04, 0.22, p.bright, null, false);
        b.box(x, -0.39, z + dir * 0.23, 1.8, 0.18, 0.07, '#182632');
        b.box(x, -0.39, z + dir * 0.3, 1.09, 0.11, 0.05, p.bright, null, false);
      }
      for (let x = -10.6; x < 12; x += 8) {
        b.plate(x, -4.7, z - dir * 0.45, 2.25, 6, 2.3, '#394a57');
        b.rod([x, -1.6, z], [x + 2.4, -4.7, outer], 0.26, 0.42, '#4b5d64', 6);
      }
      // Armoured electrical trough with regular handrail breaks at maintenance platforms.
      for (let x = -8.8; x < 12; x += 8) {
        b.plate(x, 0.24, z, 3.65, 0.42, 0.69, '#4f5f69');
        for (const dx of [-1.61, 1.61]) b.rod([x + dx, 0.3, z], [x + dx, 0.85, z], 0.06, 0.11, '#69787d', 6);
        b.rod([x - 1.62, 0.81, z], [x + 1.62, 0.81, z], 0.064, 0.064, '#90a09d', 7);
        b.box(x, 0.31, z - dir * 0.35, 0.85, 0.12, 0.05, '#c6b480');
      }
    }
    // Sunken canals flank the causeway. The foreground buildings stay below road level.
    for (let k = 0; k < 2; k++) {
      const x = -6.3 + k * 12.45;
      building(b, x, 19 + (k % 2) * 2.3, 9.8, 7.2, -2.3 - ((i + k) % 3) * 0.58, -9.9, 9 + i * 2 + k, side);
      building(
        b,
        x,
        -24 - (k % 2) * 2.5,
        10.6,
        7.8,
        2.8 + ((i * 3 + k * 2) % 5) * 1.03,
        -8.45,
        71 + i * 2 + k,
        side,
      );
      building(b, x + 1.4, -35.5, 11, 8.4, 5.3 + ((i * 7 + k) % 5) * 1.54, -9.3, 101 + i * 2 + k, side);
    }
    // Pump house, a cantilevered lamp deck, ribbed intake stack and valve actuators.
    const hx = -4.3,
      hz = -15.0;
    b.plate(hx, -3.63, hz, 10.8, 6.6, 4.65, i % 2 ? '#495a65' : '#405360');
    b.plate(hx, -0.35, hz, 11.05, 0.42, 4.9, '#263744');
    b.plate(hx, -0.12, hz, 10.8, 0.16, 4.76, '#9aa09a');
    for (let n = 0; n < 7; n++) b.box(hx - 4 + n * 1.12, -1.64, hz + 2.33, 0.61, 1.93, 0.12, '#283644');
    for (let n = 0; n < 9; n++)
      b.box(
        hx - 4.3 + n * 0.78,
        -0.85,
        hz + 2.46,
        0.53,
        0.11,
        0.05,
        i % 3 === 1 ? '#c6a070' : p.bright,
        null,
        false,
      );
    for (let j = 0; j < 12; j++) {
      let xx = hx - 4.65 + j * 0.85;
      b.box(xx, 0.021, hz - 1.98, 0.68, 0.09, 0.127, '#6a7676');
      b.box(xx, -0.026, hz + 1.86, 0.71, 0.07, 0.07, '#4b5d61');
    }
    b.rod([hx - 4.55, 0.04, hz - 1.63], [hx + 3.7, 0.04, hz - 1.63], 0.082, 0.082, '#5b6a6a', 8);
    for (let n = 0; n < 2; n++) {
      const xx = hx - 2.9 + n * 3.2;
      b.plate(xx, 0.24, hz, 2.35, 0.65, 2.6, '#697477');
      b.cyl(xx, 0.64, hz, 0.91, 1, 0.31, '#273641', 16);
      for (let j = 0; j < 9; j++) {
        let a = (j * TAU) / 9;
        b.plate(xx + Math.cos(a) * 0.48, 0.8, hz + Math.sin(a) * 0.48, 0.84, 0.08, 0.21, '#738185', [
          0,
          -a - 0.22,
          0,
        ]);
      }
      b.cyl(xx, 0.84, hz, 0.2, 0.23, 0.12, '#434f5a', 10);
      b.hoop(xx, 0.89, hz, 0.89, 0.045, '#788986');
      for (let k = 0; k < 5; k++) {
        let zz = (k - 2) * 0.32,
          len = Math.sqrt(0.89 * 0.89 - zz * zz);
        b.rod([xx - len, 0.91, hz + zz], [xx + len, 0.91, hz + zz], 0.019, 0.019, '#657976', 6);
      }
    }
    const gx = 6.65,
      gz = -14.9;
    if (i % 2) {
      gantry(b, gx, gz, 5.8, p);
      const sx = gx - 0.17,
        sy = 4.07,
        sz = gz + 0.36;
      b.plate(sx, sy, sz, 4.3, 2.1, 0.26, '#303946');
      materialPlane(
        group,
        signTexture(
          i < 4 ? 'WESTWERK' : 'OSTWERK',
          i < 4 ? 'UMSPANNWERK · 04' : 'UMSPANNWERK · 07',
          i < 4 ? '#abefdb' : '#f1b281',
        ),
        3.93,
        1.36,
        sx,
        sy,
        sz + 0.16,
        [0, 0, 0],
        { unlit: true },
      );
    } else {
      b.cyl(gx, -1.4, gz, 1.62, 1.75, 4.65, '#697774', 16);
      for (let j = 0; j < 4; j++) b.cyl(gx, -3 + j * 0.99, gz, 1.78, 1.78, 0.11, '#313e46', 16);
      b.cyl(gx, 0.94, gz, 1.4, 1.68, 0.31, '#92968a', 16);
      b.cyl(gx, 1.24, gz, 0.53, 0.78, 0.42, '#344450', 12);
      pipeline(b, 3, 10.4, -3.7, gz + 1.58, 0.18);
      gantry(b, 10.2, -15.8, 2.5, p);
    }
    if (i === 0 || i === 7 || i === 3 || i === 4) {
      let tx = -4.65,
        tz = -20.16;
      b.plate(tx, 3.56, tz, 6.7, 2.28, 0.26, '#39434b');
      const title = i === 0 ? 'WERK 01' : i === 7 ? 'WERK 02' : i === 3 ? 'SCHLEUSE' : 'NULLLINIE';
      materialPlane(
        group,
        signTexture(title, 'TRANSIT  /  KANAL 04', i < 4 ? '#9cdbd3' : '#e9ac77'),
        6.42,
        1.85,
        tx,
        3.54,
        tz + 0.16,
        [0, 0, 0],
        { unlit: true },
      );
    }
    // Secondary catwalks, pilings and sunken conduits.
    b.box(0, -4.53, 13.7, 24, 0.28, 0.88, '#67767c');
    pipeline(b, -12, 12, -5.03, 13.07, 0.17);
    pipeline(b, -12, 12, -5.4, -18.93, 0.31);
    for (let x = -11.4; x < 12; x += 3) {
      b.rod([x, -7.7, 13.69], [x, -4.37, 13.69], 0.087, 0.14, '#4b5b66', 6);
      b.box(x, -4.31, 13.74, 2.15, 0.04, 0.11, '#a6a393');
    }
    for (const v of [-79, -62, -44, -22, 22, 44, 62, 79]) {
      if (v < center - 12 || v >= center + 12) continue;
      const core = Math.abs(v) === 79,
        z = core ? 0 : Math.sign(v) * 2.5,
        size = core ? 13.8 : 7.4;
      const decal = materialPlane(
        group,
        platformSeal(core, side),
        size,
        size,
        v - center,
        0.016,
        z,
        [-Math.PI / 2, 0, 0],
        { transparent: true },
      );
      decal.renderOrder = 0;
    }
    if (i === 0 || i === 7) terminus(b, group, i, side);
    if (i % 2 === 0 || i === 7) billboard(b, group, -1.9, -12.96, i);
    for (let j = 0; j < 2; j++) {
      const gx = -2.0 + 10.4 * j;
      const patch = materialPlane(group, spill[side], 8.75, 5.5, gx, 0.028, -8.15, [-Math.PI / 2, 0, 0], {
        unlit: true,
        transparent: true,
      });
      patch.material.blending = T.AdditiveBlending;
      patch.material.opacity = j ? 0.52 : 0.86;
      patch.renderOrder = 1;
    }
    // Hoist ropes stay on the pump-house side of the handrail.
    for (let j = 0; j < 3; j++) {
      let start = [-12, 4.1 + j * 0.25, -16.6 - j * 0.18];
      for (let k = 1; k <= 9; k++) {
        let t = k / 9;
        let end = [-12 + 24 * t, 4.1 + j * 0.25 - 1.8 * Math.sin(Math.PI * t), -16.6 - j * 0.18];
        b.rod(start, end, 0.023, 0.023, '#303c41', 5);
        start = end;
      }
    }
    if (i === 3 || i === 4) {
      const c = i === 3 ? 9.4 : -9.4;
      b.plate(c, 0.57, -10.93, 2.28, 1.12, 0.73, '#3b4c52');
      b.plate(c, 1.17, -10.93, 2.19, 0.19, 0.79, '#839292');
      for (let j = 0; j < 7; j++)
        b.box(
          c - 0.81 + j * 0.26,
          0.72,
          -10.53,
          0.12,
          0.62,
          0.05,
          j % 2 ? '#393d41' : '#dbab65',
          [0, 0, -0.22],
        );
    }
    b.group(group);
  }
  return {
    sections,
    update(x, range) {
      for (const s of sections) s.visible = Math.abs(s.position.x - x) < range + 18;
    },
  };
}
