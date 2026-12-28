// Où en est-on sur le parcours ? Calcul seul, sans carte ni écran. La position ne quitte jamais l'appareil.
(function (root) {
  const M = 111195, RAD = Math.PI / 180, ecartCap = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  function creer(pts, plusTotal, { velo = false, virages: donnes } = {}) {
    const VMAX = velo ? 25 : 7, VMOY = velo ? 6 : 2.2; // mètres par seconde
    const kx = M * Math.cos(pts[0][1] * RAD), xy = p => [(p[0] - pts[0][0]) * kx, (p[1] - pts[0][1]) * M], P = pts.map(xy), n = P.length, cum = [0], up = [0]; let ref = pts[0][2] || 0;
    for (let i = 1; i < n; i++) { cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const z = pts[i][2] || 0; let u = 0; if (z - ref >= 4) { u = z - ref; ref = z; } else if (ref - z >= 4) ref = z; up.push(up[i - 1] + u); }
    const L = cum[n - 1], ku = up[n - 1] ? (plusTotal ?? up[n - 1]) / up[n - 1] : 0, rang = d => { let a = 1, b = n - 1; while (a < b) { const m = (a + b) >> 1; cum[m] < d ? a = m + 1 : b = m; } return a; };
    const point = d => { d = Math.max(0, Math.min(L, d)); const i = rang(d), u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return [0, 1].map(k => P[i - 1][k] + (P[i][k] - P[i - 1][k]) * u); };
    const plus = d => { const i = rang(Math.max(0, d)), u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return (up[i - 1] + (up[i] - up[i - 1]) * u) * ku; };
    const cap = d => { const a = point(Math.min(d, L - 40) - 5), b = point(Math.min(d, L - 40) + 35); return (Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD + 360) % 360; };
    // Meilleur endroit du parcours entre d0 et d1 : le plus proche, corrigé par la progression attendue et le sens de la marche
    function chercher(q, d0, d1, cout, marche) {
      let r = null; for (let i = rang(Math.max(0, d0)); i < n && cum[i - 1] <= d1; i++) {
        const a = P[i - 1], b = P[i], vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy; if (!l2) continue; const u = Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / l2)), e = Math.hypot(a[0] + vx * u - q[0], a[1] + vy * u - q[1]), d = cum[i - 1] + (cum[i] - cum[i - 1]) * u;
        const c = e + cout(d) + (marche != null && e < 80 && ecartCap(cap(d), marche) > 110 ? 30 : 0); if (!r || c < r.c) r = { c, e, d, x: a[0] + vx * u, y: a[1] + vy * u, dir: (Math.atan2(vx, vy) / RAD + 360) % 360 };
      } return r;
    }
    // Virages à annoncer : seulement aux carrefours, quand la suite n'est pas évidente. Un lacet sans croisement ne dit rien.
    const virages = donnes ? [...donnes] : [], dir = (a, b) => (Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD + 360) % 360, tourne = (a, b) => ((b - a) % 360 + 540) % 360 - 180;
    if (!donnes) for (let i = 1; i < n - 1; i++) { const s = pts[i][5]; if (!s || cum[i] < 15 || cum[i] > L - 15) continue;
      const c = P[i], av = dir(point(cum[i] - 18), c), ap = dir(c, point(cum[i] + 18)), t = tourne(av, ap), autres = s.map(x => tourne(av, x)).filter(x => Math.abs(x) < 150 && Math.abs(tourne(x, t)) > 12), rival = autres.reduce((m, x) => Math.abs(x) < Math.abs(m) ? x : m, 999);
      let quoi = ''; const cote = t > 0 ? 'à droite' : 'à gauche', a = Math.abs(t);
      if (a > 172) quoi = 'demi-tour'; else if (a > 135) quoi = 'virage serré ' + cote; else if (a > 55) quoi = cote; else if (Math.abs(rival) < 40 && autres.length) quoi = 'reste ' + (tourne(rival, t) > 0 ? 'à droite' : 'à gauche'); else if (a > 30) quoi = 'légèrement ' + cote;
      if (quoi && !(virages.length && cum[i] - virages[virages.length - 1].d < 12)) virages.push({ d: cum[i], quoi });
    }
    let fil = [], doute = 0; // derniers points, et distance parcourue depuis que le cap du GPS les contredit
    let d = null, max = 0, sur = false, t0 = 0, prem = null, marche = null, loin = 0, hors = false, envers = 0;
    return {
      L, plus, alt: d => { d = Math.max(0, Math.min(L, d)); const i = rang(d), u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), a = pts[i - 1][2], b = pts[i][2]; return a == null || b == null ? null : a + (b - a) * u; }, cap, point, virages, xy, ll: d => { const [x, y] = point(d); return [pts[0][0] + x / kx, pts[0][1] + y / M]; },
      reprendre: (v, t = 0) => { d = max = v; sur = true; t0 = t; }, // t : heure du dernier point connu, pour ne pas chercher trop loin
      avancer({ p, precision = 10, t = Date.now(), cap: capGps = null, vitesse = null }) {
        const q = xy(p); prem ||= q;
        // Cap : jamais la boussole. Celui du GPS, contrôlé par la direction des derniers points ; s'il les contredit sur plus de 20 m, ce sont eux qui comptent.
        if (precision <= 80) {
          const av = fil[fil.length - 1]; if (av && t - av[2] > 30000) { fil = []; doute = 0; } const base = Math.max(velo ? 15 : 18, Math.min(40, precision * 1.5)), pas = av ? Math.hypot(q[0] - av[0], q[1] - av[1]) : 0; let j = fil.length - 1; while (j >= 0 && Math.hypot(q[0] - fil[j][0], q[1] - fil[j][1]) < base) j--;
          const trace = j < 0 ? null : (Math.atan2(q[0] - fil[j][0], q[1] - fil[j][1]) / RAD + 360) % 360, gps = vitesse > .8 && capGps != null && isFinite(capGps); doute = gps && trace != null && ecartCap(capGps, trace) > 50 ? doute + pas : 0;
          if (gps && doute < base * 1.4) marche = capGps; else if (trace != null && (gps || pas > .5)) marche = trace; fil.push([q[0], q[1], t]); if (fil.length > 60) fil.shift();
        }
        const flou = precision > 80, seuil = Math.max(velo ? 28 : 35, Math.min(60, precision) * 1.3), dt = t0 ? Math.max(0, (t - t0) / 1000) : sur ? 3600 : 0; t0 = t; let r;
        // Au début, on cherche partout, départ favorisé. Ensuite, autour de la progression attendue : les croisements ne trompent pas.
        if (sur) { const av = Math.max(90, dt * VMAX), at = d + Math.min(dt, 3600) * (dt > 20 ? VMOY : 0); r = chercher(q, d - 100, d + av, v => 20 * Math.abs(v - at) / (av + 100), marche); if (!r || r.e > seuil) { const g = chercher(q, 0, L, v => 20 * Math.abs(v - at) / L, marche); if (g && (!r || g.e < 25 || g.e < r.e / 2)) r = g; } }
        else { r = chercher(q, 0, L, v => 15 * v / L + (v > L * .9 ? 40 : 0), marche); if (marche != null && Math.hypot(q[0] - prem[0], q[1] - prem[1]) > 25 && r.e < seuil) sur = true; }
        if (!flou) { if (r.e > seuil) loin++; else if (r.e < seuil * .75) loin = 0; const h = loin >= 3 || (loin > 0 && (hors || !sur)); hors = h; if (!hors && !loin) { envers = d != null && marche != null && ecartCap(cap(r.d), marche) > 120 && r.d < d - .5 ? envers + (d - r.d) : r.d > d ? 0 : envers; d = r.d; max = Math.max(max, d); } else if (d == null) d = r.d; }
        else if (d == null) d = r.d;
        const cote = marche == null ? '' : (dx => dx > 0 ? 'droite' : 'gauche')((r.x - q[0]) * Math.cos(marche * RAD) - (r.y - q[1]) * Math.sin(marche * RAD));
        return { d, reste: L - d, plusReste: Math.max(0, plus(L) - plus(d)), ecart: r.e, cote, hors, flou, precision, marche, cap: hors || flou ? marche : cap(d), envers: envers > 60, fini: sur && !hors && max > L * .6 && d > L - 30, pres: [pts[0][0] + r.x / kx, pts[0][1] + r.y / M], sur: { x: r.x, y: r.y, e: r.e, dir: r.dir } };
      },
    };
  }
  root.Suivi = { creer };
})(typeof self !== 'undefined' ? self : globalThis);
