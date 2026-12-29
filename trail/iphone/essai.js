// Essai iPhone. node essai.js webkit|chromium : le moteur de Safari (ou Chrome déguisé) en taille iPhone. node essai.js simu : Safari dans l'iPhone virtuel, par safaridriver (port 4444)
const http = require('http'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), mode = process.argv[2] || 'webkit', PORT = +process.argv[3] || 8099, SORTIE = process.env.SORTIE || '.';
const T = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const serveur = http.createServer((q, r) => { const u = q.url.split('?')[0].replace(/^\/trail/, ''), f = path.join(R, u === '/' || !u ? 'index.html' : u); if (!f.startsWith(R) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(v ? 'ok ' : 'KO ', n, typeof d === 'string' ? d : JSON.stringify(d)); }, t = ms => new Promise(f => setTimeout(f, ms));
let dite = ''; const attendre = async (js, ex, ms = 90000) => { const d = Date.now(); for (;;) { const v = await js(ex).catch(e => { if (e.message.slice(0, 200) !== dite) console.log('    ', dite = e.message.slice(0, 200)); if (/invalid session/.test(e.message)) throw e; return null; }); if (v) return Date.now() - d; if (Date.now() - d > ms) return 0; await t(500); } };
async function scenario(js, photo, reel) {
  ok('page ouverte', await attendre(js, 'return !!self.__trail', 60000));
  const s = await attendre(js, 'return !!(__trail.etat && __trail.etat.scene)'); ok('carte 3D prête', s, s + ' ms'); await t(4000); await photo('1-accueil');
  ok('conseil d’installation affiché', await js('return !document.querySelector("#iph").hidden'));
  ok('rien ne déborde en largeur', await js('return document.documentElement.scrollWidth <= innerWidth + 1'));
  ok('fonctions du téléphone', true, await js('return { gl2: !!document.createElement("canvas").getContext("webgl2"), voix: !!self.speechSynthesis, note: !!self.MediaRecorder, ecran: !!navigator.wakeLock, partage: !!navigator.canShare, compression: !!self.CompressionStream, hors: "serviceWorker" in navigator }'));
  await js('document.querySelector("#go").click(); return 1'); const n = await attendre(js, 'return document.querySelectorAll("#liste .k").length', 120000); ok('recherche', n, n + ' ms'); await t(2500); await photo('2-liste');
  ok('parcours nommés', await js('return /^\\d{6}-\\d+-\\d+$/.test((document.querySelector("#liste .kn") || {}).textContent || "")'));
  await js('document.querySelector("#liste .k").click(); return 1'); await t(4000); await photo('3-fiche'); ok('fiche', await js('return !!document.querySelector("#detail .gpx")'));
  await js('self.__part = null; try { Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true }); Object.defineProperty(navigator, "share", { configurable: true, value: d => { self.__part = d.files[0].name + " " + d.files[0].size; return Promise.resolve(); } }); } catch (e) { self.__part = "bloqué " + e.message; } document.querySelector("#detail .gpx").click(); return 1'); await t(500); const g = await js('return self.__part'); ok('GPX remis à la feuille de partage', /\.gpx \d{3,}/.test(g || ''), String(g));
  await js('self.__pos = null; navigator.geolocation.watchPosition = f => { self.__pos = f; return 1; }; navigator.geolocation.clearWatch = () => {}; document.querySelector(".su").click(); return 1'); await t(3000); await js('document.querySelector("#suJeu").click(); return 1');
  await js('const P = __trail.parcours[0].pts; let i = 0, h = Date.now(); self.__h = setInterval(() => { const q = P[Math.min(P.length - 1, i++)]; h += 4000; self.__pos({ coords: { longitude: q[0], latitude: q[1], accuracy: 6, speed: 3 }, timestamp: h }); }, 300); return 1'); await t(6000); await photo('4-suivi');
  ok('suivi en marche', await js('return !document.querySelector("#suivi").hidden && /\\d/.test(document.querySelector("#suivi").textContent)')); await js('clearInterval(self.__h); return 1');
  ok('aucune erreur', !(await js('return self.__err || 0')), await js('return self.__quoi || ""'));
}
(async () => {
  await new Promise(f => serveur.listen(PORT, f)); const url = `http://localhost:${PORT}/trail/`;
  if (mode !== 'simu') {
    const pw = require('playwright'), nav = await pw[mode].launch(mode === 'chromium' ? { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {}), x = await nav.newContext({ ...pw.devices['iPhone 14'], serviceWorkers: 'block' }), p = await x.newPage();
    p.on('pageerror', e => console.log('ERREUR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 250)));
    await p.addInitScript(() => { self.addEventListener('error', e => { self.__err = (self.__err || 0) + 1; self.__quoi = e.message; }); self.addEventListener('unhandledrejection', e => { self.__quoi = 'promesse : ' + (e.reason && e.reason.message); }); });
    await p.goto(url); await scenario(c => p.evaluate(c => new Function(c)(), c), n => p.screenshot({ path: path.join(SORTIE, `${mode}-${n}.png`) })); await nav.close();
  } else {
    const w = async (m, u, b) => { const r = await fetch('http://localhost:4444' + u, { method: m, body: b && JSON.stringify(b), headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(240000) }), j = await r.json(); if (j.value && j.value.error) throw new Error(j.value.error + ' ' + j.value.message); return j.value; };
    const s = await w('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone' } } }), S = '/session/' + s.sessionId; console.log('    iPhone virtuel :', s.capabilities['safari:deviceName'], 'iOS', s.capabilities['safari:platformVersion'] || s.capabilities.browserVersion);
    await w('POST', S + '/url', { url }); const js = c => w('POST', S + '/execute/sync', { script: c, args: [] }); await js('self.addEventListener("error", e => { self.__err = (self.__err || 0) + 1; self.__quoi = e.message; }); return 1');
    await scenario(js, async n => { const i = await w('GET', S + '/screenshot').catch(e => console.log('    photo', e.message)); if (i) fs.writeFileSync(path.join(SORTIE, `simu-${n}.png`), Buffer.from(i, 'base64')); }, true); await w('DELETE', S).catch(() => {});
  }
  console.log(ko ? `ÉCHEC ${ko}` : 'TOUT EST BON'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC', e.message.slice(0, 600)); process.exit(1); });
