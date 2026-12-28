'use strict';
/* ----- progress ----- */
const shortDate = d => { const [y, m, q] = d.split('-').map(Number); return `${q} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] || ''}`; };
/** A small line chart. sets: [{name, colour, pts: [{x, y, tip}]}], x from 0 to 1. Touch or hover to read a point. */
function lineChart(sets, { unit = '', label }) {
  const W = 380, H = 190, L = 34, R = sets.length > 1 ? 96 : 50, T = 14, B = 24, all = sets.flatMap(q => q.pts); if (!all.length) return '';
  const top = Math.max(...all.map(p => p.y)), low = Math.min(...all.map(p => p.y)), pad = Math.max(2, (top - low) * .15), step = [1, 2, 5, 10, 20, 25, 50].find(q => (top - low + 2 * pad) / q <= 4) || 100;
  const y0 = Math.max(0, Math.floor((low - pad) / step) * step), y1 = Math.ceil((top + pad) / step) * step, X = x => L + x * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  let o = ''; for (let v = y0; v <= y1 + .01; v += step) o += `<path d="M${L} ${Y(v)}H${W - R}" stroke="var(--line)"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v}${unit}</text>`;
  const ends = sets.filter(q => q.pts.length).map(q => ({ q, y: Y(q.pts.at(-1).y) })).sort((a, b) => a.y - b.y); if (ends.length > 1 && ends[1].y - ends[0].y < 17) { const m = (ends[0].y + ends[1].y) / 2; ends[0].y = m - 8.5; ends[1].y = m + 8.5; }
  for (const { q, y } of ends) {
    const p = q.pts; if (p.length > 1) o += `<path d="${p.map((a, i) => `${i ? 'L' : 'M'}${X(a.x).toFixed(1)} ${Y(a.y).toFixed(1)}`).join('')}" fill="none" stroke="${q.colour}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    o += `<circle cx="${X(p.at(-1).x)}" cy="${Y(p.at(-1).y)}" r="5" fill="${q.colour}" stroke="var(--ground)" stroke-width="2"/><text class="end" x="${X(p.at(-1).x) + 10}" y="${y + 5}">${unit ? Math.round(p.at(-1).y) : one(p.at(-1).y)}${unit}${sets.length > 1 ? ` ${q.name}` : ''}</text>`;
  }
  const f = all.reduce((a, b) => a.x <= b.x ? a : b), z = all.reduce((a, b) => a.x >= b.x ? a : b); o += `<text x="${L}" y="${H - 5}">${f.when}</text>${f.when !== z.when ? `<text x="${W - R}" y="${H - 5}" text-anchor="end">${z.when}</text>` : ''}`;
  const dots = all.map(p => [+X(p.x).toFixed(1), +Y(p.y).toFixed(1), p.tip]);
  return `${sets.length > 1 ? `<div class="legend">${sets.map(q => `<span><i style="background:${q.colour}"></i>${q.name}</span>`).join('')}</div>` : ''}<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" data-dots="${esc(JSON.stringify(dots))}">${o}<circle class="spot" r="6" fill="none" stroke="var(--fg)" stroke-width="2.5" cx="-20" cy="-20"/></svg><p class="read" aria-live="polite">&nbsp;</p>`;
}
/** Hit rates week by week, from the dart log. */
function weekly() {
  const w = {};
  for (const k in log) { let day = null; for (const t of log[k].split(' ')) {
    if (!t) continue; if (t[0] === '#') { const d = new Date(+k.slice(0, 4), +k.slice(5) - 1, +t.slice(1)); d.setDate(d.getDate() - (d.getDay() + 6) % 7); day = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); continue; }
    const [aim, got] = t.slice(1).split('>'); if (!day || !got) continue; const dbl = aim[0] === 'D', q = (w[day] ||= { num: [0, 0], dbl: [0, 0] })[dbl ? 'dbl' : 'num']; q[1]++; if (got === 'H' || (got !== 'M' && (dbl ? got === aim : got.slice(1) === aim.slice(1)))) q[0]++;
  } }
  return Object.entries(w).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-16);
}
function statsScreen() {
  const v = db.stats = { id: 'me', s: 0, ...db.stats }; if (!person(v.id)) v.id = 'me';
  const x = statsOf(v.id), me = v.id === 'me', starts = Object.keys(x.by).sort((a, b) => x.by[b].n - x.by[a].n), s = starts.includes(String(v.s)) ? String(v.s) : starts[0], h = x.hist.filter(q => String(q.s) === s), all = x.hist;
  const chip = (act, on, t) => `<button class="key" data-act="${act}" aria-pressed="${on}">${t}</button>`, foe = id => id === 'bot' ? 'the computer' : id === 'past' ? 'your past self' : id === 'cup' ? 'a tournament player' : id ? nameOf(id) : '';
  const spread = (list, f) => list.map((q, i) => ({ x: list.length > 1 ? i / (list.length - 1) : .5, when: shortDate(q.d), ...f(q, i) }));
  const avgPts = spread(h.slice(-40), q => ({ y: q.a, tip: `${shortDate(q.d)}: ${one(q.a)}${q.o ? `, ${q.w > 0 ? 'beat' : 'lost to'} ${foe(q.o)}` : ''}` }));
  const coAll = all.map((q, i) => { const w = all.slice(Math.max(0, i - 9), i + 1), c = sum(w.map(z => z.c)); return { ...q, r: c ? sum(w.map(z => z.h)) / c * 100 : null, n: w.length }; }).filter(q => q.r !== null).slice(-40);
  const coPts = spread(coAll, q => ({ y: q.r, tip: `${shortDate(q.d)}: ${Math.round(q.r)}% over ${plural(q.n, 'match').replace('matchs', 'matches')}` }));
  const wk = me ? weekly() : [], line = (k, name, colour) => ({ name, colour, pts: wk.map(([d, q], i) => ({ d, q: q[k], x: wk.length > 1 ? i / (wk.length - 1) : .5 })).filter(p => p.q[1] >= ENOUGH).map(p => ({ x: p.x, y: p.q[0] / p.q[1] * 100, when: shortDate(p.d), tip: `Week of ${shortDate(p.d)}: ${name.toLowerCase()} ${Math.round(p.q[0] / p.q[1] * 100)}% of ${plural(p.q[1], 'dart')}` })) });
  const hits = [line('num', 'Numbers', 'var(--fg)'), line('dbl', 'Doubles', 'var(--redline)')].filter(q => q.pts.length), few = '<p>Play a couple more and the line starts here.</p>';
  return `<div class="page"><header class="top"><h2>Progress</h2></header>
    ${people().length > 1 ? `<div class="chips">${people().map(p => chip('stwho:' + p.id, p.id === v.id, esc(nameOf(p.id)))).join('')}</div>` : ''}
    ${!all.length && !hits.length ? `<div class="cols"><section><h3>Nothing here yet</h3><p>Finish a match, or log a few darts in any game, and your progress shows up here.</p>${me ? `<div style="margin-top:16px">${key('open:x01', 'Set up a match', '', 'hot')}</div>` : ''}</section></div>` : `
    ${all.length ? `<div class="facts"><div><b>${s ? one(x.by[s].avg) : '0'}</b>Best ${recName(s)} average</div><div><b>${x.hiCo || 0}</b>Highest checkout</div><div><b>${x.by[s].leg || 'None'}</b>Best ${recName(s)} leg, darts</div><div><b>${x.co[1] ? Math.round(x.co[0] / x.co[1] * 100) : 0}%</b>Checkouts taken</div><div><b>${x.n180}</b>${x.n180 === 1 ? '180' : '180s'}</div><div><b>${x.won}/${x.won + x.lost}</b>Matches won</div></div>` : ''}
    <div class="cols">
      ${all.length ? `<section><h3>Three-dart average</h3>${starts.length > 1 ? `<div class="chips" style="margin:6px 0 10px">${starts.map(k => chip('ststart:' + k, k === s, recName(k))).join('')}</div>` : `<p>From ${recName(s)}, match by match</p>`}${avgPts.length > 1 ? lineChart([{ name: 'Average', colour: 'var(--fg)', pts: avgPts }], { label: `Three-dart average over the last ${avgPts.length} matches from ${s}` }) : few}</section>
      <section><h3>Checkout percentage</h3><p>How often you finish when you could, over ten matches</p>${coPts.length > 1 ? lineChart([{ name: 'Checkouts', colour: 'var(--fg)', pts: coPts }], { unit: '%', label: 'Checkout percentage over time' }) : few}</section>` : ''}
      ${me ? `<section><h3>Hit rate</h3><p>How often you hit what you aimed at, week by week, in every game</p>${hits.some(q => q.pts.length > 1) ? lineChart(hits, { unit: '%', label: 'Weekly hit rate on numbers and doubles' }) : hits.length ? `<p><b>This week: ${hits.map(q => `${q.name.toLowerCase()} ${Math.round(q.pts[0].y)}%`).join(', ')}.</b> The line starts next week.</p>` : few}</section>` : ''}
      ${Object.keys(x.vs).length ? `<section><h3>Head to head</h3><table><thead><tr><th>Against</th><th>Won</th><th>Lost</th></tr></thead><tbody>${Object.entries(x.vs).map(([id, q]) => `<tr><td>${esc(id === 'bot' ? 'Computer' : id === 'cup' ? 'Tournament' : nameOf(id))}</td><td>${q[0]}</td><td>${q[1]}</td></tr>`).join('')}</tbody></table></section>` : ''}
      ${all.length ? `<section><h3>Last matches</h3><table><thead><tr><th>When</th><th>From</th><th>Average</th><th>Checkouts</th><th>Result</th></tr></thead><tbody>${all.slice(-8).reverse().map(q => `<tr><td>${shortDate(q.d)}</td><td>${recName(q.s)}</td><td>${one(q.a)}</td><td>${q.h}/${q.c}</td><td>${q.w > 0 ? 'Won' : q.w < 0 ? 'Lost' : 'Solo'}</td></tr>`).join('')}</tbody></table></section>` : ''}
    </div>`}
    ${me ? '' : `<div style="margin-top:30px">${key('stgone:' + v.id, goneArmed === v.id ? `Tap again to remove ${esc(nameOf(v.id))} for good` : `Remove ${esc(nameOf(v.id))}`, '', 'sm bad')}</div>`}</div>${dock('stats')}`;
}
let goneArmed = '';
function readChart(e) {
  const c = e.target.closest?.('.chart'); if (!c) return; const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 380, y = (e.clientY - b.top) / b.height * 190;
  const d = JSON.parse(c.dataset.dots).sort((p, q) => Math.hypot((p[0] - x) * 3, p[1] - y) - Math.hypot((q[0] - x) * 3, q[1] - y))[0], s = c.querySelector('.spot'); s.setAttribute('cx', d[0]); s.setAttribute('cy', d[1]); c.nextElementSibling.textContent = d[2];
}
document.addEventListener('pointermove', readChart); document.addEventListener('pointerdown', readChart);
