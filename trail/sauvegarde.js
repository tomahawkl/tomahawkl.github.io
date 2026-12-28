// Sauvegarde complète : un fichier compressé, une ligne JSON par élément, avec un décompte final pour repérer un fichier coupé.
// Restaurer ajoute ce qui manque et n'efface jamais rien. Au-delà de PART, plusieurs fichiers, chacun restaurable seul.
(function (root) {
  const APP = 'traces-trail', PART = 40e6, BLOC = 400;
  const en64 = async b => { const o = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode.apply(null, o.subarray(i, i + 32768)); return btoa(s); };
  const de64 = (t, type) => { const s = atob(t), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return new Blob([o], { type }); };
  const presser = lignes => new Response(new Blob(lignes).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(b => new Uint8Array(b));

  // Appelle ecrire(octets, rang) pour chaque fichier ; rend le bilan
  async function creer(reglages, ecrire, part = PART) {
    const bilan = { parcours: 0, sorties: 0, notes: 0, fichiers: 0, ids: [] }; let l = [], n = 0, taille = 0;
    const ouvrir = () => { l = []; n = taille = 0; ajouter({ t: 'debut', app: APP, v: 1, date: Date.now() }); ajouter({ t: 'reglages', v: reglages }); };
    const ajouter = o => { const s = JSON.stringify(o) + '\n'; l.push(s); n++; taille += s.length; };
    const clore = async () => { ajouter({ t: 'fin', n: n + 1 }); const o = await presser(l); await ecrire(o, ++bilan.fichiers); ouvrir(); };
    ouvrir();
    for (const id of await root.Cache.exact('mes') || []) { const p = await root.Cache.exact('mes:' + id); if (!p) continue; ajouter({ t: 'parcours', id, p }); bilan.parcours++; bilan.ids.push(id); if (taille > part) await clore(); }
    for (const m of await root.Cache.exact('sorties') || []) {
      const l = []; for (let k = 0; k < (m.blocs || 0); k++) l.push(...await root.Cache.exact(`trace:${m.id}:${k}`) || []); const notes = [];
      for (const x of m.notes || []) { const b = await root.Cache.exact(`note:${m.id}:${x.n}`); if (b) notes.push({ n: x.n, type: b.type, son: await en64(b) }); }
      ajouter({ t: 'sortie', m, l, notes }); bilan.sorties++; bilan.notes += notes.length; bilan.ids.push(m.id); if (taille > part) await clore();
    }
    if (n > 2 || !bilan.fichiers) await clore(); return bilan;
  }

  // Un fichier restauré peut venir d'ailleurs : aucun texte ne doit pouvoir devenir du code dans la page, et les tracés doivent être des nombres
  // Les noms gardent leur écriture exacte : ils sont toujours protégés à l'affichage
  const net = v => typeof v === 'string' ? v.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”') : Array.isArray(v) ? v.map(net) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [net(k), (k === 'nom' || k === 'titre') && typeof x === 'string' ? x : net(x)])) : v;
  const points = l => { if (!Array.isArray(l) || !l.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) throw 0; }, id = v => { if (typeof v !== 'string' || !/^[\w.-]{1,60}$/.test(v)) throw 0; };
  function sain(x) {
    if (x.t === 'sortie') { points(x.l); const son = x.notes || [], o = net({ ...x, notes: [] }); id(o.m.id); if (typeof o.m.nom !== 'string') throw 0; for (const k of ['km', 'plus', 's', 'date']) if (o.m[k] != null && !Number.isFinite(o.m[k])) throw 0; o.notes = son.map(n => { if (!Number.isFinite(n.n) || !/^(audio\/[\w.+;=, -]*)?$/.test(n.type ?? '')) throw 0; return { n: n.n, type: n.type, son: String(n.son) }; }); return o; }
    const o = net(x); if (x.t === 'parcours') { id(o.id); points(o.p.pts); for (const k of ['km', 'plus', 'route']) if (o.p[k] != null && !Number.isFinite(o.p[k])) throw 0; if (o.p.couleur && !/^#[0-9a-f]{3,8}$/i.test(o.p.couleur)) delete o.p.couleur; } return o;
  }
  // Tout est lu et vérifié avant la première écriture
  async function lire(f) {
    let t; try { t = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text(); } catch { throw new Error('coupe'); }
    let l; try { l = t.trimEnd().split('\n').map(x => JSON.parse(x)); } catch { throw new Error(t.startsWith('{"t":"debut","app":"' + APP) ? 'coupe' : 'autre'); }
    if (l[0]?.app !== APP) throw new Error('autre'); if (l[0].v > 1) throw new Error('recent'); const fin = l[l.length - 1]; if (fin.t !== 'fin' || fin.n !== l.length) throw new Error('coupe');
    try { return l.map((x, i) => i && i < l.length - 1 ? sain(x) : x); } catch { throw new Error('autre'); }
  }
  async function restaurer(f, meme) {
    const l = await lire(f), C = root.Cache, mes = await C.exact('mes') || [], sorties = await C.exact('sorties') || [], vide = !mes.length && !sorties.length, r = { parcours: 0, sorties: 0, notes: 0, deja: 0, date: l[0].date, ids: [], reglages: vide ? l.find(x => x.t === 'reglages')?.v : null };
    const poser = async (cle, v) => { if (await C.poser(cle, v) === null) throw new Error('place'); }, la = []; for (const id of mes) { const p = await C.lire('mes:' + id); if (p) la.push(p); }
    for (const x of l) if (x.t === 'parcours') {
      r.ids.push(x.id); if (mes.includes(x.id) || la.some(p => meme(p.pts, x.p.pts))) { r.deja++; continue; }
      await poser('mes:' + x.id, x.p); mes.push(x.id); mes.sort((a, b) => b.slice(1) - a.slice(1)); await poser('mes', mes); la.push(x.p); r.parcours++;
    } else if (x.t === 'sortie') {
      const m = { ...x.m }; r.ids.push(m.id); if (sorties.some(s => s.id === m.id)) { r.deja++; continue; }
      m.blocs = Math.ceil(x.l.length / BLOC); m.notes = (m.notes || []).filter(n => x.notes.some(y => y.n === n.n)); for (let k = 0; k < m.blocs; k++) await poser(`trace:${m.id}:${k}`, x.l.slice(k * BLOC, (k + 1) * BLOC));
      for (const n of x.notes) { await poser(`note:${m.id}:${n.n}`, de64(n.son, n.type)); r.notes++; } if (!await root.Sorties.noter(m)) throw new Error('place'); r.sorties++;
    }
    return r;
  }
  root.Sauvegarde = { creer, restaurer };
})(self);
