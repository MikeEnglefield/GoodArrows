'use strict';
/* ----- Cricket and Killer: several people on one board, with the computer making up the numbers if you like ----- */
const CRICKET = [20, 19, 18, 17, 16, 15, 25];
const dartSlots = g => g.done ? '' : `<div class="slots left">${[0, 1, 2].map(i => `<span class="slot ${g.visit[i] ? 'f' : ''}">${g.visit[i] ? say(g.visit[i]) : ''}</span>`).join('')}</div>`;
const shotMarks = g => (g.shots?.at || []).map(([x, y]) => `<g transform="translate(${(x * 167 / 170).toFixed(1)} ${(y * 167 / 170).toFixed(1)})"><circle r="8" fill="#fff" stroke="#161514" stroke-width="3.4"/><circle r="2.6" fill="#161514"/></g>`).join('') || ' ';
const botKey = g => `<div class="row"><button class="key dark" disabled>${esc(nameOf(g.ids[g.turn]))}’s throw</button></div>`;
function crewBot(m, g, r) { // one dart at a time, then a moment to look
  const t = g.shots ||= { at: [], over: '' }; if (t.over) { g.shots = null; return crewNext(m, g, r, true); }
  const d = botDart(m.aim(g), wobble(g.bot)); t.at.push([Math.round(d.x), Math.round(d.y)]); sound(m.hit(g, d.seg) ? 'hit' : 'miss'); if (g.done || g.visit.length === 3) t.over = 'done';
}
function crewNext(m, g, r, force) {
  const who = nameOf(g.ids[g.turn]); if (!g.done && !force && g.visit.length < 3) return; g.tn++;
  if (g.done) { g.shots = null; m.over(g, r); announce(g.ids.length > 1 ? `Game shot, and the match${/^bot\d/.test(g.ids[g.win]) ? '' : `, ${who}`}` : 'Well done'); sound('win'); if (!isBot(g.ids[g.win])) party(); return; }
  const seen = g.visit.map(say).join(', '), last = g.msg; g.visit = []; do g.turn = (g.turn + 1) % g.ids.length; while (g.P[g.turn].l === 0);
  const next = nameOf(g.ids[g.turn]); if (g.ids.length > 1) { g.msg = m.id === 'killer' && !/Miss|Not one/.test(last) ? last : `${who}: ${seen}.`; if (!isBot(g.ids[g.turn])) announce(`${next} to throw`); }
}
function crewSetup(id, note = '') {
  const m = MODES.find(q => q.id === id), c = db.crew = { ids: [], bots: 1, bot: 45, name: '', ...db.crew, game: id }; c.ids = c.ids.filter(q => person(q)); const mates = people().filter(p => p.id !== 'me');
  while (c.ids.length + c.bots + 1 > m.crew) if (c.bots) c.bots--; else c.ids.pop(); const total = c.ids.length + c.bots + 1;
  sheet(`<h2>${m.name}</h2><h3>Who’s playing with you?</h3>${mates.length ? `<div class="picks">${mates.map(p => `<button class="key alt sm" data-act="crewtog:${p.id}" aria-pressed="${c.ids.includes(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
    <div class="row add"><input id="crewname" maxlength="12" autocomplete="off" aria-label="Add a player" placeholder="Add someone">${key('crewadd', 'Add', '', 'alt sm')}</div>
    <h3>Computer players</h3><div class="chips">${[0, 1, 2, 3].map(n => `<button class="key alt sm" data-act="crewbots:${n}" aria-pressed="${c.bots === n}">${n || 'None'}</button>`).join('')}</div>${c.bots ? `<h3>How good are they?</h3>${levelKeys('crewlvl', c.bot)}` : ''}
    <p role="status">${note ? `<b>${note}</b>` : total < (m.most || 1) ? 'You need at least one other player.' : total === 1 ? 'On your own, it counts how many darts you take.' : `${total} playing: ${[nameOf('me'), ...c.ids.map(nameOf), ...(c.bots ? [c.bots > 1 ? `${c.bots} computers` : 'the computer'] : [])].map(esc).join(', ')}.`}</p>
    <div class="row">${key('close', 'Cancel', '', 'alt')}${key('crewgo', 'Game on')}</div>`);
}
function crewStart() {
  const c = db.crew, m = MODES.find(q => q.id === c.game), ids = ['me', ...c.ids, ...(c.bots === 1 ? ['bot'] : Array.from({ length: c.bots }, (_, i) => 'bot' + (i + 1)))]; if (ids.length < (m.most || 1)) return crewSetup(c.game, 'You need at least one other player.');
  if (mode()) SYSTEM.home(); clearFx(); db.play[m.id] = m.start(rec(m), { ids, bot: levelOf(c.bot), auto: c.bot === 'auto' }); db.view = m.id; undoStack = []; popped = null; closeSheet(); awake(); scrollTo(0, 0); if (cam.on) camNext();
}
