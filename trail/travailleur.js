// Web Worker : garde la page fluide pendant le calcul
importScripts('parcours.js' + location.search, 'cache.js' + location.search);
let arret = null;
onmessage = async ({ data }) => {
  arret?.abort();
  if (data.type === 'arret') return;
  const moi = arret = new AbortController(), suivi = (texte, part) => { if (!moi.signal.aborted) postMessage({ id: data.id, type: 'suivi', texte, part }); };
  try {
    const c = await Parcours.charger(data.demande, suivi, moi.signal, { ign: Cache.ign, osm: Cache.osm, connu: data.connu });
    if (moi.signal.aborted) return;
    postMessage({ id: data.id, type: 'fin', ...Parcours.calculer(c.graphe, data.demande, suivi), balisage: c.osm, partiel: c.manquants > 0 });
  } catch (e) { if (e.name !== 'AbortError') postMessage({ id: data.id, type: 'erreur', message: /fetch|IGN|network/i.test(e.message) ? 'Impossible de charger les chemins de ce secteur. Vérifie le réseau et réessaie.' : e.message }); }
};
