// World units are metres. The net runs along z at x = 0.
// Team 0 (you) plays on x < 0, team 1 (CPU) on x > 0. The camera sits behind team 0.
export const COURT = { hl: 8, hw: 4 } // half length (x), half width (z) - a 16 x 8 m beach court
export const NET = { top: 2.35, bottom: 1.35, hw: 4.7, antennaZ: 4.0, postZ: 4.9 }
export const BALL_R = 0.19
export const G = 11.5 // arcade gravity (m/s^2) - floaty arcs give time to read the ball
export const DT = 1 / 60 // physics step; trajectory prediction integrates exactly like Rapier

export const PLAYER = {
  speed: 6.3,
  jumpV: 6.7,
  g: 19,
  reach: 2.42, // hand height above the feet with the arm straight up
  sideLimit: 0.32, // how close to the net plane a player may stand
}

// Seconds after the button press at which contact feels perfect, and the swing's live window.
export const IDEAL = { bump: 0.16, set: 0.16, spike: 0.14, serve: 0.22, dive: 0.2 }
export const WINDOW = { bump: [0, 0.42], set: [0, 0.42], spike: [0, 0.4], serve: [0, 0.55], dive: [0.04, 0.52] }
// Sweet-spot ellipsoids: [horizontal radius, vertical radius]
export const RADII = { bump: [1.15, 0.72], set: [1.0, 0.75], spike: [1.0, 0.72], serve: [1.0, 0.75], dive: [1.35, 0.6] }
export const HEIGHTS = { bump: 0.85, set: 2.1, spike: 3.3 }

export const DIFFICULTY = {
  easy: { label: 'Easy', reaction: 0.4, jitter: 0.1, speed: 0.76, spike: 12, block: 0.06, read: 0.5, assist: 1.5, quality: 0.66 },
  normal: { label: 'Normal', reaction: 0.28, jitter: 0.07, speed: 0.86, spike: 14.5, block: 0.18, read: 0.7, assist: 1.32, quality: 0.78 },
  hard: { label: 'Hard', reaction: 0.16, jitter: 0.04, speed: 0.97, spike: 18.5, block: 0.45, read: 0.92, assist: 1.15, quality: 0.94 },
}
// Your AI partner is always solid so the game is about your own timing.
export const PARTNER_SKILL = { reaction: 0.12, jitter: 0.02, speed: 0.97, spike: 18, block: 0.6, read: 1, assist: 1, quality: 1 }

export const TEAMS = [
  { name: 'CORAL', color: '#ff5a4e', dark: '#c23a30' },
  { name: 'LAGOON', color: '#1fb5a6', dark: '#11796f' },
]

export const LOOKS = [
  { name: 'YOU', shirt: '#ff5a4e', shorts: '#1c2a4d', accent: '#ffffff', skin: '#f0c79c', hair: '#2a1a10', style: 'HairAnime', wear: null, face: 'anime', eyes: '#3a7bd5' },
  { name: 'MILO', shirt: '#ff5a4e', shorts: '#1c2a4d', accent: '#ffe27a', skin: '#8d5a34', hair: '#141014', style: 'HairSpiky', wear: 'Headband', face: 'anime', eyes: '#6b3f1d' },
  { name: 'RIO', shirt: '#1fb5a6', shorts: '#13314a', accent: '#ffd23f', skin: '#c98d5c', hair: '#d9a441', style: 'HairPony', wear: 'Visor', face: 'anime', eyes: '#2f9e5a' },
  { name: 'SKY', shirt: '#1fb5a6', shorts: '#13314a', accent: '#ffffff', skin: '#ffd9b3', hair: '#3a8bff', style: 'HairAnime', wear: null, face: 'anime', eyes: '#a64dff', hand: 'left' },
]

// ---------------------------------------------------------------- customization
export const SKINS = ['#ffd9b3', '#f0c79c', '#e2a877', '#c98d5c', '#8d5a34', '#5c3a22', '#9be36a', '#8fb8ff']
export const HAIR_COLORS = ['#141014', '#2a1a10', '#6b2f12', '#d9a441', '#f5e08a', '#e8e8f0', '#ff4fa3', '#3a8bff', '#3ddc84', '#ff7a1f']
export const TEAM_COLORS = ['#ff5a4e', '#ff8a1f', '#ffd23f', '#7be03a', '#3a6bff', '#a64dff', '#ff5fb7', '#22262e']
export const EYE_COLORS = ['#3a7bd5', '#6b3f1d', '#2f9e5a', '#a64dff', '#e0303f', '#f2a81d', '#1fb5a6', '#22262e']
export const SHORTS_COLORS = ['#1c2a4d', '#22262e', '#ffffff', '#d63a3a', '#2f9e5a', '#ffd23f', '#6b3fa0', '#3a8bff']
export const ACCENT_COLORS = ['#ffffff', '#ffe27a', '#ff5a4e', '#3dff7a', '#3ad7ff', '#ff5fb7', '#22262e', '#ff8a1f']
export const HAIR_OPTIONS = [['HairAnime', 'Anime'], ['HairWild', 'Wild'], ['HairFringe', 'Fringe'], ['HairSleek', 'Short fringe'], ['HairSwept', 'Swept up'], ['HairCurtain', 'Centre part'], ['HairShaggy', 'Shaggy'],
  ['HairBuzz', 'Buzz'], ['HairShort', 'Short'], ['HairSpiky', 'Spiky'], ['HairPony', 'Ponytail'], ['HairAfro', 'Afro'], ['HairMohawk', 'Mohawk'], ['HairBuns', 'Buns'], [null, 'Bald']]
export const EYE_STYLES = [['sharp', 'Sharp'], ['round', 'Round'], ['sleepy', 'Sleepy']]
export const PAD_COLORS = ['#2b2b33', '#f4f1ea', '#1d2b4f', '#e8463c', '#ffd23f']
export const WEAR_OPTIONS = [[null, 'None'], ['Headband', 'Headband'], ['Visor', 'Visor'], ['Cap', 'Cap'], ['BucketHat', 'Bucket hat']]
export const BALLS = {
  classic: { label: 'Classic', BallYellow: '#ffcf2e', BallBlue: '#1f56c8', BallWhite: '#f7f5ee' },
  beach: { label: 'Beach', BallYellow: '#ff4a3d', BallBlue: '#ffffff', BallWhite: '#ffd23f' },
  neon: { label: 'Neon', BallYellow: '#3dff7a', BallBlue: '#ff3df2', BallWhite: '#22223a' },
  melon: { label: 'Melon', BallYellow: '#2fbf71', BallBlue: '#ff5a6e', BallWhite: '#ffe9e0' },
  gold: { label: 'Gold', BallYellow: '#ffcf2e', BallBlue: '#c8901f', BallWhite: '#fff0b0' },
}
const PARTNER_NAMES = ['MILO', 'BEA', 'KAI', 'ZED', 'LULU', 'TANK', 'NOODLE', 'POPS', 'GIGI', 'BIGS']

/** Seeded random partner (seed 0 is the default MILO). */
export function partnerLook(seed) {
  if (!seed) return { ...LOOKS[1] }
  let x = seed * 9301 + 49297
  const r = () => ((x = (x * 16807) % 2147483647) / 2147483647)
  const pick = (arr) => arr[Math.floor(r() * arr.length) % arr.length]
  return {
    name: PARTNER_NAMES[seed % PARTNER_NAMES.length],
    shirt: LOOKS[1].shirt, shorts: pick(SHORTS_COLORS), accent: pick(ACCENT_COLORS), skin: pick(SKINS.slice(0, 6)),
    hair: pick(HAIR_COLORS), style: pick(HAIR_OPTIONS)[0], wear: pick(WEAR_OPTIONS)[0], glasses: r() < 0.2, stache: r() < 0.12,
    face: r() < 0.2 ? 'goofy' : 'anime', eyes: pick(EYE_COLORS), eyeStyle: pick(EYE_STYLES)[0], height: 0.94 + r() * 0.14,
    hand: r() < 0.25 ? 'left' : 'right', // about one in four is a lefty
  }
}
