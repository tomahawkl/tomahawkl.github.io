// Vitesses par tranche de pente, tirées de sorties dont on ne connaît que la durée totale et le tracé. Sert à l'appli et à la lecture du soir.
(function (root) {
  const BORNES = [-20, -12, -6, -2, 2, 6, 12, 20], PAS = 50, DEMI = 100, M = 111195; // pente mesurée sur 200 m, tous les 50 m, comme dans l'historique
  const NOMS = ['< -20', '-16', '-9', '-4', '0', '4', '9', '16', '> 20'], rang = g => { let i = 0; while (i < 8 && g >= BORNES[i]) i++; return i; };
  const med = l => { const v = [...l].sort((a, b) => a - b); return v[v.length >> 1]; };
  const long = pts => { const kx = M * Math.cos(pts[0][1] * Math.PI / 180), d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * kx, (pts[i][1] - pts[i - 1][1]) * M)); return d; };
  // Tranche de pente de chaque pas de 50 m ; alt(i, u) : altitude à la fraction u du segment i
  function pas(d, alt) {
    const L = d[d.length - 1], n = Math.max(1, Math.round(L / PAS)), p = L / n, z = []; let i = 1; for (let k = 0; k <= n * 2; k++) { const x = Math.min(L, k * p / 2); while (i < d.length - 1 && d[i] < x) i++; z.push(alt(i, (x - d[i - 1]) / ((d[i] - d[i - 1]) || 1))); }
    const w = Math.max(1, Math.round(DEMI / p * 2)), r = [], e = []; for (let k = 0; k < n; k++) { const a = Math.max(0, 2 * k + 1 - w), b = Math.min(2 * n, 2 * k + 1 + w); r.push(rang((z[b] - z[a]) / ((b - a) * p / 2) * 100)); let s = 0; for (let j = a; j <= b; j++) s += z[j]; e.push(s / (b - a + 1)); }
    let plus = 0; for (let k = 1; k < n; k++) plus += Math.max(0, e[k] - e[k - 1]); return { p, r, plus };
  }
  // Usuel : combien de fois plus lent qu'à plat, tranche par tranche
  const USUEL = { trail: [1.25, 1.02, .92, .94, 1, 1.22, 1.6, 2.2, 3.1], course: [1.2, 1, .92, .94, 1, 1.22, 1.6, 2.2, 3], rando: [1.7, 1.25, 1, .97, 1, 1.15, 1.4, 1.75, 2.5], route: [.75, .65, .62, .76, 1, 1.7, 2.8, 4.4, 6], vtt: [1.1, .85, .75, .82, 1, 1.6, 2.5, 3.8, 5] };
  function resoudre(A, y) { const n = y.length; for (let i = 0; i < n; i++) { let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; [y[i], y[m]] = [y[m], y[i]]; for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; y[j] -= f * y[i]; } } const r = []; for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * r[k]; r[i] = s / A[i][i]; } return r; }
  // Moindres carrés sur l'erreur relative, rapprochés des valeurs usuelles quand les données manquent ; les sorties atypiques comptent peu.
  // fat : plus la sortie est longue, plus le rythme baisse ; q mesuré, proche de 0,05 faute de sorties longues
  function regler(l, X, mult, lam, mu) {
    const n = mult.length, som = (x, p) => x.reduce((s, v, i) => s + v * p[i], 0), a0 = med(l.map((e, i) => e.t / som(X[i], mult))), p0 = mult.map(m => m * a0), tm = med(l.map(e => e.t)), total = Math.min(l.length, 100); let r = mult.map(() => 1), q = .05;
    for (let tour = 0; tour < 15; tour++) {
      const p = p0.map((v, i) => v * r[i]), base = X.map(x => som(x, p)), re = l.map((e, i) => e.t / (base[i] * (base[i] / tm) ** q) - 1), c = Math.max(.02, med(re.map(Math.abs)) * 1.5), w = re.map(v => Math.min(1, c / Math.max(1e-9, Math.abs(v))) / l.length * total);
      const A = mult.map((_, i) => mult.map((_, j) => i === j ? lam : 0)), y = mult.map(() => lam); for (let i = 0; i + 1 < n; i++) { A[i][i] += mu; A[i + 1][i + 1] += mu; A[i][i + 1] -= mu; A[i + 1][i] -= mu; }
      l.forEach((e, k) => { const b0 = som(X[k], p0), v = X[k].map((x, i) => x * p0[i] / b0), t = e.t / (base[k] / tm) ** q / b0; for (let i = 0; i < n; i++) { y[i] += w[k] * v[i] * t; for (let j = 0; j < n; j++) A[i][j] += w[k] * v[i] * v[j]; } });
      r = resoudre(A, y).map(v => Math.min(2.5, Math.max(.4, v)));
      const b = X.map(x => som(x, p0.map((v, i) => v * r[i]))), u = l.map((e, k) => Math.log(e.t / b[k])), v = b.map(z => Math.log(z / tm)), W = w.reduce((s, z) => s + z, 0), um = som(u, w) / W, vm = som(v, w) / W; let nu = .05, de = 1; for (let k = 0; k < l.length; k++) { nu += w[k] * (v[k] - vm) * (u[k] - um); de += w[k] * (v[k] - vm) ** 2; } q = Math.min(.12, Math.max(0, nu / de));
    }
    return { p: p0.map((v, i) => v * r[i]), tm, q };
  }
  const duree = (m, x) => { const b = x.reduce((s, v, i) => s + v * m.p[i], 0); return b * (b / m.tm) ** m.q; };
  // Erreur habituelle sur des sorties non utilisées pour le réglage
  function epreuve(l, X, ...a) { const e = []; for (let k = 0; k < 5; k++) { const g = i => i % 5 !== k, m = regler(l.filter((_, i) => g(i)), X.filter((_, i) => g(i)), ...a); l.forEach((s, i) => { if (!g(i)) e.push(Math.abs(duree(m, X[i]) / s.t - 1)); }); } return med(e); }
  // l : [{ km, h (centaines de mètres de montée), t (minutes), f (km par tranche, facultatif) }]
  function mesurer(genre, l) {
    const k = { rando: .75, route: 2, vtt: 1.6 }[genre] || 1, X = l.map(e => [e.km, e.h]), m = regler(l, X, [1, k], .03, 0), r = { a: m.p[0], b: m.p[1], tm: m.tm, q: m.q, n: l.length, ec: l.length >= 10 ? epreuve(l, X, [1, k], .03, 0) : med(l.map((e, i) => Math.abs(duree(m, X[i]) / e.t - 1))) };
    const s = l.filter(e => e.f); if (s.length < 12) return r; const F = s.map(e => e.f), par = [USUEL[genre], .3, .4], ec = epreuve(s, F, ...par), ref = epreuve(s, s.map(e => [e.km, e.h]), [1, k], .03, 0); if (ec > ref * 1.05) return r;
    const f = regler(s, F, ...par); return { ...r, n: s.length, ec, f: f.p, tmf: f.tm, qf: f.q, kb: BORNES.concat(0).map((_, i) => F.reduce((t, x) => t + x[i], 0)) };
  }
  root.Pentes = { BORNES, NOMS, rang, pas, long, mesurer };
})(typeof self !== 'undefined' ? self : globalThis);
