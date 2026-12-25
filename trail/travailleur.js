// Web Worker : garde la page fluide pendant le calcul
importScripts('parcours.js');
let arret = null;
// Cache local des secteurs déjà chargés : plus rapide, et réutilisable sans réseau
const base = new Promise(ok => { try { const r = indexedDB.open('trail-secteurs', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const lire = async k => { const b = await base; return b && new Promise(ok => { const r = b.transaction('t').objectStore('t').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); };
const ecrire = async (k, v) => { const b = await base; if (b) try { b.transaction('t', 'readwrite').objectStore('t').put({ v, d: Date.now() }, k); } catch { /* plus de place : on continue sans cache */ } };
const AGE = 90 * 864e5;
const cache = (prefixe, f, cle) => async (x, signal) => {
  const k = prefixe + cle(x), c = await lire(k);
  if (c && Date.now() - c.d < AGE) return c.v;
  try { const v = await f(x, signal); await ecrire(k, v); return v; } catch (e) { if (c && e.name !== 'AbortError') return c.v; throw e; }
};
const sources = { ign: cache('ign:', Parcours.lireIGN, t => t.cle), osm: cache('osm:', Parcours.lireOSM, b => b.join()) };
onmessage = async ({ data }) => {
  if (data.type === 'arret') return arret?.abort();
  arret?.abort(); const moi = arret = new AbortController(), suivi = (texte, part) => postMessage({ id: data.id, type: 'suivi', texte, part });
  try {
    const c = await Parcours.charger(data.demande, suivi, moi.signal, sources);
    const r = Parcours.calculer(c.graphe, data.demande, suivi);
    postMessage({ id: data.id, type: 'fin', ...r, balisage: c.osm });
  } catch (e) { if (e.name !== 'AbortError') postMessage({ id: data.id, type: 'erreur', message: e.message }); }
};
