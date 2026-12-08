import { useEffect } from 'react'
import { Html } from '@react-three/drei'
import { useGame } from '../store'

// comic speech bubbles pinned in the world: "x2" over a hitter, IN/OUT at the landing spot
function Bubble({ b }) {
  useEffect(() => {
    const t = setTimeout(() => useGame.setState((s) => ({ bubbles: s.bubbles.filter((o) => o.id !== b.id) })), 1100)
    return () => clearTimeout(t)
  }, [b.id])
  return (
    <Html position={[b.x, b.y, b.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <div className={'bubble ' + b.kind}>{b.text}</div>
    </Html>
  )
}

export function Bubbles() {
  const bubbles = useGame((s) => s.bubbles)
  const replay = useGame((s) => s.replay)
  if (replay) return null
  return bubbles.map((b) => <Bubble key={b.id} b={b} />)
}
