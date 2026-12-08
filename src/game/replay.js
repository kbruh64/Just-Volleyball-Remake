import { audio } from './audio'

const MAX_FRAMES = 60 * 14 // 14 s of 60 Hz history
// seconds the replay holds on each touch (real time), like the live hit-stop
const REPLAY_HOLD = { bump: 0.08, set: 0.07, tip: 0.06, serve: 0.09, spike: 0.12, block: 0.09 }

/**
 * Instant replay: records the ball and every athlete each physics step, plus the
 * sounds and effects that fired, then plays the end of the rally back in slow motion.
 */
export class Replay {
  constructor(game) {
    this.g = game
    this.frames = []
    this.events = []
    this.playing = false
    this.silent = false // true while re-firing recorded events
  }

  /** Hook sound + fx calls so they can be re-fired during playback. */
  install() {
    if (this.installed) return
    this.installed = true
    const play = audio.play.bind(audio)
    audio.play = (name, opts) => {
      if (!this.silent) this.onEvent('snd', name, opts)
      return play(name, opts)
    }
    this.rawPlay = play
  }

  wrapFx(fx) {
    if (!fx || fx.__replayWrapped) return fx
    const spawn = fx.spawn.bind(fx)
    fx.spawn = (key, pos, opts) => {
      if (!this.silent) this.onEvent('fx', key, { x: pos.x, y: pos.y, z: pos.z }, opts)
      return spawn(key, pos, opts)
    }
    fx.__replayWrapped = true
    this.rawSpawn = spawn
    return fx
  }

  recording() {
    const g = this.g
    return !this.playing && !g.demo && (g.state === 'serve' || g.state === 'live' || (g.state === 'dead' && g.stateT < 1.0))
  }

  clear() {
    this.frames.length = 0
    this.events.length = 0
  }

  onEvent(kind, a, b, c) {
    if (!this.recording()) return
    this.events.push({ t: this.g.time, kind, a, b, c })
  }

  record() {
    if (!this.recording() || !this.g.ball) return
    const g = this.g
    const b = g.ball.translation(), r = g.ball.rotation(), v = g.ball.linvel()
    this.frames.push({
      t: g.time,
      ball: [b.x, b.y, b.z, r.x, r.y, r.z, r.w, v.x, v.y, v.z],
      fire: !!g.rally.fire,
      pl: g.players.map((p) => ({
        px: p.pos.x, pz: p.pos.z, vx: p.vel.x, vz: p.vel.z, y: p.y, vy: p.vy,
        air: p.airborne, jk: p.jumpKind, f: p.facing, run: p.runPhase,
        act: p.action ? { ...p.action } : null, mood: p.mood, moodT: p.moodT, landT: p.landT,
      })),
    })
    if (this.frames.length > MAX_FRAMES) this.frames.shift()
  }

  /** Start playback around the decisive moment (the last contact). */
  start(keyT) {
    if (this.frames.length < 30) return false
    const first = this.frames[0].t, last = this.frames[this.frames.length - 1].t
    this.key = Math.min(Math.max(keyT ?? last - 1, first), last)
    this.t0 = Math.max(first, this.key - 1.5)
    this.t1 = Math.min(last, this.key + 1.0)
    this.head = this.t0
    this.evIdx = this.events.findIndex((e) => e.t >= this.t0)
    if (this.evIdx < 0) this.evIdx = this.events.length
    this.idx = 0
    this.playing = true
    this.elapsed = 0
    // the ball becomes kinematic so physics keeps stepping (and the mesh keeps syncing) without fighting us
    this.g.ball?.setBodyType(2, true)
    return true
  }

  stop() {
    if (!this.playing) return
    this.playing = false
    const b = this.g.ball
    if (b) {
      b.setBodyType(0, true)
      b.setLinvel({ x: 0, y: 0, z: 0 }, true)
      b.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }
  }

  /** Slow-mo ramp: real time on the build-up, 0.3x through the decisive touch. */
  speed() {
    const d = this.head - this.key
    if (d < -0.25) return 0.9
    if (d < 0.45) return 0.35
    return 0.85
  }

  update(dt) {
    if (!this.playing) return true
    this.elapsed += dt
    const rate = this.speed()
    this.head += dt * rate
    if (this.head >= this.t1) return true
    // locate frame pair
    const F = this.frames
    while (this.idx < F.length - 2 && F[this.idx + 1].t <= this.head) this.idx++
    while (this.idx > 0 && F[this.idx].t > this.head) this.idx--
    const A = F[this.idx], B = F[Math.min(this.idx + 1, F.length - 1)]
    const k = B.t > A.t ? Math.min(1, Math.max(0, (this.head - A.t) / (B.t - A.t))) : 0
    this.apply(A, B, k, rate)
    // re-fire sounds and effects (pitched down in slow motion)
    this.silent = true
    while (this.evIdx < this.events.length && this.events[this.evIdx].t <= this.head) {
      const e = this.events[this.evIdx++]
      if (e.kind === 'snd' && e.a !== 'beep' && e.a !== 'beep_go') {
        const o = e.b || {}
        // the live hit-stop isn't in the recording: hold the replay on each touch too
        if (REPLAY_HOLD[e.a]) this.g.hitstop = Math.max(this.g.hitstop || 0, REPLAY_HOLD[e.a])
        this.rawPlay(e.a, { ...o, rate: (o.rate || 1) * (rate < 0.5 ? 0.72 : 0.92), throttle: 0 })
      } else if (e.kind === 'fx' && this.rawSpawn) this.rawSpawn(e.a, e.b, e.c)
    }
    this.silent = false
    return false
  }

  apply(A, B, k, rate) {
    const g = this.g
    const L = (a, b) => a + (b - a) * k
    const a = A.ball, b = B.ball
    if (g.ball) {
      const pos = { x: L(a[0], b[0]), y: L(a[1], b[1]), z: L(a[2], b[2]) }
      g.ball.setNextKinematicTranslation(pos)
      g.ball.setNextKinematicRotation({ x: a[3], y: a[4], z: a[5], w: a[6] })
      this.ballPos = pos
      this.ballVel = { x: a[7] * rate, y: a[8] * rate, z: a[9] * rate }
    }
    g.rally.fire = A.fire
    g.players.forEach((p, i) => {
      const s = A.pl[i], e = B.pl[i]
      p.pos.set(L(s.px, e.px), 0, L(s.pz, e.pz))
      p.vel.set(s.vx * rate, 0, s.vz * rate)
      p.y = L(s.y, e.y)
      p.vy = s.vy
      p.airborne = s.air
      p.jumpKind = s.jk
      let df = e.f - s.f
      while (df > Math.PI) df -= Math.PI * 2
      while (df < -Math.PI) df += Math.PI * 2
      p.facing = s.f + df * k
      p.runPhase = L(s.run, e.run)
      p.action = s.act ? { ...s.act } : null
      p.mood = s.mood
      p.moodT = s.moodT
      p.landT = s.landT
    })
  }
}
