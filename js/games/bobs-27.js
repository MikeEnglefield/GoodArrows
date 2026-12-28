'use strict';
MODES.push({
  id: 'bob', name: 'Bob’s 27', tone: 'green',
  blurb: 'Doubles under pressure',
  how: 'You start with 27 points. Throw three darts at double 1, then double 2, all the way to double 20 and the bull. Each hit adds what the double is worth, so double 5 is 10 points. If all three miss, you lose that amount once. Drop below 1 and you’re out. The most you can score is 1,437.',
  cam: (g, s) => s === 'D' + (g.d > 20 ? 25 : g.d), // Bob's 27 is scored a visit at a time, so this only says hit or not
  match: { turns: 21, rule: () => 'Everyone starts on 27 and takes turns at each double. Drop below 1 and you’re out. Highest score wins.', score: g => g.score > 0 ? g.score : -100 + g.d, show: g => g.score > 0 ? g.score : 'Out' },
  rec: () => ({ best: 0, far: 0, log: [] }),
  start: () => ({ d: 1, score: 27, last: 0, tn: 0, done: false, msg: 'Three darts at double 1.' }),
  best: r => r.best ? `Best score ${r.best}` : r.far ? `Furthest: ${r.far > 20 ? 'bull' : 'double ' + r.far}` : 'No best yet',
  recent: r => ({ title: 'Your last scores (0 means out early)', vals: r.log }),
  worth: d => d > 20 ? 50 : d * 2,
  act(g, r, a, v) {
    if (a !== 'bob' || g.done) return;
    v = +v; const w = this.worth(g.d), seg = 'D' + (g.d > 20 ? 25 : g.d);
    countDarts(3); for (let i = 0; i < 3; i++) logDart('bob', seg, i < v ? 'H' : 'M');
    g.score += v ? v * w : -w; g.tn = (g.tn || 0) + 1;
    const oldFar = r.far; r.far = Math.max(r.far, g.d);
    const out = g.score < 1;
    announce(out ? 'You’re out' : g.d === 21 ? `Final score, ${g.score}` : String(g.score));
    if (out || g.d === 21) {
      g.done = true; g.out = out; g.total = out ? 0 : g.score; g.old = r.best;
      g.beat = !out && r.best > 0 && g.total > r.best; g.further = out && !r.best && oldFar > 0 && g.d > oldFar;
      r.best = Math.max(r.best, g.total); r.log.push(g.total);
      g.msg = out ? (g.further ? 'That’s further than you’ve ever got. It’s coming.' : 'It gets everyone. Go again and get past it.') :
        g.beat ? `Up from ${g.old}. Doubles are your friend.` : !g.old ? 'All the way through. That’s your first mark.' : g.total === g.old ? 'Level with your best.' : `${g.old + 1 - g.total} short of a new best. You saw it through though.`;
      sound('win'); if (g.beat || g.further) party(); return;
    }
    g.d++; sound(v ? 'hit' : 'miss');
    const nx = g.d > 20 ? 'the bull' : 'double ' + g.d, risk = this.worth(g.d) >= g.score;
    g.msg = risk ? `Must hit ${nx}, or you’re out. Deep breath.` : v === 3 ? `All three! ${nx[0].toUpperCase() + nx.slice(1)} next.` : v ? `Plus ${v * w}. On to ${nx}.` : `Minus ${w}. Reset, then ${nx}.`;
  },
  view(g, r) {
    const n = g.d > 20 ? 25 : g.d, w = this.worth(g.d);
    return {
      score: `<div class="line"><div class="num" data-pop="${g.score}">${Math.max(0, g.score)}</div>
        <div class="side">Aim for<b>${n === 25 ? 'Bull' : 'D' + n}</b>${r.best ? `Best ${r.best}` : `${21 - g.d} to go after this`}</div></div>`,
      board: board({ seg: (k, ring) => ({ cls: k === n && ring === 'd' && !g.done ? 'aim pulse' : k < g.d && ring === 'd' ? '' : k === n ? '' : 'dim' }), num: k => k === n ? 'aim' : k < g.d ? '' : 'dim' }),
      ctl: g.done ? key('new', 'Play again', '', 'hot') : `<div class="row">${key('bob:0', 'None', `−${w}`, 'dark', 0)}${[1, 2, 3].map(i => key('bob:' + i, `${i} hit${i > 1 ? 's' : ''}`, `+${i * w}`, 'lite', i)).join('')}</div>`
    };
  },
  result(g) {
    return `${g.beat ? `<div class="tag">New best. ${wellDone()}</div>` : g.further ? `<div class="tag">Furthest yet. ${wellDone()}</div>` : ''}<h2>${g.out ? `Out on ${g.d > 20 ? 'the bull' : 'double ' + g.d}` : 'All the way through'}</h2>
      ${g.out ? '' : `<div class="huge">${g.total}</div>`}<p>${g.msg}</p><div class="row">${key('new', 'Play again')}${key('home', 'Home', '', 'alt')}</div>`;
  }
});
