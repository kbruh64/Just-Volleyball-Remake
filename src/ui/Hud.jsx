import { useEffect, useState } from 'react'
import { useGame } from '../store'
import { TEAMS } from '../game/constants'
import { game } from '../game/match'
import { net } from '../net/net'
import { SkillBadges } from './Skills'

function Popup({ data, className, ms = 900, children }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!data) return
    setShow(true)
    const t = setTimeout(() => setShow(false), ms)
    return () => clearTimeout(t)
  }, [data, ms])
  if (!data || !show) return null
  return <div key={data.id} className={className}>{children}</div>
}

const HINTS = {
  serve: <><kbd>Click</kbd> / <kbd>J</kbd> to toss the ball</>,
  serve2: <><b>Hold</b> to charge, <b>release</b> to serve &middot; mouse or <kbd>WASD</kbd> aims</>,
  pass: <>Your ball! <kbd>Click</kbd> when the ring closes</>,
  set: <>Set it up! <kbd>E</kbd> when the ring closes</>,
  spike: <>Spike! <kbd>Click</kbd> jumps &middot; <b>hold</b> to charge, <b>release</b> when the ring closes &middot; mouse aims</>,
  block: <>They're attacking &middot; <kbd>Space</kbd> at the net to BLOCK</>,
}

export function Hud() {
  const screen = useGame((s) => s.screen)
  const score = useGame((s) => s.score)
  const serving = useGame((s) => s.serving)
  const touches = useGame((s) => s.touches)
  const touchTeam = useGame((s) => s.touchTeam)
  const feedback = useGame((s) => s.feedback)
  const banner = useGame((s) => s.banner)
  const hint = useGame((s) => s.hint)
  const pointsToWin = useGame((s) => s.pointsToWin)
  const fire = useGame((s) => s.fire)
  const replay = useGame((s) => s.replay)
  const wipe = useGame((s) => s.wipe)
  const flash = useGame((s) => s.flash)
  const replayFx = useGame((s) => s.replayFx)
  const myTeam = useGame((s) => s.myTeam)
  const netState = useGame((s) => s.net)
  const skillPing = useGame((s) => s.skillPing)
  const canSkip = replay && game.canSkipReplay(game.human)
  if (screen === 'title' || screen === 'custom' || screen === 'online' || screen === 'skills') return null

  return (
    <div className={'hud' + (replay ? ' replaying' : '')}>
      {replay && (
        <div className={'replay-ui' + (canSkip ? '' : ' locked')} onClick={() => { if (!canSkip) return; if (net.role === 'guest') net.send({ t: 'skip' }); else game.skipReplay = true }}>
          <div className="bar top" />
          <div className="bar bottom" />
          <div className="replay-tag"><span className="rec" /> INSTANT REPLAY</div>
          <div className="replay-skip">{canSkip ? <><kbd>J</kbd> skip</> : <>Their highlight. You have to watch 😤</>}</div>
          <Popup data={replayFx} className={'skill ' + (replayFx?.tier || 'ok') + ' team' + (replayFx?.team ?? 0)} ms={replayFx?.tier === 'ok' ? 1100 : 1500}>
            {replayFx?.tier !== 'ok' && <div className="skill-impact" />}
            <div className="skill-lines" />
            <div className="skill-card">
              <div className="skill-tag">{replayFx?.tag}</div>
              <div className="skill-name" data-text={replayFx?.name}>{replayFx?.name}</div>
              <div className="skill-who">{replayFx?.who}</div>
            </div>
          </Popup>
        </div>
      )}
      <div className="scoreboard">
        <div className="team t0" style={{ background: TEAMS[0].color }}>
          <span className="serve-dot">{serving === 0 ? '●' : ''}</span>
          <span className="name">{TEAMS[0].name}</span>
          <span key={'a' + score[0]} className="pts pop">{score[0]}</span>
        </div>
        <div className="to">to {pointsToWin}</div>
        <div className="team t1" style={{ background: TEAMS[1].color }}>
          <span key={'b' + score[1]} className="pts pop">{score[1]}</span>
          <span className="name">{TEAMS[1].name}</span>
          <span className="serve-dot">{serving === 1 ? '●' : ''}</span>
        </div>
      </div>

      <div className="touches">
        {[1, 2, 3].map((i) => (
          <span key={i} className={'dot' + (touchTeam === myTeam && touches >= i ? ' on' : '')} />
        ))}
        <label>touches</label>
      </div>

      <div className={'fire-meter' + (fire >= 3 ? ' full' : '')}>
        <div className="fire-fill" style={{ width: `${(Math.min(fire, 3) / 3) * 100}%` }} />
        <span>{fire >= 3 ? 'ON FIRE! SPIKE IT' : 'FIRE'}</span>
      </div>

      <Popup data={feedback} className={'feedback ' + (feedback?.kind || '')} ms={800}>
        {feedback?.label && <small>{feedback.label}</small>}
        {feedback?.text}
      </Popup>

      {flash && <div key={flash} className="flash" />}
      <SkillBadges ping={skillPing} offset={!!netState?.role} />
      {netState?.role && (
        <div className={'net-badge' + (netState.left ? ' warn' : '')}>
          <span className="live-dot" /> ONLINE · {netState.mode === 'versus' ? 'VERSUS' : 'CO-OP'}
          {netState.left && <> · friend left, CPU took over</>}
        </div>
      )}

      <Popup data={wipe} className={'wipe team' + (wipe?.team ?? 0)} ms={1050}>
        <div className="stripes">{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} style={{ animationDelay: `${i * 0.03}s` }} />)}</div>
        <div className="wipe-score">
          <span className="w0" style={{ background: TEAMS[0].color }}>{wipe?.score[0]}</span>
          <span className="wball" />
          <span className="w1">{wipe?.score[1]}</span>
        </div>
      </Popup>

      <Popup data={banner} className={'banner team' + (banner?.team ?? 0)} ms={2300}>
        <div className="banner-text">{banner?.text}</div>
        <div className="banner-sub">{TEAMS[banner?.team ?? 0].name} POINT</div>
      </Popup>

      {hint && HINTS[hint] && <div className="hint">{HINTS[hint]}</div>}

      <div className="controls">
        <div><kbd>WASD</kbd> move &middot; <kbd>Mouse</kbd> aim</div>
        <div><kbd>Click</kbd>/<kbd>J</kbd> bump &middot; spike &middot; serve</div>
        <div><kbd>E</kbd> set &middot; <kbd>Space</kbd> jump / block</div>
        <div><kbd>R-Click</kbd>/<kbd>L</kbd> dive &middot; <kbd>Shift</kbd> strafe</div>
        <div><kbd>C</kbd> camera &middot; <kbd>Esc</kbd> pause</div>
        <div><kbd>T</kbd> chat &middot; <kbd>1</kbd>-<kbd>6</kbd> quick chat</div>
      </div>
    </div>
  )
}
