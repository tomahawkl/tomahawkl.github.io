// Essai : carte continue de la France (tuiles vectorielles IGN), relief 3D, arbres et maisons au zoom.
import * as L from '../vendor/maplibre/maplibre-gl.mjs';
const T = self.THREE, V = id => document.getElementById(id), EX = 1.35;
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const REG = lire('trail-reglages', {}), depart = REG.centre || [6.9497, 48.2889];

const P = {
  nature: { fond: '#dbe0c2', bois: ['#5b7f65', '#82a276', '#6e8f6c', '#a9bf94'], lande: '#c3c795', eau: '#5fa0c0', bati: '#d9c4ae', sable: '#e6dcc0', roche: '#cfcabb', sentier: '#b0834f', chemin: '#c9a873', blanc: '#efe2c2', route: '#fffdf8', gros: '#ffe3a1', bord: '#b3ac9b', courbe: '#8a7a52', opC: 0, mur: '#e9dccb', txt: '#1d2b25', halo: '#ffffffd9', ciel: '#bfdcea', brume: '#e4eeee', ombre: '#3b4a3a', lum: '#fff8e0', arbres: ['#3a6a50', '#7a9f64'], hist: '#6b3fc4' },
  topo: { fond: '#f6f2e6', bois: ['#bcd3a6', '#cbdeb5', '#c3d8ad', '#d9e6c6'], lande: '#e5e6c2', eau: '#7fbce0', bati: '#eadfce', sable: '#f3ead0', roche: '#dedad0', sentier: '#9a5f2c', chemin: '#ad7743', blanc: '#f7ecd2', route: '#ffffff', gros: '#ffd98a', bord: '#857d70', courbe: '#b4793f', opC: .5, mur: '#d8c8b4', txt: '#1b2a3a', halo: '#ffffffe6', ciel: '#cfe3ee', brume: '#f2f5f3', ombre: '#6b5c45', lum: '#ffffff', arbres: ['#86ad79', '#a5c48d'], hist: '#6b3fc4' },
  nuit: { fond: '#3e4a4e', bois: ['#2a4242', '#34504b', '#2f4847', '#40584f'], lande: '#47534f', eau: '#2f7096', bati: '#4a565b', sable: '#565f5c', roche: '#525c60', sentier: '#8d9a90', chemin: '#8d9a94', blanc: '#9aa6a2', route: '#aab4b3', gros: '#d1b778', bord: '#1d2629', courbe: '#93a39d', opC: .16, mur: '#6b787e', txt: '#ffffff', halo: '#10181dd9', ciel: '#131c22', brume: '#1c272e', ombre: '#0a1013', lum: '#8fa3ab', arbres: ['#28504a', '#3b6555'], hist: '#c4a6ff' },
};
P.satellite = { ...P.nuit, photo: 1, ciel: '#bcd8e8', brume: '#dbe8ec', ombre: '#1c241c', lum: '#ffffff', arbres: null };

const s = ['get', 'symbo'], dans = (...l) => ['match', s, l, true, false], z = (...l) => ['interpolate', ['exponential', 1.5], ['zoom'], ...l];
const classe = ['slice', s, 0, 5];
function style(nom) {
  const c = P[nom], C = [], ajout = (id, couche, type, paint, o = {}) => C.push({ id, source: 'ign', 'source-layer': couche, type, paint, ...o });
  C.push({ id: 'fond', type: 'background', paint: { 'background-color': c.fond } });
  if (c.photo) C.push({ id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-brightness-min': .06 } });
  else {
    ajout('sol', 'ocs_nature_sol_surf', 'fill', { 'fill-color': ['match', s, ['ZONE_ROCHEUSE', 'ZONE_ROCHER_HYDRO', 'ZONE_GLACIER'], c.roche, c.sable] });
    ajout('bois', 'ocs_vegetation_surf', 'fill', { 'fill-color': ['match', s, 'ZONE_FORET_FERMEE_CONI', c.bois[0], 'ZONE_FORET_FERMEE_FEUIL', c.bois[1], ['ZONE_BOISEE', 'ZONE_FORET_FERMEE_MIXTE'], c.bois[2], 'ZONE_FORET_OUVERTE', c.bois[3], c.lande], 'fill-opacity': .85 });
    ajout('ville', 'bati_zone_surf', 'fill', { 'fill-color': c.bati, 'fill-opacity': .75 });
    C.push({ id: 'ombrage', type: 'hillshade', source: 'pente', paint: { 'hillshade-exaggeration': .42, 'hillshade-shadow-color': c.ombre, 'hillshade-highlight-color': c.lum, 'hillshade-accent-color': c.ombre } });
    ajout('eau', 'hydro_surf', 'fill', { 'fill-color': c.eau });
    ajout('riv', 'hydro_reseau', 'line', { 'line-color': c.eau, 'line-width': z(7, .4, 12, ['match', s, ['COURS_D_EAU_LAR', 'COURS_D_EAU_MOY'], 2, .8], 17, ['match', s, ['COURS_D_EAU_LAR', 'COURS_D_EAU_MOY'], 9, 3.5]) }, { layout: { 'line-cap': 'round', 'line-join': 'round' } });
    if (c.opC) ajout('courbes', 'oro_courbe', 'line', { 'line-color': c.courbe, 'line-opacity': c.opC, 'line-width': ['match', ['slice', s, 0, 9], 'CNV_MAITR', 1.1, .55] }, { minzoom: 12 });
    const large = z(5, ['match', classe, 'AUTOR', 1, 'PRINC', .5, 0], 9, ['match', classe, 'AUTOR', 2.4, 'PRINC', 1.7, 'REGIO', 1, .3], 13, ['match', classe, 'AUTOR', 5, 'PRINC', 4, 'REGIO', 3, 'LOCAL', 2.4, 1.6], 17, ['match', classe, 'AUTOR', 20, 'PRINC', 16, 'REGIO', 14, 'LOCAL', 12, 'NON_R', 6, 9]);
    const bord = z(5, 0, 11, ['match', classe, ['AUTOR', 'PRINC', 'REGIO'], 3.2, 0], 13, ['match', classe, 'AUTOR', 6.6, 'PRINC', 5.4, 'REGIO', 4.2, 'LOCAL', 3.5, 2.5], 17, ['match', classe, 'AUTOR', 23, 'PRINC', 19, 'REGIO', 17, 'LOCAL', 15, 'NON_R', 7.5, 11.5]);
    const rond = { layout: { 'line-cap': 'round', 'line-join': 'round' } };
    for (const q of ['', '_sup']) {
      ajout('chem' + q, 'routier_chemin' + q, 'line', { 'line-color': ['match', ['slice', s, 0, 6], 'SENTIE', c.sentier, c.chemin], 'line-width': z(12, .6, 14, 1.3, 17, 4), 'line-dasharray': [3, 1.4] }, { minzoom: 12 });
      ajout('bord' + q, 'routier_route' + q, 'line', { 'line-color': c.bord, 'line-width': bord }, rond);
      ajout('route' + q, 'routier_route' + q, 'line', { 'line-color': ['match', classe, ['AUTOR', 'PRINC'], c.gros, 'NON_R', c.blanc, c.route], 'line-width': large }, rond);
    }
    ajout('fer', 'ferre', 'line', { 'line-color': c.bord, 'line-width': z(9, .6, 16, 2.4), 'line-dasharray': [4, 1.5] }, { minzoom: 9 });
  }
  ajout('etat', 'limite_lin', 'line', { 'line-color': c.photo ? '#fff' : c.bord, 'line-width': ['match', s, ['LIM_ETAT', 'LIM_ETAT_ETRANGER'], 1.6, .7], 'line-opacity': .7 }, { filter: dans('LIM_ETAT', 'LIM_ETAT_ETRANGER', 'LIM_REGION', 'LIM_DEPARTEMENT', 'LIM_COTE'), maxzoom: 12 });
  C.push({ id: 'carres', type: 'fill', source: 'carres', paint: { 'fill-color': c.hist, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, .5, 10, .26, 13, 0] } });
  C.push({ id: 'hist', type: 'line', source: 'hist', layout: { 'line-join': 'round' }, paint: { 'line-color': c.hist, 'line-opacity': .8, 'line-width': z(5, 1, 12, 1.8, 16, 4) } });
  if (!c.photo) C.push({ id: 'maisons', source: 'ign', 'source-layer': 'bati_surf', type: 'fill-extrusion', minzoom: 14, filter: ['match', s, ['CIMETIERE_SURF', 'CIMETIERE_MILI_SURF', 'NECROPOLE_NATIONALE', 'BARRAGE_SURF', 'ECLUSE_SURF', 'RESERVOIR_EAU_SURF', 'PECHERIE_SURF'], false, true], paint: { 'fill-extrusion-color': c.mur, 'fill-extrusion-height': ['*', EX, ['match', ['slice', s, 0, 6], ['EGLISE', 'CHATEA', 'FORTIF'], 16, ['BATI_P', 'MAIRIE'], 10, ['BATI_C', 'BATI_I', 'HANGAR'], 8, 6.5]], 'fill-extrusion-opacity': .95 } });
  const nom2 = (id, couche, types, taille, o = {}) => ajout('n-' + id, couche, 'symbol', { 'text-color': o.coul || c.txt, 'text-halo-color': c.halo, 'text-halo-width': 1.5 }, { minzoom: o.min || 0, maxzoom: o.max || 24, ...(types ? { filter: ['match', ['get', 'txt_typo'], types, true, false] } : {}), layout: { 'text-field': ['get', 'texte'], 'text-font': [o.police || 'Source Sans Pro Semibold'], 'text-size': taille, 'text-max-width': 8, ...(o.ligne ? { 'symbol-placement': 'line' } : {}) } });
  nom2('rues', 'toponyme_routier_odonyme_lin', null, 12, { min: 15, ligne: 1, police: 'Source Sans Pro Regular' });
  nom2('eaux', 'toponyme_hydro_lin', null, 12, { min: 11, ligne: 1, police: 'Source Sans Pro Italic', coul: nom === 'nuit' || c.photo ? '#a9d6ee' : '#2b6f94' });
  nom2('bois', 'toponyme_ocs_ponc', null, 12, { min: 12, police: 'Source Sans Pro Italic' });
  nom2('hameaux', 'toponyme_localite_ponc', ['BAT_HAMEAU', 'BAT_HAMEAU_T', 'BAT_QUARTIER', 'BAT_QUARTIER_T', 'TYPO_A_8', 'TYPO_A_9', 'TYPO_A_10'], 12, { min: 12, police: 'Source Sans Pro Regular' });
  nom2('sommets', 'toponyme_oro_ponc', null, 12.5, { min: 10, police: 'Source Sans Pro Italic' });
  nom2('v5', 'toponyme_localite_ponc', ['TYPO_A_5', 'BAT_COMMUNE_5', 'BAT_COMMUNE_5_T', 'BAT_CHEF_LIEU_COM', 'TYPO_A_6', 'TYPO_A_7', 'BAT_COMMUNE_6', 'BAT_COMMUNE_7'], 13.5, { min: 9 });
  nom2('v4', 'toponyme_localite_ponc', ['TYPO_A_4', 'BAT_COMMUNE_4', 'BAT_COMMUNE_4_T'], 14.5, { min: 7 });
  nom2('v3', 'toponyme_localite_ponc', ['commune 3 capitale', 'commune 3', 'TYPO_A_3', 'BAT_COMMUNE_3', 'BAT_COMMUNE_3_T'], 15.5, { min: 5 });
  nom2('v2', 'toponyme_localite_ponc', ['commune 2 capitale', 'commune 2', 'TYPO_A_2', 'BAT_COMMUNE_2', 'BAT_COMMUNE-2', 'BAT_COMMUNE_2_T'], 16.5, { min: 4, police: 'Source Sans Pro Bold' });
  nom2('v1', 'toponyme_localite_ponc', ['commune 1', 'TYPO_A_1', 'BAT_COMMUNE_1', 'BAT_COMMUNE_1_T'], 18, { min: 3, police: 'Source Sans Pro Bold' });
  const mnt = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'Relief : Terrain Tiles' };
  return {
    version: 8, glyphs: 'https://data.geopf.fr/annexes/ressources/vectorTiles/fonts/{fontstack}/{range}.pbf', transition: { duration: 0 },
    sources: {
      ign: { type: 'vector', tiles: ['https://data.geopf.fr/tms/1.0.0/PLAN.IGN/{z}/{x}/{y}.pbf'], maxzoom: 18, attribution: '© IGN' },
      photo: { type: 'raster', tiles: ['https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg'], tileSize: 256, maxzoom: 19 },
      mnt, pente: mnt, hist: { type: 'geojson', data: donnees.hist, tolerance: .5 }, carres: { type: 'geojson', data: donnees.carres },
    },
    terrain: { source: 'mnt', exaggeration: EX }, sky: { 'sky-color': c.ciel, 'horizon-color': c.brume, 'fog-color': c.brume, 'fog-ground-blend': .7, 'horizon-fog-blend': .6, 'sky-horizon-blend': .7 },
    light: { anchor: 'map', position: [1.2, 315, 45], intensity: .35 }, layers: C,
  };
}

// ---------- Arbres : semés dans les vraies forêts autour du centre, seulement de près ----------
function arbres(c) {
  let sc, cam, rd, og = null, groupe = null, dernier = '', essais = 0, rappel = 0; const geo = [new T.ConeGeometry(6.5, 21, 6).translate(0, 10.5, 0), new T.IcosahedronGeometry(7.5, 0).translate(0, 9, 0)];
  const nb = v => { const x = Math.sin(v) * 43758.5453; return x - Math.floor(x); };
  function semer() {
    const zo = carte.getZoom(); if (zo < 13.2) { if (groupe) { sc.remove(groupe); groupe = null; dernier = ''; etat.arbres = 0; carte.triggerRepaint(); } return; }
    const m = L.MercatorCoordinate.fromLngLat(carte.getCenter()), u = m.meterInMercatorCoordinateUnits(), pas = (zo > 15 ? 24 : zo > 14.2 ? 36 : 56), R = pas * 46, cle = [zo > 15, zo > 14.2, Math.round(m.x / u / R * 3), Math.round(m.y / u / R * 3), carte.areTilesLoaded()].join(); if (cle === dernier) return; dernier = cle;
    // Masque des forêts, dessiné à partir des tuiles déjà chargées
    const N = 460, k = document.createElement('canvas'); k.width = k.height = N; const g = k.getContext('2d', { willReadFrequently: true }), x0 = m.x - R * u, y0 = m.y - R * u, e = N / (2 * R * u);
    for (const f of carte.querySourceFeatures('ign', { sourceLayer: 'ocs_vegetation_surf' })) {
      const ty = f.properties.symbo, v = ty === 'ZONE_FORET_FERMEE_CONI' ? 60 : ty === 'ZONE_FORET_FERMEE_FEUIL' ? 120 : /BOISEE|MIXTE/.test(ty) ? 180 : ty === 'ZONE_FORET_OUVERTE' ? 240 : 0; if (!v) continue;
      g.fillStyle = `rgb(${v},0,0)`; for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) { g.beginPath(); for (const a of p) { a.forEach((q, i) => { const w = L.MercatorCoordinate.fromLngLat(q), X = (w.x - x0) * e, Y = (w.y - y0) * e; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); } g.fill('evenodd'); }
    }
    const d = g.getImageData(0, 0, N, N).data, A = [[], []]; let sans = 0; const pu = pas * u;
    for (let i = Math.floor(x0 / pu); i * pu < m.x + R * u; i++) for (let j = Math.floor(y0 / pu); j * pu < m.y + R * u; j++) {
      const a = nb(i * 12.9898 + j * 78.233), b = nb(i * 39.346 + j * 11.135), x = (i + a) * pu, y = (j + b) * pu, X = Math.floor((x - x0) * e), Y = Math.floor((y - y0) * e); if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      const t = Math.round(d[(Y * N + X) * 4] / 60); if (!t || (t === 4 && a < .6)) continue; const h = carte.queryTerrainElevation(new L.MercatorCoordinate(x, y).toLngLat()); if (h == null) { sans++; continue; } A[t === 1 || (t > 2 && b < .55) ? 0 : 1].push([(x - m.x) / u, h, (y - m.y) / u, a]);
    }
    // Relief ou forêts pas encore arrivés : on recommence un peu plus tard
    if ((sans > 40 || !(A[0].length + A[1].length)) && essais++ < 12) { dernier = ''; clearTimeout(rappel); rappel = setTimeout(semer, 500); if (sans > 40) return; } else essais = 0;
    if (groupe) { sc.remove(groupe); groupe.children.forEach(q => q.dispose()); } groupe = new T.Group(); og = m; const O = new T.Object3D(), q = new T.Color(); etat.arbres = A[0].length + A[1].length;
    A.forEach((l, n) => { if (!l.length) return; const I = new T.InstancedMesh(geo[n], new T.MeshLambertMaterial({ flatShading: true }), l.length); l.forEach(([x, h, y, r], i) => { const t = (.75 + r * .6) * (pas / 36) ** .5; O.position.set(x, h - 1, y); O.scale.set(t, t * EX * .85, t); O.rotation.y = r * 6; O.updateMatrix(); I.setMatrixAt(i, O.matrix); I.setColorAt(i, q.set(c.arbres[n]).offsetHSL((r - .5) * .04, 0, (r - .5) * .1)); }); I.frustumCulled = false; groupe.add(I); });
    sc.add(groupe); carte.triggerRepaint();
  }
  return {
    id: 'arbres', type: 'custom', renderingMode: '3d',
    onAdd(m, gl) { sc = new T.Scene(); cam = new T.Camera(); sc.add(new T.HemisphereLight('#ffffff', '#8c9a78', 2.1)); const so = new T.DirectionalLight('#fff1d6', 1.6); so.position.set(-3, 4.5, -2.5); sc.add(so); rd = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); rd.autoClear = false; m.on('idle', semer); m.on('moveend', semer); },
    onRemove(m) { clearTimeout(rappel); m.off('idle', semer); m.off('moveend', semer); },
    render(gl, a) { if (!groupe) return; const u = og.meterInMercatorCoordinateUnits(); cam.projectionMatrix = new T.Matrix4().fromArray(a.defaultProjectionData.mainMatrix).multiply(new T.Matrix4().makeTranslation(og.x, og.y, 0).scale(new T.Vector3(u, u, u)).multiply(new T.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1))); rd.resetState(); rd.render(sc, cam); rd.resetState(); },
  };
}

// ---------- Carte ----------
const vide = { type: 'FeatureCollection', features: [] }, donnees = { hist: vide, carres: vide }, etat = { arbres: 0, ips: 0, erreurs: 0 };
let nom = P[REG.style] ? REG.style : 'nature';
const carte = new L.Map({ container: 'carte', style: style(nom), center: [2.6, 46.6], zoom: 4.7, maxPitch: 78, minZoom: 3, maxZoom: 18.5, attributionControl: false, canvasContextAttributes: { antialias: true }, pixelRatio: Math.min(devicePixelRatio, 2) });
carte.addControl(new L.AttributionControl({ compact: true }), 'top-left');
self.__essai = { carte, etat };
const dire = t => { V('etat').innerHTML = t; };
let histo = '';
const resume = () => dire(`${carte.getZoom() < 13.2 ? 'Zoome pour voir les arbres et les maisons.' : 'Deux doigts pour zoomer, tourner et incliner.'}${histo}`);
carte.on('error', e => { etat.erreurs++; console.warn(e.error?.message || e); });
carte.once('load', resume);
// Une couche dessinée par nos soins ne peut pas figurer dans le style : on l'ajoute une fois celui-ci chargé
carte.on('style.load', () => { if (P[nom].arbres && !carte.getLayer('arbres')) carte.addLayer(arbres(P[nom]), 'n-rues'); });
carte.on('moveend', () => { if (!mesure) resume(); });
// Mesure de fluidité : la carte va au départ en 3D, attend d'être chargée, puis fait un tour complet
let mesure = false;
const calme = ms => new Promise(ok => { const f = setTimeout(ok, ms); carte.once('idle', () => { clearTimeout(f); ok(); }); carte.triggerRepaint(); });
V('mesurer').onclick = async () => {
  if (mesure) return; mesure = true; const b = V('mesurer'), r = V('resultat'); b.disabled = true; r.hidden = true; b.textContent = 'Chargement du décor'; dire('Ne touche pas à la carte pendant la mesure.');
  carte.jumpTo({ center: depart, zoom: 14.3, pitch: 62, bearing: -25 }); await calme(20000); await new Promise(ok => setTimeout(ok, 1500));
  b.textContent = 'Mesure en cours'; const D = []; let a = 0; const image = () => { const t = performance.now(); if (a) D.push(t - a); a = t; }; carte.on('render', image);
  await new Promise(ok => { carte.once('moveend', ok); carte.easeTo({ bearing: 335, duration: 8000, easing: t => t, essential: true }); }); carte.off('render', image);
  const total = D.reduce((x, y) => x + y, 0), lent = [...D].sort((x, y) => y - x)[Math.floor(D.length * .05)]; etat.ips = Math.round(D.length * 1000 / total);
  r.innerHTML = `<b>${etat.ips}</b><span>images par seconde<br>${etat.ips >= 30 ? 'Fluide' : etat.ips >= 20 ? 'Correct, à alléger un peu' : 'Trop lent, à alléger'}. Dans les moments lents : ${Math.round(1000 / lent)}</span>`; r.hidden = false;
  b.disabled = false; b.textContent = 'Mesurer à nouveau'; mesure = false; resume();
};
carte.on('rotate', () => { V('nord').firstElementChild.style.transform = `rotate(${-carte.getBearing()}deg)`; });
carte.on('pitch', () => { V('incl').textContent = carte.getPitch() > 20 ? '2D' : '3D'; });
V('nord').onclick = () => carte.easeTo({ bearing: 0 });
V('incl').onclick = () => carte.easeTo({ pitch: carte.getPitch() > 20 ? 0 : 60, duration: 900 });
V('france').onclick = () => carte.flyTo({ center: [2.6, 46.6], zoom: 4.7, pitch: 0, bearing: 0, duration: 3500 });
V('depart').onclick = () => carte.flyTo({ center: depart, zoom: 14.3, pitch: 62, bearing: -25, duration: 6000 });
const menu = o => { V('styles').hidden = !o; V('calques').setAttribute('aria-expanded', o); };
const marquer = () => document.querySelectorAll('#styles button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === nom)); marquer();
V('calques').onclick = () => menu(V('styles').hidden); carte.on('mousedown', () => menu(false)); carte.on('touchstart', () => menu(false));
document.querySelectorAll('#styles button').forEach(b => b.onclick = () => { menu(false); if (nom === b.dataset.v) return; nom = b.dataset.v; marquer(); carte.setStyle(style(nom), { diff: false }); });

// Historique : mêmes données chiffrées et même clé que l'appli
(async () => {
  let cle = null; try { cle = localStorage.getItem('trail-cle'); } catch { /* stockage refusé */ } if (!cle) return;
  try {
    const h = await Historique.charger(cle);
    donnees.hist = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: h.lignes } };
    donnees.carres = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [...h.carres].map(t => { const [x, y] = t.split(',').map(Number), a = Historique.coin(x, y), b = Historique.coin(x + 1, y + 1); return [[a, [b[0], a[1]], b, [a[0], b[1]], a]]; }) } };
    const poser = () => { carte.getSource('hist')?.setData(donnees.hist); carte.getSource('carres')?.setData(donnees.carres); }; carte.isStyleLoaded() ? poser() : carte.once('idle', poser);
    histo = ` ${h.n.toLocaleString('fr-FR')} sorties affichées.`; resume();
  } catch { histo = ' Historique indisponible.'; resume(); }
})();
