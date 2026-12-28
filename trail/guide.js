// Guidage à vélo : recale un tracé quelconque (parcours de l'appli ou GPX) sur les routes de l'IGN, puis en tire
// les virages, les noms de rue et les sorties de rond-point. Calcule aussi le chemin pour rejoindre le parcours.
(function (root) {
  const P = root.Parcours, M = 111195, RAD = Math.PI / 180, ROUTE = 2, LIBRE = 3;
  const CHAMPS = 'geometrie,cleabs,nature,prive,acces_pieton,etat_de_l_objet,vitesse_moyenne_vl,importance,sens_de_circulation,nom_voie_ban_gauche,nom_voie_ban_droite,nom_collaboratif_gauche,cpx_numero,cpx_toponyme_voie_verte';
  const tourne = (a, b) => ((b - a) % 360 + 540) % 360 - 180, dir = (a, b) => (Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD + 360) % 360;
  const ABR = { R: 'Rue', RTE: 'Route', AV: 'Avenue', BD: 'Boulevard', CHE: 'Chemin', IMP: 'Impasse', PL: 'Place', ALL: 'Allée', RPT: 'Rond-point', SEN: 'Sentier', QU: 'Quai', QUAI: 'Quai', SQ: 'Square', PAS: 'Passage', FG: 'Faubourg', RES: 'Résidence', LOT: 'Lotissement', VOI: 'Voie', CRS: 'Cours', MTE: 'Montée', HAM: 'Hameau', RLE: 'Ruelle' };
  const PETITS = /^(de|du|des|la|le|les|et|à|au|aux|en|sur|sous)$/i;
  function nommer(q) {
    const b = q.nom_voie_ban_gauche || q.nom_voie_ban_droite || '', c = q.nom_collaboratif_gauche || '', n = q.cpx_numero || ''; let s = b.trim() || c.trim();
    if (s) { const m = s.split(/\s+/), t = ABR[m[0].toUpperCase()]; if (t) m[0] = t; s = s === s.toUpperCase() || !b ? m.map((x, i) => i && PETITS.test(x) ? x.toLowerCase() : x.toLowerCase().replace(/(^|[-'])(\p{L})/gu, (_, a, l) => a + l.toUpperCase()).replace(/^(D|L)'/, (_, l) => l.toLowerCase() + "'")).join(' ') : m.join(' '); }
    return s || n || q.cpx_toponyme_voie_verte || '';
  }
  // Tronçon réduit : [id, type, rapide, sens (0 double, 1 direct, -1 inverse), rond-point, importance, à éviter, nom, points]
  function alleger(features) {
    const r = []; for (const f of features) {
      const q = f.properties, n = q.nature || ''; if (q.etat_de_l_objet !== 'En service' || /autorout|Bac/.test(n)) continue; const c = f.geometry.coordinates; if (c.length < 2) continue;
      r.push([q.cleabs, /Sentier|Escalier/.test(n) ? 0 : /Chemin|empierr/.test(n) ? 1 : ROUTE, q.vitesse_moyenne_vl >= 60 ? 1 : 0, q.sens_de_circulation === 'Sens direct' ? 1 : q.sens_de_circulation === 'Sens inverse' ? -1 : 0, n === 'Rond-point' ? 1 : 0, +q.importance || 6, q.prive || q.acces_pieton === 'Interdit' || n === 'Bretelle' ? 2 : n === 'Escalier' ? 1 : 0, nommer(q), c.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), +(p[2] || 0).toFixed(1)])]);
    } return r;
  }
  const lireIGN = (t, signal) => P.lireIGN(t, signal, CHAMPS, alleger);

  // Repère plan en mètres, le même que celui du suivi : les distances le long du parcours coïncident
  function plan(o) { const kx = M * Math.cos(o[1] * RAD); return { xy: p => [(p[0] - o[0]) * kx, (p[1] - o[1]) * M], ll: q => [o[0] + q[0] / kx, o[1] + q[1] / M] }; }
  function ligne(Q) {
    const cum = [0]; for (let i = 1; i < Q.length; i++) cum.push(cum[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const n = Q.length, L = cum[n - 1];
    const rang = d => { let a = 1, b = n - 1; while (a < b) { const m = (a + b) >> 1; cum[m] < d ? a = m + 1 : b = m; } return a; };
    const en = d => { d = Math.max(0, Math.min(L, d)); const i = rang(d), u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return [Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * u, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * u]; };
    const proche = (q, d0 = 0, d1 = L) => { let m = Infinity, r = 0; for (let i = rang(Math.max(0, d0)); i < n && cum[i - 1] <= d1; i++) { const a = Q[i - 1], b = Q[i], vx = b[0] - a[0], vy = b[1] - a[1], l = vx * vx + vy * vy, u = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / l)) : 0, e = Math.hypot(a[0] + vx * u - q[0], a[1] + vy * u - q[1]); if (e < m) { m = e; r = cum[i - 1] + (cum[i] - cum[i - 1]) * u; } } return [m, r]; };
    return { Q, cum, L, en, rang, proche };
  }
  function reseau(T, xy) {
    const id = new Map(), adj = [], pos = [], E = [], vus = new Set(), noeud = p => { const k = p[0] + ',' + p[1]; let i = id.get(k); if (i === undefined) { id.set(k, i = pos.length); pos.push(xy(p)); adj.push([]); } return i; };
    for (const [cle, ty, rap, sens, rp, imp, non, nom, c] of T) { if (vus.has(cle)) continue; vus.add(cle); const a = noeud(c[0]), b = noeud(c[c.length - 1]), li = ligne(c.map(xy)); if (!li.L) continue; const e = E.length; E.push({ a, b, ty, rap, sens, rp, imp, non, nom, li, z: c.map(p => p[2]), l: li.L }); adj[a].push(e); if (a !== b) adj[b].push(e); }
    return { E, adj, pos };
  }
  const bout = (g, s, fin) => (s.dir > 0) === fin ? g.E[s.e].b : g.E[s.e].a, sortDe = (g, e, n) => { const E = g.E[e]; return !E.sens || (E.sens > 0 ? E.a === n : E.b === n); };
  // Direction d'un tronçon quand on quitte le carrefour n
  const cap = (g, e, n, l = 20) => { const E = g.E[e], m = Math.min(l, E.l); return dir(g.pos[n], E.li.en(E.a === n ? m : E.l - m)); };

  // ---------- Recalage : la suite de tronçons la plus plausible, malgré le décalage du GPS ou d'une autre carte ----------
  function recaler(g, R, vtt) {
    const PAS = 15, C = 40, grille = new Map(), cle = (i, j) => i * 1e6 + j;
    g.E.forEach((E, e) => { const Q = E.li.Q, vu = new Set(); for (let i = 1; i < Q.length; i++) { const n = Math.max(1, Math.ceil((E.li.cum[i] - E.li.cum[i - 1]) / 20)); for (let k = 0; k <= n; k++) { const c = cle(Math.floor((Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * k / n) / C), Math.floor((Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * k / n) / C)); if (!vu.has(c)) { vu.add(c); let l = grille.get(c); if (!l) grille.set(c, l = []); l.push(e); } } } });
    const N = Math.max(2, Math.ceil(R.L / PAS)), pas = R.L / N, S = [];
    for (let i = 0; i <= N; i++) {
      const d = i * pas, q = R.en(d), h = dir(R.en(d - 9), R.en(d + 9)), a = Math.floor(q[0] / C), b = Math.floor(q[1] / C), vu = new Set(), l = [];
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (const e of grille.get(cle(a + x, b + y)) || []) { if (vu.has(e)) continue; vu.add(e); const E = g.E[e], [m, s] = E.li.proche(q); if (m > 38) continue; const he = dir(E.li.en(s - 6), E.li.en(s + 6)); for (const di of [1, -1]) l.push({ e, dir: di, s, c: (m / 7) ** 2 / 2 + (1 - Math.cos(tourne(h, he + (di < 0 ? 180 : 0)) * RAD)) * 1.6 + (E.sens && E.sens !== di ? .3 : 0) + (E.ty < ROUTE && !vtt ? .35 : 0) + (E.non ? .2 : 0) }); }
      l.sort((x, y) => x.c - y.c); l.length = Math.min(l.length, 9); l.push({ e: -1, c: 6.5 }); S.push(l); // dernier état : hors des routes connues
    }
    // Carrefours atteignables juste après un tronçon
    const memo = new Map(), suite = (n, max) => { const k = n + '|' + max; let r = memo.get(k); if (r) return r; r = new Map([[n, { d: 0, p: null }]]); const f = [n]; while (f.length) { f.sort((x, y) => r.get(y).d - r.get(x).d); const v = f.pop(), dv = r.get(v).d; for (const e of g.adj[v]) { const E = g.E[e], t = E.a === v ? E.b : E.a, d = dv + E.l; if (d > max || (r.has(t) && r.get(t).d <= d)) continue; r.set(t, { d, p: { e, dir: E.a === v ? 1 : -1 }, de: v }); f.push(t); } } if (memo.size > 5000) memo.clear(); memo.set(k, r); return r; };
    S[0].forEach(s => { s.t = s.c; });
    for (let i = 1; i <= N; i++) for (const B of S[i]) {
      B.t = Infinity; for (const A of S[i - 1]) {
        let c, via = null; if (A.e < 0 || B.e < 0) c = A.e === B.e ? 0 : 7; else {
          c = Infinity; if (A.e === B.e && A.dir === B.dir) { const n = (B.s - A.s) * A.dir; if (n > -10) c = Math.abs(n - pas) / 8; }
          if (c > 2) { const EA = g.E[A.e], EB = g.E[B.e], r = A.dir > 0 ? EA.l - A.s : A.s, f = B.dir > 0 ? B.s : EB.l - B.s, u = suite(bout(g, A, true), 75).get(bout(g, B, false)); if (u) { const k = Math.abs(r + u.d + f - pas) / 8 + (A.e === B.e ? 4 : .05); if (k < c) { c = k; via = [bout(g, A, true), bout(g, B, false)]; } } }
          if (c > 14) c = 14, via = 'saut';
        }
        if (A.t + c + B.c < B.t) { B.t = A.t + c + B.c; B.av = A; B.via = via; }
      }
    }
    let s = S[N].reduce((a, b) => b.t < a.t ? b : a); const l = []; for (let i = N; i >= 0; i--) { l.push(s); s = s.av; } l.reverse();
    // Étapes : tronçons parcourus dans l'ordre, d = endroit du parcours où chacun commence ; null = coupure
    const et = []; l.forEach((x, i) => {
      if (x.e < 0) { if (et.length && et[et.length - 1]) et.push(null); return; } const av = i && l[i - 1], d = i * pas;
      if (!i || av.e < 0 || x.via === 'saut') { if (et.length && et[et.length - 1]) et.push(null); et.push({ e: x.e, dir: x.dir, d }); return; }
      if (!x.via) return; const en = n => Math.max(et[et.length - 1].d, R.proche(g.pos[n], d - pas - 35, d + 35)[1]), ch = [], T = suite(x.via[0], 75); let v = x.via[1]; while (v !== x.via[0]) { const u = T.get(v); ch.push(u.p); v = u.de; } ch.reverse(); let n = x.via[0]; for (const p of ch) { et.push({ ...p, d: en(n) }); n = bout(g, p, true); } et.push({ e: x.e, dir: x.dir, d: en(n) });
    });
    return { et, etat: d => l[Math.max(0, Math.min(N, Math.round(d / pas)))], pas };
  }

  // ---------- Virages ----------
  const direQ = (t, a = Math.abs(t)) => { const c = t > 0 ? 'à droite' : 'à gauche'; return a > 168 ? 'demi-tour' : a > 135 ? 'virage serré ' + c : a > 50 ? c : 'légèrement ' + c; };
  function manoeuvres(g, et, vtt) {
    const V = []; let i = 0;
    while (i < et.length) {
      if (!et[i]) { i++; continue; } let f = i; while (f + 1 < et.length && et[f + 1]) f++;
      const l = et.slice(i, f + 1), Q = [], noeuds = []; l.forEach((s, k) => { const q = g.E[s.e].li.Q, r = s.dir > 0 ? q : [...q].reverse(); noeuds.push(Q.length ? Q.length - 1 : 0); r.forEach((p, j) => { if (j || !k) Q.push(p); }); }); if (Q.length < 2) { i = f + 1; continue; } const T = ligne(Q), dn = k => T.cum[noeuds[k]];
      const rue = k => { for (let j = k, m = 0; j < l.length && m < 80; m += g.E[l[j].e].l, j++) if (g.E[l[j].e].nom && !g.E[l[j].e].rp) return g.E[l[j].e].nom; return ''; };
      for (let k = 1; k < l.length; k++) {
        const A = g.E[l[k - 1].e], B = g.E[l[k].e], n = bout(g, l[k], false), c = g.pos[n], x = dn(k), av = dir(T.en(x - 20), c);
        if (B.rp) {
          if (A.rp) continue; let j = k; while (j < l.length && g.E[l[j].e].rp) j++; if (j >= l.length) break; const s = bout(g, l[j], false), ap = dir(g.pos[s], T.en(dn(j) + 25)), t = tourne(dir(T.en(x - 30), T.en(x - 4)), ap);
          // Sorties comptées dans le sens de circulation, depuis l'entrée ; une voie qui ne fait qu'entrer ne compte pas
          let v = n, nb = 0, ok = false; const bras = []; for (let z = 0; z < 60; z++) { const e = g.adj[v].find(e => g.E[e].rp && sortDe(g, e, v) && !(g.E[e].sens === 0 && z)); if (e === undefined) break; v = g.E[e].a === v ? g.E[e].b : g.E[e].a; const o = g.adj[v].filter(e => !g.E[e].rp && g.E[e].ty === ROUTE && g.E[e].non < 2 && sortDe(g, e, v)); if (o.length || v === s) { nb++; bras.push(Math.round(tourne(av, cap(g, o[0] ?? l[j].e, v, 25)))); } if (v === s) { ok = true; break; } if (v === n) break; }
          V.push({ d: l[k].d, quoi: 'rond-point', t: Math.round(t), sortie: ok && nb < 9 ? nb : 0, bras: bras.slice(0, -1), rue: rue(j), fin: l[j].d }); k = j; continue;
        }
        if (l[k].e === l[k - 1].e) { V.push({ d: l[k].d, quoi: 'demi-tour', t: 180, rue: '' }); continue; }
        if (A.rp) continue; const t = tourne(av, dir(c, T.en(x + 20))), a = Math.abs(t);
        const autres = g.adj[n].filter(e => e !== l[k].e && e !== l[k - 1].e && !g.E[e].rp && g.E[e].non < 2 && sortDe(g, e, n) && (vtt || g.E[e].ty === ROUTE || B.ty < ROUTE)).map(e => ({ E: g.E[e], t: tourne(av, cap(g, e, n)) })).filter(o => Math.abs(o.t) < 155 && Math.abs(tourne(o.t, t)) > 10); if (!autres.length) continue;
        const rival = autres.reduce((m, o) => Math.abs(o.t) < Math.abs(m.t) ? o : m), ra = Math.abs(rival.t), axe = A.ty === B.ty && B.imp <= A.imp && (A.nom === B.nom || !B.nom) && autres.every(o => o.E.imp > B.imp || o.E.ty < B.ty);
        let quoi = ''; if (a > 50) { if (!(axe && ra > 60 && a < 100)) quoi = direQ(t); } else if (axe) continue; else if (ra < 38 && Math.abs(tourne(rival.t, t)) < 55 && (a > 12 || ra < 25)) quoi = 'reste ' + (tourne(rival.t, t) > 0 ? 'à droite' : 'à gauche'); else if (a > 28 && ra < a + 8) quoi = direQ(t);
        if (!quoi) continue; const p = V[V.length - 1], v = { d: l[k].d, quoi, t: Math.round(t), rue: rue(k) };
        // Carrefour en deux temps du même côté : une seule annonce
        if (p && !p.sortie && v.d - (p.fin ?? p.d) < 24 && p.t * v.t > 0) { if (Math.abs(v.t) > Math.abs(p.t)) { p.quoi = v.quoi; p.t = v.t; } p.rue = v.rue || p.rue; continue; } V.push(v);
      } i = f + 1;
    } return V;
  }
  // Hors des routes connues, seule la forme du tracé parle
  function geometrie(R, d0, d1) { const V = []; for (let d = d0 + 30; d < d1 - 30; d += 8) { const a = Math.abs(tourne(dir(R.en(d - 25), R.en(d)), dir(R.en(d), R.en(d + 25)))), p = V[V.length - 1]; if (a < 50) continue; const t = tourne(dir(R.en(d - 25), R.en(d)), dir(R.en(d), R.en(d + 25))), v = { d, quoi: direQ(t), t: Math.round(t), rue: '' }; if (p && d - p.der < 40) { p.der = d; if (Math.abs(p.t) < a) Object.assign(p, v); } else V.push({ ...v, der: d }); } return V.map(({ der, ...v }) => v); }

  const charger = async (T, lire, suivi = () => {}) => { const r = []; let i = 0, n = 0, rate = 0; await Promise.all(Array.from({ length: 5 }, async () => { while (i < T.length) { const t = T[i++]; try { r.push(await lire(t)); } catch (e) { rate++; } suivi(++n / T.length); } })); return { r, rate }; };
  /* pts : [[lon, lat, ...]] ; rend les virages, le type de chaque segment et la part reconnue */
  async function preparer(pts, lire, { vtt = false, suivi } = {}) {
    const { xy, ll } = plan(pts[0]), R = ligne(pts.map(xy)), T = new Map(), C = 60, pres = new Set(), kc = (x, y) => Math.floor(x / C) * 1e6 + Math.floor(y / C);
    for (let d = 0; d <= R.L + 299; d += 300) for (const t of P.tuiles(ll(R.en(d)), 250)) T.set(t.cle, t);
    for (let d = 0; d <= R.L + 19; d += 20) { const q = R.en(d); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) pres.add(kc(q[0] + i * C, q[1] + j * C)); }
    const { r, rate } = await charger([...T.values()], async t => (await lire(t)).filter(f => { let p = null; for (const c of f[8]) { const q = xy(c), n = p ? Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 40) : 1; for (let k = 1; k <= n; k++) if (pres.has(p ? kc(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) : kc(q[0], q[1]))) return true; p = q; } return false; }), suivi);
    if (rate > T.size * .3) throw new Error('reseau');
    const g = reseau(r.flat(), xy), { et, etat, pas } = recaler(g, R, vtt), V = manoeuvres(g, et, vtt), types = [ROUTE]; let connu = 0;
    for (let i = 1; i < pts.length; i++) { const s = etat((R.cum[i] + R.cum[i - 1]) / 2), l = R.cum[i] - R.cum[i - 1]; types.push(s.e < 0 ? LIBRE : g.E[s.e].ty); if (s.e >= 0) connu += l; }
    for (let d = 0, a = -1; d <= R.L + pas; d += pas) { const h = d <= R.L && etat(d).e < 0; if (h && a < 0) a = d; if (!h && a >= 0) { if (d - a > 80) V.push(...geometrie(R, a, d)); a = -1; } }
    return { virages: V.filter(v => v.d > 12 && v.d < R.L - 12).sort((a, b) => a.d - b.d), types, connu: connu / R.L, incomplet: rate > 0 };
  }

  // ---------- Rejoindre le parcours : au plus court, un demi-tour comptant comme 500 m de plus ----------
  const LOIN = 5400, MAXI = 40000;
  // Loin du parcours : d'abord un itinéraire approché par les routes qui relient les villages, puis toutes les rues, mais seulement le long de cet itinéraire
  async function couloir(p, vers, gros) {
    const B = root.Boucles, l = P.dist(p, vers); if (l > MAXI) throw new Error('trop'); const c = [(p[0] + vers[0]) / 2, (p[1] + vers[1]) / 2], { r, rate } = await charger(B.tuiles(c, l / 2 + 4000), gros); if (!r.length) throw new Error('reseau');
    const { xy } = plan(p), id = new Map(), pos = [], adj = [], vus = new Set(), noeud = q => { const k = q[0] + ',' + q[1]; let i = id.get(k); if (i === undefined) { id.set(k, i = pos.length); pos.push(xy(q)); adj.push([]); } return i; };
    for (const [cle, imp, sens, , , pts] of r.flat()) { if (vus.has(cle)) continue; vus.add(cle); const Q = pts.map(xy), a = noeud(pts[0]), b = noeud(pts[pts.length - 1]); let m = 0; for (let i = 1; i < Q.length; i++) m += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); const k = m * [0, 3, 1.7, 1.15, 1][Math.min(4, imp)]; if (sens >= 0) adj[a].push([b, k, Q]); if (sens <= 0) adj[b].push([a, k, Q]); }
    // Du point au réseau et du réseau au but : à vol d'oiseau, compté triple pour prendre la route la plus proche
    const pres = q => pos.map((c, i) => [Math.hypot(c[0] - q[0], c[1] - q[1]), i]).sort((a, b) => a[0] - b[0]).slice(0, 12).filter(x => x[0] < 4000), z = xy(vers), D = new Map(), av = new Map(), fait = new Set(), T = [], fin = new Map(pres(z).map(([m, i]) => [i, m * 3]));
    const poser = (c, n, o) => { if (c >= (D.get(n) ?? Infinity)) return; D.set(n, c); av.set(n, o); let i = T.length; T.push([c, n]); while (i) { const j = (i - 1) >> 1; if (T[j][0] <= T[i][0]) break; [T[i], T[j]] = [T[j], T[i]]; i = j; } };
    const tirer = () => { const h = T[0], d = T.pop(); if (T.length) { T[0] = d; let i = 0; for (;;) { let j = 2 * i + 1; if (j >= T.length) break; if (j + 1 < T.length && T[j + 1][0] < T[j][0]) j++; if (T[i][0] <= T[j][0]) break; [T[i], T[j]] = [T[j], T[i]]; i = j; } } return h; };
    for (const [m, i] of pres([0, 0])) poser(m * 3, i, null); let mieux = null; while (T.length) { const [c, n] = tirer(); if (fait.has(n)) continue; fait.add(n); if (mieux && c >= mieux.c) break; if (fin.has(n) && (!mieux || c + fin.get(n) < mieux.c)) mieux = { c: c + fin.get(n), n }; for (const [b, k, Q] of adj[n]) poser(c + k, b, [n, Q]); }
    if (!mieux) throw new Error(rate ? 'reseau' : 'aucun'); const { ll } = plan(p), L = [[0, 0], z]; for (let n = mieux.n; av.get(n); n = av.get(n)[0]) L.push(...av.get(n)[1]);
    // Un point au moins tous les 300 m, départ et arrivée reliés au réseau
    const M2 = 900, G = new Set(), serre = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 300)); for (let i = 0; i <= n; i++) G.add([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); }; const debut = (() => { let n = mieux.n; while (av.get(n)) n = av.get(n)[0]; return pos[n]; })(); serre([0, 0], debut); serre(z, pos[mieux.n]); for (let n = mieux.n; av.get(n); n = av.get(n)[0]) { const Q = av.get(n)[1]; for (let i = 1; i < Q.length; i++) serre(Q[i - 1], Q[i]); }
    const tu = new Map(), cases = new Set(); for (const q of G) { for (const t of P.tuiles(ll(q), M2)) tu.set(t.cle, t); const a = Math.floor(q[0] / M2), b = Math.floor(q[1] / M2); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) cases.add((a + i) * 1e5 + b + j); }
    return { tuiles: [...tu.values()], dans: q => { const c = xy(q); return cases.has(Math.floor(c[0] / M2) * 1e5 + Math.floor(c[1] / M2)); } };
  }
  // pied : sens uniques ignorés, chemins et sentiers comme les rues, demi-tour presque gratuit, reprise jamais loin devant
  async function rejoindre({ p, marche = null, d = 0, ecart = 100, parti = true, pts, vtt = false, pied = false }, lire, gros) {
    if (pied && ecart > 5000) throw new Error('trop'); const DEMI = pied ? 40 : 500; if (pied) vtt = true;
    const { xy, ll } = plan(pts[0]), R = ligne(pts.map(xy)), q = xy(p), rayon = Math.min(9000, pied ? Math.max(800, ecart * 1.5 + 600) : Math.max(1500, ecart * 1.5 + 900)), cl = ecart > LOIN && gros ? await couloir(p, ll(R.en(parti ? d : 0)), gros) : null, { r, rate } = await charger(cl ? cl.tuiles : P.tuiles(p, rayon), lire); if (!r.length || cl && rate) throw new Error('reseau');
    const g = reseau(r.flat().filter(f => f[6] < 2 && f[8].some(cl ? cl.dans : c => { const x = xy(c); return Math.abs(x[0] - q[0]) < rayon + 1500 && Math.abs(x[1] - q[1]) < rayon + 1500; })), xy);
    const cout = E => pied ? E.l * (E.rap ? 1.8 : 1) : E.l * (vtt ? [1, 1, 1.25][E.ty] * (E.non ? 5 : 1) : [25, 7, 1][E.ty]) * (E.rap ? 1.6 : 1), permis = (e, n) => pied || vtt && g.E[e].ty < ROUTE || sortDe(g, e, n);
    // Tronçon sous les roues : le plus proche, dans l'axe de la marche
    let dep = null; g.E.forEach((E, e) => { const [m, s] = E.li.proche(q); if (m > 150) return; const h = dir(E.li.en(s - 6), E.li.en(s + 6)), k = m + (marche == null ? 0 : 25 * (1 - Math.abs(Math.cos(tourne(h, marche) * RAD)))) + (E.ty < ROUTE && !vtt ? 20 : 0); if (!dep || k < dep.k) dep = { k, e, s, h }; }); if (!dep) throw new Error('loin');
    const D = new Map(), O = new Map(), F = [], E0 = g.E[dep.e], av = marche == null ? 0 : Math.abs(tourne(dep.h, marche)) < 90 ? 1 : -1, poser = (n, c, o) => { if (c < (D.get(n) ?? Infinity)) { D.set(n, c); O.set(n, o); F.push([c, n]); } };
    for (const di of [1, -1]) { const n = di > 0 ? E0.b : E0.a, l = di > 0 ? E0.l - dep.s : dep.s, contre = !pied && E0.ty === ROUTE && E0.sens && E0.sens !== di; if (contre && av && av !== di) continue; poser(n, l * cout(E0) / E0.l + (av && av !== di ? DEMI : 0) + (contre ? 1000 : 0), { e: dep.e, dir: di, de: -1 }); }
    // Où reprendre : pas trop loin devant, pour ne pas sauter une partie du parcours, ni sur une autre branche de la boucle
    const but = new Map(), viser = (a, b) => g.pos.forEach((c, n) => { const [m, x] = R.proche(c, a, b); if (m < 15 && x >= a - 1 && x <= b + 1) but.set(n, x); }); viser(...(parti ? [d - 400, d + Math.max(pied ? 800 : 3000, ecart * 3)] : [0, 1500])); if (!but.size) viser(d, R.L); if (!but.size) viser(0, R.L);
    let fin = null; const fait = new Set(); while (F.length) {
      let i = 0; for (let k = 1; k < F.length; k++) if (F[k][0] < F[i][0]) i = k; const [c, n] = F[i]; F[i] = F[F.length - 1]; F.pop(); if (fait.has(n)) continue; fait.add(n); if (fin && c >= fin.c) break; const o = O.get(n);
      if (but.has(n)) { const x = but.get(n), E = g.E[o.e], arr = dir(E.li.en(o.dir > 0 ? E.l - 15 : 15), g.pos[n]), suite = dir(R.en(x), R.en(x + 20)), k = c + (parti ? Math.max(0, d - x) + (pied ? .2 * Math.max(0, x - d) : 0) : 0) + (Math.abs(tourne(arr, suite)) > 150 ? DEMI : 0); if (!fin || k < fin.c) fin = { c: k, n, x, t: tourne(arr, suite) }; }
      for (const e of g.adj[n]) { if (e === o.e || e === dep.e || !permis(e, n)) continue; const E = g.E[e]; poser(E.a === n ? E.b : E.a, c + cout(E), { e, dir: E.a === n ? 1 : -1, de: n }); }
    }
    if (!fin) throw new Error('aucun'); const et = []; for (let n = fin.n; n !== -1;) { const o = O.get(n); et.unshift({ e: o.e, dir: o.dir }); n = o.de; }
    // Géométrie, depuis la position réelle
    const out = [[p[0], p[1], 0, ROUTE, 1]], ajouter = (c, z, ty) => { const [a, b] = ll(c), u = out[out.length - 1]; if (Math.abs(u[0] - a) + Math.abs(u[1] - b) > 1e-6) out.push([a, b, z, ty, 1]); }; let l = 0;
    et.forEach((s, k) => { const E = g.E[s.e], Q = E.li.Q, I = Q.map((_, i) => i); if (s.dir < 0) I.reverse(); if (!k) { ajouter(E.li.en(dep.s), E.z[0], E.ty); for (const i of I) if (s.dir > 0 ? E.li.cum[i] > dep.s : E.li.cum[i] < dep.s) ajouter(Q[i], E.z[i], E.ty); } else I.forEach(i => ajouter(Q[i], E.z[i], E.ty)); });
    out[0][2] = out[1]?.[2] || 0; if (out.length < 2) out.push([...ll(R.en(fin.x)), out[0][2], ROUTE, 1]);
    const o2 = plan(out[0]), L = ligne(out.map(o2.xy)), l0 = et[0].dir > 0 ? E0.l - dep.s : dep.s; l = L.L - et.slice(1).reduce((s, x) => s + g.E[x.e].l, 0); et.forEach((s, k) => { s.d = k ? l : 0; if (k) l += g.E[s.e].l; });
    const V = manoeuvres(g, et, vtt).filter(v => v.d > 5 && v.d < L.L - 5), a = Math.abs(fin.t); V.push({ d: L.L, quoi: a > 165 ? 'demi-tour' : a > 28 ? direQ(fin.t) : 'tout droit', t: Math.round(fin.t), rue: '', rejoint: true });
    const demi = av !== 0 && et[0].dir !== av; return { pts: out, virages: V, d: fin.x, demi, l: L.L };
  }

  // ---------- Lecture d'un GPX : la plus longue trace, allégée, avec des points assez serrés ----------
  function nettoyer(brut) {
    const p0 = brut.filter(p => isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[1]) < 85); if (p0.length < 2) throw new Error('vide'); const { xy } = plan(p0[0]), Q = [], G = []; for (const p of p0) { const q = xy(p), u = Q[Q.length - 1]; if (u && Math.hypot(q[0] - u[0], q[1] - u[1]) < 2.5) continue; Q.push(q); G.push(p); } if (Q.length < 2) throw new Error('vide');
    const garde = new Uint8Array(Q.length); garde[0] = garde[Q.length - 1] = 1; const pile = [[0, Q.length - 1]];
    while (pile.length) { const [a, b] = pile.pop(), A = Q[a], vx = Q[b][0] - A[0], vy = Q[b][1] - A[1], n = vx * vx + vy * vy; let m = 1.5, k = -1; for (let i = a + 1; i < b; i++) { const u = n ? Math.max(0, Math.min(1, ((Q[i][0] - A[0]) * vx + (Q[i][1] - A[1]) * vy) / n)) : 0, e = Math.hypot(A[0] + vx * u - Q[i][0], A[1] + vy * u - Q[i][1]); if (e > m) { m = e; k = i; } } if (k > 0) { garde[k] = 1; pile.push([a, k], [k, b]); } }
    const R = ligne(Q), Zs = G.map(p => p[2]), sans = Zs.filter(z => !isFinite(z)).length > G.length * .1; let der = Zs.find(isFinite) || 0; for (let i = 0; i < Zs.length; i++) isFinite(Zs[i]) ? der = Zs[i] : Zs[i] = der;
    // Altitude lissée sur 60 m : le bruit d'un GPS gonfle sinon le dénivelé
    const zen = d => { const i = R.rang(d), u = (d - R.cum[i - 1]) / ((R.cum[i] - R.cum[i - 1]) || 1); return Zs[i - 1] + (Zs[i] - Zs[i - 1]) * u; }, lisse = d => { let s = 0; for (let k = -3; k <= 3; k++) s += zen(Math.max(0, Math.min(R.L, d + k * 10))); return s / 7; };
    const out = [], { ll } = plan(p0[0]), mettre = d => { const [a, b] = ll(R.en(d)); out.push([+a.toFixed(6), +b.toFixed(6), +lisse(d).toFixed(1)]); }; let a = 0; mettre(0); for (let i = 1; i < Q.length; i++) if (garde[i]) { const n = Math.max(1, Math.ceil((R.cum[i] - a) / 40)); for (let k = 1; k <= n; k++) mettre(a + (R.cum[i] - a) * k / n); a = R.cum[i]; }
    return { pts: out, sans, L: R.L };
  }
  // Tout ce que la fiche d'un parcours attend
  async function importer(brut, lire, { vtt, suivi, altitudes }) {
    const { pts, sans, L } = nettoyer(brut); if (L < 300) throw new Error('court'); if (L > 400000) throw new Error('long');
    if (sans) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + P.dist(pts[i - 1], pts[i])); const I = []; let d = -1e9; pts.forEach((_, i) => { if (cum[i] - d > 70 || i === pts.length - 1) { I.push(i); d = cum[i]; } }); const z = []; for (let i = 0; i < I.length; i += 100) z.push(...await altitudes(I.slice(i, i + 100).map(k => pts[k]))); for (let j = 1; j < I.length; j++) for (let k = I[j - 1]; k <= I[j]; k++) { const u = (cum[k] - cum[I[j - 1]]) / ((cum[I[j]] - cum[I[j - 1]]) || 1); pts[k][2] = +(z[j - 1] + (z[j] - z[j - 1]) * u).toFixed(1); } }
    const g = await preparer(pts, lire, { vtt, suivi }), par = [0, 0, 0, 0]; let km = 0, ref = pts[0][2], up = 0, dn = 0;
    pts.forEach((p, i) => { p[3] = g.types[i]; p[4] = 2; if (i) { const l = P.dist(pts[i - 1], p); km += l; par[p[3]] += l; } const v = p[2]; if (v - ref >= 4) { up += v - ref; ref = v; } else if (ref - v >= 4) { dn += ref - v; ref = v; } });
    return { pts, km: km / 1000, plus: up, moins: dn, route: par[2] / km, chemin: par[1] / km, sentier: par[0] / km, libre: par[3] / km, confiance: {}, manque: [], cotes: [], inedit: null, carres: 0, blocs: [{ nom: 'boucle', debut: 0, fin: pts.length - 1, long: km, plus: up, moins: dn }], ouvert: P.dist(pts[0], pts[pts.length - 1]) > 150, guide: { vtt: !!vtt, virages: g.virages, incomplet: g.incomplet } };
  }
  // Rues et chemins à moins de 900 m d'un point, pour la vue éco : [type, large, points]. Les derniers secteurs lus restent en mémoire.
  const vus = new Map();
  async function rues(p, lire, genre) {
    const dy = 900 / M, dx = dy / Math.cos(p[1] * RAD), l = [], pris = new Set(); let lus = 0;
    for (const t of P.tuiles(p, 900)) { const k = genre + t.cle; let v = vus.get(k); if (!v) try { v = await lire(t); } catch { continue; } vus.delete(k); vus.set(k, v); if (vus.size > 6) vus.delete(vus.keys().next().value); lus++;
      for (const f of v) { const c = f[f.length - 1]; if (pris.has(f[0]) || !c.some(q => Math.abs(q[0] - p[0]) < dx && Math.abs(q[1] - p[1]) < dy)) continue; pris.add(f[0]); l.push([f[1], (f.length > 5 ? f[5] <= 4 : f[2]) ? 1 : 0, c.map(q => [q[0], q[1]])]); } }
    if (!lus) throw new Error('reseau'); return { p, l };
  }
  // Garde d'avance les secteurs traversés, pour les avoir ensuite sans réseau
  async function avance(pts, lire) { const T = new Map(); let a = null; for (const p of pts) if (!a || P.dist(a, p) > 300) { a = p; for (const t of P.tuiles(p, 500)) T.set(t.cle, t); } return (await charger([...T.values()], async t => { await lire(t); return 1; })).rate; }
  root.Guide = { lireIGN, alleger, preparer, rejoindre, importer, nettoyer, rues, avance };
})(typeof self !== 'undefined' ? self : globalThis);
