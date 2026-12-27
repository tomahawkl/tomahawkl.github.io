// Boucles à vélo de route sur un réseau inventé : node tests/boucles.js. Sens uniques, continuité, distance, grands axes, départ en impasse.
require('../parcours.js'); require('../boucles.js'); const { Boucles: B, Parcours: P } = globalThis, assert = require('assert');
const N = 34, M = 111195, c0 = [7, 48], kx = M * Math.cos(48 * Math.PI / 180), al = (g => () => (g = g * 16807 % 2147483647) / 2147483647)(11), Z = (i, j) => 300 + 120 * Math.sin(i / 4) * Math.cos(j / 5);
const pt = (i, j) => [+(c0[0] + (i - N / 2) * 900 / kx).toFixed(6), +(c0[1] + (j - N / 2) * 900 / M).toFixed(6), +Z(i, j).toFixed(1)], T = []; let id = 0;
const joindre = (a, b, imp, sens) => T.push(['t' + id++, imp, sens, 0, 0, [a, [(a[0] + b[0]) / 2 + .0006 * (al() - .5), (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b]]);
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [x, y] of [[i + 1, j], [i, j + 1]]) if (x < N && y < N) joindre(pt(i, j), pt(x, y), (j === N / 2 && y === j) ? 2 : al() < .3 ? 5 : 4, al() < .25 ? (al() < .5 ? 1 : -1) : 0);
// Rue où l'on entre sans pouvoir ressortir, juste au départ
const piege = [+(c0[0] + 60 / kx).toFixed(6), +(c0[1] + 20 / M).toFixed(6), 300]; joindre(pt(N / 2, N / 2), piege, 5, 1);
const g = B.construire(T, c0), S = new Map(); for (const [, imp, s, , , c] of T) for (let i = 1; i < c.length; i++) { S.set(c[i - 1].slice(0, 2) + '>' + c[i].slice(0, 2), s >= 0); S.set(c[i].slice(0, 2) + '>' + c[i - 1].slice(0, 2), s <= 0); }
for (const o of [{ km: 20, dplus: [0, 600] }, { km: 45, dplus: [200, 1500] }, { km: 45, dplus: [200, 1500], rayon: 5000 }]) {
  const dem = { centre: [piege[0], piege[1]], rayon: 0, nb: 15, graine: 3, ...o }, { parcours: r } = B.calculer(g, dem); assert(r.length >= 10, 'assez de boucles'); let uniques = 0;
  for (const p of r) {
    assert(P.dist(p.pts[0], p.pts[p.pts.length - 1]) < 1, 'boucle fermée'); assert(p.axes < .15, 'grand axe évité'); assert(p.repete < .3); let L = 0, a = p.pts[0]; for (let i = 1; i < p.pts.length; i++) { const d = P.dist(p.pts[i - 1], p.pts[i]); assert(d < 41, 'sans trou'); L += d; } assert(Math.abs(L / 1000 - p.km) < .05, 'distance juste');
    const noeuds = new Set([...S.keys()].map(k => k.split('>')[0])); for (const q of p.pts.slice(1)) { if (!noeuds.has(q.slice(0, 2) + '')) continue; const k = a.slice(0, 2) + '>' + q.slice(0, 2); assert(S.has(k), 'route connue'); assert(S.get(k), 'contresens'); if (!S.get(q.slice(0, 2) + '>' + a.slice(0, 2))) uniques++; a = q; }
  }
  // Sens inverse : légal partout, même départ, longueur voisine, et l'essentiel du tracé est conservé
  for (const p of r) { const q = B.inverser(g, p.pts, dem), noeuds = new Set([...S.keys()].map(k => k.split('>')[0])), av = new Set(p.pts.map(x => x.slice(0, 2) + '')); assert(P.dist(q.pts[0], q.pts[q.pts.length - 1]) < 1); assert(P.dist(q.pts[0], p.pts[0]) < 2500, 'départ voisin'); assert(Math.abs(q.km / p.km - 1) < .6, 'longueur voisine ' + q.km + ' ' + p.km); let a = q.pts[0]; for (const x of q.pts.slice(1)) { if (!noeuds.has(x.slice(0, 2) + '')) continue; const k = a.slice(0, 2) + '>' + x.slice(0, 2); if (S.has(k)) assert(S.get(k), 'contresens au retour'); a = x; } assert(q.pts.filter(x => av.has(x.slice(0, 2) + '')).length > q.pts.length * .25, 'même boucle'); }
  for (const p of [...r, ...r.map(p => B.inverser(g, p.pts, dem))]) { const cum = [0], pos = new Map(); p.pts.forEach((x, i) => { if (i) cum.push(cum[i - 1] + P.dist(p.pts[i - 1], x)); const c = x.slice(0, 2) + '', j = pos.get(c); if (j !== undefined && i < p.pts.length - 1) assert(cum[i] - cum[j] > 2900, 'appendice de ' + Math.round(cum[i] - cum[j]) + ' m'); pos.set(c, i); }); }
  assert(uniques > 0, 'des sens uniques sont bien empruntés'); assert(r.filter(p => !p.manque.includes('distance')).length >= 8, 'distance tenue');
  const s = B.calculer(g, { ...dem, graine: 9, deja: r.map(p => p.pts.map(q => q.slice(0, 2))) }).parcours, cle = p => new Set(p.pts.map(q => q.slice(0, 2) + '')); for (const p of s) { const A = cle(p); assert(r.every(q => { const Q = cle(q); let n = 0; for (const x of A) if (Q.has(x)) n++; return n / Math.min(A.size, Q.size) < .9; }), 'différente des précédentes'); }
}
assert.throws(() => B.calculer(g, { centre: [9, 48], rayon: 0, km: 20, dplus: [0, 500] }), /Aucune route/); 
// Tronçons livrés sans altitude : gardés, altitude reprise des voisins
{ const l = P.completer([['a', [[7, 48, 300], [7.002, 48, 310]]], ['b', [[7.002, 48, -1000], [7.003, 48, -1000], [7.004, 48, -1000]]], ['c', [[7.004, 48, 330], [7.006, 48, 340]]], ['d', [[8, 48, -1000], [8.001, 48, -1000]]]]); assert.deepEqual(l.map(f => f[0]), ['a', 'b', 'c']); assert.deepEqual(l[1][1].map(p => Math.round(p[2])), [310, 320, 330]); }
// Route dédoublée autour d'un îlot : chaque sens a sa chaussée, l'inverse passe à côté sans aller-retour
{ const K = (x, y) => [+(7 + x / kx).toFixed(6), +(48 + y / M).toFixed(6), 300], s = (i, a, b, d) => ['i' + i, 4, d, 0, 0, [a, b]], A = K(0, 0), I = K(4000, 0), J = K(4100, 0), F = K(8000, 0), H = K(8000, 5000), G = K(0, 5000), i1 = K(4050, 20), i2 = K(4050, -20), n = B.construire([s(1, A, I, 0), s(2, I, i1, 1), s(3, i1, J, 1), s(4, J, i2, 1), s(5, i2, I, 1), s(6, J, F, 0), s(7, F, H, 0), s(8, H, G, 0), s(9, G, A, 0), s(10, K(2000, 0), I, 0)], c0);
  const q = B.inverser(n, [A, I, i1, J, F, H, G, A], { km: 26, dplus: [0, 500] }), t = q.pts.map(x => x.slice(0, 2) + ''); assert(t.includes(i2.slice(0, 2) + '') && !t.includes(i1.slice(0, 2) + '')); assert(q.contourne < 130 && Math.abs(q.km - 26.1) < .2); }
console.log('Tout est valide');
