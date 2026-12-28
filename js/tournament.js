'use strict';
/* ----- the tournament: three rounds against computer players who get better ----- */
const ROUNDS = ['Quarter-final', 'Semi-final', 'Final'], CUPLEGS = [3, 3, 5], CROWD = ['Colin', 'Karen', 'Terry', 'Sue', 'Graham', 'Helen', 'Mick', 'Rachel', 'Tony', 'Sally', 'Neil', 'Louise', 'Stuart', 'Claire', 'Phil', 'Lisa', 'Keith', 'Rebecca', 'Ray', 'Kelly'];
function cupNew(start) {
  const mine = people().map(p => nameOf(p.id).toLowerCase()), pool = CROWD.filter(n => !mine.includes(n.toLowerCase())).sort(() => Math.random() - .5).slice(0, 7), base = pace();
  // seats 0 and 1 meet first, then the winner of 2 and 3, then the winner of 4 to 7. The ones you'd meet are the strongest of their group.
  const at = d => Math.round(Math.max(18, Math.min(92, base + d + Math.random() * 4 - 2))), avgs = [0, at(-9), at(-2), at(-12), at(6), at(-6), at(-1), at(-10)];
  db.cup = { start, round: 0, state: 'on', who: ['me', ...pool], avg: avgs }; (db.cups ||= { played: 0, won: 0, final: 0 }).played++;
}
const cupFoe = c => c.round === 0 ? 1 : c.round === 1 ? 2 : 4;
function cupResult(won) {
  const c = db.cup, k = db.cups ||= { played: 1, won: 0, final: 0 }; if (!c || c.state !== 'on') return; if (won && c.round === 1) k.final++;
  if (!won) { c.state = 'out'; return; } c.round++; if (c.round > 2) { c.state = 'won'; k.won++; }
}
function cupSheet() {
  const c = db.cup, k = db.cups, nm = i => i ? esc(c.who[i]) : esc(nameOf('me')), live = c?.state === 'on' && db.play.x01?.cup && !db.play.x01.done && db.play.x01.tn > 0;
  if (!c) return sheet(`<h2>Tournament</h2><p>Eight players, three rounds, and one of them is you. Each opponent is better than the last, set around your own average.</p>${k?.won ? `<p><b>${plural(k.won, 'title')} so far.</b></p>` : ''}<div class="row">${key('cupnew:301', '301', 'quicker')}${key('cupnew:501', '501', 'full length')}</div>${key('close', 'Not now', '', 'alt sm')}`);
  const done = c.state === 'on' ? c.round : 3, q1 = c.round > 0 ? 0 : 1, s1 = c.round > 1 ? 0 : 2, f1 = c.round > 2 ? 0 : 4, when = (r, w) => done > r ? w : null;
  const line = (a, b, w) => `<li><span class="${w !== null && w !== a ? 'lost' : ''}">${a === null ? 'To be decided' : nm(a)}</span><span class="${w !== null && w !== b ? 'lost' : ''}">${b === null ? 'To be decided' : `${nm(b)} <small>${c.avg[b]}</small>`}</span></li>`;
  const rounds = [[[0, 1, when(0, q1)], [2, 3, when(0, 2)], [4, 5, when(0, 4)], [6, 7, when(0, 6)]], [[when(0, q1), when(0, 2), when(1, s1)], [when(0, 4), when(0, 6), when(1, 4)]], [[when(1, s1), when(1, 4), when(2, f1)]]];
  const title = c.state === 'won' ? 'Champion' : c.state === 'out' ? `Out in the ${ROUNDS[c.round].toLowerCase()}` : ROUNDS[c.round];
  sheet(`${c.state === 'won' ? `<div class="tag">${wellDone()}</div>` : ''}<h2>${title}</h2>${c.state === 'on' ? `<p>${esc(nameOf('me'))} v ${nm(cupFoe(c))}, who plays at ${c.avg[cupFoe(c)]}. ${c.start}, best of ${CUPLEGS[c.round]}.</p>` : `<p>${c.state === 'won' ? `That’s ${plural(k.won, 'title')} now.` : 'It happens to the best. Go again.'}</p>`}
    <div class="cup">${rounds.map((q, r) => `<div><h3>${ROUNDS[r]}${r === 0 ? 's' : ''}</h3><ol>${q.map(z => line(...z)).join('')}</ol></div>`).join('')}</div>
    ${c.state === 'on' ? key(live ? 'open:x01' : 'cupplay', live ? 'Carry on' : `Play ${ROUNDS[c.round].toLowerCase()}`) : key('cupclear', 'New tournament')}<div class="row">${c.state === 'on' ? key('cupclear', 'Pull out', '', 'alt sm') : ''}${key('home', 'Home', '', 'alt sm')}</div>`);
}
/** A typed visit total. Checks it is possible, spots busts, and asks how many darts a finish took. */
function xTotal(t) {
  const g = db.play.x01, no = m => { g.msg = m; db.typed = ''; sound('miss'); }; if (!g || g.done || g.visit.length) return;
  if (t > 180 || [179, 178, 176, 175, 173, 172, 169, 166, 163].includes(t)) return no(`You can’t score ${t} with three darts.`);
  const shut = needIn(g), left = g.from - t;
  if (shut && t > 170) return no('With double in, the most you can score is 170.');
  if (shut && t === 1) return no('You need a double before anything counts.');
  if (left < 0 || (g.out === 'D' && left === 1)) return run('visit:0:3:bust');
  if (left) return run(`visit:${t}:3`);
  if (!finishable(g, t)) return no(`${t} can’t be finished in three darts.`);
  const min = shut ? inOut(t, g.out) : minDarts(t, g.out); if (min === 3) return run(`visit:${t}:3`);
  sheet(`<h2>${t} checked out</h2><p>How many darts did it take?</p><div class="row">${[1, 2, 3].filter(n => n >= min).map(n => key(`xdone:${t}:${n}`, n)).join('')}</div>${key('close', 'Go back', '', 'alt sm')}`);
}
