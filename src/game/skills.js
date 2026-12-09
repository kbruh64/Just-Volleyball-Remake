// Skills: 1000 different abilities, all open, pick any 3.
//
// Every skill is one TRIGGER (something that happens in a match) paired with one EFFECT (what it does
// then). There are 25 triggers and 40 effects, and no two skills share both, so each one plays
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
  setTouch: { when: 'you set the ball', adj: 'Playmaker', icon: '🙌', f: 0.65 },
  receive: { when: "you pass the other team's serve", adj: "Receiver's", icon: '📥', f: 0.85 },
  tip: { when: 'you tip the ball over', adj: 'Sneaky', icon: '🤫', f: 1 },
  blocked: { when: 'your spike gets blocked', adj: 'Stubborn', icon: '🪨', f: 1.2 },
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
  spring: { noun: 'Spring', v: 0.22, d: 5, stat: 'jump', say: (v, d) => `you jump ${P(v)} higher ${dur(d)}` },
  feather: { noun: 'Feather', v: 0.3, d: 5, stat: 'hang', say: (v, d) => `you fall ${P(Math.min(0.6, v))} slower in the air (more hang time) ${dur(d)}` },
  freeze: { noun: 'Freeze', v: 0.7, next: 'freeze', say: (v) => `the next time the ball crosses to the other side, they freeze in place for ${secs(Math.max(0.4, v))}` },
  drill: { noun: 'Drill', v: 1, once: 'pierce', say: () => 'your next spike goes straight through the block' },
  homing: { noun: 'Homing', v: 1, once: 'seek', say: () => 'your next spike aims itself at the biggest gap in their court' },
  lifeline: { noun: 'Lifeline', v: 1, once: 'save', say: () => 'the next ball that would land in on your side pops back up instead' },
  slipstream: { noun: 'Slipstream', v: 0.18, d: 6, stat: 'mateSpeed', say: (v, d) => `your partner runs ${P(v)} faster ${dur(d)}` },
  shrink: { noun: 'Shrink Ray', v: 0.16, d: 5, foe: 'short', say: (v, d) => `the other team's reach is ${P(Math.min(0.5, v))} shorter ${dur(d)}` },
  jinx: { noun: 'Jinx', v: 1, flat: true, d: 5, foe: 'jinx', say: (v, d) => `the other team can't make a PERFECT touch ${dur(d)}` },
  headwind: { noun: 'Headwind', v: 0.2, foeOnce: 'headwind', say: (v) => `the other team's next serve flies ${P(Math.min(0.5, v))} slower` },
  blindfold: { noun: 'Blindfold', v: 0.4, d: 5, foe: 'blind', say: (v, d) => `the other team reacts ${secs(v)} late and loses its landing marker ${dur(d)}` },
  echo: { noun: 'Echo', v: 1, echo: true, say: () => 'your other two skills go off again right away' },
  bodyguard: { noun: 'Bodyguard', v: 0.14, d: 6, stat: 'mateBlock', say: (v, d) => `your partner blocks ${Math.round(v * 100)} cm higher ${dur(d)}` },
  pepTalk: { noun: 'Pep Talk', v: 1, once: 'pep', say: () => "your partner's next touch is an automatic PERFECT" },
  fuel: { noun: 'Fuel Line', v: 0.22, d: 6, stat: 'fuel', say: (v, d) => `every touch you make adds ${bars(v)} to your fire meter ${dur(d)}` },
  pinpoint: { noun: 'Pinpoint', v: 1, once: 'pinServe', say: () => 'your next serve lands exactly where you aim, however you time it' },
}
const secs = (v) => `${+(v).toFixed(1)} s`
const bars = (v) => (v >= 2.95 ? 'all 3 bars' : `${+(v).toFixed(1)} bar${Math.abs(v - 1) < 0.05 ? '' : 's'}`)

// every pair works: one that feeds itself ("when you serve: your next serve flies faster") primes the next one
const SKIP = new Set()
const BIG = new Set(['instinct', 'bullet', 'ghost', 'shield', 'rocket', 'capacitor', 'zone', 'mindGames',
  'freeze', 'drill', 'homing', 'lifeline', 'jinx', 'echo', 'pepTalk'])

function build() {
  const out = []
  for (const [tk, T] of Object.entries(TRIGGERS)) {
    for (const [ek, E] of Object.entries(EFFECTS)) {
      if (SKIP.has(tk + ':' + ek)) continue
      const f = T.f
      let v = E.v * (E.once || E.flat || E.echo ? 1 : f)
      if (E.chance) v = Math.min(1, v)
      if (ek === 'spark') v = Math.min(3, v)
      if (ek === 'freeze') v = Math.max(0.4, v)
      v = Math.round(v * 100) / 100
      const d = !E.d ? 0 : T.span || Math.max(3, Math.round(E.d * Math.min(1.4, 0.6 + f * 0.5)))
      const score = f + (BIG.has(ek) ? 0.6 : 0)
      const rarity = score < 0.72 ? 0 : score < 1.05 ? 1 : score < 1.45 ? 2 : score < 1.95 ? 3 : 4
      out.push({
        id: `${tk}.${ek}`, name: `${T.adj} ${E.noun}`, trigger: tk, effect: ek, v, d, rarity,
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

if (import.meta.env?.DEV && SKILLS.length !== 1000) console.error('skills: expected 1000, got', SKILLS.length)
if (import.meta.env?.DEV && new Set(SKILLS.map((s) => s.name)).size !== SKILLS.length) console.error('skills: duplicate names')
