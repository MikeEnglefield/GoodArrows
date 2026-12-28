'use strict';
/* ----- daily session ----- */
const STEP = {
  lock: { n: 5, name: x => `Five runs at ${numName(x.num)}`, unit: 'run' },
  check: { n: 5, name: () => 'Five checkouts', unit: 'checkout' },
  barney: { n: 1, name: () => 'A round of Barney', unit: 'round' },
  bob: { n: 1, name: () => 'Bob’s 27', unit: 'round' }
};
const session = () => db.sess && !db.sess.done && db.sess.day === today() ? db.sess : null;
function newSession() {
  const weak = ranked(strengths(30).num).filter(x => x.n <= 20)[0];
  db.sess = { day: today(), num: weak ? weak.n : pick([20, 19, 18, 17, 16]), weak: !!weak, steps: ['lock', 'check', new Date().getDate() % 2 ? 'bob' : 'barney'], i: 0, n: 0, notes: [], vals: [], show: 'start', done: false };
}
function sessionSheet(x) {
  const last = x.i >= x.steps.length, s = dayStreak();
  const list = `<ol>${x.steps.map((id, i) => `<li><span>${STEP[id].name(x)}</span><b>${x.notes[i] ?? (i === x.i ? 'Next' : '')}</b></li>`).join('')}</ol>`;
  if (last) return sheet(`<div class="tag">Session done. ${wellDone()}</div><h2>${s > 1 ? `${s} days running` : 'That’s today sorted'}</h2>${list}<p>${s > 1 ? 'Keep it going tomorrow.' : 'Come back tomorrow and start a streak.'}</p>
    <div class="row">${key('map', 'Your board')}${key('home', 'Home', '', 'alt')}</div>`);
  sheet(`<h2>${x.i ? 'Nice. What’s next' : 'Today’s session'}</h2>${x.i ? '' : `<p>About 15 minutes. ${x.weak ? `We’re starting on ${numName(x.num)} because it’s your weakest number lately.` : 'The more you play, the more it picks out what you need.'}</p>`}${list}${key('sessgo', x.i ? 'Next' : 'Start')}`);
}
function sessionCount(id, r) { // called when a run, checkout or round is finished
  const x = session(); if (!x || x.steps[x.i] !== id) return;
  const v = r.log.at(-1); x.vals.push(Array.isArray(v) ? v[1] : v); x.n++;
  if (x.n < STEP[id].n) return;
  x.notes.push(id === 'lock' ? `Best run ${Math.max(...x.vals)}` : id === 'check' ? plural(sum(x.vals), 'dart') : x.vals[0] || 'Out');
  x.i++; x.n = 0; x.vals = []; x.show = 'step';
  if (x.i === x.steps.length) { x.done = true; party(); }
}
