(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], V = s => $('#' + s);
  const M = 111195, fr = (n, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
  const COULEURS = ['#e5481d', '#1769d2', '#8a2be2', '#d4147f', '#00808a', '#b35a00', '#4338ca', '#c01f2e', '#0f7a4d', '#7a4a2b', '#a100a8', '#005f9e', '#e0701b', '#5b6b00', '#3b3f46'];
  const CRIT = [['seance', 'Séance'], ['distance', 'Distance'], ['dplus', 'D+'], ['route', 'Route']];
  const MANQUE = { cotes: 'côte de la séance modifiée', distance: 'distance', dplus: 'dénivelé', route: 'trop de route', echauffement: 'échauffement vallonné', liaison: 'pas plat entre les côtes', retour: 'retour vallonné', montee: 'une montée plus grosse que les côtes de la séance' };
  const dire = m => m === 'route' && E.sport === 'course' ? 'pas assez de route' : MANQUE[m];
  const critere = m => ['distance', 'dplus', 'route'].includes(m) ? m : 'seance';
  const PENTES = [[-4, '#bcd5df', 'Descente'], [4, '#dbe5d5', 'Plat'], [8, '#f0cf72', '4 à 8 %'], [13, '#e8954e', '8 à 13 %'], [Infinity, '#cf4a34', '13 % et +']];
  const NIV = [['frequente', 'Fréquenté', '#0f7a4d'], ['balise', 'Balisé', '#4aa36b'], ['connu', 'Connu', '#d9b13b'], ['a_verifier', 'À vérifier', '#d4551f']];

  // ---------- Réglages, gardés sur l'appareil ----------
  const DEFAUT = { eco3d: false, nom: 'Saint-Dié-des-Vosges', centre: [6.9497, 48.2889], rayon: 3, autour: 3, zone: 'vol', minutes: 20, sport: 'trail', modele: 'arome', km: 12, dmin: 200, dmax: 400, route: 10, tech: false, seance: false, ech: 20, nbc: 2, lmin: 300, lmax: 500, pmin: 10, pmax: 15, ret: 15, rep: true, allure: 6.5, style: 'nature', velo: 'route', vplatRoute: 26, vplatVtt: 16, kmRoute: 60, dminRoute: 400, dmaxRoute: 1000, kmVtt: 25, dminVtt: 200, dmaxVtt: 800, routeVtt: 30, vrando: 4.5, mesure: true, infoVelo: 'heure', infoEco: 'km', infoPied: 'duree', eco: false, inedit: true, tuiles: false, transp: 0, vue: 'pente', profilEd: true, traces: false, carres: false, stock: false, exig: { seance: 1, distance: 1, dplus: 1, route: 1 }, garderCarte: false, sombre: false, alertes: self.Natif ? 'tout' : 'vibre', leger: navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '') };
  let E = structuredClone(DEFAUT), histo = null;
  try { const s = JSON.parse(localStorage.getItem('trail-reglages')); if (s) { for (const k in s) if (k in DEFAUT && typeof s[k] !== typeof DEFAUT[k]) delete s[k]; E = { ...E, ...s, exig: { ...E.exig, ...s.exig } }; if ('voix' in E) { if (!s.alertes) E.alertes = E.voix ? 'tout' : 'vibre'; delete E.voix; } if ('neuf' in E) { E.inedit = E.neuf !== 'non'; E.tuiles = E.neuf === 'tuiles'; delete E.neuf; } if (E.style === 'nuit') { E.style = 'nature'; E.sombre = true; } } } catch { /* réglages illisibles : valeurs par défaut */ }
  const garder = () => { try { localStorage.setItem('trail-reglages', JSON.stringify(E)); } catch { /* stockage refusé */ } };
  const CURS = { rayon: v => '± ' + fr(v, v % 1 ? 1 : 0) + ' km', minutes: v => v + ' min', km: v => v + ' km', route: v => v + ' %', transp: v => v + ' %' };
  // Mode sombre : les menus et la carte ; la photo aérienne reste telle quelle
  const fondCarte = () => !E.sombre || ['satellite', 'osm', 'cyclosm', 'officiel'].includes(E.style) ? E.style : E.style === 'topo' ? 'sombreTopo' : 'nuit';
  function peindreSombre() { document.body.classList.toggle('sombre', E.sombre); $('meta[name=theme-color]').content = E.sombre ? '#131a17' : '#fbfbf8'; self.Natif?.sombre?.(E.sombre); }
  const NOMBRES = ['dmin', 'dmax', 'ech', 'nbc', 'lmin', 'lmax', 'pmin', 'pmax', 'ret', 'allure'];

  V('exig').innerHTML = CRIT.map(([k, n]) => `<div class="cr" data-k="${k}"><span>${n}</span><div class="s" data-e="${k}">${['Exigé', 'Souhaité', 'Peu importe'].map((t, i) => `<button type="button" data-v="${2 - i}">${t}</button>`).join('')}</div></div>`).join('');
  // Distance et dénivelé retenus à part pour la route et le VTT
  const deV = k => E[k + (E.velo === 'vtt' ? 'Vtt' : 'Route')], cleV = k => k + (E.velo === 'vtt' ? 'Vtt' : 'Route'), BORNES = { route: [15, 150], vtt: [10, 60] };
  // Temps d'une activité : minutes par kilomètre à plat (a) et pour 100 m de montée (b), mesurés dans l'historique ou d'après les réglages
  const CLEV = { rando: 'vrando', route: 'vplatRoute', vtt: 'vplatVtt' }, BORNEV = { rando: [2, 8], route: [8, 45], vtt: [8, 45] }, genre = () => E.sport === 'velo' ? E.velo : E.sport;
  const mesureDe = g => E.mesure && histo?.allures?.[g], rythme = g => mesureDe(g) || (CLEV[g] ? { a: 60 / E[CLEV[g]], b: { rando: 10, route: 60 / 14, vtt: 6 }[g] } : { a: E.allure, b: E.allure });
  const lenteur = (t, m, q) => m ? (t / m) ** q : 1; // plus c'est long, plus le rythme baisse
  // Minutes prévues : total, et entre deux distances (en mètres) du tracé. Par tranche de pente si l'historique le permet, sinon distance et montée
  // Résultat gardé sur le parcours lui-même, sans être copié ni enregistré avec lui : il disparaît avec le parcours
  const PREVU = Symbol('prévu'); function prevoir(p, g) {
    const r = rythme(g), c = p[PREVU]; if (c && c.pts === p.pts && c.g === g && c.f === r.f && c.a === r.a && c.b === r.b && c.km === p.km && c.plus === p.plus) return c;
    const o = { pts: p.pts, g, f: r.f, a: r.a, b: r.b, km: p.km, plus: p.plus }, l = p.km * r.a + p.plus / 100 * r.b; let k = lenteur(l, r.tm, r.q); o.total = l * k; o.entre = (x, y, m) => ((y - x) / 1000 * r.a + m / 100 * r.b) * k;
    if (r.f && p.pts.length > 1 && p.pts.every(q => q[2] != null)) {
      const d = Pentes.long(p.pts), s = Pentes.pas(d, (i, u) => p.pts[i - 1][2] + (p.pts[i][2] - p.pts[i - 1][2]) * u), n = s.r.length, e = p.km / n, cu = [0]; for (const i of s.r) cu.push(cu[cu.length - 1] + e * r.f[i]); k = lenteur(cu[n], r.tmf, r.qf); const L = d[d.length - 1], en = x => { const v = Math.min(n, Math.max(0, x / L * n)), i = Math.min(n - 1, Math.floor(v)); return cu[i] + (cu[i + 1] - cu[i]) * (v - i); };
      o.total = cu[n] * k; o.entre = (x, y) => (en(y) - en(x)) * k;
    }
    Object.defineProperty(p, PREVU, { value: o, configurable: true }); return o;
  }
  const pied = p => ['trail', 'course', 'rando'].find(s => s === p?.d?.sport) || (E.sport === 'velo' ? 'trail' : E.sport), mnKm = v => { const t = Math.round(v * 60); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  // Vitesse par tranche de pente : une colonne par tranche, pâle quand l'historique en contient trop peu
  function peindrePentes(m, g) {
    const e = V('mesPentes'); e.hidden = !m?.f; if (!m?.f) return; const vite = Math.max(...m.f.map(v => 60 / v)), T = m.kb.reduce((s, v) => s + v, 0), dit = v => CLEV[g] ? fr(60 / v, 1) : mnKm(v), teintes = [-20, -12, -6, -3, 0, 5, 10, 16, 25].map(v => PENTES.find(x => v < x[0])[1]);
    e.innerHTML = `<div>${m.f.map((v, i) => `<span${m.kb[i] < Math.max(3, T * .01) ? ' class="peu"' : ''}><b>${dit(v)}</b><i style="height:${Math.round(8 + 60 / v / vite * 56)}px;background:${teintes[i]}"></i><small>${Pentes.NOMS[i].replace('-', '\u2212')}</small></span>`).join('')}</div><p class="p">${CLEV[g] ? 'km/h' : 'min/km'} selon la pente, en %.${m.kb.some(v => v < Math.max(3, T * .01)) ? ' Pâle : trop peu de sorties, valeur usuelle.' : ''}</p>`;
  }
  function peindre() {
    for (const k in CURS) { V(k).value = E[k]; $(`output[for=${k}]`).textContent = CURS[k](E[k]); }
    for (const k of NOMBRES) if (document.activeElement !== V(k)) V(k).value = E[k];
    document.body.dataset.sport = E.sport; const g = genre(), m = histo?.allures?.[g]; if (document.activeElement !== V('vplat') && CLEV[g]) V('vplat').value = E[CLEV[g]];
    V('mesL').hidden = !m; V('alL').hidden = !!CLEV[g] || !!(m && E.mesure); V('vpL').hidden = !CLEV[g] || !!(m && E.mesure); if (m) V('mesDit').textContent = `${CLEV[g] ? fr(60 / (m.f?.[4] || m.a), 1) + '\u00a0km/h' : mnKm(m.f?.[4] || m.a) + '\u00a0/km'} à plat, ${m.f ? 'puis selon la pente' : `plus ${fr(m.b, 1)}\u00a0min par 100\u00a0m de montée`}. ${m.n} sorties, écart habituel de ${fr(m.ec * 100)}\u00a0%.`;
    peindrePentes(m && E.mesure ? m : null, g);
    for (const k of ['eco', 'mesure', 'tech', 'seance', 'rep', 'leger', 'inedit', 'tuiles', 'traces', 'carres']) V(k).checked = E[k];
    $$('#act button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === g));
    V('neufDit').textContent = E.inedit && E.tuiles ? "D'abord les nouvelles tuiles puis, à égalité, les chemins inédits. Ta demande passe toujours avant." : E.inedit || E.tuiles ? 'Ta demande passe toujours avant.' : 'Tes anciennes sorties ne changent rien au classement.';
    $$('[data-si]').forEach(e => e.hidden = !e.dataset.si.split(' ').includes(E.sport)); $$('[data-sv]').forEach(e => e.hidden = e.dataset.sv !== E.velo);
    [V('kmv').min, V('kmv').max] = BORNES[E.velo]; V('kmv').value = deV('km'); $('output[for=kmv]').textContent = deV('km') + ' km'; for (const k of ['dmin', 'dmax']) if (document.activeElement !== V(k + 'v')) V(k + 'v').value = deV(k); V('routev').value = E.routeVtt; $('output[for=routev]').textContent = E.routeVtt + ' %'; V('techv').checked = E.tech;
    $$('#exact button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === '0') === !E.rayon)); V('rayon').closest('.g').hidden = !E.rayon; $$('#zone button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === E.zone)); V('minL').hidden = E.zone !== 'voiture'; V('rayL').hidden = !V('minL').hidden;
    V('seanceDetail').hidden = !E.seance; $('[data-k=seance]').hidden = !E.seance || E.sport === 'velo' || E.sport === 'rando'; $('[data-k=route]').hidden = E.sport === 'velo' && E.velo === 'route';
    $$('[data-e]').forEach(s => [...s.children].forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === E.exig[s.dataset.e])));
    V('vue').dataset.style = E.style; V('srcV').hidden = E.style !== 'cyclosm'; $$('#styles button[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === E.style));
    if (document.activeElement !== V('lieu')) V('lieu').value = E.nom;
  }
  const change = o => { Object.assign(E, o); garder(); peindre(); if ('sport' in o) stocker(); if (['centre', 'rayon', 'zone', 'minutes'].some(k => k in o)) peindreIso(); };
  // Zone accessible en voiture : dessinée sur la carte dès que le départ ou la durée change
  let attIso = 0; const enVoiture = () => E.zone === 'voiture' && E.rayon > 0;
  function peindreIso() {
    const n = ++attIso; scene?.zoneVoiture(null); V('isoDit').textContent = ''; if (!enVoiture()) return; V('isoDit').textContent = 'Calcul de la zone';
    setTimeout(async () => { if (n !== attIso) return; let z = null; try { z = await Isochrone.zoneDe(E.centre, E.minutes); } catch { /* aucune route */ } if (n !== attIso) return; V('isoDit').textContent = z?.cercle ? `Service indisponible : zone approximative, ${z.cercle} km à vol d'oiseau` : z ? 'Sans trafic, dans la zone colorée' + (E.minutes === +V('minutes').max ? '. Touche le chiffre pour aller jusqu\'à 180 min' : '') : 'Aucune route accessible en voiture ici'; scene?.zoneVoiture(z, !res.length); }, 450);
  }
  $$('#zone button').forEach(b => b.onclick = () => change({ zone: b.dataset.v }));
  for (const k in CURS) V(k).oninput = e => change({ [k]: +e.target.value });
  for (const k of NOMBRES) V(k).onchange = e => { const i = e.target, v = parseFloat(i.value.replace(',', '.')); i.blur(); change(isFinite(v) ? { [k]: Math.min(+i.max, Math.max(+i.min, v)) } : {}); };
  for (const k of ['eco', 'mesure', 'tech', 'seance', 'rep', 'inedit', 'tuiles']) V(k).onchange = e => change({ [k]: e.target.checked });
  $$('#exact button').forEach(b => b.onclick = () => change(b.dataset.v === '0' ? { autour: E.rayon || E.autour, rayon: 0 } : { rayon: E.rayon || E.autour || 3 }));
  $$('#act button').forEach(b => b.onclick = () => { const v = b.dataset.v; change(v === 'route' || v === 'vtt' ? { sport: 'velo', velo: v } : { sport: v }); });
  V('kmv').oninput = e => change({ [cleV('km')]: +e.target.value }); V('routev').oninput = e => change({ routeVtt: +e.target.value }); V('techv').onchange = e => change({ tech: e.target.checked });
  for (const k of ['dmin', 'dmax']) V(k + 'v').onchange = e => { const i = e.target, v = parseFloat(i.value.replace(',', '.')); i.blur(); change(isFinite(v) ? { [cleV(k)]: Math.min(+i.max, Math.max(+i.min, v)) } : {}); };
  V('vplat').onchange = e => { const v = parseFloat(e.target.value.replace(',', '.')); e.target.blur(); const g = genre(), [min, max] = BORNEV[g] || []; change(isFinite(v) && min ? { [CLEV[g]]: Math.min(max, Math.max(min, v)) } : {}); };
  // Curseurs : seul le rond répond, et seulement à un geste horizontal. Toucher la barre ou faire défiler la page ne change rien
  let tireC = null;
  for (const c of $$('label input[type=range]')) {
    const l = c.closest('label'), o = l.querySelector('output'), min = () => +c.min, max = () => +c.max, haut = () => +c.dataset.haut || +c.max, pas = +c.dataset.pas || +c.step, R = 28; let g = null;
    const mettreC = v => { v = Math.min(max(), Math.max(min(), v)); if (Math.abs(v - c.value) < 1e-9) return; c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); };
    l.addEventListener('pointerdown', e => { g = null; if (!e.isPrimary || e.button) return; const r = c.getBoundingClientRect(), x = r.left + R / 2 + (c.value - min()) / (max() - min()) * (r.width - R); if (Math.abs(e.clientX - x) < 26 && Math.abs(e.clientY - r.top - r.height / 2) < 24) g = { id: e.pointerId, x: e.clientX, y: e.clientY, v: +c.value, k: (max() - min()) / (r.width - R) }; });
    l.addEventListener('pointermove', e => {
      if (g?.id !== e.pointerId) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.o) { if (Math.hypot(dx, dy) < 6) return; if (Math.abs(dx) < Math.abs(dy) * 1.5) return g = null; g.o = 1; tireC = c; l.setPointerCapture(e.pointerId); l.classList.add('tenu'); }
      mettreC(Math.round((g.v + dx * g.k) / pas) * pas);
    });
    const finC = () => { g = null; if (tireC === c) tireC = null; l.classList.remove('tenu'); }; for (const t of ['pointerup', 'pointercancel']) l.addEventListener(t, finC);
    // Toucher le chiffre pour taper la valeur ; data-haut : la saisie va plus loin que le curseur
    o.title = 'Taper une valeur'; o.addEventListener('click', e => {
      e.preventDefault(); const i = document.createElement('input'); i.className = 'saisie'; i.inputMode = +c.step % 1 ? 'decimal' : 'numeric'; i.enterKeyHint = 'done'; i.autocomplete = 'off'; i.value = String(c.dataset.haut ? E[c.id] : +c.value).replace('.', ','); i.ariaLabel = `${l.querySelector('span').firstChild.textContent}, de ${fr(min(), min() % 1 ? 1 : 0)} à ${fr(haut())}`; o.hidden = true; o.after(i); i.focus(); i.select(); let fini = false;
      const clore = ok => { if (fini) return; fini = true; const v = parseFloat(i.value.replace(',', '.')); i.remove(); o.hidden = false; if (!ok || !isFinite(v)) return; const w = Math.round(v / c.step) * c.step; if (c.dataset.haut) change({ [c.id]: Math.min(haut(), Math.max(min(), w)) }); else mettreC(w); }; i.onblur = () => clore(true); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); clore(true); } else if (e.key === 'Escape') clore(false); };
    });
  }
  $$('[data-e] button').forEach(b => b.onclick = () => change({ exig: { ...E.exig, [b.parentNode.dataset.e]: +b.dataset.v } }));

  // ---------- Carte ----------
  const natif = self.Natif || null, iphone = !natif && (/iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)); let enSuivi = null, pause = null, ed = null, vise = false, scene = null, res = [], sel = -1, tous = false;
  // Carte IGN au 1:25 000 : la clé reste sur cet appareil, ni publiée ni mise dans la sauvegarde. Sans elle, ou si l'IGN la refuse, la carte Topo reste affichée
  let cleIGN = '', etatIgn = ''; try { cleIGN = localStorage.getItem('trail-ign') || ''; } catch { /* stockage refusé */ }
  const ditIgn = () => { V('ignF').hidden = E.style !== 'officiel'; V('ignDit').textContent = etatIgn || (cleIGN ? 'Clé enregistrée sur cet appareil.' : 'Sans clé, la France reste en IGN Topo.'); V('ignB').textContent = cleIGN && !V('ignC').value.trim() ? 'Retirer' : 'OK'; };
  V('ignC').oninput = ditIgn; V('ignF').onsubmit = e => { e.preventDefault(); const v = V('ignC').value.trim(); if (v && !/^[\w-]{4,80}$/.test(v)) { etatIgn = "Cette clé n'a pas la bonne forme."; return ditIgn(); } if (!v && !cleIGN) return; cleIGN = v; etatIgn = ''; V('ignC').value = ''; V('ignC').blur(); try { v ? localStorage.setItem('trail-ign', v) : localStorage.removeItem('trail-ign'); } catch { /* stockage refusé */ } scene?.ign(v); ditIgn(); };
  const info = t => { V('etatCarte').textContent = t; V('etatCarte').hidden = !t; };
  const boite = (c, m) => { const y = m / M, x = y / Math.cos(c[1] * Math.PI / 180); return [c[0] - x, c[1] - y, c[0] + x, c[1] + y]; };
  try { scene = Scene3D.creer(V('vue'), { style: fondCarte(), leger: E.leger, centre: E.centre, bas: () => cache(), tete: () => enSuivi?.velo && !V('vb').hidden ? V('vb').offsetHeight : 0, surFond: t => info(t), ign: cleIGN, surIgn: e => { etatIgn = e; ditIgn(); if (e) info(e); setTimeout(() => info(''), 7000); }, surCadre: () => vise ? photoIci() : peser(), surMeteo: e => etatMeteo(e), meteoLibre: () => libreM(), surSuivi: o => { V('suCentre').hidden = o; }, surCarte: q => { if (ed && !V('aimant').checked) retoucher('inserer', ed.choisi, q); }, surTrace: d => ed ? retoucher('ajouter', d) : document.querySelector('#detail article')?.viser(d), surCap: a => { $('#nord svg').style.transform = `rotate(${a}rad)`; }, surChoix: i => choisir(i), surPoint: p => { if (vise) scene.viser(p); } }); } catch (e) { console.warn(e); info('La carte 3D ne démarre pas sur ce navigateur. La recherche fonctionne quand même.'); }
  const montrer = async (b, entier) => { if (!scene) return; try { await scene.secteur(b, info, entier); } catch (e) { info(/France/.test(e.message) ? e.message : 'Carte indisponible : vérifie le réseau.'); } };
  // exact : une adresse numérotée, ma position ou un point posé à la main font partir le parcours de là, pas des environs
  async function partir(c, nom, precis, exact) {
    if (!V('attente').hidden) { couper(); vider(); }
    c = c.map(v => +v.toFixed(5)); change({ centre: c, nom, ...(exact ? { autour: E.rayon || E.autour, rayon: 0 } : { rayon: E.rayon || E.autour || 3 }) }); V('lieu').value = nom; scene?.depart(c); if (haut === 2) poser(1, false);
    if (!(precis && scene?.contient(boite(c, 1500)))) { vider(); await montrer(boite(c, 5000)); }
  }
  function poserPoint(c) {
    partir(c, 'Point sur la carte', true, true); const m = E.centre; if (V('attente').hidden && scene?.contient(boite(c, 1500))) scene.devoiler(c);
    // Nom lisible du point, si le réseau répond
    fetch(`https://data.geopf.fr/geocodage/reverse?index=address&limit=1&lon=${m[0]}&lat=${m[1]}`).then(r => r.json()).then(j => { const f = j.features?.[0]; if (f && E.centre === m && Parcours.dist(f.geometry.coordinates, m) < 400) change({ nom: 'Près de ' + f.properties.label }); }).catch(() => {});
  }
  const viser = o => { vise = o; document.body.classList.toggle('vise', o); V('viseur').toggleAttribute('hidden', !o); V('valider').hidden = !o; if (o) { V('styles').hidden = true; scene.viser(); $('#fondPlan [data-v=plan]').click(); photoIci(); } else scene.finViser(); };
  // La photo aérienne ne couvre que la France
  const photoIci = () => { if (!vise) return; const p = scene.milieu(), o = !!p && Monde.enFrance(p); V('fondPlan').hidden = !o; if (!o && $('#fondPlan [data-v=photo]').getAttribute('aria-pressed') === 'true') $('#fondPlan [data-v=plan]').click(); };
  V('placer').onclick = () => { if (scene?.etat) viser(true); else erreur("La carte n'est pas encore prête."); };
  $$('#fondPlan button').forEach(b => b.onclick = () => { $$('#fondPlan button').forEach(x => x.setAttribute('aria-pressed', x === b)); scene.plan(b.dataset.v === 'photo'); });
  V('nonPoint').onclick = () => viser(false);
  V('okPoint').onclick = () => { const p = scene.milieu(); viser(false); if (p) poserPoint(p); else erreur("Ce point est hors de la carte. Cherche d'abord une ville proche."); };
  // Carte en grand : on passe d'un parcours à l'autre sans quitter la carte
  function fiche() {
    const l = visibles(), p = l.find(p => p.n === sel); V('fiche').hidden = !l.length; V('fiche').style.setProperty('--c', p ? p.couleur : '');
    V('fiches').innerHTML = p ? `<b>${xml(nomDe(p))}${p.titre ? ` : ${fr(p.km, 1)} km, ${dplus(p)} m D+` : ''}</b><small>${fr(p.route * 100)} % de route. Voir le détail</small>` : `<b>${l.length} parcours</b><small>Voir la liste</small>`;
  }
  const grand = o => { document.body.classList.toggle('grand', o); V('grand').setAttribute('aria-pressed', o); V('grand').ariaLabel = V('grand').title = o ? 'Réduire la carte' : 'Carte en grand'; if (o) fiche(); requestAnimationFrame(() => scene?.recadrer()); };
  V('grand').onclick = () => grand(!document.body.classList.contains('grand'));
  // Bouton retour d'Android : un appui revient d'un écran. Chaque écran ouvert dépose une étape dans l'historique du navigateur ; depuis la recherche, il n'y en a plus et Android quitte l'appli
  let precS = 'r', precM = 'r', prof = history.state?.n || 0, muet = false; const estGrand = () => document.body.classList.contains('grand'), enM = () => document.body.dataset.o === 'm', surO = () => enM() ? precM : document.body.dataset.o, surP = () => surO() === 'p', enListe = () => sel >= 0 && (res.length > 1 || res[0]?.garde === 'liste');
  const ETAPES = [
    [() => !V('menuP').hidden, () => menuP(false)], [() => !V('styles').hidden, () => menu(false)],
    [() => !!ed, () => quitterEd()], [() => !!enSuivi, () => demanderArret(!V('suivi').classList.contains('choix'))],
    [() => vise, () => viser(false)], [() => !V('garder').hidden, () => cadrerZone(false)],
    [() => !!choixS, () => finChoix()], [() => !!scene?.meteo?.on, () => meteo(false)], [estGrand, () => grand(false)],
    [enM, () => onglet(precM)], [() => surO() === 's' && !V('soFiche').hidden, () => listeS()], [() => surO() === 's', () => { onglet(precS); precS = 'r'; }],
    [() => surP() && enListe(), () => $('#detail .rt')?.click()], [() => surP() && !!recherche, () => revenir()], [surP, () => onglet('r')],
  ];
  const profondeur = () => ETAPES.filter(e => e[0]()).length + (surO() === 's' && precS === 'p' ? 1 + (enListe() ? 1 : 0) + (recherche ? 1 : 0) : 0);
  function accorder() { if (muet) return; const n = profondeur(); while (prof < n) history.pushState({ n: ++prof }, ''); if (prof > n) { muet = true; setTimeout(() => { muet = false; }, 1200); history.go(n - prof); prof = n; } }
  addEventListener('popstate', async e => { const n = e.state?.n || 0; if (muet) { muet = false; return accorder(); } const recul = n < prof; prof = n; if (recul) { const x = ETAPES.find(e => e[0]()); try { await x?.[1](); } catch (e) { console.warn(e); } } accorder(); });
  for (const t of ['click', 'change', 'submit', 'keyup']) document.addEventListener(t, () => { accorder(); setTimeout(accorder, 60); setTimeout(accorder, 450); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && ed) return quitterEd(); if (e.key === 'Escape' && vise) return viser(false); if (e.key === 'Escape' && !V('garder').hidden) return cadrerZone(false); if (e.key === 'Escape' && document.body.classList.contains('grand')) grand(false); });
  const voisin = d => { const n = visibles().length, i = visibles().findIndex(p => p.n === sel); if (n) choisir(i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n); };
  V('prec').onclick = () => voisin(-1); V('suiv').onclick = () => voisin(1); V('fiches').onclick = () => { onglet('p'); grand(false); };
  function vider() { V('versP').hidden = true; res = []; sel = -1; scene?.parcours([]); V('liste').replaceChildren(); V('detail').replaceChildren(); V('vol').hidden = true; V('entete').hidden = V('resume').hidden = false; V('titre').textContent = 'Parcours'; V('resume').textContent = 'Choisis tes réglages, puis lance la recherche.'; }

  // Recherche de lieu
  let minut, tour = 0;
  const PAYS = { BE: 'Belgique', LU: 'Luxembourg', DE: 'Allemagne', CH: 'Suisse', IT: 'Italie', MC: 'Monaco', ES: 'Espagne', AD: 'Andorre', GB: 'Royaume-Uni', IM: 'Île de Man', JE: 'Jersey', GG: 'Guernesey' };
  V('lieu').oninput = e => {
    clearTimeout(minut); const q = e.target.value.trim(), t = ++tour; if (q.length < 3) return V('props').hidden = true;
    minut = setTimeout(() => {
      // Deux annuaires à la fois : la France s'affiche dès qu'elle répond, les pays voisins s'ajoutent dessous s'ils répondent
      const P = { fr: null, hors: null }, un = x => Array.isArray(x) ? x[0] : x, propre = l => l.filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
      const montrer = () => { if (t !== tour) return; const vus = new Set(), l = [...(P.fr || []), ...(P.hors || [])]; if (!l.length && (P.fr === null || P.hors === null)) return; V('props').replaceChildren(...l.map(([n, c, exact]) => { if (vus.has(n)) return null; vus.add(n); const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { tour++; V('props').hidden = true; partir(c, n, false, exact); }; return b; }).filter(Boolean)); if (!l.length) V('props').textContent = P.fr === false ? 'Recherche indisponible.' : 'Aucun lieu trouvé.'; V('props').hidden = false; };
      const lire = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; return (await r.json()).features; };
      lire('https://data.geopf.fr/geocodage/search?index=poi,address&limit=6&q=' + encodeURIComponent(q)).then(l => l.map(f => { const p = f.properties; return [p.label || propre([un(p.name) || un(p.toponym), un(p.city), un(p.postcode)]), f.geometry.coordinates, p.type === 'housenumber']; })).catch(() => false).then(l => { P.fr = l; montrer(); });
      lire('https://photon.komoot.io/api/?limit=12&lang=fr&bbox=-10,35.5,19,61&q=' + encodeURIComponent(q)).then(l => l.filter(f => PAYS[f.properties.countrycode] && !Monde.enFrance(f.geometry.coordinates)).slice(0, 5).map(f => { const p = f.properties; return [propre([p.name || propre([p.street, p.housenumber]), p.city || p.county || p.state, PAYS[p.countrycode]]), f.geometry.coordinates, !!p.housenumber]; })).catch(() => false).then(l => { P.hors = l; montrer(); });
    }, 300);
  };
  V('lieu').onfocus = e => e.target.select();
  V('lieu').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); V('props').querySelector('button')?.click(); e.target.blur(); } };
  V('ici').onclick = () => { if (!navigator.geolocation) return erreur('Position indisponible sur cet appareil.'); info('Recherche de ta position'); navigator.geolocation.getCurrentPosition(p => { info(''); partir([p.coords.longitude, p.coords.latitude], 'Ma position', false, true); }, () => { info(''); erreur("Position refusée ou introuvable. Autorise-la dans le navigateur, ou choisis un lieu."); }, { enableHighAccuracy: true, timeout: 15000 }); };

  // ---------- Panneau glissant : baissé, à mi-hauteur, levé ----------
  const pan = V('panneau'), corps = $('main'), large = matchMedia('(min-width:900px)'); let haut = 1, ypos = 0;
  const cran = i => { const H = innerHeight; return [H - Math.min(H * .4, 178), Math.round(H * .46), Math.max(60, Math.min(120, H * .15))][i]; };
  const mettre = y => { ypos = y; document.body.style.setProperty('--y', y + 'px'); };
  function poser(i, cadre = true) { haut = i; document.body.dataset.p = i; V('poignee').ariaLabel = i === 2 ? 'Réduire le panneau' : 'Agrandir le panneau'; mettre(cran(i)); if (i < 2) corps.scrollTop = 0; if (cadre && i < 2) scene?.recadrer(true); }
  // Hauteur de carte cachée par le panneau, pour cadrer dans la partie visible
  function cache() { return vise ? 40 : ed ? V('editeur').offsetHeight + 20 : enSuivi ? V('suivi').offsetHeight + 20 : document.body.classList.contains('grand') ? 100 + (scene?.meteo?.on ? V('meteo').offsetHeight : 0) : large.matches ? 20 : innerHeight - cran(Math.min(haut, 1)) + 8; }
  V('poignee').onclick = () => poser(haut === 2 ? 1 : haut + 1);
  addEventListener('resize', () => poser(haut)); large.addEventListener('change', () => poser(haut));
  {
    let g = null;
    pan.addEventListener('touchstart', e => { g = large.matches || e.touches.length > 1 || e.target.closest('input[type=range],.profil') ? null : { y: e.touches[0].clientY, x: e.touches[0].clientX, d: ypos, t: e.timeStamp, v: 0, l: e.touches[0].clientY, o: 0, champ: !!e.target.closest('input') }; }, { passive: true });
    pan.addEventListener('touchmove', e => {
      if (tireC) g = null; if (!g) return; const y = e.touches[0].clientY, dy = y - g.y;
      if (!g.o) { if (Math.abs(dy) < 7 && Math.abs(e.touches[0].clientX - g.x) < 7) return; if (haut === 2 && !e.target.closest('#poignee') && (dy < 0 || corps.scrollTop > 0)) return g = null; g.o = 1; g.y = y; pan.classList.add('tire'); document.activeElement?.blur(); }
      if (e.cancelable) e.preventDefault(); const dt = e.timeStamp - g.t; if (dt > 0) g.v = g.v * .5 + (y - g.l) / dt * .5; g.t = e.timeStamp; g.l = y; mettre(Math.max(cran(2), Math.min(cran(0), g.d + y - g.y)));
    }, { passive: false });
    const fin = e => { if (!g?.o) return g = null; const v = e.timeStamp - g.t > 90 ? 0 : g.v, c = [0, 1, 2]; pan.classList.remove('tire'); g = null; const vise = ypos + v * 160; poser(c.sort((a, b) => Math.abs(cran(a) - vise) - Math.abs(cran(b) - vise))[0]); };
    pan.addEventListener('touchend', fin); pan.addEventListener('touchcancel', fin);
    corps.addEventListener('wheel', e => { if (!large.matches && haut < 2 && e.deltaY > 0) poser(2); }, { passive: true });
    corps.addEventListener('focusin', e => { if (!large.matches && e.target.matches('input:not([type=range]):not([type=checkbox])')) poser(2, false); });
  }

  // ---------- Recherche de parcours ----------
  let ouvrier = null, id = 0;
  const erreur = t => { V('err').textContent = t; V('err').hidden = !t; };
  const onglet = o => { finChoix(); if (o !== 's' && o !== 'm' && surO() === 's') listeS(); document.body.dataset.o = o; $$('[data-o]').forEach(e => { if (e !== document.body) e.hidden = e.dataset.o !== o; }); $('main').scrollTop = 0; };
  $$('[data-n]').forEach(b => b.onclick = () => { onglet(b.dataset.n); if (haut === 0) poser(1); });
  const emprise = d => (d.velo === 'route' ? Boucles : Parcours).emprise(d) + 500;
  function demande() {
    if (E.sport === 'velo') { const vtt = E.velo === 'vtt'; if (deV('dmin') > deV('dmax')) throw 'Le dénivelé minimum dépasse le maximum.'; return { nom: E.nom, sport: 'velo', velo: E.velo, vtt, centre: E.centre, rayon: E.rayon * 1000, km: deV('km'), dplus: [deV('dmin'), deV('dmax')], routeMax: vtt ? E.routeVtt / 100 : 1, nb: 15, inedit: E.inedit, tuiles: E.tuiles, eviterTechnique: vtt && E.tech, exigences: E.exig, graine: 1 + Math.floor(Math.random() * 1e6), seance: null }; }
    if (E.dmin > E.dmax) throw 'Le dénivelé minimum dépasse le maximum.';
    const seance = E.seance && E.sport !== 'rando'; if (seance && (E.lmin >= E.lmax || E.pmin >= E.pmax)) throw 'Longueur et pente des côtes : le minimum doit être plus petit que le maximum.';
    const kmE = E.ech / rythme(E.sport).a, kmR = E.ret / rythme(E.sport).a;
    if (seance && kmE + kmR + E.nbc * E.lmin / 1000 > E.km) throw `La séance ne tient pas dans ${E.km} km : augmente la distance ou réduis la séance.`;
    return { nom: E.nom, sport: E.sport, centre: E.centre, rayon: E.rayon * 1000, km: E.km, dplus: [E.dmin, E.dmax], routeMax: E.route / 100, nb: 15, inedit: E.inedit, tuiles: E.tuiles, eviterTechnique: E.sport !== 'course' && E.tech, exigences: E.exig, graine: 1 + Math.floor(Math.random() * 1e6),
      seance: seance ? { echauffement: Math.max(.3, kmE), retour: kmR, nb: Math.round(E.nbc), lmin: E.lmin, lmax: E.lmax, pmin: E.pmin / 100, pmax: E.pmax / 100, repeter: E.rep } : null };
  }
  let enPlus = null; // recherche de parcours supplémentaires en cours : { part }
  const attendre = o => { V('attente').hidden = !o; };
  // Une nouvelle action remplace la recherche en cours : le bouton n'est jamais bloqué
  function couper() { if (V('attente').hidden && !enPlus) return; enPlus = null; id++; ouvrier?.terminate(); ouvrier = null; attendre(false); }
  V('reglages').onsubmit = e => {
    e.preventDefault(); document.activeElement?.blur(); let d; try { d = demande(); erreur(''); } catch (t) { return erreur(String(t)); }
    if (enVoiture() && E.minutes > Isochrone.MAXI && Isochrone.dehors(d.centre)) return erreur(`Hors de France, le temps de route est limité à ${Isochrone.MAXI} minutes.`);
    if (enVoiture()) Object.assign(d, { minutes: E.minutes, rayon: E.minutes * 1300 });
    if (scene?.meteo.on) meteo(false);
    couper(); vider(); recherche = null; V('versP').hidden = false; V('titre').textContent = 'Recherche en cours'; V('resume').textContent = ''; onglet('p'); poser(1, false); attendre(true); $('progress').value = 0; V('etape').textContent = 'Chargement des chemins';
    const moi = ++id, rate = m => { attendre(false); vider(); onglet('r'); erreur(m); noterEcran(); }; noterCherche();
    if (!ouvrier) { ouvrier = new Worker('travailleur.js?v=77'); }
    ouvrier.onerror = () => { if (enPlus) return finPlus('Le calcul a échoué. Réessaie.'); ouvrier = null; if (moi === id) rate('Le calcul a échoué. Réduis la distance et réessaie.'); };
    ouvrier.onmessage = async ({ data }) => {
      if (data.id !== id) return; if (enPlus) return recevoirPlus(data);
      if (data.type === 'suivi') { $('progress').value = data.texte.startsWith('Chargement') ? data.part * .5 : .5 + data.part * .5; V('etape').textContent = data.texte; return; }
      ouvrier?.terminate(); ouvrier = null; // la mémoire du calcul est rendue tout de suite
      if (data.type === 'erreur') return rate(data.message);
      attendre(false); res = data.parcours.map((p, i) => ({ ...p, n: i + 1, couleur: COULEURS[i % 15], balisage: data.balisage, partiel: data.partiel, etranger: data.etranger, cercle: data.cercle, d: dDe(d, p), nom: d.nom, ...(d.velo && { velo: d.velo }) }));
      res.forEach(p => { p.hors = p.manque.some(m => E.exig[critere(m)] === 2); }); tous = res.every(p => p.hors);
      lister(); V('versP').hidden = false; if (d.minutes) tempsAuto(res);
      const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of res) for (const q of p.pts) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
      const kx = Math.cos(b[1] * Math.PI / 180), g = Math.max((b[2] - b[0]) * kx, b[3] - b[1]) * .06 + .003; b[0] -= g / kx; b[2] += g / kx; b[1] -= g; b[3] += g;
      if (!scene) return; if (!scene.contient(b)) { await montrer(b); } if (moi !== id && !enPlus) return; dessiner(); 
    };
    const m = emprise(d), z = boite(d.centre, m);
    ouvrier.postMessage({ id: moi, demande: d, connu: histo && { lignes: histo.autour(z), carres: [...histo.carres] } });
  };
  // Zone en voiture : chaque parcours garde la demande de son secteur (modifier, inverser), et la demande d'origine
  const dDe = (d, p) => p.secteur ? { ...d, deja: undefined, minutes: undefined, centre: p.secteur, rayon: Isochrone.RAYON, source: { ...d, deja: undefined } } : d;
  // Quinze parcours de plus : même demande, autre tirage, et rien qui ressemble à ceux déjà proposés
  function encore() {
    if (enPlus || !res.length) return; if (!ouvrier) { ouvrier = new Worker('travailleur.js?v=77'); ouvrier.onerror = () => { ouvrier = null; finPlus('Le calcul a échoué. Réessaie.'); }; ouvrier.onmessage = ({ data }) => { if (data.id === id && enPlus) recevoirPlus(data); }; } const d = { ...(res[0].d.source || res[0].d), graine: 1 + Math.floor(Math.random() * 1e6), deja: res.map(p => (p.initial?.pts || p.pts).map(q => [q[0], q[1]])) }, z = boite(d.centre, emprise(d));
    enPlus = { part: 0 }; id++; boutonPlus(); ouvrier.postMessage({ id, demande: d, connu: histo && { lignes: histo.autour(z), carres: [...histo.carres] } });
  }
  const boutonPlus = m => { const b = V('encore'); if (!b) return; b.disabled = !!enPlus; b.textContent = enPlus ? `Recherche en cours, ${Math.round(enPlus.part * 100)} %` : '15 parcours de plus'; if (m) b.insertAdjacentHTML('afterend', `<p class="p" role="status">${m}</p>`); };
  const finPlus = m => { enPlus = null; boutonPlus(m); };
  function recevoirPlus(data) {
    if (data.type === 'suivi') { enPlus.part = data.texte.startsWith('Chargement') ? data.part * .3 : .3 + data.part * .7; return boutonPlus(); }
    ouvrier?.terminate(); ouvrier = null;
    if (data.type === 'erreur') return finPlus(data.message);
    if (ed || enSuivi) { const moi = id; return void setTimeout(() => { if (moi === id && enPlus) recevoirPlus(data); }, 700); } // rien ne bouge sous les doigts pendant une modification ou un suivi
    const n0 = res.length, d = res[0].d.source || res[0].d, l = data.parcours.map((p, i) => ({ ...p, n: n0 + i + 1, couleur: COULEURS[(n0 + i) % 15], balisage: data.balisage, partiel: data.partiel, etranger: data.etranger, cercle: data.cercle, d: dDe(d, p), nom: res[0].nom, ...(d.velo && { velo: d.velo }) })); if (!l.length) return finPlus("Pas d'autre parcours assez différent ici. Élargis le rayon ou change la distance.");
    l.forEach(p => { p.hors = p.manque.some(m => E.exig[critere(m)] === 2); }); enPlus = null; res = [...res, ...l]; tous = res.every(p => p.hors) || (tous && n0 > 0 && res.slice(0, n0).some(p => p.hors));
    if (d.minutes) tempsAuto(l);
    const y = $('main').scrollTop; lister(); dessiner(); fiche(); $$('.k').forEach(b => { b.hidden = +b.dataset.n === sel; }); const t = $('#detail .dt small'); if (t) { t.textContent = `${sel}/${res.length}`; V('entete').hidden = V('resume').hidden = true; } $('main').scrollTop = y;
    if (sel < 0) scene?.tout();
  }
  V('stop').onclick = () => { couper(); vider(); onglet('r'); noterEcran(); };

  // Dénivelé approché : part du tracé hors de France, où seul un relief mondial est disponible. Un GPX importé garde ses propres altitudes
  const dehorsVu = new WeakMap(), dehors = p => { if (p.importe) return 0; let v = dehorsVu.get(p.pts); if (v === undefined) { v = Monde.part(p.pts); if (v < .005) v = 0; dehorsVu.set(p.pts, v); } return v; };
  // Règles de passage britanniques, là où elles s'appliquent vraiment
  const droitsGB = p => { if (p.importe) return ''; const q = p.pts.filter((_, i) => i % 20 === 0).filter(Monde.royaume); if (!q.length) return ''; const s = q.some(Monde.strict), t = [p.velo ? 'Ici, on roule à gauche.' : '', !s || p.velo === 'route' ? '' : p.velo ? 'Vélos interdits sur les sentiers piétons : seuls les chemins signalés ouverts aux vélos sont retenus.' : 'On ne marche que sur les chemins ouverts au public. Les pistes sans droit de passage connu sont écartées, celui des sentiers reste à vérifier sur place.'].filter(Boolean).join(' '); return t ? `<p class="avert">${t}</p>` : ''; };
  const dplus = p => (dehors(p) ? '≈ ' : '') + fr(p.plus);
  // Nom normé : date du jour où le parcours a été trouvé, km, D+. Kilomètres arrondis au-dessus, D+ à la cinquantaine au-dessus. Exemple : 261229-16-200. Il suit les changements (sens, départ, tracé) tant que l'utilisateur n'a pas choisi le sien
  const jourDe = t => { const d = new Date(t || Date.now()), k = n => String(n).padStart(2, '0'); return k(d.getFullYear() % 100) + k(d.getMonth() + 1) + k(d.getDate()); };
  const norme = p => `${p.jour ||= jourDe()}-${Math.ceil(+p.km.toFixed(1))}-${Math.ceil(Math.round(p.plus) / 50) * 50}`, nomDe = p => p.titre || norme(p);
  const visibles = () => res.filter(p => tous || !p.hors);
  function dessiner() { try { scene?.parcours(visibles()); scene?.choisir(visibles().findIndex(p => p.n === sel)); } catch (e) { console.warn(e); } }
  const typeVelo = p => p.velo || (E.sport === 'velo' ? E.velo : null);
  const minutes = p => { return Math.round(prevoir(p, typeVelo(p) || pied(p)).total / 5) * 5; };
  const duree = p => { const m = minutes(p); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
  // Temps de route jusqu'au départ, sans trafic (IGN). Une demande à la fois : le service en limite le nombre
  const loinDe = p => p.importe && !p.decale ? 0 : Parcours.dist((p.d.source || p.d).centre, p.pts[0]), enAuto = p => `Départ à ${fr(loinDe(p) / 1000, 1)} km${p.auto?.de === p.pts[0].slice(0, 2).join() ? `, ${p.auto.m} min en voiture` : ''}`;
  let fileA = Promise.resolve();
  function tempsAuto(l) {
    for (const p of l) { const a = p.pts[0].slice(0, 2), c = (p.d.source || p.d).centre; if (!Monde.enFrance(a) || !Monde.enFrance(c)) continue; if (loinDe(p) < 950 || p.auto?.de === a.join()) continue;
      fileA = fileA.then(async () => { if (!res.includes(p) || p.pts[0].slice(0, 2).join() !== a.join() || p.auto?.de === a.join()) return; let neuf = false;
        try { const m = await Cache.garder(`auto:${c.join()}:${a.map(v => v.toFixed(4)).join()}`, async () => { neuf = true; const r = await fetch(`https://data.geopf.fr/navigation/itineraire?resource=bdtopo-valhalla&start=${c.join()}&end=${a.join()}&profile=car&optimization=fastest&getSteps=false&getBbox=false&timeUnit=minute&distanceUnit=kilometer&geometryFormat=polyline`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('IGN ' + r.status); return (await r.json()).duration; });
          if (isFinite(m)) { p.auto = { de: a.join(), m: Math.max(1, Math.round(m)) }; const e = $(`.k[data-n="${p.n}"] .au`); if (e) e.textContent = enAuto(p); const d = $('#detail .dep'); if (d && sel === p.n) d.innerHTML = depart(p); } } catch { /* sans réseau : la distance suffit */ }
        if (neuf) await new Promise(f => setTimeout(f, 230)); }); }
  }
  function lister() {
    const l = visibles(), c = res.length - res.filter(p => !p.hors).length, ok = l.filter(p => !p.manque.length).length;
    V('entete').hidden = V('resume').hidden = false; V('titre').textContent = `${l.length} parcours`; V('resume').textContent = tous && c === res.length ? "Aucun ne respecte tout ce que tu exiges. Voici les plus proches." : `${!ok ? 'Aucun ne respecte' : ok > 1 ? ok + ' respectent' : '1 respecte'} toute ta demande. Appuie sur un parcours pour le voir.`; if (res[0]?.garde === 'liste') { V('titre').textContent = 'Mes parcours'; V('resume').textContent = `${l.length} gardé${l.length > 1 ? 's' : ''} sur cet appareil. Appuie sur un parcours pour le voir.`; } else if (res[0]?.garde) V('resume').textContent = 'Parcours enregistré sur cet appareil.'; else if (res[0]?.partiel) V('resume').textContent += ' Réseau absent ou incomplet : recherche limitée aux chemins enregistrés.'; if (!res[0]?.garde && res[0]?.cercle) V('resume').textContent += ` Zone en voiture approximative (${res[0].cercle} km à vol d'oiseau) : le service ne répond pas, le temps de route réel peut dépasser ta limite.`; if (!res[0]?.garde && res[0]?.etranger) V('resume').textContent += " Les chemins à l'étranger ne répondent pas : recherche limitée à la France.";
    const ampl = Math.max(120, ...l.map(p => { const r = p.relief ||= relief(p); return r.z - r.a; }));
    V('liste').replaceChildren(...l.map((p) => {
      const b = document.createElement('button'); b.className = 'k'; b.style.setProperty('--c', p.couleur); b.dataset.n = p.n;
      b.innerHTML = `<i></i><span><strong class="kn">${xml(nomDe(p))}</strong><span class="kt"><b>${fr(p.km, 1)}<u>km</u></b><b>${dplus(p)}<u>m D+${dehors(p) ? ' estimé' : ''}</u></b></span><small>${duree(p)}, ${p.axes == null ? `${fr(p.route * 100)} % de route` : `${fr(p.axes * 100, p.axes < .0995 ? 1 : 0)} % de grands axes`}${p.inverse ? ', sens inversé' : ''}${p.initial ? ', modifié' : ''}</small>${p.secteur && p.d.source ? `<small class="au">${enAuto(p)}</small>` : ''}${nouveau(p) ? `<small class="n">${nouveau(p)}</small>` : ''}${p.cotes.length ? `<small>Côtes ${p.cotes.map(c => fr(c.l) + ' m à ' + fr(c.p * 100) + ' %').join(', ')}</small>` : ''}${p.manque.length ? `<small class="m">${p.manque.map(dire).join(', ').replace(/^./, c => c.toUpperCase())}</small>` : ''}</span>${mini(p, ampl)}`; b.ariaLabel = `Parcours ${p.n}, ${b.querySelector('span').innerText}`;
      b.onclick = () => choisir(l.indexOf(p)); return b;
    }));
    if (c && c < res.length) { const b = document.createElement('button'); b.className = 'ch2'; b.textContent = tous ? 'Masquer ceux hors critères exigés' : `Voir aussi les ${c} hors critères exigés`; b.onclick = () => { tous = !tous; sel = -1; V('detail').replaceChildren(); lister(); dessiner(); }; V('liste').append(b); }
    if (recherche) { const b = document.createElement('button'); b.className = 'ch2'; b.id = 'revenir'; b.textContent = `Revenir à ma recherche, ${recherche.res.length} parcours`; b.onclick = revenir; V('liste').append(b); }
    if (!res[0]?.garde && res.length) { const b = document.createElement('button'); b.className = 'ch2'; b.id = 'encore'; b.onclick = encore; V('liste').append(b); boutonPlus(); }
  }
  const nouveau = p => p.inedit == null ? '' : `${fr(p.inedit * 100)} % inédit${p.carres ? `, ${p.carres} nouvelle${p.carres > 1 ? 's' : ''} tuile${p.carres > 1 ? 's' : ''}` : ''}`;
  // Mes parcours : un signet enlevé disparaît dès qu'on quitte la fiche ; tant qu'elle est ouverte, on peut le remettre
  function elaguer(sauf) {
    const l = res.filter(p => p.garde !== 'liste' || p.idg || p === sauf); if (l.length === res.length) return false; res = l;
    if (!res.length) { if (recherche) revenir(); else { vider(); onglet('r'); } return true; }
    lister(); scene?.parcours(visibles()); return true;
  }
  function choisir(i, cadre = true) {
    const p = visibles()[i]; if (!p) return; if (elaguer(p)) i = visibles().indexOf(p); sel = p.n; if (scene?.meteo.on) setTimeout(direM); onglet('p'); if (haut === 2 && cadre) poser(1, false); if (cadre) scene?.choisir(i); V('vol').hidden = !scene;
    fiche(); $$('.k').forEach(b => { b.hidden = +b.dataset.n === sel; });
    detail(p); tempsAuto([p]);
  }
  // Même boucle, même départ, dans l'autre sens : les côtes de la séance deviennent des descentes
  // Vélo de route : les sens uniques obligent à recalculer ; revenir en arrière rend exactement le tracé d'avant
  const TRACE = ['pts', 'km', 'plus', 'moins', 'axes', 'repete', 'manque', 'inedit', 'carres', 'blocs', 'contourne', 'guide', 'forme'];
  async function inverserRoute(p) {
    const b = $('#detail .inv'); let r = p.autre; if (r && !p.inverse && r.forme !== 2) r = null; if (!r) { if (b) { b.disabled = true; b.lastChild.textContent = 'Calcul…'; } const { deja, ...d } = p.d;
      try { r = await calculV('inverser', { pts: p.pts.map(q => q.slice(0, 3)), demande: d, connu: histo && { lignes: histo.autour(boite(d.centre, emprise(d))), carres: [...histo.carres] } }); } catch (e) { console.warn(e); annonce(/reseau/.test(e.message) ? 'Inverser demande du réseau' : 'Impossible de respecter les sens uniques dans ce sens'); if (b) { b.disabled = false; b.lastChild.textContent = 'Inverser'; } return; } }
    if (enSuivi || ed || !res.includes(p)) return; const av = Object.fromEntries(TRACE.map(k => [k, p[k] ?? null])); for (const k of TRACE) p[k] = r[k] ?? null; p.autre = av; p.relief = null; p.inverse = !p.inverse; conserver(p);
    const i = visibles().indexOf(p); scene?.parcours(visibles()); if (sel === p.n) { scene?.choisir(i, false); lister(); choisir(i, false); } else { lister(); dessiner(); }
  }
  function inverser(p) {
    if (p.axes != null) return inverserRoute(p);
    const n = p.pts.length - 1; const R = [...p.pts].reverse(); p.pts = R.map((q, i) => { const a = [...q], o = R[i - 1]; if (o) { a[3] = o[3]; a[4] = o[4]; } return a; }); p.relief = null; p.inverse = !p.inverse; [p.plus, p.moins] = [p.moins, p.plus];
    p.blocs = p.blocs.map(b => ({ ...b, debut: n - b.fin, fin: n - b.debut, plus: b.moins, moins: b.plus, nom: { echauffement: 'retour', retour: 'echauffement' }[b.nom] || b.nom })).reverse(); p.guide = null; conserver(p);
    const i = visibles().indexOf(p); scene?.parcours(visibles()); scene?.choisir(i, false); lister(); choisir(i, false);
  }
  // Fait partir la boucle d'un autre de ses points. Une côte de la séance n'est jamais coupée : on part alors de son pied.
  function departIci(p, i) {
    const n = p.pts.length - 1, c = p.blocs.find(b => b.nom === 'cote' && i > b.debut && i < b.fin); if (c) i = c.debut; i = Math.max(0, i) % n; if (!i) return;
    p.guide = null; p.autre = null; p.origine ||= p.pts[0]; p.pts = [...p.pts.slice(i, n), p.pts[n], ...p.pts.slice(1, i + 1)]; p.relief = null;
    const L = []; for (const b of p.blocs) if (i > b.debut && i < b.fin) L.push({ ...b, debut: i }, { ...b, fin: i }); else L.push({ ...b });
    L.forEach(b => { if (b.debut >= i) { b.debut -= i; b.fin -= i; } else { b.debut += n - i; b.fin += n - i; } }); L.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
    // Les morceaux voisins hors côte se rejoignent, puis reprennent leur nom selon leur place
    const F = []; for (const b of L) { const d = F[F.length - 1]; if (d && d.nom !== 'cote' && b.nom !== 'cote') d.fin = b.fin; else if (b.fin > b.debut) F.push(b); }
    F.forEach((b, k) => { if (b.nom === 'cote') return; b.nom = F.length === 1 ? 'boucle' : k === 0 ? 'echauffement' : k === F.length - 1 ? 'retour' : 'liaison'; let l = 0, u = 0, d = 0, ref = p.pts[b.debut][2]; for (let k = b.debut + 1; k <= b.fin; k++) { l += Parcours.dist(p.pts[k - 1], p.pts[k]); const z = p.pts[k][2]; if (z - ref >= 4) { u += z - ref; ref = z; } else if (ref - z >= 4) { d += ref - z; ref = z; } } b.long = l; b.plus = u; b.moins = d; });
    p.blocs = F; p.decale = Parcours.dist(p.origine, p.pts[0]) > 5; conserver(p); const k = visibles().indexOf(p); scene?.parcours(visibles()); scene?.choisir(k, false); lister(); choisir(k, false);
  }
  const FL = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const BLOC = { echauffement: 'Échauffement', liaison: 'Entre les côtes', retour: 'Retour', boucle: 'Boucle' };
  // Altitude et pente le long du parcours ; pente lissée sur environ 150 m, en dessous le relief est trop bruité
  function relief(p) {
    const cum = [0]; for (let i = 1; i < p.pts.length; i++) cum.push(cum[i - 1] + Parcours.dist(p.pts[i - 1], p.pts[i])); const L = cum[cum.length - 1], zs = p.pts.map(q => q[2]);
    const en = d => { let i = 0, f = cum.length - 1; while (i < f) { const m = (i + f) >> 1; cum[m] < d ? i = m + 1 : f = m; } if (!i) return zs[0]; const u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return zs[i - 1] + (zs[i] - zs[i - 1]) * u; };
    return { cum, L, zs, en, a: Math.min(...zs), z: Math.max(...zs), pente: d => { const u = Math.max(0, d - 75), f = Math.min(L, d + 75); return (en(f) - en(u)) / (f - u) * 100; } };
  }
  const teinte = v => PENTES.find(x => v < x[0])[1];
  // Bandes colorées selon la pente, regroupées quand la couleur est la même
  function pentes(r, n) { const pas = r.L / n, l = []; for (let i = 0; i < n; i++) { const c = teinte(r.pente((i + .5) * pas)), b = l[l.length - 1]; b && b.c === c ? b.f = i + 1 : l.push({ c, d: i, f: i + 1 }); } return l; }
  const surCarte = (p, l) => scene?.teinter(p, l), pentesCarte = r => pentes(r, 150).map(b => ({ c: b.c, d: b.d * r.L / 150, f: b.f * r.L / 150 }));
  function bandes(r, n, X, Y, B) {
    const pas = r.L / n, tr = Array.from({ length: n + 1 }, (_, i) => `${X(i * pas).toFixed(1)},${Y(r.en(i * pas)).toFixed(1)}`), l = pentes(r, n);
    return l.map(b => `<polygon points="${X(b.d * pas).toFixed(1)},${B} ${tr.slice(b.d, b.f + 1).join(' ')} ${X(b.f * pas).toFixed(1)},${B}" fill="${b.c}"/>`).join('') + `<polyline points="${tr.join(' ')}" fill="none" stroke="currentColor" stroke-width="${n > 60 ? 1.6 : 1.2}" stroke-linejoin="round"/>`;
  }
  // Terrain et confiance : bandes posées exactement là où le chemin change
  const SOLS = [['Sentier', '#8a5a2b'], ['Chemin', '#d9bd86'], ['Route', '#787068'], ['Hors chemin', '#7a5bb0']];
  const solDe = q => SOLS[q[3]], sureDe = q => q[3] === 3 ? SOLS[3] : q[3] === 2 ? ['Route', '#b9bdb8'] : NIV[q[4]].slice(1), VUES = { pente: 'Pente', sol: 'Terrain', sure: 'Confiance' };
  function tranches(p, r, de) { const l = []; for (let i = 1; i < p.pts.length; i++) { const [n, c] = de(p.pts[i]), b = l[l.length - 1]; if (b?.n === n) b.f = r.cum[i]; else if (r.cum[i] > r.cum[i - 1]) l.push({ n, c, d: r.cum[i - 1], f: r.cum[i] }); } return l; }
  function bandesDe(l, r, X, Y, B) {
    const pas = r.L / 150, P = d => `${X(d).toFixed(1)},${Y(r.en(d)).toFixed(1)}`;
    return l.map(b => { const t = [P(b.d)]; for (let k = Math.floor(b.d / pas) + 1; k * pas < b.f; k++) t.push(P(k * pas)); t.push(P(b.f)); return `<polygon points="${X(b.d).toFixed(1)},${B} ${t.join(' ')} ${X(b.f).toFixed(1)},${B}" fill="${b.c}"/>`; }).join('') + `<polyline points="${Array.from({ length: 151 }, (_, i) => P(i * pas)).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>`;
  }
  // Même échelle d'altitude pour toute la liste : les profils se comparent d'un coup d'œil
  function mini(p, ampl) { const r = p.relief ||= relief(p); return `<svg class="mini" viewBox="0 0 100 38" aria-hidden="true">${bandes(r, 40, d => d / r.L * 100, v => 36 - (v - r.a) / ampl * 33, 38)}</svg>`; }
  // Où commence vraiment le parcours par rapport au lieu demandé
  const depart = p => { if (p.importe && !p.decale) return `GPX importé${p.ouvert ? ", l'arrivée n'est pas au départ" : ''}`; const m = Parcours.dist((p.d.source || p.d).centre, p.pts[0]), t = m < 950 ? Math.round(m / 10) * 10 + ' m' : fr(m / 1000, 1) + ' km', n = xml(p.nom); if (p.decale) return `Départ déplacé, à ${t} de ${n}`; return m < 40 ? `Départ : ${n}` : p.d.rayon ? `Départ à ${t} de ${n}${p.auto?.de === p.pts[0].slice(0, 2).join() ? `, ${p.auto.m} min en voiture` : ''}` : `Départ sur le chemin le plus proche, à ${t} du point choisi`; };
  // Itinéraire en voiture jusqu'au départ, dans Google Maps : seul le point de départ du parcours lui est transmis
  const maps = p => `https://www.google.com/maps/dir/?api=1&destination=${p.pts[0][1].toFixed(6)},${p.pts[0][0].toFixed(6)}&travelmode=driving`;
  const mL = m => { const v = m.libre * m.km; return v < .95 ? `${Math.max(10, Math.round(v * 100) * 10)} m` : `${fr(v, 1)} km`; };
  function detail(p) {
    const r = p.relief ||= relief(p), { cum, L, zs, en, a, z, pente } = r, G = 34, W = 360, B = 126, HT = 14;
    const pz = [20, 50, 100, 200, 250, 500, 1000].find(v => (z - a) / v <= 3.2) || 1000, z0 = Math.floor(a / pz) * pz, z1 = Math.max(z0 + pz * 2, Math.ceil(z / pz) * pz), X = d => G + d / L * (W - G - 4), Y = v => B - (v - z0) / (z1 - z0) * (B - HT);
    const km = L / 1000, pk = [1, 2, 5, 10, 20, 25].find(v => km / v <= 6.5) || 25;
    const cotes = p.blocs.filter(b => b.nom === 'cote'); let grille = ''; for (let v = z0; v <= z1; v += pz) grille += `<line x1="${G}" x2="${W - 4}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${G - 5}" y="${Y(v) + 3.5}" text-anchor="end">${v}</text>`; for (let k = 0; k <= km - pk * .25; k += pk) grille += `<text x="${X(k * 1000)}" y="${B + 15}" text-anchor="${k ? 'middle' : 'start'}">${k}${k ? '' : ' km'}</text>`;
    const conf = NIV.map(([k, n, c]) => [n, c, p.confiance[k] || 0]).filter(x => x[2] > .004), som = conf.reduce((s, x) => s + x[2], 0); let nc = 0;
    const e = document.createElement('article'); e.style.setProperty('--c', p.couleur);
    // Le profil d'abord ; dessous, seulement les alertes de sécurité. Accès et remarques en bas de fiche
    e.innerHTML = `<div class="dt"><i></i><h1 class="long${p.titre ? '' : ' nor'}">${xml(nomDe(p))}</h1><button class="nm" aria-label="Changer le nom" title="Changer le nom">${FL('M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4')}</button>${p.titre ? '' : `<small>${p.n}/${res.length}</small>`}<span class="nav"><button class="rt" aria-label="Tous les parcours" title="Tous les parcours">${FL('M4 7h16M4 12h16M4 17h16')}</button><button class="av" aria-label="Parcours précédent">${FL('M15 5l-7 7 7 7')}</button><button class="ap" aria-label="Parcours suivant">${FL('M9 5l7 7-7 7')}</button></span></div><div class="gros"><span><b>${fr(p.km, 1)}</b>km</span><span><b>${dplus(p)}</b>m D+${dehors(p) ? ' estimé' : ''}</span><span><b>${duree(p)}</b>environ</span>${p.axes == null ? `<span><b>${fr(p.route * 100)}<em> %</em></b>route</span>` : `<span><b>${fr(p.axes * 100, p.axes < .0995 ? 1 : 0)}<em> %</em></b>grands axes</span>`}</div>
      <div class="cadre"><div class="s vues" role="group" aria-label="Couleurs du profil"${p.axes == null ? '' : ' hidden'}>${Object.entries(VUES).map(([k, n]) => `<button type="button" data-v="${k}">${n}</button>`).join('')}</div><svg class="profil" viewBox="0 0 360 146" role="img" aria-label="Profil, de ${fr(a)} à ${fr(z)} mètres d'altitude"><g class="gr">${grille}</g><g class="fond"></g>${cotes.map((b, i) => `<rect x="${X(cum[b.debut])}" y="2" width="${Math.max(3, X(cum[b.fin]) - X(cum[b.debut]))}" height="4" rx="2" fill="currentColor"/>`).join('')}<g class="cur" visibility="hidden"><line y1="${HT - 6}" y2="${B}"/><circle r="4"/></g></svg>
      <p class="lu"></p><div class="deux ici"${p.decale ? '' : ' hidden'}><button class="ch2 orig"${p.decale ? '' : ' hidden'}>Départ d'origine</button><button class="ch2 part" hidden>Partir de ce point</button></div><ul class="leg lv"></ul><p class="note" hidden></p></div>
      ${p.importe && p.velo && p.inverse ? '<p class="avert">Sens inversé : ce GPX peut te faire prendre des sens uniques à l\'envers. Vérifie avant de partir.</p>' : ''}${p.importe && p.libre * p.km > .1 ? `<p class="avert">Hors des routes et chemins connus de l'IGN sur ${mL(p)}.</p>` : p.libre && !p.importe ? `<p class="avert">Tracé libre sur ${mL(p)} : passage non vérifié. Terrain privé, clôture ou falaise possibles.</p>` : ''}${dehors(p) ? `<p class="avert">Hors de France sur ${fr(dehors(p) * p.km, 1)} km : dénivelé estimé d'après un relief mondial. Écart habituel de 5 à 10 %, parfois 30 %. ${p.velo === 'route' ? 'Les routes' : 'Les chemins'} y viennent d'OpenStreetMap seul.${p.velo && p.velo !== 'route' && !Monde.royaume(p.pts[0]) ? ' Certains sentiers y sont interdits aux vélos sans que la carte le dise : suis les panneaux.' : ''}</p>` : ''}${droitsGB(p)}
      <div class="acts"><button class="inv"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h15M15 5l4 4-4 4M20 16H5M9 12.500l-4 3.500 4 4"/></svg>Inverser</button><a class="go gpx" ><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>Télécharger le GPX</a></div>
      ${scene ? `<div class="duo">${p.d?.centre && !p.importe && p.axes == null ? `<button class="ch2 edt">${FL('M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4')}Modifier</button>` : ''}${navigator.geolocation ? `<button class="ch2 su">${FL('M20 4 4 11l7 2 2 7z')}${typeVelo(p) ? 'Suivre à vélo' : 'Suivre ma position'}</button>` : ''}</div>` : ''}
      <button class="ch2 pl gdr"></button>
      ${Hors.possible() ? `<label class="f c hc"><span>Garder la carte hors réseau<small></small></span><input type="checkbox"${E.garderCarte ? ' checked' : ''}></label>` : ''}
      ${cotes.length ? `<h2>Déroulé</h2><ul class="blocs">${p.blocs.map(b => `<li><span>${b.nom === 'cote' ? (p.inverse ? 'Descente ' : 'Côte ') + ++nc : BLOC[b.nom]}</span><strong>${b.nom === 'cote' ? `${fr(b.l)} m à ${fr(b.p * 100)} %` : `${fr(b.long / 1000, 1)} km, ${fr(b.plus)} m D+`}</strong></li>`).join('')}</ul>` : ''}
      ${p.inedit == null ? '' : `<h2>Nouveauté</h2><div class="barre"><i style="background:#24573f;width:${p.inedit * 100}%"></i><i style="background:#b9a5e6;width:${100 - p.inedit * 100}%"></i></div><ul class="leg"><li><i style="background:#24573f"></i>Inédit ${fr(p.inedit * 100)} %</li><li><i style="background:#b9a5e6"></i>Déjà parcouru ${fr(100 - p.inedit * 100)} %</li><li>${p.carres || 'Aucune'} nouvelle${p.carres > 1 ? 's' : ''} tuile${p.carres > 1 ? 's' : ''}</li></ul>`}
      <h2>Terrain</h2><div class="barre">${[['#8a5a2b', p.sentier], ['#d9bd86', p.chemin], ['#787068', p.route], ['#7a5bb0', p.libre || 0]].map(([c, v]) => `<i style="background:${c};width:${v * 100}%"></i>`).join('')}</div><ul class="leg"><li><i style="background:#8a5a2b"></i>Sentier ${fr(p.sentier * 100)} %</li><li><i style="background:#d9bd86"></i>Chemin ${fr(p.chemin * 100)} %</li><li><i style="background:#787068"></i>Route ${fr(p.route * 100)} %</li>${p.libre ? `<li><i style="background:#7a5bb0"></i>Hors chemin ${fr(p.libre * 100)} %</li>` : ''}</ul>
      ${som > .02 ? `<h2>Confiance dans les sentiers et chemins</h2>${p.balisage ? `<div class="barre">${conf.map(([, c, v]) => `<i style="background:${c};width:${v / som * 100}%"></i>`).join('')}</div><ul class="leg">${conf.map(([n, c, v]) => `<li><i style="background:${c}"></i>${n} ${fr(v / som * 100)} %</li>`).join('')}</ul><p class="p">Indice d'après deux cartes et le balisage. Il ne garantit pas qu'un chemin est ouvert.</p>` : '<p class="p">Balisage indisponible pour cette recherche : confiance non évaluée.</p>'}` : ''}
      <h2>Accès et remarques</h2>
      <p class="p dep">${depart(p)}</p><a class="lien yv" href="${maps(p)}" target="_blank" rel="noopener">${FL('M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2.500M17 16v2.500')}Y aller en voiture avec Google Maps</a>${p.axes == null ? '' : `<p class="p">Routes goudronnées, sens uniques respectés.${p.axes * p.km < .05 ? '' : ` ${fr(p.axes * p.km, 1)} km sur de grands axes.`}${p.inverse && p.contourne > 20 ? ` Sens inversé : ${p.contourne < 950 ? fr(Math.ceil(p.contourne / 10) * 10) + ' m' : fr(p.contourne / 1000, 1) + ' km'} de tracé différent à cause des sens uniques.` : ''}${p.inverse && p.autre && Parcours.dist(p.pts[0], p.autre.pts[0]) > 50 ? ` Le départ est décalé de ${fr(Parcours.dist(p.pts[0], p.autre.pts[0]))} m.` : ''} L'IGN ne donne pas le trafic : une petite route peut être passante.</p>`}${p.initial ? '<p class="p mod">Tracé modifié par toi. <button class="lien rtb">Rétablir l\'original</button></p>' : ''}
      ${p.decale && cotes.length ? '<p class="avert">Départ déplacé : l\'échauffement et le retour au calme peuvent ne plus correspondre à ta séance.</p>' : ''}${p.inverse && cotes.length ? '<p class="avert">Sens inversé : les côtes de la séance se courent en descente.</p>' : p.manque.length ? `<p class="avert">Pas entièrement respecté : ${p.manque.map(dire).join(', ')}.</p>` : ''}${p.coteRepetee ? '<p class="avert">Une même côte est répétée.</p>' : ''}
      <h2>Les autres parcours</h2>`;
    const gd = e.querySelector('.gdr'), etatG = (m, o = !!p.idg) => { gd.innerHTML = `${FL('M6 4h12v16l-6-4.500L6 20z')}<span>${m || (o ? 'Gardé dans Mes parcours' : 'Garder dans Mes parcours')}</span>`; gd.setAttribute('aria-pressed', o); }; etatG();
    gd.onclick = async () => { gd.disabled = true; etatG('', !p.idg); const o = await (majG = basculer(p)); gd.disabled = false; etatG(o ? '' : "Impossible : plus de place sur l'appareil"); };
    e.querySelector('.nm').onclick = () => {
      const h = e.querySelector('h1'), i = document.createElement('input'); i.className = 'nomme'; i.maxLength = 60; i.value = nomDe(p); i.placeholder = norme(p); i.ariaLabel = 'Nom du parcours'; i.enterKeyHint = 'done'; e.querySelector('.dt').classList.add('ecrit'); h.replaceWith(i); i.focus(); let fini = false;
      const clore = garde => { if (fini) return; fini = true; if (garde) nommer(p, i.value); const k = visibles().indexOf(p); lister(); k >= 0 && sel === p.n ? choisir(k, false) : 0; }; i.onblur = () => clore(true); i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); i.blur(); } if (ev.key === 'Escape') { ev.stopPropagation(); clore(false); } };
    };
    V('detail').replaceChildren(e); $('main').scrollTop = 0; V('entete').hidden = V('resume').hidden = true;
    const g = e.querySelector('.gpx'); g.href = URL.createObjectURL(new Blob([gpx(p)], { type: 'application/gpx+xml' })); g.download = `${nomDe(p).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9.]+/g, '-').slice(0, 60).replace(/^[-.]+|[-.]+$/g, '') || 'parcours'}${p.inverse ? '-inverse' : ''}${p.decale ? '-depart' : ''}${p.initial ? '-modifie' : ''}.gpx`;
    const auto = () => garderAuto(p).then(() => etatG());
    g.addEventListener('click', ev => { if (natif) { ev.preventDefault(); natif.gpx(g.download, gpx(p)); } else if (iphone && partager(g.download, gpx(p), 'application/gpx+xml')) ev.preventDefault(); auto(); });
    lierCarte(e, p); const su = e.querySelector('.su'); if (su) su.onclick = () => { suivre(p); if (enSuivi) auto(); }; const edt = e.querySelector('.edt'), rtb = e.querySelector('.rtb'); if (edt) edt.onclick = () => editer(p); if (rtb) rtb.onclick = () => { Object.assign(p, p.initial, { initial: null, relief: null, guide: null }); redessiner(p); }; if (pause) proposer(pause);
    e.querySelector('.av').onclick = () => voisin(-1); e.querySelector('.ap').onclick = () => voisin(1);
    e.querySelector('.inv').onclick = () => inverser(p);
    e.querySelector('.rt').onclick = () => { sel = -1; V('vol').hidden = true; V('detail').replaceChildren(); if (!elaguer()) lister(); if (res.length) scene?.choisir(-1); };
    const s = e.querySelector('.profil'), cu = e.querySelector('.cur'), lu = e.querySelector('.lu');
    // Trois lectures du même profil : pente, terrain, confiance
    const colorer = () => {
      const m = VUES[E.vue] && p.axes == null ? E.vue : 'pente', sans = m === 'sure' && !p.balisage, F = e.querySelector('.fond'), l = m === 'pente' || sans ? null : tranches(p, r, m === 'sol' ? solDe : sureDe), som = {}; e.querySelectorAll('.vues button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === m));
      F.innerHTML = l ? bandesDe(l, r, X, Y, B) : sans ? bandesDe([{ d: 0, f: L, c: '#e3e6e0' }], r, X, Y, B) : bandes(r, 150, X, Y, B); surCarte(p, l || (sans ? null : pentesCarte(r))); l?.forEach(b => { som[b.n] = (som[b.n] || 0) + b.f - b.d; });
      const part = v => v / L < .01 ? 'moins de 1' : fr(v / L * 100); e.querySelector('.lv').innerHTML = (m === 'pente' ? PENTES.map(([, c, t]) => [t, c]) : sans ? [] : (m === 'sol' ? SOLS : [...NIV.map(x => x.slice(1)), ['Route', '#b9bdb8'], SOLS[3]]).filter(([n]) => som[n]).map(([n, c]) => [`${n} ${part(som[n])} %`, c])).map(([t, c]) => `<li><i style="background:${c}"></i>${t}</li>`).join('');
      const n = e.querySelector('.note'); n.hidden = m !== 'sure'; n.textContent = sans ? 'Balisage indisponible pour cette recherche : confiance non évaluée.' : "Indice d'après deux cartes et le balisage : même « Balisé » ne garantit pas qu'un chemin est ouvert. « À vérifier » : à contrôler avant de partir.";
      if (cu.getAttribute('visibility') === 'visible') e.viser(ou); else lu.textContent = `De ${fr(a)} à ${fr(z)} m. Glisse sur le profil ou touche le tracé pour te repérer.`;
    };
    e.querySelectorAll('.vues button').forEach(b => b.onclick = () => { change({ vue: b.dataset.v }); colorer(); });
    let ou = 0; e.viser = d => { ou = d; const v = en(d), pc = pente(d); cu.setAttribute('transform', `translate(${X(d)} 0)`); cu.lastElementChild.setAttribute('cy', Y(v)); cu.setAttribute('visibility', 'visible'); lu.innerHTML = `<b>Km ${fr(d / 1000, 1)}</b> altitude ${fr(v)} m, pente ${pc > 0 ? '+' : ''}${fr(pc)} %${ici(d)}`; scene?.curseur(d); const b = e.querySelector('.part'); b.hidden = !!p.ouvert; b.parentNode.hidden = !!p.ouvert && !p.decale; b.textContent = `Partir du km ${fr(d / 1000, 1)}`; };
    const ici = d => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const q = p.pts[i], c = solDe(q)[0].toLowerCase(); return q[3] >= 2 || !p.balisage ? `, ${c}` : `, ${c}, ${NIV[q[4]][1].toLowerCase()}`; }; colorer();
    s.onpointermove = s.onpointerdown = ev => { if (ev.type === 'pointermove' && ev.pointerType === 'mouse' && !ev.buttons && cu.getAttribute('visibility') === 'visible') return; const r = s.getBoundingClientRect(); e.viser(Math.min(1, Math.max(0, ((ev.clientX - r.left) / r.width * W - G) / (W - G - 4))) * L); };
    e.querySelector('.part').onclick = () => { let k = 0; for (let i = 0; i < cum.length; i++) if (Math.abs(cum[i] - ou) < Math.abs(cum[k] - ou)) k = i; departIci(p, k); };
    e.querySelector('.orig').onclick = () => { let k = 0, m = Infinity; p.pts.forEach((q, i) => { const d = Parcours.dist(q, p.origine); if (d < m) { m = d; k = i; } }); departIci(p, k); };
  }
  const xml = s => String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
  function gpx(p) {
    const n = xml(nomDe(p)), pts = p.pts.filter((q, i, a) => !i || i === a.length - 1 || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Traces trail" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${n}</name></metadata>\n<trk><name>${n}</name><trkseg>\n${pts.map(q => `<trkpt lat="${q[1]}" lon="${q[0]}"><ele>${q[2].toFixed(1)}</ele></trkpt>`).join('\n')}\n</trkseg></trk>\n</gpx>\n`;
  }

  // ---------- Éditeur de parcours ----------
  const redessiner = p => { conserver(p); const k = visibles().indexOf(p); scene?.parcours(visibles()); scene?.choisir(k, false); lister(); choisir(k, false); };
  const messageE = (t, ko) => { if (!V('edJeter').hidden && ed?.r) t = 'Abandonner tes modifications ?'; V('edMsg').textContent = t; V('edMsg').classList.toggle('ko', !!ko); };
  function editer(p) {
    if (ed || enSuivi || !scene?.etat) return; if (scene.meteo.on) meteo(false); const w = new Worker('travailleur.js?v=77'), moi = ed = { p, w, occupe: true, choisi: -1, r: null }, z = boite(p.d.centre, emprise(p.d));
    if (!estGrand()) grand(true); document.body.classList.add('edite'); V('editeur').hidden = false; V('styles').hidden = true; choixE(false); V('aimant').checked = true; aimantE(); plierE(); tracerE(p);
    V('edKm').textContent = fr(p.km, 1); V('edPlus').textContent = dplus(p); V('edRoute').textContent = fr(p.route * 100) + ' %'; V('edAvert').hidden = true; V('edRetour').disabled = V('edSuppr').disabled = V('edOui').disabled = true; messageE('Chargement des chemins');
    const panne = m => { if (ed !== moi) return; moi.occupe = true; moi.panne = true; scene.editer(null); messageE(m, true); V('edOui').disabled = V('edRetour').disabled = V('edSuppr').disabled = true; };
    w.onerror = () => panne("L'éditeur n'a pas pu démarrer."); w.onmessage = ({ data }) => { if (ed !== moi || data.type === 'suivi') return; if (data.type === 'erreur') return panne(data.message); recevoirE(data); };
    w.postMessage({ type: 'ouvrir', demande: p.d, parcours: { pts: p.pts, blocs: p.blocs }, connu: histo && { lignes: histo.autour(z), carres: [...histo.carres] } });
  }
  function retoucher(action, ...args) { if (ed) ed.tire = false; if (!ed || ed.occupe) return ed?.r && poigneesE(); ed.occupe = true; ed.action = action; ed.k = args[0]; ed.w.postMessage({ type: 'retouche', action, args }); }
  const poigneesE = () => scene.editer(ed.r.poignees, ed.choisi, ed.p.couleur, { tirer: (k, q) => retoucher('deplacer', k, q, !V('aimant').checked), glisser: essayerE, toucher: k => { ed.choisi = ed.choisi === k ? -1 : k; ed.touche = ed.choisi >= 0; peindreE(); } });
  // Pendant qu'on tire un point : un essai à la fois, le dernier endroit gagne. Rend vrai quand le vrai tracé remplace le simple trait.
  function essayerE(k, q) { if (!ed || ed.occupe) return false; ed.tire = true; if (ed.essai) ed.suite = [k, q]; else { ed.essai = true; ed.w.postMessage({ type: 'retouche', action: 'essayer', args: ['deplacer', k, q, !V('aimant').checked] }); } return ed.vuEssai; }
  function recevoirE(d) {
    if (d.essai) {
      ed.essai = false; if (!ed.tire) return; const s = ed.suite; ed.suite = null; ed.vuEssai = !d.refus; if (s) essayerE(...s); if (d.refus) return chiffresE(ed.r, false);
      const A = ed.r.mesure.pts, B = d.mesure.pts, id = (a, b) => a[0] === b[0] && a[1] === b[1]; let i = 0, j = 0; while (i < Math.min(A.length, B.length) - 1 && id(A[i], B[i])) i++; while (j < Math.min(A.length, B.length) - i - 1 && id(A[A.length - 1 - j], B[B.length - 1 - j])) j++;
      const l = B.slice(Math.max(0, i - 1), B.length - j + 1); scene.pointiller(l.length > 1 ? l : null); return chiffresE(d, true);
    }
    // Altitudes de l'IGN arrivées après coup : seuls les chiffres et le profil changent
    if (d.affine) { ed.attend = Math.max(0, (ed.attend || 0) - 1); ed.estime = d.estime; if (!ed.occupe || ed.fin) { ed.r = { ...d, choisi: ed.r.choisi }; if (!ed.tire) peindreE(); } if (ed.fin && !ed.attend) fermerE(true); return; }
    if (d.attente) ed.attend = (ed.attend || 0) + 1; ed.vuEssai = false; ed.suite = null;
    ed.occupe = false; if (d.refus) { messageE(d.refus, true); return poigneesE(); }
    ed.choisi = d.choisi ?? (ed.action === 'deplacer' ? ed.k : -1); ed.r = d; ed.r0 ||= d; ed.touche = d.choisi !== undefined && !d.bouge; ed.change = d.mesure.pts.length !== ed.r0.mesure.pts.length || d.mesure.pts.some((q, i) => q[0] !== ed.r0.mesure.pts[i][0] || q[1] !== ed.r0.mesure.pts[i][1]); if (d.choisi === undefined || d.bouge || !ed.vu) { const q = { ...ed.p, ...d.mesure }; scene.parcours([q]); scene.choisir(0, false); surCarte(q, pentesCarte(relief(q))); } ed.vu = true; peindreE();
  }
  function peindreE() {
    poigneesE(); V('edRetour').disabled = !ed.r.retours; V('edOui').disabled = !ed.change; V('edSuppr').disabled = ed.choisi < 1; chiffresE(ed.r, false);
  }
  function chiffresE(r, essai) {
    const { p, choisi } = ed, m = r.mesure, dk = m.km - p.km, dp = m.plus - p.plus, si = (v, n) => (v > 0 ? '+' : '−') + fr(Math.abs(v), n), change = essai || ed.change, touche = !essai && ed.touche, aim = V('aimant').checked;
    V('edKm').textContent = fr(m.km, 1); V('edPlus').textContent = dplus(m); V('edRoute').textContent = fr(m.route * 100) + ' %';
    messageE(touche && !choisi ? 'Départ choisi : tire-le pour le déplacer.' : touche ? 'Point choisi : tire-le ou supprime-le.' : change && Math.abs(dk) < .05 && Math.abs(dp) < .5 ? 'Même distance et même D+ qu\'avant.' : change ? `${si(dk, 1)} km, ${si(dp)} m D+ par rapport à avant.` : aim ? 'Tire un point pour changer le tracé. Touche le tracé pour en ajouter un.' : 'Touche la carte pour poser un point libre, ou tire un point.');
    const n = p.inverse ? m.manque.filter(x => ['distance', 'dplus', 'route'].includes(x)) : m.manque; const av = [change && n.length && `Sort de ta demande : ${n.map(dire).join(', ')}.`, m.libre && `Hors chemin sur ${mL(m)}, passage non vérifié.`, m.libre && ed.estime && 'Altitude estimée, sans réseau.'].filter(Boolean); V('edAvert').hidden = !av.length; V('edAvert').textContent = av.join(' ');
    tracerE(m, r.poignees[essai ? r.choisi ?? -1 : choisi]?.d);
  }
  const aimantE = () => { V('edAimant').querySelector('small').textContent = V('aimant').checked ? 'Les points se posent sur les chemins connus' : 'Points libres, reliés en ligne droite'; }, plierE = () => { V('edProfil').toggleAttribute('hidden', !E.profilEd); V('edProfil').style.display = E.profilEd ? '' : 'none'; V('edPlier').setAttribute('aria-expanded', E.profilEd); V('edPlier').ariaLabel = E.profilEd ? 'Replier le profil' : 'Voir le profil'; };
  // Profil du tracé en cours, avec celui d'avant en pointillé, à la même échelle
  function tracerE(m, d) {
    if (!E.profilEd) return; const r = relief(m), o = ed.avant ||= relief(ed.p), L = Math.max(r.L, o.L), a = Math.min(r.a, o.a), z = Math.max(r.z, o.z, a + 60), X = v => 30 + v / L * 326, Y = v => 76 - (v - a) / (z - a) * 66, km = [1, 2, 5, 10, 20, 25].find(v => L / 1000 / v <= 6.5) || 25; let t = '';
    for (let k = 0; k <= L / 1000 - km * .25; k += km) t += `<text x="${X(k * 1000)}" y="89" text-anchor="${k ? 'middle' : 'start'}">${k}${k ? '' : ' km'}</text>`; for (const v of [a, z]) t += `<line x1="30" x2="356" y1="${Y(v)}" y2="${Y(v)}"/><text x="26" y="${Y(v) + 3.5}" text-anchor="end">${Math.round(v)}</text>`;
    V('edProfil').innerHTML = `<g class="gr">${t}</g>${bandes(r, 110, X, Y, 76)}<polyline class="av" points="${Array.from({ length: 111 }, (_, i) => `${X(i * o.L / 110).toFixed(1)},${Y(o.en(i * o.L / 110)).toFixed(1)}`).join(' ')}"/>${d >= 0 ? `<circle cx="${X(d)}" cy="${Y(r.en(d))}" r="4.5" fill="#fff" stroke="${ed.p.couleur}" stroke-width="3"/>` : ''}`;
  }
  V('aimant').onchange = () => { aimantE(); if (ed?.r && !ed.occupe) { if (!V('aimant').checked) ed.touche = false; peindreE(); } };
  V('edPlier').onclick = () => { change({ profilEd: !E.profilEd }); plierE(); if (ed) tracerE(ed.r?.mesure || ed.p, ed.r?.poignees[ed.choisi]?.d); };
  // Quitter avec des changements en cours : on demande, comme pour l'arrêt du suivi
  function choixE(o) { V('edNon').hidden = V('edOui').hidden = V('edGestes').hidden = o; V('edAimant').hidden = o; V('edJeter').hidden = V('edSuite').hidden = !o; if (o) messageE('Abandonner tes modifications ?'); }
  function quitterEd() { if ((ed.change || (ed.occupe && ed.r)) && !ed.panne && V('edJeter').hidden) return choixE(true); fermerE(false); }
  function fermerE(oui) {
    const { p, w, r } = ed; w.terminate(); ed = null; document.body.classList.remove('edite'); V('editeur').hidden = true; scene.editer(null);
    if (oui) {
      const m = r.mesure; if (!p.initial) { p.initial = { inverse: p.inverse, decale: p.decale, origine: p.origine }; for (const k of Object.keys(m)) p.initial[k] = p[k]; }
      const bouge = Parcours.dist(p.pts[0], m.pts[0]) > 45, o = p.origine; Object.assign(p, m, { relief: null, guide: null }); if (bouge || (o && !p.pts.some(q => Parcours.dist(q, o) < 30))) { p.origine = null; p.decale = false; }
    }
    redessiner(p); grand(false);
  }
  V('edRetour').onclick = () => retoucher('annuler'); V('edSuppr').onclick = () => { if (ed.choisi > 0) retoucher('supprimer', ed.choisi); };
  V('edNon').onclick = () => quitterEd(); V('edOui').onclick = () => { if (ed.occupe) return; if (ed.attend) { ed.fin = true; ed.occupe = true; V('edOui').disabled = true; return messageE("Lecture de l'altitude"); } fermerE(true); }; V('edJeter').onclick = () => fermerE(false); V('edSuite').onclick = () => { choixE(false); peindreE(); };

  // ---------- Cartes hors réseau ----------
  const mo = o => o < 1048576 * .95 ? Math.max(1, Math.round(o / 1024)) + ' Ko' : fr(o / 1048576, o < 10485760 ? 1 : 0) + ' Mo', LIMITE = 250 * 1048576;
  const signe = p => [Math.round(p.km * 1000), ...p.pts[0].slice(0, 2), ...p.pts[p.pts.length >> 1].slice(0, 2)].join('_'), encours = new Map(); let zones = [], reveil = null;
  const zoneDe = p => zones.find(z => z.type === 'parcours' && z.signe === signe(p));
  async function telecharger(z, neuf) {
    if (encours.has(z.id)) return; const ctrl = new AbortController(), t = { ctrl, part: 0 }; encours.set(z.id, t); erreurZone = ''; reveil ||= navigator.wakeLock?.request('screen').catch(() => null) || null;
    try { const p = Hors.enregistrer(z, { signal: ctrl.signal, neuf, debut: relire, suivi: v => { t.part = v; avancer(z.id, v); } }); if (!await p && !ctrl.signal.aborted) erreurZone = neuf ? "Actualisation impossible pour l'instant : l'ancienne carte est gardée." : 'Téléchargement incomplet : touche Reprendre quand le réseau est bon.'; }
    catch (e) { console.warn(e); erreurZone = e.message === 'place' ? "Plus assez de place sur l'appareil : supprime une carte ou libère de l'espace." : 'Téléchargement interrompu : touche Reprendre.'; }
    encours.delete(z.id); if (!encours.size) { reveil?.then?.(r => r?.release()).catch(() => {}); reveil = null; } await relire();
  }
  let erreurZone = '';
  async function relire() { zones = await Hors.lister(); peindreZones(); stocker(); const e = $('#detail article'); e?.carte?.(); }
  const avancer = (id, v) => { const l = $(`#hoListe [data-id="${id}"]`); if (l) { const b = l.querySelector('progress'); if (b) b.value = v; const s = l.querySelector('small'); if (s && encours.has(id)) s.textContent = `Téléchargement ${Math.floor(v * 100)} %`; } $('#detail article')?.carte?.(); };
  function peindreZones() {
    if (!Hors.possible()) { V('hoEtat').textContent = 'Ce navigateur ne permet pas de garder des cartes.'; V('hoPlus').hidden = true; return; }
    const total = zones.reduce((s, z) => s + (z.octets || 0), 0); V('hoEtat').classList.toggle('ko', !!erreurZone);
    V('hoEtat').textContent = erreurZone || (zones.length ? `${zones.length} carte${zones.length > 1 ? 's' : ''}, ${mo(total)} sur cet appareil.` : "Aucune carte gardée. Enregistre un secteur, ou coche l'option en téléchargeant un GPX : tout marchera sans réseau.");
    V('hoListe').replaceChildren(...zones.map(z => {
      const d = document.createElement('div'), t = encours.get(z.id); d.className = 'zo'; d.dataset.id = z.id;
      d.innerHTML = `<input class="zn" value="${xml(z.nom)}" maxlength="60" aria-label="Nom de la carte"><small>${t ? `Téléchargement ${Math.floor(t.part * 100)} %` : `${z.fini ? '' : 'Incomplet, '}${mo(z.octets)}${z.type === 'parcours' ? ', avec le parcours' : ''}${z.photo ? ', avec la photo' : ''}, le ${new Date(z.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}</small>${t ? `<progress max="1" value="${t.part}"></progress>` : ''}<div class="za">${t ? '<button type="button" class="zs">Arrêter</button>' : `<button type="button" class="zv">Voir</button><button type="button" class="zm">${z.fini ? 'Actualiser' : 'Reprendre'}</button><button type="button" class="zx">Supprimer</button>`}</div>`;
      const q = s => d.querySelector(s), n = q('.zn'); n.onchange = async () => { const v = n.value.trim() || z.nom; n.value = v; await Hors.renommer(z.id, v); z.nom = v; if (z.type === 'parcours') { const c = await Cache.lire('zone-p:' + z.id); if (c) Cache.poser('zone-p:' + z.id, { ...c, titre: v }); res.forEach(p => { if (signe(p) === z.signe) p.titre = v; }); } }; n.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); n.blur(); } };
      if (t) { q('.zs').onclick = () => t.ctrl.abort(); return d; }
      q('.zv').onclick = () => voirZone(z); q('.zm').onclick = () => telecharger(z, z.fini);
      q('.zx').onclick = async e => { const b = e.currentTarget; if (!b.dataset.s) { b.dataset.s = 1; b.textContent = 'Confirmer'; setTimeout(() => { delete b.dataset.s; b.textContent = 'Supprimer'; }, 4000); return; } erreurZone = ''; await Hors.supprimer(z.id); if (z.type === 'parcours') await Cache.oublier('zone-p:' + z.id); relire(); };
      return d;
    }));
  }
  function ouvrir(p) { couper(); id++; vider(); res = [{ ...p, couleur: p.couleur || COULEURS[0], n: 1, garde: true, hors: false }]; tous = true; lister(); V('versP').hidden = false; dessiner(); choisir(0); return res[0]; }
  async function voirZone(z) {
    if (z.type === 'parcours') { const p = await Cache.lire('zone-p:' + z.id); if (p) return ouvrir(p); }
    couper(); vider(); poser(0, false); await montrer(z.b, true);
  }
  // ---------- Mes parcours : gardés sur l'appareil, sans la carte ----------
  let mes = [], recherche = null; // mes : identifiants, le plus récent d'abord ; recherche : résultats mis de côté pendant qu'on regarde la liste
  const boutonMes = () => { etatSauv(); V('mesP').hidden = !mes.length; V('mesP').lastChild.textContent = `Mes parcours (${mes.length})`; }, nomParDefaut = norme;
  Cache.lire('mes').then(l => { mes = l || []; boutonMes(); });
  async function conserver(p) { if (!p.idg) return true; const { ens, relief, garde, hors, ...c } = p; return await Cache.poser('mes:' + p.idg, { ...c, titre: p.titre || null }) !== null; }
  let majG = null; // enregistrement en cours : la liste l'attend
  async function basculer(p) {
    const id = p.idg; if (id) { p.idg = null; mes = mes.filter(x => x !== id); await Cache.poser('mes', mes); await Cache.oublier('mes:' + id); boutonMes(); return true; }
    p.idg = 'm' + Date.now(); navigator.storage?.persist?.().catch(() => {}); if (!await conserver(p) || await Cache.poser('mes', [p.idg, ...mes]) === null) { p.idg = null; return false; } mes = [p.idg, ...mes]; boutonMes(); return true;
  }
  // Télécharger ou suivre garde le parcours. Le même tracé déjà gardé n'est pas ajouté deux fois.
  const memeTrace = (a, b) => a.length === b.length && [0, .13, .29, .5, .71, .87, 1].every(u => { const i = Math.round(u * (a.length - 1)); return a[i][0] === b[i][0] && a[i][1] === b[i][1]; });
  let finDit; const annonce = t => { V('dit').textContent = t; V('dit').hidden = false; clearTimeout(finDit); finDit = setTimeout(() => { V('dit').hidden = true; }, 4000); };
  let fileG = Promise.resolve(); // l'un après l'autre : deux appuis rapprochés ne gardent qu'une fois
  const garderAuto = p => fileG = fileG.then(async () => {
    if (p.idg && mes.includes(p.idg)) return; p.idg = null;
    for (const id of mes) { const c = await Cache.lire('mes:' + id); if (c && memeTrace(c.pts, p.pts)) { p.idg = id; p.titre ||= c.titre; return; } }
    annonce(await basculer(p) ? 'Gardé dans Mes parcours' : "Parcours non gardé : plus de place sur l'appareil");
  }).catch(e => console.warn(e));
  async function ouvrirMes() {
    await majG; await fileG;
    const l = (await Promise.all(mes.map(id => Cache.lire('mes:' + id)))).filter(Boolean); if (!l.length) { mes = []; boutonMes(); return; }
    couper(); id++; const av = res.length && !res[0].garde ? { res, tous } : recherche; vider(); recherche = av; res = l.map((p, i) => ({ ...p, n: i + 1, couleur: COULEURS[i % 15], garde: 'liste', hors: false })); tous = true; onglet('p'); poser(1, false); lister(); V('versP').hidden = false; dessiner(); fiche(); scene?.tout();
  }
  // Les changements faits dans la liste sont repris dans les résultats
  async function revenir() {
    const r = recherche; if (!r) return; for (const p of r.res) if (p.idg) { const c = mes.includes(p.idg) && await Cache.lire('mes:' + p.idg); if (!c) p.idg = null; else { const { n, couleur, hors } = p; Object.assign(p, c, { n, couleur, hors, relief: null }); } }
    couper(); id++; vider(); recherche = null; res = r.res; tous = r.tous; onglet('p'); lister(); V('versP').hidden = false; dessiner(); fiche(); scene?.tout();
  }
  V('mesP').onclick = ouvrirMes;
  // Android peut arrêter la page quand l'appli est derrière : les parcours affichés sont notés au moment de partir, et remis si elle redémarre toute seule
  const nu = l => l.map(({ relief, ...p }) => p);
  function noterEcran() { stocker(); if (enSuivi || ed || !V('attente').hidden) return; res.length ? Cache.poser('ecran', { t: Date.now(), res: nu(res), tous, sel, o: surO(), recherche: recherche && { res: nu(recherche.res), tous: recherche.tous } }) : Cache.oublier('ecran'); }
  // Noté aussi peu après chaque changement : une page tuée n'a pas le temps de finir son écriture
  setInterval(() => { const k = [res.length && res[0].pts, res.length, sel, recherche]; if (!enSuivi && !ed && V('attente').hidden && !document.hidden && k.some((v, i) => v !== vuE[i])) { vuE = k; noterEcran(); } }, 1500); let vuE = [0, 0, -1, null];
  addEventListener('pagehide', noterEcran); document.addEventListener('visibilitychange', () => { if (document.hidden) noterEcran(); });
  // Une recherche interrompue par un arrêt de la page repart toute seule, une fois ; si elle échoue encore, on le dit au lieu d'insister
  let reprise = 0; function noterCherche() { Cache.poser('ecran', { t: Date.now(), cherche: reprise + 1 }); reprise = 0; }
  async function remettreEcran() {
    if (!(natif?.relance?.() || document.wasDiscarded)) return Cache.oublier('ecran'); const x = await Cache.lire('ecran');
    if (x?.cherche && Date.now() - x.t < 36e5 && !res.length && !enSuivi && V('attente').hidden) { if (x.cherche > 1) { Cache.oublier('ecran'); return erreur("Android a arrêté la recherche deux fois de suite. Réduis la distance, ou garde l'appli à l'écran pendant le calcul."); } reprise = x.cherche; V('reglages').requestSubmit(); return annonce('Recherche interrompue : elle repart'); }
    if (!x?.res?.length || Date.now() - x.t > 12 * 36e5 || (natif?.actif?.() && await Cache.lire('suivi')) || res.length || !V('attente').hidden || enSuivi) return;
    recherche = x.recherche; res = x.res; tous = x.tous; onglet('p'); lister(); V('versP').hidden = false; dessiner(); fiche(); const i = visibles().findIndex(p => p.n === x.sel); i >= 0 ? choisir(i) : scene?.tout(); if (x.o === 'r') onglet('r');
  }
  // Pages du menu : historique, cartes hors réseau, pendant la sortie, sauvegarde. Le retour ramène là où on était
  $$('#menuP [data-pm]').forEach(b => { b.onclick = () => { precM = surO(); onglet('m'); $$('#pageM [data-m]').forEach(e => { e.hidden = e.dataset.m !== b.dataset.pm; }); V('pmTitre').textContent = b.textContent; if (haut === 0) poser(1); }; });

  // ---------- Appui prolongé : choisir plusieurs parcours ou plusieurs traces, puis les supprimer ----------
  let choixS = null, avale = 0; // { mes: bool, ids: Set }
  const lignesC = () => [...(choixS?.mes ? V('liste') : V('soListe')).querySelectorAll('.k')].filter(b => idC(b)), idC = b => b.classList.contains('so') ? b.dataset.id : res.find(p => p.n === +b.dataset.n)?.idg;
  const quoi = n => (choixS.mes ? 'parcours' : `trace${n > 1 ? 's' : ''}`);
  function peindreC() {
    const n = choixS?.ids.size || 0; V('choixM').hidden = !choixS; document.body.classList.toggle('choisit', !!choixS); $$('.k[aria-pressed]').forEach(b => b.removeAttribute('aria-pressed')); delete V('chOui').dataset.s; if (!choixS) return;
    const l = lignesC(); l.forEach(b => b.setAttribute('aria-pressed', choixS.ids.has(idC(b)))); V('chN').textContent = `${n} ${quoi(n)}`; V('chTout').hidden = n === l.length; V('chOui').textContent = 'Supprimer';
  }
  function finChoix() { if (!choixS) return; choixS = null; peindreC(); }
  for (const id of ['liste', 'soListe']) {
    let m = 0, d = null; const boite = V(id), lacher = () => { clearTimeout(m); d = null; };
    boite.addEventListener('pointerdown', e => { avale = 0; lacher(); const b = e.target.closest('.k'); if (!b || !e.isPrimary || e.button || (id === 'liste' && res[0]?.garde !== 'liste') || !idC(b)) return; d = [e.clientX, e.clientY];
      m = setTimeout(() => { if (!d || tireC) return; d = null; avale = Date.now(); navigator.vibrate?.(18); if (!choixS) choixS = { mes: id === 'liste', ids: new Set() }; choixS.ids.add(idC(b)); peindreC(); accorder(); }, 480); });
    boite.addEventListener('pointermove', e => { if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 9) lacher(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) boite.addEventListener(t, lacher);
    boite.addEventListener('contextmenu', e => { if (e.target.closest('.k')) e.preventDefault(); });
    // Le relâchement qui suit l'appui prolongé ne doit pas ouvrir la fiche ; ensuite, un appui coche ou décoche
    boite.addEventListener('click', e => { const b = e.target.closest('.k'); if (!b) return; if (avale) { avale = 0; e.preventDefault(); return e.stopPropagation(); } if (!choixS) return; e.preventDefault(); e.stopPropagation(); const i = idC(b); if (!i) return; choixS.ids.has(i) ? choixS.ids.delete(i) : choixS.ids.add(i); choixS.ids.size ? peindreC() : finChoix(); }, true);
  }
  V('chNon').onclick = finChoix; V('chTout').onclick = () => { lignesC().forEach(b => choixS.ids.add(idC(b))); peindreC(); };
  V('chOui').onclick = async () => {
    const b = V('chOui'), c = choixS, n = c.ids.size; if (!b.dataset.s) { b.dataset.s = 1; b.textContent = `Confirmer : ${n} ${quoi(n)}`; setTimeout(() => { if (choixS === c && b.dataset.s) { delete b.dataset.s; b.textContent = 'Supprimer'; } }, 5000); return; }
    const mot = quoi(n); finChoix();
    if (c.mes) { await (fileG = fileG.then(async () => { mes = mes.filter(x => !c.ids.has(x)); await Cache.poser('mes', mes); for (const i of c.ids) await Cache.oublier('mes:' + i); }).catch(e => console.warn(e))); boutonMes(); for (const p of res) if (c.ids.has(p.idg)) p.idg = null; if (res[0]?.garde === 'liste') { sel = -1; V('detail').replaceChildren(); if (elaguer() && res[0]?.garde === 'liste') { dessiner(); fiche(); scene?.tout(); } } }
    else { taire(); for (const m of sorties.filter(m => c.ids.has(m.id))) await Sorties.supprimer(m); await peindreSorties(); }
    annonce(`${n} ${mot} supprimé${mot[0] === 't' ? 'e' : ''}${n > 1 ? 's' : ''}`); accorder();
  };
  // Le nom suit le parcours : liste, carte, GPX et, s'il est gardé, carte hors réseau
  async function nommer(p, t) {
    p.titre = t.trim().replace(/\s+/g, ' ').slice(0, 60) || null; if (p.titre === norme(p)) p.titre = null; conserver(p); const z = zoneDe(p); if (!z) return; const nom = p.titre || nomParDefaut(p);
    z.nom = nom; await Hors.renommer(z.id, nom); const c = await Cache.lire('zone-p:' + z.id); if (c) await Cache.poser('zone-p:' + z.id, { ...c, titre: p.titre }); peindreZones();
  }
  // Option sous le bouton GPX
  function lierCarte(e, p) {
    const l = e.querySelector('.hc'); if (!l) return; const c = l.querySelector('input'), t = l.querySelector('small'), z = { b: Hors.autour(p.pts, 1200), pts: p.pts.map(q => [q[0], q[1]]), photo: E.style === 'satellite' }, poids = mo(Hors.estimer(z).octets);
    e.carte = () => { const g = zoneDe(p), a = g && encours.get(g.id); c.disabled = !!g; if (g) c.checked = true; t.textContent = a ? `Téléchargement ${Math.floor(a.part * 100)} %` : g ? g.fini ? `Gardée, ${mo(g.octets)}. À gérer dans le menu, Cartes hors réseau.` : 'Incomplète : à reprendre dans le menu, Cartes hors réseau.' : `Au téléchargement du GPX, environ ${poids}${z.photo ? ' avec la photo' : ''}`; if (!g && !c.matches(':focus')) c.checked = E.garderCarte; }; e.carte();
    c.onchange = () => { change({ garderCarte: c.checked }); };
    e.querySelector('.gpx').addEventListener('click', async () => {
      if (!c.checked || zoneDe(p)) return; const n = { ...z, id: 'p' + Date.now(), type: 'parcours', signe: signe(p), nom: p.titre || nomParDefaut(p) };
      const { ens, relief, ...copie } = p; await Cache.poser('zone-p:' + n.id, copie); telecharger(n);
    });
  }
  // Secteur au choix : le cadre à l'écran délimite ce qui sera gardé
  let pesee = 0, zoneVue = null;
  function peser() {
    clearTimeout(pesee); pesee = setTimeout(() => {
      if (V('garder').hidden) return; const b = scene.zone(V('cadre').getBoundingClientRect()), km = (b[2] - b[0]) * 111.195 * Math.cos(b[1] * Math.PI / 180), kmH = (b[3] - b[1]) * 111.195, trop = km * kmH > 6000; zoneVue = { b, photo: V('gaPhoto').checked };
      const o = trop ? Infinity : Hors.estimer(zoneVue).octets; V('gaOui').disabled = o > LIMITE; V('gaPoids').innerHTML = o > LIMITE ? `<b>${fr(km)} km sur ${fr(kmH)}</b> : trop grand, zoome un peu.` : `<b>${fr(km, km < 10 ? 1 : 0)} km sur ${fr(kmH, kmH < 10 ? 1 : 0)}</b>, environ <b>${mo(o)}</b>. Tu pourras y chercher des parcours sans réseau.`;
    }, 120);
  }
  function cadrerZone(o) { document.body.classList.toggle('vise', o); V('cadre').hidden = V('garder').hidden = !o; if (o) { V('styles').hidden = true; V('dessus').setAttribute('aria-pressed', false); V('gaPoids').textContent = 'Calcul du poids'; V('gaOui').disabled = true; V('cadre').style.bottom = V('garder').offsetHeight + 40 + 'px'; } scene.cadrer(o, zones); if (o) peser(); }
  V('hoPlus').onclick = () => { if (scene?.etat) cadrerZone(true); else annonce("La carte n'est pas encore prête"); };
  V('gaNon').onclick = () => cadrerZone(false); V('gaPhoto').onchange = peser;
  V('gaOui').onclick = async () => {
    const z = { ...zoneVue, id: 's' + Date.now(), type: 'secteur', nom: 'Secteur' }, c = [(z.b[0] + z.b[2]) / 2, (z.b[1] + z.b[3]) / 2]; cadrerZone(false);
    // La commune au centre donne son nom au secteur
    try { const f = (await (await fetch(`https://data.geopf.fr/geocodage/reverse?index=address&limit=1&lon=${c[0]}&lat=${c[1]}`, { signal: AbortSignal.timeout(4000) })).json()).features?.[0]; if (f?.properties.city) z.nom = 'Secteur de ' + f.properties.city; } catch { /* nom par défaut */ }
    telecharger(z);
  };
  // ---------- Suivi en direct ----------
  // Virages et écarts, dits à voix haute et doublés d'une vibration : une longue à gauche, deux courtes à droite
  const VIB = { gauche: [0, 500], droite: [0, 160, 140, 160], alerte: [0, 250, 120, 250, 120, 250], fin: [0, 500, 150, 500, 150, 900], ok: [0, 120] }, mots = v => v < 950 ? Math.max(10, Math.round(v / 10) * 10) + ' mètres' : fr(v / 1000, 1) + ' kilomètres';
  V('voixAide').textContent = natif ? 'Direction seulement : virages et écarts, même écran éteint' : "Direction seulement, quand l'écran est allumé";
  // Appli 1.6 : l'autorisation « Superposition » rend sûr le retour en vue éco quand on verrouille depuis une autre appli
  const montrerSup = () => { if (!natif?.superposition) return; const o = natif.superposition(); V('supF').hidden = false; V('supB').hidden = o; V('supT').textContent = o ? "Même si une autre appli était ouverte pendant la sortie" : "Pour qu'elle revienne à coup sûr si une autre appli était ouverte : autorise « Superposition » pour Traces trail"; };
  V('supB').onclick = () => natif.demanderSuperposition(); document.addEventListener('visibilitychange', montrerSup); montrerSup();
  // Un seul bouton fait défiler les quatre modes, dans les réglages comme pendant la course
  const MODES = { tout: ['Voix et vibrations', 'v p'], vibre: ['Vibrations seules', 'p'], voix: ['Voix seule', 'v'], rien: ['Silence', ''] }, HP = 'M4 10v4h3l5 4V6L7 10z', TEL = 'M9 4h6a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z';
  const voixOn = () => /tout|voix/.test(E.alertes), vibreOn = () => /tout|vibre/.test(E.alertes);
  function montrerMode() { const [n] = MODES[E.alertes] || MODES[E.alertes = 'tout']; $$('.alertes').forEach(b => { b.innerHTML = (vibreOn() && !voixOn() ? FL(TEL + 'M4 9v6M20 9v6') : FL(HP + (voixOn() ? 'M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11' : 'M16 10l4 4M20 10l-4 4'))) + `<span>${n}</span>`; b.ariaLabel = `Alertes : ${n}. Appuie pour changer`; }); }
  $$('.alertes').forEach(b => b.onclick = () => { const l = Object.keys(MODES); change({ alertes: l[(l.indexOf(E.alertes) + 1) % l.length] }); montrerMode(); if (enSuivi) annonce(MODES[E.alertes][0]); self.speechSynthesis?.cancel(); annoncer('', 'ok', true); });
  montrerMode();
  // iPhone : la voix n'est permise qu'après une première parole lancée par un appui, et le suivi s'arrête avec l'écran
  const debloquerVoix = () => { if (!iphone || !self.speechSynthesis) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'fr-FR'; speechSynthesis.speak(u); };
  let partiA = 0; if (iphone) { V('iph').hidden = !!navigator.standalone; document.addEventListener('visibilitychange', () => { if (document.hidden) return void (partiA = Date.now()); if (enSuivi?.marche === 'oui' && partiA && Date.now() - partiA > 15000) annonce(`Suivi coupé ${Math.max(1, Math.round((Date.now() - partiA) / 60000))} min : écran verrouillé ou autre appli`); }); }
  // La voix ne dit que la direction : virages, écart, retour, contresens, arrivée. Le reste (GPS perdu, oubli d'enregistrer) vibre et s'affiche
  function annoncer(t, vib, force) {
    if (enSuivi?.marche === 'pause' && !force) return;
    if (natif) return natif.annoncer(voixOn() ? t : '', vibreOn() ? (VIB[vib] || []).join() : ''); if (vib && vibreOn()) navigator.vibrate?.(VIB[vib].slice(1));
    if (t && voixOn() && self.speechSynthesis) { if (iphone && speechSynthesis.paused) speechSynthesis.resume(); const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; speechSynthesis.speak(u); }
  }
  function guider(s, e, cum) {
    const t = Date.now(), Vi = s.calcul.virages, dire = (cle, texte, vib, repete) => { if (s.dits.has(cle) && !(repete && t - s.dits.get(cle) > repete)) return; s.dits.set(cle, t); annoncer(texte, vib); };
    if (e.flou) { s.flou ||= t; return; } s.flou = 0;
    if (e.hors) { if (s.rejoint) return annoncesP(s.rejoint.e, s.rejoint.virages, s.rejoint.dits); if (s.parti) dire('hors', `Tu t'écartes du parcours. Il est à ${mots(e.ecart)}${e.cote ? ', sur ta ' + e.cote : ''}.`, 'alerte', 90000); return; }
    if (s.dits.delete('hors')) annoncer('De retour sur le parcours.', 'ok');
    if (e.fini) return dire('fini', 'Arrivée. Parcours terminé.', 'fin'); if (e.envers) return dire('envers', 'Tu vas à contresens du parcours.', 'alerte', 60000); s.dits.delete('envers');
    annoncesP(e, Vi, s.dits);
  }
  // Dos au chemin du retour
  const dosAu = (j, e) => j && e.marche != null && j.e.reste > 25 && Math.abs(((j.calcul.cap(j.e.d) - e.marche) % 360 + 540) % 360 - 180) > 125;
  const quoiP = v => !v.rejoint ? v.quoi : v.quoi === 'tout droit' ? 'tu rejoins le parcours' : `${v.quoi}, tu rejoins le parcours`;
  function annoncesP(e, Vi, dits) {
    const t = Date.now(), dire = (cle, texte, vib) => { if (dits.has(cle)) return; dits.set(cle, t); annoncer(texte, vib); };
    const i = Vi.findIndex(v => v.d > e.d - 4), v = Vi[i]; e.virage = v && v.d - e.d < 120 ? v : null; if (v) {
      const r = v.d - e.d, n = Vi[i + 1], suite = n && n.d - v.d < 45 ? `, puis ${quoiP(n)}` : '', vib = v.quoi.includes('gauche') ? 'gauche' : v.quoi.includes('droite') ? 'droite' : v.rejoint ? 'ok' : 'alerte';
      if (r <= 20) { dits.set('v' + i, t); dire('V' + i, `Maintenant, ${quoiP(v)}${suite}.`, vib); } else if (r <= 75 && r > 30) dire('v' + i, `Dans ${mots(r)}, ${quoiP(v)}${suite}.`);
    }
  }
  const copieDe = ({ ens, relief, ...c }) => c, m10 = v => v < 950 ? Math.round(v / 10) * 10 + ' m' : fr(v / 1000, 1) + ' km';
  const veiller = async () => { if (enSuivi?.dernier && !document.hidden) { situer(enSuivi); tracerFait(enSuivi, true); tracerEco(true); } if (enSuivi?.velo && natif?.ecran) return natif.ecran(true); if ((natif && !enSuivi?.velo) || !enSuivi || document.hidden || (enSuivi.veille && !enSuivi.veille.released)) return; const s = enSuivi; try { const w = await navigator.wakeLock.request('screen'); if (enSuivi === s) s.veille = w; else w.release(); } catch { s.sansVeille = true; } };
  document.addEventListener('visibilitychange', veiller);
  const messageS = (t, c = '') => { if (enSuivi?.marche === 'pause') { t = "En pause : rien n'est enregistré"; c = ''; } if (V('suMsg').textContent !== t) V('suMsg').textContent = t; V('suivi').dataset.e = c; if (enSuivi && (enSuivi.velo || ecoVu())) tete({ msg: t, c }); };
  function suivre(p, d, t, type = typeVelo(p), suite) {
    if (enSuivi || ed || !scene?.etat) return; if (scene.meteo.on) meteo(false); cacherS(); proposer(null); demanderArret(false); const s = enSuivi = { p, velo: type, calcul: Suivi.creer(p.pts, p.plus, type ? { velo: true, virages: guideOk(p, type) ? p.guide.virages : undefined } : {}), hors: false, note: 0, vu: 0, dits: new Map(), marche: d || suite ? 'oui' : 'attente', trace: Sorties.enregistreur({ v: 2, prevu: +p.km.toFixed(1), nom: p.titre && !/, \d+,\d km$/.test(p.titre) ? p.titre : nomS(type ? 'velo' : p.d?.sport || E.sport), sport: type ? 'velo' : p.d?.sport || E.sport, vtt: type === 'vtt' }, suite) }; peindreSorties(); if (d) { s.calcul.reprendre(d, t); s.d = d; }
    if (!estGrand()) grand(true); document.body.classList.add('suivi'); document.body.classList.toggle('velo', !!type); V('suivi').hidden = false; V('suRej').hidden = V('suNon').hidden = V('suAuto').hidden = true; if (type) preparerVelo(s); V('styles').hidden = true; V('dessus').setAttribute('aria-pressed', false); V('suCentre').hidden = true;
    chiffres({ reste: s.calcul.L - (d || 0), plusReste: p.plus - s.calcul.plus(d || 0), d: d || 0 }); messageS('Recherche de ta position'); scene.suivre(true, type ? 650 : 900); if (!type) calculV('avance', { pts: ll(p), pied: true }).catch(() => {}); natif?.verrou?.(true); mettreEco(); veiller(); if (iphone) { debloquerVoix(); annonce("iPhone : ne verrouille pas l'écran, le suivi s'arrêterait. La vue éco le laisse sombre."); } boutonJeu(); if (s.marche === 'oui') retenir(s, d);
    if (natif) natif.suivre(`${fr(p.km, 1)} km, ${fr(p.plus)} m D+`); else s.id = navigator.geolocation.watchPosition(g => recevoir(s, g), e => { if (enSuivi === s) messageS(e.code === 1 ? "Position refusée : autorise-la pour ce site dans le navigateur." : 'Signal GPS perdu, nouvel essai en cours.', 'ko'); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    s.garde = setInterval(() => { if (s.vu && Date.now() - s.vu > 25000 && !document.hidden) messageS('Signal GPS perdu, dernière position affichée.', 'ko'); }, 5000);
  }
  // L'écran de suivi s'ouvre sans rien enregistrer : la trace commence au bouton lecture, et la pause l'arrête sans perdre le guidage affiché
  const retenir = (s, d) => Cache.poser('suivi', { p: copieDe(s.p), velo: s.velo, d: d || 0, t: Date.now(), trace: s.trace.id });
  function boutonJeu() { const b = V('suJeu'), m = enSuivi?.marche || 'attente', on = m === 'oui'; natif?.enregistrement?.(m); b.dataset.m = m; b.className = on ? 'ch2' : 'go'; b.innerHTML = (on ? PAUSE : JOUER) + `<span>${on ? 'Pause' : m === 'pause' ? "Reprendre l'enregistrement" : "Démarrer l'enregistrement"}</span>`; b.ariaLabel = on ? "Mettre l'enregistrement en pause" : b.textContent; }
  V('suJeu').onclick = () => {
    const s = enSuivi; if (!s) return; const av = s.marche; s.repere = null; s.rappels = 0; if (av === 'oui') { s.marche = 'pause'; s.trace.couper(); messageS(''); } else { s.marche = 'oui'; if (av === 'attente') { s.trace.demarrer(); retenir(s, s.d); } messageS(s.dernier ? 'Enregistrement en cours' : 'Recherche de ta position', s.dernier ? 'ok' : ''); }
    navigator.vibrate?.(30); boutonJeu(); annonce(av === 'oui' ? 'En pause' : av === 'pause' ? 'Enregistrement repris' : 'Enregistrement lancé');
  };
  // Oubli : on avance sur le parcours sans enregistrer
  function rappeler(s, e, p) {
    if (s.marche === 'oui' || e.flou) return; s.repere ||= p; if (Parcours.dist(s.repere, p) < (s.rappels ? 300 : s.marche === 'pause' ? 150 : 60) || (s.marche === 'attente' && e.hors)) return;
    s.repere = p; s.rappels = (s.rappels || 0) + 1; const t = s.marche === 'pause' ? 'Enregistrement toujours en pause' : "L'enregistrement n'est pas lancé"; annonce(t); annoncer('', 'alerte', true);
  }
  function chiffres(e) {
    const s = enSuivi; if (s.velo) return chiffresV(e); const part = Math.max(0, e.reste) / s.calcul.L, m = Math.round(prevoir(s.p, pied(s.p)).entre(s.calcul.L - Math.max(0, e.reste), s.calcul.L, e.plusReste)); V('suReste').textContent = fr(e.reste / 1000, 1); V('suPlus').textContent = fr(e.plusReste); s.chiffres = e; const [a, b] = E.infoPied === 'heure' ? [heureA(new Date(Date.now() + m * 6e4)), 'arrivée'] : E.infoPied === 'moy' ? moyenne(s) : [m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'), 'environ']; V('suTemps').textContent = a; V('suI').lastChild.textContent = b; V('suPart').value = 1 - part;
  }
  // À vélo, tant que le parcours n'est pas commencé : tout reste à faire, et le trajet d'approche peut croiser la boucle sans la commencer
  function versDepart(s, e, g) {
    const p = [g.coords.longitude, g.coords.latitude], C = s.calcul, j = s.rejoint, debut = { d: 0, reste: C.L, plusReste: C.plus(C.L), fini: false, envers: false };
    if (j?.vers && !e.flou) {
      let ou1 = -1; for (let x = j.d, m = 35; x <= Math.min(C.L, j.d + 400); x += 20) { const l = Parcours.dist(p, C.ll(x)); if (l < m) { m = l; ou1 = x; } } if (ou1 < 0) return { ...e, ...debut, hors: true, ecart: Math.max(e.ecart, 60) };
      C.reprendre(ou1, g.timestamp); return C.avancer({ p, precision: g.coords.accuracy, t: g.timestamp, cap: g.coords.heading, vitesse: g.coords.speed }); }
    if (!e.hors) return e; const m = Parcours.dist(p, C.ll(0)); return e.ecart > 1000 ? { ...e, ...debut, ecart: m, pres: C.ll(0), depart: true } : { ...e, ...debut };
  }
  function recevoir(s, g) {
    if (enSuivi !== s) return; const c = g.coords; let e = s.calcul.avancer({ p: [c.longitude, c.latitude], precision: c.accuracy, t: g.timestamp, cap: c.heading, vitesse: c.speed }); s.vu = Date.now(); if (s.velo && !s.parti) e = versDepart(s, e, g);
    e = terminer(s, e); rappeler(s, e, [c.longitude, c.latitude]); if (s.marche === 'oui') s.trace.ajouter([c.longitude, c.latitude], e.hors || e.flou || s.termine ? null : s.calcul.alt(e.d), g.timestamp, c.speed, c.accuracy); s.dernier = { ...e, p: [c.longitude, c.latitude], a: null }; poserSur(s, e, c.accuracy); tracerFait(s); if (!document.hidden) situer(s); if (!e.hors) chiffres(e);
    s.hors = e.hors; s.d = e.d; s.fini = e.fini; if (!e.hors && e.d > 40) s.parti = true; if (s.velo) { recevoirV(s, e, c, g.timestamp); return noter(s, e); }
    // Hors du parcours, le retour est proposé par un bouton : rien n'est calculé sans accord
    if (!e.flou && !e.hors) { s.essais = 0; s.retour = ''; }
    avancerRetour(s, e, c, g.timestamp);
    const j = s.rejoint; if (j && !e.flou) chiffres({ ...e, reste: Math.min(s.calcul.L, s.calcul.L - j.d + j.e.reste), plusReste: Math.max(0, s.calcul.plus(s.calcul.L) - s.calcul.plus(j.d)) });
    const cum = (s.p.relief ||= relief(s.p)).cum; guider(s, e, cum); const ici = s.p.blocs.find(b => b.nom === 'cote' && e.d >= cum[b.debut] && e.d < cum[b.fin]), suite = s.p.blocs.find(b => b.nom === 'cote' && cum[b.debut] > e.d && cum[b.debut] - e.d < 500), nom = s.p.inverse ? 'Descente' : 'Côte';
    if (e.flou) messageS(`GPS imprécis, à ${Math.round(e.precision)} m près`, 'ko');
    else if (e.hors && j) { const v = j.virages.find(v => v.d > j.e.d - 4), r = v ? m10(Math.max(10, v.d - j.e.d)) : ''; messageS(dosAu(j, e) ? `Fais demi-tour, parcours rejoint dans ${m10(Math.max(10, j.e.reste))}` : !v || v.rejoint ? `Parcours rejoint dans ${m10(Math.max(10, j.e.reste))}` : `${maj(v.quoi)} dans ${r}, parcours rejoint dans ${m10(Math.max(10, j.e.reste))}`); }
    else if (e.hors) messageS(s.retour ? `${s.retour}. Parcours à ${m10(e.ecart)}` : s.parti ? `Tu t'écartes : parcours à ${m10(e.ecart)}${e.cote ? ', sur ta ' + e.cote : ''}` : `Parcours à ${m10(e.ecart)} de toi à vol d'oiseau`, 'ko');
    else if (e.fini) messageS(texteFin(s), 'ok'); else if (e.envers) messageS('Tu vas à contresens du parcours', 'ko');
    else if (e.virage) messageS(`${e.virage.quoi.replace(/^./, c => c.toUpperCase())} dans ${m10(Math.max(10, e.virage.d - e.d))}`); else if (ici) messageS(`${nom} : encore ${m10(cum[ici.fin] - e.d)}`); else if (suite) messageS(`${nom} dans ${m10(cum[suite.debut] - e.d)} : ${m10(suite.l)} à ${fr(suite.p * 100)} %`); else messageS('Sur le parcours', 'ok');
    boutonsRetour(s, s.dernier); if (ecoVu()) { tete({ e: s.dernier }); tracerEco(); } noter(s, e);
  }
  // Arrivée : une fois le parcours terminé, plus d'alerte d'écart, sauf si on le recommence pour de bon
  function terminer(s, e) {
    if (e.fini) { if (!s.termine) { s.termine = true; s.refait = null; document.body.classList.add('termine'); } } else if (s.termine && !e.flou) { if (!e.hors && e.reste > 300) { s.refait ??= e.d; if (e.d - s.refait > 300) { s.termine = false; s.dits.clear(); document.body.classList.remove('termine'); return e; } } else s.refait = null; }
    return s.termine ? { ...e, fini: true, hors: false, envers: false, sur: null, d: s.calcul.L, reste: 0, plusReste: 0 } : e;
  }
  const texteFin = s => 'Parcours terminé' + (s.marche === 'oui' ? ", l'enregistrement continue" : '');
  // Trace réelle, redessinée toutes les 2 s au plus, moins souvent quand elle devient très longue
  function tracerFait(s, force) { if (document.hidden || ecoVu()) return; const t = Date.now(); if (!force && t - (s.faitT || 0) < Math.max(2000, s.trace.vue.reduce((n, l) => n + l.length, 0) / 2)) return; s.faitT = t; scene.fait(s.trace.vue); }
  // Position dessinée : posée sur la voie la plus probable, parcours d'abord. La trace et les alertes gardent la position du GPS
  function poserSur(s, e, precision) {
    const C = s.calcul, x = s.dernier; if (!document.hidden) chargerRues(s, x.p); const r = (s.aimant ||= Aimant.creer())({ q: C.xy(x.p), precision, marche: e.marche, parcours: e.hors || e.flou ? null : e.sur, rues: s.rues ? s.rues.l.map(r => r[2]) : [] });
    if (r) { const o = s.p.pts[0], u = C.xy([o[0] + .01, o[1] + .01]); x.a = [o[0] + r.q[0] * .01 / u[0], o[1] + r.q[1] * .01 / u[1]]; x.am = r.cap; }
  }
  const situer = s => { const x = s.dernier; scene.position(x.a ? { ...x, p: x.a, marche: x.am ?? x.marche } : x); };
  const noter = (s, e) => { if (s.marche !== 'attente' && Date.now() - s.note > 20000) { s.note = Date.now(); e.fini ? Cache.oublier('suivi') : Cache.poser('suivi', { p: copieDe(s.p), velo: s.velo, d: e.d, t: Date.now(), trace: s.trace.id }); } };
  function arreter() {
    const s = enSuivi; if (!s) return; enSuivi = null; if (natif) natif.arreter(); else navigator.geolocation.clearWatch(s.id); natif?.ecran?.(false); natif?.verrou?.(false); verrou = false; document.body.classList.remove('velo', 'eco', 'verrou', 'termine'); V('vb').hidden = V('ligne').hidden = true; self.speechSynthesis?.cancel(); clearInterval(s.garde); s.veille?.release().catch(() => {}); finirNote().then(() => s.trace.fermer(altitudes)).then(m => { annonce(s.marche === 'attente' ? "Suivi fermé, rien n'a été enregistré" : m ? 'Trace enregistrée' : m === false ? "Trace non enregistrée : plus de place sur l'appareil" : 'Trace trop courte, non enregistrée'); peindreSorties(); }); Cache.oublier('suivi'); document.body.classList.remove('suivi'); V('suivi').hidden = true; scene.suivre(false); proposer(null); grand(false); accorder();
  }

  // ---------- Vélo : calculs à part, pour ne jamais bloquer l'écran ----------
  let ouvV = null, nV = 0; const attV = new Map();
  function calculV(action, a, suivi) {
    if (!ouvV) { ouvV = new Worker('travailleur.js?v=77'); ouvV.onmessage = ({ data }) => { const x = attV.get(data.id); if (!x) return; if (data.type === 'suivi') return x.suivi?.(data.part); attV.delete(data.id); data.erreur ? x.non(new Error(data.erreur)) : x.oui(data.r); }; ouvV.onerror = () => { const l = [...attV.values()]; attV.clear(); ouvV?.terminate(); ouvV = null; l.forEach(x => x.non(new Error('calcul'))); }; }
    return new Promise((oui, non) => { attV.set(++nV, { oui, non, suivi }); ouvV.postMessage({ type: 'velo', action, id: nV, a }); });
  }
  const guideOk = (p, v) => p.guide && p.guide.vtt === (v === 'vtt') && !p.guide.incomplet, ll = p => p.pts.map(q => [q[0], q[1]]);
  async function preparerVelo(s) {
    s.tours = montees(s.p.relief ||= relief(s.p)); if (guideOk(s.p, s.velo)) return; s.prep = 'Préparation des virages';
    try { const g = await calculV('preparer', { pts: ll(s.p), vtt: s.velo === 'vtt' }); s.p.guide = { vtt: s.velo === 'vtt', virages: g.virages, incomplet: g.incomplet }; s.calcul.virages = g.virages; s.prep = ''; conserver(s.p); }
    catch { s.prep = s.p.guide || s.calcul.virages.length ? '' : 'Virages indisponibles sans réseau : suis la ligne'; if (s.p.guide) s.calcul.virages = s.p.guide.virages; }
    if (enSuivi === s) s.dernier ? tete({ e: s.dernier }) : null;
  }
  // Montées d'au moins 30 m à 3 % ou plus, une petite descente ne les coupe pas
  function montees(r) {
    const l = [], pas = 50, n = Math.floor(r.L / pas); let b = 0, h = 0; const z = i => r.en(Math.min(r.L, i * pas)), clore = () => { const u = z(h) - z(b), m = (h - b) * pas; if (u >= 30 && u / m >= .03) l.push({ d: b * pas, f: h * pas, l: m, p: u / m }); };
    for (let i = 1; i <= n; i++) { if (z(i) > z(h)) h = i; if (h === b ? z(i) <= z(b) + 1 : z(h) - z(i) > Math.max(8, (z(h) - z(b)) * .15)) { if (h > b) clore(); b = h = i; } else if (z(i) - z(b) < (i - b) * pas * .012) b = h = i; } clore(); return l;
  }

  // ---------- Bandeau : une flèche, une distance, une rue ----------
  const G = d => `<svg viewBox="0 0 100 100" aria-hidden="true">${d}</svg>`, DROIT = G('<path d="M50 90V14M28 36l22-22 22 22"/>'), DEMI = G('<path d="M74 90V40a23 23 0 0 0-46 0v36M10 58l18 20 18-20"/>'), MONT = G('<path d="M8 82 40 30l18 26 12-16 24 42z"/>');
  const ARRIVEE = G('<path d="M24 92V12M24 14h54v40H24M42 14v40M60 14v40M24 34h54"/>');
  const angleDe = v => v.t ?? (q => q === 'demi-tour' ? 180 : (/serré/.test(q) ? 150 : /légère/.test(q) ? 40 : /reste/.test(q) ? 22 : 90) * (/gauche/.test(q) ? -1 : 1))(v.quoi);
  function dessinV(v) {
    if (v.quoi === 'tout droit') return DROIT; if (v.quoi === 'demi-tour') return DEMI; const t = angleDe(v), R = Math.PI / 180, en = (r, a, x = 50, y = 48) => [x + r * Math.sin(a * R), y - r * Math.cos(a * R)].map(n => n.toFixed(1)).join(' ');
    const pointe = (r, a, x, y) => `M${en(r, a, x, y)}l${[1, -1].map(s => { const k = (a + 180 + 42 * s) * R; return [24 * Math.sin(k), -24 * Math.cos(k)].map(n => n.toFixed(1)).join(' '); }).join(`M${en(r, a, x, y)}l`)}`;
    if (v.sortie !== undefined) return `<svg viewBox="0 0 100 100" aria-hidden="true" class="rp"><g opacity=".38"><circle cx="50" cy="48" r="20"/>${(v.bras || []).map(a => `<path d="M${en(20, a)}L${en(38, a)}"/>`).join('')}</g><path d="M50 96V68A20 20 0 ${180 - t > 180 ? 1 : 0} 0 ${en(20, t)}L${en(45, t)}${pointe(45, t, 50, 48)}"/></svg>`;
    const a = Math.abs(t), x = 50 - Math.sign(t) * Math.min(20, a / 5), y = a > 110 ? 34 : 48, r = a < 60 ? 38 : 46; return G(`<path d="M${x} 90V${y}L${en(r, t, x, y)}${pointe(r, t, x, y)}"/>`);
  }
  const rang = n => n === 1 ? '1<sup>re</sup>' : `${n}<sup>e</sup>`, dit = v => v.sortie !== undefined ? `au rond-point, ${v.sortie ? (v.sortie === 1 ? 'première' : ['', '', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième'][v.sortie]) + ' sortie' : Math.abs(v.t) < 35 ? 'tout droit' : v.t > 0 ? 'à droite' : 'à gauche'}` : v.quoi;
  const loinV = d => d < 995 ? `${d < 100 ? Math.max(5, Math.round(d / 5) * 5) : Math.round(d / 10) * 10} <small>m</small>` : `${fr(d / 1000, 1)} <small>km</small>`, maj = t => t.replace(/^./, c => c.toUpperCase());
  const seuils = v => [Math.max(200, v * 22), Math.max(50, v * 6.5)]; // 200 puis 50 m, plus tôt quand ça roule vite
  // Côté où se trouve le parcours quand on l'a quitté
  function ou(e) { if (e.marche == null) return ''; const k = Math.cos(e.p[1] * Math.PI / 180), a = (Math.atan2((e.pres[0] - e.p[0]) * k, e.pres[1] - e.p[1]) * 180 / Math.PI - e.marche + 900) % 360 - 180; return Math.abs(a) < 45 ? 'devant toi' : Math.abs(a) > 130 ? 'derrière toi' : a > 0 ? 'sur ta droite' : 'sur ta gauche'; }
  function tete({ e, msg, c }) {
    const s = enSuivi, B = V('vb'); if (!s) return; let k = '', h = ''; const bloc = (svg, gros, sous, pied = '') => `<div class="vl">${svg}<div>${gros}${sous ? `<span class="vr">${sous}</span>` : ''}</div></div>${pied}`, pied = (svg, t) => `<div class="vp">${svg}<span>${t}</span></div>`;
    if (msg || !e) { k = c === 'ko' ? 'ko' : ''; h = bloc('', `<b class="tx">${msg || ''}</b>`); }
    else if (e.flou) { k = 'ko'; h = bloc('', `<b class="tx">GPS imprécis</b>`, `à ${Math.round(e.precision)} m près`); }
    else if (e.fini) h = bloc(ARRIVEE, '<b class="tx">Parcours terminé</b>', s.marche === 'oui' ? "L'enregistrement continue" : '');
    else if (e.hors && !s.rejoint) { const o = ou(e); k = 'ko'; h = bloc(!o ? '' : o === 'derrière toi' ? DEMI : dessinV({ quoi: o === 'devant toi' ? 'tout droit' : '', t: /gauche/.test(o) ? -90 : 90 }), `<b class="tx">${s.parti ? 'Tu as quitté le parcours' : e.depart ? 'Le départ est' : 'Le parcours est'}</b>`, `à ${m10(e.ecart)}${o ? ', ' + o : ''}`, s.retour ? pied('', s.retour) : ''); }
    else if (e.envers && !s.rejoint) { k = 'ko'; h = bloc(DEMI, '<b class="tx">Tu roules à contresens</b>', 'du parcours'); if (!s.velo) h = h.replace('Tu roules', 'Tu vas'); }
    else {
      const j = s.rejoint, E1 = j ? j.e : e, Vi = j ? j.virages : s.calcul.virages, i = Vi.findIndex(v => v.d > E1.d - 6), v = Vi[i], r = v ? Math.max(0, v.d - E1.d) : 0, [D1] = s.velo ? seuils(s.v || 0) : [120], n = Vi[i + 1]; if (j) k = 'bleu';
      const cote = !j && s.velo && s.tours?.find(m => m.f > e.d + 30 && m.d - e.d < 500), prep = s.prep ? pied('', s.prep) : '', txtC = cote && pied(MONT, cote.d > e.d ? `Côte dans ${m10(cote.d - e.d)} : ${m10(cote.l)} à ${fr(cote.p * 100)} %` : `Côte : encore ${m10(cote.f - e.d)}`), suite = v && n && n.d - (v.fin ?? v.d) < 60 && pied(dessinV(n), `puis ${dit(n)}, ${m10(n.d - (v.fin ?? v.d))}`);
      const autre = !s.velo && !j && V('suMsg').textContent && !/^Sur le parcours$| dans \d+ m$/.test(V('suMsg').textContent) ? pied('', V('suMsg').textContent) : '';
      if (dosAu(j, e)) h = bloc(DEMI, '<b class="tx">Fais demi-tour</b>', `parcours rejoint dans ${m10(Math.max(10, j.e.reste))}`);
      else if (!v) h = bloc(DROIT, `<b>${loinV(E1.reste)}</b>`, "jusqu'à l'arrivée", prep || txtC || autre);
      else if (r > D1 + 15) { k += ' loin'; h = bloc(DROIT, `<b>${loinV(r)}</b>`, v.rejoint ? 'puis tu rejoins le parcours' : `puis ${dit(v)}`, prep || txtC || autre); }
      else { k += ' pres'; const rue = v.rejoint ? 'Tu rejoins le parcours' : j ? `Rejoint dans ${m10(E1.reste)}` : v.rue ? xml(v.rue) : maj(v.sortie ? '' : dit(v)); h = bloc(dessinV(v), v.sortie ? `<b class="so">${rang(v.sortie)} sortie</b><b class="so">${loinV(r)}</b>` : `<b>${loinV(r)}</b>`, rue, suite || txtC || autre); }
    }
    B.hidden = false; k = k.trim(); if (B.className !== k) B.className = k; if (tete.h !== h) { tete.h = h; B.innerHTML = h; } const y = B.offsetHeight + 'px'; if (tete.y !== y) { tete.y = y; document.body.style.setProperty('--tete', y); }
    boutonsRetour(s, e);
  }
  function boutonsRetour(s, e) {
    const x = V('suNon'), non = !!(s.rejoint && !s.velo && !verrou); if (x.hidden === non) x.hidden = !non;
    const rej = !!(e?.hors && !e.flou && !s.rejoint && (s.velo || e.ecart <= 5000)), b = V('suRej'); if (b.hidden === rej) b.hidden = !rej; if (rej) { b.disabled = !!s.cherche; const t = s.cherche ? 'Calcul du retour' : s.parti ? 'Rejoindre le parcours' : 'Me guider vers le départ'; if (b.textContent !== t) b.textContent = t; }
    const va = !!(e?.hors && !e.flou && !s.rejoint && !s.cherche && !s.parti && e.ecart > 1000), A = V('suAuto'); if (A.hidden === va) A.hidden = !va; if (va) { const u = maps(s.p); if (A.href !== u) A.href = u; }
    if (!s.arret) { const t = s.rejoint && s.velo ? 'Annuler' : s.termine ? 'Terminer' : 'Arrêter'; if (V('suStop').textContent !== t) V('suStop').textContent = t; }
  }

  // ---------- Suivi à vélo ----------
  // Information au choix : un appui passe à la suivante. En éco à vélo, elle remplace la distance restante, qui fait partie du tour
  const TOURS = { infoVelo: ['heure', 'moy', 'plus'], infoEco: ['km', 'heure', 'moy'], infoPied: ['duree', 'heure', 'moy'] }, cleI = s => !s.velo ? 'infoPied' : ecoVu() ? 'infoEco' : 'infoVelo', heureA = h => h.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const moyenne = s => { const [a, u] = allureS({ ...s.trace.fait, sport: s.velo ? 'velo' : pied(s.p) }); return [a, u + ' de moyenne']; };
  V('veI').onclick = V('suI').onclick = () => { const s = enSuivi; if (!s) return; const k = cleI(s), l = TOURS[k]; change({ [k]: l[(l.indexOf(E[k]) + 1) % l.length] }); if (s.chiffres) chiffres(s.chiffres); };
  function chiffresV(e) {
    const s = enSuivi, v = s.v == null ? '–' : fr(s.v < .6 ? 0 : s.v * 3.6), d0 = e.hors ? s.d0 ?? e.d : s.d0 ??= e.d || 0, P0 = s.calcul.plus(d0), tps = prevoir(s.p, s.velo), fait = tps.entre(d0, e.d, s.calcul.plus(e.d) - P0) / 60; V('veV').textContent = v; V('veR').textContent = fr(e.reste / 1000, 1);
    // Heure d'arrivée : d'abord d'après les réglages, puis corrigée par le rythme réel, pauses exclues
    const k = e.d - d0 > 2500 && s.roule ? Math.max(.6, Math.min(1.8, s.roule / 3600 / fait)) : 1, h = new Date(Date.now() + (tps.entre(s.calcul.L - Math.max(0, e.reste), s.calcul.L, e.plusReste) + (s.rejoint ? s.rejoint.e.reste : e.hors ? e.ecart * 1.3 : 0) / 1000 * rythme(s.velo).a) * k * 6e4), i = V('veI'); s.chiffres = e;
    const [a, b] = { heure: () => [heureA(h), 'arrivée'], moy: () => moyenne(s), plus: () => [fr(e.plusReste), 'm D+ restants'], km: () => [fr(e.reste / 1000, 1), 'km restants'] }[E[cleI(s)]](); i.firstChild.textContent = a; i.lastChild.textContent = b;
  }
  function recevoirV(s, e, c, t) {
    const p = s.dernier.p, dt = s.tv ? (t - s.tv) / 1000 : 0; let v = c.speed; if (v == null || !isFinite(v) || v < 0) v = s.pv && dt > .4 && dt < 12 ? Parcours.dist(s.pv, p) / dt : null; if (v != null) s.v = s.v == null || dt > 6 ? v : s.v + (Math.min(v, 28) - s.v) * .5; if (dt > 0 && dt < 12 && s.v > 1) s.roule = (s.roule || 0) + dt; s.tv = t; s.pv = p;
    avancerRetour(s, e, c, t); chiffresV(e); guiderV(s, e); tete({ e: s.dernier }); tracerEco();
  }
  // Suit le chemin du retour ; à pied, les nouveaux calculs s'espacent si l'écart est voulu
  function avancerRetour(s, e, c, t) {
    const p = s.dernier.p; if (s.rejoint && !e.flou) {
      if (!e.hors) { finRetour(s); s.dits.delete('hors'); annoncer(s.parti ? 'De retour sur le parcours.' : 'Tu es sur le parcours.', 'ok'); } else { const j = s.rejoint; j.e = j.calcul.avancer({ p, precision: c.accuracy, t, cap: c.heading, vitesse: c.speed }); if (j.e.hors && Date.now() - j.t > (s.velo ? 8000 : Math.min(60000, 8000 * 2 ** (s.essais || 0)))) { s.essais = (s.essais || 0) + 1; finRetour(s); rejoindre(); } }
    }
  }
  function annoncesV(s, e, Vi, dits) {
    const i = Vi.findIndex(v => v.d > e.d - 6), v = Vi[i]; if (!v) return; const [D1, D2] = seuils(s.v || 0), r = v.d - e.d, n = Vi[i + 1], colle = n && n.d - (v.fin ?? v.d) < Math.max(60, (s.v || 0) * 7), q = v.rejoint ? (v.quoi === 'tout droit' ? 'tu rejoins le parcours' : `${v.quoi}, tu rejoins le parcours`) : dit(v), t = angleDe(v), vib = v.quoi === 'demi-tour' ? 'alerte' : t < -8 ? 'gauche' : t > 8 ? 'droite' : 'ok', cinq = Math.max(10, r > 120 ? Math.round(r / 50) * 50 : Math.round(r / 10) * 10);
    if (r <= D2) { if (dits.has('V' + v.d)) return; dits.set('V' + v.d, 1); dits.set('v' + v.d, 1); if (colle) dits.set('v' + n.d, 1); annoncer(`${r < 25 ? 'Maintenant' : `Dans ${cinq} mètres`}, ${q}${colle ? `, puis ${dit(n)}` : ''}.`, vib); }
    else if (r <= D1 && r > D2 * 1.5 && !dits.has('v' + v.d)) { dits.set('v' + v.d, 1); annoncer(`Dans ${cinq} mètres, ${q}${v.rue ? ', ' + v.rue.replace(/^([DN])(\d)/, '$1 $2') : ''}.`); }
  }
  function guiderV(s, e) {
    const t = Date.now(), dire = (cle, texte, vib, repete) => { if (s.dits.has(cle) && !(repete && t - s.dits.get(cle) > repete)) return; s.dits.set(cle, t); annoncer(texte, vib); };
    if (e.flou) { s.flou ||= t; return; } s.flou = 0;
    if (s.rejoint) return annoncesV(s, s.rejoint.e, s.rejoint.virages, s.rejoint.dits);
    if (e.hors) { if (s.parti) { const o = ou(s.dernier); dire('hors', `Tu as quitté le parcours. Il est à ${mots(e.ecart)}${o ? ', ' + o : ''}.`, 'alerte', 90000); } return; }
    if (s.retour) s.retour = ''; if (s.dits.delete('hors')) annoncer('De retour sur le parcours.', 'ok'); if (e.fini) return dire('fini', 'Arrivée. Parcours terminé.', 'fin'); if (e.envers) return dire('envers', 'Tu roules à contresens du parcours.', 'alerte', 60000); s.dits.delete('envers');
    annoncesV(s, e, s.calcul.virages, s.dits);
  }
  // Retour au parcours, au plus court, sur demande ; une fois accepté, recalculé tout seul si on s'en écarte encore
  async function rejoindre() {
    const s = enSuivi, e = s?.dernier; if (!e || s.cherche || s.rejoint) return; s.cherche = true; s.retour = ''; if (s.velo || ecoVu()) tete({ e }); else boutonsRetour(s, e);
    try {
      const r = await calculV('rejoindre', { p: e.p, marche: e.marche, d: s.d || 0, ecart: e.ecart, parti: !!s.parti, pts: ll(s.p), vtt: s.velo === 'vtt', pied: !s.velo }); if (enSuivi !== s) return; s.cherche = false; if (!s.hors) return s.velo || ecoVu() ? tete({ e: s.dernier }) : boutonsRetour(s, s.dernier);
      const calcul = Suivi.creer(r.pts, 0, { velo: !!s.velo, virages: r.virages }); s.rejoint = { ...r, vers: !s.parti, calcul, dits: new Map(), t: Date.now(), e: calcul.avancer({ p: s.dernier.p, precision: 8, t: Date.now(), cap: s.dernier.marche }) }; scene.detour(r.pts); if (!s.velo) {
        // Pas de répétition à chaque nouveau calcul quand on s'éloigne exprès
        const v = r.virages[0], pres = v.d <= 75 && !v.rejoint; if (Date.now() - (s.retDit || 0) > 90000) { s.retDit = Date.now(); if (pres) s.rejoint.dits.set('v0', 1); annoncer(`${r.demi ? 'Fais demi-tour. ' : ''}${s.parti ? 'Retour au parcours' : 'Départ du parcours'} dans ${mots(r.l)}${pres && v.d > 20 ? `, ${v.quoi} dans ${mots(v.d)}` : ''}.`, r.demi ? 'alerte' : 'ok'); } return boutonsRetour(s, s.dernier), ecoVu() && (tete({ e: s.dernier }), tracerEco(true));
      }
      s.rejoint.dits.set('v' + r.virages[0].d, 1); annoncer(`${r.demi ? 'Fais demi-tour. ' : ''}${s.parti ? 'Retour au parcours' : 'Départ du parcours'} dans ${mots(r.l)}.`, r.demi ? 'alerte' : 'ok');
    } catch (x) { if (enSuivi !== s) return; s.cherche = false; s.retour = { reseau: 'Pas de réseau pour calculer le retour', loin: 'Aucune route tout près de toi', trop: s.velo ? 'Trop loin pour un guidage à vélo : 40 km au plus' : 'Trop loin pour un guidage à pied : 5 km au plus' }[x.message] || 'Aucun retour trouvé : suis la direction indiquée'; }
    if (s.velo || ecoVu()) tete({ e: s.dernier }); else boutonsRetour(s, s.dernier); tracerEco(true);
  }
  function finRetour(s) { s.rejoint = null; scene.detour(null); }
  V('suRej').onclick = rejoindre;
  V('suNon').onclick = () => { const s = enSuivi; if (!s?.rejoint) return; finRetour(s); s.dits.set('hors', Date.now()); messageS(`Parcours à ${m10(s.dernier.ecart)}`, 'ko'); if (ecoVu()) tete({ e: s.dernier }); else boutonsRetour(s, s.dernier); tracerEco(true); };
  // Le trajet en voiture ne doit pas entrer dans la trace de la sortie
  V('suAuto').onclick = () => setTimeout(arreter, 300);

  // ---------- Affichage éco : noir, une flèche, une ligne. La carte n'est plus dessinée ----------
  // Écran verrouillé (appli Android) : vue éco par-dessus, sans les boutons du suivi, qu'une poche pourrait toucher
  let verrou = false, carteV = false; const ecoVu = () => verrou ? !carteV : E.eco; // écran verrouillé : éco d'abord, la carte sur demande
  self.__verrou = o => { verrou = !!(o && enSuivi); carteV = false; document.body.classList.toggle('verrou', verrou); if (enSuivi) { if (verrou) demanderArret(false); mettreEco(); } };
  V('suVerrou').onclick = () => natif?.deverrouiller?.();
  // Rues proches, rechargées tous les 350 m ; sans réseau ni secteur gardé, la ligne reste seule
  async function chargerRues(s, p) {
    if (s.ruesLit || (s.rues && Parcours.dist(s.rues.p, p) < 350) || Date.now() < (s.ruesT || 0)) return; s.ruesLit = true;
    try { const r = await calculV('rues', { p, pied: !s.velo }); s.rues = { p, l: r.l.map(([t, g, c]) => [t, g, c.map(q => s.calcul.xy(q))]) }; if (enSuivi === s) tracerEco(true); } catch { s.ruesT = Date.now() + 30000; } s.ruesLit = false;
  }
  function mettreEco() { const s = enSuivi, o = !!(s && ecoVu()), D = V('dessus'); if (s && o !== !!s.enEco) { if (o) s.vueC = D.getAttribute('aria-pressed'); s.enEco = o; D.setAttribute('aria-pressed', o ? !E.eco3d : s.vueC); } document.body.classList.toggle('eco', o); V('ligne').hidden = !o; V('suEco').setAttribute('aria-pressed', o); V('suEco').textContent = o ? 'Carte' : 'Éco'; if (!s) return; scene.dormir(o); if (s.chiffres) chiffres(s.chiffres); if (o || s.velo) s.dernier ? tete({ e: s.dernier }) : tete({ msg: V('suMsg').textContent, c: V('suivi').dataset.e }); else V('vb').hidden = true; tracerEco(true); if (!o && s.dernier) situer(s); if (!o) tracerFait(s, true); }
  V('suEco').onclick = () => { if (verrou) carteV = !carteV; else change({ eco: !E.eco }); mettreEco(); };
  function tracerEco(force) {
    const s = enSuivi, e = s?.dernier; if (!e || !ecoVu() || document.hidden) return; const cv = V('ligne'), C = s.calcul, q = C.xy(e.a || e.p), route = e.hors || e.fini ? e.marche ?? 0 : C.cap(e.d), cap = s.nordE ? 0 : route, av = tracerEco.av; if (!force && av && av.r === !!s.rejoint && Math.hypot(q[0] - av.q[0], q[1] - av.q[1]) < 3 && Math.abs(((cap - av.cap) % 360 + 540) % 360 - 180) < 5) return; tracerEco.av = { q, cap, r: !!s.rejoint };
    $('#nord svg').style.transform = `rotate(${-cap}deg)`; const w = cv.clientWidth, h = cv.clientHeight, x = Math.min(2, devicePixelRatio); if (!w || !h) return; if (cv.width !== Math.round(w * x) || cv.height !== Math.round(h * x)) { cv.width = Math.round(w * x); cv.height = Math.round(h * x); } const g = cv.getContext('2d'); g.setTransform(x, 0, 0, x, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    // Toujours le recul de la carte, même hors du parcours
    const k = scene.echelle?.() || h / (s.velo ? 420 : 260), pente = E.eco3d ? Math.SQRT1_2 : 0, long = h / k * (pente ? 2.2 : 1), pas = Math.max(6, 4 / (tracerEco.k = k)), a = cap * Math.PI / 180, F = h * 1.5;
    // En 3D, caméra penchée de 45° derrière la position ; la 3e valeur est la taille apparente
    const X = p => { const dx = p[0] - q[0], dy = p[1] - q[1], u = (dx * Math.cos(a) - dy * Math.sin(a)) * k, v = (dx * Math.sin(a) + dy * Math.cos(a)) * k, f = pente ? F / Math.max(F * .3, F + v * pente) : 1; return [w / 2 + u * f, h * (s.nordE || e.hors && !s.rejoint ? .52 : .74) - v * f * (pente ? pente : 1), f]; };
    const trait = (l, c, e, tirets) => { g.strokeStyle = c; if (pente && !tirets) { for (let i = 1; i < l.length; i++) { g.lineWidth = e * Math.min(1.6, (l[i][2] + l[i - 1][2]) / 2); g.beginPath(); g.moveTo(l[i - 1][0], l[i - 1][1]); g.lineTo(l[i][0], l[i][1]); g.stroke(); } return; } g.lineWidth = e; g.beginPath(); l.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }, bout = (S, d0, d1) => { const l = []; for (let d = Math.max(0, d0); d <= Math.min(S.L, d1); d += pas) l.push(X(S.point(d))); return l; }; g.lineCap = g.lineJoin = 'round';
    const chev = (l, c) => { let m = 26; g.strokeStyle = c; g.lineWidth = 3.5; for (let i = 1; i < l.length; i++) { m += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (m < 44) continue; m = 0; const f = Math.atan2(l[i][1] - l[i - 1][1], l[i][0] - l[i - 1][0]), P = (r, o) => [l[i][0] + r * Math.cos(f + o), l[i][1] + r * Math.sin(f + o)]; g.beginPath(); g.moveTo(...P(6, 2.2)); g.lineTo(...P(5, 0)); g.lineTo(...P(6, -2.2)); g.stroke(); } };
    // Rues : larges ou étroites, chemins et sentiers en pointillé, toujours plus sombres que le parcours
    if (s.rues) { const R = Math.hypot(w, h) / k * (pente ? 2 : 1); for (const n of [0, 1, 2]) for (const [t, gr, c] of s.rues.l) { if ((t < 2 ? 0 : gr ? 2 : 1) !== n || !c.some((z, i) => { const a = c[i - 1] || z, vx = z[0] - a[0], vy = z[1] - a[1], l = vx * vx + vy * vy, u = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / l)) : 0; return Math.hypot(a[0] + vx * u - q[0], a[1] + vy * u - q[1]) < R; })) continue; g.setLineDash(n ? [] : [3, 8]); trait(c.map(X), n === 2 ? '#6e6e6e' : n ? '#484848' : '#5b4a33', n === 2 ? 11 : n ? 7 : 4, !n); } g.setLineDash([]); }
    const passe = bout(C, e.d - long * .4, e.d), suites = [];
    // Tout ce qui reste du parcours à l'écran : un trait coupé ferait croire qu'il s'arrête
    { let l = null; for (let d = e.d; d <= C.L; d += pas) { const z = X(C.point(d)); if (z[0] > -60 && z[0] < w + 60 && z[1] > -60 && z[1] < h + 60) { if (!l) suites.push(l = []); l.push(z); } else l = null; } }
    // Trace réelle, avec la position du moment
    const vus = z => z[0] > -60 && z[0] < w + 60 && z[1] > -60 && z[1] < h + 60, faits = []; s.trace.vue.forEach((v, i) => { let l = null, av = null; const tout = i === s.trace.vue.length - 1 && s.marche === 'oui' ? [...v, e.p] : v; for (const p of tout) { const z = X(C.xy(p)); if (vus(z)) { if (!l) faits.push(l = av ? [av] : []); l.push(z); } else l = null; av = z; } });
    trait(passe, '#6b6b6b', 9); suites.reverse(); for (const l of suites) trait(l, '#fff', 17); for (const l of suites) chev(l, '#000');
    for (const l of faits) trait(l, '#1fe0cc', 5);
    if (s.rejoint) { const j = s.rejoint, l = []; for (let d = j.e.d; d < j.l; d += pas) l.push(X(C.xy(j.calcul.ll(d)))); l.push(X(C.xy(j.pts[j.pts.length - 1]))); if (l.length > 1) { trait(l, '#39b6ff', 17); chev(l, '#000'); } } else if (e.hors) { g.setLineDash([4, 14]); trait([X(q), X(C.xy(e.pres))], '#ff7a45', 5, true); g.setLineDash([]); }
    const [px, py] = X(q); g.save(); g.translate(px, py); if (pente) g.scale(1, .8); g.rotate(((e.am ?? e.marche ?? route) - cap) * Math.PI / 180); g.beginPath(); g.moveTo(0, -21); g.lineTo(15, 16); g.lineTo(0, 8); g.lineTo(-15, 16); g.closePath(); g.fillStyle = '#ffe500'; g.strokeStyle = '#000'; g.lineWidth = 5; g.stroke(); g.fill(); g.restore();
  }
  addEventListener('resize', () => tracerEco(true));

  // ---------- Notes vocales, rattachées au lieu où l'on appuie ----------
  const MIC = FL('M12 4a2.500 2.500 0 0 1 2.500 2.500V11a2.500 2.500 0 0 1-5 0V6.500A2.500 2.500 0 0 1 12 4zM6.500 11a5.500 5.500 0 0 0 11 0M12 16.500V20'), mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; let mic = null;
  const boutonMic = () => { const b = V('suMic'), o = !!mic?.rec; b.classList.toggle('on', o); b.innerHTML = o ? `<span>${mmss((Date.now() - mic.t) / 1000)}</span>` : MIC; b.ariaLabel = o ? 'Terminer la note vocale' : 'Enregistrer une note vocale ici'; b.setAttribute('aria-pressed', o); };
  async function noteVocale() {
    if (mic) return finirNote(); const s = enSuivi, e = s?.dernier; if (!s) return; if (s.marche === 'attente') return annonce("Démarre d'abord l'enregistrement"); if (!e) return annonce('Attends que le GPS te trouve'); if ((natif && !natif.verrou) || !navigator.mediaDevices || !self.MediaRecorder) return annonce(natif ? "Les notes vocales demandent l'appli Android 1.3" : 'Ce navigateur ne permet pas les notes vocales');
    const lieu = { p: e.p.map(v => +v.toFixed(6)), t: Date.now(), d: Math.round(e.d) }, m = mic = {};
    try { m.flux = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (x) { mic = null; return annonce(x.name === 'NotAllowedError' ? 'Micro refusé : autorise-le dans les réglages' : 'Micro indisponible'); }
    if (enSuivi !== s || document.hidden || m.annule) { m.flux.getTracks().forEach(p => p.stop()); mic = null; return; }
    const r = m.rec = new MediaRecorder(m.flux, { audioBitsPerSecond: 32000 }), l = []; m.t = Date.now(); r.ondataavailable = x => { if (x.data.size) l.push(x.data); };
    m.fin = new Promise(k => { r.onstop = async () => { clearInterval(m.h); m.flux.getTracks().forEach(p => p.stop()); const d = (Date.now() - m.t) / 1000, son = new Blob(l, { type: r.mimeType }); mic = null; boutonMic(); if (d < 1 || !son.size) annonce('Note trop courte, non gardée'); else annonce(await s.trace.note(son, lieu, Math.round(d)) ? 'Note vocale gardée' : "Note non gardée : plus de place sur l'appareil"); k(); }; });
    r.onerror = () => finirNote(); r.start(1000); navigator.vibrate?.(60); m.h = setInterval(() => { boutonMic(); if (Date.now() - m.t > 180000) finirNote(); }, 500); boutonMic();
  }
  const finirNote = () => { const m = mic; if (!m) return Promise.resolve(); if (!m.rec) { m.annule = true; return Promise.resolve(); } if (m.rec.state !== 'inactive') m.rec.stop(); return m.fin; };
  V('suMic').onclick = noteVocale; boutonMic(); document.addEventListener('visibilitychange', () => { if (document.hidden) finirNote(); });
  let lecture = null; const taire = () => { if (lecture) { const { a, b } = lecture; lecture = null; a.onended = a.onerror = a.onpause = null; a.pause(); URL.revokeObjectURL(a.src); b.innerHTML = JOUER; b.classList.remove('on'); V('lecteur').hidden = true; } };
  // Lecteur posé sur la carte ; la durée vient de la note : les fichiers enregistrés par le téléphone ne la contiennent pas
  function peindreL() { if (!lecture) return; const { a, n, tire } = lecture, t = tire ?? Math.min(a.currentTime, n.s); V('leP').innerHTML = a.paused ? JOUER : PAUSE; V('leP').ariaLabel = a.paused ? 'Reprendre' : 'Pause'; V('leT').textContent = `${mmss(t)} / ${mmss(n.s)}`; if (tire == null) V('leB').value = t; V('leB').setAttribute('aria-valuetext', `${mmss(t)} sur ${mmss(n.s)}`); if (!a.paused) requestAnimationFrame(peindreL); }
  async function ecouter(m, n, b) {
    const deja = lecture?.b === b; taire(); if (deja) return; const son = await Cache.lire(`note:${m.id}:${n.n}`); if (!son) return annonce('Note illisible'); taire(); const a = new Audio(URL.createObjectURL(son)); lecture = { a, b, n, tire: null }; b.innerHTML = STOP; b.classList.add('on');
    V('leN').textContent = `Note ${n.n}`; V('leB').max = Math.max(n.s, .1); V('leB').value = 0; V('lecteur').hidden = false; a.onended = taire; a.onplay = a.onpause = peindreL; a.onerror = () => { taire(); annonce('Lecture impossible'); }; peindreL(); a.play().catch(() => {});
  }
  V('leP').onclick = () => { const a = lecture?.a; if (a) a.paused ? a.play().catch(() => {}) : a.pause(); }; V('leX').onclick = taire;
  V('leB').oninput = () => { if (lecture) { lecture.tire = +V('leB').value; peindreL(); } }; V('leB').onchange = () => { if (!lecture) return; const { a, n } = lecture, t = Math.min(+V('leB').value, Math.max(0, n.s - .15)); lecture.tire = null; a.currentTime = t; peindreL(); };
  async function exporterNote(m, n) { const son = await Cache.lire(`note:${m.id}:${n.n}`); if (son) deposer(fichierS(m, /mp4/.test(son.type) ? 'm4a' : 'webm').replace(/\.(\w+)$/, `-note-${n.n}.$1`), new Uint8Array(await son.arrayBuffer()), son.type.split(';')[0]); }

  // ---------- Sorties enregistrées pendant le suivi ----------
  let sorties = [], vueS = null;
  const altitudes = l => Monde.altitudes(l, altitudesIGN), altitudesIGN = async l => { const r = await fetch(`https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${l.map(p => p[0]).join('|')}&lat=${l.map(p => p[1]).join('|')}&resource=ign_rge_alti_wld&zonly=true`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('IGN ' + r.status); return (await r.json()).elevations.map(e => e.z ?? e); };
  const fichierS = (m, ext) => `${m.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'sortie'}-${new Date(m.date - new Date(m.date).getTimezoneOffset() * 6e4).toISOString().slice(0, 16).replace(/[T:]/g, '-')}.${ext}`;
  async function exporterS(m, ext) {
    const l = await Sorties.lire(m), nom = fichierS(m, ext); if (!l.length) return annonce('Trace illisible');
    if (ext === 'gpx' && natif) return natif.gpx(nom, Sorties.gpx(m, l)); const o = ext === 'gpx' ? Sorties.gpx(m, l) : Sorties.fit(m, l);
    deposer(nom, o, ext === 'gpx' ? 'application/gpx+xml' : 'application/octet-stream');
  }
  // iPhone : la feuille de partage (Fichiers, Garmin Connect, Mail). Un téléchargement direct bloquerait l'appli sur un aperçu
  function partager(nom, o, type) { try { const files = [new File([o], nom, { type })]; if (!navigator.canShare?.({ files })) return false; navigator.share({ files }).catch(e => { if (e.name !== 'AbortError') annonce('Partage refusé : appuie encore une fois'); }); return true; } catch { return false; } }
  function deposer(nom, o, type) {
    if (natif) { if (!natif.fichier) return annonce("Ce fichier demande l'appli Android 1.3. Le .gpx marche déjà."); let b = ''; for (let i = 0; i < o.length; i += 32768) b += String.fromCharCode.apply(null, o.subarray(i, i + 32768)); return natif.fichier(nom, btoa(b), type); }
    if (iphone && partager(nom, o, type)) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([o], { type })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  // Page « Mes traces » : une liste, puis une fiche par sortie ; la trace s'affiche sur la carte avec la fiche
  const dureeS = m => { const n = Math.round(m.s / 60); return n < 60 ? n + ' min' : `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')}`; }, quandS = (m, long) => { const d = new Date(m.date); return `${d.toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`.replace(/^./, c => c.toUpperCase()); };
  const auKmh = m => m.sport === 'velo' || m.sport === 'rando', allureS = m => m.km < .1 || !m.s ? ['–', auKmh(m) ? 'km/h' : 'min/km'] : auKmh(m) ? [fr(m.km / m.s * 3600, 1), 'km/h'] : (t => [`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 'min/km'])(Math.round(m.s / m.km));
  const nomS = (sport, t = Date.now()) => { const h = new Date(t).getHours(); return `${{ velo: 'Vélo', course: 'Course', rando: 'Randonnée' }[sport] || 'Trail'} ${h < 5 ? 'de nuit' : h < 12 ? 'du matin' : h < 14 ? 'de midi' : h < 18 ? "de l'après-midi" : 'du soir'}`; };
  const cadreS = l => { const b = [180, 90, -180, -90]; l.forEach(q => { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return b; };
  // Dessin de la trace pour la liste, calculé une fois
  function formeS(l) { if (l.length < 2) return ''; const b = cadreS(l), k = Math.cos(b[1] * Math.PI / 180), w = (b[2] - b[0]) * k, h = b[3] - b[1], e = 40 / (Math.max(w, h) || 1), n = Math.min(60, l.length); return Array.from({ length: n }, (_, i) => l[Math.round(i * (l.length - 1) / (n - 1))]).map(q => `${(24 + ((q[0] - b[0]) * k - w / 2) * e).toFixed(1)},${(24 - (q[1] - b[1] - h / 2) * e).toFixed(1)}`).join(' '); }
  const confirmer = (b, f) => { const h = b.innerHTML; b.onclick = () => { if (b.dataset.s) return f(); b.dataset.s = 1; b.textContent = 'Confirmer'; setTimeout(() => { delete b.dataset.s; b.innerHTML = h; }, 4000); }; };
  const JOUER = FL('M8 5.500v13l10.500-6.500z'), STOP = FL('M7.500 7.500h9v9h-9z'), PAUSE = FL('M9 6v12M15 6v12'), BAS = FL('M12 4v11M7 11l5 5 5-5M5 20h14'), CORB = FL('M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13');
  async function peindreSorties() {
    sorties = (await Sorties.lister()).sort((a, b) => b.date - a.date); const l = sorties.filter(m => m.id !== enSuivi?.trace.id); V('soP').hidden = !l.length; V('soP').lastChild.textContent = `Mes traces (${l.length})`; if (!l.length && surO() === 's') onglet('r');
    for (const m of l) {
      // Premières versions : le nom reprenait la distance du parcours prévu, pas celle courue
      let neuf = false; if (!m.v) { m.v = 2; const x = m.nom.match(/^.*, (\d+,\d) km$/); if (x) { m.prevu = +x[1].replace(',', '.'); m.nom = nomS(m.sport, m.date); } neuf = true; }
      if (!m.fini || m.forme == null) { const t = await Sorties.lire(m); if (!m.fini) Object.assign(m, Sorties.bilan(t)); m.forme = formeS(t); neuf = neuf || m.fini; } if (neuf) Sorties.noter({ ...m });
    }
    V('soResume').textContent = `${l.length} trace${l.length > 1 ? 's' : ''}, ${fr(l.reduce((a, m) => a + m.km, 0), 1)} km, gardée${l.length > 1 ? 's' : ''} sur cet appareil.`;
    let mois = ''; const E2 = []; for (const m of l) {
      const t = new Date(m.date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase()); if (t !== mois) { mois = t; const h = document.createElement('h2'); h.textContent = t; E2.push(h); }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'k so'; b.dataset.id = m.id; b.innerHTML = `<svg class="fo" viewBox="0 0 48 48" aria-hidden="true"><polyline points="${xml(m.forme)}"/></svg><span><strong class="kn">${xml(m.nom)}</strong><small>${quandS(m)}</small><small class="ch">${fr(m.km, 1)} km, ${fr(m.plus)} m D+, ${dureeS(m)}${m.notes?.length ? `, ${m.notes.length} note${m.notes.length > 1 ? 's' : ''}` : ''}</small></span>${FL('M9 5l7 7-7 7')}`; b.onclick = () => ficheS(m); E2.push(b);
    } V('soListe').replaceChildren(...E2); etatSauv();
  }
  function listeS() { cacherS(); V('soFiche').hidden = true; V('soFiche').replaceChildren(); V('soTete').hidden = V('soListe').hidden = V('soSauve').hidden = V('soResume').hidden = false; $('main').scrollTop = 0; }
  async function ficheS(m) {
    const l = await Sorties.lire(m), e = V('soFiche'), [al, un] = allureS(m), alt = l.length > 2 && m.km > .2 && l.every(q => q[2] != null); cacherS();
    let prof = ''; if (alt) { const r = relief({ pts: l }), h = Math.max(60, r.z - r.a), X = d => d / r.L * 360, Y = v => 84 - (v - r.a) / h * 74; prof = `<div class="cadre"><svg class="profil" viewBox="0 0 360 90" role="img" aria-label="Profil, de ${fr(r.a)} à ${fr(r.z)} mètres">${bandes(r, 120, X, Y, 90)}</svg><p class="lu">De ${fr(r.a)} à ${fr(r.z)} m d'altitude</p></div>`; }
    e.innerHTML = `<div class="tete"><button type="button" class="lien rtS">${FL('M15 5l-7 7 7 7')}Mes traces</button></div><div class="dt"><h1 class="long">${xml(m.nom)}</h1><button type="button" class="nm" aria-label="Changer le nom" title="Changer le nom">${FL('M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4')}</button></div><p class="p">${quandS(m, true)}${m.prevu ? `. Parcours prévu : ${fr(m.prevu, 1)} km` : ''}</p>
      <div class="gros"><span><b>${fr(m.km, 1)}</b>km</span><span><b>${fr(m.plus)}</b>m D+</span><span><b>${dureeS(m)}</b>durée</span><span><b>${al}</b>${un}</span></div>${prof}
      ${m.notes?.length ? `<h2>Notes vocales</h2><div class="g">${m.notes.map(n => `<div class="nt" data-n="${n.n}"><button type="button" class="ne" aria-label="Écouter la note ${n.n}">${JOUER}</button><span><strong>Note ${n.n}</strong><small>Au km ${fr(n.d / 1000, 1)}, ${mmss(n.s)}</small></span><button type="button" class="nf" aria-label="Télécharger la note ${n.n}">${BAS}</button><button type="button" class="nx" aria-label="Supprimer la note ${n.n}">${CORB}</button></div>`).join('')}</div>` : ''}
      <h2>Télécharger</h2><div class="duoS"><button type="button" class="ch2 zf">${BAS}<span>.fit<small>Garmin, Strava</small></span></button><button type="button" class="ch2 zg">${BAS}<span>.gpx<small>Toutes les applis</small></span></button></div>
      <button type="button" class="zx">Supprimer cette trace</button>`;
    const q = s => e.querySelector(s); q('.rtS').onclick = listeS; q('.zf').onclick = () => exporterS(m, 'fit'); q('.zg').onclick = () => exporterS(m, 'gpx'); confirmer(q('.zx'), async () => { taire(); listeS(); await Sorties.supprimer(m); peindreSorties(); });
    q('.nm').onclick = () => { const h = q('h1'), D = q('.dt'), i = document.createElement('input'); i.className = 'nomme'; i.maxLength = 60; i.value = m.nom; i.ariaLabel = 'Nom de la trace'; i.enterKeyHint = 'done'; D.classList.add('ecrit'); h.replaceWith(i); i.focus(); let fini = false; const clore = async o => { if (fini) return; fini = true; if (o && i.value.trim()) { m.nom = i.value.trim().replace(/\s+/g, ' '); if (!await Sorties.noter({ ...m })) annonce("Nom non enregistré : plus de place sur l'appareil"); } h.textContent = m.nom; i.replaceWith(h); D.classList.remove('ecrit'); peindreSorties(); }; i.onblur = () => clore(true); i.onkeydown = v => { if (v.key === 'Enter') { v.preventDefault(); i.blur(); } if (v.key === 'Escape') { v.stopPropagation(); clore(false); } }; };
    e.querySelectorAll('.nt').forEach(d => { const n = m.notes.find(x => x.n === +d.dataset.n); d.querySelector('.ne').onclick = () => ecouter(m, n, d.querySelector('.ne')); d.querySelector('.nf').onclick = () => exporterNote(m, n); confirmer(d.querySelector('.nx'), async () => { taire(); await Sorties.oterNote(m, n.n); await peindreSorties(); ficheS(m); }); });
    V('soTete').hidden = V('soListe').hidden = V('soSauve').hidden = V('soResume').hidden = true; e.hidden = false; $('main').scrollTop = 0; if (haut !== 1) poser(1, false); montrerS(m, l);
  }
  // La trace seule sur la carte ; les parcours trouvés reviennent en quittant la page
  async function montrerS(m, l) {
    if (!scene?.etat || l.length < 2) return; const b = cadreS(l), y = Math.max(0, .004 - (b[3] - b[1])) / 2, x = Math.max(0, .006 - (b[2] - b[0])) / 2; vueS = m.id; scene.sortie(true); scene.parcours([]); V('vol').hidden = true; await montrer([b[0] - x, b[1] - y, b[2] + x, b[3] + y], true); if (vueS !== m.id) return;
    scene.detour(l.map(q => q.slice(0, 2))); scene.notes(m.notes || [], n => { const b = V('soFiche').querySelector(`.nt[data-n="${n.n}"] .ne`); if (b) ecouter(m, n, b); });
  }
  const cacherS = () => { taire(); if (!vueS) return; vueS = null; if (!scene) return; scene.sortie(false); scene.detour(null); scene.notes([]); if (res.length) { dessiner(); V('vol').hidden = sel < 0; if (sel < 0) scene.tout(); } };
  V('soP').onclick = () => { finChoix(); if (surO() !== 's') precS = surP() ? 'p' : 'r'; onglet('s'); listeS(); if (haut === 0) poser(1); };
  addEventListener('pagehide', () => enSuivi?.trace.sauver()); document.addEventListener('visibilitychange', () => { if (document.hidden) enSuivi?.trace.sauver(); });

  // ---------- Import d'un GPX ----------
  async function importer(texte, fichier = '') {
    if (enSuivi || ed) return; erreur(''); const x = new DOMParser().parseFromString(texte, 'application/xml'), L = (r, n) => [...r.getElementsByTagNameNS('*', n)], lire = l => l.map(q => { const z = L(q, 'ele')[0]; return [parseFloat(q.getAttribute('lon')), parseFloat(q.getAttribute('lat')), z ? parseFloat(z.textContent) : NaN]; });
    const T = L(x, 'trk').map(k => ({ k, l: lire(L(k, 'trkpt')) })), tr = T.some(t => t.l.length > 1) ? T : L(x, 'rte').map(k => ({ k, l: lire(L(k, 'rtept')) })), m = tr.sort((a, b) => b.l.length - a.l.length)[0]; if (!m || m.l.length < 2) return refusG('vide');
    const nom = (([...m.k.children].find(n => n.localName === 'name') || L(L(x, 'metadata')[0] || m.k, 'name')[0])?.textContent || fichier.replace(/\.gpx$/i, '') || 'GPX importé').trim().replace(/\s+/g, ' ').slice(0, 60), velo = E.sport === 'velo' ? E.velo : null;
    couper(); const moi = ++id; vider(); V('versP').hidden = false; V('titre').textContent = 'Lecture du GPX'; V('resume').textContent = ''; onglet('p'); poser(1, false); attendre(true); $('progress').value = 0; V('etape').textContent = 'Recherche des routes et des virages';
    try {
      const p = await calculV('importer', { brut: m.l, vtt: velo !== 'route' }, v => { if (moi === id) $('progress').value = v * .95; }); if (moi !== id) return; attendre(false);
      const q = ouvrir({ ...p, titre: nom, nom, velo, importe: true, balisage: false, d: { nom, sport: velo ? 'velo' : E.sport, centre: p.pts[0].slice(0, 2), rayon: 0, km: p.km, dplus: [0, 9999], routeMax: 1, exigences: {}, seance: null } }); await basculer(q); redessiner(q); scene?.recadrer();
    } catch (e) { if (moi !== id) return; attendre(false); vider(); onglet('r'); refusG(e.message); }
  }
  const refusG = m => erreur({ vide: 'Ce fichier ne contient pas de tracé GPX lisible.', court: 'Ce tracé est trop court.', long: 'Ce tracé dépasse 400 km.', reseau: "L'import a besoin de réseau pour lire les routes. Réessaie avec une connexion." }[m] || "Ce GPX n'a pas pu être lu.");
  $$('.imp').forEach(b => b.onclick = () => V('fichier').click()); V('fichier').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const d = new Uint8Array(await f.slice(0, 2).arrayBuffer()); if (d[0] === 31 && d[1] === 139) return restaurer(f); if (f.size > 40e6) return refusG('long'); importer(await f.text(), f.name); };
  // ---------- Sauvegarde ----------
  let enSauv = false; const pluriel = (n, x) => `${n} ${x}${n > 1 ? 's' : ''}`, contenu = r => [r.parcours && `${r.parcours} parcours`, r.sorties && pluriel(r.sorties, 'trace'), r.notes && pluriel(r.notes, 'note')].filter(Boolean).join(', ');
  async function etatSauv() {
    const s = await Cache.lire('sauvegarde'), ici = [...mes, ...sorties.filter(m => m.id !== enSuivi?.trace.id).map(m => m.id)], n = ici.filter(i => !s?.ids.includes(i)).length; if (enSauv) return; $$('.sauver').forEach(b => { b.disabled = !ici.length; });
    V('saEtat').textContent = !ici.length ? 'Rien à sauvegarder pour le moment. Tu peux restaurer un ancien fichier.' : !s ? "Tes parcours, traces et notes vocales ne sont que sur cet appareil. Enregistre-les dans un fichier, puis copie-le ailleurs." : `Dernière sauvegarde le ${new Date(s.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}. ${n ? `${n} ajout${n > 1 ? 's' : ''} depuis.` : 'Tout y est.'}`;
  }
  async function sauver() {
    if (enSauv || enSuivi) return; if (natif && !natif.fichier) return annonce("La sauvegarde demande l'appli Android 1.3"); if (!self.CompressionStream) return annonce('Navigateur trop ancien pour la sauvegarde');
    enSauv = true; $$('.sauver').forEach(b => { b.disabled = true; }); V('saEtat').textContent = 'Préparation du fichier…';
    let r = null; try { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16).replace(/[T:]/g, '-'); r = await Sauvegarde.creer(E, (o, k) => deposer(`traces-trail-sauvegarde-${d}${k > 1 ? '-' + k : ''}.gz`, o, 'application/gzip')); await Cache.poser('sauvegarde', { date: Date.now(), ids: r.ids }); }
    catch (e) { console.warn(e); } enSauv = false; annonce(r ? `Sauvegardé : ${contenu(r)}${r.fichiers > 1 ? `, en ${r.fichiers} fichiers` : ''}` : 'Sauvegarde impossible, réessaie'); etatSauv();
  }
  async function restaurer(f) {
    if (enSauv || enSuivi || ed) return; enSauv = true; V('saEtat').textContent = 'Restauration…'; $$('.sauver').forEach(b => { b.disabled = true; }); let r, t;
    try { r = await Sauvegarde.restaurer(f, memeTrace); const s = await Cache.lire('sauvegarde'); await Cache.poser('sauvegarde', { date: Math.max(s?.date || 0, r.date), ids: [...new Set([...(s?.ids || []), ...r.ids])] }); t = contenu(r) ? `Restauré : ${contenu(r)}` : 'Tout était déjà là'; }
    catch (e) { console.warn(e); t = { coupe: 'Fichier incomplet ou abîmé : rien de restauré', autre: "Ce fichier n'est pas une sauvegarde de l'appli", recent: "Sauvegarde plus récente que l'appli : ferme-la puis rouvre-la", place: "Plus de place sur l'appareil : restauration incomplète" }[e.message] || 'Restauration impossible, réessaie'; }
    // Appareil neuf : les réglages du fichier reviennent aussi, au prochain affichage de la page
    if (r?.reglages) { try { localStorage.setItem('trail-reglages', JSON.stringify(r.reglages)); sessionStorage.setItem('trail-dit', t); } catch { /* stockage refusé */ } return location.reload(); }
    enSauv = false; mes = await Cache.lire('mes') || []; boutonMes(); await peindreSorties(); annonce(t); etatSauv();
  }
  $$('.sauver').forEach(b => { b.onclick = sauver; }); if (natif?.journal) { V('arrets').hidden = false; V('arrets').ontoggle = () => { const l = natif.journal().split('\n').filter(Boolean).map(t => { const i = t.indexOf('|'); return [+t.slice(0, i), t.slice(i + 1)]; }).sort((a, b) => b[0] - a[0]).slice(0, 14); V('arretsL').textContent = l.length ? l.map(([h, q]) => `${new Date(h).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} : ${q}`).join('\n') : 'Aucun arrêt noté.'; }; }
  V('saRest').onclick = () => V('fichier').click(); try { const t = sessionStorage.getItem('trail-dit'); if (t) { sessionStorage.removeItem('trail-dit'); annonce(t); } } catch { /* stockage refusé */ }

  // GPX ouvert ou partagé vers l'appli Android
  self.__gpx = () => { const t = natif?.gpxRecu?.(); if (t) importer(t); }; if (natif?.gpxRecu) setTimeout(self.__gpx, 800);

  // « Arrêter » n'arrête rien tout de suite : le suivi continue pendant qu'on choisit entre reprendre et confirmer
  function demanderArret(oui = true) { if (oui && enSuivi?.marche === 'attente') return arreter(); V('suivi').classList.toggle('choix', oui); V('suStop').hidden = oui; V('suFin').hidden = V('suSuite').hidden = !oui; }
  V('suStop').onclick = () => { const s = enSuivi; if (!s?.rejoint || !s.velo) return demanderArret(); finRetour(s); tete({ e: s.dernier }); tracerEco(true); }; V('suSuite').onclick = () => demanderArret(false); V('suFin').onclick = arreter;
  V('suCentre').onclick = () => scene.recadrer();
  // Appli fermée en pleine sortie, sans arrêt confirmé : on propose de reprendre là où on en était
  const meme = x => res.find(r => r.pts === x.p.pts); // même tracé, même sens, même départ
  const reprendre = () => { const x = pause; if (!scene?.etat) erreur("La carte n'est pas encore prête."); else if (x) suivre(meme(x) || ouvrir(x.p), x.d, x.t, x.velo || null, sorties.find(m => m.id === x.trace)); return !!enSuivi; };
  function proposer(x) {
    pause = x; const b = V('reprise'), t = x && `Reprendre le suivi à ${fr(x.d / 1000, 1)} km`; b.hidden = !x; if (x) b.textContent = `${t} sur ${fr(x.p.km, 1)}`; b.onclick = reprendre;
    const vieux = document.querySelector('#detail .rs'), su = document.querySelector('#detail .su'); if (vieux) vieux.replaceWith();
    if (x && su && meme(x)?.n === sel) { const r = document.createElement('button'); r.className = 'go rs'; r.textContent = t; r.onclick = reprendre; su.parentNode.before(r); }
  }
  peindreSorties().then(() => Cache.lire('suivi')).then(x => { if (!x && !enSuivi && natif?.actif?.()) natif.arreter(); /* suivi ouvert mais jamais démarré : rien à reprendre */ if (!x || enSuivi) return; if (x.fin || Date.now() - x.t > 12 * 36e5) return Cache.oublier('suivi'); proposer(x); const go = reprendre;
    // Page rechargée par Android pendant la sortie : le service tourne encore, on reprend sans rien demander
    if (natif?.actif?.()) { const r = setInterval(() => { if (enSuivi || (scene?.etat && go())) clearInterval(r); }, 500); } });
  // Appelé par l'appli Android à chaque position, écran éteint compris ; rend 1 pour prouver que le calcul tourne toujours
  self.__gps = (longitude, latitude, accuracy, timestamp, heading, speed) => { if (enSuivi) recevoir(enSuivi, { coords: { longitude, latitude, accuracy, heading, speed }, timestamp }); return enSuivi ? 1 : 0; };
  self.__suiviRefuse = () => { if (enSuivi) messageS("Android a refusé le suivi : arrête-le, garde l'appli à l'écran et relance-le.", 'ko'); };
  self.__gpsPerdu = () => { if (enSuivi) { messageS('Signal GPS perdu, dernière position affichée.', 'ko'); annoncer('', 'alerte'); } return enSuivi ? 1 : 0; };
  self.__gpsRefus = () => { if (enSuivi) messageS("Position refusée : autorise-la dans les réglages de l'appli.", 'ko'); };
  if (iphone && navigator.standalone) navigator.storage?.persist?.().catch(() => {}); // installée : demande à garder la copie de l'appli et les traces
  navigator.serviceWorker?.register('sw.js').catch(e => console.warn(e));

  // ---------- Historique Statshunters ----------
  let cle = null; try { cle = localStorage.getItem('trail-cle'); } catch { /* stockage refusé */ }
  const etatH = (t, ko) => { V('hEtat').textContent = t; V('hEtat').classList.toggle('ko', !!ko); };
  function peindreH() {
    V('hSans').hidden = !!cle; V('hAvec').hidden = !cle; for (const k of ['traces', 'carres']) V(k).closest('label').hidden = !histo; V('neufs').hidden = !histo;
    scene?.historique(histo, E.traces, E.carres); peindre();
  }
  async function lireH() {
    if (!cle) return peindreH(); const c = cle; etatH('Lecture de ton historique');
    try {
      const h = await Historique.charger(cle); if (c !== cle) return; histo = h;
      const j = Math.floor((Date.now() - h.maj) / 864e5);
      etatH(`${fr(h.n)} sorties, ${fr(h.carres.size)} tuiles. Mis à jour le ${h.maj.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${h.maj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.${j > 2 ? " La mise à jour du soir ne passe plus : regarde l'onglet Actions sur GitHub." : ''}`, j > 2);
    } catch (e) { if (c !== cle) return; histo = null; etatH({ vide: "Clé prête. Aucun historique n'est encore déposé.", cle: "Cette clé n'ouvre pas l'historique déposé.", reseau: 'Historique injoignable : vérifie le réseau.' }[e.message] || 'Historique illisible.', e.message !== 'vide'); }
    peindreH();
  }
  const prendre = t => { cle = t; try { localStorage.setItem('trail-cle', t); } catch { /* stockage refusé */ } lireH(); };
  V('hCreer').onclick = () => { prendre(Historique.creer()); V('hCopier').click(); };
  V('hColler').onclick = () => { V('hSaisie').hidden = false; V('hCle').focus(); };
  V('hOk').onclick = () => { const t = V('hCle').value.trim(); if (!Historique.valide(t)) return etatS('Clé incomplète : elle compte 43 caractères.'); V('hCle').value = ''; etatS(''); V('hSaisie').hidden = true; prendre(t); };
  const etatS = t => { V('hErr').textContent = t; V('hErr').hidden = !t; };
  V('hCopier').onclick = async () => { try { await navigator.clipboard.writeText(cle); V('hCopier').textContent = 'Clé copiée'; } catch { prompt('Copie cette clé :', cle); } setTimeout(() => { V('hCopier').textContent = 'Copier la clé'; }, 2500); };
  V('hRetirer').onclick = () => { if (!confirm("Retirer l'historique de cet appareil ? Garde une copie de la clé si tu veux le remettre.")) return; cle = histo = null; try { localStorage.removeItem('trail-cle'); } catch { /* rien */ } Cache.oublier('historique'); peindreH(); };
  for (const k of ['traces', 'carres']) V(k).onchange = e => { change({ [k]: e.target.checked }); scene?.historique(histo, E.traces, E.carres); };

  // Zones déjà sur l'appareil : relues à l'ouverture du menu, après une recherche, un téléchargement ou un changement de sport
  let attenteS = 0, tourS = 0;
  function stocker() {
    clearTimeout(attenteS); if (E.stock) attenteS = setTimeout(async () => {
      const moi = ++tourS, v = E.sport === 'velo', r = await Hors.stock(!v ? 'pied' : E.velo === 'vtt' ? 'vtt' : 'route').catch(e => (console.warn(e), null)); if (moi !== tourS || !E.stock || !r) return; scene?.stock(r.carte); const s = (n, t) => `${n} ${t}${n > 1 ? 's' : ''}`;
      V('stockL').innerHTML = `<span><i class="sg"></i>Carte gardée, marche sans réseau : ${r.cartes || 'aucune'}${r.partielles ? `, plus ${r.partielles} incomplète${r.partielles > 1 ? 's' : ''} (trait pâle)` : ''}</span><span><i class="sc"></i>Chemins déjà lus ${!v ? 'à pied' : E.velo === 'vtt' ? 'en VTT' : 'en vélo de route'} : ${r.secteurs ? s(r.secteurs, 'secteur') : 'aucun'}</span>`;
    }, 150); else tourS++;
  }
  const montrerStock = () => { V('stockL').hidden = !E.stock; if (!E.stock) { scene?.stock(null); V('stockL').textContent = ''; } stocker(); };
  V('stock').checked = E.stock; V('stock').onchange = e => { change({ stock: e.target.checked }); montrerStock(); }; setTimeout(montrerStock);

  // Outils de la carte
  const menu = o => { V('styles').hidden = !o; V('calques').setAttribute('aria-expanded', o); if (o) { ditIgn(); menuP(false); stocker(); } };
  const menuP = o => { V('menuP').hidden = !o; V('plus').setAttribute('aria-expanded', o); if (o) menu(false); };
  V('plus').onclick = () => menuP(V('menuP').hidden); V('menuP').addEventListener('click', () => menuP(false));
  document.addEventListener('pointerdown', e => { if (!V('menuP').hidden && !e.target.closest('#menuP,#plus')) menuP(false); if (!V('styles').hidden && !e.target.closest('#styles,#calques')) menu(false); }, true); document.addEventListener('keydown', e => { if (e.key === 'Escape' && !V('menuP').hidden) { menuP(false); V('plus').focus(); } });
  V('calques').onclick = () => menu(V('styles').hidden);
  V('transp').addEventListener('input', () => scene?.transparence(E.transp)); scene?.transparence(E.transp);
  $$('#styles button[data-v]').forEach(b => b.onclick = () => { const seul = b.dataset.v === 'officiel' && !cleIGN; if (!seul) menu(false); if (b.dataset.v === E.style) return; change({ style: b.dataset.v }); ditIgn(); scene?.style(fondCarte(), info).catch(() => info('Style indisponible : vérifie le réseau.')); });
  // ---------- Météo : une barre d'heure sous la carte ----------
  let meJeu = 0, meT = null; const jeuM = o => { meJeu = o ? performance.now() : 0; V('mePlay').setAttribute('aria-pressed', !!o); V('mePlay').ariaLabel = o ? 'Mettre en pause' : 'Faire défiler les heures'; if (o) requestAnimationFrame(pasM); };
  // Lieu décrit par le texte et la frise : le départ (parcours ouvert, sinon recherche) ou le centre de la carte
  let lieuM = 'depart', depM = null; const cielDe = i => i.nuages < .1 ? 'ciel dégagé' : i.epais < .2 ? 'nuages minces' : i.epais < .5 ? 'nuages moyens' : i.epais < .75 ? 'nuages épais' : 'nuages très épais', eauDe = i => i.neige >= .05 ? `neige ${fr(i.neige, 1)}\u00a0cm/h` : i.pluie >= .05 ? `pluie ${PALIER(i.pluie)[1]} (${fr(i.pluie, 1)}\u00a0mm/h)` : 'pas de pluie';
  const departM = () => { const p = sel >= 0 && res.find(p => p.n === sel); return p ? { c: p.pts[0].slice(0, 2), nom: `Départ, ${nomDe(p)}`, h: minutes(p) / 60, duree: duree(p) } : { c: E.centre, nom: E.nom }; };
  // Prévision exacte au départ, une petite lecture ; en attendant ou en cas d'échec, l'estimation tirée de la grille de la carte
  function serieM() {
    if (lieuM === 'centre') return { l: scene.meteo.serie() }; const d = departM(), k = [E.modele, ...d.c.map(v => v.toFixed(3)), Math.floor(Date.now() / 36e5)].join();
    if (depM?.k !== k || (depM.rate && Date.now() - depM.rate > 60000)) if (self.Meteo && libreM()) { const moi = depM = { k }; Meteo.point(d.c, E.modele).then(r => { moi.r = r; }, () => { moi.rate = Date.now(); }).finally(() => { if (depM === moi && scene.meteo.on) direM(); }); }
    const r = depM?.k === k && depM.r; if (!r) return { d, l: scene.meteo.serie(d.c), estime: depM?.k === k && !!depM.rate }; const e = Math.round((meT.h0 - r.h0) / 36e5); return { d, l: Array.from({ length: meT.n }, (_, i) => r.serie[Math.max(0, i + e)]).filter(Boolean) };
  }
  const heureM = v => new Date(meT.h0 + v * 36e5), jourM = d => { const j = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return ["Aujourd'hui", 'Demain'][j] || d.toLocaleDateString('fr-FR', { weekday: 'long' }).replace(/^./, c => c.toUpperCase()); };
  // Prochain créneau d'au moins deux heures sans pluie prévue, à partir de l'heure choisie
  function secM(l, v) {
    const sec = i => i < l.length && l[i].pluie < .05, quand = i => { const d = heureM(i), j = jourM(d); return `${j === jourM(heureM(v)) ? '' : j.toLowerCase() + ' '}${d.getHours()}\u00a0h`; }; let i = v; while (i < l.length - 1 && !(sec(i) && sec(i + 1))) i++; if (i >= l.length - 1) return v < l.length - 2 ? 'Pas de créneau sec de 2\u00a0h ensuite' : '';
    let f = i; while (sec(f)) f++; return i > v ? `Sec dès ${quand(i)}` : f < l.length ? `Sec jusqu'à ${quand(f)}` : "Sec jusqu'au bout";
  }
  function direM() {
    if (!meT) return; const v = Math.round(+V('meB').value), d = heureM(v), { l, d: dep, estime } = serieM(), i = l[v]; V('meB').setAttribute('aria-valuetext', V('meH').textContent = `${jourM(d)}, ${d.getHours()} h`); $$('#meL button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === lieuM));
    const b = document.createElement('b'); b.textContent = dep ? dep.nom : 'Au centre de la carte'; if (!dep && !l.length) { V('meF').getContext('2d').clearRect(0, 0, 1e4, 1e4); if (etatM === 'ok') V('meV').textContent = 'Zone pas encore lue : appuie sur Màj pour la charger'; return; } let t = !i ? ' : prévision en cours de lecture' : ` : ${cielDe(i)}, ${eauDe(i)}${i.risque >= 0 ? `, risque ${fr(i.risque * 100)}\u00a0%` : ''}.`;
    if (i && dep) { if (dep.h) { const s = l.slice(v, Math.ceil(v + dep.h)), p = Math.max(...s.map(q => q.pluie)); t += ` Sortie de ${dep.duree.replaceAll(' ', '\u00a0')} : ${s.length < dep.h ? 'dépasse la prévision' : p < .05 ? 'au sec' : `jusqu'à ${fr(p, 1)}\u00a0mm/h`}.`; } const s = secM(l, v); if (s) t += ` ${s}.`; if (estime) t += ' Estimation, lecture au point exact impossible.'; }
    V('meV').replaceChildren(b, t); frise(l, dep?.h);
  }
  const PALIER = p => p < .3 ? ['#73c7f2', 'très faible'] : p < 1 ? ['#2978e0', 'faible'] : p < 4 ? ['#4a35c9', 'modérée'] : ['#d11f73', 'forte'], posF = (v, w) => 17 + v / (meT.n - 1) * (w - 34); // même repère que le rond de la barre
  // Frise : fond gris selon l'épaisseur des nuages, barres de pluie de chaque heure à la suivante, pointillé du risque de pluie, trait à l'heure choisie
  function frise(l, sortie) {
    const f = V('meF'), w = f.clientWidth, h = f.clientHeight; if (!meT || !w) return; const k = devicePixelRatio || 1; f.width = w * k; f.height = h * k; const x = f.getContext('2d'), pas = (w - 34) / (meT.n - 1), v = +V('meB').value, enc = getComputedStyle(document.body).getPropertyValue('--n').trim(); x.scale(k, k);
    x.save(); x.beginPath(); x.roundRect(17 - pas / 2, 0, w - 34 + pas, h, 8); x.clip(); l.forEach((q, i) => { x.fillStyle = E.sombre ? `rgba(190,205,225,${.03 + q.epais ** 2 * .7})` : `rgba(60,76,102,${.03 + q.epais ** 2 * .7})`; const g = Math.round((posF(i, w) - pas / 2) * k) / k; x.fillRect(g, 0, Math.round((posF(i, w) + pas / 2) * k) / k - g, h);
      if (q.pluie >= .05) { const t = Math.min(1, .16 + .84 * Math.sqrt(q.pluie / 8)) * (h - 4); x.fillStyle = q.neige >= .05 ? '#fff' : PALIER(q.pluie)[0]; x.fillRect(posF(i, w) + pas * .08, h - t, pas * .84, t); } });
    // Durée du parcours ouvert, à partir de l'heure choisie
    if (sortie) { const a = posF(v, w), b = Math.min(posF(v + sortie, w), w - 17 + pas / 2), o = E.sombre ? '255,150,90' : '232,67,26'; x.fillStyle = `rgba(${o},.2)`; x.fillRect(a, 0, b - a, h); x.fillStyle = `rgb(${o})`; x.fillRect(a, 0, b - a, 3); x.fillRect(b - 1, 0, 2, h); }
    // Minuit : un trait fin et le jour
    x.font = '600 10px Figtree, sans-serif'; l.forEach((q, i) => { const d = new Date(meT.h0 + i * 36e5); if (!i || d.getHours()) return; x.fillStyle = enc; x.globalAlpha = .45; x.fillRect(posF(i, w), 0, 1, h); x.globalAlpha = 1; if (w - posF(i, w) > 60) x.fillText(d.toLocaleDateString('fr-FR', { weekday: 'long' }), posF(i, w) + 3, 11); });
    const ri = l.some(q => q.risque >= 0); V('meRi').hidden = !ri; V('meRi').lastChild.textContent = scene.meteo.source ? `risque (${scene.meteo.source})` : 'risque'; if (ri) { x.beginPath(); l.forEach((q, i) => { if (q.risque >= 0) x.lineTo(posF(i, w), h - 2 - q.risque * (h - 5)); }); x.strokeStyle = enc; x.lineWidth = 1.6; x.setLineDash([4, 3]); x.stroke(); x.setLineDash([]); }
    x.restore(); x.fillStyle = enc; x.fillRect(posF(v, w) - 1, 0, 2, h);
  }
  // Une heure de prévision passe en une seconde ; à la fin, on repart du début
  function pasM(t) { if (!meJeu || !meT) return; const dt = Math.min(.1, (t - meJeu) / 1000); meJeu = t; meT.x = (meT.x ?? +V('meB').value) + Math.max(0, dt); if (meT.x > meT.n - 1) meT.x = 0; scene.meteo.heure(meT.x); if (Math.round(meT.x) !== +V('meB').value) { V('meB').value = Math.round(meT.x); direM(); } requestAnimationFrame(pasM); }
  const boutonsM = m => $$('#meM button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === m));
  let etatM = ''; // la frise d'une autre zone ne reste jamais sous les yeux
  function etatMeteo(e) {
    if (e.etat === 'maj') { V('meMaj').hidden = !e.utile; return; } V('meMaj').hidden = true; etatM = e.etat;
    if (e.modele && e.modele !== E.modele) { change({ modele: e.modele }); boutonsM(e.modele); }
    if (e.etat === 'panne') { meteo(false); return annonce('La météo a été fermée : ce téléphone ne parvient pas à la dessiner'); }
    if (e.etat === 'charge') { if (e.neuf) V('meH').textContent = 'Météo'; V('meV').textContent = libreM() ? 'Lecture des prévisions' : 'Prévisions lues après le calcul en cours'; return; }
    const ok = e.etat === 'ok'; V('meB').disabled = V('mePlay').disabled = !meT && !ok; if (!ok) { V('meV').textContent = { reseau: 'La météo demande du réseau', patience: e.dans < 4000 ? 'Lecture des prévisions' : `Beaucoup de lectures d'affilée. ${e.voulu ? `La prévision ${e.voulu.toUpperCase()}` : "La météo d'ici"} arrive toute seule dans moins d'une minute`, heure: "Limite de l'heure atteinte chez le service météo gratuit. Réessaie un peu plus tard", jour: 'Limite du jour atteinte chez le service météo gratuit. Elle revient demain' }[e.etat] || 'Prévisions indisponibles pour le moment';
      if (e.hors && lieuM === 'centre') V('meF').getContext('2d').clearRect(0, 0, 1e4, 1e4); return; }

    meT = { n: e.n, h0: e.h0 }; V('meB').max = e.n - 1; V('meB').value = Math.round(e.h); if (!meJeu) scene.meteo.heure(+V('meB').value); direM();
  }
  // La météo attend son tour : ni lecture ni animation pendant une recherche, une modification, un suivi ou l'enregistrement d'une carte
  const libreM = () => V('attente').hidden && !enPlus && !ed && !enSuivi && !encours.size;
  function meteo(o) { if (!scene) return; V('meteoC').checked = o; V('meteo').hidden = V('srcM').hidden = !o; document.body.classList.toggle('meteo', o); lieuM = 'depart'; if (!o) { jeuM(false); meT = null; if (avantR) V('meR').onclick(); } else { etatMeteo({ etat: 'charge', neuf: true }); V('meB').disabled = V('mePlay').disabled = true; } if (o) { boutonsM(E.modele); scene.meteo.modele(E.modele); } scene.meteo.activer(o); if (o && !estGrand()) grand(true); accorder(); }
  $$('#meL button').forEach(b => b.onclick = () => { lieuM = b.dataset.v; $$('#meL button').forEach(q => q.setAttribute('aria-pressed', q === b)); direM(); });
  $$('#meM button').forEach(b => b.onclick = () => { if (b.dataset.v === E.modele) return; change({ modele: b.dataset.v }); boutonsM(E.modele); scene.meteo.modele(E.modele); });
  V('meteoC').onchange = e => { const o = e.target.checked; menu(false); meteo(o); }; V('meX').onclick = () => meteo(false); V('mePlay').onclick = () => jeuM(!meJeu); V('meMaj').onclick = () => scene.meteo.lire();
  // Le doigt sur la frise choisit aussi l'heure
  const surF = e => { if (!meT || (e.type === 'pointermove' && !e.buttons)) return; const r = V('meF').getBoundingClientRect(); V('meB').value = Math.round((e.clientX - r.left - 17) / (r.width - 34) * (meT.n - 1)); V('meB').dispatchEvent(new Event('input')); };
  V('meF').addEventListener('pointerdown', e => { V('meF').setPointerCapture(e.pointerId); surF(e); }); V('meF').addEventListener('pointermove', surF);
  let avantR = null; const region = o => { V('meR').setAttribute('aria-pressed', o); V('meR').textContent = o ? 'Revenir' : 'Région'; V('dessus').setAttribute('aria-pressed', o || scene.carte.getPitch() < 5); };
  V('meR').onclick = () => { if (avantR) { scene.region(avantR); const a = avantR; avantR = null; region(false); V('dessus').setAttribute('aria-pressed', a.pitch < 5); } else { avantR = scene.region(true); region(true); } };
  scene?.carte.on('zoomend', e => { if (avantR && e.originalEvent && scene.carte.getZoom() > 9) { avantR = null; region(false); } });
  V('meB').oninput = () => { jeuM(false); if (meT) meT.x = undefined; scene.meteo.heure(+V('meB').value); direM(); }; scene?.carte.on('moveend', () => { if (scene.meteo.on) direM(); });
  V('sombre').checked = E.sombre; V('sombre').onchange = e => { change({ sombre: e.target.checked }); peindreSombre(); scene?.style(fondCarte(), info).catch(() => {}); }; peindreSombre();
  V('carte').addEventListener('pointerdown', () => menu(false));
  V('nord').onclick = () => { if (enSuivi && ecoVu()) { enSuivi.nordE = !enSuivi.nordE; tracerEco(true); } else scene?.nord(); };
  V('leger').onchange = e => { change({ leger: e.target.checked }); scene?.alleger(E.leger, info); };
  // Premier appui : ma position. Deuxième appui, ou position indisponible : le parcours ou toute la zone
  const recadrerTout = () => { V('dessus').setAttribute('aria-pressed', false); const i = visibles().findIndex(p => p.n === sel); i >= 0 ? scene?.choisir(i) : scene?.tout(); };
  let demandeIci = 0;
  V('recad').onclick = () => {
    if (!scene) return; if (scene.surMoi || !navigator.geolocation) { demandeIci++; return recadrerTout(); }
    const n = ++demandeIci, s0 = sel, encore = () => n === demandeIci && s0 === sel && !enSuivi, texte = 'Recherche de ta position', fin = () => { if (V('etatCarte').textContent === texte) info(''); }; info(texte);
    navigator.geolocation.getCurrentPosition(g => { fin(); if (encore()) scene.ici([g.coords.longitude, g.coords.latitude]); }, e => { fin(); if (!encore()) return; recadrerTout(); info(e.code === 1 ? 'Position non autorisée' : 'Position introuvable'); setTimeout(() => { if (/^Position (non|intr)/.test(V('etatCarte').textContent)) info(''); }, 3500); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 });
  };
  V('dessus').onclick = e => { if (enSuivi && ecoVu()) { change({ eco3d: !E.eco3d }); V('dessus').setAttribute('aria-pressed', !E.eco3d); return tracerEco(true); } const o = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', o); scene?.dessus(o); };
  V('vol').onclick = () => scene?.survoler(o => V('vol').setAttribute('aria-pressed', o));

  peindre(); onglet('r'); vider(); poser(1, false); scene?.style(fondCarte()); scene?.alleger(E.leger); scene?.depart(E.centre); montrer(boite(E.centre, 5000)); peindreIso(); lireH(); relire(); remettreEcran().catch(e => console.warn(e));
  self.__trail = { get etat() { return { scene: scene?.etat, n: res.length }; }, get parcours() { return res; }, get carte() { return scene; }, retour: () => enSuivi?.rejoint?.pts, recul: () => tracerEco.k };
})();
