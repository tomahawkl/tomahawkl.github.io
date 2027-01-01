// Cache local partagé par la page et le calcul : les secteurs déjà vus se rouvrent vite, même sans réseau.
(function (root) {
  try { root.navigator?.storage?.persist?.().catch(() => {}); } catch { /* demande facultative : garder les données même si l'appareil manque de place */ }
  // Changement de version de la base : ne jamais effacer « t », les parcours et les traces sont ici aussi
  const base = new Promise(ok => { try { const r = indexedDB.open('trail-secteurs', 2); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('t')) r.result.createObjectStore('t'); }; r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } });
  const op = async (mode, f) => { const b = await base; if (!b) return null; return new Promise(ok => { try { const t = b.transaction('t', mode), q = f(t.objectStore('t')); q.onsuccess = () => ok(q.result); q.onerror = t.onabort = () => ok(null); } catch { ok(null); } }); };
  const AGE = 90 * 864e5;
  // forme : change quand la lecture d'une donnée change ; l'ancienne est relue, et sert encore sans réseau
  // Rend la donnée en cache si elle est récente, sinon la charge ; en cas de panne, une donnée ancienne vaut mieux que rien
  async function garder(cle, charger, neuf, forme) {
    const c = await op('readonly', s => s.get(cle));
    if (c && !neuf && c.f === forme && Date.now() - c.d < AGE) return c.v;
    try { const v = await charger(); await op('readwrite', s => s.put({ v, d: Date.now(), f: forme }, cle)); return v; }
    catch (e) { if (c && e.name !== 'AbortError') return c.v; throw e; }
  }
  // En France, l'IGN et lui seul. Sur la frontière, ou à l'étranger, le réseau du pays voisin s'ajoute ; s'il manque, on continue sans lui
  async function avecVoisins(t, signal, ici, labas) {
    const ou = root.Monde ? root.Monde.situer(t) : 'fr'; if (ou === 'fr') return ici();
    const [a, b] = await Promise.allSettled([ou === 'mixte' ? ici() : [], labas()]); if (a.status === 'rejected') throw a.reason; if (signal?.aborted) throw new DOMException('arrêt', 'AbortError');
    if (b.status === 'fulfilled') return a.value.concat(b.value); const r = [...a.value]; r.sansEtranger = true; return r;
  }
  root.Cache = {
    // Comme lire, mais une panne lève une erreur au lieu de passer pour une absence : à utiliser avant de réécrire une liste
    exact: cle => op('readonly', s => s.get(cle)).then(c => { if (c === null) throw new Error('lecture'); return c?.v ?? null; }),
    garder, lire: cle => op('readonly', s => s.get(cle)).then(c => c?.v ?? null), poser: (cle, v) => op('readwrite', s => s.put({ v, d: Date.now() }, cle)), oublier: cle => op('readwrite', s => s.delete(cle)),
    cles: () => op('readonly', s => s.getAllKeys()).then(l => l || []),
    vider: () => op('readwrite', s => s.clear()),
    ign: (t, signal, neuf) => avecVoisins(t, signal, () => garder('ign:' + t.cle, () => root.Parcours.lireIGN(t, signal), neuf === true, 2), () => garder('monde:' + t.cle, () => root.Monde.secteur(t, signal), neuf === true, 1)),
    velo: t => avecVoisins(t, undefined, () => garder('velo:' + t.cle, () => root.Guide.lireIGN(t, AbortSignal.timeout(20000))).then(l => root.Parcours.completer(l)), () => garder('mondev:' + t.cle, () => root.Monde.secteurVelo(t, AbortSignal.timeout(30000)), false, 1)),
    route: (t, fin, signal) => avecVoisins(t, signal, () => garder((fin ? 'r5:' : 'r4:') + t.cle, () => root.Boucles.lireIGN(t, fin, signal), false, 2), () => garder((fin ? 'monder:' : 'monderl:') + t.cle, () => root.Monde.secteurRoute(t, fin, signal), false, 1)),
    osmVtt: (b, signal) => garder('osmv:' + b.join(), () => root.Parcours.lireOSM(b, signal, true)),
    // Réseau du VTT : celui du guidage, sans escaliers ni voies interdites ; grands axes et sens uniques comptent comme à éviter
    vtt: async t => { const l = await root.Cache.velo(t), r = l.filter(f => !f[6] && f[8].every(p => p[2] > -50)).map(f => [f[0], f[1], f[2] || f[3] || f[5] <= 3 ? 1 : 0, f[8]]); if (l.sansEtranger) r.sansEtranger = true; return r; },
    osm: (b, signal) => garder('osm:' + b.join(), () => root.Parcours.lireOSM(b, signal)),
  };
})(typeof self !== 'undefined' ? self : globalThis);
