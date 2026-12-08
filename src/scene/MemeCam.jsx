import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store'
import { game } from '../game/match'

const _v = new THREE.Vector3()
const W = 520, H = 390

/** project a world point to canvas pixels */
function toPx(x, y, z, camera, cw, ch) {
  _v.set(x, y, z).project(camera)
  return [(_v.x * 0.5 + 0.5) * cw, (0.5 - _v.y * 0.5) * ch, _v.z]
}

/**
 * Meme mode's camera: when the match asks for a meme, render this exact frame and cut out the player
 * it is about, so the joke is always on a real screenshot of what just happened.
 */
export function MemeCam() {
  const { gl, scene, camera } = useThree()
  const pending = useRef(null)
  const out = useRef(null)

  useEffect(() => useGame.subscribe((s, prev) => {
    if (s.memeReq && s.memeReq !== prev.memeReq && s.meme) pending.current = s.memeReq
  }), [])

  useFrame(() => {
    const req = pending.current
    if (!req) return
    pending.current = null
    const p = game.players[req.pid]
    if (!p) return
    const cv = gl.domElement
    const cw = cv.width, ch = cv.height
    // the drawing buffer is cleared after each frame: render now and copy it before anything else draws
    gl.render(scene, camera)
    const [fx, fy] = toPx(p.pos.x, p.y + 0.02, p.pos.z, camera, cw, ch)
    const [hx, hy, hz] = toPx(p.pos.x, p.y + 2.0, p.pos.z, camera, cw, ch)
    const tall = Math.abs(fy - hy)
    let h = Math.min(ch, Math.max(ch * 0.32, tall * 2.1))
    let w = h * (W / H)
    if (w > cw) { w = cw; h = w * (H / W) }
    const cx = (fx + hx) / 2, cy = (fy + hy) / 2
    const sx = Math.max(0, Math.min(cw - w, cx - w / 2))
    const sy = Math.max(0, Math.min(ch - h, cy - h / 2))
    if (!out.current) { out.current = document.createElement('canvas'); out.current.width = W; out.current.height = H }
    const ctx = out.current.getContext('2d')
    ctx.drawImage(cv, sx, sy, w, h, 0, 0, W, H)
    // roasts get a crunchy, over-compressed look on purpose
    const img = out.current.toDataURL('image/jpeg', req.style === 'roast' ? 0.22 : 0.85)
    const onScreen = hz < 1 && cx > 0 && cx < cw && cy > 0 && cy < ch
    useGame.setState({
      memeCard: {
        ...req,
        img,
        // where the player sits in the picture, for the red circle
        cx: onScreen ? ((cx - sx) / w) * 100 : 50,
        cy: onScreen ? ((cy - sy) / h) * 100 : 50,
        r: Math.min(45, (tall / h) * 60),
      },
    })
  })
  return null
}
