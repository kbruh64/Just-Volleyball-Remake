// The skill icon set: one glyph per effect and per trigger, drawn on a 24 x 24 grid in thick ink strokes
// to match the comic look. Effects are the big symbol on a skill's tile, triggers the small corner badge.
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }
const F = { fill: 'currentColor', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }
const WAVE = 'M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2'
const FLAME = 'M12 2.5c1.2 3.2 5 5 5 9.8a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-4.8-.1 2.2 1 3.4 2.3 3.6-.4-3.4-1.4-5.8.3-8.6z'
const SHIELD = 'M12 2.8l8 3v5.6c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V5.8z'

const GLYPHS = {
  // ---- effects
  spark: <path {...F} d={FLAME} />,
  sprint: <g {...S}><path d="M3 7.5h7M1.8 12h8M3 16.5h7" /><path d="M13 5.5l6.5 6.5-6.5 6.5" /></g>,
  hammer: <path {...F} d="M12 1.8l2.3 5.4 5.9-1.3-3.4 4.9L22.2 13l-5.8 1.1.9 5.9-5.3-2.9-5.3 2.9.9-5.9L1.8 13l5.4-2.2-3.4-4.9 5.9 1.3z" />,
  cannon: <g {...S}><path d="M12 2.5c3.2 2.2 5 6.3 4 11.3l-4 2.2-4-2.2c-1-5 .8-9.1 4-11.3z" /><circle cx="12" cy="9" r="1.6" /><path d="M8 13.5l-3 3.3 3.2.7M16 13.5l3 3.3-3.2.7M10.3 18.5l1.7 3 1.7-3" /></g>,
  focus: <g {...S}><circle cx="12" cy="13.5" r="7.5" /><path d="M12 13.5V9.5M12 13.5l3 2M9.5 2.8h5M12 2.8V6" /></g>,
  reach: <g {...S}><path d="M2.5 12h19M2.5 12l3.5-3.5M2.5 12L6 15.5M21.5 12L18 8.5M21.5 12L18 15.5" /><circle cx="12" cy="12" r="2.2" /></g>,
  instinct: <g {...S}><path d="M1.8 12S5.6 5.5 12 5.5 22.2 12 22.2 12 18.4 18.5 12 18.5 1.8 12 1.8 12z" /><circle cx="12" cy="12" r="3" fill="currentColor" /></g>,
  battery: <g {...S}><rect x="2.5" y="7" width="16.5" height="10" rx="2.2" /><path d="M21.5 10.5v3" /><path d="M11.5 8.6l-3 3.8h4l-2.4 3.4" /></g>,
  dolphin: <g {...S}><path d="M4 12.5c2.5-6 9-8 15-4.5" /><path d="M19 8l.4-3.6M19 8l-3.5.9" /><path d={WAVE} /></g>,
  tower: <g {...S}><rect x="4" y="12" width="16" height="9" rx="1" /><path d="M4 16.5h16M9.5 12v4.5M14.5 16.5V21M12 2.5V9M8.8 5.7L12 2.5l3.2 3.2" /></g>,
  scope: <g {...S}><circle cx="12" cy="12" r="7.5" /><path d="M12 1.8v5.2M12 17v5.2M1.8 12H7M17 12h5.2" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /></g>,
  bullet: <g {...S}><path d="M6.5 2.8h11M6.5 21.2h11" /><path d="M7.5 2.8c0 5.5 9 5.5 9 9.2s-9 3.7-9 9.2M16.5 2.8c0 5.5-9 5.5-9 9.2s9 3.7 9 9.2" /></g>,
  quicksand: <g {...S}><path d="M8 2.8v8.4M4.8 8l3.2 3.2L11.2 8M16 2.8v8.4M12.8 8l3.2 3.2L19.2 8" /><path d={WAVE} /></g>,
  dampener: <g {...S}><path d="M6.5 18.5a4.3 4.3 0 0 1-.4-8.6 6 6 0 0 1 11.3-1.6 4.6 4.6 0 0 1 .6 10.2z" /><path d="M12 9.5v5.5M9.5 12.8L12 15.3l2.5-2.5" /></g>,
  mindGames: <path {...S} d="M12.5 12.3a1.3 1.3 0 1 1-1.6-1.6 2.8 2.8 0 0 1 3.4 3.4 4.6 4.6 0 0 1-5.6 3.3 6.4 6.4 0 0 1-4.3-7.8A8.3 8.3 0 0 1 14.6 3.6a9.4 9.4 0 0 1 6.3 8" />,
  telepathy: <g {...S}><circle cx="6.5" cy="16" r="3.3" /><circle cx="17.5" cy="16" r="3.3" /><path d="M9 8.5c2-1.8 4-1.8 6 0M6.5 5c3.5-3 7.5-3 11 0" /></g>,
  platform: <path {...S} d={SHIELD} />,
  silk: <g {...S}><circle cx="12" cy="6.2" r="3.4" /><path d="M3.8 21c0-4.8 3.6-8.4 8.2-8.4s8.2 3.6 8.2 8.4" /></g>,
  shield: <g {...S}><path d={SHIELD} /><path d="M8.6 12.2l2.4 2.4 4.6-4.8" /></g>,
  clover: <g><g {...F}><circle cx="8.6" cy="8.6" r="3.6" /><circle cx="15.4" cy="8.6" r="3.6" /><circle cx="8.6" cy="15.4" r="3.6" /><circle cx="15.4" cy="15.4" r="3.6" /></g><path {...S} d="M12 12l6.5 9.5" /></g>,
  rocket: <g {...S}><circle cx="8.5" cy="15.5" r="5.5" /><path d="M13 11l7.5-7.5M14 3.5h6.5V10" /></g>,
  capacitor: <path {...F} d="M13.5 1.8L3.8 14h7.4l-1 8.2 10-12.4h-7.6z" />,
  zone: <g {...S}><circle cx="12" cy="12" r="2.6" fill="currentColor" /><circle cx="12" cy="12" r="6.2" /><circle cx="12" cy="12" r="9.8" strokeDasharray="3 3.4" /></g>,
  ghost: <g><path {...S} d="M5.5 21V11a6.5 6.5 0 0 1 13 0v10l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6z" /><g {...F}><circle cx="9.6" cy="11" r="1.3" /><circle cx="14.4" cy="11" r="1.3" /></g></g>,
  spring: <g {...S}><path d="M6 21h12M7 18l10-2.5L7 13l10-2.5L7 8" /><path d="M12 5.5V2M9.5 4.3L12 1.8l2.5 2.5" /></g>,
  feather: <g {...S}><path d="M19.5 4.5C12 4.5 6.5 9.5 6.5 17.5h4c6 0 9-6.5 9-13z" /><path d="M4 20.5L13.5 11" /></g>,
  freeze: <g {...S}><path d="M12 2v20M3.4 7l17.2 10M3.4 17L20.6 7" /><path d="M9.6 3.8L12 6.2l2.4-2.4M9.6 20.2L12 17.8l2.4 2.4" /></g>,
  drill: <g {...S}><path d="M3 12h4.5M7.5 7.5l13 4.5-13 4.5z" /><path d="M11 9v6M14.5 10.2v3.6" /></g>,
  homing: <g {...S}><circle cx="15" cy="9" r="5.5" /><circle cx="15" cy="9" r="1.3" fill="currentColor" /><path d="M3 21l8.2-8.2M3 16.5V21h4.5" /></g>,
  lifeline: <g {...S}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.8" /><path d="M6 6l3.3 3.3M18 6l-3.3 3.3M6 18l3.3-3.3M18 18l-3.3-3.3" /></g>,
  slipstream: <g {...S}><circle cx="17.5" cy="7" r="2.6" /><path d="M2.5 10.5h7M4 14.5h8.5M2.5 18.5h7" /><path d="M14.5 21l2.5-5.5 3.5 2.5M17 15.5l-1.5-4.5" /></g>,
  shrink: <g {...S}><path d="M3 3l6 6M9 4.5V9H4.5M21 21l-6-6M15 19.5V15h4.5M21 3l-6 6M15 4.5V9h4.5M3 21l6-6M9 19.5V15H4.5" /></g>,
  jinx: <g><path {...S} d="M12 3.5l2.4 5 5.5.7-4 3.8 1 5.4L12 15.8l-4.9 2.6 1-5.4-4-3.8 5.5-.7z" /><path {...S} d="M3 21L21 3" /></g>,
  headwind: <g {...S}><path d="M21 7.5H8.5a3 3 0 1 1 3-3M21 12.5H4M21 17.5h-9.5a3 3 0 1 0 3 3" /><path d="M7.5 9.5L4 12.5l3.5 3" /></g>,
  blindfold: <g {...S}><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" /><path d="M4 20L20 4" /></g>,
  echo: <g {...S}><path d="M4 8.5a8.5 8.5 0 0 1 15.2-2.3M20 15.5a8.5 8.5 0 0 1-15.2 2.3" /><path d="M19.5 2v4.5H15M4.5 22v-4.5H9" /><circle cx="12" cy="12" r="2" fill="currentColor" /></g>,
  bodyguard: <g {...S}><circle cx="7" cy="7.5" r="2.6" /><path d="M2.5 20.5c0-4 2-6.8 4.5-6.8s4.5 2.8 4.5 6.8" /><path d="M14 4.2l4.5 1.6v4.4c0 3.8-2 6-4.5 7.2-2.5-1.2-4.5-3.4-4.5-7.2" /></g>,
  pepTalk: <g {...S}><path d="M3.5 5.5h17v10H11l-4.5 4v-4h-3z" /><path d="M12 8v3M12 13.3v.1" /></g>,
  fuel: <g {...S}><rect x="3.5" y="5" width="11" height="16" rx="1.6" /><path d="M3.5 11h11M14.5 8.5l3.5-2.5 2.5 2.5v9a1.8 1.8 0 0 1-3.6 0V13h-2.4" /></g>,
  pinpoint: <g {...S}><path d="M12 21.5s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10.5" r="2.4" fill="currentColor" /></g>,
  // ---- triggers
  perfect: <path {...F} d="M12 2.5l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3 1.2-6.4-4.7-4.4 6.4-.8z" />,
  jump: <g {...S}><path d="M12 17.5V4M6.8 9.2L12 4l5.2 5.2M4 21h16" /></g>,
  serve: <g {...S}><circle cx="12" cy="12" r="9" /><path d="M3.6 10.5c4.6.2 8.4-2 9.4-7.3M12.2 20.9c-.6-5.2 2.6-8.6 8.3-9.3" /></g>,
  dive: <g {...S}><path d="M4.5 4.5l14 14M19 8.5V19H8.5" /></g>,
  rallyStart: <g {...S}><path d="M5 21.5V3M5 3.5h12l-2.6 4.3L17 12H5" /></g>,
  dig: <g {...S}><path d="M4.5 8v3.5a7.5 7.5 0 0 0 15 0V8" /><circle cx="12" cy="5" r="2.4" /></g>,
  partnerSet: <g {...S}><circle cx="4.8" cy="18.5" r="2.3" /><circle cx="19.2" cy="18.5" r="2.3" /><path d="M5.5 15.5C7.5 6 16.5 6 18.5 15.5" strokeDasharray="2.6 2.6" /></g>,
  longRally: <path {...S} d="M12 12c-2.2-3.4-7.5-3.4-7.5 0s5.3 3.4 7.5 0 7.5-3.4 7.5 0-5.3 3.4-7.5 0z" />,
  streak: <g {...S}><path d="M4.5 20.5v-4M9.5 20.5v-8M14.5 20.5v-12M19.5 20.5v-16" /></g>,
  miss: <g {...S}><path d="M6 6l12 12M18 6L6 18" /></g>,
  pointWon: <g {...S}><path d="M7.5 3.5h9v5.5a4.5 4.5 0 0 1-9 0z" /><path d="M7.5 5.5H4.5a3.2 3.2 0 0 0 3.4 4M16.5 5.5h3a3.2 3.2 0 0 1-3.4 4M12 13.5v4.5M8 21h8" /></g>,
  pointLost: <g {...S}><path d="M2.5 6.5l7 7 4-4 8 8M21.5 11.5v6h-6" /></g>,
  oppError: <g><path {...S} d="M12 3l10 18H2z" /><path {...S} d="M12 10v4.8" /><circle cx="12" cy="18" r="1.3" fill="currentColor" /></g>,
  kill: <g><path {...S} d="M12 2.8a8 8 0 0 0-5 14.3V21h10v-3.9a8 8 0 0 0-5-14.3z" /><g {...F}><circle cx="9.2" cy="11" r="1.7" /><circle cx="14.8" cy="11" r="1.7" /></g></g>,
  ace: <g {...S}><path d="M5.5 21L12 3l6.5 18M8.2 14.5h7.6" /></g>,
  block: <g {...S}><path d="M3 5.5h18v13H3zM3 12h18M9 5.5V12M15 12v6.5" /></g>,
  maxPower: <g {...S}><path d="M3.5 17.5a8.5 8.5 0 1 1 17 0" /><path d="M12 17.5l5.2-6" /><circle cx="12" cy="17.5" r="1.4" fill="currentColor" /></g>,
  fireSpike: <g><path {...F} d={FLAME} /></g>,
  trailing: <g {...S}><path d="M12 3.5v14M6 11.5l6 6 6-6M4 21h16" /></g>,
  gamePoint: <path {...S} d="M12 2.5l8.5 9.5-8.5 9.5L3.5 12z" />,
  firstServe: <path {...F} d="M7.5 4.5l12 7.5-12 7.5z" />,
  setTouch: <g {...S}><circle cx="12" cy="4.5" r="2.4" /><path d="M6 21v-6.5L4 9M18 21v-6.5L20 9M6 14.5h12" /></g>,
  receive: <g {...S}><path d="M12 2.5v10M7.5 8.5l4.5 4.5 4.5-4.5" /><path d="M3 14.5v4.5h18v-4.5" /></g>,
  tip: <g {...S}><path d="M3 20.5h18M12 20.5V12" /><path d="M5 11c2.5-6 11.5-6 14 0" strokeDasharray="2.6 2.6" /><circle cx="19" cy="14" r="1.8" fill="currentColor" /></g>,
  blocked: <g {...S}><path d="M3 12h9" /><path d="M9 9l3 3-3 3" /><path d="M15.5 3.5v17M19.5 3.5v17" /></g>,
}

export function Glyph({ name, className }) {
  const g = GLYPHS[name]
  if (!g) return null
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{g}</svg>
}
