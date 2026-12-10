// Skills: 1000 different abilities, all open, pick any 3.
//
// Every skill is one TRIGGER (something that happens in a match) paired with one EFFECT (what it does
// then). There are 25 triggers and 84 effects; each effect comes on about 12 different triggers, and no two
// skills share both, so each one plays differently: "Killer Sprint" makes you fast after a kill,
// "Underdog Bullet Time" slows the game when you are down by 3, "Clutch Quicksand" bogs the other team down.
//
// Rarity is power. Every effect comes in Common to Legendary versions and the higher tiers are stronger.
// Amounts are also scaled by how often the trigger fires (every jump pays out less than an ace), and an
// all-or-nothing effect (Drill, Ghost Ball, Capacitor...) becomes a chance on frequent triggers.
// The list is built deterministically, so ids stay the same between visits.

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
  scope: { noun: 'Scope', icon: '🎯', v: 0.35, d: 5, stat: 'aim', say: (v, d) => `aim +${P(Math.min(0.9, v))} sharper ${dur(d)}` },
  bullet: { noun: 'Bullet Time', icon: '🐢', v: 0.75, say: (v) => `the next time the ball comes to your side, the game goes slow-motion for ${+(v).toFixed(1)} s` },
  quicksand: { noun: 'Quicksand', icon: '⏬', v: 0.16, d: 5, foe: 'slow', say: (v, d) => `the other team runs ${P(v)} slower ${dur(d)}` },
  dampener: { noun: 'Dampener', icon: '🧽', v: 0.2, d: 6, foe: 'weak', say: (v, d) => `the other team spikes ${P(v)} softer ${dur(d)}` },
  mindGames: { noun: 'Mind Games', icon: '🌀', v: 0.18, d: 6, foe: 'rattle', say: (v, d) => `the other team's touches get ${P(v)} sloppier ${dur(d)}` },
  telepathy: { noun: 'Telepathy', icon: '📡', v: 0.6, d: 6, stat: 'mateSet', say: (v, d) => `your partner's sets are ${P(Math.min(0.9, v))} more accurate ${dur(d)}` },
  platform: { noun: 'Platform', icon: '🛡️', v: 0.4, d: 5, stat: 'pass', say: (v, d) => `passes and digs +${P(Math.min(0.9, v))} more accurate ${dur(d)}` },
  silk: { noun: 'Silk', icon: '🤲', v: 0.4, d: 5, stat: 'setting', say: (v, d) => `sets +${P(Math.min(0.9, v))} more accurate ${dur(d)}` },
  shield: { noun: 'Shield', icon: '🔰', v: 1, once: 'shield', say: () => 'your next bad touch keeps your PERFECT streak alive' },
  clover: { noun: 'Clover', icon: '🍀', v: 0.35, d: 5, stat: 'luck', say: (v, d) => `${P(Math.min(0.9, v))} chance bad touches turn GOOD ${dur(d)}` },
  rocket: { noun: 'Rocket', icon: '🛫', v: 1, once: 'powerServe', say: () => 'your next serve is a full-power serve, no charging needed' },
  capacitor: { noun: 'Capacitor', icon: '🔌', v: 1, once: 'instantCharge', say: () => 'your next spike or serve charges to full instantly' },
  zone: { noun: 'Zone', icon: '🧘', v: 0.09, d: 5, stat: 'zone', say: (v, d) => `speed, power and PERFECT window all +${P(v)} ${dur(d)}` },
  ghost: { noun: 'Ghost Ball', icon: '👻', v: 1, flat: true, d: 3, foe: 'ghost', say: (v, d) => `the other team can't block ${dur(d)}` },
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
  // ---- spiking
  overcharge: { noun: 'Overcharge', v: 0.3, d: 5, stat: 'overcharge', say: (v, d) => `your spikes and serves can charge ${P(Math.min(0.6, v))} past full ${dur(d)}` },
  cutShot: { noun: 'Cut Shot', v: 1, d: 5, stat: 'cut', say: (v, d) => `your spikes angle up to ${m(v)} sharper toward the sideline ${dur(d)}` },
  deepDrive: { noun: 'Deep Drive', v: 1, d: 5, stat: 'deep', say: (v, d) => `your spikes land ${m(v)} deeper ${dur(d)}` },
  crusher: { noun: 'Crusher', v: 0.7, d: 6, stat: 'crush', say: (v, d) => `digs against your spikes are ${P(v)} sloppier ${dur(d)}` },
  aftershock: { noun: 'Aftershock', v: 1, once: 'aftershock', say: () => 'whoever touches your next spike gets a grade worse (PERFECT becomes GOOD, GOOD becomes bad)' },
  feint: { noun: 'Feint', v: 0.6, d: 6, stat: 'tip', say: (v, d) => `your tips drop ${P(Math.min(1, v))} faster and land deeper ${dur(d)}` },
  crescendo: { noun: 'Crescendo', v: 0.05, d: 8, stat: 'crescendo', say: (v, d) => `your spikes hit ${P(v)} harder for every touch so far in the rally (up to +60%) ${dur(d)}` },
  gamble: { noun: 'Gamble', v: 0.5, next: 'gamble', say: (v) => `coin-flip spike: ${P(v)} chance your next spike is 60% harder, otherwise it's 40% softer` },
  quickArm: { noun: 'Quick Arm', v: 0.12, d: 6, stat: 'spikeWin', say: (v, d) => `your spike swing stays live ${secs(v)} longer ${dur(d)}` },
  quickSet: { noun: 'Quick Set', v: 0.9, d: 6, stat: 'quickSet', say: (v, d) => `sets to you come ${m(Math.min(1.8, v))} lower and faster, so blockers have less time ${dur(d)}` },
  // ---- serving
  trapServe: { noun: 'Trap Serve', v: 0.5, foeOnce: 'recv', say: (v) => `the other team's next serve receive is ${P(v)} sloppier` },
  fog: { noun: 'Fog', v: 0.6, foeOnce: 'serveFog', say: (v) => `the other team's next serve is ${P(v)} less accurate` },
  seekerServe: { noun: 'Seeker Serve', v: 1, once: 'seekServe', say: () => 'your next serve aims itself at the open spot' },
  floatServe: { noun: 'Float Serve', v: 1, once: 'floatServe', say: () => 'your next serve hides its landing spot and the receivers react late' },
  // ---- defence
  stuffBlock: { noun: 'Stuff Block', v: 5, d: 6, stat: 'stuff', say: (v, d) => `your blocks slam the ball down at ${Math.round(v)} m/s ${dur(d)}` },
  shadowBlock: { noun: 'Shadow Block', v: 0.6, d: 6, stat: 'slide', say: (v, d) => `your block slides up to ${m(v)} toward the ball ${dur(d)}` },
  reflexDive: { noun: 'Reflex Dive', v: 1, flat: true, d: 6, stat: 'autoDive', say: (v, d) => `you dive automatically for balls you can't run down ${dur(d)}` },
  lineJudge: { noun: 'Line Judge', v: 0.25, d: 6, stat: 'lineOut', say: (v, d) => `balls landing within ${m(Math.min(0.6, v))} inside your lines are called out ${dur(d)}` },
  cushion: { noun: 'Cushion', v: 0.9, d: 6, stat: 'cushion', say: (v, d) => `your passes and digs fly ${m(v)} higher, giving your partner more time ${dur(d)}` },
  bounceBack: { noun: 'Bounce Back', v: 0.4, d: 6, stat: 'recover', say: (v, d) => `you get up from dives ${P(Math.min(0.6, v))} faster ${dur(d)}` },
  blink: { noun: 'Blink', v: 1, once: 'blink', say: () => 'the next time the ball comes to your side, you blink up to 3 m toward where it will land' },
  foresight: { noun: 'Foresight', v: 1, flat: true, d: 6, stat: 'foresight', say: (v, d) => `you see where the other team is aiming before they spike ${dur(d)}` },
  // ---- movement
  airGlide: { noun: 'Air Glide', v: 1.2, d: 6, stat: 'air', say: (v, d) => `you steer ${P(v)} better in the air ${dur(d)}` },
  autopilot: { noun: 'Autopilot', v: 0.8, d: 6, stat: 'magnet', say: (v, d) => `the pull toward your spot for each touch is ${P(v)} stronger ${dur(d)}` },
  momentum: { noun: 'Momentum', v: 0.03, d: 8, stat: 'momentum', say: (v, d) => `you run ${P(v)} faster for every touch so far in the rally (up to +30%) ${dur(d)}` },
  // ---- partner
  rallyCry: { noun: 'Rally Cry', v: 0.3, d: 6, stat: 'mateSpike', say: (v, d) => `your partner spikes ${P(v)} harder ${dur(d)}` },
  backup: { noun: 'Backup', v: 0.6, d: 6, stat: 'matePass', say: (v, d) => `your partner's passes and digs are ${P(Math.min(0.9, v))} more accurate ${dur(d)}` },
  huddle: { noun: 'Huddle', v: 0.15, d: 6, stat: 'mateReact', say: (v, d) => `your partner reacts ${secs(v)} faster ${dur(d)}` },
  playCall: { noun: 'Play Call', v: 1, once: 'mateSeek', say: () => "your partner's next spike aims at the biggest gap" },
  teamwork: { noun: 'Teamwork', v: 0.35, d: 6, stat: 'teamFire', say: (v, d) => `every touch your partner makes adds ${bars(v)} to your fire meter ${dur(d)}` },
  // ---- against the other team
  butterfingers: { noun: 'Butterfingers', v: 1, foeOnce: 'fumble', binary: true, say: () => "the other team's next touch is a bad touch" },
  anchor: { noun: 'Anchor', v: 0.22, d: 6, foe: 'heavy', say: (v, d) => `the other team jumps ${P(Math.min(0.5, v))} lower ${dur(d)}` },
  exhaust: { noun: 'Exhaust', v: 0.35, d: 6, foe: 'diveSlow', say: (v, d) => `the other team dives ${P(Math.min(0.7, v))} slower ${dur(d)}` },
  tallNet: { noun: 'Tall Net', v: 0.35, d: 6, foe: 'tallNet', say: (v, d) => `the other team has to clear a net ${m(v)} taller ${dur(d)}` },
  scramble: { noun: 'Scramble', v: 0.6, d: 6, foe: 'setErr', say: (v, d) => `the other team's sets are ${P(v)} sloppier ${dur(d)}` },
  nerves: { noun: 'Nerves', v: 0.12, d: 6, foe: 'nerves', say: (v, d) => `the other team's timing is off by up to ${secs(v)} ${dur(d)}` },
  // ---- rules, fire and time
  paint: { noun: 'Paint', v: 0.3, d: 6, stat: 'lineIn', say: (v, d) => `your shots landing up to ${m(Math.min(0.6, v))} out are called in ${dur(d)}` },
  extraTouch: { noun: 'Extra Touch', v: 1, once: 'fourth', say: () => 'the next time your team uses up its 3 touches, it gets a 4th' },
  kindling: { noun: 'Kindling', v: 0.6, d: 6, stat: 'kindling', say: (v, d) => `your FIRE SPIKE is ready ${bars(Math.min(2, v))} early ${dur(d)}` },
  timeWarp: { noun: 'Time Warp', v: 1, slowmo: true, say: (v) => `the game goes slow-motion for ${secs(v)} right away` },
  // ---- trade-offs: a big plus with a catch
  berserk: { noun: 'Berserk', v: 0.3, d: 6, stats: { spike: 1, timing: -0.5 }, say: (v, d) => `spikes ${P(v)} harder, but your PERFECT window is ${P(v * 0.5)} smaller ${dur(d)}` },
  turtle: { noun: 'Turtle', v: 0.6, d: 6, stats: { pass: 1, speed: -0.25 }, say: (v, d) => `passes and digs ${P(Math.min(0.9, v))} more accurate, but you run ${P(v * 0.25)} slower ${dur(d)}` },
  steady: { noun: 'Steady Hands', v: 0.5, d: 6, stats: { aim: 1, spike: -0.25 }, say: (v, d) => `aim ${P(Math.min(0.9, v))} sharper, but spikes ${P(v * 0.25)} softer ${dur(d)}` },
  featherweight: { noun: 'Featherweight', v: 0.2, d: 6, stats: { speed: 1, reach: -0.5 }, say: (v, d) => `run speed ${P(v)} faster, but reach ${P(v * 0.5)} shorter ${dur(d)}` },
}
const m = (v) => (v < 1 ? `${Math.round(v * 100)}\u00a0cm` : `${+(v).toFixed(1)}\u00a0m`)
const secs = (v) => `${+(v).toFixed(1)} s`
const bars = (v) => (v >= 2.95 ? 'all 3 bars' : `${+(v).toFixed(1)} bar${Math.abs(v - 1) < 0.05 ? '' : 's'}`)

// pairs that are left out
const SKIP = new Set(['serve:trapServe', 'serve:fog'])
const TIER = [0.7, 0.9, 1.1, 1.35, 1.7] // how much stronger each rarity is
const PATTERN = { 12: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4], 11: [0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 4] }
/** all-or-nothing effects: on frequent triggers they become a chance */
const binary = (E) => !!(E.once || E.flat || E.echo || E.binary)
const round5 = (v) => Math.round(v * 20) / 20
function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return (h >>> 0) / 4294967296
}

/** which triggers each effect comes on (about 12, spread so every trigger gets its share) and at what rarity */
function pairs() {
  const tks = Object.keys(TRIGGERS), eks = Object.keys(EFFECTS)
  const twelve = 1000 - eks.length * 11
  const used = Object.fromEntries(tks.map((t) => [t, 0]))
  const out = []
  eks.forEach((ek, i) => {
    const quota = i < twelve ? 12 : 11
    const picked = []
    while (picked.length < quota) {
      let best = null, bs = Infinity
      for (const tk of tks) {
        if (picked.includes(tk) || SKIP.has(tk + ':' + ek)) continue
        const sc = used[tk] + hash(ek + '|' + tk) * 3
        if (sc < bs) { bs = sc; best = tk }
      }
      picked.push(best); used[best]++
    }
    picked.sort((a, b) => hash(ek + '#' + a) - hash(ek + '#' + b))
    picked.forEach((tk, j) => out.push([tk, ek, PATTERN[quota][j]]))
  })
  return out
}

function build() {
  const out = []
  for (const [tk, ek, tier] of pairs()) {
    const T = TRIGGERS[tk], E = EFFECTS[ek]
    const f = T.f, k = TIER[tier]
    let v = E.v, chance = 1
    if (binary(E)) chance = Math.min(1, round5(0.55 * f * k))
    else v = E.v * f * k
    if (ek === 'spark') v = Math.min(3, v)
    if (ek === 'freeze' || ek === 'timeWarp') v = Math.max(0.4, v)
    if (ek === 'kindling') v = Math.min(2, v)
    if (ek === 'stuffBlock') v = Math.max(2, v)
    if (ek === 'instinct') v = Math.min(1, v)
    if (ek === 'gamble') v = Math.min(0.9, 0.42 + tier * 0.09 + (f - 1) * 0.05)
    v = Math.round(v * 100) / 100
    const d = !E.d ? 0 : T.span || Math.max(3, Math.round(E.d * Math.min(1.4, 0.6 + f * 0.5) * (0.85 + tier * 0.08)))
    out.push({
      id: `${tk}.${ek}`, name: `${T.adj} ${E.noun}`, trigger: tk, effect: ek, v, d, chance, rarity: tier,
      when: 'When ' + T.when, does: (chance < 1 ? `${P(chance)} chance: ` : '') + E.say(v, d),
    })
  }
  // a mixed order to browse, not 40 of the same trigger in a row
  return out.sort((a, b) => hash(a.id) - hash(b.id))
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
