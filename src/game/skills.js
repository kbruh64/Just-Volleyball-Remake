// Skills: 500 of them, all open, pick any 3 for your loadout.
//
// They are built from 12 stats and 22 special abilities:
//   60  single-stat skills   (12 stats x 5 tiers)
//   198 combo skills         (every pair of stats x 3 tiers)
//   132 trade-off skills     (a big boost to one stat for a cost in another)
//   110 special abilities    (22 abilities x 5 tiers)
// The list is generated in a fixed order, so every id stays the same between visits.

export const RARITY = [
  { key: 'common', label: 'Common', color: '#9aa3b2' },
  { key: 'uncommon', label: 'Uncommon', color: '#3ddc6a' },
  { key: 'rare', label: 'Rare', color: '#3a8bff' },
  { key: 'epic', label: 'Epic', color: '#ff5fb7' },
  { key: 'legendary', label: 'Legendary', color: '#ffb020' },
]
const ROMAN = ['I', 'II', 'III', 'IV', 'V']

// value per tier; `fmt` says how to print it. adj / noun name the combos, `cost` prefixes a trade-off's weak side
export const STATS = {
  speed: { label: 'Run speed', icon: '👟', tiers: [0.03, 0.05, 0.08, 0.11, 0.15], cap: 0.25, adj: 'Swift', noun: 'Feet', cost: 'Heavy', base: 'Quick Feet' },
  spike: { label: 'Spike power', icon: '💥', tiers: [0.04, 0.07, 0.1, 0.14, 0.2], cap: 0.32, adj: 'Crushing', noun: 'Hammer', cost: 'Soft', base: 'Big Swing' },
  serve: { label: 'Serve speed', icon: '🚀', tiers: [0.04, 0.07, 0.1, 0.14, 0.2], cap: 0.32, adj: 'Rocket', noun: 'Cannon', cost: 'Lazy', base: 'Power Serve' },
  timing: { label: 'Perfect window', icon: '⏱️', tiers: [0.05, 0.09, 0.13, 0.18, 0.25], cap: 0.45, adj: 'Focused', noun: 'Clock', cost: 'Jittery', base: 'Timing' },
  reach: { label: 'Reach', icon: '🖐️', tiers: [0.04, 0.07, 0.1, 0.14, 0.2], cap: 0.3, adj: 'Long', noun: 'Arms', cost: 'Stubby', base: 'Wingspan' },
  charge: { label: 'Charge speed', icon: '🔋', tiers: [0.1, 0.18, 0.27, 0.38, 0.5], cap: 0.8, adj: 'Charged', noun: 'Battery', cost: 'Drained', base: 'Quick Charge' },
  fire: { label: 'Fire meter gain', icon: '🔥', tiers: [0.1, 0.18, 0.27, 0.38, 0.5], cap: 0.8, adj: 'Blazing', noun: 'Torch', cost: 'Frozen', base: 'Kindling' },
  dive: { label: 'Dive speed', icon: '🐬', tiers: [0.06, 0.1, 0.15, 0.22, 0.3], cap: 0.45, adj: 'Diving', noun: 'Dolphin', cost: 'Stiff', base: 'Dive' },
  block: { label: 'Block height', icon: '🧱', tiers: [0.04, 0.07, 0.1, 0.14, 0.2], cap: 0.3, unit: 'm', adj: 'Towering', noun: 'Wall', cost: 'Short', base: 'Block' },
  pass: { label: 'Pass accuracy', icon: '🛡️', tiers: [0.08, 0.14, 0.2, 0.28, 0.4], cap: 0.6, adj: 'Steady', noun: 'Platform', cost: 'Shaky', base: 'Passing' },
  setting: { label: 'Set accuracy', icon: '🤲', tiers: [0.08, 0.14, 0.2, 0.28, 0.4], cap: 0.6, adj: 'Silky', noun: 'Hands', cost: 'Clumsy', base: 'Setting' },
  aim: { label: 'Aim', icon: '🎯', tiers: [0.08, 0.14, 0.2, 0.28, 0.4], cap: 0.6, adj: 'Sharp', noun: 'Sniper', cost: 'Wild', base: 'Aim' },
}
const STAT_KEYS = Object.keys(STATS)

// special abilities: what they do, by tier
export const SPECIALS = {
  secondWind: { name: 'Second Wind', icon: '🌬️', tiers: [0.15, 0.2, 0.28, 0.36, 0.45], desc: (v) => `Perfect window +${pct(v)} while your team is down by 3 or more` },
  clutch: { name: 'Clutch Gene', icon: '💎', tiers: [0.08, 0.12, 0.17, 0.23, 0.3], desc: (v) => `Perfect window and spike power +${pct(v)} on game point` },
  hotStart: { name: 'Hot Start', icon: '☀️', tiers: [0.6, 1.2, 1.8, 2.4, 3], desc: (v) => `Start every match with ${bars(v)} of the fire meter filled` },
  iceVeins: { name: 'Ice Veins', icon: '🧊', tiers: [0.15, 0.25, 0.35, 0.5, 0.7], desc: (v) => `${pct(v)} chance a GOOD serve becomes PERFECT` },
  luckyBounce: { name: 'Lucky Bounce', icon: '🍀', tiers: [0.1, 0.18, 0.26, 0.35, 0.5], desc: (v) => `${pct(v)} chance a bad pass, dig or set turns out GOOD` },
  streakMaster: { name: 'Streak Master', icon: '📈', tiers: [0.02, 0.03, 0.04, 0.05, 0.06], desc: (v) => `Spike power +${pct(v)} for every PERFECT in your current streak (up to 5)` },
  afterburner: { name: 'Afterburner', icon: '🏎️', tiers: [0.1, 0.15, 0.2, 0.27, 0.35], desc: (v) => `Run speed +${pct(v)} for 2.5 s after you dive` },
  momentum: { name: 'Momentum', icon: '🌊', tiers: [0.04, 0.06, 0.09, 0.12, 0.15], desc: (v) => `Run speed +${pct(v)} in the rally after your team scores` },
  comebackKid: { name: 'Comeback Kid', icon: '🔄', tiers: [0.15, 0.25, 0.35, 0.47, 0.6], desc: (v) => `Losing a point fills ${bars(v)} of the fire meter` },
  sniper: { name: 'Sniper Scope', icon: '🔭', tiers: [0.3, 0.42, 0.55, 0.67, 0.8], desc: (v) => `Spikes land ${pct(v)} closer to where you aim` },
  jumpServe: { name: 'Jump Serve', icon: '🦘', tiers: [0.1, 0.15, 0.21, 0.28, 0.35], desc: (v) => `PERFECT serves fly +${pct(v)} faster` },
  fireStarter: { name: 'Fire Starter', icon: '🧨', tiers: [0.3, 0.6, 0.9, 1.2, 1.5], desc: (v) => `After a fire spike, ${bars(v)} of the meter refills` },
  rallyHeart: { name: 'Rally Heart', icon: '❤️', tiers: [0.1, 0.15, 0.21, 0.28, 0.35], desc: (v) => `Perfect window +${pct(v)} once a rally reaches 6 touches` },
  wall: { name: 'The Wall', icon: '🏰', tiers: [0.08, 0.12, 0.17, 0.23, 0.3], desc: (v) => `Block height +${m(v)}, and every stuff block fills 1 bar of fire` },
  vampire: { name: 'Vampire', icon: '🧛', tiers: [0.2, 0.35, 0.5, 0.65, 0.8], desc: (v) => `Every kill you hit fills ${bars(v)} of the fire meter` },
  aceHunter: { name: 'Ace Hunter', icon: '🏹', tiers: [0.3, 0.5, 0.7, 0.95, 1.2], desc: (v) => `Every ace you serve fills ${bars(v)} of the fire meter` },
  overcharge: { name: 'Overcharge', icon: '⚡', tiers: [0.05, 0.09, 0.14, 0.19, 0.25], desc: (v) => `Keep charging past full for up to +${pct(v)} extra power` },
  sandShark: { name: 'Sand Shark', icon: '🦈', tiers: [0.1, 0.17, 0.24, 0.32, 0.4], desc: (v) => `Dives go +${pct(v)} faster and reach +${pct(v / 2)} further for the ball` },
  turbo: { name: 'Home Turf', icon: '🌀', tiers: [0.04, 0.06, 0.09, 0.11, 0.14], desc: (v) => `Run speed +${pct(v)} while the ball is on your side` },
  thunderClap: { name: 'Thunder Clap', icon: '🌩️', tiers: [0.05, 0.09, 0.14, 0.19, 0.25], desc: (v) => `MAX POWER spikes hit +${pct(v)} harder` },
  showboat: { name: 'Showboat', icon: '🌟', tiers: [0.1, 0.17, 0.24, 0.32, 0.4], desc: (v) => `Every PERFECT touch fills an extra ${bars(v)} of fire` },
  ironPlatform: { name: 'Iron Platform', icon: '⚓', tiers: [0.15, 0.23, 0.31, 0.4, 0.5], desc: (v) => `Perfect window +${pct(v)} when receiving a serve` },
}

const pct = (v) => Math.round(v * 100) + '%'
const m = (v) => Math.round(v * 100) + ' cm' // a number never breaks from its unit
const bars = (v) => (v >= 3 ? 'all 3 bars' : `${+(v).toFixed(1)} bar${v === 1 ? '' : 's'}`)
const fmtStat = (k, v) => {
  const s = STATS[k]
  const sign = v >= 0 ? '+' : '−'
  return `${s.label} ${sign}${s.unit === 'm' ? m(Math.abs(v)) : pct(Math.abs(v))}`
}

function build() {
  const out = []
  const add = (o) => { o.lines = o.lines || o.stats.map(([k, v]) => fmtStat(k, v)); out.push(o) }
  // singles
  for (const k of STAT_KEYS) {
    const s = STATS[k]
    s.tiers.forEach((v, t) => add({ id: `s.${k}.${t + 1}`, name: `${s.base} ${ROMAN[t]}`, kind: 'stat', rarity: t, icons: [s.icon], stats: [[k, v]] }))
  }
  // combos: two stats at 65% of the same tier each
  for (let i = 0; i < STAT_KEYS.length; i++) {
    for (let j = i + 1; j < STAT_KEYS.length; j++) {
      const a = STAT_KEYS[i], b = STAT_KEYS[j]
      for (const t of [1, 2, 3]) {
        add({ id: `c.${a}.${b}.${t + 1}`, name: `${STATS[a].adj} ${STATS[b].noun} ${ROMAN[t]}`, kind: 'combo', rarity: t, icons: [STATS[a].icon, STATS[b].icon],
          stats: [[a, round(STATS[a].tiers[t] * 0.65)], [b, round(STATS[b].tiers[t] * 0.65)]] })
      }
    }
  }
  // trade-offs: more than a legendary single in one stat, paid for in another
  for (const a of STAT_KEYS) {
    for (const b of STAT_KEYS) {
      if (a === b) continue
      add({ id: `t.${a}.${b}`, name: `${STATS[b].cost} ${STATS[a].noun}`, kind: 'tradeoff', rarity: 3, icons: [STATS[a].icon, STATS[b].icon],
        stats: [[a, round(STATS[a].tiers[4] * 1.25)], [b, -round(STATS[b].tiers[2])]] })
    }
  }
  // specials
  for (const [k, sp] of Object.entries(SPECIALS)) {
    sp.tiers.forEach((v, t) => add({ id: `x.${k}.${t + 1}`, name: `${sp.name} ${ROMAN[t]}`, kind: 'special', rarity: t, icons: [sp.icon], stats: [], special: [k, v], lines: [sp.desc(v)] }))
  }
  return out
}
const round = (v) => Math.round(v * 1000) / 1000

export const SKILLS = build()
export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]))
export const LOADOUT_SIZE = 3
export const KINDS = [['all', 'All'], ['stat', 'Stats'], ['combo', 'Combos'], ['tradeoff', 'Trade-offs'], ['special', 'Specials']]

/** add up a loadout: stat bonuses (capped) and special abilities (the strongest of each) */
export function computeMods(ids) {
  const mods = { sp: {}, ids: [] }
  for (const k of STAT_KEYS) mods[k] = 0
  for (const id of ids || []) {
    const s = SKILL_BY_ID[id]
    if (!s) continue
    mods.ids.push(id)
    for (const [k, v] of s.stats) mods[k] += v
    if (s.special) mods.sp[s.special[0]] = Math.max(mods.sp[s.special[0]] || 0, s.special[1])
  }
  for (const k of STAT_KEYS) mods[k] = Math.max(-0.5, Math.min(STATS[k].cap, mods[k]))
  return mods
}

if (import.meta.env?.DEV && SKILLS.length !== 500) console.error('skills: expected 500, got', SKILLS.length)
if (import.meta.env?.DEV && new Set(SKILLS.map((s) => s.name)).size !== SKILLS.length) console.error('skills: duplicate names')
