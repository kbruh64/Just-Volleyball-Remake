import { useMemo, useRef, useState } from 'react'
import { useGame } from '../store'
import { audio } from '../game/audio'
import { SKILLS, SKILL_BY_ID, RARITY, KINDS, LOADOUT_SIZE } from '../game/skills'

const KIND_LABEL = { stat: 'Stat', combo: 'Combo', tradeoff: 'Trade-off', special: 'Special' }

export function SkillIcon({ s, small }) {
  const r = RARITY[s.rarity]
  return (
    <span className={'skill-icon' + (small ? ' small' : '')} style={{ '--rc': r.color }} aria-hidden="true">
      <span>{s.icons[0]}</span>
      {s.icons[1] && <span className="skill-icon-2">{s.icons[1]}</span>}
    </span>
  )
}

const rank = (s, q) => { const n = s.name.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3 }

function setLoadout(ids) {
  useGame.getState().setSetting('loadout', ids.slice(0, LOADOUT_SIZE))
}

/** The skill picker: 500 skills, all open, three slots. */
export function Skills() {
  const loadout = useGame((s) => s.loadout)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('all')
  const [rarity, setRarity] = useState(-1)
  const [selId, setSelId] = useState(loadout[0] || SKILLS[0].id)
  const sel = SKILL_BY_ID[selId]
  const lastClick = useRef({ id: null, t: 0 })

  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const full = words.join(' ')
    const hits = SKILLS.filter((s) => (kind === 'all' || s.kind === kind) && (rarity < 0 || s.rarity === rarity) &&
      words.every((w) => (s.name + ' ' + s.lines.join(' ')).toLowerCase().includes(w)))
    // a name that matches what you typed comes first (stable sort keeps the rest in order)
    if (full) hits.sort((a, b) => rank(a, full) - rank(b, full))
    return hits
  }, [q, kind, rarity])

  const equipped = (id) => loadout.includes(id)
  const equip = (id) => {
    if (equipped(id) || loadout.length >= LOADOUT_SIZE) return
    setLoadout([...loadout, id]); audio.play('ui_ok')
  }
  const remove = (id) => { setLoadout(loadout.filter((x) => x !== id)); audio.play('ui') }
  const swap = (i, id) => { const n = [...loadout]; n[i] = id; setLoadout(n); audio.play('ui_ok') }
  const random = () => {
    const pool = [...SKILLS]
    const pick = []
    while (pick.length < LOADOUT_SIZE) {
      const s = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
      if (!pick.some((p) => SKILL_BY_ID[p].special && s.special && SKILL_BY_ID[p].special[0] === s.special[0])) pick.push(s.id)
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

  return (
    <div className="menu overlay">
      <div className="panel skills-panel">
        <div className="skills-head">
          <h2>SKILLS</h2>
          <p className="skills-sub">All 500 are yours. Pick any {LOADOUT_SIZE} to take into a match.</p>
          <button className="big" onClick={done}>DONE</button>
        </div>

        <div className="loadout" aria-label="Your loadout">
          {Array.from({ length: LOADOUT_SIZE }, (_, i) => {
            const s = SKILL_BY_ID[loadout[i]]
            return s ? (
              <div key={i} className={'slot' + (s.id === selId ? ' on' : '')} style={{ '--rc': RARITY[s.rarity].color }}>
                <button className="slot-main" onClick={() => setSelId(s.id)}>
                  <SkillIcon s={s} />
                  <span className="slot-text"><b>{s.name}</b><small>{s.lines.join(' · ')}</small></span>
                </button>
                <button className="slot-x" aria-label={'Remove ' + s.name} onClick={() => remove(s.id)}>✕</button>
              </div>
            ) : (
              <div key={i} className="slot empty"><span className="slot-num">{i + 1}</span> Empty slot</div>
            )
          })}
          <div className="loadout-tools">
            <button className="btn" onClick={random}><span aria-hidden="true">🎲</span> Random</button>
            <button className="btn" disabled={!loadout.length} onClick={() => { setLoadout([]); audio.play('ui') }}>Clear</button>
          </div>
        </div>

        <div className="skills-body">
          <div className="skills-browse">
            <div className="skills-filters">
              <input className="skills-search" type="search" placeholder="Search 500 skills: fire, dive, serve..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search skills" />
              <div className="seg seg-sm" role="radiogroup" aria-label="Kind">
                {KINDS.map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} className={'seg-opt' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{l}</button>
                ))}
              </div>
              <div className="rarity-chips" role="radiogroup" aria-label="Rarity">
                <button type="button" role="radio" aria-checked={rarity < 0} className={'chip' + (rarity < 0 ? ' on' : '')} onClick={() => setRarity(-1)}>Any rarity</button>
                {RARITY.map((r, i) => (
                  <button key={r.key} type="button" role="radio" aria-checked={rarity === i} className={'chip' + (rarity === i ? ' on' : '')} onClick={() => setRarity(i)}>
                    <span className="dot" style={{ background: r.color }} /> {r.label}
                  </button>
                ))}
              </div>
              <div className="skills-count">{list.length === SKILLS.length ? 'All 500 skills' : `${list.length} of 500 skills`}</div>
            </div>
            <div className="skills-grid">
              {list.map((s) => (
                <button key={s.id} className={'pick-card' + (s.id === selId ? ' sel' : '') + (equipped(s.id) ? ' eq' : '')}
                  style={{ '--rc': RARITY[s.rarity].color }} onClick={() => pickCard(s.id)}>
                  <SkillIcon s={s} small />
                  <span className="pick-card-text"><b>{s.name}</b><small>{s.lines.join(' · ')}</small></span>
                  {equipped(s.id) && <span className="eq-tag">✓</span>}
                </button>
              ))}
              {!list.length && <p className="skills-none">No skill matches that. Try another word.</p>}
            </div>
          </div>

          {sel && (
            <aside className="skill-detail" style={{ '--rc': RARITY[sel.rarity].color }}>
              <SkillIcon s={sel} />
              <div className="skill-detail-tags"><span className="rar">{RARITY[sel.rarity].label}</span> · {KIND_LABEL[sel.kind]}</div>
              <h3>{sel.name}</h3>
              <ul>
                {sel.stats.length ? sel.stats.map(([k, v], i) => <li key={k} className={v < 0 ? 'neg' : 'pos'}>{sel.lines[i]}</li>) : sel.lines.map((l) => <li key={l} className="pos">{l}</li>)}
              </ul>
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

/** the three equipped skills in the corner of the match HUD; a special lights up when it fires */
export function SkillBadges({ ping, offset }) {
  const loadout = useGame((s) => s.loadout)
  if (!loadout.length) return null
  return (
    <div className={'skill-badges' + (offset ? ' offset' : '')}>
      {loadout.map((id) => {
        const s = SKILL_BY_ID[id]
        if (!s) return null
        const hot = ping && s.special && s.special[0] === ping.key
        return (
          <span key={id + (hot ? ping.id : '')} className={'skill-badge' + (hot ? ' hot' : '')} title={s.name + ': ' + s.lines.join(', ')}>
            <SkillIcon s={s} small />
            {hot && <span className="skill-badge-pop">{ping.text}!</span>}
          </span>
        )
      })}
    </div>
  )
}
