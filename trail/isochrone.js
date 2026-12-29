// Zone accessible en voiture en un temps donné (service libre de l'IGN), et recherche dans plusieurs secteurs de cette zone
((root) => {
  const M = 111195, RAD = Math.PI / 180, RAYON = 2500;
  // Anneaux de la zone : contours et trous, ensemble (règle pair-impair)
  // Départ à l'étranger : serveur public de Valhalla (même moteur que l'IGN, sur OpenStreetMap), limité à 60 minutes
  const MAXI = 60, dehors = c => root.Monde && !root.Monde.enFrance(c);
  const lire = (c, minutes) => root.Cache.garder(`iso:${c.join()}:${minutes}`, async () => {
    if (dehors(c)) { const q = { locations: [{ lon: c[0], lat: c[1] }], costing: 'auto', contours: [{ time: Math.min(MAXI, minutes) }], polygons: true, denoise: .3, generalize: 150 }, r = await fetch('https://valhalla1.openstreetmap.de/isochrone?json=' + encodeURIComponent(JSON.stringify(q)), { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('zone étrangère ' + r.status); const g = (await r.json()).features[0].geometry, l = g.type === 'MultiPolygon' ? g.coordinates.flat() : g.coordinates; if (!l?.length || l[0].length < 4) throw new Error('vide'); return l; }
    const r = await fetch(`https://data.geopf.fr/navigation/isochrone?point=${c.join()}&resource=bdtopo-valhalla&costType=time&costValue=${minutes}&timeUnit=minute&profile=car&direction=departure&geometryFormat=geojson`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('IGN ' + r.status); const g = (await r.json()).geometry, l = g.type === 'MultiPolygon' ? g.coordinates.flat() : g.coordinates; if (!l?.length || l[0].length < 4) throw new Error('vide'); return l;
  });
  // Service en panne : cercle estimé, signalé comme tel. Rayons mesurés sur les zones de l'IGN autour de quatre villes de Lorraine et d'Alsace, côté prudent
  const RAYONS = [[0, 0], [15, 3.5], [30, 11], [60, 30], [90, 52], [120, 76], [180, 118]];
  function cercle(c, minutes) { const i = Math.max(1, RAYONS.findIndex(r => r[0] >= minutes)), [a, x] = RAYONS[i - 1], [b, y] = RAYONS[i], r = (x + (y - x) * (minutes - a) / (b - a)) * 1000, kx = M * Math.cos(c[1] * RAD), z = [Array.from({ length: 73 }, (_, k) => [+(c[0] + r * Math.cos(k * 5 * RAD) / kx).toFixed(5), +(c[1] + r * Math.sin(k * 5 * RAD) / M).toFixed(5)])]; z.cercle = Math.round(r / 1000); return z; }
  // La vraie zone si le service répond, sinon le cercle. « vide » n'est pas une panne : il n'y a pas de route ici
  const zoneDe = (c, minutes) => lire(c, minutes).catch(e => { if (e.message === 'vide') throw e; return cercle(c, minutes); });
  const dedans = (p, zone) => { let o = false; for (const l of zone) for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) o = !o; return o; };
  const cadre = zone => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const l of zone) for (const p of l) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; };

  // Quelques secteurs dispersés dans la zone, choisis pour que leur relief convienne au dénivelé demandé
  async function secteurs(zone, o, altitudes) {
    let g = o.graine || 7; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647, b = cadre(zone), kx = M * Math.cos(b[1] * RAD), l = []; let n = 0; alea();
    while (l.length < 40 && n < 4000) { n++; const p = [b[0] + (b[2] - b[0]) * alea(), b[1] + (b[3] - b[1]) * alea()]; if (dedans(p, zone)) l.push({ p, note: alea() * .5 }); }
    if (!l.length) throw new Error('vide'); const aire = (b[2] - b[0]) * kx * (b[3] - b[1]) * M * l.length / n, nb = Math.max(1, Math.min(o.km <= 15 ? 4 : o.km <= 30 ? 3 : 2, Math.round(aire / 1.5e7)));
    const pts = l.flatMap(({ p }) => [[0, 0], [1200, 0], [-1200, 0], [0, 1200], [0, -1200]].map(([x, y]) => [+(p[0] + x / kx).toFixed(5), +(p[1] + y / M).toFixed(5)]));
    try { const z = (await Promise.all([0, 100].map(i => altitudes(pts.slice(i, i + 100)).catch(() => [])))).flat(); if (z.length === pts.length) { const vise = (o.dplus[0] + o.dplus[1]) / 2 / o.km * 6 + 15; l.forEach((s, i) => { const h = z.slice(i * 5, i * 5 + 5).filter(v => v > -100); if (h.length) s.note += Math.abs(Math.log((Math.max(...h) - Math.min(...h) + 15) / vise)); }); } } catch { /* sans relief : au hasard */ }
    l.sort((a, b) => a.note - b.note); const R = [], ecart = Math.sqrt(aire / nb); for (const e of [.8, .5, .25, 0]) for (const s of l) if (R.length < nb && !R.includes(s) && R.every(r => root.Parcours.dist(r.p, s.p) > e * ecart)) R.push(s);
    return R.map(s => s.p.map(v => +v.toFixed(5)));
  }

  // charger(o, suivi) puis calculer(graphe, o, suivi) dans chaque secteur ; un secteur sans résultat n'arrête pas les autres
  async function chercher(o, { charger, calculer, altitudes, suivi, arrete }) {
    let zone; try { zone = await zoneDe(o.centre, o.minutes); } catch { throw new Error('Aucune route accessible en voiture près de ce départ.'); }
    const S = await secteurs(zone, o, altitudes), part = S.map(() => 0), l = S.map(c => ({ c, o: { ...o, centre: c, rayon: RAYON, zone, nb: Math.ceil(15 / S.length) + 2, budget: 12000 / S.length } })); let i = 0, panne = null, R = [], osm = true, manque = 0, etranger = 0;
    await Promise.all([0, 1].map(async () => { while (i < l.length) { const k = i++; try { l[k].g = await charger(l[k].o, (_, p) => { part[k] = p; suivi('Chargement des chemins', part.reduce((a, b) => a + b, 0) / l.length); }); } catch (e) { if (e.name === 'AbortError') throw e; panne = e; } part[k] = 1; } }));
    for (const [k, s] of l.entries()) { if (!s.g || arrete()) continue; try { const r = calculer(s.g.graphe, s.o, (_, p) => suivi(`Secteur ${k + 1} sur ${l.length}`, (k + p) / l.length)); r.parcours.forEach(p => { p.secteur = s.c; }); R.push(...r.parcours); osm &&= !!s.g.osm; manque += s.g.manquants; etranger += s.g.etranger || 0; } catch (e) { panne = e; } s.g = null; await new Promise(f => setTimeout(f)); }
    if (!R.length) throw panne || new Error('Aucune boucle trouvée. Change la distance, la durée ou les filtres.');
    // Le respect de la demande d'abord, comme dans un seul secteur
    const ordre = (a, b) => !!a.graves - !!b.graves || !!a.manque.length - !!b.manque.length || (o.tuiles ? a.manque.length - b.manque.length || (b.carres || 0) - (a.carres || 0) : 0) || (o.inedit && !a.manque.length ? Math.round((b.inedit || 0) * 10) - Math.round((a.inedit || 0) * 10) : 0) || a.note - b.note; R.sort(ordre);
    // Chaque secteur garde au moins trois parcours conformes, pour varier les destinations
    const vus = new Map(), tete = R.filter(p => { const k = p.secteur.join(), n = vus.get(k) || 0; if (n > 2 || p.manque.length) return false; vus.set(k, n + 1); return true; }); R = [...tete, ...R.filter(p => !tete.includes(p))].slice(0, 15).sort(ordre);
    return { parcours: R, osm, manquants: manque, etranger, cercle: zone.cercle };
  }
  root.Isochrone = { lire, zoneDe, cercle, dedans, cadre, secteurs, chercher, RAYON, MAXI, dehors };
})(typeof self !== 'undefined' ? self : globalThis);
