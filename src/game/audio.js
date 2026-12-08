// WebAudio engine driven by public/audio/manifest.json (written by tools/audio/make_sfx.py).
// librosa gave us each sound's transient onset, so playback starts right on the hit with zero dead air,
// and the music's beat grid, which the crowd and HUD pulse to.
// a tenth of a second of silence: played inside the first click so strict browsers (Safari, phones)
// treat the music element as user-started and let it play songs later, after the async loading
function silentWavUrl() {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b)
  const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)) }
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true)
  v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true)
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))
}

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
    // music element, created and started synchronously inside the user's click (before any await)
    this.el = new Audio()
    this.el.preload = 'auto'
    this.ctx.createMediaElementSource(this.el).connect(this.musicBus)
    this.el.src = silentWavUrl()
    this.el.play().catch(() => {})
    // any later click or key nudges audio back on if the browser held it back
    const kick = () => {
      if (this.ctx.state !== 'running') this.ctx.resume()
      if (this.song && this.el.paused) this.el.play().catch(() => {})
    }
    window.addEventListener('pointerdown', kick, true)
    window.addEventListener('keydown', kick, true)
    try {
      this.manifest = await (await fetch('audio/manifest.json')).json()
    } catch {
      this.manifest = { effects: {}, music: null }
    }
    const names = Object.keys(this.manifest.effects)
    await Promise.all(names.map((n) => this.load(n, `audio/${n}.wav`)))
    // a soundtrack playlist is streamed (decoding five whole songs would cost ~250 MB); the old loop is the fallback
    this.playlist = this.manifest.playlist || []
    if (!this.playlist.length && this.manifest.music?.file) await this.load('music', `audio/${this.manifest.music.file}`)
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
    if (this.song && this.el.paused) this.el.play().catch(() => {})
  }

  startSoundtrack() {
    this.el.addEventListener('ended', () => this.nextSong())
    // shuffled, never the same song twice in a row
    this.order = this.playlist.map((_, i) => i).sort(() => Math.random() - 0.5)
    this.pos = -1
    this.nextSong()
  }

  nextSong() {
    if (!this.el || !this.playlist?.length) return
    this.pos = (this.pos + 1) % this.order.length
    this.song = this.playlist[this.order[this.pos]]
    this.el.src = `audio/${this.song.file}`
    this.el.play().catch(() => {})
    window.dispatchEvent(new CustomEvent('nowplaying', { detail: this.song }))
  }

  /** seconds into the current song (playlist) or the looping fallback */
  musicTime() {
    if (this.song) return this.el.paused && this.el.currentTime === 0 ? -1 : this.el.currentTime
    const m = this.manifest?.music
    return m ? (this.ctx.currentTime - this.musicStart) % m.duration : -1
  }

  startLoops() {
    const ctx = this.ctx
    if (this.playlist.length) this.startSoundtrack()
    else if (this.buffers.music) {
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
    const m = this.song || this.manifest?.music
    if (!this.ctx || !m || !m.beats?.length) return 0
    const t = this.musicTime()
    if (t < 0) return 0
    let last = 0
    for (const b of m.beats) {
      if (b > t) break
      last = b
    }
    return Math.exp(-(t - last) * 7)
  }

  beatIndex() {
    const m = this.song || this.manifest?.music
    if (!this.ctx || !m || !m.beats?.length) return 0
    const t = this.musicTime()
    let k = 0
    for (const b of m.beats) { if (b > t) break; k++ }
    return k
  }
}

export const audio = new AudioEngine()
if (import.meta.env.DEV) window.__audio = audio
