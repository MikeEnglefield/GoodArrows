'use strict';
/* ----- grouping: where your darts really land ----- */
const targetOf = aim => { const n = +aim.slice(1), a = DartEye.NUMS.indexOf(n) * Math.PI / 10, q = n === 25 ? 0 : aim[0] === 'D' ? 166 : 103; return { x: n === 25 ? 0 : Math.sin(a) * q, y: n === 25 ? 0 : -Math.cos(a) * q, a }; };
/** The middle of a group and how far it sits from the target. Any part of a number counts for singles, so only sideways drift matters there. */
function groupOf(list, aim) {
  const t = targetOf(aim), use = list.filter(q => Math.hypot(q[2] - t.x, q[3] - t.y) < 110), n = use.length; if (!n) return null;
  const x = sum(use.map(q => q[2])) / n, y = sum(use.map(q => q[3])) / n; let dx = x - t.x, dy = y - t.y;
  if (aim[0] === 'S' && aim !== 'S25') { const side = dx * Math.cos(t.a) + dy * Math.sin(t.a); dx = side * Math.cos(t.a); dy = side * Math.sin(t.a); }
  const far = use.map(q => Math.hypot(q[2] - x, q[3] - y)).sort((a, b) => a - b); return { n, x, y, dx, dy, off: Math.hypot(dx, dy), half: far[n >> 1], use };
}
const driftText = q => { const out = []; if (Math.abs(q.dx) >= 3) out.push(`${Math.round(Math.abs(q.dx))} mm ${q.dx < 0 ? 'left' : 'right'}`); if (Math.abs(q.dy) >= 3) out.push(`${Math.round(Math.abs(q.dy))} mm ${q.dy < 0 ? 'high' : 'low'}`); return out.join(' and '); };
function spotScreen(v, pills) {
  const from = new Date(); from.setDate(from.getDate() - 29); const list = spots.filter(q => !v.days || q[0] >= +dayKey(from)), by = {}; list.forEach(q => (by[q[1]] ||= []).push(q));
  const aims = Object.keys(by).sort((a, b) => by[b].length - by[a].length).slice(0, 5), aim = aims.includes(v.aim) ? v.aim : aims[0], q = aim && groupOf(by[aim], aim), ok = q && q.n >= ENOUGH; let head = 'No darts here yet', text = 'Play any game with camera scoring on. It notes exactly where each dart lands, and after nine at the same target you’ll see your grouping here.';
  if (q && !ok) { head = `${say(aim)}: ${plural(q.n, 'dart')}`; text = `${ENOUGH - q.n} more at this target and I can tell you which way you drift.`; }
  if (ok) {
    const d = driftText(q); head = d ? `${say(aim)}: ${d}` : `${say(aim)}: dead centre`; text = `Half of your ${q.n} darts land within ${Math.round(q.half)} mm of the middle of the group.`;
    const each = [0, 1, 2].map(k => groupOf(q.use.filter(z => z[4] === k), aim)), rest = each.filter(z => z && z.n >= 6), worst = rest.length > 1 && [...rest].sort((a, b) => b.off - a.off)[0];
    if (worst && worst.off - Math.max(...rest.filter(z => z !== worst).map(z => z.off)) >= 5) text += ` Your ${['first', 'second', 'third'][each.indexOf(worst)]} dart strays most, ${driftText(worst)}.`;
    else if (q.n >= 40) { const was = groupOf(q.use.slice(0, q.n >> 1), aim), is = groupOf(q.use.slice(q.n >> 1), aim), gain = Math.round(was.half - is.half); if (gain >= 2) text += ` It’s ${gain} mm tighter than it was.`; }
  }
  const k = 167 / 170, isAim = (n, ring) => q && +aim.slice(1) === n && (aim[0] === 'S' ? ring[0] === 's' || ring === 't' : ring === aim[0].toLowerCase()) && !(aim[0] === 'S' && ring === 'd'), marks = !q ? ' ' : `<g pointer-events="none">${q.use.slice(-250).map(z => `<circle cx="${(z[2] * k).toFixed(1)}" cy="${(z[3] * k).toFixed(1)}" r="3.6" fill="#fff" stroke="#161514" stroke-width="1"/>`).join('')}${ok ? `<circle cx="${(q.x * k).toFixed(1)}" cy="${(q.y * k).toFixed(1)}" r="${(q.half * k).toFixed(1)}" fill="none" stroke="#161514" stroke-width="6"/><circle cx="${(q.x * k).toFixed(1)}" cy="${(q.y * k).toFixed(1)}" r="${(q.half * k).toFixed(1)}" fill="none" stroke="#fff" stroke-width="3"/>` : ''}</g>`;
  return `<div class="game map"><header class="top"><h2>Your board</h2>${icon('mapinfo', 'How this works', 'more')}</header><section class="score">${pills}<h3>${head}</h3><p class="say" role="status">${text}</p></section>
    <section class="brd">${board({ extra: marks, seg: (n, ring) => ({ cls: isAim(n, ring) ? 'aim' : '' }), num: n => q && +aim.slice(1) === n ? 'aim' : '' })}</section>
    <section class="ctl">${aims.length ? `<div class="pill">${aims.map(a => `<button class="key" data-act="mapaim:${a}" aria-pressed="${a === aim}">${say(a)}</button>`).join('')}</div>` : key('open:barney', 'Play Barney', 'with the camera on', 'hot')}</section></div>${dock('map')}`;
}

/* ----- your board ----- */
function mapScreen() {
  const v = db.map = { kind: 'num', days: 0, sel: 0, ...db.map }, all = strengths(v.days), box = all[v.kind] || {}, rank = ranked(box);
  const lo = rank[0], hi = rank.at(-1), sel = v.sel || lo?.n || 0, e = box[sel], dbl = v.kind === 'dbl';
  const heat = p => hi && hi.p > lo.p ? Math.max(0, Math.min(1, (p - lo.p) / (hi.p - lo.p))) : .5; // dark to bright: the brighter, the stronger
  const mix = p => { const t = heat(p), a = [44, 41, 38], b = [16, 176, 128]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`; };
  const good = n => box[n] && box[n].t >= ENOUGH ? box[n].h / box[n].t : null, what = n => dbl ? (n === 25 ? 'The bull' : 'Double ' + n) : n === 25 ? 'The 25' : n + 's';
  const pill = (act, on, t) => `<button class="key" data-act="${act}" aria-pressed="${on}">${t}</button>`;
  const pills = `<div class="pills"><div class="pill">${pill('mapkind:num', v.kind === 'num', 'Numbers')}${pill('mapkind:dbl', dbl, 'Doubles')}${pill('mapkind:spot', v.kind === 'spot', 'Grouping')}</div><div class="pill">${pill('mapdays:0', !v.days, 'All')}${pill('mapdays:30', v.days === 30, '30 days')}</div></div>`;
  if (v.kind === 'spot') return spotScreen(v, pills);
  return `<div class="game map"><header class="top"><h2>Your board</h2>${icon('mapinfo', 'How this works', 'more')}</header>
    <section class="score">${pills}
    ${sel ? `<h3>${what(sel)}${e ? `, ${Math.round(e.h / e.t * 100)}%` : ''}</h3><p class="say" role="status">${e ? `${e.h} of ${plural(e.t, 'dart')} hit.` : 'No darts here yet.'} ${rank.length > 1 && sel === lo.n ? 'Your weakest. Give it some attention.' : rank.length > 1 && sel === hi.n ? 'Your strongest. Lovely.' : e && e.t < ENOUGH ? `${ENOUGH - e.t} more to colour it in.` : ''}</p>` :
      `<h3>Nothing to show yet</h3><p class="say">Throw ${ENOUGH} darts at a number and it lights up here. ${dbl ? 'Bob’s 27 covers every double.' : 'A round of Barney gets you nearly there.'}</p>`}</section>
    <section class="brd">${board({
      seg: (n, ring) => { const p = good(n), part = dbl ? ring === 'd' : true; return { fill: p === null || !part ? (part ? '#1c1a19' : '#171514') : mix(p), act: 'mapsel:' + n, focus: ring === (n === 25 ? 'd' : 's2'), label: what(n), cls: '' }; },
      num: n => n === sel ? 'aim' : '',
      inside: n => { const p = good(n); return p === null ? null : { text: Math.round(p * 100), fill: dbl && n !== 25 ? '#fff' : heat(p) > .8 ? '#0b0a0a' : '#fff' }; }
    })}</section>
    <section class="ctl">${!sel ? key(dbl ? 'open:bob' : 'open:barney', dbl ? 'Play Bob’s 27' : 'Play Barney', '', 'hot') : dbl ? key('open:bob', 'Practise doubles', 'with Bob’s 27', 'hot') : key('practise:' + sel, `Practise ${sel === 25 ? 'the bull' : sel + 's'}`, 'with Lock On', 'hot')}</section></div>${dock('map')}`;
}
