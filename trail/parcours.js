// Moteur de parcours : réseau IGN + fiabilité OpenStreetMap, calcul entièrement local.
// Fonctionne dans une page, un Web Worker ou Node. Aucune clé.
(function (root) {
  const RAD = Math.PI / 180, M = 111195, PAS = 40;
  const SENTIER = 0, CHEMIN = 1, ROUTE = 2, LIBRE = 3; // LIBRE : tracé à la main, hors des chemins connus
  // Confiance dans le passage, du plus sûr au moins sûr
  const NIVEAUX = ['frequente', 'balise', 'connu', 'a_verifier'];
  const dist = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) * M;

  // ---------- Données ----------
  const TX = 0.06, TY = 0.04; // tuiles d'environ 4,5 km, faciles à garder en cache
  function tuiles(c, demi) {
    const dx = demi / (M * Math.cos(c[1] * RAD)), dy = demi / M, l = [];
    for (let i = Math.floor((c[0] - dx) / TX); i <= Math.floor((c[0] + dx) / TX); i++)
      for (let j = Math.floor((c[1] - dy) / TY); j <= Math.floor((c[1] + dy) / TY); j++)
        l.push({ cle: i + '_' + j, b: [i * TX, j * TY, (i + 1) * TX, (j + 1) * TY].map(v => +v.toFixed(4)) });
    return l;
  }
  // L'IGN livre environ un tronçon sur vingt sans altitude (-1000), surtout les plus récents : les écarter couperait de vraies routes.
  // Les bouts prennent l'altitude du point connu le plus proche, le reste suit entre les deux. Points en dernière position de chaque tronçon.
  function completer(l) {
    const bon = p => p[2] > -50, trous = l.filter(f => !f[f.length - 1].every(bon)); if (!trous.length) return l;
    const C = 200, G = new Map(), k = Math.cos((l[0][l[0].length - 1][0][1]) * RAD) * M, cx = p => Math.floor(p[0] * k / C), cy = p => Math.floor(p[1] * M / C); for (const f of l) for (const p of f[f.length - 1]) if (bon(p)) { const q = cx(p) + '_' + cy(p), c = G.get(q); c ? c.push(p) : G.set(q, [p]); }
    const proche = p => { const x = cx(p), y = cy(p); let m = Infinity, z = null; for (let r = 0; r < 8 && !(m <= (r - 1) * C); r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) for (const q of G.get((x + i) + '_' + (y + j)) || []) { const d = dist(p, q); if (d < m) { m = d; z = q[2]; } } return z; }, sans = new Set();
    const neufs = new Map(); for (const f of trous) { const c = f[f.length - 1].map(p => [...p]), n = c.length - 1; for (const i of [0, n]) if (!bon(c[i])) { const z = proche(c[i]); if (z === null) { sans.add(f); break; } c[i][2] = z; } if (sans.has(f)) continue;
      for (let i = 1; i < n; i++) if (!bon(c[i])) { let j = i; while (!bon(c[j])) j++; const L = []; let t = 0; for (let q = i; q <= j; q++) L.push(t += dist(c[q - 1], c[q])); const a = c[i - 1][2], b = c[j][2]; for (let q = i; q < j; q++) c[q][2] = +(a + (b - a) * (t ? L[q - i] / t : 0)).toFixed(1); i = j; } neufs.set(f, [...f.slice(0, -1), c]); }
    return l.filter(f => !sans.has(f)).map(f => neufs.get(f) || f);
  }
  const CHAMPS = 'geometrie,cleabs,nature,prive,acces_pieton,etat_de_l_objet,vitesse_moyenne_vl';
  // Réduit une réponse IGN à l'essentiel : [id, type, rapide, points]
  function alleger(features) {
    const r = [];
    for (const f of features) {
      const q = f.properties, n = q.nature || '';
      if (q.prive || q.acces_pieton === 'Interdit' || q.etat_de_l_objet !== 'En service' || /autorout|Bretelle|Bac/.test(n)) continue;
      const c = f.geometry.coordinates;
      if (c.length < 2 || c.some(p => !isFinite(p[2]))) continue;
      // Les routes empierrées et chemins blancs ne comptent pas comme de la route
      r.push([q.cleabs, /Sentier|Escalier/.test(n) ? SENTIER : /Chemin|empierr/.test(n) ? CHEMIN : ROUTE, q.vitesse_moyenne_vl >= 60 ? 1 : 0,
        c.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), +p[2].toFixed(1)])]);
    }
    return r;
  }
  async function lireIGN(t, signal, champs = CHAMPS, reduire = alleger) {
    let r = [];
    for (let i = 0; i < 6; i++) {
      const u = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&SORTBY=cleabs&COUNT=5000'
        + `&TYPENAMES=BDTOPO_V3:troncon_de_route&PROPERTYNAME=${champs}&STARTINDEX=${i * 5000}&BBOX=${t.b.join()},urn:ogc:def:crs:OGC:1.3:CRS84`;
      let f;
      for (let essai = 0; ; essai++) {
        // Une requête restée muette est relancée au bout de 25 s, au lieu de bloquer la recherche
        try { const s = AbortSignal.timeout(25000), x = await fetch(u, { signal: signal && AbortSignal.any ? AbortSignal.any([signal, s]) : signal || s }); if (!x.ok) throw new Error('IGN ' + x.status); f = (await x.json()).features; break; }
        catch (e) { if (signal?.aborted || essai > 1 || root.navigator?.onLine === false) throw e; await new Promise(k => setTimeout(k, 800 * (essai + 1))); }
      }
      r = r.concat(reduire(f));
      if (f.length < 5000) break;
    }
    return completer(r);
  }
  // OpenStreetMap : [balisé, visibilité faible, interdit, points]
  async function lireOSM(b, signal, vtt) {
    const z = [b[1], b[0], b[3], b[2]].join();
    const q = `[out:json][timeout:25];way[highway~"^(path|track|footway|bridleway|steps|cycleway)$"](${z});out tags geom qt;rel[route~"^(hiking|foot|running${vtt ? '|mtb|bicycle' : ''})$"](${z});way(r)(${z});out ids qt;`;
    // Serveur bénévole, souvent saturé : un second essai après une courte attente
    const appel = () => fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), signal }); let r = await appel(); if (r.status === 429 || r.status > 499) { await new Promise(k => setTimeout(k, 3000)); r = await appel(); }
    if (!r.ok) throw new Error('OpenStreetMap ' + r.status);
    const e = (await r.json()).elements, bal = new Set(e.filter(x => !x.geometry).map(x => x.id));
    return e.filter(x => x.geometry).map(x => voieOSM(vtt && x.tags.bicycle ? { ...x.tags, foot: x.tags.bicycle } : x.tags, bal.has(x.id), x.geometry.map(p => [p.lon, p.lat])));
  }
  const voieOSM = (t, bal, pts) => [bal ? 1 : 0, (/bad|horrible|^no$/.test(t.trail_visibility || '') ? 1 : 0) | (/demanding|alpine/.test(t.sac_scale || '') ? 2 : 0),
    /^(private|no)$/.test(t.foot || '') || (/^(private|no)$/.test(t.access || '') && !/yes|designated|permissive/.test(t.foot || '')) ? 1 : 0, pts];

  // ---------- Graphe ----------
  // Chemins déjà courus : vrai si une sortie passe à moins de 35 m, marge utile car les traces sont simplifiées
  function dejaCouru(lignes, centre) {
    const kx = M * Math.cos(centre[1] * RAD), C = 35, G = new Map(), vus = new Set(), cle = (x, y) => (x + 50000) * 100000 + y + 50000;
    for (const l of lignes) for (let i = 1; i < l.length; i++) {
      const ax = (l[i - 1][0] - centre[0]) * kx, ay = (l[i - 1][1] - centre[1]) * M, bx = (l[i][0] - centre[0]) * kx, by = (l[i][1] - centre[1]) * M, d = Math.hypot(bx - ax, by - ay);
      if (d > 1000 || Math.abs(ax) > 90000 || Math.abs(ay) > 90000) continue; // coupure du GPS ou hors secteur
      const n = Math.max(1, Math.ceil(d / 15));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n, f = cle(Math.round(x / 8), Math.round(y / 8)); if (vus.has(f)) continue; vus.add(f); const c = cle(Math.floor(x / C), Math.floor(y / C)); let g = G.get(c); if (!g) G.set(c, g = []); g.push(x, y); }
    }
    return p => {
      const x = (p[0] - centre[0]) * kx, y = (p[1] - centre[1]) * M, i = Math.floor(x / C), j = Math.floor(y / C);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const g = G.get(cle(i + a, j + b)); if (g) for (let k = 0; k < g.length; k += 2) if ((g[k] - x) ** 2 + (g[k + 1] - y) ** 2 < C * C) return true; }
      return false;
    };
  }
  const carre = (o, a) => { const f = a * RAD; return Math.floor((o + 180) / 360 * 16384) + ',' + Math.floor((1 - Math.log(Math.tan(f) + 1 / Math.cos(f)) / Math.PI) / 2 * 16384); };

  function construire(troncons, osm, gps, centre, connu) {
    const kx = M * Math.cos(centre[1] * RAD), C = 20;
    const cel = (o, a) => (Math.round((o - centre[0]) * kx / C) + 20000) * 50000 + Math.round((a - centre[1]) * M / C) + 20000;
    // Carte des indices de fiabilité par cellules de 20 m
    const F = new Map();
    const semer = (pts, bit) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.round(dist(a, b) / 15));
        for (let k = 0; k <= n; k++) { const c = cel(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); F.set(c, (F.get(c) || 0) | bit); }
      }
    };
    for (const [bal, mal, int, pts] of osm || []) semer(pts, 1 | (bal ? 2 : 0) | (mal & 1 ? 4 : 0) | (mal & 2 ? 16 : 0) | (int ? 8 : 0));
    const passages = new Map();
    (gps || []).forEach((t, i) => { let d = -1; for (const p of t) { const c = cel(p[0], p[1]); if (c === d) continue; d = c; let s = passages.get(c); if (!s) passages.set(c, s = new Set()); s.add(i); } });
    const fiab = (o, a) => {
      const c = cel(o, a); let b = 0, s = null;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
        const k = c + i * 50000 + j; b |= F.get(k) || 0;
        const q = passages.get(k); if (q) { s ||= new Set(); for (const x of q) s.add(x); }
      }
      return { b, n: s ? s.size : 0 };
    };
    const X = [], Y = [], Z = [], id = new Map(), adj = [];
    const noeud = p => { const k = p[0] + ',' + p[1]; let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(p[0]); Y.push(p[1]); Z.push(p[2]); adj.push([]); } return i; };
    if (root.Monde) troncons = root.Monde.raccorder(troncons); // chemins étrangers, s'il y en a, reliés à ceux de l'IGN
    const E = [], loin = new Set(), ici = new Set(); let vus = new Set(), interdits = 0;
    for (const [cle, ty, rapide, c] of troncons) {
      if (vus.has(cle)) continue; vus.add(cle);
      // Fiabilité du tronçon entier : majorité des points
      let niv = 1, tech = 0;
      if (ty !== ROUTE) {
        let n = 0, bal = 0, osmN = 0, mal = 0, int = 0, fr = 0, L = 0, te = 0;
        for (let i = 1; i < c.length; i++) {
          const l = dist(c[i - 1], c[i]), f = fiab((c[i][0] + c[i - 1][0]) / 2, (c[i][1] + c[i - 1][1]) / 2); L += l;
          if (f.b & 1) osmN += l; if (f.b & 2) bal += l; if (f.b & 4) mal += l; if (f.b & 8) int += l; if (f.b & 16) te += l; if (f.n >= 3) fr += l;
        }
        L ||= 1;
        if (int / L > .8 && bal / L < .5) { interdits++; continue; }
        tech = te / L > .5 ? 1 : 0;
        niv = fr / L > .5 ? 0 : mal / L > .6 ? 3 : bal / L > .5 ? 1 : osmN / L > .5 ? 2 : osm ? 3 : 2;
      }
      let a = noeud(c[0]), geo = [c[0]], l = 0;
      for (let i = 1; i < c.length; i++) {
        const d = dist(c[i - 1], c[i]), n = Math.max(1, Math.ceil(d / PAS));
        for (let k = 1; k <= n; k++) {
          const p = k === n ? c[i] : [0, 1].map(j => +(c[i - 1][j] + (c[i][j] - c[i - 1][j]) * k / n).toFixed(6)).concat(c[i - 1][2] + (c[i][2] - c[i - 1][2]) * k / n);
          l += d / n; geo.push(p);
          if (l >= PAS || (i === c.length - 1 && k === n)) {
            const b = noeud(p);
            if (a !== b) { const e = E.length; E.push({ a, b, l, dz: Z[b] - Z[a], ty, rapide, niv, tech, geo }); adj[a].push(e); adj[b].push(e); const s = cle[0] === 'm' ? loin : ici; s.add(a); s.add(b); }
            a = b; geo = [p]; l = 0;
          }
        }
      }
    }
    if (loin.size) root.Monde.adoucir({ Z, E, adj }, new Set([...loin].filter(i => !ici.has(i))), 1);
    if (connu) {
      const deja = dejaCouru(connu.lignes, centre), pris = new Set(connu.carres);
      for (const e of E) { const m = e.geo[e.geo.length >> 1], q = e.geo[0], p = [(m[0] + q[0]) / 2, (m[1] + q[1]) / 2], c = carre(p[0], p[1]); e.vu = deja(p) ? 1 : 0; e.neuf = pris.has(c) ? '' : c; }
    }
    return { X, Y, Z, E, adj, interdits, connu: !!connu, pris: connu && new Set(connu.carres), trouver: p => id.get(p[0] + ',' + p[1]) };
  }

  // Direction de chaque chemin partant d'un carrefour, en degrés : sert aux annonces de virage, dans les deux sens
  const sorties = (g, n) => g.adj[n].map(e => { const E = g.E[e], l = E.a === n ? E.geo : [...E.geo].reverse(); let d = 0, i = 1; while (i < l.length - 1 && (d += dist(l[i - 1], l[i])) < 15) i++; return Math.round((Math.atan2((l[i][0] - l[0][0]) * Math.cos(l[0][1] * RAD), l[i][1] - l[0][1]) / RAD + 360) % 360); });

  // Côtes : montées continues respectant longueur et pente
  function cotes(g, s, ok) {
    const T = [], cible = (s.lmin + s.lmax) / 2, pc = (s.pmin + s.pmax) / 2, bas = Math.max(.03, s.pmin * .5), haut = s.pmax * 1.6;
    for (let n = 0; n < g.X.length; n++) {
      if (!ok(n)) continue;
      const pile = [[n, 0, 0, [n], []]]; let it = 0;
      while (pile.length && it++ < 300) {
        const [x, l, u, ch, es] = pile.pop();
        if (l >= s.lmin && u / l >= s.pmin && u / l <= s.pmax) T.push({ ch, es, l, u, p: u / l, q: Math.abs(l - cible) / cible + Math.abs(u / l - pc) / pc + es.reduce((q, e) => q + (g.E[e].niv === 3 ? .8 : g.E[e].niv === 2 ? .2 : 0) * g.E[e].l, 0) / l });
        for (const e of g.adj[x]) {
          const E = g.E[e], v = E.a === x ? E.b : E.a, dz = E.a === x ? E.dz : -E.dz;
          if (l + E.l > s.lmax || ch.includes(v) || E.l < 1) continue;
          const p = dz / E.l;
          if ((p < bas || p > haut) && E.l > 12) continue;
          pile.push([v, l + E.l, u + dz, [...ch, v], [...es, e]]);
        }
      }
    }
    T.sort((a, b) => a.q - b.q);
    const pris = new Set(), r = [];
    for (const c of T) { if (c.ch.some(n => pris.has(n))) continue; c.ch.forEach(n => pris.add(n)); r.push(c); }
    return r;
  }

  // Graphe réduit aux carrefours et aux points utiles : les plus courts chemins y sont bien plus rapides
  function reduire(g, utiles, cout) {
    const n = g.X.length, idx = new Int32Array(n).fill(-1), N = [];
    for (let i = 0; i < n; i++) if ((g.adj[i].length !== 2 && g.adj[i].length) || utiles.has(i)) { idx[i] = N.length; N.push(i); }
    const A = [], sortie = N.map(() => []);
    for (let i = 0; i < N.length; i++) for (const e0 of g.adj[N[i]]) {
      let x = N[i], e = e0, a = { es: [], q: null, l: 0, u: 0, d: 0, c: 0, r: 0, v: 0, k: 0, f: 0 }, tours = 0; const pr = [[0, 0]];
      for (;;) {
        const E = g.E[e], dz = E.a === x ? E.dz : -E.dz;
        a.es.push(e); a.l += E.l; dz > 0 ? a.u += dz : a.d -= dz; a.c += cout(E);
        if (E.neuf && !a.q?.includes(E.neuf)) (a.q ||= []).push(E.neuf); if (E.ty === ROUTE) a.r += E.l; if (E.niv === 3) a.v += E.l; pr.push([a.l, a.u - a.d]);
        x = E.a === x ? E.b : E.a;
        if (idx[x] >= 0 || ++tours > 5000) break;
        e = g.adj[x][0] === e ? g.adj[x][1] : g.adj[x][0];
      }
      if (idx[x] < 0 || idx[x] === i) continue;
      // Part raide : pente moyenne sur environ 130 m, comme pour la note finale
      for (let m = 1, j = 0; m < pr.length; m++) { while (pr[m][0] - pr[j][0] > 130 && j < m - 1) j++; const p = (pr[m][1] - pr[j][1]) / Math.max(60, pr[m][0] - pr[j][0]), d = pr[m][0] - pr[m - 1][0]; if (Math.abs(p) > .06) a.k += d; if (p > .1 || p < -.06) a.f += d; }
      a.t = idx[x]; sortie[i].push(A.length); A.push(a);
    }
    return { N, idx, A, sortie };
  }
  // Résultats gardés dans une mémoire plafonnée (90 Mo, mais jamais moins de 40) : le plus ancien part et sera recalculé à l'identique.
  // Sans plafond, une recherche VTT montait à 500 Mo et Android arrêtait l'appli dès que l'écran s'éteignait
  function garder(octets, faire) { const m = new Map(), max = Math.max(40, Math.floor(9e7 / octets)); return i => { let t = m.get(i); if (t) m.delete(i); else { t = faire(i); if (m.size >= max) m.delete(m.keys().next().value); } m.set(i, t); return t; }; }
  // Plus courts chemins depuis s ; longueurs et dénivelés cumulés au passage
  // jetable : résultat lu tout de suite puis oublié ; toujours les mêmes tableaux, remis à neuf, au lieu de centaines de copies
  function arbre(h, s, max, usage, rk = 0, jetable) {
    const n = h.N.length, R0 = () => new Float32Array(n), T = (jetable && h.jet) || { D: new Float64Array(n), L: R0(), U: R0(), B: R0(), R: R0(), V: R0(), K: R0(), F: R0(), P: new Int32Array(n), O: new Int32Array(n) };
    if (jetable) { if (h.jet) for (const k of ['L', 'U', 'B', 'R', 'V', 'K', 'F']) T[k].fill(0); h.jet = T; }
    const { D, L, U, B, R, V, K, F, P, O } = T; D.fill(Infinity); P.fill(-1); O.fill(-1);
    let hk = [0], hv = [s]; D[s] = 0;
    const pousser = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    while (hk.length) {
      const k = hk[0], v = hv[0], lk = hk.pop(), lv = hv.pop(), m = hk.length;
      if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; }
      if (k > D[v] || L[v] > max) continue;
      for (const a of h.sortie[v]) {
        const A = h.A[a], c = k + A.c * (usage && usage.has(cleArc(A)) ? 6 : 1);
        if (c < D[A.t]) { const t = A.t; D[t] = c; L[t] = L[v] + A.l; U[t] = U[v] + A.u; B[t] = B[v] + A.d; R[t] = R[v] + A.r; V[t] = V[v] + A.v; K[t] = K[v] + A.k; F[t] = L[v] < rk ? F[v] + A.f * Math.min(1, (rk - L[v]) / A.l) : F[v]; // pente gênante au retour : montée de plus de 6 % ou descente de plus de 10 %
          P[t] = a; O[t] = v; pousser(c, t); }
      }
    }
    T.s = s; return T;
  }
  const cleArc = A => { const a = A.es[0], b = A.es[A.es.length - 1]; return a < b ? a * 1e7 + b : b * 1e7 + a; };
  function chemin(h, T, t) { const r = []; while (T.P[t] >= 0) { r.push(T.P[t]); t = T.O[t]; } return r.reverse(); }

  function hasard(g) { return () => (g = (g * 16807) % 2147483647) / 2147483647; }

  /* demande : { sport:'trail'|'course'|'rando', centre:[lon,lat], rayon (m), km, dplus:[min,max], routeMax (0..1, trail), nb,
       seance: null | { echauffement (km), retour (km), nb, lmin, lmax, pmin, pmax, repeter }, graine } */
  function calculer(g, o, suivi = () => {}) {
    const t0 = Date.now(), alea = hasard(o.graine || 7), trail = o.sport !== 'course', Dm = o.km * 1000, s = o.seance, nb = o.nb || 15;
    const routeMax = trail ? o.routeMax ?? .1 : 1, dMoy = (o.dplus[0] + o.dplus[1]) / 2, doux = !!s || dMoy / o.km < 18, neuf = g.connu && o.inedit ? 1 : 0, chasse = !!(g.connu && o.tuiles);
    const PT = trail ? [o.vtt ? 1.15 : 1, o.vtt ? 1 : 1.05, 2 + 6 * (1 - Math.min(1, routeMax * 1.6))] : [9, 5, 1], PN = o.sport === 'rando' ? [1, .8, 1.35, 2.6] : [1, 1, 1.25, 2.4];
    const cout = E => { const p = Math.abs(E.dz) / Math.max(E.l, 15); return E.l * PT[E.ty] * (E.rapide ? (o.vtt ? 2.5 : trail ? 1.6 : 3) : 1) * (o.vtt ? 1 + Math.max(0, p - .13) * 12 : 1) * (E.ty === ROUTE ? 1 : PN[E.niv]) * (E.tech && o.eviterTechnique ? 6 : 1) * (chasse && E.neuf ? .8 : 1) * (doux ? 1 + Math.min(8, (p / .07) ** 2) : 1 + Math.max(0, p - .25) * 6); };
    const pos = i => [g.X[i], g.Y[i]], auCentre = i => dist(o.centre, pos(i));
    // Départs possibles : le point demandé, puis d'autres points accessibles en voiture dans le rayon
    // Zone en voiture : on ne part que d'une route située dedans
    const permis = i => !o.zone || (g.adj[i].some(e => g.E[e].ty === ROUTE) && root.Isochrone.dedans(pos(i), o.zone)), deps = []; let d0 = -1, m0 = Infinity;
    for (let i = 0; i < g.X.length; i++) { if (!g.adj[i].length) continue; const d = auCentre(i); if (d < m0 && (!o.zone || permis(i))) { m0 = d; d0 = i; } }
    if (d0 < 0 || m0 > (o.zone ? 2500 : 1500)) throw new Error('Aucun chemin près de ce départ.');
    deps.push(d0);
    if (o.rayon > 300) {
      const l = []; for (let i = 0; i < g.X.length; i++) if (g.adj[i].length > 1 && auCentre(i) < o.rayon && g.adj[i].some(e => g.E[e].ty === ROUTE) && permis(i)) l.push(i);
      // En trail, on favorise les départs où un sentier touche la route
      const mixte = i => g.adj[i].some(e => g.E[e].ty !== ROUTE);
      for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
      if (trail) l.sort((a, b) => mixte(b) - mixte(a));
      const e = Math.max(300, o.rayon / (s || trail ? 9 : 3));
      for (const i of l) { if (deps.length > (s ? 79 : trail ? 69 : 9)) break; if (deps.every(k => dist(pos(k), pos(i)) > e)) deps.push(i); }
    }
    const C = s ? cotes(g, s, i => auCentre(i) < o.rayon + Dm * .42) : [];
    if (s && !C.length) throw new Error('Aucune côte ne correspond dans ce secteur. Élargis la longueur, la pente ou le rayon.');
    const utiles = new Set(deps); C.forEach(c => { utiles.add(c.ch[0]); utiles.add(c.ch[c.ch.length - 1]); });
    const h = reduire(g, utiles, cout), I = i => h.idx[i], bas = c => I(c.ch[0]), haut = c => I(c.ch[c.ch.length - 1]);
    suivi('Réseau prêt', .15);
    const rk = s ? s.retour * 1000 : 0, A = garder(h.N.length * 44, i => arbre(h, i, Dm * .7, null, rk));
    const somme = (l) => { // l : [arbre, cible, sens inverse ?]
      const r = { l: 0, u: 0, r: 0, v: 0, k: 0, c: 0 };
      for (const [T, t, inv] of l) { if (!isFinite(T.D[t])) return null; r.l += T.L[t]; r.u += inv ? T.B[t] : T.U[t]; r.r += T.R[t]; r.v += T.V[t]; r.k += T.K[t]; r.c += T.D[t]; }
      return r;
    };
    const horsD = u => u < o.dplus[0] ? (o.dplus[0] - u) / Math.max(150, dMoy) : u > o.dplus[1] ? (u - o.dplus[1]) / Math.max(150, dMoy) : 0;
    const X = Object.fromEntries(['distance', 'dplus', 'route', 'seance'].map(k => [k, [.12, 1, 3][o.exigences?.[k] ?? 1]]));
    const noter = (r) => Math.abs(r.l / Dm - 1) * 5 * X.distance + horsD(r.u) * (s ? .5 : 2.5) * X.dplus
      + X.route * (trail ? Math.max(0, r.r / r.l - routeMax) * 12 + r.r / r.l * .5 : Math.max(0, .95 - r.r / r.l) * 14) + r.v / r.l * 1.5 + (doux ? r.k / r.l * 1.5 : 0);
    // Chasse aux tuiles : celles que traverse un chemin, sans compter deux fois la même
    const memoQ = new WeakMap(), traverse = (T, t) => { let m = memoQ.get(T); if (!m) memoQ.set(T, m = new Map()); let q = m.get(t); if (!q) { q = new Set(); for (const a of chemin(h, T, t)) h.A[a].q?.forEach(c => q.add(c)); m.set(t, q); } return q; };
    const GAIN = .35, prime = l => { if (!chasse) return 0; const q = new Set(); for (const [T, t] of l) for (const c of traverse(T, t)) q.add(c); return q.size * GAIN; };
    // Parcours déjà proposés : retrouvés dans le réseau, pour n'en chercher que de différents
    const deja = (o.deja || []).map(l => { const ens = new Set(); let a; for (const q of l) { const v = g.trouver(q); if (v === undefined) continue; if (a !== undefined && a !== v) for (const e of g.adj[a]) if (g.E[e].a === v || g.E[e].b === v) ens.add(e); a = v; } return { ens }; }).filter(r => r.ens.size), CIBLE = nb * (s ? 20 : 8) * (deja.length ? 1.6 : 1) * (chasse ? 2 : 1);
    let brouillons = [];
    // Trail : on garde les départs d'où l'on rejoint le plus vite les sentiers
    if (!s && trail && deps.length > 10) {
      const max = Math.min(2500, Dm * .2), v = deps.slice(1).map(d => {
        const T = arbre(h, I(d), max, null, 0, true), q = []; for (let i = 0; i < T.L.length; i++) if (T.L[i] > max * .6 && isFinite(T.D[i])) q.push(T.R[i] / T.L[i]);
        q.sort((a, b) => a - b); return { d, n: q.length > 8 ? q[q.length >> 2] : 1 };
      }).sort((a, b) => a.n - b.n), g = [];
      // En les gardant dispersés dans le rayon demandé
      for (const e of [o.rayon / 3, 0]) for (const x of v) if (g.length < 13 && !g.includes(x.d) && g.every(k => dist(pos(k), pos(x.d)) > e)) g.push(x.d);
      deps.splice(1, deps.length, ...g);
    }
    // Séance : on garde les départs qui offrent un échauffement calme jusqu'à une côte, puis un retour calme
    if (s && deps.length > 20) {
      const ech = s.echauffement * 1000, v = deps.slice(1).map(d => {
        const T = arbre(h, I(d), ech * 1.5, null, rk, true), l = C.map(bas).filter(b => T.L[b] > ech * .7 && T.L[b] < ech * 1.45 && isFinite(T.D[b])).map(b => T.K[b] / T.L[b] * .8 + (rk ? T.F[b] / rk * 1.5 : 0) + (trail ? T.R[b] / T.L[b] : 0)).sort((a, b) => a - b).slice(0, 4);
        return { d, n: l.length ? l.reduce((a, b) => a + b, 0) / l.length + (4 - l.length) * .3 : 9 };
      }).sort((a, b) => a.n - b.n);
      deps.splice(1, deps.length, ...v.slice(0, 19).map(x => x.d));
    }
    const par = Math.max(120, Math.ceil(900 / deps.length));
    deps.forEach((dep, nd) => {
      const S = I(dep), TS = A(S), l = [];
      // Points de passage répartis autour du départ
      const pts = [], esp = Math.max(250, Dm / 28);
      const cand = []; for (let i = 0; i < h.N.length; i++) if (h.sortie[i].length > 2 && TS.L[i] > Dm * .1 && TS.L[i] < Dm * .5) cand.push(i);
      const vers = chasse ? cand.filter(i => h.sortie[i].some(a => h.A[a].q)) : [], NP = deps.length > 1 ? 26 : 60;
      for (let e = 0; e < vers.length * 2 && pts.length < NP * .75; e++) { const i = vers[Math.floor(alea() * vers.length)]; if (pts.every(k => dist(pos(h.N[k]), pos(h.N[i])) > esp)) pts.push(i); }
      for (let e = 0; e < cand.length * 2 && pts.length < NP && cand.length; e++) { const i = cand[Math.floor(alea() * cand.length)]; if (pts.every(k => dist(pos(h.N[k]), pos(h.N[i])) > esp)) pts.push(i); }
      if (s) {
        const ech = s.echauffement * 1000;
        const prem = C.filter(c => TS.L[bas(c)] > ech * .7 && TS.L[bas(c)] < ech * 1.45).map(c => ({ c, n: c.q * .6 + TS.K[bas(c)] / TS.L[bas(c)] * 1.2 + (trail ? TS.R[bas(c)] / TS.L[bas(c)] : 0) + Math.abs(TS.L[bas(c)] / ech - 1) })).sort((a, b) => a.n - b.n).slice(0, 24);
        const suite = (fait, segs, bonus) => {
          const der = fait[fait.length - 1], TD = A(haut(der));
          if (fait.length === s.nb) {
            const cl = fait.reduce((q, c) => q + c.l, 0), cu = fait.reduce((q, c) => q + c.u, 0), cr = fait.reduce((q, c) => q + c.es.reduce((x, e) => x + (g.E[e].ty === ROUTE ? g.E[e].l : 0), 0), 0);
            const fin = (via) => { const tr = via === null ? [...segs, [TD, S]] : [...segs, [TD, via], [TS, via, true]], r = somme(tr); if (!r) return; r.l += cl; r.u += cu; r.r += cr; if (r.l < Dm * 1.25 && r.l > Dm * .75) l.push({ S, dep, cotes: fait, via: via === null ? [] : [via], t: prime(tr), n: noter(r) - prime(tr) + bonus + X.seance * (rk ? TS.F[via === null ? haut(der) : via] / rk * 3 : 0) }); };
            fin(null); for (const v of pts) fin(v);
            return;
          }
          const suivants = C.filter(c => !fait.includes(c) && TD.L[bas(c)] > 120 && TD.L[bas(c)] < Math.max(2500, Dm * .25)).map(c => ({ c, r: false }));
          if (s.repeter !== false) suivants.push({ c: der, r: true });
          suivants.map(x => { const t = bas(x.c), L = Math.max(200, TD.L[t]); return { ...x, n: (x.r ? 1.1 : x.c.q * .6) + TD.K[t] / L * 3 + (trail ? TD.R[t] / L * .8 : 0) + L / 6000 }; })
            .sort((a, b) => a.n - b.n).slice(0, fait.length > 1 ? 2 : 6).forEach(x => suite([...fait, x.c], [...segs, [TD, bas(x.c)]], bonus + x.n));
        };
        for (const p of prem) suite([p.c], [[TS, bas(p.c)]], p.n);
      } else {
        for (let i = 0; i < pts.length; i++) { const Ta = A(pts[i]);
          for (let j = i + 1; j < pts.length; j++) {
            const r = somme([[TS, pts[i]], [Ta, pts[j]], [TS, pts[j], true]]);
            if (!r || r.l > Dm * 1.3 || r.l < Dm * .7) continue;
            // Triangle trop plat = aller-retour déguisé
            const a = TS.L[pts[i]], b = TS.L[pts[j]], c = Ta.L[pts[j]], plat = Math.max(a, b, c) / (a + b + c), gain = prime([[TS, pts[i]], [Ta, pts[j]], [TS, pts[j]]]);
            for (const inv of [0, 1]) { const u = inv ? TS.U[pts[j]] + Ta.B[pts[j]] + TS.B[pts[i]] : r.u; l.push({ S, dep, cotes: [], via: inv ? [pts[j], pts[i]] : [pts[i], pts[j]], t: gain, n: noter({ ...r, u }) - gain + Math.max(0, plat - .42) * 5 }); }
          } }
      }
      l.sort((a, b) => a.n - b.n); const L1 = l.slice(0, par); if (chasse) { const d = new Set(L1); l.sort((a, b) => a.n + a.t - b.n - b.t).slice(0, par).forEach(b => d.has(b) || L1.push(b)); } brouillons.push(...L1);
      suivi('Recherche des parcours', .15 + .45 * (nd + 1) / deps.length);
    });
    brouillons.sort((a, b) => a.n - b.n);
    if (chasse) { const B = [...brouillons].sort((a, b) => a.n + a.t - b.n - b.t), pris = new Set(), M = []; for (let i = 0; i < B.length; i++) for (const b of [brouillons[i], B[i]]) if (!pris.has(b)) { pris.add(b); M.push(b); } brouillons = M; }
    // Tracé réel : on évite de repasser au même endroit, puis on mesure
    const finis = [], lim = Date.now() + (o.budget || 12000), vuV = new Map();
    for (const b of brouillons) {
      if (finis.length >= CIBLE || Date.now() > lim) break;
      const sig = b.dep + '|' + b.cotes.map(c => c.ch[0]).join(); // varier : pas plus de 5 essais par ossature
      if (s) { const k = vuV.get(sig) || 0; if (k > 1) continue; vuV.set(sig, k + 1); }
      const f = tracer(g, h, b, o, A, noter, X); if (f) finis.push(f);
      if (finis.length % 10 === 0) suivi('Mise au propre', .6 + .38 * finis.length / CIBLE);
    }
    if (!finis.length) throw new Error('Aucune boucle trouvée. Change la distance, le rayon ou les filtres.');
    finis.sort((a, b) => a.note - b.note);
    // Sélection variée : bonne note et peu de chemin en commun avec les parcours déjà retenus
    const R = [];
    while (R.length < nb && finis.length) {
      let m = -1, mn = Infinity;
      finis.forEach((f, i) => { let c = 0; for (const r of [...deja, ...R]) { let x = 0; for (const e of f.ens) if (r.ens.has(e)) x++; c = Math.max(c, x / Math.min(f.ens.size, r.ens.size)); } f.commun = c; const n = f.note + (chasse ? f.manque.length * 4 - f.carres * GAIN : 0) + (c > .8 ? 99 : c * 1.6); if (n < mn) { mn = n; m = i; } });
      if (finis[m].commun > .8) break;
      R.push(finis.splice(m, 1)[0]);
    }
    // Le respect de la demande d'abord ; l'inédit n'ordonne que les parcours entièrement conformes
    R.sort((a, b) => !!a.graves - !!b.graves || !!a.manque.length - !!b.manque.length || (chasse ? a.manque.length - b.manque.length || b.carres - a.carres : 0) || (neuf && !a.manque.length ? Math.round(b.inedit * 10) - Math.round(a.inedit * 10) : 0) || a.note - b.note).forEach(r => delete r.ens);
    suivi('Terminé', 1);
    return { parcours: R, stats: { noeuds: g.X.length, carrefours: h.N.length, cotes: C.length, departs: deps.length, brouillons: brouillons.length, ms: Date.now() - t0 } };
  }

  function tracer(g, h, b, o, A, noter, X) {
    const usage = new Set(), blocs = [], arcs = (l) => { l.forEach(a => usage.add(cleArc(h.A[a]))); return l.flatMap(a => h.A[a].es); };
    const I = i => h.idx[i]; let cur = b.S;
    const aller = (t, neuf) => { const T = neuf ? arbre(h, cur, o.km * 700, usage, 0, true) : A(cur); if (!isFinite(T.D[t])) return null; const e = arcs(chemin(h, T, t)); cur = t; return e; };
    for (let i = 0; i < b.cotes.length; i++) {
      const c = b.cotes[i], e = aller(I(c.ch[0]), i > 0 && c !== b.cotes[i - 1]); if (!e) return null;
      blocs.push({ nom: i ? 'liaison' : 'echauffement', es: e }, { nom: 'cote', es: c.es, l: c.l, p: c.p }); cur = I(c.ch[c.ch.length - 1]);
      // La côte compte comme déjà parcourue pour la suite
      for (const e of c.es) usage.add('e' + e);
    }
    let fin = [];
    b.via.forEach((v, i) => { if (!fin) return; const e = aller(v, i > 0 || b.cotes.length > 0); fin = e && fin.concat(e); });
    if (!fin) return null;
    const e = aller(b.S, true); if (!e) return null;
    blocs.push({ nom: b.cotes.length ? 'retour' : 'boucle', es: fin.concat(e) });
    // Coupe les impasses (aller puis retour immédiat sur le même tronçon), hors séance imposée
    const der = blocs[blocs.length - 1], p = []; for (const x of der.es) p.length && p[p.length - 1] === x ? p.pop() : p.push(x); der.es = p;
    if (!p.length && !b.cotes.length) return null;
    const double = b.cotes.some((c, i) => b.cotes.indexOf(c) !== i), m = mesurer(g, b.dep, blocs, o, b.cotes, double); if (!m || m._.L < o.km * 700) return null;
    const { _, ...r } = m, { L, up, rep, re, rli, rf, rl, extra } = _, manque = r.manque, q = b.cotes.reduce((s, c) => s + c.q, 0) / Math.max(1, b.cotes.length);
    let note = noter({ l: L, u: up, r: _.route, v: _.douteux, k: 0 }) + rep / L * (double ? 1.5 : 4) + (b.cotes.length ? X.seance * (re + rli * 4 + rf * 3 + Math.min(1.5, Math.max(0, extra)) + rl + q * .5 + (double ? .5 : 0)) : 0);
    // Un parcours qui tient toute la demande passe devant un compromis
    // L'échauffement vallonné est le premier compromis accepté
    const graves = manque.filter(m => m !== 'echauffement').length; note += graves * .6 + (manque.length - graves) * .1;
    return { ...r, note, graves };
  }

  // Mesure un tracé donné par ses morceaux de réseau. dep : carrefour de départ ; blocs : [{ nom, es }] ; double : une côte est répétée
  function mesurer(g, dep, blocs, o, cotes, double) {
    const pts = [], vu = new Set(), niv = [0, 0, 0, 0], par = [0, 0, 0, 0]; let n = dep, L = 0, W = 0, rep = 0, z = g.Z[n], ref = z, up = 0, dn = 0; pts.push([g.X[n], g.Y[n], z, ROUTE, 1]);
    const alt = v => { if (v - ref >= 4) { up += v - ref; ref = v; } else if (ref - v >= 4) { dn += ref - v; ref = v; } };
    const rk = (o.seance?.retour || 0) * 1000;
    for (const bl of blocs) {
      bl.debut = pts.length - 1; const l0 = L, u0 = up, d0 = dn; let raide = 0, fin3 = 0; const prof = [[0, g.Z[n]]];
      for (const [k, e] of bl.es.entries()) {
        const E = g.E[e], av = E.a === n; if (!av && E.b !== n) return null;
        const geo = av ? E.geo : [...E.geo].reverse(); for (let i = 1; i < geo.length; i++) { pts.push([geo[i][0], geo[i][1], geo[i][2], E.ty, E.niv]); alt(geo[i][2]); }
        L += E.l; if (E.vu) W += E.l; par[E.ty] += E.l; if (E.ty < ROUTE) niv[E.niv] += E.l; if (vu.has(e)) rep += E.l; else vu.add(e);
        n = av ? E.b : E.a; const s = g.E[bl.es[k + 1]]; if (g.adj[n].length > 2 || g.coins?.has(n) || (s && (s.ty === LIBRE) !== (E.ty === LIBRE))) pts[pts.length - 1][5] = sorties(g, n); prof.push([L - l0, g.Z[n]]);
      }
      let j = 0; for (let i = 1; i < prof.length; i++) { while (prof[i][0] - prof[j][0] > 130 && j < i - 1) j++; const p = (prof[i][1] - prof[j][1]) / Math.max(60, prof[i][0] - prof[j][0]), d = prof[i][0] - prof[i - 1][0]; if (Math.abs(p) > .06) raide += d; if ((p > .06 || p < -.1) && L - l0 - prof[i][0] < rk) fin3 += d; }
      // Plus grosse montée soutenue du bloc, hors côtes de la séance
      bl.montee = 0; if (bl.nom !== 'cote') { let b = 0, h = 0; for (let i = 1; i < prof.length; i++) { if (prof[i][1] > prof[h][1]) { h = i; const u = prof[h][1] - prof[b][1]; if (u > bl.montee && u / Math.max(1, prof[h][0] - prof[b][0]) > .05) bl.montee = u; } if (prof[i][1] < prof[b][1] || prof[h][1] - prof[i][1] > 8) b = h = i; } }
      bl.fin = pts.length - 1; bl.long = L - l0; bl.plus = up - u0; bl.moins = dn - d0; bl.raide = bl.nom === 'cote' ? 0 : raide; bl.finRaide = fin3 / Math.max(1, Math.min(rk, bl.long)); delete bl.es;
    }
    if (n !== dep) return null;
    // Tuiles jamais visitées : comptées dès 40 m de passage, un coin à peine frôlé ne se valide pas au GPS
    const long = new Map(); if (g.pris) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], c = carre((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (!g.pris.has(c)) long.set(c, (long.get(c) || 0) + dist(a, b)); }
    let tuilesN = 0; for (const v of long.values()) if (v >= 40) tuilesN++;
    const hc = blocs.filter(x => x.nom !== 'cote'), li = blocs.filter(x => x.nom === 'liaison'), lil = li.reduce((s, x) => s + x.long, 0) || 1;
    const rl = hc.reduce((s, x) => s + x.raide, 0) / L, rli = li.reduce((s, x) => s + x.raide, 0) / lil, re = blocs[0].raide / Math.max(1, blocs[0].long), rf = blocs[blocs.length - 1].finRaide;
    const extra = cotes.length ? Math.max(...hc.map(x => x.montee)) / Math.max(...cotes.map(c => c.u)) - 1 : 0;
    // Ce qui n'est pas tenu, à afficher tel quel
    const manque = [], rm = o.sport === 'course' ? null : o.routeMax ?? .1;
    if (Math.abs(L / 1000 / o.km - 1) > .08) manque.push('distance');
    if (up < o.dplus[0] - 20 || up > o.dplus[1] + 20) manque.push('dplus');
    if (rm === null ? par[ROUTE] / L < .945 : par[ROUTE] / L > rm + .005) manque.push('route');
    if (cotes.length && re > .2) manque.push('echauffement');
    if (cotes.length > 1 && rli > .15) manque.push('liaison');
    if (cotes.length && rk && rf > .15) manque.push('retour');
    if (extra > .25) manque.push('montee');
    return { manque, inedit: g.connu ? 1 - W / L : null, carres: tuilesN, km: L / 1000, plus: up, moins: dn, route: par[ROUTE] / L, sentier: par[SENTIER] / L, chemin: par[CHEMIN] / L, libre: par[LIBRE] / L, repete: rep / L, confiance: Object.fromEntries(NIVEAUX.map((k, i) => [k, niv[i] / L])),
      cotes: cotes.map(c => ({ l: c.l, p: c.p })), coteRepetee: double, liaisonRaide: cotes.length > 1 ? rli : null, blocs, pts, ens: vu, _: { L, up, route: par[ROUTE], douteux: niv[3], rep, re, rli, rf, rl, extra } };
  }

  // Emprise à charger : assez large pour la boucle, sans exploser sur les longues distances
  const emprise = o => (o.rayon || 0) + o.km * 1000 / (o.km <= 25 ? 3 : o.km <= 50 ? 3.8 : 4.6) + 400;

  async function charger(o, suivi = () => {}, signal, sources = {}) {
    const demi = emprise(o), l = tuiles(o.centre, demi), ign = sources.ign || lireIGN, osmF = sources.osm || lireOSM, res = []; let fait = 0, i = 0, manquants = 0, panne = null, etranger = 0;
    const dx = demi / (M * Math.cos(o.centre[1] * RAD)), dy = demi / M;
    const limite = signal && AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : signal, osmP = osmF([o.centre[0] - dx, o.centre[1] - dy, o.centre[0] + dx, o.centre[1] + dy].map(v => +v.toFixed(4)), limite).catch(e => { if (e.name === 'AbortError' && signal?.aborted) throw e; return null; });
    osmP.catch(() => {});
    await Promise.all(Array.from({ length: 5 }, async () => { while (i < l.length) { const t = l[i++]; 
      // Sans réseau, on cherche avec les chemins enregistrés, à condition d'avoir ceux du départ
      try { const r = await ign(t, signal); res.push(r); if (r.sansEtranger) etranger++; } catch (e) { if (e.name === 'AbortError' || (o.centre[0] >= t.b[0] && o.centre[0] <= t.b[2] && o.centre[1] >= t.b[1] && o.centre[1] <= t.b[3])) throw e; manquants++; panne = e; }
      suivi('Chargement des chemins', ++fait / l.length); } }));
    if (manquants > (l.length - etranger) * .7) throw panne;
    const osm = await osmP, gps = sources.gps ? await sources.gps().catch(() => null) : null;
    return { graphe: construire(res.flat(), osm, gps, o.centre, sources.connu), osm: !!osm, tuiles: l.length, manquants, etranger };
  }
  root.Parcours = { garder, completer, mesurer, dejaCouru, carre, charger, calculer, construire, cotes, tuiles, emprise, lireIGN, lireOSM, voieOSM, alleger, dist, NIVEAUX };
})(typeof self !== 'undefined' ? self : globalThis);
