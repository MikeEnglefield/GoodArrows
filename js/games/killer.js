'use strict';
MODES.push({
  id: 'killer', name: 'Killer', tone: 'red', crew: 8, against: true, most: 2,
  blurb: 'Guard your double, take everyone else’s. Up to eight players',
  how: 'Everyone gets a number and three lives. First hit your own double, which makes you a killer. From then on, hit someone else’s double to take one of their lives. Lose all three and you’re out. The last one standing wins. The lit doubles are the ones worth aiming at.',
  cam: (g, s) => 'dart:' + s,
  rec: () => ({ won: 0, lost: 0, log: [] }),
  start(r, p) {
    const c = p || { ids: ['me', 'bot'], bot: 45 }, first = p?.P ? (p.first + 1) % p.ids.length : 0, nums = [...Array(20).keys()].map(i => i + 1).sort(() => Math.random() - .5);
    return { ids: [...c.ids], bot: c.auto ? pace() : c.bot, auto: !!c.auto, first, turn: first, P: c.ids.map((_, i) => ({ n: nums[i], k: false, l: 3 })), visit: [], tn: 0, done: false, msg: `${nameOf(c.ids[first])} to throw first, at double ${nums[first]}.` };
  },
  best: r => db.play.killer && !db.play.killer.done ? 'Game in progress' : r.won + r.lost ? `Won ${r.won} of ${r.won + r.lost}` : 'No games yet',
  recent: () => ({ title: '', vals: [] }),
  options: g => g.tn || g.visit.length ? '' : key('shuffle', 'Deal new numbers', '', 'alt sm'),
  hit(g, v) {
    const p = g.P[g.turn], who = nameOf(g.ids[g.turn]), n = +v.slice(1); g.visit.push(v); g.msg = v === 'M' ? 'Missed.' : `${say(v)}. Not one of the doubles.`; if (v[0] !== 'D') return 0;
    const i = g.P.findIndex(q => q.n === n && q.l > 0); if (i < 0) return 0;
    if (i === g.turn) { if (p.k) { g.msg = 'Your own double. No harm done.'; return 0; } p.k = true; g.msg = `${who} ${who === 'You' ? 'are' : 'is'} a killer.`; return 1; }
    const them = nameOf(g.ids[i]); if (!p.k) { g.msg = `That’s ${them}’s, but it only counts once you’ve hit D${p.n}.`; return 0; }
    g.P[i].l--; g.msg = g.P[i].l ? `${them} ${them === 'You' ? 'lose' : 'loses'} a life. ${g.P[i].l} left.` : `${them} ${them === 'You' ? 'are' : 'is'} out.`; if (g.P.filter(q => q.l > 0).length === 1) { g.done = true; g.win = g.turn; } return 1;
  },
  aim(g) { const p = g.P[g.turn]; if (!p.k) return 'D' + p.n; return 'D' + g.P.filter((q, i) => i !== g.turn && q.l > 0).sort((a, b) => (b.k - a.k) || a.l - b.l)[0].n; }, // other killers first
  act(g, r, a, v) {
    if (a === 'shuffle') { if (!g.tn && !g.visit.length) Object.assign(g, this.start(r, { ids: g.ids, bot: g.bot, auto: g.auto })); closeSheet(); return; }
    if (g.done || (a !== 'bot' && isBot(g.ids[g.turn]))) return; if (a === 'bot') return crewBot(this, g, r); if (a !== 'dart' && a !== 'pass') return;
    guest = g.ids[g.turn] !== 'me'; const p = g.P[g.turn], list = a === 'pass' ? Array(3 - g.visit.length).fill('M') : [v]; countDarts(list.length);
    for (const q of list) { if (!p.k) logDart('killer', 'D' + p.n, q); sound(this.hit(g, q) ? 'hit' : 'miss'); }
    guest = false; crewNext(this, g, r);
  },
  over(g, r) { r[g.ids[g.win] === 'me' ? 'won' : 'lost']++; },
  view(g) {
    const bot = botUp(), p = g.P[g.turn], hot = g.done ? [] : p.k ? g.P.filter((q, i) => i !== g.turn && q.l > 0).map(q => q.n) : [p.n], own = Object.fromEntries(g.P.filter(q => q.l > 0).map(q => [q.n, 1])), seg = (n, ring) => ({ cls: ring === 'd' && hot.includes(n) ? 'aim' : ring === 'd' && own[n] ? '' : 'dim', act: g.done || bot ? '' : `dart:${ring[0].toUpperCase()}${n}`, label: say(ring[0].toUpperCase() + n) });
    return {
      score: `<div class="kill n${g.ids.length > 4 ? 4 : g.ids.length} num" data-pop="${g.turn}">${g.ids.map((id, i) => { const q = g.P[i]; return `<div class="${i === g.turn && !g.done ? 'on' : ''}${q.l ? '' : ' gone'}"><span>${esc(nameOf(id))}</span><b>D${q.n}</b><i aria-label="${q.l ? plural(q.l, 'life').replace('lifes', 'lives') : 'Out'}">${[0, 1, 2].map(k => `<u class="${k < q.l ? 'f' : ''}"></u>`).join('')}</i><em>${!q.l ? 'Out' : q.k ? 'Killer' : 'Not yet'}</em></div>`; }).join('')}</div>${dartSlots(g)}`,
      board: board({ seg, num: n => hot.includes(n) ? 'aim' : own[n] ? '' : 'dim', extra: bot ? shotMarks(g) : '' }),
      ctl: g.done ? key('new', 'Rematch', '', 'hot') : bot ? botKey(g) : `<div class="row">${key('dart:M', 'Miss', '', 'dark', 0)}${key('pass', 'Next', g.visit.length ? 'the rest missed' : 'all three missed', '', 'Enter')}</div>`
    };
  },
  result(g) {
    const who = nameOf(g.ids[g.win]); return `<h2>${who === 'You' ? 'You win' : `${esc(who)} wins`}</h2><p>Last one standing, with ${plural(g.P[g.win].l, 'life').replace('lifes', 'lives')} left.</p><div class="row">${key('new', 'Rematch')}${key('crewset:killer', 'Change', '', 'alt')}${key('home', 'Home', '', 'alt')}</div>`;
  }
});
