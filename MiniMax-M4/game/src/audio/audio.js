// NAHT — sound. Music, effects and the announcer run on three buses the player can mix separately;
// a limiter on the master keeps the sum clean. Effects are placed by distance and side relative to the camera.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.buffers = new Map();
    this.failed = [];
    this.listener = { x: 0, z: 0 };
    this.music = null;
    this.voice = null;
    this.voiceQueue = [];
    this.lastPlayed = new Map();
    this.active = new Map();
    this.loops = new Map();
    this.pendingMusic = null;
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const c = new AC({ latencyHint: 'interactive' });
    this.ctx = c;
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -5;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 10;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.2;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.buses = { music: c.createGain(), sfx: c.createGain(), voice: c.createGain() };
    this.duck = c.createGain();
    this.buses.music.connect(this.duck);
    this.duck.connect(this.master);
    this.buses.sfx.connect(this.master);
    this.buses.voice.connect(this.master);
    this.master.connect(this.limiter);
    this.limiter.connect(c.destination);
    this.applyVolumes();
    return c;
  }

  // Browsers only start audio after a user gesture.
  unlock() {
    const c = this.ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    const curve = (v) => v * v;
    this.buses.music.gain.value = curve(s.music);
    this.buses.sfx.gain.value = curve(s.sfx);
    this.buses.voice.gain.value = curve(s.voice);
  }

  async decode(id, data) {
    const c = this.ensureContext();
    if (!c || !data) return;
    try {
      this.buffers.set(id, await c.decodeAudioData(data.slice(0)));
    } catch (e) {
      this.failed.push(id);
    }
  }

  async decodeAll(dataMap, onProgress) {
    const ids = Object.keys(dataMap);
    let i = 0, done = 0;
    const worker = async () => {
      while (i < ids.length) {
        const id = ids[i++];
        await this.decode(id, dataMap[id]);
        done++;
        if (onProgress) onProgress(done / ids.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  has(id) { return this.buffers.has(id); }

  // ------------------------------------------------------------------ effects
  playSfx(id, opts = {}) {
    const c = this.ctx;
    const buf = this.buffers.get('sfx_' + id);
    if (!c || !buf || c.state !== 'running') return;
    const now = c.currentTime;
    const last = this.lastPlayed.get(id);
    if (last !== undefined && now - last < (opts.minGap === undefined ? 0.05 : opts.minGap)) return;
    const count = this.active.get(id) || 0;
    if (count >= (opts.maxVoices === undefined ? 4 : opts.maxVoices)) return;
    let gain = opts.gain === undefined ? 1 : opts.gain;
    let pan = 0;
    if (opts.x !== undefined) {
      const dx = opts.x - this.listener.x, dz = opts.z - this.listener.z;
      const att = clamp(1 - (Math.hypot(dx, dz) - 14) / 40, 0, 1);
      gain *= att * att;
      if (gain < 0.01) return;
      pan = clamp(dx / 34, -1, 1) * 0.75;
    }
    if (gain < 0.01) return;
    this.lastPlayed.set(id, now);
    this.active.set(id, count + 1);
    const src = c.createBufferSource();
    src.buffer = buf;
    if (opts.rate) src.playbackRate.value = opts.rate;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g);
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(this.buses.sfx);
    } else {
      g.connect(this.buses.sfx);
    }
    src.onended = () => { this.active.set(id, Math.max(0, (this.active.get(id) || 1) - 1)); };
    src.start(now + (opts.delay || 0));
  }

  ui(id) { this.playSfx(id, { minGap: 0.03, maxVoices: 3 }); }

  startLoop(id, gain = 1) {
    const c = this.ctx;
    const buf = this.buffers.get('sfx_' + id);
    if (!c || !buf || this.loops.has(id)) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(gain, c.currentTime + 1.5);
    src.connect(g);
    g.connect(this.buses.sfx);
    src.start();
    this.loops.set(id, { src, g });
  }

  stopLoop(id, fade = 0.8) {
    const l = this.loops.get(id);
    if (!l) return;
    const now = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(now);
    l.g.gain.setValueAtTime(l.g.gain.value, now);
    l.g.gain.linearRampToValueAtTime(0, now + fade);
    l.src.stop(now + fade + 0.05);
    this.loops.delete(id);
  }

  // ------------------------------------------------------------------ music
  playMusic(id, opts = {}) {
    const loop = opts.loop !== false, fade = opts.fade === undefined ? 1.2 : opts.fade, gain = opts.gain === undefined ? 1 : opts.gain;
    const c = this.ensureContext();
    const buf = c ? this.buffers.get('music_' + id) : null;
    if (!c || !buf) { this.pendingMusic = { id, loop, fade, gain }; return; }
    if (this.music && this.music.id === id) return;
    const now = c.currentTime;
    if (this.music) {
      const old = this.music;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade);
      old.source.stop(now + fade + 0.05);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    const g = c.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + fade);
    src.connect(g);
    g.connect(this.buses.music);
    src.start();
    this.music = { id, source: src, gain: g };
    this.pendingMusic = null;
  }

  stopMusic(fade = 0.8) {
    this.pendingMusic = null;
    const m = this.music;
    if (!m || !this.ctx) return;
    const now = this.ctx.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setValueAtTime(m.gain.gain.value, now);
    m.gain.gain.linearRampToValueAtTime(0, now + fade);
    m.source.stop(now + fade + 0.05);
    this.music = null;
  }

  // ------------------------------------------------------------------ announcer
  playVoice(id, opts = {}) {
    const c = this.ctx;
    const buf = c ? this.buffers.get('voice_' + id) : null;
    if (!c || !buf) return;
    const priority = opts.priority === undefined ? 1 : opts.priority;
    if (this.voice) {
      if (opts.interrupt || priority > this.voice.priority) this.endVoice(0.12);
      else {
        this.voiceQueue.push({ id, priority });
        this.voiceQueue.sort((a, b) => b.priority - a.priority);
        if (this.voiceQueue.length > 3) this.voiceQueue.length = 3;
        return;
      }
    }
    this.startVoice(id, priority);
  }

  startVoice(id, priority) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.buffers.get('voice_' + id);
    const g = c.createGain();
    g.gain.value = 1;
    src.connect(g);
    g.connect(this.buses.voice);
    this.voice = { id, source: src, gain: g, priority };
    const now = c.currentTime;
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setTargetAtTime(0.5, now, 0.08);
    src.onended = () => {
      if (!this.voice || this.voice.source !== src) return;
      this.voice = null;
      const t = c.currentTime;
      this.duck.gain.cancelScheduledValues(t);
      this.duck.gain.setTargetAtTime(1, t, 0.3);
      const next = this.voiceQueue.shift();
      if (next) this.startVoice(next.id, next.priority);
    };
    src.start();
  }

  endVoice(fade) {
    const v = this.voice;
    if (!v) return;
    const now = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(v.gain.gain.value, now);
    v.gain.gain.linearRampToValueAtTime(0, now + fade);
    v.source.stop(now + fade + 0.02);
    this.voice = null;
  }

  stopVoice() {
    this.voiceQueue.length = 0;
    this.endVoice(0.1);
  }

  // Everything that is playing fades out (match end, back to menu).
  stopAll() {
    this.stopVoice();
    for (const id of [...this.loops.keys()]) this.stopLoop(id, 0.5);
  }
}
