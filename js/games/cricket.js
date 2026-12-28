'use strict';
MODES.push({
  id: 'cricket', name: 'Cricket', tone: 'green', crew: 4, against: true,
  blurb: 'Close 15 to 20 and the bull before they do',
  how: 'Only 15 to 20 and the bull count. Hit a number three times to close it: a double is two hits, a treble is three. Once you’ve closed a number, every extra hit scores its value until everyone else has closed it too. To win, close everything and have at least as many points as anyone else. Tap where each dart lands, or Next if the rest missed.',
  cam: (g, s) => 'dart:' + s,
  rec: () => ({ won: 0, lost: 0, best: 0, log: [] }),
  start(r, p) {
    const c = p || { ids: ['me'], bot: 45 }, first = p?.P ? (p.first + 1) % p.ids.length : 0, g = { ids: [...c.ids], bot: c.auto ? pace() : c.bot, auto: !!c.auto, first, turn: first, P: c.ids.map(() => ({ m: {}, pts: 0, darts: 0, marks: 0 })), visit: [], tn: 0, done: false, msg: '' };
    g.msg = c.ids.length > 1 ? `${nameOf(g.ids[first])} to throw first.` : 'Close them all in as few darts as you can.'; return g;
  },
  best: r => db.play.cricket && !db.play.cricket.done ? 'Game in progress' : r.won + r.lost ? `Won ${r.won} of ${r.won + r.lost}` : r.best ? `Closed out in ${r.best} darts` : 'No games yet',
  recent: () => ({ title: '', vals: [] }),
  hit(g, v) {
    const p = g.P[g.turn], n = +v.slice(1), k = v === 'M' ? 0 : { S: 1, D: 2, T: 3 }[v[0]]; p.darts++; g.visit.push(v); if (!k || !CRICKET.includes(n)) return 0;
    const had = p.m[n] || 0, add = Math.min(k, 3 - had), extra = k - add, open = g.P.some((q, i) => i !== g.turn && (q.m[n] || 0) < 3); p.m[n] = had + add; if (extra && open) p.pts += extra * n; const got = add + (open ? extra : 0); p.marks += got;
    if (CRICKET.every(c => p.m[c] === 3) && g.P.every(q => q.pts <= p.pts)) { g.done = true; g.win = g.turn; }
    return got;
  },
  aim(g) { // the computer closes from the top, and scores first if it's behind
    const p = g.P[g.turn], behind = g.P.some((q, i) => i !== g.turn && q.pts > p.pts), score = CRICKET.find(n => p.m[n] === 3 && g.P.some((q, i) => i !== g.turn && (q.m[n] || 0) < 3)), next = CRICKET.find(n => (p.m[n] || 0) < 3), n = (behind && score && (g.visit.length < 2 || !next)) ? score : next || score || 20; return n === 25 ? 'D25' : 'T' + n;
  },
  act(g, r, a, v) {
    if (g.done || (a !== 'bot' && isBot(g.ids[g.turn]))) return; if (a === 'bot') return crewBot(this, g, r); if (a !== 'dart' && a !== 'pass') return;
    guest = g.ids[g.turn] !== 'me'; const list = a === 'pass' ? Array(3 - g.visit.length).fill('M') : [v]; countDarts(list.length);
    for (const q of list) { const got = this.hit(g, q); sound(got ? 'hit' : 'miss'); g.msg = got ? `${got === 1 ? 'One mark' : got + ' marks'} on ${numName(+q.slice(1))}.` : 'Nothing there. Next one.'; }
    guest = false; crewNext(this, g, r);
  },
  over(g, r) { const me = g.ids.indexOf('me'); if (g.ids.length === 1) { const d = g.P[0].darts; g.beat = !!r.best && d < r.best; g.old = r.best; if (!r.best || d < r.best) r.best = d; r.log.push(d); } else r[g.win === me ? 'won' : 'lost']++; },
  view(g) {
    const solo = g.ids.length === 1, bot = botUp(), p = g.P[g.turn], live = n => (p.m[n] || 0) < 3 || (!solo && g.P.some((q, i) => i !== g.turn && (q.m[n] || 0) < 3)), mark = k => k ? `<svg viewBox="0 0 24 24" aria-label="${plural(k, 'mark')}"><path d="M5 19L19 5${k > 1 ? 'M5 5l14 14' : ''}"/>${k > 2 ? '<circle cx="12" cy="12" r="10"/>' : ''}</svg>` : '';
    return {
      score: `<table class="crk num" data-pop="${p.pts}"><thead><tr><th></th>${CRICKET.map(n => `<th>${n === 25 ? 'B' : n}</th>`).join('')}</tr></thead><tbody>${g.ids.map((id, i) => `<tr class="${i === g.turn && !g.done ? 'on' : ''}"><th><span>${esc(nameOf(id))}</span><b>${solo ? g.P[i].darts : g.P[i].pts}</b></th>${CRICKET.map(n => `<td>${mark(g.P[i].m[n] || 0)}</td>`).join('')}</tr>`).join('')}</tbody></table>${dartSlots(g)}`,
      board: bot ? board({ extra: shotMarks(g) }) : board({ seg: (n, ring) => ({ cls: CRICKET.includes(n) && live(n) ? '' : 'dim', act: g.done ? '' : `dart:${ring[0].toUpperCase()}${n}`, label: say(ring[0].toUpperCase() + n) }), num: n => CRICKET.includes(n) && live(n) ? '' : 'dim' }),
      ctl: g.done ? key('new', 'Rematch', '', 'hot') : bot ? botKey(g) : `<div class="row">${key('dart:M', 'Miss', '', 'dark', 0)}${key('pass', 'Next', g.visit.length ? 'the rest missed' : 'all three missed', '', 'Enter')}</div>`
    };
  },
  result(g) {
    const solo = g.ids.length === 1, who = nameOf(g.ids[g.win]); return `${g.beat ? `<div class="tag">New best. ${wellDone()}</div>` : ''}<h2>${solo ? 'All closed' : who === 'You' ? 'You win' : `${esc(who)} wins`}</h2>${solo ? `<div class="huge">${g.P[0].darts}</div><p><b>darts.</b> ${g.beat ? `Down from ${g.old}.` : g.old ? `Your best is ${Math.min(g.old, g.P[0].darts)}.` : 'That’s your first mark.'}</p>` : `<table class="res"><thead><tr><th></th><th>Points</th><th>Marks a visit</th></tr></thead><tbody>${g.ids.map((id, i) => `<tr><td>${esc(nameOf(id))}</td><td>${g.P[i].pts}</td><td>${one(g.P[i].darts ? g.P[i].marks / g.P[i].darts * 3 : 0)}</td></tr>`).join('')}</tbody></table>`}
      <div class="row">${key('new', solo ? 'Go again' : 'Rematch')}${key('crewset:cricket', 'Change', '', 'alt')}${key('home', 'Home', '', 'alt')}</div>`;
  }
});
