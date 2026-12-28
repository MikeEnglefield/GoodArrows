'use strict';
MODES.push({
  id: 'lock', name: 'Lock On', tone: 'red',
  blurb: 'Hit the same number again and again',
  how: 'Tap a number on the board to pick your target. Any part of it counts, doubles and trebles included. Tap +1 for each dart that hits, or +3 when all three do. The moment a dart misses, tap Missed and you’re back to 0. The small figures on the board are your best run on each number.',
  rec: () => ({ best: {}, log: [] }),
  cam: (g, s) => s !== 'M' && +s.slice(1) === g.n ? 'hit:1' : 'miss',
  match: { turns: 5, rule: () => `Five turns each at ${numName(db.play.lock?.n || 20)}. A turn lasts until you miss. Longest run wins.`, score: g => g.top || 0, show: g => g.top || 0 },
  start: (r, p) => ({ n: p ? p.n : 20, run: 0, old: 0, top: 0, tn: 0, msg: pick(CHEER.go) }),
  best: r => { const { n, b } = bestOn(r); return b ? `Best run ${b}, on ${numName(n)}` : 'No best yet. Set the first one.'; },
  recent: r => ({ title: 'Your last runs', vals: r.log.map(x => x[1]) }),
  act(g, r, a, v) {
    const pb = r.best[g.n] || 0;
    if (a === 'pick') {
      if (g.run) r.log.push([g.n, g.run]);
      g.n = +v; g.run = 0; g.msg = r.best[g.n] ? `Going for ${numName(g.n)}. ${r.best[g.n]} is the run to beat.` : `Going for ${numName(g.n)}. First run sets the mark.`;
    }
    if (a === 'hit') {
      v = +v; if (!g.run) g.old = pb;
      const was = g.run; g.run += v; g.top = Math.max(g.top || 0, g.run); countDarts(v); sound('hit');
      for (let i = 0; i < v; i++) logDart('lock', 'S' + g.n, 'H');
      if (g.run > pb) r.best[g.n] = g.run;
      if (g.old && was <= g.old && g.run > g.old) { shout(g.run, `New best on ${numName(g.n)}`); g.msg = 'New best! Every hit from here raises the bar.'; }
      else if (g.old && g.run > g.old) g.msg = 'Still climbing. This is all new ground.';
      else if (g.old && g.run === g.old) g.msg = 'Level with your best. One more beats it.';
      else if (g.old - g.run === 1) g.msg = 'One off your best.';
      else g.msg = pick(CHEER.hit);
    }
    if (a === 'miss') {
      countDarts(1); logDart('lock', 'S' + g.n, 'M'); sound('miss'); g.tn = (g.tn || 0) + 1;
      const run = g.run; g.run = 0; r.log.push([g.n, run]);
      g.msg = !run ? pick(CHEER.miss) : !g.old ? `${run} in a row. That’s your first mark on ${numName(g.n)}.` : run > g.old ? `${run} in a row, up from ${g.old}. Brilliant.` :
        run === g.old ? `${run} in a row, level with your best.` : `${run} in a row, ${g.old + 1 - run} short of a new best. Go again.`;
    }
  },
  view(g, r) {
    const pb = r.best[g.n] || 0;
    return {
      score: `<div class="line"><div class="num" data-pop="${g.run}">${g.run}</div>
        <div class="side">Target<b>${g.n === 25 ? 'Bull' : g.n}</b>Best run<b>${pb || 'None'}</b></div></div>`,
      board: board({
        seg: (n, ring) => ({ cls: n === g.n ? 'aim' : '', act: `pick:${n}`, focus: ring === 's2' || (n === 25 && ring === 'd'), label: `Go for ${numName(n)}` }),
        num: n => n === g.n ? 'aim' : '',
        inside: n => r.best[n] ? { text: r.best[n], fill: n === g.n ? '#131211' : '' } : null
      }),
      ctl: `<div class="row">${key('hit:1', '+1', 'One dart hit', 'lite', 1)}${key('hit:3', '+3', 'All three hit', 'lite', 3)}</div>${key('miss', 'Missed', '', 'dark', 0)}`
    };
  }
});
