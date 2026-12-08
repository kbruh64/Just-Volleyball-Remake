import { G, DT, BALL_R } from './constants'

/*
 * Rapier integrates with semi-implicit Euler at a fixed 1/60 s step:  v += g*dt ; p += v*dt.
 * Prediction below runs the very same integrator, so markers and AI timing match the real ball exactly
 * (until it touches something). Launch helpers solve the continuous equations and then add the
 * 0.5*g*dt correction that makes the discrete trajectory pass through the requested points.
 */
const CORR = 0.5 * G * DT

export class Trajectory {
  constructor(max = 420) {
    this.max = max
    this.buf = new Float32Array(max * 3)
    this.n = 0
  }

  compute(p, v) {
    const b = this.buf
    let x = p.x, y = p.y, z = p.z, vy = v.y
    const vx = v.x, vz = v.z
    b[0] = x; b[1] = y; b[2] = z
    let i = 1
    for (; i < this.max; i++) {
      vy -= G * DT
      x += vx * DT; y += vy * DT; z += vz * DT
      b[i * 3] = x; b[i * 3 + 1] = y; b[i * 3 + 2] = z
      if (y < BALL_R - 0.02) { i++; break }
    }
    this.n = i
    return this
  }

  x(i) { return this.buf[i * 3] }
  y(i) { return this.buf[i * 3 + 1] }
  z(i) { return this.buf[i * 3 + 2] }

  /** First sample where the ball touches the sand. Returns {i, t, x, z} or null. */
  landing() {
    for (let i = 0; i < this.n; i++) {
      if (this.y(i) <= BALL_R) return { i, t: i * DT, x: this.x(i), z: this.z(i) }
    }
    return null
  }

  apex() {
    let best = -Infinity
    for (let i = 0; i < this.n; i++) best = Math.max(best, this.y(i))
    return best
  }

  /** First time the ball passes downward through height h. */
  descend(h) {
    for (let i = 1; i < this.n; i++) {
      const y0 = this.y(i - 1), y1 = this.y(i)
      if (y1 <= h && y0 > h && y1 < y0) return { i, t: i * DT, x: this.x(i), z: this.z(i) }
    }
    return null
  }

  /**
   * First time the ball enters an ellipsoid around (cx, cy(t), cz). The centre height can follow a
   * jump arc: cy(t) = max(y0 + vy0*t - g/2 t^2, 0) + off.
   */
  enter(cx, cz, rh, rv, jump, maxT = 3) {
    const n = Math.min(this.n, Math.ceil(maxT / DT))
    for (let i = 0; i < n; i++) {
      const t = i * DT
      let cy
      if (jump.vy !== 0 || jump.y0 > 0) cy = Math.max(jump.y0 + jump.vy * t - 0.5 * jump.g * t * t, 0) + jump.off
      else cy = jump.off
      const dx = (this.x(i) - cx) / rh, dy = (this.y(i) - cy) / rv, dz = (this.z(i) - cz) / rh
      if (dx * dx + dy * dy + dz * dz <= 0.55) return t
    }
    return -1
  }
}

export function launchApex(p, tx, ty, tz, apex) {
  const H = Math.max(apex, p.y + 0.15, ty + 0.15)
  const vy = Math.sqrt(2 * G * (H - p.y))
  const T = vy / G + Math.sqrt((2 * (H - ty)) / G)
  return { x: (tx - p.x) / T, y: vy + CORR, z: (tz - p.z) / T, T }
}

export function launchTimed(p, tx, ty, tz, T) {
  return { x: (tx - p.x) / T, y: (ty - p.y + 0.5 * G * T * T) / T + CORR, z: (tz - p.z) / T, T }
}

/** Ball height and z where the trajectory crosses the plane x = px (null if it never does). */
export function crossAtX(p, v, px) {
  if (Math.abs(v.x) < 1e-4) return null
  const t = (px - p.x) / v.x
  if (t < 0) return null
  const vy = v.y - CORR
  return { t, y: p.y + vy * t - 0.5 * G * t * t, z: p.z + v.z * t }
}

/** Distance from point c to the segment a->b, in a space scaled by (rh, rv, rh). */
export function segEllipsoidDist(a, b, c, rh, rv) {
  const ax = (a.x - c.x) / rh, ay = (a.y - c.y) / rv, az = (a.z - c.z) / rh
  const bx = (b.x - c.x) / rh, by = (b.y - c.y) / rv, bz = (b.z - c.z) / rh
  const dx = bx - ax, dy = by - ay, dz = bz - az
  const len2 = dx * dx + dy * dy + dz * dz
  let t = len2 > 1e-9 ? -(ax * dx + ay * dy + az * dz) / len2 : 0
  t = Math.max(0, Math.min(1, t))
  const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t
  return Math.sqrt(px * px + py * py + pz * pz)
}
