// Web Worker : garde la page fluide pendant le calcul
importScripts('parcours.js' + location.search, 'monde.js' + location.search, 'cache.js' + location.search, 'retouche.js' + location.search, 'guide.js' + location.search, 'boucles.js' + location.search, 'isochrone.js' + location.search);
let arret = null, atelier = null;
// Altitude du terrain, service libre de l'IGN
async function altitudesIGN(l) { const r = await fetch(`https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${l.map(p => p[0]).join('|')}&lat=${l.map(p => p[1]).join('|')}&resource=ign_rge_alti_wld&zonly=true`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('IGN ' + r.status); return (await r.json()).elevations.map(e => e.z ?? e); }
const altitudes = l => Monde.altitudes(l, altitudesIGN), pied = async t => Monde.raccorder(await Cache.ign(t)), velo = async t => Monde.raccorder(await Cache.velo(t));
const PANNE = "Les chemins à l'étranger ne répondent pas pour l'instant. Réessaie plus tard, ou choisis un départ en France.";
onmessage = async ({ data }) => {
  // Éditeur : le parcours ouvert reste en mémoire, chaque geste ne demande qu'un petit calcul
  if (data.type === 'retouche') { try {
    const r = atelier[data.action](...data.args); postMessage({ type: 'retouche', ...r });
    if (r.attente && !r.essai) atelier.altitudes(altitudes).then(a => postMessage({ type: 'retouche', ...a }), () => postMessage({ type: 'retouche', ...atelier.mesurer(), affine: true, estime: true }));
  } catch (e) { postMessage({ type: 'erreur', message: e.message }); } return; }
  // Vélo : virages d'un tracé, lecture d'un GPX, retour au parcours
  if (data.type === 'velo') { const { id, action, a } = data; try {
    const suivi = part => postMessage({ id, type: 'suivi', part });
    const lire = a.pied ? pied : velo;
    postMessage({ id, r: action === 'inverser' ? await Boucles.charger(a.demande, () => {}, undefined, { route: Cache.route, connu: a.connu }).then(c => Boucles.inverser(c.graphe, a.pts, a.demande)) : action === 'rues' ? await Guide.rues(a.p, lire, a.pied ? 'p' : 'v') : action === 'avance' ? await Guide.avance(a.pts, lire) : action === 'rejoindre' ? await Guide.rejoindre(a, a.pied ? async t => (await pied(t)).map(f => [f[0], f[1], f[2], 0, 0, 6, 0, '', f[3]]) : velo, t => Cache.route(t, false, AbortSignal.timeout(40000))) : action === 'importer' ? await Guide.importer(a.brut, velo, { vtt: a.vtt, suivi, altitudes }) : await Guide.preparer(a.pts, velo, { vtt: a.vtt, suivi }) });
  } catch (e) { postMessage({ id, erreur: /fetch|IGN|network|timed|abort/i.test(e.message) ? 'reseau' : e.message }); } return; }
  arret?.abort();
  if (data.type === 'arret') return;
  const moi = arret = new AbortController(), suivi = (texte, part) => { if (!moi.signal.aborted) postMessage({ id: data.id, type: 'suivi', texte, part }); };
  try {
    if (data.demande.minutes) { const route = data.demande.velo === 'route', vtt = data.demande.vtt, r = await Isochrone.chercher(data.demande, { altitudes, suivi, arrete: () => moi.signal.aborted, calculer: (route ? Boucles : Parcours).calculer,
      charger: (o, s) => route ? Boucles.charger(o, s, moi.signal, { route: Cache.route, connu: data.connu }) : Parcours.charger(o, s, moi.signal, { ign: vtt ? Cache.vtt : Cache.ign, osm: vtt ? Cache.osmVtt : Cache.osm, connu: data.connu }) });
      if (moi.signal.aborted) return; return postMessage({ id: data.id, type: 'fin', parcours: r.parcours, balisage: !route && r.osm, partiel: r.manquants > 0, etranger: r.etranger > 0, cercle: r.cercle }); }
    if (data.demande.velo === 'route') { const c = await Boucles.charger(data.demande, suivi, moi.signal, { route: Cache.route, connu: data.connu }); if (moi.signal.aborted) return; if (c.etranger && !Monde.enFrance(data.demande.centre)) throw new Error(PANNE); return postMessage({ id: data.id, type: 'fin', ...Boucles.calculer(c.graphe, data.demande, suivi), balisage: false, partiel: c.manquants > 0, etranger: c.etranger > 0 }); }
    const c = await Parcours.charger(data.demande, suivi, moi.signal, { ign: data.demande.vtt ? Cache.vtt : Cache.ign, osm: data.demande.vtt ? Cache.osmVtt : Cache.osm, connu: data.connu });
    if (moi.signal.aborted) return; if (c.etranger && !Monde.enFrance(data.demande.centre)) throw new Error(PANNE);
    if (data.type === 'ouvrir') { atelier = Retouche.creer(c.graphe, data.parcours, data.demande); return postMessage({ type: 'retouche', ...atelier.mesurer() }); }
    postMessage({ id: data.id, type: 'fin', ...Parcours.calculer(c.graphe, data.demande, suivi), balisage: c.osm, partiel: c.manquants > 0, etranger: c.etranger > 0 });
  } catch (e) { if (e.name !== 'AbortError') postMessage({ id: data.id, type: 'erreur', message: /fetch|IGN|network|étrangère|relief|timed/i.test(e.message) ? 'Impossible de charger les chemins de ce secteur. Vérifie le réseau et réessaie.' : e.message }); }
};
