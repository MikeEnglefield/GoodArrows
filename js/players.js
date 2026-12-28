'use strict';
/* ----- people: you, your mates, and how each of them has done at match play ----- */
const people = () => { if (!Array.isArray(db.people)) db.people = []; if (!db.people.some(p => p && p.id === 'me')) db.people.unshift({ id: 'me', name: '' }); return db.people; };
const person = id => people().find(p => p.id === id);
const nameOf = id => id === 'bot' ? (db.view === 'x01' && db.play.x01?.botName) || 'Computer' : /^bot\d$/.test(id) ? `Bot ${id[3]}` : id === 'past' ? `Past ${(db.name || '').trim() || 'you'}` : id === 'me' ? (db.name || '').trim() || 'You' : person(id)?.name || 'Guest';
const statsOf = id => { const p = person(id); return p.x ||= { by: {}, hiCo: 0, top: 0, n180: 0, co: [0, 0], won: 0, lost: 0, vs: {}, hist: [] }; };
const avg = (pts, darts) => darts ? pts / darts * 3 : 0;
const one = n => (Math.round(n * 10) / 10).toFixed(1);

/* The computer throws real darts at the board with a human-sized wobble. SPREAD pairs a three-dart average with the wobble in mm. */
const SPREAD = [[17, 50], [22, 40], [26, 33], [31, 28], [35, 24], [41, 20], [48, 17], [58, 14], [66, 12], [76, 10], [87, 8]];
function wobble(a) { let i = SPREAD.findIndex(q => q[0] >= a); if (i < 1) i = i < 0 ? SPREAD.length - 1 : 1; const [p, q] = [SPREAD[i - 1], SPREAD[i]]; return p[1] + (q[1] - p[1]) * Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0]))); }
const LEVELS = [[25, 'Beginner'], [35, 'Improver'], [45, 'Pub player'], [60, 'League'], [75, 'County'], [85, 'Pro']];
function botDart(aim, sd) {
  const n = +aim.slice(1), t = DartEye.NUMS.indexOf(n) * Math.PI / 10, rad = n === 25 ? (aim[0] === 'D' ? 0 : 11) : { S: 134, D: 166, T: 103 }[aim[0]];
  const g = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const x = Math.sin(n === 25 ? 0 : t) * rad + g() * sd, y = -Math.cos(n === 25 ? 0 : t) * rad + g() * sd; return { seg: DartEye.segment(x, y).seg, x, y };
}
/** Can this score be finished in one visit? */
const canOut = (n, out) => out === 'S' ? n <= 180 && ![179, 178, 176, 175, 173, 172, 169, 166, 163].includes(n) : n <= 170 && n > 1 && !BOGEY.includes(n);
/** Double in: nothing counts until you hit a double. */
const needIn = (g, i = g.turn) => g.inn === 'D' && !g.P[i].in;
const inDouble = left => 'D' + (left <= 40 && left % 2 === 0 ? left / 2 : Math.max(1, Math.min(20, Math.floor((left - 2) / 2))));
/** Fewest darts to finish when the first scoring dart has to be a double. 4 means it can't be done in one visit. */
function inOut(n, out) {
  let best = 4; for (const d of [...Array(20).keys()].map(i => 2 * i + 2).concat(50)) { const l = n - d; if (l === 0) return 1; if (l > 0 && canOut(l, out)) best = Math.min(best, 1 + minDarts(l, out)); } return best;
}
const finishable = (g, left, i = g.turn) => needIn(g, i) ? inOut(left, g.out) <= 3 : canOut(left, g.out);
/** Records are kept apart for double in, since it lowers averages: 501 and 501i. */
const recKey = g => g.start + (g.inn === 'D' ? 'i' : ''), recName = k => String(k).replace('i', ' double in');
const minDarts = (n, out) => out === 'S' ? Math.min(3, easyRoute(n).length) : par(n);
const seat = start => ({ left: start, legs: 0, sets: 0, darts: 0, pts: 0, ld: 0, n180: 0, n140: 0, n100: 0, coV: 0, coH: 0, hi: 0, leg: 0, last: '' });

/** Close off a visit: score it, then move to the next player (and play the computer's turn). */
function endVisit(g, pts, darts, how, detail = '') {
  (g.vis ||= []).push({ i: g.turn, f: g.from, s: pts, n: darts, h: how || '', o: g.wasOut ? 1 : 0 });
  const id = g.ids[g.turn], p = g.P[g.turn], from = g.from, who = nameOf(id), human = id !== 'bot';
  if (g.wasOut) { p.coV++; if (how === 'win') p.coH++; }
  p.darts += darts; p.ld += darts; p.pts += pts; p.left = from - pts;
  if (pts === 180) p.n180++; else if (pts >= 140) p.n140++; else if (pts >= 100) p.n100++;
  const shut = needIn(g); p.last = how === 'bust' ? 'Bust' : shut ? 'not in' : String(pts); g.visit = []; g.next = false; g.tn = (g.tn || 0) + 1;
  g.msg = `${who} ${who === 'You' ? 'scored' : 'scores'} ${pts}${detail}.`; if (how === 'bust') g.msg = `Bust${human ? '' : ` for ${g.botName || 'the computer'}`}. Back to ${from}.`; else if (shut) g.msg = `${who} still ${who === 'You' ? 'need' : 'needs'} a double to start${detail}.`;
  if (human) { sound(pts ? 'hit' : 'miss'); announce(how === 'bust' ? 'Bust' : pts === 180 ? '180' : pts ? String(pts) : shut ? 'Not in' : 'No score'); } else announce(g.botName ? `${who}, ${how === 'bust' ? 'bust' : shut ? 'not in' : pts || 'no score'}` : how === 'bust' ? 'Computer busts' : shut ? 'Computer, not in' : `Computer, ${pts}`);
  if (human) {
    const x = statsOf(id); x.top = Math.max(x.top || 0, pts); if (pts === 180) { x.n180++; shout(180, 'Maximum'); }
    if (how === 'win' && from > p.hi) p.hi = from;
    if (how === 'win' && from > x.hiCo) { const had = x.hiCo; x.hiCo = from; g.newHi = id; if (had) shout(from, 'Highest checkout'); }
  } else if (how === 'win') p.hi = Math.max(p.hi, from);
  if (how === 'win') return legWon(g, g.turn);
  g.turn = (g.turn + 1) % g.ids.length; toThrow(g);
}
function toThrow(g) {
  const p = g.P[g.turn]; g.left = g.from = p.left; g.visit = []; g.next = false; g.wasOut = finishable(g, p.left);
  if (g.ids[g.turn] !== 'bot' && g.wasOut) announce(`${nameOf(g.ids[g.turn])}, you require ${p.left}`);
}
/* The computer waits for you to collect your darts, then throws one at a time. botWatch() is called after every redraw. */
/** The average the computer plays at. "Keeps pace" follows your last five matches. */
const pace = () => { const h = statsOf('me').hist.slice(-5); return h.length ? Math.round(Math.max(20, Math.min(87, sum(h.map(q => q.a)) / h.length + 1))) : 40; };
const levelOf = v => v === 'auto' ? pace() : +v || 45;
/** Playing your past self: the next visit from that match, or null once it runs out and the computer has to improvise. */
function ghostVisit(g) {
  const leg = g.ghost?.length && g.ghost[(g.legNo || 0) % g.ghost.length], t = leg && leg.split(' ')[g.vis.filter(q => q.i === g.turn).length], q = t && /^(\d+)([bw]?)(\d?)$/.exec(t); if (!q) return null;
  const pts = +q[1], win = q[2] === 'w'; if (win ? pts !== g.from : g.from - pts < 2 && q[2] !== 'b') return null; return { pts, n: win ? +q[3] || 3 : 3, how: win ? 'win' : q[2] === 'b' ? 'bust' : '' };
}
const BOT = { wait: 1600, dart: 550, look: 800, timer: 0, fast: !!window.__fast };
const isBot = id => /^bot/.test(id), botUp = () => { const g = db.play[db.view]; return g && !g.done && Array.isArray(g.ids) && isBot(g.ids[g.turn]) ? g : null; };
function botWatch() {
  if (!botUp()) { clearTimeout(BOT.timer); BOT.timer = 0; return; }
  if (BOT.timer) return; const g = botUp();
  BOT.timer = setTimeout(() => { BOT.timer = 0; if (!botUp()) return; if ($('#dlg').open || document.hidden || camHold()) return botWatch(); run('bot'); }, g.shots?.over ? BOT.look : g.visit.length ? BOT.dart : BOT.wait);
}
function botStep(g) { // one dart, or once they're all in, the score
  const p = g.P[g.turn], old = !g.shots && ghostVisit(g); if (old) { if (old.pts) p.in = true; return endVisit(g, old.pts, old.n, old.how); }
  const t = g.shots ||= { at: [], over: '' };
  if (t.over) { const how = t.over === 'done' ? '' : t.over, seen = g.visit.map(say).join(', '), n = g.visit.length; g.shots = null; return endVisit(g, how === 'bust' ? 0 : g.from - g.left, how === 'win' ? n : 3, how, ` (${seen})`); }
  const shut = needIn(g), left = g.left, aim = shut ? inDouble(left) : left > 170 ? 'T20' : route(left, 3 - g.visit.length, g.out)[0], d = botDart(aim, wobble(g.bot)), v = d.seg;
  g.visit.push(v); t.at.push([Math.round(d.x), Math.round(d.y)]); sound(v === 'M' ? 'miss' : 'hit');
  if (!shut || v[0] === 'D') {
    p.in = true; const l = left - (v === 'M' ? 0 : value(v));
    if (l === 0 && (g.out === 'S' || v[0] === 'D')) { t.over = 'win'; g.left = 0; } else if (l < 0 || (g.out !== 'S' && l < 2)) t.over = 'bust'; else g.left = l;
  }
  if (!t.over && g.visit.length === 3) t.over = 'done';
  g.msg = `${nameOf('bot')}’s throw.`;
}
/** Keep your visits, leg by leg, so you can play them back one day. */
function keepLeg(g) { const me = g.ids.indexOf('me'); if (me < 0) return; g.legNo = (g.legNo || 0) + 1; (g.mine ||= []).push((g.vis || []).filter(q => q.i === me).map(q => q.h === 'win' ? `${q.s}w${q.n}` : q.h === 'bust' ? '0b' : String(q.s)).join(' ')); }
function keepMatch(g, a) {
  const all = db.past ||= []; all.push({ d: today(), s: recKey(g), o: g.out, a, l: (g.mine || []).slice(0, 40) });
  if (all.length > 40) { const top = {}; all.forEach(q => { if (!top[q.s] || q.a > top[q.s].a) top[q.s] = q; }); all.splice(all.findIndex(q => top[q.s] !== q), 1); }
}
function legWon(g, i) {
  keepLeg(g);
  const p = g.P[i], solo = g.ids.length === 1, who = nameOf(g.ids[i]), need = solo ? g.legs : Math.ceil(g.legs / 2);
  p.legs++; p.leg = p.leg ? Math.min(p.leg, p.ld) : p.ld; let what = 'leg';
  if (p.legs >= need) { p.sets++; what = 'set'; if (solo || p.sets >= Math.ceil(g.sets / 2)) return matchWon(g, i); g.P.forEach(q => { q.legs = 0; }); g.setStart = (g.setStart + 1) % g.ids.length; g.starter = g.setStart; }
  else g.starter = (g.starter + 1) % g.ids.length;
  g.msg = `${what === 'set' ? 'Set' : 'Leg'} to ${who === 'You' ? 'you' : who} in ${plural(p.ld, 'dart')}.`; announce(`Game shot, and the ${what}, ${who}`);
  if (g.ids[i] !== 'bot') sound('win'); flash(who, `${who === 'You' ? 'win' : 'wins'} the ${what}`);
  g.P.forEach(q => { q.left = g.start; q.ld = 0; q.last = ''; q.in = false; }); g.vis = []; g.turn = g.starter; toThrow(g);
}
function matchWon(g, i) {
  g.done = true; g.win = i; g.left = 0; g.best = {}; announce(`Game shot, and the match, ${nameOf(g.ids[i])}`);
  g.ids.forEach((id, k) => {
    if (id === 'bot') return; const p = g.P[k], x = statsOf(id), a = avg(p.pts, p.darts), b = x.by[recKey(g)] ||= { n: 0, avg: 0, leg: 0 }, foe = g.ids[1 - k] === 'bot' ? g.kind || 'bot' : g.ids[1 - k], new1 = []; if (id === 'me') keepMatch(g, Math.round(a * 10) / 10);
    if (b.avg && a > b.avg) new1.push('average'); b.avg = Math.max(b.avg, Math.round(a * 100) / 100); b.n++;
    if (p.leg) { if (b.leg && p.leg < b.leg) new1.push('leg'); b.leg = b.leg ? Math.min(b.leg, p.leg) : p.leg; }
    x.co = [x.co[0] + p.coH, x.co[1] + p.coV];
    if (foe) { x[k === i ? 'won' : 'lost']++; const v = x.vs[foe] ||= [0, 0]; v[k === i ? 0 : 1]++; }
    x.hist.push({ d: today(), s: recKey(g), a: Math.round(a * 10) / 10, h: p.coH, c: p.coV, o: foe || '', w: foe ? (k === i ? 1 : -1) : 0 }); if (x.hist.length > 300) x.hist.shift();
    g.best[id] = new1;
  });
  if (g.cup) cupResult(g.ids[i] === 'me');
  sound('win'); if (g.ids[i] !== 'bot' || Object.values(g.best).some(b => b.length)) party();
}
