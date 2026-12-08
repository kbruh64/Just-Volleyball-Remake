import * as THREE from 'three'

// Bold-cartoon look: hard-banded toon shading + inverted-hull ink outlines.

/** 3-band light ramp (shadow / mid / lit), nearest-filtered so the bands stay crisp. */
export const gradientMap = (() => {
  const data = new Uint8Array([110, 190, 255])
  const t = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat)
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
})()

export const INK = '#15131f'

const outlineCache = new Map()
/** Black back-faces pushed out along the normals. Works with instancing too. */
export function outlineMaterial(thickness = 0.02, color = INK) {
  const key = thickness + color
  if (outlineCache.has(key)) return outlineCache.get(key)
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uThickness = { value: thickness }
    shader.vertexShader = 'uniform float uThickness;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed = vec3(position) + normalize(normal) * uThickness;',
    )
  }
  m.customProgramCacheKey = () => 'outline' + thickness
  outlineCache.set(key, m)
  return m
}

/** Saturate + brighten a colour a little for the cartoon palette. */
export function punch(color, sat = 1.25, light = 1.04) {
  const c = new THREE.Color(color)
  const hsl = {}
  c.getHSL(hsl)
  c.setHSL(hsl.h, Math.min(1, hsl.s * sat), Math.min(0.95, hsl.l * light))
  return c
}

export function toonMaterial(src) {
  const m = new THREE.MeshToonMaterial({
    color: punch(src.color || '#ffffff'),
    map: src.map || null,
    gradientMap,
    transparent: src.transparent,
    opacity: src.opacity ?? 1,
    side: src.side ?? THREE.FrontSide,
    alphaTest: src.alphaTest || 0,
  })
  m.name = src.name
  return m
}

/**
 * Convert every mesh under `root` to toon shading and give closed meshes an ink outline.
 * skip(mesh) can exclude open shells (leaves, canopies) that would look wrong with a hull.
 */
export function toonify(root, { thickness = 0.02, skip = () => false, shadows = true } = {}) {
  const meshes = []
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline) meshes.push(o) })
  for (const o of meshes) {
    o.material = toonMaterial(o.material)
    o.castShadow = shadows
    o.receiveShadow = shadows
    if (thickness > 0 && !skip(o)) {
      const hull = new THREE.Mesh(o.geometry, outlineMaterial(thickness))
      hull.userData.isOutline = true
      hull.castShadow = false
      hull.receiveShadow = false
      hull.raycast = () => {}
      o.add(hull)
    }
  }
  return root
}
