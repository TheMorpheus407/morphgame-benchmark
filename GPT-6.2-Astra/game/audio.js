// The two original scores loop at sample boundaries. Positional effects and the
// dispatcher have separate buses so a dense Drone wave cannot bury a callout.
const asset = file => new URL('./assets/audio/' + file, import.meta.url);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const defaults = {music: .55, effects: .72, voice: .88};
const trim = {music: .51, effects: .91, voice: 1.06};
const programs = new Set(['bolt','dash','shield','root','field','override','uplink_start']);
const worldCues = new Set(['basic_attack','drone_attack','node_attack','core_attack','hit','drone_destroyed',...programs,'uplink_interrupted','uplink_arrived','respawn','death']);
const ambientCaps = {drone_attack:.115, hit:.10, drone_destroyed:.08, node_attack:.085, denied:.14};
const cueGains = {
  ui:.29, hit:.20, drone_attack:.25, basic_attack:.58, core_attack:.71, node_attack:.65,
  drone_destroyed:.53, node_destroyed:.68, core_destroyed:.76, purchase:.46, denied:.46,
  death:.70, respawn:.54, victory:.78, defeat:.78, uplink_start:.58, uplink_arrived:.63
};

class SoundSystem {
  constructor() {
    this.volumes = {...defaults};
    try {
      const stored = JSON.parse(localStorage.getItem('nulllinie-audio') || '{}');
      for (const key of Object.keys(defaults)) {
        if (Number.isFinite(stored[key])) this.volumes[key] = clamp(stored[key],0,1);
      }
    } catch { /* Storage can be unavailable in private sessions. */ }
    this.buffers = new Map();
    this.mode = 'menu';
    this.position = {x:0,y:0};
    this.playedAt = new Map();
    this.speechQueue = [];
    this.speechEpoch = 0;
    this.musicEpoch = 0;
    this.effectsIndex = fetch(asset('effects.json')).then(r => r.json());
    this.voiceIndex = fetch(asset('voice.json')).then(r => r.json());
    // Chromium can start already activated (e.g., on same-origin reload). A
    // suspended context begins at the first trusted gesture without a second click.
    if (globalThis.AudioContext) {
      this.prepare();
      const resume = () => { this.unlock(); };
      document.addEventListener('pointerdown',resume,{capture:true});
      document.addEventListener('keydown',resume,{capture:true});
    }
  }

  prepare() {
    if (this.ctx) return;
    const ctx = new AudioContext({latencyHint:'interactive'});
    this.ctx=ctx;
    this.bus={};
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-5;
    limiter.knee.value=4;
    limiter.ratio.value=14;
    limiter.attack.value=.003;
    limiter.release.value=.17;
    const master=ctx.createGain();
    master.gain.value=.85;
    limiter.connect(master).connect(ctx.destination);
    for (const key of Object.keys(defaults)) {
      this.bus[key]=ctx.createGain();
      this.bus[key].gain.value=this.volumes[key]**1.45*trim[key];
      this.bus[key].connect(limiter);
    }
    this.musicDuck=ctx.createGain();
    this.musicDuck.connect(this.bus.music);
    this.effectsDuck=ctx.createGain();
    this.effectsDuck.connect(this.bus.effects);
    this.load('effects.flac');
    this.load('voice.flac');
    this.swapMusic();
  }

  async load(file) {
    if (!this.buffers.has(file)) {
      const pending=fetch(asset(file))
        .then(response => {
          if (!response.ok) throw new Error(file);
          return response.arrayBuffer();
        })
        .then(data=>this.ctx.decodeAudioData(data))
        .catch(error => { console.error('Audio konnte nicht geladen werden',file,error); return null; });
      this.buffers.set(file,pending);
    }
    return this.buffers.get(file);
  }

  async unlock() {
    if (!globalThis.AudioContext) return;
    this.prepare();
    if (this.ctx.state==='suspended') await this.ctx.resume().catch(()=>{});
  }

  scene(mode) {
    if (!['menu','match','practice','end'].includes(mode) || this.mode===mode) return;
    this.mode=mode;
    if (mode!=='end') this.clearSpeech();
    this.playedAt.clear();
    this.swapMusic();
    if (mode==='match') this.speak('start',2);
    if (mode==='practice') this.speak('practice',2);
  }

  async swapMusic() {
    if (!this.ctx) return;
    const epoch=++this.musicEpoch;
    const prior=this.track;
    this.track=null;
    const now=this.ctx.currentTime;
    if (prior) {
      prior.gain.gain.cancelAndHoldAtTime(now);
      prior.gain.gain.linearRampToValueAtTime(0,now+.46);
      prior.source.stop(now+.5);
    }
    if (this.mode==='end') return;
    const file=(this.mode==='menu'?'menu':'match')+'.ogg';
    const buffer=await this.load(file);
    if (!buffer || epoch!==this.musicEpoch) return;
    const source=this.ctx.createBufferSource(), gain=this.ctx.createGain();
    const t=this.ctx.currentTime;
    source.buffer=buffer;
    source.loop=true;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(1,t+.62);
    source.connect(gain).connect(this.musicDuck);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start();
    this.track={source,gain};
  }

  listener(x,y) {
    if (Number.isFinite(x)&&Number.isFinite(y)) this.position={x,y};
  }

  setVolume(channel,value) {
    if (!(channel in defaults) || !Number.isFinite(+value)) return;
    this.volumes[channel]=clamp(+value,0,1);
    if (this.ctx) this.bus[channel].gain.setTargetAtTime(this.volumes[channel]**1.45*trim[channel],this.ctx.currentTime,.025);
    try { localStorage.setItem('nulllinie-audio',JSON.stringify(this.volumes)); } catch {}
    if (channel==='voice' && !this.volumes.voice) this.clearSpeech();
  }

  preview(channel) {
    if (channel==='effects') this.cue('purchase');
    if (channel==='voice') this.speak('ready',5);
  }

  async cue(name,detail={}) {
    if (!this.ctx) return;
    const {side='player',x,y,tier=1,damage_type='kinetic',blocked=false}=detail;
    if ((name==='purchase'||name==='denied') && side==='bot') return;
    if (name==='death') this.speak(side==='player'?'lost':'kill',2);
    if (name==='respawn' && side==='player') this.speak('ready',2);
    if (name==='node_destroyed') this.speak(side==='player'?'own_node':'enemy_node',3);
    if (name==='victory'||name==='defeat') this.speak(name,6);
    let gain=cueGains[name]??.56;
    let pan=0;
    // The listener position can still be at the departure point on the exact
    // frame when Uplink or reconstruction places the player back at the Core.
    const localReturn = side === 'player' && (name === 'uplink_arrived' || name === 'respawn');
    if (worldCues.has(name) && !localReturn && Number.isFinite(x) && Number.isFinite(y)) {
      const dx=x-this.position.x, dy=y-this.position.y;
      const distance=Math.hypot(dx,dy);
      if (distance>44 && name!=='death') return;
      gain*=Math.max(.035,1/(1+(distance/13)**2));
      pan=clamp((dx*.85+dy*.30)/20,-.78,.78);
    }
    if (!this.volumes.effects || this.ctx.state!=='running') return;
    const clip=programs.has(name)?name+clamp(tier||1,1,3):name==='hit'?(blocked?'blocked':'hit_'+damage_type):name;
    const cap=ambientCaps[name]||0;
    const rateKey=side+'/'+name;
    const t=this.ctx.currentTime;
    if (t-(this.playedAt.get(rateKey)??-100)<cap) return;
    this.playedAt.set(rateKey,t);
    const sceneEpoch=this.musicEpoch;
    const [index,bank]=await Promise.all([this.effectsIndex,this.load('effects.flac')]);
    if (!bank || !index[clip] || (sceneEpoch!==this.musicEpoch && this.mode!=='end')) return;
    const source=this.ctx.createBufferSource(), amp=this.ctx.createGain(), panner=this.ctx.createStereoPanner();
    source.buffer=bank;
    if (['basic_attack','drone_attack','hit','drone_destroyed'].includes(name)) {
      source.playbackRate.value=.94+Math.random()*.12;
    }
    amp.gain.value=gain;
    panner.pan.value=pan;
    source.connect(amp).connect(panner).connect(this.effectsDuck);
    source.start(0,...index[clip]);
    source.onended=()=>{source.disconnect();amp.disconnect();panner.disconnect();};
  }

  clearSpeech() {
    this.speechEpoch++;
    this.speechQueue=[];
    if (this.speaker) {
      this.speaker.onended=null;
      this.speaker.stop();
      this.speaker.disconnect();
      this.speaker=null;
    }
    this.reading=false;
    this.duck(false);
  }

  duck(active) {
    if (!this.ctx) return;
    const t=this.ctx.currentTime;
    this.musicDuck.gain.setTargetAtTime(active ? .32 : 1, t, active ? .038 : .24);
    this.effectsDuck.gain.setTargetAtTime(active ? .48 : 1, t, active ? .035 : .19);
  }

  speak(id,priority=1) {
    if (!this.ctx || !this.volumes.voice) return;
    if (priority>=5) this.clearSpeech();
    if (this.speechQueue.some(s=>s.id===id)) return;
    this.speechQueue.push({id,priority});
    this.speechQueue.sort((a,b)=>b.priority-a.priority);
    this.speechQueue.length=Math.min(3,this.speechQueue.length);
    this.readNext();
  }

  async readNext() {
    if (this.reading || !this.speechQueue.length) return;
    this.reading=true;
    const epoch=this.speechEpoch;
    const {id}=this.speechQueue.shift();
    const [index,bank]=await Promise.all([this.voiceIndex,this.load('voice.flac')]);
    if (epoch!==this.speechEpoch) return;
    if (!index[id] || !bank) {
      this.reading=false;
      this.readNext();
      return;
    }
    const source=this.ctx.createBufferSource();
    this.speaker=source;
    source.buffer=bank;
    source.connect(this.bus.voice);
    this.duck(true);
    source.start(this.ctx.currentTime+.06,...index[id]);
    source.onended=()=>{
      source.disconnect();
      if (epoch!==this.speechEpoch) return;
      this.speaker=null;
      this.reading=false;
      this.duck(false);
      this.readNext();
    };
  }
}

export const audio = new SoundSystem();
