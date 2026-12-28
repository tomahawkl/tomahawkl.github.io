// Enregistrement de la trace, sans navigateur : node tests/trace.js
globalThis.self = globalThis; const B = new Map(); globalThis.Cache = { exact: async k => B.get(k) ?? null, lire: async k => B.get(k) ?? null, poser: async (k, v) => { B.set(k, structuredClone(v)); return k; }, oublier: async k => { B.delete(k); } }; globalThis.Parcours ||= {}; require('../sorties.js');
const ok = (n, c, x = '') => { console.log(c ? 'ok ' : 'KO ', n, x); if (!c) process.exitCode = 1; }, T = 1.8e12, pas = 3.3 / 111195;
const jouer = async f => { B.clear(); const r = Sorties.enregistreur({ v: 2, nom: 'x', sport: 'trail' }); f((x, y, i) => r.ajouter([x, y], 300, T + i * 1000, 3, 5), r); const m = await r.fermer(); return { m, l: m ? await Sorties.lire(m) : [] }; };
(async () => {
  let x = await jouer(a => { for (let i = 0; i < 600; i++) a(7, 48 + i * pas, i); }); ok('sortie normale', Math.abs(x.m.km - 1.977) < .01 && x.l.length > 590, x.m.km);
  x = await jouer(a => { a(-123.15, 39.23, 0); for (let i = 1; i < 600; i++) a(7, 48 + i * pas, i); }); ok('première position fausse : oubliée, sortie gardée', x.m && Math.abs(x.m.km - 1.967) < .02 && x.l.every(q => q[0] === 7 && !q[5]), JSON.stringify(x.m));
  x = await jouer(a => { for (let i = 0; i < 600; i++) a(i === 300 ? 7.5 : 7, 48 + i * pas, i); }); ok('point isolé faux : ignoré', Math.abs(x.m.km - 1.977) < .01 && x.l.every(q => q[0] === 7 && !q[5]));
  x = await jouer(a => { for (let i = 0; i < 300; i++) a(7, 48 + i * pas, i); for (let i = 300; i < 600; i++) a(7.5, 48 + i * pas, i); }); ok('vrai saut : trace coupée, saut non compté', Math.abs(x.m.km - 1.964) < .02 && x.l.filter(q => q[5]).length === 1, x.m.km);
  x = await jouer((a, r) => { for (let i = 0; i < 300; i++) a(7, 48 + i * pas, i); r.couper(); for (let i = 1200; i < 1500; i++) a(7, 48 + (i - 900) * pas, i); }); ok('pause : ni distance ni temps', Math.abs(x.m.km - 1.973) < .01 && x.m.s < 600 && x.l.filter(q => q[5]).length === 1, `${x.m.km} ${x.m.s}`);
})();
