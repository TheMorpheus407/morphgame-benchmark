const SCORE_FILES = {
  menu: new URL('../assets/audio/menu.opus', import.meta.url).href,
  match: new URL('../assets/audio/match.opus', import.meta.url).href
};

const VOICE_KEYS = [
  'match-start', 'practice-start', 'node-ally', 'node-hostile', 'core-ally', 'core-hostile',
  'death-ally', 'death-hostile', 'respawn', 'uplink-start', 'uplink-interrupted', 'uplink-arrived',
];
const VOICE_URLS = Object.fromEntries(VOICE_KEYS.map(key => [
  key, new URL(`../assets/audio/voice/${key}.opus`, import.meta.url).href,
]));

const INITIAL_VOLUMES = { music: 0.67, fx: 0.77, voice: 0.80 };
const CUE_GAP = {
  drone_attack: 0.15, node_attack: 0.20, core_attack: 0.30,
  drone_destroyed: 0.19, hit: 0.08, blocked: 0.13, basic_attack: 0.08,
  wave: 0.9, ui_click: 0.07, program_denied: 0.24, purchase_denied: 0.20,
};
const RESULT = { player: 'victory', bot: 'defeat' };
const MAX_AUDIBLE_RANGE = 55;

function volume(value, fallback) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

function clip(value, bound = 1) {
  return Math.max(-bound, Math.min(bound, value));
}

function shots() {
  return {
    basic_attack(s) {
      s.noise(0, 0.115, 0.16, 2320, 440, 2.1);
      s.tone(0.007, 0.155, 172, 54, 0.28, 'triangle');
      s.tone(0.018, 0.082, 498, 117, 0.065, 'sawtooth');
    },
    drone_attack(s) {
      s.tone(0, 0.09, 1130, 570, 0.078, 'sine');
      s.noise(0.005, 0.063, 0.048, 2500, 1490, 2.9, 'highpass');
    },
    node_attack(s) {
      s.noise(0, 0.21, 0.12, 890, 190, 2.6);
      s.tone(0.016, 0.25, 265, 56, 0.235, 'triangle');
      s.tone(0.044, 0.17, 850, 190, 0.08, 'sawtooth');
    },
    core_attack(s) {
      s.tone(0, 0.36, 116, 42, 0.31, 'triangle');
      s.tone(0.025, 0.23, 673, 91, 0.10, 'sawtooth');
      s.tone(0.079, 0.17, 379, 66, 0.14, 'triangle');
      s.noise(0, 0.43, 0.14, 1450, 130, 3.1);
    },
    bolt(s, tier) {
      s.tone(0, 0.19, 399 * tier, 1215 * tier, 0.14, 'sine');
      s.tone(0.027, 0.22, 784 * tier, 227 * tier, 0.12, 'triangle');
      s.noise(0.017, 0.22, 0.115, 1490 * tier, 655, 5.3);
    },
    dash(s, tier) {
      s.noise(0, 0.30, 0.25, 380, 4900 * tier, 0.9);
      s.tone(0.025, 0.19, 98, 207 * tier, 0.18, 'triangle');
      s.noise(0.15, 0.12, 0.086, 1700, 1210, 2.8);
    },
    shield(s, tier) {
      s.chord([261.63, 349.23, 523.25, 783.99], 0.47 * tier, 0.072, 0.029, 0);
      s.noise(0.026, 0.43 * tier, 0.084, 970, 2810, 4.7);
      s.tone(0, 0.23, 172, 301, 0.095, 'sine');
    },
    snare(s, tier) {
      s.tone(0, 0.27, 1710 * tier, 277, 0.12, 'triangle');
      s.noise(0.025, 0.14, 0.12, 3600, 890, 8.0);
      s.tone(0.11, 0.19, 229, 204, 0.18, 'square');
    },
    zone(s, tier) {
      s.tone(0, 0.63 * tier, 67, 54, 0.24, 'triangle');
      [0.0, 0.11, 0.23].forEach((time, i) => {
        s.tone(time, 0.36 * tier, 329 + 29 * i, 289 + i * 82, 0.097, 'sine');
        s.noise(time + 0.026, 0.27, 0.091, 270 + i * 229, 770 + i * 87, 3.5);
      });
    },
    override(s, tier) {
      s.tone(0, 0.49 * tier, 65, 36, 0.34, 'triangle');
      s.noise(0.013, 0.40, 0.23, 750, 3110 * tier, 5.4);
      s.tone(0.077, 0.29, 1049, 129, 0.15, 'sawtooth');
      s.tone(0.14, 0.37, 528, 544, 0.125, 'triangle');
    },
    hit(s, _tier, detail) {
      const strength = clip((detail.amount ?? 35) / 160);
      const gain = 0.11 + strength * 0.075;
      if (detail.damageType === 'tech' || detail.damage_type === 'tech') {
        s.tone(0, 0.14, 1700, 540, gain * 0.75, 'sine');
        s.noise(0.009, 0.115, gain, 2190, 960, 6);
      } else if (detail.damageType === 'override' || detail.damage_type === 'override') {
        s.tone(0, 0.26, 334, 48, gain, 'triangle');
        s.noise(0.01, 0.21, gain * 1.2, 1068, 280, 4.8);
      } else {
        s.tone(0, 0.106, 144, 53, gain, 'triangle');
        s.noise(0.007, 0.095, gain * 0.85, 1080, 620, 3.3);
      }
    },
    blocked(s) {
      s.tone(0, 0.16, 370, 351, 0.13, 'triangle');
      s.tone(0.015, 0.245, 1009, 981, 0.09, 'sine');
      s.noise(0.009, 0.16, 0.102, 3890, 2810, 7.5);
    },
    drone_destroyed(s) {
      s.noise(0, 0.24, 0.16, 780, 319, 2.7);
      s.tone(0.013, 0.23, 684, 120, 0.14, 'triangle');
      s.tone(0.045, 0.19, 177, 45, 0.15, 'sine');
    },
    node_destroyed(s) {
      s.noise(0, 0.68, 0.30, 1080, 360, 1.45);
      s.tone(0, 0.73, 126, 37, 0.32, 'triangle');
      [0.04, 0.12, 0.24].forEach((t, i) => {
        s.tone(t, 0.26, 1010 - i * 241, 400 - i * 138, 0.10);
        s.noise(t, 0.22, 0.10, 2000 + i * 386, 890, 4.5);
      });
    },
    core_destroyed(s) {
      s.tone(0, 1.28, 94, 29, 0.33, 'triangle');
      s.noise(0.07, 0.96, 0.29, 795, 150, 1.3);
      s.tone(0.20, 0.82, 309, 73, 0.18, 'sawtooth');
      s.noise(0.35, 0.53, 0.22, 390, 1760, 2.1);
      s.tone(0.5, 0.63, 529, 146, 0.16, 'triangle');
    },
    death(s) {
      s.tone(0, 0.51, 164, 37, 0.28, 'triangle');
      s.tone(0.075, 0.37, 693, 176, 0.15);
      s.noise(0.07, 0.41, 0.108, 1980, 248, 4.0);
      s.tone(0.28, 0.29, 244, 102, 0.093, 'triangle');
    },
    respawn(s) {
      s.chord([146.83, 220.0, 329.63, 587.33], 0.61, 0.12, 0.064);
      s.noise(0, 0.43, 0.115, 510, 3700, 4.3);
    },
    purchase(s, tier) {
      s.chord([440, 587.33, 880 * tier], 0.27, 0.105, 0.048);
      s.noise(0.006, 0.065, 0.09, 2340, 1150, 5.6);
    },
    purchase_denied(s) {
      s.tone(0.005, 0.16, 255, 219, 0.15, 'triangle');
      s.tone(0.125, 0.15, 177, 143, 0.13, 'triangle');
    },
    program_denied(s) {
      s.tone(0, 0.18, 252, 125, 0.145, 'triangle');
      s.noise(0.009, 0.085, 0.09, 1330, 840, 3.7);
    },
    uplink_start(s, tier) {
      s.chord([220, 329.63, 440 * tier, 659.25 * tier], 0.79, 0.085, 0.12);
      s.noise(0, 0.65, 0.08, 530, 4390 * tier, 6.8);
    },
    uplink_interrupted(s) {
      s.noise(0.005, 0.37, 0.17, 2520, 430, 4.7);
      s.tone(0.029, 0.38, 659.25, 171, 0.13, 'sawtooth');
      s.tone(0.12, 0.21, 377, 94, 0.12, 'triangle');
    },
    uplink_arrived(s, tier) {
      s.noise(0, 0.56, 0.19, 220, 2087 * tier, 4);
      s.chord([293.66, 440, 587.33, 880 * tier], 0.54, 0.10, 0.074);
    },
    victory(s) {
      s.chord([146.83, 220.0, 293.66, 440, 554.37, 659.25], 1.48, 0.107, 0.092, 0.10);
      s.tone(0, 1.75, 73.42, 73.42, 0.13, 'triangle');
      s.noise(0, 0.78, 0.145, 600, 1900, 2.6);
    },
    defeat(s) {
      s.chord([293.66, 233.08, 174.61, 146.83, 98], 1.42, 0.115, 0.129, 0.12);
      s.tone(0.055, 1.88, 73.42, 53.0, 0.19, 'triangle');
      s.noise(0.06, 0.83, 0.17, 1120, 215, 3.1);
    },
    wave(s) {
      s.tone(0, 0.26, 87, 102, 0.06, 'triangle');
      s.tone(0.105, 0.28, 122, 98, 0.051, 'triangle');
    },
    ui_click(s) {
      s.tone(0, 0.11, 488, 374, 0.075, 'triangle');
      s.noise(0.008, 0.059, 0.041, 1990, 1500, 4.8);
    },
    shop_open(s) {
      s.chord([311.13, 466.16, 622.25], 0.31, 0.076, 0.06);
      s.noise(0.004, 0.17, 0.075, 570, 1705, 4.75);
    },
    match_start(s) {
      s.chord([146.83, 220, 293.66, 349.23], 0.82, 0.09, 0.075);
      s.noise(0, 0.37, 0.13, 420, 980, 2.6);
    },
    practice_start(s) {
      s.chord([293.66, 440, 587.33], 0.59, 0.071, 0.057);
      s.noise(0, 0.32, 0.10, 780, 1740, 4.5);
    },
    reset(s) {
      s.tone(0, 0.16, 831, 481, 0.10, 'sine');
      s.tone(0.12, 0.19, 479, 878, 0.11, 'triangle');
      s.noise(0.0, 0.31, 0.10, 1200, 2980, 4.6);
    }
  };
}

const EFFECTS = shots();
const LOCAL_UI = new Set(['purchase', 'purchase_denied', 'program_denied', 'ui_click', 'shop_open']);
const GLOBAL_CUES = new Set(['death', 'respawn', 'node_destroyed', 'core_destroyed', 'match_end', 'match_start', 'practice_start', 'wave', 'reset']);
const SIDE_CUES = new Set(['death', 'node_destroyed', 'core_destroyed']);
const VOICE_TRIGGER = {
  match_start: () => ['match-start', 4],
  practice_start: () => ['practice-start', 4],
  node_destroyed: ({ side }) => side === 'player' ? ['node-ally', 5] : ['node-hostile', 5],
  core_destroyed: ({ side }) => side === 'player' ? ['core-ally', 7] : ['core-hostile', 7],
  death: ({ side }) => side === 'player' ? ['death-ally', 5] : ['death-hostile', 5],
  respawn: ({ side }) => side === 'player' ? ['respawn', 3] : null,
  uplink_start: ({ side }) => side === 'player' ? ['uplink-start', 2] : null,
  uplink_interrupted: ({ side }) => side === 'player' ? ['uplink-interrupted', 3] : null,
  uplink_arrived: ({ side }) => side === 'player' ? ['uplink-arrived', 3] : null
};

export class AudioDirector {
  constructor(volumes = INITIAL_VOLUMES) {
    this.volumes = { ...INITIAL_VOLUMES };
    Object.entries(volumes).forEach(([key, value]) => {
      if (key in this.volumes) this.volumes[key] = volume(value, this.volumes[key]);
    });
    this.scene = 'menu';
    this.sceneRevision = 0;
    this.voiceRevision = 0;
    this.paused = false;
    this.lastCue = new Map();
    this.bufferPromises = new Map();
    this.pendingVoice = [];
    this.voiceLoading = false;
    this.currentVoice = null;
    this.track = null;
    this.context = null;
  }

  unlock() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return Promise.resolve();
      this.context = new AudioContextClass();
      this.music = this.context.createGain();
      this.musicDuck = this.context.createGain();
      this.fx = this.context.createGain();
      this.fxDuck = this.context.createGain();
      this.voice = this.context.createGain();
      this.master = this.context.createDynamicsCompressor();
      this.master.threshold.value = -8;
      this.master.knee.value = 10;
      this.master.ratio.value = 10;
      this.master.attack.value = 0.003;
      this.master.release.value = 0.20;
      this.music.connect(this.musicDuck).connect(this.master);
      this.fx.connect(this.fxDuck).connect(this.master);
      this.voice.connect(this.master);
      this.master.connect(this.context.destination);
      this.music.gain.value = this.volumes.music * (this.paused ? 0.22 : 0.79);
      this.fx.gain.value = this.volumes.fx * 0.58;
      this.voice.gain.value = this.volumes.voice * 0.96;
      this.renderScene();
      Object.values(VOICE_URLS).forEach(url => this.load(url));
    }
    if (this.context.state === 'suspended') return this.context.resume().catch(() => {});
    return Promise.resolve();
  }

  setScene(scene) {
    if (this.scene === scene) return;
    this.scene = scene;
    this.sceneRevision++;
    this.lastCue.clear();
    if (scene === 'result') {
      this.pendingVoice = this.pendingVoice.filter(item => item.priority >= 7);
      if (this.currentVoice?.priority < 7) this.stopSpeech();
    } else {
      this.voiceRevision++;
      this.pendingVoice.length = 0;
      this.stopSpeech();
    }
    this.renderScene();
  }

  setVolumes(next) {
    for (const key of Object.keys(INITIAL_VOLUMES)) {
      this.volumes[key] = volume(next[key], this.volumes[key]);
    }
    if (this.context) {
      const now = this.context.currentTime;
      this.music.gain.setTargetAtTime(this.volumes.music * (this.paused ? 0.22 : 0.79), now, 0.05);
      this.fx.gain.setTargetAtTime(this.volumes.fx * 0.58, now, 0.05);
      this.voice.gain.setTargetAtTime(this.volumes.voice * 0.96, now, 0.05);
      this.updateDucking();
    }
  }

  setPaused(paused) {
    this.paused = paused;
    this.setVolumes(this.volumes);
  }

  load(url) {
    if (!this.bufferPromises.has(url)) {
      this.bufferPromises.set(url, fetch(url)
        .then(response => {
          if (!response.ok) throw new Error('Audio konnte nicht geladen werden.');
          return response.arrayBuffer();
        })
        .then(data => this.context.decodeAudioData(data))
        .catch(() => {
          this.bufferPromises.delete(url);
          return null;
        }));
    }
    return this.bufferPromises.get(url);
  }

  async renderScene() {
    if (!this.context) return;
    const revision = this.sceneRevision;
    const sceneKey = this.scene === 'menu' ? 'menu' : this.scene === 'result' ? null : 'match';
    if (this.track?.key === sceneKey) return;
    const old = this.track;
    if (!sceneKey) {
      this.fadeTrack(old);
      this.track = null;
      return;
    }
    const buffer = await this.load(SCORE_FILES[sceneKey]);
    if (revision !== this.sceneRevision || !buffer) return;
    const time = this.context.currentTime;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(1, time + 0.64);
    gain.connect(this.music);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loopEnd = buffer.duration;
    source.loop = true;
    source.connect(gain);
    source.start(time);
    source.addEventListener('ended', () => { source.disconnect(); gain.disconnect(); }, { once: true });
    this.track = { source, gain, key: sceneKey };
    this.fadeTrack(old);
  }

  fadeTrack(track) {
    if (!track) return;
    const time = this.context.currentTime;
    track.gain.gain.cancelAndHoldAtTime(time);
    track.gain.gain.setTargetAtTime(0.0001, time, 0.18);
    track.source.stop(time + 1.06);
  }

  cue(name, detail = {}) {
    if (!this.context) return;
    const side = detail.side ?? 'player';
    if (LOCAL_UI.has(name) && side !== 'player') return;
    const now = this.context.currentTime;
    const cueKey = SIDE_CUES.has(name) ? `${name}:${side}` : name;
    const elapsed = now - (this.lastCue.get(cueKey) ?? -10);
    if (elapsed < (CUE_GAP[name] ?? 0.042)) return;
    let pan = 0;
    let strength = 1;
    if (!LOCAL_UI.has(name) && !GLOBAL_CUES.has(name) && Number.isFinite(detail.listenerX) && Number.isFinite(detail.x)) {
      const distance = detail.x - detail.listenerX;
      if (Math.abs(distance) > MAX_AUDIBLE_RANGE) return;
      pan = clip(distance / 29, 0.72);
      strength = (1 - (Math.abs(distance) / MAX_AUDIBLE_RANGE) ** 0.8) ** 1.2;
    }
    if (name === 'match_end') {
      this.playEffect(RESULT[detail.winner || side] ?? 'defeat', 0, 1, detail);
    } else {
      this.playEffect(name, pan, strength, detail);
      const voiceArgs = VOICE_TRIGGER[name]?.({ ...detail, side });
      if (voiceArgs) this.queueSpeech(...voiceArgs);
    }
    this.lastCue.set(cueKey, now);
  }

  playEffect(name, pan, strength, detail) {
    const synth = EFFECTS[name];
    if (!synth || strength < 0.017) return;
    const context = this.context;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.fx);
    const gain = context.createGain();
    const tier = 1 + Math.max(0, (detail.tier ?? 1) - 1) * 0.12;
    gain.gain.value = strength * Math.min(1.24, tier);
    gain.connect(panner);
    const start = context.currentTime + 0.006;
    let remaining = 0;
    function route(source, output, offset, length, amplitude, attack) {
      const envelope = context.createGain();
      const time = start + offset;
      envelope.gain.setValueAtTime(0.0001, time);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, amplitude), time + attack);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.00015, amplitude * 0.46), time + length * 0.31);
      envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);
      output.connect(envelope).connect(gain);
      remaining++;
      source.addEventListener('ended', () => {
        source.disconnect();
        if (output !== source) output.disconnect();
        envelope.disconnect();
        if (--remaining === 0) {
          gain.disconnect();
          panner.disconnect();
        }
      }, { once: true });
      source.start(time);
      source.stop(time + length + 0.015);
    }
    const tone = (offset, length, begin, end, amplitude, shape = 'sine', attack = 0.009) => {
      const osc = context.createOscillator();
      osc.type = shape;
      osc.frequency.setValueAtTime(begin, start + offset);
      osc.frequency.exponentialRampToValueAtTime(end, start + offset + length);
      route(osc, osc, offset, length, amplitude, attack);
    };
    const noise = (offset, length, amplitude, begin, end, q, type = 'bandpass') => {
      const source = context.createBufferSource();
      source.buffer = this.noiseBuffer();
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(begin, start + offset);
      filter.frequency.exponentialRampToValueAtTime(end, start + offset + length);
      source.connect(filter);
      route(source, filter, offset, length, amplitude, Math.min(0.050, length * 0.12));
    };
    const chord = (notes, length, amplitude, step = 0.06, offset = 0) => {
      notes.forEach((note, index) => {
        const delay = offset + step * index;
        tone(delay, length, note, note, amplitude, index % 2 ? 'triangle' : 'sine', length * 0.12);
        tone(delay + 0.011, length * 0.7, note * 2.008, note * 2.004, amplitude * 0.29, 'sine', length * 0.06);
      });
    };
    synth({ tone, noise, chord }, tier, detail);
  }

  noiseBuffer() {
    if (!this.noise) {
      const rate = this.context.sampleRate;
      this.noise = this.context.createBuffer(1, rate * 2, rate);
      const data = this.noise.getChannelData(0);
      let seed = 172693081;
      for (let index = 0; index < data.length; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        data[index] = (seed >>> 0) / 2147483648 - 1;
      }
    }
    return this.noise;
  }

  queueSpeech(key, priority) {
    if (!VOICE_URLS[key]) return;
    if (this.currentVoice?.key === key || this.pendingVoice.some(item => item.key === key)) return;
    if (key === 'uplink-interrupted' || key === 'uplink-arrived') {
      this.pendingVoice = this.pendingVoice.filter(item => item.key !== 'uplink-start');
      if (this.currentVoice?.key === 'uplink-start') this.stopSpeech();
    }
    const now = this.context.currentTime;
    this.pendingVoice.push({ key, priority, time: now });
    this.pendingVoice.sort((a, b) => b.priority - a.priority || a.time - b.time);
    if (this.pendingVoice.length > 3) this.pendingVoice.length = 3;
    this.speakNext();
  }

  stopSpeech() {
    if (!this.currentVoice) return;
    const { fade, source } = this.currentVoice;
    const now = this.context.currentTime;
    fade.gain.setTargetAtTime(0, now, 0.018);
    source.stop(now + 0.065);
  }

  updateDucking() {
    const now = this.context.currentTime;
    const intensity = this.currentVoice ? Math.min(1, this.volumes.voice / 0.5) : 0;
    this.musicDuck.gain.setTargetAtTime(1 - 0.63 * intensity, now, intensity ? 0.075 : 0.29);
    this.fxDuck.gain.setTargetAtTime(1 - 0.43 * intensity, now, intensity ? 0.075 : 0.19);
  }

  async speakNext() {
    if (this.voiceLoading || this.currentVoice) return;
    if (!this.pendingVoice.length) {
      this.updateDucking();
      return;
    }
    const { key, priority, time } = this.pendingVoice.shift();
    const revision = this.voiceRevision;
    if (priority < 5 && this.context.currentTime - time > 5) {
      this.speakNext();
      return;
    }
    this.voiceLoading = true;
    const voice = await this.load(VOICE_URLS[key]);
    this.voiceLoading = false;
    if (!voice || revision !== this.voiceRevision || (this.scene === 'result' && priority < 7)) {
      this.speakNext();
      return;
    }
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    const fade = this.context.createGain();
    source.buffer = voice;
    source.connect(fade).connect(this.voice);
    this.currentVoice = { key, priority, source, fade };
    this.updateDucking();
    source.start(now + 0.085);
    source.addEventListener('ended', () => {
      source.disconnect();
      fade.disconnect();
      this.currentVoice = null;
      this.speakNext();
    }, { once: true });
  }
}
