import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { game } from '../game/match'

const LIFE = 0.45
// pooled expanding rings for big hits: flat on the sand for kills, camera-facing in the air for spikes
export function Shockwaves() {
  const pool = useMemo(() => Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide }))
    m.visible = false
    m.renderOrder = 6
    return m
  }), [])
  const group = useRef()
  useFrame(({ camera }) => {
    const shocks = game.shocks || []
    pool.forEach((m, i) => {
      const s = shocks[i]
      const age = s ? game.time - s.t0 : LIFE
      if (!s || age >= LIFE || age < 0 || game.state === 'replay') { m.visible = false; return }
      const k = age / LIFE
      const e = 1 - (1 - k) ** 3
      m.visible = true
      m.position.set(s.x, s.y, s.z)
      if (s.ground) m.rotation.set(-Math.PI / 2, 0, 0)
      else m.quaternion.copy(camera.quaternion)
      m.scale.setScalar(0.2 + e * s.size)
      m.material.color.set(s.color)
      m.material.opacity = (1 - k) * 0.9
    })
  })
  return <group ref={group}>{pool.map((m, i) => <primitive key={i} object={m} />)}</group>
}
