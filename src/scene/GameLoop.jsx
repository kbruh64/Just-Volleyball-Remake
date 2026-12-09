import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { game } from '../game/match'
import { net } from '../net/net'
import { input } from '../game/input'
import { useGame } from '../store'

const _v = new THREE.Vector3()
const _ray = new THREE.Raycaster()
const _ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const _hit = new THREE.Vector3()
const _w = new THREE.Vector3()
const _bl = new THREE.Vector3()

/** Runs the match simulation, handles pause/hit-stop and drives the broadcast camera. */
export function GameLoop() {
  const look = useRef(new THREE.Vector3(1, 1, 0))
  const camPos = useRef(new THREE.Vector3(-17, 8.5, 0))
  const acc = useRef(0)
  const celebrating = useRef(false)
  const replayCam = useRef(false)
  const shot = useRef({ focus: -2, side: 1, n: 0 })
  const { step } = useRapier()
  const STEP = 1 / 60
  const baseFov = useRef(42)

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    input.poll()
    const s = useGame.getState()

    if (s.screen === 'playing' && input.pressed('camera')) {
      s.setSetting('camMode', s.camMode === 'follow' ? 'broadcast' : 'follow')
    }
    // mouse aim: project the cursor onto the court
    _ray.setFromCamera(state.pointer, state.camera)
    input.aim.valid = !!_ray.ray.intersectPlane(_ground, _hit)
    if (input.aim.valid) { input.aim.x = _hit.x; input.aim.z = _hit.z }

    if (s.screen === 'playing' && input.pressed('pause')) {
      useGame.setState({ screen: 'paused' })
    } else if (s.screen === 'paused' && input.pressed('pause')) {
      useGame.setState({ screen: 'playing' })
    }

    const guest = net.role === 'guest' && net.status === 'playing'
    const running = !guest && (s.screen === 'playing' || s.screen === 'title' || s.screen === 'custom' || s.screen === 'skills' || s.screen === 'over' || s.screen === 'online' ||
      (s.screen === 'paused' && net.role === 'host' && !!net.conn))
    let ran = false
    if (guest) {
      // online guest: the host simulates, we send controls and show its snapshots
      net.guestFrame()
      step(STEP) // moves the puppet ball to its snapshot position
    }
    if (running) {
      let speed = s.screen === 'playing' ? ({ chill: 0.8, normal: 1, turbo: 1.15 }[s.speed] || 1) : 1
      // slow-motion beat on big moments (ramps back to full speed)
      if (game.slowmo > 0) {
        game.slowmo = Math.max(0, game.slowmo - rawDt)
        speed *= 0.3 + 0.7 * Math.max(0, 1 - game.slowmo / 0.35) ** 2
      }
      acc.current = Math.min(acc.current + Math.min(rawDt, 0.25) * speed, 0.25)
      while (acc.current >= STEP) {
        acc.current -= STEP
        if (game.hitstop > 0) {
          game.hitstop -= STEP // hit-stop: freeze the world for a few frames on big hits
          continue
        }
        game.update(STEP)
        input.endFrame() // presses are consumed by the first substep (and kept through hit-stop)
        net.remoteInput.endFrame()
        ran = true
        step(STEP)
        if (game.state !== 'replay') game.replay.record()
      }
    }
    if (s.screen === 'playing' && game.state === 'over') useGame.setState({ screen: 'over' })
    if (!running || ran) input.endFrame()
    net.hostFrame(rawDt)

    // camera
    const cam = state.camera
    const b = game.ballPos
    // a guest playing the far team sees the court from the other end: work in "my side" space, mirror at the end
    const F = game.viewFlip ? -1 : 1
    const mir = (v) => { v.x *= F; v.z *= F; return v }
    const t = state.clock.elapsedTime
    if (s.screen === 'title' || s.screen === 'skills') {
      const a = t * 0.06
      camPos.current.set(Math.cos(a) * -19, 7 + Math.sin(t * 0.2) * 1.2, Math.sin(a) * 12)
      look.current.lerp(new THREE.Vector3(0, 1.2, 0), 0.05)
    } else if (game.state === 'replay') {
      // replay director: a hero shot on whoever is about to play the ball, low and close, then a chase cam
      // that rides the ball into the sand. A new subject is a hard cut, like a real broadcast.
      const first = !replayCam.current
      replayCam.current = true
      celebrating.current = true
      const sh = shot.current
      const focus = game.replayFocus ?? -1
      const zoom = game.replayZoom || 0
      const cut = first || focus !== sh.focus
      if (cut) { sh.focus = focus; sh.n++; sh.side = sh.n % 2 ? 1 : -1 }
      const by = Math.min(Math.max(0.4, b.y), 6)
      _bl.set(THREE.MathUtils.clamp(b.x, -11, 11), by, THREE.MathUtils.clamp(b.z, -7, 7))
      const p = focus >= 0 ? game.players[focus] : null
      if (p) {
        const fx = Math.sin(p.facing), fz = Math.cos(p.facing)
        // side-on to the player, a little in front of them, orbiting slowly; closer as the move lands
        const orbit = game.stateT * 0.12 * sh.side
        const px = fz * sh.side, pz = -fx * sh.side
        const ox = px * Math.cos(orbit) - pz * Math.sin(orbit), oz = px * Math.sin(orbit) + pz * Math.cos(orbit)
        const dist = 4.6 - zoom * 1.1
        const target = _v.set(p.pos.x + ox * dist + fx * 1.6, Math.max(0.6, p.y + 1.0), p.pos.z + oz * dist + fz * 1.6)
        // stay on the player's side of the net so it never fills the frame
        const sideX = p.pos.x < 0 ? -1 : 1
        target.x = sideX * Math.max(0.6, target.x * sideX)
        if (cut) camPos.current.copy(target)
        else camPos.current.lerp(target, 1 - Math.exp(-8 * dt))
        // look between the chest and the ball, so the touch is in frame
        const w = 0.3 - zoom * 0.12
        // lean toward the ball, but never so far up that the player drops out of the bottom of the frame
        const lookT = _w.set(p.pos.x + (_bl.x - p.pos.x) * w, p.y + 1.45 + THREE.MathUtils.clamp((_bl.y - p.y - 1.45) * w, -0.6, 0.45), p.pos.z + (_bl.z - p.pos.z) * w)
        if (cut) look.current.copy(lookT)
        else look.current.lerp(lookT, 1 - Math.exp(-12 * dt))
      } else {
        // chase: behind the ball's flight, a bit to the side and above
        const v = game.ballVel
        const hv = Math.hypot(v.x, v.z) || 1
        const dx = v.x / hv, dz = v.z / hv
        const target = _v.set(_bl.x - dx * 3.8 + dz * 1.5 * sh.side, Math.max(0.9, by + 1.3), _bl.z - dz * 3.8 - dx * 1.5 * sh.side)
        if (cut) camPos.current.copy(target)
        else camPos.current.lerp(target, 1 - Math.exp(-4 * dt))
        const lookT = _w.set(_bl.x + dx * 1.5, Math.max(0.3, by - 0.3), _bl.z + dz * 1.5)
        if (cut) look.current.copy(lookT)
        else look.current.lerp(lookT, 1 - Math.exp(-7 * dt))
      }
    } else if (game.state === 'dead' && game.stateT > 0.45 && game.stateT < 2.0 && game.rallyWinner !== undefined) {
      // celebration close-up on the team that won the point (from the net side, so we see their faces)
      const [p1, p2] = game.teams[game.rallyWinner]
      const mx = (p1.pos.x + p2.pos.x) / 2, mz = (p1.pos.z + p2.pos.z) / 2
      const d = game.rallyWinner === 0 ? 1 : -1
      const spread = Math.hypot(p1.pos.x - p2.pos.x, p1.pos.z - p2.pos.z)
      const dist = 5.5 + spread * 0.55
      // hard cut in, then a slow push
      const cut = !celebrating.current
      celebrating.current = true
      if (cut) camPos.current.set(mx + d * (dist + 1.6), 4.9, mz * 0.6 + 1.0)
      else camPos.current.lerp(_v.set(mx + d * dist, 4.2, mz * 0.6 + 1.0), 1 - Math.exp(-1.2 * dt))
      look.current.lerp(_v.set(mx, 1.15, mz), cut ? 1 : 1 - Math.exp(-5 * dt))
    } else if (s.camMode === 'follow' && s.screen !== 'title' && s.screen !== 'custom' && game.human && !game.demo) {
      // chase cam: sits behind your player, leans toward the ball
      replayCam.current = false
      if (celebrating.current) {
        celebrating.current = false
        const h0 = game.human
        camPos.current.copy(mir(_v.set(Math.max(-17, F * h0.pos.x - 7.5), 4.3, F * h0.pos.z * 0.7)))
        look.current.copy(mir(_v.set(F * h0.pos.x + 5, 1.2, F * h0.pos.z * 0.5)))
      }
      const h = game.human
      const hz = F * h.pos.z
      const bx = THREE.MathUtils.clamp(F * b.x, -12, 10), bz = THREE.MathUtils.clamp(F * b.z, -6, 6)
      const px = THREE.MathUtils.clamp(F * h.pos.x, -10, -0.5)
      camPos.current.lerp(mir(_v.set(Math.max(-17.5, px - 7.2), 4.2 + Math.max(0, b.y - 4) * 0.15, hz * 0.7 + bz * 0.12)), 1 - Math.exp(-3.2 * dt))
      look.current.lerp(mir(_v.set(px + 4.2 + (bx - px) * 0.25, 1.0 + Math.min(Math.max(0, b.y - 1), 5) * 0.18, hz * 0.45 + bz * 0.3)), 1 - Math.exp(-4.5 * dt))
    } else {
      replayCam.current = false
      if (celebrating.current) {
        // cut back to the broadcast view
        celebrating.current = false
        camPos.current.copy(mir(_v.set(-17.5, 8.2, 0)))
        look.current.copy(mir(_v.set(1, 1.2, 0)))
      }
      const bz = THREE.MathUtils.clamp(F * b.z, -6, 6)
      const bx = THREE.MathUtils.clamp(F * b.x, -12, 10)
      camPos.current.lerp(mir(new THREE.Vector3(-17.5 + Math.min(0, bx + 4) * 0.25, 8.2, bz * 0.3)), 1 - Math.exp(-2.2 * dt))
      look.current.lerp(mir(new THREE.Vector3(1 + bx * 0.12, 1.2 + Math.max(0, b.y - 3) * 0.12, bz * 0.38)), 1 - Math.exp(-3 * dt))
    }
    if (import.meta.env.DEV && window.__camOverride) { // pose tests: park the camera
      camPos.current.set(...window.__camOverride.pos)
      look.current.set(...window.__camOverride.look)
    }
    const inReplay = game.state === 'replay'
    // replays zoom: a long lens, snapping tighter on each big move
    const wantFov = inReplay ? 42 - (game.replayZoom || 0) * 11
      : s.camMode === 'follow' && (s.screen === 'playing' || s.screen === 'paused') ? 55 : 42
    baseFov.current += (wantFov - baseFov.current) * (1 - Math.exp(-(inReplay ? 12 : 4) * dt))
    // camera kick: a quick punch-in on hard hits that springs back
    game.kick = Math.max(0, (game.kick || 0) - dt * 3.2)
    const kick = game.kick * game.kick
    const fov = baseFov.current - kick * 6
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix() }
    cam.position.copy(camPos.current)
    if (game.shake > 0) {
      const k = game.shake * 0.25
      cam.position.x += (Math.random() - 0.5) * k
      cam.position.y += (Math.random() - 0.5) * k
      cam.position.z += (Math.random() - 0.5) * k
    }
    cam.lookAt(look.current)
  })
  return null
}
