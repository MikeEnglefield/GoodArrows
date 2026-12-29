'use strict';
const CLOCKS = { every: ['Every number', 'Singles, doubles and trebles all move you on one.'], skip: ['Skip ahead', 'A single moves you on one, a double skips one number and a treble skips two.'] };
const clockName = d => d > 20 ? 'the bull' : String(d);
MODES.push({
  id: 'clock', name: 'Round the Clock', tone: 'green',
  blurb: 'Every number from 1 to the bull',
  how: 'Hit 1, then 2, and so on up to 20, then finish on the bull. Either part of the bull counts. In Every number, any part of the number moves you on one, so there’s no hiding. In Skip ahead, a double skips the next number and a treble skips the next two, but nothing skips the bull. It keeps your fewest darts and your fastest time for each. The clock starts with your first dart, and a long break counts as a minute.',
  cam: (g, s) => { const n = g.d > 20 ? 25 : g.d; return s === 'M' || +s.slice(1) !== n ? 'dart:M' : `dart:${g.mode === 'skip' && n < 25 ? s[0] : 'S'}${n}`; }, // only what changes the score
  match: { turns: 15, race: true, rule: () => `First all the way round wins, or whoever’s furthest after 15 goes each. You’re playing ${CLOCKS[db.clock === 'skip' ? 'skip' : 'every'][0]}: ${CLOCKS[db.clock === 'skip' ? 'skip' : 'every'][1]}`, score: g => g.done ? 1000 - g.darts : g.d, show: g => g.done ? 'Home' : g.d > 20 ? 'Bull' : g.d },
  rec: () => ({ every: { n: 0, ms: 0 }, skip: { n: 0, ms: 0 }, log: [] }),
  start: () => ({ mode: db.clock === 'skip' ? 'skip' : 'every', d: 1, darts: 0, ms: 0, at: 0, visit: [], tn: 0, done: false, msg: 'Start with a 1.' }),
  best: r => { const l = ['every', 'skip'].filter(k => r[k]?.n).map(k => `${plural(r[k].n, 'dart')}${k === 'skip' ? ' skipping' : ''}`); return l.length ? `Best: ${l.join(', ')}` : 'No best yet'; },
  recent: (r, g) => { const k = (g || db.play.clock)?.mode === 'skip' ? 1 : 0; return { title: `Darts for your last rounds, ${CLOCKS[k ? 'skip' : 'every'][0]}`, vals: r.log.filter(x => x[0] === k).map(x => x[1]), low: true }; },
  act(g, r, a, v) {
    if (a === 'mode' && !g.darts && CLOCKS[v]) { g.mode = db.clock = v; return; }
    if (a !== 'dart' || g.done) return;
    const t = Date.now(), n = g.d > 20 ? 25 : g.d, hit = v !== 'M' && +v.slice(1) === n, was = g.d;
    if (g.at) g.ms += Math.max(0, Math.min(60000, t - g.at)); g.at = t;                // someone at the door shouldn't cost you a best time
    if (g.visit.length > 2) g.visit = [];
    g.visit.push(hit ? v : 'M'); g.darts++; countDarts(1); logDart('clock', 'S' + n, hit ? 'H' : 'M');
    if (hit && was > 20) return this.home(g, r);
    if (hit) g.d = Math.min(21, was + (g.mode === 'skip' ? { S: 1, D: 2, T: 3 }[v[0]] : 1));
    if (g.visit.length > 2) g.tn = (g.tn || 0) + 1;
    sound(hit ? 'hit' : 'miss'); const next = clockName(g.d), gone = g.d - was - 1;
    if (hit) announce(g.d > 20 ? 'Bull' : `Next, ${next}`);
    g.msg = !hit ? pick(CHEER.miss) : g.d > 20 ? 'Just the bull left. Bring it home.' : gone > 0 ? `Skipped ${gone > 1 ? `${was + 1} and ${was + 2}` : was + 1}. On to ${next}.` : g.d === 11 ? 'Halfway round. On to 11.' : `On to ${next}.`;
  },
  home(g, r) {
    const b = r[g.mode] ||= { n: 0, ms: 0 }; g.done = true; g.tn = (g.tn || 0) + 1; g.oldN = b.n; g.oldMs = b.ms;
    g.fewer = b.n > 0 && g.darts < b.n; g.faster = b.ms > 0 && g.ms < b.ms;
    b.n = b.n ? Math.min(b.n, g.darts) : g.darts; b.ms = b.ms ? Math.min(b.ms, g.ms) : g.ms; r.log.push([g.mode === 'skip' ? 1 : 0, g.darts, g.ms]);
    g.msg = !g.oldN ? 'All the way round. That’s your first mark.' : g.fewer ? `${plural(g.oldN - g.darts, 'dart')} fewer than your old best.` : g.faster ? 'Your quickest yet.' : g.darts === g.oldN ? 'Level with your fewest darts.' : `${plural(g.darts - g.oldN, 'dart')} off your best. Fancy another?`;
    sound('win'); if (g.fewer || g.faster || !g.oldN) party();
  },
  view(g, r) {
    const n = g.d > 20 ? 25 : g.d, b = r[g.mode] || {}, skip = g.mode === 'skip' && n < 25, on = k => k > 20 ? 'Bull' : k, bed = (k, ring) => k !== n ? 'M' : (ring[0] === 's' ? 'S' : ring[0].toUpperCase()) + k;
    return {
      score: `<div class="line"><div class="num" data-pop="${g.d}">${g.done ? 'Home' : n === 25 ? 'Bull' : n}</div>
        <div class="side">${CLOCKS[g.mode][0]}<b>${plural(g.darts, 'dart')}</b>${b.n ? `Best ${b.n} darts, ${clock(b.ms)}` : `${22 - g.d} to go`}<div class="slots">${[0, 1, 2].map(i => `<span class="slot ${g.visit[i] ? 'f' : ''}">${g.visit[i] ? g.visit[i] === 'M' ? 'Miss' : say(g.visit[i]) : ''}</span>`).join('')}</div></div></div>`,
      board: board({ seg: (k, ring) => ({ cls: g.done ? '' : k === n ? 'aim' : k < g.d ? '' : 'dim', ...(g.done ? {} : { act: 'dart:' + bed(k, ring), label: k === n ? `Hit ${say(bed(k, ring))}` : 'Missed' }) }), num: k => k === n ? 'aim' : k < g.d ? '' : 'dim' }),
      ctl: g.done ? key('new', 'Go again', '', 'hot') : `${g.darts || db.match?.mode === 'clock' ? '' : `<div class="row">${Object.entries(CLOCKS).map(([k, [t]]) => `<button class="key sm" data-act="mode:${k}" aria-pressed="${k === g.mode}">${t}</button>`).join('')}</div>`}
        <div class="row">${key('dart:M', 'Miss', '', 'dark', 0)}${skip ? [['S', 'Single', 1], ['D', 'Double', 2], ['T', 'Treble', 3]].map(([m, t, k]) => key(`dart:${m}${n}`, t, `on to ${on(Math.min(21, g.d + k))}`, 'lite', k)).join('') : key('dart:S' + n, n === 25 ? 'Hit the bull' : `Hit ${n}`, '', 'target', 1)}</div>`
    };
  },
  result(g) {
    const best = [g.fewer && 'Fewest darts yet', g.faster && 'Fastest time yet'].filter(Boolean).join('. ');
    return `${best ? `<div class="tag">${best}. ${wellDone()}</div>` : ''}<h2>Round the clock</h2><div class="huge">${g.darts}</div><p><b>darts in ${clock(g.ms)}.</b> ${g.msg}</p>
      ${g.oldN ? `<p>Before this, your best for ${CLOCKS[g.mode][0]} was ${g.oldN} darts, and your fastest time was ${clock(g.oldMs)}.</p>` : ''}<div class="row">${key('new', 'Go again')}${key('home', 'Home', '', 'alt')}</div>`;
  }
});
