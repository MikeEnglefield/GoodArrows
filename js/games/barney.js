'use strict';
MODES.push({
  id: 'barney', name: 'Barney', tone: 'red',
  blurb: '1 to 20, three darts at each',
  how: 'Work round the board from 1 to 20 with three darts at each number. A single scores 1, a double 2 and a treble 3. Only the number you’re on counts. The most you can score is 180. Tap the button for each dart, or tap the lit number on the board.',
  cam: (g, s) => 'pts:' + (s !== 'M' && +s.slice(1) === g.hits.length ? { S: 1, D: 2, T: 3 }[s[0]] : 0),
  match: { turns: 20, rule: () => 'Take turns with three darts at each number, 1 to 20. Highest score wins.', score: g => sum(g.hits.map(sum)), show: g => sum(g.hits.map(sum)) },
  rec: () => ({ best: 0, by: [], log: [] }),
  start: () => ({ tn: 0, hits: [[]], done: false, msg: pick(CHEER.go) }),
  best: r => r.best ? `Best score ${r.best} out of 180` : 'No best yet. Set the first one.',
  recent: r => ({ title: 'Your last scores', vals: r.log }),
  act(g, r, a, v) {
    if (a !== 'pts' || g.done) return;
    v = +v; const cur = g.hits.at(-1), n = g.hits.length;
    cur.push(v); countDarts(1); logDart('barney', 'S' + n, v ? 'SDT'[v - 1] + n : 'M'); sound(v ? 'hit' : 'miss');
    if (cur.length === 3) g.tn = (g.tn || 0) + 1;
    if (cur.length < 3) { g.msg = v === 3 ? 'Treble! Lovely.' : v === 2 ? 'Double. Nice.' : v ? pick(CHEER.hit) : pick(CHEER.miss); return; }
    const by = g.hits.map(sum), tot = sum(by), here = by.at(-1);
    announce(n < 20 ? `${here}. ${n + 1} next` : `Final score, ${tot}`);
    if (n < 20) {
      g.hits.push([]);
      const gap = r.best ? tot - sum(r.by.slice(0, n)) : 0;
      g.msg = here === 9 ? `Three trebles on ${n}! Outrageous.` : r.best && gap > 0 ? `${here} on the ${n}s. You’re ahead of your best.` : here ? `${here} on the ${n}s. On to ${n + 1}.` : `Nothing there. ${n + 1} is a fresh start.`;
      return;
    }
    g.done = true; g.total = tot; g.old = r.best; g.beat = r.best > 0 && tot > r.best;
    if (tot > r.best) { r.best = tot; r.by = by; }
    r.log.push(tot);
    g.msg = g.beat ? `Up from ${g.old}. All that practice is showing.` : !g.old ? 'That’s your first mark. Now you’ve something to chase.' : tot === g.old ? 'Level with your best.' : `${plural(g.old - tot + 1, 'point')} short of a new best. Good session.`;
    sound('win'); if (g.beat) party();
  },
  view(g, r) {
    const n = g.hits.length, cur = g.done ? [] : g.hits.at(-1), by = g.hits.map(sum), tot = sum(by);
    const full = g.done ? 20 : n - 1, gap = r.by.length && !g.done ? sum(by.slice(0, full)) - sum(r.by.slice(0, full)) : null;
    const pace = gap === null || !full ? (r.best ? `Best ${r.best}` : 'First round') : gap > 0 ? `${gap} ahead of best` : gap < 0 ? `${-gap} behind best` : 'Level with best';
    const slots = [0, 1, 2].map(i => `<span class="slot ${i < cur.length ? 'f' : ''}">${i < cur.length ? cur[i] : ''}</span>`).join('');
    return {
      score: `<div class="line"><div class="num" data-pop="${n}">${n}</div>
        <div class="side">Score<b>${tot}</b>${pace}<div class="slots">${slots}</div></div></div>`,
      board: board({
        seg: (k, ring) => k === n && !g.done ? { cls: ring[0] === 's' ? 'aim pulse' : '', act: `pts:${{ s: 1, d: 2, t: 3 }[ring[0]]}`, label: PTS[{ s: 1, d: 2, t: 3 }[ring[0]]] } : { cls: k < n && k !== 25 ? '' : 'dim' },
        num: k => k === n && !g.done ? 'aim' : k > n ? 'dim' : '',
        inside: k => k <= full ? { text: by[k - 1] } : null
      }),
      ctl: g.done ? key('new', 'Play again', '', 'hot') : `<div class="row">${key('pts:0', 'Miss', '0', 'dark', 0)}${key('pts:1', 'Single', '1 point', 'lite', 1)}${key('pts:2', 'Double', '2 points', 'lite', 2)}${key('pts:3', 'Treble', '3 points', 'lite', 3)}</div>`
    };
  },
  result(g) {
    return `${g.beat ? `<div class="tag">New best. ${wellDone()}</div>` : ''}<h2>Round complete</h2><div class="huge">${g.total}</div><p><b>out of 180.</b> ${g.msg}</p>
      <div class="row">${key('new', 'Play again')}${key('home', 'Home', '', 'alt')}</div>`;
  }
});
