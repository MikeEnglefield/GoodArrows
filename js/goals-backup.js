'use strict';
/* ----- weekly goal ----- */
const GOALS = { darts: ['Darts thrown', [250, 500, 1000, 1500], 'darts'], doubles: ['Doubles hit', [20, 40, 75, 150], 'doubles'], days: ['Days played', [2, 3, 4, 5], 'days'] };
const weekKey = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - back * 7); return dayKey(d); };
function goalNow() {
  const q = db.goal; if (!q || !GOALS[q.k]) return null; const len = (new Date().getDay() + 6) % 7 + 1, from = +weekKey();
  const days = Object.entries(db.per || {}).filter(([d, n]) => +d >= from && n), have = q.k === 'darts' ? sum(days.map(d => d[1])) : q.k === 'days' ? days.length : sum(Object.values(strengths(len).dbl).map(e => e.h));
  const won = q.won || [], done = have >= q.n; let run = won.includes(weekKey()) ? 1 : 0; for (let i = 1; won.includes(weekKey(i)); i++) run++; return { ...q, have, done, run };
}
function goalCheck() { const q = goalNow(), w = weekKey(); if (!q?.done || q.won?.includes(w)) return; (db.goal.won ||= []).push(w); if (!guest) shout(q.n.toLocaleString('en-GB'), 'Weekly goal done'); }
function goalBar() {
  const q = goalNow(); if (!q) return `<button class="goal none" data-act="goal"><span><b>Set a weekly goal</b></span><span>Something to chase</span></button>`;
  return `<button class="goal" data-act="goal" aria-label="Weekly goal, ${q.have} of ${q.n} ${GOALS[q.k][2]}. Change it"><span><b>${q.done ? 'Goal done' : 'This week’s goal'}</b>${q.run > 1 ? `, ${q.run} weeks running` : ''}</span><span>${q.have.toLocaleString('en-GB')} of ${q.n.toLocaleString('en-GB')} ${GOALS[q.k][2]}</span><i><u style="width:${Math.min(100, q.have / q.n * 100)}%"></u></i></button>`;
}
function goalSheet() {
  const q = db.goal; sheet(`<h2>Weekly goal</h2><p>Runs Monday to Sunday. Hit it every week to build a streak.</p>${Object.entries(GOALS).map(([k, [t, list]]) => `<h3>${t}</h3><div class="row">${list.map(n => `<button class="key alt sm" data-act="goalset:${k}:${n}" aria-pressed="${q?.k === k && q.n === n}">${n.toLocaleString('en-GB')}</button>`).join('')}</div>`).join('')}<div class="row">${q ? key('goalset:off', 'No goal', '', 'alt') : ''}${key('close', 'Done')}</div>`);
}
/* ----- keeping a copy ----- */
const isoIn = n => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const backupText = () => JSON.stringify({ ...db, view: 'home', play: {}, match: undefined, sess: undefined, log, spots });
const backupDue = () => db.darts >= 300 && (db.saved || db.days[0] || today()) <= isoIn(-30) && !(db.later > today());
async function backupFile() {
  const name = `good-arrows-${today()}.json`, file = new File([backupText()], name, { type: 'application/json' }), done = () => { db.saved = today(); save(); if (db.view === 'settings') settings('Backup saved. Keep it somewhere safe.'); else render(); };
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file] }); return done(); } catch (e) { if (e.name === 'AbortError') return; }
  const u = URL.createObjectURL(file), l = document.createElement('a'); l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); done();
}
document.addEventListener('change', async e => { if (e.target.id !== 'bfile' || !e.target.files[0]) return; const t = await e.target.files[0].text(); $('#backup').value = t; run('restore'); });
