'use strict';
/* =====================================================================
   GAMES: add a new one by adding an object here. The home screen,
   saving, undo, menu and keyboard shortcuts pick it up automatically.
     id, name, blurb, how, tone (red, green or ink) for its colour, and an emblem in EMBLEMS (which beds to light)
     rec()      blank saved records        start(rec, prev)  new game state
     best(rec)  line for the home screen   act(g, rec, action, ...args)
     view(g, rec) -> {score, board, ctl}   recent(rec) -> {title, vals, low}
     options(g, rec)  optional extra menu content
   For pass and play: add 1 to g.tn whenever a turn ends, and give the game
     match: { turns, rule, score(g) higher wins, show(g) }
   For camera scoring: cam(g, segment) returns the action for a dart, such as 'dart:T20'.
   ===================================================================== */
const CHEER = {
  go: ['Steady rhythm. Same throw every time.', 'Pick your spot and trust your arm.', 'Nice and relaxed. Off you go.'],
  hit: ['Good arrows.', 'Lovely. Same again.', 'That’s grooved.', 'Right in there.', 'Keep that rhythm.'],
  miss: ['Shake it off. Next one’s yours.', 'Deep breath, go again.', 'Reset your feet and go again.']
};
const bestOn = r => { let n = 0, b = 0; for (const k in r.best) if (r.best[k] > b) { b = r.best[k]; n = +k; } return { n, b }; };
const numName = n => n === 25 ? 'the bull' : n;
const PTS = ['Miss', 'Single', 'Double', 'Treble'];
const key = (act, big, small, cls = '', k = '') => `<button class="key ${cls}" data-act="${act}"${k !== '' ? ` data-key="${k}"` : ''}>${big}${small ? `<small>${small}</small>` : ''}</button>`;

/* Warm up: each block lasts five minutes and moves to a new target every minute. */
const BLOCK = 5 * 60000;
const DRILLS = {
  loose: { name: 'Loosen up', tip: 'No scoring. Easy throws at the 20s and let your arm settle.', aim: ['20', '20', '20', '20', '20'] },
  move: { name: 'Move around', tip: 'Three darts at the lit number, then again. It moves every minute.', aim: ['19', '18', '17', '16', '15'] },
  corners: { name: 'Four corners', tip: 'Top, right, bottom, left. Reset your aim every time it moves.', aim: ['20', '6', '3', '11', '25'] },
  group: { name: 'Tight groups', tip: 'Forget the score. Land your second and third darts next to the first.', aim: ['20', '19', '18', '19', '20'] },
  trebles: { name: 'Trebles', tip: 'Go for the treble. Same throw, smaller target.', aim: ['T20', 'T19', 'T18', 'T17', 'T20'] },
  bull: { name: 'Bull', tip: 'Three at the bull. Count any that land in the 25 as good ones.', aim: ['25', '25', 'D25', 'D25', 'D25'] },
  doubles: { name: 'Doubles', tip: 'Finish on doubles, so you’re ready for the ones that count.', aim: ['D20', 'D16', 'D8', 'D10', 'D20'] }
};
const clock = ms => { const t = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const aimName = a => a === '25' ? 'the 25' : a === 'D25' ? 'the bull' : a[0] === 'D' ? 'double ' + a.slice(1) : a[0] === 'T' ? 'treble ' + a.slice(1) : a + 's';
function warmPlan(mins) {
  const mid = ['move', 'corners', 'group', 'trebles', 'bull'];
  const out = [];
  while (out.length < mins / 5 - 2) out.push(mid.splice(Math.floor(Math.random() * mid.length), 1)[0]);
  return ['loose', ...out, 'doubles'];
}
const warmAt = g => {
  const el = Math.min(g.at + (g.t0 ? Date.now() - g.t0 : 0), g.plan.length * BLOCK);
  const i = Math.min(Math.floor(el / BLOCK), g.plan.length - 1), m = Math.min(4, Math.floor((el - i * BLOCK) / 60000));
  return { el, i, m, drill: DRILLS[g.plan[i]], left: (i + 1) * BLOCK - el, total: g.plan.length * BLOCK - el };
};

/** One dart at a checkout. Returns 'win', 'bust' or 'ok' and updates the score and message. */
function throwDart(g, v, game) {
  if (g.next) { g.visit = []; g.from = g.left; g.next = false; }
  const wanted = myRoute(g.left, 3 - g.visit.length, 'D', !guest)[0], left = g.left - (v === 'M' ? 0 : value(v));
  g.visit.push(v); g.darts++; countDarts(1); logDart(game, wanted, v);
  if (left === 0 && v[0] === 'D') { g.left = 0; g.tn = (g.tn || 0) + 1; return 'win'; }
  if (left < 2 && v !== 'M') { sound('miss'); g.left = g.from; g.next = true; g.tn = (g.tn || 0) + 1; g.msg = `Bust. Back to ${g.from}, no harm done.`; if (game === 'check') announce(`Bust. You require ${g.from}`); return 'bust'; }
  sound(v === 'M' ? 'miss' : 'hit');
  g.left = left;
  if (g.visit.length === 3) { g.next = true; g.tn = (g.tn || 0) + 1; if (game === 'check') announce(`You require ${left}`); }
  const hand = g.next ? 3 : 3 - g.visit.length;
  g.msg = v === 'M' ? pick(CHEER.miss) : g.next ? `${left} left. Fresh three darts.` : v === wanted ? (par(left) === 1 ? 'Perfect. Now the double.' : 'Just what you wanted.') :
    par(left) <= hand && !BOGEY.includes(left) ? 'Still on for it this visit.' : `${left} left. Set yourself up.`;
  return 'ok';
}
/** The parts of the screen that Checkout and the ladder share. */
function dartScreen(g) {
  const hand = g.next ? 3 : 3 - g.visit.length, rt = g.P && needIn(g) ? [inDouble(g.left)] : g.left > (g.out === 'S' ? 180 : 170) ? ['T20'] : myRoute(g.left, hand, g.out, g.ids ? g.ids[g.turn] === 'me' : !(db.match?.mode === db.view && db.match.turn)), aim = rt[0];
  const ringOf = { S: ['s1', 's2'], D: ['d'], T: ['t'] };
  const isAim = (n, ring) => +aim.slice(1) === n && ringOf[aim[0]].includes(ring), code = (n, ring) => ring[0].toUpperCase() + n;
  const mult = db.mult || 'S';
  const pad = `<div class="pad"><div class="row">${[['S', 'Single'], ['D', 'Double'], ['T', 'Treble']].map(([m, w]) => `<button class="key" data-act="mult:${m}" aria-pressed="${m === mult}">${w}</button>`).join('')}</div>
    <div class="nums">${[...Array(20).keys()].map(i => `<button class="key" data-act="dart:${mult}${i + 1}">${i + 1}</button>`).join('')}<button class="key w" data-act="dart:S25">25</button><button class="key w" data-act="dart:D25">Bull</button></div></div>`;
  return {
    slots: `<div class="slots">${[0, 1, 2].map(i => `<span class="slot ${g.visit[i] ? 'f' : ''}">${g.visit[i] ? say(g.visit[i]) : ''}</span>`).join('')}</div>`,
    route: `<div class="route">Go for ${rt.map((d, i) => `<span class="${i >= hand ? 'later' : ''}">${say(d)}</span>`).join('')}${rt.suits ? `<small>suits your ${say(rt.at(-1))}</small>` : ''}</div>`,
    board: db.keypad ? pad : board({
      seg: (n, ring) => ({ act: `dart:${code(n, ring)}`, cls: isAim(n, ring) ? 'aim pulse' : '', label: say(code(n, ring)) }),
      num: n => +aim.slice(1) === n ? 'aim' : ''
    }),
    ctl: `<div class="row">${key('dart:M', 'Miss', '', 'dark', 0)}${key('dart:' + aim, 'Hit ' + say(aim), '', 'target', 1)}${key('keypad', db.keypad ? 'Board' : 'Keypad', '', '')}</div>`
  };
}
