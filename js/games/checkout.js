'use strict';
const bandKeys = g => `<div class="row">${[[0, 'Any'], [1, '1 dart'], [2, '2 darts'], [3, '3 darts']].map(([b, t]) => `<button class="key alt sm" data-act="band:${b}" aria-pressed="${g.band === b}">${t}</button>`).join('')}</div>`;

MODES.push({
  id: 'check', name: 'Checkout', tone: 'green',
  blurb: 'Take out a random score, 170 or less',
  how: 'Get the score to exactly 0, finishing on a double or the bull. The yellow segment is your suggested next dart. Tap where each dart lands. If you bust, you go back to the score you had at the start of that visit, and the darts still count. Scores that can be done in one, two or three darts each keep their own best, so a 32 never competes with a 170.',
  cam: (g, s) => 'dart:' + s,
  match: { race: true, rule: () => 'Everyone gets the same score and takes turns with three darts. When someone checks out, the others finish that round. Fewest darts wins.', score: g => g.done ? -g.darts : -9999, show: g => g.done ? plural(g.darts, 'dart') : g.left },
  rec: () => ({ best: {}, high: 0, log: [] }),
  start(r, p, again) {
    const band = p ? p.band : 0;
    const pool = FINISHES.filter(n => (!band || par(n) === band) && (!p || n !== p.start));
    const n = again && p ? p.start : pick(pool);
    return { band, start: n, left: n, from: n, visit: [], next: false, darts: 0, tn: 0, done: false, msg: pick(CHEER.go) };
  },
  best(r) {
    const b = [1, 2, 3].filter(k => r.best[k]).map(k => `${r.best[k]} on a ${k}-dart finish`);
    return r.high ? `Highest 3-dart checkout ${r.high}` : b.length ? `Fewest darts: ${b.at(-1)}` : 'No best yet. Set the first one.';
  },
  recent: r => ({ title: 'Darts used on recent checkouts', vals: r.log.map(x => x[1]), low: true }),
  options: g => `<p>Which finishes do you want?</p>${bandKeys(g)}`,
  act(g, r, a, v) {
    if (a === 'band') { db.play.check = this.start(r, { band: +v }); closeSheet(); return; }
    if (a !== 'dart' || g.done) return;
    if (throwDart(g, v, 'check') === 'win') this.finish(g, r);
  },
  finish(g, r) {
    const b = par(g.start), old = r.best[b], perfect = g.darts === b, oldHigh = r.high;
    announce(`${g.start} checked out in ${plural(g.darts, 'dart')}`);
    g.left = 0; g.done = true; g.beat = !!old && g.darts < old; g.first = !old; g.old = old || 0;
    g.highBeat = g.darts <= 3 && g.start > oldHigh && b > 1;
    if (!old || g.darts < old) r.best[b] = g.darts;
    if (g.darts <= 3 && b > 1) r.high = Math.max(r.high, g.start);
    r.log.push([g.start, g.darts]);
    g.msg = perfect ? 'Perfect. It can’t be done in fewer.' : g.beat ? `Down from ${g.old} on ${b}-dart finishes.` : g.first ? `That sets your mark for ${b}-dart finishes.` :
      g.darts === old ? 'Level with your best.' : `Your best on a ${b}-dart finish is ${old}. It’s there for the taking.`;
    sound('win'); if (g.beat || (g.highBeat && oldHigh) || perfect) party(); else sound('hit');
  },
  view(g, r) {
    if (g.done) return { score: `<div class="line"><div class="num">0</div><div class="side">Checked out<b>${g.start}</b></div></div>`, board: board(), ctl: key('new', 'Next score', '', 'hot') };
    const b = par(g.start), d = dartScreen(g);
    return {
      score: `<div class="line"><div class="num" data-pop="${g.left}">${g.left}</div>
        <div class="side">Started on ${g.start}<b>${plural(g.darts, 'dart')}</b>${r.best[b] ? `Best ${b}-dart finish: ${r.best[b]}` : `${b}-dart finish`}${d.slots}</div></div>${d.route}`,
      board: d.board, ctl: d.ctl
    };
  },
  result(g) {
    return `${g.beat ? `<div class="tag">New best. ${wellDone()}</div>` : g.highBeat ? `<div class="tag">Highest 3-dart checkout. ${wellDone()}</div>` : ''}
      <h2>${g.start} checked out</h2><div class="huge">${g.darts}</div><p><b>${g.darts === 1 ? 'dart' : 'darts'}.</b> ${g.msg}</p>
      <div class="row">${key('new', 'Next score')}${key('again', 'Same again', '', 'alt')}</div>${bandKeys(g)}`;
  }
});
