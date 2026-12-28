'use strict';
MODES.push({
  id: 'warm', name: 'Warm up', tone: 'ink', timer: true,
  blurb: 'A timer that keeps changing your target',
  how: 'Pick 10, 20 or 30 minutes and press Start. Every five minutes you get something different to work on, and the lit target moves every minute. It starts gently and always ends on doubles, with a different mix in between each time. Bored of a drill? Swap gives you a different one without losing any time. Skip jumps ahead, which makes the warm-up shorter. A bell tells you when to change, so leave the sound on. The timer pauses if you go back to the home screen.',
  rec: () => ({ done: 0, mins: 0, log: [] }),
  start: (r, p) => ({ mins: p ? p.mins : 20, plan: warmPlan(p ? p.mins : 20), at: 0, t0: 0, done: false, msg: '' }),
  best: r => r.done ? `${plural(r.done, 'warm-up')} finished` : 'Start here before you play',
  recent: () => ({ title: '', vals: [] }),
  act(g, r, a, v) {
    if (g.done) return;
    if (a === 'mins') { g.mins = +v; g.plan = warmPlan(g.mins); }
    if (a === 'toggle') { if (g.t0) this.pause(g); else { g.t0 = Date.now(); sound('hit'); } }
    warmSpot = '';
    if (a === 'swap') { // something different, same clock
      const i = warmAt(g).i, rest = Object.keys(DRILLS).filter(k => k !== g.plan[i]), unused = rest.filter(k => !g.plan.includes(k));
      g.plan[i] = pick(unused.length ? unused : rest); sound('tick');
    }
    if (a === 'skip') { g.at = (warmAt(g).i + 1) * BLOCK; if (g.t0) g.t0 = Date.now(); if (g.at >= g.plan.length * BLOCK) this.finish(g, r); else sound('bell'); }
  },
  pause(g) { if (g.t0) { g.at = warmAt(g).el; g.t0 = 0; } },
  finish(g, r) { g.done = true; g.t0 = 0; g.at = g.plan.length * BLOCK; r.done++; r.mins += g.mins; countDarts(0); sound('win'); },
  view(g) {
    const w = warmAt(g), aim = w.drill.aim[w.m], n = +aim.replace(/\D/g, ''), k = aim[0], begun = g.at || g.t0;
    const lit = (q, ring) => q === n && (k === 'D' ? ring === 'd' : k === 'T' ? ring === 't' : true);
    g.msg = w.drill.tip;
    const nxt = g.plan[w.i + 1];
    return {
      score: `<div class="line"><div class="num clock" id="clock" data-pop="${w.i}">${clock(w.left)}</div>
        <div class="side">Aim for<b>${say(k === 'D' || k === 'T' ? aim : 'S' + n)}</b>${nxt ? `Next: ${DRILLS[nxt].name}` : 'Last one'}</div></div>
        <div class="steps" aria-hidden="true">${g.plan.map((_, i) => `<i><u style="width:${i < w.i ? 100 : i > w.i ? 0 : (BLOCK - w.left) / BLOCK * 100}%"></u></i>`).join('')}</div>
        <h3>${w.drill.name}</h3>`,
      board: board({ seg: (q, ring) => ({ cls: lit(q, ring) ? 'aim' + (g.t0 ? ' pulse' : '') : k === 'D' || k === 'T' ? '' : 'dim' }), num: q => q === n ? 'aim' : '' }),
      ctl: begun ? `<div class="row">${key('toggle', g.t0 ? 'Pause' : 'Carry on', `<span id="total">${clock(w.total)}</span> to go`, 'dark', 1)}${key('swap', 'Swap', 'new drill, same time', '', 2)}${key('skip', nxt ? 'Skip' : 'Finish', nxt ? 'jump ahead' : 'end now', '', 3)}</div>`
        : `<div class="row">${[10, 20, 30].map(x => `<button class="key" data-act="mins:${x}" aria-pressed="${g.mins === x}">${x}<small>minutes</small></button>`).join('')}</div>${key('toggle', 'Start', '', 'hot', 1)}`
    };
  },
  result: g => `<h2>You’re warmed up</h2><p>Arm’s loose, eye’s in. What are you playing?</p>
    ${`<div class="grid2">${MODES.filter(m => !m.timer).map(m => key('open:' + m.id, m.name)).join('')}</div>`}${key('new', 'Warm up again', '', 'alt sm')}`
});
