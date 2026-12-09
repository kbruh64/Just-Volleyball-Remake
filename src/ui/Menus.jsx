import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useGame, DEFAULT_LOOK } from '../store'
import { game, Player } from '../game/match'
import { audio } from '../game/audio'
import {
  DIFFICULTY, TEAMS, SKINS, EYE_COLORS, HAIR_COLORS, TEAM_COLORS, SHORTS_COLORS, ACCENT_COLORS, HAIR_OPTIONS, WEAR_OPTIONS, BALLS, EYE_STYLES, PAD_COLORS,
} from '../game/constants'
import { THEMES } from '../scene/Environment'
import { Athlete } from '../scene/Athlete'
import { net } from '../net/net'
import { Skills, SkillIcon } from './Skills'
import { SKILL_BY_ID, LOADOUT_SIZE } from '../game/skills'

/** Push the customize settings into the match and rebuild the athletes. */
export function applyCustom() {
  const s = useGame.getState()
  game.applyCustom(s)
  useGame.setState({ lookVersion: s.lookVersion + 1 })
}

async function start() {
  const s = useGame.getState()
  // online: the host restarts for both, the guest asks the host
  if (net.role === 'guest') { net.requestRematch(); audio.play('ui_ok'); return }
  if (net.role === 'host' && net.conn) { await audio.init(); audio.resume(); audio.setQuiet(false); net.startMatch(); return }
  await audio.init()
  audio.resume()
  audio.setQuiet(false)
  audio.setMusic(s.music)
  audio.setSfx(s.sfx)
  audio.play('ui_ok')
  applyCustom()
  game.reset({ demo: false, difficulty: s.difficulty, pointsToWin: s.pointsToWin, replays: s.replays, autoMove: s.autoMove })
  useGame.setState({ screen: 'playing', banner: null, feedback: null, hint: null, winner: null, hitstop: false })
}

function toTitle() {
  if (net.role) net.leave()
  game.reset({ demo: true })
  audio.setQuiet(true)
  useGame.setState({ screen: 'title', banner: null, feedback: null, hint: null })
}

function RematchButton() {
  const asked = useGame((s) => s.rematchAsked)
  const waiting = asked && net.role === 'guest'
  return <button className="big" onClick={start} disabled={waiting}>{waiting ? 'WAITING FOR HOST…' : 'REMATCH'}</button>
}

/** an on/off setting as a switch */
function Toggle({ k, label }) {
  const v = useGame((s) => s[k])
  const setSetting = useGame((s) => s.setSetting)
  return (
    <button
      type="button" role="switch" aria-checked={!!v}
      className={'switch' + (v ? ' on' : '')}
      onClick={() => {
        setSetting(k, !v)
        if (k === 'music') audio.setMusic(!v)
        if (k === 'sfx') audio.setSfx(!v)
        audio.play('ui')
      }}
    >
      <span className="switch-label">{label}</span>
      <span className="switch-track"><span className="switch-knob" /></span>
    </button>
  )
}

/** one setting with a few values, as a segmented control */
function Choice({ k, label, options }) {
  const v = useGame((s) => s[k])
  const setSetting = useGame((s) => s.setSetting)
  return (
    <div className="setting">
      <span className="setting-label" id={'lbl-' + k}>{label}</span>
      <div className="seg" role="radiogroup" aria-labelledby={'lbl-' + k}>
        {options.map(([val, text]) => (
          <button key={String(val)} type="button" role="radio" aria-checked={v === val} className={'seg-opt' + (v === val ? ' on' : '')}
            onClick={() => { setSetting(k, val); audio.play('ui') }}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function SoundControls() {
  return (
    <div className="switches">
      <Toggle k="music" label="Music" />
      <Toggle k="sfx" label="Sound effects" />
      <Toggle k="meme" label="Meme mode" />
      <button type="button" className="btn btn-quiet" onClick={() => { audio.nextSong(); audio.play('ui') }}>
        <span aria-hidden="true">⏭</span> Next song
      </button>
    </div>
  )
}

function LoadoutButton() {
  const loadout = useGame((s) => s.loadout)
  return (
    <button className="btn btn-lg loadout-btn" onClick={() => { audio.play('ui_ok'); useGame.setState({ screen: 'skills' }) }}>
      <span className="loadout-btn-label">Skills <small>{loadout.length}/{LOADOUT_SIZE}</small></span>
      <span className="loadout-btn-slots">
        {Array.from({ length: LOADOUT_SIZE }, (_, i) => {
          const s = SKILL_BY_ID[loadout[i]]
          return s ? <SkillIcon key={i} s={s} small /> : <span key={i} className="skill-icon small empty" />
        })}
      </span>
    </button>
  )
}

function Title() {
  const [howto, setHowto] = useState(false)
  const [videoOk, setVideoOk] = useState(true)
  const wake = () => {
    audio.init().then(() => { const s = useGame.getState(); audio.setMusic(s.music); audio.setSfx(s.sfx); audio.setQuiet(true); audio.resume() })
  }

  return (
    <div className="menu title" onPointerDown={wake}>
      <div className="title-hero">
      <h1 className="logo">
        <span className="l1">SPIKE</span>
        <span className="l2">BEACH</span>
        <span className="tag">2 v 2 arcade beach volleyball</span>
      </h1>

      <div className="title-main">
        <button className="big" onClick={start}>PLAY</button>
        <LoadoutButton />
        <div className="title-pair">
          <button className="btn btn-lg" onClick={() => { audio.play('ui_ok'); useGame.setState({ screen: 'online' }) }}>Play online</button>
          <button className="btn btn-lg" onClick={() => { audio.play('ui_ok'); useGame.setState({ screen: 'custom' }) }}>Customize</button>
        </div>
        <button className="link" onClick={() => setHowto((h) => !h)}>{howto ? 'Hide the guide' : 'How to play'}</button>
      </div>
      </div>

      <section className="panel setup" aria-labelledby="setup-h">
        <h3 id="setup-h">Match setup</h3>
        <Choice k="difficulty" label="Difficulty" options={Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label])} />
        <Choice k="pointsToWin" label="Points to win" options={[7, 11, 15, 21].map((n) => [n, String(n)])} />
        <Choice k="speed" label="Game speed" options={[['chill', 'Chill'], ['normal', 'Normal'], ['turbo', 'Turbo']]} />
        <Choice k="replays" label="Replays" options={[['off', 'Off'], ['big', 'Big plays'], ['all', 'Every point']]} />
        <div className="switches">
          <Toggle k="autoMove" label="Auto-run to the ball" />
        </div>
        <SoundControls />
      </section>

      {howto && (
        <div className="howto" onClick={() => setHowto(false)} title="Click to close">
          <span className="close">✕</span>
          {videoOk && (
            <video src="howto.mp4" autoPlay loop muted playsInline onError={() => setVideoOk(false)} />
          )}
          <ul>
            <li><b>One button</b> — <kbd>J</kbd> passes, sets, jumps and spikes. With <b>Auto-run</b> on you run to the ball yourself; steer with <kbd>WASD</kbd> any time.</li>
            <li><b>Timing ring</b> — a white ring closes in on you. Press <kbd>J</kbd> when it meets the yellow ring (it flashes <span className="g">green</span>) for a PERFECT touch.</li>
            <li><b>Charge</b> — on a spike or serve, <b>hold</b> <kbd>J</kbd> to wind up and <b>release</b> as the ring closes. Full charge = MAX POWER. Aim with <kbd>W</kbd> deep, <kbd>S</kbd> tip, <kbd>A</kbd>/<kbd>D</kbd> lines.</li>
            <li><b>Fire meter</b> — PERFECT touches fill it. When it's full, your next spike is a FIRE SPIKE.</li>
            <li><b>Block</b> — when they attack, stand at the net and press <kbd>K</kbd> as their hitter swings.</li>
            <li><b>Dive</b> — <kbd>L</kbd> lunges for balls you can't reach.</li>
            <li>Timing grades every touch: <span className="g">PERFECT</span> touches are fast and accurate, late or early ones go astray.</li>
          </ul>
        </div>
      )}
      <div className="credits">Models built in Blender · physics by Rapier · pixel FX by pixelfx · CC0 field recordings from Freesound, mastered with librosa · music: Of Far Different Nature, Tarush Singhal, congusbongus, Zane Little Music, Joth (CC0, OpenGameArt) · tutorial animated with Manim</div>
    </div>
  )
}

function Pause() {
  return (
    <div className="menu overlay">
      <div className="panel pause-panel">
        <h2>PAUSED</h2>
        <button className="big" onClick={() => useGame.setState({ screen: 'playing' })}>RESUME</button>
        <SoundControls />
        <div className="btn-row">
          <button className="btn" onClick={start}>Restart match</button>
          <button className="btn" onClick={toTitle}>Quit to title</button>
        </div>
      </div>
    </div>
  )
}

function MvpCard({ mvp }) {
  const st = mvp.stats
  const bits = [['kills', 'kill'], ['aces', 'ace'], ['blocks', 'block'], ['digs', 'dig'], ['perfects', 'perfect']]
    .filter(([k]) => st[k] > 0).map(([k, l]) => `${st[k]} ${l}${st[k] === 1 ? '' : 's'}`)
  return (
    <div className={'mvp team' + mvp.team}>
      <Preview look={mvp.look} shirt={mvp.look.shirt} mood="celebrate" className="mvp-portrait" />
      <div className="mvp-info">
        <div className="mvp-badge">★ MVP ★</div>
        <div className="mvp-name">{mvp.name}</div>
        <div className="mvp-team" style={{ color: TEAMS[mvp.team].color }}>{TEAMS[mvp.team].name}{mvp.human ? ' · YOU!' : ''}</div>
        <div className="mvp-stats">{bits.length ? bits.join(' · ') : 'Steady all match'}</div>
      </div>
    </div>
  )
}

function GameOver() {
  const winner = useGame((s) => s.winner)
  const score = useGame((s) => s.score)
  const stats = useGame((s) => s.stats)
  const longest = useGame((s) => s.longestRally)
  const mvp = useGame((s) => s.mvp)
  const rows = [['Kills', 'kills'], ['Spikes', 'spikes'], ['Blocks', 'blocks'], ['Aces', 'aces'], ['Digs', 'digs'], ['Perfect touches', 'perfects'], ['Errors', 'errors']]
  return (
    <div className="menu overlay">
      <div className="panel wide">
        <h2 className={winner === 0 ? 'win' : 'lose'}>{winner === 0 ? 'YOU WIN!' : 'DEFEAT'}</h2>
        <div className="final">
          <span style={{ color: TEAMS[0].color }}>{TEAMS[0].name} {score[0]}</span>
          <span> — </span>
          <span style={{ color: TEAMS[1].color }}>{score[1]} {TEAMS[1].name}</span>
        </div>
        {mvp && <MvpCard mvp={mvp} />}
        {stats && (
          <table className="stats">
            <tbody>
              {rows.map(([l, k]) => (
                <tr key={k}><td>{stats[0][k]}</td><th>{l}</th><td>{stats[1][k]}</td></tr>
              ))}
              <tr><td colSpan={3} className="longest">Longest rally: {longest} touches</td></tr>
            </tbody>
          </table>
        )}
        <div className="btn-row end-row">
          <RematchButton />
          <button className="btn btn-lg" onClick={toTitle}>Back to title</button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- customize
function PreviewSpin({ player, mood }) {
  useFrame((state) => {
    player.facing = Math.sin(state.clock.elapsedTime * 0.7) * 0.7
    player.mood = mood || (Math.floor(state.clock.elapsedTime / 4) % 3 === 2 ? 'celebrate' : null)
    player.moodT = state.clock.elapsedTime % 4
  })
  return null
}

function AimCamera() {
  useFrame(({ camera }) => camera.lookAt(0, 1.2, 0))
  return null
}

function Preview({ look, shirt, mood, className = 'preview' }) {
  const player = useMemo(() => new Player(99, 0, 0, { ...look, shirt }), [look, shirt])
  return (
    <Canvas className={className} resize={{ offsetSize: true }} camera={{ position: [0, 1.5, 5.2], fov: 30 }} dpr={[1, 2]}>
      <hemisphereLight args={['#ffffff', '#ffd9a0', 1.3]} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <AimCamera />
      <Suspense fallback={null}>
        <group position={[0, -0.05, 0]}>
          <Athlete player={player} />
        </group>
        <PreviewSpin player={player} mood={mood} />
      </Suspense>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <circleGeometry args={[1.1, 40]} />
        <meshBasicMaterial color="#ffe2a6" />
      </mesh>
    </Canvas>
  )
}

// any colour: native picker, committed when the picker closes (not on every drag tick)
function CustomColor({ value, onPick, preset }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const h = () => onPick(el.value)
    el.addEventListener('change', h)
    return () => el.removeEventListener('change', h)
  }, [onPick])
  useEffect(() => { if (ref.current && value && /^#[0-9a-f]{6}$/i.test(value)) ref.current.value = value }, [value])
  return (
    <label className={'sw custom-sw' + (!preset ? ' on' : '')} title="Any colour" style={!preset ? { background: value } : undefined}>
      <input ref={ref} type="color" />
    </label>
  )
}

function Swatches({ colors, value, onPick }) {
  const preset = colors.includes(value)
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button key={c} type="button" aria-label={'Colour ' + c} aria-pressed={value === c} className={'sw' + (value === c ? ' on' : '')} style={{ background: c }} onClick={() => { onPick(c); audio.play('ui') }} />
      ))}
      <CustomColor value={value} onPick={onPick} preset={preset} />
    </div>
  )
}

function LookToggle({ on, onClick, children }) {
  return <button className={'chip' + (on ? ' on' : '')} onClick={() => { onClick(); audio.play('ui') }}>{children}</button>
}

const TABS = [['face', 'Face'], ['hair', 'Hair'], ['body', 'Body'], ['kit', 'Kit'], ['team', 'Team & court']]

function Chips({ options, value, onPick }) {
  return (
    <div className="chips">
      {options.map(([v, label]) => (
        <button key={String(v)} className={'chip' + (value === v ? ' on' : '')} onClick={() => { onPick(v); audio.play('ui') }}>{label}</button>
      ))}
    </div>
  )
}

function Customize() {
  const look = useGame((s) => s.look)
  const teamName = useGame((s) => s.teamName)
  const teamColor = useGame((s) => s.teamColor)
  const court = useGame((s) => s.court)
  const ball = useGame((s) => s.ball)
  const partnerSeed = useGame((s) => s.partnerSeed)
  const setSetting = useGame((s) => s.setSetting)
  const [tab, setTab] = useState('face')
  const setLook = (k, v) => { setSetting('look', { ...useGame.getState().look, [k]: v }); setTimeout(applyCustom, 0) }
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
  const randomize = () => {
    audio.play('ui_ok')
    setSetting('look', {
      ...look, skin: pick(SKINS), hair: pick(HAIR_COLORS), style: pick(HAIR_OPTIONS)[0], wear: pick(WEAR_OPTIONS)[0],
      glasses: Math.random() < 0.2, stache: Math.random() < 0.12, shorts: pick(SHORTS_COLORS), accent: pick(ACCENT_COLORS), eyes: pick(EYE_COLORS),
      eyeStyle: pick(EYE_STYLES)[0], ahoge: Math.random() < 0.25, height: 0.9 + Math.random() * 0.2,
    })
    setTimeout(applyCustom, 0)
  }
  const done = () => { applyCustom(); audio.play('ui_ok'); useGame.setState({ screen: 'title' }) }

  return (
    <div className="menu overlay custom">
      <div className="panel custom-panel">
        <h2>CUSTOMIZE</h2>
        <div className="custom-grid">
          <div className="custom-left">
            <Preview look={look} shirt={teamColor} />
            <div className="row">
              <button className="btn" onClick={randomize}><span aria-hidden="true">🎲</span> Randomize</button>
              <button className="btn" onClick={() => { setSetting('look', { ...DEFAULT_LOOK, name: look.name }); setTimeout(applyCustom, 0); audio.play('ui') }}>Reset</button>
            </div>
          </div>
          <div className="custom-right">
            <label className="field">Name
              <input maxLength={8} value={look.name} onChange={(e) => setLook('name', e.target.value.toUpperCase())} />
            </label>
            <div className="tabs">
              {TABS.map(([k, l]) => <button key={k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => { setTab(k); audio.play('ui') }}>{l}</button>)}
            </div>
            {tab === 'face' && <>
              <div className="sect">Face style</div>
              <Chips options={[['anime', 'Anime'], ['goofy', 'Goofy']]} value={look.face || 'anime'} onPick={(v) => setLook('face', v)} />
              <div className="sect">Eye shape</div>
              <Chips options={EYE_STYLES} value={look.eyeStyle || 'sharp'} onPick={(v) => setLook('eyeStyle', v)} />
              <div className="sect">Eye colour</div>
              <Swatches colors={EYE_COLORS} value={look.eyes} onPick={(c) => setLook('eyes', c)} />
              <div className="sect">Skin</div>
              <Swatches colors={SKINS} value={look.skin} onPick={(c) => setLook('skin', c)} />
              <div className="sect">Extras</div>
              <div className="chips">
                <LookToggle on={look.glasses} onClick={() => setLook('glasses', !look.glasses)}>😎 Shades</LookToggle>
                <LookToggle on={look.stache} onClick={() => setLook('stache', !look.stache)}>🥸 Mustache</LookToggle>
              </div>
            </>}
            {tab === 'hair' && <>
              <div className="sect">Style</div>
              <Chips options={HAIR_OPTIONS} value={look.style} onPick={(v) => setLook('style', v)} />
              <div className="sect">Colour</div>
              <Swatches colors={HAIR_COLORS} value={look.hair} onPick={(c) => setLook('hair', c)} />
              <div className="sect">Extras</div>
              <div className="chips">
                <LookToggle on={look.ahoge} onClick={() => setLook('ahoge', !look.ahoge)}>〽️ Cowlick</LookToggle>
              </div>
              <div className="sect">Headwear</div>
              <Chips options={WEAR_OPTIONS} value={look.wear} onPick={(v) => setLook('wear', v)} />
            </>}
            {tab === 'body' && <>
              <div className="sect">Build</div>
              <Chips options={[['athletic', 'Athletic'], ['chibi', 'Chibi']]} value={look.body || 'athletic'} onPick={(v) => setLook('body', v)} />
              <div className="sect">Height · {Math.round(178 * (look.height || 1))} cm</div>
              <input className="slider" type="range" min={0.86} max={1.14} step={0.01} value={look.height || 1}
                onChange={(e) => setLook('height', parseFloat(e.target.value))} />
              <div className="sect">Dominant hand</div>
              <Chips options={[['right', 'Right'], ['left', 'Left']]} value={look.hand || 'right'} onPick={(v) => setLook('hand', v)} />
              <small className="note">Looks only, the game plays the same. Your hand sets which arm spikes and serves.</small>
            </>}
            {tab === 'kit' && <>
              <div className="sect">Uniform</div>
              <Chips options={[['beach', 'Beach tank'], ['indoor', 'Indoor jersey']]} value={look.kit || 'beach'} onPick={(v) => setLook('kit', v)} />
              <div className="sect">Shirt (team colour)</div>
              <Swatches colors={TEAM_COLORS} value={teamColor} onPick={(c) => { setSetting('teamColor', c); setTimeout(applyCustom, 0) }} />
              <div className="sect">Trim</div>
              <Swatches colors={ACCENT_COLORS} value={look.accent} onPick={(c) => setLook('accent', c)} />
              <div className="sect">Shorts</div>
              <Swatches colors={SHORTS_COLORS} value={look.shorts} onPick={(c) => setLook('shorts', c)} />
              <div className="sect">Number</div>
              <div className="field">
                <input className="num" maxLength={2} inputMode="numeric" placeholder="—" value={look.number || ''}
                  onChange={(e) => setLook('number', e.target.value.replace(/[^0-9]/g, '').slice(0, 2))} />
              </div>
              <Swatches colors={['#ffffff', '#15131f', '#ffd23f', '#ff5a4e', '#1fb5a6']} value={look.numberColor || '#ffffff'} onPick={(c) => setLook('numberColor', c)} />
              <div className="sect">Socks</div>
              <Chips options={[['none', 'None'], ['ankle', 'Ankle'], ['crew', 'Crew'], ['high', 'Knee-high']]} value={look.socks || 'ankle'} onPick={(v) => setLook('socks', v)} />
              {(look.socks || 'ankle') !== 'none' && <>
                <Swatches colors={['#ffffff', '#15131f', '#e8463c', '#ffd23f', '#3a7bd5', '#ff7a1a', '#3ddc6a']} value={look.sockColor || look.accent || '#ffffff'} onPick={(c) => setLook('sockColor', c)} />
                {(look.socks === 'crew' || look.socks === 'high') && (
                  <div className="chips"><LookToggle on={look.sockStripes} onClick={() => setLook('sockStripes', !look.sockStripes)}>Stripes (trim colour)</LookToggle></div>
                )}
              </>}
              <div className="sect">Knee pads</div>
              <div className="chips">
                <LookToggle on={look.pads} onClick={() => setLook('pads', !look.pads)}>🦵 Knee pads</LookToggle>
              </div>
              {look.pads && <Swatches colors={PAD_COLORS} value={look.padColor || '#2b2b33'} onPick={(c) => setLook('padColor', c)} />}
            </>}
            {tab === 'team' && <>
              <label className="field">Team name
                <input maxLength={10} value={teamName} onChange={(e) => { setSetting('teamName', e.target.value.toUpperCase()); setTimeout(applyCustom, 0) }} />
              </label>
              <div className="row">
                <button className="btn" onClick={() => { setSetting('partnerSeed', partnerSeed + 1); setTimeout(applyCustom, 0); audio.play('ui_ok') }}><span aria-hidden="true">🎲</span> New partner</button>
              </div>
              <div className="sect">Court</div>
              <Chips options={Object.entries(THEMES).map(([k, t]) => [k, t.label])} value={court} onPick={(v) => setSetting('court', v)} />
              <div className="sect">Ball</div>
              <Chips options={Object.entries(BALLS).map(([k, b]) => [k, b.label])} value={ball} onPick={(v) => setSetting('ball', v)} />
            </>}
          </div>
        </div>
        <button className="big" onClick={done}>DONE</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- online lobby
function Online() {
  const st = useGame((s) => s.net)
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const back = () => { net.leave(); audio.play('ui'); useGame.setState({ screen: 'title' }) }
  const host = async (mode) => { await audio.init(); audio.resume(); audio.play('ui_ok'); net.host(mode) }
  const join = async () => { if (code.trim().length < 5) return; await audio.init(); audio.resume(); audio.play('ui_ok'); net.join(code) }
  const status = st?.status
  const copy = () => { navigator.clipboard?.writeText(st.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }) }

  return (
    <div className="menu overlay">
      <div className="panel online-panel">
        <h2>PLAY ONLINE</h2>
        {(!st?.role || status === 'error' || status === 'lost') && <>
          {status === 'error' && <div className="net-err">⚠ {st.error}</div>}
          {status === 'lost' && <div className="net-err">⚠ Lost connection to the host</div>}
          <div className="sect">Host a game</div>
          <div className="mode-cards">
            <button className="mode-card" onClick={() => host('coop')}><b>CO-OP</b><span>You and a friend against the CPU</span></button>
            <button className="mode-card" onClick={() => host('versus')}><b>VERSUS</b><span>You and a CPU partner against your friend and theirs</span></button>
          </div>
          <div className="sect"><label htmlFor="code-in">Join a friend</label></div>
          <div className="join-row">
            <input id="code-in" className="code-in" maxLength={5} placeholder="CODE" value={code} autoComplete="off" spellCheck={false}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') join() }} />
            <button className="big" disabled={code.length < 5} onClick={join}>JOIN</button>
          </div>
          <p className="note">Your look from Customize comes with you. The host picks difficulty and points.</p>
        </>}
        {st?.role === 'host' && status !== 'error' && <>
          <div className="sect">{st.mode === 'versus' ? 'Versus' : 'Co-op'} · room code</div>
          <div className="room-code" onClick={copy} title="Click to copy">{st.code || '·····'}</div>
          <div className="note">{copied ? 'Copied!' : 'Send this code to your friend (click to copy)'}</div>
          <div className="net-status"><span className="spin" />
            {status === 'opening' ? 'Opening room…' : status === 'connected' ? 'Friend connected! Starting…' : st.left ? 'Your friend left - waiting for someone to join…' : 'Waiting for your friend to join…'}
          </div>
        </>}
        {st?.role === 'guest' && status !== 'error' && <>
          <div className="room-code small">{st.code}</div>
          <div className="net-status"><span className="spin" />{status === 'connected' ? 'Connected! Waiting for the host…' : 'Connecting…'}</div>
        </>}
        <button className="btn" onClick={back}>Back</button>
      </div>
    </div>
  )
}

export function Menus() {
  const screen = useGame((s) => s.screen)
  if (screen === 'title') return <Title />
  if (screen === 'custom') return <Customize />
  if (screen === 'online') return <Online />
  if (screen === 'skills') return <Skills />
  if (screen === 'paused') return <Pause />
  if (screen === 'over') return <GameOver />
  return null
}
