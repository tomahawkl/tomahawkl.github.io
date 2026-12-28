// Prévisions Météo-France (AROME puis ARPEGE) ou du service allemand (ICON-EU) lues chez Open-Meteo, sans clé : nuages, pluie et neige heure par heure sur une grille autour de la carte
(root => {
  const N = 9, C0 = (N - 1) / 2, H = 48, CH = ['precipitation', 'snowfall', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'wind_speed_10m', 'wind_direction_10m', 'precipitation_probability'], RATIO = 1.5, garde = new Map();
  // Maille adaptée au zoom : jamais plus fine que celle du modèle, environ 3 km
  const maille = zoom => .035 * 2 ** Math.min(5, Math.max(0, Math.ceil(10.5 - zoom)));
  const MODELES = { arome: 'meteofrance_seamless', icon: 'icon_eu' }; // icon_eu : celui que Ventusky montre d'office en Europe
  // Un petit déplacement garde la zone déjà lue
  const cadre = (c, zoom, m = 'arome', g) => { const p = maille(zoom); if (g?.p === p && Math.abs(c[0] - g.x) < p * RATIO * 1.6 && Math.abs(c[1] - g.y) < p * 1.6) return { m, p, x: g.x, y: g.y }; return { m, p, x: Math.round(c[0] / p / RATIO / 2) * p * RATIO * 2, y: Math.round(c[1] / p / 2) * p * 2 }; };
  const cle = g => [g.m, g.p, g.x.toFixed(3), g.y.toFixed(3)].join();
  async function charger(c, zoom, modele, signal, avant) {
    const g = cadre(c, zoom, modele, avant), k = cle(g), a = garde.get(k); if (a && Date.now() - a.lu < 36e5 && Math.floor(Date.now() / 36e5) === Math.floor(a.lu / 36e5)) return a;
    const la = [], lo = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { la.push((g.y + (C0 - j) * g.p).toFixed(3)); lo.push((g.x + (i - C0) * g.p * RATIO).toFixed(3)); }
    // AROME ne donne pas de risque de pluie : celui d'ICON, sur neuf points, sans retarder ni bloquer le reste
    const I3 = [0, C0, N - 1], risque = g.m === 'arome' ? fetch(`https://api.open-meteo.com/v1/forecast?latitude=${I3.flatMap(j => I3.map(i => la[j * N + i]))}&longitude=${I3.flatMap(j => I3.map(i => lo[j * N + i]))}&hourly=precipitation_probability&models=${MODELES.icon}&forecast_hours=${H}&timeformat=unixtime&timezone=UTC`, { priority: 'low', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null) : null;
    let r; try { r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=${CH}&models=${MODELES[g.m]}&forecast_hours=${H}&timeformat=unixtime&timezone=UTC`, { priority: 'low', signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : signal }); } catch { throw new Error('reseau'); }
    if (r.status === 429) throw new Error('quota'); if (!r.ok) throw new Error('service'); const l = await r.json(); if (!Array.isArray(l) || l.length !== N * N) throw new Error('service');
    const n = Math.min(H, ...l.map(q => q.hourly.time.length)), v = Object.fromEntries(CH.map(c => [c, new Float32Array(n * N * N)])); l.forEach((q, i) => { for (const c of CH) for (let h = 0; h < n; h++) v[c][h * N * N + i] = q.hourly[c]?.[h] ?? NaN; });
    // Fin de prévision absente pour un modèle court : la durée s'arrête à la dernière heure complète
    let t = n; while (t > 1 && [...v.precipitation.subarray((t - 1) * N * N, t * N * N)].some(Number.isNaN)) t--; if (t < 2) throw new Error('service');
    const T = v.cloud_cover, B = v.cloud_cover_low, M = v.cloud_cover_mid, Z = v.cloud_cover_high; let vx = 0, vy = 0;
    for (let i = 0; i < T.length; i++) { if (Number.isNaN(T[i])) T[i] = 0; if (Number.isNaN(B[i]) || Number.isNaN(M[i])) { B[i] = T[i]; M[i] = 0; } if (Number.isNaN(Z[i])) Z[i] = 0; if (Number.isNaN(v.snowfall[i])) v.snowfall[i] = 0; const s = v.wind_speed_10m[i] || 0, d = (v.wind_direction_10m[i] || 0) * Math.PI / 180; vx -= s * Math.sin(d); vy += s * Math.cos(d); }
    const w = Math.hypot(vx, vy) || 1, o = { ...g, cle: k, n: t, h0: l[0].hourly.time[0] * 1000, lu: Date.now(), vent: [vx / w, vy / w], c: [v.precipitation, v.snowfall, T, B, M, Z, v.precipitation_probability] };
    const l3 = await risque; o.source = g.m === 'icon' ? '' : 'ICON';
    if (Array.isArray(l3) && l3.length === 9 && l3[0]?.hourly?.time?.[0] * 1000 === o.h0) for (let h = 0; h < t; h++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = Math.min(1, Math.floor(i / C0)), b = Math.min(1, Math.floor(j / C0)), x = i / C0 - a, y = j / C0 - b, q = (b, a) => l3[b * 3 + a]?.hourly?.precipitation_probability?.[h] ?? NaN; v.precipitation_probability[(h * N + j) * N + i] = (q(b, a) * (1 - x) + q(b, a + 1) * x) * (1 - y) + (q(b + 1, a) * (1 - x) + q(b + 1, a + 1) * x) * y; }
    garde.set(k, o); if (garde.size > 12) garde.delete(garde.keys().next().value); return o;
  }
  // Valeurs en un point et à une heure quelconques : [pluie mm/h, neige cm/h, nuages, bas, moyens, hauts, risque de pluie], nuages et risque de 0 à 1, risque NaN si le modèle ne le donne pas
  function lire(g, lon, lat, h, s = []) {
    const x = Math.max(0, Math.min(N - 1.001, (lon - g.x) / g.p / RATIO + C0)), y = Math.max(0, Math.min(N - 1.001, (g.y - lat) / g.p + C0)), t = Math.max(0, Math.min(g.n - 1.001, h)), i = Math.floor(x), j = Math.floor(y), k = Math.floor(t), u = x - i, v = y - j, w = t - k, a = k * N * N + j * N + i, b = a + N * N;
    for (let c = 0; c < 7; c++) { const q = g.c[c], z = o => (q[o] * (1 - u) + q[o + 1] * u) * (1 - v) + (q[o + N] * (1 - u) + q[o + N + 1] * u) * v; s[c] = (z(a) * (1 - w) + z(b) * w) * (c > 1 ? .01 : 1); }
    return s;
  }
  // Épaisseur du ciel : les trois étages s'additionnent, là où la couverture totale plafonne dès le premier
  const epais = v => Math.min(1, .45 * v[3] + .4 * v[4] + .15 * v[5]);
  // 1 dans la zone lue, 0 au-delà : rien n'est dessiné là où l'on ne sait rien
  const connu = (g, lon, lat) => { const d = Math.max(Math.abs(lon - g.x) / g.p / RATIO, Math.abs(lat - g.y) / g.p) / C0; return Math.max(0, Math.min(1, (1.2 - d) / .2)); };
  // Pour la carte graphique : place d'un point dans la grille, et valeurs des 81 points à l'heure demandée [pluie, neige, épaisseur]
  const place = (g, lon, lat) => [(lon - g.x) / g.p / RATIO + C0, (g.y - lat) / g.p + C0], S9 = [];
  const noeuds = (g, h, d) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = lire(g, g.x + (i - C0) * g.p * RATIO, g.y + (C0 - j) * g.p, h, S9); d[j * N + i].set(v[0], v[1], epais(v)); } };
  root.Meteo = { place, noeuds, epais, connu, charger, lire, cadre, cle, RATIO };
})(typeof self !== 'undefined' ? self : globalThis);
