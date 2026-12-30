// Prévisions Météo-France (AROME puis ARPEGE) ou du service allemand (ICON-EU) lues chez Open-Meteo, sans clé : nuages, pluie et neige heure par heure sur une grille autour de la carte
(root => {
  // Une seule grille, fixe au sol, à tous les zooms : un même lieu garde la même valeur de près comme de loin. 13 x 19 points espacés de 14 km, soit 170 km sur 250
  const NX = 13, NY = 19, CX = 6, CY = 9, NN = NX * NY, P = .125, PX = P * 1.5, PAS = 3, H = 48, CH = ['precipitation', 'snowfall', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'], garde = new Map(), points = new Map();
  const MODELES = { arome: 'meteofrance_seamless', icon: 'icon_eu' }; // icon_eu : celui que Ventusky montre d'office en Europe
  // La zone déjà lue suffit tant que la vue tient dedans. Sinon elle glisse d'un nombre entier de points : les valeurs communes ne changent pas
  const cadre = (c, zoom, m = 'arome', g) => { const l = zoom < 9 ? [2.2, 2.2] : [3.8, 6]; if (g && Math.abs(c[0] - g.x) < PX * l[0] && Math.abs(c[1] - g.y) < P * l[1]) return { m, x: g.x, y: g.y }; return { m, x: Math.round(c[0] / PX / PAS) * PX * PAS, y: Math.round(c[1] / P / PAS) * P * PAS }; };
  const cle = g => [g.m, g.x.toFixed(3), g.y.toFixed(3)].join();
  // Le service donne à 15 h la pluie tombée de 14 h à 15 h. Ici, 15 h veut dire « de 15 h à 16 h » : ce qui attend quelqu'un qui part à 15 h
  const cumul = c => /^(precip|snow)/.test(c) ? 1 : 0;
  const url = (la, lo, champs, modele) => `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=${champs}&models=${modele}&forecast_hours=${H + 1}&timeformat=unixtime&timezone=UTC`;
  // Le service gratuit compte chaque point lu : 600 par minute. Un point déjà lu dans l'heure n'est jamais redemandé (seule la partie nouvelle d'une zone est lue),
  // et si la minute est déjà bien remplie, on attend au lieu d'aller jusqu'au refus
  const lus = new Map(), MAX = 575; let compte = [], bloque = null;
  const depense = n => compte.push([Date.now(), n]), attente = n => { const t = Date.now(); compte = compte.filter(q => t - q[0] < 61000); let s = compte.reduce((a, q) => a + q[1], 0), d = 0; for (const [q, k] of compte) { if (s + n <= MAX) break; s -= k; d = q + 61000 - t; } return d; };
  const pause = d => Object.assign(new Error('patience'), { dans: Math.max(1000, d) });
  // Refus du service : selon la limite atteinte, on reprend dans une minute ou on attend l'heure suivante, ou le lendemain
  async function refus(r) { const m = await r.json().then(j => String(j.reason), () => ''), d = Date.now(); if (/daily/i.test(m)) { bloque = { quoi: 'jour', fin: Math.min(d + 36e5, new Date(d).setUTCHours(24, 0, 0, 0)) }; throw new Error('jour'); } if (/hour/i.test(m)) { bloque = { quoi: 'heure', fin: Math.min(d + 6e5, (Math.floor(d / 36e5) + 1) * 36e5) }; throw new Error('heure'); } depense(MAX); throw pause(61000); }
  async function lirePoints(quoi, la, lo, I, champs, modele, signal) {
    const h = Math.floor(Date.now() / 36e5), k = i => [quoi, la[i], lo[i], h].join(), manque = I.filter(i => !lus.has(k(i)));
    if (manque.length) {
      depense(manque.length); let r; try { r = await fetch(url(manque.map(i => la[i]), manque.map(i => lo[i]), champs, modele), { priority: 'low', signal }); } catch { throw new Error('reseau'); }
      if (r.status === 429) return refus(r); if (!r.ok) throw new Error('service'); const l = [].concat(await r.json()); if (l.length !== manque.length || l.some(q => !q?.hourly?.time?.length)) throw new Error('service');
      for (const q of lus.keys()) if (!q.endsWith(',' + h)) lus.delete(q); manque.forEach((i, j) => lus.set(k(i), l[j])); while (lus.size > 4000) lus.delete(lus.keys().next().value);
    }
    const l = I.map(i => lus.get(k(i))); if (l.some(q => q?.hourly.time[0] !== l[0]?.hourly.time[0])) { I.forEach(i => lus.delete(k(i))); throw pause(1000); } return l; // lu à cheval sur deux heures : à relire
  }
  async function charger(c, zoom, modele, signal, avant) {
    const g = cadre(c, zoom, modele, avant), k = cle(g), a = garde.get(k); if (a && Math.floor(Date.now() / 36e5) === Math.floor(a.lu / 36e5)) return a;
    const la = [], lo = [], A = [], champs = g.m === 'icon' ? [...CH, 'precipitation_probability'] : CH; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { if (i % PAS === 0 && j % PAS === 0) A.push(j * NX + i); la.push(+(g.y + (CY - j) * P).toFixed(4)); lo.push(+(g.x + (i - CX) * PX).toFixed(4)); }
    const ferme = bloque && Date.now() < bloque.fin; if (!ferme) bloque = null; const tous = la.map((_, i) => i), h = Math.floor(Date.now() / 36e5), manque = tous.filter(i => !lus.has([g.m, la[i], lo[i], h].join())).length; // tout est connu : rien ne retient l'affichage
    if (manque) { if (ferme) throw new Error(bloque.quoi); const d = attente(manque + A.filter(i => !lus.has(['x', la[i], lo[i], h].join())).length); if (d > 0) throw pause(d); }
    // À part, un point sur trois : le vent, et le risque de pluie d'ICON car AROME n'en donne pas. Ni retard ni blocage si cette lecture échoue
    const annexe = ferme ? null : lirePoints('x', la, lo, A, 'precipitation_probability,wind_speed_10m,wind_direction_10m', MODELES.icon, AbortSignal.timeout(8000)).catch(() => null);
    const l = await lirePoints(g.m, la, lo, tous, champs, MODELES[g.m], AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : signal);
    const n = Math.min(H, ...l.map(q => q.hourly.time.length - 1)), v = Object.fromEntries([...CH, 'precipitation_probability'].map(c => [c, new Float32Array(n * NN).fill(NaN)])); l.forEach((q, i) => { for (const c of champs) for (let h = 0; h < n; h++) v[c][h * NN + i] = q.hourly[c]?.[h + cumul(c)] ?? NaN; });
    // Fin de prévision absente pour un modèle court : la durée s'arrête à la dernière heure complète
    let t = n; while (t > 1 && v.precipitation.subarray((t - 1) * NN, t * NN).some(Number.isNaN)) t--; if (t < 2) throw new Error('service');
    const T = v.cloud_cover, B = v.cloud_cover_low, M = v.cloud_cover_mid, Z = v.cloud_cover_high, R = v.precipitation_probability;
    for (let i = 0; i < T.length; i++) { if (Number.isNaN(T[i])) T[i] = 0; if (Number.isNaN(B[i]) || Number.isNaN(M[i])) { B[i] = T[i]; M[i] = 0; } if (Number.isNaN(Z[i])) Z[i] = 0; if (Number.isNaN(v.snowfall[i])) v.snowfall[i] = 0; }
    const o = { ...g, cle: k, n: t, h0: l[0].hourly.time[0] * 1000, lu: Date.now(), vent: [1, 0], source: g.m === 'icon' ? '' : 'ICON', c: [v.precipitation, v.snowfall, T, B, M, Z, R] }, lx = await annexe;
    if (Array.isArray(lx) && lx.length === A.length && lx[0]?.hourly?.time?.[0] * 1000 === o.h0) {
      let vx = 0, vy = 0; for (const q of lx) for (let h = 0; h < t; h++) { const s = q?.hourly?.wind_speed_10m?.[h] || 0, d = (q?.hourly?.wind_direction_10m?.[h] || 0) * Math.PI / 180; vx -= s * Math.sin(d); vy += s * Math.cos(d); } const w = Math.hypot(vx, vy); if (w) o.vent = [vx / w, vy / w];
      const W = CX * 2 / PAS + 1, K = CY * 2 / PAS + 1; if (g.m !== 'icon') for (let h = 0; h < t; h++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = Math.min(W - 2, Math.floor(i / PAS)), b = Math.min(K - 2, Math.floor(j / PAS)), x = i / PAS - a, y = j / PAS - b, q = (b, a) => lx[b * W + a]?.hourly?.precipitation_probability?.[h + 1] ?? NaN; R[(h * NY + j) * NX + i] = (q(b, a) * (1 - x) + q(b, a + 1) * x) * (1 - y) + (q(b + 1, a) * (1 - x) + q(b + 1, a + 1) * x) * y; }
    }
    garde.set(k, o); if (garde.size > 6) garde.delete(garde.keys().next().value); return o;
  }
  // Un seul point, lu à l'endroit exact : tout le détail du modèle, heure par heure
  async function point(c, modele) {
    const k = [modele, c[0].toFixed(3), c[1].toFixed(3)].join(), a = points.get(k); if (a && Math.floor(Date.now() / 36e5) === Math.floor(a.lu / 36e5)) return a;
    const lire = (champs, m) => fetch(url(c[1].toFixed(4), c[0].toFixed(4), champs, m), { priority: 'low', signal: AbortSignal.timeout(12000) }).then(r => { if (!r.ok) throw new Error('service'); return r.json(); }).then(j => (Array.isArray(j) ? j[0] : j).hourly);
    if (bloque && Date.now() < bloque.fin) throw new Error(bloque.quoi); depense(2);
    const risque = modele === 'icon' ? null : lire('precipitation_probability', MODELES.icon).catch(() => null), q = await lire(modele === 'icon' ? [...CH, 'precipitation_probability'] : CH, MODELES[modele]), x = risque ? await risque : q, h0 = q.time[0] * 1000, val = (c, h) => q[c]?.[h + cumul(c)] ?? 0, serie = [];
    for (let h = 0; h < Math.min(H, q.time.length - 1) && q.precipitation[h + 1] != null; h++) { const T = val('cloud_cover', h) / 100, r = x?.time?.[0] === q.time[0] ? x.precipitation_probability?.[h + 1] : null, etages = q.cloud_cover_low?.[h] == null || q.cloud_cover_mid?.[h] == null ? [T, 0, val('cloud_cover_high', h) / 100] : [val('cloud_cover_low', h) / 100, val('cloud_cover_mid', h) / 100, val('cloud_cover_high', h) / 100]; serie.push({ pluie: val('precipitation', h), neige: val('snowfall', h), nuages: T, epais: epais([0, 0, 0, ...etages]), risque: r == null ? NaN : r / 100 }); }
    if (serie.length < 2) throw new Error('service'); const o = { h0, serie, lu: Date.now() }; points.set(k, o); if (points.size > 40) points.delete(points.keys().next().value); return o;
  }
  // Nombre de points qu'il faudrait demander au service pour lire la vue : 0 si tout est déjà connu
  function cout(c, zoom, modele, avant) { const g = cadre(c, zoom, modele, avant), h = Math.floor(Date.now() / 36e5), a = garde.get(cle(g)); if (a && Math.floor(a.lu / 36e5) === h) return 0; let n = 0; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (!lus.has([g.m, +(g.y + (CY - j) * P).toFixed(4), +(g.x + (i - CX) * PX).toFixed(4), h].join())) n++; return n; }
  const place = (g, lon, lat) => [(lon - g.x) / PX + CX, (g.y - lat) / P + CY];
  // Valeurs en un point et à une heure quelconques : [pluie mm/h, neige cm/h, nuages, bas, moyens, hauts, risque de pluie], nuages et risque de 0 à 1, risque NaN si le modèle ne le donne pas
  function lire(g, lon, lat, h, s = []) {
    const [px, py] = place(g, lon, lat), x = Math.max(0, Math.min(NX - 1.001, px)), y = Math.max(0, Math.min(NY - 1.001, py)), t = Math.max(0, Math.min(g.n - 1.001, h)), i = Math.floor(x), j = Math.floor(y), k = Math.floor(t), u = x - i, v = y - j, w = t - k, a = k * NN + j * NX + i, b = a + NN;
    for (let c = 0; c < 7; c++) { const q = g.c[c], z = o => (q[o] * (1 - u) + q[o + 1] * u) * (1 - v) + (q[o + NX] * (1 - u) + q[o + NX + 1] * u) * v; s[c] = (z(a) * (1 - w) + z(b) * w) * (c > 1 ? .01 : 1); }
    return s;
  }
  // Épaisseur du ciel : les trois étages s'additionnent, là où la couverture totale plafonne dès le premier
  const epais = v => Math.min(1, .45 * v[3] + .4 * v[4] + .15 * v[5]);
  // 1 dans la zone lue, 0 au-delà : rien n'est dessiné là où l'on ne sait rien
  const connu = (g, lon, lat) => { const [x, y] = place(g, lon, lat); return Math.max(0, Math.min(1, 1 - Math.max(-x, x - NX + 1, -y, y - NY + 1) / 1.2)); };
  // Pour la carte graphique : valeurs de tous les points à l'heure demandée [pluie, neige, épaisseur, 1]
  const S = [], noeuds = (g, h, d) => { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const v = lire(g, g.x + (i - CX) * PX + 1e-7, g.y + (CY - j) * P - 1e-7, h, S), k = (j * NX + i) * 4; d[k] = v[0]; d[k + 1] = v[1]; d[k + 2] = epais(v); d[k + 3] = 1; } };
  root.Meteo = { point, cout, NX, NY, place, noeuds, epais, connu, charger, lire, cadre, cle };
})(typeof self !== 'undefined' ? self : globalThis);
