// NAHT — asset loading. Every production asset the game shows or plays is fetched here once at start-up.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = new URL('../../', import.meta.url).href;

export const MODEL_NAMES = ['operative', 'core', 'core_wreck', 'defense_node', 'defense_node_wreck',
  'drone_breaker', 'drone_gunner', 'drone_wasp', 'prop_antenna', 'prop_barrier', 'prop_container', 'prop_crate',
  'prop_lamp', 'prop_pylon', 'prop_vent'];

export const TEXTURE_NAMES = ['ground_asphalt', 'ground_lane', 'ground_base', 'facade_a', 'facade_b',
  'barrier_panel', 'skyline', 'cracks'];

export const ICON_IDS = ['aug_integrity', 'aug_regen', 'aug_bandwidth', 'aug_bandwidth_regen', 'aug_weapon',
  'aug_compute', 'aug_plating', 'aug_firewall', 'aug_fire_rate', 'aug_range', 'aug_mobility', 'prog_uplink',
  'prog_bolt', 'prog_dash', 'prog_shield', 'prog_jam', 'prog_zone', 'prog_lance'];

export const SFX_IDS = ['attack', 'attack_t3', 'hit_kinetic', 'hit_tech', 'hit_override', 'death', 'respawn',
  'low_integrity', 'bolt', 'bolt_t3', 'dash', 'dash_t3', 'shield', 'shield_t3', 'jam', 'jam_t3', 'zone', 'zone_t3',
  'lance', 'uplink_start', 'uplink_arrive', 'uplink_interrupt', 'drone_shot', 'drone_destroyed', 'node_shot',
  'core_shot', 'node_destroyed', 'core_destroyed', 'structure_blocked', 'wave_spawn', 'purchase', 'purchase_denied',
  'credit', 'ui_hover', 'ui_click', 'ui_open', 'ui_close', 'match_start', 'pause', 'amb_lane'];

export const VOICE_IDS = ['match_start', 'node_outer_enemy', 'node_middle_enemy', 'node_inner_enemy', 'node_own',
  'core_vulnerable', 'victory', 'defeat', 'kill_enemy', 'kill_player', 'uplink_done', 'reinforcement', 'wave',
  'low_integrity', 'respawn'];

export const MUSIC_IDS = ['menu', 'match', 'victory', 'defeat'];

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild fehlt: ' + url));
    img.src = url;
  });
}

async function runLimited(tasks, limit = 6) {
  let i = 0;
  const worker = async () => {
    while (i < tasks.length) {
      const t = tasks[i++];
      await t();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
}

export class Assets {
  constructor() {
    this.models = {};
    this.textures = {};
    this.icons = {};
    this.images = {};
    this.audio = {};
    this.errors = [];
  }

  url(p) { return new URL(p, BASE).href; }
  iconUrl(id) { return this.url('assets/icons/' + id + '.png'); }

  async fetchAudio(id, candidates) {
    let lastErr = null;
    for (const p of candidates) {
      try {
        const res = await fetch(this.url(p));
        if (!res.ok) { lastErr = new Error(res.status + ' ' + p); continue; }
        this.audio[id] = await res.arrayBuffer();
        return;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('Audio fehlt: ' + id);
  }

  async loadTexture(name) {
    const tex = await new THREE.TextureLoader().loadAsync(this.url('assets/textures/' + name + '.webp'));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    this.textures[name] = tex;
  }

  // What the main menu needs: title art and the menu music. Everything else loads in the background.
  async loadEssential() {
    const jobs = [
      () => loadImage(this.url('assets/art/title.webp')).then((img) => { this.images.title = img; }),
      () => this.fetchAudio('music_menu', ['assets/audio/music/menu.ogg', 'assets/audio/music_menu.ogg'])
    ];
    await Promise.all(jobs.map((j) => j().catch((e) => { this.errors.push(e.message); throw e; })));
  }

  async loadRest(onProgress) {
    const loader = new GLTFLoader();
    const tasks = [];
    let done = 0;
    const add = (label, fn) => tasks.push(async () => {
      try { await fn(); } catch (e) { this.errors.push(label + ': ' + (e && e.message ? e.message : e)); }
      done++;
      onProgress(done / tasks.length);
    });
    for (const name of MODEL_NAMES) {
      add('Modell ' + name, async () => {
        const gltf = await loader.loadAsync(this.url('assets/models/' + name + '.glb'));
        this.models[name] = gltf;
      });
    }
    for (const name of TEXTURE_NAMES) add('Textur ' + name, () => this.loadTexture(name));
    for (const id of ICON_IDS) add('Icon ' + id, () => loadImage(this.iconUrl(id)).then((img) => { this.icons[id] = img; }));
    add('Porträt', () => loadImage(this.url('assets/models/operative_preview.png')).then((img) => { this.images.portrait = img; }));
    for (const id of SFX_IDS) add('Effekt ' + id, () => this.fetchAudio('sfx_' + id, ['assets/audio/sfx/' + id + '.ogg']));
    for (const id of VOICE_IDS) add('Stimme ' + id, () => this.fetchAudio('voice_' + id, ['assets/audio/voice/' + id + '.ogg']));
    for (const id of MUSIC_IDS) {
      if (id === 'menu') continue;
      add('Musik ' + id, () => this.fetchAudio('music_' + id, ['assets/audio/music/' + id + '.ogg', 'assets/audio/' + id + '.ogg']));
    }
    await runLimited(tasks, 6);
    if (this.errors.length) throw new Error(this.errors.join(' | '));
  }
}
