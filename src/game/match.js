import * as THREE from 'three'
import {
  COURT, NET, BALL_R, PLAYER, IDEAL, WINDOW, RADII, HEIGHTS, DIFFICULTY, PARTNER_SKILL, LOOKS, TEAMS, partnerLook,
} from './constants'
import { Trajectory, launchApex, launchTimed, crossAtX, segEllipsoidDist } from './physicsMath'
import { input } from './input'
import { audio } from './audio'
import { useGame } from '../store'
import { Replay } from './replay'
import { pickMeme, MEMES } from './memes'
import { chat } from './chat'
import { loadoutSkills, EFFECTS, RARITY } from './skills'

const rand = (a, b) => a + Math.random() * (b - a)
const randn = () => {
  const u = 1 - Math.random(), v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const angleLerp = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}
const GRADE = ['OK', 'GOOD', 'PERFECT']
const _c = new THREE.Vector3()
const _m = new THREE.Vector3()
export const HIT_STOP = { bump: 0.06, set: 0.05, tip: 0.05, dive: 0.07, serve: 0.07, spike: 0.07 }

export class Player {
  constructor(id, team, slot, look) {
    this.id = id
    this.team = team
    this.slot = slot
    this.look = look
    this.name = look.name
    this.dir = team === 0 ? 1 : -1 // +x points at the opponent for team 0
    this.pos = new THREE.Vector3()
    this.vel = new THREE.Vector3()
    this.y = 0
    this.vy = 0
    this.airborne = false
    this.jumpKind = null
    this.facing = this.dir > 0 ? Math.PI / 2 : -Math.PI / 2
    this.action = null
    this.mood = null
    this.moodT = 0
    this.runPhase = 0
    this.human = false
    this.role = 'back'
    this.target = new THREE.Vector3()
    this.ai = { err: 0, jumpErr: 0, blockGo: false, decided: -1, lastVersion: -1, tossAt: 0 }
    this.serveState = null
    this.landT = 0
    this.partner = null
  }
}

export class Match {
  constructor() {
    this.players = LOOKS.map((look, i) => new Player(i, i < 2 ? 0 : 1, i % 2, { ...look }))
    this.replay = new Replay(this)
    this.replay.install()
    this.replayMode = 'big'
    this.autoMove = true
    this.players[0].partner = this.players[1]
    this.players[1].partner = this.players[0]
    this.players[2].partner = this.players[3]
    this.players[3].partner = this.players[2]
    this.teams = [[this.players[0], this.players[1]], [this.players[2], this.players[3]]]
    this.traj = new Trajectory()
    this.ballPos = new THREE.Vector3(0, 1, 0)
    this.ballPrev = new THREE.Vector3(0, 1, 0)
    this.ballVel = new THREE.Vector3()
    this.ball = null
    this.hands = []
    this.fx = null
    this.markers = { landing: null, spike: null, spikeReady: false, cue: null }
    this.shake = 0
    this.hitstop = 0
    this.hype = 0
    this.time = 0
    this.reset({ demo: true })
  }

  // ------------------------------------------------------------------ setup
  reset({ demo = false, difficulty = 'normal', pointsToWin = 15, replays = 'big', autoMove = true } = {}) {
    this.demo = demo
    if (demo) chat.clear()
    // a replay still running from the last match (quit or rematch mid-replay) must not carry into this one
    this.replay?.stop()
    this.replayEnd = 0
    this.skipReplay = false
    this.remoteSkip = false
    this.replayFocus = -1
    this.replayZoom = 0
    useGame.setState({ replay: false, replayFx: null })
    this.replayMode = replays
    this.autoMove = autoMove
    this.difficulty = difficulty
    this.skillCpu = DIFFICULTY[difficulty]
    this.pointsToWin = pointsToWin
    this.score = [0, 0]
    this.servingTeam = demo ? (Math.random() < 0.5 ? 0 : 1) : 0
    this.lastServerSlot = [1, 1]
    this.server = null
    this.stats = [0, 1].map(() => ({ spikes: 0, kills: 0, blocks: 0, aces: 0, perfects: 0, errors: 0, digs: 0 }))
    for (const pl of this.players || []) pl.stats = { spikes: 0, kills: 0, blocks: 0, aces: 0, perfects: 0, errors: 0, digs: 0 }
    this.mvp = null
    for (const pl of this.players || []) pl.streak = 0
    this.run = [0, 0]
    this.slowmo = 0
    this.kick = 0
    this.shocks = []
    this.longestRally = 0
    this.fire = 0
    this.fireT = [0, 0]
    this.phase = ['defend', 'defend']
    this.phaseVersion = [-1, -1]
    this.human = demo ? null : this.players[0]
    this.players.forEach((p) => { p.mm = {}; p.memeT = -99; p.human = false; p.mood = null; p.action = null; p.input = null; p.remote = false; p.mk = null; p.lastHint = null; p.charging = false })
    if (this.human) { this.human.human = true; this.human.mk = this.markers }
    // online: a second human whose controls arrive over the network
    if (this.remote && !demo) {
      const rp = this.players[this.remote.slot]
      rp.human = true
      rp.remote = true
      rp.input = this.remote.input
      rp.mk = { landing: null, spike: null, spikeReady: false, cue: null, charge: 0 }
    }
    // skill loadouts: ours from the store, the online friend's from their hello
    this.foe = [{}, {}]
    for (const p of this.players) {
      p.buffs = []
      p.once = {}
      p.onceSrc = {}
      p.auraUntil = -1
      p.auraNet = undefined
      p.loadout = p.human && !demo ? loadoutSkills(p.remote ? this.remote?.skills : useGame.getState().loadout) : null
    }
    this.over = false
    if (!demo) { this.sendFire(0); this.sendFire(1) }
    this.pickServer()
    this.newRally()
    if (!demo) { for (const h of this.humans) this.pushSkillState(h); this.teamSkills(-1, 'firstServe') }
    this.placeFormation(true)
    this.state = 'preServe'
    this.stateT = demo ? 0.6 : -0.8
    this.pushUi()
  }

  /** Apply the player's customization (look, partner, team name/colour). */
  applyCustom(c) {
    TEAMS[0].name = (c.teamName || 'CORAL').toUpperCase()
    TEAMS[0].color = c.teamColor
    const [me, mate] = this.players
    me.look = { ...LOOKS[0], ...c.look, shirt: c.teamColor }
    me.name = (c.look.name || 'YOU').toUpperCase()
    // teammates wear the same kit; partner gets their own number
    const L = c.look || {}
    const num = String(L.number ?? '').trim()
    const mateNum = num ? String(((parseInt(num, 10) || 0) + 1 + ((c.partnerSeed || 0) % 7)) % 100) : ''
    mate.look = { ...partnerLook(c.partnerSeed), shirt: c.teamColor, kit: L.kit, pads: L.pads, padColor: L.padColor, numberColor: L.numberColor, number: mateNum,
      socks: L.socks, sockColor: L.sockColor, sockStripes: L.sockStripes }
    mate.name = mate.look.name
  }

  attachBall(rb) { this.ball = rb }
  attachHands(id, rb) { this.hands[id] = rb }
  attachFx(fx) { this.fx = this.replay.wrapFx(fx) }

  // ------------------------------------------------------------------ skills (the human's loadout)
  // Each skill is a trigger + an effect (game/skills.js). Triggers call fireSkills(); effects become
  // timed buffs on the player, one-shot "next touch" bonuses, or debuffs on the other team.
  // A buff lasts seconds (until = a time), the whole rally (until = Infinity) or the whole next rally (next).

  /** the summed bonus of a player's active buffs for one stat */
  stat(p, k) {
    if (!p?.human || this.demo || !p.buffs) return 0
    let v = 0
    for (const b of p.buffs) {
      if (b.next || b.until <= this.time) continue
      if (b.stat === k || (b.stat === 'zone' && (k === 'speed' || k === 'spike' || k === 'timing'))) v += b.v
    }
    return v
  }
  /** a debuff the other team put on this team */
  foeDebuff(team, k) {
    const d = this.foe?.[team]?.[k]
    return d && !d.next && d.until > this.time ? d.v : 0
  }
  /** use up a one-shot bonus */
  takeOnce(p, k) {
    if (!p?.human || this.demo || !p.once?.[k]) return 0
    const v = p.once[k]
    delete p.once[k]
    delete p.onceSrc?.[k]
    this.pushSkillState(p)
    return v
  }
  /** tell a human's HUD which of their skills are on, primed or waiting (and for how long) */
  pushSkillState(p) {
    if (!p?.human || this.demo || !p.loadout) return
    const foe = this.foe?.[1 - p.team] || {}
    const list = p.loadout.map((s) => {
      let st = 'idle', left = null
      for (const b of p.buffs) {
        if (b.src !== s.id) continue
        if (b.next) st = 'wait'
        else if (b.until > this.time) { st = 'on'; left = b.until === Infinity ? null : b.until - this.time }
      }
      for (const k in foe) {
        const f = foe[k]
        if (f.src !== s.id || f.keep) continue
        if (f.next) st = 'wait'
        else if (f.until > this.time) { st = 'on'; left = f.until === Infinity ? null : f.until - this.time }
      }
      if (st === 'idle' && Object.values(p.onceSrc || {}).includes(s.id)) st = 'ready'
      if (st === 'idle' && Object.values(foe).some((f) => f.keep && f.src === s.id)) st = 'ready'
      return { id: s.id, st, left: left === null ? null : Math.round(left * 10) / 10, rarity: s.rarity }
    })
    // the aura at their feet: on while any skill is active, in that skill's rarity colour
    const on = list.filter((x) => x.st === 'on')
    p.auraUntil = on.length ? Math.max(...on.map((x) => (x.left === null ? Infinity : this.time + x.left))) : -1
    p.auraColor = on.length ? RARITY[Math.max(...on.map((x) => x.rarity))].color : ''
    this.toHuman(p, { skillState: { list, id: Math.random() } })
  }
  fireSkills(p, trigger) {
    if (!p?.human || this.demo || !p.loadout?.length) return
    for (const s of p.loadout) if (s.trigger === trigger) this.applySkill(p, s)
  }
  teamSkills(team, trigger) { for (const h of this.humans) if (team === -1 || h.team === team) this.fireSkills(h, trigger) }
  applySkill(p, s, echoed) {
    const E = EFFECTS[s.effect]
    if (s.chance < 1 && Math.random() > s.chance) return // all-or-nothing effects are a chance on frequent triggers
    const until = s.d === 'rally' ? Infinity : s.d === 'next' ? Infinity : this.time + s.d
    const next = s.d === 'next'
    const prime = (k, v) => { p.once[k] = Math.max(p.once[k] || 0, v); (p.onceSrc ||= {})[k] = s.id }
    if (s.effect === 'spark') this.fireBonus(p, s.v)
    else if (s.effect === 'bullet') prime('bullet', s.v)
    else if (s.effect === 'instinct') prime('instinct', s.v)
    else if (E.next) prime(E.next, s.v)
    else if (E.once) prime(E.once, 1)
    else if (E.foeOnce) this.foe[1 - p.team][E.foeOnce] = { v: s.v, until: Infinity, keep: true, src: s.id }
    else if (E.echo) { if (!echoed) for (const o of p.loadout) if (!EFFECTS[o.effect].echo) this.applySkill(p, o, true) }
    else if (E.foe) this.foe[1 - p.team][E.foe] = { v: s.v, until, next, src: s.id }
    else if (E.stat) { p.buffs = p.buffs.filter((b) => b.src !== s.id); p.buffs.push({ stat: E.stat, v: s.v, until, next, src: s.id }) }
    else if (E.stats) { // trade-offs: a plus and a minus together
      p.buffs = p.buffs.filter((b) => b.src !== s.id)
      for (const [k, mult] of Object.entries(E.stats)) p.buffs.push({ stat: k, v: s.v * mult, until, next, src: s.id })
    } else if (E.slowmo) this.slowmo = Math.max(this.slowmo, s.v)
    if (!echoed) this.skillPing(p, s.id, s.name)
    this.pushSkillState(p)
  }
  /** use up a debuff that waits for one moment (Headwind: their next serve) */
  takeFoe(team, k) {
    const f = this.foe?.[team]?.[k]
    if (!f) return 0
    delete this.foe[team][k]
    for (const h of this.humans) if (h.team !== team) this.pushSkillState(h)
    return f.v
  }
  /** end of a rally: rally-long buffs end, next-rally buffs wait for newRally() to switch them on */
  endRallyBuffs() {
    for (const p of this.players) if (p.buffs) p.buffs = p.buffs.filter((b) => b.next || (b.until !== Infinity && b.until > this.time))
    for (const f of this.foe || []) for (const k in f) if (!f[k].next && !f[k].keep && f[k].until === Infinity) delete f[k]
    for (const h of this.humans) this.pushSkillState(h)
  }
  startRallyBuffs() {
    for (const p of this.players) if (p.buffs) for (const b of p.buffs) if (b.next) b.next = false
    for (const f of this.foe || []) for (const k in f) if (f[k].next) f[k].next = false
    for (const h of this.humans) this.pushSkillState(h)
  }
  /** the colour of a player's skill aura, or '' (online guests get it from the host's snapshots) */
  auraOf(p) {
    if (p.auraNet !== undefined) return p.auraNet
    return p.auraUntil > this.time ? p.auraColor : ''
  }
  gamePoint() {
    const [a, b] = this.score, t = this.pointsToWin - 1
    return (a >= t && a > b) || (b >= t && b > a)
  }
  /** light up a skill's badge in its owner's HUD */
  skillPing(p, id, text) {
    if (!p?.human || this.demo) return
    this.toHuman(p, { skillPing: { skill: id, text, id: Math.random() } })
  }
  /** fill some of a team's fire meter (skills) */
  fireBonus(p, amount) {
    if (!amount || !p?.human || this.demo) return
    const T = p.team, before = this.fireT[T]
    this.fireT[T] = Math.min(3, before + amount)
    if (this.fireT[T] >= 3 && before < 3) for (const h of this.humans) if (h.team === T) this.feedback('ON FIRE!', 'perfect', 'next spike is a', h)
    this.sendFire(T)
  }

  skill(p) {
    if (this.demo) return DIFFICULTY.normal
    // a human's CPU teammate is always solid (online versus has a human on both teams)
    if (this.players.some((q) => q.human && q.team === p.team)) return PARTNER_SKILL
    return this.skillCpu
  }

  pickServer() {
    const t = this.servingTeam
    this.lastServerSlot[t] = 1 - this.lastServerSlot[t]
    this.server = this.teams[t][this.lastServerSlot[t]]
  }

  newRally() {
    this.replay.clear()
    this.rally = { touchTeam: -1, touches: 0, lastPlayer: null, lastKind: null, version: 0, eventT: this.time, contacts: 0, crossings: 0 }
    if (!this.demo && this.players) {
      this.startRallyBuffs()
      this.teamSkills(-1, 'rallyStart')
      for (const T of [0, 1]) if (this.score[1 - T] - this.score[T] >= 3) this.teamSkills(T, 'trailing')
      if (this.gamePoint()) this.teamSkills(-1, 'gamePoint')
    }
    this.lastContactT = -10
    this.lastBlockT = -10
    this.markers.landing = null
    this.markers.spike = null
    this.landing = null
    this.players.forEach((p) => { p.ai.decided = -1; p.ai.blockGo = false; p.serveState = null })
    // forget last rally's phases: otherwise after an ace the receiving team keeps its stale 'receive' roles
    // (same phase + same version number) and nobody is ever assigned to take the next serve
    this.phase = [null, null]
    this.phaseVersion = [-1, -1]
  }

  formation(p) {
    const d = p.dir
    if (p.team === this.servingTeam) {
      if (p === this.server) return [-d * 9.0, (p.slot === 0 ? -1 : 1) * 1.6]
      return [-d * 2.4, (p.slot === 0 ? -1 : 1) * 1.8]
    }
    return [-d * 5.6, (p.slot === 0 ? -1 : 1) * 2.0]
  }

  placeFormation(instant) {
    for (const p of this.players) {
      const [x, z] = this.formation(p)
      p.target.set(x, 0, z)
      if (instant) { p.pos.set(x, 0, z); p.vel.set(0, 0, 0); p.y = 0; p.vy = 0; p.airborne = false }
    }
  }

  // ------------------------------------------------------------------ main update
  update(dt) {
    if (this.state === 'replay') return this.updateReplay(dt)
    this.time += dt
    this.stateT += dt
    this.hype = Math.max(0, this.hype - dt * 0.35)
    this.shake = Math.max(0, this.shake - dt * 3)
    this.readBall()

    if (this.state === 'live') {
      this.traj.compute(this.ballPos, this.ballVel)
      this.landing = this.traj.landing()
      this.computePhases()
      this.checkNetPlane()
      this.updateMarkers()
    } else {
      this.markers.landing = null
      this.markers.spike = null
      for (const h of this.humans) if (h.mk) { h.mk.spike = null; h.mk.landing = null; if (this.state !== 'serve') h.mk.cue = null }
    }

    if (this.state === 'preServe') this.updatePreServe()
    else if (this.state === 'serve') this.updateServe()
    else if (this.state === 'dead') this.updateDead()

    for (const p of this.players) this.updatePlayer(p, dt)
    if (this.state === 'live' || (this.state === 'serve' && this.server.serveState === 'toss')) {
      for (const p of this.players) this.checkContact(p)
    }
    this.syncHands()
    if (this.state === 'live') this.checkFloorFallback()
  }

  readBall() {
    if (!this.ball) return
    const t = this.ball.translation(), v = this.ball.linvel()
    this.ballPrev.copy(this.ballPos)
    this.ballPos.set(t.x, t.y, t.z)
    this.ballVel.set(v.x, v.y, v.z)
  }

  setBall(p, v, spin) {
    if (!this.ball) return
    this.ball.setGravityScale(1, true)
    if (p) this.ball.setTranslation(p, true)
    this.ball.setLinvel(v, true)
    if (spin) this.ball.setAngvel(spin, true)
    this.ballVel.set(v.x, v.y, v.z)
    this.traj.compute(this.ballPos, this.ballVel)
  }

  holdBall(p) {
    if (!this.ball) return
    this.ball.setGravityScale(0, true)
    this.ball.setTranslation(p, true)
    this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.ball.setAngvel({ x: 0, y: 0.5, z: 0 }, true)
    this.ballPos.copy(p)
    this.ballPrev.copy(p)
  }

  // ------------------------------------------------------------------ states
  updatePreServe() {
    const dur = this.demo ? 1.0 : 0.9
    this.holdBall(this.handPoint(this.server, _c))
    if (this.stateT > dur) {
      this.state = 'serve'
      this.stateT = 0
      this.server.serveState = 'ready'
      this.server.ai.tossAt = rand(0.4, 0.8)
      if (!this.demo && this.server.human) this.toHuman(this.server, { hint: 'serve' })
      if (this.stateT === 0) audio.play('whistle', { vol: 0.5 })
    }
  }

  updateServe() {
    const s = this.server
    if (s.serveState === 'ready') {
      this.holdBall(this.handPoint(s, _c))
      if (!s.human && this.stateT > s.ai.tossAt) this.toss(s)
    } else if (s.serveState === 'toss') {
      if (!s.human && !s.action && this.stateT > s.ai.swingAt) this.pressHit(s)
      if (this.ballPos.y < 0.75 && this.ballVel.y < 0) {
        // missed the toss - catch it and try again (arcade friendly)
        s.serveState = 'ready'
        this.stateT = 0
        s.ai.tossAt = rand(0.5, 1.0)
        if (s.human) this.feedback('RE-TOSS', 'bad', '', s)
      }
    }
  }

  toss(s) {
    s.serveState = 'toss'
    this.stateT = 0
    const h = this.handPoint(s, _c)
    this.setBall({ x: h.x, y: 1.55, z: h.z }, { x: s.dir * 1.0, y: 7.8, z: 0 }, { x: 0, y: 0, z: 0 })
    s.ai.swingAt = 0.56 + randn() * this.skill(s).jitter
    s.action = { type: 'toss', t: 0, dur: 0.4, done: true }
    if (s.human) this.toHuman(s, { hint: 'serve2' })
  }

  updateDead() {
    if (this.stateT > 1.35 && !this.wipeSent) { this.wipeSent = true; this.wipe() }
    if (this.stateT > 1.7) {
      if (this.shouldReplay() && this.replay.start(this.lastContactT)) {
        this.state = 'replay'
        this.stateT = 0
        this.markers.landing = null
        this.markers.spike = null
        this.markers.cue = null
        this.replayEnd = 0
        this.ui({ replay: true, banner: null, hint: null, replayFx: null })
        audio.play('replay', { vol: 0.8 })
        return
      }
      this.afterPoint()
    }
  }

  /** may this player cut the replay short? Only someone on the team whose point it is (or anyone, on a CPU team's point) */
  canSkipReplay(p) {
    if (!p) return false
    const owner = this.rallyWinner
    if (owner === undefined || owner === null || p.team === owner) return true
    return !this.players.some((q) => q.human && q.team === owner)
  }

  shouldReplay() {
    if (this.demo || this.replayMode === 'off') return false
    if (this.replayMode === 'all') return true
    return /STUFF BLOCK/.test(this.lastReason || '') || this.lastWasFire || this.lastWasMax || this.lastContacts >= 9
  }

  updateReplay(dt) {
    this.time += dt
    this.stateT += dt
    this.shake = Math.max(0, this.shake - dt * 3)
    // a replay belongs to the team that won the point: their humans may skip it, the other side has to watch
    // (a CPU team's point can be skipped by anyone)
    const local = (input.pressed('hit') || input.pressed('jump') || this.skipReplay) && this.canSkipReplay(this.human)
    const rp = this.remote ? this.players[this.remote.slot] : null
    const remote = rp && (this.remote.input.pressed('hit') || this.remote.input.pressed('jump') || this.remoteSkip) && this.canSkipReplay(rp)
    this.skipReplay = false
    this.remoteSkip = false
    const skip = this.stateT > 0.35 && (local || remote)
    const done = this.replay.update(dt)
    if (this.replay.ballPos) {
      // read from the recording (the kinematic body lags one step behind)
      this.ballPrev.copy(this.ballPos)
      this.ballPos.set(this.replay.ballPos.x, this.replay.ballPos.y, this.replay.ballPos.z)
      this.ballVel.set(this.replay.ballVel.x, this.replay.ballVel.y, this.replay.ballVel.z)
    }
    if (!this.replayEnd && (done || skip)) { this.replayEnd = this.stateT + 0.35; this.wipe() }
    if (this.replayEnd && this.stateT >= this.replayEnd) {
      this.replayEnd = 0
      this.skipReplay = false
      this.replay.stop()
      this.ui({ replay: false })
      for (const p of this.players) { p.action = null; p.airborne = false; p.y = 0; p.vy = 0; p.vel.set(0, 0, 0) }
      this.rally.fire = false
      this.afterPoint()
    }
  }

  afterPoint() {
    {
      if (this.over) {
        this.state = 'over'
        return
      }
      this.newRally()
      this.placeFormation(false)
      this.state = 'preServe'
      this.stateT = 0
      this.ui({ banner: null, touches: 0, touchTeam: -1 })
    }
  }

  // ------------------------------------------------------------------ phases & roles
  computePhases() {
    const L = this.landing
    const side = L ? (L.x < 0 ? 0 : 1) : (this.ballPos.x < 0 ? 0 : 1)
    for (const T of [0, 1]) {
      let ph
      if (side === T) {
        if (this.rally.touchTeam === T) ph = this.rally.touches >= 3 ? 'spent' : this.rally.touches === 1 ? 'set' : 'attack'
        else ph = 'receive'
      } else ph = 'defend'
      if (ph !== this.phase[T] || this.phaseVersion[T] !== this.rally.version) {
        this.phase[T] = ph
        this.phaseVersion[T] = this.rally.version
        this.assignRoles(T, ph)
      }
    }
  }

  assignRoles(T, ph) {
    const [a, b] = this.teams[T]
    const lp = this.rally.lastPlayer
    if (ph === 'receive') {
      const ip = this.interceptPoint('bump')
      const ta = ip ? a.pos.distanceTo(_c.set(ip.x, 0, ip.z)) : 0
      const tb = ip ? b.pos.distanceTo(_c.set(ip.x, 0, ip.z)) + (b.airborne ? 0.6 : 0) : 1
      let recv = (ta + (a.airborne ? 0.6 : 0)) <= tb ? a : b
      // on slow balls (serves, free balls) the player gets first touch so they get to spike;
      // hard-driven balls go to whoever is closer
      const h = a.human ? a : b.human ? b : null
      const hard = this.rally.lastKind === 'spike' || this.rally.lastKind === 'tip'
      if (h && !this.demo && !hard && ip) {
        const hd = h.pos.distanceTo(_c.set(ip.x, 0, ip.z)), pd = h.partner.pos.distanceTo(_c.set(ip.x, 0, ip.z))
        recv = pd + 2.4 < hd ? h.partner : h
      }
      recv.role = 'receiver'
      recv.partner.role = 'setter'
    } else if (ph === 'set') {
      const toucher = lp && lp.team === T ? lp : a
      toucher.role = 'spiker'
      toucher.partner.role = 'setter'
    } else if (ph === 'attack') {
      const setter = lp && lp.team === T ? lp : a
      setter.role = 'cover'
      setter.partner.role = 'spiker'
    } else if (ph === 'defend') {
      const blocker = Math.abs(a.pos.x) <= Math.abs(b.pos.x) ? a : b
      blocker.role = 'blocker'
      blocker.partner.role = 'back'
    } else {
      a.role = 'back'; b.role = 'back'
    }
    for (const p of this.teams[T]) {
      p.ai.err = randn() * this.skill(p).jitter
      p.ai.jumpErr = randn() * this.skill(p).jitter * 1.4
      p.ai.blockGo = Math.random() < this.skill(p).block
      p.ai.jumped = false
    }
    this.rally.eventT = this.time
  }

  /** Where the incoming ball descends through a hitting height (falls back to the landing spot). */
  interceptPoint(kind) {
    const h = HEIGHTS[kind]
    const d = this.traj.descend(h)
    if (d) return d
    return this.landing
  }

  // ------------------------------------------------------------------ AI
  aiThink(p) {
    const sk = this.skill(p)
    const d = p.dir
    let tx = p.target.x, tz = p.target.z
    let speed = PLAYER.speed * sk.speed * (1 - this.foeDebuff(p.team, 'slow')) * (1 - this.foeDebuff(p.team, 'freeze')) * (1 + this.stat(p.partner, 'mateSpeed'))
    if (this.rally.lastKind === 'serve') speed = Math.max(speed, PLAYER.speed * 0.93)

    if (this.state === 'preServe' || this.state === 'dead' || this.state === 'over') {
      const [fx, fz] = this.formation(p)
      if (this.state === 'preServe') { tx = fx; tz = fz } else { tx = p.pos.x; tz = p.pos.z }
      if (this.state === 'dead') return this.moveToward(p, p.pos.x, p.pos.z, 0)
      return this.moveToward(p, tx, tz, speed)
    }
    if (this.state === 'serve') {
      if (p === this.server) {
        if (p.serveState === 'ready') return this.moveToward(p, -d * 9.0, p.pos.z, speed * 0.5)
        return this.moveToward(p, p.pos.x, p.pos.z, 0)
      }
      const [fx, fz] = this.formation(p)
      return this.moveToward(p, fx, fz, speed)
    }

    const ph = this.phase[p.team]
    const opp = this.phase[1 - p.team]
    const ball = this.ballPos

    if (p.partner.human && !this.demo) this.partnerAdjust(p, ph)
    const react = (this.rally.lastKind === 'serve' ? Math.min(sk.reaction, 0.16) : this.rally.fire ? sk.reaction * 1.8 + 0.15 : this.rally.lastKind === 'spike' || this.rally.lastKind === 'tip' ? sk.reaction * 0.55 : sk.reaction) + this.foeDebuff(p.team, 'blind') - this.stat(p.partner, 'mateReact') +
      (typeof this.rally.float === 'number' && this.rally.float !== p.team && this.rally.lastKind === 'serve' ? 0.25 : 0) // Float Serve
    if (this.time - this.rally.eventT < react && p.ai.decided !== this.rally.version) {
      return this.moveToward(p, p.target.x, p.target.z, speed * 0.4)
    }
    p.ai.decided = this.rally.version

    if (ph === 'receive' && p.role === 'receiver') {
      const ip = this.interceptPoint('bump')
      const L = this.landing
      const out = L && (Math.abs(L.x) > COURT.hl + 0.35 || Math.abs(L.z) > COURT.hw + 0.35)
      if (out && Math.random() < sk.read) {
        // read it as out - get out of the way
        return this.moveToward(p, p.pos.x, p.pos.z, 0)
      }
      if (ip) {
        tx = ip.x - d * 0.2
        tz = ip.z
        const dist = Math.hypot(tx - p.pos.x, tz - p.pos.z)
        const tAvail = ip.t
        if (!p.action && !p.airborne) {
          const tEnter = this.traj.enter(p.pos.x, p.pos.z, RADII.bump[0], RADII.bump[1], { y0: 0, vy: 0, g: 0, off: HEIGHTS.bump }, 1.5)
          if (tEnter >= 0 && tEnter <= IDEAL.bump + p.ai.err) this.pressHit(p)
          else if (dist > speed * tAvail + 0.45 && dist < 4.3 && tAvail < 0.62 && tAvail > 0.1) {
            this.pressDive(p, { x: tx - p.pos.x, z: tz - p.pos.z })
          }
        }
      }
      return this.moveToward(p, tx, tz, speed)
    }

    if (ph === 'receive' && p.role === 'setter') {
      const L = this.landing
      return this.moveToward(p, -d * 1.6, clamp((L ? L.z : 0) * 0.35, -2, 2), speed)
    }

    if (ph === 'set' && p.role === 'setter') {
      const high = this.traj.apex() > HEIGHTS.set + 0.35
      const kind = high ? 'set' : 'bump'
      const ip = this.interceptPoint(kind)
      if (ip) {
        tx = ip.x - d * 0.12
        tz = ip.z
        if (!p.action && !p.airborne) {
          const tEnter = this.traj.enter(p.pos.x, p.pos.z, RADII[kind][0], RADII[kind][1], { y0: 0, vy: 0, g: 0, off: HEIGHTS[kind] }, 1.5)
          if (tEnter >= 0 && tEnter <= IDEAL[kind] + p.ai.err) this.pressHit(p)
        }
      }
      return this.moveToward(p, tx, tz, speed)
    }

    if (ph === 'set' && p.role === 'spiker') {
      // approach position: back off the net in the lane the set will come to
      const lane = clamp(p.pos.z, -2.8, 2.8)
      return this.moveToward(p, -d * 3.9, lane, speed)
    }

    if (ph === 'attack' && p.role === 'spiker') {
      const sp = this.traj.descend(HEIGHTS.spike)
      const sameSide = sp && Math.sign(sp.x) === -d
      if (sp && sameSide && Math.abs(sp.x) < 5.5) {
        tx = sp.x - d * 0.3
        tz = sp.z
        if (!p.airborne && !p.action && !p.ai.jumped) {
          const dist = Math.hypot(tx - p.pos.x, tz - p.pos.z)
          if (sp.t <= 0.3 + p.ai.jumpErr && dist < 1.3) {
            this.pressJump(p)
            p.ai.jumped = true
            p.ai.aim = this.aimFor(p)
            p.ai.aimV = this.rally.version
          }
        }
        if (p.airborne && !p.action && p.jumpKind === 'attack') {
          const c = this.sweetSpot(p, 'spike', _c)
          const tEnter = this.traj.enter(c.x, c.z, RADII.spike[0], RADII.spike[1], { y0: p.y, vy: p.vy, g: PLAYER.g, off: PLAYER.reach }, 0.8)
          if (tEnter >= 0 && tEnter <= IDEAL.spike + p.ai.err) this.pressHit(p)
        }
        return this.moveToward(p, tx, tz, speed * 1.08)
      }
      // set is too low or too tight: play it over with a bump
      const ip = this.interceptPoint('bump')
      if (ip) {
        if (!p.action && !p.airborne) {
          const tEnter = this.traj.enter(p.pos.x, p.pos.z, RADII.bump[0], RADII.bump[1], { y0: 0, vy: 0, g: 0, off: HEIGHTS.bump }, 1.5)
          if (tEnter >= 0 && tEnter <= IDEAL.bump + p.ai.err) this.pressHit(p)
        }
        return this.moveToward(p, ip.x - d * 0.2, ip.z, speed)
      }
    }

    if (ph === 'attack' && p.role === 'cover') {
      return this.moveToward(p, -d * 3.2, clamp(ball.z * 0.5, -2.5, 2.5), speed * 0.8)
    }

    if (ph === 'defend' && p.role === 'blocker') {
      if (opp === 'attack') {
        const sp = this.traj.descend(HEIGHTS.spike)
        const z = sp ? sp.z : ball.z
        tx = -d * 0.55
        tz = clamp(z + randn() * 0.05, -3.6, 3.6)
        if (p.ai.blockGo && sp && !p.airborne && !p.ai.jumped && sp.t <= 0.36 + p.ai.jumpErr) {
          this.pressJump(p)
          p.ai.jumped = true
        }
        return this.moveToward(p, tx, tz, speed)
      }
      return this.moveToward(p, -d * 0.9, clamp(ball.z * 0.5, -2.5, 2.5), speed * 0.8)
    }

    if (ph === 'defend' && p.role === 'back') {
      const bl = p.partner
      if (opp === 'attack') {
        const hitter = this.teams[1 - p.team].find((f) => f.ai.aim && f.ai.aimV === this.rally.version)
        if (hitter) {
          if (p.ai.readV !== this.rally.version) { p.ai.readV = this.rally.version; p.ai.reads = Math.random() < sk.read * 0.75 }
          if (p.ai.reads) {
            const a = hitter.ai.aim
            const ax = a.depth === 'short' ? a.tx - d * 0.6 : a.tx - d * 0.9
            return this.moveToward(p, clamp(ax, -7.5, 7.5), clamp(a.tz, -3.8, 3.8), speed)
          }
        }
        // default: cover the cross-court angle the block leaves open
        return this.moveToward(p, -d * 5.2, clamp(-bl.pos.z * 0.6, -2.8, 2.8), speed)
      }
      return this.moveToward(p, -d * 5.4, clamp(-bl.pos.z * 0.5 + ball.z * 0.3, -2.8, 2.8), speed * 0.85)
    }

    return this.moveToward(p, p.pos.x, p.pos.z, speed * 0.5)
  }

  /** The human's AI partner reacts to what the player is actually doing. */
  partnerAdjust(p, ph) {
    const h = p.partner
    if (ph === 'receive') {
      const ip = this.interceptPoint('bump')
      if (!ip || h.action || p.action) return
      const hd = Math.hypot(h.pos.x - ip.x, h.pos.z - ip.z), md = Math.hypot(p.pos.x - ip.x, p.pos.z - ip.z)
      const humanLate = hd > PLAYER.speed * ip.t + 0.7
      const hard = this.rally.lastKind === 'spike' || this.rally.lastKind === 'tip'
      if (p.role === 'setter' && h.role === 'receiver' && ((hard && md + 1.0 < hd) || (humanLate && md + 0.5 < hd))) {
        p.role = 'receiver'; h.role = 'setter'; p.ai.decided = this.rally.version
      } else if (p.role === 'receiver' && h.role === 'setter' && hd + 1.2 < md && hd < 1.6) {
        p.role = 'setter'; h.role = 'receiver'
      }
    } else if (ph === 'defend') {
      const px = Math.abs(p.pos.x), hx = Math.abs(h.pos.x)
      if (p.role === 'blocker' && hx + 1 < px) { p.role = 'back'; h.role = 'blocker' }
      else if (p.role === 'back' && px + 1 < hx) { p.role = 'blocker'; h.role = 'back' }
    }
  }

  moveToward(p, tx, tz, speed) {
    p.target.set(tx, 0, tz)
    const dx = tx - p.pos.x, dz = tz - p.pos.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.06 || speed === 0) return { x: 0, z: 0 }
    const s = Math.min(speed, dist * 6)
    return { x: (dx / dist) * s, z: (dz / dist) * s }
  }

  // ------------------------------------------------------------------ player control
  humanThink(p, dt) {
    const inp = p.input || input
    const mk = p.mk || this.markers
    const m = inp.move()
    const SPD = PLAYER.speed * (1 + this.stat(p, 'speed')) * (1 + Math.min(0.3, this.stat(p, 'momentum') * (this.rally?.contacts || 0))) * (1 - this.foeDebuff(p.team, 'slow')) * (1 - this.foeDebuff(p.team, 'freeze')) * (1 + this.stat(p.partner, 'mateSpeed'))
    // screen up = toward the net, screen right = +z for team 0 (team 1 sees the court mirrored)
    let vx = m.y * SPD * p.dir
    let vz = m.x * SPD * p.dir
    if (inp.held('strafe')) { vx *= 0.7; vz *= 0.7 }
    if (this.state === 'serve' && p === this.server && p.serveState === 'ready') {
      vx = p.dir > 0 ? Math.min(0, vx) : Math.max(0, vx) // stay behind the line
      if (inp.pressed('hit')) this.toss(p)
      return { x: vx * 0.6, z: vz * 0.6 }
    }
    if (this.state === 'preServe' || this.state === 'dead') {
      if (this.state === 'preServe') {
        const [fx, fz] = this.formation(p)
        return this.moveToward(p, fx, fz, SPD)
      }
      return { x: 0, z: 0 }
    }
    if (this.state === 'live') {
      // gentle magnet toward where the player needs to be for their touch
      const ph = this.phase[p.team]
      const L = this.landing
      const out = L && (Math.abs(L.x) > COURT.hl + 0.35 || Math.abs(L.z) > COURT.hw + 0.35)
      let tgt = null
      if (ph === 'receive' && p.role === 'receiver' && !p.airborne && !out) {
        const ip = this.interceptPoint('bump')
        if (ip && ip.x * p.dir < 0) tgt = [ip.x - p.dir * 0.2, ip.z]
      } else if (ph === 'set' && p.role === 'setter' && !p.airborne) {
        const ip = this.interceptPoint(this.traj.apex() > HEIGHTS.set + 0.35 ? 'set' : 'bump')
        if (ip && ip.x * p.dir < 0) tgt = [ip.x - p.dir * 0.12, ip.z]
      } else if (ph === 'attack' && p.role === 'spiker' && mk.spike) {
        tgt = [mk.spike.x, mk.spike.z]
      }
      if (tgt) {
        const dx = tgt[0] - p.pos.x, dz = tgt[1] - p.pos.z, dist = Math.hypot(dx, dz)
        const idle = Math.hypot(m.x, m.y) < 0.15
        if (this.autoMove && idle && dist > 0.05) {
          const s2 = Math.min(SPD, dist * 6)
          vx = (dx / dist) * s2
          vz = (dz / dist) * s2
        } else if (dist < 2.8 * (1 + this.stat(p, 'magnet')) && dist > 0.05) { // Autopilot pulls harder
          const pull = Math.min(SPD, dist * 5) * (1 - Math.min(1, Math.hypot(m.x, m.y)) * 0.45) * (1 + this.stat(p, 'magnet'))
          vx += (dx / dist) * pull
          vz += (dz / dist) * pull
          const sp = Math.hypot(vx, vz), cap = SPD * 1.1
          if (sp > cap) { vx *= cap / sp; vz *= cap / sp }
        }
      }
    }
    // Reflex Dive: throw yourself at a ball you can't run down
    if (this.state === 'live' && this.stat(p, 'autoDive') && !p.action && !p.airborne && this.phase[p.team] === 'receive' && p.role === 'receiver') {
      const ip = this.interceptPoint('bump')
      if (ip && ip.x * p.dir < 0) {
        const dist = Math.hypot(ip.x - p.pos.x, ip.z - p.pos.z)
        if (dist > SPD * ip.t + 0.45 && dist < 4.3 && ip.t < 0.62 && ip.t > 0.1) this.pressDive(p, { x: ip.x - p.pos.x, z: ip.z - p.pos.z })
      }
    }
    // CHARGE: hold J on a spike or serve to wind up, release to smash
    const canCharge = (this.state === 'serve' && p === this.server && p.serveState === 'toss' && !(p.action && p.action.type === 'serve')) ||
      (this.state === 'live' && p.airborne && p.jumpKind === 'attack' && !p.action)
    if (!p.airborne && !p.queuedJump && this.state === 'live') p.holdFromGround = false
    if (inp.pressed('hit')) {
      // J does everything: on the spike approach it times the jump for you, in the air it swings
      if (canCharge) this.startCharge(p)
      else if (this.state === 'live' && !p.airborne && this.phase[p.team] === 'attack' && p.role === 'spiker' && mk.spike) { p.queuedJump = true; p.holdFromGround = true }
      else this.pressHit(p)
    }
    if (!p.charging && canCharge && p.holdFromGround && inp.held('hit')) this.startCharge(p)
    if (p.charging) {
      const before = p.charge
      p.charge = Math.min(1 + Math.min(0.6, this.stat(p, 'overcharge')), p.charge + (dt * (1 + this.stat(p, 'charge'))) / 0.55) // Overcharge goes past full
      if (p.charge >= 1 && before < 1) audio.play('charge_full', { vol: 0.8 })
      const cue = mk.cue
      const tooLate = this.state === 'serve' ? this.ballPos.y < 2.5 && this.ballVel.y < 0 : (cue && cue.rem < -0.05) || p.vy < -5
      if (!inp.held('hit') || tooLate || !canCharge) {
        p.charging = false
        p.holdFromGround = false
        if (canCharge) { p.power = p.charge; this.pressHit(p) }
      }
    }
    mk.charge = p.charging ? Math.min(1, p.charge) : 0
    if (p.queuedJump) {
      const sp = mk.spike
      if (!sp || p.airborne || this.phase[p.team] !== 'attack') p.queuedJump = false
      else if (sp.t <= 0.32) { this.pressJump(p); p.queuedJump = false }
    }
    if (inp.pressed('set') && !p.airborne) this.pressHit(p, 'set')
    p.strafe = inp.held('strafe')
    if (inp.pressed('jump')) this.pressJump(p)
    if (inp.pressed('dive')) {
      let dx = vx, dz = vz
      if (Math.hypot(dx, dz) < 0.1) {
        const ip = this.interceptPoint('bump')
        if (ip) { dx = ip.x - p.pos.x; dz = ip.z - p.pos.z } else { dx = p.dir; dz = 0 }
      }
      this.pressDive(p, { x: dx, z: dz })
    }
    return { x: vx, z: vz }
  }

  pressHit(p, force) {
    if (p.action && p.action.type === 'dive') return
    if (p.action && !p.action.done && p.action.t < 0.3) return
    if (this.state === 'serve' && p === this.server) {
      if (p.serveState === 'ready') return this.toss(p)
      if (p.serveState === 'toss') {
        p.action = { type: 'serve', t: 0, dur: 0.75, done: false }
        if (!p.airborne) {
          p.airborne = true
          p.vy = 5.6
          p.vel.x = p.dir * 2.6
          p.jumpKind = 'attack'
        }
      }
      return
    }
    if (this.state !== 'live') return
    if (p.airborne) {
      p.action = { type: 'spike', t: 0, dur: p.human ? 0.72 : 0.5, done: false }
      return
    }
    // overhead set or forearm bump, depending on how high the ball will be when it reaches us
    let type = 'bump'
    const n = Math.min(this.traj.n, 40)
    let best = Infinity, bestY = 0
    for (let i = 0; i < n; i++) {
      const dx = this.traj.x(i) - p.pos.x, dz = this.traj.z(i) - p.pos.z
      const dd = dx * dx + dz * dz
      if (dd < best) { best = dd; bestY = this.traj.y(i) }
    }
    if (force === 'set' && bestY > 1.2) type = 'set'
    else if (force === 'bump') type = 'bump'
    else if (bestY > 1.6 && this.rally.touchTeam === p.team && this.rally.touches === 1) type = 'set'
    else if (bestY > 1.75) type = 'set'
    p.action = { type, t: 0, dur: p.human ? 0.75 : 0.55, done: false }
  }

  startCharge(p) {
    p.charging = true
    p.charge = this.takeOnce(p, 'instantCharge') ? 1 : 0
    if (p.charge >= 1) audio.play('charge_full', { vol: 0.8 })
    audio.play('charge', { vol: 0.7 })
  }

  pressJump(p) {
    if (p.airborne || (p.action && p.action.type === 'dive') || this.foeDebuff(p.team, 'freeze')) return
    if (this.state !== 'live') return
    const nearNet = Math.abs(p.pos.x) < 1.8
    const ours = this.rally.touchTeam === p.team && this.rally.touches < 3 && this.landing && Math.sign(this.landing.x) === -p.dir
    p.jumpKind = nearNet && !ours ? 'block' : 'attack'
    p.airborne = true
    p.vy = PLAYER.jumpV * Math.sqrt(1 + this.stat(p, 'jump')) * Math.sqrt(1 - Math.min(0.5, this.foeDebuff(p.team, 'heavy'))) // jump height grows with the square of take-off speed
    this.fireSkills(p, 'jump')
    if (p.jumpKind === 'block') p.vel.multiplyScalar(0.2)
    else p.vel.multiplyScalar(0.7)
    audio.play('jump', { vol: 0.5, pan: p.pos.z / 8 })
  }

  pressDive(p, dirv) {
    if (p.airborne || (p.action && p.action.type === 'dive') || this.foeDebuff(p.team, 'freeze')) return
    if (this.state !== 'live') return
    const l = Math.hypot(dirv.x, dirv.z) || 1
    p.action = { type: 'dive', t: 0, dur: 1.15 * (1 - Math.min(0.6, this.stat(p, 'recover'))), done: false, dx: dirv.x / l, dz: dirv.z / l, puffed: false }
    this.fireSkills(p, 'dive')
    p.facing = Math.atan2(dirv.x / l, dirv.z / l)
    audio.play('dive', { vol: 0.8, pan: p.pos.z / 8 })
  }

  updatePlayer(p, dt) {
    let want
    if (p.human && !this.demo) want = this.humanThink(p, dt)
    else want = this.aiThink(p) || { x: 0, z: 0 }

    const a = p.action
    if (a) {
      a.t += dt
      if (!a.done && (a.type === 'bump' || a.type === 'set' || a.type === 'spike' || a.type === 'dive') && a.t > this.win(p, a.type)[1]) {
        a.done = true
        if (p.human && this.ballPos.distanceTo(p.pos) < 3) {
          this.feedback('MISS', 'bad', '', p)
          this.fireSkills(p, 'miss')
          p.mm.whiff = true
          audio.play('ooh', { vol: 0.6 })
        }
      }
      if (a.t > a.dur && !(a.type === 'serve' && p.airborne)) p.action = null
    }

    if (a && a.type === 'dive') {
      if (a.t < 0.32) {
        const s = 7.4 * (1 + this.stat(p, 'dive')) * (1 - Math.min(0.7, this.foeDebuff(p.team, 'diveSlow'))) * (1 - (a.t / 0.32) * 0.45)
        p.vel.set(a.dx * s, 0, a.dz * s)
      } else {
        p.vel.multiplyScalar(Math.exp(-12 * dt))
        if (!a.puffed) {
          a.puffed = true
          this.fx?.spawn('sand', { x: p.pos.x + a.dx * 0.8, y: 0.02, z: p.pos.z + a.dz * 0.8 }, { scale: 0.016 })
        }
      }
    } else if (p.airborne) {
      const air = 1 + this.stat(p, 'air') // Air Glide: more steering in the air
      const k = 1 - Math.exp(-2 * air * dt)
      p.vel.x += (want.x * Math.min(1, 0.35 * air) - p.vel.x) * k
      p.vel.z += (want.z * Math.min(1, 0.35 * air) - p.vel.z) * k
    } else {
      let slow = 1
      if (a && (a.type === 'bump' || a.type === 'set') && a.t < 0.35) slow = 0.3
      const k = 1 - Math.exp(-14 * dt)
      p.vel.x += (want.x * slow - p.vel.x) * k
      p.vel.z += (want.z * slow - p.vel.z) * k
    }

    if (!p.airborne && this.foeDebuff(p.team, 'freeze')) { p.vel.x = 0; p.vel.z = 0 } // Freeze: stuck where they stand
    p.pos.x += p.vel.x * dt
    p.pos.z += p.vel.z * dt
    if (p.airborne) {
      p.vy -= PLAYER.g * dt * (p.vy < 0 ? 1 - Math.min(0.6, this.stat(p, 'hang')) : 1) // Feather: a slower fall
      p.y += p.vy * dt
      if (p.y <= 0) {
        p.y = 0
        p.vy = 0
        p.airborne = false
        p.jumpKind = null
        p.landT = this.time
        if (p.action && p.action.type === 'serve') p.action = null
        audio.play('sand', { vol: 0.35, pan: p.pos.z / 8, throttle: 0.1 })
      }
    }

    // keep to our side of the net
    if (p.dir > 0) p.pos.x = clamp(p.pos.x, -12.5, -PLAYER.sideLimit)
    else p.pos.x = clamp(p.pos.x, PLAYER.sideLimit, 12.5)
    p.pos.z = clamp(p.pos.z, -7.5, 7.5)

    // facing
    const spd = Math.hypot(p.vel.x, p.vel.z)
    const prevStep = Math.floor(p.runPhase / Math.PI)
    p.runPhase += spd * dt * 2.1
    if (!p.airborne && spd > 1.5 && Math.floor(p.runPhase / Math.PI) !== prevStep && this.state !== 'replay') {
      audio.play('step', { vol: p.human ? 0.55 : 0.22, pan: p.pos.z / 8, rate: 0.9 + Math.random() * 0.2, throttle: 0 })
    }
    let face
    if (a && a.type === 'dive') face = p.facing
    else if (p.strafe && p.human) face = Math.atan2(p.dir, 0) // strafe: keep facing the net
    else if (spd > 2.6 && !p.airborne && (p.vel.x * p.dir) / spd > -0.4) face = Math.atan2(p.vel.x, p.vel.z)
    else {
      const bx = this.ballPos.x - p.pos.x, bz = this.ballPos.z - p.pos.z
      face = Math.hypot(bx, bz) > 0.4 ? Math.atan2(bx, bz) : Math.atan2(p.dir, 0)
      // don't fully turn our back on the net
      const netFace = Math.atan2(p.dir, 0)
      face = angleLerp(netFace, face, 0.65)
    }
    p.facing = angleLerp(p.facing, face, 1 - Math.exp(-10 * dt))
    if (p.mood) {
      p.moodT -= dt
      if (p.moodT <= 0) p.mood = null
    }
  }

  handPoint(p, out) {
    const fx = Math.sin(p.facing), fz = Math.cos(p.facing)
    return out.set(p.pos.x + fx * 0.42 + fz * 0.12, 1.15 + p.y, p.pos.z + fz * 0.42 - fx * 0.12)
  }

  sweetSpot(p, type, out) {
    const fx = Math.sin(p.facing), fz = Math.cos(p.facing)
    switch (type) {
      case 'bump': return out.set(p.pos.x + fx * 0.3, HEIGHTS.bump, p.pos.z + fz * 0.3)
      case 'set': return out.set(p.pos.x + fx * 0.15, HEIGHTS.set, p.pos.z + fz * 0.15)
      case 'dive': {
        const a = p.action
        return out.set(p.pos.x + (a?.dx || 0) * 0.7, 0.4, p.pos.z + (a?.dz || 0) * 0.7)
      }
      case 'spike':
      case 'serve':
      default:
        return out.set(p.pos.x + p.dir * 0.3, p.y + PLAYER.reach, p.pos.z)
    }
  }

  /** Live window of a swing. The player gets extra slack so an early press still connects. */
  win(p, type) {
    const w = WINDOW[type]
    return p.human && !this.demo && (type === 'bump' || type === 'set' || type === 'spike') ? [w[0], w[1] + 0.28 + (type === 'spike' ? this.stat(p, 'spikeWin') : 0)] : w
  }

  // ------------------------------------------------------------------ contact
  checkContact(p) {
    const a = p.action
    if (!a || a.done || !WINDOW[a.type]) return
    const w = this.win(p, a.type)
    if (a.t < w[0] || a.t > w[1]) return
    if (this.time - this.lastContactT < 0.14) return
    // no player may touch the ball twice in a row (a block resets this)
    const r = this.rally
    if (this.state === 'live' && r.lastPlayer === p && r.touchTeam === p.team && r.touches > 0) return
    if (a.type === 'serve' && p !== this.server) return
    if (a.type !== 'serve' && this.state !== 'live') return
    const c = this.sweetSpot(p, a.type, _c)
    const assist = (p.human ? this.skillCpu.assist * 1.15 * (1 + this.stat(p, 'reach')) : 1) * (1 - Math.min(0.5, this.foeDebuff(p.team, 'short')))
    const [rh, rv] = RADII[a.type]
    const d = segEllipsoidDist(this.ballPrev, this.ballPos, c, rh * assist, rv * assist)
    if (d > 1) return
    a.done = true
    // where the ball actually was: the athlete's arms and body reach to this point
    a.hit = [this.ballPos.x, this.ballPos.y, this.ballPos.z]
    a.hitT = a.t
    const nv = this.foeDebuff(p.team, 'nerves') // Nerves: their timing wobbles
    const e = a.t - IDEAL[a.type] + (nv ? (Math.random() * 2 - 1) * nv : 0)
    const timing = clamp(1 - Math.abs(e) / (p.human ? 0.3 * (1 + this.stat(p, 'timing')) : 0.24), 0, 1)
    // a touch registers as the ball enters the reach zone, so d sits around 0.5 on almost every touch: for
    // people, timing decides the grade. PERFECT is about +-0.1 s of the ideal moment, GOOD about +-0.2 s.
    let q = p.human ? timing * 0.8 + (1 - d) * 0.2 : timing * 0.72 + (1 - d) * 0.28
    if (!p.human) q = Math.min(1, q + (this.skill(p).quality - 0.85) * 0.5 + 0.08)
    q -= this.foeDebuff(p.team, 'rattle')
    let grade = p.human ? (q > 0.62 ? 2 : q > 0.36 ? 1 : 0) : q > 0.8 ? 2 : q > 0.52 ? 1 : 0
    const inst = this.takeOnce(p, 'instinct')
    if (inst && grade < 2 && Math.random() < inst) { grade = 2; this.skillPing(p, null, 'INSTINCT') }
    if (grade === 0 && Math.random() < Math.min(0.9, this.stat(p, 'luck'))) { grade = 1; this.skillPing(p, null, 'LUCKY') }
    if (p.partner?.once?.pep && this.takeOnce(p.partner, 'pep')) { grade = 2; this.skillPing(p.partner, null, 'PEP TALK') }
    if (grade === 2 && this.foeDebuff(p.team, 'jinx')) grade = 1 // Jinx: no PERFECTs for this team
    if (typeof r.aftershock === 'number' && r.aftershock !== p.team) { grade = Math.max(0, grade - 1); r.aftershock = false } // Aftershock
    if (this.foe?.[p.team]?.fumble) { this.takeFoe(p.team, 'fumble'); grade = 0 } // Butterfingers
    this.contact(p, a.type, grade, e)
  }

  addFire(p, grade) {
    if (!p.human || this.demo) return
    const T = p.team
    const before = this.fireT[T]
    const gain = (grade === 2 ? 1 : grade === 1 ? 0.34 : 0) + this.stat(p, 'fuel')
    this.fireT[T] = Math.min(3, before + gain)
    if (this.fireT[T] >= 3 && before < 3) {
      audio.play('perfect', { vol: 0.9, rate: 0.8 })
      for (const h of this.humans) if (h.team === T) this.feedback('ON FIRE!', 'perfect', 'next spike is a', h)
    }
    this.sendFire(T)
  }

  /**
   * Hand magnet. A hit counts anywhere in a generous zone (bigger still with the easy-mode assist), which
   * left the ball flying off half a metre or more from the hitter's hands. Start the new flight from most
   * of the way to the hands instead (the shot is aimed from there); the athlete's reach covers the rest.
   */
  magnet(p, type, bp) {
    if (!this.ball) return
    const c = this.sweetSpot(p, type, _m)
    const k = type === 'spike' || type === 'serve' ? 0.45 : type === 'dive' ? 0.5 : 0.6
    const dx = (c.x - bp.x) * k, dy = (c.y - bp.y) * k, dz = (c.z - bp.z) * k
    const len = Math.hypot(dx, dy, dz)
    const s = len > 0.55 ? 0.55 / len : 1
    const nx = bp.x + dx * s
    bp.set(bp.x * p.dir < 0 ? Math.min(nx * p.dir, -0.12) * p.dir : nx, Math.max(BALL_R, bp.y + dy * s), bp.z + dz * s)
    this.ball.setTranslation({ x: bp.x, y: bp.y, z: bp.z }, true)
    this.ballPos.copy(bp)
    this.ballPrev.copy(bp)
    if (p.action) p.action.hit = [bp.x, bp.y, bp.z] // the athlete reaches for where it now is
  }

  contact(p, type, grade, timingErr) {
    const r = this.rally
    const prevKind = r.lastKind, prevPlayer = r.lastPlayer
    r.fire = false
    r.pierce = false
    r.aftershock = false
    r.float = false
    const T = p.team
    const d = p.dir
    const bp = this.ballPos.clone()
    const sk = this.skill(p)
    this.lastContactT = this.time
    this.magnet(p, type, bp)

    if (type === 'serve') {
      r.touchTeam = T
      r.touches = 3
      r.lastPlayer = p
      r.lastKind = 'serve'
      r.version++
      r.contacts++
      this.state = 'live'
      this.stateT = 0
      p.serveState = null
      this.ui({ hint: null })
      this.serveShot(p, grade, bp)
      this.afterHitFx(p, 'serve', grade, timingErr)
      this.addFire(p, grade)
      this.fireSkills(p, 'serve')
      return
    }

    if (r.touchTeam !== T) { r.touchTeam = T; r.touches = 0 }
    r.touches++
    r.contacts++
    if (r.contacts === 6) this.teamSkills(-1, 'longRally')
    if (r.contacts >= 8 && r.contacts % 4 === 0) {
      this.bubble(`RALLY x${r.contacts}!`, { x: 0, y: 4.6, z: 0 }, 'rally')
      if (!this.demo) audio.play('ooh', { vol: 0.35 })
    }
    if (r.touches > 3) {
      const ex = r.touches === 4 && this.humans.find((h) => h.team === T && h.once?.fourth) // Extra Touch
      if (ex) { this.takeOnce(ex, 'fourth'); this.skillPing(ex, null, 'EXTRA TOUCH') } else {
        this.endRally(1 - T, 'FOUR HITS')
        return
      }
    }
    r.lastPlayer = p
    r.version++
    r.eventT = this.time

    let kind
    if (type === 'spike') kind = 'spike'
    else if (r.touches >= 3) kind = 'over'
    else if (r.touches === 2) kind = 'set'
    else kind = type === 'dive' ? 'dig' : 'pass'
    r.lastKind = kind
    let err = [1.6, 0.6, 0.15][grade] * (p.human ? 1 - Math.min(0.9, this.stat(p, kind === 'set' ? 'setting' : kind === 'over' ? 'aim' : 'pass')) : 1.25 - sk.quality * 0.5)
    if (!p.human && p.partner?.human && (kind === 'pass' || kind === 'dig')) err *= 1 - Math.min(0.9, this.stat(p.partner, 'matePass')) // Backup
    if (prevKind === 'spike' && prevPlayer && prevPlayer.team !== T) err *= 1 + this.stat(prevPlayer, 'crush') // Crusher
    if (prevKind === 'serve' && r.touches === 1) err *= 1 + this.takeFoe(T, 'recv') // Trap Serve
    if (kind === 'set') err *= 1 + this.foeDebuff(T, 'setErr') // Scramble
    if (kind === 'set' && !p.human && p.partner?.human) err *= 1 - Math.min(0.9, this.stat(p.partner, 'mateSet'))
    if (kind === 'dig') this.fireSkills(p, 'dig')
    if (kind === 'set' && p.partner?.human) this.fireSkills(p.partner, 'partnerSet')
    if (kind === 'set') this.fireSkills(p, 'setTouch')
    if (prevKind === 'serve' && r.touches === 1 && (kind === 'pass' || kind === 'dig')) this.fireSkills(p, 'receive')

    if (kind === 'pass' || kind === 'dig') {
      const setter = p.partner
      let tx = -d * 1.6 + randn() * err * 0.7
      let tz = clamp(p.pos.z * 0.3, -2, 2) + randn() * err
      if (grade === 0 && Math.random() < 0.15) tx = d * rand(0.5, 3) // shanked over the net
      const apex = (kind === 'dig' ? 3.4 : 3.6) + randn() * 0.2 + this.stat(p, 'cushion') // Cushion
      const v = launchApex(bp, tx, HEIGHTS.set, tz, apex)
      this.setBall(null, v, { x: rand(-2, 2), y: rand(-1, 1), z: rand(-2, 2) })
      if (kind === 'dig') this.addStat(p, 'digs')
      void setter
    } else if (kind === 'set') {
      const spiker = p.partner
      let lane = clamp(spiker.pos.z, -3, 3)
      if (Math.abs(lane - p.pos.z) < 1.2) lane = clamp(p.pos.z + (p.pos.z > 0 ? -2.2 : 2.2), -3, 3)
      const tx = -d * 1.1 + randn() * err * 0.5
      const tz = lane + randn() * err * 0.6
      const v = launchApex(bp, tx, HEIGHTS.spike, tz, 5.6 + randn() * 0.15 - Math.min(1.8, this.stat(spiker, 'quickSet'))) // Quick Set
      this.setBall(null, v, { x: rand(-1, 1), y: 0, z: rand(-1, 1) })
    } else if (kind === 'over') {
      const tx = d * rand(3.5, 6.5), tz = rand(-3, 3)
      let apex = 4.6
      let v = launchApex(bp, tx, BALL_R, tz, apex)
      for (let k = 0; k < 6; k++) {
        const c = crossAtX(bp, v, 0)
        if (!c || c.y > NET.top + BALL_R + 0.3 + this.foeDebuff(T, 'tallNet')) break
        apex += 0.5
        v = launchApex(bp, tx, BALL_R, tz, apex)
      }
      this.setBall(null, v, { x: rand(-3, 3), y: 0, z: rand(-3, 3) })
    } else if (kind === 'spike') {
      this.spikeShot(p, grade, bp)
    }
    this.afterHitFx(p, kind === 'spike' && r.lastKind === 'tip' ? 'tip' : kind, grade, timingErr)
    if (!r.fire) this.addFire(p, grade)
    if (!p.human && p.partner?.human) this.fireBonus(p.partner, this.stat(p.partner, 'teamFire')) // Teamwork
  }

  aimFor(p) {
    // human aim from the stick; CPU picks the open spot farthest from the defenders
    const d = p.dir
    const inp = p.input || input
    if (p.human && !this.demo && inp.aim.valid && inp.mouseActive()) {
      // aim with the mouse: wherever the reticle sits on their court
      const tx = clamp(inp.aim.x, d > 0 ? 1.2 : -7.6, d > 0 ? 7.6 : -1.2)
      const tz = clamp(inp.aim.z, -3.7, 3.7)
      return { depth: Math.abs(tx) < 2.4 ? 'short' : Math.abs(tx) > 6 ? 'deep' : 'mid', tx, tz }
    }
    if (p.human && !this.demo) {
      const m = inp.move()
      const depth = m.y > 0.3 ? 'deep' : m.y < -0.3 ? 'short' : 'mid'
      const tz = m.x > 0.3 ? 3.1 * d : m.x < -0.3 ? -3.1 * d : -Math.sign(p.pos.z || 1) * 2.2
      return { depth, tz, tx: d * (depth === 'deep' ? 7.0 : depth === 'short' ? 2.0 : 5.0) }
    }
    const foes = this.teams[1 - p.team]
    let best = null, bestScore = -Infinity
    for (let i = 0; i < 14; i++) {
      const tx = d * rand(2.2, 7.4), tz = rand(-3.5, 3.5)
      let s = 0
      for (const f of foes) s += Math.min(Math.hypot(f.pos.x - tx, f.pos.z - tz), 4.5)
      s += randn() * 1.2
      if (s > bestScore) { bestScore = s; best = { tx, tz } }
    }
    const depth = Math.random() < 0.12 ? 'short' : 'mid'
    if (depth === 'short') best.tx = d * rand(1.4, 2.6)
    return { ...best, depth }
  }

  /** Homing: the spot in their court farthest from both defenders */
  gapAim(p) {
    const d = p.dir, foes = this.teams[1 - p.team]
    let best = null, bestS = -Infinity
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 8; j++) {
      const tx = d * (2.4 + i * 0.5), tz = -3.4 + j * 0.85
      let s = Infinity
      for (const f of foes) s = Math.min(s, Math.hypot(f.pos.x - tx, f.pos.z - tz))
      if (s > bestS) { bestS = s; best = { tx, tz } }
    }
    return { ...best, depth: 'mid' }
  }

  spikeShot(p, grade, bp) {
    const d = p.dir
    const sk = this.skill(p)
    if (p.human && !this.demo && this.fireT[p.team] >= 3 - Math.min(2, this.stat(p, 'kindling'))) { // Kindling: ready early
      // FIRE SPIKE: a laser into the open court
      const aim = this.aimFor(p)
      const v = launchTimed(bp, aim.depth === 'short' ? p.dir * 4.5 : aim.tx, BALL_R, aim.tz, 0.32)
      const c = crossAtX(bp, v, 0)
      const vv = c && c.y > NET.top + BALL_R + 0.05 ? v : launchTimed(bp, p.dir * 6.5, BALL_R, aim.tz, 0.42)
      this.setBall(null, vv, { x: 0, y: 0, z: 0 })
      this.fireT[p.team] = 0
      this.fireSkills(p, 'fireSpike')
      this.rally.fire = true
      this.rally.lastKind = 'spike'
      this.addStat(p, 'spikes')
      this.sendFire(p.team)
      this.feedback('FIRE SPIKE!', 'perfect', '', p)
      audio.play('fire', { vol: 1 })
      this.hitstop = 0.16
      this.shake = 1
      this.fx?.spawn('spike', bp, { scale: 0.022 })
      return
    }
    const mateCall = !p.human && p.partner?.human && p.partner.once?.mateSeek && this.takeOnce(p.partner, 'mateSeek') // Play Call
    if (mateCall) this.skillPing(p.partner, null, 'PLAY CALL')
    const seek = this.takeOnce(p, 'seek') || mateCall
    const aim = seek ? this.gapAim(p) : (!p.human || this.demo) && p.ai.aim && p.ai.aimV === this.rally.version ? p.ai.aim : this.aimFor(p)
    p.ai.aim = null
    if (seek) this.skillPing(p, null, 'HOMING')
    const err = seek ? 0.1 : [1.3, 0.45, 0.12][grade] * (p.human ? 1 - Math.min(0.9, this.stat(p, 'aim')) : 1.3 - sk.quality * 0.5)
    let tx = aim.tx + randn() * err, tz = aim.tz + randn() * err
    const tall = this.foeDebuff(p.team, 'tallNet')
    if (aim.depth === 'short') {
      // tip / roll shot over the block (Feint: lower, quicker and deeper)
      const tipS = Math.min(1, this.stat(p, 'tip'))
      tx += d * tipS * 1.5
      const v = launchApex(bp, tx, BALL_R, tz, Math.max(bp.y + 0.5 - tipS * 0.5, NET.top + 1.0 - tipS * 0.55 + tall))
      this.setBall(null, v, { x: 0, y: 0, z: 0 })
      this.rally.lastKind = 'tip'
      this.fireSkills(p, 'tip')
      return
    }
    const pow = p.human && !this.demo ? p.power || 0 : 0
    p.power = 0
    if (this.takeOnce(p, 'pierce')) { this.rally.pierce = p.team; this.skillPing(p, null, 'DRILL') }
    if (this.takeOnce(p, 'aftershock')) { this.rally.aftershock = p.team; this.skillPing(p, null, 'AFTERSHOCK') }
    // Deep Drive and Cut Shot move the target toward the back line and the sidelines
    tx += d * this.stat(p, 'deep')
    tx = d > 0 ? Math.min(tx, 7.7) : Math.max(tx, -7.7)
    const cut = this.stat(p, 'cut')
    if (cut) tz = clamp(tz + Math.sign(tz || p.pos.z || 1) * cut, -3.85, 3.85)
    let base = p.human && !this.demo ? [14, 17.5, 21.5][grade] * (1 + pow * 0.38) * (1 + this.stat(p, 'spike') + this.takeOnce(p, 'spike')) : sk.spike * [0.78, 0.92, 1.05][grade]
    base *= 1 - this.foeDebuff(p.team, 'weak')
    if (!p.human) base *= 1 + this.stat(p.partner, 'mateSpike') // Rally Cry
    base *= 1 + Math.min(0.6, this.stat(p, 'crescendo') * this.rally.contacts) // Crescendo
    const gw = this.takeOnce(p, 'gamble')
    if (gw) { const won = Math.random() < gw; base *= won ? 1.6 : 0.6; this.skillPing(p, null, won ? 'GAMBLE WON' : 'GAMBLE LOST') }
    if (pow > 0.95) this.fireSkills(p, 'maxPower')
    this.rally.maxPower = pow > 0.95
    if (pow > 0.95) { this.feedback('MAX POWER!', 'perfect', '', p); this.shake = Math.max(this.shake, 0.8); this.hitstop = Math.max(this.hitstop || 0, 0.12) }
    let speed = base
    let v
    for (let k = 0; k < 14; k++) {
      const dist = Math.hypot(tx - bp.x, tz - bp.z)
      v = launchTimed(bp, tx, BALL_R, tz, dist / speed)
      const c = crossAtX(bp, v, 0)
      const clears = c && c.y > NET.top + BALL_R + 0.06 + tall && Math.abs(c.z) < NET.antennaZ - 0.1
      if (clears) break
      if (grade === 0 && Math.random() < 0.4) break // a mistimed swing can find the net
      speed *= 0.93
      tx += d * 0.25
    }
    const h = Math.hypot(v.x, v.z) || 1
    this.setBall(null, v, { x: (v.z / h) * 22, y: 0, z: (-v.x / h) * 22 })
    this.rally.lastKind = 'spike'
    this.addStat(p, 'spikes')
  }

  serveShot(p, grade, bp) {
    const d = p.dir
    let tx, tz
    const inp = p.input || input
    if (p.human && !this.demo && inp.aim.valid && inp.mouseActive()) {
      tx = clamp(inp.aim.x, d > 0 ? 2.5 : -7.6, d > 0 ? 7.6 : -2.5)
      tz = clamp(inp.aim.z, -3.7, 3.7)
    } else if (p.human && !this.demo) {
      const m = inp.move()
      tx = d * (m.y > 0.3 ? 7.2 : m.y < -0.3 ? 3.0 : 5.4)
      tz = (m.x > 0.3 ? 3.0 : m.x < -0.3 ? -3.0 : rand(-1, 1)) * d
    } else {
      const a = this.aimFor(p)
      tx = d * rand(4, 7.3)
      tz = a.tz
    }
    const pow = p.human && !this.demo ? Math.max(p.power || 0, this.takeOnce(p, 'powerServe') ? 1 : 0) : 0
    p.power = 0
    if (this.takeOnce(p, 'seekServe')) { // Seeker Serve
      const gp = this.gapAim(p)
      tx = d * Math.max(2.8, Math.abs(gp.tx)); tz = gp.tz
      this.skillPing(p, null, 'SEEKER SERVE')
    }
    if (this.takeOnce(p, 'floatServe')) { this.rally.float = p.team; this.skillPing(p, null, 'FLOAT SERVE') }
    const pin = this.takeOnce(p, 'pinServe')
    if (pin) { grade = 2; this.skillPing(p, null, 'PINPOINT') }
    const err = pin ? 0 : [1.2, 0.5, 0.15][grade] * (1 + pow * 0.25) * (1 - Math.min(0.9, this.stat(p, 'aim')))
    const fog = 1 + this.takeFoe(p.team, 'serveFog') // Fog
    tx += randn() * err * fog
    tz += randn() * err * fog
    let T = ([1.55, 1.3, 1.1][grade] * (1 - pow * 0.3)) / (1 + this.takeOnce(p, 'serve'))
    if (pow > 0.95) this.feedback('POWER SERVE!', 'perfect', '', p)
    if (!p.human) T *= 1.15 - this.skill(p).quality * 0.15
    T *= 1 + Math.min(0.5, this.takeFoe(p.team, 'headwind')) // Headwind: a slower serve
    const flub = grade === 0 && Math.random() < 0.25
    let v = launchTimed(bp, tx, BALL_R, tz, T)
    if (!flub) {
      for (let k = 0; k < 14; k++) {
        const c = crossAtX(bp, v, 0)
        if (c && c.y > NET.top + BALL_R + 0.12 + this.foeDebuff(p.team, 'tallNet')) break
        T += 0.08
        v = launchTimed(bp, tx, BALL_R, tz, T)
      }
    }
    this.setBall(null, v, { x: 0, y: 0, z: 0 })
  }

  afterHitFx(p, kind, grade, timingErr) {
    const bp = this.ballPos
    const pan = bp.z / 8
    const flip = p.dir < 0
    // hit-stop on every touch: the world holds for a few frames while the arm finishes into the ball,
    // so the ball leaves the hand instead of being knocked away by nothing
    this.hitstop = Math.max(this.hitstop || 0, HIT_STOP[kind] || 0.05)
    this.replay.onEvent('hit', kind, { pid: p.id, team: p.team, grade, max: kind === 'spike' && !!this.rally.maxPower, fire: kind === 'spike' && !!this.rally.fire, dive: p.action?.type === 'dive' })
    if (!this.demo) chat.onContact(p, kind, grade)
    if (p.human && p.mm) {
      if (kind === 'spike' || kind === 'tip') p.mm.spiked = true
      if (kind === 'dig' && p.action?.type === 'dive') p.mm.dive = true
      if (grade === 2 && (p.streak || 0) >= 2) p.mm.cook = true // streak counts this touch just below
      if (grade === 0 && kind !== 'serve') p.mm.bad = true
    }
    if (kind === 'spike' || (kind === 'serve' && grade === 2)) {
      audio.play('spike', { vol: kind === 'spike' ? 1 : 0.8, pan })
      if (kind === 'spike') this.fx?.spawn('wham', bp, { scale: grade === 2 ? 0.02 : 0.016 })
      else this.fx?.spawn('spike', bp, { scale: 0.011, flip })
      this.shake = Math.max(this.shake, grade === 2 ? 0.5 : 0.3)
      if (grade >= 1 && kind === 'spike') this.hitstop = Math.max(this.hitstop || 0, grade === 2 ? 0.09 : 0.05)
    } else if (kind === 'serve') {
      audio.play('serve', { pan })
      this.fx?.spawn('hit', bp, { scale: 0.009, flip })
    } else if (kind === 'set') {
      audio.play('set', { pan })
      this.fx?.spawn('hit', bp, { scale: 0.006, flip })
    } else if (kind === 'tip') {
      audio.play('tip', { pan })
    } else {
      audio.play('bump', { pan })
      this.fx?.spawn('hit', bp, { scale: 0.008, flip })
    }
    if (grade === 2) {
      this.addStat(p, 'perfects')
      this.fx?.spawn('perfect', bp, { scale: 0.012 })
      if (p.human && !this.demo) {
        // consecutive perfects climb in pitch - chase the streak
        p.streak = (p.streak || 0) + 1 // each player's own streak (two people online don't share one)
        audio.play('perfect', { vol: 0.55, rate: 1 + Math.min(p.streak - 1, 8) * 0.07 })
        this.fireSkills(p, 'perfect')
        if (p.streak % 3 === 0) this.fireSkills(p, 'streak')
      }
    } else if (p.human) {
      if (grade === 0) this.fireSkills(p, 'miss')
      if (grade === 0 && this.takeOnce(p, 'shield')) this.skillPing(p, null, 'STREAK SAVED')
      else p.streak = 0
    }
    if (!this.demo) {
      if (kind === 'spike' || (kind === 'serve' && grade === 2)) {
        this.kick = Math.max(this.kick, grade === 2 ? 1 : 0.6)
        this.shock(bp, grade === 2 ? 1.6 : 1.1, p.team === 0 ? '#ffd23f' : '#ffffff')
      } else this.kick = Math.max(this.kick, 0.15)
      if (p.human && grade === 2) {
        this.flash(p)
        if (kind === 'spike') this.slowmo = Math.max(this.slowmo, 0.22)
      }
    }
    if (p.human && !this.demo) {
      let text = GRADE[grade]
      if (grade === 0) text = timingErr > 0 ? 'EARLY' : 'LATE'
      if (grade === 2) text = p.streak > 1 ? `PERFECT x${p.streak}` : 'PERFECT!'
      const label = { spike: 'SPIKE', serve: 'SERVE', set: 'SET', pass: 'PASS', dig: 'DIG', over: 'FREE BALL', tip: 'TIP' }[kind] || ''
      this.feedback(text, grade === 2 ? 'perfect' : grade === 1 ? 'good' : 'bad', label, p)
    }
    this.ui({ touches: kind === 'serve' ? 0 : this.rally.touches, touchTeam: this.rally.touchTeam })
    if (kind !== 'serve') this.bubble('x' + this.rally.touches, { x: p.pos.x, y: p.y + 2.35, z: p.pos.z }, 'team' + p.team + (this.rally.touches === 3 ? ' last' : ''))
  }

  // ------------------------------------------------------------------ physics events (from the Ball's colliders)
  onBallHit(type, data) {
    if (this.state === 'replay') return
    if (type === 'hands') {
      const p = this.players[data.id]
      if (!p || this.state !== 'live' || this.time - this.lastBlockT < 0.25) return
      if (this.rally.touchTeam === p.team && this.rally.lastKind !== 'block') return
      this.lastBlockT = this.time
      this.lastContactT = this.time
      this.rally.touchTeam = p.team
      this.rally.touches = 0 // a block doesn't count as one of the three touches
      const spiker = this.rally.lastPlayer
      if (spiker && spiker.team !== p.team && this.rally.lastKind === 'spike') this.fireSkills(spiker, 'blocked')
      this.rally.lastPlayer = p
      this.rally.lastKind = 'block'
      this.rally.version++
      this.rally.eventT = this.time
      this.addStat(p, 'blocks')
      this.fireSkills(p, 'block')
      this.replay.onEvent('hit', 'block', { pid: p.id, team: p.team, grade: 2 })
      this.ui({ touches: 0, touchTeam: p.team })
      audio.play('block', { pan: this.ballPos.z / 8 })
      this.fx?.spawn('blockpow', this.ballPos, { scale: 0.018 })
      this.shake = 0.45
      this.hitstop = 0.07
      if (!this.demo) for (const h of this.humans) this.feedback(h.team === p.team ? 'BLOCK!' : 'BLOCKED', h.team === p.team ? 'perfect' : 'bad', '', h)
      const st = this.stat(p, 'stuff') // Stuff Block: slam it straight down on their side
      if (st && this.ball) {
        const v = this.ball.linvel()
        this.setBall(null, { x: p.dir * Math.max(Math.abs(v.x), 2.5), y: -st, z: v.z * 0.5 })
        this.skillPing(p, null, 'STUFF BLOCK')
      }
      return
    }
    if (type === 'net') {
      audio.play('net', { vol: 0.9, pan: this.ballPos.z / 8, throttle: 0.25 })
      return
    }
    if (type === 'pole') {
      audio.play('block', { vol: 0.4, throttle: 0.25 })
      if (this.state === 'live') this.endRally(this.rally.touchTeam >= 0 ? 1 - this.rally.touchTeam : 1 - this.servingTeam, 'OUT!')
      return
    }
    if (type === 'ground') {
      if (this.state === 'live') this.ballLanded(this.ballPos)
      else audio.play('sand', { vol: 0.3, throttle: 0.2 })
    }
  }

  checkFloorFallback() {
    if (this.ballPos.y < BALL_R + 0.02 && this.ballVel.y <= 0.5) this.ballLanded(this.ballPos)
    if (this.ballPos.y < -2 || Math.abs(this.ballPos.x) > 40 || Math.abs(this.ballPos.z) > 40) this.ballLanded(this.ballPos)
  }

  checkNetPlane() {
    const a = this.ballPrev.x, b = this.ballPos.x
    if (a === 0 || Math.sign(a) === Math.sign(b) || b === 0) return
    this.rally.crossings++
    // Bullet Time: the ball is coming to a primed player's side
    if (!this.demo && this.state === 'live') {
      for (const h of this.humans) {
        if (b * h.dir < 0 && h.once?.bullet) { this.slowmo = Math.max(this.slowmo, this.takeOnce(h, 'bullet') + 0.35); this.skillPing(h, null, 'BULLET TIME') }
        // Blink: jump toward where the ball is coming down
        if (b * h.dir < 0 && h.once?.blink && this.takeOnce(h, 'blink')) {
          const L = this.traj.landing()
          if (L && L.x * h.dir < 0) {
            const dx = L.x - h.pos.x, dz = L.z - h.pos.z, len = Math.hypot(dx, dz) || 1
            const mv = Math.max(0, Math.min(3, len - 0.4))
            this.fx?.spawn('sand', { x: h.pos.x, y: 0.02, z: h.pos.z }, { scale: 0.014 })
            h.pos.x += (dx / len) * mv; h.pos.z += (dz / len) * mv
            if (h.dir > 0) h.pos.x = clamp(h.pos.x, -12.5, -PLAYER.sideLimit)
            else h.pos.x = clamp(h.pos.x, PLAYER.sideLimit, 12.5)
            this.fx?.spawn('sand', { x: h.pos.x, y: 0.02, z: h.pos.z }, { scale: 0.014 })
            this.skillPing(h, null, 'BLINK')
          }
        }
        // Freeze: the ball goes over to them and they're stuck where they stand
        if (b * h.dir > 0 && h.once?.freeze) {
          const src = h.onceSrc?.freeze
          const t = this.takeOnce(h, 'freeze')
          this.foe[1 - h.team].freeze = { v: 1, until: this.time + t, next: false, src }
          this.skillPing(h, null, 'FREEZE')
          this.pushSkillState(h)
        }
      }
    }
    const toucher = this.rally.touchTeam
    if (toucher < 0) return
    const z = this.ballPos.z
    if (Math.abs(z) > NET.antennaZ + BALL_R) this.endRally(1 - toucher, 'OUTSIDE ANTENNA')
    else if (this.ballPos.y < NET.bottom) this.endRally(1 - toucher, 'UNDER THE NET')
  }

  ballLanded(pos) {
    if (this.state !== 'live') return
    let inside = Math.abs(pos.x) <= COURT.hl + BALL_R && Math.abs(pos.z) <= COURT.hw + BALL_R
    const side = pos.x < 0 ? 0 : 1
    if (!this.demo) {
      const edge = Math.min(COURT.hl + BALL_R - Math.abs(pos.x), COURT.hw + BALL_R - Math.abs(pos.z)) // < 0: out by that much
      const lj = this.humans.find((h) => h.team === side && this.stat(h, 'lineOut'))
      if (inside && lj && edge < Math.min(0.6, this.stat(lj, 'lineOut'))) { inside = false; this.skillPing(lj, null, 'LINE JUDGE') }
      const lp0 = this.rally.lastPlayer
      if (!inside && !lj && lp0?.human && lp0.team !== side && -edge <= Math.min(0.6, this.stat(lp0, 'lineIn'))) { inside = true; this.skillPing(lp0, null, 'PAINTED') }
    }
    if (inside && !this.demo && this.lifeline(side, pos)) return
    const lp = this.rally.lastPlayer
    const kind = this.rally.lastKind
    audio.play('ballsand', { pan: pos.z / 8 })
    this.fx?.spawn('sand', { x: pos.x, y: 0.02, z: pos.z }, { scale: 0.02 })
    this.bubble(inside ? 'IN' : 'OUT', { x: pos.x, y: 0.9, z: pos.z }, inside ? 'in' : 'out')
    let winner, reason
    if (inside) {
      winner = 1 - side
      if (lp && lp.team === winner) {
        reason = { serve: 'ACE!', spike: 'KILL!', block: 'STUFF BLOCK!', tip: 'TIP KILL!', over: 'POINT!' }[kind] || 'POINT!'
        if (kind === 'serve') this.addStat(lp, 'aces')
        if (kind === 'spike' || kind === 'tip') this.addStat(lp, 'kills')
      } else reason = 'DROPPED!'
    } else {
      const t = this.rally.touchTeam
      winner = t >= 0 ? 1 - t : 1 - this.servingTeam
      reason = kind === 'block' ? 'OFF THE BLOCK' : 'OUT!'
    }
    this.endRally(winner, reason, pos)
  }

  /** Lifeline: a ball about to land in on a primed player's side pops back up toward their setter */
  lifeline(side, pos) {
    const h = this.humans.find((q) => q.team === side && q.once?.save)
    if (!h || !this.takeOnce(h, 'save')) return false
    const d = h.dir
    const from = { x: pos.x, y: BALL_R + 0.15, z: pos.z }
    this.ballPos.set(from.x, from.y, from.z)
    this.ballPrev.copy(this.ballPos)
    const v = launchApex(this.ballPos, -d * 2.2, HEIGHTS.set, clamp(pos.z * 0.4, -2, 2), 3.8)
    this.setBall(from, v, { x: rand(-2, 2), y: 0, z: rand(-2, 2) })
    const r = this.rally
    r.touchTeam = side; r.touches = 1; r.lastPlayer = null; r.lastKind = 'pass'; r.version++; r.eventT = this.time
    this.lastContactT = this.time
    this.ui({ touches: 1, touchTeam: side })
    audio.play('bump', { pan: pos.z / 8 })
    this.fx?.spawn('sand', { x: pos.x, y: 0.02, z: pos.z }, { scale: 0.02 })
    this.bubble('SAVED!', { x: pos.x, y: 1.2, z: pos.z }, 'rally')
    this.skillPing(h, null, 'LIFELINE')
    return true
  }

  endRally(winner, reason, pos) {
    if (this.state !== 'live') return
    this.state = 'dead'
    this.stateT = 0
    this.rallyWinner = winner
    this.score[winner]++
    if (/OUT|NET|HITS|DROPPED|ANTENNA/.test(reason)) {
      const lp = this.rally.lastPlayer
      if (lp && lp.team === 1 - winner) this.addStat(lp, 'errors')
      else this.stats[1 - winner].errors++
    }
    this.longestRally = Math.max(this.longestRally, this.rally.contacts)
    if (!this.demo) {
      this.endRallyBuffs()
      const lp = this.rally.lastPlayer
      const error = /OUT|NET|HITS|ANTENNA/.test(reason) && lp && lp.team !== winner
      for (const h of this.humans) {
        if (h.team === winner) {
          this.fireSkills(h, 'pointWon')
          if (error) this.fireSkills(h, 'oppError')
          if (lp === h && /KILL/.test(reason)) this.fireSkills(h, 'kill')
          if (lp === h && /ACE/.test(reason)) this.fireSkills(h, 'ace')
        } else this.fireSkills(h, 'pointLost')
      }
    }
    this.run[winner]++
    this.run[1 - winner] = 0
    this.lastReason = reason
    this.wipeSent = false
    this.lastWasFire = !!this.rally.fire
    this.lastWasMax = !!this.rally.maxPower && /KILL/.test(reason)
    this.lastContacts = this.rally.contacts
    audio.play('whistle', { vol: 0.75 })
    const big = /KILL|ACE|BLOCK/.test(reason)
    if (this.demo || winner === 0) audio.play(big ? 'cheer_big' : 'cheer', { vol: winner === 0 ? 0.9 : 0.5 })
    else { audio.play('aww', { vol: 0.8 }); audio.play('cheer', { vol: 0.35 }) }
    this.hype = 1
    const c = pos || this.ballPos
    if (winner === 0 && !this.demo) this.fx?.spawn('confetti', { x: -4, y: 0.1, z: c.z * 0.5 }, { scale: 0.035 })
    if (!this.demo && big) {
      this.shock({ x: c.x, y: 0.05, z: c.z }, 2.6, winner === 0 ? '#ffd23f' : '#ff5a4e', true)
      this.kick = Math.max(this.kick, 0.8)
      if (this.humans.some((h) => h.team === winner)) { this.slowmo = Math.max(this.slowmo, 0.75); for (const h of this.humans) if (h.team === winner) this.flash(h) }
    }
    for (const p of this.players) {
      p.mood = p.team === winner ? 'celebrate' : 'sad'
      p.moodT = 2.2
      p.action = null
    }
    if (winner !== this.servingTeam) {
      this.servingTeam = winner
      this.pickServer()
    }
    const [a, b] = this.score
    const target = this.pointsToWin
    if ((a >= target || b >= target) && Math.abs(a - b) >= 2) {
      this.over = true
      this.winner = a > b ? 0 : 1
      this.mvp = this.pickMvp()
      if (this.demo) {
        // attract mode never ends: start over quietly
        this.score = [0, 0]
        this.over = false
      } else {
        audio.play(this.winner === 0 ? 'win' : 'aww', { vol: 0.9 })
        if (this.winner === 0) {
          this.fx?.spawn('confetti', { x: -5, y: 0.1, z: -2 }, { scale: 0.05 })
          this.fx?.spawn('confetti', { x: -3, y: 0.1, z: 2.5 }, { scale: 0.05 })
        }
      }
    }
    if (!this.demo) {
      this.ui({
        banner: { text: reason, team: winner, id: Math.random() },
        hint: null,
      })
      this.memes(winner, reason, c)
      chat.onPoint(winner, reason, this.rally.lastPlayer)
    }
    this.pushUi()
  }

  // ------------------------------------------------------------------ hands (block colliders)
  syncHands() {
    for (const p of this.players) {
      const rb = this.hands[p.id]
      if (!rb) continue
      const up = p.airborne && p.jumpKind === 'block' && p.y > 0.12
      if (up) {
        const x = p.dir > 0 ? Math.min(p.pos.x + 0.3, -0.12) : Math.max(p.pos.x - 0.3, 0.12)
        const sl = this.stat(p, 'slide') // Shadow Block: the hands slide toward the ball
        const hz = sl ? p.pos.z + clamp(this.ballPos.z - p.pos.z, -sl, sl) : p.pos.z
        const pierced = typeof this.rally.pierce === 'number' && this.rally.pierce !== p.team // Drill
        if (this.foeDebuff(p.team, 'ghost') || pierced) rb.setNextKinematicTranslation({ x: p.pos.x, y: -20 - p.id, z: p.pos.z }) // Ghost Ball: no blocking
        else rb.setNextKinematicTranslation({ x, y: p.y + PLAYER.reach - 0.05 + this.stat(p, 'block') + this.stat(p.partner, 'mateBlock'), z: hz })
      } else rb.setNextKinematicTranslation({ x: p.pos.x, y: -20 - p.id, z: p.pos.z })
    }
  }

  // ------------------------------------------------------------------ markers & UI
  updateMarkers() {
    const L = this.landing
    this.landingMk = L && this.ballVel.lengthSq() > 0.5 ? { x: L.x, z: L.z, t: L.t, team: L.x < 0 ? 0 : 1 } : null
    this.markers.landing = this.landingMk
    if (!this.human) { this.markers.spike = null; this.markers.cue = null }
    for (const h of this.humans) this.markersFor(h, h.mk || this.markers)
  }

  /** spike target, timing cue and job hint for one human player */
  markersFor(h, M) {
    M.landing = this.foeDebuff(h.team, 'blind') ? null : this.landingMk // Blindfold hides it
    if (typeof this.rally.float === 'number' && this.rally.float !== h.team && this.rally.lastKind === 'serve') M.landing = null // Float Serve
    if (this.stat(h, 'foresight') && !(M.landing && M.landing.team === h.team)) { // Foresight: where they're aiming
      const hitter = this.teams[1 - h.team].find((f) => f.ai.aim && f.ai.aimV === this.rally.version)
      if (hitter) M.landing = { x: hitter.ai.aim.tx, z: hitter.ai.aim.tz, t: 1, team: h.team }
    }
    M.spike = null
    const ph = this.phase[h.team]
    if (ph === 'attack' && h.role === 'spiker') {
      const sp = this.traj.descend(HEIGHTS.spike)
      if (sp && sp.x * h.dir < 0) {
        M.spike = { x: sp.x - 0.3 * h.dir, z: sp.z, t: sp.t }
        M.spikeReady = sp.t < 0.42 && sp.t > 0.12
      }
    }
    // timing cue: a ring that closes on the player at the perfect moment to press
    M.cue = null
    if (!this.demo && this.state === 'live' && !(h.action && !h.action.done)) {
      let rem = null
      if ((ph === 'receive' && h.role === 'receiver') || (ph === 'set' && h.role === 'setter')) {
        const kind = ph === 'set' && this.traj.apex() > HEIGHTS.set + 0.35 ? 'set' : 'bump'
        const ip = this.traj.descend(HEIGHTS[kind])
        if (ip && ip.x * h.dir < 0) rem = ip.t - IDEAL[kind]
      } else if (ph === 'attack' && h.role === 'spiker' && h.airborne && h.jumpKind === 'attack') {
        const c = this.sweetSpot(h, 'spike', _c)
        const g = PLAYER.g * (h.vy < 0 ? 1 - Math.min(0.6, this.stat(h, 'hang')) : 1) // Feather falls slower
        const te = this.traj.enter(c.x, c.z, RADII.spike[0], RADII.spike[1], { y0: h.y, vy: h.vy, g, off: PLAYER.reach }, 0.8)
        if (te >= 0) rem = te - IDEAL.spike
      }
      if (rem !== null && rem > -0.12 && rem < 1.3) M.cue = { x: h.pos.x, z: h.pos.z, rem }
    }
    // tell the player what their job is on this touch
    if (!this.demo && this.state === 'live') {
      const want = ph === 'receive' && h.role === 'receiver' ? 'pass'
        : ph === 'set' && h.role === 'setter' ? 'set'
        : ph === 'attack' && h.role === 'spiker' ? 'spike'
        : ph === 'defend' && h.role === 'blocker' && this.phase[1 - h.team] === 'attack' ? 'block' : null
      if (want !== h.lastHint) { h.lastHint = want; this.toHuman(h, { hint: want }) }
    } else if (h.lastHint) { h.lastHint = null }
  }

  // ------------------------------------------------------------------ meme mode
  /** what this rally meant for each human, as a meme key (null: nothing worth a meme) */
  memeKey(h, winner, reason, at) {
    const lp = this.rally.lastPlayer
    const mm = h.mm || {}
    const near = at && Math.hypot(at.x - h.pos.x, at.z - h.pos.z) < 2.6
    if (this.over) return h.team === this.winner ? 'win' : 'lose'
    if (winner === h.team) {
      if (lp === h && /ACE/.test(reason)) return 'myAce'
      if (lp === h && /KILL/.test(reason)) return this.lastWasMax || this.lastWasFire ? 'myKillMax' : 'myKill'
      if (lp === h && /STUFF/.test(reason)) return 'myBlock'
      if (mm.dive) return 'diveSave'
      if (mm.cook) return 'cooking'
      if (this.rally.contacts >= 12) return 'longRally'
      if (lp && lp.team !== h.team && /OUT|NET|HITS|ANTENNA/.test(reason)) return 'oppError'
      return 'wonPoint'
    }
    if (mm.whiff) return 'whiff'
    if (lp === h) {
      if (/HITS/.test(reason)) return 'fourHits'
      if (/NET|ANTENNA/.test(reason)) return 'net'
      if (/OUT/.test(reason)) return 'out'
    }
    if (/STUFF/.test(reason) && mm.spiked) return 'blocked'
    if (/ACE/.test(reason) && (near || this.phase[h.team] === 'receive')) return 'gotAced'
    if (/KILL/.test(reason) && near) return 'spikedOn'
    if (/DROPPED/.test(reason) && near) return 'dropped'
    if (lp && lp === h.partner && /OUT|NET|HITS|ANTENNA/.test(reason)) return 'partnerError'
    if (this.run[1 - h.team] >= 4) return 'downBad'
    if (this.rally.contacts >= 12) return 'longRally'
    if (mm.bad) return 'scrappy'
    return 'lostPoint'
  }

  memes(winner, reason, at) {
    const lp = this.rally.lastPlayer
    for (const h of this.humans) {
      const key = this.memeKey(h, winner, reason, at)
      h.mm = {}
      if (!key) continue
      const big = key === 'win' || key === 'lose'
      // not every time, and never back to back: a meme is funnier when you don't see it coming
      if (!big && (this.time - h.memeT < 3.5 || Math.random() > MEMES[key].chance)) continue
      h.memeT = this.time
      const opp = lp && lp.team !== h.team ? lp : this.teams[1 - h.team][Math.floor(Math.random() * 2)]
      const m = pickMeme(key, { NAME: h.name, OPP: opp?.name, PAL: h.partner?.name })
      if (m) this.toHuman(h, { memeReq: { ...m, id: Math.random(), pid: h.id, big } })
    }
  }

  get humans() { return this.players.filter((p) => p.human) }

  /** UI that belongs to one player (their hit grades, hints, fire meter): local store or over the network */
  toHuman(p, patch) {
    if (this.demo || !p) return
    if (p.remote) this.onRemoteUi?.(patch)
    else useGame.setState(patch)
  }

  feedback(text, kind, label = '', p = this.human) {
    if (this.demo) return
    this.toHuman(p, { feedback: { text, kind, label, id: Math.random() } })
  }

  sendFire(T) {
    for (const h of this.humans) if (h.team === T) this.toHuman(h, { fire: this.fireT[T] })
  }

  addStat(p, k) {
    if (!p) return
    this.stats[p.team][k]++
    if (p.stats) p.stats[k]++
  }

  /** Most valuable player: points won directly count most, then defence and clean touches. */
  pickMvp() {
    const score = (st) => st.kills * 3 + st.aces * 3 + st.blocks * 3 + st.digs * 1.2 + st.perfects + st.spikes * 0.4 - st.errors * 2
    let best = null, bs = -Infinity
    for (const p of this.players) {
      const v = score(p.stats) + (p.team === this.winner ? 2 : 0)
      if (v > bs) { bs = v; best = p }
    }
    if (!best) return null
    return { id: best.id, name: best.name, team: best.team, human: best.human, look: { ...best.look }, stats: { ...best.stats } }
  }

  /** expanding ring on the court / in the air - kills, spikes */
  shock(pos, size, color, ground = false) {
    if (this.demo) return
    this.shocks.push({ x: pos.x, y: ground ? 0.06 : pos.y, z: pos.z, size, color, ground, t0: this.time })
    if (this.shocks.length > 6) this.shocks.shift()
  }

  flash(p = this.human) {
    if (this.demo) return
    this.toHuman(p, { flash: Math.random() })
  }

  // floating world-space speech bubbles (touch count, IN/OUT, rally length)
  bubble(text, pos, kind) {
    if (this.demo) return
    const b = { id: Math.random(), text, kind, x: pos.x, y: pos.y, z: pos.z }
    useGame.setState((s) => ({ bubbles: [...s.bubbles.slice(-5), b] }))
  }

  // stripe wipe with the score, hides camera cuts between points and replays
  wipe() {
    if (this.demo) return
    this.ui({ wipe: { id: Math.random(), score: [...this.score], team: this.rallyWinner ?? 0 } })
  }

  ui(patch) {
    if (this.demo) return
    useGame.setState(patch)
  }

  pushUi() {
    if (this.demo) return
    useGame.setState({
      score: [...this.score],
      serving: this.servingTeam,
      touches: this.rally.touches,
      touchTeam: this.rally.touchTeam,
      pointsToWin: this.pointsToWin,
      fire: this.human ? this.fireT[this.human.team] : 0,
      ...(this.over ? { winner: this.winner, stats: this.stats, longestRally: this.longestRally, mvp: this.mvp } : {}),
    })
  }

  get teamsInfo() { return TEAMS }
}

export const game = new Match()
chat.game = game
