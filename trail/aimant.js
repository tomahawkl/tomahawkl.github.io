// Position affichée : posée sur la voie la plus probable. Calcul seul ; la trace enregistrée et les alertes d'écart gardent la position brute du GPS.
(function (root) {
  const RAD = Math.PI / 180, biais = (a, b) => { const e = Math.abs(((a - b) % 180 + 270) % 180 - 90); return e; }; // écart entre deux directions, sens ignoré : 0 à 90
  // Point le plus proche d'une ligne, corrigé par la direction de la marche
  function proche(q, l, marche, max) {
    let r = null; for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i]; if (Math.min(a[0], b[0]) - max > q[0] || Math.max(a[0], b[0]) + max < q[0] || Math.min(a[1], b[1]) - max > q[1] || Math.max(a[1], b[1]) + max < q[1]) continue;
      const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy; if (!l2) continue; const u = Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / l2)), x = a[0] + vx * u, y = a[1] + vy * u, e = Math.hypot(x - q[0], y - q[1]); if (e > max) continue;
      const dir = (Math.atan2(vx, vy) / RAD + 360) % 360, c = e + (marche == null ? 0 : .25 * biais(dir, marche)); if (!r || c < r.c) r = { c, e, x, y, dir };
    } return r;
  }
  function creer() {
    let cle = null, essai = null, fois = 0, poids = 0;
    // q : position en mètres. parcours : { x, y, e, dir } ou null hors du parcours. rues : lignes en mètres
    return ({ q, precision = 10, marche = null, parcours = null, rues = [] }) => {
      const max = Math.max(18, Math.min(35, precision * 1.6 + 8)), choix = [];
      if (precision <= 60) {
        const tient = c => c === cle ? 1.5 : 1; // une fois posé, on tient mieux : le bruit du GPS ne fait pas décrocher
        if (parcours && parcours.e <= max * tient('parcours')) choix.push({ ...parcours, cle: 'parcours', c: parcours.e + (marche == null ? 0 : .25 * biais(parcours.dir, marche)) - 8 });
        for (const l of rues) { const r = proche(q, l, marche, Math.min(max, 26) * tient(l)); if (r) choix.push({ ...r, cle: l }); }
      }
      for (const c of choix) if (c.cle === cle) c.c -= 6; choix.sort((a, b) => a.c - b.c); let m = choix[0];
      // Une voie doit gagner deux fois de suite pour prendre la place de la précédente
      if (m && cle && m.cle !== cle) { fois = m.cle === essai ? fois + 1 : 1; essai = m.cle; const garde = choix.find(c => c.cle === cle); if (fois < 2 && garde) m = garde; else { cle = m.cle; fois = 0; essai = null; } } else { fois = 0; essai = null; cle = m ? m.cle : null; }
      if (!m) { poids = 0; return null; } poids = Math.min(1, poids + .5);
      let cap = m.dir; if (marche != null && Math.abs(((cap - marche) % 360 + 540) % 360 - 180) > 90) cap = (cap + 180) % 360;
      return { q: [q[0] + (m.x - q[0]) * poids, q[1] + (m.y - q[1]) * poids], cap: marche == null ? null : Math.abs(((cap - marche) % 360 + 540) % 360 - 180) < 50 ? cap : marche, parcours: m.cle === 'parcours', e: m.e };
    };
  }
  root.Aimant = { creer };
})(typeof self !== 'undefined' ? self : globalThis);
