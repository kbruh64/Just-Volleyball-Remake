import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store'
import { chat, QUICK, MAX_LEN } from '../game/chat'
import { input } from '../game/input'
import { TEAMS } from '../game/constants'

const SHOW_MS = 9000 // closed chat: a line stays in the log this long
const SCREENS = ['playing', 'paused', 'over']

/** Chat log (bottom left) + the box you type in. T / Enter opens it, 1-6 send quick lines. */
export function Chat() {
  const screen = useGame((s) => s.screen)
  const lines = useGame((s) => s.chat)
  const open = useGame((s) => s.chatOpen)
  const [text, setText] = useState('')
  const [, rerender] = useState(0)
  const box = useRef(null)
  const last = useRef(0)
  const on = SCREENS.includes(screen)

  const send = (t, quick) => {
    const now = performance.now()
    if (now - last.current < 450) return false // no spam
    if (!chat.say(t, quick)) return false
    last.current = now
    return true
  }
  const close = () => { useGame.setState({ chatOpen: false }); setText('') }

  // hotkeys while the game has the keyboard
  useEffect(() => {
    if (!on) return
    const down = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const free = e.target === document.body || tag === 'CANVAS' || !tag
      if ((e.code === 'KeyT' || (e.code === 'Enter' && free)) && !useGame.getState().chatOpen) {
        e.preventDefault()
        input.clear()
        useGame.setState({ chatOpen: true })
        return
      }
      const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code)
      if (n) { e.preventDefault(); send(QUICK[+n[1] - 1], true) }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [on])

  useEffect(() => { if (open) box.current?.focus() }, [open])
  useEffect(() => { if (!on && open) close() }, [on, open])

  // closed: lines fade out on their own, so re-render when the newest one expires
  useEffect(() => {
    if (open || !lines.length) return
    const left = SHOW_MS - (performance.now() - lines[lines.length - 1].at)
    if (left <= 0) return
    const t = setTimeout(() => rerender((x) => x + 1), left + 50)
    return () => clearTimeout(t)
  }, [lines, open])

  if (!on) return null
  const now = performance.now()
  const shown = open ? lines.slice(-8) : lines.filter((l) => now - l.at < SHOW_MS).slice(-5)

  return (
    <div className={'chat' + (open ? ' open' : '')}>
      <div className="chat-log">
        {shown.map((l) => (
          <div key={l.id} className={'chat-line' + (l.quick ? ' quick' : '') + (l.mine ? ' mine' : '')}
            style={open ? undefined : { animationDelay: `0s, ${Math.max(0, (SHOW_MS - 900 - (now - l.at)) / 1000)}s` }}>
            <b style={{ color: TEAMS[l.team]?.color }}>{l.name}{l.cpu ? <i> cpu</i> : null}</b> {l.text}
          </div>
        ))}
      </div>
      {open ? (
        <>
          <form className="chat-box" onSubmit={(e) => { e.preventDefault(); if (send(text)) close() }}>
            <input ref={box} value={text} maxLength={MAX_LEN} placeholder="Say something..." spellCheck={false} autoComplete="off"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }}
              onBlur={() => { if (!text.trim()) close() }} />
            <span className="chat-keys"><kbd>Enter</kbd> send · <kbd>Esc</kbd> close</span>
          </form>
          <div className="chat-quick">
            {QUICK.map((q, i) => (
              <button key={q} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { if (send(q, true)) close() }}>
                <kbd>{i + 1}</kbd> {q}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
