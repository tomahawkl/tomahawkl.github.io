// Éditeur : node trail/tests/retouche.js [0|1|2] (interroge l'IGN)
require('../parcours.js'); require('../retouche.js');
const P = globalThis.Parcours, D = P.dist, seance = { echauffement: 3, retour: 2.3, nb: 2, lmin: 300, lmax: 500, pmin: .1, pmax: .15 };
const cas = [
  ['Trail avec séance', { sport: 'trail', centre: [6.9497, 48.2889], km: 12, dplus: [200, 400], rayon: 3500, seance }],
  ['Trail libre', { sport: 'trail', centre: [7.0161, 48.0374], km: 22, dplus: [1000, 1300], rayon: 2000 }],
  ['Course à pied', { sport: 'course', centre: [7.3585, 48.0777], km: 10, dplus: [0, 80], rayon: 0 }],
].filter((_, i) => process.argv[2] === undefined || i === +process.argv[2]);
let ko = 0; const ok = (nom, v, d = '') => { if (!v) ko++; if (!v || d) console.log(v ? 'ok ' : 'KO ', nom, d); };
const sain = (nom, r) => {
  const m = r.mesure, p = m.pts; let L = 0, saut = 0; for (let k = 1; k < p.length; k++) { const d = D(p[k - 1], p[k]); L += d; saut = Math.max(saut, d); }
  if (D(p[0], p.at(-1)) > .5 || saut > 60 || Math.abs(L / 1000 - m.km) > .05 || m.blocs[0].debut !== 0 || m.blocs.at(-1).fin !== p.length - 1 || Math.abs(m.route + m.sentier + m.chemin + m.libre - 1) > .001 || r.poignees.some(h => Math.min(...p.map(q => D(q, h.p))) > .5)) { ko++; console.log('KO ', nom, 'tracé incohérent', saut.toFixed(), L.toFixed(), m.km); }
};
(async () => {
  for (const [nom, o] of cas) {
    const c = await P.charger(o, undefined, undefined, { osm: async () => null }), g = c.graphe, l = P.calculer(g, o).parcours; let pire = 0, essais = 0, refus = 0, autres = 0, piques = 0;
    for (const p of l) {
      const r = Retouche.creer(g, p, o), a = r.mesurer(); sain(nom, a);
      if (Math.abs(a.mesure.km - p.km) > .001 || Math.abs(a.mesure.plus - p.plus) > .5 || a.mesure.manque.join() !== p.manque.join() || a.mesure.cotes.length !== p.cotes.length || a.mesure.blocs.map(b => b.nom).join() !== p.blocs.map(b => b.nom).join() || a.perdus) { ko++; console.log('KO ', nom, 'ouverture infidèle', a.mesure.km, p.km, a.mesure.plus, p.plus, a.mesure.manque, p.manque); }
      // Sens inversé et départ déplacé au milieu d'un chemin : l'éditeur doit s'y retrouver
      const n = p.pts.length - 1, i = Math.floor(n * .37), v = { ...p, blocs: [{ nom: 'boucle', debut: 0, fin: n }], pts: [...p.pts.slice(i, n), ...p.pts.slice(0, i + 1)].reverse() }, b = Retouche.creer(g, v, { ...o, seance: null }).mesurer(); if (Math.abs(b.mesure.km - p.km) > .001 || b.perdus) { ko++; console.log('KO ', nom, 'inversé', b.mesure.km, p.km); }
      const avant = JSON.stringify(a.mesure.pts); let e = a; let faits = 0;
      for (let k = 0; k < e.poignees.length; k++) for (const [dx, dy] of [[250, 120], [-300, 200]]) {
        const q = e.poignees[k].p, t0 = performance.now(), x = r.deplacer(k, [q[0] + dx / 111195 / .665, q[1] + dy / 111195]); pire = Math.max(pire, performance.now() - t0); essais++; if (x.refus) { refus++; continue; } sain(nom, x); if (x.retours > e.retours) faits++;
        // Le reste du parcours ne bouge pas : au-delà des poignées voisines, tout est identique
        const S = new Set(x.mesure.pts.map(String).map(s => s.split(',').slice(0, 2).join())), nb = e.poignees.length, d1 = e.poignees[(k + 2) % nb].d, d2 = k > 1 ? e.poignees[k - 2].d : 0; if (k > 1 && k < nb - 2) { let d = 0; e.mesure.pts.forEach((q, i) => { if (i) d += D(e.mesure.pts[i - 1], q); if ((d > d1 + 60 || d < d2 - 60) && !S.has(q[0] + ',' + q[1])) autres++; }); }
        e = x;
      }
      const s = r.ajouter(e.mesure.km * 400); if (!s.refus) { sain(nom, s); if (Math.abs(s.mesure.km - e.mesure.km) > .001) { ko++; console.log('KO ', 'ajouter change le tracé'); } const z = r.supprimer(s.choisi); if (!z.refus) sain(nom, z); }
      // Demi-tour sur le même chemin, ailleurs qu'à une poignée posée à la main
      { const q = e.mesure.pts, H = e.poignees; for (let i = 1; i < q.length - 1; i++) if (q[i - 1][0] === q[i + 1][0] && q[i - 1][1] === q[i + 1][1] && !H.some(h => D(h.p, q[i]) < 1)) piques++; }
      // Tracé libre : le point reste où on le pose, le reste ne bouge pas, et on peut rouvrir le résultat
      if (p === l[0] || p === l[5] || p === l[9]) {
        const R = Retouche.creer(g, p, o); let z = R.mesurer(); const h = z.poignees, k = h.length >> 1, but = [h[k].p[0] + 130 / 111195 / .665, h[k].p[1] + 60 / 111195], nx = g.X.length, txt = JSON.stringify(z.mesure.pts);
        const es = R.essayer('deplacer', k, but, true); if (g.X.length !== nx || JSON.stringify(R.mesurer().mesure.pts) !== txt || !es.essai) { ko++; console.log('KO ', nom, 'aperçu non effacé'); }
        z = R.deplacer(k, but, true); sain(nom + ' libre', z); const c = z.choisi, pose = D(z.poignees[c].p, but), hors = z.mesure.libre * z.mesure.km * 1000; if (pose > .2 || hors < 100 || hors > 900 || !z.attente || es.mesure.km !== z.mesure.km) { ko++; console.log('KO ', nom, 'pose libre', pose, hors, z.attente); }
        const S = new Set(z.mesure.pts.map(q => q[0] + ',' + q[1])), gardes = p.pts.filter(q => S.has(q[0] + ',' + q[1])).length / p.pts.length; if (gardes < .8) { ko++; console.log('KO ', nom, 'trop de changement', gardes); }
        z = R.inserer(c, [but[0] + 80 / 111195 / .665, but[1] + 80 / 111195]); sain(nom + ' suite', z); z = R.inserer(-1, [h[2].p[0] + 90 / 111195 / .665, h[2].p[1] + 90 / 111195]); sain(nom + ' ajout', z); z = R.deplacer(0, [h[0].p[0] + 60 / 111195 / .665, h[0].p[1] - 60 / 111195], true); sain(nom + ' départ libre', z);
        const al = await R.altitudes(async t => t.map(() => 500)); sain(nom + ' altitudes', al); if (al.attente || al.mesure.pts.some(q => q[3] === 3 && q[2] !== 500 && !g.trouver(q))) { ko++; console.log('KO ', nom, 'altitudes'); }
        for (const inv of [0, 1]) { let m = al.mesure; if (inv) { const n = m.pts.length - 1, V = [...m.pts].reverse(); m = { ...m, blocs: [{ nom: 'boucle', debut: 0, fin: n }], pts: V.map((q, i) => { const a = [...q], b = V[i - 1]; if (b) { a[3] = b[3]; a[4] = b[4]; } return a; }) }; }
          const o2 = inv ? { ...o, seance: null } : o, Q = Retouche.creer(g, JSON.parse(JSON.stringify(m)), o2), b = Q.mesurer(); sain(nom + ' rouvert', b); if (Math.abs(b.mesure.km - m.km) > .002 || Math.abs(b.mesure.libre - m.libre) > .001 || b.perdus || b.poignees.filter(h => h.libre).length < 4) { ko++; console.log('KO ', nom, 'rouverture', inv, b.mesure.km, m.km, b.mesure.libre, m.libre, b.poignees.filter(h => h.libre).length); }
          const i = b.poignees.findIndex((h, i) => i && h.libre), x = Q.deplacer(i, b.poignees[i].p); if (!x.refus) { sain(nom + ' aimanté', x); if (x.poignees.filter(h => h.libre).length >= b.poignees.filter(h => h.libre).length) { ko++; console.log('KO ', nom, 'aimant'); } } }
        let y; do y = R.annuler(); while (y.retours); if (JSON.stringify(y.mesure.pts) !== txt) { ko++; console.log('KO ', nom, 'annuler libre'); }
      }
      let f; do f = r.annuler(); while (f.retours); if (JSON.stringify(f.mesure.pts) !== avant) { ko++; console.log('KO ', nom, 'annuler ne revient pas au départ'); }
    }
    ok(nom, true, `${l.length} parcours, ${essais} déplacements, ${refus} refusés, calcul le plus long ${pire.toFixed()} ms, ${piques} demi-tours sans raison`); ok(nom + ' : le reste ne bouge pas', !autres, autres ? autres + ' points changés' : '');
  }
  console.log(ko ? ko + ' anomalies' : 'Tout est valide'); process.exit(ko ? 1 : 0);
})();
