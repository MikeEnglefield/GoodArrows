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
  const PX = 1.2, HALF = 262, SIZE = Math.round(HALF * 2 * PX);       // pixels per mm, half-width in mm
  const ANCHORS = [[0, -170], [170, 0], [0, 170], [-170, 0]];         // outer edge of double 20, 6, 3 and 11
  const STRONG = 32, WEAK = 17, REACH = 1.5;                    // REACH: closer to a wire than this and it says so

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

  /** Find the board in a picture with no help. Returns {pts, match} or null.
      1. Red and green pixels join up into the double and treble rings, which look like ellipses.
      2. For each ellipse, try every turn and slant, and keep the one whose dark, light, red and green beds land in the right places.
      3. The pattern repeats every two numbers, so the 20 is taken to be the one nearest the top. */
  function find(px, w, h) {
    const k = Math.max(1, Math.round(Math.max(w, h) / 640)), W = Math.floor(w / k), Hh = Math.floor(h / k), N = W * Hh, img = new Float32Array(N * 3);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { // shrink by averaging
      let a = 0, b = 0, c = 0, n = 0; for (let j = 0; j < k; j += 1) for (let i = 0; i < k; i += 1) { const o = ((y * k + j) * w + x * k + i) * 4; a += px[o]; b += px[o + 1]; c += px[o + 2]; n++; }
      const o = (y * W + x) * 3; img[o] = a / n; img[o + 1] = b / n; img[o + 2] = c / n;
    }
    // tint: room lights can turn the whole picture greenish or reddish, so try correcting for each
    const look = tint => { const rings = []; for (const lvl of [.16, .1, .06]) {
      const m = new Uint8Array(N), wide = new Uint8Array(N);
      for (let i = 0; i < N; i++) { const R0 = img[i * 3], G = img[i * 3 + 1], B = img[i * 3 + 2], t = R0 + G + B + 24; if (((R0 - G) / t - tint > lvl && R0 > B * (1.15 + tint)) || ((G - R0) / t + tint > lvl * .55 && G > B * .95)) m[i] = 1; }
      for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) if (m[y * W + x]) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) wide[(y + j) * W + x + i] = 1;
      const seen = new Uint8Array(N);
      for (let s0 = 0; s0 < N; s0++) {
        if (!wide[s0] || seen[s0]) continue; const q = [s0]; seen[s0] = 1;
        for (let a = 0; a < q.length; a++) { const i = q[a], x = i % W; for (const [d, ok] of [[1, x < W - 1], [-1, x > 0], [W, i + W < N], [-W, i >= W]]) if (ok && wide[i + d] && !seen[i + d]) { seen[i + d] = 1; q.push(i + d); } }
        const pts = q.filter(i => m[i]); if (pts.length < 120) continue;
        const e = ellipse(pts, W); if (e) rings.push({ ...e, n: pts.length });
      }
    }
    return rings.sort((a, b) => b.a * b.b - a.a * a.b); };
    const at = (x, y) => { const i = (Math.round(y) * W + Math.round(x)) * 3; return x < 0 || y < 0 || x >= W - 1 || y >= Hh - 1 ? -1 : i; };
    const beds = []; for (let i = 0; i < 20; i++) for (const [rad, ring] of [[45, 0], [75, 0], [122, 0], [148, 0], [103, 1], [166, 1]]) for (const d of [-4.5, 0, 4.5]) { const a = (i * 18 + d) * Math.PI / 180; beds.push([Math.sin(a) * rad, -Math.cos(a) * rad, ring, i % 2 ? -1 : 1]); }
    // How well the beds match: +1 means perfect. Contrast is measured against the picture's own range.
    const some = beds.filter((_, i) => i % 3 === 1);                 // enough for a first look
    const rate = (M, beds) => {
      let dark = 0, light = 0, nd = 0, nl = 0, red = 0, green = 0, nr = 0, ng = 0, sd = 0, out = 0;
      for (const [x, y, ring, sign] of beds) {
        const p = project(M, x, y), i = at(p[0], p[1]); if (i < 0) { out++; continue; } const a = img[i], b = img[i + 1], c = img[i + 2];
        if (ring) { const v = (a - b) / (a + b + c + 24); if (sign > 0) { red += v; nr++; } else { green += v; ng++; } }
        else { const v = (a + b + c) / 3; sd += v * v; if (sign > 0) { dark += v; nd++; } else { light += v; nl++; } }
      }
      if (out > beds.length * .2 || !nd || !nl || !nr || !ng) return -1; const D0 = dark / nd, L0 = light / nl, mean = (dark + light) / (nd + nl), dev = Math.sqrt(Math.max(1, sd / (nd + nl) - mean * mean));
      return .6 * (L0 - D0) / (2 * Math.max(dev, 8)) + .4 * Math.min(1, (red / nr - green / ng) / .25);
    };
    const mul = (A, B) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[j + 3] + A[i * 3 + 2] * B[j + 6]); return o; };
    const pose = (e, rad, turn, sx, sy) => { // unit circle to ellipse, keeping the rim fixed while the middle slides by (sx, sy)
      const ca = Math.cos(e.t), sa = Math.sin(e.t), A = [e.a * ca, -e.b * sa, e.x, e.a * sa, e.b * ca, e.y, 0, 0, 1], b = Math.hypot(sx, sy), g = 1 / Math.sqrt(1 - b * b), c = b ? sx / b : 1, s = b ? sy / b : 0;
      const L = [1 + (g - 1) * c * c, (g - 1) * c * s, g * b * c, (g - 1) * c * s, 1 + (g - 1) * s * s, g * b * s, g * b * c, g * b * s, g], ct = Math.cos(turn), st = Math.sin(turn);
      return mul(mul(A, L), [ct / rad, -st / rad, 0, st / rad, ct / rad, 0, 0, 0, 1]);
    };
    let top = null; const kept = [];
    for (const tint of [0, -.07, .07]) { const fresh = []; for (const e of look(tint)) { if (fresh.length > 5) break; if (kept.some(q => Math.hypot(q.x - e.x, q.y - e.y) < 4 && Math.abs(q.a - e.a) < 4 && Math.abs(q.b - e.b) < 4)) continue; kept.push(e); fresh.push(e); }
    for (const e of fresh) for (const rad of [166, 103]) {
      if (top && top.v > .85) break;
      let best = { v: -1 };
      const go = (t, x, y, set = beds) => { if (x * x + y * y > .3) return; const v = rate(pose(e, rad, t, x, y), set); if (v > best.v) best = { v, t, x, y, e, rad }; };
      const span = rad === 166 ? 1 : .62;
      for (let t = 0; t < 36; t += 4) for (let x = -.36; x <= .37; x += .09) for (let y = -.36; y <= .37; y += .09) go(t * Math.PI / 180, x * span, y * span, some);
      if (best.v < .2) continue; best.v = rate(pose(e, rad, best.t, best.x, best.y), beds);
      for (let d = .05, a = 2.5; d > .003; d *= .6, a *= .6) for (let n = 0; n < 3; n++) { const c = { ...best }; if (c.v < 0) break; for (const [i, x, y] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) go(c.t + i * a * Math.PI / 180, c.x + x * d, c.y + y * d); if (best.v === c.v) break; }
      if (!top || best.v > top.v) top = best;
    }
    if (top && top.v > .7) break; }
    if (!top || top.v < .45) return null;
    let pick = null; // the 20 goes nearest the top of the picture
    for (let q = 0; q < 10; q++) { const M = pose(top.e, top.rad, top.t + q * Math.PI / 5, top.x, top.y), c = project(M, 0, 0), u = project(M, 0, -60), up = (c[1] - u[1]) / Math.hypot(u[0] - c[0], u[1] - c[1]); if (!pick || up > pick.up) pick = { up, M }; }
    const pts = ANCHORS.map(([x, y]) => project(pick.M, x, y).map(v => (v + .5) * k - .5));
    return { ...snap(pts, px, w, h), sure: top.v };
  }
  /** Least squares ellipse through a ring of pixels, dropping stragglers. Null if it isn't a tidy ring. */
  function ellipse(list, W) {
    let pts = list.map(i => [i % W, Math.floor(i / W)]), e = null; const all = pts.length;
    for (let go = 0; go < 6; go++) {
      const mx = pts.reduce((t, p) => t + p[0], 0) / pts.length, my = pts.reduce((t, p) => t + p[1], 0) / pts.length, sc = Math.sqrt(pts.reduce((t, p) => t + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / pts.length) || 1;
      const A = Array.from({ length: 5 }, () => new Float64Array(6));
      for (const p of pts) { const x = (p[0] - mx) / sc, y = (p[1] - my) / sc, v = [x * x, x * y, y * y, x, y]; for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) A[i][j] += v[i] * v[j]; A[i][5] += v[i]; } }
      for (let c = 0; c < 5; c++) { let p = c; for (let q = c + 1; q < 5; q++) if (Math.abs(A[q][c]) > Math.abs(A[p][c])) p = q; [A[c], A[p]] = [A[p], A[c]]; if (Math.abs(A[c][c]) < 1e-9) return null; for (let q = 0; q < 5; q++) if (q !== c) { const f = A[q][c] / A[c][c]; for (let j = c; j < 6; j++) A[q][j] -= f * A[c][j]; } }
      const [a, b, c, d, f] = A.map((q, i) => q[5] / q[i]), D0 = 4 * a * c - b * b; if (D0 <= 0) return null;
      const x0 = (b * f - 2 * c * d) / D0, y0 = (b * d - 2 * a * f) / D0, F = 1 + a * x0 * x0 + b * x0 * y0 + c * y0 * y0, q = Math.hypot(a - c, b), l1 = (a + c + q) / 2, l2 = (a + c - q) / 2;
      if (F / l1 <= 0 || F / l2 <= 0) return null;
      const t = .5 * Math.atan2(b, a - c) ; e = { x: x0 * sc + mx, y: y0 * sc + my, a: Math.sqrt(F / l1) * sc, b: Math.sqrt(F / l2) * sc, t };
      if (e.a < 14 || e.b < 14 || Math.max(e.a, e.b) > W) return null;
      const far = p => { const u = p[0] - e.x, v = p[1] - e.y, i = (u * Math.cos(t) + v * Math.sin(t)) / e.a, j = (v * Math.cos(t) - u * Math.sin(t)) / e.b; return Math.abs(Math.hypot(i, j) - 1); };
      const keep = pts.filter(p => far(p) < [.4, .28, .18, .12, .09, .08][go]); if (keep.length < 90 || keep.length < all * .25) return null; pts = keep;
    }
    const arcs = new Set(pts.map(p => Math.floor((Math.atan2(p[1] - e.y, p[0] - e.x) + Math.PI) * 5.7))); // must go most of the way round
    return arcs.size > 25 ? e : null;
  }

  /** Every bed within `reach` mm of a point, other than the one it is in. */
  function nearby(x, y, reach) {
    const here = segment(x, y).seg, out = new Set();
    for (let a = 0; a < 360; a += 30) out.add(segment(x + reach * Math.sin(a * Math.PI / 180), y + reach * Math.cos(a * Math.PI / 180)).seg);
    out.delete(here); return [...out];
  }

  class Eye {
    /** pts: four image points matching ANCHORS. on: {dart(seg, x, y, others), cleared(), status(text), ...}, where others lists the beds it might have been instead.
        mem is kept between visits: {nudge: [x, y] learned from corrections, tall: how far these darts stick out, in mm} */
    constructor(pts, w, h, on, wait = 16, mem = {}) {
      this.mem = mem; mem.nudge ||= [0, 0]; mem.tall ||= [];
      this.on = on; this.wait = wait;                                 // steady frames needed before it starts scoring
      this.w = w; this.h = h; this.H = homography(pts); this.spot = cameraSpot(this.H, w, h);
      const N = SIZE * SIZE, mx = new Float32Array(N), my = new Float32Array(N); let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let v = 0, i = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++, i++) {
        const [x, y] = project(this.H, u / PX - HALF, v / PX - HALF); mx[i] = x; my[i] = y;
        if (x >= 0 && y >= 0 && x < w - 1 && y < h - 1) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      }
      // Only this part of the picture is read each time.
      this.crop = { x: Math.floor(x0), y: Math.floor(y0), w: Math.min(w, Math.ceil(x1) + 2) - Math.floor(x0), h: Math.min(h, Math.ceil(y1) + 2) - Math.floor(y0) };
      const c = this.crop; this.at = new Int32Array(N); this.fx = new Uint8Array(N); this.fy = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const x = mx[i] - c.x, y = my[i] - c.y, bx = i % SIZE / PX - HALF, by = Math.floor(i / SIZE) / PX - HALF;
        if (bx * bx + by * by > 258 * 258 || mx[i] < 0 || my[i] < 0 || x < 0 || y < 0 || x >= c.w - 1 || y >= c.h - 1) { this.at[i] = -1; continue; }
        this.at[i] = (Math.floor(y) * c.w + Math.floor(x)) * 4; this.fx[i] = (x % 1) * 16; this.fy[i] = (y % 1) * 16;
      }
      this.mask = new Uint8Array(N); this.reset();
    }
    reset() { this.empty = this.ref = null; this.darts = []; this.inBoard = []; this.last = null; this.clear = 0; this.blocked = 0; this.pulling = this.stray = this.carry = false; this.steady = 0; this.busy = 0; this.quiet = 0; this.knocks = 0; this.prev = null; }

    /** Flatten one frame. px is the RGBA data of the crop. */
    flatten(px) {
      const N = SIZE * SIZE, out = new Uint8Array(N * 3), W = this.crop.w * 4;
      for (let i = 0, o = 0; i < N; i++, o += 3) {
        const a = this.at[i]; if (a < 0) continue; const fx = this.fx[i], fy = this.fy[i], gx = 16 - fx, gy = 16 - fy;
        for (let c = 0; c < 3; c++) out[o + c] = ((px[a + c] * gx + px[a + 4 + c] * fx) * gy + (px[a + W + c] * gx + px[a + W + 4 + c] * fx) * fy) >> 8;
      }
      return out;
    }
    /** Overall change in each colour between two frames, so auto exposure and white balance don't look like a dart. */
    gain(cur, base) {
      return [0, 1, 2].map(c => {
        const q = []; for (let i = c; i < cur.length; i += 303) if (base[i] > 45 && base[i] < 235 && cur[i] < 250) q.push(cur[i] / base[i]);
        q.sort((a, b) => a - b); return q.length > 50 ? Math.min(1.8, Math.max(.55, q[q.length >> 1])) : 1;
      });
    }
    /** Mark changed pixels: 2 definite, 1 faint, 3 shadow. A pixel only counts if it matches nothing right next to it, which hides small camera shake. */
    compare(cur, base) {
      const m = this.mask, [g, g1, g2] = this.gain(cur, base), N = SIZE * SIZE; m.fill(0); let strong = 0;
      const near = [-SIZE - 1, -SIZE, -SIZE + 1, -1, 1, SIZE - 1, SIZE, SIZE + 1].map(k => k * 3);
      const gap = (o, b) => Math.max(Math.abs(cur[o] - base[b] * g), Math.abs(cur[o + 1] - base[b + 1] * g1), Math.abs(cur[o + 2] - base[b + 2] * g2));
      for (let i = SIZE; i < N - SIZE; i++) {
        if (this.at[i] < 0) continue; const o = i * 3; let d = gap(o, o); if (d < WEAK) continue;
        for (const k of near) { const e = gap(o, o + k); if (e < d) { d = e; if (d < WEAK) break; } }
        if (d < WEAK) continue; m[i] = 1; if (d < STRONG) continue;
        // A shadow darkens every colour by the same proportion, and light coming back does the reverse.
        const a = (cur[o] + 4) / (base[o] * g + 4), b = (cur[o + 1] + 4) / (base[o + 1] * g1 + 4), c = (cur[o + 2] + 4) / (base[o + 2] * g2 + 4), lo = Math.min(a, b, c), hi = Math.max(a, b, c);
        if (((hi < .95 && lo > .4) || (lo > 1.05 && hi < 1.8)) && hi - lo < .05 + 5 / (Math.min(base[o], base[o + 1], base[o + 2]) + 12)) { m[i] = 3; continue; }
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
        ({ x, y, u, v } = q); const r = run(x, y, u, v, 1.6 * PX, 4); lo = r.lo; hi = Math.max(r.hi, run(x, y, u, v, 1.6 * PX, 12).hi);
      }
      const hit = s => { for (let k = -1.2; k <= 1.2; k += .6) { const a = Math.round(x + u * s - v * k), b = Math.round(y + v * s + u * k); if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && this.mask[b * SIZE + a] === 2) return true; } return false; };
      const trace = (from, most) => { let e = from, gap = 0; for (let s = from; gap < most * PX; s -= .5) if (hit(s)) { e = s; gap = 0; } else gap += .5; return e; };
      let end = trace(lo + 4 * PX, 6);
      // A dark band or another dart can split the shape. Carry on past a break if there's a good length of dart beyond it.
      for (let again = true, k = 0; again && k < 4; k++) {
        again = false;
        for (let s = end - 5 * PX; s > end - 26 * PX; s -= .5) if (hit(s)) { const e = trace(s, 4); if (s - e > 11 * PX) { end = e; again = true; break; } s = e; }
      }
      // A dart changes one place. If most of the change is elsewhere, the phone or board has been knocked.
      let away = 0; for (let k = 0; k < n; k++) if (Math.abs((Y[k] - y) * u - (X[k] - x) * v) > 28 * PX) away++;
      if (away > n * .65 && away > 200) return { knock: true };
      const tidy = away < n * .25;
      let wide = 0, m = 0; for (let k = 0; k < n; k++) { const a = X[k] - x, b = Y[k] - y, t = a * u + b * v; if (t > lo && t < lo + 28 * PX && Math.abs(b * u - a * v) < 40 * PX) { wide += Math.abs(b * u - a * v); m++; } }
      if (m && wide / m > 13 * PX) return null;                       // a hand or an arm
      end += .7 * PX;                                                 // blur makes the tip look slightly long
      return { x: (x + u * end) / PX - HALF, y: (y + v * end) / PX - HALF, long: (hi - end) / PX, sure: top.sure, tidy, pts, u, v, fx: (x + u * hi) / PX - HALF, fy: (y + v * hi) / PX - HALF };
    }

    /** Average of the last few frames, which cancels out most of the camera's grain. */
    blend(frames) { const n = frames.length, out = new Uint8Array(frames[0].length); for (let i = 0; i < out.length; i++) { let t = 0; for (const f of frames) t += f[i]; out[i] = t / n + .5; } return out; }
    /** How long a dart whose tip is here should look, going by the darts seen so far. 0 if not known yet. */
    looks(x, y) { const t = this.mem.tall; if (t.length < 4) return 0; const h = [...t].sort((a, b) => a - b)[t.length >> 1], d = Math.hypot(x - this.spot.x, y - this.spot.y); return h < this.spot.z * .8 ? d * h / (this.spot.z - h) : 0; }
    /** Remember what a dart looks like, so we can tell when it has been pulled out. */
    keep(d, cur) { const look = new Uint8Array(d.pts.length * 3); d.pts.forEach((i, k) => { for (let c = 0; c < 3; c++) look[k * 3 + c] = cur[i * 3 + c]; }); this.inBoard.push({ pts: d.pts, look }); }
    /** Have all the darts gone? Each spot where one was should look more like bare board than like the dart.
        The rest of the picture doesn't have to match: pulling darts nudges the board, leaves holes and changes the light. */
    gone(cur, empty = this.empty, darts = this.inBoard) {
      if (!darts.length) return false; const g = this.gain(cur, empty);
      return darts.every(({ pts, look }) => {
        let bare = 0, n = 0;
        pts.forEach((i, k) => {
          let a = 0, b = 0, apart = 0; for (let c = 0; c < 3; c++) { const e = empty[i * 3 + c] * g[c], l = look[k * 3 + c] * g[c], v = cur[i * 3 + c]; a = Math.max(a, Math.abs(v - e)); b = Math.max(b, Math.abs(v - l)); apart = Math.max(apart, Math.abs(e - l)); }
          if (apart < STRONG) return; n++; if (a < b && a < 60) bare++;
        });
        return n < 15 || bare > n * .6;
      });
    }
    /** Carry the darts over from another Eye after lining up again. */
    adopt(old) { if (old && old.inBoard.length) this.old = { darts: old.darts, inBoard: old.inBoard, empty: old.empty }; }

    /** Start a fresh visit from this frame. */
    wipe(cur) { this.darts = []; this.inBoard = []; this.pulling = this.stray = this.carry = false; this.clear = this.busy = 0; this.last = null; this.empty = this.ref = cur; this.on.cleared(); }

    /** Give it one frame. Calls back when a dart lands or the board is cleared. */
    see(px) {
      const cur = this.flatten(px), area = SIZE * SIZE, prev = this.prev; this.prev = cur; if (!prev) return;
      this.film = [...(this.film || []).slice(-2), cur];
      const moved = this.compare(cur, prev);

      // Before the first throw: wait until nothing has moved for a while, so nobody is mistaken for a dart.
      if (!this.empty) {
        this.steady = moved < 60 ? this.steady + 1 : 0;
        if (this.steady >= this.wait) {
          this.empty = this.ref = cur; this.steady = 0; const o = this.old; this.old = null;
          if (o && this.gone(cur, o.empty, o.inBoard)) return this.on.cleared();
          if (o) { this.darts = o.darts; this.inBoard = o.inBoard; this.empty = o.empty; }
          this.on.ready(!!o);
        } else this.on.status('Step back. I’ll say when I’m ready.');
        return;
      }

      // Someone at the board: a big part of the view is changing. Score nothing until it has been calm for a second or so.
      if (moved > area * .027) { this.busy = 8; this.last = null; }
      if (this.inBoard.length) {
        this.clear = moved < 150 && this.gone(cur) ? this.clear + 1 : 0;
        if (this.clear >= 4) return this.wipe(cur);
      }
      const changed = this.compare(cur, this.ref);
      if (changed > area * .046) {
        this.last = null; this.busy = Math.max(this.busy, 8);
        if (moved < 60) { if (++this.blocked % 14 === 0) this.on.moved(); } else this.blocked = 0;  // still, but all different: has the phone been knocked?
        return;
      }
      this.blocked = 0;
      if (this.busy) {
        if (moved > 60 || --this.busy) return;
        // Calm again. Whatever is different now is not a dart that was just thrown.
        this.ref = cur; if (!this.inBoard.length) { if (this.carry) return this.wipe(cur); this.empty = cur; this.pulling = false; }
        return;
      }
      if (changed < 40) { this.last = null; if (++this.quiet > 20) { this.quiet = 0; this.ref = this.blend(this.film); if (!this.inBoard.length && !this.pulling) this.empty = cur; } return; } // follow slow changes in the light
      this.quiet = 0;
      const d = moved > area * .0077 ? null : this.findDart();
      if (d && d.knock) { this.last = null; if (++this.knocks >= 3) { this.knocks = 0; this.on.moved(); } return; }
      this.knocks = 0;
      // It has landed when three of the last six looks agree. One bad frame doesn't spoil it, and a passing hand never agrees with itself.
      const reads = this.last || []; reads.push(d); if (reads.length > 6) reads.shift(); this.last = reads; if (!d) return;
      const near = q => Math.hypot(q.x - this.spot.x, q.y - this.spot.y), alike = reads.filter(q => q && Math.hypot(q.x - d.x, q.y - d.y) < 5);
      if (alike.length < 3) return;
      // Read it once more from a cleaner, averaged picture.
      this.compare(this.blend(this.film), this.ref); const e = this.findDart(), first = alike.sort((a, b) => near(a) - near(b))[0];
      if (e && !e.knock && Math.hypot(e.x - first.x, e.y - first.y) < 5) Object.assign(d, e); else { d.x = first.x; d.y = first.y; }
      this.last = null;
      // If those pixels now match the empty board, a dart has been pulled out rather than thrown.
      const g = this.gain(cur, this.empty); let back = 0;
      for (const i of d.pts) { const o = i * 3; if (Math.max(Math.abs(cur[o] - this.empty[o] * g[0]), Math.abs(cur[o + 1] - this.empty[o + 1] * g[1]), Math.abs(cur[o + 2] - this.empty[o + 2] * g[2])) < STRONG) back++; }
      this.ref = cur;
      if (back > d.pts.length * .6) { this.pulling = true; return; }
      if (this.pulling || this.darts.length >= 3) return;
      let x = d.x + this.mem.nudge[0], y = d.y + this.mem.nudge[1], reach = REACH;
      // Is the point tucked behind a dart that was already there? If so the dart looks too short, or its "tip" touches the other one.
      const touching = this.inBoard.some(b => b.pts.some(i => Math.hypot(i % SIZE / PX - HALF - d.x, Math.floor(i / SIZE) / PX - HALF - d.y) < 6)), full = this.looks(d.x, d.y);
      const hidden = touching && (full ? d.long < full * .82 : segment(x, y).seg === 'M' || d.long < 60), cut = Math.hypot(d.fx, d.fy) > 248;
      // A dart in the black has to look like a whole dart on its own. Anything less is a person, a shadow or a nudge.
      if (!hidden && segment(x, y).seg === 'M' && !((d.tidy || d.pts.length < 900) && d.sure > .35 && d.pts.length > 90 && d.long > 18)) return;
      this.keep(d, cur);
      if (hidden) {
        if (!full || cut) { this.stray = true; this.on.stray(); return; }
        // Work back from the flight, which we can see, using the length of the other darts.
        for (let k = 0, t = full; k < 6; k++) { x = d.fx - d.u * t; y = d.fy - d.v * t; t = this.looks(x, y); }
        reach = 6;
      } else if (!cut && !touching && d.long > 40) { // a clean look at a whole dart: learn its length
        const far = Math.hypot(d.x - this.spot.x, d.y - this.spot.y); if (far > 60) { this.mem.tall.push(this.spot.z * d.long / (far + d.long)); if (this.mem.tall.length > 15) this.mem.tall.shift(); }
      }
      if (d.sure < .35 || (!cut && d.long < 25)) reach = Math.max(reach, 4);
      this.darts.push(d);
      this.on.dart(segment(x, y).seg, x, y, nearby(x, y, reach));
    }
  }
  return { Eye, snap, find, nearby, homography, project, segment, cameraSpot, ANCHORS, NUMS, R };
})();
if (typeof module !== 'undefined') module.exports = DartEye;
