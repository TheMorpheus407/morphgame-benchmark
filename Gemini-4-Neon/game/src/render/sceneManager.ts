/**
 * Three.js WebGL2 scene, cyberpunk suspended data-viaduct arena,
 * lighting, skybox horizon, and MOBA camera controller for SEKTOR NULL.
 */

import * as THREE from 'three';
import { MAP } from '../config/balance';
import { cloneStatic, type GameAssets } from './assetLoader';

export class SceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  /** Camera look-at focus point on ground plane */
  public camTarget = new THREE.Vector3(MAP.spawnX.player + 4, 0.4, 0);
  public cameraLocked = true;
  public manualCameraOverride = false;
  private readonly camOffset = new THREE.Vector3(0, 18.8, 15.6);

  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rainPoints: THREE.Points;
  private rainPositions: Float32Array;
  private animClock = 0;

  constructor(canvas: HTMLCanvasElement, assets: GameAssets) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060a14);
    this.scene.fog = new THREE.FogExp2(0x070c18, 0.0052);

    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      360
    );
    this.updateCameraTransform();

    // Lighting — balanced bright cyberpunk readability so every unit & face pops cleanly
    const hemi = new THREE.HemisphereLight(0x88b4e8, 0x1a1e30, 1.25);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xf2f6ff, 2.2);
    this.keyLight.position.set(16, 36, 22);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 6;
    this.keyLight.shadow.camera.far = 95;
    const d = 34;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle colored directional rim lights reinforcing Player (West cyan) vs Bot (East crimson) halves
    const westRim = new THREE.DirectionalLight(0x00d8ff, 0.65);
    westRim.position.set(-45, 16, -12);
    this.scene.add(westRim);

    const eastRim = new THREE.DirectionalLight(0xff3858, 0.65);
    eastRim.position.set(45, 16, -12);
    this.scene.add(eastRim);

    // Build cyberpunk viaduct world
    this.buildSkybox(assets);
    this.buildArenaDeck(assets);
    this.buildDistantMegacity();
    this.buildEdgeProps(assets);

    // Atmospheric subtle cyberpunk rain/data motes (very lightweight 1 draw call)
    const rainCount = 420;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 160;
      this.rainPositions[i * 3 + 1] = Math.random() * 24 + 1;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.14,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rGeo, rMat);
    this.scene.add(this.rainPoints);

    window.addEventListener('resize', this.handleResize);
  }

  private buildSkybox(assets: GameAssets): void {
    // Open-ended wide panoramic night megacity horizon cylinder around the viaduct
    const skyGeo = new THREE.CylinderGeometry(185, 185, 120, 48, 1, true);
    assets.textures.skyboxHorizon.repeat.set(3, 1);
    const skyMat = new THREE.MeshBasicMaterial({
      map: assets.textures.skyboxHorizon,
      side: THREE.BackSide,
      fog: false,
      color: 0x9bb5d8,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 14, 0);
    this.scene.add(skyMesh);
  }

  private buildArenaDeck(assets: GameAssets): void {
    const deckAlbedo = assets.textures.laneDeckAlbedo;
    const deckNormal = assets.textures.laneDeckNormal;
    const deckRough = assets.textures.laneDeckRoughness;

    // Main lane deck (-54 to +54, width 18.8m)
    const laneAlbedo = deckAlbedo.clone();
    laneAlbedo.needsUpdate = true;
    laneAlbedo.repeat.set(16, 3);
    const laneNormal = deckNormal.clone();
    laneNormal.needsUpdate = true;
    laneNormal.repeat.set(16, 3);
    const laneRough = deckRough.clone();
    laneRough.needsUpdate = true;
    laneRough.repeat.set(16, 3);

    const laneMat = new THREE.MeshStandardMaterial({
      map: laneAlbedo,
      normalMap: laneNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: laneRough,
      roughness: 0.62,
      metalness: 0.45,
      color: 0x90a0b8,
    });

    const laneMesh = new THREE.Mesh(new THREE.BoxGeometry(108, 1.2, MAP.laneHalfWidth * 2 + 1.0), laneMat);
    laneMesh.position.set(0, -0.6, 0);
    laneMesh.receiveShadow = true;
    this.scene.add(laneMesh);

    // Base platforms (wider around Cores: x = -74..-50 and +50..+74, width 29m)
    const baseAlbedo = deckAlbedo.clone();
    baseAlbedo.needsUpdate = true;
    baseAlbedo.repeat.set(4, 4.5);
    const baseMat = new THREE.MeshStandardMaterial({
      map: baseAlbedo,
      normalMap: deckNormal,
      roughnessMap: deckRough,
      roughness: 0.58,
      metalness: 0.48,
      color: 0x8d9cb4,
    });

    for (const side of ['player', 'bot'] as const) {
      const sign = side === 'player' ? -1 : 1;
      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(24, 1.2, MAP.baseHalfWidth * 2 + 1.2),
        baseMat
      );
      baseMesh.position.set(sign * 62, -0.6, 0);
      baseMesh.receiveShadow = true;
      this.scene.add(baseMesh);

      // Under-bridge dark industrial viaduct superstructure ribs
      const underMat = new THREE.MeshStandardMaterial({
        color: 0x111722,
        roughness: 0.75,
        metalness: 0.65,
      });
      const underBase = new THREE.Mesh(
        new THREE.BoxGeometry(25, 4.5, MAP.baseHalfWidth * 2 + 2.4),
        underMat
      );
      underBase.position.set(sign * 62, -3.5, 0);
      this.scene.add(underBase);

      // Glowing team-colored Spawn / Uplink Pad decal!
      const padTex = side === 'player' ? assets.textures.basePadPlayer : assets.textures.basePadBot;
      const padMat = new THREE.MeshStandardMaterial({
        map: padTex,
        emissiveMap: padTex,
        emissive: new THREE.Color(side === 'player' ? 0x00d8ff : 0xff3050),
        emissiveIntensity: 0.55,
        roughness: 0.4,
        metalness: 0.5,
      });
      const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.95, 0.08, 32), padMat);
      padMesh.position.set(MAP.spawnX[side], 0.02, 0);
      padMesh.receiveShadow = true;
      this.scene.add(padMesh);

      // Base boundary glowing floor threshold strip at x = ±52 (shows exact Shop/Regen zone!)
      const accent = side === 'player' ? 0x00e5ff : 0xff3b5c;
      const stripMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.78 });
      const boundaryBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, MAP.laneHalfWidth * 2 + 0.6), stripMat);
      boundaryBar.position.set(sign * MAP.baseBoundaryX, 0.025, 0);
      this.scene.add(boundaryBar);

      // Side-distinct longitudinal glowing neon conduit strips along the half-lane!
      for (const zOff of [-MAP.laneHalfWidth + 0.35, -3.2, 3.2, MAP.laneHalfWidth - 0.35]) {
        const isEdge = Math.abs(zOff) > 5;
        const conduitMat = new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: isEdge ? 0.85 : 0.32,
        });
        const conduit = new THREE.Mesh(
          new THREE.BoxGeometry(MAP.baseBoundaryX - 1.5, 0.04, isEdge ? 0.24 : 0.12),
          conduitMat
        );
        conduit.position.set(sign * (MAP.baseBoundaryX * 0.5 + 0.4), 0.02, zOff);
        this.scene.add(conduit);
      }

      // Team-distinct geometric lane chevron/hex floor markings along each half!
      for (let mx = 8; mx <= 48; mx += 10) {
        if (side === 'player') {
          // Cyan Hexagonal Aegis floor rings on Player half
          const hex = new THREE.Mesh(
            new THREE.RingGeometry(1.4, 1.62, 6),
            new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
          );
          hex.rotation.x = -Math.PI / 2;
          hex.position.set(-mx, 0.03, 0);
          this.scene.add(hex);
        } else {
          // Crimson Angled Diamond Vektor floor markers on Bot half
          const dia = new THREE.Mesh(
            new THREE.RingGeometry(1.4, 1.65, 4),
            new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
          );
          dia.rotation.x = -Math.PI / 2;
          dia.position.set(mx, 0.03, 0);
          this.scene.add(dia);
        }
      }

      // Base core point light for dramatic localized glow
      const baseGlow = new THREE.PointLight(accent, 18, 28, 1.4);
      baseGlow.position.set(MAP.coreX[side], 6.5, 0);
      this.scene.add(baseGlow);
    }

    // Center divider junction at x = 0 (neutral high-tech seam)
    const centerBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.06, MAP.laneHalfWidth * 2 + 0.8),
      new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.65 })
    );
    centerBar.position.set(0, 0.025, 0);
    this.scene.add(centerBar);

    const centerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.95, 8),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, 0.03, 0);
    this.scene.add(centerRing);

    // Bridge side girders beneath lane
    const girderMat = new THREE.MeshStandardMaterial({
      color: 0x101624,
      roughness: 0.72,
      metalness: 0.68,
    });
    const underLane = new THREE.Mesh(new THREE.BoxGeometry(108, 3.6, MAP.laneHalfWidth * 2 + 2.0), girderMat);
    underLane.position.set(0, -3.0, 0);
    this.scene.add(underLane);
  }

  private buildEdgeProps(assets: GameAssets): void {
    // Place Higgsfield barrier props along both north and south viaduct borders (outside playable zone!)
    // Place tall Higgsfield street pylons strictly along the FAR NORTH edge (z = -10.0) so they
    // frame the arena dramatically and NEVER occlude any unit or projectile from the camera!
    for (let x = -48; x <= 48; x += 6) {
      const isBotHalf = x > 0;
      const barModel = isBotHalf ? assets.models.prop_barrier_bot : assets.models.prop_barrier;

      // North edge barrier
      const nb = cloneStatic(barModel);
      nb.position.set(x, 0, -MAP.laneHalfWidth - 0.65);
      this.scene.add(nb);

      // South edge barrier (low-profile, rotated to face inward, never obscures lane)
      const sb = cloneStatic(barModel);
      sb.position.set(x, 0, MAP.laneHalfWidth + 0.85);
      sb.rotation.y = Math.PI;
      sb.scale.set(1, 0.68, 1);
      this.scene.add(sb);
    }

    // Tall neon viaduct pylons along far north edge only (every 14m)
    for (let x = -49; x <= 49; x += 14) {
      if (Math.abs(x) < 3) continue;
      const isBotHalf = x > 0;
      const pylonModel = isBotHalf ? assets.models.prop_pylon_bot : assets.models.prop_pylon;
      const pylon = cloneStatic(pylonModel);
      pylon.position.set(x, 0, -MAP.laneHalfWidth - 1.35);
      pylon.rotation.y = Math.PI; // hood leans slightly over the far edge toward lane
      this.scene.add(pylon);
    }

    // Rear base boundary pylons framing both Bases
    for (const side of ['player', 'bot'] as const) {
      const sign = side === 'player' ? -1 : 1;
      const pylonModel = side === 'bot' ? assets.models.prop_pylon_bot : assets.models.prop_pylon;
      const barModel = side === 'bot' ? assets.models.prop_barrier_bot : assets.models.prop_barrier;

      for (const bx of [55, 62, 69]) {
        const nb = cloneStatic(barModel);
        nb.position.set(sign * bx, 0, -MAP.baseHalfWidth - 0.6);
        this.scene.add(nb);
      }
      for (const bz of [-11, -5, 5, 11]) {
        const rearP = cloneStatic(pylonModel);
        rearP.position.set(sign * 73.2, 0, bz);
        rearP.rotation.y = side === 'player' ? -Math.PI / 2 : Math.PI / 2;
        this.scene.add(rearP);
      }
    }
  }

  private buildDistantMegacity(): void {
    // Lightweight instanced megacity skyscrapers rising from the abyss far below & beyond the viaduct
    const count = 90;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0c1322,
      roughness: 0.6,
      metalness: 0.5,
    });
    const towers = new THREE.InstancedMesh(geo, mat, count);
    const stripGeo = new THREE.BoxGeometry(1.02, 0.14, 1.02);
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x00c8ff });
    const crimMat = new THREE.MeshBasicMaterial({ color: 0xff2f55 });
    const cyanStrips = new THREE.InstancedMesh(stripGeo, cyanMat, count);
    const crimStrips = new THREE.InstancedMesh(stripGeo, crimMat, count);

    const dummy = new THREE.Object3D();
    let ci = 0;
    let ri = 0;

    // Deterministic seeded layout
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const bx = (rand() - 0.5) * 240;
      const north = i % 3 !== 0; // more skyline visible behind the lane (north = -Z)
      const bz = north ? -(24 + rand() * 88) : 26 + rand() * 60;
      const w = 5 + rand() * 11;
      const d = 5 + rand() * 11;
      const h = 30 + rand() * 75;
      const topY = -8 + rand() * 24;
      dummy.position.set(bx, topY - h * 0.5, bz);
      dummy.scale.set(w, h, d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      // Glowing crown strip matching west (cyan) / east (crimson) territories
      dummy.position.set(bx, topY - 1.2, bz);
      dummy.scale.set(w, 1.2, d);
      dummy.updateMatrix();
      if (bx < 0) {
        cyanStrips.setMatrixAt(ci++, dummy.matrix);
      } else {
        crimStrips.setMatrixAt(ri++, dummy.matrix);
      }
    }
    cyanStrips.count = ci;
    crimStrips.count = ri;
    towers.instanceMatrix.needsUpdate = true;
    cyanStrips.instanceMatrix.needsUpdate = true;
    crimStrips.instanceMatrix.needsUpdate = true;

    this.scene.add(towers);
    this.scene.add(cyanStrips);
    this.scene.add(crimStrips);
  }

  public snapToPosition(x: number, z: number): void {
    this.camTarget.x = Math.max(-MAP.halfLength + 6, Math.min(MAP.halfLength - 6, x));
    this.camTarget.z = Math.max(-10, Math.min(10, z * 0.55));
    this.updateCameraTransform();
  }

  public panCamera(dx: number, dz: number): void {
    this.cameraLocked = false;
    this.camTarget.x = Math.max(-MAP.halfLength + 6, Math.min(MAP.halfLength - 6, this.camTarget.x + dx));
    this.camTarget.z = Math.max(-12, Math.min(12, this.camTarget.z + dz));
    this.updateCameraTransform();
  }

  public update(dt: number, followX: number, followZ: number): void {
    this.animClock += dt;
    if (this.manualCameraOverride) return;
    if (this.cameraLocked) {
      const tx = Math.max(-MAP.halfLength + 6, Math.min(MAP.halfLength - 6, followX));
      const tz = Math.max(-9, Math.min(9, followZ * 0.45));
      const alpha = 1 - Math.exp(-dt * 10);
      this.camTarget.x += (tx - this.camTarget.x) * alpha;
      this.camTarget.z += (tz - this.camTarget.z) * alpha;
    }
    this.updateCameraTransform();

    // Update shadow camera to follow active viewport region cleanly
    this.keyLight.position.set(this.camTarget.x + 14, 34, this.camTarget.z + 20);
    this.keyLight.target.position.set(this.camTarget.x, 0, this.camTarget.z);
    this.keyLight.target.updateMatrixWorld();

    // Animate drifting cyberpunk rain motes
    const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = this.rainPositions;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * 11.0;
      if (arr[i + 1] < 0.2) {
        arr[i + 1] = 24.0;
      }
    }
    posAttr.needsUpdate = true;
  }

  private updateCameraTransform(): void {
    this.camera.position.copy(this.camTarget).add(this.camOffset);
    this.camera.lookAt(this.camTarget);
  }

  public screenToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return { x: hit.x, z: hit.z };
    }
    return null;
  }

  public projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const visible = v.z >= -1 && v.z <= 1;
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      visible,
    };
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
