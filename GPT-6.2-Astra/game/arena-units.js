import * as T from 'three';
import {
  Builder,
  steel as s,
  faction,
  glow,
  shadow,
  clamp,
  textureCanvas,
  materialPlane,
} from './arena-geometry.js';

const TAU = Math.PI * 2;
const make = (parent, fn, x = 0, y = 0, z = 0) => {
  const b = new Builder();
  fn(b);
  const g = b.group(parent);
  g.position.set(x, y, z);
  return g;
};
function ring(parent, r, color, thickness = 0.035, arc = TAU) {
  const b = new Builder();
  b.hoop(0, 0.046, 0, r, thickness, color, null, false, arc);
  return b.group(parent, false);
}
const skin = '#bc8063',
  lip = '#935f50',
  hair = '#272932',
  fabric = '#324150',
  white = '#c6c8ad';
function operative(side) {
  const p = faction(side),
    ally = side === 'player';
  const group = new T.Group(),
    body = new T.Group();
  group.add(body);
  const decal = ring(group, 0.94, p.bright, 0.033, ally ? TAU : Math.PI * 1.59);
  if (ally) {
    make(decal, (b) => {
      for (let j = 0; j < 3; j++) {
        const a = (j * TAU) / 3;
        b.plate(Math.sin(a) * 0.99, 0.05, Math.cos(a) * 0.99, 0.19, 0.04, 0.12, p.trim, [0, a, 0], false);
      }
    });
  } else {
    make(decal, (b) => {
      for (let j = 0; j < 4; j++) {
        const a = (j * TAU) / 4;
        b.plate(
          Math.sin(a) * 1.03,
          0.055,
          Math.cos(a) * 1.03,
          0.21,
          0.045,
          0.19,
          p.bright,
          [0, a + Math.PI / 4, 0],
          false,
        );
      }
    });
  }
  const contact = shadow(group, 0.89, 0.61);
  const hips = make(
    body,
    (b) => {
      b.ball(0, 0, 0, 0.55, 0.35, 0.4, '#354453');
      b.plate(0, 0.09, 0.02, 0.57, 0.15, 0.42, '#222f3c');
      b.plate(0.14, 0.095, 0.226, 0.17, 0.105, 0.045, s.gold);
      b.plate(-0.27, 0.055, 0.08, 0.12, 0.23, 0.16, '#657473', [0, 0, -0.05]);
    },
    0,
    0.96,
    0,
  );
  const torso = make(
    hips,
    (b) => {
      b.ball(0, 0.28, 0, 0.65, 0.69, 0.415, fabric, [-0.05, 0, 0]);
      b.plate(0, 0.31, -0.03, 0.62, 0.53, 0.42, s.dark);
      b.plate(0, 0.39, 0.17, 0.53, 0.26, 0.12, '#5d6b70', [-0.13, 0, 0]);
      b.plate(0, 0.38, 0.24, 0.34, 0.075, 0.026, p.paint, [0, 0, 0.14]);
      b.plate(0.18, 0.43, 0.22, 0.13, 0.195, 0.05, '#ced0bc', [0, 0, -0.26]);
      b.plate(-0.2, 0.36, 0.22, 0.085, 0.32, 0.038, '#252e36', [0, 0, -0.17]);
      b.plate(-0.19, 0.29, 0.251, 0.075, 0.05, 0.018, p.bright, null, false);
      b.plate(0, 0.18, 0.215, 0.43, 0.08, 0.09, '#4c575d');
      b.plate(0, 0.1, 0.2, 0.43, 0.055, 0.08, '#566468');
      b.plate(0, 0.44, -0.216, 0.42, 0.36, 0.11, s.black);
      for (let i = 0; i < 3; i++)
        b.plate(
          0,
          0.54 - i * 0.081,
          -0.28,
          0.31 - i * 0.045,
          0.036,
          0.07,
          i === 0 ? p.bright : p.paint,
          null,
          i !== 0,
        );
      b.cyl(0, 0.57, -0.004, 0.156, 0.263, 0.15, '#344552', 8);
      b.plate(0.259, 0.47, -0.02, 0.19, 0.235, 0.39, p.paint, [0, 0, -0.16]);
      if (!ally) {
        b.plate(-0.22, 0.29, -0.24, 0.16, 0.53, 0.08, p.paint, [0.1, 0, -0.18]);
        b.rod([-0.21, 0.49, -0.19], [-0.4, 0.84, -0.29], 0.031, 0.055, s.gold);
        b.rod([-0.18, 0.5, -0.22], [-0.27, 0.9, -0.38], 0.024, 0.044, p.bright, 7, false);
      }
    },
    0,
    0.024,
    0,
  );
  const head = make(
    torso,
    (b) => {
      b.cyl(0, 0.012, 0.017, 0.1, 0.117, 0.18, skin, 10);
      b.ball(0, 0.19, 0.023, 0.323, 0.402, 0.31, skin);
      b.ball(0, 0.137, 0.102, 0.272, 0.245, 0.202, skin);
      b.ball(0, 0.172, 0.208, 0.07, 0.087, 0.081, skin);
      for (let k of [-1, 1]) {
        b.ball(k * 0.155, 0.18, -0.007, 0.066, 0.118, 0.073, skin);
        b.box(k * 0.062, 0.217, 0.165, 0.069, 0.017, 0.022, '#36333a', [0, 0, -k * 0.1]);
        b.box(k * 0.062, 0.192, 0.179, 0.044, 0.009, 0.012, '#41383b');
      }
      b.box(0, 0.111, 0.184, 0.089, 0.012, 0.012, lip);
      b.ball(0.011, 0.314, -0.008, 0.345, 0.234, 0.34, hair, [0, 0, 0.09]);
      b.ball(0.057, 0.38, -0.063, 0.25, 0.13, 0.255, '#39434b', [-0.1, 0.12, 0.18]);
      b.plate(0.107, 0.266, -0.025, 0.1, 0.17, 0.23, hair, [0.16, 0, 0.16]);
      b.plate(0.102, 0.218, -0.129, 0.11, 0.155, 0.084, hair, [0.26, 0, 0.12]);
      b.ball(-0.057, 0.315, 0.119, 0.202, 0.103, 0.119, hair, [0, 0, -0.22]);
      b.plate(-0.15, 0.233, 0.005, 0.029, 0.063, 0.12, '#5b6567');
      b.box(-0.17, 0.228, 0.03, 0.014, 0.019, 0.041, p.bright, null, false);
    },
    0,
    0.585,
    0,
  );
  const arms = [],
    legs = [];
  for (const dir of [-1, 1]) {
    const cyber = dir === 1;
    const upper = make(
      torso,
      (b) => {
        b.ball(0, 0, 0, cyber ? 0.32 : 0.244, 0.23, 0.25, cyber ? s.dark : skin);
        b.cyl(0, -0.152, 0, cyber ? 0.1 : 0.11, cyber ? 0.09 : 0.085, 0.239, cyber ? s.silver : skin, 10, [
          0,
          0,
          dir * 0.07,
        ]);
        if (cyber) {
          b.plate(0.026, -0.008, 0.003, 0.303, 0.168, 0.291, s.silver, [0, 0, 0.1]);
          b.plate(0.055, 0.063, 0.006, 0.224, 0.08, 0.25, p.paint, [0, 0, 0.1]);
          b.plate(0.014, -0.137, -0.041, 0.175, 0.228, 0.115, s.dark, [0, 0, 0.08]);
          b.rod([-0.07, -0.07, 0.077], [-0.059, -0.24, 0.074], 0.028, 0.024, p.bright, 6, false);
        } else {
          b.plate(-0.006, -0.035, -0.008, 0.23, 0.108, 0.232, fabric, [0, 0, -0.09]);
          b.cyl(0, -0.239, 0.006, 0.086, 0.084, 0.055, '#645551', 10);
        }
      },
      dir * 0.325,
      0.47,
      0,
    );
    const lower = make(
      upper,
      (b) => {
        b.ball(0, -0.01, 0, 0.163, 0.164, 0.159, cyber ? '#35434d' : skin);
        b.cyl(0, -0.14, 0, cyber ? 0.135 : 0.086, cyber ? 0.104 : 0.064, 0.243, cyber ? s.mid : skin, 9);
        if (cyber) {
          b.plate(0.014, -0.13, 0.025, 0.23, 0.305, 0.234, s.light, [-0.06, 0, 0.1]);
          b.plate(0.011, -0.115, -0.079, 0.146, 0.24, 0.07, s.black);
          for (let j = 0; j < 3; j++)
            b.box(0.013, -0.06 - j * 0.065, -0.12, 0.109, 0.027, 0.018, p.bright, null, false);
          b.plate(0.014, -0.31, 0.01, 0.173, 0.114, 0.17, s.black);
          b.cyl(0.014, -0.375, 0.011, 0.071, 0.074, 0.099, p.bright, 8, null, false);
        } else {
          b.cyl(0, -0.235, 0, 0.077, 0.073, 0.086, '#37444a', 9);
          b.ball(0, -0.319, 0.007, 0.142, 0.168, 0.106, skin);
        }
      },
      0,
      -0.265,
      0,
    );
    arms.push({ upper, lower, dir, cyber });
    const thigh = make(
      hips,
      (b) => {
        b.ball(0, -0.155, 0, 0.236, 0.399, 0.263, '#465361', [0.12, 0, dir * 0.05]);
        b.plate(dir * 0.085, -0.16, 0.015, 0.112, 0.247, 0.21, s.dark, [0, 0, dir * 0.11]);
        b.plate(dir * 0.095, -0.143, -0.03, 0.091, 0.056, 0.178, p.paint);
      },
      dir * 0.149,
      -0.086,
      0,
    );
    const shin = make(
      thigh,
      (b) => {
        b.ball(0, 0.009, 0.047, 0.196, 0.147, 0.197, '#242e37');
        b.ball(0, -0.173, 0, 0.176, 0.341, 0.196, '#465665', [0.1, 0, 0]);
        b.plate(0, -0.117, 0.066, 0.15, 0.24, 0.098, s.mid, [-0.08, 0, 0]);
        b.plate(0, -0.293, 0, 0.186, 0.17, 0.195, '#27323b');
        b.plate(0, -0.353, 0.057, 0.204, 0.123, 0.326, '#303942');
        b.plate(0, -0.401, 0.057, 0.216, 0.055, 0.34, '#83918c');
      },
      0,
      -0.367,
      0,
    );
    legs.push({ thigh, shin, dir });
  }
  const field = make(group, (b) => {
    b.hoop(0, 0.17, 0, 1.12, 0.034, p.bright, null, false);
    for (let i = 0; i < 10; i++) {
      let a = (i * TAU) / 10;
      b.rod(
        [Math.cos(a) * 1.04, 0.22, Math.sin(a) * 1.04],
        [Math.cos(a) * 0.94, 0.54, Math.sin(a) * 0.94],
        0.025,
        0.022,
        p.trim,
        5,
        false,
      );
    }
  });
  field.visible = false;
  const pulse = glow(group, 0, 0.65, 0, 1.95, 2.7, p.bright, 0.35);
  pulse.visible = false;
  return { group, body, hips, torso, head, arms, legs, decal, contact, field, pulse, height: 2.14 };
}
function drone(side, role) {
  const p = faction(side),
    guard = role === 'guard',
    siege = role === 'siege',
    group = new T.Group(),
    body = new T.Group();
  group.add(body);
  shadow(group, siege ? 1.4 : 0.88, siege ? 1.2 : 0.79);
  const b = new Builder(),
    metal = siege ? '#647474' : '#84928f';
  if (guard || siege) {
    let w = siege ? 1.56 : 0.93,
      d = siege ? 1.65 : 1.06,
      y = siege ? 0.6 : 0.4;
    b.plate(0, y, 0, w * 0.84, siege ? 0.54 : 0.35, d, s.dark);
    for (let k of [-1, 1]) {
      b.plate(k * w * 0.44, y - 0.08, 0, w * 0.31, 0.38, d * 1.11, '#222d39');
      for (let j = 0; j < 4; j++) {
        const z = -d * 0.37 + j * d * 0.25;
        b.cyl(k * w * 0.465, y - 0.12, z, 0.11, 0.11, w * 0.33, '#667272', 9, [0, 0, Math.PI / 2]);
        b.plate(k * w * 0.445, y + 0.084, z, w * 0.35, 0.105, d * 0.18, s.mid);
      }
      b.plate(k * w * 0.41, y + 0.14, 0.1 * d, w * 0.31, 0.18, d * 0.78, p.paint, [-0.08, 0, k * 0.09]);
      b.box(k * w * 0.425, y + 0.208, d * 0.39, w * 0.25, 0.068, 0.053, p.trim, null, false);
    }
    b.plate(0, y + 0.27, -0.1, w * 0.64, 0.21, d * 0.68, metal);
    if (guard) {
      b.plate(0, y + 0.37, 0.12, 0.43, 0.15, 0.58, p.paint, [-0.09, 0, 0]);
      b.box(0, y + 0.38, 0.42, 0.3, 0.051, 0.04, p.bright, null, false);
      b.rod([0.03, y + 0.32, 0.29], [0.03, y + 0.32, 0.79], 0.043, 0.069, s.black);
    } else {
      b.cyl(0, y + 0.44, -0.04, 0.49, 0.55, 0.26, s.dark, 10);
      b.plate(0, y + 0.64, -0.12, 0.88, 0.33, 0.75, p.paint);
      for (let k of [-1, 1]) {
        b.rod([k * 0.21, y + 0.65, 0.02], [k * 0.21, y + 0.77, 1.06], 0.075, 0.13, '#647a80');
        b.box(k * 0.21, y + 0.765, 1.02, 0.16, 0.14, 0.13, s.black);
      }
      b.box(0, y + 0.72, 0.27, 0.25, 0.065, 0.044, p.bright, null, false);
    }
  } else {
    b.plate(0, 0.58, 0, 0.81, 0.38, 1.01, s.dark, [-0.08, 0, 0]);
    b.plate(0, 0.77, -0.05, 0.77, 0.22, 0.88, metal, [-0.12, 0, 0]);
    b.plate(0, 0.8, 0.24, 0.53, 0.14, 0.49, p.paint, [-0.08, 0, 0]);
    b.box(0, 0.65, 0.507, 0.41, 0.104, 0.065, p.bright, null, false);
    for (let k of [-1, 1])
      for (let n of [-1, 1]) {
        b.rod([k * 0.27, 0.57, n * 0.2], [k * 0.59, 0.42, n * 0.39], 0.055, 0.09, s.mid);
        b.cyl(k * 0.61, 0.44, n * 0.39, 0.208, 0.148, 0.25, p.paint, 10);
        b.cyl(k * 0.61, 0.295, n * 0.39, 0.151, 0.123, 0.07, p.bright, 10, null, false);
      }
    b.rod([0.12, 0.83, -0.2], [0.14, 1.19, -0.32], 0.015, 0.032, s.gold, 6);
  }
  const hull = b.group(body);
  const a = ring(
    group,
    siege ? 1.18 : 0.69,
    p.paint,
    0.022,
    side === 'player' ? Math.PI * 0.9 : Math.PI * 0.52,
  );
  return { group, body, hull, decal: a, role, height: siege ? 1.47 : 1.03 };
}
function structure(side, core) {
  const p = faction(side),
    group = new T.Group(),
    base = new Builder(),
    r = core ? 2.55 : 1.56;
  shadow(group, r * 1.23, r * 1.31);
  base.cyl(0, 0.125, 0, r * 1.04, r * 1.1, 0.24, '#3b4a55', 8);
  base.cyl(0, 0.269, 0, r * 0.99, r * 1.045, 0.14, '#7a8683', 8);
  base.cyl(0, 0.39, 0, r * 0.91, r * 0.99, 0.15, '#273541', 8);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * TAU) / 8,
      u = Math.sin(a),
      v = Math.cos(a);
    base.plate(u * r * 0.94, 0.298, v * r * 0.94, r * 0.47, 0.108, r * 0.105, i % 2 ? p.paint : s.gold, [
      0,
      a,
      0,
    ]);
    base.plate(u * r * 0.88, 0.46, v * r * 0.88, r * 0.31, 0.08, r * 0.09, p.bright, [0, a, 0], false);
  }
  base.group(group);
  const wall = new Builder(),
    rot = new Builder();
  let body = new T.Group();
  group.add(body);
  if (core) {
    wall.cyl(0, 0.72, 0, 1.82, 2.12, 0.7, s.dark, 8);
    wall.cyl(0, 1.07, 0, 1.54, 1.78, 0.24, s.mid, 8);
    for (let j = 0; j < 4; j++) {
      const a = (j * TAU) / 4,
        u = Math.sin(a),
        v = Math.cos(a);
      wall.plate(u * 1.76, 0.68, v * 1.76, 1.34, 0.53, 0.85, '#546a70', [0, a, 0]);
      wall.plate(u * 1.85, 0.99, v * 1.85, 1.29, 0.13, 0.72, s.light, [0, a, 0]);
      for (let k = -2; k <= 2; k++) {
        wall.plate(u * 1.86 + v * k * 0.2, 1.076, v * 1.86 - u * k * 0.2, 0.1, 0.035, 0.5, s.dark, [0, a, 0]);
      }
      const ang = a + 0.2,
        u1 = Math.sin(ang),
        v1 = Math.cos(ang);
      wall.rod([u1 * 1.46, 0.97, v1 * 1.46], [u1 * 1.49, 1.79, v1 * 1.49], 0.086, 0.086, '#b18b64', 8);
      wall.rod([u1 * 1.49, 1.79, v1 * 1.49], [u1 * 1.1, 2.14, v1 * 1.1], 0.085, 0.085, '#aa8363', 8);
    }
    wall.cyl(0, 2.39, 0, 0.63, 1.07, 2.82, '#2b4550', 12);
    wall.cyl(0, 2.5, 0, 0.56, 0.59, 2.94, p.bright, 12, null, false);
    for (let i = 0; i < 7; i++) {
      let y = 1.26 + i * 0.39,
        rr = 1.18 - i * 0.064;
      wall.cyl(0, y, 0, rr, rr + 0.1, 0.16, s.dark, 12);
      wall.cyl(0, y + 0.088, 0, rr - 0.025, rr, 0.049, p.bright, 12, null, false);
    }
    for (let j = 0; j < 4; j++) {
      let a = ((j + 0.5) * TAU) / 4,
        u = Math.sin(a),
        v = Math.cos(a);
      wall.plate(u * 1.67, 1.21, v * 1.67, 0.84, 1.53, 1.13, s.mid, [0, a, 0]);
      wall.rod([u * 1.82, 0.88, v * 1.82], [u * 1.26, 3.88, v * 1.26], 0.26, 0.43, '#9aa7a2', 6);
      wall.rod([u * 1.96, 1.09, v * 1.96], [u * 1.37, 3.73, v * 1.37], 0.074, 0.13, p.paint, 6);
      wall.rod([u * 1.99, 1.58, v * 1.99], [u * 1.55, 3.4, v * 1.55], 0.044, 0.075, p.bright, 6, false);
      wall.plate(u * 1.29, 3.66, v * 1.29, 0.64, 0.63, 0.74, s.dark, [0, a, 0]);
      const vx = v * 0.15,
        vz = -u * 0.15;
      wall.rod(
        [u * 1.65 + vx, 1.36, v * 1.65 + vz],
        [u * 1.34 + vx, 3.22, v * 1.34 + vz],
        0.035,
        0.061,
        '#354b54',
      );
      wall.plate(u * 1.38, 3.51, v * 1.38, 0.61, 0.16, 0.65, p.paint, [0, a, 0]);
      wall.rod([u * 1.28, 3.85, v * 1.28], [u * 0.98, 4.29, v * 0.98], 0.18, 0.25, s.light, 6);
    }
    wall.cyl(0, 4.22, 0, 1.15, 1.35, 0.28, '#50636a', 8);
    wall.cyl(0, 4.39, 0, 0.77, 1.05, 0.21, s.dark, 8);
    rot.cyl(0, 4.65, 0, 0.34, 0.64, 0.54, p.bright, 6, null, false);
    rot.cyl(0, 4.99, 0, 0.001, 0.345, 0.21, p.trim, 6, null, false);
    rot.hoop(0, 4.6, 0, 0.7, 0.042, p.bright, [0.4, 0, 0.2], false);
  } else {
    wall.cyl(0, 0.77, 0, 1.03, 1.38, 0.68, s.dark, 8);
    for (let j = 0; j < 3; j++) {
      let a = (j * TAU) / 3,
        u = Math.sin(a),
        v = Math.cos(a);
      wall.plate(u * 1.06, 0.67, v * 1.06, 0.61, 0.61, 0.73, s.mid, [0, a, 0]);
      wall.rod([u * 1.18, 0.51, v * 1.18], [u * 0.62, 2.15, v * 0.62], 0.225, 0.294, s.light, 6);
      wall.rod([u * 1.36, 0.7, v * 1.36], [u * 0.85, 2.05, v * 0.85], 0.079, 0.105, p.paint, 6);
      wall.rod([u * 1.34, 0.75, v * 1.34], [u * 1.04, 1.68, v * 1.04], 0.04, 0.048, p.bright, 6, false);
    }
    wall.cyl(0, 1.48, 0, 0.52, 0.78, 1.3, '#324754', 10);
    for (let j = 0; j < 3; j++) {
      wall.cyl(0, 1.3 + j * 0.25, 0, 0.64, 0.67, 0.13, s.mid, 10);
      wall.cyl(0, 1.38 + j * 0.25, 0, 0.57, 0.58, 0.058, p.bright, 10, null, false);
    }
    for (let j = 0; j < 3; j++) {
      const a = ((j + 0.5) * TAU) / 3,
        u = Math.sin(a),
        v = Math.cos(a);
      wall.rod([u * 1.14, 0.52, v * 1.14], [u * 0.89, 1.35, v * 0.89], 0.052, 0.071, '#c6a373');
      wall.rod([u * 0.89, 1.35, v * 0.89], [u * 0.67, 1.56, v * 0.67], 0.052, 0.053, '#c6a373');
      wall.plate(u * 1.03, 0.55, v * 1.03, 0.51, 0.19, 0.69, '#7f8984', [0, a, 0]);
    }
    wall.cyl(0, 2.17, 0, 0.86, 0.68, 0.32, s.dark, 10);
    rot.plate(0, 2.44, -0.13, 1.48, 0.62, 1.52, s.mid);
    rot.plate(0, 2.72, -0.15, 1.39, 0.27, 1.3, p.paint);
    rot.plate(0, 2.89, -0.15, 0.76, 0.13, 0.81, s.light);
    for (let k = -2; k <= 2; k++) rot.plate(k * 0.108, 2.963, -0.2, 0.05, 0.036, 0.47, s.dark);
    rot.box(0, 2.78, 0.48, 0.33, 0.063, 0.045, p.trim, null, false);
    rot.plate(0, 2.59, 0.63, 0.52, 0.28, 0.35, s.black);
    rot.box(0, 2.65, 0.82, 0.29, 0.09, 0.041, p.bright, null, false);
    for (let k of [-1, 1]) {
      rot.plate(k * 0.68, 2.47, 0.18, 0.37, 0.43, 1.01, '#354654');
      rot.rod([k * 0.66, 2.52, 0.3], [k * 0.66, 2.65, 1.33], 0.095, 0.145, s.light, 10);
      rot.rod([k * 0.66, 2.625, 1.11], [k * 0.66, 2.665, 1.47], 0.13, 0.15, s.dark, 8);
      rot.rod([k * 0.66, 2.664, 1.463], [k * 0.66, 2.675, 1.5], 0.075, 0.084, p.bright, 8, false);
    }
    rot.rod([-0.53, 2.66, -0.56], [-0.58, 3.32, -0.69], 0.021, 0.046, s.dark, 6);
    rot.ball(-0.58, 3.32, -0.69, 0.085, 0.09, 0.085, p.bright, null, false);
  }
  wall.group(body);
  const turret = rot.group(body);
  const hot = glow(
    body,
    0,
    core ? 3.33 : 2.4,
    0,
    core ? 3.8 : 1.31,
    core ? 4.6 : 1.35,
    p.bright,
    core ? 0.36 : 0.21,
  );
  if (core) {
    for (let k = 0; k < 4; k++) {
      let a = ((k + 0.28) * TAU) / 4;
      glow(body, Math.sin(a) * 0.85, 2.58, Math.cos(a) * 0.85, 1.33, 2.0, p.bright, 0.38);
    }
  }
  const idplate = textureCanvas(256, 96, (g, w, h) => {
    g.fillStyle = '#223237';
    g.fillRect(0, 0, w, h);
    g.fillStyle = p.trim;
    g.fillRect(5, 8, w - 10, 5);
    g.font = 'bold 46px Headline, Barlow, sans-serif';
    g.fillText(core ? 'C / 01' : 'D / 03', 15, 65);
    g.fillRect(6, 79, w - 12, 3);
    for (let i = 0; i < 10; i++) g.fillRect(171 + i * 6, 23, (i % 3) + 1, 45);
  });
  for (let j = 0; j < (core ? 4 : 2); j++) {
    const a = (j * TAU) / (core ? 4 : 2),
      dist = core ? 2.201 : 0.772,
      h = core ? 0.71 : 2.47;
    const plate = materialPlane(
      core ? body : turret,
      idplate,
      core ? 0.81 : 0.7,
      core ? 0.32 : 0.22,
      Math.sin(a) * dist,
      h,
      Math.cos(a) * dist,
      [0, a, 0],
      { unlit: true },
    );
  }
  const ruins = make(group, (b) => {
    b.cyl(0, 0.61, 0, r * 0.64, r * 0.86, 0.42, '#303741', 7);
    for (let j = 0; j < 8; j++) {
      let a = (j * TAU) / 8,
        u = Math.sin(a),
        v = Math.cos(a),
        t = j % 3;
      b.plate(u * r * 0.57, 0.68 + t * 0.12, v * r * 0.57, 0.52 + t * 0.11, 0.52 + t * 0.18, 0.94, s.dark, [
        0.34 - t * 0.25,
        a,
        0.17 + t * 0.09,
      ]);
      b.rod(
        [u * r * 0.7, 0.62, v * r * 0.7],
        [u * r * (0.62 - t * 0.1), 1 + t * 0.26, v * r * (0.63 + t * 0.05)],
        0.038,
        0.092,
        '#796856',
      );
      if (j % 2) b.plate(u * r * 0.72, 0.67, v * r * 0.72, 0.26, 0.038, 0.12, '#dc835b', [0, a, 0], false);
    }
  });
  ruins.visible = false;
  const burns = make(group, (b) => {
    for (let i = 0; i < 5; i++) {
      const a = i * 0.96 + 0.8,
        r0 = r * 0.79;
      b.plate(
        Math.cos(a) * r0,
        0.84 + (i % 3) * 0.17,
        Math.sin(a) * r0,
        0.47,
        0.12,
        0.15,
        '#ef9855',
        [0, -a, 0.14],
        false,
      );
    }
  });
  burns.visible = false;
  return { group, body, turret, hot, ruins, burns, height: core ? 5.05 : 3.28, core };
}
const proto = new Map();
function cloneModel(template) {
  const model = {},
    nodes = new Map();
  const root = template.group.clone(true);
  function pair(a, b) {
    nodes.set(a, b);
    for (let j = 0; j < a.children.length; j++) pair(a.children[j], b.children[j]);
  }
  pair(template.group, root);
  for (const [k, val] of Object.entries(template)) {
    if (val?.isObject3D) model[k] = nodes.get(val);
    else if (Array.isArray(val))
      model[k] = val.map((v) =>
        Object.fromEntries(Object.entries(v).map(([key, a]) => [key, a?.isObject3D ? nodes.get(a) : a])),
      );
    else model[k] = val;
  }
  return model;
}
const mobileMats = new Map(),
  xrayMats = new Map();
function occlusionPass(model, side) {
  const objects = [];
  model.body.traverse((o) => {
    if (o.isMesh && !o.material.transparent) objects.push(o);
  });
  if (!xrayMats.has(side)) {
    const m = new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color(faction(side).bright) } },
      vertexShader: `varying float edge;
       void main(){vec4 p=modelViewMatrix*vec4(position,1.);
       edge=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))),2.);
       gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform vec3 tint; varying float edge;
       void main(){float band=step(3.,mod(gl_FragCoord.y+gl_FragCoord.x*.34,5.));
       gl_FragColor=vec4(tint,.19+.19*band+.45*edge);
       #include <colorspace_fragment>
       }`,
      depthFunc: T.GreaterDepth,
      depthWrite: false,
      transparent: true,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: T.EqualStencilFunc,
    });
    xrayMats.set(side, m);
  }
  model.xray = [];
  for (const mesh of objects) {
    let original = mesh.material;
    if (!mobileMats.has(original)) {
      const m = original.clone();
      m.onBeforeCompile = original.onBeforeCompile;
      m.stencilWrite = true;
      m.stencilRef = 1;
      m.stencilZPass = T.ReplaceStencilOp;
      mobileMats.set(original, m);
    }
    mesh.material = mobileMats.get(original);
    const over = new T.Mesh(mesh.geometry, xrayMats.get(side));
    over.renderOrder = 6;
    mesh.add(over);
    model.xray.push(over);
  }
}
export function makeUnit(u) {
  const key = [u.kind, u.side, u.role].join('/');
  if (!proto.has(key))
    proto.set(
      key,
      u.kind === 'operative'
        ? operative(u.side)
        : u.kind === 'drone'
          ? drone(u.side, u.role)
          : structure(u.side, u.kind === 'core'),
    );
  const model = cloneModel(proto.get(key));
  if (u.kind === 'operative' || u.kind === 'drone') occlusionPass(model, u.side);
  return model;
}
function shortest(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}
export function animateUnit(m, u, time, dt) {
  const angle = Math.PI * 0.5 - u.facing;
  m.group.position.set(u.x, 0, u.y);
  let state = u.state,
    t = u.stateTime || 0;
  if (u.kind === 'core' || u.kind === 'node') {
    m.body.visible = u.alive;
    m.ruins.visible = !u.alive;
    m.burns.visible = u.alive && u.hp / u.maxHp < 0.62;
    if (u.alive) {
      const target = m.core ? time * 0.55 : angle;
      m.turret.rotation.y += shortest(m.turret.rotation.y, target) * Math.min(1, dt * 10);
      if (!m.core)
        m.turret.position.z =
          (state === 'attack' ? -0.12 * Math.max(0, 1 - t * 6) : 0) * Math.cos(m.turret.rotation.y);
    }
    return;
  }
  if (m.angle === undefined) m.angle = angle;
  m.angle += shortest(m.angle, angle) * Math.min(1, dt * 16);
  m.body.rotation.y = m.angle;
  if (u.kind === 'drone') {
    m.body.visible = u.alive || t < 0.44;
    m.decal.visible = u.alive;
    if (!u.alive) {
      m.body.rotation.z = clamp(t * 3, 0, 1) * 0.96;
      m.body.scale.setScalar(1 - clamp((t - 0.12) / 0.5, 0, 0.9));
      return;
    }
    m.body.rotation.z = 0;
    m.body.scale.setScalar(1);
    m.hull.position.y =
      u.role === 'gunner'
        ? 0.09 * Math.sin(time * 5.4 + u.x * 0.36)
        : state === 'run'
          ? 0.035 * Math.abs(Math.sin(time * 13 + u.y))
          : 0;
    m.hull.rotation.x = state === 'attack' ? -0.13 * Math.max(0, 1 - t * 5) : state === 'run' ? -0.055 : 0;
    return;
  }
  m.field.visible = u.alive && ((u.shield || 0) > 0 || state === 'uplink');
  m.field.rotation.y = time * 1.8;
  m.pulse.visible = u.alive && (state === 'uplink' || state === 'dash');
  m.pulse.scale.set(1.7, 2.4 + Math.sin(time * 7) * 0.85, 1);
  m.decal.visible = u.alive;
  m.body.visible = u.alive || t < 2;
  if (!u.alive) {
    m.body.rotation.z = clamp(t * 3.5, 0, 1) * 1.48;
    m.body.position.y = 0.18 * clamp(t * 3.5, 0, 1);
    return;
  }
  m.body.rotation.z = state === 'hit' ? -0.15 * Math.max(0, 1 - t * 6) : 0;
  m.body.position.y = 0;
  m.walk = (m.walk || 0) + dt * (state === 'run' ? 10.6 : 2.4);
  m.walkWeight =
    (m.walkWeight || 0) + ((state === 'run' ? 1 : 0) - (m.walkWeight || 0)) * Math.min(1, dt * 14);
  const walk = m.walkWeight,
    phase = m.walk,
    swing = Math.sin(phase),
    atk = state === 'attack',
    cast = state === 'cast' || state === 'uplink',
    dash = state === 'dash';
  m.hips.position.y = 0.963 + Math.abs(Math.cos(phase)) * 0.037 * walk;
  m.torso.rotation.set(
    0.09 * walk + 0.34 * (dash ? 1 : 0),
    swing * 0.1 * walk + (atk ? 0.25 : 0),
    swing * 0.035 * walk,
  );
  m.head.rotation.set(Math.sin(time * 1.7) * 0.018, Math.sin(time * 1.16) * 0.037, 0);
  for (const a of m.legs) {
    let w = Math.sin(phase + (a.dir > 0 ? 0 : Math.PI)) * walk;
    a.thigh.rotation.set(-0.07 + w * 0.62, 0, a.dir * 0.036);
    a.shin.rotation.x = 0.11 + Math.max(0, -w) * 0.73;
  }
  for (const a of m.arms) {
    let w = Math.sin(phase + (a.dir > 0 ? 0 : Math.PI)) * walk;
    a.upper.rotation.set(-0.11 - w * 0.48, 0, a.dir * 0.155);
    a.lower.rotation.set(-0.29 - 0.18 * walk, 0, 0);
    if (atk && a.cyber) {
      a.upper.rotation.x = -1.21 + Math.max(0, 1 - t * 7) * 0.19;
      a.lower.rotation.x = -0.38;
      a.upper.rotation.z = -0.065;
    } else if (cast) {
      a.upper.rotation.x = (a.cyber ? -1.47 : -0.76) - 0.09 * Math.sin(time * 11);
      a.upper.rotation.z = a.dir * 0.45;
      a.lower.rotation.x = -0.45;
    } else if (dash) {
      a.upper.rotation.x = 0.79;
      a.lower.rotation.x = -0.68;
    }
  }
}
