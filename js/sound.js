'use strict';
/* =====================================================================
   SOUND, CELEBRATION, SCREEN AWAKE
   ===================================================================== */
let ac;
function sound(kind) {
  if (navigator.vibrate) try { navigator.vibrate(kind === 'party' ? [60, 40, 60, 40, 160] : kind === 'bell' ? [200, 100, 200] : kind === 'miss' ? 40 : 12); } catch (e) {}
  if (!db.sound) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const notes = { hit: [[620, 0, .07]], miss: [[150, 0, .14]], win: [[523, 0, .12], [784, .11, .2]], bell: [[880, 0, .5], [1175, .18, .6], [880, .6, .5], [1175, .78, .9]], tick: [[880, 0, .18]], party: [[523, 0, .13], [659, .11, .13], [784, .22, .13], [1047, .33, .5]] }[kind];
    for (const [f, t, len] of notes) {
      const o = ac.createOscillator(), v = ac.createGain(), s = ac.currentTime + t;
      o.type = 'triangle'; o.frequency.value = f; v.gain.setValueAtTime(.16, s); v.gain.exponentialRampToValueAtTime(.001, s + len);
      o.connect(v).connect(ac.destination); o.start(s); o.stop(s + len);
    }
  } catch (e) {}
}
let raf = 0, shoutTimer = 0;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
function fxLayer() { const f = $('#fx'); try { if (f.matches(':popover-open')) f.hidePopover(); f.showPopover(); } catch (e) {} return f; }
function clearFx() { cancelAnimationFrame(raf); clearTimeout(shoutTimer); const f = $('#fx'); f.innerHTML = ''; try { f.hidePopover(); } catch (e) {} }
function party() {
  sound('party'); if (calm.matches) return;
  // Wait a frame so the layer opens above a result sheet.
  requestAnimationFrame(() => {
    const f = fxLayer(), c = document.createElement('canvas'), x = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
    f.querySelector('canvas')?.remove(); f.prepend(c); cancelAnimationFrame(raf);
    const cols = ['#cf1c39', '#078560', '#f4ecdb', '#e8364f', '#fff'];
    const bits = Array.from({ length: 130 }, (_, i) => { const l = i % 2, a = (l ? -120 : -60) + (Math.random() - .5) * 50, s = (.6 + Math.random() * .7) * Math.sqrt(H) * .95;
      return { x: l ? W : 0, y: H * .8, vx: Math.cos(a * Math.PI / 180) * s, vy: Math.sin(a * Math.PI / 180) * s, r: Math.random() * 6, w: (Math.random() - .5) * .3, z: 9 + Math.random() * 10, c: cols[i % 5] }; });
    const t0 = performance.now(); let last = t0;
    (function tick(t) {
      const k = Math.min(3, Math.max(0, (t - last) / 16.7)); last = t; x.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += .42 * k; b.vx *= .99; b.x += b.vx * k; b.y += b.vy * k; b.r += b.w * k;
        x.save(); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c; x.beginPath();
        x.moveTo(0, -b.z); x.lineTo(b.z * .6, -b.z * .2); x.lineTo(b.z * .6, b.z * .8); x.lineTo(0, b.z * .4); x.lineTo(-b.z * .6, b.z * .8); x.lineTo(-b.z * .6, -b.z * .2); x.fill(); x.restore();
      }
      if (t - t0 < 3200) raf = requestAnimationFrame(tick); else { c.remove(); if (!f.children.length) clearFx(); }
    })(t0);
  });
}
function shout(n, text) {
  const f = fxLayer(); f.innerHTML = `<div class="shout"><div><b>${n}</b><span>${text}<br>${wellDone()}</span></div></div>`;
  clearTimeout(shoutTimer); shoutTimer = setTimeout(() => { f.querySelector('.shout')?.remove(); if (!f.children.length) clearFx(); }, 2100);
  party();
}
function flash(big, small) {
  if ($('#fx .shout')) return;
  const f = fxLayer(), d = document.createElement('div'); d.className = 'shout turn'; d.innerHTML = `<div><b>${esc(big)}</b><span>${small}</span></div>`; f.append(d);
  clearTimeout(shoutTimer); shoutTimer = setTimeout(() => { d.remove(); if (!f.children.length) clearFx(); }, 1300);
}
let lock = null;
async function awake() {
  if (mode()) callerLoad();
  try { if (mode() && document.visibilityState === 'visible') { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } else if (lock) { lock.release(); lock = null; } } catch (e) {}
}
document.addEventListener('visibilitychange', awake);
