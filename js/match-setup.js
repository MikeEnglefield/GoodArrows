'use strict';
/* ----- match play setup and typing ----- */
const levelKeys = (act, on) => `<div class="levels">${LEVELS.map(([n, t]) => `<button class="key alt sm" data-act="${act}:${n}" aria-pressed="${String(on) === String(n)}"><b>${n}</b>${t}</button>`).join('')}</div><button class="key alt sm" data-act="${act}:auto" aria-pressed="${on === 'auto'}">Keeps pace with you, now ${pace()}</button>`;
/** The match to play back: your best, your last, or your average over the last ten. Older matches only kept the average, so those are thrown fresh at that level. */
function pastPick(x) {
  const start = x.start === 'custom' ? Math.floor(+x.custom) : +x.start, k = recKey({ start, inn: x.inn }), h = statsOf('me').hist.filter(q => String(q.s) === k); if (!h.length) return null;
  if (x.past === 'usual') { const t = h.slice(-10); return { a: sum(t.map(q => q.a)) / t.length, n: t.length, l: null }; }
  const q = x.past === 'last' ? h.at(-1) : h.reduce((a, b) => b.a >= a.a ? b : a), got = (db.past || []).findLast(z => z.d === q.d && z.s === k && z.a === q.a && z.o === x.out); return { a: q.a, d: q.d, l: got?.l || null };
}
function pastText(x) {
  const q = pastPick(x), s = x.start === 'custom' ? x.custom : x.start; if (!q) return `You haven’t finished a match from ${s} yet. Play one, then come back and beat it.`;
  return q.d ? `${shortDate(q.d)}, averaging ${one(q.a)}. ${q.l ? 'It throws the same scores you did.' : 'It throws at that average.'}` : `Your average over ${plural(q.n, 'match').replace('matchs', 'matches')}, ${one(q.a)}.`;
}
function xSetup(note = '') {
  const x = db.xs = { start: 501, custom: '701', inn: 'S', out: 'D', legs: 3, sets: 1, opp: 'bot', bot: 45, past: 'best', first: 'me', name: '', ...db.xs }, mates = people().filter(p => p.id !== 'me');
  if (!['none', 'bot', 'new', 'past'].includes(x.opp) && !person(x.opp)) x.opp = 'bot';
  const chips = (k, list) => `<div class="chips">${list.map(([v, t]) => `<button class="key alt sm" data-act="xset:${k}:${v}" aria-pressed="${String(x[k]) === String(v)}">${t}</button>`).join('')}</div>`, solo = x.opp === 'none';
  sheet(`<h2>Match play</h2><h3>Start from</h3>${chips('start', [[501, '501'], [301, '301'], [201, '201'], [101, '101'], ['custom', 'Custom']])}
    ${x.start === 'custom' ? `<input id="xcustom" data-xs="custom" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Custom starting score" placeholder="Any score from 2 to 9999" value="${esc(x.custom)}">` : ''}
    <h3>Who are you playing?</h3>${chips('opp', [['none', 'Just me'], ['bot', 'Computer'], ['past', 'Past me'], ...mates.map(p => [p.id, esc(p.name)]), ['new', mates.length ? 'Someone new' : 'A mate']])}
    ${x.opp === 'new' ? `<input id="xname" data-xs="name" maxlength="12" autocomplete="off" aria-label="Their name" placeholder="Their name" value="${esc(x.name)}">` : ''}
    ${x.opp === 'bot' ? `<h3>How good is the computer? (three-dart average)</h3>${levelKeys('xset:bot', x.bot)}` : ''}
    ${x.opp === 'past' ? `<h3>Which you?</h3>${chips('past', [['best', 'My best'], ['last', 'Last time'], ['usual', 'My usual']])}<p>${pastText(x)}</p>` : ''}
    <h3>${solo ? 'Legs to play' : 'Legs, best of'}</h3>${chips('legs', [1, 3, 5, 7, 9].map(n => [n, n]))}
    ${solo ? '' : `<h3>Sets, best of</h3>${chips('sets', [1, 3, 5, 7].map(n => [n, n]))}`}
    <h3>Start on</h3>${chips('inn', [['S', 'Anything'], ['D', 'A double']])}
    <h3>Finish on</h3>${chips('out', [['D', 'A double'], ['S', 'Anything']])}
    ${solo ? '' : `<h3>Who throws first?</h3>${chips('first', [['me', 'You'], ['opp', 'Them'], ['coin', 'Toss a coin'], ['bull', 'Bull up']])}`}
    <p role="status"><b>${note}</b></p><div class="row">${key('close', 'Cancel', '', 'alt')}${key('xstart', 'Game on')}</div>`);
}
/** This leg's scores, for checking and correcting. */
function scoreSheet(note = '') {
  const g = db.play.x01; if (!g) return; const v = g.vis || [], mine = k => g.ids[k] !== 'bot';
  sheet(`<h2>This leg</h2>${v.length ? `<p>Tap a score to change it.</p><div class="legs">${g.ids.map((id, i) => `<div><h3>${esc(nameOf(id))}</h3>${v.map((q, k) => q.i !== i ? '' : `<${mine(i) ? `button data-act="xfix:${k}"` : 'div'} class="vis"><b>${q.h === 'bust' ? 'Bust' : q.s}</b><span>${q.f - q.s} left</span></${mine(i) ? 'button' : 'div'}>`).join('')}</div>`).join('')}</div>` : '<p>No scores in this leg yet. If the last leg ended by mistake, use Undo.</p>'}
    <p role="status"><b>${note}</b></p>${key('close', 'Back to match')}`);
}
function fixSheet(k, note = '') {
  const g = db.play.x01, q = g.vis[k];
  sheet(`<h2>Change ${q.h === 'bust' ? 'a bust' : q.s}</h2><p>${esc(nameOf(g.ids[q.i]))} was on ${q.f}. What did they really score?</p><input id="fixto" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="Correct score" value="" placeholder="${q.s}">
    <p role="status"><b>${note}</b></p><div class="row">${key('xscores', 'Cancel', '', 'alt')}${key('xfixed:' + k, 'Save')}</div>`); $('#fixto').focus();
}
/** Put a visit right and carry the difference through the rest of the leg. */
function fixVisit(k, to) {
  const g = db.play.x01, q = g.vis[k], diff = to - q.s, least = g.out === 'S' ? 1 : 2, p = g.P[q.i], later = g.vis.filter((z, n) => n > k && z.i === q.i), no = t => { fixSheet(k, t); return false; };
  if (!Number.isInteger(to) || to < 0 || to > 180 || [179, 178, 176, 175, 173, 172, 169, 166, 163].includes(to)) return no('That can’t be scored with three darts.');
  if (q.f - to < least) return no(q.f === to ? 'That would finish the leg. Undo back to that visit and enter it again.' : 'That would be a bust, so put 0.');
  if (later.some(z => z.f - diff - z.s < least)) return no('That clashes with a later score. Put the later one right first.');
  undoStack.push({ s: JSON.stringify(db), k: today().slice(0, 7), len: (log[today().slice(0, 7)] || '').length });
  const count = (n, by) => { if (n === 180) { p.n180 += by; const x = statsOf(g.ids[q.i]); x.n180 = Math.max(0, x.n180 + by); } else if (n >= 140) p.n140 += by; else if (n >= 100) p.n100 += by; };
  count(q.s, -1); count(to, 1); q.s = to; if (to || q.h === 'bust') q.h = ''; p.pts += diff; p.left -= diff; later.forEach(z => { z.f -= diff; });
  const all = g.vis.filter(z => z.i === q.i); let inside = g.inn !== 'D';
  for (const z of all) { const could = inside ? canOut(z.f, g.out) : inOut(z.f, g.out) <= 3; p.coV += (could ? 1 : 0) - z.o; z.o = could ? 1 : 0; if (z.s || z.h === 'bust') inside = true; }
  p.in = inside; const end = all.at(-1); p.last = end.h === 'bust' ? 'Bust' : inside ? String(end.s) : 'not in';
  if (g.turn === q.i) { const part = g.from - g.left; g.from = p.left; g.left = g.from - part; g.wasOut = finishable(g, p.left); }
  g.msg = `Changed to ${to}. ${nameOf(g.ids[q.i])} ${nameOf(g.ids[q.i]) === 'You' ? 'have' : 'has'} ${p.left} left.`; return true;
}
/** Settle who throws first. */
function coinSheet(call = '') {
  const them = esc(nameOf(db.xs.opp)); if (!call) return sheet(`<h2>Toss a coin</h2><p>${esc(nameOf('me'))}, call it. Win the toss and you throw first.</p><div class="coin"><div><span>H</span><span>T</span></div></div>
    <div class="row">${key('xcoin:H', 'Heads')}${key('xcoin:T', 'Tails')}</div>${key('xsetup', 'Back', '', 'alt sm')}`);
  const fell = Math.random() < .5 ? 'H' : 'T', won = fell === call, face = fell === 'H' ? 'Heads' : 'Tails';
  sheet(`<h2 id="cointext">In the air…</h2><div class="coin toss ${fell}"><div><span>H</span><span>T</span></div></div><p id="coinwho" role="status">You called ${call === 'H' ? 'heads' : 'tails'}.</p><button class="key" id="coingo" data-act="xfirst:${won ? 0 : 1}" disabled>Game on</button>`);
  sound('tick'); setTimeout(() => {
    const go = $('#coingo'); if (!go) return; const line = won ? 'You throw first.' : `${nameOf(db.xs.opp)} ${nameOf(db.xs.opp) === 'You' ? 'throw' : 'throws'} first.`;
    $('#cointext').textContent = `${face}!`; $('#coinwho').innerHTML = `<b>${esc(line)}</b>`; go.disabled = false; sound('win'); if (db.voice !== false) speak(`${face}. ${line}`);
  }, calm.matches ? 300 : 1500);
}
function bullSheet() {
  const me = nameOf('me'), opp = db.xs.opp, them = nameOf(opp); let art = '', text = 'One dart each at the bull. Who was nearest?';
  if (opp === 'bot' || opp === 'past') { // the computer really throws one
    const sd = wobble(opp === 'past' ? pastPick(db.xs)?.a || 45 : levelOf(db.xs.bot)), g = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()), x = g() * sd, y = g() * sd, d = Math.hypot(x, y), at = DartEye.segment(x, y).seg;
    text = `${opp === 'past' ? 'Your past self’s' : 'The computer’s'} dart is ${at === 'D25' ? 'in the bull' : at === 'S25' ? 'in the 25' : at === 'M' ? 'off the board' : `in the ${say(at).replace('T', 'treble ').replace('D', 'double ')}`}, ${Math.max(1, Math.round(d))} mm from the middle. Now throw yours. Who was nearest?`;
    art = `<div class="bullart">${board({ extra: `<circle cx="${(x * 167 / 170).toFixed(1)}" cy="${(y * 167 / 170).toFixed(1)}" r="6" fill="#ffd21f" stroke="#131211" stroke-width="3"/>` })}</div>`;
  }
  sheet(`<h2>Bull up</h2>${art}<p>${text}</p><div class="row">${key('xfirst:0', esc(me))}${key('xfirst:1', esc(them))}</div>${key('xbull', 'Too close to call, throw again', '', 'alt sm')}${key('xsetup', 'Back', '', 'alt sm')}`);
}
function xStart(first) {
  const x = db.xs, start = x.start === 'custom' ? Math.floor(+x.custom) : +x.start; let opp = x.opp;
  if (!(start >= 2 && start <= 9999)) return xSetup('Custom scores can be anything from 2 to 9999.');
  if (opp === 'new') {
    const n = x.name.replace(/\s+/g, ' ').trim(); if (!n) return xSetup('Give them a name first.');
    const had = people().find(p => p.id !== 'me' && p.name.toLowerCase() === n.toLowerCase()); opp = had ? had.id : 'p' + Date.now().toString(36); if (!had) people().push({ id: opp, name: n }); x.opp = opp; x.name = '';
  }
  if (start === 3 && x.inn === 'D' && x.out === 'D') return xSetup('3 can’t be done with double in and double out. Pick another score.');
  const solo = opp === 'none', old = opp === 'past' ? pastPick(x) : null; if (opp === 'past' && !old) return xSetup('There’s no match from that score to play back yet.');
  if (first === undefined && !solo && x.first === 'coin') return coinSheet();
  if (first === undefined && !solo && x.first === 'bull') return bullSheet();
  xBegin({ start, inn: x.inn, out: x.out, legs: +x.legs, sets: solo ? 1 : +x.sets, ids: solo ? ['me'] : ['me', old ? 'bot' : opp], bot: old ? Math.round(old.a) : levelOf(x.bot), auto: opp === 'bot' && x.bot === 'auto', first: solo ? 0 : first !== undefined ? +first : x.first === 'opp' ? 1 : 0,
    ...(old ? { kind: 'past', botName: nameOf('past'), ghost: old.l } : {}) });
}
function xBegin(cfg) {
  const m = MODES.find(q => q.id === 'x01'); if (mode()) SYSTEM.home(); clearFx(); db.view = 'x01'; db.play.x01 = { botName: cfg.botName }; db.play.x01 = m.start(rec(m), cfg);
  db.typed = ''; undoStack = []; popped = null; closeSheet(); awake(); scrollTo(0, 0); announce(`Game on. ${nameOf(db.play.x01.ids[db.play.x01.turn])} to throw`); if (cam.on) camNext();
}
