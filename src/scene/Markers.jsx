import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { game } from '../game/match'
import { input } from '../game/input'

/** Landing ring where the ball will come down, and the "jump here" pad for your spike. */
export function Markers() {
  const land = useRef()
  const landInner = useRef()
  const spike = useRef()
  const spikeFill = useRef()
  const cueTarget = useRef()
  const cueRing = useRef()
  const charge = useRef()
  const aim = useRef()

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const L = game.markers.landing
    const showLand = L && !game.demo
    if (land.current) {
      land.current.visible = !!showLand
      if (showLand) {
        land.current.position.set(L.x, 0.03, L.z)
        const s = 0.8 + Math.min(L.t, 1.5) * 0.4
        land.current.scale.setScalar(s)
        land.current.rotation.z = t * 1.5
        land.current.material.color.set(L.team === 0 ? '#ffe14d' : '#ff6b5a')
        land.current.material.opacity = L.team === 0 ? 0.85 : 0.45
        landInner.current.position.set(L.x, 0.031, L.z)
        landInner.current.material.color.copy(land.current.material.color)
        landInner.current.material.opacity = land.current.material.opacity * 0.35
        landInner.current.visible = true
      } else landInner.current.visible = false
    }
    // timing cue: the outer ring closes onto the target ring - press when they meet
    const C = game.markers.cue
    if (cueRing.current) {
      const show = !!C && !game.demo
      cueRing.current.visible = show
      cueTarget.current.visible = show
      if (show) {
        const k = Math.max(0, C.rem)
        const now = Math.abs(C.rem) < 0.07
        cueTarget.current.position.set(C.x, 0.04, C.z)
        cueRing.current.position.set(C.x, 0.041, C.z)
        cueRing.current.scale.setScalar(1 + k * 2.6)
        cueRing.current.material.color.set(now ? '#3dff7a' : C.rem < 0 ? '#ff5a4e' : '#ffffff')
        cueRing.current.material.opacity = Math.min(1, 0.35 + (1 - Math.min(k, 1)) * 0.65)
        cueTarget.current.material.color.set(now ? '#3dff7a' : '#ffe14d')
        cueTarget.current.scale.setScalar(now ? 1.12 : 1)
      }
    }
    // charge-up glow under the player
    const ch = game.markers.charge || 0
    if (charge.current) {
      const h = game.human
      charge.current.visible = ch > 0 && !!h
      if (ch > 0 && h) {
        charge.current.position.set(h.pos.x, 0.045, h.pos.z)
        const full = ch >= 1
        charge.current.scale.setScalar(0.6 + ch * 0.9 + (full ? Math.sin(t * 40) * 0.06 : 0))
        charge.current.material.color.setHSL(0.15 - ch * 0.15, 1, full ? 0.6 : 0.5)
        charge.current.material.opacity = 0.35 + ch * 0.5
      }
    }
    // mouse aim reticle on the opponent's court
    if (aim.current) {
      const h = game.human
      const show = !game.demo && h && input.aim.valid && input.mouseActive() && (game.state === 'live' || game.state === 'serve')
      aim.current.visible = !!show
      if (show) {
        const d = h.dir
        const x = Math.min(Math.max(input.aim.x, d > 0 ? 1.2 : -7.6), d > 0 ? 7.6 : -1.2)
        const z = Math.min(Math.max(input.aim.z, -3.7), 3.7)
        aim.current.position.set(x, 0.05, z)
        aim.current.rotation.z = t * 0.8
        aim.current.scale.setScalar(1 + Math.sin(t * 6) * 0.06)
      }
    }
    const S = game.markers.spike
    if (spike.current) {
      spike.current.visible = !!S
      spikeFill.current.visible = !!S
      if (S) {
        spike.current.position.set(S.x, 0.035, S.z)
        spikeFill.current.position.set(S.x, 0.034, S.z)
        const ready = game.markers.spikeReady
        const col = ready ? '#3dff7a' : '#ffffff'
        spike.current.material.color.set(col)
        spikeFill.current.material.color.set(col)
        spikeFill.current.material.opacity = ready ? 0.45 + Math.sin(t * 30) * 0.2 : 0.15
        spike.current.scale.setScalar(ready ? 1.15 : 1)
      }
    }
  })

  return (
    <>
      <mesh ref={land} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <ringGeometry args={[0.32, 0.42, 6]} />
        <meshBasicMaterial transparent depthWrite={false} />
      </mesh>
      <mesh ref={landInner} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <circleGeometry args={[0.3, 24]} />
        <meshBasicMaterial transparent depthWrite={false} />
      </mesh>
      <mesh ref={spike} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <ringGeometry args={[0.5, 0.6, 40]} />
        <meshBasicMaterial transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh ref={cueTarget} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
        <ringGeometry args={[0.62, 0.7, 48]} />
        <meshBasicMaterial transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <mesh ref={cueRing} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
        <ringGeometry args={[0.6, 0.68, 48]} />
        <meshBasicMaterial transparent depthWrite={false} />
      </mesh>
      <mesh ref={charge} rotation-x={-Math.PI / 2} visible={false} renderOrder={4}>
        <circleGeometry args={[0.8, 40]} />
        <meshBasicMaterial transparent depthWrite={false} />
      </mesh>
      <group ref={aim} rotation-x={-Math.PI / 2} visible={false} renderOrder={5}>
        <mesh><ringGeometry args={[0.36, 0.46, 32]} /><meshBasicMaterial color="#ff4fa3" transparent opacity={0.95} depthWrite={false} /></mesh>
        <mesh><planeGeometry args={[0.9, 0.08]} /><meshBasicMaterial color="#ff4fa3" transparent opacity={0.95} depthWrite={false} /></mesh>
        <mesh rotation-z={Math.PI / 2}><planeGeometry args={[0.9, 0.08]} /><meshBasicMaterial color="#ff4fa3" transparent opacity={0.95} depthWrite={false} /></mesh>
      </group>
      <mesh ref={spikeFill} rotation-x={-Math.PI / 2} visible={false} renderOrder={3}>
        <circleGeometry args={[0.5, 40]} />
        <meshBasicMaterial transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </>
  )
}
