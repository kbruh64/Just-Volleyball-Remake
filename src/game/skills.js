// Skills: 500 different abilities, all open, pick any 3.
//
// Every skill is one TRIGGER (something that happens in a match) paired with one EFFECT (what it does
// then). There are 21 triggers and 24 effects, and no two skills share both, so each one plays
// differently: "Killer Sprint" makes you fast after a kill, "Underdog Bullet Time" slows the game when you
// are down by 3, "Clutch Quicksand" bogs the other team down on game point.
// Rare triggers (an ace, a block, game point) pay out more than frequent ones (every jump, every serve).
// The list is built in a fixed order, so ids stay the same between visits.

export const RARITY = [
  { key: 'common', label: 'Common', color: '#9aa3b2' },
  { key: 'uncommon', label: 'Uncommon', color: '#3ddc6a' },
  { key: 'rare', label: 'Rare', color: '#3a8bff' },
  { key: 'epic', label: 'Epic', color: '#ff5fb7' },
  { key: 'legendary', label: 'Legendary', color: '#ffb020' },
]

// f: how much the effect is scaled (frequent triggers get less), adj: the first word of the name
export const TRIGGERS = {
  perfect: { when: 'you make a PERFECT touch', adj: 'Flawless', icon: '✨', f: 0.55 },
  jump: { when: 'you jump', adj: 'Skybound', icon: '🦘', f: 0.5 },
  serve: { when: 'you serve', adj: "Server's", icon: '🏐', f: 0.6 },
  dive: { when: 'you dive', adj: 'Diving', icon: '🐬', f: 0.7 },
  rallyStart: { when: 'a rally starts', adj: 'Opening', icon: '🔔', f: 0.5, span: 'rally' },
  dig: { when: 'you dig the ball up', adj: 'Scrappy', icon: '⛏️', f: 0.9 },
  partnerSet: { when: 'your partner sets you', adj: 'Tandem', icon: '🤝', f: 0.75 },
  longRally: { when: 'a rally reaches 6 touches', adj: 'Marathon', icon: '⏳', f: 1 },
  streak: { when: 'you make 3 PERFECTs in a row', adj: 'Streaking', icon: '📈', f: 1.2 },
  miss: { when: 'you mess up a touch', adj: 'Shake-Off', icon: '😤', f: 1 },
  pointWon: { when: 'your team scores', adj: "Winner's", icon: '🏆', f: 0.8, span: 'next' },
  pointLost: { when: 'your team loses a point', adj: 'Comeback', icon: '🔄', f: 0.9, span: 'next' },
  oppError: { when: 'the other team makes an error', adj: 'Opportunist', icon: '🦊', f: 1.1, span: 'next' },
  kill: { when: 'you score with a spike', adj: 'Killer', icon: '💀', f: 1.3, span: 'next' },
  ace: { when: 'you serve an ace', adj: 'Ace', icon: '🂡', f: 1.6, span: 'next' },
  block: { when: 'you block the ball', adj: 'Fortress', icon: '🧱', f: 1.5 },
  maxPower: { when: 'you hit a MAX POWER spike', adj: 'Overdrive', icon: '⚡', f: 1.3 },
  fireSpike: { when: 'you hit a FIRE SPIKE', adj: 'Inferno', icon: '🔥', f: 1.4 },
  trailing: { when: 'a rally starts with your team down by 3+', adj: 'Underdog', icon: '🐶', f: 1.5, span: 'rally' },
  gamePoint: { when: 'a rally starts on game point', adj: 'Clutch', icon: '💎', f: 1.6, span: 'rally' },
  firstServe: { when: 'the match starts (first rally)', adj: 'Kickoff', icon: '🎬', f: 2, span: 'rally' },
}

// v: the base amount (times the trigger's f), d: how long it lasts (seconds, times the trigger's f, at least 3),
// say: how it reads. Some are one-shot ("your next spike"), some are timed buffs, some hit the other team.
const P = (v) => Math.round(v * 100) + '%'
const dur = (d) => (d === 'rally' ? 'for the whole rally' : d === 'next' ? 'for the whole next rally' : `for ${d} s`)
export const EFFECTS = {
  spark: { noun: 'Spark', icon: '🔥', v: 0.55, say: (v) => `fill ${bars(v)} of your fire meter` },
  sprint: { noun: 'Sprint', icon: '👟', v: 0.18, d: 4, stat: 'speed', say: (v, d) => `run speed +${P(v)} ${dur(d)}` },
  hammer: { noun: 'Hammer', icon: '💥', v: 0.22, next: 'spike', say: (v) => `your next spike hits +${P(v)} harder` },
  cannon: { noun: 'Cannon', icon: '🚀', v: 0.22, next: 'serve', say: (v) => `your next serve flies +${P(v)} faster` },
  focus: { noun: 'Focus', icon: '⏱️', v: 0.3, d: 5, stat: 'timing', say: (v, d) => `PERFECT window +${P(v)} ${dur(d)}` },
  reach: { noun: 'Reach', icon: '🖐️', v: 0.18, d: 5, stat: 'reach', say: (v, d) => `reach +${P(v)} ${dur(d)}` },
  instinct: { noun: 'Instinct', icon: '🧠', v: 0.45, chance: true, say: (v) => `${P(Math.min(1, v))} chance your next touch is an automatic PERFECT` },
  battery: { noun: 'Battery', icon: '🔋', v: 0.5, d: 5, stat: 'charge', say: (v, d) => `charge +${P(v)} faster ${dur(d)}` },
  dolphin: { noun: 'Dolphin', icon: '🌊', v: 0.3, d: 5, stat: 'dive', say: (v, d) => `dives +${P(v)} faster ${dur(d)}` },
  tower: { noun: 'Tower', icon: '🏰', v: 0.13, d: 5, stat: 'block', say: (v, d) => `block +${Math.round(v * 100)} cm higher ${dur(d)}` },
  scope: { noun: 'Scope', icon: '🎯', v: 0.35, d: 5, stat: 'aim', say: (v, d) => `aim +${P(v)} sharper ${dur(d)}` },
  bullet: { noun: 'Bullet Time', icon: '🐢', v: 0.75, say: (v) => `the next time the ball comes to your side, the game goes slow-motion for ${+(v).toFixed(1)} s` },
  quicksand: { noun: 'Quicksand', icon: '⏬', v: 0.16, d: 5, foe: 'slow', say: (v, d) => `the other team runs ${P(v)} slower ${dur(d)}` },
  dampener: { noun: 'Dampener', icon: '🧽', v: 0.2, d: 6, foe: 'weak', say: (v, d) => `the other team spikes ${P(v)} softer ${dur(d)}` },
  mindGames: { noun: 'Mind Games', icon: '🌀', v: 0.18, d: 6, foe: 'rattle', say: (v, d) => `the other team's touches get ${P(v)} sloppier ${dur(d)}` },
  telepathy: { noun: 'Telepathy', icon: '📡', v: 0.6, d: 6, stat: 'mateSet', say: (v, d) => `your partner's sets are ${P(Math.min(0.9, v))} more accurate ${dur(d)}` },
  platform: { noun: 'Platform', icon: '🛡️', v: 0.4, d: 5, stat: 'pass', say: (v, d) => `passes and digs +${P(v)} more accurate ${dur(d)}` },
  silk: { noun: 'Silk', icon: '🤲', v: 0.4, d: 5, stat: 'setting', say: (v, d) => `sets +${P(v)} more accurate ${dur(d)}` },
  shield: { noun: 'Shield', icon: '🔰', v: 1, once: 'shield', say: () => 'your next bad touch keeps your PERFECT streak alive' },
  clover: { noun: 'Clover', icon: '🍀', v: 0.35, d: 5, stat: 'luck', say: (v, d) => `${P(Math.min(0.9, v))} chance bad touches turn GOOD ${dur(d)}` },
  rocket: { noun: 'Rocket', icon: '🛫', v: 1, once: 'powerServe', say: () => 'your next serve is a full-power serve, no charging needed' },
  capacitor: { noun: 'Capacitor', icon: '🔌', v: 1, once: 'instantCharge', say: () => 'your next spike or serve charges to full instantly' },
  zone: { noun: 'Zone', icon: '🧘', v: 0.09, d: 5, stat: 'zone', say: (v, d) => `speed, power and PERFECT window all +${P(v)} ${dur(d)}` },
  ghost: { noun: 'Ghost Ball', icon: '👻', v: 1, d: 3, foe: 'ghost', say: (v, d) => `the other team can't block ${dur(d)}` },
}
const bars = (v) => (v >= 2.95 ? 'all 3 bars' : `${+(v).toFixed(1)} bar${Math.abs(v - 1) < 0.05 ? '' : 's'}`)

// pairs that make no sense or loop on themselves
const SKIP = new Set(['dive:dolphin', 'serve:cannon', 'serve:rocket', 'fireSpike:spark'])
const BIG = new Set(['instinct', 'bullet', 'ghost', 'shield', 'rocket', 'capacitor', 'zone', 'mindGames'])

function build() {
  const out = []
  for (const [tk, T] of Object.entries(TRIGGERS)) {
    for (const [ek, E] of Object.entries(EFFECTS)) {
      if (SKIP.has(tk + ':' + ek)) continue
      const f = T.f
      let v = E.v * (E.once ? 1 : f)
      if (E.chance) v = Math.min(1, v)
      if (ek === 'spark') v = Math.min(3, v)
      v = Math.round(v * 100) / 100
      const d = !E.d ? 0 : T.span || Math.max(3, Math.round(E.d * Math.min(1.4, 0.6 + f * 0.5)))
      const score = f + (BIG.has(ek) ? 0.6 : 0)
      const rarity = score < 0.7 ? 0 : score < 1 ? 1 : score < 1.35 ? 2 : score < 1.75 ? 3 : 4
      out.push({
        id: `${tk}.${ek}`, name: `${T.adj} ${E.noun}`, trigger: tk, effect: ek, v, d, rarity, icons: [E.icon, T.icon],
        when: 'When ' + T.when, does: E.say(v, d),
      })
    }
  }
  return out
}

export const SKILLS = build()
for (const s of SKILLS) s.lines = [s.when, s.does]
export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]))
export const LOADOUT_SIZE = 3
export const TRIGGER_OPTIONS = [['all', 'Any trigger'], ...Object.entries(TRIGGERS).map(([k, t]) => [k, 'When ' + t.when])]
export const EFFECT_OPTIONS = [['all', 'Any effect'], ...Object.entries(EFFECTS).map(([k, e]) => [k, e.noun])]

/** the loadout's skills, grouped by trigger, for the match to fire */
export function loadoutSkills(ids) {
  return (ids || []).map((id) => SKILL_BY_ID[id]).filter(Boolean).slice(0, LOADOUT_SIZE)
}

if (import.meta.env?.DEV && SKILLS.length !== 500) console.error('skills: expected 500, got', SKILLS.length)
if (import.meta.env?.DEV && new Set(SKILLS.map((s) => s.name)).size !== SKILLS.length) console.error('skills: duplicate names')
