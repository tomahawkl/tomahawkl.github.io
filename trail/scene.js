// Vue 3D : relief, forêts, eau et bâtiments réels (IGN), animaux au hasard, parcours superposés.
(function (root) {
  const M = 111195, RAD = Math.PI / 180, EX = 1.35, T = root.THREE;
  const WFS = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&SORTBY=cleabs&COUNT=5000&TYPENAMES=BDTOPO_V3:';
  const WMS = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&CRS=CRS:84&STYLES=';
  // Styles de carte. sol : couleur de base et variation avec l'altitude ; bois : conifères, feuillus, mixte, clairsemé
  const STYLES = {
    nature: { sol: [[186, 200, 156], [28, 6, 14]], bois: ['#5b7f65', '#82a276', '#6e8f6c', '#a0b78c'], arbres: ['#3a6a50', '#7a9f64'], eau: '#5fa0c0', voies: ['#e6dabd', '#efe2c2', '#fdfcf8'], bord: '#c2bbab', ciel: '#d6e8f0', brume: '#e2eef0', mur: '#f3eadb', toit: '#b5614a', socle: '#8f8069', jour: 1 },
    topo: { sol: [[244, 240, 226], [4, 2, -4]], bois: ['#bcd3a6', '#cbdeb5', '#c3d8ad', '#d9e6c6'], arbres: ['#86ad79', '#a5c48d'], eau: '#7fbce0', voies: ['#a66c38', '#b9824d', '#ffffff'], bord: '#857d70', ciel: '#e8f1f6', brume: '#f2f5f3', mur: '#e9ddcb', toit: '#a07f70', socle: '#c4b18b', jour: 1 },
    nuit: { sol: [[62, 75, 78], [12, 8, 6]], bois: ['#2a4242', '#34504b', '#2f4847', '#40584f'], arbres: ['#28504a', '#3b6555'], eau: '#3079a0', voies: ['#74857f', '#84928d', '#aab4b3'], bord: '#1d2629', ciel: '#131c22', brume: '#1c272e', mur: '#77848a', toit: '#56656c', socle: '#1f2a2f', jour: 0 },
    satellite: { sol: [[120, 138, 98], [30, 10, 10]], bois: [], arbres: [], eau: '#3e86b0', voies: [], bord: '#666', ciel: '#c3dcea', brume: '#d3e3ea', mur: '#fff', toit: '#a55', socle: '#6f604c', jour: 1, photo: 1 },
  };
  const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error('IGN ' + r.status); return (await r.json()).features; };
  const couche = (nom, champs, b, pages = 1) => Cache.garder(`d:${nom}:${champs}:${b}${pages > 1 ? ':' + pages : ''}`, async () => {
    const l = []; for (let n = 0; n < pages; n++) { const f = await json(`${WFS}${nom}&PROPERTYNAME=geometrie,${champs}&STARTINDEX=${n * 5000}&BBOX=${b},urn:ogc:def:crs:OGC:1.3:CRS84`); l.push(...f.map(f => [f.properties, f.geometry])); if (f.length < 5000) break; } return l;
  });
  // Forêts en une seule image : complètes quelle que soit la taille du secteur. Rend un masque 1 conifères, 2 feuillus, 3 mixte, 4 clairsemé
  async function forets(b, W, H) {
    const k = 1500 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k);
    const img = await Cache.garder(`f:${b}:${w}`, async () => { const r = await fetch(`${WMS}&LAYERS=LANDCOVER.FORESTINVENTORY.V2&FORMAT=image/png&TRANSPARENT=TRUE&WIDTH=${w}&HEIGHT=${h}&BBOX=${b}`); if (!r.ok || !/png/.test(r.headers.get('content-type') || '')) throw new Error('forêts'); return r.blob(); });
    const i = await createImageBitmap(img), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, t = new Uint8Array(w * h);
    for (let n = 0, q = 0; n < t.length; n++, q += 4) if (d[q + 3] > 120) t[n] = d[q + 2] > 150 ? 1 : d[q] > 200 ? d[q + 1] < 100 ? 3 : d[q + 1] < 180 ? 2 : 4 : 2;
    return { w, h, t };
  }
  const polys = g => !g ? [] : g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
  const lignes = g => !g ? [] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];

  function creer(boite, { surChoix, surPoint, surCap = () => {}, bas = () => 26, surFond = () => {}, surTrace = () => {} }) {
    let ST = STYLES.nature;
    const cv = boite.querySelector('canvas'), noms = boite.querySelector('.noms');
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rd = new T.WebGLRenderer({ canvas: cv, antialias: true });
    const sc = new T.Scene(); sc.background = new T.Color(ST.ciel); sc.fog = new T.Fog(ST.brume, 1, 2);
    const cam = new T.PerspectiveCamera(42, 1, 20, 90000);
    const hemi = new T.HemisphereLight('#ffffff', '#8c9a78', 2.1); sc.add(hemi); const so = new T.DirectionalLight('#fff1d6', 1.7); so.position.set(-3000, 4500, -2500); sc.add(so);
    let libre = false, cap = 99, S = null, leger = false, R = [], sel = -1, etiq = [], jeton = 0, vol = null, garde = false, posee = null, actif = true;
    const O = new T.Object3D(), vent = { value: 0 };
    const v = { t: new T.Vector3(), az: -.5, el: .7, d: 9000 }, but = { t: new T.Vector3(), az: -.5, el: .7, d: 9000 };
    const gP = new T.Group(); sc.add(gP);
    const jeter = g => { g.traverse(m => { m.geometry?.dispose(); if (m.material) { m.material.map?.dispose(); m.material.dispose(); } m.dispose?.(); }); g.parent?.remove(g); };

    const alt = (x, y) => { const s = S, a = Math.min(s.nx - 1.001, Math.max(0, (x / s.W + .5) * (s.nx - 1))), b = Math.min(s.ny - 1.001, Math.max(0, (y / s.H + .5) * (s.ny - 1))), i = a | 0, j = b | 0, u = a - i, w = b - j, g = (m, n) => s.z[n * s.nx + m]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w; };
    const h = (x, y) => (alt(x, y) - S.base) * EX;
    const loc = p => [(p[0] - S.c[0]) * S.kx, (S.c[1] - p[1]) * M];
    const contient = b => S && b[0] >= S.b[0] && b[1] >= S.b[1] && b[2] <= S.b[2] && b[3] <= S.b[3];

    // Relief d'abord, décor ensuite : la carte est utilisable en une ou deux secondes
    async function secteur(b, info = () => {}, garder = false) {
      const moi = ++jeton, c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], kx = M * Math.cos(c[1] * RAD), W = (b[2] - b[0]) * kx, H = (b[3] - b[1]) * M;
      const nx = Math.round(200 * Math.min(1, W / H)) + 30, ny = Math.round(200 * Math.min(1, H / W)) + 30, bb = b.map(x => x.toFixed(4)).join();
      info('Chargement du relief');
      const z = await Cache.garder(`z:${bb}:${nx}`, async () => {
        const r = await fetch(`${WMS}&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&FORMAT=image/x-bil;bits=32&WIDTH=${nx}&HEIGHT=${ny}&BBOX=${bb}`);
        if (!r.ok || /xml/.test(r.headers.get('content-type') || '')) throw new Error('Relief indisponible');
        return new Float32Array(await r.arrayBuffer());
      });
      if (moi !== jeton) return false;
      let min = Infinity, max = -Infinity; for (const q of z) if (q > -100) { min = Math.min(min, q); max = Math.max(max, q); }
      if (!isFinite(min)) throw new Error('Pas de relief ici : ce secteur est hors de France.');
      for (let i = 0; i < z.length; i++) if (!(z[i] > -100)) z[i] = min;
      if (S) { jeter(S.g); noms.replaceChildren(); etiq = []; }
      S = { b, c, kx, W, H, nx, ny, z, base: min, min, max, g: new T.Group(), deco: new T.Group(), betes: [], ois: [], nuages: [], eau: null };
      S.g.add(S.deco); S.deco.visible = !leger; sc.add(S.g);
      const L = Math.max(W, H); sc.fog.near = L * .9; sc.fog.far = L * 2.4;
      const geo = new T.PlaneGeometry(W, H, nx - 1, ny - 1); geo.rotateX(-Math.PI / 2);
      { const p = geo.attributes.position, col = [], k = new T.Color(), a = new T.Color(`rgb(${ST.sol[0]})`), d = new T.Color(`rgb(${ST.sol[0].map((v, i) => v + ST.sol[1][i])})`); for (let i = 0; i < p.count; i++) { p.setY(i, (z[i] - min) * EX); k.copy(a).lerp(d, Math.min(1, Math.max(0, (z[i] - 550) / 650))); col.push(k.r, k.g, k.b); } geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); }
      S.sol = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true })); S.g.add(S.sol);
      { // tranche du terrain
        const q = [], yb = -Math.max(200, L * .03), add = (x1, y1, x2, y2) => { const a = h(x1, y1), e = h(x2, y2); q.push(x1, a, y1, x1, yb, y1, x2, e, y2, x2, e, y2, x1, yb, y1, x2, yb, y2); }, w = W / 2, k = H / 2, n = 100;
        for (let i = 0; i < n; i++) { const a = -w + W * i / n, e = a + W / n, f = -k + H * i / n, g = f + H / n; add(a, k, e, k); add(e, -k, a, -k); add(-w, f, -w, g); add(w, g, w, f); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(q, 3)); g.computeVertexNormals(); S.g.add(new T.Mesh(g, new T.MeshLambertMaterial({ color: ST.socle, side: 2 })));
      }
      if (!garder) cadrer(null, true); if (posee) depart(posee);
      if (!leger) decorer(moi, bb, info).catch(e => { console.warn(e); if (moi === jeton) info(''); }); else info('');
      return true;
    }

    async function decorer(moi, bb, info) {
      const s = S; if (s.decore) return; s.decore = true; info('Chargement du décor');
      const { W, H, b } = s, grand = Math.max(W, H) > 17000, rien = () => [], TW = grand ? 3000 : 2200, TH = Math.round(TW * H / W), P = p => [((p[0] - b[0]) / (b[2] - b[0])) * TW, ((b[3] - p[1]) / (b[3] - b[1])) * TH];
      const oro = couche('detail_orographique', 'nature,toponyme', bb).catch(rien), hab = couche('zone_d_habitation', 'nature,toponyme,importance', bb).catch(rien), eauP = couche('surface_hydrographique', 'nature', bb).catch(rien);
      const etiqueter = async () => {
        const l = [];
        for (const [q, g] of await hab) if (q.toponyme && +q.importance <= 4) { const p = polys(g)[0]?.[0]; if (p) l.push([q.toponyme, p[0], +q.importance, 'v']); }
        for (const [q, g] of await oro) if (q.toponyme && /Sommet|Col/.test(q.nature)) { let p = g.coordinates; while (Array.isArray(p[0])) p = p[0]; l.push([q.toponyme, p, 5, 's']); }
        if (moi !== jeton) return; l.sort((x, y) => x[2] - y[2]);
        for (const [n, p, , t] of l.slice(0, 45)) { const [x, y] = loc(p); if (Math.abs(x) > W / 2 || Math.abs(y) > H / 2) continue; const e = document.createElement('span'); e.textContent = n; e.className = t; noms.append(e); etiq.push({ e, p: new T.Vector3(x, h(x, y) + 70, y) }); }
      };
      if (ST.photo) { // photo aérienne drapée, sans arbres
        const img = await Cache.garder(`o:${bb}`, async () => { const r = await fetch(`${WMS}&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg&WIDTH=${W > H ? 2048 : Math.round(2048 * W / H)}&HEIGHT=${W > H ? Math.round(2048 * H / W) : 2048}&BBOX=${bb}`); if (!r.ok) throw new Error('photo'); return r.blob(); });
        const i = await createImageBitmap(img); if (moi !== jeton) return;
        const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.filter = ST.jour ? 'brightness(1.3) saturate(1.1)' : 'brightness(.6) saturate(.6)'; x.drawImage(i, 0, 0);
        habiller(s, c); nuages(s); await etiqueter(); info(''); return;
      }
      const [veg, eau, riv, bat, rts] = await Promise.all([
        grand ? [] : couche('zone_de_vegetation', 'nature', bb).catch(rien), eauP, couche('troncon_hydrographique', 'nature,persistance,sens_de_l_ecoulement,cpx_toponyme_de_cours_d_eau', bb, 3).catch(rien), grand ? [] : couche('batiment', 'hauteur', bb).catch(rien),
        Promise.all(Parcours.tuiles(s.c, Math.max(W, H) / 2).map(t => Cache.ign(t).catch(rien))).then(l => l.flat())]);
      // Au-delà de 5 000 surfaces, l'IGN tronque la liste : on passe à l'image des forêts
      const bois = grand || veg.length >= 5000 ? await forets(bb, W, H).catch(() => null) : null, bourgs = await hab;
      if (moi !== jeton) return;
      // Sol peint : prairie, chaumes, forêts, eau et chemins, avec ombrage
      const base = document.createElement('canvas'); base.width = s.nx; base.height = s.ny; { const x = base.getContext('2d'), im = x.createImageData(s.nx, s.ny), dx = W / s.nx, dy = H / s.ny, [B0, B1] = ST.sol, g = (i, j) => s.z[Math.min(s.ny - 1, Math.max(0, j)) * s.nx + Math.min(s.nx - 1, Math.max(0, i))];
        for (let j = 0; j < s.ny; j++) for (let i = 0; i < s.nx; i++) { const gx = (g(i + 1, j) - g(i - 1, j)) / dx / 2, gy = (g(i, j + 1) - g(i, j - 1)) / dy / 2, nz = 1 / Math.sqrt(1 + gx * gx + gy * gy), o = .64 + .5 * Math.min(1.2, Math.max(0, (gx * .55 + gy * .45 + .72) * nz)), t = Math.min(1, Math.max(0, (g(i, j) - 750) / 500)), k = (j * s.nx + i) * 4; im.data[k] = (B0[0] + B1[0] * t) * o; im.data[k + 1] = (B0[1] + B1[1] * t) * o; im.data[k + 2] = (B0[2] + B1[2] * t) * o; im.data[k + 3] = 255; } x.putImageData(im, 0, 0); }
      const c = document.createElement('canvas'); c.width = TW; c.height = TH; const x = c.getContext('2d'); x.drawImage(base, 0, 0, TW, TH);
      const mk = document.createElement('canvas'), mw = mk.width = Math.round(W / 14), mh = mk.height = Math.round(H / 14), mx = mk.getContext('2d', { willReadFrequently: true });
      const anneau = (g, p, k = 1) => { g.beginPath(); for (const r of p) { r.forEach((q, i) => { const [a, e] = P(q); i ? g.lineTo(a * k, e * k) : g.moveTo(a * k, e * k); }); g.closePath(); } };
      const types = [[/conif/, ST.bois[0], 1], [/feuillus/, ST.bois[1], 2], [/mixte|^Bois/, ST.bois[2], 3], [/ouverte/, ST.bois[3], 4]];
      if (bois) {
        const i = new ImageData(bois.w, bois.h), k = new ImageData(bois.w, bois.h), cs = ST.bois.map(c => [1, 3, 5].map(n => parseInt(c.slice(n, n + 2), 16)));
        for (let n = 0, q = 0; n < bois.t.length; n++, q += 4) { const t = bois.t[n]; if (!t) continue; const c = cs[t - 1]; i.data[q] = c[0]; i.data[q + 1] = c[1]; i.data[q + 2] = c[2]; i.data[q + 3] = 184; k.data[q] = t * 60; k.data[q + 3] = 255; }
        const f = document.createElement('canvas'); f.width = bois.w; f.height = bois.h; const y = f.getContext('2d'); y.putImageData(i, 0, 0); x.drawImage(f, 0, 0, TW, TH); y.putImageData(k, 0, 0); mx.imageSmoothingEnabled = false; mx.drawImage(f, 0, 0, mw, mh);
      } else for (const [q, g] of veg) { const t = types.find(t => t[0].test(q.nature || '')); if (!t) continue; for (const p of polys(g)) { anneau(x, p); x.globalAlpha = .72; x.fillStyle = t[1]; x.fill('evenodd'); anneau(mx, p, mw / TW); mx.fillStyle = `rgb(${t[2] * 60},0,0)`; mx.fill('evenodd'); } }
      x.globalAlpha = .16; x.fillStyle = ST.toit; for (const [, g] of bourgs) for (const p of polys(g)) { anneau(x, p); x.fill('evenodd'); }
      x.globalAlpha = 1; x.fillStyle = ST.eau; for (const [, g] of eau) for (const p of polys(g)) { anneau(x, p); x.fill('evenodd'); anneau(mx, p, mw / TW); mx.fillStyle = '#000'; mx.fill('evenodd'); }
      x.lineJoin = x.lineCap = 'round'; mx.strokeStyle = '#000'; mx.lineWidth = 1.3; const mpp = TW / W;
      const trait = (g, l, k = 1) => { g.beginPath(); l.forEach((q, i) => { const [a, e] = P(q); i ? g.lineTo(a * k, e * k) : g.moveTo(a * k, e * k); }); g.stroke(); };
      for (const [, ty, , l] of rts) { if (ty === 2) { x.strokeStyle = ST.bord; x.lineWidth = Math.max(grand ? 2 : 2.4, 17 * mpp); trait(x, l); } trait(mx, l, mw / TW); }
      if (grand) { x.strokeStyle = ST.eau; for (const [q, g] of riv) for (const l of lignes(g)) { x.lineWidth = q.cpx_toponyme_de_cours_d_eau ? 2 : 1; trait(x, l); } }
      for (const [, ty, , l] of rts) { x.globalAlpha = grand && ty !== 2 ? .6 : 1; x.strokeStyle = ST.voies[ty]; x.lineWidth = Math.max(grand ? .9 : 1.2, [5, 6.5, 11][ty] * mpp); trait(x, l); }
      x.globalAlpha = 1; habiller(s, c); await new Promise(r => setTimeout(r)); if (moi !== jeton) return;
      // Forêts
      const mask = mx.getImageData(0, 0, mw, mh).data, type = (a, e) => { const i = Math.floor((a / W + .5) * mw), j = Math.floor((e / H + .5) * mh); return i < 0 || j < 0 || i >= mw || j >= mh ? 0 : Math.round(mask[(j * mw + i) * 4] / 60); };
      const pas = Math.max(50, Math.sqrt(W * H * .55 / 11000)), A = [[], []];
      for (let e = -H / 2 + 20; e < H / 2 - 20; e += pas) for (let a = -W / 2 + 20; a < W / 2 - 20; a += pas) { const p = a + (Math.random() - .5) * pas * .85, q = e + (Math.random() - .5) * pas * .85, t = type(p, q); if (!t || (t === 4 && Math.random() < .6)) continue; A[t === 1 || (t > 2 && Math.random() < .55) ? 0 : 1].push([p, q]); }
      [[new T.ConeGeometry(13, 42, 6), ST.arbres[0], 21], [new T.IcosahedronGeometry(15, 0), ST.arbres[1], 17]].forEach(([g, col, dy], k) => {
        if (!A[k].length) return; g.translate(0, dy, 0); const m = new T.MeshLambertMaterial({ flatShading: true });
        m.onBeforeCompile = q => { q.uniforms.vent = vent; q.vertexShader = 'uniform float vent;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x+=sin(vent+instanceMatrix[3][0]*.01+instanceMatrix[3][2]*.013)*position.y*.045;'); };
        const I = new T.InstancedMesh(g, m, A[k].length), q = new T.Color();
        A[k].forEach(([a, e], i) => { const r = Math.random(), z = .75 + r * .6; O.position.set(a, h(a, e) - 3, e); O.scale.set(z, z * (.9 + r * .3), z); O.rotation.set(0, r * 6, 0); O.updateMatrix(); I.setMatrixAt(i, O.matrix); I.setColorAt(i, q.set(col).offsetHSL((r - .5) * .04, 0, (r - .5) * .1)); }); I.frustumCulled = false; s.deco.add(I);
      });
      // Bâtiments
      const B = []; for (const [q, g] of bat) { const p = polys(g)[0]?.[0]; if (!p) continue; const l = p.map(loc); let ar = 0, k = 1, L = 0, mxx = 0, my = 0; for (let i = 1; i < l.length; i++) { ar += l[i - 1][0] * l[i][1] - l[i][0] * l[i - 1][1]; const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (d > L) { L = d; k = i; } mxx += l[i][0]; my += l[i][1]; } ar = Math.abs(ar) / 2; if (ar < 60) continue; mxx /= l.length - 1; my /= l.length - 1; if (Math.abs(mxx) > W / 2 || Math.abs(my) > H / 2) continue; B.push([mxx, my, L, Math.max(5, ar / L), q.hauteur || 6, Math.atan2(l[k][1] - l[k - 1][1], l[k][0] - l[k - 1][0])]); }
      if (B.length) { const g = new T.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); const t = new T.CylinderGeometry(.01, .72, 1, 4, 1); t.rotateY(Math.PI / 4); t.translate(0, .5, 0); const Mu = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: ST.mur }), B.length), To = new T.InstancedMesh(t, new T.MeshLambertMaterial({ color: ST.toit, flatShading: true }), B.length); B.forEach(([a, e, l, w, ht, an], i) => { const k = 1.25; O.rotation.set(0, -an, 0); O.position.set(a, h(a, e) - 3, e); O.scale.set(l * k, ht * k + 3, w * k); O.updateMatrix(); Mu.setMatrixAt(i, O.matrix); O.position.y += ht * k + 3; O.scale.set(l * k * 1.1, ht * .8, w * k * 1.1); O.updateMatrix(); To.setMatrixAt(i, O.matrix); }); Mu.frustumCulled = To.frustumCulled = false; s.deco.add(Mu, To); }
      rivieres(s, grand ? riv.filter(([q]) => q.cpx_toponyme_de_cours_d_eau) : riv); nuages(s);
      const pres = (a, e) => { for (const [i, j] of [[90, 0], [-90, 0], [0, 90], [0, -90]]) if (type(a + i, e + j)) return true; return false; }; betes(s, type, pres, B);
      await etiqueter(); if (moi === jeton) info('');
    }
    // Sorties et carrés déjà faits, peints sur une copie du sol pour pouvoir les masquer
    let hist = null;
    function habiller(s, c) { s.fond = c; vetir(s); }
    function vetir(s) {
      let c = s.fond; if (!c) return;
      if (hist && (hist.traces || hist.carres)) {
        const f = c, { b, W } = s, w = f.width, H2 = f.height, P = p => [(p[0] - b[0]) / (b[2] - b[0]) * w, (b[3] - p[1]) / (b[3] - b[1]) * H2]; c = document.createElement('canvas'); c.width = w; c.height = H2; const x = c.getContext('2d'); x.drawImage(f, 0, 0); x.lineJoin = x.lineCap = 'round';
        const coul = ST.jour && !ST.photo ? '#6b3fc4' : '#c4a6ff';
        if (hist.carres) {
          const [x0, y0] = Historique.carre([b[0], b[3]]).split(',').map(Number), [x1, y1] = Historique.carre([b[2], b[1]]).split(',').map(Number);
          for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const [p, q] = P(Historique.coin(i, j)), [r, t] = P(Historique.coin(i + 1, j + 1)); x.globalAlpha = .2; x.fillStyle = coul; if (hist.h.carres.has(i + ',' + j)) x.fillRect(p, q, r - p, t - q); x.globalAlpha = .55; x.strokeStyle = coul; x.lineWidth = Math.max(1.2, 5 * w / W); x.strokeRect(p, q, r - p, t - q); }
        }
        if (hist.traces) { x.globalAlpha = .75; x.strokeStyle = coul; x.lineWidth = Math.max(2, 15 * w / W); x.beginPath(); for (const l of hist.h.autour(b)) l.forEach((p, i) => { const [u, v] = P(p); i && Parcours.dist(l[i - 1], p) < 1000 ? x.lineTo(u, v) : x.moveTo(u, v); }); x.stroke(); }
      }
      s.tex?.dispose(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; s.tex = t; peau();
    }
    function peau() { if (!S) return; const m = S.sol.material, t = !leger && S.tex ? S.tex : null; m.map = t; m.vertexColors = !t; m.needsUpdate = true; S.deco.visible = !leger; }
    function rivieres(s, riv) {
      const c = document.createElement('canvas'); c.width = 32; c.height = 256; const x = c.getContext('2d'); x.fillStyle = ST.eau; x.fillRect(0, 0, 32, 256); for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(${i % 3 ? '240,250,255' : '60,125,165'},${.25 + Math.random() * .5})`; x.fillRect(Math.random() * 30, Math.random() * 256, 2 + Math.random() * 3, 12 + Math.random() * 34); }
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; s.eau = t; const V = [], U = [], I = [];
      for (const [q, g] of riv) { if (q.persistance !== 'Permanent' || /buse/.test(q.nature || '')) continue; const n = q.cpx_toponyme_de_cours_d_eau || '', w = !n || /uisseau|Goutte|Rupt/i.test(n) ? 6 : 14;
        for (let l0 of lignes(g)) { if (/inverse/i.test(q.sens_de_l_ecoulement || '')) l0 = [...l0].reverse(); /* le tracé IGN suit le courant */ const p = l0.map(loc).filter(k => Math.abs(k[0]) < s.W / 2 - w && Math.abs(k[1]) < s.H / 2 - w); if (p.length < 2) continue; const l = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], e = p[i], k = Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 24); for (let j = 1; j <= k; j++) l.push([a[0] + (e[0] - a[0]) * j / k, a[1] + (e[1] - a[1]) * j / k]); }
          let d = 0; l.forEach((k, i) => { const a = l[Math.max(0, i - 1)], e = l[Math.min(l.length - 1, i + 1)], L = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, ox = -(e[1] - a[1]) / L * w, oy = (e[0] - a[0]) / L * w; if (i) d += Math.hypot(k[0] - l[i - 1][0], k[1] - l[i - 1][1]); const y = Math.max(h(k[0], k[1]), h(k[0] + ox, k[1] + oy), h(k[0] - ox, k[1] - oy)) + 4, m = V.length / 3; V.push(k[0] + ox, y, k[1] + oy, k[0] - ox, y, k[1] - oy); U.push(0, -d / 190, 1, -d / 190); if (i) I.push(m - 2, m - 1, m, m, m - 1, m + 1); }); } }
      if (!I.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); s.deco.add(new T.Mesh(g, new T.MeshBasicMaterial({ map: t, side: 2, polygonOffset: true, polygonOffsetFactor: -2 })));
    }
    function nuages(s) { if (!ST.jour) return; const y = (s.max - s.min) * EX + 420; for (let i = 0; i < 9; i++) { const g = new T.Group(), k = Math.max(1, Math.max(s.W, s.H) / 9000); for (let j = 0; j < 5; j++) { const m = new T.Mesh(new T.IcosahedronGeometry(90 + Math.random() * 70, 1), new T.MeshLambertMaterial({ color: '#fff', transparent: true, opacity: .78, flatShading: true })); m.position.set(j * 115 - 230, (j % 2) * 35, Math.random() * 120 - 60); m.scale.y = .5; g.add(m); } g.scale.setScalar(k); g.position.set((Math.random() - .5) * s.W, y + (i % 3) * 160, (Math.random() - .5) * s.H); s.nuages.push(g); s.deco.add(g); } }
    function betes(s, type, pres, B) {
      const bo = (g, c, d, p) => { const m = new T.Mesh(new T.BoxGeometry(...d), new T.MeshLambertMaterial({ color: c })); m.position.set(...p); g.add(m); };
      const bete = t => { const g = new T.Group(), c = { vache: '#f4efe6', cerf: '#9a5b2c', sanglier: '#4a3b33' }[t], e = { vache: 9, cerf: 13, sanglier: 6 }[t]; bo(g, c, [22, 11, 10], [0, e + 5, 0]); for (const x of [-8, 8]) for (const z of [-3.5, 3.5]) bo(g, c, [2.6, e, 2.6], [x, e / 2, z]); if (t === 'cerf') { bo(g, c, [5, 13, 5], [11, e + 14, 0]); for (const z of [-4, 4]) bo(g, '#e0c9a0', [2, 12, 2], [12, e + 27, z]); } bo(g, c, [9, 7, 7], [t === 'cerf' ? 15 : 14, e + { vache: 9, cerf: 19, sanglier: 5 }[t], 0]); if (t === 'vache') bo(g, '#3a2a22', [9, 11.4, 10.4], [-3, e + 5, 0]); return g; };
      const loin = (x, y) => B.every(b => Math.abs(b[0] - x) > 80 || Math.abs(b[1] - y) > 80);
      for (const [t, n] of [['vache', 16], ['cerf', 9], ['sanglier', 6]]) for (let k = 0, e = 0; k < n && e < 1500; e++) { const x = (Math.random() - .5) * s.W * .92, y = (Math.random() - .5) * s.H * .92; if (type(x, y) || (t === 'vache' ? pres(x, y) : !pres(x, y)) || Math.hypot(h(x + 30, y) - h(x - 30, y), h(x, y + 30) - h(x, y - 30)) / 60 > .3 || !loin(x, y)) continue; const g = bete(t); s.deco.add(g); s.betes.push({ g, x, y, x0: x, y0: y, a: Math.random() * 6.3, p: Math.random() * 8, v: t === 'vache' ? 3 : 7 }); k++; }
      for (let f = 0; f < 3; f++) { const cx = (Math.random() - .5) * s.W * .6, cy = (Math.random() - .5) * s.H * .6, ra = 350 + Math.random() * 500; for (let i = 0; i < (f ? 6 : 1); i++) { const g = new T.Group(), al = [-1, 1].map(k => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute([10, 0, 0, -8, 0, 0, -4, 0, k * (f ? 26 : 42)], 3)); const m = new T.Mesh(q, new T.MeshBasicMaterial({ color: f ? '#22303a' : '#5b3a22', side: 2 })); g.add(m); return m; }); s.deco.add(g); const r = Math.ceil(i / 2); s.ois.push({ g, al, cx, cy, ra: ra + (i % 2 ? 1 : -1) * r * 26, d: r * 30 / ra, v: f ? .16 : .1, z: h(cx, cy) + 520 + f * 60, s: f ? 9 : 2.5 }); } }
    }

    // ---------- Parcours ----------
    const pt = q => { const [x, y] = loc(q); return new T.Vector3(x, h(x, y) + 12 + ep() * .4, y); }, ep = () => Math.max(8, Math.max(S.W, S.H) / 900);
    const pin = new T.Group(); { const c = new T.Mesh(new T.ConeGeometry(34, 110, 12), new T.MeshBasicMaterial({ color: '#15302a' })); c.rotation.x = Math.PI; c.position.y = 55; const s = new T.Mesh(new T.SphereGeometry(40, 16, 12), new T.MeshBasicMaterial({ color: '#fff' })); s.position.y = 120; pin.add(c, s); pin.visible = false; sc.add(pin); }
    const boule = new T.Group(); { const a = new T.Mesh(new T.SphereGeometry(34, 16, 12), new T.MeshBasicMaterial({ color: '#fff' })), b = new T.Mesh(new T.SphereGeometry(24, 16, 12), new T.MeshBasicMaterial({ color: '#15302a', depthTest: false })); b.renderOrder = 7; boule.add(a, b); boule.visible = false; sc.add(boule); }
    // Plan IGN ou photo pendant le placement : tuiles choisies selon le zoom, affichées dès qu'elles arrivent
    let fond = null; const tuilesVues = new Map(), NT = 7, TOUR = 40075016.7;
    const tuile = u => { let p = tuilesVues.get(u); if (!p) { if (tuilesVues.size > 400) tuilesVues.clear(); p = fetch(u, { signal: AbortSignal.timeout(15000) }).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(createImageBitmap); p.catch(() => tuilesVues.delete(u)); tuilesVues.set(u, p); } return p; };
    function detailler() {
      const f = fond; if (Date.now() < (f.attend || 0)) return;
      const lat = S.c[1] - but.t.z / M, lon = S.c[0] + but.t.x / S.kx, z = Math.max(11, Math.min(18, Math.round(Math.log2(TOUR * Math.cos(lat * RAD) / (.2 * but.d))))), n = 2 ** z;
      const x0 = Math.round((lon + 180) / 360 * n - NT / 2), y0 = Math.round((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * n - NT / 2), cle = [f.photo, z, x0, y0].join(); if (cle === f.cle) return;
      f.cle = cle; f.attend = Date.now() + 250; const s = S, nom = f.photo ? 'la photo' : 'le plan', c = document.createElement('canvas'); c.width = c.height = NT * 256; const g = c.getContext('2d'); let recu = 0, rate = 0, m = null;
      const coin = (x, y) => loc([x / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / RAD]), a = coin(x0, y0), b = coin(x0 + NT, y0 + NT);
      const poser = () => {
        const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const e = new T.PlaneGeometry(b[0] - a[0], b[1] - a[1], 56, 56); e.rotateX(-Math.PI / 2); e.translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
        const p = e.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, h(p.getX(k), p.getZ(k)));
        m = new T.Mesh(e, new T.MeshBasicMaterial({ map: t, fog: false, transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = ++f.ordre; m.frustumCulled = false; f.m.push(m); sc.add(m);
      };
      surFond('Chargement de ' + nom);
      for (let i = 0; i < NT; i++) for (let k = 0; k < NT; k++) tuile(`https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILECOL=${x0 + i}&TILEROW=${y0 + k}&${f.photo ? 'LAYER=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg' : 'LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&FORMAT=image/png'}`)
        .then(im => { if (fond === f && f.cle === cle && S === s) { g.drawImage(im, i * 256, k * 256); if (!m) poser(); m.material.map.needsUpdate = true; } }, () => { rate++; }).then(() => {
          if (++recu < NT * NT || fond !== f || f.cle !== cle) return;
          if (rate > NT * NT / 2) { surFond('Impossible de charger ' + nom + ' : vérifie le réseau.'); f.attend = Date.now() + 5000; f.cle = null; return; }
          for (const x of f.m) if (x !== m) jeter(x); f.m = [m]; f.pret = cle; surFond('');
        });
    }
    function depart(p) { posee = p; if (!S) return; const [x, y] = loc(p); pin.position.set(x, h(x, y), y); pin.visible = true; }
    // Tracé d'épaisseur constante à l'écran, quel que soit le zoom
    const pixel = { value: .002 };
    const trait3 = (geo, px, o) => { const m = new T.MeshBasicMaterial({ fog: false, ...o }); m.onBeforeCompile = q => { q.uniforms.pixel = pixel; q.vertexShader = 'uniform float pixel;\n' + q.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normal * pixel * ${px.toFixed(2)} * distance(cameraPosition, position);`); }; m.customProgramCacheKey = () => 'trait' + px; const t = new T.Mesh(geo, m); t.frustumCulled = false; return t; };
    const ligne = (p, r = .1) => { const l = [p[0]]; for (const q of p) if (q.distanceTo(l[l.length - 1]) > 22) l.push(q); if (l.length < 2) l.push(p[p.length - 1].clone().addScalar(.1)); return new T.TubeGeometry(new T.CatmullRomCurve3(l, false, 'centripetal'), Math.max(4, Math.min(1600, l.length * 2)), r, 5); };
    function parcours(l) {
      for (const r of R) jeter(r.g); vol = null; boule.visible = false;
      R = l.map(p => { const pts = p.pts.map(pt), cum = [0]; for (let i = 1; i < p.pts.length; i++) cum.push(cum[i - 1] + Parcours.dist(p.pts[i - 1], p.pts[i])); const g = new T.Group(), fin = new T.Group(); { const t = ligne(pts); fin.add(trait3(t, 2.7, { color: '#fff', side: T.BackSide }), trait3(t, 1.6, { color: p.couleur })); } g.add(fin); gP.add(g); return { p, pts, cum, L: cum[cum.length - 1], g, fin, fort: null }; }); sel = -1;
    }
    function choisir(i, cadre = true) {
      sel = i; vol = null;
      R.forEach((r, k) => { const a = k === i; r.fin.visible = i < 0; // un parcours choisi s'affiche seul
        if (r.fort) { jeter(r.fort); r.fort = null; } if (a) { const e = ep(), c = r.p.couleur, g = r.fort = new T.Group(), t = ligne(r.pts), x = trait3(t, 1.9, { color: c, transparent: true, opacity: .4, depthTest: false, depthWrite: false }); x.renderOrder = 5; g.add(trait3(t, 3, { color: '#fff', side: T.BackSide }), trait3(t, 1.9, { color: c }), x); r.p.blocs.forEach(b => { if (b.nom === 'cote') g.add(trait3(ligne(r.pts.slice(b.debut, b.fin + 1)), 2.6, { color: '#ffc21a' })); }); 
        // Flèches blanches : sens de course
        const n = Math.max(6, Math.min(14, Math.round(r.L / 1000))), fl = r.fl = { n, p: [], q: [], m: [] };
        for (let j = 0; j < n; j++) { const d = r.L * (j + .5) / n, a = place(r, Math.max(0, d - 20)), b = place(r, Math.min(r.L, d + 20)); O.position.copy(place(r, d)); O.position.y += e * 1.5; b.sub(a).add(O.position); O.lookAt(b); fl.p.push(O.position.clone()); fl.q.push(O.quaternion.clone()); } O.rotation.set(0, 0, 0);
        for (const [k, c, ord] of [[1.45, r.p.couleur, 6], [1, '#fff', 7]]) { const t = new T.BufferGeometry(); t.setAttribute('position', new T.Float32BufferAttribute([0, 0, 1.15, -.9, 0, -.85, 0, 0, -.35, 0, 0, 1.15, 0, 0, -.35, .9, 0, -.85].map(x => x * k), 3)); const I = new T.InstancedMesh(t, new T.MeshBasicMaterial({ color: c, side: 2, fog: false, depthTest: false, transparent: true }), n); I.renderOrder = ord; I.frustumCulled = false; fl.m.push(I); g.add(I); }
        r.g.add(g); } });
      boule.visible = i >= 0; av = 0; if (cadre) cadrer(i < 0 ? null : R[i]);
    }
    const place = (r, d) => { let a = 0, b = r.cum.length - 1; while (a < b) { const m = (a + b) >> 1; r.cum[m] < d ? a = m + 1 : b = m; } const i = Math.max(1, a), u = (d - r.cum[i - 1]) / ((r.cum[i] - r.cum[i - 1]) || 1); return r.pts[i - 1].clone().lerp(r.pts[i], Math.min(1, Math.max(0, u))); };

    // ---------- Caméra ----------
    // Recule jusqu'à ce que tout le tracé tienne à l'écran, hors bandeau du bas
    const essai = new T.PerspectiveCamera(42, 1, 20, 90000);
    function cadrer(r, tout) {
      if (!S) return; vol = null; surVol(false); libre = false;
      const P = r ? r.pts : !tout && R.length ? R.flatMap(q => q.pts) : null, b = new T.Box3(), w = boite.clientWidth || 1, H = boite.clientHeight || 1, cache = Math.min(H * .7, bas() + 14);
      if (P) b.setFromPoints(P); else b.set(new T.Vector3(-S.W * .32, 0, -S.H * .32), new T.Vector3(S.W * .32, (S.max - S.min) * EX * .5, S.H * .32));
      b.getCenter(but.t); const pts = P ? P.filter((_, i) => i % 2 === 0) : [0, 1, 2, 3].map(i => new T.Vector3(i & 1 ? b.max.x : b.min.x, b.min.y, i & 2 ? b.max.z : b.min.z)), q = new T.Vector3();
      essai.aspect = w / H; essai.updateProjectionMatrix();
      const mesure = d => { essai.position.set(but.t.x + Math.sin(but.az) * Math.cos(but.el) * d, but.t.y + Math.sin(but.el) * d, but.t.z + Math.cos(but.az) * Math.cos(but.el) * d); essai.lookAt(but.t); essai.updateMatrixWorld(); const m = [1, 1, -1, -1]; for (const k of pts) { q.copy(k).project(essai); if (q.z > 1) return null; m[0] = Math.min(m[0], q.x); m[1] = Math.min(m[1], q.y); m[2] = Math.max(m[2], q.x); m[3] = Math.max(m[3], q.y); } return m; };
      const y0 = -1 + 2 * cache / H, y1 = 1 - 2 * 24 / H, x0 = -1 + 2 * 14 / w, x1 = 1 - 2 * 64 / w; let d = 1200;
      // Quelques passes : recentrer, puis ajuster la distance
      for (let k = 0; k < 4; k++) {
        for (d = 1200; d < lim(); d *= 1.06) { const m = mesure(d); if (m && m[2] - m[0] < x1 - x0 && m[3] - m[1] < y1 - y0) break; }
        const m = mesure(d); if (!m) break; const h2 = Math.tan(21 * RAD) * d, dx = ((m[0] + m[2]) / 2 - (x0 + x1) / 2) * h2 * w / H, dy = ((m[1] + m[3]) / 2 - (y0 + y1) / 2) * h2 / Math.sin(but.el), c = Math.cos(but.az), n = Math.sin(but.az);
        but.t.x += dx * c - dy * n; but.t.z += -dx * n - dy * c;
      }
      but.d = Math.min(lim(), d * 1.04);
      if (tout) { Object.assign(v, { az: but.az, el: but.el, d: but.d * 1.3 }); v.t.copy(but.t); }
    }
    let surVol = () => {}, av = 0, pr = 0, fige = 0; const lim = () => S ? Math.max(S.W, S.H) * 1.8 : 14000;
    const doigts = new Map(); let ec = 0, an = 0; // écart et angle entre les deux doigts
    const tourner = (a, e) => { but.az += a; but.el = Math.max(.16, Math.min(1.54, but.el + e)); };
    const glisse = (dx, dy) => { dy /= Math.max(.35, Math.sin(but.el)); const k = v.d / cv.clientHeight * .8, c = Math.cos(but.az), s = Math.sin(but.az); but.t.x = Math.max(-S.W / 2, Math.min(S.W / 2, but.t.x - (dx * c + dy * s) * k)); but.t.z = Math.max(-S.H / 2, Math.min(S.H / 2, but.t.z - (-dx * s + dy * c) * k)); };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); libre = true; doigts.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY, doigts.size]); if (vol) { vol = null; surVol(false); } ec = 0; if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ec = Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); an = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
    cv.addEventListener('pointermove', e => { const p = doigts.get(e.pointerId); if (!p || !S) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; 
      if (doigts.size === 1) { if (e.buttons === 2 || e.shiftKey) tourner(-dx * .006, dy * .005); else glisse(dx, dy); return; }
      // Deux doigts : écarter pour zoomer, tourner pour pivoter, monter ou descendre ensemble pour incliner
      const [a, b] = [...doigts.values()], n = Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), g = Math.atan2(b[1] - a[1], b[0] - a[0]); a[4] = b[4] = 9;
      if (ec) { but.d = Math.max(600, Math.min(lim(), but.d * ec / n)); tourner(Math.atan2(Math.sin(g - an), Math.cos(g - an)), dy / 2 * .006); } ec = n; an = g;
    });
    const fin = e => {
      const p = doigts.get(e.pointerId); doigts.delete(e.pointerId); ec = 0;
      if (!p || !S || e.type !== 'pointerup' || p[4] || Math.hypot(p[0] - p[2], p[1] - p[3]) > 7) return;
      const r = cv.getBoundingClientRect();
      let m = 24, j = -1; if (sel < 0) R.forEach((x, i) => { for (let k = 0; k < x.pts.length; k += 2) { const q = x.pts[k].clone().project(cam), d = Math.hypot((q.x + 1) / 2 * r.width + r.left - e.clientX, (1 - q.y) / 2 * r.height + r.top - e.clientY); if (q.z < 1 && d < m) { m = d; j = i; } } });
      if (j >= 0) return surChoix(j);
      if (sel >= 0 && !fond) { let q = 26, o = -1; const P = R[sel].pts; for (let k = 0; k < P.length; k++) { const a = P[k].clone().project(cam), d = Math.hypot((a.x + 1) / 2 * r.width + r.left - e.clientX, (1 - a.y) / 2 * r.height + r.top - e.clientY); if (a.z < 1 && d < q) { q = d; o = k; } } if (o >= 0) return surTrace(R[sel].cum[o]); }
      const ra = new T.Raycaster(); ra.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const i = ra.intersectObject(S.sol)[0]; if (i) surPoint([S.c[0] + i.point.x / S.kx, S.c[1] - i.point.z / M]);
    };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin); cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); vol = null; surVol(false); but.d = Math.max(600, Math.min(lim(), but.d * Math.exp(e.deltaY * .001))); }, { passive: false });

    function etiquettes() { const w = cv.clientWidth, H = cv.clientHeight, pl = []; for (const k of etiq) { const q = k.p.clone().project(cam), x = (q.x + 1) / 2 * w, y = (1 - q.y) / 2 * H, l = k.e.textContent.length * 7.5, ok = q.z < 1 && x > l / 2 && x < w - l / 2 && y > 10 && y < H - 30 && !(x + l / 2 > w - 60 && y < 250) && pl.length < 16 && pl.every(r => Math.abs(r[0] - x) > (r[2] + l) / 2 + 6 || Math.abs(r[1] - y) > 19); k.e.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { pl.push([x, y, l]); k.e.style.transform = `translate(${x - l / 2}px,${y - 10}px)`; } } }
    function tour(t) {
      requestAnimationFrame(tour); if (!actif || document.hidden) return; const dt = Math.min(.05, (t - pr) / 1000 || 0); pr = t;
      const w = boite.clientWidth, H = boite.clientHeight, cl = w + 'x' + H + leger; if (!w || !H) return; if (cv.dataset.t !== cl) { cv.dataset.t = cl; rd.setPixelRatio(leger ? 1 : Math.min(2, devicePixelRatio)); rd.setSize(w, H, false); cam.aspect = w / H; cam.updateProjectionMatrix(); }
      if (S) {
        if (!calme && !leger) { vent.value += dt * 1.6; if (S.eau) S.eau.offset.y = (S.eau.offset.y + dt * .28) % 1; S.nuages.forEach((n, i) => { n.position.x += dt * (16 + i * 2); if (n.position.x > S.W / 2 + 400) n.position.x = -S.W / 2 - 400; n.visible = !R.length && v.d > 3500 && v.el < 1.3; });
          S.betes.forEach(b => { b.p -= dt; if (b.p < -4) { b.p = 3 + Math.random() * 7; b.a = Math.hypot(b.x - b.x0, b.y - b.y0) > 60 ? Math.atan2(b.y0 - b.y, b.x0 - b.x) : Math.random() * 6.3; } if (b.p < 0) { b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt; } b.g.position.set(b.x, h(b.x, b.y) + (b.p < 0 ? Math.abs(Math.sin(t / 160)) * 1.5 : 0), b.y); b.g.rotation.y = -b.a; });
          S.ois.forEach(o => { const a = t / 1000 * o.v - o.d; o.g.position.set(o.cx + Math.cos(a) * o.ra, o.z + Math.sin(a * 3) * 25, o.cy + Math.sin(a) * o.ra); o.g.rotation.y = -a - Math.PI / 2; const k = Math.sin(t / 1000 * o.s + o.d * 9) * .5 + .12; o.al[0].rotation.x = k; o.al[1].rotation.x = -k; }); }
        const r = R[sel];
        if (r) { if (vol) { vol.d += dt * Math.max(230, r.L / 90); if (vol.d >= r.L) cadrer(r); else { av = vol.d; const a = place(r, vol.d), b = place(r, Math.min(r.L, vol.d + 450)); but.t.copy(a); const c = Math.atan2(a.x - b.x, a.z - b.z); but.az += Math.atan2(Math.sin(c - but.az), Math.cos(c - but.az)) * Math.min(1, dt * .9); but.el = .5; but.d = 1500; } } else if (!calme && t > fige) av += dt * Math.max(170, r.L / 70); if (av > r.L) av = 0; boule.position.copy(place(r, av)); boule.scale.setScalar(Math.max(.6, v.d / 6000)); }
        pin.scale.setScalar(Math.max(.6, v.d / 7000));
        const f = 1 - Math.exp(-dt * (vol ? 3 : doigts.size ? 16 : 5)); v.t.lerp(but.t, f); for (const k of ['az', 'el', 'd']) v[k] += (but[k] - v[k]) * f; cam.position.set(v.t.x + Math.sin(v.az) * Math.cos(v.el) * v.d, v.t.y + Math.sin(v.el) * v.d, v.t.z + Math.cos(v.az) * Math.cos(v.el) * v.d);
        { const L = Math.max(S.W, S.H); sc.fog.near = v.d + L * .25; sc.fog.far = v.d + L * 1.5; }
        pixel.value = 2 * Math.tan(21 * RAD) / H;
        if (fond) detailler();
        const fl = R[sel]?.fl; if (fl) { for (let j = 0; j < fl.n; j++) { O.position.copy(fl.p[j]); O.quaternion.copy(fl.q[j]); O.scale.setScalar(cam.position.distanceTo(fl.p[j]) * 4.8 / H); O.updateMatrix(); for (const I of fl.m) I.setMatrixAt(j, O.matrix); } for (const I of fl.m) I.instanceMatrix.needsUpdate = true; O.rotation.set(0, 0, 0); O.scale.setScalar(1); }
        const sol = h(Math.max(-S.W / 2, Math.min(S.W / 2, cam.position.x)), Math.max(-S.H / 2, Math.min(S.H / 2, cam.position.z))) + 120; if (cam.position.y < sol) cam.position.y = sol; cam.lookAt(v.t);
      }
      rd.render(sc, cam); if (S) { etiquettes(); if (Math.abs(v.az - cap) > .002) surCap(cap = v.az); }
    }
    requestAnimationFrame(tour);
    return {
      historique: (h, traces, carres) => { hist = h && { h, traces, carres }; if (S) vetir(S); },
      style: async (n, info = () => {}) => {
        ST = STYLES[n] || STYLES.nature; sc.background.set(ST.ciel); sc.fog.color.set(ST.brume); hemi.intensity = ST.jour ? 2.1 : 1.9; so.intensity = ST.jour ? 1.7 : 1.1;
        if (S) await secteur(S.b, info, true);
      },
      plan: photo => { if (fond) { fond.photo = photo; fond.attend = 0; } },
      // Placement précis : vue du dessus rapprochée, le point visé est au centre de l'écran
      viser: p => { if (!S) return; vol = null; surVol(false); libre = true; const [x, y] = loc(p); but.t.set(Math.max(-S.W / 2, Math.min(S.W / 2, x)), h(x, y), Math.max(-S.H / 2, Math.min(S.H / 2, y))); but.az = 0; but.el = 1.54; but.d = Math.min(but.d, 1500); pin.visible = gP.visible = false; S.deco.visible = false; fond ||= { photo: false, m: [], ordre: 10 }; },
      milieu: () => { if (!S) return null; const ra = new T.Raycaster(); ra.setFromCamera(new T.Vector2(0, 0), cam); const i = ra.intersectObject(S.sol)[0]; return i ? [S.c[0] + i.point.x / S.kx, S.c[1] - i.point.z / M] : null; },
      finViser: () => { fond?.m.forEach(jeter); fond = null; surFond(''); if (S) S.deco.visible = !leger; but.el = .7; gP.visible = true; pin.visible = !!posee; cadrer(R[sel] || null); },
      nord: () => { if (vol) { vol = null; surVol(false); } but.az = Math.round(but.az / (2 * Math.PI)) * 2 * Math.PI; },
      secteur, contient, depart, recadrer: doux => { if (!doux || (!libre && !vol)) cadrer(R[sel] || null); }, parcours, choisir, tout: () => { but.el = .7; cadrer(null); }, dessus: o => { but.el = o ? 1.54 : .7; if (o) but.az = 0; cadrer(R[sel] || null); },
      survoler: f => { surVol = f; if (sel < 0) return; if (vol) return cadrer(R[sel]); vol = { d: 0 }; f(true); }, curseur: d => { av = d; fige = performance.now() + 4000; },
      alleger: (o, info = () => {}) => { leger = o; if (!S) return; peau(); if (!o && !S.decore) decorer(jeton, S.b.map(x => x.toFixed(4)).join(), info).catch(() => info('')); }, get etat() { return S && { depart: posee, plan: fond?.pret || null, large: Math.round(Math.max(S.W, S.H)), haut: R[sel] ? R[sel].pts.filter(k => { const q = k.clone().project(cam); return Math.abs(q.x) < 1 && q.y < 1 && (1 - q.y) / 2 * boite.clientHeight < boite.clientHeight - bas(); }).length / R[sel].pts.length : null, fleches: R[sel]?.fl ? (() => { const m = new T.Matrix4(), p = new T.Vector3(), r = R[sel]; let ok = 0; for (let j = 0; j < r.fl.n; j++) { r.fl.m[1].getMatrixAt(j, m); p.setFromMatrixPosition(m); const z = new T.Vector3().setFromMatrixColumn(m, 2), d = r.L * (j + .5) / r.fl.n; if (z.dot(place(r, Math.min(r.L, d + 25)).sub(place(r, d))) > 0) ok++; } return ok / r.fl.n; })() : null, vue: { az: but.az, el: but.el, d: but.d, x: but.t.x, z: but.t.z }, visible: R[sel] ? R[sel].pts.filter(k => { const q = k.clone().project(cam); return Math.abs(q.x) < 1 && Math.abs(q.y) < 1; }).length / R[sel].pts.length : null, decor: !!S.tex, betes: S.betes.length, parcours: R.length, etiquettes: etiq.length }; },
    };
  }
  root.Scene3D = { creer };
})(self);
