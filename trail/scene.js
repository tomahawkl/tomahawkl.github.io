// Carte continue : tuiles vectorielles IGN et relief 3D (MapLibre), décor vivant près du centre (three.js), parcours superposés.
import * as L from './vendor/maplibre/maplibre-gl.mjs';
const T = self.THREE, M = 111195, RAD = Math.PI / 180, EX = 1.35, TOUR = 40075016.7, MAILLE = 1 / (TOUR * Math.cos(47.5 * RAD));
const WFS = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&SORTBY=cleabs&COUNT=5000&TYPENAMES=BDTOPO_V3:';
const WMTS = c => `https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&LAYER=${c}`;

// ---------- Styles. bois : conifères, feuillus, mixte, clairsemé ----------
const P = {
  nature: { fond: '#dbe0c2', bois: ['#5b7f65', '#82a276', '#6e8f6c', '#a9bf94'], lande: '#c3c795', eau: '#5fa0c0', bati: '#d9c4ae', sable: '#e6dcc0', roche: '#cfcabb', sentier: '#b0834f', chemin: '#c9a873', blanc: '#efe2c2', route: '#fffdf8', gros: '#ffe3a1', bord: '#b3ac9b', courbe: '#8a7a52', opC: 0, mur: '#e9dccb', txt: '#1d2b25', halo: '#ffffffd9', ciel: '#bfdcea', brume: '#e4eeee', ombre: '#3b4a3a', lum: '#fff8e0', arbres: ['#3a6a50', '#7a9f64'], hist: '#6b3fc4', jour: 1 },
  topo: { fond: '#f6f2e6', bois: ['#bcd3a6', '#cbdeb5', '#c3d8ad', '#d9e6c6'], lande: '#e5e6c2', eau: '#7fbce0', bati: '#eadfce', sable: '#f3ead0', roche: '#dedad0', sentier: '#9a5f2c', chemin: '#ad7743', blanc: '#f7ecd2', route: '#ffffff', gros: '#ffd98a', bord: '#857d70', courbe: '#b4793f', opC: .5, mur: '#d8c8b4', txt: '#1b2a3a', halo: '#ffffffe6', ciel: '#cfe3ee', brume: '#f2f5f3', ombre: '#6b5c45', lum: '#ffffff', arbres: ['#86ad79', '#a5c48d'], hist: '#6b3fc4', jour: 1 },
  nuit: { fond: '#3e4a4e', bois: ['#2a4242', '#34504b', '#2f4847', '#40584f'], lande: '#47534f', eau: '#2f7096', bati: '#4a565b', sable: '#565f5c', roche: '#525c60', sentier: '#8d9a90', chemin: '#8d9a94', blanc: '#9aa6a2', route: '#aab4b3', gros: '#d1b778', bord: '#1d2629', courbe: '#93a39d', opC: .16, mur: '#6b787e', txt: '#ffffff', halo: '#10181dd9', ciel: '#131c22', brume: '#1c272e', ombre: '#0a1013', lum: '#8fa3ab', arbres: ['#28504a', '#3b6555'], hist: '#c4a6ff', jour: 0 },
};
P.sombreTopo = { ...P.nuit, opC: .5 };
P.satellite = { ...P.nuit, photo: 1, ciel: '#bcd8e8', brume: '#dbe8ec', ombre: '#1c241c', lum: '#ffffff', arbres: null, jour: 1 };

// Fonds tout faits d'OpenStreetMap, posés sur la carte IGN : une image absente ou un réseau coupé laisse voir l'IGN, jamais du vide
const FONDS = { osm: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', cyclosm: 'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png' };
for (const k in FONDS) P[k] = { ...P.topo, fondu: k, arbres: null };

// Cartes officielles des pays voisins, posées sur la carte et découpées à la frontière : en France la carte reste celle de l'IGN. Ailleurs, ou en cas de panne, OpenStreetMap reste visible dessous
P.officiel = { ...P.topo, officiel: 1, arbres: null };
const OFF = {
  fr: { u: 'off://data.geopf.fr/private/wmts?apikey={cle}&layer=GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN25TOUR&style=normal&tilematrixset=PM&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}', b: [-5.3, 41.3, 9.7, 51.2], de: '© IGN SCAN 25', max: 16 },
  es: { u: 'off://www.ign.es/wmts/mapa-raster?service=WMTS&request=GetTile&version=1.0.0&layer=MTN&style=default&tilematrixset=GoogleMapsCompatible&format=image/jpeg&tilematrix={z}&tilerow={y}&tilecol={x}', b: [-9.4, 35.9, 3.4, 43.9], de: '© IGN Espagne (CC BY 4.0)' },
  ch: { u: 'off://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg', b: [5.95, 45.81, 10.5, 47.81], de: '© swisstopo' },
  de: { u: 'off://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/de_basemapde_web_raster_farbe/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png', b: [5.86, 47.27, 15.05, 55.06], de: '© basemap.de / BKG (CC BY 4.0)' },
};
// Hors de leur pays, ces services rendent une image vide et blanche : remplacée par une image transparente
const RIEN = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII='), c => c.charCodeAt(0));
// Clé IGN de l'utilisateur. Si le service la refuse, plus aucune demande : la carte Topo, dessous, prend le relais
let CLE = '', nonIgn = 0, refus = () => {}; const offs = () => Object.entries(OFF).filter(([k]) => k !== 'fr' || CLE);
const geo = (z, x, y) => { const n = 2 ** z, a = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) / RAD; return [x / n * 360 - 180, a(y + 1), (x + 1) / n * 360 - 180, a(y)]; };
L.addProtocol('off', async ({ url }, arret) => {
  const [u, t] = url.split('#'), [z, x, y] = t.split('_').map(Number), fr = u.includes('data.geopf.fr'), ou = Monde.situer({ b: geo(z, x, y) }), rien = () => ({ data: RIEN.slice().buffer }); if (ou === (fr ? 'hors' : 'fr') || (fr && !CLE)) return rien();
  const r = await fetch('https' + u.slice(3), { signal: AbortSignal.any ? AbortSignal.any([arret.signal, AbortSignal.timeout(12000)]) : arret.signal }); if (r.status === 404) return rien(); if (fr && (r.status === 401 || r.status === 403)) { if (CLE && ++nonIgn > 2) { CLE = ''; refus(); } return rien(); } if (fr && r.ok) nonIgn = 0; /* un refus isolé n'est qu'une image manquante */ if (!r.ok) throw new Error('carte officielle ' + r.status); const data = await r.arrayBuffer(); if (data.byteLength < 700) return rien(); if (ou !== 'mixte') return { data };
  const im = await createImageBitmap(new Blob([data])), T = im.width, o = new OffscreenCanvas(T, T), g = o.getContext('2d'), n = 2 ** z; g.drawImage(im, 0, 0); g.globalCompositeOperation = fr ? 'destination-in' : 'destination-out'; g.beginPath();
  for (const l of Monde.contour()) { l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](((p[0] + 180) / 360 * n - x) * T, ((1 - Math.asinh(Math.tan(p[1] * RAD)) / Math.PI) / 2 * n - y) * T)); g.closePath(); } g.fill('evenodd'); return { data: await createImageBitmap(o) };
});
// Contours simplifiés (Natural Earth, 2 km près) : là où la carte officielle a déjà ses noms, les nôtres se taisent
const PAYSOFF = [[1045,4686,-8,-19,9,-5,-2,-8,-14,1,-11,8,-10,-3,-6,-7,0,-8,11,-5,-5,-6,7,-8,-4,-3,-8,-1,-8,14,-4,1,-20,-2,-5,-6,-13,1,-10,8,-1,12,-5,-3,-5,3,-7,-1,-2,-5,4,-11,-6,-10,-22,-19,2,-5,-4,-3,8,-6,-6,-8,-10,1,1,5,-4,7,-10,3,6,9,-2,2,-21,3,-16,12,1,17,-5,4,-8,-2,-4,-6,-19,-10,4,-7,-2,-7,-8,-4,-4,-9,-9,-2,-7,-7,-29,7,-18,-7,-29,-2,-15,16,-7,0,2,6,-10,2,6,14,-8,8,4,6,-18,5,-31,-7,-9,-7,7,-8,-17,-10,-15,-1,0,8,13,4,5,11,-9,6,10,13,-3,3,31,18,1,18,23,8,2,6,35,25,-4,4,-13,-2,12,10,-2,4,21,0,-1,-5,7,-2,17,2,0,5,7,0,0,5,16,5,-3,-3,7,-2,14,6,22,-4,19,6,12,-4,17,4,4,-3,5,7,-22,1,7,9,10,4,6,-4,2,3,7,-3,1,-7,8,3,8,-6,39,-1,28,-12,10,-8,-16,-24,2,-10,-3,-5,38,-4,2,-9,23,-8,9,2,4,5,6,0,8,8,8,-6,-1,-8],[1382,4877,-4,-5,4,-2,-2,-9,-8,-9,-27,5,-4,-19,-55,-18,-12,-9,25,-26,-10,-13,13,-1,5,-5,-7,-19,-22,8,3,6,-5,6,-26,-4,-8,6,-18,-1,0,5,-6,-2,3,-6,-4,-4,-55,-2,-7,-8,-14,0,-4,-4,1,-3,-14,-5,-5,4,-21,-4,-12,10,3,2,-3,2,-10,-2,-18,5,-10,-3,-5,5,0,-18,-12,-10,-15,-3,5,10,-13,-1,-1,8,-12,10,-12,-1,-5,6,-17,-7,-43,15,-30,-1,-8,6,-8,-3,-1,7,-7,3,-2,-3,-6,4,-10,-4,-7,-9,22,-1,-4,-7,-5,3,-17,-4,-12,4,-19,-6,-22,4,-5,-4,-16,0,5,4,-7,-2,-8,13,11,26,-4,14,17,23,-1,7,7,11,0,10,16,14,12,5,11,15,-27,7,-30,1,-22,13,-14,-6,-19,3,-4,-3,-3,7,-10,3,-8,0,-1,-6,-9,1,-17,17,2,3,-7,6,-16,4,0,11,5,9,10,5,0,9,-20,3,-14,11,-6,11,2,11,5,2,-2,3,14,9,8,2,-3,16,-17,4,8,9,-9,1,-8,9,-7,0,-4,7,9,7,0,6,-6,2,0,4,-13,0,-1,5,29,13,-2,3,-7,-1,0,4,15,18,-2,12,-10,9,1,4,-16,9,2,5,-3,4,23,2,-7,5,4,1,21,-8,4,4,36,5,7,7,-13,8,35,17,2,14,-8,8,-26,1,-4,8,7,2,-4,2,4,5,28,0,4,19,13,18,0,25,6,7,12,-2,-29,4,-6,4,3,13,9,3,-5,5,14,8,80,4,2,-7,12,-9,-11,-5,2,-3,13,-6,5,0,6,6,-3,6,-6,0,4,8,28,-7,-6,-5,1,-13,0,11,7,8,-8,15,10,17,8,2,19,-6,35,4,7,-1,30,-27,25,-5,-25,7,-5,10,-9,4,-4,8,-48,11,-9,10,17,-1,2,7,-7,5,-9,-2,-5,5,3,8,12,6,-28,-5,-8,7,10,2,-7,1,2,4,24,1,11,5,1,4,-13,10,-5,-1,2,2,-4,7,-12,5,-5,10,2,6,24,0,29,-5,5,-5,21,1,13,6,0,-4,24,-7,13,2,7,-8,-9,-3,11,0,-1,-11,-19,-8,30,1,6,-3,-6,-14,8,9,10,3,41,-13,21,7,20,1,-7,-3,2,-8,-2,-10,-32,-13,15,-9,28,6,6,-7,9,1,13,-5,6,13,5,0,12,12,40,3,3,-9,-2,5,4,3,-3,0,23,12,19,19,6,-4,33,-2,-48,-4,-8,-8,5,-6,5,1,-4,2,12,9,16,4,-2,-4,2,3,15,-4,16,8,9,-7,1,-9,18,-5,6,-5,-3,-1,8,0,-2,-2,10,-6,0,4,23,4,10,-7,-6,-6,16,-10,-9,-9,22,-9,22,-1,-5,-4,5,-1,4,-19,14,-26,-6,-6,-4,-14,-20,-9,2,-6,-4,-5,52,-27,-3,-6,2,-2,-9,-8,1,-4,3,-9,13,-5,-2,-12,7,-4,-7,-17,-10,-11,14,-14,-2,-13,25,-9,0,-10,6,-10,-6,-18,-20,-25,-15,4,2,7,-8,-1,2,7,-9,6,-19,0,-5,-6,14,-6,-3,-4,-39,-8,-13,-8,-27,-1,-11,-11,-8,3,-6,-5,-8,0,-7,-8,-15,-1,-6,-9,-13,4,-13,-5,-18,0,-17,-13,-4,-10,-6,10,-16,6,3,-4,-3,-4,10,-6,0,-6,7,-8,20,-6,1,-5,6,-3,-7,-12,-7,-4,12,-7,14,-24,14,-10,22,-4,18,-17,12,-3,16,-14,15,0,21,-18],[-179,4339,4,-10,10,1,3,-5,6,3,16,-4,-3,-10,-6,-6,3,-3,9,-2,2,6,6,2,-3,-3,3,-2,14,-5,21,-6,18,0,2,-7,17,-11,25,7,8,-5,8,1,4,-8,8,-3,21,4,11,-6,7,5,6,-4,25,1,0,15,15,-1,28,-6,6,-6,19,0,9,-11,-2,-7,4,-3,-4,-1,4,-6,26,7,22,-6,8,-9,13,7,14,1,23,-10,15,1,-2,3,5,4,24,6,25,-4,1,-8,13,-3,-6,-8,-9,2,-5,-4,0,-8,9,-7,-1,-4,4,-6,-5,-8,-26,-18,-63,-24,-17,-17,-59,-11,-32,-9,-5,-4,-15,-1,-31,-23,-2,-3,18,-6,-1,-4,-18,-12,-9,1,7,-1,7,6,-17,-4,-21,-31,-44,-43,-23,-33,2,-20,14,-32,15,-13,16,-4,8,-9,-15,-11,-12,-2,-4,-7,-25,-7,-8,-11,-10,-2,1,-13,-12,-5,-3,-17,-7,-5,-4,-14,-3,2,-7,-8,5,-7,10,-5,-22,-6,-16,2,-2,-5,-13,5,-8,-2,-15,-8,-3,-5,-17,-7,-14,-15,-9,-27,-9,-4,-14,-16,-7,0,-16,10,-20,-2,-6,-9,-10,-5,-21,7,-40,-1,-9,-4,-42,5,-56,-3,-12,-14,-14,-7,-24,0,-29,-10,-15,-27,-9,4,-1,-12,-17,-5,-31,17,-12,1,-27,34,8,-6,5,4,-4,0,-6,10,-11,3,-4,11,8,4,1,9,15,5,-15,-3,-1,-8,-4,-1,-11,15,-39,21,-3,5,7,8,-11,-7,3,-6,-17,5,-31,-3,-10,41,7,13,13,12,4,13,11,2,4,4,10,-2,7,18,-15,-3,-26,28,9,17,0,12,21,12,-1,4,10,11,-5,9,-14,1,-1,6,-9,4,1,6,-8,7,2,12,-21,13,-4,9,54,1,2,11,7,6,5,15,-16,17,2,5,14,4,9,9,-7,8,5,7,-4,7,4,7,-1,21,-12,16,3,4,11,0,15,21,15,2,18,12,11,16,-16,9,-17,0,-4,8,6,13,-6,1,1,6,-4,2,-12,-3,-9,5,-3,-4,-20,0,-10,5,-5,-3,-2,-8,-22,-7,-3,4,-14,-2,0,4,-11,3,-18,-4,-1,5,-14,-9,-13,-1,-5,9,13,14,-10,3,-2,8,-41,-10,-25,-16,-2,23,7,1,-2,3,22,14,1,5,-5,-5,-20,-4,4,8,6,0,11,10,-18,-4,-10,7,6,3,5,-4,1,11,9,12,-5,-5,-6,4,-3,-6,-16,-8,-4,6,4,11,14,12,-21,-7,-3,16,-7,3,-7,-6,2,13,-3,3,6,6,11,3,-11,2,29,8,-6,4,16,6,14,-5,30,10,4,-4,2,6,12,-10,3,11,-13,3,14,4,-16,-2,4,6,-2,4,26,7,-1,7,15,6,6,-5,-6,-5,5,0,-1,3,18,9,0,-6,5,2,2,-6,8,4,17,-5,10,-12,23,0,0,-8,4,8,6,1,29,1,14,-3,29,5,15,-3,16,2,0,5,6,2,17,-10,29,0,-2,-5,11,3,82,-16,50,6,15,6,6,-2,-7,-3,3,-2,23,9,15,-5,-7,-4,4,-2,19,-1,26,-8,-2,6,8,5,18,2,8,-8,3,4,29,-9,24,-3,17,5,4,-2,13,7],[171,4250,-20,-7,-7,1,-3,5,4,3,-4,1,6,11,7,1,18,-4,5,-5,-6,-6]].map(l => { let x = 0, y = 0; const r = []; for (let i = 0; i < l.length; i += 2) r.push([(x += l[i]) / 100, (y += l[i + 1]) / 100]); return [r]; });

// Pays voisins, où l'IGN n'a plus de détail : même palette, données OpenStreetMap (OpenFreeMap). Posé sous l'IGN, caché en France, et chargé seulement si la vue en sort
const ETR = 11.5, cl = ['get', 'class'], parmi = (...l) => ['match', cl, l, true, false];
function voisins(c) {
  const C = [], a = (id, couche, type, paint, o = {}) => C.push({ id: 'mo-' + id, source: 'monde', 'source-layer': couche, type, paint, minzoom: ETR, ...o, layout: { ...o.layout, visibility: 'none' } }), r = { 'line-cap': 'round', 'line-join': 'round' };
  a('sol', 'landcover', 'fill', { 'fill-color': ['match', cl, 'wood', c.bois[2], ['grass', 'farmland'], c.fond, ['rock', 'ice'], c.roche, 'sand', c.sable, c.lande], 'fill-opacity': .85 });
  a('ville', 'landuse', 'fill', { 'fill-color': c.bati, 'fill-opacity': .75 }, { filter: parmi('residential', 'industrial', 'commercial', 'retail') });
  C.push({ id: 'mo-ombre', type: 'hillshade', source: 'pente', minzoom: ETR, layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': .42, 'hillshade-shadow-color': c.ombre, 'hillshade-highlight-color': c.lum, 'hillshade-accent-color': c.ombre } });
  a('eau', 'water', 'fill', { 'fill-color': c.eau }); a('riv', 'waterway', 'line', { 'line-color': c.eau, 'line-width': z(12, .8, 17, ['match', cl, ['river', 'canal'], 9, 3.5]) }, { layout: r });
  const voie = parmi('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'), g = (v, w, x, y) => ['match', cl, ['motorway', 'trunk'], v, ['primary', 'secondary'], w, ['tertiary', 'minor'], x, y];
  a('chem', 'transportation', 'line', { 'line-color': ['match', cl, 'track', c.chemin, c.sentier], 'line-width': z(12, .6, 14, 1.3, 17, 4), 'line-dasharray': [3, 1.4] }, { filter: parmi('path', 'track') });
  a('bord', 'transportation', 'line', { 'line-color': c.bord, 'line-width': z(11, 0, 13, g(6, 4.6, 3, 1.8), 17, g(21, 18, 14, 8)) }, { filter: voie, layout: r });
  a('route', 'transportation', 'line', { 'line-color': g(c.gros, c.gros, c.route, c.route), 'line-width': z(11, .6, 13, g(4.6, 3.4, 2, 1), 17, g(18, 15, 11.5, 6)) }, { filter: voie, layout: r });
  a('fer', 'transportation', 'line', { 'line-color': c.bord, 'line-width': z(11, .6, 16, 2.4), 'line-dasharray': [4, 1.5] }, { filter: parmi('rail') });
  C.push({ id: 'mo-france', type: 'fill', source: 'france', minzoom: ETR, layout: { visibility: 'none' }, paint: { 'fill-color': c.fond, 'fill-antialias': false } }); return C;
}
// Noms des pays voisins, posés par-dessus ; en France ce sont ceux de l'IGN
function nomsVoisins(c) {
  const t = (id, couche, taille, o = {}) => ({ id: 'n-mo-' + id, source: 'monde', 'source-layer': couche, type: 'symbol', minzoom: o.min || 12.5, filter: ['all', ['has', 'name'], ['!', ['within', FRANCE(.004)]], ...(c.officiel ? [['!', ['within', { type: 'MultiPolygon', coordinates: PAYSOFF }]]] : []), ...(o.f ? [o.f] : [])], layout: { visibility: 'none', 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']], 'text-font': [o.police || 'Source Sans Pro Regular'], 'text-size': taille, 'text-max-width': 8 }, paint: { 'text-color': c.txt, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } });
  return [t('lieu', 'place', 12, { f: parmi('hamlet', 'suburb', 'quarter', 'isolated_dwelling') }), t('mont', 'mountain_peak', 12.5, { police: 'Source Sans Pro Italic' }), t('ville', 'place', 14, { f: parmi('village', 'town', 'city'), police: 'Source Sans Pro Semibold' })];
}
const FR = {}; // contour exact pour cacher la carte voisine, allégé (400 m) pour trier les noms : cent fois moins de points à comparer
function FRANCE(e = 0) {
  if (FR[e]) return FR[e]; const alleger = l => { const g = new Uint8Array(l.length), pile = [[0, l.length >> 1], [l.length >> 1, l.length - 1]]; g[0] = g[l.length >> 1] = g[l.length - 1] = 1; while (pile.length) { const [a, b] = pile.pop(), [x, y] = l[a], u = l[b][0] - x, v = l[b][1] - y, n = Math.hypot(u, v) || 1; let m = e, k = 0; for (let i = a + 1; i < b; i++) { const d = Math.abs((l[i][0] - x) * v - (l[i][1] - y) * u) / n; if (d > m) { m = d; k = i; } } if (k) { g[k] = 1; pile.push([a, k], [k, b]); } } return l.filter((_, i) => g[i]); };
  const [a, ...t] = Monde.contour().map(l => e ? alleger(l) : l).filter(l => l.length > 3); return FR[e] = { type: 'Polygon', coordinates: [a, ...t] };
}

const vide = () => ({ type: 'FeatureCollection', features: [] });
const s = ['get', 'symbo'], dans = (...l) => ['match', s, l, true, false], z = (...l) => ['interpolate', ['exponential', 1.5], ['zoom'], ...l], classe = ['slice', s, 0, 5];
const rond = { layout: { 'line-cap': 'round', 'line-join': 'round' } }, vis = o => o ? 'visible' : 'none';
// Description complète de la carte pour un style et un état donnés
  const opTrace = a => ['case', ['boolean', ['feature-state', 'cache'], false], 0, a ?? 1];
function style(nom, D, o) {
  const c = P[nom], C = [], ajout = (id, couche, type, paint, o = {}) => C.push({ id, source: 'ign', 'source-layer': couche, type, paint, ...o });
  C.push({ id: 'fond', type: 'background', paint: { 'background-color': c.fond } });
  if (!c.fondu) C.push(...voisins(c));
  if (c.photo) C.push({ id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-brightness-min': .06 } });
  else {
    ajout('sol', 'ocs_nature_sol_surf', 'fill', { 'fill-color': ['match', s, ['ZONE_ROCHEUSE', 'ZONE_ROCHER_HYDRO', 'ZONE_GLACIER'], c.roche, c.sable] });
    ajout('bois', 'ocs_vegetation_surf', 'fill', { 'fill-color': ['match', s, 'ZONE_FORET_FERMEE_CONI', c.bois[0], 'ZONE_FORET_FERMEE_FEUIL', c.bois[1], ['ZONE_BOISEE', 'ZONE_FORET_FERMEE_MIXTE'], c.bois[2], 'ZONE_FORET_OUVERTE', c.bois[3], c.lande], 'fill-opacity': .85 });
    ajout('ville', 'bati_zone_surf', 'fill', { 'fill-color': c.bati, 'fill-opacity': .75 });
    C.push({ id: 'ombrage', type: 'hillshade', source: 'pente', paint: { 'hillshade-exaggeration': .42, 'hillshade-shadow-color': c.ombre, 'hillshade-highlight-color': c.lum, 'hillshade-accent-color': c.ombre } });
    ajout('eau', 'hydro_surf', 'fill', { 'fill-color': c.eau });
    ajout('riv', 'hydro_reseau', 'line', { 'line-color': c.eau, 'line-width': z(7, .4, 12, ['match', s, ['COURS_D_EAU_LAR', 'COURS_D_EAU_MOY'], 2, .8], 17, ['match', s, ['COURS_D_EAU_LAR', 'COURS_D_EAU_MOY'], 9, 3.5]) }, rond);
    if (c.opC) ajout('courbes', 'oro_courbe', 'line', { 'line-color': c.courbe, 'line-opacity': c.opC, 'line-width': ['match', ['slice', s, 0, 9], 'CNV_MAITR', 1.1, .55] }, { minzoom: 12 });
    const large = z(5, ['match', classe, 'AUTOR', 1, 'PRINC', .5, 0], 9, ['match', classe, 'AUTOR', 2.4, 'PRINC', 1.7, 'REGIO', 1, .3], 13, ['match', classe, 'AUTOR', 5, 'PRINC', 4, 'REGIO', 3, 'LOCAL', 2.4, 1.6], 17, ['match', classe, 'AUTOR', 20, 'PRINC', 16, 'REGIO', 14, 'LOCAL', 12, 'NON_R', 6, 9]);
    const bord = z(5, 0, 11, ['match', classe, ['AUTOR', 'PRINC', 'REGIO'], 3.2, 0], 13, ['match', classe, 'AUTOR', 6.6, 'PRINC', 5.4, 'REGIO', 4.2, 'LOCAL', 3.5, 2.5], 17, ['match', classe, 'AUTOR', 23, 'PRINC', 19, 'REGIO', 17, 'LOCAL', 15, 'NON_R', 7.5, 11.5]);
    for (const q of ['', '_sup']) {
      ajout('chem' + q, 'routier_chemin' + q, 'line', { 'line-color': ['match', ['slice', s, 0, 6], 'SENTIE', c.sentier, c.chemin], 'line-width': z(12, .6, 14, 1.3, 17, 4), 'line-dasharray': [3, 1.4] }, { minzoom: 12 });
      ajout('bord' + q, 'routier_route' + q, 'line', { 'line-color': c.bord, 'line-width': bord }, rond);
      ajout('route' + q, 'routier_route' + q, 'line', { 'line-color': ['match', classe, ['AUTOR', 'PRINC'], c.gros, 'NON_R', c.blanc, c.route], 'line-width': large }, rond);
    }
    ajout('fer', 'ferre', 'line', { 'line-color': c.bord, 'line-width': z(9, .6, 16, 2.4), 'line-dasharray': [4, 1.5] }, { minzoom: 9 });
  }
  if (c.fondu) C.push({ id: 'fondu', type: 'raster', source: 'fondu', paint: { 'raster-fade-duration': 150 } });
  ajout('etat', 'limite_lin', 'line', { 'line-color': c.photo ? '#fff' : c.bord, 'line-width': ['match', s, ['LIM_ETAT', 'LIM_ETAT_ETRANGER'], 1.6, .7], 'line-opacity': .7 }, { filter: dans('LIM_ETAT', 'LIM_ETAT_ETRANGER', 'LIM_REGION', 'LIM_DEPARTEMENT', 'LIM_COTE'), maxzoom: 12 });
  // Historique
  C.push({ id: 'carres', type: 'fill', source: 'carres', layout: { visibility: vis(o.carres) }, paint: { 'fill-color': c.hist, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, .5, 11, .24, 15, .14] } });
  C.push({ id: 'grille', type: 'line', source: 'grille', minzoom: 10.5, layout: { visibility: vis(o.carres) }, paint: { 'line-color': c.hist, 'line-opacity': .5, 'line-width': 1.2 } });
  // Déjà sur l'appareil : chemins lus en tirets orange, cartes gardées en trait vert
  C.push({ id: 'stock-f', type: 'fill', source: 'stock', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-antialias': false, 'fill-color': ['match', ['get', 'g'], 'lu', '#e8801c', '#1f9d63'], 'fill-opacity': ['match', ['get', 'g'], 'garde', .13, .06] } },
    { id: 'stock-c', type: 'line', source: 'stock', filter: ['==', ['get', 'g'], 'lu'], minzoom: 8, paint: { 'line-color': '#e8801c', 'line-width': 1.4, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, .35, 10, .85], 'line-dasharray': [3, 2] } },
    { id: 'stock-g', type: 'line', source: 'stock', filter: ['all', ['!=', ['get', 'g'], 'lu'], ['!=', ['geometry-type'], 'Polygon']], layout: { 'line-cap': 'square' }, paint: { 'line-color': '#1f9d63', 'line-width': 2.4, 'line-opacity': ['match', ['get', 'g'], 'garde', .95, .4] } });
  C.push({ id: 'hist', type: 'line', source: 'hist', layout: { 'line-join': 'round', visibility: vis(o.traces) }, paint: { 'line-color': c.hist, 'line-opacity': .8, 'line-width': z(5, 1, 12, 1.8, 16, 4) } });
  // Parcours : liseré blanc, couleur, côtes de la séance
  const etat = k => ['boolean', ['feature-state', k], false], op = opTrace(o.alpha), GAP = ['case', etat('fort'), 4.4, 3]; // liseré posé autour et non dessous : la transparence laisse voir la carte
  C.push({ id: 'tr-bord', type: 'line', source: 'tr', filter: ['!', ['has', 'cote']], ...rond, paint: { 'line-color': '#fff', 'line-gap-width': GAP, 'line-width': 1.7, 'line-opacity': op } });
  C.push({ id: 'tr', type: 'line', source: 'tr', filter: ['!', ['has', 'cote']], ...rond, paint: { 'line-color': ['get', 'couleur'], 'line-width': ['case', etat('fort'), 5, 3.6], 'line-opacity': op } });
  // Parcours ouvert : mêmes couleurs que son profil. Liseré sombre, les teintes claires se perdraient sur la carte ; jaune le long des côtes de la séance
  C.push({ id: 'teinte-bord', type: 'line', source: 'teinte', filter: ['has', 'bord'], ...rond, paint: { 'line-color': ['case', ['has', 'cote'], '#ffc21a', '#15302a'], 'line-gap-width': 4.4, 'line-width': ['case', ['has', 'cote'], 3, 1.8], 'line-opacity': o.alpha ?? 1 } });
  C.push({ id: 'teinte', type: 'line', source: 'teinte', filter: ['has', 'c'], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': ['get', 'c'], 'line-width': 5, 'line-opacity': o.alpha ?? 1 } });
  C.push({ id: 'tr-cote', type: 'line', source: 'tr', filter: ['has', 'cote'], ...rond, paint: { 'line-color': '#ffc21a', 'line-width': 5.5, 'line-opacity': ['case', etat('fort'), o.alpha ?? 1, 0] } });
  C.push({ id: 'iso-f', type: 'fill', source: 'iso', paint: { 'fill-color': '#e8782f', 'fill-opacity': c.photo ? .16 : .1 } }, { id: 'iso', type: 'line', source: 'iso', layout: { 'line-join': 'round' }, paint: { 'line-color': c.jour && !c.photo ? '#c9541a' : '#ffb27d', 'line-width': 2 } });
  C.push({ id: 'zones-f', type: 'fill', source: 'zones', paint: { 'fill-color': '#24573f', 'fill-opacity': .16 } }, { id: 'fait-bord', type: 'line', source: 'fait', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#06302e', 'line-width': 5.5 } }, { id: 'fait', type: 'line', source: 'fait', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1fe0cc', 'line-width': 3.2 } }, { id: 'detour-bord', type: 'line', source: 'detour', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 12 } }, { id: 'detour', type: 'line', source: 'detour', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1769d2', 'line-width': 7 } }, { id: 'lien', type: 'line', source: 'lien', paint: { 'line-color': '#1668d6', 'line-width': 4, 'line-dasharray': [1.5, 1.5] } }, { id: 'zones', type: 'line', source: 'zones', paint: { 'line-color': c.jour && !c.photo ? '#24573f' : '#9fe0bd', 'line-width': 2, 'line-dasharray': [3, 2] } });
  if (!c.photo && !c.fondu) C.push({ id: 'maisons', source: 'ign', 'source-layer': 'bati_surf', type: 'fill-extrusion', minzoom: 14, layout: { visibility: vis(!o.leger) }, filter: ['match', s, ['CIMETIERE_SURF', 'CIMETIERE_MILI_SURF', 'NECROPOLE_NATIONALE', 'BARRAGE_SURF', 'ECLUSE_SURF', 'RESERVOIR_EAU_SURF', 'PECHERIE_SURF'], false, true], paint: { 'fill-extrusion-color': c.mur, 'fill-extrusion-height': ['*', EX, ['match', ['slice', s, 0, 6], ['EGLISE', 'CHATEA', 'FORTIF'], 16, ['BATI_P', 'MAIRIE'], 10, ['BATI_C', 'BATI_I', 'HANGAR'], 8, 6.5]], 'fill-extrusion-opacity': .95 } });
  // Noms
  const nom2 = (id, couche, types, taille, o = {}) => ajout('n-' + id, couche, 'symbol', { 'text-color': o.coul || c.txt, 'text-halo-color': c.halo, 'text-halo-width': 1.5 }, { minzoom: o.min || 0, ...(types ? { filter: ['match', ['get', 'txt_typo'], types, true, false] } : {}), layout: { 'text-field': ['get', 'texte'], 'text-font': [o.police || 'Source Sans Pro Semibold'], 'text-size': taille, 'text-max-width': 8, ...(o.ligne ? { 'symbol-placement': 'line' } : {}) } });
  if (!c.fondu) { // ces fonds ont déjà leurs noms
  nom2('rues', 'toponyme_routier_odonyme_lin', null, 12, { min: 15, ligne: 1, police: 'Source Sans Pro Regular' });
  nom2('eaux', 'toponyme_hydro_lin', null, 12, { min: 11, ligne: 1, police: 'Source Sans Pro Italic', coul: c.eau === P.nuit.eau || c.photo ? '#a9d6ee' : '#2b6f94' });
  nom2('bois', 'toponyme_ocs_ponc', null, 12, { min: 12, police: 'Source Sans Pro Italic' });
  nom2('hameaux', 'toponyme_localite_ponc', ['BAT_HAMEAU', 'BAT_HAMEAU_T', 'BAT_QUARTIER', 'BAT_QUARTIER_T', 'TYPO_A_8', 'TYPO_A_9', 'TYPO_A_10'], 12, { min: 12, police: 'Source Sans Pro Regular' });
  nom2('sommets', 'toponyme_oro_ponc', null, 12.5, { min: 10, police: 'Source Sans Pro Italic' });
  nom2('v5', 'toponyme_localite_ponc', ['TYPO_A_5', 'BAT_COMMUNE_5', 'BAT_COMMUNE_5_T', 'BAT_CHEF_LIEU_COM', 'TYPO_A_6', 'TYPO_A_7', 'BAT_COMMUNE_6', 'BAT_COMMUNE_7'], 13.5, { min: 9 });
  nom2('v4', 'toponyme_localite_ponc', ['TYPO_A_4', 'BAT_COMMUNE_4', 'BAT_COMMUNE_4_T'], 14.5, { min: 7 });
  nom2('v3', 'toponyme_localite_ponc', ['commune 3 capitale', 'commune 3', 'TYPO_A_3', 'BAT_COMMUNE_3', 'BAT_COMMUNE_3_T'], 15.5, { min: 5 });
  nom2('v2', 'toponyme_localite_ponc', ['commune 2 capitale', 'commune 2', 'TYPO_A_2', 'BAT_COMMUNE_2', 'BAT_COMMUNE-2', 'BAT_COMMUNE_2_T'], 16.5, { min: 4, police: 'Source Sans Pro Bold' });
  nom2('v1', 'toponyme_localite_ponc', ['commune 1', 'TYPO_A_1', 'BAT_COMMUNE_1', 'BAT_COMMUNE_1_T'], 18, { min: 3, police: 'Source Sans Pro Bold' });
  if (c.officiel) for (const [k] of offs()) C.push({ id: 'off-' + k, type: 'raster', source: 'off-' + k, minzoom: ETR - 2.5, layout: { visibility: k === 'fr' ? 'visible' : 'none' }, paint: { 'raster-fade-duration': 150 } });
  // Les cartes officielles recouvrent le fond et ses noms : l'historique et les parcours repassent au-dessus d'elles
  if (c.officiel) { const i = C.findIndex(q => q.id === 'carres'), n = C.findIndex(q => q.id === 'maisons') - i; C.push(...C.splice(i, n)); }
  C.push(...nomsVoisins(c));
  }
  // Sens de course, sur le parcours choisi
  C.push({ id: 'tr-fleche', type: 'symbol', source: 'sens', layout: { 'symbol-placement': 'line', 'symbol-spacing': 95, 'icon-image': ['concat', 'fleche-', ['get', 'couleur']], 'icon-size': .5, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map' }, paint: { 'icon-opacity': Math.min(1, (o.alpha ?? 1) + .2) } });
  // Fonds du mode « placer un point »
  C.push({ id: 'viser-photo', type: 'raster', source: 'photo', layout: { visibility: 'none' }, paint: { 'raster-brightness-min': .06 } });
  const mnt = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 13 };
  return {
    version: 8, glyphs: 'https://data.geopf.fr/annexes/ressources/vectorTiles/fonts/{fontstack}/{range}.pbf', transition: { duration: 0 },
    sources: {
      ign: { type: 'vector', tiles: ['https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf'], maxzoom: 18 },
      photo: { type: 'raster', tiles: [WMTS('ORTHOIMAGERY.ORTHOPHOTOS') + '&FORMAT=image/jpeg'], tileSize: 256, maxzoom: 19 },
      ...(c.fondu ? { fondu: { type: 'raster', tiles: [FONDS[c.fondu]], tileSize: 256, maxzoom: 19 } } : {}),
      ...(c.officiel ? Object.fromEntries(offs().map(([k, o]) => ['off-' + k, { type: 'raster', tiles: [o.u.replace('{cle}', CLE) + '#{z}_{x}_{y}'], tileSize: k === 'fr' ? 256 : 128, minzoom: 7, maxzoom: o.max || 17, bounds: o.b }])) : {}),
      ...(c.fondu ? {} : { monde: { type: 'vector', tiles: ['https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf'], maxzoom: 14 }, france: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: FRANCE() }, tolerance: .2 } }),
      mnt, pente: mnt, hist: { type: 'geojson', data: D.hist, tolerance: .5 }, carres: { type: 'geojson', data: D.carres }, grille: { type: 'geojson', data: D.grille }, stock: { type: 'geojson', data: D.stock }, tr: { type: 'geojson', data: D.tr, tolerance: .2 }, teinte: { type: 'geojson', data: D.teinte, tolerance: .2 }, sens: { type: 'geojson', data: D.sens, tolerance: .2 }, zones: { type: 'geojson', data: D.zones }, iso: { type: 'geojson', data: D.iso }, lien: { type: 'geojson', data: D.lien }, fait: { type: 'geojson', data: D.fait, tolerance: .5 }, detour: { type: 'geojson', data: D.detour },
    },
    terrain: { source: 'mnt', exaggeration: EX }, sky: { 'sky-color': c.ciel, 'horizon-color': c.brume, 'fog-color': c.brume, 'fog-ground-blend': .7, 'horizon-fog-blend': .6, 'sky-horizon-blend': .7 },
    light: { anchor: 'map', position: [1.2, 315, 45], intensity: .35 }, layers: C,
  };
}

function creer(boite, { ign = '', surIgn = () => {}, surChoix, surPoint, surCap = () => {}, bas = () => 26, tete = () => 0, surFond = () => {}, surCarte, surTrace = () => {}, surCadre = () => {}, surSuivi = () => {}, surMeteo = () => {}, meteoLibre = () => true, style: nom0 = 'nature', leger: leger0 = false, centre = [2.6, 46.6] }) {
  let nom = P[nom0] ? nom0 : 'nature', leger = leger0, R = [], sel = -1, vol = null, posee = null, vise = null, cadre = false, suivi = null, edition = null, libre = false, pret = false, premier = true, base = null, cible = null, avant = null, aVerifier = 0, recues = 0;
  const D = { stock: vide(), hist: vide(), carres: vide(), grille: vide(), tr: vide(), teinte: vide(), sens: vide(), zones: vide(), iso: vide(), lien: vide(), fait: vide(), detour: vide() }, opt = { traces: false, carres: false, alpha: 1 }, calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const etatStyle = () => ({ ...opt, leger });
  CLE = ign; refus = () => { voisiner(true); surIgn("L'IGN refuse cette clé : carte Topo affichée à la place."); };
  const carte = new L.Map({ container: boite.querySelector('#carte'), style: style(nom, D, etatStyle()), center: centre, zoom: 12.4, pitch: 50, bearing: 28.6, maxPitch: 78, minZoom: 3, maxZoom: 18.5, attributionControl: false, clickTolerance: 7, boxZoom: false, canvasContextAttributes: { antialias: true }, pixelRatio: leger ? 1 : Math.min(2, devicePixelRatio) });
  const cv = carte.getCanvas(); cv.setAttribute('aria-label', "Carte 3D. Un appui place le départ ou choisit un parcours.");

  // ---------- Chargement, messages ----------
  let dire = surFond;
  const occuper = t => { dire(t); carte.off('idle', repos); carte.on('idle', repos); carte.triggerRepaint(); };
  const repos = () => { carte.off('idle', repos); if (recues) { pret = true; dire(''); } };
  carte.on('data', e => { if (e.tile && e.sourceId === 'ign') recues++; });
  carte.on('error', e => { console.warn(e.error?.message || e); if (!recues || vise?.photo) { dire(vise?.photo ? 'Impossible de charger la photo : vérifie le réseau.' : 'Carte indisponible : vérifie le réseau.'); carte.off('idle', repos); if (!recues) carte.once('data', () => occuper('Chargement de la carte')); } });
  // Flèche blanche bordée de la couleur du parcours, dessinée à la demande
  function fleche(coul) {
    const id = 'fleche-' + coul; if (!carte.style || carte.hasImage(id)) return; const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d');
    g.beginPath(); g.moveTo(41, 24); g.lineTo(11, 8); g.lineTo(18, 24); g.lineTo(11, 40); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = coul; g.stroke(); g.fillStyle = '#fff'; g.fill(); carte.addImage(id, g.getImageData(0, 0, 48, 48), { pixelRatio: 1 });
  }

  // ---------- Repères ----------
  const repere = (html, o) => { const e = document.createElement('div'); e.innerHTML = html; e.style.pointerEvents = 'none'; return new L.Marker({ element: e, ...o }); };
  const reperesN = [];
  const pin = repere('<svg width="30" height="38" viewBox="0 0 30 38" style="display:block;filter:drop-shadow(0 1px 2px #0006)"><path d="M15 37S2 24.500 2 14.500a13 13 0 0 1 26 0C28 24.500 15 37 15 37z" fill="#15302a" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14.500" r="5" fill="#fff"/></svg>', { anchor: 'bottom', opacityWhenCovered: '0.45' });
  const boule = repere('<div style="width:18px;height:18px;border-radius:50%;background:#15302a;border:3.500px solid #fff;box-shadow:0 1px 4px #0007"></div>', { opacityWhenCovered: '0.35' });
  const moi = repere('<svg width="44" height="44" viewBox="0 0 44 44" style="display:block"><path class="cap" d="M22 2 30 15H14z" fill="#1668d6" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle cx="22" cy="22" r="9" fill="#1668d6" stroke="#fff" stroke-width="3.500"/></svg>', { rotationAlignment: 'map', pitchAlignment: 'map' });
  let sortie = false; // une sortie enregistrée est affichée : ni épingle de départ, ni historique, et un appui ne change rien
  // Départ et arrivée : un mini damier par lieu de départ, plus petit dans la liste. Sous l'épingle, il n'apparaît que sur le parcours choisi
  let damiers = [], damierVu = '';
  function montrerDeparts() {
    const seul = R[sel], l = vise || cadre || edition || sortie || (suivi && !seul) ? [] : seul ? [seul] : R, G = [];
    for (const { p } of l) for (const q of Parcours.dist(p.pts[0], p.pts[p.pts.length - 1]) > 150 ? [p.pts[0], p.pts[p.pts.length - 1]] : [p.pts[0]]) { if (!seul && posee && Parcours.dist(q, posee) < 60) continue; const g = G.find(g => Parcours.dist(g.q, q) < 40); g ? g.c !== p.couleur && (g.c = '#3b4a43') : G.push({ q, c: p.couleur }); }
    const t = seul ? 18 : 14, cle = JSON.stringify([t, G]); if (cle === damierVu) return; damierVu = cle; damiers.forEach(m => m.remove());
    damiers = G.map(({ q, c }) => { const m = repere(`<svg width="${t}" height="${t}" viewBox="0 0 18 18" style="display:block;filter:drop-shadow(0 1px 1px #0005)"><circle cx="9" cy="9" r="7.600" fill="#fff" stroke="${c}" stroke-width="2.500"/><path d="M5 5h4v4H5zM9 9h4v4H9z" fill="#1d2b25"/></svg>`, { opacityWhenCovered: '0.35' }); m.getElement().classList.add('damier'); return m.setLngLat([q[0], q[1]]).addTo(carte); });
  }
  // Le point mobile s'efface sur le départ, pour ne pas cacher le damier
  const poserBoule = d => { const r = R[sel], q = place(r, d), a = carte.project(q), pres = p => { const b = carte.project([p[0], p[1]]); return Math.hypot(a.x - b.x, a.y - b.y) < 20; }; boule.setLngLat(q); boule.getElement().style.visibility = pres(r.p.pts[0]) || pres(r.p.pts[r.p.pts.length - 1]) ? 'hidden' : ''; return boule; };
  const montrerPin = () => { montrerDeparts(); if (posee && !vise && !cadre && !suivi && !edition && !sortie) pin.setLngLat(posee).addTo(carte); else pin.remove(); };

  // ---------- Parcours ----------
  // Tous les tracés restent chargés : choisir un parcours ne change que leur apparence, c'est immédiat
  const trait = (id, p, properties) => ({ type: 'Feature', id, properties, geometry: { type: 'LineString', coordinates: p.map(q => [q[0], q[1]]) } });
  function deposer() {
    const f = []; R.forEach((r, i) => { f.push(trait(i * 100 + 1, r.p.pts, { couleur: r.p.couleur })); r.p.blocs.filter(b => b.nom === 'cote').forEach((b, k) => f.push(trait(i * 100 + 2 + k, r.p.pts.slice(b.debut, b.fin + 1), { cote: 1 }))); });
    D.tr = { type: 'FeatureCollection', features: f }; carte.getSource('tr')?.setData(D.tr); tracer();
  }
  // Couleurs du profil reportées sur la carte ; en suivi, une seule couleur franche se lit mieux
  let teintes = null, teinteVue = null, teintePrete = false; // le tracé uni reste visible tant que les couleurs ne sont pas chargées
  const teint = () => teintes && teintes.p === R[sel]?.p && !suivi && !vise && !cadre ? teintes : null;
  function peindreTeinte() {
    const t = teint(); if (t === teinteVue && t) return; if (!t || t.p !== teinteVue?.p) teintePrete = false; teinteVue = t; const r = R[sel], bout = (d, f) => [place(r, d), ...r.p.pts.filter((_, i) => r.cum[i] > d && r.cum[i] < f), place(r, f)];
    D.teinte = t ? { type: 'FeatureCollection', features: [trait(1, r.p.pts, { bord: 1 }), ...r.p.blocs.filter(b => b.nom === 'cote').map((b, k) => trait(2 + k, r.p.pts.slice(b.debut, b.fin + 1), { bord: 1, cote: 1 })), ...t.l.map((b, k) => trait(100 + k, bout(b.d, b.f), { c: b.c }))] } : vide(); carte.getSource('teinte')?.setData(D.teinte);
  }
  carte.on('sourcedata', e => { if (e.sourceId === 'teinte' && !teintePrete && teint() && teinteVue && carte.isSourceLoaded('teinte')) { teintePrete = true; tracer(); } });
  const teinter = (p, l) => { teintes = l ? { p, l } : null; tracer(); };
  function transparence(v) { opt.alpha = 1 - v / 100; if (!carte.getLayer('tr')) return; for (const k of ['tr-bord', 'tr']) carte.setPaintProperty(k, 'line-opacity', opTrace(opt.alpha)); for (const k of ['teinte-bord', 'teinte']) carte.setPaintProperty(k, 'line-opacity', opt.alpha); carte.setPaintProperty('tr-cote', 'line-opacity', ['case', ['boolean', ['feature-state', 'fort'], false], opt.alpha, 0]); carte.setPaintProperty('tr-fleche', 'icon-opacity', Math.min(1, opt.alpha + .2)); }
  function tracer() {
    montrerDeparts(); montrerIso();
    if (carte.getSource('tr')) for (const f of D.tr.features) { const a = Math.floor(f.id / 100) === sel, t = a && teintePrete && !!teint(); carte.setFeatureState({ source: 'tr', id: f.id }, { fort: a && !vise && !cadre && !t, cache: !!vise || cadre || t || (sel >= 0 && !a) }); }
    peindreTeinte();
    const r = vise || cadre ? null : R[sel]; D.sens = r ? trait(1, suivi ? troncon(r, suivi.d) : r.p.pts, { couleur: teint() ? '#15302a' : r.p.couleur }) : vide(); if (r) fleche(teint() ? '#15302a' : r.p.couleur); carte.getSource('sens')?.setData(D.sens); decor.refaire();
  }
  // En suivi, les flèches ne montrent que la suite proche : pas d'hésitation là où le parcours repasse
  const troncon = (r, d) => { const l = r.p.pts.filter((_, i) => r.cum[i] > d && r.cum[i] < d + 1200); return [place(r, d), ...l, place(r, Math.min(r.L, d + 1200))]; };
  const place = (r, d) => { let a = 0, b = r.cum.length - 1; while (a < b) { const m = (a + b) >> 1; r.cum[m] < d ? a = m + 1 : b = m; } const i = Math.max(1, a), u = Math.min(1, Math.max(0, (d - r.cum[i - 1]) / ((r.cum[i] - r.cum[i - 1]) || 1))), p = r.p.pts[i - 1], q = r.p.pts[i]; return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; };
  function parcours(l) { vol = null; surVol(false); R = l.map(p => { const cum = [0]; for (let i = 1; i < p.pts.length; i++) cum.push(cum[i - 1] + Parcours.dist(p.pts[i - 1], p.pts[i])); return { p, cum, L: cum[cum.length - 1] }; }); sel = -1; boule.remove(); deposer(); }
  function choisir(i, cadre = true) { sel = i; vol = null; surVol(false); av = 0; if (R[i] && !edition) poserBoule(0).addTo(carte); else boule.remove(); tracer(); if (cadre) cadrer(R[i] || null); }

  // ---------- Caméra. az, el, d : angle, hauteur et distance de l'œil au point regardé, en mètres ----------
  let surVol = () => {}, av = 0, fige = 0, elV = .7, azV = -.5;
  const fov = () => carte.getVerticalFieldOfView() * RAD, ech = (lat, H) => TOUR * Math.cos(lat * RAD) * .5 * H / Math.tan(fov() / 2) / 512;
  const zoomDe = (d, lat) => Math.max(3, Math.min(18.5, Math.log2(ech(lat, boite.clientHeight || 1) / d)));
  const vue = () => { const c = carte.getCenter(); return { c: [c.lng, c.lat], az: -carte.getBearing() * RAD, el: (90 - carte.getPitch()) * RAD, d: ech(c.lat, boite.clientHeight || 1) / 2 ** carte.getZoom() }; };
  let surMoi = false, oubli = 0, zoneV = null;
  function aller(q, doux = true) {
    cible = q; surMoi = false; const o = { center: q.c, zoom: zoomDe(q.d, q.c[1]), bearing: -q.az / RAD, pitch: Math.max(0, Math.min(78, 90 - q.el / RAD)) };
    if (carte.getCanvas().clientHeight !== boite.clientHeight || cv.clientWidth !== boite.clientWidth) carte.resize();
    if (premier || !doux) { premier = false; carte.jumpTo(o); return; }
    const c = carte.getCenter(), loin = Parcours.dist([c.lng, c.lat], q.c) > 6 * q.d; loin ? carte.flyTo({ ...o, duration: 2200 }) : carte.easeTo({ ...o, duration: 900 });
  }
  const oeil = new T.PerspectiveCamera(37, 1, 20, 900000);
  // Recule jusqu'à ce que tout le tracé tienne à l'écran, hors panneau du bas et boutons
  function cadrer(r, marge = 1.04, k = .36) {
    if (suivi) return centrer(); if (vise || cadre) return; vol = null; surVol(false); libre = false; const w = boite.clientWidth || 1, H = boite.clientHeight || 1, cache = Math.min(H * .7, bas() + 14), v = { az: azV, el: elV };
    const l = r ? r.p.pts : R.length ? R.flatMap(q => q.p.pts.filter((_, i) => i % 3 === 0)) : zoneV ? zoneV[0] : null, b = [Infinity, Infinity, -Infinity, -Infinity], ga = (a, e) => { b[0] = Math.min(b[0], a); b[1] = Math.min(b[1], e); b[2] = Math.max(b[2], a); b[3] = Math.max(b[3], e); };
    if (l) for (const p of l) ga(p[0], p[1]); else if (base) { ga(base[0] + (base[2] - base[0]) * k, base[1] + (base[3] - base[1]) * k); ga(base[2] - (base[2] - base[0]) * k, base[3] - (base[3] - base[1]) * k); } else return;
    const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], kx = M * Math.cos(c[1] * RAD), pts = (l || [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]).map(p => new T.Vector3((p[0] - c[0]) * kx, (p[2] || 0) * EX, (c[1] - p[1]) * M)), t = new T.Vector3(), q = new T.Vector3();
    const sol = () => { let m = Infinity, y = 0; for (const k of pts) { const d = (k.x - t.x) ** 2 + (k.z - t.z) ** 2; if (d < m) { m = d; y = k.y; } } t.y = l ? y : 0; }; sol();
    oeil.fov = fov() / RAD; oeil.aspect = w / H; oeil.updateProjectionMatrix();
    const mesure = d => { oeil.position.set(t.x + Math.sin(v.az) * Math.cos(v.el) * d, t.y + Math.sin(v.el) * d, t.z + Math.cos(v.az) * Math.cos(v.el) * d); oeil.lookAt(t); oeil.updateMatrixWorld(); const m = [1e9, 1e9, -1e9, -1e9]; for (const k of pts) { q.copy(k).project(oeil); if (q.z > 1) return null; m[0] = Math.min(m[0], q.x); m[1] = Math.min(m[1], q.y); m[2] = Math.max(m[2], q.x); m[3] = Math.max(m[3], q.y); } return m; };
    const y0 = -1 + 2 * cache / H, y1 = 1 - 2 * 24 / H, x0 = -1 + 2 * 14 / w, x1 = 1 - 2 * 64 / w, tan = Math.tan(fov() / 2); let d = 1200;
    for (let k = 0; k < 5; k++) { // quelques passes : ajuster la distance, puis recentrer
      for (d = 1200; d < 4e5; d *= 1.05) { const m = mesure(d); if (m && m[2] - m[0] < x1 - x0 && m[3] - m[1] < y1 - y0) break; }
      const m = mesure(d); if (!m) break; const h2 = tan * d, dx = ((m[0] + m[2]) / 2 - (x0 + x1) / 2) * h2 * w / H, dy = ((m[1] + m[3]) / 2 - (y0 + y1) / 2) * h2 / Math.sin(v.el), co = Math.cos(v.az), n = Math.sin(v.az); t.x += dx * co - dy * n; t.z += -dx * n - dy * co; sol();
    }
    aller({ c: [c[0] + t.x / kx, c[1] - t.z / M], az: v.az, el: v.el, d: d * marge }); aVerifier = r && marge < 1.3 ? marge : 0;
  }
  // Suivi : la position reste au bas de l'écran, la suite du parcours devant
  function centrer() {
    if (!suivi?.p || suivi.dort) return; const H = boite.clientHeight || 1; libre = false; aVerifier = 0; premier = false; if (cv.clientHeight !== H || cv.clientWidth !== boite.clientWidth) carte.resize();
    const bearing = suivi.nord ? 0 : suivi.cap ?? carte.getBearing(), el = Math.max(.6, elV); cible = { c: suivi.p, az: -bearing * RAD, el, d: suivi.large }; surSuivi(true);
    carte.easeTo({ center: suivi.p, zoom: zoomDe(suivi.large, suivi.p[1]), bearing, pitch: Math.max(0, 90 - el / RAD), offset: [0, tete() + (H - bas() - tete()) * (suivi.nord ? .5 : tete() ? .74 : .66) - H / 2], duration: 900, easing: t => t, essential: true });
  }
  for (const e of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) carte.on(e, q => { if (suivi && q.originalEvent) { libre = true; surSuivi(false); } });
  carte.on('zoomend', () => { if (suivi && libre) suivi.large = Math.max(100, Math.min(20000, vue().d)); });
  // Le relief réel peut décaler un peu le tracé : contrôle une fois la carte chargée, puis recule si un bout dépasse
  function verifier() { const m = aVerifier; aVerifier = 0; const r = R[sel]; if (libre || vol || !r) return; const e = part(r, true); if (e < 1) cadrer(r, m + .07); }
  const part = (r, haut) => { const w = boite.clientWidth, H = boite.clientHeight, b = haut ? H - bas() : H; let n = 0; for (const p of r.p.pts) { const q = carte.project([p[0], p[1]]); if (q.x > 0 && q.x < w && q.y > 0 && q.y < b) n++; } return n / r.p.pts.length; };
  carte.on('dragstart', q => { if (q.originalEvent) surMoi = false; });
  const stop = () => { if (suivi) return; libre = true; aVerifier = 0; if (vol) { vol = null; surVol(false); } };
  cv.addEventListener('pointerdown', stop); cv.addEventListener('wheel', stop, { passive: true });
  carte.on('moveend', () => { if (libre && !vol) { cible = vue(); azV = cible.az; elV = Math.max(.35, cible.el); } griller(); });
  carte.on('rotate', () => surCap(-carte.getBearing() * RAD));

  carte.on('move', () => { if (cadre || vise) surCadre(); });
  carte.on('click', e => {
    if (sortie) return;
    if (cadre || suivi || e.originalEvent?.target.closest?.('.poi')) return;
    if (vise) return surPoint([e.lngLat.lng, e.lngLat.lat]);
    const { x, y } = e.point, pres = (r, pas) => { let m = Infinity, k = -1; for (let i = 0; i < r.p.pts.length; i += pas) { const q = carte.project([r.p.pts[i][0], r.p.pts[i][1]]), d = Math.hypot(q.x - x, q.y - y); if (d < m) { m = d; k = i; } } return [m, k]; };
    if (sel < 0) { let m = 24, j = -1; R.forEach((r, i) => { const [d] = pres(r, 2); if (d < m) { m = d; j = i; } }); if (j >= 0) return surChoix(j); }
    else { const [d, k] = pres(R[sel], 1); if (d < 26) return surTrace(R[sel].cum[k]); if (edition) return surCarte?.([e.lngLat.lng, e.lngLat.lat]); }
    // Ailleurs, un appui ne fait rien : le départ ne se déplace que par « Placer un point »
  });

  // ---------- Historique ----------
  let hist = null;
  function griller() {
    if (!opt.carres || carte.getZoom() < 10.5) return; const b = carte.getBounds(), [x0, y0] = Historique.carre([b.getWest(), b.getNorth()]).split(',').map(Number), [x1, y1] = Historique.carre([b.getEast(), b.getSouth()]).split(',').map(Number), cle = [x0, y0, x1, y1].join(); if (cle === griller.cle || (x1 - x0) * (y1 - y0) > 40000) return; griller.cle = cle;
    const l = []; for (let x = x0; x <= x1 + 1; x++) l.push([Historique.coin(x, y0), Historique.coin(x, y1 + 1)]); for (let y = y0; y <= y1 + 1; y++) l.push([Historique.coin(x0, y), Historique.coin(x1 + 1, y)]);
    D.grille = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: l } }; carte.getSource('grille')?.setData(D.grille);
  }
  function historique(h, traces, carres) {
    if (h !== hist) {
      hist = h; D.hist = vide(); D.carres = vide();
      if (h) {
        // Un saut de plus d'un kilomètre entre deux points est une coupure, pas un chemin couru
        const l = []; for (const t of h.lignes) { let k = [t[0]]; for (let i = 1; i < t.length; i++) { if (Parcours.dist(t[i - 1], t[i]) >= 1000) { if (k.length > 1) l.push(k); k = []; } k.push(t[i]); } if (k.length > 1) l.push(k); }
        D.hist = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: l } };
        D.carres = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [...h.carres].map(t => { const [x, y] = t.split(',').map(Number), a = Historique.coin(x, y), b = Historique.coin(x + 1, y + 1); return [[a, [b[0], a[1]], b, [a[0], b[1]], a]]; }) } };
      }
      carte.getSource('hist')?.setData(D.hist); carte.getSource('carres')?.setData(D.carres);
    }
    opt.traces = !!(h && traces); opt.carres = !!(h && carres); montrerHist(); griller();
  }
  const voir = (id, o) => { if (carte.getLayer(id)) carte.setLayoutProperty(id, 'visibility', vis(o)); };
  const montrerIso = () => { const o = sel < 0 && !sortie && !suivi && !vise && !cadre && !edition; voir('iso-f', o); voir('iso', o && !R.length); };
  const stock = d => { D.stock = d || vide(); carte.getSource('stock')?.setData(D.stock); };
  const montrerHist = () => { const o = !sortie && !suivi; for (const k of ['stock-f', 'stock-c', 'stock-g']) voir(k, o); voir('hist', opt.traces && o); voir('carres', opt.carres && o); voir('grille', opt.carres && o); }; // caché pendant le guidage : il gênait la lecture de la route

  // ---------- Décor vivant ----------
  const decor = creerDecor(carte, { palette: () => P[nom], actif: () => !leger && !vise?.photo && !P[nom].photo && !P[nom].fondu && !P[nom].officiel, tracés: () => sel >= 0 ? [R[sel]] : R, nuages: () => !R.length && !meteo.on && !vise, calme }), meteo = meteoSiBesoin(carte, { sombre: () => !P[nom].jour, calme, dire: e => surMeteo(e), libre: () => meteoLibre() });
  const poserDecor = () => { if (!carte.getLayer('decor') && carte.getLayer('n-rues')) carte.addLayer(decor.couche, 'n-rues'); meteo.poser(); };
  carte.on('style.load', () => { poserDecor(); carte.getSource('tr')?.setData(D.tr); carte.getSource('teinte')?.setData(D.teinte); tracer(); carte.getSource('hist')?.setData(D.hist); carte.getSource('carres')?.setData(D.carres); carte.getSource('stock')?.setData(D.stock); carte.getSource('zones')?.setData(D.zones); carte.getSource('iso')?.setData(D.iso); montrerHist(); if (vise) fondVise(); });
  // Appli laissée de côté : Android peut reprendre la mémoire graphique. Au retour, la carte est reconstruite en entier, sinon elle reste vide ou abîmée
  // Le relief est coupé à l'instant de la perte, avant la bibliothèque : ses images 3D mortes seraient réutilisées ensuite
  carte.getContainer().addEventListener('webglcontextlost', () => { try { meteo.oter(); if (carte.getLayer('decor')) carte.removeLayer('decor'); carte.setTerrain(null); } catch { /* style pas encore chargé */ } carte.rendu3 = null; dire('La carte se recharge'); }, true);
  carte.on('webglcontextrestored', () => { carte.setStyle(style(nom, D, etatStyle()), { diff: false }); carte.once('style.load', () => decor.refaire()); occuper('La carte se recharge'); });
  function habiller() { meteo.oter(); if (carte.getLayer('decor')) carte.removeLayer('decor'); carte.setStyle(style(nom, D, etatStyle()), { diff: true }); poserDecor(); tracer(); if (vise) fondVise(); voisiner(true); }

  // ---------- Placement précis : le point visé est au centre de l'écran. La carte garde son fond, sa place et son inclinaison ----------
  function fondVise() { for (const l of carte.getStyle().layers) if (l.type === 'symbol') voir(l.id, !vise?.photo); voir('maisons', !vise?.photo && !leger); voir('viser-photo', !!vise?.photo); if (vise?.photo) occuper('Chargement de la photo'); decor.refaire(); voisiner(true); }

  // ---------- Boucle : repère, survol, décor ----------
  // Carte des pays voisins : allumée quand un coin de la vue sort de France, éteinte sinon. En France, aucune de ses tuiles n'est demandée
  let dehors = false; const sort = () => { if (carte.getZoom() < 10.8) return dehors; const b = carte.getBounds(), c = carte.getCenter(), l = 12000 / M, k = l / Math.cos(c.lat * RAD), B = [Math.max(b.getWest(), c.lng - k), Math.max(b.getSouth(), c.lat - l), Math.min(b.getEast(), c.lng + k), Math.min(b.getNorth(), c.lat + l)]; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (!Monde.enFrance([B[0] + (B[2] - B[0]) * i / 5, B[1] + (B[3] - B[1]) * j / 5])) return true; return false; };
  const voisiner = (force = false) => { try { const y = carte.getStyle()?.layers; if (!y) return; const o = sort(); if (o === dehors && !force) return; dehors = o; const m = document.getElementById('srcE'); if (m) { const w = P[nom].officiel ? offs().map(x => x[1]) : []; m.hidden = !!P[nom].fondu || (!o && !(CLE && w.length)); m.textContent = (o ? ', OpenFreeMap © OpenMapTiles' : '') + (w.length ? ', ' + w.filter(x => { if (!o && x !== OFF.fr) return false; const q = carte.getCenter(); return q.lng > x.b[0] && q.lng < x.b[2] && q.lat > x.b[1] && q.lat < x.b[3]; }).map(x => x.de).join(', ') : ''); } if (!P[nom].fondu) for (const l of y) if (l.source === 'monde' || l.source === 'france' || l.id === 'mo-ombre' || (l.id.startsWith('off-') && l.id !== 'off-fr')) carte.setLayoutProperty(l.id, 'visibility', dehors && !(vise?.photo && l.type === 'symbol') ? 'visible' : 'none'); } catch (e) { console.warn(e); } };
  carte.on('moveend', () => voisiner()); carte.on('style.load', () => voisiner(true)); carte.once('load', () => voisiner(true)); /* dès le style posé : sans réseau, « load » tarde ou ne vient pas */
  let pr = 0, dessin = 0, trous = false; carte.on('error', () => { trous = true; }); addEventListener('online', () => { if (trous) { trous = false; for (const k of ['ign', 'mnt', 'pente', ...(P[nom].photo ? ['photo'] : []), ...(P[nom].fondu ? ['fondu'] : [])]) try { carte.refreshTiles(k); } catch { /* source absente du style */ } } });
  function tour(t) {
    requestAnimationFrame(tour); const dt = Math.min(.05, (t - pr) / 1000 || 0); pr = t; if (document.hidden || suivi?.dort) return; const r = R[sel];
    if (r && !vise && !cadre && !suivi && !edition) {
      if (vol) {
        vol.d += dt * Math.max(230, r.L / 90); if (vol.d >= r.L) cadrer(r); else {
          av = vol.d; const a = place(r, vol.d), b = place(r, Math.min(r.L, vol.d + 450)), c = Math.atan2(-(b[0] - a[0]) * Math.cos(a[1] * RAD), -(b[1] - a[1])), v = vol.v, f = 1 - Math.exp(-dt * 3), va = Math.atan2(-Math.sin(c), -Math.cos(c));
          v.az += Math.atan2(Math.sin(-va - v.az), Math.cos(-va - v.az)) * Math.min(1, dt * .9); v.el += (.5 - v.el) * f; v.d += (1500 - v.d) * f; v.c = [v.c[0] + (a[0] - v.c[0]) * f, v.c[1] + (a[1] - v.c[1]) * f];
          carte.jumpTo({ center: v.c, zoom: zoomDe(v.d, v.c[1]), bearing: -v.az / RAD, pitch: 90 - v.el / RAD });
        }
      } else if (!calme && t > fige) av += dt * Math.max(170, r.L / 70);
      if (av > r.L) av = 0; poserBoule(av);
    }
    if (aVerifier && !carte.isMoving() && carte.loaded()) verifier();
    // Le décor bouge à 30 images par seconde : assez fluide, moitié moins de batterie
    const bouge = decor.animer(t, dt, !!suivi), ciel = meteo.animer(t); if ((bouge || ciel) && t - dessin > (bouge ? 32 : ciel)) { dessin = t; carte.triggerRepaint(); }
  }
  requestAnimationFrame(tour); occuper('Chargement de la carte');

  // ---------- Éditeur : une poignée par point, à tirer du doigt ----------
  // Aperçu du tracé pendant qu'on tire un point
  const pointiller = l => { D.lien = l ? trait(1, l, {}) : vide(); carte.getSource('lien')?.setData(D.lien); };
  function editer(l, choisi, coul, { tirer, glisser, toucher } = {}) {
    const neuf = !edition; edition?.forEach(m => m.remove()); edition = null; D.lien = vide(); carte.getSource('lien')?.setData(D.lien);
    if (!l) { montrerPin(); if (R[sel]) boule.addTo(carte); return; } boule.remove();
    edition = l.map((h, k) => {
      const e = document.createElement('div'); e.className = 'poi' + (k ? '' : ' dep') + (k === choisi ? ' choisi' : ''); e.style.setProperty('--c', coul); e.innerHTML = '<i></i>'; e.setAttribute('role', 'button'); e.ariaLabel = k ? 'Point ' + k : 'Départ';
      const m = new L.Marker({ element: e, draggable: true, clickTolerance: 6, opacityWhenCovered: '0.6' }).setLngLat(h.p).addTo(carte); let fin = 0;
      const a = l[(k + l.length - 1) % l.length].p, b = l[(k + 1) % l.length].p;
      m.on('dragstart', () => { e.classList.add('tire'); }); m.on('drag', () => { const q = m.getLngLat(); if (!glisser(k, [q.lng, q.lat])) pointiller([a, [q.lng, q.lat], b]); });
      m.on('dragend', () => { fin = performance.now(); const q = m.getLngLat(); tirer(k, [q.lng, q.lat]); }); e.addEventListener('click', () => { if (performance.now() - fin > 300) toucher(k); }); return m;
    });
    if (neuf) { vol = null; surVol(false); montrerPin(); }
  }

  return {
    historique, stock, editer, pointiller, teinter, transparence,
    ign: k => { CLE = k; nonIgn = 0; if (P[nom].officiel) habiller(); },
    style: async (n, info = dire) => { if (!P[n] || n === nom) return; dire = info; nom = n; habiller(); occuper('Chargement de la carte'); },
    plan: photo => { if (vise && vise.photo !== photo) { vise.photo = photo; fondVise(); } },
    viser: p => { vol = null; surVol(false); libre = true; aVerifier = 0; if (!vise) { carte.stop(); vise = { photo: false }; tracer(); boule.remove(); montrerPin(); } if (p) aller({ ...vue(), c: p }); },
    // Après validation, le panneau remonte : la carte ne glisse que s'il cache le point
    devoiler: p => { const H = boite.clientHeight || 1, y = carte.project(p).y, l = H - bas(); if (y > l - 24 && l > 80) carte.panBy([0, y - l / 2], { duration: 500 }); },
    milieu: () => { const c = carte.getCenter(); return [c.lng, c.lat]; },
    finViser: () => { if (!vise) return; const photo = vise.photo; vise = null; carte.stop(); if (photo) fondVise(); tracer(); montrerPin(); if (R[sel]) boule.addTo(carte); cible = null; },
    // Suivi en direct. Décor figé pendant ce temps : moins de batterie
    // Mode économie : la carte n'est plus dessinée du tout
    // Pixels par mètre du suivi, d'après le zoom choisi sur la carte : la vue éco garde le même recul
    echelle: () => suivi?.p ? 512 * 2 ** zoomDe(suivi.large, suivi.p[1]) / (40075016.7 * Math.cos(suivi.p[1] * RAD)) : null,
    dormir: o => { if (!suivi || !!suivi.dort === o) return; suivi.dort = o; if (o) carte.stop(); else { libre = false; surSuivi(true); centrer(); } },
    sortie: o => { sortie = o; montrerPin(); montrerHist(); montrerIso(); },
    // Zone accessible en voiture : anneaux, ou rien
    zoneVoiture: (z, cadrer1) => { zoneV = z; D.iso = z ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: z } } : vide(); carte.getSource('iso')?.setData(D.iso); montrerIso(); if (z && cadrer1 && !R.length && !suivi && !sortie) cadrer(null); },
    notes: (l, choisir) => { reperesN.splice(0).forEach(m => m.remove()); for (const n of l) { const m = repere(`<button type="button" class="rn" aria-label="Écouter la note ${n.n}">${n.n}</button>`, {}); m.getElement().style.pointerEvents = 'auto'; m.getElement().firstChild.onclick = e => { e.stopPropagation(); choisir?.(n); }; reperesN.push(m.setLngLat(n.p).addTo(carte)); } },
    // Trace réelle de la sortie en cours
    fait: l => { D.fait = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: l.filter(s => s.length > 1) } }; carte.getSource('fait')?.setData(D.fait); },
    detour: l => { D.detour = l ? trait(1, l, {}) : vide(); carte.getSource('detour')?.setData(D.detour); if (l && D.lien.properties) { D.lien = vide(); carte.getSource('lien')?.setData(D.lien); } },
    suivre: (o, large = 900) => {
      if (o === !!suivi) return; if (o) meteo.activer(false); vol = null; surVol(false); aVerifier = 0; carte.stop();
      if (o) { suivi = { d: 0, large, nord: false }; elV = .95; boule.remove(); } else { suivi = null; elV = .7; azV = -carte.getBearing() * RAD; moi.remove(); D.fait = vide(); carte.getSource('fait')?.setData(D.fait); D.detour = vide(); carte.getSource('detour')?.setData(D.detour); D.lien = vide(); carte.getSource('lien')?.setData(D.lien); if (R[sel]) boule.addTo(carte); }
      tracer(); montrerPin(); montrerHist(); if (!o) cadrer(R[sel] || null);
    },
    position: ({ p, d, cap, marche, hors, pres }) => {
      if (!suivi) return; if (suivi.dort) { suivi.p = p; suivi.cap = cap ?? suivi.cap; return; } const neuf = !suivi.p, bouge = neuf || Parcours.dist(suivi.p, p) > 3 || Math.abs((((cap ?? 0) - (suivi.cap ?? 0)) % 360 + 540) % 360 - 180) > 8;
      if (bouge) { suivi.p = p; suivi.cap = cap ?? suivi.cap; } moi.setLngLat(p).setRotation(marche ?? 0).addTo(carte); moi.getElement().querySelector('.cap').style.display = marche == null ? 'none' : '';
      if (Math.abs(d - suivi.d) > 40) { suivi.d = d; const r = R[sel]; if (r) { D.sens = trait(1, troncon(r, d), { couleur: r.p.couleur }); carte.getSource('sens')?.setData(D.sens); } }
      if (hors || D.lien.properties) { D.lien = hors && !D.detour.properties ? trait(1, [p, pres], {}) : vide(); carte.getSource('lien')?.setData(D.lien); }
      if (bouge && !libre) centrer();
    },
    nord: () => { if (suivi) { suivi.nord = !suivi.nord; return centrer(); } if (vol) { vol = null; surVol(false); } azV = 0; carte.easeTo({ bearing: 0, duration: 700 }); },
    // Cadre une zone. La carte étant continue, rien n'est rechargé
    secteur: async (b, info = dire, entier) => { dire = info; base = b; occuper('Chargement de la carte'); if (entier) elV = Math.PI / 2, azV = 0; cadrer(null, 1.04, entier ? 0 : undefined); return true; },
    // Choix d'un secteur à garder : vue du dessus, nord en haut ; zones = contours déjà gardés
    cadrer: (o, zones = []) => {
      if (o === cadre) return; if (o) { avant = cible || vue(); vol = null; surVol(false); aVerifier = 0; } cadre = o; libre = true;
      for (const k of ['touchZoomRotate']) o ? carte[k].disableRotation() : carte[k].enableRotation(); for (const k of ['touchPitch', 'dragRotate']) o ? carte[k].disable() : carte[k].enable();
      D.zones = o ? { type: 'FeatureCollection', features: zones.map(({ b }) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] } })) } : vide(); carte.getSource('zones')?.setData(D.zones);
      tracer(); montrerPin(); if (o) boule.remove(); else if (R[sel]) boule.addTo(carte); if (o) aller({ c: posee || avant.c, az: 0, el: Math.PI / 2, d: 26000 }); else { if (avant) aller(avant); libre = false; }
    },
    zone: r => { const c = cv.getBoundingClientRect(), a = carte.unproject([r.left - c.left, r.bottom - c.top]), b = carte.unproject([r.right - c.left, r.top - c.top]); return [a.lng, a.lat, b.lng, b.lat].map(v => +v.toFixed(5)); },
    contient: b => { const v = cible || vue(), d = Parcours.dist(v.c, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); return !premier && d < v.d * .45 && Parcours.dist([b[0], b[1]], [b[2], b[3]]) < v.d * 1.6; },
    // Centre la carte sur la position, hors panneau du bas. Le point affiché s'efface au bout de 5 min : il serait périmé
    ici: p => {
      if (suivi || vise) return; const H = boite.clientHeight || 1, d = cadre ? vue().d : Math.max(900, Math.min(3500, vue().d)), az = cadre ? 0 : azV, el = cadre ? Math.PI / 2 : elV, loin = Parcours.dist(vue().c, p) > 6 * d, o = { center: p, zoom: zoomDe(d, p[1]), bearing: -az / RAD, pitch: Math.max(0, 90 - el / RAD), offset: [0, -Math.min(H * .7, bas()) / 2] };
      vol = null; surVol(false); aVerifier = 0; premier = false; libre = surMoi = true; cible = { c: p, az, el, d }; loin ? carte.flyTo({ ...o, duration: 2200 }) : carte.easeTo({ ...o, duration: 900 });
      moi.setLngLat(p).setRotation(0).addTo(carte); moi.getElement().querySelector('.cap').style.display = 'none'; clearTimeout(oubli); oubli = setTimeout(() => { if (!suivi) moi.remove(); }, 300000);
    }, get surMoi() { return surMoi; },
    depart: p => { posee = p; montrerPin(); }, recadrer: doux => { if (!doux || (!libre && !vol)) cadrer(R[sel] || null); }, parcours, choisir,
    tout: () => { elV = .7; cadrer(null); }, 
    // Du dessus ou en perspective : seule l'inclinaison change. Le lieu au milieu de la carte visible ne bouge pas, ni le zoom, ni l'orientation
    dessus: o => {
      elV = o ? Math.PI / 2 : .7; if (vise) return void carte.easeTo({ pitch: 90 - elV / RAD, duration: 700 }); if (cadre) return; if (suivi && !libre) return centrer(); vol = null; surVol(false); aVerifier = 0; premier = false; libre = true;
      const H = boite.clientHeight || 1, w = boite.clientWidth || 1, y = tete() + (H - bas() - tete()) / 2; carte.easeTo({ center: carte.unproject([w / 2, y]), offset: [0, y - H / 2], zoom: carte.getZoom(), pitch: 90 - elV / RAD, duration: 700 });
    },
    survoler: f => { surVol = f; if (sel < 0) return; if (vol) return cadrer(R[sel]); carte.stop(); aVerifier = 0; vol = { d: 0, v: vue() }; f(true); }, curseur: d => { av = d; fige = performance.now() + 4000; },
    alleger: (o, info = dire) => { if (leger === o) return; dire = info; leger = o; carte.setPixelRatio(o ? 1 : Math.min(2, devicePixelRatio)); voir('maisons', !o && !vise); decor.refaire(); occuper(''); },
    meteo, region(v) { carte.stop(); const a = { center: carte.getCenter(), zoom: carte.getZoom(), pitch: carte.getPitch(), bearing: carte.getBearing() }; carte.easeTo({ ...(v === true ? { center: a.center, zoom: 7.5, pitch: 0, bearing: 0 } : v), duration: calme ? 0 : 900 }); return a; }, get carte() { return carte; }, get decor() { return decor; },
    get etat() {
      if (!carte.style?._loaded) return null; const v = vue(), r = R[sel], a = (x, n) => +x.toFixed(n), k = [(v.c[0] - centre[0]) * M * Math.cos(centre[1] * RAD), (centre[1] - v.c[1]) * M];
      return { calques: ['hist', 'carres', 'grille'].filter(k => carte.getLayer(k) && carte.getLayoutProperty(k, 'visibility') !== 'none'), depart: posee, plan: vise && carte.areTilesLoaded() ? (vise.photo ? 'photo' : 'carte') : null, large: Math.round(v.d), haut: r ? part(r, true) : null, visible: r ? part(r) : null, fleches: r ? +(carte.queryRenderedFeatures({ layers: ['tr-fleche'] }).length > 0) : null, vue: { az: a(v.az, 4), el: a(v.el, 4), d: Math.round(v.d), x: Math.round(k[0]), z: Math.round(k[1]) }, decor: pret, betes: decor.betes, enVille: decor.enVille, vie: decor.vie, chamois: decor.chamois, especes: decor.especes, arbres: decor.arbres, parcours: R.length };
    },
  };
}

// Un seul moteur three.js pour le décor et la météo : ils partagent le dessin de la carte
const rendu = (m, gl) => { if (!m.rendu3) { m.rendu3 = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); m.rendu3.autoClear = false; } return m.rendu3; };

// ---------- Météo : nuages, pluie et neige en relief, à l'heure choisie ----------
// Les valeurs viennent de la prévision ; la forme et la place de chaque nuage sont dessinées, comme sa hauteur, réglée sur le zoom
// La météo passe après tout le reste : rien n'est lu ni préparé avant qu'on la demande, une panne l'éteint sans toucher à la carte
function meteoSiBesoin(carte, o) {
  let m = null; const panne = e => { console.warn(e); try { m?.activer(false); } catch { /* déjà éteinte */ } o.dire({ etat: 'panne' }); };
  return { get on() { return !!m?.on; }, get etat() { return m?.etat || { on: false }; }, activer(v) { if (!v && !m) return; try { m ||= creerMeteo(carte, { ...o, panne }); m.modele(o.modele || 'arome'); m.activer(v); } catch (e) { panne(e); } },
    modele(v) { o.modele = v; m?.modele(v); }, lire() { m?.verifier(); }, heure(v) { m?.heure(v); }, serie: c => m?.serie(c) || [], get source() { return m?.source; }, oter() { m?.oter(); }, poser() { try { m?.poser(); } catch (e) { panne(e); } }, animer(t) { if (!m?.on) return 0; try { return m.animer(t); } catch (e) { panne(e); return 0; } } };
}
function creerMeteo(carte, { sombre, calme, dire, libre, panne }) {
  const N = 26, G = 2000, sc = new T.Scene(), cam = new T.Camera(), hemi = new T.HemisphereLight('#ffffff', '#93a3b4', 2.2), so = new T.DirectionalLight('#fff4de', 1.5), nb = v => { const x = Math.sin(v) * 43758.5453; return x - Math.floor(x); }, doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  so.position.set(-3, 4.5, -2.5); sc.add(hemi, so);
  const lot = (geo, mat, n) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; sc.add(m); return m; };
  const haut = lot(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ transparent: true, opacity: .3, depthWrite: false }), N * N), gouttes = lot(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }), G), bas = lot(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ transparent: true, flatShading: true }), N * N * 2);
  const blanc = new T.Color('#ffffff'), gris = new T.Color('#5a6880'), q = new T.Color(), PLUIE = new T.Color('#2f7fe0'), NEIGE = new T.Color('#ffffff'), alea = Array.from({ length: G }, (_, i) => [nb(i * 1.31), nb(i * 2.77 + 5), nb(i * 3.91 + 9), nb(i * 5.13 + 2), nb(i * 7.7 + 1)]);
  // Voile posé sur le relief : ombre des nuages ou palier de pluie
  const voile = (() => { const q = new T.BufferGeometry(), I = []; q.setAttribute('position', new T.BufferAttribute(new Float32Array(N * N * 3), 3)); q.setAttribute('etat', new T.BufferAttribute(new Float32Array(N * N * 4), 4)); for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; I.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); } q.setIndex(I); const m = new T.Mesh(q, new T.ShaderMaterial({ transparent: true, side: 2, depthTest: false, depthWrite: false, uniforms: { nuit: { value: 0 }, d: { value: null } }, vertexShader: 'attribute vec4 etat; varying vec4 e; void main() { e = etat; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Quatre paliers de pluie aux limites nettes (mêmes couleurs que la frise et la légende) ; sinon, l'ombre du ciel selon son épaisseur
    // La valeur est lue point par point dans la prévision elle-même : la couleur dit toujours la même chose que le texte
    fragmentShader: `varying vec4 e; uniform float nuit; uniform highp sampler2D d; vec3 n(ivec2 k) { return texelFetch(d, k, 0).xyz; } float pas(float s, float v) { float d = max(fwidth(v), .0001); return smoothstep(s - d, s + d, v); }
      void main() { vec2 q = clamp(e.xy, vec2(0.), vec2(textureSize(d, 0)) - 1.001), f = fract(q); ivec2 k = ivec2(q); vec3 v = mix(mix(n(k), n(k + ivec2(1, 0)), f.x), mix(n(k + ivec2(0, 1)), n(k + ivec2(1, 1)), f.x), f.y); float r = v.x; vec3 p = mix(mix(mix(vec3(.45, .78, .95), vec3(.16, .47, .88), pas(.3, r)), vec3(.27, .17, .8), pas(1., r)), vec3(.82, .12, .45), pas(4., r)); p = mix(p, vec3(.97, .94, 1.), step(.35, v.y / max(r, .05))); float w = pas(.05, r), o = smoothstep(.1, 1., v.z) * (nuit > .5 ? .55 : .42); gl_FragColor = vec4(mix(vec3(.09, .12, .18), p, w), mix(o, .54, w) * e.w); }` })); m.frustumCulled = false; m.renderOrder = -1; sc.add(m); return m; })();
  let on = false, g = null, h = 0, cible = 0, og = null, u = 1, c = 1, zl = null, toits = null, toit = 0, haute = 1, cx = 0, cy = 0, rd = null, attente = 0, tour = 0, derive = 0, phase = 0, V = null, attendu = '', temps = 0, modele = 'arome', ctrl = null, niveau = 0, lent = 0, avant = 0, calcul = 0;
  const S = [];
  let voulu = '', reprise = 0;
  const vieille = () => !!g && Math.floor(Date.now() / 36e5) !== Math.floor(g.lu / 36e5);
  // Rien n'est lu en déplaçant la carte : si la vue sort de la zone lue, ou si l'heure a changé, le bouton Màj est proposé. Une zone déjà connue revient seule
  function bouger() {
    if (!on || attendu) return; if (!g) return reprise || verifier(); const c = carte.getCenter(), v = [[c.lng, c.lat], carte.getZoom(), modele, g], utile = Meteo.cle(Meteo.cadre(...v)) !== g.cle || vieille(); if (reprise) { if (utile || voulu) return; clearTimeout(reprise); reprise = 0; } // revenu en zone connue : plus rien à attendre
   
    if (utile && !Meteo.cout(...v)) return verifier(); dire({ etat: 'maj', utile });
  }
  setInterval(() => { if (on && !document.hidden) bouger(); }, 60000);
  async function verifier() {
    if (!on) return; if (voulu) { modele = voulu; voulu = ''; } clearTimeout(reprise); reprise = 0; let co = carte.getCenter(), z = carte.getZoom(); const k = self.Meteo ? Meteo.cle(Meteo.cadre([co.lng, co.lat], z, modele, g)) : 'premier'; if (g?.cle === k && !vieille()) { if (attendu) { tour++; ctrl?.abort(); attendu = ''; } dire({ etat: 'ok', n: g.n, h0: g.h0, h: cible, modele }); return bouger(); } if (attendu === k) return; const moi = ++tour; ctrl?.abort(); ctrl = new AbortController(); attendu = k; dire({ etat: 'charge', neuf: !g });
    try {
      // D'abord la carte et les calculs en cours, ensuite seulement la météo
      while (!(g && self.Meteo && !Meteo.cout([co.lng, co.lat], z, modele, g)) && (!libre() || carte.isMoving() || !carte.areTilesLoaded())) { await new Promise(r => setTimeout(r, 300)); if (moi !== tour || !on) return; }
      if (!self.Meteo) await new Promise((oui, non) => { const e = document.createElement('script'); e.src = 'meteo.js?v=77'; e.onload = oui; e.onerror = () => { e.remove(); non(new Error('reseau')); }; document.head.append(e); }); if (moi !== tour || !on) return;
      co = carte.getCenter(); z = carte.getZoom(); // la vue a pu bouger pendant l'attente
      const r = await Meteo.charger([co.lng, co.lat], z, modele, ctrl.signal, g); if (moi !== tour || !on) return; if (!g) { h = cible = Math.max(0, Math.min(r.n - 1, (Date.now() - r.h0) / 36e5)); } else if (g.h0 !== r.h0) { const e = (g.h0 - r.h0) / 36e5; h += e; cible += e; } h = Math.max(0, Math.min(r.n - 1, h)); cible = Math.max(0, Math.min(r.n - 1, cible)); g = r; calcul = 0; dire({ etat: 'ok', n: r.n, h0: r.h0, h: cible, modele }); carte.triggerRepaint(); } catch (e) { if (moi === tour && on) { const autre = g && modele !== g.m && modele; if (g) modele = g.m; /* le ciel affiché reste celui de l'ancien modèle, le bouton aussi, jusqu'à l'arrivée du nouveau */ voulu = e.dans && autre || ''; const p = carte.getCenter(); dire({ etat: e.message, modele, voulu, dans: e.dans, hors: !!g && !Meteo.connu(g, p.lng, p.lat) }); if (e.dans) { clearTimeout(reprise); reprise = setTimeout(verifier, e.dans + 300); } } } finally { if (moi === tour) { attendu = ''; if (g) bouger(); } }
  }
  carte.on('moveend', () => { clearTimeout(attente); if (on) attente = setTimeout(bouger, g ? 150 : 800); });
  // Le ciel suit la vue : case fixe au sol, taille liée au zoom, hauteur au-dessus du relief
  function placer() {
    const z = Math.round(carte.getZoom()), m = L.MercatorCoordinate.fromLngLat(carte.getCenter()), k = m.meterInMercatorCoordinateUnits(), px = 1 / (512 * 2 ** z) / k, pas = 1 / 512 / 2 ** z * 92; c = 92 * px; const b = carte.getBearing() * RAD, av = Math.min(1, carte.getPitch() / 55) * N * .15 * pas, X = Math.round((m.x + Math.sin(b) * av) / pas), Y = Math.round((m.y - Math.cos(b) * av) / pas);
    if (z === zl && X === cx && Y === cy && toits && temps < 40) { temps++; return; } temps = 0; zl = z; cx = X; cy = Y; u = k; og = { x: X * pas, y: Y * pas, pas }; let zm = -Infinity, n = 0, so = 0; toits = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = carte.queryTerrainElevation(new L.MercatorCoordinate(og.x + (i - N / 2 + .5) * pas, og.y + (j - N / 2 + .5) * pas).toLngLat()); toits[j * N + i] = a ?? NaN; if (a != null) { zm = Math.max(zm, a); so += a; n++; } } const mo = n ? so / n : 0; for (let i = 0; i < N * N; i++) if (Number.isNaN(toits[i])) toits[i] = mo; haute = c * 3; toit = Math.max(mo + haute, (n ? zm : 0) + c * .9);
  }
  const O = new T.Object3D(), couches = { id: 'meteo', type: 'custom', renderingMode: '3d', onAdd(m, gl) { rd = rendu(m, gl); }, render(gl, a) {
    if (!on || !g || !og) return; try { cam.projectionMatrix = new T.Matrix4().fromArray(a.defaultProjectionData.mainMatrix).multiply(new T.Matrix4().makeTranslation(og.x, og.y, 0).scale(new T.Vector3(u, u, u)).multiply(new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1))); rd.resetState(); rd.render(sc, cam); rd.resetState(); } catch (e) { setTimeout(panne, 0, e); } } };
  function dessiner(dt) {
    placer(); derive += dt * .035; phase += dt; const [vx, vy] = g.vent, dx = (derive + h * .55) * vx, dy = (derive + h * .55) * vy, ix = Math.floor(dx), iy = Math.floor(dy), fx = dx - ix, fy = dy - iy, M = N / 2, nuit = sombre();
    const pi = carte.getPitch() * RAD, be = carte.getBearing() * RAD, m = L.MercatorCoordinate.fromLngLat(carte.getCenter()), px = 1 / (512 * 2 ** carte.getZoom()) / u, D = (carte.transform?.cameraToCenterDistance || 1260) * px, ca = [(m.x - og.x) / u - Math.sin(be) * Math.sin(pi) * D, (carte.queryTerrainElevation(carte.getCenter()) || 0) + Math.cos(pi) * D, (m.y - og.y) / u + Math.cos(be) * Math.sin(pi) * D], pres = (x, y, z) => doux(150 * px, 480 * px, Math.hypot(x - ca[0], y - ca[1], z - ca[2]));
    bas.material.opacity = .3 + .3 * Math.min(1, pi / .8); haut.material.opacity = .1 + .14 * Math.min(1, pi / .8); hemi.intensity = nuit ? 1.35 : 2.2; so.intensity = nuit ? .8 : 1.5; let n = 0, nh = 0; const champ = V ||= new Float32Array(N * N * 3), R0 = N / 2 * c;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const X = i - M + fx, Y = j - M + fy, gi = cx + i - ix, gj = cy + j - iy, a = nb(gi * 12.9898 + gj * 78.233), b = nb(gi * 39.346 + gj * 11.135), d = nb(gi * 73.156 + gj * 52.235), x = X + a * .8, y = Y + b * .8, p = new L.MercatorCoordinate(og.x + (i - M + .5) * og.pas, og.y + (j - M + .5) * og.pas).toLngLat(), v = Meteo.lire(g, p.lng, p.lat, h, S), I = v[0], bord = (1 - doux(.8, 1, Math.hypot(X, Y) / M)) * Meteo.connu(g, p.lng, p.lat), ep = Meteo.epais(v), couv = Math.max(v[3], v[4] * .85, I > .05 ? .5 : 0), o = (j * N + i) * 3; champ[o] = I; champ[o + 1] = v[1]; champ[o + 2] = bord;
      { const k = j * N + i, P = voile.geometry.attributes.position.array, K = voile.geometry.attributes.etat.array; P[k * 3] = (i - M + .5) * c; P[k * 3 + 1] = toits[k] + 2; P[k * 3 + 2] = (j - M + .5) * c; [K[k * 4], K[k * 4 + 1]] = Meteo.place(g, p.lng, p.lat); K[k * 4 + 3] = bord; } if (bord < .02) continue;
      const seuil = .06 + d * .84, taille = (.62 + .6 * ep) * (1 - .3 * doux(.05, .5, I)); for (let e = 0; e < 2; e++) { const t = doux(seuil + e * .12, seuil + e * .12 + .22, couv) * bord; if (t < .03) continue; const ex = x + (e ? (b - .5) * 1.1 : 0), ey = y + (e ? (a - .5) * 1.1 : 0), wy = toit + (d - .5) * c * .5 + e * c * .22, s = t * c * (e ? .3 : .45) * taille * (.8 + a * .5) * pres(ex * c, wy, ey * c); if (s < c * .04) continue; O.position.set(ex * c, wy, ey * c); O.rotation.set(0, a * 6.3, 0); O.scale.set(s * 1.25, s * (.32 + .75 * ep), s); O.updateMatrix(); bas.setMatrixAt(n, O.matrix); bas.setColorAt(n++, q.copy(blanc).lerp(gris, doux(.3, .95, ep))); }
      const t = doux(d * .8 + .1, d * .8 + .35, v[5]) * bord, wy = toit + c * 1.7; if (t > .05) { const s = t * c * pres(x * c, wy, y * c); if (s > c * .05) { O.position.set(x * c, wy, y * c); O.rotation.set(0, Math.atan2(-vy, vx) + (b - .5) * .5, 0); O.scale.set(s * 1.5, s * .07, s * .5); O.updateMatrix(); haut.setMatrixAt(nh, O.matrix); haut.setColorAt(nh++, blanc); } }
    }
    voile.geometry.attributes.position.needsUpdate = voile.geometry.attributes.etat.needsUpdate = true; voile.material.uniforms.nuit.value = nuit ? 1 : 0; { const d = voile.material.uniforms.d; d.value ||= new T.DataTexture(new Float32Array(Meteo.NX * Meteo.NY * 4), Meteo.NX, Meteo.NY, T.RGBAFormat, T.FloatType); Meteo.noeuds(g, h, d.value.image.data); d.value.needsUpdate = true; } bas.count = n; haut.count = nh; for (const l of [bas, haut]) { l.instanceMatrix.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true; }
    // Gouttes et flocons : autant que la prévision en donne, entre le nuage et le sol
    const A = gouttes.instanceMatrix.array; let k = 0; for (const [a, b, r, t0, s0] of alea) { const i = Math.floor(a * N), j = Math.floor(b * N), o = (j * N + i) * 3, I = champ[o]; if (I < .05 || (niveau && s0 > .5) || r > Math.min(1, .2 + .55 * Math.sqrt(I)) * champ[o + 2]) continue; const ne = s0 < champ[o + 1] / .7 / I, f = (t0 + phase * (ne ? .16 : .85) * (.85 + s0 * .3)) % 1, z0 = toits[j * N + i], y = toit - (toit - z0) * f, l = (ne ? 4.2 : 25) * px, w = (ne ? 4.2 : 1.9) * px, X = (a * N - M) * c + vx * f * c * .7 + (ne ? Math.sin(phase * 2 + s0 * 9) * c * .06 : 0), Z = (b * N - M) * c + vy * f * c * .7, vi = pres(X, y, Z); if (vi < .2) continue;
      A.set([w, 0, 0, 0, ne ? 0 : -vx * l * .25, l, ne ? 0 : -vy * l * .25, 0, 0, 0, w, 0, X, y, Z, 1], k * 16); gouttes.setColorAt(k++, ne ? NEIGE : PLUIE); }
    gouttes.count = k; gouttes.instanceMatrix.needsUpdate = true; if (gouttes.instanceColor) gouttes.instanceColor.needsUpdate = true;
  }
  return {
    get on() { return on; }, get etat() { return { on, h, cible, n: g?.n, h0: g?.h0, nuages: bas.count, voiles: haut.count, gouttes: gouttes.count }; },
    activer(o) { if (on === o) return; on = o; tour++; attendu = ''; clearTimeout(reprise); reprise = 0; niveau = lent = avant = 0; if (o) { this.poser(); verifier(); } else { ctrl?.abort(); g = null; this.oter(); } carte.triggerRepaint(); },
    modele(m) { voulu = ''; if (m === modele) return; modele = m; if (on) verifier(); },
    heure(v) { cible = v; if (calme) { h = v; calcul = 0; } }, verifier,
    // Heure par heure, au centre de la carte ou au point demandé ; rien hors de la zone lue
    serie(c) { if (!g) return []; const p = c ? { lng: c[0], lat: c[1] } : carte.getCenter(); if (Meteo.connu(g, p.lng, p.lat) < (c ? 1 : .5)) return []; return Array.from({ length: g.n }, (_, i) => { const v = Meteo.lire(g, p.lng, p.lat, i); return { pluie: v[0], neige: v[1], nuages: v[2], epais: Meteo.epais(v), risque: v[6] }; }); }, get source() { return g?.source; },
    oter() { if (carte.getLayer('meteo')) carte.removeLayer('meteo'); },
    poser() { if (on && carte.style?._loaded && !carte.getLayer('meteo')) carte.addLayer(couches); },
    // Rend l'écart minimal entre deux images en ms, 0 si rien ne bouge. Carte lente ou calcul en cours : moins de gouttes, puis ciel immobile
    animer(t) {
      const e0 = t - avant; avant = t; if (!on || !g || document.hidden) return 0; if (e0 < 1000) lent += (e0 - lent) * .04; if (lent > 45 && niveau < 2) { niveau++; lent = 25; }
      const e = cible - h, fixe = calme || niveau > 1 || !libre(), ms = t - calcul, dt = Math.min(.25, ms / 1000); if (calcul && ms < (carte.isMoving() ? 240 : fixe && !e ? 1000 : niveau ? 60 : 30)) return fixe && !e ? 0 : niveau ? 64 : 32; calcul = t;
      h = Math.abs(e) < .01 ? cible : h + e * Math.min(1, dt * 6); dessiner(fixe ? 0 : dt); return fixe && h === cible ? 250 : niveau ? 64 : 32;
    },
  };
}

// ---------- Décor : arbres, rivières, animaux, oiseaux et nuages, semés autour du point regardé ----------
function creerDecor(carte, { palette, actif, tracés, nuages: ciel, calme }) {
  const sc = new T.Scene(), cam = new T.Camera(), vent = { value: 0 }, phase = { value: new T.Vector2() }, O = new T.Object3D(), nb = v => { const x = Math.sin(v) * 43758.5453; return x - Math.floor(x); }, mc = p => L.MercatorCoordinate.fromLngLat(Array.isArray(p) ? [p[0], p[1]] : p), alt = m => carte.queryTerrainElevation(m.toLngLat());
  const hemi = new T.HemisphereLight('#ffffff', '#8c9a78', 2.1), so = new T.DirectionalLight('#fff1d6', 1.6); so.position.set(-3, 4.5, -2.5); sc.add(hemi, so);
  const geo = [new T.ConeGeometry(6.5, 21, 6).translate(0, 10.5, 0), new T.IcosahedronGeometry(7.5, 0).translate(0, 9, 0)], fixe = { g: null, eau: null }, vif = new T.Group(); sc.add(vif);
  let rd = null, og = null, u = 1, cle = '', essais = 0, attend = 0, travail = 0, arbres = 0, semis = 0, plants = null, enMarche = false, semeT = 0, masque = null, reseau = null; const betes = [], ois = [], nues = [], roule = [], nage = [], saute = [];
  const jeter = g => { g.traverse(m => { if (m.geometry && !geo.includes(m.geometry)) m.geometry.dispose(); m.material?.map?.dispose(); m.material?.dispose(); m.dispose?.(); }); g.parent?.remove(g); };
  const vider = () => { travail++; if (fixe.g) jeter(fixe.g); fixe.g = fixe.eau = masque = reseau = plants = null; arbres = 0; cle = ''; for (const l of [betes, ois, nues, roule, nage, saute]) { l.forEach(b => jeter(b.g)); l.length = 0; } };

  // Rivières IGN : leur tracé suit le courant
  const cours = (nom, b) => Cache.garder(`d:${nom}:${b}`, async () => { const r = await fetch(`${WFS}${nom}&PROPERTYNAME=geometrie,nature,persistance,sens_de_l_ecoulement,cpx_toponyme_de_cours_d_eau&BBOX=${b},urn:ogc:def:crs:OGC:1.3:CRS84`); if (!r.ok) throw new Error('IGN ' + r.status); return (await r.json()).features.map(f => [f.properties, f.geometry]); });
  const lignes = g => !g ? [] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
  // Demi-largeur d'une route à l'écran et décalage dû à la hauteur de l'eau quand la vue est penchée, en mètres
  const ouvre = { demi: { value: 6 }, decal: { value: new T.Vector2() } };
  async function rivieres(riv, m, k, R, h, souffler, large) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 256; const x = c.getContext('2d'); x.fillStyle = palette().eau; x.fillRect(0, 0, 32, 256); for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(${i % 3 ? '240,250,255' : '60,125,165'},${.2 + Math.random() * .4})`; x.fillRect(Math.random() * 30, Math.random() * 256, 2 + Math.random() * 3, 12 + Math.random() * 34); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; const V = [], U = [], I = [], loc = q => { const a = mc(q); return [(a.x - m.x) / k, (a.y - m.y) / k]; }, Q = [], C60 = 60, cases = new Map();
    for (const [q, g] of riv) { if (q.persistance !== 'Permanent' || /buse/.test(q.nature || '')) continue; const n = q.cpx_toponyme_de_cours_d_eau || '', w = !n || /uisseau|Goutte|Rupt/i.test(n) ? 3.5 : 9;
      for (let l0 of lignes(g)) { if (/inverse/i.test(q.sens_de_l_ecoulement || '')) l0 = [...l0].reverse(); const p = l0.map(loc); let l = [], d = 0;
        const clore = () => { if (l.length > 1) l.forEach((e, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], N = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = -(b[1] - a[1]) / N * w, oy = (b[0] - a[0]) / N * w; if (i) d += Math.hypot(e[0] - l[i - 1][0], e[1] - l[i - 1][1]); const pv = [e[0] + ox, e[2], e[1] + oy, e[0] - ox, e[2], e[1] - oy], pu = [0, -d / 190, 1, -d / 190];
          if (i) { const j = V.length / 3, o = l[i - 1], n = Q.length; V.push(...o.v, ...pv); U.push(...o.u, ...pu); I.push(j, j + 1, j + 2, j + 2, j + 1, j + 3); Q.push({ x: (o[0] + e[0]) / 2, y: (o[1] + e[1]) / 2, a: o, b: e, w, r: [] }); const c = Math.floor(Q[n].x / C60) + ',' + Math.floor(Q[n].y / C60); cases.has(c) ? cases.get(c).push(n) : cases.set(c, [n]); } e.v = pv; e.u = pu; }); l = []; };
        for (let i = 1; i < p.length; i++) { const a = p[i - 1], e = p[i], n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 24)); for (let j = i > 1 ? 1 : 0; j <= n; j++) { const X = a[0] + (e[0] - a[0]) * j / n, Y = a[1] + (e[1] - a[1]) * j / n, y = Math.hypot(X, Y) < R ? h(X, Y) : null; if (y == null || large(X, Y)) clore(); else l.push([X, Y, y + 4]); } }
        clore(); } }
    if (!I.length) return null;
    // Ponts : l'eau animée flotte au-dessus de la carte. Elle s'ouvre à la largeur des routes, chemins et voies ferrées qui la croisent
    const entre = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], n = x * x + y * y, t = n ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / n)) : 0; return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t); }, cote = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (const [couche, l] of [['routier_route', 0], ['routier_route_sup', 0], ['routier_chemin', .55], ['routier_chemin_sup', .55], ['ferre', .6]]) for (const f of carte.querySourceFeatures('ign', { sourceLayer: couche })) {
      const la = l || (/^(AUTOR|PRINC|REGIO)/.test(f.properties.symbo || '') ? 1.45 : 1); for (const t of lignes(f.geometry)) { const p = t.map(loc); for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L2 || Math.min(Math.hypot(...a), Math.hypot(...b)) > R + L2) continue; const vus = new Set();
        for (let d = 0, n = Math.ceil(L2 / C60); d <= n; d++) { const X = Math.floor((a[0] + (b[0] - a[0]) * d / n) / C60), Y = Math.floor((a[1] + (b[1] - a[1]) * d / n) / C60); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const c = X + u + ',' + (Y + v); if (vus.has(c)) continue; vus.add(c); for (const j of cases.get(c) || []) { const q = Q[j];
          const m = cote(a, b, q.a) * cote(a, b, q.b) < 0 && cote(q.a, q.b, a) * cote(q.a, q.b, b) < 0 ? 0 : Math.min(entre(q.a, a, b), entre(q.b, a, b), entre(a, q.a, q.b), entre(b, q.a, q.b)); if (m < q.w + 26) q.r.push([m + (la < 1 ? 8 : 0), a[0], a[1], b[0], b[1], la]); } } } } } if (!await souffler()) return null; }
    const S = [0, 1, 2, 3].map(() => new Float32Array(Q.length * 16).fill(1e5)), W = new Float32Array(Q.length * 16); Q.forEach((q, n) => { const vu = new Set(), l = q.r.sort((a, b) => a[0] - b[0]).filter(x => { const c = x.slice(1, 5).map(Math.round).join(); return !vu.has(c) && vu.add(c); }).slice(0, 4); l.forEach((x, i) => { for (let v = 0; v < 4; v++) { S[i].set(x.slice(1, 5), (n * 4 + v) * 4); W[(n * 4 + v) * 4 + i] = x[5]; } }); });
    const g = new T.BufferGeometry(); S.forEach((a, i) => g.setAttribute('pont' + i, new T.BufferAttribute(a, 4))); g.setAttribute('largeurs', new T.BufferAttribute(W, 4)); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const e = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, side: 2, polygonOffset: true, polygonOffsetFactor: -2 })); e.frustumCulled = false; e.material.onBeforeCompile = s => {
      s.uniforms.demi = ouvre.demi; s.uniforms.decal = ouvre.decal; const V4 = [0, 1, 2, 3];
      s.vertexShader = s.vertexShader.replace('void main() {', `${V4.map(i => `attribute vec4 pont${i}; varying highp vec4 vP${i};`).join('')} attribute vec4 largeurs; varying vec4 vL; varying highp vec2 vXY; void main() { ${V4.map(i => `vP${i} = pont${i};`).join('')} vL = largeurs; vXY = position.xz;`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', `${V4.map(i => `varying highp vec4 vP${i};`).join('')} varying vec4 vL; varying highp vec2 vXY; uniform highp float demi; uniform highp vec2 decal; highp float loin(highp vec2 p, highp vec4 s) { highp vec2 d = s.zw - s.xy; return length(p - s.xy - d * clamp(dot(p - s.xy, d) / max(dot(d, d), .01), 0., 1.)); } void main() { highp vec2 sol = vXY + decal; ${V4.map(i => `if (vL[${i}] > 0. && loin(sol, vP${i}) < demi * vL[${i}]) discard;`).join('')}`);
    }; e.userData.courant = { V, U, I, t, c: m.toLngLat().toArray() }; e.userData.tous = Q; e.userData.libres = Q.filter(q => !q.r.length && Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > 12); return e;
  }

  // Un nouveau semis seulement si la vue s'éloigne vraiment du dernier, change d'échelle, ou si une tuile de la zone vient d'arriver
  let der = null, neuves = false; carte.on('sourcedata', e => {
    if (e.sourceId !== 'ign' || !e.tile || !der || neuves) return; const t = e.tile.tileID?.canonical; if (!t) return; const n = 2 ** t.z, r = der.R * der.k; if (t.x / n < der.x + r && (t.x + 1) / n > der.x - r && t.y / n < der.y + r && (t.y + 1) / n > der.y - r) neuves = true;
  });
  // En suivi, la zone est centrée sur la position : un virage ne la déplace pas.
  // Sème par petites tranches : la carte reste fluide pendant le travail
  async function semer() {
    const zo = carte.getZoom(); if (!actif() || zo < 12) { if (fixe.g || betes.length) { vider(); carte.triggerRepaint(); } return; }
    const m = mc(carte.getCenter()), k = m.meterInMercatorCoordinateUnits(), de = z => z > 15.5 ? 24 : z > 14.6 ? 36 : z > 13.7 ? 56 : 88, pas = der && (de(zo + .12) === der.pas || de(zo - .12) === der.pas) ? der.pas : de(zo), R = pas * 54, av = !enMarche && carte.getPitch() > 25 ? R * .3 * k : 0, bg = carte.getBearing() * Math.PI / 180; m.x += Math.sin(bg) * av; m.y -= Math.cos(bg) * av; if (cle && der?.pas === pas && Math.hypot(m.x - der.x, m.y - der.y) / k < R * (enMarche ? .3 : .22) && !(neuves && carte.areTilesLoaded() && (!enMarche || performance.now() - semeT > 10000))) return; cle = 'x'; der = { pas, R, k, x: m.x, y: m.y }; neuves = false;
    const moi = ++travail; let t0 = performance.now(); const souffler = async () => { if (performance.now() - t0 < 6) return true; await new Promise(r => setTimeout(r)); t0 = performance.now(); return moi === travail; };
    // Masque dessiné avec les tuiles déjà chargées : rouge, type de forêt ; vert, ville ou eau
    const N = 540, e = N / (2 * R * k), x0 = m.x - R * k, y0 = m.y - R * k, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }), P = q => { const w = mc(q); return [(w.x - x0) * e, (w.y - y0) * e]; };
    const peindre = async (couche, coul) => { for (const f of carte.querySourceFeatures('ign', { sourceLayer: couche })) { const v = coul(f.properties.symbo); if (!v) continue; g.fillStyle = v; for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []) { g.beginPath(); for (const a of p) { a.forEach((q, i) => { const [X, Y] = P(q); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); } g.fill('evenodd'); } if (!await souffler()) return false; } return true; };
    if (!await peindre('bati_zone_surf', () => 'rgb(0,255,0)')) return;
    if (!await peindre('ocs_vegetation_surf', y => { const v = y === 'ZONE_FORET_FERMEE_CONI' ? 60 : y === 'ZONE_FORET_FERMEE_FEUIL' ? 120 : /BOISEE|MIXTE/.test(y) ? 180 : y === 'ZONE_FORET_OUVERTE' ? 240 : 0; return v && `rgb(${v},0,0)`; })) return;
    if (!await peindre('hydro_surf', () => 'rgb(0,255,0)') || !await peindre('bati_surf', y => !/CIMETIERE|NECROPOLE/.test(y) && 'rgb(0,255,0)')) return;
    // Villes : de près, l'IGN n'en donne plus le contour. Bâtiments et parkings, élargis de 45 m, le remplacent pour tenir les animaux à l'écart
    const cb = document.createElement('canvas'); cb.width = cb.height = N; const gb = cb.getContext('2d', { willReadFrequently: true }), bord = 45 * k * e; gb.fillStyle = gb.strokeStyle = '#fff'; gb.lineWidth = 2 * bord; gb.lineJoin = 'round';
    for (const couche of ['bati_zone_surf', 'bati_surf', 'routier_surf']) for (const f of carte.querySourceFeatures('ign', { sourceLayer: couche })) {
      for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []) {
        const l = p[0].map(P); if (couche === 'bati_zone_surf') { gb.beginPath(); l.forEach(([X, Y], i) => i ? gb.lineTo(X, Y) : gb.moveTo(X, Y)); gb.closePath(); gb.fill(); gb.stroke(); continue; }
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [X, Y] of l) { a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); } gb.fillRect(a - bord, b - bord, c - a + 2 * bord, d - b + 2 * bord);
      } if (!await souffler()) return; }
    const db = gb.getImageData(0, 0, N, N).data, ville = (x, y) => { const X = Math.floor((x - x0) * e), Y = Math.floor((y - y0) * e); return X < 0 || Y < 0 || X >= N || Y >= N || db[(Y * N + X) * 4 + 3] > 60; };
    // Pas d'arbre sur les parcours affichés : le tracé reste lisible en forêt
    g.strokeStyle = 'rgb(0,0,255)'; g.lineJoin = g.lineCap = 'round'; g.lineWidth = Math.max(2, (24 + pas * .35) * k * e); for (const r of tracés()) { g.beginPath(); r.p.pts.forEach((q, i) => { const [X, Y] = P(q); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); }
    const d = g.getImageData(0, 0, N, N).data, lire = (x, y) => { const X = Math.floor((x - x0) * e), Y = Math.floor((y - y0) * e); return X < 0 || Y < 0 || X >= N || Y >= N ? -1 : d[(Y * N + X) * 4 + 1] > 128 ? -1 : d[(Y * N + X) * 4 + 2] > 100 ? -1 : Math.round(d[(Y * N + X) * 4] / 60); };
    const A = [[], []], pu = pas * MAILLE; // maille fixe : un arbre reste au même endroit quand la carte bouge
    // Un arbre déjà posé garde sa place d'un semis à l'autre, sauf s'il tombe en plein sur un tracé ou un bâtiment
    const deja = plants?.pas === pas ? plants.l : null, garde = new Map(), plein = (x, y) => [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([a, b]) => lire(x + a * k, y + b * k) < 0);
    let sans = 0, vus = 0;
    for (let i = Math.floor(x0 / pu); i * pu < m.x + R * k; i++) { for (let j = Math.floor(y0 / pu); j * pu < m.y + R * k; j++) {
      const a = nb(i * 12.9898 + j * 78.233), b = nb(i * 39.346 + j * 11.135), x = (i + a) * pu, y = (j + b) * pu, cl = i + ',' + j, vieux = deja?.get(cl), t = lire(x, y); if ((vieux ? plein(x, y) : t <= 0 || (t === 4 && a < .6)) || Math.hypot(x - m.x, y - m.y) / k / R > .72 + nb(a * 91.7 + b) * .28) continue; vus++;
      const h = alt(new L.MercatorCoordinate(x, y)); if (h == null) { sans++; continue; } const o = vieux ? vieux[0] : t === 1 || (t > 2 && b < .55) ? 0 : 1, z = vieux && Math.abs(vieux[1] - h) < 2 ? vieux[1] : h; garde.set(cl, [o, z]); A[o].push([(x - m.x) / k, z, (y - m.y) / k, a]);
    } if (!await souffler()) return; }
    const lacs = await etangs(P, N, e, x0, y0, souffler), voies = lacs && await tisser(m, k, R, souffler); if (!voies) return;
    const co = m.toLngLat(), X = Math.round(co.lng / .04) * .04, Y = Math.round(co.lat / .03) * .03, l = [X - .075, Y - .052, X + .075, Y + .052].map(v => v.toFixed(3)).join(), riv = await cours('troncon_hydrographique', l).catch(() => []); if (moi !== travail) return; t0 = performance.now();
    const grp = new T.Group(), q = new T.Color(), pal = palette().arbres;
    A.forEach((l, n) => {
      if (!l.length) return; const mat = new T.MeshLambertMaterial({ flatShading: true }); mat.onBeforeCompile = q => { q.uniforms.vent = vent; q.uniforms.phase = phase; q.vertexShader = 'uniform float vent; uniform vec2 phase;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x+=sin(vent+phase.x+(instanceMatrix[3][0]*.01+instanceMatrix[3][2]*.013)*phase.y)*position.y*.045;'); };
      const I = new T.InstancedMesh(geo[n], mat, l.length); l.forEach(([x, h, y, r], i) => { const t = (.75 + r * .6) * (pas / 36) ** .5; O.position.set(x, h - 1, y); O.scale.set(t, t * EX * .85, t); O.rotation.set(0, r * 6, 0); O.updateMatrix(); I.setMatrixAt(i, O.matrix); I.setColorAt(i, q.set(pal[n]).offsetHSL((r - .5) * .04, 0, (r - .5) * .1)); }); I.frustumCulled = false; grp.add(I);
    });
    const eau = zo > 12.6 ? await rivieres(riv, m, k, R, (x, y) => alt(new L.MercatorCoordinate(m.x + x * k, m.y + y * k)), souffler, (x, y) => ROSE.filter(([a, b]) => lacs.eau(m.x + (x + a * 45) * k, m.y + (y + b * 45) * k)).length > 4) : null; if (moi !== travail) return; if (eau) grp.add(eau);
    if (fixe.g) jeter(fixe.g); fixe.g = grp; fixe.eau = eau; og = m; u = k; sc.add(grp); semis++; semeT = performance.now(); plants = { pas, l: garde }; phase.value.set((m.x * .01 + m.y * .013) / MAILLE % (2 * Math.PI), k / MAILLE); // même balancement d'un semis à l'autre
    arbres = A[0].length + A[1].length; masque = { lire, ville, R, lacs }; reseau = voies; roule.forEach(v => { v.fin = false; });
    hemi.intensity = palette().jour ? 2.1 : 1.9; so.intensity = palette().jour ? 1.6 : 1.1; peupler(zo); carte.triggerRepaint();
    // Relief ou forêts pas encore arrivés : on complète un peu plus tard
    if ((sans > vus * .05 || !vus) && essais++ < 10) { cle = ''; attend = performance.now() + 700; } else essais = 0;
  }

  const bo = (g, c, d, p) => { const m = new T.Mesh(new T.BoxGeometry(...d), new T.MeshLambertMaterial({ color: c })); m.position.set(...p); g.add(m); };
  // Un animal = un seul maillage coloré : bien moins de travail pour le téléphone que dix petites boîtes
  const fondre = g => {
    const P = [], N = [], C = [], I = [], k = new T.Vector3(); let n = 0;
    for (const m of g.children) { const q = m.geometry, p = q.attributes.position, o = q.attributes.normal, c = m.material.color; for (const i of q.index.array) I.push(i + n); for (let i = 0; i < p.count; i++) { k.fromBufferAttribute(p, i).add(m.position); P.push(k.x, k.y, k.z); N.push(o.getX(i), o.getY(i), o.getZ(i)); C.push(c.r, c.g, c.b); } n += p.count; q.dispose(); m.material.dispose(); }
    g.clear(); const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); q.setAttribute('color', new T.Float32BufferAttribute(C, 3)); q.setIndex(I); g.add(new T.Mesh(q, new T.MeshLambertMaterial({ vertexColors: true }))); return g;
  };
  // Lama : toison épaisse, long cou, oreilles dressées ; la robe varie
  const lama = () => {
    const g = new T.Group(), [c, p] = [['#efe4cf', '#d8c6a5'], ['#b98a58', '#8f6540'], ['#f7f3ea', '#cbbba3'], ['#6b4c38', '#4d3527']][Math.floor(Math.random() * 4)];
    bo(g, c, [19, 11, 11], [0, 16, 0]); for (const x of [-7, 7]) for (const z of [-3.4, 3.4]) { bo(g, c, [4, 5, 4], [x, 9, z]); bo(g, p, [2.6, 8, 2.6], [x, 4, z]); }
    bo(g, c, [6, 18, 6.5], [10.5, 26, 0]); bo(g, c, [8, 6.5, 6.5], [12.5, 37, 0]); bo(g, p, [4.5, 4, 5], [18, 36, 0]); bo(g, '#2b1f18', [1.4, 1.6, 7], [14.5, 38.5, 0]); for (const z of [-2.2, 2.2]) bo(g, c, [1.8, 6, 1.6], [10.5, 43, z]); bo(g, c, [4, 6, 4], [-11, 18, 0]);
    g.scale.setScalar(.85); return g;
  };
  // Lapin : plus gros que nature, sinon il serait invisible
  const lapin = () => {
    const g = new T.Group(), c = ['#a98a68', '#8b7560', '#d9cbb4', '#6f5c4c'][Math.floor(Math.random() * 4)];
    bo(g, c, [10, 7.5, 7], [0, 4.6, 0]); bo(g, c, [5, 5, 6.5], [-4, 3, 0]); bo(g, c, [6, 6, 5.6], [6.5, 9, 0]); bo(g, '#f7f3ea', [3.4, 3.4, 3.4], [-7, 5.5, 0]); for (const z of [-1.7, 1.7]) { bo(g, c, [1.8, 8, 1.7], [4.6, 15.5, z]); bo(g, '#e7b3a4', [.5, 6, .9], [5.7, 15.3, z]); bo(g, c, [4, 1.6, 2], [5, .8, z]); } bo(g, '#1c1512', [1.3, 1.3, 6.2], [7.4, 10, 0]);
    g.scale.setScalar(.75); return g;
  };
  // Chamois : robe brune, pattes noires, masque blanc et petites cornes en crochet ; un sur trois est un jeune
  const chamois = () => {
    const g = new T.Group(), c = '#8a6240', n = '#2c211b', jeune = Math.random() < .34;
    bo(g, c, [19, 9.5, 8.5], [0, 15, 0]); bo(g, '#4a3527', [18, 1.6, 3], [0, 20, 0]); bo(g, '#efe6d6', [2, 5, 5], [-9.8, 16, 0]); for (const x of [-7, 7]) for (const z of [-2.8, 2.8]) bo(g, n, [2.3, 11, 2.3], [x, 5.5, z]);
    bo(g, c, [5, 10, 5], [9.5, 22, 0]); bo(g, '#efe6d6', [8, 5.5, 5], [13.5, 28, 0]); bo(g, n, [6, 1.7, 5.4], [13, 28.6, 0]); for (const z of [-1.6, 1.6]) { bo(g, c, [1.6, 3, 1.4], [9.6, 31, z * 1.7]); if (!jeune) { bo(g, n, [1.2, 7, 1.2], [11.4, 34, z]); bo(g, n, [3, 1.2, 1.2], [10.2, 37.4, z]); } }
    g.scale.setScalar(jeune ? .62 : .9); return g;
  };
  const bete = t => { const g = fondre(t === 'lama' ? lama() : t === 'lapin' ? lapin() : t === 'chamois' ? chamois() : sauvage(t)); g.scale.multiplyScalar(.5); return g; }, PRE = { vache: 1, lama: 1, lapin: 1 }, PAS = { vache: 3, lama: 4, elan: 5, lapin: 9, chamois: 8 };
  const sauvage = t => { if (t === 'elan') return elan(); const g = new T.Group(), c = { vache: '#f4efe6', cerf: '#9a5b2c', sanglier: '#4a3b33' }[t], e = { vache: 9, cerf: 13, sanglier: 6 }[t]; bo(g, c, [22, 11, 10], [0, e + 5, 0]); for (const x of [-8, 8]) for (const z of [-3.5, 3.5]) bo(g, c, [2.6, e, 2.6], [x, e / 2, z]); if (t === 'cerf') { bo(g, c, [5, 13, 5], [11, e + 14, 0]); for (const z of [-4, 4]) bo(g, '#e0c9a0', [2, 12, 2], [12, e + 27, z]); } bo(g, c, [9, 7, 7], [t === 'cerf' ? 15 : 14, e + { vache: 9, cerf: 19, sanglier: 5 }[t], 0]); if (t === 'vache') bo(g, '#3a2a22', [9, 11.4, 10.4], [-3, e + 5, 0]); return g; };
  // Petit élan : hautes pattes claires, bosse au garrot, gros museau, bois en palette ; un sur trois est un jeune, sans bois
  const elan = () => {
    const g = new T.Group(), c = '#6a4630', f = '#543624', p = '#b7a48c', jeune = Math.random() < .34;
    bo(g, c, [23, 12, 10], [0, 20, 0]); bo(g, f, [10, 6, 9], [7, 27, 0]); for (const x of [-9, 9]) for (const z of [-3.5, 3.5]) bo(g, p, [2.6, 15, 2.6], [x, 7.5, z]);
    bo(g, c, [8, 8, 7], [14, 27, 0]); bo(g, c, [12, 7, 6.5], [21, 28, 0]); bo(g, f, [5, 7.5, 7], [28, 26, 0]); bo(g, f, [2.5, 6, 2], [16, 20, 0]); bo(g, f, [3, 3, 3], [-12.5, 22, 0]);
    for (const z of [-1, 1]) { bo(g, c, [2, 4, 2], [16.5, 33, z * 3]); if (jeune) continue; bo(g, '#d9c39a', [2.5, 2.5, 6], [18.5, 33, z * 6]); bo(g, '#d9c39a', [9, 2.5, 8], [18, 35, z * 12]); for (const x of [14.5, 18, 21.5]) bo(g, '#d9c39a', [1.8, 6, 1.8], [x, 38.5, z * 15]); }
    g.scale.setScalar(jeune ? .62 : .92); return g;
  };
  // Les animaux déjà proches restent, les autres laissent la place
  function peupler(zo) {
    const { lire, ville, R } = masque; for (let i = betes.length - 1; i >= 0; i--) if (Math.hypot(betes[i].x - og.x, betes[i].y - og.y) < R * u * .95 && ville(betes[i].x, betes[i].y)) { jeter(betes[i].g); betes.splice(i, 1); }
    const prox = b => Math.hypot(b.x - og.x, b.y - og.y) < R * u * 1.1; for (const l of [betes, ois, nues]) for (let i = l.length - 1; i >= 0; i--) if (!prox(l[i])) { jeter(l[i].g); l.splice(i, 1); }
    const h = (x, y) => alt(new L.MercatorCoordinate(x, y));
    for (const [t, n] of [['vache', 10], ['chamois', 8], ['cerf', 6], ['sanglier', 4], ['elan', 5], ['lama', 4], ['lapin', 9]]) for (let k = betes.filter(b => b.t === t).length, e = 0; k < n && e < 900; e++) {
      const x = og.x + (Math.random() - .5) * R * u * 1.8, y = og.y + (Math.random() - .5) * R * u * 1.8, v = 90 * u, f = [[v, 0], [-v, 0], [0, v], [0, -v]].map(([a, b]) => lire(x + a, y + b)); if (lire(x, y) !== 0 || ville(x, y) || f.includes(-1) || (t !== 'chamois' && !!PRE[t] === f.some(a => a > 0))) continue;
      const p = 30 * u, a = [h(x + p, y), h(x - p, y), h(x, y + p), h(x, y - p)]; if (a.includes(null)) continue;
      // Les vaches restent à plat, les chamois sur les pentes raides à partir de 700 m
      const pe = Math.hypot(a[0] - a[1], a[2] - a[3]) / 60 / EX; if (t === 'chamois' ? pe < .25 || pe > 1.1 || a[0] < 700 * EX : a[0] > 2000 * EX || pe > (t === 'vache' ? .07 : .22)) continue;
      // Les lapins vont par trois
      for (let i = 0; i < (t === 'lapin' ? 3 : t === 'chamois' ? 2 : 1); i++) { const g = bete(t), bx = x + (i ? (Math.random() - .5) * 26 * u : 0), by = y + (i ? (Math.random() - .5) * 26 * u : 0); if (i && (ville(bx, by) || lire(bx, by) < 0)) { jeter(g); continue; } vif.add(g); betes.push({ g, t, pe, x: bx, y: by, x0: bx, y0: by, a: Math.random() * 6.3, p: Math.random() * 8, v: PAS[t] || 7 }); k++; }
    }
    for (let f = ois.length ? 3 : 0; f < 3; f++) { const cx = og.x + (Math.random() - .5) * R * u, cy = og.y + (Math.random() - .5) * R * u, z = h(cx, cy); if (z == null) continue; const ra = 250 + Math.random() * 400; for (let i = 0; i < (f ? 6 : 1); i++) { const g = new T.Group(), al = [-1, 1].map(k => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute([10, 0, 0, -8, 0, 0, -4, 0, k * (f ? 26 : 42)], 3)); const m = new T.Mesh(q, new T.MeshBasicMaterial({ color: f ? '#22303a' : '#5b3a22', side: 2 })); g.add(m); return m; }); vif.add(g); const r = Math.ceil(i / 2); ois.push({ g, al, x: cx, y: cy, ra: ra + (i % 2 ? 1 : -1) * r * 26, d: r * 30 / ra, v: f ? .16 : .1, z: z + 330 + f * 50, s: f ? 9 : 2.5 }); } }
    if (palette().jour && zo < 13.6) for (let i = nues.length; i < 7; i++) { const g = new T.Group(), z = h(og.x, og.y) || 0; for (let j = 0; j < 5; j++) { const m = new T.Mesh(new T.IcosahedronGeometry(90 + Math.random() * 70, 1), new T.MeshLambertMaterial({ color: '#fff', transparent: true, opacity: .78, flatShading: true })); m.position.set(j * 115 - 230, (j % 2) * 35, Math.random() * 120 - 60); m.scale.y = .5; g.add(m); } vif.add(g); nues.push({ g, x: og.x + (Math.random() - .5) * R * u * 2, y: og.y + (Math.random() - .5) * R * u * 2, z: z + 1000 + (i % 3) * 160, v: 16 + i * 2 }); }
  }
  // ---------- Voitures, trains, canards et poissons ----------
  const CASE = 60, parcourir = (rs, x, y, f) => { const X = Math.floor(x / rs.c), Y = Math.floor(y / rs.c); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of rs.cases.get(X + i + ',' + (Y + j)) || []) f(s); };
  // Routes goudronnées et voies ferrées des tuiles déjà chargées, découpées en segments rangés par case
  async function tisser(m, k, R, souffler) {
    const res = {}; for (const [nom, couches] of [['route', ['routier_route', 'routier_route_sup']], ['rail', ['ferre', 'ferre_sup']]]) {
      const S = [], cases = new Map(), c = CASE * k; let n = 0; for (const couche of couches) for (const f of carte.querySourceFeatures('ign', { sourceLayer: couche })) {
        const y = f.properties.symbo || ''; if (nom === 'rail' ? /SERVICE|NON_|DESAF|FUNI|TELE/.test(y) : /NON_REVETUE|PIET|RESTREINT|CYCL|CONSTR/.test(y)) continue; const po = nom === 'rail' ? 1 : /^AUTO/.test(y) ? 5 : /^PRINC/.test(y) ? 4 : /^REGIO/.test(y) ? 3 : /^LOCALE/.test(y) ? 1.5 : .5;
        for (const l of lignes(f.geometry)) { const p = l.map(q => { const a = mc(q); return [a.x, a.y]; }), id = n++; for (let i = 1; i < p.length; i++) {
          const a = p[i - 1], b = p[i], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L2 || Math.hypot((a[0] + b[0]) / 2 - m.x, (a[1] + b[1]) / 2 - m.y) > R * k * 1.4 + L2) continue; const s = { p, id, i, a, b, l: L2, po }, vu = new Set(); S.push(s);
          for (let d = 0, t = Math.ceil(L2 / c * 2); d <= t; d++) { const q = Math.floor((a[0] + (b[0] - a[0]) * d / t) / c) + ',' + Math.floor((a[1] + (b[1] - a[1]) * d / t) / c); if (vu.has(q)) continue; vu.add(q); cases.has(q) ? cases.get(q).push(s) : cases.set(q, [s]); } } }
        if (!await souffler()) return null; }
      res[nom] = { S, cases, c }; }
    return res;
  }
  // Points d'eau assez larges pour des canards
  async function etangs(P, N, e, x0, y0, souffler) {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); let un = false; g.fillStyle = '#fff';
    for (const f of carte.querySourceFeatures('ign', { sourceLayer: 'hydro_surf' })) { if (/INTERM|GLAC|NEVE|MARAIS/.test(f.properties.symbo || '')) continue; un = true; for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []) { g.beginPath(); for (const a of p) { a.forEach((q, i) => { const [X, Y] = P(q); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); } g.fill('evenodd'); } if (!await souffler()) return null; }
    if (!un) return { l: [], eau: () => false }; const d = g.getImageData(0, 0, N, N).data, o = (X, Y) => X >= 0 && Y >= 0 && X < N && Y < N && d[(Y * N + X) * 4 + 3] > 200, l = [];
    for (let Y = 1; Y < N - 1; Y++) for (let X = 1; X < N - 1; X++) if (o(X, Y) && o(X - 1, Y) && o(X + 1, Y) && o(X, Y - 1) && o(X, Y + 1)) l.push([x0 + (X + .5) / e, y0 + (Y + .5) / e]);
    return { l, eau: (x, y) => o(Math.floor((x - x0) * e), Math.floor((y - y0) * e)) };
  }
  const ROSE = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]); // pas de courant dessiné en travers d'un lac
  const ecart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // La suite d'un trajet au bout d'un tronçon : tout droit le plus souvent, parfois en tournant ; un train ne tourne pas
  function suite(v) {
    const n = v.ch.length, q = v.ch[n - 1], o = v.ch[n - 2], cap = Math.atan2(q.y - o.y, q.x - o.x), C = [], rs = reseau[v.rail ? 'rail' : 'route']; if (Math.hypot(q.x - og.x, q.y - og.y) > masque.R * u * 1.3) return false;
    parcourir(rs, q.x, q.y, s => { if (s.id === v.id) return; const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((q.x - s.a[0]) * dx + (q.y - s.a[1]) * dy) / (s.l * s.l))), x = s.a[0] + dx * t, y = s.a[1] + dy * t; if (Math.hypot(x - q.x, y - q.y) > 7 * u) return;
      for (const e of [1, -1]) { const a = ecart(Math.atan2(dy * e, dx * e), cap); if (a > (v.rail ? .5 : 1.8)) continue; const bout = s.p[e > 0 ? s.p.length - 1 : 0]; if (Math.hypot(bout[0] - x, bout[1] - y) < 4 * u) continue; C.push({ s, e, x, y, po: v.rail ? Math.exp(-a * 60) : s.po * Math.exp(-a * 1.6) }); } });
    if (!C.length) return false; let r = Math.random() * C.reduce((a, c) => a + c.po, 0), c = C[0]; for (const k of C) if ((r -= k.po) <= 0) { c = k; break; } prolonger(v, c.s, c.e, c.x, c.y); return true;
  }
  function prolonger(v, s, e, x, y) {
    const mettre = (x, y) => { const q = v.ch[v.ch.length - 1], d = q ? Math.hypot(x - q.x, y - q.y) / u : 0; if (!q || d > .5) v.ch.push({ x, y, d: q ? q.d + d : 0 }); };
    v.id = s.id; v.po = s.po; mettre(x, y); for (let i = e > 0 ? s.i : s.i - 1; i >= 0 && i < s.p.length; i += e) mettre(...s.p[i]);
  }
  const ou = (v, d) => { const c = v.ch; let i = 1; while (i < c.length - 1 && c[i].d < d) i++; const a = c[i - 1], b = c[i], t = (d - a.d) / (b.d - a.d || 1); return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]; };
  const auto = () => { const g = new T.Group(), c = ['#d8402f', '#2f6fc4', '#f3f3ef', '#e9b52c', '#3b4148', '#3f9a6b'][Math.floor(Math.random() * 6)]; bo(g, c, [15, 3.6, 7], [0, 3.6, 0]); bo(g, '#26323a', [8, 3.2, 6.2], [-1, 6.8, 0]); bo(g, c, [7, .7, 6.4], [-1, 8.6, 0]); for (const x of [-4.8, 4.8]) bo(g, '#17191b', [3.2, 3, 7.6], [x, 1.6, 0]); bo(g, '#fff2b8', [.5, 1.2, 6], [7.5, 4.2, 0]); bo(g, '#8e1712', [.5, 1.2, 6], [-7.5, 4.2, 0]); return fondre(g); };
  const wagon = (i, n) => { const g = new T.Group(), b = i === 0 || i === n - 1, s = i ? -1 : 1; bo(g, '#2a3036', [21, 2, 5.4], [0, 1.4, 0]); bo(g, '#eef1f2', [22, 6.4, 6.8], [0, 5.4, 0]); bo(g, '#1f4f8f', [22.2, 1.7, 7], [0, 3.6, 0]); bo(g, '#1d272e', [b ? 14 : 19, 2.1, 7.1], [b ? -2 * s : 0, 6.6, 0]); bo(g, '#b9c2c7', [20, .8, 5.6], [0, 9, 0]); if (b) { bo(g, '#e4572e', [2.4, 6.6, 7.05], [9.8 * s, 5.4, 0]); bo(g, '#1d272e', [.6, 2.4, 5.4], [11.2 * s, 7, 0]); } return fondre(g); };
  const canard = petit => { const g = new T.Group(), [c, t] = petit ? ['#f0cf4a', '#f0cf4a'] : Math.random() < .5 ? ['#a9a59b', '#1f7a4c'] : ['#9a7449', '#8a6640']; bo(g, c, [10, 4, 6], [0, 2, 0]); bo(g, c, [3, 2.6, 4], [-5.6, 4, 0]); bo(g, t === '#1f7a4c' ? '#6b4128' : c, [3, 4, 4.6], [4.6, 3, 0]); bo(g, t, [4, 4.6, 4], [5.6, 7, 0]); bo(g, '#f0962e', [2.8, 1.2, 2.6], [9, 6.6, 0]); g.scale.setScalar(petit ? .36 : .62); return fondre(g); };
  const tri = (c, P) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P, 3)); return new T.Mesh(q, new T.MeshBasicMaterial({ color: c, side: 2 })); };
  const queue = c => tri(c, [0, 0, 0, -6, 7, 0, -2.6, 2.2, 0, 0, 0, 0, -2.6, 2.2, 0, -7, 1, 0]);
  const poisson = () => { const g = new T.Group(), c = ['#e2793f', '#8fa9b5', '#c9924e'][Math.floor(Math.random() * 3)], n = new T.Mesh(new T.OctahedronGeometry(1), new T.MeshLambertMaterial({ color: c, flatShading: true })); n.scale.set(7.5, 2.9, 2.2); const q = tri(c, [-5.5, 0, 0, -11, 4.2, 0, -9, 0, 0, -5.5, 0, 0, -9, 0, 0, -11, -4.2, 0]), d = tri(c, [2, 2, 0, -3, 5, 0, -3, 1.6, 0]); g.add(n, q, d); return g; };
  const rond = () => { const m = new T.Mesh(new T.RingGeometry(.82, 1, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#f2fbff', transparent: true, side: 2, depthWrite: false })); return m; };
  let arrive = 0, gare = 0, peche = 0;
  // Le petit monde vit là où l'on regarde : quelques véhicules dans la vue, jamais toute la région
  function animerVie(t, dt, rel) {
    const z = carte.getZoom(), px = 40075016.7 * Math.cos(carte.getCenter().lat * Math.PI / 180) / 512 / 2 ** z, ech = Math.max(1, Math.min(1.9, px / 1.2)), cv = carte.getCanvas(), c = mc(carte.getCenter()), r = Math.min(masque.R, px * Math.hypot(cv.clientWidth, cv.clientHeight) * .62), pres = (x, y, k = 1) => Math.hypot(x - c.x, y - c.y) < r * k * u, h = (x, y) => alt(new L.MercatorCoordinate(x, y)), ote = (l, i) => { jeter(l[i].g); l.splice(i, 1); };
    const voir = z > 13; if (!voir) while (roule.length) ote(roule, 0);
    if (voir && reseau && t > arrive) { arrive = t + 260; for (const [nom, max, long, rail] of [['route', 12, 260, false], ['rail', 1, 700, true]]) { if (rail && t < gare) continue;
      const S = reseau[nom].S.filter(s => pres((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2)), tot = S.reduce((a, s) => a + s.l / u, 0); if (!S.length || roule.filter(v => v.rail === rail && !v.fin).length >= Math.min(max, Math.ceil(tot / long))) continue;
      let q = Math.random() * S.reduce((a, s) => a + s.l * s.po, 0), s = S[0]; for (const e of S) if ((q -= e.l * e.po) <= 0) { s = e; break; } let e = Math.random() < .5 ? 1 : -1;
      // Chaussées séparées : on roule à droite, l'autre sens est donc à gauche
      if (s.po >= 3) { const x = (s.a[0] + s.b[0]) / 2, y = (s.a[1] + s.b[1]) / 2, dx = (s.b[0] - s.a[0]) / s.l, dy = (s.b[1] - s.a[1]) / s.l; let g = 0, d = 0; parcourir(reseau[nom], x, y, o => { if (o.id === s.id || o.po !== s.po) return; const ox = (o.b[0] - o.a[0]) / o.l, oy = (o.b[1] - o.a[1]) / o.l; if (Math.abs(ox * dx + oy * dy) < .94) return; const k = (x - o.a[0]) * ox + (y - o.a[1]) * oy; if (k < 0 || k > o.l) return; const l = (dx * (o.a[1] + oy * k - y) - dy * (o.a[0] + ox * k - x)) / u; if (Math.abs(l) > 5 && Math.abs(l) < 45) l > 0 ? d++ : g++; }); if (g !== d) e = g > d ? 1 : -1; }
      const n = rail ? 3 + Math.floor(Math.random() * 3) : 1, v = { rail, n, ch: [], fin: false, g: new T.Group(), d: 0, t0: 0, vit: rail ? 30 : 0 }, k = Math.random(); prolonger(v, s, e, s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k); if (v.ch.length < 2) continue;
      for (let i = 0; i < n; i++) { const w = rail ? wagon(i, n) : auto(); w.rotation.order = 'YZX'; w.visible = false; v.g.add(w); } vif.add(v.g); roule.push(v); } }
    const lg = z < 13 ? 3.5 : 3.5 * (15 / 3.5) ** ((Math.min(z, 17) - 13) / 4);
    for (let i = roule.length - 1; i >= 0; i--) { const v = roule[i], T2 = (v.rail ? 11 : 7.5) * ech, pasW = 23.4 * ech, arriere = v.n * pasW + T2; if (!v.rail) { const w = v.po >= 4 ? 27 : v.po >= 3 ? 21 : v.po > 1 ? 15 : 9; v.vit += (w - v.vit) * Math.min(1, dt); if (!v.t0) v.vit = w; } v.d += v.vit * dt; v.t0 += dt;
      let b = 0; while (!v.fin && v.ch[v.ch.length - 1].d < v.d + T2 + 5 && b++ < 6) if (!suite(v)) v.fin = true; while (v.ch.length > 2 && v.ch[1].d < v.d - arriere) v.ch.shift(); const D0 = v.ch[0].d, D1 = v.ch[v.ch.length - 1].d, tete = ou(v, Math.min(v.d, D1));
      if (v.d - arriere > D1 || !pres(...tete, 1.7) || (!v.rail && v.fin && v.d > D1)) { if (v.rail) gare = t + 4000 + Math.random() * 9000; ote(roule, i); continue; }
      v.g.children.forEach((w, j) => { const d = v.d - j * pasW, A = d + T2 * .7, B = d - T2 * .7, s = Math.min(1, v.rail ? (d - D0 + T2) / T2 : v.t0 * 2, v.fin ? (D1 - d + T2) / T2 : 1); if (d < D0 || d > D1 || s < .05) { w.visible = false; return; }
        const a = ou(v, Math.min(A, D1)), b = ou(v, Math.max(B, D0)), za = h(...a), zb = h(...b); if (za == null || zb == null) { w.visible = false; return; } const L2 = Math.hypot(a[0] - b[0], a[1] - b[1]) / u; if (L2 < 1) return; const cap = Math.atan2(a[1] - b[1], a[0] - b[0]), o = v.rail ? 0 : lg * px * .2; w.visible = true; w.scale.setScalar(ech * s);
        rel(w, (a[0] + b[0]) / 2 - Math.sin(cap) * o * u, (a[1] + b[1]) / 2 + Math.cos(cap) * o * u, (za + zb) / 2 + .6); w.rotation.y = -cap; w.rotation.z = Math.atan2(za - zb, L2); }); }
    // Canards : une famille par coin d'eau, qui tourne sans jamais toucher la rive
    const lacs = masque.lacs; for (let i = nage.length - 1; i >= 0; i--) if (!pres(nage[i].x, nage[i].y, 2) || !lacs.eau(nage[i].x, nage[i].y)) ote(nage, i);
    if (z > 13 && lacs.l.length && nage.filter(n => n.chef === n).length < 4 && (animerVie.c = (animerVie.c || 0) + 1) % 12 === 0) for (let e = 0; e < 30; e++) { const [x, y] = lacs.l[Math.floor(Math.random() * lacs.l.length)]; if (!pres(x, y, 1.1) || nage.some(n => Math.hypot(n.x - x, n.y - y) < 60 * u)) continue; const a = Math.random() * 6.3; let chef = null; for (let j = 0, n = 2 + Math.floor(Math.random() * 4); j < n; j++) { const g = canard(j > 1); g.userData.e = g.scale.x; vif.add(g); const b = { g, x, y, a, j, p: Math.random() * 6 }; chef ||= b; b.chef = chef; nage.push(b); } break; }
    for (const n of nage) { n.g.visible = z > 13; const c = n.chef; if (n === c) { n.p -= dt; if (n.p < 0) { n.p = 4 + Math.random() * 6; n.va = (Math.random() - .5) * .5; } n.a += (n.va || 0) * dt; const l = 14 * ech * u; if (!lacs.eau(n.x + Math.cos(n.a) * l, n.y + Math.sin(n.a) * l)) n.a += 1.6 * dt * (n.va < 0 ? -1 : 1); const x = n.x + Math.cos(n.a) * 2.4 * dt * u, y = n.y + Math.sin(n.a) * 2.4 * dt * u; if (lacs.eau(x, y)) { n.x = x; n.y = y; } }
      else { const k = (n.j === 1 ? 9 : 9 + (n.j - 1) * 5.5) * ech * u, x = c.x - Math.cos(c.a) * k + Math.cos(c.a + 1.57) * (n.j % 2 ? 2.5 : -2.5) * ech * u, y = c.y - Math.sin(c.a) * k + Math.sin(c.a + 1.57) * (n.j % 2 ? 2.5 : -2.5) * ech * u, f = n.la ? Math.min(1, dt * 1.5) : 1; n.la = 1; const X = n.x + (x - n.x) * f, Y = n.y + (y - n.y) * f; if (lacs.eau(X, Y)) { n.x = X; n.y = Y; } n.a = c.a; }
      n.z = h(n.x, n.y) ?? n.z ?? 0; n.g.scale.setScalar(n.g.userData.e * ech); if (!(n.vu > t)) { n.vu = t + 700; const X = (n.x - og.x) / u, Y = (n.y - og.y) / u; n.sur = (fixe.eau?.userData.tous || []).some(q => Math.hypot(q.x - X, q.y - Y) < q.w + 14) ? 4.2 : .4; } n.haut = (n.haut ?? n.sur) + (n.sur - (n.haut ?? n.sur)) * Math.min(1, dt * 2); rel(n.g, n.x, n.y, n.z + n.haut + Math.sin(t / 420 + n.j) * .35); n.g.rotation.y = -n.a; }
    // Poissons : un saut en cloche avec deux ronds dans l'eau, ou la queue seule qui remonte le courant
    const Q = fixe.eau?.userData.libres || []; if (z > 13.4 && Q.length && saute.length < 4 && t > peche) { peche = t + 500 + Math.random() * 1700; for (let e = 0; e < 40; e++) { const q = Q[Math.floor(Math.random() * Q.length)], x = og.x + q.x * u, y = og.y + q.y * u; if (!pres(x, y, .8) || (q.w < 5 && Math.random() < .6)) continue;
      const bond = Math.random() < .55, g = new T.Group(), cap = Math.atan2(q.a[1] - q.b[1], q.a[0] - q.b[0]); g.add(bond ? poisson() : queue(['#c9652f', '#4d6f7d'][Math.floor(Math.random() * 2)]), rond(), rond()); vif.add(g); saute.push({ g, bond, x, y, a: cap, z: q.a[2], t: 0, d: bond ? 1.5 : 5, l: Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), e: q.w < 5 ? .6 : 1 }); break; } }
    for (let i = saute.length - 1; i >= 0; i--) { const s = saute[i]; s.t += dt; if (s.t > s.d + .8) { ote(saute, i); continue; } const k = Math.min(1, s.t / s.d), [f, r1, r2] = s.g.children, E = ech * s.e; rel(s.g, s.x, s.y, s.z + .3); s.g.rotation.y = -s.a; const onde = (m, t0, x) => { const q = (s.t - t0) / .8; m.visible = q > 0 && q < 1; if (m.visible) { m.position.set(x, 0, 0); m.scale.setScalar((1.5 + q * 7) * E); m.material.opacity = .85 * (1 - q); } };
      if (s.bond) { const A = 9 * E; f.visible = s.t < s.d; f.scale.setScalar(E * .6); f.position.set(-A + 2 * A * k, 15 * E * 4 * k * (1 - k) - 2, 0); f.rotation.z = Math.atan2(60 * (1 - 2 * k), 34); f.children[1].rotation.y = Math.sin(t / 60) * .4; onde(r1, 0, -A); onde(r2, s.d - .1, A); }
      else { const X = -s.l * .4 + s.l * .8 * k; f.visible = s.t < s.d; f.scale.setScalar(E * .75); f.position.set(X, -7 * E * (1 - Math.min(1, s.t * 1.5, Math.max(0, (s.d - s.t) * 1.5))), 0); f.rotation.y = Math.sin(t / 130) * .55; onde(r1, .3, -s.l * .4); onde(r2, s.d - .3, s.l * .4); } }
  }
  let dernier = 0, occupe = false;
  return {
    get betes() { return betes.length; }, get enVille() { return masque ? betes.filter(b => Math.hypot(b.x - og.x, b.y - og.y) < masque.R * u * .95 && masque.ville(b.x, b.y)).length : null; }, get arbres() { return arbres; }, get semis() { return semis; }, get places() { const l = [], M = new T.Matrix4(); fixe.g?.children.filter(c => c.isInstancedMesh).forEach((c, n) => { for (let i = 0; i < c.count; i++) { c.getMatrixAt(i, M); const e = M.elements; l.push([n, (og.x + e[12] * u) / MAILLE, e[13], (og.y + e[14] * u) / MAILLE, e[0]]); } }); return { u: MAILLE, l }; }, get courant() { return fixe.eau?.userData.courant || null; },
    refaire: () => { travail++; cle = ''; essais = 0; if (!actif()) vider(); else if (fixe.g) attend = 0; },
    // Avance le mouvement ; rend vrai s'il faut redessiner
    animer(t, dt, fige) {
      enMarche = fige;
      if (!occupe && t - dernier > 300 && t > attend) { dernier = t; occupe = true; semer().catch(e => console.warn(e)).finally(() => { occupe = false; }); }
      if (fige && roule.length + saute.length) { for (const l of [roule, saute]) { l.forEach(v => jeter(v.g)); l.length = 0; } carte.triggerRepaint(); } // en suivi, rien ne doit distraire du tracé
      if (!fixe.g || !og || calme || fige) return false;
      vent.value += dt * 1.6; if (fixe.eau) { const m = fixe.eau.material.map; m.offset.y = (m.offset.y + dt * .28) % 1; } const rel = (g, x, y, z) => g.position.set((x - og.x) / u, z, (y - og.y) / u), loin = carte.getZoom() < 12.6;
      for (const b of betes) { b.g.visible = !loin; b.p -= dt; if (b.p < -4) { b.p = 3 + Math.random() * 7; b.a = Math.hypot(b.x - b.x0, b.y - b.y0) > 60 * u ? Math.atan2(b.y0 - b.y, b.x0 - b.x) : Math.random() * 6.3; } if (b.p < 0 && masque.ville(b.x + Math.cos(b.a) * 12 * u, b.y + Math.sin(b.a) * 12 * u)) b.a = Math.atan2(b.y0 - b.y, b.x0 - b.x), b.p = 2; if (b.p < 0) { b.x += Math.cos(b.a) * b.v * dt * u; b.y += Math.sin(b.a) * b.v * dt * u; } b.z = alt(new L.MercatorCoordinate(b.x, b.y)) ?? b.z ?? 0; rel(b.g, b.x, b.y, b.z + (b.p < 0 ? Math.abs(Math.sin(t / (b.t === 'lapin' ? 120 : 160))) * (b.t === 'lapin' ? 2.5 : b.t === 'chamois' ? 1.8 : .75) : 0)); b.g.rotation.y = -b.a; }
      for (const o of ois) { const a = t / 1000 * o.v - o.d; rel(o.g, o.x + Math.cos(a) * o.ra * u, o.y + Math.sin(a) * o.ra * u, o.z + Math.sin(a * 3) * 25); o.g.rotation.y = -a - Math.PI / 2; const k = Math.sin(t / 1000 * o.s + o.d * 9) * .5 + .12; o.al[0].rotation.x = k; o.al[1].rotation.x = -k; }
      for (const n of nues) { n.x += dt * n.v * u; if (n.x > og.x + masque.R * u) n.x -= 2 * masque.R * u; rel(n.g, n.x, n.y, n.z); n.g.visible = ciel() && carte.getPitch() > 15 && carte.getZoom() < 13.8; }
      animerVie(t, Math.min(dt, .1), rel); return true;
    },
    get especes() { const r = {}; for (const b of betes) (r[b.t] ||= []).push([+b.pe.toFixed(2), Math.round(b.z / EX)]); return r; },
    get chamois() { const b = betes.find(b => b.t === 'chamois'); return b && new L.MercatorCoordinate(b.x, b.y).toLngLat().toArray(); },
    get vie() { const p = b => new L.MercatorCoordinate(b.x, b.y).toLngLat().toArray(); return { autos: roule.filter(v => !v.rail).map(v => p(Object.fromEntries(['x', 'y'].map((c, i) => [c, ou(v, v.d)[i]])))), trains: roule.filter(v => v.rail).map(v => ({ n: v.n, vus: v.g.children.filter(w => w.visible).length, p: p(Object.fromEntries(['x', 'y'].map((c, i) => [c, ou(v, v.d)[i]]))) })), canards: nage.map(p), aSec: nage.filter(n => !masque.lacs.eau(n.x, n.y)).length, poissons: saute.map(s => [s.bond, ...p(s)]) }; },
    couche: {
      id: 'decor', type: 'custom', renderingMode: '3d',
      onAdd(m, gl) { rd = rendu(m, gl); },
      render(gl, a) { if (!fixe.g || !og) return;
        const z = carte.getZoom(), px = 40075016.7 * Math.cos(carte.getCenter().lat * Math.PI / 180) / 512 / 2 ** z, lg = z < 13 ? 3.5 : 3.5 * (15 / 3.5) ** ((Math.min(z, 17) - 13) / 4), h = 4 * Math.tan(Math.min(75, carte.getPitch()) * Math.PI / 180), b = carte.getBearing() * Math.PI / 180; ouvre.demi.value = Math.max(lg / 2 + 1.6, 5.5) * px; ouvre.decal.value.set(Math.sin(b) * h, -Math.cos(b) * h);
        cam.projectionMatrix = new T.Matrix4().fromArray(a.defaultProjectionData.mainMatrix).multiply(new T.Matrix4().makeTranslation(og.x, og.y, 0).scale(new T.Vector3(u, u, u)).multiply(new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1))); rd.resetState(); rd.render(sc, cam); rd.resetState(); },
    },
  };
}
self.Scene3D = { creer };
