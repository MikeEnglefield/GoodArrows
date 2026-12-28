'use strict';
/* ----- pass and play ----- */
const playable = () => MODES.filter(m => m.match);
const MATES = ['You', 'Player 2', 'Player 3', 'Player 4'];
function matchSetup() {
  const s = db.setup = { game: 'barney', n: 2, names: [], ...db.setup }, m = MODES.find(x => x.id === s.game);
  sheet(`<h2>Play with mates</h2><div class="grid2">${playable().map(x => `<button class="key alt sm" data-act="mgame:${x.id}" aria-pressed="${x.id === s.game}">${x.name}</button>`).join('')}</div>
    <p>${m.match.rule()}</p>
    <div class="row">${[2, 3, 4].map(n => `<button class="key alt sm" data-act="mnum:${n}" aria-pressed="${n === s.n}">${n} players</button>`).join('')}</div>
    ${Array.from({ length: s.n - 1 }, (_, i) => `<input id="mate${i + 1}" data-mate="${i + 1}" maxlength="12" autocomplete="off" aria-label="Name of player ${i + 2}" placeholder="Player ${i + 2}’s name" value="${esc(s.names[i + 1] || '')}">`).join('')}
    <p>You throw first. Your darts still count towards your bests and your board.</p>
    <div class="row">${key('close', 'Cancel', '', 'alt')}${key('mstart', 'Start match')}</div>`);
}
function startMatch() {
  const s = db.setup, m = MODES.find(x => x.id === s.game), first = JSON.stringify(m.start(m.rec(), m.id === 'lock' ? db.play.lock : m.id === 'check' ? { band: 0, start: 0 } : undefined));
  db.match = { mode: m.id, turn: 0, done: false, players: Array.from({ length: s.n }, (_, i) => ({ name: i ? (s.names[i] || '').trim() || MATES[i] : 'You', g: JSON.parse(first), rec: m.rec() })) };
  db.view = m.id; undoStack = []; popped = null; closeSheet(); clearFx(); awake(); scrollTo(0, 0);
}
function nextTurn(mt, m) {
  const fin = p => p.g.done || (m.match.turns && p.g.tn >= m.match.turns), all = mt.players;
  let i = mt.turn;
  for (let k = 0; k <= all.length * 2; k++) {
    if (++i >= all.length) { i = 0; if (all.every(fin) || (m.match.race && all.some(p => p.g.done))) { mt.done = true; break; } }
    if (!fin(all[i])) break;
  }
  mt.turn = i;
  if (mt.done) { clearFx(); sound('win'); party(); } else flash(i ? all[i].name : 'You', 'to throw');
}
function matchResult(mt) {
  const m = mode(), list = mt.players.map(p => ({ name: p.name, s: m.match.score(p.g), t: m.match.show(p.g) })).sort((a, b) => b.s - a.s);
  const top = list.filter(p => p.s === list[0].s), title = top.length > 1 ? 'It’s a draw' : top[0].name === 'You' ? 'You win' : `${esc(top[0].name)} wins`;
  return `<h2>${title}</h2><ol>${list.map(p => `<li><span>${esc(p.name)}</span><b>${p.t}${m.match.race && p.s === -9999 ? ' left' : ''}</b></li>`).join('')}</ol>
    <div class="row">${key('mstart', 'Rematch')}${key('match', 'Change', '', 'alt')}${key('home', 'Home', '', 'alt')}</div>`;
}
