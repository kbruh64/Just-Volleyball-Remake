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
}

export function Glyph({ name, className }) {
  const g = GLYPHS[name]
  if (!g) return null
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{g}</svg>
}
