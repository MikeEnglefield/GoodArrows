'use strict';
/* =====================================================================
   SCREENS
   ===================================================================== */
const mode = () => MODES.find(m => m.id === db.view);
const rec = m => db.rec[m.id] = { ...m.rec(), ...db.rec[m.id] };
const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>', undo: '<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2" transform="translate(0 -3)"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
  play: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r=".6"/>', board: '<circle cx="12" cy="12" r="9"/><path d="M12 12L9 3.6M12 12l3-8.4M12 12l8.4 3M12 12l-8.4 3"/>',
  chart: '<path d="M4 4v16h16"/><path d="M8 14l4-4 3 3 5-7"/>', tune: '<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/>',
  more: '<path d="M4 7h16M4 12h16M4 17h16"/>'
};
const icon = (act, label, d, dis) => `<button class="icon" data-act="${act}" aria-label="${label}"${dis ? ' disabled' : ''}><svg viewBox="0 0 24 24">${ICON[d]}</svg></button>`;
const dock = on => `<nav class="dock" aria-label="Main">${[['home', 'Play', 'play'], ['map', 'Your board', 'board'], ['stats', 'Progress', 'chart'], ['settings', 'Settings', 'tune']].map(([a, t, d]) => `<button data-act="${a}"${a === on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[d]}</svg>${t}</button>`).join('')}</nav>`;
let popped = null, lastView = '';

/* Whose game is on screen: yours, or a player's in a match. Player one is always you, so your darts and bests count. */
function now() {
  const m = mode(); if (!m) return null;
  const mt = db.match && db.match.mode === m.id ? db.match : null, p = mt && mt.players[mt.turn];
  return { m, mt, g: p ? p.g : db.play[m.id] ||= m.start(rec(m)), r: p && mt.turn ? p.rec : rec(m) };
}
