'use strict';
MODES.push({
  id: 'press', name: 'Pressure', tone: 'ink',
  blurb: 'One visit at each finish, and they get harder',
  how: 'You get a score and one visit to take it out, finishing on a double or the bull. Do it and the next one is harder. Miss and you lose a life. Three lives gone and it’s over. Levels 1 to 4 need just the double, 5 to 8 need two darts, and from there it climbs all the way to 170.',
  cam: (g, s) => 'dart:' + s,
  match: { rule: () => 'Take turns, one visit at a time, with three lives each. Whoever takes out the most wins.', score: g => g.lvl - 1, show: g => g.lvl - 1 },
  rec: () => ({ best: 0, log: [] }),
  target(l, last) { const q = l < 5 ? FINISHES.filter(n => par(n) === 1 && n <= 40) : l < 9 ? FINISHES.filter(n => n < 61 && par(n) === 2) : FINISHES.filter(n => { const [a, b] = l < 13 ? [61, 80] : l < 17 ? [81, 100] : l < 21 ? [101, 130] : [131, 170]; return n >= a && n <= b; }); return pick(q.filter(n => n !== last)); },
  start() { const n = this.target(1); return { lvl: 1, lives: 3, left: n, from: n, visit: [], next: false, darts: 0, tn: 0, done: false, msg: `Three darts at ${n}. No second chances.` }; },
  best: r => r.best ? `Most taken out ${r.best}` : 'No best yet. Set the first one.',
  recent: r => ({ title: 'Finishes taken out, last few games', vals: r.log }),
  act(g, r, a, v) {
    if (a !== 'dart' || g.done) return; const was = g.from, res = throwDart(g, v, 'press'); if (res === 'ok' && !g.next) return;
    if (res === 'win') { g.lvl++; g.hot = r.best && g.lvl - 1 > r.best && !g.party; if (g.hot) { g.party = true; shout(g.lvl - 1, 'Most you’ve ever taken out'); } else sound('win'); } else g.lives--;
    if (!g.lives) {
      const n = g.lvl - 1; g.done = true; g.total = n; g.old = r.best; g.beat = r.best > 0 && n > r.best; r.best = Math.max(r.best, n); r.log.push(n); announce(`Final score, ${n}`);
      g.msg = g.beat ? `Up from ${g.old}. Ice in your veins.` : !g.old ? 'That’s your first mark.' : n === g.old ? 'Level with your best.' : `Your best is ${g.old}. Go again.`; sound(n ? 'win' : 'miss'); if (g.beat) party(); return;
    }
    const n = this.target(g.lvl, was); Object.assign(g, { left: n, from: n, visit: [], next: false });
    g.msg = res === 'win' ? `${was} gone. ${g.lvl === 5 || g.lvl === 9 || g.lvl === 13 || g.lvl === 17 || g.lvl === 21 ? 'They get harder from here.' : 'Now this one.'}` : `${was} got away. ${plural(g.lives, 'life').replace('lifes', 'lives')} left.`; announce(res === 'win' ? `Checked out. You require ${n}` : `You require ${n}`);
  },
  view(g, r) {
    if (g.done) return { score: `<div class="line"><div class="num">${g.total}</div><div class="side">Taken out<b>${g.total}</b></div></div>`, board: board(), ctl: key('new', 'Play again', '', 'hot') };
    const d = dartScreen(g); return { score: `<div class="line"><div class="num" data-pop="${g.left}">${g.left}</div><div class="side">Level ${g.lvl}<b>${plural(g.lives, 'life').replace('lifes', 'lives')}</b>${r.best ? `Best ${r.best}` : 'One visit each'}${d.slots}</div></div>${d.route}`, board: d.board, ctl: d.ctl };
  },
  result(g) { return `${g.beat ? `<div class="tag">New best. ${wellDone()}</div>` : ''}<h2>Out of lives</h2><div class="huge">${g.total}</div><p><b>taken out.</b> ${g.msg}</p><div class="row">${key('new', 'Play again')}${key('home', 'Home', '', 'alt')}</div>`; }
});
