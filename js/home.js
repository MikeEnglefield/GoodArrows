'use strict';
/** The numbers card on the home screen. */
function nowCard() {
  const span = db.span || 'week', s = nowStats(span), top = Math.max(...s.list.map(d => d.n), 1), pc = v => v === null ? '–' : v + '%', big = n => n.toLocaleString('en-GB');
  const cells = [[big(s.darts), 'Darts thrown'], span === 'day' ? [s.usual ? big(s.usual) : '–', 'Your usual day'] : [big(s.each), 'Average a day'], [pc(s.num), 'Hit rate'], s.avg !== null ? [one(s.avg), 'Match average'] : [pc(s.dbl), 'Doubles hit']];
  return `<section class="now" aria-label="Your numbers"><div class="pill">${[['day', 'Today'], ['week', 'This week'], ['month', 'This month']].map(([k, t]) => `<button class="key" data-act="span:${k}" aria-pressed="${k === span}">${t}</button>`).join('')}</div>
    <dl>${cells.map(([v, t]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <div class="graph"><div class="days" role="img" aria-label="Darts thrown each day. ${plural(s.played, 'day')} played.">${s.list.map(d => `<i class="${d.today ? 'on' : d.n ? '' : 'none'}" style="height:${d.n ? Math.max(8, d.n / top * 100) : 0}%"></i>`).join('')}</div>
    ${span === 'month' ? `<div class="dayl"><span>1st</span><span>${plural(s.played, 'day')} played</span><span>${s.list.length}${s.list.length === 31 ? 'st' : 'th'}</span></div>` : `<div class="dayl each">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<span${s.list[i].today ? ' class="t"' : ''}>${d}</span>`).join('')}</div>`}</div>${goalBar()}</section>`;
}
function render() {
  document.documentElement.dataset.look = db.look === 'dark' ? 'dark' : 'light';
  const m = mode(), focus = document.activeElement?.dataset?.act;
  if (db.view === 'map') $('#app').innerHTML = mapScreen();
  else if (db.view === 'stats') $('#app').innerHTML = statsScreen();
  else if (db.view === 'settings') $('#app').innerHTML = settingsScreen();
  else if (SOON[db.view]) $('#app').innerHTML = soonScreen(db.view);
  else if (!m) {
    const s = dayStreak(), x = session(), did = db.sess?.done && db.sess.day === today(), hour = new Date().getHours(), name = esc((db.name || '').trim());
    const wide = innerWidth >= 900 && innerWidth > innerHeight, steps = x ? x.steps : ['lock', 'check', new Date().getDate() % 2 ? 'bob' : 'barney'], last = steps[2] === 'bob' ? 'Bob’s\u00a027' : 'Barney';
    const tile = x => `<button class="band t-${x.tone}${x.wide ? ' wide' : ''}" data-act="open:${x.id}">${emblem(x.id)}<span class="txt"><h2>${x.name}</h2><span class="blurb">${x.blurb}</span><span class="best">${db.match?.mode === x.id && !db.match.done ? 'Match in progress' : x.best(rec(x))}</span></span></button>`;
    const extra = (act, name, blurb, best, cls, art) => `<button class="band ${cls}" data-act="${act}">${art}<span class="txt"><h2>${name}</h2><span class="blurb">${blurb}</span><span class="best">${best}</span></span></button>`;
    const soon = `<button class="band wide soon coach t-ink" data-act="soon:coach">${coachArt()}<span class="txt"><h2>${SOON.coach.name.replace('AI', '<b>AI</b>')}</h2><span class="lead">${SOON.coach.short}</span><span class="chip">Coming soon...</span></span></button>`;
    const nudge = backupDue() ? `<section class="nudge"><p><b>Keep your scores safe.</b> They’re only on this device, and it’s been a while since you saved a copy.</p><div class="row">${key('backup', 'Save a copy', '', 'sm hot')}${key('later', 'Not now', '', 'sm')}</div></section>` : '';
    $('#app').innerHTML = `<div class="home"><section class="hero"><div class="art">${board({ extra: DARTS })}</div><h1 class="logo" aria-label="Good Arrows">${LOGO}</h1>
      <div class="foot"><button class="early" data-act="early">Early access</button><div class="hello"><h2>${did ? 'Session done' : `${hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'}${name ? `, ${name}` : ''}`}</h2></div><p>${did ? 'That’s today sorted. Fancy another?' : x ? `You’re on part ${Math.min(3, x.i + 1)} of 3 in today’s session.` : s > 1 ? `<b>${s} days running.</b> Keep it going with a 15-minute session.` : `Lock On, checkouts and ${last}, all in 15 minutes.`}</p>
      ${key('sess', x ? 'Carry on session' : did ? 'Go again' : 'Start today’s session', '', 'hot')}</div></section>
      ${wide ? '' : nudge + nowCard()}<nav class="bands" aria-label="Games">${wide ? nudge + nowCard() : ''}${soon}<div class="group"><h2>Matches</h2></div>${MODES.filter(m => m.wide || m.against).map(tile).join('')}${extra('cup', 'Tournament', 'Three rounds, and each player is better than the last', db.cup?.state === 'on' ? `${ROUNDS[db.cup.round]} next` : db.cups?.won ? `Won ${db.cups.won} of ${db.cups.played}` : 'Win three to lift it', 'wide plain', CUPART)}${extra('soon:online', SOON.online.name, SOON.online.lead, 'Coming soon...', 'wide plain', DUELART)}<div class="group"><h2>Practice</h2></div>${MODES.filter(m => !m.wide && !m.against).map(tile).join('')}${extra('match', 'Mates', 'Take turns at any practice game', 'Take turns at any of these', 'plain', MATEART)}</nav></div>${dock('home')}`;
  } else {
    const { g, r, mt } = now(), v = m.view(g, r), x = !mt && session(), step = x && x.steps[x.i] === m.id && !x.show;
    const mates = mt ? `<div class="mates">${mt.players.map((p, i) => `<div class="${i === mt.turn && !mt.done ? 'on' : ''}"><span>${esc(p.name)}</span><b>${m.match.show(p.g)}</b></div>`).join('')}</div>` : '';
    const strip = step ? `<div class="strip"><span>Today’s session</span><span>${STEP[m.id].n > 1 ? `${STEP[m.id].unit[0].toUpperCase() + STEP[m.id].unit.slice(1)} ${x.n + 1} of ${STEP[m.id].n}` : `Part ${x.i + 1} of ${x.steps.length}`}</span></div>` : '';
    const ctl = mt?.done ? `<div class="row">${key('mstart', 'Rematch', '', 'hot')}${key('home', 'Home')}</div>` : x?.show || (db.sess?.show && db.sess.done && !mt) ? key('sessshow', 'Carry on', '', 'hot') : v.ctl;
    const eyeOn = cam.on && m.cam, light = camLight();
    $('#app').innerHTML = `<div class="game${m.tone === 'ink' ? '' : ` t-${m.tone}`}"${light ? ` data-light="${light}"` : ''}>
      <header class="top">${icon('leave', 'Back', 'back')}<h2>${m.name}</h2>${m.cam ? `<button class="icon" data-act="camsetup" aria-label="Camera scoring, beta"><svg viewBox="0 0 24 24">${ICON.cam}</svg><span class="beta">beta</span></button>` : ''}${icon('menu', 'Menu and how to play', 'more')}</header>
      <section class="score">${mates}${strip}${eyeOn ? `<div class="strip cam"><div><b id="camword">${light ? LIGHTS[light][0] : ''}</b><span id="camstat">${esc(cam.status)}</span></div><button data-act="camfix"${cam.seen.length ? '' : ' disabled'}>Fix</button><button data-act="camnext"${cam.n ? '' : ' disabled'}>Next</button></div>` : ''}${v.score}<div class="sayline"><p class="say" role="status">${esc(g.msg)}</p>${m.id === 'x01' && g.vis?.length && !g.done ? '<button data-act="xscores">Scores</button>' : ''}${!m.timer && undoStack.length ? '<button data-act="undo">Undo</button>' : ''}</div></section>
      <section class="brd">${v.board}${eyeOn ? '<button class="inset" data-act="camsetup" aria-label="Camera picture. Tap to line up again"></button>' : ''}</section><section class="ctl">${ctl}</section>${eyeOn ? askPanel() : ''}</div>`;
    if (eyeOn) $('.inset').append(cam.view);
    const num = $('.num'), p = num.dataset.pop;
    if (popped !== null && p !== popped) num.classList.add('pop');
    popped = p;
  }
  if (db.view !== lastView) { $('#app').firstElementChild.classList.add('enter'); lastView = db.view; document.querySelector('meta[name=theme-color]').content = m?.tone === 'red' ? '#cf1f3c' : m?.tone === 'green' ? '#067a57' : db.look === 'dark' ? '#1f1d1b' : '#f1e5cb'; }
  if (m && camLight()) document.querySelector('meta[name=theme-color]').content = LIGHTS[camLight()][1];
  botWatch();
  if (focus) document.querySelector(`#app [data-act="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

function sheet(html) { const d = $('#dlg'); d.className = ''; d.innerHTML = `<div class="sheet">${html}</div>`; if (!d.open) { d.tabIndex = -1; d.showModal(); d.focus(); } d.scrollTop = 0; }
function closeSheet() { if ($('#dlg').open) $('#dlg').close(); }
function recentBars(m) {
  const x = m.recent(rec(m)), v = x.vals.slice(-12);
  if (v.length < 2) return '';
  const max = Math.max(...v, 1), top = x.low ? Math.min(...v) : Math.max(...v);
  return `<div><p>${x.title}</p><div><div class="bars">${v.map(n => `<div class="${n === top ? 'top1' : ''}" style="height:${n / max * 100}%"><i>${n}</i></div>`).join('')}</div></div></div>`;
}
let setNote = '';
