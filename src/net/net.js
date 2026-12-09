// Online play over PeerJS (WebRTC data channel, PeerJS cloud server for the handshake only).
//
// Host-authoritative: the host's browser runs the whole match (physics, rules, AI) exactly as offline and
// streams ~30 snapshots a second plus sound / effect / UI events. The guest sends its controls every frame
// and only draws what the host tells it.
import Peer from 'peerjs'
import { game } from '../game/match'
import { audio } from '../game/audio'
import { input } from '../game/input'
import { TEAMS, LOOKS, partnerLook } from '../game/constants'
import { useGame } from '../store'
import { chat } from '../game/chat'

const PREFIX = 'spikebeach-v1-'
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const SEND_HZ = 30
const DELAY = 0.1 // guest renders this far behind the newest snapshot, to smooth out jitter

const ACTIONS = ['hit', 'set', 'jump', 'dive', 'strafe']
const TEAM1 = { ...TEAMS[1] }

/** put the CPU team back the way offline play has it */
function restoreCpuTeam() {
  TEAMS[1].name = TEAM1.name
  TEAMS[1].color = TEAM1.color
  for (const i of [2, 3]) { game.players[i].look = { ...LOOKS[i] }; game.players[i].name = LOOKS[i].name }
}
// store keys that everyone sees (the host's own hint / feedback / fire meter stay private)
const SHARED = ['score', 'serving', 'touches', 'touchTeam', 'pointsToWin', 'banner', 'bubbles', 'wipe', 'replay', 'winner', 'stats', 'longestRally', 'mvp', 'replayFx']

/** Controls of the remote player, fed by network messages, read by the match like the local keyboard. */
class RemoteInput {
  constructor() {
    this.m = { x: 0, y: 0 }
    this.h = {}
    this.counts = {}
    this.edges = new Set()
    this.aim = { x: 0, z: 0, valid: false }
    this.active = false
  }
  receive(msg) {
    this.m = msg.m || this.m
    this.h = msg.h || {}
    for (const a of ACTIONS) {
      const c = msg.c?.[a] || 0
      if (c > (this.counts[a] || 0)) this.edges.add(a)
      this.counts[a] = c
    }
    if (msg.a) { this.aim.x = msg.a[0]; this.aim.z = msg.a[1]; this.aim.valid = !!msg.a[2]; this.active = !!msg.a[3] }
  }
  held(a) { return !!this.h[a] }
  pressed(a) { return this.edges.has(a) }
  move() { return this.m }
  mouseActive() { return this.active }
  endFrame() { this.edges.clear() }
  reset() { this.m = { x: 0, y: 0 }; this.h = {}; this.edges.clear(); this.aim.valid = false }
}

const r3 = (v) => Math.round(v * 1000) / 1000

function packPlayer(p) {
  const a = p.action
  return [r3(p.pos.x), r3(p.pos.z), r3(p.vel.x), r3(p.vel.z), r3(p.y), r3(p.vy), p.airborne ? 1 : 0, p.jumpKind || '',
    r3(p.facing), r3(p.runPhase || 0), a ? a.type : '', a ? r3(a.t) : 0, a ? a.dur : 0, p.mood || '', r3(p.moodT || 0),
    p.charging ? 1 : 0, r3(p.charge || 0), p.human ? 1 : 0, p.role || '',
    a && a.hit ? [r3(a.hit[0]), r3(a.hit[1]), r3(a.hit[2]), r3(a.hitT)] : 0, game.auraOf(p)]
}

function unpackPlayer(p, d, prev, k) {
  const L = (i) => (prev ? prev[i] + (d[i] - prev[i]) * k : d[i])
  p.pos.x = L(0); p.pos.z = L(1); p.vel.x = L(2); p.vel.z = L(3); p.y = L(4); p.vy = L(5)
  p.airborne = !!d[6]; p.jumpKind = d[7] || null
  if (prev) {
    let df = d[8] - prev[8]
    df = Math.atan2(Math.sin(df), Math.cos(df))
    p.facing = prev[8] + df * k
  } else p.facing = d[8]
  p.runPhase = d[9]
  const hit = d[19]
  p.action = d[10] ? { type: d[10], t: L(11), dur: d[12], done: !!hit, hit: hit ? hit.slice(0, 3) : null, hitT: hit ? hit[3] : 0 } : null
  p.mood = d[13] || null; p.moodT = d[14]
  p.charging = !!d[15]; p.charge = d[16]
  p.human = !!d[17]
  p.role = d[18]
  p.auraNet = d[20] || ''
}

export const net = {
  role: null, // 'host' | 'guest' | null
  mode: 'coop', // 'coop' (same team vs CPU) | 'versus'
  code: '',
  status: 'idle',
  peer: null,
  conn: null,
  remoteInput: new RemoteInput(),
  snaps: [],
  offset: null,
  sendAcc: 0,
  guestLook: null,

  setStatus(status, extra = {}) {
    this.status = status
    useGame.setState({ net: { role: this.role, mode: this.mode, code: this.code, status, ...extra } })
  },

  // ---------------------------------------------------------------- host
  host(mode) {
    this.leave(true)
    this.role = 'host'
    this.mode = mode
    this.code = Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('')
    this.setStatus('opening')
    const peer = new Peer(PREFIX + this.code, { debug: 1 })
    this.peer = peer
    peer.on('open', () => this.setStatus('waiting'))
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') return this.host(mode)
      this.setStatus('error', { error: String(e.type || e.message || e) })
    })
    peer.on('connection', (conn) => {
      if (this.conn) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500) }); return }
      this.conn = conn
      conn.on('open', () => this.setStatus('connected'))
      conn.on('data', (m) => this.onHostData(m))
      conn.on('close', () => this.peerLeft())
      conn.on('error', () => this.peerLeft())
    })
  },

  onHostData(m) {
    if (m.t === 'in') this.remoteInput.receive(m)
    else if (m.t === 'chat') chat.receive(m)
    else if (m.t === 'skip') game.remoteSkip = true
    else if (m.t === 'hello') {
      this.guestLook = m
      this.startMatch()
    } else if (m.t === 'rematch') {
      // the friend may press it a moment before our match has wrapped up (e.g. during the last replay)
      if (game.state === 'over') this.startMatch()
      else if (game.over) this.rematchWanted = true
    }
  },

  /** host: (re)start an online match with both players' looks */
  startMatch() {
    this.rematchWanted = false
    const s = useGame.getState()
    const slot = this.mode === 'coop' ? 1 : 2
    game.remote = { slot, input: this.remoteInput, skills: Array.isArray(this.guestLook?.skills) ? this.guestLook.skills.slice(0, 3) : [] }
    this.remoteInput.reset()
    game.onRemoteUi = (patch) => this.send({ t: 'ui', p: patch })
    game.reset({ demo: false, difficulty: s.difficulty, pointsToWin: s.pointsToWin, replays: s.replays, autoMove: s.autoMove })
    game.applyCustom(s)
    restoreCpuTeam()
    const g = this.guestLook || {}
    const gl = { ...LOOKS[0], ...(g.look || {}) }
    if (this.mode === 'coop') {
      game.players[1].look = { ...gl, shirt: s.teamColor, kit: s.look.kit, number: gl.number }
      game.players[1].name = (gl.name || 'P2').toUpperCase()
    } else {
      // the friend's own team name / colour, unless it clashes with the host's (both still on the defaults)
      const gn = (g.teamName || '').toUpperCase()
      TEAMS[1].name = gn && gn !== TEAMS[0].name ? gn : TEAM1.name
      const gc = (g.teamColor || '').toLowerCase()
      const hc = TEAMS[0].color.toLowerCase()
      TEAMS[1].color = gc && gc !== hc ? g.teamColor : hc !== TEAM1.color.toLowerCase() ? TEAM1.color : '#3a7bd5'
      game.players[2].look = { ...gl, shirt: TEAMS[1].color }
      game.players[2].name = (gl.name || 'P2').toUpperCase()
      const mate = partnerLook(g.partnerSeed || 0)
      game.players[3].look = { ...mate, shirt: TEAMS[1].color, kit: gl.kit, socks: gl.socks, sockColor: gl.sockColor, pads: gl.pads }
      game.players[3].name = mate.name
    }
    useGame.setState({ lookVersion: s.lookVersion + 1, screen: 'playing', winner: null, mvp: null, myTeam: 0, fire: game.fireT[0], hint: null, feedback: null })
    this.hookEvents()
    this.send({ t: 'start', slot, mode: this.mode, teams: TEAMS.map((t) => ({ name: t.name, color: t.color })),
      looks: game.players.map((p) => ({ look: p.look, name: p.name })), shared: this.sharedState() })
    game.sendFire(game.players[slot].team) // a Hot Start skill begins the match with fire
  },

  sharedState() {
    const st = useGame.getState()
    const out = {}
    for (const k of SHARED) out[k] = st[k]
    return out
  },

  /** forward sounds, effects and shared UI from the host's match to the guest */
  hookEvents() {
    if (this.hooked) return
    this.hooked = true
    const play = audio.play.bind(audio)
    audio.play = (name, o) => {
      if (this.role === 'host' && this.conn) this.send({ t: 'snd', n: name, o })
      return play(name, o)
    }
    const fx = game.fx
    if (fx && !fx.__net) {
      const spawn = fx.spawn.bind(fx)
      fx.spawn = (kind, pos, o) => {
        if (this.role === 'host' && this.conn) this.send({ t: 'fx', k: kind, p: [pos.x, pos.y, pos.z], o })
        return spawn(kind, pos, o)
      }
      fx.__net = true
    }
    useGame.subscribe((st, prev) => {
      if (this.role !== 'host' || !this.conn) return
      const patch = {}
      let any = false
      for (const k of SHARED) if (st[k] !== prev[k]) { patch[k] = st[k]; any = true }
      if (any) this.send({ t: 'ui', p: patch })
    })
  },

  /** host: called by the game loop every frame after the simulation steps */
  hostFrame(rawDt) {
    if (this.role !== 'host' || !this.conn || !this.conn.open) return
    if (this.rematchWanted && game.state === 'over') { this.rematchWanted = false; this.startMatch() }
    this.sendAcc += rawDt
    if (this.sendAcc < 1 / SEND_HZ) return
    this.sendAcc = 0
    const rp = game.remote ? game.players[game.remote.slot] : null
    const q = game.ball ? game.ball.rotation() : { x: 0, y: 0, z: 0, w: 1 }
    const b = game.ballPos, v = game.ballVel
    const mk = rp?.mk
    this.send({
      t: 's', w: performance.now() / 1000, gt: r3(game.time),
      st: game.state, sT: r3(game.stateT), rw: game.rallyWinner ?? -1, hy: r3(game.hype || 0),
      sh: r3(game.shake || 0), kk: r3(game.kick || 0), lc: r3(game.lastContactT), rf: game.rally?.fire ? 1 : 0,
      fo: game.state === 'replay' ? game.replayFocus ?? -1 : -1, zo: game.state === 'replay' ? r3(game.replayZoom || 0) : 0,
      b: [r3(b.x), r3(b.y), r3(b.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r3(v.x), r3(v.y), r3(v.z)],
      p: game.players.map(packPlayer),
      mk: mk ? { landing: game.markers.landing, spike: mk.spike, spikeReady: mk.spikeReady, cue: mk.cue, charge: mk.charge } : null,
      sk: game.shocks.slice(-6),
    })
  },

  peerLeft() {
    if (this.role === 'host') {
      // keep playing: the CPU takes over the friend's player
      this.conn = null
      if (game.remote) {
        const rp = game.players[game.remote.slot]
        rp.human = false; rp.remote = false; rp.input = null
      }
      game.remote = null
      this.setStatus('left')
      if (this.peer && !this.peer.destroyed) this.setStatus('waiting', { left: true })
    } else if (this.role === 'guest') {
      this.leave()
      useGame.setState({ screen: 'title', net: { role: null, status: 'lost' } })
    }
  },

  // ---------------------------------------------------------------- guest
  join(code) {
    this.leave(true)
    this.role = 'guest'
    chat.guest = true
    this.code = code.trim().toUpperCase()
    this.setStatus('connecting')
    const peer = new Peer({ debug: 1 })
    this.peer = peer
    peer.on('error', (e) => this.setStatus('error', { error: e.type === 'peer-unavailable' ? 'No game with that code' : String(e.type || e) }))
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' })
      this.conn = conn
      conn.on('open', () => {
        this.setStatus('connected')
        const s = useGame.getState()
        conn.send({ t: 'hello', look: s.look, teamName: s.teamName, teamColor: s.teamColor, partnerSeed: s.partnerSeed, skills: s.loadout })
      })
      conn.on('data', (m) => this.onGuestData(m))
      conn.on('close', () => this.peerLeft())
      conn.on('error', () => this.peerLeft())
    })
  },

  onGuestData(m) {
    switch (m.t) {
      case 's':
        m.recv = performance.now() / 1000
        this.offset = this.offset === null ? m.recv - m.w : Math.min(this.offset + 0.0005, m.recv - m.w)
        this.snaps.push(m)
        if (this.snaps.length > 40) this.snaps.shift()
        break
      case 'chat':
        chat.receive(m)
        break
      case 'snd':
        audio.play(m.n, m.o || {})
        break
      case 'fx':
        game.fx?.spawn(m.k, { x: m.p[0], y: m.p[1], z: m.p[2] }, m.o || {})
        break
      case 'ui':
        useGame.setState(m.p)
        break
      case 'start': {
        this.mode = m.mode
        m.teams.forEach((t, i) => { TEAMS[i].name = t.name; TEAMS[i].color = t.color })
        game.demo = false
        game.over = false
        game.players.forEach((p, i) => { p.look = m.looks[i].look; p.name = m.looks[i].name; p.human = false })
        game.human = game.players[m.slot]
        game.human.human = true
        game.viewFlip = m.slot >= 2
        this.snaps = []
        this.offset = null
        this.guestBall(true)
        const s = useGame.getState()
        useGame.setState({ ...m.shared, lookVersion: s.lookVersion + 1, screen: 'playing', myTeam: game.human.team, rematchAsked: false,
          fire: 0, hint: null, feedback: null, winner: null, mvp: null })
        this.setStatus('playing')
        break
      }
      case 'full':
        this.setStatus('error', { error: 'That game already has two players' })
        break
      default:
    }
  },

  /** guest: make the ball a puppet of the snapshots (or hand it back to physics) */
  guestBall(on) {
    const b = game.ball
    if (!b) return
    if (on) b.setBodyType(2, true)
    else { b.setBodyType(0, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true) }
  },

  /** guest: every frame - send controls, then pose the world from the snapshot buffer */
  guestFrame() {
    if (this.role !== 'guest' || !this.conn) return
    this.sendInput()
    const S = this.snaps
    if (!S.length || this.offset === null) return
    const now = performance.now() / 1000 - this.offset - DELAY
    let a = S[0], b = S[0]
    for (let i = S.length - 1; i >= 0; i--) {
      if (S[i].w <= now) { a = S[i]; b = S[Math.min(i + 1, S.length - 1)]; break }
    }
    const span = b.w - a.w
    const k = span > 0 ? Math.min(1, Math.max(0, (now - a.w) / span)) : 1
    const L = (x, y) => x + (y - x) * k
    game.state = b.st
    game.stateT = L(a.sT, b.sT)
    game.time = L(a.gt, b.gt)
    game.rallyWinner = b.rw >= 0 ? b.rw : undefined
    game.hype = b.hy
    game.shake = b.sh
    game.kick = Math.max(game.kick || 0, b.kk)
    game.lastContactT = b.lc
    game.replayFocus = b.fo ?? -1
    game.replayZoom = L(a.zo || 0, b.zo || 0)
    if (game.rally) game.rally.fire = !!b.rf
    game.over = b.st === 'over'
    const ba = a.b, bb = b.b
    game.ballPos.set(L(ba[0], bb[0]), L(ba[1], bb[1]), L(ba[2], bb[2]))
    game.ballVel.set(bb[7], bb[8], bb[9])
    if (game.ball) {
      game.ball.setNextKinematicTranslation({ x: game.ballPos.x, y: game.ballPos.y, z: game.ballPos.z })
      game.ball.setNextKinematicRotation({ x: bb[3], y: bb[4], z: bb[5], w: bb[6] })
    }
    game.players.forEach((p, i) => unpackPlayer(p, b.p[i], a.p[i], k))
    game.human.human = true
    const mk = b.mk
    game.markers.landing = mk?.landing || null
    game.markers.spike = mk?.spike || null
    game.markers.spikeReady = !!mk?.spikeReady
    game.markers.cue = mk?.cue || null
    game.markers.charge = mk?.charge || 0
    game.shocks = b.sk || []
  },

  sendInput() {
    const c = (this.counts ||= {})
    for (const a of ACTIONS) if (input.pressed(a)) c[a] = (c[a] || 0) + 1
    const h = {}
    for (const a of ACTIONS) if (input.held(a)) h[a] = 1
    const m = input.move()
    this.send({ t: 'in', m: { x: r3(m.x), y: r3(m.y) }, h, c, a: [r3(input.aim.x), r3(input.aim.z), input.aim.valid ? 1 : 0, input.mouseActive() ? 1 : 0] })
  },

  requestRematch() {
    this.send({ t: 'rematch' })
    useGame.setState({ rematchAsked: true })
  },

  send(m) {
    if (this.conn && this.conn.open) {
      try { this.conn.send(m) } catch { /* channel closing */ }
    }
  },

  /** disconnect and go back to offline play */
  leave(silent) {
    const wasGuest = this.role === 'guest'
    try { this.conn?.close() } catch { /* ignore */ }
    try { this.peer?.destroy() } catch { /* ignore */ }
    this.conn = null
    this.peer = null
    this.snaps = []
    this.offset = null
    if (game.remote) {
      const rp = game.players[game.remote.slot]
      rp.human = false; rp.remote = false; rp.input = null
    }
    game.remote = null
    game.onRemoteUi = null
    game.viewFlip = false
    restoreCpuTeam()
    if (wasGuest) {
      this.guestBall(false)
      game.reset({ demo: true })
      game.applyCustom(useGame.getState())
    }
    this.role = null
    this.status = 'idle'
    chat.guest = false
    if (!silent) useGame.setState({ net: null, myTeam: 0, lookVersion: useGame.getState().lookVersion + 1 })
  },
}

// chat lines go to the other player (a no-op while offline)
chat.out = (m) => net.send({ t: 'chat', pid: m.pid, text: m.text, quick: !!m.quick, cpu: !!m.cpu })

if (typeof window !== 'undefined' && import.meta.env.DEV) window.__net = net
