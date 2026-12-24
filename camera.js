/* Good Arrows camera scoring (beta).
   Works out where darts land by comparing camera frames, entirely on the device: no pictures are saved or sent.

   1. Four points on the double ring give a homography from board millimetres to camera pixels.
   2. Each frame is flattened to a straight-on view of the board, SIZE x SIZE pixels.
   3. A dart shows up as a new shape compared with the frame before it. It sticks out from the board, so in the
      flattened view its body leans away from the camera and its tip is the end nearest the camera.
   4. The tip's distance and angle from the bull give the score. */
const DartEye = (() => {
  'use strict';
  const NUMS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const R = { bull: 6.35, outer: 15.9, t0: 99, t1: 107, d0: 162, d1: 170 };
  const PX = 1.2, HALF = 230, SIZE = Math.round(HALF * 2 * PX);       // pixels per mm, half-width in mm
  const ANCHORS = [[0, -170], [170, 0], [0, 170], [-170, 0]];         // outer edge of double 20, 6, 3 and 11
  const STRONG = 32, WEAK = 17;

  /** Homography (9 numbers) taking board mm to image pixels. */
  function homography(img) {
    const A = [];
    ANCHORS.forEach(([x, y], i) => { const [u, v] = img[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; if (Math.abs(A[c][c]) < 1e-9) return null;
      for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    return [...A.map((r, i) => r[8] / r[i]), 1];
  }
  const project = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };

  /** Roughly where the camera is, in board mm, assuming an ordinary phone lens. tilt is degrees away from straight-on. */
  function cameraSpot(H, w, h) {
    const f = .8 * Math.max(w, h), col = i => [(H[i] - w / 2 * H[i + 6]) / f, (H[i + 3] - h / 2 * H[i + 6]) / f, H[i + 6]];
    let a = col(0), b = col(1), t = col(2); const k = 2 / (Math.hypot(...a) + Math.hypot(...b)) * (t[2] < 0 ? -1 : 1);
    a = a.map(v => v * k); b = b.map(v => v * k); t = t.map(v => v * k);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const x = -dot(a, t), y = -dot(b, t), z = Math.abs(dot(n, t));
    return { x, y, z, tilt: Math.atan2(Math.hypot(x, y), z) * 180 / Math.PI };
  }

  /** Board position in mm to a segment such as T20, plus how far it is from the nearest wire. */
  function segment(x, y) {
    const r = Math.hypot(x, y), deg = (Math.atan2(x, -y) * 180 / Math.PI + 360 + 9) % 360, n = NUMS[Math.floor(deg / 18)];
    const rings = [R.bull, R.outer, R.t0, R.t1, R.d0, R.d1]; let gap = Math.min(...rings.map(k => Math.abs(k - r)));
    if (r > R.outer && r < R.d1) { const e = deg % 18; gap = Math.min(gap, r * Math.sin(Math.min(e, 18 - e) * Math.PI / 180)); }
    const seg = r <= R.bull ? 'D25' : r <= R.outer ? 'S25' : r > R.d1 ? 'M' : (r >= R.d0 ? 'D' : r >= R.t0 && r <= R.t1 ? 'T' : 'S') + n;
    return { seg, gap };
  }

  /** Nudge the four points so the drawn wires sit on the real ones. px is a full RGBA frame. Returns better points, or the same ones. */
  function snap(pts, px, w, h) {
    // Pairs of points d mm either side of each wire. Wide pairs find the wires, close pairs centre on them.
    const pairs = d => {
      const out = [];
      for (let i = 0; i < 20; i++) {
        for (const e of [-5, -2.5, 0, 2.5, 5]) { const a = (i * 18 + e) * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a); for (const r of [R.d1, R.d0, R.t1, R.t0]) out.push([s * (r - d), c * (r - d), s * (r + d), c * (r + d)]); }
        const a = (i * 18 + 9) * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a); for (let r = 30; r < 160; r += 9) if (Math.abs(r - 103) > 6) out.push([s * r - c * d, c * r + s * d, s * r + c * d, c * r - s * d]);
      }
      return out;
    };
    let spots = pairs(2), cap = 70;
    const at = (x, y, c) => { const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b, i = (b * w + a) * 4 + c; return (px[i] * (1 - f) + px[i + 4] * f) * (1 - g) + (px[i + w * 4] * (1 - f) + px[i + w * 4 + 4] * f) * g; };
    const score = q => {
      const H = homography(q); if (!H) return -1; let t = 0;
      for (const [a, b, c, d] of spots) { const p = project(H, a, b), r = project(H, c, d); if (Math.min(p[0], p[1], r[0], r[1]) < 0 || Math.max(p[0], r[0]) >= w - 1 || Math.max(p[1], r[1]) >= h - 1) continue; let m = 0; for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(at(p[0], p[1], k) - at(r[0], r[1], k))); t += Math.min(m, cap); }
      return t;
    };
    let best = pts.map(p => [...p]), top = score(best); const size = Math.hypot(pts[0][0] - pts[2][0], pts[0][1] - pts[2][1]);
    const tries = [];                                                 // each point alone, then all together: slide, grow, turn
    for (let i = 0; i < 4; i++) for (const k of [0, 1]) tries.push((q, s) => { q[i][k] += s; });
    tries.push((q, s) => q.forEach(p => { p[0] += s; }), (q, s) => q.forEach(p => { p[1] += s; }));
    for (const f of [(x, y, s) => [x * s, y * s], (x, y, s) => [-y * s, x * s]]) tries.push((q, s) => { const cx = q.reduce((t, p) => t + p[0], 0) / 4, cy = q.reduce((t, p) => t + p[1], 0) / 4; q.forEach(p => { const [a, b] = f(p[0] - cx, p[1] - cy, 2 * s / size); p[0] += a; p[1] += b; }); });
    const settle = big => { for (let step = big; step > .08; step *= .6) for (let again = 0, better = true; better && again < 12; again++) {
      better = false;
      for (const t of tries) for (const s of [step, -step]) { const q = best.map(p => [...p]); t(q, s); const v = score(q); if (v > top) { top = v; best = q; better = true; } }
    } };
    settle(size * .012); const match = top / spots.length;
    spots = [...pairs(.9), ...pairs(1.5)]; cap = 255; top = score(best); settle(size * .004);
    return { pts: best, match };
  }

  class Eye {
    /** pts: four image points matching ANCHORS. on: {dart(seg, x, y, close), cleared(), status(text)} */
    constructor(pts, w, h, on) {
      this.on = on; this.w = w; this.h = h; this.H = homography(pts); this.spot = cameraSpot(this.H, w, h);
      const N = SIZE * SIZE, mx = new Float32Array(N), my = new Float32Array(N); let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let v = 0, i = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++, i++) {
        const [x, y] = project(this.H, u / PX - HALF, v / PX - HALF); mx[i] = x; my[i] = y;
        if (x >= 0 && y >= 0 && x < w - 1 && y < h - 1) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      }
      // Only this part of the picture is read each time.
      this.crop = { x: Math.floor(x0), y: Math.floor(y0), w: Math.min(w, Math.ceil(x1) + 2) - Math.floor(x0), h: Math.min(h, Math.ceil(y1) + 2) - Math.floor(y0) };
      const c = this.crop; this.at = new Int32Array(N); this.fx = new Uint8Array(N); this.fy = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const x = mx[i] - c.x, y = my[i] - c.y;
        if (mx[i] < 0 || my[i] < 0 || x < 0 || y < 0 || x >= c.w - 1 || y >= c.h - 1) { this.at[i] = -1; continue; }
        this.at[i] = (Math.floor(y) * c.w + Math.floor(x)) * 4; this.fx[i] = (x % 1) * 16; this.fy[i] = (y % 1) * 16;
      }
      this.mask = new Uint8Array(N); this.reset();
    }
    reset() { this.empty = this.ref = null; this.darts = []; this.last = null; this.clear = 0; this.blocked = 0; this.pulling = false; this.settle = 0; }

    /** Flatten one frame. px is the RGBA data of the crop. */
    flatten(px) {
      const N = SIZE * SIZE, out = new Uint8Array(N * 3), W = this.crop.w * 4;
      for (let i = 0, o = 0; i < N; i++, o += 3) {
        const a = this.at[i]; if (a < 0) continue; const fx = this.fx[i], fy = this.fy[i], gx = 16 - fx, gy = 16 - fy;
        for (let c = 0; c < 3; c++) out[o + c] = ((px[a + c] * gx + px[a + 4 + c] * fx) * gy + (px[a + W + c] * gx + px[a + W + 4 + c] * fx) * fy) >> 8;
      }
      return out;
    }
    /** Overall brightness change between two frames, so the camera's auto exposure doesn't look like a dart. */
    gain(cur, base) {
      const q = []; for (let i = 0; i < cur.length; i += 303) if (base[i] > 45 && base[i] < 235 && cur[i] < 250) q.push(cur[i] / base[i]);
      q.sort((a, b) => a - b); return q.length > 50 ? Math.min(1.6, Math.max(.6, q[q.length >> 1])) : 1;
    }
    /** Mark changed pixels: 2 definite, 1 faint, 3 shadow. A pixel only counts if it matches nothing right next to it, which hides small camera shake. */
    compare(cur, base) {
      const m = this.mask, g = this.gain(cur, base), N = SIZE * SIZE; m.fill(0); let strong = 0;
      const near = [-SIZE - 1, -SIZE, -SIZE + 1, -1, 1, SIZE - 1, SIZE, SIZE + 1].map(k => k * 3);
      const gap = (o, b) => Math.max(Math.abs(cur[o] - base[b] * g), Math.abs(cur[o + 1] - base[b + 1] * g), Math.abs(cur[o + 2] - base[b + 2] * g));
      for (let i = SIZE; i < N - SIZE; i++) {
        if (this.at[i] < 0) continue; const o = i * 3; let d = gap(o, o); if (d < WEAK) continue;
        for (const k of near) { const e = gap(o, o + k); if (e < d) { d = e; if (d < WEAK) break; } }
        if (d < WEAK) continue; m[i] = 1; if (d < STRONG) continue;
        // A shadow darkens every colour by the same proportion.
        const a = (cur[o] + 4) / (base[o] * g + 4), b = (cur[o + 1] + 4) / (base[o + 1] * g + 4), c = (cur[o + 2] + 4) / (base[o + 2] * g + 4), lo = Math.min(a, b, c), hi = Math.max(a, b, c);
        if (hi < .95 && lo > .4 && hi - lo < .05 + 5 / (Math.min(base[o], base[o + 1], base[o + 2]) + 12)) { m[i] = 3; continue; }
        m[i] = 2;
      }
      // Specks inside a shadow are shadow too.
      const flip = []; for (let i = SIZE; i < N - SIZE; i++) if (m[i] === 2) { let a = 0, b = 0; for (const o of near) { const k = m[i + o / 3]; if (k === 2) a++; else if (k === 3) b++; } if (b >= 3 && a <= 4) flip.push(i); }
      for (const i of flip) m[i] = 3;
      // Count solid changes only: lone pixels and thin lines along the wires are just shake.
      for (let i = SIZE; i < N - SIZE; i++) if (m[i] === 2) { let k = 0; for (const o of near) if (m[i + o / 3] === 2) k++; if (k >= 6) strong++; }
      return strong;
    }
    /** Groups of definite pixels, biggest first. Small breaks are bridged. */
    shapes() {
      const m = this.mask, seen = new Uint8Array(m.length), out = [];
      for (let s = 0; s < m.length; s++) {
        if (m[s] !== 2 || seen[s]) continue; const q = [s]; seen[s] = 1;
        for (let k = 0; k < q.length; k++) { const i = q[k], x = i % SIZE; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = i + dy * SIZE + dx; if (x + dx < 0 || x + dx >= SIZE || j < 0 || j >= m.length || seen[j] || m[j] !== 2) continue; seen[j] = 1; q.push(j); } }
        if (q.length >= 14) out.push(q);
      }
      return out.sort((a, b) => b.length - a.length);
    }
    axis(pts) {
      let x = 0, y = 0; for (const i of pts) { x += i % SIZE; y += Math.floor(i / SIZE); } x /= pts.length; y /= pts.length;
      let a = 0, b = 0, c = 0; for (const i of pts) { const u = i % SIZE - x, v = Math.floor(i / SIZE) - y; a += u * u; b += u * v; c += v * v; }
      const t = .5 * Math.atan2(2 * b, a - c); return { x, y, u: Math.cos(t), v: Math.sin(t) };
    }
    /** Find a dart in the current mask and return its tip in mm, or null if it doesn't look like one. */
    findDart() {
      const all = this.shapes().slice(0, 30); if (!all.length || all[0].length < 60 || all[0].length > 15000) return null;
      const pts = [].concat(...all), n = pts.length, X = new Float32Array(n), Y = new Float32Array(n);
      for (let k = 0; k < n; k++) { X[k] = pts[k] % SIZE; Y[k] = Math.floor(pts[k] / SIZE); }
      const cx = (this.spot.x + HALF) * PX, cy = (this.spot.y + HALF) * PX, BIN = 2 * PX, B = 700, bins = new Uint8Array(B);
      // Longest nearly unbroken run of changed pixels along a line. A flight is wide but short, so the whole dart wins.
      const run = (x, y, u, v, width, jump) => {
        bins.fill(0);
        for (let k = 0; k < n; k++) { const a = X[k] - x, b = Y[k] - y, o = b * u - a * v; if (o < width && o > -width) bins[Math.round((a * u + b * v) / BIN) + B / 2] = 1; }
        let best = 0, lo = 0, hi = 0, s = -1, last = -99, c = 0;
        for (let k = 0; k < B; k++) if (bins[k]) { if (k - last > jump) { s = k; c = 0; } c++; last = k; if (c > best) { best = c; lo = s; hi = k; } }
        return { best, lo: (lo - B / 2) * BIN, hi: (hi - B / 2) * BIN };
      };
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let top = null;
      for (let k = 0; k < 500; k++) {
        const a = Math.floor(rnd() * n), b = Math.floor(rnd() * n); let u = X[b] - X[a], v = Y[b] - Y[a]; const l = Math.hypot(u, v); if (l < 14 * PX) continue; u /= l; v /= l;
        const ex = X[a] - cx, ey = Y[a] - cy, e = Math.hypot(ex, ey) || 1; let d = (u * ex + v * ey) / e; if (d < 0) { u = -u; v = -v; d = -d; }
        if (d < .3 && this.spot.tilt > 15) continue;                  // darts lean away from the camera
        const r = run(X[a], Y[a], u, v, 1.6 * PX, 7); if (!top || r.best > top.best) top = { ...r, x: X[a], y: Y[a], u, v, sure: d };
      }
      if (!top || top.best * 2 < 18) return null;
      // Refit to the thin half nearest the tip, then trace to where the point goes into the board.
      let { x, y, u, v, lo, hi } = top; const long = (hi - lo) / PX;
      for (let k = 0; k < 4; k++) {
        const half = pts.filter((_, i) => { const a = X[i] - x, b = Y[i] - y, t = a * u + b * v; return Math.abs(b * u - a * v) < 4 * PX && t > lo - 6 * PX && t < lo + Math.max(30, Math.min(75, long * .55)) * PX; });
        if (half.length < 20) break; const q = this.axis(half); if (q.u * u + q.v * v < 0) { q.u = -q.u; q.v = -q.v; }
        if (q.u * u + q.v * v < .985) break;
        ({ x, y, u, v } = q); const r = run(x, y, u, v, 1.6 * PX, 4); lo = r.lo;
      }
      const hit = s => { for (let k = -1.2; k <= 1.2; k += .6) { const a = Math.round(x + u * s - v * k), b = Math.round(y + v * s + u * k); if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && this.mask[b * SIZE + a] === 2) return true; } return false; };
      const trace = (from, most) => { let e = from, gap = 0; for (let s = from; gap < most * PX; s -= .5) if (hit(s)) { e = s; gap = 0; } else gap += .5; return e; };
      let end = trace(lo + 4 * PX, 6);
      // A dark band or another dart can split the shape. Carry on past a break if there's a good length of dart beyond it.
      for (let again = true, k = 0; again && k < 4; k++) {
        again = false;
        for (let s = end - 5 * PX; s > end - 26 * PX; s -= .5) if (hit(s)) { const e = trace(s, 4); if (s - e > 11 * PX) { end = e; again = true; break; } s = e; }
      }
      let wide = 0, m = 0; for (let k = 0; k < n; k++) { const a = X[k] - x, b = Y[k] - y, t = a * u + b * v; if (t > lo && t < lo + 28 * PX && Math.abs(b * u - a * v) < 40 * PX) { wide += Math.abs(b * u - a * v); m++; } }
      if (m && wide / m > 13 * PX) return null;                       // a hand or an arm
      end += .7 * PX;                                                 // blur makes the tip look slightly long
      return { x: (x + u * end) / PX - HALF, y: (y + v * end) / PX - HALF, long, sure: top.sure, pts };
    }

    /** Give it one frame. Calls back when a dart lands or the board is cleared. */
    see(px) {
      const cur = this.flatten(px);
      if (!this.empty) { // wait for two matching frames before calling the board empty
        if (this.prev && this.compare(cur, this.prev) < 60) { this.empty = this.ref = cur; this.on.status('Ready. Throw when you like.'); } else this.on.status('Hold still…');
        this.prev = cur; return;
      }
      if (this.darts.length || this.pulling) {
        if (this.compare(cur, this.empty) < 40) {
          if (++this.clear >= 2) { this.darts = []; this.pulling = false; this.clear = 0; this.last = null; this.empty = this.ref = cur; this.on.status('Ready. Throw when you like.'); this.on.cleared(); }
          return;
        }
        this.clear = 0;
      }
      const changed = this.compare(cur, this.ref);
      if (changed < 40) { this.last = null; this.blocked = 0; return; }
      if (changed > SIZE * SIZE * .07) { this.last = null; if (++this.blocked === 25) this.on.status('Can’t see the board. Has the phone moved? Tap the picture to line it up.'); return; }
      const d = this.findDart(); if (!d) { this.last = null; return; }
      const l = this.last; this.last = d;                             // must look much the same twice, so the dart has settled
      if (!l || Math.hypot(l.x - d.x, l.y - d.y) > 6) return;
      const near = q => Math.hypot(q.x - this.spot.x, q.y - this.spot.y); if (near(l) < near(d)) { d.x = l.x; d.y = l.y; } // trust the frame that saw more of the point
      this.last = null; this.blocked = 0;
      // If those pixels now match the empty board, a dart has been pulled out rather than thrown.
      const g = this.gain(cur, this.empty); let same = 0;
      for (const i of d.pts) { const o = i * 3; if (Math.max(Math.abs(cur[o] - this.empty[o] * g), Math.abs(cur[o + 1] - this.empty[o + 1] * g), Math.abs(cur[o + 2] - this.empty[o + 2] * g)) < STRONG) same++; }
      this.ref = cur;
      if (same > d.pts.length * .6) { this.pulling = true; return; }
      if (this.pulling || this.darts.length >= 3) return;
      const { seg, gap } = segment(d.x, d.y); this.darts.push(d);
      this.on.dart(seg, d.x, d.y, gap < 2.5 || d.sure < .35 || d.long < 25);
    }
  }
  return { Eye, snap, homography, project, segment, cameraSpot, ANCHORS, NUMS, R };
})();
if (typeof module !== 'undefined') module.exports = DartEye;
