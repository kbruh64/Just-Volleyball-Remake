// Keyboard + gamepad input with per-frame "pressed" edges.
const BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  hit: ['KeyJ', 'KeyZ', 'Mouse0'], // pass / bump / serve / spike (in the air)
  set: ['KeyE'], // overhead set
  jump: ['Space', 'KeyK', 'KeyX'],
  dive: ['KeyL', 'KeyQ', 'Mouse2'],
  strafe: ['ShiftLeft', 'ShiftRight'],
  camera: ['KeyC'],
  pause: ['Escape', 'KeyP'],
}
const PAD = { hit: [0], dive: [1], jump: [2, 3], pause: [9] }
const GAME_KEYS = new Set(Object.values(BINDINGS).flat())

const down = new Set()
const pressed = new Set()
let padPrev = {}
let padAxes = [0, 0]
let mouseSeen = -1e9

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return
    if (!down.has(e.code)) pressed.add(e.code)
    down.add(e.code)
    if (GAME_KEYS.has(e.code) && e.code !== 'Escape') e.preventDefault()
  })
  window.addEventListener('keyup', (e) => down.delete(e.code))
  // mouse: buttons on the 3D view act like keys, the cursor aims (see aim below)
  window.addEventListener('mousedown', (e) => {
    if (!e.target || e.target.tagName !== 'CANVAS' || e.target.closest('.preview')) return
    const code = 'Mouse' + e.button
    if (!down.has(code)) pressed.add(code)
    down.add(code)
  })
  window.addEventListener('mouseup', (e) => down.delete('Mouse' + e.button))
  window.addEventListener('mousemove', () => { mouseSeen = performance.now() })
  window.addEventListener('contextmenu', (e) => { if (e.target && e.target.tagName === 'CANVAS') e.preventDefault() })
  window.addEventListener('blur', () => down.clear())
}

function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []
  const pad = pads && Array.from(pads).find(Boolean)
  padAxes = [0, 0]
  if (!pad) return
  const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0
  padAxes = [Math.abs(ax) > 0.2 ? ax : 0, Math.abs(ay) > 0.2 ? ay : 0]
  for (const [action, idx] of Object.entries(PAD)) {
    const now = idx.some((i) => pad.buttons[i]?.pressed)
    if (now && !padPrev[action]) pressed.add('pad:' + action)
    padPrev[action] = now
  }
  // d-pad
  if (pad.buttons[12]?.pressed) padAxes[1] = -1
  if (pad.buttons[13]?.pressed) padAxes[1] = 1
  if (pad.buttons[14]?.pressed) padAxes[0] = -1
  if (pad.buttons[15]?.pressed) padAxes[0] = 1
}

export const input = {
  poll: pollPad,
  /** World point under the mouse cursor on the court (updated by the game loop), when the mouse is in use. */
  aim: { x: 0, z: 0, valid: false },
  mouseActive() { return performance.now() - mouseSeen < 4000 },
  held(action) {
    return BINDINGS[action].some((k) => down.has(k))
  },
  pressed(action) {
    return BINDINGS[action].some((k) => pressed.has(k)) || pressed.has('pad:' + action)
  },
  /** Movement on screen axes: x = right (+z in world), y = up the screen (+x in world). */
  move() {
    let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0)
    let y = (this.held('up') ? 1 : 0) - (this.held('down') ? 1 : 0)
    x += padAxes[0]
    y -= padAxes[1]
    const l = Math.hypot(x, y)
    if (l > 1) { x /= l; y /= l }
    return { x, y }
  },
  endFrame() {
    pressed.clear()
  },
  /** forget every held key (e.g. when a text box takes the keyboard) */
  clear() {
    down.clear()
    pressed.clear()
  },
}
