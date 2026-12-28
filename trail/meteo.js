// Prévisions Météo-France (AROME puis ARPEGE) ou du service allemand (ICON-EU) lues chez Open-Meteo, sans clé : nuages, pluie et neige heure par heure sur une grille autour de la carte
(root => {
  const N = 7, H = 48, CH = ['precipitation', 'snowfall', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'wind_speed_10m', 'wind_direction_10m'], RATIO = 1.5, garde = new Map();
  // Maille adaptée au zoom : jamais plus fine que celle du modèle, environ 3 km
  const maille = zoom => .035 * 2 ** Math.min(5, Math.max(0, Math.ceil(12 - zoom)));
  const MODELES = { arome: 'meteofrance_seamless', icon: 'icon_eu' }; // icon_eu : celui que Ventusky montre d'office en Europe
  const cadre = (c, zoom, m = 'arome') => { const p = maille(zoom); return { m, p, x: Math.round(c[0] / p / RATIO / 2) * p * RATIO * 2, y: Math.round(c[1] / p / 2) * p * 2 }; };
  const cle = g => [g.m, g.p, g.x.toFixed(3), g.y.toFixed(3)].join();
  async function charger(c, zoom, modele, signal) {
    const g = cadre(c, zoom, modele), k = cle(g), a = garde.get(k); if (a && Date.now() - a.lu < 36e5 && Math.floor(Date.now() / 36e5) === Math.floor(a.lu / 36e5)) return a;
    const la = [], lo = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { la.push((g.y + (3 - j) * g.p).toFixed(3)); lo.push((g.x + (i - 3) * g.p * RATIO).toFixed(3)); }
    let r; try { r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=${CH}&models=${MODELES[g.m]}&forecast_hours=${H}&timeformat=unixtime&timezone=UTC`, { priority: 'low', signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : signal }); } catch { throw new Error('reseau'); }
    if (r.status === 429) throw new Error('quota'); if (!r.ok) throw new Error('service'); const l = await r.json(); if (!Array.isArray(l) || l.length !== N * N) throw new Error('service');
    const n = Math.min(H, ...l.map(q => q.hourly.time.length)), v = Object.fromEntries(CH.map(c => [c, new Float32Array(n * N * N)])); l.forEach((q, i) => { for (const c of CH) for (let h = 0; h < n; h++) v[c][h * N * N + i] = q.hourly[c]?.[h] ?? NaN; });
    // Fin de prévision absente pour un modèle court : la durée s'arrête à la dernière heure complète
    let t = n; while (t > 1 && [...v.precipitation.subarray((t - 1) * N * N, t * N * N)].some(Number.isNaN)) t--; if (t < 2) throw new Error('service');
    const T = v.cloud_cover, B = v.cloud_cover_low, M = v.cloud_cover_mid, Z = v.cloud_cover_high; let vx = 0, vy = 0;
    for (let i = 0; i < T.length; i++) { if (Number.isNaN(T[i])) T[i] = 0; if (Number.isNaN(B[i]) || Number.isNaN(M[i])) { B[i] = T[i]; M[i] = 0; } if (Number.isNaN(Z[i])) Z[i] = 0; if (Number.isNaN(v.snowfall[i])) v.snowfall[i] = 0; const s = v.wind_speed_10m[i] || 0, d = (v.wind_direction_10m[i] || 0) * Math.PI / 180; vx -= s * Math.sin(d); vy += s * Math.cos(d); }
    const w = Math.hypot(vx, vy) || 1, o = { ...g, cle: k, n: t, h0: l[0].hourly.time[0] * 1000, lu: Date.now(), vent: [vx / w, vy / w], c: [v.precipitation, v.snowfall, T, B, M, Z] };
    garde.set(k, o); if (garde.size > 12) garde.delete(garde.keys().next().value); return o;
  }
  // Valeurs en un point et à une heure quelconques : [pluie mm/h, neige cm/h, nuages, bas, moyens, hauts], nuages de 0 à 1
  function lire(g, lon, lat, h, s = []) {
    const x = Math.max(0, Math.min(N - 1.001, (lon - g.x) / g.p / RATIO + 3)), y = Math.max(0, Math.min(N - 1.001, (g.y - lat) / g.p + 3)), t = Math.max(0, Math.min(g.n - 1.001, h)), i = Math.floor(x), j = Math.floor(y), k = Math.floor(t), u = x - i, v = y - j, w = t - k, a = k * N * N + j * N + i, b = a + N * N;
    for (let c = 0; c < 6; c++) { const q = g.c[c], z = o => (q[o] * (1 - u) + q[o + 1] * u) * (1 - v) + (q[o + N] * (1 - u) + q[o + N + 1] * u) * v; s[c] = (z(a) * (1 - w) + z(b) * w) * (c > 1 ? .01 : 1); }
    return s;
  }
  root.Meteo = { charger, lire, cadre, cle, RATIO };
})(typeof self !== 'undefined' ? self : globalThis);
