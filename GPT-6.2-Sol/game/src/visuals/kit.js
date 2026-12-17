import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BLUE = 0x64f1e1;
export const RED = 0xff655d;
export const TYPE = { kinetic: 0xffd080, tech: 0x75d6ff, override: 0xf78eff };
export const TONE = { player: BLUE, bot: RED };
export const DARK = 0x0b1420;
export const TAU = Math.PI * 2;

export const boxGeo = new THREE.BoxGeometry(1, 1, 1);
export const planeGeo = new THREE.PlaneGeometry(1, 1);
export const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
const beveledBox = (() => {
  const outline = new THREE.Shape();
  outline.moveTo(-.36, -.36);
  outline.lineTo(.36, -.36);
  outline.lineTo(.36, .36);
  outline.lineTo(-.36, .36);
  outline.closePath();
  const geo = new THREE.ExtrudeGeometry(outline, { depth: .72, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: .14, bevelThickness: .14 });
  geo.translate(0, 0, -.36);
  return geo;
})();
const cylinders = new Map();
const rings = new Map();

export function standard(color, metalness = .3, roughness = .61) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}
export function flat(color, params = {}) {
  return new THREE.MeshBasicMaterial({ color, ...params });
}
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
export function group(parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Group();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
export function box(parent, material, x, y, z, w, h, d, bevel = false) {
  const result = mesh(parent, bevel ? beveledBox : boxGeo, material, x, y, z);
  result.scale.set(w, h, d);
  return result;
}
export function ellipsoid(parent, material, x, y, z, w, h, d) {
  const result = mesh(parent, sphereGeo, material, x, y, z);
  result.scale.set(w, h, d);
  return result;
}
export function cyl(parent, material, x, y, z, top, bottom, height, sides = 8) {
  const key = `${top}:${bottom}:${sides}`;
  let geo = cylinders.get(key);
  if (!geo) {
    geo = new THREE.CylinderGeometry(top, bottom, 1, sides);
    cylinders.set(key, geo);
  }
  const result = mesh(parent, geo, material, x, y, z);
  result.scale.y = height;
  return result;
}
export function torus(parent, material, x, y, z, radius, thickness, segments = 48, arc = TAU) {
  const key = `${radius}:${thickness}:${segments}:${arc}`;
  let geo = rings.get(key);
  if (!geo) {
    geo = new THREE.TorusGeometry(radius, thickness, 6, segments, arc);
    rings.set(key, geo);
  }
  return mesh(parent, geo, material, x, y, z);
}
export function groundRing(parent, material, x, y, z, radius, thickness, segments = 48, arc = TAU) {
  const result = torus(parent, material, x, y, z, radius, thickness, segments, arc);
  result.rotation.x = -Math.PI / 2;
  return result;
}
const localUp = new THREE.Vector3(0, 1, 0);
export function bar(parent, material, start, end, width, depth = width, bevel = false) {
  const position = new THREE.Vector3(...start);
  const delta = new THREE.Vector3(...end).sub(position);
  const result = box(parent, material, ...position.addScaledVector(delta, .5).toArray(), width, delta.length(), depth, bevel);
  result.quaternion.setFromUnitVectors(localUp, delta.normalize());
  return result;
}
export function taperedBar(parent, material, start, end, top, bottom, sides = 8) {
  const position = new THREE.Vector3(...start);
  const delta = new THREE.Vector3(...end).sub(position);
  const result = cyl(parent, material, ...position.addScaledVector(delta, .5).toArray(), top, bottom, delta.length(), sides);
  result.quaternion.setFromUnitVectors(localUp, delta.normalize());
  return result;
}
export function polygon(parent, material, points, height, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, -b)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, steps: 1 });
  geometry.rotateX(-Math.PI / 2);
  return mesh(parent, geometry, material, x, y, z);
}
export function decal(parent, material, x, y, z, width, depth) {
  const result = mesh(parent, planeGeo, material, x, y, z);
  result.rotation.x = -Math.PI / 2;
  result.scale.set(width, depth, 1);
  return result;
}

export function bake(input, parent) {
  input.updateMatrixWorld(true);
  const skip = new THREE.Matrix4().copy(input.matrixWorld).invert();
  const batches = new Map();
  input.traverse(object => {
    if (!object.isMesh) return;
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(skip, object.matrixWorld));
    if (!batches.has(object.material)) batches.set(object.material, []);
    batches.get(object.material).push(geometry);
  });
  for (const [material, geometries] of batches) {
    mesh(parent, mergeGeometries(geometries), material);
    for (const geometry of geometries) geometry.dispose();
  }
}

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let out = Math.imul(seed ^ seed >>> 15, 1 | seed);
    out = out + Math.imul(out ^ out >>> 7, 61 | out) ^ out;
    return ((out ^ out >>> 14) >>> 0) / 4294967296;
  };
}
export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
let halo;
export function haloTexture() {
  if (!halo) {
    halo = canvasTexture(64, 64, (ctx, w, h) => {
      const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gradient.addColorStop(0, 'rgba(255,255,255,.9)');
      gradient.addColorStop(.17, 'rgba(255,255,255,.54)');
      gradient.addColorStop(.4, 'rgba(255,255,255,.22)');
      gradient.addColorStop(.73, 'rgba(255,255,255,.045)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return halo;
}
let softShadow;
export function shadowMaterial() {
  if (!softShadow) {
    softShadow = new THREE.MeshBasicMaterial({ color: 0x00060e, map: haloTexture(), transparent: true, opacity: .84, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  }
  return softShadow;
}
export function glowMaterial(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, map: haloTexture(), opacity, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: true });
}
export function flare(parent, color, x, y, z, size, opacity = .65) {
  const object = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color, opacity, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  object.position.set(x, y, z);
  object.scale.set(size, size, 1);
  parent.add(object);
  return object;
}
