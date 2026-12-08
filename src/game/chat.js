// In-match chat: typed messages and quick-chat lines, shown in a log and as speech bubbles over the talker.
// Online, each side posts its own lines and sends them to the other. The CPU players (run by the host, or
// offline) answer what humans say and now and then talk a little trash after a point.
import { useGame } from '../store'
import { audio } from './audio'

export const QUICK = ['NICE ONE!', 'MY BALL!', 'SET ME UP!', 'MY BAD 😅', "LET'S GOOO!", 'GG 🤝']
export const MAX_LEN = 80

// what a CPU says back, by what it was told and whether it is on the talker's team
const REPLIES = {
  nice: { pal: ['THANKS PAL!', 'WE COOKING 🔥', 'TEAMWORK!', 'TOLD YOU I GOT HANDS'], opp: ['LUCKY.', 'ENJOY IT WHILE IT LASTS', 'yeah yeah', 'WAS OK I GUESS'] },
  mine: { pal: ['ALL YOURS!', "GO GO GO", 'I GOT YOUR BACK', 'CALL IT LOUDER'], opp: ['SURE IT IS', "WE'LL SEE 👀", 'CALLING IT ≠ HITTING IT'] },
  set: { pal: ['COMING RIGHT UP 🍽️', 'ONE PERFECT SET, ON THE WAY', 'JUMP HIGH THIS TIME', 'SAY LESS'], opp: ['WE CAN HEAR YOU', 'BLOCK IS READY 🧱', 'THANKS FOR THE SCOUTING REPORT'] },
  sorry: { pal: ['ALL GOOD, NEXT ONE', 'SHAKE IT OFF', "IT'S FINE. IT'S FINE. 🙂", 'WE MOVE'], opp: ['APOLOGY ACCEPTED 😂', 'DO IT AGAIN PLS', 'NO NEED, WE ENJOYED IT'] },
  hype: { pal: ["LET'S GOOOO!", 'FULL SEND', 'ENERGY!! 🔥', 'HYPE TRAIN 🚂'], opp: ['CALM DOWN', 'LOUD FOR NO REASON', 'SCOREBOARD SAYS RELAX'] },
  gg: { pal: ['GG! GOOD GAME', 'FUN ONE 🤝', 'RUN IT BACK?'], opp: ['GG WP', 'GG, YOU PLAYED... SOMETHING', 'GG 🤝'] },
  ask: { pal: ['NO IDEA 😅', 'ASK AGAIN AFTER THIS RALLY', 'PROBABLY?', 'FOCUS FOCUS'], opp: ["NOT TELLING", 'HOW ABOUT NO', '🤐'] },
  hi: { pal: ['HEY HEY 👋', 'READY WHEN YOU ARE', 'YO!'], opp: ['HI. PREPARE TO LOSE 👋', 'HELLO, FUTURE RUNNER-UP', 'YO'] },
  any: { pal: ['HAHA', 'FR FR', 'TRUE', 'ON IT 👍', 'LOL'], opp: ['OK', 'WHO ASKED 😂', 'TYPE LESS, DIG MORE', 'SAND IN YOUR EARS?'] },
}
const TOPICS = [
  ['gg', /\bgg\b|good game|well played|\bwp\b/i],
  ['sorry', /sorry|my bad|oops|mb\b|whoops/i],
  ['set', /set (me|it)|set up|feed me/i],
  ['mine', /my ball|mine|got it|i got/i],
  ['nice', /nice|good|great|thanks|ty\b|clean|sick|wow/i],
  ['hype', /go+o\b|lets? go|let's|hype|come on|cmon|🔥/i],
  ['hi', /^(hi|hey|yo|hello|sup|wassup)\b/i],
  ['ask', /\?\s*$/],
]
// after a point a CPU may chirp, from the side that won it
const BANTER = {
  won: ['EZ 😎', 'SAND TASTES GOOD, HUH?', 'TOO CLEAN', 'WRITE THAT DOWN', 'NEXT!', 'ANOTHER ONE'],
  lost: ['THAT WAS LUCKY', 'REF??', 'OK OK, WARMED UP NOW', 'BLAME THE WIND 🌬️', "DON'T GET COMFY"],
}

const pick = (a) => a[Math.floor(Math.random() * a.length)]
let nextId = 1
let lastCpu = -1e9

export const chat = {
  out: null, // set by net while online: sends a line to the other player
  guest: false, // online guest: the host runs the CPUs, so we never speak for them
  game: null, // the match (set by match.js, avoids an import cycle)

  /** the local human says something (typed or a quick line) */
  say(text, quick = false) {
    const g = this.game
    const me = g?.human
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN)
    if (!text || !me || g.demo) return false
    const m = { pid: me.id, text, quick }
    this.post(m, true)
    this.out?.(m)
    this.cpuAnswer(m)
    return true
  },

  /** a line from the network (the other human, or the host's CPUs) */
  receive(m) {
    if (!m || typeof m.text !== 'string') return
    const msg = { pid: m.pid | 0, text: m.text.slice(0, MAX_LEN), quick: !!m.quick, cpu: !!m.cpu }
    this.post(msg)
    if (!msg.cpu) this.cpuAnswer(msg)
  },

  /** add a line to the log and the speech bubbles */
  post(m, mine = false) {
    const g = this.game
    const p = g?.players?.[m.pid]
    if (!p) return
    const line = { id: nextId++, pid: m.pid, name: p.name, team: p.team, text: m.text, quick: !!m.quick, cpu: !!m.cpu, mine, at: performance.now() }
    useGame.setState((s) => ({ chat: [...s.chat.slice(-29), line] }))
    if (!mine) audio.play('ui', { vol: 0.35, rate: 1.5 })
  },

  /** a CPU line, said locally and sent to the guest (only the host or offline game runs CPUs) */
  cpuSay(p, text) {
    if (!p || this.game?.demo) return
    const m = { pid: p.id, text, cpu: true }
    this.post(m)
    this.out?.(m)
  },

  isHost() { return !this.guest },

  /** maybe have a CPU answer what a human just said */
  cpuAnswer(m) {
    const g = this.game
    if (!g || !this.isHost()) return
    const from = g.players[m.pid]
    if (!from) return
    const topic = TOPICS.find(([, re]) => re.test(m.text))?.[0] || 'any'
    const cpus = g.players.filter((p) => !p.human)
    const pals = cpus.filter((p) => p.team === from.team)
    const opps = cpus.filter((p) => p.team !== from.team)
    // teammates answer most of what you say; opponents jump on apologies, hype and questions
    const chance = topic === 'any' ? 0.45 : 0.85
    if (performance.now() - lastCpu < 1800 || Math.random() > chance) return // one answer at a time, not a reply storm
    const oppFirst = opps.length && (!pals.length || Math.random() < ({ sorry: 0.6, hype: 0.45, hi: 0.4, any: 0.35 }[topic] ?? 0.2))
    const who = oppFirst ? pick(opps) : pals.length ? pick(pals) : null
    if (!who) return
    const lines = REPLIES[topic][who.team === from.team ? 'pal' : 'opp']
    lastCpu = performance.now()
    setTimeout(() => this.cpuSay(who, pick(lines)), 700 + Math.random() * 900)
  },

  /** after a point: now and then a CPU chirps */
  onPoint(winner) {
    const g = this.game
    if (!g || g.demo || !this.isHost() || g.over) return
    if (performance.now() - lastCpu < 9000 || Math.random() > 0.22) return
    const cpus = g.players.filter((p) => !p.human)
    if (!cpus.length) return
    const p = pick(cpus)
    lastCpu = performance.now()
    setTimeout(() => this.cpuSay(p, pick(p.team === winner ? BANTER.won : BANTER.lost)), 900 + Math.random() * 700)
  },

  clear() { useGame.setState({ chat: [] }) },
}
