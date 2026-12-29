'use strict';
/* ----- camera scoring (beta): the detective work is in dart-eye.js, this part connects it to the games ----- */
const CAM_ACTS = ['hit', 'miss', 'dart', 'pts', 'bob', 'visit'];
const cam = { on: false, eye: null, stream: null, pts: null, n: 0, seen: [], wait: false, auto: false, asks: [], win: null, lost: null, due: false, out: false, until: 0, shots: [], status: '', view: document.createElement('canvas'), work: document.createElement('canvas') };
cam.view.width = cam.view.height = 240;
const eyeVideo = () => $('#eye');
const camMarks = () => cam.on ? cam.seen.filter(d => d.seg !== 'M' || Math.hypot(d.x, d.y) < 195).map(d => `<circle cx="${(d.x * 167 / 170).toFixed(1)}" cy="${(d.y * 167 / 170).toFixed(1)}" r="5.5" fill="#fff" stroke="#131211" stroke-width="2.6"/>`).join('') : '';
function camSay(t) { cam.status = t; const e = $('#camstat'); if (e) e.textContent = t; }
/* Traffic lights. The words are too small to read from the oche, so the whole screen changes colour:
   yellow while it's waiting (you're in the way, or the phone's still wobbling), green to throw, red when something's needed at the board. */
const LIGHTS = { wait: ['Wait', '#ffd21f'], go: ['Throw', '#067a57'], stop: ['Collect', '#cf1f3c'], help: ['Check phone', '#cf1f3c'] };
function camLight() {
  const e = cam.eye, c = now(); if (!cam.on || !e || !c?.m.cam || c.g.done) return '';
  if (cam.lostBoard) return 'help';
  if (cam.wait || cam.lost || cam.win || (!e.empty && e.left)) return 'stop';
  return e.empty && !cam.touched && !cam.turned && !cam.beat?.stuck && !cam.waking && e.sway < 5 ? 'go' : 'wait';
}
/** Called many times a second, so it only touches the page when the colour changes. */
function camPaint() {
  const el = $('.game'), k = camLight(); if (!el || (el.dataset.light || '') === k) return;
  if (k) el.dataset.light = k; else delete el.dataset.light;
  const w = $('#camword'); if (w) w.textContent = k ? LIGHTS[k][0] : ''; if (k) document.querySelector('meta[name=theme-color]').content = LIGHTS[k][1];
}
/* The caller's voice. audio/<name>.mp3 is hundreds of short recordings end to end, and audio/<name>.json says where each one is.
   A sentence is built from the longest recordings that fit. Anything not recorded is left to the phone's own voice. */
const VOICES = [['george', 'George'], ['emma', 'Emma'], ['phone', 'Phone’s voice']];
const caller = { name: '', data: null, at: null, busy: null, clips: {}, playing: [], end: 0, turn: 0 };
function callerLoad() {
  const name = db.caller || 'george'; if (name === 'phone' || db.voice === false) return Promise.resolve(false);
  if (caller.name === name && caller.data) return Promise.resolve(true); if (caller.busy === name) return caller.wait;
  caller.busy = name;
  return caller.wait = Promise.all([fetch(`audio/${name}.json`).then(q => q.ok ? q.json() : Promise.reject()), fetch(`audio/${name}.mp3`).then(q => q.ok ? q.arrayBuffer() : Promise.reject())])
    .then(([at, data]) => { Object.assign(caller, { name, at, data, clips: {}, busy: null }); return true; }).catch(() => { caller.busy = null; return false; });
}
/** Turn a sentence into recordings, or null if some of it isn't covered. */
function toClips(text, at = caller.at) {
  const w = text.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean), out = [];
  const names = new Set(['you', 'past', nameOf('bot').toLowerCase(), ...nameOf('bot').toLowerCase().split(' '), ...people().flatMap(p => nameOf(p.id).toLowerCase().replace(/[’']/g, '').split(/\s+/))]);
  const num = n => at[n] ? [String(n)] : at[Math.floor(n / 100) * 100] ? (n % 100 ? [`${Math.floor(n / 100) * 100}&`, String(n % 100)] : [String(n)]) : null;
  for (let i = 0; i < w.length;) {
    let hit = 0; for (let k = Math.min(6, w.length - i); k > 0 && !hit; k--) { const q = w.slice(i, i + k).join(' '); if (at[q] && !(k === 1 && /^\d+$/.test(q))) { out.push(q); hit = k; } }
    if (hit) { i += hit; continue; }
    if (/^\d+$/.test(w[i])) { const n = num(+w[i]); if (!n) return null; out.push(...n); }
    else if (names.has(w[i])) { if (at['name ' + w[i]]) out.push('name ' + w[i]); }  // names we haven't recorded are left out
    else return null;
    i++;
  }
  return out;
}
function hush() { caller.turn++; caller.playing.forEach(q => { try { q.stop(); } catch (e) {} }); caller.playing = []; caller.end = 0; try { speechSynthesis.cancel(); } catch (e) {} }
/** Say something. With after set, it waits its turn instead of cutting in. */
async function speak(t, after = false) {
  if (db.voice === false) return; if (!after) hush(); const turn = caller.turn;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); // iPhones only allow this from a tap
    if (!t.trim()) callerLoad(); else
    if (await callerLoad()) {
      const keys = toClips(t);
      if (keys) {
        const bits = await Promise.all(keys.map(k => caller.clips[k] ||= new Promise((ok, no) => ac.decodeAudioData(caller.data.slice(caller.at[k][0], caller.at[k][0] + caller.at[k][1]), ok, no))));
        if (turn !== caller.turn) return; let when = Math.max(ac.currentTime + .03, after ? caller.end + .3 : 0);
        for (const b of bits) { const q = ac.createBufferSource(); q.buffer = b; q.connect(ac.destination); q.start(when); caller.playing.push(q); when += b.duration + .05; }
        caller.end = when; return;
      }
    }
  } catch (e) {}
  if (turn !== caller.turn || !window.speechSynthesis) return;
  try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; u.rate = 1.05; const v = bestVoice(); if (v) u.voice = v; speechSynthesis.speak(u); } catch (e) {}
}
/** The most natural British voice this phone has. */
function bestVoice() {
  const all = speechSynthesis.getVoices().filter(v => /^en[-_]GB/i.test(v.lang)), rank = v => (/premium|natural|neural/i.test(v.name) ? 4 : 0) + (/enhanced|online/i.test(v.name) ? 3 : 0) + (/google|siri/i.test(v.name) ? 2 : 0) + (/daniel|arthur|serena/i.test(v.name) ? 1 : 0);
  return all.sort((a, b) => rank(b) - rank(a))[0];
}
/* The caller. Games set what to call with announce(); it is spoken once the tap is dealt with. */
let callNext = '';
const announce = t => { callNext = callNext ? `${callNext}. ${t}` : t; };
const callOut = () => { if (callNext && db.voice !== false) speak(callNext); callNext = ''; };
const aloud = s => s === 'M' ? 'miss' : s === 'D25' ? 'bull' : s === 'S25' ? '25' : { S: '', D: 'double ', T: 'treble ' }[s[0]] + s.slice(1);
const visitOver = (m, g, mt, turned) => cam.n >= 3 || g.done || (turned && !(m.id === 'lock' && !mt)) || (g.visit && (g.next || !g.visit.length));

function camDart(seg, x, y, others = [], sure = false) {
  const c = now(); if (!c || !c.m.cam || $('#dlg').open) return;
  if (cam.wait) return camSay('Pull your darts out for the next go.');
  if (botUp()) { cam.asks = []; for (let k = 0; k < 12 && botUp(); k++) run('bot'); if (c.g.done) return; }     // you've thrown already, so the computer hurries up
  const { m, g } = c, bob = m.id === 'bob', match = m.id === 'x01', a = m.cam(g, seg), changes = s => m.cam(g, s) !== a, tight = others.filter(changes), // only worth asking if it changes the score
    close = sure ? [] : [...new Set([...others, ...DartEye.nearby(x, y, 2.5)])].filter(changes);
  if (!cam.n) { cam.asks = []; cam.out = false; }
  const opts = close.length ? camOptions(m, g, seg, x, y, [...others, ...close]) : [seg];
  const shot = sure ? sure.shot : camShot('dart', { seg, x: +x.toFixed(1), y: +y.toFixed(1), others: others.join(' '), game: m.id });
  let line = say(seg), voice = aloud(seg); const maybe = `, or ${close.slice(0, 2).map(aloud).join(' or ')}?`;
  if (opts.length > 1 && g.visit && value(seg) === g.left && (seg[0] === 'D' || g.out === 'S') && (!match || !needIn(g) || seg[0] === 'D')) { // this would win it, so check first
    cam.win = { seg, x, y, opts, shot }; camWinSheet(); camSay(`${line}? It’s close`); return speak(voice + maybe);
  }
  const d = { seg, x, y, hit: a === true, opts, n: cam.n, all: cam.seen, snap: null, shot, said: sure?.said || seg }; cam.seen.push(d); callNext = '';
  if (close.length) { cam.asks.push(d); cam.until = Date.now() + 60000; }
  if (bob) {
    cam.n++; line += a ? ', hit' : ', no'; voice = a ? 'hit' : 'no';
    if (cam.n >= 3) camBob(); else { sound(a ? 'hit' : 'miss'); render(); }
  } else { lastAim = ''; camRun(a); d.snap = undoStack.at(-1); spotAdd(d); render(); }
  if (match && !tight.length) voice = '';     // a match caller only gives the total, unless a dart was too close to call
  if (tight.length) voice += bob ? ', I think' : maybe;
  if (callNext) voice += `${voice && '. '}${callNext}`; else if (g.visit && !g.done && !match && g.left) voice += `. ${g.left} left`;
  callNext = '';
  camSay(close.length ? `${line}? It’s close` : `Saw ${line}`); if (voice) speak(voice.replace('?.', '?'));
}
/** The beds a dart could be in, best guess first. In games where some of them score the same, one of each is enough. */
function camOptions(m, g, seg, x, y, first = [], reach = 4) {
  if (m.id === 'bob') return [seg, seg];
  const acts = new Set(), out = []; for (const s of [seg, ...first, ...DartEye.nearby(x, y, reach)]) { const a = m.cam(g, s); if (!acts.has(a)) { acts.add(a); out.push(s); } }
  return out.slice(0, 4);
}
/** Bob's 27 goes in as one visit. */
function camBob() { const all = cam.seen; lastAim = ''; camRun('bob:' + all.filter(d => d.hit).length); all.forEach(d => { d.snap = undoStack.at(-1); spotAdd(d); }); }
/** Questions still worth asking: ones whose dart can still be taken back. */
const camAsks = () => cam.on ? cam.asks = cam.asks.filter(d => d.snap ? undoStack.includes(d.snap) : cam.seen.includes(d)) : [];
/** The computer holds its throw while you check a dart, until you answer or have been back at the oche a while. */
function camHold() { if (!camAsks().length) return false; if (Date.now() < cam.until) return true; cam.asks = []; $('.asks')?.remove(); return false; }
function askPanel() {
  const list = camAsks(), c = now(); if (!list.length || !c) return ''; const bob = c.m.id === 'bob';
  return `<section class="asks" aria-label="Check these darts"><div class="askhead"><h3>${list.length > 1 ? 'Check these darts' : 'Which was it?'}</h3><button data-act="askkeep">${list.length > 1 ? 'All correct' : 'It’s correct'}</button></div>
    ${list.map((d, k) => `<div class="ask"><span>Dart ${d.n + 1}, scored as ${bob ? (d.hit ? 'a hit' : 'a miss') : d.opts[0] === 'M' ? 'a miss' : say(d.opts[0])}</span>${bob ? `<button data-act="ask:${k}:same" class="on">${d.hit ? 'Hit' : 'Missed'}</button><button data-act="ask:${k}:flip">${d.hit ? 'Missed' : 'Hit'}</button>` :
      `${d.opts.map((s, i) => `<button data-act="ask:${k}:${s}"${i ? '' : ' class="on"'} aria-label="${s === 'M' ? 'Missed' : say(s)}${i ? '' : ', as scored'}">${s === 'M' ? 'Miss' : say(s)}</button>`).join('')}<button class="none" data-act="asknone:${k}">None of these</button>`}</div>`).join('')}</section>`;
}
/** Change a dart: take the score back to just before it, put the right one in, then replay whatever came after. */
function camChange(d, to) {
  const out = cam.out, was = d.all.slice(), rest = cam.asks.filter(q => q !== d);
  if (now().m.id === 'bob') { const h = v => v ? 'hit' : 'miss'; d.was ??= d.hit; d.hit = !d.hit; fixNote(d.shot, h(d.was), h(d.hit), { saw: d.seg, x: d.x, y: d.y, game: 'bob' }); if (d.snap) { SYSTEM.undo(); cam.seen = d.all; cam.n = 3; cam.wait = false; camBob(); } }
  else {
    const acts = []; for (let u; undoStack.length && u !== d.snap;) { u = undoStack.at(-1); acts.unshift(u); SYSTEM.undo(); }
    fixNote(d.shot, d.said, to, { x: d.x, y: d.y, game: now().m.id }); camLearn(d, to); d.off = to !== d.seg && !DartEye.nearby(d.x, d.y, 9).includes(to); d.seg = to; cam.n = d.n; cam.wait = false; cam.seen = was.slice(0, d.n); callNext = '';
    acts.forEach((u, i) => {
      if (i && cam.wait) return; const c = now(), q = was.find(z => z.snap === u);
      if (q) cam.seen.push(q); lastAim = ''; camRun(i ? u.act : c.m.cam(c.g, to)); if (q) { q.snap = undoStack.at(-1); q.all = cam.seen; spotAdd(q); }
    });
  }
  cam.asks = rest; cam.until = Math.max(cam.until, Date.now() + 8000); camSay('Changed. Thanks.');
  if (out) { cam.out = true; const left = 3 - cam.n, c = now(); if (!cam.wait && cam.n && left > 0 && c.m.id !== 'bob') camLost(left); else { cam.n = 0; cam.seen = []; cam.wait = false; camSay('Changed. Step back. I’ll say when I’m ready.'); cam.touched = Date.now(); } }
}
/** A full-size board to tap, for when none of the guesses is right or a dart wasn't seen at all. */
function boardSheet(title, text, act, foot) {
  sheet(`<div class="lookbox pick">${board({ extra: ' ', seg: (n, ring) => { const s = ring[0].toUpperCase() + n; return { act: `${act}:${s}`, label: say(s) }; } })}</div>
    <div class="lookside"><h2>${title}</h2><p id="camtip">${text}</p>${foot}</div>`); $('#dlg').className = 'lining';
}
function camWinSheet() {
  const w = cam.win; sheet(`<h2>Right on the wire</h2><p>${say(w.seg)} would win it, so have a look before I call it.</p><div class="grid2">${w.opts.map((s, i) => key('winpick:' + s, s === 'M' ? 'Miss' : say(s), i ? '' : 'my best guess', i ? 'alt' : '')).join('')}</div>${key('winnone', 'None of these', '', 'alt sm')}`); $('#dlg').classList.add('hold');
}
/** Darts are out but some were never seen. Ask where they went, and count them as misses if nobody answers. */
function camLost(n) {
  const bob = now().m.id === 'bob'; cam.lost = { n, total: n, until: Date.now() + 12000 };
  const which = n > 1 ? `${n} darts I didn’t see` : 'One dart I didn’t see', wait = '<span id="lostin">Counts as a miss in 12 seconds.</span>';
  if (bob) { sheet(`<h2>${which}</h2><p>${n > 1 ? 'Was the first one' : 'Was it'} a hit? ${wait}</p><div class="row">${key('lostat:hit', 'Hit')}${key('lostat:miss', 'Missed', '', 'alt')}</div>`); $('#dlg').classList.add('hold'); }
  else boardSheet(which, `${n > 1 ? 'Tap where the first one landed.' : 'Tap where it landed.'} ${wait}`, 'lostat', key('lostat:M', 'It missed'));
}
function camFound(seg) {
  const c = now(), L = cam.lost; if (!L || !c) return; const bob = c.m.id === 'bob'; $('#dlg').close();
  if (bob) { cam.seen.push({ seg: 'M', x: 999, y: 999, hit: seg === 'hit', opts: [], n: cam.n, all: cam.seen, snap: null }); if (++cam.n >= 3) camBob(); } else camRun(c.m.cam(c.g, seg));
  if (--L.n > 0 && !cam.wait) camLost(L.n); else { cam.lost = null; camNext(now(), true); }
}
/** You told it what a dart really was. If it was only just out, lean that way from now on. */
function camLearn(d, seg) {
  const mem = db.cam?.mem; if (!d || !mem?.nudge || seg === 'M') return;
  let best = null; for (let r = 0; r < 171; r += 1.5) for (let t = 0; t < 360; t += r < 20 ? 15 : 1.5) { const x = r * Math.sin(t * Math.PI / 180), y = -r * Math.cos(t * Math.PI / 180), q = Math.hypot(x - d.x, y - d.y); if ((!best || q < best.q) && q < 5 && DartEye.segment(x, y).seg === seg) best = { q, x, y }; }
  if (best) mem.nudge = [best.x - d.x, best.y - d.y].map((v, i) => Math.max(-1.5, Math.min(1.5, mem.nudge[i] + v * .2)));
  camShot('fix', { seg });
}
/** Pictures of the last few visits, kept in memory only, so a test clip can be saved from the setup screen. */
function camShot(what, more = {}, c = cam.work) {
  const e = cam.eye; if (!c.width || !e) return;
  const s = { what, ...more, at: Date.now(), pts: cam.pts.map(p => p.map(v => +v.toFixed(1))), w: e.w, h: e.h, crop: c.width === e.w ? null : e.crop, pic: null };
  cam.shots.push(s); if (cam.shots.length > 30) cam.shots.shift();
  if (what !== 'fix') s.pic = new Promise(f => { try { c.toBlob(f, 'image/jpeg', .88); } catch (_) { f(null); } });
  return s;
}
function camRun(a) { cam.auto = true; try { run(a); } finally { cam.auto = false; } }
/** Darts are out of the board: any we never saw must have missed it. */
function camCleared() {
  const c = now(), open = $('#dlg').open, gone = 3 - cam.n;
  if (c && c.m.cam && cam.n && !cam.wait && gone > 0) {
    if (cam.before?.width) camShot('missed', {}, cam.before);
    cam.out = true; if (open) { cam.due = true; return; }                // finish what's on screen first
    camLost(gone); speak('Didn’t catch that one'); camWatch(9); return;
  }
  if (cam.win) { cam.due = true; return; }
  camNext(c);
}
/** Ready for a new visit: line up again quietly in case the board moved, and say so once you're clear. */
function camNext(c = now(), stay = false) {
  cam.out = true; cam.n = 0; cam.seen = []; cam.lost = null; cam.due = false; cam.wait = cam.tidy = false; cam.status = 'Step back. I’ll say when I’m ready.'; if (cam.on) { const bare = cam.eye?.bare; camWatch(9).bare = bare; }
  if (!stay && c && c.g.done && c.m.id === 'check' && !c.mt && !db.sess?.show) run('new'); else render();
}
/** Keeps count of the visit, whether the dart came from the camera or a tap. */
function camCount(a, v, m, g, mt, turned) {
  if (!cam.on) return; if (!cam.auto && !cam.n) { cam.asks = []; cam.out = false; }
  if (a === 'bob' || a === 'visit') cam.n = 3; else cam.n += a === 'hit' ? +v : 1;
  cam.wait = visitOver(m, g, mt, turned); if (!cam.auto && cam.eye) cam.eye.carry = true;
}
function camUndo() { if (!cam.on) return; const bob = now()?.m.id === 'bob'; cam.n = bob ? 0 : Math.max(0, cam.n - 1); if (bob) cam.wait = true; else { cam.seen = cam.seen.slice(0, cam.n); cam.wait = false; } }

async function camOpen() {
  cam.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  const v = eyeVideo(); v.srcObject = cam.stream; await v.play();
  for (let k = 0; k < 40 && !v.videoWidth; k++) await new Promise(f => setTimeout(f, 50));
}
async function camStart() {
  if (!navigator.mediaDevices?.getUserMedia) return camSetup('This browser can’t use the camera here. Open the app at mikeenglefield.github.io/GoodArrows on your phone.');
  speak(' ');                                                          // lets iPhones talk later on
  try {
    await camOpen();
    cam.pts = null; cam.hunt = 1; cam.found = 0; camSetup();
  } catch (e) {
    camStop(); camSetup(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your browser settings and try again. It can’t run inside the Claude preview, only on the real site.' : e.name === 'NotFoundError' ? 'No camera found on this device.' : 'The camera didn’t start. Close anything else that’s using it and try again.');
  }
}
function camStop() { cam.stream?.getTracks().forEach(t => t.stop()); cam.stream = null; cam.on = false; cam.eye = null; cam.n = 0; cam.seen = []; cam.asks = []; cam.win = cam.lost = null; cam.due = cam.wait = false; cam.hunt = cam.found = cam.touched = 0; cam.beat = cam.rest = null; const v = eyeVideo(); v.srcObject = null; }
function camSetup(note = '') {
  if (cam.stream) {
    sheet(`<div class="lookbox"><canvas id="camview" width="960" height="540" aria-label="Camera picture with board lines to line up"></canvas></div>
      <div class="lookside"><h2>Line up the board</h2><p id="camtip" role="status">${note || 'Pull all your darts out first.'}</p>
      ${key('camsave', 'Start now')}
      <div class="row">${key('camfind', 'Find the board', '', 'alt sm')}${key('camturn', 'Turn it one way', '', 'alt sm')}</div>
      <div class="row">${key('camoff', 'Turn off', '', 'alt sm')}${canClip() ? key('camclip', 'Save test clip', '', 'alt sm') : ''}${key('close', 'Cancel', '', 'alt sm')}</div></div>`);
    $('#dlg').className = 'lining'; cam.edit = true; cam.rest = null; cam.note = note ? Date.now() + 5000 : 0; return camLineUp();
  }
  const used = !!db.cam?.pts;                                                                      // they know how to set it up, so keep that folded away
  sheet(`<div class="tag">Beta</div><h2>Camera scoring</h2>${note ? `<p role="status"><b>${note}</b></p>` : ''}
    <p>Your phone watches the board and scores for you. The whole screen changes colour, so you can tell from the oche what it’s doing.</p>
      <ul class="lights"><li class="l-wait"><b>Wait</b><span>You’re still in the way, or the phone’s wobbling after a tap. Give it a few seconds.</span></li><li class="l-go"><b>Throw</b><span>It’s ready and watching. It says “Ready” out loud too.</span></li><li class="l-stop"><b>Collect</b><span>Three darts in, so pull them out. It also goes red if it needs you to check something.</span></li></ul>
      <details${used ? '' : ' open'}><summary>Setting it up</summary><ol class="steps2"><li>Stand the phone about 60 cm from the board, off to one side and looking across it at an angle. From the side beats directly below, because darts hide each other less. Keep it out of the way of bounce-outs.</li><li>Fill the picture with the whole board. Good, even light helps a lot.</li><li>Pull your darts out and press start. It waits for the phone to stop moving, finds the board and starts by itself.</li></ol></details>
      <details><summary>If it gets one wrong</summary><p>It’s early days, so it will sometimes. If a dart is close to a wire, or it misses one, it asks you when you collect. Tap Fix to change any other dart, or Next if it doesn’t notice you’ve pulled them out. When you put a score right it keeps those pictures, so a test clip can show what went wrong. They stay on your phone unless you save and send one.</p></details>
      ${key('camstart', 'Start camera')}${key('close', 'Not now', '', 'alt sm')}`);
}
function camFrame() { const v = eyeVideo(), c = cam.work; c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }
function camSnap() { const v = eyeVideo(), q = DartEye.snap(cam.pts, camFrame(), v.videoWidth, v.videoHeight); cam.pts = q.pts; cam.match = q.match; }
/** A small grey copy of the picture, for telling whether the phone is still. */
function camGrey() {
  const v = eyeVideo(), c = cam.small ||= document.createElement('canvas'), k = 320 / Math.max(v.videoWidth, v.videoHeight), w = c.width = Math.round(v.videoWidth * k), h = c.height = Math.round(v.videoHeight * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, w, h); const p = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (p[i * 4] + p[i * 4 + 1] * 2 + p[i * 4 + 2]) / 4; return { g, w, h };
}
/** Has the phone been still for a second or so? Tapping it sets a tripod swaying, and lining up mid-sway puts the lines in the wrong place. */
function camStill() {
  const q = camGrey(), t = Date.now(), r = cam.rest;
  if (!r || r.w !== q.w || DartEye.sway(q.g, r.g, q.w, q.h) > (t - r.from > 12000 ? .3 : .13)) { cam.rest = { ...q, at: t, from: r && r.w === q.w ? r.from : t }; return false; }
  return t - r.at > 1000;
}
/** Two numbers round looks the same, so if we've lined up from about here before, use the same 20 as then. */
function camSame20(pts, W, H) {
  const old = camKnown(W, H), M = old && DartEye.homography(pts); if (!M) return pts; const size = Math.hypot(pts[0][0] - pts[2][0], pts[0][1] - pts[2][1]); let best = null;
  for (let k = 0; k < 10; k++) { const c = Math.cos(k * Math.PI / 5), s = Math.sin(k * Math.PI / 5), q = DartEye.ANCHORS.map(([x, y]) => DartEye.project(M, x * c - y * s, x * s + y * c)), far = Math.max(...q.map((p, i) => Math.hypot(p[0] - old[i][0], p[1] - old[i][1]))); if (!best || far < best.far) best = { far, q }; }
  return best.far < size * .14 ? best.q : pts;
}
/** Wait for the phone to stop swaying, find the board, and start. Dragging a dot or closing the screen calls it off. */
function camHunt() {
  clearTimeout(cam.timer); cam.timer = setTimeout(() => {
    if (!cam.hunt || !cam.stream || !$('#dlg').open || !$('#camview')) return;
    const v = eyeVideo(); if (!v.videoWidth || document.hidden) return camHunt();
    if (!camStill()) { if (cam.found) cam.found = 0; cam.stage = 'still'; return camHunt(); }
    if (cam.found) { if (Date.now() - cam.found > 900) { cam.hunt = 0; run('camsave'); } else camHunt(); return; }  // long enough to see the lines land
    cam.stage = 'look'; let f = null; try { f = DartEye.find(camFrame(), v.videoWidth, v.videoHeight); } catch (e) {}
    if (f && f.match > GOOD_MATCH) {
      cam.pts = camSame20(f.pts, v.videoWidth, v.videoHeight); cam.match = f.match; const M = DartEye.homography(cam.pts);
      if (M && DartEye.cameraSpot(M, v.videoWidth, v.videoHeight).tilt < 20) { cam.hunt = 0; return; }                       // too straight on: say so rather than start
      cam.found = Date.now(); cam.stage = 'found';
    } else cam.hunt++;
    camHunt();
  }, 150);
}
/** Start (or restart) watching with the current line-up. */
function camWatch(wait, old = null) {
  const v = eyeVideo(); cam.w = v.videoWidth; cam.h = v.videoHeight; cam.turned = null; cam.edit = cam.lostBoard = false;
  const views = { ...(db.cam?.views && typeof db.cam.views === 'object' ? db.cam.views : {}), [`${cam.w}x${cam.h}`]: cam.pts.map(p => [...p]) }; for (const k of Object.keys(views).slice(0, -4)) delete views[k];
  db.cam = { pts: cam.pts, w: cam.w, h: cam.h, views, mem: db.cam?.mem?.v === 2 ? db.cam.mem : { v: 2 } };      // v2: points are measured differently, so what was learned before no longer holds
  cam.eye = new DartEye.Eye(cam.pts, v.videoWidth, v.videoHeight, { dart: camDart, cleared: camCleared, status: camSay, ready: camReady, moved: camMoved,
    stray: camStray, check: camCheck }, wait, db.cam.mem);
  cam.eye.pts = cam.pts.map(p => [...p]); cam.eye.carry = cam.n > 0; if (old) cam.eye.adopt(old);
  return cam.eye;
}
/** Something may have shifted the phone or stopped the picture: a tap, a trip to another screen or app. Take a fresh look once it's still, then carry on where we were. */
function camAgain() { const e = cam.eye; cam.touched = 0; if (!cam.on || !e) return; cam.edit = false; cam.hunt = 0; cam.pts = e.pts.map(p => [...p]); cam.w = e.w; cam.h = e.h; camWatch(9, e); }
document.addEventListener('pointerdown', () => { if (cam.on && !(cam.edit && $('#dlg').open)) cam.touched = Date.now(); }, true);
document.addEventListener('visibilitychange', () => { if (cam.on) { cam.touched = Date.now(); cam.beat = null; } });
/** iPhones pause the camera when you leave the page, open a menu or save a file, and don't always start it again. True once pictures are arriving. */
function camAwake() {
  const v = eyeVideo(), t = Date.now(), live = cam.stream?.getVideoTracks()[0]?.readyState === 'live', b = cam.beat;
  if (document.hidden || cam.waking) return false;
  if (live && !v.paused && (!b || b.now !== v.currentTime)) { if (b?.stuck) cam.touched = t; cam.beat = { now: v.currentTime, at: t }; return true; }
  if (!b) { cam.beat = { now: -1, at: t }; return false; }
  if (live && t - b.at < 1200 && !v.paused) return true;                                           // just between frames
  if (!b.stuck) { b.stuck = t; camSay('Waking the camera up…'); }
  if (live && t - b.stuck < 2500) { v.play().catch(() => {}); return false; }
  cam.waking = true;                                                                               // still nothing, so ask for the camera again
  cam.stream?.getTracks().forEach(q => q.stop());
  camOpen().then(() => { cam.beat = null; cam.touched = Date.now(); }, () => { camStop(); render(); camSetup('The camera stopped and couldn’t be restarted. Your game is safe. Press start to carry on.'); }).finally(() => { cam.waking = false; });
  return false;
}
/** Something landed, but either off the board or with its point hidden. Better to ask than guess. */
function camStray() { const c = now(); if (!c || cam.wait || $('#dlg').open) return; camShot('unclear'); camSay('Didn’t catch that one. I’ll ask when you collect.'); speak('Didn’t catch that one'); }
function camReady(still) { if (cam.lost || cam.win) return; if (cam.asks.length) cam.until = Math.min(cam.until, Date.now() + 8000); if (still) return camSay(cam.wait ? 'Pull your darts out for the next go.' : 'Carry on.');
  // you're clear: tidy up the line-up in case the tap nudged the phone, then go
  const was = cam.pts.map(p => [...p]); camSnap();
  if (cam.match < GOOD_MATCH) cam.pts = was;
  else if (!cam.tidy && was.some((p, i) => Math.hypot(p[0] - cam.pts[i][0], p[1] - cam.pts[i][1]) > 1.2)) { cam.tidy = true; const bare = cam.eye.bare; camWatch(3).bare = bare; return; }
  cam.tidy = false; camShot('ready'); camSay('Ready. Throw when you like.'); speak('Ready', true);
}
function camMoved() { // everything looks different but nothing is moving: a knocked phone or a light switched on
  const v = eyeVideo(), px = camFrame(), q = DartEye.snap(cam.pts, px, v.videoWidth, v.videoHeight), f = q.match > GOOD_MATCH ? q : DartEye.find(px, v.videoWidth, v.videoHeight);
  if (!f || f.match < GOOD_MATCH) { cam.lostBoard = true; return camSay('Can’t see the whole board. If the phone has moved, tap the picture.'); }
  cam.pts = f.pts; camSay('Lining up again…'); camWatch(8, cam.eye);
}
/** Where the board was last time the phone was held this way up. */
function camKnown(W, H) { const q = db.cam?.views?.[`${W}x${H}`] || (db.cam?.w === W && db.cam?.h === H ? db.cam.pts : null); return Array.isArray(q) && q.length === 4 && q.every(p => Array.isArray(p) && p.every(Number.isFinite)) ? q.map(p => [...p]) : null; }
/** The phone has been turned, so the picture is a different shape. Find the board again and carry on. */
/** Nudge the lines back onto the board if the phone has shifted a little. True if it had, in which case a new Eye has taken over with the same darts. */
function camCheck() {
  const e = cam.eye, v = eyeVideo(); if ($('#dlg').open) return false; const q = DartEye.snap(e.pts, camFrame(), v.videoWidth, v.videoHeight);
  if (q.match < GOOD_MATCH || !q.pts.some((p, i) => Math.hypot(p[0] - e.pts[i][0], p[1] - e.pts[i][1]) > 1.5)) return false;
  cam.pts = q.pts; const n = camWatch(4, e); n.aimed = true; return true;
}
function camTurned(W, H) {
  const now = Date.now(), t = cam.turned;
  if (!t || t.W !== W || t.H !== H) { cam.turned = { W, H, next: now + 900, tries: 0 }; return camSay('Phone turned. Lining up again…'); }
  if (now < t.next || document.hidden) return;
  const px = camFrame(), q = camKnown(W, H); let f = q && DartEye.snap(q, px, W, H);
  if (!f || f.match < GOOD_MATCH) try { f = DartEye.find(px, W, H); } catch (e) { f = null; }
  if (!f || f.match < GOOD_MATCH) { t.next = Date.now() + Math.min(4000, 800 * ++t.tries); if (t.tries > 1) cam.lostBoard = true, camSay('Can’t see the whole board. Move the phone, or tap the picture.'); return; }
  cam.pts = f.pts; cam.w = W; cam.h = H; cam.match = f.match; camWatch(9, cam.eye); camSay('Lined up again. Step back.');
}
function camLineUp() {
  const c = $('#camview'), v = eyeVideo(), W = v.videoWidth, H = v.videoHeight, x = c.getContext('2d'), k = Math.min(1, 1600 / Math.max(W, H)); let hold = -1, from = null;
  if (!W) { setTimeout(() => { if ($('#camview') === c && cam.stream) camLineUp(); }, 200); return; }
  c.width = W * k; c.height = H * k; cam.match = 0;
  if (!cam.pts || cam.w !== W || cam.h !== H) {
    const q = camKnown(W, H), a = Math.min(W, H) * .34; cam.w = W; cam.h = H;
    cam.pts = q || [[W / 2, H / 2 - a], [W / 2 + a, H / 2], [W / 2, H / 2 + a], [W / 2 - a, H / 2]]; if (q) camSnap(); if (!q || cam.match < GOOD_MATCH) { cam.hunt = 1; cam.found = 0; }
  } else if (!cam.hunt) camSnap();
  if (cam.hunt) camHunt();
  const spot = e => { const b = c.getBoundingClientRect(), m = Math.min(b.width / W, b.height / H); return [(e.clientX - b.left - (b.width - W * m) / 2) / m, (e.clientY - b.top - (b.height - H * m) / 2) / m, m]; };
  c.onpointerdown = e => { // only a touch on a dot moves anything
    const p = spot(e), [far, i] = cam.pts.map((q, i) => [Math.hypot(q[0] - p[0], q[1] - p[1]), i]).sort((a, b) => a[0] - b[0])[0]; if (hold >= 0 || far * p[2] > 36) return; cam.hunt = 0; hold = i; from = [p, [...cam.pts[hold]]]; try { c.setPointerCapture(e.pointerId); } catch (_) {} };
  c.onpointermove = e => { if (hold < 0) return; const p = spot(e); cam.pts[hold] = [Math.max(0, Math.min(W, from[1][0] + p[0] - from[0][0])), Math.max(0, Math.min(H, from[1][1] + p[1] - from[0][1]))]; };
  c.onpointerup = c.onpointercancel = () => { if (hold < 0) return; hold = -1; camSnap(); };
  (function draw() {
    if ($('#camview') !== c || !cam.stream || !$('#dlg').open) return;
    if (v.videoWidth && (v.videoWidth !== W || v.videoHeight !== H)) return camLineUp();              // turned while lining up
    const box = c.getBoundingClientRect(), u = 1 / Math.max(.2, Math.min(box.width / c.width, box.height / c.height)); // one screen pixel
    x.drawImage(v, 0, 0, c.width, c.height); const M = DartEye.homography(cam.pts), good = cam.match > GOOD_MATCH;
    if (M) {
      const at = (r, d) => { const a = d * Math.PI / 180, p = DartEye.project(M, r * Math.sin(a), -r * Math.cos(a)); return [p[0] * k, p[1] * k]; };
      x.lineWidth = .7 * u; x.strokeStyle = good ? '#3dffb0' : '#ffd21f'; x.beginPath();
      for (const r of [170, 162, 107, 99, 15.9]) for (let d = 0; d <= 360; d += 6) x[d ? 'lineTo' : 'moveTo'](...at(r, d));
      for (let d = 9; d < 360; d += 18) { x.moveTo(...at(15.9, d)); x.lineTo(...at(170, d)); } x.stroke();
      const s = DartEye.cameraSpot(M, W, H).tilt, tip = $('#camtip'), t = Date.now() < cam.note ? tip.textContent : cam.hunt ? (cam.stage === 'found' ? 'Got it. Starting…' : cam.hunt > 3 ? 'Can’t find it yet. Get the whole board in the picture with good light, or drag the rings onto the edge of the doubles.' : cam.stage === 'look' ? 'Looking for the board… Make sure your darts are out.' : 'Waiting for the phone to stop moving. Make sure your darts are out.') : !good ? 'Drag the yellow rings to the outer edge of the doubles at 20, 6, 3 and 11.' : s < 20 ? 'Lined up, but the phone is too straight on. Lower it or move it to one side.' : 'Lined up. Check the ring marked 20 is on the 20, then start.'; if (tip.textContent !== t) tip.textContent = t;
    }
    // Open rings, with the number outside them, so the edge you're lining up on isn't covered.
    x.font = `900 ${18 * u}px "Sofia Sans Extra Condensed",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const mid = [0, 1].map(i => cam.pts.reduce((t, p) => t + p[i], 0) / 4);
    cam.pts.forEach((p, i) => {
      const X = p[0] * k, Y = p[1] * k, l = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1, a = X + (p[0] - mid[0]) / l * 21 * u, b = Y + (p[1] - mid[1]) / l * 21 * u;
      x.beginPath(); x.arc(X, Y, 9 * u, 0, 7); x.strokeStyle = 'rgba(19,18,17,.7)'; x.lineWidth = 3 * u; x.stroke(); x.strokeStyle = '#ffd21f'; x.lineWidth = 1.4 * u; x.stroke();
      x.strokeStyle = '#131211'; x.lineWidth = 3.5 * u; x.strokeText([20, 6, 3, 11][i], a, b); x.fillStyle = '#ffd21f'; x.fillText([20, 6, 3, 11][i], a, b);
    });
    if (hold >= 0) { // magnifier, in the corner away from your finger
      const p = cam.pts[hold], z = 120 * u, X = p[0] < W / 2 ? c.width - z - 8 : 8; x.drawImage(v, p[0] - 32, p[1] - 32, 64, 64, X, 8, z, z); x.strokeStyle = '#ffd21f'; x.lineWidth = 3; x.strokeRect(X, 8, z, z); x.beginPath(); x.moveTo(X + z / 2, 8 + z / 2 - 16); x.lineTo(X + z / 2, 8 + z / 2 + 16); x.moveTo(X + z / 2 - 16, 8 + z / 2); x.lineTo(X + z / 2 + 16, 8 + z / 2); x.stroke();
    }
    requestAnimationFrame(draw);
  })();
}
const GOOD_MATCH = 30;
function camLook() {
  const v = eyeVideo(), e = cam.eye;
  if (!cam.on || !e) return;
  const awake = camAwake(); camPaint();
  const up = $('#dlg').open;
  if (cam.lost) {
    const left = Math.ceil((cam.lost.until - Date.now()) / 1000), tip = $('#lostin');
    if (up && tip && left > 0) { const t = `Counts as a miss in ${left} second${left === 1 ? '' : 's'}.`; if (tip.textContent !== t) tip.textContent = t; }
    else { const n = cam.lost.n, match = db.view === 'x01'; callNext = ''; while (cam.lost) camFound(db.view === 'bob' ? 'miss' : 'M'); speak(`${plural(n, 'dart')} not seen. Counted as missed${match && callNext ? `. ${callNext}` : ''}`); callNext = ''; }
  } else if (!up && cam.win) camWinSheet(); else if (!up && cam.due) { cam.due = false; camCleared(); }
  const lining = up && $('#camview'); if (lining || !v.videoWidth) return;
  if (!awake) return;
  if (cam.edit) cam.touched ||= 1;                                                                // lining up was cancelled, so carry on with the old lines
  if (cam.touched && !up && Date.now() - cam.touched > 350 && v.videoWidth === e.w && v.videoHeight === e.h) return camAgain();
  if (v.videoWidth !== e.w || v.videoHeight !== e.h) return camTurned(v.videoWidth, v.videoHeight);
  cam.turned = null;
  if (!document.hidden) {
    const c = e.crop, w = cam.work; if (w.width !== c.w || w.height !== c.h) { w.width = c.w; w.height = c.h; }
    const x = w.getContext('2d', { willReadFrequently: true }); x.drawImage(v, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h); e.see(x.getImageData(0, 0, c.w, c.h).data);
    if (cam.n && cam.n < 3 && e.empty && !e.busy && !(cam.tick = (cam.tick + 1 || 1) % 7)) { const b = cam.before ||= document.createElement('canvas'); b.width = c.w; b.height = c.h; b.getContext('2d').drawImage(w, 0, 0); } // in case a dart goes unseen
    const p = cam.view.getContext('2d'), q = Math.max(c.w, c.h); p.fillStyle = '#131211'; p.fillRect(0, 0, 240, 240); p.drawImage(w, (240 - c.w / q * 240) / 2, (240 - c.h / q * 240) / 2, c.w / q * 240, c.h / q * 240);
  }
}
setInterval(camLook, 140);
