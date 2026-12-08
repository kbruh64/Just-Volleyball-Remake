import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { Environment } from './scene/Environment'
import { Court, BlockHands } from './scene/Court'
import { Ball, BallExtras } from './scene/Ball'
import { Athlete } from './scene/Athlete'
import { Umpire } from './scene/Umpire'
import { Bubbles } from './scene/Bubbles'
import { Shockwaves } from './scene/Shockwaves'
import { useGame } from './store'
import { FX } from './scene/FX'
import { Markers } from './scene/Markers'
import { GameLoop } from './scene/GameLoop'
import { Hud } from './ui/Hud'
import { Menus } from './ui/Menus'
import { NowPlaying } from './ui/NowPlaying'
import { Meme } from './ui/Meme'
import { MemeCam } from './scene/MemeCam'
import { ChatBubbles } from './scene/ChatBubbles'
import { Chat } from './ui/Chat'
import { game } from './game/match'
import { G } from './game/constants'

// Physics is stepped manually by GameLoop in lockstep with the match logic (fixed 1/60 s substeps),
// so AI timing, trajectory prediction and the real ball always agree, whatever the frame rate.
function World({ children }) {
  return (
    <Physics gravity={[0, -G, 0]} timeStep="vary" paused>
      {children}
    </Physics>
  )
}

function Athletes() {
  const v = useGame((s) => s.lookVersion)
  return game.players.map((p) => <Athlete key={p.id + ':' + v} player={p} />)
}

export default function App() {
  return (
    <>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 42, near: 0.1, far: 600, position: [-17, 8.5, 0] }} gl={{ antialias: true }}>
        <Suspense fallback={null}>
          <Environment />
          <World>
            <Court />
            <BlockHands />
            <Ball />
            <GameLoop />
          </World>
          <Athletes />
          <Umpire />
          <BallExtras />
          <Markers />
          <Bubbles />
          <ChatBubbles />
          <Shockwaves />
          <FX />
          <MemeCam />
        </Suspense>
      </Canvas>
      <Hud />
      <Menus />
      <NowPlaying />
      <Meme />
      <Chat />
    </>
  )
}
