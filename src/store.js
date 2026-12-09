import { create } from 'zustand'

const saved = (() => {
  try { return JSON.parse(localStorage.getItem('spikebeach-settings') || '{}') } catch { return {} }
})()

export const DEFAULT_LOOK = {
  name: 'YOU', skin: '#f0c79c', hair: '#2a1a10', style: 'HairAnime', wear: null, face: 'anime', eyes: '#3a7bd5',
  glasses: false, stache: false, shorts: '#1c2a4d', accent: '#ffffff',
  eyeStyle: 'sharp', body: 'athletic', height: 1, kit: 'beach', number: '', numberColor: '#ffffff', pads: false, padColor: '#2b2b33', ahoge: false,
  socks: 'ankle', sockColor: '#ffffff', sockStripes: false, hand: 'right',
}

// everything here is remembered between visits
const PERSIST = ['difficulty', 'pointsToWin', 'music', 'sfx', 'speed', 'replays', 'autoMove', 'court', 'ball',
  'teamName', 'teamColor', 'look', 'partnerSeed', 'camMode', 'soundtrack', 'meme', 'loadout']

export const useGame = create((set) => ({
  screen: 'title', // title | playing | paused | over
  difficulty: saved.difficulty || 'easy',
  pointsToWin: saved.pointsToWin || 11,
  // a new soundtrack turns music back on once, for players who muted the old loop
  soundtrack: 2,
  music: saved.soundtrack === 2 ? (saved.music ?? true) : true,
  sfx: saved.sfx ?? true,
  meme: saved.meme ?? false, // meme mode: captioned screenshots that hype or roast you
  memeReq: null,
  loadout: Array.isArray(saved.loadout) ? saved.loadout.slice(0, 3) : [], // equipped skill ids (see game/skills.js)
  skillPing: null,
  skillState: null, // { list: [{ id, st: idle|on|ready|wait, left }], id } from the match
  memeCard: null,
  chat: [], // chat lines this match: { id, pid, name, team, text, quick, cpu, mine, at }
  chatOpen: false,
  speed: saved.speed || 'normal', // chill | normal | turbo
  replays: saved.replays || 'big', // off | big | all
  autoMove: saved.autoMove ?? true,
  court: saved.court || 'day', // day | sunset | night
  ball: saved.ball || 'classic',
  teamName: saved.teamName || 'CORAL',
  teamColor: saved.teamColor || '#ff5a4e',
  look: { ...DEFAULT_LOOK, ...(saved.look || {}) },
  partnerSeed: saved.partnerSeed || 0,
  camMode: saved.camMode || 'follow', // follow (chase cam behind you) | broadcast
  lookVersion: 0,
  hitstop: false,
  score: [0, 0],
  serving: 0,
  touches: 0,
  fire: 0,
  replay: false,
  touchTeam: -1,
  feedback: null,
  banner: null,
  bubbles: [],
  net: null, // online lobby / connection state
  myTeam: 0,
  flash: null,
  mvp: null,
  wipe: null,
  hint: null,
  winner: null,
  stats: null,
  longestRally: 0,
  setSetting: (k, v) => set((s) => {
    const next = { ...s, [k]: v }
    const out = {}
    for (const key of PERSIST) out[key] = next[key]
    localStorage.setItem('spikebeach-settings', JSON.stringify(out))
    return { [k]: v }
  }),
}))
