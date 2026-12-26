// Éditeur de parcours : calcul seul. Un parcours est découpé en morceaux entre des poignées posées sur des carrefours ;
// déplacer une poignée ne recalcule que les deux morceaux qui la touchent.
// Une poignée peut aussi être libre : elle reste où on la pose, reliée tout droit, hors des chemins connus.
(function (root) {
  const P = root.Parcours, ROUTE = 2, LIBRE = 3, dist = P.dist;

  function creer(g, p, o) {
    const E = g.E, n = g.X.length, pos = i => [g.X[i], g.Y[i]], autre = (e, x) => E[e].a === x ? E[e].b : E[e].a, course = o.sport === 'course';
    // Chemin direct, avec une préférence pour le bon terrain mais sans grands détours
    const TERRAIN = course ? [4, 2.5, 1] : [1, 1, 1.6], cout = E.map(e => e.l * TERRAIN[e.ty] * (e.rapide ? 2 : 1) * (e.niv === 3 && e.ty !== ROUTE ? 1.5 : 1) * (e.tech && o.eviterTechnique ? 3 : 1) * (1 + Math.max(0, Math.abs(e.dz) / Math.max(e.l, 15) - .25) * 6));
    // Réseaux séparés les uns des autres : une poignée reste sur celui du parcours
    const ilot = new Int32Array(n).fill(-1); for (let i = 0, k = 0; i < n; i++) { if (ilot[i] >= 0) continue; const f = [i]; ilot[i] = k; while (f.length) { const x = f.pop(); for (const e of g.adj[x]) { const v = autre(e, x); if (ilot[v] < 0) { ilot[v] = k; f.push(v); } } } k++; }
    function chemin(a, b, pris) {
      if (a === b) return []; const D = new Map([[a, 0]]), O = new Map(), fait = new Set(), but = pos(b), hk = [0], hv = [a];
      const poser = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const q = (i - 1) >> 1; if (hk[q] <= k) break; hk[i] = hk[q]; hv[i] = hv[q]; i = q; } hk[i] = k; hv[i] = v; };
      while (hk.length) {
        const v = hv[0], lk = hk.pop(), lv = hv.pop(), m = hk.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; }
        if (fait.has(v)) continue; fait.add(v); if (v === b) break; const d = D.get(v);
        for (const e of g.adj[v]) { const t = autre(e, v), c = d + cout[e] * (pris?.get(e) || 1); if (c < (D.get(t) ?? Infinity)) { D.set(t, c); O.set(t, e); poser(c + dist(pos(t), but), t); } }
      }
      if (!fait.has(b)) return null; const r = []; for (let x = b; x !== a;) { const e = O.get(x); r.push(e); x = autre(e, x); } return r.reverse();
    }

    // ---------- Tracé libre : points et traits ajoutés au réseau, sans jamais servir à calculer un chemin ----------
    const inconnus = new Set(), estLibre = v => v >= n; g.coins = new Set();
    // Altitude estimée d'après les chemins proches, en attendant celle de l'IGN
    function estimer(q) { const kx = 111195 * Math.cos(q[1] * Math.PI / 180); let s = 0, w = 0, m = Infinity, z = 0; for (let i = 0; i < n; i++) { const x = (g.X[i] - q[0]) * kx; if (x > 400 || x < -400) continue; const y = (g.Y[i] - q[1]) * 111195, d = x * x + y * y; if (d < m) { m = d; z = g.Z[i]; } if (d < 160000) { const p = 1 / (d + 25) ** 2; s += p * g.Z[i]; w += p; } } return w ? s / w : m < Infinity ? z : g.Z[W?.[0] ?? 0]; }
    const noeudLibre = (q, z) => { const i = g.X.length; g.X.push(+q[0].toFixed(6)); g.Y.push(+q[1].toFixed(6)); g.adj.push([]); g.Z.push(z ?? estimer(q)); if (z === undefined) inconnus.add(i); return i; };
    const point = i => [g.X[i], g.Y[i], g.Z[i]], trait = (a, b) => { E.push({ a, b, l: dist(pos(a), pos(b)), dz: g.Z[b] - g.Z[a], ty: LIBRE, rapide: 0, niv: 3, tech: 0, vu: 0, neuf: '', geo: [point(a), point(b)] }); return { e: E.length - 1, c: -1 }; };
    function droite(a, b) { const A = pos(a), B = pos(b), m = Math.max(1, Math.ceil(dist(A, B) / 40)), l = []; let v = a; for (let i = 1; i <= m; i++) { const w = i === m ? b : noeudLibre([A[0] + (B[0] - A[0]) * i / m, A[1] + (B[1] - A[1]) * i / m]); l.push(trait(v, w)); v = w; } return l; }
    let W, J, T;

    // ---------- Du tracé aux chemins du réseau ----------
    const N = p.pts.length - 1, noeud = i => g.trouver(p.pts[i % N]), blocDe = i => { const k = p.blocs.findIndex(b => b.nom === 'cote' && i >= b.debut && i < b.fin); return k; };
    const alea = i => { const q = p.pts[i % N], v = noeudLibre(q, q[2]); g.coins.add(v); return v; };
    let i0 = 0; if (p.pts[1][3] !== LIBRE || noeud(0) !== undefined) while (i0 < N && noeud(i0) === undefined) i0++; if (i0 === N) throw new Error('Ce parcours ne correspond plus aux chemins de la carte.');
    const suite = []; let x = noeud(i0) ?? alea(i0), perdus = 0; const dep = x;
    for (let i = i0; i < i0 + N;) {
      // Partie libre d'un tracé déjà modifié : reprise telle quelle, jusqu'à son prochain coin
      const T3 = k => p.pts[k % N || N][3] === LIBRE;
      if (T3(i + 1)) { let j = i + 1; const fin = k => k === i0 + N || !T3(k + 1) || p.pts[k % N][5]?.length === 0; for (; ; j++) { const q = p.pts[j % N], f = fin(j), w = j === i0 + N ? dep : f ? noeud(j) ?? alea(j) : noeudLibre(q, q[2]); suite.push(trait(x, w)); x = w; if (f) break; } i = j; continue; }
      let pris = -1, long = 0; for (const e of g.adj[x]) { const G = E[e].geo, k = G.length - 1, av = E[e].a === x; if (k <= long || i + k > i0 + N) continue; let ok = true; for (let j = 1; j <= k && ok; j++) { const q = av ? G[j] : G[k - j], r = p.pts[(i + j) % N]; ok = q[0] === r[0] && q[1] === r[1]; } if (ok) { pris = e; long = k; } }
      if (pris >= 0) { suite.push({ e: pris, c: blocDe(i % N) }); x = autre(pris, x); i += long; continue; }
      // La carte a changé à cet endroit : on rejoint le prochain point connu
      let j = i + 1, l = 0; for (; j <= i0 + N; j++) { l += dist(p.pts[(j - 1) % N], p.pts[j % N]); const v = noeud(j); if (v !== undefined && v !== x && !estLibre(x) && ilot[v] === ilot[x]) { const c = chemin(x, v), lc = c?.reduce((s, e) => s + E[e].l, 0); if (c && lc < l * 2 + 200) { c.forEach(e => suite.push({ e, c: -1 })); perdus += l; x = v; break; } } }
      if (j > i0 + N) throw new Error('Ce parcours ne correspond plus aux chemins de la carte.'); i = j;
    }
    if (x !== dep) { const c = estLibre(x) || estLibre(dep) ? null : chemin(x, dep); if (!c) throw new Error('Ce parcours ne correspond plus aux chemins de la carte.'); c.forEach(e => suite.push({ e, c: -1 })); }
    const COTES = p.blocs.map((b, k) => b.nom === 'cote' ? { l: b.l, p: b.p, u: b.l * b.p, q: 0, nb: suite.filter(s => s.c === k).length, cle: suite.find(s => s.c === k)?.e } : null);

    // ---------- État : W[k] = carrefour de la poignée k, J[k] = morceau de k à k + 1, T[k] = posée à la main ----------
    W = [dep]; J = [[]]; T = [true]; const terre = ilot[suite.map(s => E[s.e].a).find(v => v < n) ?? 0]; {
      const L = suite.reduce((s, q) => s + E[q.e].l, 0), nb = Math.max(5, Math.min(14, Math.round(L / 1200))), pas = L / nb; let l = 0, v = dep, der = 0;
      suite.forEach((s, i) => { J[J.length - 1].push(s); l += E[s.e].l; v = autre(s.e, v); const seuil = der + pas; const coin = g.coins.has(v); if (i < suite.length - 1 && (coin || (suite[i + 1] && (E[s.e].ty === LIBRE) !== (E[suite[i + 1].e].ty === LIBRE)))) { W.push(v); J.push([]); T.push(true); der = l; } else if (l >= seuil - pas * .25 && E[s.e].ty !== LIBRE && (g.adj[v].length > 2 || l >= seuil + pas * .15) && L - l > pas * .5 && i < suite.length - 1) { W.push(v); J.push([]); T.push(false); der = l; } });
    }
    const passe = [], garder = () => passe.push({ W: [...W], J: J.map(j => [...j]), T: [...T] }), long = l => l.reduce((s, q) => s + E[q.e].l, 0), mod = k => (k + W.length) % W.length;
    // Chemin neuf entre deux poignées : on évite de reprendre ce qui est déjà couru, surtout le morceau voisin
    function relier(a, b, sauf, voisin = []) { if (estLibre(a) || estLibre(b)) return droite(a, b); const pris = new Map(); J.forEach((j, k) => { if (!sauf.includes(k)) j.forEach(s => pris.set(s.e, 2)); }); voisin.forEach(s => pris.set(s.e, 4)); const c = chemin(a, b, pris); return c && c.map(e => ({ e, c: -1 })); }
    // Aller-retour inutile autour d'une poignée : on la ramène à l'embranchement. Une poignée posée à la main garde les siens, sauf les tout petits.
    function ebarber(k) {
      const a = J[mod(k - 1)], b = J[k]; let m = 0, l = 0; while (m < a.length - 1 && m < b.length - 1 && a[a.length - 1 - m].e === b[m].e) l += E[b[m++].e].l;
      if (!m || k === 0 || (T[k] && l > 60)) return; for (let i = 0; i < m; i++) W[k] = autre(b[i].e, W[k]); a.splice(a.length - m); b.splice(0, m);
    }
    function mesurer() {
      const l = J.flat(), nb = COTES.map((c, k) => c && l.filter(s => s.c === k).length === c.nb), B = [];
      for (const s of l) { const c = s.c >= 0 && nb[s.c] ? s.c : -1, d = B[B.length - 1]; if (d && d.c === c) d.es.push(s.e); else B.push({ c, es: [s.e] }); }
      B.forEach((b, k) => { b.nom = b.c >= 0 ? 'cote' : B.length === 1 ? 'boucle' : k === 0 ? 'echauffement' : k === B.length - 1 ? 'retour' : 'liaison'; if (b.c >= 0) { b.l = COTES[b.c].l; b.p = COTES[b.c].p; } });
      const C = B.filter(b => b.c >= 0).map(b => COTES[b.c]), avant = COTES.filter(Boolean).length; B.forEach(b => delete b.c);
      const m = P.mesurer(g, W[0], B, o, C, C.some((c, i) => C.findIndex(d => d.cle === c.cle) !== i)); if (!m) throw new Error('Tracé incohérent.');
      const { ens, _, ...r } = m; if (C.length < avant || (o.seance && C.length < o.seance.nb)) r.manque.push('cotes');
      let d = 0; const poignees = W.map((w, k) => { const q = { p: pos(w), d }; d += long(J[k]); return q; }); poignees.forEach((q, k) => { q.libre = estLibre(W[k]); }); return { mesure: r, poignees, retours: passe.length, perdus, attente: J.some(j => j.some(s => inconnus.has(E[s.e].a) || inconnus.has(E[s.e].b))) };
    }
    const proche = (q, max) => { let m = max, k = -1; const il = terre; for (let i = 0; i < n; i++) { if (ilot[i] !== il || !g.adj[i].length) continue; const d = dist(q, pos(i)); if (d < m) { m = d; k = i; } } return k; };
    const refus = t => ({ refus: t });
    // Coupe le morceau k au plus près d'une distance donnée depuis son début ; rend vrai si une poignée y est ajoutée
    function couper(k, d) { const L = long(J[k]); if (d < 40 || L - d < 40 || J[k].length < 2) return false; let l = 0, v = W[k], m = Infinity, ou = 0, w = v; J[k].forEach((s, i) => { l += E[s.e].l; v = autre(s.e, v); if (i < J[k].length - 1 && Math.abs(l - d) < m) { m = Math.abs(l - d); ou = i + 1; w = v; } }); W.splice(k + 1, 0, w); T.splice(k + 1, 0, false); J.splice(k, 1, J[k].slice(0, ou), J[k].slice(ou)); return true; }
    const surChemin = k => J[k].every(s => E[s.e].ty !== LIBRE);
    // Pose libre : le tracé quitte les chemins un peu avant et les reprend un peu après, sans toucher au reste
    function liberer(k, q) {
      garder(); const v = noeudLibre(q), D = Math.max(80, Math.min(400, dist(pos(W[k]), q))); g.coins.add(v);
      if (!estLibre(W[k])) { if (surChemin(k)) couper(k, D); const a = mod(k - 1); if (surChemin(a) && couper(a, long(J[a]) - D) && k) k++; }
      W[k] = v; T[k] = true; J[mod(k - 1)] = droite(W[mod(k - 1)], v); J[k] = droite(v, W[mod(k + 1)]); return { ...mesurer(), choisi: k, bouge: true };
    }
    return {
      // Point libre ajouté après la poignée k, ou sur le morceau le plus proche si aucune n'est choisie
      inserer(k, q) {
        const pres = j => { let m = Infinity, ou = 0, l = 0, v = W[j]; J[j].forEach((s, i) => { l += E[s.e].l; v = autre(s.e, v); const d = dist(pos(v), q); if (i < J[j].length - 1 && d < m) { m = d; ou = l; } }); return [m, ou]; };
        if (k < 0) { let m = Infinity; for (let j = 0; j < J.length; j++) { const [d] = pres(j); if (d < m) { m = d; k = j; } } if (surChemin(k)) { const [, ou] = pres(k); if (couper(k, ou)) { const r = liberer(k + 1, q), av = passe[passe.length - 1]; av.J.splice(k, 2, av.J[k].concat(av.J[k + 1])); av.W.splice(k + 1, 1); av.T.splice(k + 1, 1); return r; } } }
        garder(); if (surChemin(k)) couper(k, pres(k)[1]); const v = noeudLibre(q), b = W[mod(k + 1)]; g.coins.add(v); W.splice(k + 1, 0, v); T.splice(k + 1, 0, true); J.splice(k, 1, droite(W[k], v), droite(v, b)); return { ...mesurer(), choisi: k + 1, bouge: true };
      },
      // Aperçu pendant le geste : même calcul, puis tout est remis en place
      essayer(action, ...args) {
        const av = { W: [...W], J: J.map(j => [...j]), T: [...T] }, np = passe.length, nx = g.X.length, ne = E.length, r = this[action](...args); passe.length = np; ({ W, J, T } = av);
        for (const l of [g.X, g.Y, g.Z, g.adj]) l.length = nx; E.length = ne; for (const s of [inconnus, g.coins]) for (const v of [...s]) if (v >= nx) s.delete(v); return { ...r, essai: true };
      },
      // Altitude réelle des points libres, lue à l'IGN ; hors réseau, l'estimation reste
      async altitudes(lire) {
        const l = [...inconnus].filter(v => v < g.X.length); l.forEach(v => inconnus.delete(v)); let rate = false;
        for (let i = 0; i < l.length; i += 100) { const t = l.slice(i, i + 100); try { const z = await lire(t.map(pos)); t.forEach((v, k) => { if (z[k] > -100) g.Z[v] = z[k]; }); } catch { rate = true; } }
        for (let e = E.length - 1; e >= 0 && E[e].ty === LIBRE; e--) { const A = E[e]; A.dz = g.Z[A.b] - g.Z[A.a]; A.geo = [point(A.a), point(A.b)]; } return { ...mesurer(), affine: true, estime: rate };
      },
      mesurer,
      deplacer(k, q, libre) {
        if (libre) return liberer(k, q);
        const v = proche(q, 400); if (v < 0) return refus('Aucun chemin près de ce point.'); if (v === W[k]) return mesurer();
        const a = mod(k - 1), b = mod(k + 1); if (v === W[a] || v === W[b]) return refus('Trop près du point voisin : supprime plutôt ce point.');
        const j1 = relier(W[a], v, [a, k]), j2 = j1 && relier(v, W[b], [a, k], j1); if (!j1 || !j2) return refus('Aucun chemin ne relie ce point.');
        garder(); W[k] = v; T[k] = true; J[a] = j1; J[k] = j2; ebarber(k); ebarber(a); ebarber(b); return mesurer();
      },
      // d : distance depuis le départ. La poignée se pose sur le tracé sans le changer
      ajouter(d) {
        let l = 0; for (let k = 0; k < J.length; k++) { let v = W[k], m = Infinity, ou = 0, w = v; const l0 = l; J[k].forEach((s, i) => { l += E[s.e].l; v = autre(s.e, v); if (i < J[k].length - 1 && Math.abs(l - d) < m) { m = Math.abs(l - d); ou = i + 1; w = v; } });
          if (d > l && k < J.length - 1) continue; if (!ou || Math.min(d - l0, l - d) < 25) return refus('Il y a déjà un point ici.');
          garder(); W.splice(k + 1, 0, w); T.splice(k + 1, 0, true); J.splice(k, 1, J[k].slice(0, ou), J[k].slice(ou)); return { ...mesurer(), choisi: k + 1 }; }
      },
      supprimer(k) {
        if (!k) return refus('Le départ se déplace, mais ne se supprime pas.'); if (W.length < 4) return refus('Garde au moins trois points.');
        const a = k - 1, b = mod(k + 1), j = relier(W[a], W[b], [a, k]); if (!j || !j.length) return refus('Aucun chemin ne relie les points voisins.');
        garder(); J.splice(a, 2, j); W.splice(k, 1); T.splice(k, 1); ebarber(a); ebarber(mod(k)); return mesurer();
      },
      annuler() { const s = passe.pop(); if (s) ({ W, J, T } = s); return mesurer(); },
    };
  }
  root.Retouche = { creer };
})(typeof self !== 'undefined' ? self : globalThis);
