// Historique Statshunters : fichier chiffré déposé chaque soir, déchiffré ici avec la clé gardée sur l'appareil.
(function (root) {
  const URL_H = 'https://raw.githubusercontent.com/tomahawkl/tomahawkl.github.io/historique/historique.bin', COIN = 2 ** 14;
  const octets = t => { try { const b = atob(t.trim().replace(/-/g, '+').replace(/_/g, '/')); return b.length === 32 ? Uint8Array.from(b, c => c.charCodeAt(0)) : null; } catch { return null; } };
  const creer = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  // Tracé compressé (polyline, 5 décimales) vers [lon, lat]
  function decoder(s) {
    const r = []; let i = 0, a = 0, o = 0;
    const lire = () => { let v = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << d; d += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < s.length) { a += lire(); o += lire(); r.push([o / 1e5, a / 1e5]); }
    return r;
  }
  const carre = p => { const f = p[1] * Math.PI / 180; return Math.floor((p[0] + 180) / 360 * COIN) + ',' + Math.floor((1 - Math.log(Math.tan(f) + 1 / Math.cos(f)) / Math.PI) / 2 * COIN); };
  const coin = (x, y) => [x / COIN * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / COIN))) * 180 / Math.PI];
  // Rythmes mesurés : pour chaque activité, minutes par kilomètre à plat (a) et pour 100 m de montée (b), par moindres carrés
  // sur l'erreur relative, sorties atypiques peu comptées. Peu de sorties vallonnées : b reste près de sa valeur usuelle.
  function genre([t, km, d]) {
    if (/virtual|e-?bike|emountain|e-?mtb|treadmill|indoor/i.test(t)) return null; if (/mountain|mtb|gravel/i.test(t)) return 'vtt'; if (/ride|cycl|bike/i.test(t)) return 'route';
    if (/trail/i.test(t)) return 'trail'; if (/run/i.test(t)) return d / km >= 15 ? 'trail' : 'course'; return /hik/i.test(t) || (/walk|snowshoe/i.test(t) && d / km >= 10) ? 'rando' : null;
  }
  const VRAI = { trail: [3, 20], course: [5, 22], rando: [1.5, 8], route: [10, 50], vtt: [5, 38] };
  function allures(efforts) {
    const G = {}, r = {}; for (const e of efforts || []) { const [, km, d, s] = e, g = km > 0 && s > 0 && d >= 0 && genre(e); if (!g || km < (g === 'route' || g === 'vtt' ? 8 : 3)) continue; const v = km / s * 3600; if (v >= VRAI[g][0] && v <= VRAI[g][1]) (G[g] ||= []).push({ km, h: d / 100, t: s / 60, q: e[4] || '' }); }
    for (const g in G) {
      let l = G[g].sort((a, b) => a.q < b.q ? 1 : -1); const dix = l.filter(e => mois(l[0].q) - mois(e.q) <= 18); l = dix.length >= 8 ? dix : l.slice(0, 30); if (l.length < 5) continue;
      const k = { rando: .75, route: 2, vtt: 1.6 }[g] || 1, med = v => v.sort((a, b) => a - b)[v.length >> 1], a0 = med(l.map(e => e.t / (e.km + e.h * k))), b0 = a0 * k; let a = a0, b = b0, ec = 1; // k : kilomètres à plat qui valent 100 m de montée
      for (let i = 0; i < 12; i++) {
        let aa = .05 / a0 ** 2, bb = 1.5 / b0 ** 2 * .02, ab = 0, ay = .05 / a0, by = 1.5 / b0 * .02; const re = e => e.t / (a * e.km + b * e.h) - 1; ec = med(l.map(e => Math.abs(re(e)))); const c = Math.max(.02, ec * 1.5);
        for (const e of l) { const p = a0 * e.km + b0 * e.h, w = Math.min(1, c / Math.max(1e-9, Math.abs(re(e)))) / l.length * Math.min(l.length, 30), x = e.km / p, y = e.h / p, t = e.t / p; aa += w * x * x; bb += w * y * y; ab += w * x * y; ay += w * x * t; by += w * y * t; }
        const D = aa * bb - ab * ab; b = Math.min(b0 * 2.5, Math.max(b0 * .4, (aa * by - ab * ay) / D)); a = (ay - ab * b) / aa;
      }
      r[g] = { a, b, n: l.length, ec };
    }
    return r;
  }
  const mois = q => +q.slice(0, 4) * 12 + +q.slice(5, 7);
  // Rend l'historique ; sans réseau, la dernière copie (toujours chiffrée) sert
  async function charger(cle) {
    const k = octets(cle); if (!k) throw new Error('cle');
    let f = null; try { const r = await fetch(URL_H, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }); if (r.status === 404) throw new Error('vide'); if (r.ok) f = await r.arrayBuffer(); } catch (e) { if (e.message === 'vide') throw e; }
    if (f) await root.Cache.poser('historique', f); else f = await root.Cache.lire('historique');
    if (!f) throw new Error('reseau');
    let clair; try { clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: f.slice(0, 12) }, await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']), f.slice(12)); } catch { throw new Error('cle'); }
    const h = await new Response(new Blob([clair]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    const lignes = h.lignes.map(decoder).filter(l => l.length > 1), carres = new Set(h.carres);
    if (!carres.size) for (const l of lignes) for (const p of l) carres.add(carre(p));
    const cadres = lignes.map(l => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of l) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; });
    return { maj: new Date(h.maj), n: h.n, lignes, carres, allures: allures(h.efforts), autour: b => lignes.filter((_, i) => { const c = cadres[i]; return c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]; }) };
  }
  root.Historique = { charger, allures, creer, valide: t => !!octets(t), decoder, carre, coin, COIN };
})(typeof self !== 'undefined' ? self : globalThis);
