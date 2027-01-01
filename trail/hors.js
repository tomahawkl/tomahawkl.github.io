// Cartes gardées sur l'appareil : un secteur choisi ou les abords d'un parcours. Une zone = un cache à son nom, donc supprimable d'un coup.
(function (root) {
  const RAD = Math.PI / 180, M = 111195, MO = 1048576;
  const WMTS = 'https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg';
  // Adresses identiques à celles demandées par la carte ; poids moyens mesurés, en Ko
  const COUCHES = {
    ign: { u: 'https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf', min: 4, max: 15, fin: 16, ko: z => ({ 10: 131, 11: 57, 12: 44, 13: 105, 14: 44, 15: 18, 16: 6 })[z] || 60 },
    relief: { u: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', min: 4, max: 13, fin: 13, ko: () => 110 },
    monde: { u: 'https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf', min: 11, max: 14, fin: 14, ko: z => z > 13 ? 16 : 45 },
    photo: { u: WMTS, min: 8, max: 16, fin: 17, ko: () => 16 },
  };
  const LETTRES = ['Regular', 'Semibold', 'Bold', 'Italic'].flatMap(p => ['0-255', '256-511', '8192-8447'].map(r => `https://data.geopf.fr/annexes/ressources/vectorTiles/fonts/${encodeURIComponent('Source Sans Pro ' + p)}/${r}.pbf`));
  const X = (o, n) => (o + 180) / 360 * n, Y = (a, n) => (1 - Math.asinh(Math.tan(a * RAD)) / Math.PI) / 2 * n;
  const autour = (pts, m) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of pts) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } const y = m / M, x = y / Math.cos(b[1] * RAD); return [b[0] - x, b[1] - y, b[2] + x, b[3] + y]; };

  // Carte des pays voisins : seulement les tuiles qui sortent de France. Le service limite un enregistrement à 3 000 tuiles
  const enFrance = (z, x, y) => { const n = 2 ** z, o = i => i / n * 360 - 180, a = i => Math.atan(Math.sinh(Math.PI * (1 - 2 * i / n))) / RAD; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (!root.Monde.enFrance([o(x + i / 4), a(y + j / 4)])) return false; return true; };
  // Liste des tuiles d'une zone. Rectangle jusqu'au niveau « max » ; le long d'un parcours, 700 m de part et d'autre, un niveau de plus
  function plan({ b, pts, photo }) {
    const l = new Map();
    for (const k in COUCHES) { if (k === 'photo' && !photo) continue; const c = COUCHES[k]; let nb = 0;
      const mettre = (z, x, y) => { const n = 2 ** z; if (x < 0 || y < 0 || x >= n || y >= n) return; if (k === 'monde' && (enFrance(z, x, y) || ++nb > 3000)) return; l.set(c.u.replace('{z}', z).replace('{x}', x).replace('{y}', y), c.ko(z)); };
      const large = pts ? 13 : c.max;
      for (let z = c.min; z <= Math.min(large, c.max); z++) { const n = 2 ** z, m = z >= 9 && z <= 12 ? 1 : 0; for (let x = Math.floor(X(b[0], n)) - m; x <= Math.floor(X(b[2], n)) + m; x++) for (let y = Math.floor(Y(b[3], n)) - m; y <= Math.floor(Y(b[1], n)) + m; y++) mettre(z, x, y); }
      if (pts) for (let z = large + 1; z <= c.fin; z++) { const n = 2 ** z; let av = null; for (const p of pts) { if (av && Parcours.dist(av, p) < 120) continue; av = p; const q = autour([p], 700); for (let x = Math.floor(X(q[0], n)); x <= Math.floor(X(q[2], n)); x++) for (let y = Math.floor(Y(q[3], n)); y <= Math.floor(Y(q[1], n)); y++) mettre(z, x, y); } }
    }
    let ko = 0; for (const v of l.values()) ko += v; return { urls: [...l.keys()], octets: ko * 1024 };
  }
  const chemins = b => { const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], d = Math.max((b[3] - b[1]) * M, (b[2] - b[0]) * M * Math.cos(c[1] * RAD)) / 2; return Parcours.tuiles(c, d).filter(t => t.b[0] < b[2] && t.b[2] > b[0] && t.b[1] < b[3] && t.b[3] > b[1]); };
  const estimer = z => { const p = plan(z); return { nb: p.urls.length, octets: p.octets + chemins(z.b).length * .35 * MO }; };

  // ---------- Registre ----------
  let file = Promise.resolve();
  const lister = async () => (await root.Cache.lire('zones')) || [];
  const modifier = f => file = file.then(async () => { const l = await lister(); const n = f(l) || l; await root.Cache.poser('zones', n); return n; });
  const majZone = (id, o) => modifier(l => { const z = l.find(z => z.id === id); if (z) Object.assign(z, o); });

  // ---------- Enregistrement, reprise et actualisation ----------
  async function enregistrer(zone, { suivi = () => {}, debut = () => {}, signal, neuf = false } = {}) {
    if (!root.caches) throw new Error('indisponible');
    root.navigator.storage?.persist?.().catch(() => {}); // demande au navigateur de ne pas faire le ménage tout seul
    const { urls } = plan(zone), voies = chemins(zone.b), total = urls.length + voies.length + LETTRES.length, c = await caches.open('zone-' + zone.id), L = await caches.open('lettres'); let fait = 0, octets = 0, rate = 0, i = 0;
    await modifier(l => { const a = l.findIndex(z => z.id === zone.id), z = { ...zone, date: neuf ? zone.date : Date.now(), octets: zone.octets || 0, fini: neuf && !!zone.fini, voies: voies.map(t => t.cle) }; delete z.suivi; if (a >= 0) l[a] = { ...l[a], ...z }; else l.unshift(z); }); debut();
    const lire = async u => { for (let k = 0; ; k++) { try { const r = await fetch(u, { signal, cache: neuf ? 'reload' : 'default' }); if (r.status === 404 || r.status === 204 || r.status === 400) return null; if (!r.ok) throw new Error('http ' + r.status); return r; } catch (e) { if (signal?.aborted || k > 1 || root.navigator.onLine === false) throw e; await new Promise(k2 => setTimeout(k2, 700 * (k + 1))); } } };
    const taches = [
      ...voies.map(t => async () => { const r = await root.Cache.ign(t, signal, neuf); if (r.sansEtranger) rate += 100; octets += JSON.stringify(r).length; }),
      ...LETTRES.map(u => async () => { if (await L.match(u)) return; const r = await lire(u); if (r) await L.put(u, r); }),
      ...urls.map(u => async () => {
        const a = neuf ? null : await c.match(u) || await caches.match(u, { ignoreVary: true }), r = a || await (u.includes('openfreemap') ? root.Monde.tour(() => lire(u)) : lire(u)); if (!r) return; const type = r.headers.get('content-type'), d = await r.arrayBuffer(); octets += d.byteLength;
        if (a && await c.match(u)) return; await c.put(u, new Response(d, { headers: { 'content-type': type || 'application/octet-stream' } }));
      }),
    ];
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < taches.length) { if (signal?.aborted) return; const t = taches[i++]; try { await t(); } catch (e) { if (signal?.aborted) return; if (/quota/i.test(e.name + e.message)) { i = taches.length; throw new Error('place'); } rate++; if (root.navigator.onLine === false) { i = taches.length; return; } } suivi(++fait / total); }
    })).catch(async e => { if (!neuf) await majZone(zone.id, { octets }); throw e; });
    const fini = !signal?.aborted && fait >= total && rate <= total * .01; if (fini || !neuf) await majZone(zone.id, { octets, fini, date: Date.now() }); return fini; // actualisation ratée : l'ancienne carte reste entière
  }
  async function supprimer(id) {
    const l = await lister(), z = l.find(z => z.id === id), reste = l.filter(z => z.id !== id); await caches.delete('zone-' + id);
    const utiles = new Set(reste.flatMap(z => z.voies || [])); for (const k of z?.voies || []) if (!utiles.has(k)) { await root.Cache.oublier('ign:' + k); await root.Cache.oublier('monde:' + k); await root.Cache.oublier('mondev:' + k); }
    await modifier(l => l.filter(z => z.id !== id));
  }
  // ---------- Ce que l'appareil a déjà, à montrer sur la carte ----------
  // Cartes gardées : cases de 800 m environ réunies en un seul contour. Chemins lus par les recherches : un cadre par secteur, selon le sport (les données à pied, VTT et route sont différentes)
  const coinT = (x, y, n) => [x / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / RAD];
  function cases(zones) {
    const n = 2 ** 15, s = new Set(), mettre = b => { for (let x = Math.floor(X(b[0], n)); x <= Math.floor(X(b[2], n)); x++) for (let y = Math.floor(Y(b[3], n)); y <= Math.floor(Y(b[1], n)); y++) s.add(x + ',' + y); };
    for (const z of zones) { if (!z.pts) { mettre(z.b); continue; } let av = null; for (const p of z.pts) { if (av && Parcours.dist(av, p) < 120) continue; av = p; mettre(autour([p], 700)); } } return s;
  }
  function contourC(s, etat) {
    const n = 2 ** 15, a = (x, y) => s.has(x + ',' + y), bords = [], plein = [], L = [...s].map(k => k.split(',').map(Number)).sort((p, q) => p[1] - q[1] || p[0] - q[0]), c = (x, y) => coinT(x, y, n);
    for (const [x, y] of L) {
      if (!a(x - 1, y)) { let f = x + 1; while (a(f, y)) f++; plein.push([[c(x, y), c(f, y), c(f, y + 1), c(x, y + 1), c(x, y)]]); }
      for (const d of [0, 1]) { const dehors = i => a(i, y) && !a(i, y + (d ? 1 : -1)), m = i => a(x, i) && !a(x + (d ? 1 : -1), i); if (dehors(x) && !dehors(x - 1)) { let f = x + 1; while (dehors(f)) f++; bords.push([c(x, y + d), c(f, y + d)]); } if (m(y) && !m(y - 1)) { let f = y + 1; while (m(f)) f++; bords.push([c(x + d, y), c(x + d, f)]); } }
    }
    return [{ type: 'Feature', properties: { g: etat }, geometry: { type: 'MultiPolygon', coordinates: plein } }, { type: 'Feature', properties: { g: etat }, geometry: { type: 'MultiLineString', coordinates: bords } }];
  }
  const LUS = { pied: [['ign:'], ['monde:'], .06, .04], vtt: [['velo:'], ['mondev:'], .06, .04], route: [['r4:', 'r5:'], ['monder:', 'monderl:'], .24, .16] };
  async function stock(genre) {
    const [fr, ailleurs, TX, TY] = LUS[genre], cles = new Set(await root.Cache.cles()), vus = new Set(), P = []; const a = (l, k) => l.some(p => cles.has(p + k));
    for (const c of cles) { if (typeof c !== 'string') continue; const p = [...fr, ...ailleurs].find(p => c.startsWith(p)), k = p && c.slice(p.length); if (!k || vus.has(k) || !/^-?\d+_-?\d+$/.test(k)) continue; vus.add(k); const [i, j] = k.split('_').map(Number), b = [i * TX, j * TY, (i + 1) * TX, (j + 1) * TY].map(v => +v.toFixed(4)), ou = root.Monde.situer({ b });
      if ((ou === 'hors' || a(fr, k)) && (ou === 'fr' || a(ailleurs, k))) P.push([[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]]); } // sur la frontière, il faut les deux pays
    const z = await lister(), finies = z.filter(z => z.fini), autres = z.filter(z => !z.fini), f = []; if (P.length) f.push({ type: 'Feature', properties: { g: 'lu' }, geometry: { type: 'MultiPolygon', coordinates: P } });
    if (finies.length) f.push(...contourC(cases(finies), 'garde')); if (autres.length) f.push(...contourC(cases(autres), 'partiel')); return { secteurs: P.length, cartes: finies.length, partielles: autres.length, carte: { type: 'FeatureCollection', features: f } };
  }
  root.Hors = { stock, plan, estimer, lister, enregistrer, supprimer, renommer: (id, nom) => majZone(id, { nom }), autour, possible: () => !!(root.caches && root.navigator.serviceWorker) };
})(self);
