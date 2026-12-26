// Test réel : node trail/tests/tuiles.js [0|1|2] (interroge l'IGN). Chasse aux tuiles et recherche de 15 parcours de plus.
require('../parcours.js');
const P = globalThis.Parcours, cas = [
  ['Trail avec séance', { sport: 'trail', centre: [6.9497, 48.2889], km: 14, dplus: [200, 500], rayon: 3000, seance: { echauffement: 3, retour: 2.3, nb: 2, lmin: 300, lmax: 500, pmin: .1, pmax: .15 } }],
  ['Trail libre', { sport: 'trail', centre: [7.0161, 48.0374], km: 20, dplus: [700, 1100], rayon: 3000 }],
  ['Départ exact', { sport: 'trail', centre: [6.9497, 48.2889], km: 12, dplus: [200, 400], rayon: 0 }],
];
(async () => {
  let ko = 0; const dire = (v, n, t = '') => { if (!v) ko++; console.log(v ? 'ok ' : 'KO ', n, t); }, moy = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
  for (const [nom, o] of process.argv[2] ? [cas[+process.argv[2]]] : cas) {
    // Historique simulé : le carré de 3 tuiles de côté autour du départ, plus une sur trois au hasard
    const [x, y] = P.carre(...o.centre).split(',').map(Number), carres = []; let g = 5; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) if (Math.max(Math.abs(i), Math.abs(j)) < 2 || (g = g * 16807 % 2147483647) % 3 === 0) carres.push((x + i) + ',' + (y + j));
    const c = await P.charger(o, undefined, undefined, { osm: async () => null, connu: { lignes: [], carres } }), r = {};
    for (const [k, q] of [['simple', {}], ['tuiles', { tuiles: true }]]) r[k] = P.calculer(c.graphe, { ...o, ...q, graine: 11 });
    const S = r.simple.parcours, T = r.tuiles.parcours, conf = l => l.filter(p => !p.manque.length).length, haut = l => [...l].sort((a, b) => a.manque.length - b.manque.length || b.carres - a.carres).slice(0, 5).map(p => p.carres);
    dire(moy(haut(T)) >= moy(haut(S)) && moy(haut(T)) > moy(S.map(p => p.carres)), nom + ' : plus de tuiles', `sans ${S.map(p => p.carres).join()} ; avec ${T.map(p => p.carres).join()}`);
    dire(conf(T) >= Math.min(5, conf(S) * .5), nom + ' : demande respectée', `${conf(S)} puis ${conf(T)} conformes sur ${T.length}, ${r.simple.stats.ms} puis ${r.tuiles.stats.ms} ms`);
    const cf = T.filter(p => !p.manque.length).map(p => p.carres); dire(cf.every((v, i) => !i || v <= cf[i - 1]), nom + ' : classés par tuiles');
    // Quinze de plus, deux fois : tous différents des précédents
    const cle = p => { const s = new Set(); for (let i = 1; i < p.pts.length; i++) { const a = p.pts[i - 1].slice(0, 2).join(), b = p.pts[i].slice(0, 2).join(); s.add(a < b ? a + b : b + a); } return s; }; let tout = [...S];
    for (const t of [1, 2]) {
      const m = P.calculer(c.graphe, { ...o, graine: 11 + t, deja: tout.map(p => p.pts) }), av = tout.map(cle); let pire = 0; for (const p of m.parcours) { const k = cle(p); for (const a of av) { let n = 0; for (const e of k) if (a.has(e)) n++; pire = Math.max(pire, n / Math.min(k.size, a.size)); } }
      dire(m.parcours.length >= 5 && pire < .86, `${nom} : de plus, fois ${t}`, `${m.parcours.length} parcours dont ${conf(m.parcours)} conformes, ${Math.round(pire * 100)} % en commun au pire, ${m.stats.ms} ms`); tout = tout.concat(m.parcours);
    }
  }
  console.log(ko ? ko + ' anomalies' : 'Tout est valide'); process.exit(ko ? 1 : 0);
})();
