import { useEffect, useState } from 'react'
import { useGame } from '../store'
import { audio } from '../game/audio'

/** The meme card: a screenshot of the moment with big top/bottom captions. Roasts get the red circle. */
export function Meme() {
  const card = useGame((s) => s.memeCard)
  const on = useGame((s) => s.meme)
  const screen = useGame((s) => s.screen)
  const [shown, setShown] = useState(null)

  useEffect(() => {
    if (!card || !on) return
    setShown(card)
    // the sting lands on the punchline (the bottom caption), half a beat after the card pops in
    const s = setTimeout(() => audio.play(card.sound, { vol: 0.85 }), card.big ? 700 : 1000)
    const t = setTimeout(() => setShown((c) => (c === card ? null : c)), card.big ? 4600 : 3900)
    return () => { clearTimeout(s); clearTimeout(t) }
  }, [card, on])

  if (!shown || !on || screen === 'title') return null
  const tilt = ((shown.id * 1000) % 1) * 8 - 4
  return (
    <div key={shown.id} className={'meme ' + shown.style + (shown.big ? ' big' : '')} style={{ '--tilt': tilt + 'deg' }}>
      <div className="meme-pic">
        <img src={shown.img} alt="" />
        {shown.style === 'roast' && (
          <span className="meme-circle" style={{ left: shown.cx + '%', top: shown.cy + '%', width: shown.r * 2 + '%' }} />
        )}
        {shown.style === 'hype' && <span className="meme-rays" />}
        <div className="meme-top">{shown.top}</div>
        <div className="meme-bottom">{shown.bottom}</div>
      </div>
    </div>
  )
}
