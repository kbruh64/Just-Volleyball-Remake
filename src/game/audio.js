// WebAudio engine driven by public/audio/manifest.json (written by tools/audio/make_sfx.py).
// librosa gave us each sound's transient onset, so playback starts right on the hit with zero dead air,
// and the music's beat grid, which the crowd and HUD pulse to.
class AudioEngine {
  constructor() {
    this.ctx = null
    this.buffers = {}
    this.manifest = null
    this.musicOn = true
    this.sfxOn = true
    this.quiet = false // attract mode
    this.musicStart = 0
    this.lastPlay = {}
  }

  async init() {
    if (this.ctx) return
    const Ctx = window.AudioContext || window.webkitAudioContext
    this.ctx = new Ctx()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.9
    this.master.connect(this.ctx.destination)
    this.sfxBus = this.ctx.createGain()
    this.sfxBus.connect(this.master)
    this.musicBus = this.ctx.createGain()
    this.musicBus.gain.value = 0.42
    this.musicBus.connect(this.master)
    this.ambBus = this.ctx.createGain()
    this.ambBus.gain.value = 0.5
    this.ambBus.connect(this.master)
    try {
      this.manifest = await (await fetch('audio/manifest.json')).json()
    } catch {
      this.manifest = { effects: {}, music: null }
    }
    const names = Object.keys(this.manifest.effects)
    await Promise.all(names.map((n) => this.load(n, `audio/${n}.wav`)))
    if (this.manifest.music?.file) await this.load('music', `audio/${this.manifest.music.file}`)
    if (this.manifest.ambience) await this.load('waves', `audio/${this.manifest.ambience.file}`)
    if (this.manifest.crowdLoop) await this.load('crowd_loop', `audio/${this.manifest.crowdLoop.file}`)
    this.variants = this.manifest.variants || {}
    this.startLoops()
    this.applySettings()
  }

  async load(name, url) {
    try {
      const data = await (await fetch(url)).arrayBuffer()
      this.buffers[name] = await this.ctx.decodeAudioData(data)
    } catch (e) {
      console.warn('audio load failed', url, e)
    }
  }

  resume() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume()
  }

  startLoops() {
    const ctx = this.ctx
    if (this.buffers.music) {
      const src = ctx.createBufferSource()
      src.buffer = this.buffers.music
      src.loop = true
      src.connect(this.musicBus)
      this.musicStart = ctx.currentTime + 0.05
      src.start(this.musicStart)
    }
    for (const [name, gain] of [['waves', 1], ['crowd_loop', 0.8]]) {
      if (!this.buffers[name]) continue
      const src = ctx.createBufferSource()
      src.buffer = this.buffers[name]
      src.loop = true
      const g = ctx.createGain()
      g.gain.value = gain
      src.connect(g).connect(this.ambBus)
      src.start()
    }
  }

  applySettings() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.musicBus.gain.setTargetAtTime(this.musicOn ? (this.quiet ? 0.28 : 0.42) : 0, t, 0.2)
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? (this.quiet ? 0.35 : 1) : 0, t, 0.05)
    this.ambBus.gain.setTargetAtTime(this.sfxOn ? 0.5 : 0, t, 0.2)
  }

  setMusic(on) { this.musicOn = on; this.applySettings() }
  setSfx(on) { this.sfxOn = on; this.applySettings() }
  setQuiet(q) { this.quiet = q; this.applySettings() }

  /** pan: -1..1, rate: playback rate, vol: gain */
  play(name, { vol = 1, rate = 1, pan = 0, throttle = 0.04 } = {}) {
    // several recorded takes of the same hit: pick one at random so repeats never sound identical
    const takes = this.variants?.[name]
    if (takes && takes.length > 1) {
      const pick = takes[Math.floor(Math.random() * takes.length)]
      if (this.buffers[pick]) {
        if (this.lastPlay[name] && this.ctx.currentTime - this.lastPlay[name] < throttle) return
        this.lastPlay[name] = this.ctx.currentTime
        name = pick
        throttle = 0
      }
    }
    if (!this.ctx || !this.buffers[name]) return
    const now = this.ctx.currentTime
    if (this.lastPlay[name] && now - this.lastPlay[name] < throttle) return
    this.lastPlay[name] = now
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffers[name]
    src.playbackRate.value = rate
    const g = this.ctx.createGain()
    g.gain.value = vol
    let node = src
    node.connect(g)
    node = g
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner()
      p.pan.value = Math.max(-1, Math.min(1, pan))
      node.connect(p)
      node = p
    }
    node.connect(this.sfxBus)
    const onset = this.manifest.effects[name]?.onset || 0
    src.start(now, Math.max(0, onset - 0.004))
  }

  /** 0..1 pulse that spikes on every music beat (from librosa's beat tracker) and decays. */
  beatPulse() {
    const m = this.manifest?.music
    if (!this.ctx || !m || !m.beats?.length) return 0
    const t = (this.ctx.currentTime - this.musicStart) % m.duration
    if (t < 0) return 0
    let last = 0
    for (const b of m.beats) {
      if (b > t) break
      last = b
    }
    return Math.exp(-(t - last) * 7)
  }

  beatIndex() {
    const m = this.manifest?.music
    if (!this.ctx || !m || !m.beats?.length) return 0
    const t = (this.ctx.currentTime - this.musicStart) % m.duration
    let k = 0
    for (const b of m.beats) { if (b > t) break; k++ }
    return k
  }
}

export const audio = new AudioEngine()
