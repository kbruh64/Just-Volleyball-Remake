// Meme mode: original captions for what just happened to you. {NAME} is the player, {OPP} the rival
// who did it, {PAL} your partner. style: roast (red, deep-fried) | hype (gold) | chaos (wobbly)
export const MEMES = {
  whiff: { style: 'roast', sound: 'meme_scratch', chance: 1.0, lines: [
    ['{NAME} SWUNG AT THE WIND', 'WIND: 1  {NAME}: 0'],
    ['TOUCHED SAND', 'NOT BALL'],
    ['THE BALL DODGED', 'RESPECT'],
    ['ARMS: ACTIVATED', 'BALL: ELSEWHERE'],
    ['{NAME} AIRBALLED', 'A VOLLEYBALL'],
    ['THAT WAS A WARM-UP SWING', 'RIGHT? ...RIGHT?'],
  ] },
  gotAced: { style: 'roast', sound: 'meme_boom', chance: 1.0, lines: [
    ['{NAME} WATCHING THE BALL LAND', "LIKE IT'S A NATURE DOCUMENTARY"],
    ['STATUE MODE', 'ACTIVATED'],
    ['MOVE. YOUR. LEGS.', '(PLEASE)'],
    ['{OPP} SAID', '"CATCH THIS" AND YOU DID NOT'],
    ['SERVED', 'AND {NAME} WAS ON THE MENU'],
  ] },
  dropped: { style: 'roast', sound: 'meme_sad', chance: 0.85, lines: [
    ['THE BALL WAS RIGHT THERE', 'RIGHT. THERE.'],
    ['{NAME} THOUGHT', '{PAL} HAD IT'],
    ['{PAL} THOUGHT', '{NAME} HAD IT'],
    ['NOBODY:', 'THE SAND: THANKS'],
  ] },
  spikedOn: { style: 'roast', sound: 'meme_boom', chance: 0.8, lines: [
    ['{OPP} SENT THAT', 'WITH FULL CHEST'],
    ['{NAME} GOT', 'POSTERIZED'],
    ['THAT BALL HAD', 'YOUR ADDRESS ON IT'],
  ] },
  blocked: { style: 'roast', sound: 'meme_boom', chance: 1.0, lines: [
    ['REJECTED', 'BY A GUY NAMED {OPP}'],
    ['RETURN TO SENDER', 'NO REFUNDS'],
    ['{NAME} HIT THE WALL', 'THE WALL HAS ARMS'],
    ['NOT IN MY HOUSE', '- {OPP}, PROBABLY'],
  ] },
  net: { style: 'roast', sound: 'meme_sad', chance: 1.0, lines: [
    ['THE NET THANKS YOU', 'FOR YOUR DONATION'],
    ['{NAME} SPIKED THE NET', 'THE NET IS FINE'],
    ['SO CLOSE', 'TO BEING CLOSE'],
  ] },
  out: { style: 'roast', sound: 'meme_horn', chance: 1.0, lines: [
    ["THAT'S A HOME RUN", 'WRONG SPORT'],
    ['BALL LAST SEEN', 'LEAVING THE COUNTRY'],
    ['{NAME} AIMED FOR THE COURT', 'MISSED THE BEACH'],
    ['THE SEAGULLS', 'ARE UNDER ATTACK'],
  ] },
  fourHits: { style: 'roast', sound: 'meme_sad', chance: 1.0, lines: [
    ['FOUR TOUCHES', 'MATH IS HARD'],
    ['IT\'S VOLLEYBALL', 'NOT HOT POTATO'],
  ] },
  partnerError: { style: 'chaos', sound: 'meme_scratch', chance: 0.8, lines: [
    ['YOUR TEAMMATE', 'IS ON VACATION'],
    ['{PAL} WITH THE', 'ASSIST (FOR THEM)'],
    ['{NAME} LOOKING AT {PAL}', 'LIKE...'],
  ] },
  downBad: { style: 'roast', sound: 'meme_sad', chance: 1.0, lines: [
    ['DOWN BAD', 'LIKE, REALLY BAD'],
    ['{NAME} IS FINE', '{NAME} IS NOT FINE'],
    ['PLAN B:', 'THERE IS NO PLAN B'],
  ] },
  myAce: { style: 'hype', sound: 'meme_horn', chance: 1.0, lines: [
    ['SERVED', 'LIKE A WAITER'],
    ["THEY'RE STILL", 'LOOKING FOR IT'],
    ['{OPP} DID NOT', 'SIGN UP FOR THAT'],
    ['DELIVERY FOR {OPP}', 'SIGNATURE NOT REQUIRED'],
  ] },
  myKill: { style: 'hype', sound: 'meme_boom', chance: 0.85, lines: [
    ['THAT BALL', 'HAD A FAMILY'],
    ['SOMEONE CALL', 'THE LIFEGUARD'],
    ['{OPP} FELT THAT', 'IN THEIR SOUL'],
    ['ONE HAND', 'ZERO MERCY'],
  ] },
  myKillMax: { style: 'hype', sound: 'meme_boom', chance: 1.0, lines: [
    ['THE SAND', 'NEEDS A MINUTE'],
    ['{NAME} CHOSE', 'VIOLENCE'],
    ['THAT WAS', 'A WEATHER EVENT'],
  ] },
  myBlock: { style: 'hype', sound: 'meme_ding', chance: 1.0, lines: [
    ['DENIED', 'GO HOME {OPP}'],
    ['{NAME} IS A WALL', 'WITH OPINIONS'],
    ['NOPE', 'NOT TODAY'],
  ] },
  cooking: { style: 'hype', sound: 'meme_ding', chance: 1.0, lines: [
    ['{NAME} IS COOKING', 'SOMEONE GET THE EXTINGUISHER'],
    ['PERFECT', 'PERFECT PERFECT PERFECT'],
    ['MAIN CHARACTER', 'ENERGY'],
  ] },
  diveSave: { style: 'hype', sound: 'meme_ding', chance: 1.0, lines: [
    ['SAND IN PLACES', 'WORTH IT'],
    ['{NAME} SAID', 'NOT ON MY BEACH'],
    ['FULL SEND', 'FACE FIRST'],
  ] },
  longRally: { style: 'chaos', sound: 'meme_horn', chance: 1.0, lines: [
    ['MY LEGS', 'ARE FILING A COMPLAINT'],
    ['THIS RALLY', 'HAS A MORTGAGE'],
    ['THE BALL', 'NEEDS A NAP'],
  ] },
  oppError: { style: 'hype', sound: 'meme_ding', chance: 0.6, lines: [
    ['FREE POINT', "WE'LL TAKE IT"],
    ['{OPP} WITH THE', 'CHARITY WORK'],
  ] },
  scrappy: { style: 'roast', sound: 'meme_scratch', chance: 0.85, lines: [
    ['THAT TOUCH WAS', 'A CRY FOR HELP'],
    ['{NAME} PASSED THE BALL', 'TO THE SHADOW REALM'],
    ['FORM: 0/10', 'CONFIDENCE: 10/10'],
    ['TECHNICALLY', 'THAT WAS A TOUCH'],
  ] },
  lostPoint: { style: 'roast', sound: 'meme_sad', chance: 0.7, lines: [
    ['{NAME} WHEN THE BALL', 'IS ANYWHERE BUT HERE'],
    ['THAT POINT WAS', 'A GROUP PROJECT'],
    ['WELL', 'THAT HAPPENED'],
    ['{OPP} SAYS', 'THANKS FOR THE POINT'],
    ['SKILL ISSUE?', 'SKILL ISSUE.'],
    ['IT WAS LAG', '(IT WAS NOT LAG)'],
    ['{NAME} IS PLAYING', 'ON HARD MODE (SELF-INFLICTED)'],
  ] },
  wonPoint: { style: 'hype', sound: 'meme_ding', chance: 0.6, lines: [
    ['WE BALL', 'LITERALLY'],
    ['{NAME} SAYS', 'NEXT'],
    ['EASY', 'TOO EASY'],
    ['{OPP} IS', 'RECONSIDERING VOLLEYBALL'],
    ['TEAMWORK', 'MAKES THE DREAM WORK'],
  ] },
  win: { style: 'hype', sound: 'meme_horn', chance: 1, lines: [
    ['GG EZ', '(IT WAS NOT EZ)'],
    ['CHAMPIONS', 'OF THIS SPECIFIC SANDBOX'],
    ['{NAME} WINS', 'TELL YOUR FRIENDS'],
  ] },
  lose: { style: 'roast', sound: 'meme_sad', chance: 1, lines: [
    ["WE'LL GET 'EM NEXT TIME", "(WE WON'T)"],
    ['{NAME} PLAYED', 'AND THAT IS ALL WE WILL SAY'],
    ['IT WAS THE WIND', 'DEFINITELY THE WIND'],
  ] },
}

const last = {}
export function pickMeme(key, vars) {
  const m = MEMES[key]
  if (!m) return null
  // never the same line twice in a row
  let i = Math.floor(Math.random() * m.lines.length)
  if (m.lines.length > 1 && i === last[key]) i = (i + 1) % m.lines.length
  last[key] = i
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] || 'SOMEONE')
  const [top, bottom] = m.lines[i]
  // the default name is "YOU": fix the grammar ("YOU IS" -> "YOU ARE")
  const you = (t) => vars.NAME === 'YOU' ? t.replace(/YOU IS/g, 'YOU ARE').replace(/YOU (SAYS|WINS)/g, (_, v) => 'YOU ' + v.slice(0, -1)) : t
  return { key, top: you(fill(top)), bottom: you(fill(bottom)), style: m.style, sound: m.sound }
}
