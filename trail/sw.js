// Fait marcher l'appli sans réseau : ses fichiers sont gardés, et les tuiles enregistrées servent avant le réseau.
const VERSION = '74', APPLI = 'appli-' + VERSION, v = '?v=' + VERSION;
const FICHIERS = ['./', 'style.css' + v, 'parcours.js' + v, 'monde.js' + v, 'boucles.js' + v, 'isochrone.js' + v, 'cache.js' + v, 'pentes.js' + v, 'historique.js' + v, 'hors.js' + v, 'suivi.js' + v, 'aimant.js' + v, 'sorties.js' + v, 'sauvegarde.js' + v, 'retouche.js' + v, 'guide.js' + v, 'scene.js' + v, 'meteo.js' + v, 'app.js' + v, 'icone.svg' + v, 'manifest.webmanifest', 'icone-180.png', 'icone-512.png', 'travailleur.js' + v, 'vendor/figtree.woff2', 'vendor/three.min.js', 'vendor/maplibre/maplibre-gl.css?v=1', 'vendor/maplibre/maplibre-gl.mjs', 'vendor/maplibre/maplibre-gl-worker.mjs?v=6.23.1', 'vendor/maplibre/maplibre-gl-shared.mjs'];
self.addEventListener('install', e => e.waitUntil((async () => { const c = await caches.open(APPLI); await c.addAll(FICHIERS.map(f => new Request(f, { cache: 'no-cache' }))); await self.skipWaiting(); })()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const n of await caches.keys()) if (n.startsWith('appli-') && n !== APPLI) await caches.delete(n); await self.clients.claim(); })()));

// Page : la version en ligne si le réseau répond en 3 secondes, sinon la copie gardée. Site en panne ou supprimé (404, 500…) : la copie gardée aussi
async function page(req) {
  const garde = await caches.match(new URL('./', self.registration.scope).href, { cacheName: APPLI });
  try { const r = await (garde ? Promise.race([fetch(req), new Promise((_, non) => setTimeout(() => non(new Error('lent')), 3000))]) : fetch(req)); return garde && r.status >= 400 ? garde : r; } catch (e) { if (garde) return garde; throw e; }
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return; const u = new URL(q.url);
  if (u.origin === location.origin) {
    if (!u.href.startsWith(self.registration.scope) || u.pathname.includes('/essai/')) return;
    e.respondWith(q.mode === 'navigate' ? page(q) : caches.match(q.url, { cacheName: APPLI }).then(r => r || fetch(q))); return;
  }
  if (u.pathname.includes('/vectorTiles/fonts/')) { // lettres de la carte : gardées dès la première lecture
    e.respondWith((async () => { const c = await caches.open('lettres'), g = await c.match(q.url); if (g) return g; const r = await fetch(q); if (r.ok) e.waitUntil(c.put(q.url, r.clone()).catch(() => {})); return r; })()); return;
  }
  if (q.cache === 'reload') return; // actualisation d'une carte gardée : on relit vraiment le réseau
  if (/^\/(tms|wmts)\b/.test(u.pathname) || u.pathname.startsWith('/elevation-tiles-prod/') || u.host === 'tiles.openfreemap.org') e.respondWith(caches.match(q.url, { ignoreVary: true }).then(r => r || fetch(q)));
});
