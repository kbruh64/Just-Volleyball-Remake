import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { PLAYER, IDEAL } from '../game/constants'
import { toonify } from './toon'
import { game } from '../game/match'

// ---------------------------------------------------------------- facial animation
const _look = new THREE.Vector3()
const EYE_LOCAL = new THREE.Vector3(0, 0.13, 0.15) // eyes, in the head joint's space (model faces +Z)
const MOUTHS = { neutral: ['AnimeMouth'], smile: ['MouthSmile'], frown: ['MouthFrown'], open: ['MouthOpen'], grin: ['MouthGrin'], grit: ['MouthGrit'] }

function setupFace(m, look) {
  if (look.face === 'goofy') return null
  const P = EYE_SETS[look.eyeStyle] || 'Anime'
  const part = (n) => {
    const o = m.getObjectByName(n)
    if (!o || !o.geometry) return null
    o.geometry.computeBoundingBox()
    const bb = o.geometry.boundingBox
    return { o, pos: o.position.clone(), sc: o.scale.clone(), cy: (bb.min.y + bb.max.y) / 2 }
  }
  const f = {
    whites: part(P + 'EyeWhites'), iris: part(P + 'Iris'), pupil: part(P + 'Pupil'), shine: part(P + 'Shine'),
    lash: part(P + 'Lash'), lid: part(P + 'Lid'), brows: part(P + 'Brows'), blush: part('AnimeBlush'), sweat: part('AnimeSweat'),
    mouths: {}, mouth: null, open: 1, brow: 0, blink: 0, nextBlink: 1 + Math.random() * 3, lx: 0, ly: 0, pop: 0,
  }
  // mouths scale about their own centre (the mesh origin sits at the head joint)
  for (const k in MOUTHS) {
    f.mouths[k] = MOUTHS[k].map((n) => {
      const o = m.getObjectByName(n)
      if (!o || !o.geometry) return null
      o.geometry.computeBoundingBox()
      const c = new THREE.Vector3()
      o.geometry.boundingBox.getCenter(c)
      return { o, pos: o.position.clone(), sc: o.scale.x, c }
    }).filter(Boolean)
  }
  for (const k in f.mouths) for (const q of f.mouths[k]) q.o.visible = false
  if (f.blush) f.blush.o.visible = false
  if (f.sweat) f.sweat.o.visible = false
  return f
}

/** what the face should be doing right now, from the player's state */
function faceTarget(p, out) {
  const a = p.action
  const acting = a && a.t < (a.dur || 0.6)
  let mouth = 'neutral', open = 1, brow = 0, blush = false, sweat = false
  if (p.mood === 'celebrate') { mouth = 'grin'; open = 0.75; brow = 0.8 }
  else if (p.mood === 'sad') { mouth = 'frown'; open = 0.62; brow = 0.7; sweat = true }
  else if (acting && (a.type === 'spike' || a.type === 'serve') && a.t < 0.45) { mouth = 'open'; open = 1.12; brow = -1 }
  else if (acting && (a.type === 'bump' || a.type === 'set')) { mouth = 'grit'; open = 0.82; brow = -0.7 }
  else if (acting && a.type === 'dive') { mouth = 'open'; open = 0.3; brow = -0.4 }
  else if (p.charging) { mouth = 'grit'; open = 0.72; brow = -1 }
  else if (p.airborne && p.jumpKind === 'block') { mouth = 'grit'; open = 0.9; brow = -1 }
  else if (p.airborne) { mouth = 'open'; open = 1.08; brow = -0.8 }
  else if (game.state === 'live' || game.state === 'serve') { brow = -0.35 }
  else if (p.id === 99) { mouth = 'smile' }
  out.mouth = mouth; out.open = open; out.brow = brow; out.blush = blush; out.sweat = sweat
  return out
}
const _ft = {}

function animateFace(f, p, head, target, dt) {
  const t = faceTarget(p, _ft)
  // mouth: hard switch with a tiny pop
  if (t.mouth !== f.mouth) {
    for (const k in f.mouths) for (const q of f.mouths[k]) q.o.visible = k === t.mouth
    f.mouth = t.mouth
    f.pop = 1
  }
  f.pop = Math.max(0, f.pop - dt * 6)
  const k = 1 + f.pop * 0.18
  for (const q of f.mouths[f.mouth] || []) {
    q.o.scale.setScalar(q.sc * k)
    q.o.position.copy(q.c).multiplyScalar(q.sc * (1 - k)).add(q.pos)
  }
  if (f.blush) f.blush.o.visible = t.blush
  if (f.sweat) {
    f.sweat.o.visible = t.sweat
    if (t.sweat) f.sweat.o.position.y = f.sweat.pos.y - ((performance.now() / 900) % 1) * 0.05
  }
  // blinking
  f.nextBlink -= dt
  if (f.nextBlink <= 0) { f.blink = 0.13; f.nextBlink = Math.random() < 0.2 ? 0.25 : 2 + Math.random() * 3.5 }
  f.blink = Math.max(0, f.blink - dt)
  const blinkMul = f.blink > 0 ? 1 - Math.sin(Math.PI * (1 - f.blink / 0.13)) : 1
  f.open += (t.open - f.open) * Math.min(1, dt * 16)
  f.brow += (t.brow - f.brow) * Math.min(1, dt * 12)
  const s = Math.max(0.07, f.open * blinkMul)
  // eyes follow the target (ball, or the camera in the preview)
  if (head && target) {
    _look.copy(target)
    head.worldToLocal(_look)
    _look.sub(EYE_LOCAL).normalize()
    f.lx += (THREE.MathUtils.clamp(_look.x * 1.4, -1, 1) * 0.011 - f.lx) * Math.min(1, dt * 10)
    f.ly += (THREE.MathUtils.clamp(_look.y * 1.4, -1, 1) * 0.007 - f.ly) * Math.min(1, dt * 10)
  }
  const ey = f.whites ? f.whites.cy : 0
  for (const k of ['whites', 'iris', 'pupil', 'shine', 'lid']) {
    const q = f[k]
    if (!q) continue
    q.o.scale.y = q.sc.y * s
    q.o.position.y = q.pos.y + q.sc.y * ey * (1 - s)
    const follow = k === 'iris' || k === 'pupil' ? 1 : k === 'shine' ? 0.5 : 0
    q.o.position.x = q.pos.x + f.lx * follow
    q.o.position.y += f.ly * follow * s
    if (k === 'shine') q.o.visible = s > 0.3
  }
  if (f.lash) f.lash.o.position.y = f.lash.pos.y - (f.lash.cy - ey) * f.lash.sc.y * (1 - s) * 0.85
  if (f.brows) f.brows.o.position.y = f.brows.pos.y + f.brow * 0.013 - (1 - Math.min(1, s)) * 0.006
}

const JOINTS = ['Hips', 'Spine', 'Head', 'ShoulderL', 'ShoulderR', 'ElbowL', 'ElbowR', 'HipL', 'HipR', 'KneeL', 'KneeR']
const LEG = 0.78
// bump when the Blender model gains new parts, so open tabs and browser caches fetch the new file
const ATHLETE_URL = 'models/athlete.glb?v=12'
export const HAIR_STYLES = ['HairAnime', 'HairShort', 'HairPony', 'HairSpiky', 'HairAfro', 'HairMohawk', 'HairBuns',
  'HairWild', 'HairFringe', 'HairSwept', 'HairCurtain', 'HairBuzz', 'HairShaggy', 'HairSleek']
const EYE_SETS = { sharp: 'Anime', round: 'Round', sleepy: 'Sleepy' }
const EYE_PART = /^(Anime|Round|Sleepy)(EyeWhites|Iris|Pupil|Shine|Lash|Brows|Lid)$/

// jersey number painted on a canvas, stuck to the shirt front and back
function numberDecal(num, fill, w, h) {
  const cv = document.createElement('canvas')
  cv.width = 128; cv.height = 128
  const g = cv.getContext('2d')
  g.font = '900 96px "Arial Black", Impact, sans-serif'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = '#15131f'
  g.strokeText(num, 64, 70)
  g.fillStyle = fill
  g.fillText(num, 64, 70)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const mat = new THREE.MeshToonMaterial({ map: tex, transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
}
export const HEADWEAR = ['Headband', 'Visor', 'Cap', 'BucketHat'] // thigh + shin length, for keeping feet planted while crouching

/**
 * Procedural animation. Joint conventions (three.js, model faces +Z, its left is +X):
 *   shoulder.x < 0 swings the arm forward/up (-PI = straight up), shoulder.z > 0 raises the left arm sideways
 *   hip.x < 0 swings the leg forward, knee.x > 0 bends the knee, spine.x > 0 leans forward
 *   spineY > 0 turns the chest left (right shoulder forward), hipsZ > 0 tilts the pelvis
 *
 * Two layers: targetPose() is the held pose (stance, action, air) and goes through damped springs, so joints
 * overshoot and settle instead of sliding linearly; locomotion() is the run cycle, added on top unfiltered.
 */
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clampN = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const POSE_KEYS = ['crouch', 'spine', 'spineY', 'head', 'headY', 'shLx', 'shLz', 'shRx', 'shRz', 'elL', 'elR',
  'hipLx', 'hipLz', 'hipRx', 'hipRz', 'kneeL', 'kneeR', 'hipsY', 'hipsZ', 'pitch', 'lift', 'legsAir']
const ARM_KEYS = new Set(['shLx', 'shLz', 'shRx', 'shRz', 'elL', 'elR'])
const LEG_KEYS = new Set(['hipLx', 'hipLz', 'hipRx', 'hipRz', 'kneeL', 'kneeR', 'crouch', 'legsAir'])
const lefty = (p) => p.look?.hand === 'left'
/** a left-hander's pose is the right-hander's seen in a mirror: swap the limbs, flip every twist and tilt */
function mirrorPose(P) {
  const swap = (a, b, neg) => { const t = P[a]; P[a] = neg ? -P[b] : P[b]; P[b] = neg ? -t : t }
  swap('shLx', 'shRx'); swap('shLz', 'shRz', true); swap('elL', 'elR')
  swap('hipLx', 'hipRx'); swap('hipLz', 'hipRz', true); swap('kneeL', 'kneeR')
  P.spineY = -P.spineY; P.headY = -P.headY; P.hipsY = -P.hipsY; P.hipsZ = -P.hipsZ
  return P
}

// The swing is timed to the actual contact, which can land anywhere in the hit window:
// hold the loaded pose until the ball is struck, then play the follow-through from that moment.
// K = when the pose's own timeline reaches the contact frame.
function swingClock(a, K) {
  if (a.hit) return K + (a.t - (a.hitT ?? a.t))
  if (!a.done) return Math.min(a.t * K / (IDEAL[a.type] || K), K - 0.01)
  return a.t // a miss just plays through
}

function targetPose(p, time, P, rig) {
  const a = p.action
  const spd = Math.hypot(p.vel.x, p.vel.z)
  const run = Math.min(1, spd / PLAYER.speed)
  const breathe = Math.sin(time * 3 + p.id) * 0.03
  // how athletic the stance is: low and wide when the ball is coming at us, a little taller while our side
  // attacks, loose between points
  const live = game.state === 'live' || game.state === 'serve'
  const coming = (game.ballVel?.x || 0) * (p.dir || 1) < 0 || game.state === 'serve'
  const D = !live ? 0 : coming ? 1 : 0.6
  rig.depth = (rig.depth ?? D) + (D - (rig.depth ?? D)) * 0.08
  const d = rig.depth
  // ready stance: knees bent, chest over the toes, forearms out front, feet wide, weight drifting foot to foot
  P.crouch = 0.14 + d * 0.52 + breathe; P.spine = 0.06 + d * 0.08; P.spineY = 0; P.head = -0.05 - d * 0.3; P.headY = 0
  P.shLx = -0.2 - d * 0.6; P.shLz = 0.1 + d * 0.12; P.shRx = P.shLx; P.shRz = -P.shLz
  P.elL = -0.35 - d * 0.45; P.elR = P.elL
  P.hipLx = 0; P.hipLz = 0.06 + d * 0.1; P.hipRx = 0; P.hipRz = -P.hipLz
  P.kneeL = 0; P.kneeR = 0
  P.hipsY = 0; P.hipsZ = Math.sin(time * 1.3 + p.id * 1.7) * (0.04 + d * 0.03)
  P.pitch = 0; P.lift = 0; P.legsAir = 0
  if (live) { // bouncing on the balls of the feet, arms loose
    const b = Math.sin(time * 11 + p.id * 2.1)
    P.crouch += b * 0.05 * d
    P.lift = Math.max(0, b) * 0.022 * d
    P.shLx += b * 0.07; P.shRx += b * 0.07
  }
  // split step: a little hop as the other side plays the ball, landing low and ready to go either way
  const st = rig.splitT ?? 9
  if (st < 0.42 && !p.airborne) {
    const up = st < 0.16 ? Math.sin(Math.PI * st / 0.16) : 0
    const down = st >= 0.12 ? Math.sin(Math.PI * Math.min(1, (st - 0.12) / 0.3)) : 0
    P.lift += up * 0.075
    P.crouch += -up * 0.35 + down * 0.24
    P.hipLz += down * 0.08; P.hipRz -= down * 0.08
    P.shLx -= up * 0.25; P.shRx -= up * 0.25
  }
  P.fast = st < 0.3

  // running blends in by speed, but only for forward running: a side shuffle stays down in the stance
  if (!p.airborne && spd > 0.3 && !(a && a.type === 'dive')) {
    const F = Math.abs(p.vel.x * Math.sin(p.facing) + p.vel.z * Math.cos(p.facing)) / spd
    const k = sm((spd - 0.3) / 2.2) * (0.3 + 0.7 * F)
    const mix = (key, v) => { P[key] += (v - P[key]) * k }
    mix('crouch', 0.24 + run * 0.06); mix('spine', 0.16 + run * 0.24); mix('head', -0.1)
    mix('shLx', -0.25); mix('shRx', -0.25); mix('shLz', 0.12); mix('shRz', -0.12)
    mix('elL', -1.25); mix('elR', -1.25)
    mix('hipLz', 0.05); mix('hipRz', -0.05); mix('hipsZ', 0)
  }

  if (p.mood === 'celebrate') {
    const b = time * 9 + p.id
    if (p.id % 2) { // both fists pumping overhead
      const pump = Math.sin(b) * 0.35
      P.shLx = -2.9 + pump; P.shLz = 0.35; P.shRx = -2.9 - pump; P.shRz = -0.35
      P.elL = -0.3; P.elR = -0.3
    } else { // one big fist pump, the other arm tucked
      const pump = Math.max(0, Math.sin(b))
      P.shRx = -1.5 - pump * 1.3; P.shRz = -0.45; P.elR = -2.1 + pump * 0.9
      P.shLx = -0.4; P.shLz = 0.3; P.elL = -1.5
    }
    P.spine = -0.1; P.head = -0.3; P.crouch = 0.15 + Math.max(0, -Math.sin(b)) * 0.18
    P.lift = Math.max(0, Math.sin(b)) * 0.12
    P.hipsY = Math.sin(b * 0.5) * 0.18
    P.hipsZ = 0
  } else if (p.mood === 'sad') { // hands on the knees, head shaking
    P.shLx = -0.8; P.shLz = 0.1; P.shRx = -0.8; P.shRz = -0.1
    P.elL = -0.15; P.elR = -0.15
    P.spine = 0.75; P.head = 0.35; P.crouch = 0.5
    P.headY = Math.sin(time * 5) * 0.22 * Math.min(1, (p.moodT || 0) / 1.5)
    P.hipsZ = 0
  }

  if (p.airborne) {
    const at = rig.airT
    P.legsAir = 1; P.crouch = 0; P.hipsZ = 0
    P.hipLz = 0.08; P.hipRz = -0.08
    if (p.jumpKind === 'block') { // hands shoot up and press over the net, legs stay long
      const reach = sm(at / 0.12)
      P.shLx = -0.7 - 2.2 * reach; P.shRx = P.shLx; P.shLz = 0.16; P.shRz = -0.16
      P.elL = -0.9 * (1 - reach); P.elR = P.elL
      P.spine = 0.08; P.head = -0.25
      P.hipLx = -0.08; P.hipRx = -0.08
      P.kneeL = p.vy > 0 ? 0.15 : 0.4; P.kneeR = P.kneeL
      P.fast = at < 0.15
    } else if (at < 0.1) { // take-off: legs drive long, both arms swing up through the ball
      P.hipLx = 0.12; P.hipRx = 0.12; P.kneeL = 0.08; P.kneeR = 0.08
      P.shLx = -2.3; P.shRx = -2.3; P.shLz = 0.2; P.shRz = -0.2
      P.elL = -0.3; P.elR = -0.3; P.spine = 0.05; P.head = -0.35
      P.fast = true
    } else if (p.vy > -2.5) { // the bow: back arched, shins folded behind, hitting arm drawn
      P.hipLx = 0.15; P.hipRx = 0.32; P.kneeL = 1.1; P.kneeR = 1.35
      P.shLx = -2.75; P.shLz = 0.3; P.elL = -0.25
      P.shRx = -2.85; P.shRz = -0.4; P.elR = -1.9
      P.spine = -0.3; P.spineY = -0.3; P.head = -0.35
    } else { // falling: legs reach for the sand, arms out for balance
      P.hipLx = -0.32; P.hipRx = -0.15; P.kneeL = 0.35; P.kneeR = 0.5
      P.shLx = -1.0; P.shLz = 0.7; P.shRx = -1.0; P.shRz = -0.7
      P.elL = -0.5; P.elR = -0.5
      P.spine = 0.18; P.head = -0.1
    }
  }

  if (a) {
    let t = a.t
    if (a.type === 'bump' || a.type === 'set') t = swingClock(a, 0.14)
    else if (a.type === 'spike' || a.type === 'serve') t = swingClock(a, 0.16)
    switch (a.type) {
      case 'bump': { // low platform, then the legs (not the arms) lift the ball
        const f = sm((t - 0.12) / 0.16)
        const r = sm((t - 0.4) / 0.3) // follow-through done: the platform opens and the arms come back down
        P.crouch = 0.68 - f * 0.4 + r * 0.22; P.spine = 0.46 - f * 0.2 + r * 0.08; P.spineY = 0; P.hipsY = 0; P.hipsZ = 0
        P.shLx = -0.85 - f * 0.55 + r * 0.6; P.shRx = P.shLx; P.shLz = -0.3 + r * 0.48; P.shRz = -P.shLz
        P.elL = -0.04 - r * 0.6; P.elR = P.elL
        P.hipLz = 0.14; P.hipRz = -0.14
        P.lift = f * (1 - r) * 0.03 // up onto the toes as the legs push through
        P.head = 0.05 - f * 0.25
        P.fast = t > 0.1 && t < 0.3
        break
      }
      case 'set': { // hands at the forehead, elbows wide, then the whole body extends
        const f = sm((t - 0.12) / 0.14)
        const r = sm((t - 0.38) / 0.3) // hands stay up pointing at the target, then float down
        P.crouch = 0.5 - f * 0.44 + r * 0.2; P.spine = 0.02 - f * 0.14 + r * 0.12; P.spineY = 0; P.hipsY = 0; P.hipsZ = 0
        P.shLx = -2.45 - f * 0.6 + r * 1.9; P.shRx = P.shLx; P.shLz = 0.55 - f * 0.4 + r * 0.05; P.shRz = -P.shLz
        P.elL = -1.6 + f * 1.45 - r * 0.6; P.elR = P.elL
        P.head = -0.5 + r * 0.3; P.lift = f * (1 - r) * 0.06
        P.fast = t > 0.1 && t < 0.28
        break
      }
      case 'spike':
      case 'serve': {
        const air = p.airborne
        if (t < 0.12) { // load: hitting elbow high and back, chest turned away, off arm pointing at the ball
          const k = t / 0.12
          P.shRx = -2.8 - k * 0.35; P.shRz = -0.45; P.elR = -1.9 - k * 0.3
          P.shLx = -2.7 + k * 0.2; P.shLz = 0.3; P.elL = -0.2
          P.spine = -0.3 - k * 0.12; P.spineY = -0.25 - k * 0.25
          if (air) { P.hipLx = 0.2; P.hipRx = 0.35; P.kneeL = 1.2; P.kneeR = 1.45 }
          P.head = -0.3
        } else { // whip: chest unwinds and crunches, arm snaps over and across, legs kick forward (jackknife)
          const f = sm((t - 0.12) / 0.11)
          P.shRx = -3.15 + f * 2.95; P.shRz = -0.45 + f * 0.95; P.elR = -0.1 - f * 0.35
          P.shLx = -2.5 + f * 2.3; P.shLz = 0.3; P.elL = -0.4 - f * 1.2
          P.spine = -0.42 + f * 1.2; P.spineY = -0.5 + f * 0.95
          P.head = -0.3 + f * 0.2
          if (air) {
            P.hipLx = 0.2 - f * 1.05; P.hipRx = 0.35 - f * 0.95
            P.kneeL = 1.2 - f * 0.85; P.kneeR = 1.45 - f * 0.95
          } else { // standing serve: weight steps through onto the front foot
            P.hipLx = -0.3 * f; P.hipRx = 0.18 * f; P.crouch = 0.22
          }
        }
        P.hipsZ = 0
        P.fast = t > 0.1 && t < 0.32
        break
      }
      case 'toss': {
        P.shLx = -2.9; P.shLz = 0.2; P.elL = -0.1
        P.shRx = -2.4; P.shRz = -0.4; P.elR = -1.8
        P.spine = -0.1; P.spineY = -0.2; P.head = -0.4; P.hipsZ = 0
        break
      }
      case 'dive': { // launch long and flat, arms reaching, legs kicking up behind; then push back up
        const k = sm(t / 0.2)
        const rec = sm((t - 0.78) / 0.32)
        P.pitch = 1.32 * k * (1 - rec)
        P.lift = 0.12 * k * (1 - rec)
        P.shLx = -2.95 * (1 - rec) - 0.5 * rec; P.shRx = P.shLx; P.shLz = 0.22; P.shRz = -0.22
        P.elL = -0.08; P.elR = -0.08
        P.hipLx = 0.35 * (1 - rec); P.hipRx = 0.15 * (1 - rec); P.hipLz = 0.1; P.hipRz = -0.1
        P.kneeL = 0.3 + 0.5 * k * (1 - rec); P.kneeR = 0.6 + 0.3 * k * (1 - rec)
        P.crouch = 0.1 + rec * 0.3
        P.spine = -0.18 * (1 - rec) + 0.3 * rec; P.spineY = 0; P.hipsY = 0; P.hipsZ = 0
        P.head = -0.6 * (1 - rec)
        P.fast = t < 0.2
        break
      }
      default:
    }
  }
  return P
}

// run cycle, in the player's own frame: forward running, backpedalling and the side shuffle all differ
// Reaching for the ball. The hit counts anywhere inside a generous zone (up to ~2 m away with the
// easy-mode assist), so around the contact the arms aim at the ball and the body leans and steps to it.
// fwd/side: where the hands are with no reach (side < 0 = the right hand, the hitting hand of a right-hander; mirrored for a lefty); el: elbow bend;
// arms: 2 = both, 1 = the hitting arm; hold/fade: seconds kept on the ball after contact, then let go
const REACH = {
  bump: { fwd: 0.5, side: 0, el: 0, arms: 2, hold: 0.16, fade: 0.25, slide: 0.75, from: 0, to: 0.16 },
  set: { fwd: 0.2, side: 0, el: -0.35, arms: 2, hold: 0.14, fade: 0.25, slide: 0.7, from: 0, to: 0.16 },
  spike: { fwd: 0.3, side: -0.22, el: 0, arms: 1, hold: 0.04, fade: 0.12, slide: 0.6, from: 0.08, to: 0.14 },
  serve: { fwd: 0.3, side: -0.22, el: 0, arms: 1, hold: 0.04, fade: 0.12, slide: 0.3, from: 0.1, to: 0.2 },
  dive: { fwd: 1.25, side: 0, el: 0, arms: 2, hold: 0.25, fade: 0.3, slide: 0.45, from: 0, to: 0.2 },
}
// the cartoon's short arms: fingertips straight up are ~1.95 m above the feet (the rules allow 2.42)
const HAND_UP = 1.95
const _T = new THREE.Vector3()
const _L = new THREE.Vector3()

/** how much this player is reaching right now (0..1), and for what point (written to _T) */
function reachTarget(p, a, ball) {
  const cfg = a && REACH[a.type]
  if (!cfg) return 0
  if (a.hit) { // after contact: stay on the contact point, then let go
    _T.set(a.hit[0], a.hit[1], a.hit[2])
    return 1 - sm((a.t - (a.hitT ?? a.t) - cfg.hold) / cfg.fade)
  }
  if (a.done || !ball) return 0
  _T.set(ball.x, ball.y, ball.z)
  const d = Math.hypot(ball.x - p.pos.x, ball.z - p.pos.z)
  const near = 1 - sm((d - 2.0) / 0.9) // only for a ball that is actually coming to us
  // arms go out to meet the ball as it closes in, so they're already there when it's struck
  const sf = Math.sin(p.facing), cf = Math.cos(p.facing)
  const hy = p.y + (a.type === 'bump' ? 0.9 : a.type === 'dive' ? 0.4 : HAND_UP - 0.1)
  const dh = Math.hypot(ball.x - (p.pos.x + sf * cfg.fwd), ball.y - hy, ball.z - (p.pos.z + cf * cfg.fwd))
  const close = 1 - sm((dh - 0.35) / 1.3)
  return Math.max(sm((a.t - cfg.from) / Math.max(0.04, cfg.to - cfg.from)), close) * near
}

function locomotion(p, out) {
  for (const k of POSE_KEYS) out[k] = 0
  const vx = p.vel.x, vz = p.vel.z
  const spd = Math.hypot(vx, vz)
  if (spd < 0.05) return out
  const sf = Math.sin(p.facing), cf = Math.cos(p.facing)
  let F = (vx * sf + vz * cf) / spd // forward share
  const S = (vx * cf - vz * sf) / spd // sideways share (+ = to the model's left)
  if (F < 0) F *= 0.65 // backpedal: shorter steps
  const aF = Math.abs(F), aS = Math.abs(S)
  const s = Math.sin(p.runPhase), c = Math.cos(p.runPhase)
  out.hipLx = -s * 0.95 * F
  out.hipRx = s * 0.95 * F
  out.kneeL = Math.max(0, -c) * 1.55 * aF + Math.max(0, s) * 0.6 * aS + 0.12
  out.kneeR = Math.max(0, c) * 1.55 * aF + Math.max(0, -s) * 0.6 * aS + 0.12
  out.hipLz = S * 0.32 * Math.max(0, s) // shuffle: lead leg steps out, trail leg follows
  out.hipRz = S * 0.32 * Math.max(0, -s)
  out.crouch = aS * 0.12 // shuffling stays low
  out.lift = Math.abs(s) * (0.085 * aF + 0.04 * aS)
  out.hipsY = -s * 0.16 * F // pelvis and chest counter-rotate
  out.spineY = s * 0.3 * F
  out.hipsZ = c * 0.05 * aF
  out.head = Math.abs(c) * 0.04 * aF
  out.shLx = s * 1.05 * F
  out.shRx = -s * 1.05 * F
  out.elL = -Math.max(0, -s * F) * 0.55 // the forward arm bends more
  out.elR = -Math.max(0, s * F) * 0.55
  out.shLz = 0.18 * aS
  out.shRz = -0.18 * aS
  return out
}

// The shades were modelled on the goofy face's eyes, which sit higher and bigger than the anime ones.
// Slide them down (and stretch them if needed) so the lenses cover whichever eyes this face has, and
// bring them forward enough that no eye shine or nose tip pokes through.
function fitShades(m, shades, eyeSet) {
  const box = (o) => { o.updateMatrix(); o.geometry.computeBoundingBox(); return o.geometry.boundingBox.clone().applyMatrix4(o.matrix) }
  const parts = ['Iris', 'Pupil', 'Shine', 'Lash'].map((k) => m.getObjectByName(eyeSet + k)).filter((o) => o?.isMesh && o.parent === shades.parent)
  const iris = m.getObjectByName(eyeSet + 'Iris')
  if (!iris || !parts.length) return
  const eb = box(iris)
  let sb = box(shades)
  const want = (eb.max.y - eb.min.y) * 1.15
  const have = sb.max.y - sb.min.y
  if (want > have) { shades.scale.y *= want / have; sb = box(shades) }
  shades.position.y += (eb.min.y + eb.max.y) / 2 - (sb.min.y + sb.max.y) / 2
  let front = -Infinity
  for (const o of [...parts, m.getObjectByName('AnimeNose')]) if (o?.isMesh && o.parent === shades.parent) front = Math.max(front, box(o).max.z)
  if (front + 0.004 > sb.min.z) shades.position.z += front + 0.004 - sb.min.z
}

export function Athlete({ player }) {
  const { scene } = useGLTF(ATHLETE_URL)
  const lookKey = JSON.stringify(player.look)
  const model = useMemo(() => {
    const m = scene.clone(true)
    const look = player.look
    const colors = { Shirt: look.shirt, Shorts: look.shorts, Accent: look.accent, Skin: look.skin, Hair: look.hair, Iris: look.eyes || '#3a7bd5', Pad: look.padColor || '#2b2b33', Sock: look.sockColor || look.accent || '#ffffff' }
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true
        o.receiveShadow = true
        o.material = o.material.clone()
        const c = colors[o.material.name]
        if (c) o.material.color.set(c)
        o.material.roughness = Math.max(0.45, o.material.roughness)
      }
    })
    // never go bald by accident: an unknown style (e.g. an older model file) falls back to the default hair
    const style = look.style === null ? null : m.getObjectByName(look.style || '') ? look.style : 'HairAnime'
    for (const n of HAIR_STYLES) {
      const h = m.getObjectByName(n)
      if (h) h.visible = n === style
    }
    for (const n of HEADWEAR) {
      const h = m.getObjectByName(n)
      if (h) h.visible = n === look.wear
    }
    // face style: anime (default) or goofy
    const goofy = look.face === 'goofy'
    const eyeSet = EYE_SETS[look.eyeStyle] || 'Anime'
    const indoor = look.kit === 'indoor'
    m.traverse((o) => {
      if (o.isMesh && !o.userData.isOutline) {
        const e = EYE_PART.exec(o.name)
        if (e) o.visible = !goofy && e[1] === eyeSet
        else if (o.name.startsWith('Anime')) o.visible = !goofy
        else if (o.name.startsWith('Goofy')) o.visible = goofy && !(look.glasses && /^GoofyEye/.test(o.name)) // googly eyes bulge past the shades
        else if (o.name.startsWith('Jersey')) o.visible = indoor
        else if (o.name.startsWith('KneePad')) o.visible = !!look.pads
        else if (o.name.startsWith('Mouth')) o.visible = false
        else if (/^Sock(Crew|High|Stripe(Crew|High))?[LR]$/.test(o.name)) {
          const len = look.socks || 'ankle'
          const sm = /^Sock(Stripe)?(Crew|High)?/.exec(o.name)
          const want = sm[2] ? sm[2].toLowerCase() : null
          o.visible = sm[1] ? !!look.sockStripes && want === len : want ? want === len : len !== 'none'
        }
      }
    })
    const ahoge = m.getObjectByName('Ahoge')
    if (ahoge) ahoge.visible = !!look.ahoge && look.style !== null
    // hair and the ahoge get secondary motion: they lag, bounce and settle after the head moves
    m.userData.hair = [style && m.getObjectByName(style), ahoge && ahoge.visible ? ahoge : null]
      .filter(Boolean).map((o) => ({ o, s: o.scale.clone(), r: o.rotation.clone(), strand: o === ahoge }))
    const shades = m.getObjectByName('Sunglasses')
    if (shades) {
      shades.visible = !!look.glasses
      if (shades.visible && !goofy) fitShades(m, shades, eyeSet)
    }
    const stache = m.getObjectByName('Mustache')
    if (stache) stache.visible = !!look.stache
    toonify(m, { thickness: 0.018, skip: (o) => /^((Anime|Round|Sleepy)(Iris|Pupil|Shine|Lash|Brows|Lid|Nose|Mouth|Blush)|Goofy(Eyes|Brows|Teeth)|Mouth\w*)/.test(o.name) })
    const num = String(look.number ?? '').trim()
    const spine = m.getObjectByName('Spine')
    if (num && spine) {
      const fill = look.numberColor || look.accent || '#ffffff'
      const back = numberDecal(num, fill, 0.24, 0.24)
      back.position.set(0, 0.235, -0.131)
      back.rotation.y = Math.PI
      const front = numberDecal(num, fill, 0.11, 0.11)
      front.position.set(0.075, 0.3, 0.128)
      spine.add(back, front)
    }
    m.userData.face = setupFace(m, look)
    return m
  }, [scene, player, lookKey])

  const rig = useMemo(() => {
    const j = {}
    for (const n of JOINTS) j[n] = model.getObjectByName(n)
    let hipsRestY = j.Hips ? j.Hips.position.y : 0.95
    // chibi body: big head, short body and legs (scaled joints)
    const chibi = player.look.body === 'chibi'
    if (chibi) {
      j.Head?.scale.setScalar(1.6)
      j.Spine?.scale.setScalar(0.82)
      for (const n of ['HipL', 'HipR']) j[n]?.scale.setScalar(0.66)
      for (const n of ['ShoulderL', 'ShoulderR']) j[n]?.scale.setScalar(0.85)
      hipsRestY -= 0.86 * (1 - 0.66)
    }
    const r = { j, hipsRestY, leg: chibi ? LEG * 0.66 : LEG, cur: null, tgt: {} }
    if (import.meta.env.DEV && player.id !== 99) (window.__rigs ||= {})[player.id] = r
    return r
  }, [model])

  const group = useRef()
  const ring = useRef()
  const aura = useRef()
  const auraIn = useRef()
  const arrow = useRef()

  useFrame((state, dt) => {
    const p = player
    const g = group.current
    if (!g) return
    dt = Math.min(dt, 0.05)
    const time = state.clock.elapsedTime
    // take-off / landing clocks (from the state itself, so replays and online guests animate the same)
    const air = p.airborne
    if (rig.airT === undefined) { rig.airT = 9; rig.landT = 9; rig.landV = 0; rig.lastVy = 0 }
    if (air && !rig.wasAir) rig.airT = 0
    if (!air && rig.wasAir) { rig.landT = 0; rig.squash = 0.32; rig.landV = rig.lastVy }
    rig.wasAir = air
    if (air) { rig.airT += dt; rig.lastVy = p.vy || 0 } else rig.landT += dt
    // split step when the other side plays the ball (contacts are synced online, so guests see it too)
    if (game.lastContactT !== rig.lc) {
      const fresh = rig.lc !== undefined
      rig.lc = game.lastContactT
      if (fresh && game.state === 'live' && !air && !(p.action && !p.action.done) && game.ballPos.x * (p.dir || 1) > 0) rig.splitT = 0
    }
    rig.splitT = (rig.splitT ?? 9) + dt

    const tgt = targetPose(p, time, rig.tgt, rig)
    if (!rig.cur) { rig.cur = {}; rig.vel = {}; for (const k of POSE_KEYS) { rig.cur[k] = tgt[k]; rig.vel[k] = 0 } }
    const c = rig.cur, v = rig.vel
    // damped springs: a little overshoot reads as weight; fast moves get stiffer, looser springs for snap
    const n = Math.ceil(dt * 150)
    const h = dt / n
    for (const k of POSE_KEYS) {
      let w = ARM_KEYS.has(k) ? 21 : LEG_KEYS.has(k) ? 22 : k === 'pitch' ? 13 : 17
      let z = 0.66
      if (tgt.fast) { w *= 2.3; z = 0.5 }
      for (let i = 0; i < n; i++) {
        v[k] += (w * w * (tgt[k] - c[k]) - 2 * z * w * v[k]) * h
        c[k] += v[k] * h
      }
    }

    // run-cycle layer, faded in by speed; the arms drop out of it during a play
    const spd = Math.hypot(p.vel.x, p.vel.z)
    const a = p.action
    const grounded = !air && !(a && a.type === 'dive')
    const run = spd > 0.4 ? Math.min(1, spd / PLAYER.speed) : 0
    const fk = 1 - Math.exp(-12 * dt)
    rig.wl = (rig.wl || 0) + ((grounded ? run : 0) - (rig.wl || 0)) * fk
    rig.wa = (rig.wa || 0) + ((grounded && !a && p.mood !== 'celebrate' ? run : 0) - (rig.wa || 0)) * fk
    const loco = locomotion(p, rig.loco || (rig.loco = {}))
    const pose = rig.pose || (rig.pose = {})
    // the action pose is mirrored for a lefty; the run cycle isn't (it follows the direction of travel)
    const mc = lefty(p) ? mirrorPose(Object.assign(rig.mc || (rig.mc = {}), c)) : c
    for (const k of POSE_KEYS) pose[k] = mc[k] + loco[k] * (ARM_KEYS.has(k) ? rig.wa : rig.wl)

    // lean into turns and against acceleration
    const df = rig.f0 === undefined ? 0 : wrap(p.facing - rig.f0) / Math.max(dt, 1e-3)
    rig.f0 = p.facing
    rig.turn = (rig.turn || 0) + (df - (rig.turn || 0)) * Math.min(1, dt * 8)
    const fwd = p.vel.x * Math.sin(p.facing) + p.vel.z * Math.cos(p.facing)
    const acc = rig.v0 === undefined ? 0 : (fwd - rig.v0) / Math.max(dt, 1e-3)
    rig.v0 = fwd
    rig.acc = (rig.acc || 0) + (acc - (rig.acc || 0)) * Math.min(1, dt * 6)
    const roll = grounded ? clampN(-rig.turn * spd * 0.016, -0.2, 0.2) : 0
    rig.roll = (rig.roll || 0) + (roll - (rig.roll || 0)) * fk
    const lean = grounded ? clampN(rig.acc * 0.04, -0.25, 0.3) : 0

    const ball = game.state === 'replay' ? (game.replay.ballPos || game.ballPos) : game.ballPos
    // reach: step and lean toward the ball, crouch for low balls (arms are aimed further down)
    const cfg = a && REACH[a.type]
    const rw = reachTarget(p, a, ball)
    // on the hit itself the arm snaps fully onto the ball (the world is in hit-stop meanwhile)
    if (a && a.hit && rw > (rig.rw || 0)) rig.rw = rw
    else rig.rw = (rig.rw || 0) + (rw - (rig.rw || 0)) * Math.min(1, dt * 22)
    const sf = Math.sin(p.facing), cf = Math.cos(p.facing)
    let offX = 0, offZ = 0, reachCrouch = 0, reachLift = 0, leanRoll = 0, leanPitch = 0
    if (cfg && rig.rw > 0.001) {
      const side = lefty(p) ? -cfg.side : cfg.side
      const hx = p.pos.x + sf * cfg.fwd - cf * side, hz = p.pos.z + cf * cfg.fwd + sf * side
      const dx = _T.x - hx, dz = _T.z - hz
      const len = Math.hypot(dx, dz) || 1e-6
      const slide = Math.min(len * cfg.slide, 1.1) / len
      offX = dx * slide; offZ = dz * slide
      const rx = dx - offX, rz = dz - offZ // what the step doesn't cover, the lean does
      leanRoll = clampN(-(rx * cf - rz * sf) * 0.4, -0.35, 0.35)
      leanPitch = clampN((rx * sf + rz * cf) * 0.3, -0.15, 0.35)
      if (a.type === 'bump') reachCrouch = clampN(-(_T.y - p.y - 0.85) * 0.9, -0.2, 0.55)
      const hgt = p.look?.height || 1
      if (a.type === 'set') {
        const dy = _T.y - p.y - HAND_UP * hgt
        reachCrouch = clampN(-(dy + 0.25) * 0.6, 0, 0.5)
        reachLift = clampN(dy + 0.05, 0, 0.6) // a little jump set
      }
      if ((a.type === 'spike' || a.type === 'serve') && p.airborne) {
        reachLift = clampN(_T.y - (p.y + HAND_UP * hgt) + 0.12, 0, 0.85) // jump a touch higher to meet it
      }
    }
    const rs = rig.rw
    rig.offX = (rig.offX || 0) + (offX * rs - (rig.offX || 0)) * Math.min(1, dt * 16)
    rig.offZ = (rig.offZ || 0) + (offZ * rs - (rig.offZ || 0)) * Math.min(1, dt * 16)

    // landing: the knees soak it up, harder falls sink deeper
    const lx = rig.landT / 0.3
    const absorb = lx < 1 ? Math.sin(Math.PI * lx) * (1 - 0.4 * lx) * clampN(-rig.landV / 6, 0.35, 1) * 0.5 : 0

    // head turns to keep an eye on the ball
    let ly = 0, lp = 0
    if (p.id !== 99 && ball && !(a && a.type === 'dive') && !p.mood) {
      const dx = ball.x - p.pos.x, dy = ball.y - (p.y + 1.55), dz = ball.z - p.pos.z
      ly = clampN(wrap(Math.atan2(dx, dz) - p.facing), -0.8, 0.8) * 0.7
      lp = clampN(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.5, -0.5, 0.35)
    }
    rig.ly = (rig.ly || 0) + (ly - (rig.ly || 0)) * Math.min(1, dt * 7)
    rig.lp = (rig.lp || 0) + (lp - (rig.lp || 0)) * Math.min(1, dt * 7)

    const { j } = rig
    const P = pose
    // crouch: thighs forward, shins back, hips drop so the feet stay planted
    const cr = (P.crouch + absorb + reachCrouch * rs) * (1 - c.legsAir)
    const drop = rig.leg * (1 - Math.cos(cr))
    const hipsZ = P.hipsZ
    if (j.Hips) { j.Hips.position.y = rig.hipsRestY - drop; j.Hips.rotation.set(0, P.hipsY, hipsZ) }
    if (j.HipL) j.HipL.rotation.set(P.hipLx - cr, 0, P.hipLz - hipsZ)
    if (j.HipR) j.HipR.rotation.set(P.hipRx - cr, 0, P.hipRz - hipsZ)
    if (j.KneeL) j.KneeL.rotation.x = P.kneeL + cr * 2
    if (j.KneeR) j.KneeR.rotation.x = P.kneeR + cr * 2
    if (j.Spine) j.Spine.rotation.set(P.spine + cr * 0.5 + lean + absorb * 0.3, P.spineY - P.hipsY, -hipsZ * 0.8)
    // wobbly cartoon head: lags behind running and bobbles on landings
    rig.wob = (rig.wob || 0) + dt * (6 + spd * 2.2)
    const wobAmt = Math.min(spd / 6, 1) * 0.12 + (rig.squash || 0) * 0.5
    if (j.Head) j.Head.rotation.set(P.head + rig.lp - cr * 0.3 - absorb * 0.2 + Math.sin(rig.wob * 2) * wobAmt * 0.4,
      P.headY + rig.ly - P.spineY, Math.sin(rig.wob) * wobAmt)
    if (j.ShoulderL) j.ShoulderL.rotation.set(P.shLx, 0, P.shLz)
    if (j.ShoulderR) j.ShoulderR.rotation.set(P.shRx, 0, P.shRz)
    if (j.ElbowL) j.ElbowL.rotation.x = Math.min(0, P.elL)
    if (j.ElbowR) j.ElbowR.rotation.x = Math.min(0, P.elR)
    const face = model.userData.face
    if (face) animateFace(face, p, j.Head, p.id === 99 ? state.camera.position : ball, dt)

    // squash & stretch: stretch on take-off, squash on landing
    rig.squash = Math.max(0, (rig.squash || 0) - dt * 2.2)
    const stretch = air ? Math.max(-0.1, Math.min(0.2, (p.vy || 0) * 0.035)) : 0
    const sq = rig.squash * Math.sin(Math.min(1, rig.squash / 0.32) * Math.PI)
    rig.sy = (rig.sy ?? 1) + ((1 + stretch - sq) - (rig.sy ?? 1)) * Math.min(1, dt * 20)
    model.scale.set(1 / Math.sqrt(rig.sy), rig.sy, 1 / Math.sqrt(rig.sy))
    g.scale.setScalar(p.look.height || 1)
    g.position.set(p.pos.x + rig.offX, p.y + Math.max(0, P.lift) + reachLift * rs, p.pos.z + rig.offZ)
    g.rotation.set(0, p.facing, 0)
    model.rotation.set(c.pitch + leanPitch * rs, 0, rig.roll + leanRoll * rs)

    // secondary motion: hair is a soft spring hanging off the head. Vertical jolts (hops, landings, the run
    // bounce) squash and stretch it; speeding up, braking and turning tip it back, forward and sideways.
    const hair = model.userData.hair
    if (hair && hair.length) {
      const hy = g.position.y - drop
      if (rig.hy0 === undefined) { rig.hy0 = hy; rig.hv0 = 0; rig.hs = 0; rig.hsv = 0; rig.hf = 0; rig.hfv = 0; rig.hl = 0; rig.hlv = 0 }
      const hv = (hy - rig.hy0) / dt
      const vAcc = clampN((hv - rig.hv0) / dt, -80, 80)
      rig.hy0 = hy; rig.hv0 = hv
      const fAcc = clampN(rig.acc || 0, -40, 40)
      const lAcc = clampN((rig.turn || 0) * spd, -40, 40)
      const N = Math.ceil(dt * 240), H = dt / N
      for (let i = 0; i < N; i++) {
        rig.hsv += (-260 * rig.hs - 9 * rig.hsv - vAcc * 0.0045) * H; rig.hs += rig.hsv * H
        rig.hfv += (-200 * rig.hf - 8 * rig.hfv - fAcc * 0.006) * H; rig.hf += rig.hfv * H
        rig.hlv += (-200 * rig.hl - 8 * rig.hlv + lAcc * 0.006) * H; rig.hl += rig.hlv * H
      }
      rig.hs = clampN(rig.hs, -0.14, 0.14); rig.hf = clampN(rig.hf, -0.12, 0.12); rig.hl = clampN(rig.hl, -0.12, 0.12)
      for (const hh of hair) {
        if (hh.strand) { // the single strand flops a lot more
          hh.o.rotation.set(hh.r.x + rig.hs * 4 + rig.hf * 3, hh.r.y, hh.r.z + rig.hl * 3)
          continue
        }
        hh.o.scale.set(hh.s.x * (1 - rig.hs * 0.45), hh.s.y * (1 + rig.hs), hh.s.z * (1 - rig.hs * 0.45))
        hh.o.rotation.set(hh.r.x + rig.hf * 0.6, hh.r.y, hh.r.z + rig.hl * 0.6)
      }
    }

    // arms: aim straight at the ball (two-angle shoulder solve in the chest's space)
    if (cfg && rs > 0.02 && j.Spine) {
      g.updateMatrixWorld(true)
      for (const side of cfg.arms === 2 ? ['L', 'R'] : [lefty(p) ? 'L' : 'R']) {
        const sh = j['Shoulder' + side], el = j['Elbow' + side]
        if (!sh) continue
        _L.copy(_T)
        j.Spine.worldToLocal(_L).sub(sh.position).normalize()
        const phi = Math.asin(clampN(_L.x, -1, 1))
        let alpha = Math.atan2(-_L.z, -_L.y) // 0 = hanging, -PI/2 = straight ahead, -PI = straight up
        if (alpha > Math.PI / 2) alpha -= Math.PI * 2
        sh.rotation.x += (alpha - sh.rotation.x) * rs
        sh.rotation.z += (phi - sh.rotation.z) * rs
        if (el) el.rotation.x += (cfg.el - el.rotation.x) * rs
      }
    }

    if (ring.current) {
      const mine = p === game.human
      ring.current.visible = p.human
      ring.current.material.color.set(mine ? '#ffe14d' : '#4fe3ff')
      ring.current.position.set(p.pos.x, 0.03, p.pos.z)
      ring.current.rotation.z += dt * 2
      const s = 1 + Math.sin(time * 6) * 0.06
      ring.current.scale.setScalar(s)
    }
    if (aura.current) {
      // a skill is active: a glowing ring in its rarity colour, pulsing at the player's feet
      const c = p.human ? game.auraOf(p) : ''
      aura.current.visible = !!c
      if (c) {
        aura.current.material.color.set(c)
        aura.current.position.set(p.pos.x, 0.035, p.pos.z)
        const k = (time * 1.6) % 1
        aura.current.scale.setScalar(0.85 + k * 0.55)
        aura.current.material.opacity = 0.85 * (1 - k)
        auraIn.current.visible = true
        auraIn.current.material.color.set(c)
        auraIn.current.position.set(p.pos.x, 0.034, p.pos.z)
      } else auraIn.current.visible = false
    }
    if (arrow.current) {
      arrow.current.visible = p.human && (p === game.human || game.state !== 'live')
      arrow.current.material.color.set(p === game.human ? '#ffe14d' : '#4fe3ff')
      arrow.current.position.set(p.pos.x, p.y + 2.45 + Math.sin(time * 5) * 0.08, p.pos.z)
      arrow.current.rotation.y += dt * 3
    }
  })

  return (
    <>
      <group ref={group}>
        <primitive object={model} />
      </group>
      <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.55, 0.72, 32, 1, 0, Math.PI * 1.7]} />
        <meshBasicMaterial color="#ffe14d" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh ref={aura} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.8, 0.95, 40]} />
        <meshBasicMaterial color="#ffb020" transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <mesh ref={auraIn} rotation-x={-Math.PI / 2} visible={false}>
        <circleGeometry args={[0.95, 40]} />
        <meshBasicMaterial color="#ffb020" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <mesh ref={arrow} rotation-x={Math.PI} visible={false}>
        <coneGeometry args={[0.13, 0.26, 4]} />
        <meshBasicMaterial color="#ffe14d" />
      </mesh>
    </>
  )
}

useGLTF.preload(ATHLETE_URL)
