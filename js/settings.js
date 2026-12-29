'use strict';
function settings(note = '') { setNote = note; db.view = 'settings'; render(); }
/* ----- early access: feedback goes by email, so they see exactly what's sent ----- */
const BUILD = '29 December 2026', FEEDBACK = 'mikeenglefield17@gmail.com'; let phone = '';
try { navigator.userAgentData?.getHighEntropyValues(['model', 'platformVersion']).then(q => { phone = [q.model, navigator.userAgentData.platform, q.platformVersion].filter(Boolean).join(' '); }).catch(() => {}); } catch (e) {}
function deviceText() {
  const u = navigator.userAgent, ios = /(iPhone|iPad)[^)]*OS (\d+)[_.](\d+)/.exec(u), safari = /Version\/([\d.]+)/.exec(u); if (ios) return `${ios[1]}, iOS ${ios[2]}.${ios[3]}${safari ? `, Safari ${safari[1]}` : ''}`; if (phone) return phone;
  const a = /Android ([\d.]+)(?:; ([^;)]+))?/.exec(u); return a ? `${a[2] || 'Android phone'}, Android ${a[1]}` : /Macintosh/.test(u) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : /Windows/.test(u) ? 'Windows' : 'Other';
}
function feedbackLink(cls = '', text = 'Send feedback', about = '') {
  const body = about ? `What would you want from ${about}?\n\n\n` : `What happened, or what would you change?\n\n\n\nWhich game were you playing?\n\n\n---\nThis helps me track it down:\nDevice: ${deviceText()}\nScreen: ${screen.width} x ${screen.height}, ${innerWidth > innerHeight ? 'sideways' : 'upright'}\nCamera scoring: ${db.cam ? 'used' : 'not used'}\nVersion: ${BUILD}`;
  return `<a class="key ${cls}" href="mailto:${FEEDBACK}?subject=${encodeURIComponent(about ? `Good Arrows: ${about}` : 'Good Arrows feedback')}&body=${encodeURIComponent(body)}">${text}</a>`;
}

/* ----- on the way: a page each, so people know what's coming and can say what they'd want ----- */
const SOON = {
  coach: { name: 'AI Coach', short: 'Practice built around your darts', lead: 'A coach that looks at how you really throw, then tells you what to work on.',
    list: [['Finds what’s costing you', 'Which doubles let you down, which way your darts drift, and which of your three strays most.'], ['Plans your practice', 'A short session built around that, instead of the same routine every time.'], ['Tells you if it’s working', 'A plain-English round-up of what got better and what to do next.']],
    now: 'It’ll learn from the darts you’ve already logged, so everything you play now helps. Scoring with the camera helps most.' },
  online: { name: 'Online Matches', short: 'Your board against theirs', lead: 'Play a mate wherever they are. You throw at your board, they throw at theirs.',
    list: [['Share a code', 'Send it to a mate and you’re in the same match.'], ['Scores stay in step', 'You both see every visit as it goes in, and whose throw it is.'], ['Score it your way', 'Use the camera or tap it in, just like now.']],
    now: 'You’ll need to sign in to play online. Everything else will still work without an account.' }
};
function soonScreen(id) {
  const q = SOON[id]; return `<div class="page set soonpage"><header class="top">${icon('home', 'Back', 'back')}<h2>${q.name}</h2></header>
    <div class="soonbox t-ink${id === 'coach' ? ' soon coach' : ''}">${id === 'coach' ? coachArt() : ''}<h3>Coming soon...</h3><p>${q.lead}</p></div>
    <section><h3>What we’re building</h3><ul>${q.list.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul><p>${q.now}</p></section>
    <section>${feedbackLink('hot', 'Tell us what you’d want', q.name)}<p class="fine">Opens an email to ${FEEDBACK}.</p></section></div>${dock('')}`;
}

function settingsScreen() {
  const flip = (act, on, t, d) => `<button class="switch" data-act="${act}" aria-pressed="${on}"><span>${t}<small>${d}</small></span><i></i></button>`;
  return `<div class="page set"><header class="top"><h2>Settings</h2></header>
    <section><label>Your name<input id="name" maxlength="16" autocomplete="given-name" placeholder="So we can cheer you on" value="${esc(db.name)}"></label>
      ${flip('sound', db.sound, 'Sounds', 'Hits, misses and celebrations')}${flip('voice', db.voice !== false, 'Caller', 'Calls your score, and what you require on a checkout')}
      ${db.voice === false ? '' : `<div class="chips" aria-label="Caller’s voice">${VOICES.map(([v, t]) => `<button class="key" data-act="caller:${v}" aria-pressed="${(db.caller || 'george') === v}">${t}</button>`).join('')}</div><p class="fine">Tap a voice to hear it.</p>`}</section>
    <section><h3>How it looks</h3><div class="chips">${[['light', 'Light'], ['dark', 'Dark']].map(([k, t]) => `<button class="key" data-act="look:${k}" aria-pressed="${(db.look || 'light') === k}">${t}</button>`).join('')}</div>
      ${flip('suit', db.suit !== false, 'Checkouts that suit you', 'Suggests finishes that leave the doubles you hit most')}</section>
    <section><h3>Your scores</h3><p>They’re saved in this browser on this device only${saveFailed ? ', but this browser is blocking saving right now' : ''}. Save a backup now and then, or to move to another device.${db.saved ? ` Last one: ${shortDate(db.saved)}.` : ''}</p>
      <div class="row">${key('backup', 'Save backup', '', 'sm')}<label class="key sm file">Open backup<input type="file" id="bfile" accept=".json,application/json,text/plain"></label></div>
      <p class="fine">Or do it as text, to paste into a note or an email.</p>
      <textarea id="backup" aria-label="Backup text" placeholder="Paste a backup here to restore it" autocomplete="off" spellcheck="false"></textarea>
      <div class="row">${key('copy', 'Copy as text', '', 'sm')}${key('restore', 'Restore text', '', 'sm')}</div><p role="status"><b>${setNote}</b></p></section>
    <section><h3>Early access</h3><p>Good Arrows is still being finished, so tell me what’s wrong, what’s missing and what you like.</p>${feedbackLink('sm')}<p class="fine">Opens an email to ${FEEDBACK} with your type of phone filled in. Your scores aren’t included.</p>
      ${canClip() || fixes.note ? `<h3>Camera scoring</h3><p>${fixes.n ? `You’ve put ${plural(fixes.n, 'camera score')} right. Save a test clip and send it to me, and I can see what it got wrong and what you really hit.` : 'A test clip shows me what the camera saw.'}</p>${canClip() ? key('camclip', 'Save test clip', '', 'sm') : ''}<p class="fine">It has pictures of your board and nothing else about you. Attach it to an email to ${FEEDBACK}.</p><p role="status"><b>${fixes.note || ''}</b></p>` : ''}</section>
    <section><h3>The app</h3>${key('reload', 'Reload the app', '', 'sm')}<p class="fine">Fetches the latest version. Your scores and settings stay as they are.</p>${key('wipe', wipeArmed ? 'Tap again to delete everything' : 'Delete all scores', '', 'sm bad')}</section>
    <p class="credit">Created by Mike Englefield</p></div>${dock('settings')}`;
}
