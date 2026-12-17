/**
 * Preloads all Higgsfield-derived 3D GLB models and PBR textures via Three.js GLTFLoader.
 * Properly clones SkinnedMesh hierarchies using SkeletonUtils.clone().
 */

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface GameAssets {
  models: {
    operative_player: LoadedModel;
    operative_bot: LoadedModel;
    drone_assault: LoadedModel;
    drone_assault_bot: LoadedModel;
    drone_ranged: LoadedModel;
    drone_ranged_bot: LoadedModel;
    drone_siege: LoadedModel;
    drone_siege_bot: LoadedModel;
    defense_node: LoadedModel;
    defense_node_bot: LoadedModel;
    defense_node_destroyed: LoadedModel;
    core: LoadedModel;
    core_bot: LoadedModel;
    core_destroyed: LoadedModel;
    prop_pylon: LoadedModel;
    prop_pylon_bot: LoadedModel;
    prop_barrier: LoadedModel;
    prop_barrier_bot: LoadedModel;
  };
  textures: {
    laneDeckAlbedo: THREE.Texture;
    laneDeckNormal: THREE.Texture;
    laneDeckRoughness: THREE.Texture;
    basePadPlayer: THREE.Texture;
    basePadBot: THREE.Texture;
    skyboxHorizon: THREE.Texture;
  };
}

const MODEL_PATHS: Record<keyof GameAssets['models'], string> = {
  operative_player: './assets/models/operative_player.glb',
  operative_bot: './assets/models/operative_bot.glb',
  drone_assault: './assets/models/drone_assault.glb',
  drone_assault_bot: './assets/models/drone_assault_bot.glb',
  drone_ranged: './assets/models/drone_ranged.glb',
  drone_ranged_bot: './assets/models/drone_ranged_bot.glb',
  drone_siege: './assets/models/drone_siege.glb',
  drone_siege_bot: './assets/models/drone_siege_bot.glb',
  defense_node: './assets/models/defense_node.glb',
  defense_node_bot: './assets/models/defense_node_bot.glb',
  defense_node_destroyed: './assets/models/defense_node_destroyed.glb',
  core: './assets/models/core.glb',
  core_bot: './assets/models/core_bot.glb',
  core_destroyed: './assets/models/core_destroyed.glb',
  prop_pylon: './assets/models/prop_pylon.glb',
  prop_pylon_bot: './assets/models/prop_pylon_bot.glb',
  prop_barrier: './assets/models/prop_barrier.glb',
  prop_barrier_bot: './assets/models/prop_barrier_bot.glb',
};

function enhanceMaterials(root: THREE.Object3D, castShadow: boolean): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      m.frustumCulled = false; // prevents skinned meshes disappearing during animation
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.envMapIntensity = 1.1;
          mat.needsUpdate = true;
        }
      }
    }
  });
}

export async function loadAllAssets(onProgress?: (pct: number) => void): Promise<GameAssets> {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();

  const modelKeys = Object.keys(MODEL_PATHS) as Array<keyof GameAssets['models']>;
  const totalCount = modelKeys.length + 6;
  let loadedCount = 0;

  const bump = () => {
    loadedCount++;
    if (onProgress) onProgress(Math.min(100, Math.round((loadedCount / totalCount) * 100)));
  };

  const modelResults = await Promise.all(
    modelKeys.map(async (key) => {
      const gltf: GLTF = await gltfLoader.loadAsync(MODEL_PATHS[key]);
      const isCastShadow = !key.startsWith('prop_');
      enhanceMaterials(gltf.scene, isCastShadow);
      bump();
      return [key, { scene: gltf.scene, animations: gltf.animations }] as const;
    })
  );

  const loadTex = async (url: string, srgb: boolean, repeat = false): Promise<THREE.Texture> => {
    const t = await texLoader.loadAsync(url);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
    }
    t.anisotropy = 8;
    bump();
    return t;
  };

  const [
    laneDeckAlbedo,
    laneDeckNormal,
    laneDeckRoughness,
    basePadPlayer,
    basePadBot,
    skyboxHorizon,
  ] = await Promise.all([
    loadTex('./assets/textures/lane_deck_albedo.webp', true, true),
    loadTex('./assets/textures/lane_deck_normal.png', false, true),
    loadTex('./assets/textures/lane_deck_roughness.webp', false, true),
    loadTex('./assets/textures/base_pad_player.webp', true, false),
    loadTex('./assets/textures/base_pad_bot.webp', true, false),
    loadTex('./assets/textures/skybox_horizon.webp', true, true),
  ]);

  const models = Object.fromEntries(modelResults) as GameAssets['models'];

  return {
    models,
    textures: {
      laneDeckAlbedo,
      laneDeckNormal,
      laneDeckRoughness,
      basePadPlayer,
      basePadBot,
      skyboxHorizon,
    },
  };
}

export function cloneSkinned(model: LoadedModel): THREE.Object3D {
  const clone = SkeletonUtils.clone(model.scene);
  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.frustumCulled = false;
      // Clone materials so hit-flash emissive tinting doesn't bleed across units
      if (Array.isArray(m.material)) {
        m.material = m.material.map((mat) => mat.clone());
      } else if (m.material) {
        m.material = m.material.clone();
      }
    }
  });
  return clone;
}

export function cloneStatic(model: LoadedModel, cloneMaterials = false): THREE.Object3D {
  const clone = model.scene.clone(true);
  if (cloneMaterials) {
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (Array.isArray(m.material)) {
          m.material = m.material.map((mat) => mat.clone());
        } else if (m.material) {
          m.material = m.material.clone();
        }
      }
    });
  }
  return clone;
}
