import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { RigidBody, BallCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { BALL_R, BALLS } from '../game/constants'
import { useGame } from '../store'
import { punch } from './toon'
import { game } from '../game/match'
import { toonify } from './toon'

export function Ball() {
  const rb = useRef()
  const { scene } = useGLTF('models/ball.glb')
  const model = useMemo(() => {
    const m = scene.clone(true)
    toonify(m, { thickness: 0.08 })
    m.scale.setScalar(BALL_R)
    return m
  }, [scene])

  useEffect(() => {
    game.attachBall(rb.current)
  }, [])

  // squash on every touch
  const sq = useRef({ last: -10, k: 0 })
  useFrame((_, dt) => {
    const q = sq.current
    if (game.lastContactT !== q.last) { if (game.lastContactT > q.last) q.k = 1; q.last = game.lastContactT }
    q.k = Math.max(0, q.k - dt * 7)
    const w = Math.sin(q.k * Math.PI) * 0.28 * q.k
    model.scale.set(BALL_R * (1 + w), BALL_R * (1 - w), BALL_R * (1 + w))
  })

  // ball designs from the customize screen
  const style = useGame((st) => st.ball)
  useEffect(() => {
    const pal = BALLS[style] || BALLS.classic
    model.traverse((o) => {
      if (o.isMesh && !o.userData.isOutline && pal[o.material.name]) o.material.color.copy(punch(pal[o.material.name]))
    })
  }, [style, model])

  return (
    <RigidBody
      ref={rb}
      colliders={false}
      position={[-9, 1.2, -1.6]}
      ccd
      linearDamping={0}
      angularDamping={0.4}
      userData={{ type: 'ball' }}
      onCollisionEnter={({ other }) => {
        const ud = other.rigidBodyObject?.userData || {}
        game.onBallHit(ud.type, ud)
      }}
    >
      <BallCollider args={[BALL_R]} restitution={0.62} friction={0.7} density={0.8} />
      <primitive object={model} />
    </RigidBody>
  )
}

/** Blob shadow + motion trail, both read straight from the match state each frame. */
export function BallExtras() {
  const shadow = useRef()
  const trail = useRef()
  const N = 18
  const hist = useMemo(() => Array.from({ length: N }, () => new THREE.Vector3()), [])
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3))
    const alpha = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) { alpha[i * 2] = alpha[i * 2 + 1] = (1 - i / (N - 1)) ** 1.5 }
    g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1))
    const idx = []
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    g.setIndex(idx)
    return g
  }, [])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uOpacity; uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor, vA * uOpacity); }',
  }), [])
  const side = new THREE.Vector3()
  const toCam = new THREE.Vector3()

  useFrame(({ camera }) => {
    const b = game.ball
    if (!b) return
    const t = b.translation()
    if (shadow.current) {
      const h = Math.max(0, t.y)
      shadow.current.position.set(t.x, 0.025, t.z)
      const s = 0.9 + h * 0.08
      shadow.current.scale.setScalar(s)
      shadow.current.material.opacity = Math.max(0.08, 0.42 - h * 0.035)
    }
    // ribbon trail
    for (let i = N - 1; i > 0; i--) hist[i].copy(hist[i - 1])
    hist[0].set(t.x, t.y, t.z)
    // the ball teleports when a replay starts or ends: restart the ribbon instead of streaking across the court
    if ((game.state === 'replay') !== trail.wasReplay) { trail.wasReplay = game.state === 'replay'; for (const h of hist) h.copy(hist[0]) }
    const pos = geo.attributes.position.array
    for (let i = 0; i < N; i++) {
      const a = hist[i], nb = hist[Math.min(N - 1, i + 1)]
      side.subVectors(a, nb)
      toCam.subVectors(camera.position, a)
      side.cross(toCam).normalize().multiplyScalar(BALL_R * (game.state === 'replay' ? 1.3 : 0.85) * (1 - i / N))
      pos[i * 6] = a.x + side.x; pos[i * 6 + 1] = a.y + side.y; pos[i * 6 + 2] = a.z + side.z
      pos[i * 6 + 3] = a.x - side.x; pos[i * 6 + 4] = a.y - side.y; pos[i * 6 + 5] = a.z - side.z
    }
    geo.attributes.position.needsUpdate = true
    geo.computeBoundingSphere()
    const v = game.state === 'replay' ? game.ballVel : b.linvel()
    const speed = Math.hypot(v.x, v.y, v.z)
    const onFire = !!game.rally?.fire
    mat.uniforms.uColor.value.set(onFire ? '#ff6a1a' : '#ffffff')
    // in replays the trail is always on, so the ball's whole path reads in slow motion
    const rp = game.state === 'replay'
    mat.uniforms.uOpacity.value = onFire ? 0.95 : Math.max(rp ? 0.55 : 0, THREE.MathUtils.clamp((speed - 9) / 10, 0, 0.75))
  })

  return (
    <>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} renderOrder={1}>
        <circleGeometry args={[BALL_R * 1.1, 24]} />
        <meshBasicMaterial color="#5a3a14" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <mesh ref={trail} geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />
    </>
  )
}

useGLTF.preload('models/ball.glb')
