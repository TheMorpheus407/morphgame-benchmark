// NAHT — the Operative view: the rigged character, its animation state machine, sector accessories,
// shield bubble and status markers. Both sides use the same model; the sector shows in the glowing accents,
// the accessories (different silhouettes) and the ground marker.
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { TEAM_HEX } from './palette.js';
import { isEmissiveMaterial } from './models.js';

const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const ONE_SHOTS = new Set(['attack', 'cast', 'dash', 'hit', 'death', 'respawn']);

export class OperativeView {
  constructor(gltf, team, isPlayer) {
    this.team = team;
    this.isPlayer = isPlayer;
    this.group = new THREE.Group();
    this.model = skeletonClone(gltf.scene);
    this.group.add(this.model);
    this.color = new THREE.Color(TEAM_HEX[team]);

    const cache = new Map();
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      const tint = (m) => {
        if (!cache.has(m)) {
          const c = m.clone();
          if (isEmissiveMaterial(c)) { c.emissive = this.color.clone(); c.emissiveIntensity = 1.6; }
          cache.set(m, c);
        }
        return cache.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(tint) : tint(o.material);
    });
    this.materials = [...cache.values()];

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) {
      const a = this.mixer.clipAction(clip);
      this.actions[clip.name] = a;
      if (ONE_SHOTS.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      else a.setLoop(THREE.LoopRepeat, Infinity);
    }
    this.current = null;
    this.currentName = '';
    this.seq = -1;
    this.simName = '';
    this.shot = null;
    this.yaw = 0;
    this.deadTime = 0;
    this.setAnim('idle', 0);

    this.buildAccessories();
    this.buildStatus();
  }

  clipDuration(name) {
    const a = this.actions[name];
    return a ? a.getClip().duration : 0.4;
  }

  setAnim(name, fade) {
    const next = this.actions[name] || this.actions.idle;
    if (!next) return;
    const prev = this.current;
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next && fade > 0) next.crossFadeFrom(prev, fade, false);
    else if (prev && prev !== next) prev.stop();
    this.current = next;
    this.currentName = this.actions[name] ? name : 'idle';
  }

  playSim(name, moving) {
    if (name === 'death') { this.setAnim('death', 0.1); this.shot = { t: 0, dur: Infinity, min: 0 }; return; }
    if (name === 'respawn') { this.setAnim('respawn', 0.05); this.shot = { t: 0, dur: this.clipDuration('respawn'), min: 0.3 }; return; }
    if (name === 'attack' || name === 'cast' || name === 'hit') {
      const dur = this.clipDuration(name);
      this.setAnim(name, 0.06);
      this.shot = { t: 0, dur, min: Math.min(dur * 0.6, 0.3) };
      return;
    }
    if (name === 'dash' || name === 'channel') { this.shot = null; this.setAnim(name, 0.08); return; }
    if (this.shot && this.shot.t < this.shot.min) return;
    this.shot = null;
    this.setAnim(moving ? 'run' : 'idle', 0.16);
  }

  // Sector accessories. Kobalt wears swept-back head fins and a short shoulder cape, Kupfer a tall crest and a
  // back unit with two exhaust stacks: the silhouettes differ at the gameplay camera, not only the colours.
  buildAccessories() {
    const dark = new THREE.MeshStandardMaterial({ color: this.team === 0 ? 0x16283c : 0x33221a, metalness: 0.75, roughness: 0.42 });
    const glow = new THREE.MeshBasicMaterial({ color: this.color.clone().multiplyScalar(2.6) });
    const mk = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      return m;
    };
    const root = new THREE.Group();
    const head = this.model.getObjectByName('head') || this.model.getObjectByName('Head') || null;
    const chest = this.model.getObjectByName('chest') || this.model.getObjectByName('Chest') || this.model.getObjectByName('spine2') || this.model.getObjectByName('spine_02') || null;
    const attach = (obj, bone, fallbackY) => {
      if (bone && bone.isBone) {
        const s = bone.getWorldScale(new THREE.Vector3());
        obj.scale.set(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1));
        bone.add(obj);
      } else {
        obj.position.y = fallbackY;
        root.add(obj);
      }
    };
    const headGroup = new THREE.Group();
    const chestGroup = new THREE.Group();
    if (this.team === 0) {
      for (const sx of [-1, 1]) {
        headGroup.add(mk(new THREE.BoxGeometry(0.03, 0.13, 0.36), dark, sx * 0.105, 0.1, -0.1, 0.35, sx * -0.22, 0));
        headGroup.add(mk(new THREE.BoxGeometry(0.034, 0.025, 0.34), glow, sx * 0.105, 0.165, -0.1, 0.35, sx * -0.22, 0));
      }
      const cape = new THREE.Group();
      cape.add(mk(new THREE.BoxGeometry(0.5, 0.86, 0.025), dark, 0, -0.5, -0.17, 0.16, 0, 0));
      cape.add(mk(new THREE.BoxGeometry(0.5, 0.03, 0.03), glow, 0, -0.93, -0.24, 0.16, 0, 0));
      cape.add(mk(new THREE.BoxGeometry(0.03, 0.86, 0.03), glow, 0, -0.5, -0.185, 0.16, 0, 0));
      cape.add(mk(new THREE.BoxGeometry(0.56, 0.07, 0.2), dark, 0, -0.05, -0.08));
      chestGroup.add(cape);
    } else {
      headGroup.add(mk(new THREE.BoxGeometry(0.045, 0.26, 0.4), dark, 0, 0.17, -0.04, -0.18, 0, 0));
      headGroup.add(mk(new THREE.BoxGeometry(0.05, 0.03, 0.4), glow, 0, 0.3, -0.04, -0.18, 0, 0));
      for (const sx of [-1, 1]) headGroup.add(mk(new THREE.BoxGeometry(0.05, 0.05, 0.16), dark, sx * 0.12, 0.0, 0.03));
      const pack = new THREE.Group();
      pack.add(mk(new THREE.BoxGeometry(0.4, 0.46, 0.2), dark, 0, -0.08, -0.22));
      for (const sx of [-1, 1]) {
        pack.add(mk(new THREE.CylinderGeometry(0.055, 0.065, 0.56, 10), dark, sx * 0.15, 0.3, -0.24, -0.1, 0, 0));
        pack.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), glow, sx * 0.15, 0.585, -0.268, -0.1, 0, 0));
      }
      pack.add(mk(new THREE.BoxGeometry(0.22, 0.05, 0.02), glow, 0, -0.16, -0.325));
      chestGroup.add(pack);
    }
    attach(headGroup, head, 1.62);
    attach(chestGroup, chest, 1.36);
    this.group.add(root);
  }

  buildStatus() {
    const shieldMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: this.color.clone() }, uAlpha: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); float band = 0.5 + 0.5 * sin(vP.y * 16.0 - uTime * 5.0); float a = (f * 0.9 + band * 0.08 + 0.05) * uAlpha; gl_FragColor = vec4(uColor * a * 1.8, a); }'
    });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.25, 28, 18), shieldMat);
    this.shield.position.y = 1.0;
    this.shield.visible = false;
    this.shield.renderOrder = 5;
    this.group.add(this.shield);

    this.stun = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff27a).multiplyScalar(2) });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), starMat);
      const a = (i / 3) * TAU;
      s.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
      this.stun.add(s);
    }
    this.stun.position.y = 2.25;
    this.stun.visible = false;
    this.group.add(this.stun);

    this.slow = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.8, 40),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb46bff).multiplyScalar(1.6), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.slow.rotation.x = -Math.PI / 2;
    this.slow.position.y = 0.07;
    this.slow.visible = false;
    this.group.add(this.slow);

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 1, 28, 1, true),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: this.color.clone() }, uAlpha: { value: 0 }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; uniform float uTime; varying vec2 vUv; void main(){ float streak = 0.55 + 0.45 * sin(vUv.x * 60.0 + uTime * 3.0); float rise = 0.35 + 0.65 * fract(vUv.y * 3.0 - uTime * 1.6); float fade = pow(1.0 - vUv.y, 1.4); float a = streak * rise * fade * uAlpha; gl_FragColor = vec4(uColor * a * 2.2, a); }'
      })
    );
    this.beam.visible = false;
    this.beam.renderOrder = 4;
    this.group.add(this.beam);
  }

  update(op, alpha, dt, time) {
    const x = op.px + (op.x - op.px) * alpha, z = op.pz + (op.z - op.pz) * alpha;
    this.group.position.set(x, 0, z);
    const want = Math.PI / 2 - op.facing;
    this.yaw += angDiff(want, this.yaw) * Math.min(1, dt * 14);
    this.group.rotation.y = this.yaw;

    const st = op.anim;
    if (st.seq !== this.seq || st.name !== this.simName) {
      this.seq = st.seq;
      this.simName = st.name;
      this.playSim(st.name, op.moving);
    }
    if (this.shot) {
      this.shot.t += dt;
      if (this.shot.t >= this.shot.dur) {
        this.shot = null;
        this.setAnim(op.moving ? 'run' : 'idle', 0.18);
      }
    }
    this.mixer.update(dt);

    if (!op.alive) {
      this.deadTime += dt;
      this.model.visible = this.deadTime < 6;
    } else {
      if (this.deadTime > 0) { this.deadTime = 0; this.model.visible = true; }
    }

    const shieldFrac = op.shieldMax > 0 ? op.shield / op.shieldMax : 0;
    this.shield.visible = op.alive && op.shield > 0;
    if (this.shield.visible) {
      this.shield.material.uniforms.uAlpha.value = 0.35 + 0.65 * shieldFrac;
      this.shield.material.uniforms.uTime.value = time;
    }
    this.stun.visible = op.alive && op.stun > 0;
    if (this.stun.visible) this.stun.rotation.y = time * 6;
    this.slow.visible = op.alive && op.slowTime > 0 && op.slowFactor > 0;
    if (this.slow.visible) this.slow.rotation.z = time * 1.5;

    const ch = op.channel;
    this.beam.visible = !!(ch && op.alive);
    if (this.beam.visible) {
      const k = Math.min(1, ch.t / ch.duration);
      const h = 4 + 16 * k;
      this.beam.scale.set(1, h, 1);
      this.beam.position.y = h / 2;
      this.beam.material.uniforms.uAlpha.value = 0.35 + 0.65 * k;
      this.beam.material.uniforms.uTime.value = time;
    }
  }
}
