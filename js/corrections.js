'use strict';
/* ----- corrections: when you put a camera score right, keep the pictures from that visit with what it said and what it really was.
   They stay on this phone (in IndexedDB, as they're too big for localStorage) until you save a test clip, which includes them all. ----- */
const FIXKEEP = 12, CLIPMAX = 17e6;                                         // visits kept, oldest go first; and how big a clip gets, so it still fits in an email
const fixes = { n: 0, queue: Promise.resolve() };
const fixStore = (mode, work) => new Promise((ok, no) => {
  const open = indexedDB.open('good-arrows', 1); open.onupgradeneeded = () => open.result.createObjectStore('visits', { keyPath: 'id' }); open.onerror = () => no(open.error);
  open.onsuccess = () => { const base = open.result, t = base.transaction('visits', mode), q = work(t.objectStore('visits')); t.oncomplete = () => { base.close(); ok(q?.result); }; t.onerror = t.onabort = () => { base.close(); no(t.error); }; };
});
const fixAll = () => fixStore('readonly', s => s.getAll());
/** One at a time, so two quick corrections to the same visit don't overwrite each other. Saving these must never get in the way of a game. */
const fixLater = work => fixes.queue = fixes.queue.then(work).then(fixCount).catch(() => {});
async function fixCount() { fixes.n = (await fixAll()).filter(v => !v.sent).reduce((t, v) => t + v.fixes.length, 0); if (db.view === 'settings' && !document.activeElement?.matches('input,textarea')) render(); }
/** shot: the picture taken when the dart landed. said and actual are segments, such as S20. Putting it back to what it said takes the correction away again. */
function fixNote(shot, said, actual, more = {}) {
  if (!shot || !window.indexedDB) return; const at = cam.shots.indexOf(shot); if (at < 0) return;
  let from = at, to = at + 1; while (from > 0 && cam.shots[from].what !== 'ready') from--; while (to < cam.shots.length && cam.shots[to].what !== 'ready') to++;
  const visit = cam.shots.slice(from, to).filter(s => s.what !== 'fix'), id = visit[0].at, made = today(), mem = JSON.parse(JSON.stringify(db.cam?.mem || {})), key = more.key ?? shot.at;
  fixLater(async () => {
    const old = (await fixAll()).find(v => v.id === id), list = (old?.fixes || []).filter(f => f.key !== key); if (said !== actual) list.push({ dart: shot.at, said, actual, ...more, key });
    if (!list.length) return old && fixStore('readwrite', s => { s.delete(id); });
    const shots = []; for (const s of visit) { const pic = await s.pic; shots.push({ ...s, pic: pic ? await new Response(pic).arrayBuffer() : null }); }
    await fixStore('readwrite', s => { s.put({ id, made, mem, shots: old && old.shots.length > shots.length ? old.shots : shots, fixes: list, sent: 0 }); });
    const extra = (await fixAll()).sort((a, b) => b.id - a.id).slice(FIXKEEP); if (extra.length) await fixStore('readwrite', s => { extra.forEach(v => s.delete(v.id)); });
  });
}
const fixForget = () => { if (window.indexedDB) fixLater(() => fixStore('readwrite', s => { s.clear(); })); };
if (window.indexedDB) fixLater(() => {});

const canClip = () => fixes.n > 0 || cam.shots.length > 1;
/** The file people send: every correction since the last one, plus the last few visits. */
async function camSave() {
  const text = b => new Promise(f => { const q = new FileReader(); q.onload = () => f(q.result); q.onerror = () => f(null); q.readAsDataURL(b); }), fresh = v => !v.sent || Date.now() - v.sent < 600000;   // a second go soon after still has everything
  let all = [], size = 0; try { await fixes.queue; all = (await fixAll()).filter(fresh).sort((a, b) => !!a.sent - !!b.sent || b.id - a.id); } catch (e) {}
  const corrections = [], kept = [], have = new Set(); for (const v of all) {
    const big = v.shots.reduce((t, s) => t + (s.pic?.byteLength || 0) * 1.34, 0); if (kept.length && size + big > CLIPMAX) continue; size += big; kept.push(v);
    const shots = []; for (const s of v.shots) { have.add(s.at); shots.push({ ...s, pic: s.pic ? await text(new Blob([s.pic], { type: 'image/jpeg' })) : null }); } corrections.push({ ...v, shots, sent: undefined }); }
  const shots = []; for (const s of cam.shots.slice().reverse()) { let pic = have.has(s.at) ? null : await s.pic; if (pic) { size += pic.size * 1.34; if (size > CLIPMAX) pic = null; } shots.unshift({ ...s, pic: pic ? await text(pic) : null }); }   // pictures already in a correction aren't repeated
  const file = new File([JSON.stringify({ app: 'good-arrows-test-clip', made: today(), device: navigator.userAgent, version: /v=(\w+)/.exec(document.querySelector('script[src*="corrections"]')?.src || '')?.[1] || '', mem: db.cam?.mem, corrections, shots })], 'good-arrows-test-clip.json', { type: 'application/json' });
  const u = URL.createObjectURL(file), l = document.createElement('a'); l.href = u; l.download = file.name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  const n = corrections.reduce((t, v) => t + v.fixes.length, 0), note = `Test clip saved to your downloads${n ? `, with ${plural(n, 'correction')} in it` : ''}.${all.some(v => !v.sent && !kept.includes(v)) ? ' There are more, so save another for the rest.' : ''}`;
  if (kept.length) fixLater(() => fixStore('readwrite', s => { kept.forEach(v => s.put({ ...v, sent: v.sent || Date.now() })); }));
  if (db.view === 'settings') { fixes.note = note; render(); } else if (cam.on) { closeSheet(); camSay(note); cam.touched = Date.now(); } else camSetup(note);
}
