import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { game, Player } from '../game/match'
import { Athlete } from './Athlete'

const REF_LOOK = {
  name: 'REF', shirt: '#f4f4f4', shorts: '#22262e', accent: '#22262e', skin: '#f0c79c', hair: '#e8e8f0',
  style: 'HairShort', wear: 'Cap', glasses: true, stache: true, face: 'goofy',
}

/** The referee on the stand: follows the ball with his whole body and hops when a point ends. */
export function Umpire() {
  const ref = useMemo(() => {
    const p = new Player(98, 0, 0, REF_LOOK)
    p.pos.set(0, 0, -6.1)
    p.y = 2.05
    return p
  }, [])
  useFrame((_, dt) => {
    const b = game.ballPos
    const want = Math.atan2(b.x - ref.pos.x, b.z - ref.pos.z)
    let d = want - ref.facing
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    ref.facing += d * Math.min(1, dt * 6)
    // a little hop + arms up right after each point
    const pointT = game.state === 'dead' ? game.stateT : 99
    ref.mood = pointT < 1.2 ? 'celebrate' : null
    ref.moodT = pointT
    ref.y = 2.05 + (pointT < 0.5 ? Math.sin((pointT / 0.5) * Math.PI) * 0.25 : 0)
  })
  return <Athlete player={ref} />
}
