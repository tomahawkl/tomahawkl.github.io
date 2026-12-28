// Lit un lien de partage Statshunters et écrit l'historique chiffré : 12 octets de vecteur, puis AES-GCM(gzip(JSON)).
// Ne jamais afficher le lien, la clé ni une donnée : les journaux sont publics.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { webcrypto as W } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import '../trail/pentes.js';

const BASE = process.env.STATSHUNTERS_BASE || 'https://www.statshunters.com', PAUSE = process.env.STATSHUNTERS_BASE ? 0 : 1000;
const fin = m => { console.error(m); process.exit(1); };
const code = (process.env.STATSHUNTERS_LIEN || '').trim().match(/share\/([\w-]+)/)?.[1];
if (!code) fin('Secret STATSHUNTERS_LIEN absent ou incomplet : il faut le lien de partage entier.');
const cle = Buffer.from((process.env.HISTORIQUE_CLE || '').trim(), 'base64url');
if (cle.length !== 32) fin("Secret HISTORIQUE_CLE absent ou incomplet : recopie la clé créée dans l'appli.");

const attendre = ms => new Promise(r => setTimeout(r, ms));
async function page(chemin, n) {
  for (let essai = 0; ; essai++) {
    let statut = 0;
    try {
      const r = await fetch(`${BASE}/share/${code}/api/${chemin}?page=${n}`, { headers: { accept: 'application/json', 'user-agent': 'historique-trail/1' }, signal: AbortSignal.timeout(60000) });
      statut = r.status;
      if (r.ok) return await r.json();
    } catch { /* réseau : nouvel essai */ }
    if (statut >= 400 && statut < 500 && statut !== 429) fin(`Statshunters refuse la lecture (${statut}) : lien révoqué, expiré ou incomplet.`);
    if (essai > 2) fin(`Statshunters ne répond pas (${statut || 'réseau'}).`);
    await attendre(PAUSE * 15 * (essai + 1));
  }
}
async function tout(chemin) {
  const l = [];
  for (let n = 1; n < 500; n++) {
    const d = await page(chemin, n);
    if (!Array.isArray(d?.activities)) fin('Réponse Statshunters de forme inconnue.');
    l.push(...d.activities);
    if (!d.activities.length || !(d.activities.length >= d.meta?.limit)) return l;
    await attendre(PAUSE);
  }
  fin('Trop de pages.');
}
const sorties = await tout('activities');
if (!sorties.length) fin('Aucune sortie dans ce partage : historique précédent conservé.');
const traces = new Map(sorties.filter(s => s.data).map(s => [String(s.id), s.data]));
for (const s of await tout('activities/lines')) if (s.data) traces.set(String(s.id), s.data);
const carres = new Set();
for (const s of sorties) for (const t of s.tiles || []) carres.add(t.x + ',' + t.y);
if (!traces.size) fin('Aucune trace dans ce partage : coche « Heatmap » en créant le lien.');
// Pour estimer les temps : activité, km, D+, secondes et mois, rien d'autre. La forme exacte de la réponse n'est pas documentée : plusieurs noms acceptés.
const lu = (s, ...noms) => { for (const n of noms) { const v = s[n]; if (typeof v === 'number' && isFinite(v)) return v; if (typeof v === 'string' && v.trim()) { const q = v.trim().split(':').map(Number); if (q.every(isFinite)) return q.reduce((a, b) => a * 60 + b, 0); } } return null; };
const bruts = sorties.map(s => [String(s.sport_type || s.type || s.activity_type || ''), lu(s, 'distance'), lu(s, 'total_elevation_gain', 'elevation_gain', 'total_elevation', 'elevation', 'elev_gain'), lu(s, 'moving_time', 'movingTime', 'moving', 'elapsed_time', 'duration', 'time'), String(s.start_date_local || s.date || s.start_date || '').slice(0, 7), String(s.id)]);
const efforts = bruts.filter(e => e[0] && e[1] > 0 && e[2] != null && e[3] > 0), dist = efforts.map(e => e[1]).sort((a, b) => a - b), enKm = dist[dist.length >> 1] < 500;
for (const e of efforts) { e[1] = +(enKm ? e[1] : e[1] / 1000).toFixed(2); e[2] = Math.round(e[2]); e[3] = Math.round(e[3]); if (!/^\d{4}-\d{2}$/.test(e[4])) e[4] = ''; }
// Kilomètres par tranche de pente de chaque sortie : tracé croisé avec le relief public (tuiles « terrarium », 25 m environ). Un échec n'empêche pas la suite.
const RELIEF = process.env.RELIEF_BASE || 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium', Z = 12, NT = 2 ** Z * 256;
function pixels(b) {
  let i = 8, l = 0, h = 0, n = 3; const z = []; while (i < b.length) { const t = b.readUInt32BE(i), k = b.toString('latin1', i + 4, i + 8), d = b.subarray(i + 8, i + 8 + t); if (k === 'IHDR') { l = d.readUInt32BE(0); h = d.readUInt32BE(4); n = { 2: 3, 6: 4 }[d[9]]; if (d[8] !== 8 || !n || d[12] || l !== 256 || h !== 256) throw 0; } else if (k === 'IDAT') z.push(d); i += t + 12; }
  const s = inflateSync(Buffer.concat(z)), p = l * n, o = new Uint8Array(p * h), a = new Float32Array(l * h);
  for (let y = 0; y < h; y++) { const f = s[y * (p + 1)]; for (let x = 0; x < p; x++) { const g = x >= n ? o[y * p + x - n] : 0, u = y ? o[(y - 1) * p + x] : 0, c = x >= n && y ? o[(y - 1) * p + x - n] : 0, q = g + u - c, A = Math.abs(q - g), B = Math.abs(q - u), C = Math.abs(q - c); o[y * p + x] = s[y * (p + 1) + 1 + x] + [0, g, u, (g + u) >> 1, A <= B && A <= C ? g : B <= C ? u : c][f]; } }
  for (let k = 0; k < l * h; k++) a[k] = o[k * n] * 256 + o[k * n + 1] + o[k * n + 2] / 256 - 32768; return a;
}
const deplier = s => { const r = []; let i = 0, a = 0, o = 0; const lire = () => { let v = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << d; d += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < s.length) { a += lire(); o += lire(); r.push([o / 1e5, a / 1e5]); } return r; };
let croises = 0;
try {
  const px = p => { const f = p[1] * Math.PI / 180; return [(p[0] + 180) / 360 * NT, (1 - Math.log(Math.tan(f) + 1 / Math.cos(f)) / Math.PI) / 2 * NT]; }, tuile = (x, y) => (x >> 8) + '/' + (y >> 8), T = new Map(), l = [], fini = Date.now() + (process.env.RELIEF_BASE ? 2e4 : 36e4);
  for (const e of [...efforts].sort((a, b) => a[4] < b[4] ? 1 : -1).slice(0, 1000)) { const t = traces.get(e[5]); if (!t || e[1] < 3) continue; const p = deplier(t); if (p.length < 20) continue; const d = Pentes.long(p); if (Math.abs(d[d.length - 1] / 1000 / e[1] - 1) > .15) continue; const q = p.map(px); for (let i = 1; i < q.length; i++) for (let u = 0; u <= 1; u += .25) for (const m of [-1, 1]) for (const n of [-1, 1]) T.set(tuile(q[i - 1][0] + (q[i][0] - q[i - 1][0]) * u + m, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * u + n), null); l.push({ e, d, q }); }
  const file = [...T.keys()].slice(0, 2500); await Promise.all(Array.from({ length: 8 }, async () => { for (let k; (k = file.shift()) && Date.now() < fini;) try { const r = await fetch(`${RELIEF}/${Z}/${k}.png`, { headers: { 'user-agent': 'historique-trail/1' }, signal: AbortSignal.timeout(20000) }); if (r.ok) T.set(k, pixels(Buffer.from(await r.arrayBuffer()))); } catch { /* tuile absente : ses sorties sont ignorées */ } }));
  const un = (x, y) => { const t = T.get(tuile(x, y)); return t ? t[(y & 255) * 256 + (x & 255)] : NaN; }, alt = (x, y) => { x -= .5; y -= .5; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (un(i, j) * (1 - u) + un(i + 1, j) * u) * (1 - v) + (un(i, j + 1) * (1 - u) + un(i + 1, j + 1) * u) * v; };
  for (const { e, d, q } of l) { const s = Pentes.pas(d, (i, u) => alt(q[i - 1][0] + (q[i][0] - q[i - 1][0]) * u, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * u)); if (!isFinite(s.plus) || (e[2] > 100 && (s.plus < e[2] * .5 || s.plus > e[2] * 1.8))) continue; const f = Array(9).fill(0); for (const i of s.r) f[i] += e[1] / s.r.length; e[5] = f.map(v => +v.toFixed(2)); croises++; }
} catch { /* sans relief : durées globales seulement */ }
for (const e of efforts) if (!Array.isArray(e[5])) e.length = 5;
const json = JSON.stringify({ v: 1, efforts, maj: new Date().toISOString(), n: sorties.length, lignes: [...new Set(traces.values())], carres: [...carres] });
const iv = W.getRandomValues(new Uint8Array(12)), k = await W.subtle.importKey('raw', cle, 'AES-GCM', false, ['encrypt']);
const sortie = process.argv[2];
await mkdir(dirname(sortie), { recursive: true });
await writeFile(sortie, Buffer.concat([iv, Buffer.from(await W.subtle.encrypt({ name: 'AES-GCM', iv }, k, gzipSync(json)))]));
console.log('Historique chiffré prêt.' + (efforts.length ? ' Durées et dénivelés lus.' + (croises ? ' Pentes calculées.' : ' Pentes non calculées.') : ` Durées ou dénivelés absents ; champs reçus : ${Object.keys(sorties[0]).join(', ')}.`));
