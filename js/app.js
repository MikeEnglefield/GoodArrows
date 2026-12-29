'use strict';
/* =====================================================================
   INPUT
   ===================================================================== */
let wipeArmed = false;
function newGame(again) { const m = mode(); db.play[m.id] = m.start(rec(m), db.play[m.id], again); undoStack = []; popped = null; clearFx(); closeSheet(); }
const SYSTEM = {
  crewset(id) { crewSetup(id); }, crewtog(id) { const c = db.crew; c.ids = c.ids.includes(id) ? c.ids.filter(q => q !== id) : [...c.ids, id]; const m = MODES.find(q => q.id === c.game); if (c.ids.length + 1 > m.crew) { c.ids.pop(); return crewSetup(c.game, `${m.name} is for up to ${m.crew} players.`); } crewSetup(c.game); },
  crewadd() { const c = db.crew, n = $('#crewname').value.replace(/\s+/g, ' ').trim(); if (!n) return crewSetup(c.game, 'Type a name first.'); let p = people().find(q => q.id !== 'me' && q.name.toLowerCase() === n.toLowerCase()); if (!p) people().push(p = { id: 'p' + Date.now().toString(36), name: n }); if (!c.ids.includes(p.id)) c.ids.push(p.id); c.bots = 0; crewSetup(c.game); },
  crewbots(n) { db.crew.bots = +n; const was = +n, g = db.crew.game; crewSetup(g); if (db.crew.bots < was) crewSetup(g, `${MODES.find(q => q.id === g).name} is for up to ${MODES.find(q => q.id === g).crew} players.`); }, crewlvl(n) { db.crew.bot = n === 'auto' ? n : +n; crewSetup(db.crew.game); }, crewgo() { crewStart(); },
  open(id) { if (id === 'x01' && !db.play.x01) return xSetup(); if (MODES.find(q => q.id === id)?.crew && !db.play[id]) return crewSetup(id); if (mode() && mode().id !== id) SYSTEM.home(); db.view = id; undoStack = []; popped = null; awake(); scrollTo(0, 0); showResult(); },
  camsetup() { camSetup(); }, camstart() { camStart(); }, camoff() { camStop(); closeSheet(); },
  camsave() {
    const v = eyeVideo(); camSnap(); const M = DartEye.homography(cam.pts); if (!M || !v.videoWidth) return camSetup('Those dots don’t make a board shape. Try again.');
    const spot = DartEye.cameraSpot(M, v.videoWidth, v.videoHeight), mem = db.cam?.mem;
    if (mem?.nudge && (!mem.spot || Math.hypot(mem.spot[0] - spot.x, mem.spot[1] - spot.y) > 150)) mem.nudge = [0, 0]; // what it learned only holds for the same spot
    cam.on = true; cam.n = 0; cam.seen = []; cam.asks = []; cam.win = cam.lost = null; cam.due = cam.out = false; cam.wait = cam.tidy = false; cam.hunt = 0; cam.status = 'Step back. I’ll say when I’m ready.'; camWatch(); db.cam.mem.spot = [spot.x, spot.y]; closeSheet();
  },
  camnext() { camCleared(); },
  camfind() { cam.hunt = 1; cam.found = 0; cam.rest = null; cam.note = 0; cam.stage = 'still'; camHunt(); },
  camturn() { // the colours repeat every two numbers, so turn by two
    cam.hunt = 0; const M = DartEye.homography(cam.pts), c = Math.cos(Math.PI / 5), s = Math.sin(Math.PI / 5); if (!M) return;
    cam.pts = DartEye.ANCHORS.map(([x, y]) => DartEye.project(M, x * c - y * s, x * s + y * c)); camSnap();
  },
  camfix() { // every dart in this visit, to change any of them
    const c = now(); if (!c) return; cam.asks = cam.seen.slice(); cam.until = Date.now() + 60000;
    cam.asks.forEach(d => { if (c.m.id !== 'bob' && d.opts.length < 2) d.opts = [...new Set([d.seg, ...DartEye.nearby(d.x, d.y, 9)])].slice(0, 4); });
  },
  askkeep() { cam.asks = []; },
  ask(k, to) { const d = camAsks()[+k]; if (!d) return; if (to === 'same' || to === d.seg) { cam.asks = cam.asks.filter(q => q !== d); return; } closeSheet(); camChange(d, to); },
  asknone(k) { const d = camAsks()[+k]; if (d) boardSheet(`Dart ${d.n + 1}`, 'Tap where it landed.', `ask:${k}`, key(`ask:${k}:M`, 'It missed') + key('close', 'Back', '', 'alt sm')); },
  winpick(seg) { const w = cam.win; if (!w) return; cam.win = null; closeSheet(); if (seg !== w.seg) { fixNote(w.shot, w.seg, seg, { x: w.x, y: w.y, game: db.view }); camLearn(w, seg); } camDart(seg, w.x, w.y, [], { shot: w.shot, said: w.seg }); },
  winnone() { boardSheet('Where did it land?', 'Tap the board.', 'winpick', key('winpick:M', 'It missed')); },
  lostat(seg) { const L = cam.lost; if (L) fixNote(cam.shots.filter(s => s.what !== 'fix').at(-1), 'unseen', seg, { game: db.view, key: `lost${L.until - L.n}` }); camFound(seg); },
  camclip() { camSave(); },
  early() { sheet(`<h2>Early access</h2><p>You’re one of the first to play Good Arrows. It’s free while it’s being finished, and some things will change.</p><p>If something goes wrong or gets on your nerves, please say. It opens an email with your type of phone filled in, and you can read it before you send it.</p>${feedbackLink()}${key('close', 'Not now', '', 'alt sm')}`); },
  soon(id) { if (!SOON[id]) return; db.view = id; scrollTo(0, 0); },
  goal() { goalSheet(); }, goalset(k, n) { if (k === 'off') delete db.goal; else db.goal = { k, n: +n, won: db.goal?.won || [] }; goalSheet(); }, backup() { backupFile(); }, later() { db.later = isoIn(7); },
  look(k) { db.look = k; }, suit() { db.suit = db.suit === false; },
  sess() { if (!session()) newSession(); const x = db.sess; if (x.show) sessionSheet(x); else SYSTEM.open(x.steps[x.i]); },
  sessshow() { sessionSheet(db.sess); },
  sessgo() {
    const x = db.sess, id = x.steps[x.i], m = MODES.find(y => y.id === id); x.show = '';
    if (db.match?.mode === id) delete db.match;
    db.play[id] = m.start(rec(m), id === 'lock' ? { n: x.num } : id === 'check' ? { band: 0, start: 0 } : undefined);
    closeSheet(); clearFx(); db.view = id; undoStack = []; popped = null; awake(); scrollTo(0, 0);
  },
  span(k) { db.span = k; }, xscores() { scoreSheet(); }, xfix(k) { fixSheet(+k); }, xfixed(k) { const t = $('#fixto').value.trim(); if (t && fixVisit(+k, Number(t))) scoreSheet('Changed.'); else if (!t) fixSheet(+k, 'Type the right score first.'); },
  xlevel(n) { const g = db.play.x01; if (g) { g.auto = n === 'auto'; g.bot = levelOf(n); } if (db.xs) db.xs.bot = n === 'auto' ? n : +n; SYSTEM.menu(); },
  leave() { // the back arrow: straight out of practice, but ask first in the middle of a match
    const { m, g, mt } = now() || {}; if (!m || !(mt ? !mt.done : (m.id === 'x01' || (m.crew && g.ids.length > 1)) && !g.done && (g.vis?.length || 0) + g.tn > 0)) return SYSTEM.home();
    sheet(`<h2>Leaving the match?</h2><p>Keep it and it’ll be here when you come back. End it and it won’t count as a win or a loss, though your darts still count.</p>${key('home', 'Keep it for later')}${key('endgame', 'End match', '', 'alt')}${key('close', 'Carry on playing', '', 'alt')}`);
  },
  endgame() { // stop now, whatever the game
    const m = mode(); if (!m) return; const mt = db.match?.mode === m.id; if (mt) delete db.match; else if (m.id !== 'ladder') delete db.play[m.id];
    if (!mt && session()?.steps[session().i] === m.id) delete db.sess; SYSTEM.home();
  },
  cup() { if (db.view === 'x01' && db.play.x01?.done) SYSTEM.home(); cupSheet(); }, cupnew(n) { cupNew(+n); cupSheet(); }, cupclear() { if (db.play.x01?.cup) { if (db.view === 'x01') SYSTEM.home(); delete db.play.x01; } delete db.cup; cupSheet(); },
  cupplay() { const c = db.cup; if (!c || c.state !== 'on') return; const f = cupFoe(c); xBegin({ start: c.start, inn: 'S', out: 'D', legs: CUPLEGS[c.round], sets: 1, ids: ['me', 'bot'], bot: c.avg[f], kind: 'cup', botName: c.who[f], cup: c.round + 1, first: Math.random() < .5 ? 0 : 1 }); },
  xsetup() { xSetup(); }, xstart() { xStart(); }, xfirst(i) { xStart(i); }, xcoin(c) { coinSheet(c); }, xbull() { bullSheet(); },
  xset(k, v) { db.xs[k] = k === 'start' && v !== 'custom' ? +v : v; xSetup(); if (v === 'new') $('#xname')?.focus(); },
  entry() { const g = db.play.x01; if (g?.visit.length) { g.msg = 'Finish this visit first, or undo it.'; return; } db.entry = db.entry === 'dart' ? 'total' : 'dart'; db.typed = ''; },
  xkey(n) { const t = ((db.typed || '') + n).replace(/^0+(?=\d)/, ''); if (+t <= 180) db.typed = t; else sound('miss'); }, xdel() { db.typed = (db.typed || '').slice(0, -1); },
  xgo(n) { xTotal(+n); }, xenter() { if (db.typed) xTotal(+db.typed); else db.play.x01.msg = 'Type what you scored, then Enter. Nothing? Type 0.'; }, xbust() { run('visit:0:3:bust'); },
  xdone(t, n) { closeSheet(); run(`visit:${t}:${n}`); },
  stats() { SYSTEM.home(); db.view = 'stats'; goneArmed = ''; }, stwho(id) { db.stats = { ...db.stats, id, s: 0 }; goneArmed = ''; }, ststart(n) { db.stats.s = n; },
  stgone(id) { if (goneArmed !== id) { goneArmed = id; return; } db.people = people().filter(p => p.id !== id); goneArmed = ''; db.stats.id = 'me'; if (db.play.x01?.ids.includes(id)) delete db.play.x01; },
  map() { SYSTEM.home(); db.view = 'map'; db.map = { ...db.map, sel: 0 }; },
  mapkind(k) { db.map = { ...db.map, kind: k, sel: 0 }; }, mapdays(d) { db.map = { ...db.map, days: +d, sel: 0 }; }, mapaim(a) { db.map = { ...db.map, aim: a }; }, mapsel(n) { db.map = { ...db.map, sel: +n }; },
  mapinfo() { sheet(`<h2>Your board</h2><p>The brighter a number glows, the stronger you are on it compared with your others. The figures are how often you hit what you were aiming for.</p>
    <p><b>Numbers</b> counts a dart as a hit if it lands anywhere in that number. <b>Doubles</b> counts only the double itself.</p><p>In Checkout, Ladder and Match play, each dart is judged against the one the app suggested. A number needs ${ENOUGH} darts before it’s coloured in.</p><p><b>Grouping</b> uses the exact spots the camera measures. The ring holds half of your darts, and the heading says how far its middle is from what you were aiming at.</p>${key('close', 'Got it')}`); },
  practise(n) { const m = MODES.find(x => x.id === 'lock'); if (db.match?.mode === 'lock') delete db.match; db.play.lock = m.start(rec(m), { n: +n }); SYSTEM.open('lock'); },
  match() { matchSetup(); }, mgame(id) { db.setup.game = id; matchSetup(); }, mnum(n) { db.setup.n = +n; matchSetup(); },
  mstart() { startMatch(); }, mend() { delete db.match; undoStack = []; popped = null; closeSheet(); clearFx(); },
  home() { if (db.match?.done) delete db.match; if (db.sess?.done) db.sess.show = ''; const m = mode(); if (m?.pause && db.play[m.id]) m.pause(db.play[m.id]); if (m && db.play[m.id]?.done) { if (m.id === 'x01' || m.crew) delete db.play[m.id]; else db.play[m.id] = m.start(rec(m), db.play[m.id]); } db.view = 'home'; undoStack = []; closeSheet(); if (cam.stream) camStop(); clearFx(); awake(); scrollTo(0, 0); },
  undo() { const u = undoStack.pop(), s = u && u.s; if (s) { log[u.k] = (log[u.k] || '').slice(0, u.len); dirty = u.k; if (u.sp < spots.length) { spots.length = u.sp; spotsDirty = true; } const { sound: snd, keypad } = db; db = { ...JSON.parse(s), sound: snd, keypad }; } camUndo(); closeSheet(); clearFx(); },
  new() { newGame(false); }, again() { newGame(true); }, close() { closeSheet(); },
  keypad() { db.keypad = !db.keypad; }, mult(m) { db.mult = m; },
  menu() {
    const { m, g, mt } = now();
    if (mt) return sheet(`<h2>${m.name}</h2><p>${m.match.rule()}</p><p>${m.how}</p><div class="row">${key('mend', 'End match', '', 'alt')}${key('close', 'Back to game')}</div>`);
    sheet(`<h2>${m.name}</h2><p>${m.how}</p>${m.cam ? key('camsetup', 'Camera scoring (beta)', '', 'alt sm') : ''}${m.id === 'x01' && g.ids.includes('bot') && !g.kind ? `<p>How good is the computer? Change it any time.</p>${levelKeys('xlevel', g.auto ? 'auto' : g.bot)}` : ''}${m.options ? m.options(g) : ''}${recentBars(m)}
      <div class="row">${m.id === 'lock' || m.id === 'x01' ? '' : key('new', m.id === 'check' ? 'New score' : m.id === 'ladder' ? 'Back to 41' : 'Start again', '', 'alt')}${m.id === 'x01' ? '' : key('endgame', m.timer ? 'End now' : 'End game', '', 'alt')}</div>${m.id === 'x01' ? `<div class="row">${key('xsetup', 'New match', '', 'alt')}${key('endgame', 'End match', '', 'alt')}</div>` : ''}${m.crew ? key('crewset:' + m.id, 'Change players', '', 'alt sm') : ''}${key('close', 'Back to game')}`);
  },
  settings() { SYSTEM.home(); wipeArmed = false; fixes.note = ''; settings(); },
  // Clears the saved copy of the app, never the scores (those are in localStorage).
  async reload() {
    save(); settings('Getting the latest version…');
    let ok = false; try { ok = navigator.onLine && (await fetch('sw.js?live=' + Date.now(), { cache: 'no-store' })).ok && (await fetch(location.pathname, { cache: 'reload' })).ok; } catch (e) {} // ?live skips the saved copy
    let saved = !navigator.onLine; try { saved ||= !!(await navigator.serviceWorker.getRegistration()); } catch (e) {}
    if (!ok && saved) return settings('You’re offline, so there’s nothing newer to fetch. Try again when you’re connected.');
    try { for (const k of await caches.keys()) if (k.startsWith('good-arrows')) await caches.delete(k); } catch (e) {}
    try { for (const w of await navigator.serviceWorker.getRegistrations()) if (w.scope.startsWith(new URL('./', location.href).href)) await w.unregister(); } catch (e) {}
    location.reload();
  },
  sound() { db.sound = !db.sound; settings(); sound('hit'); },
  voice() { db.voice = db.voice === false; settings(); if (db.voice) speak('180. Game shot, and the match'); else hush(); },
  caller(v) { db.caller = v; db.voice = true; settings(); speak('180. You require 81'); },
  async copy() {
    const t = backupText(); db.saved = today();
    let ok = true; try { await navigator.clipboard.writeText(t); } catch (e) { ok = false; }
    settings(ok ? 'Backup copied. Paste it somewhere safe.' : 'Copying is blocked here. Select the text above and copy it.');
    if (!ok) { $('#backup').value = t; $('#backup').select(); }
  },
  restore() {
    const t = $('#backup').value.trim(), old = db, oldLog = log;
    if (!t) return settings('Paste your backup in the box first.');
    try { load(t); delete db.log; delete db.match; delete db.sess; delete db.spots; setLog(JSON.parse(t).log); setSpots(JSON.parse(t).spots); spotsDirty = true; backfill(); db.view = 'home'; MODES.forEach(m => m.best(rec(m))); undoStack = []; saveLog(); settings('Backup restored.'); }
    catch (e) { db = old; log = oldLog; settings('That text isn’t a Good Arrows backup. Copy the whole thing and try again.'); }
  },
  wipe() {
    if (!wipeArmed) { wipeArmed = true; settings('This deletes every score and best. Tap the button again to go ahead.'); return; }
    wipeArmed = false; db = { ...fresh(), sound: db.sound, voice: db.voice, caller: db.caller, look: db.look, name: db.name }; log = {}; dirty = false; spots = []; spotsDirty = true; saveLog(); fixForget(); undoStack = []; settings('All scores deleted.');
  }
};
function showResult() {
  const c = now(); if (!c) return;
  const { m, g, mt } = c, undo = '<button class="key alt sm" data-act="undo"' + (undoStack.length && !m.timer ? '' : ' hidden') + '>Undo last tap</button>';
  if (mt) { if (mt.done) sheet(matchResult(mt) + undo); return; }
  if (db.sess?.show && db.sess.show !== 'start' && db.sess.day === today()) { sessionSheet(db.sess); return; }
  if (g.done && m.result) sheet(m.result(g) + undo);
}

function run(act) {
  const [a, ...args] = act.split(':');
  if (SYSTEM[a]) SYSTEM[a](...args);
  else {
    const m = mode(); if (!m) return;
    if (!m.timer && a !== 'bot') { const k = today().slice(0, 7); undoStack.push({ act, s: JSON.stringify(db), k, len: (log[k] || '').length, sp: spots.length }); if (undoStack.length > 80) undoStack.shift(); }
    const { g, r, mt } = now();
    if (mt && (mt.done || a === 'pick')) { undoStack.pop(); return; }
    const turn = g.tn || 0, size = r.log.length;
    guest = !!(mt && mt.turn);
    m.act(g, r, a, ...args);
    guest = false;
    if (a === 'pass' || CAM_ACTS.includes(a)) goalCheck();
    if (CAM_ACTS.includes(a)) camCount(a, args[0], m, g, mt, (g.tn || 0) !== turn);
    if (mt) { if ((g.tn || 0) !== turn) nextTurn(mt, m); }
    else if (r.log.length > size && a !== 'pick') sessionCount(m.id, r);
    if (a === 'dart') db.mult = 'S';
    if (a === 'band') { undoStack = []; clearFx(); }
    for (const k in db.rec) if (db.rec[k].log?.length > 300) db.rec[k].log = db.rec[k].log.slice(-300);
    showResult();
  }
  save(); render();
  if (BOT.fast) for (let k = 0; k < 16 && botUp() && !camHold() && a !== 'bot'; k++) run('bot');
  if (!cam.auto || a === 'bot') callOut();
}
document.addEventListener('click', e => {
  if (e.target === $('#dlg')) { if (/lining|hold/.test(e.target.className)) return; const c = now(); if (!(c && (c.mt ? c.mt.done : c.g.done || db.sess?.show))) closeSheet(); return; }
  const b = e.target.closest('[data-act]'); if (b && !b.disabled) run(b.dataset.act);
});
document.addEventListener('input', e => { if (e.target.dataset.xs) { db.xs[e.target.dataset.xs] = e.target.value; save(); }
  if (e.target.id === 'name') { db.name = e.target.value; save(); }
  const i = e.target.dataset.mate; if (i) { db.setup.names[i] = e.target.value; save(); } });
document.addEventListener('keydown', e => {
  if (e.target.matches('textarea,input') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('path,circle')) { e.preventDefault(); run(e.target.dataset.act); return; }
  if ($('#dlg').open) return;
  if (e.key === 'Backspace' && db.typed && db.view === 'x01') { run('xdel'); return; }
  if (e.key === 'Backspace' || e.key.toLowerCase() === 'u') { if (undoStack.length) run('undo'); return; }
  const b = document.querySelector(`#app [data-key="${CSS.escape(e.key)}"]`); if (b && !(e.key === 'Enter' && e.target.matches('button'))) run(b.dataset.act);
});
/* Warm-up clock. It follows the real time, so it stays right if the screen sleeps. */
let warmSpot = '';
function tick() {
  const m = mode(), g = m?.timer && db.play[m.id];
  if (!g || !g.t0) { warmSpot = ''; return; }
  const w = warmAt(g), spot = w.i + '.' + w.m;
  if (w.total <= 0) { m.finish(g, rec(m)); closeSheet(); showResult(); save(); render(); return; }
  if (warmSpot && spot !== warmSpot) {
    const block = spot.split('.')[0] !== warmSpot.split('.')[0], a = w.drill.aim;
    if (block) sound('bell'); else if (a[w.m] !== a[w.m - 1]) sound('tick');
    save(); render();
  }
  warmSpot = spot;
  $('#clock').textContent = clock(w.left); $('#total').textContent = clock(w.total);
  $('.steps').children[w.i].firstChild.style.width = (BLOCK - w.left) / BLOCK * 100 + '%';
}
setInterval(tick, 250);
// A warm-up left running after the app was closed starts afresh instead of counting as finished.
{ const g = db.play.warm; if (g?.t0 && warmAt(g).total <= 0) delete db.play.warm; }
backfill();
if (!mode() && !['map', 'stats', 'settings', 'coach', 'online'].includes(db.view)) db.view = 'home';
try { render(); } catch (e) { db.play = {}; delete db.match; delete db.sess; delete db.map; db.view = 'home'; render(); }
showResult(); awake();
// Lets the installed app open without a connection. Skipped where service workers aren't allowed.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__test = { route, par, FINISHES, BOGEY, value, get db() { return db; }, get log() { return log; }, set log(x) { log = x; }, strengths, cam, fill: backfill, BOT, toClips, caller, speak, callerLoad, run, endVisit, myRoute, groupOf, pace, get spots() { return spots; }, setSpots };
