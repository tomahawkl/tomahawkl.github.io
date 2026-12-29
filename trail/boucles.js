// Boucles à vélo de route : routes goudronnées de l'IGN, sens uniques respectés, grands axes évités. Calcul entièrement local.
(function (root) {
  const P = root.Parcours, M = 111195, RAD = Math.PI / 180, ROUTE = 2, PAS = 40, dist = P.dist;
  const TX = .24, TY = .16; // tuiles d'environ 18 km
  const CHAMPS = 'geometrie,cleabs,importance,sens_de_circulation,urbain,itineraire_vert';
  function tuiles(c, demi) {
    const dx = demi / (M * Math.cos(c[1] * RAD)), dy = demi / M, l = [];
    for (let i = Math.floor((c[0] - dx) / TX); i <= Math.floor((c[0] + dx) / TX); i++) for (let j = Math.floor((c[1] - dy) / TY); j <= Math.floor((c[1] + dy) / TY); j++) l.push({ cle: i + '_' + j, b: [i * TX, j * TY, (i + 1) * TX, (j + 1) * TY].map(v => +v.toFixed(4)) });
    return l;
  }
  // Tracé allégé à 2 m près
  function simplifier(c) {
    if (c.length < 3) return c; const k = Math.cos(c[0][1] * RAD), g = new Uint8Array(c.length), pile = [[0, c.length - 1]]; g[0] = g[c.length - 1] = 1;
    while (pile.length) { const [a, b] = pile.pop(), vx = (c[b][0] - c[a][0]) * k, vy = c[b][1] - c[a][1], n = vx * vx + vy * vy; let m = 2 / M, q = -1; for (let i = a + 1; i < b; i++) { const wx = (c[i][0] - c[a][0]) * k, wy = c[i][1] - c[a][1], u = n ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / n)) : 0, e = Math.hypot(wx - vx * u, wy - vy * u); if (e > m) { m = e; q = i; } } if (q > 0) { g[q] = 1; pile.push([a, q], [q, b]); } }
    return c.filter((_, i) => g[i]);
  }
  // Tronçon : [id, importance, sens (0 double, 1 direct, -1 inverse), en ville, itinéraire vert, points]
  function alleger(features) {
    const r = []; for (const f of features) {
      const q = f.properties, c = f.geometry.coordinates; if (c.length < 2 || c.some(p => !isFinite(p[2]))) continue;
      r.push([q.cleabs, +q.importance || 5, q.sens_de_circulation === 'Sens direct' ? 1 : q.sens_de_circulation === 'Sens inverse' ? -1 : 0, q.urbain ? 1 : 0, q.itineraire_vert ? 1 : 0, simplifier(c).map(p => [+p[0].toFixed(6), +p[1].toFixed(6), +p[2].toFixed(1)])]);
    } return r;
  }
  // Petites routes comprises (fin) ou seulement celles qui relient les villages : assez pour les longues boucles, trois fois moins de données
  async function lireIGN(t, fin, signal) {
    const q = `BBOX(geometrie,${t.b[1]},${t.b[0]},${t.b[3]},${t.b[2]}) AND nature IN ('Route à 1 chaussée','Route à 2 chaussées','Rond-point') AND etat_de_l_objet='En service' AND acces_vehicule_leger='Libre' AND prive=false AND importance IN ('1','2','3','4'${fin ? ",'5'" : ''})`; let r = [];
    for (let i = 0; i < 16; i++) {
      const u = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&SORTBY=cleabs&COUNT=5000' + `&TYPENAMES=BDTOPO_V3:troncon_de_route&PROPERTYNAME=${CHAMPS}&STARTINDEX=${i * 5000}&CQL_FILTER=${encodeURIComponent(q)}`; let f;
      for (let essai = 0; ; essai++) try { const s = AbortSignal.timeout(25000), x = await fetch(u, { signal: signal && AbortSignal.any ? AbortSignal.any([signal, s]) : signal || s }); if (!x.ok) throw new Error('IGN ' + x.status); f = (await x.json()).features; break; } catch (e) { if (signal?.aborted || essai > 1 || root.navigator?.onLine === false) throw e; await new Promise(k => setTimeout(k, 800 * (essai + 1))); }
      r = r.concat(alleger(f)); if (f.length < 5000) break;
    } return P.completer(r);
  }

  // ---------- Réseau ----------
  function construire(troncons, centre, connu) {
    if (root.Monde) troncons = root.Monde.raccorder(troncons).map(root.Monde.lisser);
    const X = [], id = new Map(), adj = [], E = [], vus = new Set(), noeud = p => { const k = p[0] + ',' + p[1]; let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(p); adj.push([]); } return i; };
    for (const [cle, imp, sens, ville, vert, c] of troncons) {
      if (vus.has(cle)) continue; vus.add(cle); const a = noeud(c[0]), b = noeud(c[c.length - 1]); if (a === b) continue; let l = 0, u = 0, d = 0, ref = c[0][2]; for (let i = 1; i < c.length; i++) { l += dist(c[i - 1], c[i]); const z = c[i][2]; if (z > ref) u += z - ref; else d += ref - z; ref = z; }
      const e = E.length; E.push({ a, b, l, u, d, imp, sens, ville, vert, geo: c }); adj[a].push(e); adj[b].push(e);
    }
    const g = { X, E, adj, connu: !!connu, trouver: p => id.get(p[0] + ',' + p[1]) };
    if (connu) { const deja = P.dejaCouru(connu.lignes, centre), pris = g.pris = new Set(connu.carres); for (const e of E) { const m = e.geo[e.geo.length >> 1], q = e.geo[(e.geo.length >> 1) - 1], p = [(m[0] + q[0]) / 2, (m[1] + q[1]) / 2], c = P.carre(p[0], p[1]); e.vu = deja(p) ? 1 : 0; e.neuf = pris.has(c) ? '' : c; } }
    return g;
  }
  // Réseau réduit aux carrefours utiles, sans les impasses. Chaque arc a un sens ; r : le même en sens inverse, ou -1
  function reduire(g, deps, cout) {
    const n = g.X.length, garde = new Set(deps), deg = new Int32Array(n), mort = new Uint8Array(g.E.length), pile = []; for (let i = 0; i < n; i++) { deg[i] = g.adj[i].length; if (deg[i] === 1 && !garde.has(i)) pile.push(i); }
    while (pile.length) { const i = pile.pop(), e = g.adj[i].find(e => !mort[e]); if (e === undefined) continue; mort[e] = 1; deg[i]--; const o = g.E[e].a === i ? g.E[e].b : g.E[e].a; if (--deg[o] === 1 && !garde.has(o)) pile.push(o); }
    const idx = new Int32Array(n).fill(-1), N = []; for (let i = 0; i < n; i++) if (garde.has(i) || deg[i] > 2) { idx[i] = N.length; N.push(i); }
    const A = [], sortie = N.map(() => []), entree = N.map(() => []);
    N.forEach((n0, i0) => { for (const e0 of g.adj[n0]) { if (mort[e0]) continue;
      const es = []; let v = n0, e = e0, av = true, re = true, tours = 0; const s = { l: 0, u: 0, d: 0, x: 0, ca: 0, cr: 0, q: null };
      for (;;) { const E = g.E[e], di = E.a === v ? 1 : -1; es.push(di > 0 ? e : ~e); if (E.sens && E.sens !== di) av = false; if (E.sens && E.sens === di) re = false; s.l += E.l; s.u += di > 0 ? E.u : E.d; s.d += di > 0 ? E.d : E.u; if (E.imp < 3) s.x += E.l; s.ca += cout(E, di > 0 ? E.u : E.d); s.cr += cout(E, di > 0 ? E.d : E.u); if (E.neuf && !s.q?.includes(E.neuf)) (s.q ||= []).push(E.neuf); v = di > 0 ? E.b : E.a; if (idx[v] >= 0 || ++tours > 5000) break; const x = g.adj[v].find(k => k !== e && !mort[k]); if (x === undefined) break; e = x; }
      const t = idx[v]; if (t < 0 || t < i0 || t === i0 || (t === i0 && es[0] > ~es[es.length - 1])) continue;
      const a = A.length, k = av ? a : -1, r = re ? a + (av ? 1 : 0) : -1; if (av) { A.push({ o: i0, t, l: s.l, u: s.u, d: s.d, x: s.x, c: s.ca, q: s.q, es, r, cle: a }); sortie[i0].push(a); entree[t].push(a); } if (re) { A.push({ o: t, t: i0, l: s.l, u: s.d, d: s.u, x: s.x, c: s.cr, q: s.q, es: es.map(e => ~e).reverse(), r: k, cle: a }); sortie[t].push(r); entree[i0].push(r); }
    } });
    return { N, idx, A, sortie, entree };
  }
  // Plus courts chemins depuis s, ou vers s si retour ; usage : arcs déjà pris, dans un sens ou dans l'autre
  // Avec usage, le résultat est lu tout de suite puis oublié : toujours les mêmes tableaux, remis à neuf
  function arbre(h, s, max, retour, usage) {
    const n = h.N.length, j = usage && h.jet, D = j ? j.D : new Float64Array(n), L = j ? j.L.fill(0) : new Float32Array(n), U = j ? j.U.fill(0) : new Float32Array(n), X = j ? j.X.fill(0) : new Float32Array(n), Pr = j ? j.P : new Int32Array(n), liste = retour ? h.entree : h.sortie, hk = [0], hv = [s]; D.fill(Infinity); Pr.fill(-1); if (usage && !j) h.jet = { D, L, U, X, P: Pr }; D[s] = 0;
    while (hk.length) {
      const k = hk[0], v = hv[0], lk = hk.pop(), lv = hv.pop(), m = hk.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; }
      if (k > D[v] || L[v] > max) continue;
      for (const a of liste[v]) { const A = h.A[a], t = retour ? A.o : A.t, c = k + A.c * (usage?.has(A.cle) ? 6 : 1); if (c < D[t]) { D[t] = c; L[t] = L[v] + A.l; U[t] = U[v] + A.u; X[t] = X[v] + A.x; Pr[t] = a; let i = hk.length; hk.push(c); hv.push(t); while (i) { const p = (i - 1) >> 1; if (hk[p] <= c) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = c; hv[i] = t; } }
    } return { D, L, U, X, P: Pr, retour };
  }
  function chemin(h, T, t) { const r = []; while (T.P[t] >= 0) { const a = T.P[t]; r.push(a); t = T.retour ? h.A[a].t : h.A[a].o; } return T.retour ? r : r.reverse(); }
  // Partie du réseau d'où l'on peut aller partout et revenir : une rue sans issue légale au départ ne bloque pas la recherche
  function coeur(g, centre) {
    const n = g.X.length, tour = (s, dir) => { const v = new Uint8Array(n), f = [s]; v[s] = 1; while (f.length) { const i = f.pop(); for (const e of g.adj[i]) { const E = g.E[e], di = E.a === i ? 1 : -1, o = di > 0 ? E.b : E.a; if (v[o] || (E.sens && E.sens !== di * dir)) continue; v[o] = 1; f.push(o); } } return v; };
    const l = []; for (let i = 0; i < n; i++) if (g.adj[i].length > 1) l.push([dist(centre, g.X[i]), i]); l.sort((a, b) => a[0] - b[0]); let m = null, mt = 0; for (let k = 0; k < l.length && k < 4000 && mt < n * .4; k += k < 20 ? 1 : 97) { const a = tour(l[k][1], 1), b = tour(l[k][1], -1); let t = 0; for (let i = 0; i < n; i++) if (a[i] &= b[i]) t++; if (t > mt) { mt = t; m = a; } } return m;
  }
  const hasard = g => () => (g = (g * 16807) % 2147483647) / 2147483647;

  /* demande : { centre, rayon (m), km, dplus:[min,max], exigences, nb, graine, tuiles, inedit, deja } */
  function calculer(g, o, suivi = () => {}) {
    const t0 = Date.now(), alea = hasard(o.graine || 7), Dm = o.km * 1000, nb = o.nb || 15, dMoy = (o.dplus[0] + o.dplus[1]) / 2, plat = Math.max(0, 1 - dMoy / o.km / 12), grimpe = Math.max(0, Math.min(1, (dMoy / o.km - 13) / 10)), chasse = !!(g.connu && o.tuiles);
    const PI = [0, 7, 4, 1.45, 1, 1.12], cout = (E, u) => (E.l * PI[Math.min(5, E.imp)] * (E.ville ? 1.2 : 1) * (E.vert ? .85 : 1) * (1 - grimpe * Math.min(.45, u / E.l * 7)) + u * 30 * plat) * (chasse && E.neuf ? .8 : 1), pos = i => g.X[i];
    const permis = i => !o.zone || root.Isochrone.dedans(pos(i), o.zone), bon = coeur(g, o.centre) || []; let d0 = -1, m0 = Infinity; for (let i = 0; i < g.X.length; i++) { if (!bon[i]) continue; const d = dist(o.centre, pos(i)); if (d < m0 && permis(i)) { m0 = d; d0 = i; } } if (d0 < 0 || m0 > 3000) throw new Error('Aucune route près de ce départ.');
    const deps = [d0]; if (o.rayon > 300) { const l = []; for (let i = 0; i < g.X.length; i++) if (bon[i] && g.adj[i].length > 2 && dist(o.centre, pos(i)) < o.rayon && permis(i)) l.push(i); for (let e = 0; e < 200 && l.length && deps.length < 6; e++) { const i = l[Math.floor(alea() * l.length)]; if (deps.every(k => dist(pos(k), pos(i)) > o.rayon / 3)) deps.push(i); } }
    const h = reduire(g, deps, cout); suivi('Réseau prêt', .1); const X = Object.fromEntries(['distance', 'dplus'].map(k => [k, [.12, 1, 3][o.exigences?.[k] ?? 1]])), horsD = u => u < o.dplus[0] ? (o.dplus[0] - u) / Math.max(150, dMoy) : u > o.dplus[1] ? (u - o.dplus[1]) / Math.max(150, dMoy) : 0;
    const noter = r => Math.abs(r.l / Dm - 1) * 5 * X.distance + horsD(r.u) * 2.5 * X.dplus + r.x / r.l * 5, GAIN = .12;
    let B = []; const aller = root.Parcours.garder(h.N.length * 24, i => arbre(h, i, Dm * .55));
    deps.forEach((dep, nd) => {
      const S = h.idx[dep], TA = aller(S), TR = arbre(h, S, Dm * .55, true), l = [], pts = [], esp = Dm / 30, cand = []; for (let i = 0; i < h.N.length; i++) if (TA.L[i] > Dm * .12 && TA.L[i] < Dm * .48 && isFinite(TA.D[i]) && isFinite(TR.D[i])) cand.push(i);
      const vers = chasse ? cand.filter(i => h.sortie[i].some(a => h.A[a].q)) : [], NP = deps.length > 1 ? 24 : 64, hauts = grimpe ? [...cand].sort((a, b) => pos(h.N[b])[2] - pos(h.N[a])[2]).slice(0, Math.ceil(cand.length * .2)) : []; for (const [q, max] of [[vers, NP * .7], [hauts, NP * .6], [cand, NP]]) for (let e = 0; e < q.length * 2 && pts.length < max; e++) { const i = q[Math.floor(alea() * q.length)]; if (pts.every(k => dist(pos(h.N[k]), pos(h.N[i])) > esp)) pts.push(i); }
      pts.forEach((i, k) => { const T = aller(i); for (const j of pts) { if (i === j || !isFinite(T.D[j])) continue; const a = TA.L[i], b = T.L[j], c = TR.L[j], r = { l: a + b + c, u: TA.U[i] + T.U[j] + TR.U[j], x: TA.X[i] + T.X[j] + TR.X[j] }; if (r.l > Dm * 1.25 || r.l < Dm * .72) continue; l.push({ S, dep, i, j, n: noter(r) + Math.max(0, Math.max(a, b, c) / r.l - .42) * 5 + (TA.D[i] + T.D[j] + TR.D[j]) / r.l * .4 }); } if (k % 8 === 0) suivi('Recherche des parcours', .1 + .5 * (nd + k / pts.length) / deps.length); });
      l.sort((a, b) => a.n - b.n); const vu = new Map(); let k = 0; for (const b of l) { if (k >= Math.ceil(400 / deps.length)) break; const c = vu.get(b.i) || 0; if (c > 7) continue; vu.set(b.i, c + 1); B.push(b); k++; }
    });
    B.sort((a, b) => a.n - b.n); const deja = (o.deja || []).map(l => { const s = new Set(); let a; for (const q of l) { const v = g.trouver(q); if (v === undefined) continue; if (a !== undefined && a !== v) for (const e of g.adj[a]) if (g.E[e].a === v || g.E[e].b === v) s.add(e); a = v; } return { ens: s }; }).filter(r => r.ens.size);
    const finis = [], lim = Date.now() + (o.budget || 12000), CIBLE = nb * (deja.length ? 9 : 6);
    for (const b of B) { if (finis.length >= CIBLE || Date.now() > lim) break; const f = tracer(g, h, b, o, aller(b.S), noter); if (f) finis.push(f); if (finis.length % 5 === 0) suivi('Mise au propre', .6 + .38 * finis.length / CIBLE); }
    if (!finis.length) throw new Error('Aucune boucle trouvée. Change la distance ou le départ.');
    const long = new Map(), R = [], part = (a, b) => { let x = 0; for (const e of a) if (b.has(e)) x += g.E[e].l; return x; }, L = s => { let x = long.get(s); if (!x) { x = 0; for (const e of s) x += g.E[e].l; long.set(s, x); } return x; };
    while (R.length < nb && finis.length) { let m = -1, mn = Infinity; finis.forEach((f, i) => { let c = 0; for (const r of [...deja, ...R]) c = Math.max(c, part(f.ens, r.ens) / Math.min(L(f.ens), L(r.ens))); f.commun = c; const n = f.note + (chasse ? f.manque.length * 4 - f.carres * GAIN : 0) + (c > .8 ? 99 : c * 1.6); if (n < mn) { mn = n; m = i; } }); if (finis[m].commun > .8) break; R.push(finis.splice(m, 1)[0]); }
    R.sort((a, b) => a.manque.length - b.manque.length || (chasse ? b.carres - a.carres : 0) || (g.connu && o.inedit && !a.manque.length ? Math.round(b.inedit * 10) - Math.round(a.inedit * 10) : 0) || a.note - b.note).forEach(r => { delete r.ens; delete r.commun; });
    suivi('Terminé', 1); return { parcours: R, stats: { troncons: g.E.length, carrefours: h.N.length, departs: deps.length, brouillons: B.length, ms: Date.now() - t0 } };
  }

  // Appendices : dès que le tracé repasse au même carrefour après un petit tour (3 km) ou un aller-retour (moins de 1,5 km hors parties répétées), ce morceau est retiré
  function rogner(g, dep, p, garde = () => false) {
    const out = [], N = [dep], vu = new Map([[dep, 0]]); p.forEach((s, k) => { const E = g.E[s < 0 ? ~s : s], v = s < 0 ? E.a : E.b; out.push([s, k]); N.push(v); const i = vu.get(v);
      if (i !== undefined) { const c = out.slice(i), n = new Map(); let T = 0, U = 0; for (const [q] of c) { const e = q < 0 ? ~q : q; T += g.E[e].l; n.set(e, (n.get(e) || 0) + 1); } for (const [e, x] of n) if (x === 1) U += g.E[e].l; if ((T <= 3000 || U <= 1500) && !garde(c.map(x => x[1]))) { out.length = i; N.length = i + 1; vu.clear(); N.forEach((x, j) => vu.set(x, j)); return; } }
      vu.set(v, out.length); }); return out;
  }
  function tracer(g, h, b, o, TA, noter) {
    const usage = new Set(); let l = []; const prendre = q => { for (const a of q) usage.add(h.A[a].cle); l.push(...q); };
    prendre(chemin(h, TA, b.i)); let T = arbre(h, b.i, o.km * 700, false, usage); if (!isFinite(T.D[b.j])) return null; prendre(chemin(h, T, b.j)); T = arbre(h, b.j, o.km * 700, false, usage); if (!isFinite(T.D[b.S])) return null; prendre(chemin(h, T, b.S));
    const p = []; for (const a of l) p.length && h.A[a].cle === h.A[p[p.length - 1]].cle ? p.pop() : p.push(a); // aller puis retour immédiat : coupé
    if (!p.length) return null; const es = rogner(g, b.dep, p.flatMap(a => h.A[a].es)).map(x => x[0]); if (!es.length) return null; const m = mesurer(g, b.dep, es, o); if (m.km < o.km * .7 || m.repete > .3) return null;
    m.note = noter({ l: m.km * 1000, u: m.plus, x: m.axes * m.km * 1000 }) + m.repete * 6 + m.manque.length * .6; return m;
  }
  function mesurer(g, dep, es, o) {
    const pts = [[...g.X[dep], ROUTE, 2]], ens = new Set(); let L = 0, x = 0, rep = 0, W = 0, up = 0, dn = 0, ref = g.X[dep][2]; const alt = z => { if (z - ref >= 4) { up += z - ref; ref = z; } else if (ref - z >= 4) { dn += ref - z; ref = z; } };
    for (const s of es) { const e = s < 0 ? ~s : s, E = g.E[e], q = s < 0 ? [...E.geo].reverse() : E.geo; for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], n = Math.max(1, Math.ceil(dist(a, b) / PAS)); for (let k = 1; k <= n; k++) { const p = k === n ? [...b] : [+(a[0] + (b[0] - a[0]) * k / n).toFixed(6), +(a[1] + (b[1] - a[1]) * k / n).toFixed(6), a[2] + (b[2] - a[2]) * k / n]; pts.push([...p, ROUTE, 2]); alt(p[2]); } } L += E.l; if (E.imp < 3) x += E.l; if (E.vu) W += E.l; if (ens.has(e)) rep += E.l; else ens.add(e); }
    let carres = 0; if (g.pris) { const long = new Map(); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], c = P.carre((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (!g.pris.has(c)) long.set(c, (long.get(c) || 0) + dist(a, b)); } for (const v of long.values()) if (v >= 40) carres++; }
    const manque = []; if (Math.abs(L / 1000 / o.km - 1) > .08) manque.push('distance'); if (up < o.dplus[0] - 20 || up > o.dplus[1] + 20) manque.push('dplus');
    return { manque, pts, ens, km: L / 1000, plus: up, moins: dn, route: 1, chemin: 0, sentier: 0, libre: 0, axes: x / L, repete: rep / L, confiance: {}, cotes: [], inedit: g.connu ? 1 - W / L : null, carres, blocs: [{ nom: 'boucle', debut: 0, fin: pts.length - 1, long: L, plus: up, moins: dn }] };
  }

  // Même boucle dans l'autre sens. Là où la route est à sens unique, on contourne au plus court et on reprend le tracé dès que possible
  function inverser(g, brut, o) {
    const n = brut.length - 1; let k0 = 0; while (k0 < n && g.trouver(brut[k0]) === undefined) k0++; if (k0 === n) throw new Error('inconnu');
    const Q = [...brut.slice(k0, n), ...brut.slice(0, k0), brut[k0]].reverse(), R = [g.trouver(Q[0])]; let l = 0; const voie = (a, b, l) => { let m = -1; for (const e of g.adj[a]) { const E = g.E[e]; if ((E.a === a ? E.b : E.a) === b && (m < 0 || Math.abs(E.l - l) < Math.abs(g.E[m].l - l))) m = e; } return m; }, es = [];
    for (let i = 1; i < Q.length; i++) { l += dist(Q[i - 1], Q[i]); const v = g.trouver(Q[i]), a = R[R.length - 1]; if (v === undefined || v === a) continue; const e = voie(a, v, l); if (e < 0) continue; if (Math.abs(g.E[e].l - l) > 30 + l * .05) continue; es.push(e); R.push(v); l = 0; }
    if (R[R.length - 1] !== R[0] || es.length < 3) throw new Error('inconnu'); const cum = [0]; es.forEach(e => cum.push(cum[cum.length - 1] + g.E[e].l));
    const libre = (e, v) => { const E = g.E[e]; return !E.sens || E.sens === (E.a === v ? 1 : -1); }, out = [], src = []; let i = 0;
    while (i < es.length) {
      if (libre(es[i], R[i])) { out.push(g.E[es[i]].a === R[i] ? es[i] : ~es[i]); src.push(i++); continue; }
      // Contournement : la longueur la plus proche du tracé remplacé
      const but = new Map(); for (let j = i + 1; j < R.length && cum[j] - cum[i] < 6000; j++) if (!but.has(R[j])) but.set(R[j], j); const D = new Map([[R[i], 0]]), O = new Map(), fait = new Set(), F = [[0, R[i]]]; let fin = null;
      while (F.length) { let m = 0; for (let k = 1; k < F.length; k++) if (F[k][0] < F[m][0]) m = k; const [c, v] = F[m]; F[m] = F[F.length - 1]; F.pop(); if (fait.has(v)) continue; fait.add(v); if ((fin && 1.1 * c - 6000 >= fin.c) || c > 30000) break;
        const j = but.get(v); if (j !== undefined) { const S = cum[j] - cum[i], x = .1 * c + Math.abs(c - S) + (j < es.length && O.has(v) && O.get(v)[0] === es[j] ? 300 : 0); if (!fin || x < fin.c) fin = { c: x, v, j }; }
        for (const e of g.adj[v]) { if (!libre(e, v)) continue; const E = g.E[e], t = E.a === v ? E.b : E.a, d = c + E.l * [1, 6, 3, 1.3, 1, 1.05][Math.min(5, E.imp)]; if (d < (D.get(t) ?? Infinity)) { D.set(t, d); O.set(t, [e, v]); F.push([d, t]); } } }
      if (!fin) throw new Error('impossible'); const p = []; for (let v = fin.v; v !== R[i];) { const [e, a] = O.get(v); p.push(g.E[e].a === a ? e : ~e); v = a; } for (const s of p.reverse()) { out.push(s); src.push(-9); } i = fin.j;
    }
    // Demi-tours et appendices nés d'un contournement : effacés. Ceux du tracé d'origine (aller-retour au départ) restent
    const voulu = (a, b) => a >= 0 && b >= 0 && (a + 1) % es.length === b, net = rogner(g, R[0], out, c => c.every((k, i) => src[k] >= 0 && (!i || voulu(src[c[i - 1]], src[k])))), p = net.map(x => x[0]), sp = net.map(x => src[x[1]]); while (p.length > 2 && p[0] === ~p[p.length - 1] && !voulu(sp[sp.length - 1], sp[0])) { p.shift(); p.pop(); sp.shift(); sp.pop(); } if (!p.length) throw new Error('impossible');
    const dep = p[0] < 0 ? g.E[~p[0]].b : g.E[p[0]].a, r = mesurer(g, dep, p, o), P0 = brut[0], ens = new Set(es); let autre = 0; for (const s of p) { const e = s < 0 ? ~s : s; if (!ens.has(e)) autre += g.E[e].l; } delete r.ens;
    // Même point de départ qu'avant
    let m = Infinity, k = 0; r.pts.forEach((q, i) => { const d = dist(q, P0); if (d < m - .01) { m = d; k = i; } }); if (k && k < r.pts.length - 1) r.pts = [...r.pts.slice(k, -1), ...r.pts.slice(0, k + 1)]; return { ...r, contourne: autre, forme: 2 };
  }

  const emprise = o => (o.rayon || 0) + o.km * 250 + 1500, FIN = 60;
  async function charger(o, suivi = () => {}, signal, sources = {}) {
    const lire = sources.route || lireIGN, fin = o.km <= FIN, l = tuiles(o.centre, emprise(o)).map(t => ({ t, fin })), res = []; if (!fin) for (const t of tuiles(o.centre, (o.rayon || 0) + 1500)) { const x = l.find(y => y.t.cle === t.cle); if (x) x.fin = true; else l.push({ t, fin: true }); }
    let fait = 0, i = 0, manquants = 0, etranger = 0, panne = null; await Promise.all(Array.from({ length: 5 }, async () => { while (i < l.length) { const { t, fin } = l[i++]; try { const r = await lire(t, fin, signal); if (r.sansEtranger) etranger++; res.push(r); } catch (e) { if (e.name === 'AbortError' || (o.centre[0] >= t.b[0] && o.centre[0] <= t.b[2] && o.centre[1] >= t.b[1] && o.centre[1] <= t.b[3])) throw e; manquants++; panne = e; } suivi('Chargement des routes', ++fait / l.length); } }));
    if (manquants > l.length * .7) throw panne; return { graphe: construire(res.flat(), o.centre, sources.connu), tuiles: l.length, manquants, etranger };
  }
  root.Boucles = { charger, calculer, inverser, construire, emprise, lireIGN, tuiles };
})(typeof self !== 'undefined' ? self : globalThis);
