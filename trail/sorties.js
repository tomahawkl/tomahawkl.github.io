// Sorties enregistrées pendant le suivi : gardées sur l'appareil, par blocs, puis rendues en GPX ou en FIT.
// Point : [lon, lat, altitude ou null, heure en ms, vitesse en m/s ou null, 1 si reprise après un arrêt]
(function (root) {
  const M = 111195, RAD = Math.PI / 180, BLOC = 400, dist = (a, b) => Math.hypot((b[0] - a[0]) * M * Math.cos(a[1] * RAD), (b[1] - a[1]) * M);
  const lister = async () => await root.Cache.lire('sorties') || [];
  let file = Promise.resolve(); const enFile = f => file = file.then(f, f); // écritures l'une après l'autre
  // Liste illisible : on n'écrit rien, sinon les autres sorties seraient effacées
  const liste = () => root.Cache.exact('sorties').then(l => l || []);
  const noter = m => enFile(async () => { let l; try { l = await liste(); } catch { return false; } const i = l.findIndex(x => x.id === m.id); if (i < 0) l.unshift(m); else l[i] = m; return await root.Cache.poser('sorties', l) !== null; });
  async function lire(m) { const r = []; for (let k = 0; k < (m.blocs || 0); k++) r.push(...await root.Cache.lire(`trace:${m.id}:${k}`) || []); return r; }
  const supprimer = m => enFile(async () => { let l; try { l = await liste(); } catch { return; } if (await root.Cache.poser('sorties', l.filter(x => x.id !== m.id)) === null) return; for (let k = 0; k < (m.blocs || 0); k++) await root.Cache.oublier(`trace:${m.id}:${k}`); for (const n of m.notes || []) await root.Cache.oublier(`note:${m.id}:${n.n}`); });
  const oterNote = (m, n) => { m.notes = m.notes.filter(x => x.n !== n); return noter(m).then(() => root.Cache.oublier(`note:${m.id}:${n}`)); };

  // Distance, dénivelé (seuil de 4 m, comme les parcours) et durée hors arrêts du suivi
  function bilan(l) {
    let m = 0, plus = 0, moins = 0, ms = 0, ref = null; l.forEach((q, i) => { const a = l[i - 1]; if (a && !q[5]) { m += dist(a, q); ms += q[3] - a[3]; } if (q[2] != null) { if (ref == null) ref = q[2]; else if (q[2] - ref >= 4) { plus += q[2] - ref; ref = q[2]; } else if (ref - q[2] >= 4) { moins += ref - q[2]; ref = q[2]; } } });
    return { km: m / 1000, plus: Math.round(plus), moins: Math.round(moins), s: Math.round(ms / 1000) };
  }
  // Altitude inconnue hors du parcours : interpolée entre les points connus
  function combler(l) {
    const r = l.map(q => [...q]), I = r.map((q, i) => q[2] == null ? -1 : i).filter(i => i >= 0); if (!I.length || I.length === r.length) return r;
    let j = 0; r.forEach((q, i) => { if (q[2] != null) return; while (j < I.length && I[j] < i) j++; const a = r[I[j - 1]], b = r[I[j]]; q[2] = !a ? b[2] : !b ? a[2] : a[2] + (b[2] - a[2]) * (q[3] - a[3]) / ((b[3] - a[3]) || 1); }); return r;
  }
  function enregistreur(meta, suite) {
    const m = suite ? { ...suite } : { id: 's' + Date.now(), date: Date.now(), blocs: 0, ...meta }; let bloc = [], k = m.blocs, d = null, saut = !!suite, ecrit = 0, sale = false, coupe = false, loin = null; const fait = { km: 0, s: 0 }, compter = (e, dt) => { fait.km += e / 1000; if (e / dt > .5) fait.s += dt; }; // moyenne en mouvement, pauses exclues
    // Tracé à dessiner pendant la sortie : une ligne par reprise, un point tous les 6 m au plus
    const vue = [], montrer = (q, l = vue) => { const s = l[l.length - 1]; if (!s || q[5]) l.push([[q[0], q[1]]]); else if (dist(s[s.length - 1], q) > 6) s.push([q[0], q[1]]); };
    if (suite) lire(m).then(l => { const v = []; l.forEach(q => montrer(q, v)); vue.unshift(...v); });
    if (suite) lire(m).then(l => l.forEach((q, i) => { const a = l[i - 1]; if (a && !q[5] && q[3] > a[3]) compter(dist(a, q), (q[3] - a[3]) / 1000); }));
    const sauver = async () => { if (!sale) return true; sale = false; ecrit = Date.now(); m.blocs = Math.max(m.blocs, k + 1); const copie = bloc.slice(), n = k; if (bloc.length >= BLOC) { k++; bloc = []; } const ok = await enFile(async () => await root.Cache.poser(`trace:${m.id}:${n}`, copie) !== null); return await noter({ ...m }) && ok; };
    return {
      get id() { return m.id; }, sauver, fait, vue,
      // Premier appui sur lecture : l'heure de départ. Pause : le tracé et le temps reprennent au point suivant, sans compter l'arrêt
      demarrer() { if (!suite && !m.blocs && !d) m.date = Date.now(); }, couper() { saut = coupe = true; return sauver(); },
      // Note vocale : le son à part, son lieu et son heure avec la sortie
      async note(son, lieu, s) { const l = m.notes ||= [], n = l.reduce((a, x) => Math.max(a, x.n), 0) + 1; if (await root.Cache.poser(`note:${m.id}:${n}`, son) === null) return false; l.push({ n, ...lieu, s }); return noter({ ...m, notes: [...l] }); },
      ajouter([lon, lat], z, t, v, precision) {
        if (precision > 50 || (d && t <= d[3])) return; const e = d && !saut ? dist(d, [lon, lat]) : 99, dt = d ? (t - d[3]) / 1000 : 0; if (d && !saut && e / dt > 40) {
          // Saut impossible : point isolé, on l'ignore. Trois points de suite qui s'accordent entre eux : c'est le précédent qui était faux (vieille position du téléphone au départ)
          loin = loin && t > loin.t && dist(loin.p, [lon, lat]) / ((t - loin.t) / 1000) <= 40 ? { p: [lon, lat], t, n: loin.n + 1 } : { p: [lon, lat], t, n: 1 }; if (loin.n < 3) return;
          if (!suite && !k && bloc.length < 3) { bloc = []; d = null; vue.length = 0; fait.km = fait.s = 0; } else saut = coupe = true; loin = null; return this.ajouter([lon, lat], z, t, v, precision);
        } loin = null;
        // À l'arrêt, on garde l'heure mais pas les tremblements du GPS
        if (e < 3 && dt < 10) return; const q = [...(e < 3 ? [d[0], d[1]] : [+lon.toFixed(7), +lat.toFixed(7)]), z == null ? null : +z.toFixed(1), t, v == null ? null : +v.toFixed(2)]; if (d && !saut) compter(e < 3 ? 0 : e, dt); if (saut && (d ? coupe : suite)) q[5] = 1; saut = coupe = false; d = q; bloc.push(q); montrer(q); sale = true;
        if (Date.now() - ecrit > 20000 || bloc.length >= BLOC) sauver();
      },
      // Rend la sortie terminée, ou null si elle est trop courte pour être gardée
      async fermer(altitudes) {
        const ok = await sauver(); await file; if (!m.blocs && !m.notes?.length) return null; let l = await lire(m); if (!m.notes?.length && (l.length < 5 || bilan(l).km < .05)) { await supprimer(m); return null; }
        const I = []; let av = null; l.forEach((q, i) => { if (q[2] != null) return; if (!av || i === l.length - 1 || dist(av, q) > 60) { I.push(i); av = q; } });
        if (I.length && altitudes) try { const z = []; for (let i = 0; i < I.length; i += 100) z.push(...await altitudes(I.slice(i, i + 100).map(i => l[i]))); I.forEach((i, j) => { if (z[j] > -100) l[i][2] = +z[j].toFixed(1); }); } catch { /* sans réseau : interpolation */ }
        l = combler(l); for (let i = 0; i * BLOC < l.length; i++) await root.Cache.poser(`trace:${m.id}:${i}`, l.slice(i * BLOC, (i + 1) * BLOC)); for (let i = Math.ceil(l.length / BLOC); i < m.blocs; i++) await root.Cache.oublier(`trace:${m.id}:${i}`); m.blocs = Math.ceil(l.length / BLOC);
        Object.assign(m, bilan(l), { fini: true }); return await noter({ ...m }) && ok ? m : false;
      },
    };
  }

  const xml = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
  function gpx(m, l) {
    const seg = []; combler(l).forEach((q, i) => { if (!i || q[5]) seg.push([]); seg[seg.length - 1].push(`<trkpt lat="${q[1]}" lon="${q[0]}">${q[2] == null ? '' : `<ele>${q[2].toFixed(1)}</ele>`}<time>${new Date(q[3]).toISOString()}</time></trkpt>`); });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Traces trail" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${xml(m.nom)}</name><time>${new Date(l[0][3]).toISOString()}</time></metadata>\n${(m.notes || []).map(n => `<wpt lat="${n.p[1]}" lon="${n.p[0]}"><time>${new Date(n.t).toISOString()}</time><name>Note vocale ${n.n}</name></wpt>\n`).join('')}<trk><name>${xml(m.nom)}</name><type>${{ velo: 'cycling', rando: 'hiking' }[m.sport] || 'running'}</type>${seg.map(s => `<trkseg>\n${s.join('\n')}\n</trkseg>`).join('')}</trk>\n</gpx>\n`;
  }

  // Fichier d'activité FIT (Garmin). Types : 0 enum, 0x84 uint16, 0x85 sint32, 0x86 uint32, 0x8c uint32z
  const TAILLE = { 0: 1, 0x84: 2, 0x85: 4, 0x86: 4, 0x8c: 4 }, VIDE = { 0: 0xff, 0x84: 0xffff, 0x85: 0x7fffffff, 0x86: 0xffffffff, 0x8c: 0 };
  function crc(o) { const T = [0, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400]; let c = 0; for (const b of o) { let t = T[c & 15]; c = (c >> 4) & 0xfff; c = c ^ t ^ T[b & 15]; t = T[c & 15]; c = (c >> 4) & 0xfff; c = c ^ t ^ T[(b >> 4) & 15]; } return c; }
  function fit(m, brut) {
    const l = combler(brut), o = [], mot = (v, n) => { v = Math.round(v); for (let i = 0; i < n; i++) o.push(Math.floor(v / 2 ** (8 * i)) & 255); }, defs = {};
    // champs : [numéro, type, valeur]
    const ecrire = (loc, global, champs) => { const cle = global + ':' + champs.map(c => c[0]); if (defs[loc] !== cle) { defs[loc] = cle; o.push(0x40 | loc, 0, 0); mot(global, 2); o.push(champs.length); champs.forEach(([n, t]) => o.push(n, TAILLE[t], t)); } o.push(loc); champs.forEach(([, t, v]) => mot(v == null || !isFinite(v) ? VIDE[t] : v < 0 ? v + 2 ** 32 : v, TAILLE[t])); };
    const T = ms => Math.floor(ms / 1000) - 631065600, demi = d => Math.round(d * 2 ** 31 / 180), a = l[0], z = l[l.length - 1], b = bilan(l), [sp, ss] = m.sport === 'velo' ? [2, m.vtt ? 8 : 7] : m.sport === 'rando' ? [17, 0] : [1, m.sport === 'trail' ? 3 : 2], total = (z[3] - a[3]) / 1000;
    ecrire(0, 0, [[0, 0, 4], [1, 0x84, 255], [2, 0x84, 0], [3, 0x8c, T(a[3])], [4, 0x86, T(a[3])]]);
    const minuteur = (t, o) => ecrire(1, 21, [[253, 0x86, T(t)], [0, 0, 0], [1, 0, o ? 0 : 4]]); minuteur(a[3], true); let d = 0;
    l.forEach((q, i) => { const p = l[i - 1]; let v = q[4]; if (p) { if (q[5]) { minuteur(p[3], false); minuteur(q[3], true); } else { const e = dist(p, q); d += e; v ??= e / ((q[3] - p[3]) / 1000 || 1); } } ecrire(2, 20, [[253, 0x86, T(q[3])], [0, 0x85, demi(q[1])], [1, 0x85, demi(q[0])], [2, 0x84, q[2] == null ? null : (q[2] + 500) * 5], [5, 0x86, d * 100], [6, 0x84, v == null ? null : Math.min(65, v) * 1000]]); });
    minuteur(z[3], false); const lieu = [[3, 0x85, demi(a[1])], [4, 0x85, demi(a[0])]];
    ecrire(3, 19, [[253, 0x86, T(z[3])], [254, 0x84, 0], [0, 0, 9], [1, 0, 1], [2, 0x86, T(a[3])], ...lieu, [7, 0x86, total * 1000], [8, 0x86, b.s * 1000], [9, 0x86, d * 100], [21, 0x84, b.plus], [22, 0x84, b.moins], [25, 0, sp]]);
    ecrire(4, 18, [[253, 0x86, T(z[3])], [254, 0x84, 0], [0, 0, 8], [1, 0, 1], [2, 0x86, T(a[3])], ...lieu, [5, 0, sp], [6, 0, ss], [7, 0x86, total * 1000], [8, 0x86, b.s * 1000], [9, 0x86, d * 100], [14, 0x84, b.s ? d / b.s * 1000 : null], [22, 0x84, b.plus], [23, 0x84, b.moins], [25, 0x84, 0], [26, 0x84, 1], [28, 0, 0]]);
    ecrire(5, 34, [[253, 0x86, T(z[3])], [0, 0x86, b.s * 1000], [1, 0x84, 1], [2, 0, 0], [3, 0, 26], [4, 0, 1], [5, 0x86, T(z[3]) - new Date(z[3]).getTimezoneOffset() * 60]]);
    const c = o.splice(0), f = [14, 0x20]; const e16 = (t, v) => t.push(v & 255, v >> 8 & 255); e16(f, 2132); for (let i = 0; i < 4; i++) f.push(c.length >> (8 * i) & 255); f.push(46, 70, 73, 84); e16(f, crc(f)); const r = new Uint8Array(f.length + c.length + 2); r.set(f); r.set(c, f.length); const x = crc(r.subarray(0, r.length - 2)); r[r.length - 2] = x & 255; r[r.length - 1] = x >> 8; return r;
  }
  root.Sorties = { oterNote, lister, lire, supprimer, noter, enregistreur, bilan, gpx, fit };
})(typeof self !== 'undefined' ? self : globalThis);
