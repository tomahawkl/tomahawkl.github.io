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
    return { maj: new Date(h.maj), n: h.n, lignes, carres, autour: b => lignes.filter((_, i) => { const c = cadres[i]; return c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]; }) };
  }
  root.Historique = { charger, creer, valide: t => !!octets(t), decoder, carre, coin, COIN };
})(typeof self !== 'undefined' ? self : globalThis);
