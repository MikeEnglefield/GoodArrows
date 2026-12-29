'use strict';
const $ = s => document.querySelector(s);
const pick = a => a[Math.floor(Math.random() * a.length)];
const sum = a => a.reduce((x, y) => x + y, 0);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };

/* =====================================================================
   SAVING: everything lives in this browser under one key.
   ===================================================================== */
const KEY = 'good-arrows-v1';
const fresh = () => ({ v: 1, name: '', sound: true, voice: true, caller: 'george', keypad: false, darts: 0, days: [], view: 'home', rec: {}, play: {} });
let db = fresh(), undoStack = [], saveFailed = false;

/* Every dart you throw, kept apart from the scores: one text entry per month.
   "#23" starts a day; "cT20>S5" means Checkout, aimed at T20, landed in S5.
   After ">", H is a hit (exact bed not known) and M is a miss. */
const DKEY = 'good-arrows-darts-';
let log = {}, guest = false, dirty = false;
const LETTER = { lock: 'l', check: 'c', press: 'p', killer: 'k', ladder: 'a', clock: 'r', barney: 'b', bob: 'o', x01: 'x' };
function logDart(game, aim, got) {
  if (guest) return;
  const t = today(), k = t.slice(0, 7), d = '#' + +t.slice(8);
  const old = log[k] || '', at = old.lastIndexOf('#');
  log[k] = (at < 0 || old.slice(at).split(' ')[0] !== d ? old + d + ' ' : old) + `${LETTER[game]}${aim}>${got} `;
  dirty = k; lastAim = aim;
}
/* Where the camera saw each of your darts land, for the grouping map: [day, aim, x, y, dart of the visit], in mm from the bull. */
const SPOTS = 'good-arrows-spots-v1'; let spots = [], spotsDirty = false, lastAim = '';
function setSpots(x) { spots = (Array.isArray(x) ? x : []).filter(q => Array.isArray(q) && q.length === 5 && /^[SDT]\d{1,2}$/.test(q[1]) && [0, 2, 3, 4].every(i => Number.isFinite(q[i]))).slice(-4000); }
try { setSpots(JSON.parse(localStorage.getItem(SPOTS) || '[]')); } catch (e) {}
function spotAdd(d) { if (lastAim && !d.off && Math.hypot(d.x, d.y) < 260) { spots.push([+dayKey(), lastAim, +d.x.toFixed(1), +d.y.toFixed(1), d.n]); spotsDirty = true; } }
function setLog(x) { log = {}; for (const [k, v] of Object.entries(x || {})) if (/^\d{4}-\d\d$/.test(k) && typeof v === 'string' && /^[#\w> ]*$/.test(v)) log[k] = v; }
function saveLog() { // rewrites every month, used after a restore or a wipe
  try { Object.keys(localStorage).filter(k => k.startsWith(DKEY)).forEach(k => localStorage.removeItem(k)); for (const k in log) localStorage.setItem(DKEY + k, log[k]); } catch (e) { saveFailed = true; }
}
try { setLog(Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith(DKEY)).map(k => [k.slice(DKEY.length), localStorage.getItem(k)]))); } catch (e) {}

/** Hit rates for each number. Numbers: did it land in that number? Doubles: did the double go in? */
function strengths(days) {
  const from = new Date(); from.setDate(from.getDate() - days + 1); from.setHours(0, 0, 0, 0);
  const out = { num: {}, dbl: {}, total: 0 };
  for (const k in log) {
    let use = true;
    for (const t of log[k].split(' ')) {
      if (!t) continue;
      if (t[0] === '#') { use = !days || new Date(+k.slice(0, 4), +k.slice(5) - 1, +t.slice(1)) >= from; continue; }
      if (!use) continue;
      const [aim, got] = t.slice(1).split('>'), n = +aim.slice(1), d = aim[0] === 'D';
      if (!got || !(n >= 1 && n <= 25)) continue;
      const box = d ? out.dbl : out.num, e = box[n] ||= { t: 0, h: 0 };
      e.t++; out.total++;
      if (got === 'H' || (got !== 'M' && (d ? got === aim : +got.slice(1) === n))) e.h++;
    }
  }
  return out;
}
/** Praise by name: yours, or whoever is throwing in a match. */
let guestName = null;
const wellDone = () => { const n = guestName !== null ? guestName : guest ? db.match.players[db.match.turn].name : db.name; return n ? `Well done ${esc(n.trim())}!` : 'Well done!'; };
const ENOUGH = 9;
const ranked = box => Object.entries(box).filter(([, e]) => e.t >= ENOUGH).map(([n, e]) => ({ n: +n, ...e, p: e.h / e.t })).sort((a, b) => a.p - b.p || b.t - a.t);

// Only plain numbers, booleans and short simple strings survive loading, so a bad backup can't inject markup.
function clean(x, depth = 0) {
  if (depth > 7) return null;
  if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
  if (typeof x === 'boolean' || x === null) return x;
  if (typeof x === 'string') return x.replace(/[^\p{L}\p{N}_ .,'’!()-]/gu, '').slice(0, 240);
  if (Array.isArray(x)) return x.slice(-400).map(y => clean(y, depth + 1));
  if (typeof x === 'object') return Object.fromEntries(Object.entries(x).filter(([k]) => /^\w{1,20}$/.test(k) && k !== '__proto__').map(([k, y]) => [k, clean(y, depth + 1)]));
  return null;
}
function load(text) {
  const d = clean(JSON.parse(text));
  if (d) { delete d.log; delete d.spots; }
  if (!d || d.v !== 1 || typeof d.rec !== 'object' || !d.rec || !Array.isArray(d.days)) throw new Error('not a backup');
  db = { ...fresh(), ...d, play: d.play && typeof d.play === 'object' ? d.play : {} };
}
try { const t = localStorage.getItem(KEY); if (t) load(t); } catch (e) { db = fresh(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); if (dirty) localStorage.setItem(DKEY + dirty, log[dirty]); dirty = false; if (spotsDirty) localStorage.setItem(SPOTS, JSON.stringify(spots.slice(-4000))); spotsDirty = false; saveFailed = false; } catch (e) { saveFailed = true; } }
function countDarts(n) { if (guest) return; const d = dayKey(); (db.per ||= {})[d] = (db.per[d] || 0) + n; db.darts += n; const t = today(); if (db.days.at(-1) !== t) db.days.push(t); }
const dayKey = (d = new Date()) => String(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate());
/** Darts per day before this was kept: rebuilt from the dart log, which misses match totals that were typed in. */
function backfill() { if (db.per) return; db.per = {}; for (const k in log) { let d = ''; for (const t of log[k].split(' ')) if (t[0] === '#') d = k.replace('-', '') + t.slice(1).padStart(2, '0'); else if (t && d) db.per[d] = (db.per[d] || 0) + 1; } }
/** Today, this week (from Monday) or this month, for the home screen. */
function nowStats(span) {
  const t = new Date(), days = span === 'day' ? 1 : span === 'week' ? (t.getDay() + 6) % 7 + 1 : t.getDate(), list = [], at = i => new Date(t.getFullYear(), t.getMonth(), t.getDate() - i);
  const len = span === 'month' ? new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate() : 7, back = span === 'month' ? days - 1 : (t.getDay() + 6) % 7;
  for (let i = 0; i < len; i++) { const d = at(back - i); list.push({ n: db.per?.[dayKey(d)] || 0, today: i === back, later: i > back }); }
  const past = Array.from({ length: days }, (_, i) => db.per?.[dayKey(at(i))] || 0), darts = sum(past), s = strengths(days), rate = b => { const q = Object.values(b), n = sum(q.map(e => e.t)); return n >= ENOUGH ? Math.round(sum(q.map(e => e.h)) / n * 100) : null; };
  const from = dayKey(at(days - 1)), games = statsOf('me').hist.filter(h => h.d.replaceAll('-', '') >= from), usual = Array.from({ length: 30 }, (_, i) => db.per?.[dayKey(at(i + 1))] || 0).filter(Boolean);
  return { darts, days, list, played: past.filter(Boolean).length, each: Math.round(darts / days), usual: usual.length ? Math.round(sum(usual) / usual.length) : 0, num: rate(s.num), dbl: rate(s.dbl), avg: games.length ? sum(games.map(h => h.a)) / games.length : null };
}
function dayStreak() {
  const set = new Set(db.days), d = new Date(); let n = 0;
  const k = () => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  if (!set.has(k())) d.setDate(d.getDate() - 1);
  while (set.has(k())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
