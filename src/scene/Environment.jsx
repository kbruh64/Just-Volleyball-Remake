import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { audio } from '../game/audio'
import { game } from '../game/match'
import { useGame } from '../store'
import { toonify, gradientMap, outlineMaterial, INK } from './toon'

const SUN = new THREE.Vector3(-40, 55, -60)

// ------------------------------------------------------------------ sky: flat cartoon gradient + puffy clouds
export const THEMES = {
  day: {
    label: 'Day', top: '#1e8bff', mid: '#5cc8ff', hor: '#c9f3ff', fog: '#c9f3ff', hemiSky: '#dff3ff', hemiGround: '#ffd9a0',
    hemiI: 1.15, sun: '#fff6e6', sunI: 2.4, shallow: '#33ebe0', deep: '#0573d9', cloud: '#ffffff', sand: '#ffffff', flood: 0, stars: 0,
  },
  sunset: {
    label: 'Sunset', top: '#40308f', mid: '#ff6f91', hor: '#ffc46b', fog: '#ffb88a', hemiSky: '#ffd0b5', hemiGround: '#9a5d7a',
    hemiI: 1.0, sun: '#ffb070', sunI: 2.3, shallow: '#ff9a7a', deep: '#5a3a8c', cloud: '#ffd6c0', sand: '#ffe0c8', flood: 0, stars: 0,
  },
  night: {
    label: 'Night', top: '#040820', mid: '#0d1a4a', hor: '#263a78', fog: '#141f4a', hemiSky: '#7d90e0', hemiGround: '#272040',
    hemiI: 0.7, sun: '#a9bfff', sunI: 0.6, shallow: '#16608a', deep: '#03123a', cloud: '#5f6fa3', sand: '#c6c8e8', flood: 1, stars: 1,
  },
}

function useTheme() {
  const court = useGame((s) => s.court)
  return THEMES[court] || THEMES.day
}

function SkyDome() {
  const th = useTheme()
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#1e8bff') },
      mid: { value: new THREE.Color('#5cc8ff') },
      horizon: { value: new THREE.Color('#c9f3ff') },
      stars: { value: 0 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform float stars; varying vec3 vP;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        float h = clamp(vP.y, 0.0, 1.0);
        // banded (posterized) gradient for the cartoon look
        float b = floor(h * 9.0) / 9.0;
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, b));
        c = mix(c, top, smoothstep(0.25, 0.8, b));
        // twinkly cartoon stars at night
        vec3 cell = floor(vP * 160.0);
        float st = step(0.996, hash(cell)) * smoothstep(0.08, 0.3, h);
        c = mix(c, vec3(1.0, 0.97, 0.85), st * stars);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }), [])
  mat.uniforms.top.value.set(th.top)
  mat.uniforms.mid.value.set(th.mid)
  mat.uniforms.horizon.value.set(th.hor)
  mat.uniforms.stars.value = th.stars
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[480, 32, 16]} />
    </mesh>
  )
}

function Clouds() {
  const th = useTheme()
  const g = useRef()
  const clouds = useMemo(() => {
    let seed = 3
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 11 }, (_, i) => {
      const a = -1.3 + (i / 10) * 2.6
      const r = 150 + rnd() * 90
      return {
        pos: [Math.cos(a) * r + 40, 38 + rnd() * 40, Math.sin(a) * r],
        scale: 7 + rnd() * 7,
        puffs: Array.from({ length: 5 }, (_, k) => [(k - 2) * 1.1 + rnd() * 0.4, rnd() * 0.6 + (k === 2 ? 0.7 : 0), rnd() * 0.6, 0.9 + rnd() * 0.6 - Math.abs(k - 2) * 0.15]),
      }
    })
  }, [])
  const mat = useMemo(() => new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap, fog: false }), [])
  const ink = useMemo(() => {
    const m = outlineMaterial(0.09).clone()
    m.fog = false
    m.onBeforeCompile = outlineMaterial(0.09).onBeforeCompile
    return m
  }, [])
  const geo = useMemo(() => new THREE.SphereGeometry(1, 16, 12), [])
  mat.color.set(th.cloud)
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.004 })
  return (
    <group ref={g}>
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} scale={c.scale}>
          {c.puffs.map(([x, y, z, s], k) => (
            <group key={k} position={[x, y, z]} scale={[s, s * 0.8, s]}>
              <mesh geometry={geo} material={mat} />
              <mesh geometry={geo} material={ink} />
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ sand
function sandTexture() {
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')
  g.fillStyle = '#ffe2a6'
  g.fillRect(0, 0, s, s)
  let seed = 1
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  // sparse cartoon speckles instead of noise
  for (let i = 0; i < 160; i++) {
    g.fillStyle = rnd() > 0.5 ? '#e9c27e' : '#fff3d0'
    const r = 1 + rnd() * 2
    g.beginPath()
    g.ellipse(rnd() * s, rnd() * s, r * 1.6, r, rnd() * 3, 0, Math.PI * 2)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(40, 75)
  t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Sand() {
  const th = useTheme()
  const tex = useMemo(sandTexture, [])
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow position={[-46, 0, 0]}>
      <planeGeometry args={[160, 300]} />
      <meshToonMaterial map={tex} gradientMap={gradientMap} color={th.sand} />
    </mesh>
  )
}

// ------------------------------------------------------------------ cartoon sea: hard colour bands, white foam stripes
function Ocean() {
  const mat = useRef()
  const shader = useMemo(() => ({
    uniforms: { uTime: { value: 0 }, uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() } },
    vertexShader: `
      uniform float uTime; varying vec3 vPos;
      void main(){
        vec3 p = position;
        p.z += sin(p.x*0.35 + uTime*1.2)*0.1 + sin(p.y*0.5 - uTime*0.9)*0.06;
        vec4 wp = modelMatrix * vec4(p,1.0); vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uShallow; uniform vec3 uDeep; varying vec3 vPos;
      void main(){
        float d = clamp((vPos.x - 30.0) / 70.0, 0.0, 1.0);
        float band = floor(d * 4.0) / 3.0;
        vec3 shallow = uShallow;
        vec3 deep = uDeep;
        vec3 col = mix(shallow, deep, band);
        // wobbly white foam lines rolling toward the beach
        float w = sin((vPos.x - 30.0) * 0.9 - uTime * 1.6 + sin(vPos.z * 0.25 + uTime) * 1.2);
        float foam = step(0.93, w) * (1.0 - smoothstep(0.0, 14.0, vPos.x - 30.0));
        float shore = 1.0 - step(1.2 + sin(vPos.z * 0.3 + uTime * 1.3) * 0.5, vPos.x - 30.0);
        // sparkles
        float sp = step(0.985, sin(vPos.x * 1.9 + uTime * 1.5) * sin(vPos.z * 1.3 - uTime * 1.2));
        col = mix(col, vec3(1.0), max(max(foam, shore), sp * 0.9));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }), [])
  const th = useTheme()
  shader.uniforms.uShallow.value.set(th.shallow).convertSRGBToLinear()
  shader.uniforms.uDeep.value.set(th.deep).convertSRGBToLinear()
  useFrame((_, dt) => { if (mat.current) mat.current.uniforms.uTime.value += dt })
  return (
    <mesh rotation-x={-Math.PI / 2} position={[100, 0.12, 0]}>
      <planeGeometry args={[140, 300, 70, 120]} />
      <shaderMaterial ref={mat} args={[shader]} />
    </mesh>
  )
}

function Islands() {
  const geo = useMemo(() => new THREE.ConeGeometry(1, 1, 9), [])
  return (
    <group>
      {[[150, -60, 22, 11], [175, 30, 32, 15], [140, 85, 16, 8]].map(([x, z, r, h], i) => (
        <group key={i} position={[x, h / 2 - 2, z]} scale={[r, h, r * 1.4]}>
          <mesh geometry={geo}>
            <meshToonMaterial color={i === 1 ? '#2fbf71' : '#4fd889'} gradientMap={gradientMap} />
          </mesh>
          <mesh geometry={geo} material={outlineMaterial(0.04)} />
        </group>
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ Blender props
const OPEN_SHELLS = /PalmLeaf|UmbStripe|Board/
function Prop({ url, position, rotation = [0, 0, 0], scale = 1 }) {
  const { scene } = useGLTF(url)
  const m = useMemo(() => toonify(scene.clone(true), {
    thickness: 0.03,
    skip: (o) => OPEN_SHELLS.test(o.material?.name || ''),
  }), [scene])
  return <primitive object={m} position={position} rotation={rotation} scale={scale} />
}

function Props() {
  return (
    <group>
      {[[-16, -10, 0.2], [-19, 7, 2.5], [-6, -12, 4], [6, -13, 1.2], [18, -9, 3.3], [21, 8, 5], [-13, 13, 1.8], [12, 14, 0.4]].map(([x, z, r], i) => (
        <Prop key={`p${i}`} url="models/palm.glb" position={[x, 0, z]} rotation={[0, r, 0]} scale={1 + (i % 3) * 0.12} />
      ))}
      {[[-11, -8.5], [10, -9], [-3, -10.5]].map(([x, z], i) => (
        <Prop key={`u${i}`} url="models/umbrella.glb" position={[x, 0, z]} rotation={[0.08, i, 0.05]} />
      ))}
      <Prop url="models/refstand.glb" position={[0, 0, -6.1]} />
      <Prop url="models/surfboard.glb" position={[-12.5, -0.3, -7.2]} rotation={[0.12, 0.6, -0.1]} />
      <Prop url="models/surfboard.glb" position={[13.2, -0.3, -7.5]} rotation={[0.1, -0.4, 0.12]} />
      <Prop url="models/cooler.glb" position={[-10.4, 0, -7.6]} rotation={[0, 0.5, 0]} />
      <Prop url="models/cooler.glb" position={[9.5, 0, -8.2]} rotation={[0, -0.3, 0]} />
      {[[-8.5, -9.8, '#ffd23f'], [7.6, -10.6, '#2fb8ff'], [-1.5, -12, '#ff5fa8']].map(([x, z, c], i) => (
        <mesh key={`t${i}`} position={[x, 0.015, z]} rotation={[-Math.PI / 2, 0, 0.3 * i]} receiveShadow>
          <planeGeometry args={[1, 2]} />
          <meshToonMaterial color={c} gradientMap={gradientMap} />
        </mesh>
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ crowd: instanced toon fans with ink outlines, bouncing on the beat
function Crowd() {
  const rows = 4
  const perRow = 34
  const body = useRef()
  const head = useRef()
  const bodyInk = useRef()
  const headInk = useRef()
  const fans = useMemo(() => {
    const list = []
    const shirts = ['#ff4a3d', '#14c9b5', '#ffd21f', '#ffffff', '#3a6bff', '#ff6fb5', '#7be03a', '#ff9a1f']
    const skins = ['#f6c48a', '#c98a52', '#8a5430', '#e6ad6c', '#ffd9a8']
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < perRow; i++) {
        if ((i * 7 + r * 3) % 11 === 0) continue
        list.push({
          x: -15 + i * 0.9 + (r % 2) * 0.45,
          z: 10.2 + r * 0.95,
          y: 0.45 + r * 0.5,
          shirt: new THREE.Color(shirts[(i * 3 + r * 5) % shirts.length]),
          skin: new THREE.Color(skins[(i + r * 2) % skins.length]),
          phase: Math.random() * Math.PI * 2,
          energy: 0.5 + Math.random() * 0.5,
        })
      }
    }
    return list
  }, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const init = useRef(false)
  const bodyGeo = useMemo(() => new THREE.CapsuleGeometry(0.2, 0.4, 4, 10), [])
  const headGeo = useMemo(() => new THREE.SphereGeometry(0.17, 12, 10), [])

  useFrame((state) => {
    const meshes = [body.current, head.current, bodyInk.current, headInk.current]
    if (meshes.some((m) => !m)) return
    if (!init.current) {
      fans.forEach((f, i) => { body.current.setColorAt(i, f.shirt); head.current.setColorAt(i, f.skin) })
      body.current.instanceColor.needsUpdate = true
      head.current.instanceColor.needsUpdate = true
      init.current = true
    }
    const t = state.clock.elapsedTime
    const beat = audio.beatPulse()
    const hype = game.hype
    fans.forEach((f, i) => {
      const bob = beat * 0.06 * f.energy + Math.max(0, Math.sin(t * 11 + f.phase)) * hype * 0.5 * f.energy
      dummy.position.set(f.x, f.y + 0.35 + bob, f.z)
      dummy.rotation.set(0, Math.PI, Math.sin(t * 2 + f.phase) * 0.06)
      dummy.updateMatrix()
      body.current.setMatrixAt(i, dummy.matrix)
      bodyInk.current.setMatrixAt(i, dummy.matrix)
      dummy.position.y += 0.5
      dummy.updateMatrix()
      head.current.setMatrixAt(i, dummy.matrix)
      headInk.current.setMatrixAt(i, dummy.matrix)
    })
    for (const m of meshes) m.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {Array.from({ length: rows }, (_, r) => (
        <group key={r}>
          <mesh position={[0, 0.2 + r * 0.5, 10.2 + r * 0.95]} receiveShadow castShadow>
            <boxGeometry args={[32, 0.4, 0.9]} />
            <meshToonMaterial color={r % 2 ? '#e8ecf5' : '#c9d2e3'} gradientMap={gradientMap} />
          </mesh>
          <mesh position={[0, r * 0.25, 10.2 + r * 0.95]}>
            <boxGeometry args={[32, r * 0.5 + 0.01, 0.9]} />
            <meshToonMaterial color="#8f9bb3" gradientMap={gradientMap} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={body} args={[bodyGeo, null, fans.length]} castShadow>
        <meshToonMaterial gradientMap={gradientMap} />
      </instancedMesh>
      <instancedMesh ref={head} args={[headGeo, null, fans.length]}>
        <meshToonMaterial gradientMap={gradientMap} />
      </instancedMesh>
      <instancedMesh ref={bodyInk} args={[bodyGeo, outlineMaterial(0.03), fans.length]} />
      <instancedMesh ref={headInk} args={[headGeo, outlineMaterial(0.03), fans.length]} />
      {/* ad board */}
      <mesh position={[0, 0.45, 9.55]}>
        <boxGeometry args={[30, 0.9, 0.08]} />
        <meshToonMaterial color="#1a55e0" gradientMap={gradientMap} />
      </mesh>
      <mesh position={[0, 0.45, 9.55]}>
        <boxGeometry args={[30.08, 0.98, 0.1]} />
        <meshBasicMaterial color={INK} side={THREE.BackSide} />
      </mesh>
    </group>
  )
}

function Gulls() {
  const g = useRef()
  useFrame((state) => {
    const t = state.clock.elapsedTime
    g.current?.children.forEach((b, i) => {
      const a = t * (0.15 + i * 0.03) + i * 2
      b.position.set(20 + Math.cos(a) * (14 + i * 3), 14 + i * 1.5 + Math.sin(t * 0.7 + i) * 0.6, Math.sin(a) * (18 + i * 2))
      b.rotation.y = -a
      const flap = Math.sin(t * 7 + i) * 0.5
      b.children[0].rotation.z = flap
      b.children[1].rotation.z = -flap
    })
  })
  return (
    <group ref={g}>
      {Array.from({ length: 4 }, (_, i) => (
        <group key={i}>
          <mesh position={[0.35, 0, 0]}><boxGeometry args={[0.7, 0.05, 0.2]} /><meshBasicMaterial color="#ffffff" /></mesh>
          <mesh position={[-0.35, 0, 0]}><boxGeometry args={[0.7, 0.05, 0.2]} /><meshBasicMaterial color="#ffffff" /></mesh>
        </group>
      ))}
    </group>
  )
}

function Floodlights() {
  const spots = [[-10, -7.5], [10, -7.5], [-10, 7.5], [10, 7.5]]
  return (
    <>
      {spots.map(([x, z], i) => (
        <group key={i}>
          <pointLight position={[x * 0.85, 9, z * 0.85]} intensity={70} distance={34} decay={1.4} color="#fff4d6" />
          <mesh position={[x, 4.5, z]}>
            <cylinderGeometry args={[0.12, 0.16, 9, 8]} />
            <meshToonMaterial color="#8f9bb3" gradientMap={gradientMap} />
          </mesh>
          <mesh position={[x, 9.1, z]}>
            <boxGeometry args={[1.4, 0.7, 0.4]} />
            <meshBasicMaterial color="#fffbe0" />
          </mesh>
        </group>
      ))}
    </>
  )
}

export function Environment() {
  const th = useTheme()
  return (
    <>
      <SkyDome />
      <Clouds />
      <fog attach="fog" args={[th.fog, 90, 260]} key={'fog' + th.label} />
      <hemisphereLight args={[th.hemiSky, th.hemiGround, th.hemiI]} key={'hemi' + th.label} />
      {th.flood ? <Floodlights /> : null}
      <directionalLight
        key={'sun' + th.label}
        position={SUN.clone().normalize().multiplyScalar(30).toArray()}
        intensity={th.sunI}
        color={th.sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Sand />
      <Ocean />
      <Islands />
      <Props />
      <Crowd />
      <Gulls />
    </>
  )
}

;['models/palm.glb', 'models/umbrella.glb', 'models/refstand.glb', 'models/surfboard.glb', 'models/cooler.glb'].forEach((u) => useGLTF.preload(u))
