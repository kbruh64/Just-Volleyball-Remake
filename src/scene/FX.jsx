import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { game } from '../game/match'

// pixelfx sprite sheets (exported with `node tools/render.mjs <id> --sheet`), played as camera-facing billboards.
const SHEETS = {
  hit: 'hit-spark',
  spike: 'crit-hit',
  sand: 'blunt-hit',
  perfect: 'collect-burst',
  confetti: 'confetti',
  wham: 'pow-wham',
  blockpow: 'pow-block',
}

class FxManager {
  constructor(scene) {
    this.scene = scene
    this.group = new THREE.Group()
    this.group.renderOrder = 10
    scene.add(this.group)
    this.sheets = {}
    this.live = []
    this.loader = new THREE.TextureLoader()
  }

  async load() {
    await Promise.all(Object.entries(SHEETS).map(async ([key, file]) => {
      const meta = (await (await fetch(`fx/${file}.json`)).json()).meta.pixelfx
      const tex = await this.loader.loadAsync(`fx/${file}.png`)
      tex.magFilter = THREE.NearestFilter
      tex.minFilter = THREE.NearestFilter
      tex.generateMipmaps = false
      tex.colorSpace = THREE.SRGBColorSpace
      this.sheets[key] = { meta, tex, rows: Math.ceil(meta.frames / meta.columns) }
    }))
  }

  spawn(key, pos, { scale = 0.01, flip = false } = {}) {
    const s = this.sheets[key]
    if (!s) return
    const { meta, tex, rows } = s
    const map = tex.clone()
    map.needsUpdate = true
    map.repeat.set((flip ? -1 : 1) / meta.columns, 1 / rows)
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, alphaTest: 0.02 })
    const sp = new THREE.Sprite(mat)
    const [w, h] = meta.frameSize
    sp.scale.set(w * scale, h * scale, 1)
    const px = flip ? w - meta.pivot[0] : meta.pivot[0]
    sp.center.set(px / w, 1 - meta.pivot[1] / h)
    sp.position.set(pos.x, pos.y, pos.z)
    sp.renderOrder = 10
    this.group.add(sp)
    this.live.push({ sp, map, meta, rows, t: 0, flip })
    this.setFrame(this.live[this.live.length - 1], 0)
  }

  setFrame(fx, f) {
    const { meta, rows, map, flip } = fx
    const col = f % meta.columns
    const row = Math.floor(f / meta.columns)
    map.offset.set((flip ? col + 1 : col) / meta.columns, 1 - (row + 1) / rows)
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const fx = this.live[i]
      fx.t += dt
      const f = Math.floor(fx.t * fx.meta.fps)
      if (f >= fx.meta.frames) {
        this.group.remove(fx.sp)
        fx.sp.material.dispose()
        fx.map.dispose()
        this.live.splice(i, 1)
        continue
      }
      this.setFrame(fx, f)
    }
  }
}

export function FX() {
  const { scene } = useThree()
  const mgr = useMemo(() => new FxManager(scene), [scene])
  useEffect(() => {
    mgr.load().then(() => game.attachFx(mgr))
    return () => scene.remove(mgr.group)
  }, [mgr, scene])
  useFrame((_, dt) => mgr.update(Math.min(dt, 0.05)))
  return null
}
