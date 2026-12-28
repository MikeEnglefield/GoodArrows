'use strict';
/* =====================================================================
   CHECKOUTS
   ===================================================================== */
const CHART = {};
`170 T20 T20 D25|167 T20 T19 D25|164 T20 T18 D25|161 T20 T17 D25|160 T20 T20 D20|158 T20 T20 D19|157 T20 T19 D20|156 T20 T20 D18|155 T20 T19 D19|154 T20 T18 D20|153 T20 T19 D18|152 T20 T20 D16|151 T20 T17 D20|150 T20 T18 D18|149 T20 T19 D16|148 T20 T16 D20|147 T20 T17 D18|146 T20 T18 D16|145 T20 T15 D20|144 T20 T20 D12|143 T20 T17 D16|142 T20 T14 D20|141 T20 T19 D12|140 T20 T20 D10|139 T20 T13 D20|138 T20 T18 D12|137 T20 T19 D10|136 T20 T20 D8|135 T20 T17 D12|134 T20 T14 D16|133 T20 T19 D8|132 T20 T16 D12|131 T20 T13 D16|130 T20 T20 D5|129 T19 T16 D12|128 T18 T14 D16|127 T20 T17 D8|126 T19 T19 D6|125 S25 T20 D20|124 T20 T16 D8|123 T19 T16 D9|122 T18 T18 D7|121 T20 T11 D14|120 T20 S20 D20|119 T19 T12 D13|118 T20 S18 D20|117 T20 S17 D20|116 T20 S16 D20|115 T20 S15 D20|114 T20 S14 D20|113 T20 S13 D20|112 T20 S12 D20|111 T20 S19 D16|110 T20 S10 D20|109 T20 S9 D20|108 T20 S16 D16|107 T19 S10 D20|106 T20 S6 D20|105 T20 S13 D16|104 T18 S10 D20|103 T19 S6 D20|102 T20 S10 D16|101 T17 S10 D20|100 T20 D20|99 T19 S10 D16|98 T20 D19|97 T19 D20|96 T20 D18|95 T19 D19|94 T18 D20|93 T19 D18|92 T20 D16|91 T17 D20|90 T18 D18|89 T19 D16|88 T20 D14|87 T17 D18|86 T18 D16|85 T15 D20|84 T20 D12|83 T17 D16|82 T14 D20|81 T19 D12|80 T20 D10|79 T19 D11|78 T18 D12|77 T19 D10|76 T20 D8|75 T17 D12|74 T14 D16|73 T19 D8|72 T16 D12|71 T13 D16|70 T18 D8|69 T19 D6|68 T20 D4|67 T17 D8|66 T10 D18|65 T19 D4|64 T16 D8|63 T13 D12|62 T10 D16|61 T15 D8`
  .split('|').forEach(r => { const [k, ...v] = r.split(' '); CHART[k] = v; });
const TWO = { 110: ['T20', 'D25'], 107: ['T19', 'D25'], 104: ['T18', 'D25'], 101: ['T17', 'D25'] };
const BOGEY = [169, 168, 166, 165, 163, 162, 159];
const value = d => +d.slice(1) * { S: 1, D: 2, T: 3 }[d[0]];
const say = d => d === 'D25' ? 'Bull' : d === 'S25' ? '25' : d === 'M' ? 'Miss' : d[0] === 'S' ? d.slice(1) : d;

/** Suggested darts for a score, given how many darts are left in hand. */
function route(n, hand = 3, out = 'D') {
  if (out === 'S') return easyRoute(n);
  if (hand === 2 && TWO[n]) return TWO[n];
  if (n === 50 && hand === 1) return ['D25'];
  if (CHART[n]) return CHART[n];
  if (n > 60) return ['T20', ...route(n - 60)];                      // bogey numbers: score first
  if (n > 52) return ['S' + (n - 40), 'D20'];
  if (n > 40) return ['S' + (n - 32), 'D16'];
  if (n % 2 === 0) return ['D' + n / 2];
  const leave = [32, 16, 8, 4, 2].find(k => k < n);
  return ['S' + (n - leave), 'D' + leave / 2];
}
/** How likely you are to hit each double, going by your darts so far. Pulled towards your overall rate until there are enough. */
let mineAt = -1, mineDbl = null;
function myDoubles() {
  const size = Math.floor(sum(Object.values(log).map(t => t.length)) / 240); if (size === mineAt && mineDbl) return mineDbl; mineAt = size;
  const box = strengths(0).dbl, all = Object.values(box), base = (sum(all.map(e => e.h)) + 6) / (sum(all.map(e => e.t)) + 30);
  return mineDbl = { p: n => ((box[n]?.h || 0) + base * 15) / ((box[n]?.t || 0) + 15), known: n => (box[n]?.t || 0) >= 18 };
}
/** The usual checkout, unless another with the same number of darts leaves a double you hit a lot more often. */
function myRoute(n, hand, out, mine) {
  const std = route(n, hand, out); if (!mine || out === 'S' || db.suit === false || std.length < 2 || std.length > hand || n > 170 || BOGEY.includes(n)) return std;
  const me = myDoubles(), odds = v => v[0] === 'D' ? me.p(+v.slice(1)) : v === 'S25' ? .3 : v[0] === 'T' ? .2 : .7, rate = r => r.reduce((a, v) => a * odds(v), 1), isOut = k => (k <= 40 && k > 1 && k % 2 === 0) || k === 50;
  const firsts = [...Array(20).keys()].map(i => 'S' + (i + 1)).concat(['S25', 'T20', 'T19', 'T18', 'T17', 'T16', 'T15', ...std.slice(0, -1)]), two = k => firsts.filter(f => isOut(k - value(f))).map(f => [f, 'D' + (k - value(f)) / 2]);
  const all = std.length === 2 ? two(n) : [...new Set([std[0], 'T20', 'T19'])].filter(a => n > value(a)).flatMap(a => two(n - value(a)).map(q => [a, ...q]));
  const best = all.filter(q => me.known(+q.at(-1).slice(1))).sort((a, b) => rate(b) - rate(a))[0];
  if (!best || best.at(-1) === std.at(-1) || rate(best) < rate(std) * 1.25) return std; best.suits = true; return best;
}
/** Finishing on anything: the simplest way to nothing. */
function easyRoute(n) {
  const one = k => k <= 20 && k > 0 ? 'S' + k : k === 25 ? 'S25' : k === 50 ? 'D25' : k % 3 === 0 && k <= 60 ? 'T' + k / 3 : k % 2 === 0 && k <= 40 && k > 0 ? 'D' + k / 2 : null;
  if (one(n)) return [one(n)];
  for (const a of ['S20', 'S19', 'S18', 'S17', 'T20', 'T19', 'T18', 'T17', 'T16', 'T15', 'D25', 'S25', 'S1', 'S2', 'S3']) if (n > value(a) && one(n - value(a))) return [a, one(n - value(a))];
  return ['T20', ...(n > 60 ? easyRoute(n - 60) : [])];
}
/** Fewest darts a score can possibly be finished in: 1, 2 or 3. */
const par = n => (n <= 40 && n % 2 === 0) || n === 50 ? 1 : TWO[n] ? 2 : CHART[n] ? CHART[n].length : 2;
const FINISHES = Array.from({ length: 169 }, (_, i) => i + 2).filter(n => !BOGEY.includes(n));
