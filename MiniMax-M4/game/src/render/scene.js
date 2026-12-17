// NAHT — the 3D view: renderer, camera, lights, post-processing and the static world
// (lane deck, bases, borders, props, city backdrop, sky, rain).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP, TEAM_PLAYER, TEAM_BOT } from '../config.js';
import { mulberry32 } from '../sim/rng.js';
import { TEAM_HEX } from './palette.js';
import { bakeModel, makeBakedMaterial, MODEL_PARTS } from './models.js';

const FOG = 0x060a13;
const deg = (d) => (d * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (v, lo, hi) => { const r = hi - lo; return lo + ((((v - lo) % r) + r) % r); };
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function glowTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function bandTexture() {
  return canvasTexture(8, 64, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function chevronTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 13;
    g.lineJoin = 'miter';
    for (const off of [-18, 22]) {
      g.beginPath();
      g.moveTo(44 + off, 22);
      g.lineTo(80 + off, 64);
      g.lineTo(44 + off, 106);
      g.stroke();
    }
  });
}

// Keeps only the bright window pixels of a facade texture so the windows glow and the walls stay dark.
function windowMask(image) {
  const c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0);
  const src = g.getImageData(0, 0, c.width, c.height);
  const d = src.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    const lum = (r * 0.3 + gg * 0.55 + b * 0.15) / 255;
    const k = clamp((lum - 0.34) / 0.3, 0, 1);
    d[i] = r * k; d[i + 1] = gg * k; d[i + 2] = b * k;
  }
  g.putImageData(src, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class SceneView {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.assets = assets;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(FOG);
    this.scene.fog = new THREE.FogExp2(FOG, 0.0056);
    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 1400);
    this.cam = {
      focus: new THREE.Vector3(-MAP.spawnX, 0, 0), target: new THREE.Vector3(-MAP.spawnX, 0, 0),
      zoom: 0.25, locked: true, shake: 0, intro: null, rate: 9
    };
    this.time = 0;
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();
    this.stats = { calls: 0, triangles: 0 };

    this.baked = {};
    for (const name of Object.keys(assets.models)) {
      if (name === 'operative') continue;
      this.baked[name] = bakeModel(assets.models[name].scene, MODEL_PARTS[name] || []);
    }
    this.neutralMat = makeBakedMaterial({ tint: 0xffffff, emit: 0.9 });
    this.teamMats = [0, 1].map((team) => makeBakedMaterial({
      tint: TEAM_HEX[team], replace: true, emit: 1.25,
      body: team === TEAM_PLAYER ? [0.8, 1.0, 1.28] : [1.3, 0.97, 0.72]
    }));
    this.wreckMat = makeBakedMaterial({ tint: 0x000000, emit: 0 });

    this.buildEnvMap();
    this.buildLights();
    this.buildGround();
    this.buildLane();
    this.buildBases();
    this.buildProps();
    this.buildCity();
    this.buildSky();
    this.buildRain();
    this.buildComposer();
    this.resize();
    this.placeCamera(0);
  }

  teamMaterial(team) { return this.teamMats[team]; }

  // ------------------------------------------------------------------ environment map
  buildEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          top: { value: new THREE.Color(0x0a1424) }, mid: { value: new THREE.Color(0x1d2c4a) }, bot: { value: new THREE.Color(0x05070b) }
        },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vDir; void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bot, pow(-h, 0.5)); gl_FragColor = vec4(c, 1.0); }'
      })
    );
    env.add(dome);
    const card = (hex, mult, x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(mult), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    card(TEAM_HEX[TEAM_PLAYER], 3.5, -42, 10, 0, 34, 14);
    card(TEAM_HEX[TEAM_BOT], 3.5, 42, 10, 0, 34, 14);
    card(0xbfd4ff, 2.6, 0, 46, 0, 44, 44);
    card(0xff4fa0, 1.4, 0, 7, -46, 56, 5);
    card(0x6f8cff, 1.2, 0, 7, 46, 56, 5);
    this.scene.environment = pmrem.fromScene(env, 0.035).texture;
    this.scene.environmentIntensity = 1.0;
    pmrem.dispose();
  }

  // ------------------------------------------------------------------ lights
  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x9db8ff, 0x15131c, 0.85));
    const moon = new THREE.DirectionalLight(0xcfdcff, 1.9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera;
    sc.left = -46; sc.right = 46; sc.top = 36; sc.bottom = -36; sc.near = 1; sc.far = 220;
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.04;
    this.scene.add(moon, moon.target);
    this.moon = moon;
    this.moonOffset = new THREE.Vector3(-0.36, 1, -0.46).normalize().multiplyScalar(90);
    // Structures light their surroundings with flat glow decals instead of point lights: no per-pixel light cost.
  }

  // ------------------------------------------------------------------ ground and lane
  buildGround() {
    const T = this.assets.textures;
    const tex = T.ground_asphalt;
    tex.repeat.set(64, 26);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(512, 208),
      new THREE.MeshStandardMaterial({ map: tex, color: 0x8d98a8, roughness: 0.42, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const walkTex = tex.clone();
    walkTex.repeat.set(23, 1);
    walkTex.needsUpdate = true;
    const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, color: 0xa3adbb, roughness: 0.55, metalness: 0.05 });
    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(206, 0.24, 10), walkMat);
      walk.position.set(0, 0.08, side * 16.9);
      walk.receiveShadow = true;
      this.scene.add(walk);
    }
  }

  buildLane() {
    const T = this.assets.textures;
    const tex = T.ground_lane;
    tex.repeat.set(206 / 9, 23 / 9);
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(206, 23),
      new THREE.MeshStandardMaterial({ map: tex, color: 0xaab6c6, roughness: 0.5, metalness: 0.55 })
    );
    lane.rotation.x = -Math.PI / 2;
    lane.receiveShadow = true;
    this.scene.add(lane);

    const band = bandTexture();
    const glow = glowTexture();
    this.glowTex = glow;
    const flat = (mesh, y) => { mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; return mesh; };
    const additive = (map, color, opacity = 1) => new THREE.MeshBasicMaterial({
      map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending
    });

    // border strips: each half of the lane glows in its sector colour
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      const color = new THREE.Color(TEAM_HEX[team]);
      for (const side of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(100, 0.1, 0.16), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.3) }));
        strip.position.set(dir * 50, 0.07, side * 11.5);
        this.scene.add(strip);
        const spill = flat(new THREE.Mesh(new THREE.PlaneGeometry(100, 2.6), additive(band, color.clone().multiplyScalar(0.28))), 0.02);
        spill.position.x = dir * 50;
        spill.position.z = side * 10.7;
        this.scene.add(spill);
      }
    }

    // the seam: a line down the middle of the canal that changes colour where the sectors meet
    const seamGeo = new THREE.PlaneGeometry(144, 0.14, 48, 1);
    const colors = new Float32Array(seamGeo.attributes.position.count * 3);
    const c0 = new THREE.Color(TEAM_HEX[TEAM_PLAYER]), c1 = new THREE.Color(TEAM_HEX[TEAM_BOT]), white = new THREE.Color(0xffffff);
    for (let i = 0; i < seamGeo.attributes.position.count; i++) {
      const x = seamGeo.attributes.position.getX(i) / 72;
      const c = x < 0 ? c0.clone().lerp(white, Math.pow(1 + x, 6)) : c1.clone().lerp(white, Math.pow(1 - x, 6));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    seamGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.scene.add(flat(new THREE.Mesh(seamGeo, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.3, 1.3) })), 0.022));
    const seamGlow = flat(new THREE.Mesh(new THREE.PlaneGeometry(144, 0.7), additive(band, new THREE.Color(0.7, 0.75, 1.0), 0.14)), 0.018);
    this.scene.add(seamGlow);

    // centre emblem where the two sectors meet
    const emblem = canvasTexture(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 5;
      g.beginPath(); g.arc(w / 2, h / 2, 104, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 2;
      g.beginPath(); g.arc(w / 2, h / 2, 88, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r0 = i % 6 === 0 ? 70 : 96;
        g.beginPath();
        g.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
        g.lineTo(w / 2 + Math.cos(a) * 104, h / 2 + Math.sin(a) * 104);
        g.stroke();
      }
    });
    const mark = flat(new THREE.Mesh(new THREE.PlaneGeometry(7, 7), additive(emblem, new THREE.Color(0.75, 0.82, 1.0), 0.3)), 0.024);
    this.scene.add(mark);

    // direction chevrons on both halves
    const chev = chevronTexture();
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      const color = new THREE.Color(TEAM_HEX[team]).multiplyScalar(0.5);
      for (const x of [12, 34, 54]) {
        for (const z of [-7.2, 7.2]) {
          const m = flat(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), additive(chev, color, 0.5)), 0.02);
          m.position.x = dir * x;
          m.position.z = z;
          if (team === TEAM_BOT) m.rotation.z = Math.PI;
          this.scene.add(m);
        }
      }
    }
  }

  buildBases() {
    const T = this.assets.textures;
    const baseTex = T.ground_base;
    baseTex.repeat.set(31 / 6, 31 / 6);
    const ringGeo = new THREE.RingGeometry(15.25, 15.6, 96);
    const innerGeo = new THREE.RingGeometry(4.3, 4.45, 64);
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      const color = new THREE.Color(TEAM_HEX[team]);
      const tint = new THREE.Color(0x8a94a4).lerp(color, 0.22);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(15.5, 96),
        new THREE.MeshStandardMaterial({ map: baseTex, color: tint, roughness: 0.5, metalness: 0.5 })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(dir * 84, 0.012, 0);
      disc.receiveShadow = true;
      this.scene.add(disc);
      for (const [geo, y, mult] of [[ringGeo, 0.03, 1.3], [innerGeo, 0.03, 1.1]]) {
        const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(mult) }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(dir * 84, y, 0);
        this.scene.add(ring);
      }
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 34),
        new THREE.MeshBasicMaterial({ map: this.glowTex, color: color.clone().multiplyScalar(0.05), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(dir * 84, 0.02, 0);
      this.scene.add(pool);
      const poolColor = color.clone().multiplyScalar(0.1);
      for (const [x, z, size] of [[MAP.outerX, MAP.nodeZ, 15], [MAP.middleX, MAP.nodeZ, 15], [MAP.innerX, MAP.nodeZ, 15], [MAP.coreX, 0, 24]]) {
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(size, size),
          new THREE.MeshBasicMaterial({ map: this.glowTex, color: poolColor, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        glow.rotation.x = -Math.PI / 2;
        glow.position.set(dir * x, 0.026, dir * z);
        this.scene.add(glow);
      }
    }
  }

  // ------------------------------------------------------------------ props
  buildProps() {
    const rng = mulberry32(7741);
    const groups = { prop_barrier: [[], []], prop_lamp: [], prop_pylon: [[], []], prop_container: [], prop_crate: [], prop_vent: [], prop_antenna: [] };
    for (let x = -96; x <= 96; x += 4) {
      const half = x < 0 ? 0 : 1;
      groups.prop_barrier[half].push({ x, z: -12.35, r: 0, s: 1 });
      groups.prop_barrier[half].push({ x, z: 12.35, r: Math.PI, s: 1 });
    }
    for (let x = -91, i = 0; x <= 91; x += 14, i++) {
      groups.prop_lamp.push({ x, z: -13.6, r: 0, s: 1 });
      groups.prop_lamp.push({ x: x + 7 > 91 ? x - 7 : x + 7, z: 14.2, r: Math.PI, s: 1 });
    }
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      for (const x of [MAP.outerX, MAP.middleX, MAP.innerX]) {
        groups.prop_pylon[team].push({ x: dir * (x + 5.5), z: -13.5, r: 0, s: 1 });
        groups.prop_pylon[team].push({ x: dir * (x - 5.5), z: 13.8, r: Math.PI, s: 1 });
      }
    }
    for (let x = -88; x <= 88; x += 21) {
      const n = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        const px = x + (rng() - 0.5) * 6;
        const pz = -16.6 - rng() * 4.2;
        groups.prop_container.push({ x: px, z: pz, r: (rng() - 0.5) * 0.5 + (rng() < 0.3 ? Math.PI / 2 : 0), s: 1 });
        if (rng() < 0.35) groups.prop_container.push({ x: px + (rng() - 0.5), z: pz, r: (rng() - 0.5) * 0.3, s: 1, y: 2.42 });
      }
      groups.prop_container.push({ x: x + 9 + rng() * 3, z: 18.5 + rng() * 3.5, r: (rng() - 0.5) * 0.6, s: 1 });
      for (let i = 0; i < 3; i++) {
        groups.prop_crate.push({ x: x + 5 + rng() * 9, z: -13.4 - rng() * 2.4, r: rng() * Math.PI, s: 1 });
        if (rng() < 0.6) groups.prop_crate.push({ x: x + 3 + rng() * 9, z: 13.5 + rng() * 2.2, r: rng() * Math.PI, s: 1 });
      }
      if (rng() < 0.75) groups.prop_vent.push({ x: x + 11 + rng() * 5, z: -14.3 - rng() * 1.6, r: (rng() - 0.5) * 0.4, s: 1 });
      if (rng() < 0.5) groups.prop_vent.push({ x: x + 2 + rng() * 6, z: 14.4 + rng() * 1.4, r: (rng() - 0.5) * 0.4, s: 1 });
    }
    for (const x of [-78, -40, -6, 30, 70]) groups.prop_antenna.push({ x, z: -21.5 - rng() * 2, r: rng() * 6.28, s: 1 });
    for (const x of [-60, 8, 52]) groups.prop_antenna.push({ x, z: 21 + rng() * 2, r: rng() * 6.28, s: 1 });

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const place = (list, baked, material, shadow = true) => {
      if (!baked || !baked.body || !list.length) return;
      const mesh = new THREE.InstancedMesh(baked.body, material, list.length);
      list.forEach((it, i) => {
        q.setFromAxisAngle(yAxis, it.r || 0);
        p.set(it.x, it.y || 0, it.z);
        s.setScalar(it.s || 1);
        mesh.setMatrixAt(i, m4.compose(p, q, s));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    };
    const B = this.baked;
    place(groups.prop_barrier[0], B.prop_barrier, this.teamMats[0]);
    place(groups.prop_barrier[1], B.prop_barrier, this.teamMats[1]);
    place(groups.prop_pylon[0], B.prop_pylon, this.teamMats[0]);
    place(groups.prop_pylon[1], B.prop_pylon, this.teamMats[1]);
    place(groups.prop_lamp, B.prop_lamp, this.neutralMat);
    place(groups.prop_container, B.prop_container, this.neutralMat);
    place(groups.prop_crate, B.prop_crate, this.neutralMat);
    place(groups.prop_vent, B.prop_vent, this.neutralMat);
    place(groups.prop_antenna, B.prop_antenna, this.neutralMat);

    // light pools under the lamps
    const pools = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.glowTex, color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }),
      groups.prop_lamp.length
    );
    const warm = new THREE.Color(0xffe2b8);
    groups.prop_lamp.forEach((it, i) => {
      q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      p.set(it.x, 0.2, it.z + (it.r === 0 ? 2.2 : -2.2));
      s.set(13, 13, 1);
      pools.setMatrixAt(i, m4.compose(p, q, s));
      pools.setColorAt(i, warm);
    });
    pools.instanceMatrix.needsUpdate = true;
    pools.frustumCulled = false;
    this.scene.add(pools);
  }

  // ------------------------------------------------------------------ city backdrop
  buildCity() {
    const T = this.assets.textures;
    const rng = mulberry32(991);
    const row = (tex, zMin, zMax, hMin, hMax, x0, x1) => {
      const geos = [];
      let x = x0;
      while (x < x1) {
        const w = 12 + rng() * 18, d = 10 + rng() * 10, h = hMin + rng() * (hMax - hMin);
        const z = zMin + rng() * (zMax - zMin);
        const g = new THREE.BoxGeometry(w, h, d);
        const uv = g.attributes.uv, pos = g.attributes.position, nor = g.attributes.normal;
        const uo = Math.floor(rng() * 4) * 0.25;
        for (let i = 0; i < uv.count; i++) {
          const ny = Math.abs(nor.getY(i));
          if (ny > 0.5) uv.setXY(i, 0.01, 0.99);
          else if (Math.abs(nor.getZ(i)) > 0.5) uv.setXY(i, uo + (pos.getX(i) + x) / 26, (pos.getY(i) + h / 2) / 52);
          else uv.setXY(i, uo + (pos.getZ(i) + z) / 26, (pos.getY(i) + h / 2) / 52);
        }
        g.translate(x + w / 2, h / 2 - 0.5, z);
        geos.push(g);
        x += w + 1.2 + rng() * 5;
      }
      const geo = mergeGeometries(geos, false);
      const mask = windowMask(tex.image);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: mask, emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.82, metalness: 0.1, color: 0x9aa6b8
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    };
    row(T.facade_a, -27, -36, 16, 40, -150, 150);
    row(T.facade_b, -40, -54, 34, 80, -170, 170);
    row(T.facade_b, -62, -84, 60, 130, -200, 200);
    row(T.facade_a, 30, 44, 10, 15, -150, 150);

    // end walls close the canal behind both Cores
    const panel = T.barrier_panel;
    panel.repeat.set(9, 2);
    for (const team of [TEAM_PLAYER, TEAM_BOT]) {
      const dir = team === TEAM_PLAYER ? -1 : 1;
      const color = new THREE.Color(TEAM_HEX[team]);
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(5, 15, 58),
        new THREE.MeshStandardMaterial({ map: panel, color: 0x8f99a8, roughness: 0.6, metalness: 0.45 })
      );
      wall.position.set(dir * 104, 7.4, 0);
      wall.receiveShadow = true;
      this.scene.add(wall);
      for (const y of [2.2, 6.4, 10.6]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 46), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.6) }));
        bar.position.set(dir * 101.4, y, 0);
        this.scene.add(bar);
      }
    }
  }

  buildSky() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color(0x02040a) }, hor: { value: new THREE.Color(0x16233f) } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vDir; void main(){ float h = clamp(vDir.y, 0.0, 1.0); gl_FragColor = vec4(mix(hor, top, pow(h, 0.45)), 1.0); }'
      })
    );
    sky.renderOrder = -10;
    this.scene.add(sky);
    const tex = this.assets.textures.skyline;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(520, 520, 210, 96, 1, true),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, color: 0x93a4c8, transparent: true, depthWrite: false })
    );
    cyl.position.y = 96;
    cyl.renderOrder = -9;
    this.scene.add(cyl);
  }

  buildRain() {
    const n = 1500;
    this.rainSeeds = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.rainSeeds[i * 3] = (Math.random() - 0.5) * 110;
      this.rainSeeds[i * 3 + 1] = Math.random() * 36;
      this.rainSeeds[i * 3 + 2] = -42 + Math.random() * 72;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fbcff, transparent: true, opacity: 0.2, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  updateRain(dt) {
    const n = this.rainSeeds.length / 3;
    const pos = this.rain.geometry.attributes.position.array;
    const f = this.cam.focus;
    for (let i = 0; i < n; i++) {
      const s = this.rainSeeds;
      s[i * 3 + 1] -= 34 * dt;
      s[i * 3] += 5.5 * dt;
      if (s[i * 3 + 1] < 0) s[i * 3 + 1] += 36;
      const x = f.x + wrap(s[i * 3] - f.x, -55, 55);
      const y = s[i * 3 + 1];
      const z = f.z + wrap(s[i * 3 + 2] - f.z, -42, 30);
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x + 0.2; pos[i * 6 + 4] = y + 1.25; pos[i * 6 + 5] = z;
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }

  // ------------------------------------------------------------------ post-processing
  buildComposer() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(2, size.x), Math.max(2, size.y), { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.4, 0.8);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setBloom(on) { this.bloom.enabled = !!on; }
  setShadows(on) { this.moon.castShadow = !!on; }

  resize() {
    const w = Math.max(2, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(2, this.canvas.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.width = w;
    this.height = h;
  }

  // ------------------------------------------------------------------ camera
  setZoom(z) { this.cam.zoom = clamp(z, 0, 1); }
  pan(dx, dz) {
    this.cam.target.x = clamp(this.cam.target.x + dx, -94, 94);
    this.cam.target.z = clamp(this.cam.target.z + dz, -9, 9);
  }
  snapTo(x, z) { this.cam.target.set(x, 0, z * 0.55 - 0.8); this.cam.focus.copy(this.cam.target); }
  startIntro(fromPos, fromLook, dur) {
    this.cam.intro = { t: 0, dur, fromPos: fromPos.clone(), fromLook: fromLook.clone() };
  }
  shake(amount) { this.cam.shake = Math.min(1.2, Math.max(this.cam.shake, amount)); }

  placeCamera(dt) {
    const c = this.cam;
    if (c.locked && c.follow) c.target.set(c.follow.x, 0, c.follow.z * 0.55 - 0.8);
    c.target.x = clamp(c.target.x, -94, 94);
    c.target.z = clamp(c.target.z, -9, 9);
    c.focus.lerp(c.target, 1 - Math.exp(-dt * (c.rate || 9)));
    const dist = lerp(25, 41, c.zoom);
    const pitch = deg(lerp(56, 46, c.zoom));
    const pos = this.tmp.set(c.focus.x, Math.sin(pitch) * dist, c.focus.z + Math.cos(pitch) * dist);
    const look = this.tmp2.copy(c.focus);
    if (c.intro) {
      c.intro.t += dt;
      const k = easeInOut(clamp(c.intro.t / c.intro.dur, 0, 1));
      pos.lerpVectors(c.intro.fromPos, pos, k);
      look.lerpVectors(c.intro.fromLook, look, k);
      if (c.intro.t >= c.intro.dur) c.intro = null;
    }
    if (c.shake > 0.001) {
      const s = c.shake * 0.5;
      pos.x += (Math.random() - 0.5) * s;
      pos.y += (Math.random() - 0.5) * s;
      pos.z += (Math.random() - 0.5) * s;
      c.shake *= Math.exp(-dt * 7);
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    // the shadow frustum follows the focus, snapped so the shadow edges do not crawl
    const texel = 92 / 2048;
    const fx = Math.round(c.focus.x / texel) * texel, fz = Math.round(c.focus.z / texel) * texel;
    this.moon.target.position.set(fx, 0, fz);
    this.moon.position.set(fx, 0, fz).add(this.moonOffset);
  }

  // ------------------------------------------------------------------ picking and projection
  screenToGround(clientX, clientY, out) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction;
    if (Math.abs(d.y) < 1e-5) return null;
    const t = -o.y / d.y;
    if (t < 0) return null;
    out.set(o.x + d.x * t, 0, o.z + d.z * t);
    return out;
  }

  worldToScreen(x, y, z, out) {
    const v = this.tmp.set(x, y, z).project(this.camera);
    out.x = (v.x * 0.5 + 0.5) * this.width;
    out.y = (-v.y * 0.5 + 0.5) * this.height;
    out.visible = v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
    return out;
  }

  // ------------------------------------------------------------------ frame
  render(dt) {
    this.time += dt;
    this.placeCamera(dt);
    this.updateRain(dt);
    this.renderer.info.reset();
    this.composer.render(dt);
    this.stats.calls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
  }
}
