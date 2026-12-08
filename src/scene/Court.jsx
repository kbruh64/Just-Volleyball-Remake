import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { COURT, NET } from '../game/constants'
import { game } from '../game/match'
import { toonify, gradientMap, INK } from './toon'

function netTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  g.clearRect(0, 0, 64, 64)
  g.strokeStyle = '#15131f'
  g.lineWidth = 5
  g.strokeRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set((NET.hw * 2) / 0.1, (NET.top - NET.bottom) / 0.1)
  t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Lines() {
  const w = 0.09
  const color = '#1a55e0'
  const segs = [
    [0, -COURT.hw, COURT.hl * 2 + w, w], // side lines (along x)
    [0, COURT.hw, COURT.hl * 2 + w, w],
  ]
  return (
    <group position-y={0.012}>
      {segs.map(([x, z, lx, lz], i) => (
        <mesh key={i} position={[x, 0, z]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[lx, lz]} />
          <meshToonMaterial color={color} gradientMap={gradientMap} />
        </mesh>
      ))}
      {[-COURT.hl, COURT.hl].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[w, COURT.hw * 2 + w]} />
          <meshToonMaterial color={color} gradientMap={gradientMap} />
        </mesh>
      ))}
      {[-COURT.hl, COURT.hl].flatMap((x) => [-COURT.hw, COURT.hw].map((z) => (
        <mesh key={`${x}${z}`} position={[x, 0.01, z]}>
          <cylinderGeometry args={[0.07, 0.07, 0.03, 10]} />
          <meshToonMaterial color="#ffd23f" gradientMap={gradientMap} />
        </mesh>
      )))}
    </group>
  )
}

function Post({ z }) {
  const { scene } = useGLTF('models/netpost.glb')
  const m = useMemo(() => {
    const c = scene.clone(true)
    return toonify(c, { thickness: 0.025 })
  }, [scene])
  return <primitive object={m} position={[0, 0, z]} rotation-y={z > 0 ? Math.PI : 0} />
}

export function Court() {
  const tex = useMemo(netTexture, [])
  const netH = NET.top - NET.bottom
  return (
    <group>
      {/* sand floor collider */}
      <RigidBody type="fixed" userData={{ type: 'ground' }} colliders={false}>
        <CuboidCollider args={[80, 0.5, 80]} position={[0, -0.5, 0]} restitution={0.05} friction={1.2} />
      </RigidBody>

      {/* net: soft, absorbs the ball */}
      <RigidBody type="fixed" userData={{ type: 'net' }} colliders={false}>
        <CuboidCollider args={[0.03, netH / 2, NET.hw]} position={[0, NET.bottom + netH / 2, 0]} restitution={0} friction={2} />
      </RigidBody>
      <RigidBody type="fixed" userData={{ type: 'pole' }} colliders={false}>
        <CylinderCollider args={[1.5, 0.07]} position={[0, 1.2, NET.postZ]} />
        <CylinderCollider args={[1.5, 0.07]} position={[0, 1.2, -NET.postZ]} />
      </RigidBody>

      <mesh position={[0, NET.bottom + netH / 2, 0]} rotation-y={Math.PI / 2} castShadow>
        <planeGeometry args={[NET.hw * 2, netH]} />
        <meshBasicMaterial map={tex} transparent alphaTest={0.3} side={THREE.DoubleSide} color="#ffffff" />
      </mesh>
      {/* tapes */}
      <mesh position={[0, NET.top - 0.035, 0]} castShadow>
        <boxGeometry args={[0.03, 0.07, NET.hw * 2]} />
        <meshToonMaterial color="#ffffff" gradientMap={gradientMap} />
      </mesh>
      <mesh position={[0, NET.top - 0.035, 0]}>
        <boxGeometry args={[0.05, 0.1, NET.hw * 2 + 0.02]} />
        <meshBasicMaterial color={INK} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, NET.bottom + 0.025, 0]}>
        <boxGeometry args={[0.025, 0.05, NET.hw * 2]} />
        <meshToonMaterial color="#ffffff" gradientMap={gradientMap} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          {/* side bands */}
          <mesh position={[0, NET.bottom + netH / 2, s * NET.antennaZ]}>
            <boxGeometry args={[0.035, netH, 0.05]} />
            <meshToonMaterial color="#ffffff" gradientMap={gradientMap} />
          </mesh>
          {/* antenna */}
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[0, NET.top - 0.4 + i * 0.1 + 0.05, s * NET.antennaZ]}>
              <cylinderGeometry args={[0.012, 0.012, 0.1, 6]} />
              <meshToonMaterial color={i % 2 ? '#ffffff' : '#ff2a2a'} gradientMap={gradientMap} />
            </mesh>
          ))}
          {/* tension ropes */}
          <mesh position={[0, NET.top - 0.03, s * (NET.hw + 0.1)]}>
            <boxGeometry args={[0.015, 0.015, 0.25]} />
            <meshBasicMaterial color={INK} />
          </mesh>
          <Post z={s * NET.postZ} />
        </group>
      ))}
      <Lines />
    </group>
  )
}

/** Invisible kinematic block colliders that the match lifts above the net when a player jumps to block. */
export function BlockHands() {
  return game.players.map((p) => <Hand key={p.id} id={p.id} />)
}

function Hand({ id }) {
  const rb = useRef()
  useEffect(() => { game.attachHands(id, rb.current) }, [id])
  return (
    <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[0, -20 - id, 0]} userData={{ type: 'hands', id }}>
      <CuboidCollider args={[0.1, 0.32, 0.42]} restitution={0.7} friction={0.3} />
    </RigidBody>
  )
}

useGLTF.preload('models/netpost.glb')
