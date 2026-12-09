import { useEffect, useMemo, useRef, useState } from 'react'
import { useGame } from '../store'
import { audio } from '../game/audio'
import { SKILLS, SKILL_BY_ID, RARITY, LOADOUT_SIZE, TRIGGER_OPTIONS, EFFECT_OPTIONS } from '../game/skills'
import { Glyph } from './Glyphs'

/** a skill's tile: its effect drawn big on its rarity colour, its trigger in the corner badge */
export function SkillIcon({ s, small }) {
  return (
    <span className={'skill-icon' + (small ? ' small' : '')} style={{ '--rc': RARITY[s.rarity].color }} aria-hidden="true">
      <Glyph name={s.effect} className="skill-glyph" />
      <span className="skill-trig"><Glyph name={s.trigger} /></span>
    </span>
  )
}

function setLoadout(ids) {
  useGame.getState().setSetting('loadout', ids.slice(0, LOADOUT_SIZE))
}
const rank = (s, q) => { const n = s.name.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3 }

/** The skill picker: 1000 different skills, all open, three slots. */
export function Skills() {
  const loadout = useGame((s) => s.loadout).filter((id) => SKILL_BY_ID[id])
  const [q, setQ] = useState('')
  const [trigger, setTrigger] = useState('all')
  const [effect, setEffect] = useState('all')
  const [rarity, setRarity] = useState(-1)
  const [selId, setSelId] = useState(loadout[0] || SKILLS[0].id)
  const lastClick = useRef({ id: null, t: 0 })
  const sel = SKILL_BY_ID[selId]

  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const full = words.join(' ')
    const hits = SKILLS.filter((s) => (trigger === 'all' || s.trigger === trigger) && (effect === 'all' || s.effect === effect) &&
      (rarity < 0 || s.rarity === rarity) && words.every((w) => (s.name + ' ' + s.when + ' ' + s.does).toLowerCase().includes(w)))
    if (full) hits.sort((a, b) => rank(a, full) - rank(b, full))
    return hits
  }, [q, trigger, effect, rarity])

  const equipped = (id) => loadout.includes(id)
  const equip = (id) => {
    if (equipped(id) || loadout.length >= LOADOUT_SIZE) return
    setLoadout([...loadout, id]); audio.play('ui_ok')
  }
  const remove = (id) => { setLoadout(loadout.filter((x) => x !== id)); audio.play('ui') }
  const swap = (i, id) => { const n = [...loadout]; n[i] = id; setLoadout(n); audio.play('ui_ok') }
  const random = () => {
    const pick = []
    while (pick.length < LOADOUT_SIZE) {
      const s = SKILLS[Math.floor(Math.random() * SKILLS.length)]
      if (!pick.some((id) => SKILL_BY_ID[id].trigger === s.trigger || SKILL_BY_ID[id].effect === s.effect)) pick.push(s.id)
    }
    setLoadout(pick); setSelId(pick[0]); audio.play('ui_ok')
  }
  // click selects; a second click on the same card soon after equips it
  const pickCard = (id) => {
    const now = performance.now(), L = lastClick.current
    if (L.id === id && now - L.t < 400) equip(id)
    lastClick.current = { id, t: now }
    setSelId(id)
  }
  const done = () => { audio.play('ui_ok'); useGame.setState({ screen: 'title' }) }
  const filtered = trigger !== 'all' || effect !== 'all' || rarity >= 0 || q

  return (
    <div className="menu overlay">
      <div className="panel skills-panel">
        <div className="skills-head">
          <h2>SKILLS</h2>
          <p className="skills-sub">{SKILLS.length} different skills, all yours. Each one is a trigger and an effect. Pick any {LOADOUT_SIZE}.</p>
          <button className="big" onClick={done}>DONE</button>
        </div>

        <div className="loadout" aria-label="Your loadout">
          {Array.from({ length: LOADOUT_SIZE }, (_, i) => {
            const s = SKILL_BY_ID[loadout[i]]
            return s ? (
              <div key={i} className={'slot' + (s.id === selId ? ' on' : '')} style={{ '--rc': RARITY[s.rarity].color }}>
                <button className="slot-main" onClick={() => setSelId(s.id)}>
                  <SkillIcon s={s} />
                  <span className="slot-text"><b>{s.name}</b><small>{s.when}: {s.does}</small></span>
                </button>
                <button className="slot-x" aria-label={'Remove ' + s.name} onClick={() => remove(s.id)}>✕</button>
              </div>
            ) : (
              <div key={i} className="slot empty"><span className="slot-num">{i + 1}</span> Empty slot</div>
            )
          })}
          <div className="loadout-tools">
            <button className="btn" onClick={random}>Random</button>
            <button className="btn" disabled={!loadout.length} onClick={() => { setLoadout([]); audio.play('ui') }}>Clear</button>
          </div>
        </div>

        <div className="skills-body">
          <div className="skills-browse">
            <div className="skills-filters">
              <input className="skills-search" type="search" placeholder="Search: slow-motion, block, fire..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search skills" />
              <select className="skills-select" value={trigger} onChange={(e) => setTrigger(e.target.value)} aria-label="Trigger">
                {TRIGGER_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <select className="skills-select" value={effect} onChange={(e) => setEffect(e.target.value)} aria-label="Effect">
                {EFFECT_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="skills-filters">
              <div className="rarity-chips" role="radiogroup" aria-label="Rarity">
                <button type="button" role="radio" aria-checked={rarity < 0} className={'chip' + (rarity < 0 ? ' on' : '')} onClick={() => setRarity(-1)}>Any rarity</button>
                {RARITY.map((r, i) => (
                  <button key={r.key} type="button" role="radio" aria-checked={rarity === i} className={'chip' + (rarity === i ? ' on' : '')} onClick={() => setRarity(i)}>
                    <span className="dot" style={{ background: r.color }} /> {r.label}
                  </button>
                ))}
              </div>
              {filtered && <button className="btn btn-quiet" onClick={() => { setQ(''); setTrigger('all'); setEffect('all'); setRarity(-1) }}>Reset filters</button>}
              <div className="skills-count">{list.length === SKILLS.length ? `All ${SKILLS.length} skills` : `${list.length} of ${SKILLS.length} skills`}</div>
            </div>
            <div className="skills-grid">
              {list.map((s) => (
                <button key={s.id} className={'pick-card' + (s.id === selId ? ' sel' : '') + (equipped(s.id) ? ' eq' : '')}
                  style={{ '--rc': RARITY[s.rarity].color }} onClick={() => pickCard(s.id)}>
                  <SkillIcon s={s} small />
                  <span className="pick-card-text"><b>{s.name}</b><small>{s.does}</small></span>
                  {equipped(s.id) && <span className="eq-tag">✓</span>}
                </button>
              ))}
              {!list.length && <p className="skills-none">No skill matches that. Try another word or reset the filters.</p>}
            </div>
          </div>

          {sel && (
            <aside className="skill-detail" style={{ '--rc': RARITY[sel.rarity].color }}>
              <SkillIcon s={sel} />
              <div className="skill-detail-tags"><span className="rar">{RARITY[sel.rarity].label}</span></div>
              <h3>{sel.name}</h3>
              <dl className="skill-rule">
                <dt><Glyph name={sel.trigger} /> When</dt><dd>{sel.when.replace(/^When /, '')}</dd>
                <dt><Glyph name={sel.effect} /> Then</dt><dd>{sel.does}</dd>
              </dl>
              {equipped(sel.id) ? (
                <button className="btn btn-lg" onClick={() => remove(sel.id)}>Unequip</button>
              ) : loadout.length < LOADOUT_SIZE ? (
                <button className="big" onClick={() => equip(sel.id)}>EQUIP</button>
              ) : (
                <div className="swap">
                  <p>Your 3 slots are full. Swap it in for:</p>
                  {loadout.map((id, i) => (
                    <button key={id} className="btn" onClick={() => swap(i, sel.id)}>
                      <SkillIcon s={SKILL_BY_ID[id]} small /> {SKILL_BY_ID[id].name}
                    </button>
                  ))}
                </div>
              )}
              <p className="skill-tip">Tip: double-click a skill to equip it.</p>
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}

const STATE_LABEL = { on: 'ACTIVE', ready: 'READY', wait: 'NEXT RALLY' }

/** Your three skills in the match HUD, each saying plainly whether it is active, primed, waiting or idle. */
export function SkillBadges({ ping, offset }) {
  const loadout = useGame((s) => s.loadout)
  const state = useGame((s) => s.skillState)
  const [, tick] = useState(0)
  // timed effects count down locally from what the match last said
  const at = useRef(0)
  useEffect(() => { at.current = performance.now() }, [state])
  const timed = state?.list.some((x) => x.st === 'on' && x.left !== null)
  useEffect(() => {
    if (!timed) return
    const t = setInterval(() => tick((x) => x + 1), 100)
    return () => clearInterval(t)
  }, [timed, state])

  const skills = loadout.map((id) => SKILL_BY_ID[id]).filter(Boolean)
  if (!skills.length) return null
  const since = (performance.now() - at.current) / 1000
  return (
    <div className={'skill-hud' + (offset ? ' offset' : '')}>
      {skills.map((s) => {
        const info = state?.list.find((x) => x.id === s.id)
        let st = info?.st || 'idle'
        const left = info && info.left !== null ? info.left - since : null
        if (st === 'on' && left !== null && left <= 0) st = 'idle'
        const hot = ping && ping.skill === s.id
        return (
          <div key={s.id} className={'skill-row ' + st} style={{ '--rc': RARITY[s.rarity].color }}>
            <span key={hot ? ping.id : 'x'} className={'skill-row-icon' + (hot ? ' hot' : '')}><SkillIcon s={s} small /></span>
            <span className="skill-row-text">
              <b>{s.name}</b>
              <small>{st === 'idle' ? s.when.replace(/^When /, 'when ') : STATE_LABEL[st] + (st === 'on' ? (left !== null ? ` · ${Math.ceil(left)} s` : ' · this rally') : '')}</small>
            </span>
            {st === 'on' && left !== null && info.left > 0 && (
              <span className="skill-row-bar"><i style={{ width: `${Math.max(0, Math.min(100, (left / info.left) * 100))}%` }} /></span>
            )}
          </div>
        )
      })}
      {ping && <div key={ping.id} className="skill-callout">{ping.text}!</div>}
    </div>
  )
}
