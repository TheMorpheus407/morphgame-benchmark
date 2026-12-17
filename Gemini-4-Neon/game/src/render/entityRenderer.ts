/**
 * Renders all dynamic gameplay entities, animations, non-color team markers,
 * structure damage/destroyed/invulnerable states, projectiles, persistent zones,
 * VFX bursts, and projected screen-space health bars & floating damage numbers.
 */

import * as THREE from 'three';
import type { GameSimulation } from '../engine/simulation';
import type {
  ActorId,
  DamageType,
  DroneKind,
  OperativeAnimState,
  OperativeState,
  Side,
  StructureState,
  VisualEffectEvent,
} from '../engine/types';
import { cloneSkinned, cloneStatic, type GameAssets } from './assetLoader';
import type { SceneManager } from './sceneManager';

interface OperativeVisual {
  root: THREE.Group;
  modelRoot: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  currentAnim: string;
  shieldMesh: THREE.Mesh;
  uplinkBeam: THREE.Group;
  rootCage: THREE.Mesh;
  rangeRing: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  hpBarEl: HTMLDivElement;
}

interface DroneVisual {
  root: THREE.Group;
  modelRoot: THREE.Object3D;
  kind: DroneKind;
  side: Side;
  materials: THREE.MeshStandardMaterial[];
  hpBarEl: HTMLDivElement;
  baseY: number;
}

interface StructureVisual {
  actorId: ActorId;
  root: THREE.Group;
  intactObj: THREE.Object3D;
  destroyedObj: THREE.Object3D;
  shieldDome: THREE.Mesh;
  laserLine: THREE.Line;
  rangeRing: THREE.Mesh;
  damageGlow: THREE.PointLight;
  intactMats: THREE.MeshStandardMaterial[];
  hpBarEl: HTMLDivElement;
  wasAlive: boolean;
}

interface ParticleBurst {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  scaleRate: number;
}

interface FloatingLabel {
  el: HTMLDivElement;
  wx: number;
  wy: number;
  wz: number;
  age: number;
  maxAge: number;
}

const DAMAGE_COLORS: Record<DamageType, { hex: number; css: string }> = {
  kinetic: { hex: 0xffb830, css: '#ffb830' },
  tech: { hex: 0x60d8ff, css: '#60d8ff' },
  override: { hex: 0xff2ef5, css: '#ff55f8' },
};

export class EntityRenderer {
  private readonly scene: THREE.Scene;
  private readonly sceneMgr: SceneManager;
  private readonly assets: GameAssets;
  private readonly labelsRoot: HTMLElement;

  private operativeVisuals: Record<Side, OperativeVisual>;
  private droneVisuals = new Map<string, DroneVisual>();
  private structureVisuals = new Map<ActorId, StructureVisual>();
  private projectileVisuals = new Map<string, THREE.Object3D>();
  private zoneVisuals = new Map<string, THREE.Group>();
  private particles: ParticleBurst[] = [];
  private floatingLabels: FloatingLabel[] = [];
  private moveMarker: THREE.Mesh;
  private moveMarkerAge = 99;
  private clock = 0;

  // Shared lightweight geometries for particles & projectiles
  private readonly sphereGeo = new THREE.SphereGeometry(0.24, 10, 8);
  private readonly ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
  private readonly lanceGeo = new THREE.CylinderGeometry(0.14, 0.24, 2.2, 8);

  constructor(sceneMgr: SceneManager, assets: GameAssets, labelsRoot: HTMLElement, sim: GameSimulation) {
    this.sceneMgr = sceneMgr;
    this.scene = sceneMgr.scene;
    this.assets = assets;
    this.labelsRoot = labelsRoot;
    this.labelsRoot.innerHTML = '';

    this.lanceGeo.rotateZ(Math.PI / 2);

    this.operativeVisuals = {
      player: this.createOperativeVisual('player'),
      bot: this.createOperativeVisual('bot'),
    };

    for (const st of sim.structures) {
      this.structureVisuals.set(st.actorId, this.createStructureVisual(st));
    }

    // Move-command destination pulse ring
    this.moveMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 24),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.moveMarker.rotation.x = -Math.PI / 2;
    this.moveMarker.position.y = 0.06;
    this.moveMarker.visible = false;
    this.scene.add(this.moveMarker);
  }

  public showMoveClickMarker(x: number, z: number): void {
    this.moveMarker.position.set(x, 0.06, z);
    this.moveMarker.scale.set(1, 1, 1);
    this.moveMarker.visible = true;
    this.moveMarkerAge = 0;
  }

  private collectStandardMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
    const out: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = (o as THREE.Mesh).material;
        const arr = Array.isArray(m) ? m : [m];
        for (const item of arr) {
          if (item instanceof THREE.MeshStandardMaterial) out.push(item);
        }
      }
    });
    return out;
  }

  private createOperativeVisual(side: Side): OperativeVisual {
    const root = new THREE.Group();
    const asset = side === 'player' ? this.assets.models.operative_player : this.assets.models.operative_bot;
    const modelRoot = cloneSkinned(asset);

    // Meshy humanoid faces +Z in glTF; rotate +PI/2 so local forward aligns cleanly with +X (facing=0)!
    // 1.18x heroic MOBA readability scale (~2.1m vs 5.6m Defense Nodes & 6.6m Cores)
    modelRoot.rotation.y = Math.PI / 2;
    modelRoot.scale.setScalar(1.18);
    root.add(modelRoot);

    // Subtle localized rim glow so each Operative pops crisply against the dark wet cyberpunk deck
    const opLight = new THREE.PointLight(side === 'player' ? 0x38e8ff : 0xff4565, 3.2, 5.5);
    opLight.position.set(0, 2.2, 0.6);
    root.add(opLight);

    const accent = side === 'player' ? 0x00e5ff : 0xff3b5c;

    // NON-COLOR TEAM DIFFERENTIATION (SPEC Section 5: distinguishable by MORE than colour alone!)
    // Player: Smooth Circular Double Ring + forward directional arrow + curved dorsal halo arc
    // Bot: Sharp Spiked Octagonal/Diamond Threat Ring + 4 corner brackets + sharp twin dorsal chevron fins
    if (side === 'player') {
      const outerCircle = new THREE.Mesh(
        new THREE.RingGeometry(0.76, 0.88, 36),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
      );
      outerCircle.rotation.x = -Math.PI / 2;
      outerCircle.position.y = 0.05;
      root.add(outerCircle);

      const innerCircle = new THREE.Mesh(
        new THREE.RingGeometry(0.56, 0.62, 36),
        new THREE.MeshBasicMaterial({ color: 0xe0faff, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      innerCircle.rotation.x = -Math.PI / 2;
      innerCircle.position.y = 0.055;
      root.add(innerCircle);

      // Forward directional chevron pointer (+X)
      const arrowShape = new THREE.ConeGeometry(0.2, 0.42, 3);
      arrowShape.rotateZ(-Math.PI / 2);
      const arrow = new THREE.Mesh(
        arrowShape,
        new THREE.MeshBasicMaterial({ color: 0x00e5ff })
      );
      arrow.position.set(1.06, 0.06, 0);
      root.add(arrow);

      // Sleek curved holographic dorsal halo-arc behind shoulders (unique silhouette for Player!)
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.025, 8, 24, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0x38f2ff, transparent: true, opacity: 0.85 })
      );
      halo.position.set(-0.24, 1.56, 0);
      halo.rotation.y = Math.PI / 2;
      root.add(halo);
    } else {
      // Bot: Sharp Diamond / Square-Rotated Threat Frame + corner spikes
      const diamond = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 0.96, 4),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
      );
      diamond.rotation.x = -Math.PI / 2;
      diamond.position.y = 0.05;
      root.add(diamond);

      const innerDia = new THREE.Mesh(
        new THREE.RingGeometry(0.52, 0.58, 4),
        new THREE.MeshBasicMaterial({ color: 0xff8a00, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
      );
      innerDia.rotation.x = -Math.PI / 2;
      innerDia.rotation.z = Math.PI / 4;
      innerDia.position.y = 0.055;
      root.add(innerDia);

      // Twin angled V-chevron crimson dorsal blades (unique jagged silhouette for Bot!)
      const bladeGeo = new THREE.BoxGeometry(0.06, 0.48, 0.1);
      const bladeMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.88 });
      const leftBlade = new THREE.Mesh(bladeGeo, bladeMat);
      leftBlade.position.set(-0.24, 1.58, -0.22);
      leftBlade.rotation.x = -0.45;
      root.add(leftBlade);

      const rightBlade = new THREE.Mesh(bladeGeo, bladeMat);
      rightBlade.position.set(-0.24, 1.58, 0.22);
      rightBlade.rotation.x = 0.45;
      root.add(rightBlade);
    }

    // Soft grounded contact shadow blob
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.03;
    root.add(shadowDisc);

    // Subtle attack range ring (shown subtly around player Operative)
    const rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: side === 'player' ? 0.16 : 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.04;
    root.add(rangeRing);

    // Aegis Shield holographic dome
    const shieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 1),
      new THREE.MeshBasicMaterial({
        color: side === 'player' ? 0x10f5b5 : 0xff6b35,
        wireframe: true,
        transparent: true,
        opacity: 0.58,
      })
    );
    shieldMesh.position.y = 1.0;
    shieldMesh.visible = false;
    root.add(shieldMesh);

    // Uplink vertical teleportation beam
    const uplinkBeam = new THREE.Group();
    const beamCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.82, 8.0, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beamCyl.position.y = 4.0;
    uplinkBeam.add(beamCyl);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.045, 6, 24),
        new THREE.MeshBasicMaterial({ color: 0xa5f3fc })
      );
      r.rotation.x = Math.PI / 2;
      r.position.y = 0.4 + i * 1.1;
      uplinkBeam.add(r);
    }
    uplinkBeam.visible = false;
    root.add(uplinkBeam);

    // Stasis Root / Stun visual shackle ring
    const rootCage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.65, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      })
    );
    rootCage.position.y = 0.45;
    rootCage.visible = false;
    root.add(rootCage);

    // AnimationMixer setup with ALL named clips from operative GLB
    const mixer = new THREE.AnimationMixer(modelRoot);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of asset.animations) {
      const action = mixer.clipAction(clip);
      actions.set(clip.name, action);
    }
    // Start immediately in grounded 'idle' so bind pose NEVER appears for even 1 frame!
    const startClip = actions.get('idle') || actions.get('idle_calm') || actions.values().next().value;
    let currentAnim = 'idle';
    if (startClip) {
      startClip.play();
      currentAnim = startClip.getClip().name;
    }

    this.scene.add(root);

    // World-space overhead Integrity/Bandwidth nameplate (distinct emblem shapes per side!)
    const hpBarEl = document.createElement('div');
    hpBarEl.className = `world-bar operative-bar side-${side}`;
    hpBarEl.innerHTML = `
      <div class="wb-badge">${side === 'player' ? '⬡' : '◆'}</div>
      <div class="wb-bars">
        <div class="wb-name">${side === 'player' ? 'DEIN OPERATIVE' : 'FEIND-OPERATIVE'}</div>
        <div class="wb-track hp-track"><div class="wb-fill hp-fill"></div><div class="wb-shield"></div></div>
        <div class="wb-track bw-track"><div class="wb-fill bw-fill"></div></div>
      </div>
    `;
    this.labelsRoot.appendChild(hpBarEl);

    return {
      root,
      modelRoot,
      mixer,
      actions,
      currentAnim,
      shieldMesh,
      uplinkBeam,
      rootCage,
      rangeRing,
      materials: this.collectStandardMaterials(modelRoot),
      hpBarEl,
    };
  }

  private createDroneVisual(id: string, side: Side, kind: DroneKind, isDummy: boolean): DroneVisual {
    const root = new THREE.Group();
    const key =
      kind === 'assault'
        ? side === 'player'
          ? 'drone_assault'
          : 'drone_assault_bot'
        : kind === 'ranged'
          ? side === 'player'
            ? 'drone_ranged'
            : 'drone_ranged_bot'
          : side === 'player'
            ? 'drone_siege'
            : 'drone_siege_bot';

    const modelRoot = cloneStatic(this.assets.models[key], true);
    const baseY = kind === 'ranged' ? 0.55 : 0.0;
    modelRoot.position.y = baseY;
    if (isDummy) {
      modelRoot.scale.setScalar(1.22);
    }
    root.add(modelRoot);

    const accent = side === 'player' ? 0x00e5ff : 0xff3b5c;
    const ringRadius = kind === 'siege' ? 0.92 : 0.62;
    const segments = side === 'player' ? 24 : 4; // Circle for allied Drones, Diamond for hostile Drones!
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius * 0.84, ringRadius, segments),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);

    this.scene.add(root);

    const hpBarEl = document.createElement('div');
    hpBarEl.className = `world-bar drone-bar side-${side}${isDummy ? ' dummy-bar' : ''}`;
    hpBarEl.innerHTML = isDummy
      ? `<div class="wb-name">ZIEL-ATTRAPPE (65 Plating / 65 Firewall)</div><div class="wb-track hp-track"><div class="wb-fill hp-fill"></div></div>`
      : `<div class="wb-track hp-track"><div class="wb-fill hp-fill"></div></div>`;
    this.labelsRoot.appendChild(hpBarEl);

    return {
      root,
      modelRoot,
      kind,
      side,
      materials: this.collectStandardMaterials(modelRoot),
      hpBarEl,
      baseY,
    };
  }

  private createStructureVisual(st: StructureState): StructureVisual {
    const root = new THREE.Group();
    root.position.set(st.x, 0, st.z);

    const intactKey =
      st.kind === 'core'
        ? st.side === 'player'
          ? 'core'
          : 'core_bot'
        : st.side === 'player'
          ? 'defense_node'
          : 'defense_node_bot';
    const destroyedKey = st.kind === 'core' ? 'core_destroyed' : 'defense_node_destroyed';

    const intactObj = cloneStatic(this.assets.models[intactKey], true);
    const destroyedObj = cloneStatic(this.assets.models[destroyedKey], false);
    destroyedObj.visible = false;
    root.add(intactObj);
    root.add(destroyedObj);

    const accent = st.side === 'player' ? 0x00e5ff : 0xff3b5c;

    // Ground platform base ring (circle for Player, octagon/diamond for Bot)
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(st.radius + 0.1, st.radius + 0.35, st.side === 'player' ? 32 : 6),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.04;
    root.add(baseRing);

    // Subtle Defense Node attack range indicator ring on floor
    const rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.5, st.attackRange - 0.12), Math.max(0.6, st.attackRange), 48),
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: st.kind === 'node' ? 0.16 : 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    rangeRing.rotation.x = -Math.PI / 2;
    rangeRing.position.y = 0.035;
    rangeRing.visible = st.kind === 'node';
    root.add(rangeRing);

    // Invulnerable Aegis Hex-Shield Dome (clearly shows structure cannot be damaged yet!)
    const domeRad = st.kind === 'core' ? 4.3 : 2.85;
    const shieldDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(domeRad, 1),
      new THREE.MeshBasicMaterial({
        color: st.side === 'player' ? 0x38bdf8 : 0xff6b81,
        wireframe: true,
        transparent: true,
        opacity: 0.36,
      })
    );
    shieldDome.position.y = st.kind === 'core' ? 2.6 : 2.5;
    shieldDome.visible = !st.vulnerable;
    root.add(shieldDome);

    // Defense Node targeting sightline laser beam (teaches turret aggro rule visually!)
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 4.9, 0),
      new THREE.Vector3(0, 1.0, 0),
    ]);
    const lMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.85 });
    const laserLine = new THREE.Line(lGeo, lMat);
    laserLine.visible = false;
    this.scene.add(laserLine);

    // Subtle localized light (flickers orange-red when damaged)
    const damageGlow = new THREE.PointLight(accent, 6, 14);
    damageGlow.position.set(0, st.kind === 'core' ? 4.2 : 4.8, 0);
    root.add(damageGlow);

    this.scene.add(root);

    const hpBarEl = document.createElement('div');
    hpBarEl.className = `world-bar structure-bar side-${st.side}`;
    hpBarEl.innerHTML = `
      <div class="wb-name">${st.label} <span class="wb-lock"></span></div>
      <div class="wb-track hp-track"><div class="wb-fill hp-fill"></div></div>
    `;
    this.labelsRoot.appendChild(hpBarEl);

    return {
      actorId: st.actorId,
      root,
      intactObj,
      destroyedObj,
      shieldDome,
      laserLine,
      rangeRing,
      damageGlow,
      intactMats: this.collectStandardMaterials(intactObj),
      hpBarEl,
      wasAlive: true,
    };
  }

  public update(sim: GameSimulation, dt: number): void {
    this.clock += dt;

    // 1. Update Operatives
    this.updateOperativeVisual(sim.operatives.player, dt);
    this.updateOperativeVisual(sim.operatives.bot, dt);

    // 2. Sync Drones
    const aliveIds = new Set<string>();
    for (const d of sim.drones) {
      if (!d.alive) continue;
      aliveIds.add(d.id);
      let vis = this.droneVisuals.get(d.id);
      if (!vis) {
        vis = this.createDroneVisual(d.id, d.side, d.kind, !!d.isPracticeDummy);
        this.droneVisuals.set(d.id, vis);
      }
      vis.root.position.set(d.x, 0, d.z);
      vis.root.rotation.y = -d.facing;
      if (d.kind === 'ranged') {
        vis.modelRoot.position.y = vis.baseY + Math.sin(this.clock * 4.5 + d.x) * 0.12;
      } else if (!d.isPracticeDummy) {
        vis.modelRoot.position.y = Math.abs(Math.sin(this.clock * 10.0 + d.x)) * 0.05;
      }
      const flash = d.hitFlashTimer > 0 ? 0.55 : 0;
      for (const m of vis.materials) {
        m.emissive.setRGB(flash, flash * 0.85, flash * 0.6);
      }

      const proj = this.sceneMgr.projectToScreen(d.x, d.kind === 'siege' ? 2.0 : 1.45, d.z);
      if (proj.visible) {
        vis.hpBarEl.style.display = 'flex';
        vis.hpBarEl.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        const fill = vis.hpBarEl.querySelector('.hp-fill') as HTMLElement;
        fill.style.width = `${Math.max(0, Math.min(100, (d.integrity / d.maxIntegrity) * 100))}%`;
      } else {
        vis.hpBarEl.style.display = 'none';
      }
    }
    for (const [id, vis] of this.droneVisuals) {
      if (!aliveIds.has(id)) {
        this.scene.remove(vis.root);
        vis.hpBarEl.remove();
        this.droneVisuals.delete(id);
      }
    }

    // 3. Sync Structures
    for (const st of sim.structures) {
      const vis = this.structureVisuals.get(st.actorId);
      if (!vis) continue;

      if (!st.alive) {
        if (vis.wasAlive) {
          vis.wasAlive = false;
          vis.intactObj.visible = false;
          vis.destroyedObj.visible = true;
          vis.shieldDome.visible = false;
          vis.laserLine.visible = false;
          vis.rangeRing.visible = false;
          vis.damageGlow.intensity = 0;
          vis.hpBarEl.style.display = 'none';
        }
        // Subtle rising dark smoke embers from ruined structures
        if (Math.random() < dt * 2.5) {
          this.spawnParticle(st.x + (Math.random() - 0.5) * 1.4, 1.0, st.z + (Math.random() - 0.5) * 1.4, 0x334155, 0.35, 1.4, 1.1);
        }
        continue;
      }

      const hpPct = st.integrity / st.maxIntegrity;
      vis.shieldDome.visible = !st.vulnerable;
      if (vis.shieldDome.visible) {
        vis.shieldDome.rotation.y += dt * 0.4;
        const sm = vis.shieldDome.material as THREE.MeshBasicMaterial;
        if (st.invulnFlashTimer > 0) {
          sm.color.setHex(0xfff3b0);
          sm.opacity = 0.85;
        } else {
          sm.color.setHex(st.side === 'player' ? 0x38bdf8 : 0xff5c7c);
          sm.opacity = 0.32 + Math.sin(this.clock * 3.0) * 0.06;
        }
      }

      // Progressive visible damage state (<75% sparks, <45% smoke & flickering scorched glow)
      if (hpPct < 0.75 && Math.random() < dt * (hpPct < 0.4 ? 8.0 : 3.2)) {
        const sparkColor = hpPct < 0.4 ? 0xff5a1f : 0xffb830;
        this.spawnParticle(
          st.x + (Math.random() - 0.5) * st.radius,
          1.4 + Math.random() * 2.5,
          st.z + (Math.random() - 0.5) * st.radius,
          sparkColor,
          0.16,
          0.7,
          2.2
        );
      }
      if (hpPct < 0.5 && Math.random() < dt * 3.5) {
        this.spawnParticle(
          st.x + (Math.random() - 0.5) * st.radius * 0.8,
          2.2,
          st.z + (Math.random() - 0.5) * st.radius * 0.8,
          0x1e293b,
          0.42,
          1.3,
          1.6
        );
      }

      // Subtle hit flash & gentle low-integrity warning glow (never washes out PBR materials!)
      const flash = st.hitFlashTimer > 0 ? 0.35 : 0;
      const scorch = hpPct < 0.5 ? (0.5 - hpPct) * 0.14 : 0;
      for (const m of vis.intactMats) {
        m.emissive.setRGB(flash + scorch, flash * 0.7 + scorch * 0.18, flash * 0.45);
      }

      // Defense Node targeting laser sightline
      if (st.kind === 'node' && st.targetId) {
        const tgt = sim.resolveTarget(st.targetId);
        if (tgt && tgt.alive) {
          vis.laserLine.visible = true;
          const pos = vis.laserLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          pos.setXYZ(0, st.x, 4.95, st.z);
          pos.setXYZ(1, tgt.x, 1.1, tgt.z);
          pos.needsUpdate = true;
          const lm = vis.laserLine.material as THREE.LineBasicMaterial;
          lm.color.setHex(tgt.actorId === 'player' ? 0xff2040 : st.side === 'player' ? 0x00e5ff : 0xff6a3d);
        } else {
          vis.laserLine.visible = false;
        }
      } else {
        vis.laserLine.visible = false;
      }

      // World-space structure Integrity bar
      const labelY = st.kind === 'core' ? 6.1 : 6.2;
      const proj = this.sceneMgr.projectToScreen(st.x, labelY, st.z);
      if (proj.visible) {
        vis.hpBarEl.style.display = 'flex';
        vis.hpBarEl.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        const fill = vis.hpBarEl.querySelector('.hp-fill') as HTMLElement;
        fill.style.width = `${Math.max(0, Math.min(100, hpPct * 100))}%`;
        const lockEl = vis.hpBarEl.querySelector('.wb-lock') as HTMLElement;
        lockEl.textContent = st.vulnerable ? '' : '🔒 GESCHÜTZT';
      } else {
        vis.hpBarEl.style.display = 'none';
      }
    }

    // 4. Sync Projectiles (distinct colors per DamageType!)
    const activeProjIds = new Set<string>();
    for (const p of sim.projectiles) {
      if (!p.alive) continue;
      activeProjIds.add(p.id);
      let obj = this.projectileVisuals.get(p.id);
      if (!obj) {
        obj = this.createProjectileMesh(p);
        this.projectileVisuals.set(p.id, obj);
        this.scene.add(obj);
      }
      obj.position.set(p.x, p.kind === 'node_bolt' ? 2.4 : 1.15, p.z);
      obj.rotation.y = -Math.atan2(p.vz, p.vx);
    }
    for (const [id, obj] of this.projectileVisuals) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(obj);
        this.projectileVisuals.delete(id);
      }
    }

    // 5. Sync Persistent Zones (Kortex-Feld)
    const activeZoneIds = new Set<string>();
    for (const z of sim.zones) {
      activeZoneIds.add(z.id);
      let grp = this.zoneVisuals.get(z.id);
      if (!grp) {
        grp = this.createZoneMesh(z.radius, z.owner, z.tier);
        this.zoneVisuals.set(z.id, grp);
        this.scene.add(grp);
      }
      grp.position.set(z.x, 0.06, z.z);
      grp.rotation.y += dt * (1.2 + z.tier * 0.4);
    }
    for (const [id, grp] of this.zoneVisuals) {
      if (!activeZoneIds.has(id)) {
        this.scene.remove(grp);
        this.zoneVisuals.delete(id);
      }
    }

    // 6. Consume simulation VFX events
    while (sim.vfxQueue.length > 0) {
      const ev = sim.vfxQueue.shift()!;
      this.handleVfxEvent(ev);
    }

    // 7. Update move click marker
    if (this.moveMarker.visible) {
      this.moveMarkerAge += dt;
      const t = this.moveMarkerAge / 0.45;
      if (t >= 1) {
        this.moveMarker.visible = false;
      } else {
        const s = 1.0 - t * 0.55;
        this.moveMarker.scale.set(s, s, s);
        (this.moveMarker.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
      }
    }

    // 8. Update particles & floating combat numbers
    this.updateParticles(dt);
    this.updateFloatingLabels(dt);
  }

  private updateOperativeVisual(op: OperativeState, dt: number): void {
    const vis = this.operativeVisuals[op.side];
    vis.root.position.set(op.x, 0, op.z);
    // Facing: 0 = +X, PI = -X; Three.js rotation.y = -facing aligns local +X with (cos(facing), sin(facing))!
    vis.root.rotation.y = -op.facing;

    // Crossfade animation state cleanly
    const targetAnim: OperativeAnimState = !op.alive ? 'death' : op.animState;
    if (vis.currentAnim !== targetAnim) {
      const nextAct = vis.actions.get(targetAnim) || vis.actions.get('idle');
      const prevAct = vis.actions.get(vis.currentAnim);
      if (nextAct) {
        const isOneShot =
          targetAnim === 'death' ||
          targetAnim === 'attack' ||
          targetAnim === 'cast' ||
          targetAnim === 'dash' ||
          targetAnim === 'hit' ||
          targetAnim === 'respawn';
        nextAct.reset();
        nextAct.setLoop(isOneShot ? THREE.LoopOnce : THREE.LoopRepeat, isOneShot ? 1 : Infinity);
        nextAct.clampWhenFinished = targetAnim === 'death';
        // Crisp snappy playback speeds for responsive MOBA feel
        nextAct.timeScale =
          targetAnim === 'attack'
            ? 2.2
            : targetAnim === 'cast'
              ? 1.75
              : targetAnim === 'dash'
                ? 2.0
                : targetAnim === 'death'
                  ? 1.75
                  : targetAnim === 'hit'
                    ? 1.6
                    : targetAnim === 'run'
                      ? Math.max(1.0, op.stats.mobility / 5.5)
                      : 1.0;
        nextAct.play();
        if (prevAct && prevAct !== nextAct) {
          prevAct.crossFadeTo(nextAct, targetAnim === 'death' ? 0.1 : 0.14, false);
        }
        vis.currentAnim = targetAnim;
      }
    }
    vis.mixer.update(dt);

    // Hit flash emissive pulse
    const flash = op.hitFlashTimer > 0 ? 0.65 : 0;
    for (const m of vis.materials) {
      m.emissive.setRGB(flash, flash * 0.75, flash * 0.6);
    }

    // Active status visuals
    vis.shieldMesh.visible = op.alive && !!op.shield && op.shield.amount > 0;
    if (vis.shieldMesh.visible) {
      vis.shieldMesh.rotation.y += dt * 1.4;
      const tier = op.shield?.sourceTier || 1;
      const sc = 0.95 + tier * 0.12 + Math.sin(this.clock * 6) * 0.04;
      vis.shieldMesh.scale.setScalar(sc);
    }

    vis.uplinkBeam.visible = op.alive && !!op.uplink;
    if (vis.uplinkBeam.visible) {
      vis.uplinkBeam.rotation.y += dt * 3.0;
    }

    vis.rootCage.visible = op.alive && (op.rootTimer > 0 || op.stunTimer > 0);
    if (vis.rootCage.visible) {
      vis.rootCage.rotation.y -= dt * 2.5;
    }

    // Scale Player attack range ring dynamically when Optik-Visier Augment is purchased!
    if (op.side === 'player') {
      vis.rangeRing.visible = op.alive;
      vis.rangeRing.scale.setScalar(op.stats.attackRange);
    }

    // Dash afterimage trail
    if (op.dash && Math.random() < dt * 28) {
      this.spawnParticle(op.x, 1.0, op.z, op.side === 'player' ? 0x00e5ff : 0xff3b5c, 0.35, 0.3, 0.4);
    }

    // Overhead nameplate
    if (!op.alive) {
      vis.hpBarEl.style.display = 'none';
      return;
    }
    const proj = this.sceneMgr.projectToScreen(op.x, 2.35, op.z);
    if (proj.visible) {
      vis.hpBarEl.style.display = 'flex';
      vis.hpBarEl.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
      const hpFill = vis.hpBarEl.querySelector('.hp-fill') as HTMLElement;
      const shFill = vis.hpBarEl.querySelector('.wb-shield') as HTMLElement;
      const bwFill = vis.hpBarEl.querySelector('.bw-fill') as HTMLElement;
      const maxHp = op.stats.maxIntegrity;
      hpFill.style.width = `${Math.max(0, Math.min(100, (op.integrity / maxHp) * 100))}%`;
      const shieldPct = op.shield ? Math.min(100, (op.shield.amount / maxHp) * 100) : 0;
      shFill.style.width = `${shieldPct}%`;
      bwFill.style.width = `${Math.max(0, Math.min(100, (op.bandwidth / op.stats.maxBandwidth) * 100))}%`;
    } else {
      vis.hpBarEl.style.display = 'none';
    }
  }

  private createProjectileMesh(p: {
    kind: string;
    damageType: DamageType;
    ownerSide: Side;
    programTier: number | null;
    overrideBonus: number;
  }): THREE.Object3D {
    const grp = new THREE.Group();
    if (p.kind === 'pulse_lance') {
      const tier = p.programTier || 1;
      const color = tier >= 3 ? 0xff4df8 : 0x38d9ff;
      const core = new THREE.Mesh(
        this.lanceGeo,
        new THREE.MeshBasicMaterial({ color })
      );
      core.scale.set(0.9 + tier * 0.35, 0.8 + tier * 0.25, 0.8 + tier * 0.25);
      grp.add(core);

      if (tier >= 2) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.45 + tier * 0.1, 0.05, 6, 16),
          new THREE.MeshBasicMaterial({ color: tier >= 3 ? 0xffffff : 0xa855f7 })
        );
        ring.rotation.y = Math.PI / 2;
        grp.add(ring);
      }
      return grp;
    }

    // Kinetic basic attack / drone / defense node bolts in warm Amber-Gold (or magenta-core if Override Kernel active!)
    const isNode = p.kind === 'node_bolt';
    const baseColor = isNode
      ? p.ownerSide === 'player'
        ? 0x00e5ff
        : 0xff4560
      : p.overrideBonus > 0
        ? 0xff55f8
        : DAMAGE_COLORS[p.damageType].hex;

    const orb = new THREE.Mesh(
      this.sphereGeo,
      new THREE.MeshBasicMaterial({ color: baseColor })
    );
    const sc = isNode ? 1.85 : p.kind === 'basic' ? 1.05 : 0.78;
    orb.scale.set(sc * 1.6, sc * 0.85, sc * 0.85);
    grp.add(orb);
    return grp;
  }

  private createZoneMesh(radius: number, owner: Side, tier: number): THREE.Group {
    const grp = new THREE.Group();
    const color = tier >= 3 ? 0xf43fff : owner === 'player' ? 0x38bdf8 : 0xff4d6d;

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.18 + tier * 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    grp.add(disc);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.18, radius, 36),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.02;
    grp.add(outerRing);

    // Tier 2 & 3 elevated neon perimeter data spires so upgrades look visibly stronger!
    const pillarCount = tier === 1 ? 4 : tier === 2 ? 6 : 8;
    const pillarH = 0.9 + tier * 0.65;
    const pGeo = new THREE.CylinderGeometry(0.06, 0.1, pillarH, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: tier >= 3 ? 0xffb3ff : color, transparent: true, opacity: 0.75 });
    for (let i = 0; i < pillarCount; i++) {
      const a = (i / pillarCount) * Math.PI * 2;
      const pil = new THREE.Mesh(pGeo, pMat);
      pil.position.set(Math.cos(a) * (radius - 0.15), pillarH * 0.5, Math.sin(a) * (radius - 0.15));
      grp.add(pil);
    }

    return grp;
  }

  private handleVfxEvent(ev: VisualEffectEvent): void {
    if (ev.kind === 'floating_number' && ev.amount !== undefined && ev.damageType) {
      const el = document.createElement('div');
      el.className = `float-num dmg-${ev.damageType}`;
      el.textContent = ev.damageType === 'override' ? `⚡${ev.amount}` : `${ev.amount}`;
      this.labelsRoot.appendChild(el);
      this.floatingLabels.push({ el, wx: ev.x, wy: ev.y, wz: ev.z, age: 0, maxAge: 0.85 });
      return;
    }

    if (ev.kind === 'floating_text' && ev.text) {
      const el = document.createElement('div');
      el.className = ev.text.startsWith('+') ? 'float-num float-credit' : 'float-num float-shield';
      el.textContent = ev.text;
      this.labelsRoot.appendChild(el);
      this.floatingLabels.push({ el, wx: ev.x, wy: ev.y, wz: ev.z, age: 0, maxAge: 1.05 });
      return;
    }

    if (ev.kind === 'hit_kinetic' || ev.kind === 'hit_tech' || ev.kind === 'hit_override') {
      const col =
        ev.kind === 'hit_override' ? 0xff2ef5 : ev.kind === 'hit_tech' ? 0x60d8ff : 0xffb830;
      const n = ev.kind === 'hit_override' ? 6 : 4;
      for (let i = 0; i < n; i++) {
        this.spawnParticle(ev.x, ev.y, ev.z, col, ev.kind === 'hit_override' ? 0.24 : 0.16, 0.35, 4.2);
      }
      return;
    }

    if (ev.kind === 'hit_invulnerable') {
      this.spawnExpandingRing(ev.x, ev.y, ev.z, 0xfff3b0, 2.2, 0.4);
      return;
    }

    if (ev.kind === 'stasis_burst' || ev.kind === 'dash_slam' || ev.kind === 'aegis_pulse') {
      const col =
        ev.kind === 'stasis_burst' ? 0xa855f7 : ev.kind === 'aegis_pulse' ? 0x10f5b5 : 0x00e5ff;
      this.spawnExpandingRing(ev.x, 0.15, ev.z, col, ev.radius || 3.0, 0.55);
      for (let i = 0; i < 10; i++) {
        this.spawnParticle(ev.x, 0.6, ev.z, col, 0.22, 0.5, 5.5);
      }
      return;
    }

    if (ev.kind === 'uplink_arrive') {
      this.spawnExpandingRing(ev.x, 0.15, ev.z, ev.side === 'player' ? 0x00e5ff : 0xff3b5c, 3.2, 0.65);
      return;
    }

    if (ev.kind === 'drone_explode' || ev.kind === 'node_explode' || ev.kind === 'core_explode') {
      const count = ev.kind === 'core_explode' ? 32 : ev.kind === 'node_explode' ? 20 : 8;
      const spread = ev.kind === 'core_explode' ? 11.0 : ev.kind === 'node_explode' ? 7.5 : 4.2;
      const col = ev.side === 'player' ? 0x00e5ff : 0xff4560;
      this.spawnExpandingRing(
        ev.x,
        0.2,
        ev.z,
        0xffa520,
        ev.kind === 'core_explode' ? 10 : ev.kind === 'node_explode' ? 6 : 2.2,
        0.7
      );
      for (let i = 0; i < count; i++) {
        this.spawnParticle(ev.x, ev.y, ev.z, i % 2 === 0 ? col : 0xff9f1c, 0.35, 0.85, spread);
      }
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    color: number,
    size: number,
    maxAge: number,
    speed: number
  ): void {
    if (this.particles.length > 140) return;
    const mesh = new THREE.Mesh(
      this.sphereGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 })
    );
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size / 0.24);
    this.scene.add(mesh);
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.4 + Math.random() * 0.7);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3(Math.cos(a) * sp, 1.8 + Math.random() * speed * 0.5, Math.sin(a) * sp),
      age: 0,
      maxAge,
      scaleRate: -0.9,
    });
  }

  private spawnExpandingRing(
    x: number,
    y: number,
    z: number,
    color: number,
    maxRadius: number,
    maxAge: number
  ): void {
    const ring = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y, z);
    ring.scale.setScalar(0.3);
    this.scene.add(ring);
    this.particles.push({
      mesh: ring,
      vel: new THREE.Vector3(0, 0, 0),
      age: 0,
      maxAge,
      scaleRate: maxRadius / maxAge,
    });
  }

  private updateParticles(dt: number): void {
    const alive: ParticleBurst[] = [];
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        const mat = (p.mesh as THREE.Mesh).material as THREE.Material;
        mat.dispose();
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.scaleRate > 0) {
        const s = 0.3 + p.age * p.scaleRate;
        p.mesh.scale.setScalar(s);
      } else {
        p.vel.y -= 6.5 * dt;
      }
      const mat = (p.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - p.age / p.maxAge);
      alive.push(p);
    }
    this.particles = alive;
  }

  private updateFloatingLabels(dt: number): void {
    const alive: FloatingLabel[] = [];
    for (const fl of this.floatingLabels) {
      fl.age += dt;
      if (fl.age >= fl.maxAge) {
        fl.el.remove();
        continue;
      }
      fl.wy += dt * 1.45;
      const proj = this.sceneMgr.projectToScreen(fl.wx, fl.wy, fl.wz);
      if (proj.visible) {
        fl.el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -50%)`;
        fl.el.style.opacity = `${Math.max(0, 1 - Math.pow(fl.age / fl.maxAge, 1.6))}`;
      } else {
        fl.el.style.opacity = '0';
      }
      alive.push(fl);
    }
    this.floatingLabels = alive;
  }

  public dispose(): void {
    for (const s of ['player', 'bot'] as Side[]) {
      this.scene.remove(this.operativeVisuals[s].root);
      this.operativeVisuals[s].hpBarEl.remove();
    }
    for (const vis of this.droneVisuals.values()) {
      this.scene.remove(vis.root);
      vis.hpBarEl.remove();
    }
    for (const vis of this.structureVisuals.values()) {
      this.scene.remove(vis.root);
      this.scene.remove(vis.laserLine);
      vis.hpBarEl.remove();
    }
    for (const obj of this.projectileVisuals.values()) this.scene.remove(obj);
    for (const grp of this.zoneVisuals.values()) this.scene.remove(grp);
    for (const p of this.particles) this.scene.remove(p.mesh);
    for (const fl of this.floatingLabels) fl.el.remove();
    this.scene.remove(this.moveMarker);
    this.labelsRoot.innerHTML = '';
  }
}
