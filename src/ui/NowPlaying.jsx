import { useEffect, useState } from 'react'
import { audio } from '../game/audio'

// "now playing" card that slides in whenever a new soundtrack song starts; click it to skip
export function NowPlaying() {
  const [song, setSong] = useState(null)
  const [show, setShow] = useState(false)
  useEffect(() => {
    let t
    const on = (e) => {
      setSong(e.detail)
      setShow(true)
      clearTimeout(t)
      t = setTimeout(() => setShow(false), 4500)
    }
    window.addEventListener('nowplaying', on)
    return () => { window.removeEventListener('nowplaying', on); clearTimeout(t) }
  }, [])
  if (!song) return null
  return (
    <button className={'now-playing' + (show ? ' show' : '')} onClick={() => audio.nextSong()} title="Next song">
      <span className="np-note">♪</span>
      <span className="np-text"><b>{song.title}</b><small>{song.artist}</small></span>
      <span className="np-skip">⏭</span>
    </button>
  )
}
