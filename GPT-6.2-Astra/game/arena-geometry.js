import * as T from 'three';

export const cyan = { paint: '#278c91', bright: '#64ffea', trim: '#c7f8e6', dark: '#194a50' };
export const red = { paint: '#b24c36', bright: '#ff7756', trim: '#ffe2a5', dark: '#583a39' };
export const steel = {
  black: '#1c2735',
  dark: '#334353',
  mid: '#536776',
  light: '#92a39f',
  silver: '#b8c3be',
  gold: '#c69a58',
};
export const faction = (side) => (side === 'player' ? cyan : red);
export const clamp = (v, l, h) => Math.min(h, Math.max(l, v));
export function seeded(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const geometries = new Map();
function cached(key, create) {
  if (!geometries.has(key)) geometries.set(key, create());
  return geometries.get(key);
}
function clippedBox(cut, bevel) {
  const out = [],
    ring = (scale, y) => {
      const r = 0.5,
        k = cut;
      return [
        [r - k, r],
        [-r + k, r],
        [-r, r - k],
        [-r, -r + k],
        [-r + k, -r],
        [r - k, -r],
        [r, -r + k],
        [r, r - k],
      ].map(([x, z]) => [x * scale, y, z * scale]);
    };
  const layers = [ring(0.91, -0.5), ring(1, -0.5 + bevel), ring(1, 0.5 - bevel), ring(0.91, 0.5)];
  const tri = (a, b, c) => out.push(...a, ...b, ...c);
  for (let i = 0; i < 8; i++) {
    let j = (i + 1) % 8;
    tri([0, 0.5, 0], layers[3][j], layers[3][i]);
    tri([0, -0.5, 0], layers[0][i], layers[0][j]);
    for (let h = 0; h < 3; h++) {
      let a = layers[h],
        b = layers[h + 1];
      tri(a[i], b[j], a[j]);
      tri(a[i], b[i], b[j]);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(out, 3));
  geo.computeVertexNormals();
  return geo;
}
const cube = cached('cube', () => new T.BoxGeometry(1, 1, 1));
const V = new T.Vector3(),
  W = new T.Vector3(),
  N = new T.Vector3(),
  P = new T.Vector3(),
  S = new T.Vector3(),
  E = new T.Euler(),
  Q = new T.Quaternion(),
  M = new T.Matrix4(),
  NM = new T.Matrix3(),
  C = new T.Color();
const up = new T.Vector3(0, 1, 0);
const mat = new T.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.72,
  metalness: 0.24,
  vertexColors: true,
});
// World-space grain and rolled marks follow each manufactured component.
mat.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 vFinish;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vFinish=(modelMatrix*vec4(position,1.)).xyz;',
    );
  shader.fragmentShader =
    'varying vec3 vFinish;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    vec3 k=vFinish;
    float grain=fract(sin(dot(floor(k*46.),vec3(16.39,83.55,44.71)))*4784.18);
    float grain2=fract(sin(dot(floor(k*11.),vec3(55.7,72.21,21.6)))*8342.41);
    float swarf=smoothstep(.95,.995,fract(k.y*19.+k.x*.089+sin(k.z*.71)*.06))*smoothstep(.62,.88,grain2);
    float oxidation=.5+.5*sin(k.x*1.7+k.z*3.1+sin(k.x*3.3+k.y*4.2)*1.65);
    diffuseColor.rgb *= .86+.18*grain+.1*oxidation;
    diffuseColor.rgb += vec3(.045,.051,.045)*swarf;
  `,
    );
};
const hot = new T.MeshBasicMaterial({ vertexColors: true });
for (const m of [mat, hot]) {
  m.stencilWrite = true;
  m.stencilRef = 0;
  m.stencilZPass = T.ReplaceStencilOp;
}
const colorCache = new Map();
const clr = (v) => {
  if (!colorCache.has(v)) colorCache.set(v, new T.Color(v));
  return colorCache.get(v);
};
export class Builder {
  constructor() {
    this.buf = [
      { p: [], n: [], c: [], i: [] },
      { p: [], n: [], c: [], i: [] },
    ];
  }
  shape(geo, color, pos, size, rot = null, lit = true) {
    const data = this.buf[lit ? 0 : 1],
      g = geo.attributes.position,
      n = geo.attributes.normal,
      col = clr(color);
    const index = data.p.length / 3,
      idx = geo.index;
    P.fromArray(pos);
    S.fromArray(size);
    if (rot?.isQuaternion) Q.copy(rot);
    else Q.setFromEuler(E.set(...(rot || [0, 0, 0])));
    M.compose(P, Q, S);
    NM.getNormalMatrix(M);
    for (let i = 0; i < g.count; i++) {
      V.fromBufferAttribute(g, i).applyMatrix4(M);
      N.fromBufferAttribute(n, i).applyNormalMatrix(NM);
      data.p.push(V.x, V.y, V.z);
      data.n.push(N.x, N.y, N.z);
      data.c.push(col.r, col.g, col.b);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) data.i.push(index + idx.getX(i));
    } else {
      for (let i = 0; i < g.count; i++) data.i.push(index + i);
    }
  }
  box(x, y, z, w, h, d, c, rot = null, lit = true) {
    this.shape(cube, c, [x, y, z], [w, h, d], rot, lit);
  }
  plate(x, y, z, w, h, d, c, rot = null, lit = true, cut = 0.16) {
    this.shape(
      cached('clip' + cut, () => clippedBox(cut, 0.13)),
      c,
      [x, y, z],
      [w, h, d],
      rot,
      lit,
    );
  }
  cyl(x, y, z, rt, rb, h, c, n = 12, rot = null, lit = true) {
    const ratio = rb ? rt / rb : 1,
      r = rb || rt;
    this.shape(
      cached('cyl' + ratio + '_' + n, () => new T.CylinderGeometry(ratio, 1, 1, n)),
      c,
      [x, y, z],
      [r, h, r],
      rot,
      lit,
    );
  }
  ball(x, y, z, w, h, d, c, rot = null, lit = true) {
    this.shape(
      cached('sphere', () => new T.SphereGeometry(0.5, 10, 8)),
      c,
      [x, y, z],
      [w, h, d],
      rot,
      lit,
    );
  }
  rod(a, b, rt, rb, c, n = 8, lit = true) {
    W.fromArray(b).sub(V.fromArray(a));
    const length = W.length();
    if (length < 0.0001) return;
    const q = new T.Quaternion().setFromUnitVectors(up, W.multiplyScalar(1 / length));
    this.cyl((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5, rt, rb, length, c, n, q, lit);
  }
  hoop(x, y, z, r, t, c, rot = null, lit = true, arc = Math.PI * 2) {
    const geo = cached('ring' + arc + '_' + t / r, () => new T.TorusGeometry(1, t / r, 5, 48, arc));
    this.shape(geo, c, [x, y, z], [r, r, r], rot || [-Math.PI / 2, 0, 0], lit);
  }
  group(parent = null, shadows = true) {
    const group = new T.Group();
    this.buf.forEach((data, i) => {
      if (!data.i.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(data.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(data.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(data.c, 3));
      g.setIndex(data.i);
      g.computeBoundingSphere();
      const mesh = new T.Mesh(g, i ? hot : mat);
      mesh.castShadow = shadows && !i;
      mesh.receiveShadow = !i;
      group.add(mesh);
    });
    if (parent) parent.add(group);
    return group;
  }
}
export function textureCanvas(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
const glowTexture = () =>
  cached('glowtexture', () =>
    textureCanvas(96, 96, (g) => {
      const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.11, 'rgba(255,255,255,.8)');
      grad.addColorStop(0.24, 'rgba(255,255,255,.35)');
      grad.addColorStop(0.52, 'rgba(255,255,255,.09)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 96, 96);
    }),
  );
export function glow(parent, x, y, z, w, h, color, opacity = 0.65) {
  const mat = new T.SpriteMaterial({
    map: glowTexture(),
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  });
  const s = new T.Sprite(mat);
  s.position.set(x, y, z);
  s.scale.set(w, h, 1);
  parent.add(s);
  return s;
}
export function materialPlane(parent, map, w, h, x, y, z, angles, opts = {}) {
  const m = new (opts.unlit ? T.MeshBasicMaterial : T.MeshStandardMaterial)({
    map,
    transparent: !!opts.transparent,
    depthWrite: !opts.transparent,
    side: T.DoubleSide,
    ...(opts.unlit ? {} : { roughness: 0.8, metalness: 0.1 }),
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(...angles);
  mesh.receiveShadow = !opts.unlit;
  parent.add(mesh);
  return mesh;
}
export function shadow(parent, rx, rz) {
  const tex = cached('contact', () =>
    textureCanvas(96, 96, (g) => {
      const grad = g.createRadialGradient(48, 48, 4, 48, 48, 46);
      grad.addColorStop(0, 'rgba(8,16,25,.77)');
      grad.addColorStop(0.48, 'rgba(10,19,28,.58)');
      grad.addColorStop(1, 'rgba(8,19,28,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 96, 96);
    }),
  );
  const m = materialPlane(parent, tex, rx * 2, rz * 2, 0, 0.037, 0, [-Math.PI / 2, 0, 0], {
    unlit: true,
    transparent: true,
  });
  m.renderOrder = 1;
  return m;
}
