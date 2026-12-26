// Web Worker : garde la page fluide pendant le calcul
importScripts('parcours.js' + location.search, 'cache.js' + location.search, 'retouche.js' + location.search);
let arret = null, atelier = null;
onmessage = async ({ data }) => {
  // Éditeur : le parcours ouvert reste en mémoire, chaque geste ne demande qu'un petit calcul
  if (data.type === 'retouche') { try { postMessage({ type: 'retouche', ...atelier[data.action](...data.args) }); } catch (e) { postMessage({ type: 'erreur', message: e.message }); } return; }
  arret?.abort();
  if (data.type === 'arret') return;
  const moi = arret = new AbortController(), suivi = (texte, part) => { if (!moi.signal.aborted) postMessage({ id: data.id, type: 'suivi', texte, part }); };
  try {
    const c = await Parcours.charger(data.demande, suivi, moi.signal, { ign: Cache.ign, osm: Cache.osm, connu: data.connu });
    if (moi.signal.aborted) return;
    if (data.type === 'ouvrir') { atelier = Retouche.creer(c.graphe, data.parcours, data.demande); return postMessage({ type: 'retouche', ...atelier.mesurer() }); }
    postMessage({ id: data.id, type: 'fin', ...Parcours.calculer(c.graphe, data.demande, suivi), balisage: c.osm, partiel: c.manquants > 0 });
  } catch (e) { if (e.name !== 'AbortError') postMessage({ id: data.id, type: 'erreur', message: /fetch|IGN|network/i.test(e.message) ? 'Impossible de charger les chemins de ce secteur. Vérifie le réseau et réessaie.' : e.message }); }
};
