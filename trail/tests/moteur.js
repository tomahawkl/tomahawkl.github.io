// Test réel : node trail/tests/moteur.js (interroge l'IGN)
require('../parcours.js');
const P = globalThis.Parcours, D = P.dist, seance = { echauffement: 3, retour: 2.3, nb: 2, lmin: 300, lmax: 500, pmin: .1, pmax: .15 };
const cas = [
  ['Trail avec séance', { sport: 'trail', centre: [6.9497, 48.2889], km: 12, dplus: [200, 400], rayon: 3500, seance }],
  ['Trail libre', { sport: 'trail', centre: [7.0161, 48.0374], km: 22, dplus: [1000, 1300], rayon: 2000 }],
  ['Course à pied', { sport: 'course', centre: [7.3585, 48.0777], km: 10, dplus: [0, 80], rayon: 0 }],
];
(async () => {
  let ko = 0;
  for (const [nom, o] of cas) {
    const c = await P.charger(o, undefined, undefined, { osm: async () => null }), r = P.calculer(c.graphe, o);
    if (r.parcours.length < 10) { ko++; console.log(nom, 'trop peu de parcours'); }
    r.parcours.forEach((x, i) => {
      const e = []; let L = 0, saut = 0;
      for (let k = 1; k < x.pts.length; k++) { const d = D(x.pts[k - 1], x.pts[k]); L += d; saut = Math.max(saut, d); }
      if (D(x.pts[0], x.pts.at(-1)) > 1) e.push('boucle non fermée');
      if (saut > 60) e.push('saut'); if (Math.abs(L / 1000 - x.km) > .05) e.push('longueur');
      if (o.sport === 'course' && i === 0 && x.route < .945) e.push('route insuffisante');
      if (o.seance && x.cotes.some(c => c.l < 300 || c.l > 500 || c.p < .1 || c.p > .15)) e.push('côte hors critères');
      if (e.length) { ko++; console.log(nom, i + 1, e.join()); }
    });
    console.log(nom, ':', r.parcours.length, 'parcours en', r.stats.ms, 'ms');
  }
  console.log(ko ? ko + ' anomalies' : 'Tout est valide'); process.exit(ko ? 1 : 0);
})();
