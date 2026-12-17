// All playback is local. Music uses full-cycle masters, and short sounds use
// sample-addressed atlases to keep response times independent of disk I/O.
const base = new URL('./assets/audio/', import.meta.url)
const defaults = { music: .42, effects: .69, voice: .9 }
const settings = 'nachtstrom.audio'
const clamp = (x, min=0, max=1) => Math.min(max, Math.max(min, x))
const spacing = {
  dart:.078, guard:.078, kinetic:.08, tech:.11, barrier:.1, overrideHit:.12,
  drone:.1, blocked:.26, node:.055, credit:.1, denied:.2, hover:.069, move:.08,
  ui:.08, target:.08, cancel:.09, basic:.04, purchase:.046
}

function savedVolumes() {
  const values = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(settings))
    for (const key in values) if (Number.isFinite(saved?.[key])) values[key] = clamp(saved[key])
  } catch { /* Local storage may be disabled. */ }
  return values
}

class AudioDirector {
  constructor() {
    this.volumes = savedVolumes()
    this.current = ''
    this.last = {}
    this.lines = []
    this.epoch = 0
    this.ctx = new AudioContext({ latencyHint: 'interactive' })
    const limiter = this.ctx.createDynamicsCompressor()
    limiter.threshold.value = -6
    limiter.knee.value = 6
    limiter.ratio.value = 15
    limiter.attack.value = .002
    limiter.release.value = .14
    limiter.connect(this.ctx.destination)
    this.master = this.gain(.86, limiter)
    this.mixer = {}
    for (const key in this.volumes) this.mixer[key] = this.gain(this.volumes[key], this.master)
    this.music = this.gain(1, this.mixer.music)
    this.effects = this.gain(1, this.mixer.effects)
    this.cuesBus = this.gain(1, this.effects)
    this.speech = this.gain(1, this.mixer.voice)
    this.buffers = {}
    this.cues = {}
    this.loading = {}
    this.load('fx', true).then(buffer => {
      if (!buffer) return
      const [start, duration] = this.cues.fx.rain
      this.rain = this.gain(0,this.effects)
      const bed = this.ctx.createBufferSource()
      bed.buffer = buffer
      bed.loop = true
      bed.loopStart = start
      bed.loopEnd = start+duration
      bed.connect(this.rain)
      bed.start(0,start)
      this.duck()
    })
    this.load('voice', true)
    this.scene('menu')
    addEventListener('keydown', () => this.unlock(), {once:true, capture:true})
    addEventListener('pointerdown', () => this.unlock(), {once:true, capture:true})
  }

  unlock() {
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(()=>{})
  }

  gain(value, bus) {
    const node = this.ctx.createGain()
    node.gain.value = value
    node.connect(bus)
    return node
  }

  smooth(node, value, speed=.025) {
    const t = this.ctx.currentTime
    node.gain.cancelScheduledValues(t)
    node.gain.setTargetAtTime(value, t, speed)
  }

  async load(key, withCues=false) {
    if (!this.loading[key]) {
      this.loading[key] = Promise.all([
        fetch(new URL(key + '.ogg',base)).then(r=>r.arrayBuffer()).then(b=>this.ctx.decodeAudioData(b)),
        withCues && fetch(new URL(key + '.json',base)).then(r=>r.json())
      ]).then(([buffer,cues]) => {
        this.buffers[key] = buffer
        this.cues[key] = cues
        return buffer
      }).catch(() => null)
    }
    return this.loading[key]
  }

  setVolume(key, level) {
    if (!(key in defaults) || !Number.isFinite(+level)) return
    this.volumes[key] = clamp(+level)
    this.smooth(this.mixer[key], this.volumes[key])
    this.duck()
    try { localStorage.setItem(settings, JSON.stringify(this.volumes)) } catch {}
  }

  pause(paused) {
    this.paused = paused
    this.duck()
  }

  update(sim) {
    const u = sim.player
    const elapsed = clamp(sim.t - (this.stepTime || 0), 0, .1)
    this.stepTime = sim.t
    if (this.paused || sim.winner || !u.alive || !u.moving) {
      return
    }
    // The animation travels 2.5 m per stride, with two distinct boot contacts.
    this.footfall += elapsed * u.speed * (1-(u.slowPct || 0)/100)
    if (this.footfall < 1.25) return
    this.footfall -= 1.25
    this.leftFoot = !this.leftFoot
    this.play('step', .37, this.leftFoot ? -.22 : .22, (this.leftFoot ? 1 : .91) + Math.random()*.05)
  }

  // Transient sidechain ducking protects intelligibility under dense combat.
  duck() {
    const speaking = this.line && this.volumes.voice > .01
    this.smooth(this.music, (this.paused ? .55 : 1) * (speaking ? .38 : 1), speaking ? .036 : .17)
    this.smooth(this.effects, speaking ? .51 : 1, speaking ? .024 : .12)
    if (this.rain) {
      const active = this.current==='match' || this.current==='practice'
      this.smooth(this.rain, this.paused ? .06 : active ? .21 : .112, .4)
    }
  }

  scene(scene) {
    if (this.current === scene) return
    this.current = scene
    this.last = {}
    this.footfall = 0
    this.stepTime = 0
    this.lines.length = 0
    this.epoch++
    const epoch = this.epoch
    const end = scene === 'victory' || scene === 'defeat'
    const t = this.ctx.currentTime
    if (this.line) {
      this.line.onended = null
      this.line.stop(t+.075)
      this.line = null
      this.smooth(this.speech, 0, .012)
      this.speech = this.gain(1, this.mixer.voice)
    }
    this.pause(false)
    if (this.song) {
      this.smooth(this.song.bus, 0, .113)
      this.song.src.stop(t+.65)
      this.song = null
    }
    if (end) {
      this.play(scene, .92, 0, 1, .34)
      this.say(scene, .86)
      return
    }
    // Let the Core collapse carry into the result, but never let that result
    // bleed into a new match or the main menu.
    this.smooth(this.cuesBus, 0, .06)
    this.cuesBus = this.gain(1, this.effects)
    this.channels = {}
    const key = scene === 'menu' ? 'dusk' : 'grid'
    this.load(key).then(buffer => {
      if (!buffer || epoch !== this.epoch) return
      const src = this.ctx.createBufferSource()
      const bus = this.gain(0,this.music)
      src.buffer = buffer
      src.loop = true
      src.connect(bus)
      src.start()
      this.smooth(bus, scene==='menu' ? .92 : .77, .39)
      this.song = {src,bus}
    })
    if (scene !== 'menu') this.say(scene==='practice' ? 'practice' : 'start', .29)
  }

  // One announcement at a time. Discard out-of-date queued reports after a
  // new scene or a sudden series of near-simultaneous structure takedowns.
  say(name, delay=0) {
    if (!this.buffers.voice) {
      const epoch = this.epoch
      this.loading.voice.then(ok => { if (ok && this.epoch===epoch) this.say(name,delay) })
      return
    }
    if (!this.cues.voice[name]) return
    if (this.line) {
      if (this.lines.length >= 2) this.lines.shift()
      this.lines.push(name)
      return
    }
    const [offset,length] = this.cues.voice[name]
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffers.voice
    src.connect(this.speech)
    src.start(this.ctx.currentTime+delay,offset,length)
    this.line = src
    this.duck()
    src.onended = () => {
      if (this.line !== src) return
      this.line = null
      if (this.lines.length) this.say(this.lines.shift(), .12)
      else this.duck()
    }
  }

  play(name, volume=1, pan=0, rate=1, delay=0) {
    if (!this.buffers.fx || volume<.02 || !this.cues.fx[name]) return
    const t = this.ctx.currentTime
    if (t - this.last[name] < (spacing[name] ?? .045)) return
    this.last[name] = t
    const [offset,length] = this.cues.fx[name]
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffers.fx
    src.playbackRate.value = rate
    const out = this.gain(volume, this.cuesBus)
    if (pan) {
      const stereo = this.ctx.createStereoPanner()
      stereo.pan.value = clamp(pan,-.76,.76)
      src.connect(stereo).connect(out)
    } else src.connect(out)
    src.start(t+delay, offset, length)
    return {src, out}
  }

  event(e, sim) {
    const mine = e.actor === 'player'
    if (e.type === 'credit_award') {
      if (mine && e.target && e.source!=='passive') this.play('credit',.88,0,1,.065)
      return
    }
    if (!sim?.player) return
    const dx = (e.fromX ?? e.x) - sim.player.x
    const dz = (e.fromZ ?? e.z) - sim.player.z
    const distance = Math.hypot(dx,dz)
    const pan = Number.isFinite(dx) ? clamp(dx/16,-.74,.74) : 0
    // Keep global announcements centered. Sound perspective for nearby
    // impacts follows the Operative even while inspecting another sector.
    const attenuation = mine || e.target==='player' ? 1 : clamp((16-distance)/12)
    const local = (key,vol=1,rate=1,delay=0) => this.play(key,attenuation*vol,pan,rate,delay)
    switch (e.type) {
      case 'purchase': if (mine) this.play('purchase',.94,0,1+.054*(e.tier-1)); break
      case 'program_denied':
      case 'purchase_denied': if (mine) this.play('denied'); break
      case 'attack': {
        const unit = sim.get(e.actor)
        const kind = unit?.kind === 'hero' ? 'basic' : unit?.kind
        const quiet = kind==='guard' || kind==='dart'
        local(kind, mine ? .87 : quiet ? .32 : .63, (e.side==='player' ? 1 : .86)+Math.random()*.043)
        break
      }
      case 'blocked': local('blocked', .82); break
      case 'damage': {
        const kind = e.absorbed ? 'barrier' : e.damage_type==='override' ? 'overrideHit' : e.damage_type
        local(kind, e.target==='player' ? .91 : mine ? .71 : .35, .953 + Math.random()*.108)
        break
      }
      case 'program_activated': {
        const vol = mine ? 1 : .72
        const casting = local(e.id,vol,mine ? 1 : .88)
        if (e.id==='uplink') this.channels[e.actor] = casting
        if (e.tier >= 2) local('tier2',vol*.84,1,.055)
        if (e.tier >= 3) local('tier3',vol*.91,1,.166)
        break
      }
      case 'uplink_interrupted':
      case 'uplink_arrived': {
        const channel = this.channels[e.actor]
        if (channel) this.smooth(channel.out,0,.026)
        this.channels[e.actor] = null
        const arrived = e.type==='uplink_arrived'
        local(arrived ? 'arrival' : 'interrupt')
        if (!arrived && mine && sim.player.alive) this.say('interrupted')
        break
      }
      case 'shield_end': local('shieldEnd', .72); break
      case 'structure_destroyed': {
        const victim = sim.get(e.target)
        if (victim.kind === 'core') this.play('rupture',1)
        else {
          this.play('collapse',.92,pan*.5)
          const ours = victim.side === 'player'
          this.say(victim.rank === 'inner' ? (ours ? 'danger' : 'exposed') : (ours ? 'loss' : 'push'), .26)
        }
        break
      }
      case 'death':
        if (e.target==='player' || e.target==='bot') {
          this.play('death',.93,pan*.44)
          this.say(e.target==='player' ? 'death' : 'kill',.24)
        } else local('drone',.61,.91+Math.random()*.18)
        break
      case 'respawn':
        local('respawn')
        if (mine) this.say('respawn',.17)
        break
    }
  }
}

export const audio = new AudioDirector()
