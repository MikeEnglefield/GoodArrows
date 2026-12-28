'use strict';
MODES.push({
  id: 'x01', name: 'Match play', tone: 'ink', wide: true,
  blurb: '501, 301 and more, against a mate, the computer or the clock',
  how: 'Score down from your starting number to exactly 0. With double out, the last dart has to be a double or the bull. With double in, nothing counts until you hit a double, so type only what you scored from that dart on, or 0 if you didn’t get in. Type your visit total, or switch to Darts and tap each one. The throw swaps every leg. Averages are for three darts. Checkout percentage is how often you finish when you start a visit on a score you could take out.',
  cam: (g, s) => 'dart:' + s,
  rec: () => ({ log: [] }),
  start(r, p) { // a rematch swaps who throws first
    const c = p || { start: 501, inn: 'S', out: 'D', legs: 1, sets: 1, ids: ['me'], bot: 0, first: 0 }, first = p && p.P ? (p.first + 1) % p.ids.length : c.first || 0;
    const g = { start: c.start, inn: c.inn || 'S', out: c.out, legs: c.legs, sets: c.sets, ids: [...c.ids], bot: c.auto ? pace() : c.bot, auto: !!c.auto, kind: c.kind || '', botName: c.botName || '', ghost: c.ghost || null, cup: c.cup || 0, first, starter: first, setStart: first, turn: first, P: c.ids.map(() => seat(c.start)), visit: [], next: false, tn: 0, done: false, msg: '' };
    toThrow(g); callNext = ''; g.msg = g.tn ? g.msg : `${nameOf(g.ids[first])} to throw first.`; return g;
  },
  best() { const x = statsOf('me'), k = Object.keys(x.by).sort((a, b) => x.by[b].n - x.by[a].n)[0], g = db.play.x01; return g && !g.done ? 'Match in progress' : k ? `Best ${recName(k)} average ${one(x.by[k].avg)}${x.hiCo ? `, highest checkout ${x.hiCo}` : ''}` : 'Set up your first match'; },
  recent: r => ({ title: '', vals: [] }),
  act(g, r, a, v, k, how) {
    if (g.done) return; if (a === 'bot') return botStep(g); if (g.ids[g.turn] === 'bot') return; const id = g.ids[g.turn]; guest = id !== 'me'; guestName = guest ? nameOf(id) : null; db.typed = '';
    if (a === 'visit') { countDarts(+k); if (+v || how === 'bust') g.P[g.turn].in = true; endVisit(g, +v, +k, how || (g.from - v === 0 ? 'win' : '')); }
    if (a === 'dart') {
      const shut = needIn(g), lit = +v.slice(1), aim = shut ? inDouble(g.left) : g.left <= 170 ? myRoute(g.left, 3 - g.visit.length, g.out, id === 'me')[0] : [19, 3, 7, 17].includes(lit) ? 'T19' : 'T20'; // early on, go by where it landed
      countDarts(1); logDart('x01', aim, v); g.visit.push(v); if (shut && v[0] === 'D') g.P[g.turn].in = true;
      const left = g.left - (v === 'M' || (shut && v[0] !== 'D') ? 0 : value(v)), any = g.out === 'S';
      if (left === 0 && (any || v[0] === 'D')) endVisit(g, g.from, g.visit.length, 'win');
      else if (left < 0 || (!any && left < 2)) endVisit(g, 0, 3, 'bust');
      else { g.left = left; if (g.visit.length === 3) endVisit(g, g.from - left, 3, ''); else { sound(v === 'M' ? 'miss' : 'hit'); g.msg = needIn(g) ? 'Not in yet. You need a double.' : shut ? `You’re in! ${g.from - left} so far.` : `${g.from - left} so far.`; } }
    }
    guest = false; guestName = null;
  },
  view(g) {
    const solo = g.ids.length === 1, d = g.done ? null : dartScreen(g), bot = !g.done && g.ids[g.turn] === 'bot', byDart = !bot && (cam.on || db.entry === 'dart' || g.visit.length > 0);
    const card = (id, i) => { const who = esc(nameOf(id)); const p = g.P[i], on = i === g.turn && !g.done; return `<div class="${on || solo ? 'on' : ''}"><div class="who"><span>${who}</span><span>${solo ? `Leg ${Math.min(g.legs, p.legs + 1)} of ${g.legs}` : `${g.sets > 1 ? `${p.sets} set${p.sets === 1 ? '' : 's'}, ` : ''}${plural(p.legs, 'leg')}`}</span></div>
      <div class="num" data-pop="${on ? g.left : p.left}">${on ? g.left : p.left}</div><p>Average ${one(avg(p.pts, p.darts))}${p.last ? `, last ${p.last}` : ''}${needIn(g, i) && !g.done ? '<br>Double to start' : ''}${id === 'bot' ? `<span class="lvl"><br>${g.kind === 'past' ? `Averaged ${g.bot} then` : `Plays at ${g.bot}`}</span>` : ''}</p></div>`; };
    const t = db.typed || '', total = `<div class="tot"><div class="typed"><output aria-label="Visit total" aria-live="polite">${t || '<span style="opacity:.45">Total</span>'}</output></div>
      <div class="quick">${[26, 41, 45, 60, 81, 85, 100, 140].map(n => `<button class="key" data-act="xgo:${n}">${n}</button>`).join('')}</div>
      <div class="digits">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="key lite" data-act="xkey:${n}" data-key="${n}">${n}</button>`).join('')}<button class="key" data-act="xdel" data-key="Delete" aria-label="Delete last digit">Del</button><button class="key lite" data-act="xkey:0" data-key="0">0</button><button class="key" data-act="xgo:180">180</button></div></div>`;
    return {
      score: `<div class="x01"><div class="xp">${g.ids.map(card).join('')}</div>${g.done ? '' : bot ? d.slots : byDart ? `${d.slots}${needIn(g) || canOut(g.left, g.out) ? d.route : ''}` : !needIn(g) && canOut(g.left, g.out) ? d.route : ''}</div>`,
      board: g.done ? board() : bot ? board({ extra: (g.shots?.at || []).map(([x, y]) => `<g transform="translate(${(x * 167 / 170).toFixed(1)} ${(y * 167 / 170).toFixed(1)})"><circle r="8" fill="#fff" stroke="#131211" stroke-width="3.4"/><circle r="2.6" fill="#131211"/></g>`).join('') || ' ' }) : byDart ? d.board : total,
      ctl: g.done ? (g.cup ? key('cup', 'Tournament', '', 'hot') : key('new', 'Rematch', '', 'hot')) : bot ? `<div class="row"><button class="key dark" disabled>${esc(nameOf('bot'))}’s throw</button></div>` : byDart ? `<div class="row">${key('dart:M', 'Miss', '', 'dark', 0)}${key('keypad', db.keypad ? 'Board' : 'Keypad')}${cam.on ? '' : key('entry', 'Totals')}</div>` : `<div class="row">${key('xbust', 'Bust', '', 'dark')}${key('xenter', 'Enter', '', 'hot', 'Enter')}${key('entry', 'Darts')}</div>`
    };
  },
  result(g) {
    const solo = g.ids.length === 1, who = nameOf(g.ids[g.win]), row = (t, f) => `<tr><td>${t}</td>${g.P.map((p, i) => `<td>${f(p, i)}</td>`).join('')}</tr>`;
    const tags = g.ids.flatMap(id => { guestName = id === 'me' ? null : nameOf(id); const w = wellDone(); guestName = null; return (g.best[id] || []).map(b => `<div class="tag">${b === 'average' ? `Best ${recName(recKey(g))} average` : `Quickest ${recName(recKey(g))} leg`}. ${w}</div>`); }).join('');
    return `${tags}<h2>${solo ? 'All done' : who === 'You' ? 'You win' : `${esc(who)} wins`}</h2>
      <table class="res"><thead><tr><th>${g.start}, ${g.inn === 'D' ? (g.out === 'S' ? 'double in' : 'double in and out') : g.out === 'S' ? 'any finish' : 'double out'}</th>${g.ids.map(id => `<th>${esc(nameOf(id))}</th>`).join('')}</tr></thead><tbody>
      ${solo ? row('Darts thrown', p => p.darts) : row(g.sets > 1 ? 'Sets' : 'Legs', p => g.sets > 1 ? p.sets : p.legs)}${row('Average', p => one(avg(p.pts, p.darts)))}${row('Highest checkout', p => p.hi || '0')}${row('Checkouts', p => `${p.coH}/${p.coV}`)}${row('Best leg, darts', p => p.leg || 'None')}${row('180s', p => p.n180)}${row('100 or more', p => p.n100 + p.n140 + p.n180)}</tbody></table>
      <div class="row">${g.cup ? key('cup', g.ids[g.win] === 'me' && db.cup?.state === 'on' ? 'Next round' : 'Tournament') : key('new', solo ? 'Go again' : 'Rematch') + key('xsetup', 'Change', '', 'alt')}${key('home', 'Home', '', 'alt')}</div>`;
  }
});
