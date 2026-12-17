// NAHT — model baking.
// The untextured hard-surface models (Drones, structures, props) arrive as dozens of small meshes with plain PBR
// materials. Baking merges them into one geometry per model (plus one per moving part) and stores the material
// values per vertex: base colour in 'color', metalness/roughness in 'aMR', emissive colour in 'aEmit'.
// One shared shader then draws a whole model in a single call and can tint the glowing parts per sector.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function makeBakedMaterial(opts = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 });
  const u = {
    uTint: { value: new THREE.Color(opts.tint === undefined ? 0xffffff : opts.tint) },
    uEmit: { value: opts.emit === undefined ? 1 : opts.emit },
    uReplace: { value: opts.replace ? 1 : 0 },
    uGlow: { value: 1 },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uBody: { value: opts.body ? new THREE.Color(opts.body[0], opts.body[1], opts.body[2]) : new THREE.Color(1, 1, 1) }
  };
  mat.userData.u = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMR;\nattribute vec3 aEmit;\nvarying vec2 vMR;\nvarying vec3 vEmit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR = aMR;\nvEmit = aEmit;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint;\nuniform float uEmit;\nuniform float uReplace;\nuniform float uGlow;\nuniform vec3 uFlash;\nuniform vec3 uBody;\nvarying vec2 vMR;\nvarying vec3 vEmit;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uBody;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vMR.y;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vMR.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat emitI = max(vEmit.r, max(vEmit.g, vEmit.b));\nemitI = emitI > 0.001 ? clamp(emitI, 0.55, 1.5) : 0.0;\ntotalEmissiveRadiance += mix(vEmit * uTint, uTint * emitI, uReplace) * (uEmit * uGlow) + uFlash;');
  };
  mat.customProgramCacheKey = () => 'naht-baked-3';
  return mat;
}

function bakeGeometry(mesh, toLocal) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  g.applyMatrix4(toLocal);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const col = new Float32Array(n * 3), mr = new Float32Array(n * 2), em = new Float32Array(n * 3);
  const c = mat.color || new THREE.Color(1, 1, 1);
  const e = mat.emissive || new THREE.Color(0, 0, 0);
  const ei = mat.emissiveIntensity === undefined ? 1 : mat.emissiveIntensity;
  const metal = mat.metalness === undefined ? 0 : mat.metalness;
  const rough = mat.roughness === undefined ? 1 : mat.roughness;
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    mr[i * 2] = metal; mr[i * 2 + 1] = rough;
    em[i * 3] = e.r * ei; em[i * 3 + 1] = e.g * ei; em[i * 3 + 2] = e.b * ei;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMR', new THREE.BufferAttribute(mr, 2));
  g.setAttribute('aEmit', new THREE.BufferAttribute(em, 3));
  g.clearGroups();
  return g;
}

// partSpecs: [{ name, match: RegExp | (node) => boolean, pivot?: 'center' }]
export function bakeModel(root, partSpecs = []) {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const specs = [];
  for (const s of partSpecs) {
    let node = null;
    root.traverse((o) => { if (!node && o !== root && (s.match instanceof RegExp ? s.match.test(o.name) : s.match(o))) node = o; });
    if (node) specs.push(Object.assign({}, s, { node }));
  }
  const body = [];
  const parts = new Map(specs.map((s) => [s.name, { spec: s, geos: [] }]));
  const toLocal = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let spec = null;
    for (let p = o; p && p !== root; p = p.parent) {
      spec = specs.find((s) => s.node === p) || null;
      if (spec) break;
    }
    toLocal.copy(rootInv).multiply(o.matrixWorld);
    if (spec) toLocal.premultiply(new THREE.Matrix4().copy(spec.node.matrixWorld).invert());
    const g = bakeGeometry(o, toLocal);
    (spec ? parts.get(spec.name).geos : body).push(g);
  });
  const merge = (list) => (list.length ? mergeGeometries(list, false) : null);
  const box = new THREE.Box3();
  const out = { body: merge(body), parts: [], box };
  if (out.body) { out.body.computeBoundingBox(); box.union(out.body.boundingBox); }
  for (const { spec, geos } of parts.values()) {
    const geometry = merge(geos);
    if (!geometry) continue;
    geometry.computeBoundingBox();
    const pivot = new THREE.Vector3().setFromMatrixPosition(spec.node.matrixWorld).applyMatrix4(rootInv);
    if (spec.pivot === 'center') {
      const c = geometry.boundingBox.getCenter(new THREE.Vector3());
      geometry.translate(-c.x, -c.y, -c.z);
      pivot.add(c.applyMatrix4(new THREE.Matrix4().extractRotation(spec.node.matrixWorld)));
    }
    geometry.computeBoundingSphere();
    out.parts.push({ name: spec.name, spec, geometry, pivot, box: geometry.boundingBox.clone().translate(pivot) });
    box.union(geometry.boundingBox.clone().translate(pivot));
  }
  return out;
}

// Which nodes stay separate so the game can animate them.
export const MODEL_PARTS = {
  drone_wasp: [
    { name: 'rotor0', match: /^rotor0$/ }, { name: 'rotor1', match: /^rotor1$/ },
    { name: 'rotor2', match: /^rotor2$/ }, { name: 'rotor3', match: /^rotor3$/ }
  ],
  drone_gunner: [
    { name: 'rotor0', match: /^rotor0$/ }, { name: 'rotor1', match: /^rotor1$/ },
    { name: 'gun', match: /^gun$/ }
  ],
  drone_breaker: [
    { name: 'drill', match: /^ram_drill$/, pivot: 'center' }
  ],
  defense_node: [
    { name: 'head', match: /^head$/ }
  ],
  core: [
    { name: 'gyro', match: /^crown_gyro$/, pivot: 'center' },
    { name: 'ring', match: /^crown_ring$/, pivot: 'center' },
    { name: 'sphere', match: /^crown_sphere$/, pivot: 'center' }
  ]
};

export function isEmissiveMaterial(mat) {
  if (!mat) return false;
  if (/emit/i.test(mat.name || '')) return true;
  const e = mat.emissive;
  return !!e && (e.r + e.g + e.b) > 0.02 && (mat.emissiveIntensity === undefined || mat.emissiveIntensity > 0);
}
