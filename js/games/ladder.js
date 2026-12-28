'use strict';
MODES.push({
  id: 'ladder', name: 'Ladder', tone: 'ink',
  blurb: 'Climb from 41, nine darts a rung',
  how: 'Start on 41. You have three visits, so nine darts, to check out on a double or the bull. Do it and the score goes up by one. Run out of darts and it drops by one, but never below 41. A bust uses up the rest of that visit. Your place is kept between sessions, and your best is the highest score you’ve taken out.',
  cam: (g, s) => 'dart:' + s,
  match: { turns: 5, rule: () => 'Five goes each, starting from 41. A go is one score, up to nine darts. Whoever climbs highest wins.', score: g => g.goal, show: g => g.goal },
  rec: () => ({ best: 0, log: [] }),
  start: () => ({ goal: 41, left: 41, from: 41, visit: [], next: false, darts: 0, tn: 0, hot: false, msg: 'First rung. 41 in nine darts.' }),
  best: r => r.best ? `Highest rung ${r.best}` : 'No best yet',
  recent: r => ({ title: 'Your last rungs', vals: r.log }),
  act(g, r, a, v) {
    if (a !== 'dart') return;
    const turns = g.tn || 0, res = throwDart(g, v, 'ladder'), was = g.goal;
    if (res === 'bust') g.darts = Math.ceil(g.darts / 3) * 3;
    g.tn = turns;
    if (res !== 'win' && g.darts < 9) {
      const left = 3 - g.darts / 3;
      if (g.next) announce(`${res === 'bust' ? 'Bust. ' : ''}You require ${g.left}`);
      if (g.next) g.msg = res === 'bust' ? `Bust. Back to ${g.left}, ${plural(left, 'visit')} left.` : `${g.left} left with ${plural(left, 'visit')} to go.`;
      return;
    }
    g.tn = turns + 1;
    if (res === 'win') {
      const old = r.best; r.log.push(was); g.goal = Math.min(170, was + 1);
      g.msg = was === 170 ? 'Top of the ladder. Unbelievable.' : `${was} done in ${g.darts}. Up to ${g.goal}.`;
      if (was > old) {
        r.best = was;
        if (old && !g.hot) { g.hot = true; shout(was, 'Highest rung yet'); } else sound('win');
        if (old) g.msg = `${was} is your highest yet. Up to ${g.goal}.`;
      } else sound('win');
    } else { g.goal = Math.max(41, was - 1); g.hot = false; g.msg = was === 41 ? '41 got away. Have another go.' : `${was} got away. Down to ${g.goal}, then back up.`; }
    announce(res === 'win' ? `Checked out. You require ${g.goal}` : `Down to ${g.goal}`);
    Object.assign(g, { left: g.goal, from: g.goal, visit: [], next: false, darts: 0 });
  },
  view(g, r) {
    const d = dartScreen(g);
    return {
      score: `<div class="line"><div class="num" data-pop="${g.left}">${g.left}</div>
        <div class="side">Rung ${g.goal}<b>${9 - g.darts} left</b>${r.best ? `Highest rung ${r.best}` : 'Nine darts to finish'}${d.slots}</div></div>${d.route}`,
      board: d.board, ctl: d.ctl
    };
  }
});
