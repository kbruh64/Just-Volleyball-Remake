import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useGame } from '../store'
import { game } from '../game/match'
import { TEAMS } from '../game/constants'

const LIFE = 3800 // ms a speech bubble stays over the talker

// a chat line as a speech bubble that follows the player who said it
function Speech({ p, line }) {
  const ref = useRef(null)
  useFrame(() => ref.current?.position.set(p.pos.x, p.y + 2.7, p.pos.z))
  return (
    <group ref={ref} position={[p.pos.x, p.y + 2.7, p.pos.z]}>
      <Html center zIndexRange={[19, 0]} style={{ pointerEvents: 'none' }}>
        <div key={line.id} className={'speech' + (line.quick ? ' quick' : '')} style={{ '--tc': TEAMS[p.team]?.color }}>{line.text}</div>
      </Html>
    </group>
  )
}

export function ChatBubbles() {
  const lines = useGame((s) => s.chat)
  const replay = useGame((s) => s.replay)
  const screen = useGame((s) => s.screen)
  const [, rerender] = useState(0)

  // newest line per player, while it is fresh
  const now = performance.now()
  const latest = new Map()
  for (const l of lines) if (now - l.at < LIFE) latest.set(l.pid, l)

  useEffect(() => {
    if (!latest.size) return
    const oldest = Math.min(...[...latest.values()].map((l) => l.at))
    const t = setTimeout(() => rerender((x) => x + 1), Math.max(30, LIFE - (performance.now() - oldest) + 30))
    return () => clearTimeout(t)
  })

  if (replay || screen === 'title' || screen === 'custom') return null
  return [...latest.values()].map((l) => game.players[l.pid] && <Speech key={l.pid} p={game.players[l.pid]} line={l} />)
}
