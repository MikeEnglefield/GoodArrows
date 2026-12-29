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
  // The rules give 8 mm beds measured inside the wires, so what scores as a treble or double is a touch wider. Measured on a real board.
  const BED = { t0: 98.4, t1: 107.4, d0: 161, d1: 170.6 };
  const PX = 1.2, HALF = 320, SIZE = Math.round(HALF * 2 * PX);       // pixels per mm, half-width in mm
  const ANCHORS = [[0, -170], [170, 0], [0, 170], [-170, 0]];         // outer edge of double 20, 6, 3 and 11
  const EDGE = HALF - 4;                                              // nothing further out than this is looked at
  // Finding the very end of the point: LOW and TIMES say how much difference counts as dart, GAPS how long a break (mm) ends it,
  // HALVE and OUT say where in the blur the end is. Tuned on real darts photographed from the side.
  const LOW = 9, TIMES = 3, GAPS = 1.5, HALVE = .5, OUT = -.6;
  const RIM = 228;                                                    // edge of the board itself, in mm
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
  /** The other way round: camera pixels to board mm. */
  const invert = h => { const [a, b, c, d, e, f, g, i, j] = h, A = e * j - f * i, B = f * g - d * j, C = d * i - e * g, t = 1 / (a * A + b * B + c * C); return [A, c * i - b * j, b * f - c * e, B, a * j - c * g, c * d - a * f, C, b * g - a * i, a * e - b * d].map(v => v * t); };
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
    const { t0, t1, d0, d1 } = BED, rings = [R.bull, R.outer, t0, t1, d0, d1]; let gap = Math.min(...rings.map(k => Math.abs(k - r)));
    if (r > R.outer && r < d1) { const e = deg % 18; gap = Math.min(gap, r * Math.sin(Math.min(e, 18 - e) * Math.PI / 180)); }
    const seg = r <= R.bull ? 'D25' : r <= R.outer ? 'S25' : r > d1 ? 'M' : (r >= d0 ? 'D' : r >= t0 && r <= t1 ? 'T' : 'S') + n;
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

  /** How far a small grey picture has shifted since another one, in its own pixels. Used to tell when a tripod has stopped swaying. */
  function sway(cur, base, w, h) {
    const T = 24, xs = [], ys = [];
    for (let ty = 1; ty + T < h; ty += T) for (let tx = 1; tx + T < w; tx += T) {
      let a = 0, b = 0, c = 0, p = 0, q = 0;
      for (let y = ty; y < ty + T; y++) for (let x = tx; x < tx + T; x++) { const i = y * w + x, gx = (base[i + 1] - base[i - 1]) / 2, gy = (base[i + w] - base[i - w]) / 2, d = base[i] - cur[i]; a += gx * gx; b += gx * gy; c += gy * gy; p += gx * d; q += gy * d; }
      const D = a * c - b * b; if (a + c < 6000 || D < .02 * (a + c) ** 2) continue; xs.push((c * p - b * q) / D); ys.push((a * q - b * p) / D);
    }
    if (xs.length < 5) return 0; const mid = l => l.sort((m, n) => m - n)[l.length >> 1]; return Math.hypot(mid(xs), mid(ys));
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
        if (bx * bx + by * by > EDGE * EDGE || mx[i] < 0 || my[i] < 0 || x < 0 || y < 0 || x >= c.w - 1 || y >= c.h - 1) { this.at[i] = -1; continue; }
        this.at[i] = (Math.floor(y) * c.w + Math.floor(x)) * 4; this.fx[i] = (x % 1) * 16; this.fy[i] = (y % 1) * 16;
      }
      this.mask = new Uint8Array(N); this.cover = new Uint8Array(N); this.reset();
    }
    /** Where the darts already in the board are, slightly thickened. */
    covers() { this.cover.fill(0); for (const b of this.inBoard) for (const i of b.pts) for (const o of [0, 1, -1, SIZE, -SIZE, 2, -2]) if (this.cover[i + o] !== undefined) this.cover[i + o] = 1; }
    reset() { this.empty = this.ref = null; this.darts = []; this.inBoard = []; this.last = null; this.clear = 0; this.blocked = 0; this.pulling = this.stray = this.carry = false; this.idle = 0; this.steady = this.waited = this.sway = this.off = 0; this.rest = null; this.busy = 0; this.quiet = 0; this.knocks = 0; this.prev = null; }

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
      let pts = [].concat(...all); const n = pts.length, X = new Float32Array(n), Y = new Float32Array(n);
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
        const r = run(X[a], Y[a], u, v, 1.6 * PX, 7), rank = r.best * (.35 + .65 * d); if (!top || rank > top.rank) top = { ...r, rank, x: X[a], y: Y[a], u, v, sure: d };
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
      const over = s => { const a = Math.round(x + u * s), b = Math.round(y + v * s); return a >= 0 && b >= 0 && a < SIZE && b < SIZE && this.cover[b * SIZE + a] > 0; };
      let end = trace(lo + 4 * PX, 6);
      // A dark band or another dart can split the shape. Carry on past a break if there's a good length of dart beyond it.
      for (let again = true, k = 0; again && k < 4; k++) {
        again = false;
        for (let s = end - 5 * PX, most = end - 26 * PX; s > most; s -= .5) if (!hit(s)) { if (over(s) && most > end - 95 * PX) most -= .5; } else { const e = trace(s, 4); if (s - e > 11 * PX) { end = e; again = true; break; } s = e; }
      }
      // If it carried on past a break, the angle came from the far end. Fit it again to this end and look once more.
      if (end < lo - 16 * PX) for (let k = 0; k < 2; k++) {
        const half = pts.filter((_, i) => { const a = X[i] - x, b = Y[i] - y, t = a * u + b * v; return Math.abs(b * u - a * v) < 5 * PX && t > end - 8 * PX && t < end + 50 * PX; });
        if (half.length < 20) break; const q = this.axis(half); if (q.u * u + q.v * v < 0) { q.u = -q.u; q.v = -q.v; } if (q.u * u + q.v * v < .985) break;
        const t = (x + u * end - q.x) * q.u + (y + v * end - q.y) * q.v, w = (x + u * hi - q.x) * q.u + (y + v * hi - q.y) * q.v; ({ x, y, u, v } = q); hi = w; end = trace(t + 6 * PX, 6);
      }
      // A dart changes one place. If most of the change is elsewhere, the phone or board has been knocked.
      // The surround isn't part of the board and can shift on its own, so changes out there that aren't near the dart don't count.
      let away = 0; const mine = pts.filter((_, k) => { const far = Math.abs((Y[k] - y) * u - (X[k] - x) * v) > 28 * PX, out = Math.hypot(X[k] / PX - HALF, Y[k] / PX - HALF) > RIM; if (far && !out) away++; return !(far && out); }); if (mine.length > 40) pts = mine;
      if (away > n * .65 && away > 200) return { knock: true };
      const tidy = away < n * .25;
      let wide = 0, m = 0; for (let k = 0; k < n; k++) { const a = X[k] - x, b = Y[k] - y, t = a * u + b * v; if (t > lo && t < lo + 28 * PX && Math.abs(b * u - a * v) < 40 * PX && (Math.abs(b * u - a * v) < 28 * PX || Math.hypot(X[k] / PX - HALF, Y[k] / PX - HALF) < RIM)) { wide += Math.abs(b * u - a * v); m++; } }
      if (m && wide / m > 13 * PX) return null;                       // a hand or an arm
      end += .7 * PX;                                                 // blur makes the tip look slightly long
      return { x: (x + u * end) / PX - HALF, y: (y + v * end) / PX - HALF, long: (hi - end) / PX, sure: top.sure, tidy, pts, u, v, fx: (x + u * hi) / PX - HALF, fy: (y + v * hi) / PX - HALF };
    }

    /** How far the whole board has shifted between two flattened frames, in mm. Takes the middle answer from lots of patches, so a dart or an arm doesn't throw it. */
    drift(cur, base) {
      const T = 40, xs = [], ys = [], lo = Math.floor((HALF - 175) * PX), hi = Math.floor((HALF + 175) * PX);
      for (let ty = lo; ty < hi; ty += T) for (let tx = lo; tx < hi; tx += T) {
        let a = 0, b = 0, c = 0, p = 0, q = 0;
        for (let y = ty; y < ty + T; y += 2) for (let x = tx; x < tx + T; x += 2) { const i = (y * SIZE + x) * 3 + 1, gx = (base[i + 3] - base[i - 3]) / 2, gy = (base[i + SIZE * 3] - base[i - SIZE * 3]) / 2, d = base[i] - cur[i]; a += gx * gx; b += gx * gy; c += gy * gy; p += gx * d; q += gy * d; }
        const D = a * c - b * b; if (a + c < 4000 || D < .02 * (a + c) ** 2) continue; xs.push((c * p - b * q) / D); ys.push((a * q - b * p) / D);
      }
      if (xs.length < 8) return 0; const mid = l => l.sort((m, n) => m - n)[l.length >> 1]; return Math.hypot(mid(xs), mid(ys)) / PX;
    }
    /** Is there a dart in the board when it should be empty? Checked against how the bare board looked last time. */
    leftIn(cur) { if (!this.bare) return false; this.compare(cur, this.bare); const d = this.findDart(); return !!d && !d.knock && d.tidy && d.sure > .85 && d.long > 90 && d.pts.length > 300; }
    /** How far one full-size picture has slid from another near a spot, in camera pixels. Pixels that changed a lot (a dart) have little say. */
    slide(px, base, X, Y, skip) {
      const W = this.crop.w, Hh = this.crop.h, spots = [];
      for (let y = Math.max(4, Math.round(Y) - 64); y < Math.min(Hh - 5, Y + 64); y += 3) for (let x = Math.max(4, Math.round(X) - 64); x < Math.min(W - 5, X + 64); x += 3) if (!skip || !skip(x, y)) spots.push((y * W + x) * 4);
      const cost = (dx, dy) => { const a = Math.floor(dx), b = Math.floor(dy), f = dx - a, g = dy - b, o = (b * W + a) * 4; let t = 0;
        for (const i of spots) { const j = i + o + 1; t += Math.min(40, Math.abs(px[i + 1] - ((base[j] * (1 - f) + base[j + 4] * f) * (1 - g) + (base[j + W * 4] * (1 - f) + base[j + W * 4 + 4] * f) * g))); } return t; };
      let best = { x: 0, y: 0, t: cost(0, 0) }; const zero = best.t;
      for (let step = 1; step > .1; step /= 2) for (let again = 0, better = true; better && again < 5; again++) { better = false; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = best.x + i * step, y = best.y + j * step; if (Math.abs(x) > 4 || Math.abs(y) > 4) continue; const t = cost(x, y); if (t < best.t * .995) { best = { x, y, t }; better = true; } } }
      return best.t < zero * .93 ? best : { x: 0, y: 0 };
    }
    /** The point is thin and often much the same colour as the board, so the flattened picture stops short of the end of it, or runs past it.
        Find the end properly in the full-size picture: follow the line of the dart until there's no difference from the board behind it. */
    point(d, px, base, home) {
      const c = this.crop, W = c.w, Hh = c.h, H = this.H, a = project(H, d.x, d.y), b = project(H, d.x + d.u * 30, d.y + d.v * 30); let u = a[0] - b[0], v = a[1] - b[1]; const l = Math.hypot(u, v), mm = l / 30; u /= l; v /= l;
      const X = a[0] - c.x, Y = a[1] - c.y; if (X < 12 || Y < 12 || X > W - 12 || Y > Hh - 12) return null;
      const off = (x, y) => Math.abs((y - Y) * u - (x - X) * v), m = this.slide(px, base, X, Y, (x, y) => off(x, y) < 9 && (x - X) * u + (y - Y) * v < 24);
      const f = m.x - Math.floor(m.x), g = m.y - Math.floor(m.y), o = (Math.floor(m.y) * W + Math.floor(m.x)) * 4;
      const under = i => { const j = i + o; return (base[j] * (1 - f) + base[j + 4] * f) * (1 - g) + (base[j + W * 4] * (1 - f) + base[j + W * 4 + 4] * f) * g; };
      // Colour and light may have shifted since, so match this patch first.
      const k = [0, 1, 2].map(q => { let s = 0, t = 0; for (let y = Math.max(5, Math.round(Y) - 40); y < Math.min(Hh - 6, Y + 40); y += 4) for (let x = Math.max(5, Math.round(X) - 40); x < Math.min(W - 6, X + 40); x += 4) if (off(x, y) > 14) { const i = (y * W + x) * 4 + q; s += px[i]; t += under(i); } return t ? Math.min(1.4, Math.max(.7, s / t)) : 1; });
      const memo = new Map(), diff = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 6 || y < 6 || x > W - 7 || y > Hh - 7) return 0; const i = (y * W + x) * 4; if (memo.has(i)) return memo.get(i);
        const p = [0, 1, 2].map(q => px[i + q]), e = [0, 1, 2].map(q => under(i + q) * k[q]), r = p.map((n, q) => (n + 5) / (e[q] + 5)), lo = Math.min(...r), hi = Math.max(...r); let t = Math.max(...p.map((n, q) => Math.abs(n - e[q])));
        if (hi < 1.02 && lo > .55 && hi - lo < .09) t = 0;                                           // the dart's shadow, not the dart
        memo.set(i, t); return t; };
      // What ordinary board looks like in this picture, just beyond and beside the point.
      const calm = []; for (let s = -10; s < 40; s += 2) for (const w of [-12, -10, -8, 8, 10, 12]) calm.push(diff(X + u * s - v * w, Y + v * s + u * w)); calm.sort((p, q) => p - q); const noise = calm[Math.floor(calm.length * .7)];
      const need = Math.max(LOW, Math.min(30, noise * TIMES)), row = (s, w) => { let t = 0; for (const e of [-1, 0, 1]) for (const n of [-.8, 0, .8]) t += diff(X + u * (s + e) - v * (w + n), Y + v * (s + e) + u * (w + n)); return t / 9; };
      // Track the line sideways as it goes, since the first guess at the angle can be slightly out.
      const seen = []; let side = 0, end = null, at = 0, miss = 0; const from = -14 * mm, most = 16 * mm;
      for (let s = from; s < most && (s < 0 || miss < GAPS * mm); s += .5) { let top = -1, w0 = side; for (const w of s < from + 4 ? [-3, -2, -1, 0, 1, 2, 3] : [-1, -.5, 0, .5, 1]) { const r = row(s, side + w) - Math.abs(w) * .8; if (r > top) { top = r; w0 = side + w; } }
        seen.push([s, top]); if (top > need) { side += (w0 - side) * (s < from + 4 ? 1 : .4); end = s; at = side; miss = 0; } else if (end !== null || s > 0) miss += .5; }
      if (end === null || end < -5 * mm) return null;                                                // lost it, so keep the first estimate
      // Blur spreads the end out, so call it where the difference has fallen to half of what it was just before.
      const near = seen.filter(q => q[0] <= end && q[0] > end - 3 * mm), half = Math.max(...near.map(q => q[1])) * HALVE; while (near.length > 1 && near.at(-1)[1] < half) near.pop(); end = near.at(-1)[0];
      end += OUT; const h = home === base ? m : this.slide(px, home, X, Y, (x, y) => off(x, y) < 9 && (x - X) * u + (y - Y) * v < 24);
      const B = this.back ||= invert(H), q = project(B, X + u * end - v * at + c.x + h.x, Y + v * end + u * at + c.y + h.y); q.need = need; q.end = end / mm; return q;
    }
    /** Average of the last few frames, which cancels out most of the camera's grain. */
    blend(frames) { const n = frames.length, out = new Uint8Array(frames[0].length); for (let i = 0; i < out.length; i++) { let t = 0; for (const f of frames) t += f[i]; out[i] = t / n + .5; } return out; }
    /** How long a dart whose tip is here should look, going by the darts seen so far. 0 if not known yet. */
    looks(x, y) { const t = this.mem.tall; if (t.length < 4) return 0; const h = [...t].sort((a, b) => a - b)[t.length >> 1], d = Math.hypot(x - this.spot.x, y - this.spot.y); return h < this.spot.z * .8 ? d * h / (this.spot.z - h) : 0; }
    /** Does it vanish behind a dart that was already there? Then it runs alongside that dart for a bit before it goes, and its point is somewhere further along,
        out of sight. Returns how far it could carry on (mm), or 0 if what we see is the real end. */
    behind(d) {
      const covered = (s, w) => { const x = Math.round((d.x - d.u * s - d.v * w + HALF) * PX), y = Math.round((d.y - d.v * s + d.u * w + HALF) * PX); return x >= 0 && y >= 0 && x < SIZE && y < SIZE && this.cover[y * SIZE + x] > 0; };
      let run = 0, gap = 0, side = 0; for (let s = 1; s < 90 && gap < 6; s++) if (covered(s, 0) || covered(s, 1.5) || covered(s, -1.5)) { run = s; gap = 0; } else gap++;
      for (const s of [-3, -6, -9, -12]) for (let w = -6; w <= 6; w++) if (covered(s, w)) side++;
      return run >= 20 && side >= 18 ? run : 0;
    }
    /** Does the flight run off the part we can see? Then we can't judge its length. */
    edge(d) { for (let k = -2; k <= 14; k += 4) for (const w of [-8, 0, 8]) { const x = Math.round((d.fx + d.u * k - d.v * w + HALF) * PX), y = Math.round((d.fy + d.v * k + d.u * w + HALF) * PX); if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || this.at[y * SIZE + x] < 0) return true; } return false; }
    /** Remember what a dart looks like, so we can tell when it has been pulled out. */
    keep(d, cur) { const look = new Uint8Array(d.pts.length * 3); d.pts.forEach((i, k) => { for (let c = 0; c < 3; c++) look[k * 3 + c] = cur[i * 3 + c]; }); this.inBoard.push({ pts: d.pts, look, x: d.x, y: d.y, u: d.u, v: d.v }); this.covers(); }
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
    adopt(old) { if (!old) return this; this.bare = old.bare; if (old.inBoard.length) this.old = { darts: old.darts, inBoard: old.inBoard, empty: old.empty }; else if (old.old) this.old = old.old; return this; }

    /** Start a fresh visit from this frame. */
    wipe(cur) { if (this.inBoard.length) this.bare = this.empty; this.darts = []; this.inBoard = []; this.cover.fill(0); this.pulling = this.stray = this.carry = false; this.clear = this.busy = 0; this.last = null; this.empty = this.ref = cur; this.raw = this.home = this.now; this.on.cleared(); }

    /** Give it one frame. Calls back when a dart lands or the board is cleared. */
    see(px) {
      this.now = px; const cur = this.flatten(px), area = SIZE * SIZE, prev = this.prev; this.prev = cur; if (!prev) return;
      this.film = [...(this.film || []).slice(-2), cur];
      const moved = this.compare(cur, prev);

      // Before the first throw: wait until nothing has moved for a while, so nobody is mistaken for a dart.
      if (!this.empty) {
        // A tap on the phone sets a tripod swaying. That's too gentle for the check above, so measure how far the board drifts too.
        this.waited++; const drift = this.rest ? this.drift(cur, this.rest) : 9, slid = drift > (this.waited > 100 ? 1.2 : .6); this.off = this.off * .7 + slid;          // one odd frame is forgiven, two close together aren't
        const calm = moved < 60 && this.off < 1.2 && this.rest; if (!calm) { this.steady = this.off = 0; this.rest = cur; } else if (!slid) this.steady++;
        if (this.steady >= this.wait && this.waited < 200 && !this.old && this.leftIn(cur)) { this.steady -= 4; this.left = true; return this.on.status('There’s still a dart in the board.'); }
        if (this.steady >= this.wait && this.old && !this.aimed) { this.aimed = true; if (this.on.check?.()) return; }   // line up before asking whether the darts have gone
        if (this.steady >= this.wait) {
          this.empty = this.ref = cur; this.raw = this.home = px; this.steady = 0; const o = this.old; this.old = null;
          if (o && this.gone(cur, o.empty, o.inBoard)) return this.on.cleared();
          if (o) { this.darts = o.darts; this.inBoard = o.inBoard; this.empty = o.empty; this.covers(); }
          this.on.ready(!!o);
        } else if (!this.left || !calm) { this.left = false; this.on.status(moved < 60 && this.waited > 6 && !calm ? 'Waiting for the phone to stop moving.' : 'Step back. I’ll say when I’m ready.'); }
        return;
      }

      // Someone at the board: a big part of the view is changing. Score nothing until it has been calm for a second or so.
      if (moved > area * .027) { this.busy = 8; this.last = null; }
      if (this.inBoard.length) {
        this.clear = moved < 150 && this.gone(cur) ? this.clear + 1 : 0;
        if (this.clear >= 4) return this.wipe(cur);
        // Every few calm seconds, check the board hasn't shifted in the picture. If it has, empty never looks empty.
        this.idle = moved < 150 ? this.idle + 1 : 0; if (this.idle >= 20) { this.idle = 0; if (this.on.check?.()) return; }
      }
      // Still swaying, perhaps from a tap to fix a score. Wait for it to settle before reading anything.
      if (moved < area * .0077 && this.sway < 40 && this.drift(cur, prev) > .9) { this.sway++; this.last = null; return; }
      this.sway = Math.max(0, this.sway - .5);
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
        this.ref = cur; this.raw = px; if (!this.inBoard.length) { if (this.carry) return this.wipe(cur); this.empty = cur; this.home = px; this.pulling = false; }
        return;
      }
      if (changed < 40) { this.last = null; if (++this.quiet > 20) { this.quiet = 0; this.ref = this.blend(this.film); this.raw = px; if (!this.inBoard.length && !this.pulling) { this.empty = cur; this.home = px; } } return; } // follow slow changes in the light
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
      { const q = this.point(d, px, this.raw, this.home); if (q) { const m = (d.x - q[0]) * d.u + (d.y - q[1]) * d.v; d.long += m; d.x = q[0]; d.y = q[1]; } }
      // If those pixels now match the empty board, a dart has been pulled out rather than thrown.
      const g = this.gain(cur, this.empty); let back = 0;
      for (const i of d.pts) { const o = i * 3; if (Math.max(Math.abs(cur[o] - this.empty[o] * g[0]), Math.abs(cur[o + 1] - this.empty[o + 1] * g[1]), Math.abs(cur[o + 2] - this.empty[o + 2] * g[2])) < STRONG) back++; }
      this.ref = cur; this.raw = px;
      if (back > d.pts.length * .6) { this.pulling = true; return; }
      if (this.pulling || this.darts.length >= 3) return;
      let x = d.x + this.mem.nudge[0], y = d.y + this.mem.nudge[1], reach = REACH;
      // Is the point tucked behind a dart that was already there? If so the dart looks too short, or its "tip" touches the other one.
      const touching = this.inBoard.some(b => b.pts.some(i => Math.hypot(i % SIZE / PX - HALF - d.x, Math.floor(i / SIZE) / PX - HALF - d.y) < 6)), full = this.looks(d.x, d.y);
      const hidden = touching && (full ? d.long < full * .82 : segment(x, y).seg === 'M' || d.long < 60), cut = this.edge(d);
      const more = hidden ? 0 : Math.min(45, this.behind(d));
      if (more) { // take a middling guess and offer every bed it could have reached
        const at = s => segment(x - d.u * s, y - d.v * s).seg, s = Math.min(25, more * .6), beds = []; for (let k = 0; k <= more; k++) for (const q of [s + k, s - k]) if (q >= 0 && q <= more && !beds.includes(at(q))) beds.push(at(q));
        this.keep(d, cur); this.darts.push(d); return this.on.dart(beds[0], x - d.u * s, y - d.v * s, beds.slice(1));
      }
      // A dart in the black has to look like a whole dart on its own. Anything less is a person, a shadow or a nudge.
      if (!hidden && segment(x, y).seg === 'M' && !((d.tidy || d.pts.length < 900) && d.sure > .35 && d.pts.length > 90 && d.long > 18)) return;
      this.keep(d, cur);
      if (hidden) {
        // Lying along another dart, so the point can't be far from that one's.
        const by = this.inBoard.slice(0, -1).filter(b => b.u * d.u + b.v * d.v > .97 && Math.abs((b.y - d.y) * d.u - (b.x - d.x) * d.v) < 14 && Math.hypot(b.x - d.x, b.y - d.y) < 95 && (d.x - b.x) * d.u + (d.y - b.y) * d.v > 0).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0];
        if ((!full || cut) && !by) { this.stray = true; this.on.stray(); return; }
        if (!full || cut) { const t = (d.x - by.x) * d.u + (d.y - by.y) * d.v; x = d.x - d.u * t; y = d.y - d.v * t; this.darts.push(d); return this.on.dart(segment(x, y).seg, x, y, nearby(x, y, 7)); }
        // Work back from the flight, which we can see, using the length of the other darts.
        for (let k = 0, t = full; k < 6; k++) { x = d.fx - d.u * t; y = d.fy - d.v * t; t = this.looks(x, y); }
        reach = 6;
      } else if (!cut && !touching && d.tidy && d.sure > .85 && d.long > 100) { // a clean look at a whole dart: learn its length
        const far = Math.hypot(d.x - this.spot.x, d.y - this.spot.y); if (far > 60) { this.mem.tall.push(this.spot.z * d.long / (far + d.long)); if (this.mem.tall.length > 15) this.mem.tall.shift(); }
      }
      if (d.sure < .35 || (!cut && d.long < 25)) reach = Math.max(reach, 4);
      this.darts.push(d);
      this.on.dart(segment(x, y).seg, x, y, nearby(x, y, reach));
    }
  }
  return { Eye, snap, find, sway, nearby, homography, project, segment, cameraSpot, ANCHORS, NUMS, R };
})();
if (typeof module !== 'undefined') module.exports = DartEye;
